"""Safe photo handling: decode, fix rotation, strip ALL metadata (GPS, camera, etc.), downscale, re-encode."""
import io
import logging

from PIL import Image, ImageOps, UnidentifiedImageError

try:
    import pillow_heif
    pillow_heif.register_heif_opener()
except ImportError:
    pass

Image.MAX_IMAGE_PIXELS = 40_000_000  # decompression-bomb guard

# MPO is what Pillow reports for iPhone Portrait Mode / dual-camera JPEGs.
ALLOWED_FORMATS = {"JPEG", "MPO", "PNG", "WEBP", "GIF", "HEIF", "HEIC", "AVIF", "BMP", "TIFF"}

log = logging.getLogger(__name__)


class BadImage(Exception):
    pass


def process_photo(file_bytes, max_edge=1600, quality=82):
    try:
        img = Image.open(io.BytesIO(file_bytes))
        fmt = (img.format or "").upper()
        if fmt not in ALLOWED_FORMATS:
            log.warning("Rejected photo upload with format=%r size=%d", img.format, len(file_bytes))
            raise BadImage(f"Please use a JPG, PNG or WebP photo (got {fmt or 'unknown'}).")
        if getattr(img, "n_frames", 1) > 1:
            img.seek(0)
        img.load()
    except BadImage:
        raise
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError, SyntaxError):
        raise BadImage("That file doesn't look like a photo we can read.")

    img = ImageOps.exif_transpose(img)  # honour phone orientation, then drop the EXIF
    if img.mode in ("RGBA", "LA", "P"):
        img = img.convert("RGBA")
        bg = Image.new("RGB", img.size, (255, 255, 255))
        bg.paste(img, mask=img.split()[-1])
        img = bg
    else:
        img = img.convert("RGB")
    img.thumbnail((max_edge, max_edge), Image.LANCZOS)

    out = io.BytesIO()
    # Saving a fresh image without passing exif= means no metadata is carried over.
    img.save(out, format="JPEG", quality=quality, optimize=True, progressive=True)
    return out.getvalue()
