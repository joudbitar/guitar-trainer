// Headless checks: node tests/run.mjs
// Synthetic guitar plucks through the pitch detector, chord chroma, the note tracker,
// and thousands of random drills checked for valid frets and correct chord tones.

import * as T from '../js/theory.js';
import { mpm, NoteTracker, chroma, chordMatch, rms } from '../js/pitch.js';
import { makeDrill, Runner } from '../js/drills.js';
import * as A from '../js/analysis.js';

let fails = 0;
const ok = (cond, msg) => { if (!cond) { fails++; console.log('FAIL', msg); } };

let seed = 7;
const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

const SR = 48000;
function pluck(freq, n, { start = 0, amps = [1, 0.8, 0.5, 0.35, 0.25, 0.2, 0.12, 0.1], noise = 0.01, B = 0.0001 } = {}) {
  const out = new Float32Array(n);
  const ph = amps.map(() => rng() * 2 * Math.PI);
  for (let i = 0; i < n; i++) {
    const t = (start + i) / SR;
    let v = 0;
    amps.forEach((a, h) => {
      const k = h + 1;
      const fk = freq * k * Math.sqrt(1 + B * k * k); // string inharmonicity
      if (fk < SR / 2) v += a * Math.exp(-t * (1.5 + k)) * Math.sin(2 * Math.PI * fk * t + ph[h]);
    });
    out[i] = 0.2 * v + noise * (rng() * 2 - 1);
  }
  return out;
}

// 1. pitch accuracy over the guitar range, normal and weak-fundamental plucks
let worst = 0, misses = 0;
for (let m = 40; m <= 88; m++) {
  for (const amps of [undefined, [0.35, 1, 0.6, 0.4, 0.3, 0.2]]) {
    const f = T.midiToFreq(m);
    for (const start of [500, 6000, 20000]) {
      const r = mpm(pluck(f, 2048, { start, amps }), SR);
      if (!r) { misses++; continue; }
      const cents = 1200 * Math.log2(r.freq / f);
      if (Math.abs(cents) > 50) { console.log('octave/semitone error', T.midiName(m), cents.toFixed(0)); fails++; }
      else worst = Math.max(worst, Math.abs(cents));
    }
  }
}
console.log(`pitch: worst error ${worst.toFixed(1)} cents, ${misses} undetected frames of ${49 * 6}`);
ok(worst < 15, 'pitch error under 15 cents');
ok(misses < 10, 'few undetected frames');

// noise alone should not produce a pitch
const noise = new Float32Array(2048).map(() => (rng() * 2 - 1) * 0.05);
ok(mpm(noise, SR) == null, 'white noise gives no pitch');

// 2. note tracker over a played line: E2 G2 A2 A2 (re-picked) C3, 60 fps hops
const line = [40, 43, 45, 45, 48];
const tracker = new NoteTracker({ stable: 4, gate: 0.005 });
const events = [];
const hop = 800; // 60 fps at 48 kHz
for (let ni = 0; ni < line.length; ni++) {
  const f = T.midiToFreq(line[ni]);
  const noteLen = SR * 0.4;
  for (let off = 0; off + 2048 <= noteLen; off += hop) {
    const buf = pluck(f, 2048, { start: off });
    // simulate the gap before the next attack: quiet first frame of each note
    const level = rms(buf);
    const r = mpm(buf, SR);
    const ev = tracker.push({ freq: r?.freq, rms: off === 0 ? level : level, t: (ni * noteLen + off) / SR });
    if (ev) events.push(ev.midi);
  }
  tracker.push({ freq: null, rms: 0.0001, t: 0 }); // brief silence between picks
}
console.log('tracker events', events.map(m => T.midiName(m)).join(' '));
ok(JSON.stringify(events) === JSON.stringify(line), 'tracker emits each picked note once, repeated note included');

// 3. chords by chroma: C major triad G B e strings (G4 C5 E5) and Am7 drop 2
function mix(midis, n = 8192) {
  const out = new Float32Array(n);
  for (const m of midis) { const b = pluck(T.midiToFreq(m), n, { start: 2000 }); for (let i = 0; i < n; i++) out[i] += b[i] / midis.length; }
  return out;
}
const cMaj = chroma(mix([67, 72, 76]), SR);
ok(chordMatch(cMaj, [0, 4, 7]), 'C major strum matches C major');
ok(!chordMatch(cMaj, [9, 0, 4]), 'C major strum does not match A minor');
ok(!chordMatch(cMaj, [0, 3, 7]), 'C major strum does not match C minor');
const am7 = chroma(mix([52, 57, 60, 67]), SR);
ok(chordMatch(am7, [9, 0, 4, 7]), 'Am7 drop 2 matches Am7');
ok(!chordMatch(am7, [9, 0, 4, 6]), 'Am7 does not match Am6');

