"""Private 1-to-many WhatsApp group challenges wrapping Craic the Map suite."""
import re
from urllib.parse import urlencode, urlparse

from flask import Blueprint, abort, current_app, flash, jsonify, redirect, render_template, request, url_for
from flask_login import current_user, login_required

from cards import clean
from extensions import csrf, limiter
from models import GroupChallenge, GroupScore, db, utcnow

bp = Blueprint("groups", __name__)

CRAIC_GAMES = {
    "craic": {
        "name": "Craic the Map",
        "emoji": "🗺️",
        "path": "/",
        "hint": "Daily Irish satellite map game (max 1,500 pts)",
    },
    "gander": {
        "name": "Have a Gander",
        "emoji": "🏛️",
        "path": "/gander/",
        "hint": "Daily world landmark tile-reveal (max 1,000 pts)",
    },
    "focal": {
        "name": "Cúpla Focal",
        "emoji": "🍀",
        "path": "/focal/",
        "hint": "Daily Irish word game",
    },
    "meas": {
        "name": "Meas",
        "emoji": "🔢",
        "path": "/meas/",
        "hint": "Daily Irish numbers game",
    },
    "spot": {
        "name": "Spot the Ball",
        "emoji": "⚽",
        "path": "/spot/",
        "hint": "Daily football photo game",
    },
    "penned": {
        "name": "Penned In",
        "emoji": "🐑",
        "path": "/penned/",
        "hint": "Daily sheep logic puzzle",
    },
    "ceathrar": {
        "name": "Ceathrar",
        "emoji": "🧩",
        "path": "/ceathrar/",
        "hint": "Daily groups-of-four game",
    },
}


def _safe_http_url(raw):
    text = (raw or "").strip()[:240]
    if not text:
        return None
    if not text.startswith(("https://", "http://")):
        return None
    parsed = urlparse(text)
    if not parsed.netloc:
        return None
    return text.rstrip("/")


def _challenge_url(token):
    return f"{current_app.config['BASE_URL']}/grp/{token}"


def _share_text(ch):
    meta = CRAIC_GAMES.get(ch.game_slug, CRAIC_GAMES["craic"])
    rnd = f" ({ch.round_label})" if ch.round_label else ""
    url = _challenge_url(ch.token)
    note = f'\n"{ch.note}"' if ch.note else ""
    return (
        f"{meta['emoji']} {ch.title} — {meta['name']} Challenge{rnd}!\n"
        f"{ch.host_name} challenged the group.{note}\n"
        f"Play and log your score on our leaderboard: {url}"
    )


def _scores_payload(ch):
    rows = sorted(ch.scores, key=lambda s: (-s.score, s.submitted_at))
    return [
        {
            "name": s.player_name,
            "score": s.score,
            "note": s.note or "",
            "rank": i + 1,
        }
        for i, s in enumerate(rows)
    ]


def challenge_summary(ch):
    meta = CRAIC_GAMES.get(ch.game_slug, CRAIC_GAMES["craic"])
    board = _scores_payload(ch)
    ret_url = _challenge_url(ch.token)
    sep = "&" if "?" in ch.game_url else "?"
    launch_url = f"{ch.game_url}{sep}{urlencode({'ylt': ch.token, 'ylt_ret': ret_url})}"
    return {
        "id": ch.id,
        "token": ch.token,
        "title": ch.title,
        "gameSlug": ch.game_slug,
        "gameName": meta["name"],
        "gameEmoji": meta["emoji"],
        "gameHint": meta["hint"],
        "gameUrl": launch_url,
        "hostName": ch.host_name,
        "roundLabel": ch.round_label or "",
        "note": ch.note or "",
        "daysLeft": ch.days_left,
        "url": ret_url,
        "shareText": _share_text(ch),
        "playerCount": len(board),
        "leader": board[0] if board else None,
        "scores": board,
        "scoreUrl": url_for("groups.submit_score", token=ch.token),
    }


def _live_challenge(token):
    if not re.fullmatch(r"[A-Za-z0-9_-]{12,32}", token or ""):
        abort(404)
    ch = GroupChallenge.query.filter_by(token=token).first()
    if not ch or ch.is_expired:
        return None
    return ch


