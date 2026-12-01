// Toolkit for the North Pole cutaway: bitmap-pixel drawing (concave polygons, iso frames, dollhouse shells, props).
import { RES, rng, shade } from './gfx'
import type { Pt } from './gfx'
import type { Bounds } from './cutaway-kit'

export type C = CanvasRenderingContext2D
export type P = [number, number]
export type P3 = [number, number, number]

/** Extra landmarks only the Xmas ambient events know about (all bitmap pixels). */
export interface PoleFeatures {
  /** Where Santa stands when he drops in (the throne room). */
  santa: Pt
  /** The fireplace mouth (presents pop out of it) and a floor patch in front of it. */
  hearth: Pt
  hearthFloor: Pt[]
  /** Fairy-light spots on the trees and the star that glints. */
  treeLights: Pt[]
  glint: Pt
}

// --- raster toolkit (bitmap pixels, hard edges at RES) ----------------------------------------------

export function rect(c: C, x: number, y: number, w: number, h: number, col: string): void {
  const l = Math.round(x * RES)
  const r = Math.round((x + w) * RES)
  const t = Math.round(y * RES)
  const b = Math.round((y + h) * RES)
  if (r <= l || b <= t) return
  c.fillStyle = col
  c.fillRect(l / RES, t / RES, (r - l) / RES, (b - t) / RES)
}

/** Even-odd scanline fill of any simple polygon. */
export function poly(c: C, pts: P[], col: string): void {
  if (pts.length < 3) return
  c.fillStyle = col
  let minY = Infinity
  let maxY = -Infinity
  for (const p of pts) {
    if (p[1] < minY) minY = p[1]
    if (p[1] > maxY) maxY = p[1]
  }
  const xs: number[] = []
  for (let y = Math.round(minY * RES); y < Math.round(maxY * RES); y++) {
    const sy = (y + 0.5) / RES
    xs.length = 0
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i]
      const b = pts[(i + 1) % pts.length]
      if (a[1] <= sy !== b[1] <= sy) xs.push(a[0] + ((sy - a[1]) * (b[0] - a[0])) / (b[1] - a[1]))
    }
    xs.sort((p, q) => p - q)
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const l = Math.round(xs[k] * RES)
      const r = Math.round(xs[k + 1] * RES)
      if (r > l) c.fillRect(l / RES, y / RES, (r - l) / RES, 1 / RES)
    }
  }
}

export function line(c: C, a: P, b: P, col: string, t = 0.5): void {
  const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) * RES))
  c.fillStyle = col
  for (let i = 0; i <= n; i++) {
    c.fillRect(Math.round((a[0] + ((b[0] - a[0]) * i) / n) * RES) / RES, Math.round((a[1] + ((b[1] - a[1]) * i) / n) * RES) / RES, t, t)
  }
}

export function ell(cx: number, cy: number, rx: number, ry: number, n = 36, a0 = 0, a1 = Math.PI * 2): P[] {
  const out: P[] = []
  for (let i = 0; i <= n; i++) {
    const t = a0 + ((a1 - a0) * i) / n
    out.push([cx + Math.cos(t) * rx, cy + Math.sin(t) * ry])
  }
  return out
}

export function glow(c: C, x: number, y: number, r: number, rgb: string, a: number): void {
  const g = c.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, `rgba(${rgb},${a})`)
  g.addColorStop(1, `rgba(${rgb},0)`)
  c.fillStyle = g
  c.fillRect(x - r, y - r, r * 2, r * 2)
}

