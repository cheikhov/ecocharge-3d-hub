import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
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
import {
  CaptureInfo,
  Mp4CinemaRecorder,
  RecordedVideoResult,
} from '../../utils/mp4CinemaRecorder';

function triggerFileDownload(blobUrl: string, filename: string): boolean {
  try {
    const anchor = document.createElement('a');
    anchor.href = blobUrl;
    anchor.download = filename;
    anchor.rel = 'noopener';
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    window.setTimeout(() => {
      if (anchor.parentNode) {
        anchor.parentNode.removeChild(anchor);
      }
    }, 1500);
    return true;
  } catch {
    return false;
  }
}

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
  const [status, setStatus] = useState<'preparing' | 'recording' | 'finalizing' | 'ready' | 'error'>(
    'preparing'
  );
  const [mp4Result, setMp4Result] = useState<RecordedVideoResult | null>(null);
  const [captureInfo, setCaptureInfo] = useState<CaptureInfo | null>(null);
  const [audioSynced, setAudioSynced] = useState(false);
  const [speakerRunning, setSpeakerRunning] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [downloadFeedback, setDownloadFeedback] = useState<string | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);

  const recorderRef = useRef<Mp4CinemaRecorder | null>(null);
  const timerRef = useRef<number | null>(null);
  const progressTimerRef = useRef<number | null>(null);
  const adCycleRef = useRef<number | null>(null);
  const finalizingRef = useRef(false);
  const runIdRef = useRef(0);
  const activeBlobUrlRef = useRef<string | null>(null);
  const autoDownloadOnFinishRef = useRef(false);
  const feedbackTimerRef = useRef<number | null>(null);

  const revokeActiveBlobUrl = useCallback((delayMs = 0) => {
    const url = activeBlobUrlRef.current;
    if (!url) return;
    activeBlobUrlRef.current = null;
    if (delayMs > 0) {
      window.setTimeout(() => {
        URL.revokeObjectURL(url);
      }, delayMs);
    } else {
      URL.revokeObjectURL(url);
    }
  }, []);

  const showDownloadFeedback = useCallback((message: string) => {
    setDownloadFeedback(message);
    if (feedbackTimerRef.current !== null) {
      window.clearTimeout(feedbackTimerRef.current);
    }
    feedbackTimerRef.current = window.setTimeout(() => {
      setDownloadFeedback(null);
      feedbackTimerRef.current = null;
    }, 5000);
  }, []);

  const getDownloadFilename = useCallback(
    (res: RecordedVideoResult, targetLang: ExplainerLang) =>
      `ECOCHARGE_3D_Cinema_${targetLang.toUpperCase()}.${res.extension}`,
    []
  );

  const handleDownloadResult = useCallback(
    (res: RecordedVideoResult | null, targetLang: ExplainerLang) => {
      if (!res || !res.valid) {
        setErrorMessage(
          targetLang === 'ar'
            ? 'تعذّر تنزيل الفيديو لأن التسجيل فارغ أو غير صالح.'
            : 'Impossible de télécharger : la vidéo enregistrée est vide ou invalide.'
        );
        setStatus('error');
        return;
      }

      let url = res.url || activeBlobUrlRef.current || '';
      if (!url) {
        url = URL.createObjectURL(res.blob);
        activeBlobUrlRef.current = url;
        const freshUrl = url;
        setMp4Result((prev) => (prev ? { ...prev, url: freshUrl } : prev));
      }

      const filename = getDownloadFilename(res, targetLang);
      const started = triggerFileDownload(url, filename);
      if (started) {
        showDownloadFeedback(
          targetLang === 'ar'
            ? `بدأ تنزيل ${filename}…`
            : `Téléchargement lancé : ${filename}…`
        );
      } else {
        showDownloadFeedback(
          targetLang === 'ar'
            ? 'تعذّر بدء التنزيل التلقائي — انقر بزر الماوس الأيمن لحفظ الفيديو.'
            : 'Téléchargement bloqué — clic droit sur la vidéo pour enregistrer.'
        );
      }
    },
    [getDownloadFilename, showDownloadFeedback]
  );

  const stopPlayback = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (progressTimerRef.current !== null) {
      window.clearInterval(progressTimerRef.current);
      progressTimerRef.current = null;
    }
    if (adCycleRef.current !== null) {
      window.clearInterval(adCycleRef.current);
      adCycleRef.current = null;
    }
    if (recorderRef.current) {
      recorderRef.current.stopCurrentChapterAudio();
    }
  }, []);

  const finalizeMovie = useCallback(
    async (triggerAutoDownload = false) => {
      if (finalizingRef.current) return;
      finalizingRef.current = true;
      autoDownloadOnFinishRef.current = triggerAutoDownload;
      const currentRun = runIdRef.current;
      stopPlayback();
      setStatus('finalizing');
      setErrorMessage(null);

      const rec = recorderRef.current;
      recorderRef.current = null;

      if (!rec) {
        setErrorMessage(
          cineLang === 'ar'
            ? 'لم يبدأ مسجّل الفيديو بعد.'
            : "L'enregistreur vidéo n'était pas actif."
        );
        setStatus('error');
        finalizingRef.current = false;
        return;
      }

      try {
        const res = await rec.stopAndFinalize();
        if (currentRun !== runIdRef.current) {
          if (res.url) URL.revokeObjectURL(res.url);
          finalizingRef.current = false;
          return;
        }

        if (!res.valid) {
          if (res.url) URL.revokeObjectURL(res.url);
          setMp4Result(null);
          setErrorMessage(
            res.error ||
              (cineLang === 'ar'
                ? 'فشل إنشاء ملف فيديو صالح. حاول مرة أخرى.'
                : 'Impossible de générer un fichier vidéo valide. Veuillez réessayer.')
          );
          setStatus('error');
          finalizingRef.current = false;
          return;
        }

        revokeActiveBlobUrl();
        activeBlobUrlRef.current = res.url;
        setMp4Result(res);
        setStatus('ready');

        if (autoDownloadOnFinishRef.current) {
          autoDownloadOnFinishRef.current = false;
          handleDownloadResult(res, cineLang);
        }
      } catch (err) {
        if (currentRun === runIdRef.current) {
          setMp4Result(null);
          setErrorMessage(
            err instanceof Error
              ? err.message
              : cineLang === 'ar'
                ? 'حدث خطأ أثناء معالجة الفيديو.'
                : 'Erreur lors de la finalisation de la vidéo.'
          );
          setStatus('error');
        }
      } finally {
        finalizingRef.current = false;
      }
    },
    [cineLang, handleDownloadResult, revokeActiveBlobUrl, stopPlayback]
  );

  const startNewCinemaRun = useCallback(
    async (targetLang: ExplainerLang) => {
      const myRun = ++runIdRef.current;
      stopPlayback();
      autoDownloadOnFinishRef.current = false;
      if (recorderRef.current) {
        recorderRef.current.abort();
        recorderRef.current = null;
      }
      revokeActiveBlobUrl();
      setMp4Result(null);
      setCaptureInfo(null);
      setAudioSynced(false);
      setErrorMessage(null);
      setDownloadFeedback(null);
      finalizingRef.current = false;
      setCineLang(targetLang);
      setStepIdx(0);
      setChapterProgress(0);
      setElapsedSec(0);
      setStatus('preparing');

      try {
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

        // 1. Prepare encoders + AudioContext FIRST
        await rec.prepare();
        if (myRun !== runIdRef.current) {
          rec.abort();
          return;
        }

        // 2. Pre-decode Chapter 0 MP3 BEFORE frame 0 so video & audio lock together at t = 0.000s!
        const ch0Url = `/audio/explainer/${targetLang}_${first.audioSlug}.mp3`;
        await rec.preloadChapterAudio(ch0Url);
        if (myRun !== runIdRef.current) {
          rec.abort();
          return;
        }

        // 3. Begin capture (frame 0 @ t = 0.000s) and switch immediately into recording!
        rec.beginCapture();
        recorderRef.current = rec;
        setCaptureInfo(rec.getCaptureInfo());
        setSpeakerRunning(rec.isAudioContextRunning());
        setStatus('recording');
        replayAllArrivals();
      } catch (err) {
        if (myRun === runIdRef.current) {
          setErrorMessage(
            err instanceof Error
              ? err.message
              : targetLang === 'ar'
                ? 'تعذّر بدء تسجيل الفيديو في هذا المتصفح.'
                : "Impossible de démarrer l'enregistrement vidéo dans ce navigateur."
          );
          setStatus('error');
        }
      }
    },
    [replayAllArrivals, revokeActiveBlobUrl, stopPlayback]
  );

  // Boot cinematic recording immediately when cinematicMode activates
  useEffect(() => {
    if (!cinematicMode) {
      runIdRef.current++;
      stopPlayback();
      if (recorderRef.current) {
        recorderRef.current.abort();
        recorderRef.current = null;
      }
      return;
    }
    startNewCinemaRun(cineLang);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cinematicMode]);

  // Guaranteed cleanup on unmount (keep blob URL alive briefly so any just-started download completes!)
  useEffect(() => {
    return () => {
      runIdRef.current++;
      stopPlayback();
      if (recorderRef.current) {
        recorderRef.current.abort();
        recorderRef.current = null;
      }
      if (feedbackTimerRef.current !== null) {
        window.clearTimeout(feedbackTimerRef.current);
        feedbackTimerRef.current = null;
      }
      revokeActiveBlobUrl(15_000);
    };
  }, [revokeActiveBlobUrl, stopPlayback]);

  // Elapsed timer badge while recording
  useEffect(() => {
    if (!cinematicMode || status !== 'recording') return;
    const id = window.setInterval(() => {
      setElapsedSec((s) => s + 1);
      if (recorderRef.current) {
        setSpeakerRunning(recorderRef.current.isAudioContextRunning());
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [cinematicMode, status]);

  // Drive 3D choreography, camera shot, burned-in MP4 caption & sample-accurate decoded narration per chapter
  useEffect(() => {
    if (!cinematicMode || status !== 'recording') return;
    const rec = recorderRef.current;
    const chapter = STORY_CHAPTERS[stepIdx] ?? STORY_CHAPTERS[0];
    const copy = chapter[cineLang];
    let cancelled = false;

    setActiveScenario('all');
    setCinematicShot(stepIdx);
    setActivePreset(chapter.preset);
    setViewMode(chapter.viewMode);
    setShowDimensions(Boolean(chapter.showDimensions));

    if (rec) {
      rec.setCaption({
        tag: copy.tag,
        title: copy.title,
        subtitle: copy.subtitle,
        isRtl: cineLang === 'ar',
        chapterIndex: stepIdx,
        totalChapters: STORY_CHAPTERS.length,
      });
    }

    stopPlayback();

    if (chapter.id === 'bike') {
      triggerBikeAnim('arrive');
    } else if (chapter.id === 'scooter') {
      triggerScooterAnim('arrive');
    } else if (chapter.id === 'laptop') {
      triggerLaptopAnim('arrive');
    } else if (chapter.id === 'phone') {
      triggerPowerBankAnim();
    } else if (chapter.id === 'ecomedia' && adCampaigns.length > 1) {
      let adIdx = 0;
      setActiveAdId(adCampaigns[0].id);
      adCycleRef.current = window.setInterval(() => {
        adIdx = (adIdx + 1) % adCampaigns.length;
        setActiveAdId(adCampaigns[adIdx].id);
      }, 3600);
    }

    const advanceOrFinish = () => {
      if (cancelled) return;
      setChapterProgress(1);
      if (stepIdx < STORY_CHAPTERS.length - 1) {
        timerRef.current = window.setTimeout(() => {
          if (cancelled) return;
          setChapterProgress(0);
          setStepIdx((prev) => prev + 1);
        }, 500);
      } else {
        timerRef.current = window.setTimeout(() => {
          if (cancelled) return;
          finalizeMovie(false);
        }, 700);
      }
    };

    const url = `/audio/explainer/${cineLang}_${chapter.audioSlug}.mp3`;

    // Silently preload the next chapter's MP3 so transitions have zero HTTP latency
    if (rec && stepIdx + 1 < STORY_CHAPTERS.length) {
      const nextChapter = STORY_CHAPTERS[stepIdx + 1];
      rec.preloadChapterAudio(`/audio/explainer/${cineLang}_${nextChapter.audioSlug}.mp3`);
    }

    if (rec) {
      rec
        .playChapterAudio(url, {
          volume: 0.96,
          // Chapter 0 is pinned strictly to sample 0 (t = 0.000000s) for zero startup lag!
          startAtZero: stepIdx === 0,
          onEnded: advanceOrFinish,
        })
        .then((handle) => {
          if (cancelled) return;
          if (!handle.ok) {
            setAudioSynced(false);
            timerRef.current = window.setTimeout(advanceOrFinish, 7500);
            return;
          }
          setAudioSynced(true);
          setSpeakerRunning(rec.isAudioContextRunning());

          // Update progress smoothly on the monotonic capture clock (even if speakers were muted!)
          progressTimerRef.current = window.setInterval(() => {
            if (cancelled) return;
            const p = rec.getCurrentChapterProgress();
            setChapterProgress(p);
            if (p >= 0.999) {
              if (progressTimerRef.current !== null) {
                window.clearInterval(progressTimerRef.current);
                progressTimerRef.current = null;
              }
              advanceOrFinish();
            }
          }, 120);
        });
    } else {
      timerRef.current = window.setTimeout(advanceOrFinish, 7500);
    }

    return () => {
      cancelled = true;
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      if (progressTimerRef.current !== null) {
        window.clearInterval(progressTimerRef.current);
        progressTimerRef.current = null;
      }
      if (adCycleRef.current !== null) {
        window.clearInterval(adCycleRef.current);
        adCycleRef.current = null;
      }
      if (rec) {
        rec.stopCurrentChapterAudio();
      }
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
  const extUpper = (mp4Result?.extension ?? 'mp4').toUpperCase();

  const fmtTime = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-40 flex flex-col justify-between">
      {/* Top Cinema Letterbox Bar */}
      <div className="pointer-events-auto w-full bg-gradient-to-b from-slate-950/90 via-slate-950/55 to-transparent px-5 pt-4 pb-6 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-950/85 border border-red-500/40 shadow-lg">
            <span
              className={`w-2.5 h-2.5 rounded-full ${
                status === 'recording'
                  ? 'bg-red-500 animate-ping'
                  : status === 'preparing'
                    ? 'bg-sky-400 animate-pulse'
                    : status === 'error'
                      ? 'bg-amber-400'
                      : 'bg-emerald-400'
              }`}
            />
            <span className="text-xs font-bold tracking-wide text-white">
              {status === 'preparing'
                ? cineLang === 'ar'
                  ? 'مزامنة الصوت والفيديو…'
                  : 'Synchro audio t=0…'
                : status === 'recording'
                  ? captureInfo
                    ? `REC ● ${captureInfo.width}×${captureInfo.height} · ${captureInfo.bitrateMbps} Mbps (${fmtTime(elapsedSec)})`
                    : `REC ● MP4 (${fmtTime(elapsedSec)})`
                  : status === 'finalizing'
                    ? cineLang === 'ar'
                      ? 'جاري تجهيز ملف MP4…'
                      : captureInfo
                        ? `Encodage ${captureInfo.profileLabel}…`
                        : 'Encodage MP4 H.264…'
                    : status === 'error'
                      ? cineLang === 'ar'
                        ? 'خطأ في التسجيل'
                        : 'ERREUR ENREGISTREMENT'
                      : `${extUpper} PRÊT`}
            </span>
          </div>

          {/* Live Audio Sync Status Pill */}
          {status === 'recording' && (
            <button
              type="button"
              onClick={() => {
                recorderRef.current?.resumeAudioContext().then((ok) => setSpeakerRunning(ok));
              }}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-all ${
                audioSynced && speakerRunning
                  ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-300'
                  : 'bg-amber-500/15 border-amber-400/35 text-amber-200 hover:bg-amber-500/25'
              }`}
              title={
                speakerRunning
                  ? cineLang === 'ar'
                    ? 'الصوت متزامن منذ الثانية 0'
                    : 'Audio PCM synchronisé dès 0.00s'
                  : cineLang === 'ar'
                    ? 'انقر لتفعيل السماعة (التسجيل الصوتي يعمل)'
                    : 'Cliquez pour activer le son live (le MP4 enregistre bien dès 0s)'
              }
            >
              <Volume2 className={`w-3 h-3 ${audioSynced ? 'animate-pulse' : ''}`} />
              <span>
                {audioSynced
                  ? speakerRunning
                    ? captureInfo
                      ? `AUDIO SYNC · ${Math.round(captureInfo.sampleRate / 1000)} kHz`
                      : 'AUDIO SYNC'
                    : cineLang === 'ar'
                      ? 'تفعيل السماعة'
                      : 'Son live coupé (MP4 OK)'
                  : cineLang === 'ar'
                    ? 'جاري التحميل…'
                    : 'Audio…'}
              </span>
            </button>
          )}

          {/* Language selector (restarts clean recording in chosen language) */}
          {(status === 'recording' || status === 'preparing') && (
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
                    finalizeMovie(false);
                  }
                }}
                className="px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-medium text-white flex items-center gap-1 transition-all"
              >
                <span>{cineLang === 'ar' ? 'اللقطة التالية' : 'Plan suivant'}</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => finalizeMovie(true)}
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

      {/* Center Completion & MP4 Download Modal when Finished or Error */}
      {(status === 'finalizing' || status === 'ready' || status === 'error') && (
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
                    : 'Finalisation du film cinématique MP4 (H.264 + Audio AAC)…'}
                </h3>
                <p className="text-xs text-slate-400">
                  {isRtl
                    ? 'يتم دمج المشاهد ثلاثية الأبعاد بالدقة الأصلية مع التعليق الصوتي المتزامن من الثانية 0.'
                    : captureInfo
                      ? `Muxage natif ${captureInfo.width}×${captureInfo.height} · ${captureInfo.bitrateMbps} Mbps · audio AAC-LC ${Math.round(captureInfo.sampleRate / 1000)} kHz dès 0.00s.`
                      : 'Muxage haute fidélité natif avec audio AAC-LC synchronisé dès 0.00s.'}
                </p>
              </div>
            ) : status === 'error' ? (
              <>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-2xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center">
                      <AlertTriangle className="w-5 h-5 text-amber-300" />
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-white">
                        {isRtl ? 'تعذّر إنشاء الفيديو' : "Échec de l'export vidéo"}
                      </h3>
                      <p className="text-xs text-slate-400">
                        {errorMessage ||
                          (isRtl
                            ? 'حاول تسجيل الفيديو مرة أخرى.'
                            : 'Veuillez relancer un enregistrement.')}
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

                <div className="flex items-center justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setCinematicMode(false)}
                    className="px-4 py-2.5 rounded-2xl bg-white/10 hover:bg-white/15 text-white text-xs font-semibold transition-all"
                  >
                    {isRtl ? 'إغلاق' : 'Fermer'}
                  </button>
                  <button
                    type="button"
                    onClick={() => startNewCinemaRun(cineLang)}
                    className="px-5 py-2.5 rounded-2xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 text-xs font-extrabold flex items-center gap-2 transition-all"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{isRtl ? 'إعادة المحاولة' : 'Réessayer'}</span>
                  </button>
                </div>
              </>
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
                            ? `العرض السينمائي جاهز للتحميل (.${extUpper})!`
                            : `Votre Film Cinématique (.${extUpper}) est Prêt !`}
                        </h3>
                        <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                      </div>
                      <p className="text-xs text-slate-400">
                        {mp4Result
                          ? `${mp4Result.width}×${mp4Result.height} · ${mp4Result.profileLabel} · ${mp4Result.bitrateMbps} Mbps · ${mp4Result.extension.toUpperCase()} · ${mp4Result.sizeMb} MB · ${
                              mp4Result.hasAudio
                                ? isRtl
                                  ? 'صوت وترجمة مدمجة من الثانية 0'
                                  : 'Audio AAC & sous-titres dès 0.00s'
                                : isRtl
                                  ? 'ترجمة مدمجة'
                                  : 'Sous-titres intégrés (vidéo seule)'
                            }`
                          : 'MP4'}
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

                {/* Instant Embedded Video Preview */}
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

                {mp4Result?.extension === 'webm' && (
                  <p className="text-[11px] text-amber-300/90 bg-amber-500/10 border border-amber-400/25 rounded-xl px-3 py-2">
                    {isRtl
                      ? 'المتصفح الحالي لا يدعم ترميز H.264 MP4 مباشرة، تم التصدير بصيغة WebM القابلة للتشغيل.'
                      : 'Encodeur H.264 MP4 indisponible sur ce navigateur : exporté en WebM valide et lisible.'}
                  </p>
                )}

                {downloadFeedback && (
                  <div className="flex items-center gap-2 text-xs font-semibold text-emerald-300 bg-emerald-500/10 border border-emerald-400/30 rounded-xl px-3 py-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{downloadFeedback}</span>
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

                  {mp4Result?.valid && (
                    <button
                      type="button"
                      onClick={() => handleDownloadResult(mp4Result, cineLang)}
                      className="px-5 py-2.5 rounded-2xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 text-xs font-extrabold flex items-center gap-2 shadow-[0_0_25px_rgba(52,211,153,0.4)] transition-all"
                    >
                      <Download className="w-4 h-4" />
                      <span>
                        {isRtl
                          ? `تحميل الفيديو الآن (.${extUpper} · ${mp4Result.sizeMb} MB)`
                          : `Télécharger la Vidéo (.${extUpper} · ${mp4Result.sizeMb} MB)`}
                      </span>
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Bottom Widescreen Cinema Subtitle Bar while Recording / Preparing */}
      {(status === 'recording' || status === 'preparing') && (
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
