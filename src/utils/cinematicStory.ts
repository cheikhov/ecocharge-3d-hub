import React from 'react';
import {
  BatteryCharging,
  Bike,
  Cpu,
  CreditCard,
  Laptop,
  MonitorPlay,
  Sparkles,
  TrendingUp,
  Zap,
} from 'lucide-react';
import { CameraPresetId } from '../i18n/translations';
import { ViewMode } from '../store/useStationStore';

export type ExplainerLang = 'fr' | 'ar';

export interface StoryChapter {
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
    subtitle: string;
    highlights: string[];
    actionLabel?: string;
  };
  ar: {
    tag: string;
    title: string;
    summary: string;
    subtitle: string;
    highlights: string[];
    actionLabel?: string;
  };
}

export const STORY_CHAPTERS: StoryChapter[] = [
  {
    id: 'overview',
    audioSlug: '01_overview',
    preset: 'overview',
    viewMode: 'normal',
    Icon: Sparkles,
    fr: {
      tag: '01 · Vue d’ensemble',
      title: 'Pavillon Solaire Urbain Autonome',
      summary:
        'Hub multifonctionnel 100 % solaire (9,20 m × 3,40 m) conçu pour les quartiers, campus et places algériennes, réunissant 5 services de recharge et le totem EcoMedia™ sous un même toit ombragé.',
      subtitle:
        'Pavillon solaire autonome de 9,20 m réunissant 5 services de recharge et le totem publicitaire EcoMedia™ au cœur d’un quartier algérien.',
      highlights: [
        '6 panneaux PV (2,4 kWc) : ombre et énergie propre.',
        'Escaliers en pierre naturelle & rampes douces dédiées.',
        'Circulation fluide et aérée sans aucun encombrement.',
      ],
    },
    ar: {
      tag: '01 · نظرة عامة',
      title: 'منصة شحن شمسية حضرية مستقلة',
      summary:
        'منصة شحن متعددة الخدمات تعمل بالطاقة الشمسية 100% (9.20 م × 3.40 م) للأحياء والجامعات الجزائرية، تجمع 5 خدمات شحن مع شاشة إيكو ميديا الإعلانية تحت سقف مظلل.',
      subtitle:
        'منصة شمسية مستقلة بعرض 9.20 متر تجمع خمس خدمات شحن أساسية وشاشة إيكو ميديا الذكية في قلب الأحياء الجزائرية.',
      highlights: [
        '6 ألواح شمسية (2.4 كيلوواط) للظل والكهرباء النظيفة.',
        'سلالم حجرية طبيعية ومنحدرات سلسة للدراجات والسكوتر.',
        'تصميم واسع ومريح يضمن حركة انسيابية للجميع.',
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
      title: 'Toiture Solaire, Batteries & Câblage Souterrain',
      summary:
        'Chaîne protégée en 5 étapes : 6 panneaux PV → régulateur MPPT → parc batteries LiFePO4 ventilé → protections 30 mA & parafoudre → distribution souterraine isolée.',
      subtitle:
        'Production solaire 2,4 kWc, stockage LiFePO4 jour et nuit, protections 30 mA et distribution électrique entièrement enterrée dans le socle.',
      highlights: [
        'Stockage LiFePO4 sécurisé (autonomie jour & nuit).',
        'Câbles haute sécurité intégrés sous la dalle béton.',
        'Disjoncteurs DIN, différentiel 30 mA et parafoudre.',
      ],
    },
    ar: {
      tag: '02 · السلسلة الطاقوية',
      title: 'الطاقة الشمسية والتوصيلات الأرضية',
      summary:
        'سلسلة طاقوية محمية من 5 مراحل: الألواح الشمسية ← منظم MPPT ← بطاريات مهواة ليلاً ونهاراً ← قواطع حماية 30 ميلي أمبير ← توصيلات أرضية معزولة داخل القاعدة.',
      subtitle:
        'ستة ألواح شمسية ومنظم شحن ذكي وبطاريات آمنة مع تمديدات كهربائية مخفية تحت الأرض وحماية تفاضلية شاملة.',
      highlights: [
        'بطاريات تخزين آمنة لضمان العمل ليلاً ونهاراً.',
        'توصيلات كهربائية مخفية بالكامل تحت الأرض.',
        'قواطع تفاضلية 30 ميلي أمبير ومانع صواعق.',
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
      title: 'Terminal 3-en-1 : Espèces (DA), Carte & NFC',
      summary:
        'La borne tactile affiche la production solaire en direct et intègre un paiement 100 % inclusif : espèces en dinars (billets/pièces avec rendu monnaie), carte Edahabia/CIB, ou smartphone NFC.',
      subtitle:
        'Borne centrale interactive avec paiement inclusif 3-en-1 : espèces en dinars avec rendu monnaie, cartes Edahabia / CIB et sans contact NFC.',
      highlights: [
        'Accepteur d’espèces en dinars (billets & pièces) inclus.',
        'Lecteur carte bancaire Edahabia / CIB + paiement NFC.',
        'Sélection immédiate de l’appareil à recharger.',
      ],
      actionLabel: 'Tester Carte / NFC / Espèces',
    },
    ar: {
      tag: '03 · الواجهة والدفع',
      title: 'جهاز دفع ثلاثي: كاش (دج)، بطاقة أو NFC',
      summary:
        'تعرض الواجهة الإنتاج الشمسي مباشرة وتوفر 3 طرق دفع شاملة: الدفع نقداً (كاش بالدينار الجزائري مع إرجاع الصرف)، أو بالبطاقة الذهبية وCIB، أو عبر الهاتف NFC.',
      subtitle:
        'واجهة تفاعلية تدعم الدفع نقداً بالدينار الجزائري مع إرجاع الصرف، والبطاقة الذهبية وCIB، والدفع اللاتلامسي عبر الهاتف.',
      highlights: [
        'دفع نقدي (كاش بالأوراق والقطع النقدية) متاح للجميع.',
        'قارئ البطاقة الذهبية وCIB وتقنية الدفع اللاتلامسي.',
        'اختيار فوري للجهاز المراد شحنه بلمسة واحدة.',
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
      title: 'Baie Vélo Sécurisée & Branchement Manuel',
      summary:
        'Le cycliste monte sur l’allée en pierre naturelle, engage sa roue avant dans le verrou automatique anti-vol, paie par NFC puis se penche pour brancher manuellement le câble sur sa batterie.',
      subtitle:
        'Montée fluide sur rampe dédiée, verrouillage automatique anti-vol de la roue avant et branchement manuel direct sur la batterie du vélo.',
      highlights: [
        'Rampe douce doublée d’une allée piétonne en pierre.',
        'Verrouillage électromécanique Fail-Secure anti-vol.',
        'Prise en main réelle du connecteur de charge dédié.',
      ],
      actionLabel: 'Rejouer le vélo',
    },
    ar: {
      tag: '04 · الدراجة الكهربائية',
      title: 'موقف الدراجة المؤمّن والتوصيل اليدوي',
      summary:
        'يصعد صاحب الدراجة عبر الممر الحجري المخصص، فيغلق القفل الآلي على العجلة الأمامية، وبعد الدفع ينحني ليوصل مقبس الشحن بيده مباشرة في بطارية الدراجة.',
      subtitle:
        'صعود سلس عبر المنحدر المخصص، قفل كهروميكانيكي مضاد للسرقة، وتوصيل يدوي مباشر لكابل الشحن في بطارية الدراجة.',
      highlights: [
        'منحدر مزدوج يضم ممراً حجرياً مريحاً للمشاة.',
        'قفل أمان Fail-Secure يبقى مغلقاً حتى عند انقطاع التيار.',
        'توصيل يدوي واقعي ومتابعة فورية على الهاتف.',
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
      title: 'Baie Trottinette Électrique Indépendante',
      summary:
        'Située côté droit bien dégagée, elle bloque automatiquement la potence. Après paiement par carte à la borne, l’usagère saisit la prise en main et la branche sur sa trottinette.',
      subtitle:
        'Baie trottinette sécurisée sur l’aile droite avec pince automatique de potence, paiement par carte et branchement manuel du connecteur.',
      highlights: [
        'Espace indépendant sans croisement avec les piétons.',
        'Pince automatisée avec capteur optique et LED d’état.',
        'Branchement manuel fluide et déverrouillage sécurisé.',
      ],
      actionLabel: 'Rejouer la trottinette',
    },
    ar: {
      tag: '05 · السكوتر الكهربائي',
      title: 'موقف السكوتر الكهربائي المستقل',
      summary:
        'يقع في الجناح الأيمن بمساحة مستقلة مع مشبك آلي لتثبيت عمود السكوتر، وبعد الدفع بالبطاقة البنكية تمسك المستعملة القابس بيدها لتوصيله مباشرة بالسكوتر.',
      subtitle:
        'موقف مستقل للسكوتر الكهربائي مزود بمشبك تثبيت آلي للعمود وتوصيل يدوي آمن للشاحن المخصص.',
      highlights: [
        'منطقة مستقلة تماماً بعيدة عن حركة المشاة.',
        'مشبك تثبيت تلقائي مزود بحساس وأضواء حالة.',
        'توصيل وفصل يدوي سلس ومؤمّن.',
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
      title: 'Espace Travail Ombragé & Prise 220 V',
      summary:
        'Tablette et assise en chêne à l’ombre : l’usager règle en espèces (dinars), s’abaisse pour brancher son propre chargeur dans la prise 220 V protégée puis connecte son ordinateur.',
      subtitle:
        'Poste de travail ombragé en chêne : paiement en espèces en dinars et branchement manuel de son propre chargeur secteur 220 volts.',
      highlights: [
        'Paiement en espèces (DA) et usage de son propre chargeur.',
        'Onduleur pur sinus 220 V protégé par différentiel 30 mA.',
        'Emplacement en retrait laissant la promenade libre.',
      ],
      actionLabel: 'Rejouer le PC',
    },
    ar: {
      tag: '06 · الحاسوب المحمول',
      title: 'مساحة عمل مظللة ومأخذ 220 فولت',
      summary:
        'طاولة ومقعد خشبي في الظل: يدفع المستعمل نقداً بالدينار الجزائري، ثم ينحني ليوصل شاحنه الشخصي بيده في مأخذ 220 فولت المحمي ويصله بحاسوبه.',
      subtitle:
        'مساحة عمل هادئة في الظل تتيح الدفع نقداً وتوصيل الشاحن الشخصي مباشرة في مأخذ 220 فولت المحمي.',
      highlights: [
        'دفع نقدي مريح واستعمال الشاحن الشخصي مباشرة.',
        'تيار نقي 220 فولت محمي بقاطع تفاضلي 30 ميلي أمبير.',
        'موقع مريح يترك الممر الأمامي مفتوحاً بالكامل.',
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
      title: 'Ports USB Rapides & Casier 6 Power Banks',
      summary:
        'Branchement manuel de son câble USB sur la borne centrale (NFC), ou ouverture automatique du casier vitré par carte pour emprunter une Power Bank et la restituer après usage.',
      subtitle:
        'Double solution mobile : ports USB rapides en façade ou emprunt libre d’une batterie portable depuis le casier vitré intelligent.',
      highlights: [
        'Insertion manuelle directe sur les ports USB rapides.',
        'Casier intelligent de 6 Power Banks à ouverture large.',
        'Recharge en mobilité sur la place puis retour guidé.',
      ],
      actionLabel: 'Voir emprunt Power Bank',
    },
    ar: {
      tag: '07 · الهاتف والبطاريات',
      title: 'منافذ USB السريعة وخزانة Power Banks',
      summary:
        'توصيل يدوي مباشر بمنافذ USB السريعة في الواجهة، أو تمرير البطاقة لفتح الخزانة الزجاجية واستعارة بطارية محمولة للتجول بحرية ثم إرجاعها.',
      subtitle:
        'خياران للهواتف الذكية: منافذ شحن سريع مباشرة أو استعارة بطارية محمولة من الخزانة الذكية ذات الست وحدات.',
      highlights: [
        'توصيل يدوي مباشر بمنافذ الشحن السريع USB.',
        'خزانة ذكية بباب زجاجي يفتح تلقائياً لـ 6 بطاريات.',
        'حرية التجول أثناء الشحن مع استرجاع سهل وآمن.',
      ],
      actionLabel: 'عرض استعارة Power Bank',
    },
  },
  {
    id: 'ecomedia',
    audioSlug: '08_ecomedia',
    preset: 'ecomedia',
    viewMode: 'normal',
    Icon: MonitorPlay,
    fr: {
      tag: '08 · EcoMedia™ & Pubs',
      title: 'Totem DOOH 75" & Hébergement Cloud-Edge 4G',
      summary:
        'Placé sur l’aile droite sans encombrer les passages, le totem solaire EcoMedia™ diffuse des campagnes hébergées sur Cloud CDN, synchronisées en 4G LTE et stockées sur SSD local 32 Go — remplaçables en un clic.',
      subtitle:
        'Totem publicitaire solaire EcoMedia™ 75" : hébergement Cloud 4G avec cache SSD local 32 Go et remplacement instantané des affiches pour générer des revenus mensuels.',
      highlights: [
        'Hébergement EcoMedia Cloud + Sync 4G LTE + Cache SSD 32 Go.',
        'Remplacement ou import d’affiche PNG/JPG en direct en 1 clic.',
        'Génère ~150 000 DA/mois (4 annonceurs) autofinançant le hub solaire.',
      ],
      actionLabel: 'Remplacer / Gérer les Pubs',
    },
    ar: {
      tag: '08 · إيكو ميديا والإعلانات',
      title: 'شاشة إيكو ميديا 75" والاستضافة السحابية 4G',
      summary:
        'تنتصب شاشة إيكو ميديا الشمسية على الجناح الأيمن دون أي إعاقة للممرات، وتُستضاف الإعلانات سحابياً مع تحديث عن بُعد عبر الجيل الرابع وتخزين محلي SSD يعمل 24/7 وإمكانية استبدال الإعلان بضغطة زر.',
      subtitle:
        'منصة إيكو ميديا الإعلانية الشمسية: استضافة سحابية عبر الجيل الرابع مع تخزين محلي ذكي واستبدال فوري للإعلانات لتوليد عائد شهري مستمر.',
      highlights: [
        'استضافة سحابية آمنة + مزامنة 4G LTE + ذاكرة محلية 32GB.',
        'استبدال الإعلان أو رفع صورة جديدة مباشرة بضغطة زر.',
        'توليد حوالي 150,000 دج شهرياً لتمويل صيانة وتشغيل المنصة الشمسية.',
      ],
      actionLabel: 'استبدال وإدارة الإعلانات',
    },
  },
  {
    id: 'business',
    audioSlug: '09_business',
    preset: 'overview',
    viewMode: 'normal',
    Icon: TrendingUp,
    fr: {
      tag: '09 · Modèle économique',
      title: 'Rentabilité Durable, Paiement Inclusif & Impact',
      summary:
        'L’alliance du paiement inclusif (espèces DA, carte et NFC), des 5 services de recharge et des revenus récurrents d’EcoMedia™ assure la rentabilité et le déploiement rapide dans les villes algériennes.',
      subtitle:
        'Un modèle autonome et rentable : les revenus publicitaires EcoMedia™ et le paiement inclusif financent la maintenance et démocratisent l’énergie propre.',
      highlights: [
        'Paiement universel : espèces (DA), Edahabia/CIB et NFC.',
        'Revenus récurrents : recharge + Power Banks + régie EcoMedia™.',
        '100 % solaire, zéro émission, prêt pour campus & communes.',
      ],
      actionLabel: 'Ouvrir le Dossier Financier',
    },
    ar: {
      tag: '09 · النموذج الاقتصادي',
      title: 'الربحية المستدامة والدفع الشامل',
      summary:
        'الجمع بين الدفع الشامل (كاش بالدينار، بطاقة وهاتف)، وخدمات الشحن الخمس، وعائدات منصة إيكو ميديا الإعلانية يضمن ربحية مستدامة وتوسعاً سريعاً في المدن والجامعات الجزائرية.',
      subtitle:
        'نموذج اقتصادي متكامل ومربح تجمع فيه عائدات إعلانات إيكو ميديا وخدمات الشحن الشاملة بين الاستدامة المالية والطاقة النظيفة.',
      highlights: [
        'دفع متاح للجميع: كاش بالدينار، البطاقة الذهبية/CIB وNFC.',
        'مداخيل متنوعة: الشحن السريع + البطاريات + إعلانات إيكو ميديا.',
        'طاقة شمسية 100% وصفر انبعاثات لمدن جزائرية ذكية.',
      ],
      actionLabel: 'فتح الملف الاقتصادي',
    },
  },
];
