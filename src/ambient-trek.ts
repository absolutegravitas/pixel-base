// Star Trek ambient events (TOS and TNG). See ambient.ts for the framework.
//
// Four kinds of event happen at random, one at a time, every ~20-60 s:
//   transporter  visitors (crew or aliens) beam in, wander and beam out; sometimes on the bridge
//   hail         a Klingon (TOS) or a Romulan (TNG) on the bridge viewscreen, with a red-alert flash
//   tribbles     fuzzy balls roll about and multiply; the engineering racks may burst and flood the deck
//   phasers      aliens against redshirts, phasers and falling bodies, then everyone beams away
//
// The scheduler (Director) and the events are plain state machines working in grid coordinates (gx, gy);
// they never touch a canvas. The wrapper maps grid positions to the cutaway and the draw functions at the
// bottom paint the effects. Test hooks: ?events=fast shortens the intervals, ?event=<kind> triggers one early.

import { LOOKS, drawCharacter } from './character'
import type { Look } from './character'
import { makeActor } from './ambient'
import type { Actor, Ambient, AmbientEnv } from './ambient'
import { project } from './gfx'
import type { Pt } from './gfx'
import type { Cutaway } from './cutaway'
import { roomAt } from './rooms'
import type { RoomId } from './rooms'

type Ctx = CanvasRenderingContext2D
export type Era = 'tos' | 'tng'
export type Rand = () => number
export type EventKind = 'transporter' | 'hail' | 'tribbles' | 'phasers'
export const EVENT_KINDS: EventKind[] = ['transporter', 'hail', 'tribbles', 'phasers']

export function mulberry(seed: number): Rand {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const rr = (r: Rand, a: number, b: number): number => a + r() * (b - a)
const pick = <T>(r: Rand, a: readonly T[]): T => a[Math.floor(r() * a.length) % a.length]
const clamp01 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x)
const ease = (x: number): number => {
  const t = clamp01(x)
  return t * t * (3 - 2 * t)
}
/** Cheap deterministic noise in 0..1. */
const hash = (n: number): number => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return s - Math.floor(s)
}

// =============================================================================================
// Scheduler
// =============================================================================================

const WEIGHTS: Record<Era, Record<EventKind, number>> = {
  tos: { transporter: 32, hail: 18, tribbles: 30, phasers: 20 },
  tng: { transporter: 38, hail: 24, tribbles: 4, phasers: 34 }
}

export function pickEvent(era: Era, r: Rand, not?: EventKind | null): EventKind {
  const w = WEIGHTS[era]
  const kinds = EVENT_KINDS.filter((k) => k !== not)
  let total = 0
  for (const k of kinds) total += w[k]
  let x = r() * total
  for (const k of kinds) {
    x -= w[k]
    if (x < 0) return k
  }
  return kinds[kinds.length - 1]
}

export interface DirectorOpts {
  fast?: boolean
  force?: EventKind | null
}

/** Decides when the next event starts. Only one event runs at a time. */
export class Director {
  private timer: number
  private last: EventKind | null = null
  busy = false
  private forced: EventKind | null
  constructor(
    readonly era: Era,
    private readonly rand: Rand,
    private readonly opts: DirectorOpts = {}
  ) {
    this.forced = opts.force ?? null
    this.timer = this.forced ? 1.2 : opts.fast ? 1.5 : rr(rand, 8, 22)
  }

  private gap(): number {
    return this.opts.fast ? rr(this.rand, 3, 7) : rr(this.rand, 20, 60)
  }

  /** Advance the clock; returns the kind to start now, if any. */
  update(dt: number): EventKind | null {
    this.timer -= dt
    if (this.timer > 0 || this.busy) return null
    const kind = this.forced ?? pickEvent(this.era, this.rand, this.last)
    this.forced = null
    this.last = kind
    this.busy = true
    this.timer = this.gap()
    return kind
  }

  finished(): void {
    this.busy = false
  }
}

// =============================================================================================
// Actors
// =============================================================================================

type Kind = 'human' | 'redshirt' | 'officer' | 'vulcan' | 'andorian' | 'orion' | 'ferengi' | 'klingon' | 'romulan' | 'tribble' | 'rackdoor'

export interface Ext extends Actor {
  s0: number
  boost: number
  kind: Kind
  /** 0..1 how far the body has fallen over (stunned). */
  fall: number
  fallDir: number
  /** 0..1 beam-effect intensity. */
  beam: number
  /** Which hand holds a phaser (-1, 1) or 0. */
  gun: number
  /** Muzzle flash / pop puff timer. */
  flash: number
  /** Height of a tribble's hop, or how far a rack door is open. */
  hop: number
  /** Visibility 0..1 (the actor's own alpha is zero while a custom body is drawn). */
  vis: number
  fur: string
  fur2: string
  seed: number
}

function spawn(id: string, look: Look, kind: Kind, gx: number, gy: number, s0 = 1, boost = 1): Ext {
  const a = makeActor({ id, look, gx, gy }) as Ext
  a.s0 = s0
  a.boost = boost
  a.kind = kind
  a.fall = 0
  a.fallDir = 1
  a.beam = 0
  a.gun = 0
  a.flash = 0
  a.hop = 0
  a.vis = 1
  a.fur = '#8a6a4a'
  a.fur2 = '#b8946a'
  a.seed = hash(gx * 7.7 + gy * 3.1 + id.length)
  a.after = (ctx) => renderExtra(a, ctx)
  return a
}

const DIV: Record<Era, string[]> = { tos: ['#d6b02a', '#2f72c4', '#c23a2f'], tng: ['#b8372f', '#d4a828', '#2f6fb8'] }

function uniform(era: Era, base: Look, jacket: string): Look {
  const woman = base.body === 'f'
  return {
    ...base,
    jacket,
    accent: '#16181d',
    pants: era === 'tos' && woman ? jacket : '#1b1d24',
    shoes: '#15171c',
    outfit: era,
    accessory: 'none',
    hat: undefined
  }
}

export function makeLook(kind: Kind, era: Era, r: Rand): Look {
  const base = LOOKS[Math.floor(r() * 8)] // the eight plain office looks
  switch (kind) {
    case 'redshirt':
      return uniform(era, base, era === 'tos' ? '#c23a2f' : '#d4a828')
    case 'officer':
      return uniform(era, LOOKS[0], era === 'tos' ? '#d6b02a' : '#b8372f')
    case 'vulcan':
      return { ...uniform(era, { ...LOOKS[2], body: 'm' }, '#2f72c4'), skin: '#e8d2a8', hair: '#14100e', hairStyle: 'bob' }
    case 'andorian':
      return { ...uniform(era, { ...LOOKS[4], body: 'm' }, '#3a4150'), skin: '#7fb4e8', hair: '#e8ecf4', hairStyle: 'short' }
    case 'orion':
      return { ...LOOKS[3], skin: '#5fbf6a', hair: '#1a0e16', hairStyle: 'long', jacket: '#d9308a', accent: '#ffd23f', pants: '#d9308a', accessory: 'none', outfit: undefined }
    case 'ferengi':
      return { ...LOOKS[6], skin: '#d08a50', hair: '#d08a50', hairStyle: 'short', jacket: '#7a5a36', accent: '#c9a24a', pants: '#4a3a2a', shoes: '#2a2018', accessory: 'none', outfit: undefined }
    case 'klingon':
      return era === 'tos'
        ? { ...LOOKS[4], skin: '#b08a4a', hair: '#120c0a', hairStyle: 'short', jacket: '#6a5a2a', accent: '#1a1a1a', pants: '#2a2418', shoes: '#14100c', accessory: 'none', outfit: undefined }
        : { ...LOOKS[4], skin: '#a07850', hair: '#0d0a0a', hairStyle: 'long', jacket: '#33292a', accent: '#8a6a3a', pants: '#1e1a1a', shoes: '#0e0c0c', accessory: 'none', outfit: undefined }
    case 'romulan':
      return { ...LOOKS[2], skin: '#a9c8a0', hair: '#1a1a1a', hairStyle: 'short', jacket: '#4a6a5a', accent: '#2a3a30', pants: '#2a3430', shoes: '#141a16', accessory: 'none', outfit: undefined }
    default:
      return uniform(era, base, pick(r, DIV[era]))
  }
}

