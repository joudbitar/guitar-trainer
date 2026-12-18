import * as T from './theory.js';
import { NoteTracker, ChordTracker, chordMatch } from './pitch.js';
import { makeDrill, Runner, PROGS, PATTERNS } from './drills.js';
import { fretboard } from './fretboard.js';
import * as Store from './store.js';
import * as A from './analysis.js';
import { AudioIn, Metronome, getCtx } from './audio.js';

const $ = s => document.querySelector(s);
const st = Store.load();
const set = st.settings;
const audio = new AudioIn();
const metro = new Metronome();
const tracker = new NoteTracker({ gate: set.gate });
const chordTr = new ChordTracker({ gate: set.gate });

const any = [['any', 'Any']];
const KEY_CHOICES = [['any', 'Any key'], ...['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'].map((n, i) => [String(i), n])];
const ARP_Q = ['maj7', 'm7', 'dom7', 'm7b5', 'maj9', 'm9', 'dom9', 'maj', 'min'];
const STRUM = { k: 'strum', label: 'Play it', choices: [['0', 'One note at a time'], ['1', 'Strummed (beta)']] };

const FAMILIES = [
  {
    id: 'triads', name: 'Triads',
    blurb: 'Three-note shapes on adjacent strings. Three inversions on four string sets give you twelve shapes for every major or minor chord, and most neo-soul voicings are one of them with a note added.',
    read: 'Mick Goodrick, The Advancing Guitarist (1987)',
    opts: [
      { k: 'quality', label: 'Quality', choices: [...any, ['maj', 'Major'], ['min', 'Minor'], ['dim', 'Diminished'], ['aug', 'Augmented']] },
      { k: 'inversion', label: 'Inversion', choices: [...any, ['0', 'Root position'], ['1', '1st inversion'], ['2', '2nd inversion']] },
      { k: 'set', label: 'Strings', choices: [...any, ['3', 'G B e'], ['2', 'D G B'], ['1', 'A D G'], ['0', 'E A D']] },
      { k: 'mode', label: 'Drill', choices: [['one', 'One shape'], ['neck', 'All inversions up the neck']] },
      STRUM,
    ],
  },
  {
    id: 'drop2', name: 'Drop 2 sevenths',
    blurb: 'The four-note voicings jazz and neo-soul players comp with. Learn maj7, m7, 7 and m7b5 with each chord tone in the bass.',
    read: 'Ted Greene, Chord Chemistry (1971)',
    opts: [
      { k: 'quality', label: 'Chord', choices: [...any, ['maj7', 'maj7'], ['m7', 'm7'], ['dom7', '7'], ['m7b5', 'm7b5']] },
      { k: 'bass', label: 'In the bass', choices: [...any, ['0', 'Root'], ['1', '3rd'], ['2', '5th'], ['3', '7th']] },
      { k: 'set', label: 'Strings', choices: [...any, ['top', 'D G B e'], ['mid', 'A D G B']] },
      STRUM,
    ],
  },
  {
    id: 'caged', name: 'CAGED shapes',
    blurb: 'The five open-chord shapes moved up the neck. They join end to end, so every chord sits in five places, and each scale position is built around one of them.',
    read: 'Bill Edwards, Fretboard Logic SE (1997)',
    opts: [
      { k: 'shape', label: 'Shape', choices: [...any, ['C', 'C'], ['A', 'A'], ['G', 'G'], ['E', 'E'], ['D', 'D']] },
      { k: 'quality', label: 'Quality', choices: [...any, ['maj', 'Major'], ['min', 'Minor']] },
      STRUM,
    ],
  },
  {
    id: 'scale', name: 'Scales',
    blurb: 'Five-fret positions and three-notes-per-string fingerings for the modes, melodic and harmonic minor, and the pentatonics. Switch the dots to degrees to see where the root, 3rd and 7th fall in each box.',
    read: 'William Leavitt, A Modern Method for Guitar (Berklee Press)',
    opts: [
      { k: 'scale', label: 'Scale', choices: [...any, ...Object.entries(T.SCALES).map(([k, v]) => [k, v.name])] },
      { k: 'fingering', label: 'Fingering', choices: [...any, ['position', 'Five-fret position'], ['3nps', '3 notes per string']] },
      { k: 'dir', label: 'Direction', choices: [['updown', 'Up and back down'], ['up', 'Up only']] },
    ],
  },
  {
    id: 'sequence', name: 'Sequences',
    blurb: 'The same scale in 3rds, 4ths and groups of three or four. Breaks the straight up-and-down habit, and it is where scale practice starts to sound like lines.',
    read: 'William Leavitt, A Modern Method for Guitar (Berklee Press)',
    opts: [
      { k: 'scale', label: 'Scale', choices: [...any, ...['major', 'dorian', 'mixolydian', 'aeolian', 'melodicMinor', 'minorPent', 'majorPent'].map(k => [k, T.SCALES[k].name])] },
      { k: 'pattern', label: 'Pattern', choices: [...any, ...Object.entries(PATTERNS).map(([k, v]) => [k, v[3].toUpperCase() + v.slice(4)])] },
      { k: 'dir', label: 'Direction', choices: [['up', 'Up only'], ['updown', 'Up and back down']] },
    ],
  },
  {
    id: 'arpeggio', name: 'Arpeggios',
    blurb: 'Chord tones in one position, including the 9th chords behind most neo-soul harmony. Play the arpeggio, then strum the chord, and listen for the same notes.',
    read: 'Mick Goodrick, The Advancing Guitarist (1987)',
    opts: [
      { k: 'quality', label: 'Chord', choices: [...any, ...ARP_Q.map(q => [q, q === 'maj' ? 'major' : q === 'min' ? 'minor' : T.CHORDS[q].sym])] },
      { k: 'dir', label: 'Direction', choices: [['updown', 'Up and back down'], ['up', 'Up only']] },
    ],
  },
  {
    id: 'tones', name: 'Chord tones',
    blurb: 'Find the root, 3rd or 7th of each chord in a progression without leaving a five-fret area. Hitting the 3rd and 7th on the chord change is what makes a line follow the harmony.',
    read: 'Hal Galper, Forward Motion (2005)',
    opts: [
      { k: 'prog', label: 'Progression', choices: [...any, ...Object.entries(PROGS).map(([k, v]) => [k, v.name])] },
      { k: 'target', label: 'Target', choices: [...any, ['1', 'Roots'], ['3', '3rds'], ['5', '5ths'], ['7', '7ths'], ['37', '3rd then 7th']] },
    ],
  },
];
const famById = Object.fromEntries(FAMILIES.map(f => [f.id, f]));

