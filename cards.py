"""Building, sharing and viewing cards."""
import re
import secrets

from flask import (Blueprint, Response, abort, current_app, jsonify, render_template, request,
                   redirect, url_for, flash)
from flask_login import current_user, login_required

import catalog
from extensions import csrf, limiter
from images import BadImage, process_photo
from datetime import date, datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from mailer import send_email
from reminders import encrypt_phone, normalise_phone, whatsapp_enabled
from models import Card, Game, Photo, Reaction, RSVP, User, Video, db, utcnow
from videos import BadVideo, process_recording, process_video

bp = Blueprint("cards", __name__)

_CTRL = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f‪-‮⁦-⁩]")  # control + bidi override chars


def clean(text, max_len, multiline=False):
    text = _CTRL.sub("", str(text or "")).replace("\r\n", "\n").replace("\r", "\n")
    if not multiline:
        text = " ".join(text.split())
    else:
        text = re.sub(r"\n{3,}", "\n\n", text).strip()
    return text.strip()[:max_len]


DUBLIN = ZoneInfo("Europe/Dublin")


def _dublin_midnight_utc(d):
    """The start of calendar day d in Ireland, as naive UTC."""
    return datetime(d.year, d.month, d.day, tzinfo=DUBLIN).astimezone(timezone.utc).replace(tzinfo=None)


def _nice_date(dt_utc):
    d = dt_utc.replace(tzinfo=timezone.utc).astimezone(DUBLIN)
    return f"{d.strftime('%A')} {d.day} {d.strftime('%B')}"


def _is_owner(card):
    return current_user.is_authenticated and card.user_id == current_user.id


def _blocked(card):
    """Wrapped cards reveal nothing (no text, photos, letter or video) until their date, except to the sender."""
    return card.is_locked and not _is_owner(card)


def _notify_sender(card, subject, body):
    """Opt-in emails only. Never lets a mail problem break the recipient's page."""
    if not card.notify_open:
        return
    try:
        send_email(card.user.email, subject, body + f"\n\nSee all your cards: {current_app.config['BASE_URL']}/my\n"
                   "You're getting this because you ticked \"Email me\" when you made the card.")
    except Exception:
        current_app.logger.exception("notify email failed for card %s", card.id)


def storage():
    return current_app.extensions["ylt_storage"]


def _delete_photo_objects(photos):
    """Delete objects from storage first; only delete DB rows for objects that are really gone."""
    for p in photos:
        try:
            storage().delete(p.storage_key)
        except Exception:
            current_app.logger.exception("Could not delete object %s", p.storage_key)
            return False
        db.session.delete(p)
    return True


def delete_card(card):
    ok = _delete_photo_objects(list(card.photos) + ([card.video] if card.video else []))
    if ok:
        db.session.delete(card)
    db.session.commit()
    return ok


# ---- Builder ----------------------------------------------------------------------------------
@bp.get("/create")
@login_required
def create():
    cfg = current_app.config
    active = Card.query.filter(Card.user_id == current_user.id, Card.expires_at > utcnow()).count()
    return render_template(
        "builder.html",
        builder_config={
            "order": [k for k in catalog.TEMPLATES.keys() if k not in catalog.GROUP_DESIGNS],
            "categories": catalog.CATEGORIES,
            "templateCategory": catalog.TEMPLATE_CATEGORY,
            "birthdaySubcats": catalog.BIRTHDAY_SUBCATS,
            "templateBdaySubcat": catalog.TEMPLATE_BIRTHDAY_SUBCAT,
            "inviteDesigns": sorted(catalog.INVITE_DESIGNS),
            "gameDesigns": sorted(catalog.GAME_DESIGNS),
            "templates": {k: {"name": v["name"], "headline": v["headline"], "message": v["message"]}
                          for k, v in catalog.TEMPLATES.items()},
            "headlines": catalog.HEADLINES,
            "emoji": catalog.EMOJI,
            "suggestions": catalog.SUGGESTIONS,
            "suggestionsByCat": catalog.SUGGESTIONS_BY_CAT,
            "limits": {
                "maxHoldDays": cfg["MAX_HOLD_DAYS"], "whatsapp": whatsapp_enabled(), "video": {"seconds": cfg["MAX_VIDEO_SECONDS"], "mb": cfg["MAX_VIDEO_MB"]},
                "message": cfg["MAX_MESSAGE_CHARS"], "letter": cfg["MAX_LETTER_CHARS"], "name": cfg["MAX_NAME_CHARS"],
                "headline": cfg["MAX_HEADLINE_CHARS"], "emoji": cfg["MAX_EMOJI"],
                "photos": cfg["MAX_PHOTOS_PER_CARD"],
            },
            "defaultFrom": (current_user.name or "").split(" ")[0] if current_user.name else "",
            "retentionDays": cfg["CARD_RETENTION_DAYS"],
            "atCardLimit": active >= cfg["MAX_ACTIVE_CARDS_PER_USER"],
        },
    )