/** Crew-like or alien visitor for the transporter. */
export function visitorKind(era: Era, r: Rand): Kind {
  const x = r()
  if (x < 0.4) return 'human'
  if (x < 0.58) return 'vulcan'
  if (x < 0.76) return 'andorian'
  return era === 'tos' ? 'orion' : 'ferengi'
}

// =============================================================================================
// Movement
// =============================================================================================

/** Walk towards a grid point; true once there. */
export function walkTo(a: Ext, tx: number, ty: number, speed: number, dt: number): boolean {
  const dx = tx - a.gx
  const dy = ty - a.gy
  const d = Math.hypot(dx, dy)
  a.t += dt
  if (d < 0.04) {
    a.pose = 'stand'
    a.view = 'front'
    return true
  }
  const s = Math.min(d, speed * dt)
  a.gx += (dx / d) * s
  a.gy += (dy / d) * s
  a.pose = 'walk'
  const sx = dx - dy
  if (Math.abs(sx) > 0.05) a.flip = sx < 0
  a.view = dy < -0.02 && Math.abs(dy) > Math.abs(dx) * 0.6 ? 'back' : 'front'
  return s >= d - 1e-6
}

/** Where a grid point stands in the cutaway (feet, bitmap pixels). */
export function cutPoint(gx: number, gy: number, cw: Cutaway): Pt {
  const room = roomAt(gx, gy)
  let pts = cw.anchors[room.id]
  if (!pts.length) return { ...(cw.plates[room.id] ?? { x: 0, y: 0 }) }
  if (room.id === 'pantry' && pts.length > 2) pts = pts.slice(-2) // the transporter end of engineering
  let x0 = Infinity
  let x1 = -Infinity
  for (const p of pts) {
    x0 = Math.min(x0, p.x)
    x1 = Math.max(x1, p.x)
  }
  const fx = clamp01((gx - room.x0) / (room.x1 - room.x0))
  const span = Math.max(x1 - x0 + 16, room.id === 'pantry' ? 40 : 64)
  return { x: (x0 + x1) / 2 + (fx - 0.5) * span, y: pts[0].y + (gy - (room.y0 + room.y1) / 2) * 0.9 }
}

// =============================================================================================
// Events
// =============================================================================================

interface View {
  env: AmbientEnv
  cut: boolean
  /** Crew scale in this view. */
  k: number
  feet(a: Actor): Pt
}

export interface Ev {
  done: boolean
  actors: Ext[]
  update(dt: number, cut: boolean): void
  back?(ctx: Ctx, v: View): void
  front?(ctx: Ctx, v: View): void
}

// --- transporter -----------------------------------------------------------------------------

const PADS: Record<'pantry' | 'bridge', Array<{ gx: number; gy: number }>> = {
  pantry: [{ gx: 17.7, gy: 10.6 }, { gx: 18.9, gy: 10.9 }, { gx: 18.2, gy: 12.0 }],
  bridge: [{ gx: 7.3, gy: 4.5 }, { gx: 8.3, gy: 4.6 }, { gx: 6.4, gy: 4.7 }]
}
// TNG has a real transporter platform in the pantry (see trek.ts tngPad): stand on its pads.
const TNG_PADS = [{ gx: 17.69, gy: 11.52 }, { gx: 18.19, gy: 12.24 }, { gx: 18.69, gy: 11.52 }]
const REGION = { pantry: { x0: 16.7, x1: 19.4, y0: 9.8, y1: 12.8 }, bridge: { x0: 5, x1: 10, y0: 3.9, y1: 5.2 } }

interface Visitor {
  a: Ext
  pad: Pt
  st: 0 | 1 | 2 | 3 | 4
  tm: number
  delay: number
  stay: number
  goals: Pt[]
  pause: number
}

export class TransportEv implements Ev {
  done = false
  actors: Ext[] = []
  private readonly vis: Visitor[] = []
  constructor(
    private readonly rand: Rand,
    era: Era,
    readonly place: 'pantry' | 'bridge'
  ) {
    const n = rand() < 0.25 ? 3 : rand() < 0.5 ? 2 : 1
    const pads = [...(place === 'pantry' && era === 'tng' ? TNG_PADS : PADS[place])].sort(() => rand() - 0.5)
    for (let i = 0; i < n; i++) {
      const kind = visitorKind(era, rand)
      const pad = pads[i % pads.length]
      const a = spawn(`trek-visitor-${i}`, makeLook(kind, era, rand), kind, pad.gx, pad.gy)
      a.vis = 0
      const reg = REGION[place]
      const goals: Pt[] = []
      for (let g = 0, ng = 1 + Math.floor(rand() * 3); g < ng; g++) goals.push({ x: rr(rand, reg.x0, reg.x1), y: rr(rand, reg.y0, reg.y1) })
      this.vis.push({ a, pad: { x: pad.gx, y: pad.gy }, st: 0, tm: 0, delay: i * rr(rand, 0.6, 1.8), stay: rr(rand, 6, 12), goals, pause: 0 })
      this.actors.push(a)
    }
  }

  update(dt: number): void {
    let live = 0
    for (const v of this.vis) {
      const a = v.a
      v.tm += dt
      a.t += dt
      switch (v.st) {
        case 0:
          if (v.tm >= v.delay) { v.st = 1; v.tm = 0 }
          break
        case 1: {
          const p = v.tm / 2.2
          a.beam = Math.sin(Math.PI * clamp01(p))
          a.vis = ease(p) * (0.8 + 0.2 * Math.sin(v.tm * 40))
          if (p >= 1) { v.st = 2; v.tm = 0; a.vis = 1; a.beam = 0 }
          break
        }
        case 2: {
          if (v.pause > 0) {
            v.pause -= dt
            a.pose = 'stand'
          } else if (v.goals.length) {
            const g = v.goals[0]
            if (walkTo(a, g.x, g.y, 1.1, dt)) { v.goals.shift(); v.pause = rr(this.rand, 0.8, 2.2) }
          } else if (v.tm > v.stay && walkTo(a, v.pad.x, v.pad.y, 1.1, dt)) { v.st = 3; v.tm = 0 }
          else if (v.tm <= v.stay) a.pose = 'stand'
          break
        }
        case 3: {
          a.pose = 'stand'
          a.view = 'front'
          const p = v.tm / 2.0
          a.beam = Math.sin(Math.PI * clamp01(p))
          a.vis = 1 - ease(p) * (0.85 + 0.15 * Math.sin(v.tm * 40))
          if (p >= 1) { v.st = 4; a.vis = 0; a.beam = 0 }
          break
        }
        default:
          break
      }
      if (v.st < 4) live++
    }
    if (live === 0) this.done = true
  }
}

