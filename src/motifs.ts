// Motif themes: cyberpunk, elven hall, greek agora and ski lodge change what the office draws (walls,
// floors, windows, pictures, bookshelves, racks, plants), not only its colours. Each motif is a set of
// optional hooks; whatever a motif leaves out is drawn as the office's own, in the theme's colours.
// Everything is procedural, like the rest of the art.

import { drawBox, fillFloorRect, fillPoly, fillWallX, fillWallY, palette, project, rng, shade } from './gfx'
import type { Pt } from './gfx'
import { GRID_H, GRID_W } from './rooms'
import type { RoomId } from './rooms'
import { tng, tos } from './trek'
import { trekAmbient } from './ambient-trek'
import { wallstreetAmbient } from './ambient-wallstreet'
import { festiveAmbient } from './ambient-festive'
import type { AmbientFactory } from './ambient'
import { batman, xmas } from './festive'
import { wallstreet } from './wallstreet'

export type MotifId = 'cyberpunk' | 'fantasy' | 'greek' | 'lodge' | 'tos' | 'tng' | 'xmas' | 'batman' | 'wallstreet'

/** Kinds of furniture a motif may draw itself (and, if it needs more room, give a taller sprite). */
export type PropKind = 'desk' | 'chair' | 'plant' | 'bookshelf' | 'rack' | 'sofa' | 'poolTable' | 'meetingTable' | 'table' | 'stool' | 'counter' | 'fridge' | 'extra'

type Ctx = CanvasRenderingContext2D

/** Per-frame animation of one prop: draws in the same coordinates as the prop's own draw(); t is seconds. */
export type Animate = (ctx: Ctx, t: number) => void

export interface Motif {
  /** Draws one floor tile; return false to use the plain checker. */
  floorTile?: (ctx: CanvasRenderingContext2D, gx: number, gy: number, room: RoomId, base: string) => boolean
  /** Replaces the rugs and mats on the floor. Return true if it drew them. */
  rugs?: (ctx: CanvasRenderingContext2D) => boolean
  /** Drawn over both outer walls before the windows and pictures. */
  walls?: (ctx: CanvasRenderingContext2D) => void
  windowY?: (ctx: CanvasRenderingContext2D, a: number, b: number) => void
  windowX?: (ctx: CanvasRenderingContext2D, a: number, b: number) => void
  posterY?: (ctx: CanvasRenderingContext2D, a: number, b: number, color: string) => void
  posterX?: (ctx: CanvasRenderingContext2D, a: number, b: number, color: string) => void
  /** Bookshelf against the left wall (faces +gx). Return true if drawn. */
  bookshelf?: (ctx: CanvasRenderingContext2D, gx: number, gy: number, d: number) => boolean
  /** Server rack against the left wall (faces +gx). Return true if drawn. */
  rack?: (ctx: CanvasRenderingContext2D, gx: number, gy: number) => boolean
  /** Potted plant; return true if drawn. */
  plant?: (ctx: CanvasRenderingContext2D, gx: number, gy: number) => boolean
  desk?: (ctx: Ctx, gx: number, gy: number) => boolean
  chair?: (ctx: Ctx, gx: number, gy: number, color: string, face: 'down' | 'up') => boolean
  sofa?: (ctx: Ctx, gx: number, gy: number, w: number, color: string) => boolean
  poolTable?: (ctx: Ctx, gx: number, gy: number) => boolean
  meetingTable?: (ctx: Ctx, gx: number, gy: number) => boolean
  table?: (ctx: Ctx, gx: number, gy: number, w: number, d: number, h: number, color: string) => boolean
  stool?: (ctx: Ctx, gx: number, gy: number, color: string) => boolean
  counter?: (ctx: Ctx, gx: number, gy: number, w: number) => boolean
  fridge?: (ctx: Ctx, gx: number, gy: number) => boolean
  /** Non-agent events for this theme (see ambient.ts). */
  ambient?: AmbientFactory
  /** Drawn on top of the default desk (string lights, a mini tree). */
  deskAfter?: (ctx: Ctx, gx: number, gy: number) => void
  /** Animated layer over the whole office each frame (snow, rain). t is in seconds. */
  overlay?: (ctx: Ctx, t: number, width: number, height: number) => void
  /** The big board on the meeting room wall (a..b along the wall). Return true if drawn. */
  whiteboard?: (ctx: Ctx, a: number, b: number) => boolean
  /** Sprite heights (pixels) where the motif's props are taller than the standard ones. */
  heights?: Partial<Record<PropKind, number>>
  /** Extra props, added with their own footprint and sprite height. Keep footprints off seats and doors. */
  extras?: (add: (rect: { gx: number; gy: number; w: number; d: number }, h: number, draw: (ctx: Ctx) => void, animate?: Animate) => void) => void
  /**
   * Animation for one of the standard props (desk, plant, rack, bookshelf, meetingTable...), called once
   * per prop when the office is built. Return null for props that do not move. The returned function is
   * called every frame in the prop's depth slot, right after its cached sprite, so it sorts against the
   * crew like the prop itself. Keep it to small regions.
   */
  animated?: (kind: PropKind, gx: number, gy: number, w: number, d: number) => Animate | null
  /** Animated layer drawn over the cached base (walls, floor) every frame, under the props: viewscreens, wall tickers. */
  wallAnimated?: (ctx: Ctx, t: number) => void
}

// --- helpers ---------------------------------------------------------------------------------

function poly(ctx: CanvasRenderingContext2D, pts: Pt[], color: string): void {
  fillPoly(ctx, pts, color)
}

