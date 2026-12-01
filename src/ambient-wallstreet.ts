// Wall Street ambient events: things that happen on the trading floor that no agent caused. Every 20-60 s
// (a few seconds with ?events=fast; ?event=<name> forces one shortly after load) one of five events runs:
//   crash    lights flicker, boards turn red, a red wash, panicking traders, paper rain, slow recovery
//   bubble   green and gold, a chart climbing, ticker-tape surge, traders cheer, then POP and a white flash
//   flicker  a blown fuse: strobing lights, sometimes a loud ZZT spark
//   ipo      a suited visitor walks in, rings the opening bell (DING), confetti and a ticker banner, leaves
//   flood    20-40 non-agent traders rush the floor shouting orders, then suddenly disband, paper everywhere
// The simulation runs on office grid coordinates (the trading floor is gx 0..11, gy 0..8) and is mapped onto
// the tower cutaway's trading floor for that view. The scheduling, timing curves and walking are pure
// functions/classes (no DOM) so they can be unit tested; drawing lives at the bottom.

import { makeActor } from './ambient'
import type { Actor, Ambient, AmbientEnv } from './ambient'
import { drawPixelText, fillFloorRect, fillPoly, fillWallX, fillWallY, project, rng, textWidth } from './gfx'
import { LOOKS } from './character'
import type { Look, Mood } from './character'
import type { Cutaway } from './cutaway'

type Ctx = CanvasRenderingContext2D

// =============================================================================================
// Pure logic
// =============================================================================================

export type EventKind = 'crash' | 'bubble' | 'flicker' | 'ipo' | 'flood'

export const KINDS: EventKind[] = ['crash', 'bubble', 'flicker', 'ipo', 'flood']
const WEIGHTS: Record<EventKind, number> = { crash: 2, bubble: 2, flicker: 3, ipo: 2, flood: 2 }
/** Nominal length in seconds (the flood and the IPO extend themselves until everybody has left). */
export const DURATION: Record<EventKind, number> = { crash: 15.5, bubble: 17, flicker: 3.8, ipo: 24, flood: 22 }
export const BUBBLE_POP = 11
export const FLOOD_DISBAND = 13.5

/** Picks the next event, never the same one twice in a row. */
export function pickKind(rand: () => number, last: EventKind | null): EventKind {
  const pool = KINDS.filter((k) => k !== last)
  let total = 0
  for (const k of pool) total += WEIGHTS[k]
  let r = rand() * total
  for (const k of pool) {
    r -= WEIGHTS[k]
    if (r < 0) return k
  }
  return pool[pool.length - 1]
}

/** Seconds of quiet before the next event: 20..60 normally, 3..8 in fast mode. */
export function nextDelay(rand: () => number, fast: boolean): number {
  return fast ? 3 + rand() * 5 : 20 + rand() * 40
}

/** Decides when events start. update() returns the kind that just started, if any. */
export class Scheduler {
  wait: number
  kind: EventKind | null = null
  t = 0
  last: EventKind | null = null
  private forced: EventKind | null

  constructor(
    private readonly rand: () => number,
    private readonly fast = false,
    force: EventKind | null = null
  ) {
    this.forced = force
    this.wait = force ? 1.2 : fast ? 2 + rand() * 3 : 6 + rand() * 14
  }

  update(dt: number): EventKind | null {
    if (this.kind) {
      this.t += dt
      return null
    }
    this.wait -= dt
    if (this.wait > 0) return null
    const k = this.forced ?? pickKind(this.rand, this.last)
    this.forced = null
    this.kind = k
    this.t = 0
    this.last = k
    return k
  }

  /** Called by the owner when the running event has completely finished. */
  finish(): void {
    this.kind = null
    this.wait = nextDelay(this.rand, this.fast)
  }
}

export function kindFromName(name: string | null | undefined): EventKind | null {
  return name && (KINDS as string[]).includes(name) ? (name as EventKind) : null
}

/** 0..1 how deep the crash is: falls in 0.8 s, bottoms out until 7 s, then recovers slowly until 14 s. */
export function crashLevel(t: number): number {
  if (t <= 0) return 0
  if (t < 0.8) return t / 0.8
  if (t < 7) return 1
  if (t < 14) return 1 - (t - 7) / 7
  return 0
}

/** 0..1 how inflated the bubble is: swells over 2.5 s and holds until the pop. */
export function bubbleLevel(t: number): number {
  if (t <= 0 || t >= BUBBLE_POP) return 0
  return Math.min(1, t / 2.5)
}

/** The white flash of the pop: 1 at the instant, gone 1.2 s later. */
export function popFlash(t: number): number {
  if (t < BUBBLE_POP || t > BUBBLE_POP + 1.2) return 0
  return 1 - (t - BUBBLE_POP) / 1.2
}

export interface Pulse {
  t0: number
  t1: number
  dim: number
}

/** A burst of random dark pulses between 0.2 s and about `span` s (a blown fuse). */
export function makeFlicker(rand: () => number, span = 3.2): Pulse[] {
  const out: Pulse[] = []
  let t = 0.2
  const n = 5 + Math.floor(rand() * 5)
  for (let i = 0; i < n && t < span; i++) {
    t += 0.08 + rand() * 0.4
    if (t >= span - 0.05) break
    const len = 0.05 + rand() * 0.22
    out.push({ t0: t, t1: Math.min(span, t + len), dim: 0.35 + rand() * 0.5 })
    t += len
  }
  return out
}

/** How dark the lights are at time t (0 = normal). */
export function flickerDim(pulses: Pulse[], t: number): number {
  for (const p of pulses) if (t >= p.t0 && t < p.t1) return p.dim
  return 0
}

export interface Lighting {
  dim: number
  red: number
  green: number
  gold: number
  white: number
  boardRed: number
  boardGreen: number
}

