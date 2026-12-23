"""
ECOCHARGE 3D — Animated Cinema Master v2 (Option 1: 100% Faithful Live-Site + Motion Graphics)
Features over v1:
  - Solo hero choreography per chapter (zero photobombing / overlapping avatars!)
  - All verified 3D fixes active: Power Bank door clearance, released scooter/bike handlebar arms,
    opaque OLED payment overlay, real ECOCHARGE Studio laptop dashboard screen, Space-Gray laptop,
    fixed non-breaking '%' text wrap on EcoMedia™ 75" DOOH ads.
  - Per-frame animated 1920x1080 motion graphics (sliding lower-third cards, emerald line wipes,
    animated floating tech-spec pills, smooth continuous global progress bar, intro title & end card).
  - True 0.45s smooth cross-dissolves (xfade) between chapters!
  - Studio audio mix: 9 Gemini 3.8 French (or Arabic) voiceovers + ducked warm ambient music + timed foley + -14 LUFS.
  - Windows-safe single-pass H.264 High@L4.1 BT.709 fast-start MP4 (0 decode errors).
"""

import argparse
import math
import os
import subprocess
import tempfile
import threading
import time
import wave
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from playwright.sync_api import sync_playwright

PROJECT_ROOT = Path(__file__).resolve().parent.parent
AUDIO_DIR = PROJECT_ROOT / "public" / "audio" / "explainer"
OUT_DIR = PROJECT_ROOT / "public" / "videos"
CHROME_PATH = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
BASE_URL = "http://127.0.0.1:5173/"

WIDTH = 1920
HEIGHT = 1080
FPS = 30
SR = 48000
LEAD_IN = 0.40
TAIL_PAD = 0.65
XFADE_SEC = 0.40

