// The Wall Street cutaway: Lower Manhattan at dusk, in section. The NYSE stands in the middle with its six-column
// Corinthian front, pediment, steps and a huge flag; its right side is sliced open so you look into the trading
// floor. A gothic tower rises on the left (diner and data centre in its base), a stepped, spired tower on the
// right (the bar below, the boardroom in the penthouse), Broad Street runs between them and Wall Street runs
// in front, with Federal Hall, the Charging Bull, cabs, a hot-dog cart and steam. Everything is drawn once,
// in bitmap pixels, with the same 2:1 isometric projection as the office (x = (gx - gy) * 16, y = (gx + gy) * 8 - z).

import { RES, drawPixelText, fillPoly, palette, rng, shade } from './gfx'
import type { Pt } from './gfx'
import { makeCanvas } from './cutaway-kit'
import type { Bounds, Cutaway } from './cutaway-kit'
import type { RoomId } from './rooms'

type C = CanvasRenderingContext2D
type P = [number, number]

/** Where the grid origin lands in the bitmap, and the iso projection. */
const OX = 362
const OY = 44
const pr = (gx: number, gy: number, z = 0): Pt => ({ x: OX + (gx - gy) * 16, y: OY + (gx + gy) * 8 - z })

/** The trading-floor patch (world grid units) the ambient events' 11 x 8 floor grid is laid over. */
export const HALL = { floorZ: 6, ceilZ: 84, backX: 8.4, gxMin: 8.9, gxMax: 11.9, gyMin: 7.4, gyMax: 12.0 }

const BALC = 34

let c: C

// --- raster toolkit -----------------------------------------------------------------------------

function rect(x: number, y: number, w: number, h: number, col: string): void {
  const l = Math.round(x * RES)
  const r = Math.round((x + w) * RES)
  const t = Math.round(y * RES)
  const b = Math.round((y + h) * RES)
  if (r <= l || b <= t) return
  c.fillStyle = col
  c.fillRect(l / RES, t / RES, (r - l) / RES, (b - t) / RES)
}

const poly = (pts: Pt[], col: string): void => fillPoly(c, pts, col)

/** Even-odd fill of any simple polygon (screen pixels). */
function cpoly(pts: P[], col: string): void {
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

function line(x0: number, y0: number, x1: number, y1: number, col: string, t = 0.5): void {
  const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * RES))
  c.fillStyle = col
  for (let i = 0; i <= n; i++) {
    const x = x0 + ((x1 - x0) * i) / n
    const y = y0 + ((y1 - y0) * i) / n
    c.fillRect(Math.round(x * RES) / RES, Math.round(y * RES) / RES, t, t)
  }
}

function ellipse(cx: number, cy: number, rx: number, ry: number, col: string): void {
  const pts: Pt[] = []
  for (let i = 0; i < 28; i++) pts.push({ x: cx + Math.cos((i / 28) * Math.PI * 2) * rx, y: cy + Math.sin((i / 28) * Math.PI * 2) * ry })
  poly(pts, col)
}

/** A vertical cylinder with its foot centre at (x, y), shaded left to right. */
function cyl(x: number, y: number, rx: number, h: number, base: string): void {
  const ry = rx / 2
  const n = Math.max(2, Math.round(rx * 2 * RES))
  for (let i = 0; i < n; i++) {
    const t = ((i + 0.5) / n) * 2 - 1
    const e = ry * Math.sqrt(1 - t * t)
    const sh = 1.12 - 0.5 * ((t + 1) / 2) - 0.1 * Math.abs(t)
    const x0 = x - rx + (i / n) * rx * 2
    rect(x0, y - h + e, (rx * 2) / n + 0.01, h, shade(base, Math.max(0.3, sh)))
  }
  ellipse(x, y - h, rx, ry, shade(base, 1.2))
}

// --- iso quads ----------------------------------------------------------------------------------

/** Rectangle on the plane gy = const (faces +gy), spanning gx a..b. */
const qY = (gy: number, a: number, b: number, z0: number, z1: number, col: string): void => poly([pr(a, gy, z1), pr(b, gy, z1), pr(b, gy, z0), pr(a, gy, z0)], col)
/** Rectangle on the plane gx = const (faces +gx), spanning gy a..b. */
const qX = (gx: number, a: number, b: number, z0: number, z1: number, col: string): void => poly([pr(gx, a, z1), pr(gx, b, z1), pr(gx, b, z0), pr(gx, a, z0)], col)
/** Horizontal patch at height z. */
const qF = (gx: number, gy: number, w: number, d: number, z: number, col: string): void => poly([pr(gx, gy, z), pr(gx + w, gy, z), pr(gx + w, gy + d, z), pr(gx, gy + d, z)], col)

function box(gx: number, gy: number, gz: number, w: number, d: number, h: number, base: string): void {
  const k = palette(base)
  const zt = gz + h
  poly([pr(gx, gy, zt), pr(gx + w, gy, zt), pr(gx + w, gy + d, zt), pr(gx, gy + d, zt)], k.top)
  poly([pr(gx, gy + d, zt), pr(gx + w, gy + d, zt), pr(gx + w, gy + d, gz), pr(gx, gy + d, gz)], k.left)
  poly([pr(gx + w, gy + d, zt), pr(gx + w, gy, zt), pr(gx + w, gy, gz), pr(gx + w, gy + d, gz)], k.right)
}

function windowsY(gy: number, a: number, b: number, z0: number, z1: number, seed: number, lit: number, base: string, pitch = 0.9, fh = 11): void {
  const r = rng(seed)
  for (let z = z0; z + 6 <= z1; z += fh) {
    for (let u = a; u + pitch * 0.55 <= b; u += pitch) {
      const on = r() < lit
      qY(gy, u, u + pitch * 0.55, z, z + 6, on ? (r() < 0.2 ? '#fff0b0' : '#ffd370') : shade(base, 0.45))
    }
  }
}
function windowsX(gx: number, a: number, b: number, z0: number, z1: number, seed: number, lit: number, base: string, pitch = 0.9, fh = 11): void {
  const r = rng(seed)
  for (let z = z0; z + 6 <= z1; z += fh) {
    for (let u = a; u + pitch * 0.55 <= b; u += pitch) {
      const on = r() < lit
      qX(gx, u, u + pitch * 0.55, z, z + 6, on ? (r() < 0.2 ? '#e8b860' : '#d9a84e') : shade(base, 0.32))
    }
  }
}

/** Pixel text laid along a +gy wall (every glyph steps down with the slope), or flat when `flat`. */
function textY(text: string, gx: number, gy: number, z: number, col: string, flat = false): void {
  let x = pr(gx, gy, z).x
  let y = pr(gx, gy, z).y
  for (const ch of text) {
    if (ch !== ' ') drawPixelText(c, ch, x, flat ? pr(gx, gy, z).y : y, col)
    x += 4
    y += 2
  }
}
function textX(text: string, gx: number, gy: number, z: number, col: string): void {
  let x = pr(gx, gy, z).x
  let y = pr(gx, gy, z).y
  for (const ch of text) {
    if (ch !== ' ') drawPixelText(c, ch, x, y, col)
    x += 4
    y -= 2
  }
}

// --- clipped openings ---------------------------------------------------------------------------

function clipTo(pts: Pt[], draw: () => void): void {
  c.save()
  c.beginPath()
  pts.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)))
  c.closePath()
  c.clip()
  draw()
  c.restore()
}

function outline(pts: Pt[], col: string): void {
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i]
    const b = pts[(i + 1) % pts.length]
    line(a.x, a.y, b.x, b.y, col, 1)
  }
}

const A: Record<RoomId, Pt[]> = { dev: [], meeting: [], server: [], lounge: [], pantry: [] }
const PLATES = {} as Record<RoomId, Pt>
const stand = (room: RoomId, gx: number, gy: number, z: number): void => {
  A[room].push(pr(gx, gy, z))
}

/** A room cut into a +gy face: back wall, left wall and floor, plus whatever `fill` puts inside. */
function roomY(F: number, g0: number, g1: number, z0: number, z1: number, d: number, wall: string, floor: string, fill: () => void): void {
  const op = [pr(g0, F, z1), pr(g1, F, z1), pr(g1, F, z0), pr(g0, F, z0)]
  clipTo(op, () => {
    qY(F - d, g0, g1, z0, z1, wall)
    qX(g0, F - d, F, z0, z1, shade(wall, 0.8))
    qF(g0, F - d, g1 - g0, d, z0, floor)
    qF(g0, F - d, g1 - g0, 0.12, z0, shade(floor, 0.7))
    fill()
  })
  outline(op, '#12141c')
  // the floor slab edge below the opening
  qY(F, g0 - 0.1, g1 + 0.1, z0 - 3, z0 - 0.4, '#8a8478')
}

