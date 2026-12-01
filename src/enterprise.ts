// The Enterprise as an isometric cutaway: a voxel model (1 voxel = 1 logical px) of the NCC-1701 (TOS) or the
// NCC-1701-D (TNG), seen in the same 2:1 projection as the office (x = u - v, y = (u + v) / 2 - z; the ship
// points along +u, towards the lower right). The near-front quarter of the saucer and the near half of the
// engineering hull are cut away in steps (wedding-cake terraces) so the decks show as stacked floors with rooms,
// furniture and the warp core in them. Rendered once at build time by marching one ray per device pixel.

import { RES } from './gfx'
import type { Pt } from './gfx'
import type { RoomId } from './rooms'

type C = CanvasRenderingContext2D

export interface ShipMarks {
  anchors: Record<RoomId, Pt[]>
  plates: Record<RoomId, Pt>
  /** The bridge viewscreen as a plane gy = const in the app's grid units (z in px). */
  screen: { gx0: number; gx1: number; gy: number; z0: number; z1: number }
}

// --- materials ------------------------------------------------------------------------------------------
const AIR = 255
const HULL = 1, HULLD = 2, WALL = 3, FLOOR = 4, SLAB = 5, WIN = 6, BLUE = 7, ORANGE = 8, RED = 9, CON = 10, SCR = 11
const CHAIR = 12, TABLE = 13, CORE = 14, GREEN = 15, WHITE = 16, WOOD = 17, PURPLE = 18, DARK = 19, LIGHT = 20
const DISH = 21, REDG = 22, CAPT = 23, PAD = 24, SPACE = 25, TONE0 = 30
const EMISSIVE = new Set([WIN, BLUE, ORANGE, SCR, CORE, LIGHT, DISH, REDG, SPACE])

function colors(tng: boolean): number[][] {
  const hex = (h: string): number[] => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]
  const hull = tng ? '#b4bccc' : '#d2d7df'
  const t: string[] = []
  t[HULL] = hull
  t[HULLD] = tng ? '#7c8498' : '#98a0b0'
  t[WALL] = tng ? '#4a4f78' : '#566582'
  t[FLOOR] = tng ? '#8a92b8' : '#9ba6c0'
  t[SLAB] = '#3a4156'
  t[WIN] = '#ffe39a'
  t[BLUE] = '#5ab8ff'
  t[ORANGE] = '#ff9a3a'
  t[RED] = '#d63a32'
  t[CON] = '#4a5470'
  t[SCR] = '#2a6ac0'
  t[CHAIR] = tng ? '#8a70b8' : '#3f66a8'
  t[TABLE] = tng ? '#b8a6d8' : '#d4d8e0'
  t[CORE] = '#6ad0ff'
  t[GREEN] = '#2f9a64'
  t[WHITE] = '#e6edf2'
  t[WOOD] = '#9a6038'
  t[PURPLE] = '#8a60c0'
  t[DARK] = '#222838'
  t[LIGHT] = '#fffbe8'
  t[DISH] = tng ? '#ffa640' : '#6ad8ff'
  t[REDG] = '#ff7a60'
  t[CAPT] = tng ? '#a890d0' : '#6a9a4a'
  t[PAD] = '#7ad8ff'
  t[SPACE] = '#070c20'
  const tones = [0.68, 0.8, 0.93, 1.04, 1.14]
  const out: number[][] = []
  for (let i = 0; i < 40; i++) out[i] = t[i] ? hex(t[i]) : [255, 0, 255]
  for (let i = 0; i < 5; i++) out[TONE0 + i] = hex(hull).map((v) => Math.min(255, v * tones[i]))
  return out
}

// --- voxel grid -----------------------------------------------------------------------------------------

class Vox {
  readonly a: Uint8Array
  constructor(
    readonly nu: number,
    readonly nv: number,
    readonly nz: number
  ) {
    this.a = new Uint8Array(nu * nv * nz)
  }
  idx(u: number, v: number, z: number): number {
    return u + this.nu * (v + this.nv * z)
  }
  inb(u: number, v: number, z: number): boolean {
    return u >= 0 && v >= 0 && z >= 0 && u < this.nu && v < this.nv && z < this.nz
  }
  get(u: number, v: number, z: number): number {
    return this.inb(u, v, z) ? this.a[this.idx(u, v, z)] : 0
  }
  set(u: number, v: number, z: number, m: number): void {
    if (this.inb(u, v, z)) this.a[this.idx(u, v, z)] = m
  }
  /** Fills [u0,u1) x [v0,v1) x [z0,z1); with `inside` only the hollow (AIR) cells are changed. */
  box(u0: number, u1: number, v0: number, v1: number, z0: number, z1: number, m: number, inside = false): void {
    for (let z = Math.max(0, Math.round(z0)); z < Math.min(this.nz, Math.round(z1)); z++) {
      for (let v = Math.max(0, Math.round(v0)); v < Math.min(this.nv, Math.round(v1)); v++) {
        for (let u = Math.max(0, Math.round(u0)); u < Math.min(this.nu, Math.round(u1)); u++) {
          const i = this.idx(u, v, z)
          if (!inside || this.a[i] === AIR) this.a[i] = m
        }
      }
    }
  }
  solid(u: number, v: number, z: number): boolean {
    const m = this.get(u, v, z)
    return m !== 0 && m !== AIR
  }
}