const NO_LIGHT: Lighting = { dim: 0, red: 0, green: 0, gold: 0, white: 0, boardRed: 0, boardGreen: 0 }

/** The scene tint for an event at time t. */
export function lighting(kind: EventKind | null, t: number, pulses: Pulse[]): Lighting {
  if (kind === 'crash') {
    const L = crashLevel(t)
    const blink = t < 9 ? 0.8 + 0.2 * Math.sin(t * 13) : 1
    return { ...NO_LIGHT, dim: flickerDim(pulses, t), red: 0.32 * L, boardRed: 0.62 * L * blink }
  }
  if (kind === 'bubble') {
    const g = bubbleLevel(t)
    const after = t >= BUBBLE_POP ? Math.max(0, 1 - (t - BUBBLE_POP) / 1.5) : 0
    return { ...NO_LIGHT, green: 0.12 * g, gold: 0.14 * g, boardGreen: 0.6 * Math.max(g, after * 0.5), white: popFlash(t), dim: t > BUBBLE_POP && t < BUBBLE_POP + 0.5 ? 0.18 : 0 }
  }
  if (kind === 'flicker') return { ...NO_LIGHT, dim: flickerDim(pulses, t) }
  return NO_LIGHT
}

// --- the floor: free cells and walking ---------------------------------------------------------

export interface Pt2 {
  gx: number
  gy: number
}

/** The dev room (trading floor) is gx 0..11, gy 0..8 with desks at gx 1.5/4.9/8.3, gy 2.5/5.5. */
export const FLOOR_W = 11
export const FLOOR_D = 8
const AISLES: Array<[number, number]> = [[0.3, 1.3], [3.55, 4.75], [6.95, 8.2], [10.45, 10.85]]
const CORRIDORS: Array<[number, number]> = [[0.4, 1.7], [3.8, 4.7], [6.8, 7.7]]
const AISLE_X = [0.8, 4.15, 7.6, 10.65]
/** The doors in the partition at gy = 8 (centres). */
export const DOOR_X = [4, 9]
const ENTRY_Y = 9.2
const LANE_Y = 7.4

/** True when a trader can stand there without being inside a desk, its chair or the bull. */
export function isFreeCell(gx: number, gy: number): boolean {
  if (gx < 0.3 || gx > 10.85 || gy < 0.3 || gy > 7.8) return false
  if (gx > 9.4 && gy < 1.5) return false // the bull
  return AISLES.some(([a, b]) => gx >= a && gx <= b) || CORRIDORS.some(([a, b]) => gy >= a && gy <= b)
}

/** A random free cell at least `gap` tiles from every taken one (relaxes the gap when the floor is full). */
export function pickFreeCell(rand: () => number, taken: Pt2[], gap = 0.6): Pt2 {
  let g = gap
  for (let tries = 0; ; tries++) {
    if (tries % 30 === 29) g *= 0.7
    const gx = 0.3 + rand() * 10.5
    const gy = 0.3 + rand() * 7.5
    if (!isFreeCell(gx, gy)) continue
    if (taken.every((p) => Math.hypot(p.gx - gx, p.gy - gy) >= g) || tries > 400) return { gx, gy }
  }
}

/** A route from outside a door to a target cell that keeps to the aisles (never crosses a desk). */
export function routeIn(doorGx: number, target: Pt2): Pt2[] {
  let aisle = AISLE_X[0]
  for (const a of AISLE_X) if (Math.abs(a - target.gx) < Math.abs(aisle - target.gx)) aisle = a
  const pts: Pt2[] = [
    { gx: doorGx, gy: ENTRY_Y },
    { gx: doorGx, gy: LANE_Y },
    { gx: aisle, gy: LANE_Y },
    { gx: aisle, gy: target.gy },
    target
  ]
  return pts.filter((p, i) => i === 0 || Math.hypot(p.gx - pts[i - 1].gx, p.gy - pts[i - 1].gy) > 0.01)
}

/** Walks a polyline at a constant speed (tiles per second). */
export class Walker {
  gx: number
  gy: number
  i = 1
  /** Last movement direction in grid units. */
  dx = 0
  dy = 1
  constructor(
    readonly path: Pt2[],
    public speed: number
  ) {
    this.gx = path[0].gx
    this.gy = path[0].gy
  }

  get done(): boolean {
    return this.i >= this.path.length
  }

  /** Advances by dt seconds; returns true while still moving. */
  step(dt: number): boolean {
    let left = this.speed * dt
    while (left > 0 && this.i < this.path.length) {
      const p = this.path[this.i]
      const dx = p.gx - this.gx
      const dy = p.gy - this.gy
      const d = Math.hypot(dx, dy)
      if (d > 0.0001) {
        this.dx = dx / d
        this.dy = dy / d
      }
      if (d <= left) {
        this.gx = p.gx
        this.gy = p.gy
        left -= d
        this.i++
      } else {
        this.gx += this.dx * left
        this.gy += this.dy * left
        left = 0
      }
    }
    return this.i < this.path.length
  }
}

/** Sprite view and flip for a walking direction in grid units (screen x = gx - gy, screen y = gx + gy). */
export function facing(dx: number, dy: number): { view: 'front' | 'back'; flip: boolean } {
  return { view: dx + dy > 0 ? 'front' : 'back', flip: dx - dy < 0 }
}

// =============================================================================================
// Looks
// =============================================================================================

const JACKETS = ['#d6c04a', '#86b2de', '#c9c2ae', '#e0764a', '#7fd08a', '#d98ac0']
const TICKERS = ['PXBS', 'ORCA', 'MOON', 'BULL', 'PIXL', 'HODL', 'TOWR']

