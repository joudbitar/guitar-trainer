// Drill generators and the runner that checks played notes against them.
// Every generator takes a config (from the UI or a saved weak spot) and returns a drill:
// { family, variant, vlabel, config, title, hint, rootPc, flats, steps, win, octaveFree }.
// A step is { kind: 'note', m, s, f, name, deg } for an exact pitch,
// { kind: 'note', pcs: [pc], positions, ... } when any octave counts, or
// { kind: 'chord', pcs, notes, label } when the shape is strummed.

import * as T from './theory.js';

const pick = (arr, rng) => arr[Math.floor(rng() * arr.length)];
const isAny = v => v == null || v === 'any' || v === '';
const resolve = (v, choices, rng) => (isAny(v) ? pick(choices, rng) : v);
const keyOf = (cfg, rng) => (isAny(cfg.key) ? Math.floor(rng() * 12) : Number(cfg.key));
const cap = s => s[0].toUpperCase() + s.slice(1);
const bool = v => v === true || v === '1' || v === 'true';

export const SET_NAMES = ['E A D', 'A D G', 'D G B', 'G B e'];
export const INV_NAMES = ['root position', '1st inversion', '2nd inversion'];
export const BASS_NAMES = ['root', '3rd', '5th', '7th'];
export const PATTERNS = { '3rds': 'in 3rds', '4ths': 'in 4ths', g3: 'in groups of 3', g4: 'in groups of 4' };

export const PROGS = {
  'ii-V-I': { name: 'ii V I', chords: [[2, 'm7'], [7, 'dom7'], [0, 'maj7']] },
  'I-vi-ii-V': { name: 'I vi ii V', chords: [[0, 'maj7'], [9, 'm7'], [2, 'm7'], [7, 'dom7']] },
  'IV-iii-ii-I': { name: 'IV iii ii I', chords: [[5, 'maj7'], [4, 'm7'], [2, 'm7'], [0, 'maj7']] },
  'two-of-us': { name: 'IVmaj7 III7 vi7 v7 I7', chords: [[5, 'maj7'], [4, 'dom7'], [9, 'm7'], [7, 'm7'], [0, 'dom7']] },
  'minor-ii-V-i': { name: 'Minor ii V i', chords: [[2, 'm7b5'], [7, 'dom7'], [0, 'm7']], minor: true },
};
const TARGETS = { 1: 'root', 3: '3rd', 5: '5th', 7: '7th', 37: '3rd, then the 7th,' };

function noteSteps(notes, flats, degs, rootPc, extra = {}) {
  return notes.map(n => ({
    kind: 'note', m: n.m, s: n.s, f: n.f,
    name: T.pcName(n.m, flats), deg: degs.get(T.mod12(n.m - rootPc)) ?? '', ...extra,
  }));
}

function chordStep(notes, flats, degs, rootPc, label, extra = {}) {
  return {
    kind: 'chord', pcs: [...new Set(notes.map(n => T.mod12(n.m)))], label,
    notes: notes.map(n => ({ ...n, name: T.pcName(n.m, flats), deg: degs.get(T.mod12(n.m - rootPc)) ?? '' })),
    ...extra,
  };
}

const minFret = v => Math.min(...v.map(n => n.f));

