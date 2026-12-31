"""Photo storage. Cloudflare R2 in production (EU jurisdiction), local disk for development.

Objects are only ever served through the app (never via public bucket URLs), so access is
controlled by the unguessable card token and disappears the moment a card is deleted.
"""
import os
import re

_KEY_RE = re.compile(r"^(cards|group|party)/[0-9a-f]{32}\.(jpg|mp4)$")


class StorageError(Exception):
    pass


class LocalStorage:
    kind = "local"

    def __init__(self, root):
        self.root = root
        os.makedirs(root, exist_ok=True)

    def _path(self, key):
        if not _KEY_RE.match(key):
            raise StorageError("bad key")
        return os.path.join(self.root, key.replace("/", "_"))

    def put(self, key, data, content_type="image/jpeg"):
        with open(self._path(key), "wb") as f:
            f.write(data)

    def get(self, key):
        try:
            with open(self._path(key), "rb") as f:
                return f.read()
        except FileNotFoundError:
            return None

    def get_range(self, key, start, end):
        """Bytes start..end inclusive."""
        try:
            with open(self._path(key), "rb") as f:
                f.seek(start)
                return f.read(end - start + 1)
        except FileNotFoundError:
            return None

    def delete(self, key):
        try:
            os.remove(self._path(key))
        except FileNotFoundError:
            pass


class R2Storage:
    kind = "r2"

    def __init__(self, account_id, access_key, secret_key, bucket, eu=True):
        import boto3
        from botocore.config import Config as BotoConfig

        host = f"{account_id}.eu.r2.cloudflarestorage.com" if eu else f"{account_id}.r2.cloudflarestorage.com"
        self.bucket = bucket
        self.client = boto3.client(
            "s3",
            endpoint_url=f"https://{host}",
            aws_access_key_id=access_key,
            aws_secret_access_key=secret_key,
            region_name="auto",
            config=BotoConfig(signature_version="s3v4", retries={"max_attempts": 3, "mode": "standard"}),
        )

    def put(self, key, data, content_type="image/jpeg"):
        if not _KEY_RE.match(key):
            raise StorageError("bad key")
        self.client.put_object(Bucket=self.bucket, Key=key, Body=data, ContentType=content_type)

    def get(self, key):
        if not _KEY_RE.match(key):
            raise StorageError("bad key")
        try:
            obj = self.client.get_object(Bucket=self.bucket, Key=key)
            return obj["Body"].read()
        except self.client.exceptions.NoSuchKey:
            return None

    def get_range(self, key, start, end):
        if not _KEY_RE.match(key):
            raise StorageError("bad key")
        try:
            obj = self.client.get_object(Bucket=self.bucket, Key=key, Range=f"bytes={start}-{end}")
            return obj["Body"].read()
        except self.client.exceptions.NoSuchKey:
            return None

    def delete(self, key):
        if not _KEY_RE.match(key):
            raise StorageError("bad key")
        self.client.delete_object(Bucket=self.bucket, Key=key)


def make_storage(cfg):
    if cfg.get("R2_BUCKET"):
        missing = [k for k in ("R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY") if not cfg.get(k)]
        if missing:
            raise RuntimeError("R2_BUCKET is set but these are missing: " + ", ".join(missing))
        return R2Storage(
            cfg["R2_ACCOUNT_ID"], cfg["R2_ACCESS_KEY_ID"], cfg["R2_SECRET_ACCESS_KEY"],
            cfg["R2_BUCKET"], eu=cfg["R2_EU_JURISDICTION"],
        )
    return LocalStorage(cfg["LOCAL_UPLOAD_DIR"])
