import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { CameraPresetId, HotspotId, Lang } from '../i18n/translations';
import { PhoneAnimMode, VehicleAnimMode } from '../utils/stationChoreographies';
import { soundFx } from '../utils/sound';

export interface AnimTrack<M extends string = VehicleAnimMode> {
  mode: M;
  runId: number;
  startedAt: number;
}

export type ViewMode = 'normal' | 'exploded' | 'xray';
export type VehicleType = 'bike' | 'scooter';
export type VehicleStage = 'empty' | 'detected' | 'locked' | 'charging' | 'authorized';
export type ScenarioId = 'none' | 'all' | 'bike' | 'scooter' | 'phone' | 'laptop';
export type QualityMode = 'eco' | 'balanced' | 'high';

export interface PitchStepSpec {
  id: string;
  preset: CameraPresetId;
  viewMode: ViewMode;
  showDimensions: boolean;
  showEnergyFlow: boolean;
  scenario: ScenarioId;
  title: { fr: string; en: string };
  badge: { fr: string; en: string };
  bullets: { fr: string[]; en: string[] };
}

export const PITCH_STEPS: PitchStepSpec[] = [
  {
    id: 'dimensions',
    preset: 'dimensions',
    viewMode: 'normal',
    showDimensions: true,
    showEnergyFlow: true,
    scenario: 'none',
    title: { fr: 'Présentation Générale & Périmètre Maquette', en: 'Overview & Conceptual Architecture' },
    badge: { fr: 'Étape 1 · Maquette & Gabarit', en: 'Step 1 · Concept & Footprint' },
    bullets: {
      fr: [
        'Station solaire multifonctionnelle (7,00 m × 2,80 m × 3,55 m) pour parcs, campus et gares.',
        'Regroupe 5 services : USB, prises 220 V, baies vélo & trottinette, casier Power Banks et écran central.',
        'Maquette conceptuelle : les puissances et capacités réelles sont dimensionnées selon le site.',
      ],
      en: [
        'Multifunctional solar hub (7.00 m × 2.80 m × 3.55 m) for campuses, parks, and transit plazas.',
        'Unifies 5 services: USB, 220V AC outlets, e-bike & e-scooter bays, Power Bank locker, and kiosk.',
        'Concept maquette: final ratings and autonomy are validated through site sizing & prototype trials.',
      ],
    },
  },
  {
    id: 'scooter',
    preset: 'scooterClose',
    viewMode: 'normal',
    showDimensions: false,
    showEnergyFlow: true,
    scenario: 'none',
    title: { fr: 'Recharge & Maintien Sécurisé Trottinette', en: 'E-Scooter Support & Charging' },
    badge: { fr: 'Étape 2 · Trottinette', en: 'Step 2 · E-Scooter' },
    bullets: {
      fr: [
        'Support physique sur rail LED (1,56 m) empêchant tout déplacement involontaire du véhicule.',
        'Verrouillage électromécanique Fail-Secure identifié par QR Code ou badge NFC.',
        'Raccordement exclusif avec le chargeur d’origine ou chargeur compatible (vérification électrique).',
      ],
      en: [
        'Physical docking rail (1.56 m) preventing involuntary movement with Fail-Secure clamping.',
        'User-linked QR Code / NFC identification controlling lock access and safe disconnect.',
        'Requires original or electrically compatible charger (verified prior to power delivery).',
      ],
    },
  },
  {
    id: 'bike',
    preset: 'bikeClose',
    viewMode: 'normal',
    showDimensions: false,
    showEnergyFlow: true,
    scenario: 'none',
    title: { fr: 'Zone Vélo Électrique & Verrouillage', en: 'Secured E-Bike Bay' },
    badge: { fr: 'Étape 3 · Vélo Électrique', en: 'Step 3 · E-Bike' },
    bullets: {
      fr: [
        'Maintien sécurisé de la roue avant dans un rail ancré avec protection anti-arrachement.',
        'Circuit de recharge vélos strictement séparé et protégé des sorties USB / 220 V.',
        'Recharge adaptée aux caractéristiques du véhicule et déverrouillage authentifié NFC/QR.',
      ],
      en: [
        'Front-wheel steel clamping rail preventing theft or involuntary tipping with anti-tamper alarm.',
        'Dedicated e-mobility charging circuit isolated from USB DC and 220V AC user outlets.',
        'Compatible-charger verification plus authenticated NFC / QR release after charge cutoff.',
      ],
    },
  },
  {
    id: 'circuit',
    preset: 'circuitClose',
    viewMode: 'xray',
    showDimensions: false,
    showEnergyFlow: true,
    scenario: 'none',
    title: { fr: 'Chaîne Énergétique (1→5) & Sécurité', en: '5-Stage Energy Chain & Protections' },
    badge: { fr: 'Étape 4 · Architecture & Sécurité', en: 'Step 4 · Power & Safety' },
    bullets: {
      fr: [
        '1. Panneaux PV → 2. Régulateur de charge → 3. Batteries (compartiment ventilé, accès maintenance).',
        '4. Distribution & protections : disjoncteurs, différentiel 30 mA, parafoudre, fusibles et mise à la terre.',
        '5. Circuits séparés et identifiés alimentant sorties USB DC, onduleur 220 V, baies et Power Banks.',
      ],
      en: [
        '1. PV Panels → 2. Charge Controller → 3. Storage Batteries (ventilated bay, maintenance-only lock).',
        '4. Protection bus: DIN breakers, RCD differential, surge arresters, fuses, and copper earthing.',
        '5. Isolated distribution feeding regulated USB DC, 220V inverter, e-mobility docks & locker.',
      ],
    },
  },
  {
    id: 'kiosk',
    preset: 'kioskClose',
    viewMode: 'normal',
    showDimensions: false,
    showEnergyFlow: true,
    scenario: 'all',
    title: { fr: 'Écran Central, Power Banks & Modèle Économique', en: 'Central Kiosk, Power Banks & Services' },
    badge: { fr: 'Étape 5 · Services & Viabilité', en: 'Step 5 · Services & Model' },
    bullets: {
      fr: [
        'Écran central : orientation, consignes de sécurité, disponibilité Power Banks et espace publicitaire local.',
        'Casier verrouillable de 6 Power Banks (emprunt NFC/QR, durée, caution et restitution vérifiée).',
        '6 leviers économiques mixtes (accès gratuit limité + services payants, location, pub & sponsoring).',
      ],
      en: [
        'Central screen: service guidance, safety rules, Power Bank stock, and local advertising slots.',
        'Lockable 6-slot Power Bank cabinet tracking borrow, duration, deposit, and return verification.',
        'Hybrid business model (limited free access + paid charging, locker rental, ads & sponsors).',
      ],
    },
  },
];