/** Carves a hollow where `ok` holds, lines it with wall, and lays a floor layer under z = floorZ. */
function carve(V: Vox, u0: number, u1: number, v0: number, v1: number, z0: number, z1: number, ok: (u: number, v: number, z: number) => boolean, floorZ: number): void {
  const MARK = 254
  for (let z = z0; z < z1; z++) for (let v = v0; v < v1; v++) for (let u = u0; u < u1; u++) if (V.solid(u, v, z) && ok(u, v, z)) V.set(u, v, z, MARK)
  const walls: number[] = []
  for (let z = z0 - 1; z <= z1; z++) {
    for (let v = v0 - 1; v <= v1; v++) {
      for (let u = u0 - 1; u <= u1; u++) {
        if (!V.solid(u, v, z) || V.get(u, v, z) === MARK) continue
        if (V.get(u + 1, v, z) === MARK || V.get(u - 1, v, z) === MARK || V.get(u, v + 1, z) === MARK || V.get(u, v - 1, z) === MARK || V.get(u, v, z + 1) === MARK || V.get(u, v, z - 1) === MARK) walls.push(V.idx(u, v, z))
      }
    }
  }
  for (const i of walls) V.a[i] = WALL
  for (let z = z0; z < z1; z++) for (let v = v0; v < v1; v++) for (let u = u0; u < u1; u++) if (V.get(u, v, z) === MARK) V.set(u, v, z, AIR)
  for (let v = v0; v < v1; v++) for (let u = u0; u < u1; u++) if (V.get(u, v, floorZ) === AIR && V.solid(u, v, floorZ - 1)) V.set(u, v, floorZ - 1, FLOOR)
}

// --- geometry -------------------------------------------------------------------------------------------

const fall = (e: number, p: number): number => (e <= p ? 1 : Math.sqrt(Math.max(0, 1 - Math.pow((e - p) / (1 - p), 2))))

interface Saucer {
  cu: number
  vc: number
  zc: number
  ru: number
  rv: number
  pt: number
  pb: number
  up: number
  dn: number
  rim: number
  dome: { u: number; v: number; r: number; h: number }
}
const sE = (S: Saucer, u: number, v: number): number => Math.hypot((u + 0.5 - S.cu) / S.ru, (v + 0.5 - S.vc) / S.rv)
const sTop = (S: Saucer, e: number): number => S.zc + S.rim + (S.up - S.rim) * fall(e, S.pt)
const sBot = (S: Saucer, e: number): number => S.zc - S.rim - (S.dn - S.rim) * fall(e, S.pb)

function buildSaucer(V: Vox, S: Saucer, tng: boolean): void {
  const ang = (u: number, v: number): number => Math.atan2((v - S.vc) / S.rv, (u - S.cu) / S.ru)
  for (let v = S.vc - S.rv; v <= S.vc + S.rv; v++) {
    for (let u = S.cu - S.ru; u <= S.cu + S.ru; u++) {
      const e = sE(S, u, v)
      if (e >= 1) continue
      const t = sTop(S, e)
      const b = sBot(S, e)
      const zt = Math.floor(t - 0.5)
      for (let z = Math.ceil(b - 0.5); z <= zt; z++) V.set(u, v, z, HULL)
      if (e > 0.955) {
        const idx = Math.floor(((ang(u, v) + Math.PI) * (tng ? 30 : 24)) / Math.PI)
        if (!(idx & 1)) for (let z = S.zc - 1; z <= S.zc; z++) V.set(u, v, z, WIN)
      }
      if (e > 0.9 && e < 0.935 && Math.floor(((ang(u, v) + Math.PI) * 14) / Math.PI) % 3 === 0) V.set(u, v, zt, LIGHT)
      const d = Math.hypot(u + 0.5 - S.dome.u, v + 0.5 - S.dome.v) / S.dome.r
      if (d < 1) {
        const h = S.dome.h * Math.sqrt(1 - d * d)
        for (let z = zt + 1; z <= zt + h; z++) V.set(u, v, z, d > 0.78 && z - zt >= 3 && z - zt <= 5 ? WIN : HULL)
      }
    }
  }
  // impulse engines: a low block at the back of the saucer with glowing slits
  const iu = Math.round(S.cu - S.ru * 0.62)
  const top = Math.floor(sTop(S, 0.62 * 1))
  V.box(iu - 4, iu + 4, S.vc - 15, S.vc + 15, top, top + 3, HULLD)
  V.box(iu + 2, iu + 4, S.vc - 13, S.vc + 13, top + 1, top + 3, ORANGE)
  // decks: lower (rec / Ten Forward / sickbay) and upper (bridge, briefing)
  const c = S.zc
  const R = (n: number): number => Math.ceil(n)
  const bu0 = S.cu - S.ru
  const bu1 = S.cu + S.ru + 1
  const bv0 = S.vc - S.rv
  const bv1 = S.vc + S.rv + 1
  carve(V, bu0, bu1, bv0, bv1, c - 12, c + 3, (u, v) => {
    const e = sE(S, u, v)
    return e < 0.97 && sBot(S, e) <= c - 14 && sTop(S, e) >= c + 5
  }, c - 12)
  carve(V, bu0, bu1, bv0, bv1, c + 5, c + 21, (u, v) => {
    const e = sE(S, u, v)
    return e < 0.97 && sTop(S, e) >= c + 23
  }, c + 5)
  void R
}

interface Hull {
  u0: number
  u1: number
  vc: number
  zb: number
  zt: (u: number) => number
  rv: (u: number) => number
  n: number
  uMax2: number
}

