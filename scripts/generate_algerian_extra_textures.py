"""
ECOCHARGE 3D — High-Detail Algerian Architectural & Botanical PBR Texture Generator
Upgrades flat/low-poly surfaces into crisp photorealistic architectural materials:
  1. Hand-troweled sunlit Algerian lime-stucco JPEGs with subtle plaster grain & weathering
     + stucco_roughness.jpg + rich algerian_stucco_normal.jpg
  2. Detailed Wooden Louvered Shutters (Persiennes):
     - shutter_cobalt_albedo.jpg, shutter_teal_albedo.jpg, shutter_normal.jpg
     (Individual angled horizontal slats, recessed shadow louvers, stile/rail wood frame, iron hinges)
  3. Warm Illuminated Algerian Café & Boutique Shopfront Window (shopfront_albedo.jpg)
     (Arched mullioned wooden glass doors, warm amber interior ambiance & soft reflections)
  4. Detailed Terracotta Clay Barrel Tiles (terracotta_roof_albedo/normal.jpg)
  5. Crisp Striped Canvas Awnings (awning_emerald/terracotta/navy.jpg)
  6. Enhanced 512px RGBA Botanical Cutout Sprites (med_tree_leaves.png, bougainvillea_vine.png, palm_frond_alpha.png)
"""

import math
import os
import random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

PROJECT_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
TEX_DIR = os.path.join(PROJECT_ROOT, "public", "textures")
os.makedirs(TEX_DIR, exist_ok=True)


def save_jpg(img, name, quality=92):
    path = os.path.join(TEX_DIR, name)
    img.convert("RGB").save(path, "JPEG", quality=quality, optimize=True)
    print(f"Wrote {name} ({img.size[0]}x{img.size[1]}, {os.path.getsize(path)/1024:.1f} KB)")


def save_png(img, name):
    path = os.path.join(TEX_DIR, name)
    img.convert("RGBA").save(path, "PNG", optimize=True)
    print(f"Wrote {name} ({img.size[0]}x{img.size[1]}, {os.path.getsize(path)/1024:.1f} KB)")


def height_to_normal(height_2d, strength=3.0):
    gy, gx = np.gradient(height_2d.astype(np.float32))
    nx = -gx * strength
    ny = -gy * strength
    nz = np.ones_like(nx)
    norm = np.sqrt(nx * nx + ny * ny + nz * nz) + 1e-6
    rgb = np.stack([
        ((nx / norm) * 0.5 + 0.5) * 255.0,
        ((ny / norm) * 0.5 + 0.5) * 255.0,
        ((nz / norm) * 0.5 + 0.5) * 255.0,
    ], axis=-1)
    return Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8), mode="RGB")


def fbm_tileable(size, seed=11, octaves=(4, 8, 16, 32, 64)):
    rng = np.random.default_rng(seed)
    acc = np.zeros((size, size), dtype=np.float32)
    amp = 1.0
    total = 0.0
    for freq in octaves:
        grid = rng.random((freq, freq), dtype=np.float32)
        pil = Image.fromarray((grid * 255).astype(np.uint8), mode="L").resize((size, size), Image.BICUBIC)
        acc += (np.asarray(pil, dtype=np.float32) / 255.0) * amp
        total += amp
        amp *= 0.52
    return acc / total


