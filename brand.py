"""Host-aware multi-brand config so Wotacard.com and Yule Love This share one codebase & database."""
from flask import current_app, has_request_context, request


def _host():
    if not has_request_context():
        return ""
    return (request.host or "").split(":", 1)[0].lower()


def is_wotacard():
    h = _host()
    return h == "wotacard.com" or h.endswith(".wotacard.com")


def request_base_url():
    """Return the canonical base URL for the active host (safe outside request context too)."""
    if is_wotacard():
        return "https://wotacard.com"
    return current_app.config["BASE_URL"].rstrip("/")


def current_brand():
    if is_wotacard():
        return {
            "id": "wotacard",
            "name": "Wotacard",
            "domain": "wotacard.com",
            "base_url": "https://wotacard.com",
            "tagline": "Cards, invites & games that pop out of WhatsApp.",
            "og_image": "img/og-bday-candles.jpg",
            "default_cat": "birthdays",
            "demo": {
                "template": "bday-candles",
                "headline": "Happy Birthday!",
                "to": "",
                "from": "Your Crew",
                "message": "Tap the card and make a wish! Make one for someone you love, and send it on WhatsApp in under a minute.",
                "emoji": ["🎂", "🎈", "✨", "🎉"],
                "photos": [],
            },
        }
    return {
        "id": "ylt",
        "name": "Yule Love This",
        "domain": "yule-love-this.onrender.com",
        "base_url": current_app.config["BASE_URL"].rstrip("/"),
        "tagline": "Cards, invites & games that pop out of WhatsApp.",
        "og_image": "img/og-birthday.jpg",
        "default_cat": "birthdays",
        "demo": {
            "template": "birthday",
            "headline": "Happy Birthday!",
            "to": "",
            "from": "Your Crew",
            "message": "Tap the card and watch it pop. Make one for someone you love, and send it on WhatsApp in under a minute.",
            "emoji": ["🎂", "🎈", "✨", "🎉"],
            "photos": [],
        },
    }
