// Pitch detection (McLeod Pitch Method), note segmentation, and chord chroma.
// Pure functions over Float32Arrays, so Node can test them with synthetic signals.

import { freqToMidi, mod12 } from './theory.js';

// McLeod & Wyvill, "A smarter way to find pitch" (2005). Normalised square
// difference function, then the first key maximum above k * the highest one.
export function mpm(buf, sr, o = {}) {
  const minF = o.minFreq ?? 70, maxF = o.maxFreq ?? 1400;
  const k = o.k ?? 0.9, thr = o.threshold ?? 0.7;
  const n = buf.length;
  const maxLag = Math.min(n >> 1, Math.ceil(sr / minF) + 2);
  const minLag = Math.max(2, Math.floor(sr / maxF));
  const nsdf = new Float32Array(maxLag);
  let m = 0;
  for (let j = 0; j < n; j++) m += 2 * buf[j] * buf[j];
  for (let tau = 0; tau < maxLag; tau++) {
    if (tau > 0) m -= buf[tau - 1] * buf[tau - 1] + buf[n - tau] * buf[n - tau];
    let acf = 0;
    for (let j = 0, L = n - tau; j < L; j++) acf += buf[j] * buf[j + tau];
    nsdf[tau] = m > 1e-12 ? (2 * acf) / m : 0;
  }
  const peaks = [];
  let tau = 1;
  while (tau < maxLag && nsdf[tau] > 0) tau++;
  while (tau < maxLag && nsdf[tau] <= 0) tau++;
  while (tau < maxLag) {
    let best = tau;
    while (tau < maxLag && nsdf[tau] > 0) { if (nsdf[tau] > nsdf[best]) best = tau; tau++; }
    if (best < maxLag - 1) peaks.push(best);
    while (tau < maxLag && nsdf[tau] <= 0) tau++;
  }
  if (!peaks.length) return null;
  let top = 0;
  for (const p of peaks) if (nsdf[p] > top) top = nsdf[p];
  let pick = -1;
  for (const p of peaks) if (p >= minLag && nsdf[p] >= k * top) { pick = p; break; }
  if (pick < 1) return null;
  const y0 = nsdf[pick - 1], y1 = nsdf[pick], y2 = nsdf[pick + 1];
  const d = y0 - 2 * y1 + y2;
  const shift = d !== 0 ? (0.5 * (y0 - y2)) / d : 0;
  const clarity = y1 - 0.25 * (y0 - y2) * shift;
  if (clarity < thr) return null;
  return { freq: sr / (pick + shift), clarity: Math.min(1, clarity) };
}

export function rms(buf) {
  let s = 0;
  for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i];
  return Math.sqrt(s / buf.length);
}

// Turns a stream of frames into note events. A note fires when one pitch holds for
// `stable` frames. The same pitch fires again only after a new pick attack (the level
// jumps) or a near-silence, so a ringing note is not counted twice.
export class NoteTracker {
  constructor(o = {}) {
    this.stable = o.stable ?? 4;
    this.gate = o.gate ?? 0.008;
    this.lag = o.lag ?? 0;
    this.reset();
  }
  reset() {
    this.cand = null; this.count = 0; this.candT = 0;
    this.last = null; this.rearm = true; this.onset = false; this.hist = [];
  }
  push({ freq, rms: level, t }) {
    const h = this.hist;
    const low = h.length ? Math.min(...h) : level;
    h.push(level);
    if (h.length > 8) h.shift();
    if (h.length > 3 && level > this.gate && level > low * 2) this.onset = true;
    if (!freq || level < this.gate) {
      if (level < this.gate * 0.6) this.rearm = true;
      this.cand = null; this.count = 0;
      return null;
    }
    const mf = freqToMidi(freq);
    let midi = Math.round(mf);
    // hysteresis: vibrato or a bend around the last note stays that note
    if (this.last != null && Math.abs(mf - this.last) < 0.7) midi = this.last;
    if (midi === this.cand) this.count++;
    else { this.cand = midi; this.count = 1; this.candT = t; }
    if (this.count === this.stable && (midi !== this.last || this.onset || this.rearm)) {
      this.last = midi; this.onset = false; this.rearm = false;
      return { midi, cents: Math.round((mf - midi) * 100), freq, t: this.candT - this.lag };
    }
    return null;
  }
}

