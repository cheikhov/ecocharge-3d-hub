import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Download,
  Maximize2,
  Minimize2,
  MonitorPlay,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useStationStore } from '../../store/useStationStore';
import { ExplainerLang, STORY_CHAPTERS } from '../../utils/cinematicStory';

export const StationExplainer: React.FC = () => {
  const {
    setPitchMode,
    setCinematicMode,
    setActivePreset,
    setViewMode,
    setShowDimensions,
    setActiveScenario,
    setShowBusinessModal,
    setShowKioskModal,
    setShowAdModal,
    setCinematicShot,
    triggerBikeAnim,
    triggerScooterAnim,
    triggerLaptopAnim,
    triggerPowerBankAnim,
  } = useStationStore();

  const [stepIdx, setStepIdx] = useState(0);
  const [expLang, setExpLang] = useState<ExplainerLang>('fr');
  const [autoPlay, setAutoPlay] = useState(true);
  const [voiceOn, setVoiceOn] = useState(true);
  const [minimized, setMinimized] = useState(false);
  const [audioProgress, setAudioProgress] = useState(0);
  const [isSpeaking, setIsSpeaking] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const autoAdvanceTimerRef = useRef<number | null>(null);

  const chapter = STORY_CHAPTERS[stepIdx] ?? STORY_CHAPTERS[0];
  const copy = chapter[expLang];
  const isRtl = expLang === 'ar';
  const Icon = chapter.Icon;
  // Automatically dock on the opposite side of the focused subject so the active zone is NEVER covered!
  const dockRight = chapter.id === 'bike' || chapter.id === 'laptop';
  const sidePosClass = dockRight ? 'right-4' : 'left-4';

  const stopAudio = useCallback(() => {
    if (autoAdvanceTimerRef.current !== null) {
      window.clearTimeout(autoAdvanceTimerRef.current);
      autoAdvanceTimerRef.current = null;
    }
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current.onended = null;
      audioRef.current.ontimeupdate = null;
      audioRef.current.onerror = null;
      audioRef.current = null;
    }
    setIsSpeaking(false);
    setAudioProgress(0);
  }, []);

  // Synchronize cinematic multi-shot camera director, view mode & live story actions per chapter!
  useEffect(() => {
    setActiveScenario('all');
    setCinematicShot(stepIdx);
    setActivePreset(chapter.preset);
    setViewMode(chapter.viewMode);
    setShowDimensions(Boolean(chapter.showDimensions));

    if (chapter.id === 'bike') {
      triggerBikeAnim('arrive');
    } else if (chapter.id === 'scooter') {
      triggerScooterAnim('arrive');
    } else if (chapter.id === 'laptop') {
      triggerLaptopAnim('arrive');
    } else if (chapter.id === 'phone') {
      triggerPowerBankAnim();
    }
  }, [
    stepIdx,
    chapter,
    setActivePreset,
    setActiveScenario,
    setCinematicShot,
    setShowDimensions,
    setViewMode,
    triggerBikeAnim,
    triggerLaptopAnim,
    triggerPowerBankAnim,
    triggerScooterAnim,
  ]);

  // Play studio-quality neural narration MP3 (Google Gemini 3.8 Studio Voices)
  useEffect(() => {
    stopAudio();

    if (!voiceOn) {
      if (autoPlay && stepIdx < STORY_CHAPTERS.length - 1) {
        autoAdvanceTimerRef.current = window.setTimeout(() => {
          setStepIdx((prev) => Math.min(STORY_CHAPTERS.length - 1, prev + 1));
        }, 9000);
      }
      return () => stopAudio();
    }

    const url = `/audio/explainer/${expLang}_${chapter.audioSlug}.mp3`;
    const audio = new Audio(url);
    audio.preload = 'auto';
    audio.volume = 0.94;
    audioRef.current = audio;

    audio.ontimeupdate = () => {
      if (audio.duration && Number.isFinite(audio.duration)) {
        setAudioProgress(Math.min(1, audio.currentTime / audio.duration));
      }
    };

    audio.onplay = () => setIsSpeaking(true);
    audio.onpause = () => setIsSpeaking(false);

    audio.onended = () => {
      setIsSpeaking(false);
      setAudioProgress(1);
      if (autoPlay && stepIdx < STORY_CHAPTERS.length - 1) {
        autoAdvanceTimerRef.current = window.setTimeout(() => {
          setStepIdx((prev) => Math.min(STORY_CHAPTERS.length - 1, prev + 1));
        }, 1100);
      } else if (stepIdx >= STORY_CHAPTERS.length - 1) {
        setAutoPlay(false);
      }
    };

    audio.onerror = () => {
      setIsSpeaking(false);
    };

    audio.play().catch(() => {
      setIsSpeaking(false);
    });

    return () => stopAudio();
  }, [voiceOn, expLang, stepIdx, chapter.audioSlug, autoPlay, stopAudio]);

  useEffect(() => () => stopAudio(), [stopAudio]);

  const handleClose = () => {
    stopAudio();
    setPitchMode(false);
  };

  const handleExportMp4 = () => {
    stopAudio();
    setPitchMode(false);
    setCinematicMode(true);
  };

  const handleChapterAction = () => {
    if (chapter.id === 'kiosk') {
      setShowKioskModal(true);
    } else if (chapter.id === 'bike') {
      triggerBikeAnim('arrive');
      setCinematicShot(3);
    } else if (chapter.id === 'scooter') {
      triggerScooterAnim('arrive');
      setCinematicShot(4);
    } else if (chapter.id === 'laptop') {
      triggerLaptopAnim('arrive');
      setCinematicShot(5);
    } else if (chapter.id === 'phone') {
      triggerPowerBankAnim();
      setCinematicShot(6);
    } else if (chapter.id === 'ecomedia') {
      setShowAdModal(true);
    } else if (chapter.id === 'business') {
      setShowBusinessModal(true);
    }
  };

  const goPrev = () => setStepIdx((i) => Math.max(0, i - 1));
  const goNext = () => setStepIdx((i) => Math.min(STORY_CHAPTERS.length - 1, i + 1));

  if (minimized) {
    return (
      <div
        dir={isRtl ? 'rtl' : 'ltr'}
        className={`fixed ${sidePosClass} top-20 z-30 flex items-center gap-1.5 rounded-full bg-slate-950/90 backdrop-blur-xl border border-white/15 px-3 py-1.5 shadow-2xl transition-all duration-300`}
      >
        <span
          className={`w-2 h-2 rounded-full ${
            isSpeaking ? 'bg-emerald-400 animate-pulse' : 'bg-emerald-400/50'
          }`}
        />
        <span className="text-[11px] font-semibold text-white whitespace-nowrap max-w-[140px] truncate">
          {copy.tag}
        </span>
        <button
          type="button"
          onClick={() => setExpLang(expLang === 'fr' ? 'ar' : 'fr')}
          className="px-2 py-0.5 rounded-full bg-emerald-400/20 text-emerald-300 text-[10px] font-semibold hover:bg-emerald-400/30"
        >
          {expLang === 'fr' ? 'العربية' : 'FR'}
        </button>
        <button
          type="button"
          onClick={() => setVoiceOn((v) => !v)}
          className="p-1 rounded-full text-white/75 hover:text-white"
        >
          {voiceOn ? <Volume2 className="w-3.5 h-3.5 text-emerald-300" /> : <VolumeX className="w-3.5 h-3.5" />}
        </button>
        <button
          type="button"
          disabled={stepIdx === 0}
          onClick={goPrev}
          className="p-1 rounded-full text-white/75 hover:text-white disabled:opacity-30"
        >
          {isRtl ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronLeft className="w-3.5 h-3.5" />}
        </button>
        <button
          type="button"
          disabled={stepIdx === STORY_CHAPTERS.length - 1}
          onClick={goNext}
          className="p-1 rounded-full text-white/75 hover:text-white disabled:opacity-30"
        >
          {isRtl ? <ChevronLeft className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
        </button>
        <button
          type="button"
          onClick={handleExportMp4}
          title={expLang === 'ar' ? 'تسجيل وتحميل فيديو MP4' : 'Télécharger MP4 (Mode Cinéma)'}
          aria-label={expLang === 'ar' ? 'تحميل فيديو MP4' : 'Télécharger MP4'}
          className="p-1 rounded-full text-sky-300 hover:text-sky-200"
        >
          <Download className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => setMinimized(false)}
          title={expLang === 'ar' ? 'توسيع' : 'Déplier'}
          className="p-1 rounded-full text-white/75 hover:text-white"
        >
          <Maximize2 className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={handleClose}
          className="p-1 rounded-full text-white/60 hover:text-white"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  }

  return (
    <aside
      dir={isRtl ? 'rtl' : 'ltr'}
      className={`fixed ${sidePosClass} top-20 z-30 w-[280px] sm:w-[300px] max-h-[calc(100vh-6.25rem)] rounded-2xl bg-slate-950/90 backdrop-blur-xl border border-white/15 shadow-[0_20px_50px_rgba(0,0,0,0.55)] flex flex-col overflow-hidden transition-all duration-300`}
      style={{ backgroundColor: 'rgba(6, 12, 20, 0.90)' }}
    >
      <div className="px-3 py-2 border-b border-white/10 flex items-center justify-between gap-1.5">
        <div className="bg-white/10 rounded-full p-0.5 flex items-center shrink-0">
          <button
            type="button"
            onClick={() => setExpLang('fr')}
            className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold transition-all ${
              expLang === 'fr' ? 'bg-emerald-400 text-slate-950' : 'text-white/70 hover:text-white'
            }`}
          >
            FR
          </button>
          <button
            type="button"
            onClick={() => setExpLang('ar')}
            className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold transition-all ${
              expLang === 'ar' ? 'bg-emerald-400 text-slate-950' : 'text-white/70 hover:text-white'
            }`}
          >
            العربية
          </button>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setVoiceOn((v) => !v)}
            title={expLang === 'ar' ? 'الصوت' : 'Voix'}
            className={`p-1.5 rounded-full transition-all ${
              voiceOn
                ? 'bg-emerald-500/20 text-emerald-300'
                : 'bg-white/5 text-white/55 hover:text-white'
            }`}
          >
            {voiceOn ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
          </button>

          <button
            type="button"
            onClick={() => setAutoPlay((a) => !a)}
            title={expLang === 'ar' ? 'تلقائي' : 'Auto'}
            className={`p-1.5 rounded-full transition-all ${
              autoPlay ? 'bg-white text-slate-950' : 'bg-white/5 text-white/65 hover:text-white'
            }`}
          >
            {autoPlay ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3 fill-current" />}
          </button>

          <button
            type="button"
            onClick={() => setMinimized(true)}
            title={expLang === 'ar' ? 'تصغير' : 'Réduire'}
            className="p-1.5 rounded-full bg-white/5 hover:bg-white/15 text-white/65 hover:text-white transition-colors"
          >
            <Minimize2 className="w-3 h-3" />
          </button>

          <button
            type="button"
            onClick={handleClose}
            title={expLang === 'ar' ? 'إغلاق' : 'Fermer'}
            className="p-1.5 rounded-full bg-white/5 hover:bg-white/15 text-white/65 hover:text-white transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="h-[2px] w-full bg-white/10 overflow-hidden">
        <div
          className="h-full bg-emerald-400 transition-all duration-200"
          style={{ width: `${Math.round(audioProgress * 100)}%` }}
        />
      </div>

      <div className="px-3.5 py-3 space-y-2.5 overflow-y-auto">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded-lg bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center shrink-0">
            <Icon className="w-3.5 h-3.5 text-emerald-300" />
          </div>
          <span className="text-[10.5px] font-semibold text-emerald-300">{copy.tag}</span>
          {isSpeaking && (
            <span className="ms-auto flex items-center gap-0.5" aria-hidden="true">
              <span className="w-0.5 h-2.5 bg-emerald-400 rounded-full animate-pulse" />
              <span className="w-0.5 h-3.5 bg-emerald-300 rounded-full animate-pulse" />
              <span className="w-0.5 h-2 bg-emerald-400 rounded-full animate-pulse" />
            </span>
          )}
        </div>

        <h2 className="text-[13.5px] font-bold text-white leading-snug">{copy.title}</h2>

        <p className="text-[11.5px] text-slate-200/90 leading-relaxed">{copy.summary}</p>

        <ul className="space-y-1.5 pt-0.5">
          {copy.highlights.map((item, idx) => (
            <li
              key={idx}
              className="flex items-start gap-2 text-[11px] text-slate-300 leading-snug"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 mt-1.5 shrink-0" />
              <span>{item}</span>
            </li>
          ))}
        </ul>

        {copy.actionLabel && (
          <button
            type="button"
            onClick={handleChapterAction}
            className="w-full py-1.5 px-3 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/35 text-emerald-200 text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-all"
          >
            {chapter.id === 'business' ? (
              <BookOpen className="w-3 h-3" />
            ) : chapter.id === 'ecomedia' ? (
              <MonitorPlay className="w-3 h-3" />
            ) : (
              <RotateCcw className="w-3 h-3" />
            )}
            <span>{copy.actionLabel}</span>
          </button>
        )}

        <button
          type="button"
          onClick={handleExportMp4}
          title={expLang === 'ar' ? 'تسجيل وتحميل فيديو MP4 بجودة عالية' : 'Lancer le Mode Cinéma et télécharger la vidéo MP4'}
          className="w-full py-1.5 px-3 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/35 text-sky-200 text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-all"
        >
          <Download className="w-3 h-3" />
          <span>{expLang === 'ar' ? 'تحميل فيديو MP4' : 'Télécharger MP4'}</span>
        </button>
      </div>

      <div className="px-3 py-2 bg-white/5 border-t border-white/10 flex items-center justify-between gap-2">
        <button
          type="button"
          disabled={stepIdx === 0}
          onClick={goPrev}
          className="px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-30 disabled:cursor-not-allowed text-white text-[11px] font-medium flex items-center gap-0.5 transition-all"
        >
          {isRtl ? <ChevronRight className="w-3 h-3" /> : <ChevronLeft className="w-3 h-3" />}
          <span>{expLang === 'ar' ? 'السابق' : 'Préc.'}</span>
        </button>

        <div className="flex items-center gap-1">
          {STORY_CHAPTERS.map((ch, idx) => (
            <button
              key={ch.id}
              type="button"
              onClick={() => setStepIdx(idx)}
              title={ch[expLang].title}
              className={`h-1.5 rounded-full transition-all duration-300 ${
                idx === stepIdx ? 'w-3.5 bg-emerald-400' : 'w-1.5 bg-white/25 hover:bg-white/50'
              }`}
            />
          ))}
        </div>

        <button
          type="button"
          disabled={stepIdx === STORY_CHAPTERS.length - 1}
          onClick={goNext}
          className="px-2.5 py-1 rounded-full bg-emerald-400 hover:bg-emerald-300 disabled:opacity-30 disabled:cursor-not-allowed text-slate-950 text-[11px] font-semibold flex items-center gap-0.5 transition-all"
        >
          <span>{expLang === 'ar' ? 'التالي' : 'Suiv.'}</span>
          {isRtl ? <ChevronLeft className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
        </button>
      </div>
    </aside>
  );
};
