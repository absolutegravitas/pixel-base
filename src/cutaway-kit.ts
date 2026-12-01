// Shared pieces of the cutaway views (types, iso helpers, the section-block helpers).
// Cutaway views: instead of the five-room deck you see the whole place in section, with the crew standing in
// their rooms. Star Trek (both themes) shows the Enterprise sliced down its length so you see the saucer,
// neck, engineering hull, nacelles and the decks inside; Batman shows Wayne Manor above the Batcave;
// Xmas shows Santa's workshop at the North Pole; Wall Street shows a trading tower and the street bull.
// All procedural, drawn with the same iso primitives as the office, onto a canvas the size of the office
// bitmap so the camera (fit, zoom, pan) works unchanged.

import { RES, drawBox, fillFloorRect, fillWallX, fillWallY, palette, project, rng, shade } from './gfx'
import type { Pt } from './gfx'
import type { RoomId } from './rooms'

export interface Bounds {
  minX: number
  minY: number
  width: number
  height: number
}

export interface Cutaway {
  /** Short name of the view for the toggle button. */
  label: string
  canvas: HTMLCanvasElement
  /** Where characters stand in each room (feet, office bitmap pixels). */
  anchors: Record<RoomId, Pt[]>
  /** Where each room's name plate floats. */
  plates: Record<RoomId, Pt>
  /** Size of a character in this view (1 = the same as on the deck). */
  scale: number
  /** Optional landmarks for ambient events: the bridge viewscreen, on the plane gy = `gy` (grid units, z in pixels). */
  features?: {
    screen?: { gx0: number; gx1: number; gy: number; z0: number; z1: number }
    /** Where the sky is, in bitmap pixels, so full-scene tints (strobes, flashes) can spare it. */
    sky?: { x: number; y: number; w: number; h: number }
    /** Where a beacon or signal sits (the Bat-signal on the manor roof, say), bitmap pixels. */
    signal?: Pt
    /** Routes visitors can walk, as bitmap-pixel polylines on floors that exist in this scene. */
    walkways?: Pt[][]
    /** Affine map of the ambient trading-floor grid (gx 0..11, gy 0..8) onto a real floor: p = o + gx/11 * ex + gy/8 * ey. */
    floor?: { o: Pt; ex: Pt; ey: Pt }
    /** Price boards (convex quads, bitmap pixels) that crash and bubble events tint red or green. */
    boards?: Pt[][]
  }
}

export type Ctx = CanvasRenderingContext2D

export const LABELS: Record<string, string> = { tos: 'SHIP', tng: 'SHIP', batman: 'CAVE', xmas: 'POLE', wallstreet: 'TOWER' }

/** Which themes have a cutaway, and what its button is called. */
export function cutawayLabel(themeId: string): string | null {
  return LABELS[themeId] ?? null
}

// --- helpers ---------------------------------------------------------------------------------------

export const Y = (c: Ctx, at: number, a: number, b: number, z0: number, z1: number, color: string): void => fillWallY(c, at, a, b, z0, z1, color)
export const X = (c: Ctx, at: number, a: number, b: number, z0: number, z1: number, color: string): void => fillWallX(c, at, a, b, z0, z1, color)

export function makeCanvas(o: Bounds): { canvas: HTMLCanvasElement; ctx: Ctx } {
  const canvas = document.createElement('canvas')
  canvas.width = o.width * RES
  canvas.height = o.height * RES
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('2D canvas is not available')
  ctx.imageSmoothingEnabled = false
  ctx.scale(RES, RES)
  ctx.translate(-o.minX, -o.minY)
  return { canvas, ctx }
}


