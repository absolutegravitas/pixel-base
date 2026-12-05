// Starship decks: "Star Trek: TOS" (1960s bridge: grey decking, rows of lit buttons, a big viewscreen) and
// "Star Trek: TNG" (1980s: carpet, black glass consoles, orange / lavender / peach panels, a warp core).
// They reuse the office's five rooms: bridge, briefing room, engineering, rec room / Ten Forward and
// sickbay / transporter room. Everything is procedural pixel art drawn at twice the old density (half
// unit coordinates give the finer detail), with no copied logos or images: the arrowhead badge is a plain
// two-triangle shape and the LCARS-style panels are simple coloured bars.

import { drawBox, fillFloorRect, fillPoly, fillWallX, fillWallY, palette, project, rng, shade } from './gfx'
import type { Pt } from './gfx'
import { GRID_H, GRID_W } from './rooms'
import type { RoomId } from './rooms'
import type { Animate, Motif, PropKind } from './motifs'
import { blinkOff, clipPoly, hash, rgba, seedAt } from './animate'

type Ctx = CanvasRenderingContext2D
type Plane = 'y' | 'x'

// --- helpers ---------------------------------------------------------------------------------

/** Rectangle on a wall: plane 'y' = the right wall (gy = 0), 'x' = the left wall (gx = 0). */
export function wr(ctx: Ctx, plane: Plane, a: number, b: number, z0: number, z1: number, color: string, at = 0): void {
  if (plane === 'y') fillWallY(ctx, at, a, b, z0, z1, color)
  else fillWallX(ctx, at, a, b, z0, z1, color)
}

/** Convex polygon on a wall, points as [along-wall, height]. */
export function wp(ctx: Ctx, plane: Plane, pts: Array<[number, number]>, color: string): void {
  fillPoly(ctx, pts.map(([u, z]): Pt => (plane === 'y' ? project(u, 0, z) : project(0, u, z))), color)
}

/** A bar with rounded ends (two overlapping rectangles: the corners are cut by half a pixel). */
export function pill(ctx: Ctx, plane: Plane, a: number, b: number, z0: number, z1: number, color: string, at = 0): void {
  wr(ctx, plane, a + 0.05, b - 0.05, z0, z1, color, at)
  wr(ctx, plane, a, b, z0 + 0.5, z1 - 0.5, color, at)
}

export function mix(a: string, b: string, t: number): string {
  const x = parseInt(a.slice(1), 16)
  const y = parseInt(b.slice(1), 16)
  const c = (s: number) => Math.round(((x >> s) & 255) * (1 - t) + ((y >> s) & 255) * t)
  return `#${((1 << 24) | (c(16) << 16) | (c(8) << 8) | c(0)).toString(16).slice(1)}`
}

/** Wall units are about 18 px long on screen, so this keeps a "circle" round-ish when drawn on a wall. */
const WALL_UNIT = 18

const STAR_COLORS = ['#ffffff', '#cfe4ff', '#fff2c0', '#a9c8ff']

/** A deep-space window: dark glass with stars (and optionally warp streaks). */
export function space(ctx: Ctx, plane: Plane, a: number, b: number, z0: number, z1: number, seed: number, warp: boolean): void {
  wr(ctx, plane, a, b, z0, z1, '#04060f')
  wr(ctx, plane, a, b, z1 - (z1 - z0) * 0.3, z1, '#070b1c')
  const r = rng(seed)
  const n = Math.round((b - a) * (z1 - z0) * 1.5)
  for (let i = 0; i < n; i++) {
    const u = a + 0.04 + r() * (b - a - 0.1)
    const z = z0 + 0.5 + r() * (z1 - z0 - 1.5)
    const col = STAR_COLORS[Math.floor(r() * STAR_COLORS.length)]
    if (warp) {
      const len = 0.18 + r() * 0.55
      wr(ctx, plane, u, Math.min(u + len, b - 0.04), z, z + 0.5, mix('#04060f', col, 0.4 + r() * 0.5))
    } else if (r() > 0.88) {
      wr(ctx, plane, u, u + 0.06, z, z + 1, col)
      wr(ctx, plane, u - 0.03, u + 0.09, z + 0.25, z + 0.75, mix('#04060f', col, 0.5))
    } else {
      wr(ctx, plane, u, u + 0.035, z, z + 0.5, col)
    }
  }
}

/** A lit planet on a wall: banded disc, bright limb on the left, shadow on the right. */
export function planet(ctx: Ctx, plane: Plane, u0: number, z0: number, r: number, base: string, band: string): void {
  for (let dz = -r; dz < r; dz += 0.5) {
    const half = Math.sqrt(Math.max(0, r * r - (dz + 0.25) * (dz + 0.25))) / WALL_UNIT
    const a = u0 - half
    const b = u0 + half
    const z = z0 + dz
    const stripe = Math.floor((dz + r) / 2.5) % 2 === 0 ? base : band
    wr(ctx, plane, a, b, z, z + 0.5, stripe)
    wr(ctx, plane, a, a + (b - a) * 0.3, z, z + 0.5, shade(stripe, 1.25))
    wr(ctx, plane, b - (b - a) * 0.35, b, z, z + 0.5, shade(stripe, 0.55))
  }
}

/** Arrowhead badge: two triangles (the notch is a gap), so it is a plain shape, not a copy of any logo. */
function arrowhead(ctx: Ctx, plane: Plane, cu: number, z0: number, w: number, h: number, color: string): void {
  const l = cu - w / 2
  const rr = cu + w / 2
  wp(ctx, plane, [[cu, z0 + h], [l, z0], [cu, z0 + h * 0.28]], color)
  wp(ctx, plane, [[cu, z0 + h], [cu, z0 + h * 0.28], [rr, z0]], shade(color, 0.82))
}

/** The same arrowhead lying on the floor (tip towards the viewscreen wall). */
function floorArrowhead(ctx: Ctx, cx: number, cy: number, s: number, color: string): void {
  const z = 0.1
  const tip = project(cx, cy - 0.9 * s, z)
  const bl = project(cx - 0.62 * s, cy + 0.75 * s, z)
  const br = project(cx + 0.62 * s, cy + 0.75 * s, z)
  const notch = project(cx, cy + 0.3 * s, z)
  fillPoly(ctx, [tip, bl, notch], color)
  fillPoly(ctx, [tip, notch, br], shade(color, 0.85))
}

export function disc(ctx: Ctx, cx: number, cy: number, r: number, color: string, z = 0.05): void {
  const pts: Pt[] = []
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + Math.PI / 12
    pts.push(project(cx + Math.cos(a) * r, cy + Math.sin(a) * r, z))
  }
  fillPoly(ctx, pts, color)
}

const LCARS = ['#ff9c33', '#cc99cc', '#ffcc99', '#9999ff', '#99ccff', '#ff7a5c']
const TOS_LIGHTS = ['#e5483b', '#f2b632', '#4aa3df', '#f2f4f8', '#5bd68a']

// --- walls -----------------------------------------------------------------------------------

function tosWalls(ctx: Ctx): void {
  for (const [plane, len] of [['y', GRID_W], ['x', GRID_H]] as Array<[Plane, number]>) {
    wr(ctx, plane, 0, len, 5, 6, '#7a808b')
    wr(ctx, plane, 0, len, 6, 15, '#9096a1') // a darker band of equipment panels
    wr(ctx, plane, 0, len, 15, 15.7, '#6a707b')
    wr(ctx, plane, 0, len, 34, 35, '#6a707b')
    wr(ctx, plane, 0, len, 33, 34, '#d6d9df')
    for (let a = 0; a < len; a += 2) wr(ctx, plane, a, a + 0.04, 6, 33, '#a2a7b1') // panel seams
    const r = rng(plane === 'y' ? 41 : 43)
    for (let a = 0.15; a < len - 0.2; a += 0.34) {
      if (r() < 0.25) continue
      const col = TOS_LIGHTS[Math.floor(r() * TOS_LIGHTS.length)]
      wr(ctx, plane, a, a + 0.15, 9, 11, '#2a2d34')
      wr(ctx, plane, a + 0.02, a + 0.13, 9.5, 10.5, col)
      if (r() > 0.6) wr(ctx, plane, a, a + 0.15, 12, 13, mix('#9096a1', col, 0.55))
    }
  }
}