export function lump(c: C, cx: number, cy: number, rx: number, ry: number, seed: number, lit: string, mid: string, dark: string): void {
  const r = rng(seed)
  const pts: P[] = []
  for (let i = 0; i <= 28; i++) {
    const t = Math.PI + (Math.PI * i) / 28
    pts.push([cx + Math.cos(t) * rx * (0.92 + r() * 0.16), cy + Math.sin(t) * ry * (0.9 + r() * 0.2) + ry * 0.0])
  }
  poly(c, [...pts, [cx + rx, cy + ry * 0.35], [cx - rx, cy + ry * 0.35]], dark)
  poly(c, [...pts.map((p): P => [p[0], p[1] + 0.8]), [cx + rx, cy], [cx - rx, cy]], mid)
  poly(c, [...pts.filter((_, i) => i < 22).map((p): P => [p[0] - rx * 0.05, p[1] + 0.4 + (p[1] > cy - ry * 0.4 ? 1 : 0)]), [cx + rx * 0.3, cy - ry * 0.4], [cx - rx * 0.8, cy - ry * 0.3]], lit)
}

/** Small round-bodied sleeping/standing critters etc. use boxes below; this is a vertical-sided frame helper. */
export class Fr {
  constructor(
    readonly c: C,
    readonly x: number,
    readonly y: number
  ) {}
  p(gx: number, gy: number, gz = 0): P {
    return [this.x + (gx - gy) * 16, this.y + (gx + gy) * 8 - gz]
  }
  pt(gx: number, gy: number, gz = 0): Pt {
    const p = this.p(gx, gy, gz)
    return { x: p[0], y: p[1] }
  }
  q(pts: P3[], col: string): void {
    poly(this.c, pts.map((p) => this.p(p[0], p[1], p[2])), col)
  }
  /** Rectangle on the plane gy = at. */
  wy(at: number, a: number, b: number, z0: number, z1: number, col: string): void {
    this.q([[a, at, z1], [b, at, z1], [b, at, z0], [a, at, z0]], col)
  }
  /** Rectangle on the plane gx = at. */
  wx(at: number, a: number, b: number, z0: number, z1: number, col: string): void {
    this.q([[at, a, z1], [at, b, z1], [at, b, z0], [at, a, z0]], col)
  }
  floor(gx0: number, gy0: number, gx1: number, gy1: number, z: number, col: string): void {
    this.q([[gx0, gy0, z], [gx1, gy0, z], [gx1, gy1, z], [gx0, gy1, z]], col)
  }
  box(gx: number, gy: number, gz: number, w: number, d: number, h: number, base: string): void {
    const zt = gz + h
    this.q([[gx, gy, zt], [gx + w, gy, zt], [gx + w, gy + d, zt], [gx, gy + d, zt]], shade(base, 1.22))
    this.q([[gx, gy + d, zt], [gx + w, gy + d, zt], [gx + w, gy + d, gz], [gx, gy + d, gz]], shade(base, 0.96))
    this.q([[gx + w, gy + d, zt], [gx + w, gy, zt], [gx + w, gy, gz], [gx + w, gy + d, gz]], shade(base, 0.74))
  }
  seg(a: P3, b: P3, col: string, t = 0.5): void {
    line(this.c, this.p(a[0], a[1], a[2]), this.p(b[0], b[1], b[2]), col, t)
  }
  /** Circle on a wall plane (axis y: u is gx; axis x: u is gy), radius in pixels. */
  disc(axis: 'x' | 'y', at: number, u: number, z: number, r: number, col: string): void {
    const pts: P[] = []
    for (let i = 0; i < 28; i++) {
      const t = (i / 28) * Math.PI * 2
      const du = (Math.cos(t) * r) / 14
      pts.push(axis === 'y' ? this.p(u + du, at, z + Math.sin(t) * r) : this.p(at, u + du, z + Math.sin(t) * r))
    }
    poly(this.c, pts, col)
  }
}

// --- palette ----------------------------------------------------------------------------------------

export const SNOW = '#eef5ff'
export const SNOW_MID = '#c4d8f0'
export const SNOW_DARK = '#8ea9d2'
export const WOOD = '#7a5236'
export const WOOD_DARK = '#4a3022'
export const RED = '#c8372d'
export const GREEN = '#2f8f4a'
export const GOLD = '#f2c230'
export const WARM = '#ffd27a'
export const TOYS = ['#c8372d', '#2f72c4', '#f2c230', '#2f8f4a', '#ff9ad6', '#8a3fc0']