export class Marks {
  anchors: Record<RoomId, Pt[]> = { dev: [], meeting: [], server: [], lounge: [], pantry: [] }
  plates = {} as Record<RoomId, Pt>
  constructor(private readonly o: Bounds) {}
  private at(p: Pt): Pt {
    return { x: p.x - this.o.minX, y: p.y - this.o.minY }
  }
  /** A standing place on the plane gy = at (axis 'y') or gx = at (axis 'x'). */
  stand(room: RoomId, axis: 'x' | 'y', at: number, u: number, z: number): void {
    this.anchors[room].push(this.at(axis === 'y' ? project(u, at, z) : project(at, u, z)))
  }
  /** A standing place on a floor at height z. */
  floor(room: RoomId, gx: number, gy: number, z: number): void {
    this.anchors[room].push(this.at(project(gx, gy, z)))
  }
  plate(room: RoomId, axis: 'x' | 'y', at: number, u: number, z: number): void {
    this.plates[room] = this.at(axis === 'y' ? project(u, at, z) : project(at, u, z))
  }
  platePt(room: RoomId, gx: number, gy: number, z: number): void {
    this.plates[room] = this.at(project(gx, gy, z))
  }
}

export function skyfield(c: Ctx, o: Bounds, top: string, bottom: string, seed: number, stars: number): void {
  const g = c.createLinearGradient(0, o.minY, 0, o.minY + o.height)
  g.addColorStop(0, top)
  g.addColorStop(1, bottom)
  c.fillStyle = g
  c.fillRect(o.minX, o.minY, o.width, o.height)
  const r = rng(seed)
  for (let i = 0; i < stars; i++) {
    c.fillStyle = ['#ffffff', '#cfe4ff', '#fff2c0'][Math.floor(r() * 3)]
    const s = r() > 0.9 ? 1 : 0.5
    c.fillRect(Math.round((o.minX + r() * o.width) * 2) / 2, Math.round((o.minY + r() * o.height) * 2) / 2, s, s)
  }
}

// =============================================================================================
// Section blocks: a cut-away slab with two cross-section faces
// =============================================================================================

export const BW = 20
export const BD = 14

/** Fills the plane's rectangle with a rocky texture. */
export function texture(c: Ctx, axis: 'x' | 'y', at: number, len: number, z0: number, z1: number, base: string, seed: number, spread = 0.3): void {
  const r = rng(seed)
  const f = axis === 'y' ? Y : X
  for (let a = 0; a < len; a += 0.5) {
    for (let z = z0; z < z1; z += 4) {
      f(c, at, a, Math.min(a + 0.5, len), z, Math.min(z + 4, z1), shade(base, 1 - spread / 2 + r() * spread))
    }
  }
}

/** A room cut into a face: back wall, floor strip and a lintel. */
export function cavity(c: Ctx, axis: 'x' | 'y', at: number, a: number, b: number, z0: number, z1: number, wall: string, floor: string): void {
  const f = axis === 'y' ? Y : X
  f(c, at, a - 0.08, b + 0.08, z0 - 0.6, z1 + 0.6, '#14161c') // frame
  f(c, at, a, b, z0, z1, wall)
  f(c, at, a, b, z0, z0 + 1.6, floor)
  f(c, at, a, b, z1 - 0.7, z1, shade(wall, 0.7))
}

export function slab(c: Ctx, side: string, top: string, h: number, edge: string): void {
  drawBox(c, 0, 0, 0, BW, BD, h, palette(side))
  fillFloorRect(c, 0, 0, BW, BD, top, h)
  fillFloorRect(c, 0, BD - 0.15, BW, 0.15, edge, h)
  fillFloorRect(c, BW - 0.15, 0, 0.15, BD, edge, h)
}

export function pine(c: Ctx, gx: number, gy: number, z: number, snow: boolean): void {
  drawBox(c, gx + 0.2, gy + 0.2, z, 0.2, 0.2, 3, palette('#5a3a22'))
  for (const [dz, w, h] of [[2.5, 0.9, 5], [6.5, 0.7, 5], [10.5, 0.5, 5]] as Array<[number, number, number]>) {
    drawBox(c, gx + 0.3 - w / 2, gy + 0.3 - w / 2, z + dz, w, w, h, palette(snow ? '#2a7a4a' : '#2a6a3c'))
    if (snow) drawBox(c, gx + 0.3 - w / 2, gy + 0.3 - w / 2, z + dz + h - 1.2, w, w, 1.2, palette('#f4f8ff'))
  }
}