function tngWalls(ctx: Ctx): void {
  for (const [plane, len] of [['y', GRID_W], ['x', GRID_H]] as Array<[Plane, number]>) {
    wr(ctx, plane, 0, len, 5, 14, '#34455a') // dark blue-grey lower panel
    wr(ctx, plane, 0, len, 14, 14.8, '#c9bfae')
    wr(ctx, plane, 0, len, 5, 5.8, '#1e2836')
    wr(ctx, plane, 0, len, 33, 35, '#c9bfae')
    wr(ctx, plane, 0, len, 32, 33, '#7d756c')
    const r = rng(plane === 'y' ? 71 : 73)
    // Rounded panels in the soft orange / lavender / peach range, with a black screen strip.
    let i = 0
    for (let a = 0.2; a < len - 0.8; a += 1.35) {
      const col = LCARS[(i++ + (plane === 'y' ? 0 : 2)) % 4]
      pill(ctx, plane, a, a + 1.1, 17, 20, col)
      pill(ctx, plane, a, a + 0.5, 21, 29, mix(col, '#1c1e28', 0.15))
      wr(ctx, plane, a + 0.6, a + 1.1, 21, 29, '#12141c')
      for (let k = 0; k < 3; k++) wr(ctx, plane, a + 0.65, a + 0.65 + 0.12 + r() * 0.28, 22.5 + k * 2.2, 23.5 + k * 2.2, LCARS[Math.floor(r() * LCARS.length)])
    }
    for (let a = 0.3; a < len - 0.4; a += 0.5) if (r() > 0.4) wr(ctx, plane, a, a + 0.2, 8.5, 10.5, mix('#34455a', LCARS[Math.floor(r() * LCARS.length)], 0.6))
  }
}

// --- windows, posters, big screens ---------------------------------------------------------------

function tosViewscreen(ctx: Ctx, a: number, b: number): void {
  wr(ctx, 'y', a, b, 12, 37, '#20232a')
  wr(ctx, 'y', a + 0.08, b - 0.08, 13, 36, '#8e94a0')
  space(ctx, 'y', a + 0.18, b - 0.18, 14.5, 34.5, 1966, false)
  const m = (a + b) / 2
  planet(ctx, 'y', m + 0.5, 24, 8.5, '#4f8a6a', '#3e6f9c')
  // A small ship crossing in front: a saucer and two nacelles.
  wp(ctx, 'y', [[m - 1.4, 27.5], [m - 1.05, 28.5], [m - 0.7, 27.5]], '#d9dde5')
  wr(ctx, 'y', m - 1.45, m - 0.65, 27, 27.5, '#aeb4c0')
  wr(ctx, 'y', m - 0.9, m - 0.55, 25.8, 26.4, '#aeb4c0')
  wr(ctx, 'y', m - 0.72, m - 0.5, 26.2, 26.7, '#ff7a5a')
  wr(ctx, 'y', a + 0.18, b - 0.18, 35, 36, '#c23a2f') // alert strip
  for (let u = a + 0.3; u < b - 0.4; u += 0.35) wr(ctx, 'y', u, u + 0.15, 35.2, 35.8, '#ffd24a')
}

function tngViewscreen(ctx: Ctx, a: number, b: number): void {
  wr(ctx, 'y', a, b, 12, 37, '#c9bfae')
  wr(ctx, 'y', a + 0.08, b - 0.08, 13, 36, '#1c2433')
  space(ctx, 'y', a + 0.2, b - 0.2, 14.5, 34.5, 1701, true)
  pill(ctx, 'y', a + 0.3, a + 1.5, 35, 36.5, '#ff9c33')
  pill(ctx, 'y', b - 1.1, b - 0.3, 35, 36.5, '#cc99cc')
  wr(ctx, 'y', a + 1.6, b - 1.2, 35.4, 36.1, '#9999ff')
}

function trekWindowY(warp: boolean) {
  return (ctx: Ctx, a: number, b: number): void => {
    if (a > 6.5 && a < 8) return (warp ? tngViewscreen : tosViewscreen)(ctx, 6.6, 10.9)
    wr(ctx, 'y', a, b, 16, 35, warp ? '#c9bfae' : '#8e94a0')
    wr(ctx, 'y', a + 0.1, b - 0.1, 17.5, 33.5, '#10131a')
    space(ctx, 'y', a + 0.14, b - 0.14, 18, 33, Math.floor(a * 100), warp)
    if (!warp) planet(ctx, 'y', b - 0.55, 22, 3.8, '#b86a3c', '#8f4a2a')
    wr(ctx, 'y', a + 0.1, b - 0.1, 17, 17.5, warp ? '#7d756c' : '#6a707b')
  }
}

function trekWindowX(warp: boolean) {
  return (ctx: Ctx, a: number, b: number): void => {
    wr(ctx, 'x', a, b, 16, 35, warp ? '#c9bfae' : '#8e94a0')
    wr(ctx, 'x', a + 0.1, b - 0.1, 17.5, 33.5, '#10131a')
    space(ctx, 'x', a + 0.14, b - 0.14, 18, 33, Math.floor(a * 100) + 9, warp)
    if (!warp) planet(ctx, 'x', a + 0.9, 24, 4.5, '#6a8fb8', '#4a6a96')
  }
}

function tosEmblem(plane: Plane) {
  return (ctx: Ctx, a: number, b: number): void => {
    wr(ctx, plane, a, b, 15, 31, '#6a707b')
    wr(ctx, plane, a + 0.08, b - 0.08, 16, 30, '#1b1e25')
    const m = (a + b) / 2
    arrowhead(ctx, plane, m, 18, Math.min(0.8, b - a - 0.3), 10, '#e8c548')
    wr(ctx, plane, a + 0.15, b - 0.15, 28, 28.5, '#4aa3df')
  }
}

function tngSchematic(plane: Plane) {
  return (ctx: Ctx, a: number, b: number): void => {
    wr(ctx, plane, a, b, 15, 31, '#c9bfae')
    wr(ctx, plane, a + 0.08, b - 0.08, 16, 30, '#10151f')
    const m = (a + b) / 2
    const w = b - a
    const hull = '#99ccff'
    // Side view: a saucer on a neck over an engineering hull, two nacelles on pylons.
    pill(ctx, plane, m - w * 0.38, m + w * 0.12, 25.5, 27.5, hull)
    wr(ctx, plane, m - w * 0.1, m + w * 0.02, 23.5, 25.5, shade(hull, 0.8))
    pill(ctx, plane, m - w * 0.28, m + w * 0.34, 21, 23.5, shade(hull, 0.9))
    wr(ctx, plane, m + w * 0.12, m + w * 0.18, 18.5, 21, '#7d8fb4')
    pill(ctx, plane, m - w * 0.05, m + w * 0.4, 17.2, 18.8, '#ff9c33')
    wr(ctx, plane, m - w * 0.2, m - w * 0.1, 18.5, 21, '#7d8fb4')
    wr(ctx, plane, a + 0.12, b - 0.12, 29, 29.6, '#cc99cc')
  }
}

/** The meeting room wall: TOS has a star chart, TNG a big LCARS-style display. */
function tosChart(ctx: Ctx, a: number, b: number): boolean {
  wr(ctx, 'y', a, b, 13, 32, '#6a707b')
  wr(ctx, 'y', a + 0.1, b - 0.1, 14.5, 30.5, '#07101c')
  for (let u = a + 0.4; u < b - 0.2; u += 0.4) wr(ctx, 'y', u, u + 0.02, 14.5, 30.5, '#12304a')
  for (let z = 17; z < 30; z += 3) wr(ctx, 'y', a + 0.1, b - 0.1, z, z + 0.25, '#12304a')
  const r = rng(3)
  const pts: Array<[number, number]> = []
  for (let i = 0; i < 9; i++) pts.push([a + 0.5 + r() * (b - a - 1), 16.5 + r() * 12.5])
  pts.sort((p, q) => p[0] - q[0])
  for (let i = 0; i < pts.length - 1; i++) {
    const [u0, z0] = pts[i]
    const [u1, z1] = pts[i + 1]
    const steps = 8
    for (let k = 0; k < steps; k++) {
      const t = k / steps
      wr(ctx, 'y', u0 + (u1 - u0) * t, u0 + (u1 - u0) * t + 0.035, z0 + (z1 - z0) * t, z0 + (z1 - z0) * t + 0.5, '#3a86c0')
    }
  }
  for (const [u, z] of pts) {
    wr(ctx, 'y', u - 0.05, u + 0.05, z - 0.5, z + 1, '#fff2c0')
  }
  wr(ctx, 'y', a + 0.1, a + 0.9, 14.5, 15.5, '#c23a2f')
  wr(ctx, 'y', b - 1.0, b - 0.1, 14.5, 15.5, '#f2b632')
  return true
}