export function triads(cfg, rng = Math.random) {
  const q = resolve(cfg.quality, ['maj', 'min', 'maj', 'min', 'dim', 'aug'], rng);
  const ch = T.CHORDS[q];
  const root = keyOf(cfg, rng);
  const set = Number(resolve(cfg.set, ['0', '1', '2', '3'], rng));
  const strings = [set, set + 1, set + 2];
  const flats = T.prefersFlats(root, !!ch.minorish);
  const rn = T.rootName(root, !!ch.minorish);
  const degs = T.degreeMap(ch.iv, ch.deg);
  const strum = bool(cfg.strum);
  const order = inv => [0, 1, 2].map(i => T.mod12(root + ch.iv[(i + inv) % 3]));
  const mode = cfg.mode === 'neck' ? 'neck' : 'one';
  const how = strum ? 'Strum the three strings.' : 'Low to high, one note at a time.';
  if (mode === 'neck') {
    const all = [0, 1, 2]
      .flatMap(inv => T.stackedVoicings(order(inv), strings, 4).map(v => ({ v, inv })))
      .sort((a, b) => minFret(a.v) - minFret(b.v));
    const steps = all.flatMap((x, g) => strum
      ? [chordStep(x.v, flats, degs, root, `${rn}${q === 'maj' ? '' : ch.sym} ${['R', '1st', '2nd'][x.inv]}`, { group: g })]
      : noteSteps(x.v, flats, degs, root, { group: g }));
    return {
      family: 'triads', variant: `triads/${q}/neck/${set}`,
      vlabel: `${cap(ch.name)} triads up the neck, ${SET_NAMES[set]}`,
      config: { family: 'triads', quality: q, inversion: 'any', set: String(set), mode: 'neck', strum: strum ? '1' : '0' },
      title: `${rn} ${ch.name} triads up the neck`,
      hint: `Strings ${SET_NAMES[set]}. Every inversion from the lowest shape up. ${how}`,
      rootPc: root, flats, steps,
    };
  }
  const inv = Number(resolve(cfg.inversion, ['0', '1', '2'], rng));
  const v = pick(T.stackedVoicings(order(inv), strings, 4), rng);
  return {
    family: 'triads', variant: `triads/${q}/${inv}/${set}`,
    vlabel: `${cap(ch.name)} triads, ${INV_NAMES[inv]}, ${SET_NAMES[set]}`,
    config: { family: 'triads', quality: q, inversion: String(inv), set: String(set), mode: 'one', strum: strum ? '1' : '0' },
    title: `${rn} ${ch.name} triad, ${INV_NAMES[inv]}`,
    hint: `Strings ${SET_NAMES[set]}. ${how}`,
    rootPc: root, flats,
    steps: strum ? [chordStep(v, flats, degs, root, T.chordSymbol(root, q))] : noteSteps(v, flats, degs, root),
  };
}

export function drop2(cfg, rng = Math.random) {
  const q = resolve(cfg.quality, ['maj7', 'm7', 'dom7', 'm7b5'], rng);
  const ch = T.CHORDS[q];
  const root = keyOf(cfg, rng);
  const bass = Number(resolve(cfg.bass, ['0', '1', '2', '3'], rng));
  const top = resolve(cfg.set, ['top', 'top', 'mid'], rng) === 'top';
  const strings = top ? [2, 3, 4, 5] : [1, 2, 3, 4];
  const flats = T.prefersFlats(root, !!ch.minorish);
  const degs = T.degreeMap(ch.iv, ch.deg);
  const k = (bass + 2) % 4;
  const rot = [0, 1, 2, 3].map(i => T.mod12(root + ch.iv[(k + i) % 4]));
  const v = pick(T.stackedVoicings([rot[2], rot[0], rot[1], rot[3]], strings, 5), rng);
  const sym = T.chordSymbol(root, q);
  const strum = bool(cfg.strum);
  const setName = top ? 'D G B e' : 'A D G B';
  return {
    family: 'drop2', variant: `drop2/${q}/${bass}/${top ? 'top' : 'mid'}`,
    vlabel: `Drop 2 ${ch.name}, ${BASS_NAMES[bass]} in the bass, ${setName}`,
    config: { family: 'drop2', quality: q, bass: String(bass), set: top ? 'top' : 'mid', strum: strum ? '1' : '0' },
    title: `${sym}, drop 2, ${BASS_NAMES[bass]} in the bass`,
    hint: `Strings ${setName}. ${strum ? 'Strum the four strings.' : 'Low to high, one note at a time.'}`,
    rootPc: root, flats,
    steps: strum ? [chordStep(v, flats, degs, root, sym)] : noteSteps(v, flats, degs, root),
  };
}

