import { ArrayBufferTarget, Muxer } from 'mp4-muxer';

export interface OverlayCaptionState {
  tag: string;
  title: string;
  subtitle: string;
  isRtl: boolean;
  chapterIndex: number;
  totalChapters: number;
}

export interface CaptureInfo {
  width: number;
  height: number;
  fps: number;
  bitrateBps: number;
  bitrateMbps: string;
  profileLabel: string;
  sampleRate: number;
  audioKbps: number;
}

export interface RecordedVideoResult {
  blob: Blob;
  url: string;
  sizeMb: string;
  mimeType: string;
  extension: 'mp4' | 'webm';
  valid: boolean;
  hasFtyp: boolean;
  hasAudio: boolean;
  width: number;
  height: number;
  fps: number;
  bitrateMbps: string;
  profileLabel: string;
  codecLabel: string;
  error?: string;
}

export interface ScheduledPlaybackHandle {
  ok: boolean;
  durationSec: number;
}

interface BufferedChunk {
  data: Uint8Array;
  type: 'key' | 'delta';
  timestamp: number;
  duration: number;
}

interface ScheduledAudioClip {
  buffer: AudioBuffer;
  startSample: number;
  endSample: number;
  gain: number;
}

interface DimensionTier {
  width: number;
  height: number;
}

const MIN_VALID_BLOB_BYTES = 10_000;
const DEFAULT_WIDTH = 1280;
const DEFAULT_HEIGHT = 720;
const VIDEO_FPS = 30;
// Cap at 1920×1080 to keep strict H.264 High@L4.1 compatibility (universal Windows Media Player support)
const MAX_CAPTURE_WIDTH = 1920;
const MAX_CAPTURE_HEIGHT = 1080;
const MIN_VIDEO_BITRATE_BPS = 6_600_000; // ~6.6 Mbps floor for 720p
const MAX_VIDEO_BITRATE_BPS = 14_000_000; // ~12 Mbps @ 1080p, safely inside Level 4.1 limits
const AUDIO_BITRATE_CANDIDATES = [256_000, 192_000, 128_000] as const;
const MAX_VIDEO_QUEUE_SIZE = 12;
const ENCODER_FLUSH_TIMEOUT_MS = 10_000;
const AAC_FRAME_SAMPLES = 1024;
const PREFERRED_SAMPLE_RATE = 48_000;

const H264_PROFILE_CANDIDATES: ReadonlyArray<{ codec: string; label: string }> = [
  // High Profile <= Level 4.1 (universal Windows Media Player / Movies & TV / QuickTime compatibility!)
  { codec: 'avc1.640029', label: 'H.264 High@L4.1' },
  { codec: 'avc1.640028', label: 'H.264 High@L4.0' },
  { codec: 'avc1.640020', label: 'H.264 High@L3.2' },
  // Main Profile <= Level 4.1 fallback
  { codec: 'avc1.4d0029', label: 'H.264 Main@L4.1' },
  { codec: 'avc1.4d0028', label: 'H.264 Main@L4.0' },
  { codec: 'avc1.4d0020', label: 'H.264 Main@L3.2' },
  // Baseline Profile <= Level 4.0 widest fallback
  { codec: 'avc1.420028', label: 'H.264 Baseline@L4.0' },
  { codec: 'avc1.42001f', label: 'H.264 Baseline@L3.1' },
  { codec: 'avc1.42E01E', label: 'H.264 Baseline@L3.0' },
];

function toEven(n: number): number {
  return Math.max(2, Math.floor(n) & ~1);
}

function fitEvenDimensions(
  srcW: number,
  srcH: number,
  maxW: number,
  maxH: number
): DimensionTier {
  const safeW = Math.max(2, srcW);
  const safeH = Math.max(2, srcH);
  const scale = Math.min(1, maxW / safeW, maxH / safeH);
  return {
    width: toEven(safeW * scale),
    height: toEven(safeH * scale),
  };
}

function buildDimensionTiers(srcW: number, srcH: number): DimensionTier[] {
  const baseW = srcW >= 320 ? srcW : DEFAULT_WIDTH;
  const baseH = srcH >= 240 ? srcH : DEFAULT_HEIGHT;
  const rawTiers: DimensionTier[] = [
    // 1. Native aspect-preserving resolution capped at 1920×1080 (strict H.264 Level <= 4.1)
    fitEvenDimensions(baseW, baseH, MAX_CAPTURE_WIDTH, MAX_CAPTURE_HEIGHT),
    // 2. 720p aspect-preserving fallback
    fitEvenDimensions(baseW, baseH, 1280, 720),
    // 3. Hard standard HD fallback
    { width: DEFAULT_WIDTH, height: DEFAULT_HEIGHT },
  ];

  const unique: DimensionTier[] = [];
  const seen = new Set<string>();
  for (const t of rawTiers) {
    const key = `${t.width}x${t.height}`;
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(t);
    }
  }
  return unique;
}

/**
 * Pixel-scaled bitrate for crisp, visually lossless live 3D WebGL edges & typography:
 * - 1280×720 @ 30fps -> ~6.6 Mbps
 * - 1920×1080 @ 30fps -> ~12.0 Mbps
 */
function computeVideoBitrateBps(width: number, height: number, fps: number): number {
  const raw = Math.round(width * height * 5.8 * (fps / 30));
  return Math.round(Math.min(MAX_VIDEO_BITRATE_BPS, Math.max(MIN_VIDEO_BITRATE_BPS, raw)));
}

function wrapOverlayLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  if (!text) return [];
  const words = text.split(' ');
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines.slice(0, 2);
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, w, h, r);
  } else {
    ctx.rect(x, y, w, h);
  }
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | null> {
  return new Promise((resolve) => {
    let settled = false;
    const id = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(null);
      }
    }, ms);
    promise
      .then((val) => {
        if (!settled) {
          settled = true;
          window.clearTimeout(id);
          resolve(val);
        }
      })
      .catch(() => {
        if (!settled) {
          settled = true;
          window.clearTimeout(id);
          resolve(null);
        }
      });
  });
}

/**
 * Validates that a recorded video Blob is non-trivial in size and starts with the
 * expected container signature ('ftyp' at bytes [4..7] for ISO BMFF MP4, or EBML for WebM).
 */
