import { gameEvents } from '../core/eventBus';

class RetroAudioEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private engineOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;

  private screechSource: AudioBufferSourceNode | null = null;
  private screechFilter: BiquadFilterNode | null = null;
  private screechGain: GainNode | null = null;
  private initialized = false;
  private unsubscribes: Array<() => void> = [];
  private lastApproachAudioAt = 0;
  private lastContinuousSyncAt = 0;

  public attachEventListeners(): void {
    this.detachEventListeners();
    this.unsubscribes = [
      gameEvents.on('VEHICLE_BUMP', () => this.playBump()),
      gameEvents.on('CHAIN_BROKEN', () => this.playChainBreak()),
      gameEvents.on('CHAIN_SNAPPED', () => this.playChainBreak()),
      gameEvents.on('CHAIN_LOCKED', () => this.playChainLink(true)),
      gameEvents.on('STRAY_RECRUITED', () => this.playChainLink(true)),
      gameEvents.on('CAPTIVE_CAPTURED', () => this.playTone(210, 0.16, 'sawtooth', 0.06, 150)),
      gameEvents.on('CAPTIVE_RESCUED', () => this.playRescueChime()),
      gameEvents.on('BOOST_TRIGGERED', () => this.playBoost()),
      gameEvents.on('POWERUP_COLLECTED', () => this.playChainLink(false)),
      gameEvents.on('GOAL_OR_LAP', (e) => {
        if (e.awarded) {
          this.playLapChime(e.stageChanged);
        } else {
          this.playIncompleteBuzz();
        }
      }),
      gameEvents.on('LAP_APPROACH_TICK', (e) => this.playApproachTick(e.step)),
      gameEvents.on('COUNTDOWN_TICK', (e) => this.playCountdownBeep(e.value === 0)),
    ];
  }

  public detachEventListeners(): void {
    for (const fn of this.unsubscribes) fn();
    this.unsubscribes = [];
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) this.silenceContinuous();
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    if (!this.initialized && this.ctx) {
      this.setupContinuousNodes();
      this.initialized = true;
    }
  }

  private setupContinuousNodes(): void {
    if (!this.ctx) return;

    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = 55;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 280;

    const gain = this.ctx.createGain();
    gain.gain.value = 0;

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start();

    this.engineOsc = osc;
    this.engineFilter = filter;
    this.engineGain = gain;

    const bufferSize = this.ctx.sampleRate * 2;
    const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = noiseBuffer;
    noise.loop = true;

    const sFilter = this.ctx.createBiquadFilter();
    sFilter.type = 'bandpass';
    sFilter.frequency.value = 1350;
    sFilter.Q.value = 2.6;

    const sGain = this.ctx.createGain();
    sGain.gain.value = 0;

    noise.connect(sFilter);
    sFilter.connect(sGain);
    sGain.connect(this.ctx.destination);
    noise.start();

    this.screechSource = noise;
    this.screechFilter = sFilter;
    this.screechGain = sGain;
  }

  public updateContinuous(speedRatio: number, isDrifting: boolean, active: boolean): void {
    if (!this.ctx || !this.engineOsc || !this.engineGain || !this.engineFilter || !this.screechGain || !this.screechFilter) {
      return;
    }
    const now = this.ctx.currentTime;
    if (this.muted || !active) {
      if (this.lastContinuousSyncAt !== -1) {
        this.lastContinuousSyncAt = -1;
        this.engineGain.gain.setTargetAtTime(0, now, 0.05);
        this.screechGain.gain.setTargetAtTime(0, now, 0.04);
      }
      return;
    }
    // Throttle continuous AudioParam scheduling to ~20Hz to prevent Web Audio event queue churn
    if (now - this.lastContinuousSyncAt < 0.05) {
      return;
    }
    this.lastContinuousSyncAt = now;

    const clamped = Math.max(0, Math.min(1.3, speedRatio));
    const gear = Math.min(3, Math.floor(clamped * 3.1));
    const gearProgress = clamped * 3.1 - gear;
    const baseFreq = 52 + gear * 18 + gearProgress * 64 + clamped * 28;
    this.engineOsc.frequency.setTargetAtTime(baseFreq, now, 0.04);
    this.engineFilter.frequency.setTargetAtTime(240 + clamped * 460, now, 0.05);
    this.engineGain.gain.setTargetAtTime(0.032 + Math.min(0.03, clamped * 0.025), now, 0.05);

    if (isDrifting && clamped > 0.22) {
      this.screechFilter.frequency.setTargetAtTime(1480, now, 0.04);
      this.screechFilter.Q.setTargetAtTime(3.2, now, 0.04);
      this.screechGain.gain.setTargetAtTime(0.035, now, 0.03);
    } else {
      this.screechGain.gain.setTargetAtTime(0, now, 0.04);
    }
  }

  public silenceContinuous(): void {
    if (!this.ctx || !this.engineGain || !this.screechGain) return;
    const now = this.ctx.currentTime;
    this.engineGain.gain.setTargetAtTime(0, now, 0.03);
    this.screechGain.gain.setTargetAtTime(0, now, 0.03);
  }

  private playTone(freq: number, duration = 0.12, type: OscillatorType = 'square', volume = 0.06, slideToFreq?: number): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideToFreq) {
      osc.frequency.exponentialRampToValueAtTime(slideToFreq, now + duration);
    }
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  private playCountdownBeep(isGo: boolean): void {
    if (isGo) this.playTone(880, 0.28, 'square', 0.07);
    else this.playTone(440, 0.13, 'square', 0.055);
  }

  private playBoost(): void {
    this.playTone(220, 0.24, 'sawtooth', 0.05, 620);
  }

  private playBump(): void {
    this.playTone(125, 0.11, 'triangle', 0.08, 48);
  }

  private playChainBreak(): void {
    this.playTone(320, 0.14, 'sawtooth', 0.085, 95);
    setTimeout(() => {
      this.playTone(740, 0.1, 'square', 0.055, 210);
    }, 45);
  }

  private playChainLink(isFullChain: boolean): void {
    if (isFullChain) {
      this.playTone(523, 0.09, 'square', 0.055);
      setTimeout(() => this.playTone(659, 0.09, 'square', 0.055), 65);
      setTimeout(() => this.playTone(784, 0.16, 'square', 0.06), 130);
    } else {
      this.playTone(540, 0.08, 'triangle', 0.045, 720);
    }
  }

  private playLapChime(isStageChange: boolean): void {
    if (this.muted || !this.ctx) return;
    const notes = isStageChange ? [523, 659, 784, 1046] : [587, 784, 988];
    notes.forEach((n, idx) => {
      setTimeout(() => {
        this.playTone(n, isStageChange && idx === notes.length - 1 ? 0.32 : 0.11, 'square', 0.055);
      }, idx * 85);
    });
  }

  private playIncompleteBuzz(): void {
    if (this.muted || !this.ctx) return;
    this.playTone(170, 0.14, 'sawtooth', 0.065, 130);
    setTimeout(() => {
      this.playTone(135, 0.18, 'sawtooth', 0.06, 95);
    }, 110);
  }

  private playApproachTick(step: number): void {
    if (this.muted || !this.ctx) return;
    const nowMs = performance.now();
    if (nowMs - this.lastApproachAudioAt < 180) return;
    this.lastApproachAudioAt = nowMs;

    // Distinct soft rhythmic proximity tick rising subtly (step 3 -> 2 -> 1)
    const freq = step === 1 ? 820 : step === 2 ? 660 : 540;
    this.playTone(freq, 0.055, 'sine', 0.042, freq * 1.12);
  }

  private playRescueChime(): void {
    if (this.muted || !this.ctx) return;
    this.playTone(587, 0.08, 'triangle', 0.06);
    setTimeout(() => this.playTone(880, 0.1, 'triangle', 0.06), 60);
    setTimeout(() => this.playTone(1174, 0.16, 'square', 0.055), 120);
  }

  public dispose(): void {
    this.detachEventListeners();
    this.silenceContinuous();
    try {
      this.engineOsc?.stop();
      this.screechSource?.stop();
      void this.ctx?.close();
    } catch {
      // Ignore cleanup errors
    }
    this.ctx = null;
    this.initialized = false;
  }
}

export const retroAudio = new RetroAudioEngine();