@bp.post("/api/photos")
@login_required
@limiter.limit("40 per hour; 12 per minute")
def upload_photo():
    cfg = current_app.config
    pending = Photo.query.filter_by(user_id=current_user.id, card_id=None).count()
    if pending >= cfg["MAX_PENDING_UPLOADS_PER_USER"]:
        return jsonify(error="Too many photos waiting. Create your card or remove a few."), 429
    f = request.files.get("file")
    if not f:
        return jsonify(error="No photo received."), 400
    try:
        data = process_photo(f.read(), cfg["PHOTO_MAX_EDGE"], cfg["PHOTO_JPEG_QUALITY"])
    except BadImage as e:
        return jsonify(error=str(e)), 400
    key = f"cards/{secrets.token_hex(16)}.jpg"
    storage().put(key, data)
    photo = Photo(user_id=current_user.id, storage_key=key)
    db.session.add(photo)
    db.session.commit()
    return jsonify(id=photo.id, url=url_for("cards.own_photo", photo_id=photo.id))


@bp.get("/photos/<int:photo_id>")
@login_required
def own_photo(photo_id):
    photo = db.session.get(Photo, photo_id)
    if not photo or photo.user_id != current_user.id:
        abort(404)
    return _photo_response(photo, private=True)


@bp.delete("/api/photos/<int:photo_id>")
@login_required
def remove_photo(photo_id):
    photo = db.session.get(Photo, photo_id)
    if not photo or photo.user_id != current_user.id or photo.card_id is not None:
        abort(404)
    if _delete_photo_objects([photo]):
        db.session.commit()
    return jsonify(ok=True)


# ---- Video ------------------------------------------------------------------------------------
@bp.post("/api/videos")
@login_required
@limiter.limit("10 per hour; 3 per minute")
def upload_video():
    cfg = current_app.config
    max_bytes = cfg["MAX_VIDEO_MB"] * 1024 * 1024
    request.max_content_length = max_bytes + 512 * 1024  # this route only; others keep the small limit
    old = Video.query.filter_by(user_id=current_user.id, card_id=None).all()
    f = request.files.get("file")
    if not f:
        return jsonify(error="No video received."), 400
    raw = f.read(max_bytes + 1)
    if len(raw) > max_bytes:
        return jsonify(error=f"That video is too big. Please keep it under {cfg['MAX_VIDEO_MB']} MB."), 413
    try:
        data, duration = process_video(raw, cfg["MAX_VIDEO_SECONDS"])
    except BadVideo as e:
        return jsonify(error=str(e)), 400
    if len(data) > max_bytes:
        return jsonify(error=f"That video is too big. Please keep it under {cfg['MAX_VIDEO_MB']} MB."), 413
    _delete_photo_objects(old)  # only one waiting video per person; a new upload replaces it
    key = f"cards/{secrets.token_hex(16)}.mp4"
    storage().put(key, data, content_type="video/mp4")
    video = Video(user_id=current_user.id, storage_key=key, size=len(data), duration=duration)
    db.session.add(video)
    db.session.commit()
    return jsonify(id=video.id, url=url_for("cards.own_video", video_id=video.id), seconds=round(duration, 1))


@bp.post("/api/recordings")
@login_required
@limiter.limit("20 per hour; 6 per minute")
def upload_recording():
    """A video or voice note recorded in the browser. Re-encoded server-side to a clean MP4/M4A."""
    cfg = current_app.config
    max_bytes = cfg["MAX_VIDEO_MB"] * 1024 * 1024
    request.max_content_length = max_bytes + 512 * 1024
    kind = request.form.get("kind", "video")
    if kind not in ("video", "audio"):
        return jsonify(error="Unknown recording type."), 400
    f = request.files.get("file")
    if not f:
        return jsonify(error="No recording received."), 400
    raw = f.read(max_bytes + 1)
    if len(raw) > max_bytes:
        return jsonify(error=f"That recording is too big. Please keep it under {cfg['MAX_VIDEO_MB']} MB."), 413
    try:
        data, duration = process_recording(raw, kind, cfg["MAX_VIDEO_SECONDS"])
    except BadVideo as e:
        return jsonify(error=str(e)), 400
    if len(data) > max_bytes:
        return jsonify(error=f"That recording is too big. Please keep it under {cfg['MAX_VIDEO_MB']} MB."), 413
    old = Video.query.filter_by(user_id=current_user.id, card_id=None).all()
    _delete_photo_objects(old)  # one waiting recording per person; a new one replaces it
    key = f"cards/{secrets.token_hex(16)}.mp4"
    storage().put(key, data, content_type="audio/mp4" if kind == "audio" else "video/mp4")
    video = Video(user_id=current_user.id, storage_key=key, size=len(data), duration=duration, kind=kind)
    db.session.add(video)
    db.session.commit()
    return jsonify(id=video.id, url=url_for("cards.own_video", video_id=video.id), seconds=round(duration, 1), kind=kind)


