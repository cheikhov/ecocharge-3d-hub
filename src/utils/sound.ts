// Subtle procedural Web Audio API foley & UI feedback (zero external MP3 assets).
// Strict cooldown throttling, soft filtered synthesis (no square/sawtooth buzz),
// polite low default gains (0.015–0.045), and silent autoplay-safe unlock on first gesture.

export type FootstepSurface = 'plaza' | 'deck' | 'ramp';
export type PaymentMethod = 'nfc' | 'card' | 'cash';
export type VehicleSoundType = 'bike' | 'scooter';

const MASTER_GAIN = 0.72;
const ROLL_IDLE_TIMEOUT_MS = 220;
const ROLL_MIN_SPEED = 0.15;

let audioCtx: AudioContext | null = null;
let masterGainNode: GainNode | null = null;
let compressorNode: DynamicsCompressorNode | null = null;
let whiteNoiseBuf: AudioBuffer | null = null;
let pinkNoiseBuf: AudioBuffer | null = null;
let userUnlocked = false;
let unlockListenersAttached = false;

const lastPlayed = new Map<string, number>();

interface RollVoice {
  noiseSrc: AudioBufferSourceNode;
  noiseFilter: BiquadFilterNode;
  noiseGain: GainNode;
  motorOsc: OscillatorNode;
  motorGain: GainNode;
  harmOsc: OscillatorNode;
  harmGain: GainNode;
  lastUpdateMs: number;
  active: boolean;
}

const rollVoices: Partial<Record<VehicleSoundType, RollVoice>> = {};
let rollWatchdogId: number | null = null;

function ensureUnlockListeners() {
  if (typeof window === 'undefined' || unlockListenersAttached) return;
  unlockListenersAttached = true;

  const unlock = () => {
    userUnlocked = true;
    const ctx = ensureCtx();
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    window.removeEventListener('pointerdown', unlock, true);
    window.removeEventListener('keydown', unlock, true);
    window.removeEventListener('touchstart', unlock, true);
  };

  window.addEventListener('pointerdown', unlock, { capture: true, passive: true });
  window.addEventListener('keydown', unlock, { capture: true, passive: true });
  window.addEventListener('touchstart', unlock, { capture: true, passive: true });
}

if (typeof window !== 'undefined') {
  ensureUnlockListeners();
}

function buildNoiseBuffers(ctx: AudioContext) {
  const len = Math.floor(ctx.sampleRate * 1.2);
  const white = ctx.createBuffer(1, len, ctx.sampleRate);
  const wData = white.getChannelData(0);
  for (let i = 0; i < len; i++) {
    wData[i] = Math.random() * 2 - 1;
  }

  // Paul Kellet's gentle pink-noise approximation for warm footsteps / tires / air
  const pink = ctx.createBuffer(1, len, ctx.sampleRate);
  const pData = pink.getChannelData(0);
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let b3 = 0;
  let b4 = 0;
  let b5 = 0;
  let b6 = 0;
  for (let i = 0; i < len; i++) {
    const x = wData[i];
    b0 = 0.99886 * b0 + x * 0.0555179;
    b1 = 0.99332 * b1 + x * 0.0750759;
    b2 = 0.96900 * b2 + x * 0.1538520;
    b3 = 0.86650 * b3 + x * 0.3104856;
    b4 = 0.55000 * b4 + x * 0.5329522;
    b5 = -0.7616 * b5 - x * 0.0168980;
    pData[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + x * 0.5362) * 0.11;
    b6 = x * 0.115926;
  }

  whiteNoiseBuf = white;
  pinkNoiseBuf = pink;
}

function ensureCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!userUnlocked) {
    ensureUnlockListeners();
    return null;
  }
  if (!audioCtx) {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return null;
    audioCtx = new Ctx();
    compressorNode = audioCtx.createDynamicsCompressor();
    compressorNode.threshold.setValueAtTime(-24, audioCtx.currentTime);
    compressorNode.knee.setValueAtTime(24, audioCtx.currentTime);
    compressorNode.ratio.setValueAtTime(4, audioCtx.currentTime);
    compressorNode.attack.setValueAtTime(0.01, audioCtx.currentTime);
    compressorNode.release.setValueAtTime(0.15, audioCtx.currentTime);

    masterGainNode = audioCtx.createGain();
    masterGainNode.gain.setValueAtTime(MASTER_GAIN, audioCtx.currentTime);

    compressorNode.connect(masterGainNode);
    masterGainNode.connect(audioCtx.destination);
    buildNoiseBuffers(audioCtx);
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function getReadyCtx(): { ctx: AudioContext; out: AudioNode } | null {
  const ctx = ensureCtx();
  if (!ctx || !compressorNode || ctx.state !== 'running') return null;
  return { ctx, out: compressorNode };
}

function canPlay(key: string, cooldownMs: number): boolean {
  const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const prev = lastPlayed.get(key) ?? -Infinity;
  if (now - prev < cooldownMs) return false;
  lastPlayed.set(key, now);
  return true;
}

function jitter(base: number, pct = 0.06): number {
  return base * (1 + (Math.random() * 2 - 1) * pct);
}

function playSine(
  freqStart: number,
  freqEnd: number,
  duration: number,
  gainVal: number,
  delay = 0,
  type: 'sine' | 'triangle' = 'sine',
  attack = 0.012
) {
  const ready = getReadyCtx();
  if (!ready) return;
  const { ctx, out } = ready;
  const now = ctx.currentTime + delay;

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(Math.max(20, freqStart), now);
  if (Math.abs(freqEnd - freqStart) > 0.5) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
  }

  const peak = Math.max(0.0005, gainVal);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(peak, now + Math.min(attack, duration * 0.45));
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(gain);
  gain.connect(out);
  osc.start(now);
  osc.stop(now + duration + 0.03);
}

function playFilteredTone(
  freqStart: number,
  freqEnd: number,
  cutoffHz: number,
  duration: number,
  gainVal: number,
  delay = 0
) {
  const ready = getReadyCtx();
  if (!ready) return;
  const { ctx, out } = ready;
  const now = ctx.currentTime + delay;

  const osc = ctx.createOscillator();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();

  osc.type = 'triangle';
  osc.frequency.setValueAtTime(Math.max(20, freqStart), now);
  if (Math.abs(freqEnd - freqStart) > 0.5) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
  }

  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(cutoffHz, now);
  filter.Q.setValueAtTime(0.8, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(Math.max(0.0005, gainVal), now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(filter);
  filter.connect(gain);
  gain.connect(out);
  osc.start(now);
  osc.stop(now + duration + 0.03);
}

function playNoiseBurst(opts: {
  pink?: boolean;
  filterType?: BiquadFilterType;
  freqStart: number;
  freqEnd?: number;
  q?: number;
  duration: number;
  gainVal: number;
  delay?: number;
  attack?: number;
}) {
  const ready = getReadyCtx();
  if (!ready) return;
  const { ctx, out } = ready;
  const buf = opts.pink ? pinkNoiseBuf : whiteNoiseBuf;
  if (!buf) return;

  const now = ctx.currentTime + (opts.delay ?? 0);
  const src = ctx.createBufferSource();
  src.buffer = buf;

  const filter = ctx.createBiquadFilter();
  filter.type = opts.filterType ?? 'bandpass';
  filter.frequency.setValueAtTime(Math.max(40, opts.freqStart), now);
  if (opts.freqEnd && Math.abs(opts.freqEnd - opts.freqStart) > 1) {
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, opts.freqEnd), now + opts.duration);
  }
  filter.Q.setValueAtTime(opts.q ?? 1.2, now);

  const gain = ctx.createGain();
  const atk = Math.min(opts.attack ?? 0.008, opts.duration * 0.4);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(Math.max(0.0005, opts.gainVal), now + atk);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + opts.duration);

  const maxOffset = Math.max(0, buf.duration - opts.duration - 0.04);
  const offset = Math.random() * maxOffset;

  src.connect(filter);
  filter.connect(gain);
  gain.connect(out);
  src.start(now, offset, opts.duration + 0.02);
}

