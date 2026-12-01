import { AudioStore } from './audio-store';

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private activeAudio: HTMLAudioElement | null = null;
  private activeObjectUrl: string | null = null;
  private readonly audioStore: AudioStore;

  constructor(audioStore = new AudioStore()) {
    this.audioStore = audioStore;
  }

  public unlock(): void {
    const ctx = this.ensureContext();
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume();
    }
  }

  public async play(soundId: string): Promise<void> {
    this.stop();
    this.unlock();

    if (soundId.startsWith('snd_')) {
      try {
        const url = await this.audioStore.loadPlayableUrl(soundId);
        if (url) {
          this.activeObjectUrl = url;
          const audio = new Audio(url);
          audio.onended = () => this.stop();
          this.activeAudio = audio;
          await audio.play();
          return;
        }
      } catch {
        // Fallback to built-in gentle tone if custom file failed
      }
    }

    this.playBuiltin(soundId);
  }

  public stop(): void {
    if (this.activeAudio) {
      this.activeAudio.pause();
      this.activeAudio.currentTime = 0;
      this.activeAudio.onended = null;
      this.activeAudio = null;
    }
    if (this.activeObjectUrl) {
      URL.revokeObjectURL(this.activeObjectUrl);
      this.activeObjectUrl = null;
    }
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    return this.ctx;
  }

  private playBuiltin(id: string): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    if (ctx.state === 'suspended') {
      void ctx.resume();
    }

    const now = ctx.currentTime;
    if (id === 'chime') {
      this.playTone(ctx, 783.99, 0.28, 0.25, 'triangle', now);
      this.playTone(ctx, 1046.5, 0.36, 0.24, 'triangle', now + 0.14);
      this.playTone(ctx, 1318.51, 0.45, 0.2, 'sine', now + 0.28);
      return;
    }

    if (id === 'beacon') {
      this.playTone(ctx, 440, 0.35, 0.28, 'sine', now);
      this.playTone(ctx, 554.37, 0.45, 0.26, 'sine', now + 0.22);
      return;
    }

    // Default: gentle marimba-like two-note chime
    this.playTone(ctx, 523.25, 0.32, 0.26, 'sine', now);
    this.playTone(ctx, 659.25, 0.42, 0.24, 'sine', now + 0.16);
  }

  private playTone(
    ctx: AudioContext,
    frequency: number,
    durationSec: number,
    peakGain: number,
    wave: OscillatorType,
    startTime: number,
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(frequency, startTime);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.exponentialRampToValueAtTime(peakGain, startTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(startTime);
    osc.stop(startTime + durationSec + 0.02);
  }
}
