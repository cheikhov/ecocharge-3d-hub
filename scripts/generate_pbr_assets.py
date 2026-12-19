"""
Generates seamless, high-detail PBR texture sets (Albedo, Normal, Roughness)
for the ECOCHARGE station (monocrystalline solar panels, brushed titanium/anodized metal,
architectural stone plinth) and the enclosed Algerian neighborhood courtyard
(Mediterranean limestone/sandstone pavers, zellige ceramic border, lime stucco,
terracotta clay roof tiles, and olive/citrus tree bark).
"""

import os
import math
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

OUT_DIR = r"C:\Users\Administrator\.gemini\antigravity\scratch\ecocharge-3d-hub\public\textures"
os.makedirs(OUT_DIR, exist_ok=True)


def height_to_normal(height: np.ndarray, strength: float = 3.0) -> Image.Image:
    """Convert float32 heightmap [0..1] to OpenGL tangent-space RGB normal map."""
    h = height.astype(np.float32)
    dx = (np.roll(h, -1, axis=1) - np.roll(h, 1, axis=1)) * strength
    dy = (np.roll(h, -1, axis=0) - np.roll(h, 1, axis=0)) * strength
    nz = np.ones_like(h)
    nx = -dx
    ny = -dy
    norm = np.sqrt(nx * nx + ny * ny + nz * nz) + 1e-6
    r = np.clip((nx / norm * 0.5 + 0.5) * 255.0, 0, 255).astype(np.uint8)
    g = np.clip((ny / norm * 0.5 + 0.5) * 255.0, 0, 255).astype(np.uint8)
    b = np.clip((nz / norm * 0.5 + 0.5) * 255.0, 0, 255).astype(np.uint8)
    return Image.fromarray(np.stack([r, g, b], axis=-1), mode="RGB")


def fbm_noise(size: int, seed: int = 1, octaves=(4, 8, 16, 32, 64)) -> np.ndarray:
    """Fast tileable multi-octave value noise [0..1]."""
    rng = np.random.default_rng(seed)
    acc = np.zeros((size, size), dtype=np.float32)
    amp = 1.0
    total = 0.0
    for freq in octaves:
        grid = rng.random((freq, freq), dtype=np.float32)
        im = Image.fromarray((grid * 255).astype(np.uint8), mode="L").resize(
            (size, size), Image.Resampling.BICUBIC
        )
        acc += (np.asarray(im, dtype=np.float32) / 255.0) * amp
        total += amp
        amp *= 0.52
    return acc / total


def make_solar_panel_pbr(size: int = 1024):
    """Crisp 6x10 half-cut monocrystalline PERC solar module with busbars, fingers & glass joints."""
    img = Image.new("RGB", (size, size), (14, 34, 78))
    draw = ImageDraw.Draw(img)
    height = np.full((size, size), 0.72, dtype=np.float32)
    rough = np.full((size, size), 0.14, dtype=np.float32)

    pad = 22
    cols, rows = 6, 10
    cw = (size - pad * 2) / cols
    ch = (size - pad * 2) / rows

    # White Tedlar backsheet border inside aluminum frame
    draw.rectangle([0, 0, size - 1, size - 1], fill=(224, 232, 240))
    draw.rectangle([pad - 6, pad - 6, size - pad + 6, size - pad + 6], fill=(214, 224, 234))

    rng = np.random.default_rng(42)
    for r in range(rows):
        for c in range(cols):
            x0 = int(pad + c * cw) + 3
            y0 = int(pad + r * ch) + 3
            x1 = int(pad + (c + 1) * cw) - 3
            y1 = int(pad + (r + 1) * ch) - 3
            # Rich sapphire/cobalt crystalline variation per wafer
            dr = int(rng.integers(-4, 6))
            dg = int(rng.integers(-6, 10))
            db = int(rng.integers(-10, 18))
            cell_col = (
                max(8, min(36, 13 + dr)),
                max(26, min(68, 42 + dg)),
                max(75, min(148, 108 + db)),
            )
            draw.rectangle([x0, y0, x1, y1], fill=cell_col)
            height[y0:y1, x0:x1] = 0.85
            rough[y0:y1, x0:x1] = 0.11

            # Subtle horizontal micro-collector fingers
            for f in range(1, 12):
                fy = int(y0 + (y1 - y0) * f / 12)
                draw.line([(x0 + 2, fy), (x1 - 2, fy)], fill=(70, 105, 165), width=1)

            # 4 crisp silver-tin busbars per cell
            for b in range(1, 5):
                bx = int(x0 + (x1 - x0) * b / 5)
                draw.line([(bx, y0), (bx, y1)], fill=(198, 212, 228), width=2)
                rough[y0:y1, max(0, bx - 1):min(size, bx + 2)] = 0.24

    # Classic monocrystalline clipped corner diamonds (white Tedlar showing through)
    dia = 9
    for r in range(1, rows):
        for c in range(1, cols):
            ix = int(pad + c * cw)
            iy = int(pad + r * ch)
            draw.polygon(
                [(ix, iy - dia), (ix + dia, iy), (ix, iy + dia), (ix - dia, iy)],
                fill=(228, 236, 244),
            )
            height[max(0, iy - 5):min(size, iy + 5), max(0, ix - 5):min(size, ix + 5)] = 0.45

    # Horizontal center split bar (half-cut module detail)
    mid_y = size // 2
    draw.rectangle([pad - 4, mid_y - 5, size - pad + 4, mid_y + 5], fill=(210, 220, 232))
    height[mid_y - 5:mid_y + 5, :] = 0.35

    img.save(os.path.join(OUT_DIR, "solar_cells_albedo.jpg"), quality=93, optimize=True)
    height_to_normal(height, strength=4.2).save(
        os.path.join(OUT_DIR, "solar_cells_normal.jpg"), quality=90
    )
    Image.fromarray(np.clip(rough * 255, 0, 255).astype(np.uint8), mode="L").save(
        os.path.join(OUT_DIR, "solar_cells_roughness.jpg"), quality=90
    )
    print("Generated solar_cells PBR set")