export async function validateVideoBlob(
  blob: Blob,
  expectedExt: 'mp4' | 'webm'
): Promise<{ valid: boolean; hasFtyp: boolean; reason?: string }> {
  if (!blob || blob.size < MIN_VALID_BLOB_BYTES) {
    return {
      valid: false,
      hasFtyp: false,
      reason: `Video buffer too small (${blob ? blob.size : 0} bytes).`,
    };
  }
  try {
    const header = new Uint8Array(await blob.slice(0, 16).arrayBuffer());
    if (header.length < 8) {
      return { valid: false, hasFtyp: false, reason: 'Video header is truncated.' };
    }
    const isFtyp =
      header[4] === 0x66 && // 'f'
      header[5] === 0x74 && // 't'
      header[6] === 0x79 && // 'y'
      header[7] === 0x70; // 'p'
    if (expectedExt === 'mp4') {
      if (!isFtyp) {
        return {
          valid: false,
          hasFtyp: false,
          reason: 'MP4 container missing valid ftyp box header.',
        };
      }
      return { valid: true, hasFtyp: true };
    }
    // WebM EBML magic bytes: 0x1A 0x45 0xDF 0xA3
    const isEbml =
      header[0] === 0x1a &&
      header[1] === 0x45 &&
      header[2] === 0xdf &&
      header[3] === 0xa3;
    if (!isEbml) {
      return {
        valid: false,
        hasFtyp: false,
        reason: 'WebM container missing valid EBML header.',
      };
    }
    return { valid: true, hasFtyp: false };
  } catch (err) {
    return {
      valid: false,
      hasFtyp: false,
      reason: err instanceof Error ? err.message : 'Unable to inspect video header.',
    };
  }
}

/**
 * Native-Resolution High-Profile (<= L4.1) H.264/AAC-LC MP4 Cinema Recorder
 * with deterministic sample-accurate `t = 0.000s` audio-video synchronization!
 *
 * Instead of fragile `createMediaElementSource` + `ScriptProcessorNode` (which silently
 * drops the first 20–30s whenever AudioContext is suspended or MP3 buffers slowly), this
 * recorder pre-decodes chapter MP3s into `AudioBuffer`s, plays them live via
 * `AudioBufferSourceNode`, and tracks every clip's exact `[startSample, endSample]` on
 * the monotonic capture timeline. On finalize, it deterministically mixes & encodes the
 * exact stereo 48 kHz AAC-LC PCM stream starting at `timestamp = 0` (`t = 0.000000s`).
 */
export class Mp4CinemaRecorder {
  private width = DEFAULT_WIDTH;
  private height = DEFAULT_HEIGHT;
  private readonly fps = VIDEO_FPS;
  private readonly frameIntervalMs = 1000 / VIDEO_FPS;
  private readonly frameDurationUs = Math.round(1_000_000 / VIDEO_FPS);
  private videoBitrateBps = MIN_VIDEO_BITRATE_BPS;
  private audioBitrateBps = AUDIO_BITRATE_CANDIDATES[0] as number;
  private profileLabel = 'H.264 High@L4.1';

  private compCanvas: HTMLCanvasElement;
  private compCtx: CanvasRenderingContext2D;
  private topGrad!: CanvasGradient;
  private botGrad!: CanvasGradient;
  private cachedWebglCanvas: HTMLCanvasElement | null = null;

  private audioCtx: AudioContext | null = null;
  private mixDest: MediaStreamAudioDestinationNode | null = null;
  private masterGain: GainNode | null = null;
  private keepaliveOsc: OscillatorNode | null = null;
  private keepaliveGain: GainNode | null = null;
  private activeSource: AudioBufferSourceNode | null = null;
  private activeClip: ScheduledAudioClip | null = null;
  private sampleRate = PREFERRED_SAMPLE_RATE;

  // Decoded MP3 buffer cache + deterministic sample-accurate clip timeline
  private decodedCache = new Map<string, AudioBuffer>();
  private inflightDecodes = new Map<string, Promise<AudioBuffer | null>>();
  private scheduledClips: ScheduledAudioClip[] = [];

  private videoEncoder: VideoEncoder | null = null;
  private audioEncoder: AudioEncoder | null = null;
  private chosenAudioConfig: AudioEncoderConfig | null = null;
  private chosenAudioMuxCodec: 'aac' | 'opus' | null = null;
  private useWebCodecs = false;

  private videoChunks: BufferedChunk[] = [];
  private videoMeta: EncodedVideoChunkMetadata | undefined;
  private audioChunks: BufferedChunk[] = [];
  private audioMeta: EncodedAudioChunkMetadata | undefined;
  private videoEncoderFailed = false;
  private audioEncoderFailed = false;

  private mediaRecorder: MediaRecorder | null = null;
  private canvasStream: MediaStream | null = null;
  private recordedChunks: Blob[] = [];
  private recorderMime = 'video/mp4';
  private recorderExt: 'mp4' | 'webm' = 'mp4';

  private rafId: number | null = null;
  private watchdogTimer: number | null = null;
  private startPerfMs = 0;
  private nextFramePerfMs = 0;
  private lastCapturePerfMs = 0;
  private lastVideoTsUs = -1;
  private frameCount = 0;
  private isPrepared = false;
  private isRecording = false;
  private aborted = false;

  private caption: OverlayCaptionState = {
    tag: '01 · ECOCHARGE 3D',
    title: 'Smart Solar Mobility Hub',
    subtitle: '',
    isRtl: false,
    chapterIndex: 0,
    totalChapters: 9,
  };
  private cachedSubtitleText = '';
  private cachedSubtitleScale = 1;
  private cachedSubtitleLines: string[] = [];

  constructor() {
    this.compCanvas = document.createElement('canvas');
    this.compCanvas.width = this.width;
    this.compCanvas.height = this.height;
    const ctx = this.compCanvas.getContext('2d', { alpha: false });
    if (!ctx) {
      throw new Error('Could not initialize 2D compositing context.');
    }
    this.compCtx = ctx;
    this.configureCanvasSurface(this.width, this.height);
  }

  public getCaptureInfo(): CaptureInfo {
    return {
      width: this.width,
      height: this.height,
      fps: this.fps,
      bitrateBps: this.videoBitrateBps,
      bitrateMbps: (this.videoBitrateBps / 1_000_000).toFixed(1),
      profileLabel: this.profileLabel,
      sampleRate: this.sampleRate,
      audioKbps: Math.round(this.audioBitrateBps / 1000),
    };
  }

  public isAudioContextRunning(): boolean {
    return Boolean(this.audioCtx && this.audioCtx.state === 'running');
  }

  public async resumeAudioContext(): Promise<boolean> {
    const ctx = this.audioCtx;
    if (!ctx) return false;
    if (ctx.state === 'running') return true;
    try {
      await ctx.resume();
      return (ctx as AudioContext).state === 'running';
    } catch {
      return false;
    }
  }

