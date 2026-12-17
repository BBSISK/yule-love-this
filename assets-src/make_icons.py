"""Draw the Home Screen app icons (gold star on plum, same as favicon.svg). Run: python assets-src/make_icons.py"""
import os

from PIL import Image, ImageDraw

STAR = [(32, 8), (38.6, 22.2), (54, 24), (42.6, 34.6), (45.6, 50), (32, 42.2), (18.4, 50), (21.4, 34.6), (10, 24), (25.4, 22.2)]
BG, GOLD = (43, 18, 80), (255, 211, 107)
OUT = os.path.join(os.path.dirname(__file__), "..", "static", "img")


def icon(size, star_scale=1.0, rounded=True):
    ss = 4  # draw big, then shrink, for smooth edges
    S = size * ss
    im = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    if rounded:
        d.rounded_rectangle([0, 0, S - 1, S - 1], radius=int(S * 14 / 64), fill=BG)
    else:
        d.rectangle([0, 0, S, S], fill=BG)
    k = S / 64 * star_scale
    off = S / 2 - 32 * k
    d.polygon([(off + x * k, off + (y + 1) * k) for x, y in STAR], fill=GOLD)
    return im.resize((size, size), Image.LANCZOS)


icon(192).save(os.path.join(OUT, "icon-192.png"))
icon(512).save(os.path.join(OUT, "icon-512.png"))
icon(512, star_scale=0.72, rounded=False).save(os.path.join(OUT, "icon-maskable-512.png"))  # safe zone for round masks
icon(180, rounded=False).convert("RGB").save(os.path.join(OUT, "apple-touch-icon.png"))