@bp.get("/videos/<int:video_id>")
@login_required
def own_video(video_id):
    video = db.session.get(Video, video_id)
    if not video or video.user_id != current_user.id:
        abort(404)
    return _video_response(video)


@bp.delete("/api/videos/<int:video_id>")
@login_required
def remove_video(video_id):
    video = db.session.get(Video, video_id)
    if not video or video.user_id != current_user.id or video.card_id is not None:
        abort(404)
    if _delete_photo_objects([video]):
        db.session.commit()
    return jsonify(ok=True)


def _video_response(video):
    """Serve with HTTP Range support: Safari/iOS refuse to play video without it."""
    size = video.size
    rng = request.headers.get("Range", "")
    m = re.fullmatch(r"bytes=(\d*)-(\d*)", rng.strip()) if rng else None
    start, end, status = 0, size - 1, 200
    if m and (m.group(1) or m.group(2)):
        if m.group(1):
            start = int(m.group(1))
            end = int(m.group(2)) if m.group(2) else size - 1
        else:  # suffix range: last N bytes
            start = max(0, size - int(m.group(2)))
        end = min(end, size - 1)
        if start > end or start >= size:
            return Response(status=416, headers={"Content-Range": f"bytes */{size}"})
        status = 206
    data = storage().get_range(video.storage_key, start, end)
    if data is None:
        abort(404)
    resp = Response(data, status=status, mimetype="audio/mp4" if video.kind == "audio" else "video/mp4")
    resp.headers["Accept-Ranges"] = "bytes"
    resp.headers["Content-Length"] = str(len(data))
    if status == 206:
        resp.headers["Content-Range"] = f"bytes {start}-{end}/{size}"
    resp.headers["Cache-Control"] = "private, max-age=3600"
    resp.headers["X-Robots-Tag"] = "noindex"
    return resp


def _photo_response(photo, private=False):
    data = storage().get(photo.storage_key)
    if data is None:
        abort(404)
    resp = Response(data, mimetype="image/jpeg")
    resp.headers["Cache-Control"] = "private, max-age=3600"
    resp.headers["X-Robots-Tag"] = "noindex"
    return resp