let view = 'practice';
let fam = st.builder.family || 'triads';
let drill = null, runner = null, lastCfg = null, grid = null, listenFrom = 0;
let feedback = { text: '', cls: '' };
let summary = null;
let game = null, lastGame = null;
let micMsg = '';

// ---------- mic ----------

async function startMic() {
  micMsg = '';
  try {
    await audio.start(set.deviceId);
    audio.gate = set.gate;
    tracker.lag = audio.lag;
    tracker.reset();
    await fillInputs();
  } catch (e) {
    micMsg = e.name === 'NotAllowedError'
      ? 'The browser blocked the mic. Allow it for this site in the address bar, then press the button again.'
      : `Could not open the mic (${e.message}).`;
  }
  renderMic();
  render();
}

function stopMic() { audio.stop(); renderMic(); render(); }

async function fillInputs() {
  const sel = $('#inputSel');
  const list = await AudioIn.inputs();
  sel.innerHTML = list.map(d => `<option value="${d.deviceId}">${d.label || 'Input'}</option>`).join('');
  const cur = audio.stream?.getAudioTracks()[0]?.getSettings().deviceId;
  if (cur) sel.value = cur;
  sel.hidden = list.length < 2;
}

function renderMic() {
  const b = $('#micBtn');
  b.textContent = audio.running ? 'Mic on' : 'Turn on mic';
  b.className = audio.running ? 'live' : 'primary';
  b.title = audio.running ? 'Click to turn the mic off' : '';
  $('#micNote').textContent = audio.running ? '' : 'mic off';
}

$('#micBtn').onclick = () => (audio.running ? stopMic() : startMic());
$('#inputSel').onchange = async e => {
  set.deviceId = e.target.value;
  Store.save(st);
  audio.stop();
  await startMic();
};

// sensitivity slider: 0 = needs a loud signal, 100 = hears very quiet playing
const GATE_HI = 0.05, GATE_LO = 0.0008;
const gateFromSlider = v => GATE_HI * (GATE_LO / GATE_HI) ** (v / 100);
const sliderFromGate = g => Math.round((100 * Math.log(g / GATE_HI)) / Math.log(GATE_LO / GATE_HI));
$('#gate').value = sliderFromGate(set.gate);
$('#gate').oninput = e => {
  set.gate = gateFromSlider(Number(e.target.value));
  audio.gate = tracker.gate = chordTr.gate = set.gate;
  Store.save(st);
};
const levelPct = r => Math.max(0, Math.min(100, ((20 * Math.log10(r + 1e-9) + 66) / 60) * 100));

// ---------- live readout and the main loop ----------

let heldUntil = 0;
function live(fr) {
  $('#lvlFill').style.width = `${levelPct(fr.rms)}%`;
  $('#lvlGate').style.left = `${levelPct(set.gate)}%`;
  const now = performance.now();
  if (fr.freq && fr.rms >= set.gate) {
    const mf = T.freqToMidi(fr.freq);
    const m = Math.round(mf);
    const c = Math.round((mf - m) * 100);
    const flats = drill ? drill.flats : false;
    $('#lnName').textContent = T.pcName(m, flats);
    $('#lnOct').textContent = Math.floor(m / 12) - 1;
    $('#lnCents').textContent = `${c > 0 ? '+' : ''}${c} cents`;
    const n = $('#needle');
    n.style.left = `${50 + c}%`;
    n.className = Math.abs(c) <= 10 ? 'in' : 'off';
    $('.ln').classList.remove('stale');
    heldUntil = now + 700;
  } else if (now > heldUntil) {
    $('.ln').classList.add('stale');
  }
}

let beatShown = -1;
function tick() {
  requestAnimationFrame(tick);
  if (metro.on) {
    const c = getCtx();
    const b = Math.floor((c.currentTime - metro.t0) / metro.spb);
    const into = (c.currentTime - metro.t0) / metro.spb - b;
    const el = $('#beatDot');
    if (el && b >= 0 && (b !== beatShown || into > 0.25)) {
      el.className = into < 0.25 ? (b % metro.beats === 0 ? 'beat down' : 'beat on') : 'beat';
      beatShown = b;
    }
    if (runner && listenFrom && c.currentTime < listenFrom) countIn(c.currentTime);
  }
  if (!audio.running) return;
  const fr = audio.read();
  live(fr);
  const step = view === 'practice' && runner && !runner.done ? runner.step : null;
  if (step && step.kind === 'chord') {
    if (fr.t < listenFrom) return;
    const r = chordTr.push({ ok: chordMatch(audio.chroma(), step.pcs), rms: fr.rms, t: fr.t });
    if (r) onChord(r, fr.t);
    return;
  }
  const ev = tracker.push(fr);
  if (ev) onNote(ev);
}

let lastCount = null;
function countIn(now) {
  const left = Math.ceil((listenFrom - now) / metro.spb);
  if (left !== lastCount) {
    lastCount = left;
    const fb = $('#feedback');
    if (fb) { fb.className = 'feedback'; fb.textContent = `Count-in: ${left}`; }
  }
  if (left <= 0) lastCount = null;
}

const nowT = () => (audio.running ? getCtx().currentTime : performance.now() / 1000);

// ---------- drills ----------

function onNote(ev) {
  if (view === 'game') return gameNote(ev);
  if (view !== 'practice' || !runner || runner.done || ev.t < listenFrom) return;
  const want = runner.step;
  const r = runner.note(ev);
  if (!r || r.type === 'ignored') return;
  if (r.type === 'right') feedback = { text: '', cls: '' };
  else {
    const heard = drill.octaveFree || set.octaveFree ? T.pcName(ev.midi, drill.flats) : T.midiName(ev.midi, drill.flats);
    feedback = { text: `Heard ${heard}. <span class="want">Looking for ${wantName(want)}.</span>`, cls: 'wrong' };
  }
  if (runner.done) finish();
  renderDrill();
}

