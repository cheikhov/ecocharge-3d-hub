"""
ECOCHARGE 3D — Pixel-Perfect Native 1080p Pitch Film Recorder & Master Assembler
Records the LIVE hardware-accelerated 1920×1080 WebGL canvas directly inside headless Chrome
(D3D11) via canvas.captureStream(30) + MediaRecorder VP9 at 25 Mbps (zero CPU readback lag,
zero ghosting, zero virtual-clock GSAP breaks — exact real-time hero camera sweeps, X-Ray mode,
Power Bank door opening, Schuko/USB plug-ins & EcoMedia™ ads across all 9 chapters!),
then masters a single-pass, universally compatible BT.709 H.264 High@L4.1 fast-start MP4
(libx264 CRF 19, yuv420p, CFR 30 fps, GOP 60, brand isom) with crisp 1080p PNG cinema
titles/subtitles and 192 kbps AAC-LC 48 kHz Gemini 3.8 studio voiceover.
"""

import argparse
import os
import subprocess
import tempfile
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont
from playwright.sync_api import sync_playwright

PROJECT_ROOT = Path(__file__).resolve().parent.parent
AUDIO_DIR = PROJECT_ROOT / "public" / "audio" / "explainer"
OUT_DIR = PROJECT_ROOT / "public" / "videos"
CHROME_PATH = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
BASE_URL = "http://127.0.0.1:5173/"

WIDTH = 1920
HEIGHT = 1080

