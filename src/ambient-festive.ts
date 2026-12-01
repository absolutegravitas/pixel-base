// Xmas and Batman ambient events. See ambient.ts for the framework.
//
// Every 20-60 s (4-9 s with ?events=fast) one small event plays in the office view AND in the cutaway:
//   Xmas   : sleigh, elf flood, Santa, presents from the fireplace, twinkling tree lights, the Grinch, a pickle glint
//   Batman : Bat-signal + caped visitor, the Joker, lightning, a bat swarm
// ?event=<name> plays that event shortly after load. Visitors are non-agent actors (ids start with "fx-").
//
// Layout of this file: pure scheduling and timing (testable without a DOM), then geometry helpers,
// particles and drawing helpers, then one factory per event, then festiveAmbient().

import { drawCharacter } from './character'
import type { Look } from './character'
import { makeActor } from './ambient'
import type { Actor, Ambient, AmbientEnv } from './ambient'
import { drawPixelText, project, textWidth } from './gfx'
import type { PoleFeatures } from './pole-kit'

type Ctx = CanvasRenderingContext2D
type Rng = () => number
type Mode = 'xmas' | 'batman'
interface Pt {
  x: number
  y: number
}

// ---------------------------------------------------------------------------------------------------------
// Scheduling (pure)
// ---------------------------------------------------------------------------------------------------------

export const EVENT_NAMES: Record<Mode, string[]> = {
  xmas: ['sleigh', 'elves', 'santa', 'presents', 'twinkle', 'grinch', 'glint'],
  batman: ['signal', 'joker', 'lightning', 'bats']
}

/** Seconds until the next event: 20-60 normally, 4-9 in fast mode. */
export function eventDelay(rand: Rng, fast: boolean): number {
  return fast ? 4 + rand() * 5 : 20 + rand() * 40
}

/** A random event name that differs from the last one. */
export function pickEvent(rand: Rng, mode: Mode, last: string | null): string {
  const pool = EVENT_NAMES[mode].filter((n) => n !== last)
  return pool[Math.min(pool.length - 1, Math.floor(rand() * pool.length))]
}

export class Scheduler {
  private left: number
  last: string | null = null
  private forced: string | null
  constructor(
    private readonly mode: Mode,
    private readonly rand: Rng,
    private readonly fast = false,
    forced: string | null = null
  ) {
    this.forced = forced && EVENT_NAMES[mode].includes(forced) ? forced : null
    this.left = this.forced ? 1.5 : fast ? 3 : 8 + rand() * 12
  }
  /** Advance by dt seconds; returns the event to start now, if any. */
  tick(dt: number): string | null {
    this.left -= dt
    if (this.left > 0) return null
    const name = this.forced ?? pickEvent(this.rand, this.mode, this.last)
    this.forced = null
    this.last = name
    this.left = eventDelay(this.rand, this.fast)
    return name
  }
}

/** Lightning timeline: how dark the lights are (flicker), how white the flash is, and whether a bolt shows. */
export function lightningState(t: number): { dark: number; flash: number; bolt: boolean } {
  const blinks: Array<[number, number]> = [[0.3, 0.14], [0.62, 0.1], [0.85, 0.16], [1.9, 0.12], [2.1, 0.2]]
  let dark = 0
  for (const [at, len] of blinks) if (t >= at && t < at + len) dark = 0.5
  let flash = 0
  let bolt = false
  if (t >= 1.2 && t < 1.32) {
    flash = 0.75
    bolt = true
  } else if (t >= 1.4 && t < 1.5) {
    flash = 0.4
    bolt = true
  } else if (t >= 1.5 && t < 1.7) flash = 0.12
  return { dark, flash, bolt }
}

/** Which of a one-off caption sequence is showing at time t (seconds since start), or null. */
export function captionAt(t: number, start: number, step: number, texts: string[]): string | null {
  if (t < start) return null
  return texts[Math.floor((t - start) / step) % texts.length]
}

// ---------------------------------------------------------------------------------------------------------
// Geometry: one route that works in both views
// ---------------------------------------------------------------------------------------------------------

const CUT_FLOOR_Z = 5.6 // floor of the cutaway rooms (Z + 1.6)

/** Bitmap point of a grid point. */
function bm(env: AmbientEnv, gx: number, gy: number, z = 0): Pt {
  const p = project(gx, gy, z)
  return { x: p.x - env.minX, y: p.y - env.minY }
}

/** The walkway in the cutaway: the scene's own route if it has one, else along the left face round the corner. */
function cutRoute(env: AmbientEnv): Pt[] {
  const w = env.cutaway?.features?.walkways?.[0]
  if (w && w.length >= 2) return w
  return [bm(env, 1, 14, CUT_FLOOR_Z), bm(env, 20, 14, CUT_FLOOR_Z), bm(env, 20, 1, CUT_FLOOR_Z)]
}

/** The Xmas village's extra landmarks (throne, hearth, tree lights), when the cutaway view is showing. */
function pole(env: AmbientEnv): PoleFeatures | null {
  if (!env.cut) return null
  return (env.cutaway?.features as { pole?: PoleFeatures } | undefined)?.pole ?? null
}

interface Spot {
  gx: number
  gy: number
  x: number
  y: number
}

/**
 * A point on the shared walkway. u 0..1 runs left to right (it may overshoot to leave the picture); lane -1..1 is
 * sideways wobble. Office: along the dev and meeting rooms. Cutaway: along the room strips.
 */
export function along(env: AmbientEnv, u: number, lane = 0): Spot {
  const gx = 1.5 + u * 17.5
  const gy = 4.2 + lane * 2.8
  if (!env.cut) {
    const p = bm(env, gx, gy)
    return { gx, gy, x: p.x, y: p.y }
  }
  const route = cutRoute(env)
  const lens: number[] = []
  let total = 0
  for (let i = 1; i < route.length; i++) {
    lens.push(Math.hypot(route[i].x - route[i - 1].x, route[i].y - route[i - 1].y))
    total += lens[lens.length - 1]
  }
  let s = u * total
  let seg = 0
  while (seg < lens.length - 1 && s > lens[seg]) {
    s -= lens[seg]
    seg++
  }
  const k = lens[seg] > 0 ? s / lens[seg] : 0 // may fall outside 0..1 so visitors can arrive from off the route
  const from = route[seg]
  const to = route[seg + 1]
  const x = from.x + (to.x - from.x) * k
  const y = from.y + (to.y - from.y) * k
  return { gx, gy, x, y: y + lane * 2.5 }
}

/** Where an actor's feet are, in bitmap pixels. */
function feetOf(a: Actor, env: AmbientEnv): Pt {
  return env.cut ? { x: a.x, y: a.y } : bm(env, a.gx, a.gy)
}

/** Put an actor on the walkway; turns it to face the way it moved. */
function moveTo(a: Actor, env: AmbientEnv, u: number, lane = 0): void {
  const before = a.x
  const p = along(env, u, lane)
  a.gx = p.gx
  a.gy = p.gy
  a.x = p.x
  a.y = p.y
  const dx = p.x - before
  if (Math.abs(dx) > 0.01) a.flip = dx < 0
}

/** On-screen size of a standing actor relative to a crew sprite in this view. */
function viewScale(env: AmbientEnv, a: Actor): number {
  return (env.cut && env.cutaway ? env.cutaway.scale : 1) * a.scale
}

