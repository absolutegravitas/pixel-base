// The North Pole buildings other than the toy factory: clock tower, grand hall, fireside lodge, kitchen, stable.
import { rng, shade } from './gfx'
import type { Pt } from './gfx'
import type { RoomId } from './rooms'
import {
  Fr, GOLD, GREEN, RED, SNOW, SNOW_MID, TOYS, WARM, WOOD, WOOD_DARK,
  arch, armchair, drift, smoke, ell, glow, line, lights, poly, rect, roofStrip, shell, snowTopX, snowTopY, star, xmasTree
} from './pole-kit'
import { makeMask } from './pole-kit'
import type { C, Mask, P, P3 } from './pole-kit'

type Anchors = Record<RoomId, Pt[]>
type Plates = Record<RoomId, Pt>

/** A crag or snow bank under a building's floor, following the floor's ragged outline, drifts at its foot. */
export function crag(f: Fr, m: Mask, depth: number, seed: number, col = '#6c7fa8'): void {
  const r = rng(seed)
  const nw = Math.round(m.w * 2)
  const nd = Math.round(m.d * 2)
  const tiles: Array<[number, number]> = []
  for (let i = 0; i < nw; i++) for (let j = 0; j < nd; j++) if (m.ok(i, j)) tiles.push([i, j])
  tiles.sort((p, q) => p[0] + p[1] - (q[0] + q[1]))
  const feet: Array<[number, number, number]> = []
  for (const [i, j] of tiles) {
    const u = i / 2
    const v = j / 2
    if (!m.ok(i, j + 1)) {
      const b = -depth - r() * 7
      f.q([[u, v + 0.5, -2], [u + 0.5, v + 0.5, -2], [u + 0.5, v + 0.5, b], [u, v + 0.5, b]], shade(col, 0.92 + r() * 0.16))
      if (r() > 0.55) f.q([[u + 0.1, v + 0.5, -6 - r() * 8], [u + 0.4, v + 0.5, -6 - r() * 8], [u + 0.4, v + 0.5, -10 - r() * 14], [u + 0.1, v + 0.5, -10 - r() * 14]], shade(col, 0.7))
      if (r() < 0.3) feet.push([u + 0.25, v + 0.5, b])
    }
    if (!m.ok(i + 1, j)) {
      const b = -depth - r() * 7
      f.q([[u + 0.5, v, -2], [u + 0.5, v + 0.5, -2], [u + 0.5, v + 0.5, b], [u + 0.5, v, b]], shade(col, 0.62 + r() * 0.14))
      if (r() > 0.55) f.q([[u + 0.5, v + 0.1, -6 - r() * 8], [u + 0.5, v + 0.4, -6 - r() * 8], [u + 0.5, v + 0.4, -10 - r() * 14], [u + 0.5, v + 0.1, -10 - r() * 14]], shade(col, 0.45))
      if (r() < 0.3) feet.push([u + 0.5, v + 0.25, b])
    }
  }
  for (const [gx, gy, gz] of feet) {
    const p = f.p(gx, gy, gz)
    drift(f.c, p[0], p[1] + 2, 11 + r() * 10, 4 + r() * 3, seed * 7 + gx * 13 + gy * 5)
  }
}

export function toyShelf(f: Fr, axis: 'x' | 'y', a0: number, a1: number, z: number, seed: number): void {
  const r = rng(seed)
  if (axis === 'y') f.box(a0, 0.05, z, a1 - a0, 0.6, 1.4, WOOD)
  else f.box(0.05, a0, z, 0.6, a1 - a0, 1.4, WOOD)
  for (let u = a0 + 0.1; u < a1 - 0.35; u += 0.45 + r() * 0.25) {
    const w = 0.28 + r() * 0.22
    const h = 3 + r() * 6
    const col = TOYS[Math.floor(r() * TOYS.length)]
    if (axis === 'y') f.box(u, 0.15, z + 1.4, w, 0.4, h, col)
    else f.box(0.15, u, z + 1.4, 0.4, w, h, col)
    if (r() > 0.6) {
      const p = axis === 'y' ? f.p(u + w / 2, 0.35, z + 1.4 + h) : f.p(0.35, u + w / 2, z + 1.4 + h)
      rect(f.c, p[0] - 1, p[1] - 2, 2, 2, '#f2c9a0') // a doll's head
      rect(f.c, p[0] - 1, p[1] - 3, 2, 1, '#2a2f3a')
    }
  }
}