export function caged(cfg, rng = Math.random) {
  const q = resolve(cfg.quality, ['maj', 'maj', 'min'], rng);
  const ch = T.CHORDS[q];
  const shape = resolve(cfg.shape, ['C', 'A', 'G', 'E', 'D'], rng);
  const root = keyOf(cfg, rng);
  const flats = T.prefersFlats(root, !!ch.minorish);
  const rn = T.rootName(root, !!ch.minorish);
  const degs = T.degreeMap(ch.iv, ch.deg);
  const notes = T.cagedShape(root, q, shape);
  const strum = bool(cfg.strum);
  return {
    family: 'caged', variant: `caged/${q}/${shape}`,
    vlabel: `CAGED ${shape} shape, ${ch.name}`,
    config: { family: 'caged', quality: q, shape, strum: strum ? '1' : '0' },
    title: `${rn} ${ch.name}, ${shape} shape`,
    hint: strum ? 'Strum the strings shown.' : 'Low string to high, one note at a time.',
    rootPc: root, flats,
    steps: strum ? [chordStep(notes, flats, degs, root, T.chordSymbol(root, q))] : noteSteps(notes, flats, degs, root),
  };
}

function windowFor(pcs, cfg, rng, minNotes) {
  if (!isAny(cfg.pos)) return Number(cfg.pos);
  const ok = [];
  for (let w = 0; w <= 10; w++) if (T.positionNotes(pcs, w).length >= minNotes) ok.push(w);
  return pick(ok, rng);
}

const withReturn = (list, dir) => (dir === 'updown' ? [...list, ...list.slice(0, -1).reverse()] : list);

export function scale(cfg, rng = Math.random) {
  const id = resolve(cfg.scale, Object.keys(T.SCALES), rng);
  const sc = T.SCALES[id];
  const root = keyOf(cfg, rng);
  const flats = T.prefersFlats(root, !!sc.minorish);
  const rn = T.rootName(root, !!sc.minorish);
  const degs = T.degreeMap(sc.iv, sc.deg);
  const pcs = new Set(sc.iv.map(x => T.mod12(root + x)));
  let fing = resolve(cfg.fingering, ['position', 'position', '3nps'], rng);
  if (sc.iv.length !== 7) fing = 'position';
  const dir = cfg.dir === 'up' ? 'up' : 'updown';
  const back = dir === 'updown' ? ', then back down' : '';
  let notes, title, hint, win = null;
  if (fing === '3nps') {
    const degsToTry = [0, 1, 2, 3, 4, 5, 6].sort(() => rng() - 0.5);
    for (const d of degsToTry) { notes = T.threeNps(root, sc.iv, d); if (notes) break; }
    title = `${rn} ${sc.name.toLowerCase()}, 3 notes per string`;
    hint = `Starts on the low E, fret ${notes[0].f}. Three notes on every string${back}.`;
  } else {
    const w = windowFor(pcs, cfg, rng, sc.iv.length === 7 ? 15 : 11);
    notes = T.positionNotes(pcs, w);
    win = [w, w + 4];
    title = `${rn} ${sc.name.toLowerCase()}, frets ${w} to ${w + 4}`;
    hint = `Lowest note in the box to the highest${back}.`;
  }
  return {
    family: 'scale', variant: `scale/${id}/${fing}`,
    vlabel: `${sc.name}, ${fing === '3nps' ? '3 notes per string' : 'positions'}`,
    config: { family: 'scale', scale: id, fingering: fing, dir },
    title, hint, rootPc: root, flats, win,
    steps: noteSteps(withReturn(notes, dir), flats, degs, root),
  };
}

export function applyPattern(list, p) {
  const out = [];
  const n = list.length;
  if (p === '3rds') for (let i = 0; i + 2 < n; i++) out.push(list[i], list[i + 2]);
  else if (p === '4ths') for (let i = 0; i + 3 < n; i++) out.push(list[i], list[i + 3]);
  else if (p === 'g3') for (let i = 0; i + 2 < n; i++) out.push(list[i], list[i + 1], list[i + 2]);
  else for (let i = 0; i + 3 < n; i++) out.push(list[i], list[i + 1], list[i + 2], list[i + 3]);
  return out;
}