// --- landscape pieces -------------------------------------------------------------------------------

export function ridge(c: C, w: number, h: number, base: number, amp: number, seed: number, col: string, hi: string | null, freq = 1): P[] {
  const r = rng(seed)
  const ph = [r() * 6, r() * 6, r() * 6]
  const f = (x: number): number =>
    base + (Math.sin(x * 0.011 * freq + ph[0]) * 0.55 + Math.sin(x * 0.027 * freq + ph[1]) * 0.3 + Math.sin(x * 0.061 * freq + ph[2]) * 0.15) * amp
  const pts: P[] = []
  for (let x = 0; x <= w; x += 4) pts.push([x, f(x)])
  poly(c, [...pts, [w, h], [0, h]], col)
  if (hi) poly(c, [...pts, ...pts.map((p): P => [p[0], p[1] + 3]).reverse()], hi)
  return pts
}

export function aurora(c: C, o: Bounds): void {
  const W = o.width
  const bands: Array<[number, string, string, number]> = [
    [40, '70,235,160', '40,150,200', 0],
    [66, '160,100,235', '70,120,230', 2.1],
    [24, '90,240,190', '60,160,230', 4.3]
  ]
  for (const [y0, hi, lo, ph] of bands) {
    for (let x = 0; x < W; x += 2) {
      const t = x / W
      const top = y0 + Math.sin(t * 7 + ph) * 16 + Math.sin(t * 17 + ph * 2) * 4
      const hgt = 46 + Math.sin(t * 5 + ph * 1.3) * 22
      const g = c.createLinearGradient(0, top, 0, top + hgt)
      const fade = 0.5 + 0.5 * Math.sin(t * 9 + ph)
      g.addColorStop(0, `rgba(${hi},0)`)
      g.addColorStop(0.18, `rgba(${hi},${0.2 + 0.28 * fade})`)
      g.addColorStop(1, `rgba(${lo},0)`)
      c.fillStyle = g
      c.fillRect(x, top, 2, hgt)
    }
  }
}

export function pine2(c: C, x: number, y: number, h: number, seed: number, dark = '#1d5240', lit = '#2f7a56'): void {
  const r = rng(seed)
  rect(c, x - 1, y - 3, 2, 3, WOOD_DARK)
  const tiers = h > 26 ? 5 : 4
  for (let i = 0; i < tiers; i++) {
    const k = i / tiers
    const bot = y - 2 - k * h * 0.78
    const top = bot - h * 0.36
    const wd = h * 0.3 * (1 - k * 0.7) + r()
    poly(c, [[x, top], [x - wd, bot], [x, bot + 1.5]], lit)
    poly(c, [[x, top], [x + wd, bot], [x, bot + 1.5]], dark)
    poly(c, [[x, top], [x - wd * 0.62, top + (bot - top) * 0.6], [x - wd * 0.2, top + (bot - top) * 0.45], [x + wd * 0.3, top + (bot - top) * 0.55], [x + wd * 0.5, top + (bot - top) * 0.7]], '#e8f2ff')
  }
}

export function drift(c: C, cx: number, cy: number, rx: number, ry: number, seed: number): void {
  lump(c, cx, cy, rx, ry, seed, '#fbfdff', SNOW, SNOW_MID)
}

export function candyTree(c: C, x: number, y: number, h: number): void {
  // a candy-cane stalk
  const col = (i: number): string => (i % 2 === 0 ? RED : '#fdfdfd')
  for (let i = 0; i < h; i += 2) rect(c, x, y - i - 2, 2, 2, col(i / 2))
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI
    rect(c, x + 1 - Math.cos(a) * 3.5 - 1, y - h - Math.sin(a) * 3.5, 2, 2, col(k))
  }
}