@bp.post("/api/group-challenges")
@login_required
@limiter.limit("30 per hour")
def create_challenge():
    cfg = current_app.config
    data = request.get_json(silent=True) or {}
    slug = str(data.get("game_slug") or "craic").strip()
    if slug not in CRAIC_GAMES:
        slug = "craic"
    meta = CRAIC_GAMES[slug]

    host_name = clean(data.get("from"), cfg["MAX_NAME_CHARS"])
    title = clean(data.get("title"), 60)
    round_label = clean(data.get("round_label"), 40) or None
    note = clean(data.get("note"), 140) or None
    if not host_name:
        return jsonify(error="Add your name so the group knows who started it."), 400
    if not title:
        return jsonify(error="Give your group challenge a name (e.g. Sisk Family)."), 400

    base_url = _safe_http_url(data.get("base_url")) or cfg["CRAIC_THE_MAP_URL"]
    game_url = base_url + meta["path"]

    ch = GroupChallenge(
        user_id=current_user.id,
        token=GroupChallenge.new_token(),
        title=title,
        game_slug=slug,
        game_url=game_url,
        host_name=host_name,
        round_label=round_label,
        note=note,
        expires_at=GroupChallenge.default_expiry(),
    )
    db.session.add(ch)
    db.session.commit()

    return jsonify(
        id=ch.id,
        token=ch.token,
        url=_challenge_url(ch.token),
        share_text=_share_text(ch),
        days_left=ch.days_left,
    ), 201


@bp.get("/grp/<token>")
@limiter.limit("120 per minute")
def view_challenge(token):
    ch = _live_challenge(token)
    if not ch:
        return render_template("gone.html"), 410
    payload = challenge_summary(ch)
    return render_template(
        "group_challenge.html",
        ch=ch,
        payload=payload,
        og_url=_challenge_url(token),
    )


def _cors_origin():
    origin = (request.headers.get("Origin") or "").rstrip("/")
    allowed = {current_app.config["CRAIC_THE_MAP_URL"].rstrip("/"), current_app.config["BASE_URL"].rstrip("/")}
    if origin in allowed or origin.startswith("http://localhost:") or origin.startswith("http://127.0.0.1:"):
        return origin
    return None


def _with_cors(resp):
    origin = _cors_origin()
    if origin:
        resp.headers["Access-Control-Allow-Origin"] = origin
        resp.headers["Access-Control-Allow-Methods"] = "POST, OPTIONS"
        resp.headers["Access-Control-Allow-Headers"] = "Content-Type"
        resp.headers["Vary"] = "Origin"
    return resp


@bp.route("/grp/<token>/score", methods=["POST", "OPTIONS"])
@csrf.exempt  # group players have no accounts; rate-limited and capped below
@limiter.limit("60 per hour; 15 per minute")
def submit_score(token):
    if request.method == "OPTIONS":
        return _with_cors(current_app.response_class(status=204))
    ch = _live_challenge(token)
    if not ch:
        return _with_cors(jsonify(error="This group challenge has expired or no longer exists.")), 404
    data = request.get_json(silent=True) or {}
    name = clean(data.get("name"), 40)
    note = clean(data.get("note"), 140) or None
    if not name:
        return _with_cors(jsonify(error="Enter your name for the leaderboard.")), 400
    try:
        score = int(data.get("score"))
    except (TypeError, ValueError):
        return _with_cors(jsonify(error="Enter your score as a number.")), 400
    if score < 0 or score > 100000:
        return _with_cors(jsonify(error="Enter a valid score between 0 and 100,000.")), 400

    name_key = name.strip().lower()[:40]
    row = GroupScore.query.filter_by(challenge_id=ch.id, name_key=name_key).first()
    if row:
        row.player_name = name
        row.score = score
        row.note = note
        row.submitted_at = utcnow()
    else:
        if len(ch.scores) >= 100:
            return _with_cors(jsonify(error="This leaderboard is full (100 players).")), 429
        db.session.add(GroupScore(
            challenge_id=ch.id,
            player_name=name,
            name_key=name_key,
            score=score,
            note=note,
        ))
    db.session.commit()
    return _with_cors(jsonify(challenge_summary(ch)))


@bp.post("/my/group-challenges/<int:challenge_id>/delete")
@login_required
def delete_challenge(challenge_id):
    ch = db.session.get(GroupChallenge, challenge_id)
    if not ch or ch.user_id != current_user.id:
        abort(404)
    db.session.delete(ch)
    db.session.commit()
    flash("Group challenge deleted.", "ok")
    return redirect(url_for("cards.my_cards"))
