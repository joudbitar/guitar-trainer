// Progress in localStorage: every finished drill, every note-game answer (st.noteLog,
// read by analysis.js), and settings. st.notes is the old per-cell average, kept for migration.
// suggestions() reads the attempts to pick what to practise next.

import { migrate } from './analysis.js';

const KEY = 'guitar-trainer-v1';

export const DEFAULT_SETTINGS = {
  gate: 0.008, labels: 'deg', octaveFree: false, hide: false,
  metro: false, bpm: 70, sub: '2', countIn: true, deviceId: '',
};

export function load() {
  let st = null;
  try { st = JSON.parse(localStorage.getItem(KEY)); } catch { /* corrupt, start fresh */ }
  if (!st || st.v !== 1) st = { v: 1, attempts: [], notes: {}, settings: {} };
  st.settings = { ...DEFAULT_SETTINGS, ...st.settings };
  st.builder = st.builder || {};
  migrate(st);
  return st;
}

export function save(st) {
  if (st.attempts.length > 3000) st.attempts = st.attempts.slice(-3000);
  localStorage.setItem(KEY, JSON.stringify(st));
}

export function addAttempt(st, a) {
  st.attempts.push({ t: Date.now(), ...a });
  save(st);
}

export function variantStats(st) {
  const m = new Map();
  for (const a of st.attempts) {
    if (a.family === 'notes' || !a.total) continue;
    let v = m.get(a.variant);
    if (!v) { v = { variant: a.variant, label: a.vlabel, family: a.family, n: 0, recent: [], last: 0 }; m.set(a.variant, v); }
    v.n++;
    v.recent.push(a.clean / a.total);
    if (v.recent.length > 3) v.recent.shift();
    v.last = a.t;
    v.config = a.config;
  }
  for (const v of m.values()) v.acc = v.recent.reduce((x, y) => x + y, 0) / v.recent.length;
  return [...m.values()];
}

export function ago(t, now = Date.now()) {
  const d = Math.floor((now - t) / 86400000);
  if (d <= 0) return 'today';
  if (d === 1) return 'yesterday';
  return `${d} days ago`;
}

// Up to three picks: the weakest drills first, then the note game if it is stale,
// then families in curriculum order that have gone longest without practice.
export function suggestions(st, families, now = Date.now()) {
  const out = [];
  const weak = variantStats(st).filter(v => v.acc < 0.85).sort((a, b) => a.acc - b.acc);
  for (const w of weak.slice(0, 2)) {
    out.push({
      title: w.label,
      why: `${Math.round(w.acc * 100)}% clean over your last ${w.recent.length === 1 ? 'try' : `${w.recent.length} tries`}`,
      config: { ...w.config, key: 'any' }, weak: true,
    });
  }
  const lastBy = {};
  for (const a of st.attempts) lastBy[a.family] = Math.max(lastBy[a.family] || 0, a.t);
  if (out.length < 3 && (!lastBy.notes || now - lastBy.notes > 2 * 86400000)) {
    out.push({ title: 'Note game', why: lastBy.notes ? `Last played ${ago(lastBy.notes, now)}` : 'A one-minute round shows which notes you still hunt for', game: true });
  }
  const stale = families.map(f => ({ f, last: lastBy[f.id] || 0 })).sort((a, b) => a.last - b.last);
  for (const s of stale) {
    if (out.length >= 3) break;
    if (out.some(o => o.config && o.config.family === s.f.id)) continue;
    out.push({ title: s.f.name, why: s.last ? `Last practised ${ago(s.last, now)}` : 'Not tried yet', config: { family: s.f.id } });
  }
  return out.slice(0, 3);
}
