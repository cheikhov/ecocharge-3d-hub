import { ArrayBufferTarget, Muxer } from 'mp4-muxer';

export interface OverlayCaptionState {
  tag: string;
  title: string;
  subtitle: string;
  isRtl: boolean;
  chapterIndex: number;
  totalChapters: number;
}

function wrapOverlayLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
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
  return lines;
}

/**
 * High-Definition 1280×720 H.264/AAC MP4 Cinema Recorder.
 * Composites the live 3D WebGL canvas + sleek burned-in cinema lower-third titles & subtitles
 * + synchronized studio voiceover audio directly into a genuine fast-start `.mp4` file!
 */
export class Mp4CinemaRecorder {
  private width = 1280;
  private height = 720;
  private fps = 30;
  private compCanvas: HTMLCanvasElement;
  private compCtx: CanvasRenderingContext2D;

  private audioCtx: AudioContext | null = null;
  private mixDest: MediaStreamAudioDestinationNode | null = null;
  private masterGain: GainNode | null = null;
  private scriptNode: ScriptProcessorNode | null = null;

  private muxer: Muxer<ArrayBufferTarget> | null = null;
  private muxTarget: ArrayBufferTarget | null = null;
  private videoEncoder: VideoEncoder | null = null;
  private audioEncoder: AudioEncoder | null = null;
  private useWebCodecs = false;

  private mediaRecorder: MediaRecorder | null = null;
  private recordedChunks: Blob[] = [];
  private recorderMime = 'video/mp4';

  private rafTimer: number | null = null;
  private frameCount = 0;
  private audioSampleCount = 0;
  private isRecording = false;
  private caption: OverlayCaptionState = {
    tag: '01 · ECOCHARGE 3D',
    title: 'Smart Solar Mobility Hub',
    subtitle: '',
    isRtl: false,
    chapterIndex: 0,
    totalChapters: 9,
  };

  constructor() {
    this.compCanvas = document.createElement('canvas');
    this.compCanvas.width = this.width;
    this.compCanvas.height = this.height;
    this.compCtx = this.compCanvas.getContext('2d', { alpha: false })!;
  }

  public setCaption(next: OverlayCaptionState) {
    this.caption = next;
  }

  /** Connects an HTMLAudioElement so its voiceover plays through speakers AND records into the MP4! */
  public attachAudioElement(el: HTMLAudioElement) {
    if (!this.audioCtx || !this.masterGain) return;
    if (this.audioCtx.state === 'suspended') {
      this.audioCtx.resume().catch(() => {});
    }
    try {
      const src = this.audioCtx.createMediaElementSource(el);
      src.connect(this.masterGain);
    } catch {
      // Element already connected
    }
  }

