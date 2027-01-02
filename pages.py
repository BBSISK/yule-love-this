"""Landing page, legal pages and account (GDPR export + delete)."""
import json

from flask import Blueprint, Response, abort, current_app, send_from_directory, flash, redirect, render_template, request, session, url_for
from flask_login import current_user, login_required, logout_user

import catalog
from cards import _delete_photo_objects
from reminders import decrypt_phone
from models import Card, MagicLink, Photo, Video, db, utcnow

bp = Blueprint("pages", __name__)

DEMO_CARD = {
    "template": "birthday",
    "headline": "Happy Birthday!",
    "to": "",
    "from": "Your Crew",
    "message": "Tap the card and watch it pop. Make one for someone you love, and send it on WhatsApp in under a minute.",
    "emoji": ["🎂", "🎈", "✨", "🎉"],
    "photos": [],
}


@bp.get("/")
def home():
    from brand import current_brand
    return render_template("home.html", demo=current_brand()["demo"], templates=catalog.TEMPLATES)


@bp.get("/privacy")
def privacy():
    return render_template("privacy.html")


@bp.get("/terms")
def terms():
    return render_template("terms.html")


@bp.get("/health")
def health():
    db.session.execute(db.text("select 1"))
    return {"ok": True}


# ---- Home Screen app (PWA) -----------------------------------------------------------------------
# The service worker must be served from the root so it may control the whole site. It caches nothing (see the file).
@bp.get("/sw.js")
def service_worker():
    resp = send_from_directory(current_app.static_folder + "/pwa", "sw.js", mimetype="text/javascript", max_age=0)
    resp.headers["Cache-Control"] = "no-cache"
    return resp


@bp.get("/manifest.webmanifest")
def manifest():
    resp = send_from_directory(current_app.static_folder + "/pwa", "manifest.webmanifest",
                               mimetype="application/manifest+json", max_age=0)
    resp.headers["Cache-Control"] = "no-cache"
    return resp


@bp.get("/admin")
@login_required
def admin_stats():
    """Private owner-only usage dashboard. Returns 404 to everyone not in ADMIN_EMAILS."""
    from datetime import timedelta
    from sqlalchemy import func
    from models import Game, GroupChallenge, OccasionReminder, User

    admins = current_app.config.get("ADMIN_EMAILS") or set()
    email = (current_user.email or "").strip().lower()
    if not email or email not in admins:
        abort(404)

    now = utcnow()
    d7 = now - timedelta(days=7)
    d30 = now - timedelta(days=30)

    def _counts(model, col=None):
        ts = col or model.created_at
        return {
            "all": model.query.count(),
            "d30": model.query.filter(ts >= d30).count(),
            "d7": model.query.filter(ts >= d7).count(),
        }

    guest_email = "guest@yule-love-this.local"
    real_users_q = User.query.filter(User.email != guest_email)
    remixes_q = Card.query.join(User, User.id == Card.user_id).filter(User.email == guest_email)
    spawned_games_q = Game.query.join(User, User.id == Game.user_id).filter(User.email == guest_email)

    kpis = {
        "users": {
            "all": real_users_q.count(),
            "d30": real_users_q.filter(User.created_at >= d30).count(),
            "d7": real_users_q.filter(User.created_at >= d7).count(),
        },
        "cards": _counts(Card),
        "remixes": {
            "all": remixes_q.count(),
            "d30": remixes_q.filter(Card.created_at >= d30).count(),
            "d7": remixes_q.filter(Card.created_at >= d7).count(),
            "opened": remixes_q.filter(Card.open_count > 0).count(),
        },
        "games": _counts(Game),
        "spawned_games": {
            "all": spawned_games_q.count(),
            "d7": spawned_games_q.filter(Game.created_at >= d7).count(),
            "played": spawned_games_q.filter(Game.move_count > 0).count(),
        },
        "groups": _counts(GroupChallenge),
        "reminders": {"all": OccasionReminder.query.count(), "d30": None, "d7": None},
    }

    card_by_tpl = (
        db.session.query(Card.template, func.count(Card.id))
        .group_by(Card.template)
        .order_by(func.count(Card.id).desc())
        .all()
    )
    remix_by_tpl = (
        db.session.query(Card.template, func.count(Card.id))
        .join(User, User.id == Card.user_id)
        .filter(User.email == guest_email)
        .group_by(Card.template)
        .order_by(func.count(Card.id).desc())
        .all()
    )
    game_by_type = (
        db.session.query(Game.game_type, Game.status, func.count(Game.id))
        .group_by(Game.game_type, Game.status)
        .all()
    )
    g_summary = {}
    for gtype, gstatus, cnt in game_by_type:
        row = g_summary.setdefault(gtype, {"type": gtype, "total": 0, "active": 0, "done": 0})
        row["total"] += cnt
        if gstatus == "active":
            row["active"] += cnt
        else:
            row["done"] += cnt
    game_rows = sorted(g_summary.values(), key=lambda x: x["total"], reverse=True)

    recent_cards = (
        db.session.query(Card, User.email)
        .join(User, User.id == Card.user_id)
        .order_by(Card.created_at.desc())
        .limit(25)
        .all()
    )
    recent_games = (
        db.session.query(Game, User.email)
        .join(User, User.id == Game.user_id)
        .order_by(Game.updated_at.desc())
        .limit(25)
        .all()
    )
    recent_users = real_users_q.order_by(User.created_at.desc()).limit(25).all()

    return render_template(
        "admin.html",
        kpis=kpis,
        card_by_tpl=card_by_tpl,
        remix_by_tpl=remix_by_tpl,
        guest_email=guest_email,
        game_rows=game_rows,
        recent_cards=recent_cards,
        recent_games=recent_games,
        recent_users=recent_users,
        now=now,
    )


