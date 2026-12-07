// Lightweight procedural Web Audio API feedback tones (no external audio assets)

let audioCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (Ctx) {
      audioCtx = new Ctx();
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(freq: number, duration: number, type: OscillatorType = 'sine', gainVal = 0.08, delay = 0) {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export const soundFx = {
  detect(enabled: boolean) {
    if (!enabled) return;
    playTone(520, 0.12, 'triangle', 0.07);
  },
  lock(enabled: boolean) {
    if (!enabled) return;
    playTone(210, 0.09, 'square', 0.06);
    playTone(330, 0.12, 'triangle', 0.07, 0.08);
  },
  nfcSuccess(enabled: boolean) {
    if (!enabled) return;
    playTone(660, 0.1, 'sine', 0.08);
    playTone(880, 0.14, 'sine', 0.08, 0.09);
    playTone(1175, 0.18, 'sine', 0.07, 0.18);
  },
  powerBankRelease(enabled: boolean) {
    if (!enabled) return;
    playTone(440, 0.09, 'triangle', 0.07);
    playTone(660, 0.14, 'sine', 0.08, 0.09);
  },
  alarmPulse(enabled: boolean) {
    if (!enabled) return;
    playTone(880, 0.16, 'sawtooth', 0.06);
    playTone(620, 0.16, 'sawtooth', 0.06, 0.18);
  },
};