// ---------------------------------------------------------------------------------------------------------
// Particles and small drawing helpers
// ---------------------------------------------------------------------------------------------------------

interface Spark {
  x: number
  y: number
  vx: number
  vy: number
  life: number
  max: number
  color: string
  size: number
  grav: number
}

export class Sparks {
  items: Spark[] = []
  burst(x: number, y: number, n: number, colors: string[], rand: Rng, speed = 30, grav = 20, life = 0.9): void {
    for (let i = 0; i < n && this.items.length < 400; i++) {
      const a = rand() * Math.PI * 2
      const v = speed * (0.3 + rand() * 0.8)
      this.items.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.3, life: 0, max: life * (0.6 + rand() * 0.6), color: colors[Math.floor(rand() * colors.length)], size: rand() < 0.3 ? 1.5 : 1, grav })
    }
  }
  trail(x: number, y: number, n: number, colors: string[], rand: Rng): void {
    for (let i = 0; i < n && this.items.length < 400; i++) {
      this.items.push({ x: x + (rand() - 0.5) * 6, y: y + (rand() - 0.5) * 6, vx: (rand() - 0.5) * 6, vy: 4 + rand() * 10, life: 0, max: 0.8 + rand() * 0.8, color: colors[Math.floor(rand() * colors.length)], size: rand() < 0.25 ? 1.5 : 1, grav: 6 })
    }
  }
  update(dt: number): void {
    for (const s of this.items) {
      s.life += dt
      s.vy += s.grav * dt
      s.x += s.vx * dt
      s.y += s.vy * dt
    }
    this.items = this.items.filter((s) => s.life < s.max)
  }
  draw(ctx: Ctx): void {
    for (const s of this.items) {
      const k = 1 - s.life / s.max
      ctx.globalAlpha = Math.min(1, k * 1.6)
      ctx.fillStyle = s.color
      ctx.fillRect(Math.round(s.x * 2) / 2, Math.round(s.y * 2) / 2, s.size, s.size)
    }
    ctx.globalAlpha = 1
  }
}

const GLITTER = ['#fff7c2', '#ffd35c', '#ff6b6b', '#7be08a', '#9fd8ff', '#ffffff']
const SMOKE_BAT = ['#2b2540', '#4a3f6a', '#8a7fb0', '#1a1626']
const SMOKE_JOKER = ['#7be03a', '#b04ad8', '#e8d8f8', '#4a1f70']

function R(ctx: Ctx, x: number, y: number, w: number, h: number, color: string): void {
  ctx.fillStyle = color
  ctx.fillRect(Math.round(x * 2) / 2, Math.round(y * 2) / 2, w, h)
}

function ease(x: number): number {
  const k = Math.max(0, Math.min(1, x))
  return k * k * (3 - 2 * k)
}

function lerp(a: number, b: number, k: number): number {
  return a + (b - a) * k
}

/** A white speech bubble with a pixel-text shout, tail pointing down to (cx, bottom). */
function shout(ctx: Ctx, text: string, cx: number, bottom: number, color: string, k = 1.5, pop = 1): void {
  const tw = textWidth(text) * k
  const w = Math.round(tw + 8)
  const h = Math.round(5 * k + 6)
  const x = Math.round(cx - w / 2)
  const y = Math.round(bottom - h - 4)
  ctx.save()
  ctx.translate(cx, bottom)
  ctx.scale(pop, pop)
  ctx.translate(-cx, -bottom)
  R(ctx, x - 1, y - 1, w + 2, h + 2, '#1d2230')
  R(ctx, x, y, w, h, '#fdfdfd')
  R(ctx, cx - 2, bottom - 4, 5, 3, '#1d2230')
  R(ctx, cx - 1, bottom - 5, 3, 3, '#fdfdfd')
  ctx.save()
  ctx.translate(x + 4, y + 3)
  ctx.scale(k, k)
  drawPixelText(ctx, text, 0, 0, color)
  ctx.restore()
  ctx.restore()
}

/** Where the top of an actor's head is, in bitmap pixels (for bubbles). */
function headOf(a: Actor, env: AmbientEnv): Pt {
  const f = feetOf(a, env)
  return { x: f.x, y: f.y - 27 * viewScale(env, a) }
}

/** A little four-point sparkle. */
function star(ctx: Ctx, x: number, y: number, r: number, color: string): void {
  if (r < 0.5) return
  ctx.fillStyle = color
  ctx.fillRect(Math.round(x * 2) / 2 - 0.5, Math.round(y * 2) / 2 - 0.5, 1, 1)
  for (let i = 1; i <= r; i++) {
    const a = i < r * 0.6 ? 1 : 0.5
    ctx.globalAlpha = a
    ctx.fillRect(x - 0.5 - i, y - 0.5, 1, 1)
    ctx.fillRect(x - 0.5 + i, y - 0.5, 1, 1)
    ctx.fillRect(x - 0.5, y - 0.5 - i, 1, 1)
    ctx.fillRect(x - 0.5, y - 0.5 + i, 1, 1)
  }
  ctx.globalAlpha = 1
}

/** Tints only the pixels already on the canvas (so the empty space around the picture stays empty). */
function tint(ctx: Ctx, env: AmbientEnv, color: string): void {
  ctx.save()
  ctx.globalCompositeOperation = 'source-atop'
  ctx.fillStyle = color
  ctx.fillRect(0, 0, env.width, env.height)
  ctx.restore()
}

function present(ctx: Ctx, x: number, y: number, body: string, ribbon: string, k = 1): void {
  if (k !== 1) {
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(k, k)
    present(ctx, 0, 0, body, ribbon)
    ctx.restore()
    return
  }
  R(ctx, x - 2.5, y - 4.5, 6, 5, '#1d2230')
  R(ctx, x - 2, y - 4, 5, 4, body)
  R(ctx, x - 2, y - 4, 5, 1, ribbon)
  R(ctx, x, y - 4, 1, 4, ribbon)
  R(ctx, x - 1, y - 5, 1, 1, ribbon)
  R(ctx, x + 1, y - 5, 1, 1, ribbon)
}
const PRESENT_COLORS: Array<[string, string]> = [['#c0392b', '#ffd35c'], ['#2a6ad6', '#f4efe0'], ['#2f8f4a', '#ffd35c'], ['#8a3fc0', '#f4efe0'], ['#e8731a', '#fdfdfd']]

// ---------------------------------------------------------------------------------------------------------
// Events
// ---------------------------------------------------------------------------------------------------------

interface Fx {
  rand: Rng
  sparks: Sparks
}

interface Ev {
  name: string
  t: number
  dur: number
  update(dt: number, env: AmbientEnv, fx: Fx): void
  actors?(): Actor[]
  back?(ctx: Ctx, env: AmbientEnv): void
  front?(ctx: Ctx, env: AmbientEnv): void
}

type Factory = (fx: Fx) => Ev

// -- looks for the visitors --------------------------------------------------------------------------------