function hullCell(H: Hull, u: number, v: number, z: number, shrink: number): number {
  const zt = H.zt(u + 0.5)
  const zc = (H.zb + zt) / 2
  const rz = (zt - H.zb) / 2 - shrink
  const rv = H.rv(u + 0.5) - shrink
  if (rz <= 0 || rv <= 0) return 9
  return Math.pow(Math.abs(v + 0.5 - H.vc) / rv, H.n) + Math.pow(Math.abs(z + 0.5 - zc) / rz, H.n)
}

function buildHull(V: Vox, H: Hull, tng: boolean): void {
  const L = Math.hypot(0.4, 0.917) // light direction (toward +v and up)
  for (let u = H.u0; u < H.u1; u++) {
    const zt = H.zt(u + 0.5)
    const zc = (H.zb + zt) / 2
    const rz = (zt - H.zb) / 2
    const rv = H.rv(u + 0.5)
    for (let v = Math.floor(H.vc - rv); v <= H.vc + rv; v++) {
      for (let z = H.zb; z <= zt; z++) {
        const q = hullCell(H, u, v, z, 0)
        if (q > 1) continue
        let m = HULL
        if (q > 0.8) {
          const ny = (v + 0.5 - H.vc) / rv
          const nz = (z + 0.5 - zc) / rz
          const d = (ny * 0.4 + nz * 0.917) / (Math.hypot(ny, nz) * L || 1)
          m = TONE0 + Math.max(0, Math.min(4, Math.floor(((d + 1) / 2) * 5)))
        }
        if (q > 0.9 && (Math.abs(z - (H.zb + 14)) < 1 || Math.abs(z - (H.zb + 31)) < 1) && u % 5 < 3 && Math.abs(v + 0.5 - H.vc) > rv * 0.55) m = WIN
        V.set(u, v, z, m)
      }
    }
  }
  // the deflector dish on the front of the hull
  const zc = (H.zb + H.zt(H.u1)) / 2
  for (let v = H.vc - 14; v <= H.vc + 14; v++) {
    for (let z = H.zb; z < H.zb + 50; z++) {
      if (Math.hypot(v + 0.5 - H.vc, z + 0.5 - zc) > (tng ? 11 : 10)) continue
      for (let u = H.u1 + 2; u >= H.u1 - 8; u--) {
        if (V.solid(u, v, z)) {
          V.set(u, v, z, DISH)
          V.set(u - 1, v, z, DISH)
          break
        }
      }
    }
  }
  const lo = H.zb + 4
  carve(V, H.u0, H.u1, H.vc - 40, H.vc + 40, lo, lo + 15, (u, v, z) => hullCell(H, u, v, z, 2) <= 1, lo)
  carve(V, H.u0, Math.min(H.u1, H.uMax2), H.vc - 40, H.vc + 40, lo + 17, lo + 33, (u, v, z) => hullCell(H, u, v, z, 2) <= 1, lo + 17)
}

/** A slanted fin from (uA, vA, zA) to (uB, vB, zB): chord half-widths wA..wB along u, thickness `t` in z. */
function fin(V: Vox, uA: number, vA: number, zA: number, uB: number, vB: number, zB: number, wA: number, wB: number, t: number, m: number): void {
  const n = Math.ceil(Math.max(Math.abs(vB - vA), Math.abs(zB - zA)) * 2)
  for (let i = 0; i <= n; i++) {
    const s = i / n
    const u = uA + (uB - uA) * s
    const v = vA + (vB - vA) * s
    const z = zA + (zB - zA) * s
    const w = wA + (wB - wA) * s
    V.box(u - w, u + w, v - 1, v + 1, z - t, z + t, m)
  }
}

interface Nacelle {
  u0: number
  u1: number
  v0: number
  z: (u: number) => number
  r: number
}

function buildNacelle(V: Vox, N: Nacelle, tng: boolean): void {
  const lightDir = [0, 0.55, 0.835]
  for (let u = N.u0; u <= N.u1; u++) {
    const zc = N.z(u + 0.5)
    const taper = u < N.u0 + 5 ? 0.8 + 0.04 * (u - N.u0) : 1
    const r = N.r * taper
    for (let v = Math.floor(N.v0 - r); v <= N.v0 + r; v++) {
      for (let z = Math.floor(zc - r); z <= zc + r; z++) {
        const dv = v + 0.5 - N.v0
        const dz = z + 0.5 - zc
        const d = Math.hypot(dv, dz)
        if (d > r) continue
        const nv = dv / r
        const nz = dz / r
        const lit = nv * lightDir[1] + nz * lightDir[2]
        let m = TONE0 + Math.max(0, Math.min(4, Math.floor(((lit + 1) / 2) * 5)))
        const surf = d > r - 1.8
        if (surf && lit > (tng ? 0.74 : 0.8) && u > N.u0 + (tng ? 26 : 34) && u < N.u1 - (tng ? 24 : 22)) m = lit > 0.93 ? LIGHT : BLUE
        if (surf && !tng && u > N.u0 + 3 && u < N.u0 + 26 && lit > 0.1) m = (u & 1) === 0 ? ORANGE : DARK
        if (tng && surf && u > N.u0 + 3 && u < N.u0 + 12 && lit > 0.2) m = (u & 1) === 0 ? PURPLE : DARK
        V.set(u, v, z, m)
      }
    }
  }
  // the bussard collector: a red dome (TNG: with a blue ring behind it)
  const zf = N.z(N.u1)
  const rr = N.r + 0.5
  for (let v = Math.floor(N.v0 - rr); v <= N.v0 + rr; v++) {
    for (let z = Math.floor(zf - rr); z <= zf + rr; z++) {
      for (let u = N.u1 - 4; u <= N.u1 + rr; u++) {
        const dv = v + 0.5 - N.v0
        const dz = z + 0.5 - zf
        const du = Math.max(0, u + 0.5 - (N.u1 - 1))
        const d = Math.sqrt(dv * dv + dz * dz + du * du * (tng ? 1.4 : 1))
        if (d > rr) continue
        const lit = (dv * 0.3 + dz * 0.55 + du * 0.6) / Math.max(1, d)
        V.set(u, v, z, lit > 0.55 ? REDG : RED)
      }
    }
  }
  if (tng) {
    for (let u = N.u1 - 9; u < N.u1 - 4; u++) {
      for (let v = Math.floor(N.v0 - N.r); v <= N.v0 + N.r; v++) {
        for (let z = Math.floor(zf - N.r); z <= zf + N.r; z++) {
          const d = Math.hypot(v + 0.5 - N.v0, z + 0.5 - N.z(u + 0.5))
          if (d <= N.r + 0.5 && d > N.r - 2.2) V.set(u, v, z, BLUE)
        }
      }
    }
  }
}

