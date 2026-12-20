import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BatteryCharging,
  Bike,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Cpu,
  CreditCard,
  Laptop,
  Maximize2,
  Minimize2,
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
  audioSlug: string;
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
    audioSlug: '01_overview',
    preset: 'overview',
    viewMode: 'normal',
    Icon: Sparkles,
    fr: {
      tag: '01 · Vue d’ensemble',
      title: 'Pavillon Solaire Autonome',
      summary:
        'Station multifonctionnelle 100 % solaire (9,20 m × 3,40 m) conçue pour les quartiers et campus algériens. Cinq zones bien séparées assurent une circulation fluide sans encombrement.',
      highlights: [
        '6 panneaux PV (2,4 kWc) : ombre et énergie propre.',
        'Rampes douces vélos/trottinettes & large promenade.',
        'Métal anodisé, bois de chêne et jardinières.',
      ],
    },
    ar: {
      tag: '01 · نظرة عامة',
      title: 'محطة شحن شمسية مستقلة',
      summary:
        'محطة شحن متعددة الخدمات تعمل بالطاقة الشمسية 100% (9.20 م × 3.40 م) للأحياء والجامعات الجزائرية، مع فصل 5 مناطق خدمة لراحة تامة دون ازدحام.',
      highlights: [
        '6 ألواح شمسية (2.4 كيلوواط) للظل والكهرباء النظيفة.',
        'منحدرات سلسة للدراجات والسكوتر وممر واسع.',
        'معدن مؤكسد وخشب بلوط وأحواض نباتات.',
      ],
    },
  },
  {
    id: 'solar',
    audioSlug: '02_solar',
    preset: 'circuitClose',
    viewMode: 'xray',
    Icon: Cpu,
    fr: {
      tag: '02 · Chaîne énergétique',
      title: 'Solaire, Batteries & Sécurité',
      summary:
        'Chaîne protégée en 5 étapes : 6 panneaux PV → régulateur MPPT → batteries ventilées (autonomie jour/nuit) → protections 30 mA & parafoudre → circuits séparés.',
      highlights: [
        'Stockage LiFePO4 sécurisé (accès maintenance seul).',
        'Disjoncteurs DIN, différentiel 30 mA et terre.',
        'Circuits isolés : USB, 220 V, mobilité & casier.',
      ],
    },
    ar: {
      tag: '02 · السلسلة الطاقوية',
      title: 'الطاقة الشمسية والحماية',
      summary:
        'سلسلة طاقوية محمية من 5 مراحل: الألواح الشمسية ← منظم MPPT ← بطاريات مهواة ليلاً ونهاراً ← حماية كهربائية شاملة ← دوائر توزيع مستقلة.',
      highlights: [
        'بطاريات تخزين آمنة ومخصصة للصيانة فقط.',
        'قواطع تفاضلية 30 ميلي أمبير ومانع صواعق.',
        'دوائر منفصلة للـ USB و220 فولت والدراجات.',
      ],
    },
  },
  {
    id: 'kiosk',
    audioSlug: '03_kiosk',
    preset: 'kiosk',
    viewMode: 'normal',
    Icon: CreditCard,
    fr: {
      tag: '03 · Borne & Paiement',
      title: 'Écran Central · Carte, NFC & Espèces',
      summary:
        'La borne affiche la production solaire en direct et intègre un terminal 3-en-1 : paiement par carte bancaire (Edahabia, CIB), par smartphone sans contact NFC, ou en espèces (billets et pièces en dinars avec rendu monnaie).',
      highlights: [
        'Accepteur d’espèces (billets & pièces DA) inclus pour tous.',
        'Fente carte bancaire Edahabia / CIB + lecteur NFC.',
        'Choix immédiat de l’appareil à charger (téléphone, PC, vélo, trottinette).',
      ],
      actionLabel: 'Tester Carte / NFC / Espèces',
    },
    ar: {
      tag: '03 · الواجهة والدفع',
      title: 'الشاشة والدفع: بطاقة، هاتف أو كاش',
      summary:
        'تعرض الواجهة الإنتاج الشمسي مباشرة وتدمج جهاز دفع ثلاثي الخيارات: بالبطاقة البنكية (الذهبية، CIB)، أو بتمرير الهاتف NFC، أو نقداً (كاش بالأوراق والقطع النقدية بالدينار الجزائري مع إرجاع الصرف).',
      highlights: [
        'خيار الدفع نقداً (كاش بالدينار) متاح للجميع بكل سهولة.',
        'فتحة للبطاقة البنكية الذهبية / CIB وقارئ NFC للهاتف.',
        'اختيار فوري للجهاز المراد شحنه: هاتف، حاسوب، دراجة أو سكوتر.',
      ],
      actionLabel: 'تجربة الدفع (كاش / بطاقة / NFC)',
    },
  },
  {
    id: 'bike',
    audioSlug: '04_bike',
    preset: 'bike',
    viewMode: 'normal',
    Icon: Bike,
    fr: {
      tag: '04 · Vélo électrique',
      title: 'Baie Vélo Sécurisée',
      summary:
        'Le cycliste monte par la rampe douce en tenant le guidon. La mâchoire verrouille la roue avant, il paie par NFC à la borne, branche son vélo puis repart librement une fois chargé.',
      highlights: [
        'Rampe douce (1,24 m) sans à-coups.',
        'Verrouillage Fail-Secure anti-vol sur roue avant.',
        'Câble dédié et suivi de charge sur smartphone.',
      ],
      actionLabel: 'Rejouer le vélo',
    },
    ar: {
      tag: '04 · الدراجة الكهربائية',
      title: 'موقف الدراجة المؤمّن',
      summary:
        'يصعد صاحب الدراجة عبر المنحدر السلس ممسكاً بالمقود، يُغلق القفل الآلي على العجلة الأمامية، يدفع بالهاتف في الواجهة ويوصل كابل الشحن، ثم يغادر بحرية عند الانتهاء.',
      highlights: [
        'منحدر طويل ولطيف (1.24 م) لحركة انسيابية.',
        'قفل أمان مضاد للسرقة حتى عند انقطاع التيار.',
        'كابل شحن معزول ومتابعة فورية على الهاتف.',
      ],
      actionLabel: 'إعادة عرض الدراجة',
    },
  },
  {
    id: 'scooter',
    audioSlug: '05_scooter',
    preset: 'scooter',
    viewMode: 'normal',
    Icon: Zap,
    fr: {
      tag: '05 · Trottinette',
      title: 'Baie Trottinette Électrique',
      summary:
        'Située côté droit bien à l’écart, elle dispose d’une rampe douce et d’une pince de potence automatique. Paiement par carte à la borne centrale puis recharge dédiée.',
      highlights: [
        'Zone dégagée loin des autres usagers.',
        'Pince automatisée avec capteur et LED d’état.',
        'Déverrouillage sécurisé au départ.',
      ],
      actionLabel: 'Rejouer la trottinette',
    },
    ar: {
      tag: '05 · السكوتر الكهربائي',
      title: 'موقف السكوتر المؤمّن',
      summary:
        'يقع في الجهة اليمنى بمساحة مريحة مع منحدر سلس ومشبك آلي لتثبيت عمود السكوتر. يتم الدفع بالبطاقة البنكية في الواجهة المركزية ثم توصيل الشاحن المخصص.',
      highlights: [
        'مساحة مستقلة بعيدة عن ازدحام المستعملين.',
        'مشبك تثبيت تلقائي مزود بحساس وأضواء LED.',
        'فتح آمن وفوري للقفل عند انتهاء الشحن.',
      ],
      actionLabel: 'إعادة عرض السكوتر',
    },
  },
  {
    id: 'laptop',
    audioSlug: '06_laptop',
    preset: 'laptop',
    viewMode: 'normal',
    Icon: Laptop,
    fr: {
      tag: '06 · PC Portable 220 V',
      title: 'Espace Travail & Chargeur Perso',
      summary:
        'Tabouret et tablette en chêne à l’ombre : l’usager paie par carte, branche son propre chargeur secteur sur la prise 220 V protégée puis relie son PC portable.',
      highlights: [
        'Utilisation de son propre chargeur 220 V.',
        'Onduleur pur sinus protégé par différentiel 30 mA.',
        'Poste calme avec dégagement généreux.',
      ],
      actionLabel: 'Rejouer le PC',
    },
    ar: {
      tag: '06 · الحاسوب المحمول',
      title: 'مساحة عمل 220 فولت',
      summary:
        'مقعد وطاولة خشبية في الظل: يدفع المستعمل بالبطاقة البنكية، يوصل شاحنه الشخصي مباشرة في مأخذ 220 فولت المحمي ثم يصله بحاسوبه ويعمل براحة.',
      highlights: [
        'استعمال الشاحن الشخصي مباشرة بكل أمان.',
        'تيار نقي 220 فولت محمي بقاطع 30 ميلي أمبير.',
        'جلسة هادئة ومريحة منفصلة عن بقية الممرات.',
      ],
      actionLabel: 'إعادة عرض الحاسوب',
    },
  },
  {
    id: 'phone',
    audioSlug: '07_phone',
    preset: 'powerbank',
    viewMode: 'normal',
    Icon: BatteryCharging,
    fr: {
      tag: '07 · Mobile & Power Banks',
      title: 'USB Rapide & Casier 6 Power Banks',
      summary:
        'Deux options pour smartphones : brancher son câble sur les ports USB de la borne (NFC), ou badger sa carte sur le casier pour emprunter une Power Bank et la restituer ensuite.',
      highlights: [
        'Ports USB rapides intégrés sur la borne.',
        'Casier vitré de 6 Power Banks avec caution carte.',
        'Emprunt libre sur la place puis restitution guidée.',
      ],
      actionLabel: 'Voir emprunt Power Bank',
    },
    ar: {
      tag: '07 · الهاتف والبطاريات',
      title: 'منافذ USB وخزانة Power Banks',
      summary:
        'خياران لشحن الهاتف: التوصيل المباشر بمنافذ USB السريعة في الواجهة (NFC)، أو تمرير البطاقة على الخزانة لاستعارة بطارية محمولة لشحن الهاتف بحرية ثم إرجاعها.',
      highlights: [
        'منافذ USB سريعة ومباشرة في الواجهة المركزية.',
        'خزانة ذكية تضم 6 بطاريات محمولة بباب زجاجي.',
        'استعارة مرنة داخل الساحة مع إرجاع سهل.',
      ],
      actionLabel: 'عرض استعارة Power Bank',
    },
  },
  {
    id: 'business',
    audioSlug: '08_business',
    preset: 'overview',
    viewMode: 'normal',
    Icon: TrendingUp,
    fr: {
      tag: '08 · Modèle économique',
      title: 'Viabilité, Paiement Inclusif & Impact',
      summary:
        'Un paiement 100 % inclusif (espèces en dinars, carte Edahabia/CIB et NFC) maximise l’adoption locale, tandis que la recharge rapide, les Power Banks et l’affichage financent la maintenance.',
      highlights: [
        'Paiement accessible à tous : cash (DA), carte et NFC.',
        'Affichage local et sponsoring municipal/campus.',
        '100 % solaire, zéro émission, maintenance simple.',
      ],
      actionLabel: 'Ouvrir le Dossier',
    },
    ar: {
      tag: '08 · النموذج الاقتصادي',
      title: 'الاستدامة والدفع الشامل للجميع',
      summary:
        'توفير الدفع نقداً (كاش) إلى جانب البطاقة البنكية وNFC يضمن استفادة الجميع، بينما تغطي خدمات الشحن السريع وكراء البطاريات والإشهار المحلي تكاليف الصيانة والتوسع.',
      highlights: [
        'دفع مرن وشامل: كاش بالدينار، بطاقة بنكية وهاتف NFC.',
        'إعلانات محلية وشراكات مع الجامعات والبلديات.',
        'طاقة شمسية نظيفة 100% وصيانة سهلة.',
      ],
      actionLabel: 'فتح الملف الأكاديمي',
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
    setShowKioskModal,
    setCinematicShot,
    triggerBikeAnim,
    triggerScooterAnim,
    triggerLaptopAnim,
    triggerPowerBankAnim,
  } = useStationStore();

  const [stepIdx, setStepIdx] = useState(0);
  const [expLang, setExpLang] = useState<ExplainerLang>('fr');
  const [autoPlay, setAutoPlay] = useState(true);
  const [voiceOn, setVoiceOn] = useState(true);
  const [minimized, setMinimized] = useState(false);
  const [audioProgress, setAudioProgress] = useState(0);
  const [isSpeaking, setIsSpeaking] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const autoAdvanceTimerRef = useRef<number | null>(null);

  const chapter = CHAPTERS[stepIdx] ?? CHAPTERS[0];
  const copy = chapter[expLang];
  const isRtl = expLang === 'ar';
  const Icon = chapter.Icon;
  // Automatically dock on the opposite side of the focused subject so the active zone is NEVER covered!
  const dockRight = chapter.id === 'bike' || chapter.id === 'laptop';
  const sidePosClass = dockRight ? 'right-4' : 'left-4';

  const stopAudio = useCallback(() => {
    if (autoAdvanceTimerRef.current !== null) {
      window.clearTimeout(autoAdvanceTimerRef.current);
      autoAdvanceTimerRef.current = null;
    }
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current.onended = null;
      audioRef.current.ontimeupdate = null;
      audioRef.current.onerror = null;
      audioRef.current = null;
    }
    setIsSpeaking(false);
    setAudioProgress(0);
  }, []);

  // Synchronize cinematic multi-shot camera director, view mode & live story actions per chapter!
  useEffect(() => {
    setActiveScenario('all');
    setCinematicShot(stepIdx);
    setActivePreset(chapter.preset);
    setViewMode(chapter.viewMode);
    setShowDimensions(Boolean(chapter.showDimensions));

    // Story-driven live scene choreography matching each narrated chapter
    if (chapter.id === 'bike') {
      triggerBikeAnim('arrive');
    } else if (chapter.id === 'scooter') {
      triggerScooterAnim('arrive');
    } else if (chapter.id === 'laptop') {
      triggerLaptopAnim('arrive');
    } else if (chapter.id === 'phone') {
      triggerPowerBankAnim();
    }
  }, [
    stepIdx,
    chapter,
    setActivePreset,
    setActiveScenario,
    setCinematicShot,
    setShowDimensions,
    setViewMode,
    triggerBikeAnim,
    triggerLaptopAnim,
    triggerPowerBankAnim,
    triggerScooterAnim,
  ]);

  // Play studio-quality neural narration MP3 (Gemini 3.8 Flash TTS Sulafat) for current language & chapter
  useEffect(() => {
    stopAudio();

    if (!voiceOn) {
      if (autoPlay && stepIdx < CHAPTERS.length - 1) {
        autoAdvanceTimerRef.current = window.setTimeout(() => {
          setStepIdx((prev) => Math.min(CHAPTERS.length - 1, prev + 1));
        }, 9000);
      }
      return () => stopAudio();
    }

    const url = `/audio/explainer/${expLang}_${chapter.audioSlug}.mp3`;
    const audio = new Audio(url);
    audio.preload = 'auto';
    audio.volume = 0.92;
    audioRef.current = audio;

    audio.ontimeupdate = () => {
      if (audio.duration && Number.isFinite(audio.duration)) {
        setAudioProgress(Math.min(1, audio.currentTime / audio.duration));
      }
    };

    audio.onplay = () => setIsSpeaking(true);
    audio.onpause = () => setIsSpeaking(false);

    audio.onended = () => {
      setIsSpeaking(false);
      setAudioProgress(1);
      if (autoPlay && stepIdx < CHAPTERS.length - 1) {
        autoAdvanceTimerRef.current = window.setTimeout(() => {
          setStepIdx((prev) => Math.min(CHAPTERS.length - 1, prev + 1));
        }, 1200);
      } else if (stepIdx >= CHAPTERS.length - 1) {
        setAutoPlay(false);
      }
    };

    audio.onerror = () => {
      setIsSpeaking(false);
    };

    audio.play().catch(() => {
      // Browser autoplay restriction fallback: user can tap volume button to start
      setIsSpeaking(false);
    });

    return () => stopAudio();
  }, [voiceOn, expLang, stepIdx, chapter.audioSlug, autoPlay, stopAudio]);

  useEffect(() => () => stopAudio(), [stopAudio]);

  const handleClose = () => {
    stopAudio();
    setPitchMode(false);
  };

  const handleChapterAction = () => {
    if (chapter.id === 'kiosk') {
      setShowKioskModal(true);
    } else if (chapter.id === 'bike') {
      triggerBikeAnim('arrive');
      setCinematicShot(3);
    } else if (chapter.id === 'scooter') {
      triggerScooterAnim('arrive');
      setCinematicShot(4);
    } else if (chapter.id === 'laptop') {
      triggerLaptopAnim('arrive');
      setCinematicShot(5);
    } else if (chapter.id === 'phone') {
      triggerPowerBankAnim();
      setCinematicShot(6);
    } else if (chapter.id === 'business') {
      setShowBusinessModal(true);
    }
  };

  const goPrev = () => setStepIdx((i) => Math.max(0, i - 1));
  const goNext = () => setStepIdx((i) => Math.min(CHAPTERS.length - 1, i + 1));

  // Ultra-compact collapsed pill in top-left corner (zero 3D scene obstruction!)
  if (minimized) {
    return (
      <div
        dir={isRtl ? 'rtl' : 'ltr'}
        className={`fixed ${sidePosClass} top-20 z-30 flex items-center gap-1.5 rounded-full bg-slate-950/90 backdrop-blur-xl border border-white/15 px-3 py-1.5 shadow-2xl transition-all duration-300`}
      >
        <span
          className={`w-2 h-2 rounded-full ${
            isSpeaking ? 'bg-emerald-400 animate-pulse' : 'bg-emerald-400/50'
          }`}
        />
        <span className="text-[11px] font-semibold text-white whitespace-nowrap max-w-[140px] truncate">
          {copy.tag}
        </span>
        <button
          type="button"
          onClick={() => setExpLang(expLang === 'fr' ? 'ar' : 'fr')}
          className="px-2 py-0.5 rounded-full bg-emerald-400/20 text-emerald-300 text-[10px] font-semibold hover:bg-emerald-400/30"
        >
          {expLang === 'fr' ? 'العربية' : 'FR'}
        </button>
        <button
          type="button"
          onClick={() => setVoiceOn((v) => !v)}
          className="p-1 rounded-full text-white/75 hover:text-white"
        >
          {voiceOn ? <Volume2 className="w-3.5 h-3.5 text-emerald-300" /> : <VolumeX className="w-3.5 h-3.5" />}
        </button>
        <button
          type="button"
          disabled={stepIdx === 0}
          onClick={goPrev}
          className="p-1 rounded-full text-white/75 hover:text-white disabled:opacity-30"
        >
          {isRtl ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronLeft className="w-3.5 h-3.5" />}
        </button>
        <button
          type="button"
          disabled={stepIdx === CHAPTERS.length - 1}
          onClick={goNext}
          className="p-1 rounded-full text-white/75 hover:text-white disabled:opacity-30"
        >
          {isRtl ? <ChevronLeft className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
        </button>
        <button
          type="button"
          onClick={() => setMinimized(false)}
          title={expLang === 'ar' ? 'توسيع' : 'Déplier'}
          className="p-1 rounded-full text-white/75 hover:text-white"
        >
          <Maximize2 className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={handleClose}
          className="p-1 rounded-full text-white/60 hover:text-white"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  }

  // Slim floating side card automatically docked opposite the active zone — NEVER hides what is happening!
  return (
    <aside
      dir={isRtl ? 'rtl' : 'ltr'}
      className={`fixed ${sidePosClass} top-20 z-30 w-[276px] sm:w-[296px] max-h-[calc(100vh-6.25rem)] rounded-2xl bg-slate-950/90 backdrop-blur-xl border border-white/15 shadow-[0_20px_50px_rgba(0,0,0,0.55)] flex flex-col overflow-hidden transition-all duration-300`}
      style={{ backgroundColor: 'rgba(6, 12, 20, 0.90)' }}
    >
      {/* Slim Header: FR/AR Toggle + Voice + Auto + Minimize + Close */}
      <div className="px-3 py-2 border-b border-white/10 flex items-center justify-between gap-1.5">
        <div className="bg-white/10 rounded-full p-0.5 flex items-center shrink-0">
          <button
            type="button"
            onClick={() => setExpLang('fr')}
            className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold transition-all ${
              expLang === 'fr' ? 'bg-emerald-400 text-slate-950' : 'text-white/70 hover:text-white'
            }`}
          >
            FR
          </button>
          <button
            type="button"
            onClick={() => setExpLang('ar')}
            className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold transition-all ${
              expLang === 'ar' ? 'bg-emerald-400 text-slate-950' : 'text-white/70 hover:text-white'
            }`}
          >
            العربية
          </button>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setVoiceOn((v) => !v)}
            title={expLang === 'ar' ? 'الصوت' : 'Voix'}
            className={`p-1.5 rounded-full transition-all ${
              voiceOn
                ? 'bg-emerald-500/20 text-emerald-300'
                : 'bg-white/5 text-white/55 hover:text-white'
            }`}
          >
            {voiceOn ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
          </button>

          <button
            type="button"
            onClick={() => setAutoPlay((a) => !a)}
            title={expLang === 'ar' ? 'تلقائي' : 'Auto'}
            className={`p-1.5 rounded-full transition-all ${
              autoPlay ? 'bg-white text-slate-950' : 'bg-white/5 text-white/65 hover:text-white'
            }`}
          >
            {autoPlay ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3 fill-current" />}
          </button>

          <button
            type="button"
            onClick={() => setMinimized(true)}
            title={expLang === 'ar' ? 'تصغير' : 'Réduire'}
            className="p-1.5 rounded-full bg-white/5 hover:bg-white/15 text-white/65 hover:text-white transition-colors"
          >
            <Minimize2 className="w-3 h-3" />
          </button>

          <button
            type="button"
            onClick={handleClose}
            title={expLang === 'ar' ? 'إغلاق' : 'Fermer'}
            className="p-1.5 rounded-full bg-white/5 hover:bg-white/15 text-white/65 hover:text-white transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Subtle Live Audio Progress Line */}
      <div className="h-[2px] w-full bg-white/10 overflow-hidden">
        <div
          className="h-full bg-emerald-400 transition-all duration-200"
          style={{ width: `${Math.round(audioProgress * 100)}%` }}
        />
      </div>

      {/* Compact Scrollable Explanation Body */}
      <div className="px-3.5 py-3 space-y-2.5 overflow-y-auto">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded-lg bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center shrink-0">
            <Icon className="w-3.5 h-3.5 text-emerald-300" />
          </div>
          <span className="text-[10.5px] font-semibold text-emerald-300">{copy.tag}</span>
          {isSpeaking && (
            <span className="ms-auto flex items-center gap-0.5" aria-hidden="true">
              <span className="w-0.5 h-2.5 bg-emerald-400 rounded-full animate-pulse" />
              <span className="w-0.5 h-3.5 bg-emerald-300 rounded-full animate-pulse" />
              <span className="w-0.5 h-2 bg-emerald-400 rounded-full animate-pulse" />
            </span>
          )}
        </div>

        <h2 className="text-[13.5px] font-bold text-white leading-snug">{copy.title}</h2>

        <p className="text-[11.5px] text-slate-200/90 leading-relaxed">{copy.summary}</p>

        <ul className="space-y-1.5 pt-0.5">
          {copy.highlights.map((item, idx) => (
            <li
              key={idx}
              className="flex items-start gap-2 text-[11px] text-slate-300 leading-snug"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 mt-1.5 shrink-0" />
              <span>{item}</span>
            </li>
          ))}
        </ul>

        {copy.actionLabel && (
          <button
            type="button"
            onClick={handleChapterAction}
            className="w-full py-1.5 px-3 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/35 text-emerald-200 text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-all"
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

      {/* Compact Footer Navigation */}
      <div className="px-3 py-2 bg-white/5 border-t border-white/10 flex items-center justify-between gap-2">
        <button
          type="button"
          disabled={stepIdx === 0}
          onClick={goPrev}
          className="px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-30 disabled:cursor-not-allowed text-white text-[11px] font-medium flex items-center gap-0.5 transition-all"
        >
          {isRtl ? <ChevronRight className="w-3 h-3" /> : <ChevronLeft className="w-3 h-3" />}
          <span>{expLang === 'ar' ? 'السابق' : 'Préc.'}</span>
        </button>

        <div className="flex items-center gap-1">
          {CHAPTERS.map((ch, idx) => (
            <button
              key={ch.id}
              type="button"
              onClick={() => setStepIdx(idx)}
              title={ch[expLang].title}
              className={`h-1.5 rounded-full transition-all duration-300 ${
                idx === stepIdx ? 'w-4 bg-emerald-400' : 'w-1.5 bg-white/25 hover:bg-white/50'
              }`}
            />
          ))}
        </div>

        <button
          type="button"
          disabled={stepIdx === CHAPTERS.length - 1}
          onClick={goNext}
          className="px-2.5 py-1 rounded-full bg-emerald-400 hover:bg-emerald-300 disabled:opacity-30 disabled:cursor-not-allowed text-slate-950 text-[11px] font-semibold flex items-center gap-0.5 transition-all"
        >
          <span>{expLang === 'ar' ? 'التالي' : 'Suiv.'}</span>
          {isRtl ? <ChevronLeft className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
        </button>
      </div>
    </aside>
  );
};