// 4. random drills: valid frets, right pitch classes, sane shapes
const fams = ['triads', 'drop2', 'caged', 'scale', 'sequence', 'arpeggio', 'tones'];
const counts = {};
for (const family of fams) {
  for (let i = 0; i < 1500; i++) {
    const cfg = { family, mode: rng() < 0.3 ? 'neck' : 'one', strum: rng() < 0.3 ? '1' : '0', dir: rng() < 0.5 ? 'up' : 'updown' };
    let d;
    try { d = makeDrill(cfg, rng); } catch (e) { ok(false, `${family} threw ${e.message}`); continue; }
    counts[family] = (counts[family] || 0) + 1;
    ok(d.steps.length > 0, `${d.title} has steps`);
    for (const st of d.steps) {
      const notes = st.kind === 'chord' ? st.notes : (st.m != null ? [st] : []);
      for (const n of notes) {
        ok(n.f >= 0 && n.f <= T.MAX_FRET, `${d.title}: fret ${n.f} in range`);
        ok(T.TUNING[n.s] + n.f === n.m, `${d.title}: midi matches string+fret`);
        ok(n.deg !== '', `${d.title}: ${T.midiName(n.m)} is in the chord/scale`);
      }
      if (st.pcs && st.kind === 'note') ok(st.positions.length > 0, `${d.title}: target ${st.name} reachable in window`);
    }
    if (family === 'triads' && cfg.mode === 'one' && d.steps[0].kind === 'note') {
      const fr = d.steps.map(s => s.f).filter(f => f > 0);
      ok(!fr.length || Math.max(...fr) - Math.min(...fr) <= 4, `${d.title} span`);
      ok(d.steps[0].m < d.steps[1].m && d.steps[1].m < d.steps[2].m, `${d.title} ascends`);
    }
    if (family === 'scale' && d.config.fingering === 'position' && d.config.dir === 'up') {
      for (let j = 1; j < d.steps.length; j++) ok(d.steps[j].m > d.steps[j - 1].m, `${d.title} ascends`);
      const bySt = {};
      d.steps.forEach(s => { bySt[s.s] = (bySt[s.s] || 0) + 1; });
      ok(Object.values(bySt).every(c => c <= 4), `${d.title} at most 4 notes per string`);
    }
  }
}
console.log('drills generated', counts);

// 5. specific known shapes
const cTriad = makeDrill({ family: 'triads', quality: 'maj', inversion: '0', set: '3', key: 0, mode: 'one' }, () => 0);
console.log('C major root position G B e:', cTriad.steps.map(s => `${T.STRING_LABELS[s.s]}${s.f}`).join(' '));
ok(cTriad.steps.map(s => s.name).join() === 'C,E,G', 'C triad notes');
const gPos = T.positionNotes(new Set([7, 9, 11, 0, 2, 4, 6]), 2);
console.log('G major frets 2-6:', gPos.map(n => `${T.STRING_LABELS[n.s]}${n.f}`).join(' '));
ok(gPos.map(n => n.f).join() === '2,3,5,2,3,5,2,4,5,2,4,5,3,5,2,3,5', 'G major position 2 matches the standard E-shape fingering');
const amPent = T.positionNotes(new Set([9, 0, 2, 4, 7]), 5);
ok(amPent.map(n => `${n.s}:${n.f}`).join() === '0:5,0:8,1:5,1:7,2:5,2:7,3:5,3:7,4:5,4:8,5:5,5:8', 'A minor pentatonic box 1');
const ebA = makeDrill({ family: 'caged', quality: 'maj', shape: 'A', key: 3 }, () => 0);
console.log('Eb major A shape:', ebA.steps.map(s => `${T.STRING_LABELS[s.s]}${s.f}${s.name}`).join(' '));
ok(ebA.steps.map(s => s.name).join() === 'Eb,Bb,Eb,G,Bb', 'Eb A-shape spelled with flats');
const cmaj7 = makeDrill({ family: 'drop2', quality: 'maj7', bass: '0', set: 'top', key: 0 }, () => 0);
console.log('Cmaj7 drop 2 root in bass, top strings:', cmaj7.steps.map(s => `${T.STRING_LABELS[s.s]}${s.f}${s.name}`).join(' '));
ok(cmaj7.steps.map(s => s.name).join() === 'C,G,B,E', 'drop 2 voice order C G B E');
const tones = makeDrill({ family: 'tones', prog: 'ii-V-I', target: '3', key: 10 }, rng);
ok(tones.steps.map(s => s.name).join() === 'Eb,A,D', 'ii V I in Bb, 3rds are Eb A D');