# Exact 9-chapter copy & button titles synced 1:1 with src/utils/cinematicStory.ts (zero "station" mentions!)
CHAPTERS = [
    {
        "slug": "01_overview",
        "fr": ("01 · Vue d’ensemble", "Pavillon Solaire Urbain Autonome",
               "Pavillon solaire autonome réunissant 5 services de recharge et le totem publicitaire EcoMedia™ au cœur d’un quartier algérien."),
        "ar": ("01 · نظرة عامة", "منصة شحن شمسية حضرية مستقلة",
               "منصة شمسية مستقلة تجمع خمس خدمات شحن أساسية وشاشة إيكو ميديا الذكية في قلب الأحياء الجزائرية."),
    },
    {
        "slug": "02_solar",
        "fr": ("02 · Chaîne énergétique", "Toiture Solaire, Batteries & Câblage Souterrain",
               "Production solaire 2,4 kWc, stockage LiFePO4 jour et nuit, protections 30 mA et distribution électrique entièrement enterrée dans le socle."),
        "ar": ("02 · السلسلة الطاقوية", "الطاقة الشمسية والتوصيلات الأرضية",
               "ستة ألواح شمسية ومنظم شحن ذكي وبطاريات آمنة مع تمديدات كهربائية مخفية تحت الأرض وحماية تفاضلية شاملة."),
    },
    {
        "slug": "03_kiosk",
        "fr": ("03 · Borne & Paiement", "Terminal 3-en-1 : Espèces (DA), Carte & NFC",
               "Borne centrale interactive avec paiement inclusif 3-en-1 : espèces en dinars avec rendu monnaie, cartes Edahabia / CIB et sans contact NFC."),
        "ar": ("03 · الواجهة والدفع", "جهاز دفع ثلاثي: كاش (دج)، بطاقة أو NFC",
               "واجهة تفاعلية تدعم الدفع نقداً بالدينار الجزائري مع إرجاع الصرف، والبطاقة الذهبية وCIB، والدفع اللاتلامسي عبر الهاتف."),
    },
    {
        "slug": "04_bike",
        "fr": ("04 · Vélo électrique", "Baie Vélo Sécurisée & Branchement Manuel",
               "Montée fluide sur rampe dédiée, verrouillage automatique anti-vol de la roue avant et branchement manuel direct sur la batterie du vélo."),
        "ar": ("04 · الدراجة الكهربائية", "موقف الدراجة المؤمّن والتوصيل اليدوي",
               "صعود سلس عبر المنحدر المخصص، قفل كهروميكانيكي مضاد للسرقة، وتوصيل يدوي مباشر لكابل الشحن في بطارية الدراجة."),
    },
    {
        "slug": "05_scooter",
        "fr": ("05 · Trottinette", "Baie Trottinette Électrique Indépendante",
               "Baie trottinette sécurisée sur l’aile droite avec pince automatique de potence, paiement par carte et branchement manuel du connecteur."),
        "ar": ("05 · السكوتر الكهربائي", "موقف السكوتر الكهربائي المستقل",
               "موقف مستقل للسكوتر الكهربائي مزود بمشبك تثبيت آلي للعمود وتوصيل يدوي آمن للشاحن المخصص."),
    },
    {
        "slug": "06_laptop",
        "fr": ("06 · PC Portable 220 V", "Espace Travail Ombragé & Prise 220 V",
               "Poste de travail ombragé en chêne : paiement en espèces en dinars et branchement manuel de son propre chargeur secteur 220 volts."),
        "ar": ("06 · الحاسوب المحمول", "مساحة عمل مظللة ومأخذ 220 فولت",
               "مساحة عمل هادئة في الظل تتيح الدفع نقداً وتوصيل الشاحن الشخصي مباشرة في مأخذ 220 فولت المحمي."),
    },
    {
        "slug": "07_phone",
        "fr": ("07 · Mobile & Power Banks", "Ports USB Rapides & Casier 6 Power Banks",
               "Double solution mobile : ports USB rapides en façade ou emprunt libre d’une batterie portable depuis le casier vitré intelligent."),
        "ar": ("07 · الهاتف والبطاريات", "منافذ USB السريعة وخزانة Power Banks",
               "خياران للهواتف الذكية: منافذ شحن سريع مباشرة أو استعارة بطارية محمولة من الخزانة الذكية ذات الست وحدات."),
    },
    {
        "slug": "08_ecomedia",
        "fr": ("08 · EcoMedia™ & Pubs", "Totem DOOH 75\" & Hébergement Cloud-Edge 4G",
               "Totem publicitaire solaire EcoMedia™ 75\" : hébergement Cloud 4G avec cache SSD local 32 Go et remplacement instantané des affiches."),
        "ar": ("08 · إيكو ميديا والإعلانات", "شاشة إيكو ميديا 75\" والاستضافة السحابية 4G",
               "منصة إيكو ميديا الإعلانية الشمسية: استضافة سحابية عبر الجيل الرابع مع تخزين محلي ذكي واستبدال فوري للإعلانات لتوليد عائد شهري مستمر."),
    },
    {
        "slug": "09_business",
        "fr": ("09 · Modèle économique", "Rentabilité Durable, Paiement Inclusif & Impact",
               "Un modèle autonome et rentable : les revenus publicitaires EcoMedia™ et le paiement inclusif financent la maintenance et l’énergie propre."),
        "ar": ("09 · النموذج الاقتصادي", "الربحية المستدامة والدفع الشامل",
               "نموذج اقتصادي متكامل ومربح تجمع فيه عائدات إعلانات إيكو ميديا وخدمات الشحن الشاملة بين الاستدامة المالية والطاقة النظيفة."),
    },
]


