import React from 'react';
import { BookOpen, Cpu, CreditCard, Eye, Film, Layers, Leaf, MonitorPlay, Sparkles } from 'lucide-react';
import { TEXT } from '../../i18n/translations';
import { useStationStore, ViewMode } from '../../store/useStationStore';

export const TopBar: React.FC = () => {
  const {
    lang,
    setLang,
    viewMode,
    setViewMode,
    pitchMode,
    setPitchMode,
    cinematicMode,
    setCinematicMode,
    setShowBusinessModal,
    setShowKioskModal,
    setShowAdModal,
    solarWatts,
    batterySoc,
    powerOutage,
    tamperAlarm,
    setActivePreset,
  } = useStationStore();

  if (cinematicMode) return null;

  const t = TEXT[lang];

  const handleViewChange = (mode: ViewMode) => {
    setViewMode(mode);
    if (mode === 'xray' || mode === 'exploded') {
      setActivePreset('electronics');
    } else {
      setActivePreset('overview');
    }
  };

  return (
    <header className="pointer-events-none fixed top-4 left-4 right-4 z-30 flex items-center justify-between gap-3">
      {/* Left Minimal Brand & Live Telemetry Pill */}
      <div className="pointer-events-auto apple-glass rounded-full pl-2 pr-3.5 py-1.5 flex items-center gap-2.5">
        <div className="w-7 h-7 rounded-full bg-emerald-500/15 border border-emerald-400/25 flex items-center justify-center">
          <Leaf className="w-3.5 h-3.5 text-emerald-400" />
        </div>
        <div className="flex items-center gap-2">
          <span className="font-semibold tracking-tight text-xs text-white">ECOCHARGE</span>
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              tamperAlarm
                ? 'bg-red-400 animate-ping'
                : powerOutage
                  ? 'bg-amber-400'
                  : 'bg-emerald-400'
            }`}
          />
          <span className="hidden md:inline text-[11px] font-medium text-white/60">
            {(solarWatts / 1000).toFixed(2)} kW · {Math.round(batterySoc)}%
          </span>
        </div>
      </div>

      {/* Center Compact View Switcher */}
      <div className="pointer-events-auto apple-glass rounded-full p-1 flex items-center gap-0.5 shrink-0">
        {(
          [
            { id: 'normal' as ViewMode, label: t.viewNormal, Icon: Eye },
            { id: 'exploded' as ViewMode, label: t.viewExploded, Icon: Layers },
            { id: 'xray' as ViewMode, label: t.viewXray, Icon: Cpu },
          ] as const
        ).map(({ id, label, Icon }) => {
          const active = viewMode === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => handleViewChange(id)}
              className={`px-3 py-1.5 rounded-full text-xs font-medium flex items-center gap-1.5 whitespace-nowrap transition-all duration-200 ${
                active
                  ? 'bg-white text-slate-950 font-semibold shadow-sm'
                  : 'text-white/75 hover:text-white hover:bg-white/10'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">{label}</span>
            </button>
          );
        })}
      </div>

      {/* Right Clean Action Pills: Pay & Charge, EcoMedia Ads, Pitch, Cinema MP4, Dossier, Lang */}
      <div className="pointer-events-auto flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={() => {
            setActivePreset('kiosk');
            setShowKioskModal(true);
          }}
          className="apple-glass rounded-full px-3 py-2 text-xs font-semibold text-sky-200 hover:text-white hover:bg-sky-500/20 border border-sky-400/30 flex items-center gap-1.5 whitespace-nowrap transition-all"
        >
          <CreditCard className="w-3.5 h-3.5 text-sky-300 shrink-0" />
          <span className="hidden xl:inline">{lang === 'fr' ? 'Payer & Charger' : 'Pay & Charge'}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActivePreset('ecomedia');
            setShowAdModal(true);
          }}
          className="apple-glass rounded-full px-3 py-2 text-xs font-semibold text-amber-200 hover:text-white hover:bg-amber-500/20 border border-amber-400/35 flex items-center gap-1.5 whitespace-nowrap transition-all"
        >
          <MonitorPlay className="w-3.5 h-3.5 text-amber-300 shrink-0" />
          <span className="hidden md:inline">{lang === 'fr' ? 'Pubs · EcoMedia' : 'Ads · EcoMedia'}</span>
        </button>

        <button
          type="button"
          onClick={() => setPitchMode(!pitchMode)}
          className={`rounded-full px-3 py-2 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap transition-all shadow-lg ${
            pitchMode
              ? 'bg-emerald-400 text-slate-950'
              : 'apple-glass bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-200 border border-emerald-400/35'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5 shrink-0" />
          <span>Pitch</span>
          <span
            className={`hidden lg:inline text-[10px] px-1.5 py-0.5 rounded-full font-medium whitespace-nowrap ${
              pitchMode ? 'bg-slate-950/15 text-slate-950' : 'bg-white/10 text-emerald-100'
            }`}
          >
            FR · عربي
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setPitchMode(false);
            setCinematicMode(true);
          }}
          className="apple-glass rounded-full px-3 py-2 text-xs font-semibold bg-rose-500/18 hover:bg-rose-500/30 text-rose-100 border border-rose-400/40 flex items-center gap-1.5 whitespace-nowrap transition-all shadow-lg"
        >
          <Film className="w-3.5 h-3.5 text-rose-300 shrink-0" />
          <span>{lang === 'fr' ? 'Cinéma · MP4' : 'Cinema · MP4'}</span>
        </button>

        <button
          type="button"
          onClick={() => setShowBusinessModal(true)}
          className="apple-glass rounded-full px-3 py-2 text-xs font-medium text-white/80 hover:text-white hover:bg-white/15 flex items-center gap-1.5 whitespace-nowrap transition-all"
        >
          <BookOpen className="w-3.5 h-3.5 text-amber-300 shrink-0" />
          <span className="hidden lg:inline">{t.roiBtn}</span>
        </button>

        <div className="apple-glass rounded-full p-1 flex items-center">
          <button
            type="button"
            onClick={() => setLang('fr')}
            className={`px-2 py-1 rounded-full text-[11px] font-semibold transition-all ${
              lang === 'fr' ? 'bg-white text-slate-950' : 'text-white/65 hover:text-white'
            }`}
          >
            FR
          </button>
          <button
            type="button"
            onClick={() => setLang('en')}
            className={`px-2 py-1 rounded-full text-[11px] font-semibold transition-all ${
              lang === 'en' ? 'bg-white text-slate-950' : 'text-white/65 hover:text-white'
            }`}
          >
            EN
          </button>
        </div>
      </div>
    </header>
  );
};