// --- rooms ----------------------------------------------------------------------------------------------

interface Arm {
  ax: 'u' | 'v'
  a0: number
  a1: number
  d0: number
  d1: number
  z: number
}

class RoomKit {
  constructor(
    private readonly V: Vox,
    readonly arm: Arm,
    _tng = false
  ) {
    void _tng
  }
  /** A box in arm coordinates: a along the arm, d from the back wall, z above the floor. */
  put(a: number, da: number, d: number, dd: number, z: number, dz: number, m: number): void {
    const A = this.arm
    if (A.ax === 'u') this.V.box(A.a0 + a, A.a0 + a + da, A.d0 + d, A.d0 + d + dd, A.z + z, A.z + z + dz, m, true)
    else this.V.box(A.d0 + d, A.d0 + d + dd, A.a0 + a, A.a0 + a + da, A.z + z, A.z + z + dz, m, true)
  }
  uv(a: number, d: number): [number, number] {
    const A = this.arm
    return A.ax === 'u' ? [A.a0 + a + 0.5, A.d0 + d + 0.5] : [A.d0 + d + 0.5, A.a0 + a + 0.5]
  }
  get len(): number {
    return this.arm.a1 - this.arm.a0
  }
  console(a: number, d: number, w = 11): void {
    this.put(a, w, d, 4, 0, 6, CON)
    this.put(a + 1, w - 2, d, 1, 6, 4, SCR)
    this.put(a + 1, w - 2, d + 1, 3, 6, 1, DARK)
    for (let i = 0; i < w - 2; i += 3) this.put(a + 1 + i, 1, d + 3, 1, 5, 1, i % 6 === 0 ? ORANGE : GREEN)
  }
  chair(a: number, d: number, big = false): void {
    this.put(a, big ? 6 : 4, d, big ? 6 : 4, 0, 3, big ? CAPT : CHAIR)
    this.put(a, big ? 6 : 4, d + (big ? 5 : 3), 1, 3, big ? 6 : 4, big ? CAPT : CHAIR)
  }
  stars(a: number, da: number, z: number, dz: number): void {
    this.put(a - 1, da + 2, 0, 1, z - 1, dz + 2, HULLD)
    this.put(a, da, 0, 1, z, dz, SPACE)
    for (let i = 0; i < da * dz * 0.06; i++) this.put(a + ((i * 37) % da), 1, 0, 1, z + ((i * 17) % dz), 1, LIGHT)
  }
}

function bridge(K: RoomKit, tng: boolean): void {
  const L = K.len
  const sa = Math.round(L * 0.5)
  K.stars(sa, 26, 4, 10) // the main viewscreen
  for (let k = 0; k < 3; k++) K.console(3 + k * 13, 0)
  K.put(sa - 2, 30, 8, 1, 0, 2, HULLD) // rail
  K.chair(sa + 8, 7, true)
  K.chair(sa - 8, 11)
  K.chair(sa + 18, 11)
  K.console(sa - 10, 14, 9)
  K.console(sa + 14, 14, 9)
  K.put(2, 2, 1, 2, 12, 2, tng ? ORANGE : RED) // alert light
}

function briefing(K: RoomKit, tng: boolean): void {
  const L = K.len
  K.put(Math.round(L * 0.25), 22, 0, 1, 3, 9, SCR)
  K.put(Math.round(L * 0.25) + 3, 14, 0, 1, 7, 1, LIGHT)
  K.put(4, L - 10, 6, 6, 5, 2, tng ? PURPLE : TABLE)
  K.put(6, L - 14, 8, 2, 0, 5, DARK)
  for (let a = 5; a < L - 8; a += 9) {
    K.chair(a, 2)
    K.chair(a, 12)
  }
}

function rec(K: RoomKit, tng: boolean): void {
  const L = K.len
  K.stars(6, L - 28, 3, 8) // big windows
  const bx = L - 24
  K.put(bx, 22, 0, 5, 0, 6, tng ? WOOD : CON)
  K.put(bx, 22, 0, 6, 6, 1, TABLE)
  for (let i = 0; i < 5; i++) K.put(bx + 2 + i * 4, 1, 1, 1, 7, 4, [BLUE, ORANGE, RED, GREEN, PURPLE][i])
  for (let i = 0; i < 4; i++) {
    K.put(bx + 2 + i * 5, 3, 8, 3, 0, 1, DARK)
    K.put(bx + 3 + i * 5, 1, 9, 1, 1, 3, DARK)
    K.put(bx + 2 + i * 5, 3, 8, 3, 4, 1, CHAIR)
  }
  for (const a of [4, 20]) {
    K.put(a, 8, 9, 8, 4, 1, TABLE)
    K.put(a + 3, 2, 12, 2, 0, 4, DARK)
    K.put(a + 3, 2, 12, 2, 5, 2, ORANGE)
    K.chair(a - 5, 12)
  }
}