export function sequence(cfg, rng = Math.random) {
  const id = resolve(cfg.scale, ['major', 'dorian', 'mixolydian', 'aeolian', 'melodicMinor', 'minorPent', 'majorPent'], rng);
  const sc = T.SCALES[id];
  const pat = resolve(cfg.pattern, Object.keys(PATTERNS), rng);
  const root = keyOf(cfg, rng);
  const flats = T.prefersFlats(root, !!sc.minorish);
  const rn = T.rootName(root, !!sc.minorish);
  const degs = T.degreeMap(sc.iv, sc.deg);
  const pcs = new Set(sc.iv.map(x => T.mod12(root + x)));
  const w = windowFor(pcs, cfg, rng, sc.iv.length === 7 ? 15 : 11);
  const notes = T.positionNotes(pcs, w);
  const dir = cfg.dir === 'updown' ? 'updown' : 'up';
  let seq = applyPattern(notes, pat);
  if (dir === 'updown') seq = seq.concat(applyPattern([...notes].reverse(), pat));
  const steps = noteSteps(seq, flats, degs, root);
  const size = { '3rds': 2, '4ths': 2, g3: 3, g4: 4 }[pat];
  const preview = [0, 1, 2].map(g => steps.slice(g * size, g * size + size).map(s => s.deg).join(' ')).join(', ');
  return {
    family: 'sequence', variant: `sequence/${id}/${pat}`,
    vlabel: `${sc.name} ${PATTERNS[pat]}`,
    config: { family: 'sequence', scale: id, pattern: pat, dir },
    title: `${rn} ${sc.name.toLowerCase()} ${PATTERNS[pat]}, frets ${w} to ${w + 4}`,
    hint: `Goes ${preview} and on up${dir === 'updown' ? ', then the same pattern coming down' : ''}.`,
    rootPc: root, flats, win: [w, w + 4], steps,
  };
}

export function arpeggio(cfg, rng = Math.random) {
  const q = resolve(cfg.quality, ['maj7', 'm7', 'dom7', 'm7b5', 'maj9', 'm9', 'dom9'], rng);
  const ch = T.CHORDS[q];
  const root = keyOf(cfg, rng);
  const flats = T.prefersFlats(root, !!ch.minorish);
  const degs = T.degreeMap(ch.iv, ch.deg);
  const pcs = new Set(ch.iv.map(x => T.mod12(root + x)));
  const w = windowFor(pcs, cfg, rng, ch.iv.length >= 4 ? 8 : 6);
  const notes = T.positionNotes(pcs, w);
  const dir = cfg.dir === 'up' ? 'up' : 'updown';
  const sym = q === 'maj' ? `${T.rootName(root)} major` : T.chordSymbol(root, q);
  return {
    family: 'arpeggio', variant: `arpeggio/${q}`,
    vlabel: `${cap(ch.name)} arpeggios`,
    config: { family: 'arpeggio', quality: q, dir },
    title: `${sym} arpeggio, frets ${w} to ${w + 4}`,
    hint: `Every chord tone in the box, lowest to highest${dir === 'updown' ? ', then back down' : ''}.`,
    rootPc: root, flats, win: [w, w + 4],
    steps: noteSteps(withReturn(notes, dir), flats, degs, root),
  };
}

export function chordTones(cfg, rng = Math.random) {
  const pid = resolve(cfg.prog, Object.keys(PROGS), rng);
  const prog = PROGS[pid];
  const target = String(resolve(cfg.target, ['1', '3', '3', '7', '37'], rng));
  const key = keyOf(cfg, rng);
  const flats = T.prefersFlats(key, !!prog.minor);
  const w = 2 + Math.floor(rng() * 8);
  const idx = target === '37' ? [1, 3] : [{ 1: 0, 3: 1, 5: 2, 7: 3 }[target]];
  const steps = [];
  for (const [deg, q] of prog.chords) {
    const ch = T.CHORDS[q];
    const cr = T.mod12(key + deg);
    const sym = T.pcName(cr, flats) + (q === 'maj' ? '' : ch.sym);
    for (const i of idx) {
      const pc = T.mod12(cr + ch.iv[i]);
      const positions = [];
      for (let s = 0; s < 6; s++) for (let f = w; f <= w + 4; f++) if (T.mod12(T.TUNING[s] + f) === pc) positions.push({ s, f });
      steps.push({ kind: 'note', pcs: [pc], name: T.pcName(pc, flats), deg: ch.deg[i], chord: sym, positions });
    }
  }
  const keyName = T.rootName(key, !!prog.minor) + (prog.minor ? ' minor' : '');
  return {
    family: 'tones', variant: `tones/${pid}/${target}`,
    vlabel: `Chord tones: ${prog.name}, ${TARGETS[target].replace(/,$/, '')}`,
    config: { family: 'tones', prog: pid, target },
    title: `${prog.name} in ${keyName}`,
    hint: `Play the ${TARGETS[target]} of each chord between frets ${w} and ${w + 4}. Any octave counts.`,
    rootPc: key, flats, win: [w, w + 4], octaveFree: true, steps,
  };
}

