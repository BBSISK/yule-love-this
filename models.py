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
    event_date = db.Column(db.Date)  # optional party invitation date
    event_time = db.Column(db.String(5))  # optional HH:MM (24h)
    event_location = db.Column(db.String(160))  # optional venue / address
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
    rsvps = db.relationship("RSVP", backref="card", cascade="all, delete-orphan",
                            order_by="RSVP.created_at", lazy="select")

    @staticmethod
    def new_token():
        return secrets.token_urlsafe(16)

    @staticmethod
    def make_pair_key(user_id, player_b_name):
        return f"{user_id}:{(player_b_name or '').strip().lower()}"[:120]  # 128 bits, unguessable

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

    def event_label(self):
        parts = []
        if self.event_date:
            parts.append(f"{self.event_date.strftime('%a')} {self.event_date.day} {self.event_date.strftime('%b %Y')}")
        if self.event_time:
            parts.append(self.event_time)
        return " · ".join(parts)

    def rsvp_summary(self):
        going_people = sum(r.guests for r in self.rsvps if r.status == "going")
        going_count = sum(1 for r in self.rsvps if r.status == "going")
        maybe_count = sum(1 for r in self.rsvps if r.status == "maybe")
        declined_count = sum(1 for r in self.rsvps if r.status == "declined")
        return {
            "going": going_count,
            "goingGuests": going_people,
            "maybe": maybe_count,
            "declined": declined_count,
            "total": len(self.rsvps),
        }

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
            "eventDate": self.event_date.isoformat() if self.event_date else "",
            "eventTime": self.event_time or "",
            "eventLocation": self.event_location or "",
            "eventLabel": self.event_label(),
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


class RSVP(db.Model):
    """A guest's RSVP response on a Party Invitation card. Updated in place if the same name submits again."""
    __tablename__ = "rsvps"
    id = db.Column(db.Integer, primary_key=True)
    card_id = db.Column(db.Integer, db.ForeignKey("cards.id"), nullable=False, index=True)
    guest_name = db.Column(db.String(80), nullable=False)
    name_key = db.Column(db.String(80), nullable=False, index=True)  # lowercased, stripped for upsert
    status = db.Column(db.String(12), nullable=False)  # going | maybe | declined
    guests = db.Column(db.Integer, default=1, nullable=False)  # total attending including guest (1..6)
    note = db.Column(db.String(200))
    created_at = db.Column(db.DateTime, default=utcnow, nullable=False)
    updated_at = db.Column(db.DateTime, default=utcnow, onupdate=utcnow, nullable=False)


class MagicLink(db.Model):
    """Single-use email sign-in links. Only a hash of the token is stored."""
    __tablename__ = "magic_links"
    id = db.Column(db.Integer, primary_key=True)
    token_hash = db.Column(db.String(64), unique=True, nullable=False)
    email = db.Column(db.String(254), nullable=False)
    expires_at = db.Column(db.DateTime, nullable=False, index=True)
    used_at = db.Column(db.DateTime)


class Game(db.Model):
    """Turn-based 1:1 game shared back and forth via private player links on WhatsApp."""
    __tablename__ = "games"
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False, index=True)
    series_id = db.Column(db.String(32), nullable=False, index=True)
    pair_key = db.Column(db.String(120), index=True)  # "<user_id>:<lower opp name>" for persistent head-to-head stats
    game_type = db.Column(db.String(32), nullable=False, default="tictactoe")
    token_a = db.Column(db.String(32), unique=True, nullable=False, index=True)
    token_b = db.Column(db.String(32), unique=True, nullable=False, index=True)
    player_a_name = db.Column(db.String(80), nullable=False)
    player_b_name = db.Column(db.String(80), nullable=False)
    state_json = db.Column(db.Text, nullable=False, default="{}")
    turn = db.Column(db.String(1), nullable=False, default="a")  # "a" | "b"
    move_count = db.Column(db.Integer, nullable=False, default=0)
    status = db.Column(db.String(12), nullable=False, default="active")  # active | won_a | won_b | draw
    notify_turn = db.Column(db.Boolean, default=False, nullable=False)
    nudged_at_move = db.Column(db.Integer, nullable=True)  # last move_count we sent a 48h creator reminder email for
    created_at = db.Column(db.DateTime, default=utcnow, nullable=False)
    updated_at = db.Column(db.DateTime, default=utcnow, onupdate=utcnow, nullable=False)
    expires_at = db.Column(db.DateTime, nullable=False, index=True)

    @staticmethod
    def new_token():
        return secrets.token_urlsafe(16)

    @staticmethod
    def make_pair_key(user_id, player_b_name):
        return f"{user_id}:{(player_b_name or '').strip().lower()}"[:120]

    @staticmethod
    def default_expiry():
        return utcnow() + timedelta(days=current_app.config["CARD_RETENTION_DAYS"])

    @property
    def is_expired(self):
        return self.expires_at <= utcnow()

    @property
    def days_left(self):
        return max(0, (self.expires_at - utcnow()).days)

    @property
    def state(self):
        try:
            data = json.loads(self.state_json or "{}")
            if isinstance(data, dict):
                return data
        except ValueError:
            pass
        return {"board": [""] * 9, "last_move": None, "history": [], "win_line": None}

    def set_state(self, data):
        self.state_json = json.dumps(data, ensure_ascii=False)

    def role_for(self, token):
        if token == self.token_a:
            return "a"
        if token == self.token_b:
            return "b"
        return None