// =============================================================================================
// The scene
// =============================================================================================

export function tower(o: Bounds): Cutaway {
  const { canvas, ctx } = makeCanvas(o)
  c = ctx
  c.translate(o.minX, o.minY) // local bitmap pixels from here on
  const W = o.width
  const H = o.height

  sky(W, H)
  skyline()
  ground()
  shadows()
  gothicTower()
  nyse()
  midTower()
  streetLife()
  foreground()
  extras()

  const fz = HALL.floorZ
  const bx = HALL.backX
  const qx = (gx: number, a: number, b: number, z0: number, z1: number): Pt[] => [pr(gx, a, z1), pr(gx, b, z1), pr(gx, b, z0), pr(gx, a, z0)]
  const qy = (gy: number, a: number, b: number, z0: number, z1: number): Pt[] => [pr(a, gy, z1), pr(b, gy, z1), pr(b, gy, z0), pr(a, gy, z0)]
  // the price boards and ticker bands that crash and bubble events tint (only the parts the facade does not hide)
  const boards = [qx(bx, 6.0, 11.0, fz + 41.5, fz + 54.5), qx(bx, 6.0, 11.0, fz + 57, fz + 65), qy(5.75, bx + 0.1, 12, fz + 57, fz + 65), qy(5.75, bx + 0.5, 11.5, fz + 26, fz + 48)]
  return {
    label: 'TOWER',
    canvas,
    anchors: A,
    plates: PLATES,
    scale: 0.72,
    features: {
      sky: { x: 236, y: 0, w: 150, h: 24 },
      // the opening-bell podium stands on grid cell (4.85, 4.4) of the trading floor
      signal: pr(HALL.gxMin + (4.4 / 8) * (HALL.gxMax - HALL.gxMin), HALL.gyMin + (4.85 / 11) * (HALL.gyMax - HALL.gyMin), fz),
      walkways: [
        // in from the street across the trading floor, and along the pavement and the road
        [pr(12.6, 9.6, fz), pr(11.6, 9.6, fz), pr(10.2, 9.6, fz), pr(9.5, 8.4, fz)],
        [pr(12.6, 8.0, fz), pr(10.4, 8.0, fz), pr(9.5, 9.6, fz), pr(9.5, 11.4, fz)],
        [pr(-2, 18.1, 0), pr(4, 18.1, 0), pr(10, 18.1, 0), pr(16.2, 18.1, 0)],
        [pr(15.6, 2.5, 0), pr(15.6, 8, 0), pr(15.6, 13, 0), pr(15.6, 17.8, 0)]
      ],
      boards,
      floor: floorMap()
    }
  }
}

/** The ambient events lay an 11 x 8 grid over the trading floor; this is the affine map of it. */
function floorMap(): { o: Pt; ex: Pt; ey: Pt } {
  const a = pr(HALL.gxMin, HALL.gyMin, HALL.floorZ)
  const e1 = pr(HALL.gxMin, HALL.gyMax, HALL.floorZ) // grid gx 0..11 runs along world gy
  const e2 = pr(HALL.gxMax, HALL.gyMin, HALL.floorZ) // grid gy 0..8 runs along world gx (towards the cut)
  return { o: a, ex: { x: e1.x - a.x, y: e1.y - a.y }, ey: { x: e2.x - a.x, y: e2.y - a.y } }
}

// --- sky and distance ---------------------------------------------------------------------------

function sky(W: number, H: number): void {
  const g = c.createLinearGradient(0, 0, 0, H)
  g.addColorStop(0, '#161a46')
  g.addColorStop(0.35, '#3d2f6e')
  g.addColorStop(0.62, '#a8527a')
  g.addColorStop(0.85, '#e8885e')
  g.addColorStop(1, '#f0b06a')
  c.fillStyle = g
  c.fillRect(0, 0, W, H)
  const r = rng(77)
  for (let i = 0; i < 60; i++) {
    c.fillStyle = ['#ffffff', '#cfe4ff', '#fff2c0'][Math.floor(r() * 3)]
    c.fillRect(Math.round(r() * W * 2) / 2, Math.round(r() * 120 * 2) / 2, r() > 0.9 ? 1 : 0.5, r() > 0.9 ? 1 : 0.5)
  }
  // a low sun glow
  for (let i = 0; i < 6; i++) {
    c.fillStyle = `rgba(255,190,110,${0.05 + i * 0.015})`
    c.beginPath()
    c.ellipse(300, 175, 220 - i * 30, 70 - i * 9, 0, 0, Math.PI * 2)
    c.fill()
  }
  // thin dusk clouds
  for (let i = 0; i < 7; i++) {
    c.fillStyle = `rgba(255,170,150,${0.1 + r() * 0.1})`
    c.fillRect(Math.round(r() * W), Math.round(60 + r() * 90), 40 + r() * 80, 2)
  }
}

/** Hazy towers far behind, so the street canyon has somewhere to look. */
function skyline(): void {
  const hz = '#3a3560'
  const r = rng(5)
  const spots: Array<[number, number, number, number, number]> = [
    [2, -1, 2.5, 3, 40],
    [5, 0.5, 2, 2.5, 22],
    [7.5, -2, 3, 3, 50],
    [10.5, 0.5, 2.5, 3, 34],
    [13, -1.5, 3, 3, 46],
    [8.5, -6, 3, 3, 16],
    [-3, 3, 3, 3, 38],
    [-0.5, 4.5, 2.5, 3, 62]
  ]
  for (const [gx, gy, w, d, ty] of spots) {
    const h = (gx + gy) * 8 + OY - ty
    const k = shade(hz, 0.9 + r() * 0.2)
    box(gx, gy, -80, w, d, h + 80, k)
    windowsY(gy + d, gx + 0.3, gx + w - 0.3, 4, h - 4, Math.floor(r() * 999), 0.22, k, 0.8, 9)
    windowsX(gx + w, gy + 0.3, gy + d - 0.3, 4, h - 4, Math.floor(r() * 999), 0.18, k, 0.8, 9)
    if (r() > 0.55) box(gx + w * 0.35, gy + d * 0.35, h, w * 0.3, d * 0.3, 14, k)
  }
  // a haze over them
  const g = c.createLinearGradient(0, 40, 0, 230)
  g.addColorStop(0, 'rgba(60,45,100,0)')
  g.addColorStop(1, 'rgba(220,130,110,0.35)')
  c.fillStyle = g
  c.fillRect(0, 40, 624, 190)
}

function ground(): void {
  // sidewalk base over everything below the buildings, then the roads laid over it
  const far = -4
  qF(-16, 5, 50, 60, 0, '#6a6470') // pavement (nothing behind the first row of buildings shows)
  qF(12.2, far, 4.8, 9.2, 0, '#6a6470')
  // Broad Street (runs along gy)
  qF(12.6, far, 4.2, 40, 0, '#2c2a36')
  // Wall Street (runs along gx)
  qF(-14, 18.6, 50, 4, 0, '#2c2a36')
  // kerbs
  qF(12.2, far, 0.4, 40, 0, '#9a94a2')
  qF(16.8, far, 0.4, 40, 0, '#9a94a2')
  qF(-14, 18.2, 50, 0.4, 0, '#9a94a2')
  qF(-14, 22.6, 50, 0.4, 0, '#9a94a2')
  // lane marks
  for (let g = far; g < 18; g += 2.2) qF(14.55, g, 0.14, 1.1, 0, '#d8c860')
  for (let g = -12; g < 36; g += 2.4) qF(g, 20.5, 1.2, 0.14, 0, '#d8c860')
  // crosswalk
  for (let k = 0; k < 7; k++) qF(12.9 + k * 0.55, 18.7, 0.3, 3.8, 0, '#cfcad6')
  // Bowling Green, fenced and green, down in the left foreground
  qF(-3, 24, 17, 8, 0, '#3a6a3a')
  for (let k = 0; k < 24; k++) qF(-3 + (k / 24) * 17, 24, 0.7, 8, 0, k % 2 ? '#3f723f' : '#356435')
}

// --- the gothic tower (left): diner and data centre in its base ---------------------------------