@bp.post("/api/cards")
@login_required
@limiter.limit("30 per hour")
def create_card():
    cfg = current_app.config
    data = request.get_json(silent=True) or {}

    template = data.get("template")
    if template not in catalog.TEMPLATES:
        return jsonify(error="Pick a card design."), 400
    headline = clean(data.get("headline"), cfg["MAX_HEADLINE_CHARS"]) or catalog.TEMPLATES[template]["headline"]
    from_name = clean(data.get("from"), cfg["MAX_NAME_CHARS"])
    to_name = clean(data.get("to"), cfg["MAX_NAME_CHARS"])
    signoff = clean(data.get("signoff"), 40) if data.get("signoff") is not None else None  # None = default wording; "" = just the name
    message = clean(data.get("message"), cfg["MAX_MESSAGE_CHARS"], multiline=True)
    letter = clean(data.get("letter"), cfg["MAX_LETTER_CHARS"], multiline=True) or None
    event_date = None
    event_time = None
    event_location = None
    if template in catalog.INVITE_DESIGNS:
        raw_ed = data.get("event_date")
        if raw_ed:
            try:
                event_date = date.fromisoformat(str(raw_ed)[:10])
            except ValueError:
                return jsonify(error="That party date doesn't look right."), 400
        raw_et = str(data.get("event_time") or "").strip()
        if raw_et:
            if not re.fullmatch(r"([01]\d|2[0-3]):[0-5]\d", raw_et):
                return jsonify(error="Please pick a valid start time."), 400
            event_time = raw_et
        event_location = clean(data.get("event_location"), 160) or None
    opens_at = None
    opens_on = data.get("opens_on")
    if opens_on:
        try:
            d = date.fromisoformat(str(opens_on)[:10])
        except ValueError:
            return jsonify(error="That unlock date doesn't look right."), 400
        today = datetime.now(DUBLIN).date()
        if d > today + timedelta(days=cfg["MAX_HOLD_DAYS"]):
            return jsonify(error=f"A card can stay wrapped for up to {cfg['MAX_HOLD_DAYS']} days."), 400
        if d > today:
            opens_at = _dublin_midnight_utc(d)
    notify_open = bool(data.get("notify_open"))
    remind_sender = bool(data.get("remind_sender")) and opens_at is not None
    phone_enc = None
    if remind_sender and data.get("whatsapp") and whatsapp_enabled():
        phone = normalise_phone(data.get("whatsapp"))
        if not phone:
            return jsonify(error="That WhatsApp number doesn't look right. Try +353 87 123 4567 or 087 123 4567."), 400
        phone_enc = encrypt_phone(phone)
    if not from_name:
        return jsonify(error="Add your name so they know who it's from."), 400
    if not message:
        return jsonify(error="Write a little message first."), 400

    emoji = [e for e in (data.get("emoji") or []) if isinstance(e, str) and e in catalog.EMOJI][:cfg["MAX_EMOJI"]]

    active = Card.query.filter(Card.user_id == current_user.id, Card.expires_at > utcnow()).count()
    if active >= cfg["MAX_ACTIVE_CARDS_PER_USER"]:
        return jsonify(error="You've reached the limit of active cards. Delete an old one to make room."), 429

    photo_ids = data.get("photos") or []
    if not isinstance(photo_ids, list) or len(photo_ids) > cfg["MAX_PHOTOS_PER_CARD"]:
        return jsonify(error=f"You can add up to {cfg['MAX_PHOTOS_PER_CARD']} photos."), 400
    photos = []
    for pid in photo_ids:
        photo = db.session.get(Photo, pid) if isinstance(pid, int) else None
        if not photo or photo.user_id != current_user.id or photo.card_id is not None or photo in photos:
            return jsonify(error="One of the photos is no longer available. Please add it again."), 400
        photos.append(photo)

    video = None
    if data.get("video") not in (None, ""):
        vid = data.get("video")
        video = db.session.get(Video, vid) if isinstance(vid, int) else None
        if not video or video.user_id != current_user.id or video.card_id is not None:
            return jsonify(error="Your video is no longer available. Please add it again."), 400

    import json
    card = Card(
        token=Card.new_token(), user_id=current_user.id, template=template, headline=headline,
        to_name=to_name or None, from_name=from_name, signoff=signoff, message=message, letter=letter,
        event_date=event_date, event_time=event_time, event_location=event_location,
        opens_at=opens_at, notify_open=notify_open,
        remind_sender=remind_sender, sender_phone_enc=phone_enc,
        emoji_json=json.dumps(emoji, ensure_ascii=False), expires_at=Card.default_expiry(),
    )
    db.session.add(card)
    db.session.flush()
    for i, photo in enumerate(photos):
        photo.card_id = card.id
        photo.position = i
    if video:
        video.card_id = card.id

    # Optional annual day-before reminder for Birthday / Anniversary cards
    if template in ("birthday", "anniversary") and data.get("remind_next_year"):
        raw_occ = str(data.get("occasion_date") or "").strip()
        occ_dt = None
        if raw_occ:
            try:
                from datetime import date as _date
                occ_dt = _date.fromisoformat(raw_occ[:10])
            except ValueError:
                occ_dt = None
        if not occ_dt:
            occ_dt = utcnow().date()
        from models import OccasionReminder
        db.session.add(OccasionReminder(
            user_id=current_user.id,
            occasion_type=template,
            person_name=to_name or ("Loved One" if template == "anniversary" else "Friend"),
            occasion_month=occ_dt.month,
            occasion_day=occ_dt.day,
            # Don't fire tomorrow if the user just created today's card for tomorrow unless explicitly dated ahead
            last_sent_year=occ_dt.year if occ_dt <= utcnow().date() else None,
        ))

    db.session.commit()
    return jsonify(card_payload(card)), 201