class RivalryStat(db.Model):
    """Lifetime head-to-head record per (user, opponent, game_type). Never expires with 30-day game cleanup."""
    __tablename__ = "rivalry_stats"
    __table_args__ = (
        db.UniqueConstraint("pair_key", "game_type", name="uq_rivalry_pair_game"),
    )

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False, index=True)
    pair_key = db.Column(db.String(120), nullable=False, index=True)
    opp_name = db.Column(db.String(80), nullable=False)
    game_type = db.Column(db.String(24), nullable=False)
    wins_a = db.Column(db.Integer, nullable=False, default=0)
    wins_b = db.Column(db.Integer, nullable=False, default=0)
    draws = db.Column(db.Integer, nullable=False, default=0)
    updated_at = db.Column(db.DateTime, default=utcnow, onupdate=utcnow, nullable=False)


class GroupChallenge(db.Model):
    """A private 1-to-many WhatsApp group challenge wrapping an external daily game (e.g. Craic the Map)."""
    __tablename__ = "group_challenges"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False, index=True)
    token = db.Column(db.String(32), unique=True, nullable=False, index=True)
    title = db.Column(db.String(60), nullable=False)
    game_slug = db.Column(db.String(24), nullable=False, default="craic")
    game_url = db.Column(db.String(240), nullable=False)
    host_name = db.Column(db.String(40), nullable=False)
    round_label = db.Column(db.String(40), nullable=True)
    note = db.Column(db.String(140), nullable=True)
    created_at = db.Column(db.DateTime, default=utcnow, nullable=False)
    expires_at = db.Column(db.DateTime, nullable=False, index=True)

    scores = db.relationship("GroupScore", backref="challenge", lazy="select", cascade="all, delete-orphan")

    @staticmethod
    def new_token():
        return secrets.token_urlsafe(12)

    @staticmethod
    def default_expiry():
        return utcnow() + timedelta(days=current_app.config["CARD_RETENTION_DAYS"])

    @property
    def is_expired(self):
        return self.expires_at <= utcnow()

    @property
    def days_left(self):
        return max(0, (self.expires_at - utcnow()).days)


class GroupScore(db.Model):
    __tablename__ = "group_scores"
    __table_args__ = (
        db.UniqueConstraint("challenge_id", "name_key", name="uq_group_score_player"),
    )

    id = db.Column(db.Integer, primary_key=True)
    challenge_id = db.Column(db.Integer, db.ForeignKey("group_challenges.id"), nullable=False, index=True)
    player_name = db.Column(db.String(40), nullable=False)
    name_key = db.Column(db.String(40), nullable=False)
    score = db.Column(db.Integer, nullable=False)
    note = db.Column(db.String(140), nullable=True)
    submitted_at = db.Column(db.DateTime, default=utcnow, onupdate=utcnow, nullable=False)


class PushSubscription(db.Model):
    """Browser Web Push subscription bound to one player's game link (deleted with the game)."""
    __tablename__ = "push_subscriptions"

    id = db.Column(db.Integer, primary_key=True)
    game_id = db.Column(db.Integer, db.ForeignKey("games.id", ondelete="CASCADE"), nullable=False, index=True)
    role = db.Column(db.String(1), nullable=False)  # "a" | "b"
    endpoint = db.Column(db.Text, unique=True, nullable=False)
    p256dh = db.Column(db.String(255), nullable=False)
    auth = db.Column(db.String(128), nullable=False)
    created_at = db.Column(db.DateTime, default=utcnow, nullable=False)


class OccasionReminder(db.Model):
    """Annual day-before reminder for Birthday or Anniversary cards (persists beyond 30-day card expiry)."""
    __tablename__ = "occasion_reminders"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False, index=True)
    occasion_type = db.Column(db.String(20), nullable=False)  # "birthday" | "anniversary"
    person_name = db.Column(db.String(60), nullable=False)
    occasion_month = db.Column(db.Integer, nullable=False)    # 1..12
    occasion_day = db.Column(db.Integer, nullable=False)      # 1..31
    last_sent_year = db.Column(db.Integer, nullable=True)
    created_at = db.Column(db.DateTime, default=utcnow, nullable=False)

    user = db.relationship("User", backref=db.backref("occasion_reminders", lazy="select"))

    @property
    def date_label(self):
        import calendar
        m = calendar.month_abbr[self.occasion_month] if 1 <= self.occasion_month <= 12 else ""
        return f"{self.occasion_day} {m}"


