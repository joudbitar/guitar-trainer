// Mic input and metronome. One shared AudioContext so note times and beat times
// are on the same clock.

import { mpm, rms, chroma } from './pitch.js';

let ctx = null;
export function getCtx() {
  if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
  return ctx;
}

export class AudioIn {
  constructor() { this.running = false; this.gate = 0.008; }

  async start(deviceId) {
    const c = getCtx();
    await c.resume();
    const audio = { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 };
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: deviceId ? { ...audio, deviceId: { exact: deviceId } } : audio });
    } catch (e) {
      if (!deviceId || e.name === 'NotAllowedError') throw e;
      this.stream = await navigator.mediaDevices.getUserMedia({ audio });
    }
    this.src = c.createMediaStreamSource(this.stream);
    this.hp = c.createBiquadFilter();
    this.hp.type = 'highpass';
    this.hp.frequency.value = 60;
    this.an = c.createAnalyser();
    this.an.fftSize = 2048;
    this.big = c.createAnalyser();
    this.big.fftSize = 8192;
    this.src.connect(this.hp);
    this.hp.connect(this.an);
    this.hp.connect(this.big);
    this.buf = new Float32Array(this.an.fftSize);
    this.bigBuf = new Float32Array(this.big.fftSize);
    this.sr = c.sampleRate;
    // half the analysis window: a note's attack is centred in the buffer when it is first stable
    this.lag = this.an.fftSize / this.sr / 2;
    this.running = true;
    this.deviceLabel = this.stream.getAudioTracks()[0]?.label || '';
  }

  read() {
    const c = getCtx();
    this.an.getFloatTimeDomainData(this.buf);
    const level = rms(this.buf);
    const p = level >= this.gate ? mpm(this.buf, this.sr) : null;
    return { freq: p ? p.freq : null, clarity: p ? p.clarity : 0, rms: level, t: c.currentTime };
  }

  chroma() {
    this.big.getFloatTimeDomainData(this.bigBuf);
    return chroma(this.bigBuf, this.sr);
  }

  stop() {
    this.stream?.getTracks().forEach(t => t.stop());
    try { this.src?.disconnect(); this.hp?.disconnect(); } catch { /* already gone */ }
    this.running = false;
  }

  static async inputs() {
    const all = await navigator.mediaDevices.enumerateDevices();
    return all.filter(d => d.kind === 'audioinput');
  }
}

// Clicks are filtered noise bursts centred above the guitar range, so the pitch
// detector does not hear them as notes.
export class Metronome {
  constructor() { this.on = false; this.beats = 4; this.bpm = 80; }

  noise() {
    if (this._noise) return this._noise;
    const c = getCtx();
    const b = c.createBuffer(1, Math.floor(c.sampleRate * 0.03), c.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return (this._noise = b);
  }

  click(t, accent) {
    const c = getCtx();
    const src = c.createBufferSource();
    src.buffer = this.noise();
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = accent ? 3400 : 2500;
    bp.Q.value = 1.4;
    const g = c.createGain();
    g.gain.setValueAtTime(accent ? 1.2 : 0.7, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.03);
    src.connect(bp); bp.connect(g); g.connect(c.destination);
    src.start(t);
    src.stop(t + 0.04);
  }

  start(bpm, onBeat) {
    this.stop();
    const c = getCtx();
    c.resume();
    this.bpm = bpm;
    this.onBeat = onBeat;
    this.t0 = c.currentTime + 0.15;
    this.n = 0;
    this.on = true;
    this.timer = setInterval(() => this.schedule(), 25);
    this.schedule();
    return this.t0;
  }

  schedule() {
    const c = getCtx();
    const spb = 60 / this.bpm;
    while (this.t0 + this.n * spb < c.currentTime + 0.12) {
      this.click(this.t0 + this.n * spb, this.n % this.beats === 0);
      this.n++;
    }
  }

  get spb() { return 60 / this.bpm; }

  stop() {
    clearInterval(this.timer);
    this.on = false;
  }
}