function detectDefaultQuality(): QualityMode {
  if (typeof window === 'undefined') return 'balanced';
  const cores = typeof navigator !== 'undefined' && navigator.hardwareConcurrency ? navigator.hardwareConcurrency : 8;
  const isMobile = window.innerWidth < 900 || /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
  return isMobile || cores <= 4 ? 'eco' : 'balanced';
}

export interface VehicleState {
  stage: VehicleStage;
  isParked: boolean;
  clampClosed: boolean;
  batteryPct: number;
  powerWatts: number;
  authMethod: 'nfc' | 'qr' | null;
}

export interface PowerBankSlot {
  id: string;
  index: number;
  status: 'available' | 'rented' | 'recharging';
  soc: number;
  rentedAt: number | null;
}

export interface AdCampaign {
  id: string;
  sponsor: string;
  categoryFr: string;
  categoryEn: string;
  headlineFr: string;
  headlineEn: string;
  sublineFr: string;
  sublineEn: string;
  ctaFr: string;
  ctaEn: string;
  badgeText: string;
  monthlyDzd: number;
  bgTop: string;
  bgBottom: string;
  accent: string;
  /** Optional user-uploaded poster image data URL — renders full-bleed on the 3D EcoMedia™ 75" screen! */
  imageDataUrl?: string;
}

export const INITIAL_AD_CAMPAIGNS: AdCampaign[] = [
  {
    id: 'mobilis-5g',
    sponsor: 'MOBILIS 5G GREEN',
    categoryFr: 'Télécoms & Ville Intelligente',
    categoryEn: 'Telecom & Smart City',
    headlineFr: 'La 5G Propulsée par le Soleil',
    headlineEn: '5G Powered by Algerian Sunshine',
    sublineFr: 'Forfaits Étudiants & Campus Connectés · Wi-Fi Gratuit autour des stations ECOCHARGE',
    sublineEn: 'Student & Smart-Campus Plans · Free Wi-Fi zone around ECOCHARGE solar hubs',
    ctaFr: 'Scannez · 10 Go Offerts',
    ctaEn: 'Scan · 10 GB Bonus',
    badgeText: 'PARTENAIRE OFFICIEL · 5G',
    monthlyDzd: 45000,
    bgTop: '#062c21',
    bgBottom: '#04131a',
    accent: '#22c55e',
  },
  {
    id: 'yassir-eco',
    sponsor: 'YASSIR EXPRESS ÉCO',
    categoryFr: 'Mobilité & Livraison Verte',
    categoryEn: 'Green Delivery & Mobility',
    headlineFr: 'Livraison 100 % Électrique',
    headlineEn: '100% Electric Neighborhood Delivery',
    sublineFr: 'Rechargez votre vélo ou trottinette sur ECOCHARGE · -30 % pour les livreurs partenaires',
    sublineEn: 'Charge your e-bike or scooter at ECOCHARGE · 30% off for partner couriers',
    ctaFr: 'Code : ECOSOLAIRE',
    ctaEn: 'Code: ECOSOLAR',
    badgeText: 'FLOTTE ZÉRO ÉMISSION',
    monthlyDzd: 38000,
    bgTop: '#2e1045',
    bgBottom: '#120822',
    accent: '#c084fc',
  },
  {
    id: 'ifri-nature',
    sponsor: 'IFRI · HYDRATATION PURE',
    categoryFr: 'Boissons & Éco-Recyclage',
    categoryEn: 'Beverages & Eco-Recycling',
    headlineFr: 'Fraîcheur des Sommets d’Algérie',
    headlineEn: 'Pure Freshness from Algerian Peaks',
    sublineFr: 'Bouteilles 100 % rPET recyclées · Déposez vos flacons dans la borne de tri à droite',
    sublineEn: '100% recycled rPET bottles · Drop empties in the smart sorting bin beside you',
    ctaFr: '+15 min Charge Offerte',
    ctaEn: '+15 min Free Charge',
    badgeText: '100 % RECYCLABLE',
    monthlyDzd: 32000,
    bgTop: '#082a45',
    bgBottom: '#041322',
    accent: '#38bdf8',
  },
  {
    id: 'badr-green',
    sponsor: 'FINANCE VERTE CAMPUS',
    categoryFr: 'Banque & Mobilité Étudiante',
    categoryEn: 'Banking & Student E-Mobility',
    headlineFr: 'Votre Vélo Électrique à 0 %',
    headlineEn: '0% Student E-Bike Micro-Loan',
    sublineFr: 'Payez vos recharges par Carte CIB, Edahabia, NFC ou Espèces directement sur la borne',
    sublineEn: 'Pay for charging with CIB, Edahabia, NFC, or Cash DZD right at the kiosk',
    ctaFr: 'Simuler en 2 min',
    ctaEn: 'Apply in 2 min',
    badgeText: 'ÉCO-MOBILITÉ ALGÉRIE',
    monthlyDzd: 35000,
    bgTop: '#2d2106',
    bgBottom: '#130e04',
    accent: '#f59e0b',
  },
];