// --- viewscreen hail -----------------------------------------------------------------------------

export const HAIL_LEN = 9.5

export class HailEv implements Ev {
  done = false
  actors: Ext[] = []
  t = 0
  readonly alien: 'klingon' | 'romulan'
  readonly ship: boolean
  constructor(rand: Rand, era: Era) {
    this.alien = era === 'tos' ? 'klingon' : rand() < 0.85 ? 'romulan' : 'klingon'
    this.ship = rand() < 0.6
  }
  update(dt: number): void {
    this.t += dt
    if (this.t >= HAIL_LEN) this.done = true
  }
  /** 0..1 how strongly the red-alert light is on. */
  alert(): number {
    if (this.t < 0.3 || this.t > 6.6) return 0
    const edge = Math.min(1, (this.t - 0.3) / 0.5, (6.6 - this.t) / 0.8)
    const s = Math.sin(((this.t - 0.3) / 0.95) * Math.PI)
    return edge * s * s
  }
}

// --- tribbles --------------------------------------------------------------------------------------

interface Door {
  a: RoomId
  b: RoomId
  pa: Pt
  pb: Pt
}
const DOOR_LINKS: Door[] = [
  { a: 'server', b: 'lounge', pa: { x: 5.5, y: 11.5 }, pb: { x: 6.5, y: 11.5 } },
  { a: 'lounge', b: 'pantry', pa: { x: 15.5, y: 11.5 }, pb: { x: 16.5, y: 11.5 } },
  { a: 'dev', b: 'server', pa: { x: 4, y: 7.5 }, pb: { x: 4, y: 8.5 } },
  { a: 'dev', b: 'lounge', pa: { x: 9, y: 7.5 }, pb: { x: 9, y: 8.5 } },
  { a: 'meeting', b: 'lounge', pa: { x: 14, y: 7.5 }, pb: { x: 14, y: 8.5 } },
  { a: 'meeting', b: 'pantry', pa: { x: 19.3, y: 7.5 }, pb: { x: 19.3, y: 8.5 } },
  { a: 'dev', b: 'meeting', pa: { x: 10.5, y: 4 }, pb: { x: 11.5, y: 4 } }
]
const ROOM_BOX: Record<RoomId, { x0: number; x1: number; y0: number; y1: number }> = {
  dev: { x0: 0.8, x1: 10.4, y0: 0.9, y1: 7.4 },
  meeting: { x0: 11.6, x1: 19.2, y0: 0.9, y1: 7.4 },
  server: { x0: 1.4, x1: 5.4, y0: 8.7, y1: 13.2 },
  lounge: { x0: 6.6, x1: 15.4, y0: 8.7, y1: 13.2 },
  pantry: { x0: 16.6, x1: 19.3, y0: 8.7, y1: 13.2 }
}
const FURS: Array<[string, string]> = [['#8a6a4a', '#b8946a'], ['#e6d6b6', '#fff2d8'], ['#9c8672', '#c8b496'], ['#6e5640', '#9a7a58']]
const RACKS = [9.55, 10.55, 11.55, 12.55, 13.4]

interface Trib {
  a: Ext
  path: Pt[]
  wait: number
  jump: number
  speed: number
  age: number
  outAt: number
  out: number
  vx: number
  vy: number
  fling: number
  hopT: number
}

export class TribbleEv implements Ev {
  done = false
  actors: Ext[] = []
  private readonly tribs: Trib[] = []
  private t = 0
  private n = 0
  private spawnLeft = 0
  private spawnT = 0
  private door: Ext | null = null
  private readonly rack: number
  private breed = 2.5
  private readonly cap: number
  constructor(
    private readonly rand: Rand,
    readonly mode: 'cameo' | 'flood'
  ) {
    this.rack = pick(rand, RACKS)
    this.cap = mode === 'flood' ? 26 : 11
    if (mode === 'flood') {
      this.door = spawn('trek-rack', LOOKS[0], 'rackdoor', 1.05, this.rack + 0.05)
      this.actors.push(this.door)
      this.spawnLeft = 22
    } else {
      const room: RoomId = pick(rand, ['lounge', 'lounge', 'server', 'pantry'] as RoomId[])
      const b = ROOM_BOX[room]
      for (let i = 0, k = 2 + Math.floor(rand() * 2); i < k; i++) this.add(rr(rand, b.x0, b.x1), rr(rand, b.y0, b.y1), 0)
    }
  }

  private add(gx: number, gy: number, fling: number): Trib {
    const [f1, f2] = pick(this.rand, FURS)
    const a = spawn(`trek-tribble-${this.n++}`, LOOKS[0], 'tribble', gx, gy, rr(this.rand, 1.25, 1.55), 1.35)
    a.fur = f1
    a.fur2 = f2
    a.vis = 0
    a.flash = 0.35
    const tr: Trib = { a, path: [], wait: rr(this.rand, 0, 0.8), jump: rr(this.rand, 1, 4), speed: rr(this.rand, 1.5, 2.4), age: 0, outAt: -1, out: 0, vx: 0, vy: 0, fling, hopT: 0 }
    if (fling > 0) {
      tr.vx = rr(this.rand, 1.2, 3.4)
      tr.vy = rr(this.rand, -2.2, 2.2)
    }
    this.tribs.push(tr)
    this.actors.push(a)
    return tr
  }

  private route(tr: Trib): void {
    const a = tr.a
    const room = roomAt(a.gx, a.gy).id
    const here = ROOM_BOX[room]
    if (this.rand() < 0.3) {
      const links = DOOR_LINKS.filter((d) => d.a === room || d.b === room)
      const d = pick(this.rand, links)
      const [from, to, other] = d.a === room ? [d.pa, d.pb, d.b] : [d.pb, d.pa, d.a]
      const ob = ROOM_BOX[other]
      tr.path = [from, to, { x: rr(this.rand, ob.x0, ob.x1), y: rr(this.rand, ob.y0, ob.y1) }]
    } else {
      tr.path = [{ x: rr(this.rand, here.x0, here.x1), y: rr(this.rand, here.y0, here.y1) }]
    }
  }

