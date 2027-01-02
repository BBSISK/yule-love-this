"""Sign-in: Google (OIDC), Sign in with Apple, and single-use email magic links.

Everything ends up as one account per verified email address. We store no passwords.
"""
import hashlib
import re
import secrets
import time
from datetime import timedelta
from urllib.parse import urlparse

import jwt
from authlib.integrations.flask_client import OAuth
from flask import (Blueprint, abort, current_app, flash, redirect, render_template, request,
                   session, url_for)
from flask_login import current_user, login_user, logout_user

from extensions import csrf, limiter
from mailer import send_email
from models import MagicLink, User, db, utcnow

bp = Blueprint("auth", __name__)
oauth = OAuth()

EMAIL_RE = re.compile(r"^[^@\s]{1,64}@[^@\s]{1,255}\.[^@\s]{2,}$")


def init_oauth(app):
    oauth.init_app(app)
    cfg = app.config
    if cfg.get("GOOGLE_CLIENT_ID"):
        oauth.register(
            "google",
            client_id=cfg["GOOGLE_CLIENT_ID"],
            client_secret=cfg["GOOGLE_CLIENT_SECRET"],
            server_metadata_url="https://accounts.google.com/.well-known/openid-configuration",
            client_kwargs={"scope": "openid email profile"},
        )
    if cfg.get("APPLE_CLIENT_ID") and cfg.get("APPLE_PRIVATE_KEY"):
        oauth.register(
            "apple",
            client_id=cfg["APPLE_CLIENT_ID"],
            client_secret=_apple_client_secret(cfg),
            server_metadata_url="https://appleid.apple.com/.well-known/openid-configuration",
            client_kwargs={"scope": "openid email name", "response_mode": "form_post"},
        )


def _apple_client_secret(cfg):
    now = int(time.time())
    return jwt.encode(
        {"iss": cfg["APPLE_TEAM_ID"], "iat": now, "exp": now + 60 * 60 * 24 * 30,
         "aud": "https://appleid.apple.com", "sub": cfg["APPLE_CLIENT_ID"]},
        cfg["APPLE_PRIVATE_KEY"], algorithm="ES256", headers={"kid": cfg["APPLE_KEY_ID"]},
    )


def providers_enabled():
    return {
        "google": bool(current_app.config.get("GOOGLE_CLIENT_ID")),
        "apple": bool(current_app.config.get("APPLE_CLIENT_ID") and current_app.config.get("APPLE_PRIVATE_KEY")),
        "dev": current_app.config.get("DEV_LOGIN", False),
    }


def _safe_next(target):
    """Only allow same-site relative redirects."""
    if not target:
        return None
    p = urlparse(target)
    if p.scheme or p.netloc or not target.startswith("/") or target.startswith("//"):
        return None
    return target


def _redirect_uri(endpoint):
    from brand import request_base_url
    return request_base_url() + url_for(endpoint)


def _remember_consent():
    """The sign-in page makes people tick the terms + 16+ box before any sign-in method works."""
    if request.values.get("agree") != "1":
        flash("Please tick the box to confirm you're 16 or over and agree to the terms and privacy notice.", "error")
        return False
    session["agreed"] = True
    nxt = _safe_next(request.values.get("next"))
    if nxt:
        session["next"] = nxt
    return True


def _finish_login(email, name, provider):
    email = (email or "").strip().lower()
    if not EMAIL_RE.match(email):
        flash("We couldn't read an email address from that sign-in. Try another method.", "error")
        return redirect(url_for("auth.login"))
    user = User.query.filter_by(email=email).first()
    if not user:
        user = User(email=email, name=(name or "").strip()[:80] or None)
        db.session.add(user)
    if not user.consent_at:
        if not session.get("agreed"):
            db.session.rollback()
            flash("Please confirm the terms first, then sign in again.", "error")
            return redirect(url_for("auth.login"))
        user.consent_at = utcnow()
    if name and not user.name:
        user.name = name.strip()[:80]
    user.provider = provider
    db.session.commit()
    nxt = session.pop("next", None)
    session.clear()  # fresh session on login (prevents session fixation)
    login_user(user, remember=False)
    session.permanent = True
    return redirect(nxt or url_for("cards.create"))


@bp.get("/login")
def login():
    if current_user.is_authenticated:
        return redirect(url_for("cards.create"))
    nxt = _safe_next(request.args.get("next"))
    return render_template("login.html", providers=providers_enabled(), next=nxt)


@bp.post("/logout")
def logout():
    logout_user()
    session.clear()
    return redirect(url_for("pages.home"))


# ---- Google -----------------------------------------------------------------------------------
@bp.get("/auth/google")
@limiter.limit("30 per hour")
def google_start():
    if not providers_enabled()["google"]:
        abort(404)
    if not _remember_consent():
        return redirect(url_for("auth.login"))
    return oauth.google.authorize_redirect(_redirect_uri("auth.google_callback"))