  private drawCompositeFrame() {
    const ctx = this.compCtx;
    const w = this.width;
    const h = this.height;

    const webglCanvas = document.querySelector('canvas');
    ctx.fillStyle = '#091118';
    ctx.fillRect(0, 0, w, h);

    if (webglCanvas && webglCanvas.width > 0 && webglCanvas.height > 0) {
      // Center-crop / cover 16:9 cleanly without distortion
      const srcRatio = webglCanvas.width / webglCanvas.height;
      const dstRatio = w / h;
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

    // Subtle widescreen cinema vignette at top & bottom
    const topGrad = ctx.createLinearGradient(0, 0, 0, 86);
    topGrad.addColorStop(0, 'rgba(4, 9, 15, 0.72)');
    topGrad.addColorStop(1, 'rgba(4, 9, 15, 0)');
    ctx.fillStyle = topGrad;
    ctx.fillRect(0, 0, w, 86);

    const botGrad = ctx.createLinearGradient(0, h - 185, 0, h);
    botGrad.addColorStop(0, 'rgba(4, 9, 15, 0)');
    botGrad.addColorStop(0.45, 'rgba(4, 9, 15, 0.72)');
    botGrad.addColorStop(1, 'rgba(4, 9, 15, 0.92)');
    ctx.fillStyle = botGrad;
    ctx.fillRect(0, h - 185, w, 185);

    // Top-left brand badge
    ctx.save();
    ctx.fillStyle = 'rgba(6, 14, 23, 0.78)';
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(28, 22, 336, 36, 18);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#34d399';
    ctx.beginPath();
    ctx.arc(46, 40, 5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.font = '700 13px Inter, system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.direction = 'ltr';
    ctx.fillText('ECOCHARGE 3D · SMART SOLAR MOBILITY HUB', 60, 44.5);

    // Top-right chapter indicator
    const stepText = `${this.caption.chapterIndex + 1} / ${this.caption.totalChapters}`;
    ctx.fillStyle = 'rgba(6, 14, 23, 0.78)';
    ctx.beginPath();
    ctx.roundRect(w - 98, 22, 70, 36, 18);
    ctx.fill();
    ctx.fillStyle = '#34d399';
    ctx.font = '700 13px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(stepText, w - 63, 45);
    ctx.restore();

    // Burned-in Lower-Third Subtitle Card
    if (this.caption.subtitle) {
      ctx.save();
      ctx.direction = this.caption.isRtl ? 'rtl' : 'ltr';
      ctx.textAlign = 'center';

      // Chapter Tag + Title line
      ctx.fillStyle = '#34d399';
      ctx.font = '700 14px Inter, system-ui, sans-serif';
      ctx.fillText(`${this.caption.tag}  —  ${this.caption.title}`, w * 0.5, h - 104);

      // Subtitle lines
      ctx.fillStyle = '#f8fafc';
      ctx.font = '600 19px Inter, system-ui, sans-serif';
      const lines = wrapOverlayLines(ctx, this.caption.subtitle, w - 210);
      lines.slice(0, 2).forEach((ln, idx) => {
        ctx.fillText(ln, w * 0.5, h - 72 + idx * 27);
      });

      // Bottom emerald progress bar
      const pct = (this.caption.chapterIndex + 1) / Math.max(1, this.caption.totalChapters);
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillRect(0, h - 5, w, 5);
      ctx.fillStyle = '#10b981';
      ctx.fillRect(0, h - 5, w * pct, 5);
      ctx.restore();
    }
  }

  public async start(): Promise<void> {
    if (this.isRecording) return;
    this.isRecording = true;
    this.frameCount = 0;
    this.audioSampleCount = 0;
    this.recordedChunks = [];

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.audioCtx = new AudioCtx();
    if (this.audioCtx.state === 'suspended') {
      await this.audioCtx.resume().catch(() => {});
    }
    const sampleRate = this.audioCtx.sampleRate || 48000;

    this.masterGain = this.audioCtx.createGain();
    this.masterGain.gain.value = 1.0;
    // Play through speakers AND capture into recording bus!
    this.masterGain.connect(this.audioCtx.destination);
    this.mixDest = this.audioCtx.createMediaStreamDestination();
    this.masterGain.connect(this.mixDest);

    // Probe WebCodecs H.264 + AAC/Opus for true fast-start ISO MP4 via mp4-muxer
    let canWebCodecsVideo = false;
    let chosenAudioMuxCodec: 'aac' | 'opus' | null = null;
    let chosenAudioWebCodec = '';

    if (typeof VideoEncoder !== 'undefined') {
      try {
        const vSup = await VideoEncoder.isConfigSupported({
          codec: 'avc1.42001f',
          width: this.width,
          height: this.height,
          bitrate: 4_200_000,
          framerate: this.fps,
        });
        canWebCodecsVideo = Boolean(vSup.supported);
      } catch {
        canWebCodecsVideo = false;
      }
    }

    if (canWebCodecsVideo && typeof AudioEncoder !== 'undefined') {
      for (const cand of [
        { mux: 'aac' as const, wc: 'mp4a.40.2' },
        { mux: 'opus' as const, wc: 'opus' },
      ]) {
        try {
          const aSup = await AudioEncoder.isConfigSupported({
            codec: cand.wc,
            sampleRate,
            numberOfChannels: 2,
            bitrate: 128_000,
          });
          if (aSup.supported) {
            chosenAudioMuxCodec = cand.mux;
            chosenAudioWebCodec = cand.wc;
            break;
          }
        } catch {
          // Try next codec
        }
      }
    }

    if (canWebCodecsVideo) {
      this.useWebCodecs = true;
      this.muxTarget = new ArrayBufferTarget();
      this.muxer = new Muxer({
        target: this.muxTarget,
        video: {
          codec: 'avc',
          width: this.width,
          height: this.height,
        },
        ...(chosenAudioMuxCodec
          ? {
              audio: {
                codec: chosenAudioMuxCodec,
                sampleRate,
                numberOfChannels: 2,
              },
            }
          : {}),
        fastStart: 'in-memory',
      });

      this.videoEncoder = new VideoEncoder({
        output: (chunk, meta) => {
          this.muxer?.addVideoChunk(chunk, meta);
        },
        error: (err) => {
          console.warn('WebCodecs VideoEncoder warning:', err);
        },
      });
      this.videoEncoder.configure({
        codec: 'avc1.42001f',
        width: this.width,
        height: this.height,
        bitrate: 4_200_000,
        framerate: this.fps,
      });

      if (chosenAudioMuxCodec && chosenAudioWebCodec && this.audioCtx && this.masterGain) {
        this.audioEncoder = new AudioEncoder({
          output: (chunk, meta) => {
            this.muxer?.addAudioChunk(chunk, meta);
          },
          error: (err) => {
            console.warn('WebCodecs AudioEncoder warning:', err);
          },
        });
        this.audioEncoder.configure({
          codec: chosenAudioWebCodec,
          sampleRate,
          numberOfChannels: 2,
          bitrate: 128_000,
        });

        // Capture live stereo PCM samples from masterGain (including silence gaps between chapters so A/V stays 100% synced!)
        this.scriptNode = this.audioCtx.createScriptProcessor(4096, 2, 2);
        const silentSink = this.audioCtx.createGain();
        silentSink.gain.value = 0;
        this.masterGain.connect(this.scriptNode);
        this.scriptNode.connect(silentSink);
        silentSink.connect(this.audioCtx.destination);

        this.scriptNode.onaudioprocess = (ev) => {
          if (!this.isRecording || !this.audioEncoder || this.audioEncoder.state !== 'configured') return;
          const inBuf = ev.inputBuffer;
          const frames = inBuf.length;
          const ch0 = inBuf.getChannelData(0);
          const ch1 = inBuf.numberOfChannels > 1 ? inBuf.getChannelData(1) : ch0;
          const planar = new Float32Array(frames * 2);
          planar.set(ch0, 0);
          planar.set(ch1, frames);

          const timestampUs = Math.round((this.audioSampleCount / sampleRate) * 1_000_000);
          this.audioSampleCount += frames;

          try {
            const ad = new AudioData({
              format: 'f32-planar',
              sampleRate,
              numberOfFrames: frames,
              numberOfChannels: 2,
              timestamp: timestampUs,
              data: planar,
            });
            this.audioEncoder.encode(ad);
            ad.close();
          } catch {
            // Ignore transient frame drop
          }
        };
      }
    } else {
      // Fallback: Native MediaRecorder ('video/mp4' supported natively in modern Chrome/Edge!)
      this.useWebCodecs = false;
      const canvasStream = this.compCanvas.captureStream(this.fps);
      const combined = new MediaStream([
        ...canvasStream.getVideoTracks(),
        ...(this.mixDest ? this.mixDest.stream.getAudioTracks() : []),
      ]);
      const candidates = [
        'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
        'video/mp4;codecs=avc1,opus',
        'video/mp4',
        'video/webm;codecs=vp9,opus',
        'video/webm',
      ];
      this.recorderMime =
        candidates.find((m) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m)) ??
        'video/webm';
      this.mediaRecorder = new MediaRecorder(combined, {
        mimeType: this.recorderMime,
        videoBitsPerSecond: 4_200_000,
      });
      this.mediaRecorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) this.recordedChunks.push(e.data);
      };
      this.mediaRecorder.start(250);
    }

