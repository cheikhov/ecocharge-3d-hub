"""
ECOCHARGE 3D — Additional Algerian Architectural & Botanical Alpha Texture Generator
Generates:
  1. Tinted sunlit Algerian lime-stucco & travertine JPEGs on disk (fixes Blender unsaved-image glTF black export)
     - stucco_white.jpg, stucco_cream.jpg, stucco_ochre.jpg, stucco_terracotta.jpg, travertine.jpg
  2. Classic Algerian striped cafe/shop canvas awning JPEGs
     - awning_emerald.jpg, awning_terracotta.jpg, awning_navy.jpg
  3. Crisp 512x512 RGBA alpha-cutout botanical foliage PNGs for photorealistic low-poly WebGL trees:
     - med_tree_leaves.png      (Mediterranean olive / bitter-orange leafy branch cluster + subtle bitter oranges)
     - bougainvillea_vine.png   (Cascading Algerian magenta/fuchsia Bougainvillea blossoms + deep green leaves)
     - palm_frond_alpha.png     (Feathered Algerian date palm frond with sharp individual leaflets)
"""

import math
import os
import random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

PROJECT_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
TEX_DIR = os.path.join(PROJECT_ROOT, "public", "textures")
os.makedirs(TEX_DIR, exist_ok=True)


def save_jpg(img, name, quality=90):
    path = os.path.join(TEX_DIR, name)
    img.convert("RGB").save(path, "JPEG", quality=quality, optimize=True)
    print(f"Wrote {name} ({img.size[0]}x{img.size[1]}, {os.path.getsize(path)/1024:.1f} KB)")


def save_png(img, name):
    path = os.path.join(TEX_DIR, name)
    img.convert("RGBA").save(path, "PNG", optimize=True)
    print(f"Wrote {name} ({img.size[0]}x{img.size[1]}, {os.path.getsize(path)/1024:.1f} KB)")


def generate_stucco_variants():
    base_path = os.path.join(TEX_DIR, "algerian_stucco_albedo.jpg")
    base = np.asarray(Image.open(base_path).convert("RGB"), dtype=np.float32) / 255.0
    # Normalize around neutral luminance ~0.92 so tint colors match exact warm Algerian stucco tones
    mean_l = float(base.mean())
    norm = np.clip(base / max(0.01, mean_l), 0.72, 1.18)

    variants = {
        "stucco_white.jpg": (0.96, 0.94, 0.89),       # Algiers sunlit chalk-white limewash
        "stucco_cream.jpg": (0.94, 0.86, 0.72),       # Warm Mediterranean sand-cream
        "stucco_ochre.jpg": (0.90, 0.74, 0.54),       # Golden Algerian ochre plaster
        "stucco_terracotta.jpg": (0.85, 0.62, 0.48),  # Warm Kabyle/Oran terracotta rose-ochre
        "travertine.jpg": (0.87, 0.82, 0.73),         # Dressed Algerian limestone/travertine trim
    }
    for fname, (tr, tg, tb) in variants.items():
        tinted = np.zeros_like(norm)
        tinted[:, :, 0] = np.clip(norm[:, :, 0] * tr, 0.0, 1.0)
        tinted[:, :, 1] = np.clip(norm[:, :, 1] * tg, 0.0, 1.0)
        tinted[:, :, 2] = np.clip(norm[:, :, 2] * tb, 0.0, 1.0)
        save_jpg(Image.fromarray((tinted * 255).astype(np.uint8)), fname, quality=88)


def generate_striped_awnings():
    specs = {
        "awning_emerald.jpg": ((22, 110, 74), (245, 240, 228)),
        "awning_terracotta.jpg": ((178, 68, 42), (246, 238, 224)),
        "awning_navy.jpg": ((32, 74, 134), (245, 241, 232)),
    }
    w, h = 256, 256
    for fname, (c1, c2) in specs.items():
        img = Image.new("RGB", (w, h), c2)
        draw = ImageDraw.Draw(img)
        stripe_w = 32
        for x in range(0, w, stripe_w * 2):
            draw.rectangle([x, 0, x + stripe_w - 1, h], fill=c1)
        # Add subtle woven canvas texture
        arr = np.asarray(img, dtype=np.float32)
        rng = np.random.default_rng(42)
        weave = rng.normal(0, 4.5, (h, w, 1))
        arr = np.clip(arr + weave, 0, 255).astype(np.uint8)
        save_jpg(Image.fromarray(arr), fname, quality=88)