# 9 chapters: zero "station" mentions, zero physical dimension callouts!
CHAPTERS = [
    {
        "slug": "01_overview",
        "scenario": "all",
        "pills": ["2,4 kWc SOLAIRE", "5 SERVICES", "AUTONOME 24/7"],
        "fr": ("01 · Vue d’ensemble", "Pavillon Solaire Urbain Autonome",
               "Pavillon solaire autonome réunissant 5 services de recharge et le totem EcoMedia™ au cœur d’un quartier algérien."),
        "ar": ("01 · نظرة عامة", "منصة شحن شمسية حضرية مستقلة",
               "منصة شحن متعددة الخدمات تعمل بالطاقة الشمسية وتجمع خمس خدمات شحن وشاشة إيكو ميديا الذكية."),
        "cam": [
            ([-5.5, 3.30, 12.6], [-0.20, 0.55, -0.25], 40),
            ([0.15, 2.05, 11.2], [0.05, 0.55, -0.25], 39),
            ([4.95, 2.40, 10.9], [0.25, 0.50, -0.20], 40),
        ],
    },
    {
        "slug": "02_solar",
        "scenario": "none",
        "pills": ["PANNEAUX PV 2,4 kWc", "BATTERIES LiFePO4", "CÂBLAGE ENTERRÉ"],
        "fr": ("02 · Chaîne énergétique", "Toiture Solaire, Batteries & Câblage Souterrain",
               "Production solaire 2,4 kWc, stockage LiFePO4 jour et nuit, protections 30 mA et distribution électrique enterrée."),
        "ar": ("02 · السلسلة الطاقوية", "الطاقة الشمسية والتوصيلات الأرضية",
               "ستة ألواح شمسية ومنظم شحن ذكي وبطاريات آمنة مع تمديدات كهربائية مخفية تحت الأرض وحماية تفاضلية شاملة."),
        "cam": [
            ([4.8, 4.20, 6.4], [0.0, 1.95, -0.15], 40),
            ([1.85, 1.25, 5.15], [0.0, 0.42, -0.18], 39),
            ([-1.65, 1.05, 4.85], [0.0, 0.36, -0.18], 39),
        ],
    },
    {
        "slug": "03_kiosk",
        "scenario": "none",
        "pills": ["ESPÈCES DZD (DA)", "EDAHABIA · CIB", "NFC SANS CONTACT"],
        "fr": ("03 · Borne & Paiement", "Terminal 3-en-1 : Espèces (DA), Carte & NFC",
               "Borne interactive avec paiement inclusif 3-en-1 : espèces en dinars, cartes Edahabia / CIB et sans contact NFC."),
        "ar": ("03 · الواجهة والدفع", "جهاز دفع ثلاثي: كاش (دج)، بطاقة أو NFC",
               "واجهة تفاعلية تدعم الدفع نقداً بالدينار الجزائري والبطاقة الذهبية وCIB والدفع اللاتلامسي عبر الهاتف."),
        "cam": [
            ([1.75, 1.32, 5.25], [0.0, 0.56, -0.12], 39),
            ([0.12, 0.90, 3.65], [0.0, 0.44, -0.12], 38),
            ([-0.68, 0.84, 3.80], [0.0, 0.36, -0.12], 38),
        ],
    },
    {
        "slug": "04_bike",
        "scenario": "bike",
        "pills": ["RAMPE DOUCE", "VERROU ANTI-VOL", "BRANCHEMENT MANUEL"],
        "fr": ("04 · Vélo électrique", "Baie Vélo Sécurisée & Branchement Manuel",
               "Montée fluide sur rampe dédiée, verrouillage anti-vol de la roue avant et branchement manuel direct."),
        "ar": ("04 · الدراجة الكهربائية", "موقف الدراجة المؤمّن والتوصيل اليدوي",
               "صعود سلس عبر المنحدر المخصص، قفل كهروميكانيكي مضاد للسرقة، وتوصيل يدوي مباشر لكابل الشحن."),
        "cam": [
            ([-4.85, 1.35, 6.15], [-2.35, 0.00, 0.90], 40),
            ([-1.25, 1.15, 4.55], [-2.35, 0.12, 0.25], 39),
            ([-0.78, 1.16, 4.25], [-2.18, 0.16, 0.22], 39),
        ],
    },
    {
        "slug": "05_scooter",
        "scenario": "scooter",
        "pills": ["BAIE INDÉPENDANTE", "PINCE DE POTENCE", "CHARGE SÉCURISÉE"],
        "fr": ("05 · Trottinette", "Baie Trottinette Électrique Indépendante",
               "Baie trottinette sécurisée sur l’aile droite avec pince automatique, paiement carte et branchement manuel."),
        "ar": ("05 · السكوتر الكهربائي", "موقف السكوتر الكهربائي المستقل",
               "موقف مستقل للسكوتر الكهربائي مزود بمشبك تثبيت آلي وتوصيل يدوي آمن للشاحن المخصص."),
        "cam": [
            ([4.85, 1.35, 6.15], [2.32, 0.00, 0.90], 40),
            ([1.28, 1.15, 4.55], [2.32, 0.12, 0.25], 39),
            ([0.82, 1.16, 4.25], [2.16, 0.16, 0.22], 39),
        ],
    },
    {
        "slug": "06_laptop",
        "scenario": "laptop",
        "pills": ["PRISE 220 V PUR SINUS", "BUREAU CHÊNE OMBRAGÉ", "PAIEMENT ESPÈCES DA"],
        "fr": ("06 · PC Portable 220 V", "Espace Travail Ombragé & Prise 220 V",
               "Poste de travail ombragé en chêne : paiement en dinars et branchement manuel de son propre chargeur 220 volts."),
        "ar": ("06 · الحاسوب المحمول", "مساحة عمل مظللة ومأخذ 220 فولت",
               "مساحة عمل هادئة في الظل تتيح الدفع نقداً وتوصيل الشاحن الشخصي في مأخذ 220 فولت المحمي."),
        "cam": [
            ([-2.95, 1.24, 4.35], [-0.90, 0.24, 0.50], 39),
            ([-2.42, 1.06, 3.45], [-0.78, 0.24, 0.42], 38),
            ([-1.58, 1.06, 3.68], [-0.66, 0.24, 0.46], 38),
        ],
    },
    {
        "slug": "07_phone",
        "scenario": "phone",
        "pills": ["USB-C PD 30 W", "BANQUETTE LOUNGE", "6 POWER BANKS"],
        "fr": ("07 · Mobile & Power Banks", "Assises Lounge, USB Rapides & 6 Power Banks",
               "Banquette lounge dédiée aux mobiles : ports USB rapides en façade ou emprunt d’une batterie portable depuis le casier vitré."),
        "ar": ("07 · الهاتف والبطاريات", "مقاعد مريحة ومنافذ USB وخزانة Power Banks",
               "مقاعد مريحة لمستخدمي الهواتف مع منافذ شحن سريع وخزانة ذكية للبطاريات المحمولة."),
        "cam": [
            ([1.22, 1.18, 4.35], [1.22, 0.26, 0.22], 39),
            ([3.45, 1.12, 4.65], [2.45, 0.22, 0.14], 39),
            ([1.28, 1.08, 3.95], [1.22, 0.26, 0.22], 39),
        ],
    },
    {
        "slug": "08_ecomedia",
        "scenario": "none",
        "pills": ["TOTEM DOOH 75\"", "CLOUD 4G · SSD 32 Go", "REVENUS PUBLICITAIRES"],
        "fr": ("08 · EcoMedia™ & Pubs", "Totem DOOH 75\" & Hébergement Cloud-Edge 4G",
               "Totem publicitaire solaire EcoMedia™ 75\" : hébergement Cloud 4G, cache SSD local 32 Go et mise à jour instantanée."),
        "ar": ("08 · إيكو ميديا والإعلانات", "شاشة إيكو ميديا 75\" والاستضافة السحابية 4G",
               "منصة إيكو ميديا الإعلانية الشمسية: استضافة سحابية عبر الجيل الرابع واستبدال فوري للإعلانات."),
        "cam": [
            ([6.15, 1.18, 5.45], [4.82, 0.28, 0.48], 40),
            ([4.65, 0.85, 4.55], [4.82, 0.24, 0.50], 39),
            ([3.65, 1.02, 4.95], [4.68, 0.26, 0.46], 39),
        ],
    },
    {
        "slug": "09_business",
        "scenario": "all",
        "pills": ["MODÈLE RENTABLE", "PAIEMENT INCLUSIF", "ÉNERGIE 100 % PROPRE"],
        "fr": ("09 · Modèle économique", "Rentabilité Durable, Paiement Inclusif & Impact",
               "Les revenus publicitaires EcoMedia™ et le paiement inclusif financent la maintenance et l’énergie propre."),
        "ar": ("09 · النموذج الاقتصادي", "الربحية المستدامة والدفع الشامل",
               "نموذج اقتصادي متكامل تجمع فيه عائدات الإعلانات وخدمات الشحن بين الاستدامة والطاقة النظيفة."),
        "cam": [
            ([1.45, 1.65, 7.65], [0.20, 0.55, -0.10], 40),
            ([-0.65, 2.35, 11.2], [0.05, 0.58, -0.22], 40),
            ([-2.25, 3.15, 12.6], [0.05, 0.58, -0.22], 40),
        ],
    },
]