function sickbay(K: RoomKit): void {
  const L = K.len
  K.put(2, 20, 0, 1, 3, 8, WHITE)
  for (const a of [4, 26]) {
    K.put(a, 16, 4, 6, 3, 2, WHITE)
    K.put(a + 1, 1, 5, 1, 0, 3, DARK)
    K.put(a + 14, 1, 5, 1, 0, 3, DARK)
    K.put(a, 4, 4, 6, 5, 1, HULLD)
    K.put(a + 8, 7, 0, 1, 6, 5, GREEN)
    K.put(a + 9, 5, 0, 1, 7, 1, LIGHT)
  }
  // the transporter platform with three glowing discs and a control console
  const px = L - 40
  K.put(px, 24, 3, 10, 0, 2, DARK)
  for (const a of [px + 2, px + 9, px + 16]) {
    K.put(a, 5, 6, 5, 2, 1, PAD)
    K.put(a + 1, 3, 7, 3, 3, 8, LIGHT)
  }
  K.console(px + 26, 0, 10)
}

function engineering(K: RoomKit): void {
  const L = K.len
  for (let a = 4; a < 100; a += 13) K.console(a, 0)
  void L
  K.put(2, L - 4, 2, 1, 12, 2, HULLD)
}

// --- the ship -------------------------------------------------------------------------------------------

interface Spot {
  room: RoomId
  u: number
  v: number
  z: number
}

