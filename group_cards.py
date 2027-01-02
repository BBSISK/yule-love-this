"""Many-to-one Group-Signed Cards: one person creates, a whole WhatsApp group signs, recipient gets one keepsake."""
from datetime import timedelta
import re
import secrets

from flask import Blueprint, Response, abort, current_app, jsonify, render_template, request, url_for

import catalog
from cards import clean, storage
from extensions import csrf, limiter
from images import BadImage, process_photo
from models import GroupCard, GroupSignature, db, utcnow

bp = Blueprint("group_cards", __name__)

OCCASIONS = [
    "Birthday",
    "Leaving Do",
    "Retirement",
    "Wedding",
    "New Baby",
    "New Year",
    "Thank You",
    "Congratulations",
]
COVER_TEMPLATES = [
    "nye-champagne",
    "nye-countdown",
    "nye-survival",
    "new-year",
    "birthday",
    "congratulations",
    "thank-you",
    "good-luck",
    "sky-lantern",
    "anniversary",
    "candle",
]
OCCASION_DEFAULT_TEMPLATE = {
    "Birthday": "birthday",
    "Leaving Do": "good-luck",
    "Retirement": "good-luck",
    "Wedding": "congratulations",
    "New Baby": "congratulations",
    "New Year": "nye-champagne",
    "Thank You": "thank-you",
    "Congratulations": "congratulations",
}
MAX_SIGNATURES = 50


def _unpack_occasion(raw):
    """Unpack 'Occasion|template_key' stored in GroupCard.occasion (zero DB migration)."""
    text = str(raw or "")
    if "|" in text:
        occ, tpl = text.split("|", 1)
    else:
        occ, tpl = text, ""
    occ = occ if occ in OCCASIONS else "Birthday"
    if tpl not in COVER_TEMPLATES:
        tpl = OCCASION_DEFAULT_TEMPLATE.get(occ, "nye-champagne")
    return occ, tpl


def _pack_occasion(occ, tpl):
    if tpl not in COVER_TEMPLATES:
        tpl = OCCASION_DEFAULT_TEMPLATE.get(occ, "nye-champagne")
    return f"{occ}|{tpl}"


def _cover_choices():
    return [
        {
            "key": k,
            "name": catalog.TEMPLATES[k]["name"],
            "thumb": url_for("static", filename=f"img/og-{k}.jpg"),
        }
        for k in COVER_TEMPLATES
    ]


def _live_by_token(token):
    if not re.fullmatch(r"[A-Za-z0-9_-]{16,32}", token or ""):
        abort(404)
    gc = GroupCard.query.filter_by(token=token).first()
    if not gc or gc.expires_at <= utcnow():
        return None
    return gc


def _live_by_sign_token(sign_token):
    if not re.fullmatch(r"[A-Za-z0-9_-]{16,32}", sign_token or ""):
        abort(404)
    gc = GroupCard.query.filter_by(sign_token=sign_token).first()
    if not gc or gc.expires_at <= utcnow():
        return None
    return gc


@bp.get("/group-card")
def create_page():
    return render_template(
        "group_card_create.html",
        occasions=OCCASIONS,
        cover_choices=_cover_choices(),
        occasion_defaults=OCCASION_DEFAULT_TEMPLATE,
    )


@bp.post("/api/group-cards")
@csrf.exempt  # zero-login public creator; rate-limited below
@limiter.limit("20 per hour; 6 per minute")
def create_group_card():
    data = request.get_json(silent=True) or {}
    occasion = clean(data.get("occasion"), 40) or "Birthday"
    if occasion not in OCCASIONS:
        occasion = "Birthday"
    tpl_key = clean(data.get("template"), 40)
    if tpl_key not in COVER_TEMPLATES:
        tpl_key = OCCASION_DEFAULT_TEMPLATE.get(occasion, "nye-champagne")
    to_name = clean(data.get("to"), 80)
    created_by = clean(data.get("from"), 80)
    title = clean(data.get("title"), 100) or f"Happy {occasion}, {to_name}!"
    if not to_name:
        return jsonify(error="Add who the card is for."), 400
    if not created_by:
        return jsonify(error="Add your name so signers know who organised it."), 400

    gc = GroupCard(
        token=GroupCard.new_token(),
        sign_token=GroupCard.new_token(),
        occasion=_pack_occasion(occasion, tpl_key),
        to_name=to_name,
        title=title,
        created_by=created_by,
        expires_at=utcnow() + timedelta(days=60),
    )
    db.session.add(gc)
    db.session.commit()

    from brand import request_base_url
    base = request_base_url()
    sign_url = f"{base}/s/{gc.sign_token}/sign"
    view_url = f"{base}/s/{gc.token}"
    wa_sign = f"{created_by} started a group {occasion} card for {to_name}! Tap to add your message (& optional photo) — takes 10 seconds, no login:\n{sign_url}"
    wa_view = f"Everyone signed a {occasion} card for {to_name}! Tap to open it:\n{view_url}"
    return jsonify(
        id=gc.id,
        signUrl=sign_url,
        viewUrl=view_url,
        waSignText=wa_sign,
        waViewText=wa_view,
    ), 201