export function elfOnShelf(f: Fr, gx: number, gy: number, z: number): void {
  const b = f.p(gx, gy, z)
  rect(f.c, b[0] - 1.5, b[1] - 4, 3, 3, RED)
  rect(f.c, b[0] - 1.5, b[1] - 6.4, 3, 2.4, '#f2c9a0')
  poly(f.c, [[b[0] - 1.8, b[1] - 6.4], [b[0] + 1.8, b[1] - 6.4], [b[0] + 0.6, b[1] - 10]], GREEN)
  rect(f.c, b[0] - 1.8, b[1] - 1.2, 1, 3, GREEN)
  rect(f.c, b[0] + 0.8, b[1] - 1.2, 1, 3, GREEN)
  rect(f.c, b[0] + 0.4, b[1] - 10.8, 1, 1, '#fff')
}

// --- the clock tower ----------------------------------------------------------------------------

export function clockTower(c: C, x: number, y: number): void {
  const f = new Fr(c, x, y)
  drift(c, x, y + 30, 66, 12, 901)
  for (let u = 0; u < 3; u += 0.5) {
    f.wy(3, u, u + 0.5, 0, 64, Math.floor(u * 2) % 2 === 0 ? '#e6d8b8' : '#dccca8')
    f.wx(3, u, u + 0.5, 0, 64, Math.floor(u * 2) % 2 === 0 ? '#a8987a' : '#9e8e70')
  }
  f.box(-0.12, 3, 0, 3.24, 0.2, 5, '#8a8a96')
  for (const z of [16, 34, 56]) {
    f.wy(3.01, 0, 3, z, z + 1.6, '#6a4a30')
    f.wx(3.01, 0, 3, z, z + 1.6, '#4a3220')
  }
  f.wy(3.01, 0, 0.18, 0, 64, '#6a4a30')
  f.wy(3.01, 2.82, 3, 0, 64, '#6a4a30')
  f.wx(3.01, 0, 0.18, 0, 64, '#4a3220')
  f.wx(3.01, 2.82, 3, 0, 64, '#4a3220')
  for (const [ax, col] of [['y', 0], ['x', 1]] as Array<['x' | 'y', number]>) {
    const at = 3.05
    f.disc(ax, at, 1.5, 40, 11.4, '#c89a2a')
    f.disc(ax, at, 1.5, 40, 9.8, '#faf4e0')
    const pu = (u: number, z: number): P => (ax === 'y' ? f.p(u, at, z) : f.p(at, u, z))
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2
      const p = pu(1.5 + (Math.cos(a) * 8.2) / 14, 40 + Math.sin(a) * 8.2)
      rect(c, p[0] - 0.5, p[1] - 0.5, 1, 1, '#2a2f3a')
    }
    const hand = (ang: number, len: number): void => line(c, pu(1.5, 40), pu(1.5 + (Math.cos(ang) * len) / 14, 40 + Math.sin(ang) * len), '#2a2f3a', 1)
    hand(-Math.PI / 2 + col * 0.2, 5.5)
    hand(-Math.PI / 6 + col * 0.1, 8)
  }
  f.box(0.3, 0.3, 64, 2.4, 2.4, 22, '#d6c6a4')
  for (const ax of ['y', 'x'] as const) {
    arch(f, ax, 2.71, 0.8, 2.2, 68, 76, '#1a1624', '#8a6a3a')
    const bp = ax === 'y' ? f.p(1.5, 2.71, 72) : f.p(2.71, 1.5, 72)
    poly(c, [[bp[0] - 3, bp[1] + 2], [bp[0] - 1.6, bp[1] - 3], [bp[0] + 1.6, bp[1] - 3], [bp[0] + 3, bp[1] + 2]], '#e8b830')
  }
  const apex: P3 = [1.5, 1.5, 124]
  const n = 8
  for (let i = 0; i < n; i++) {
    const side = i < n / 2
    const t0 = side ? i : i - n / 2
    const a: P3 = side ? [-0.3 + 0.9 * t0, 3.3, 86] : [3.3, 3.3 - 0.9 * t0, 86]
    const b: P3 = side ? [-0.3 + 0.9 * (t0 + 1), 3.3, 86] : [3.3, 3.3 - 0.9 * (t0 + 1), 86]
    const base = i % 2 === 0 ? RED : '#f6efe6'
    f.q([a, b, apex], side ? base : shade(base, 0.74))
  }
  f.q([[-0.3, 3.3, 86], [3.3, 3.3, 86], [3.3, 3.3, 84.4], [-0.3, 3.3, 84.4]], '#fdfdff')
  f.q([[3.3, 3.3, 86], [3.3, -0.3, 86], [3.3, -0.3, 84.4], [3.3, 3.3, 84.4]], SNOW_MID)
  const a = f.p(1.5, 1.5, 124)
  line(c, a, [a[0], a[1] - 8], '#c8a02a', 1)
  star(c, a[0], a[1] - 11, 3.6, '#ffe680')
}

