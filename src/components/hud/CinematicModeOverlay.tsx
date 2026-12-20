import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronRight,
  Download,
  Film,
  Loader2,
  RotateCcw,
  Volume2,
  X,
} from 'lucide-react';
import { useStationStore } from '../../store/useStationStore';
import { ExplainerLang, STORY_CHAPTERS } from '../../utils/cinematicStory';
import { Mp4CinemaRecorder } from '../../utils/mp4CinemaRecorder';

export const CinematicModeOverlay: React.FC = () => {
  const {
    cinematicMode,
    setCinematicMode,
    setActivePreset,
    setViewMode,
    setShowDimensions,
    setActiveScenario,
    setCinematicShot,
    triggerBikeAnim,
    triggerScooterAnim,
    triggerLaptopAnim,
    triggerPowerBankAnim,
    replayAllArrivals,
    adCampaigns,
    setActiveAdId,
  } = useStationStore();

  const [cineLang, setCineLang] = useState<ExplainerLang>('fr');
  const [stepIdx, setStepIdx] = useState(0);
  const [chapterProgress, setChapterProgress] = useState(0);
  const [status, setStatus] = useState<'recording' | 'finalizing' | 'ready'>('recording');
  const [mp4Result, setMp4Result] = useState<{ url: string; sizeMb: string } | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);

  const recorderRef = useRef<Mp4CinemaRecorder | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const timerRef = useRef<number | null>(null);
  const adCycleRef = useRef<number | null>(null);
  const finalizingRef = useRef(false);

  const stopPlayback = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (adCycleRef.current !== null) {
      window.clearInterval(adCycleRef.current);
      adCycleRef.current = null;
    }
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.onended = null;
      audioRef.current.ontimeupdate = null;
      audioRef.current.onerror = null;
      audioRef.current = null;
    }
  }, []);

  const finalizeMovie = useCallback(async () => {
    if (finalizingRef.current) return;
    finalizingRef.current = true;
    stopPlayback();
    setStatus('finalizing');

    const rec = recorderRef.current;
    recorderRef.current = null;
    if (rec) {
      const res = await rec.stopAndFinalize();
      setMp4Result({ url: res.url, sizeMb: res.sizeMb });
    }
    setStatus('ready');
    finalizingRef.current = false;
  }, [stopPlayback]);

  const startNewCinemaRun = useCallback(
    async (targetLang: ExplainerLang) => {
      stopPlayback();
      if (recorderRef.current) {
        await recorderRef.current.stopAndFinalize().catch(() => {});
        recorderRef.current = null;
      }
      if (mp4Result?.url) {
        URL.revokeObjectURL(mp4Result.url);
      }
      setMp4Result(null);
      finalizingRef.current = false;
      setCineLang(targetLang);
      setStepIdx(0);
      setChapterProgress(0);
      setElapsedSec(0);
      setStatus('recording');

      const rec = new Mp4CinemaRecorder();
      const first = STORY_CHAPTERS[0];
      const copy0 = first[targetLang];
      rec.setCaption({
        tag: copy0.tag,
        title: copy0.title,
        subtitle: copy0.subtitle,
        isRtl: targetLang === 'ar',
        chapterIndex: 0,
        totalChapters: STORY_CHAPTERS.length,
      });
      await rec.start();
      recorderRef.current = rec;
      replayAllArrivals();
    },
    [mp4Result?.url, replayAllArrivals, stopPlayback]
  );

  // Boot cinematic recording immediately when cinematicMode activates
  useEffect(() => {
    if (!cinematicMode) {
      stopPlayback();
      if (recorderRef.current) {
        recorderRef.current.stopAndFinalize().catch(() => {});
        recorderRef.current = null;
      }
      return;
    }
    startNewCinemaRun(cineLang);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cinematicMode]);

  // Elapsed timer badge while recording
  useEffect(() => {
    if (!cinematicMode || status !== 'recording') return;
    const id = window.setInterval(() => {
      setElapsedSec((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [cinematicMode, status]);

  // Drive 3D choreography, camera shot, burned-in MP4 caption & studio voiceover per chapter
  useEffect(() => {
    if (!cinematicMode || status !== 'recording') return;
    const chapter = STORY_CHAPTERS[stepIdx] ?? STORY_CHAPTERS[0];
    const copy = chapter[cineLang];

    setActiveScenario('all');
    setCinematicShot(stepIdx);
    setActivePreset(chapter.preset);
    setViewMode(chapter.viewMode);
    setShowDimensions(Boolean(chapter.showDimensions));

    if (recorderRef.current) {
      recorderRef.current.setCaption({
        tag: copy.tag,
        title: copy.title,
        subtitle: copy.subtitle,
        isRtl: cineLang === 'ar',
        chapterIndex: stepIdx,
        totalChapters: STORY_CHAPTERS.length,
      });
    }

    if (chapter.id === 'bike') {
      triggerBikeAnim('arrive');
    } else if (chapter.id === 'scooter') {
      triggerScooterAnim('arrive');
    } else if (chapter.id === 'laptop') {
      triggerLaptopAnim('arrive');
    } else if (chapter.id === 'phone') {
      triggerPowerBankAnim();
    } else if (chapter.id === 'ecomedia' && adCampaigns.length > 1) {
      // Showcase live ad replacement automatically on the 75" EcoMedia™ totem during Chapter 8!
      let adIdx = 0;
      setActiveAdId(adCampaigns[0].id);
      adCycleRef.current = window.setInterval(() => {
        adIdx = (adIdx + 1) % adCampaigns.length;
        setActiveAdId(adCampaigns[adIdx].id);
      }, 3600);
    }

    stopPlayback();
    if (chapter.id === 'ecomedia' && adCampaigns.length > 1) {
      let adIdx = 0;
      adCycleRef.current = window.setInterval(() => {
        adIdx = (adIdx + 1) % adCampaigns.length;
        setActiveAdId(adCampaigns[adIdx].id);
      }, 3600);
    }

    const url = `/audio/explainer/${cineLang}_${chapter.audioSlug}.mp3`;
    const audio = new Audio(url);
    audio.crossOrigin = 'anonymous';
    audio.preload = 'auto';
    audio.volume = 0.96;
    audioRef.current = audio;

    if (recorderRef.current) {
      recorderRef.current.attachAudioElement(audio);
    }

    audio.ontimeupdate = () => {
      if (audio.duration && Number.isFinite(audio.duration)) {
        setChapterProgress(Math.min(1, audio.currentTime / audio.duration));
      }
    };

    const advanceOrFinish = () => {
      setChapterProgress(1);
      if (stepIdx < STORY_CHAPTERS.length - 1) {
        timerRef.current = window.setTimeout(() => {
          setChapterProgress(0);
          setStepIdx((prev) => prev + 1);
        }, 700);
      } else {
        timerRef.current = window.setTimeout(() => {
          finalizeMovie();
        }, 900);
      }
    };

    audio.onended = advanceOrFinish;
    audio.onerror = () => {
      timerRef.current = window.setTimeout(advanceOrFinish, 7500);
    };

    audio.play().catch(() => {
      timerRef.current = window.setTimeout(advanceOrFinish, 7500);
    });

    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      if (adCycleRef.current !== null) {
        window.clearInterval(adCycleRef.current);
        adCycleRef.current = null;
      }
      audio.pause();
    };
  }, [
    cinematicMode,
    status,
    stepIdx,
    cineLang,
    adCampaigns,
    finalizeMovie,
    setActiveAdId,
    setActivePreset,
    setActiveScenario,
    setCinematicShot,
    setShowDimensions,
    setViewMode,
    stopPlayback,
    triggerBikeAnim,
    triggerLaptopAnim,
    triggerPowerBankAnim,
    triggerScooterAnim,
  ]);

  if (!cinematicMode) return null;

  const chapter = STORY_CHAPTERS[stepIdx] ?? STORY_CHAPTERS[0];
  const copy = chapter[cineLang];
  const isRtl = cineLang === 'ar';
  const overallPct = Math.round(((stepIdx + chapterProgress) / STORY_CHAPTERS.length) * 100);

  const fmtTime = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-40 flex flex-col justify-between">
      {/* Top Cinema Letterbox Bar */}
      <div className="pointer-events-auto w-full bg-gradient-to-b from-slate-950/90 via-slate-950/55 to-transparent px-5 pt-4 pb-6 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-950/85 border border-red-500/40 shadow-lg">
            <span
              className={`w-2.5 h-2.5 rounded-full ${
                status === 'recording' ? 'bg-red-500 animate-ping' : 'bg-emerald-400'
              }`}
            />
            <span className="text-xs font-bold tracking-wide text-white">
              {status === 'recording'
                ? `REC ● MP4 HD (${fmtTime(elapsedSec)})`
                : status === 'finalizing'
                  ? cineLang === 'ar'
                    ? 'جاري تجهيز ملف MP4…'
                    : 'Encodage MP4 H.264…'
                  : 'MP4 PRÊT'}
            </span>
          </div>

          {/* Language selector (restarts clean recording in chosen language) */}
          {status === 'recording' && (
            <div className="bg-slate-950/80 border border-white/15 rounded-full p-0.5 flex items-center">
              <button
                type="button"
                onClick={() => startNewCinemaRun('fr')}
                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition-all ${
                  cineLang === 'fr' ? 'bg-emerald-400 text-slate-950' : 'text-white/70 hover:text-white'
                }`}
              >
                FR
              </button>
              <button
                type="button"
                onClick={() => startNewCinemaRun('ar')}
                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition-all ${
                  cineLang === 'ar' ? 'bg-emerald-400 text-slate-950' : 'text-white/70 hover:text-white'
                }`}
              >
                العربية
              </button>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          {status === 'recording' && (
            <>
              <button
                type="button"
                onClick={() => {
                  if (stepIdx < STORY_CHAPTERS.length - 1) {
                    setStepIdx((s) => s + 1);
                  } else {
                    finalizeMovie();
                  }
                }}
                className="px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-medium text-white flex items-center gap-1 transition-all"
              >
                <span>{cineLang === 'ar' ? 'اللقطة التالية' : 'Plan suivant'}</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={finalizeMovie}
                className="px-3.5 py-1.5 rounded-full bg-emerald-400 hover:bg-emerald-300 text-slate-950 text-xs font-bold flex items-center gap-1.5 shadow-lg transition-all"
              >
                <Download className="w-3.5 h-3.5" />
                <span>
                  {cineLang === 'ar' ? 'إنهاء وتحميل MP4 الآن' : 'Terminer & Télécharger MP4'}
                </span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => setCinematicMode(false)}
            className="p-2 rounded-full bg-slate-950/80 hover:bg-white/15 border border-white/15 text-white/75 hover:text-white transition-all"
            title={cineLang === 'ar' ? 'إغلاق' : 'Quitter le mode cinéma'}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Center Completion & MP4 Download Modal when Finished! */}
      {status !== 'recording' && (
        <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-md">
          <div
            dir={isRtl ? 'rtl' : 'ltr'}
            className="w-full max-w-xl rounded-3xl bg-slate-950/95 border border-emerald-400/35 shadow-[0_25px_80px_rgba(0,0,0,0.85)] p-6 space-y-4"
          >
            {status === 'finalizing' ? (
              <div className="py-10 flex flex-col items-center justify-center text-center space-y-3">
                <Loader2 className="w-9 h-9 text-emerald-400 animate-spin" />
                <h3 className="text-base font-bold text-white">
                  {isRtl
                    ? 'جاري تجميع الفيديو السينمائي بصيغة MP4…'
                    : 'Finalisation du film cinématique MP4 (H.264 + Audio)…'}
                </h3>
                <p className="text-xs text-slate-400">
                  {isRtl
                    ? 'يتم دمج المشاهد ثلاثية الأبعاد مع التعليق الصوتي والترجمة.'
                    : 'Muxage haute définition 720p avec voix studio et sous-titres intégrés.'}
                </p>
              </div>
            ) : (
              <>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-2xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center">
                      <Film className="w-5 h-5 text-emerald-300" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-base font-bold text-white">
                          {isRtl
                            ? 'العرض السينمائي جاهز للتحميل (.MP4)!'
                            : 'Votre Film Cinématique (.MP4) est Prêt !'}
                        </h3>
                        <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                      </div>
                      <p className="text-xs text-slate-400">
                        {mp4Result
                          ? `HD 1280×720 · H.264 MP4 · ${mp4Result.sizeMb} MB · ${
                              isRtl ? 'صوت وترجمة مدمجة' : 'Voix studio & sous-titres intégrés'
                            }`
                          : 'HD 1280×720 · MP4'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCinematicMode(false)}
                    className="p-1.5 rounded-full bg-white/5 hover:bg-white/15 text-slate-300"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Instant Embedded MP4 Video Preview */}
                {mp4Result?.url && (
                  <div className="rounded-2xl overflow-hidden border border-white/15 bg-black aspect-video">
                    <video
                      src={mp4Result.url}
                      controls
                      playsInline
                      className="w-full h-full object-contain"
                    />
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => startNewCinemaRun(cineLang)}
                    className="px-4 py-2.5 rounded-2xl bg-white/10 hover:bg-white/15 text-white text-xs font-semibold flex items-center gap-1.5 transition-all"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{isRtl ? 'إعادة التصوير' : 'Rejouer & Ré-enregistrer'}</span>
                  </button>

                  {mp4Result?.url && (
                    <a
                      href={mp4Result.url}
                      download={`ECOCHARGE_3D_Cinema_${cineLang.toUpperCase()}.mp4`}
                      className="px-5 py-2.5 rounded-2xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 text-xs font-extrabold flex items-center gap-2 shadow-[0_0_25px_rgba(52,211,153,0.4)] transition-all"
                    >
                      <Download className="w-4 h-4" />
                      <span>
                        {isRtl
                          ? `تحميل الفيديو الآن (.MP4 · ${mp4Result.sizeMb} MB)`
                          : `Télécharger la Vidéo (.MP4 · ${mp4Result.sizeMb} MB)`}
                      </span>
                    </a>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Bottom Widescreen Cinema Subtitle Bar while Recording */}
      {status === 'recording' && (
        <div
          dir={isRtl ? 'rtl' : 'ltr'}
          className="pointer-events-auto w-full bg-gradient-to-t from-slate-950/95 via-slate-950/70 to-transparent px-6 pt-8 pb-5 flex flex-col items-center text-center"
        >
          <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/30 mb-2">
            <Volume2 className="w-3.5 h-3.5 text-emerald-300 animate-pulse" />
            <span className="text-[11px] font-bold text-emerald-300">
              {copy.tag} — {copy.title}
            </span>
          </div>

          <p className="max-w-3xl text-sm sm:text-base font-medium text-white drop-shadow-md leading-relaxed">
            {copy.subtitle}
          </p>

          {/* Overall 9-Chapter Cinema Progress Bar */}
          <div className="mt-3.5 w-full max-w-2xl flex items-center gap-3">
            <div className="flex-1 h-1.5 rounded-full bg-white/15 overflow-hidden">
              <div
                className="h-full bg-emerald-400 transition-all duration-200"
                style={{ width: `${overallPct}%` }}
              />
            </div>
            <span className="text-[11px] font-semibold text-emerald-300 tabular-nums">
              {stepIdx + 1}/{STORY_CHAPTERS.length} · {overallPct}%
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