const SANTA: Look = { name: 'Santa', body: 'm', skin: '#f1c0a0', hair: '#f6f6f2', hairStyle: 'short', jacket: '#d8353a', accent: '#f6f6f2', pants: '#c0392b', shoes: '#1a1a1e', accessory: 'none', outfit: 'xmas' }
const GRINCH: Look = { name: 'Grinch', body: 'm', skin: '#7cc24a', hair: '#4f8f2f', hairStyle: 'spiky', jacket: '#c0392b', accent: '#f6f6f2', pants: '#7a2a2a', shoes: '#3a2a22', accessory: 'none', outfit: 'xmas' }
const CAPED: Look = { name: 'Caped', body: 'm', skin: '#e9bd96', hair: '#14161d', hairStyle: 'short', jacket: '#3a3f4d', accent: '#f2c230', pants: '#14161d', shoes: '#0e0f14', accessory: 'none', outfit: 'batman' }
const JOKER: Look = { name: 'Joker', body: 'm', skin: '#f6f6ee', hair: '#3fc03f', hairStyle: 'spiky', jacket: '#7a2ab0', accent: '#3fc03f', pants: '#4a1f70', shoes: '#1a1a1e', accessory: 'none', outfit: 'suit' }

function elfLook(i: number): Look {
  const skins = ['#f6d6bd', '#e6b48a', '#c98e62', '#fbe0cc']
  const green = i % 2 === 0
  return {
    name: 'Elf',
    body: i % 3 === 0 ? 'f' : 'm',
    skin: skins[i % skins.length],
    hair: ['#7a4a2a', '#d9a441', '#26211f', '#c9772e'][i % 4],
    hairStyle: i % 3 === 0 ? 'bob' : 'short',
    jacket: green ? '#2f8f4a' : '#c0392b',
    accent: green ? '#c0392b' : '#2f8f4a',
    pants: green ? '#c0392b' : '#2f8f4a',
    shoes: '#f2c230',
    accessory: 'none',
    outfit: 'xmas'
  }
}

// -- shared actor helpers ------------------------------------------------------------------------------------

let uid = 0
function visitor(look: Look, partial: Partial<Actor> = {}): Actor {
  return makeActor({ id: `fx-${look.name.toLowerCase()}-${uid++}`, look, alpha: 0, ...partial })
}

/** The sprite pixel units are half pixels; these tint a few extra marks onto a visitor's face/body. */
function santaExtras(wave: number) {
  return (ctx: Ctx): void => {
    R(ctx, -4.5, -15.5, 9, 4, '#fdfdfd') // beard
    R(ctx, -3.5, -11.5, 7, 2, '#fdfdfd')
    R(ctx, -2.5, -9.5, 5, 1, '#e8e8e0')
    R(ctx, -3, -16.5, 6, 1, '#e8e8e0') // moustache
    R(ctx, -5.5, -9, 11, 1.5, '#1a1a1e') // belt
    R(ctx, -1, -9, 2, 1.5, '#ffd35c')
    if (wave > 0) {
      // a waving mitten
      const a = Math.sin(wave * 9) * 3
      R(ctx, 6 + a, -22, 3, 3, '#fdfdfd')
    }
  }
}

function grinchExtras(gift: boolean) {
  return (ctx: Ctx): void => {
    R(ctx, -3.5, -14.5, 7, 1, '#2a4a1a') // wide grin
    R(ctx, -4.5, -15.5, 1, 1, '#2a4a1a')
    R(ctx, 3.5, -15.5, 1, 1, '#2a4a1a')
    R(ctx, -4, -19.5, 3, 1, '#2a4a1a') // brows
    R(ctx, 1, -19.5, 3, 1, '#2a4a1a')
    if (gift) present(ctx, 7, -9, '#2a6ad6', '#ffd35c')
  }
}

function jokerExtras(t: number) {
  return (ctx: Ctx): void => {
    const open = Math.floor(t * 6) % 2 === 0
    R(ctx, -4.5, -14.5, 9, open ? 2 : 1, '#c4161c') // the grin
    if (open) R(ctx, -3.5, -14.5, 7, 1, '#fdfdfd')
    R(ctx, -5.5, -15.5, 1, 1, '#c4161c')
    R(ctx, 4.5, -15.5, 1, 1, '#c4161c')
    R(ctx, -5, -19, 3, 2, '#2a2a3a') // eye shadows
    R(ctx, 2, -19, 3, 2, '#2a2a3a')
    R(ctx, -4, -9, 8, 1, '#3fc03f') // vest/tie accent
  }
}

// -- XMAS --------------------------------------------------------------------------------------------------

function drawReindeer(ctx: Ctx, x: number, y: number, t: number, rudolph: boolean): void {
  const f = Math.floor(t * 9) % 2
  R(ctx, x - 6, y - 3, 10, 4, '#8a5a3a')
  R(ctx, x - 5, y, 8, 1, '#c9a070')
  R(ctx, x - 7, y - 3, 2, 2, '#f4efe0')
  R(ctx, x + 3, y - 7, 3, 4, '#8a5a3a')
  R(ctx, x + 5, y - 6, 3, 2, '#a8754d')
  R(ctx, x + 3, y - 10, 1, 3, '#e8dcb8')
  R(ctx, x + 5, y - 10, 1, 3, '#e8dcb8')
  R(ctx, x + 2, y - 10, 1, 1, '#e8dcb8')
  R(ctx, x + 6, y - 11, 1, 1, '#e8dcb8')
  R(ctx, x + 4, y - 6, 1, 1, '#1d2230')
  // legs gallop
  R(ctx, x + 2 + f, y + 1, 1, 3, '#5a3a22')
  R(ctx, x + 1 - f, y + 1, 1, 2, '#5a3a22')
  R(ctx, x - 5 - f, y + 1, 1, 3, '#5a3a22')
  R(ctx, x - 4 + f, y + 1, 1, 2, '#5a3a22')
  if (rudolph) {
    const g = 0.55 + 0.35 * Math.sin(t * 8)
    const grad = ctx.createRadialGradient(x + 8.5, y - 4.5, 0, x + 8.5, y - 4.5, 11)
    grad.addColorStop(0, `rgba(255,70,60,${g})`)
    grad.addColorStop(1, 'rgba(255,70,60,0)')
    ctx.fillStyle = grad
    ctx.fillRect(x - 3, y - 16, 24, 24)
    R(ctx, x + 7.5, y - 5.5, 2, 2, '#ff2a2a')
    R(ctx, x + 7.5, y - 5.5, 1, 1, '#ffb0a8')
  }
}

function drawSleigh(ctx: Ctx, x: number, y: number, t: number): void {
  R(ctx, x - 10, y + 4, 23, 1, '#d8b84a') // runner
  R(ctx, x + 12, y + 2, 2, 2, '#d8b84a')
  R(ctx, x - 9, y - 2, 18, 5, '#c0392b')
  R(ctx, x - 9, y - 2, 18, 1, '#ffd35c')
  R(ctx, x - 11, y - 5, 3, 8, '#a8302e')
  R(ctx, x - 7, y - 9, 5, 6, '#2f8f4a') // sack
  R(ctx, x - 5, y - 11, 2, 2, '#c0392b') // a present sticking out
  R(ctx, x - 3, y - 10, 2, 2, '#ffd35c')
  R(ctx, x - 1, y - 9, 5, 5, '#d8353a') // Santa
  R(ctx, x, y - 12, 4, 3, '#f1c0a0')
  R(ctx, x, y - 10, 4, 2, '#fdfdfd')
  R(ctx, x - 1, y - 15, 5, 3, '#d8353a')
  R(ctx, x - 2, y - 14, 2, 2, '#fdfdfd')
  R(ctx, x + 3.5, y - 8 + Math.sin(t * 8), 2, 2, '#fdfdfd') // waving mitten
}

