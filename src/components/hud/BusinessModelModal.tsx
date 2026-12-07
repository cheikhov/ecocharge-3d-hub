import React, { useState } from 'react';
import { BatteryCharging, Building2, MonitorPlay, TrendingUp, X, Zap } from 'lucide-react';
import { TEXT } from '../../i18n/translations';
import { useStationStore } from '../../store/useStationStore';

export const BusinessModelModal: React.FC = () => {
  const { lang, showBusinessModal, setShowBusinessModal } = useStationStore();

  const [sessionsPerDay, setSessionsPerDay] = useState(14);
  const [pbRentalsPerDay, setPbRentalsPerDay] = useState(9);
  const [adSponsors, setAdSponsors] = useState(3);
  const [b2bSubscribers, setB2bSubscribers] = useState(28);

  if (!showBusinessModal) return null;
  const t = TEXT[lang];

  const revCharging = Math.round(sessionsPerDay * 1.8 * 30);
  const revPowerBanks = Math.round(pbRentalsPerDay * 2.5 * 30);
  const revAds = adSponsors * 180;
  const revB2B = b2bSubscribers * 14;

  const monthlyTotal = revCharging + revPowerBanks + revAds + revB2B;
  const annualTotal = monthlyTotal * 12;
  const paybackMonths = monthlyTotal > 0 ? Math.max(1, Math.round(8500 / monthlyTotal)) : 0;

  const streams = [
    {
      title: t.roi.stream1Title,
      desc: t.roi.stream1Desc,
      sliderLabel: t.roi.stream1Slider,
      unit: t.roi.stream1Unit,
      val: sessionsPerDay,
      setVal: setSessionsPerDay,
      min: 0,
      max: 50,
      monthly: revCharging,
      color: 'bg-emerald-400',
      icon: Zap,
    },
    {
      title: t.roi.stream2Title,
      desc: t.roi.stream2Desc,
      sliderLabel: t.roi.stream2Slider,
      unit: t.roi.stream2Unit,
      val: pbRentalsPerDay,
      setVal: setPbRentalsPerDay,
      min: 0,
      max: 40,
      monthly: revPowerBanks,
      color: 'bg-sky-400',
      icon: BatteryCharging,
    },
    {
      title: t.roi.stream3Title,
      desc: t.roi.stream3Desc,
      sliderLabel: t.roi.stream3Slider,
      unit: t.roi.stream3Unit,
      val: adSponsors,
      setVal: setAdSponsors,
      min: 0,
      max: 10,
      monthly: revAds,
      color: 'bg-amber-400',
      icon: MonitorPlay,
    },
    {
      title: t.roi.stream4Title,
      desc: t.roi.stream4Desc,
      sliderLabel: t.roi.stream4Slider,
      unit: t.roi.stream4Unit,
      val: b2bSubscribers,
      setVal: setB2bSubscribers,
      min: 0,
      max: 120,
      monthly: revB2B,
      color: 'bg-violet-400',
      icon: Building2,
    },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-md p-4">
      <div className="apple-glass rounded-3xl w-full max-w-3xl max-h-[90vh] overflow-y-auto p-6">
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-white/10">
          <div>
            <div className="flex items-center gap-1.5 text-white/60 text-xs font-medium mb-1">
              <TrendingUp className="w-3.5 h-3.5 text-amber-300" />
              ECOCHARGE ROI
            </div>
            <h2 className="font-semibold text-xl text-white">{t.roi.title}</h2>
            <p className="text-xs text-white/60 mt-0.5">{t.roi.subtitle}</p>
          </div>
          <button
            type="button"
            onClick={() => setShowBusinessModal(false)}
            className="p-2 rounded-full bg-white/10 text-white/75 hover:text-white hover:bg-white/20"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 my-4">
          <div className="apple-card p-4 rounded-2xl">
            <span className="text-[11px] text-white/60 block">{t.roi.monthlyTotal}</span>
            <span className="font-semibold text-2xl text-emerald-300">{monthlyTotal.toLocaleString()} €</span>
          </div>
          <div className="apple-card p-4 rounded-2xl">
            <span className="text-[11px] text-white/60 block">{t.roi.annualTotal}</span>
            <span className="font-semibold text-2xl text-sky-300">{annualTotal.toLocaleString()} €</span>
          </div>
          <div className="apple-card p-4 rounded-2xl">
            <span className="text-[11px] text-white/60 block">{t.roi.payback}</span>
            <span className="font-semibold text-2xl text-amber-300">
              {paybackMonths} {t.roi.months}
            </span>
          </div>
        </div>

        <div className="mb-5">
          <div className="h-2.5 w-full rounded-full overflow-hidden flex bg-white/10">
            {streams.map((st, idx) => {
              const pct = monthlyTotal > 0 ? (st.monthly / monthlyTotal) * 100 : 25;
              return <div key={idx} className={`${st.color} transition-all duration-300`} style={{ width: `${pct}%` }} />;
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {streams.map((st, idx) => {
            const Icon = st.icon;
            return (
              <div key={idx} className="apple-card p-4 rounded-2xl space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className={`w-2 h-2 rounded-full ${st.color}`} />
                    <Icon className="w-4 h-4 text-white/80" />
                    <h3 className="text-xs font-semibold text-white">{st.title}</h3>
                  </div>
                  <span className="text-xs font-semibold text-emerald-300">{st.monthly} €/m</span>
                </div>
                <p className="text-[11px] text-white/60 leading-relaxed">{st.desc}</p>
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-white/75">
                      {st.sliderLabel}: <strong className="text-white">{st.val}</strong>
                    </span>
                    <span className="text-white/45">{st.unit}</span>
                  </div>
                  <input
                    type="range"
                    min={st.min}
                    max={st.max}
                    value={st.val}
                    onChange={(e) => st.setVal(Number(e.target.value))}
                    className="w-full eco-slider"
                  />
                </div>
              </div>
            );
          })}
        </div>

        <p className="mt-4 text-[11px] text-white/45">{t.roi.capexNote}</p>
      </div>
    </div>
  );
};
