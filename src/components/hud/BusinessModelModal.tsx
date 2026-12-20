import React, { useState } from 'react';
import {
  Activity,
  BatteryCharging,
  Bike,
  Calculator,
  CheckCircle2,
  ClipboardList,
  Handshake,
  Info,
  MonitorPlay,
  ShieldCheck,
  Sun,
  TrendingUp,
  X,
  Zap,
} from 'lucide-react';
import { useStationStore } from '../../store/useStationStore';

type DossierTab = 'sizing' | 'business' | 'realization';

export const BusinessModelModal: React.FC = () => {
  const {
    lang,
    showBusinessModal,
    setShowBusinessModal,
    setShowAdModal,
    setActivePreset,
    solarWatts,
    batterySoc,
    bike,
    scooter,
    powerBanks,
  } = useStationStore();

  const [tab, setTab] = useState<DossierTab>('sizing');

  // Parametric Site Dimensioning Inputs (PDF Section 2: solar irradiance, hours/day, users/day)
  const [peakSunHours, setPeakSunHours] = useState(5.2);
  const [dailyServiceHours, setDailyServiceHours] = useState(12);
  const [dailyUsers, setDailyUsers] = useState(32);

  // 6 Revenue Streams from PDF Section 5 (parametric assumptions — illustrative only)
  const [sessionsDevice, setSessionsDevice] = useState(14);
  const [bikeSessions, setBikeSessions] = useState(6);
  const [scooterSessions, setScooterSessions] = useState(8);
  const [pbRentals, setPbRentals] = useState(9);
  const [adSlots, setAdSlots] = useState(3);
  const [partnerContracts, setPartnerContracts] = useState(2);

  if (!showBusinessModal) return null;
  const isFr = lang === 'fr';

  // Engineering sizing derivation based on PDF Section 2 variables
  const avgEnergyPerUserWh = 145;
  const dailyDemandWh = Math.round(dailyUsers * avgEnergyPerUserWh * (dailyServiceHours / 10));
  const systemEfficiency = 0.78;
  const recommendedPvWc = Math.ceil((dailyDemandWh / (peakSunHours * systemEfficiency)) / 50) * 50;
  const autonomyDays = 1.5;
  const dodLimit = 0.8;
  const recommendedBatWh = Math.ceil((dailyDemandWh * autonomyDays) / dodLimit / 100) * 100;
  const recommendedOutlets = Math.max(4, Math.ceil((dailyUsers / dailyServiceHours) * 1.4));

  // Illustrative simulated monthly revenue across all 6 PDF Section 5 sources
  const rDevices = sessionsDevice * 30;
  const rBikes = Math.round(bikeSessions * 1.5 * 30);
  const rScooters = Math.round(scooterSessions * 1.2 * 30);
  const rPowerBanks = Math.round(pbRentals * 2.0 * 30);
  const rAds = adSlots * 140;
  const rPartners = partnerContracts * 220;
  const monthlyTotal = rDevices + rBikes + rScooters + rPowerBanks + rAds + rPartners;

  const revenueRows = [
    {
      title: isFr ? '1. Recharge payante (USB / 220 V)' : '1. Paid Charging (USB / 220V)',
      principle: isFr
        ? 'Accès gratuit limité puis facturation ou accès premium prolongé.'
        : 'Limited free charge, then paid session or extended premium access.',
      val: sessionsDevice,
      setVal: setSessionsDevice,
      max: 60,
      unit: isFr ? 'sessions / jour' : 'sessions / day',
      monthly: rDevices,
      color: 'bg-emerald-400',
      icon: Zap,
    },
    {
      title: isFr ? '2. Recharge des vélos électriques' : '2. E-Bike Charging',
      principle: isFr
        ? 'Tarif par session ou par durée d’utilisation de la baie sécurisée.'
        : 'Tariff per charging session or secured bay duration.',
      val: bikeSessions,
      setVal: setBikeSessions,
      max: 30,
      unit: isFr ? 'vélos / jour' : 'bikes / day',
      monthly: rBikes,
      color: 'bg-lime-400',
      icon: Bike,
    },
    {
      title: isFr ? '3. Recharge des trottinettes' : '3. E-Scooter Charging',
      principle: isFr
        ? 'Paiement d’un service combiné de recharge et stationnement verrouillé.'
        : 'Fee for combined charging and mechanically locked parking.',
      val: scooterSessions,
      setVal: setScooterSessions,
      max: 40,
      unit: isFr ? 'trottinettes / jour' : 'scooters / day',
      monthly: rScooters,
      color: 'bg-teal-400',
      icon: Zap,
    },
    {
      title: isFr ? '4. Location des Power Banks' : '4. Power Bank Rentals',
      principle: isFr
        ? 'À l’emprunt, à la durée ou via forfait ; caution pour favoriser le retour.'
        : 'Per borrow, duration, or pass; optional deposit ensures return.',
      val: pbRentals,
      setVal: setPbRentals,
      max: 35,
      unit: isFr ? 'emprunts / jour' : 'loans / day',
      monthly: rPowerBanks,
      color: 'bg-sky-400',
      icon: BatteryCharging,
    },
    {
      title: isFr ? '5. Régie EcoMedia™ DOOH 75" (Cloud 4G + SSD)' : '5. EcoMedia™ 75" DOOH Ad Totem (Cloud 4G + SSD)',
      principle: isFr
        ? 'Totem QLED solaire 75" sur aile droite : CMS Cloud → Push 4G LTE → Cache SSD 32 Go (~150 000 DA/mois).'
        : 'Right-wing 75" solar QLED totem: Cloud CMS → 4G LTE Push → 32 GB SSD offline cache (~150,000 DZD/mo).',
      val: adSlots,
      setVal: setAdSlots,
      max: 10,
      unit: isFr ? 'annonceurs actifs' : 'active sponsors',
      monthly: rAds,
      color: 'bg-amber-400',
      icon: MonitorPlay,
    },
    {
      title: isFr ? '6. Partenariats & Sponsoring' : '6. Partnerships & Sponsoring',
      principle: isFr
        ? 'Contribution d’entreprises, campus ou collectivités contre visibilité ou service.'
        : 'Campus, corporate, or city contribution in exchange for visibility/service.',
      val: partnerContracts,
      setVal: setPartnerContracts,
      max: 8,
      unit: isFr ? 'partenaires actifs' : 'active partners',
      monthly: rPartners,
      color: 'bg-violet-400',
      icon: Handshake,
    },
  ];

  const pbRentedCount = powerBanks.filter((p) => p.status === 'rented').length;
  const activeBays = (bike.isParked ? 1 : 0) + (scooter.isParked ? 1 : 0);

  const kpis = [
    { label: isFr ? 'Sessions actives / usagers' : 'Active charging sessions', val: `${activeBays + 2}` },
    { label: isFr ? 'Taux d’occupation baies' : 'Bay occupancy rate', val: `${Math.round((activeBays / 2) * 100)}%` },
    { label: isFr ? 'Locations / retours Power Banks' : 'Power Bank loans / avail.', val: `${pbRentedCount} / ${6 - pbRentedCount}` },
    { label: isFr ? 'Disponibilité station' : 'Station availability', val: '99,2%' },
    { label: isFr ? 'Puissance solaire instantanée' : 'Instant solar generation', val: `${solarWatts} W` },
    { label: isFr ? 'État de charge stockage' : 'Storage battery SoC', val: `${Math.round(batterySoc)}%` },
    { label: isFr ? 'Maintenance préventive' : 'Maintenance check', val: isFr ? 'Ventilation & Terre OK' : 'Vent & Earth OK' },
  ];

  const steps6 = isFr
    ? [
        '1. Définir les besoins : nombre d’utilisateurs, appareils à alimenter et durée moyenne de service.',
        '2. Établir le bilan de puissance : choisir panneaux PV, batteries, régulateur et onduleur.',
        '3. Concevoir la structure mécanique : toiture solaire, supports vélo/trottinette, casier Power Banks et écran.',
        '4. Réaliser le câblage, les protections (disjoncteurs, différentiel, parafoudre, terre) et les sorties.',
        '5. Intégrer l’interface d’affichage et le système de gestion des accès (QR Code / NFC).',
        '6. Effectuer les essais : production solaire, autonomie, qualité de charge, sécurité, verrouillage et restitution.',
      ]
    : [
        '1. Define requirements: user volume, target devices, and average daily service hours.',
        '2. Build power balance: size PV array, storage batteries, charge controller, and inverter.',
        '3. Design mechanical frame: solar roof, bike/scooter mounts, Power Bank locker, and screen.',
        '4. Wire isolated circuits, protections (breakers, RCD, surge arrester, earthing), and outlets.',
        '5. Integrate central display interface and QR Code / NFC access control.',
        '6. Run prototype validation: solar yield, autonomy, charge quality, locking, and locker return.',
      ];

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-md p-4">
      <div className="apple-glass rounded-3xl w-full max-w-4xl max-h-[90vh] overflow-y-auto p-6 text-white">
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-white/10">
          <div>
            <div className="flex items-center gap-1.5 text-emerald-300 text-xs font-semibold mb-1">
              <TrendingUp className="w-3.5 h-3.5" />
              {isFr ? 'DOSSIER TECHNIQUE & ÉCONOMIQUE ECOCHARGE' : 'ECOCHARGE TECHNICAL & BUSINESS DOSSIER'}
            </div>
            <h2 className="font-semibold text-xl text-white">
              {isFr ? 'Dimensionnement, Sécurité & Modèle Économique' : 'Sizing, Safety & Business Model'}
            </h2>
            <p className="text-xs text-white/60 mt-0.5">
              {isFr
                ? 'Conforme au dossier académique : chaîne énergétique (Sec. 2), sécurité (Sec. 4) et 6 leviers mixtes (Sec. 5).'
                : 'Aligned with academic dossier: power chain (Sec. 2), electrical safety (Sec. 4) & 6-stream model (Sec. 5).'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowBusinessModal(false)}
            className="p-2 rounded-full bg-white/10 text-white/75 hover:text-white hover:bg-white/20"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="grid grid-cols-3 gap-1.5 bg-white/5 p-1 rounded-2xl my-4">
          {[
            {
              id: 'sizing' as DossierTab,
              label: isFr ? 'Dimensionnement & Bilan' : 'Power Sizing',
              Icon: Calculator,
            },
            {
              id: 'business' as DossierTab,
              label: isFr ? 'Modèle Éco & KPIs (Sec. 5)' : 'Business & KPIs (Sec. 5)',
              Icon: TrendingUp,
            },
            {
              id: 'realization' as DossierTab,
              label: isFr ? 'Sécurité & Réalisation (Sec. 4)' : 'Safety & Build (Sec. 4)',
              Icon: ShieldCheck,
            },
          ].map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
                tab === id ? 'bg-white text-slate-950 shadow-sm' : 'text-white/75 hover:text-white hover:bg-white/10'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span className="truncate">{label}</span>
            </button>
          ))}
        </div>

        {/* TAB 1: PARAMETRIC SIZING CALCULATOR (PDF Sec. 2) */}
        {tab === 'sizing' && (
          <div className="space-y-4">
            <div className="rounded-2xl bg-emerald-500/10 border border-emerald-400/30 p-3.5 flex items-start gap-2.5 text-xs text-emerald-100/90">
              <Info className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" />
              <span>
                {isFr
                  ? 'Périmètre maquette : la puissance des panneaux, la capacité des batteries et le nombre de prises sont calculés dynamiquement ci-dessous selon l’ensoleillement du site, la durée de service et le nombre d’usagers.'
                  : 'Concept scope: solar array power, battery storage capacity, and outlet count are parametrically estimated below from site irradiation, service duration, and user count.'}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="apple-card p-4 rounded-2xl space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-white/75 flex items-center gap-1.5">
                    <Sun className="w-3.5 h-3.5 text-amber-300" />
                    {isFr ? 'Ensoleillement site' : 'Site solar hours'}
                  </span>
                  <strong className="text-amber-300">{peakSunHours.toFixed(1)} h eq./j</strong>
                </div>
                <input
                  type="range"
                  min={2.5}
                  max={7.5}
                  step={0.1}
                  value={peakSunHours}
                  onChange={(e) => setPeakSunHours(Number(e.target.value))}
                  className="w-full eco-slider"
                />
              </div>

              <div className="apple-card p-4 rounded-2xl space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-white/75">{isFr ? 'Durée d’utilisation / jour' : 'Service duration / day'}</span>
                  <strong className="text-sky-300">{dailyServiceHours} h/j</strong>
                </div>
                <input
                  type="range"
                  min={6}
                  max={24}
                  step={1}
                  value={dailyServiceHours}
                  onChange={(e) => setDailyServiceHours(Number(e.target.value))}
                  className="w-full eco-slider"
                />
              </div>

              <div className="apple-card p-4 rounded-2xl space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-white/75">{isFr ? 'Nombre d’usagers / jour' : 'Daily users'}</span>
                  <strong className="text-emerald-300">{dailyUsers} {isFr ? 'usagers' : 'users'}</strong>
                </div>
                <input
                  type="range"
                  min={10}
                  max={100}
                  step={2}
                  value={dailyUsers}
                  onChange={(e) => setDailyUsers(Number(e.target.value))}
                  className="w-full eco-slider"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div className="apple-card p-4 rounded-2xl">
                <span className="text-[11px] text-white/60 block">{isFr ? 'Besoin journalier estimé' : 'Est. daily demand'}</span>
                <span className="font-semibold text-xl text-white">{(dailyDemandWh / 1000).toFixed(2)} kWh/j</span>
              </div>
              <div className="apple-card p-4 rounded-2xl">
                <span className="text-[11px] text-white/60 block">{isFr ? 'Panneaux PV recommandés' : 'Recommended PV'}</span>
                <span className="font-semibold text-xl text-amber-300">{recommendedPvWc.toLocaleString()} Wc</span>
              </div>
              <div className="apple-card p-4 rounded-2xl">
                <span className="text-[11px] text-white/60 block">{isFr ? 'Batteries recommandées' : 'Recommended Storage'}</span>
                <span className="font-semibold text-xl text-emerald-300">
                  {(recommendedBatWh / 1000).toFixed(1)} kWh
                </span>
              </div>
              <div className="apple-card p-4 rounded-2xl">
                <span className="text-[11px] text-white/60 block">{isFr ? 'Points de sortie requis' : 'Suggested outlets'}</span>
                <span className="font-semibold text-xl text-sky-300">{recommendedOutlets} pts</span>
              </div>
            </div>

            {/* 5-Step Functional Chain (Exact PDF Page 2 Order) */}
            <div className="apple-card p-4 rounded-2xl space-y-2.5">
              <div className="text-xs font-semibold text-white">
                {isFr ? 'Chaîne énergétique réglementaire (Section 2)' : '5-Stage Functional Energy Chain (Section 2)'}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-5 gap-2 text-[11px]">
                {[
                  isFr ? '1. Panneaux photovoltaïques' : '1. Photovoltaic Panels',
                  isFr ? '2. Régulateur de charge' : '2. Charge Controller',
                  isFr ? '3. Batteries de stockage' : '3. Storage Batteries',
                  isFr ? '4. Distribution & protections' : '4. Distribution & Safety',
                  isFr ? '5. Services ECOCHARGE' : '5. ECOCHARGE Services',
                ].map((stage, i) => (
                  <div
                    key={i}
                    className="p-2.5 rounded-xl bg-emerald-500/12 border border-emerald-400/30 text-center font-medium text-emerald-200"
                  >
                    {stage}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: 6 REVENUE STREAMS & 7 KPIs (PDF Sec. 5) */}
        {tab === 'business' && (
          <div className="space-y-4">
            <div className="rounded-2xl bg-amber-500/10 border border-amber-400/35 p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-100/90">
              <div className="flex items-start gap-2.5 flex-1 min-w-[240px]">
                <Info className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                <span>
                  {isFr
                    ? 'Note méthodologique (PDF Sec. 5) : ces 6 sources décrivent le périmètre économique mixte proposé, enrichi par la régie solaire EcoMedia™ DOOH 75" (hébergement Cloud 4G + SSD 32 Go).'
                    : 'Academic note (PDF Sec. 5): these 6 sources define the mixed model, amplified by the EcoMedia™ 75" solar DOOH totem (Cloud 4G + 32 GB SSD hosting).'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowBusinessModal(false);
                  setActivePreset('ecomedia');
                  setShowAdModal(true);
                }}
                className="px-3 py-1.5 rounded-full bg-amber-400 text-slate-950 font-semibold text-[11px] hover:bg-amber-300 transition-all flex items-center gap-1.5 shrink-0"
              >
                <MonitorPlay className="w-3.5 h-3.5" />
                {isFr ? 'Ouvrir Studio EcoMedia™' : 'Open EcoMedia™ Studio'}
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {revenueRows.map((st, idx) => {
                const Icon = st.icon;
                return (
                  <div key={idx} className="apple-card p-3.5 rounded-2xl space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <div className={`w-2 h-2 rounded-full ${st.color}`} />
                        <Icon className="w-4 h-4 text-white/80" />
                        <h3 className="text-xs font-semibold text-white">{st.title}</h3>
                      </div>
                      <span className="text-xs font-semibold text-emerald-300">{st.monthly} u./m</span>
                    </div>
                    <p className="text-[11px] text-white/60 leading-snug">{st.principle}</p>
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-white/75">
                          <strong className="text-white">{st.val}</strong> {st.unit}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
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

            <div className="h-2.5 w-full rounded-full overflow-hidden flex bg-white/10">
              {revenueRows.map((st, idx) => {
                const pct = monthlyTotal > 0 ? (st.monthly / monthlyTotal) * 100 : 100 / 6;
                return <div key={idx} className={`${st.color} transition-all duration-300`} style={{ width: `${pct}%` }} />;
              })}
            </div>

            {/* 7 Tracked KPIs from PDF Section 5 */}
            <div className="apple-card p-4 rounded-2xl space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-white">
                <Activity className="w-4 h-4 text-emerald-400" />
                {isFr ? '7 Indicateurs de suivi opérationnel (Section 5)' : '7 Operational KPIs Tracked (Section 5)'}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {kpis.map((k, i) => (
                  <div key={i} className="p-2.5 rounded-xl bg-white/5 border border-white/10">
                    <div className="text-[10px] text-white/55">{k.label}</div>
                    <div className="text-xs font-semibold text-emerald-300 mt-0.5">{k.val}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: SAFETY & 6 REALIZATION STEPS (PDF Sec. 4) */}
        {tab === 'realization' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="apple-card p-4 rounded-2xl space-y-2">
                <div className="text-xs font-semibold text-emerald-300 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4" />
                  {isFr ? 'Sécurité électrique & énergétique' : 'Electrical & Energy Safety'}
                </div>
                <ul className="space-y-1.5 text-[11px] text-white/80 leading-relaxed">
                  <li>• {isFr ? 'Disjoncteurs, fusibles, mise à la terre, protection différentielle et parafoudre.' : 'DIN breakers, fuses, earthing, RCD differential & surge arresters.'}</li>
                  <li>• {isFr ? 'Séparation et identification claire des circuits USB, 220 V et recharge véhicules.' : 'Strict separation and labeling of USB, 220V AC and vehicle circuits.'}</li>
                  <li>• {isFr ? 'Ventilation dédiée et accès maintenance verrouillé pour le parc batteries.' : 'Dedicated battery ventilation & maintenance-only locked enclosure.'}</li>
                  <li>• {isFr ? 'Boîtiers étanches résistants aux intempéries et limitation d’accès haute tension.' : 'Weatherproof IP-rated enclosures restricting access to live parts.'}</li>
                </ul>
              </div>

              <div className="apple-card p-4 rounded-2xl space-y-2">
                <div className="text-xs font-semibold text-sky-300 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" />
                  {isFr ? 'Sécurité vélos, trottinettes & Power Banks' : 'Mobility & Locker Security'}
                </div>
                <ul className="space-y-1.5 text-[11px] text-white/80 leading-relaxed">
                  <li>• {isFr ? 'Maintien mécanique antidéplacement et verrouillage automatique Fail-Secure.' : 'Anti-movement wheel/stem clamps with Fail-Secure automatic lock.'}</li>
                  <li>• {isFr ? 'Raccordement exclusif avec chargeur d’origine ou chargeur compatible vérifié.' : 'Requires original or electrically compatible charger verified prior to use.'}</li>
                  <li>• {isFr ? 'Suivi des emprunts Power Bank par QR/NFC avec enregistrement sortie/retour.' : 'QR/NFC tracking logging Power Bank borrow, duration & return check.'}</li>
                  <li>• {isFr ? 'Règles de durée, caution ou pénalité de retard pour maximiser la restitution.' : 'Duration rules, deposit & late fee option to safeguard fleet return rate.'}</li>
                </ul>
              </div>
            </div>

            <div className="apple-card p-4 rounded-2xl space-y-2.5">
              <div className="text-xs font-semibold text-amber-300 flex items-center gap-1.5">
                <ClipboardList className="w-4 h-4" />
                {isFr ? 'Travail de conception — 6 étapes de réalisation (Section 4)' : 'Engineering Workflow — 6 Realization Steps (Section 4)'}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-[11px] text-white/85">
                {steps6.map((s, i) => (
                  <div key={i} className="p-2.5 rounded-xl bg-white/5 border border-white/10">
                    {s}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