function sleighEv(fx: Fx): Ev {
  const dir = fx.rand() < 0.5 ? 1 : -1
  const dur = 10
  let x = -999
  let y = 0
  let k = 1
  const ev: Ev = {
    name: 'sleigh',
    t: 0,
    dur,
    update(dt, env) {
      ev.t += dt
      const u = ev.t / dur
      const w = env.width
      const h = env.height
      k = env.cut ? 1.3 : 1.2
      x = dir > 0 ? -140 + u * (w + 280) : w + 140 - u * (w + 280)
      y = (env.cut && env.cutaway?.features?.sky ? env.cutaway.features.sky.y + env.cutaway.features.sky.h * 0.42 : h * (env.cut ? 0.2 : 0.3)) - Math.sin(Math.min(1, u) * Math.PI) * h * 0.09 + Math.sin(ev.t * 3) * 2
      fx.sparks.trail(x - dir * 12 * k, y + 2 * k, Math.max(1, Math.round(dt * 70)), GLITTER, fx.rand)
    },
    front(ctx) {
      ctx.save()
      ctx.translate(x, y)
      ctx.scale(dir * k, k)
      // traces from the sleigh to the first reindeer
      R(ctx, 12, -1, 56, 1, 'rgba(255,255,255,0.7)')
      drawSleigh(ctx, 0, 0, ev.t)
      for (let i = 0; i < 4; i++) drawReindeer(ctx, 24 + i * 17, 2 + Math.sin(ev.t * 7 + i) * 1.5, ev.t + i * 0.4, i === 3)
      ctx.restore()
    }
  }
  return ev
}

function elvesEv(fx: Fx): Ev {
  interface Elf {
    a: Actor
    u: number
    lane: number
    tu: number
    tl: number
    speed: number
    wait: number
    gift: [string, string]
    start: number
  }
  const N = 20
  const dur = 9.4
  const stash: Array<{ u: number; lane: number; c: [string, string] }> = []
  const elves: Elf[] = []
  for (let i = 0; i < N; i++) {
    const side = i % 2 === 0 ? -0.12 : 1.12
    const gift = PRESENT_COLORS[i % PRESENT_COLORS.length]
    const a = visitor(elfLook(i), { scale: 0.9, alpha: 1, pose: 'walk' })
    elves.push({ a, u: side, lane: fx.rand() * 2 - 1, tu: 0.1 + fx.rand() * 0.8, tl: fx.rand() * 2 - 1, speed: 0.22 + fx.rand() * 0.12, wait: 0, gift, start: i * 0.07 })
    a.after = (ctx) => {
      if (elves[i].wait > 0) {
        // wrapping: the present bobs in front of the elf
        present(ctx, 0, -2 + Math.sin(elves[i].a.t * 14) * 1.2, gift[0], gift[1])
        R(ctx, -3, -12, 1, 3, '#fdfdfd')
      } else present(ctx, 0, -25, gift[0], gift[1])
    }
  }
  let gone = false
  const ev: Ev = {
    name: 'elves',
    t: 0,
    dur,
    update(dt, env) {
      ev.t += dt
      if (gone) return
      for (const e of elves) {
        if (ev.t < e.start) {
          e.a.alpha = 0
          continue
        }
        e.a.alpha = 1
        e.a.t += dt
        if (e.wait > 0) {
          e.wait -= dt
          e.a.pose = 'stand'
          e.a.mood = 'none'
          if (e.wait <= 0) {
            stash.push({ u: e.u, lane: e.lane, c: e.gift })
            e.tu = 0.05 + fx.rand() * 0.9
            e.tl = fx.rand() * 2 - 1
            e.gift = PRESENT_COLORS[Math.floor(fx.rand() * PRESENT_COLORS.length)]
          }
        } else {
          e.a.pose = 'walk'
          const du = e.tu - e.u
          const dl = e.tl - e.lane
          const d = Math.hypot(du, dl * 0.2)
          const step = e.speed * dt
          if (d < step) {
            e.u = e.tu
            e.lane = e.tl
            e.wait = 0.7 + fx.rand() * 0.6
          } else {
            e.u += (du / d) * step
            e.lane += (dl / d) * step * 0.2 * 5
          }
        }
        e.lane = Math.max(-1, Math.min(1, e.lane))
        moveTo(e.a, env, e.u, e.lane)
      }
      if (ev.t > dur - 0.5 && !gone) {
        gone = true
        for (const e of elves) {
          const f = feetOf(e.a, env)
          fx.sparks.burst(f.x, f.y - 10, 14, GLITTER, fx.rand, 40, 25, 1.1)
          e.a.alpha = 0
        }
        for (const s of stash) {
          const p = along(env, s.u, s.lane)
          fx.sparks.burst(p.x, p.y - 2, 6, GLITTER, fx.rand, 25, 20, 0.9)
        }
        stash.length = 0
      }
    },
    actors: () => (gone ? [] : elves.filter((e) => e.a.alpha > 0).map((e) => e.a)),
    back(ctx, env) {
      for (const s of stash) {
        const p = along(env, s.u, s.lane)
        present(ctx, p.x, p.y, s.c[0], s.c[1])
      }
    }
  }
  return ev
}

function santaEv(fx: Fx): Ev {
  const dur = 7.4
  const a = visitor(SANTA, { scale: 1.12, mood: 'celebrate' })
  let appeared = false
  let left = false
  const ev: Ev = {
    name: 'santa',
    t: 0,
    dur,
    update(dt, env) {
      ev.t += dt
      a.t += dt
      const throne = pole(env)
      if (throne) {
        a.x = throne.santa.x
        a.y = throne.santa.y
      } else moveTo(a, env, 0.54, -0.1)
      a.flip = false
      a.alpha = left ? 0 : Math.min(1, ev.t / 0.3)
      a.after = santaExtras(ev.t)
      if (!appeared && ev.t > 0) {
        appeared = true
        const f = feetOf(a, env)
        fx.sparks.burst(f.x, f.y - 12, 26, GLITTER, fx.rand, 55, 25, 1.2)
      }
      if (!left && ev.t > dur - 0.5) {
        left = true
        const f = feetOf(a, env)
        fx.sparks.burst(f.x, f.y - 12, 26, GLITTER, fx.rand, 55, 25, 1.2)
      }
    },
    actors: () => (left ? [] : [a]),
    front(ctx, env) {
      const text = captionAt(ev.t, 0.9, 0.85, ['HO', 'HO HO', 'HO HO HO!', ''])
      if (text && !left) {
        const h = headOf(a, env)
        const pop = Math.min(1, 0.6 + ((ev.t - 0.9) % 0.85) * 3)
        shout(ctx, text, h.x, h.y - 2, '#c0392b', 1.5, pop)
      }
    }
  }
  return ev
}