function gothicTower(): void {
  const FY = 14 // front plane
  const stone = '#7d7a8c'
  const WG = [-8.5, -1.5] // wing span along gx
  const WH = 72 // wing height
  const D = 1.7 // room depth
  const BK = FY - D // back wall plane
  box(WG[0], 6, 0, WG[1] - WG[0], FY - 6, WH, '#6f6c80')
  qY(FY, WG[0], WG[1], 0, WH, '#4a4658')
  qY(FY, WG[0], WG[1], 33, 37, '#8a8478') // floor slab between diner and data centre
  qY(FY, WG[0], WG[1], WH - 4, WH, '#9a9488') // cornice
  qY(FY, WG[0] - 0.1, WG[1] + 0.1, 0, 1, '#2a2a30')
  // data centre (upper floor of the wing)
  const dz = 37
  roomY(FY, -8.1, -1.9, dz, WH - 5, D, '#0b1220', '#2a2f3e', () => {
    for (let k = 0; k < 7; k++) {
      const gx = -7.8 + k * 0.85
      box(gx, BK + 0.1, dz, 0.6, 0.8, 26, '#1a2236')
      qY(BK + 0.9, gx + 0.08, gx + 0.52, dz + 3, dz + 24, '#10151f')
      const rr = rng(40 + k)
      for (let z = dz + 5; z < dz + 24; z += 2.4) qY(BK + 0.9, gx + 0.14, gx + 0.2 + rr() * 0.26, z, z + 1, rr() > 0.6 ? '#ff5a4a' : '#3ef08a')
    }
    qY(BK, -8.1, -1.9, WH - 11, WH - 9, '#2a6aff') // blue ceiling glow
    qY(BK, -8.1, -1.9, dz + 28, dz + 29, '#3a4560') // cable tray
  })
  for (const [gx, gy] of [[-7.0, FY - 0.4], [-5.8, FY - 0.4], [-4.6, FY - 0.4], [-3.4, FY - 0.4], [-2.6, FY - 0.9]]) stand('server', gx, gy, dz)
  // diner (ground floor)
  const gz = 3
  roomY(FY, -8.1, -1.9, gz, 31, D, '#e8dcc0', '#b04a3e', () => {
    for (let i = 0; i < 16; i++) for (let j = 0; j < 2; j++) if ((i + j) % 2) qF(-8.1 + i * 0.4, BK + j * 0.85, 0.4, 0.85, gz, '#e8e0d0')
    qY(BK, -7.9, -2.4, gz + 8, gz + 9, '#cfd4de') // shelf and pies
    for (let k = 0; k < 6; k++) qY(BK, -7.6 + k * 0.9, -7.1 + k * 0.9, gz + 9, gz + 12, '#e8c860')
    box(-7.9, BK + 0.1, gz, 5.5, 0.7, 8, '#c0392b') // counter
    box(-7.9, BK + 0.1, gz + 8, 5.5, 0.7, 1.2, '#e8e8e8')
    for (let k = 0; k < 6; k++) box(-7.6 + k * 0.9, BK + 0.95, gz, 0.28, 0.28, 5, '#5a5a62') // stools
    for (let k = 0; k < 6; k++) box(-7.7 + k * 0.9, BK + 0.9, gz + 5, 0.5, 0.5, 1, '#c0392b')
    qY(BK, -7.0, -4.6, gz + 17, gz + 25, '#2a1a1a')
    textY('DINER', -6.8, BK, gz + 23, '#ff6a5c')
    qY(BK, -3.5, -2.5, gz + 14, gz + 24, '#3a3a42') // menu board
    box(-3.4, BK + 0.2, gz + 9, 0.4, 0.4, 3, '#cfd4de') // coffee machine
  })
  for (const [gx, gy] of [[-7.0, FY - 0.4], [-5.8, FY - 0.4], [-4.6, FY - 0.4], [-3.4, FY - 0.4], [-2.6, FY - 0.9]]) stand('pantry', gx, gy, gz)
  PLATES.server = pr(-5.2, FY, WH + 10)
  PLATES.pantry = pr(-5.2, FY, -8)
  // the tall gothic tower: piers, lancet windows, string courses, setback crown, spire
  const tx = -1.5
  const TH = 84
  box(tx, 9, 0, 4.5, FY - 9, TH, '#76728a')
  qY(FY, tx, tx + 4.5, 0, TH, '#5e5a72')
  for (const u of [tx + 0.15, tx + 4.2]) qY(FY, u, u + 0.2, 0, TH, shade(stone, 1.15))
  for (let z = 12; z < TH - 12; z += 20) {
    for (let k = 0; k < 3; k++) {
      const u = tx + 0.7 + k * 1.2
      const on = (k + z) % 3 !== 0
      qY(FY, u, u + 0.6, z, z + 9, on ? '#ffd370' : '#2a2a40')
      poly([pr(u, FY, z + 9), pr(u + 0.6, FY, z + 9), pr(u + 0.3, FY, z + 13)], on ? '#ffd370' : '#2a2a40')
    }
    qY(FY, tx, tx + 4.5, z + 15, z + 16.4, shade(stone, 1.2))
  }
  windowsX(tx + 4.5, 9.4, FY - 0.4, 8, TH - 8, 61, 0.5, '#76728a', 0.9, 14)
  const cx0 = tx + 0.5
  const cw = 3.5
  box(cx0, 10, TH, cw, FY - 10 - 1, 14, '#7e7a92')
  qY(FY - 1, cx0, cx0 + cw, TH, TH + 14, '#605c75')
  for (let k = 0; k < 3; k++) qY(FY - 1, cx0 + 0.4 + k * 1.0, cx0 + 0.85 + k * 1.0, TH + 3, TH + 11, k === 1 ? '#ffd370' : '#2a2a40')
  const sw = 2.0
  const sd = 1.6
  const sx = cx0 + (cw - sw) / 2
  const sy = 10.4
  const ST = TH + 14
  const apex = pr(sx + sw / 2, sy + sd / 2, ST + 30)
  poly([pr(sx, sy + sd, ST), pr(sx + sw, sy + sd, ST), apex], '#4f5d78')
  poly([pr(sx + sw, sy + sd, ST), pr(sx + sw, sy, ST), apex], '#364360')
  for (const [gx, gy] of [[sx - 0.2, sy + sd - 0.1], [sx + sw - 0.1, sy + sd - 0.1], [sx + sw - 0.1, sy - 0.1]]) box(gx, gy, ST, 0.3, 0.3, 9, '#8a86a0')
  line(apex.x, apex.y, apex.x, apex.y - 8, '#d8d8e4', 0.5)
  rect(apex.x - 0.5, apex.y - 10, 1, 1, '#ff4a3a')
  // wing roof: water tank, a pigeon on the cornice, and the GREED billboard
  const rt = pr(-3.4, 9.6, WH)
  for (const dx of [-5, 5]) line(rt.x + dx, rt.y, rt.x + dx, rt.y + 10, '#3a2a22', 1)
  cyl(rt.x, rt.y - 2, 6.5, 12, '#8a5a3a')
  poly([{ x: rt.x - 7, y: rt.y - 14 }, { x: rt.x + 7, y: rt.y - 14 }, { x: rt.x, y: rt.y - 21 }], '#4a3022')
  const pg = pr(-8.0, FY - 0.3, WH)
  rect(pg.x, pg.y - 3, 4, 2, '#9a9aa8')
  rect(pg.x + 3, pg.y - 4, 2, 2, '#9a9aa8')
  rect(pg.x + 5, pg.y - 3.5, 1, 0.5, '#e8b030')
  rect(pg.x + 3.5, pg.y - 3.6, 0.5, 0.5, '#101018')
  billboard(-6.2, FY - 0.6, WH)
}

/** Pixel text at 2x, stepping down a +gy wall's slope. */
function textY2(text: string, gx: number, gy: number, z: number, col: string): void {
  let x = pr(gx, gy, z).x
  let y = pr(gx, gy, z).y
  for (const ch of text) {
    c.save()
    c.translate(x, y)
    c.scale(2, 2)
    drawPixelText(c, ch, 0, 0, col)
    c.restore()
    x += 8
    y += 4
  }
}

/** A glowing GREED billboard on a roof: frame, panel and 2x letters on a +gy plane. */
function billboard(gx: number, gy: number, z: number): void {
  const w = 4.4
  for (const g of [gx + 0.3, gx + w - 0.3]) qY(gy, g, g + 0.12, z, z + 10, '#2a2c36')
  const p = pr(gx, gy, z + 26)
  const q = pr(gx + w, gy, z + 26)
  for (let k = 1; k < 5; k++) poly([{ x: p.x - k * 2, y: p.y - k * 2 }, { x: q.x + k * 2, y: q.y - k * 2 }, { x: q.x + k * 2, y: q.y + 26 + k * 2 }, { x: p.x - k * 2, y: p.y + 26 + k * 2 }], 'rgba(255,60,200,0.07)')
  qY(gy, gx, gx + w, z + 8, z + 27, '#160a1c')
  qY(gy, gx, gx + w, z + 26, z + 27, '#ff4ad0')
  qY(gy, gx, gx + w, z + 8, z + 9, '#ff4ad0')
  textY2('GREED', gx + 0.35, gy, z + 24, '#ffd23f')
}

// --- the exchange --------------------------------------------------------------------------------