/** A slanted bar on the wall plane gy = 0 (faces +gy): from (a, za) to (b, zb), th thick. */
function barY(ctx: CanvasRenderingContext2D, a: number, za: number, b: number, zb: number, th: number, color: string): void {
  poly(ctx, [project(a, 0, za), project(b, 0, zb), project(b, 0, zb + th), project(a, 0, za + th)], color)
}

function barX(ctx: CanvasRenderingContext2D, a: number, za: number, b: number, zb: number, th: number, color: string): void {
  poly(ctx, [project(0, a, za), project(0, b, zb), project(0, b, zb + th), project(0, a, za + th)], color)
}

/** Fills a triangle on the wall plane gy = 0 or gx = 0. */
function triWall(ctx: CanvasRenderingContext2D, plane: 'y' | 'x', p: Array<[number, number]>, color: string): void {
  const pts = p.map(([u, z]) => (plane === 'y' ? project(u, 0, z) : project(0, u, z)))
  poly(ctx, pts, color)
}

function wallRect(ctx: CanvasRenderingContext2D, plane: 'y' | 'x', a: number, b: number, z0: number, z1: number, color: string): void {
  if (plane === 'y') fillWallY(ctx, 0, a, b, z0, z1, color)
  else fillWallX(ctx, 0, a, b, z0, z1, color)
}

/** Mixes two #rrggbb colours (t = 0 gives a, 1 gives b). */
function mix(a: string, b: string, t: number): string {
  const x = parseInt(a.slice(1), 16)
  const y = parseInt(b.slice(1), 16)
  const c = (s: number) => Math.round(((x >> s) & 255) * (1 - t) + ((y >> s) & 255) * t)
  return `#${((1 << 24) | (c(16) << 16) | (c(8) << 8) | c(0)).toString(16).slice(1)}`
}

/** A line of tiles along a wall: runs fn for every wall-unit step. */
function eachY(from: number, to: number, step: number, fn: (a: number, b: number, i: number) => void): void {
  let i = 0
  for (let a = from; a < to - 1e-6; a += step) fn(a, Math.min(a + step, to), i++)
}

const FLOOR_LEN_Y = GRID_W
const FLOOR_LEN_X = GRID_H

// --- cyberpunk -------------------------------------------------------------------------------

const NEON = { pink: '#ff2bd6', cyan: '#27e8ff', yellow: '#fcee0a', violet: '#b04aff' }

function cyberWalls(ctx: CanvasRenderingContext2D): void {
  const seam = '#1a1238'
  eachY(0, FLOOR_LEN_Y, 1.25, (a) => wallRect(ctx, 'y', a, a + 0.04, 5, 33, seam))
  eachY(0, FLOOR_LEN_X, 1.25, (a) => wallRect(ctx, 'x', a, a + 0.04, 5, 33, seam))
  // Neon strips near the top and above the baseboard.
  wallRect(ctx, 'y', 0, FLOOR_LEN_Y, 34, 35, NEON.pink)
  wallRect(ctx, 'x', 0, FLOOR_LEN_X, 34, 35, NEON.cyan)
  wallRect(ctx, 'y', 0, FLOOR_LEN_Y, 5.5, 6.3, shade(NEON.cyan, 0.55))
  wallRect(ctx, 'x', 0, FLOOR_LEN_X, 5.5, 6.3, shade(NEON.pink, 0.55))
}

function cyberWindowY(ctx: CanvasRenderingContext2D, a: number, b: number): void {
  wallRect(ctx, 'y', a, b, 16, 35, NEON.violet)
  wallRect(ctx, 'y', a + 0.1, b - 0.1, 17.4, 33.6, '#0c0a22')
  // A skyline of lit towers.
  const r = rng(Math.floor(a * 10))
  for (let u = a + 0.15; u < b - 0.3; ) {
    const w = 0.22 + r() * 0.25
    const h = 20 + r() * 11
    wallRect(ctx, 'y', u, Math.min(u + w, b - 0.12), 17.4, h, '#1a1640')
    for (let z = 19; z < h - 1; z += 2.5) if (r() > 0.45) wallRect(ctx, 'y', u + 0.05, u + 0.1, z, z + 1, r() > 0.5 ? NEON.cyan : NEON.yellow)
    u += w + 0.05
  }
  wallRect(ctx, 'y', a + 0.1, b - 0.1, 32.2, 33.6, '#2a1050')
}

function cyberWindowX(ctx: CanvasRenderingContext2D, a: number, b: number): void {
  wallRect(ctx, 'x', a, b, 16, 35, NEON.violet)
  wallRect(ctx, 'x', a + 0.1, b - 0.1, 17.4, 33.6, '#0a0820')
  const r = rng(Math.floor(a * 10) + 3)
  for (let u = a + 0.15; u < b - 0.3; ) {
    const w = 0.22 + r() * 0.25
    const h = 20 + r() * 11
    wallRect(ctx, 'x', u, Math.min(u + w, b - 0.12), 17.4, h, '#16123a')
    for (let z = 19; z < h - 1; z += 2.5) if (r() > 0.5) wallRect(ctx, 'x', u + 0.05, u + 0.1, z, z + 1, r() > 0.5 ? NEON.pink : NEON.cyan)
    u += w + 0.05
  }
}

