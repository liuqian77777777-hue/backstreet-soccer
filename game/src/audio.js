// Backstreet Soccer — every sound is synthesized with WebAudio: no audio
// files, no network. The context is created lazily on the first gesture so
// browsers do not block it, and everything no-ops when it is unavailable.
export class SoundFX {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  ensure() {
    if (this.ctx || typeof window === 'undefined') return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    } catch {
      this.ctx = null;
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  // A short burst of filtered noise, reused for kicks and crowd swells.
  noiseBurst(when, seconds, filterFreq, gainValue) {
    const ctx = this.ctx;
    if (!ctx) return;
    const len = Math.max(1, Math.floor(ctx.sampleRate * seconds));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(gainValue, when);
    gain.gain.exponentialRampToValueAtTime(0.001, when + seconds);
    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start(when);
    src.stop(when + seconds);
  }

  tone(when, seconds, fromFreq, toFreq, type, gainValue) {
    const ctx = this.ctx;
    if (!ctx) return;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(fromFreq, when);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, toFreq), when + seconds);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(gainValue, when);
    gain.gain.exponentialRampToValueAtTime(0.001, when + seconds);
    osc.connect(gain).connect(ctx.destination);
    osc.start(when);
    osc.stop(when + seconds);
  }

  // A boot hitting the ball: low thump plus a little snap.
  kick(power = 0.7) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    this.tone(t, 0.09, 150, 48, 'sine', 0.5 * power + 0.15);
    this.noiseBurst(t, 0.05, 900, 0.22 * power);
  }

  // A referee whistle: one short blast, or three for full time.
  whistle(times = 1) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime;
    for (let i = 0; i < times; i++) {
      const t = t0 + i * 0.35;
      const len = times > 1 && i === times - 1 ? 0.55 : 0.22;
      this.tone(t, len, 2350, 2150, 'square', 0.07);
      this.tone(t, len, 2470, 2280, 'square', 0.05);
    }
  }

  // A goal: the crowd rises, then a short whistle.
  cheer() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    this.noiseBurst(t, 1.4, 1400, 0.5);
    this.noiseBurst(t + 0.12, 1.1, 2400, 0.28);
    this.whistle(1);
  }

  click() {
    if (!this.ctx || this.muted) return;
    this.tone(this.ctx.currentTime, 0.05, 800, 600, 'triangle', 0.12);
  }
}