function nyse(): void {
  const gx0 = 4
  const gx1 = 12
  const gy0 = 5.4
  const gy1 = 15
  const fz = HALL.floorZ
  const cz = HALL.ceilZ
  const FY = gy1
  const roofZ = cz + 6
  const BW = HALL.backX // the hall's back wall
  const cream = '#cfc5ae'
  // the block behind the hall (lobby wing), roof laid over it in slate
  box(gx0, gy0, 0, BW - gx0, gy1 - gy0, roofZ, cream)
  qF(gx0, gy0, BW - gx0, gy1 - gy0, roofZ, '#5a5f72')
  for (let g = gx0 + 0.5; g < BW; g += 0.9) qF(g, gy0, 0.08, gy1 - gy0 - 2.8, roofZ, '#4a4f62')
  // a drum and a copper-green dome over the lobby
  const dc = pr(gx0 + 2.0, gy0 + 4.2, roofZ)
  cyl(dc.x, dc.y, 17, 14, '#cfc5ae')
  for (let k = 0; k < 7; k++) rect(dc.x - 14 + k * 4.5, dc.y - 11, 2, 6, '#4a4358')
  for (let k = 0; k < 9; k++) {
    const rr = 17 * Math.sqrt(1 - Math.pow(k / 9, 2))
    ellipse(dc.x, dc.y - 14 - k * 1.7, rr, rr / 2, shade('#4a9a8a', 0.8 + 0.04 * k))
  }
  rect(dc.x - 0.5, dc.y - 34, 1, 7, '#c9a24a')
  // the hall: open-topped (its roof lifted away), floor slab, end wall, and the cut ends of the walls
  box(BW, gy0, 0, gx1 - BW, gy1 - gy0, fz, cream)
  box(BW, gy0, fz, gx1 - BW, 0.35, roofZ - fz, '#bfb59c') // end wall (its inner face is gy = gy0 + 0.35)
  hall(gy0 + 0.35, gy1 - 0.7)
  box(BW, gy1 - 0.7, fz, gx1 - BW, 0.7, roofZ - fz, cream) // the front wall, seen from outside
  qX(gx1, gy0, gy1, 0, fz - 0.4, '#a89c86')
  // street-level plinth and the wide steps up to the portico
  qY(FY, gx0, gx1, 0, fz, '#9a9080')
  for (let i = 0; i < 5; i++) box(gx0 + 0.3, FY, 0, gx1 - gx0 - 0.6, 0.5 + (4 - i) * 0.5, 1.2 * (i + 1), shade('#d8cfba', 1 - i * 0.03))
  // recessed wall behind the columns, doors, windows
  qY(FY - 0.4, gx0, gx1, fz, cz - 6, '#cabfa8')
  qY(FY - 0.4, gx0 + 3.2, gx0 + 4.8, fz, fz + 22, '#2a1c14')
  qY(FY - 0.4, gx0 + 3.35, gx0 + 4.65, fz + 1, fz + 21, '#3e2a1c')
  for (const gx of [gx0 + 1.0, gx0 + 6.2]) for (const z of [fz + 14, fz + 42]) qY(FY - 0.4, gx, gx + 0.8, z, z + 14, '#4a4358')
  // pilasters at the ends, the six Corinthian columns
  for (const gx of [gx0, gx1 - 0.7]) qY(FY, gx, gx + 0.7, fz, cz - 4, '#d8cdb4')
  for (let i = 0; i < 6; i++) column(gx0 + 1.2 + i * 1.12, FY - 0.15, fz, cz - 6)
  // entablature: architrave, frieze, cornice
  qY(FY, gx0 - 0.15, gx1 + 0.15, cz - 6, cz - 2, '#e8dfca')
  qY(FY, gx0 - 0.15, gx1 + 0.15, cz - 2, cz + 3, '#bfb59c')
  for (let g = gx0; g < gx1; g += 0.5) qY(FY, g, g + 0.14, cz - 1.5, cz + 2.5, '#d6ccb4')
  qY(FY, gx0 - 0.3, gx1 + 0.3, cz + 3, cz + 6.5, '#f0e8d4')
  textY('NYSE', gx0 + 3.45, FY, cz - 5.2, '#8a6a20')
  // the huge draped flag over the central bay
  flag(7.0, 9.0, FY + 0.1, cz - 6, 40)
  // pediment with its sculpted group
  const mid = (gx0 + gx1) / 2
  poly([pr(gx0 - 0.3, FY, cz + 6.5), pr(gx1 + 0.3, FY, cz + 6.5), pr(mid, FY, cz + 32)], '#ece3cf')
  poly([pr(gx0 + 0.6, FY, cz + 8), pr(gx1 - 0.6, FY, cz + 8), pr(mid, FY, cz + 27)], '#a89c84')
  sculpture(gx0, gx1, FY, cz + 8)
  // the portico's gable roof, a slate slope running back from the pediment
  poly([pr(mid, FY, cz + 32), pr(mid, FY - 2.6, cz + 32), pr(gx1 + 0.3, FY - 2.6, cz + 6.5), pr(gx1 + 0.3, FY, cz + 6.5)], '#6a6f82')
  for (const gx of [gx0 - 0.3, gx1 + 0.1]) box(gx, FY - 0.3, cz + 6.5, 0.4, 0.4, 4, '#d8cdb4')
  box(mid - 0.2, FY - 0.3, cz + 32, 0.4, 0.4, 3, '#d8cdb4')
  PLATES.dev = pr(10.2, gy0, cz + 20)
  // standing places on the floor and on the balcony
  for (const [gx, gy] of [
    [9.6, 8.1], [10.8, 8.1], [11.6, 8.4], [9.6, 9.7], [10.8, 9.5], [11.6, 10.0],
    [9.6, 11.3], [10.8, 11.0], [11.6, 11.5], [10.2, 10.4], [11.2, 9.0], [10.2, 8.9]
  ]) stand('dev', gx, gy, fz)
  for (const gy of [6.8, 8.2, 9.6]) stand('dev', BW + 0.7, gy, BALC)
}

function column(gx: number, gy: number, z0: number, z1: number): void {
  const p = pr(gx, gy, z0)
  const top = p.y - (z1 - z0)
  const x = p.x - 4.5
  rect(x - 1.5, p.y - 2, 12, 2, '#cfc5ac') // plinth
  rect(x - 0.5, p.y - 3.5, 10, 1.5, '#d8cdb4')
  rect(x, top, 9, p.y - top - 3.5, '#e6dcc6')
  rect(x + 6, top, 3, p.y - top - 3.5, '#bcb199') // shadow side
  rect(x, top, 1.5, p.y - top - 3.5, '#f4ecd8') // highlight
  for (let k = 1; k < 5; k++) rect(x + k * 1.8, top, 0.5, p.y - top - 3.5, '#cfc5ac') // flutes
  rect(x - 1.5, top - 1.5, 12, 1.5, '#e0d6bf') // capital: abacus
  rect(x - 0.5, top, 10, 3, '#d4c9ae')
  for (let k = 0; k < 4; k++) rect(x + 0.5 + k * 2.2, top + 0.5, 1, 2.5, '#b8ad92') // acanthus
}

function flag(g0: number, g1: number, gy: number, ztop: number, len: number): void {
  const stripes = 13
  for (let g = g0; g < g1 - 0.001; g += 0.125) {
    const u = (g - g0) / (g1 - g0)
    const sag = Math.sin(u * Math.PI * 2.2) * 2.2 + (u > 0.5 ? 1.5 : 0)
    for (let s = 0; s < stripes; s++) {
      const za = ztop - (s * len) / stripes + sag * 0.25
      const zb = ztop - ((s + 1) * len) / stripes + sag * 0.25
      const red = s % 2 === 0
      const wave = 0.86 + 0.14 * Math.sin(u * 9 + s * 0.2)
      qY(gy, g, g + 0.14, zb - sag * 0.5, za - sag * 0.5, shade(red ? '#c0392b' : '#f2efe6', wave))
    }
    // the canton in the upper-left corner
    if (u < 0.45) qY(gy, g, g + 0.14, ztop - (7 * len) / stripes - sag * 0.5, ztop - sag * 0.5 + sag * 0.25, shade('#2a3a8a', 0.9 + 0.1 * Math.sin(u * 9)))
  }
  const r = rng(3)
  for (let i = 0; i < 12; i++) {
    const u = 0.04 + r() * 0.38
    const z = ztop - 1.5 - r() * 12
    const p = pr(g0 + u * (g1 - g0), gy, z)
    rect(p.x, p.y, 0.5, 0.5, '#f2efe6')
  }
  // grommet cord
  const t = pr(g0, gy, ztop + 0.6)
  const t2 = pr(g1, gy, ztop + 0.6)
  line(t.x, t.y, t2.x, t2.y, '#2a1c14', 0.5)
}

