import React from 'react';
import { CameraPresetId, HotspotId, TEXT } from '../../i18n/translations';
import { useStationStore } from '../../store/useStationStore';

const PRESET_ORDER: CameraPresetId[] = [
  'overview',
  'solar',
  'kiosk',
  'bike',
  'scooter',
  'phone',
  'laptop',
  'powerbank',
  'electronics',
];

export const CameraPresetBar: React.FC = () => {
  const { lang, activePreset, setActivePreset, setViewMode, setSelectedHotspot, setInspectingPowerBank } =
    useStationStore();
  const t = TEXT[lang];

  return (
    <div className="pointer-events-none fixed bottom-4 left-4 right-4 z-20 flex justify-center">
      <div className="pointer-events-auto apple-glass rounded-full px-1.5 py-1.5 flex items-center gap-0.5 overflow-x-auto max-w-full">
        {PRESET_ORDER.map((preset) => {
          const isActive = activePreset === preset;
          return (
            <button
              key={preset}
              type="button"
              onClick={() => {
                setActivePreset(preset);
                if (preset !== 'powerbankInspect') {
                  setInspectingPowerBank(false);
                }
                if (preset === 'electronics') {
                  setViewMode('xray');
                  setSelectedHotspot('electronics');
                } else if (
                  preset === 'solar' ||
                  preset === 'kiosk' ||
                  preset === 'bike' ||
                  preset === 'scooter' ||
                  preset === 'powerbank'
                ) {
                  setSelectedHotspot(preset as HotspotId);
                } else {
                  setSelectedHotspot(null);
                }
              }}
              className={`px-3.5 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-all duration-200 ${
                isActive
                  ? 'bg-white text-slate-950 font-semibold shadow-sm'
                  : 'text-white/70 hover:text-white hover:bg-white/10'
              }`}
            >
              {t.presets[preset]}
            </button>
          );
        })}
      </div>
    </div>
  );
};