interface StationContextValue {
  lang: Lang;
  setLang: (lang: Lang) => void;
  viewMode: ViewMode;
  setViewMode: (mode: ViewMode) => void;
  explodeAmount: number;
  setExplodeAmount: (val: number) => void;
  sunIntensity: number;
  setSunIntensity: (val: number) => void;
  showEnergyFlow: boolean;
  setShowEnergyFlow: (val: boolean) => void;
  showHotspots: boolean;
  setShowHotspots: (val: boolean) => void;
  showDimensions: boolean;
  setShowDimensions: (val: boolean) => void;
  pitchMode: boolean;
  setPitchMode: (val: boolean) => void;
  pitchStep: number;
  setPitchStep: (step: number) => void;
  nextPitchStep: () => void;
  prevPitchStep: () => void;
  activePreset: CameraPresetId;
  presetTick: number;
  setActivePreset: (preset: CameraPresetId) => void;
  selectedHotspot: HotspotId | null;
  setSelectedHotspot: (id: HotspotId | null) => void;
  showBusinessModal: boolean;
  setShowBusinessModal: (val: boolean) => void;
  showKioskModal: boolean;
  setShowKioskModal: (val: boolean) => void;
  showAdModal: boolean;
  setShowAdModal: (val: boolean) => void;
  adCampaigns: AdCampaign[];
  activeAdId: string;
  setActiveAdId: (id: string) => void;
  autoRotateAds: boolean;
  setAutoRotateAds: (val: boolean) => void;
  addOrReplaceAd: (campaign: AdCampaign) => void;
  cinematicMode: boolean;
  setCinematicMode: (val: boolean) => void;
  cinematicShot: number;
  setCinematicShot: (shot: number) => void;
  soundEnabled: boolean;
  setSoundEnabled: (val: boolean) => void;
  tourActive: boolean;
  setTourActive: (val: boolean) => void;
  toggleTour: () => void;
  activeScenario: ScenarioId;
  setActiveScenario: (scenario: ScenarioId) => void;
  lockerDoorOpen: boolean;
  setLockerDoorOpen: (val: boolean) => void;
  toggleLockerDoor: () => void;
  inspectingPowerBank: boolean;
  setInspectingPowerBank: (val: boolean) => void;
  powerBankExploded: boolean;
  setPowerBankExploded: (val: boolean) => void;
  bike: VehicleState;
  scooter: VehicleState;
  setVehicleStage: (vehicle: VehicleType, stage: VehicleStage) => void;
  toggleVehicleParked: (vehicle: VehicleType) => void;
  runAutoSequence: (vehicle: VehicleType) => void;
  triggerAuthUnlock: (vehicle: VehicleType, method: 'nfc' | 'qr') => void;
  powerOutage: boolean;
  togglePowerOutage: () => void;
  tamperAlarm: boolean;
  triggerTamperAlarm: () => void;
  maintenanceOverride: () => void;
  powerBanks: PowerBankSlot[];
  rentPowerBank: () => void;
  returnPowerBank: (id: string) => void;
  solarWatts: number;
  batterySoc: number;
  totalLoadWatts: number;
  powerSource: 'solar' | 'battery' | 'outage';
  qualityMode: QualityMode;
  setQualityMode: (mode: QualityMode) => void;
  bikeAnim: AnimTrack<VehicleAnimMode>;
  scooterAnim: AnimTrack<VehicleAnimMode>;
  laptopAnim: AnimTrack<VehicleAnimMode>;
  phoneAnim: AnimTrack<PhoneAnimMode>;
  powerBankAnim: { active: boolean; runId: number; startedAt: number };
  triggerBikeAnim: (mode: VehicleAnimMode) => void;
  triggerScooterAnim: (mode: VehicleAnimMode) => void;
  triggerLaptopAnim: (mode: VehicleAnimMode) => void;
  triggerPhoneAnim: (mode: PhoneAnimMode) => void;
  triggerPowerBankAnim: () => void;
  replayAllArrivals: () => void;
}

