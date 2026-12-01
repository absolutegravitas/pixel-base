// Theme songs for the radio: small polyphonic 8-bit arrangements as plain data (tracks of note names and
// lengths in beats), so they can be tested without a browser. The Star Trek and Batman pieces are short,
// from-memory chiptune takes on those themes (approximate, not exact transcriptions), played with the
// owner's permission; the Christmas medley is traditional and in the public domain; the Wall Street piece
// is original.

export type Wave = 'square' | 'triangle' | 'sawtooth' | 'sine' | 'drums'

export interface Track {
  wave: Wave
  /** 0..1, kept small: several tracks play at once. */
  vol: number
  /** Space-separated "C#4:1.5" (note:beats), "R:2" (rest) or, for drums, "K:1" kick, "S:1" snare, "H:.5" hat. */
  notes: string
}

export interface Song {
  id: string
  title: string
  bpm: number
  tracks: Track[]
}

export interface NoteEvent {
  /** Hertz; 0 for a drum hit. */
  freq: number
  drum?: 'K' | 'S' | 'H'
  start: number
  beats: number
}

const SEMI: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }

/** MIDI number of a note name like "C4", "F#3" or "Bb2"; null when it is not one. */
export function midiOf(name: string): number | null {
  const m = /^([A-G])([#b]?)(-?\d)$/.exec(name)
  if (!m) return null
  return 12 * (Number(m[3]) + 1) + SEMI[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0)
}

export const hertz = (midi: number): number => 440 * Math.pow(2, (midi - 69) / 12)

/** Parses one track into events; returns the events and the track's length in beats. Throws on a bad token. */
export function parseTrack(track: Track): { events: NoteEvent[]; beats: number } {
  const events: NoteEvent[] = []
  let at = 0
  for (const tok of track.notes.trim().split(/\s+/)) {
    const [name, len] = tok.split(':')
    const beats = Number(len)
    if (!(beats > 0)) throw new Error(`bad length in "${tok}"`)
    if (name !== 'R') {
      if (track.wave === 'drums') {
        if (name !== 'K' && name !== 'S' && name !== 'H') throw new Error(`bad drum "${tok}"`)
        events.push({ freq: 0, drum: name, start: at, beats })
      } else {
        const midi = midiOf(name)
        if (midi === null) throw new Error(`bad note "${tok}"`)
        events.push({ freq: hertz(midi), start: at, beats })
      }
    }
    at += beats
  }
  return { events, beats: at }
}

/** Length of a song's loop in beats (every track must agree; see songs.test.ts). */
export function songBeats(song: Song): number {
  return parseTrack(song.tracks[0]).beats
}

// --- helpers to write the arrangements --------------------------------------------------------------

const rep = (s: string, n: number): string => Array.from({ length: n }, () => s).join(' ')

/** Eighth-note arpeggios: for each bar a chord (note names) and a pattern of chord indices. */
function arp(bars: string[][], pattern: number[], step = 0.5): string {
  return bars.map((chord) => pattern.map((i) => `${chord[i % chord.length]}:${step}`).join(' ')).join(' ')
}

/** One long note per bar. */
function held(notes: string[], beats: number): string {
  return notes.map((n) => `${n}:${beats}`).join(' ')
}

// --- Star Trek, original series: a rising brass fanfare, then the sweeping tune ------------------------

const TOS_CHORDS: string[][] = [
  ['C4', 'E4', 'G4'], ['C4', 'E4', 'G4'], ['A3', 'C4', 'E4'], ['F3', 'A3', 'C4'],
  ['C4', 'E4', 'G4'], ['G3', 'B3', 'D4'], ['A3', 'C4', 'E4'], ['C4', 'E4', 'G4'],
  ['D4', 'F4', 'A4'], ['G3', 'B3', 'D4'], ['E4', 'G4', 'B4'], ['A3', 'C4', 'E4'],
  ['C4', 'E4', 'G4'], ['F3', 'A3', 'C4'], ['C4', 'E4', 'G4'], ['C4', 'E4', 'G4']
]

const TOS: Song = {
  id: 'tos',
  title: 'Star Trek: TOS (chiptune fanfare)',
  bpm: 108,
  tracks: [
    {
      wave: 'square',
      vol: 0.05,
      notes: [
        'G4:.5 R:.5 C5:.5 R:.5 E5:1 G5:1', 'C6:2.5 R:1.5',
        'E5:1 B5:2 A5:1', 'G5:1.5 E5:.5 D5:1 E5:1',
        'C5:1 G5:2 F5:1', 'E5:1.5 C5:.5 B4:1 C5:1',
        'A4:1 E5:2 D5:1', 'C5:3 R:1',
        'D5:1 A5:2 G5:1', 'F5:1.5 D5:.5 C5:1 D5:1',
        'B4:1 F5:2 E5:1', 'D5:1.5 B4:.5 A4:1 B4:1',
        'G4:.5 C5:.5 E5:.5 G5:.5 C6:1 G5:1', 'A5:1.5 F5:.5 E5:1 D5:1',
        'C5:1 E5:1 G5:1 C6:1', 'C6:3 R:1'
      ].join(' ')
    },
    {
      // a second voice a third below, entering with the tune
      wave: 'triangle',
      vol: 0.07,
      notes: [
        'R:4', 'R:4',
        'C5:1 G5:2 F5:1', 'E5:1.5 C5:.5 B4:1 C5:1',
        'A4:1 E5:2 D5:1', 'C5:1.5 A4:.5 G4:1 A4:1',
        'F4:1 C5:2 B4:1', 'G4:3 R:1',
        'B4:1 F5:2 E5:1', 'D5:1.5 B4:.5 A4:1 B4:1',
        'G4:1 D5:2 C5:1', 'B4:1.5 G4:.5 F4:1 G4:1',
        'R:4', 'F5:1.5 D5:.5 C5:1 B4:1',
        'G4:1 C5:1 E5:1 G5:1', 'E5:3 R:1'
      ].join(' ')
    },
    { wave: 'square', vol: 0.025, notes: arp(TOS_CHORDS, [0, 1, 2, 1, 0, 1, 2, 1]) },
    {
      wave: 'triangle',
      vol: 0.13,
      notes: held(['C2', 'C2', 'A1', 'F1', 'C2', 'G1', 'A1', 'C2', 'D2', 'G1', 'E2', 'A1', 'C2', 'F1', 'C2', 'C2'], 4)
    },
    { wave: 'drums', vol: 0.12, notes: ['R:8', rep('K:1 H:.5 H:.5 S:1 H:.5 H:.5', 14)].join(' ') }
  ]
}

// --- Star Trek, The Next Generation: slower and more hymn-like -------------------------------------------

const TNG_CHORDS: string[][] = [
  ['D4', 'F#4', 'A4'], ['D4', 'F#4', 'A4'], ['G3', 'B3', 'D4'], ['A3', 'C#4', 'E4'],
  ['D4', 'F#4', 'A4'], ['B3', 'D4', 'F#4'], ['G3', 'B3', 'D4'], ['D4', 'F#4', 'A4'],
  ['D4', 'F#4', 'A4'], ['E4', 'G4', 'B4'], ['G3', 'B3', 'D4'], ['A3', 'C#4', 'E4'],
  ['D4', 'F#4', 'A4'], ['B3', 'D4', 'F#4'], ['A3', 'C#4', 'E4'], ['D4', 'F#4', 'A4']
]

const TNG: Song = {
  id: 'tng',
  title: 'Star Trek: TNG (chiptune hymn)',
  bpm: 66,
  tracks: [
    {
      wave: 'square',
      vol: 0.045,
      notes: [
        'A4:1.5 D5:.5 F#5:2', 'A5:3 R:1',
        'G5:1 F#5:1 E5:1 D5:1', 'E5:3 R:1',
        'F#5:1.5 E5:.5 D5:2', 'B4:1 D5:1 A4:2',
        'G4:1 B4:1 D5:1 E5:1', 'D5:3 R:1',
        'F#5:2 A5:2', 'B5:1.5 A5:.5 F#5:2',
        'G5:1 F#5:1 E5:1 D5:1', 'E5:2 A4:2',
        'F#5:1 G5:1 A5:1 B5:1', 'A5:2 F#5:2',
        'E5:1 D5:1 C#5:1 B4:1', 'D5:4'
      ].join(' ')
    },
    {
      wave: 'triangle',
      vol: 0.08,
      notes: [
        'R:4', 'R:4',
        'B4:1 A4:1 G4:1 F#4:1', 'G4:3 R:1',
        'A4:1.5 G4:.5 F#4:2', 'G4:1 B4:1 F#4:2',
        'D4:1 G4:1 B4:1 C#5:1', 'A4:3 R:1',
        'A4:2 C#5:2', 'D5:1.5 C#5:.5 A4:2',
        'B4:1 A4:1 G4:1 F#4:1', 'G4:2 E4:2',
        'A4:1 B4:1 C#5:1 D5:1', 'C#5:2 A4:2',
        'G4:1 F#4:1 E4:1 D4:1', 'F#4:4'
      ].join(' ')
    },
    { wave: 'sine', vol: 0.05, notes: arp(TNG_CHORDS, [0, 2, 1, 2, 0, 2, 1, 2]) },
    {
      wave: 'triangle',
      vol: 0.14,
      notes: held(['D2', 'D2', 'G1', 'A1', 'D2', 'B1', 'G1', 'D2', 'D2', 'E2', 'G1', 'A1', 'D2', 'B1', 'A1', 'D2'], 4)
    },
    // soft timpani at the ends of the two phrases
    { wave: 'drums', vol: 0.1, notes: ['R:28 K:1 R:1 K:1 R:1', 'R:28 K:1 K:.5 K:.5 K:1 R:1'].join(' ') }
  ]
}

// --- The Dark Knight: a low drone, a two-note motif and a rising ostinato -----------------------------------

const BAT_BASS = ['D2', 'D2', 'D2', 'D2', 'Bb1', 'Bb1', 'C2', 'A1', 'D2', 'D2', 'Bb1', 'C2', 'D2', 'A1', 'D2', 'D2']

const BAT_OSTINATO = ['D3 A3 D4 F4', 'D3 A3 D4 F4', 'Bb2 F3 Bb3 D4', 'C3 G3 C4 E4']

const BATMAN: Song = {
  id: 'batman',
  title: 'The Dark Knight (chiptune)',
  bpm: 80,
  tracks: [
    {
      wave: 'square',
      vol: 0.05,
      notes: [
        'R:2 D4:1 F4:1', 'R:2 D4:1 F4:1', 'R:2 E4:1 G4:1', 'A4:4',
        'D5:1 F5:1 E5:1 D5:1', 'C5:1 D5:1 Bb4:2', 'C5:1 E5:1 D5:1 C5:1', 'A4:4',
        'D5:1 F5:1 A5:1 G5:1', 'F5:1 E5:1 D5:2', 'E5:1 G5:1 F5:1 E5:1', 'D5:2 A4:2',
        'D5:1 F5:1 E5:1 D5:1', 'C5:1 D5:1 Bb4:2', 'A4:2 C5:2', 'D5:4'
      ].join(' ')
    },
    {
      // the ostinato: sixteenths that begin under the motif's answer and build
      wave: 'square',
      vol: 0.028,
      notes: ['R:16', ...Array.from({ length: 12 }, (_, i) => rep(BAT_OSTINATO[i % 4].split(' ').map((n) => `${n}:.25`).join(' '), 4))].join(' ')
    },
    { wave: 'triangle', vol: 0.15, notes: held(BAT_BASS, 4) },
    { wave: 'sawtooth', vol: 0.02, notes: ['R:16', ...Array.from({ length: 12 }, (_, i) => ['A3:4', 'A3:4', 'F3:4', 'G3:4'][i % 4])].join(' ') },
    { wave: 'drums', vol: 0.14, notes: ['R:16', rep('K:1 R:1 K:.5 K:.5 S:1', 12)].join(' ') }
  ]
}

// --- Xmas: two traditional carols as one medley ------------------------------------------------------------

const JINGLE_CHORDS: string[][] = [['C4', 'E4', 'G4'], ['C4', 'E4', 'G4'], ['F3', 'A3', 'C4'], ['C4', 'E4', 'G4'], ['F3', 'A3', 'C4'], ['C4', 'E4', 'G4'], ['G3', 'B3', 'D4'], ['G3', 'B3', 'D4']]
const WISH_CHORDS: string[][] = [['G3', 'B3', 'D4'], ['G3', 'B3', 'D4'], ['E3', 'G3', 'B3'], ['C4', 'E4', 'G4'], ['D4', 'F#4', 'A4'], ['G3', 'B3', 'D4'], ['C4', 'E4', 'G4'], ['D4', 'F#4', 'A4'], ['G3', 'B3', 'D4']]

const XMAS: Song = {
  id: 'xmas',
  title: 'Xmas medley (Jingle Bells / We Wish You a Merry Christmas)',
  bpm: 132,
  tracks: [
    {
      wave: 'square',
      vol: 0.05,
      notes: [
        // Jingle Bells (chorus), 8 bars of 4 = 32 beats
        'E4:1 E4:1 E4:2', 'E4:1 E4:1 E4:2', 'E4:1 G4:1 C4:1.5 D4:.5', 'E4:4',
        'F4:1 F4:1 F4:1.5 F4:.5', 'F4:1 E4:1 E4:1 E4:.5 E4:.5', 'E4:1 D4:1 D4:1 E4:1', 'D4:2 G4:2',
        // We Wish You a Merry Christmas, 27 beats
        'D4:1 G4:1 G4:.5 A4:.5 G4:.5 F#4:.5 E4:1 E4:1 E4:1 A4:1 A4:.5 B4:.5 A4:.5 G4:.5 F#4:1 D4:1 D4:1',
        'B4:1 B4:.5 C5:.5 B4:.5 A4:.5 G4:1 E4:1 D4:.5 D4:.5 E4:1 A4:1 F#4:1 G4:3 R:2'
      ].join(' ')
    },
    { wave: 'triangle', vol: 0.06, notes: [arp(JINGLE_CHORDS, [0, 1, 2, 1, 0, 1, 2, 1]), arp(WISH_CHORDS, [0, 1, 2, 1, 2, 1], 0.5)].join(' ') },
    {
      wave: 'triangle',
      vol: 0.12,
      notes: [held(['C2', 'C2', 'F2', 'C2', 'F2', 'C2', 'G1', 'G1'], 4), held(['G1', 'G1', 'E2', 'C2', 'D2', 'G1', 'C2', 'D2', 'G1'], 3)].join(' ')
    },
    {
      // sleigh bells: a high twinkle on every beat
      wave: 'square',
      vol: 0.012,
      notes: rep('C7:.5 G6:.5', 59)
    },
    { wave: 'drums', vol: 0.06, notes: [rep('K:1 H:1 S:1 H:1', 8), rep('K:1 H:1 H:1', 9)].join(' ') }
  ]
}

// --- Wall Street: an original driving minor-key pulse with ticker blips ------------------------------------------

const WS_ROOTS = ['A', 'A', 'F', 'G']

function wsBass(): string {
  const out: string[] = []
  for (let bar = 0; bar < 16; bar++) {
    const r = WS_ROOTS[bar % 4]
    const lo = `${r}2`
    const hi = `${r}3`
    out.push([lo, lo, hi, lo, lo, hi, lo, hi].map((n) => `${n}:.5`).join(' '))
  }
  return out.join(' ')
}

const WALLST: Song = {
  id: 'wallstreet',
  title: 'Closing Bell (original)',
  bpm: 126,
  tracks: [
    {
      wave: 'square',
      vol: 0.045,
      notes: [
        'E5:.5 R:.5 E5:.5 R:.5 C5:1 D5:1', 'E5:.5 R:.5 E5:.5 R:.5 A5:1 G5:1', 'A4:.5 R:.5 C5:.5 R:.5 F5:1 E5:1', 'D5:1 B4:1 G4:2',
        'E5:.5 R:.5 E5:.5 R:.5 C5:1 D5:1', 'E5:.5 R:.5 G5:.5 R:.5 A5:1 C6:1', 'F5:.5 R:.5 F5:.5 R:.5 E5:1 D5:1', 'E5:3 R:1',
        'A5:1 E5:1 A5:1 E5:1', 'G5:1 D5:1 G5:1 D5:1', 'F5:1 C5:1 F5:1 A5:1', 'G5:2 B5:2',
        'A5:.5 R:.5 A5:.5 R:.5 E5:1 C5:1', 'G5:.5 R:.5 G5:.5 R:.5 D5:1 B4:1', 'F5:1 A5:1 C6:1 A5:1', 'A5:4'
      ].join(' ')
    },
    { wave: 'triangle', vol: 0.12, notes: wsBass() },
    {
      // the ticker: quick high blips that scroll along
      wave: 'square',
      vol: 0.014,
      notes: Array.from({ length: 16 }, (_, b) => (b % 2 === 0 ? rep('E6:.25 R:.25 A6:.25 R:.25 E6:.25 E6:.25 R:.25 C7:.25', 2) : rep('A6:.25 E6:.25 R:.25 E6:.25 C7:.25 R:.25 A6:.25 R:.25', 2))).join(' ')
    },
    { wave: 'drums', vol: 0.13, notes: rep('K:1 H:.5 H:.5 S:1 H:.5 K:.5', 16) }
  ]
}

export const SONGS: Song[] = [TOS, TNG, BATMAN, XMAS, WALLST]

/** The song a theme plays on the radio, or null for the default loop. */
export function songFor(themeId: string): Song | null {
  return SONGS.find((s) => s.id === themeId) ?? null
}
