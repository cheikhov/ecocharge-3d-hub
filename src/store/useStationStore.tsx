import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { CameraPresetId, HotspotId, Lang } from '../i18n/translations';
import { soundFx } from '../utils/sound';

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
    title: { fr: 'Architecture & Dimensions', en: 'Architecture & Dimensions' },
    badge: { fr: 'Étape 1 · Gabarit', en: 'Step 1 · Footprint' },
    bullets: {
      fr: [
        'Emprise au sol compacte : 7,00 m × 2,80 m, hauteur totale 3,55 m (2,85 m sous toiture).',
        'Toiture photovoltaïque de 6,40 m × 2,15 m intégrant 4 panneaux monocristallins (1,6 kWc).',
        'Structure acier galvanisé anodisé noir, installation rapide sans génie civil lourd.',
      ],
      en: [
        'Compact footprint: 7.00 m × 2.80 m, total height 3.55 m (2.85 m clear headroom).',
        'Photovoltaic canopy 6.40 m × 2.15 m housing 4 monocrystalline panels (1.6 kWp).',
        'Black anodized steel frame with modular plinth for rapid urban deployment.',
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
    title: { fr: 'Recharge & Verrouillage Trottinette', en: 'E-Scooter Docking & Charging' },
    badge: { fr: 'Étape 2 · Trottinette', en: 'Step 2 · E-Scooter' },
    bullets: {
      fr: [
        'Rail de guidage LED (1,56 m) avec capteur automatique de présence.',
        'Mâchoires électromécaniques sur la potence à verrouillage Fail-Secure (reste bloqué si coupure).',
        'Authentification NFC / QR Code et démarrage automatique de la recharge rapide DC.',
      ],
      en: [
        'LED-guided 1.56 m docking channel with automatic wheel presence detection.',
        'Motorized Fail-Secure stem clamping jaws that remain locked during any power loss.',
        'Instant NFC / QR Code authentication triggering regulated DC fast charging.',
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
    title: { fr: 'Baie Vélo Électrique Sécurisée', en: 'Secured E-Bike Bay' },
    badge: { fr: 'Étape 3 · Vélo Électrique', en: 'Step 3 · E-Bike' },
    bullets: {
      fr: [
        'Maintien sécurisé de la roue avant par mâchoires acier et alarme anti-arrachement.',
        'Alimentation dédiée 36V/48V jusqu’à 250 W directement depuis le bus batterie interne.',
        'Déverrouillage sécurisé uniquement par le badge NFC ou le QR Code du propriétaire.',
      ],
      en: [
        'Steel front-wheel clamping jaws with vibration & anti-tamper alarm protection.',
        'Dedicated 36V/48V charging line up to 250 W fed directly from the internal DC bus.',
        'Secure release exclusively via the owner’s paired NFC badge or QR Code.',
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
    title: { fr: 'Toiture Solaire → Circuit Électrique', en: 'Solar Roof → Electrical Circuit' },
    badge: { fr: 'Étape 4 · Architecture Énergie', en: 'Step 4 · Power Circuit' },
    bullets: {
      fr: [
        '1. Les 4 panneaux supérieurs (1,6 kWc) alimentent le régulateur MPPT 48V/40A en tête de colonne.',
        '2. L’énergie est stockée dans le pack LiFePO4 48V 100Ah (4,8 kWh) pour une autonomie 24h/24.',
        '3. L’automate PLC + relais Fail-Secure pilotent l’onduleur 220V Pur Sinus et les convertisseurs DC-DC.',
      ],
      en: [
        '1. Top 4 solar panels (1.6 kWp) feed the 48V/40A MPPT charge controller at the top of the column.',
        '2. Energy is buffered in the 48V 100Ah LiFePO4 battery bank (4.8 kWh) for 24/7 autonomy.',
        '3. PLC logic & Fail-Secure relays drive the 220V Pure Sine inverter and DC-DC bay outputs.',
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
    title: { fr: 'Borne Tactile, Power Banks & Usages', en: 'Interactive Kiosk, Power Banks & Users' },
    badge: { fr: 'Étape 5 · Expérience Usager', en: 'Step 5 · User Experience' },
    bullets: {
      fr: [
        'Borne tactile centrale : prises USB-C PD, prise 220 V pour ordinateurs et lecture NFC/QR.',
        'Casier intégré de 6 Power Banks nomades rechargées à l’énergie solaire.',
        'Conçue pour les campus universitaires, gares et espaces publics durables.',
      ],
      en: [
        'Central touchscreen kiosk: USB-C PD fast ports, 220V laptop outlet, and NFC/QR reader.',
        'Integrated 6-slot portable solar Power Bank locker for on-the-go commuters.',
        'Purpose-built for university campuses, transit hubs, and sustainable smart cities.',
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
  setActivePreset: (preset: CameraPresetId) => void;
  selectedHotspot: HotspotId | null;
  setSelectedHotspot: (id: HotspotId | null) => void;
  showBusinessModal: boolean;
  setShowBusinessModal: (val: boolean) => void;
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
  const [activePreset, setActivePreset] = useState<CameraPresetId>('overview');
  const [selectedHotspot, setSelectedHotspot] = useState<HotspotId | null>(null);
  const [showBusinessModal, setShowBusinessModal] = useState<boolean>(false);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [tourActive, setTourActive] = useState<boolean>(false);
  const [activeScenario, setActiveScenarioState] = useState<ScenarioId>('all');
  const [lockerDoorOpen, setLockerDoorOpen] = useState<boolean>(false);
  const [inspectingPowerBank, setInspectingPowerBankState] = useState<boolean>(false);
  const [powerBankExploded, setPowerBankExploded] = useState<boolean>(false);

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
        setQualityMode('high');
        applyPitchStep(0);
      } else {
        setShowDimensions(false);
        setViewMode('normal');
        setActiveScenarioState('all');
        setActivePreset('overview');
      }
    },
    [applyPitchStep, setViewMode]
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
    setActivePreset,
    selectedHotspot,
    setSelectedHotspot,
    showBusinessModal,
    setShowBusinessModal,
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
  };

  return <StationContext.Provider value={value}>{children}</StationContext.Provider>;
};

export function useStationStore(): StationContextValue {
  const ctx = useContext(StationContext);
  if (!ctx) throw new Error('useStationStore must be used inside StationProvider');
  return ctx;
}