export function snowman(c: C, x: number, y: number, s: number): void {
  c.fillStyle = 'rgba(80,110,160,0.35)'
  poly(c, ell(x + 1, y, 5 * s, 1.8 * s, 14), 'rgba(80,110,160,0.35)')
  poly(c, ell(x, y - 3 * s, 4 * s, 3.6 * s, 18), '#f4f8ff')
  poly(c, ell(x + s, y - 3 * s, 2.6 * s, 3 * s, 14), '#cfe0f4')
  poly(c, ell(x, y - 8 * s, 3 * s, 2.8 * s, 16), '#fafcff')
  poly(c, ell(x + s * 0.8, y - 8 * s, 1.8 * s, 2.4 * s, 12), '#cfe0f4')
  rect(c, x - 1.2 * s, y - 9 * s, 0.7, 0.7, '#1d2230')
  rect(c, x + 0.8 * s, y - 9 * s, 0.7, 0.7, '#1d2230')
  rect(c, x - 0.2, y - 8 * s, 3 * s, 0.9, '#e8731a')
  rect(c, x - 3 * s, y - 6.4 * s, 6 * s, 1.1, RED)
  rect(c, x - 2.6 * s, y - 11.6 * s, 5.2 * s, 1.2, '#2a2f3a')
  rect(c, x - 1.6 * s, y - 14 * s, 3.2 * s, 2.6 * s, '#2a2f3a')
  line(c, [x - 3.5 * s, y - 4 * s], [x - 6 * s, y - 6 * s], WOOD_DARK)
  line(c, [x + 3.5 * s, y - 4 * s], [x + 6 * s, y - 6.4 * s], WOOD_DARK)
}

export function smoke(c: C, x: number, y: number, seed: number): void {
  const r = rng(seed)
  for (let i = 0; i < 7; i++) {
    const rr = 2 + i * 0.9
    c.fillStyle = `rgba(214,226,244,${0.55 - i * 0.07})`
    poly(c, ell(x + i * 2.4 + r() * 2, y - i * 5, rr, rr * 0.8, 14), `rgba(214,226,244,${0.6 - i * 0.07})`)
  }
}

// --- dollhouse shell ----------------------------------------------------------------------------

export interface Shell {
  w: number
  d: number
  /** Top of the left back wall (plane gx = 0) at gy. */
  hx: (gy: number) => number
  /** Top of the right back wall (plane gy = 0) at gx. */
  hy: (gx: number) => number
  wallL: string
  wallR: string
  floor: string
  seed: number
  mask: Mask
}

export function planksX(f: Fr, at: number, a0: number, a1: number, z0: number, top: (u: number) => number, base: string, seed: number): void {
  const r = rng(seed)
  for (let u = a0; u < a1 - 0.01; u += 0.5) {
    const e = Math.min(u + 0.5, a1)
    const zt = top(u + 0.25)
    f.wx(at, u, e, z0, zt, shade(base, 0.93 + r() * 0.14))
    f.wx(at, u, u + 0.06, z0, zt, shade(base, 0.7))
  }
}
export function planksY(f: Fr, at: number, a0: number, a1: number, z0: number, top: (u: number) => number, base: string, seed: number): void {
  const r = rng(seed)
  for (let u = a0; u < a1 - 0.01; u += 0.5) {
    const e = Math.min(u + 0.5, a1)
    const zt = top(u + 0.25)
    f.wy(at, u, e, z0, zt, shade(base, 0.93 + r() * 0.14))
    f.wy(at, u, u + 0.06, z0, zt, shade(base, 0.7))
  }
}

/** Which half-unit floor tiles exist: a ragged outline whose front edges wander in and out. */
export interface Mask {
  w: number
  d: number
  ok: (i: number, j: number) => boolean
}

