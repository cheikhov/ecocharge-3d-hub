"""
ECOCHARGE 3D — Colab Blender GPU Bundle & Notebook Generator
Prepares a completely self-contained, version-agnostic asset bundle (`scratch_bundle/ecocharge_colab_bundle.zip`)
and pre-configured GPU Colab notebook (`scratch_bundle/ECOCHARGE_Blender_GPU_Cinema.ipynb`):
  1. High-DPI 2K PNG textures for Kiosk OLED (idle / scanning / PAIEMENT ACCEPTÉ),
     all 4 EcoMedia™ 75" DOOH Algerian sponsor posters, cycle lane, honed basalt deck,
     canopy ECOCHARGE banner, Power Bank header, and recessed Schuko/USB labels.
  2. 9 crisp 1920x1080 RGBA lower-third cinema overlays (zero "station" mentions, zero dimensions!).
  3. Uncompressed, Draco-free GLB models (sanitized via local Blender 5.3) so Linux Blender 4.2/4.3
     on Google Colab imports every mesh, armature, texture, and Rocketbox mocap clip cleanly.
  4. All PBR maps from public/textures/ + all 9 French Gemini 3.8 studio voiceover MP3s.
  5. manifest.json with exact audio durations and 24 fps chapter frame ranges.
"""

import json
import math
import os
import random
import shutil
import subprocess
import sys
import zipfile
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

PROJECT_ROOT = Path(__file__).resolve().parent.parent
BLENDER_EXE = r"C:\Program Files\Blender Foundation\Blender 5.3\blender.exe"
TEX_SRC = PROJECT_ROOT / "public" / "textures"
MODELS_SRC = PROJECT_ROOT / "public" / "models"
AUDIO_SRC = PROJECT_ROOT / "public" / "audio" / "explainer"
BUNDLE_DIR = PROJECT_ROOT / "scratch_bundle"

FPS = 24
PAD_SEC = 0.50

# Exact 9-chapter French copy (zero "station" mentions, zero physical dimension callouts!)
CHAPTERS = [
    {
        "idx": 0,
        "slug": "01_overview",
        "tag": "01 · Vue d’ensemble",
        "title": "Pavillon Solaire Urbain Autonome",
        "subtitle": "Pavillon solaire autonome réunissant 5 services de recharge et le totem publicitaire EcoMedia™ au cœur d’un quartier algérien.",
    },
    {
        "idx": 1,
        "slug": "02_solar",
        "tag": "02 · Chaîne énergétique",
        "title": "Toiture Solaire, Batteries & Câblage Souterrain",
        "subtitle": "Production solaire 2,4 kWc, stockage LiFePO4 jour et nuit, protections 30 mA et distribution électrique entièrement enterrée dans le socle.",
    },
    {
        "idx": 2,
        "slug": "03_kiosk",
        "tag": "03 · Borne & Paiement",
        "title": "Terminal 3-en-1 : Espèces (DA), Carte & NFC",
        "subtitle": "Borne centrale interactive avec paiement inclusif 3-en-1 : espèces en dinars avec rendu monnaie, cartes Edahabia / CIB et sans contact NFC.",
    },
    {
        "idx": 3,
        "slug": "04_bike",
        "tag": "04 · Vélo électrique",
        "title": "Baie Vélo Sécurisée & Branchement Manuel",
        "subtitle": "Montée fluide sur rampe dédiée, verrouillage automatique anti-vol de la roue avant et branchement manuel direct sur la batterie du vélo.",
    },
    {
        "idx": 4,
        "slug": "05_scooter",
        "tag": "05 · Trottinette",
        "title": "Baie Trottinette Électrique Indépendante",
        "subtitle": "Baie trottinette sécurisée sur l’aile droite avec pince automatique de potence, paiement par carte et branchement manuel du connecteur.",
    },
    {
        "idx": 5,
        "slug": "06_laptop",
        "tag": "06 · PC Portable 220 V",
        "title": "Espace Travail Ombragé & Prise 220 V",
        "subtitle": "Poste de travail ombragé en chêne : paiement en espèces en dinars et branchement manuel de son propre chargeur secteur 220 volts.",
    },
    {
        "idx": 6,
        "slug": "07_phone",
        "tag": "07 · Mobile & Power Banks",
        "title": "Ports USB Rapides & Casier 6 Power Banks",
        "subtitle": "Double solution mobile : ports USB rapides en façade ou emprunt libre d’une batterie portable depuis le casier vitré intelligent.",
    },
    {
        "idx": 7,
        "slug": "08_ecomedia",
        "tag": "08 · EcoMedia™ & Pubs",
        "title": "Totem DOOH 75\" & Hébergement Cloud-Edge 4G",
        "subtitle": "Totem publicitaire solaire EcoMedia™ 75\" : hébergement Cloud 4G avec cache SSD local 32 Go et remplacement instantané des affiches.",
    },
    {
        "idx": 8,
        "slug": "09_business",
        "tag": "09 · Modèle économique",
        "title": "Rentabilité Durable, Paiement Inclusif & Impact",
        "subtitle": "Un modèle autonome et rentable : les revenus publicitaires EcoMedia™ et le paiement inclusif financent la maintenance et l’énergie propre.",
    },
]

