"""Party Disposable Camera: private shared Polaroid album attached to any Party Invitation."""
import secrets

from flask import Blueprint, Response, abort, current_app, jsonify, render_template, request, url_for

import catalog
from cards import _live_card, clean, storage
from extensions import csrf, limiter
from images import BadImage, process_photo
from models import PartyPhoto, db

bp = Blueprint("party_camera", __name__)
MAX_PARTY_PHOTOS = 100


@bp.get("/c/<token>/camera")
@limiter.limit("120 per minute")
def camera_page(token):
    card = _live_card(token)
    if not card or card.template not in catalog.INVITE_DESIGNS:
        return render_template("gone.html"), 410
    photos = PartyPhoto.query.filter_by(card_id=card.id).order_by(PartyPhoto.created_at.desc()).all()
    items = [
        {
            "id": p.id,
            "guestName": p.guest_name or "",
            "caption": p.caption or "",
            "url": url_for("party_camera.get_photo", token=card.token, photo_id=p.id),
        }
        for p in photos
    ]
    from brand import request_base_url
    cam_url = f"{request_base_url()}/c/{card.token}/camera"
    return render_template(
        "party_camera.html",
        card=card,
        photos=items,
        cam_url=cam_url,
        max_photos=MAX_PARTY_PHOTOS,
        og_url=cam_url,
    )


@bp.post("/c/<token>/camera")
@csrf.exempt  # guests have no session; rate-limited below
@limiter.limit("30 per hour; 8 per minute")
def upload_party_photo(token):
    card = _live_card(token)
    if not card or card.template not in catalog.INVITE_DESIGNS:
        return jsonify(error="This party camera has expired."), 404
    cur_count = PartyPhoto.query.filter_by(card_id=card.id).count()
    if cur_count >= MAX_PARTY_PHOTOS:
        return jsonify(error="This disposable camera roll is full (100 snaps)!"), 429

    f = request.files.get("photo")
    if not f or not f.filename:
        return jsonify(error="Snap or choose a photo first."), 400
    cfg = current_app.config
    try:
        data = process_photo(f.read(), cfg["PHOTO_MAX_EDGE"], cfg["PHOTO_JPEG_QUALITY"])
    except BadImage as e:
        return jsonify(error=str(e)), 400

    guest_name = clean(request.form.get("name"), 60) or None
    caption = clean(request.form.get("caption"), 120) or None
    key = f"party/{secrets.token_hex(16)}.jpg"
    storage().put(key, data)
    p = PartyPhoto(card_id=card.id, guest_name=guest_name, caption=caption, storage_key=key)
    try:
        db.session.add(p)
        db.session.commit()
    except Exception:
        db.session.rollback()
        try:
            storage().delete(key)
        except Exception:
            current_app.logger.exception("Could not clean up party photo %s", key)
        raise

    return jsonify(
        id=p.id,
        guestName=p.guest_name or "",
        caption=p.caption or "",
        url=url_for("party_camera.get_photo", token=card.token, photo_id=p.id),
        count=cur_count + 1,
    ), 201


@bp.get("/c/<token>/camera/photo/<int:photo_id>")
@limiter.limit("240 per minute")
def get_photo(token, photo_id):
    card = _live_card(token)
    if not card:
        abort(404)
    p = PartyPhoto.query.filter_by(id=photo_id, card_id=card.id).first()
    if not p:
        abort(404)
    data = storage().get(p.storage_key)
    if data is None:
        abort(404)
    resp = Response(data, mimetype="image/jpeg")
    resp.headers["Cache-Control"] = "private, max-age=3600"
    resp.headers["X-Robots-Tag"] = "noindex"
    return resp