function cyberPoster(plane: 'y' | 'x') {
  return (ctx: CanvasRenderingContext2D, a: number, b: number, color: string): void => {
    wallRect(ctx, plane, a, b, 15, 31, '#0b0a1c')
    const glow = plane === 'y' ? NEON.pink : NEON.cyan
    // A neon ring round a bolt.
    wallRect(ctx, plane, a + 0.1, b - 0.1, 16.2, 16.9, glow)
    wallRect(ctx, plane, a + 0.1, b - 0.1, 29.3, 30, glow)
    wallRect(ctx, plane, a + 0.1, a + 0.2, 16.2, 30, glow)
    wallRect(ctx, plane, b - 0.2, b - 0.1, 16.2, 30, glow)
    const m = (a + b) / 2
    wallRect(ctx, plane, m - 0.12, m + 0.12, 20, 27, color)
    wallRect(ctx, plane, m - 0.3, m + 0.05, 22.5, 23.5, NEON.yellow)
  }
}

function cyberRack(ctx: CanvasRenderingContext2D, gx: number, gy: number): boolean {
  drawBox(ctx, gx, gy, 0, 0.9, 1.1, 36, palette('#1b1830'))
  const X = gx + 0.9
  const r = rng(Math.floor(gy * 17) + 5)
  fillWallX(ctx, X, gy + 0.05, gy + 0.08, 1, 35, NEON.cyan)
  fillWallX(ctx, X, gy + 1.02, gy + 1.05, 1, 35, NEON.pink)
  for (let i = 0; i < 6; i++) {
    const z0 = 3 + i * 5.3
    fillWallX(ctx, X, gy + 0.12, gy + 1.0, z0, z0 + 4.2, '#0a0914')
    for (let k = 0; k < 4; k++) {
      const col = [NEON.cyan, NEON.pink, NEON.yellow, '#39ff9f'][Math.floor(r() * 4)]
      fillWallX(ctx, X, gy + 0.18 + k * 0.1, gy + 0.24 + k * 0.1, z0 + 2.6, z0 + 3.4, col)
    }
    fillWallX(ctx, X, gy + 0.62, gy + 0.95, z0 + 1.6, z0 + 2.2, '#2b2850')
  }
  return true
}

function cyberBookshelf(ctx: CanvasRenderingContext2D, gx: number, gy: number, d: number): boolean {
  // A taller server stack where the bookshelf would stand.
  drawBox(ctx, gx, gy, 0, 0.8, d, 32, palette('#1b1830'))
  const X = gx + 0.8
  const r = rng(Math.floor(gy * 10) + 11)
  for (let s = 0; s < 6; s++) {
    const z0 = 2 + s * 5
    fillWallX(ctx, X, gy + 0.1, gy + d - 0.1, z0, z0 + 4, '#0a0914')
    for (let k = 0; k < 5; k++) {
      const col = [NEON.cyan, NEON.pink, NEON.yellow, '#39ff9f'][Math.floor(r() * 4)]
      fillWallX(ctx, X, gy + 0.2 + k * 0.12, gy + 0.27 + k * 0.12, z0 + 1.4, z0 + 2.4, col)
    }
    fillWallX(ctx, X, gy + d - 0.8, gy + d - 0.2, z0 + 1.4, z0 + 2.2, '#2b2850')
  }
  return true
}

function cyberFloor(ctx: CanvasRenderingContext2D, gx: number, gy: number, room: RoomId, base: string): boolean {
  fillFloorRect(ctx, gx, gy, 1, 1, base)
  const neon = room === 'dev' ? NEON.pink : room === 'meeting' ? NEON.cyan : room === 'server' ? NEON.yellow : room === 'lounge' ? NEON.violet : '#19c6a0'
  const line = mix(base, neon, 0.38)
  fillFloorRect(ctx, gx, gy, 1, 0.045, line)
  fillFloorRect(ctx, gx, gy, 0.045, 1, line)
  if ((gx * 7 + gy * 13) % 9 === 0) fillFloorRect(ctx, gx + 0.2, gy + 0.85, 0.6, 0.06, mix(base, neon, 0.75))
  return true
}

const cyberpunk: Motif = {
  floorTile: cyberFloor,
  rugs: (ctx) => {
    // A neon-edged mat instead of the rugs.
    fillFloorRect(ctx, 7.0, 9.9, 4.2, 2.8, NEON.violet)
    fillFloorRect(ctx, 7.1, 10.0, 4.0, 2.6, '#150f2c')
    fillFloorRect(ctx, 12.4, 1.5, 6.6, 4.8, NEON.cyan)
    fillFloorRect(ctx, 12.5, 1.6, 6.4, 4.6, '#0d1a2c')
    fillFloorRect(ctx, 2.0, 8.2, 0.35, 5.8, '#2b303d')
    fillFloorRect(ctx, 3.85, 0.2, 0.7, 7.6, '#2a1c4a')
    return true
  },
  walls: cyberWalls,
  windowY: cyberWindowY,
  windowX: cyberWindowX,
  posterY: cyberPoster('y'),
  posterX: cyberPoster('x'),
  bookshelf: cyberBookshelf,
  rack: cyberRack
}

// --- elven hall ------------------------------------------------------------------------------

function torchY(ctx: CanvasRenderingContext2D, u: number): void {
  wallRect(ctx, 'y', u - 0.04, u + 0.04, 18, 24, '#4a2f18')
  wallRect(ctx, 'y', u - 0.1, u + 0.1, 24, 26, '#2c1a0c')
  wallRect(ctx, 'y', u - 0.08, u + 0.08, 26, 29, '#ff9a2e')
  wallRect(ctx, 'y', u - 0.04, u + 0.04, 27.5, 31, '#ffd36b')
}