function sculpture(gx0: number, gx1: number, FY: number, zb: number): void {
  const mid = (gx0 + gx1) / 2
  // Integrity at the centre, flanked by seated and reclining figures that shrink toward the corners
  const fig = (gx: number, h: number, w: number, tone: string): void => {
    const p = pr(gx, FY, zb + 0.6)
    rect(p.x - w / 2, p.y - h, w, h, tone)
    rect(p.x - w / 4 - 0.5, p.y - h - 2.2, w / 2 + 1, 2.2, shade(tone, 1.08)) // head
  }
  fig(mid, 12, 3.6, '#f4ecd8')
  for (const [d, h] of [[0.7, 8], [1.3, 7], [1.9, 6], [2.5, 4.5], [3.1, 3.2]] as Array<[number, number]>) {
    fig(mid - d, h, 2.6, '#e8dfca')
    fig(mid + d, h, 2.6, '#dcd2bb')
  }
  const lp = pr(mid - 3.2, FY, zb + 0.6)
  rect(lp.x - 4, lp.y - 2, 8, 2, '#e8dfca')
}

// --- the trading floor ---------------------------------------------------------------------------

function hall(ga: number, gb: number): void {
  const fz = HALL.floorZ
  const cz = HALL.ceilZ
  const gxa = HALL.backX
  const gxb = 12
  // floor boards and the two walls we see
  qF(gxa, ga, gxb - gxa, gb - ga, fz, '#8a7355')
  for (let g = ga; g < gb; g += 0.6) qF(gxa, g, gxb - gxa, 0.06, fz, '#6e5a42')
  qX(gxa, ga, gb, fz, cz, '#54443a') // back wall (faces +gx)
  qY(ga, gxa, gxb, fz, cz, '#5e4e42') // end wall (faces +gy)
  qX(gxa, ga, gb, fz + 26, fz + 27, '#2a2018')
  // arched windows high on the back wall, glowing with the dusk
  for (let g = ga + 0.5; g < gb - 1.4; g += 1.55) {
    qX(gxa, g, g + 0.9, fz + 66, fz + 76, '#e8a36a')
    poly([pr(gxa, g, fz + 76), pr(gxa, g + 0.9, fz + 76), pr(gxa, g + 0.45, fz + 80)], '#e8a36a')
    qX(gxa, g + 0.43, g + 0.47, fz + 66, fz + 80, '#54443a')
  }
  // price boards between the balcony and the ticker, with live candles
  const rr = rng(21)
  qX(gxa, ga + 0.3, gb - 0.3, fz + 40, fz + 56, '#07090e')
  for (let b = 0; b < 8; b++) {
    const g = ga + 0.4 + b * 0.96
    qX(gxa, g, g + 0.84, fz + 41.5, fz + 54.5, '#0c1422')
    let py = fz + 44 + rr() * 3
    let pg = g + 0.05
    for (let k = 0; k < 6; k++) {
      const ny = fz + 43 + rr() * 9
      const a = pr(gxa, pg, py)
      const bb = pr(gxa, pg + 0.13, ny)
      line(a.x, a.y, bb.x, bb.y, ny >= py ? '#35e08a' : '#ff5a4a', 0.5)
      pg += 0.13
      py = ny
    }
  }
  // the giant ticker band along the back wall and round the corner onto the end wall
  qX(gxa, ga, gb, fz + 57, fz + 65, '#05070c')
  qX(gxa, ga, gb, fz + 56, fz + 57, '#c9a24a')
  qX(gxa, ga, gb, fz + 65, fz + 66, '#c9a24a')
  qY(ga, gxa, gxb, fz + 57, fz + 65, '#05070c')
  qY(ga, gxa, gxb, fz + 56, fz + 57, '#c9a24a')
  qY(ga, gxa, gxb, fz + 65, fz + 66, '#c9a24a')
  const syms: Array<[string, string, string]> = [
    ['PXBS', '+2.7', '#35e08a'], ['ORCA', '-1.2', '#ff5a4a'], ['MOON', '+9.9', '#35e08a'], ['HODL', '+0.4', '#35e08a'],
    ['BULL', '-3.3', '#ff5a4a'], ['SELL', '-9.9', '#ff5a4a'], ['TOWR', '+1.8', '#35e08a'], ['GREED', '+8', '#ffd23f']
  ]
  let tg = 11.0
  for (const [s, ch, col] of syms) {
    if (tg < ga + 1.6) break
    textX(s, gxa, tg, fz + 63, '#ffb830')
    textX(ch, gxa, tg - 0.25 * (s.length + 0.8), fz + 63, col)
    tg -= 0.25 * (s.length + ch.length + 2.2)
  }
  let te = gxa + 0.1
  for (const [s, ch, col] of syms.slice(2)) {
    if (te > gxb - 1.9) break
    textY(s, te, ga, fz + 63, '#ffb830')
    textY(ch, te + 0.25 * (s.length + 0.8), ga, fz + 63, col)
    te += 0.25 * (s.length + ch.length + 2.2)
  }
  // end wall: a big clock and more boards
  qY(ga, gxa + 0.4, gxb - 0.4, fz + 24, fz + 50, '#07090e')
  for (let b = 0; b < 3; b++) qY(ga, gxa + 0.55 + b * 1.15, gxa + 1.55 + b * 1.15, fz + 26, fz + 48, b % 2 ? '#0e2a1c' : '#2a0e12')
  // booths and telephone banks under the balcony
  qX(gxa, ga, gb, fz, fz + 26, '#2a2018')
  for (let g = ga + 0.3; g < gb - 0.6; g += 0.85) {
    qX(gxa, g, g + 0.6, fz + 2, fz + 22, '#14100c')
    qX(gxa, g + 0.05, g + 0.55, fz + 20, fz + 21.6, '#e8a840')
  }
  // balcony along the back wall, with railing
  const bd = 1.4
  qF(gxa, ga, bd, gb - ga, BALC, '#7a6244')
  qX(gxa + bd, ga, gb, BALC - 4.5, BALC, '#3c2e22')
  for (let g = ga + 0.1; g < gb; g += 0.5) qX(gxa + bd, g, g + 0.08, BALC, BALC + 7, '#c9a24a')
  qX(gxa + bd, ga, gb, BALC + 6.6, BALC + 7.6, '#d8b85a')
  // chandeliers hanging from the (absent) ceiling beams
  for (const g of [7, 10.5]) for (const gx of [10.5]) {
    const p = pr(gx, g, cz)
    line(p.x, p.y, p.x, p.y + 9, '#c9a24a', 0.5)
    rect(p.x - 3, p.y + 9, 6, 1, '#ffe9a0')
    rect(p.x - 1.5, p.y + 10, 3, 1, '#ffd370')
  }
  // trading posts: round, ringed overhead by monitors; positions follow the ambient's desk grid
  const grid = floorGrid()
  const posts: Pt[] = []
  for (const gx of [2.4, 5.85, 9.3]) for (const gy of [2.75, 5.75]) posts.push(grid(gx, gy))
  posts.sort((a, b) => a.y - b.y)
  for (const p of posts) tradingPost(p)
  // paper strewn about
  const pp = rng(18)
  for (let i = 0; i < 80; i++) {
    const gx = gxa + 0.2 + pp() * (gxb - gxa - 0.4)
    const gy = ga + 0.3 + pp() * (gb - ga - 0.6)
    const q = pr(gx, gy, fz)
    rect(q.x, q.y, pp() > 0.5 ? 2 : 1.5, 1, pp() > 0.8 ? '#ffe9a0' : '#ece8dc')
  }
}

/** Position on the trading floor of a point on the ambient's 11 x 8 grid, as bitmap pixels. */
function floorGrid(): (gx: number, gy: number) => Pt {
  const m = floorMap()
  return (gx, gy) => ({ x: m.o.x + (gx / 11) * m.ex.x + (gy / 8) * m.ey.x, y: m.o.y + (gx / 11) * m.ex.y + (gy / 8) * m.ey.y })
}

function tradingPost(p: Pt): void {
  const ring = (back: boolean): void => {
    for (let k = 0; k < 7; k++) {
      const th = (k / 7) * Math.PI * 2
      const s = Math.sin(th)
      if ((s < 0) !== back) continue
      const mx = p.x + Math.cos(th) * 10
      const my = p.y - 40 + s * 5
      rect(mx - 2.5, my - 2, 5, 4, '#10151f')
      rect(mx - 2, my - 1.5, 4, 3, k % 2 ? '#35e08a' : '#ffb830')
      rect(mx - 1.5, my - 0.5, 1, 0.5, '#0a2a1a')
      rect(mx, my + 0.5, 1.5, 0.5, '#ff5a4a')
    }
  }
  line(p.x, p.y - 60, p.x, p.y - 12, '#2a2f3c', 1) // hanging pole
  ring(true)
  // the round post and its brass rail
  cyl(p.x, p.y, 8, 10, '#5a3a28')
  ellipse(p.x, p.y - 10, 6.5, 3.25, '#7a5238')
  ellipse(p.x, p.y - 10, 4, 2, '#3a2a20')
  rect(p.x - 3, p.y - 12, 2, 1, '#ece8dc') // blotter
  rect(p.x + 1, p.y - 11.5, 1.5, 1, '#c0392b')
  ring(false)
  ellipse(p.x, p.y - 36, 11, 5.5, 'rgba(255,200,120,0.08)')
}