/** A floor trader like the theme's uniform, with a wider palette of jackets. */
function traderLook(i: number, rand: () => number): Look {
  const base = LOOKS[Math.floor(rand() * LOOKS.length)]
  return {
    ...base,
    jacket: JACKETS[i % JACKETS.length],
    accent: '#c0392b',
    pants: '#2a2f3c',
    shoes: '#1d2230',
    outfit: 'trader',
    accessory: base.accessory === 'glasses' || base.accessory === 'headset' ? base.accessory : 'none',
    hat: undefined
  }
}

function suitLook(rand: () => number): Look {
  const base = LOOKS[Math.floor(rand() * 8)]
  return { ...base, jacket: ['#2b3350', '#33353d', '#40302c'][Math.floor(rand() * 3)], accent: '#e8b830', pants: '#1d2230', shoes: '#15171c', outfit: 'suit', accessory: 'glasses', hat: undefined }
}

// =============================================================================================
// State
// =============================================================================================

interface Member {
  a: Actor
  w: Walker | null
  delay: number
  phase: number
  visible: boolean
  arrived: boolean
  leaving: boolean
}

interface Particle {
  gx: number
  gy: number
  z: number
  vz: number
  ph: number
  t: number
  kind: 'paper' | 'tape' | 'confetti'
  col: string
}

interface Litter {
  gx: number
  gy: number
  tall: boolean
  col: string
  age: number
  life: number
}

type FxKind = 'ding' | 'zzt' | 'puff'
interface Fx {
  kind: FxKind
  gx: number
  gy: number
  z: number
  t: number
  life: number
}

interface Shout {
  m: Member
  text: string
  t: number
}

interface Ev {
  kind: EventKind
  t: number
  dur: number
  pulses: Pulse[]
  members: Member[]
  // ipo
  visitor?: Member
  ticker: string
  ipoPhase: 'in' | 'ring' | 'out'
  ringAt: number
  outAt: number
  strikes: number
  // flood
  disbanded: boolean
  stream: boolean
  // timers
  spill: number
  shoutT: number
  loud: boolean
  zapped: boolean
}

const MAX_PARTICLES = 320
const MAX_LITTER = 240
const CONFETTI = ['#ff5a4a', '#ffd23f', '#35e08a', '#86b2de', '#ff9ad0', '#ffffff']
const SHOUTS = ['BUY!', 'SELL!', '1000!', 'NOW!!', 'HOLD!', '***', 'SHORT!', 'FILL!', 'DUMP!']
const BELL = { gx: 4.85, gy: 4.4 }
const STAND = { gx: 4.0, gy: 4.4 }

/**
 * Where a point of the trading-floor grid lands in a cutaway. A scene that has a real floor publishes an affine
 * map of the 11 x 8 grid (`features.floor`), so the crowd walks on that floor; a scene without one gets the
 * grid spread along its dev anchors.
 */
function cutXY(cut: Cutaway, gx: number, gy: number, z: number): { x: number; y: number } {
  const f = cut.features?.floor
  const lift = z * Math.max(0.6, cut.scale)
  if (f) {
    const u = gx / FLOOR_W
    const v = gy / FLOOR_D
    return { x: f.o.x + u * f.ex.x + v * f.ey.x, y: f.o.y + u * f.ex.y + v * f.ey.y - lift }
  }
  const pts = cut.anchors.dev
  const a = pts[0] ?? cut.plates.dev ?? { x: 100, y: 100 }
  const b = pts[pts.length - 1] ?? { x: a.x + 100, y: a.y + 40 }
  return { x: a.x + (gx / FLOOR_W) * (b.x - a.x), y: a.y + (gx / FLOOR_W) * (b.y - a.y) + (gy / FLOOR_D - 0.5) * 6 - lift }
}

function readParams(): { fast: boolean; force: EventKind | null } {
  if (typeof location === 'undefined') return { fast: false, force: null }
  try {
    const q = new URLSearchParams(location.search)
    return { fast: q.get('events') === 'fast', force: kindFromName(q.get('event')) }
  } catch {
    return { fast: false, force: null }
  }
}

// =============================================================================================
// The ambient
// =============================================================================================

class WallStreet implements Ambient {
  private readonly sched: Scheduler
  private ev: Ev | null = null
  private list: Actor[] = []
  private parts: Particle[] = []
  private litter: Litter[] = []
  private fx: Fx[] = []
  private shouts: Shout[] = []
  private seq = 0
  private lastLit: Lighting = NO_LIGHT
  private readonly forceLoud: boolean

  constructor(
    private readonly rand: () => number,
    fast: boolean,
    force: EventKind | null
  ) {
    this.forceLoud = force !== null
    this.sched = new Scheduler(rand, fast, force)
  }

  actors(): Actor[] {
    return this.list
  }

  // ---- update --------------------------------------------------------------------------------

  update(dt: number, env: AmbientEnv): void {
    const k = this.sched.update(dt)
    if (k) this.begin(k)
    const ev = this.ev
    if (ev) {
      ev.t += dt
      this.step(ev, dt)
      this.lastLit = lighting(ev.kind, ev.t, ev.pulses)
      if (this.finished(ev)) {
        this.ev = null
        this.sched.finish()
      }
    } else {
      this.lastLit = NO_LIGHT
    }
    this.stepParticles(dt)
    this.stepMisc(dt)
    this.list = []
    if (ev) for (const m of ev.members) if (m.visible) this.list.push(m.a)
    for (const a of this.list) {
      if (env.cutaway) {
        const p = cutXY(env.cutaway, a.gx, a.gy, 0)
        a.x = p.x
        a.y = p.y
      }
    }
  }

  private finished(ev: Ev): boolean {
    if (ev.kind === 'flood') return ev.disbanded && ev.t > FLOOD_DISBAND + 7 && ev.members.every((m) => !m.visible)
    if (ev.kind === 'ipo') return ev.ipoPhase === 'out' && ev.t >= ev.outAt + 0.5 && !(ev.visitor?.visible ?? false)
    return ev.t >= ev.dur
  }