  private configureCanvasSurface(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.compCanvas.width = width;
    this.compCanvas.height = height;

    // Resizing resets canvas 2D state — always re-enable high-quality resampling
    const ctx = this.compCtx;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    const s = height / 720;
    const topH = Math.round(86 * s);
    const botH = Math.round(185 * s);

    this.topGrad = ctx.createLinearGradient(0, 0, 0, topH);
    this.topGrad.addColorStop(0, 'rgba(4, 9, 15, 0.72)');
    this.topGrad.addColorStop(1, 'rgba(4, 9, 15, 0)');

    this.botGrad = ctx.createLinearGradient(0, height - botH, 0, height);
    this.botGrad.addColorStop(0, 'rgba(4, 9, 15, 0)');
    this.botGrad.addColorStop(0.45, 'rgba(4, 9, 15, 0.72)');
    this.botGrad.addColorStop(1, 'rgba(4, 9, 15, 0.92)');

    this.rebuildSubtitleCache(this.caption.subtitle);
  }

  private rebuildSubtitleCache(subtitle: string) {
    const s = this.height / 720;
    this.cachedSubtitleText = subtitle;
    this.cachedSubtitleScale = s;
    const fontPx = Math.round(19 * s);
    this.compCtx.font = `600 ${fontPx}px Inter, system-ui, sans-serif`;
    this.cachedSubtitleLines = wrapOverlayLines(
      this.compCtx,
      subtitle,
      this.width - Math.round(210 * s)
    );
  }

  public setCaption(next: OverlayCaptionState) {
    this.caption = next;
    const s = this.height / 720;
    if (
      next.subtitle !== this.cachedSubtitleText ||
      Math.abs(s - this.cachedSubtitleScale) > 0.001
    ) {
      this.rebuildSubtitleCache(next.subtitle);
    }
  }

  /**
   * Initializes (and unlocks) the Web Audio context and decodes an MP3 into an
   * `AudioBuffer` matching `this.sampleRate` (48 kHz stereo when available).
   * Falls back to `OfflineAudioContext` decoding so MP4 narration works even if
   * the live AudioContext is suspended by browser autoplay policy.
   */
  public async preloadChapterAudio(url: string): Promise<AudioBuffer | null> {
    if (this.aborted) return null;
    const cached = this.decodedCache.get(url);
    if (cached) return cached;

    const inflight = this.inflightDecodes.get(url);
    if (inflight) return inflight;

    const task = (async () => {
      try {
        const res = await fetch(url, { cache: 'force-cache' });
        if (!res.ok) return null;
        const raw = await res.arrayBuffer();
        if (this.aborted || raw.byteLength < 64) return null;

        let decoded: AudioBuffer | null = null;
        if (this.audioCtx && this.audioCtx.state !== 'closed') {
          try {
            // slice(0) prevents detaching raw buffer if we need fallback decoding
            decoded = await this.audioCtx.decodeAudioData(raw.slice(0));
          } catch {
            decoded = null;
          }
        }
        if (!decoded) {
          const OfflineCtx =
            window.OfflineAudioContext ||
            (window as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext })
              .webkitOfflineAudioContext;
          if (OfflineCtx) {
            const offline = new OfflineCtx(2, 1, this.sampleRate);
            decoded = await offline.decodeAudioData(raw.slice(0));
          }
        }
        if (decoded && !this.aborted) {
          this.decodedCache.set(url, decoded);
        }
        return decoded;
      } catch (err) {
        console.warn('Chapter audio preload failed:', url, err);
        return null;
      } finally {
        this.inflightDecodes.delete(url);
      }
    })();

