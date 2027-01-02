import logging
from datetime import timedelta

import click
from flask import Flask, jsonify, render_template, request
from werkzeug.middleware.proxy_fix import ProxyFix

from config import Config
from extensions import csrf, limiter, login_manager
from models import Card, Game, MagicLink, Photo, User, Video, db, utcnow
from storage import make_storage


def create_app(overrides=None):
    app = Flask(__name__)
    app.config.from_object(Config)
    if overrides:
        app.config.update(overrides)

    if not app.config["SECRET_KEY"]:
        raise RuntimeError("SECRET_KEY must be set in production.")
    if app.config["IS_PROD"]:
        # Render terminates TLS in front of us
        app.wsgi_app = ProxyFix(app.wsgi_app, x_for=1, x_proto=1, x_host=1)
        if app.config["CONTROLLER_NAME"].startswith("["):
            app.logger.warning("CONTROLLER_NAME/ADDRESS/EMAIL not set: the privacy policy shows placeholders.")

    logging.basicConfig(level=logging.INFO)

    db.init_app(app)
    csrf.init_app(app)
    limiter.init_app(app)
    login_manager.init_app(app)
    app.extensions["ylt_storage"] = make_storage(app.config)

    @login_manager.user_loader
    def load_user(user_id):
        return db.session.get(User, int(user_id))

    import auth, cards, games, group_cards, groups, pages, party_camera, push, resolutions, teasers
    auth.init_oauth(app)
    app.register_blueprint(auth.bp)
    app.register_blueprint(cards.bp)
    app.register_blueprint(games.bp)
    app.register_blueprint(groups.bp)
    app.register_blueprint(group_cards.bp)
    app.register_blueprint(pages.bp)
    app.register_blueprint(party_camera.bp)
    app.register_blueprint(push.bp)
    app.register_blueprint(resolutions.bp)
    app.register_blueprint(teasers.bp)

    @app.context_processor
    def inject_globals():
        from brand import current_brand
        b = current_brand()
        return {"retention_days": app.config["CARD_RETENTION_DAYS"],
                "controller": {"name": app.config["CONTROLLER_NAME"],
                               "address": app.config["CONTROLLER_ADDRESS"],
                               "email": app.config["CONTROLLER_EMAIL"]},
                "brand": b,
                "base_url": b["base_url"],
                "general_designs": __import__("catalog").GENERAL_DESIGNS}

    @app.context_processor
    def versioned_static():
        """Add ?v=<file timestamp> to static URLs so a changed script or stylesheet is never served stale from a browser cache."""
        import os
        from flask import url_for as _url_for

        def url_for(endpoint, **values):
            if endpoint == "static" and values.get("filename"):
                path = os.path.join(app.static_folder, values["filename"])
                try:
                    values["v"] = int(os.stat(path).st_mtime)
                except OSError:
                    pass
            return _url_for(endpoint, **values)

        return {"url_for": url_for}

    @app.after_request
    def security_headers(resp):
        resp.headers["Content-Security-Policy"] = (
            "default-src 'self'; img-src 'self' data: blob: https://tiles.maps.eox.at; "
            "style-src 'self' 'unsafe-inline'; worker-src 'self' blob:; "
            "script-src 'self'; connect-src 'self' https://tiles.maps.eox.at; media-src 'self'; "
            "font-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'"
        )
        resp.headers["X-Content-Type-Options"] = "nosniff"
        resp.headers["X-Frame-Options"] = "DENY"
        # "same-origin" keeps card links out of Referer headers sent elsewhere, but keeps CSRF's referer check working.
        resp.headers["Referrer-Policy"] = "same-origin"
        resp.headers["Permissions-Policy"] = "camera=(self), microphone=(self), geolocation=(), payment=(), interest-cohort=()"
        if app.config["IS_PROD"]:
            resp.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
        if request.path.startswith("/static/") and "Cache-Control" not in resp.headers:
            # Always revalidate (cheap 304s): otherwise browsers heuristically reuse a script from before the last deploy.
            resp.headers["Cache-Control"] = "no-cache"
        if request.path.startswith(("/c/", "/g/", "/my", "/create", "/account", "/auth", "/login", "/photos", "/api")):
            resp.headers["X-Robots-Tag"] = "noindex, nofollow"
            if "Cache-Control" not in resp.headers:
                resp.headers["Cache-Control"] = "no-store"
        return resp

    @app.errorhandler(404)
    def not_found(e):
        return render_template("error.html", code=404, title="Nothing here",
                               text="That page has wandered off into the snow."), 404

    @app.errorhandler(413)
    def too_big(e):
        if request.path.startswith("/api/"):
            return jsonify(error="That photo is too big. Please choose one under 12 MB."), 413
        return render_template("error.html", code=413, title="Too big", text="That file is too large."), 413

    @app.errorhandler(429)
    def slow_down(e):
        if request.path.startswith("/api/"):
            return jsonify(error="You're going a little fast. Please wait a moment and try again."), 429
        return render_template("error.html", code=429, title="Slow down, Santa",
                               text="Too many requests. Please wait a minute and try again."), 429

    @app.errorhandler(400)
    def bad_request(e):
        if request.path.startswith("/api/"):
            return jsonify(error="Something went wrong with that request. Please refresh and try again."), 400
        return render_template("error.html", code=400, title="Please refresh",
                               text="That form expired. Go back, refresh the page and try again."), 400

    register_cli(app)
    return app