function presentsEv(fx: Fx): Ev {
  interface Flying {
    from: Pt
    to: Pt
    t0: number
    c: [string, string]
    popped: boolean
  }
  const dur = 7
  const items: Flying[] = []
  let spawned = 0
  const ev: Ev = {
    name: 'presents',
    t: 0,
    dur,
    update(dt, env) {
      ev.t += dt
      const hp = pole(env)
      const from = hp ? { ...hp.hearth } : env.cut ? bm(env, 20, 10.5, 10.6) : bm(env, 0.95, 2.0, 9)
      while (spawned < 10 && ev.t > 0.4 + spawned * 0.5) {
        spawned++
        const spot = hp ? hp.hearthFloor[Math.floor(fx.rand() * hp.hearthFloor.length)] : null
        const to = spot ? { x: spot.x + (fx.rand() - 0.5) * 10, y: spot.y } : env.cut ? bm(env, 20, 9.7 + fx.rand() * 1.6, CUT_FLOOR_Z) : bm(env, 1.6 + fx.rand() * 3.4, 3.2 + fx.rand() * 2.2, 0)
        to.y += fx.rand() * 3
        items.push({ from, to, t0: ev.t, c: PRESENT_COLORS[Math.floor(fx.rand() * PRESENT_COLORS.length)], popped: false })
        fx.sparks.burst(from.x, from.y, 8, ['#ffd35c', '#ff9a30', '#fff2a8'], fx.rand, 25, 5, 0.5)
      }
      for (const p of items) {
        if (!p.popped && ev.t - p.t0 > 0.9) {
          p.popped = true
          fx.sparks.burst(p.to.x, p.to.y - 2, 5, GLITTER, fx.rand, 18, 15, 0.6)
        }
      }
    },
    front(ctx) {
      const fade = ev.t > dur - 0.8 ? Math.max(0, (dur - ev.t) / 0.8) : 1
      ctx.globalAlpha = fade
      for (const p of items) {
        const k = Math.min(1, (ev.t - p.t0) / 0.9)
        let x = lerp(p.from.x, p.to.x, k)
        let y = lerp(p.from.y, p.to.y, k) - Math.sin(k * Math.PI) * 22
        if (k >= 1) {
          const hop = ev.t - p.t0 - 0.9
          if (hop < 0.25) y -= Math.sin((hop / 0.25) * Math.PI) * 3
        }
        x = Math.round(x)
        y = Math.round(y)
        present(ctx, x, y, p.c[0], p.c[1], 1.6)
      }
      ctx.globalAlpha = 1
    }
  }
  return ev
}

// Where the trees stand: office plants (gx, gy) and the roof pines of the cutaway.
const OFFICE_TREES: Array<[number, number]> = [[0.45, 3.2], [10, 0.5], [0.4, 7], [18.9, 0.6], [11.6, 6.9], [6.4, 13], [15.2, 13.1], [19.2, 13]]
const ROOF_TREES: Array<[number, number]> = [[15.8, 9.6], [17.8, 11.4], [14.4, 11.8]]
const ROOF_TOP = 34

function treeLights(env: AmbientEnv): Pt[] {
  const out: Pt[] = []
  const hp = pole(env)
  if (hp) return hp.treeLights.map((p) => ({ ...p }))
  if (env.cut) {
    ROOF_TREES.forEach(([gx, gy], ti) => {
      const tiers: Array<[number, number, number]> = [[2.5, 0.9, 5], [6.5, 0.7, 5], [10.5, 0.5, 5]]
      tiers.forEach(([dz, w, h], i) => {
        for (let k = 0; k < 3; k++) out.push(bm(env, gx + 0.3 - w / 2 + ((k * 37 + ti * 11 + i * 5) % 10) / 10 * w, gy + 0.3 + w / 2, ROOF_TOP + dz + 1 + ((k * 13 + i) % 3) * (h - 2) / 2))
      })
    })
    return out
  }
  OFFICE_TREES.forEach(([gx, gy], ti) => {
    const tiers: Array<[number, number, number]> = [[6, 0.86, 7], [12, 0.7, 7], [18, 0.54, 7], [24, 0.38, 6]]
    tiers.forEach(([z, w, h], i) => {
      const off = (0.6 - w) / 2
      for (let k = 0; k < 3; k++) out.push(bm(env, gx + off + (((k * 37 + ti * 11 + i * 5) % 10) / 10) * w, gy + off + w, z + 1 + ((k * 13 + i) % 3) * ((h - 2) / 2)))
    })
  })
  return out
}

const LIGHT_COLORS = ['#ff4a4a', '#ffd35c', '#5ac8ff', '#7be08a', '#ff8ad8']

function twinkleEv(_fx: Fx): Ev {
  const dur = 7
  let lights: Pt[] = []
  let cutMode: boolean | null = null
  const ev: Ev = {
    name: 'twinkle',
    t: 0,
    dur,
    update(dt, env) {
      ev.t += dt
      if (cutMode !== env.cut) {
        cutMode = env.cut
        lights = treeLights(env)
      }
    },
    front(ctx) {
      const fade = ease(Math.min(ev.t / 0.6, (dur - ev.t) / 0.8))
      lights.forEach((p, i) => {
        // a wave that sweeps left to right, then a second slower one
        const b = Math.max(0, Math.sin(ev.t * 6 - p.x * 0.045)) ** 3 * fade
        if (b < 0.08) return
        const col = LIGHT_COLORS[i % LIGHT_COLORS.length]
        ctx.globalAlpha = 0.35 * b
        R(ctx, p.x - 1.5, p.y - 1.5, 3, 3, col)
        ctx.globalAlpha = Math.min(1, b + 0.2)
        R(ctx, p.x - 0.5, p.y - 0.5, 1, 1, '#ffffff')
        if (b > 0.7) {
          ctx.globalAlpha = 0.8
          star(ctx, p.x, p.y, 2, col)
        }
      })
      ctx.globalAlpha = 1
    }
  }
  return ev
}

function glintPos(env: AmbientEnv): Pt {
  const hp = pole(env)
  if (hp) return hp.glint
  return env.cut ? bm(env, 15.8 + 0.3 + 0.35, 9.6 + 0.3 + 0.35, ROOF_TOP + 8.5) : bm(env, 11.6 + 0.3 + 0.2, 6.9 + 0.3 + 0.55, 14)
}

function glintEv(_fx: Fx): Ev {
  const dur = 2.4
  const ev: Ev = {
    name: 'glint',
    t: 0,
    dur,
    update(dt) {
      ev.t += dt
    },
    front(ctx, env) {
      const p = glintPos(env)
      const k = Math.sin(Math.min(1, ev.t / dur) * Math.PI)
      const r = Math.round(k * 5)
      star(ctx, p.x + 0.5, p.y - 0.5, r, '#ffffff')
      if (r > 3) {
        ctx.globalAlpha = 0.5
        R(ctx, p.x - 1, p.y - 1, 3, 3, '#e8ffd0')
        ctx.globalAlpha = 1
      }
    }
  }
  return ev
}

/** The pickle ornament: a tiny green pickle hanging on one tree, always there, easy to miss. */
function drawPickle(ctx: Ctx, env: AmbientEnv): void {
  const p = glintPos(env)
  R(ctx, p.x, p.y - 2, 1, 1, '#d8d8d0')
  R(ctx, p.x - 0.5, p.y - 1, 2, 3, '#4a9a2a')
  R(ctx, p.x, p.y - 1, 1, 1, '#8ad06a')
  R(ctx, p.x + 0.5, p.y + 0.5, 1, 1, '#2f6a1a')
}

