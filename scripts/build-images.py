#!/usr/bin/env python3
"""One-off image pipeline (needs Pillow: pip install pillow).

Run from the repo root:  python3 scripts/build-images.py
The outputs are committed, so the site build itself needs no image tools.

- responsive variants:  img/<name>-<width>.webp  (the original file stays the largest candidate)
- og-image.jpg:         1200x630 share image cropped from hero-wide.webp
- favicon set:          favicon.ico, favicon-32.png, apple-touch-icon.png, icon-192.png, icon-512.png
                        from img/stier-logo.png on the site background colour
"""
from pathlib import Path
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parent.parent / "public"
IMG = ROOT / "img"
BG = (18, 13, 9)          # --bg  #120D09
CREAM = (239, 228, 207)   # --cream #EFE4CF

WIDE = ["hero-wide", "stier-wide", "tapas-wide", "kerzen-wide"]
WIDE_W = [800, 1200, 1600]
PORTRAIT = ["hero", "stier", "kerzen", "gambas2", "brett", "hof", "terrasse", "salon",
            "jamon", "gambas", "steak", "crema"]
PORTRAIT_W = [600, 900]


def variants():
    for name, widths in [(n, WIDE_W) for n in WIDE] + [(n, PORTRAIT_W) for n in PORTRAIT]:
        src = Image.open(IMG / f"{name}.webp").convert("RGB")
        for w in widths:
            if w >= src.width:
                continue
            h = round(src.height * w / src.width)
            out = IMG / f"{name}-{w}.webp"
            src.resize((w, h), Image.LANCZOS).save(out, "WEBP", quality=80, method=6)
            print(f"{out.name:24} {w}x{h} {out.stat().st_size // 1024} KB")


def tapas_mobile():
    """Phones show only a 948 px wide strip of tapas-wide (box 4:5, lit-in +14 %, object-position 22 %):
    serve exactly that crop, like hero / stier / kerzen have their own portrait files."""
    src = Image.open(IMG / "tapas-wide.webp").convert("RGB")
    vis = src.width / (1.425 * src.width / src.height)  # visible source width = 948 px
    x0 = round((src.width - vis) * 0.22)
    crop = src.crop((x0, 0, x0 + round(vis), src.height))
    crop.save(IMG / "tapas.webp", "WEBP", quality=82, method=6)
    crop.resize((600, round(crop.height * 600 / crop.width)), Image.LANCZOS).save(IMG / "tapas-600.webp", "WEBP", quality=80, method=6)
    print(f"tapas.webp               {crop.width}x{crop.height} (x0={x0}) {(IMG / 'tapas.webp').stat().st_size // 1024} KB")


def og_image():
    src = Image.open(IMG / "hero-wide.webp").convert("RGB")
    w, h = 1200, 630
    scale = w / src.width
    im = src.resize((w, round(src.height * scale)), Image.LANCZOS)
    top = round((im.height - h) * 0.42)  # same focus as the hero (object-position 50% 42%)
    out = IMG / "og-image.jpg"
    im.crop((0, top, w, top + h)).save(out, "JPEG", quality=84, optimize=True, progressive=True)
    print(f"{out.name:24} {w}x{h} {out.stat().st_size // 1024} KB")


def crisp_logo(size, pad):
    """Bull silhouette upscaled smoothly: bicubic alpha + edge contrast, so large icons stay sharp."""
    logo = Image.open(IMG / "stier-logo.png").convert("RGBA")
    inner = size - 2 * pad
    k = inner / max(logo.size)
    lw, lh = round(logo.width * k), round(logo.height * k)
    a = logo.getchannel("A").resize((lw, lh), Image.BICUBIC)
    if k > 1.5:
        a = a.filter(ImageFilter.GaussianBlur(k * 0.35)).point(lambda v: max(0, min(255, (v - 128) * 3 + 128)))
    bull = Image.new("RGBA", (lw, lh), CREAM + (255,))
    bull.putalpha(a)
    canvas = Image.new("RGBA", (size, size), BG + (255,))
    canvas.alpha_composite(bull, ((size - lw) // 2, (size - lh) // 2))
    return canvas


def icons():
    crisp_logo(180, 26).convert("RGB").save(ROOT / "apple-touch-icon.png", optimize=True)
    crisp_logo(192, 28).save(ROOT / "icon-192.png", optimize=True)
    crisp_logo(512, 72).save(ROOT / "icon-512.png", optimize=True)
    # maskable icon for Android: keep the bull inside the 80 % safe zone
    crisp_logo(512, 112).save(ROOT / "icon-maskable-512.png", optimize=True)
    crisp_logo(32, 2).save(ROOT / "favicon-32.png", optimize=True)
    ico = crisp_logo(48, 3)
    ico.save(ROOT / "favicon.ico", sizes=[(16, 16), (32, 32), (48, 48)])
    for n in ["apple-touch-icon.png", "icon-192.png", "icon-512.png", "icon-maskable-512.png", "favicon-32.png", "favicon.ico"]:
        print(f"{n:24} {(ROOT / n).stat().st_size // 1024} KB")


if __name__ == "__main__":
    variants()
    tapas_mobile()
    og_image()
    icons()