function onChord(kind, t) {
  const want = runner.step;
  const r = runner.chord(kind, t);
  if (!r) return;
  chordTr.reset();
  feedback = r.type === 'right' ? { text: '', cls: '' } : { text: `Not quite ${want.label} yet. Let every string ring.`, cls: 'wrong' };
  if (runner.done) finish();
  renderDrill();
}

function wantName(stp) {
  if (stp.kind === 'chord') return stp.label;
  if (stp.pcs) return `${stp.name}, the ${stp.deg === 'R' ? 'root' : stp.deg} of ${stp.chord}`;
  return set.octaveFree ? stp.name : T.midiName(stp.m, drill.flats);
}

function startDrill(cfg) {
  lastCfg = cfg;
  drill = makeDrill(cfg);
  restart();
  if (!audio.running) startMic();
}

function restart() {
  runner = new Runner(drill, { octaveFree: set.octaveFree });
  summary = null;
  feedback = { text: '', cls: '' };
  tracker.reset();
  chordTr.reset();
  arm();
  render();
}

function arm() {
  grid = null;
  listenFrom = 0;
  if (!set.metro) return;
  const t0 = metro.start(set.bpm);
  if (set.countIn) listenFrom = t0 + metro.beats * metro.spb - 0.08;
  grid = { t0, interval: metro.spb / Number(set.sub), from: listenFrom };
}

function finish() {
  summary = runner.summary(grid);
  Store.addAttempt(st, {
    family: drill.family, variant: drill.variant, vlabel: drill.vlabel, title: drill.title,
    total: summary.total, clean: summary.clean, secs: Math.round(summary.secs),
    bpm: set.metro ? set.bpm : null, spread: summary.timing ? summary.timing.spread : null, config: drill.config,
  });
}

function drillDots() {
  const i = runner.i;
  const map = new Map();
  const put = (n, j) => {
    const k = `${n.s}:${n.f}`;
    const e = map.get(k) || { s: n.s, f: n.f, name: n.name, deg: n.deg, steps: [] };
    e.steps.push(j);
    map.set(k, e);
  };
  drill.steps.forEach((s, j) => {
    if (s.kind === 'chord') s.notes.forEach(n => put(n, j));
    else if (s.m != null) put(s, j);
  });
  const label = n => (set.labels === 'note' ? n.name : n.deg);
  const dots = [];
  for (const e of map.values()) {
    let cls;
    if (e.steps.includes(i) && !runner.done) cls = 'cur';
    else if (e.steps.every(j => j < i)) cls = e.steps.every(j => runner.res[j].ok && !runner.res[j].misses) ? 'ok' : 'late';
    else cls = 'todo';
    if (set.hide && (cls === 'todo' || cls === 'cur')) continue;
    if (e.deg === 'R' || e.deg === '1') cls += ' root';
    dots.push({ s: e.s, f: e.f, label: label(e), cls });
  }
  const cur = runner.done ? null : runner.step;
  if (cur && cur.pcs && cur.kind === 'note' && !set.hide) {
    for (const p of cur.positions) dots.push({ s: p.s, f: p.f, label: set.labels === 'note' ? cur.name : cur.deg, cls: 'cur' });
  }
  return dots;
}

function chipHtml(s, j) {
  const r = runner.res[j];
  let cls = 'todo';
  if (j === runner.i && !runner.done) cls = 'cur';
  else if (r.skipped) cls = 'skip';
  else if (r.ok) cls = r.misses ? 'late' : 'ok';
  let text;
  if (s.kind === 'chord') text = s.label;
  else if (s.chord) text = `<span class="c">${s.chord}</span>${set.labels === 'note' ? s.name : s.deg}`;
  else text = set.labels === 'note' ? s.name : s.deg;
  return `<span class="chip ${cls}">${text}</span>`;
}

function promptText() {
  if (runner.done) return 'Done.';
  if (!audio.running) return 'Turn on the mic to start listening.';
  const s = runner.step;
  if (s.kind === 'chord') return `Strum ${s.label}.`;
  if (s.pcs) return `${s.chord}: play the ${s.deg === 'R' ? 'root' : s.deg}.`;
  const where = `${T.STRING_NAMES[s.s]} string${set.hide ? '' : `, fret ${s.f}`}`;
  return `Next: ${set.octaveFree ? s.name : T.midiName(s.m, drill.flats)} on the ${where}.`;
}

function resultHtml() {
  const s = summary;
  const pct = Math.round((s.clean / s.total) * 100);
  const grade = pct >= 90 ? 'good' : pct >= 70 ? 'mid' : 'low';
  const lines = [`${s.clean} of ${s.total} ${drill.steps[0].kind === 'chord' ? 'chords' : 'notes'} clean, ${s.misses} wrong ${s.misses === 1 ? 'note' : 'notes'}${s.skipped ? `, ${s.skipped} skipped` : ''}. ${Math.round(s.secs)} s.`];
  if (s.timing) {
    const m = s.timing.mean;
    const lean = Math.abs(m) < 10 ? 'centred on the beat' : m > 0 ? `${m} ms behind the click` : `${-m} ms ahead of the click`;
    lines.push(`Timing spread ${s.timing.spread} ms, ${lean} (mic delay makes that last number approximate).`);
  }
  if (pct < 85) lines.push('Under 85% clean. It will show up in Up next until it climbs.');
  return `<div class="result"><div class="big ${grade}">${pct}%</div>${lines.map(l => `<div class="line">${l}</div>`).join('')}
    <div class="actions"><button data-act="restart">Again</button><button data-act="new" class="primary">New one</button><button data-act="back">Back to drills</button></div></div>`;
}

