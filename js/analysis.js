// Note-finding analysis. Every note-game answer is one entry in st.noteLog:
// { t, pc, s (string, or null when any string counts), f (fret it was found on, or null),
//   ms (time to the right note), miss (wrong notes before it), heard (those wrong midis), fl (prompt spelled flat) }
// Everything here is a pure function of that log, so it runs the same in node tests.

import { TUNING, mod12, pcName } from './theory.js';

export const LOG_MAX = 6000;
const NATURALS = new Set([0, 2, 4, 5, 7, 9, 11]);
const RECENT = 8; // answers per note-and-string cell that count toward its current grade

export const pcLabel = pc => (NATURALS.has(pc) ? pcName(pc) : `${pcName(pc)}/${pcName(pc, true)}`);

export function median(xs) {
  if (!xs.length) return 0;
  const a = [...xs].sort((x, y) => x - y);
  const m = a.length >> 1;
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
}

// Grade for a group of answers: fast, ok or slow. Time and first-try rate both count.
export function grade(med, first) {
  if (med < 2000 && first >= 0.85) return 'fast';
  if (med < 4000 && first >= 0.6) return 'ok';
  return 'slow';
}

function summarize(entries, recent = entries.length) {
  const r = entries.slice(-recent);
  if (!r.length) return null;
  const med = median(r.map(e => e.ms));
  const first = r.filter(e => !e.miss).length / r.length;
  return { n: entries.length, med, first, grade: grade(med, first), last: entries[entries.length - 1].t };
}

// One-time move of the old per-cell averages (st.notes) into the log so old rounds still count.
export function migrate(st) {
  if (st.noteLog) return;
  st.noteLog = [];
  for (const [k, n] of Object.entries(st.notes || {})) {
    const [pc, s] = k.split(':').map(Number);
    const recent = n.recent && n.recent.length ? n.recent : [Math.round(n.ms / n.n)];
    const missed = Math.round((n.wrong / n.n) * recent.length);
    recent.forEach((ms, i) => st.noteLog.push({ t: 0, pc, s, f: mod12(pc - TUNING[s]), ms, miss: i < missed ? 1 : 0, heard: [] }));
  }
}

export function logAnswer(st, e) {
  st.noteLog.push({ t: Date.now(), ...e, ms: Math.round(e.ms) });
  if (st.noteLog.length > LOG_MAX) st.noteLog = st.noteLog.slice(-LOG_MAX);
}

export const cellKey = (pc, s) => `${pc}:${s}`;

export function cells(log) {
  const by = new Map();
  for (const e of log) {
    if (e.s == null) continue;
    const k = cellKey(e.pc, e.s);
    if (!by.has(k)) by.set(k, []);
    by.get(k).push(e);
  }
  const out = new Map();
  for (const [k, es] of by) out.set(k, { ...summarize(es, RECENT), pc: es[0].pc, s: es[0].s });
  return out;
}

function groupBy(log, key, recent) {
  const by = new Map();
  for (const e of log) {
    const k = key(e);
    if (k == null) continue;
    if (!by.has(k)) by.set(k, []);
    by.get(k).push(e);
  }
  const out = new Map();
  for (const [k, es] of by) out.set(k, summarize(es, recent));
  return out;
}

export const byNote = log => groupBy(log, e => e.pc, 20);
export const byString = log => groupBy(log, e => e.s, 40);

export const ZONES = [[0, 4, 'Frets 0 to 4'], [5, 8, 'Frets 5 to 8'], [9, 12, 'Frets 9 to 12'], [13, 15, 'Frets 13 to 15']];
export const byZone = log => groupBy(log, e => (e.f == null ? null : ZONES.findIndex(z => e.f >= z[0] && e.f <= z[1])), 40);

// What the wrong notes were. off: signed semitones from the target, folded into -5..6.
export function mixups(log) {
  const pairs = new Map();
  const kinds = { fret: 0, two: 0, octave: 0, other: 0 };
  let total = 0;
  for (const e of log) {
    for (const h of e.heard || []) {
      total++;
      let off = mod12(h - e.pc);
      if (off > 6) off -= 12;
      const kind = off === 0 ? 'octave' : Math.abs(off) === 1 ? 'fret' : Math.abs(off) === 2 ? 'two' : 'other';
      kinds[kind]++;
      const k = `${e.pc}>${mod12(h)}`;
      const p = pairs.get(k) || { pc: e.pc, heard: mod12(h), off, kind, n: 0 };
      p.n++;
      pairs.set(k, p);
    }
  }
  return { total, kinds, top: [...pairs.values()].sort((a, b) => b.n - a.n) };
}

// Notes whose recent answers beat their early ones. Needs 8 timed answers.
export function improving(log) {
  const out = [];
  for (let pc = 0; pc < 12; pc++) {
    const all = log.filter(e => e.t && e.pc === pc);
    if (all.length < 8) continue;
    const early = median(all.slice(0, Math.min(8, all.length - 5)).map(e => e.ms));
    const now = median(all.slice(-5).map(e => e.ms));
    out.push({ pc, early, now, gain: early - now });
  }
  return out.sort((a, b) => b.gain - a.gain);
}

// How much harder a group is than the rest: sharps and flats vs naturals, flat spelling vs sharp.
export function spelling(log) {
  const nat = log.filter(e => NATURALS.has(e.pc)).map(e => e.ms);
  const acc = log.filter(e => !NATURALS.has(e.pc));
  const sharp = acc.filter(e => e.t && !e.fl).map(e => e.ms);
  const flat = acc.filter(e => e.t && e.fl).map(e => e.ms);
  return {
    naturals: nat.length >= 5 ? median(nat) : null,
    accidentals: acc.length >= 5 ? median(acc.map(e => e.ms)) : null,
    sharp: sharp.length >= 5 ? median(sharp) : null,
    flat: flat.length >= 5 ? median(flat) : null,
  };
}

// How hard a cell or note is, as a number. Unseen counts as fairly hard so it gets asked.
export function difficulty(sum) {
  if (!sum) return 4;
  return (sum.med / 1000) * (1 + 1.5 * (1 - sum.first));
}

// Weighted pick for "weak notes first" rounds. options: [{ pc, s }], stats: Map keyed like the options.
export function pickWeighted(options, weightOf, rand = Math.random) {
  const w = options.map(o => Math.min(30, Math.max(0.5, weightOf(o) ** 2)));
  let r = rand() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < options.length; i++) if ((r -= w[i]) <= 0) return options[i];
  return options[options.length - 1];
}

// Rounds from st.attempts, oldest first, for the trend chart.
export function rounds(attempts) {
  return attempts.filter(a => a.family === 'notes' && a.total).map(a => ({ t: a.t, pm: a.perMin, avg: a.avgMs, first: a.clean / a.total }));
}
