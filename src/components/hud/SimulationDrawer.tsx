import React, { useEffect, useState } from 'react';
import {
  AlertOctagon,
  BatteryCharging,
  Bike,
  CheckCircle2,
  ChevronRight,
  DoorOpen,
  Eye,
  KeyRound,
  Laptop,
  Layers,
  Lock,
  Nfc,
  Play,
  PowerOff,
  QrCode,
  RotateCcw,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Sun,
  Unlock,
  Users,
  Zap,
} from 'lucide-react';
import { TEXT } from '../../i18n/translations';
import { ScenarioId, useStationStore, VehicleStage, VehicleType } from '../../store/useStationStore';

type DrawerTab = 'scenarios' | 'energy' | 'mobility' | 'powerbank';

export const SimulationDrawer: React.FC = () => {
  const {
    lang,
    sunIntensity,
    setSunIntensity,
    showEnergyFlow,
    setShowEnergyFlow,
    explodeAmount,
    setExplodeAmount,
    solarWatts,
    batterySoc,
    powerOutage,
    togglePowerOutage,
    tamperAlarm,
    triggerTamperAlarm,
    maintenanceOverride,
    bike,
    scooter,
    setVehicleStage,
    toggleVehicleParked,
    runAutoSequence,
    triggerAuthUnlock,
    powerBanks,
    rentPowerBank,
    returnPowerBank,
    qualityMode,
    setQualityMode,
    setActivePreset,
    activeScenario,
    setActiveScenario,
    lockerDoorOpen,
    toggleLockerDoor,
    inspectingPowerBank,
    setInspectingPowerBank,
    powerBankExploded,
    setPowerBankExploded,
    bikeAnim,
    scooterAnim,
    laptopAnim,
    phoneAnim,
    triggerBikeAnim,
    triggerScooterAnim,
    triggerLaptopAnim,
    triggerPhoneAnim,
    replayAllArrivals,
  } = useStationStore();

  const [collapsed, setCollapsed] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 900 : false
  );
  const [tab, setTab] = useState<DrawerTab>('scenarios');
  const [selectedVehicle, setSelectedVehicle] = useState<VehicleType>('bike');
  const [nowMs, setNowMs] = useState(() => Date.now());

  const hasRentedPowerBank = powerBanks.some((p) => p.status === 'rented');
  useEffect(() => {
    if (collapsed || tab !== 'powerbank' || !hasRentedPowerBank) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [collapsed, tab, hasRentedPowerBank]);

  const t = TEXT[lang];
  const vState = selectedVehicle === 'bike' ? bike : scooter;
  const availableCount = powerBanks.filter((p) => p.status === 'available').length;

  const steps: Array<{ id: VehicleStage; label: string; desc: string }> = [
    { id: 'detected', label: t.mobility.step1, desc: t.mobility.step1Desc },
    { id: 'locked', label: t.mobility.step2, desc: t.mobility.step2Desc },
    { id: 'charging', label: t.mobility.step3, desc: t.mobility.step3Desc },
    { id: 'authorized', label: t.mobility.step4, desc: t.mobility.step4Desc },
  ];

  const activeStepIdx = steps.findIndex((s) => s.id === vState.stage);

  if (collapsed) {
    return (
      <button
        type="button"
        onClick={() => setCollapsed(false)}
        className="fixed right-4 top-20 z-20 apple-glass rounded-full px-3.5 py-2 flex items-center gap-2 text-xs font-medium text-white hover:bg-white/15 transition-all"
      >
        <SlidersHorizontal className="w-3.5 h-3.5" />
        <span>{t.controls}</span>
      </button>
    );
  }

  const scenarioCards: Array<{
    id: ScenarioId;
    title: string;
    desc: string;
    Icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'bike', title: t.scenarios.bike, desc: t.scenarios.bikeDesc, Icon: Bike },
    { id: 'scooter', title: t.scenarios.scooter, desc: t.scenarios.scooterDesc, Icon: Zap },
    { id: 'phone', title: t.scenarios.phone, desc: t.scenarios.phoneDesc, Icon: Smartphone },
    { id: 'laptop', title: t.scenarios.laptop, desc: t.scenarios.laptopDesc, Icon: Laptop },
  ];

  return (
    <aside className="fixed right-4 top-20 bottom-20 z-20 w-[340px] max-w-[calc(100vw-2rem)] apple-glass rounded-3xl flex flex-col overflow-hidden">
      {/* Header Tabs */}
      <div className="p-3 border-b border-white/10 flex items-center gap-2">
        <div className="grid grid-cols-4 gap-0.5 flex-1 bg-white/5 p-1 rounded-full">
          {(
            [
              { id: 'scenarios' as DrawerTab, label: t.tabs.scenarios },
              { id: 'energy' as DrawerTab, label: t.tabs.energy },
              { id: 'mobility' as DrawerTab, label: t.tabs.mobility },
              { id: 'powerbank' as DrawerTab, label: t.tabs.powerbank },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setTab(item.id);
                if (item.id === 'powerbank') {
                  setActivePreset('powerbank');
                }
              }}
              className={`py-1.5 px-1 rounded-full text-[10.5px] font-medium transition-all whitespace-nowrap ${
                tab === item.id ? 'bg-white text-slate-950 font-semibold shadow-sm' : 'text-white/75 hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setCollapsed(true)}
          className="p-1.5 rounded-full text-white/60 hover:text-white hover:bg-white/10 transition-colors"
          title="Hide"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {/* Scrollable Inspector Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {tab === 'scenarios' && (
          <>
            <div>
              <h3 className="text-xs font-semibold text-white">{t.scenarios.title}</h3>
              <p className="text-[11px] text-white/55 mt-0.5 leading-relaxed">{t.scenarios.subtitle}</p>
            </div>

            {/* Active Plaza vs Hub Only Toggle */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setActiveScenario('all')}
                className={`p-2.5 rounded-2xl text-left border transition-all ${
                  activeScenario === 'all'
                    ? 'bg-white text-slate-950 border-white shadow-sm'
                    : 'apple-card text-white'
                }`}
              >
                <div className="flex items-center gap-1.5 text-xs font-semibold">
                  <Users className="w-3.5 h-3.5" />
                  <span>{t.scenarios.all}</span>
                </div>
                <p className={`text-[10px] mt-1 leading-snug ${activeScenario === 'all' ? 'text-slate-700' : 'text-white/55'}`}>
                  {t.scenarios.allDesc}
                </p>
              </button>

              <button
                type="button"
                onClick={() => setActiveScenario('none')}
                className={`p-2.5 rounded-2xl text-left border transition-all ${
                  activeScenario === 'none'
                    ? 'bg-white text-slate-950 border-white shadow-sm'
                    : 'apple-card text-white'
                }`}
              >
                <div className="flex items-center gap-1.5 text-xs font-semibold">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{t.scenarios.none}</span>
                </div>
                <p className={`text-[10px] mt-1 leading-snug ${activeScenario === 'none' ? 'text-slate-700' : 'text-white/55'}`}>
                  {t.scenarios.noneDesc}
                </p>
              </button>
            </div>

            {/* Live User Choreographies (Arrive, Stop Charging, Depart, Power Bank Borrow/Return) */}
            <div className="apple-card rounded-2xl p-3 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-white">
                  {lang === 'fr' ? 'Animations Usagers (Direct)' : 'Live User Animations'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    replayAllArrivals();
                    setActivePreset('overview');
                  }}
                  className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30 transition-colors"
                >
                  {lang === 'fr' ? 'Tout rejouer' : 'Replay All'}
                </button>
              </div>

              {/* Bike Arrive / Leave */}
              <div className="space-y-1">
                <div className="text-[10px] text-white/60 flex items-center gap-1.5">
                  <Bike className="w-3 h-3 text-emerald-400" />
                  <span>{lang === 'fr' ? 'Vélo électrique' : 'E-Bike Rider'}</span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      triggerBikeAnim('arrive');
                      setActivePreset('bike');
                    }}
                    className={`py-1.5 px-2 rounded-xl text-[10.5px] font-medium transition-all ${
                      bikeAnim.mode === 'arrive'
                        ? 'bg-emerald-500 text-slate-950 font-semibold'
                        : 'bg-white/8 text-white/80 hover:bg-white/15'
                    }`}
                  >
                    {lang === 'fr' ? 'Arrivée & Charge' : 'Arrive & Charge'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      triggerBikeAnim('leave');
                      setActivePreset('bike');
                    }}
                    className={`py-1.5 px-2 rounded-xl text-[10.5px] font-medium transition-all ${
                      bikeAnim.mode === 'leave'
                        ? 'bg-amber-400 text-slate-950 font-semibold'
                        : 'bg-white/8 text-white/80 hover:bg-white/15'
                    }`}
                  >
                    {lang === 'fr' ? 'Retirer & Partir' : 'Take Out & Leave'}
                  </button>
                </div>
              </div>

              {/* Scooter Arrive / Leave */}
              <div className="space-y-1">
                <div className="text-[10px] text-white/60 flex items-center gap-1.5">
                  <Zap className="w-3 h-3 text-emerald-400" />
                  <span>{lang === 'fr' ? 'Trottinette électrique' : 'E-Scooter Rider'}</span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      triggerScooterAnim('arrive');
                      setActivePreset('scooter');
                    }}
                    className={`py-1.5 px-2 rounded-xl text-[10.5px] font-medium transition-all ${
                      scooterAnim.mode === 'arrive'
                        ? 'bg-emerald-500 text-slate-950 font-semibold'
                        : 'bg-white/8 text-white/80 hover:bg-white/15'
                    }`}
                  >
                    {lang === 'fr' ? 'Arrivée & Charge' : 'Arrive & Charge'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      triggerScooterAnim('leave');
                      setActivePreset('scooter');
                    }}
                    className={`py-1.5 px-2 rounded-xl text-[10.5px] font-medium transition-all ${
                      scooterAnim.mode === 'leave'
                        ? 'bg-amber-400 text-slate-950 font-semibold'
                        : 'bg-white/8 text-white/80 hover:bg-white/15'
                    }`}
                  >
                    {lang === 'fr' ? 'Retirer & Partir' : 'Take Out & Leave'}
                  </button>
                </div>
              </div>

              {/* Phone User — 2 Animations (USB Outlet vs Power Bank Borrow/Charge/Return) */}
              <div className="space-y-1">
                <div className="text-[10px] text-white/60 flex items-center gap-1.5">
                  <Smartphone className="w-3 h-3 text-sky-400" />
                  <span>{lang === 'fr' ? 'Téléphone (2 scénarios)' : 'Phone User (2 Modes)'}</span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      triggerPhoneAnim('outlet');
                      setActivePreset('phone');
                    }}
                    className={`py-1.5 px-2 rounded-xl text-[10.5px] font-medium transition-all ${
                      phoneAnim.mode === 'outlet'
                        ? 'bg-sky-400 text-slate-950 font-semibold'
                        : 'bg-white/8 text-white/80 hover:bg-white/15'
                    }`}
                  >
                    {lang === 'fr' ? 'Prise USB Borne' : 'Plug USB Outlet'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      triggerPhoneAnim('powerbank');
                      setActivePreset('powerbank');
                    }}
                    className={`py-1.5 px-2 rounded-xl text-[10.5px] font-medium transition-all ${
                      phoneAnim.mode === 'powerbank'
                        ? 'bg-emerald-400 text-slate-950 font-semibold'
                        : 'bg-white/8 text-white/80 hover:bg-white/15'
                    }`}
                  >
                    {lang === 'fr' ? 'Power Bank (Aller/Retour)' : 'Borrow & Return PB'}
                  </button>
                </div>
              </div>

              {/* Laptop User — Plug Own Charger 220V -> Laptop */}
              <div className="space-y-1">
                <div className="text-[10px] text-white/60 flex items-center gap-1.5">
                  <Laptop className="w-3 h-3 text-emerald-400" />
                  <span>{lang === 'fr' ? 'PC Portable (Chargeur perso)' : 'Laptop (Own Charger)'}</span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      triggerLaptopAnim('arrive');
                      setActivePreset('laptop');
                    }}
                    className={`py-1.5 px-2 rounded-xl text-[10.5px] font-medium transition-all ${
                      laptopAnim.mode === 'arrive'
                        ? 'bg-emerald-500 text-slate-950 font-semibold'
                        : 'bg-white/8 text-white/80 hover:bg-white/15'
                    }`}
                  >
                    {lang === 'fr' ? 'Brancher 220V + PC' : 'Plug 220V & Laptop'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      triggerLaptopAnim('leave');
                      setActivePreset('laptop');
                    }}
                    className={`py-1.5 px-2 rounded-xl text-[10.5px] font-medium transition-all ${
                      laptopAnim.mode === 'leave'
                        ? 'bg-amber-400 text-slate-950 font-semibold'
                        : 'bg-white/8 text-white/80 hover:bg-white/15'
                    }`}
                  >
                    {lang === 'fr' ? 'Débrancher & Partir' : 'Unplug & Leave'}
                  </button>
                </div>
              </div>
            </div>

            {/* 4 Focused Use Scenarios */}
            <div className="grid grid-cols-2 gap-2">
              {scenarioCards.map(({ id, title, desc, Icon }) => {
                const active = activeScenario === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setActiveScenario(id)}
                    className={`p-3 rounded-2xl text-left border transition-all ${
                      active
                        ? 'bg-white text-slate-950 border-white shadow-sm'
                        : 'apple-card text-white'
                    }`}
                  >
                    <div
                      className={`w-7 h-7 rounded-xl flex items-center justify-center mb-2 ${
                        active ? 'bg-slate-900/10 text-emerald-700' : 'bg-white/10 text-emerald-300'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className={`text-xs font-semibold ${active ? 'text-slate-950' : 'text-white'}`}>{title}</div>
                    <p className={`text-[10px] mt-1 leading-snug ${active ? 'text-slate-700' : 'text-white/55'}`}>
                      {desc}
                    </p>
                  </button>
                );
              })}
            </div>
          </>
        )}

        {tab === 'energy' && (
          <>
            <div className="apple-card rounded-2xl p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-white flex items-center gap-1.5">
                  <Sun className="w-3.5 h-3.5 text-amber-300" />
                  {t.energy.sunTitle}
                </span>
                <span className="text-xs font-semibold text-white/80">{sunIntensity}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={sunIntensity}
                onChange={(e) => setSunIntensity(Number(e.target.value))}
                className="w-full eco-slider"
              />
              <div className="grid grid-cols-3 gap-1.5">
                {[
                  { val: 0, label: t.energy.night },
                  { val: 45, label: t.energy.dusk },
                  { val: 100, label: t.energy.peak },
                ].map((p) => (
                  <button
                    key={p.val}
                    type="button"
                    onClick={() => setSunIntensity(p.val)}
                    className="py-1.5 px-2 rounded-xl text-[11px] bg-white/5 hover:bg-white/15 text-white/80 transition-colors"
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="apple-card rounded-2xl p-3.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-white">{t.qualityTitle}</span>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'eco' as const, label: t.qualityEco },
                    { id: 'balanced' as const, label: t.qualityBalanced },
                    { id: 'high' as const, label: t.qualityHigh },
                  ] as const
                ).map((q) => (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => setQualityMode(q.id)}
                    className={`py-1.5 px-2 rounded-xl text-[11px] font-medium transition-all ${
                      qualityMode === q.id
                        ? 'bg-white text-slate-950 font-semibold shadow-sm'
                        : 'bg-white/5 hover:bg-white/15 text-white/80'
                    }`}
                  >
                    {q.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="apple-card rounded-2xl p-3.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-white">{t.energy.explodeLabel}</span>
                <span className="text-xs font-semibold text-white/80">{Math.round(explodeAmount * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(explodeAmount * 100)}
                onChange={(e) => setExplodeAmount(Number(e.target.value) / 100)}
                className="w-full eco-slider"
              />
            </div>

            <label className="apple-card rounded-2xl p-3.5 flex items-center justify-between cursor-pointer">
              <span className="text-xs font-medium text-white flex items-center gap-2">
                <Zap className="w-3.5 h-3.5 text-emerald-400" />
                {t.energy.flowToggle}
              </span>
              <input
                type="checkbox"
                checked={showEnergyFlow}
                onChange={(e) => setShowEnergyFlow(e.target.checked)}
                className="accent-white w-4 h-4 rounded"
              />
            </label>

            <div className="space-y-1.5">
              <h4 className="text-[11px] font-semibold uppercase tracking-wider text-white/45 px-1">
                {t.energy.routingTitle}
              </h4>
              {[
                { name: t.energy.pvSource, val: `${solarWatts} W`, ok: !powerOutage && solarWatts > 0 },
                { name: t.energy.battery, val: `${batterySoc.toFixed(0)}%`, ok: !powerOutage },
                { name: t.energy.inverter, val: powerOutage ? '0 V' : '220 V AC', ok: !powerOutage },
                { name: t.energy.dcdc, val: powerOutage ? '0 V' : '5–20 V PD', ok: !powerOutage },
                {
                  name: t.energy.docks,
                  val: `${(bike.stage === 'charging' ? bike.powerWatts : 0) + (scooter.stage === 'charging' ? scooter.powerWatts : 0)} W`,
                  ok: !powerOutage,
                },
              ].map((row, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between px-3 py-2 rounded-xl bg-white/5 text-xs"
                >
                  <span className="text-white/75">{row.name}</span>
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-white">{row.val}</span>
                    <span className={`w-1.5 h-1.5 rounded-full ${row.ok ? 'bg-emerald-400' : 'bg-amber-400'}`} />
                  </div>
                </div>
              ))}
            </div>
          </>
        )}

        {tab === 'mobility' && (
          <>
            <div className="grid grid-cols-2 gap-1.5 bg-white/5 p-1 rounded-full">
              <button
                type="button"
                onClick={() => {
                  setSelectedVehicle('bike');
                  setActivePreset('bike');
                }}
                className={`py-1.5 px-2 rounded-full text-xs font-medium flex items-center justify-center gap-1.5 transition-all ${
                  selectedVehicle === 'bike' ? 'bg-white text-slate-950 font-semibold' : 'text-white/75 hover:text-white'
                }`}
              >
                <Bike className="w-3.5 h-3.5" />
                {t.mobility.bike}
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedVehicle('scooter');
                  setActivePreset('scooter');
                }}
                className={`py-1.5 px-2 rounded-full text-xs font-medium flex items-center justify-center gap-1.5 transition-all ${
                  selectedVehicle === 'scooter' ? 'bg-white text-slate-950 font-semibold' : 'text-white/75 hover:text-white'
                }`}
              >
                <Zap className="w-3.5 h-3.5" />
                {t.mobility.scooter}
              </button>
            </div>

            <div className="apple-card rounded-2xl p-3 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-white/60">{t.mobility.lockState}</span>
                <span className={`font-semibold flex items-center gap-1 ${vState.clampClosed ? 'text-emerald-300' : 'text-amber-300'}`}>
                  {vState.clampClosed ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                  {vState.clampClosed ? t.mobility.locked : vState.isParked ? t.mobility.unlocked : t.mobility.empty}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-white/60">{t.mobility.batterySoc}</span>
                <span className="font-semibold text-white">{Math.round(vState.batteryPct)}%</span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-emerald-400 rounded-full transition-all duration-300"
                  style={{ width: `${vState.batteryPct}%` }}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              {steps.map((s, idx) => {
                const isCurrent = vState.stage === s.id;
                const isDone = activeStepIdx > idx;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      if (s.id === 'authorized') triggerAuthUnlock(selectedVehicle, 'nfc');
                      else setVehicleStage(selectedVehicle, s.id);
                    }}
                    className={`w-full text-left p-2.5 rounded-2xl border transition-all ${
                      isCurrent
                        ? 'bg-white/15 border-white/40 text-white'
                        : 'bg-white/5 border-white/5 hover:bg-white/10 text-white/80'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold">{s.label}</span>
                      {(isCurrent || isDone) && (
                        <CheckCircle2 className={`w-3.5 h-3.5 ${isCurrent ? 'text-emerald-400' : 'text-white/40'}`} />
                      )}
                    </div>
                    <p className="text-[11px] text-white/55 mt-0.5">{s.desc}</p>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => runAutoSequence(selectedVehicle)}
                className="col-span-2 py-2.5 px-3 rounded-full bg-white hover:bg-white/90 text-slate-950 font-semibold text-xs flex items-center justify-center gap-1.5 transition-all"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                {t.mobility.autoDemo}
              </button>
              <button
                type="button"
                onClick={() => triggerAuthUnlock(selectedVehicle, 'nfc')}
                className="py-2 px-2 rounded-full bg-white/10 hover:bg-white/20 text-white text-xs font-medium flex items-center justify-center gap-1.5"
              >
                <Nfc className="w-3.5 h-3.5" />
                NFC
              </button>
              <button
                type="button"
                onClick={() => triggerAuthUnlock(selectedVehicle, 'qr')}
                className="py-2 px-2 rounded-full bg-white/10 hover:bg-white/20 text-white text-xs font-medium flex items-center justify-center gap-1.5"
              >
                <QrCode className="w-3.5 h-3.5" />
                QR Code
              </button>
              <button
                type="button"
                onClick={() => toggleVehicleParked(selectedVehicle)}
                className="col-span-2 py-1.5 px-2 rounded-full bg-white/5 hover:bg-white/15 text-white/75 text-xs"
              >
                {t.mobility.parkEmpty}
              </button>
            </div>

            <div className="space-y-1.5 pt-2 border-t border-white/10">
              <button
                type="button"
                onClick={togglePowerOutage}
                className={`w-full py-2 px-3 rounded-full text-xs font-medium flex items-center justify-center gap-1.5 transition-all ${
                  powerOutage ? 'bg-amber-400 text-slate-950 font-semibold' : 'bg-white/10 hover:bg-white/15 text-amber-200'
                }`}
              >
                <PowerOff className="w-3.5 h-3.5" />
                {powerOutage ? t.mobility.outageRestore : t.mobility.outageBtn}
              </button>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={triggerTamperAlarm}
                  className="py-1.5 px-2 rounded-full bg-red-500/20 hover:bg-red-500/30 text-red-200 text-[11px] font-medium flex items-center justify-center gap-1"
                >
                  <AlertOctagon className="w-3 h-3" />
                  {t.mobility.tamperBtn}
                </button>
                <button
                  type="button"
                  onClick={maintenanceOverride}
                  className="py-1.5 px-2 rounded-full bg-white/10 hover:bg-white/20 text-emerald-200 text-[11px] font-medium flex items-center justify-center gap-1"
                >
                  <KeyRound className="w-3 h-3" />
                  {t.mobility.maintenanceBtn}
                </button>
              </div>
            </div>
          </>
        )}

        {tab === 'powerbank' && (
          <>
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-semibold text-white">{t.powerbank.title}</h4>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-white/10 text-emerald-300">
                {availableCount}/6 {t.powerbank.available}
              </span>
            </div>

            {/* Open Locker Door + Inspect / Open Power Bank Casing */}
            <div className="space-y-2">
              <button
                type="button"
                onClick={toggleLockerDoor}
                className={`w-full py-2.5 px-3 rounded-full text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
                  lockerDoorOpen ? 'bg-white text-slate-950' : 'bg-white/15 hover:bg-white/25 text-white'
                }`}
              >
                <DoorOpen className="w-4 h-4" />
                {lockerDoorOpen ? t.powerbank.closeDoor : t.powerbank.openDoor}
              </button>

              <button
                type="button"
                onClick={() => setInspectingPowerBank(!inspectingPowerBank)}
                className={`w-full py-2.5 px-3 rounded-full text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
                  inspectingPowerBank
                    ? 'bg-emerald-400 text-slate-950'
                    : 'bg-white/10 hover:bg-white/20 text-white'
                }`}
              >
                <Eye className="w-4 h-4" />
                {inspectingPowerBank ? t.powerbank.closeInspect : t.powerbank.inspectBtn}
              </button>

              {inspectingPowerBank && (
                <button
                  type="button"
                  onClick={() => setPowerBankExploded(!powerBankExploded)}
                  className={`w-full py-2 px-3 rounded-full text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
                    powerBankExploded
                      ? 'bg-white text-slate-950'
                      : 'bg-white/10 hover:bg-white/20 text-sky-200 border border-sky-400/30'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  {t.powerbank.explodeCell}
                </button>
              )}
            </div>

            <button
              type="button"
              disabled={availableCount === 0 || powerOutage}
              onClick={rentPowerBank}
              className="w-full py-2.5 px-3 rounded-full bg-white hover:bg-white/90 disabled:bg-white/10 disabled:text-white/30 text-slate-950 font-semibold text-xs flex items-center justify-center gap-1.5 transition-all"
            >
              <BatteryCharging className="w-4 h-4" />
              {availableCount === 0 ? t.powerbank.noSlot : t.powerbank.rentBtn}
            </button>

            <div className="grid grid-cols-2 gap-2">
              {powerBanks.map((pb) => {
                const elapsedSec = pb.rentedAt ? Math.max(1, Math.floor((nowMs - pb.rentedAt) / 1000)) : 0;
                return (
                  <div key={pb.id} className="apple-card p-2.5 rounded-2xl space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-xs text-white">{pb.id}</span>
                      <span
                        className={`text-[10px] font-medium px-1.5 py-0.5 rounded-full ${
                          pb.status === 'rented'
                            ? 'bg-amber-400/20 text-amber-300'
                            : pb.status === 'recharging'
                              ? 'bg-sky-400/20 text-sky-300'
                              : 'bg-emerald-400/20 text-emerald-300'
                        }`}
                      >
                        {pb.status === 'rented'
                          ? t.powerbank.statusRented
                          : pb.status === 'recharging'
                            ? t.powerbank.statusRecharging
                            : t.powerbank.statusAvailable}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-white/60">
                      <span>SoC</span>
                      <span className="font-medium text-white">{Math.round(pb.soc)}%</span>
                    </div>

                    {pb.status === 'rented' && (
                      <>
                        <div className="text-[11px] text-amber-200">{elapsedSec}s</div>
                        <button
                          type="button"
                          onClick={() => returnPowerBank(pb.id)}
                          className="w-full py-1 px-2 rounded-full bg-white/15 hover:bg-white/25 text-white text-[11px] font-medium flex items-center justify-center gap-1"
                        >
                          <RotateCcw className="w-3 h-3" />
                          {t.powerbank.returnBtn}
                        </button>
                      </>
                    )}
                  </div>
                );
              })}
            </div>

            <p className="text-[11px] text-white/55 leading-relaxed px-1">{t.powerbank.depositNote}</p>
          </>
        )}
      </div>
    </aside>
  );
};