class ResolutionTracker(db.Model):
    """Zero-PII solo 2027 resolution tracker accessed purely via private capability token."""
    __tablename__ = "resolutions"

    id = db.Column(db.Integer, primary_key=True)
    token = db.Column(db.String(32), unique=True, nullable=False, index=True)
    nickname = db.Column(db.String(40))
    items_json = db.Column(db.Text, nullable=False, default="[]")
    checkins_json = db.Column(db.Text, nullable=False, default="{}")
    created_at = db.Column(db.DateTime, default=utcnow, nullable=False)
    updated_at = db.Column(db.DateTime, default=utcnow, onupdate=utcnow, nullable=False)
    expires_at = db.Column(db.DateTime, nullable=False, index=True)

    @staticmethod
    def new_token():
        return secrets.token_urlsafe(16)

    @property
    def items(self):
        try:
            data = json.loads(self.items_json or "[]")
            return data if isinstance(data, list) else []
        except ValueError:
            return []

    @property
    def checkins(self):
        try:
            data = json.loads(self.checkins_json or "{}")
            return data if isinstance(data, dict) else {}
        except ValueError:
            return {}

    def set_items(self, items):
        self.items_json = json.dumps(items)

    def set_checkins(self, checkins):
        self.checkins_json = json.dumps(checkins)


class GroupCard(db.Model):
    """Many-to-one group-signed keepsake card (birthdays, leaving dos, weddings, etc.)."""
    __tablename__ = "group_cards"

    id = db.Column(db.Integer, primary_key=True)
    token = db.Column(db.String(32), unique=True, nullable=False, index=True)       # recipient reveal link (/s/<token>)
    sign_token = db.Column(db.String(32), unique=True, nullable=False, index=True)  # group signing link (/s/<sign_token>/sign)
    occasion = db.Column(db.String(40), nullable=False, default="Birthday")
    to_name = db.Column(db.String(80), nullable=False)
    title = db.Column(db.String(100), nullable=False)
    created_by = db.Column(db.String(80), nullable=False)
    created_at = db.Column(db.DateTime, default=utcnow, nullable=False)
    expires_at = db.Column(db.DateTime, nullable=False, index=True)
    signatures = db.relationship("GroupSignature", backref="group_card", cascade="all, delete-orphan",
                                 order_by="GroupSignature.created_at", lazy="select")

    @staticmethod
    def new_token():
        return secrets.token_urlsafe(16)


class GroupSignature(db.Model):
    __tablename__ = "group_signatures"

    id = db.Column(db.Integer, primary_key=True)
    group_card_id = db.Column(db.Integer, db.ForeignKey("group_cards.id"), nullable=False, index=True)
    signer_name = db.Column(db.String(80), nullable=False)
    message = db.Column(db.Text, nullable=False)
    photo_key = db.Column(db.String(200), unique=True)
    created_at = db.Column(db.DateTime, default=utcnow, nullable=False)


class PartyPhoto(db.Model):
    """Guest-uploaded Polaroid snaps for Party Invitation disposable cameras."""
    __tablename__ = "party_photos"

    id = db.Column(db.Integer, primary_key=True)
    card_id = db.Column(db.Integer, db.ForeignKey("cards.id", ondelete="CASCADE"), nullable=False, index=True)
    guest_name = db.Column(db.String(60))
    caption = db.Column(db.String(120))
    storage_key = db.Column(db.String(200), unique=True, nullable=False)
    created_at = db.Column(db.DateTime, default=utcnow, nullable=False)


class GameReminder(db.Model):
    """Opt-in encrypted WhatsApp number for max-1/day turn reminders. Auto-deleted when game ends."""
    __tablename__ = "game_reminders"
    __table_args__ = (db.UniqueConstraint("game_id", "role", name="uq_game_reminder_game_role"),)

    id = db.Column(db.Integer, primary_key=True)
    game_id = db.Column(db.Integer, db.ForeignKey("games.id", ondelete="CASCADE"), nullable=False, index=True)
    role = db.Column(db.String(1), nullable=False)  # "a" | "b"
    phone_enc = db.Column(db.Text, nullable=False)
    last_sent_at = db.Column(db.DateTime, nullable=True)
    created_at = db.Column(db.DateTime, default=utcnow, nullable=False)


class PlayerReminderPref(db.Model):
    """Cross-game WhatsApp reminder opt-in keyed by an unguessable cookie token (and optional user_id)."""
    __tablename__ = "player_reminder_prefs"

    id = db.Column(db.Integer, primary_key=True)
    token = db.Column(db.String(32), unique=True, nullable=False, index=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    phone_enc = db.Column(db.Text, nullable=False)
    created_at = db.Column(db.DateTime, default=utcnow, nullable=False)

    @staticmethod
    def new_token():
        return secrets.token_urlsafe(16)