export function drawShip(c: C, o: { minX: number; minY: number; width: number; height: number }, era: 'tos' | 'tng'): ShipMarks {
  const tng = era === 'tng'
  const nu = 500
  const nv = tng ? 252 : 240
  const nz = tng ? 158 : 138
  const vc = nv / 2
  const V = new Vox(nu, nv, nz)
  const spots: Spot[] = []
  const stand = (room: RoomId, K: RoomKit, a: number, d: number): void => {
    const [u, v] = K.uv(a, d)
    spots.push({ room, u, v, z: K.arm.z })
  }

  // ---- saucer ----
  const S: Saucer = tng
    ? { cu: 372, vc, zc: 88, ru: 104, rv: 124, pt: 0.62, pb: 0.8, up: 26, dn: 19, rim: 3.5, dome: { u: 364, v: vc - 30, r: 22, h: 14 } }
    : { cu: 366, vc, zc: 85, ru: 108, rv: 108, pt: 0.72, pb: 0.84, up: 23, dn: 16, rim: 3.5, dome: { u: 352, v: vc - 14, r: 20, h: 17 } }
  buildSaucer(V, S, tng)

  // ---- engineering hull ----
  const HZ = 4
  const H: Hull = tng
    ? {
        u0: 50,
        u1: 300,
        vc,
        zb: HZ,
        zt: (u) => (u < 160 ? 52 : 52 - (u - 160) * 0.165),
        rv: (u) => {
          const t = (u - 50) / 250
          return 36 * (t < 0.4 ? 0.5 + 0.5 * Math.sin((t / 0.4) * (Math.PI / 2)) : t > 0.7 ? 1 - (t - 0.7) * 0.8 : 1)
        },
        n: 3.8,
        uMax2: 200
      }
    : {
        u0: 40,
        u1: 290,
        vc,
        zb: HZ,
        zt: (u) => {
          const t = (u - 40) / 250
          const s = Math.min(0.55 + 0.45 * Math.sin(Math.min(1, t / 0.5) * (Math.PI / 2)), t > 0.94 ? 0.55 + 0.45 * Math.sqrt(Math.max(0, 1 - ((t - 0.94) / 0.06) ** 2)) : 1)
          return HZ + 41 * s
        },
        rv: (u) => {
          const t = (u - 40) / 250
          return 30 * Math.min(0.55 + 0.45 * Math.sin(Math.min(1, t / 0.5) * (Math.PI / 2)), t > 0.94 ? 0.55 + 0.45 * Math.sqrt(Math.max(0, 1 - ((t - 0.94) / 0.06) ** 2)) : 1)
        },
        n: 3.2,
        uMax2: 9999
      }
  buildHull(V, H, tng)

  // ---- neck ----
  const sbz = Math.floor(S.zc - S.dn)
  const hz = Math.floor(H.zt(tng ? 238 : 268))
  const neckBox = (inset: number): void => {
    for (let z = hz - 2; z < sbz + 2; z++) {
      const sh = tng ? Math.round((z - hz) * 1.7) : 0
      const ua = (tng ? 215 : 250) + sh + inset
      const ub = (tng ? 262 : 284) + sh - inset
      V.box(ua, ub, vc - (tng ? 14 : 12) + inset, vc + (tng ? 14 : 12) - inset, z, z + 1, inset ? AIR : HULL)
    }
  }
  neckBox(0)
  neckBox(2)

  // ---- internal walls and furniture (before the cut) ----
  const c0 = S.zc
  const cu = S.cu
  const kk = 44
  const wd = 26
  const r0 = kk - 2 * wd
  const r1 = kk - wd
  const r2 = kk
  const wallH = 16
  const A2: Arm = { ax: 'u', a0: cu + r0 + 3, a1: cu + (tng ? 78 : 74), d0: vc + r0 + 3, d1: vc + r1, z: c0 + 5 }
  const B2: Arm = { ax: 'v', a0: vc + r1, a1: vc + (tng ? 100 : 80), d0: cu + r0 + 3, d1: cu + r1, z: c0 + 5 }
  const A1: Arm = { ax: 'u', a0: cu + r1 + 2, a1: cu + (tng ? 76 : 72), d0: vc + r1 + 2, d1: vc + r2, z: c0 - 12 }
  const B1: Arm = { ax: 'v', a0: vc + r2, a1: vc + (tng ? 100 : 82), d0: cu + r1 + 2, d1: cu + r2, z: c0 - 12 }
  // back walls: along each arm, and from the corner so the two arms of a deck meet in an L
  V.box(A2.a0 - 2, A2.a1, A2.d0 - 2, A2.d0, A2.z, A2.z + wallH, WALL, true)
  V.box(B2.d0 - 2, B2.d0, A2.d0 - 2, B2.a1, B2.z, B2.z + wallH, WALL, true)
  V.box(A1.a0 - 2, A1.a1, A1.d0 - 2, A1.d0, A1.z, A1.z + wallH, WALL, true)
  V.box(B1.d0 - 2, B1.d0, A1.d0 - 2, B1.a1, B1.z, B1.z + wallH, WALL, true)
  const kA2 = new RoomKit(V, A2, tng)
  const kB2 = new RoomKit(V, B2, tng)
  const kA1 = new RoomKit(V, A1, tng)
  const kB1 = new RoomKit(V, B1, tng)
  bridge(kA2, tng)
  briefing(kB2, tng)
  rec(kA1, tng)
  sickbay(kB1)
  const lenA2 = kA2.len
  for (const a of [lenA2 * 0.1, lenA2 * 0.3, lenA2 * 0.5, lenA2 * 0.7, lenA2 * 0.88]) stand('dev', kA2, a, 16)
  for (const a of [12, 24, 36, 48]) stand('meeting', kB2, a, 16)
  for (const a of [6, 17, 28, 39]) stand('lounge', kA1, a, 14)
  for (const a of [6, 16, 26]) stand('pantry', kB1, a, 14)

  // hull terraces
  const uhc = tng ? 118 : 110
  const hEnd = H.u1 - 6
  const D1: Arm = { ax: 'u', a0: uhc, a1: hEnd, d0: vc + 4, d1: vc + 18, z: HZ + 4 }
  const D2: Arm = { ax: 'u', a0: uhc, a1: Math.min(hEnd, H.uMax2), d0: vc - 14, d1: vc + 2, z: HZ + 21 }
  V.box(uhc - 2, uhc, vc - 40, vc + 40, HZ + 4, HZ + 19, WALL, true)
  V.box(uhc - 2, uhc, vc - 40, vc + 40, HZ + 21, HZ + 37, WALL, true)
  V.box(D1.a0, D1.a1, vc + 2, vc + 4, HZ + 4, HZ + 19, WALL, true)
  V.box(D2.a0, D2.a1, vc - 16, vc - 14, HZ + 21, HZ + 37, WALL, true)
  const kD1 = new RoomKit(V, D1, tng)
  const kD2 = new RoomKit(V, D2, tng)
  engineering(kD1)
  // the second hull deck: a hangar with a shuttle
  {
    const L2 = kD2.len
    kD2.put(L2 * 0.2, 36, 4, 12, 0, 6, HULLD)
    kD2.put(L2 * 0.2 + 4, 26, 5, 10, 6, 5, tng ? HULL : TABLE)
    kD2.put(L2 * 0.2 + 30, 6, 6, 8, 5, 3, WIN)
    for (let a = 4; a < L2 - 6; a += 16) kD2.put(a, 2, 0, 1, 2, 10, a % 32 ? ORANGE : DARK)
  }
  const eL = kD1.len
  void eL
  for (const a of [8, 24, 66, 80, 94]) stand('server', kD1, a, 8)

  // ---- the cut ----
  const sCut = (u: number, v: number, z: number): boolean => {
    const off = z < c0 + 3 ? 0 : z < c0 + 21 ? wd : 2 * wd
    return u > cu + kk - off && v > vc + kk - off
  }
  for (let z = Math.floor(S.zc - S.dn); z < S.zc + S.up + S.dome.h + 3; z++) {
    for (let v = vc; v <= S.vc + S.rv; v++) for (let u = cu; u <= cu + S.ru; u++) if (V.a[V.idx(u, v, z)] !== 0 && sCut(u, v, z)) V.a[V.idx(u, v, z)] = 0
  }
  const hCut = (v: number, z: number): boolean => v >= vc + (z < HZ + 21 ? 18 : z < HZ + 37 ? 2 : -16)
  const inNeck = (u: number): boolean => (tng ? u >= 213 && u <= 264 : u >= 249 && u <= 285)
  for (let z = 0; z < 64; z++) {
    for (let v = vc - 40; v <= vc + 40; v++) {
      for (let u = uhc; u <= H.u1 + 4; u++) {
        const i = V.idx(u, v, z)
        if (V.a[i] !== 0 && hCut(v, z) && !(z >= HZ + 37 && inNeck(u))) V.a[i] = 0
      }
    }
  }
  for (let z = HZ + 37; z < sbz; z++) for (let v = vc + 1; v < vc + 46; v++) for (let u = uhc; u < nu; u++) V.a[V.idx(u, v, z)] = 0

  // ---- after the cut: nacelles, pylons and the warp core ----
  // the warp core: a glowing pillar standing in the engineering terrace
  {
    const cx = uhc + 41
    const cv = vc + 11
    for (let z = HZ + 4; z < HZ + 38; z++) {
      for (let v = cv - 4; v <= cv + 4; v++) {
        for (let u = cx - 4; u <= cx + 4; u++) {
          const d = Math.hypot(u - cx, v - cv)
          if (d > 4.2) continue
          V.set(u, v, z, d > 3.3 ? CON : (z >> 1) % 3 === 0 ? LIGHT : CORE)
        }
      }
    }
    V.box(cx - 5, cx + 6, cv - 5, cv + 6, HZ + 4, HZ + 6, ORANGE)
    V.box(cx - 5, cx + 6, cv - 5, cv + 6, HZ + 36, HZ + 38, ORANGE)
  }
  const nv0 = tng ? 88 : 82
  const nzF = (n: number) => (tng ? (u: number) => n + (u < 0 ? 0 : (270 - u) * 0.13) : () => n)
  for (const side of [-1, 1]) {
    const v0 = vc + side * nv0
    const nac: Nacelle = tng ? { u0: 14, u1: 196, v0, z: nzF(128), r: 12 } : { u0: 4, u1: 176, v0, z: nzF(118), r: 12 }
    if (tng) {
      fin(V, 94, vc + side * 8, H.zt(94) - 2, 112, v0, nac.z(112) - 8, 11, 8, 2.6, HULLD)
    } else {
      fin(V, 86, vc + side * 6, Math.floor(H.zt(86)) - 2, 80, v0, nac.z(80) - 8, 9, 6, 3, HULLD)
    }
    buildNacelle(V, nac, tng)
  }

  // ---- fit the picture to the canvas ----
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9
  const bt = new Int16Array(Math.ceil(nu / 8) * Math.ceil(nv / 8))
  const nbu = Math.ceil(nu / 8)
  const nbv = Math.ceil(nv / 8)
  for (let z = 0; z < nz; z++) {
    for (let v = 0; v < nv; v++) {
      const row = (z * nv + v) * nu
      for (let u = 0; u < nu; u++) {
        const m = V.a[row + u]
        if (m === 0 || m === AIR) continue
        const xa = u - (v + 1)
        const xb = u + 1 - v
        const ya = (u + v) / 2 - (z + 1)
        const yb = (u + v + 2) / 2 - z
        if (xa < x0) x0 = xa
        if (xb > x1) x1 = xb
        if (ya < y0) y0 = ya
        if (yb > y1) y1 = yb
        const b = (u >> 3) + nbu * (v >> 3)
        if (bt[b] < z + 1) bt[b] = z + 1
      }
    }
  }
  const ox = (o.width - (x1 - x0)) / 2 - x0
  const oy = (o.height - (y1 - y0)) / 2 - y0
  const bt2 = new Int16Array(bt.length)
  for (let bv = 0; bv < nbv; bv++) {
    for (let bu = 0; bu < nbu; bu++) {
      let m = bt[bu + nbu * bv]
      if (bu > 0) m = Math.max(m, bt[bu - 1 + nbu * bv])
      if (bv > 0) m = Math.max(m, bt[bu + nbu * (bv - 1)])
      if (bu > 0 && bv > 0) m = Math.max(m, bt[bu - 1 + nbu * (bv - 1)])
      bt2[bu + nbu * bv] = m
    }
  }

  render(V, c, o, ox, oy, bt2, nbu, S, tng)

  // ---- marks ----
  const toPx = (u: number, v: number, z: number): Pt => ({ x: ox + (u - v), y: oy + (u + v) / 2 - z })
  const anchors: Record<RoomId, Pt[]> = { dev: [], meeting: [], server: [], lounge: [], pantry: [] }
  for (const s of spots) anchors[s.room].push(toPx(s.u, s.v, s.z))
  const mid = (room: RoomId, dx: number, dy: number, from: 'top' | 'mid' | 'bottom'): Pt => {
    const l = anchors[room]
    const x = l.reduce((t, p) => t + p.x, 0) / l.length
    const ys = l.map((p) => p.y)
    const y = from === 'top' ? Math.min(...ys) : from === 'bottom' ? Math.max(...ys) : ys.reduce((t, n) => t + n, 0) / ys.length
    return { x: x + dx, y: y + dy }
  }
  const plates = {
    dev: mid('dev', 0, -38, 'top'),
    meeting: mid('meeting', -60, -4, 'mid'),
    lounge: mid('lounge', 44, 18, 'bottom'),
    pantry: mid('pantry', -44, 18, 'bottom'),
    server: mid('server', 0, 30, 'bottom')
  } as Record<RoomId, Pt>
  for (const id of Object.keys(plates) as RoomId[]) plates[id].y = Math.min(o.height - 9, Math.max(9, plates[id].y))

  // The viewscreen: the plane v = A2.d0 (a plane gy = const). bitmap x = u - v + ox, y = (u + v) / 2 - z + oy;
  // the grid gives x = (gx - gy) * 16 - minX, y = (gx + gy) * 8 - z - minY, so gx = u / 16 + gx0, gy = v / 16 + gy0.
  const gSum = (oy + o.minY) / 8
  const gDif = (ox + o.minX) / 16
  const gxOff = (gSum + gDif) / 2
  const gyOff = (gSum - gDif) / 2
  const sa = Math.round(kA2.len * 0.5)
  const su0 = A2.a0 + sa
  const screen = { gx0: su0 / 16 + gxOff, gx1: (su0 + 26) / 16 + gxOff, gy: A2.d0 / 16 + gyOff, z0: A2.z + 4, z1: A2.z + 14 }
  return { anchors, plates, screen }
}