@bp.get("/auth/google/callback")
def google_callback():
    if not providers_enabled()["google"]:
        abort(404)
    try:
        token = oauth.google.authorize_access_token()
    except Exception:
        current_app.logger.exception("Google sign-in failed")
        flash("Google sign-in didn't complete. Please try again.", "error")
        return redirect(url_for("auth.login"))
    info = token.get("userinfo") or {}
    if not info.get("email") or not info.get("email_verified", False):
        flash("Your Google email isn't verified, so we can't use it.", "error")
        return redirect(url_for("auth.login"))
    return _finish_login(info["email"], info.get("name"), "google")


# ---- Sign in with Apple -----------------------------------------------------------------------
@bp.get("/auth/apple")
@limiter.limit("30 per hour")
def apple_start():
    if not providers_enabled()["apple"]:
        abort(404)
    if not _remember_consent():
        return redirect(url_for("auth.login"))
    oauth.apple.client_secret = _apple_client_secret(current_app.config)
    return oauth.apple.authorize_redirect(_redirect_uri("auth.apple_callback"))


@bp.route("/auth/apple/callback", methods=["GET", "POST"])
@csrf.exempt  # Apple posts back cross-site; the OAuth `state` check protects this endpoint instead
def apple_callback():
    if not providers_enabled()["apple"]:
        abort(404)
    try:
        oauth.apple.client_secret = _apple_client_secret(current_app.config)
        token = oauth.apple.authorize_access_token()
    except Exception:
        current_app.logger.exception("Apple sign-in failed")
        flash("Apple sign-in didn't complete. Please try again.", "error")
        return redirect(url_for("auth.login"))
    info = token.get("userinfo") or {}
    verified = str(info.get("email_verified", "false")).lower() == "true"
    if not info.get("email") or not verified:
        flash("We couldn't get a verified email from Apple.", "error")
        return redirect(url_for("auth.login"))
    return _finish_login(info["email"], None, "apple")


# ---- Email magic link -------------------------------------------------------------------------
def _hash(token):
    return hashlib.sha256(token.encode()).hexdigest()


@bp.post("/auth/magic")
@limiter.limit("6 per hour; 20 per day")
def magic_start():
    if not _remember_consent():
        return redirect(url_for("auth.login"))
    email = (request.form.get("email") or "").strip().lower()
    if not EMAIL_RE.match(email):
        flash("That email address doesn't look right.", "error")
        return redirect(url_for("auth.login"))

    # Per-address throttle so nobody can mail-bomb a third party. Same response either way.
    recent = MagicLink.query.filter(MagicLink.email == email,
                                    MagicLink.expires_at > utcnow()).count()
    if recent < 4:
        token = secrets.token_urlsafe(32)
        db.session.add(MagicLink(
            token_hash=_hash(token), email=email,
            expires_at=utcnow() + timedelta(minutes=current_app.config["MAGIC_LINK_MINUTES"]),
        ))
        db.session.commit()
        from brand import request_base_url
        link = f"{request_base_url()}/auth/magic/{token}"
        try:
            send_email(
                email, "Your Yule Love This sign-in link",
                "Tap this link to sign in to Yule Love This:\n\n"
                f"{link}\n\n"
                f"It works once and expires in {current_app.config['MAGIC_LINK_MINUTES']} minutes. "
                "If you didn't ask for it, you can ignore this email.\n",
            )
        except Exception:
            current_app.logger.exception("Could not send magic link email")
    return render_template("check_email.html")


@bp.get("/auth/magic/<token>")
def magic_confirm(token):
    # A GET never signs anyone in: email scanners pre-fetch links and would burn the single-use token.
    # The person confirms with a button, which POSTs.
    return render_template("magic_confirm.html", token=token)


@bp.post("/auth/magic/verify")
@limiter.limit("20 per hour")
def magic_verify():
    token = request.form.get("token", "")
    link = MagicLink.query.filter_by(token_hash=_hash(token)).first()
    if not link or link.used_at or link.expires_at <= utcnow():
        flash("That sign-in link has expired or was already used. Please request a new one.", "error")
        return redirect(url_for("auth.login"))
    link.used_at = utcnow()
    db.session.commit()
    # Using a magic link implies the person ticked the box when they requested it
    session["agreed"] = True
    return _finish_login(link.email, None, "email")


# ---- Dev login (disabled in production) -------------------------------------------------------
@bp.post("/auth/dev")
def dev_login():
    if not current_app.config["DEV_LOGIN"]:
        abort(404)
    session["agreed"] = True
    return _finish_login("dev@example.com", "Dev Tester", "dev")