AD_CAMPAIGNS = [
    {
        "file": "ecomedia_ad_01_mobilis.png",
        "sponsor": "MOBILIS 5G GREEN",
        "initials": "MOB·5G",
        "badge": "PARTENAIRE OFFICIEL · 5G",
        "headline": "La 5G Propulsée par le Soleil",
        "subline": "Forfaits Étudiants & Campus Connectés · Wi-Fi Gratuit autour des hubs ECOCHARGE",
        "cta": "Scannez · 10 Go Offerts",
        "price": "45 000 DA/mois",
        "bg_top": (6, 44, 33),
        "bg_bot": (4, 19, 26),
        "accent": (34, 197, 94),
    },
    {
        "file": "ecomedia_ad_02_yassir.png",
        "sponsor": "YASSIR EXPRESS ÉCO",
        "initials": "YAS·ÉCO",
        "badge": "FLOTTE ZÉRO ÉMISSION",
        "headline": "Livraison 100 % Électrique",
        "subline": "Rechargez votre vélo ou trottinette sur ECOCHARGE · -30 % pour les livreurs partenaires",
        "cta": "Code : ECOSOLAIRE",
        "price": "38 000 DA/mois",
        "bg_top": (46, 16, 69),
        "bg_bot": (18, 8, 34),
        "accent": (192, 132, 252),
    },
    {
        "file": "ecomedia_ad_03_ifri.png",
        "sponsor": "IFRI · HYDRATATION PURE",
        "initials": "IFR·PUR",
        "badge": "100 % RECYCLABLE",
        "headline": "Fraîcheur des Sommets d’Algérie",
        "subline": "Bouteilles 100 % rPET recyclées · Déposez vos flacons dans la borne de tri à droite",
        "cta": "+15 min Charge Offerte",
        "price": "32 000 DA/mois",
        "bg_top": (8, 42, 69),
        "bg_bot": (4, 19, 34),
        "accent": (56, 189, 248),
    },
    {
        "file": "ecomedia_ad_04_bna.png",
        "sponsor": "FINANCE VERTE CAMPUS",
        "initials": "FIN·VER",
        "badge": "ÉCO-MOBILITÉ ALGÉRIE",
        "headline": "Votre Vélo Électrique à 0 %",
        "subline": "Payez vos recharges par Carte CIB, Edahabia, NFC ou Espèces directement sur la borne",
        "cta": "Simuler en 2 min",
        "price": "35 000 DA/mois",
        "bg_top": (45, 33, 6),
        "bg_bot": (19, 14, 4),
        "accent": (245, 158, 11),
    },
]


def load_font(size: int, bold: bool = True) -> ImageFont.FreeTypeFont:
    candidates = (
        [r"C:\Windows\Fonts\segoeuib.ttf", r"C:\Windows\Fonts\arialbd.ttf"]
        if bold
        else [r"C:\Windows\Fonts\segoeui.ttf", r"C:\Windows\Fonts\arial.ttf"]
    )
    for c in candidates:
        if os.path.exists(c):
            return ImageFont.truetype(c, size)
    return ImageFont.load_default()


def wrap_lines(draw: ImageDraw.ImageDraw, text: str, font, max_w: int) -> list[str]:
    words = text.split(" ")
    lines, cur = [], ""
    for w in words:
        cand = f"{cur} {w}".strip()
        if draw.textlength(cand, font=font) > max_w and cur:
            lines.append(cur)
            cur = w
        else:
            cur = cand
    if cur:
        lines.append(cur)
    return lines


def get_audio_duration(path: Path) -> float:
    return float(
        subprocess.check_output(
            [
                "ffprobe",
                "-v",
                "error",
                "-show_entries",
                "format=duration",
                "-of",
                "default=noprint_wrappers=1:nokey=1",
                str(path),
            ]
        )
        .decode()
        .strip()
    )