// --- the renderer ---------------------------------------------------------------------------------------

function render(V: Vox, c: C, o: { minX: number; minY: number; width: number; height: number }, ox: number, oy: number, bt2: Int16Array, nbu: number, S: Saucer, tng: boolean): void {
  const cols = colors(tng)
  const W = o.width * RES
  const Hh = o.height * RES
  const px = new Uint32Array(W * Hh)
  const cls = new Uint8Array(W * Hh)
  const dep = new Float32Array(W * Hh)
  const { nu, nv, nz, a } = V
  const FACE = [1.2, 0.95, 0.74]
  const detail = (m: number, face: number, iu: number, iv: number, iz: number): number => {
    if (m === HULL || (m >= TONE0 && m < TONE0 + 5)) {
      if (face === 0 && m === HULL) {
        const dx = (iu + 0.5 - S.cu) / S.ru
        const dy = (iv + 0.5 - S.vc) / S.rv
        const e = Math.hypot(dx, dy)
        if (e < 1.01 && iz > S.zc - 6) {
          for (const k of tng ? [0.4, 0.6, 0.8, 0.92] : [0.45, 0.66, 0.84]) if (Math.abs(e - k) < 0.0075) return 0.78
          const an = ((Math.atan2(dy, dx) + Math.PI) * (tng ? 22 : 16)) / Math.PI
          if (e > 0.3 && an - Math.floor(an) < 0.05) return 0.84
        }
      }
      if (iz < S.zc + 22 && (iu + 3 * iv + iz) % 17 === 0) return 0.9
      return 1
    }
    if (m === FLOOR && face === 0) return ((iu >> 2) + (iv >> 2)) & 1 ? 0.88 : 1
    if (m === WALL && face !== 0) return (iu + iv) % 10 === 0 ? 0.9 : 1
    return 1
  }
  const empty = (u: number, v: number, z: number): boolean => {
    if (u < 0 || v < 0 || z < 0 || u >= nu || v >= nv || z >= nz) return true
    const m = a[u + nu * (v + nv * z)]
    return m === 0 || m === AIR
  }
  for (let py = 0; py < Hh; py++) {
    for (let pxl = 0; pxl < W; pxl++) {
      const X = (pxl + 0.5) / RES - ox
      const Y = (py + 0.5) / RES - oy
      const u0 = (X + 2 * (Y + nz)) / 2
      const v0 = u0 - X
      let t = Math.max(0.01, u0 - (nu - 0.001), v0 - (nv - 0.001))
      const tmax = Math.min(u0, v0, nz)
      const o2 = pxl + W * py
      while (t < tmax) {
        const pu = u0 - t
        const pv = v0 - t
        const pz = nz - t
        const iu = pu | 0
        const iv = pv | 0
        const iz = pz | 0
        const top = bt2[(iu >> 3) + nbu * (iv >> 3)]
        if (pz > top + 1) {
          t += Math.max(1, Math.min(8, (pz - top - 1) | 0))
          continue
        }
        const m = a[iu + nu * (iv + nv * iz)]
        if (m !== 0 && m !== AIR) {
          const fu = pu - iu
          const fv = pv - iv
          const fz = pz - iz
          let face = 0
          let best = -1
          if (empty(iu, iv, iz + 1) && fz > best) {
            best = fz
            face = 0
          }
          if (empty(iu, iv + 1, iz) && fv > best) {
            best = fv
            face = 1
          }
          if (empty(iu + 1, iv, iz) && fu > best) {
            best = fu
            face = 2
          }
          const col = cols[m] ?? cols[1]
          const f = (EMISSIVE.has(m) ? (face === 0 ? 1.05 : 1) : FACE[face]) * detail(m, face, iu, iv, iz)
          const r = Math.min(255, col[0] * f) | 0
          const g = Math.min(255, col[1] * f) | 0
          const b = Math.min(255, col[2] * f) | 0
          px[o2] = (255 << 24) | (b << 16) | (g << 8) | r
          cls[o2] = m >= TONE0 ? HULL : m
          dep[o2] = t
          break
        }
        t += 0.5
      }
    }
  }
  // outlines: dark where the ship meets space, soft where one thing passes in front of another
  const out = new Uint32Array(px)
  const dark = (255 << 24) | (0x28 << 16) | (0x1c << 8) | 0x14
  for (let py = 0; py < Hh; py++) {
    for (let pxl = 0; pxl < W; pxl++) {
      const i = pxl + W * py
      if (!(px[i] >>> 24)) continue
      const nb = [pxl > 0 ? i - 1 : -1, pxl < W - 1 ? i + 1 : -1, py > 0 ? i - W : -1, py < Hh - 1 ? i + W : -1]
      let edge = false
      let soft = false
      for (const j of nb) {
        if (j < 0 || !(px[j] >>> 24)) edge = true
        else if (cls[j] !== cls[i] && dep[i] > dep[j] + 4) soft = true
      }
      if (edge) out[i] = dark
      else if (soft) {
        const r = (px[i] & 255) * 0.55
        const g = ((px[i] >> 8) & 255) * 0.55
        const b = ((px[i] >> 16) & 255) * 0.55
        out[i] = (255 << 24) | (b << 16) | (g << 8) | r
      }
    }
  }
  const tmp = document.createElement('canvas')
  tmp.width = W
  tmp.height = Hh
  const tc = tmp.getContext('2d')
  if (!tc) return
  const img = tc.createImageData(W, Hh)
  new Uint32Array(img.data.buffer).set(out)
  tc.putImageData(img, 0, 0)
  c.save()
  c.imageSmoothingEnabled = false
  c.drawImage(tmp, o.minX, o.minY, o.width, o.height)
  c.restore()
}