// --- the grand hall -----------------------------------------------------------------------------

export function grandHall(c: C, anchors: Anchors, plates: Plates, x: number, y: number, treeLights: Pt[]): { santa: Pt; star: Pt } {
  const f = new Fr(c, x, y)
  const W = 7
  const D = 5
  const jag = (u: number): number => (u > 3.2 ? ((Math.floor(u * 4) * 7) % 6) + (u - 3.2) * 3 : 0)
  const mask = makeMask(W, D, 31, 2, [[2.2, 3.1], [3.5, 3.5], [4.6, 3.4], [3.2, 4.5], [3.5, 2.6], [5.9, 3.4]])
  crag(f, mask, 38, 31)
  const hx = (gy: number): number => (gy <= 2.5 ? 50 + (gy / 2.5) * 36 : 86 - (gy - 2.5) * 14.4 - jag(gy) * 1.4)
  shell(f, { w: W, d: D, hx, hy: () => 50, wallL: '#8f3a38', wallR: '#2f5a46', floor: '#7a5a42', seed: 40, mask })
  f.floor(2.0, 0.4, 5.0, D - 1, 0, '#a8302e')
  f.floor(2.1, 0.4, 2.2, D - 1, 0, GOLD)
  f.floor(4.8, 0.4, 4.9, D - 1, 0, GOLD)
  f.q([[0, 0, 50], [W, 0, 50], [W, 2.5, 86], [0, 2.5, 86]], '#4a3022')
  for (let u = 0.5; u < W; u += 1) f.seg([u, 0, 50], [u, 2.5, 86], '#2f1e14', 0.9)
  f.seg([0, 2.5, 86], [W, 2.5, 86], '#2f1e14', 1.6)
  snowTopX(f, 0, 0, D, hx)
  for (const g0 of [0.5, 5.3]) {
    arch(f, 'y', 0, g0, g0 + 1.3, 14, 34, '#16264a', '#f4efe0')
    for (let i = 0; i < 9; i++) {
      const p = f.p(g0 + 0.15 + ((i * 37) % 10) * 0.1, 0, 20 + ((i * 53) % 24))
      rect(c, p[0], p[1], 0.7, 0.7, '#fff')
    }
    f.wy(0, g0 + 0.62, g0 + 0.7, 14, 40, '#f4efe0')
    f.wy(0, g0, g0 + 1.3, 25, 26, '#f4efe0')
  }
  for (const g0 of [2.0, 4.6]) {
    f.wy(0, g0, g0 + 0.4, 28, 48, RED)
    f.wy(0, g0, g0 + 0.4, 26, 28, GOLD)
    f.wy(0, g0 + 0.1, g0 + 0.3, 24, 26, RED)
  }
  f.wx(0, 0.5, 2.4, 30, 48, '#e8dcc0')
  f.wx(0, 0.62, 2.28, 31.5, 46.5, '#cdb98a')
  for (const [g0, g1, z0, z1] of [[0.9, 1.5, 34, 42], [1.4, 2.0, 36, 44], [0.8, 1.2, 41, 45]] as Array<[number, number, number, number]>) f.wx(0, g0, g1, z0, z1, '#4a8a56')
  f.wx(0, 3.0, 3.8, 30, 36, '#c8372d')
  f.wx(0, 3.0, 3.8, 30, 31, GOLD)
  const wr0 = f.p(0, 4.2, 36)
  poly(c, ell(wr0[0], wr0[1], 7, 7, 20), GREEN)
  poly(c, ell(wr0[0], wr0[1], 4, 4, 20), '#8f3a38')
  rect(c, wr0[0] - 2, wr0[1] + 5, 4, 3, RED)
  // a gallery catwalk along the left wall with its own stair down to the floor
  f.box(0, 0.3, 21, 1.1, 2.3, 2, WOOD)
  for (const gy of [0.35, 1.0, 1.6, 2.5]) f.box(0.95, gy, 23, 0.1, 0.1, 8, '#f6efe6')
  f.seg([1.0, 0.35, 31], [1.0, 2.55, 31], '#f6efe6', 1.2)
  for (let k = 0; k < 5; k++) f.box(0, 2.6 + k * 0.5, 0, 1.1, 0.5, 19 - k * 4.2, k % 2 ? '#8a5a3a' : '#9a6a44')
  f.seg([1.05, 2.6, 31], [1.05, 5.1, 12], '#f6efe6', 1.2)
  // throne on a dais
  f.box(2.1, 0.3, 0, 2.8, 2.1, 3.4, '#5a3a28')
  f.wy(2.4, 2.1, 4.9, 2.6, 3.4, GOLD)
  f.wx(4.9, 0.3, 2.4, 2.6, 3.4, '#b8921e')
  f.box(2.7, 0.55, 3.4, 1.6, 1.4, 5, '#b8302e')
  f.box(2.7, 0.55, 3.4, 1.6, 0.35, 28, '#8a1f24')
  f.box(2.55, 0.55, 3.4, 0.25, 1.4, 11, '#6a1a20')
  f.box(4.2, 0.55, 3.4, 0.25, 1.4, 11, '#6a1a20')
  f.box(3.0, 0.4, 31.4, 1.0, 0.3, 2.4, '#c8a02a')
  const th = f.p(3.5, 0.7, 37)
  star(c, th[0], th[1], 3.2, '#ffe680')
  // the great globe
  f.box(5.55, 3.05, 0, 0.7, 0.7, 4, WOOD_DARK)
  f.box(5.8, 3.3, 4, 0.2, 0.2, 7, '#c8a02a')
  const gp = f.p(5.9, 3.4, 22)
  poly(c, ell(gp[0], gp[1], 13, 13, 30), '#1f4a86')
  poly(c, ell(gp[0] - 2, gp[1] - 2, 10.5, 10.5, 30), '#2f6ab0')
  poly(c, ell(gp[0] - 3, gp[1] - 3, 6.5, 6.5, 30), '#4a8ad0')
  poly(c, [[gp[0] - 6, gp[1] - 7], [gp[0] - 1, gp[1] - 8], [gp[0] + 1, gp[1] - 3], [gp[0] - 3, gp[1] + 1], [gp[0] - 7, gp[1] - 2]], '#4a9a58')
  poly(c, [[gp[0] + 3, gp[1] - 1], [gp[0] + 9, gp[1] - 3], [gp[0] + 10, gp[1] + 4], [gp[0] + 5, gp[1] + 9], [gp[0] + 2, gp[1] + 3]], '#3e8a4c')
  poly(c, [[gp[0] - 3, gp[1] - 12], [gp[0] + 3, gp[1] - 12], [gp[0] + 5, gp[1] - 10], [gp[0] - 4, gp[1] - 10]], '#f4f8ff')
  for (let i = 0; i < 36; i++) {
    const t0 = -2.6 + (i * 3.1) / 36
    const t1 = -2.6 + ((i + 1) * 3.1) / 36
    line(c, [gp[0] + Math.cos(t0) * 14.5, gp[1] + Math.sin(t0) * 14.5], [gp[0] + Math.cos(t1) * 14.5, gp[1] + Math.sin(t1) * 14.5], '#d8b030', 0.8)
  }
  line(c, [gp[0] - 12, gp[1] + 4], [gp[0] + 12, gp[1] - 4], '#d8b030', 0.8)
  // map table
  f.box(0.9, 3.0, 0, 2.6, 1.7, 9, WOOD)
  f.floor(0.9, 3.0, 3.5, 4.7, 9, '#e8dcc0')
  for (const [a, b2, c2, d2] of [[1.2, 3.3, 1.9, 3.9], [2.2, 3.6, 3.1, 4.4]] as Array<[number, number, number, number]>) f.floor(a, b2, c2, d2, 9.1, '#4a8a56')
  rect(c, f.p(2.4, 3.8, 9)[0], f.p(2.4, 3.8, 9)[1] - 3, 1, 3, '#d8353a')
  rect(c, f.p(1.5, 3.6, 9)[0], f.p(1.5, 3.6, 9)[1] - 3, 1, 3, '#ffd35c')
  // chandelier and the corner tree
  const ch = f.p(3.5, 2.5, 46)
  line(c, [ch[0], f.p(3.5, 2.5, 80)[1]], ch, '#3a2418', 0.8)
  poly(c, ell(ch[0], ch[1], 14, 3.4, 22), '#c8a02a')
  for (let i = -2; i <= 2; i++) {
    rect(c, ch[0] + i * 5.2 - 0.5, ch[1] - 4, 1.2, 4, '#fff6dc')
    rect(c, ch[0] + i * 5.2 - 0.3, ch[1] - 6, 0.8, 1.6, '#ffc84a')
    glow(c, ch[0] + i * 5.2, ch[1] - 5, 6, '255,220,130', 0.5)
  }
  const treeStar = xmasTree(f, 6.5, 1.0, 0, 52, treeLights)
  const pk = f.p(6.45, 1.1, 14)
  poly(c, ell(pk[0], pk[1], 1.2, 2.6, 8), '#4a9a3a') // a pickle ornament
  rect(c, pk[0] - 0.2, pk[1] - 3.4, 0.8, 1, '#c8a02a')
  lights(c, f.p(0, 0.2, 50), f.p(W, 0.2, 50), 6, 22, 61)
  roofStrip(f, 5.3, W, 2.5, 86, D, 50, (u) => 0.3 + ((Math.floor(u * 3) * 5) % 4) * 0.08, 41)
  roofStrip(f, 0, 1.0, 2.5, 86, D, 50, (u) => 0.25 + ((Math.floor(u * 5) * 3) % 3) * 0.08, 42)
  f.box(5.8, 0.15, 56, 0.9, 0.8, 26, '#8a4a38')
  f.box(5.7, 0.05, 81, 1.1, 1.0, 1.8, SNOW)
  smoke(c, f.p(6.2, 0.5, 84)[0], f.p(6.2, 0.5, 84)[1], 321)
  for (const [gx, gy] of [[2.2, 3.1], [3.5, 3.5], [4.6, 3.4], [3.2, 4.5]] as Array<[number, number]>) anchors.meeting.push(f.pt(gx, gy, 0))
  plates.meeting = f.pt(3.4, D, -22)
  return { santa: f.pt(3.5, 2.6, 3.4), star: treeStar }
}