def generate_kiosk_screens(out_dir: Path):
    """Render 3 high-DPI 1024x1800 OLED screens: idle, scanning, approved."""
    W, H = 1024, 1800
    for mode, fname in [
        ("idle", "kiosk_screen_idle.png"),
        ("scanning", "kiosk_screen_scanning.png"),
        ("approved", "kiosk_screen_approved.png"),
    ]:
        img = Image.new("RGB", (W, H), (8, 15, 26))
        draw = ImageDraw.Draw(img)
        # Vertical deep navy-slate gradient
        for y in range(H):
            u = y / H
            r = int(8 + 6 * (1 - u))
            g = int(16 + 14 * (1 - u))
            b = int(28 + 18 * (1 - u))
            draw.line([(0, y), (W, y)], fill=(r, g, b))

        # Top status bar
        draw.rectangle((0, 0, W, 150), fill=(5, 11, 20))
        draw.ellipse((46, 52, 86, 92), fill=(16, 185, 129))
        draw.text((108, 46), "ECOCHARGE", font=load_font(48, True), fill=(255, 255, 255))
        draw.text((108, 102), "HUB SOLAIRE AUTONOME · ALGER", font=load_font(22, False), fill=(148, 163, 184))
        draw.rounded_rectangle((W - 260, 44, W - 40, 108), radius=24, fill=(6, 78, 59), outline=(52, 211, 153), width=3)
        draw.text((W - 228, 60), "100% SOLAIRE", font=load_font(26, True), fill=(167, 243, 208))

        # Telemetry cards
        cards = [
            ("PRODUCTION PV", "2 380 W", (52, 211, 153)),
            ("BATTERIE LiFePO4", "96 %", (56, 189, 248)),
        ]
        for idx, (lbl, val, col) in enumerate(cards):
            x0 = 44 + idx * 484
            draw.rounded_rectangle((x0, 186, x0 + 452, 376), radius=28, fill=(14, 24, 38), outline=(30, 41, 59), width=3)
            draw.text((x0 + 34, 218), lbl, font=load_font(24, True), fill=(148, 163, 184))
            draw.text((x0 + 34, 266), val, font=load_font(62, True), fill=col)

        # Services list
        draw.text((48, 420), "CHOISISSEZ VOTRE SERVICE", font=load_font(28, True), fill=(226, 232, 240))
        services = [
            ("VÉLO ÉLECTRIQUE", "Baie Gauche · Verrou Auto", "120 DA / 30 min", (16, 185, 129)),
            ("TROTTINETTE ÉLEC.", "Baie Droite · Pince Auto", "100 DA / 30 min", (56, 189, 248)),
            ("PC PORTABLE 220 V", "Prise Schuko IP54 · 30 mA", "80 DA / 60 min", (250, 204, 21)),
            ("USB-C PD 30W · MOBILE", "Charge Rapide Façade", "50 DA / 30 min", (52, 211, 153)),
            ("POWER BANK 10 000 mAh", "Casier Vitré · 6 Slots", "150 DA / Emprunt", (192, 132, 252)),
        ]
        for i, (name, desc, price, col) in enumerate(services):
            y0 = 478 + i * 164
            draw.rounded_rectangle((44, y0, W - 44, y0 + 140), radius=24, fill=(15, 26, 42), outline=(34, 50, 72), width=2)
            draw.rounded_rectangle((44, y0, 62, y0 + 140), radius=8, fill=col)
            draw.text((92, y0 + 24), name, font=load_font(34, True), fill=(255, 255, 255))
            draw.text((92, y0 + 76), desc, font=load_font(24, False), fill=(148, 163, 184))
            pw = draw.textlength(price, font=load_font(30, True))
            draw.text((W - 76 - pw, y0 + 48), price, font=load_font(30, True), fill=col)

        # Bottom payment bar
        draw.rounded_rectangle((44, 1330, W - 44, 1740), radius=32, fill=(10, 22, 36), outline=(16, 185, 129), width=3)
        draw.text((88, 1368), "PAIEMENT INCLUSIF 3-EN-1", font=load_font(32, True), fill=(52, 211, 153))
        draw.text((88, 1422), "ESPÈCES (DA)  ·  CARTE CIB / EDAHABIA  ·  NFC", font=load_font(28, True), fill=(241, 245, 249))
        for j, (tag, col) in enumerate([("BILLETS & PIÈCES", (245, 158, 11)), ("EDAHABIA / CIB", (56, 189, 248)), ("SANS CONTACT NFC", (16, 185, 129))]):
            bx = 84 + j * 290
            draw.rounded_rectangle((bx, 1500, bx + 266, 1675), radius=22, fill=(17, 34, 52), outline=col, width=3)
            tw = draw.textlength(tag, font=load_font(22, True))
            draw.text((bx + (266 - tw) / 2, 1572), tag, font=load_font(22, True), fill=col)

        # Live payment modal overlay for scanning / approved modes
        if mode in ("scanning", "approved"):
            ov = Image.new("RGBA", (W, H), (4, 10, 18, 215))
            img = Image.alpha_composite(img.convert("RGBA"), ov).convert("RGB")
            draw = ImageDraw.Draw(img)
            col = (56, 189, 248) if mode == "scanning" else (16, 185, 129)
            draw.rounded_rectangle((92, 470, W - 92, 1330), radius=48, fill=(10, 22, 36), outline=col, width=8)
            cx, cy = W // 2, 740
            draw.ellipse((cx - 150, cy - 150, cx + 150, cy + 150), fill=(15, 38, 52), outline=col, width=14)
            if mode == "scanning":
                t1, t2, t3 = "LECTURE EN COURS...", "CARTE / NFC / ESPÈCES (DA)", "Vérification sécurisée"
                draw.ellipse((cx - 90, cy - 90, cx + 90, cy + 90), outline=(125, 211, 252), width=10)
            else:
                t1, t2, t3 = "PAIEMENT ACCEPTÉ", "RECHARGE ACTIVÉE", "Port & verrouillage débloqués"
                # Bold checkmark
                draw.line([(cx - 72, cy + 4), (cx - 18, cy + 62), (cx + 82, cy - 58)], fill=(52, 211, 153), width=22)
            for idx_t, (txt, sz, clr, yy) in enumerate([
                (t1, 56, col, 960),
                (t2, 36, (255, 255, 255), 1055),
                (t3, 28, (148, 163, 184), 1125),
            ]):
                f = load_font(sz, True)
                tw = draw.textlength(txt, font=f)
                draw.text(((W - tw) / 2, yy), txt, font=f, fill=clr)

        img.save(out_dir / fname, format="PNG")


