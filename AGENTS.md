# Guitar trainer

A static page at http://guitar-trainer.localhost that listens through the Mac mic, gives Joud guitar drills, and marks each note right or wrong. Built 2026-12-11. No build step, no dependencies. Wakeman serves the folder with `$WAKEMAN_STATIC` on port 4721 (5000 is taken by macOS AirPlay).

## Files

- `index.html`, `style.css`: the shell and the look.
- `js/theory.js`: notes, tuning, scales, chords, and the fretboard math (positions, stacked voicings, 3 notes per string, CAGED shapes).
- `js/pitch.js`: the McLeod pitch detector (`mpm`), `NoteTracker` that turns frames into note events, and `chroma` + `chordMatch` + `ChordTracker` for strummed chords.
- `js/drills.js`: one generator per drill family, plus `Runner`, which checks events against a drill.
- `js/audio.js`: mic input (echo cancel, noise suppression and AGC off), and the metronome.
- `js/fretboard.js`: the SVG fretboard. High e on top.
- `js/store.js`: progress in localStorage (`guitar-trainer-v1`) and `suggestions()` for the Up next cards.
- `js/analysis.js`: note-game analysis. Pure functions over `st.noteLog`, one entry per answer: note, string, fret, time, misses, the wrong notes heard, and whether the name was spelled flat. `migrate()` turns the old per-cell averages (`st.notes`) into log entries once.
- `js/app.js`: the UI. `window.trainer.play(midi)` feeds a fake note, for testing without a mic.
- `tests/run.mjs`: run `node tests/run.mjs`. Synthetic plucks through the detector across E2 to E6, chord chroma, the tracker, 10,500 random drills checked for fret range and chord tones, and a few known shapes.

## How listening works

1. An AnalyserNode gives 2048 samples (about 43 ms) every animation frame.
2. Frames under the sensitivity gate are ignored. The rest go to `mpm`, which returns a frequency and a clarity.
3. `NoteTracker` fires a note when the same pitch holds for 4 frames. The same pitch fires again only after a new pick attack or a near-silence, so a ringing note is not counted twice. Pitch within 70 cents of the last note stays that note, so vibrato does not flicker.
4. `Runner` compares the note to the current step. Exact MIDI pitch by default; "Any octave counts" relaxes it. Chord tone drills always accept any octave. A wrong note counts a miss and the step waits. A repeat of the previous step's note is ignored.
5. Strummed steps use chroma instead: an 8192-sample FFT folded into 12 pitch classes, matched when every chord tone is present and 60% of the energy is on chord tones.

The mic cannot tell which string a note was played on, only its pitch. A C4 on the B string fret 1 passes for a C4 asked on the G string fret 5.

Metronome clicks are noise bursts filtered around 2.5 to 3.4 kHz, above the detector's 1.4 kHz ceiling, so they do not register as notes. Headphones still help. Timing results report spread (consistency) and an approximate lean against the click; the lean includes mic and analysis delay.

## Drill families and why

Ordered as the curriculum. Each card in the app names one book to read.

- Triads on four string sets, three inversions, or all inversions up the neck (Goodrick, The Advancing Guitarist).
- Drop 2 seventh chords on D G B e and A D G B with each chord tone in the bass (Ted Greene, Chord Chemistry).
- CAGED chord shapes, major and minor (Bill Edwards, Fretboard Logic SE).
- Scales: five-fret positions and 3 notes per string for the modes, melodic and harmonic minor, pentatonics, minor pentatonic + 9, blues (Leavitt, A Modern Method for Guitar). A position is every scale note in a 5-fret window, with the window's top fret handed to the next string when it fits there. That reproduces the standard fingerings; the tests pin G major at frets 2 to 6 and A minor pentatonic box 1.
- Sequences: 3rds, 4ths, groups of 3 and 4 inside one position.
- Arpeggios: maj7, m7, 7, m7b5, maj9, m9, 9 in one position.
- Chord tones: roots, 3rds, 5ths, 7ths, or 3rd then 7th over ii V I, I vi ii V, IV iii ii I, IVmaj7 III7 vi7 v7 I7, and minor ii V i, inside a 5-fret window (Hal Galper, Forward Motion).
- Note game: a note name on a named string, or anywhere. Below the setup sits the breakdown: median time and first-try rate, plain facts (hardest notes, naturals vs sharps and flats, slowest string and fret area, what the wrong notes were, what is getting faster), a note by string grid, the neck heat map, and notes per minute by round. "Weak ones more often" weights prompts by `difficulty()` (median seconds, raised for misses). Grades: green under 2 s and 85% first try, amber under 4 s and 60%, red otherwise, each over the last 8 answers for that note on that string.

## Progress and Up next

Every finished drill is saved with its family, a key-free variant id (for example `triads/min/2/3`), clean steps out of total, seconds, and the config to replay it. Up next shows up to two variants under 85% clean over their last three tries, then the note game if it has not been played for two days, then the families that have gone longest without practice. Replays use a random key.

## Changing things

- New drill family: add a generator to `GENERATORS` in `drills.js`, add its entry with options to `FAMILIES` in `app.js`, add it to the family list in `tests/run.mjs`, and run the tests.
- The Spark 2 is a USB audio interface. If it is plugged in, pick it in the input menu next to the mic button for a clean signal. The amp's own Bluetooth tuner (`spark tuner on` in `~/hobby/spark`) is not wired in; the live strip already shows note and cents.