/** keep: floor points (gx, gy) that must stay solid. */
export function makeMask(w: number, d: number, seed: number, maxCut: number, keep: Array<[number, number]> = []): Mask {
  const r = rng(seed)
  const nw = Math.round(w * 2)
  const nd = Math.round(d * 2)
  const walk = (n: number): number[] => {
    const out: number[] = []
    let v = 0
    for (let i = 0; i < n; i++) {
      const t = r()
      if (t < 0.3) v = Math.min(maxCut, v + 1 + (r() < 0.25 ? 1 : 0))
      else if (t < 0.6) v = Math.max(0, v - 1 - (r() < 0.25 ? 1 : 0))
      out.push(v)
    }
    return out
  }
  const cy = walk(nw)
  const cx = walk(nd)
  for (const [gx, gy] of keep) {
    const i = Math.floor(gx * 2)
    const j = Math.floor(gy * 2)
    for (let k = Math.max(0, i - 1); k <= Math.min(nw - 1, i + 1); k++) cy[k] = Math.min(cy[k], Math.max(0, nd - j - 2))
    for (let k = Math.max(0, j - 1); k <= Math.min(nd - 1, j + 1); k++) cx[k] = Math.min(cx[k], Math.max(0, nw - i - 2))
  }
  return { w, d, ok: (i, j) => i >= 0 && j >= 0 && i < nw && j < nd && j < nd - cy[i] && i < nw - cx[j] }
}

/** Floor with board seams, and a ragged icicle-hung edge wherever a tile has no neighbour. */
export function floorSlab(f: Fr, m: Mask, col: string, seed: number, z = 0): void {
  const r = rng(seed)
  const nw = Math.round(m.w * 2)
  const nd = Math.round(m.d * 2)
  const order: Array<[number, number]> = []
  for (let i = 0; i < nw; i++) for (let j = 0; j < nd; j++) if (m.ok(i, j)) order.push([i, j])
  order.sort((p, q) => p[0] + p[1] - (q[0] + q[1]))
  for (const [i, j] of order) {
    const u = i / 2
    const v = j / 2
    f.floor(u, v, u + 0.5, v + 0.5, z, shade(col, i % 2 === 0 ? 1.12 : 1.02))
    if (!m.ok(i, j + 1)) {
      const dz = 3 + r() * 2.4
      f.q([[u, v + 0.5, z], [u + 0.5, v + 0.5, z], [u + 0.5, v + 0.5, z - dz], [u, v + 0.5, z - dz]], shade(col, 0.78))
      f.q([[u, v + 0.5, z], [u + 0.5, v + 0.5, z], [u + 0.5, v + 0.5, z + 0.8], [u, v + 0.5, z + 0.8]], SNOW)
      if (r() < 0.45) {
        const p = f.p(u + 0.25, v + 0.5, z - dz)
        poly(f.c, [[p[0] - 1, p[1]], [p[0] + 1, p[1]], [p[0], p[1] + 3 + r() * 5]], '#cfe9ff')
      }
    }
    if (!m.ok(i + 1, j)) {
      const dz = 3 + r() * 2.4
      f.q([[u + 0.5, v, z], [u + 0.5, v + 0.5, z], [u + 0.5, v + 0.5, z - dz], [u + 0.5, v, z - dz]], shade(col, 0.58))
      f.q([[u + 0.5, v, z], [u + 0.5, v + 0.5, z], [u + 0.5, v + 0.5, z + 0.8], [u + 0.5, v, z + 0.8]], SNOW_MID)
      if (r() < 0.45) {
        const p = f.p(u + 0.5, v + 0.25, z - dz)
        poly(f.c, [[p[0] - 1, p[1]], [p[0] + 1, p[1]], [p[0], p[1] + 3 + r() * 5]], '#a9c8ec')
      }
    }
  }
}

export function shell(f: Fr, s: Shell): void {
  planksX(f, 0, 0, s.d, 0, s.hx, s.wallL, s.seed)
  planksY(f, 0, 0, s.w, 0, s.hy, s.wallR, s.seed + 1)
  floorSlab(f, s.mask, s.floor, s.seed + 2)
  // skirting
  f.wx(0, 0, s.d, 0, 1.6, '#3a2418')
  f.wy(0, 0, s.w, 0, 1.6, '#3a2418')
}

