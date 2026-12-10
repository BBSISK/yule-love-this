import smtplib
import ssl
from email.message import EmailMessage

from flask import current_app


def send_email(to, subject, body):
    cfg = current_app.config
    if not cfg.get("SMTP_HOST"):
        # Development fallback: show the email in the server log instead of sending it
        current_app.logger.warning("SMTP not configured. Email to %s:\n%s\n%s", to, subject, body)
        return False
    msg = EmailMessage()
    msg["From"] = cfg["MAIL_FROM"]
    msg["To"] = to
    msg["Subject"] = subject
    msg.set_content(body)
    context = ssl.create_default_context()
    port = cfg["SMTP_PORT"]
    if port == 465:
        server = smtplib.SMTP_SSL(cfg["SMTP_HOST"], port, timeout=10, context=context)
    else:
        server = smtplib.SMTP(cfg["SMTP_HOST"], port, timeout=10)
        server.starttls(context=context)
    try:
        if cfg.get("SMTP_USER"):
            server.login(cfg["SMTP_USER"], cfg["SMTP_PASSWORD"])
        server.send_message(msg)
    finally:
        server.quit()
    return True
