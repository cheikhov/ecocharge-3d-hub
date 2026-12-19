import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Calculator,
  Camera,
  CameraOff,
  ChevronLeft,
  ChevronRight,
  Circle,
  Cpu,
  FlipHorizontal2,
  Ruler,
  Square,
  Users,
  Video,
  X,
  Zap,
} from 'lucide-react';
import { PITCH_STEPS, useStationStore } from '../../store/useStationStore';

export const PitchModeStudio: React.FC = () => {
  const {
    lang,
    setLang,
    pitchStep,
    setPitchStep,
    nextPitchStep,
    prevPitchStep,
    setPitchMode,
    showDimensions,
    setShowDimensions,
    activeScenario,
    setActiveScenario,
    viewMode,
    setViewMode,
    showEnergyFlow,
    setShowEnergyFlow,
    solarWatts,
    batterySoc,
    setShowBusinessModal,
  } = useStationStore();

  const isFr = lang === 'fr';
  const step = PITCH_STEPS[pitchStep] ?? PITCH_STEPS[0];

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const camStreamRef = useRef<MediaStream | null>(null);
  const [camActive, setCamActive] = useState(false);
  const [camError, setCamError] = useState<string | null>(null);
  const [mirrored, setMirrored] = useState(true);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const recStreamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const [recording, setRecording] = useState(false);

  const stopCamera = useCallback(() => {
    camStreamRef.current?.getTracks().forEach((t) => t.stop());
    camStreamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setCamActive(false);
  }, []);

  const startCamera = useCallback(async () => {
    setCamError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCamError(isFr ? 'Webcam non disponible dans ce navigateur.' : 'Webcam unavailable in this browser.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' },
        audio: false,
      });
      camStreamRef.current = stream;
      setCamActive(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      });
    } catch {
      setCamError(
        isFr
          ? 'Accès caméra refusé ou aucune webcam détectée (utilisez OBS ou autorisez la caméra).'
          : 'Camera permission denied or no webcam found (use OBS or allow camera access).'
      );
    }
  }, [isFr]);

  const stopRecording = useCallback(() => {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
    recStreamRef.current?.getTracks().forEach((t) => t.stop());
    recStreamRef.current = null;
    setRecording(false);
  }, []);

  const startRecording = useCallback(async () => {
    if (!navigator.mediaDevices?.getDisplayMedia) return;
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: 30 },
        audio: true,
      });
      recStreamRef.current = stream;
      chunksRef.current = [];
      const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
        ? 'video/webm;codecs=vp9'
        : 'video/webm';
      const rec = new MediaRecorder(stream, { mimeType: mime });
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      rec.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: 'video/webm' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `ecocharge-pitch-${new Date().toISOString().slice(0, 10)}.webm`;
        a.click();
        URL.revokeObjectURL(url);
        setRecording(false);
      };
      stream.getVideoTracks()[0]?.addEventListener('ended', () => stopRecording());
      recorderRef.current = rec;
      rec.start();
      setRecording(true);
    } catch {
      // User cancelled screen capture dialog
    }
  }, [stopRecording]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') nextPitchStep();
      else if (e.key === 'ArrowLeft') prevPitchStep();
      else if (e.key === 'Escape') setPitchMode(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [nextPitchStep, prevPitchStep, setPitchMode]);

  useEffect(() => {
    return () => {
      stopCamera();
      stopRecording();
    };
  }, [stopCamera, stopRecording]);

  const peopleOn = activeScenario !== 'none';
  const xrayOn = viewMode === 'xray';

  return (
    <aside className="w-[340px] lg:w-[390px] xl:w-[420px] shrink-0 h-full bg-[#0a0f14] border-l border-white/10 text-white flex flex-col justify-between p-4 overflow-y-auto z-30">
      <div className="space-y-3.5">
        {/* Top Studio Bar */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center">
              <Video className="w-3.5 h-3.5 text-emerald-400" />
            </div>
            <div>
              <div className="text-xs font-semibold tracking-tight text-white">
                {isFr ? 'Studio Présentation · Split-Screen' : 'Pitch Studio · Split-Screen'}
              </div>
              <div className="text-[10px] text-white/50">
                {(solarWatts / 1000).toFixed(2)} kW · LiFePO4 {Math.round(batterySoc)}%
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setLang(isFr ? 'en' : 'fr')}
              className="px-2 py-1 rounded-md bg-white/10 hover:bg-white/15 text-[10px] font-semibold text-white/80"
            >
              {lang.toUpperCase()}
            </button>
            <button
              type="button"
              onClick={() => setPitchMode(false)}
              title={isFr ? 'Quitter le mode Pitch' : 'Exit Pitch Mode'}
              className="p-1.5 rounded-lg bg-white/10 hover:bg-red-500/25 text-white/75 hover:text-red-300 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Presenter Webcam Window (Split-Screen Right Pane) */}
        <div className="relative aspect-[16/10] w-full rounded-2xl overflow-hidden bg-slate-900/90 border border-white/12 shadow-inner">
          {camActive ? (
            <>
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className={`w-full h-full object-cover ${mirrored ? '-scale-x-100' : ''}`}
              />
              <div className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-full bg-black/65 backdrop-blur-md border border-emerald-400/40 flex items-center gap-1.5 text-[10px] font-medium text-emerald-300">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                {isFr ? 'Porteur du projet' : 'Project Owner'}
              </div>
              <div className="absolute top-2.5 right-2.5 flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setMirrored((m) => !m)}
                  title={isFr ? 'Inverser miroir' : 'Mirror camera'}
                  className="p-1.5 rounded-lg bg-black/60 hover:bg-black/80 text-white/80"
                >
                  <FlipHorizontal2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={stopCamera}
                  title={isFr ? 'Couper la caméra' : 'Stop camera'}
                  className="p-1.5 rounded-lg bg-black/60 hover:bg-red-600/80 text-white/80"
                >
                  <CameraOff className="w-3.5 h-3.5" />
                </button>
              </div>
            </>
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center gap-2.5 bg-gradient-to-br from-slate-900 via-slate-900 to-emerald-950/35">
              <div className="w-11 h-11 rounded-full bg-white/5 border border-white/10 flex items-center justify-center">
                <Camera className="w-5 h-5 text-emerald-400" />
              </div>
              <div>
                <div className="text-xs font-semibold text-white">
                  {isFr ? 'Caméra du porteur de projet' : 'Presenter Camera Slot'}
                </div>
                <div className="text-[11px] text-white/50 mt-0.5 leading-snug">
                  {isFr
                    ? 'Affichez-vous ici à côté du modèle 3D pour la vidéo du concours ou OBS.'
                    : 'Appear right beside the 3D hub for your competition pitch or OBS capture.'}
                </div>
              </div>
              <button
                type="button"
                onClick={startCamera}
                className="px-3.5 py-1.5 rounded-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold transition-colors flex items-center gap-1.5"
              >
                <Camera className="w-3.5 h-3.5" />
                <span>{isFr ? 'Activer ma Caméra' : 'Enable Webcam'}</span>
              </button>
              {camError && <p className="text-[10px] text-amber-300/90 max-w-[260px]">{camError}</p>}
            </div>
          )}
        </div>

        {/* Step Progress Selector (Manual — Zero Auto-Spin) */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-semibold text-emerald-300">{step.badge[lang]}</span>
            <span className="text-white/45 font-mono">
              {pitchStep + 1} / {PITCH_STEPS.length}
            </span>
          </div>
          <div className="grid grid-cols-5 gap-1.5">
            {PITCH_STEPS.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setPitchStep(idx)}
                className={`h-2 rounded-full transition-all ${
                  idx === pitchStep
                    ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.7)]'
                    : idx < pitchStep
                      ? 'bg-emerald-500/45 hover:bg-emerald-400/65'
                      : 'bg-white/15 hover:bg-white/25'
                }`}
                title={s.title[lang]}
              />
            ))}
          </div>
        </div>

        {/* Active Step Talking Points Card */}
        <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-3.5 space-y-2.5">
          <h2 className="text-sm font-semibold text-white tracking-tight">{step.title[lang]}</h2>
          <ul className="space-y-2">
            {step.bullets[lang].map((line, i) => (
              <li key={i} className="flex items-start gap-2 text-xs text-slate-200/90 leading-relaxed">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 mt-1.5 shrink-0" />
                <span>{line}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Quick Live Scene Toggles */}
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => setShowDimensions(!showDimensions)}
            className={`px-2.5 py-2 rounded-xl text-[11px] font-medium flex items-center justify-center gap-1.5 border transition-colors ${
              showDimensions
                ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                : 'bg-white/[0.04] border-white/10 text-white/70 hover:text-white'
            }`}
          >
            <Ruler className="w-3.5 h-3.5" />
            <span>{isFr ? 'Cotes 3D' : '3D Dimensions'}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveScenario(peopleOn ? 'none' : 'all')}
            className={`px-2.5 py-2 rounded-xl text-[11px] font-medium flex items-center justify-center gap-1.5 border transition-colors ${
              peopleOn
                ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                : 'bg-white/[0.04] border-white/10 text-white/70 hover:text-white'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>{isFr ? 'Usagers 3D' : '3D Users'}</span>
          </button>

          <button
            type="button"
            onClick={() => setViewMode(xrayOn ? 'normal' : 'xray')}
            className={`px-2.5 py-2 rounded-xl text-[11px] font-medium flex items-center justify-center gap-1.5 border transition-colors ${
              xrayOn
                ? 'bg-sky-500/20 border-sky-400/50 text-sky-200'
                : 'bg-white/[0.04] border-white/10 text-white/70 hover:text-white'
            }`}
          >
            <Cpu className="w-3.5 h-3.5" />
            <span>{isFr ? 'Circuit X-Ray' : 'Circuit X-Ray'}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowEnergyFlow(!showEnergyFlow)}
            className={`px-2.5 py-2 rounded-xl text-[11px] font-medium flex items-center justify-center gap-1.5 border transition-colors ${
              showEnergyFlow
                ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                : 'bg-white/[0.04] border-white/10 text-white/70 hover:text-white'
            }`}
          >
            <Zap className="w-3.5 h-3.5" />
            <span>{isFr ? 'Flux Énergie' : 'Energy Flow'}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowBusinessModal(true)}
            className="col-span-2 px-2.5 py-2 rounded-xl text-[11px] font-medium flex items-center justify-center gap-1.5 border bg-white/[0.04] border-white/15 text-emerald-200 hover:bg-emerald-500/15 transition-colors"
          >
            <Calculator className="w-3.5 h-3.5" />
            <span>{isFr ? 'Calculateur Dimensionnement & Dossier' : 'Sizing Calculator & Academic Dossier'}</span>
          </button>
        </div>
      </div>

      {/* Bottom Calm Navigation + Record Button */}
      <div className="pt-3 mt-3 border-t border-white/10 space-y-2">
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={pitchStep === 0}
            onClick={prevPitchStep}
            className="py-2.5 px-3 rounded-xl bg-white/10 hover:bg-white/15 disabled:opacity-35 disabled:cursor-not-allowed text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>{isFr ? 'Précédent' : 'Previous'}</span>
          </button>

          <button
            type="button"
            disabled={pitchStep === PITCH_STEPS.length - 1}
            onClick={nextPitchStep}
            className="py-2.5 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-35 disabled:cursor-not-allowed text-slate-950 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
          >
            <span>{isFr ? 'Étape Suivante' : 'Next Step'}</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <button
          type="button"
          onClick={recording ? stopRecording : startRecording}
          className={`w-full py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 border transition-colors ${
            recording
              ? 'bg-red-500/20 border-red-400/60 text-red-200 hover:bg-red-500/30'
              : 'bg-white/[0.04] border-white/12 text-white/80 hover:bg-white/10'
          }`}
        >
          {recording ? (
            <>
              <Square className="w-3.5 h-3.5 fill-current text-red-400" />
              <span>{isFr ? 'Arrêter & Télécharger (.webm)' : 'Stop & Save Recording (.webm)'}</span>
            </>
          ) : (
            <>
              <Circle className="w-3.5 h-3.5 fill-red-500 text-red-500" />
              <span>{isFr ? 'Enregistrer la Présentation (.webm)' : 'Record Pitch Video (.webm)'}</span>
            </>
          )}
        </button>

        <div className="text-[10px] text-center text-white/40">
          {isFr
            ? 'Caméra stable · Utilisez ← / → pour changer de vue uniquement quand vous parlez'
            : 'Steady camera · Use ← / → keys to transition only when speaking'}
        </div>
      </div>
    </aside>
  );
};