def make_algerian_plaza_tiles_pbr(size: int = 1024):
    """Warm Mediterranean limestone / sandstone courtyard pavers with beveled grout joints."""
    n_macro = fbm_noise(size, seed=11, octaves=(4, 8, 16, 32))
    n_micro = fbm_noise(size, seed=29, octaves=(32, 64, 128))

    albedo = np.zeros((size, size, 3), dtype=np.float32)
    height = np.full((size, size), 0.12, dtype=np.float32)
    rough = np.full((size, size), 0.90, dtype=np.float32)

    # Warm sandy grout background
    albedo[:, :] = np.array([154, 141, 122], dtype=np.float32)

    rows, cols = 8, 4
    th = size // rows
    tw = size // cols
    gap = 6
    rng = np.random.default_rng(77)

    # Warm Algerian limestone & pale terracotta/sandstone tones
    stone_palette = [
        np.array([224, 211, 189], dtype=np.float32),
        np.array([216, 200, 174], dtype=np.float32),
        np.array([232, 222, 204], dtype=np.float32),
        np.array([208, 186, 158], dtype=np.float32),
        np.array([219, 196, 168], dtype=np.float32),
        np.array([204, 191, 172], dtype=np.float32),
    ]

    for r in range(rows):
        offset_x = (tw // 2) if (r % 2 == 1) else 0
        y0 = r * th + gap // 2
        y1 = (r + 1) * th - gap // 2
        for c in range(cols + 1):
            base_x0 = c * tw - offset_x
            x0 = max(0, base_x0 + gap // 2)
            x1 = min(size, base_x0 + tw - gap // 2)
            if x1 <= x0 + 4:
                continue
            tone = stone_palette[int(rng.integers(0, len(stone_palette)))]
            jitter = rng.uniform(-7.0, 7.0, size=(3,))
            tile_col = np.clip(tone + jitter, 140, 245)

            albedo[y0:y1, x0:x1] = tile_col
            height[y0:y1, x0:x1] = 0.84
            # Soft chamfered bevel around tile edges
            bev = 5
            for b in range(bev):
                hv = 0.32 + 0.52 * (b / bev)
                height[y0 + b, x0:x1] = np.minimum(height[y0 + b, x0:x1], hv)
                height[y1 - 1 - b, x0:x1] = np.minimum(height[y1 - 1 - b, x0:x1], hv)
                height[y0:y1, x0 + b] = np.minimum(height[y0:y1, x0 + b], hv)
                height[y0:y1, x1 - 1 - b] = np.minimum(height[y0:y1, x1 - 1 - b], hv)

            # Slight roughness variation per paver (sun-worn limestone satin sheen)
            rough[y0:y1, x0:x1] = float(rng.uniform(0.56, 0.74))

    # Add natural limestone grain & micro-pitting
    grain = (n_macro * 0.65 + n_micro * 0.35 - 0.5)
    albedo = np.clip(albedo + grain[:, :, None] * 26.0, 0, 255).astype(np.uint8)
    height = np.clip(height + grain * 0.14, 0, 1)
    rough = np.clip(rough + (n_micro - 0.5) * 0.14, 0.42, 0.96)

    Image.fromarray(albedo, mode="RGB").save(
        os.path.join(OUT_DIR, "algerian_plaza_tiles_albedo.jpg"), quality=90, optimize=True
    )
    height_to_normal(height, strength=5.5).save(
        os.path.join(OUT_DIR, "algerian_plaza_tiles_normal.jpg"), quality=90
    )
    Image.fromarray(np.clip(rough * 255, 0, 255).astype(np.uint8), mode="L").save(
        os.path.join(OUT_DIR, "algerian_plaza_tiles_roughness.jpg"), quality=90
    )
    print("Generated algerian_plaza_tiles PBR set")


def make_zellige_border_texture(size: int = 512):
    """Authentic North African / Algerian geometric Zellige ceramic trim strip (emerald, cobalt, ochre, ivory)."""
    img = Image.new("RGB", (size, size), (242, 236, 224))
    draw = ImageDraw.Draw(img)
    height = np.full((size, size), 0.78, dtype=np.float32)

    # Top and bottom emerald/cobalt glazed framing bands
    draw.rectangle([0, 0, size, 52], fill=(16, 108, 78))
    draw.rectangle([0, size - 52, size, size], fill=(16, 108, 78))
    draw.rectangle([0, 56, size, 78], fill=(28, 86, 148))
    draw.rectangle([0, size - 78, size, size - 56], fill=(28, 86, 148))
    height[52:56, :] = 0.25
    height[size - 56:size - 52, :] = 0.25

    # Repeating 8-pointed Maghrebi star medallions
    step = 128
    cy = size // 2
    for cx in range(step // 2, size, step):
        # Outer cobalt diamond
        r1 = 56
        draw.polygon(
            [(cx, cy - r1), (cx + r1, cy), (cx, cy + r1), (cx - r1, cy)],
            fill=(26, 92, 152),
            outline=(235, 228, 214),
        )
        # Rotated square -> 8-pointed star in emerald
        r2 = 40
        draw.rectangle([cx - r2, cy - r2, cx + r2, cy + r2], fill=(18, 128, 88), outline=(240, 235, 222))
        # Inner warm ochre diamond
        r3 = 24
        draw.polygon(
            [(cx, cy - r3), (cx + r3, cy), (cx, cy + r3), (cx - r3, cy)],
            fill=(206, 146, 56),
            outline=(245, 240, 228),
        )
        # Ivory center dot
        draw.ellipse([cx - 8, cy - 8, cx + 8, cy + 8], fill=(246, 241, 230))

    # Glaze sheen subtle variation
    n = fbm_noise(size, seed=55, octaves=(8, 16, 32))
    arr = np.clip(np.asarray(img, dtype=np.float32) + (n[:, :, None] - 0.5) * 14.0, 0, 255).astype(np.uint8)
    Image.fromarray(arr, mode="RGB").save(
        os.path.join(OUT_DIR, "algerian_zellige_albedo.jpg"), quality=92, optimize=True
    )
    height_to_normal(np.clip(height + (n - 0.5) * 0.12, 0, 1), strength=3.0).save(
        os.path.join(OUT_DIR, "algerian_zellige_normal.jpg"), quality=90
    )
    print("Generated algerian_zellige PBR set")


def make_algerian_stucco_pbr(size: int = 512):
    """Warm hand-troweled Mediterranean whitewash / lime plaster wall texture."""
    n1 = fbm_noise(size, seed=101, octaves=(4, 8, 16, 32))
    n2 = fbm_noise(size, seed=202, octaves=(16, 32, 64))
    h = np.clip(n1 * 0.6 + n2 * 0.4, 0, 1)
    # Neutral warm off-white base (tinted per building in Blender)
    base = np.full((size, size, 3), [236, 229, 217], dtype=np.float32)
    alb = np.clip(base + (h[:, :, None] - 0.5) * 28.0, 0, 255).astype(np.uint8)
    Image.fromarray(alb, mode="RGB").save(
        os.path.join(OUT_DIR, "algerian_stucco_albedo.jpg"), quality=88, optimize=True
    )
    height_to_normal(h, strength=2.6).save(
        os.path.join(OUT_DIR, "algerian_stucco_normal.jpg"), quality=88
    )
    print("Generated algerian_stucco PBR set")


def make_terracotta_roof_pbr(size: int = 512):
    """Mediterranean curved clay terracotta roof tiles (tuiles rondes)."""
    y = np.linspace(0, 1, size, endpoint=False)[:, None]
    x = np.linspace(0, 1, size, endpoint=False)[None, :]
    # Curved flutes along X, overlapping rows along Y
    flute = 0.5 + 0.5 * np.cos(x * 2 * math.pi * 12)
    row_phase = (y * 8.0) % 1.0
    step_h = 0.35 + 0.65 * (1.0 - row_phase)
    n = fbm_noise(size, seed=303, octaves=(8, 16, 32))
    h = np.clip(flute * 0.55 + step_h * 0.35 + n * 0.15, 0, 1)

    r = np.clip(178 + (n - 0.5) * 34 + (flute - 0.5) * 24 - (1 - step_h) * 26, 95, 225)
    g = np.clip(94 + (n - 0.5) * 24 + (flute - 0.5) * 16 - (1 - step_h) * 20, 48, 148)
    b = np.clip(62 + (n - 0.5) * 18 + (flute - 0.5) * 10 - (1 - step_h) * 14, 30, 105)
    alb = np.stack([r, g, b], axis=-1).astype(np.uint8)

    Image.fromarray(alb, mode="RGB").save(
        os.path.join(OUT_DIR, "terracotta_roof_albedo.jpg"), quality=90, optimize=True
    )
    height_to_normal(h, strength=4.8).save(
        os.path.join(OUT_DIR, "terracotta_roof_normal.jpg"), quality=90
    )
    print("Generated terracotta_roof PBR set")


def make_anodized_metal_pbr(size: int = 512):
    """Fine brushed dark architectural aluminum / titanium texture."""
    rng = np.random.default_rng(88)
    # Horizontal brushed streaks
    streaks = rng.normal(0.5, 0.14, size=(size, 32)).astype(np.float32)
    streak_im = Image.fromarray(np.clip(streaks * 255, 0, 255).astype(np.uint8), mode="L").resize(
        (size, size), Image.Resampling.BILINEAR
    )
    s_arr = np.asarray(streak_im, dtype=np.float32) / 255.0
    micro = fbm_noise(size, seed=89, octaves=(16, 32, 64))
    h = np.clip(s_arr * 0.72 + micro * 0.28, 0, 1)

    base = np.full((size, size, 3), [52, 59, 68], dtype=np.float32)
    alb = np.clip(base + (h[:, :, None] - 0.5) * 24.0, 20, 110).astype(np.uint8)
    rough = np.clip(0.24 + (h - 0.5) * 0.16, 0.14, 0.42)

    Image.fromarray(alb, mode="RGB").save(
        os.path.join(OUT_DIR, "anodized_metal_albedo.jpg"), quality=90, optimize=True
    )
    height_to_normal(h, strength=1.4).save(
        os.path.join(OUT_DIR, "anodized_metal_normal.jpg"), quality=90
    )
    Image.fromarray(np.clip(rough * 255, 0, 255).astype(np.uint8), mode="L").save(
        os.path.join(OUT_DIR, "anodized_metal_roughness.jpg"), quality=90
    )
    print("Generated anodized_metal PBR set")


def make_bark_pbr(size: int = 512):
    """Warm Mediterranean olive/citrus fissured wood bark."""
    rng = np.random.default_rng(404)
    # Vertical ridges
    vert = rng.normal(0.5, 0.22, size=(24, size)).astype(np.float32)
    v_im = Image.fromarray(np.clip(vert * 255, 0, 255).astype(np.uint8), mode="L").resize(
        (size, size), Image.Resampling.BICUBIC
    )
    v_arr = np.asarray(v_im, dtype=np.float32) / 255.0
    n = fbm_noise(size, seed=405, octaves=(8, 16, 32, 64))
    h = np.clip(v_arr * 0.58 + n * 0.42, 0, 1)

    r = np.clip(92 + (h - 0.5) * 54, 42, 145)
    g = np.clip(74 + (h - 0.5) * 44, 34, 120)
    b = np.clip(56 + (h - 0.5) * 34, 24, 96)
    alb = np.stack([r, g, b], axis=-1).astype(np.uint8)

    Image.fromarray(alb, mode="RGB").save(
        os.path.join(OUT_DIR, "bark_albedo.jpg"), quality=88, optimize=True
    )
    height_to_normal(h, strength=4.5).save(
        os.path.join(OUT_DIR, "bark_normal.jpg"), quality=88
    )
    print("Generated bark PBR set")


if __name__ == "__main__":
    make_solar_panel_pbr(1024)
    make_algerian_plaza_tiles_pbr(1024)
    make_zellige_border_texture(512)
    make_algerian_stucco_pbr(512)
    make_terracotta_roof_pbr(512)
    make_anodized_metal_pbr(512)
    make_bark_pbr(512)
    print("ALL_PBR_TEXTURES_READY")