// --- the fireside lodge -------------------------------------------------------------------------

export function lodge(c: C, anchors: Anchors, plates: Plates, x: number, y: number): { hearth: Pt; floor: Pt[] } {
  const f = new Fr(c, x, y)
  const W = 5
  const D = 4
  const mask = makeMask(W, D, 77, 2, [[2.0, 2.4], [2.9, 2.5], [2.4, 3.3], [0.5, 2.2], [3.4, 2.4]])
  crag(f, mask, 16, 77, '#7a8cb0')
  const hx = (gy: number): number => (gy <= 2 ? 34 + gy * 8 : 50 - (gy - 2) * 8 - (((Math.floor(gy * 4) * 5) % 4) + 1) * 1.6)
  shell(f, { w: W, d: D, hx, hy: () => 34, wallL: '#8a5a3c', wallR: '#a46a44', floor: '#8a6a4a', seed: 70, mask })
  f.q([[0, 0, 34], [W, 0, 34], [W, 2, 50], [0, 2, 50]], '#4a3022')
  for (let u = 0.5; u < W; u += 1) f.seg([u, 0, 34], [u, 2, 50], '#2f1e14', 0.9)
  snowTopX(f, 0, 0, D, hx)
  // log courses on the back wall
  for (let z = 4; z < 34; z += 5) f.wy(0, 0, W, z, z + 0.7, '#5a3a24')
  // fireplace: stone surround, glowing hearth, mantle and stockings
  f.box(1.6, 0.05, 0, 2.0, 0.9, 25, '#8e8a9a')
  f.wy(0.96, 2.0, 3.2, 1.6, 13, '#150c08')
  for (let u = 2.1; u < 3.1; u += 0.14) f.wy(0.97, u, u + 0.14, 1.6, 5 + ((Math.floor(u * 20) * 7) % 6), ['#e8541a', '#ffb02e', '#ff7a1c'][Math.floor(u * 20) % 3])
  const hg = f.p(2.6, 1.2, 6)
  glow(c, hg[0], hg[1], 22, '255,150,60', 0.55)
  f.box(1.4, 0, 25, 2.4, 1.1, 1.6, WOOD)
  for (const [u, col] of [[1.8, RED], [2.4, GREEN], [3.0, RED]] as Array<[number, string]>) {
    f.wy(1.12, u, u + 0.28, 17, 24.5, col)
    f.wy(1.12, u, u + 0.28, 23, 24.5, '#fdfdfd')
  }
  const wa = f.p(2.6, 0.2, 33)
  poly(c, ell(wa[0], wa[1], 6, 4, 14), GREEN)
  rect(c, wa[0] - 1.4, wa[1] - 1.4, 2.8, 2.8, RED)
  // window, rug, armchairs, side table with milk and cookies
  arch(f, 'y', 0, 3.9, 4.8, 12, 24, '#16264a', '#f4efe0')
  f.q([[1.1, 1.8, 0], [3.9, 1.8, 0], [3.9, 3.6, 0], [1.1, 3.6, 0]], '#b8352e')
  f.q([[1.3, 2.0, 0.1], [3.7, 2.0, 0.1], [3.7, 3.4, 0.1], [1.3, 3.4, 0.1]], '#e8dcc0')
  armchair(f, 0.5, 2.2, 'x', '#2f6a4a', false)
  armchair(f, 3.4, 2.4, 'x', '#c8372d', true)
  f.box(4.1, 0.5, 0, 0.7, 0.7, 8, WOOD)
  rect(c, f.p(4.35, 0.8, 8)[0] - 1.6, f.p(4.35, 0.8, 8)[1] - 4, 2, 4, '#fdfdfd') // milk
  poly(c, ell(f.p(4.5, 0.9, 8)[0] + 2, f.p(4.5, 0.9, 8)[1] - 1, 3, 1.2, 10), '#f4efe0')
  rect(c, f.p(4.5, 0.9, 8)[0] + 1, f.p(4.5, 0.9, 8)[1] - 2.4, 2, 1.4, '#c98a4a')
  f.box(2.2, 0.15, 25, 0.6, 0.6, 38, '#8a4a38')
  f.box(2.1, 0.05, 61, 0.8, 0.8, 1.6, SNOW)
  smoke(c, f.p(2.55, 0.5, 66)[0], f.p(2.55, 0.5, 66)[1], 77)
  lights(c, f.p(0, 0.2, 34), f.p(W, 0.2, 34), 4, 14, 71)
  roofStrip(f, 3.1, W, 2, 50, D, 34, (u) => 0.3 + ((Math.floor(u * 3) * 5) % 4) * 0.09, 72)
  roofStrip(f, 0, 0.7, 2, 50, D, 34, (u) => 0.25 + ((Math.floor(u * 4) * 3) % 3) * 0.1, 73)
  for (const [gx, gy] of [[2.0, 2.4], [2.9, 2.5], [2.4, 3.3]] as Array<[number, number]>) anchors.lounge.push(f.pt(gx, gy, 0))
  plates.lounge = f.pt(2.5, D, -9)
  return { hearth: f.pt(2.6, 1.0, 7), floor: [f.pt(1.6, 2.4, 0), f.pt(2.6, 2.8, 0), f.pt(3.4, 2.4, 0)] }
}

