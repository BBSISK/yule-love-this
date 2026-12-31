"""Configuration for Yule Love This. Everything secret comes from environment variables."""
import os


def _bool(name, default=False):
    return os.environ.get(name, str(default)).strip().lower() in ("1", "true", "yes", "on")


def _db_url():
    url = os.environ.get("DATABASE_URL", "")
    if not url:
        return "sqlite:///" + os.path.join(os.path.dirname(os.path.abspath(__file__)), "instance", "yule.db")
    # Render/Heroku style URLs
    if url.startswith("postgres://"):
        url = url.replace("postgres://", "postgresql+psycopg2://", 1)
    elif url.startswith("postgresql://"):
        url = url.replace("postgresql://", "postgresql+psycopg2://", 1)
    return url


class Config:
    ENV_NAME = os.environ.get("APP_ENV", "development")  # "production" on Render
    IS_PROD = ENV_NAME == "production"

    SECRET_KEY = os.environ.get("SECRET_KEY") or ("dev-only-not-secret" if not IS_PROD else None)
    SQLALCHEMY_DATABASE_URI = _db_url()
    SQLALCHEMY_ENGINE_OPTIONS = {"pool_pre_ping": True}
    SQLALCHEMY_TRACK_MODIFICATIONS = False

    # Public base URL, used to build the links people share (no trailing slash)
    BASE_URL = os.environ.get("BASE_URL", "http://localhost:5000").rstrip("/")

    # Sessions / cookies
    SESSION_COOKIE_NAME = "ylt_session"
    SESSION_COOKIE_HTTPONLY = True
    SESSION_COOKIE_SECURE = IS_PROD
    # Sign in with Apple posts back cross-site (response_mode=form_post), which needs SameSite=None.
    # Only loosened when Apple login is actually configured.
    SESSION_COOKIE_SAMESITE = "None" if (IS_PROD and os.environ.get("APPLE_CLIENT_ID")) else "Lax"
    PERMANENT_SESSION_LIFETIME = 60 * 60 * 24 * 30
    WTF_CSRF_TIME_LIMIT = None  # token valid for the session

    # Uploads
    MAX_CONTENT_LENGTH = 12 * 1024 * 1024  # 12 MB per request
    MAX_PHOTOS_PER_CARD = 3
    MAX_ACTIVE_CARDS_PER_USER = 100
    MAX_PENDING_UPLOADS_PER_USER = 12
    PHOTO_MAX_EDGE = 1600
    PHOTO_JPEG_QUALITY = 82

    # Retention: cards (and their photos) are deleted this many days after creation
    CARD_RETENTION_DAYS = int(os.environ.get("CARD_RETENTION_DAYS", "30"))
    ORPHAN_UPLOAD_HOURS = 24
    MAGIC_LINK_MINUTES = 15

    # Card content limits
    MAX_MESSAGE_CHARS = 400
    MAX_LETTER_CHARS = 2000
    MAX_VIDEO_SECONDS = 30
    # WhatsApp reminders through Twilio (optional; without these, reminders go by email)
    TWILIO_ACCOUNT_SID = os.environ.get("TWILIO_ACCOUNT_SID")
    TWILIO_AUTH_TOKEN = os.environ.get("TWILIO_AUTH_TOKEN")
    TWILIO_WHATSAPP_FROM = os.environ.get("TWILIO_WHATSAPP_FROM")
    TWILIO_TEMPLATE_SENDER_UNLOCKED = os.environ.get("TWILIO_TEMPLATE_SENDER_UNLOCKED")  # Content SID, HX...
    TWILIO_TEMPLATE_GAME_TURN = os.environ.get("TWILIO_TEMPLATE_GAME_TURN")  # Content SID, HX... ({{1}}=match, {{2}}=url)
    PHONE_ENCRYPTION_KEY = os.environ.get("PHONE_ENCRYPTION_KEY")  # optional; derived from SECRET_KEY if unset
    CRON_KEY = os.environ.get("CRON_KEY")
    # Comma-separated list of admin email addresses allowed to access /admin (e.g. "barry@example.com")
    ADMIN_EMAILS = {e.strip().lower() for e in (os.environ.get("ADMIN_EMAILS") or "").split(",") if e.strip()}
    MAX_HOLD_DAYS = 21          # a card can stay wrapped for at most this long
    MAX_REACTIONS_PER_CARD = 5
    MAX_REACTION_NOTE = 140
    MAX_VIDEO_MB = 25
    MAX_NAME_CHARS = 40
    MAX_HEADLINE_CHARS = 40
    MAX_EMOJI = 6
    CRAIC_THE_MAP_URL = (os.environ.get("CRAIC_THE_MAP_URL") or "https://craic-the-map.onrender.com").rstrip("/")
    # Optional Web Push (VAPID) for free native turn alerts on Android/Desktop/installed iOS PWA.
    VAPID_PUBLIC_KEY = (os.environ.get("VAPID_PUBLIC_KEY") or "").strip()
    VAPID_PRIVATE_KEY = (os.environ.get("VAPID_PRIVATE_KEY") or "").strip()
    VAPID_SUBJECT = (os.environ.get("VAPID_SUBJECT") or "mailto:hello@yule-love-this.onrender.com").strip()

    # OAuth
    GOOGLE_CLIENT_ID = os.environ.get("GOOGLE_CLIENT_ID")
    GOOGLE_CLIENT_SECRET = os.environ.get("GOOGLE_CLIENT_SECRET")
    APPLE_CLIENT_ID = os.environ.get("APPLE_CLIENT_ID")  # the Services ID
    APPLE_TEAM_ID = os.environ.get("APPLE_TEAM_ID")
    APPLE_KEY_ID = os.environ.get("APPLE_KEY_ID")
    APPLE_PRIVATE_KEY = (os.environ.get("APPLE_PRIVATE_KEY") or "").replace("\\n", "\n")

    # Object storage (Cloudflare R2). If R2_BUCKET is not set, photos go to local disk (dev only).
    R2_ACCOUNT_ID = os.environ.get("R2_ACCOUNT_ID")
    R2_ACCESS_KEY_ID = os.environ.get("R2_ACCESS_KEY_ID")
    R2_SECRET_ACCESS_KEY = os.environ.get("R2_SECRET_ACCESS_KEY")
    R2_BUCKET = os.environ.get("R2_BUCKET")
    R2_EU_JURISDICTION = _bool("R2_EU_JURISDICTION", True)
    LOCAL_UPLOAD_DIR = os.environ.get("LOCAL_UPLOAD_DIR") or os.path.join(os.path.dirname(os.path.abspath(__file__)), "instance", "uploads")

    # Outgoing email for magic links (any SMTP provider: Resend, Brevo, Postmark, ...)
    SMTP_HOST = os.environ.get("SMTP_HOST")
    SMTP_PORT = int(os.environ.get("SMTP_PORT", "587"))
    SMTP_USER = os.environ.get("SMTP_USER")
    SMTP_PASSWORD = os.environ.get("SMTP_PASSWORD")
    MAIL_FROM = os.environ.get("MAIL_FROM", "Yule Love This <hello@example.com>")

    # Who is the data controller? Shown in the privacy policy.
    CONTROLLER_NAME = os.environ.get("CONTROLLER_NAME", "[Your name or company]")
    CONTROLLER_ADDRESS = os.environ.get("CONTROLLER_ADDRESS", "[Your postal address, Ireland]")
    CONTROLLER_EMAIL = os.environ.get("CONTROLLER_EMAIL", "[privacy@yourdomain]")

    # Dev convenience: a one-click login button. Never allowed in production.
    DEV_LOGIN = _bool("DEV_LOGIN", False) and not IS_PROD

    RATELIMIT_STORAGE_URI = os.environ.get("RATELIMIT_STORAGE_URI", "memory://")
