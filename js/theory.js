// Music theory and fretboard math. Pure functions, no DOM, so Node can test them.

export const SHARPS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
export const FLATS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

// String 0 is the low E (6th string), string 5 is the high e.
export const TUNING = [40, 45, 50, 55, 59, 64];
export const STRING_LABELS = ['E', 'A', 'D', 'G', 'B', 'e'];
export const STRING_NAMES = ['low E', 'A', 'D', 'G', 'B', 'high e'];
export const MAX_FRET = 15;

export const mod12 = n => ((n % 12) + 12) % 12;

const MAJOR_ROOTS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const MINOR_ROOTS = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B'];
const FLAT_MAJOR_KEYS = new Set([1, 3, 5, 8, 10]); // Db Eb F Ab Bb

export const rootName = (pc, minorish = false) => (minorish ? MINOR_ROOTS : MAJOR_ROOTS)[mod12(pc)];

// Spell with flats when the root is a flat name, or when the parent major key uses flats.
export function prefersFlats(pc, minorish = false) {
  const n = rootName(pc, minorish);
  if (n.length > 1) return n[1] === 'b';
  return FLAT_MAJOR_KEYS.has(mod12(pc + (minorish ? 3 : 0)));
}

export const pcName = (pc, flats = false) => (flats ? FLATS : SHARPS)[mod12(pc)];
export const midiName = (m, flats = false) => pcName(m, flats) + (Math.floor(m / 12) - 1);
export const freqToMidi = f => 69 + 12 * Math.log2(f / 440);
export const midiToFreq = m => 440 * 2 ** ((m - 69) / 12);
export const fretMidi = (s, f) => TUNING[s] + f;

export function positionsOf(midi, maxFret = MAX_FRET) {
  const out = [];
  for (let s = 0; s < 6; s++) {
    const f = midi - TUNING[s];
    if (f >= 0 && f <= maxFret) out.push({ s, f });
  }
  return out;
}

export const SCALES = {
  major: { name: 'Major', iv: [0, 2, 4, 5, 7, 9, 11], deg: ['1', '2', '3', '4', '5', '6', '7'] },
  dorian: { name: 'Dorian', iv: [0, 2, 3, 5, 7, 9, 10], deg: ['1', '2', 'b3', '4', '5', '6', 'b7'], minorish: true },
  phrygian: { name: 'Phrygian', iv: [0, 1, 3, 5, 7, 8, 10], deg: ['1', 'b2', 'b3', '4', '5', 'b6', 'b7'], minorish: true },
  lydian: { name: 'Lydian', iv: [0, 2, 4, 6, 7, 9, 11], deg: ['1', '2', '3', '#4', '5', '6', '7'] },
  mixolydian: { name: 'Mixolydian', iv: [0, 2, 4, 5, 7, 9, 10], deg: ['1', '2', '3', '4', '5', '6', 'b7'] },
  aeolian: { name: 'Natural minor', iv: [0, 2, 3, 5, 7, 8, 10], deg: ['1', '2', 'b3', '4', '5', 'b6', 'b7'], minorish: true },
  melodicMinor: { name: 'Melodic minor', iv: [0, 2, 3, 5, 7, 9, 11], deg: ['1', '2', 'b3', '4', '5', '6', '7'], minorish: true },
  harmonicMinor: { name: 'Harmonic minor', iv: [0, 2, 3, 5, 7, 8, 11], deg: ['1', '2', 'b3', '4', '5', 'b6', '7'], minorish: true },
  minorPent: { name: 'Minor pentatonic', iv: [0, 3, 5, 7, 10], deg: ['1', 'b3', '4', '5', 'b7'], minorish: true },
  majorPent: { name: 'Major pentatonic', iv: [0, 2, 4, 7, 9], deg: ['1', '2', '3', '5', '6'] },
  minorPent9: { name: 'Minor pentatonic + 9', iv: [0, 2, 3, 5, 7, 10], deg: ['1', '9', 'b3', '4', '5', 'b7'], minorish: true },
  blues: { name: 'Blues', iv: [0, 3, 5, 6, 7, 10], deg: ['1', 'b3', '4', 'b5', '5', 'b7'], minorish: true },
};

export const CHORDS = {
  maj: { sym: '', name: 'major', iv: [0, 4, 7], deg: ['R', '3', '5'] },
  min: { sym: 'm', name: 'minor', iv: [0, 3, 7], deg: ['R', 'b3', '5'], minorish: true },
  dim: { sym: 'dim', name: 'diminished', iv: [0, 3, 6], deg: ['R', 'b3', 'b5'], minorish: true },
  aug: { sym: '+', name: 'augmented', iv: [0, 4, 8], deg: ['R', '3', '#5'] },
  maj7: { sym: 'maj7', name: 'major 7', iv: [0, 4, 7, 11], deg: ['R', '3', '5', '7'] },
  m7: { sym: 'm7', name: 'minor 7', iv: [0, 3, 7, 10], deg: ['R', 'b3', '5', 'b7'], minorish: true },
  dom7: { sym: '7', name: 'dominant 7', iv: [0, 4, 7, 10], deg: ['R', '3', '5', 'b7'] },
  m7b5: { sym: 'm7b5', name: 'half-diminished', iv: [0, 3, 6, 10], deg: ['R', 'b3', 'b5', 'b7'], minorish: true },
  maj9: { sym: 'maj9', name: 'major 9', iv: [0, 4, 7, 11, 14], deg: ['R', '3', '5', '7', '9'] },
  m9: { sym: 'm9', name: 'minor 9', iv: [0, 3, 7, 10, 14], deg: ['R', 'b3', '5', 'b7', '9'], minorish: true },
  dom9: { sym: '9', name: 'dominant 9', iv: [0, 4, 7, 10, 14], deg: ['R', '3', '5', 'b7', '9'] },
};