function tngDisplay(ctx: Ctx, a: number, b: number): boolean {
  wr(ctx, 'y', a, b, 13, 32, '#c9bfae')
  wr(ctx, 'y', a + 0.08, b - 0.08, 14, 31, '#0c0f16')
  // An elbow frame (vertical bar plus top bar) and rows of data blocks.
  pill(ctx, 'y', a + 0.15, a + 0.55, 15, 30, '#ff9c33')
  pill(ctx, 'y', a + 0.15, b - 0.15, 28.5, 30, '#ff9c33')
  pill(ctx, 'y', a + 0.15, a + 0.55, 15, 19, '#cc99cc')
  const r = rng(9)
  for (let row = 0; row < 5; row++) {
    let u = a + 0.75
    const z = 17 + row * 2.3
    while (u < b - 0.7) {
      const w = 0.2 + r() * 0.5
      wr(ctx, 'y', u, Math.min(u + w, b - 0.2), z, z + 1.2, LCARS[Math.floor(r() * LCARS.length)])
      u += w + 0.08
    }
  }
  return true
}

// --- floors ----------------------------------------------------------------------------------

function tosFloor(ctx: Ctx, gx: number, gy: number, room: RoomId, base: string): boolean {
  fillFloorRect(ctx, gx, gy, 1, 1, base)
  const seam = room === 'holodeck' ? shade(base, 1.3) : shade(base, 0.86)
  fillFloorRect(ctx, gx, gy, 1, 0.04, seam)
  fillFloorRect(ctx, gx, gy, 0.04, 1, seam)
  if (room === 'dev' && (gx + gy) % 2 === 0) fillFloorRect(ctx, gx + 0.46, gy + 0.46, 0.08, 0.08, shade(base, 1.18))
  return true
}

function tngFloor(ctx: Ctx, gx: number, gy: number, room: RoomId, base: string): boolean {
  fillFloorRect(ctx, gx, gy, 1, 1, base)
  if (room === 'holodeck') {
    fillFloorRect(ctx, gx, gy, 1, 0.05, shade(base, 1.3))
    fillFloorRect(ctx, gx, gy, 0.05, 1, shade(base, 1.3))
    return true
  }
  const r = rng(gx * 31 + gy * 17 + 5)
  for (let i = 0; i < 5; i++) {
    fillFloorRect(ctx, gx + 0.05 + r() * 0.9, gy + 0.05 + r() * 0.9, 0.06, 0.05, r() > 0.5 ? shade(base, 1.12) : shade(base, 0.88))
  }
  if (room === 'server' && gx === 5) fillFloorRect(ctx, gx + 0.6, gy, 0.12, 1, '#d4a828') // hazard stripe by the door
  return true
}

function trekRugs(warp: boolean) {
  return (ctx: Ctx): boolean => {
    const trim = warp ? '#ff9c33' : '#e0b030'
    // Bridge: a runner down the aisle with the arrowhead in a dark disc.
    fillFloorRect(ctx, 3.85, 0.2, 0.7, 7.6, warp ? '#2a3140' : '#7a2a24')
    fillFloorRect(ctx, 3.85, 0.2, 0.06, 7.6, trim)
    fillFloorRect(ctx, 4.49, 0.2, 0.06, 7.6, trim)
    disc(ctx, 4.2, 4.0, 1.25, warp ? '#1b2230' : '#23262e')
    disc(ctx, 4.2, 4.0, 1.12, warp ? '#2e3a50' : '#3a3f4a', 0.08)
    floorArrowhead(ctx, 4.2, 4.0, 1.0, trim)
    // Briefing room carpet.
    fillFloorRect(ctx, 12.4, 1.5, 6.6, 4.8, warp ? '#1c2636' : '#1d2a3c')
    fillFloorRect(ctx, 12.55, 1.65, 6.3, 4.5, warp ? '#2c3b52' : '#2b3e57')
    fillFloorRect(ctx, 12.55, 1.65, 6.3, 0.06, trim)
    fillFloorRect(ctx, 12.55, 6.09, 6.3, 0.06, trim)
    // Rec room / Ten Forward rug.
    fillFloorRect(ctx, 7.0, 9.9, 4.2, 2.8, warp ? '#3a2438' : '#4a3a2a')
    fillFloorRect(ctx, 7.2, 10.1, 3.8, 2.4, warp ? '#6a3f66' : '#6a523a')
    for (let i = 0; i < 4; i++) fillFloorRect(ctx, 7.35 + i * 0.95, 10.25, 0.08, 2.1, warp ? '#cc99cc' : '#e0b030')
    // Engineering floor strip.
    fillFloorRect(ctx, 2.0, 8.2, 0.35, 5.8, warp ? '#1f2530' : '#2b303d')
    fillFloorRect(ctx, 2.0, 8.2, 0.05, 5.8, warp ? '#d4a828' : '#d9503f')
    return true
  }
}

// --- furniture -------------------------------------------------------------------------------

function tosDesk(ctx: Ctx, gx: number, gy: number): boolean {
  drawBox(ctx, gx, gy, 0, 2, 1, 7.5, palette('#7a808c'))
  drawBox(ctx, gx - 0.03, gy - 0.03, 7.5, 2.06, 1.06, 1, palette('#aeb4bf'))
  fillFloorRect(ctx, gx + 0.1, gy + 0.1, 1.8, 0.8, '#23262d', 8.5)
  const r = rng(Math.floor(gx * 13 + gy * 7))
  for (let j = 0; j < 3; j++) {
    for (let i = 0; i < 9; i++) fillFloorRect(ctx, gx + 0.17 + i * 0.19, gy + 0.17 + j * 0.23, 0.12, 0.14, TOS_LIGHTS[Math.floor(r() * TOS_LIGHTS.length)], 8.5)
  }
  fillWallY(ctx, gy + 1, gx + 0.12, gx + 1.88, 1.5, 6, '#3a3f49')
  for (let i = 0; i < 11; i++) fillWallY(ctx, gy + 1, gx + 0.2 + i * 0.155, gx + 0.3 + i * 0.155, 3, 4.5, TOS_LIGHTS[Math.floor(r() * TOS_LIGHTS.length)])
  drawBox(ctx, gx + 0.08, gy + 0.04, 8.5, 1.84, 0.3, 6.5, palette('#363a44'))
  const sy = gy + 0.34
  fillWallY(ctx, sy, gx + 0.18, gx + 1.02, 9.5, 14, '#061017')
  const bars = [3, 5, 2.5, 4, 1.5, 4.5, 3, 2]
  bars.forEach((h, i) => fillWallY(ctx, sy, gx + 0.24 + i * 0.095, gx + 0.31 + i * 0.095, 9.8, 9.8 + h, i % 3 === 0 ? '#ffd24a' : '#59e0ff'))
  fillWallY(ctx, sy, gx + 1.1, gx + 1.82, 9.5, 14, '#14171d')
  for (let j = 0; j < 3; j++) for (let i = 0; i < 4; i++) fillWallY(ctx, sy, gx + 1.17 + i * 0.16, gx + 1.27 + i * 0.16, 10.2 + j * 1.2, 10.9 + j * 1.2, TOS_LIGHTS[(i + j * 2) % 5])
  return true
}

/** Colours of a TOS desk's lamps, in the order tosDesk draws them (same seeded sequence). */
function tosDeskLamps(gx: number, gy: number): { top: string[]; front: string[] } {
  const r = rng(Math.floor(gx * 13 + gy * 7))
  const top: string[] = []
  for (let i = 0; i < 27; i++) top.push(TOS_LIGHTS[Math.floor(r() * TOS_LIGHTS.length)])
  const front: string[] = []
  for (let i = 0; i < 11; i++) front.push(TOS_LIGHTS[Math.floor(r() * TOS_LIGHTS.length)])
  return { top, front }
}