function torchX(ctx: CanvasRenderingContext2D, u: number): void {
  wallRect(ctx, 'x', u - 0.04, u + 0.04, 18, 24, '#4a2f18')
  wallRect(ctx, 'x', u - 0.1, u + 0.1, 24, 26, '#2c1a0c')
  wallRect(ctx, 'x', u - 0.08, u + 0.08, 26, 29, '#ff9a2e')
  wallRect(ctx, 'x', u - 0.04, u + 0.04, 27.5, 31, '#ffd36b')
}

function stoneWalls(ctx: CanvasRenderingContext2D, wallBase: string): void {
  const mortar = shade(wallBase, 0.62)
  const light = shade(wallBase, 1.12)
  for (const plane of ['y', 'x'] as const) {
    const len = plane === 'y' ? FLOOR_LEN_Y : FLOOR_LEN_X
    const r = rng(plane === 'y' ? 4 : 9)
    for (let z = 6, row = 0; z < 33; z += 5.5, row++) {
      wallRect(ctx, plane, 0, len, z, z + 0.7, mortar)
      for (let u = (row % 2) * 0.6; u < len; u += 1.2) {
        wallRect(ctx, plane, u, u + 0.05, z, z + 5.5, mortar)
        if (r() > 0.6) wallRect(ctx, plane, u + 0.15, u + 0.9, z + 3.6, z + 4.8, light)
      }
    }
  }
  // Timber beam along the top and a lower rail.
  wallRect(ctx, 'y', 0, FLOOR_LEN_Y, 33, 36, '#6b4423')
  wallRect(ctx, 'y', 0, FLOOR_LEN_Y, 36, 37, '#8a5a2e')
  wallRect(ctx, 'x', 0, FLOOR_LEN_X, 33, 36, '#563619')
  wallRect(ctx, 'x', 0, FLOOR_LEN_X, 36, 37, '#6e4723')
  for (let u = 0.6; u < FLOOR_LEN_Y; u += 3) wallRect(ctx, 'y', u, u + 0.25, 5, 33, '#6b4423')
  for (let u = 0.6; u < FLOOR_LEN_X; u += 3) wallRect(ctx, 'x', u, u + 0.25, 5, 33, '#563619')
  for (const u of [3.6, 10.3, 16.2]) torchY(ctx, u)
  for (const u of [3.0, 14.6]) torchX(ctx, u)
}

function elfWindowY(ctx: CanvasRenderingContext2D, a: number, b: number): void {
  // An arched, leaded window onto a green dusk.
  wallRect(ctx, 'y', a, b, 16, 32, '#5a3d20')
  wallRect(ctx, 'y', a + 0.1, b - 0.1, 17.4, 29, '#7fb7d8')
  wallRect(ctx, 'y', a + 0.1, b - 0.1, 17.4, 21, '#4f8f5a')
  const m = (a + b) / 2
  triWall(ctx, 'y', [[a + 0.1, 29], [b - 0.1, 29], [m, 32.5]], '#7fb7d8')
  wallRect(ctx, 'y', m - 0.04, m + 0.04, 17.4, 31, '#5a3d20')
  wallRect(ctx, 'y', a + 0.1, b - 0.1, 23.2, 23.8, '#5a3d20')
}

function elfWindowX(ctx: CanvasRenderingContext2D, a: number, b: number): void {
  wallRect(ctx, 'x', a, b, 16, 32, '#46301a')
  wallRect(ctx, 'x', a + 0.1, b - 0.1, 17.4, 29, '#6aa3c4')
  wallRect(ctx, 'x', a + 0.1, b - 0.1, 17.4, 21, '#3f7a4a')
  const m = (a + b) / 2
  triWall(ctx, 'x', [[a + 0.1, 29], [b - 0.1, 29], [m, 32.5]], '#6aa3c4')
  wallRect(ctx, 'x', m - 0.04, m + 0.04, 17.4, 31, '#46301a')
}

function elfBanner(plane: 'y' | 'x') {
  return (ctx: CanvasRenderingContext2D, a: number, b: number, color: string): void => {
    wallRect(ctx, plane, a, b, 14, 33, '#d9a441')
    wallRect(ctx, plane, a + 0.08, b - 0.08, 15.5, 31.5, plane === 'y' ? '#2f6b4a' : '#7a2d2d')
    const m = (a + b) / 2
    wallRect(ctx, plane, m - 0.12, m + 0.12, 21, 28, '#d9a441')
    wallRect(ctx, plane, m - 0.3, m + 0.3, 24, 24.7, '#d9a441')
    triWall(ctx, plane, [[a + 0.08, 15.5], [b - 0.08, 15.5], [m, 12]], plane === 'y' ? '#2f6b4a' : '#7a2d2d')
    void color
  }
}

function elfFloor(ctx: CanvasRenderingContext2D, gx: number, gy: number, room: RoomId, base: string): boolean {
  fillFloorRect(ctx, gx, gy, 1, 1, base)
  const r = rng(gx * 31 + gy * 17 + 3)
  const mortar = shade(base, 0.7)
  const split = 0.3 + r() * 0.4
  fillFloorRect(ctx, gx, gy, 1, 0.04, mortar)
  fillFloorRect(ctx, gx, gy, 0.04, 1, mortar)
  fillFloorRect(ctx, gx + split, gy, 0.035, 0.5, mortar)
  fillFloorRect(ctx, gx + (1 - split), gy + 0.5, 0.035, 0.5, mortar)
  fillFloorRect(ctx, gx, gy + 0.5, 1, 0.035, mortar)
  if (r() > 0.55) fillFloorRect(ctx, gx + 0.15, gy + 0.12, 0.3, 0.14, shade(base, 1.1))
  void room
  return true
}