  update(dt: number, cut: boolean): void {
    this.t += dt
    const flood = this.mode === 'flood'
    if (this.door) {
      const open = this.t > 1.5
      this.door.hop = open ? Math.min(1, (this.t - 1.5) / 0.25) : 0
      this.door.flash = open ? 0 : this.t < 0.1 ? 0 : 1
      this.door.vis = cut ? 0 : 1
      this.door.t += dt
      if (open && this.spawnLeft > 0) {
        this.spawnT -= dt
        while (this.spawnT <= 0 && this.spawnLeft > 0) {
          this.spawnT += 0.13
          this.spawnLeft--
          this.add(1.5, this.rack + rr(this.rand, 0.1, 0.9), 1)
        }
      }
    }
    // breeding (cameo): a tribble now and then has a baby
    if (!flood) {
      this.breed -= dt
      if (this.breed <= 0 && this.t < 24) {
        this.breed = rr(this.rand, 2, 3.5)
        const live = this.tribs.filter((x) => x.outAt < 0 && x.age > 1.5)
        if (live.length && this.tribs.length < this.cap) {
          const p = pick(this.rand, live).a
          this.add(p.gx + rr(this.rand, -0.4, 0.4), p.gy + rr(this.rand, -0.3, 0.3), 0)
        }
      }
    }
    // beam / pop them away towards the end, staggered
    const endAt = flood ? 17 : 22
    for (const tr of this.tribs) {
      if (tr.outAt < 0 && this.t > endAt && this.rand() < dt * (flood ? 0.45 : 0.5)) tr.outAt = this.t
    }
    for (const tr of this.tribs) {
      const a = tr.a
      a.t += dt
      tr.age += dt
      a.flash = Math.max(0, a.flash - dt)
      if (tr.age < 0.3) a.vis = clamp01(tr.age / 0.3)
      if (tr.fling > 0) {
        // pouring out of the rack in an arc
        tr.fling -= dt * 1.1
        a.gx += tr.vx * dt
        a.gy += tr.vy * dt
        tr.vx *= 1 - dt * 1.8
        tr.vy *= 1 - dt * 1.8
        const u = clamp01(1 - tr.fling)
        a.hop = Math.max(0, Math.sin(u * Math.PI * 2) * 5 * (1 - u * 0.5))
        continue
      }
      if (tr.outAt >= 0) {
        tr.out = (this.t - tr.outAt) / 1.1
        a.beam = Math.sin(Math.PI * clamp01(tr.out))
        a.vis = 1 - ease(tr.out)
        continue
      }
      tr.wait -= dt
      tr.jump -= dt
      if (tr.wait <= 0) {
        if (!tr.path.length) {
          this.route(tr)
          tr.wait = rr(this.rand, 0.1, 1.4)
        } else {
          const p = tr.path[0]
          if (walkTo(a, p.x, p.y, tr.speed, dt)) tr.path.shift()
        }
      }
      a.pose = 'stand'
      if (tr.jump <= 0) {
        // a squeaky hop
        tr.jump = rr(this.rand, 2.5, 6)
        tr.hopT = 0.01
      }
      if (tr.hopT > 0) {
        tr.hopT += dt * 11
        if (tr.hopT > 6.28) tr.hopT = 0
      }
      a.hop = tr.hopT > 0 ? Math.abs(Math.sin(tr.hopT / 2)) * 3.2 : 0
    }
    // dead ones leave
    for (let i = this.tribs.length - 1; i >= 0; i--) {
      const tr = this.tribs[i]
      if (tr.outAt >= 0 && tr.out >= 1) {
        this.tribs.splice(i, 1)
        this.actors.splice(this.actors.indexOf(tr.a), 1)
      }
    }
    if (this.t > endAt && this.tribs.length === 0 && this.spawnLeft === 0) this.done = true
    if (this.t > 45) this.done = true
  }
}

// --- phaser fight -----------------------------------------------------------------------------------

interface Shot {
  from: Ext
  to: Ext
  age: number
  dur: number
  hit: boolean
  col: string
  off: number
}

type FightPhase = 'arrive' | 'fight' | 'after' | 'leave' | 'over'

export class FightEv implements Ev {
  done = false
  actors: Ext[] = []
  readonly foes: Ext[] = []
  readonly redshirts: Ext[] = []
  readonly officer: Ext
  readonly shots: Shot[] = []
  readonly sparks: Array<{ a: Ext; age: number; ring: boolean }> = []
  /** Order in which bodies fell (ids), for tests. */
  readonly fallen: string[] = []
  phase: FightPhase = 'arrive'
  private t = 0
  private pt = 0
  private shotT = 0
  private readonly base = new Map<Ext, Pt>()
  private readonly jitter = new Map<Ext, number>()
  private readonly delay = new Map<Ext, number>()
  constructor(
    private readonly rand: Rand,
    private readonly era: Era,
    room: 'lounge' | 'meeting' = 'lounge'
  ) {
    const c = room === 'lounge' ? { x: 11, y: 11 } : { x: 15.5, y: 4.5 }
    const nFoe = 2 + (rand() < 0.5 ? 1 : 0)
    const nRed = 2
    const d = 1.7
    const place = (a: Ext, side: number, i: number, n: number): void => {
      const s = (i - (n - 1) / 2) * 1.15
      const gx = c.x + side * d + s * 1.1
      const gy = c.y - side * d + s * 0.35
      a.gx = gx
      a.gy = gy
      this.base.set(a, { x: gx, y: gy })
      this.jitter.set(a, rr(rand, 0.3, 1.2))
      this.delay.set(a, rr(rand, 0, 0.9))
      a.vis = 0
      a.flip = side < 0
      this.actors.push(a)
    }
    for (let i = 0; i < nFoe; i++) {
      const kind: Kind = era === 'tos' ? 'klingon' : rand() < 0.65 ? 'romulan' : 'klingon'
      const a = spawn(`trek-foe-${i}`, makeLook(kind, era, rand), kind, 0, 0)
      this.foes.push(a)
      place(a, -1, i, nFoe)
    }
    for (let i = 0; i < nRed; i++) {
      const a = spawn(`trek-red-${i}`, makeLook('redshirt', era, rand), 'redshirt', 0, 0)
      this.redshirts.push(a)
      place(a, 1, i, nRed + 1)
    }
    this.officer = spawn('trek-officer', makeLook('officer', era, rand), 'officer', 0, 0)
    place(this.officer, 1, nRed, nRed + 1)
  }

  private everyone(): Ext[] {
    return [...this.foes, ...this.redshirts, this.officer]
  }

  private alive(list: Ext[]): Ext[] {
    return list.filter((a) => a.fall === 0)
  }

  private knockDown(a: Ext): void {
    if (a.fall > 0) return
    a.fall = 0.001
    a.fallDir = a.flip ? -1 : 1
    a.gun = 0
    a.pose = 'stand'
    this.fallen.push(a.id)
    this.sparks.push({ a, age: 0, ring: true })
  }

  private fire(): void {
    const redsDown = this.alive(this.redshirts).length === 0
    const crew = this.alive([...this.redshirts, this.officer])
    const foes = this.alive(this.foes)
    if (!foes.length) return
    const foeSide = this.rand() < 0.5
    let from: Ext
    let to: Ext
    let hit = false
    if (foeSide) {
      from = pick(this.rand, foes)
      const reds = this.alive(this.redshirts)
      to = reds.length && this.rand() < 0.8 ? pick(this.rand, reds) : pick(this.rand, crew)
      hit = to.kind === 'redshirt' && this.rand() < 0.65
    } else {
      from = pick(this.rand, crew)
      to = pick(this.rand, foes)
      // redshirts always fall before anyone else: the foes only go down once they are all gone
      hit = redsDown && from === this.officer && this.rand() < 0.75
    }
    const dir = to.gx - to.gy - (from.gx - from.gy) >= 0 ? 1 : -1
    from.gun = dir
    from.flip = dir < 0
    from.flash = 0.16
    this.shots.push({ from, to, age: 0, dur: 0.24, hit, col: foeSide ? (this.era === 'tos' ? '#ff9a3a' : '#7dff7a') : this.era === 'tos' ? '#ff5a8a' : '#6ab8ff', off: rr(this.rand, -1, 1) })
  }

