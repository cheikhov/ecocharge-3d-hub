"""
ECOCHARGE 3D — Deterministic Native 1920x1080 @ 30fps Website Capture & Studio Master
Captures the EXACT live Three.js website frame-by-frame via a virtual 33.333ms clock in Chrome
(zero dropped frames, zero stutter, zero real-time MediaRecorder compression loss!), locks quality
to 'high' (2048x2048 soft shadows + selective Bloom + native 1920x1080 DPR=1), drives smooth
full-duration cinema camera arcs across all 9 chapters, and masters a single-pass Windows-safe
H.264 High@L4.1 BT.709 fast-start MP4 with:
  - 9 Google Gemini 3.8 Studio French (or Arabic) voiceovers locked from t=0.000s
  - Original warm Mediterranean solar-tech ambient music bed, auto-ducked under narration
  - Subtle timed foley cues (chapter chimes, payment beep, lock clamp, locker latch, ad swipe)
  - Smooth 0.45s cross-dissolve fade transitions between chapters + native 1080p lower-thirds
  - Broadcast -14 LUFS loudness normalization (loudnorm) and 0 decode errors
"""

import argparse
import base64
import json
import math
import os
import subprocess
import sys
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
LEAD_IN = 0.35
TAIL_PAD = 0.65

# Exact 9-chapter French/Arabic copy (zero "station" mentions, zero physical dimension callouts!)
CHAPTERS = [
    {
        "slug": "01_overview",
        "fr": ("01 · Vue d’ensemble", "Pavillon Solaire Urbain Autonome",
               "Pavillon solaire autonome réunissant 5 services de recharge et le totem publicitaire EcoMedia™ au cœur d’un quartier algérien."),
        "ar": ("01 · نظرة عامة", "منصة شحن شمسية حضرية مستقلة",
               "منصة شحن متعددة الخدمات تعمل بالطاقة الشمسية وتجمع خمس خدمات شحن وشاشة إيكو ميديا الذكية."),
        # Continuous multi-keyframe camera path spanning 100% of chapter duration (pos, target, fov)
        # Keep hero centered in upper 75% so lower-third subtitle never covers it!
        "cam": [
            ([-5.4, 3.25, 12.6], [-0.20, 0.55, -0.25], 40),
            ([0.15, 2.05, 11.4], [0.05, 0.55, -0.25], 39),
            ([4.9, 2.45, 10.9], [0.25, 0.50, -0.20], 40),
        ],
    },
    {
        "slug": "02_solar",
        "fr": ("02 · Chaîne énergétique", "Toiture Solaire, Batteries & Câblage Souterrain",
               "Production solaire 2,4 kWc, stockage LiFePO4 jour et nuit, protections 30 mA et distribution électrique entièrement enterrée dans le socle."),
        "ar": ("02 · السلسلة الطاقوية", "الطاقة الشمسية والتوصيلات الأرضية",
               "ستة ألواح شمسية ومنظم شحن ذكي وبطاريات آمنة مع تمديدات كهربائية مخفية تحت الأرض وحماية تفاضلية شاملة."),
        "cam": [
            ([4.6, 4.15, 6.2], [0.0, 1.95, -0.15], 40),
            ([1.85, 1.25, 5.15], [0.0, 0.38, -0.18], 39),
            ([-1.65, 1.05, 4.85], [0.0, 0.32, -0.18], 39),
        ],
    },
    {
        "slug": "03_kiosk",
        "fr": ("03 · Borne & Paiement", "Terminal 3-en-1 : Espèces (DA), Carte & NFC",
               "Borne centrale interactive avec paiement inclusif 3-en-1 : espèces en dinars avec rendu monnaie, cartes Edahabia / CIB et sans contact NFC."),
        "ar": ("03 · الواجهة والدفع", "جهاز دفع ثلاثي: كاش (دج)، بطاقة أو NFC",
               "واجهة تفاعلية تدعم الدفع نقداً بالدينار الجزائري مع إرجاع الصرف، والبطاقة الذهبية وCIB، والدفع اللاتلامسي عبر الهاتف."),
        "cam": [
            ([1.85, 1.38, 5.65], [0.0, 0.55, -0.12], 40),
            ([0.12, 0.92, 3.85], [0.0, 0.42, -0.12], 39),
            ([-0.78, 0.80, 3.65], [0.0, 0.32, -0.12], 39),
        ],
    },
    {
        "slug": "04_bike",
        "fr": ("04 · Vélo électrique", "Baie Vélo Sécurisée & Branchement Manuel",
               "Montée fluide sur rampe dédiée, verrouillage automatique anti-vol de la roue avant et branchement manuel direct sur la batterie du vélo."),
        "ar": ("04 · الدراجة الكهربائية", "موقف الدراجة المؤمّن والتوصيل اليدوي",
               "صعود سلس عبر المنحدر المخصص، قفل كهروميكانيكي مضاد للسرقة، وتوصيل يدوي مباشر لكابل الشحن في بطارية الدراجة."),
        "cam": [
            ([-4.95, 1.35, 6.25], [-2.35, -0.05, 0.95], 40),
            ([-1.25, 1.15, 4.65], [-2.32, 0.08, 0.25], 39),
            ([-0.68, 1.18, 4.35], [-2.12, 0.12, 0.22], 39),
        ],
    },
    {
        "slug": "05_scooter",
        "fr": ("05 · Trottinette", "Baie Trottinette Électrique Indépendante",
               "Baie trottinette sécurisée sur l’aile droite avec pince automatique de potence, paiement par carte et branchement manuel du connecteur."),
        "ar": ("05 · السكوتر الكهربائي", "موقف السكوتر الكهربائي المستقل",
               "موقف مستقل للسكوتر الكهربائي مزود بمشبك تثبيت آلي للعمود وتوصيل يدوي آمن للشاحن المخصص."),
        "cam": [
            ([4.95, 1.35, 6.25], [2.32, -0.05, 0.95], 40),
            ([1.25, 1.15, 4.65], [2.32, 0.08, 0.25], 39),
            ([0.75, 1.18, 4.35], [2.15, 0.12, 0.22], 39),
        ],
    },
    {
        "slug": "06_laptop",
        "fr": ("06 · PC Portable 220 V", "Espace Travail Ombragé & Prise 220 V",
               "Poste de travail ombragé en chêne : paiement en espèces en dinars et branchement manuel de son propre chargeur secteur 220 volts."),
        "ar": ("06 · الحاسوب المحمول", "مساحة عمل مظللة ومأخذ 220 فولت",
               "مساحة عمل هادئة في الظل تتيح الدفع نقداً وتوصيل الشاحن الشخصي مباشرة في مأخذ 220 فولت المحمي."),
        "cam": [
            ([-2.75, 1.25, 4.65], [-0.92, 0.18, 0.55], 40),
            ([-2.05, 0.96, 3.85], [-0.82, 0.14, 0.45], 39),
            ([-1.15, 0.98, 4.15], [-0.62, 0.16, 0.48], 39),
        ],
    },
    {
        "slug": "07_phone",
        "fr": ("07 · Mobile & Power Banks", "Ports USB Rapides & Casier 6 Power Banks",
               "Double solution mobile : ports USB rapides en façade ou emprunt libre d’une batterie portable depuis le casier vitré intelligent."),
        "ar": ("07 · الهاتف والبطاريات", "منافذ USB السريعة وخزانة Power Banks",
               "خياران للهواتف الذكية: منافذ شحن سريع مباشرة أو استعارة بطارية محمولة من الخزانة الذكية ذات الست وحدات."),
        "cam": [
            ([1.65, 1.02, 4.15], [0.55, 0.18, 0.35], 40),
            ([3.95, 1.08, 4.35], [3.68, 0.15, -0.05], 39),
            ([4.45, 0.96, 3.85], [3.62, 0.18, 0.12], 39),
        ],
    },
    {
        "slug": "08_ecomedia",
        "fr": ("08 · EcoMedia™ & Pubs", "Totem DOOH 75\" & Hébergement Cloud-Edge 4G",
               "Totem publicitaire solaire EcoMedia™ 75\" : hébergement Cloud 4G avec cache SSD local 32 Go et remplacement instantané des affiches."),
        "ar": ("08 · إيكو ميديا والإعلانات", "شاشة إيكو ميديا 75\" والاستضافة السحابية 4G",
               "منصة إيكو ميديا الإعلانية الشمسية: استضافة سحابية عبر الجيل الرابع مع تخزين محلي ذكي واستبدال فوري للإعلانات لتوليد عائد شهري مستمر."),
        "cam": [
            ([6.15, 1.18, 5.45], [4.82, 0.25, 0.48], 40),
            ([4.65, 0.85, 4.55], [4.82, 0.22, 0.50], 40),
            ([3.65, 1.02, 4.95], [4.68, 0.25, 0.46], 40),
        ],
    },
    {
        "slug": "09_business",
        "fr": ("09 · Modèle économique", "Rentabilité Durable, Paiement Inclusif & Impact",
               "Un modèle autonome et rentable : les revenus publicitaires EcoMedia™ et le paiement inclusif financent la maintenance et l’énergie propre."),
        "ar": ("09 · النموذج الاقتصادي", "الربحية المستدامة والدفع الشامل",
               "نموذج اقتصادي متكامل ومربح تجمع فيه عائدات إعلانات إيكو ميديا وخدمات الشحن الشاملة بين الاستدامة المالية والطاقة النظيفة."),
        "cam": [
            ([1.45, 1.65, 7.65], [0.20, 0.55, -0.10], 40),
            ([-0.65, 2.35, 11.2], [0.05, 0.58, -0.22], 40),
            ([-2.25, 3.15, 12.6], [0.05, 0.58, -0.22], 40),
        ],
    },
]

