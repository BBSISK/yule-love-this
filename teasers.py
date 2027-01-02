"""On-demand personalised looping GIF teasers for WhatsApp & iMessage."""
import io
import math
import os
import random

from flask import Blueprint, Response, abort, current_app, request
from PIL import Image, ImageDraw, ImageFont

from cards import clean
from extensions import limiter

bp = Blueprint("teasers", __name__)

_BG_CACHE = {}
_GENERIC_CACHE = {}

TEASER_META = {
    "bday-dino": {
        "bg": "img/bday-dino-bg.jpg",
        "title": "DINO ROAR!",
        "sub": "A giant birthday adventure",
        "fx": "sparkle",
    },
    "bday-football": {
        "bg": "img/bday-football-bg.jpg",
        "title": "MATCH DAY LEGEND",
        "sub": "Championship birthday wishes!",
        "fx": "firework",
    },
    "bday-fairy": {
        "bg": "img/bday-fairy-bg.jpg",
        "title": "HAPPY BIRTHDAY",
        "sub": "Magical wishes from the garden",
        "fx": "sparkle",
    },
    "bday-fizz": {
        "bg": "img/bday-fizz-bg.jpg",
        "title": "CHEERS TO YOU",
        "sub": "Raising a glass to your day!",
        "fx": "sparkle",
    },
    "bday-candles": {
        "bg": "img/bday-candles-bg.jpg",
        "title": "HAPPY BIRTHDAY",
        "sub": "Make a wish!",
        "fx": "lantern",
    },
    "bday-space": {
        "bg": "img/bday-space-bg.jpg",
        "title": "HAPPY BIRTHDAY",
        "sub": "Blast off into a new year!",
        "fx": "firework",
    },
    "bday-unicorn": {
        "bg": "img/bday-unicorn-bg.jpg",
        "title": "HAPPY BIRTHDAY",
        "sub": "Sending heaps of magic!",
        "fx": "sparkle",
    },
    "bday-dog": {
        "bg": "img/bday-dog-bg.jpg",
        "title": "PARTY ANIMAL!",
        "sub": "Zero chores, maximum cake",
        "fx": "sparkle",
    },
    "sky-lantern": {
        "bg": "img/teaser-sky-lantern-bg.jpg",
        "title": "HAPPY NEW YEAR",
        "sub": "A glowing wish for 2027",
        "fx": "lantern",
    },
    "nye-champagne": {
        "bg": "img/nye-champagne-bg.jpg",
        "title": "HAPPY NEW YEAR",
        "sub": "Shake to pop the fizz!",
        "fx": "sparkle",
    },
    "nye-countdown": {
        "bg": "img/nye-countdown-bg.jpg",
        "title": "HAPPY NEW YEAR",
        "sub": "3... 2... 1... Cheers to 2027!",
        "fx": "firework",
    },
    "nye-dog": {
        "bg": "img/nye-dog-bg.jpg",
        "title": "NEW YEAR, SAME DOG",
        "sub": "Wishing you a paw-some 2027",
        "fx": "sparkle",
    },
    "nye-bed-by-10": {
        "bg": "img/nye-bed-by-10-bg.jpg",
        "title": "IN BED BY 10PM",
        "sub": "Happy New Year (quietly!)",
        "fx": "sparkle",
    },
    "nye-survival": {
        "bg": "img/nye-survival-bg.jpg",
        "title": "YOU MADE IT!",
        "sub": "Officially survived 2026",
        "fx": "firework",
    },
    "nye-fortune": {
        "bg": "img/nye-fortune-bg.jpg",
        "title": "2027 FORTUNE",
        "sub": "See what the year holds",
        "fx": "sparkle",
    },
    "new-year": {
        "bg": "img/og-new-year.jpg",
        "title": "HAPPY NEW YEAR",
        "sub": "Cheers to a brilliant 2027",
        "fx": "firework",
    },
    "birthday": {
        "bg": "img/og-birthday.jpg",
        "title": "HAPPY BIRTHDAY",
        "sub": "Make a wish!",
        "fx": "sparkle",
    },
    "congratulations": {
        "bg": "img/og-congratulations.jpg",
        "title": "CONGRATULATIONS",
        "sub": "So well deserved!",
        "fx": "firework",
    },
    "anniversary": {
        "bg": "img/og-anniversary.jpg",
        "title": "HAPPY ANNIVERSARY",
        "sub": "Here's to many more",
        "fx": "sparkle",
    },
    "thank-you": {
        "bg": "img/og-thank-you.jpg",
        "title": "THANK YOU",
        "sub": "You're truly appreciated",
        "fx": "sparkle",
    },
    "candle": {
        "bg": "img/og-candle.jpg",
        "title": "WARMEST WISHES",
        "sub": "Thinking of you",
        "fx": "lantern",
    },
}