def register_cli(app):
    @app.cli.command("init-db")
    def init_db():
        """Create tables if they don't exist (safe to run on every deploy)."""
        db.create_all()
        # create_all never alters existing tables, so add columns introduced after first deploy.
        from sqlalchemy import inspect, text
        cols = {c["name"] for c in inspect(db.engine).get_columns("cards")}
        for name, ddl in (("notify_open", "BOOLEAN NOT NULL DEFAULT FALSE"), ("opens_at", "TIMESTAMP"),
                          ("remind_sender", "BOOLEAN NOT NULL DEFAULT FALSE"), ("reminder_sent_at", "TIMESTAMP"),
                          ("sender_phone_enc", "TEXT")):
            if name not in cols:
                with db.engine.begin() as conn:
                    conn.execute(text(f"ALTER TABLE cards ADD COLUMN {name} {ddl}"))
                click.echo(f"Added cards.{name} column.")
        if "signoff" not in cols:
            with db.engine.begin() as conn:
                conn.execute(text("ALTER TABLE cards ADD COLUMN signoff VARCHAR(60)"))
            click.echo("Added cards.signoff column.")
        if "letter" not in cols:
            with db.engine.begin() as conn:
                conn.execute(text("ALTER TABLE cards ADD COLUMN letter TEXT"))
            click.echo("Added cards.letter column.")
        for name, ddl in (("event_date", "DATE"), ("event_time", "VARCHAR(5)"), ("event_location", "VARCHAR(160)")):
            if name not in cols:
                with db.engine.begin() as conn:
                    conn.execute(text(f"ALTER TABLE cards ADD COLUMN {name} {ddl}"))
                click.echo(f"Added cards.{name} column.")
        vcols = {c["name"] for c in inspect(db.engine).get_columns("videos")}
        if "kind" not in vcols:
            with db.engine.begin() as conn:
                conn.execute(text("ALTER TABLE videos ADD COLUMN kind VARCHAR(8) NOT NULL DEFAULT 'video'"))
            click.echo("Added videos.kind column.")
        gcols = {c["name"] for c in inspect(db.engine).get_columns("games")}
        if "pair_key" not in gcols:
            with db.engine.begin() as conn:
                conn.execute(text("ALTER TABLE games ADD COLUMN pair_key VARCHAR(120)"))
            click.echo("Added games.pair_key column.")
        if "nudged_at_move" not in gcols:
            with db.engine.begin() as conn:
                conn.execute(text("ALTER TABLE games ADD COLUMN nudged_at_move INTEGER"))
            click.echo("Added games.nudged_at_move column.")
        # Backfill pair_key for any games created before this column existed
        missing = Game.query.filter(Game.pair_key.is_(None)).all()
        if missing:
            for g in missing:
                g.pair_key = Game.make_pair_key(g.user_id, g.player_b_name)
            db.session.commit()
            click.echo(f"Backfilled pair_key for {len(missing)} games.")
        # Backfill lifetime rivalry_stats from existing finished games (only for pairs not yet seeded)
        from models import RivalryStat
        finished = Game.query.filter(Game.status.in_(("won_a", "won_b", "draw"))).all()
        existing_keys = {(r.pair_key, r.game_type) for r in RivalryStat.query.all()}
        grouped = {}
        for g in finished:
            pk = g.pair_key or Game.make_pair_key(g.user_id, g.player_b_name)
            k = (pk, g.game_type)
            if k in existing_keys:
                continue
            entry = grouped.setdefault(k, {"user_id": g.user_id, "opp_name": g.player_b_name, "a": 0, "b": 0, "d": 0})
            if g.status == "won_a":
                entry["a"] += 1
            elif g.status == "won_b":
                entry["b"] += 1
            elif g.status == "draw":
                entry["d"] += 1
        if grouped:
            for (pk, gt), vals in grouped.items():
                db.session.add(RivalryStat(
                    user_id=vals["user_id"],
                    pair_key=pk,
                    opp_name=vals["opp_name"],
                    game_type=gt,
                    wins_a=vals["a"],
                    wins_b=vals["b"],
                    draws=vals["d"],
                ))
            db.session.commit()
            click.echo(f"Backfilled {len(grouped)} lifetime rivalry stat rows.")
        click.echo("Database ready.")

    @app.cli.command("send-reminders")
    def send_reminders_cmd():
        """Send any sender reminders that are due (the hourly cron job calls the web app instead)."""
        from reminders import send_due_reminders
        click.echo(f"reminders: {send_due_reminders()}")

    @app.cli.command("purge")
    def purge():
        """Delete expired cards and their photos, abandoned uploads and old sign-in links.

        Run this daily (render.yaml sets up a cron job). It is what enforces the 30-day promise.
        """
        storage = app.extensions["ylt_storage"]
        now = utcnow()
        cards_deleted = photos_deleted = failures = 0

        for card in Card.query.filter(Card.expires_at <= now).all():
            ok = True
            for p in list(card.photos) + ([card.video] if card.video else []):
                try:
                    storage.delete(p.storage_key)
                    db.session.delete(p)
                    photos_deleted += 1
                except Exception:
                    app.logger.exception("purge: could not delete object %s", p.storage_key)
                    ok = False
            if ok:
                db.session.delete(card)
                cards_deleted += 1
            else:
                failures += 1
            db.session.commit()

        cutoff = now - timedelta(hours=app.config["ORPHAN_UPLOAD_HOURS"])
        for v in Video.query.filter(Video.card_id.is_(None), Video.created_at < cutoff).all():
            try:
                storage.delete(v.storage_key)
                db.session.delete(v)
            except Exception:
                app.logger.exception("purge: could not delete orphan video %s", v.storage_key)
                failures += 1
        for p in Photo.query.filter(Photo.card_id.is_(None), Photo.created_at < cutoff).all():
            try:
                storage.delete(p.storage_key)
                db.session.delete(p)
                photos_deleted += 1
            except Exception:
                app.logger.exception("purge: could not delete orphan %s", p.storage_key)
                failures += 1
        links = MagicLink.query.filter(MagicLink.expires_at < now - timedelta(days=1)).delete()
        games_deleted = Game.query.filter(Game.expires_at <= now).delete()
        db.session.commit()

        click.echo(f"purge: cards={cards_deleted} games={games_deleted} photos={photos_deleted} magic_links={links} failures={failures}")
        if failures:
            raise SystemExit(1)  # make the cron run show as failed so it gets noticed