/** Bridge console: buttons blink at random, the sensor display's bars move. */
function tosDeskAnim(gx: number, gy: number): Animate {
  const lamps = tosDeskLamps(gx, gy)
  const seed = seedAt(gx, gy)
  const sy = gy + 0.34
  return (ctx, t) => {
    for (let j = 0; j < 3; j++) {
      for (let i = 0; i < 9; i++) {
        const k = j * 9 + i
        const x = gx + 0.17 + i * 0.19
        const y = gy + 0.17 + j * 0.23
        if (blinkOff(k, seed, t, 1.7, 0.38)) fillFloorRect(ctx, x, y, 0.12, 0.14, '#23262d', 8.5)
        else if (blinkOff(k, seed + 1, t, 2.3, 0.12)) fillFloorRect(ctx, x, y, 0.12, 0.14, '#ffffff', 8.5)
        else fillFloorRect(ctx, x, y, 0.12, 0.14, lamps.top[k], 8.5)
      }
    }
    for (let i = 0; i < 11; i++) {
      const off = blinkOff(100 + i, seed, t, 1.3, 0.3)
      fillWallY(ctx, gy + 1, gx + 0.2 + i * 0.155, gx + 0.3 + i * 0.155, 3, 4.5, off ? '#3a3f49' : lamps.front[i])
    }
    // Sensor display: bars rise and fall.
    fillWallY(ctx, sy, gx + 0.18, gx + 1.02, 9.5, 14, '#061017')
    for (let i = 0; i < 8; i++) {
      const h = 0.8 + (0.5 + 0.5 * Math.sin(t * (1.1 + hash(i, seed) * 1.6) + hash(i, seed + 5) * 6)) * 3.8
      fillWallY(ctx, sy, gx + 0.24 + i * 0.095, gx + 0.31 + i * 0.095, 9.8, 9.8 + h, i % 3 === 0 ? '#ffd24a' : '#59e0ff')
    }
    fillWallY(ctx, sy, gx + 1.1, gx + 1.82, 9.5, 14, '#14171d')
    for (let j = 0; j < 3; j++) {
      for (let i = 0; i < 4; i++) {
        if (!blinkOff(200 + i + j * 4, seed, t, 1.5, 0.35)) fillWallY(ctx, sy, gx + 1.17 + i * 0.16, gx + 1.27 + i * 0.16, 10.2 + j * 1.2, 10.9 + j * 1.2, TOS_LIGHTS[(i + j * 2) % 5])
      }
    }
  }
}

/** TOS rack: gauge needles swing, lamps blink. */
function tosRackAnim(gx: number, gy: number): Animate {
  const X = gx + 0.9
  const seed = seedAt(gx, gy)
  const r = rng(Math.floor(gy * 17) + 5)
  const lamps: string[] = []
  for (let i = 0; i < 5; i++) for (let k = 0; k < 3; k++) for (let j = 0; j < 2; j++) lamps.push(TOS_LIGHTS[Math.floor(r() * TOS_LIGHTS.length)])
  return (ctx, t) => {
    for (let i = 0; i < 5; i++) {
      const z0 = 3 + i * 6.6
      fillWallX(ctx, X, gy + 0.18, gy + 0.42, z0 + 1.5, z0 + 4, '#0e1218')
      const u = gy + 0.2 + (0.5 + 0.5 * Math.sin(t * (0.9 + hash(i, seed) * 0.8) + i * 2)) * 0.19
      fillWallX(ctx, X, u, u + 0.03, z0 + 1.8, z0 + 3.4, '#ff6a4a')
      for (let k = 0; k < 3; k++) {
        for (let j = 0; j < 2; j++) {
          const n = i * 6 + k * 2 + j
          const col = blinkOff(n, seed, t, 1.4, 0.4) ? '#2a2e36' : blinkOff(n, seed + 3, t, 2, 0.1) ? '#ffffff' : lamps[n]
          fillWallX(ctx, X, gy + 0.55 + k * 0.14, gy + 0.64 + k * 0.14, z0 + 1.2 + j * 1.6, z0 + 2.2 + j * 1.6, col)
        }
      }
    }
  }
}

/** The captain's chair arm pads blink in turn; tech pylons breathe. */
function trekPlantAnim(warp: boolean, gx: number, gy: number): Animate | null {
  if (warp && gy >= 12.5) return null
  const seed = seedAt(gx, gy)
  if (gx > 9.9 && gx < 10.1 && gy < 1) {
    const r = rng(11)
    const cols = [0, 1, 2, 3].map((i) => {
      const c = TOS_LIGHTS[Math.floor(r() * 5)]
      return warp ? LCARS[i] : c
    })
    return (ctx, t) => {
      for (let i = 0; i < 4; i++) {
        const lit = Math.floor(t * 2.2) % 4 === i
        const off = blinkOff(i, seed, t, 1.8, 0.35)
        const col = lit ? '#ffffff' : off ? shade(cols[i], 0.3) : cols[i]
        fillFloorRect(ctx, gx - 0.1 + (i % 2) * 0.7, gy + 0.12 + Math.floor(i / 2) * 0.26, 0.08, 0.12, col, 10.2)
      }
      // The little display above the seat pulses.
      const p = 0.55 + 0.45 * Math.sin(t * 2.6)
      drawBox(ctx, gx + 0.04, gy - 0.1, 20, 0.52, 0.14, 2, palette(shade(warp ? '#ff9c33' : '#e0b030', 0.65 + p * 0.5)))
    }
  }
  const col = warp ? '#8fe0ff' : '#ff6a4a'
  return (ctx, t) => {
    const p = 0.5 + 0.5 * Math.sin(t * 1.9 + hash(seed) * 6.28)
    drawBox(ctx, gx + 0.18, gy + 0.18, 15.5, 0.24, 0.24, 2.5, palette(shade(col, 0.55 + p * 0.6)))
  }
}

// --- the big viewscreen, animated over the baked wall --------------------------------------------

const VS = { a: 6.6, b: 10.9 }

function viewscreenAnim(warp: boolean): (ctx: Ctx, t: number) => void {
  const u0 = VS.a + (warp ? 0.2 : 0.18)
  const u1 = VS.b - (warp ? 0.2 : 0.18)
  const zb = 14.5
  const zt = 34.5
  const span = u1 - u0
  const quad = [project(u0, 0, zt), project(u1, 0, zt), project(u1, 0, zb), project(u0, 0, zb)]
  const m = (VS.a + VS.b) / 2
  const N = warp ? 56 : 70
  const wrap = (v: number, n: number): number => ((v % n) + n) % n
  return (ctx, t) => {
    ctx.save()
    clipPoly(ctx, quad)
    wr(ctx, 'y', u0, u1, zb, zt, '#04060f')
    wr(ctx, 'y', u0, u1, zt - (zt - zb) * 0.3, zt, '#070b1c')
    if (warp) {
      // Warp: streaks of light race past, nearer ones longer and faster.
      for (let i = 0; i < N; i++) {
        const l = i % 3
        const speed = 2.2 + l * 2.4
        const len = 0.22 + l * 0.2 + hash(i, 3) * 0.3
        const z = zb + 1 + hash(i, 1) * (zt - zb - 2)
        const u = u0 + wrap(hash(i, 2) * (span + len) - t * speed, span + len) - len
        const col = STAR_COLORS[Math.floor(hash(i, 4) * STAR_COLORS.length)]
        const f = 0.3 + l * 0.18 + hash(i, 6) * 0.2
        wr(ctx, 'y', u + len * 0.45, u + len, z, z + 0.5, mix('#04060f', col, f * 0.55))
        wr(ctx, 'y', u, u + len * 0.45, z, z + 0.5, mix('#04060f', col, f))
      }
      // A slow breathing glow at the vanishing point.
      wr(ctx, 'y', m - 0.9, m + 0.9, 22.5, 26.5, rgba('#8fb8ff', 0.04 + 0.03 * Math.sin(t * 1.3)))
    } else {
      // Impulse: the stars drift slowly past, in three depths, and twinkle.
      for (let i = 0; i < N; i++) {
        const l = i % 3
        const speed = 0.03 + l * 0.05
        const u = u0 + 0.04 + wrap(hash(i, 2) * (span - 0.1) - t * speed, span - 0.1)
        const z = zb + 1 + hash(i, 1) * (zt - zb - 2.5)
        const col = STAR_COLORS[Math.floor(hash(i, 4) * STAR_COLORS.length)]
        const tw = 0.62 + 0.38 * Math.sin(t * (0.8 + hash(i, 7) * 2.4) + hash(i, 8) * 40)
        wr(ctx, 'y', u, u + 0.035 + l * 0.01, z, z + 0.5 + (l === 2 ? 0.25 : 0), mix('#04060f', col, tw))
        if (l === 2 && tw > 0.9) wr(ctx, 'y', u - 0.03, u + 0.09, z + 0.12, z + 0.45, mix('#04060f', col, 0.4))
      }
      planet(ctx, 'y', m + 0.5, 24, 8.5, '#4f8a6a', '#3e6f9c')
      // A small ship cruises across the screen (about 38 s per crossing).
      const sx = u0 - 1 + ((t / 38) % 1) * (span + 2)
      const bob = Math.sin(t * 0.7) * 0.25
      wp(ctx, 'y', [[sx - 0.4, 27.5 + bob], [sx - 0.05, 28.5 + bob], [sx + 0.3, 27.5 + bob]], '#d9dde5')
      wr(ctx, 'y', sx - 0.45, sx + 0.35, 27 + bob, 27.5 + bob, '#aeb4c0')
      wr(ctx, 'y', sx + 0.1, sx + 0.45, 25.8 + bob, 26.4 + bob, '#aeb4c0')
      wr(ctx, 'y', sx + 0.28, sx + 0.5, 26.2 + bob, 26.7 + bob, mix('#ff7a5a', '#ffd9b0', 0.5 + 0.5 * Math.sin(t * 9)))
      if (Math.floor(t * 1.5) % 2 === 0) wr(ctx, 'y', sx - 0.06, sx + 0.04, 28.5 + bob, 29 + bob, '#ff4a4a')
    }
    ctx.restore()
    // The alert strip's lamps flicker along its length (TOS).
    if (!warp) {
      for (let u = VS.a + 0.3, i = 0; u < VS.b - 0.4; u += 0.35, i++) if (blinkOff(i, 9, t, 2, 0.3)) wr(ctx, 'y', u, u + 0.15, 35.2, 35.8, '#8a6a20')
    }
  }
}