@bp.post("/api/cards/<int:card_id>/clone-media")
@login_required
@limiter.limit("30 per hour")
def clone_card_media(card_id):
    """Duplicate a sent card's photos/video into fresh pending uploads so the sender can
    repurpose the card for another recipient without sharing storage keys between cards."""
    cfg = current_app.config
    card = db.session.get(Card, card_id)
    if not card or card.user_id != current_user.id or card.is_expired:
        abort(404)

    body = request.get_json(silent=True) or {}
    req_photos = body.get("photos")
    want_video = body.get("video")

    owned_photos = {p.id: p for p in card.photos}
    if req_photos is None:
        to_clone_photos = list(card.photos)
    else:
        if not isinstance(req_photos, list) or len(req_photos) > cfg["MAX_PHOTOS_PER_CARD"]:
            return jsonify(error=f"You can add up to {cfg['MAX_PHOTOS_PER_CARD']} photos."), 400
        to_clone_photos = []
        for pid in req_photos:
            p = owned_photos.get(pid) if isinstance(pid, int) else None
            if not p or p in to_clone_photos:
                return jsonify(error="One of the photos is no longer available. Please add it again."), 400
            to_clone_photos.append(p)

    pending = Photo.query.filter_by(user_id=current_user.id, card_id=None).count()
    if pending + len(to_clone_photos) > cfg["MAX_PENDING_UPLOADS_PER_USER"]:
        return jsonify(error="Too many photos waiting. Create your card or remove a few."), 429

    photo_map = {}
    created_keys = []
    try:
        for p in to_clone_photos:
            raw = storage().get(p.storage_key)
            if raw is None:
                raise FileNotFoundError(p.storage_key)
            new_key = f"cards/{secrets.token_hex(16)}.jpg"
            storage().put(new_key, raw, content_type="image/jpeg")
            created_keys.append(new_key)
            np = Photo(user_id=current_user.id, storage_key=new_key)
            db.session.add(np)
            db.session.flush()
            photo_map[str(p.id)] = np.id

        new_video_id = None
        if want_video not in (None, "") and card.video and want_video == card.video.id:
            v = card.video
            raw_v = storage().get(v.storage_key)
            if raw_v is None:
                raise FileNotFoundError(v.storage_key)
            old_pending_v = Video.query.filter_by(user_id=current_user.id, card_id=None).all()
            _delete_photo_objects(old_pending_v)
            new_vkey = f"cards/{secrets.token_hex(16)}.mp4"
            storage().put(new_vkey, raw_v, content_type="audio/mp4" if v.kind == "audio" else "video/mp4")
            created_keys.append(new_vkey)
            nv = Video(user_id=current_user.id, storage_key=new_vkey, size=v.size, duration=v.duration, kind=v.kind)
            db.session.add(nv)
            db.session.flush()
            new_video_id = nv.id

        db.session.commit()
    except FileNotFoundError:
        db.session.rollback()
        for k in created_keys:
            try:
                storage().delete(k)
            except Exception:
                pass
        return jsonify(error="Some media from your previous card is no longer available. Please add it again."), 400
    except Exception:
        db.session.rollback()
        for k in created_keys:
            try:
                storage().delete(k)
            except Exception:
                pass
        raise

    return jsonify(photos=photo_map, video=new_video_id)


def card_payload(card):
    url = f"{current_app.config['BASE_URL']}/c/{card.token}"
    when = f" It unlocks on {_nice_date(card.opens_at)}." if card.opens_at and card.is_locked else ""
    share_text = f"{catalog.share_line(card.from_name, card.template, when)} Open it here: {url}"
    return {"id": card.id, "url": url, "share_text": share_text, "days_left": card.days_left,
            "opens_label": _nice_date(card.opens_at) if card.opens_at and card.is_locked else None}


# ---- My cards ---------------------------------------------------------------------------------
@bp.get("/my")
@login_required
def my_cards():
    from games import game_payload_for, rivalry_leaderboard
    from groups import challenge_summary
    from models import GroupChallenge, OccasionReminder
    cards = (Card.query.filter(Card.user_id == current_user.id, Card.expires_at > utcnow())
             .order_by(Card.created_at.desc()).all())
    all_games = (Game.query.filter(Game.user_id == current_user.id, Game.expires_at > utcnow())
                 .order_by(Game.updated_at.desc()).all())
    active_games = [g for g in all_games if g.status == "active"]
    completed_by_pair = {}
    for g in all_games:
        if g.status != "active":
            pk = g.pair_key or Game.make_pair_key(g.user_id, g.player_b_name)
            completed_by_pair.setdefault(pk, []).append(g)
    challenges = (GroupChallenge.query.filter(GroupChallenge.user_id == current_user.id, GroupChallenge.expires_at > utcnow())
                  .order_by(GroupChallenge.created_at.desc()).all())
    reminders = (OccasionReminder.query.filter(OccasionReminder.user_id == current_user.id)
                 .order_by(OccasionReminder.occasion_month, OccasionReminder.occasion_day).all())
    return render_template("my_cards.html", cards=cards,
                           payloads={c.id: card_payload(c) for c in cards},
                           games=active_games,
                           game_payloads={g.id: game_payload_for(g, "a") for g in all_games},
                           completed_by_pair=completed_by_pair,
                           rivalries=rivalry_leaderboard(current_user.id),
                           group_challenges=[challenge_summary(ch) for ch in challenges],
                           reminders=reminders)


@bp.post("/my/reminders/<int:reminder_id>/delete")
@login_required
def delete_reminder(reminder_id):
    from models import OccasionReminder
    rem = db.session.get(OccasionReminder, reminder_id)
    if not rem or rem.user_id != current_user.id:
        abort(404)
    db.session.delete(rem)
    db.session.commit()
    flash("Annual reminder removed.", "ok")
    return redirect(url_for("cards.my_cards"))