// --- the right-hand tower: the bar below, the boardroom above ----------------------------------

function midTower(): void {
  const FY = 8
  const gx0 = 17
  const gx1 = 22
  const LH = 110
  const D = 1.7
  // lower body, with the bar cut into its ground floor
  box(gx0, 0, 0, gx1 - gx0, FY, LH, '#6a6f86')
  qY(FY, gx0, gx1, 0, LH, '#4c5068')
  qY(FY, gx0, gx1, 33, 37, '#8a8478')
  qY(FY, gx0, gx1, LH - 4, LH, '#8a8478')
  qY(FY, gx0 - 0.1, gx1 + 0.1, 0, 1, '#2a2a30')
  const bz = 3
  const BK = FY - D
  roomY(FY, gx0 + 0.4, gx1 - 0.4, bz, 32, D, '#3a2028', '#5a3a2a', () => {
    qY(BK, gx0 + 0.5, gx1 - 0.5, bz + 9, bz + 28, '#2a1418') // back bar
    qY(BK, gx0 + 0.9, gx1 - 0.9, bz + 14, bz + 24, '#6a5a64') // mirror
    box(gx0 + 0.6, BK + 0.1, bz, gx1 - gx0 - 1.2, 0.6, 9, '#5a3a28')
    for (let k = 0; k < 8; k++) box(gx0 + 0.9 + k * 0.45, BK + 0.2, bz + 12, 0.18, 0.18, 4 + (k % 3), ['#2f8f4a', '#c9a24a', '#8a2a2e'][k % 3])
    box(gx0 + 0.6, BK + 0.8, bz, gx1 - gx0 - 1.6, 0.6, 8, '#5a2a2e') // counter
    box(gx0 + 0.6, BK + 0.8, bz + 8, gx1 - gx0 - 1.6, 0.6, 1.2, '#c9a24a')
    for (let k = 0; k < 4; k++) box(gx0 + 1.0 + k * 0.95, BK + 1.35, bz, 0.3, 0.3, 5, '#3a3a42') // stools
    textY('BAR', gx0 + 0.8, BK, bz + 28, '#5ae8ff')
    textY('SELL', gx0 + 2.6, BK, bz + 28, '#ff4a3a')
    for (const g of [gx0 + 1.2, gx0 + 2.8, gx0 + 3.8]) {
      const q = pr(g, BK + 0.9, 32)
      line(q.x, q.y, q.x, q.y + 3, '#8a8478', 0.5)
      rect(q.x - 1.5, q.y + 3, 3, 1.5, '#ffd370')
    }
    box(gx1 - 1.3, BK + 0.1, bz, 0.6, 0.5, 11, '#c0392b') // jukebox
    qY(BK + 0.6, gx1 - 1.25, gx1 - 0.75, bz + 6, bz + 10, '#ffb830')
  })
  for (const gx of [gx0 + 1.1, gx0 + 2.1, gx0 + 3.1, gx0 + 3.9]) stand('lounge', gx, FY - 0.4, bz)
  windowsY(FY, gx0 + 0.3, gx1 - 0.3, 42, LH - 6, 91, 0.45, '#4c5068', 0.8, 11)
  windowsX(gx1, 0.4, FY - 0.3, 6, LH - 6, 97, 0.4, '#6a6f86', 0.9, 11)
  // second body, set back: the boardroom floor
  const g0 = gx0 + 0.5
  const g1 = gx1 - 0.5
  const fy2 = FY - 1.2
  const BH = 48
  box(g0, 1.2, LH, g1 - g0, fy2 - 1.2, BH, '#707590')
  qY(fy2, g0, g1, LH, LH + BH, '#4c5068')
  qY(fy2, g0, g1, LH + BH - 4, LH + BH, '#8a8478')
  const rz = LH + 6
  const BK2 = fy2 - D
  roomY(fy2, g0 + 0.3, g1 - 0.3, rz, rz + 36, D, '#4a3220', '#6a4a30', () => {
    qY(BK2, g0 + 0.4, g1 - 0.4, rz + 6, rz + 33, '#e07a5a') // dusk glass behind the table
    qY(BK2, g0 + 0.4, g1 - 0.4, rz + 6, rz + 17, '#7a4a6a')
    for (let k = 0; k < 6; k++) qY(BK2, g0 + 0.5 + k * 0.7, g0 + 0.9 + k * 0.7, rz + 6, rz + 10 + (k * 7) % 11, '#2a2448')
    for (let k = 0; k < 4; k++) qY(BK2, g0 + 0.3 + k * 1.2, g0 + 0.36 + k * 1.2, rz + 6, rz + 33, '#2a2a30')
    box(g0 + 0.7, BK2 + 0.2, rz, g1 - g0 - 1.8, 1.0, 5, '#7a5238') // long table
    for (let k = 0; k < 4; k++) box(g0 + 1.1 + k * 0.9, BK2 + 1.25, rz, 0.4, 0.3, 4, '#2a2a32')
    for (let k = 0; k < 3; k++) qF(g0 + 1.2 + k * 1.0, BK2 + 0.3, 0.4, 0.3, rz + 5, '#ece8dc')
    box(g1 - 1.6, BK2 + 0.4, rz + 5, 0.35, 0.18, 2.4, '#141414') // the Gekko brick phone
    const a1 = pr(g1 - 1.5, BK2 + 0.5, rz + 7.4)
    line(a1.x, a1.y, a1.x, a1.y - 5, '#cfd4de', 0.5)
    qX(g0 + 0.3, BK2, fy2 - 0.2, rz + 14, rz + 30, '#05080c') // wall screen with a rising chart
    for (let k = 0; k < 5; k++) {
      const q = pr(g0 + 0.3, BK2 + 0.1 + k * 0.28, rz + 16 + k * 2.2)
      rect(q.x, q.y, 0.7, 0.7, '#35e08a')
    }
  })
  for (const gx of [g0 + 1.0, g0 + 2.0, g0 + 3.0, g0 + 3.8]) stand('meeting', gx, fy2 - 0.4, rz)
  // stepped crown, water tank and antenna
  const t3 = LH + BH
  box(g0 + 0.8, 2.2, t3, g1 - g0 - 1.6, fy2 - 3.4, 16, '#7a7f98')
  windowsY(fy2 - 1.2, g0 + 1.1, g1 - 1.1, t3 + 3, t3 + 15, 73, 0.5, '#7a7f98', 0.8, 9)
  box(g0 + 1.4, 3.0, t3 + 16, g1 - g0 - 2.8, 2.4, 12, '#858aa4')
  const ap = pr(g0 + 1.9, 4.2, t3 + 28)
  line(ap.x, ap.y, ap.x, ap.y - 22, '#d8d8e4', 0.5)
  rect(ap.x - 0.5, ap.y - 24, 1, 1, '#ff4a3a')
  const tk = pr(gx0 + 0.6, 4.2, LH)
  for (const dx of [-4, 4]) line(tk.x + dx, tk.y, tk.x + dx, tk.y + 9, '#3a2a22', 1)
  cyl(tk.x, tk.y - 1, 6, 12, '#8a5a3a')
  poly([{ x: tk.x - 6.5, y: tk.y - 13 }, { x: tk.x + 6.5, y: tk.y - 13 }, { x: tk.x, y: tk.y - 19 }], '#4a3022')
  PLATES.meeting = pr((g0 + g1) / 2, fy2, LH + BH + 8)
  PLATES.lounge = pr((gx0 + gx1) / 2, FY, -9)
}

// --- the street ------------------------------------------------------------------------------------

function streetLife(): void {
  // manhole steam (static puffs)
  for (const [gx, gy] of [[14.6, 12.6], [14.2, 5.5], [3.0, 20.6]] as Array<[number, number]>) {
    const p = pr(gx, gy, 0)
    ellipse(p.x, p.y, 3, 1.5, '#15131c')
    for (let k = 0; k < 7; k++) {
      const a = 0.5 - k * 0.06
      c.fillStyle = `rgba(235,235,245,${a})`
      c.beginPath()
      c.arc(p.x + Math.sin(k * 1.7) * 3 + k * 0.8, p.y - 4 - k * 5, 2.6 + k * 0.6, 0, Math.PI * 2)
      c.fill()
    }
  }
  // lamp-post at the corner of Broad and Wall, with a warm pool of light
  lamp(pr(12.4, 18.0, 0))
  lamp(pr(16.9, 11, 0))
}