const StationContext = createContext<StationContextValue | null>(null);

const INITIAL_POWER_BANKS: PowerBankSlot[] = Array.from({ length: 6 }, (_, i) => ({
  id: `PB-0${i + 1}`,
  index: i,
  status: 'available',
  soc: i === 2 ? 96 : i === 4 ? 98 : 100,
  rentedAt: null,
}));

export const StationProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLang] = useState<Lang>('fr');
  const [viewMode, setViewModeState] = useState<ViewMode>('normal');
  const [explodeAmount, setExplodeAmountState] = useState<number>(0);
  const [sunIntensity, setSunIntensity] = useState<number>(82);
  const [showEnergyFlow, setShowEnergyFlow] = useState<boolean>(true);
  const [showHotspots, setShowHotspots] = useState<boolean>(false);
  const [showDimensions, setShowDimensions] = useState<boolean>(false);
  const [pitchMode, setPitchModeState] = useState<boolean>(false);
  const [pitchStep, setPitchStepState] = useState<number>(0);
  const [activePreset, setActivePresetState] = useState<CameraPresetId>('overview');
  const [presetTick, setPresetTick] = useState<number>(0);
  const setActivePreset = useCallback((preset: CameraPresetId) => {
    setActivePresetState(preset);
    setPresetTick((n) => n + 1);
  }, []);
  const [selectedHotspot, setSelectedHotspot] = useState<HotspotId | null>(null);
  const [showBusinessModal, setShowBusinessModal] = useState<boolean>(false);
  const [showKioskModal, setShowKioskModal] = useState<boolean>(false);
  const [showAdModal, setShowAdModal] = useState<boolean>(false);
  const [adCampaigns, setAdCampaigns] = useState<AdCampaign[]>(INITIAL_AD_CAMPAIGNS);
  const [activeAdId, setActiveAdId] = useState<string>(INITIAL_AD_CAMPAIGNS[0].id);
  const [autoRotateAds, setAutoRotateAds] = useState<boolean>(true);
  const [cinematicMode, setCinematicModeState] = useState<boolean>(false);
  const [cinematicShot, setCinematicShot] = useState<number>(0);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [tourActive, setTourActive] = useState<boolean>(false);
  const [activeScenario, setActiveScenarioState] = useState<ScenarioId>('all');
  const [lockerDoorOpen, setLockerDoorOpen] = useState<boolean>(false);
  const [inspectingPowerBank, setInspectingPowerBankState] = useState<boolean>(false);
  const [powerBankExploded, setPowerBankExploded] = useState<boolean>(false);

  const initNow = typeof performance !== 'undefined' ? performance.now() / 1000 : 0;
  const [bikeAnim, setBikeAnim] = useState<AnimTrack<VehicleAnimMode>>({
    mode: 'arrive',
    runId: 1,
    startedAt: initNow + 0.4,
  });
  const [scooterAnim, setScooterAnim] = useState<AnimTrack<VehicleAnimMode>>({
    mode: 'arrive',
    runId: 1,
    startedAt: initNow + 2.8,
  });
  const [laptopAnim, setLaptopAnim] = useState<AnimTrack<VehicleAnimMode>>({
    mode: 'arrive',
    runId: 1,
    startedAt: initNow + 2.2,
  });
  const [phoneAnim, setPhoneAnim] = useState<AnimTrack<PhoneAnimMode>>({
    mode: 'outlet',
    runId: 1,
    startedAt: initNow + 1.4,
  });
  const [powerBankAnim, setPowerBankAnim] = useState<{ active: boolean; runId: number; startedAt: number }>({
    active: false,
    runId: 0,
    startedAt: initNow,
  });

  const triggerBikeAnim = useCallback((mode: VehicleAnimMode) => {
    const now = performance.now() / 1000;
    setActiveScenarioState((prev) => (prev === 'none' || prev === 'scooter' || prev === 'phone' || prev === 'laptop' ? 'all' : prev));
    setBike((prev) => ({
      ...prev,
      isParked: true,
      clampClosed: mode === 'arrive',
      stage: mode === 'arrive' ? 'charging' : 'authorized',
    }));
    setBikeAnim((prev) => ({ mode, runId: prev.runId + 1, startedAt: now }));
  }, []);

  const triggerScooterAnim = useCallback((mode: VehicleAnimMode) => {
    const now = performance.now() / 1000;
    setActiveScenarioState((prev) => (prev === 'none' || prev === 'bike' || prev === 'phone' || prev === 'laptop' ? 'all' : prev));
    setScooter((prev) => ({
      ...prev,
      isParked: true,
      clampClosed: mode === 'arrive',
      stage: mode === 'arrive' ? 'charging' : 'authorized',
    }));
    setScooterAnim((prev) => ({ mode, runId: prev.runId + 1, startedAt: now }));
  }, []);

  const triggerLaptopAnim = useCallback((mode: VehicleAnimMode) => {
    const now = performance.now() / 1000;
    setActiveScenarioState((prev) => (prev === 'none' || prev === 'bike' || prev === 'scooter' || prev === 'phone' ? 'all' : prev));
    setLaptopAnim((prev) => ({ mode, runId: prev.runId + 1, startedAt: now }));
  }, []);

  const triggerPhoneAnim = useCallback((_mode: PhoneAnimMode) => {
    const now = performance.now() / 1000;
    setActiveScenarioState((prev) => (prev === 'none' || prev === 'bike' || prev === 'scooter' || prev === 'laptop' ? 'all' : prev));
    // Dedicated USB Phone user ALWAYS stays at the Kiosk USB side (never teleports to Power Bank!)
    setPhoneAnim((prev) => ({ mode: 'outlet', runId: prev.runId + 1, startedAt: now }));
  }, []);

  const triggerPowerBankAnim = useCallback(() => {
    const now = performance.now() / 1000;
    setActiveScenarioState('all');
    setPowerBankAnim((prev) => ({ active: true, runId: prev.runId + 1, startedAt: now }));
  }, []);

  const replayAllArrivals = useCallback(() => {
    const now = performance.now() / 1000;
    setActiveScenarioState('all');
    setBike((prev) => ({ ...prev, isParked: true, clampClosed: true, stage: 'charging' }));
    setScooter((prev) => ({ ...prev, isParked: true, clampClosed: true, stage: 'charging' }));
    // Staggered so each user walks cleanly to the Kiosk Payment Terminal one at a time without crowding!
    setBikeAnim((prev) => ({ mode: 'arrive', runId: prev.runId + 1, startedAt: now }));
    setPhoneAnim((prev) => ({ mode: 'outlet', runId: prev.runId + 1, startedAt: now + 0.6 }));
    setLaptopAnim((prev) => ({ mode: 'arrive', runId: prev.runId + 1, startedAt: now + 2.8 }));
    setScooterAnim((prev) => ({ mode: 'arrive', runId: prev.runId + 1, startedAt: now + 4.4 }));
  }, []);

  const [bike, setBike] = useState<VehicleState>({
    stage: 'charging',
    isParked: true,
    clampClosed: true,
    batteryPct: 68,
    powerWatts: 220,
    authMethod: null,
  });

  const [scooter, setScooter] = useState<VehicleState>({
    stage: 'locked',
    isParked: true,
    clampClosed: true,
    batteryPct: 84,
    powerWatts: 0,
    authMethod: null,
  });

  const [powerOutage, setPowerOutage] = useState<boolean>(false);
  const [tamperAlarm, setTamperAlarm] = useState<boolean>(false);
  const [powerBanks, setPowerBanks] = useState<PowerBankSlot[]>(INITIAL_POWER_BANKS);
  const [batterySoc, setBatterySoc] = useState<number>(87.4);
  const [qualityMode, setQualityMode] = useState<QualityMode>(detectDefaultQuality);

  const autoTimersRef = useRef<number[]>([]);

  const clearAutoTimers = useCallback(() => {
    autoTimersRef.current.forEach((t) => window.clearTimeout(t));
    autoTimersRef.current = [];
  }, []);

  const setViewMode = useCallback((mode: ViewMode) => {
    setViewModeState(mode);
    if (mode === 'exploded') {
      setExplodeAmountState(1);
    } else if (mode === 'normal') {
      setExplodeAmountState(0);
    } else if (mode === 'xray') {
      setExplodeAmountState(0);
    }
  }, []);

  const addOrReplaceAd = useCallback((campaign: AdCampaign) => {
    setAdCampaigns((prev) => {
      const idx = prev.findIndex((c) => c.id === campaign.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = campaign;
        return next;
      }
      return [campaign, ...prev];
    });
    setActiveAdId(campaign.id);
  }, []);

  // Programmatic DOOH ad rotation loop (every 8s when autoRotateAds is ON and ad studio modal is closed)
  useEffect(() => {
    if (!autoRotateAds || showAdModal || powerOutage || adCampaigns.length <= 1) return;
    const id = window.setInterval(() => {
      setActiveAdId((cur) => {
        const idx = adCampaigns.findIndex((c) => c.id === cur);
        const nextIdx = (idx + 1) % adCampaigns.length;
        return adCampaigns[nextIdx].id;
      });
    }, 8000);
    return () => window.clearInterval(id);
  }, [autoRotateAds, showAdModal, powerOutage, adCampaigns]);

  const setCinematicMode = useCallback(
    (enabled: boolean) => {
      setCinematicModeState(enabled);
      setTourActive(false);
      if (enabled) {
        setPitchModeState(false);
        setShowHotspots(false);
        setSelectedHotspot(null);
        setShowBusinessModal(false);
        setShowKioskModal(false);
        setShowAdModal(false);
        setActiveScenarioState('all');
      } else {
        setShowDimensions(false);
        setViewMode('normal');
        setActiveScenarioState('all');
        setActivePreset('overview');
      }
    },
    [setActivePreset, setViewMode]
  );

  const setExplodeAmount = useCallback((val: number) => {
    const clamped = Math.max(0, Math.min(1, val));
    setExplodeAmountState(clamped);
    if (clamped > 0.05) {
      setViewModeState('exploded');
    } else {
      setViewModeState((prev) => (prev === 'exploded' ? 'normal' : prev));
    }
  }, []);

  const updateVehicle = useCallback(
    (vehicle: VehicleType, updater: (prev: VehicleState) => VehicleState) => {
      if (vehicle === 'bike') setBike(updater);
      else setScooter(updater);
    },
    []
  );

  const setVehicleStage = useCallback(
    (vehicle: VehicleType, stage: VehicleStage) => {
      const maxW = vehicle === 'bike' ? 220 : 135;
      updateVehicle(vehicle, (prev) => {
        if (stage === 'empty') {
          return {
            ...prev,
            stage: 'empty',
            isParked: false,
            clampClosed: false,
            powerWatts: 0,
            authMethod: null,
          };
        }
        if (stage === 'detected') {
          soundFx.detect(soundEnabled);
          return {
            ...prev,
            stage: 'detected',
            isParked: true,
            clampClosed: false,
            powerWatts: 0,
            authMethod: null,
          };
        }
        if (stage === 'locked') {
          soundFx.lock(soundEnabled);
          return {
            ...prev,
            stage: 'locked',
            isParked: true,
            clampClosed: true,
            powerWatts: 0,
            authMethod: null,
          };
        }
        if (stage === 'charging') {
          return {
            ...prev,
            stage: 'charging',
            isParked: true,
            clampClosed: true,
            powerWatts: powerOutage ? 0 : maxW,
            authMethod: null,
          };
        }
        return prev;
      });
    },
    [powerOutage, soundEnabled, updateVehicle]
  );

  const triggerAuthUnlock = useCallback(
    (vehicle: VehicleType, method: 'nfc' | 'qr') => {
      if (powerOutage) {
        // Fail-secure: electronic unlock denied during power outage unless maintenance key used
        soundFx.alarmPulse(soundEnabled);
        return;
      }
      soundFx.nfcSuccess(soundEnabled);
      updateVehicle(vehicle, (prev) => ({
        ...prev,
        stage: 'authorized',
        isParked: true,
        clampClosed: false,
        powerWatts: 0,
        authMethod: method,
      }));
      const t = window.setTimeout(() => {
        updateVehicle(vehicle, (prev) =>
          prev.stage === 'authorized'
            ? {
                ...prev,
                stage: 'empty',
                isParked: false,
                clampClosed: false,
                powerWatts: 0,
                authMethod: null,
              }
            : prev
        );
      }, 2200);
      autoTimersRef.current.push(t);
    },
    [powerOutage, soundEnabled, updateVehicle]
  );

  const toggleVehicleParked = useCallback(
    (vehicle: VehicleType) => {
      const current = vehicle === 'bike' ? bike : scooter;
      if (current.isParked) {
        if (current.clampClosed && powerOutage) {
          soundFx.alarmPulse(soundEnabled);
          return;
        }
        setVehicleStage(vehicle, 'empty');
      } else {
        setVehicleStage(vehicle, 'detected');
      }
    },
    [bike, powerOutage, scooter, setVehicleStage, soundEnabled]
  );

  const runAutoSequence = useCallback(
    (vehicle: VehicleType) => {
      clearAutoTimers();
      setVehicleStage(vehicle, 'empty');
      autoTimersRef.current.push(
        window.setTimeout(() => setVehicleStage(vehicle, 'detected'), 450),
        window.setTimeout(() => setVehicleStage(vehicle, 'locked'), 1800),
        window.setTimeout(() => setVehicleStage(vehicle, 'charging'), 3100)
      );
    },
    [clearAutoTimers, setVehicleStage]
  );

  const togglePowerOutage = useCallback(() => {
    setPowerOutage((prev) => {
      const next = !prev;
      if (next) {
        soundFx.lock(soundEnabled);
        // Drop active charging power while keeping locks strictly closed (fail-secure)
        setBike((b) => ({ ...b, powerWatts: 0 }));
        setScooter((s) => ({ ...s, powerWatts: 0 }));
      } else {
        setBike((b) => (b.stage === 'charging' ? { ...b, powerWatts: 220 } : b));
        setScooter((s) => (s.stage === 'charging' ? { ...s, powerWatts: 135 } : s));
      }
      return next;
    });
  }, [soundEnabled]);

  const triggerTamperAlarm = useCallback(() => {
    setTamperAlarm(true);
    soundFx.alarmPulse(soundEnabled);
  }, [soundEnabled]);

  const maintenanceOverride = useCallback(() => {
    setTamperAlarm(false);
    soundFx.nfcSuccess(soundEnabled);
    setBike((b) => (b.isParked ? { ...b, clampClosed: false, stage: 'authorized', powerWatts: 0 } : b));
    setScooter((s) => (s.isParked ? { ...s, clampClosed: false, stage: 'authorized', powerWatts: 0 } : s));
  }, [soundEnabled]);

  const rentPowerBank = useCallback(() => {
    if (powerOutage) {
      soundFx.alarmPulse(soundEnabled);
      return;
    }
    setPowerBanks((prev) => {
      const idx = prev.findIndex((p) => p.status === 'available');
      if (idx === -1) return prev;
      soundFx.powerBankRelease(soundEnabled);
      const copy = [...prev];
      copy[idx] = {
        ...copy[idx],
        status: 'rented',
        rentedAt: Date.now(),
      };
      return copy;
    });
  }, [powerOutage, soundEnabled]);

  const returnPowerBank = useCallback(
    (id: string) => {
      soundFx.lock(soundEnabled);
      setPowerBanks((prev) =>
        prev.map((slot) => {
          if (slot.id !== id) return slot;
          const elapsedSec = slot.rentedAt ? Math.floor((Date.now() - slot.rentedAt) / 1000) : 10;
          const drained = Math.min(58, Math.max(12, Math.floor(elapsedSec * 1.6)));
          const returnedSoc = Math.max(22, slot.soc - drained);
          return {
            ...slot,
            status: returnedSoc >= 95 ? 'available' : 'recharging',
            soc: returnedSoc,
            rentedAt: null,
          };
        })
      );
    },
    [soundEnabled]
  );

  // Throttled 3s charging tick — skips state updates entirely when nothing is charging
  useEffect(() => {
    const id = window.setInterval(() => {
      if (powerOutage) return;
      setBike((b) =>
        b.stage === 'charging' && b.batteryPct < 100
          ? { ...b, batteryPct: Math.min(100, +(b.batteryPct + 1.0).toFixed(1)) }
          : b
      );
      setScooter((s) =>
        s.stage === 'charging' && s.batteryPct < 100
          ? { ...s, batteryPct: Math.min(100, +(s.batteryPct + 1.2).toFixed(1)) }
          : s
      );
      setPowerBanks((prev) => {
        if (!prev.some((p) => p.status === 'recharging')) return prev;
        return prev.map((pb) => {
          if (pb.status !== 'recharging') return pb;
          const nextSoc = Math.min(100, pb.soc + 6);
          return {
            ...pb,
            soc: nextSoc,
            status: nextSoc >= 100 ? 'available' : 'recharging',
          };
        });
      });
    }, 3000);
    return () => window.clearInterval(id);
  }, [powerOutage]);

  // Subtle alarm beep interval when tamperAlarm is active
  useEffect(() => {
    if (!tamperAlarm) return;
    const id = window.setInterval(() => {
      soundFx.alarmPulse(soundEnabled);
    }, 1600);
    return () => window.clearInterval(id);
  }, [tamperAlarm, soundEnabled]);

  const solarWatts = useMemo(() => {
    if (powerOutage) return 0;
    return Math.round((sunIntensity / 100) * 1480);
  }, [powerOutage, sunIntensity]);

  const totalLoadWatts = useMemo(() => {
    if (powerOutage) return 0;
    const bikeW = bike.stage === 'charging' ? bike.powerWatts : 0;
    const scooterW = scooter.stage === 'charging' ? scooter.powerWatts : 0;
    const pbRechargingW = powerBanks.filter((p) => p.status === 'recharging').length * 22;
    const baseKioskW = 38;
    return bikeW + scooterW + pbRechargingW + baseKioskW;
  }, [bike.powerWatts, bike.stage, powerBanks, powerOutage, scooter.powerWatts, scooter.stage]);

  // Adjust LiFePO4 bank SoC gently based on net energy balance (every 4s, skips if unchanged)
  useEffect(() => {
    const id = window.setInterval(() => {
      if (powerOutage) return;
      const netW = solarWatts - totalLoadWatts;
      setBatterySoc((prev) => {
        const delta = (netW / 4800) * 1.1;
        const next = Math.max(18, Math.min(100, +(prev + delta).toFixed(1)));
        return next === prev ? prev : next;
      });
    }, 4000);
    return () => window.clearInterval(id);
  }, [powerOutage, solarWatts, totalLoadWatts]);

  const toggleTour = useCallback(() => {
    setTourActive((prev) => !prev);
  }, []);

  const toggleLockerDoor = useCallback(() => {
    setLockerDoorOpen((prev) => !prev);
  }, []);

  const setInspectingPowerBank = useCallback(
    (val: boolean) => {
      setInspectingPowerBankState(val);
      if (val) {
        setLockerDoorOpen(true);
        setActivePreset('powerbankInspect');
        soundFx.powerBankRelease(soundEnabled);
      } else {
        setPowerBankExploded(false);
      }
    },
    [soundEnabled]
  );

  const setActiveScenario = useCallback(
    (scenario: ScenarioId) => {
      setActiveScenarioState(scenario);
      setTourActive(false);
      if (scenario === 'bike') {
        setActivePreset('bike');
        setVehicleStage('bike', 'charging');
      } else if (scenario === 'scooter') {
        setActivePreset('scooter');
        setVehicleStage('scooter', 'charging');
      } else if (scenario === 'phone') {
        setActivePreset('phone');
        soundFx.nfcSuccess(soundEnabled);
      } else if (scenario === 'laptop') {
        setActivePreset('laptop');
      } else {
        setActivePreset('overview');
      }
    },
    [setVehicleStage, soundEnabled]
  );

  // Guided Tour calm choreography cycling through presets & hotspots
  useEffect(() => {
    if (!tourActive) return;
    const sequence: Array<{ preset: CameraPresetId; hotspot: HotspotId | null; mode: ViewMode }> = [
      { preset: 'dimensions', hotspot: null, mode: 'normal' },
      { preset: 'scooterClose', hotspot: 'scooter', mode: 'normal' },
      { preset: 'bikeClose', hotspot: 'bike', mode: 'normal' },
      { preset: 'circuitClose', hotspot: 'electronics', mode: 'xray' },
      { preset: 'kioskClose', hotspot: 'kiosk', mode: 'normal' },
      { preset: 'overview', hotspot: null, mode: 'normal' },
    ];
    let idx = 0;
    const applyStep = (step: (typeof sequence)[number]) => {
      setActivePreset(step.preset);
      setSelectedHotspot(step.hotspot);
      setViewMode(step.mode);
      setShowDimensions(step.preset === 'dimensions');
    };
    applyStep(sequence[0]);
    const id = window.setInterval(() => {
      idx = (idx + 1) % sequence.length;
      applyStep(sequence[idx]);
      if (idx === sequence.length - 1) {
        setTourActive(false);
      }
    }, 7500);
    return () => window.clearInterval(id);
  }, [setViewMode, tourActive]);

  const applyPitchStep = useCallback(
    (rawIdx: number) => {
      const clamped = Math.max(0, Math.min(PITCH_STEPS.length - 1, rawIdx));
      const spec = PITCH_STEPS[clamped];
      setPitchStepState(clamped);
      setSelectedHotspot(null);
      setShowHotspots(false);
      setActivePreset(spec.preset);
      setViewMode(spec.viewMode);
      setShowDimensions(spec.showDimensions);
      setShowEnergyFlow(spec.showEnergyFlow);
      setActiveScenarioState(spec.scenario);
      if (spec.id === 'scooter') {
        setScooter((prev) => ({ ...prev, isParked: true, clampClosed: true, stage: 'charging', powerWatts: 180 }));
      } else if (spec.id === 'bike') {
        setBike((prev) => ({ ...prev, isParked: true, clampClosed: true, stage: 'charging', powerWatts: 220 }));
      } else if (spec.id === 'circuit') {
        setSunIntensity(95);
        setBike((prev) => ({ ...prev, isParked: true, clampClosed: true, stage: 'charging', powerWatts: 220 }));
        setScooter((prev) => ({ ...prev, isParked: true, clampClosed: true, stage: 'charging', powerWatts: 180 }));
      }
      soundFx.detect(soundEnabled);
    },
    [setViewMode, soundEnabled]
  );

  const setPitchMode = useCallback(
    (enabled: boolean) => {
      setPitchModeState(enabled);
      setTourActive(false);
      if (enabled) {
        setShowHotspots(false);
        setSelectedHotspot(null);
        setActiveScenarioState('all');
      } else {
        setShowDimensions(false);
        setViewMode('normal');
        setActiveScenarioState('all');
        setActivePreset('overview');
      }
    },
    [setViewMode]
  );

  const nextPitchStep = useCallback(() => {
    applyPitchStep(pitchStep + 1);
  }, [applyPitchStep, pitchStep]);

  const prevPitchStep = useCallback(() => {
    applyPitchStep(pitchStep - 1);
  }, [applyPitchStep, pitchStep]);

  const powerSource: 'solar' | 'battery' | 'outage' = powerOutage
    ? 'outage'
    : solarWatts >= totalLoadWatts
      ? 'solar'
      : 'battery';

  const value: StationContextValue = {
    lang,
    setLang,
    viewMode,
    setViewMode,
    explodeAmount,
    setExplodeAmount,
    sunIntensity,
    setSunIntensity,
    showEnergyFlow,
    setShowEnergyFlow,
    showHotspots,
    setShowHotspots,
    showDimensions,
    setShowDimensions,
    pitchMode,
    setPitchMode,
    pitchStep,
    setPitchStep: applyPitchStep,
    nextPitchStep,
    prevPitchStep,
    activePreset,
    presetTick,
    setActivePreset,
    selectedHotspot,
    setSelectedHotspot,
    showBusinessModal,
    setShowBusinessModal,
    showKioskModal,
    setShowKioskModal,
    showAdModal,
    setShowAdModal,
    adCampaigns,
    activeAdId,
    setActiveAdId,
    autoRotateAds,
    setAutoRotateAds,
    addOrReplaceAd,
    cinematicMode,
    setCinematicMode,
    cinematicShot,
    setCinematicShot,
    soundEnabled,
    setSoundEnabled,
    tourActive,
    setTourActive,
    toggleTour,
    activeScenario,
    setActiveScenario,
    lockerDoorOpen,
    setLockerDoorOpen,
    toggleLockerDoor,
    inspectingPowerBank,
    setInspectingPowerBank,
    powerBankExploded,
    setPowerBankExploded,
    bike,
    scooter,
    setVehicleStage,
    toggleVehicleParked,
    runAutoSequence,
    triggerAuthUnlock,
    powerOutage,
    togglePowerOutage,
    tamperAlarm,
    triggerTamperAlarm,
    maintenanceOverride,
    powerBanks,
    rentPowerBank,
    returnPowerBank,
    solarWatts,
    batterySoc,
    totalLoadWatts,
    powerSource,
    qualityMode,
    setQualityMode,
    bikeAnim,
    scooterAnim,
    laptopAnim,
    phoneAnim,
    powerBankAnim,
    triggerBikeAnim,
    triggerScooterAnim,
    triggerLaptopAnim,
    triggerPhoneAnim,
    triggerPowerBankAnim,
    replayAllArrivals,
  };

  return <StationContext.Provider value={value}>{children}</StationContext.Provider>;
};

export function useStationStore(): StationContextValue {
  const ctx = useContext(StationContext);
  if (!ctx) throw new Error('useStationStore must be used inside StationProvider');
  return ctx;
}