  update(dt: number): void {
    this.t += dt
    this.pt += dt
    const all = this.everyone()
    for (const a of all) {
      a.t += dt
      a.flash = Math.max(0, a.flash - dt)
      if (a.fall > 0) a.fall = Math.min(1, a.fall + dt / 0.45)
    }
    for (const s of this.sparks) s.age += dt
    for (let i = this.sparks.length - 1; i >= 0; i--) if (this.sparks[i].age > 0.6) this.sparks.splice(i, 1)

    if (this.phase === 'arrive') {
      let all1 = true
      for (const a of all) {
        const p = (this.pt - (this.delay.get(a) ?? 0)) / 1.8
        a.beam = p > 0 && p < 1 ? Math.sin(Math.PI * p) : 0
        a.vis = ease(p) * (p < 1 ? 0.8 + 0.2 * Math.sin(this.pt * 40) : 1)
        if (p < 1) all1 = false
      }
      if (all1) { this.phase = 'fight'; this.pt = 0; this.shotT = 0.3 }
    } else if (this.phase === 'fight') {
      // strafe about the spot, facing the other side
      for (const a of all) {
        if (a.fall > 0) continue
        const b = this.base.get(a) as Pt
        const j = this.jitter.get(a) ?? 0.5
        const tx = b.x + Math.sin(this.t * 1.3 + a.seed * 9) * j
        const ty = b.y + Math.cos(this.t * 1.1 + a.seed * 7) * j
        const moving = Math.hypot(tx - a.gx, ty - a.gy) > 0.12
        const f = a.flip
        walkTo(a, tx, ty, 0.9, dt)
        if (!moving) a.pose = 'stand'
        a.flip = f // keep facing the enemy
        a.view = 'front'
        if (a.flash === 0 && a.pose === 'stand') a.gun = a.gun || (a.flip ? -1 : 1)
      }
      this.shotT -= dt
      if (this.shotT <= 0) {
        this.shotT = rr(this.rand, 0.5, 0.85)
        this.fire()
      }
      for (let i = this.shots.length - 1; i >= 0; i--) {
        const s = this.shots[i]
        const before = s.age
        s.age += dt
        if (before < s.dur && s.age >= s.dur) {
          if (s.hit) this.knockDown(s.to)
          else this.sparks.push({ a: s.to, age: 0, ring: false })
        }
        if (s.age > s.dur + 0.25) this.shots.splice(i, 1)
      }
      const force = this.pt > 16
      if (force) for (const a of [...this.redshirts, ...this.foes]) this.knockDown(a)
      if (this.alive(this.foes).length === 0) { this.phase = 'after'; this.pt = 0 }
    } else if (this.phase === 'after') {
      for (const a of this.alive(all)) {
        a.pose = 'stand'
        a.gun = 0
      }
      this.officer.mood = 'done'
      for (let i = this.shots.length - 1; i >= 0; i--) {
        this.shots[i].age += dt
        if (this.shots[i].age > 0.6) this.shots.splice(i, 1)
      }
      if (this.pt > 2.6) { this.phase = 'leave'; this.pt = 0 }
    } else if (this.phase === 'leave') {
      this.officer.mood = 'none'
      let finished = true
      for (const a of all) {
        const p = (this.pt - (this.delay.get(a) ?? 0) * 0.6) / 1.8
        a.beam = p > 0 && p < 1 ? Math.sin(Math.PI * p) : 0
        a.vis = 1 - ease(p)
        if (p < 1) finished = false
      }
      if (finished) { this.phase = 'over'; this.done = true }
    }
  }
}

// =============================================================================================
// Rendering
// =============================================================================================

/** Extra drawing in the actor's own space: alien features, phaser, beam, bodies on the floor, tribbles. */
function renderExtra(a: Ext, ctx: Ctx): void {
  if (a.kind === 'tribble') return drawTribble(a, ctx)
  if (a.kind === 'rackdoor') return drawRackDoor(a, ctx)
  if (a.fall > 0) {
    ctx.save()
    ctx.globalAlpha = a.vis
    const f = ease(a.fall)
    ctx.translate(0, -4 * f)
    ctx.rotate(-a.fallDir * (Math.PI / 2) * f)
    drawCharacter(ctx, 0, 0, a.look, { pose: 'stand', view: 'front', flip: a.flip, t: 0, mood: 'fail', lift: 0 })
    drawFeatures(ctx, a.kind, a.t)
    ctx.restore()
  } else {
    drawFeatures(ctx, a.kind, a.t)
    if (a.gun) drawGun(ctx, a.gun, a.flash, a.look.outfit === 'tng')
  }
  if (a.beam > 0.01) drawBeam(ctx, a.beam, a.t, a.kind === 'romulan' ? '#9dffb0' : '#9fe8ff')
}

/** Alien features over the standard sprite (front view; head centre about 17 px above the feet). */
function drawFeatures(ctx: Ctx, kind: Kind, t: number): void {
  const R = (c: string, x: number, y: number, w: number, h: number): void => {
    ctx.fillStyle = c
    ctx.fillRect(x, y, w, h)
  }
  switch (kind) {
    case 'klingon':
      R('#3a2a18', -4.5, -20.5, 9, 1) // heavy brow
      R('#5a4326', -2.5, -22, 0.5, 1.5)
      R('#5a4326', -0.5, -22, 0.5, 1.5)
      R('#5a4326', 1.5, -22, 0.5, 1.5)
      R('#0e0a08', -3.5, -15.5, 7, 1) // moustache
      R('#0e0a08', -3, -14.5, 6, 2.5) // beard
      R('#0e0a08', -1.5, -12, 3, 1)
      break
    case 'romulan':
      R('#4a5058', -5, -23, 10, 2.5) // helmet
      R('#2a2e34', -5.5, -21, 11, 1)
      R('#6a7078', -0.5, -24, 1, 1.5)
      R('#a9c8a0', -6.5, -19, 1, 2.5) // pointed ears
      R('#a9c8a0', -7, -21, 0.5, 2)
      R('#a9c8a0', 5.5, -19, 1, 2.5)
      R('#a9c8a0', 6.5, -21, 0.5, 2)
      R('#1a1a1a', -4.5, -20, 3, 0.5)
      R('#1a1a1a', 1.5, -20, 3, 0.5)
      break
    case 'vulcan':
      R('#e8d2a8', -6.5, -19.5, 1, 2.5)
      R('#e8d2a8', -7, -21.5, 0.5, 2.5)
      R('#e8d2a8', 5.5, -19.5, 1, 2.5)
      R('#e8d2a8', 6.5, -21.5, 0.5, 2.5)
      R('#14100e', -4.5, -19.5, 3, 0.5)
      R('#14100e', 1.5, -19.5, 3, 0.5)
      break
    case 'andorian': {
      const w = Math.sin(t * 3) * 0.4
      R('#e8ecf4', -3.5, -24.5, 0.8, 3)
      R('#e8ecf4', -4.5 + w, -26.5, 1, 2.2)
      R('#e8ecf4', 2.7, -24.5, 0.8, 3)
      R('#e8ecf4', 3.5 - w, -26.5, 1, 2.2)
      break
    }
    case 'ferengi':
      R('#d08a50', -9, -20, 3.5, 4.5) // big ears
      R('#a8683a', -8, -19, 1.5, 2.5)
      R('#d08a50', 5.5, -20, 3.5, 4.5)
      R('#a8683a', 6.5, -19, 1.5, 2.5)
      R('#a8683a', -4, -20, 8, 0.5)
      break
    default:
      break
  }
}