VIRTUAL_CLOCK_INIT_JS = r"""
(() => {
  window.__ECO_CAPTURE_MODE__ = true;
  const realPerfNow = performance.now.bind(performance);
  const realDateNow = Date.now.bind(Date);
  const realRAF = window.requestAnimationFrame.bind(window);
  const realCAF = window.cancelAnimationFrame.bind(window);
  const realSetTimeout = window.setTimeout.bind(window);
  const realClearTimeout = window.clearTimeout.bind(window);
  const realSetInterval = window.setInterval.bind(window);
  const realClearInterval = window.clearInterval.bind(window);

  const v = { active: false, nowMs: 0, dateBase: 0, nextId: 1, rafQueue: new Map(), timers: new Map() };
  window.__ECO_VCLOCK__ = v;

  window.performance.now = () => (v.active ? v.nowMs : realPerfNow());
  Date.now = () => (v.active ? Math.floor(v.dateBase + v.nowMs) : realDateNow());

  window.requestAnimationFrame = (cb) => {
    if (!v.active) return realRAF(cb);
    const id = v.nextId++;
    v.rafQueue.set(id, cb);
    return id;
  };
  window.cancelAnimationFrame = (id) => {
    if (v.rafQueue.has(id)) { v.rafQueue.delete(id); return; }
    realCAF(id);
  };
  window.setTimeout = (fn, ms = 0, ...args) => {
    if (!v.active) return realSetTimeout(fn, ms, ...args);
    const id = v.nextId++;
    v.timers.set(id, { fn, args, at: v.nowMs + Math.max(0, Number(ms) || 0), interval: null });
    return id;
  };
  window.clearTimeout = (id) => {
    if (v.timers.has(id)) { v.timers.delete(id); return; }
    realClearTimeout(id);
  };
  window.setInterval = (fn, ms = 0, ...args) => {
    if (!v.active) return realSetInterval(fn, ms, ...args);
    const id = v.nextId++;
    const step = Math.max(1, Number(ms) || 16);
    v.timers.set(id, { fn, args, at: v.nowMs + step, interval: step });
    return id;
  };
  window.clearInterval = (id) => {
    if (v.timers.has(id)) { v.timers.delete(id); return; }
    realClearInterval(id);
  };
  v.enable = () => {
    if (v.active) return;
    v.nowMs = realPerfNow();
    v.dateBase = realDateNow() - v.nowMs;
    v.active = true;
  };
  v.flushReal = (ms = 140) => new Promise((res) => realSetTimeout(res, ms));
  v.advanceClockOnly = (dtMs) => { v.nowMs += dtMs; };
  v.stepMs = (dtMs) => {
    v.nowMs += dtMs;
    const due = [];
    for (const [id, t] of v.timers.entries()) {
      if (t.at <= v.nowMs) due.push([id, t]);
    }
    for (const [id, t] of due) {
      if (t.interval !== null) t.at = v.nowMs + t.interval;
      else v.timers.delete(id);
      try { if (typeof t.fn === 'function') t.fn(...t.args); } catch (e) {}
    }
    const batch = Array.from(v.rafQueue.entries());
    v.rafQueue.clear();
    for (const [, cb] of batch) {
      try { cb(v.nowMs); } catch (e) {}
    }
  };
})();
"""


def ease_out_cubic(u: float) -> float:
    u = max(0.0, min(1.0, u))
    return 1.0 - (1.0 - u) ** 3


def ease_in_out_cubic(u: float) -> float:
    u = max(0.0, min(1.0, u))
    return 4.0 * u * u * u if u < 0.5 else 1.0 - ((-2.0 * u + 2.0) ** 3) / 2.0


def eval_cam_track(keys: list, u: float):
    u = max(0.0, min(1.0, u))
    n = len(keys)
    if n == 1:
        return keys[0]
    seg_f = u * (n - 1)
    i0 = min(n - 2, int(seg_f))
    t = ease_in_out_cubic(seg_f - i0)
    p0, tg0, fv0 = keys[i0]
    p1, tg1, fv1 = keys[i0 + 1]
    pos = [p0[k] + (p1[k] - p0[k]) * t for k in range(3)]
    tgt = [tg0[k] + (tg1[k] - tg0[k]) * t for k in range(3)]
    fov = fv0 + (fv1 - fv0) * t
    return pos, tgt, fov


def load_font(size: int, bold: bool = True) -> ImageFont.FreeTypeFont:
    for c in (
        r"C:\Windows\Fonts\segoeuib.ttf" if bold else r"C:\Windows\Fonts\segoeui.ttf",
        r"C:\Windows\Fonts\arialbd.ttf" if bold else r"C:\Windows\Fonts\arial.ttf",
    ):
        if os.path.exists(c):
            return ImageFont.truetype(c, size)
    return ImageFont.load_default()


# Pre-load fonts once for lightning-fast per-frame motion graphics
FONT_BADGE = load_font(18, bold=True)
FONT_PILL = load_font(17, bold=True)
FONT_TAG = load_font(23, bold=True)
FONT_TITLE = load_font(38, bold=True)
FONT_SUB = load_font(29, bold=False)


_STATIC_OV_CACHE = {}


def _get_static_overlay(ch_idx: int, total_ch: int) -> Image.Image:
    key = (ch_idx, total_ch)
    if key in _STATIC_OV_CACHE:
        return _STATIC_OV_CACHE[key]
    ov = Image.new("RGBA", (WIDTH, HEIGHT), (0, 0, 0, 0))
    draw = ImageDraw.Draw(ov)
    for y in range(106):
        a = int(138 * (1.0 - y / 106.0) ** 1.45)
        draw.line([(0, y), (WIDTH, y)], fill=(5, 10, 16, a))
    bot_h = 278
    y0 = HEIGHT - bot_h
    for dy in range(bot_h):
        u = dy / bot_h
        a = int(242 * (u ** 1.12))
        draw.line([(0, y0 + dy), (WIDTH, y0 + dy)], fill=(5, 10, 16, a))
    brand_txt = "ECOCHARGE 3D  ·  SOLAR MOBILITY HUB"
    bw = draw.textlength(brand_txt, font=FONT_BADGE)
    draw.rounded_rectangle((40, 26, int(96 + bw + 26), 74), radius=24, fill=(6, 14, 23, 212), outline=(52, 211, 153, 185), width=2)
    draw.ellipse((60, 42, 76, 58), fill=(52, 211, 153, 255))
    draw.text((90, 39), brand_txt, font=FONT_BADGE, fill=(255, 255, 255, 255))
    step_txt = f"{ch_idx + 1} / {total_ch}"
    tw = draw.textlength(step_txt, font=FONT_BADGE)
    draw.rounded_rectangle((WIDTH - 136, 26, WIDTH - 40, 74), radius=24, fill=(6, 14, 23, 212), outline=(255, 255, 255, 75), width=1)
    draw.text((WIDTH - 88 - tw / 2, 39), step_txt, font=FONT_BADGE, fill=(52, 211, 153, 255))
    _STATIC_OV_CACHE[key] = ov
    return ov


