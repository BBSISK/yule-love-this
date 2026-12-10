"""Sender reminders: about 12 hours before a wrapped card unlocks, tell the sender to send the link.

WhatsApp (via Twilio's template API) if the sender gave a number and Twilio is configured, otherwise email.
The number is stored encrypted and deleted as soon as the reminder has gone out.
"""
import base64
import hashlib
import json
import re
import urllib.parse
from datetime import timedelta

import requests
from cryptography.fernet import Fernet, InvalidToken
from flask import current_app

from mailer import send_email
from models import Card, db, utcnow

REMIND_HOURS_BEFORE = 12
_E164 = re.compile(r"^\+[1-9]\d{7,14}$")


def normalise_phone(raw):
    """Return +E.164 or None. Accepts +353 87 123 4567, 00353..., or Irish local 087 123 4567."""
    s = re.sub(r"[\s\-().]", "", str(raw or ""))
    if s.startswith("00"):
        s = "+" + s[2:]
    elif s.startswith("0") and not s.startswith("+"):
        s = "+353" + s[1:]
    return s if _E164.match(s) else None


def _fernet():
    cfg = current_app.config
    secret = cfg.get("PHONE_ENCRYPTION_KEY") or cfg["SECRET_KEY"]
    return Fernet(base64.urlsafe_b64encode(hashlib.sha256(("ylt-phone:" + secret).encode()).digest()))


def encrypt_phone(e164):
    return _fernet().encrypt(e164.encode()).decode()


def decrypt_phone(token):
    try:
        return _fernet().decrypt(token.encode()).decode()
    except (InvalidToken, AttributeError):
        return None


def whatsapp_enabled():
    c = current_app.config
    return all(c.get(k) for k in ("TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN", "TWILIO_WHATSAPP_FROM", "TWILIO_TEMPLATE_SENDER_REMINDER"))


def send_whatsapp_template(to_e164, content_sid, variables):
    c = current_app.config
    frm = c["TWILIO_WHATSAPP_FROM"]
    frm = frm if frm.startswith("whatsapp:") else "whatsapp:" + frm
    r = requests.post(
        f"https://api.twilio.com/2010-04-01/Accounts/{c['TWILIO_ACCOUNT_SID']}/Messages.json",
        auth=(c["TWILIO_ACCOUNT_SID"], c["TWILIO_AUTH_TOKEN"]),
        data={"From": frm, "To": "whatsapp:" + to_e164, "ContentSid": content_sid,
              "ContentVariables": json.dumps(variables)},
        timeout=15,
    )
    if r.status_code >= 300:
        raise RuntimeError(f"Twilio {r.status_code}: {r.text[:200]}")


def _email_body(card, url):
    from cards import _nice_date  # local import: cards imports this module
    who = card.to_name or "them"
    wa = "https://wa.me/?text=" + urllib.parse.quote(f"🎄 {card.from_name} made you a pop-up Christmas card! It unlocks {_nice_date(card.opens_at)}. Open it here 👉 {url}")
    return (f"Your card for {who} unlocks soon ({_nice_date(card.opens_at)}).\n\n"
            f"Send it now so they get the countdown and the surprise:\n{wa}\n\n"
            f"Or copy the link: {url}\n\n"
            f"You're getting this because you ticked \"Remind me to send it\" when you made the card. This is the only reminder we'll send.")


def send_due_reminders():
    """Send every reminder that has come due. Safe to call hourly. Returns counts."""
    now = utcnow()
    due = (Card.query.filter(Card.remind_sender.is_(True), Card.reminder_sent_at.is_(None),
                             Card.opens_at.isnot(None), Card.expires_at > now,
                             Card.opens_at <= now + timedelta(hours=REMIND_HOURS_BEFORE)).all())
    sent = failed = 0
    for card in due:
        url = f"{current_app.config['BASE_URL']}/c/{card.token}"
        done = False
        phone = decrypt_phone(card.sender_phone_enc) if card.sender_phone_enc else None
        if phone and whatsapp_enabled():
            try:
                send_whatsapp_template(phone, current_app.config["TWILIO_TEMPLATE_SENDER_REMINDER"],
                                       {"1": card.to_name or "them", "2": url})
                done = True
            except Exception:
                current_app.logger.exception("WhatsApp reminder failed for card %s; falling back to email", card.id)
        if not done:
            try:
                send_email(card.user.email, f"🎁 Time to send your card to {card.to_name or 'them'}", _email_body(card, url))
                done = True
            except Exception:
                current_app.logger.exception("Email reminder failed for card %s", card.id)
        if done:
            card.reminder_sent_at = now
            card.sender_phone_enc = None   # the number is deleted as soon as it has been used
            sent += 1
        else:
            failed += 1
        db.session.commit()
    return {"sent": sent, "failed": failed}