/** Snow caps along a jagged wall top. */
export function snowTopX(f: Fr, at: number, a0: number, a1: number, top: (u: number) => number): void {
  for (let u = a0; u < a1 - 0.01; u += 0.5) {
    const zt = top(u + 0.25)
    f.wx(at, u, Math.min(u + 0.5, a1), zt - 0.6, zt + 1.4, SNOW)
  }
}
export function snowTopY(f: Fr, at: number, a0: number, a1: number, top: (u: number) => number): void {
  for (let u = a0; u < a1 - 0.01; u += 0.5) {
    const zt = top(u + 0.25)
    f.wy(at, u, Math.min(u + 0.5, a1), zt - 0.6, zt + 1.4, SNOW)
  }
}

/** Candy-striped roof band: a quad strip on a sloped plane, jagged lower boundary. */
export function roofStrip(f: Fr, gx0: number, gx1: number, ridgeY: number, ridgeZ: number, eaveY: number, eaveZ: number, cut: (gx: number) => number, seed: number, cols: [string, string] = [RED, '#f6efe6']): void {
  const r = rng(seed)
  void r
  for (let u = gx0; u < gx1 - 0.01; u += 0.5) {
    const e = Math.min(u + 0.5, gx1)
    const k = cut(u + 0.25) // 0..1 of the way from ridge to eave that survives
    const yb = ridgeY + (eaveY - ridgeY) * k
    const zb = ridgeZ + (eaveZ - ridgeZ) * k
    const col = Math.floor(u * 2) % 2 === 0 ? cols[0] : cols[1]
    f.q([[u, ridgeY, ridgeZ], [e, ridgeY, ridgeZ], [e, yb, zb], [u, yb, zb]], shade(col, 1.0))
    f.q([[u, yb, zb], [e, yb, zb], [e, yb, zb + 1.4], [u, yb, zb + 1.4]], '#fdfdff') // snow lip
    f.q([[u, yb, zb - 0.1], [e, yb, zb - 0.1], [e, yb + 0.12, zb - 1.3], [u, yb + 0.12, zb - 1.3]], '#6b2a24')
  }
}

// --- props ------------------------------------------------------------------------------------------

export function present(f: Fr, gx: number, gy: number, gz: number, s: number, body: string, rib: string): void {
  f.box(gx, gy, gz, s, s, s * 12, body)
  f.wy(gy + s, gx + s * 0.4, gx + s * 0.6, gz, gz + s * 12, rib)
  f.floor(gx + s * 0.4, gy, gx + s * 0.6, gy + s, gz + s * 12, rib)
}

export function gears(c: C, x: number, y: number, r: number, col: string): void {
  poly(c, ell(x, y, r, r, 20), shade(col, 0.7))
  poly(c, ell(x, y, r * 0.78, r * 0.78, 20), col)
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2
    rect(c, x + Math.cos(a) * (r + 0.6) - 0.7, y + Math.sin(a) * (r + 0.6) - 0.7, 1.4, 1.4, col)
  }
  poly(c, ell(x, y, r * 0.3, r * 0.3, 10), '#1d2230')
}

export function lights(c: C, a: P, b: P, sag: number, n: number, seed: number): void {
  const r = rng(seed)
  let prev = a
  const cols = ['#ff4a4a', '#ffd35c', '#5ac8ff', '#7be08a', '#ff8ad8']
  const pts: P[] = []
  for (let i = 0; i <= n; i++) {
    const t = i / n
    pts.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + Math.sin(t * Math.PI) * sag])
  }
  for (const p of pts.slice(1)) {
    line(c, prev, p, '#2a3a2a')
    prev = p
  }
  for (const p of pts) {
    const col = cols[Math.floor(r() * cols.length)]
    rect(c, p[0] - 0.5, p[1] + 0.5, 1.5, 1.5, col)
    glow(c, p[0], p[1] + 1, 3.2, '255,235,170', 0.35)
  }
}