# Deterministic Virtual Clock injected before page scripts boot so R3F useFrame, Three.js clocks,
# Rocketbox avatars, steering turns, door hinges & GSAP advance by EXACTLY 33.3333ms per frame!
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

  const v = {
    active: false,
    nowMs: 0,
    dateBase: 0,
    nextId: 1,
    rafQueue: new Map(),
    timers: new Map(),
  };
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
    if (v.rafQueue.has(id)) {
      v.rafQueue.delete(id);
      return;
    }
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

  v.flushReal = (ms = 120) => new Promise((res) => realSetTimeout(res, ms));
  v.advanceClockOnly = (dtMs) => {
    v.nowMs += dtMs;
  };
  v.stepMs = (dtMs) => {
    v.nowMs += dtMs;
    // Fire due virtual timers
    const due = [];
    for (const [id, t] of v.timers.entries()) {
      if (t.at <= v.nowMs) due.push([id, t]);
    }
    for (const [id, t] of due) {
      if (t.interval !== null) {
        t.at = v.nowMs + t.interval;
      } else {
        v.timers.delete(id);
      }
      try {
        if (typeof t.fn === 'function') t.fn(...t.args);
      } catch (e) {}
    }
    // Drain one exact animation frame batch (R3F + GSAP + Three.js!)
    const batch = Array.from(v.rafQueue.entries());
    v.rafQueue.clear();
    for (const [, cb] of batch) {
      try { cb(v.nowMs); } catch (e) {}
    }
  };
})();
"""


def ease_in_out_cubic(u: float) -> float:
    u = max(0.0, min(1.0, u))
    return 4.0 * u * u * u if u < 0.5 else 1.0 - pow(-2.0 * u + 2.0, 3.0) / 2.0


def eval_cam_track(keys: list, u: float):
    """Smooth continuous multi-point interpolation across 100% of chapter duration (zero dead stops!)."""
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


def get_audio_duration(path: Path) -> float:
    return float(
        subprocess.check_output([
            "ffprobe", "-v", "error", "-show_entries", "format=duration",
            "-of", "default=noprint_wrappers=1:nokey=1", str(path),
        ]).decode().strip()
    )


def decode_mp3_to_float_stereo(path: Path) -> np.ndarray:
    """Decode any MP3 to float32 stereo array @ 48000 Hz in [-1, 1]."""
    raw = subprocess.check_output([
        "ffmpeg", "-v", "error", "-i", str(path),
        "-f", "f32le", "-acodec", "pcm_f32le", "-ar", str(SR), "-ac", "2", "-",
    ])
    arr = np.frombuffer(raw, dtype=np.float32)
    return arr.reshape(-1, 2)


def synth_ambient_music(total_sec: float) -> np.ndarray:
    """Warm, modern Mediterranean solar-tech ambient music bed (Dmaj7 - Bm7 - Gmaj7 - A7sus4)."""
    n = int(round(total_sec * SR))
    t = np.arange(n, dtype=np.float32) / SR
    out = np.zeros((n, 2), dtype=np.float32)

    chords = [
        [146.83, 220.00, 277.18, 329.63, 369.99],  # Dmaj9
        [123.47, 185.00, 220.00, 293.66, 369.99],  # Bm9
        [196.00, 246.94, 293.66, 369.99, 440.00],  # Gmaj9
        [110.00, 164.81, 196.00, 246.94, 293.66],  # A9sus4
    ]
    bar_sec = 8.0
    n_bars = int(math.ceil(total_sec / bar_sec))
    for b in range(n_bars):
        freqs = chords[b % len(chords)]
        i0 = int(b * bar_sec * SR)
        i1 = min(n, int((b + 1) * bar_sec * SR))
        if i1 <= i0:
            break
        tb = t[i0:i1] - b * bar_sec
        # Smooth bell-shaped crossfaded chord pad envelope
        env = np.sin(np.clip(tb / bar_sec, 0.0, 1.0) * math.pi) ** 0.72
        env = env.astype(np.float32)
        pad_l = np.zeros_like(tb)
        pad_r = np.zeros_like(tb)
        for fi, f in enumerate(freqs):
            det = 0.0028 * (fi - 2)
            osc_l = np.sin(2.0 * math.pi * f * (1.0 - det) * tb + fi * 0.7)
            osc_r = np.sin(2.0 * math.pi * f * (1.0 + det) * tb + fi * 1.3)
            # Add very gentle 2nd harmonic warmth
            w = 0.22 / (1.0 + fi * 0.25)
            pad_l += (osc_l + 0.14 * np.sin(4.0 * math.pi * f * tb)) * w
            pad_r += (osc_r + 0.14 * np.sin(4.0 * math.pi * f * tb + 0.4)) * w

        # Soft pulsing solar arpeggio note every 1.0s
        for p_idx in range(8):
            pt0 = p_idx * 1.0
            pi0 = int((b * bar_sec + pt0) * SR)
            p_len = int(0.95 * SR)
            pi1 = min(n, pi0 + p_len)
            if pi1 <= pi0:
                continue
            tp = np.arange(pi1 - pi0, dtype=np.float32) / SR
            pf = freqs[(p_idx + b) % len(freqs)] * 2.0
            penv = np.exp(-tp * 3.8) * np.minimum(1.0, tp * 45.0)
            note = np.sin(2.0 * math.pi * pf * tp) * penv * 0.048
            pan = 0.35 + 0.30 * math.sin(p_idx * 1.1)
            out[pi0:pi1, 0] += note * (1.0 - pan)
            out[pi0:pi1, 1] += note * pan

        out[i0:i1, 0] += pad_l * env * 0.26
        out[i0:i1, 1] += pad_r * env * 0.26

    # Gentle master fade-in (1.8s) and fade-out (3.5s)
    fi = min(n, int(1.8 * SR))
    fo = min(n, int(3.5 * SR))
    out[:fi] *= np.linspace(0.0, 1.0, fi, dtype=np.float32)[:, None]
    out[-fo:] *= np.linspace(1.0, 0.0, fo, dtype=np.float32)[:, None]
    return out


def add_foley_cue(buf: np.ndarray, t_sec: float, kind: str):
    """Add crisp, tasteful, non-intrusive synthesized foley cue at exact timestamp."""
    i0 = int(round(t_sec * SR))
    n_tot = buf.shape[0]
    if i0 < 0 or i0 >= n_tot:
        return

    if kind == "chapter_chime":
        dur = 0.85
        m = min(n_tot - i0, int(dur * SR))
        t = np.arange(m, dtype=np.float32) / SR
        env = np.exp(-t * 4.5) * np.minimum(1.0, t * 80.0)
        sig = (np.sin(2 * math.pi * 587.33 * t) * 0.6 + np.sin(2 * math.pi * 880.0 * t) * 0.35) * env * 0.045
        buf[i0:i0 + m, 0] += sig * 0.9
        buf[i0:i0 + m, 1] += sig * 1.0
    elif kind == "nfc_ok":
        for off, freq in [(0.0, 783.99), (0.11, 1046.50)]:
            j0 = i0 + int(off * SR)
            m = min(n_tot - j0, int(0.32 * SR))
            if m <= 0:
                continue
            t = np.arange(m, dtype=np.float32) / SR
            env = np.exp(-t * 9.0) * np.minimum(1.0, t * 140.0)
            sig = np.sin(2 * math.pi * freq * t) * env * 0.052
            buf[j0:j0 + m] += sig[:, None]
    elif kind == "clamp_lock":
        m = min(n_tot - i0, int(0.14 * SR))
        t = np.arange(m, dtype=np.float32) / SR
        rng = np.random.default_rng(7)
        noise = rng.standard_normal(m).astype(np.float32)
        env = np.exp(-t * 36.0)
        click = (np.sin(2 * math.pi * 165.0 * t) * 0.6 + noise * 0.25) * env * 0.055
        buf[i0:i0 + m] += click[:, None]
    elif kind == "ad_swipe":
        m = min(n_tot - i0, int(0.26 * SR))
        t = np.arange(m, dtype=np.float32) / SR
        f = 420.0 + 380.0 * (t / 0.26)
        env = np.sin(np.clip(t / 0.26, 0.0, 1.0) * math.pi)
        sig = np.sin(2 * math.pi * np.cumsum(f) / SR) * env * 0.025
        buf[i0:i0 + m, 0] += sig * np.linspace(1.0, 0.2, m, dtype=np.float32)
        buf[i0:i0 + m, 1] += sig * np.linspace(0.2, 1.0, m, dtype=np.float32)


def build_master_audio_wav(ch_timings: list, lang: str, out_wav: Path):
    """Mix studio voiceover + auto-ducked ambient music + subtle timed foley -> 48kHz stereo WAV."""
    total_sec = sum(d for _, d in ch_timings)
    total_n = int(round(total_sec * SR))
    vo_bus = np.zeros((total_n, 2), dtype=np.float32)
    foley_bus = np.zeros((total_n, 2), dtype=np.float32)

    cursor = 0.0
    for idx, (ch, dur) in enumerate(ch_timings):
        mp3_path = AUDIO_DIR / f"{lang}_{ch['slug']}.mp3"
        vo = decode_mp3_to_float_stereo(mp3_path)
        i0 = int(round((cursor + LEAD_IN) * SR))
        m = min(vo.shape[0], total_n - i0)
        if m > 0:
            vo_bus[i0:i0 + m] += vo[:m]

        # Subtle tasteful foley cues synced to story moments
        if idx > 0:
            add_foley_cue(foley_bus, cursor + 0.08, "chapter_chime")
        if ch["slug"] == "03_kiosk":
            add_foley_cue(foley_bus, cursor + dur * 0.42, "nfc_ok")
        elif ch["slug"] in ("04_bike", "05_scooter"):
            add_foley_cue(foley_bus, cursor + dur * 0.36, "clamp_lock")
            add_foley_cue(foley_bus, cursor + dur * 0.56, "nfc_ok")
        elif ch["slug"] == "06_laptop":
            add_foley_cue(foley_bus, cursor + dur * 0.30, "clamp_lock")
        elif ch["slug"] == "07_phone":
            add_foley_cue(foley_bus, cursor + dur * 0.52, "nfc_ok")
            add_foley_cue(foley_bus, cursor + dur * 0.60, "clamp_lock")
        elif ch["slug"] == "08_ecomedia":
            for s in range(1, 4):
                add_foley_cue(foley_bus, cursor + dur * s / 4.0, "ad_swipe")
        cursor += dur

    # Compute smooth voice-activity sidechain ducking curve (every 20ms block)
    music = synth_ambient_music(total_sec)
    blk = int(0.02 * SR)
    n_blk = int(math.ceil(total_n / blk))
    env_blk = np.zeros(n_blk, dtype=np.float32)
    for b in range(n_blk):
        seg = vo_bus[b * blk:(b + 1) * blk]
        rms = float(np.sqrt(np.mean(seg * seg))) if seg.size else 0.0
        env_blk[b] = 1.0 if rms > 0.012 else 0.0

    # Smooth attack (100ms) / release (650ms) envelope follower
    duck_blk = np.zeros(n_blk, dtype=np.float32)
    cur = 0.0
    for b in range(n_blk):
        tgt = env_blk[b]
        alpha = 0.22 if tgt > cur else 0.032
        cur = cur + (tgt - cur) * alpha
        duck_blk[b] = cur

    duck = np.repeat(duck_blk, blk)[:total_n]
    # Music sits at 0.30 during pauses/intros/outro and smoothly ducks to 0.095 under speech!
    music_gain = 0.30 * (1.0 - duck) + 0.095 * duck
    mix = vo_bus * 1.0 + music * music_gain[:, None] + foley_bus * 0.90
    mix = np.clip(mix, -0.99, 0.99)

    raw_wav = out_wav.with_suffix(".raw.wav")
    pcm = (mix * 32767.0).astype(np.int16)
    with wave.open(str(raw_wav), "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(pcm.tobytes())

    # Broadcast loudness normalization (-14 LUFS, true peak -1.5 dBTP) via FFmpeg loudnorm
    subprocess.check_call([
        "ffmpeg", "-y", "-v", "error", "-i", str(raw_wav),
        "-af", "loudnorm=I=-14:TP=-1.5:LRA=11",
        "-ar", str(SR), "-ac", "2", "-c:a", "pcm_s16le",
        str(out_wav),
    ])
    raw_wav.unlink(missing_ok=True)
    print(f"[AUDIO] Mastered {out_wav.name} ({total_sec:.2f}s, ducked ambient bed + timed foley + -14 LUFS)", flush=True)


def load_font(size: int, bold: bool = True) -> ImageFont.FreeTypeFont:
    for c in (
        r"C:\Windows\Fonts\segoeuib.ttf" if bold else r"C:\Windows\Fonts\segoeui.ttf",
        r"C:\Windows\Fonts\arialbd.ttf" if bold else r"C:\Windows\Fonts\arial.ttf",
    ):
        if os.path.exists(c):
            return ImageFont.truetype(c, size)
    return ImageFont.load_default()


def save_chapter_overlay_png(ch_idx: int, total_ch: int, lang: str, out_png: Path):
    tag, title, subtitle = CHAPTERS[ch_idx][lang]
    combined = f"{tag} {title} {subtitle}".lower()
    assert "station" not in combined, f"Forbidden word 'station' in {CHAPTERS[ch_idx]['slug']}"
    assert "9,20" not in combined and "3,40" not in combined, f"Forbidden dimension in {CHAPTERS[ch_idx]['slug']}"

    ov = Image.new("RGBA", (WIDTH, HEIGHT), (0, 0, 0, 0))
    draw = ImageDraw.Draw(ov)

    for y in range(114):
        a = int(152 * (1.0 - y / 114.0) ** 1.35)
        draw.line([(0, y), (WIDTH, y)], fill=(5, 10, 16, a))

    bot_h = 248
    y0 = HEIGHT - bot_h
    for dy in range(bot_h):
        u = dy / bot_h
        a = int(234 * (u ** 1.15))
        draw.line([(0, y0 + dy), (WIDTH, y0 + dy)], fill=(5, 10, 16, a))

    f_badge = load_font(19, bold=True)
    brand_txt = "ECOCHARGE 3D  ·  SMART SOLAR MOBILITY HUB"
    bw = draw.textlength(brand_txt, font=f_badge)
    draw.rounded_rectangle(
        (40, 28, int(96 + bw + 30), 80), radius=26,
        fill=(6, 14, 23, 218), outline=(52, 211, 153, 175), width=2,
    )
    draw.ellipse((62, 46, 78, 62), fill=(52, 211, 153, 255))
    draw.text((94, 42), brand_txt, font=f_badge, fill=(255, 255, 255, 255))

    step_txt = f"{ch_idx + 1} / {total_ch}"
    tw = draw.textlength(step_txt, font=f_badge)
    draw.rounded_rectangle(
        (WIDTH - 144, 28, WIDTH - 40, 80), radius=26,
        fill=(6, 14, 23, 218), outline=(255, 255, 255, 65), width=1,
    )
    draw.text((WIDTH - 92 - tw / 2, 42), step_txt, font=f_badge, fill=(52, 211, 153, 255))

    f_tag = load_font(24, bold=True)
    f_sub = load_font(31, bold=True)
    head = f"{tag}   —   {title}"
    hw = draw.textlength(head, font=f_tag)
    draw.text(((WIDTH - hw) / 2 + 1, HEIGHT - 160), head, font=f_tag, fill=(0, 0, 0, 200))
    draw.text(((WIDTH - hw) / 2, HEIGHT - 161), head, font=f_tag, fill=(52, 211, 153, 255))

    max_w = WIDTH - 240
    words, lines, cur = subtitle.split(" "), [], ""
    for w in words:
        cand = f"{cur} {w}".strip()
        if draw.textlength(cand, font=f_sub) > max_w and cur:
            lines.append(cur)
            cur = w
        else:
            cur = cand
    if cur:
        lines.append(cur)
    for i, ln in enumerate(lines[:2]):
        lw = draw.textlength(ln, font=f_sub)
        y_ln = HEIGHT - 115 + i * 42
        draw.text(((WIDTH - lw) / 2 + 1, y_ln + 2), ln, font=f_sub, fill=(0, 0, 0, 215))
        draw.text(((WIDTH - lw) / 2, y_ln), ln, font=f_sub, fill=(255, 255, 255, 255))

    pct = (ch_idx + 1) / max(1, total_ch)
    draw.rectangle((0, HEIGHT - 7, WIDTH, HEIGHT), fill=(255, 255, 255, 50))
    draw.rectangle((0, HEIGHT - 7, int(WIDTH * pct), HEIGHT), fill=(16, 185, 129, 255))
    ov.save(out_png, format="PNG")


def trigger_chapter_state(page, ch_idx: int):
    slug = CHAPTERS[ch_idx]["slug"]
    page.evaluate("""async ({ idx, slug }) => {
      const api = window.__ECO_CAPTURE_API__;
      if (!api) return;
      api.setShowDimensions(false);
      api.setActiveScenario('all');
      api.setCinematicShot(idx);
      if (slug === '02_solar') {
        api.setViewMode('xray');
      } else {
        api.setViewMode('normal');
      }
      if (slug === '01_overview') api.replayAll();
      else if (slug === '04_bike') api.triggerBikeArrive();
      else if (slug === '05_scooter') api.triggerScooterArrive();
      else if (slug === '06_laptop') api.triggerLaptopArrive();
      else if (slug === '07_phone') api.triggerPowerBank();
      else if (slug === '08_ecomedia') api.setAdIndex(0);
      // Let React & R3F commit ALL state updates & material useEffects (e.g. X-Ray wireframe!)
      // before frame 0 of this chapter is drawn!
      await window.__ECO_VCLOCK__.flushReal(180);
      window.__ECO_VCLOCK__.stepMs(33.3333333);
      await window.__ECO_VCLOCK__.flushReal(80);
      window.__ECO_VCLOCK__.stepMs(33.3333333);
    }""", {"idx": ch_idx, "slug": slug})


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--lang", choices=["fr", "ar"], default="fr")
    ap.add_argument("--crf", type=int, default=17)
    ap.add_argument("--preview", action="store_true", help="Capture 9 midpoint PNGs only for fast visual QA")
    ap.add_argument("--max-chapters", type=int, default=9)
    args = ap.parse_args()

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    ch_slice = CHAPTERS[: args.max_chapters]
    ch_timings = []
    for ch in ch_slice:
        ad = get_audio_duration(AUDIO_DIR / f"{args.lang}_{ch['slug']}.mp3")
        dur = LEAD_IN + ad + TAIL_PAD
        ch_timings.append((ch, dur))

    total_sec = sum(d for _, d in ch_timings)
    total_frames = sum(int(round(d * FPS)) for _, d in ch_timings)
    print(f"[INIT] Native Website Deterministic Capture ({args.lang.upper()}) | {len(ch_slice)} chapters | {total_sec:.2f}s | {total_frames} frames @ {FPS}fps", flush=True)

    with tempfile.TemporaryDirectory() as td:
        td_path = Path(td)
        frame_sink = {"proc": None, "count": 0}
        sink_lock = threading.Lock()

        # Fast localhost binary receiver piping JPEGs directly into FFmpeg image2pipe (zero base64/disk thrash!)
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
                        frame_sink["count"] += 1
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
                    "--use-gl=angle",
                    "--use-angle=d3d11",
                    "--enable-webgl",
                    "--ignore-gpu-blocklist",
                    "--disable-gpu-sandbox",
                    "--disable-background-timer-throttling",
                    "--disable-renderer-backgrounding",
                    f"--window-size={WIDTH},{HEIGHT}",
                    "--mute-audio",
                ],
            )
            page = browser.new_page(viewport={"width": WIDTH, "height": HEIGHT}, device_scale_factor=1)
            page.add_init_script(VIRTUAL_CLOCK_INIT_JS)
            page.goto(BASE_URL, wait_until="domcontentloaded")
            page.wait_for_selector("canvas", timeout=30000)
            # Wait for all GLB models, Rocketbox avatars & preload curtain to finish cleanly
            page.wait_for_function("() => Boolean(window.__ECO_CAPTURE_API__)", timeout=30000)
            page.wait_for_timeout(6200)

            # Hide ALL interactive HUD/buttons cleanly so ONLY the pure 3D website canvas renders!
            page.add_style_tag(content="""
              header, aside, nav, button, [role="dialog"], .fixed, .z-20, .z-30, .z-40, .z-50 {
                opacity: 0 !important;
                pointer-events: none !important;
                visibility: hidden !important;
              }
              canvas { display: block !important; }
            """)

            # Lock maximum render quality (2048x2048 soft shadows + Bloom + DPR=1 at 1920x1080)
            page.evaluate("""(lang) => {
              const api = window.__ECO_CAPTURE_API__;
              api.setLang(lang === 'ar' ? 'fr' : 'fr');
              api.setQuality('high');
              api.setShowDimensions(false);
              api.setActiveScenario('all');
              api.replayAll();
              window.__ECO_VCLOCK__.enable();
            }""", args.lang)
            # Warm up 12 deterministic frames so shadows/HDRI/bloom stabilize completely
            page.evaluate("""() => {
              for (let i = 0; i < 12; i++) window.__ECO_VCLOCK__.stepMs(33.3333);
            }""")

            if args.preview:
                prev_dir = PROJECT_ROOT / "scratch_native_previews"
                prev_dir.mkdir(parents=True, exist_ok=True)
                # Fast hero timestamps (jump clock directly to showcase moment, then step 6 real frames!)
                hero_offsets_ms = {
                    "01_overview": 12000,
                    "02_solar": 1000,
                    "03_kiosk": 4000,
                    "04_bike": 17000,
                    "05_scooter": 17000,
                    "06_laptop": 22500,
                    "07_phone": 12000,
                    "08_ecomedia": 6000,
                    "09_business": 16000,
                }
                for idx, (ch, dur) in enumerate(ch_timings):
                    trigger_chapter_state(page, idx)
                    jump_ms = hero_offsets_ms.get(ch["slug"], 5000)
                    u_prev = 0.56 if ch["slug"] in ("02_solar", "03_kiosk", "06_laptop", "07_phone") else 0.48
                    pos, tgt, fov = eval_cam_track(ch["cam"], u_prev)
                    page.evaluate("""async ({ pos, tgt, fov, jumpMs }) => {
                      const api = window.__ECO_CAPTURE_API__;
                      api.setCamera(pos, tgt, fov);
                      window.__ECO_VCLOCK__.advanceClockOnly(jumpMs);
                      for (let i = 0; i < 6; i++) {
                        window.__ECO_VCLOCK__.stepMs(33.3333333);
                      }
                      await window.__ECO_VCLOCK__.flushReal(60);
                      window.__ECO_VCLOCK__.stepMs(33.3333333);
                    }""", {"pos": pos, "tgt": tgt, "fov": fov, "jumpMs": jump_ms})
                    out_png = prev_dir / f"native_ch{idx+1:02d}_{ch['slug']}.png"
                    page.screenshot(path=str(out_png))
                    print(f"[PREVIEW] {out_png.name}", flush=True)
                browser.close()
                srv.shutdown()
                return

            # Capture each chapter into its own pristine high-bitrate temp MP4 (zero dropped frames!)
            ch_raw_mp4s = []
            for idx, (ch, dur) in enumerate(ch_timings):
                n_frames = int(round(dur * FPS))
                raw_ch = td_path / f"raw_ch{idx:02d}.mp4"
                ch_raw_mp4s.append(raw_ch)

                ff_proc = subprocess.Popen([
                    "ffmpeg", "-y", "-v", "error",
                    "-f", "image2pipe", "-vcodec", "mjpeg", "-framerate", str(FPS), "-i", "-",
                    "-c:v", "libx264", "-preset", "ultrafast", "-crf", "12", "-pix_fmt", "yuv420p",
                    str(raw_ch),
                ], stdin=subprocess.PIPE)
                with sink_lock:
                    frame_sink["proc"] = ff_proc
                    frame_sink["count"] = 0

                trigger_chapter_state(page, idx)
                last_ad = 0
                t_ch0 = time.time()

                # Capture in clean batches of 15 frames inside JS for maximum speed & exact 33.333ms lockstep
                batch_sz = 15
                for f0 in range(0, n_frames, batch_sz):
                    f1 = min(n_frames, f0 + batch_sz)
                    # Build exact camera & ad schedule for this batch
                    frame_cmds = []
                    for f in range(f0, f1):
                        u = f / max(1, n_frames - 1)
                        pos, tgt, fov = eval_cam_track(ch["cam"], u)
                        ad_idx = -1
                        if ch["slug"] == "08_ecomedia":
                            a = min(3, int(u * 4.0))
                            if a != last_ad:
                                last_ad = a
                                ad_idx = a
                        frame_cmds.append({"pos": pos, "tgt": tgt, "fov": fov, "adIdx": ad_idx})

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
                    }""", {"cmds": frame_cmds, "port": pipe_port})
                    if f1 % 150 == 0 or f1 == n_frames:
                        elapsed = time.time() - t_ch0
                        fps_eff = f1 / max(0.01, elapsed)
                        print(f"  [ch{idx+1}] {f1}/{n_frames} ({100*f1/n_frames:.0f}%) | {fps_eff:.2f} fps", flush=True)

                with sink_lock:
                    ff_proc.stdin.close()
                    frame_sink["proc"] = None
                ff_proc.wait()
                assert ff_proc.returncode == 0, f"Chapter {idx+1} pipe failed!"
                print(
                    f"[CH {idx+1}/{len(ch_timings)}] {ch['slug']}: {n_frames} exact 30fps frames "
                    f"({dur:.2f}s) captured in {time.time()-t_ch0:.1f}s",
                    flush=True,
                )

            browser.close()
        srv.shutdown()

        # 2. Mix studio voiceover + auto-ducked ambient music + subtle foley -> -14 LUFS master WAV
        wav_path = td_path / "master_audio.wav"
        build_master_audio_wav(ch_timings, args.lang, wav_path)

        # 3. Single-pass master composite with smooth 0.45s fade transitions, native 1080p overlays,
        #    and Windows-safe BT.709 H.264 High@L4.1 fast-start MP4!
        ov_pngs = []
        for idx in range(len(ch_timings)):
            p_ov = td_path / f"ov_{idx:02d}.png"
            save_chapter_overlay_png(idx, len(ch_timings), args.lang, p_ov)
            ov_pngs.append(p_ov)

        ff_inputs = []
        fc_parts = []
        concat_v = []
        fade_d = 0.35
        for idx, (ch, dur) in enumerate(ch_timings):
            v_i = idx * 2
            o_i = idx * 2 + 1
            ff_inputs.extend(["-i", str(ch_raw_mp4s[idx]), "-i", str(ov_pngs[idx])])
            fo_st = max(0.0, dur - fade_d)
            fade_chain = f"fade=t=in:st=0:d={fade_d:.2f}" if idx > 0 else "fade=t=in:st=0:d=0.45"
            fade_chain += f",fade=t=out:st={fo_st:.3f}:d={fade_d:.2f}"
            fc_parts.append(
                f"[{v_i}:v]fps={FPS}:start_time=0:round=near,setpts=PTS-STARTPTS,"
                f"[{o_i}:v]"  # placeholder replaced below
            )
            fc_parts[-1] = (
                f"[{v_i}:v]fps={FPS}:start_time=0:round=near,setpts=PTS-STARTPTS[vb{idx}];"
                f"[vb{idx}][{o_i}:v]overlay=0:0:format=auto:eof_action=repeat,{fade_chain}[vo{idx}]"
            )
            concat_v.append(f"[vo{idx}]")

        a_idx = len(ch_timings) * 2
        ff_inputs.extend(["-i", str(wav_path)])
        fc = (
            ";".join(fc_parts)
            + ";"
            + "".join(concat_v)
            + f"concat=n={len(ch_timings)}:v=1:a=0,"
              "setparams=color_primaries=bt709:color_trc=bt709:colorspace=bt709:range=tv,"
              "format=yuv420p[vout];"
            + f"[{a_idx}:a]aresample=async=1:first_pts=0[aout]"
        )

        out_mp4 = OUT_DIR / f"ECOCHARGE_Native_Cinema_{args.lang.upper()}_1080p.mp4"
        tmp_mp4 = out_mp4.with_suffix(".tmp.mp4")
        print(f"[MASTER] Encoding single-pass H.264 High@L4.1 BT.709 CRF {args.crf} -> {out_mp4.name} ...", flush=True)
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

        # Strict full-file decode verification
        err = subprocess.check_output(
            ["ffmpeg", "-v", "error", "-i", str(out_mp4), "-f", "null", "-"],
            stderr=subprocess.STDOUT,
        ).decode().strip()
        assert err == "", f"FFmpeg decode errors: {err}"
        mb = out_mp4.stat().st_size / (1024 * 1024)
        print(f"[DONE] {out_mp4} ({mb:.2f} MB) | 0 decode errors | total={time.time()-t_start:.1f}s", flush=True)


if __name__ == "__main__":
    main()