function ensureRollVoice(type: VehicleSoundType): RollVoice | null {
  const ready = getReadyCtx();
  if (!ready || !pinkNoiseBuf) return null;
  const existing = rollVoices[type];
  if (existing) return existing;

  const { ctx, out } = ready;
  const now = ctx.currentTime;

  const noiseSrc = ctx.createBufferSource();
  noiseSrc.buffer = pinkNoiseBuf;
  noiseSrc.loop = true;

  const noiseFilter = ctx.createBiquadFilter();
  noiseFilter.type = 'bandpass';
  noiseFilter.frequency.setValueAtTime(type === 'bike' ? 780 : 900, now);
  noiseFilter.Q.setValueAtTime(type === 'bike' ? 1.1 : 1.4, now);

  const noiseGain = ctx.createGain();
  noiseGain.gain.setValueAtTime(0, now);

  const motorOsc = ctx.createOscillator();
  motorOsc.type = 'sine';
  motorOsc.frequency.setValueAtTime(type === 'bike' ? 190 : 135, now);

  const motorGain = ctx.createGain();
  motorGain.gain.setValueAtTime(0, now);

  const harmOsc = ctx.createOscillator();
  harmOsc.type = 'triangle';
  harmOsc.frequency.setValueAtTime(type === 'bike' ? 520 : 270, now);

  const harmFilter = ctx.createBiquadFilter();
  harmFilter.type = 'lowpass';
  harmFilter.frequency.setValueAtTime(950, now);

  const harmGain = ctx.createGain();
  harmGain.gain.setValueAtTime(0, now);

  noiseSrc.connect(noiseFilter);
  noiseFilter.connect(noiseGain);
  noiseGain.connect(out);

  motorOsc.connect(motorGain);
  motorGain.connect(out);

  harmOsc.connect(harmFilter);
  harmFilter.connect(harmGain);
  harmGain.connect(out);

  noiseSrc.start(now);
  motorOsc.start(now);
  harmOsc.start(now);

  const voice: RollVoice = {
    noiseSrc,
    noiseFilter,
    noiseGain,
    motorOsc,
    motorGain,
    harmOsc,
    harmGain,
    lastUpdateMs: 0,
    active: false,
  };
  rollVoices[type] = voice;
  ensureRollWatchdog();
  return voice;
}

function silenceRollVoice(voice: RollVoice) {
  if (!audioCtx || !voice.active) return;
  const now = audioCtx.currentTime;
  voice.noiseGain.gain.setTargetAtTime(0, now, 0.08);
  voice.motorGain.gain.setTargetAtTime(0, now, 0.08);
  voice.harmGain.gain.setTargetAtTime(0, now, 0.08);
  voice.active = false;
}

function ensureRollWatchdog() {
  if (typeof window === 'undefined' || rollWatchdogId !== null) return;
  rollWatchdogId = window.setInterval(() => {
    const nowMs = performance.now();
    (Object.keys(rollVoices) as VehicleSoundType[]).forEach((k) => {
      const v = rollVoices[k];
      if (v && v.active && nowMs - v.lastUpdateMs > ROLL_IDLE_TIMEOUT_MS) {
        silenceRollVoice(v);
      }
    });
  }, 180);
}