function drawGun(ctx: Ctx, side: number, flash: number, tng: boolean): void {
  const x = side > 0 ? 5.5 : -8.5
  ctx.fillStyle = '#2b2f3a'
  ctx.fillRect(x, -11.5, 3, 1.5)
  ctx.fillStyle = tng ? '#9aa4b8' : '#c8ccd6'
  ctx.fillRect(x + (side > 0 ? 0.5 : 1.5), -12, 1, 0.8)
  if (flash > 0) {
    ctx.fillStyle = '#fff4c0'
    const mx = side > 0 ? x + 3 : x - 2
    ctx.fillRect(mx, -12.2, 2, 2.4)
  }
}

/** The transporter effect: a pad ring, a shimmering column, rising sparkles and a sweeping band. */
export function drawBeam(ctx: Ctx, p: number, t: number, tint: string): void {
  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  ctx.fillStyle = tint
  ctx.globalAlpha = 0.85 * p
  ctx.fillRect(-9, -1, 18, 2)
  ctx.fillRect(-7, -2, 14, 1)
  ctx.fillRect(-7, 1, 14, 1)
  const h = 31
  for (let i = -7; i <= 7; i += 1) {
    ctx.globalAlpha = p * (0.22 + 0.45 * hash(i * 3.1 + Math.floor(t * 18)))
    ctx.fillRect(i, -h, 1, h)
  }
  ctx.fillStyle = '#ffffff'
  for (let k = 0; k < 16; k++) {
    const ph = (t * 0.8 + k * 0.37) % 1
    ctx.globalAlpha = p * (1 - ph) * 0.95
    ctx.fillRect(Math.round(Math.sin(k * 12.9) * 7), -ph * h, 1, 1)
  }
  const band = (t * 1.6) % 1
  ctx.globalAlpha = p * 0.6
  ctx.fillRect(-7, -band * h, 14, 1.5)
  ctx.restore()
}

function drawTribble(a: Ext, ctx: Ctx): void {
  ctx.save()
  ctx.globalAlpha = a.vis
  const lift = a.hop
  ctx.fillStyle = `rgba(10,12,24,${0.3 - lift * 0.03})`
  ctx.fillRect(-3, -0.5, 6, 1)
  const cy = -lift
  const hh = 10
  for (let i = 0; i < hh; i++) {
    const ey = ((i + 0.5) / hh) * 2 - 1
    const w = Math.round(6.8 * Math.sqrt(1 - ey * ey) * 2) / 2
    const y = cy - 5 + i * 0.5
    ctx.fillStyle = a.fur
    ctx.fillRect(-w / 2, y, w, 0.5)
    if (i < 4) {
      ctx.fillStyle = a.fur2
      ctx.fillRect(-w / 2 + 0.5, y, Math.max(0, w / 2 - 0.5), 0.5)
    }
  }
  // fuzz: specks round the rim and a few that drift as it rolls
  ctx.fillStyle = a.fur
  for (let k = 0; k < 9; k++) {
    const an = k * 0.7 + a.seed * 6.28 + Math.sin(a.t * 6) * 0.15
    ctx.fillRect(Math.round(Math.cos(an) * 3.6 * 2) / 2, cy - 2.5 + Math.round(Math.sin(an) * 2.8 * 2) / 2, 0.5, 0.5)
  }
  ctx.fillStyle = 'rgba(40,24,12,0.45)'
  for (let k = 0; k < 6; k++) {
    const ph = a.t * 4 * (a.seed > 0.5 ? 1 : -1) + k * 1.9
    ctx.fillRect(Math.round(Math.sin(ph) * 2.4 * 2) / 2, cy - 2.5 + Math.round(Math.cos(k * 2.7) * 1.6 * 2) / 2, 0.5, 0.5)
  }
  if (a.flash > 0) {
    ctx.globalAlpha = Math.min(1, a.flash * 3)
    ctx.fillStyle = '#ffffff'
    const r = 3 + (0.35 - a.flash) * 12
    ctx.fillRect(-r, cy - 2.5, 1, 1)
    ctx.fillRect(r, cy - 2.5, 1, 1)
    ctx.fillRect(0, cy - 2.5 - r, 1, 1)
    ctx.fillRect(0, cy - 2.5 + r * 0.5, 1, 1)
  }
  ctx.restore()
  if (a.beam > 0.01) drawBeam(ctx, a.beam * 0.7, a.t, '#ffe9b0')
}

/** A rack door on the engineering wall at gx = 0.9 that shakes, then bursts open. */
function drawRackDoor(a: Ext, ctx: Ctx): void {
  if (a.vis <= 0) return
  ctx.save()
  ctx.globalAlpha = 1
  ctx.translate(-1.6, -0.8)
  ctx.transform(-1, 0.5, 0, 1, 0, 0) // the plane gx = const: along +gy, x goes left and y down
  const open = a.hop
  const sh = a.flash > 0 ? Math.sin(a.t * 60) * 0.7 : 0
  ctx.translate(sh, 0)
  if (open <= 0) {
    ctx.fillStyle = a.flash > 0 ? 'rgba(255,200,120,0.5)' : 'rgba(0,0,0,0)'
    ctx.fillRect(-6, -29, 12, 26)
    ctx.fillStyle = '#ffffff'
    for (let i = 0; i < 4; i++) ctx.fillRect(-5 + hash(i + Math.floor(a.t * 20)) * 10, -26 + hash(i * 9 + Math.floor(a.t * 20)) * 22, 1, 1)
  } else {
    ctx.fillStyle = '#05060a'
    ctx.fillRect(-6, -29, 12, 26)
    ctx.fillStyle = '#d9a35a'
    ctx.fillRect(-6, -29, 12, 1)
    ctx.fillRect(-6, -4, 12, 1)
    ctx.fillStyle = '#6a4a32'
    for (let i = 0; i < 18; i++) ctx.fillRect(-5.5 + hash(i * 3.3) * 10.5, -9 - hash(i * 7.7) * 16, 1.5, 1.5)
    ctx.fillStyle = '#b8946a'
    for (let i = 0; i < 10; i++) ctx.fillRect(-5.5 + hash(i * 5.1) * 10.5, -7 - hash(i * 2.9) * 12, 1, 1)
    // the bent door flapping on its hinge
    ctx.fillStyle = '#59606c'
    ctx.fillRect(6, -29, 2.5 * (1 - open * 0.6), 26)
    ctx.fillStyle = '#3a3f49'
    ctx.fillRect(7, -27, 1, 22)
  }
  ctx.restore()
}

// --- the viewscreen ----------------------------------------------------------------------------------

const SCR_W = 62
const SCR_H = 20
let scr: HTMLCanvasElement | null = null

function screenCanvas(): CanvasRenderingContext2D | null {
  if (!scr) {
    if (typeof document === 'undefined') return null
    scr = document.createElement('canvas')
    scr.width = SCR_W * 2
    scr.height = SCR_H * 2
  }
  const g = scr.getContext('2d')
  if (!g) return null
  g.setTransform(2, 0, 0, 2, 0, 0)
  g.imageSmoothingEnabled = false
  return g
}

/** A head drawn row by row (1 px each) from a table of half-widths, centred on cx. */
function headRows(g: Ctx, cx: number, top: number, halves: number[], color: string, shade: string): void {
  halves.forEach((h, i) => {
    g.fillStyle = color
    g.fillRect(cx - h, top + i, h * 2, 1)
    g.fillStyle = shade
    g.fillRect(cx + h - 2, top + i, 2, 1)
  })
}