function grinchEv(_fx: Fx): Ev {
  const dur = 12
  const g = visitor(GRINCH, { alpha: 1, pose: 'walk' })
  const elf = visitor(elfLook(2), { scale: 0.85, alpha: 0, pose: 'stand' })
  let gu = -0.1
  let eu = 0.1
  let gift = false
  let elfOn = false
  let gone = false
  const ev: Ev = {
    name: 'grinch',
    t: 0,
    dur,
    update(dt, env) {
      ev.t += dt
      const t = ev.t
      if (t < 4.2) {
        // sneaking in, bent and slow
        gu = lerp(-0.1, 0.52, t / 4.2)
        g.pose = 'walk'
        g.t += dt * 0.6
      } else if (t < 6.3) {
        g.pose = 'stand'
        g.t += dt
        gift = t > 5.2
        // glances about: look back and forth
        g.flip = Math.floor(t * 2.2) % 2 === 0
      } else if (t < 9.6) {
        gu = lerp(0.52, 1.2, ease((t - 6.3) / 3.3))
        g.pose = 'walk'
        g.t += dt * 1.8
      } else {
        gone = true
      }
      g.mood = t > 6.3 ? 'blocked' : 'none'
      g.after = grinchExtras(gift)
      if (t < 4.2 || (t >= 6.3 && t < 9.6)) moveTo(g, env, gu, 0.05)
      else moveTo(g, env, gu, 0.05)
      if (t >= 4.2 && t < 6.3) g.flip = Math.floor(t * 2.2) % 2 === 0
      // the elf shouts and gives chase
      if (t > 6.0) {
        elfOn = true
        elf.alpha = 1
        if (t < 8.4) {
          eu = lerp(0.1, 0.62, ease((t - 6.0) / 2.4))
          elf.pose = 'walk'
          elf.t += dt * 1.8
          elf.mood = 'none'
        } else {
          elf.pose = 'stand'
          elf.mood = 'blocked'
          elf.t += dt
        }
        moveTo(elf, env, eu, 0.1)
        if (t >= 8.4) elf.flip = false
      }
    },
    actors: () => [...(gone ? [] : [g]), ...(elfOn && ev.t < dur - 0.5 ? [elf] : [])],
    front(ctx, env) {
      if (ev.t > 6.0 && ev.t < 8.2) shout(ctx, 'HEY!', headOf(elf, env).x, headOf(elf, env).y - 2, '#c0392b', 1.4, 1)
      if (ev.t >= 8.4 && ev.t < 11) shout(ctx, 'BAH!', headOf(elf, env).x, headOf(elf, env).y - 2, '#c0392b', 1.4, 1)
      if (ev.t > 6.4 && ev.t < 8.4 && !gone) shout(ctx, 'HEH HEH', headOf(g, env).x, headOf(g, env).y - 2, '#2f6a1a', 1.2, 1)
    }
  }
  return ev
}

// -- BATMAN ------------------------------------------------------------------------------------------------

/** The window quad of the skyline on the wall gy = 0 (gx 6.6..10.9, z 13.5..35.5) in bitmap pixels. */
function signalGeom(env: AmbientEnv): { quad: Pt[]; c: Pt; r: number; beam: Pt[]; skew: boolean } {
  const lamp = env.cut ? env.cutaway?.features?.signal : undefined
  if (env.cut && lamp) {
    const c = { x: lamp.x, y: Math.max(18, lamp.y - 40) }
    return { quad: [], c, r: 22, beam: [{ x: c.x - 22, y: c.y + 4 }, { x: c.x + 22, y: c.y + 4 }, { x: lamp.x + 3, y: lamp.y }, { x: lamp.x - 3, y: lamp.y }], skew: false }
  }
  if (env.cut) {
    const c = bm(env, 10, 5, ROOF_TOP + 40)
    c.y -= 10
    return { quad: [], c, r: 24, beam: [{ x: c.x - 24, y: c.y + 4 }, { x: c.x + 24, y: c.y + 4 }, { x: c.x + 10, y: c.y + 70 }, { x: c.x - 10, y: c.y + 70 }], skew: false }
  }
  const m = (6.6 + 10.9) / 2 + 0.3
  const quad = [bm(env, 6.6, 0, 13.5), bm(env, 10.9, 0, 13.5), bm(env, 10.9, 0, 35.5), bm(env, 6.6, 0, 35.5)]
  const c = bm(env, m, 0, 27.5)
  const beam = [bm(env, m - 1.0, 0, 13.5), bm(env, m + 0.9, 0, 13.5), bm(env, m + 0.2, 0, 24), bm(env, m - 0.5, 0, 24)]
  return { quad, c, r: 8, beam, skew: true }
}

function drawBatShape(ctx: Ctx, x: number, y: number, s: number, flap: number, color: string): void {
  ctx.fillStyle = color
  const px = (dx: number, dy: number, w: number, h: number): void => ctx.fillRect(Math.round((x + dx * s) * 2) / 2, Math.round((y + dy * s) * 2) / 2, w * s, h * s)
  px(-1, -1, 2, 2) // body
  px(-1, -2, 1, 1)
  px(0, -2, 1, 1) // ears
  if (flap === 0) {
    px(-4, -3, 3, 2)
    px(1, -3, 3, 2)
    px(-6, -4, 2, 2)
    px(4, -4, 2, 2)
  } else if (flap === 1) {
    px(-5, -1, 4, 1)
    px(1, -1, 4, 1)
    px(-7, -1, 2, 2)
    px(5, -1, 2, 2)
  } else {
    px(-4, 0, 3, 2)
    px(1, 0, 3, 2)
    px(-6, 1, 2, 2)
    px(4, 1, 2, 2)
  }
}

