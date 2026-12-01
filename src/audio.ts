// Optional sound, off by default: a two-note chime when an agent starts waiting for you or gets blocked,
// and a small procedural 8-bit loop ("radio"). Web Audio only; no files, no network. Browsers only let
// a page make sound after a click, so the audio context is created (or resumed) from the settings
// switch itself; if the panel's frame still forbids audio, everything here quietly does nothing.

type Ctx = AudioContext

let ctx: Ctx | null = null
let master: GainNode | null = null

function make(): Ctx | null {
  const Klass = (globalThis as { AudioContext?: new () => Ctx; webkitAudioContext?: new () => Ctx }).AudioContext ?? (globalThis as { webkitAudioContext?: new () => Ctx }).webkitAudioContext
  if (!Klass) return null
  try {
    const c = new Klass()
    master = c.createGain()
    master.gain.value = 0.5
    master.connect(c.destination)
    return c
  } catch {
    return null
  }
}

/** Call from a click handler: creates or resumes the audio context. Returns whether sound can play. */
export function unlock(): boolean {
  ctx ??= make()
  if (!ctx) return false
  if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined)
  return true
}

function tone(freq: number, start: number, length: number, type: OscillatorType, volume: number): void {
  if (!ctx || !master) return
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.type = type
  osc.frequency.value = freq
  const t0 = ctx.currentTime + start
  gain.gain.setValueAtTime(0, t0)
  gain.gain.linearRampToValueAtTime(volume, t0 + 0.01)
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + length)
  osc.connect(gain)
  gain.connect(master)
  osc.start(t0)
  osc.stop(t0 + length + 0.02)
}

export type ChimeKind = 'waiting' | 'blocked'

/** Waiting: a friendly rising pair. Blocked: a lower, falling pair. */
export function chime(kind: ChimeKind): void {
  if (!ctx || ctx.state !== 'running') return
  if (kind === 'waiting') {
    tone(659.25, 0, 0.16, 'triangle', 0.18)
    tone(880, 0.12, 0.24, 'triangle', 0.18)
  } else {
    tone(329.63, 0, 0.18, 'square', 0.1)
    tone(246.94, 0.14, 0.3, 'square', 0.1)
  }
}

// --- radio -------------------------------------------------------------------------------------------

/** A slow I-vi-IV-V loop in C major: bass note, then an arpeggio over it. Pure data, so it is testable. */
export const RADIO_CHORDS: number[][] = [
  [261.63, 329.63, 392.0],
  [220.0, 261.63, 329.63],
  [174.61, 220.0, 261.63],
  [196.0, 246.94, 293.66]
]
export const RADIO_STEP = 0.25 // seconds per eighth note

/** Notes for one bar: [frequency, start seconds, length seconds, type]. */
export function radioBar(chord: number[]): Array<[number, number, number, OscillatorType]> {
  const out: Array<[number, number, number, OscillatorType]> = [[chord[0] / 2, 0, RADIO_STEP * 4, 'triangle']]
  const order = [0, 1, 2, 1, 0, 1, 2, 1]
  order.forEach((n, i) => out.push([chord[n] * 2, i * RADIO_STEP, RADIO_STEP * 0.8, 'square']))
  return out
}

let radioTimer: ReturnType<typeof setInterval> | undefined
let radioBarIndex = 0
let radioNext = 0

function scheduleBars(): void {
  if (!ctx) return
  if (radioNext < ctx.currentTime) radioNext = ctx.currentTime + 0.05 // the panel was hidden: do not replay the missed bars
  // Keep about one second of music queued ahead.
  while (radioNext < ctx.currentTime + 1) {
    const bar = radioBar(RADIO_CHORDS[radioBarIndex % RADIO_CHORDS.length])
    for (const [freq, at, len, type] of bar) tone(freq, radioNext - ctx.currentTime + at, len, type, type === 'triangle' ? 0.12 : 0.035)
    radioNext += RADIO_STEP * 8
    radioBarIndex++
  }
}

export function setRadio(on: boolean): void {
  clearInterval(radioTimer)
  radioTimer = undefined
  if (!on || !ctx) return
  radioNext = ctx.currentTime + 0.05
  radioBarIndex = 0
  scheduleBars()
  radioTimer = setInterval(() => {
    if (document.hidden) return // no music for a panel nobody is looking at
    scheduleBars()
  }, 400)
}