const HEAD = [5, 7, 8, 8.5, 9, 9, 9, 9, 9, 9, 8.5, 8.5, 8, 7.5, 7, 6, 5, 3.5, 2]

function drawKlingon(g: Ctx, t: number, talk: number): void {
  const R = (c: string, x: number, y: number, w: number, h: number): void => {
    g.fillStyle = c
    g.fillRect(x, y, w, h)
  }
  const cx = SCR_W / 2
  R('#4a3a22', cx - 24, 16, 48, 4) // shoulders: a gold-green tunic and a sash
  R('#8a7a2a', cx - 20, 16, 6, 4)
  R('#2a2418', cx - 11, 16.5, 22, 3.5)
  headRows(g, cx, 0.5, HEAD, '#c4964e', '#9a7236')
  R('#0e0a08', cx - 9.5, 0, 19, 4) // hair
  R('#0e0a08', cx - 10, 3, 2.5, 7)
  R('#0e0a08', cx + 7.5, 3, 2.5, 7)
  for (const dx of [-5.5, -2.5, 1, 4.5]) R('#6a4a22', cx + dx, 3.5, 1, 3) // forehead ridges
  R('#2a1608', cx - 8, 6.5, 16, 1.5) // heavy brow
  R('#2a1608', cx - 8, 6, 5, 1)
  R('#2a1608', cx + 3, 6, 5, 1)
  R('#ffe060', cx - 6.5, 8, 4.5, 1.5) // eyes
  R('#ffe060', cx + 2, 8, 4.5, 1.5)
  R('#d02a18', cx - 5, 8, 1.5, 1.5)
  R('#d02a18', cx + 3.5, 8, 1.5, 1.5)
  R('#9a7236', cx - 1, 9.5, 2.5, 4) // nose
  R('#0e0a08', cx - 7, 12.5, 14, 1.5) // moustache
  R('#0e0a08', cx - 6, 14, 12, 4)
  R('#0e0a08', cx - 3, 18, 6, 2)
  R('#5a1010', cx - 3, 14.5, 6, 0.5 + talk * 1.8) // mouth
  if (talk > 0.5) R('#f0ead8', cx - 2.5, 14.5, 5, 0.6)
  void t
}

function drawRomulan(g: Ctx, t: number, talk: number): void {
  const R = (c: string, x: number, y: number, w: number, h: number): void => {
    g.fillStyle = c
    g.fillRect(x, y, w, h)
  }
  const cx = SCR_W / 2
  R('#3a424c', cx - 24, 16, 48, 4) // armoured collar
  R('#5a626e', cx - 20, 16, 40, 1.5)
  R('#7a8290', cx - 6, 17, 12, 3)
  headRows(g, cx, 0.5, HEAD, '#a4cc98', '#7ea878')
  R('#a4cc98', cx - 12, 8, 3.5, 1.5) // pointed ears
  R('#a4cc98', cx - 13, 5, 2, 4)
  R('#a4cc98', cx - 13.5, 3, 1, 3)
  R('#a4cc98', cx + 8.5, 8, 3.5, 1.5)
  R('#a4cc98', cx + 11, 5, 2, 4)
  R('#a4cc98', cx + 12.5, 3, 1, 3)
  R('#505864', cx - 10, 0, 20, 5) // helmet with a ridge
  R('#2a2e36', cx - 10.5, 4.5, 21, 1.5)
  R('#8a929e', cx - 1.5, -1, 3, 3)
  R('#1a1a1a', cx - 8, 6.5, 6, 1) // angled brows
  R('#1a1a1a', cx + 2, 6.5, 6, 1)
  R('#1a1a1a', cx - 3.5, 7.5, 2, 1)
  R('#1a1a1a', cx + 1.5, 7.5, 2, 1)
  R('#f0f4c8', cx - 6, 8.5, 4, 1.5) // eyes
  R('#f0f4c8', cx + 2, 8.5, 4, 1.5)
  R('#1a2a14', cx - 4.5, 8.5, 1.5, 1.5)
  R('#1a2a14', cx + 3, 8.5, 1.5, 1.5)
  R('#7ea878', cx - 1, 10, 2, 3.5) // nose
  R('#2e5a34', cx - 3.5, 14.5, 7, 0.6 + talk * 1.6) // mouth
  void t
}

function drawWarship(g: Ctx, era: Era, alien: 'klingon' | 'romulan', t: number): void {
  const cx = SCR_W / 2 + Math.sin(t * 1.5) * 3
  const col = alien === 'romulan' ? '#2d6b3a' : '#4a5a3a'
  g.fillStyle = col
  g.beginPath()
  if (alien === 'romulan') {
    // a warbird: two big swept wings and a neck
    g.moveTo(cx - 20, 4)
    g.lineTo(cx - 3, 9)
    g.lineTo(cx + 3, 9)
    g.lineTo(cx + 20, 4)
    g.lineTo(cx + 14, 14)
    g.lineTo(cx + 3, 12)
    g.lineTo(cx + 2, 17)
    g.lineTo(cx - 2, 17)
    g.lineTo(cx - 3, 12)
    g.lineTo(cx - 14, 14)
  } else {
    // a bird-of-prey: bulbous head, swept down wings
    g.moveTo(cx - 18, 14)
    g.lineTo(cx - 6, 8)
    g.lineTo(cx + 6, 8)
    g.lineTo(cx + 18, 14)
    g.lineTo(cx + 6, 11)
    g.lineTo(cx + 5, 16)
    g.lineTo(cx - 5, 16)
    g.lineTo(cx - 6, 11)
  }
  g.closePath()
  g.fill()
  g.fillStyle = era === 'tos' ? '#8ad07a' : '#b8ffb0'
  g.fillRect(cx - 1, 9, 2, 1)
}

/** Paint the hail picture into the viewscreen canvas for hail time `t`. */
export function paintHail(g: Ctx, ev: HailEv, era: Era): void {
  const t = ev.t
  g.clearRect(0, 0, SCR_W, SCR_H)
  g.fillStyle = ev.alien === 'romulan' ? '#122a1a' : '#2a1e12'
  g.fillRect(0, 0, SCR_W, SCR_H)
  const faceOn = t > 1.2 && t < 7.4 && !(t > 3.05 && t < 3.25) && !(t > 5.2 && t < 5.35)
  const shipOn = ev.ship && t > 6.0 && t < 7.4
  if (shipOn) drawWarship(g, era, ev.alien, t)
  else if (faceOn) {
    const talk = Math.sin(t * 13) > 0.1 && (Math.floor(t * 1.7) % 3 !== 2) ? 1 : 0
    if (ev.alien === 'klingon') drawKlingon(g, t, talk)
    else drawRomulan(g, t, talk)
  }
  // static: heavy at the start and the end, a little all the time
  const heavy = t < 1.2 ? 1 : t > 7.4 ? clamp01((t - 7.4) / 0.6) : 0.12 + (faceOn ? 0 : 0.5)
  const n = Math.round(10 + heavy * 90)
  for (let i = 0; i < n; i++) {
    const k = Math.floor(t * 24) * 131 + i
    g.fillStyle = hash(k * 1.7) > 0.5 ? 'rgba(235,240,245,0.75)' : 'rgba(20,24,30,0.8)'
    g.fillRect(Math.floor(hash(k) * SCR_W), Math.floor(hash(k + 77) * SCR_H), 1 + Math.floor(hash(k + 5) * 4), 1)
  }
  g.fillStyle = 'rgba(0,0,0,0.28)'
  for (let y = 0; y < SCR_H; y += 2) g.fillRect(0, y, SCR_W, 1) // scanlines
  const roll = (t * 6) % (SCR_H + 8) - 4
  g.fillStyle = 'rgba(255,255,255,0.12)'
  g.fillRect(0, roll, SCR_W, 3)
  if (t > 7.8) {
    g.fillStyle = `rgba(0,0,0,${clamp01((t - 8.2) / 1.0)})`
    g.fillRect(0, 0, SCR_W, SCR_H)
  }
}