@bp.post("/my/<int:card_id>/delete")
@login_required
def delete_my_card(card_id):
    card = db.session.get(Card, card_id)
    if not card or card.user_id != current_user.id:
        abort(404)
    if delete_card(card):
        flash("Card deleted. The link no longer works and the photos are gone.", "ok")
    else:
        flash("We couldn't delete everything just now. Please try again in a minute.", "error")
    return redirect(url_for("cards.my_cards"))


# ---- Recipient view (public, no login) --------------------------------------------------------
def _live_card(token):
    if not re.fullmatch(r"[A-Za-z0-9_-]{16,32}", token or ""):
        abort(404)
    card = Card.query.filter_by(token=token).first()
    if not card:
        return None
    if card.is_expired:
        return None
    return card


@bp.get("/c/<token>")
@limiter.limit("120 per minute")
def view_card(token):
    card = _live_card(token)
    if not card:
        return render_template("gone.html"), 410
    if _blocked(card):
        return render_template("locked.html", card=card, opens_iso=card.opens_at.isoformat() + "Z",
                               opens_label=_nice_date(card.opens_at),
                               og_url=f"{current_app.config['BASE_URL']}/c/{card.token}")
    tpl = catalog.TEMPLATES.get(card.template, {})
    remix_candidates = [
        card.template,
        "nye-scratch",
        "nye-times",
        "nye-champagne",
        "custom-photo",
        "nye-survival",
        "sky-lantern",
        "new-year",
    ]
    remix_choices = []
    seen_tpl = set()
    for tkey in remix_candidates:
        if tkey in seen_tpl or tkey not in catalog.TEMPLATES:
            continue
        seen_tpl.add(tkey)
        tinfo = catalog.TEMPLATES[tkey]
        remix_choices.append({
            "key": tkey,
            "name": tinfo["name"],
            "headline": tinfo["headline"],
            "message": tinfo["message"],
            "thumb": url_for("static", filename=f"img/og-{tkey}.jpg"),
            "is_orig": tkey == card.template,
        })
        if len(remix_choices) >= 6:
            break
    og_title, og_desc = catalog.og_copy(card.template, card.from_name, card.to_name or "")
    return render_template("card.html", card=card, config=dict(card.public_config(), reactions=catalog.REACTIONS),
                           is_invite=card.template in catalog.INVITE_DESIGNS,
                           is_new_year=catalog.TEMPLATE_CATEGORY.get(card.template) == "new-year",
                           remix_default_msg=tpl.get("message", ""),
                           remix_tpl_name=tpl.get("name", ""),
                           remix_choices=remix_choices,
                           max_name_chars=current_app.config["MAX_NAME_CHARS"],
                           max_message_chars=current_app.config["MAX_MESSAGE_CHARS"],
                           owner_preview=_is_owner(card) and card.is_locked, is_owner=_is_owner(card),
                           og_title=og_title, og_desc=og_desc,
                           og_url=f"{current_app.config['BASE_URL']}/c/{card.token}")


def _ics_escape(s):
    return str(s or "").replace("\\", "\\\\").replace(";", "\\;").replace(",", "\\,").replace("\n", "\\n")


@bp.get("/c/<token>/invite.ics")
@limiter.limit("60 per minute")
def card_ics(token):
    """Downloadable iCalendar (.ics) event file for Party Invitation cards."""
    card = _live_card(token)
    if not card or _blocked(card) or card.template not in catalog.INVITE_DESIGNS or not card.event_date:
        abort(404)
    d = card.event_date
    if card.event_time:
        hh, mm = (int(x) for x in card.event_time.split(":"))
        start_local = datetime(d.year, d.month, d.day, hh, mm, tzinfo=DUBLIN)
        end_local = start_local + timedelta(hours=3)
        dt_start = f"DTSTART:{start_local.astimezone(timezone.utc).strftime('%Y%m%dT%H%M%SZ')}"
        dt_end = f"DTEND:{end_local.astimezone(timezone.utc).strftime('%Y%m%dT%H%M%SZ')}"
    else:
        nxt = d + timedelta(days=1)
        dt_start = f"DTSTART;VALUE=DATE:{d.strftime('%Y%m%d')}"
        dt_end = f"DTEND;VALUE=DATE:{nxt.strftime('%Y%m%d')}"
    summary = _ics_escape(card.headline or f"Party from {card.from_name}")
    desc = _ics_escape(card.message)
    loc = _ics_escape(card.event_location or "")
    lines = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//Yule Love This//Party Invite//EN",
        "CALSCALE:GREGORIAN",
        "BEGIN:VEVENT",
        f"UID:ylt-{card.token}@yulelovethis",
        f"DTSTAMP:{utcnow().strftime('%Y%m%dT%H%M%SZ')}",
        dt_start,
        dt_end,
        f"SUMMARY:{summary}",
        f"DESCRIPTION:{desc}",
    ]
    if loc:
        lines.append(f"LOCATION:{loc}")
    lines.extend(["END:VEVENT", "END:VCALENDAR", ""])
    ics = "\r\n".join(lines)
    return Response(
        ics,
        mimetype="text/calendar",
        headers={
            "Content-Disposition": f'attachment; filename="party-invite-{card.token[:8]}.ics"',
            "Cache-Control": "no-store",
        },
    )