def render_animated_overlay_rgba(ch_idx: int, total_ch: int, lang: str, t_ch: float, dur_ch: float, global_u: float) -> bytes:
    """Render per-frame animated RGBA motion-graphics overlay using cached static vignette/badges."""
    ch = CHAPTERS[ch_idx]
    tag, title, subtitle = ch[lang]
    combined = f"{tag} {title} {subtitle}".lower()
    assert "station" not in combined
    assert "9,20" not in combined and "3,40" not in combined

    ent = ease_out_cubic(t_ch / 0.75)
    ext = ease_out_cubic((dur_ch - t_ch) / 0.50)
    vis = min(ent, ext)
    slide_y = int((1.0 - vis) * 34)
    alpha_sc = vis

    ov = _get_static_overlay(ch_idx, total_ch).copy()
    draw = ImageDraw.Draw(ov)

    # Staggered animated floating tech-spec pills (top-left below brand badge!)
    pills = ch.get("pills", [])
    py = 90
    for pi, ptxt in enumerate(pills):
        p_in = ease_out_cubic((t_ch - (0.55 + pi * 0.28)) / 0.55)
        p_out = ease_out_cubic((dur_ch - t_ch) / 0.45)
        pv = min(p_in, p_out)
        if pv <= 0.02:
            continue
        px_off = int((1.0 - pv) * -32)
        pw = draw.textlength(ptxt, font=FONT_PILL)
        pa = int(225 * pv)
        draw.rounded_rectangle(
            (40 + px_off, py, int(40 + px_off + pw + 42), py + 36),
            radius=18,
            fill=(7, 19, 30, int(198 * pv)),
            outline=(52, 211, 153, int(180 * pv)),
            width=1,
        )
        draw.ellipse((54 + px_off, py + 13, 64 + px_off, py + 23), fill=(52, 211, 153, pa))
        draw.text((72 + px_off, py + 8), ptxt, font=FONT_PILL, fill=(236, 253, 245, pa))
        py += 44

    # Animated emerald accent bar wipe right above the lower-third title
    if alpha_sc > 0.02:
        a_main = int(255 * alpha_sc)
        a_sh = int(205 * alpha_sc)
        wipe_w = int(124 * ease_out_cubic((t_ch - 0.12) / 0.65) * ext)
        cx = WIDTH // 2
        if wipe_w > 4:
            draw.rounded_rectangle((cx - wipe_w, HEIGHT - 196 + slide_y, cx + wipe_w, HEIGHT - 191 + slide_y), radius=2, fill=(52, 211, 153, a_main))

        head = f"{tag}   —   {title}"
        hw = draw.textlength(head, font=FONT_TAG)
        draw.text((cx - hw / 2 + 1, HEIGHT - 178 + slide_y + 2), head, font=FONT_TAG, fill=(0, 0, 0, a_sh))
        draw.text((cx - hw / 2, HEIGHT - 178 + slide_y), head, font=FONT_TAG, fill=(52, 211, 153, a_main))

        max_w = WIDTH - 260
        words, lines, cur = subtitle.split(" "), [], ""
        for w in words:
            cand = f"{cur} {w}".strip()
            if draw.textlength(cand, font=FONT_SUB) > max_w and cur:
                lines.append(cur)
                cur = w
            else:
                cur = cand
        if cur:
            lines.append(cur)
        for i, ln in enumerate(lines[:2]):
            lw = draw.textlength(ln, font=FONT_SUB)
            y_ln = HEIGHT - 134 + slide_y + i * 39
            draw.text((cx - lw / 2 + 1, y_ln + 2), ln, font=FONT_SUB, fill=(0, 0, 0, a_sh))
            draw.text((cx - lw / 2, y_ln), ln, font=FONT_SUB, fill=(255, 255, 255, a_main))

    # Smooth continuous global timeline progress bar
    draw.rectangle((0, HEIGHT - 7, WIDTH, HEIGHT), fill=(255, 255, 255, 48))
    draw.rectangle((0, HEIGHT - 7, max(4, int(WIDTH * max(0.0, min(1.0, global_u)))), HEIGHT), fill=(16, 185, 129, 255))
    return ov.tobytes()


def get_audio_duration(path: Path) -> float:
    return float(
        subprocess.check_output([
            "ffprobe", "-v", "error", "-show_entries", "format=duration",
            "-of", "default=noprint_wrappers=1:nokey=1", str(path),
        ]).decode().strip()
    )


def decode_mp3_to_float_stereo(path: Path) -> np.ndarray:
    raw = subprocess.check_output([
        "ffmpeg", "-v", "error", "-i", str(path),
        "-f", "f32le", "-acodec", "pcm_f32le", "-ar", str(SR), "-ac", "2", "-",
    ])
    return np.frombuffer(raw, dtype=np.float32).reshape(-1, 2)