function tngDesk(ctx: Ctx, gx: number, gy: number): boolean {
  drawBox(ctx, gx, gy, 0, 2, 1, 7.5, palette('#566078'))
  drawBox(ctx, gx - 0.03, gy - 0.03, 7.5, 2.06, 1.06, 1, palette('#16181f'))
  fillFloorRect(ctx, gx + 0.12, gy + 0.12, 1.76, 0.76, '#0c0e14', 8.5)
  // Touch panel on the desktop: coloured blocks in rows.
  const r = rng(Math.floor(gx * 11 + gy * 5))
  for (let j = 0; j < 3; j++) {
    let u = gx + 0.18
    while (u < gx + 1.72) {
      const w = 0.2 + r() * 0.3
      fillFloorRect(ctx, u, gy + 0.2 + j * 0.22, Math.min(w, gx + 1.78 - u), 0.14, LCARS[Math.floor(r() * LCARS.length)], 8.5)
      u += w + 0.07
    }
  }
  fillWallY(ctx, gy + 1, gx + 0.1, gx + 1.9, 1.5, 6, '#3a4256')
  pill(ctx, 'y', gx + 0.1, gx + 0.7, 2.5, 5, '#ff9c33', gy + 1)
  pill(ctx, 'y', gx + 0.78, gx + 1.3, 2.5, 5, '#cc99cc', gy + 1)
  drawBox(ctx, gx + 0.08, gy + 0.04, 8.5, 1.84, 0.3, 6.5, palette('#171a22'))
  const sy = gy + 0.34
  fillWallY(ctx, sy, gx + 0.16, gx + 1.84, 9.5, 14.3, '#07090e')
  fillWallY(ctx, sy, gx + 0.16, gx + 0.34, 9.5, 14.3, '#ff9c33')
  fillWallY(ctx, sy, gx + 0.16, gx + 1.84, 13.6, 14.3, '#ff9c33')
  for (let k = 0; k < 3; k++) fillWallY(ctx, sy, gx + 0.45, gx + 0.45 + 0.3 + r() * 0.9, 10.2 + k * 1.2, 11.1 + k * 1.2, LCARS[Math.floor(r() * LCARS.length)])
  fillWallY(ctx, sy, gx + 1.5, gx + 1.78, 10.2, 12.8, '#99ccff')
  return true
}

function trekChair(ctx: Ctx, gx: number, gy: number, color: string, face: 'down' | 'up'): boolean {
  const col = palette(color)
  const dark = palette('#1c1e24')
  drawBox(ctx, gx + 0.14, gy + 0.14, 0, 0.52, 0.52, 1, dark)
  drawBox(ctx, gx + 0.35, gy + 0.35, 1, 0.1, 0.1, 4, palette('#aab0bc'))
  drawBox(ctx, gx + 0.02, gy + 0.02, 5, 0.76, 0.76, 1.8, col)
  drawBox(ctx, gx - 0.05, gy + 0.12, 6.4, 0.1, 0.5, 0.8, dark)
  drawBox(ctx, gx + 0.75, gy + 0.12, 6.4, 0.1, 0.5, 0.8, dark)
  if (face === 'down') {
    drawBox(ctx, gx + 0.05, gy - 0.02, 6.5, 0.7, 0.14, 8.5, col)
    drawBox(ctx, gx + 0.2, gy - 0.02, 13, 0.4, 0.14, 1.6, palette(shade(color, 1.35)))
  } else {
    drawBox(ctx, gx + 0.05, gy + 0.68, 6.5, 0.7, 0.14, 8.5, col)
  }
  return true
}

/** The captain's chair (in the corner by the viewscreen) and tech pylons where the office has plants. */
function trekPlant(warp: boolean) {
  return (ctx: Ctx, gx: number, gy: number): boolean => {
    if (warp && gy >= 12.5) return false // Ten Forward keeps its plants
    if (gx > 9.9 && gx < 10.1 && gy < 1) {
      const body = warp ? '#6b4a72' : '#23262e'
      const dark = palette('#16181d')
      drawBox(ctx, gx - 0.04, gy - 0.04, 0, 0.7, 0.7, 1.4, dark)
      drawBox(ctx, gx + 0.2, gy + 0.2, 1.4, 0.2, 0.2, 3.6, palette('#aab0bc'))
      drawBox(ctx, gx - 0.12, gy - 0.12, 5, 0.84, 0.84, 2.2, palette(body))
      drawBox(ctx, gx - 0.12, gy - 0.12, 7.2, 0.84, 0.16, 15, palette(body))
      drawBox(ctx, gx - 0.12, gy - 0.12, 7.2, 0.14, 0.84, 3, palette(shade(body, 0.9)))
      drawBox(ctx, gx + 0.58, gy - 0.12, 7.2, 0.14, 0.84, 3, palette(shade(body, 0.9)))
      // Little control pads on the armrests.
      const r = rng(11)
      for (let i = 0; i < 4; i++) fillFloorRect(ctx, gx - 0.1 + (i % 2) * 0.7, gy + 0.12 + Math.floor(i / 2) * 0.26, 0.08, 0.12, warp ? LCARS[i] : TOS_LIGHTS[Math.floor(r() * 5)], 10.2)
      drawBox(ctx, gx + 0.04, gy - 0.1, 20, 0.52, 0.14, 2, palette(warp ? '#ff9c33' : '#e0b030'))
      return true
    }
    drawBox(ctx, gx, gy, 0, 0.6, 0.6, 3, palette('#4a505c'))
    drawBox(ctx, gx + 0.14, gy + 0.14, 3, 0.32, 0.32, 9, palette('#8a909c'))
    drawBox(ctx, gx + 0.08, gy + 0.08, 12, 0.44, 0.44, 3.5, palette(warp ? '#2a3f5c' : '#7a2a24'))
    drawBox(ctx, gx + 0.18, gy + 0.18, 15.5, 0.24, 0.24, 2.5, palette(warp ? '#8fe0ff' : '#ff6a4a'))
    fillWallY(ctx, gy + 0.6, gx + 0.16, gx + 0.44, 13, 14.5, warp ? '#ff9c33' : '#ffd24a')
    return true
  }
}

function tosRack(ctx: Ctx, gx: number, gy: number): boolean {
  drawBox(ctx, gx, gy, 0, 0.9, 1.1, 36, palette('#59606c'))
  const X = gx + 0.9
  const r = rng(Math.floor(gy * 17) + 5)
  fillWallX(ctx, X, gy + 0.04, gy + 1.06, 1, 35, '#3a3f49')
  for (let i = 0; i < 5; i++) {
    const z0 = 3 + i * 6.6
    fillWallX(ctx, X, gy + 0.1, gy + 1.0, z0, z0 + 5.4, '#2a2e36')
    // A round gauge and a block of lamps.
    fillWallX(ctx, X, gy + 0.14, gy + 0.46, z0 + 1, z0 + 4.4, '#d9dde4')
    fillWallX(ctx, X, gy + 0.18, gy + 0.42, z0 + 1.5, z0 + 4, '#0e1218')
    fillWallX(ctx, X, gy + 0.3, gy + 0.33, z0 + 1.8, z0 + 3.4, '#ff6a4a')
    for (let k = 0; k < 3; k++) for (let j = 0; j < 2; j++) fillWallX(ctx, X, gy + 0.55 + k * 0.14, gy + 0.64 + k * 0.14, z0 + 1.2 + j * 1.6, z0 + 2.2 + j * 1.6, TOS_LIGHTS[Math.floor(r() * TOS_LIGHTS.length)])
  }
  return true
}

