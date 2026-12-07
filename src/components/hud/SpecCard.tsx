import React from 'react';
import { X } from 'lucide-react';
import { HOTSPOTS, TEXT } from '../../i18n/translations';
import { useStationStore } from '../../store/useStationStore';

export const SpecCard: React.FC = () => {
  const { lang, selectedHotspot, setSelectedHotspot } = useStationStore();
  if (!selectedHotspot) return null;

  const spec = HOTSPOTS.find((h) => h.id === selectedHotspot);
  if (!spec) return null;

  const t = TEXT[lang];

  return (
    <aside className="fixed bottom-20 left-4 z-20 w-[330px] max-w-[calc(100vw-2rem)] apple-glass rounded-3xl p-5">
      <div className="flex items-start justify-between gap-2 mb-2.5">
        <div>
          <span className="inline-block text-[10px] font-semibold uppercase tracking-wider text-emerald-300 mb-1">
            {spec.badge[lang]}
          </span>
          <h3 className="font-semibold text-base text-white leading-snug">{spec.title[lang]}</h3>
          <p className="text-xs text-white/60">{spec.subtitle[lang]}</p>
        </div>
        <button
          type="button"
          onClick={() => setSelectedHotspot(null)}
          aria-label={t.specCard.close}
          className="p-1.5 rounded-full bg-white/10 text-white/70 hover:text-white hover:bg-white/20 transition-colors"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <p className="text-xs text-white/75 leading-relaxed mb-3.5">{spec.description[lang]}</p>

      <div className="space-y-2 border-t border-white/10 pt-3">
        {spec.specs.map((row, idx) => (
          <div key={idx} className="flex items-center justify-between gap-3 text-xs">
            <span className="text-white/55">{row.label[lang]}</span>
            <span className="font-medium text-white text-right">{row.value[lang]}</span>
          </div>
        ))}
      </div>
    </aside>
  );
};