def synth_ambient_music(total_sec: float) -> np.ndarray:
    n = int(round(total_sec * SR))
    t = np.arange(n, dtype=np.float32) / SR
    out = np.zeros((n, 2), dtype=np.float32)
    chords = [
        [146.83, 220.00, 277.18, 329.63, 369.99],
        [123.47, 185.00, 220.00, 293.66, 369.99],
        [196.00, 246.94, 293.66, 369.99, 440.00],
        [110.00, 164.81, 196.00, 246.94, 293.66],
    ]
    bar_sec = 8.0
    for b in range(int(math.ceil(total_sec / bar_sec))):
        freqs = chords[b % len(chords)]
        i0 = int(b * bar_sec * SR)
        i1 = min(n, int((b + 1) * bar_sec * SR))
        if i1 <= i0:
            break
        tb = t[i0:i1] - b * bar_sec
        env = (np.sin(np.clip(tb / bar_sec, 0.0, 1.0) * math.pi) ** 0.72).astype(np.float32)
        pad_l = np.zeros_like(tb)
        pad_r = np.zeros_like(tb)
        for fi, f in enumerate(freqs):
            det = 0.0028 * (fi - 2)
            w = 0.22 / (1.0 + fi * 0.25)
            pad_l += (np.sin(2.0 * math.pi * f * (1.0 - det) * tb + fi * 0.7) + 0.14 * np.sin(4.0 * math.pi * f * tb)) * w
            pad_r += (np.sin(2.0 * math.pi * f * (1.0 + det) * tb + fi * 1.3) + 0.14 * np.sin(4.0 * math.pi * f * tb + 0.4)) * w
        for p_idx in range(8):
            pi0 = int((b * bar_sec + p_idx) * SR)
            pi1 = min(n, pi0 + int(0.95 * SR))
            if pi1 <= pi0:
                continue
            tp = np.arange(pi1 - pi0, dtype=np.float32) / SR
            pf = freqs[(p_idx + b) % len(freqs)] * 2.0
            note = np.sin(2.0 * math.pi * pf * tp) * np.exp(-tp * 3.8) * np.minimum(1.0, tp * 45.0) * 0.046
            pan = 0.35 + 0.30 * math.sin(p_idx * 1.1)
            out[pi0:pi1, 0] += note * (1.0 - pan)
            out[pi0:pi1, 1] += note * pan
        out[i0:i1, 0] += pad_l * env * 0.26
        out[i0:i1, 1] += pad_r * env * 0.26
    fi = min(n, int(1.6 * SR))
    fo = min(n, int(3.2 * SR))
    out[:fi] *= np.linspace(0.0, 1.0, fi, dtype=np.float32)[:, None]
    out[-fo:] *= np.linspace(1.0, 0.0, fo, dtype=np.float32)[:, None]
    return out


def add_foley_cue(buf: np.ndarray, t_sec: float, kind: str):
    i0 = int(round(t_sec * SR))
    n_tot = buf.shape[0]
    if i0 < 0 or i0 >= n_tot:
        return
    if kind == "chapter_chime":
        m = min(n_tot - i0, int(0.85 * SR))
        t = np.arange(m, dtype=np.float32) / SR
        env = np.exp(-t * 4.5) * np.minimum(1.0, t * 80.0)
        sig = (np.sin(2 * math.pi * 587.33 * t) * 0.6 + np.sin(2 * math.pi * 880.0 * t) * 0.35) * env * 0.042
        buf[i0:i0 + m, 0] += sig * 0.9
        buf[i0:i0 + m, 1] += sig * 1.0
    elif kind == "nfc_ok":
        for off, freq in [(0.0, 783.99), (0.11, 1046.50)]:
            j0 = i0 + int(off * SR)
            m = min(n_tot - j0, int(0.32 * SR))
            if m <= 0:
                continue
            t = np.arange(m, dtype=np.float32) / SR
            sig = np.sin(2 * math.pi * freq * t) * np.exp(-t * 9.0) * np.minimum(1.0, t * 140.0) * 0.050
            buf[j0:j0 + m] += sig[:, None]
    elif kind == "clamp_lock":
        m = min(n_tot - i0, int(0.14 * SR))
        t = np.arange(m, dtype=np.float32) / SR
        noise = np.random.default_rng(7).standard_normal(m).astype(np.float32)
        sig = (np.sin(2 * math.pi * 165.0 * t) * 0.6 + noise * 0.25) * np.exp(-t * 36.0) * 0.052
        buf[i0:i0 + m] += sig[:, None]
    elif kind == "ad_swipe":
        m = min(n_tot - i0, int(0.26 * SR))
        t = np.arange(m, dtype=np.float32) / SR
        f = 420.0 + 380.0 * (t / 0.26)
        sig = np.sin(2 * math.pi * np.cumsum(f) / SR) * np.sin(np.clip(t / 0.26, 0.0, 1.0) * math.pi) * 0.024
        buf[i0:i0 + m, 0] += sig * np.linspace(1.0, 0.2, m, dtype=np.float32)
        buf[i0:i0 + m, 1] += sig * np.linspace(0.2, 1.0, m, dtype=np.float32)


