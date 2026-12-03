// FULCRUM — procedural WebAudio sound effects. No audio files, no network.
// Every call is a no-op until `unlock()` runs from a real user gesture, so
// headless screenshot runs and the title screen stay silent and error-free.

export class Sfx {
  constructor() {
    this.ctx = null;
    this.alarmNodes = null;
  }

  /** Create the AudioContext from a user gesture. Safe to call repeatedly. */
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    try {
      const AC = window.AudioContext ?? window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
    } catch {
      this.ctx = null;
    }
  }

  /** Short oscillator blip with a frequency ramp and exponential decay. */
  blip(type, fromHz, toHz, seconds, gainPeak, when = 0) {
    if (!this.ctx) return;
    try {
      const t0 = this.ctx.currentTime + when;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(fromHz, t0);
      osc.frequency.exponentialRampToValueAtTime(Math.max(1, toHz), t0 + seconds);
      gain.gain.setValueAtTime(gainPeak, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + seconds);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(t0);
      osc.stop(t0 + seconds + 0.02);
    } catch {
      // Audio must never break the game.
    }
  }

  /** 1. Letter select / keypress: bright triangle tick. */
  select() {
    this.blip('triangle', 440, 520, 0.04, 0.15);
  }

  /** 2. Block dissolve: filtered sawtooth burst falling 180 -> 60 Hz. */
  dissolve() {
    if (!this.ctx) return;
    try {
      const t0 = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(180, t0);
      osc.frequency.exponentialRampToValueAtTime(60, t0 + 0.18);
      filter.type = 'bandpass';
      filter.frequency.value = 400;
      gain.gain.setValueAtTime(0.3, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.18);
      osc.connect(filter).connect(gain).connect(this.ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.2);
    } catch {
      // Audio must never break the game.
    }
  }

  /** 3. Keystone shatter: FM-ish bright burst (sine 587 Hz + square 880 Hz). */
  keystone() {
    this.blip('sine', 587, 587, 0.4, 0.4);
    this.blip('square', 880, 880, 0.25, 0.12);
  }

  /** 4. Invalid word: dual detuned low sawtooth buzz. */
  invalid() {
    this.blip('sawtooth', 130, 130, 0.22, 0.25);
    this.blip('sawtooth', 136, 136, 0.22, 0.25);
  }

  /** 5. Tip hazard alarm: square wave pulsing at 4 Hz while the warning lasts. */
  alarmStart() {
    if (!this.ctx || this.alarmNodes) return;
    try {
      const osc = this.ctx.createOscillator();
      const lfo = this.ctx.createOscillator();
      const lfoGain = this.ctx.createGain();
      const gain = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.value = 825;
      lfo.type = 'sine';
      lfo.frequency.value = 4;
      lfoGain.gain.value = 75;
      gain.gain.value = 0.18;
      lfo.connect(lfoGain).connect(osc.frequency);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start();
      lfo.start();
      this.alarmNodes = { osc, lfo, gain };
    } catch {
      this.alarmNodes = null;
    }
  }

  alarmStop() {
    if (!this.alarmNodes) return;
    try {
      this.alarmNodes.gain.gain.setValueAtTime(0.0001, this.ctx.currentTime);
      this.alarmNodes.osc.stop(this.ctx.currentTime + 0.05);
      this.alarmNodes.lfo.stop(this.ctx.currentTime + 0.05);
    } catch {
      // Already stopped.
    }
    this.alarmNodes = null;
  }

  /** 6. Water submersion glug: sine pitch drop + lowpass noise burst. */
  glug() {
    this.blip('sine', 400, 120, 0.25, 0.2);
  }

  /** 7. Victory fanfare: C5-E5-G5-C6 arpeggio + sustained C6 shimmer. */
  fanfare() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((hz, i) => this.blip('sine', hz, hz, 0.35, 0.3, i * 0.08));
    this.blip('sine', 1046.5, 1046.5, 1.2, 0.12, 0.32);
  }

  /** 8. Collapse crash: resonant lowpass noise sweep + 45 Hz sub-bass kick. */
  crash() {
    if (!this.ctx) return;
    try {
      const t0 = this.ctx.currentTime;
      const len = Math.floor(this.ctx.sampleRate * 0.9);
      const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
      const noise = this.ctx.createBufferSource();
      noise.buffer = buffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(400, t0);
      filter.frequency.exponentialRampToValueAtTime(30, t0 + 0.9);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.6, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.9);
      noise.connect(filter).connect(gain).connect(this.ctx.destination);
      noise.start(t0);
      noise.stop(t0 + 0.9);
    } catch {
      // Audio must never break the game.
    }
    this.blip('sine', 45, 45, 0.5, 0.5);
  }
}