def bleed_rgb_into_transparent(img_rgba):
    """Prevents dark mipmap halos around alpha-clipped leaf edges by dilating RGB into alpha=0 pixels."""
    arr = np.asarray(img_rgba, dtype=np.uint8).copy()
    rgb = arr[:, :, :3]
    alpha = arr[:, :, 3]
    mask = alpha > 24
    # Fill fully transparent pixels with average opaque foliage color first, then dilate nearby colors
    if mask.any():
        mean_rgb = rgb[mask].mean(axis=0).astype(np.uint8)
        rgb[~mask] = mean_rgb
    pil_rgb = Image.fromarray(rgb, mode="RGB")
    # Softly spread opaque colors outward across transparent boundary
    blurred = np.asarray(pil_rgb.filter(ImageFilter.GaussianBlur(radius=4)), dtype=np.uint8)
    out = arr.copy()
    out[~mask, :3] = blurred[~mask]
    return Image.fromarray(out, mode="RGBA")


def draw_leaf_polygon(draw, cx, cy, length, width, angle_rad, fill_rgba, vein_rgba=None):
    ca, sa = math.cos(angle_rad), math.sin(angle_rad)
    # Pointed elliptical citrus/olive leaf polygon (8 vertices)
    local_pts = [
        (0.0, -length * 0.50),
        (width * 0.36, -length * 0.22),
        (width * 0.50, 0.0),
        (width * 0.34, length * 0.28),
        (0.0, length * 0.52),
        (-width * 0.34, length * 0.28),
        (-width * 0.50, 0.0),
        (-width * 0.36, -length * 0.22),
    ]
    pts = [(cx + lx * ca - ly * sa, cy + lx * sa + ly * ca) for (lx, ly) in local_pts]
    draw.polygon(pts, fill=fill_rgba)
    if vein_rgba:
        p0 = (cx - (-length * 0.42) * sa, cy + (-length * 0.42) * ca)
        p1 = (cx - (length * 0.44) * sa, cy + (length * 0.44) * ca)
        draw.line([p0, p1], fill=vein_rgba, width=2)


def generate_med_tree_leaves():
    """512x512 RGBA lush Mediterranean bitter-orange / olive leaf cluster sprig with subtle oranges."""
    size = 512
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    rng = random.Random(77)

    # Delicate woody interior twigs radiating from center-bottom
    twig_col = (82, 62, 44, 255)
    twigs = [
        [(256, 468), (256, 256), (252, 92)],
        [(256, 360), (138, 224), (82, 134)],
        [(256, 354), (378, 218), (434, 128)],
        [(256, 256), (156, 146)],
        [(256, 252), (358, 142)],
        [(256, 396), (112, 336)],
        [(256, 392), (400, 326)],
    ]
    for path in twigs:
        draw.line(path, fill=twig_col, width=7, joint="curve")

    # 3 layered passes of organic citrus/olive leaves (deep shadow core -> rich emerald mid -> sunlit highlights)
    layers = [
        (72, [(26, 66, 28, 255), (34, 78, 32, 255), (42, 86, 34, 255)], 175, 46, 26),
        (85, [(46, 102, 38, 255), (58, 118, 42, 255), (68, 128, 46, 255)], 195, 42, 22),
        (65, [(84, 144, 52, 255), (102, 160, 60, 255), (118, 174, 68, 255)], 180, 36, 18),
    ]
    for count, palette, max_r, l_len, l_wid in layers:
        for _ in range(count):
            ang_pos = rng.uniform(0, 2.0 * math.pi)
            rad = (rng.random() ** 0.62) * max_r
            cx = 256 + math.cos(ang_pos) * rad
            cy = 246 + math.sin(ang_pos) * rad * 0.92
            leaf_ang = ang_pos + math.pi * 0.5 + rng.uniform(-0.85, 0.85)
            col = rng.choice(palette)
            vein = (min(255, col[0] + 24), min(255, col[1] + 28), min(255, col[2] + 16), 255)
            sc = rng.uniform(0.82, 1.24)
            draw_leaf_polygon(draw, cx, cy, l_len * sc, l_wid * sc, leaf_ang, col, vein)

    # 5 subtle bright Mediterranean bitter oranges peeking out between leaves!
    orange_spots = [(186, 232), (324, 214), (242, 316), (314, 306), (218, 152)]
    for ox, oy in orange_spots:
        r = rng.randint(15, 19)
        draw.ellipse([ox - r, oy - r, ox + r, oy + r], fill=(224, 114, 18, 255))
        draw.ellipse([ox - r + 3, oy - r + 2, ox + r - 6, oy + r - 7], fill=(246, 148, 36, 255))
        draw.ellipse([ox - r + 6, oy - r + 4, ox - r + 13, oy - r + 10], fill=(255, 206, 112, 255))

    # A few foreground overlapping leaves so oranges look naturally tucked inside the foliage
    for _ in range(18):
        ang_pos = rng.uniform(0, 2.0 * math.pi)
        rad = rng.uniform(40, 155)
        cx = 256 + math.cos(ang_pos) * rad
        cy = 246 + math.sin(ang_pos) * rad * 0.88
        draw_leaf_polygon(draw, cx, cy, 34, 17, ang_pos + rng.uniform(-0.7, 0.7), (76, 138, 48, 255), (108, 168, 66, 255))

    img = bleed_rgb_into_transparent(img)
    save_png(img, "med_tree_leaves.png")