function lamp(p: Pt): void {
  ellipse(p.x, p.y, 14, 7, 'rgba(255,214,120,0.12)')
  rect(p.x - 1, p.y - 34, 2, 34, '#1a1c24')
  rect(p.x - 2.5, p.y - 3, 5, 3, '#2a2c36')
  rect(p.x - 1, p.y - 36, 7, 1, '#1a1c24')
  rect(p.x + 4, p.y - 35.5, 3, 2.5, '#ffe9a0')
  c.fillStyle = 'rgba(255,230,150,0.25)'
  c.beginPath()
  c.arc(p.x + 5.5, p.y - 34, 6, 0, Math.PI * 2)
  c.fill()
}

function foreground(): void {
  federalHall()
  bull()
  hotdog()
  cab(2.6, 19.0, 'x')
  cab(13.5, 4.0, 'y')
  cab(8.4, 21.0, 'x')
  // the Bowling Green fence
  for (let k = 0; k <= 9; k++) {
    const p = pr(-3 + k * 17 / 16, 24, 0)
    rect(p.x - 0.25, p.y - 4, 0.5, 4, '#1a1c24')
  }
  // park trees
  for (const [gx, gy] of [[-1.5, 29], [6.0, 29.5]] as Array<[number, number]>) {
    const p = pr(gx, gy, 0)
    rect(p.x - 1, p.y - 14, 2, 14, '#4a3222')
    for (const [dx, dy, r] of [[0, -22, 9], [-6, -17, 6], [6, -17, 6], [0, -28, 6]] as Array<[number, number, number]>) {
      c.fillStyle = '#2a6a3c'
      c.beginPath()
      c.arc(p.x + dx, p.y + dy, r, 0, Math.PI * 2)
      c.fill()
      c.fillStyle = '#35824a'
      c.beginPath()
      c.arc(p.x + dx - 2, p.y + dy - 2, r * 0.6, 0, Math.PI * 2)
      c.fill()
    }
  }
}

function federalHall(): void {
  // Federal Hall: a Greek temple front on a high base, steps, and Washington on his plinth
  const gx0 = 17.4
  const gx1 = 22
  const gy0 = 12.4
  const gy1 = 16.4
  const bh = 6
  const wh = 28
  box(gx0, gy0, 0, gx1 - gx0, gy1 - gy0, bh + wh, '#b6ae98')
  qY(gy1, gx0, gx1, 0, bh, '#a09884') // base
  qY(gy1, gx0, gx1, bh, bh + wh, '#8f8772') // shadowed cella wall behind the columns
  for (let i = 0; i < 5; i++) box(gx0 + 0.3 - i * 0.0, gy1, 0, gx1 - gx0 - 0.6, 0.4 + (4 - i) * 0.4, (i + 1) * 1.2, shade('#d8d0ba', 1 - i * 0.03))
  for (let i = 0; i < 6; i++) {
    const p = pr(gx0 + 0.7 + i * 0.64, gy1 + 0.0, bh)
    rect(p.x - 2.5, p.y - wh, 5, wh, '#e6dcc6')
    rect(p.x + 1, p.y - wh, 1.5, wh, '#bcb199')
    rect(p.x - 3, p.y - wh - 1.5, 6, 1.5, '#d8cdb4')
    rect(p.x - 3, p.y - 1.5, 6, 1.5, '#d8cdb4')
  }
  qY(gy1, gx0 - 0.2, gx1 + 0.2, bh + wh, bh + wh + 4, '#e0d6c0')
  const mid = (gx0 + gx1) / 2
  poly([pr(gx0 - 0.3, gy1, bh + wh + 4), pr(gx1 + 0.3, gy1, bh + wh + 4), pr(mid, gy1, bh + wh + 15)], '#e8dfca')
  poly([pr(gx0 + 0.5, gy1, bh + wh + 5.5), pr(gx1 - 0.5, gy1, bh + wh + 5.5), pr(mid, gy1, bh + wh + 12)], '#a89c84')
  poly([pr(mid, gy1, bh + wh + 15), pr(mid, gy0, bh + wh + 15), pr(gx1 + 0.3, gy0, bh + wh + 4), pr(gx1 + 0.3, gy1, bh + wh + 4)], '#7a7f90')
  // Washington in bronze on his plinth, at the foot of the steps
  const s = pr(19.7, 17.0, 4.8)
  rect(s.x - 4, s.y - 7, 8, 7, '#8a8478')
  rect(s.x - 3, s.y - 9, 6, 2, '#a8a290')
  rect(s.x - 2, s.y - 20, 4, 11, '#6a8a5a')
  rect(s.x - 1.5, s.y - 23, 3, 3, '#7a9a6a')
  rect(s.x + 2, s.y - 18, 3, 1, '#6a8a5a')
}

function bull(): void {
  // The Charging Bull, head down, charging towards +gx: built from iso boxes on a low plinth
  const gx = 6.4
  const gy = 25.9
  box(gx - 0.2, gy - 0.2, 0, 3.0, 1.6, 1.4, '#6a6672') // plinth
  const br = '#a0702a'
  const z = 1.4
  for (const [lx, ly] of [[0.05, 0.2], [0.05, 1.0], [1.75, 0.15], [1.75, 1.05]] as Array<[number, number]>) box(gx + lx, gy + ly, z, 0.3, 0.3, 7, '#4a2e10') // legs
  box(gx - 0.05, gy + 0.2, z + 6, 0.8, 1.1, 9.5, br) // haunches
  box(gx + 0.6, gy + 0.3, z + 6.5, 0.9, 0.9, 8.5, shade(br, 0.9)) // waist
  box(gx + 1.3, gy + 0.1, z + 6, 0.9, 1.3, 13, shade(br, 1.12)) // great shoulder hump
  box(gx + 2.1, gy + 0.3, z + 5, 0.7, 0.9, 8, shade(br, 1.2)) // lowered head
  box(gx + 2.7, gy + 0.4, z + 4, 0.35, 0.7, 4.5, '#e0b060') // muzzle
  box(gx + 2.35, gy - 0.05, z + 12.5, 0.2, 0.2, 3.4, '#f4f0dc') // horns, curving forward
  box(gx + 2.35, gy + 1.15, z + 12.5, 0.2, 0.2, 3.4, '#f4f0dc')
  box(gx + 2.55, gy - 0.05, z + 15, 0.35, 0.2, 1.0, '#f4f0dc')
  box(gx + 2.55, gy + 1.15, z + 15, 0.35, 0.2, 1.0, '#f4f0dc')
  box(gx - 0.25, gy + 0.6, z + 8, 0.14, 0.14, 7, '#4a2e10') // tail, lashing up
}

function hotdog(): void {
  const p = pr(2.4, 17.6, 0)
  rect(p.x - 7, p.y - 11, 14, 8, '#c0392b')
  rect(p.x - 7, p.y - 11, 14, 1, '#e8e8e8')
  rect(p.x - 7, p.y - 6, 14, 2, '#8a2218')
  rect(p.x - 6, p.y - 3, 3, 3, '#1a1c24')
  rect(p.x + 3, p.y - 3, 3, 3, '#1a1c24')
  rect(p.x + 7, p.y - 9, 4, 1, '#cfd4de') // handle
  rect(p.x - 1, p.y - 25, 1, 14, '#cfd4de') // umbrella pole
  cpoly([[p.x - 12, p.y - 24], [p.x + 12, p.y - 24], [p.x, p.y - 31]], '#ffd23f')
  for (let k = 0; k < 4; k++) cpoly([[p.x - 12 + k * 6.4, p.y - 24], [p.x - 8.8 + k * 6.4, p.y - 24], [p.x, p.y - 31]], k % 2 ? '#ffd23f' : '#c0392b')
  rect(p.x - 4, p.y - 13, 5, 1.6, '#d9a24a') // buns
  rect(p.x - 4, p.y - 13.6, 5, 0.8, '#c0392b') // sausage
  drawPixelText(c, 'HOT DOG', p.x - 14, p.y + 1, '#ffd23f')
}

