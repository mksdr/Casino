// Web Audio API synthesizer for lightweight, zero-asset casino sound effects

export type SoundEffect =
  | 'chip'
  | 'spin'
  | 'tick'
  | 'card'
  | 'dice'
  | 'win'
  | 'jackpot'
  | 'loss'
  | 'crash'
  | 'bankrupt'
  | 'bell';

const MUTE_STORAGE_KEY = 'grand_felt_muted';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted: boolean = false;

  constructor() {
    if (typeof window !== 'undefined') {
      const saved = window.localStorage.getItem(MUTE_STORAGE_KEY);
      // Default to unmuted on /display, softly enabled on player with easy toggle
      this.muted = saved === 'true';
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(MUTE_STORAGE_KEY, String(muted));
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    if (!this.muted) {
      this.play('chip');
    }
    return this.muted;
  }

  private getContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private tone(
    ctx: AudioContext,
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    gainPeak = 0.12,
    delay = 0,
    endFreq?: number,
  ): void {
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), start + duration);
    }
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(gainPeak, start + Math.min(0.015, duration * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  public play(effect: SoundEffect): void {
    const ctx = this.getContext();
    if (!ctx) return;

    switch (effect) {
      case 'chip':
        this.tone(ctx, 1850, 0.045, 'triangle', 0.09, 0, 2400);
        this.tone(ctx, 1180, 0.055, 'sine', 0.06, 0.01, 950);
        break;
      case 'tick':
        this.tone(ctx, 980, 0.028, 'triangle', 0.065, 0, 420);
        break;
      case 'spin':
        for (let i = 0; i < 6; i++) {
          this.tone(ctx, 640 + i * 70, 0.04, 'triangle', 0.05, i * 0.055, 420);
        }
        break;
      case 'card':
        this.tone(ctx, 420, 0.055, 'sawtooth', 0.045, 0, 180);
        this.tone(ctx, 920, 0.035, 'triangle', 0.04, 0.015, 500);
        break;
      case 'dice':
        for (let i = 0; i < 5; i++) {
          this.tone(ctx, 500 + (i % 3) * 190, 0.04, 'square', 0.035, i * 0.065, 220);
        }
        break;
      case 'win':
        this.tone(ctx, 523.25, 0.14, 'triangle', 0.12, 0);
        this.tone(ctx, 659.25, 0.14, 'triangle', 0.12, 0.09);
        this.tone(ctx, 783.99, 0.26, 'triangle', 0.13, 0.18);
        break;
      case 'jackpot':
        [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((freq, idx) => {
          this.tone(ctx, freq, 0.24, 'triangle', 0.13, idx * 0.085);
        });
        break;
      case 'loss':
        this.tone(ctx, 310, 0.15, 'sine', 0.08, 0, 220);
        this.tone(ctx, 220, 0.2, 'sine', 0.07, 0.11, 165);
        break;
      case 'crash':
        this.tone(ctx, 190, 0.34, 'sawtooth', 0.14, 0, 42);
        this.tone(ctx, 110, 0.38, 'square', 0.09, 0.03, 35);
        break;
      case 'bankrupt':
        this.tone(ctx, 293.66, 0.22, 'sawtooth', 0.09, 0, 277.18);
        this.tone(ctx, 261.63, 0.24, 'sawtooth', 0.09, 0.22, 246.94);
        this.tone(ctx, 220.0, 0.45, 'sawtooth', 0.1, 0.46, 146.83);
        break;
      case 'bell':
        this.tone(ctx, 880, 0.28, 'sine', 0.12, 0);
        this.tone(ctx, 1318.5, 0.35, 'sine', 0.09, 0.07);
        break;
    }
  }
}

export const soundEngine = new SoundEngine();
