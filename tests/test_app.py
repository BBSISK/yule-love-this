import io
from datetime import timedelta

from PIL import Image

from conftest import jpeg_bytes, login
from models import Card, MagicLink, Photo, User, db, utcnow


def upload(client, data=None, name="p.jpg"):
    return client.post("/api/photos", data={"file": (io.BytesIO(data or jpeg_bytes()), name)},
                       content_type="multipart/form-data")


def make_card(client, photos=(), **over):
    body = {"template": "snowy-village", "headline": "Merry Christmas!", "to": "Mum", "from": "Barry",
            "message": "Happy Christmas", "emoji": ["🎄", "❄️"], "photos": list(photos)}
    body.update(over)
    return client.post("/api/cards", json=body)


# ---- sign-in ----------------------------------------------------------------------------------
def test_magic_link_is_single_use_and_requires_consent(app, client):
    r = client.post("/auth/magic", data={"email": "a@example.com"})  # no consent tick
    assert r.status_code == 302
    with app.app_context():
        assert MagicLink.query.count() == 0
    token = login(client)
    assert client.get("/create").status_code == 200
    with app.app_context():
        assert User.query.filter_by(email="a@example.com").one().consent_at is not None
    c2 = app.test_client()
    r = c2.post("/auth/magic/verify", data={"token": token})  # replay
    assert r.status_code == 302 and "/login" in r.headers["Location"]
    assert c2.get("/create").status_code == 302


def test_get_on_magic_link_never_signs_in(app, client):
    import auth
    sent = {}
    auth.send_email = lambda to, s, body: sent.update(body=body)
    client.post("/auth/magic", data={"email": "b@example.com", "agree": "1"})
    token = sent["body"].split("/auth/magic/")[1].split()[0]
    fresh = app.test_client()
    assert fresh.get(f"/auth/magic/{token}").status_code == 200
    assert fresh.get("/create").status_code == 302  # still signed out


def test_anonymous_cannot_use_builder_apis(client):
    assert client.get("/create").status_code == 302
    assert upload(client).status_code == 302
    assert make_card(client).status_code == 302


# ---- photos -----------------------------------------------------------------------------------
def test_photo_metadata_is_stripped_and_oversize_resized(app, client):
    login(client)
    raw = jpeg_bytes(size=(3000, 2000), exif=True)
    assert Image.open(io.BytesIO(raw)).getexif().get(0x010F) == "TestCamera"
    pid = upload(client, raw).get_json()["id"]
    stored = client.get(f"/photos/{pid}").data
    im = Image.open(io.BytesIO(stored))
    assert max(im.size) <= 1600
    assert not im.getexif() and "exif" not in im.info


def test_rejects_non_images(client):
    login(client)
    r = upload(client, b"<script>alert(1)</script>", "evil.jpg")
    assert r.status_code == 400


def test_cannot_use_someone_elses_photo(app, client):
    login(client, "a@example.com")
    pid = upload(client).get_json()["id"]
    other = app.test_client()
    login(other, "b@example.com")
    assert other.get(f"/photos/{pid}").status_code == 404
    assert make_card(other, photos=[pid]).status_code == 400


# ---- cards ------------------------------------------------------------------------------------
def test_create_and_view_card_without_login(app, client):
    login(client)
    pid = upload(client).get_json()["id"]
    r = make_card(client, photos=[pid], message="<b>hi</b>")
    assert r.status_code == 201
    url = r.get_json()["url"]
    token = url.rsplit("/", 1)[1]
    guest = app.test_client()
    page = guest.get(f"/c/{token}")
    assert page.status_code == 200
    assert b"&lt;b&gt;hi&lt;/b&gt;" in page.data or b"\\u003cb\\u003ehi" in page.data  # escaped, never raw HTML
    assert b"<b>hi</b>" not in page.data
    assert guest.get(f"/c/{token}/photo/0").mimetype == "image/jpeg"
    assert guest.get(f"/c/{token}/photo/1").status_code == 404
    assert "noindex" in page.headers.get("X-Robots-Tag", "")
    assert guest.post(f"/c/{token}/opened").status_code == 204
    with app.app_context():
        assert Card.query.filter_by(token=token).one().open_count == 1


def test_card_validation(app, client):
    login(client)
    assert make_card(client, template="nope").status_code == 400
    assert make_card(client, **{"from": ""}).status_code == 400
    assert make_card(client, message="   ").status_code == 400
    r = make_card(client, emoji=["🎄", "💩", "x" * 50], message="m" * 999, headline="h" * 200)
    assert r.status_code == 201
    token = r.get_json()["url"].rsplit("/", 1)[1]
    with app.app_context():
        c = Card.query.filter_by(token=token).one()
        assert c.emoji == ["🎄"] and len(c.message) == 400 and len(c.headline) == 40


def test_unguessable_and_malformed_tokens(client):
    assert client.get("/c/short").status_code == 404
    assert client.get("/c/" + "a" * 22).status_code == 410


def test_expired_card_is_gone(app, client):
    login(client)
    pid = upload(client).get_json()["id"]
    token = make_card(client, photos=[pid]).get_json()["url"].rsplit("/", 1)[1]
    with app.app_context():
        c = Card.query.filter_by(token=token).one()
        c.expires_at = utcnow() - timedelta(seconds=1)
        db.session.commit()
    assert client.get(f"/c/{token}").status_code == 410
    assert client.get(f"/c/{token}/photo/0").status_code == 404


def test_default_expiry_is_30_days(app, client):
    login(client)
    token = make_card(client).get_json()["url"].rsplit("/", 1)[1]
    with app.app_context():
        c = Card.query.filter_by(token=token).one()
        assert 29 <= (c.expires_at - utcnow()).days <= 30