// Radix-2 FFT magnitudes with a Hann window.
const fftCache = new Map();
function fftTables(n) {
  let t = fftCache.get(n);
  if (t) return t;
  const rev = new Uint32Array(n);
  const bits = Math.log2(n);
  for (let i = 0; i < n; i++) {
    let r = 0;
    for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b);
    rev[i] = r;
  }
  const cos = new Float32Array(n / 2), sin = new Float32Array(n / 2), win = new Float32Array(n);
  for (let i = 0; i < n / 2; i++) { cos[i] = Math.cos((2 * Math.PI * i) / n); sin[i] = -Math.sin((2 * Math.PI * i) / n); }
  for (let i = 0; i < n; i++) win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1));
  t = { rev, cos, sin, win };
  fftCache.set(n, t);
  return t;
}

export function magnitudes(buf) {
  const n = buf.length;
  const { rev, cos, sin, win } = fftTables(n);
  const re = new Float32Array(n), im = new Float32Array(n);
  for (let i = 0; i < n; i++) re[rev[i]] = buf[i] * win[i];
  for (let size = 2; size <= n; size <<= 1) {
    const half = size >> 1, step = n / size;
    for (let i = 0; i < n; i += size) {
      for (let j = 0; j < half; j++) {
        const k = j * step, a = i + j, b = a + half;
        const tr = re[b] * cos[k] - im[b] * sin[k];
        const ti = re[b] * sin[k] + im[b] * cos[k];
        re[b] = re[a] - tr; im[b] = im[a] - ti;
        re[a] += tr; im[a] += ti;
      }
    }
  }
  const mag = new Float32Array(n / 2);
  for (let i = 0; i < n / 2; i++) mag[i] = Math.hypot(re[i], im[i]);
  return mag;
}

// 12-bin pitch-class profile from spectral peaks between fmin and fmax.
export function chroma(buf, sr, fmin = 75, fmax = 1400) {
  const n = buf.length;
  const mag = magnitudes(buf);
  const hz = sr / n;
  const lo = Math.max(2, Math.ceil(fmin / hz)), hi = Math.min(mag.length - 2, Math.floor(fmax / hz));
  let top = 0;
  for (let k = lo; k <= hi; k++) if (mag[k] > top) top = mag[k];
  if (top < 1e-4) return null;
  const ch = new Float32Array(12);
  for (let k = lo; k <= hi; k++) {
    const v = mag[k];
    if (v < top * 0.05 || v <= mag[k - 1] || v < mag[k + 1]) continue;
    const a = Math.log(mag[k - 1] + 1e-9), b = Math.log(v + 1e-9), c = Math.log(mag[k + 1] + 1e-9);
    const den = a - 2 * b + c;
    const kk = k + (den !== 0 ? (0.5 * (a - c)) / den : 0);
    const mf = freqToMidi(kk * hz);
    if (Math.abs(mf - Math.round(mf)) > 0.35) continue;
    ch[mod12(Math.round(mf))] += v;
  }
  let mx = 0;
  for (const v of ch) if (v > mx) mx = v;
  if (!mx) return null;
  for (let i = 0; i < 12; i++) ch[i] /= mx;
  return ch;
}

// True when every chord tone is present and most of the energy is on chord tones.
export function chordMatch(ch, pcs) {
  if (!ch) return false;
  const set = new Set(pcs.map(mod12));
  let inside = 0, total = 0;
  for (let i = 0; i < 12; i++) { total += ch[i]; if (set.has(i)) inside += ch[i]; }
  return [...set].every(p => ch[p] >= 0.12) && inside / total >= 0.6;
}

// Chord steps: 'hit' after `frames` matching frames in a row, 'miss' when a strum
// lands and nothing matches within 0.6 s.
export class ChordTracker {
  constructor(o = {}) { this.need = o.frames ?? 6; this.gate = o.gate ?? 0.008; this.reset(); }
  reset() { this.run = 0; this.hist = []; this.onsetT = null; this.missed = false; }
  push({ ok, rms: level, t }) {
    const h = this.hist;
    const low = h.length ? Math.min(...h) : level;
    h.push(level);
    if (h.length > 8) h.shift();
    if (h.length > 3 && level > this.gate && level > low * 2) { this.onsetT = t; this.missed = false; }
    if (ok && level > this.gate) {
      if (++this.run >= this.need) { this.run = 0; this.onsetT = null; return 'hit'; }
    } else this.run = 0;
    if (this.onsetT != null && !this.missed && t - this.onsetT > 0.6) { this.missed = true; this.onsetT = null; return 'miss'; }
    return null;
  }
}