@bp.get("/s/<sign_token>/sign")
@limiter.limit("120 per minute")
def sign_page(sign_token):
    gc = _live_by_sign_token(sign_token)
    if not gc:
        return render_template("gone.html"), 410
    from brand import request_base_url
    base = request_base_url()
    occ_label, tpl_key = _unpack_occasion(gc.occasion)
    return render_template(
        "group_card_sign.html",
        gc=gc,
        occasion_label=occ_label,
        og_image=f"{base}/static/img/og-{tpl_key}.jpg",
        sig_count=len(gc.signatures),
        max_sigs=MAX_SIGNATURES,
        view_url=f"{base}/s/{gc.token}",
        og_url=f"{base}/s/{gc.sign_token}/sign",
    )


@bp.post("/s/<sign_token>/sign")
@csrf.exempt  # guests have no session; rate-limited below
@limiter.limit("20 per hour; 6 per minute")
def submit_signature(sign_token):
    gc = _live_by_sign_token(sign_token)
    if not gc:
        return jsonify(error="This group card has expired."), 404
    if len(gc.signatures) >= MAX_SIGNATURES:
        return jsonify(error="This card has reached the maximum of 50 signatures."), 429

    src = request.get_json(silent=True) if request.is_json else request.form
    src = src or {}
    signer_name = clean(src.get("name"), 80)
    message = clean(src.get("message"), 320, multiline=True)
    if not signer_name:
        return jsonify(error="Add your name first."), 400
    if not message:
        return jsonify(error="Write a short note for " + gc.to_name + "."), 400

    cfg = current_app.config
    photo_key = None
    f = request.files.get("photo")
    if f and f.filename:
        try:
            photo_bytes = process_photo(f.read(), cfg["PHOTO_MAX_EDGE"], cfg["PHOTO_JPEG_QUALITY"])
        except BadImage as e:
            return jsonify(error=str(e)), 400
        photo_key = f"group/{secrets.token_hex(16)}.jpg"
        storage().put(photo_key, photo_bytes)

    sig = GroupSignature(
        group_card_id=gc.id,
        signer_name=signer_name,
        message=message,
        photo_key=photo_key,
    )
    try:
        db.session.add(sig)
        db.session.commit()
    except Exception:
        db.session.rollback()
        if photo_key:
            try:
                storage().delete(photo_key)
            except Exception:
                current_app.logger.exception("Could not clean up group sig photo %s", photo_key)
        raise

    return jsonify(ok=True, count=len(gc.signatures)), 201


@bp.get("/s/<token>")
@limiter.limit("120 per minute")
def view_group_card(token):
    gc = _live_by_token(token)
    if not gc:
        return render_template("gone.html"), 410
    from brand import request_base_url
    base = request_base_url()
    occ_label, tpl_key = _unpack_occasion(gc.occasion)
    sigs = [
        {
            "id": s.id,
            "name": s.signer_name,
            "message": s.message,
            "photoUrl": url_for("group_cards.sig_photo", token=gc.token, sig_id=s.id) if s.photo_key else None,
        }
        for s in gc.signatures
    ]
    n = len(sigs)
    cover_msg = (
        f"{n} {'person' if n == 1 else 'people'} signed below — scroll down to read every message!"
        if n
        else "Share the signing link below so everyone can add their message & photo."
    )
    card_config = {
        "template": tpl_key,
        "headline": gc.title,
        "to": gc.to_name,
        "from": f"everyone (via {gc.created_by})",
        "signoff": "Signed by",
        "message": cover_msg,
        "emoji": [],
        "photos": [],
    }
    return render_template(
        "group_card_view.html",
        gc=gc,
        occasion_label=occ_label,
        cover_tpl=tpl_key,
        card_config=card_config,
        og_image=f"{base}/static/img/og-{tpl_key}.jpg",
        sigs=sigs,
        sign_url=f"{base}/s/{gc.sign_token}/sign",
        og_url=f"{base}/s/{gc.token}",
    )


@bp.get("/s/<token>/photo/<int:sig_id>")
@limiter.limit("240 per minute")
def sig_photo(token, sig_id):
    gc = _live_by_token(token)
    if not gc:
        abort(404)
    sig = GroupSignature.query.filter_by(id=sig_id, group_card_id=gc.id).first()
    if not sig or not sig.photo_key:
        abort(404)
    data = storage().get(sig.photo_key)
    if data is None:
        abort(404)
    resp = Response(data, mimetype="image/jpeg")
    resp.headers["Cache-Control"] = "private, max-age=3600"
    resp.headers["X-Robots-Tag"] = "noindex"
    return resp
