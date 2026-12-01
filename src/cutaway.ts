// Cutaway views: instead of the five-room deck you see the whole place in section, with the crew standing in
// their rooms. Star Trek (both themes) shows the Enterprise sliced down its length so you see the saucer,
// neck, engineering hull, nacelles and the decks inside; Batman shows Wayne Manor above the Batcave;
// Xmas shows Santa's workshop at the North Pole; Wall Street shows a trading tower and the street bull.
// All procedural, drawn with the same iso primitives as the office, onto a canvas the size of the office
// bitmap so the camera (fit, zoom, pan) works unchanged.

import { RES, drawBox, fillFloorRect, fillPoly, fillWallX, fillWallY, palette, project, rng, shade } from './gfx'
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
  features?: { screen?: { gx0: number; gx1: number; gy: number; z0: number; z1: number } }
}

type Ctx = CanvasRenderingContext2D
type Poly = Array<[number, number]>

const LABELS: Record<string, string> = { tos: 'SHIP', tng: 'SHIP', batman: 'CAVE', xmas: 'POLE', wallstreet: 'TOWER' }

/** Which themes have a cutaway, and what its button is called. */
export function cutawayLabel(themeId: string): string | null {
  return LABELS[themeId] ?? null
}

// --- helpers ---------------------------------------------------------------------------------------

const Y = (c: Ctx, at: number, a: number, b: number, z0: number, z1: number, color: string): void => fillWallY(c, at, a, b, z0, z1, color)
const X = (c: Ctx, at: number, a: number, b: number, z0: number, z1: number, color: string): void => fillWallX(c, at, a, b, z0, z1, color)

/** Convex polygon on the vertical plane gy = at, points as [gx, z]. */
function polyY(c: Ctx, at: number, pts: Poly, color: string): void {
  fillPoly(c, pts.map(([u, z]): Pt => project(u, at, z)), color)
}

/** Super-ellipse outline (n = 2 is an ellipse; higher is boxier) as [u, z] points. */
function lens(u0: number, z0: number, rx: number, rz: number, n: number, from = 0, to = Math.PI * 2, steps = 40): Poly {
  const pts: Poly = []
  for (let i = 0; i <= steps; i++) {
    const t = from + ((to - from) * i) / steps
    const cs = Math.cos(t)
    const sn = Math.sin(t)
    pts.push([u0 + rx * Math.sign(cs) * Math.pow(Math.abs(cs), 2 / n), z0 + rz * Math.sign(sn) * Math.pow(Math.abs(sn), 2 / n)])
  }
  return pts
}

/** Half-width of a super-ellipse at height z (0 outside it). */
function halfW(rx: number, z0: number, rz: number, n: number, z: number): number {
  const q = Math.abs((z - z0) / rz)
  return q >= 1 ? 0 : rx * Math.pow(1 - Math.pow(q, n), 1 / n)
}

/** Half disc on the floor plane at height z, for angles where gy < cy (the far half), or the whole disc. */
function discPoly(cx: number, cy: number, r: number, z: number, from = 0, to = Math.PI * 2, steps = 36): Pt[] {
  const pts: Pt[] = []
  for (let i = 0; i <= steps; i++) {
    const t = from + ((to - from) * i) / steps
    pts.push(project(cx + Math.cos(t) * r, cy + Math.sin(t) * r, z))
  }
  return pts
}