    // Drive 30 fps composite frame pump using setInterval (continues smoothly even if tab briefly blurs!)
    this.drawCompositeFrame();
    this.rafTimer = window.setInterval(() => {
      if (!this.isRecording) return;
      this.drawCompositeFrame();

      if (this.useWebCodecs && this.videoEncoder && this.videoEncoder.state === 'configured') {
        const tsUs = Math.round((this.frameCount / this.fps) * 1_000_000);
        try {
          const vf = new VideoFrame(this.compCanvas, { timestamp: tsUs });
          const keyFrame = this.frameCount % (this.fps * 2) === 0;
          this.videoEncoder.encode(vf, { keyFrame });
          vf.close();
          this.frameCount++;
        } catch {
          // Ignore transient frame error
        }
      }
    }, Math.round(1000 / this.fps));
  }

  public async stopAndFinalize(): Promise<{ blob: Blob; url: string; sizeMb: string }> {
    this.isRecording = false;
    if (this.rafTimer !== null) {
      window.clearInterval(this.rafTimer);
      this.rafTimer = null;
    }

    if (this.scriptNode) {
      try {
        this.scriptNode.disconnect();
      } catch {
        // noop
      }
      this.scriptNode.onaudioprocess = null;
      this.scriptNode = null;
    }

    let blob: Blob;

    if (this.useWebCodecs && this.muxer && this.muxTarget) {
      try {
        if (this.videoEncoder && this.videoEncoder.state === 'configured') {
          await this.videoEncoder.flush();
          this.videoEncoder.close();
        }
      } catch {
        // noop
      }
      try {
        if (this.audioEncoder && this.audioEncoder.state === 'configured') {
          await this.audioEncoder.flush();
          this.audioEncoder.close();
        }
      } catch {
        // noop
      }
      this.muxer.finalize();
      blob = new Blob([this.muxTarget.buffer], { type: 'video/mp4' });
    } else if (this.mediaRecorder) {
      const rec = this.mediaRecorder;
      await new Promise<void>((resolve) => {
        if (rec.state === 'inactive') {
          resolve();
          return;
        }
        rec.onstop = () => resolve();
        rec.stop();
      });
      blob = new Blob(this.recordedChunks, { type: 'video/mp4' });
    } else {
      blob = new Blob([], { type: 'video/mp4' });
    }

    if (this.audioCtx) {
      try {
        await this.audioCtx.close();
      } catch {
        // noop
      }
      this.audioCtx = null;
    }

    const url = URL.createObjectURL(blob);
    const sizeMb = (blob.size / (1024 * 1024)).toFixed(1);
    return { blob, url, sizeMb };
  }
}
