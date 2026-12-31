"""Sender reminders: the morning a wrapped card unlocks (8am Dublin), tell the sender it is open so they can nudge the recipient.

Message 1 is the countdown link the sender shares when making the card; this is message 2.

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

REMIND_HOURS_AFTER_UNLOCK = 8   # opens_at is Dublin midnight, so +8h is 8am Dublin all year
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
    return all(c.get(k) for k in ("TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN", "TWILIO_WHATSAPP_FROM", "TWILIO_TEMPLATE_SENDER_UNLOCKED"))


def game_whatsapp_enabled():
    c = current_app.config
    return all(c.get(k) for k in ("TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN", "TWILIO_WHATSAPP_FROM", "TWILIO_TEMPLATE_GAME_TURN"))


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
    import catalog  # local import, like _nice_date above
    wa = "https://wa.me/?text=" + urllib.parse.quote(f"{catalog.share_line(card.from_name, card.template)} It's open now, tap to see it: {url}")
    return (f"Your card for {who} is unlocked and open now.\n\n"
            f"Give them a nudge so they open it today:\n{wa}\n\n"
            f"Or copy the link: {url}\n\n"
            f"You're getting this because you ticked \"Remind me to send it\" when you made the card. This is the only reminder we'll send.")


def send_due_reminders():
    """Send every reminder that has come due. Safe to call hourly. Returns counts."""
    now = utcnow()
    due = (Card.query.filter(Card.remind_sender.is_(True), Card.reminder_sent_at.is_(None),
                             Card.opens_at.isnot(None), Card.expires_at > now,
                             Card.opens_at <= now - timedelta(hours=REMIND_HOURS_AFTER_UNLOCK)).all())
    sent = failed = 0
    for card in due:
        url = f"{current_app.config['BASE_URL']}/c/{card.token}"
        done = False
        phone = decrypt_phone(card.sender_phone_enc) if card.sender_phone_enc else None
        if phone and whatsapp_enabled():
            try:
                send_whatsapp_template(phone, current_app.config["TWILIO_TEMPLATE_SENDER_UNLOCKED"],
                                       {"1": card.to_name or "them", "2": url})
                done = True
            except Exception:
                current_app.logger.exception("WhatsApp reminder failed for card %s; falling back to email", card.id)
        if not done:
            try:
                send_email(card.user.email, f"🎄 Your card for {card.to_name or 'them'} is open: send them a nudge", _email_body(card, url))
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

    # Annual on-the-day reminders for saved Birthdays & Anniversaries (persist beyond 30-day card expiry).
    from models import OccasionReminder
    today = now.date()
    occ_due = (
        OccasionReminder.query.filter(
            OccasionReminder.occasion_month == today.month,
            OccasionReminder.occasion_day == today.day,
            (OccasionReminder.last_sent_year.is_(None)) | (OccasionReminder.last_sent_year != today.year),
        ).all()
    )
    occ_sent = 0
    for r in occ_due:
        try:
            emoji = "🎂" if r.occasion_type == "birthday" else "🥂"
            label = "Birthday" if r.occasion_type == "birthday" else "Anniversary"
            create_url = f"{current_app.config['BASE_URL']}/create?cat=celebrations"
            my_url = f"{current_app.config['BASE_URL']}/my"
            subj = f"{emoji} Reminder: It's {r.person_name}'s {label} today!"
            body = (
                f"Just a quick heads-up — it's {r.person_name}'s {label} ({r.date_label}) today!\n\n"
                f"Make a 3D pop-up {label.lower()} card in under a minute:\n{create_url}\n\n"
                f"You can manage or remove this annual reminder anytime in My cards:\n{my_url}"
            )
            send_email(r.user.email, subj, body)
            r.last_sent_year = today.year
            occ_sent += 1
        except Exception:
            current_app.logger.exception("Occasion reminder failed for id %s", r.id)
            failed += 1
        db.session.commit()

    return {"sent": sent, "occasion_sent": occ_sent, "failed": failed}


def send_due_game_whatsapp_reminders():
    """Send at most one WhatsApp reminder per 24h per opted-in player whose turn it is.
    Deletes phone numbers automatically once a game ends or expires."""
    from models import Game, GameReminder
    now = utcnow()
    cutoff = now - timedelta(hours=24)
    sent = failed = cleaned = 0

    all_rems = GameReminder.query.all()
    if not all_rems:
        return {"sent": 0, "failed": 0, "cleaned": 0}

    from games import _game_label, _player_url
    enabled = game_whatsapp_enabled()
    sid = current_app.config.get("TWILIO_TEMPLATE_GAME_TURN")

    for rem in all_rems:
        game = db.session.get(Game, rem.game_id)
        if not game or game.status != "active" or game.expires_at <= now:
            db.session.delete(rem)
            cleaned += 1
            continue
        if not enabled:
            continue
        if game.turn != rem.role:
            continue
        # Only nudge once the turn has been waiting >= 24h and we haven't nudged in the last 24h
        if game.updated_at and game.updated_at > cutoff:
            continue
        if rem.last_sent_at and rem.last_sent_at > cutoff:
            continue
        phone = decrypt_phone(rem.phone_enc)
        if not phone:
            db.session.delete(rem)
            cleaned += 1
            continue
        opp = game.player_b_name if rem.role == "a" else game.player_a_name
        tok = game.token_a if rem.role == "a" else game.token_b
        match_label = f"{_game_label(game.game_type)} vs {opp}"
        url = f"{_player_url(tok)}?m={game.move_count}"
        try:
            send_whatsapp_template(phone, sid, {"1": match_label, "2": url})
            rem.last_sent_at = now
            sent += 1
        except Exception:
            current_app.logger.exception("Game WhatsApp reminder failed for game %s role %s", game.id, rem.role)
            failed += 1
    db.session.commit()
    return {"sent": sent, "failed": failed, "cleaned": cleaned}