# ---- the 30-day promise -----------------------------------------------------------------------
def test_purge_deletes_expired_cards_photos_and_orphans(app, client):
    login(client)
    storage = app.extensions["ylt_storage"]
    keep_pid = upload(client).get_json()["id"]
    old_pid = upload(client).get_json()["id"]
    orphan_pid = upload(client).get_json()["id"]
    keep = make_card(client, photos=[keep_pid]).get_json()["url"].rsplit("/", 1)[1]
    old = make_card(client, photos=[old_pid]).get_json()["url"].rsplit("/", 1)[1]
    with app.app_context():
        Card.query.filter_by(token=old).one().expires_at = utcnow() - timedelta(minutes=1)
        orphan = db.session.get(Photo, orphan_pid)
        orphan.created_at = utcnow() - timedelta(hours=30)
        old_key = db.session.get(Photo, old_pid).storage_key
        orphan_key = orphan.storage_key
        keep_key = db.session.get(Photo, keep_pid).storage_key
        db.session.commit()
        assert storage.get(old_key) and storage.get(orphan_key)

    result = app.test_cli_runner().invoke(args=["purge"])
    assert result.exit_code == 0, result.output
    assert "cards=1" in result.output and "photos=2" in result.output

    with app.app_context():
        assert Card.query.filter_by(token=old).first() is None
        assert db.session.get(Photo, old_pid) is None and db.session.get(Photo, orphan_pid) is None
        assert Card.query.filter_by(token=keep).first() is not None
        assert storage.get(old_key) is None and storage.get(orphan_key) is None  # gone from storage, not just the DB
        assert storage.get(keep_key) is not None


# ---- GDPR rights ------------------------------------------------------------------------------
def test_export_and_account_deletion(app, client):
    login(client)
    storage = app.extensions["ylt_storage"]
    pid = upload(client).get_json()["id"]
    make_card(client, photos=[pid])
    data = client.get("/account/export").get_json()
    assert data["account"]["email"] == "a@example.com" and data["cards"][0]["photo_count"] == 1
    with app.app_context():
        key = db.session.get(Photo, pid).storage_key

    assert client.post("/account/delete", data={"confirm": "nope"}).status_code == 302
    with app.app_context():
        assert User.query.count() == 1
    client.post("/account/delete", data={"confirm": "DELETE"})
    with app.app_context():
        assert User.query.count() == 0 and Card.query.count() == 0 and Photo.query.count() == 0
        assert storage.get(key) is None


def test_security_headers(client):
    r = client.get("/")
    assert "script-src 'self'" in r.headers["Content-Security-Policy"]
    assert "unsafe-inline" not in r.headers["Content-Security-Policy"].split("script-src")[1].split(";")[0]
    assert r.headers["X-Frame-Options"] == "DENY"
    assert b"Disallow: /c/" in client.get("/robots.txt").data


def test_letter_is_optional_escaped_and_capped(app, client):
    login(client)
    r = make_card(client)
    token = r.get_json()["url"].rsplit("/", 1)[1]
    assert b"read-letter" not in client.get(f"/c/{token}").data

    r = make_card(client, letter="<b>Dear Mum</b>\nLove you\n" + "x" * 5000)
    assert r.status_code == 201
    token = r.get_json()["url"].rsplit("/", 1)[1]
    with app.app_context():
        c = Card.query.filter_by(token=token).one()
        assert c.letter and len(c.letter) <= 2000
    page = client.get(f"/c/{token}").data
    assert b"read-letter" in page and b"<b>Dear Mum" not in page and b"save-pic" in page
    assert client.get("/account/export").get_json()["cards"][-1]["letter"]


def test_init_db_adds_letter_column(app):
    from sqlalchemy import text
    with app.app_context():
        from models import db
        with db.engine.begin() as conn:
            conn.execute(text("ALTER TABLE cards DROP COLUMN letter"))
        r = app.test_cli_runner().invoke(args=["init-db"])
        assert "Added cards.letter" in r.output


# ---- video ------------------------------------------------------------------------------------
def _upload_video(client, path):
    with open(path, "rb") as f:
        return client.post("/api/videos", data={"file": (f, "clip.mp4")}, content_type="multipart/form-data")


def test_video_upload_strips_metadata_limits_length_and_streams_ranges(app, client):
    login(client)
    assert _upload_video(client, "/tmp/vt/long.mp4").status_code == 400        # over 30s
    bad = client.post("/api/videos", data={"file": (io.BytesIO(b"not a video at all"), "x.mp4")},
                      content_type="multipart/form-data")
    assert bad.status_code == 400

    r = _upload_video(client, "/tmp/vt/short.mp4")
    assert r.status_code == 200, r.get_json()
    vid = r.get_json()["id"]
    r = make_card(client, video=vid)
    assert r.status_code == 201
    token = r.get_json()["url"].rsplit("/", 1)[1]

    page = client.get(f"/c/{token}").data
    assert b"watch-video" in page

    full = client.get(f"/c/{token}/video")
    assert full.status_code == 200 and full.mimetype == "video/mp4"
    body = full.data
    assert body[4:8] == b"ftyp"
    assert b"53.3498" not in body and b"6.2603" not in body          # location tag removed
    part = client.get(f"/c/{token}/video", headers={"Range": "bytes=0-99"})
    assert part.status_code == 206 and len(part.data) == 100
    assert part.headers["Content-Range"] == f"bytes 0-99/{len(body)}"
    assert client.get(f"/c/{token}/video", headers={"Range": "bytes=999999999-"}).status_code == 416

    # a video can't be attached twice or by someone else
    assert make_card(client, video=vid).status_code == 400
    # deleting the card removes the video object too
    with app.app_context():
        from models import Video
        key = Video.query.one().storage_key
        card = Card.query.filter_by(token=token).one()
        import cards as cardsmod
        assert cardsmod.delete_card(card)
        assert Video.query.count() == 0
        assert app.extensions["ylt_storage"].get(key) is None


# ---- hold-until, reactions, opt-in emails -------------------------------------------------------
def _future(days):
    from datetime import date
    return (date.today() + timedelta(days=days)).isoformat()


