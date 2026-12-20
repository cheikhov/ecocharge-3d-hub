import concurrent.futures
import os
import shutil
import subprocess
import tempfile
import time

OUT_DIR = r"C:\Users\Administrator\.gemini\antigravity\scratch\ecocharge-3d-hub\public\audio\explainer"
os.makedirs(OUT_DIR, exist_ok=True)

# Native warm, soothing human narrator voices from Google Gemini 3.8 Flash TTS Extended Studio Catalog
VOICE_FR = "fr-fr-tutor-4"
VOICE_AR = "ar-001-commercial-4"

STYLE_FR = (
    "Warm, calm, soothing, natural human documentary narrator speaking clear French "
    "at a relaxed, welcoming, unhurried pace with gentle natural breathing."
)
STYLE_AR = (
    "Warm, calm, soothing, natural human documentary narrator speaking clear Modern Standard Arabic "
    "at a relaxed, reassuring, unhurried pace with gentle natural pauses."
)

SCRIPTS = [
    (
        "01_overview",
        "Bienvenue à Écocharge. <short pause> Ce pavillon solaire urbain entièrement autonome a été pensé pour les quartiers, les campus et les places publiques algériennes. "
        "Sur neuf mètres vingt de large, il réunit cinq services de recharge essentiels et un totem média connecté sous une même toiture ombragée, "
        "offrant à chaque usager un espace fluide, paisible et accueillant.",
        "مرحباً بكم في إيكو شارج. <short pause> محطة شحن شمسية حضرية مستقلة بالكامل، صُممت خصيصاً للأحياء السكنية، الجامعات والساحات العامة في الجزائر. "
        "على عرض تسعة أمتار وعشرين سنتيمتراً، تجمع المحطة خمس خدمات شحن أساسية مع شاشة إعلانية ذكية تحت سقف شمسي مظلل، "
        "لينعم كل مستعمل بالراحة والهدوء دون أي ازدحام.",
    ),
    (
        "02_solar",
        "Découvrons le cœur énergétique de la station. <short pause> "
        "En toiture, six panneaux solaires monocristallins captent jusqu'à deux virgule quatre kilowatts-crête. "
        "Cette énergie traverse un régulateur MPPT intelligent, puis recharge un parc de batteries lithium-fer-phosphate ventilé qui garantit l'autonomie jour et nuit. "
        "En sous-sol, des câbles protégés par disjoncteur différentiel trente milliampères et parafoudre alimentent chaque zone en toute sécurité.",
        "لنكتشف الآن القلب الطاقوي للمحطة. <short pause> "
        "في السقف، تولد ستة ألواح شمسية عالية الكفاءة طاقة نظيفة تمر عبر منظم شحن ذكي، ثم تُخزَّن في بطاريات آمنة ومهواة تضمن التشغيل ليلاً ونهاراً. "
        "وتمتد التوصيلات الكهربائية تحت الأرض داخل القاعدة الخرسانية، مع حماية متكاملة بقواطع تفاضلية ومانع للصواعق لتأمين كل مستعمل.",
    ),
    (
        "03_kiosk",
        "Au centre, la borne tactile affiche la production solaire et la disponibilité des services en direct. <short pause> "
        "Son terminal trois-en-un accepte tous les moyens de paiement utilisés en Algérie : "
        "les espèces en dinars, billets et pièces avec rendu monnaie automatique, "
        "les cartes bancaires Edahabia et C I B, "
        "ainsi que le paiement sans contact par smartphone. L'usager sélectionne ensuite immédiatement l'appareil qu'il souhaite recharger.",
        "في قلب المحطة، تعرض الواجهة التفاعلية إنتاج الطاقة الشمسية وحالة الخدمات في الوقت الفعلي. <short pause> "
        "وتوفر المحطة ثلاث طرق دفع شاملة تناسب الجميع في الجزائر: "
        "الدفع نقداً بالدينار الجزائري بالأوراق والقطع النقدية مع إرجاع الصرف تلقائياً، "
        "أو بالبطاقة الذهبية وبطاقة سي آي بي، "
        "أو الدفع اللاتلامسي عبر الهاتف الذكي، ليختار المستعمل بعدها الجهاز الذي يريد شحنه فوراً.",
    ),
    (
        "04_bike",
        "Sur l'aile gauche, la baie dédiée aux vélos électriques dispose d'une rampe douce bordée d'une allée piétonne en pierre naturelle. <short pause> "
        "Le cycliste monte sans effort, engage sa roue avant dans le rail, et le verrou électromécanique la bloque automatiquement contre le vol. "
        "Après validation à la borne, il se penche pour brancher manuellement la prise sur sa batterie, puis suit sa recharge sur son téléphone.",
        "في الجناح الأيسر، يضم موقف الدراجات الكهربائية منحدراً سلساً مع ممر حجري مريح للمشاة. <short pause> "
        "يصعد صاحب الدراجة بهدوء ويثبت العجلة الأمامية داخل المسار، فيغلق القفل الكهروميكانيكي تلقائياً لحمايتها من السرقة. "
        "وبعد الدفع في الواجهة المركزية، ينحني ليوصل مقبس الشحن بيده مباشرة في بطارية الدراجة ويتابع نسبة الشحن عبر هاتفه.",
    ),
    (
        "05_scooter",
        "Côté droit, les trottinettes électriques bénéficient de leur propre baie sécurisée et dégagée. <short pause> "
        "L'usagère monte par la rampe dédiée, verrouille la potence dans la pince automatique et règle par carte bancaire à la borne centrale. "
        "Elle saisit ensuite le connecteur en main pour le brancher directement sur la colonne de sa trottinette en toute simplicité.",
        "وفي الجهة اليمنى، خُصص موقف مستقل وآمن للسكوتر الكهربائي بعيداً عن حركة المارة. <short pause> "
        "تصعد المستعملة عبر المنحدر المخصص، فيثبت المشبك الآلي عمود السكوتر بإحكام، ثم تدفع بالبطاقة البنكية عند الواجهة المركزية، "
        "وتمسك قابس الشحن بيدها لتوصيله مباشرة بعمود السكوتر بكل سهولة وأمان.",
    ),
    (
        "06_laptop",
        "À côté de la borne centrale, un poste de travail ombragé en chêne accueille étudiants et télétravailleurs. <short pause> "
        "L'usager pose son ordinateur, règle en espèces en dinars sur l'accepteur de billets, "
        "puis s'abaisse pour brancher son propre chargeur dans la prise deux cent vingt volts avant de connecter son ordinateur et travailler sereinement.",
        "بجوار الواجهة المركزية، توفر المحطة مساحة عمل مظللة ومريحة للطلبة والعاملين عن بُعد. <short pause> "
        "يضع المستعمل حاسوبه على الطاولة الخشبية، ويدفع نقداً بالدينار الجزائري عبر جهاز قبول الأوراق النقدية، "
        "ثم ينحني ليوصل شاحنه الشخصي بيده في مأخذ مئتين وعشرين فولت المحمي ويصله بحاسوبه ليعمل في هدوء.",
    ),
    (
        "07_phone",
        "Pour les téléphones mobiles, deux solutions s'offrent aux citoyens. <short pause> "
        "Ils peuvent brancher directement leur câble USB sur la borne centrale après paiement sans contact, "
        "ou bien déverrouiller par carte le casier vitré de six Power Banks, emprunter une batterie portable pour continuer leur marche sur la place, puis la restituer facilement.",
        "ولشحن الهواتف الذكية، تقدم المحطة حلين عمليين. <short pause> "
        "إما توصيل كابل الهاتف باليد مباشرة في منفذ اليو إس بي السريع بعد الدفع اللاتلامسي، "
        "أو تمرير البطاقة على الخزانة الذكية لفتح الباب الزجاجي واستعارة بطارية محمولة للتجول بحرية في الساحة ثم إعادتها عند الانتهاء.",
    ),
    (
        "08_ecomedia",
        "Sur l'aile droite de la station s'élève ÉcoMédia, notre totem publicitaire digital haute luminosité alimenté par le soleil. <short pause> "
        "Les campagnes des annonceurs locaux et nationaux sont hébergées sur un serveur Cloud sécurisé, synchronisées à distance en quatre G, "
        "et stockées en mémoire locale dans la station pour une diffusion fluide vingt-quatre heures sur vingt-quatre, même hors connexion. "
        "L'opérateur peut remplacer ou téléverser une nouvelle affiche en un clic, générant des revenus mensuels réguliers.",
        "وعلى الجناح الأيمن للمحطة تنتصب شاشة إيكو ميديا الإعلانية الرقمية عالية السطوع، العاملة بالكامل بالطاقة الشمسية. <short pause> "
        "تُستضاف إعلانات الشركات والمعلنين عبر منصة سحابية آمنة، وتُحدَّث عن بُعد عبر شبكة الجيل الرابع، "
        "مع تخزين محلي ذكي داخل المحطة يضمن عرض الإعلانات على مدار الساعة حتى بدون إنترنت. "
        "ويمكن استبدال أي إعلان أو رفع تصميم جديد بضغطة زر لتوليد دخل شهري مستمر للمحطة.",
    ),
    (
        "09_business",
        "Ensemble, la recharge multi-appareils, le paiement inclusif en espèces, carte et sans contact, les Power Banks et la régie publicitaire ÉcoMédia "
        "forment un modèle économique rentable et autonome. <short pause> "
        "Les recettes publicitaires financent l'entretien et permettent d'offrir des tarifs accessibles à tous, pour des villes algériennes plus vertes, modernes et connectées.",
        "وبذلك، يجمع مشروع إيكو شارج بين الشحن المتعدد، والدفع الشامل نقداً وبالبطاقة والهاتف، وكراء البطاريات، وعائدات منصة إيكو ميديا الإعلانية "
        "في نموذج اقتصادي مربح ومستقل ذاتياً. <short pause> "
        "حيث تساهم مداخيل الإعلانات في تغطية الصيانة وتوفير أسعار في متناول الجميع، نحو مدن جزائرية أكثر خضرة وحداثة واستدامة.",
    ),
]


