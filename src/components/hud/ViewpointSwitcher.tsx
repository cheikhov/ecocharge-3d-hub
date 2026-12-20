import React from 'react';
import { Eye, Monitor, MonitorPlay, Sun } from 'lucide-react';
import { CameraPresetId } from '../../i18n/translations';
import { useStationStore } from '../../store/useStationStore';

const VIEWPOINTS: Array<{
  id: CameraPresetId;
  labelFr: string;
  labelEn: string;
  Icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'overview', labelFr: 'Vue globale', labelEn: 'Overview', Icon: Eye },
  { id: 'solar', labelFr: 'Toiture Solaire', labelEn: 'Solar Canopy', Icon: Sun },
  { id: 'kiosk', labelFr: 'Écran Borne', labelEn: 'Charger Screen', Icon: Monitor },
  { id: 'ecomedia', labelFr: 'EcoMedia™ 75"', labelEn: 'EcoMedia™ 75"', Icon: MonitorPlay },
];

/**
 * Minimalist 3-Preset GSAP Camera Viewpoint Switcher (Overview, Solar Canopy, Charger Screen).
 * Tucked unobtrusively at bottom-left; hides automatically during cinematic Pitch Mode.
 */
export const ViewpointSwitcher: React.FC = () => {
  const { lang, activePreset, setActivePreset, setViewMode } = useStationStore();

  return (
    <nav
      aria-label="Camera Viewpoints"
      className="pointer-events-auto fixed bottom-4 left-4 z-20 apple-glass rounded-full p-1 flex items-center gap-0.5 shadow-xl"
    >
      {VIEWPOINTS.map(({ id, labelFr, labelEn, Icon }) => {
        const active = activePreset === id;
        return (
          <button
            key={id}
            type="button"
            onClick={() => {
              setViewMode('normal');
              setActivePreset(id);
            }}
            className={`px-3 py-1.5 rounded-full text-[11.5px] font-medium flex items-center gap-1.5 whitespace-nowrap transition-all duration-200 ${
              active
                ? 'bg-white text-slate-950 font-semibold shadow-sm'
                : 'text-white/75 hover:text-white hover:bg-white/10'
            }`}
          >
            <Icon className="w-3.5 h-3.5 shrink-0" />
            <span>{lang === 'fr' ? labelFr : labelEn}</span>
          </button>
        );
      })}
    </nav>
  );
};
