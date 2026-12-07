import React from 'react';
import { Html } from '@react-three/drei';
import { HOTSPOTS } from '../../i18n/translations';
import { useStationStore } from '../../store/useStationStore';

export const HotspotPins: React.FC = () => {
  const { showHotspots, selectedHotspot, setSelectedHotspot, setActivePreset, lang, setViewMode } =
    useStationStore();

  if (!showHotspots) return null;

  return (
    <group>
      {HOTSPOTS.map((hs) => {
        const isSelected = selectedHotspot === hs.id;
        return (
          <Html key={hs.id} position={hs.position} center zIndexRange={[20, 0]}>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setSelectedHotspot(hs.id);
                setActivePreset(hs.preset);
                if (hs.id === 'electronics') {
                  setViewMode('xray');
                }
              }}
              title={hs.title[lang]}
              className="group relative flex items-center justify-center focus:outline-none"
            >
              <span
                className={`absolute w-6 h-6 rounded-full ${
                  isSelected ? 'bg-emerald-400/35' : 'bg-white/25'
                } hotspot-pulse`}
              />
              <span
                className={`relative w-3 h-3 rounded-full transition-all duration-200 group-hover:scale-125 ${
                  isSelected
                    ? 'bg-emerald-400 ring-4 ring-emerald-400/30 shadow-[0_0_12px_rgba(52,211,153,0.9)]'
                    : 'bg-white/90 ring-4 ring-white/20 shadow-[0_2px_10px_rgba(0,0,0,0.4)]'
                }`}
              />
              <span className="pointer-events-none opacity-0 group-hover:opacity-100 transition-all duration-150 absolute left-6 px-3 py-1.5 rounded-full apple-glass text-[11px] font-medium text-white whitespace-nowrap">
                {hs.title[lang]}
              </span>
            </button>
          </Html>
        );
      })}
    </group>
  );
};
