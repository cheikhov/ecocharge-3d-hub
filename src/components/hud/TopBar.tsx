import React from 'react';
import {
  Cpu,
  Eye,
  Layers,
  Leaf,
  MapPin,
  Play,
  Ruler,
  Square,
  TrendingUp,
  Video,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { TEXT } from '../../i18n/translations';
import { useStationStore, ViewMode } from '../../store/useStationStore';

export const TopBar: React.FC = () => {
  const {
    lang,
    setLang,
    viewMode,
    setViewMode,
    showHotspots,
    setShowHotspots,
    showDimensions,
    setShowDimensions,
    pitchMode,
    setPitchMode,
    soundEnabled,
    setSoundEnabled,
    tourActive,
    toggleTour,
    setShowBusinessModal,
    solarWatts,
    batterySoc,
    powerOutage,
    tamperAlarm,
    setActivePreset,
  } = useStationStore();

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
      {/* Left Dynamic-Island Brand & Compact Telemetry Pill */}
      <div className="pointer-events-auto apple-glass rounded-full pl-2 pr-4 py-1.5 flex items-center gap-3">
        <div className="w-7 h-7 rounded-full bg-white/10 flex items-center justify-center">
          <Leaf className="w-3.5 h-3.5 text-emerald-400" />
        </div>
        <div className="flex items-center gap-2.5">
          <span className="font-semibold tracking-tight text-xs text-white">ECOCHARGE</span>
          <span
            className={`w-2 h-2 rounded-full ${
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

      {/* Center Segmented View Switcher (Apple style crisp white active pill) */}
      <div className="pointer-events-auto apple-glass rounded-full p-1 flex items-center gap-0.5">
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
              className={`px-3.5 py-1.5 rounded-full text-xs font-medium flex items-center gap-1.5 transition-all duration-200 ${
                active
                  ? 'bg-white text-slate-950 font-semibold shadow-sm'
                  : 'text-white/75 hover:text-white hover:bg-white/10'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {/* Right Action Pills */}
      <div className="pointer-events-auto flex items-center gap-2">
        <div className="apple-glass rounded-full p-1 flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => setShowHotspots(!showHotspots)}
            className={`px-3 py-1.5 rounded-full text-xs font-medium flex items-center gap-1.5 transition-all ${
              showHotspots ? 'bg-white/20 text-white' : 'text-white/70 hover:text-white hover:bg-white/10'
            }`}
          >
            <MapPin className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">{t.hotspotsOn}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              const next = !showDimensions;
              setShowDimensions(next);
              if (next) setActivePreset('dimensions');
            }}
            className={`px-3 py-1.5 rounded-full text-xs font-medium flex items-center gap-1.5 transition-all ${
              showDimensions ? 'bg-emerald-500/25 text-emerald-200' : 'text-white/70 hover:text-white hover:bg-white/10'
            }`}
          >
            <Ruler className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">{lang === 'fr' ? 'Cotes' : 'Dims'}</span>
          </button>

          <button
            type="button"
            onClick={() => setPitchMode(!pitchMode)}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-all ${
              pitchMode
                ? 'bg-emerald-400 text-slate-950'
                : 'bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30 border border-emerald-400/35'
            }`}
          >
            <Video className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{lang === 'fr' ? 'Mode Pitch' : 'Pitch Mode'}</span>
          </button>

          <button
            type="button"
            onClick={toggleTour}
            className={`px-3 py-1.5 rounded-full text-xs font-medium flex items-center gap-1.5 transition-all ${
              tourActive
                ? 'bg-white text-slate-950 font-semibold'
                : 'text-white/75 hover:text-white hover:bg-white/10'
            }`}
          >
            {tourActive ? <Square className="w-3 h-3 fill-current" /> : <Play className="w-3 h-3 fill-current" />}
            <span className="hidden sm:inline">{tourActive ? t.tourStop : t.tourStart}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowBusinessModal(true)}
            className="px-3 py-1.5 rounded-full text-xs font-medium text-white/75 hover:text-white hover:bg-white/10 flex items-center gap-1.5 transition-all"
          >
            <TrendingUp className="w-3.5 h-3.5 text-amber-300" />
            <span className="hidden sm:inline">{t.roiBtn}</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => setSoundEnabled(!soundEnabled)}
          title="Audio"
          className="apple-glass rounded-full p-2 text-white/75 hover:text-white transition-colors"
        >
          {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5 text-white/40" />}
        </button>

        <div className="apple-glass rounded-full p-1 flex items-center">
          <button
            type="button"
            onClick={() => setLang('fr')}
            className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition-all ${
              lang === 'fr' ? 'bg-white text-slate-950' : 'text-white/65 hover:text-white'
            }`}
          >
            FR
          </button>
          <button
            type="button"
            onClick={() => setLang('en')}
            className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition-all ${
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