def synth_one(lang: str, slug: str, text: str, cutoff_mtime: float = 0.0):
    out_mp3 = os.path.join(OUT_DIR, f"{lang}_{slug}.mp3")
    if cutoff_mtime > 0 and os.path.exists(out_mp3) and os.path.getmtime(out_mp3) >= cutoff_mtime and os.path.getsize(out_mp3) > 450_000:
        kb = os.path.getsize(out_mp3) / 1024.0
        print(f"SKIP (already Gemini 3.8 studio) {lang}_{slug}.mp3 ({kb:.1f} KB)", flush=True)
        return False

    voice = VOICE_FR if lang == "fr" else VOICE_AR
    lang_code = "fr-FR" if lang == "fr" else "ar-001"
    style = STYLE_FR if lang == "fr" else STYLE_AR

    last_err = ""
    models_to_try = ["gemini-3.8-flash-lite-tts", "gemini-3.8-flash-tts"]
    for model_name in models_to_try:
        for attempt in range(3):
            with tempfile.TemporaryDirectory() as td:
                txt_file = os.path.join(td, "script.txt")
                with open(txt_file, "w", encoding="utf-8") as f:
                    f.write(text)
                raw_wav = os.path.join(td, "raw.wav")

                cmd = [
                    "gemini-api",
                    "tts",
                    "-m",
                    model_name,
                    "-f",
                    txt_file,
                    "--voice",
                    voice,
                    "--language",
                    lang_code,
                    "--style",
                    style,
                    "--out",
                    raw_wav,
                ]
                res = subprocess.run(cmd, capture_output=True, text=True, check=False)
                produced_path = res.stdout.strip().splitlines()[-1].strip() if res.stdout.strip() else raw_wav
                if not os.path.exists(produced_path) and os.path.exists(raw_wav):
                    produced_path = raw_wav

                if res.returncode != 0 or not os.path.exists(produced_path):
                    last_err = res.stderr or res.stdout
                    if "requests per day" in last_err:
                        print(f"{model_name} daily cap hit, switching model...", flush=True)
                        break
                    wait_s = 22.0 if "429" in last_err or "rate_limit" in last_err.lower() else 4.0 * (attempt + 1)
                    print(f"Retry {attempt + 1} ({model_name}) for {lang}_{slug} in {wait_s:.0f}s...", flush=True)
                    time.sleep(wait_s)
                    continue

                ff = subprocess.run(
                    [
                        "ffmpeg",
                        "-y",
                        "-i",
                        produced_path,
                        "-af",
                        "loudnorm=I=-16:TP=-1.5:LRA=11,afade=t=in:st=0:d=0.05",
                        "-ar",
                        "44100",
                        "-ac",
                        "2",
                        "-c:a",
                        "libmp3lame",
                        "-b:a",
                        "192k",
                        out_mp3,
                    ],
                    capture_output=True,
                    text=True,
                    check=False,
                )
                if ff.returncode != 0:
                    raise RuntimeError(f"ffmpeg failed for {lang}_{slug}: {ff.stderr}")

                kb = os.path.getsize(out_mp3) / 1024.0
                print(f"OK {lang}_{slug}.mp3 ({kb:.1f} KB) via {model_name} / {voice}", flush=True)
                return True

    raise RuntimeError(f"gemini-api tts failed for {lang}_{slug} after 5 attempts: {last_err}")


def main():
    if not shutil.which("gemini-api"):
        raise RuntimeError("gemini-api CLI not found in PATH")

    # Keep tracks synthesized within the last 30 minutes (> 450 KB 192kbps Gemini 3.8 studio files)
    cutoff = time.time() - 1800.0
    for slug, fr_text, ar_text in SCRIPTS:
        for lang, text in (("fr", fr_text), ("ar", ar_text)):
            did_call = synth_one(lang, slug, text, cutoff_mtime=cutoff)
            if did_call:
                # Respect 3 RPM free-tier limit cleanly without 429 retries
                time.sleep(21.0)

    print("ALL_18_GEMINI_3_8_STUDIO_VOICES_DONE", flush=True)


if __name__ == "__main__":
    main()