  private member(look: Look, gx: number, gy: number, delay = 0): Member {
    const a = makeActor({ id: `ws-${this.seq++}`, look, gx, gy, alpha: 0 })
    a.t = this.rand() * 5
    return { a, w: null, delay, phase: this.rand() * 6, visible: false, arrived: false, leaving: false }
  }

  private begin(kind: EventKind): void {
    const r = this.rand
    const ev: Ev = {
      kind,
      t: 0,
      dur: DURATION[kind],
      pulses: kind === 'crash' ? makeFlicker(r, 2.6) : kind === 'flicker' ? makeFlicker(r, 3.3) : [],
      members: [],
      ticker: TICKERS[Math.floor(r() * TICKERS.length)],
      ipoPhase: 'in',
      ringAt: 0,
      outAt: 0,
      strikes: 0,
      disbanded: false,
      stream: r() < 0.5,
      spill: 0,
      shoutT: 0,
      loud: this.forceLoud || r() < 0.5,
      zapped: false
    }
    this.ev = ev
    if (kind === 'crash' || kind === 'bubble') {
      const taken: Pt2[] = []
      const n = 7 + Math.floor(r() * 4)
      for (let i = 0; i < n; i++) {
        const c = pickFreeCell(r, taken, 1.1)
        taken.push(c)
        const m = this.member(traderLook(i, r), c.gx, c.gy, r() * 0.5)
        ev.members.push(m)
      }
    } else if (kind === 'flood') {
      const taken: Pt2[] = []
      const n = 20 + Math.floor(r() * 21)
      for (let i = 0; i < n; i++) {
        const c = pickFreeCell(r, taken, 0.5)
        taken.push(c)
        const door = DOOR_X[r() < 0.5 ? 0 : 1] + (r() - 0.5) * 0.8
        const m = this.member(traderLook(i, r), door, ENTRY_Y, (i / n) * 3.6 + r() * 0.3)
        m.w = new Walker(routeIn(door, c), 4 + r() * 1.5)
        ev.members.push(m)
      }
    } else if (kind === 'ipo') {
      const m = this.member(suitLook(r), 4.15, ENTRY_Y)
      m.w = new Walker([{ gx: 4.15, gy: ENTRY_Y }, { gx: 4.15, gy: STAND.gy }, STAND], 1.7)
      m.visible = true
      ev.visitor = m
      ev.members.push(m)
    }
  }

  private spawnZap(): void {
    const r = this.rand
    this.fx.push({ kind: 'zzt', gx: 1 + r() * 9, gy: 0.2, z: 16 + r() * 8, t: 0, life: 0.6 })
    if (r() < 0.5) this.fx.push({ kind: 'zzt', gx: 0.2, gy: 1 + r() * 6, z: 14 + r() * 10, t: 0.12, life: 0.5 })
  }

  private step(ev: Ev, dt: number): void {
    const t = ev.t
    // Fade members in and walk them.
    for (const m of ev.members) {
      if (!m.visible && t >= m.delay) m.visible = true
      if (!m.visible) continue
      const a = m.a
      a.t += dt
      if (m.w && !m.w.done) {
        const moving = m.w.step(dt)
        a.gx = m.w.gx
        a.gy = m.w.gy
        a.pose = 'walk'
        const f = facing(m.w.dx, m.w.dy)
        a.view = f.view
        a.flip = f.flip
        if (!moving) {
          m.arrived = true
          a.pose = 'stand'
          if (m.leaving) m.visible = false
        }
      } else if (m.w === null) {
        m.arrived = true
      }
    }

    if (ev.kind === 'flicker' || ev.kind === 'crash') {
      // ZZT: one loud spark at the second pulse of a blown fuse.
      const p = ev.pulses[Math.min(1, ev.pulses.length - 1)]
      if (ev.loud && !ev.zapped && p && t >= p.t0) {
        ev.zapped = true
        this.spawnZap()
      }
    }

    if (ev.kind === 'crash') this.stepCrash(ev, dt)
    else if (ev.kind === 'bubble') this.stepBubble(ev, dt)
    else if (ev.kind === 'ipo') this.stepIpo(ev, dt)
    else if (ev.kind === 'flood') this.stepFlood(ev, dt)
  }

  private fade(m: Member, t: number, end: number): void {
    m.a.alpha = Math.max(0, Math.min(1, Math.min((t - m.delay) / 0.5, (end - t) / 1.5)))
    if (t >= end) m.visible = false
  }

  private stepCrash(ev: Ev, dt: number): void {
    const t = ev.t
    const mood: Mood = t < 9 ? (Math.floor(t * 1.6 + 0) % 2 === 0 ? 'blocked' : 'fail') : t < 12 ? 'wait' : 'none'
    for (const m of ev.members) {
      if (!m.visible) continue
      this.fade(m, t, ev.dur)
      m.a.mood = t < 9 && (Math.floor(t * 1.6 + m.phase) % 2 === 0) ? 'blocked' : mood === 'blocked' ? 'fail' : mood
      m.a.view = 'front'
      m.a.flip = m.phase > 3
    }
    if (t > 0.6 && t < 10) this.rain(dt, 16, 'paper')
  }

  private stepBubble(ev: Ev, dt: number): void {
    const t = ev.t
    for (const m of ev.members) {
      if (!m.visible) continue
      this.fade(m, t, ev.dur)
      m.a.mood = t < BUBBLE_POP ? 'celebrate' : t < BUBBLE_POP + 2 ? 'fail' : 'none'
      m.a.view = 'front'
      m.a.flip = m.phase > 3
    }
    if (t > 1 && t < BUBBLE_POP) this.rain(dt, 8 + 22 * Math.min(1, t / BUBBLE_POP), 'tape')
    if (t > 2 && t < BUBBLE_POP) this.rain(dt, 8, 'confetti')
    if (t >= BUBBLE_POP && t - dt < BUBBLE_POP) {
      for (let i = 0; i < 90; i++) this.drop(this.rand() < 0.5 ? 'confetti' : 'paper', 40 + this.rand() * 80, 30 + this.rand() * 40)
      for (let i = 0; i < 30; i++) this.drop('tape', 50 + this.rand() * 60, 20)
    }
  }