_FONT_BOLD_CANDIDATES = [
    "/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf",
    "/usr/share/fonts/truetype/liberation/LiberationSerif-Bold.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    "/System/Library/Fonts/Supplemental/Georgia Bold.ttf",
    "/System/Library/Fonts/Supplemental/Times New Roman Bold.ttf",
]
_FONT_ITALIC_CANDIDATES = [
    "/usr/share/fonts/truetype/dejavu/DejaVuSerif-Italic.ttf",
    "/usr/share/fonts/truetype/liberation/LiberationSerif-Italic.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
    "/System/Library/Fonts/Supplemental/Georgia Italic.ttf",
    "/System/Library/Fonts/Supplemental/Times New Roman Italic.ttf",
]
_FONT_SANS_BOLD_CANDIDATES = [
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
    "/System/Library/Fonts/Supplemental/Arial Bold.ttf",
    "/System/Library/Fonts/Helvetica.ttc",
]


def _load_font(candidates, size):
    for p in candidates:
        if os.path.exists(p):
            try:
                return ImageFont.truetype(p, size)
            except Exception:
                continue
    return ImageFont.load_default()


def _load_bg(rel_path):
    if rel_path in _BG_CACHE:
        return _BG_CACHE[rel_path]
    full = os.path.join(current_app.static_folder, rel_path)
    img = Image.open(full).convert("RGB")
    _BG_CACHE[rel_path] = img
    return img