/** A yellow cab built from iso boxes, lying along gx (axis 'x') or gy (axis 'y'). */
function cab(gx: number, gy: number, axis: 'x' | 'y'): void {
  const L = 1.9
  const Wd = 0.9
  const w = axis === 'x' ? L : Wd
  const d = axis === 'x' ? Wd : L
  const yel = '#f2c32a'
  ellipse(pr(gx + w / 2, gy + d / 2, 0).x, pr(gx + w / 2, gy + d / 2, 0).y + 1, 17, 5, 'rgba(0,0,0,0.28)')
  // wheels first (they sit under the body)
  const wheel = (wx: number, wy: number): void => box(wx, wy, 0, axis === 'x' ? 0.42 : 0.2, axis === 'x' ? 0.2 : 0.42, 3.2, '#14141c')
  if (axis === 'x') for (const u of [0.25, L - 0.67]) for (const v of [-0.02, Wd - 0.18]) wheel(gx + u, gy + v)
  else for (const u of [0.25, L - 0.67]) for (const v of [-0.02, Wd - 0.18]) wheel(gx + v, gy + u)
  box(gx, gy, 2.5, w, d, 5.5, yel) // body
  const cw = axis === 'x' ? L * 0.5 : Wd * 0.86
  const cd = axis === 'x' ? Wd * 0.86 : L * 0.5
  const cx = gx + (w - cw) / 2 + (axis === 'x' ? -0.1 : 0)
  const cy = gy + (d - cd) / 2 + (axis === 'y' ? -0.1 : 0)
  box(cx, cy, 8, cw, cd, 4, shade(yel, 1.04)) // cabin
  // glass on the two visible faces of the cabin
  qY(cy + cd, cx + 0.1, cx + cw - 0.1, 8.7, 11.2, '#39465e')
  qX(cx + cw, cy + 0.1, cy + cd - 0.1, 8.7, 11.2, '#2a3550')
  box(cx + cw / 2 - 0.2, cy + cd / 2 - 0.15, 12, 0.4, 0.3, 1.5, '#fff2b0') // TAXI light
  // checker stripe along the flank and the lamps
  if (axis === 'x') {
    for (let k = 0; k < 6; k++) qY(gy + d, gx + 0.15 + k * 0.38, gx + 0.15 + k * 0.38 + 0.19, 5.0, 5.8, k % 2 ? '#101018' : yel)
    qX(gx + w, gy + 0.1, gy + 0.35, 4.6, 6.2, '#fff2b0')
    qX(gx + w, gy + d - 0.35, gy + d - 0.1, 4.6, 6.2, '#fff2b0')
  } else {
    for (let k = 0; k < 6; k++) qX(gx + w, gy + 0.15 + k * 0.38, gy + 0.15 + k * 0.38 + 0.19, 5.0, 5.8, k % 2 ? '#101018' : yel)
    qY(gy + d, gx + 0.1, gx + 0.35, 4.6, 6.2, '#fff2b0')
    qY(gy + d, gx + w - 0.35, gx + w - 0.1, 4.6, 6.2, '#c0392b')
  }
}

// --- finishing touches ---------------------------------------------------------------------------

/** Long dusk shadows thrown down-right across the street (drawn right after the ground). */
function shadows(): void {
  const sh = 'rgba(10,8,34,0.3)'
  qF(12, 5.4, 4.2, 9.8, 0, sh) // the exchange across Broad Street
  qF(4, 15, 8, 2.6, 0, sh) // the steps' shade
  qF(22, 12.4, 2.6, 4.6, 0, sh) // Federal Hall
  qF(12.6, 17.6, 4.6, 2.4, 0, 'rgba(10,8,34,0.18)')
}

function person(x: number, y: number, coat: string, hair = '#2a1c14', dir = 1): void {
  rect(x - 2, y - 1, 4, 1, 'rgba(0,0,0,0.25)')
  rect(x - 1.5, y - 5, 1, 4.5, '#1d2230') // legs
  rect(x + 0.5, y - 5, 1, 4.5, '#1d2230')
  rect(x - 2, y - 10, 4, 5.5, coat) // body
  rect(x - 2.5 + (dir > 0 ? 3.5 : 0), y - 9.5, 1, 3.5, shade(coat, 0.8)) // arm
  rect(x - 1.5, y - 13, 3, 3, '#e8c8a0') // head
  rect(x - 1.5, y - 13.5, 3, 1.2, hair)
}

function extras(): void {
  // pedestrians on the pavement, at the crossing and up the exchange's steps
  const crowd: Array<[number, number, number, string, string]> = [
    [13.4, 18.3, 0, '#c0392b', '#2a1c14'], [14.3, 18.4, 0, '#2b3350', '#d9b878'], [15.2, 18.3, 0, '#40302c', '#101018'],
    [16.0, 20.6, 0, '#86b2de', '#5a3a1c'], [14.5, 21.4, 0, '#e0764a', '#101018'], [13.1, 22.1, 0, '#33353d', '#2a1c14'],
    [5.5, 17.6, 0, '#2b3350', '#2a1c14'], [7.2, 16.7, 0, '#d98ac0', '#6a3a1c'], [9.0, 17.1, 0, '#33353d', '#101018'],
    [10.6, 16.2, 0, '#c9c2ae', '#2a1c14'], [6.6, 15.9, 0, '#7fd08a', '#2a1c14'], [1.4, 17.9, 0, '#86b2de', '#101018'],
    [5.0, 22.8, 0, '#d6c04a', '#2a1c14'], [11.0, 23.2, 0, '#2b3350', '#d9b878'], [22.8, 17.9, 0, '#40302c', '#101018']
  ]
  crowd.sort((a, b) => a[0] + a[1] - (b[0] + b[1]))
  for (const [gx, gy, , coat, hair] of crowd) {
    const p = pr(gx, gy, gy > 15.4 && gy < 17.4 && gx > 4.3 && gx < 11.7 ? (17.6 - gy) * 1.9 : 0)
    person(p.x, p.y, coat, hair)
  }
  // street trees along the near pavement, a bench and a lamp in Bowling Green
  for (const [gx, gy] of [[-3.5, 17.9], [0, 17.9]] as Array<[number, number]>) tree(pr(gx, gy, 0), 0.8)
  const bn = pr(2.0, 28.5, 0)
  rect(bn.x - 7, bn.y - 5, 14, 1.5, '#8a5a3a')
  rect(bn.x - 7, bn.y - 9, 14, 1.5, '#8a5a3a')
  rect(bn.x - 7, bn.y - 5, 1, 5, '#2a2a30')
  rect(bn.x + 6, bn.y - 5, 1, 5, '#2a2a30')
  lamp(pr(10.5, 24.6, 0))
  // street signs on the far corner
  const sg = pr(6.4, 18.5, 0)
  rect(sg.x - 0.5, sg.y - 28, 1, 28, '#2a2c36')
  rect(sg.x - 9, sg.y - 31, 18, 5, '#1f7a4a')
  rect(sg.x - 9, sg.y - 31, 18, 0.5, '#e8efe8')
  drawPixelText(c, 'WALL', sg.x - 8, sg.y - 30, '#f2f4fa')
  rect(sg.x - 9, sg.y - 25.5, 18, 5, '#1f7a4a')
  drawPixelText(c, 'BROAD', sg.x - 8.5, sg.y - 24.5, '#f2f4fa')
  // pigeons on the pavement
  for (const [gx, gy] of [[14.0, 17.9], [8.3, 18.0], [10.2, 22.9]] as Array<[number, number]>) {
    const p = pr(gx, gy, 0)
    rect(p.x - 1.5, p.y - 2.5, 3, 1.8, '#8e8e9c')
    rect(p.x + 1, p.y - 3.4, 1.4, 1.2, '#7a7a88')
    rect(p.x + 2.4, p.y - 3, 0.6, 0.4, '#e8b030')
  }
  // roof furniture on the exchange: chimneys and the flagpole with its Stars and Stripes
  box(7.0, 6.6, 90, 0.6, 0.6, 7, '#8a4a3a')
  const fp = pr(4.6, 6.2, 90)
  line(fp.x, fp.y, fp.x, fp.y - 32, '#cfd4de', 0.5)
  for (let i = 0; i < 5; i++) rect(fp.x + 0.5, fp.y - 32 + i * 1.6, 9 - Math.sin(i) * 0.6, 1.6, i % 2 ? '#f2efe6' : '#c0392b')
  rect(fp.x + 0.5, fp.y - 32, 4, 3.2, '#2a3a8a')
}

function tree(p: Pt, k: number): void {
  rect(p.x - 1, p.y - 14 * k, 2, 14 * k, '#4a3222')
  for (const [dx, dy, r] of [[0, -22, 8], [-5, -17, 5.5], [5, -17, 5.5], [0, -27, 5.5]] as Array<[number, number, number]>) {
    c.fillStyle = '#2a6a3c'
    c.beginPath()
    c.arc(p.x + dx * k, p.y + dy * k, r * k, 0, Math.PI * 2)
    c.fill()
    c.fillStyle = '#35824a'
    c.beginPath()
    c.arc(p.x + (dx - 2) * k, p.y + (dy - 2) * k, r * 0.6 * k, 0, Math.PI * 2)
    c.fill()
  }
}
