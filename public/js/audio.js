class SoundEngine {
  constructor() {
    this.ctx = null;
    this.volume = 0.4;
  }

  ensure() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setVolume(v) {
    this.volume = Math.max(0, Math.min(1, v));
  }

  playTone(freq, duration = 0.08, type = 'square', gainVal = 0.25, slideTo = null) {
    if (this.volume <= 0) return;
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + duration);
    gain.gain.setValueAtTime(gainVal * this.volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  playNoise(duration = 0.08, gainVal = 0.2, filterFreq = 800) {
    if (this.volume <= 0) return;
    const ctx = this.ensure();
    if (!ctx) return;
    const bufferSize = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;

    const gain = ctx.createGain();
    const now = ctx.currentTime;
    gain.gain.setValueAtTime(gainVal * this.volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
  }

  playBreak() {
    this.playNoise(0.11, 0.35, 900);
    this.playTone(180 + Math.random() * 60, 0.09, 'triangle', 0.25, 80);
  }

  playPlace() {
    this.playTone(220 + Math.random() * 50, 0.07, 'triangle', 0.28, 320);
    this.playNoise(0.04, 0.14, 1200);
  }

  playStep() {
    this.playNoise(0.05, 0.1, 450 + Math.random() * 200);
  }

  playSplash() {
    this.playNoise(0.24, 0.28, 1100);
    this.playTone(280, 0.14, 'sine', 0.12, 120);
  }

  playHurt() {
    this.playTone(160, 0.18, 'sawtooth', 0.35, 65);
  }

  playEat() {
    this.playNoise(0.09, 0.22, 1600);
    this.playTone(340, 0.06, 'sine', 0.15, 220);
  }

  playCraft() {
    this.playTone(440, 0.08, 'triangle', 0.22, 660);
    setTimeout(() => this.playTone(660, 0.1, 'triangle', 0.22, 880), 65);
  }

  playBow() {
    this.playTone(520, 0.12, 'triangle', 0.22, 190);
    this.playNoise(0.06, 0.12, 2200);
  }

  playDoor() {
    this.playTone(190, 0.14, 'sawtooth', 0.16, 260);
  }

  playXp() {
    const base = 780 + Math.random() * 220;
    this.playTone(base, 0.09, 'sine', 0.16, base * 1.25);
  }

  playLevelUp() {
    [523, 659, 784, 1046].forEach((f, idx) => {
      setTimeout(() => this.playTone(f, 0.16, 'triangle', 0.22), idx * 75);
    });
  }

  playExplosion() {
    this.playNoise(0.55, 0.6, 320);
    this.playTone(90, 0.45, 'sawtooth', 0.4, 24);
  }

  playClick() {
    this.playTone(520, 0.04, 'sine', 0.15, 620);
  }
}

export const sound = new SoundEngine();