function drawSignal(ctx: Ctx, env: AmbientEnv, b: number, t: number): void {
  if (b <= 0.01) return
  const g = signalGeom(env)
  const flick = 0.88 + 0.12 * Math.sin(t * 17)
  ctx.save()
  if (g.quad.length) {
    ctx.beginPath()
    ctx.moveTo(g.quad[0].x, g.quad[0].y)
    for (const p of g.quad.slice(1)) ctx.lineTo(p.x, p.y)
    ctx.closePath()
    ctx.clip()
  }
  // the beam from below
  ctx.globalAlpha = 0.5 * b * flick
  ctx.fillStyle = '#fff3a8'
  ctx.beginPath()
  ctx.moveTo(g.beam[0].x, g.beam[0].y)
  for (const p of g.beam.slice(1)) ctx.lineTo(p.x, p.y)
  ctx.closePath()
  ctx.fill()
  // the lit disc
  ctx.translate(g.c.x, g.c.y)
  if (g.skew) ctx.transform(1, 0.5, 0, 1, 0, 0)
  ctx.globalAlpha = Math.min(1, b * 1.2)
  ctx.fillStyle = '#fff7b8'
  ctx.beginPath()
  ctx.ellipse(0, 0, g.r + 2, g.r * (env.cut ? 0.5 : 1) + 2, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#ffe45a'
  ctx.beginPath()
  ctx.ellipse(0, 0, g.r, g.r * (env.cut ? 0.5 : 1), 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
  // the bat in the disc
  ctx.globalAlpha = b
  drawBatShape(ctx, g.c.x, g.c.y + (env.cut ? 2 : 3), env.cut ? 1.6 : 1.3, 1, '#14161d')
  ctx.globalAlpha = 1
  // glow spilling into the room
  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  const grad = ctx.createRadialGradient(g.c.x, g.c.y, 0, g.c.x, g.c.y, 70)
  grad.addColorStop(0, `rgba(255,236,120,${0.3 * b * flick})`)
  grad.addColorStop(1, 'rgba(255,236,120,0)')
  ctx.fillStyle = grad
  ctx.fillRect(g.c.x - 70, g.c.y - 70, 140, 140)
  ctx.restore()
}

/** A caped figure falls from above, lands with a puff; returns a drawing hook for the fall. */
function dropIn(ctx: Ctx, look: Look, spot: Pt, k: number, p: number): void {
  // p 0..1: how far the fall has gone
  const y = spot.y - (1 - p) * (1 - p) * 110
  ctx.save()
  ctx.translate(spot.x, y)
  ctx.scale(k, k)
  drawCharacter(ctx, 0, 0, look, { pose: 'stand', view: 'front', flip: false, t: p * 3, mood: 'none', lift: 0 })
  ctx.restore()
}

function signalEv(fx: Fx): Ev {
  const dur = 8
  const bat = visitor(CAPED, { scale: 1.05 })
  let landed = false
  let left = false
  let landSpot: Pt = { x: 0, y: 0 }
  const ev: Ev = {
    name: 'signal',
    t: 0,
    dur,
    update(dt, env) {
      ev.t += dt
      bat.t += dt
      moveTo(bat, env, 0.3, 0.2)
      bat.flip = false
      landSpot = feetOf(bat, env)
      if (!landed && ev.t > 2.7) {
        landed = true
        fx.sparks.burst(landSpot.x, landSpot.y - 2, 14, SMOKE_BAT, fx.rand, 30, 4, 0.9)
      }
      bat.alpha = landed && !left ? 1 : 0
      bat.mood = ev.t > 3.0 && ev.t < 4.2 ? 'done' : 'none' // the nod
      if (!left && ev.t > 5.0) {
        left = true
        fx.sparks.burst(landSpot.x, landSpot.y - 12, 22, SMOKE_BAT, fx.rand, 40, -6, 1.1)
      }
    },
    actors: () => (landed && !left ? [bat] : []),
    back(ctx, env) {
      const b = ease(ev.t / 1.2) * (ev.t > 6.2 ? ease((dur - ev.t) / 1.8) : 1)
      drawSignal(ctx, env, b, ev.t)
    },
    front(ctx, env) {
      if (ev.t > 2.0 && !landed) dropIn(ctx, CAPED, landSpot, viewScale(env, bat), (ev.t - 2.0) / 0.7)
    }
  }
  return ev
}

function drawCard(ctx: Ctx, x: number, y: number, ang: number): void {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(ang)
  R(ctx, -3, -4, 6, 8, '#1d2230')
  R(ctx, -2.5, -3.5, 5, 7, '#fdfdfd')
  R(ctx, -0.5, -1.5, 1, 1, '#d8353a')
  R(ctx, -1, -0.5, 2, 1, '#d8353a')
  R(ctx, -0.5, 0.5, 1, 1, '#d8353a')
  R(ctx, -2, -3, 1, 1, '#d8353a')
  R(ctx, 1, 2, 1, 1, '#d8353a')
  ctx.restore()
}

function strobe(ctx: Ctx, env: AmbientEnv, t: number, strength: number): void {
  const red = Math.floor(t * 4) % 2 === 0
  const col = red ? '255,40,40' : '255,214,60'
  ctx.save()
  ctx.globalCompositeOperation = 'source-atop'
  const grad = ctx.createRadialGradient(env.width / 2, env.height / 2, env.height * 0.2, env.width / 2, env.height / 2, env.width * 0.6)
  grad.addColorStop(0, `rgba(${col},${0.07 * strength})`)
  grad.addColorStop(1, `rgba(${col},${0.4 * strength})`)
  ctx.fillStyle = grad
  const sky = env.cut ? env.cutaway?.features?.sky : undefined
  if (sky) {
    // leave the night sky alone, with a soft fringe below it instead of a hard seam
    const edge = sky.y + sky.h
    const fringe = 5
    ctx.save()
    ctx.beginPath()
    ctx.rect(0, 0, env.width, env.height)
    ctx.rect(sky.x, sky.y, sky.w, sky.h + fringe * 4)
    ctx.clip('evenodd')
    ctx.fillRect(0, 0, env.width, env.height)
    ctx.restore()
    for (let i = 0; i < fringe; i++) {
      ctx.save()
      ctx.beginPath()
      ctx.rect(sky.x, edge + i * 4, sky.w, 4)
      ctx.clip()
      ctx.globalAlpha = (i + 1) / (fringe + 1)
      ctx.fillRect(0, 0, env.width, env.height)
      ctx.restore()
    }
  } else {
    ctx.fillRect(0, 0, env.width, env.height)
  }
  ctx.restore()
}

function jokerEv(fx: Fx): Ev {
  const dur = 12
  const j = visitor(JOKER, { scale: 1.02, mood: 'celebrate' })
  const bat = visitor(CAPED, { scale: 1.05, alpha: 0, pose: 'walk' })
  let ju = 0.64
  let bu = 0.12
  let jIn = false
  let jOut = false
  let batLanded = false
  let batGone = false
  let from: Pt = { x: 0, y: 0 }
  let to: Pt = { x: 0, y: 0 }
  let batSpot: Pt = { x: 0, y: 0 }
  const ev: Ev = {
    name: 'joker',
    t: 0,
    dur,
    update(dt, env) {
      const t = (ev.t += dt)
      j.t += dt
      j.after = jokerExtras(t)
      if (t > 0.3 && !jIn) {
        jIn = true
        moveTo(j, env, ju, -0.75)
        const f = feetOf(j, env)
        fx.sparks.burst(f.x, f.y - 12, 30, SMOKE_JOKER, fx.rand, 45, 6, 1.1)
      }
      if (t < 5.3) {
        j.alpha = jIn ? 1 : 0
        j.pose = 'stand'
        j.mood = 'celebrate'
        moveTo(j, env, ju, -0.75)
        j.flip = true
      } else if (!jOut) {
        // spotted by the caped figure: bolt for the exit
        j.pose = 'walk'
        j.mood = 'blocked'
        j.t += dt * 1.4
        ju = lerp(0.64, 1.25, ease((t - 5.3) / 3.4))
        moveTo(j, env, ju, -0.75)
        if (ju > 1.2) {
          jOut = true
          j.alpha = 0
        }
      }
      // the card
      if (t > 1.2) {
        const f = feetOf(j, env)
        const k = viewScale(env, j)
        from = { x: f.x - 6 * k, y: f.y - 18 * k }
        const tp = along(env, 0.36, 0.1)
        to = { x: tp.x, y: tp.y - 2 }
      }
      // the caped figure drops in and gives chase
      batSpot = (() => {
        const p = along(env, 0.14, 0.2)
        return { x: p.x, y: p.y }
      })()
      if (t > 4.5 && !batLanded && t > 5.1) {
        batLanded = true
        bat.alpha = 1
        fx.sparks.burst(batSpot.x, batSpot.y - 2, 14, SMOKE_BAT, fx.rand, 30, 4, 0.9)
      }
      if (batLanded && !batGone) {
        bat.t += dt * 1.5
        if (t < 5.6) {
          bat.pose = 'stand'
          moveTo(bat, env, bu, 0.2)
          bat.flip = false
        } else {
          bat.pose = 'walk'
          bu = lerp(0.14, 1.3, ease((t - 5.6) / 3.8))
          moveTo(bat, env, bu, 0.2)
          if (bu > 1.22) {
            batGone = true
            bat.alpha = 0
          }
        }
      }
    },
    actors: () => [...(jIn && !jOut ? [j] : []), ...(batLanded && !batGone ? [bat] : [])],
    front(ctx, env) {
      const t = ev.t
      strobe(ctx, env, t, t < 0.4 ? t / 0.4 : t > dur - 1.2 ? Math.max(0, (dur - t) / 1.2) : 1)
      if (t > 4.5 && !batLanded) dropIn(ctx, CAPED, batSpot, viewScale(env, bat), Math.min(1, (t - 4.5) / 0.6))
      // the card: thrown at 1.2, flies 0.9 s, then stays stuck until the end
      if (t > 1.2) {
        const k = Math.min(1, (t - 1.2) / 0.9)
        const x = lerp(from.x, to.x, k)
        const y = lerp(from.y, to.y, k) - Math.sin(k * Math.PI) * 14
        const fade = t > dur - 1 ? Math.max(0, dur - t) : 1
        ctx.globalAlpha = fade
        drawCard(ctx, x, y, k >= 1 ? 0.5 : t * 14)
        ctx.globalAlpha = 1
        if (k >= 1 && k < 1.2) star(ctx, to.x, to.y - 4, 3, '#ffffff')
      }
      if (jIn && !jOut) {
        const text = captionAt(t, 1.6, 0.8, ['HA HA', 'HA HA HA!', 'HEE HEE'])
        if (text && t < 8.5) {
          const h = headOf(j, env)
          shout(ctx, text, h.x, h.y - 2, '#7a2ab0', 1.5, Math.min(1, 0.6 + ((t - 1.6) % 0.8) * 3))
        }
      }
    }
  }
  return ev
}

function boltPath(rand: Rng, env: AmbientEnv): Pt[] {
  const pts: Pt[] = []
  let x = env.width * (0.2 + rand() * 0.6)
  let y = 0
  const sky = env.cut ? env.cutaway?.features?.sky : undefined
  const end = sky ? sky.y + sky.h + 70 : env.height * 0.5
  while (y < end) {
    pts.push({ x, y })
    x += (rand() - 0.5) * 26
    y += 12 + rand() * 12
  }
  pts.push({ x, y })
  return pts
}

function lightningEv(fx: Fx): Ev {
  const dur = 3
  let path: Pt[] = []
  const ev: Ev = {
    name: 'lightning',
    t: 0,
    dur,
    update(dt, env) {
      ev.t += dt
      if (!path.length) path = boltPath(fx.rand, env)
    },
    front(ctx, env) {
      const s = lightningState(ev.t)
      if (s.dark > 0) tint(ctx, env, `rgba(4,6,18,${s.dark})`)
      if (s.flash > 0) tint(ctx, env, `rgba(230,240,255,${s.flash})`)
      if (s.bolt && path.length) {
        ctx.save()
        ctx.lineJoin = 'miter'
        for (const [w, col] of [[4, 'rgba(150,190,255,0.35)'], [2, 'rgba(220,235,255,0.8)'], [1, '#ffffff']] as Array<[number, string]>) {
          ctx.strokeStyle = col
          ctx.lineWidth = w
          ctx.beginPath()
          ctx.moveTo(path[0].x, path[0].y)
          for (const p of path.slice(1)) ctx.lineTo(Math.round(p.x), Math.round(p.y))
          ctx.stroke()
        }
        ctx.restore()
      }
    }
  }
  return ev
}

function batsEv(fx: Fx): Ev {
  interface B {
    d: number
    y: number
    amp: number
    ph: number
    s: number
    sp: number
  }
  const N = 40
  const dir = fx.rand() < 0.5 ? 1 : -1
  const bats: B[] = []
  for (let i = 0; i < N; i++) bats.push({ d: fx.rand() * 3.2, y: 0.12 + fx.rand() * 0.6, amp: 4 + fx.rand() * 10, ph: fx.rand() * 6, s: 1.3 + fx.rand() * 1.4, sp: 0.8 + fx.rand() * 0.45 })
  const dur = 8.5
  const ev: Ev = {
    name: 'bats',
    t: 0,
    dur,
    update(dt) {
      ev.t += dt
    },
    front(ctx, env) {
      const w = env.width + 100
      for (const b of bats) {
        const t = ev.t - b.d
        if (t < 0) continue
        const x = dir > 0 ? -50 + t * (w / 4.6) * b.sp : env.width + 50 - t * (w / 4.6) * b.sp
        if (x < -40 || x > env.width + 40) continue
        const y = env.height * b.y + Math.sin(t * 3 + b.ph) * b.amp
        const flap = Math.floor(t * 9 + b.ph) % 3
        drawBatShape(ctx, x, y - 0.5, b.s, flap, '#6a5f90')
        drawBatShape(ctx, x, y, b.s, flap, '#0c0a14')
      }
    }
  }
  return ev
}

const FACTORIES: Record<string, Factory> = {
  sleigh: sleighEv,
  elves: elvesEv,
  santa: santaEv,
  presents: presentsEv,
  twinkle: twinkleEv,
  grinch: grinchEv,
  glint: glintEv,
  signal: signalEv,
  joker: jokerEv,
  lightning: lightningEv,
  bats: batsEv
}

/** Builds an event by name (exported for tests). */
export function makeEvent(name: string, rand: Rng, sparks: Sparks = new Sparks()): Ev | null {
  const f = FACTORIES[name]
  return f ? f({ rand, sparks }) : null
}

export type { Ev }

// ---------------------------------------------------------------------------------------------------------
// The ambient
// ---------------------------------------------------------------------------------------------------------

export function festiveAmbient(mode: 'xmas' | 'batman'): Ambient {
  const q = typeof location !== 'undefined' ? new URLSearchParams(location.search) : null
  const fast = q?.get('events') === 'fast'
  const sched = new Scheduler(mode, Math.random, fast, q?.get('event') ?? null)
  const fx: Fx = { rand: Math.random, sparks: new Sparks() }
  let live: Ev[] = []
  return {
    update(dt, env) {
      const name = sched.tick(dt)
      if (name) {
        const ev = FACTORIES[name]?.(fx)
        if (ev) live.push(ev)
      }
      for (const ev of live) ev.update(dt, env, fx)
      live = live.filter((e) => e.t < e.dur)
      fx.sparks.update(dt)
    },
    actors: () => live.flatMap((e) => e.actors?.() ?? []),
    drawBack(ctx, env) {
      for (const e of live) e.back?.(ctx, env)
    },
    drawFront(ctx, env) {
      if (mode === 'xmas') drawPickle(ctx, env)
      for (const e of live) e.front?.(ctx, env)
      fx.sparks.draw(ctx)
    }
  }
}