@bp.get("/robots.txt")
def robots():
    # Cards live at unguessable URLs and are also marked noindex; keep crawlers off them anyway.
    return Response("User-agent: *\nDisallow: /c/\nDisallow: /my\nDisallow: /create\nDisallow: /account\n",
                    mimetype="text/plain")


# ---- Account / GDPR rights --------------------------------------------------------------------
@bp.get("/account")
@login_required
def account():
    active = Card.query.filter(Card.user_id == current_user.id, Card.expires_at > utcnow()).count()
    return render_template("account.html", active=active)


@bp.get("/account/export")
@login_required
def export():
    """Right of access / portability: everything we hold about the signed-in person, as JSON."""
    cards = Card.query.filter_by(user_id=current_user.id).order_by(Card.created_at).all()
    payload = {
        "exported_at": utcnow().isoformat() + "Z",
        "account": {
            "email": current_user.email, "name": current_user.name,
            "sign_in_method": current_user.provider,
            "created_at": current_user.created_at.isoformat() + "Z",
            "terms_accepted_at": current_user.consent_at.isoformat() + "Z" if current_user.consent_at else None,
        },
        "cards": [{
            "link": f"{current_app.config['BASE_URL']}/c/{c.token}",
            "template": c.template, "headline": c.headline, "to": c.to_name, "from": c.from_name, "sign_off_wording": c.signoff,
            "message": c.message, "letter": c.letter, "emoji": c.emoji, "photo_count": len(c.photos), "has_video": c.video is not None, "recording_type": c.video.kind if c.video else None,
            "created_at": c.created_at.isoformat() + "Z", "deletes_at": c.expires_at.isoformat() + "Z",
            "times_opened": c.open_count, "email_me_when_opened": c.notify_open, "send_reminder_requested": c.remind_sender,
            "reminder_sent_at": c.reminder_sent_at.isoformat() + "Z" if c.reminder_sent_at else None,
            "whatsapp_number_held_for_reminder": decrypt_phone(c.sender_phone_enc) if c.sender_phone_enc else None,
            "unlocks_at": c.opens_at.isoformat() + "Z" if c.opens_at else None,
            "replies": [{"emoji": r.emoji, "note": r.note, "at": r.created_at.isoformat() + "Z"} for r in c.reactions],
        } for c in cards],
    }
    resp = Response(json.dumps(payload, indent=2, ensure_ascii=False), mimetype="application/json")
    resp.headers["Content-Disposition"] = 'attachment; filename="yule-love-this-my-data.json"'
    resp.headers["Cache-Control"] = "no-store"
    return resp


@bp.post("/account/delete")
@login_required
def delete_account():
    if request.form.get("confirm", "").strip().lower() != "delete":
        flash("Type DELETE to confirm.", "error")
        return redirect(url_for("pages.account"))
    user = current_user._get_current_object()
    photos = Photo.query.filter_by(user_id=user.id).all() + Video.query.filter_by(user_id=user.id).all()
    if not _delete_photo_objects(photos):
        db.session.rollback()
        flash("We couldn't remove all your photos just now, so nothing was deleted. Please try again shortly.", "error")
        return redirect(url_for("pages.account"))
    MagicLink.query.filter_by(email=user.email).delete()
    db.session.delete(user)  # cascades to cards
    db.session.commit()
    logout_user()
    session.clear()
    flash("Your account and everything in it has been deleted.", "ok")
    return redirect(url_for("pages.home"))