function tngRack(ctx: Ctx, gx: number, gy: number): boolean {
  // The two middle racks make room for the warp core (see extras); the ends are tall consoles.
  if (gy > 10 && gy < 12) return true
  drawBox(ctx, gx, gy, 0, 0.9, 1.1, 36, palette('#4b556a'))
  const X = gx + 0.9
  const r = rng(Math.floor(gy * 7) + 2)
  fillWallX(ctx, X, gy + 0.04, gy + 1.06, 1, 35, '#2a3040')
  pill(ctx, 'x', gy + 0.08, gy + 0.5, 4, 16, '#ff9c33', X)
  pill(ctx, 'x', gy + 0.55, gy + 1.02, 4, 10, '#cc99cc', X)
  fillWallX(ctx, X, gy + 0.55, gy + 1.02, 11, 34, '#090b10')
  for (let k = 0; k < 8; k++) fillWallX(ctx, X, gy + 0.6, gy + 0.6 + 0.12 + r() * 0.26, 12 + k * 2.7, 13.6 + k * 2.7, LCARS[Math.floor(r() * LCARS.length)])
  fillWallX(ctx, X, gy + 0.08, gy + 0.5, 17, 33, '#0d1119')
  for (let k = 0; k < 5; k++) fillWallX(ctx, X, gy + 0.12, gy + 0.12 + 0.1 + r() * 0.28, 18.5 + k * 3, 20 + k * 3, '#99ccff')
  return true
}

/** A round column from z0 to z1 centred on (cx, cy): its visible side in one colour, and its top if `cap`. */
function cylinder(ctx: Ctx, cx: number, cy: number, z0: number, z1: number, r: number, color: string, cap = false): void {
  const N = 12
  const at = (k: number, z: number): Pt => {
    const a = (k / N) * Math.PI * 2
    return project(cx + r * Math.cos(a), cy + r * Math.sin(a), z)
  }
  for (let k = 0; k < N; k++) {
    const facing = Math.cos(((k + 0.5) / N) * Math.PI * 2 - Math.PI / 4) // the camera sees the +x,+y side
    if (facing <= 0) continue
    const p0 = at(k, z0)
    const p1 = at(k + 1, z0)
    const p2 = at(k + 1, z1)
    const p3 = at(k, z1)
    ctx.fillStyle = shade(color, 0.8 + 0.25 * facing)
    ctx.beginPath()
    ctx.moveTo(p0.x, p0.y)
    ctx.lineTo(p1.x, p1.y)
    ctx.lineTo(p2.x, p2.y)
    ctx.lineTo(p3.x, p3.y)
    ctx.closePath()
    ctx.fill()
  }
  if (cap) {
    ctx.fillStyle = shade(color, 1.15)
    ctx.beginPath()
    for (let k = 0; k < N; k++) {
      const p = at(k, z1)
      if (k === 0) ctx.moveTo(p.x, p.y)
      else ctx.lineTo(p.x, p.y)
    }
    ctx.closePath()
    ctx.fill()
  }
}

/** The warp core, standing at (gx, gy) in the engineering room: a round glass column with pulses climbing it. */
function warpCore(add: (rect: { gx: number; gy: number; w: number; d: number }, h: number, draw: (ctx: Ctx) => void, animate?: Animate) => void, gx = 2.9, gy = 15.6): void {
  const cx = gx + 0.6
  const cy = gy + 0.6
  add({ gx, gy, w: 1.2, d: 1.2 }, 44, (ctx) => {
    cylinder(ctx, cx, cy, 0, 6, 0.6, '#3a4152', true) // base
    cylinder(ctx, cx, cy, 6, 38, 0.5, '#262b38') // housing round the tube
    cylinder(ctx, cx, cy, 38, 42, 0.62, '#3a4152', true) // collar
    cylinder(ctx, cx, cy, 6, 7, 0.62, '#ff9c33') // amber bands
    cylinder(ctx, cx, cy, 37, 38, 0.62, '#ff9c33')
  }, warpCoreGlowAt(gx, gy))
}

const CORE_RINGS = [10, 17, 24, 31]

/** Pulses of light climbing the warp core tube, and a glow on the floor around its base. */
const warpCoreGlowAt = (gx: number, gy: number): Animate => (ctx, t) => {
  const cx = gx + 0.6
  const cy = gy + 0.6
  // Three pulses climb the core (and loop), on top of a slow shimmer.
  const centres = [0, 1, 2].map((k) => 6 + ((t * 11 + k * 11) % 33))
  for (let z = 6; z < 38; z += 0.5) {
    if (CORE_RINGS.some((r) => z >= r && z < r + 1)) continue
    let pulse = 0
    for (const c of centres) pulse = Math.max(pulse, Math.exp(-(((z - c) / 2.4) ** 2)))
    const shimmer = (Math.sin(z * 0.5 - t * 4) + 1) / 2
    const p = 0.12 + shimmer * 0.25 + pulse * 0.75
    cylinder(ctx, cx, cy, z, z + 0.5, 0.36, mix('#0b3a66', '#c8f0ff', Math.min(1, 0.2 + p * 0.7)))
  }
  // Floor glow: flickers a few times a second, brighter when a pulse leaves the base.
  const flick = hash(Math.floor(t * 13), 4)
  const base = 0.07 + 0.05 * Math.sin(t * 2.3) + flick * 0.07 + Math.exp(-((((t * 11) % 33) / 3) ** 2)) * 0.08
  fillFloorRect(ctx, cx - 0.5, cy - 0.5, 1.0, 1.0, rgba('#5abeff', base * 0.6), 0)
}

/** The holodeck's emitter: a round pillar on the floor, with a ring of light round its top. */
function holoEmitter(add: (rect: { gx: number; gy: number; w: number; d: number }, h: number, draw: (ctx: Ctx) => void) => void): void {
  const cx = 5.0
  const cy = 23.0
  add({ gx: cx - 0.5, gy: cy - 0.5, w: 1.0, d: 1.0 }, 14, (ctx) => {
    cylinder(ctx, cx, cy, 0, 12, 0.5, '#2c3446', true)
    cylinder(ctx, cx, cy, 12, 13, 0.56, '#7fe8ff')
  })
}

/** A shuttlecraft in the shuttle bay: a body, a fin at the back and a cockpit at the front. */
function shuttlecraft(add: (rect: { gx: number; gy: number; w: number; d: number }, h: number, draw: (ctx: Ctx) => void) => void): void {
  const gx = 14.0
  const gy = 21.3
  add({ gx, gy, w: 5.6, d: 2.6 }, 10, (ctx) => {
    fillFloorRect(ctx, gx - 0.2, gy - 0.2, 6, 3, '#3a404c')
    drawBox(ctx, gx, gy, 0, 5.6, 2.6, 6, palette('#c9d1de'))
    drawBox(ctx, gx + 0.1, gy + 1.1, 6, 1.2, 0.4, 4, palette('#c9d1de'))
    drawBox(ctx, gx + 4.3, gy + 0.4, 6, 1.1, 1.8, 1.4, palette('#1f2a3a'))
  })
}