function renderDrill() {
  const el = $('#drillArea');
  if (!el) return;
  const fbText = feedback.text || promptText();
  el.innerHTML = `
    <div class="drill-top">
      <div><div class="eyebrow">${famById[drill.family].name}</div><h2>${drill.title}</h2><p class="hint">${drill.hint}</p></div>
      <div class="count"><b>${runner.i}</b> / ${drill.steps.length}</div>
    </div>
    <div class="fbwrap">${fretboard({ dots: drillDots(), win: drill.win })}</div>
    <div class="feedback ${feedback.cls}" id="feedback">${fbText}</div>
    <div class="chips">${drill.steps.map(chipHtml).join('')}</div>
    <div class="drill-bar">
      <button data-act="back" class="ghost">Back</button>
      <button data-act="skip">Skip note</button>
      <button data-act="restart">Restart</button>
      <button data-act="new" class="primary">New one</button>
      <span class="sp"></span>
      <div class="seg"><button data-label="deg" class="${set.labels === 'deg' ? 'on' : ''}">Degrees</button><button data-label="note" class="${set.labels === 'note' ? 'on' : ''}">Notes</button></div>
      <label class="check"><input type="checkbox" data-set="hide" ${set.hide ? 'checked' : ''}> Hide the diagram</label>
    </div>
    ${summary ? resultHtml() : ''}
    <div class="keys"><kbd>N</kbd> new one &nbsp; <kbd>R</kbd> restart &nbsp; <kbd>S</kbd> skip note</div>`;
}

// ---------- practice view ----------