// 6. runner
const r = new Runner(cTriad);
const [a, b, c] = cTriad.steps.map(s => s.m);
ok(r.note({ midi: a, t: 0 }).type === 'right', 'runner right');
ok(r.note({ midi: a, t: 0.1 }).type === 'ignored', 'ringing previous note ignored');
ok(r.note({ midi: b + 1, t: 0.2 }).type === 'wrong', 'runner wrong');
r.note({ midi: b, t: 0.3 }); r.note({ midi: c, t: 0.5 });
ok(r.done && r.summary().clean === 2, 'runner summary counts clean steps');

// 7. note analysis
const st7 = { notes: { '6:4': { n: 4, ms: 20000, wrong: 2, recent: [6000, 5000, 5000, 4000] }, '4:0': { n: 2, ms: 2000, wrong: 0, recent: [1000, 1000] } } };
A.migrate(st7);
ok(st7.noteLog.length === 6, 'old per-cell averages migrate into the log');
const c7 = A.cells(st7.noteLog);
ok(c7.get('6:4').grade === 'slow' && c7.get('4:0').grade === 'fast', 'migrated cells graded F# on B slow, E on low E fast');
ok(c7.get('6:4').first === 0.5, 'migrated miss rate kept');
A.migrate(st7);
ok(st7.noteLog.length === 6, 'migration runs once');
// a player who is fast on naturals, slow on accidentals, and often plays one fret flat
const log7 = [];
for (let i = 0; i < 120; i++) {
  const pc = i % 12, s = i % 6, nat = [0, 2, 4, 5, 7, 9, 11].includes(pc);
  const miss = !nat && i % 2 ? 1 : 0;
  log7.push({ t: 1000 + i, pc, s, f: T.mod12(pc - T.TUNING[s]), ms: nat ? 1200 : 3600, miss, heard: miss ? [T.TUNING[s] + T.mod12(pc - T.TUNING[s]) - 1] : [], fl: false });
}
const notes7 = A.byNote(log7);
ok(notes7.get(0).grade === 'fast' && notes7.get(1).grade === 'slow', 'C graded fast, C# slow');
const sp7 = A.spelling(log7);
ok(sp7.naturals === 1200 && sp7.accidentals === 3600, 'naturals vs sharps and flats medians');
const mx7 = A.mixups(log7);
ok(mx7.total > 0 && mx7.kinds.fret === mx7.total && mx7.top[0].off === -1, 'every wrong note read as one fret flat');
const z7 = A.byZone(log7);
ok([...z7.keys()].every(k => k >= 0 && k < A.ZONES.length), 'fret areas resolve');
// weighted picks favour slow cells
const opts7 = [{ pc: 0, s: 0 }, { pc: 1, s: 0 }];
const w7 = o => A.difficulty(o.pc === 0 ? { med: 1000, first: 1 } : { med: 5000, first: 0.5 });
let slowPicks = 0;
for (let i = 0; i < 2000; i++) if (A.pickWeighted(opts7, w7, rng).pc === 1) slowPicks++;
console.log(`weighted round: slow note picked ${slowPicks} of 2000`);
ok(slowPicks > 1700, 'weak notes come up far more often');
const imp7 = A.improving([...Array(14)].map((_, i) => ({ t: i + 1, pc: 5, s: 0, ms: i < 7 ? 5000 : 1500, miss: 0 })));
ok(imp7[0] && imp7[0].early === 5000 && imp7[0].now === 1500, 'improvement read from early vs recent answers');

console.log(fails ? `${fails} failures` : 'all checks passed');
process.exit(fails ? 1 : 0);