  private stepIpo(ev: Ev, dt: number): void {
    const v = ev.visitor as Member
    const a = v.a
    a.alpha = Math.min(1, a.alpha + dt * 2)
    if (ev.ipoPhase === 'in') {
      if (v.w?.done) {
        ev.ipoPhase = 'ring'
        ev.ringAt = ev.t + 0.8
        ev.outAt = ev.ringAt + 8.5
        a.view = 'front'
        a.flip = false
        a.pose = 'stand'
      }
    } else if (ev.ipoPhase === 'ring') {
      const k = ev.t - ev.ringAt
      a.mood = k > 0 ? 'celebrate' : 'none'
      a.view = 'front'
      a.flip = false
      // Six strokes of the bell, each with a DING.
      while (ev.strikes < 6 && k >= ev.strikes * 0.55) {
        if (k >= 0) this.fx.push({ kind: 'ding', gx: BELL.gx, gy: BELL.gy, z: 24, t: 0, life: 0.9 })
        ev.strikes++
      }
      if (k >= 0.4 && k - dt < 0.4) this.burst(STAND.gx, STAND.gy, 70)
      if (k >= 3.2 && k - dt < 3.2) this.burst(STAND.gx, STAND.gy, 50)
      if (k > 0.4 && k < 7) this.rain(dt, 7, 'confetti')
      if (ev.t >= ev.outAt) {
        ev.ipoPhase = 'out'
        a.mood = 'none'
        v.leaving = true
        v.w = new Walker([{ gx: a.gx, gy: a.gy }, { gx: 4.15, gy: 4.4 }, { gx: 4.15, gy: ENTRY_Y + 0.4 }], 2)
        v.w.i = 1
      }
    } else if (v.leaving) {
      // fade as they leave through the door
      if (a.gy > 7.9) a.alpha = Math.max(0, a.alpha - dt * 2.5)
    }
  }

  private stepFlood(ev: Ev, dt: number): void {
    const t = ev.t
    const r = this.rand
    if (!ev.disbanded) {
      const idx = (m: Member): Mood => (['blocked', 'celebrate', 'fail', 'celebrate'] as Mood[])[Math.floor(t * 1.3 + m.phase) % 4]
      let seated = 0
      for (const m of ev.members) {
        if (!m.visible) continue
        m.a.alpha = Math.min(1, m.a.alpha + dt * 6)
        if (m.arrived) {
          seated++
          m.a.mood = idx(m)
          m.a.view = 'front'
          m.a.flip = Math.floor(t * 1.3 + m.phase * 2) % 2 === 0
        }
      }
      if (seated > 0 && t > 2) {
        ev.shoutT -= dt
        while (ev.shoutT <= 0) {
          const live = ev.members.filter((m) => m.visible && m.arrived)
          if (live.length) this.shouts.push({ m: live[Math.floor(r() * live.length)], text: SHOUTS[Math.floor(r() * SHOUTS.length)], t: 0 })
          ev.shoutT += 0.1
        }
      }
      // Paper flies from the crowd.
      ev.spill += dt * 26
      while (ev.spill >= 1) {
        ev.spill--
        const live = ev.members.filter((m) => m.visible)
        if (live.length && this.parts.length < MAX_PARTICLES) {
          const m = live[Math.floor(r() * live.length)]
          this.parts.push({ gx: m.a.gx + (r() - 0.5) * 0.4, gy: m.a.gy + (r() - 0.5) * 0.4, z: 22 + r() * 8, vz: 30 + r() * 50, ph: r() * 6, t: 0, kind: 'paper', col: r() < 0.2 ? '#ffe9a0' : '#ece8dc' })
        }
      }
      if (t >= FLOOD_DISBAND) {
        ev.disbanded = true
        for (const m of ev.members) {
          if (!m.visible) continue
          if (ev.stream) {
            m.leaving = true
            m.arrived = false
            m.a.mood = 'none'
            const door = m.a.gx < 6.5 ? DOOR_X[0] : DOOR_X[1]
            const back = routeIn(door, { gx: m.a.gx, gy: m.a.gy }).reverse()
            m.w = new Walker([{ gx: m.a.gx, gy: m.a.gy }, ...back.slice(1), { gx: door, gy: ENTRY_Y + 0.5 }], 6 + r() * 2)
          } else {
            this.fx.push({ kind: 'puff', gx: m.a.gx, gy: m.a.gy, z: 8, t: 0, life: 0.7 })
            m.visible = false
          }
        }
        for (let i = 0; i < 100; i++) this.drop('paper', 20 + r() * 70, 30 + r() * 30)
      }
    } else {
      for (const m of ev.members) if (m.visible && m.leaving) m.a.alpha = m.a.gy > 7.9 ? Math.max(0, m.a.alpha - dt * 3) : m.a.alpha
      if (ev.stream && ev.t < FLOOD_DISBAND + 7) {
        for (const m of ev.members) if (m.visible && m.leaving && m.w?.done) m.visible = false
      }
    }
  }

  // ---- particles ----------------------------------------------------------------------------

  /** Drops `rate` pieces a second over the trading floor. */
  private rain(dt: number, rate: number, kind: Particle['kind']): void {
    let n = rate * dt
    while (n > 0) {
      if (n >= 1 || this.rand() < n) this.drop(kind, 60 + this.rand() * 50, 10)
      n--
    }
  }