def test_wrapped_card_reveals_nothing_until_its_date(app, client, monkeypatch):
    import cards as cardsmod
    sent = []
    monkeypatch.setattr(cardsmod, "send_email", lambda to, s, b: sent.append((to, s, b)))
    login(client)
    pid = client.post("/api/photos", data={"file": (io.BytesIO(jpeg_bytes()), "p.jpg")},
                      content_type="multipart/form-data").get_json()["id"]
    assert make_card(client, opens_on=_future(400)).status_code == 400
    assert make_card(client, opens_on="not-a-date").status_code == 400
    r = make_card(client, photos=[pid], opens_on=_future(5), message="SECRET TEXT", notify_open=True)
    assert r.status_code == 201 and "unlocks on" in r.get_json()["share_text"]
    token = r.get_json()["url"].rsplit("/", 1)[1]

    stranger = app.test_client()
    page = stranger.get(f"/c/{token}")
    assert page.status_code == 200 and b"SECRET TEXT" not in page.data and b"countdown" in page.data
    assert stranger.get(f"/c/{token}/photo/0").status_code == 404
    assert stranger.post(f"/c/{token}/opened").status_code == 204
    assert stranger.post(f"/c/{token}/react", json={"emoji": "❤️"}).status_code == 404
    with app.app_context():
        c = Card.query.filter_by(token=token).one()
        assert c.open_count == 0 and not sent
        c.opens_at = utcnow() - timedelta(minutes=1)      # the day arrives
        db.session.commit()
    assert b"SECRET TEXT" in stranger.get(f"/c/{token}").data
    assert stranger.get(f"/c/{token}/photo/0").status_code == 200


def test_owner_sees_wrapped_card_without_counting_as_an_open(app, client, monkeypatch):
    import cards as cardsmod
    sent = []
    monkeypatch.setattr(cardsmod, "send_email", lambda to, s, b: sent.append(b))
    login(client)
    r = make_card(client, opens_on=_future(3), message="OWNER SEES", notify_open=True)
    token = r.get_json()["url"].rsplit("/", 1)[1]
    assert b"OWNER SEES" in client.get(f"/c/{token}").data
    client.post(f"/c/{token}/opened")
    with app.app_context():
        assert Card.query.filter_by(token=token).one().open_count == 0
    assert not sent


def test_seen_email_is_opt_in_and_sent_once(app, client, monkeypatch):
    import cards as cardsmod
    sent = []
    monkeypatch.setattr(cardsmod, "send_email", lambda to, s, b: sent.append((to, s)))
    login(client, "sender@example.com")
    quiet = make_card(client).get_json()["url"].rsplit("/", 1)[1]
    loud = make_card(client, notify_open=True).get_json()["url"].rsplit("/", 1)[1]
    stranger = app.test_client()
    stranger.post(f"/c/{quiet}/opened")
    assert not sent                                   # default: no email
    stranger.post(f"/c/{loud}/opened"); stranger.post(f"/c/{loud}/opened")
    assert len(sent) == 1 and sent[0][0] == "sender@example.com"   # once, to the sender
    assert b"asked to be told" in stranger.get(f"/c/{loud}").data
    assert b"asked to be told" not in stranger.get(f"/c/{quiet}").data


def test_reactions_are_validated_capped_escaped_and_emailed_only_if_opted_in(app, client, monkeypatch):
    import cards as cardsmod
    sent = []
    monkeypatch.setattr(cardsmod, "send_email", lambda to, s, b: sent.append(b))
    login(client)
    token = make_card(client, notify_open=True).get_json()["url"].rsplit("/", 1)[1]
    stranger = app.test_client()
    assert stranger.post(f"/c/{token}/react", json={"emoji": "💩"}).status_code == 400
    assert stranger.post(f"/c/{token}/react", json={"emoji": "❤️", "note": "<b>Thanks</b> " + "x" * 500}).status_code == 200
    assert "Thanks" in sent[-1]
    with app.app_context():
        c = Card.query.filter_by(token=token).one()
        assert len(c.reactions) == 1 and len(c.reactions[0].note) <= 140
    for _ in range(4):
        stranger.post(f"/c/{token}/react", json={"emoji": "🎄"})
    assert stranger.post(f"/c/{token}/react", json={"emoji": "🎄"}).status_code == 429
    html = client.get("/my").data
    assert b"&lt;b&gt;Thanks" in html and b"<b>Thanks" not in html   # shown escaped to the sender
    assert len(client.get("/account/export").get_json()["cards"][-1]["replies"]) == 5

    quiet = make_card(client).get_json()["url"].rsplit("/", 1)[1]
    n = len(sent)
    stranger.post(f"/c/{quiet}/react", json={"emoji": "❤️"})
    assert len(sent) == n                                         # no opt-in, no email


def test_init_db_adds_new_card_columns(app):
    from sqlalchemy import text
    with app.app_context():
        with db.engine.begin() as conn:
            conn.execute(text("ALTER TABLE cards DROP COLUMN notify_open"))
            conn.execute(text("ALTER TABLE cards DROP COLUMN opens_at"))
        out = app.test_cli_runner().invoke(args=["init-db"]).output
        assert "cards.notify_open" in out and "cards.opens_at" in out


# ---- sender reminders ---------------------------------------------------------------------------
def _enable_whatsapp(app):
    app.config.update(TWILIO_ACCOUNT_SID="ACtest", TWILIO_AUTH_TOKEN="tok", TWILIO_WHATSAPP_FROM="whatsapp:+353000000000",
                      TWILIO_TEMPLATE_SENDER_UNLOCKED="HXtest", CRON_KEY="cron-secret")


def test_phone_numbers_are_normalised_and_stored_encrypted(app, client):
    from reminders import normalise_phone
    assert normalise_phone("087 123 4567") == "+353871234567"
    assert normalise_phone("+353 (87) 123-4567") == "+353871234567"
    assert normalise_phone("00353871234567") == "+353871234567"
    assert normalise_phone("12345") is None and normalise_phone("abc") is None

    _enable_whatsapp(app)
    login(client)
    assert make_card(client, opens_on=_future(3), remind_sender=True, whatsapp="nope").status_code == 400
    r = make_card(client, opens_on=_future(3), remind_sender=True, whatsapp="087 123 4567")
    assert r.status_code == 201
    token = r.get_json()["url"].rsplit("/", 1)[1]
    with app.app_context():
        raw = db.session.execute(db.text("select sender_phone_enc from cards")).scalar()
        assert raw and "871234567" not in raw and "353" not in raw   # encrypted at rest
        assert Card.query.filter_by(token=token).one().remind_sender is True
    # a reminder only makes sense with an unlock date
    r = make_card(client, remind_sender=True, whatsapp="087 123 4567")
    token2 = r.get_json()["url"].rsplit("/", 1)[1]
    with app.app_context():
        c = Card.query.filter_by(token=token2).one()
        assert c.remind_sender is False and c.sender_phone_enc is None