function elfBookshelf(ctx: CanvasRenderingContext2D, gx: number, gy: number, d: number): boolean {
  // Timber shelves of scrolls and tomes.
  drawBox(ctx, gx, gy, 0, 0.8, d, 32, palette('#5a3a1c'))
  const X = gx + 0.8
  const r = rng(Math.floor(gy * 10) + 21)
  const cols = ['#7a2d2d', '#d9a441', '#2f6b4a', '#e8dcc0', '#3d4f7a']
  for (let s = 0; s < 3; s++) {
    const z0 = 2.5 + s * 9.5
    fillWallX(ctx, X, gy + 0.1, gy + d - 0.1, z0, z0 + 8.5, '#2e1c0e')
    let p = gy + 0.14
    while (p < gy + d - 0.3) {
      const bw = 0.1 + r() * 0.14
      const bh = 5 + r() * 3
      const scroll = r() > 0.7
      fillWallX(ctx, X, p, p + bw, z0 + 0.4, z0 + 0.4 + (scroll ? 4 : bh), scroll ? '#e8dcc0' : cols[Math.floor(r() * cols.length)])
      p += bw + 0.02
    }
  }
  return true
}

function elfRack(ctx: CanvasRenderingContext2D, gx: number, gy: number): boolean {
  // A stone pillar of runes instead of a rack; the runes glow blue-green.
  drawBox(ctx, gx, gy, 0, 0.9, 1.1, 36, palette('#6f6d64'))
  const X = gx + 0.9
  const r = rng(Math.floor(gy * 17) + 9)
  for (let i = 0; i < 6; i++) {
    const z0 = 3 + i * 5.3
    fillWallX(ctx, X, gy + 0.1, gy + 1.0, z0 + 4.3, z0 + 4.6, '#4a483f')
    for (let k = 0; k < 3; k++) {
      if (r() > 0.25) fillWallX(ctx, X, gy + 0.2 + k * 0.28, gy + 0.3 + k * 0.28, z0 + 1, z0 + 3.4, '#7fe8d0')
    }
  }
  return true
}

const fantasy: Motif = {
  floorTile: elfFloor,
  rugs: (ctx) => {
    // A woven rug in the lounge and a green runner.
    fillFloorRect(ctx, 7.0, 9.9, 4.2, 2.8, '#7a2d2d')
    fillFloorRect(ctx, 7.2, 10.1, 3.8, 2.4, '#d9a441')
    fillFloorRect(ctx, 7.35, 10.25, 3.5, 2.1, '#2f6b4a')
    fillFloorRect(ctx, 12.4, 1.5, 6.6, 4.8, '#5b3a22')
    fillFloorRect(ctx, 12.6, 1.7, 6.2, 4.4, '#7a2d2d')
    fillFloorRect(ctx, 12.9, 2.0, 5.6, 3.8, '#2f6b4a')
    fillFloorRect(ctx, 2.0, 8.2, 0.35, 5.8, '#4a483f')
    fillFloorRect(ctx, 3.85, 0.2, 0.7, 7.6, '#7a2d2d')
    fillFloorRect(ctx, 3.95, 0.2, 0.08, 7.6, '#d9a441')
    fillFloorRect(ctx, 4.37, 0.2, 0.08, 7.6, '#d9a441')
    return true
  },
  walls: (ctx) => stoneWalls(ctx, '#8f8978'),
  windowY: elfWindowY,
  windowX: elfWindowX,
  posterY: elfBanner('y'),
  posterX: elfBanner('x'),
  bookshelf: elfBookshelf,
  rack: elfRack
}

// --- greek agora -----------------------------------------------------------------------------

function greekFrieze(ctx: CanvasRenderingContext2D, plane: 'y' | 'x', len: number): void {
  const key = '#2f5d8a'
  wallRect(ctx, plane, 0, len, 32.5, 33, key)
  wallRect(ctx, plane, 0, len, 36.5, 37, key)
  for (let u = 0.1; u < len - 0.4; u += 0.6) {
    // A meander: an L-shaped hook, repeated.
    wallRect(ctx, plane, u, u + 0.4, 34, 34.7, key)
    wallRect(ctx, plane, u, u + 0.1, 34, 36.2, key)
    wallRect(ctx, plane, u, u + 0.4, 35.6, 36.2, key)
    wallRect(ctx, plane, u + 0.3, u + 0.4, 34.9, 36.2, key)
  }
}

function greekWalls(ctx: CanvasRenderingContext2D): void {
  const vein = '#d4cdbc'
  const r = rng(11)
  for (const plane of ['y', 'x'] as const) {
    const len = plane === 'y' ? FLOOR_LEN_Y : FLOOR_LEN_X
    for (let u = 0; u < len; u += 1.5) wallRect(ctx, plane, u, u + 0.03, 5, 32, vein)
    for (let k = 0; k < 14; k++) {
      const u = r() * len
      barOnPlane(ctx, plane, u, 6 + r() * 24, u + 0.5 + r() * 0.5, 7 + r() * 24, '#cfc7b4')
    }
    greekFrieze(ctx, plane, len)
  }
  // Pilasters between the openings.
  for (const u of [0.1, 5.4, 10.4, 14.9, 19.8]) pilaster(ctx, 'y', u)
  for (const u of [0.1, 7.9, 13.9]) pilaster(ctx, 'x', u)
}

function barOnPlane(ctx: CanvasRenderingContext2D, plane: 'y' | 'x', a: number, za: number, b: number, zb: number, color: string): void {
  if (plane === 'y') barY(ctx, a, za, b, zb, 0.5, color)
  else barX(ctx, a, za, b, zb, 0.5, color)
}

