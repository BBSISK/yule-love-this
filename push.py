"""Free Web Push (VAPID) turn notifications for 1:1 async games."""
import json
import re

from flask import Blueprint, abort, current_app, jsonify, request, send_from_directory

from extensions import csrf, limiter
from models import Game, PushSubscription, db

bp = Blueprint("push", __name__)


def push_enabled():
    cfg = current_app.config
    return bool(cfg.get("VAPID_PUBLIC_KEY") and cfg.get("VAPID_PRIVATE_KEY"))


def _game_and_role(token):
    if not re.fullmatch(r"[A-Za-z0-9_-]{16,32}", token or ""):
        abort(404)
    game = Game.query.filter((Game.token_a == token) | (Game.token_b == token)).first()
    if not game or game.is_expired:
        return None, None
    return game, game.role_for(token)


@bp.get("/sw.js")
def service_worker():
    resp = send_from_directory(current_app.static_folder, "sw.js", mimetype="application/javascript")
    resp.headers["Service-Worker-Allowed"] = "/"
    resp.headers["Cache-Control"] = "no-cache"
    return resp


@bp.post("/g/<token>/push-subscribe")
@csrf.exempt
@limiter.limit("30 per hour; 10 per minute")
def subscribe(token):
    if not push_enabled():
        return jsonify(error="Push notifications are not configured yet."), 503
    game, role = _game_and_role(token)
    if not game:
        return jsonify(error="This game has expired or no longer exists."), 404
    data = request.get_json(silent=True) or {}
    sub = data.get("subscription") or {}
    endpoint = str(sub.get("endpoint") or "").strip()
    keys = sub.get("keys") or {}
    p256dh = str(keys.get("p256dh") or "").strip()[:255]
    auth = str(keys.get("auth") or "").strip()[:128]
    if not endpoint.startswith("https://") or not p256dh or not auth:
        return jsonify(error="Invalid push subscription."), 400

    existing = PushSubscription.query.filter_by(endpoint=endpoint).first()
    if existing:
        existing.game_id = game.id
        existing.role = role
        existing.p256dh = p256dh
        existing.auth = auth
    else:
        db.session.add(PushSubscription(
            game_id=game.id,
            role=role,
            endpoint=endpoint,
            p256dh=p256dh,
            auth=auth,
        ))
    db.session.commit()
    return jsonify(ok=True, subscribed=True)


@bp.post("/g/<token>/push-unsubscribe")
@csrf.exempt
@limiter.limit("30 per hour; 10 per minute")
def unsubscribe(token):
    game, role = _game_and_role(token)
    if not game:
        return jsonify(error="This game has expired or no longer exists."), 404
    data = request.get_json(silent=True) or {}
    endpoint = str(data.get("endpoint") or "").strip()
    if endpoint:
        PushSubscription.query.filter_by(game_id=game.id, role=role, endpoint=endpoint).delete()
    else:
        PushSubscription.query.filter_by(game_id=game.id, role=role).delete()
    db.session.commit()
    return jsonify(ok=True, subscribed=False)


def has_push_subscription(game_id, role):
    return PushSubscription.query.filter_by(game_id=game_id, role=role).first() is not None


def send_turn_push(game, moved_role, label, note=None):
    """Best-effort push notification to the opponent when a turn completes."""
    if not push_enabled():
        return
    target_role = "b" if moved_role == "a" else "a"
    subs = PushSubscription.query.filter_by(game_id=game.id, role=target_role).all()
    if not subs:
        return
    try:
        from pywebpush import WebPushException, webpush
    except ImportError:
        current_app.logger.warning("pywebpush not installed; skipping push notification")
        return

    mover = game.player_a_name if moved_role == "a" else game.player_b_name
    target_tok = game.token_a if target_role == "a" else game.token_b
    url = f"{current_app.config['BASE_URL']}/g/{target_tok}"

    if game.status == f"won_{moved_role}":
        title = f"{label} · Game over"
        body = f"{mover} won the match! Tap to view the board or play a rematch."
    elif game.status == "draw":
        title = f"{label} · Draw!"
        body = f"Your match with {mover} ended in a draw. Tap for a rematch."
    else:
        title = f"{label} · Your turn!"
        body = f"{mover} played Move #{game.move_count}."
    if note:
        body += f' “{note}”'

    payload = json.dumps({"title": title, "body": body, "url": url})
    cfg = current_app.config
    claims = {"sub": cfg["VAPID_SUBJECT"]}
    stale = []
    for sub in subs:
        try:
            webpush(
                subscription_info={
                    "endpoint": sub.endpoint,
                    "keys": {"p256dh": sub.p256dh, "auth": sub.auth},
                },
                data=payload,
                vapid_private_key=cfg["VAPID_PRIVATE_KEY"],
                vapid_claims=claims,
                ttl=86400,
            )
        except WebPushException as exc:
            status = getattr(getattr(exc, "response", None), "status_code", None)
            if status in (404, 410):
                stale.append(sub)
            else:
                current_app.logger.warning("webpush failed for game %s: %s", game.id, exc)
        except Exception:
            current_app.logger.exception("webpush unexpected error for game %s", game.id)
    if stale:
        for s in stale:
            db.session.delete(s)
        db.session.commit()