def test_reminder_goes_by_whatsapp_once_then_the_number_is_deleted(app, client, monkeypatch):
    import reminders
    _enable_whatsapp(app)
    calls, emails = [], []
    class R: status_code = 201; text = "ok"
    monkeypatch.setattr(reminders.requests, "post", lambda url, **kw: calls.append((url, kw)) or R())
    monkeypatch.setattr(reminders, "send_email", lambda *a: emails.append(a))
    login(client)
    token = make_card(client, opens_on=_future(3), remind_sender=True, whatsapp="087 123 4567", to="Mum").get_json()["url"].rsplit("/", 1)[1]
    with app.app_context():
        assert reminders.send_due_reminders() == {"sent": 0, "failed": 0}      # 3 days out: not due yet
        c = Card.query.filter_by(token=token).one()
        c.opens_at = utcnow() + timedelta(hours=1)                              # about to unlock: still not due
        db.session.commit()
        assert reminders.send_due_reminders() == {"sent": 0, "failed": 0}
        c = Card.query.filter_by(token=token).one()
        c.opens_at = utcnow() - timedelta(hours=9)                              # unlocked 9 hours ago: past 8am
        db.session.commit()
        assert reminders.send_due_reminders() == {"sent": 1, "failed": 0}
        assert reminders.send_due_reminders() == {"sent": 0, "failed": 0}      # only once
        c = Card.query.filter_by(token=token).one()
        assert c.reminder_sent_at and c.sender_phone_enc is None               # number deleted after use
    url, kw = calls[0]
    assert "ACtest" in url and kw["data"]["To"] == "whatsapp:+353871234567" and kw["data"]["ContentSid"] == "HXtest"
    assert f"/c/{token}" in kw["data"]["ContentVariables"] and "Mum" in kw["data"]["ContentVariables"]
    assert not emails


def test_reminder_falls_back_to_email_when_whatsapp_fails_or_no_number(app, client, monkeypatch):
    import reminders
    _enable_whatsapp(app)
    emails = []
    class Bad: status_code = 400; text = "template not approved"
    monkeypatch.setattr(reminders.requests, "post", lambda url, **kw: Bad())
    monkeypatch.setattr(reminders, "send_email", lambda to, s, b: emails.append((to, s, b)))
    login(client, "me@example.com")
    t1 = make_card(client, opens_on=_future(3), remind_sender=True, whatsapp="087 123 4567").get_json()["url"].rsplit("/", 1)[1]
    t2 = make_card(client, opens_on=_future(3), remind_sender=True).get_json()["url"].rsplit("/", 1)[1]
    t3 = make_card(client, opens_on=_future(3)).get_json()["url"].rsplit("/", 1)[1]          # no reminder asked
    with app.app_context():
        for t in (t1, t2, t3):
            Card.query.filter_by(token=t).one().opens_at = utcnow() - timedelta(hours=9)
        db.session.commit()
        assert reminders.send_due_reminders() == {"sent": 2, "failed": 0}
    assert len(emails) == 2 and emails[0][0] == "me@example.com" and "wa.me" in emails[0][2]


def test_cron_endpoint_needs_the_secret(app, client, monkeypatch):
    _enable_whatsapp(app)
    assert client.post("/internal/cron/reminders").status_code == 404
    assert client.post("/internal/cron/reminders", headers={"X-Cron-Key": "wrong"}).status_code == 404
    r = client.post("/internal/cron/reminders", headers={"X-Cron-Key": "cron-secret"})
    assert r.status_code == 200 and r.get_json() == {"sent": 0, "failed": 0}
    app.config["CRON_KEY"] = None
    assert client.post("/internal/cron/reminders", headers={"X-Cron-Key": ""}).status_code == 404


# ---- recordings made in the browser (video + voice note) ------------------------------------------
def _clip(tmp_path, kind, container, seconds=2):
    """Make a tiny test recording with the same ffmpeg the app uses."""
    import subprocess
    import imageio_ffmpeg
    out = tmp_path / f"{kind}.{container}"
    src = ["-f", "lavfi", "-i", f"sine=frequency=440:duration={seconds}"]
    if kind == "video":
        src = ["-f", "lavfi", "-i", f"testsrc=size=320x240:rate=15:duration={seconds}"] + src
        codec = ["-c:v", "libvpx", "-c:a", "libopus"] if container == "webm" else ["-c:v", "libx264", "-c:a", "aac"]
    else:
        codec = ["-c:a", "libopus"] if container == "webm" else ["-c:a", "aac"]
    subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(), "-y", "-loglevel", "error", *src, *codec, str(out)], check=True)
    return out.read_bytes()


def _post_recording(client, data, kind):
    return client.post("/api/recordings", data={"file": (io.BytesIO(data), "recording"), "kind": kind},
                       content_type="multipart/form-data")


