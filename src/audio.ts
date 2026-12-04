// Optional sound, off by default: a two-note chime when an agent starts waiting for you or gets blocked,
// and a small procedural 8-bit loop ("radio"). Web Audio only; no files, no network. Browsers only let
// a page make sound after a click, so the audio context is created (or resumed) from the settings
// switch itself; if the panel's frame still forbids audio, everything here quietly does nothing.

import { parseTrack, songBeats, songFor } from './songs'
import type { Song, Track } from './songs'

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

function tone(freq: number, start: number, length: number, type: OscillatorType, volume: number, out: AudioNode | null = master): void {
  if (!ctx || !out) return
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.type = type
  osc.frequency.value = freq
  const t0 = ctx.currentTime + start
  gain.gain.setValueAtTime(0, t0)
  gain.gain.linearRampToValueAtTime(volume, t0 + 0.01)
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + length)
  osc.connect(gain)
  gain.connect(out)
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
// Every radio note is queued into this bus, not straight into master. Notes are scheduled up to a
// second ahead (a whole theme-song pass at once), so stopping the timer alone leaves them playing;
// disconnecting the bus silences them at once.
let radioOut: GainNode | null = null

let song: Song | null = null
let songEvents: Array<{ track: Track; freq: number; drum?: 'K' | 'S' | 'H'; start: number; beats: number }> = []
let songLoop = 0

let noiseBuf: AudioBuffer | null = null

function noise(start: number, length: number, volume: number, highpass: number, out: AudioNode | null = master): void {
  if (!ctx || !out) return
  if (!noiseBuf) {
    noiseBuf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.3), ctx.sampleRate)
    const d = noiseBuf.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  }
  const src = ctx.createBufferSource()
  src.buffer = noiseBuf
  const filter = ctx.createBiquadFilter()
  filter.type = 'highpass'
  filter.frequency.value = highpass
  const gain = ctx.createGain()
  const t0 = ctx.currentTime + start
  gain.gain.setValueAtTime(volume, t0)
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + length)
  src.connect(filter)
  filter.connect(gain)
  gain.connect(out)
  src.start(t0)
  src.stop(t0 + length + 0.02)
}

function kick(start: number, volume: number, out: AudioNode | null = master): void {
  if (!ctx || !out) return
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.type = 'sine'
  const t0 = ctx.currentTime + start
  osc.frequency.setValueAtTime(160, t0)
  osc.frequency.exponentialRampToValueAtTime(40, t0 + 0.12)
  gain.gain.setValueAtTime(volume * 2, t0)
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.16)
  osc.connect(gain)
  gain.connect(out)
  osc.start(t0)
  osc.stop(t0 + 0.2)
}

/** Queues one pass of the current song starting at radioNext. */
function scheduleSong(): void {
  if (!ctx || !song) return
  const beat = 60 / song.bpm
  for (const e of songEvents) {
    const at = radioNext - ctx.currentTime + e.start * beat
    if (e.drum === 'K') kick(at, e.track.vol, radioOut)
    else if (e.drum === 'S') noise(at, 0.12, e.track.vol * 1.4, 1200, radioOut)
    else if (e.drum === 'H') noise(at, 0.04, e.track.vol * 0.7, 6000, radioOut)
    else if (e.freq > 0) tone(e.freq, at, Math.max(0.05, e.beats * beat * 0.92), e.track.wave as OscillatorType, e.track.vol, radioOut)
  }
  radioNext += songLoop * beat
}

function scheduleBars(): void {
  if (!ctx) return
  if (radioNext < ctx.currentTime) radioNext = ctx.currentTime + 0.05 // the panel was hidden: do not replay the missed bars
  if (song) {
    // A theme song: queue a whole pass whenever less than 1.5 s is left.
    while (radioNext < ctx.currentTime + 1.5) scheduleSong()
    return
  }
  // The default loop: keep about one second of music queued ahead.
  while (radioNext < ctx.currentTime + 1) {
    const bar = radioBar(RADIO_CHORDS[radioBarIndex % RADIO_CHORDS.length])
    for (const [freq, at, len, type] of bar) tone(freq, radioNext - ctx.currentTime + at, len, type, type === 'triangle' ? 0.12 : 0.035, radioOut)
    radioNext += RADIO_STEP * 8
    radioBarIndex++
  }
}

/** True while a radio is scheduled (it may still be waiting for the browser to allow sound). */
export function isRadioOn(): boolean {
  return radioTimer !== undefined
}

/**
 * Starts the radio from a click or key press: creates or resumes the audio context and only starts the
 * music once the browser really allows sound, so a blocked first attempt can simply be retried.
 */
export function startRadioFromGesture(themeId: string): void {
  if (!unlock() || !ctx) return
  void ctx
    .resume()
    .then(() => {
      if (ctx && ctx.state === 'running' && !isRadioOn()) setRadio(true, themeId)
    })
    .catch(() => undefined)
}

/** Starts or stops the radio. The theme picks the song (Star Trek, Batman, Xmas and Wall Street have their own). */
export function setRadio(on: boolean, themeId = ''): void {
  clearInterval(radioTimer)
  radioTimer = undefined
  // Cut off what is already queued: the old bus goes silent now, whatever was scheduled on it.
  radioOut?.disconnect()
  radioOut = null
  song = songFor(themeId)
  songEvents = []
  if (song) {
    songLoop = songBeats(song)
    for (const track of song.tracks) for (const e of parseTrack(track).events) songEvents.push({ track, ...e })
  }
  if (!on || !ctx || !master) return
  radioOut = ctx.createGain()
  radioOut.connect(master)
  radioNext = ctx.currentTime + 0.05
  radioBarIndex = 0
  scheduleBars()
  radioTimer = setInterval(() => {
    if (document.hidden) return // no music for a panel nobody is looking at
    scheduleBars()
  }, 400)
}
