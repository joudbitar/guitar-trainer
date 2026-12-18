# guitar-trainer

Guitar drills in the browser that listen through your mic and mark every note.

I kept practicing triads and scale positions with no way to tell if I was hitting the right notes or just moving my fingers. This page names a drill, listens while you play it, and marks each note right or wrong as it hears it.

![A G# diminished triad drill on the G B e strings, two notes played and the third highlighted on the fretboard](docs/drill.png)

## How it works

You pick a drill, say minor triads on the G B e strings, and press the mic button. The fretboard shows the next note. You play it, the page hears the pitch, and the step turns green or counts a miss and waits. When the drill ends it saves how many steps were clean and how long it took, and Up next suggests the variants you keep getting wrong.

The drills follow the order I'm learning them in, and each family names the book it comes from:

- Triads and drop 2 seventh chords, with every inversion (Goodrick, Ted Greene)
- CAGED shapes and scale positions, including 3 notes per string (Bill Edwards, William Leavitt)
- Sequences and arpeggios inside one position
- Chord tones over ii V I and other progressions (Hal Galper)
- A note game that asks for a note on a string and tracks which notes you're slow on

There's also a metronome, and strummed chords are checked too.

## Run it locally

```
git clone https://github.com/joudbitar/guitar-trainer && cd guitar-trainer && python3 -m http.server 8000
```

Open http://localhost:8000 and allow the mic. Browsers only give mic access on localhost or https, so opening the file directly won't work.

## How it's built

Plain HTML, CSS and JavaScript modules with no build step and no dependencies.

- Single notes use the McLeod pitch method on 2048-sample frames, about 43 ms each. A note counts after the same pitch holds for 4 frames, and it only counts again after a new pick attack, so a ringing note isn't scored twice.
- Strummed chords use an 8192-sample FFT folded into 12 pitch classes. A chord passes when every chord tone is there and 60% of the energy sits on chord tones.
- The metronome clicks are filtered noise around 3 kHz, above the detector's 1.4 kHz ceiling, so the mic doesn't hear them as notes.
- Progress lives in localStorage. `node tests/run.mjs` runs synthetic plucks from E2 to E6 through the detector and checks 10,500 random drills for fret range and chord tones.

## What it doesn't do

- It hears pitch, not strings. A C4 on the B string passes for a C4 asked on the G string.
- Timing results include the mic and analysis delay, so the lean against the click is approximate.
- Progress stays in one browser. There's no account or sync.