def test_browser_recordings_become_clean_mp4_or_audio_and_play_back(app, client, tmp_path):
    login(client)
    # Chrome/Android style WebM video
    r = _post_recording(client, _clip(tmp_path, "video", "webm"), "video")
    assert r.status_code == 200, r.get_json()
    assert r.get_json()["kind"] == "video" and 1.5 < r.get_json()["seconds"] < 3
    token = make_card(client, video=r.get_json()["id"]).get_json()["url"].rsplit("/", 1)[1]
    v = client.get(f"/c/{token}/video")
    assert v.mimetype == "video/mp4" and v.data[4:8] == b"ftyp"
    assert b"Watch my video" in client.get(f"/c/{token}").data

    # Safari style MP4 voice note, and a WebM one
    for container in ("mp4", "webm"):
        r = _post_recording(client, _clip(tmp_path, "audio", container), "audio")
        assert r.status_code == 200, r.get_json()
        assert r.get_json()["kind"] == "audio"
        token = make_card(client, video=r.get_json()["id"]).get_json()["url"].rsplit("/", 1)[1]
        a = client.get(f"/c/{token}/video")
        assert a.mimetype == "audio/mp4" and a.data[4:8] == b"ftyp"
        part = client.get(f"/c/{token}/video", headers={"Range": "bytes=0-49"})
        assert part.status_code == 206 and len(part.data) == 50
        page = client.get(f"/c/{token}").data
        assert b"Play my voice note" in page and b"Watch my video" not in page


def test_recordings_reject_junk_playlists_and_long_clips(app, client, tmp_path):
    login(client)
    assert _post_recording(client, b"just some text, not media", "video").status_code == 400
    # an ffmpeg playlist that points at a local file must never be followed
    assert _post_recording(client, b"#EXTM3U\n#EXTINF:1,\n/etc/passwd\n", "audio").status_code == 400
    assert _post_recording(client, _clip(tmp_path, "audio", "webm"), "banana").status_code == 400
    assert _post_recording(client, _clip(tmp_path, "audio", "webm", seconds=40), "audio").status_code == 400   # over 30 s
    # a video recording must really contain video; an audio-only clip sent as video is refused
    assert _post_recording(client, _clip(tmp_path, "audio", "webm"), "video").status_code == 400


def test_a_new_recording_replaces_the_waiting_one(app, client, tmp_path):
    login(client)
    first = _post_recording(client, _clip(tmp_path, "audio", "webm"), "audio").get_json()["id"]
    second = _post_recording(client, _clip(tmp_path, "audio", "webm"), "audio").get_json()["id"]
    assert make_card(client, video=first).status_code == 400      # replaced, so the old one is gone
    assert make_card(client, video=second).status_code == 201


def test_init_db_adds_video_kind_column(app):
    from sqlalchemy import text
    with app.app_context():
        from models import db
        with db.engine.begin() as conn:
            conn.execute(text("ALTER TABLE videos DROP COLUMN kind"))
        r = app.test_cli_runner().invoke(args=["init-db"])
        assert "Added videos.kind" in r.output


def test_sender_previewing_a_locked_card_can_try_the_reply_box_without_saving_anything(app, client):
    login(client)
    token = make_card(client, opens_on=_future(3), notify_open=True).get_json()["url"].rsplit("/", 1)[1]
    r = client.post(f"/c/{token}/react", json={"emoji": "❤️", "note": "love you"})
    assert r.status_code == 200 and r.get_json() == {"ok": True}      # was a 404 ("didn't send") for the sender
    with app.app_context():
        from models import Reaction
        assert Reaction.query.count() == 0                              # nothing saved
    assert b"Preview only" in client.get(f"/c/{token}").data
    other = app.test_client()                                           # a real recipient still can't reach a locked card
    assert other.post(f"/c/{token}/react", json={"emoji": "❤️"}).status_code == 404


def test_3d_cabin_design_is_offered_and_its_script_is_served(app, client):
    login(client)
    r = make_card(client, template="cabin-3d")
    assert r.status_code == 201, r.get_data(as_text=True)
    page = client.get(r.get_json()["url"].replace("http://testserver", ""))
    assert page.status_code == 200 and b"cabin-3d" in page.data
    js = client.get("/static/js/diorama.js")
    assert js.status_code == 200 and b"YLT3D" in js.data
    assert client.get("/static/img/og-cabin-3d.jpg").status_code == 200


def test_cracker_design_is_offered_assets_served_and_cta_wording(app, client):
    login(client)
    r = make_card(client, template="cracker")
    assert r.status_code == 201, r.get_data(as_text=True)
    page = client.get(r.get_json()["url"].replace("http://testserver", ""))
    assert page.status_code == 200
    assert b"cracker" in page.data
    assert "🎄 Make your own · Share".encode("utf-8") in page.data
    assert b"Make one back" not in page.data
    js = client.get("/static/js/cracker.js")
    assert js.status_code == 200 and b"YLT.cracker" in js.data
    assert client.get("/static/img/cracker.png").status_code == 200
    assert client.get("/static/img/cracker-bg.jpg").status_code == 200
    assert client.get("/static/img/og-cracker.jpg").status_code == 200