function trekBookshelf(warp: boolean) {
  return (ctx: Ctx, gx: number, gy: number, d: number): boolean => {
    drawBox(ctx, gx, gy, 0, 0.8, d, 34, palette(warp ? '#46516a' : '#6f7682'))
    const X = gx + 0.8
    const r = rng(Math.floor(gy * 10) + 11)
    fillWallX(ctx, X, gy + 0.05, gy + d - 0.05, 1, 33, warp ? '#2a3040' : '#3a3f49')
    if (warp) {
      pill(ctx, 'x', gy + 0.1, gy + 0.7, 3, 14, '#cc99cc', X)
      pill(ctx, 'x', gy + 0.78, gy + d - 0.1, 3, 6, '#ff9c33', X)
      fillWallX(ctx, X, gy + 0.78, gy + d - 0.1, 7, 32, '#090b10')
      for (let k = 0; k < 9; k++) fillWallX(ctx, X, gy + 0.84, gy + 0.84 + 0.2 + r() * 0.8, 8 + k * 2.6, 9.7 + k * 2.6, LCARS[Math.floor(r() * LCARS.length)])
      fillWallX(ctx, X, gy + 0.1, gy + 0.7, 16, 32, '#0d1119')
      for (let k = 0; k < 5; k++) fillWallX(ctx, X, gy + 0.16, gy + 0.16 + 0.1 + r() * 0.35, 17.5 + k * 3, 19.2 + k * 3, '#99ccff')
    } else {
      // The library computer: rows of blinking lamps and a few tape reels.
      for (let s = 0; s < 5; s++) {
        const z0 = 2 + s * 6.4
        fillWallX(ctx, X, gy + 0.1, gy + d - 0.1, z0, z0 + 5.2, '#23262d')
        for (let k = 0; k < 9; k++) fillWallX(ctx, X, gy + 0.18 + k * 0.2, gy + 0.3 + k * 0.2, z0 + 3.4, z0 + 4.4, TOS_LIGHTS[Math.floor(r() * TOS_LIGHTS.length)])
        if (s % 2 === 0) {
          for (const off of [0.35, 1.25]) {
            fillWallX(ctx, X, gy + off, gy + off + 0.5, z0 + 0.6, z0 + 2.6, '#c9ced6')
            fillWallX(ctx, X, gy + off + 0.15, gy + off + 0.35, z0 + 1.2, z0 + 2, '#2a2e36')
          }
        }
      }
    }
    return true
  }
}

function tosChess(ctx: Ctx, gx: number, gy: number): boolean {
  const w = 3.2
  const d = 1.8
  drawBox(ctx, gx + 0.2, gy + 0.2, 0, w - 0.4, d - 0.4, 5, palette('#2b2e36'))
  drawBox(ctx, gx, gy, 5, w, d, 2, palette('#6a707c'))
  const sw = (w - 0.44) / 8
  const sd = (d - 0.44) / 4
  for (let j = 0; j < 4; j++) for (let i = 0; i < 8; i++) fillFloorRect(ctx, gx + 0.22 + i * sw, gy + 0.22 + j * sd, sw, sd, (i + j) % 2 === 0 ? '#d4d8e0' : '#323744', 7)
  // The raised middle board on four glass posts, and a few pieces.
  for (const [px, py] of [[1.0, 0.45], [2.1, 0.45], [1.0, 1.25], [2.1, 1.25]]) drawBox(ctx, gx + px, gy + py, 7, 0.06, 0.06, 5, palette('#9fd0e8'))
  fillFloorRect(ctx, gx + 0.95, gy + 0.4, 1.25, 0.95, 'rgba(160,210,240,0.5)', 12)
  const r = rng(21)
  for (let i = 0; i < 7; i++) {
    const px = gx + 0.35 + r() * 2.5
    const py = gy + 0.35 + r() * 1.1
    const high = r() > 0.5
    drawBox(ctx, px, py, high ? 12 : 7, 0.1, 0.1, 3, palette(r() > 0.5 ? '#f2d36a' : '#4a86d6'))
  }
  return true
}

function tngPoker(ctx: Ctx, gx: number, gy: number): boolean {
  const w = 3.2
  const d = 1.8
  drawBox(ctx, gx + 0.4, gy + 0.3, 0, w - 0.8, d - 0.6, 5, palette('#2a2f3b'))
  drawBox(ctx, gx, gy, 5, w, d, 2.2, palette('#5a3a30'))
  fillFloorRect(ctx, gx + 0.18, gy + 0.18, w - 0.36, d - 0.36, '#2f7a58', 7.2)
  fillFloorRect(ctx, gx + 0.18, gy + 0.18, w - 0.36, 0.05, '#4aa07a', 7.2)
  const chips = ['#e8483b', '#ffffff', '#4a86d6', '#f2d36a']
  const r = rng(8)
  for (let i = 0; i < 12; i++) fillFloorRect(ctx, gx + 0.5 + r() * 2.2, gy + 0.4 + r() * 1.0, 0.1, 0.08, chips[i % 4], 7.4)
  for (let i = 0; i < 5; i++) fillFloorRect(ctx, gx + 1.1 + i * 0.22, gy + 0.78, 0.16, 0.24, '#f4f1e8', 7.4)
  return true
}

function trekMeetingTable(warp: boolean) {
  return (ctx: Ctx, gx: number, gy: number): boolean => {
    const w = 5
    const d = 2.2
    drawBox(ctx, gx + 0.4, gy + 0.5, 0, 0.4, 1.2, 6, palette('#2a2f3b'))
    drawBox(ctx, gx + w - 0.8, gy + 0.5, 0, 0.4, 1.2, 6, palette('#2a2f3b'))
    drawBox(ctx, gx, gy, 6, w, d, 2, palette(warp ? '#1e2330' : '#3a3f4a'))
    fillFloorRect(ctx, gx, gy, w, 0.06, warp ? '#99ccff' : '#b9bec9', 8)
    fillFloorRect(ctx, gx, gy + d - 0.06, w, 0.06, warp ? '#99ccff' : '#b9bec9', 8)
    if (warp) {
      const r = rng(5)
      for (const x of [0.8, 2.3, 3.8]) for (const y of [0.35, 1.35]) {
        fillFloorRect(ctx, gx + x, gy + y, 0.6, 0.42, '#0a0c12', 8)
        let u = gx + x + 0.05
        for (let k = 0; k < 3; k++) {
          const ww = 0.1 + r() * 0.15
          fillFloorRect(ctx, u, gy + y + 0.08 + k * 0.1, ww, 0.06, LCARS[Math.floor(r() * LCARS.length)], 8)
        }
        u += 0
      }
    } else {
      fillFloorRect(ctx, gx + 0.4, gy + 0.85, w - 0.8, 0.5, '#0a1a24', 8)
      for (let i = 0; i < 14; i++) fillFloorRect(ctx, gx + 0.5 + i * 0.3, gy + 1.0, 0.18, 0.2, TOS_LIGHTS[i % 5], 8)
      for (const x of [0.8, 2.3, 3.8]) {
        fillFloorRect(ctx, gx + x, gy + 0.3, 0.5, 0.3, '#59e0ff', 8)
        fillFloorRect(ctx, gx + x, gy + 1.65, 0.5, 0.3, '#59e0ff', 8)
      }
    }
    return true
  }
}

function tosCounter(ctx: Ctx, gx: number, gy: number, w: number): boolean {
  drawBox(ctx, gx, gy, 0, w, 0.9, 10, palette('#d8dee6'))
  drawBox(ctx, gx - 0.03, gy - 0.03, 10, w + 0.06, 0.96, 1, palette('#8a93a2'))
  drawBox(ctx, gx + 0.04, gy, 11, w - 0.08, 0.2, 12, palette('#2c3038'))
  const sy = gy + 0.2
  fillWallY(ctx, sy, gx + 0.1, gx + w - 0.1, 13, 22, '#071a22')
  // A heartbeat trace and status lamps on the medical display.
  const ys = [16, 16, 16, 19.5, 13.5, 18, 16, 16, 16.5, 15.5, 16, 16]
  ys.forEach((z, i) => fillWallY(ctx, sy, gx + 0.14 + i * 0.09, gx + 0.14 + i * 0.09 + 0.07, z, z + 0.7, '#5bd68a'))
  for (let i = 0; i < 4; i++) fillWallY(ctx, sy, gx + 0.14 + i * 0.28, gx + 0.3 + i * 0.28, 20, 21, TOS_LIGHTS[i])
  return true
}

function tngCounter(ctx: Ctx, gx: number, gy: number, w: number): boolean {
  drawBox(ctx, gx, gy, 0, w, 0.9, 10, palette('#4b556a'))
  drawBox(ctx, gx - 0.03, gy - 0.03, 10, w + 0.06, 0.96, 1.2, palette('#16181f'))
  // Transporter controls: three slider slots on the top.
  for (let i = 0; i < 3; i++) {
    fillFloorRect(ctx, gx + 0.12 + i * 0.38, gy + 0.15, 0.08, 0.6, '#06080c', 11.2)
    fillFloorRect(ctx, gx + 0.1 + i * 0.38, gy + 0.25 + (i % 2) * 0.25, 0.12, 0.12, '#ff9c33', 11.2)
  }
  drawBox(ctx, gx + 0.04, gy, 11.2, w - 0.08, 0.2, 11, palette('#171a22'))
  const sy = gy + 0.2
  fillWallY(ctx, sy, gx + 0.1, gx + w - 0.1, 13, 21, '#07090e')
  fillWallY(ctx, sy, gx + 0.1, gx + 0.35, 13, 21, '#cc99cc')
  fillWallY(ctx, sy, gx + 0.1, gx + w - 0.1, 20, 21, '#cc99cc')
  fillWallY(ctx, sy, gx + 0.45, gx + 0.95, 15, 18, '#99ccff')
  fillWallY(ctx, sy, gx + 0.45, gx + 1.1, 18.5, 19.3, '#ff9c33')
  return true
}

