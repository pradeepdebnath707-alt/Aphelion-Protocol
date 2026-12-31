import type { AudioMode } from './types';

/**
 * Procedural Web Audio synthesizer with realistic Vacuum Audio Toggle:
 * - 'hull': Muffled low-pass hull-vibration conduction acoustics
 * - 'cinematic': Bright crisp sci-fi SFX
 */
export class SpaceAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private vacuumFilter: BiquadFilterNode | null = null;
  private thrusterOsc: OscillatorNode | null = null;
  private thrusterGain: GainNode | null = null;
  private mode: AudioMode = 'hull';
  private muted = false;

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.vacuumFilter = this.ctx.createBiquadFilter();
      this.vacuumFilter.type = 'lowpass';
      this.vacuumFilter.frequency.value = this.mode === 'hull' ? 420 : 6200;
      this.vacuumFilter.Q.value = 1.4;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.35;

      this.vacuumFilter.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      // Continuous low thruster bed
      this.thrusterOsc = this.ctx.createOscillator();
      this.thrusterOsc.type = 'sawtooth';
      this.thrusterOsc.frequency.value = 46;
      this.thrusterGain = this.ctx.createGain();
      this.thrusterGain.gain.value = 0;
      this.thrusterOsc.connect(this.thrusterGain);
      this.thrusterGain.connect(this.vacuumFilter);
      this.thrusterOsc.start();
    } catch {
      // Ignore if AudioContext blocked
    }
  }

  setMode(mode: AudioMode) {
    this.mode = mode;
    if (this.vacuumFilter && this.ctx) {
      this.vacuumFilter.frequency.setTargetAtTime(mode === 'hull' ? 420 : 6200, this.ctx.currentTime, 0.08);
    }
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.35, this.ctx.currentTime, 0.04);
    }
  }

  setThrustLevel(level: number) {
    if (!this.thrusterGain || !this.thrusterOsc || !this.ctx) return;
    const clamped = Math.max(0, Math.min(1, level));
    this.thrusterGain.gain.setTargetAtTime(clamped * 0.14, this.ctx.currentTime, 0.06);
    this.thrusterOsc.frequency.setTargetAtTime(42 + clamped * 38, this.ctx.currentTime, 0.06);
  }

  playPing() {
    this.tone(880, 440, 0.65, 'sine', 0.18);
  }

  playMiningTick() {
    const jitter = 0.92 + Math.random() * 0.16;
    this.tone(180 * jitter, 110 * jitter, 0.08, 'sawtooth', 0.09);
  }

  playSalvageFracture() {
    this.tone(240, 58, 0.32, 'triangle', 0.28);
    this.tone(520, 780, 0.18, 'sine', 0.16);
  }

  playTetherLock(locked: boolean) {
    if (locked) {
      this.tone(330, 660, 0.22, 'triangle', 0.18);
    } else {
      this.tone(440, 220, 0.14, 'triangle', 0.12);
    }
  }

  playVaultSocket(count: number) {
    const base = 260 + count * 90;
    this.tone(base, base * 1.5, 0.45, 'sine', 0.22);
  }

  playFlareWarning() {
    this.tone(620, 480, 0.28, 'square', 0.12);
  }

  playImpact() {
    this.tone(120, 38, 0.26, 'sawtooth', 0.28);
  }

  playClick() {
    this.tone(640, 780, 0.06, 'sine', 0.08);
  }

  private tone(freqStart: number, freqEnd: number, duration: number, type: OscillatorType, gainVal: number) {
    if (!this.ctx || !this.vacuumFilter || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(this.vacuumFilter);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  dispose() {
    try {
      this.thrusterOsc?.stop();
      void this.ctx?.close();
    } catch {
      // Ignore cleanup errors
    }
    this.ctx = null;
  }
}