@bp.post("/c/<token>/rsvp")
@csrf.exempt  # guests have no session; rate-limited and capped below
@limiter.limit("30 per hour; 10 per minute")
def card_rsvp(token):
    card = _live_card(token)
    if not card or _blocked(card) or card.template not in catalog.INVITE_DESIGNS:
        abort(404)
    data = request.get_json(silent=True) or {}
    guest_name = clean(data.get("name"), 80)
    if not guest_name:
        return jsonify(error="Please enter your name."), 400
    status = str(data.get("status") or "").strip().lower()
    if status not in catalog.RSVP_STATUSES:
        return jsonify(error="Pick Going, Maybe, or Can't make it."), 400
    try:
        guests = int(data.get("guests", 1))
    except (TypeError, ValueError):
        guests = 1
    guests = max(1, min(6, guests)) if status in ("going", "maybe") else 0
    note = clean(data.get("note"), 200) or None

    if _is_owner(card):
        return jsonify(ok=True, preview=True, summary=card.rsvp_summary())

    name_key = guest_name.lower()
    existing = RSVP.query.filter_by(card_id=card.id, name_key=name_key).first()
    updated = existing is not None
    if existing:
        existing.guest_name = guest_name
        existing.status = status
        existing.guests = guests
        existing.note = note
        existing.updated_at = utcnow()
    else:
        if len(card.rsvps) >= 200:
            return jsonify(error="This invitation has reached its RSVP limit."), 429
        db.session.add(RSVP(
            card_id=card.id, guest_name=guest_name, name_key=name_key,
            status=status, guests=guests, note=note,
        ))
    db.session.commit()

    labels = {"going": "is going", "maybe": "replied Maybe", "declined": "can't make it"}
    g_txt = f" ({guests} {'guest' if guests == 1 else 'guests'})" if guests > 1 else ""
    verb = "updated their RSVP:" if updated else ""
    _notify_sender(
        card,
        f"🎉 {guest_name} {labels[status]} · {card.headline}",
        f"{guest_name} {verb} {labels[status]}{g_txt}." + (f'\nNote: "{note}"' if note else ""),
    )
    return jsonify(ok=True, updated=updated, summary=card.rsvp_summary())


@bp.get("/c/<token>/photo/<int:index>")
@limiter.limit("240 per minute")
def card_photo(token, index):
    card = _live_card(token)
    if not card or _blocked(card) or index < 0 or index >= len(card.photos):
        abort(404)
    return _photo_response(card.photos[index])


@bp.get("/c/<token>/video")
@limiter.limit("120 per minute")
def card_video(token):
    card = _live_card(token)
    if not card or _blocked(card) or not card.video:
        abort(404)
    return _video_response(card.video)


@bp.post("/internal/cron/reminders")
@csrf.exempt
@limiter.exempt
def cron_reminders():
    """Called hourly by the Render cron job on the private network. Guarded by a shared secret."""
    import hmac
    from reminders import send_due_reminders
    key = current_app.config.get("CRON_KEY")
    if not key or not hmac.compare_digest(request.headers.get("X-Cron-Key", ""), key):
        abort(404)
    res = send_due_reminders()
    try:
        from games import send_due_game_nudges
        res["game_nudges"] = send_due_game_nudges()
    except Exception:
        current_app.logger.exception("game nudge cron failed")
    try:
        from reminders import send_due_game_whatsapp_reminders
        res["game_whatsapp"] = send_due_game_whatsapp_reminders()
    except Exception:
        current_app.logger.exception("game whatsapp reminder cron failed")
    return jsonify(res)


@bp.post("/c/<token>/opened")
@csrf.exempt  # recipients have no account or session; this only bumps a counter
@limiter.limit("20 per minute")
def card_opened(token):
    card = _live_card(token)
    if card and not _blocked(card) and not _is_owner(card) and not card.is_locked:
        first = not card.first_opened_at
        card.open_count += 1
        if first:
            card.first_opened_at = utcnow()
        db.session.commit()
        if first:
            who = card.to_name or "Your recipient"
            _notify_sender(card, f"🎄 {who} opened your Christmas card",
                           f"Good news: {who} just opened the card you made.\nWe'll only tell you this once.")
    return ("", 204)