// --- the gingerbread kitchen --------------------------------------------------------------------

export function kitchen(c: C, anchors: Anchors, plates: Plates, x: number, y: number): void {
  const f = new Fr(c, x, y)
  const W = 5
  const D = 4
  const mask = makeMask(W, D, 91, 2, [[1.9, 2.0], [3.0, 2.6], [2.2, 3.1], [4.2, 3.2]])
  crag(f, mask, 10, 91, '#8e9cc0')
  const hx = (gy: number): number => (gy <= 2 ? 30 + gy * 9 : 48 - (gy - 2) * 9 - (((Math.floor(gy * 4) * 3) % 4) + 1) * 1.8)
  shell(f, { w: W, d: D, hx, hy: () => 30, wallL: '#a8683a', wallR: '#b9783f', floor: '#8a6a46', seed: 90, mask })
  f.q([[0, 0, 30], [W, 0, 30], [W, 2, 48], [0, 2, 48]], '#6a3e22')
  // white icing scallops along the wall tops, gumdrops
  for (let u = 0; u < W; u += 0.5) {
    const p = f.p(u + 0.25, 0, 30)
    poly(c, ell(p[0], p[1] + 1, 2.8, 2.2, 8, 0, Math.PI), '#fdfdfd')
  }
  for (let u = 0.6; u < W - 0.3; u += 0.9) {
    const p = f.p(u, 0, 26)
    rect(c, p[0] - 1, p[1] - 1, 2, 2, ['#e8454a', '#4ac86a', '#ffd35c', '#ff8ad8'][Math.floor(u * 3) % 4])
  }
  for (let z = 2; z < 30; z += 5) f.wy(0, 0, W, z, z + 0.5, '#8a4e2a')
  snowTopX(f, 0, 0, D, hx)
  // iron stove with a glowing oven door and a flue
  f.box(2.9, 0.1, 0, 1.8, 1.4, 20, '#3a3a44')
  f.wy(1.52, 3.15, 4.45, 3, 14, '#14100e')
  f.wy(1.53, 3.25, 4.35, 3.8, 12.6, '#ff9a3c')
  f.wy(1.54, 3.4, 4.2, 4.6, 8, '#ffd35c')
  glow(c, f.p(3.8, 1.6, 8)[0], f.p(3.8, 1.6, 8)[1], 14, '255,150,60', 0.5)
  f.box(3.5, 0.5, 20, 0.5, 0.5, 34, '#2a2a30')
  smoke(c, f.p(3.75, 0.75, 58)[0], f.p(3.75, 0.75, 58)[1], 99)
  // counter with cookies and milk, hanging pots
  f.box(0.15, 0.7, 0, 0.9, 2.6, 9, '#c9a070')
  f.floor(0.15, 0.7, 1.05, 3.3, 9, '#f4efe0')
  for (let i = 0; i < 4; i++) {
    const p = f.p(0.5, 1.0 + i * 0.5, 9)
    poly(c, ell(p[0], p[1] - 1, 2.4, 1.2, 8), '#c98a4a')
    rect(c, p[0] - 0.4, p[1] - 1.2, 0.8, 0.8, '#fdfdfd')
  }
  const mk = f.p(0.6, 3.0, 9)
  rect(c, mk[0] - 1.4, mk[1] - 6, 2.8, 6, '#fdfdfd')
  rect(c, mk[0] - 1, mk[1] - 7.4, 2, 1.4, '#e8454a')
  f.wy(0, 0.2, 2.6, 22, 22.8, '#2a2a30')
  for (const u of [0.6, 1.4, 2.1]) {
    f.wy(0.02, u, u + 0.4, 15 + (u * 3) % 3, 21, '#b0b4c0')
    f.wy(0.02, u, u + 0.4, 21, 22, '#2a2a30')
  }
  const rb = f.p(1.6, 0.2, 31)
  void rb
  // a gingerbread man by the door and a candy-cane post
  const gm = f.p(4.2, 3.2, 0)
  rect(c, gm[0] - 1.6, gm[1] - 6, 3.2, 3.6, '#a8602a')
  poly(c, ell(gm[0], gm[1] - 8, 1.8, 1.8, 10), '#a8602a')
  rect(c, gm[0] - 3, gm[1] - 5.6, 6, 1.2, '#a8602a')
  rect(c, gm[0] - 1.6, gm[1] - 2.6, 1.2, 2.6, '#a8602a')
  rect(c, gm[0] + 0.4, gm[1] - 2.6, 1.2, 2.6, '#a8602a')
  rect(c, gm[0] - 1, gm[1] - 8.6, 0.8, 0.8, '#fff')
  rect(c, gm[0] + 0.4, gm[1] - 8.6, 0.8, 0.8, '#fff')
  rect(c, gm[0] - 0.5, gm[1] - 5.4, 1, 1, '#e8454a')
  rect(c, gm[0] - 0.5, gm[1] - 4, 1, 1, '#4ac86a')
  lights(c, f.p(0, 0.2, 30), f.p(W, 0.2, 30), 3, 12, 92)
  roofStrip(f, 2.8, W, 2, 48, D, 30, (u) => 0.32 + ((Math.floor(u * 3) * 5) % 4) * 0.09, 93, ['#f2e0d4', '#c8372d'])
  roofStrip(f, 0, 0.8, 2, 48, D, 30, (u) => 0.28 + ((Math.floor(u * 4) * 3) % 3) * 0.1, 94, ['#f2e0d4', '#4ac86a'])
  for (const [gx, gy] of [[1.9, 2.0], [3.0, 2.6], [2.2, 3.1]] as Array<[number, number]>) anchors.pantry.push(f.pt(gx, gy, 0))
  plates.pantry = f.pt(2.5, D, -6)
}

