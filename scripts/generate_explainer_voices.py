import concurrent.futures
import os
import subprocess
import tempfile

OUT_DIR = r"C:\Users\Administrator\.gemini\antigravity\scratch\ecocharge-3d-hub\public\audio\explainer"
os.makedirs(OUT_DIR, exist_ok=True)

VOICE_FR = "fr-FR-VivienneMultilingualNeural"
VOICE_AR = "ar-DZ-AminaNeural"

SCRIPTS = [
    (
        "01_overview",
        "Bienvenue à Écocharge, un pavillon solaire urbain entièrement autonome, pensé pour les quartiers, campus et places algériennes. "
        "Conçue sur neuf mètres vingt de large, cette station spacieuse réunit cinq services de recharge essentiels sous un même toit ombragé, "
        "permettant à chaque usager de circuler librement et sereinement.",
        "مرحباً بكم في إيكو شارج، محطة شحن شمسية حضرية مستقلة بالكامل، مصممة خصيصاً للأحياء السكنية، الجامعات والساحات في الجزائر. "
        "بفضل مساحتها الواسعة التي تمتد على تسعة أمتار وعشرين سنتيمتراً، تجمع المحطة خمس خدمات شحن أساسية تحت سقف شمسي مظلل، "
        "ليتحرك كل مستعمل بكل راحة وهدوء دون أي ازدحام.",
    ),
    (
        "02_solar",
        "Observons maintenant le cœur énergétique de la station. "
        "Six panneaux solaires monocristallins en toiture produisent jusqu'à deux virgule quatre kilowatts-crête. "
        "L'électricité passe par un régulateur intelligent, puis charge un parc de batteries sécurisé et ventilé qui assure une autonomie jour et nuit. "
        "Un tableau de protection complet avec différentiel trente milliampères et parafoudre alimente enfin des circuits strictement séparés.",
        "لنلقِ نظرة الآن على القلب الطاقوي للمحطة. "
        "تنتج ستة ألواح شمسية عالية الكفاءة في السقف طاقة نظيفة تمر عبر منظم شحن ذكي، ثم تُخزَّن في بطاريات آمنة ومهواة تضمن العمل ليلاً ونهاراً. "
        "وبعد المرور بلوحة حماية كهربائية متكاملة، تتوزع الطاقة عبر دوائر مستقلة تماماً لحماية جميع الأجهزة.",
    ),
    (
        "03_kiosk",
        "Au centre de la station, la borne interactive affiche la production solaire et l'état de chaque service en direct. "
        "Pour démarrer une recharge, l'usager dispose de trois modes de paiement inclusifs sur le terminal intégré : "
        "en insérant des espèces en dinars, billets ou pièces, avec rendu monnaie automatique, "
        "en passant sa carte bancaire comme Edahabia ou C I B, "
        "ou en approchant son smartphone sans contact. Il choisit ensuite directement l'appareil qu'il souhaite charger : téléphone, ordinateur portable, vélo ou trottinette.",
        "في قلب المحطة، تعرض الشاشة التفاعلية إنتاج الطاقة الشمسية وحالة كل خدمة بشكل مباشر. "
        "ولبدء الشحن، توفر المحطة ثلاث طرق دفع مريحة تناسب الجميع: "
        "الدفع نقداً أي كاش بالأوراق والقطع النقدية بالدينار الجزائري مع إرجاع الصرف تلقائياً، "
        "أو بالبطاقة البنكية مثل البطاقة الذهبية وسي آي بي، "
        "أو بتمرير الهاتف بتقنية الدفع اللاتلامسي. بعد ذلك يختار المستعمل الجهاز الذي يريد شحنه: هاتف، حاسوب محمول، دراجة أو سكوتر كهربائي.",
    ),
    (
        "04_bike",
        "Sur le côté gauche, la baie dédiée aux vélos électriques offre une rampe d'accès douce et fluide. "
        "Le cycliste entre en tenant son guidon, place sa roue avant dans le rail, et la mâchoire électromécanique la verrouille automatiquement. "
        "Après paiement sans contact à la borne centrale, il branche le câble de charge dédié et suit sa recharge sur son téléphone. "
        "Une fois prêt, il déverrouille et repart en toute liberté.",
        "في الجهة اليسرى، يتيح موقف الدراجة الكهربائية صعوداً سلساً عبر منحدر لطيف ومريح. "
        "يدخل صاحب الدراجة ممسكاً بالمقود، يثبت العجلة الأمامية داخل المسار، فيغلق القفل الكهروميكانيكي تلقائياً لحمايتها من السرقة. "
        "بعد الدفع بالهاتف عند الواجهة المركزية، يوصل كابل الشحن المخصص ويتابع الشحن على هاتفه، وعند الانتهاء يفصل الكابل ويغادر بكل سهولة.",
    ),
    (
        "05_scooter",
        "À droite, les trottinettes électriques disposent de leur propre baie sécurisée, bien dégagée des autres zones. "
        "L'usager monte sur la rampe douce, engage la potence dans la pince de maintien automatique, règle par carte à la borne centrale, "
        "puis connecte le câble de recharge dédié. Le capteur de présence et le ruban lumineux confirment en temps réel que la trottinette est protégée et en charge.",
        "وفي الجهة اليمنى، خُصص موقف مستقل وآمن للسكوتر الكهربائي بعيداً عن الازدحام. "
        "يصعد المستعمل عبر المنحدر السلس، فيثبت المشبك الآلي عمود السكوتر بإحكام. "
        "بعد الدفع بالبطاقة البنكية في الواجهة المركزية، يوصل كابل الشحن المخصص، وتؤكد الإضاءة الذكية أن السكوتر محمي وقيد الشحن بأمان.",
    ),
    (
        "06_laptop",
        "Entre la baie vélo et la borne centrale, un espace calme et ombragé accueille les étudiants et télétravailleurs. "
        "L'usager installe son ordinateur portable sur la tablette en chêne, valide son accès par carte, "
        "puis branche son propre chargeur secteur dans la prise deux cent vingt volts protégée avant de le relier à son ordinateur. "
        "Il peut ainsi travailler confortablement à l'ombre, alimenté par le soleil.",
        "بين موقف الدراجة والواجهة المركزية، توفر المحطة مساحة هادئة ومظللة للطلبة والعاملين عن بُعد. "
        "يضع المستعمل حاسوبه المحمول على الطاولة الخشبية، يدفع بالبطاقة البنكية، "
        "ثم يوصل شاحنه الشخصي مباشرة في مأخذ مئتين وعشرين فولت المحمي ويصله بحاسوبه، ليستمتع بالعمل المريح في الظل بطاقة شمسية نظيفة.",
    ),
    (
        "07_phone",
        "Pour les smartphones, Écocharge propose deux solutions complémentaires. "
        "L'usager peut brancher son câble sur les ports U S B rapides de la borne après un simple paiement sans contact, "
        "ou bien passer sa carte sur le casier intelligent de six Power Banks. "
        "La porte vitrée s'ouvre automatiquement : il emprunte une batterie portable pour charger librement son téléphone sur la place, puis la replace dans son compartiment une fois terminé.",
        "أما للهواتف الذكية، فتقدم إيكو شارج خيارين مرنين. "
        "يمكن للمستعمل توصيل كابل هاتفه مباشرة بمنافذ الشحن السريع في الواجهة المركزية بعد الدفع بالهاتف، "
        "أو تمرير بطاقته على خزانة البطاريات المحمولة الذكية التي تضم ست وحدات. "
        "يفتح الباب الزجاجي تلقائياً، فيستعير بطارية محمولة لشحن هاتفه بحرية داخل الساحة، ثم يعيدها إلى مكانها عند الانتهاء.",
    ),
    (
        "08_business",
        "Enfin, Écocharge repose sur un modèle économique durable et accessible à tous. "
        "Grâce au paiement en espèces en dinars ainsi que par carte bancaire et sans contact, chaque citoyen peut utiliser la station immédiatement, "
        "tandis que la recharge rapide, la location sécurisée de Power Banks, le stationnement mobilité et l'affichage local financent la maintenance et le déploiement de nouvelles stations. "
        "Une infrastructure propre, silencieuse et utile au quotidien.",
        "وأخيراً، تعتمد إيكو شارج على نموذج اقتصادي مستدام ومتاح للجميع. "
        "فبفضل إتاحة الدفع نقداً كاش بالدينار الجزائري إلى جانب البطاقة البنكية والهاتف، يمكن لأي مواطن الاستفادة من المحطة فوراً، "
        "بينما تغطي خدمات الشحن السريع، كراء البطاريات المحمولة، الركن المؤمّن والإعلانات المحلية تكاليف الصيانة وتدعم التوسع في الأحياء والجامعات. "
        "محطة نظيفة، هادئة، وصديقة للبيئة في خدمة الحياة اليومية.",
    ),
]