function pilaster(ctx: CanvasRenderingContext2D, plane: 'y' | 'x', u: number): void {
  wallRect(ctx, plane, u, u + 0.4, 5, 7, '#cfc7b4')
  wallRect(ctx, plane, u + 0.04, u + 0.36, 7, 31, '#f5f0e4')
  wallRect(ctx, plane, u + 0.12, u + 0.15, 7, 31, '#d9d2c0')
  wallRect(ctx, plane, u + 0.25, u + 0.28, 7, 31, '#d9d2c0')
  wallRect(ctx, plane, u - 0.02, u + 0.42, 31, 32.4, '#cfc7b4')
}

function greekWindowY(ctx: CanvasRenderingContext2D, a: number, b: number): void {
  // An open arch onto the sea.
  wallRect(ctx, 'y', a, b, 12, 32, '#cfc7b4')
  wallRect(ctx, 'y', a + 0.1, b - 0.1, 13.4, 29, '#7fc6ea')
  wallRect(ctx, 'y', a + 0.1, b - 0.1, 13.4, 19, '#2f8fc4')
  wallRect(ctx, 'y', a + 0.1, b - 0.1, 19, 19.6, '#e8f6ff')
  triWall(ctx, 'y', [[a + 0.1, 19.6], [a + 0.9, 24], [a + 1.4, 19.6]], '#9fb07a')
  const m = (a + b) / 2
  triWall(ctx, 'y', [[a + 0.1, 29], [b - 0.1, 29], [m, 31.8]], '#7fc6ea')
}

function greekWindowX(ctx: CanvasRenderingContext2D, a: number, b: number): void {
  wallRect(ctx, 'x', a, b, 12, 32, '#b9b19e')
  wallRect(ctx, 'x', a + 0.1, b - 0.1, 13.4, 29, '#6fb6da')
  wallRect(ctx, 'x', a + 0.1, b - 0.1, 13.4, 19, '#2a7fb0')
  wallRect(ctx, 'x', a + 0.1, b - 0.1, 19, 19.6, '#dcefff')
  const m = (a + b) / 2
  triWall(ctx, 'x', [[a + 0.1, 29], [b - 0.1, 29], [m, 31.8]], '#6fb6da')
}

function greekFresco(plane: 'y' | 'x') {
  return (ctx: CanvasRenderingContext2D, a: number, b: number, color: string): void => {
    wallRect(ctx, plane, a, b, 14, 31, '#b5532f')
    wallRect(ctx, plane, a + 0.1, b - 0.1, 15.4, 29.6, '#e8c38a')
    wallRect(ctx, plane, a + 0.1, b - 0.1, 15.4, 16.6, '#b5532f')
    wallRect(ctx, plane, a + 0.1, b - 0.1, 28.4, 29.6, '#b5532f')
    const m = (a + b) / 2
    // A figure with a pot.
    wallRect(ctx, plane, m - 0.1, m + 0.1, 17, 23, '#2b2018')
    wallRect(ctx, plane, m - 0.08, m + 0.08, 23, 25.5, '#8a5a3a')
    wallRect(ctx, plane, m + 0.15, m + 0.4, 17.5, 21, '#b5532f')
    void color
  }
}

function greekFloor(ctx: CanvasRenderingContext2D, gx: number, gy: number, room: RoomId, base: string): boolean {
  fillFloorRect(ctx, gx, gy, 1, 1, base)
  const edge = shade(base, 0.86)
  fillFloorRect(ctx, gx, gy, 1, 0.035, edge)
  fillFloorRect(ctx, gx, gy, 0.035, 1, edge)
  const r = rng(gx * 19 + gy * 7 + 2)
  if (r() > 0.6) barFloor(ctx, gx + 0.1 + r() * 0.3, gy + 0.2 + r() * 0.4, shade(base, 0.9))
  void room
  return true
}

function barFloor(ctx: CanvasRenderingContext2D, gx: number, gy: number, color: string): void {
  fillFloorRect(ctx, gx, gy, 0.4, 0.04, color)
  fillFloorRect(ctx, gx + 0.3, gy, 0.04, 0.2, color)
}

function greekBookshelf(ctx: CanvasRenderingContext2D, gx: number, gy: number, d: number): boolean {
  // Cubbies of scrolls.
  drawBox(ctx, gx, gy, 0, 0.8, d, 32, palette('#a0703c'))
  const X = gx + 0.8
  const r = rng(Math.floor(gy * 10) + 31)
  const rows = 4
  const cols = Math.max(2, Math.floor(d / 0.55))
  const cw = (d - 0.2) / cols
  for (let i = 0; i < rows; i++) {
    for (let k = 0; k < cols; k++) {
      const z0 = 2 + i * 7.2
      const a = gy + 0.1 + k * cw
      fillWallX(ctx, X, a + 0.04, a + cw - 0.04, z0, z0 + 6, '#4a2f18')
      const n = 1 + Math.floor(r() * 3)
      for (let s = 0; s < n; s++) fillWallX(ctx, X, a + 0.08 + s * 0.12, a + 0.15 + s * 0.12, z0 + 0.5, z0 + 0.5 + 3.5 + r() * 1.5, '#f0e6c8')
    }
  }
  return true
}

function olive(ctx: CanvasRenderingContext2D, gx: number, gy: number): boolean {
  // A terracotta pot with a thin trunk and a grey-green crown.
  drawBox(ctx, gx, gy, 0, 0.6, 0.6, 4.5, palette('#b5653a'))
  drawBox(ctx, gx + 0.22, gy + 0.22, 4.5, 0.16, 0.16, 8, palette('#6b4a2b'))
  drawBox(ctx, gx - 0.15, gy - 0.15, 12, 0.9, 0.9, 5, palette('#7f9a52'))
  drawBox(ctx, gx + 0.0, gy + 0.0, 17, 0.6, 0.6, 3.5, palette('#a3bd6a'))
  return true
}