def generate_bougainvillea_vine():
    """512x512 RGBA cascading Algerian magenta Bougainvillea blossoms & dark green leaves."""
    size = 512
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    rng = random.Random(99)

    # Dark green foliage base clusters
    for _ in range(95):
        ang = rng.uniform(0, 2.0 * math.pi)
        rad = (rng.random() ** 0.6) * 195
        cx = 256 + math.cos(ang) * rad
        cy = 256 + math.sin(ang) * rad * 0.9
        col = rng.choice([(24, 66, 30, 255), (34, 84, 38, 255), (46, 102, 44, 255)])
        draw_leaf_polygon(draw, cx, cy, rng.uniform(32, 48), rng.uniform(20, 30), rng.uniform(0, 6.28), col)

    # Dense papery 3-bract Bougainvillea magenta/crimson/fuchsia flower clusters!
    flower_palettes = [
        (182, 22, 92, 255),
        (212, 34, 114, 255),
        (232, 54, 136, 255),
        (164, 18, 78, 255),
        (244, 88, 158, 255),
    ]
    for _ in range(135):
        ang = rng.uniform(0, 2.0 * math.pi)
        rad = (rng.random() ** 0.58) * 188
        cx = 256 + math.cos(ang) * rad
        cy = 256 + math.sin(ang) * rad * 0.88
        b_col = rng.choice(flower_palettes)
        base_a = rng.uniform(0, 2.0 * math.pi)
        # 3 papery bracts per blossom + tiny cream stamen dot
        for k in range(3):
            ba = base_a + k * (2.0 * math.pi / 3.0) + rng.uniform(-0.18, 0.18)
            bx = cx + math.cos(ba) * 10
            by = cy + math.sin(ba) * 10
            draw_leaf_polygon(draw, bx, by, rng.uniform(22, 32), rng.uniform(14, 20), ba + math.pi * 0.5, b_col)
        draw.ellipse([cx - 3, cy - 3, cx + 3, cy + 3], fill=(252, 238, 198, 255))

    img = bleed_rgb_into_transparent(img)
    save_png(img, "bougainvillea_vine.png")


def generate_palm_frond_alpha():
    """512x512 RGBA feathered Algerian date palm frond (central rachis + sharp tapering leaflets)."""
    w, h = 512, 512
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    rng = random.Random(55)

    # Central woody yellow-green rachis spine running from bottom (y=498) to tip (y=16)
    draw.polygon([(250, 498), (262, 498), (258, 18), (254, 18)], fill=(122, 138, 56, 255))

    # 34 pairs of sharp feathered palm leaflets fanning cleanly outward & slightly upward!
    n_pairs = 34
    for i in range(n_pairs):
        t = i / (n_pairs - 1)  # 0 = base, 1 = tip
        y = 472 - t * 444
        # Silhouette envelope: short near base, widest at mid-frond, pointed at tip
        env = math.sin(max(0.08, t) * math.pi) ** 0.72
        blade_len = 225 * env * rng.uniform(0.92, 1.06)
        blade_w = 13.5 * (0.55 + 0.45 * env)
        sweep_up = 26 + 56 * (t ** 1.15)

        for side in (-1, 1):
            col = rng.choice([
                (52, 102, 42, 255),
                (64, 118, 48, 255),
                (78, 132, 54, 255),
                (92, 146, 62, 255),
            ])
            x0 = 256 + side * 4
            y0 = y
            xm = 256 + side * (blade_len * 0.56)
            ym = y - sweep_up * 0.52 + rng.uniform(-4, 4)
            x1 = 256 + side * blade_len
            y1 = y - sweep_up + rng.uniform(-6, 6)
            # Slender lance-shaped palm leaflet polygon
            pts = [
                (x0, y0 - blade_w * 0.45),
                (xm, ym - blade_w * 0.52),
                (x1, y1),
                (xm, ym + blade_w * 0.46),
                (x0, y0 + blade_w * 0.45),
            ]
            draw.polygon(pts, fill=col)

    img = bleed_rgb_into_transparent(img)
    save_png(img, "palm_frond_alpha.png")


if __name__ == "__main__":
    generate_stucco_variants()
    generate_striped_awnings()
    generate_med_tree_leaves()
    generate_bougainvillea_vine()
    generate_palm_frond_alpha()
    print("EXTRA_ALGERIAN_TEXTURES_READY")