def synth_one(lang: str, slug: str, text: str):
    out_mp3 = os.path.join(OUT_DIR, f"{lang}_{slug}.mp3")
    voice = VOICE_FR if lang == "fr" else VOICE_AR
    rate = "-7%" if lang == "fr" else "-6%"
    pitch = "-2Hz"

    with tempfile.TemporaryDirectory() as td:
        raw_mp3 = os.path.join(td, "raw.mp3")
        cmd = [
            "edge-tts",
            "--voice",
            voice,
            f"--rate={rate}",
            f"--pitch={pitch}",
            "--text",
            text,
            "--write-media",
            raw_mp3,
        ]
        res = subprocess.run(cmd, capture_output=True, text=True, check=False)
        if res.returncode != 0 or not os.path.exists(raw_mp3):
            raise RuntimeError(f"edge-tts failed for {lang}_{slug}: {res.stderr or res.stdout}")

        # Gentle studio broadcast warmth EQ (soft low warmth + smooth high roll-off) + normalized volume
        ff = subprocess.run(
            [
                "ffmpeg",
                "-y",
                "-i",
                raw_mp3,
                "-af",
                "equalizer=f=210:t=q:w=1.2:g=1.8,highshelf=f=6200:g=-2.2,loudnorm=I=-16:TP=-1.5:LRA=11,afade=t=in:st=0:d=0.06",
                "-ar",
                "24000",
                "-ac",
                "1",
                "-c:a",
                "libmp3lame",
                "-b:a",
                "96k",
                out_mp3,
            ],
            capture_output=True,
            text=True,
            check=False,
        )
        if ff.returncode != 0:
            raise RuntimeError(f"ffmpeg failed for {lang}_{slug}: {ff.stderr}")

        kb = os.path.getsize(out_mp3) / 1024.0
        print(f"OK {lang}_{slug}.mp3 ({kb:.1f} KB)", flush=True)


def main():
    jobs = []
    for slug, fr_text, ar_text in SCRIPTS:
        jobs.append(("fr", slug, fr_text))
        jobs.append(("ar", slug, ar_text))

    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as ex:
        futs = [ex.submit(synth_one, lang, slug, text) for lang, slug, text in jobs]
        for fut in concurrent.futures.as_completed(futs):
            fut.result()

    print("ALL_16_SOOTHING_VOICES_DONE", flush=True)


if __name__ == "__main__":
    main()