def test_frost_design_is_second_and_landing_page_uses_3d_cabin(app, client):
    import catalog
    order = list(catalog.TEMPLATES.keys())
    assert order[:6] == ["candle", "cracker", "frost", "snow-globe", "sparkler", "cabin-3d"]

    home = client.get("/")
    assert home.status_code == 200
    assert b"cabin-3d" in home.data and b"og-cabin-3d.jpg" in home.data

    login(client)
    r = make_card(client, template="frost")
    assert r.status_code == 201, r.get_data(as_text=True)
    page = client.get(r.get_json()["url"].replace("http://testserver", ""))
    assert page.status_code == 200 and b"frost" in page.data
    js = client.get("/static/js/frost.js")
    assert js.status_code == 200 and b"YLT.frost" in js.data
    assert client.get("/static/img/frost-room.jpg").status_code == 200
    assert client.get("/static/img/og-frost.jpg").status_code == 200

    rc = make_card(client, template="candle")
    assert rc.status_code == 201, rc.get_data(as_text=True)
    pagec = client.get(rc.get_json()["url"].replace("http://testserver", ""))
    assert pagec.status_code == 200 and b"candle" in pagec.data
    jsc = client.get("/static/js/candle.js")
    assert jsc.status_code == 200 and b"YLT.candle" in jsc.data
    assert client.get("/static/img/candle-lit.jpg").status_code == 200
    assert client.get("/static/img/candle-unlit.jpg").status_code == 200
    assert client.get("/static/img/og-candle.jpg").status_code == 200

    rsg = make_card(client, template="snow-globe")
    assert rsg.status_code == 201, rsg.get_data(as_text=True)
    assert "pop-up Christmas card" in rsg.get_json()["share_text"]
    pagesg = client.get(rsg.get_json()["url"].replace("http://testserver", ""))
    assert pagesg.status_code == 200 and b"snow-globe" in pagesg.data and b"ylt-sg-js" in pagesg.data
    jssg = client.get("/static/js/snowglobe.js")
    assert jssg.status_code == 200 and b"YLT.snowGlobe" in jssg.data
    assert client.get("/static/img/sg-globe.jpg").status_code == 200
    assert client.get("/static/img/sg-wonderland.jpg").status_code == 200
    assert client.get("/static/img/og-snow-globe.jpg").status_code == 200

    r2 = make_card(client, template="sparkler")
    assert r2.status_code == 201, r2.get_data(as_text=True)
    page2 = client.get(r2.get_json()["url"].replace("http://testserver", ""))
    assert page2.status_code == 200 and b"sparkler" in page2.data
    js2 = client.get("/static/js/sparkler.js")
    assert js2.status_code == 200 and b"YLT.sparkler" in js2.data
    assert client.get("/static/img/sparkler-sky.jpg").status_code == 200
    assert client.get("/static/img/og-sparkler.jpg").status_code == 200

    assert order[-15:] == ["you-got-this", "home-stretch", "thank-you", "new-year", "congratulations", "birthday", "good-luck", "sky-lantern", "turn-the-page", "party-invite", "game-tictactoe", "game-chess", "game-connect4", "game-draughts", "game-battleship"]
    r3 = make_card(client, template="you-got-this", headline="You've Got This!")
    assert r3.status_code == 201, r3.get_data(as_text=True)
    page3 = client.get(r3.get_json()["url"].replace("http://testserver", ""))
    assert page3.status_code == 200 and b"you-got-this" in page3.data
    js3 = client.get("/static/js/yougotthis.js")
    assert js3.status_code == 200 and b"YLT.youGotThis" in js3.data
    assert client.get("/static/img/you-got-this-sky.jpg").status_code == 200
    assert client.get("/static/img/you-got-this-storm.jpg").status_code == 200
    assert client.get("/static/img/og-you-got-this.jpg").status_code == 200

    r4 = make_card(client, template="home-stretch", headline="Great Job!", signoff="Best wishes from")
    assert r4.status_code == 201, r4.get_data(as_text=True)
    assert "Christmas" not in r4.get_json()["share_text"] and "message for you" in r4.get_json()["share_text"]
    assert "Christmas" not in make_card(client, template="you-got-this").get_json()["share_text"]
    assert "pop-up Christmas card" in make_card(client, template="candle").get_json()["share_text"]
    assert not any(ord(ch) > 0x2000 for ch in r4.get_json()["share_text"])  # no emoji in the WhatsApp text
    page4 = client.get(r4.get_json()["url"].replace("http://testserver", ""))
    assert page4.status_code == 200 and b"home-stretch" in page4.data and b"Best wishes from" in page4.data
    js4 = client.get("/static/js/homestretch.js")
    assert js4.status_code == 200 and b"YLT.homeStretch" in js4.data
    assert b"_still" not in js4.data
    assert client.get("/static/img/og-home-stretch.jpg").status_code == 200

    r5 = make_card(client, template="thank-you", headline="Thank You!")
    assert r5.status_code == 201, r5.get_data(as_text=True)
    assert "Christmas" not in r5.get_json()["share_text"] and "message for you" in r5.get_json()["share_text"]
    page5 = client.get(r5.get_json()["url"].replace("http://testserver", ""))
    assert page5.status_code == 200 and b"thank-you" in page5.data and b"ylt-ty-js" in page5.data
    js5 = client.get("/static/js/thankyou.js")
    assert js5.status_code == 200 and b"YLT.thankYou" in js5.data
    assert b"@test-begin" not in js5.data and b"_t =" not in js5.data
    assert client.get("/static/img/og-thank-you.jpg").status_code == 200

    r6 = make_card(client, template="new-year", headline="Happy New Year!")
    assert r6.status_code == 201, r6.get_data(as_text=True)
    assert "Christmas" not in r6.get_json()["share_text"] and "message for you" in r6.get_json()["share_text"]
    page6 = client.get(r6.get_json()["url"].replace("http://testserver", ""))
    assert page6.status_code == 200 and b"new-year" in page6.data and b"ylt-ny-js" in page6.data
    js6 = client.get("/static/js/newyear.js")
    assert js6.status_code == 200 and b"YLT.newYear" in js6.data
    assert b"@test-begin" not in js6.data and b"_t =" not in js6.data
    assert client.get("/static/img/og-new-year.jpg").status_code == 200
    assert b"ylt-ny-clock" in page6.data and b"ylt-ny-fw" in page6.data
    assert client.get("/static/img/ny-clock-night.jpg").status_code == 200 and client.get("/static/img/ny-fireworks.jpg").status_code == 200

    r7 = make_card(client, template="congratulations", headline="Congratulations!")
    assert r7.status_code == 201, r7.get_data(as_text=True)
    assert "Christmas" not in r7.get_json()["share_text"] and "message for you" in r7.get_json()["share_text"]
    page7 = client.get(r7.get_json()["url"].replace("http://testserver", ""))
    assert page7.status_code == 200 and b"congratulations" in page7.data and b"ylt-cg-js" in page7.data
    js7 = client.get("/static/js/congratulations.js")
    assert js7.status_code == 200 and b"YLT.congratulations" in js7.data
    assert client.get("/static/img/og-congratulations.jpg").status_code == 200
    assert b"ylt-cg-bottle" in page7.data and b"ylt-cg-cork" in page7.data and b"ylt-cg-toast" in page7.data
    assert client.get("/static/img/cg-bottle.jpg").status_code == 200
    assert client.get("/static/img/cg-cork.png").status_code == 200
    assert client.get("/static/img/cg-toast.jpg").status_code == 200

    r8 = make_card(client, template="birthday", headline="Happy Birthday!")
    assert r8.status_code == 201, r8.get_data(as_text=True)
    assert "Christmas" not in r8.get_json()["share_text"] and "message for you" in r8.get_json()["share_text"]
    page8 = client.get(r8.get_json()["url"].replace("http://testserver", ""))
    assert page8.status_code == 200 and b"birthday" in page8.data and b"ylt-bd-js" in page8.data
    js8 = client.get("/static/js/birthday.js")
    assert js8.status_code == 200 and b"YLT.birthday" in js8.data
    assert client.get("/static/img/bd-cake.jpg").status_code == 200
    assert client.get("/static/img/bd-party.jpg").status_code == 200
    assert client.get("/static/img/og-birthday.jpg").status_code == 200

    r9 = make_card(client, template="good-luck", headline="Good Luck!")
    assert r9.status_code == 201, r9.get_data(as_text=True)
    assert "Christmas" not in r9.get_json()["share_text"] and "message for you" in r9.get_json()["share_text"]
    page9 = client.get(r9.get_json()["url"].replace("http://testserver", ""))
    assert page9.status_code == 200 and b"good-luck" in page9.data and b"ylt-gl-js" in page9.data
    js9 = client.get("/static/js/goodluck.js")
    assert js9.status_code == 200 and b"YLT.goodLuck" in js9.data
    assert client.get("/static/img/gl-clover.jpg").status_code == 200
    assert client.get("/static/img/og-good-luck.jpg").status_code == 200

    r10 = make_card(client, template="sky-lantern", headline="Happy New Year!")
    assert r10.status_code == 201, r10.get_data(as_text=True)
    assert "Christmas" not in r10.get_json()["share_text"] and "message for you" in r10.get_json()["share_text"]
    page10 = client.get(r10.get_json()["url"].replace("http://testserver", ""))
    assert page10.status_code == 200 and b"sky-lantern" in page10.data and b"ylt-sl-js" in page10.data
    js10 = client.get("/static/js/skylantern.js")
    assert js10.status_code == 200 and b"YLT.skyLantern" in js10.data
    assert client.get("/static/img/sl-sky.jpg").status_code == 200
    assert client.get("/static/img/sl-lantern.png").status_code == 200
    assert client.get("/static/img/og-sky-lantern.jpg").status_code == 200

    r11 = make_card(client, template="turn-the-page", headline="Happy New Year!")
    assert r11.status_code == 201, r11.get_data(as_text=True)
    assert "Christmas" not in r11.get_json()["share_text"] and "message for you" in r11.get_json()["share_text"]
    page11 = client.get(r11.get_json()["url"].replace("http://testserver", ""))
    assert page11.status_code == 200 and b"turn-the-page" in page11.data and b"ylt-tp-js" in page11.data
    js11 = client.get("/static/js/turnthepage.js")
    assert js11.status_code == 200 and b"YLT.turnThePage" in js11.data
    assert client.get("/static/img/tp-dec31.jpg").status_code == 200
    assert client.get("/static/img/tp-dawn.jpg").status_code == 200
    assert client.get("/static/img/og-turn-the-page.jpg").status_code == 200

    r12 = make_card(
        client, template="party-invite", headline="You're Invited!",
        event_date="2027-01-16", event_time="20:00", event_location="The Murphy Arms, Dublin",
    )
    assert r12.status_code == 201, r12.get_data(as_text=True)
    assert "invited you to a party" in r12.get_json()["share_text"]
    token12 = r12.get_json()["url"].rsplit("/", 1)[1]
    page12 = client.get(f"/c/{token12}")
    assert page12.status_code == 200 and b"party-invite" in page12.data and b"ylt-pi-js" in page12.data and b"rsvp-send" in page12.data
    js12 = client.get("/static/js/partyinvite.js")
    assert js12.status_code == 200 and b"YLT.partyInvite" in js12.data
    assert client.get("/static/img/pi-party.jpg").status_code == 200
    assert client.get("/static/img/og-party-invite.jpg").status_code == 200
    ics = client.get(f"/c/{token12}/invite.ics")
    assert ics.status_code == 200 and b"BEGIN:VCALENDAR" in ics.data and b"The Murphy Arms" in ics.data

    guest = app.test_client()
    rv1 = guest.post(f"/c/{token12}/rsvp", json={"name": "Sarah", "status": "going", "guests": 2, "note": "Bringing fizz!"})
    assert rv1.status_code == 200 and rv1.get_json()["summary"]["goingGuests"] == 2
    # Updating same guest name replaces instead of duplicating
    rv2 = guest.post(f"/c/{token12}/rsvp", json={"name": "sarah", "status": "declined", "guests": 0, "note": "Sorry!"})
    assert rv2.status_code == 200 and rv2.get_json()["updated"] is True
    assert rv2.get_json()["summary"]["goingGuests"] == 0 and rv2.get_json()["summary"]["declined"] == 1
    my_html = client.get("/my").data
    assert b"Sarah" in my_html and b"Can&#39;t make it" in my_html