const greek: Motif = {
  floorTile: greekFloor,
  rugs: (ctx) => {
    // A mosaic square in the lounge and a meander band in the meeting room.
    fillFloorRect(ctx, 7.0, 9.9, 4.2, 2.8, '#2f5d8a')
    fillFloorRect(ctx, 7.15, 10.05, 3.9, 2.5, '#efe3c6')
    fillFloorRect(ctx, 7.4, 10.3, 3.4, 2.0, '#b5532f')
    fillFloorRect(ctx, 7.55, 10.45, 3.1, 1.7, '#efe3c6')
    fillFloorRect(ctx, 8.4, 11.0, 1.3, 0.6, '#2f5d8a')
    fillFloorRect(ctx, 12.4, 1.5, 6.6, 4.8, '#2f5d8a')
    fillFloorRect(ctx, 12.55, 1.65, 6.3, 4.5, '#efe3c6')
    fillFloorRect(ctx, 12.7, 1.8, 6.0, 4.2, '#2f5d8a')
    fillFloorRect(ctx, 12.85, 1.95, 5.7, 3.9, '#efe3c6')
    fillFloorRect(ctx, 2.0, 8.2, 0.35, 5.8, '#8e8a80')
    fillFloorRect(ctx, 3.85, 0.2, 0.7, 7.6, '#2f5d8a')
    return true
  },
  walls: greekWalls,
  windowY: greekWindowY,
  windowX: greekWindowX,
  posterY: greekFresco('y'),
  posterX: greekFresco('x'),
  bookshelf: greekBookshelf,
  plant: olive
}

// --- ski lodge -------------------------------------------------------------------------------

function logWalls(ctx: CanvasRenderingContext2D): void {
  const log = '#a56e3e'
  for (const plane of ['y', 'x'] as const) {
    const len = plane === 'y' ? FLOOR_LEN_Y : FLOOR_LEN_X
    const r = rng(plane === 'y' ? 6 : 12)
    for (let z = 5; z < 37; z += 4) {
      wallRect(ctx, plane, 0, len, z, z + 0.8, shade(log, 0.55))
      wallRect(ctx, plane, 0, len, z + 2.6, z + 3.2, shade(log, 1.18))
      for (let k = 0; k < 3; k++) {
        const u = r() * len
        wallRect(ctx, plane, u, u + 0.4 + r() * 0.5, z + 1.4, z + 1.9, shade(log, 0.8))
      }
    }
  }
  // Log ends at the corner and a plank rail.
  wallRect(ctx, 'y', 0, 0.5, 5, 38, shade(log, 0.7))
}

function lodgeWindowY(ctx: CanvasRenderingContext2D, a: number, b: number): void {
  // A window onto snowy peaks.
  wallRect(ctx, 'y', a, b, 14, 34, '#5a3a1c')
  wallRect(ctx, 'y', a + 0.12, b - 0.12, 15.5, 32.5, '#9fd3f2')
  wallRect(ctx, 'y', a + 0.12, b - 0.12, 15.5, 18, '#e8f2f8')
  const m = (a + b) / 2
  triWall(ctx, 'y', [[a + 0.12, 18], [m - 0.1, 28], [m + 0.5, 18]], '#6a7a92')
  triWall(ctx, 'y', [[a + 0.12, 18], [m - 0.1, 28], [m - 0.3, 25]], '#cfe3f0')
  triWall(ctx, 'y', [[m - 0.1, 18], [b - 0.3, 25], [b - 0.12, 18]], '#7d8da6')
  triWall(ctx, 'y', [[m - 0.1, 18], [b - 0.3, 25], [b - 0.5, 22]], '#d8e8f2')
  wallRect(ctx, 'y', m - 0.05, m + 0.05, 15.5, 32.5, '#5a3a1c')
  wallRect(ctx, 'y', a + 0.12, b - 0.12, 24.4, 25.2, '#5a3a1c')
}

function lodgeWindowX(ctx: CanvasRenderingContext2D, a: number, b: number): void {
  wallRect(ctx, 'x', a, b, 14, 34, '#4a2f18')
  wallRect(ctx, 'x', a + 0.12, b - 0.12, 15.5, 32.5, '#8cc3e4')
  wallRect(ctx, 'x', a + 0.12, b - 0.12, 15.5, 18, '#dce9f2')
  const m = (a + b) / 2
  triWall(ctx, 'x', [[a + 0.12, 18], [m, 28], [b - 0.12, 18]], '#6a7a92')
  triWall(ctx, 'x', [[a + 0.12, 18], [m, 28], [m - 0.25, 24]], '#cfe3f0')
  wallRect(ctx, 'x', m - 0.05, m + 0.05, 15.5, 32.5, '#4a2f18')
}

function skis(plane: 'y' | 'x') {
  return (ctx: CanvasRenderingContext2D, a: number, b: number, color: string): void => {
    // Crossed skis on a plank.
    wallRect(ctx, plane, a, b, 15, 31, '#5a3a1c')
    wallRect(ctx, plane, a + 0.08, b - 0.08, 16.4, 29.6, '#7b5028')
    const draw = plane === 'y' ? barY : barX
    draw(ctx, a + 0.15, 17, b - 0.35, 27.5, 1.3, color)
    draw(ctx, a + 0.15, 27.5, b - 0.35, 17, 1.3, '#2b6a8a')
    wallRect(ctx, plane, (a + b) / 2 - 0.12, (a + b) / 2 + 0.12, 21.6, 23.2, '#e8d9b0')
  }
}