function tosFridge(ctx: Ctx, gx: number, gy: number): boolean {
  drawBox(ctx, gx, gy, 0, 0.9, 0.9, 36, palette('#dfe5ee'))
  const Y = gy + 0.9
  for (let i = 0; i < 3; i++) {
    const z0 = 3 + i * 10
    fillWallY(ctx, Y, gx + 0.08, gx + 0.82, z0, z0 + 8.5, '#9fc4d8')
    fillWallY(ctx, Y, gx + 0.12, gx + 0.78, z0 + 0.5, z0 + 8, '#cfe6f0')
    fillWallY(ctx, Y, gx + 0.62, gx + 0.74, z0 + 3, z0 + 5.5, '#6a7686')
  }
  // A plus sign for medical supplies.
  fillWallY(ctx, Y, gx + 0.36, gx + 0.54, 33, 34.5, '#2f9ec0')
  fillWallY(ctx, Y, gx + 0.42, gx + 0.48, 32, 35.5, '#2f9ec0')
  return true
}

function tngFridge(ctx: Ctx, gx: number, gy: number): boolean {
  drawBox(ctx, gx, gy, 0, 0.9, 0.9, 36, palette('#3a4256'))
  const Y = gy + 0.9
  fillWallY(ctx, Y, gx + 0.06, gx + 0.84, 2, 34, '#1a1f2c')
  pill(ctx, 'y', gx + 0.1, gx + 0.8, 3, 7, '#ff9c33', Y)
  fillWallY(ctx, Y, gx + 0.1, gx + 0.8, 9, 24, '#07090e')
  const r = rng(77)
  for (let k = 0; k < 5; k++) fillWallY(ctx, Y, gx + 0.14, gx + 0.14 + 0.15 + r() * 0.45, 10 + k * 2.8, 11.8 + k * 2.8, LCARS[Math.floor(r() * LCARS.length)])
  pill(ctx, 'y', gx + 0.1, gx + 0.8, 26, 30, '#cc99cc', Y)
  fillWallY(ctx, Y, gx + 0.2, gx + 0.7, 31.5, 33, '#99ccff')
  return true
}

function tosBed(ctx: Ctx, gx: number, gy: number, w: number, d: number): boolean {
  drawBox(ctx, gx + 0.2, gy + 0.2, 0, w - 0.4, d - 0.4, 4, palette('#8a93a2'))
  drawBox(ctx, gx, gy, 4, w, d, 3, palette('#e6ebf2'))
  fillFloorRect(ctx, gx + 0.04, gy + 0.04, w - 0.08, d - 0.08, '#cfe0ea', 7)
  fillFloorRect(ctx, gx + 0.1, gy + 0.1, 0.45, d - 0.2, '#ffffff', 7) // pillow
  fillFloorRect(ctx, gx + 0.7, gy + 0.1, 0.06, d - 0.2, '#4aa3df', 7)
  // The overhead sensor bar over the bed.
  drawBox(ctx, gx + 0.2, gy + 0.2, 7, 0.08, 0.08, 14, palette('#aab0bc'))
  drawBox(ctx, gx + w - 0.3, gy + 0.2, 7, 0.08, 0.08, 14, palette('#aab0bc'))
  drawBox(ctx, gx + 0.15, gy + 0.15, 21, w - 0.3, 0.25, 1.5, palette('#2c3038'))
  fillFloorRect(ctx, gx + 0.3, gy + 0.2, w - 0.6, 0.15, '#5bd68a', 22.5)
  return true
}

function tngPad(ctx: Ctx, gx: number, gy: number, w: number, d: number): boolean {
  drawBox(ctx, gx, gy, 0, w, d, 3, palette('#2a2f3b'))
  drawBox(ctx, gx + 0.1, gy + 0.1, 3, w - 0.2, d - 0.2, 1, palette('#12151c'))
  fillFloorRect(ctx, gx + 0.14, gy + 0.14, w - 0.28, d - 0.28, '#0c0f16', 4)
  // Six pads in two rows, each with a ring of light and a bright centre.
  for (let j = 0; j < 2; j++) {
    for (let i = 0; i < 3; i++) {
      const px = gx + 0.22 + i * 0.5
      const py = gy + 0.35 + j * 0.72
      fillFloorRect(ctx, px, py, 0.34, 0.34, '#3a6a9a', 4)
      fillFloorRect(ctx, px + 0.06, py + 0.06, 0.22, 0.22, '#b9e4ff', 4)
      fillFloorRect(ctx, px + 0.12, py + 0.12, 0.1, 0.1, '#ffffff', 4)
    }
  }
  fillFloorRect(ctx, gx - 0.15, gy - 0.15, w + 0.3, d + 0.3, 'rgba(140,200,255,0.18)', 0)
  // A small gantry of light above the pads.
  drawBox(ctx, gx + 0.1, gy + 0.1, 4, 0.08, 0.08, 17, palette('#7d8fb4'))
  drawBox(ctx, gx + w - 0.18, gy + 0.1, 4, 0.08, 0.08, 17, palette('#7d8fb4'))
  drawBox(ctx, gx + 0.1, gy + 0.1, 21, w - 0.2, 0.12, 1.2, palette('#99ccff'))
  return true
}

function trekStool(ctx: Ctx, gx: number, gy: number): boolean {
  const colors = ['#2f72c4', '#d6b02a', '#c23a2f']
  const col = colors[Math.floor(gx * 3 + gy) % 3]
  drawBox(ctx, gx + 0.16, gy + 0.16, 0, 0.24, 0.24, 4, palette('#aab0bc'))
  drawBox(ctx, gx + 0.05, gy + 0.05, 0, 0.45, 0.45, 0.8, palette('#1c1e24'))
  drawBox(ctx, gx, gy, 4, 0.55, 0.55, 1.4, palette(col))
  return true
}

// --- the two motifs --------------------------------------------------------------------------

export const tos: Motif = {
  floorTile: tosFloor,
  extras: (add) => {
    warpCore(add)
    holoEmitter(add)
    shuttlecraft(add)
  },
  rugs: trekRugs(false),
  walls: tosWalls,
  windowY: trekWindowY(false),
  windowX: trekWindowX(false),
  posterY: tosEmblem('y'),
  posterX: tosEmblem('x'),
  whiteboard: tosChart,
  desk: tosDesk,
  chair: trekChair,
  plant: trekPlant(false),
  bookshelf: trekBookshelf(false),
  rack: tosRack,
  poolTable: tosChess,
  meetingTable: trekMeetingTable(false),
  counter: tosCounter,
  fridge: tosFridge,
  table: tosBed,
  stool: (ctx, gx, gy) => trekStool(ctx, gx, gy),
  animated: (kind: PropKind, gx: number, gy: number) => (kind === 'desk' ? tosDeskAnim(gx, gy) : kind === 'rack' ? tosRackAnim(gx, gy) : kind === 'plant' ? trekPlantAnim(false, gx, gy) : null),
  wallAnimated: viewscreenAnim(false),
  heights: { plant: 24, table: 24, counter: 24, poolTable: 14, bookshelf: 36 }
}

export const tng: Motif = {
  floorTile: tngFloor,
  rugs: trekRugs(true),
  walls: tngWalls,
  windowY: trekWindowY(true),
  windowX: trekWindowX(true),
  posterY: tngSchematic('y'),
  posterX: tngSchematic('x'),
  whiteboard: tngDisplay,
  desk: tngDesk,
  chair: trekChair,
  plant: trekPlant(true),
  bookshelf: trekBookshelf(true),
  rack: tngRack,
  poolTable: tngPoker,
  meetingTable: trekMeetingTable(true),
  counter: tngCounter,
  fridge: tngFridge,
  table: tngPad,
  stool: (ctx, gx, gy) => trekStool(ctx, gx, gy),
  extras: (add) => {
    warpCore(add)
    holoEmitter(add)
    shuttlecraft(add)
  },
  animated: (kind: PropKind, gx: number, gy: number) => (kind === 'plant' ? trekPlantAnim(true, gx, gy) : null),
  wallAnimated: viewscreenAnim(true),
  heights: { plant: 24, table: 24, counter: 24, poolTable: 14, bookshelf: 36 }
}
