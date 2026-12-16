from datetime import datetime, timedelta, timezone
import json
import secrets

from flask import current_app
from flask_login import UserMixin
from flask_sqlalchemy import SQLAlchemy

db = SQLAlchemy()


def utcnow():
    # Naive UTC datetimes everywhere (portable across SQLite/Postgres)
    return datetime.now(timezone.utc).replace(tzinfo=None)


class User(UserMixin, db.Model):
    __tablename__ = "users"
    id = db.Column(db.Integer, primary_key=True)
    email = db.Column(db.String(254), unique=True, nullable=False, index=True)
    name = db.Column(db.String(80))
    provider = db.Column(db.String(20))  # google | apple | email | dev (last used)
    created_at = db.Column(db.DateTime, default=utcnow, nullable=False)
    # GDPR: record that the person accepted the terms/privacy notice and confirmed they are 16+
    consent_at = db.Column(db.DateTime)
    cards = db.relationship("Card", backref="user", cascade="all, delete-orphan", lazy="dynamic")
    photos = db.relationship("Photo", backref="user", cascade="all, delete-orphan", lazy="dynamic")
    videos = db.relationship("Video", backref="user", cascade="all, delete-orphan", lazy="dynamic")


class Card(db.Model):
    __tablename__ = "cards"
    id = db.Column(db.Integer, primary_key=True)
    token = db.Column(db.String(32), unique=True, nullable=False, index=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False, index=True)
    template = db.Column(db.String(40), nullable=False)
    headline = db.Column(db.String(80), nullable=False)
    to_name = db.Column(db.String(80))
    from_name = db.Column(db.String(80), nullable=False)
    signoff = db.Column(db.String(60))  # wording before the sender's name; None = default "With love from", "" = just the name
    message = db.Column(db.Text, nullable=False)
    letter = db.Column(db.Text)  # optional longer letter, opened on tap
    notify_open = db.Column(db.Boolean, default=False, nullable=False)  # sender opted in to emails
    opens_at = db.Column(db.DateTime)  # naive UTC; card stays wrapped until then
    remind_sender = db.Column(db.Boolean, default=False, nullable=False)
    reminder_sent_at = db.Column(db.DateTime)
    sender_phone_enc = db.Column(db.Text)  # Fernet-encrypted E.164; cleared once the reminder is sent
    emoji_json = db.Column(db.Text, default="[]", nullable=False)
    created_at = db.Column(db.DateTime, default=utcnow, nullable=False)
    expires_at = db.Column(db.DateTime, nullable=False, index=True)
    open_count = db.Column(db.Integer, default=0, nullable=False)
    first_opened_at = db.Column(db.DateTime)
    photos = db.relationship("Photo", backref="card", order_by="Photo.position", lazy="select")
    video = db.relationship("Video", backref="card", uselist=False, lazy="select")
    reactions = db.relationship("Reaction", backref="card", cascade="all, delete-orphan",
                                order_by="Reaction.created_at", lazy="select")

    @staticmethod
    def new_token():
        return secrets.token_urlsafe(16)  # 128 bits, unguessable

    @staticmethod
    def default_expiry():
        return utcnow() + timedelta(days=current_app.config["CARD_RETENTION_DAYS"])

    @property
    def emoji(self):
        try:
            return json.loads(self.emoji_json or "[]")
        except ValueError:
            return []

    @property
    def is_locked(self):
        return bool(self.opens_at and utcnow() < self.opens_at)

    @property
    def days_left(self):
        return max(0, (self.expires_at - utcnow()).days)

    @property
    def is_expired(self):
        return self.expires_at <= utcnow()

    def public_config(self):
        """Exactly what the recipient's browser needs to render the card. Nothing about the sender's account."""
        return {
            "template": self.template,
            "headline": self.headline,
            "to": self.to_name or "",
            "from": self.from_name,
            "signoff": self.signoff,
            "message": self.message,
            "hasLetter": bool(self.letter),
            "hasVideo": self.video is not None,
            "videoKind": self.video.kind if self.video else None,
            "emoji": self.emoji,
            "photos": [f"/c/{self.token}/photo/{i}" for i, _ in enumerate(self.photos)],
        }


class Photo(db.Model):
    __tablename__ = "photos"
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False, index=True)
    card_id = db.Column(db.Integer, db.ForeignKey("cards.id"), index=True)  # null until attached to a card
    storage_key = db.Column(db.String(200), nullable=False, unique=True)
    position = db.Column(db.Integer, default=0, nullable=False)
    created_at = db.Column(db.DateTime, default=utcnow, nullable=False)


class Video(db.Model):
    """One optional short video per card. Same lifecycle as photos."""
    __tablename__ = "videos"
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False, index=True)
    card_id = db.Column(db.Integer, db.ForeignKey("cards.id"), index=True)  # null until attached
    storage_key = db.Column(db.String(200), nullable=False, unique=True)
    size = db.Column(db.Integer, nullable=False)
    duration = db.Column(db.Float)
    kind = db.Column(db.String(8), default="video", nullable=False, server_default="video")  # "video" or "audio" (voice note)
    created_at = db.Column(db.DateTime, default=utcnow, nullable=False)


class Reaction(db.Model):
    """A recipient's reply: one emoji and an optional short note. No identity or IP is stored."""
    __tablename__ = "reactions"
    id = db.Column(db.Integer, primary_key=True)
    card_id = db.Column(db.Integer, db.ForeignKey("cards.id"), nullable=False, index=True)
    emoji = db.Column(db.String(16), nullable=False)
    note = db.Column(db.String(200))
    created_at = db.Column(db.DateTime, default=utcnow, nullable=False)


class MagicLink(db.Model):
    """Single-use email sign-in links. Only a hash of the token is stored."""
    __tablename__ = "magic_links"
    id = db.Column(db.Integer, primary_key=True)
    token_hash = db.Column(db.String(64), unique=True, nullable=False)
    email = db.Column(db.String(254), nullable=False)
    expires_at = db.Column(db.DateTime, nullable=False, index=True)
    used_at = db.Column(db.DateTime)