function lodgeFloor(ctx: CanvasRenderingContext2D, gx: number, gy: number, room: RoomId, base: string): boolean {
  fillFloorRect(ctx, gx, gy, 1, 1, base)
  const seam = shade(base, 0.78)
  // Planks along gx; two per tile with staggered joints.
  fillFloorRect(ctx, gx, gy, 1, 0.035, seam)
  fillFloorRect(ctx, gx, gy + 0.5, 1, 0.035, seam)
  const j = (gx * 5 + gy * 3) % 2 === 0 ? 0.35 : 0.7
  fillFloorRect(ctx, gx + j, gy, 0.035, 0.5, seam)
  fillFloorRect(ctx, gx + 1 - j, gy + 0.5, 0.035, 0.5, seam)
  if (room === 'server' || room === 'pantry') {
    // Stone slabs in the service rooms.
    fillFloorRect(ctx, gx, gy, 1, 1, base)
    fillFloorRect(ctx, gx, gy, 1, 0.04, shade(base, 0.8))
    fillFloorRect(ctx, gx, gy, 0.04, 1, shade(base, 0.8))
  }
  return true
}

function fireplace(ctx: CanvasRenderingContext2D, gx: number, gy: number, d: number): boolean {
  // A stone chimney breast with a fire, where the bookshelf would stand.
  drawBox(ctx, gx, gy, 0, 0.8, d, 36, palette('#7a7d86'))
  const X = gx + 0.8
  const m = gy + d / 2
  const r = rng(Math.floor(gy * 10) + 41)
  for (let z = 3; z < 34; z += 4.4) {
    fillWallX(ctx, X, gy + 0.05, gy + d - 0.05, z, z + 0.3, '#565963')
    for (let u = gy + ((z * 7) % 5) * 0.12; u < gy + d; u += 0.55) fillWallX(ctx, X, u, u + 0.04, z, z + 4.4, '#565963')
  }
  fillWallX(ctx, X, m - 0.7, m + 0.7, 2, 14, '#1a1410')
  fillWallX(ctx, X, m - 0.78, m - 0.7, 2, 15, '#4a3a2a')
  fillWallX(ctx, X, m + 0.7, m + 0.78, 2, 15, '#4a3a2a')
  fillWallX(ctx, X, m - 0.78, m + 0.78, 14, 15.4, '#4a3a2a')
  fillWallX(ctx, X, m - 0.5, m + 0.5, 2, 4.2, '#ff7a2e')
  fillWallX(ctx, X, m - 0.35, m + 0.35, 3.5, 7.6, '#ffb347')
  fillWallX(ctx, X, m - 0.15 + (r() - 0.5) * 0.2, m + 0.15, 6.5, 10, '#ffe08a')
  fillWallX(ctx, X, m - 0.45, m + 0.45, 2, 2.7, '#5a3a1c')
  return true
}

function pine(ctx: CanvasRenderingContext2D, gx: number, gy: number): boolean {
  // A pot with a stack of snowy tiers.
  drawBox(ctx, gx, gy, 0, 0.6, 0.6, 4.5, palette('#6b4a2b'))
  const tiers: Array<[number, number, number]> = [
    [4.5, 0.9, 4],
    [8.5, 0.72, 4],
    [12.5, 0.52, 4],
    [16.5, 0.3, 3.5]
  ]
  tiers.forEach(([z, w, h], i) => {
    const off = (0.6 - w) / 2
    drawBox(ctx, gx + off, gy + off, z, w, w, h, palette(i === 3 ? '#e8f2f8' : '#2f6b45'))
  })
  return true
}

const lodge: Motif = {
  floorTile: lodgeFloor,
  rugs: (ctx) => {
    // A plaid rug by the fire.
    fillFloorRect(ctx, 7.0, 9.9, 4.2, 2.8, '#a8322e')
    for (let i = 0; i < 4; i++) fillFloorRect(ctx, 7.0 + i * 1.05, 9.9, 0.3, 2.8, '#7a2220')
    for (let i = 0; i < 3; i++) fillFloorRect(ctx, 7.0, 9.9 + i * 0.93, 4.2, 0.25, '#e8d9b0')
    fillFloorRect(ctx, 12.4, 1.5, 6.6, 4.8, '#2f5a46')
    fillFloorRect(ctx, 12.6, 1.7, 6.2, 4.4, '#3f7a5e')
    fillFloorRect(ctx, 2.0, 8.2, 0.35, 5.8, '#44464d')
    fillFloorRect(ctx, 3.85, 0.2, 0.7, 7.6, '#a8322e')
    return true
  },
  walls: logWalls,
  windowY: lodgeWindowY,
  windowX: lodgeWindowX,
  posterY: skis('y'),
  posterX: skis('x'),
  bookshelf: fireplace,
  plant: pine
}

// --- registry --------------------------------------------------------------------------------

tos.ambient = () => trekAmbient('tos')
tng.ambient = () => trekAmbient('tng')
xmas.ambient = () => festiveAmbient('xmas')
batman.ambient = () => festiveAmbient('batman')
wallstreet.ambient = wallstreetAmbient

const MOTIFS: Record<MotifId, Motif> = { cyberpunk, fantasy, greek, lodge, tos, tng, xmas, batman, wallstreet }

export function motifFor(id: string | null | undefined): Motif | null {
  return id && id in MOTIFS ? MOTIFS[id as MotifId] : null
}
