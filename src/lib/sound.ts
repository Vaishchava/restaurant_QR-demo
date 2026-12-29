/**
 * Lightweight Web Audio synthesizer for kitchen alert chimes.
 * Needs zero external audio files and works reliably after one user tap ("Turn on sound").
 */
class KitchenAudioEngine {
  private ctx: AudioContext | null = null;

  private ensureContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public unlock(): boolean {
    const ctx = this.ensureContext();
    return Boolean(ctx);
  }

  private playTone(
    freq: number,
    startOffset: number,
    duration: number,
    gainPeak = 0.22,
    type: OscillatorType = "triangle"
  ) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + startOffset;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  /** Pleasant warm double chime for a brand-new incoming order. */
  public playNewOrderChime() {
    this.playTone(660, 0, 0.24, 0.24, "triangle");
    this.playTone(880, 0.18, 0.36, 0.26, "triangle");
  }

  /** Urgent 3-note alert when an order sits unaccepted past 3 minutes. */
  public playOverdueAlert() {
    this.playTone(880, 0, 0.18, 0.28, "square");
    this.playTone(698, 0.2, 0.18, 0.26, "square");
    this.playTone(880, 0.4, 0.28, 0.3, "square");
  }
}

export const kitchenAudio = new KitchenAudioEngine();