// --- the reindeer stable ------------------------------------------------------------------------

export function stable(c: C, x: number, y: number): { nose: Pt } {
  const rise: P[] = [[-62, 30], [-48, 6], [-22, -8], [30, -6], [66, 8], [74, 30], [50, 40], [-6, 44]]
  poly(c, rise.map((p): P => [x + p[0], y + p[1]]), '#6d7fa6')
  poly(c, [[x - 22, y - 8], [x + 30, y - 6], [x + 66, y + 8], [x + 38, y + 12], [x - 2, y + 6]].map((p): P => [p[0], p[1]]), '#eef5ff')
  for (let i = 0; i < 6; i++) drift(c, x - 52 + i * 22, y + 36 + (i % 2) * 3, 18, 5, 40 + i)
  const f = new Fr(c, x, y + 2)
  const W = 4
  const D = 3
  const mask = makeMask(W, D, 50, 1, [[0.9, 2.1], [2.7, 2.1]])
  const hx = (gy: number): number => (gy <= 1.5 ? 20 + gy * 12 : 38 - (gy - 1.5) * 12 - (((Math.floor(gy * 4) * 5) % 3) + 1) * 1.5)
  shell(f, { w: W, d: D, hx, hy: () => 20, wallL: '#8c5a3c', wallR: '#9a6642', floor: '#9a8060', seed: 50, mask })
  f.q([[0, 0, 20], [W, 0, 20], [W, 1.5, 38], [0, 1.5, 38]], '#4a3022')
  roofStrip(f, 2.4, W, 1.5, 38, D, 20, (u) => 0.45 + ((Math.floor(u * 4) * 3) % 4) * 0.1, 55)
  snowTopX(f, 0, 0, D, hx)
  f.box(0.3, 0.3, 0, 1.0, 0.8, 3, '#c9a050') // hay
  f.box(2.8, 0.3, 0, 0.9, 0.8, 5, '#c9a050')
  const b = f.p(0.9, 2.1, 0)
  // a sleeping reindeer
  poly(c, ell(b[0], b[1] - 3, 7, 3.4, 16), '#8a5a3a')
  poly(c, ell(b[0] - 2, b[1] - 3.8, 5, 2, 12), '#a8754a')
  poly(c, ell(b[0] - 8, b[1] - 3.6, 3, 2.4, 12), '#8a5a3a')
  rect(c, b[0] - 9.6, b[1] - 4.4, 1, 0.8, '#1d2230')
  line(c, [b[0] - 8, b[1] - 6.4], [b[0] - 10, b[1] - 9], '#e8e0c0')
  line(c, [b[0] - 7, b[1] - 6.4], [b[0] - 6, b[1] - 9], '#e8e0c0')
  rect(c, b[0] + 3, b[1] - 8, 1.6, 1, '#cfe0f4') // a Z
  rect(c, b[0] + 4.4, b[1] - 9, 1.6, 1, '#cfe0f4')
  // Rudolph, standing, with his glowing nose
  const r = f.p(2.7, 2.1, 0)
  rect(c, r[0] - 5, r[1] - 9, 10, 5, '#8a5a3a')
  rect(c, r[0] - 5, r[1] - 9, 10, 1.4, '#a8754a')
  rect(c, r[0] - 4, r[1] - 4, 1.6, 4, '#6a4028')
  rect(c, r[0] + 2, r[1] - 4, 1.6, 4, '#6a4028')
  rect(c, r[0] - 8, r[1] - 13, 3.4, 5, '#8a5a3a')
  rect(c, r[0] - 11, r[1] - 13, 4, 2.6, '#a8754a')
  line(c, [r[0] - 8, r[1] - 13], [r[0] - 10, r[1] - 18], '#e8e0c0')
  line(c, [r[0] - 7, r[1] - 13], [r[0] - 6, r[1] - 18], '#e8e0c0')
  rect(c, r[0] - 8.4, r[1] - 12, 0.8, 0.8, '#1d2230')
  glow(c, r[0] - 11.6, r[1] - 11.4, 10, '255,60,40', 0.7)
  poly(c, ell(r[0] - 11.6, r[1] - 11.4, 1.5, 1.5, 10), '#ff3a2a')
  glow(c, f.p(4, 3, 14)[0] + 3, f.p(4, 3, 14)[1], 9, '255,210,120', 0.5)
  rect(c, f.p(4, 3, 14)[0] + 2, f.p(4, 3, 14)[1] - 1, 2, 3, WARM)
  void snowTopY
  void WOOD_DARK
  void SNOW
  return { nose: { x: r[0] - 11.6, y: r[1] - 11.4 } }
}