def generate_rich_stucco_sets():
    size = 512
    # Multi-scale Mediterranean lime-plaster trowel relief + fine sand mineral grain
    n_macro = fbm_tileable(size, seed=101, octaves=(3, 6, 12))
    n_micro = fbm_tileable(size, seed=202, octaves=(24, 48, 96))
    # Subtle horizontal plaster trowel sweeps
    y_idx = np.linspace(0, 2 * math.pi, size, endpoint=False)[:, None]
    x_idx = np.linspace(0, 2 * math.pi, size, endpoint=False)[None, :]
    trowel = 0.5 + 0.28 * np.sin(y_idx * 5.0 + np.sin(x_idx * 2.0) * 1.4) + 0.22 * np.cos(x_idx * 3.0 - y_idx * 2.0)

    height = np.clip(0.55 * n_macro + 0.30 * n_micro + 0.15 * trowel, 0.0, 1.0)
    save_jpg(height_to_normal(height, strength=5.2), "algerian_stucco_normal.jpg", quality=90)

    rough = np.clip(0.72 + (1.0 - height) * 0.24, 0.62, 0.96)
    save_jpg(Image.fromarray((rough * 255).astype(np.uint8), mode="L"), "stucco_roughness.jpg", quality=88)

    # True PBR sunlight-calibrated Algerian limewash plaster tones (rich visible detail, zero blown-out white glare!)
    variants = {
        "stucco_white.jpg": ((0.74, 0.71, 0.65), (0.63, 0.59, 0.53)),
        "stucco_cream.jpg": ((0.73, 0.64, 0.51), (0.60, 0.50, 0.38)),
        "stucco_ochre.jpg": ((0.71, 0.54, 0.36), (0.56, 0.40, 0.25)),
        "stucco_terracotta.jpg": ((0.66, 0.43, 0.31), (0.52, 0.31, 0.21)),
        "travertine.jpg": ((0.68, 0.62, 0.53), (0.55, 0.49, 0.40)),
    }
    for fname, (hi, lo) in variants.items():
        mix = np.clip((height - 0.18) / 0.68, 0.0, 1.0)
        rgb = np.zeros((size, size, 3), dtype=np.float32)
        for c in range(3):
            rgb[:, :, c] = lo[c] * (1.0 - mix) + hi[c] * mix
        # Subtle mineral speckles
        speck = (n_micro - 0.5) * 0.045
        rgb = np.clip(rgb + speck[:, :, None], 0.0, 1.0)
        save_jpg(Image.fromarray((rgb * 255).astype(np.uint8)), fname, quality=90)


def generate_louvered_shutters():
    """Creates ultra-crisp wooden slatted Algerian louvered shutter (persienne) albedo + normal maps."""
    w, h = 256, 512
    height = np.full((h, w), 0.72, dtype=np.float32)
    # Recessed louver panel area inside wooden perimeter stiles & center cross-rail
    border_x = 28
    border_y = 26
    mid_y0, mid_y1 = 242, 272

    slat_pitch = 16
    for y in range(border_y, h - border_y):
        if mid_y0 <= y < mid_y1:
            height[y, border_x : w - border_x] = 0.74
            continue
        phase = ((y - border_y) % slat_pitch) / float(slat_pitch)
        # Angled wood louver blade: bright catchlight at top, sharp recessed shadow slot at bottom
        if phase < 0.72:
            val = 0.56 + (1.0 - phase / 0.72) * 0.28
        else:
            val = 0.16
        height[y, border_x : w - border_x] = val

    # Subtle vertical wood grain
    rng = np.random.default_rng(77)
    grain = rng.normal(0, 0.025, (1, w)).repeat(h, axis=0)
    height = np.clip(height + grain, 0.0, 1.0)

    # Outer frame bevel groove
    height[border_y - 3 : border_y, border_x : w - border_x] = 0.32
    height[h - border_y : h - border_y + 3, border_x : w - border_x] = 0.32
    height[border_y : h - border_y, border_x - 3 : border_x] = 0.32
    height[border_y : h - border_y, w - border_x : w - border_x + 3] = 0.32

    save_jpg(height_to_normal(height, strength=6.5), "shutter_normal.jpg", quality=92)

    palettes = {
        "shutter_cobalt.jpg": (44, 114, 186),
        "shutter_teal.jpg": (34, 128, 132),
    }
    for fname, (br, bg, bb) in palettes.items():
        # Shade slats based on height + dark wrought-iron strap hinges
        shade = 0.30 + height * 0.85
        rgb = np.zeros((h, w, 3), dtype=np.float32)
        rgb[:, :, 0] = np.clip(br * shade, 0, 255)
        rgb[:, :, 1] = np.clip(bg * shade, 0, 255)
        rgb[:, :, 2] = np.clip(bb * shade, 0, 255)
        img = Image.fromarray(rgb.astype(np.uint8), mode="RGB")
        draw = ImageDraw.Draw(img)
        # Wrought-iron hinges & central latch bar
        for hy in (64, h - 84):
            draw.rectangle([0, hy, 44, hy + 14], fill=(28, 32, 38))
            draw.ellipse([32, hy + 3, 40, hy + 11], fill=(58, 64, 74))
        draw.rectangle([w - 14, mid_y0 - 4, w, mid_y1 + 4], fill=(32, 36, 42))
        save_jpg(img, fname, quality=92)