@bp.post("/c/<token>/react")
@csrf.exempt  # recipients have no session; capped and rate limited below
@limiter.limit("10 per hour; 3 per minute")
def card_react(token):
    cfg = current_app.config
    card = _live_card(token)
    if not card or _blocked(card):     # locked cards 404 for everyone but the sender, who is only previewing
        abort(404)
    data = request.get_json(silent=True) or {}
    emoji = data.get("emoji")
    if emoji not in catalog.REACTIONS:
        return jsonify(error="Pick one of the emoji."), 400
    note = clean(data.get("note"), cfg["MAX_REACTION_NOTE"]) or None
    if _is_owner(card):
        return jsonify(ok=True)  # the sender testing their own card shouldn't email or save anything
    if len(card.reactions) >= cfg["MAX_REACTIONS_PER_CARD"]:
        return jsonify(error="You've already sent a few replies. Thank you!"), 429
    db.session.add(Reaction(card_id=card.id, emoji=emoji, note=note))
    db.session.commit()
    who = card.to_name or "Your recipient"
    _notify_sender(card, f"{emoji} {who} replied to your Christmas card",
                   f"{who} sent you {emoji}" + (f'\nThey wrote: "{note}"' if note else ""))
    return jsonify(ok=True)


_GUEST_EMAIL = "guest@yule-love-this.local"


def _get_guest_user():
    """Dedicated system account for no-login guest remixes (avoids schema changes & user quota)."""
    u = User.query.filter_by(email=_GUEST_EMAIL).first()
    if not u:
        u = User(email=_GUEST_EMAIL, name="Guest Remix", provider="guest")
        db.session.add(u)
        db.session.flush()
    return u


@bp.post("/c/<token>/remix")
@csrf.exempt  # recipients have no session; rate-limited below
@limiter.limit("10 per hour; 4 per minute")
def card_remix(token):
    """Create a fresh card copying only the design style (or Dog/Cat option) — never private text, letter, video or photos."""
    cfg = current_app.config
    request.max_content_length = 24 * 1024 * 1024  # allow up to 3 phone photos before server resize
    orig = _live_card(token)
    if not orig or _blocked(orig):
        abort(404)

    if request.is_json:
        src = request.get_json(silent=True) or {}
    else:
        src = request.form

    from_name = clean(src.get("from"), cfg["MAX_NAME_CHARS"])
    to_name = clean(src.get("to"), cfg["MAX_NAME_CHARS"]) or None
    signoff = clean(src.get("signoff"), 40) if src.get("signoff") is not None else None  # None = default; "" = just the name
    message = clean(src.get("message"), cfg["MAX_MESSAGE_CHARS"], multiline=True)
    if not from_name:
        return jsonify(error="Add your name so they know who it's from."), 400
    if not message:
        return jsonify(error="Write a short message first."), 400

    req_tpl = str(src.get("template") or "").strip()
    if req_tpl in catalog.TEMPLATES:
        tpl_key = req_tpl
    elif orig.template in catalog.TEMPLATES:
        tpl_key = orig.template
    else:
        tpl_key = next(iter(catalog.TEMPLATES))
    tpl = catalog.TEMPLATES[tpl_key]

    guest = _get_guest_user()
    new_card = Card(
        token=Card.new_token(),
        user_id=guest.id,
        template=tpl_key,
        headline=tpl["headline"],
        to_name=to_name,
        from_name=from_name,
        signoff=signoff,
        message=message,
        emoji_json=(orig.emoji_json or "[]") if tpl_key == orig.template else "[]",
        notify_open=False,
        expires_at=utcnow() + timedelta(days=14),
    )

    stored_keys = []
    max_photos = min(3, cfg.get("MAX_PHOTOS_PER_CARD", 3))
    uploads = [f for f in request.files.getlist("photo") if f and f.filename][:max_photos]
    for f in uploads:
        try:
            photo_bytes = process_photo(f.read(), cfg["PHOTO_MAX_EDGE"], cfg["PHOTO_JPEG_QUALITY"])
        except BadImage as e:
            for k in stored_keys:
                try:
                    storage().delete(k)
                except Exception:
                    current_app.logger.exception("Could not clean up remix photo %s", k)
            return jsonify(error=str(e)), 400
        key = f"cards/{secrets.token_hex(16)}.jpg"
        storage().put(key, photo_bytes)
        stored_keys.append(key)

    try:
        db.session.add(new_card)
        db.session.flush()
        for pos, key in enumerate(stored_keys):
            db.session.add(Photo(user_id=guest.id, card_id=new_card.id, storage_key=key, position=pos))
        db.session.commit()
    except Exception:
        db.session.rollback()
        for k in stored_keys:
            try:
                storage().delete(k)
            except Exception:
                current_app.logger.exception("Could not clean up remix photo %s", k)
        raise

    url = f"{cfg['BASE_URL']}/c/{new_card.token}"
    share_text = f"{catalog.share_line(from_name, tpl_key)}\n{url}"
    return jsonify(id=new_card.id, url=url, share_text=share_text), 201