function makeCanvas(o: Bounds): { canvas: HTMLCanvasElement; ctx: Ctx } {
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

const ROOM_IDS: RoomId[] = ['dev', 'meeting', 'server', 'lounge', 'pantry']

class Marks {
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

function skyfield(c: Ctx, o: Bounds, top: string, bottom: string, seed: number, stars: number): void {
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
// Star Trek: the Enterprise sliced down its length
// =============================================================================================

function ship(o: Bounds, era: 'tos' | 'tng'): Cutaway {
  const { canvas, ctx: c } = makeCanvas(o)
  const m = new Marks(o)
  const tng = era === 'tng'
  skyfield(c, o, '#03050c', '#0a1022', era === 'tos' ? 1701 : 1701.5, 260)
  const r = rng(11)
  for (let i = 0; i < 90; i++) {
    c.fillStyle = `rgba(${tng ? '160,110,220' : '90,150,230'},${0.03 + r() * 0.05})`
    c.fillRect(o.minX + o.width * 0.5 + r() * o.width * 0.5, o.minY + o.height * 0.1 + r() * o.height * 0.35, 3 + r() * 10, 1 + r() * 3)
  }
  c.fillStyle = tng ? '#27406a' : '#3a5a3a'
  c.beginPath()
  c.arc(o.minX + 70, o.minY + o.height - 40, 62, 0, Math.PI * 2)
  c.fill()
  c.fillStyle = tng ? '#34548a' : '#4f7a4f'
  c.beginPath()
  c.arc(o.minX + 58, o.minY + o.height - 52, 50, 0, Math.PI * 2)
  c.fill()

  const P0 = 7 // the cut plane: gy = 7 through the middle of the ship; the ship points towards +gx
  const hull = tng ? '#aab4c4' : '#b4bac4'
  const hullD = shade(hull, 0.7)
  const inside = '#1f2433'
  const FLOOR = '#7d8aa6'
  const glass = '#ffd98a'

  // Saucer: centre (u, z), half-length rx in grid units, half-thickness rz in pixels.
  const sc = tng ? { u: 14.2, z: 62, rx: 5.4, rz: 17 } : { u: 14.6, z: 64, rx: 4.9, rz: 18 }
  // Engineering hull.
  const eh = tng ? { u: 7.6, z: 24, rx: 5.6, rz: 15 } : { u: 8.4, z: 24, rx: 4.8, rz: 13 }

  // -- the far nacelle and its pylon, behind the cut --------------------------------------------------
  const nz = tng ? 34 : 54
  const nacelle = (gy: number): void => {
    const pz = tng ? 30 : 36
    drawBox(c, 2.4, gy - 0.4, pz, 0.6, gy > 5 ? 0.8 : 0.8, nz - pz, palette(shade(hull, 0.88))) // pylon down to the hull
    drawBox(c, 0.9, gy - 0.7, nz, tng ? 8.6 : 8.0, 1.4, 9, palette(shade(hull, 0.92)))
    fillWallY(c, gy + 0.7, 1.6, tng ? 8.6 : 8.0, nz + 3.2, nz + 5.6, '#6ac8ff') // warp coils glowing on its side
    fillWallY(c, gy + 0.7, 1.6, tng ? 8.6 : 8.0, nz + 5.6, nz + 6.0, '#bfe6ff')
    drawBox(c, tng ? 9.5 : 8.9, gy - 0.55, nz + 0.8, 0.7, 1.1, 7, palette('#ff5a3c')) // bussard collector
    drawBox(c, tng ? 10.0 : 9.4, gy - 0.3, nz + 2.2, 0.2, 0.6, 4, palette('#ffd0a0'))
  }
  nacelle(2.2)

  // -- the saucer's far half, seen from above (stepped) ---------------------------------------------------
  const topZ = sc.z + sc.rz
  const rimZ = sc.z + 2
  const steps: Array<[number, number, string]> = [
    [rimZ, sc.rx, shade(hull, 0.82)],
    [topZ - 9, sc.rx * 0.86, shade(hull, 0.96)],
    [topZ - 3, sc.rx * 0.46, shade(hull, 1.1)]
  ]
  for (const [z, rad, col] of steps) fillPoly(c, discPoly(sc.u, P0, rad, z, Math.PI, Math.PI * 2), col)
  fillPoly(c, discPoly(sc.u, P0, 0.8, topZ, Math.PI, Math.PI * 2), shade(hull, 1.25)) // the bridge dome
  // a ring of lit windows round the rim of the far half
  for (let i = 1; i < 14; i++) {
    const t = Math.PI + (i / 14) * Math.PI
    const p = project(sc.u + Math.cos(t) * sc.rx * 0.97, P0 + Math.sin(t) * sc.rx * 0.97, rimZ)
    c.fillStyle = glass
    c.fillRect(p.x - 0.5, p.y, 1.5, 1)
  }

  // -- the cut face: neck, hull, saucer ------------------------------------------------------------------
  const body = (poly: Poly, color: string): void => polyY(c, P0, poly, color)
  body(tng ? [[11.0, sc.z - sc.rz + 3], [13.6, sc.z - sc.rz + 3], [12.4, eh.z + eh.rz - 4], [8.6, eh.z + eh.rz - 6]] : [[12.4, sc.z - sc.rz + 3], [13.8, sc.z - sc.rz + 3], [13.0, eh.z + eh.rz - 3], [11.4, eh.z + eh.rz - 3]], hullD)
  body(lens(eh.u, eh.z, eh.rx, eh.rz, 2.3), hullD)
  body(lens(eh.u, eh.z, eh.rx - 0.15, eh.rz - 1.6, 2.3), inside)
  body(lens(sc.u, sc.z, sc.rx, sc.rz, 2.8), hull)
  body(lens(sc.u, sc.z, sc.rx - 0.17, sc.rz - 1.8, 2.8), inside)
  body(lens(sc.u, topZ - 3, 0.95, 8, 2, 0, Math.PI), hull) // the dome
  body(lens(sc.u, topZ - 3, 0.78, 6.4, 2, 0, Math.PI), inside)

  const innerHalf = (z: number): number => halfW(sc.rx - 0.17, sc.z, sc.rz - 1.8, 2.8, z)
  const topFloor = sc.z + 2
  const lowFloor = sc.z - sc.rz + 3.5
  // upper deck (bridge level): floor, back-wall windows, viewscreen at the bow, consoles
  const uw = Math.min(innerHalf(topFloor + 1), innerHalf(topFloor + 12))
  Y(c, P0, sc.u - uw, sc.u + uw, topFloor, topFloor + 1, FLOOR)
  for (let u = sc.u - uw + 0.4; u < sc.u + uw - 0.5; u += 0.75) Y(c, P0, u, u + 0.3, topFloor + 8, topFloor + 11, '#8fd0ff')
  Y(c, P0, sc.u + uw - 2.0, sc.u + uw - 0.5, topFloor + 2, topFloor + 12, '#0b1430') // viewscreen
  Y(c, P0, sc.u + uw - 1.9, sc.u + uw - 0.6, topFloor + 3, topFloor + 11, '#173a7a')
  for (const f of [-2.2, -0.4, 1.4]) { // consoles with a row of lights
    Y(c, P0, sc.u + f, sc.u + f + 1.1, topFloor + 1, topFloor + 4, '#3a4256')
    Y(c, P0, sc.u + f + 0.1, sc.u + f + 1.0, topFloor + 3, topFloor + 3.6, ['#e5483b', '#f2b632', '#5bd68a'][Math.abs(Math.floor(f)) % 3])
  }
  // lower deck
  const lw = Math.min(innerHalf(lowFloor + 1), innerHalf(lowFloor + 12))
  Y(c, P0, sc.u - lw, sc.u + lw, lowFloor, lowFloor + 1, FLOOR)
  for (let u = sc.u - lw + 0.4; u < sc.u + lw - 0.5; u += 0.75) Y(c, P0, u, u + 0.3, lowFloor + 8, lowFloor + 10.5, glass)
  // a deck plate between the two decks
  const mid = (topFloor + lowFloor + 12) / 2 + 0.5
  void mid
  Y(c, P0, sc.u - innerHalf(topFloor - 0.5), sc.u + innerHalf(topFloor - 0.5), topFloor - 1, topFloor, '#5a6580')

  // engineering: deck plate, the warp core, consoles
  const ef = eh.z - eh.rz + 4
  const ew = innerHalf2(eh, ef + 1)
  Y(c, P0, eh.u - ew, eh.u + ew, ef, ef + 1, FLOOR)
  const cu = eh.u - 0.3
  Y(c, P0, cu - 0.6, cu + 0.6, ef + 1, ef + 24, '#0a1a2c')
  for (let z = ef + 1.2; z < ef + 23.6; z += 0.5) {
    const p = (Math.sin(z * 0.8) + 1) / 2
    Y(c, P0, cu - 0.44, cu + 0.44, z, z + 0.5, `rgb(${60 + p * 60},${150 + p * 90},255)`)
  }
  Y(c, P0, cu - 0.7, cu + 0.7, ef + 1, ef + 2.4, '#ff9c33')
  Y(c, P0, cu - 0.7, cu + 0.7, ef + 23, ef + 24.4, '#ff9c33')
  for (const side of [-1, 1]) {
    Y(c, P0, cu + side * 2.8 - 0.55, cu + side * 2.8 + 0.55, ef + 1, ef + 6, '#3a4256')
    Y(c, P0, cu + side * 2.8 - 0.42, cu + side * 2.8 + 0.42, ef + 3.6, ef + 5.2, side < 0 ? '#59e0ff' : '#ffb830')
  }
  Y(c, P0, eh.u + eh.rx - 0.8, eh.u + eh.rx + 0.15, eh.z - 3, eh.z + 3, tng ? '#ff9c33' : '#59c8ff') // deflector dish

  // -- crew places and plates ---------------------------------------------------------------------------
  for (const f of [-1.8, -0.4, 1.0, 2.2]) m.stand('dev', 'y', P0, sc.u + f, topFloor + 1)
  for (const f of [-2.6, -1.6, -0.6, 0.4, 1.4]) m.stand('meeting', 'y', P0, sc.u + f, lowFloor + 1)
  for (const f of [-lw + 0.8, -lw + 1.8, -lw + 2.8]) m.stand('lounge', 'y', P0, sc.u + f, lowFloor + 1)
  for (const f of [-2.6, -1.6, 1.4, 2.4]) m.stand('server', 'y', P0, eh.u + f, ef + 1)
  for (const f of [-ew + 0.6, -ew + 1.5, ew - 1.4, ew - 0.6]) m.stand('pantry', 'y', P0, eh.u + f, ef + 1)
  m.plate('dev', 'y', P0, sc.u, topZ + 14)
  m.plate('meeting', 'y', P0, sc.u + 0.5, lowFloor - 6)
  m.plate('lounge', 'y', P0, sc.u - lw + 2, lowFloor - 14)
  m.plate('server', 'y', P0, eh.u, eh.z - eh.rz - 4)
  m.plate('pantry', 'y', P0, eh.u - ew + 1.6, eh.z + eh.rz + 8)

  // -- easter eggs ---------------------------------------------------------------------------------------
  if (!tng) {
    // a tribble on the engineering deck
    Y(c, P0, eh.u + 2.2, eh.u + 2.7, ef + 1, ef + 3.4, '#a08060')
    Y(c, P0, eh.u + 2.28, eh.u + 2.6, ef + 1.6, ef + 2.6, '#c8a888')
  } else {
    // Spot the cat on the bridge deck
    Y(c, P0, sc.u - 3.5, sc.u - 2.9, topFloor + 1, topFloor + 3.4, '#e08a30')
    Y(c, P0, sc.u - 3.5, sc.u - 3.35, topFloor + 3.4, topFloor + 5, '#e08a30')
    Y(c, P0, sc.u - 3.15, sc.u - 3.0, topFloor + 3.4, topFloor + 5, '#e08a30')
  }
  // registry marks on the saucer's rim (plain marks, not the real lettering)
  for (let k = 0; k < 6; k++) Y(c, P0, sc.u - 4.1 + k * 0.3, sc.u - 4.1 + k * 0.3 + 0.15, sc.z + 5, sc.z + 8, '#cfd4de')
  void fillFloorRect
  return { label: 'SHIP', canvas, anchors: m.anchors, plates: m.plates, scale: 0.5, features: { screen: { gx0: sc.u + uw - 1.9, gx1: sc.u + uw - 0.6, gy: P0, z0: topFloor + 3, z1: topFloor + 11 } } }
}

function innerHalf2(eh: { u: number; z: number; rx: number; rz: number }, z: number): number {
  return halfW(eh.rx - 0.15, eh.z, eh.rz - 1.6, 2.3, z)
}

// =============================================================================================
// Section blocks: a cut-away slab with two cross-section faces
// =============================================================================================

const BW = 20
const BD = 14

/** Fills the plane's rectangle with a rocky texture. */
function texture(c: Ctx, axis: 'x' | 'y', at: number, len: number, z0: number, z1: number, base: string, seed: number, spread = 0.3): void {
  const r = rng(seed)
  const f = axis === 'y' ? Y : X
  for (let a = 0; a < len; a += 0.5) {
    for (let z = z0; z < z1; z += 4) {
      f(c, at, a, Math.min(a + 0.5, len), z, Math.min(z + 4, z1), shade(base, 1 - spread / 2 + r() * spread))
    }
  }
}

/** A room cut into a face: back wall, floor strip and a lintel. */
function cavity(c: Ctx, axis: 'x' | 'y', at: number, a: number, b: number, z0: number, z1: number, wall: string, floor: string): void {
  const f = axis === 'y' ? Y : X
  f(c, at, a - 0.08, b + 0.08, z0 - 0.6, z1 + 0.6, '#14161c') // frame
  f(c, at, a, b, z0, z1, wall)
  f(c, at, a, b, z0, z0 + 1.6, floor)
  f(c, at, a, b, z1 - 0.7, z1, shade(wall, 0.7))
}

function slab(c: Ctx, side: string, top: string, h: number, edge: string): void {
  drawBox(c, 0, 0, 0, BW, BD, h, palette(side))
  fillFloorRect(c, 0, 0, BW, BD, top, h)
  fillFloorRect(c, 0, BD - 0.15, BW, 0.15, edge, h)
  fillFloorRect(c, BW - 0.15, 0, 0.15, BD, edge, h)
}

function pine(c: Ctx, gx: number, gy: number, z: number, snow: boolean): void {
  drawBox(c, gx + 0.2, gy + 0.2, z, 0.2, 0.2, 3, palette('#5a3a22'))
  for (const [dz, w, h] of [[2.5, 0.9, 5], [6.5, 0.7, 5], [10.5, 0.5, 5]] as Array<[number, number, number]>) {
    drawBox(c, gx + 0.3 - w / 2, gy + 0.3 - w / 2, z + dz, w, w, h, palette(snow ? '#2a7a4a' : '#2a6a3c'))
    if (snow) drawBox(c, gx + 0.3 - w / 2, gy + 0.3 - w / 2, z + dz + h - 1.2, w, w, 1.2, palette('#f4f8ff'))
  }
}

// -- Batman: Wayne Manor over the Batcave ------------------------------------------------------------

function batcave(o: Bounds): Cutaway {
  const { canvas, ctx: c } = makeCanvas(o)
  const m = new Marks(o)
  skyfield(c, o, '#05070f', '#141a2c', 66, 120)
  const H = 34
  slab(c, '#323746', '#2c4634', H, '#4a5a4a')
  texture(c, 'y', BD, BW, 0, H, '#3a3f4e', 5)
  texture(c, 'x', BW, BD, 0, H, '#343947', 6)
  const Z = 4 // cave floors

  // face y (gy = 14): the Batcomputer and the main cavern
  cavity(c, 'y', BD, 0.8, 6.8, Z, 26, '#07101a', '#2a2f3c')
  Y(c, BD, 1.2, 6.4, 12, 25, '#0b1c2c')
  const r = rng(9)
  for (let i = 0; i < 30; i++) Y(c, BD, 1.4 + r() * 4.8, 1.6 + r() * 4.8, 13 + r() * 11, 13.8 + r() * 11, r() > 0.8 ? '#ff5a4a' : '#4ad0ff')
  Y(c, BD, 2.0, 3.4, 15, 19, '#0f3a52')
  Y(c, BD, 4.2, 6.0, 14, 21, '#103a28')
  Y(c, BD, 1.0, 6.6, Z + 1.6, 9.5, '#12151c') // the long desk
  Y(c, BD, 1.0, 6.6, 9.4, 10, '#4ad0ff')
  cavity(c, 'y', BD, 7.6, 15.2, Z, 30, '#080a12', '#272b36')
  // dinosaur skeleton, giant penny and a trophy case
  const bone = '#d8d2bc'
  Y(c, BD, 8.0, 9.6, Z + 1.6, 12, bone)
  Y(c, BD, 8.1, 8.5, 12, 17, bone)
  Y(c, BD, 8.0, 9.2, 17, 20, bone)
  Y(c, BD, 8.0, 8.5, 19, 20.5, '#0a0c12')
  Y(c, BD, 9.6, 11.4, 7, 9, bone)
  for (let k = 0; k < 6; k++) Y(c, BD, 8.4 + k * 0.25, 8.5 + k * 0.25, 9.5 + k, 10.8 + k, bone)
  for (let z = Z + 1.6; z < Z + 13; z += 0.5) {
    const hw = Math.sqrt(Math.max(0, 6.2 * 6.2 - (z - (Z + 7.8)) * (z - (Z + 7.8)))) / 18
    Y(c, BD, 12.6 - hw, 12.6 + hw, z, z + 0.5, z % 3 < 1.5 ? '#b87333' : '#d08a44')
  }
  Y(c, BD, 12.4, 12.8, Z + 6.5, Z + 9, '#8a5522')
  Y(c, BD, 13.8, 15.0, Z + 1.6, 12, '#0e1a26') // trophy case
  Y(c, BD, 13.9, 14.9, 8, 11, '#1a3a52')
  Y(c, BD, 14.1, 14.5, 7, 9.5, '#f2c230') // costume on a stand
  // the lift shaft up to the manor
  Y(c, BD, 16.0, 17.4, Z, H, '#1a1d26')
  Y(c, BD, 16.15, 17.25, 9, 17, '#c9a24a')
  for (let z = Z; z < H; z += 2) Y(c, BD, 16.0, 16.12, z, z + 1, '#4a4f60')

  // face x (gx = 20): the garage and the war room
  cavity(c, 'x', BW, 0.8, 6.6, Z, 24, '#08101a', '#2c313e')
  // a model car on a turntable: low black wedge with fins, glowing canopy
  X(c, BW, 1.2, 5.6, Z + 1.6, Z + 3.4, '#14161d')
  X(c, BW, 2.0, 4.2, Z + 3.4, Z + 5.6, '#0e1016')
  X(c, BW, 2.6, 3.4, Z + 4.4, Z + 6.4, '#2a4a7a')
  X(c, BW, 1.0, 1.5, Z + 3.4, Z + 8, '#14161d')
  X(c, BW, 1.2, 1.8, Z + 2.4, Z + 2.9, '#f2c230')
  X(c, BW, 1.3, 5.9, Z + 1.0, Z + 1.7, '#4ad0ff')
  cavity(c, 'x', BW, 7.6, 13.2, Z, 24, '#06101a', '#242a38')
  X(c, BW, 8.0, 12.8, 12, 22, '#07141e')
  for (let i = 0; i < 18; i++) X(c, BW, 8.2 + r() * 4.2, 8.4 + r() * 4.2, 13 + r() * 8, 13.6 + r() * 8, r() > 0.7 ? '#ff5a4a' : '#4ad0ff')
  for (const [a, b, col] of [[8.6, 12.2, 'rgba(74,208,255,0.22)'], [9.0, 11.8, 'rgba(74,208,255,0.3)']] as Array<[number, number, string]>) X(c, BW, a, b, Z + 8, Z + 14, col)
  X(c, BW, 8.2, 12.6, Z + 1.6, Z + 6, '#12151c')
  X(c, BW, 8.2, 12.6, Z + 6, Z + 6.8, '#4ad0ff')
  // a playing card left on the table (the Joker's)
  X(c, BW, 11.8, 12.4, Z + 6.8, Z + 8.6, '#f4f6fa')
  X(c, BW, 12.0, 12.2, Z + 7.2, Z + 8.0, '#8a2fc0')

  // the top: grass and the manor
  const top = H
  fillFloorRect(c, 0.5, 9.5, 19, 4, '#365a3e', top) // lawn
  fillFloorRect(c, 8.4, 9.6, 3.2, 3.6, '#a8a090', top + 0.1) // drive
  drawBox(c, 4, 2.4, top, 12, 6, 18, palette('#8a8478')) // main hall
  drawBox(c, 3.4, 3, top + 18, 13.2, 4.8, 3, palette('#5a3a30')) // roof band
  drawBox(c, 5, 3.6, top + 21, 10, 3.6, 3, palette('#6a4538'))
  drawBox(c, 6.6, 4.2, top + 24, 6.8, 2.4, 3, palette('#7a5040'))
  drawBox(c, 3.6, 2.8, top, 2.6, 2.6, 26, palette('#7e786a')) // tower
  drawBox(c, 3.2, 2.4, top + 26, 3.4, 3.4, 3, palette('#4a3028'))
  drawBox(c, 14.0, 2.8, top, 2.6, 2.6, 22, palette('#7e786a'))
  drawBox(c, 13.6, 2.4, top + 22, 3.4, 3.4, 3, palette('#4a3028'))
  for (let i = 0; i < 4; i++) fillWallY(c, 8.4, 5 + i * 2.6, 5.9 + i * 2.6, top + 3, top + 12, i % 2 === 0 ? '#ffd966' : '#d8a840') // lit windows
  fillWallY(c, 8.4, 9.4, 10.6, top, top + 6, '#3a2418') // door
  pine(c, 1.2, 11, top, false)
  pine(c, 17.8, 11.5, top, false)
  pine(c, 17.2, 4.6, top, false)
  // the signal on the clouds above the roof
  const sx = project(10, 5, top + 40)
  c.fillStyle = 'rgba(242,226,122,0.10)'
  c.beginPath()
  c.moveTo(sx.x - 5, sx.y + 56)
  c.lineTo(sx.x + 5, sx.y + 56)
  c.lineTo(sx.x + 24, sx.y - 6)
  c.lineTo(sx.x - 24, sx.y - 6)
  c.fill()
  c.fillStyle = '#f2e27a'
  c.beginPath()
  c.ellipse(sx.x, sx.y - 10, 24, 12, 0, 0, Math.PI * 2)
  c.fill()
  c.fillStyle = '#14161d'
  c.fillRect(sx.x - 1, sx.y - 15, 2, 9)
  c.fillRect(sx.x - 8, sx.y - 14, 6, 3)
  c.fillRect(sx.x + 2, sx.y - 14, 6, 3)
  c.fillRect(sx.x - 6, sx.y - 17, 2, 3)
  c.fillRect(sx.x + 4, sx.y - 17, 2, 3)

  for (const u of [2.0, 3.8, 5.6]) m.stand('server', 'y', BD, u, Z + 1.6)
  for (const u of [8.8, 10.2, 11.6, 14.4]) m.stand('dev', 'y', BD, u, Z + 1.6)
  for (const u of [2.0, 3.6, 5.2]) m.stand('pantry', 'x', BW, u, Z + 1.6)
  for (const u of [8.8, 10.2, 11.6, 12.6]) m.stand('meeting', 'x', BW, u, Z + 1.6)
  for (const gx of [6.4, 8.0, 9.6, 11.2, 12.8]) m.floor('lounge', gx, 12.2, top + 0.1)
  m.plate('server', 'y', BD, 3.8, 28)
  m.plate('dev', 'y', BD, 11.4, 32)
  m.plate('pantry', 'x', BW, 3.7, 26)
  m.plate('meeting', 'x', BW, 10.4, 26)
  m.platePt('lounge', 9.6, 13.4, top + 2)
  return { label: 'CAVE', canvas, anchors: m.anchors, plates: m.plates, scale: 0.72 }
}

// -- Xmas: Santa's workshop at the North Pole -------------------------------------------------------

function workshop(o: Bounds): Cutaway {
  const { canvas, ctx: c } = makeCanvas(o)
  const m = new Marks(o)
  skyfield(c, o, '#0a1430', '#1c3a58', 25, 180)
  // aurora ribbons
  for (let k = 0; k < 3; k++) {
    for (let i = 0; i < 120; i++) {
      const t = i / 120
      const x = o.minX + t * o.width
      const y = o.minY + 20 + k * 14 + Math.sin(t * 6 + k * 1.7) * 12
      c.fillStyle = `rgba(${k === 1 ? '150,90,230' : '70,230,160'},${0.08 + 0.05 * Math.sin(t * 9)})`
      c.fillRect(x, y, o.width / 120 + 1, 10 + 8 * Math.sin(t * 4 + k))
    }
  }
  const H = 34
  slab(c, '#d9ecf8', '#f4f8ff', H, '#cfe0f0')
  // wooden workshop interior on both faces
  const wood = '#6a4630'
  for (const [axis, at, len] of [['y', BD, BW], ['x', BW, BD]] as Array<['x' | 'y', number, number]>) {
    const f = axis === 'y' ? Y : X
    f(c, at, 0, len, 0, H, wood)
    for (let a = 0; a < len; a += 1) f(c, at, a + 0.05, a + 0.1, 0, H, '#523622')
    // candy-stripe trim at the top
    for (let a = 0; a < len; a += 0.5) f(c, at, a, a + 0.25, H - 2.5, H, '#c0392b')
    for (let a = 0.25; a < len; a += 0.5) f(c, at, a, a + 0.25, H - 2.5, H, '#f4f8ff')
    f(c, at, 0, len, 0, 1.4, '#3a2a1c')
  }
  const Z = 4

  // face y: Elf Tech, the workshop floor, the kitchen
  cavity(c, 'y', BD, 0.7, 6.2, Z, 26, '#1a2a22', '#3a2a1c')
  Y(c, BD, 1.0, 5.9, 12, 24, '#0a140e')
  const r = rng(4)
  for (let row = 0; row < 5; row++) Y(c, BD, 1.2, 1.2 + 1.0 + r() * 3.4, 13 + row * 2, 13.8 + row * 2, r() > 0.5 ? '#3ef08a' : '#ff6a5c')
  Y(c, BD, 4.6, 5.8, 16, 23, '#f4efe0') // the long list
  for (let k = 0; k < 5; k++) Y(c, BD, 4.8, 5.6, 17 + k * 1.2, 17.6 + k * 1.2, k % 2 === 0 ? '#2f8f4a' : '#c0392b')
  Y(c, BD, 0.9, 5.6, Z + 1.6, 9, '#2a1e14')
  cavity(c, 'y', BD, 7.0, 15.2, Z, 28, '#3a2a1e', '#2e2016')
  // workbenches with toys and a conveyor of presents
  Y(c, BD, 7.4, 14.8, Z + 1.6, 9.5, '#7a5238')
  const toys = ['#c0392b', '#2f72c4', '#f2c230', '#2f8f4a', '#ff9ad6']
  for (let i = 0; i < 9; i++) Y(c, BD, 7.6 + i * 0.8, 8.1 + i * 0.8, 9.5, 11.5 + (i % 3), toys[i % 5])
  Y(c, BD, 7.2, 15.0, 17, 18, '#4a3a2c') // shelf of dolls and trains
  for (let i = 0; i < 10; i++) Y(c, BD, 7.5 + i * 0.7, 7.9 + i * 0.7, 18, 20 + (i % 2) * 1.5, toys[(i + 2) % 5])
  Y(c, BD, 7.2, 15.0, 13.4, 14, '#2a2a30') // conveyor
  for (let i = 0; i < 6; i++) Y(c, BD, 7.6 + i * 1.2, 8.3 + i * 1.2, 14, 16, toys[i % 5])
  cavity(c, 'y', BD, 16.0, 19.4, Z, 24, '#4a2a1e', '#2e2016')
  Y(c, BD, 16.4, 18.4, Z + 1.6, 14, '#3a3a40') // oven
  Y(c, BD, 16.8, 18.0, 8, 12, '#ff9a3c')
  Y(c, BD, 17.0, 17.8, 8.5, 10.5, '#ffd35c')
  Y(c, BD, 18.5, 19.2, Z + 1.6, 11, '#f4efe0') // milk and cookies
  Y(c, BD, 18.55, 19.1, 8, 9, '#d9a066')

  // face x: the grand hall and the fireside
  cavity(c, 'x', BW, 0.7, 6.8, Z, 28, '#4a2a1e', '#2e2016')
  X(c, BW, 1.0, 6.4, Z + 1.6, 9, '#8a2a2e') // long table with a cloth
  X(c, BW, 2.4, 3.8, 9, 14, '#2a5a8a') // a globe of the world
  X(c, BW, 2.7, 3.5, 14, 15, '#2f8f4a')
  X(c, BW, 4.4, 6.2, Z + 1.6, 18, '#c0392b') // Santa's big chair
  X(c, BW, 4.6, 6.0, 9, 17, '#9a2a24')
  X(c, BW, 1.0, 4.0, 18, 25, '#f4efe0') // the map of the world
  for (let k = 0; k < 6; k++) X(c, BW, 1.3 + r() * 2.4, 1.6 + r() * 2.4, 19 + r() * 5, 19.8 + r() * 5, '#2f8f4a')
  cavity(c, 'x', BW, 7.6, 13.2, Z, 24, '#3a2418', '#2e2016')
  X(c, BW, 9.0, 12.0, Z + 1.6, 18, '#8a5a42') // fireplace
  X(c, BW, 9.6, 11.4, Z + 1.6, 12, '#150c08')
  for (let u = 9.8; u < 11.2; u += 0.18) X(c, BW, u, u + 0.18, Z + 1.6, 7 + r() * 3, '#e8541a')
  X(c, BW, 8.8, 12.2, 18, 19.6, '#f4efe0')
  for (const [u, col] of [[9.3, '#c0392b'], [10.4, '#2f7d4f'], [11.4, '#c0392b']] as Array<[number, string]>) X(c, BW, u, u + 0.4, 13, 18, col)

  // the roof: snow, a chimney, the sleigh and a team of reindeer, trees
  const top = H
  fillFloorRect(c, 0.5, 0.5, 19, 13, '#f4f8ff', top)
  drawBox(c, 3, 1.6, top, 14, 7, 10, palette('#8a2a2e')) // gabled roof
  drawBox(c, 4.2, 2.4, top + 10, 11.6, 5.4, 4, palette('#a8302e'))
  drawBox(c, 6, 3.2, top + 14, 8, 3.8, 3, palette('#f4f8ff'))
  drawBox(c, 12.4, 2.4, top + 14, 1.4, 1.4, 5, palette('#6a3a30')) // chimney
  drawBox(c, 12.6, 2.6, top + 19, 1.0, 1.0, 1.4, palette('#f4f8ff'))
  for (let i = 0; i < 6; i++) fillWallY(c, 9, 4 + i * 2, 4.9 + i * 2, top + 3, top + 7, '#ffd966') // lit windows
  // sleigh and reindeer on the snow to the left
  drawBox(c, 1.4, 9.4, top, 2.4, 1.2, 1.6, palette('#6a3a30')) // runners
  drawBox(c, 1.6, 9.5, top + 1.6, 2.0, 1.0, 2.8, palette('#c0392b'))
  drawBox(c, 1.6, 9.6, top + 4.4, 0.4, 0.8, 1.6, palette('#c0392b'))
  drawBox(c, 2.0, 9.6, top + 4.4, 1.0, 0.8, 1.8, palette('#2f8f4a')) // sack of presents
  for (let i = 0; i < 4; i++) {
    const gx = 4.6 + i * 1.1
    drawBox(c, gx, 10.3, top, 0.7, 0.35, 2.4, palette('#8a5a3a'))
    drawBox(c, gx + 0.5, 10.3, top + 2.2, 0.35, 0.35, 1.2, palette('#8a5a3a'))
    drawBox(c, gx + 0.55, 10.2, top + 3.1, 0.12, 0.12, 1.3, palette('#e8e0c0')) // antlers
    if (i === 3) drawBox(c, gx + 0.78, 10.35, top + 2.3, 0.14, 0.14, 0.7, palette('#ff2a2a')) // the red nose
  }
  pine(c, 15.8, 9.6, top, true)
  pine(c, 17.8, 11.4, top, true)
  pine(c, 14.4, 11.8, top, true)
  // a snowman and the pole itself
  drawBox(c, 17.9, 6.2, top, 0.9, 0.9, 3, palette('#ffffff'))
  drawBox(c, 18.05, 6.35, top + 3, 0.6, 0.6, 2.4, palette('#ffffff'))
  drawBox(c, 18.2, 6.5, top + 5.4, 0.3, 0.3, 0.5, palette('#e8731a')) // carrot
  for (let z = 0; z < 22; z += 2) drawBox(c, 1.2, 4.8, top + z, 0.3, 0.3, 1, palette(z % 4 === 0 ? '#c0392b' : '#ffffff'))
  drawBox(c, 0.9, 4.5, top + 22, 0.9, 0.9, 1.2, palette('#c0392b'))

  for (const u of [1.8, 3.2, 4.6]) m.stand('server', 'y', BD, u, Z + 1.6)
  for (const u of [8.4, 9.8, 11.2, 12.6, 14.0]) m.stand('dev', 'y', BD, u, Z + 1.6)
  for (const u of [16.8, 18.2]) m.stand('pantry', 'y', BD, u, Z + 1.6)
  for (const u of [1.6, 2.8, 4.0, 5.4]) m.stand('meeting', 'x', BW, u, Z + 1.6)
  for (const u of [8.2, 12.0, 12.8]) m.stand('lounge', 'x', BW, u, Z + 1.6)
  m.plate('server', 'y', BD, 3.4, 28)
  m.plate('dev', 'y', BD, 11, 31)
  m.plate('pantry', 'y', BD, 17.6, 26)
  m.plate('meeting', 'x', BW, 3.6, 30)
  m.plate('lounge', 'x', BW, 10.4, 26)
  return { label: 'POLE', canvas, anchors: m.anchors, plates: m.plates, scale: 0.72 }
}

// -- Wall Street: a trading tower, and the bull out front -------------------------------------------------

function tower(o: Bounds): Cutaway {
  const { canvas, ctx: c } = makeCanvas(o)
  const m = new Marks(o)
  skyfield(c, o, '#1a2040', '#8a5a5a', 33, 60)
  // distant skyline
  const sr = rng(31)
  for (let i = 0; i < 26; i++) {
    const x = o.minX + (i / 26) * o.width
    const h = 40 + sr() * 120
    c.fillStyle = '#161a2a'
    c.fillRect(x, o.minY + o.height - h, o.width / 26 + 1, h)
    for (let k = 0; k < 8; k++) if (sr() > 0.5) {
      c.fillStyle = '#ffd966'
      c.fillRect(x + 1 + sr() * 8, o.minY + o.height - h + 6 + sr() * (h - 12), 1, 1.5)
    }
  }
  const H = 36
  slab(c, '#4a4540', '#3a3a42', H, '#5a5a62')
  // office cross-section on both faces: floors separated by slabs, window strips on the outside
  const wall = '#e8e0d0'
  for (const [axis, at, len] of [['y', BD, BW], ['x', BW, BD]] as Array<['x' | 'y', number, number]>) {
    const f = axis === 'y' ? Y : X
    f(c, at, 0, len, 0, H, '#3a3632')
    for (let a = 0.5; a < len - 0.4; a += 1.0) f(c, at, a, a + 0.18, 3, H - 2, '#5a5650') // columns
    f(c, at, 0, len, H - 2, H, '#8a8478')
    f(c, at, 0, len, 0, 3, '#2a2a30')
  }
  void wall
  const Z = 4

  // face y: diner and data centre on the left, the double-height trading floor on the right
  cavity(c, 'y', BD, 0.7, 6.0, Z, 17, '#e8dcc0', '#3a3a42')
  Y(c, BD, 1.0, 5.7, Z + 1.6, 9, '#c0392b') // counter
  Y(c, BD, 1.0, 5.7, 9, 9.8, '#e8e8e8')
  for (let i = 0; i < 4; i++) {
    Y(c, BD, 1.4 + i * 1.1, 1.8 + i * 1.1, Z + 1.6, 6, '#5a5a62') // stools
    Y(c, BD, 1.3 + i * 1.1, 1.9 + i * 1.1, 6, 6.8, '#c0392b')
  }
  Y(c, BD, 4.4, 5.6, 12, 15, '#ffd35c') // a neon sign
  Y(c, BD, 4.5, 5.5, 12.5, 14.5, '#ff6a5c')
  cavity(c, 'y', BD, 0.7, 6.0, 20, 32, '#0a1018', '#2a2e3a')
  for (let k = 0; k < 4; k++) {
    Y(c, BD, 1.0 + k * 1.2, 2.0 + k * 1.2, 21.6, 30, '#171b26')
    const rr = rng(40 + k)
    for (let z = 23; z < 29; z += 1.2) Y(c, BD, 1.15 + k * 1.2, 1.3 + k * 1.2 + rr() * 0.5, z, z + 0.5, rr() > 0.6 ? '#ff5a4a' : '#3ef08a')
  }
  cavity(c, 'y', BD, 7.0, 19.4, Z, 31, '#2a2e3c', '#3a2a22')
  Y(c, BD, 7.4, 19.0, 21, 30, '#05080c') // the big ticker board
  const t = rng(8)
  for (let row = 0; row < 4; row++) for (let u = 7.6; u < 18.6; u += 0.55) {
    const up = t() > 0.45
    Y(c, BD, u, u + 0.1, 22 + row * 2, 23.2 + row * 2, '#ffb830')
    Y(c, BD, u + 0.16, u + 0.4, 22.2 + row * 2, 22.8 + row * 2, up ? '#35e08a' : '#ff5a4a')
  }
  for (let i = 0; i < 5; i++) { // trading booths along the floor
    const u = 7.8 + i * 2.4
    Y(c, BD, u, u + 1.8, Z + 1.6, 9, '#5a3a28')
    Y(c, BD, u + 0.1, u + 1.7, 9, 14, '#171b26')
    for (let k = 0; k < 5; k++) Y(c, BD, u + 0.25 + k * 0.28, u + 0.32 + k * 0.28, 10 + (k % 3), 12 + (k % 3), k % 2 ? '#35e08a' : '#ff5a4a')
  }
  // paper on the floor
  for (let i = 0; i < 24; i++) Y(c, BD, 7.5 + t() * 11, 7.8 + t() * 11, Z + 1.6, Z + 2.0, '#ece8dc')

  // face x: the boardroom above, the bar below
  cavity(c, 'x', BW, 0.7, 6.8, 20, 32, '#5a3a28', '#3a2418')
  X(c, BW, 1.0, 6.4, 24, 26, '#7a5238') // long table
  X(c, BW, 1.4, 6.0, 20, 24, '#3a2418')
  for (let i = 0; i < 4; i++) X(c, BW, 1.6 + i * 1.2, 2.2 + i * 1.2, 26, 27, '#ece8dc') // papers
  X(c, BW, 2.0, 5.6, 28, 31, '#0a1018')
  X(c, BW, 2.2, 3.0, 28.4, 30.4, '#35e08a')
  X(c, BW, 3.2, 4.4, 28.4, 29.6, '#ffb830')
  cavity(c, 'x', BW, 7.4, 13.4, Z, 18, '#3a2028', '#2a1a1e')
  X(c, BW, 7.8, 13.0, Z + 1.6, 10, '#5a2a2e') // bar counter
  X(c, BW, 7.8, 13.0, 10, 10.8, '#c9a24a')
  for (let i = 0; i < 9; i++) X(c, BW, 8.0 + i * 0.55, 8.3 + i * 0.55, 12, 14.5 + (i % 3), ['#2f8f4a', '#c9a24a', '#8a2a2e'][i % 3]) // bottles
  X(c, BW, 8.2, 12.8, 15.4, 16.4, '#c9a24a')

  // the roof terrace: water tank, flagpole, the bar's umbrellas
  const top = H
  fillFloorRect(c, 0, 0, BW, BD, '#4a4a52', top)
  drawBox(c, 14.6, 1.6, top, 3.0, 3.0, 2, palette('#5a3a28')) // water tower
  drawBox(c, 14.8, 1.8, top + 2, 2.6, 2.6, 7, palette('#8a5a3a'))
  drawBox(c, 15.2, 2.2, top + 9, 1.8, 1.8, 2.5, palette('#5a3a28'))
  drawBox(c, 2.2, 2.0, top, 0.2, 0.2, 18, palette('#cfd4de')) // flagpole and the stars-and-stripes colours
  drawBox(c, 2.4, 2.0, top + 12, 2.2, 0.1, 5, palette('#c0392b'))
  drawBox(c, 2.4, 2.0, top + 12, 0.9, 0.1, 2.6, palette('#2a3a8a'))
  drawBox(c, 8, 1.4, top, 3.5, 3.0, 5, palette('#3a3a42')) // the exchange's roof house
  for (const gx of [6, 9, 12]) {
    drawBox(c, gx, 8.4, top, 0.15, 0.15, 5, palette('#8a8478'))
    drawBox(c, gx - 0.6, 8.0, top + 5, 1.4, 1.0, 0.6, palette(['#c0392b', '#e8e0d0', '#2a3a8a'][Math.floor(gx / 4) % 3]))
  }
  // the street and the bull (grid rows below the block)
  fillFloorRect(c, -0.5, BD + 0.1, BW + 1, 2, '#2a2d34', 0)
  for (let a = 0; a < BW; a += 1.6) fillFloorRect(c, a, BD + 1.0, 0.8, 0.12, '#d8c860', 0)
  const bronze = '#a0702a'
  const bx = 10.2
  const by = BD + 0.2
  drawBox(c, bx - 0.2, by - 0.1, 0, 1.8, 1.0, 1.6, palette('#3a3a42'))
  drawBox(c, bx + 0.4, by, 1.6, 1.0, 0.7, 2.6, palette(bronze))
  drawBox(c, bx + 0.1, by + 0.1, 1.6, 0.5, 0.5, 2.0, palette(shade(bronze, 1.1)))
  drawBox(c, bx - 0.1, by + 0.15, 2.4, 0.4, 0.45, 1.6, palette(shade(bronze, 1.15)))
  drawBox(c, bx - 0.15, by + 0.2, 3.6, 0.14, 0.14, 0.9, palette('#e8e0c0'))
  drawBox(c, bx + 0.2, by + 0.2, 3.6, 0.14, 0.14, 0.9, palette('#e8e0c0'))
  // a hot-dog cart on the corner
  drawBox(c, 15.2, BD + 0.2, 0, 1.4, 0.8, 3, palette('#c0392b'))
  drawBox(c, 15.1, BD + 0.1, 3, 1.6, 1.0, 0.5, palette('#e8e8e8'))
  drawBox(c, 15.9, BD + 0.1, 3.5, 0.1, 0.1, 4, palette('#cfd4de'))
  drawBox(c, 14.9, BD - 0.05, 7.5, 2.4, 1.2, 0.6, palette('#ffd35c'))

  for (const u of [1.6, 2.8, 4.0, 5.2]) m.stand('pantry', 'y', BD, u, Z + 1.6)
  for (const u of [1.6, 2.8, 4.0]) m.stand('server', 'y', BD, u, 20 + 1.6)
  for (const u of [8.4, 10.4, 12.4, 14.4, 16.4, 18.0]) m.stand('dev', 'y', BD, u, Z + 1.6)
  for (const u of [1.8, 3.0, 4.2, 5.4]) m.stand('meeting', 'x', BW, u, 20 + 1.6)
  for (const u of [8.6, 10.0, 11.4, 12.6]) m.stand('lounge', 'x', BW, u, Z + 1.6)
  m.plate('pantry', 'y', BD, 3.4, 19)
  m.plate('server', 'y', BD, 3.4, 33.5)
  m.plate('dev', 'y', BD, 13, 33)
  m.plate('meeting', 'x', BW, 3.8, 33.5)
  m.plate('lounge', 'x', BW, 10.2, 19.5)
  return { label: 'TOWER', canvas, anchors: m.anchors, plates: m.plates, scale: 0.72 }
}

/** Builds the cutaway for a theme, or null when it has none. */
export function buildCutaway(themeId: string, o: Bounds): Cutaway | null {
  switch (themeId) {
    case 'tos':
      return ship(o, 'tos')
    case 'tng':
      return ship(o, 'tng')
    case 'batman':
      return batcave(o)
    case 'xmas':
      return workshop(o)
    case 'wallstreet':
      return tower(o)
    default:
      return null
  }
}

void ROOM_IDS