function metroHtml() {
  return `<div class="metro">
    <label class="check"><input type="checkbox" data-set="metro" ${set.metro ? 'checked' : ''}> Metronome</label>
    <span class="bpm"><button data-act="bpm-">-</button><input type="number" id="bpm" min="30" max="240" value="${set.bpm}"><button data-act="bpm+">+</button> bpm</span>
    <label>Notes per beat <select data-set="sub">${['1', '2', '3', '4'].map(v => `<option ${set.sub === v ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
    <label class="check"><input type="checkbox" data-set="countIn" ${set.countIn ? 'checked' : ''}> One bar count-in</label>
    <span id="beatDot" class="beat"></span>
  </div>`;
}

function builderHtml() {
  const f = famById[fam];
  const saved = st.builder[fam] || {};
  const sel = (o, v) => `<label>${o.label}<select data-opt="${o.k}">${o.choices.map(([val, txt]) => `<option value="${val}" ${String(v) === val ? 'selected' : ''}>${txt}</option>`).join('')}</select></label>`;
  const sugg = Store.suggestions(st, FAMILIES);
  return `
    <section class="upnext"><h3>Up next</h3><div class="cards">
      ${sugg.map((s, i) => `<button class="card ${s.weak ? 'weak' : ''}" data-sugg="${i}"><span class="t">${s.title}</span><span class="w">${s.why}</span></button>`).join('')}
    </div></section>
    ${metroHtml()}
    <section class="builder">
      <div class="fams">${FAMILIES.map(x => `<button data-fam="${x.id}" class="${x.id === fam ? 'on' : ''}">${x.name}</button>`).join('')}</div>
      <div class="fam-info"><p>${f.blurb}</p><p class="read">To read: <i>${f.read}</i></p></div>
      <div class="opts">
        ${f.opts.map(o => sel(o, saved[o.k] ?? o.choices[0][0])).join('')}
        ${sel({ k: 'key', label: 'Key', choices: KEY_CHOICES }, saved.key ?? 'any')}
      </div>
      <div class="go"><button data-act="start" class="primary">Start</button><button data-act="surprise">Surprise me</button></div>
    </section>
    ${micMsg ? `<p class="feedback wrong">${micMsg}</p>` : ''}`;
}

let suggCache = [];
function renderPractice() {
  const m = $('#main');
  if (drill) {
    m.innerHTML = `${metroHtml()}<div id="drillArea"></div>${micMsg ? `<p class="feedback wrong">${micMsg}</p>` : ''}`;
    renderDrill();
  } else {
    suggCache = Store.suggestions(st, FAMILIES);
    m.innerHTML = builderHtml();
  }
}

function builderConfig() {
  const cfg = { family: fam, ...(st.builder[fam] || {}) };
  for (const o of famById[fam].opts) if (cfg[o.k] == null) cfg[o.k] = o.choices[0][0];
  return cfg;
}

// ---------- note game ----------

const NATURALS = new Set([0, 2, 4, 5, 7, 9, 11]);
function gameSettings() {
  st.builder.game = { mode: 'string', strings: [0, 1, 2, 3, 4, 5], naturals: false, maxFret: 12, secs: 60, focus: 'even', ...(st.builder.game || {}) };
  return st.builder.game;
}

function startGame() {
  const g = gameSettings();
  if (!g.strings.length) g.strings = [0, 1, 2, 3, 4, 5];
  const log = st.noteLog;
  game = { ...g, cellStats: A.cells(log), noteStats: A.byNote(log), running: true, end: performance.now() + g.secs * 1000, correct: 0, wrong: 0, clean: 0, streak: 0, best: 0, times: [], slow: [], prompt: null, found: null, pause: 0, msg: '' };
  tracker.reset();
  nextPrompt();
  if (!audio.running) startMic();
  clearInterval(game.timer);
  game.timer = setInterval(() => {
    if (!game || !game.running) return;
    if (performance.now() >= game.end) endGame();
    else { const el = $('#gameClock'); if (el) el.textContent = Math.ceil((game.end - performance.now()) / 1000); }
  }, 200);
  render();
}

function nextPrompt() {
  const g = game;
  const pcs = [...Array(12).keys()].filter(pc => !(g.naturals && !NATURALS.has(pc)) && !(g.prompt && pc === g.prompt.pc));
  let pc, s = null;
  if (g.focus === 'weak') {
    // Weighted toward slow and missed notes, so weak spots come up more often.
    if (g.mode === 'string') {
      const opts = pcs.flatMap(p => g.strings.map(st_ => ({ pc: p, s: st_ })));
      ({ pc, s } = A.pickWeighted(opts, o => A.difficulty(g.cellStats.get(A.cellKey(o.pc, o.s)))));
    } else pc = A.pickWeighted(pcs.map(p => ({ pc: p })), o => A.difficulty(g.noteStats.get(o.pc))).pc;
  } else {
    pc = pcs[Math.floor(Math.random() * pcs.length)];
    if (g.mode === 'string') s = g.strings[Math.floor(Math.random() * g.strings.length)];
  }
  const midis = new Set();
  if (s != null) for (let f = 0; f <= g.maxFret; f++) if (T.mod12(T.TUNING[s] + f) === pc) midis.add(T.TUNING[s] + f);
  const fl = Math.random() < 0.5 && !NATURALS.has(pc);
  g.prompt = { pc, s, midis, start: performance.now(), misses: 0, heard: [], fl, name: T.pcName(pc, fl) };
  g.found = null;
  g.msg = '';
}

function gameNote(ev) {
  const g = game;
  if (!g || !g.running || performance.now() < g.pause) return;
  const p = g.prompt;
  const ok = p.s == null ? T.mod12(ev.midi) === p.pc : p.midis.has(ev.midi);
  if (ok) {
    const ms = performance.now() - p.start;
    A.logAnswer(st, { pc: p.pc, s: p.s, f: p.s != null ? ev.midi - T.TUNING[p.s] : null, ms, miss: p.misses, heard: p.heard.slice(0, 4), fl: p.fl });
    Store.save(st);
    g.correct++;
    g.times.push(ms);
    if (!p.misses) { g.clean++; g.streak++; g.best = Math.max(g.best, g.streak); } else g.streak = 0;
    g.slow.push({ name: p.name, s: p.s, ms });
    g.found = p.s != null ? [{ s: p.s, f: ev.midi - T.TUNING[p.s] }] : T.positionsOf(ev.midi, g.maxFret);
    g.pause = performance.now() + 450;
    g.msg = `${(ms / 1000).toFixed(1)} s`;
    renderGame(true);
    setTimeout(() => { if (game && game.running) { nextPrompt(); renderGame(); } }, 450);
  } else {
    p.misses++;
    p.heard.push(ev.midi);
    g.wrong++;
    g.streak = 0;
    g.msg = `Heard ${T.midiName(ev.midi, p.name.includes('b'))}`;
    renderGame();
  }
}

function endGame() {
  const g = game;
  if (!g) return;
  clearInterval(g.timer);
  g.running = false;
  const avg = g.times.length ? g.times.reduce((a, b) => a + b, 0) / g.times.length : 0;
  lastGame = { correct: g.correct, wrong: g.wrong, clean: g.clean, avg, best: g.best, secs: g.secs, slow: g.slow.sort((a, b) => b.ms - a.ms).slice(0, 4) };
  if (g.correct) {
    Store.addAttempt(st, {
      family: 'notes', variant: `notes/${g.mode}`, vlabel: 'Note game', title: `Note game, ${g.mode === 'string' ? 'named string' : 'anywhere'}`,
      total: g.correct, clean: g.clean, secs: g.secs, perMin: Math.round((g.correct * 60) / g.secs), avgMs: Math.round(avg),
    });
  } else Store.save(st);
  game = null;
  render();
}

function gameSetupHtml() {
  const g = gameSettings();
  const lg = lastGame;
  return `<div class="game-setup">
    <div><h2>Note game</h2><p class="muted" style="margin-top:4px">A note name comes up. Play it as fast as you can. Every answer is logged, and the breakdown below shows which notes you find fast and which you hunt for.</p></div>
    <div class="row">
      <label>Where <select data-game="mode"><option value="string" ${g.mode === 'string' ? 'selected' : ''}>On a named string</option><option value="any" ${g.mode === 'any' ? 'selected' : ''}>Anywhere, any octave</option></select></label>
      <span class="strings">${T.STRING_LABELS.map((n, s) => `<button data-gstring="${s}" class="${g.strings.includes(s) ? 'on' : ''}">${n}</button>`).join('')}</span>
      <label>Frets <select data-game="maxFret"><option value="12" ${g.maxFret === 12 ? 'selected' : ''}>0 to 12</option><option value="15" ${g.maxFret === 15 ? 'selected' : ''}>0 to 15</option></select></label>
      <label>Round <select data-game="secs"><option value="60" ${g.secs === 60 ? 'selected' : ''}>1 minute</option><option value="120" ${g.secs === 120 ? 'selected' : ''}>2 minutes</option></select></label>
      <label>Notes <select data-game="focus"><option value="even" ${g.focus !== 'weak' ? 'selected' : ''}>Even mix</option><option value="weak" ${g.focus === 'weak' ? 'selected' : ''}>Weak ones more often</option></select></label>
      <label class="check"><input type="checkbox" data-game="naturals" ${g.naturals ? 'checked' : ''}> Natural notes only</label>
    </div>
    <div class="go"><button data-act="game-start" class="primary">Start round</button></div>
    ${lg ? `<div class="result"><div class="big ${lg.correct ? 'good' : 'low'}">${Math.round((lg.correct * 60) / lg.secs)}</div>
      <div class="line">notes per minute. ${lg.correct} found, ${lg.clean} on the first try, ${lg.wrong} wrong ${lg.wrong === 1 ? 'note' : 'notes'}. Average ${(lg.avg / 1000).toFixed(1)} s, best streak ${lg.best}.</div>
      <div class="line">Slowest: ${lg.slow.map(x => `${x.name}${x.s != null ? ` on ${T.STRING_LABELS[x.s]}` : ''} ${(x.ms / 1000).toFixed(1)} s`).join(', ') || 'none'}.</div></div>` : ''}
    ${micMsg ? `<p class="feedback wrong">${micMsg}</p>` : ''}
  </div>`;
}

function renderGame(hit) {
  const m = $('#main');
  if (!game) { m.innerHTML = gameSetupHtml() + analysisHtml(); return; }
  const g = game, p = g.prompt;
  const dots = (g.found || []).map(d => ({ ...d, label: p.name, cls: 'hit' }));
  m.innerHTML = `
    <div class="prompt ${hit ? 'flash-ok' : ''}">
      <span class="n">${p.name}</span><span class="on">${p.s != null ? `on the ${T.STRING_NAMES[p.s]} string` : 'anywhere'}</span>
      <div class="side"><div><b id="gameClock">${Math.ceil((g.end - performance.now()) / 1000)}</b> s</div><div>${g.correct} found, streak ${g.streak}</div></div>
    </div>
    <div class="fbwrap">${fretboard({ dots, hl: p.s != null ? new Set([p.s]) : null })}</div>
    <div class="feedback ${hit ? 'good' : g.msg ? 'wrong' : ''}">${g.msg || (audio.running ? 'Listening.' : 'Turn on the mic to start listening.')}</div>
    <div class="drill-bar"><button data-act="game-stop">End round</button></div>`;
}

// ---------- note analysis ----------

const GCLS = { fast: 'heat0', ok: 'heat1', slow: 'heat2' };
const sec = ms => `${(ms / 1000).toFixed(1)} s`;
const pctOf = x => `${Math.round(x * 100)}%`;
const strName = s => T.STRING_NAMES[s];
const MIX = { fret: 'one fret off', two: 'two frets off', octave: 'right note, wrong octave' };

function heatBoard(cellMap) {
  const dots = [];
  for (let s = 0; s < 6; s++) for (let f = 0; f <= 12; f++) {
    const pc = T.mod12(T.TUNING[s] + f);
    const c = cellMap.get(A.cellKey(pc, s));
    dots.push({ s, f, label: T.pcName(pc), cls: c ? `${GCLS[c.grade]}${c.n < 3 ? ' thin' : ''}` : 'none' });
  }
  return `<div class="fbwrap">${fretboard({ dots })}</div>
    <div class="legend"><span class="l0">under 2 s, 85% first try</span><span class="l1">under 4 s, 60% first try</span><span class="l2">slower or more misses</span><span class="muted">Faded: under 3 answers. Dashed: not asked yet.</span></div>`;
}

function trendSvg(rs) {
  const r = rs.slice(-40);
  if (r.length < 2) return '<p class="empty">The chart starts after your second round.</p>';
  const W = 980, H = 150, L = 34, R = 12, T0 = 14, B = 26;
  const max = Math.max(10, ...r.map(x => x.pm)) * 1.1;
  const x = i => L + (i * (W - L - R)) / (r.length - 1);
  const y = v => T0 + (1 - v / max) * (H - T0 - B);
  const pts = r.map((p, i) => `${x(i).toFixed(1)},${y(p.pm).toFixed(1)}`).join(' ');
  const grid = [0.25, 0.5, 0.75, 1].map(f => Math.round(max * f / 1.1)).map(v => `<line class="g" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${v}</text>`).join('');
  const day = t => new Date(t).toLocaleDateString([], { month: 'short', day: 'numeric' });
  return `<svg class="trend" viewBox="0 0 ${W} ${H}" role="img" aria-label="Notes per minute by round">${grid}
    <polyline points="${pts}"/>${r.map((p, i) => `<circle cx="${x(i)}" cy="${y(p.pm)}" r="3.5"><title>${day(p.t)}: ${p.pm} per minute, ${pctOf(p.first)} first try</title></circle>`).join('')}
    <text x="${L}" y="${H - 6}">${day(r[0].t)}</text><text x="${W - R}" y="${H - 6}" text-anchor="end">${day(r[r.length - 1].t)}</text></svg>`;
}

function analysisHtml() {
  const log = st.noteLog;
  if (!log.length) return `<div class="section analysis"><h3>Your notes</h3><p class="empty">Play a round and this fills in: which notes you find fast, which you hunt for, on which strings, and what you play by mistake.</p></div>`;
  const cellMap = A.cells(log), notes = A.byNote(log), strs = A.byString(log), zones = A.byZone(log);
  const recent = log.slice(-60);
  const med = A.median(recent.map(e => e.ms));
  const first = recent.filter(e => !e.miss).length / recent.length;
  const rs = A.rounds(st.attempts);
  const avgPm = xs => Math.round(xs.reduce((a, b) => a + b.pm, 0) / xs.length);
  const pmNow = rs.length ? avgPm(rs.slice(-5)) : null;
  const pmPrev = rs.length > 5 ? avgPm(rs.slice(-10, -5)) : null;

  // plain facts, each only when there is enough data behind it
  const facts = [];
  const ranked = [...notes.entries()].filter(([, v]) => v.n >= 3).sort((a, b) => A.difficulty(a[1]) - A.difficulty(b[1]));
  if (ranked.length >= 6) facts.push(`Fastest notes: ${ranked.slice(0, 3).map(([pc]) => A.pcLabel(pc)).join(', ')}. Hardest: ${ranked.slice(-3).reverse().map(([pc, v]) => `${A.pcLabel(pc)} (${sec(v.med)}, ${pctOf(v.first)} first try)`).join(', ')}.`);
  const sp = A.spelling(log);
  if (sp.naturals != null && sp.accidentals != null && Math.abs(sp.accidentals - sp.naturals) > 300) facts.push(`Sharps and flats take you ${sec(sp.accidentals)}, natural notes ${sec(sp.naturals)}.`);
  if (sp.sharp != null && sp.flat != null && Math.abs(sp.flat - sp.sharp) > 400) facts.push(`Written as a flat you take ${sec(sp.flat)}, written as a sharp ${sec(sp.sharp)}.`);
  const sr = [...strs.entries()].filter(([, v]) => v.n >= 5).sort((a, b) => a[1].med - b[1].med);
  if (sr.length >= 2 && sr[sr.length - 1][1].med - sr[0][1].med > 500) facts.push(`Slowest string: ${strName(sr[sr.length - 1][0])} (${sec(sr[sr.length - 1][1].med)}). Fastest: ${strName(sr[0][0])} (${sec(sr[0][1].med)}).`);
  const zr = [...zones.entries()].filter(([, v]) => v.n >= 5).sort((a, b) => a[1].med - b[1].med);
  if (zr.length >= 2 && zr[zr.length - 1][1].med - zr[0][1].med > 500) facts.push(`${A.ZONES[zr[zr.length - 1][0]][2]} is your slowest area at ${sec(zr[zr.length - 1][1].med)}, against ${sec(zr[0][1].med)} for ${A.ZONES[zr[0][0]][2].toLowerCase()}.`);
  const mx = A.mixups(log);
  if (mx.total >= 3) facts.push(`${mx.total} wrong ${mx.total === 1 ? 'note' : 'notes'} logged. ${pctOf(mx.kinds.fret / mx.total)} were one fret off, ${pctOf(mx.kinds.octave / mx.total)} the right note in the wrong octave.`);
  const imp = A.improving(log).filter(x => x.gain > 500).slice(0, 3);
  if (imp.length) facts.push(`Getting faster: ${imp.map(x => `${A.pcLabel(x.pc)} from ${sec(x.early)} to ${sec(x.now)}`).join(', ')}.`);

  const cell = c => (c ? `<td class="cell g-${c.grade}${c.n < 3 ? ' thin' : ''}" title="${c.n} ${c.n === 1 ? 'answer' : 'answers'}, ${pctOf(c.first)} first try">${(c.med / 1000).toFixed(1)}</td>` : '<td class="cell none">·</td>');
  const matrix = `<table class="matrix"><tr><th>Note</th>${T.STRING_LABELS.map(l => `<th class="c">${l}</th>`).join('')}<th class="c">All</th><th class="num">First try</th><th class="num">Answers</th></tr>
    ${[...Array(12).keys()].map(pc => {
      const n = notes.get(pc);
      return `<tr><td class="nm">${A.pcLabel(pc)}</td>${[0, 1, 2, 3, 4, 5].map(s => cell(cellMap.get(A.cellKey(pc, s)))).join('')}${n ? cell(n) : '<td class="cell none">·</td>'}<td class="num">${n ? pctOf(n.first) : ''}</td><td class="num">${n ? n.n : ''}</td></tr>`;
    }).join('')}
    <tr class="foot"><td class="nm">String</td>${[0, 1, 2, 3, 4, 5].map(s => cell(strs.get(s))).join('')}<td></td><td></td><td></td></tr></table>`;

  const weakest = [...cellMap.values()].sort((a, b) => A.difficulty(b) - A.difficulty(a)).filter(c => c.grade !== 'fast').slice(0, 8);

  return `<div class="analysis">
    <div class="stats four">
      <div class="stat"><div class="v">${sec(med)}</div><div class="k">median time to find a note, last ${recent.length} answers</div></div>
      <div class="stat"><div class="v">${pctOf(first)}</div><div class="k">found on the first try, same answers</div></div>
      <div class="stat"><div class="v">${pmNow ?? '·'}</div><div class="k">notes per minute, last ${Math.min(5, rs.length) || ''} rounds${pmPrev != null ? `, ${pmNow >= pmPrev ? 'up' : 'down'} from ${pmPrev}` : ''}</div></div>
      <div class="stat"><div class="v">${log.length}</div><div class="k">answers logged</div></div>
    </div>
    ${facts.length ? `<div class="section facts">${facts.map(f => `<p>${f}</p>`).join('')}</div>` : ''}
    ${weakest.length ? `<div class="section"><h3>Work on these</h3><div class="weak-row">${weakest.map(c => `<span class="wchip g-${c.grade}">${A.pcLabel(c.pc)} on ${strName(c.s)} <i>${sec(c.med)}</i></span>`).join('')}
      <button data-act="game-weak" class="primary">Play a round weighted to these</button></div></div>` : ''}
    <div class="section"><h3>Every note on every string</h3>
      <p class="muted sub">Median seconds over your last 8 answers for each note on each string. Hover a cell for answers and first-try rate.</p>
      ${matrix}</div>
    <div class="section"><h3>On the neck</h3>${heatBoard(cellMap)}</div>
    <div class="section"><h3>By area of the neck</h3><div class="stats four">${A.ZONES.map((z, i) => {
      const v = zones.get(i);
      return `<div class="stat"><div class="v ${v ? `t-${v.grade}` : ''}">${v ? sec(v.med) : '·'}</div><div class="k">${z[2]}${v ? `, ${pctOf(v.first)} first try, ${v.n} answers` : ', no answers yet'}</div></div>`;
    }).join('')}</div></div>
    <div class="section"><h3>Wrong notes</h3>
      ${mx.top.length ? `<table><tr><th>Asked for</th><th>You played</th><th>What happened</th><th class="num">Times</th></tr>
        ${mx.top.slice(0, 8).map(m => `<tr><td>${A.pcLabel(m.pc)}</td><td>${A.pcLabel(m.heard)}</td><td class="muted">${MIX[m.kind] || `${Math.abs(m.off)} frets off`}</td><td class="num">${m.n}</td></tr>`).join('')}</table>`
        : '<p class="empty">No wrong notes logged yet. They start counting from this version on.</p>'}
    </div>
    <div class="section"><h3>Notes per minute, by round</h3>${trendSvg(rs)}</div>
  </div>`;
}

// ---------- progress view ----------

function renderProgress() {
  const now = Date.now();
  const week = st.attempts.filter(a => now - a.t < 7 * 86400000);
  const mins = Math.round(week.reduce((a, b) => a + (b.secs || 0), 0) / 60);
  const dayKey = t => new Date(t).toDateString();
  const days = new Set(st.attempts.map(a => dayKey(a.t)));
  const strip = Array.from({ length: 14 }, (_, i) => days.has(dayKey(now - (13 - i) * 86400000)));
  const games = st.attempts.filter(a => a.family === 'notes');
  const bestPm = games.reduce((a, b) => Math.max(a, b.perMin || 0), 0);
  const vs = Store.variantStats(st).sort((a, b) => a.acc - b.acc);

  $('#main').innerHTML = `
    <div class="stats">
      <div class="stat"><div class="v">${mins} min</div><div class="k">practised in the last 7 days, ${week.length} ${week.length === 1 ? 'round' : 'rounds'}</div></div>
      <div class="stat"><div class="v">${strip.filter(Boolean).length} of 14</div><div class="k">days with practice</div><div class="days">${strip.map(on => `<span class="${on ? 'on' : ''}"></span>`).join('')}</div></div>
      <div class="stat"><div class="v">${bestPm || '·'}</div><div class="k">best notes per minute in the note game</div></div>
    </div>
    <div class="section"><h3>Drills, weakest first</h3>
      ${vs.length ? `<table><tr><th>Drill</th><th>Tries</th><th>Last 3 clean</th><th></th></tr>
        ${vs.map((v, i) => {
          const pct = Math.round(v.acc * 100);
          return `<tr><td>${v.label}</td><td class="num">${v.n}</td><td class="num"><span class="bar"><i class="${pct >= 90 ? '' : pct >= 70 ? 'mid' : 'low'}" style="width:${pct}%"></i></span>${pct}%</td><td><button data-vs="${i}">Practise</button></td></tr>`;
        }).join('')}</table>` : '<p class="empty">Nothing yet. Finished drills show up here with their clean-note rate.</p>'}
    </div>
    <div class="section"><h3>Note finding</h3>
      ${st.noteLog.length ? heatBoard(A.cells(st.noteLog)) : '<p class="empty">Play a note game round to fill this in.</p>'}
      <p style="margin-top:12px"><button data-view="game">Full note breakdown</button></p>
    </div>
    <div class="section"><h3>Recent</h3>
      ${st.attempts.length ? `<table>${st.attempts.slice(-12).reverse().map(a => `<tr><td>${a.title}</td><td class="num">${a.clean}/${a.total}</td><td class="num">${a.secs || 0} s</td><td class="num">${new Date(a.t).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</td></tr>`).join('')}</table>` : '<p class="empty">No rounds yet.</p>'}
    </div>
    <div class="danger"><button data-act="export">Export JSON</button><button data-act="reset">Reset progress</button></div>`;
  renderProgress.vs = vs;
}

// ---------- render + events ----------

function render() {
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.view === view));
  if (view === 'practice') renderPractice();
  else if (view === 'game') renderGame();
  else renderProgress();
}

function setBpm(v) {
  set.bpm = Math.max(30, Math.min(240, Math.round(v) || 70));
  Store.save(st);
  if (set.metro) { if (runner && !runner.done) restart(); else metro.start(set.bpm); }
  const el = $('#bpm');
  if (el) el.value = set.bpm;
}

document.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.view) {
    if (game && b.dataset.view !== 'game') endGame();
    view = b.dataset.view;
    return render();
  }
  if (b.dataset.fam) { fam = b.dataset.fam; st.builder.family = fam; Store.save(st); return render(); }
  if (b.dataset.label) { set.labels = b.dataset.label; Store.save(st); return renderDrill(); }
  if (b.dataset.sugg != null) {
    const s = suggCache[Number(b.dataset.sugg)];
    if (s.game) { view = 'game'; return render(); }
    return startDrill(s.config);
  }
  if (b.dataset.vs != null) { view = 'practice'; return startDrill({ ...renderProgress.vs[Number(b.dataset.vs)].config, key: 'any' }); }
  if (b.dataset.gstring != null) {
    const g = gameSettings();
    const s = Number(b.dataset.gstring);
    g.strings = g.strings.includes(s) ? g.strings.filter(x => x !== s) : [...g.strings, s].sort();
    Store.save(st);
    return render();
  }
  const act = b.dataset.act;
  if (!act) return;
  if (act === 'start') startDrill(builderConfig());
  else if (act === 'surprise') startDrill({ family: FAMILIES[Math.floor(Math.random() * FAMILIES.length)].id });
  else if (act === 'new') startDrill(lastCfg);
  else if (act === 'restart') restart();
  else if (act === 'skip') { if (runner && !runner.done) { runner.skip(nowT()); feedback = { text: '', cls: '' }; if (runner.done) finish(); renderDrill(); } }
  else if (act === 'back') { drill = runner = summary = null; listenFrom = 0; render(); }
  else if (act === 'bpm-') setBpm(set.bpm - 5);
  else if (act === 'bpm+') setBpm(set.bpm + 5);
  else if (act === 'game-start') startGame();
  else if (act === 'game-weak') { gameSettings().focus = 'weak'; Store.save(st); startGame(); }
  else if (act === 'game-stop') endGame();
  else if (act === 'export') {
    const blob = new Blob([JSON.stringify(st, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `guitar-trainer-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
  } else if (act === 'reset') {
    if (confirm('Delete all drill history and note times? Settings stay.')) { st.attempts = []; st.notes = {}; st.noteLog = []; Store.save(st); render(); }
  }
});