def build_master_audio_wav(ch_timings: list, lang: str, out_wav: Path):
    total_sec = sum(d for _, d in ch_timings) - XFADE_SEC * max(0, len(ch_timings) - 1)
    total_n = int(round(total_sec * SR))
    vo_bus = np.zeros((total_n, 2), dtype=np.float32)
    foley_bus = np.zeros((total_n, 2), dtype=np.float32)

    cursor = 0.0
    for idx, (ch, dur) in enumerate(ch_timings):
        vo = decode_mp3_to_float_stereo(AUDIO_DIR / f"{lang}_{ch['slug']}.mp3")
        i0 = int(round((cursor + LEAD_IN) * SR))
        m = min(vo.shape[0], total_n - i0)
        if m > 0:
            vo_bus[i0:i0 + m] += vo[:m]
        if idx > 0:
            add_foley_cue(foley_bus, cursor + 0.06, "chapter_chime")
        if ch["slug"] == "03_kiosk":
            add_foley_cue(foley_bus, cursor + dur * 0.42, "nfc_ok")
        elif ch["slug"] in ("04_bike", "05_scooter"):
            add_foley_cue(foley_bus, cursor + dur * 0.36, "clamp_lock")
            add_foley_cue(foley_bus, cursor + dur * 0.56, "nfc_ok")
        elif ch["slug"] == "06_laptop":
            add_foley_cue(foley_bus, cursor + dur * 0.34, "clamp_lock")
        elif ch["slug"] == "07_phone":
            add_foley_cue(foley_bus, cursor + dur * 0.45, "nfc_ok")
            add_foley_cue(foley_bus, cursor + dur * 0.54, "clamp_lock")
        elif ch["slug"] == "08_ecomedia":
            for s in range(1, 4):
                add_foley_cue(foley_bus, cursor + dur * s / 4.0, "ad_swipe")
        cursor += dur - (XFADE_SEC if idx < len(ch_timings) - 1 else 0.0)

    music = synth_ambient_music(total_sec)
    blk = int(0.02 * SR)
    n_blk = int(math.ceil(total_n / blk))
    env_blk = np.zeros(n_blk, dtype=np.float32)
    for b in range(n_blk):
        seg = vo_bus[b * blk:(b + 1) * blk]
        env_blk[b] = 1.0 if (seg.size and float(np.sqrt(np.mean(seg * seg))) > 0.012) else 0.0
    duck_blk = np.zeros(n_blk, dtype=np.float32)
    cur = 0.0
    for b in range(n_blk):
        tgt = env_blk[b]
        cur = cur + (tgt - cur) * (0.22 if tgt > cur else 0.032)
        duck_blk[b] = cur
    duck = np.repeat(duck_blk, blk)[:total_n]
    mix = np.clip(vo_bus + music * (0.30 * (1.0 - duck) + 0.095 * duck)[:, None] + foley_bus * 0.90, -0.99, 0.99)

    raw_wav = out_wav.with_suffix(".raw.wav")
    with wave.open(str(raw_wav), "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes((mix * 32767.0).astype(np.int16).tobytes())

    subprocess.check_call([
        "ffmpeg", "-y", "-v", "error", "-i", str(raw_wav),
        "-af", "loudnorm=I=-14:TP=-1.5:LRA=11",
        "-ar", str(SR), "-ac", "2", "-c:a", "pcm_s16le", str(out_wav),
    ])
    raw_wav.unlink(missing_ok=True)
    print(f"[AUDIO] Mastered {out_wav.name} ({total_sec:.2f}s, xfade-synced + ducked music + foley + -14 LUFS)", flush=True)


def trigger_chapter_state(page, ch_idx: int):
    ch = CHAPTERS[ch_idx]
    page.evaluate("""async ({ idx, slug, scenario }) => {
      const api = window.__ECO_CAPTURE_API__;
      if (!api) return;
      api.setShowDimensions(false);
      api.setCinematicShot(idx);
      api.setViewMode(slug === '02_solar' ? 'xray' : 'normal');
      if (slug === '01_overview' || slug === '09_business') api.replayAll();
      else if (slug === '04_bike') api.triggerBikeArrive();
      else if (slug === '05_scooter') api.triggerScooterArrive();
      else if (slug === '06_laptop') api.triggerLaptopArrive();
      else if (slug === '07_phone') api.triggerPowerBank();
      else if (slug === '08_ecomedia') api.setAdIndex(0);
      // Set scenario AFTER trigger* so triggerPowerBank's internal setActiveScenario('all') never leaks photobombers!
      api.setActiveScenario(scenario);
      await window.__ECO_VCLOCK__.flushReal(180);
      window.__ECO_VCLOCK__.stepMs(33.3333333);
      await window.__ECO_VCLOCK__.flushReal(80);
      window.__ECO_VCLOCK__.stepMs(33.3333333);
    }""", {"idx": ch_idx, "slug": ch["slug"], "scenario": ch["scenario"]})


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--lang", choices=["fr", "ar"], default="fr")
    ap.add_argument("--crf", type=int, default=17)
    ap.add_argument("--preview", action="store_true", help="Capture 9 fixed preview PNGs WITH animated overlays for fast QA")
    args = ap.parse_args()

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    ch_timings = []
    for ch in CHAPTERS:
        ad = get_audio_duration(AUDIO_DIR / f"{args.lang}_{ch['slug']}.mp3")
        ch_timings.append((ch, LEAD_IN + ad + TAIL_PAD))

    total_timeline_sec = sum(d for _, d in ch_timings) - XFADE_SEC * (len(ch_timings) - 1)
    total_frames = sum(int(round(d * FPS)) for _, d in ch_timings)
    print(f"[INIT] Animated Cinema v2 ({args.lang.upper()}) | 9 solo-hero chapters | {total_timeline_sec:.2f}s final | {total_frames} frames @ 30fps", flush=True)

    with tempfile.TemporaryDirectory() as td:
        td_path = Path(td)
        frame_sink = {"proc": None}
        sink_lock = threading.Lock()

        class PipeHandler(BaseHTTPRequestHandler):
            def do_OPTIONS(self):
                self.send_response(204)
                self.send_header("Access-Control-Allow-Origin", "*")
                self.send_header("Access-Control-Allow-Methods", "POST, OPTIONS")
                self.send_header("Access-Control-Allow-Headers", "*")
                self.end_headers()

            def do_POST(self):
                ln = int(self.headers.get("Content-Length", "0"))
                data = self.rfile.read(ln)
                with sink_lock:
                    proc = frame_sink["proc"]
                    if proc and proc.stdin:
                        proc.stdin.write(data)
                self.send_response(200)
                self.send_header("Access-Control-Allow-Origin", "*")
                self.end_headers()

            def log_message(self, *a):
                pass

        srv = ThreadingHTTPServer(("127.0.0.1", 0), PipeHandler)
        pipe_port = srv.server_address[1]
        threading.Thread(target=srv.serve_forever, daemon=True).start()

        t_start = time.time()
        with sync_playwright() as p:
            browser = p.chromium.launch(
                executable_path=CHROME_PATH,
                headless=True,
                args=[
                    "--use-gl=angle", "--use-angle=d3d11", "--enable-webgl",
                    "--ignore-gpu-blocklist", "--disable-gpu-sandbox",
                    "--disable-background-timer-throttling", "--disable-renderer-backgrounding",
                    f"--window-size={WIDTH},{HEIGHT}", "--mute-audio",
                ],
            )
            page = browser.new_page(viewport={"width": WIDTH, "height": HEIGHT}, device_scale_factor=1)
            page.add_init_script(VIRTUAL_CLOCK_INIT_JS)
            page.goto(BASE_URL, wait_until="domcontentloaded")
            page.wait_for_selector("canvas", timeout=30000)
            page.wait_for_function("() => Boolean(window.__ECO_CAPTURE_API__)", timeout=30000)
            page.wait_for_timeout(6500)
            page.add_style_tag(content="""
              header, aside, nav, button, [role="dialog"], .fixed, .z-20, .z-30, .z-40, .z-50 {
                opacity: 0 !important; pointer-events: none !important; visibility: hidden !important;
              }
              canvas { display: block !important; }
            """)
            page.evaluate("""() => {
              const api = window.__ECO_CAPTURE_API__;
              api.setLang('fr');
              api.setQuality('high');
              api.setShowDimensions(false);
              api.setActiveScenario('all');
              api.replayAll();
              window.__ECO_VCLOCK__.enable();
              for (let i = 0; i < 12; i++) window.__ECO_VCLOCK__.stepMs(33.3333);
            }""")

            if args.preview:
                prev_dir = PROJECT_ROOT / "scratch_v2_previews"
                prev_dir.mkdir(parents=True, exist_ok=True)
                hero_ms = {
                    "01_overview": 12000,
                    "02_solar": 1000,
                    "03_kiosk": 1000,
                    "04_bike": 17000,
                    "05_scooter": 10400,  # Exact moment right after handlebar release -> verify zero zombie arms!
                    "06_laptop": 24500,   # Seated working with real Studio dashboard laptop screen!
                    "07_phone": 20500,    # Both USB & Power Bank users seated calmly on the new oak lounge bench!
                    "08_ecomedia": 2000,
                    "09_business": 20000,
                }
                for idx, (ch, dur) in enumerate(ch_timings):
                    trigger_chapter_state(page, idx)
                    pos, tgt, fov = eval_cam_track(ch["cam"], 0.55)
                    page.evaluate("""async ({ pos, tgt, fov, jumpMs }) => {
                      window.__ECO_CAPTURE_API__.setCamera(pos, tgt, fov);
                      window.__ECO_VCLOCK__.advanceClockOnly(jumpMs);
                      for (let i = 0; i < 6; i++) window.__ECO_VCLOCK__.stepMs(33.3333333);
                      await window.__ECO_VCLOCK__.flushReal(60);
                      window.__ECO_VCLOCK__.stepMs(33.3333333);
                    }""", {"pos": pos, "tgt": tgt, "fov": fov, "jumpMs": hero_ms[ch["slug"]]})
                    raw_png = prev_dir / f"v2_raw_{idx+1:02d}_{ch['slug']}.png"
                    page.screenshot(path=str(raw_png))
                    base_im = Image.open(raw_png).convert("RGBA")
                    ov_bytes = render_animated_overlay_rgba(idx, len(ch_timings), args.lang, 3.2, dur, (idx + 0.5) / len(ch_timings))
                    ov_im = Image.frombytes("RGBA", (WIDTH, HEIGHT), ov_bytes)
                    comp_png = prev_dir / f"v2_ch{idx+1:02d}_{ch['slug']}.png"
                    Image.alpha_composite(base_im, ov_im).convert("RGB").save(comp_png)
                    raw_png.unlink(missing_ok=True)
                    print(f"[PREVIEW] {comp_png.name}", flush=True)
                browser.close()
                srv.shutdown()
                return

            # Full capture: clean 3D chapter MP4s + animated per-frame RGBA overlay MOV/MP4 -> xfade composite!
            ch_comp_mp4s = []
            global_cursor = 0.0
            for idx, (ch, dur) in enumerate(ch_timings):
                n_frames = int(round(dur * FPS))
                raw_ch = td_path / f"raw_ch{idx:02d}.mp4"
                comp_ch = td_path / f"comp_ch{idx:02d}.mp4"
                ch_comp_mp4s.append(comp_ch)

                ff_proc = subprocess.Popen([
                    "ffmpeg", "-y", "-v", "error",
                    "-f", "image2pipe", "-vcodec", "mjpeg", "-framerate", str(FPS), "-i", "-",
                    "-c:v", "libx264", "-preset", "ultrafast", "-crf", "12", "-pix_fmt", "yuv420p",
                    str(raw_ch),
                ], stdin=subprocess.PIPE)
                with sink_lock:
                    frame_sink["proc"] = ff_proc

                trigger_chapter_state(page, idx)
                last_ad = 0
                t_ch0 = time.time()
                batch_sz = 15
                for f0 in range(0, n_frames, batch_sz):
                    f1 = min(n_frames, f0 + batch_sz)
                    cmds = []
                    for f in range(f0, f1):
                        u = f / max(1, n_frames - 1)
                        pos, tgt, fov = eval_cam_track(ch["cam"], u)
                        ad_idx = -1
                        if ch["slug"] == "08_ecomedia":
                            a = min(3, int(u * 4.0))
                            if a != last_ad:
                                last_ad = a
                                ad_idx = a
                        cmds.append({"pos": pos, "tgt": tgt, "fov": fov, "adIdx": ad_idx})
                    page.evaluate("""async ({ cmds, port }) => {
                      const api = window.__ECO_CAPTURE_API__;
                      const c = document.querySelector('canvas');
                      for (const cmd of cmds) {
                        if (cmd.adIdx >= 0) {
                          api.setAdIndex(cmd.adIdx);
                          await window.__ECO_VCLOCK__.flushReal(60);
                        }
                        api.setCamera(cmd.pos, cmd.tgt, cmd.fov);
                        window.__ECO_VCLOCK__.stepMs(33.3333333);
                        const blob = await new Promise(res => c.toBlob(res, 'image/jpeg', 0.95));
                        await fetch(`http://127.0.0.1:${port}/f`, { method: 'POST', body: blob });
                      }
                    }""", {"cmds": cmds, "port": pipe_port})
                    if f1 % 150 == 0 or f1 == n_frames:
                        print(f"  [ch{idx+1}] {f1}/{n_frames} ({100*f1/n_frames:.0f}%) | {f1/max(0.01, time.time()-t_ch0):.2f} fps", flush=True)

                with sink_lock:
                    ff_proc.stdin.close()
                    frame_sink["proc"] = None
                ff_proc.wait()
                assert ff_proc.returncode == 0

                # Composite per-frame ANIMATED motion graphics overlay directly onto this chapter!
                ov_pipe = subprocess.Popen([
                    "ffmpeg", "-y", "-v", "error",
                    "-i", str(raw_ch),
                    "-f", "rawvideo", "-pix_fmt", "rgba", "-s", f"{WIDTH}x{HEIGHT}", "-r", str(FPS), "-i", "-",
                    "-filter_complex", "[0:v][1:v]overlay=0:0:format=auto[v]",
                    "-map", "[v]", "-c:v", "libx264", "-preset", "veryfast", "-crf", "13", "-pix_fmt", "yuv420p",
                    str(comp_ch),
                ], stdin=subprocess.PIPE)
                for f in range(n_frames):
                    t_ch = f / FPS
                    g_u = (global_cursor + t_ch) / total_timeline_sec
                    ov_pipe.stdin.write(render_animated_overlay_rgba(idx, len(ch_timings), args.lang, t_ch, dur, g_u))
                ov_pipe.stdin.close()
                ov_pipe.wait()
                assert ov_pipe.returncode == 0
                raw_ch.unlink(missing_ok=True)
                global_cursor += dur - (XFADE_SEC if idx < len(ch_timings) - 1 else 0.0)
                print(f"[CH {idx+1}/9] {ch['slug']}: {n_frames} frames + animated overlays DONE in {time.time()-t_ch0:.1f}s", flush=True)

            browser.close()
        srv.shutdown()

        # Studio audio mix synced to xfade offsets!
        wav_path = td_path / "master_audio_v2.wav"
        build_master_audio_wav(ch_timings, args.lang, wav_path)

        # Master xfade chain across all 9 animated chapters -> Windows-safe H.264 High@L4.1 BT.709!
        ff_inputs = []
        for cp in ch_comp_mp4s:
            ff_inputs.extend(["-i", str(cp)])
        ff_inputs.extend(["-i", str(wav_path)])

        fc_parts = []
        prev_lbl = "[0:v]"
        offset = ch_timings[0][1] - XFADE_SEC
        for i in range(1, len(ch_comp_mp4s)):
            out_lbl = f"[xf{i}]"
            fc_parts.append(
                f"{prev_lbl}[{i}:v]xfade=transition=fade:duration={XFADE_SEC:.2f}:offset={offset:.3f}{out_lbl}"
            )
            prev_lbl = out_lbl
            offset += ch_timings[i][1] - XFADE_SEC

        fc_parts.append(
            f"{prev_lbl}fade=t=in:st=0:d=0.60,"
            f"fade=t=out:st={total_timeline_sec-0.85:.3f}:d=0.85,"
            "setparams=color_primaries=bt709:color_trc=bt709:colorspace=bt709:range=tv,"
            "format=yuv420p[vout]"
        )
        fc_parts.append(f"[{len(ch_comp_mp4s)}:a]aresample=async=1:first_pts=0[aout]")
        fc = ";".join(fc_parts)

        out_mp4 = OUT_DIR / f"ECOCHARGE_Animated_Cinema_v3_{args.lang.upper()}_1080p.mp4"
        tmp_mp4 = out_mp4.with_suffix(".tmp.mp4")
        print(f"[MASTER] Encoding xfade H.264 High@L4.1 BT.709 CRF {args.crf} -> {out_mp4.name} ...", flush=True)
        subprocess.check_call([
            "ffmpeg", "-y", "-v", "error",
            *ff_inputs,
            "-filter_complex", fc,
            "-map", "[vout]", "-map", "[aout]",
            "-c:v", "libx264", "-profile:v", "high", "-level:v", "4.1",
            "-pix_fmt", "yuv420p", "-r", str(FPS), "-g", "60", "-keyint_min", "30", "-sc_threshold", "0", "-bf", "2",
            "-preset", "medium", "-crf", str(args.crf),
            "-x264-params", "colorprim=bt709:transfer=bt709:colormatrix=bt709:fullrange=off:nal-hrd=none:aud=1",
            "-color_range", "tv", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709",
            "-brand", "isom", "-max_muxing_queue_size", "1024", "-fps_mode", "cfr",
            "-c:a", "aac", "-b:a", "192k", "-ar", str(SR), "-ac", "2",
            "-movflags", "+faststart", "-shortest",
            str(tmp_mp4),
        ])
        os.replace(tmp_mp4, out_mp4)

        err = subprocess.check_output(
            ["ffmpeg", "-v", "error", "-i", str(out_mp4), "-f", "null", "-"],
            stderr=subprocess.STDOUT,
        ).decode().strip()
        assert err == "", f"FFmpeg decode errors: {err}"
        mb = out_mp4.stat().st_size / (1024 * 1024)
        print(f"[DONE] {out_mp4} ({mb:.2f} MB) | 0 decode errors | total={time.time()-t_start:.1f}s", flush=True)


if __name__ == "__main__":
    main()