  private drop(kind: Particle['kind'], z: number, spread: number): void {
    if (this.parts.length >= MAX_PARTICLES) return
    const r = this.rand
    const col = kind === 'confetti' ? CONFETTI[Math.floor(r() * CONFETTI.length)] : kind === 'tape' ? (r() < 0.4 ? '#ffd966' : '#ffffff') : r() < 0.2 ? '#ffe9a0' : '#ece8dc'
    this.parts.push({ gx: 0.3 + r() * 10.4, gy: 0.3 + r() * 7.4, z: z + r() * spread, vz: -(kind === 'tape' ? 24 : 14) - r() * 12, ph: r() * 6, t: 0, kind, col })
  }

  private burst(gx: number, gy: number, n: number): void {
    const r = this.rand
    for (let i = 0; i < n && this.parts.length < MAX_PARTICLES; i++) {
      this.parts.push({ gx: gx + (r() - 0.5) * 0.6, gy: gy + (r() - 0.5) * 0.6, z: 20 + r() * 8, vz: 40 + r() * 70, ph: r() * 6, t: 0, kind: 'confetti', col: CONFETTI[Math.floor(r() * CONFETTI.length)] })
    }
  }

  private stepParticles(dt: number): void {
    const r = this.rand
    let w = 0
    for (const p of this.parts) {
      p.t += dt
      // tossed up, then floats down at a paper-like terminal speed
      const fall = p.kind === 'tape' ? -26 : -16
      p.vz = Math.max(fall, p.vz - 120 * dt)
      p.z += p.vz * dt
      p.gx += Math.sin(p.t * 3 + p.ph) * 0.12 * dt
      if (p.z <= 0) {
        if (p.kind === 'paper' && this.litter.length < MAX_LITTER) {
          this.litter.push({ gx: p.gx, gy: p.gy, tall: r() < 0.5, col: p.col, age: 0, life: 14 + r() * 16 })
        } else if (p.kind === 'paper') {
          this.litter[Math.floor(r() * this.litter.length)] = { gx: p.gx, gy: p.gy, tall: r() < 0.5, col: p.col, age: 0, life: 14 + r() * 16 }
        }
        continue
      }
      this.parts[w++] = p
    }
    this.parts.length = w
    let l = 0
    for (const s of this.litter) {
      s.age += dt
      if (s.age < s.life) this.litter[l++] = s
    }
    this.litter.length = l
  }

  private stepMisc(dt: number): void {
    let w = 0
    for (const f of this.fx) {
      f.t += dt
      if (f.t < f.life) this.fx[w++] = f
    }
    this.fx.length = w
    w = 0
    for (const s of this.shouts) {
      s.t += dt
      if (s.t < 1) this.shouts[w++] = s
    }
    this.shouts.length = w
  }

  // ---- drawing ------------------------------------------------------------------------------

  private pos(env: AmbientEnv, gx: number, gy: number, z: number): { x: number; y: number } {
    if (env.cut && env.cutaway) return cutXY(env.cutaway, gx, gy, z)
    const p = project(gx, gy, z)
    return { x: p.x - env.minX, y: p.y - env.minY }
  }

  private k(env: AmbientEnv): number {
    return env.cut && env.cutaway ? env.cutaway.scale : 1
  }

  drawBack(ctx: Ctx, env: AmbientEnv): void {
    const L = this.lastLit
    // Wall boards (screens) turn red or green.
    if (L.boardRed > 0.01 || L.boardGreen > 0.01) {
      const col = L.boardRed > 0.01 ? '#ff2a1c' : '#35ff8a'
      ctx.save()
      ctx.globalAlpha = Math.min(1, L.boardRed || L.boardGreen)
      if (env.cut) {
        for (const q of env.cutaway?.features?.boards ?? []) fillPoly(ctx, q, col)
      } else {
        ctx.translate(-env.minX, -env.minY)
        fillWallY(ctx, 0, 0.2, 19.8, 22, 31, col)
        fillWallX(ctx, 0, 0.2, 13.8, 22, 31, col)
      }
      ctx.restore()
    }
    // Paper on the floor, fading slowly.
    if (this.litter.length) {
      ctx.save()
      if (!env.cut) ctx.translate(-env.minX, -env.minY)
      for (const s of this.litter) {
        ctx.globalAlpha = Math.min(1, (s.life - s.age) / 6)
        if (env.cut) {
          const p = this.pos(env, s.gx, s.gy, 0)
          ctx.fillStyle = s.col
          ctx.fillRect(p.x, p.y, s.tall ? 1 : 2, 1)
        } else {
          fillFloorRect(ctx, s.gx, s.gy, s.tall ? 0.12 : 0.17, s.tall ? 0.17 : 0.12, s.col)
        }
      }
      ctx.restore()
    }
  }

  drawFront(ctx: Ctx, env: AmbientEnv): void {
    const ev = this.ev
    const L = this.lastLit
    const wash = (color: string, a: number): void => {
      if (a < 0.005) return
      ctx.save()
      ctx.globalCompositeOperation = 'source-atop'
      ctx.globalAlpha = Math.min(1, a)
      ctx.fillStyle = color
      // a cutaway with a sky keeps it out of the wash: the lights flicker inside, not up there
      const sky = env.cut ? env.cutaway?.features?.sky : undefined
      if (sky) {
        ctx.beginPath()
        ctx.rect(0, 0, env.width, sky.y)
        ctx.rect(0, sky.y, sky.x, sky.h)
        ctx.rect(sky.x + sky.w, sky.y, env.width - sky.x - sky.w, sky.h)
        ctx.rect(0, sky.y + sky.h, env.width, env.height - sky.y - sky.h)
        ctx.clip()
      }
      ctx.fillRect(0, 0, env.width, env.height)
      ctx.restore()
    }
    wash('#7a0010', L.red)
    wash('#27e08a', L.green)
    wash('#ffd24a', L.gold)
    wash('#04050c', L.dim)
    const k = this.k(env)

    if (ev?.kind === 'ipo' && ev.visitor?.visible) this.drawBell(ctx, env, ev, k)
    if (ev?.kind === 'bubble') this.drawChart(ctx, env, ev)

    this.drawParticles(ctx, env)
    this.drawFx(ctx, env, k)
    this.drawShouts(ctx, env)
    if (ev) this.drawBanner(ctx, env, ev)
    wash('#ffffff', L.white * 0.85)
  }