def test_tictactoe_game_flow_and_rematch(app, client):
    login(client, "barry@example.com")
    # Create game with Barry playing X on center (4)
    r = client.post("/api/games", json={"game_type": "tictactoe", "from": "Barry", "to": "Sarah", "first_move": 4, "note": "Your move!"})
    assert r.status_code == 201, r.get_data(as_text=True)
    data = r.get_json()
    tok_a = data["my_url"].rsplit("/", 1)[1]
    tok_b = data["url"].rsplit("/", 1)[1]
    assert tok_a != tok_b and "Move #1" in data["share_text"]

    # Wrong player cannot move out of turn
    assert client.post(f"/g/{tok_a}/move", json={"idx": 0}).status_code == 400
    # Sarah plays O on square 0, Barry plays 1, Sarah plays 2, Barry plays 7 -> Barry wins middle col (1,4,7)
    sarah = app.test_client()
    assert sarah.get(f"/g/{tok_b}").status_code == 200
    m2 = sarah.post(f"/g/{tok_b}/move", json={"idx": 0, "note": "Sneaky!"}).get_json()
    assert m2["status"] == "active" and m2["turn"] == "a"
    assert client.post(f"/g/{tok_a}/move", json={"idx": 1}).status_code == 200
    assert sarah.post(f"/g/{tok_b}/move", json={"idx": 2}).status_code == 200
    win = client.post(f"/g/{tok_a}/move", json={"idx": 7}).get_json()
    assert win["status"] == "won_a" and win["winLine"] == [1, 4, 7]

    # Rematch starts with loser (Sarah) going first and tracks the series score
    rm = sarah.post(f"/g/{tok_b}/rematch")
    assert rm.status_code == 201
    tok_b2 = rm.get_json()["myUrl"].rsplit("/", 1)[1]
    page2 = sarah.get(f"/g/{tok_b2}").data
    assert b"X&#39;s &amp; O&#39;s" in page2
    assert b"Active 1:1 Games" in client.get("/my").data