export const soundFx = {
  /** Subtle proximity / discovery ping */
  detect(enabled: boolean): void {
    if (!enabled || !canPlay('detect', 320)) return;
    playSine(520, 587, 0.14, 0.030, 0, 'sine', 0.014);
    playSine(1040, 1175, 0.09, 0.010, 0.02, 'triangle', 0.010);
  },

  /** Soft damped electromechanical latch lock */
  lock(enabled: boolean): void {
    if (!enabled || !canPlay('lock', 280)) return;
    playNoiseBurst({
      pink: false,
      filterType: 'bandpass',
      freqStart: 1350,
      q: 2.0,
      duration: 0.030,
      gainVal: 0.024,
    });
    playSine(165, 78, 0.10, 0.036, 0, 'sine', 0.006);
    playFilteredTone(320, 340, 900, 0.12, 0.022, 0.065);
  },

  /** Gentle rising contactless NFC confirmation chime */
  nfcSuccess(enabled: boolean): void {
    if (!enabled || !canPlay('nfcSuccess', 450)) return;
    playSine(587.3, 587.3, 0.12, 0.028, 0, 'sine', 0.010);
    playSine(784.0, 784.0, 0.14, 0.030, 0.075, 'sine', 0.010);
    playSine(1046.5, 1046.5, 0.22, 0.026, 0.155, 'sine', 0.012);
  },

  /** Soft power-bank bay unlatch + release chime */
  powerBankRelease(enabled: boolean): void {
    if (!enabled || !canPlay('powerBankRelease', 450)) return;
    playNoiseBurst({
      pink: false,
      filterType: 'bandpass',
      freqStart: 1550,
      q: 2.2,
      duration: 0.028,
      gainVal: 0.022,
    });
    playSine(392, 440, 0.10, 0.028, 0.02, 'triangle', 0.010);
    playSine(587.3, 587.3, 0.16, 0.028, 0.095, 'sine', 0.012);
  },

  /** Polite filtered anti-tamper alert pulse (no harsh sawtooth) */
  alarmPulse(enabled: boolean): void {
    if (!enabled || !canPlay('alarmPulse', 1100)) return;
    playFilteredTone(660, 620, 1180, 0.16, 0.028, 0);
    playFilteredTone(520, 490, 1050, 0.18, 0.026, 0.19);
  },

  /** Soft filtered noise footstep thud + delicate heel tap */
  step(surface: FootstepSurface, enabled: boolean): void {
    if (!enabled || !canPlay('step', 160)) return;
    const isDeck = surface === 'deck';
    const isRamp = surface === 'ramp';
    const thudFreq = jitter(isDeck ? 490 : isRamp ? 420 : 350, 0.08);
    const heelFreq = jitter(isDeck ? 1420 : isRamp ? 1150 : 920, 0.09);
    const baseGain = isDeck ? 0.025 : isRamp ? 0.023 : 0.020;

    playNoiseBurst({
      pink: true,
      filterType: 'lowpass',
      freqStart: thudFreq,
      freqEnd: thudFreq * 0.55,
      q: 0.9,
      duration: jitter(0.068, 0.08),
      gainVal: jitter(baseGain, 0.1),
      attack: 0.006,
    });
    playNoiseBurst({
      pink: false,
      filterType: 'bandpass',
      freqStart: heelFreq,
      q: isDeck ? 1.8 : 1.3,
      duration: 0.024,
      gainVal: jitter(isDeck ? 0.013 : 0.009, 0.1),
      delay: 0.005,
      attack: 0.003,
    });
  },

  /**
   * Subtle continuous electric motor + rubber tire rolling hum.
   * Call from useFrame with linear speed in m/s; automatically fades silent when speed < 0.15 m/s or idle.
   */
  vehicleRoll(type: VehicleSoundType, speed: number, enabled: boolean): void {
    const voice = rollVoices[type];
    if (!enabled || !Number.isFinite(speed) || speed < ROLL_MIN_SPEED) {
      if (voice) silenceRollVoice(voice);
      return;
    }

    const activeVoice = ensureRollVoice(type);
    const ctx = audioCtx;
    if (!activeVoice || !ctx || ctx.state !== 'running') return;

    const norm = Math.min(1, Math.max(0, (speed - ROLL_MIN_SPEED) / 2.2));
    const now = ctx.currentTime;
    activeVoice.lastUpdateMs = performance.now();
    activeVoice.active = true;

    if (type === 'bike') {
      activeVoice.noiseFilter.frequency.setTargetAtTime(620 + norm * 360, now, 0.09);
      activeVoice.noiseGain.gain.setTargetAtTime(0.006 + norm * 0.013, now, 0.08);
      activeVoice.motorOsc.frequency.setTargetAtTime(185 + norm * 165, now, 0.09);
      activeVoice.motorGain.gain.setTargetAtTime(0.003 + norm * 0.010, now, 0.08);
      activeVoice.harmOsc.frequency.setTargetAtTime(520 + norm * 280, now, 0.09);
      activeVoice.harmGain.gain.setTargetAtTime(0.001 + norm * 0.004, now, 0.08);
    } else {
      activeVoice.noiseFilter.frequency.setTargetAtTime(700 + norm * 420, now, 0.09);
      activeVoice.noiseGain.gain.setTargetAtTime(0.004 + norm * 0.009, now, 0.08);
      activeVoice.motorOsc.frequency.setTargetAtTime(130 + norm * 195, now, 0.08);
      activeVoice.motorGain.gain.setTargetAtTime(0.005 + norm * 0.014, now, 0.08);
      activeVoice.harmOsc.frequency.setTargetAtTime(260 + norm * 390, now, 0.08);
      activeVoice.harmGain.gain.setTargetAtTime(0.002 + norm * 0.005, now, 0.08);
    }
  },

  /** Crisp gentle mechanical snap + soft rising electric connection chime */
  plugIn(enabled: boolean): void {
    if (!enabled || !canPlay('plugIn', 300)) return;
    playNoiseBurst({
      pink: false,
      filterType: 'bandpass',
      freqStart: 1900,
      freqEnd: 1100,
      q: 2.4,
      duration: 0.022,
      gainVal: 0.028,
      attack: 0.002,
    });
    playSine(210, 105, 0.065, 0.024, 0, 'sine', 0.004);
    playSine(523.3, 659.3, 0.12, 0.022, 0.045, 'sine', 0.010);
    playSine(784.0, 784.0, 0.18, 0.022, 0.115, 'sine', 0.012);
  },

  /** Soft tactile release click + subtle falling tone */
  unplug(enabled: boolean): void {
    if (!enabled || !canPlay('unplug', 300)) return;
    playNoiseBurst({
      pink: false,
      filterType: 'bandpass',
      freqStart: 1450,
      freqEnd: 780,
      q: 1.9,
      duration: 0.024,
      gainVal: 0.022,
      attack: 0.003,
    });
    playSine(540, 320, 0.13, 0.022, 0.02, 'sine', 0.008);
  },

  /** Gentle payment terminal interaction sound (NFC beep, card slide, or cash roller whir) */
  paymentTap(method: PaymentMethod, enabled: boolean): void {
    if (!enabled || !canPlay(`paymentTap:${method}`, 260)) return;
    if (method === 'nfc') {
      playSine(1175, 1175, 0.068, 0.028, 0, 'sine', 0.006);
      playSine(1568, 1568, 0.055, 0.012, 0.05, 'sine', 0.006);
    } else if (method === 'card') {
      playNoiseBurst({
        pink: false,
        filterType: 'bandpass',
        freqStart: 1200,
        freqEnd: 2450,
        q: 1.6,
        duration: 0.11,
        gainVal: 0.028,
        attack: 0.012,
      });
      playNoiseBurst({
        pink: true,
        filterType: 'bandpass',
        freqStart: 920,
        q: 2.0,
        duration: 0.026,
        gainVal: 0.022,
        delay: 0.105,
        attack: 0.003,
      });
    } else {
      playNoiseBurst({
        pink: true,
        filterType: 'bandpass',
        freqStart: 420,
        freqEnd: 680,
        q: 1.1,
        duration: 0.22,
        gainVal: 0.026,
        attack: 0.020,
      });
      playSine(138, 185, 0.20, 0.016, 0.01, 'triangle', 0.025);
    }
  },

  /** Warm soothing payment approved double-chime */
  paymentApproved(enabled: boolean): void {
    if (!enabled || !canPlay('paymentApproved', 500)) return;
    playSine(587.3, 587.3, 0.16, 0.032, 0, 'sine', 0.010);
    playSine(1174.6, 1174.6, 0.12, 0.008, 0.01, 'sine', 0.012);
    playSine(880.0, 880.0, 0.28, 0.036, 0.11, 'sine', 0.012);
    playSine(1760.0, 1760.0, 0.18, 0.007, 0.12, 'sine', 0.015);
  },

  /** Soft latch click + gentle damped glass door open sweep */
  lockerOpen(enabled: boolean): void {
    if (!enabled || !canPlay('lockerOpen', 400)) return;
    playNoiseBurst({
      pink: false,
      filterType: 'bandpass',
      freqStart: 1700,
      q: 2.2,
      duration: 0.022,
      gainVal: 0.024,
      attack: 0.002,
    });
    playSine(260, 170, 0.055, 0.020, 0, 'sine', 0.004);
    playNoiseBurst({
      pink: true,
      filterType: 'bandpass',
      freqStart: 280,
      freqEnd: 540,
      q: 0.95,
      duration: 0.24,
      gainVal: 0.022,
      delay: 0.04,
      attack: 0.035,
    });
  },

  /** Gentle damped glass door close + cushioned magnetic seal */
  lockerClose(enabled: boolean): void {
    if (!enabled || !canPlay('lockerClose', 400)) return;
    playNoiseBurst({
      pink: true,
      filterType: 'bandpass',
      freqStart: 500,
      freqEnd: 240,
      q: 0.95,
      duration: 0.19,
      gainVal: 0.020,
      attack: 0.025,
    });
    playSine(145, 72, 0.085, 0.030, 0.16, 'sine', 0.005);
    playNoiseBurst({
      pink: false,
      filterType: 'bandpass',
      freqStart: 1250,
      q: 2.0,
      duration: 0.020,
      gainVal: 0.016,
      delay: 0.165,
      attack: 0.002,
    });
  },
};