    this.inflightDecodes.set(url, task);
    return task;
  }

  /** Stops any currently playing chapter narration and clamps its recorded end sample cleanly. */
  public stopCurrentChapterAudio(): void {
    if (this.activeSource) {
      try {
        this.activeSource.onended = null;
        this.activeSource.stop();
        this.activeSource.disconnect();
      } catch {
        // Already stopped
      }
      this.activeSource = null;
    }
    if (this.activeClip && this.isRecording && this.startPerfMs > 0) {
      const elapsedSec = Math.max(0, (performance.now() - this.startPerfMs) / 1000);
      const stopSample = Math.round(elapsedSec * this.sampleRate);
      if (stopSample < this.activeClip.endSample) {
        this.activeClip.endSample = Math.max(this.activeClip.startSample, stopSample);
      }
    }
    this.activeClip = null;
  }

  /**
   * Starts playing a decoded chapter MP3 through the user's speakers AND schedules
   * its exact sample-accurate range `[startSample, endSample]` on the MP4 audio timeline.
   * For Chapter 0 started immediately after `beginCapture()`, `startAtZero = true`
   * locks sample 0 strictly to video frame 0 (`t = 0.000000s`).
   */
  public async playChapterAudio(
    url: string,
    opts: {
      volume?: number;
      startAtZero?: boolean;
      onEnded?: () => void;
    } = {}
  ): Promise<ScheduledPlaybackHandle> {
    this.stopCurrentChapterAudio();
    if (this.aborted) return { ok: false, durationSec: 0 };

    const buffer = await this.preloadChapterAudio(url);
    if (!buffer || this.aborted) {
      return { ok: false, durationSec: 0 };
    }

    const volume = opts.volume ?? 0.96;
    const elapsedSec =
      opts.startAtZero || this.startPerfMs <= 0
        ? 0
        : Math.max(0, (performance.now() - this.startPerfMs) / 1000);
    const startSample = Math.round(elapsedSec * this.sampleRate);
    const clipSamples = Math.round(buffer.duration * this.sampleRate);
    const clip: ScheduledAudioClip = {
      buffer,
      startSample,
      endSample: startSample + clipSamples,
      gain: volume,
    };
    this.scheduledClips.push(clip);
    this.activeClip = clip;

    // Live speaker playback (and MediaRecorder fallback bus)
    if (this.audioCtx && this.masterGain && this.audioCtx.state !== 'closed') {
      if (this.audioCtx.state === 'suspended') {
        this.audioCtx.resume().catch(() => {});
      }
      try {
        const src = this.audioCtx.createBufferSource();
        src.buffer = buffer;
        const g = this.audioCtx.createGain();
        g.gain.value = volume;
        src.connect(g);
        g.connect(this.masterGain);
        src.onended = () => {
          if (this.activeSource === src) {
            this.activeSource = null;
          }
          if (this.activeClip === clip) {
            this.activeClip = null;
          }
          try {
            src.disconnect();
            g.disconnect();
          } catch {
            // noop
          }
          opts.onEnded?.();
        };
        src.start(0);
        this.activeSource = src;
        return { ok: true, durationSec: buffer.duration };
      } catch (err) {
        console.warn('Live BufferSource playback failed (MP4 timeline still recorded):', err);
      }
    }

    return { ok: true, durationSec: buffer.duration };
  }

  /**
   * Returns current live narration playback progress (0..1) using the monotonic
   * capture clock — works cleanly even if AudioContext was momentarily suspended.
   */
  public getCurrentChapterProgress(): number {
    if (!this.activeClip || !this.isRecording || this.startPerfMs <= 0) return 0;
    const elapsedSample = ((performance.now() - this.startPerfMs) / 1000) * this.sampleRate;
    const total = Math.max(1, this.activeClip.endSample - this.activeClip.startSample);
    return Math.max(0, Math.min(1, (elapsedSample - this.activeClip.startSample) / total));
  }

  private getWebglCanvas(): HTMLCanvasElement | null {
    const cached = this.cachedWebglCanvas;
    if (cached && cached.isConnected && cached.width > 0 && cached.height > 0) {
      return cached;
    }
    const canvases = document.querySelectorAll('canvas');
    let best: HTMLCanvasElement | null = null;
    let bestArea = 0;
    for (let i = 0; i < canvases.length; i++) {
      const c = canvases[i];
      if (c === this.compCanvas) continue;
      const area = c.width * c.height;
      if (area > bestArea) {
        bestArea = area;
        best = c;
      }
    }
    this.cachedWebglCanvas = best;
    return best;
  }

  private drawCompositeFrame() {
    const ctx = this.compCtx;
    const w = this.width;
    const h = this.height;
    const s = h / 720;

    const webglCanvas = this.getWebglCanvas();
    ctx.fillStyle = '#091118';
    ctx.fillRect(0, 0, w, h);

    if (webglCanvas && webglCanvas.width > 0 && webglCanvas.height > 0) {
      const srcRatio = webglCanvas.width / webglCanvas.height;
      const dstRatio = w / h;
      if (Math.abs(srcRatio - dstRatio) < 0.005) {
        ctx.drawImage(webglCanvas, 0, 0, w, h);
      } else {
        let sx = 0;
        let sy = 0;
        let sw = webglCanvas.width;
        let sh = webglCanvas.height;
        if (srcRatio > dstRatio) {
          sw = webglCanvas.height * dstRatio;
          sx = (webglCanvas.width - sw) * 0.5;
        } else {
          sh = webglCanvas.width / dstRatio;
          sy = (webglCanvas.height - sh) * 0.5;
        }
        ctx.drawImage(webglCanvas, sx, sy, sw, sh, 0, 0, w, h);
      }
    }

    // Subtle widescreen cinema vignette at top & bottom (proportionally scaled)
    ctx.fillStyle = this.topGrad;
    ctx.fillRect(0, 0, w, Math.round(86 * s));

    const botH = Math.round(185 * s);
    ctx.fillStyle = this.botGrad;
    ctx.fillRect(0, h - botH, w, botH);

    // Top-left brand badge
    ctx.save();
    ctx.fillStyle = 'rgba(6, 14, 23, 0.78)';
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.45)';
    ctx.lineWidth = Math.max(1, 1.5 * s);
    drawRoundedRect(ctx, 28 * s, 22 * s, 336 * s, 36 * s, 18 * s);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#34d399';
    ctx.beginPath();
    ctx.arc(46 * s, 40 * s, 5 * s, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.font = `700 ${Math.round(13 * s)}px Inter, system-ui, sans-serif`;
    ctx.textAlign = 'left';
    ctx.direction = 'ltr';
    ctx.fillText('ECOCHARGE 3D · SMART SOLAR MOBILITY HUB', 60 * s, 44.5 * s);

    // Top-right chapter indicator
    const stepText = `${this.caption.chapterIndex + 1} / ${this.caption.totalChapters}`;
    ctx.fillStyle = 'rgba(6, 14, 23, 0.78)';
    drawRoundedRect(ctx, w - 98 * s, 22 * s, 70 * s, 36 * s, 18 * s);
    ctx.fill();
    ctx.fillStyle = '#34d399';
    ctx.font = `700 ${Math.round(13 * s)}px Inter, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(stepText, w - 63 * s, 45 * s);
    ctx.restore();

    // Burned-in Lower-Third Subtitle Card (using cached wrapped lines, scaled to native height)
    if (this.cachedSubtitleLines.length > 0) {
      ctx.save();
      ctx.direction = this.caption.isRtl ? 'rtl' : 'ltr';
      ctx.textAlign = 'center';

      ctx.fillStyle = '#34d399';
      ctx.font = `700 ${Math.round(14 * s)}px Inter, system-ui, sans-serif`;
      ctx.fillText(`${this.caption.tag}  —  ${this.caption.title}`, w * 0.5, h - 104 * s);

      ctx.fillStyle = '#f8fafc';
      ctx.font = `600 ${Math.round(19 * s)}px Inter, system-ui, sans-serif`;
      for (let i = 0; i < this.cachedSubtitleLines.length; i++) {
        ctx.fillText(this.cachedSubtitleLines[i], w * 0.5, h - (72 - i * 27) * s);
      }

      const barH = Math.max(4, Math.round(5 * s));
      const pct = (this.caption.chapterIndex + 1) / Math.max(1, this.caption.totalChapters);
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillRect(0, h - barH, w, barH);
      ctx.fillStyle = '#10b981';
      ctx.fillRect(0, h - barH, w * pct, barH);
      ctx.restore();
    }
  }

  private async probeVideoCodec(
    srcWidth: number,
    srcHeight: number
  ): Promise<{
    config: VideoEncoderConfig;
    width: number;
    height: number;
    bitrateBps: number;
    profileLabel: string;
  } | null> {
    if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') {
      return null;
    }

    const tiers = buildDimensionTiers(srcWidth, srcHeight);

    for (const tier of tiers) {
      const bitrateBps = computeVideoBitrateBps(tier.width, tier.height, this.fps);
      for (const profile of H264_PROFILE_CANDIDATES) {
        const variants: VideoEncoderConfig[] = [
          {
            codec: profile.codec,
            width: tier.width,
            height: tier.height,
            bitrate: bitrateBps,
            bitrateMode: 'variable',
            framerate: this.fps,
            avc: { format: 'avc' },
            latencyMode: 'quality',
          },
          {
            codec: profile.codec,
            width: tier.width,
            height: tier.height,
            bitrate: bitrateBps,
            bitrateMode: 'variable',
            framerate: this.fps,
            avc: { format: 'avc' },
          },
          {
            codec: profile.codec,
            width: tier.width,
            height: tier.height,
            bitrate: bitrateBps,
            framerate: this.fps,
            avc: { format: 'avc' },
          },
        ];

        for (const config of variants) {
          try {
            const res = await VideoEncoder.isConfigSupported(config);
            if (res.supported) {
              return {
                config: res.config ?? config,
                width: tier.width,
                height: tier.height,
                bitrateBps,
                profileLabel: profile.label,
              };
            }
          } catch {
            // Try next variant / profile
          }
        }
      }
    }
    return null;
  }

  private async probeAudioCodec(
    sampleRate: number
  ): Promise<{ mux: 'aac' | 'opus'; config: AudioEncoderConfig; bitrateBps: number } | null> {
    if (typeof AudioEncoder === 'undefined' || typeof AudioData === 'undefined') {
      return null;
    }
    // Strongly prefer AAC-LC 48kHz stereo for universal Windows Media Player compatibility
    const codecList: Array<{ mux: 'aac' | 'opus'; codec: string }> = [
      { mux: 'aac', codec: 'mp4a.40.2' },
      { mux: 'opus', codec: 'opus' },
    ];
    for (const c of codecList) {
      for (const bitrate of AUDIO_BITRATE_CANDIDATES) {
        const config: AudioEncoderConfig = {
          codec: c.codec,
          sampleRate,
          numberOfChannels: 2,
          bitrate,
        };
        try {
          const res = await AudioEncoder.isConfigSupported(config);
          if (res.supported) {
            return { mux: c.mux, config: res.config ?? config, bitrateBps: bitrate };
          }
        } catch {
          // Try next bitrate/codec
        }
      }
    }
    return null;
  }

  private encodeCurrentFrame() {
    if (!this.isRecording || this.aborted) return;
    if (!this.useWebCodecs || !this.videoEncoder || this.videoEncoderFailed) return;
    if (this.videoEncoder.state !== 'configured') return;
    if (this.videoEncoder.encodeQueueSize > MAX_VIDEO_QUEUE_SIZE) return;

    // Force exact t = 0.000000s for frame 0 so video & audio start in perfect lockstep
    const elapsedUs = Math.round((performance.now() - this.startPerfMs) * 1000);
    const tsUs = this.frameCount === 0 ? 0 : Math.max(this.lastVideoTsUs + 1, elapsedUs);
    this.lastVideoTsUs = tsUs;

    try {
      const vf = new VideoFrame(this.compCanvas, {
        timestamp: tsUs,
        duration: this.frameDurationUs,
      });
      // Keyframe every 1.5s for crisp scrubbing & detail recovery
      const keyFrame = this.frameCount % Math.round(this.fps * 1.5) === 0;
      this.videoEncoder.encode(vf, { keyFrame });
      vf.close();
      this.frameCount++;
    } catch (err) {
      console.warn('WebCodecs VideoFrame encode error:', err);
    }
  }

  private startFramePump() {
    this.startPerfMs = performance.now();
    this.nextFramePerfMs = this.startPerfMs + this.frameIntervalMs;
    this.lastCapturePerfMs = this.startPerfMs;

    // Immediately render & encode frame 0 at t = 0.000s
    this.drawCompositeFrame();
    this.encodeCurrentFrame();

    const captureStep = (now: number) => {
      if (!this.isRecording || this.aborted) return;
      this.lastCapturePerfMs = now;
      this.drawCompositeFrame();
      this.encodeCurrentFrame();
      this.nextFramePerfMs = Math.max(
        now + this.frameIntervalMs * 0.5,
        this.nextFramePerfMs + this.frameIntervalMs
      );
    };

    const onRaf = (now: number) => {
      if (!this.isRecording || this.aborted) return;
      if (now >= this.nextFramePerfMs - 4) {
        captureStep(now);
      }
      this.rafId = window.requestAnimationFrame(onRaf);
    };
    this.rafId = window.requestAnimationFrame(onRaf);

    this.watchdogTimer = window.setInterval(() => {
      if (!this.isRecording || this.aborted) return;
      const now = performance.now();
      if (now - this.lastCapturePerfMs > 120) {
        captureStep(now);
      }
    }, 60);
  }

  private startMediaRecorderFallback(srcWidth: number, srcHeight: number): boolean {
    if (typeof MediaRecorder === 'undefined') return false;
    this.useWebCodecs = false;
    this.recordedChunks = [];

    const target = fitEvenDimensions(
      srcWidth >= 320 ? srcWidth : DEFAULT_WIDTH,
      srcHeight >= 240 ? srcHeight : DEFAULT_HEIGHT,
      MAX_CAPTURE_WIDTH,
      MAX_CAPTURE_HEIGHT
    );
    this.configureCanvasSurface(target.width, target.height);
    this.videoBitrateBps = computeVideoBitrateBps(target.width, target.height, this.fps);
    this.audioBitrateBps = AUDIO_BITRATE_CANDIDATES[0];

    // Tiny silent keepalive oscillator ensures MediaRecorder keeps the audio track live from t=0
    if (this.audioCtx && this.mixDest && !this.keepaliveOsc) {
      try {
        const osc = this.audioCtx.createOscillator();
        const g = this.audioCtx.createGain();
        osc.frequency.value = 40;
        g.gain.value = 0.00001;
        osc.connect(g);
        g.connect(this.mixDest);
        osc.start();
        this.keepaliveOsc = osc;
        this.keepaliveGain = g;
      } catch {
        // noop
      }
    }

    this.canvasStream = this.compCanvas.captureStream(this.fps);
    const audioTracks = this.mixDest ? this.mixDest.stream.getAudioTracks() : [];
    const combined = new MediaStream([...this.canvasStream.getVideoTracks(), ...audioTracks]);
    const videoOnly = new MediaStream([...this.canvasStream.getVideoTracks()]);

    const candidates: Array<{ mime: string; ext: 'mp4' | 'webm'; label: string }> = [
      { mime: 'video/mp4;codecs=avc1.640029,mp4a.40.2', ext: 'mp4', label: 'H.264 High@L4.1 MP4' },
      { mime: 'video/mp4;codecs=avc1.640028,mp4a.40.2', ext: 'mp4', label: 'H.264 High@L4.0 MP4' },
      { mime: 'video/mp4;codecs=avc1.4d0029,mp4a.40.2', ext: 'mp4', label: 'H.264 Main@L4.1 MP4' },
      { mime: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', ext: 'mp4', label: 'H.264 MP4' },
      { mime: 'video/mp4;codecs=avc1,opus', ext: 'mp4', label: 'H.264 / Opus MP4' },
      { mime: 'video/mp4', ext: 'mp4', label: 'MP4 (MediaRecorder)' },
      { mime: 'video/webm;codecs=vp9,opus', ext: 'webm', label: 'VP9 WebM' },
      { mime: 'video/webm;codecs=vp8,opus', ext: 'webm', label: 'VP8 WebM' },
      { mime: 'video/webm', ext: 'webm', label: 'WebM (Fallback)' },
    ];

    const attempt = (stream: MediaStream, audioBps: number): boolean => {
      for (const cand of candidates) {
        if (!MediaRecorder.isTypeSupported(cand.mime)) continue;
        try {
          const rec = new MediaRecorder(stream, {
            mimeType: cand.mime,
            videoBitsPerSecond: this.videoBitrateBps,
            audioBitsPerSecond: audioBps,
          });
          rec.ondataavailable = (e) => {
            if (e.data && e.data.size > 0) {
              this.recordedChunks.push(e.data);
            }
          };
          rec.onerror = (e) => {
            console.warn('MediaRecorder error:', e);
          };
          rec.start(250);
          this.mediaRecorder = rec;
          this.recorderMime = cand.mime;
          this.recorderExt = cand.ext;
          this.profileLabel = cand.label;
          this.audioBitrateBps = audioBps;
          return true;
        } catch {
          // Try next MIME candidate
        }
      }
      return false;
    };

    if (attempt(combined, 256_000)) return true;
    if (attempt(combined, 192_000)) return true;
    if (attempt(combined, 128_000)) return true;
    if (audioTracks.length > 0 && attempt(videoOnly, 128_000)) return true;

    try {
      const rec = new MediaRecorder(videoOnly, {
        videoBitsPerSecond: this.videoBitrateBps,
      });
      rec.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) this.recordedChunks.push(e.data);
      };
      rec.start(250);
      this.mediaRecorder = rec;
      const mime = rec.mimeType || 'video/webm';
      this.recorderMime = mime;
      this.recorderExt = mime.startsWith('video/mp4') ? 'mp4' : 'webm';
      this.profileLabel = this.recorderExt === 'mp4' ? 'MP4 (MediaRecorder)' : 'WebM (Fallback)';
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Step 1: Initialize AudioContext (48 kHz stereo) & probe H.264/AAC encoders BEFORE
   * starting frame 0 so Chapter 0 MP3 can be pre-decoded and launched at exact `t = 0.000s`.
   */
  public async prepare(): Promise<void> {
    if (this.isPrepared || this.aborted) return;

    const webglCanvas = this.getWebglCanvas();
    const srcWidth = webglCanvas?.width || DEFAULT_WIDTH;
    const srcHeight = webglCanvas?.height || DEFAULT_HEIGHT;

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;

    if (AudioCtx && !this.audioCtx) {
      try {
        try {
          this.audioCtx = new AudioCtx({ sampleRate: PREFERRED_SAMPLE_RATE });
        } catch {
          this.audioCtx = new AudioCtx();
        }
        if (this.audioCtx.state === 'suspended') {
          // Best-effort non-blocking resume so preload isn't stalled by autoplay prompt
          this.audioCtx.resume().catch(() => {});
        }
        this.sampleRate = this.audioCtx.sampleRate || PREFERRED_SAMPLE_RATE;
        this.masterGain = this.audioCtx.createGain();
        this.masterGain.gain.value = 1.0;
        this.masterGain.connect(this.audioCtx.destination);
        this.mixDest = this.audioCtx.createMediaStreamDestination();
        this.masterGain.connect(this.mixDest);
      } catch (err) {
        console.warn('AudioContext unavailable (offline audio decode will still encode MP4):', err);
        this.audioCtx = null;
        this.sampleRate = PREFERRED_SAMPLE_RATE;
      }
    }

    if (this.aborted) {
      this.cleanupResources();
      return;
    }

    const videoMatch = await this.probeVideoCodec(srcWidth, srcHeight);
    const audioMatch = videoMatch ? await this.probeAudioCodec(this.sampleRate) : null;

    if (this.aborted) {
      this.cleanupResources();
      return;
    }

    if (videoMatch) {
      this.configureCanvasSurface(videoMatch.width, videoMatch.height);
      this.videoBitrateBps = videoMatch.bitrateBps;
      this.profileLabel = videoMatch.profileLabel;
      this.useWebCodecs = true;

      if (audioMatch) {
        this.chosenAudioMuxCodec = audioMatch.mux;
        this.chosenAudioConfig = audioMatch.config;
        this.audioBitrateBps = audioMatch.bitrateBps;
      }

      try {
        this.videoEncoder = new VideoEncoder({
          output: (chunk, meta) => {
            if (meta?.decoderConfig && !this.videoMeta) {
              this.videoMeta = meta;
            }
            const data = new Uint8Array(chunk.byteLength);
            chunk.copyTo(data);
            this.videoChunks.push({
              data,
              type: chunk.type,
              timestamp: chunk.timestamp,
              duration: chunk.duration ?? this.frameDurationUs,
            });
          },
          error: (err) => {
            console.warn('WebCodecs VideoEncoder error:', err);
            this.videoEncoderFailed = true;
          },
        });
        this.videoEncoder.configure(videoMatch.config);
      } catch (err) {
        console.warn('WebCodecs VideoEncoder configure failed, will use MediaRecorder:', err);
        this.videoEncoder = null;
        this.useWebCodecs = false;
      }
    } else {
      this.useWebCodecs = false;
    }

    this.isPrepared = true;
  }

  /**
   * Step 2: Start recording frame 0 at `t = 0.000s` (call right after Chapter 0 audio
   * has finished preloading so narration begins in exact sample-accurate lockstep!).
   */
  public beginCapture(): void {
    if (this.isRecording || this.aborted) return;
    this.isRecording = true;
    this.frameCount = 0;
    this.lastVideoTsUs = -1;
    this.videoChunks = [];
    this.audioChunks = [];
    this.scheduledClips = [];
    this.activeClip = null;
    this.videoMeta = undefined;
    this.audioMeta = undefined;
    this.videoEncoderFailed = false;
    this.audioEncoderFailed = false;
    this.recordedChunks = [];

    if (!this.useWebCodecs || !this.videoEncoder) {
      const webglCanvas = this.getWebglCanvas();
      const ok = this.startMediaRecorderFallback(
        webglCanvas?.width || DEFAULT_WIDTH,
        webglCanvas?.height || DEFAULT_HEIGHT
      );
      if (!ok) {
        this.isRecording = false;
        this.cleanupResources();
        throw new Error('No supported video encoder (WebCodecs or MediaRecorder) is available.');
      }
    }

    this.startFramePump();
  }

  /** Convenience single-step starter (prepares + immediately begins capture). */
  public async start(): Promise<void> {
    await this.prepare();
    if (!this.aborted) {
      this.beginCapture();
    }
  }

  /**
   * Deterministically renders and encodes the exact stereo PCM audio stream from
   * `t = 0.000000s` to `totalDurationSec` by mixing every scheduled `AudioBuffer`
   * clip at its exact sample offset (with zero drift, zero lag, and zero 30s silence!).
   */
  private async encodeAudioTimeline(totalDurationSec: number): Promise<boolean> {
    if (!this.chosenAudioConfig || !this.chosenAudioMuxCodec) return false;
    if (totalDurationSec <= 0) return false;

    let ae: AudioEncoder;
    try {
      ae = new AudioEncoder({
        output: (chunk, meta) => {
          if (meta?.decoderConfig && !this.audioMeta) {
            this.audioMeta = meta;
          }
          const data = new Uint8Array(chunk.byteLength);
          chunk.copyTo(data);
          this.audioChunks.push({
            data,
            type: chunk.type,
            timestamp: chunk.timestamp,
            duration:
              chunk.duration ?? Math.round((AAC_FRAME_SAMPLES / this.sampleRate) * 1_000_000),
          });
        },
        error: (err) => {
          console.warn('WebCodecs AudioEncoder error:', err);
          this.audioEncoderFailed = true;
        },
      });
      ae.configure(this.chosenAudioConfig);
    } catch (err) {
      console.warn('AudioEncoder configure failed during finalize:', err);
      return false;
    }

    this.audioEncoder = ae;

    const totalSamples = Math.max(AAC_FRAME_SAMPLES, Math.round(totalDurationSec * this.sampleRate));
    const fadeOutSamples = Math.min(Math.round(this.sampleRate * 0.02), totalSamples); // 20ms tail anti-click
    const planar = new Float32Array(new ArrayBuffer(AAC_FRAME_SAMPLES * 2 * 4));

    // Pre-cache channel Float32Arrays per clip (zero repeated getChannelData overhead)
    const clipData = this.scheduledClips
      .filter((c) => c.endSample > c.startSample && c.startSample < totalSamples)
      .map((c) => {
        const clampedEnd = Math.min(totalSamples, c.endSample);
        const ch0 = c.buffer.getChannelData(0);
        const ch1 = c.buffer.numberOfChannels > 1 ? c.buffer.getChannelData(1) : ch0;
        const rateRatio = c.buffer.sampleRate / this.sampleRate;
        return {
          startSample: c.startSample,
          endSample: clampedEnd,
          gain: c.gain,
          ch0,
          ch1,
          rateRatio,
          srcLen: ch0.length,
        };
      });

    for (let blockStart = 0; blockStart < totalSamples; blockStart += AAC_FRAME_SAMPLES) {
      if (this.audioEncoderFailed || ae.state !== 'configured') break;

      const frames = Math.min(AAC_FRAME_SAMPLES, totalSamples - blockStart);
      const blockEnd = blockStart + frames;
      planar.fill(0);

      for (let cIdx = 0; cIdx < clipData.length; cIdx++) {
        const clip = clipData[cIdx];
        if (clip.endSample <= blockStart || clip.startSample >= blockEnd) continue;
        const overlapStart = Math.max(blockStart, clip.startSample);
        const overlapEnd = Math.min(blockEnd, clip.endSample);
        const clipFadeStart = Math.max(clip.startSample, clip.endSample - fadeOutSamples);

        for (let s = overlapStart; s < overlapEnd; s++) {
          const outIdx = s - blockStart;
          const srcPos = (s - clip.startSample) * clip.rateRatio;
          const i0 = Math.floor(srcPos);
          if (i0 >= clip.srcLen) break;
          const frac = srcPos - i0;
          const i1 = i0 + 1 < clip.srcLen ? i0 + 1 : i0;

          let gain = clip.gain;
          if (s >= clipFadeStart) {
            gain *= Math.max(0, (clip.endSample - s) / Math.max(1, fadeOutSamples));
          }

          const sampleL = (clip.ch0[i0] * (1 - frac) + clip.ch0[i1] * frac) * gain;
          const sampleR = (clip.ch1[i0] * (1 - frac) + clip.ch1[i1] * frac) * gain;
          planar[outIdx] = Math.max(-1, Math.min(1, planar[outIdx] + sampleL));
          planar[AAC_FRAME_SAMPLES + outIdx] = Math.max(
            -1,
            Math.min(1, planar[AAC_FRAME_SAMPLES + outIdx] + sampleR)
          );
        }
      }

      const timestampUs = Math.round((blockStart / this.sampleRate) * 1_000_000);
      // Use tightly sized view when final frame is shorter than 1024 samples
      let encodeBuf: Float32Array<ArrayBuffer> = planar;
      if (frames < AAC_FRAME_SAMPLES) {
        const tail = new Float32Array(new ArrayBuffer(frames * 2 * 4));
        tail.set(planar.subarray(0, frames), 0);
        tail.set(planar.subarray(AAC_FRAME_SAMPLES, AAC_FRAME_SAMPLES + frames), frames);
        encodeBuf = tail;
      }

      try {
        const ad = new AudioData({
          format: 'f32-planar',
          sampleRate: this.sampleRate,
          numberOfFrames: frames,
          numberOfChannels: 2,
          timestamp: timestampUs,
          data: encodeBuf,
        });
        ae.encode(ad);
        ad.close();
      } catch (err) {
        console.warn('AudioData encode error:', err);
      }

      // Periodically flush so long videos never overflow AudioEncoder queue
      if (ae.encodeQueueSize > 32) {
        await withTimeout(ae.flush(), 5000);
      }
    }

    if (ae.state === 'configured') {
      await withTimeout(ae.flush(), ENCODER_FLUSH_TIMEOUT_MS);
    }
    try {
      ae.close();
    } catch {
      // Already closed
    }
    this.audioEncoder = null;

    return this.audioChunks.length > 0 && Boolean(this.audioMeta?.decoderConfig);
  }

  /** Fast teardown when user closes Cinematic Mode without needing the video file. */
  public abort(): void {
    this.aborted = true;
    this.isRecording = false;
    this.stopCurrentChapterAudio();
    this.cleanupResources();
    this.videoChunks = [];
    this.audioChunks = [];
    this.scheduledClips = [];
    this.decodedCache.clear();
    this.inflightDecodes.clear();
    this.recordedChunks = [];
  }

  private stopFramePump(): void {
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.watchdogTimer !== null) {
      window.clearInterval(this.watchdogTimer);
      this.watchdogTimer = null;
    }
  }

  private cleanupResources(): void {
    this.stopFramePump();
    this.stopCurrentChapterAudio();

    if (this.keepaliveOsc) {
      try {
        this.keepaliveOsc.stop();
        this.keepaliveOsc.disconnect();
      } catch {
        // noop
      }
      this.keepaliveOsc = null;
    }

    if (this.keepaliveGain) {
      try {
        this.keepaliveGain.disconnect();
      } catch {
        // noop
      }
      this.keepaliveGain = null;
    }

    if (this.masterGain) {
      try {
        this.masterGain.disconnect();
      } catch {
        // noop
      }
      this.masterGain = null;
    }

    if (this.videoEncoder) {
      try {
        if (this.videoEncoder.state !== 'closed') {
          this.videoEncoder.close();
        }
      } catch {
        // noop
      }
      this.videoEncoder = null;
    }

    if (this.audioEncoder) {
      try {
        if (this.audioEncoder.state !== 'closed') {
          this.audioEncoder.close();
        }
      } catch {
        // noop
      }
      this.audioEncoder = null;
    }

    if (this.mediaRecorder) {
      try {
        if (this.mediaRecorder.state !== 'inactive') {
          this.mediaRecorder.stop();
        }
      } catch {
        // noop
      }
      this.mediaRecorder = null;
    }

    if (this.canvasStream) {
      this.canvasStream.getTracks().forEach((t) => t.stop());
      this.canvasStream = null;
    }

    if (this.mixDest) {
      this.mixDest.stream.getTracks().forEach((t) => t.stop());
      this.mixDest = null;
    }

    if (this.audioCtx) {
      try {
        this.audioCtx.close().catch(() => {});
      } catch {
        // noop
      }
      this.audioCtx = null;
    }
  }

  public async stopAndFinalize(): Promise<RecordedVideoResult> {
    const endPerfMs = performance.now();
    this.stopCurrentChapterAudio();
    this.isRecording = false;
    this.stopFramePump();

    const elapsedSec = this.startPerfMs > 0 ? Math.max(0, (endPerfMs - this.startPerfMs) / 1000) : 0;

    let blob: Blob = new Blob([], { type: 'video/mp4' });
    let mimeType = 'video/mp4';
    let extension: 'mp4' | 'webm' = 'mp4';
    let hasAudio = false;
    let codecLabel = this.profileLabel;
    let muxError: string | undefined;

    if (this.useWebCodecs) {
      const ve = this.videoEncoder;
      this.videoEncoder = null;
      if (ve && ve.state === 'configured') {
        await withTimeout(ve.flush(), ENCODER_FLUSH_TIMEOUT_MS);
        try {
          ve.close();
        } catch {
          // Already closed or errored
        }
      }

      const hasValidVideo = this.videoChunks.length > 0 && Boolean(this.videoMeta?.decoderConfig);

      // Compute exact total duration from the last video chunk timestamp + duration
      let videoDurationSec = elapsedSec;
      if (this.videoChunks.length > 0) {
        const last = this.videoChunks[this.videoChunks.length - 1];
        videoDurationSec = Math.max(elapsedSec, (last.timestamp + last.duration) / 1_000_000);
      }

      // Deterministically encode full stereo audio from exact t = 0.000000s!
      const canIncludeAudio =
        hasValidVideo && !this.aborted ? await this.encodeAudioTimeline(videoDurationSec) : false;

      if (!hasValidVideo) {
        muxError = this.videoEncoderFailed
          ? 'Video encoder failed during recording.'
          : 'No video frames were encoded.';
      } else {
        try {
          const target = new ArrayBufferTarget();
          const muxer = new Muxer({
            target,
            video: {
              codec: 'avc',
              width: this.width,
              height: this.height,
              frameRate: this.fps,
            },
            ...(canIncludeAudio && this.chosenAudioMuxCodec
              ? {
                  audio: {
                    codec: this.chosenAudioMuxCodec,
                    sampleRate: this.sampleRate,
                    numberOfChannels: 2,
                  },
                }
              : {}),
            fastStart: 'in-memory',
            firstTimestampBehavior: 'offset',
          });

          for (let i = 0; i < this.videoChunks.length; i++) {
            const c = this.videoChunks[i];
            muxer.addVideoChunkRaw(
              c.data,
              c.type,
              c.timestamp,
              c.duration,
              i === 0 ? this.videoMeta : undefined
            );
          }

          if (canIncludeAudio) {
            for (let i = 0; i < this.audioChunks.length; i++) {
              const c = this.audioChunks[i];
              muxer.addAudioChunkRaw(
                c.data,
                c.type,
                c.timestamp,
                c.duration,
                i === 0 ? this.audioMeta : undefined
              );
            }
            hasAudio = true;
          }

          muxer.finalize();
          blob = new Blob([target.buffer], { type: 'video/mp4' });
          mimeType = 'video/mp4';
          extension = 'mp4';
          const audioKbps = Math.round(this.audioBitrateBps / 1000);
          codecLabel = canIncludeAudio
            ? `${this.profileLabel} / ${this.chosenAudioMuxCodec === 'aac' ? 'AAC-LC' : 'Opus'} ${audioKbps}k MP4`
            : `${this.profileLabel} MP4`;
        } catch (err) {
          muxError = err instanceof Error ? err.message : 'MP4 muxing failed.';
        }
      }

      this.videoChunks = [];
      this.audioChunks = [];
      this.scheduledClips = [];
      this.decodedCache.clear();
      this.inflightDecodes.clear();
      this.videoMeta = undefined;
      this.audioMeta = undefined;
    } else if (this.mediaRecorder) {
      const rec = this.mediaRecorder;
      this.mediaRecorder = null;
      await new Promise<void>((resolve) => {
        if (rec.state === 'inactive') {
          resolve();
          return;
        }
        let done = false;
        const finish = () => {
          if (!done) {
            done = true;
            window.clearTimeout(safetyId);
            resolve();
          }
        };
        const safetyId = window.setTimeout(finish, 2500);
        rec.onstop = finish;
        try {
          if (rec.state === 'recording' && typeof rec.requestData === 'function') {
            rec.requestData();
          }
          rec.stop();
        } catch {
          finish();
        }
      });

      const baseMime = (this.recorderMime || 'video/webm').split(';')[0];
      extension = this.recorderExt;
      mimeType = extension === 'mp4' ? 'video/mp4' : baseMime || 'video/webm';
      blob = new Blob(this.recordedChunks, { type: mimeType });
      hasAudio = Boolean(this.mixDest && this.mixDest.stream.getAudioTracks().length > 0);
      codecLabel = this.profileLabel;
      this.recordedChunks = [];
      this.scheduledClips = [];
      this.decodedCache.clear();
      this.inflightDecodes.clear();
    } else {
      muxError = 'Recorder was not initialized.';
    }

    this.cleanupResources();

    const validation = await validateVideoBlob(blob, extension);
    const url = validation.valid ? URL.createObjectURL(blob) : '';
    const sizeMb = (blob.size / (1024 * 1024)).toFixed(1);
    const bitrateMbps = (this.videoBitrateBps / 1_000_000).toFixed(1);

    return {
      blob,
      url,
      sizeMb,
      mimeType,
      extension,
      valid: validation.valid,
      hasFtyp: validation.hasFtyp,
      hasAudio,
      width: this.width,
      height: this.height,
      fps: this.fps,
      bitrateMbps,
      profileLabel: this.profileLabel,
      codecLabel,
      error: validation.valid ? undefined : muxError || validation.reason,
    };
  }
}