def test_chess_game_scholars_mate(app, client):
    login(client, "white@example.com")
    r = client.post("/api/games", json={"game_type": "chess", "from": "Barry", "to": "Alex"})
    assert r.status_code == 201, r.get_data(as_text=True)
    data = r.get_json()
    tok_w = data["my_url"].rsplit("/", 1)[1]
    tok_b = data["url"].rsplit("/", 1)[1]
    black = app.test_client()

    def sq(name):
        return (8 - int(name[1])) * 8 + "abcdefgh".index(name[0])

    assert b"ylt-chess" in client.get(f"/g/{tok_w}").data
    for actor, tok, frm, to in [
        (client, tok_w, "e2", "e4"),
        (black, tok_b, "e7", "e5"),
        (client, tok_w, "d1", "h5"),
        (black, tok_b, "b8", "c6"),
        (client, tok_w, "f1", "c4"),
        (black, tok_b, "g8", "f6"),
    ]:
        mv = actor.post(f"/g/{tok}/move", json={"from": sq(frm), "to": sq(to)})
        assert mv.status_code == 200, mv.get_data(as_text=True)
    mate = client.post(f"/g/{tok_w}/move", json={"from": sq("h5"), "to": sq("f7"), "note": "Checkmate!"})
    assert mate.status_code == 200
    body = mate.get_json()
    assert body["status"] == "won_a" and body["lastMove"]["san"] == "Qxf7#"


def test_clone_media_allows_repurposing_card_for_second_recipient(app, client, tmp_path):
    login(client, "sender@example.com")
    pid = upload(client).get_json()["id"]
    vid = _post_recording(client, _clip(tmp_path, "audio", "webm"), "audio").get_json()["id"]
    r1 = make_card(client, to="Party A", photos=[pid], video=vid, opens_on=_future(4))
    assert r1.status_code == 201
    c1 = r1.get_json()
    t1 = c1["url"].rsplit("/", 1)[1]

    # Another user cannot clone someone else's card media
    other = app.test_client()
    login(other, "other@example.com")
    assert other.post(f"/api/cards/{c1['id']}/clone-media", json={"photos": [pid], "video": vid}).status_code == 404

    # Sender clones Card A's media for Party B and creates an independent card
    cl = client.post(f"/api/cards/{c1['id']}/clone-media", json={"photos": [pid], "video": vid})
    assert cl.status_code == 200
    cloned = cl.get_json()
    new_pid = cloned["photos"][str(pid)]
    new_vid = cloned["video"]
    assert new_pid != pid and new_vid != vid

    r2 = make_card(client, to="Party B", photos=[new_pid], video=new_vid, opens_on=_future(5))
    assert r2.status_code == 201
    t2 = r2.get_json()["url"].rsplit("/", 1)[1]
    assert t2 != t1

    # Deleting Card A leaves Card B's photo and voice note completely intact
    with app.app_context():
        import cards as cardsmod
        card1 = Card.query.filter_by(token=t1).one()
        assert cardsmod.delete_card(card1)
    assert client.get(f"/c/{t2}/photo/0").status_code == 200
    assert client.get(f"/c/{t2}/video").status_code == 200


def test_sender_chooses_the_sign_off_wording(app, client):
    login(client)
    r = make_card(client, signoff="Best wishes from")
    assert r.status_code == 201
    token = r.get_json()["url"].rstrip("/").split("/")[-1]
    assert b'"signoff": "Best wishes from"' in client.get(f"/c/{token}").data or b'"signoff":"Best wishes from"' in client.get(f"/c/{token}").data
    # empty means "just my name"; missing means the default wording (stored as null)
    t2 = make_card(client, signoff="").get_json()["url"].rstrip("/").split("/")[-1]
    page = client.get(f"/c/{t2}").data
    assert b'"signoff": ""' in page or b'"signoff":""' in page
    t3 = make_card(client).get_json()["url"].rstrip("/").split("/")[-1]
    page3 = client.get(f"/c/{t3}").data
    assert b'"signoff": null' in page3 or b'"signoff":null' in page3


def test_static_files_are_always_revalidated(client):
    r = client.get("/static/js/scene.js")
    assert r.status_code == 200 and r.headers.get("Cache-Control") == "no-cache"


def test_home_screen_app_files_and_share_chips(app, client):
    sw = client.get("/sw.js")
    assert sw.status_code == 200 and "javascript" in sw.headers["Content-Type"]
    assert b"caches.open" not in sw.data and b"cache.put" not in sw.data  # private cards must never be stored on the phone
    m = client.get("/manifest.webmanifest")
    assert m.status_code == 200 and m.headers["Content-Type"].startswith("application/manifest+json")
    for icon in m.get_json()["icons"]:
        assert client.get(icon["src"]).status_code == 200
    assert b'rel="manifest"' in client.get("/").data
    login(client)
    r = make_card(client, template="candle")
    page = client.get(r.get_json()["url"].replace("http://testserver", "")).get_data(as_text=True)
    assert 'id="share-chips"' in page and 'data-site-url="http://testserver/"' in page and 'id="photo-hint"' in page
