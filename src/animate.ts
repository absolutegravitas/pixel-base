// Small helpers for per-prop and wall animation (see Motif.animated / Motif.wallAnimated).
// Everything is deterministic: a prop's lights are driven by hashes of its position and the clock,
// so every prop twinkles on its own beat and nothing needs state.

import { project, RES } from './gfx'

type Ctx = CanvasRenderingContext2D

/** Stable pseudo random number in [0, 1) from two integers. */
export function hash(a: number, b = 0): number {
  let t = (Math.imul(a | 0, 0x9e3779b1) ^ Math.imul((b | 0) + 0x7f4a7c15, 0x85ebca6b)) >>> 0
  t = Math.imul(t ^ (t >>> 15), 0x2c1b3c6d)
  t = Math.imul(t ^ (t >>> 12), 0x297a2d39)
  return ((t ^ (t >>> 15)) >>> 0) / 4294967296
}

/** A seed for a prop at (gx, gy). */
export function seedAt(gx: number, gy: number): number {
  return Math.floor(gx * 131 + gy * 977 + 7)
}

/** True while light `i` is in its "off" phase: it re-rolls `hz` times a second, off with chance `p`. */
export function blinkOff(i: number, seed: number, t: number, hz: number, p: number): boolean {
  const tick = Math.floor(t * hz + hash(i, seed) * 16)
  return hash(i * 31 + tick, seed) < p
}

/** A half-pixel aligned rectangle in office pixel coordinates. */
export function px(ctx: Ctx, x: number, y: number, w: number, h: number, color: string): void {
  ctx.fillStyle = color
  const x0 = Math.round(x * RES) / RES
  const y0 = Math.round(y * RES) / RES
  ctx.fillRect(x0, y0, Math.max(1 / RES, Math.round(w * RES) / RES), Math.max(1 / RES, Math.round(h * RES) / RES))
}

/** A thin vertical bar on the wall plane gy = const (a bar chart column, a candle), from z0 up to z1. */
export function barY(ctx: Ctx, gy: number, u: number, z0: number, z1: number, widthPx: number, color: string): void {
  const top = project(u, gy, z1)
  const bottom = project(u, gy, z0)
  px(ctx, top.x, top.y, widthPx, bottom.y - top.y, color)
}

/** Same, on the wall plane gx = const. */
export function barX(ctx: Ctx, gx: number, v: number, z0: number, z1: number, widthPx: number, color: string): void {
  const top = project(gx, v, z1)
  const bottom = project(gx, v, z0)
  px(ctx, top.x, top.y, widthPx, bottom.y - top.y, color)
}

/** '#rrggbb' + alpha -> 'rgba(...)'. */
export function rgba(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16)
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`
}

/** Clips to a convex polygon of points. */
export function clipPoly(ctx: Ctx, pts: Array<{ x: number; y: number }>): void {
  ctx.beginPath()
  pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)))
  ctx.closePath()
  ctx.clip()
}

/**
 * An offscreen layer in office pixel coordinates that is redrawn only when its `step` changes (so a
 * scrolling ticker re-rasterises a few times a second but is blitted every frame).
 */
export class StepLayer {
  private readonly canvas: HTMLCanvasElement
  private readonly ctx: CanvasRenderingContext2D
  private last = NaN

  constructor(
    private readonly x0: number,
    private readonly y0: number,
    w: number,
    h: number,
    private readonly render: (ctx: Ctx, step: number) => void
  ) {
    this.canvas = document.createElement('canvas')
    this.canvas.width = Math.ceil(w) * RES
    this.canvas.height = Math.ceil(h) * RES
    const c = this.canvas.getContext('2d')
    if (!c) throw new Error('2D canvas is not available')
    c.imageSmoothingEnabled = false
    this.ctx = c
  }

  /** Draws the layer for `step` onto `ctx` (which is in office pixel coordinates). */
  draw(ctx: Ctx, step: number): void {
    if (step !== this.last) {
      this.last = step
      const c = this.ctx
      c.setTransform(1, 0, 0, 1, 0, 0)
      c.clearRect(0, 0, this.canvas.width, this.canvas.height)
      c.scale(RES, RES)
      c.translate(-this.x0, -this.y0)
      this.render(c, step)
    }
    ctx.drawImage(this.canvas, this.x0, this.y0, this.canvas.width / RES, this.canvas.height / RES)
  }
}