  private drawParticles(ctx: Ctx, env: AmbientEnv): void {
    for (const p of this.parts) {
      const q = this.pos(env, p.gx, p.gy, p.z)
      const x = q.x + Math.sin(p.t * 6 + p.ph) * 2
      ctx.fillStyle = p.col
      if (p.kind === 'paper') ctx.fillRect(x, q.y, Math.sin(p.t * 9 + p.ph) > 0 ? 2.5 : 1.5, 1.5)
      else if (p.kind === 'tape') ctx.fillRect(x, q.y, 0.5, 4)
      else ctx.fillRect(x, q.y, 1.5, 1.5)
    }
  }

  private drawFx(ctx: Ctx, env: AmbientEnv, k: number): void {
    for (const f of this.fx) {
      const q = this.pos(env, f.gx, f.gy, f.z)
      const u = f.t / f.life
      ctx.save()
      ctx.translate(q.x, q.y)
      ctx.scale(Math.max(k, 0.8), Math.max(k, 0.8))
      if (f.kind === 'ding') {
        ctx.globalAlpha = 1 - u
        ctx.fillStyle = '#fff4b0'
        const s = 3 + u * 5
        ctx.fillRect(-s, -0.5, s * 2, 1)
        ctx.fillRect(-0.5, -s, 1, s * 2)
        ctx.fillStyle = '#ffd23f'
        ctx.fillRect(-1, -1, 2, 2)
        ctx.fillRect(-s * 0.6 - 1, -s * 0.6 - 1, 1, 1)
        ctx.fillRect(s * 0.6, -s * 0.6 - 1, 1, 1)
        drawPixelText(ctx, 'DING', -8, -14 - u * 8, '#ffe27a')
      } else if (f.kind === 'zzt') {
        const on = Math.floor(f.t * 30) % 3 !== 0
        if (on) {
          let x = 0
          let y = 0
          const rr = rng(Math.floor(f.t * 30) + Math.floor(f.gx * 7))
          for (let i = 0; i < 6; i++) {
            const nx = x + (rr() - 0.5) * 7
            ctx.fillStyle = i % 2 ? '#ffffff' : '#9fe8ff'
            ctx.fillRect(Math.min(x, nx), y, Math.abs(nx - x) + 1, 2)
            x = nx
            y += 2
          }
          ctx.fillStyle = '#ffe27a'
          ctx.fillRect(-2, -1, 5, 3)
          drawPixelText(ctx, 'ZZT', -5, -10, '#ffe27a')
        }
      } else {
        ctx.globalAlpha = 1 - u
        for (let i = 0; i < 9; i++) {
          const ang = i * 0.7 + f.gx
          const rad = 2 + u * 11
          const s = 3 - u * 1.5
          ctx.fillStyle = i % 2 ? '#e8e8f0' : '#b8bccb'
          ctx.fillRect(Math.cos(ang) * rad - s / 2, Math.sin(ang) * rad * 0.8 - s / 2, s, s)
        }
      }
      ctx.restore()
    }
  }

  private drawShouts(ctx: Ctx, env: AmbientEnv): void {
    for (const s of this.shouts) {
      if (!s.m.visible) continue
      const q = this.pos(env, s.m.a.gx, s.m.a.gy, 30 + s.t * 8)
      const w = textWidth(s.text)
      ctx.globalAlpha = Math.min(1, (1 - s.t) * 2)
      drawPixelText(ctx, s.text, q.x - w / 2 + 0.5, q.y + 0.5, '#101018')
      drawPixelText(ctx, s.text, q.x - w / 2, q.y, '#ffe27a')
    }
    ctx.globalAlpha = 1
  }

  private banner(ctx: Ctx, env: AmbientEnv, title: string, sub: string, fg: string, bg: string, a: number): void {
    const c = this.pos(env, 5.5, 4, 0)
    const cy = c.y - (env.cut ? 62 : 80)
    const tw = textWidth(title) * 2
    const w = Math.max(tw, textWidth(sub)) + 14
    ctx.save()
    ctx.globalAlpha = Math.max(0, Math.min(1, a))
    ctx.translate(Math.round(c.x), Math.round(cy))
    ctx.fillStyle = bg
    ctx.fillRect(-w / 2, -13, w, 26)
    ctx.fillStyle = fg
    ctx.fillRect(-w / 2, -13, w, 1)
    ctx.fillRect(-w / 2, 12, w, 1)
    ctx.fillRect(-w / 2, -13, 1, 26)
    ctx.fillRect(w / 2 - 1, -13, 1, 26)
    ctx.save()
    ctx.scale(2, 2)
    drawPixelText(ctx, title, -textWidth(title) / 2, -5, fg)
    ctx.restore()
    drawPixelText(ctx, sub, -textWidth(sub) / 2, 4, '#f2f4fa')
    ctx.restore()
  }