export function chordSymbol(rootPc, q, flats) {
  const n = flats == null ? rootName(rootPc, !!CHORDS[q].minorish) : pcName(rootPc, flats);
  return q === 'maj' ? n : n + CHORDS[q].sym;
}

export function degreeMap(iv, deg) {
  const m = new Map();
  iv.forEach((x, i) => m.set(mod12(x), deg[i]));
  return m;
}

// A scale or arpeggio in one position: every note of pcSet inside a fret window
// [w, w+span-1], ascending across the strings. A note on the window's last fret is
// handed to the next string when it fits there (the G to B shift), so no pitch repeats.
export function positionNotes(pcSet, w, span = 5, maxFret = MAX_FRET) {
  const out = [];
  let last = -1;
  const hi = Math.min(w + span - 1, maxFret);
  for (let s = 0; s < 6; s++) {
    for (let f = Math.max(0, w); f <= hi; f++) {
      const m = TUNING[s] + f;
      if (m <= last || !pcSet.has(mod12(m))) continue;
      if (f === w + span - 1 && s < 5) {
        const nf = m - TUNING[s + 1];
        if (nf >= w && nf <= hi) continue;
      }
      out.push({ s, f, m });
      last = m;
    }
  }
  return out;
}

// Close voicings stacked on the given strings: each voice is the next pitch up with
// the wanted pitch class. Returns every position on the neck that fits within maxSpan.
export function stackedVoicings(pcsInOrder, strings, maxSpan, maxFret = MAX_FRET) {
  const out = [];
  for (let f0 = 0; f0 <= maxFret; f0++) {
    const m0 = TUNING[strings[0]] + f0;
    if (mod12(m0) !== pcsInOrder[0]) continue;
    const notes = [{ s: strings[0], f: f0, m: m0 }];
    let prev = m0, ok = true;
    for (let i = 1; i < pcsInOrder.length; i++) {
      let m = prev + 1;
      while (mod12(m) !== pcsInOrder[i]) m++;
      const f = m - TUNING[strings[i]];
      if (f < 0 || f > maxFret) { ok = false; break; }
      notes.push({ s: strings[i], f, m });
      prev = m;
    }
    if (!ok) continue;
    const fretted = notes.map(n => n.f).filter(f => f > 0);
    const span = fretted.length ? Math.max(...fretted) - Math.min(...fretted) : 0;
    if (span <= maxSpan) out.push(notes);
  }
  return out;
}

// Three notes per string, starting on the low E with the given scale degree.
export function threeNps(rootPc, iv, startDeg, maxFret = MAX_FRET) {
  const pcs = new Set(iv.map(x => mod12(rootPc + x)));
  const all = [];
  for (let m = TUNING[0]; m <= TUNING[5] + maxFret; m++) if (pcs.has(mod12(m))) all.push(m);
  const startPc = mod12(rootPc + iv[startDeg]);
  const i0 = all.findIndex(m => mod12(m) === startPc);
  const notes = [];
  for (let s = 0; s < 6; s++) {
    for (let k = 0; k < 3; k++) {
      const m = all[i0 + s * 3 + k];
      if (m == null) return null;
      const f = m - TUNING[s];
      if (f < 0 || f > maxFret) return null;
      notes.push({ s, f, m });
    }
  }
  return notes;
}

// CAGED chord shapes as fret offsets from the root fret on the root string (null = muted).
export const CAGED = {
  maj: {
    C: { rs: 1, off: [null, 0, -1, -3, -2, -3] },
    A: { rs: 1, off: [null, 0, 2, 2, 2, 0] },
    G: { rs: 0, off: [0, -1, -3, -3, -3, 0] },
    E: { rs: 0, off: [0, 2, 2, 1, 0, 0] },
    D: { rs: 2, off: [null, null, 0, 2, 3, 2] },
  },
  min: {
    C: { rs: 1, off: [null, 0, -2, -3, -2, null] },
    A: { rs: 1, off: [null, 0, 2, 2, 1, 0] },
    G: { rs: 0, off: [0, -2, -3, -3, 0, 0] },
    E: { rs: 0, off: [0, 2, 2, 0, 0, 0] },
    D: { rs: 2, off: [null, null, 0, 2, 3, 1] },
  },
};

export function cagedShape(rootPc, q, shape, maxFret = MAX_FRET) {
  const t = CAGED[q][shape];
  const offs = t.off.filter(o => o != null);
  const lo = Math.min(...offs), hi = Math.max(...offs);
  let r = mod12(rootPc - TUNING[t.rs]);
  if (r + lo < 0) r += 12;
  if (r + hi > maxFret) r -= 12;
  if (r + lo < 0) return null;
  const notes = [];
  t.off.forEach((o, s) => { if (o != null) notes.push({ s, f: r + o, m: TUNING[s] + r + o }); });
  return notes;
}