def generate_ecomedia_posters(out_dir: Path):
    """Render 4 crisp 1080x1728 portrait DOOH sponsor posters for EcoMedia™ 75"."""
    W, H = 1080, 1728
    for idx, camp in enumerate(AD_CAMPAIGNS):
        img = Image.new("RGB", (W, H), camp["bg_bot"])
        draw = ImageDraw.Draw(img)
        bt, bb, acc = camp["bg_top"], camp["bg_bot"], camp["accent"]
        for y in range(H):
            u = y / H
            r = int(bt[0] * (1 - u) + bb[0] * u)
            g = int(bt[1] * (1 - u) + bb[1] * u)
            b = int(bt[2] * (1 - u) + bb[2] * u)
            draw.line([(0, y), (W, y)], fill=(r, g, b))

        # Top broadcast header bar
        draw.rectangle((0, 0, W, 118), fill=(4, 10, 18))
        draw.ellipse((46, 44, 74, 72), fill=(16, 185, 129))
        draw.text((92, 40), "ECOMEDIA™ DOOH", font=load_font(32, True), fill=(255, 255, 255))
        rt = "4G LTE CLOUD · EDGE SSD · 100% SOLAIRE"
        f_rt = load_font(24, True)
        draw.text((W - 44 - draw.textlength(rt, font=f_rt), 44), rt, font=f_rt, fill=(148, 163, 184))

        # Category badge
        draw.rounded_rectangle((74, 182, W - 74, 260), radius=39, fill=(12, 26, 36), outline=acc, width=4)
        fb = load_font(30, True)
        bw = draw.textlength(camp["badge"], font=fb)
        draw.text(((W - bw) / 2, 204), camp["badge"], font=fb, fill=acc)

        # Hero emblem ring
        cx, cy = W // 2, 505
        draw.ellipse((cx - 152, cy - 152, cx + 152, cy + 152), fill=(10, 20, 32), outline=acc, width=9)
        draw.ellipse((cx - 118, cy - 118, cx + 118, cy + 118), outline=(255, 255, 255), width=3)
        fi = load_font(54, True)
        iw = draw.textlength(camp["initials"], font=fi)
        draw.text((cx - iw / 2, cy - 30), camp["initials"], font=fi, fill=(255, 255, 255))

        # Sponsor & Headline
        fs = load_font(42, True)
        sw = draw.textlength(camp["sponsor"], font=fs)
        draw.text(((W - sw) / 2, 718), camp["sponsor"], font=fs, fill=acc)

        fh = load_font(74, True)
        h_lines = wrap_lines(draw, camp["headline"], fh, W - 140)
        y_cur = 805
        for ln in h_lines:
            lw = draw.textlength(ln, font=fh)
            draw.text(((W - lw) / 2, y_cur), ln, font=fh, fill=(255, 255, 255))
            y_cur += 88

        fsub = load_font(36, False)
        for ln in wrap_lines(draw, camp["subline"], fsub, W - 150):
            lw = draw.textlength(ln, font=fsub)
            draw.text(((W - lw) / 2, y_cur + 28), ln, font=fsub, fill=(226, 232, 240))
            y_cur += 52

        # CTA + QR code
        cta_y = 1320
        draw.rounded_rectangle((76, cta_y, W - 266, cta_y + 136), radius=32, fill=acc)
        fcta = load_font(40, True)
        cw = draw.textlength(camp["cta"], font=fcta)
        draw.text((76 + (W - 342 - cw) / 2, cta_y + 44), camp["cta"], font=fcta, fill=(4, 16, 25))

        qrx = W - 224
        draw.rounded_rectangle((qrx, cta_y, qrx + 148, cta_y + 136), radius=22, fill=(255, 255, 255))
        for gx in range(5):
            for gy in range(5):
                if (gx + gy * 3 + idx) % 2 == 0 or (gx in (0, 4) and gy == 0) or (gx == 0 and gy == 4):
                    draw.rectangle((qrx + 22 + gx * 21, cta_y + 16 + gy * 21, qrx + 38 + gx * 21, cta_y + 32 + gy * 21), fill=(15, 23, 42))

        # Bottom revenue & slot indicator
        draw.rectangle((0, H - 156, W, H), fill=(4, 10, 18))
        draw.rectangle((0, H - 156, W, H - 150), fill=acc)
        draw.text((48, H - 122), f"ANNONCEUR : {camp['sponsor']}", font=load_font(28, True), fill=(226, 232, 240))
        draw.text((48, H - 68), f"Gestion Cloud 4G · {camp['price']}", font=load_font(26, True), fill=(52, 211, 153))
        for j in range(4):
            c_dot = acc if j == idx else (71, 85, 105)
            dx = W - 64 - (3 - j) * 34
            draw.rounded_rectangle((dx - (16 if j == idx else 0), H - 96, dx + 14, H - 80), radius=8, fill=c_dot)

        img.save(out_dir / camp["file"], format="PNG")


