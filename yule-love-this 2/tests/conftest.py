import io
import os
import sys
import tempfile

import pytest
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

_tmp = tempfile.mkdtemp(prefix="ylt-test-")
os.environ["DATABASE_URL"] = f"sqlite:///{_tmp}/test.db"
os.environ["LOCAL_UPLOAD_DIR"] = f"{_tmp}/uploads"
os.environ["SECRET_KEY"] = "test-secret"
os.environ["APP_ENV"] = "development"
os.environ["BASE_URL"] = "http://testserver"
os.environ.pop("R2_BUCKET", None)

from app import create_app  # noqa: E402
from models import db  # noqa: E402


@pytest.fixture()
def app():
    app = create_app({"TESTING": True, "WTF_CSRF_ENABLED": False, "RATELIMIT_ENABLED": False})
    with app.app_context():
        db.drop_all()
        db.create_all()
    yield app


@pytest.fixture()
def client(app):
    return app.test_client()


def login(client, email="a@example.com"):
    """Sign in through the real magic-link code path."""
    import auth
    sent = {}
    orig = auth.send_email
    auth.send_email = lambda to, subject, body: sent.update(body=body)
    try:
        client.post("/auth/magic", data={"email": email, "agree": "1"})
    finally:
        auth.send_email = orig
    token = sent["body"].split("/auth/magic/")[1].split()[0]
    r = client.post("/auth/magic/verify", data={"token": token})
    assert r.status_code == 302
    return token


def jpeg_bytes(size=(300, 200), exif=False):
    im = Image.new("RGB", size, (200, 30, 60))
    buf = io.BytesIO()
    if exif:
        e = Image.Exif()
        e[0x010F] = "TestCamera"          # Make
        e[0x8825] = {1: "N", 2: (53.0, 20.0, 0.0)}  # GPS IFD
        im.save(buf, "JPEG", exif=e)
    else:
        im.save(buf, "JPEG")
    return buf.getvalue()