/** Draws the screen canvas onto a vertical plane gy = const (shear 1:2, like the wall art). */
function paintOnPlane(ctx: Ctx, gx0: number, gx1: number, gy: number, z0: number, z1: number, minX: number, minY: number, smooth: boolean): void {
  if (!scr) return
  const p = project(gx0, gy, z1)
  ctx.save()
  ctx.imageSmoothingEnabled = smooth
  ctx.translate(p.x - minX, p.y - minY)
  ctx.transform(1, 0.5, 0, 1, 0, 0)
  ctx.drawImage(scr, 0, 0, (gx1 - gx0) * 16, z1 - z0)
  ctx.restore()
}

function drawShots(ctx: Ctx, ev: FightEv, v: View): void {
  const k = v.k
  for (const s of ev.shots) {
    const a = v.feet(s.from)
    const b = v.feet(s.to)
    const dir = s.from.gun || 1
    const x0 = a.x + dir * 9 * k
    const y0 = a.y - 11.4 * k
    const miss = s.hit ? 0 : s.off * 9 * k
    const x1 = b.x + (s.hit ? 0 : miss)
    const y1 = b.y - 11 * k + (s.hit ? 0 : s.off * 4 * k)
    const life = s.age / s.dur
    if (life < 1) {
      // the beam streaks from the muzzle to the target
      const head = Math.min(1, life * 1.6)
      const tail = Math.max(0, life * 1.6 - 0.6)
      const ax = x0 + (x1 - x0) * tail
      const ay = y0 + (y1 - y0) * tail
      const bx = x0 + (x1 - x0) * head
      const by = y0 + (y1 - y0) * head
      ctx.lineCap = 'round'
      ctx.strokeStyle = s.col
      ctx.globalAlpha = 0.55
      ctx.lineWidth = 2.4 * Math.max(0.6, k)
      ctx.beginPath()
      ctx.moveTo(ax, ay)
      ctx.lineTo(bx, by)
      ctx.stroke()
      ctx.globalAlpha = 1
      ctx.strokeStyle = '#ffffff'
      ctx.lineWidth = 0.9 * Math.max(0.6, k)
      ctx.stroke()
    } else {
      // hit sparkle
      const u = (s.age - s.dur) / 0.25
      const r = (2 + u * 5) * Math.max(0.7, k)
      ctx.globalAlpha = 1 - u
      ctx.fillStyle = s.hit ? '#ffffff' : s.col
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]]) ctx.fillRect(x1 + dx * r - 0.5, y1 + dy * r - 0.5, 1.2, 1.2)
      ctx.fillStyle = s.col
      ctx.fillRect(x1 - 1.5, y1 - 1.5, 3, 3)
      ctx.globalAlpha = 1
    }
  }
  // stun rings round those who fall
  for (const sp of ev.sparks) {
    if (!sp.ring) continue
    const f = v.feet(sp.a)
    const u = sp.age / 0.6
    ctx.globalAlpha = 1 - u
    ctx.strokeStyle = '#bfe8ff'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.ellipse(f.x, f.y - 6 * v.k, (3 + u * 9) * v.k, (2 + u * 5) * v.k, 0, 0, Math.PI * 2)
    ctx.stroke()
    ctx.globalAlpha = 1
  }
}

// =============================================================================================
// The ambient
// =============================================================================================

function queryParams(): URLSearchParams {
  try {
    return new URLSearchParams(typeof location !== 'undefined' ? location.search : '')
  } catch {
    return new URLSearchParams('')
  }
}

export function trekAmbient(era: Era): Ambient {
  const q = queryParams()
  const fast = q.get('events') === 'fast'
  const want = q.get('event')
  const force = (EVENT_KINDS as string[]).includes(want ?? '') ? (want as EventKind) : null
  const rand = Math.random
  const dir = new Director(era, rand, { fast: fast || force !== null, force })
  let ev: Ev | null = null

  const start = (kind: EventKind): Ev => {
    switch (kind) {
      case 'transporter':
        return new TransportEv(rand, era, q.get('place') === 'bridge' || (!force && rand() < 0.2) ? 'bridge' : 'pantry')
      case 'hail':
        return new HailEv(rand, era)
      case 'tribbles':
        return new TribbleEv(rand, q.get('mode') === 'flood' || (era === 'tos' && q.get('mode') !== 'cameo' && rand() < 0.5) ? 'flood' : 'cameo')
      default:
        return new FightEv(rand, era, q.get('room') === 'meeting' || (!q.get('room') && rand() < 0.3) ? 'meeting' : 'lounge')
    }
  }

  const view = (env: AmbientEnv): View => ({
    env,
    cut: env.cut,
    k: env.cut && env.cutaway ? env.cutaway.scale : 1,
    feet: (a) => {
      if (env.cut) return { x: a.x, y: a.y }
      const p = project(a.gx, a.gy, 0)
      return { x: p.x - env.minX, y: p.y - env.minY }
    }
  })

  return {
    update(dt, env) {
      const kind = dir.update(dt)
      if (kind) ev = start(kind)
      if (ev) {
        ev.update(dt, env.cut)
        for (const a of ev.actors) {
          const hidden = a.kind === 'tribble' || a.kind === 'rackdoor' || a.fall > 0
          a.alpha = hidden ? 0 : a.vis
          a.scale = a.s0 * (env.cut ? a.boost : 1)
          if (env.cutaway) {
            const p = cutPoint(a.gx, a.gy, env.cutaway)
            a.x = p.x
            a.y = p.y
          }
        }
        if (ev.done) {
          ev = null
          dir.finished()
        }
      }
    },
    actors: () => (ev ? ev.actors : []),
    drawBack(ctx, env) {
      if (!(ev instanceof HailEv)) return
      const g = screenCanvas()
      if (!g) return
      paintHail(g, ev, era)
      if (env.cut) {
        const s = env.cutaway?.features?.screen
        if (s) paintOnPlane(ctx, s.gx0, s.gx1, s.gy, s.z0, s.z1, env.minX, env.minY, true)
      } else paintOnPlane(ctx, 6.8, 10.7, 0, 14.5, 34.5, env.minX, env.minY, false)
    },
    drawFront(ctx, env) {
      if (!ev) return
      const v = view(env)
      if (ev instanceof HailEv) {
        const a = ev.alert()
        if (a > 0.01) {
          ctx.fillStyle = `rgba(255,20,10,${0.1 * a})`
          ctx.fillRect(0, 0, env.width, env.height)
        }
      } else if (ev instanceof FightEv) drawShots(ctx, ev, v)
    }
  }
}
