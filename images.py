"""Safe photo handling: decode, fix rotation, strip ALL metadata (GPS, camera, etc.), downscale, re-encode."""
import io

from PIL import Image, ImageOps, UnidentifiedImageError

try:
    import pillow_heif
    pillow_heif.register_heif_opener()
except ImportError:
    pass

Image.MAX_IMAGE_PIXELS = 40_000_000  # decompression-bomb guard

ALLOWED_FORMATS = {"JPEG", "PNG", "WEBP", "GIF", "HEIF", "HEIC", "AVIF"}


class BadImage(Exception):
    pass


def process_photo(file_bytes, max_edge=1600, quality=82):
    try:
        img = Image.open(io.BytesIO(file_bytes))
        if img.format not in ALLOWED_FORMATS:
            raise BadImage("Please use a JPG, PNG or WebP photo.")
        img.load()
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