export const GENERATORS = { triads, drop2, caged, scale, sequence, arpeggio, tones: chordTones };

export function makeDrill(cfg, rng = Math.random) {
  const gen = GENERATORS[cfg.family];
  if (!gen) throw new Error(`unknown drill family ${cfg.family}`);
  const d = gen(cfg, rng);
  d.keyName = T.pcName(d.rootPc, d.flats);
  return d;
}

// Checks events against a drill, step by step. A wrong note counts a miss on the
// current step and the step waits for the right note.
export class Runner {
  constructor(drill, o = {}) {
    this.d = drill;
    this.octaveFree = !!(o.octaveFree || drill.octaveFree);
    this.i = 0;
    this.res = drill.steps.map(() => ({ ok: false, misses: 0, t: null, skipped: false }));
    this.started = null; this.ended = null; this.done = false;
  }
  get step() { return this.d.steps[this.i]; }
  matches(st, midi) {
    if (st.pcs && st.kind === 'note') return st.pcs.includes(T.mod12(midi));
    if (this.octaveFree) return T.mod12(midi) === T.mod12(st.m);
    return midi === st.m;
  }
  advance(t) {
    this.i++;
    if (this.i >= this.d.steps.length) { this.done = true; this.ended = t; }
  }
  note(ev) {
    if (this.done || this.step.kind !== 'note') return null;
    if (this.started == null) this.started = ev.t;
    if (this.matches(this.step, ev.midi)) {
      this.res[this.i].ok = true; this.res[this.i].t = ev.t;
      this.advance(ev.t);
      return { type: 'right' };
    }
    if (this.i > 0) {
      const prev = this.d.steps[this.i - 1];
      if (prev.m === ev.midi || (prev.pcs && prev.pcs.includes(T.mod12(ev.midi)))) return { type: 'ignored' };
    }
    this.res[this.i].misses++;
    return { type: 'wrong', heard: ev.midi };
  }
  chord(kind, t) {
    if (this.done || this.step.kind !== 'chord') return null;
    if (this.started == null) this.started = t;
    if (kind === 'hit') { this.res[this.i].ok = true; this.res[this.i].t = t; this.advance(t); return { type: 'right' }; }
    this.res[this.i].misses++;
    return { type: 'wrong' };
  }
  skip(t) {
    if (this.done) return;
    if (this.started == null) this.started = t;
    this.res[this.i].skipped = true;
    this.advance(t);
  }
  summary(grid) {
    const total = this.res.length;
    const clean = this.res.filter(r => r.ok && !r.misses).length;
    const misses = this.res.reduce((a, r) => a + r.misses, 0);
    const skipped = this.res.filter(r => r.skipped).length;
    const secs = this.started != null && this.ended != null ? this.ended - this.started : 0;
    let timing = null;
    if (grid) {
      const offs = this.res.filter(r => r.t != null && r.t >= grid.from).map(r => {
        const x = (r.t - grid.t0) / grid.interval;
        return (x - Math.round(x)) * grid.interval * 1000;
      });
      if (offs.length >= 3) {
        const mean = offs.reduce((a, b) => a + b, 0) / offs.length;
        const sd = Math.sqrt(offs.reduce((a, b) => a + (b - mean) ** 2, 0) / offs.length);
        timing = { mean: Math.round(mean), spread: Math.round(sd), n: offs.length };
      }
    }
    return { total, clean, misses, skipped, secs, timing };
  }
}