export function xmasTree(f: Fr, gx: number, gy: number, z: number, h: number, out: Pt[]): Pt {
  const b = f.p(gx, gy, z)
  rect(f.c, b[0] - 1.5, b[1] - 4, 3, 4, WOOD_DARK)
  const tiers = 5
  for (let i = 0; i < tiers; i++) {
    const k = i / tiers
    const bot = b[1] - 3 - k * h * 0.8
    const top = bot - h * 0.34
    const wd = h * 0.26 * (1 - k * 0.72)
    poly(f.c, [[b[0], top], [b[0] - wd, bot], [b[0] + wd, bot]], '#2a7a4a')
    poly(f.c, [[b[0], top], [b[0] + wd, bot], [b[0] + wd * 0.1, bot + 1]], '#1d5a38')
    for (let j = 0; j < 3; j++) {
      const px = b[0] + (j - 1) * wd * 0.55
      const py = bot - (1 - Math.abs(j - 1) * 0.5) * 2.2
      rect(f.c, px - 0.7, py - 0.7, 1.6, 1.6, ['#ff4a4a', '#ffd35c', '#5ac8ff', '#ff8ad8'][(i + j) % 4])
      out.push({ x: px, y: py })
    }
  }
  const sy = b[1] - 3 - h * 0.8 - h * 0.34
  star(f.c, b[0], sy - 1, 3.4, '#ffe680')
  return { x: b[0], y: sy - 1 }
}

export function star(c: C, x: number, y: number, r: number, col: string): void {
  const pts: P[] = []
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i / 10) * Math.PI * 2
    const rr = i % 2 === 0 ? r : r * 0.45
    pts.push([x + Math.cos(a) * rr, y + Math.sin(a) * rr])
  }
  glow(c, x, y, r * 3, '255,226,120', 0.35)
  poly(c, pts, col)
}

export function armchair(f: Fr, gx: number, gy: number, dir: 'x' | 'y', col: string, flip = false): void {
  // back on the low side by default, on the high side when flipped (so the chair faces the other way)
  const bk = flip ? 0.85 : -0.35
  if (dir === 'x') {
    f.box(gx, gy, 0, 1.3, 1.3, 5, col)
    f.box(gx + bk, gy - 0.05, 0, 0.45, 1.4, 12, shade(col, 0.88))
    f.box(gx, gy - 0.1, 0, 1.3, 0.3, 8, shade(col, 0.8))
    f.box(gx, gy + 1.15, 0, 1.3, 0.3, 8, shade(col, 0.8))
  } else {
    f.box(gx, gy, 0, 1.3, 1.3, 5, col)
    f.box(gx - 0.05, gy + bk, 0, 1.4, 0.45, 12, shade(col, 0.88))
    f.box(gx - 0.1, gy, 0, 0.3, 1.3, 8, shade(col, 0.8))
    f.box(gx + 1.15, gy, 0, 0.3, 1.3, 8, shade(col, 0.8))
  }
}

export function arch(f: Fr, axis: 'x' | 'y', at: number, a: number, b: number, z0: number, z1: number, fill: string, trim: string): void {
  const m = (a + b) / 2
  const rad = (b - a) / 2
  const pts: P3[] = []
  const put = (u: number, z: number): P3 => (axis === 'y' ? [u, at, z] : [at, u, z])
  pts.push(put(a, z0))
  for (let i = 0; i <= 10; i++) {
    const t = Math.PI - (Math.PI * i) / 10
    pts.push(put(m + Math.cos(t) * rad, z1 + Math.sin(t) * rad * 5))
  }
  pts.push(put(b, z0))
  const grown: P3[] = pts.map((p) => {
    const u = axis === 'y' ? p[0] : p[1]
    const du = (u - m) * 0.1
    return axis === 'y' ? [p[0] + du, p[1], p[2] + (p[2] > z0 ? 0.8 : -0.5)] : [p[0], p[1] + du, p[2] + (p[2] > z0 ? 0.8 : -0.5)]
  })
  f.q(grown, trim)
  f.q(pts, fill)
}