def get_audio_duration(path: Path) -> float:
    return float(
        subprocess.check_output([
            "ffprobe", "-v", "error", "-show_entries", "format=duration",
            "-of", "default=noprint_wrappers=1:nokey=1", str(path),
        ]).decode().strip()
    )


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
    ov = Image.new("RGBA", (WIDTH, HEIGHT), (0, 0, 0, 0))
    draw = ImageDraw.Draw(ov)

    for y in range(118):
        a = int(170 * (1.0 - y / 118.0) ** 1.35)
        draw.line([(0, y), (WIDTH, y)], fill=(5, 10, 16, a))

    bot_h = 260
    y0 = HEIGHT - bot_h
    for dy in range(bot_h):
        u = dy / bot_h
        a = int(238 * (u ** 1.15))
        draw.line([(0, y0 + dy), (WIDTH, y0 + dy)], fill=(5, 10, 16, a))

    f_badge = load_font(19, bold=True)
    brand_txt = "ECOCHARGE 3D  ·  SMART SOLAR MOBILITY HUB"
    bw = draw.textlength(brand_txt, font=f_badge)
    draw.rounded_rectangle((40, 28, int(96 + bw + 30), 80), radius=26,
                           fill=(6, 14, 23, 218), outline=(52, 211, 153, 160), width=2)
    draw.ellipse((62, 46, 78, 62), fill=(52, 211, 153, 255))
    draw.text((94, 42), brand_txt, font=f_badge, fill=(255, 255, 255, 255))

    step_txt = f"{ch_idx + 1} / {total_ch}"
    tw = draw.textlength(step_txt, font=f_badge)
    draw.rounded_rectangle((WIDTH - 144, 28, WIDTH - 40, 80), radius=26,
                           fill=(6, 14, 23, 218), outline=(255, 255, 255, 55), width=1)
    draw.text((WIDTH - 92 - tw / 2, 42), step_txt, font=f_badge, fill=(52, 211, 153, 255))

    f_tag = load_font(23, bold=True)
    f_sub = load_font(31, bold=True)
    head = f"{tag}   —   {title}"
    hw = draw.textlength(head, font=f_tag)
    draw.text(((WIDTH - hw) / 2 + 1, HEIGHT - 161), head, font=f_tag, fill=(0, 0, 0, 195))
    draw.text(((WIDTH - hw) / 2, HEIGHT - 162), head, font=f_tag, fill=(52, 211, 153, 255))

    max_w = WIDTH - 260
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
        y_ln = HEIGHT - 118 + i * 42
        draw.text(((WIDTH - lw) / 2 + 1, y_ln + 2), ln, font=f_sub, fill=(0, 0, 0, 210))
        draw.text(((WIDTH - lw) / 2, y_ln), ln, font=f_sub, fill=(255, 255, 255, 255))

    pct = (ch_idx + 1) / max(1, total_ch)
    draw.rectangle((0, HEIGHT - 7, WIDTH, HEIGHT), fill=(255, 255, 255, 50))
    draw.rectangle((0, HEIGHT - 7, int(WIDTH * pct), HEIGHT), fill=(16, 185, 129, 255))
    ov.save(out_png, format="PNG")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--lang", choices=["fr", "ar"], default="fr")
    ap.add_argument("--crf", type=int, default=19)
    ap.add_argument("--pad", type=float, default=0.55)
    args = ap.parse_args()

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    out_mp4 = OUT_DIR / f"ECOCHARGE_Pitch_{args.lang.upper()}_1080p.mp4"

    ch_durs = [get_audio_duration(AUDIO_DIR / f"{args.lang}_{ch['slug']}.mp3") + args.pad for ch in CHAPTERS]
    total_dur = sum(ch_durs)
    print(f"[INIT] Real-time 25Mbps 1080p Capture ({args.lang.upper()}) | 9 chapters | {total_dur:.2f}s", flush=True)

    with tempfile.TemporaryDirectory() as td:
        td_path = Path(td)
        raw_path = td_path / "capture.webm"

        # Receive chunks over localhost HTTP (zero base64 overhead, zero disk/IPC stalls!)
        lock = threading.Lock()
        fh = open(raw_path, "wb")
        received_bytes = [0]

        class UploadHandler(BaseHTTPRequestHandler):
            def do_OPTIONS(self):
                self.send_response(204)
                self.send_header("Access-Control-Allow-Origin", "*")
                self.send_header("Access-Control-Allow-Methods", "POST, OPTIONS")
                self.send_header("Access-Control-Allow-Headers", "Content-Type")
                self.end_headers()

            def do_POST(self):
                length = int(self.headers.get("Content-Length", "0"))
                data = self.rfile.read(length)
                with lock:
                    fh.write(data)
                    received_bytes[0] += len(data)
                self.send_response(200)
                self.send_header("Access-Control-Allow-Origin", "*")
                self.end_headers()

            def log_message(self, *a):
                pass

        srv = ThreadingHTTPServer(("127.0.0.1", 0), UploadHandler)
        port = srv.server_address[1]
        threading.Thread(target=srv.serve_forever, daemon=True).start()

        t_start = time.time()
        marks = []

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
            page.goto(BASE_URL, wait_until="domcontentloaded")
            page.wait_for_selector("canvas", timeout=30000)
            page.wait_for_timeout(5500)

            # Open Pitch Mode, turn off auto-advance & internal audio, hide browser chrome completely
            page.evaluate("""() => {
              const b = Array.from(document.querySelectorAll('button')).find(x => x.textContent?.includes('Pitch'));
              if (b) b.click();
            }""")
            page.wait_for_timeout(500)
            page.evaluate("""() => {
              const btns = Array.from(document.querySelectorAll('button'));
              const autoBtn = btns.find(b => b.getAttribute('title') === 'Auto' || b.getAttribute('title') === 'تلقائي');
              if (autoBtn && autoBtn.className.includes('bg-white')) autoBtn.click();
              const voiceBtn = btns.find(b => b.getAttribute('title') === 'Voix' || b.getAttribute('title') === 'الصوت');
              if (voiceBtn && voiceBtn.className.includes('emerald')) voiceBtn.click();
            }""")
            page.wait_for_timeout(300)
            page.add_style_tag(content="""
              header, aside, nav, section > div.fixed, div.fixed.z-30, div.fixed.z-40, div.fixed.z-20, button {
                opacity: 0 !important;
                pointer-events: none !important;
              }
            """)

            # Start high-bitrate 25 Mbps VP9 MediaRecorder directly on the live 1920×1080 WebGL canvas!
            mime_used = page.evaluate(f"""() => {{
              const c = document.querySelector('canvas');
              const stream = c.captureStream(30);
              const cands = [
                'video/webm;codecs=vp9',
                'video/webm;codecs=vp8',
                'video/webm',
              ];
              const mime = cands.find(m => MediaRecorder.isTypeSupported(m)) || 'video/webm';
              const mr = new MediaRecorder(stream, {{ mimeType: mime, videoBitsPerSecond: 25_000_000 }});
              const pending = [];
              window.__ECO_MR__ = {{ mr, pending }};
              mr.ondataavailable = (ev) => {{
                if (ev.data && ev.data.size > 0) {{
                  const p = fetch('http://127.0.0.1:{port}/chunk', {{ method: 'POST', body: ev.data }});
                  pending.push(p);
                }}
              }};
              mr.start(1000);
              window.__ECO_REC_T0__ = performance.now();
              return mime;
            }}""")
            print(f"[REC] Started {mime_used} @ 25 Mbps (1920×1080 native D3D11)", flush=True)

            # Drive all 9 chapters in exact real time matching each Gemini 3.8 studio MP3!
            for idx, ch in enumerate(CHAPTERS):
                title = ch[args.lang][1]
                dur = ch_durs[idx]
                t_rel = page.evaluate("""(t) => {
                  const btns = Array.from(document.querySelectorAll('button[title]'));
                  const match = btns.find(b => b.getAttribute('title') === t);
                  if (match) match.click();
                  return (performance.now() - window.__ECO_REC_T0__) / 1000;
                }""", title)
                marks.append((idx, t_rel, dur))
                print(f"[CH {idx+1}/9] {ch['slug']} @ t={t_rel:.2f}s (dur {dur:.2f}s) -> '{title}'", flush=True)
                page.wait_for_timeout(int(dur * 1000))

            # Stop recorder & flush all pending HTTP chunk uploads cleanly
            page.evaluate("""async () => {
              const { mr, pending } = window.__ECO_MR__;
              await new Promise(resolve => {
                mr.onstop = resolve;
                try { mr.requestData(); } catch {}
                mr.stop();
              });
              await Promise.allSettled(pending);
            }""")
            browser.close()

        fh.close()
        srv.shutdown()
        raw_mb = received_bytes[0] / (1024 * 1024)
        print(f"[RAW] Captured {raw_mb:.2f} MB in {time.time()-t_start:.1f}s -> mastering 9 chapters to BT.709 H.264 High Profile CRF {args.crf}...", flush=True)

        # Render 9 crisp 1080p overlay PNGs & master the entire film in ONE clean encode pass
        # (never use -f concat -c copy across separately encoded MP4s — that creates DTS/PTS jumps
        # and breaks Windows Media Player / Media Foundation playback!).
        n_ch = len(marks)
        ff_inputs = []
        filter_parts = []
        concat_pairs = []

        for idx, t_rel, dur in marks:
            ch = CHAPTERS[idx]
            ov_png = td_path / f"ov_{idx:02d}.png"
            save_chapter_overlay_png(idx, n_ch, args.lang, ov_png)
            src_mp3 = AUDIO_DIR / f"{args.lang}_{ch['slug']}.mp3"

            v_in = idx * 3
            o_in = idx * 3 + 1
            a_in = idx * 3 + 2
            ff_inputs.extend([
                "-ss", f"{t_rel:.3f}", "-t", f"{dur:.3f}", "-i", str(raw_path),
                "-i", str(ov_png),
                "-i", str(src_mp3),
            ])
            filter_parts.append(
                f"[{v_in}:v]fps=30:start_time=0:round=near,scale={WIDTH}:{HEIGHT}:flags=lanczos,"
                f"tpad=stop_mode=clone:stop_duration={dur:.3f},trim=duration={dur:.3f},setpts=PTS-STARTPTS[vb{idx}];"
                f"[vb{idx}][{o_in}:v]overlay=0:0:format=auto:eof_action=repeat[vo{idx}];"
                f"[{a_in}:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,"
                f"apad=pad_dur={args.pad:.3f},atrim=duration={dur:.3f},asetpts=PTS-STARTPTS[ao{idx}]"
            )
            concat_pairs.append(f"[vo{idx}][ao{idx}]")

        filter_complex = (
            ";".join(filter_parts)
            + ";"
            + "".join(concat_pairs)
            + f"concat=n={n_ch}:v=1:a=1[vc][ac];"
            + "[vc]fps=30:start_time=0:round=near,"
              "setparams=color_primaries=bt709:color_trc=bt709:colorspace=bt709:range=tv,"
              "format=yuv420p[vout];"
            + "[ac]aresample=async=1:first_pts=0[aout]"
        )

        tmp_mp4 = out_mp4.with_suffix(".tmp.mp4")
        print(f"      Single-pass mastering {n_ch} chapters -> {tmp_mp4.name} ...", flush=True)
        subprocess.run([
            "ffmpeg", "-y", "-loglevel", "error",
            *ff_inputs,
            "-filter_complex", filter_complex,
            "-map", "[vout]", "-map", "[aout]",
            "-c:v", "libx264", "-profile:v", "high", "-level:v", "4.1",
            "-pix_fmt", "yuv420p",
            "-g", "60", "-keyint_min", "30", "-sc_threshold", "0", "-bf", "2",
            "-preset", "medium", "-crf", str(args.crf),
            "-x264-params", "colorprim=bt709:transfer=bt709:colormatrix=bt709:fullrange=off:nal-hrd=none:aud=1",
            "-color_range", "tv", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709",
            "-brand", "isom", "-max_muxing_queue_size", "1024",
            "-fps_mode", "cfr", "-r", "30",
            "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2",
            "-shortest", "-movflags", "+faststart",
            str(tmp_mp4),
        ], check=True)
        os.replace(tmp_mp4, out_mp4)

    mb = out_mp4.stat().st_size / (1024 * 1024)
    print(f"[DONE] {out_mp4} ({mb:.2f} MB) total={time.time()-t_start:.1f}s", flush=True)


if __name__ == "__main__":
    main()