  private drawBanner(ctx: Ctx, env: AmbientEnv, ev: Ev): void {
    const t = ev.t
    if (ev.kind === 'crash') {
      if (t > 0.5 && t < 9.5) {
        const blink = t < 6 ? (Math.floor(t * 4) % 2 === 0 ? 1 : 0.6) : 1
        this.banner(ctx, env, 'MARKET CRASH', 'DOW -2000  CIRCUIT BREAKER TRIPPED', '#ff5a4a', '#2a0508', Math.min(1, (9.5 - t) * 2) * blink)
      }
    } else if (ev.kind === 'bubble') {
      if (t > 0.6 && t < BUBBLE_POP) this.banner(ctx, env, 'BUBBLE!!', 'UP 9999 PCT  TO THE MOON', '#ffd23f', '#07261a', 1)
      else if (t >= BUBBLE_POP && t < BUBBLE_POP + 3) this.banner(ctx, env, 'POP!', 'IT WAS A BUBBLE', '#ffffff', '#3a0a10', Math.min(1, (BUBBLE_POP + 3 - t) * 2))
    } else if (ev.kind === 'ipo') {
      const k = t - ev.ringAt
      if (ev.ipoPhase !== 'in' && k > 0.4 && t < ev.outAt) this.banner(ctx, env, ev.ticker, 'IPO  OPENING BELL  UP 312 PCT', '#ffd23f', '#14102a', 1)
    } else if (ev.kind === 'flood') {
      if (t > 1.5 && t < FLOOD_DISBAND) this.banner(ctx, env, 'ORDER FLOOD', 'BUY! SELL! BUY! SELL!', '#ffd23f', '#1a1a2a', 1)
      else if (t >= FLOOD_DISBAND && t < FLOOD_DISBAND + 3) this.banner(ctx, env, 'HALTED', 'TRADERS HAVE LEFT THE BUILDING', '#ffffff', '#1a1a2a', Math.min(1, (FLOOD_DISBAND + 3 - t) * 2))
    }
  }

  /** A brass podium with a swinging bell. */
  private drawBell(ctx: Ctx, env: AmbientEnv, ev: Ev, k: number): void {
    const sig = env.cut ? env.cutaway?.features?.signal : undefined
    const p = sig ?? this.pos(env, BELL.gx, BELL.gy, 0)
    const kk = Math.max(k, 0.85)
    const sw = ev.ipoPhase === 'ring' ? ev.t - ev.ringAt : ev.ipoPhase === 'out' ? 4 : -1
    const ang = sw >= 0 ? Math.sin(sw * 11) * 0.7 * Math.exp(-((sw % 0.55) * 3)) * (sw < 3.5 ? 1 : Math.exp(-(sw - 3.5) * 2)) : 0
    ctx.save()
    ctx.translate(Math.round(p.x), Math.round(p.y))
    ctx.scale(kk, kk)
    // podium
    ctx.fillStyle = '#5a3a28'
    ctx.fillRect(-4, -9, 8, 9)
    ctx.fillStyle = '#7a5238'
    ctx.fillRect(-5, -11, 10, 2)
    // frame
    ctx.fillStyle = '#c9a24a'
    ctx.fillRect(-4, -21, 1, 10)
    ctx.fillRect(3, -21, 1, 10)
    ctx.fillRect(-4, -22, 8, 1)
    // the bell, swinging from the crossbar
    ctx.translate(0, -21)
    ctx.rotate(ang)
    const rows = [[1, 1], [2, 2], [3, 3], [3, 3], [4, 4], [5, 5], [6, 6]]
    for (let i = 0; i < rows.length; i++) {
      const hw = rows[i][0]
      ctx.fillStyle = i < 3 ? '#e8c860' : '#c9a24a'
      ctx.fillRect(-hw, 1 + i, hw * 2, 1)
    }
    ctx.fillStyle = '#fff2b0'
    ctx.fillRect(-2, 3, 1, 4)
    ctx.fillStyle = '#7a5a20'
    ctx.fillRect(-0.5, 9, 1, 2)
    ctx.restore()
  }

  /** The rising chart line of the bubble, drawn over the room. */
  private drawChart(ctx: Ctx, env: AmbientEnv, ev: Ev): void {
    const t = ev.t
    const grow = t < BUBBLE_POP ? Math.min(1, t / (BUBBLE_POP - 0.3)) : 1
    if (t > BUBBLE_POP + 0.4) return
    const c = this.pos(env, 5.5, 4, 0)
    const x0 = c.x - 105
    const y0 = c.y + 24
    const W = 210
    const H = env.cut ? 70 : 100
    const n = 60
    const rr = rng(5)
    const shown = Math.floor(n * grow)
    ctx.save()
    if (t >= BUBBLE_POP) ctx.globalAlpha = Math.max(0, 1 - (t - BUBBLE_POP) * 3)
    let px = x0
    let py = y0
    for (let i = 1; i <= shown; i++) {
      const u = i / n
      const x = x0 + u * W
      const y = y0 - Math.pow(u, 2.4) * H - (rr() - 0.4) * 4
      for (let s = 0; s <= 6; s++) {
        const sx = px + ((x - px) * s) / 6
        const sy = py + ((y - py) * s) / 6
        ctx.fillStyle = 'rgba(255,210,60,0.25)'
        ctx.fillRect(sx - 1, sy - 1, 3, 3)
        ctx.fillStyle = '#ffe27a'
        ctx.fillRect(sx - 0.5, sy - 0.5, 2, 2)
      }
      px = x
      py = y
    }
    // arrow head at the tip
    ctx.fillStyle = '#35ff8a'
    ctx.fillRect(px - 1, py - 4, 3, 3)
    ctx.fillRect(px - 2, py - 3, 5, 1)
    ctx.fillRect(px, py - 6, 1, 7)
    drawPixelText(ctx, `+${Math.floor(grow * grow * 9999)}`, Math.min(px - 14, x0 + W - 30), py - 14, '#35ff8a')
    ctx.restore()
  }
}

export function wallstreetAmbient(): Ambient {
  const { fast, force } = readParams()
  return new WallStreet(Math.random, fast, force)
}
