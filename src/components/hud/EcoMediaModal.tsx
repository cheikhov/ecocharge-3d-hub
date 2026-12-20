import React, { useRef, useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  Cpu,
  HardDrive,
  ImagePlus,
  MonitorPlay,
  PlusCircle,
  Radio,
  RefreshCw,
  Sun,
  TrendingUp,
  X,
} from 'lucide-react';
import { AdCampaign, useStationStore } from '../../store/useStationStore';

const ACCENT_PRESETS = [
  { label: 'Émeraude', accent: '#22c55e', bgTop: '#062c21', bgBottom: '#04131a' },
  { label: 'Bleu Azur', accent: '#38bdf8', bgTop: '#082a45', bgBottom: '#041322' },
  { label: 'Or Solaire', accent: '#f59e0b', bgTop: '#2d2106', bgBottom: '#130e04' },
  { label: 'Violet Tech', accent: '#c084fc', bgTop: '#2e1045', bgBottom: '#120822' },
];

export const EcoMediaModal: React.FC = () => {
  const {
    lang,
    showAdModal,
    setShowAdModal,
    adCampaigns,
    activeAdId,
    setActiveAdId,
    autoRotateAds,
    setAutoRotateAds,
    addOrReplaceAd,
    setActivePreset,
  } = useStationStore();

  const [tab, setTab] = useState<'studio' | 'hosting'>('studio');
  const [customSponsor, setCustomSponsor] = useState('DJEZZY CAMPUS 5G');
  const [customHeadline, setCustomHeadline] = useState('Internet Ultra-Rapide pour Étudiants');
  const [customSubline, setCustomSubline] = useState(
    'Rechargez sur ECOCHARGE & profitez de 15 Go offerts chaque semaine.'
  );
  const [customCta, setCustomCta] = useState('Activer l’offre *555#');
  const [customRate, setCustomRate] = useState(42000);
  const [themeIdx, setThemeIdx] = useState(0);
  const [justPublished, setJustPublished] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!showAdModal) return null;
  const isFr = lang === 'fr';

  const totalMonthlyDzd = adCampaigns.reduce((sum, c) => sum + c.monthlyDzd, 0);
  const activeCampaign = adCampaigns.find((c) => c.id === activeAdId) ?? adCampaigns[0];

  const handlePublishCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const theme = ACCENT_PRESETS[themeIdx] ?? ACCENT_PRESETS[0];
    const newAd: AdCampaign = {
      id: `custom-${Date.now()}`,
      sponsor: customSponsor.trim() || 'PARTENAIRE LOCAL',
      categoryFr: 'Campagne Personnalisée',
      categoryEn: 'Custom Sponsor Campaign',
      headlineFr: customHeadline.trim() || 'Offre Spéciale Éco-Station',
      headlineEn: customHeadline.trim() || 'Special Eco-Hub Offer',
      sublineFr: customSubline.trim(),
      sublineEn: customSubline.trim(),
      ctaFr: customCta.trim() || 'En savoir plus',
      ctaEn: customCta.trim() || 'Learn more',
      badgeText: 'DIFFUSION CLOUD 4G DIRECT',
      monthlyDzd: Number(customRate) || 35000,
      bgTop: theme.bgTop,
      bgBottom: theme.bgBottom,
      accent: theme.accent,
    };
    addOrReplaceAd(newAd);
    setAutoRotateAds(false);
    setActivePreset('ecomedia');
    setJustPublished(true);
    window.setTimeout(() => setJustPublished(false), 2400);
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) return;
      const baseName = file.name.replace(/\.[^.]+$/, '').toUpperCase().slice(0, 26) || 'AFFICHE IMPORTÉE';
      const theme = ACCENT_PRESETS[themeIdx] ?? ACCENT_PRESETS[0];
      const uploadedAd: AdCampaign = {
        id: `upload-${Date.now()}`,
        sponsor: baseName,
        categoryFr: 'Affiche Haute Définition Importée',
        categoryEn: 'Uploaded HD Poster Creative',
        headlineFr: baseName,
        headlineEn: baseName,
        sublineFr: 'Diffusée instantanément sur l’écran 75" EcoMedia™ DOOH',
        sublineEn: 'Broadcast live on the 75" EcoMedia™ DOOH totem',
        ctaFr: 'Campagne Active',
        ctaEn: 'Live Campaign',
        badgeText: 'AFFICHE HD · CLOUD SYNC',
        monthlyDzd: Number(customRate) || 40000,
        bgTop: theme.bgTop,
        bgBottom: theme.bgBottom,
        accent: theme.accent,
        imageDataUrl: dataUrl,
      };
      addOrReplaceAd(uploadedAd);
      setAutoRotateAds(false);
      setActivePreset('ecomedia');
      setJustPublished(true);
      window.setTimeout(() => setJustPublished(false), 2400);
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-md">
      <div className="relative w-full max-w-3xl max-h-[88vh] rounded-3xl bg-slate-950/95 border border-emerald-400/30 shadow-[0_25px_70px_rgba(0,0,0,0.75)] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-emerald-500/20 border border-emerald-400/35 flex items-center justify-center">
              <MonitorPlay className="w-5 h-5 text-emerald-300" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-white">
                  {isFr
                    ? 'EcoMedia™ DOOH — Régie Publicitaire & Hébergement Cloud'
                    : 'EcoMedia™ DOOH — Smart Ad Studio & Cloud Hosting'}
                </h2>
                <span className="px-2 py-0.5 rounded-full bg-emerald-400/15 border border-emerald-400/30 text-[10px] font-semibold text-emerald-300">
                  {totalMonthlyDzd.toLocaleString('fr-FR')} DA / {isFr ? 'mois' : 'mo'}
                </span>
              </div>
              <p className="text-xs text-slate-400">
                {isFr
                  ? 'Totem 75" haute luminosité (aile droite de la station) · Remplacez les publicités en direct'
                  : '75" high-brightness right-wing solar totem · Replace & schedule live ads in one click'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowAdModal(false)}
            className="p-2 rounded-full bg-white/5 hover:bg-white/15 text-slate-300 hover:text-white transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Sub-navigation Tabs */}
        <div className="px-6 pt-3 pb-2 border-b border-white/10 flex items-center justify-between gap-3 flex-wrap">
          <div className="bg-white/5 p-1 rounded-full flex items-center gap-1">
            <button
              type="button"
              onClick={() => setTab('studio')}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all ${
                tab === 'studio' ? 'bg-emerald-400 text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              {isFr ? '1. Remplacer / Importer une Pub' : '1. Replace / Upload Live Ad'}
            </button>
            <button
              type="button"
              onClick={() => setTab('hosting')}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all ${
                tab === 'hosting' ? 'bg-emerald-400 text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              {isFr ? '2. Architecture d’Hébergement & Revenus' : '2. Hosting Architecture & Revenue'}
            </button>
          </div>

          <button
            type="button"
            onClick={() => setAutoRotateAds(!autoRotateAds)}
            className={`px-3 py-1.5 rounded-full text-xs font-medium border flex items-center gap-1.5 transition-all ${
              autoRotateAds
                ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200'
                : 'bg-white/5 border-white/15 text-slate-300 hover:text-white'
            }`}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${autoRotateAds ? 'animate-spin' : ''}`} />
            <span>
              {isFr
                ? autoRotateAds
                  ? 'Rotation Auto (8s) : ACTIVE'
                  : 'Rotation Auto : PAUSE (Affiche fixe)'
                : autoRotateAds
                  ? 'Auto-Loop (8s): ON'
                  : 'Auto-Loop: PAUSED (Pinned)'}
            </span>
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-5">
          {tab === 'studio' ? (
            <>
              {/* Active Live Campaign Picker */}
              <div>
                <div className="flex items-center justify-between mb-2.5">
                  <span className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
                    {isFr
                      ? `Playlist Active sur le Totem 3D (${adCampaigns.length} campagnes)`
                      : `Live 3D Totem Playlist (${adCampaigns.length} campaigns)`}
                  </span>
                  {justPublished && (
                    <span className="text-xs font-semibold text-emerald-400 flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {isFr ? 'Diffusé en direct sur le totem 3D !' : 'Pushed live to 3D totem!'}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {adCampaigns.map((camp) => {
                    const selected = camp.id === activeCampaign?.id;
                    return (
                      <button
                        key={camp.id}
                        type="button"
                        onClick={() => {
                          setActiveAdId(camp.id);
                          setAutoRotateAds(false);
                          setActivePreset('ecomedia');
                        }}
                        className={`text-left p-3.5 rounded-2xl border transition-all flex items-start justify-between gap-3 ${
                          selected
                            ? 'bg-emerald-500/15 border-emerald-400 shadow-[0_0_20px_rgba(16,185,129,0.2)]'
                            : 'bg-white/5 border-white/10 hover:bg-white/10'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: camp.accent }}
                            />
                            <span className="text-xs font-bold text-white truncate">{camp.sponsor}</span>
                          </div>
                          <p className="text-[11.5px] text-slate-300 mt-1 truncate">
                            {isFr ? camp.headlineFr : camp.headlineEn}
                          </p>
                          <span className="inline-block mt-1.5 text-[10.5px] font-semibold text-emerald-300">
                            {camp.monthlyDzd.toLocaleString('fr-FR')} DA / {isFr ? 'mois' : 'mo'}
                          </span>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold shrink-0 ${
                            selected ? 'bg-emerald-400 text-slate-950' : 'bg-white/10 text-slate-300'
                          }`}
                        >
                          {selected ? (isFr ? 'EN DIRECT' : 'LIVE') : isFr ? 'Afficher' : 'Show'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Upload Poster Image OR Create Custom Sponsor Ad */}
              <div className="grid grid-cols-1 md:grid-cols-5 gap-4 pt-2 border-t border-white/10">
                {/* Direct Image Upload */}
                <div className="md:col-span-2 rounded-2xl bg-white/5 border border-dashed border-emerald-400/40 p-4 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center gap-2 text-emerald-300 font-semibold text-xs mb-1.5">
                      <ImagePlus className="w-4 h-4" />
                      <span>{isFr ? 'Importer une Affiche Image' : 'Upload Poster Image'}</span>
                    </div>
                    <p className="text-[11.5px] text-slate-300 leading-relaxed">
                      {isFr
                        ? 'Téléversez n’importe quelle image (PNG, JPG, WEBP) pour remplacer immédiatement l’écran publicitaire 75" sur la station 3D.'
                        : 'Upload any PNG, JPG, or WEBP poster from your device to instantly replace the 75" ad screen on the 3D station.'}
                    </p>
                  </div>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleImageUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="mt-4 w-full py-2.5 px-3 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold text-xs flex items-center justify-center gap-2 transition-all"
                  >
                    <ImagePlus className="w-4 h-4" />
                    <span>{isFr ? 'Choisir une image (PNG/JPG)…' : 'Choose Image File…'}</span>
                  </button>
                </div>

                {/* Live Custom Ad Generator Form */}
                <form
                  onSubmit={handlePublishCustom}
                  className="md:col-span-3 rounded-2xl bg-white/5 border border-white/10 p-4 space-y-2.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-white flex items-center gap-1.5">
                      <PlusCircle className="w-3.5 h-3.5 text-emerald-400" />
                      {isFr ? 'Ou générer une campagne sur mesure' : 'Or create a custom sponsor ad'}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {ACCENT_PRESETS.map((p, idx) => (
                        <button
                          key={p.label}
                          type="button"
                          onClick={() => setThemeIdx(idx)}
                          title={p.label}
                          className={`w-4 h-4 rounded-full border-2 transition-transform ${
                            themeIdx === idx ? 'border-white scale-125' : 'border-transparent opacity-70'
                          }`}
                          style={{ backgroundColor: p.accent }}
                        />
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={customSponsor}
                      onChange={(e) => setCustomSponsor(e.target.value)}
                      placeholder={isFr ? 'Nom de la marque' : 'Brand / Sponsor'}
                      className="px-3 py-1.5 rounded-xl bg-slate-900/90 border border-white/15 text-xs text-white focus:outline-none focus:border-emerald-400"
                    />
                    <input
                      type="number"
                      value={customRate}
                      onChange={(e) => setCustomRate(Number(e.target.value))}
                      placeholder="Tarif DA/mois"
                      className="px-3 py-1.5 rounded-xl bg-slate-900/90 border border-white/15 text-xs text-emerald-300 font-semibold focus:outline-none focus:border-emerald-400"
                    />
                  </div>

                  <input
                    type="text"
                    value={customHeadline}
                    onChange={(e) => setCustomHeadline(e.target.value)}
                    placeholder={isFr ? 'Titre principal de la publicité' : 'Main ad headline'}
                    className="w-full px-3 py-1.5 rounded-xl bg-slate-900/90 border border-white/15 text-xs text-white focus:outline-none focus:border-emerald-400"
                  />

                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={customCta}
                      onChange={(e) => setCustomCta(e.target.value)}
                      placeholder={isFr ? 'Bouton action (CTA)' : 'Call to action'}
                      className="px-3 py-1.5 rounded-xl bg-slate-900/90 border border-white/15 text-xs text-white focus:outline-none focus:border-emerald-400"
                    />
                    <button
                      type="submit"
                      className="py-1.5 px-3 rounded-xl bg-emerald-500/25 hover:bg-emerald-500/35 border border-emerald-400/50 text-emerald-200 font-semibold text-xs transition-all"
                    >
                      {isFr ? 'Diffuser sur la Station 3D' : 'Push Live to 3D Hub'}
                    </button>
                  </div>
                </form>
              </div>
            </>
          ) : (
            /* TAB 2: Technical Ad Hosting Architecture & Revenue Model Explanation */
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-4 rounded-2xl bg-white/5 border border-white/10 space-y-1.5">
                  <div className="flex items-center gap-2 text-sky-300 font-semibold text-xs">
                    <Cloud className="w-4 h-4" />
                    <span>
                      {isFr
                        ? '1. Hébergement Cloud CMS (EcoMedia Cloud)'
                        : '1. Cloud CMS Hosting (EcoMedia Cloud)'}
                    </span>
                  </div>
                  <p className="text-[11.5px] text-slate-300 leading-relaxed">
                    {isFr
                      ? 'Les visuels (PNG, WebP, vidéos MP4 légères) et plannings horaires sont hébergés sur un stockage objet Cloud + CDN (Cloudflare R2 / Supabase) accessible via un tableau de bord web sécurisé.'
                      : 'Ad creatives (PNG, WebP, lightweight MP4) and dayparting schedules are hosted on Cloud Object Storage + CDN (Cloudflare R2 / Supabase) managed from a central web dashboard.'}
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-white/5 border border-white/10 space-y-1.5">
                  <div className="flex items-center gap-2 text-emerald-300 font-semibold text-xs">
                    <Radio className="w-4 h-4" />
                    <span>
                      {isFr ? '2. Synchronisation 4G LTE M2M à Distance' : '2. Remote 4G LTE M2M Push Sync'}
                    </span>
                  </div>
                  <p className="text-[11.5px] text-slate-300 leading-relaxed">
                    {isFr
                      ? 'Chaque station intègre un modem industriel 4G LTE (carte SIM M2M Mobilis/Djezzy). Dès qu’une affiche est remplacée dans le Cloud, le totem la télécharge automatiquement via WebSocket/HTTPS signé.'
                      : 'Each station includes an industrial 4G LTE M2M modem. Whenever an ad is replaced in the Cloud, the totem pulls the new signed creative automatically over HTTPS/WebSocket.'}
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-white/5 border border-white/10 space-y-1.5">
                  <div className="flex items-center gap-2 text-amber-300 font-semibold text-xs">
                    <HardDrive className="w-4 h-4" />
                    <span>
                      {isFr
                        ? '3. Cache SSD Local 32 Go (Zéro Coupure Hors-Ligne)'
                        : '3. 32 GB Local Edge SSD Cache (Offline-First)'}
                    </span>
                  </div>
                  <p className="text-[11.5px] text-slate-300 leading-relaxed">
                    {isFr
                      ? 'Un mini-contrôleur industriel Linux (Raspberry Pi CM4 + SSD NVMe 32 Go) stocke toute la playlist localement : les publicités tournent à 60 fps 24h/24 sans consommer de forfait 4G en continu, même si le réseau coupe.'
                      : 'An industrial Linux controller (Raspberry Pi CM4 + 32 GB SSD) caches the full playlist locally so ads play 24/7 with zero continuous 4G data drain, even during network drops.'}
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-white/5 border border-white/10 space-y-1.5">
                  <div className="flex items-center gap-2 text-purple-300 font-semibold text-xs">
                    <Sun className="w-4 h-4" />
                    <span>
                      {isFr
                        ? '4. Dalle 75" Auto-Alimentée par le Toit Solaire'
                        : '4. 100% Solar-Powered 75" Outdoor Screen'}
                    </span>
                  </div>
                  <p className="text-[11.5px] text-slate-300 leading-relaxed">
                    {isFr
                      ? 'Capteur de luminosité ambiante adaptatif (3 500 nits plein soleil → 600 nits la nuit, < 85 W moyens) alimenté directement par la toiture solaire 2,4 kWc et les batteries LiFePO4.'
                      : 'Adaptive ambient brightness sensor (3,500 nits midday → 600 nits night, < 85 W avg) powered directly by the 2.4 kWp solar roof and LiFePO4 battery bank.'}
                  </p>
                </div>
              </div>

              {/* Financial Yield Summary */}
              <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-400/30 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <TrendingUp className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                  <div>
                    <h4 className="text-xs font-bold text-white">
                      {isFr
                        ? 'Rentabilité Directe : Le Totem EcoMedia™ Finance la Station'
                        : 'Direct Profitability: EcoMedia™ Funds Station Operations'}
                    </h4>
                    <p className="text-[11.5px] text-slate-300 mt-0.5">
                      {isFr
                        ? `${adCampaigns.length} annonceurs en rotation génèrent ${totalMonthlyDzd.toLocaleString('fr-FR')} DA/mois (${(totalMonthlyDzd * 12).toLocaleString('fr-FR')} DA/an), couvrant 100 % de la maintenance tout en gardant la recharge abordable.`
                        : `${adCampaigns.length} rotating sponsors generate ${totalMonthlyDzd.toLocaleString('en-US')} DZD/month (${(totalMonthlyDzd * 12).toLocaleString('en-US')} DZD/year), covering 100% of maintenance while keeping charging affordable.`}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 text-emerald-300 text-xs font-bold shrink-0">
                  <Cpu className="w-4 h-4" />
                  <span>{(totalMonthlyDzd * 12).toLocaleString('fr-FR')} DA / an</span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