def _render_teaser_gif(tpl_key, to_name="", from_name="", title_override=""):
    meta = TEASER_META[tpl_key]
    title_txt = (title_override or meta["title"]).upper()[:32]
    bg = _load_bg(meta["bg"])
    SIZE = 540
    N_FRAMES = 18
    FRAME_MS = 110  # ~9 fps smooth loop (~2.0s seamless cycle)
    fx_kind = meta.get("fx", "sparkle")

    f_title = _load_font(_FONT_BOLD_CANDIDATES, 38)
    f_sub = _load_font(_FONT_ITALIC_CANDIDATES, 23)
    f_from = _load_font(_FONT_SANS_BOLD_CANDIDATES, 19)

    # Pre-seed deterministic stars / embers / fireworks
    rng = random.Random(20270101)
    stars = [(rng.uniform(18, SIZE - 18), rng.uniform(16, SIZE * 0.42), rng.uniform(0.9, 1.9), rng.uniform(0, 6.28)) for _ in range(42)]
    embers = [(rng.uniform(20, SIZE - 20), rng.uniform(0, SIZE), rng.uniform(1.2, 2.5), rng.uniform(0, 6.28), rng.uniform(8, 20)) for _ in range(28)]
    bursts = [
        (72, 185, 0.0, 22, 58, (255, 220, 118)),
        (468, 182, 0.46, 24, 62, (255, 202, 95)),
        (132, 206, 0.72, 16, 40, (255, 238, 165)),
        (422, 200, 0.22, 18, 44, (255, 214, 128)),
    ]

    # Pre-compute sharp static text overlay layer (drawn at 1:1 native 540x540!)
    text_layer = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    td = ImageDraw.Draw(text_layer)

    def draw_centered(y, text, font, fill, shadow_alpha=210):
        bbox = td.textbbox((0, 0), text, font=font)
        tw = bbox[2] - bbox[0]
        x = (SIZE - tw) / 2
        if shadow_alpha:
            for ox, oy in ((0, 2), (1, 1), (-1, 1), (0, -1)):
                td.text((x + ox, y + oy), text, font=font, fill=(0, 0, 0, shadow_alpha))
        td.text((x, y), text, font=font, fill=fill)

    # Subtle top gradient scrim for razor-sharp serif contrast
    for yy in range(175):
        a = int(135 * (1.0 - yy / 175.0) ** 1.4)
        td.line([(0, yy), (SIZE, yy)], fill=(5, 8, 22, a))

    draw_centered(28, title_txt, f_title, (255, 234, 148, 255))
    if to_name:
        draw_centered(78, f"For {to_name}", f_sub, (255, 249, 232, 255))
        if from_name:
            draw_centered(112, f"From {from_name}", f_from, (255, 218, 130, 245))
    else:
        draw_centered(78, meta["sub"], f_sub, (255, 249, 232, 255))
        if from_name:
            draw_centered(112, f"From {from_name}", f_from, (255, 218, 130, 245))

    frames_rgba = []
    for i in range(N_FRAMES):
        p = i / N_FRAMES
        ang = p * 2.0 * math.pi

        # Seamless breathing zoom
        zoom = 1.0 + 0.032 * (0.5 - 0.5 * math.cos(ang))
        crop_s = int(min(bg.size) / zoom)
        left = int((bg.width - crop_s) / 2 + math.sin(ang) * 4)
        top = int((bg.height - crop_s) / 2 - math.cos(ang) * 3)
        left = max(0, min(bg.width - crop_s, left))
        top = max(0, min(bg.height - crop_s, top))
        frame = bg.crop((left, top, left + crop_s, top + crop_s)).resize((SIZE, SIZE), Image.LANCZOS).convert("RGBA")

        # Animated overlay (fireworks + stars + embers + gentle flame pulse)
        fx = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
        fd = ImageDraw.Draw(fx)

        # Warm glow pulse (stronger on lantern/candle cards)
        if fx_kind == "lantern":
            fl = 0.5 + 0.5 * math.sin(ang * 2.0)
            r_glow = int(115 + 14 * fl)
            gx, gy = SIZE // 2, int(SIZE * 0.68)
            fd.ellipse([gx - r_glow, gy - r_glow, gx + r_glow, gy + r_glow], fill=(255, 195, 70, int(18 + 18 * fl)))

        # Twinkling stars
        for sx, sy, sr, sp in stars:
            tw = 0.3 + 0.7 * (0.5 + 0.5 * math.sin(ang * 2.0 + sp))
            a = int(215 * tw)
            fd.ellipse([sx - sr, sy - sr, sx + sr, sy + sr], fill=(255, 246, 220, a))

        # Rising golden ember bokeh
        for ex, ey0, er, ep, edrift in embers:
            y = (ey0 - p * (SIZE + 40)) % (SIZE + 40) - 20
            x = ex + math.sin(ang + ep) * edrift
            tw = 0.35 + 0.65 * (0.5 + 0.5 * math.sin(ang * 2.0 + ep))
            fd.ellipse([x - er, y - er, x + er, y + er], fill=(255, 212, 102, int(205 * tw)))

        # Delicate firework spark streaks (skip on calm sparkle-only cards)
        if fx_kind in ("lantern", "firework"):
            for bx, by, bphase, bn, bmax, bcol in bursts:
                lp = (p + bphase) % 1.0
                if lp < 0.75:
                    bp = lp / 0.75
                    ease = 1.0 - (1.0 - bp) ** 2.1
                    fade = math.sin(bp * math.pi)
                    a = int(235 * fade)
                    for k in range(bn):
                        ka = k * (2.0 * math.pi / bn)
                        dist = bmax * ease
                        px = bx + math.cos(ka) * dist
                        py = by + math.sin(ka) * dist + bp * bp * 12
                        tdist = max(0.0, dist - 14 * (1.0 - bp * 0.4))
                        tx = bx + math.cos(ka) * tdist
                        ty = by + math.sin(ka) * tdist + bp * bp * 9
                        fd.line([(tx, ty), (px, py)], fill=(bcol[0], bcol[1], bcol[2], a), width=2)
                        fd.ellipse([px - 1.5, py - 1.5, px + 1.5, py + 1.5], fill=(255, 250, 225, a))

        comp = Image.alpha_composite(frame, fx)
        comp = Image.alpha_composite(comp, text_layer)
        frames_rgba.append(comp.convert("RGB"))

    # Quantize with a shared 192-color adaptive palette (crisp text + smooth sky, zero banding!)
    pal_frames = [f.quantize(colors=192, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.FLOYDSTEINBERG) for f in frames_rgba]
    buf = io.BytesIO()
    pal_frames[0].save(
        buf,
        format="GIF",
        save_all=True,
        append_images=pal_frames[1:],
        duration=FRAME_MS,
        loop=0,
        optimize=True,
    )
    return buf.getvalue()


@bp.get("/api/teaser/<tpl_key>")
@limiter.limit("60 per minute")
def get_teaser(tpl_key):
    if tpl_key not in TEASER_META:
        abort(404)
    to_name = clean(request.args.get("to"), 28)
    from_name = clean(request.args.get("from"), 28)
    title_override = clean(request.args.get("title"), 32)

    is_generic = not to_name and not from_name and not title_override
    if is_generic and tpl_key in _GENERIC_CACHE:
        data = _GENERIC_CACHE[tpl_key]
    else:
        data = _render_teaser_gif(tpl_key, to_name=to_name, from_name=from_name, title_override=title_override)
        if is_generic:
            _GENERIC_CACHE[tpl_key] = data

    resp = Response(data, mimetype="image/gif")
    resp.headers["Cache-Control"] = "public, max-age=86400" if is_generic else "private, max-age=3600"
    resp.headers["Content-Disposition"] = f'inline; filename="{tpl_key}-teaser.gif"'
    return resp