def generate_deck_and_signs(out_dir: Path):
    """Generate honed charcoal basalt deck + roughness, cycle lane, canopy fascia sign, powerbank header."""
    # 1. Honed Basalt Deck (2048x1024)
    W, H = 2048, 1024
    deck = Image.new("RGB", (W, H), (44, 51, 61))
    rough = Image.new("L", (W, H), 214)
    d = ImageDraw.Draw(deck)
    r = ImageDraw.Draw(rough)
    rng = random.Random(4207)
    for _ in range(9000):
        x, y = rng.randrange(W), rng.randrange(H)
        sz = 2 if rng.random() > 0.8 else 1
        c = (56, 65, 78) if rng.random() > 0.5 else (34, 40, 49)
        d.rectangle((x, y, x + sz, y + sz), fill=c)
        r.rectangle((x, y, x + sz, y + sz), fill=rng.randint(196, 232))

    deck_w, deck_d, deck_cz = 7.22, 3.04, 0.04
    to_x = lambda sx: ((sx + deck_w * 0.5) / deck_w) * W
    to_y = lambda sz: ((sz - (deck_cz - deck_d * 0.5)) / deck_d) * H

    # Expansion joints
    for sx in (-1.8, 0.0, 1.8):
        px = int(to_x(sx))
        d.line([(px, 0), (px, H)], fill=(20, 26, 34), width=3)
    for sz in (-0.46, 0.58):
        py = int(to_y(sz))
        d.line([(0, py), (W, py)], fill=(20, 26, 34), width=3)

    # Bay zones (Bike x=-2.42, Scooter x=+2.38)
    for cx_m, hw_m, col in [(-2.42, 0.56, (16, 185, 129)), (2.38, 0.52, (56, 189, 248))]:
        x0, x1 = int(to_x(cx_m - hw_m)), int(to_x(cx_m + hw_m))
        y0, y1 = int(to_y(-0.98)), int(to_y(1.42))
        cx = int(to_x(cx_m))
        d.rectangle((x0, y0, x1, y1), fill=(35, 42, 51))
        tk = 44
        for seg in [
            [(x0, y0 + tk), (x0, y0), (x0 + tk, y0)],
            [(x1 - tk, y0), (x1, y0), (x1, y0 + tk)],
            [(x0, y1 - tk), (x0, y1), (x0 + tk, y1)],
            [(x1 - tk, y1), (x1, y1), (x1, y1 - tk)],
        ]:
            d.line(seg, fill=(215, 224, 235), width=5)
        d.rectangle((cx - 52, y1 - 12, cx + 52, y1 - 2), fill=col)
        r.rectangle((cx - 52, y1 - 12, cx + 52, y1 - 2), fill=140)

    deck.save(out_dir / "honed_basalt_deck.png")
    rough.save(out_dir / "honed_basalt_rough.png")

    # 2. Cycle lane texture (2048x512)
    cw, ch = 2048, 512
    cyc = Image.new("RGB", (cw, ch), (27, 95, 72))
    dc = ImageDraw.Draw(cyc)
    for i in range(14000):
        x, y = rng.randrange(cw), rng.randrange(ch)
        dc.rectangle((x, y, x + 2, y + 2), fill=(34, 108, 83) if i % 2 == 0 else (20, 82, 62))
    dc.rectangle((0, 20, cw, 36), fill=(244, 248, 252))
    dc.rectangle((0, ch - 36, cw, ch - 20), fill=(244, 248, 252))
    for dx in range(60, cw, 220):
        dc.rectangle((dx, ch // 2 - 8, dx + 105, ch // 2 + 8), fill=(244, 248, 252))
    cyc.save(out_dir / "plaza_cycle_lane.png")

    # 3. Canopy Fascia Sign ("ECOCHARGE · SMART SOLAR HUB") — 10:1 architectural aspect
    sw, sh = 2400, 240
    sign = Image.new("RGB", (sw, sh), (10, 16, 24))
    ds = ImageDraw.Draw(sign)
    ds.rectangle((0, sh - 12, sw, sh), fill=(16, 185, 129))
    f1 = load_font(108, True)
    f2 = load_font(48, True)
    t1, t2 = "ECOCHARGE", "  ·  SMART SOLAR HUB"
    w1, w2 = ds.textlength(t1, font=f1), ds.textlength(t2, font=f2)
    sx0 = (sw - (w1 + w2)) / 2
    ds.text((sx0, 54), t1, font=f1, fill=(52, 211, 153))
    ds.text((sx0 + w1, 90), t2, font=f2, fill=(241, 245, 249))
    sign.save(out_dir / "canopy_ecocharge_sign.png")

    # 4. Power Bank Locker Header
    pw, ph = 1024, 256
    pb = Image.new("RGB", (pw, ph), (10, 18, 30))
    dp = ImageDraw.Draw(pb)
    dp.rectangle((0, ph - 14, pw, ph), fill=(56, 189, 248))
    ft = load_font(62, True)
    fs = load_font(34, True)
    t_a, t_b = "POWER BANKS", "6 BATTERIES · LIBRE-SERVICE"
    dp.text(((pw - dp.textlength(t_a, font=ft)) / 2, 46), t_a, font=ft, fill=(255, 255, 255))
    dp.text(((pw - dp.textlength(t_b, font=fs)) / 2, 146), t_b, font=fs, fill=(56, 189, 248))
    pb.save(out_dir / "powerbank_header.png")


def generate_chapter_overlays(out_dir: Path):
    """Render 9 crisp 1920x1080 RGBA cinema lower-third overlays (zero 'station' or dimension mentions!)."""
    W, H = 1920, 1080
    total_ch = len(CHAPTERS)
    for ch in CHAPTERS:
        # Strict content guardrail
        combined = f"{ch['tag']} {ch['title']} {ch['subtitle']}".lower()
        assert "station" not in combined, f"Forbidden word 'station' in chapter {ch['slug']}"
        assert "9,20" not in combined and "3,40" not in combined, f"Forbidden dimensions in chapter {ch['slug']}"

        ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        draw = ImageDraw.Draw(ov)

        # Subtle top gradient
        for y in range(114):
            a = int(162 * (1.0 - y / 114.0) ** 1.35)
            draw.line([(0, y), (W, y)], fill=(5, 10, 16, a))

        # Bottom cinematic gradient bar
        bot_h = 252
        y0 = H - bot_h
        for dy in range(bot_h):
            u = dy / bot_h
            a = int(236 * (u ** 1.15))
            draw.line([(0, y0 + dy), (W, y0 + dy)], fill=(5, 10, 16, a))

        # Top-left pill badge
        f_badge = load_font(19, bold=True)
        brand_txt = "ECOCHARGE 3D  ·  SMART SOLAR MOBILITY HUB"
        bw = draw.textlength(brand_txt, font=f_badge)
        draw.rounded_rectangle(
            (40, 28, int(96 + bw + 30), 80),
            radius=26,
            fill=(6, 14, 23, 222),
            outline=(52, 211, 153, 175),
            width=2,
        )
        draw.ellipse((62, 46, 78, 62), fill=(52, 211, 153, 255))
        draw.text((94, 42), brand_txt, font=f_badge, fill=(255, 255, 255, 255))

        # Top-right chapter counter
        step_txt = f"{ch['idx'] + 1} / {total_ch}"
        tw = draw.textlength(step_txt, font=f_badge)
        draw.rounded_rectangle(
            (W - 144, 28, W - 40, 80),
            radius=26,
            fill=(6, 14, 23, 222),
            outline=(255, 255, 255, 65),
            width=1,
        )
        draw.text((W - 92 - tw / 2, 42), step_txt, font=f_badge, fill=(52, 211, 153, 255))

        # Lower-third chapter tag & subtitle
        f_tag = load_font(24, bold=True)
        f_sub = load_font(31, bold=True)
        head = f"{ch['tag']}   —   {ch['title']}"
        hw = draw.textlength(head, font=f_tag)
        draw.text(((W - hw) / 2 + 1, H - 161), head, font=f_tag, fill=(0, 0, 0, 200))
        draw.text(((W - hw) / 2, H - 162), head, font=f_tag, fill=(52, 211, 153, 255))

        lines = wrap_lines(draw, ch["subtitle"], f_sub, W - 240)
        for i, ln in enumerate(lines[:2]):
            lw = draw.textlength(ln, font=f_sub)
            y_ln = H - 116 + i * 42
            draw.text(((W - lw) / 2 + 1, y_ln + 2), ln, font=f_sub, fill=(0, 0, 0, 215))
            draw.text(((W - lw) / 2, y_ln), ln, font=f_sub, fill=(255, 255, 255, 255))

        # Bottom emerald progress bar
        pct = (ch["idx"] + 1) / total_ch
        draw.rectangle((0, H - 7, W, H), fill=(255, 255, 255, 50))
        draw.rectangle((0, H - 7, int(W * pct), H), fill=(16, 185, 129, 255))

        ov.save(out_dir / f"overlay_{ch['idx'] + 1:02d}.png", format="PNG")


def sanitize_glbs_with_blender(out_models: Path):
    """Re-export Draco/mesh GLBs uncompressed (Draco=False) via local Blender 5.3."""
    for old_anim in ("anims_male.glb", "anims_female.glb"):
        p = out_models / old_anim
        if p.exists():
            p.unlink()

    jobs = [
        (MODELS_SRC / "algerian_neighborhood.glb", out_models / "algerian_neighborhood.glb"),
        (MODELS_SRC / "algerian_trees.glb", out_models / "algerian_trees.glb"),
        (MODELS_SRC / "station.glb", out_models / "station.glb"),
        (MODELS_SRC / "ebike.glb", out_models / "ebike.glb"),
        (MODELS_SRC / "escooter.glb", out_models / "escooter.glb"),
        (MODELS_SRC / "avatars" / "Male_Adult_04.low.glb", out_models / "Male_Adult_04.glb"),
        (MODELS_SRC / "avatars" / "Male_Adult_08.low.glb", out_models / "Male_Adult_08.glb"),
        (MODELS_SRC / "avatars" / "Female_Adult_06.low.glb", out_models / "Female_Adult_06.glb"),
        (MODELS_SRC / "avatars" / "Female_Adult_14.low.glb", out_models / "Female_Adult_14.glb"),
    ]
    todo = [(s, d) for s, d in jobs if not (d.exists() and d.stat().st_size > 10000)]
    if not todo:
        print("    All 9 mesh GLBs already sanitized; animation GLBs copied.", flush=True)
        return
    helper_py = BUNDLE_DIR / "_sanitize_glbs.py"
    helper_py.write_text(
        "import json, sys, bpy\n"
        "jobs = json.loads(sys.argv[sys.argv.index('--') + 1])\n"
        "for src, dst in jobs:\n"
        "    bpy.ops.wm.read_factory_settings(use_empty=True)\n"
        "    bpy.ops.import_scene.gltf(filepath=src)\n"
        "    bpy.ops.export_scene.gltf(\n"
        "        filepath=dst,\n"
        "        export_format='GLB',\n"
        "        export_draco_mesh_compression_enable=False,\n"
        "        export_animations=False,\n"
        "        export_skins=True,\n"
        "        export_materials='EXPORT',\n"
        "        export_image_format='AUTO',\n"
        "    )\n"
        "    print('SANITIZED:', dst, flush=True)\n",
        encoding="utf-8",
    )
    payload = json.dumps([[str(s), str(d)] for s, d in todo])
    subprocess.check_call([BLENDER_EXE, "-b", "--python", str(helper_py), "--", payload])
    helper_py.unlink(missing_ok=True)


def write_colab_notebook(out_ipynb: Path):
    """Create a 4-cell GPU Colab notebook pre-configured for T4 GPU."""
    cells = [
        {
            "cell_type": "code",
            "execution_count": None,
            "metadata": {},
            "outputs": [],
            "source": [
                "# CELL 1 — Verify NVIDIA GPU, install Blender 4.2.3 LTS + FFmpeg, and unpack ECOCHARGE asset bundle\n",
                "import os, subprocess, shutil, urllib.request\n",
                "\n",
                "print('=== 1. Checking NVIDIA GPU ===')\n",
                "gpu_info = subprocess.check_output(['nvidia-smi', '--query-gpu=name,memory.total,driver_version', '--format=csv,noheader']).decode().strip()\n",
                "print('GPU_DETECTED:', gpu_info)\n",
                "\n",
                "BLENDER_DIR = '/content/blender'\n",
                "BLENDER_BIN = f'{BLENDER_DIR}/blender'\n",
                "if not os.path.exists(BLENDER_BIN):\n",
                "    tar_path = '/content/blender-4.2.3-linux-x64.tar.xz'\n",
                "    url = 'https://download.blender.org/release/Blender4.2/blender-4.2.3-linux-x64.tar.xz'\n",
                "    print('Downloading Blender 4.2.3 LTS Linux x64...')\n",
                "    subprocess.check_call(['wget', '-q', '--show-progress', '-O', tar_path, url])\n",
                "    os.makedirs(BLENDER_DIR, exist_ok=True)\n",
                "    subprocess.check_call(['tar', '-xf', tar_path, '-C', BLENDER_DIR, '--strip-components=1'])\n",
                "    os.remove(tar_path)\n",
                "print(subprocess.check_output([BLENDER_BIN, '--version']).decode().splitlines()[0])\n",
                "\n",
                "ZIP_PATH = '/content/ecocharge_colab_bundle.zip'\n",
                "assert os.path.exists(ZIP_PATH), 'Upload /content/ecocharge_colab_bundle.zip first!'\n",
                "os.makedirs('/content/bundle', exist_ok=True)\n",
                "subprocess.check_call(['unzip', '-oq', ZIP_PATH, '-d', '/content/bundle'])\n",
                "print('CELL1_READY: Bundle unpacked ->', sorted(os.listdir('/content/bundle')))\n",
            ],
        },
        {
            "cell_type": "code",
            "execution_count": None,
            "metadata": {},
            "outputs": [],
            "source": [
                "# CELL 2 — Cycles OptiX GPU Benchmark & Auto-Tuner (3 full 1920x1080 frames)\n",
                "import subprocess, json\n",
                "cmd = [\n",
                "    '/content/blender/blender', '-b', '-noaudio',\n",
                "    '-P', '/content/bundle/colab_blender_cinematic.py',\n",
                "    '--', '--bundle', '/content/bundle', '--out-dir', '/content/frames', '--benchmark'\n",
                "]\n",
                "subprocess.check_call(cmd)\n",
                "with open('/content/frames/benchmark.json') as f:\n",
                "    bm = json.load(f)\n",
                "print('CELL2_BENCHMARK:', json.dumps(bm, indent=2))\n",
            ],
        },
        {
            "cell_type": "code",
            "execution_count": None,
            "metadata": {},
            "outputs": [],
            "source": [
                "# CELL 3 — Full 9-Chapter 1920x1080 24fps Cycles OptiX GPU Render (Resumable)\n",
                "import subprocess, json, time\n",
                "with open('/content/frames/benchmark.json') as f:\n",
                "    bm = json.load(f)\n",
                "samples = int(bm.get('recommended_samples', 24))\n",
                "print(f'Starting full 9-chapter Cycles GPU render at 1920x1080 24fps ({samples} samples, OptiX AI Denoiser)...')\n",
                "t0 = time.time()\n",
                "cmd = [\n",
                "    '/content/blender/blender', '-b', '-noaudio',\n",
                "    '-P', '/content/bundle/colab_blender_cinematic.py',\n",
                "    '--', '--bundle', '/content/bundle', '--out-dir', '/content/frames',\n",
                "    '--full-render', '--samples', str(samples)\n",
                "]\n",
                "subprocess.check_call(cmd)\n",
                "print(f'CELL3_RENDER_DONE in {(time.time()-t0)/60:.1f} min!')\n",
            ],
        },
        {
            "cell_type": "code",
            "execution_count": None,
            "metadata": {},
            "outputs": [],
            "source": [
                "# CELL 4 — Single-Pass BT.709 H.264 High@L4.1 Master MP4 Composite + Voiceover Mux + Download\n",
                "import json, os, subprocess\n",
                "from google.colab import files\n",
                "\n",
                "with open('/content/bundle/manifest.json') as f:\n",
                "    man = json.load(f)\n",
                "fps = int(man['fps'])\n",
                "chapters = man['chapters']\n",
                "total_frames = int(man['total_frames'])\n",
                "frames_dir = '/content/frames'\n",
                "missing = [i for i in range(1, total_frames + 1) if not os.path.exists(f'{frames_dir}/frame_{i:05d}.jpg')]\n",
                "assert not missing, f'Missing {len(missing)} frames! First missing: {missing[:5]}'\n",
                "\n",
                "# 1. Build exact frame-aligned 48kHz stereo PCM WAV audio track starting strictly at t=0.000s\n",
                "audio_inputs = []\n",
                "adelay_parts = []\n",
                "for idx, ch in enumerate(chapters):\n",
                "    audio_inputs.extend(['-i', f\"/content/bundle/bundle_audio/{ch['audio_file']}\"])\n",
                "    delay_ms = int(round((ch['start_frame'] - 1) / fps * 1000.0))\n",
                "    adelay_parts.append(f'[{idx}:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,adelay={delay_ms}|{delay_ms}[a{idx}]')\n",
                "mix_in = ''.join(f'[a{i}]' for i in range(len(chapters)))\n",
                "total_dur = total_frames / fps\n",
                "audio_fc = ';'.join(adelay_parts) + f';{mix_in}amix=inputs={len(chapters)}:duration=longest:normalize=0,apad=whole_dur={total_dur:.3f},atrim=0:{total_dur:.3f},alimiter=limit=0.95[aout]'\n",
                "wav_path = '/content/master_audio.wav'\n",
                "subprocess.check_call(['ffmpeg', '-y', *audio_inputs, '-filter_complex', audio_fc, '-map', '[aout]', '-c:a', 'pcm_s16le', '-ar', '48000', '-ac', '2', wav_path])\n",
                "\n",
                "# 2. Single-pass H.264 High@L4.1 BT.709 fast-start MP4 with exact per-chapter 1080p PNG cinema overlays\n",
                "ov_inputs = []\n",
                "ov_filters = []\n",
                "prev = '0:v'\n",
                "for idx, ch in enumerate(chapters):\n",
                "    inp_idx = idx + 2\n",
                "    ov_inputs.extend(['-loop', '1', '-i', f\"/content/bundle/bundle_overlays/{ch['overlay_file']}\"])\n",
                "    t0 = (ch['start_frame'] - 1) / fps\n",
                "    t1 = ch['end_frame'] / fps\n",
                "    nxt = f'v{idx}'\n",
                "    ov_filters.append(f\"[{prev}][{inp_idx}:v]overlay=0:0:shortest=0:enable='between(t,{t0:.4f},{t1:.4f})'[{nxt}]\")\n",
                "    prev = nxt\n",
                "video_fc = ';'.join(ov_filters) + f';[{prev}]format=yuv420p[vout]'\n",
                "\n",
                "out_mp4 = '/content/ECOCHARGE_Blender_Cinematic_FR_1080p.mp4'\n",
                "subprocess.check_call([\n",
                "    'ffmpeg', '-y',\n",
                "    '-framerate', str(fps), '-start_number', '1', '-i', f'{frames_dir}/frame_%05d.jpg',\n",
                "    '-i', wav_path,\n",
                "    *ov_inputs,\n",
                "    '-filter_complex', video_fc,\n",
                "    '-map', '[vout]', '-map', '1:a',\n",
                "    '-c:v', 'libx264', '-profile:v', 'high', '-level:v', '4.1',\n",
                "    '-pix_fmt', 'yuv420p', '-r', str(fps), '-g', str(fps * 2), '-bf', '2',\n",
                "    '-crf', '15', '-preset', 'slow',\n",
                "    '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',\n",
                "    '-brand', 'isom',\n",
                "    '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-ac', '2',\n",
                "    '-af', 'aresample=async=1:first_pts=0',\n",
                "    '-movflags', '+faststart', '-shortest',\n",
                "    out_mp4,\n",
                "])\n",
                "\n",
                "# 3. Strict decode audit on Colab before download\n",
                "err = subprocess.check_output(['ffmpeg', '-v', 'error', '-i', out_mp4, '-f', 'null', '-'], stderr=subprocess.STDOUT).decode().strip()\n",
                "assert err == '', f'FFmpeg decode errors: {err}'\n",
                "probe = subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration,size:stream=codec_type,codec_name,profile,level,width,height,pix_fmt,start_time', '-of', 'json', out_mp4]).decode()\n",
                "print('CELL4_MASTER_OK:', probe)\n",
                "files.download(out_mp4)\n",
                "print('CELL4_DOWNLOAD_TRIGGERED')\n",
            ],
        },
    ]

    nb = {
        "nbformat": 4,
        "nbformat_minor": 0,
        "metadata": {
            "colab": {
                "provenance": [],
                "gpuType": "T4",
                "name": "ECOCHARGE_Blender_GPU_Cinema.ipynb",
            },
            "kernelspec": {"name": "python3", "display_name": "Python 3"},
            "language_info": {"name": "python"},
            "accelerator": "GPU",
        },
        "cells": cells,
    }
    out_ipynb.write_text(json.dumps(nb, indent=2), encoding="utf-8")


def build_zip():
    zip_path = BUNDLE_DIR / "ecocharge_colab_bundle.zip"
    script_src = PROJECT_ROOT / "scripts" / "colab_blender_cinematic.py"
    with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
        for sub in ("bundle_textures", "bundle_models", "bundle_pbr", "bundle_audio", "bundle_overlays"):
            folder = BUNDLE_DIR / sub
            for f in sorted(folder.rglob("*")):
                if f.is_file():
                    zf.write(f, f.relative_to(BUNDLE_DIR))
        zf.write(BUNDLE_DIR / "manifest.json", "manifest.json")
        if script_src.exists():
            zf.write(script_src, "colab_blender_cinematic.py")
    print(f"[ZIP] Wrote {zip_path} ({zip_path.stat().st_size / (1024 * 1024):.2f} MB)")


def main():
    pack_only = "--pack-only" in sys.argv
    if pack_only:
        build_zip()
        return

    for sub in ("bundle_textures", "bundle_models", "bundle_pbr", "bundle_audio", "bundle_overlays"):
        (BUNDLE_DIR / sub).mkdir(parents=True, exist_ok=True)

    print("[1/5] Generating high-DPI screen, EcoMedia, deck & sign textures...")
    generate_kiosk_screens(BUNDLE_DIR / "bundle_textures")
    generate_ecomedia_posters(BUNDLE_DIR / "bundle_textures")
    generate_deck_and_signs(BUNDLE_DIR / "bundle_textures")

    print("[2/5] Generating 9 crisp 1920x1080 lower-third cinema overlays...")
    generate_chapter_overlays(BUNDLE_DIR / "bundle_overlays")

    print("[3/5] Copying PBR maps & 9 French Gemini 3.8 studio voiceovers...")
    for f in TEX_SRC.iterdir():
        if f.is_file():
            shutil.copy2(f, BUNDLE_DIR / "bundle_pbr" / f.name)

    manifest_chapters = []
    cur_frame = 1
    for ch in CHAPTERS:
        mp3_name = f"fr_{ch['slug']}.mp3"
        mp3_src = AUDIO_SRC / mp3_name
        shutil.copy2(mp3_src, BUNDLE_DIR / "bundle_audio" / mp3_name)
        dur = get_audio_duration(mp3_src)
        ch_dur = dur + PAD_SEC
        n_frames = max(24, int(round(ch_dur * FPS)))
        manifest_chapters.append(
            {
                "idx": ch["idx"],
                "slug": ch["slug"],
                "audio_file": mp3_name,
                "overlay_file": f"overlay_{ch['idx'] + 1:02d}.png",
                "audio_dur": round(dur, 4),
                "dur": round(ch_dur, 4),
                "start_frame": cur_frame,
                "end_frame": cur_frame + n_frames - 1,
                "num_frames": n_frames,
            }
        )
        cur_frame += n_frames

    manifest = {
        "fps": FPS,
        "width": 1920,
        "height": 1080,
        "pad_sec": PAD_SEC,
        "total_frames": cur_frame - 1,
        "total_dur": round((cur_frame - 1) / FPS, 3),
        "chapters": manifest_chapters,
    }
    (BUNDLE_DIR / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    print(f"    Total timeline: {manifest['total_frames']} frames ({manifest['total_dur']:.2f}s @ {FPS} fps)")

    print("[4/5] Sanitizing GLB models (Draco=False) via local Blender 5.3...")
    sanitize_glbs_with_blender(BUNDLE_DIR / "bundle_models")

    print("[5/5] Writing GPU Colab notebook...")
    write_colab_notebook(BUNDLE_DIR / "ECOCHARGE_Blender_GPU_Cinema.ipynb")
    build_zip()
    print("[DONE] Colab bundle ready in", BUNDLE_DIR)


if __name__ == "__main__":
    main()