document.addEventListener('change', e => {
  const t = e.target;
  if (t.dataset.opt) {
    st.builder[fam] = { ...(st.builder[fam] || {}), [t.dataset.opt]: t.value };
    Store.save(st);
  } else if (t.dataset.set) {
    const k = t.dataset.set;
    set[k] = t.type === 'checkbox' ? t.checked : t.value;
    Store.save(st);
    if (k === 'metro') { if (set.metro) { if (runner && !runner.done) restart(); else metro.start(set.bpm); } else { metro.stop(); listenFrom = 0; grid = null; renderDrill(); } }
    if (k === 'hide') renderDrill();
    if (k === 'octaveFree' && runner) runner.octaveFree = set.octaveFree || !!drill.octaveFree;
    if (k === 'sub' && grid) grid.interval = metro.spb / Number(set.sub);
  } else if (t.id === 'bpm') setBpm(Number(t.value));
  else if (t.dataset.game) {
    const g = gameSettings();
    const k = t.dataset.game;
    g[k] = t.type === 'checkbox' ? t.checked : ['maxFret', 'secs'].includes(k) ? Number(t.value) : t.value;
    Store.save(st);
  }
});

document.addEventListener('keydown', e => {
  if (e.target.closest('input, select') || e.metaKey || e.ctrlKey || view !== 'practice' || !drill) return;
  const k = e.key.toLowerCase();
  if (k === 'n') startDrill(lastCfg);
  else if (k === 'r') restart();
  else if (k === 's' && runner && !runner.done) { runner.skip(nowT()); if (runner.done) finish(); renderDrill(); }
});

document.querySelector('[data-set="octaveFree"]').checked = set.octaveFree;
renderMic();
render();
requestAnimationFrame(tick);

// Test hook: trainer.play(midi) feeds a note as if the mic heard it.
window.trainer = {
  play(midi) { onNote({ midi, cents: 0, freq: T.midiToFreq(midi), t: nowT() }); },
  get state() { return { view, drill: drill && { title: drill.title, steps: drill.steps.length }, step: runner && runner.i, done: runner && runner.done, game: game && game.prompt && { pc: game.prompt.pc, s: game.prompt.s } }; },
  get expected() { const s = runner && !runner.done ? runner.step : null; return s ? (s.m ?? s.pcs) : null; },
};
