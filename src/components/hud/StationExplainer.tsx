import React, { useCallback, useEffect, useState } from 'react';
import {
  BatteryCharging,
  Bike,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Cpu,
  CreditCard,
  Laptop,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  TrendingUp,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import { CameraPresetId } from '../../i18n/translations';
import { useStationStore, ViewMode } from '../../store/useStationStore';

export type ExplainerLang = 'fr' | 'ar';

interface ExplainerChapter {
  id: string;
  preset: CameraPresetId;
  viewMode: ViewMode;
  showDimensions?: boolean;
  Icon: React.ComponentType<{ className?: string }>;
  fr: {
    tag: string;
    title: string;
    summary: string;
    highlights: string[];
    actionLabel?: string;
  };
  ar: {
    tag: string;
    title: string;
    summary: string;
    highlights: string[];
    actionLabel?: string;
  };
}

const CHAPTERS: ExplainerChapter[] = [
  {
    id: 'overview',
    preset: 'overview',
    viewMode: 'normal',
    Icon: Sparkles,
    fr: {
      tag: '01 · Vue d’ensemble',
      title: 'ECOCHARGE : Pavillon Solaire Urbain Autonome',
      summary:
        'ECOCHARGE est une station multifonctionnelle 100 % solaire (9,20 m × 3,40 m) conçue pour les quartiers, campus et places algériennes. Son plan spacieux sépare 5 zones de service afin que chaque usager circule librement sans gêner les autres.',
      highlights: [
        'Toiture photovoltaïque de 6 panneaux monocristallins (2,4 kWc) offrant ombre et énergie propre.',
        'Accès fluide par rampes douces pour vélos et trottinettes, et promenade dégagée devant la borne.',
        'Intégration architecturale durable : métal anodisé, bois de chêne, béton clair et jardinières.',
      ],
    },
    ar: {
      tag: '01 · نظرة عامة',
      title: 'إيكوشارج: محطة شحن شمسية حضرية مستقلة',
      summary:
        'إيكوشارج هي محطة شحن متعددة الخدمات تعمل بالطاقة الشمسية بنسبة 100% (بأبعاد 9.20 م × 3.40 م)، مصممة للأحياء السكنية، الجامعات والساحات في الجزائر. تصميمها الواسع يفصل بين 5 مناطق خدمة ليتحرك كل مستعمل براحة تامة دون أي ازدحام.',
      highlights: [
        'سقف شمسي يضم 6 ألواح أحادية البلورة (2.4 كيلوواط) يوفر الظل والكهرباء النظيفة طوال اليوم.',
        'منحدرات انسيابية مريحة للدراجات والسكوتر الكهربائي مع ممر واسع أمام الواجهة المركزية.',
        'تصميم معماري متين يجمع بين المعدن المؤكسد، خشب البلوط، الخرسانة الفاتحة وأحواض النباتات.',
      ],
    },
  },
  {
    id: 'solar',
    preset: 'circuitClose',
    viewMode: 'xray',
    Icon: Cpu,
    fr: {
      tag: '02 · Chaîne énergétique',
      title: 'Production Solaire, Stockage & Sécurité Électrique',
      summary:
        'L’énergie captée par les 6 panneaux solaires suit une chaîne sécurisée en 5 étapes : régulateur MPPT, parc batteries LiFePO4 ventilé (autonomie jour et nuit), tableau de protection (différentiel 30 mA, parafoudre, mise à la terre) puis circuits strictement séparés.',
      highlights: [
        '1. Panneaux PV → 2. Régulateur MPPT → 3. Batteries sécurisées (accès maintenance uniquement).',
        '4. Protection complète : disjoncteurs DIN, différentiel 30 mA, fusibles et parafoudre.',
        '5. Sorties isolées : DC USB, onduleur pur sinus 220 V AC, baies mobilité et casier Power Banks.',
      ],
    },
    ar: {
      tag: '02 · السلسلة الطاقوية',
      title: 'الإنتاج الشمسي، التخزين والحماية الكهربائية',
      summary:
        'تمر الطاقة المولدة من الألواح الشمسية عبر سلسلة محمية من 5 مراحل: منظم شحن ذكي MPPT، بطاريات تخزين آمنة ومهواة تعمل ليلاً ونهاراً، لوحة حماية كهربائية متكاملة، ثم دوائر توزيع مستقلة لكل خدمة.',
      highlights: [
        '1. الألواح الشمسية ← 2. منظم الشحن MPPT ← 3. بطاريات التخزين في خزانة محمية للصيانة فقط.',
        '4. حماية شاملة: قواطع كهربائية، قاطع تفاضلي 30 ميلي أمبير، مانع صواعق وتأريض نحاسي.',
        '5. دوائر منفصلة تماماً: منافذ USB، محول 220 فولت نقي، محطات الدراجات وخزانة البطاريات.',
      ],
    },
  },
  {
    id: 'kiosk',
    preset: 'kiosk',
    viewMode: 'normal',
    Icon: CreditCard,
    fr: {
      tag: '03 · Borne & Paiement',
      title: 'Écran Central & Terminal de Paiement (Carte / NFC)',
      summary:
        'La borne centrale affiche l’état solaire en direct, les disponibilités et les consignes. Avant toute recharge payante, l’usager règle simplement sur le terminal TPE intégré : soit en insérant/scannant sa carte bancaire (CIB, Edahabia, Visa), soit en posant son téléphone (NFC / QR).',
      highlights: [
        'Terminal TPE dédié avec fente carte bancaire lumineuse et lecteur sans contact NFC.',
        'Validation instantanée (voyant vert) débloquant automatiquement la prise ou le verrou choisi.',
        'Façade inférieure protégée IP65 regroupant la prise 220 V Schuko et les ports USB rapides.',
      ],
    },
    ar: {
      tag: '03 · الواجهة والدفع',
      title: 'الشاشة المركزية وجهاز الدفع (البطاقة البنكية / الهاتف)',
      summary:
        'تعرض الشاشة المركزية إنتاج الطاقة الشمسية، نسبة شحن البطارية وتوفر الخدمات في الوقت الحقيقي. لتشغيل الشحن، يدفع المستعمل بسهولة عبر جهاز الدفع المدمج: إما بإدخال البطاقة البنكية (الذهبية، CIB أو فيزا) أو بتمرير الهاتف عبر تقنية NFC أو رمز QR.',
      highlights: [
        'جهاز دفع إلكتروني متكامل بفتحة مضيئة للبطاقة البنكية وقارئ لاسلكي NFC للهاتف.',
        'تأكيد فوري للدفع (إشارة خضراء) يقوم تلقائياً بفتح القفل أو تفعيل مأخذ الكهرباء.',
        'لوحة سفلية مقاومة للعوامل الجوية تضم مأخذ 220 فولت ومنافذ USB للشحن السريع.',
      ],
    },
  },
  {
    id: 'bike',
    preset: 'bike',
    viewMode: 'normal',
    Icon: Bike,
    fr: {
      tag: '04 · Vélo électrique',
      title: 'Baie Vélo Sécurisée : Arrivée, Verrouillage & Charge',
      summary:
        'Le cycliste entre naturellement en tenant le guidon et monte sur la rampe douce vers le rail de guidage. La mâchoire électromécanique verrouille la roue avant, il paie par NFC à la borne, branche le câble dédié puis suit sa charge — et retire son vélo librement une fois prêt.',
      highlights: [
        'Rampe à faible pente (1,24 m) assurant une montée fluide sans à-coups.',
        'Verrouillage Fail-Secure sur roue avant : reste fermé même en cas de coupure de courant.',
        'Câble de charge dédié et isolé sur la paroi intérieure, avec suivi sur téléphone.',
      ],
      actionLabel: 'Rejouer l’arrivée vélo',
    },
    ar: {
      tag: '04 · الدراجة الكهربائية',
      title: 'موقف الدراجة المؤمّن: الدخول، القفل والشحن',
      summary:
        'يدخل صاحب الدراجة ممسكاً بالمقود ويصعد بسلاسة عبر المنحدر الانسيابي إلى مسار التثبيت. يقوم القفل الكهروميكانيكي بتثبيت العجلة الأمامية تلقائياً، ثم يدفع عبر الهاتف عند الواجهة المركزية ويوصل كابل الشحن لبدء الشحن بأمان، وعند الانتهاء يفصل الكابل ويغادر.',
      highlights: [
        'منحدر طويل ولطيف (1.24 م) يسمح بصعود ونزول الدراجة بسلاسة تامة.',
        'قفل أمان مضاد للسرقة (Fail-Secure) يحافظ على الدراجة مغلقة حتى عند انقطاع التيار.',
        'كابل شحن مخصص ومعزول داخل الجدار الجانبي مع متابعة حالة الشحن عبر الهاتف.',
      ],
      actionLabel: 'إعادة عرض حركة الدراجة',
    },
  },
  {
    id: 'scooter',
    preset: 'scooter',
    viewMode: 'normal',
    Icon: Zap,
    fr: {
      tag: '05 · Trottinette électrique',
      title: 'Baie Trottinette : Maintien Automatique & Paiement Carte',
      summary:
        'Située côté droit pour éviter tout encombrement, la baie trottinette dispose de sa propre rampe douce et d’une pince automatisée qui stabilise la potence. L’usager règle par carte bancaire à la borne centrale, branche le connecteur de charge et repart librement à la fin.',
      highlights: [
        'Positionnée à plus de 1,60 m des autres usagers pour une circulation confortable.',
        'Pince de potence automatisée avec capteur de présence et ruban LED d’état.',
        'Vérification électrique avant mise sous tension et déverrouillage authentifié au départ.',
      ],
      actionLabel: 'Rejouer l’arrivée trottinette',
    },
    ar: {
      tag: '05 · السكوتر الكهربائي',
      title: 'موقف السكوتر: تثبيت تلقائي ودفع بالبطاقة البنكية',
      summary:
        'يقع في الجهة اليمنى بعيداً عن الازدحام، ويتميز بمنحدر سلس ومشبك آلي يثبت عمود السكوتر بإحكام. يتوجه المستعمل إلى الواجهة المركزية للدفع بالبطاقة البنكية، ثم يوصل كابل الشحن المخصص وعند اكتمال الشحن يفتح القفل ويغادر.',
      highlights: [
        'مساحة مستقلة ومريحة تفصل السكوتر عن بقية المستعملين بوضوح.',
        'مشبك تثبيت تلقائي مزود بحساس حضور وأشرطة إضاءة LED تبين حالة القفل والشحن.',
        'فحص كهربائي آمن قبل تمرير الطاقة وتحرير فوري للقفل بعد المصادقة عند المغادرة.',
      ],
      actionLabel: 'إعادة عرض حركة السكوتر',
    },
  },
  {
    id: 'laptop',
    preset: 'laptop',
    viewMode: 'normal',
    Icon: Laptop,
    fr: {
      tag: '06 · PC Portable 220 V',
      title: 'Poste de Travail Ombragé : Chargeur Personnel 220 V',
      summary:
        'Un espace dédié avec tabouret et tablette en chêne permet aux étudiants et télétravailleurs d’utiliser leur propre chargeur secteur. Après paiement par carte à la borne, l’usager branche son adaptateur dans la prise 220 V protégée, relie son ordinateur et travaille à l’ombre.',
      highlights: [
        'L’usager apporte et branche son propre chargeur secteur 220 V (aucun câble fixe encombrant).',
        'Prise Schuko 220 V pur sinus protégée par différentiel 30 mA et capot anti-pluie IP65.',
        'Positionné entre la baie vélo et la borne avec un dégagement généreux de chaque côté.',
      ],
      actionLabel: 'Rejouer le scénario PC',
    },
    ar: {
      tag: '06 · الحاسوب المحمول 220 فولت',
      title: 'مساحة عمل مظللة: شحن الحاسوب بشاحنك الشخصي',
      summary:
        'تضم المحطة مقعداً وطاولة خشبية أنيقة تتيح للطلبة والعاملين شحن حواسيبهم المحمولة باستخدام شاحنهم الشخصي. يضع المستعمل حاسوبه على الطاولة، يدفع بالبطاقة البنكية، يوصل شاحنه في مأخذ 220 فولت المحمي ثم يصله بحاسوبه ويعمل بكل راحة في الظل.',
      highlights: [
        'يستعمل المستخدم شاحنه الشخصي مباشرة في مأخذ 220 فولت القياسي بكل أمان.',
        'تيار نقي 220 فولت محمي بقاطع تفاضلي 30 ميلي أمبير وغطاء واقٍ من المطر والغبار.',
        'موقع مدروس يضمن راحة الجلوس وعدم التداخل مع مستعملي الدراجات أو الواجهة.',
      ],
      actionLabel: 'إعادة عرض حركة الحاسوب',
    },
  },
  {
    id: 'phone',
    preset: 'powerbank',
    viewMode: 'normal',
    Icon: BatteryCharging,
    fr: {
      tag: '07 · Téléphone & Power Banks',
      title: 'Deux Solutions Mobile : Prise USB Rapide & Casier Power Banks',
      summary:
        'Pour les smartphones, ECOCHARGE propose deux modes complémentaires : brancher son câble directement sur la prise USB rapide de la borne (paiement NFC), ou emprunter une Power Bank dans le casier sécurisé à 6 emplacements (paiement carte sur le casier) pour charger librement puis la restituer.',
      highlights: [
        'Mode 1 (Prise USB) : paiement NFC rapide à la borne et recharge USB-C / USB-A directe.',
        'Mode 2 (Casier 6 Power Banks) : badge carte sur le casier, ouverture de la porte vitrée, emprunt et restitution vérifiée.',
        'Permet de garder son téléphone en main tout en profitant de la place du quartier.',
      ],
      actionLabel: 'Voir l’emprunt Power Bank',
    },
    ar: {
      tag: '07 · الهاتف والبطاريات المحمولة',
      title: 'خياران لشحن الهاتف: منفذ USB وخزانة Power Banks',
      summary:
        'توفر المحطة طريقتين مرنتين لشحن الهواتف: الأولى عبر منفذ الشحن السريع USB الموجود بالواجهة المركزية بعد الدفع بـ NFC، والثانية عبر خزانة ذكية تضم 6 بطاريات محمولة (Power Banks) حيث يمرر المستعمل بطاقته على قارئ الخزانة، يفتح الباب الزجاجي، يستعير البطارية لشحن هاتفه بحرية ثم يعيدها عند الانتهاء.',
      highlights: [
        'الخيار 1 (منفذ USB): دفع سريع عبر NFC وتوصيل مباشر بكابل الهاتف في الواجهة.',
        'الخيار 2 (خزانة 6 Power Banks): دفع بالبطاقة، فتح الباب تلقائياً، استعارة البطارية وإرجاعها بعد الشحن.',
        'حرية كاملة في استخدام الهاتف أثناء الشحن داخل الساحة مع ضمان أمان واستمرارية الخدمة.',
      ],
      actionLabel: 'عرض استعارة Power Bank',
    },
  },
  {
    id: 'business',
    preset: 'overview',
    viewMode: 'normal',
    Icon: TrendingUp,
    fr: {
      tag: '08 · Modèle économique',
      title: 'Viabilité, Impact Écologique & Déploiement',
      summary:
        'ECOCHARGE combine utilité publique et rentabilité locale : un accès gratuit limité attire les usagers, tandis que les recharges rapides, la location de Power Banks, le stationnement sécurisé et l’affichage digital financent la maintenance et l’expansion du réseau.',
      highlights: [
        'Modèle mixte : recharge payante à la session (NFC / Carte), location Power Banks avec caution.',
        'Revenus complémentaires : affichage local sur l’écran central, sponsoring et partenariats campus/communes.',
        'Zéro émission à l’usage, énergie 100 % solaire et maintenance modulaire simplifiée.',
      ],
      actionLabel: 'Ouvrir le Dossier complet',
    },
    ar: {
      tag: '08 · النموذج الاقتصادي',
      title: 'الاستدامة المالية، الأثر البيئي وإمكانية التوسع',
      summary:
        'تجمع إيكوشارج بين الخدمة العمومية والجدوى الاقتصادية: حيث تتيح وصولاً مجانياً محدوداً لجذب المستعملين، بينما تغطي خدمات الشحن السريع، كراء البطاريات المحمولة، الركن المؤمّن والإشهار المحلي على الشاشة تكاليف الصيانة وتدعم التوسع.',
      highlights: [
        'نموذج دخل متنوع: شحن مدفوع بالجلسة (بطاقة / NFC) وكراء البطاريات المحمولة بضمان رقمي.',
        'مداخيل إضافية عبر الإعلانات المحلية على الشاشة المركزية والشراكات مع البلديات والجامعات.',
        'طاقة شمسية نظيفة 100% دون انبعاثات مع تصميم معياري سهل الصيانة والتطوير.',
      ],
      actionLabel: 'فتح الملف الأكاديمي الكامل',
    },
  },
];

export const StationExplainer: React.FC = () => {
  const {
    setPitchMode,
    setActivePreset,
    setViewMode,
    setShowDimensions,
    setActiveScenario,
    setShowBusinessModal,
    triggerBikeAnim,
    triggerScooterAnim,
    triggerLaptopAnim,
    triggerPhoneAnim,
  } = useStationStore();

  const [stepIdx, setStepIdx] = useState(0);
  const [expLang, setExpLang] = useState<ExplainerLang>('fr');
  const [autoPlay, setAutoPlay] = useState(false);
  const [voiceOn, setVoiceOn] = useState(false);

  const chapter = CHAPTERS[stepIdx] ?? CHAPTERS[0];
  const copy = chapter[expLang];
  const isRtl = expLang === 'ar';
  const Icon = chapter.Icon;

  const stopSpeech = useCallback(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }, []);

  // Synchronize 3D camera & view mode whenever chapter changes
  useEffect(() => {
    setActiveScenario('all');
    setActivePreset(chapter.preset);
    setViewMode(chapter.viewMode);
    setShowDimensions(Boolean(chapter.showDimensions));
  }, [chapter, setActivePreset, setActiveScenario, setShowDimensions, setViewMode]);

  // Optional Web Speech API Narration in French or Arabic
  useEffect(() => {
    stopSpeech();
    if (!voiceOn || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const text = `${copy.title}. ${copy.summary}`;
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = expLang === 'ar' ? 'ar-SA' : 'fr-FR';
    utter.rate = expLang === 'ar' ? 0.96 : 1.02;
    const voices = window.speechSynthesis.getVoices();
    const match = voices.find((v) =>
      v.lang.toLowerCase().startsWith(expLang === 'ar' ? 'ar' : 'fr')
    );
    if (match) utter.voice = match;
    window.speechSynthesis.speak(utter);
    return () => stopSpeech();
  }, [voiceOn, expLang, stepIdx, copy.title, copy.summary, stopSpeech]);

  // Auto-advance timer when Auto-Play is active
  useEffect(() => {
    if (!autoPlay) return;
    const id = window.setInterval(() => {
      setStepIdx((prev) => {
        if (prev >= CHAPTERS.length - 1) {
          setAutoPlay(false);
          return prev;
        }
        return prev + 1;
      });
    }, 10500);
    return () => window.clearInterval(id);
  }, [autoPlay]);

  // Clean up speech on unmount
  useEffect(() => () => stopSpeech(), [stopSpeech]);

  const handleClose = () => {
    stopSpeech();
    setPitchMode(false);
  };

  const handleChapterAction = () => {
    if (chapter.id === 'bike') {
      triggerBikeAnim('arrive');
      setActivePreset('bike');
    } else if (chapter.id === 'scooter') {
      triggerScooterAnim('arrive');
      setActivePreset('scooter');
    } else if (chapter.id === 'laptop') {
      triggerLaptopAnim('arrive');
      setActivePreset('laptop');
    } else if (chapter.id === 'phone') {
      triggerPhoneAnim('powerbank');
      setActivePreset('powerbank');
    } else if (chapter.id === 'business') {
      setShowBusinessModal(true);
    }
  };

  const goPrev = () => setStepIdx((i) => Math.max(0, i - 1));
  const goNext = () => setStepIdx((i) => Math.min(CHAPTERS.length - 1, i + 1));

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-5 z-30 flex justify-center px-4">
      <div
        dir={isRtl ? 'rtl' : 'ltr'}
        className="pointer-events-auto w-full max-w-2xl rounded-3xl bg-slate-950/90 backdrop-blur-xl border border-white/15 shadow-[0_24px_70px_rgba(0,0,0,0.62)] overflow-hidden"
      >
        {/* Top Compact Control Bar: Chapter Tag + FR/AR Toggle + Voice + Auto-Play + Close */}
        <div className="px-4 py-2.5 border-b border-white/10 flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center shrink-0">
              <Icon className="w-3.5 h-3.5 text-emerald-300" />
            </div>
            <span className="text-[11px] font-semibold tracking-wide text-emerald-300">
              {copy.tag}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            {/* Instant Français / العربية Switch */}
            <div className="bg-white/8 border border-white/10 rounded-full p-0.5 flex items-center">
              <button
                type="button"
                onClick={() => setExpLang('fr')}
                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition-all ${
                  expLang === 'fr'
                    ? 'bg-emerald-400 text-slate-950 shadow-sm'
                    : 'text-white/70 hover:text-white'
                }`}
              >
                Français
              </button>
              <button
                type="button"
                onClick={() => setExpLang('ar')}
                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition-all ${
                  expLang === 'ar'
                    ? 'bg-emerald-400 text-slate-950 shadow-sm'
                    : 'text-white/70 hover:text-white'
                }`}
              >
                العربية
              </button>
            </div>

            {/* Optional Voice Read-Aloud */}
            <button
              type="button"
              onClick={() => setVoiceOn((v) => !v)}
              title={expLang === 'ar' ? 'قراءة صوتية' : 'Narration vocale'}
              className={`p-1.5 rounded-full border transition-all ${
                voiceOn
                  ? 'bg-emerald-500/25 border-emerald-400/40 text-emerald-300'
                  : 'bg-white/5 border-white/10 text-white/65 hover:text-white'
              }`}
            >
              {voiceOn ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            </button>

            {/* Auto-Advance Guide Toggle */}
            <button
              type="button"
              onClick={() => setAutoPlay((a) => !a)}
              title={expLang === 'ar' ? 'تشغيل تلقائي' : 'Lecture automatique'}
              className={`px-2.5 py-1 rounded-full border text-[11px] font-medium flex items-center gap-1 transition-all ${
                autoPlay
                  ? 'bg-white text-slate-950 border-white font-semibold'
                  : 'bg-white/5 border-white/10 text-white/75 hover:text-white'
              }`}
            >
              {autoPlay ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3 fill-current" />}
              <span className="hidden sm:inline">
                {autoPlay
                  ? expLang === 'ar'
                    ? 'إيقاف'
                    : 'Pause'
                  : expLang === 'ar'
                    ? 'تلقائي'
                    : 'Auto'}
              </span>
            </button>

            {/* Close Explainer */}
            <button
              type="button"
              onClick={handleClose}
              title={expLang === 'ar' ? 'إغلاق' : 'Fermer'}
              className="p-1.5 rounded-full bg-white/5 hover:bg-white/15 text-white/70 hover:text-white transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Main Explainer Content */}
        <div className="px-5 py-3.5 space-y-2.5">
          <div className="flex items-start justify-between gap-3">
            <h2 className="text-sm sm:text-[15px] font-bold text-white leading-snug">
              {copy.title}
            </h2>
            {copy.actionLabel && (
              <button
                type="button"
                onClick={handleChapterAction}
                className="shrink-0 px-3 py-1 rounded-full bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/35 text-emerald-200 text-[11px] font-semibold flex items-center gap-1.5 transition-all"
              >
                {chapter.id === 'business' ? (
                  <BookOpen className="w-3 h-3" />
                ) : (
                  <RotateCcw className="w-3 h-3" />
                )}
                <span>{copy.actionLabel}</span>
              </button>
            )}
          </div>

          <p className="text-xs sm:text-[12.5px] text-slate-200/90 leading-relaxed">
            {copy.summary}
          </p>

          <ul className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
            {copy.highlights.map((item, idx) => (
              <li
                key={idx}
                className="rounded-xl bg-white/5 border border-white/10 px-2.5 py-2 text-[11px] text-slate-200 leading-snug"
              >
                {item}
              </li>
            ))}
          </ul>
        </div>

        {/* Bottom Chapter Dots + Prev / Next Navigation */}
        <div className="px-4 py-2.5 bg-white/[0.03] border-t border-white/10 flex items-center justify-between gap-3">
          <button
            type="button"
            disabled={stepIdx === 0}
            onClick={goPrev}
            className="px-3 py-1.5 rounded-full bg-white/8 hover:bg-white/15 disabled:opacity-35 disabled:cursor-not-allowed text-white text-xs font-medium flex items-center gap-1 transition-all"
          >
            {isRtl ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronLeft className="w-3.5 h-3.5" />}
            <span>{expLang === 'ar' ? 'السابق' : 'Précédent'}</span>
          </button>

          {/* Interactive Chapter Progress Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto">
            {CHAPTERS.map((ch, idx) => {
              const active = idx === stepIdx;
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => setStepIdx(idx)}
                  title={ch[expLang].title}
                  className={`h-2 rounded-full transition-all duration-300 ${
                    active
                      ? 'w-7 bg-emerald-400'
                      : 'w-2 bg-white/25 hover:bg-white/50'
                  }`}
                />
              );
            })}
          </div>

          <button
            type="button"
            disabled={stepIdx === CHAPTERS.length - 1}
            onClick={goNext}
            className="px-3.5 py-1.5 rounded-full bg-emerald-400 hover:bg-emerald-300 disabled:opacity-35 disabled:cursor-not-allowed text-slate-950 text-xs font-semibold flex items-center gap-1 transition-all"
          >
            <span>{expLang === 'ar' ? 'التالي' : 'Suivant'}</span>
            {isRtl ? <ChevronLeft className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>
    </div>
  );
};