def generate_shopfront_texture():
    """Warm Algerian neighborhood café & artisan boutique shopfront glass with wooden mullions & cozy amber interior."""
    w, h = 512, 512
    img = Image.new("RGB", (w, h), (38, 30, 24))
    draw = ImageDraw.Draw(img)

    # Cozy warm illuminated café interior gradient behind glass
    for y in range(h):
        t = y / float(h)
        r = int(115 * (1 - t) + 34 * t)
        g = int(78 * (1 - t) + 24 * t)
        b = int(42 * (1 - t) + 18 * t)
        draw.line([(0, y), (w, y)], fill=(r, g, b))

    # Warm pendant lamp glow orbs inside the café
    glow_layer = Image.new("RGB", (w, h), (0, 0, 0))
    gdraw = ImageDraw.Draw(glow_layer)
    for lx in (148, 364):
        gdraw.ellipse([lx - 70, 75, lx + 70, 215], fill=(220, 155, 72))
        gdraw.ellipse([lx - 26, 118, lx + 26, 168], fill=(255, 224, 156))
    glow_layer = glow_layer.filter(ImageFilter.GaussianBlur(radius=24))
    arr = np.clip(np.asarray(img, dtype=np.float32) + np.asarray(glow_layer, dtype=np.float32) * 0.72, 0, 255)

    # Subtle diagonal sky reflection streak across glass
    yy, xx = np.mgrid[0:h, 0:w]
    refl = np.exp(-(((xx + yy * 0.65 - 320.0) / 72.0) ** 2)) * 34.0
    arr[:, :, 0] = np.clip(arr[:, :, 0] + refl * 0.85, 0, 255)
    arr[:, :, 1] = np.clip(arr[:, :, 1] + refl * 0.95, 0, 255)
    arr[:, :, 2] = np.clip(arr[:, :, 2] + refl * 1.15, 0, 255)
    img = Image.fromarray(arr.astype(np.uint8), mode="RGB")
    draw = ImageDraw.Draw(img)

    # Classic dark walnut / cedar Algerian shopfront wooden mullions & lower wainscot panel
    wood = (68, 42, 26)
    wood_hi = (92, 58, 36)
    draw.rectangle([0, 0, w, 24], fill=wood)
    draw.rectangle([0, 0, 22, h], fill=wood)
    draw.rectangle([w - 22, 0, w, h], fill=wood)
    draw.rectangle([w // 2 - 10, 0, w // 2 + 10, h], fill=wood)
    draw.rectangle([0, int(h * 0.68), w, h], fill=wood)
    # Recessed decorative wooden kick-panels at bottom
    for px0, px1 in [(36, w // 2 - 24), (w // 2 + 24, w - 36)]:
        draw.rectangle([px0, int(h * 0.73), px1, h - 24], outline=wood_hi, width=5)
    # Horizontal glass transom bars
    draw.rectangle([0, int(h * 0.28), w, int(h * 0.28) + 12], fill=wood)
    draw.rectangle([0, int(h * 0.50), w, int(h * 0.50) + 10], fill=wood)
    # Brass door handles
    draw.rectangle([w // 2 - 22, int(h * 0.58), w // 2 - 14, int(h * 0.65)], fill=(214, 174, 82))
    draw.rectangle([w // 2 + 14, int(h * 0.58), w // 2 + 22, int(h * 0.65)], fill=(214, 174, 82))

    save_jpg(img, "shopfront_albedo.jpg", quality=90)


def generate_striped_awnings():
    specs = {
        "awning_emerald.jpg": ((20, 102, 68), (244, 238, 224)),
        "awning_terracotta.jpg": ((176, 64, 38), (245, 236, 220)),
        "awning_navy.jpg": ((30, 68, 128), (244, 239, 228)),
    }
    w, h = 256, 256
    for fname, (c1, c2) in specs.items():
        img = Image.new("RGB", (w, h), c2)
        draw = ImageDraw.Draw(img)
        stripe_w = 32
        for x in range(0, w, stripe_w * 2):
            draw.rectangle([x, 0, x + stripe_w - 1, h], fill=c1)
            # Subtle pin-stripe accent edge
            draw.rectangle([x + stripe_w + 3, 0, x + stripe_w + 5, h], fill=c1)
        arr = np.asarray(img, dtype=np.float32)
        rng = np.random.default_rng(42)
        weave = rng.normal(0, 5.0, (h, w, 1))
        arr = np.clip(arr + weave, 0, 255).astype(np.uint8)
        save_jpg(Image.fromarray(arr), fname, quality=90)


def bleed_rgb_into_transparent(img_rgba):
    arr = np.asarray(img_rgba, dtype=np.uint8).copy()
    rgb = arr[:, :, :3]
    alpha = arr[:, :, 3]
    mask = alpha > 24
    if mask.any():
        mean_rgb = rgb[mask].mean(axis=0).astype(np.uint8)
        rgb[~mask] = mean_rgb
    pil_rgb = Image.fromarray(rgb, mode="RGB")
    blurred = np.asarray(pil_rgb.filter(ImageFilter.GaussianBlur(radius=4)), dtype=np.uint8)
    out = arr.copy()
    out[~mask, :3] = blurred[~mask]
    return Image.fromarray(out, mode="RGBA")


def draw_leaf_polygon(draw, cx, cy, length, width, angle_rad, fill_rgba, vein_rgba=None):
    ca, sa = math.cos(angle_rad), math.sin(angle_rad)
    local_pts = [
        (0.0, -length * 0.50),
        (width * 0.38, -length * 0.22),
        (width * 0.50, 0.0),
        (width * 0.34, length * 0.28),
        (0.0, length * 0.52),
        (-width * 0.34, length * 0.28),
        (-width * 0.50, 0.0),
        (-width * 0.38, -length * 0.22),
    ]
    pts = [(cx + lx * ca - ly * sa, cy + lx * sa + ly * ca) for (lx, ly) in local_pts]
    draw.polygon(pts, fill=fill_rgba)
    if vein_rgba:
        p0 = (cx - (-length * 0.42) * sa, cy + (-length * 0.42) * ca)
        p1 = (cx - (length * 0.44) * sa, cy + (length * 0.44) * ca)
        draw.line([p0, p1], fill=vein_rgba, width=2)


def generate_med_tree_leaves():
    """512x512 RGBA dense Mediterranean bitter-orange / olive leaf cluster sprig with fine leaves & oranges."""
    size = 512
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    rng = random.Random(77)

    twig_col = (74, 54, 38, 255)
    twigs = [
        [(256, 472), (256, 256), (252, 84)],
        [(256, 360), (132, 218), (74, 128)],
        [(256, 354), (382, 214), (440, 122)],
        [(256, 256), (148, 138)],
        [(256, 252), (364, 134)],
        [(256, 396), (104, 336)],
        [(256, 392), (408, 326)],
    ]
    for path in twigs:
        draw.line(path, fill=twig_col, width=6, joint="curve")

    layers = [
        (115, [(24, 62, 26, 255), (32, 74, 30, 255), (40, 84, 34, 255)], 195, 52, 28),
        (125, [(44, 98, 38, 255), (56, 114, 42, 255), (66, 126, 46, 255)], 212, 46, 24),
        (95, [(78, 138, 50, 255), (96, 154, 58, 255), (112, 168, 66, 255)], 198, 40, 20),
    ]
    for count, palette, max_r, l_len, l_wid in layers:
        for _ in range(count):
            ang_pos = rng.uniform(0, 2.0 * math.pi)
            rad = (rng.random() ** 0.62) * max_r
            cx = 256 + math.cos(ang_pos) * rad
            cy = 246 + math.sin(ang_pos) * rad * 0.92
            leaf_ang = ang_pos + math.pi * 0.5 + rng.uniform(-0.9, 0.9)
            col = rng.choice(palette)
            vein = (min(255, col[0] + 22), min(255, col[1] + 26), min(255, col[2] + 14), 255)
            sc = rng.uniform(0.78, 1.22)
            draw_leaf_polygon(draw, cx, cy, l_len * sc, l_wid * sc, leaf_ang, col, vein)

    # Subtle realistic bitter oranges nestled inside foliage
    orange_spots = [(184, 232), (326, 214), (242, 318), (314, 304)]
    for ox, oy in orange_spots:
        r = rng.randint(13, 16)
        draw.ellipse([ox - r, oy - r, ox + r, oy + r], fill=(216, 106, 16, 255))
        draw.ellipse([ox - r + 2, oy - r + 2, ox + r - 5, oy + r - 6], fill=(242, 142, 32, 255))
        draw.ellipse([ox - r + 5, oy - r + 4, ox - r + 11, oy - r + 9], fill=(255, 204, 108, 255))

    for _ in range(26):
        ang_pos = rng.uniform(0, 2.0 * math.pi)
        rad = rng.uniform(35, 165)
        cx = 256 + math.cos(ang_pos) * rad
        cy = 246 + math.sin(ang_pos) * rad * 0.88
        draw_leaf_polygon(draw, cx, cy, 28, 14, ang_pos + rng.uniform(-0.8, 0.8), (66, 126, 44, 255), (96, 156, 62, 255))

    img = bleed_rgb_into_transparent(img)
    save_png(img, "med_tree_leaves.png")


def generate_bougainvillea_vine():
    size = 512
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    rng = random.Random(99)

    for _ in range(120):
        ang = rng.uniform(0, 2.0 * math.pi)
        rad = (rng.random() ** 0.6) * 202
        cx = 256 + math.cos(ang) * rad
        cy = 256 + math.sin(ang) * rad * 0.9
        col = rng.choice([(20, 58, 26, 255), (30, 78, 34, 255), (42, 96, 40, 255)])
        draw_leaf_polygon(draw, cx, cy, rng.uniform(26, 42), rng.uniform(16, 26), rng.uniform(0, 6.28), col)

    flower_palettes = [
        (174, 18, 86, 255),
        (206, 30, 108, 255),
        (228, 48, 130, 255),
        (154, 14, 72, 255),
        (240, 82, 152, 255),
    ]
    for _ in range(165):
        ang = rng.uniform(0, 2.0 * math.pi)
        rad = (rng.random() ** 0.58) * 194
        cx = 256 + math.cos(ang) * rad
        cy = 256 + math.sin(ang) * rad * 0.88
        b_col = rng.choice(flower_palettes)
        base_a = rng.uniform(0, 2.0 * math.pi)
        for k in range(3):
            ba = base_a + k * (2.0 * math.pi / 3.0) + rng.uniform(-0.18, 0.18)
            bx = cx + math.cos(ba) * 9
            by = cy + math.sin(ba) * 9
            draw_leaf_polygon(draw, bx, by, rng.uniform(18, 28), rng.uniform(12, 18), ba + math.pi * 0.5, b_col)
        draw.ellipse([cx - 2, cy - 2, cx + 2, cy + 2], fill=(252, 238, 198, 255))

    img = bleed_rgb_into_transparent(img)
    save_png(img, "bougainvillea_vine.png")


def generate_palm_frond_alpha():
    w, h = 512, 512
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    rng = random.Random(55)

    draw.polygon([(250, 498), (262, 498), (258, 18), (254, 18)], fill=(116, 132, 52, 255))

    n_pairs = 42
    for i in range(n_pairs):
        t = i / (n_pairs - 1)
        y = 478 - t * 452
        env = math.sin(max(0.06, t) * math.pi) ** 0.72
        blade_len = 232 * env * rng.uniform(0.92, 1.06)
        blade_w = 11.5 * (0.55 + 0.45 * env)
        sweep_up = 24 + 58 * (t ** 1.15)

        for side in (-1, 1):
            col = rng.choice([
                (44, 92, 36, 255),
                (56, 108, 44, 255),
                (70, 124, 50, 255),
                (84, 138, 56, 255),
            ])
            x0 = 256 + side * 4
            y0 = y
            xm = 256 + side * (blade_len * 0.56)
            ym = y - sweep_up * 0.52 + rng.uniform(-3, 3)
            x1 = 256 + side * blade_len
            y1 = y - sweep_up + rng.uniform(-5, 5)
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
    generate_rich_stucco_sets()
    generate_louvered_shutters()
    generate_shopfront_texture()
    generate_striped_awnings()
    generate_med_tree_leaves()
    generate_bougainvillea_vine()
    generate_palm_frond_alpha()
    print("HIGH_DETAIL_ALGERIAN_TEXTURES_READY")
