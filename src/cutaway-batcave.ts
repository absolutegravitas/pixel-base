// The Batman cutaway: a rock island cut open to show the Batcave, with Wayne Manor on the hilltop.
//
// The silhouette is free-form (hand-placed, jagged outlines rasterised with an even-odd fill), not a block.
// The cavern is opened along a ragged cut line; everything standing in it (platforms, stairs, catwalks, the
// computer, the war room, the garage) is drawn with the app's own 2:1 iso projection, in one shared plan frame,
// so it reads like the rest of Pixel Base. All coordinates below are office-bitmap pixels unless stated.

import { RES, drawBox, fillWallX, fillWallY, palette, project, rng, shade } from './gfx'
import type { Pt } from './gfx'
import { Marks, makeCanvas } from './cutaway-kit'
import type { Bounds, Ctx, Cutaway } from './cutaway-kit'

type P = [number, number]

// -- low-level raster helpers ----------------------------------------------------------------------

function h2(x: number, y: number, s: number): number {
  let n = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1442695041)) | 0
  n = Math.imul(n ^ (n >>> 13), 1274126177)
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296
}

/** Smooth value noise, 0..1. */
function vn(x: number, y: number, s = 0): number {
  const xi = Math.floor(x)
  const yi = Math.floor(y)
  const fx = x - xi
  const fy = y - yi
  const sx = fx * fx * (3 - 2 * fx)
  const sy = fy * fy * (3 - 2 * fy)
  const a = h2(xi, yi, s)
  const b = h2(xi + 1, yi, s)
  const c = h2(xi, yi + 1, s)
  const d = h2(xi + 1, yi + 1, s)
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy
}

/** Even-odd scanline fill of any simple polygon, colour chosen per half pixel. */
function texPoly(c: Ctx, pts: P[], fn: (x: number, y: number) => string): void {
  if (pts.length < 3) return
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
      if (r <= l) continue
      let start = l
      let col = fn((l + 0.5) / RES, sy)
      for (let x = l + 1; x < r; x++) {
        const cc = fn((x + 0.5) / RES, sy)
        if (cc !== col) {
          c.fillStyle = col
          c.fillRect(start / RES, y / RES, (x - start) / RES, 1 / RES)
          start = x
          col = cc
        }
      }
      c.fillStyle = col
      c.fillRect(start / RES, y / RES, (r - start) / RES, 1 / RES)
    }
  }
}

function poly(c: Ctx, pts: P[], col: string): void {
  texPoly(c, pts, () => col)
}

function rect(c: Ctx, x: number, y: number, w: number, h: number, col: string): void {
  const l = Math.round(x * RES)
  const r = Math.round((x + w) * RES)
  const t = Math.round(y * RES)
  const b = Math.round((y + h) * RES)
  if (r <= l || b <= t) return
  c.fillStyle = col
  c.fillRect(l / RES, t / RES, (r - l) / RES, (b - t) / RES)
}

function line(c: Ctx, x0: number, y0: number, x1: number, y1: number, col: string, t = 0.5): void {
  const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * RES))
  c.fillStyle = col
  for (let i = 0; i <= n; i++) {
    const x = x0 + ((x1 - x0) * i) / n
    const y = y0 + ((y1 - y0) * i) / n
    c.fillRect(Math.round(x * RES) / RES, Math.round(y * RES) / RES, t, t)
  }
}

function ell(cx: number, cy: number, rx: number, ry: number, n = 28): P[] {
  const out: P[] = []
  for (let i = 0; i < n; i++) out.push([cx + Math.cos((i / n) * Math.PI * 2) * rx, cy + Math.sin((i / n) * Math.PI * 2) * ry])
  return out
}

/** Breaks a coarse outline into short edges and kicks them about, so it comes out craggy. */
function jag(pts: P[], amp: number, seed: number, step = 6, closed = true): P[] {
  const r = rng(seed)
  const out: P[] = []
  for (let i = 0; i < (closed ? pts.length : pts.length - 1); i++) {
    const a = pts[i]
    const b = pts[(i + 1) % pts.length]
    const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / step))
    for (let k = 0; k < n; k++) {
      const t = k / n
      const j = k === 0 ? 0.35 : 1
      out.push([a[0] + (b[0] - a[0]) * t + (r() - 0.5) * 2 * amp * j, a[1] + (b[1] - a[1]) * t + (r() - 0.5) * 2 * amp * j])
    }
  }
  return out
}

function ramp(cols: string[], v: number): string {
  const i = Math.max(0, Math.min(cols.length - 1, Math.round(v * (cols.length - 1))))
  return cols[i]
}

/** Lit rim along an outline: edges that face up-left catch light, the rest fall into shadow. */
function rim(c: Ctx, pts: P[], hi: string, lo: string, clockwise = true): void {
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i]
    const b = pts[(i + 1) % pts.length]
    const dx = b[0] - a[0]
    const dy = b[1] - a[1]
    const len = Math.hypot(dx, dy) || 1
    const s = clockwise ? 1 : -1
    const nx = (dy / len) * s
    const ny = (-dx / len) * s
    const lit = nx * -0.6 + ny * -0.8
    if (lit > 0.15) line(c, a[0], a[1], b[0], b[1], hi, 0.5)
    else if (lit < -0.15) line(c, a[0], a[1] + 0.5, b[0], b[1] + 0.5, lo, 0.5)
  }
}

// -- palette ---------------------------------------------------------------------------------------

const ROCK = ['#16171f', '#1d1e29', '#262736', '#303245', '#3c3e54', '#4a4c64']
const WALL = ['#070a12', '#0c111c', '#121a2c', '#1a2440', '#243152']
const CYAN = '#4ad0ff'
const AMBER = '#f2c230'
const RED = '#ff5a4a'
const METAL = '#2c3140'

// -- the shared plan frame ---------------------------------------------------------------------------

const OX = 185
const OY = 222
const ZA = 30 // the upper tier

/** Plan position (gx, gy, z) to bitmap pixels. */
function PP(gx: number, gy: number, z = 0): Pt {
  const p = project(gx, gy, z)
  return { x: p.x + OX, y: p.y + OY }
}

// -- the scene -------------------------------------------------------------------------------------

export function batcave(o: Bounds): Cutaway {
  const { canvas, ctx: c } = makeCanvas(o)
  c.translate(o.minX, o.minY) // from here on, 0,0 is the top-left of the bitmap
  const W = o.width
  const H = o.height
  const m = new Marks(o)

  drawSky(c, W, H)
  const sil = jag(HILL, 2.2, 5, 5)
  drawHill(c, sil)
  drawCavern(c)
  drawBack(c)
  drawShaft(c)

  // plan-frame furniture
  c.save()
  c.translate(OX, OY)
  drawLower(c)
  drawUpper(c)
  c.restore()

  drawManor(c)
  drawMood(c, W, H)

  buildAnchors(m)
  return {
    label: 'CAVE',
    canvas,
    anchors: m.anchors,
    plates: m.plates,
    scale: 0.72,
    features: {
      sky: { x: 0, y: 0, w: W, h: 66 },
      signal: SIGNAL,
      walkways: walkways()
    }
  }
}

// -- sky -------------------------------------------------------------------------------------------

function drawSky(c: Ctx, W: number, H: number): void {
  const g = c.createLinearGradient(0, 0, 0, H * 0.6)
  g.addColorStop(0, '#03050c')
  g.addColorStop(0.55, '#0c1428')
  g.addColorStop(1, '#1a2540')
  c.fillStyle = g
  c.fillRect(0, 0, W, H)
  const r = rng(77)
  for (let i = 0; i < 90; i++) {
    c.fillStyle = ['#ffffff', '#cfe4ff', '#fff2c0'][Math.floor(r() * 3)]
    c.fillRect(Math.round(r() * W * 2) / 2, Math.round(r() * 150 * 2) / 2, r() > 0.9 ? 1 : 0.5, r() > 0.9 ? 1 : 0.5)
  }
  // a big moon behind the clouds
  c.save()
  c.globalCompositeOperation = 'lighter'
  const mg = c.createRadialGradient(92, 46, 4, 92, 46, 60)
  mg.addColorStop(0, 'rgba(180,200,255,0.38)')
  mg.addColorStop(1, 'rgba(180,200,255,0)')
  c.fillStyle = mg
  c.fillRect(20, 0, 150, 120)
  c.restore()
  poly(c, ell(92, 46, 14, 14), '#dfe6f6')
  poly(c, ell(89, 43, 12, 12), '#eef2fb')
  for (const [x, y, rr] of [[95, 50, 2.5], [86, 41, 2], [97, 41, 1.5]] as Array<[number, number, number]>) poly(c, ell(x, y, rr, rr, 12), '#c3cce2')
  // thin clouds
  for (let i = 0; i < 16; i++) {
    const x = r() * W
    const y = 14 + r() * 90
    c.fillStyle = `rgba(90,110,160,${0.07 + r() * 0.08})`
    c.fillRect(x, y, 24 + r() * 70, 1 + r() * 2)
  }
  // Gotham in the distance, behind the left shoulder of the hill
  const gr = rng(404)
  let x = 0
  while (x < 290) {
    const w = 6 + Math.floor(gr() * 11)
    const h = 20 + gr() * 56 * (1 - x / 520)
    const top = 188 - h
    rect(c, x, top, w, 120, '#0b1120')
    rect(c, x, top, 1, 120, '#111a2e')
    if (gr() > 0.6) rect(c, x + w / 2 - 0.5, top - 6, 1, 6, '#0b1120') // antenna
    if (gr() > 0.75) poly(c, [[x, top], [x + w / 2, top - 7], [x + w, top]], '#0b1120') // spire
    for (let k = 0; k < 7; k++) if (gr() > 0.72) rect(c, x + 1 + Math.floor(gr() * (w - 2)), top + 3 + Math.floor(gr() * (h - 8)), 1, 1, gr() > 0.5 ? '#c9b46a' : '#6f8fb6')
    x += w + (gr() > 0.7 ? 2 : 0)
  }
  // the far ridge on the right
  poly(c, jag([[400, 130], [450, 86], [500, 66], [545, 58], [584, 74], [624, 62], [624, 220], [400, 220]], 2, 3, 8), '#0b1020')
  // let the sky melt away below the hilltop, so only the rock makes the silhouette down there
  c.save()
  c.globalCompositeOperation = 'destination-in'
  const fg = c.createLinearGradient(0, 160, 0, 300)
  fg.addColorStop(0, 'rgba(0,0,0,1)')
  fg.addColorStop(1, 'rgba(0,0,0,0)')
  c.fillStyle = fg
  c.fillRect(0, 0, W, H)
  c.restore()
  // soften the corners of the sky into the page
  c.save()
  c.globalCompositeOperation = 'destination-in'
  const vg = c.createRadialGradient(W / 2, 170, 150, W / 2, 190, 360)
  vg.addColorStop(0, 'rgba(0,0,0,1)')
  vg.addColorStop(0.7, 'rgba(0,0,0,0.9)')
  vg.addColorStop(1, 'rgba(0,0,0,0)')
  c.fillStyle = vg
  c.fillRect(0, 0, W, H)
  c.restore()
}

// -- the hill ----------------------------------------------------------------------------------------

const HILL: P[] = [
  [14, 240], [22, 218], [44, 200], [70, 188], [96, 170], [124, 158], [158, 148], [196, 140], [232, 130], [262, 118], [290, 104], [326, 90],
  [370, 70], [430, 64], [490, 62], [540, 68], [580, 80], [604, 102], [614, 134], [612, 170], [606, 204], [612, 232], [604, 262], [592, 292],
  [574, 316], [552, 336], [526, 352], [496, 364], [466, 372], [430, 378], [396, 372], [366, 378], [336, 373], [306, 378], [272, 371],
  [240, 376], [208, 372], [178, 366], [150, 368], [122, 354], [96, 340], [76, 322], [54, 300], [36, 280], [26, 262]
]

/** Where the lawn ends and the cut face of the hill begins. */
const CREST: P[] = [
  [40, 214], [80, 188], [120, 166], [160, 152], [200, 146], [250, 144], [300, 142], [340, 146], [380, 150], [430, 153], [480, 152], [520, 150], [560, 146], [596, 138], [612, 132]
]

/** The ragged mouth of the cavern. */
const MOUTH: P[] = [
  [40, 254], [48, 232], [66, 216], [92, 204], [118, 190], [140, 172], [172, 160], [206, 164], [236, 172], [262, 162], [300, 158], [340, 168],
  [384, 172], [420, 164], [456, 170], [496, 176], [530, 186], [556, 200], [574, 224], [584, 252], [580, 282], [586, 308], [574, 334], [552, 350],
  [520, 360], [484, 366], [440, 364], [404, 368], [372, 364], [340, 368], [310, 362], [272, 366], [236, 368], [204, 366], [170, 362], [140, 350],
  [112, 336], [86, 318], [64, 296], [48, 274]
]

function drawHill(c: Ctx, sil: P[]): void {
  // cut face: strata, weathered, lit from the upper left
  texPoly(c, sil, (x, y) => {
    const strata = vn(x / 15, y / 2.4, 4)
    const grain = vn(x / 4.5, y / 3.2, 9)
    const v = strata * 0.55 + grain * 0.35 + (1 - y / 380) * 0.18 + (1 - x / 624) * 0.1 - 0.12 + (h2(Math.floor(x * 2), Math.floor(y * 2), 1) - 0.5) * 0.1
    return ramp(ROCK, v)
  })
  rim(c, sil, '#6a6c88', '#0c0d14')
  // crags: vertical cracks and ledges in the face
  const r = rng(31)
  for (let i = 0; i < 70; i++) {
    const x = 20 + r() * 585
    const y = 150 + r() * 220
    const len = 4 + r() * 12
    line(c, x, y, x + (r() - 0.5) * 3, y + len, '#0e0f17', 0.5)
    line(c, x + 0.5, y, x + 0.5 + (r() - 0.5) * 3, y + len, '#4a4c66', 0.5)
  }
  // the hilltop: lawn between the skyline and the crest
  const top = jag(HILL.slice(2, 19), 1.2, 17, 7, false).map((p) => [p[0], p[1] + 2] as P)
  const lawn: P[] = [...top, ...CREST.slice().reverse()]
  texPoly(c, lawn, (x, y) => ramp(['#16301f', '#1c3b27', '#234830', '#2b5638', '#356542'], vn(x / 7, y / 3, 2) * 0.7 + (1 - (y - 70) / 100) * 0.3 + (h2(Math.floor(x * 2), Math.floor(y * 2), 3) - 0.5) * 0.18))
  // dirt lip along the crest, with a few overhanging tufts
  const lip = jag(CREST, 1.4, 12, 5, false)
  for (let i = 1; i < lip.length; i++) {
    line(c, lip[i - 1][0], lip[i - 1][1], lip[i][0], lip[i][1], '#4b6b3a', 0.5)
    line(c, lip[i - 1][0], lip[i - 1][1] + 1, lip[i][0], lip[i][1] + 1, '#2c1f1a', 1)
    line(c, lip[i - 1][0], lip[i - 1][1] + 2.5, lip[i][0], lip[i][1] + 2.5, '#3a2a22', 0.5)
  }
}

// -- the cavern ----------------------------------------------------------------------------------------

function drawCavern(c: Ctx): void {
  const mouth = jag(MOUTH, 4.2, 8, 5)
  // bright rim of the cut first, then the dark inside slightly smaller
  texPoly(c, mouth, (x, y) => ramp(WALL, vn(x / 6, y / 4, 6) * 0.55 + (y / 380) * 0.28 + (h2(Math.floor(x * 2), Math.floor(y * 2), 5) - 0.5) * 0.12))
  rim(c, mouth, '#05060b', '#555873', false)
  // dark cracks in the back wall
  const r = rng(61)
  for (let i = 0; i < 26; i++) {
    const x = 70 + r() * 500
    const y = 175 + r() * 150
    line(c, x, y, x + (r() - 0.5) * 5, y + 5 + r() * 9, '#090c15', 0.5)
  }
}

// -- small drawing kit ------------------------------------------------------------------------------

function pt(gx: number, gy: number, z: number): P {
  const p = project(gx, gy, z)
  return [p.x, p.y]
}

function box(c: Ctx, gx: number, gy: number, z: number, w: number, d: number, h: number, col: string): void {
  drawBox(c, gx, gy, z, w, d, h, palette(col))
}

/** A polygon on the vertical plane gy = at; points are [gx, z]. */
function profY(c: Ctx, at: number, pts: Array<[number, number]>, col: string): void {
  poly(c, pts.map(([u, z]) => pt(u, at, z)), col)
}

function floorTex(c: Ctx, gx: number, gy: number, w: number, d: number, z: number, fn: (x: number, y: number) => string): void {
  texPoly(c, [pt(gx, gy, z), pt(gx + w, gy, z), pt(gx + w, gy + d, z), pt(gx, gy + d, z)], fn)
}

function discAt(gx: number, gy: number, z: number, r: number, n = 30): P[] {
  const out: P[] = []
  for (let i = 0; i < n; i++) out.push(pt(gx + Math.cos((i / n) * Math.PI * 2) * r, gy + Math.sin((i / n) * Math.PI * 2) * r, z))
  return out
}

function glow(c: Ctx, x: number, y: number, r: number, rgb: string, a: number, sy = 1): void {
  c.save()
  c.globalCompositeOperation = 'lighter'
  c.translate(x, y)
  c.scale(1, sy)
  const g = c.createRadialGradient(0, 0, 0, 0, 0, r)
  g.addColorStop(0, `rgba(${rgb},${a})`)
  g.addColorStop(1, `rgba(${rgb},0)`)
  c.fillStyle = g
  c.fillRect(-r, -r, r * 2, r * 2)
  c.restore()
}

const BAT_HALF: P[] = [[0, -3.2], [0.8, -5.4], [1.6, -3.4], [3.2, -3.4], [6, -4.8], [8.2, -3], [7.4, -1], [6.3, -0.6], [5.2, 1.6], [3.8, 0.1], [2.4, 1.6], [1.2, 0.7], [0, 3.2]]

function batSym(c: Ctx, x: number, y: number, s: number, col: string): void {
  const pts: P[] = [...BAT_HALF.map(([a, b]) => [x + a * s, y + b * s] as P), ...BAT_HALF.slice(1, -1).reverse().map(([a, b]) => [x - a * s, y + b * s] as P)]
  poly(c, pts, col)
}

function ceilY(x: number): number {
  const pts: P[] = [[40, 262], [66, 216], [92, 204], [118, 190], [140, 172], [172, 160], [206, 164], [236, 172], [262, 162], [300, 158], [340, 168], [384, 172], [420, 164], [456, 170], [496, 176], [530, 186], [556, 200], [574, 224], [590, 262]]
  for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) return pts[i - 1][1] + ((pts[i][1] - pts[i - 1][1]) * (x - pts[i - 1][0])) / (pts[i][0] - pts[i - 1][0])
  return 262
}

// -- back of the cavern: ceiling, light, water ----------------------------------------------------------

const POOL: P[] = [[262, 332], [292, 322], [330, 326], [372, 323], [408, 328], [428, 342], [414, 358], [376, 366], [330, 368], [286, 362], [264, 348]]

function drawBack(c: Ctx): void {
  const r = rng(808)
  // stalactites, each a lit left edge and a dark right edge
  const tips: P[] = []
  for (let x = 62; x < 580; x += 6 + r() * 14) {
    const len = 7 + r() * 22 * (x > 140 && x < 300 ? 0.55 : 1)
    const w = 3.5 + r() * 6
    const y0 = ceilY(x) - 2
    poly(c, [[x - w / 2, y0], [x + w / 2, y0], [x + (r() - 0.5) * 2, y0 + len]], ramp(ROCK, 0.2 + r() * 0.2))
    poly(c, [[x - w / 2, y0], [x, y0], [x + (r() - 0.5), y0 + len]], ramp(ROCK, 0.45 + r() * 0.15))
    if (len > 15) tips.push([x, y0 + len])
  }
  // bats hanging from the longest ones
  for (const [x, y] of tips.slice(0, 14)) {
    if (r() > 0.75) continue
    rect(c, x - 1, y - 0.5, 2, 3.5, '#07080e')
    rect(c, x - 1.5, y + 1, 1, 2.5, '#0e0f18')
    rect(c, x + 0.5, y + 1, 1, 2.5, '#0e0f18')
    rect(c, x - 1, y - 1.5, 0.5, 1, '#07080e')
    rect(c, x + 0.5, y - 1.5, 0.5, 1, '#07080e')
  }
  // the bat-shaped hole in the wall, with moonlight coming through
  batSym(c, 92, 232, 2.6, '#9ab4e8')
  batSym(c, 92, 232, 2.2, '#cfe0ff')
  batSym(c, 92, 232.5, 2.0, '#1c2744')
  c.save()
  c.globalCompositeOperation = 'lighter'
  c.fillStyle = 'rgba(140,170,230,0.07)'
  c.beginPath()
  c.moveTo(82, 240)
  c.lineTo(104, 240)
  c.lineTo(150, 330)
  c.lineTo(96, 330)
  c.fill()
  // shafts of daylight from cracks in the ceiling
  for (const [x, w, len, a] of [[210, 12, 150, 0.06], [452, 10, 120, 0.05], [540, 8, 110, 0.045]] as Array<[number, number, number, number]>) {
    const y = ceilY(x)
    c.fillStyle = `rgba(170,190,235,${a})`
    c.beginPath()
    c.moveTo(x - w / 2, y)
    c.lineTo(x + w / 2, y)
    c.lineTo(x + w / 2 + len * 0.35, y + len)
    c.lineTo(x - w / 2 + len * 0.35, y + len)
    c.fill()
  }
  c.restore()

  // the waterfall: from a crack in the ceiling, behind the lift landing, into the pool
  const wx = 352
  const top = ceilY(wx)
  poly(c, [[wx - 7, top], [wx + 7, top], [wx + 9, top + 6], [wx - 9, top + 6]], '#05070c')
  const wc = ['#245a80', '#3a86b0', '#8ccbe8', '#e4f6ff', '#6db3d6']
  for (let x = wx - 6; x < wx + 6; x += 0.5) {
    let y = top + 4
    const sp = h2(Math.floor(x * 2), 3, 12)
    while (y < 336) {
      const seg = 3 + h2(Math.floor(x * 2), Math.floor(y), 5) * 11
      const col = wc[Math.floor(h2(Math.floor(x * 2), Math.floor(y / 3), 8) * 5)]
      rect(c, x, y, 0.5, seg - 1, sp > 0.5 ? col : shade(col, 0.88))
      y += seg
    }
  }
  rect(c, wx - 6, top + 4, 12, 1, '#bfe6fa')
  // pool: dark water, bank shadow behind, lit lip in front
  texPoly(c, POOL, (x, y) => ramp(['#0a2438', '#0e3350', '#124462', '#1a5a7c', '#2a7aa0'], vn(x / 8, y / 1.6, 3) * 0.55 + (1 - Math.abs(x - 352) / 90) * 0.28 + (y - 320) / 100 * -0.12))
  for (let i = 0; i < 40; i++) rect(c, 268 + r() * 150, 328 + r() * 36, 3 + r() * 7, 0.5, 'rgba(170,225,250,0.45)')
  rim(c, POOL, '#05070c', '#6a86a0', true)
  // splash and mist under the fall
  glow(c, wx, 336, 30, '200,235,255', 0.5, 0.35)
  for (let i = 0; i < 26; i++) rect(c, wx - 12 + r() * 24, 330 + r() * 8, 1 + r(), 0.5, '#eaf8ff')
  // the rock bank in front of the pool
  texPoly(c, jag([[236, 372], [250, 356], [270, 352], [296, 362], [336, 368], [376, 366], [414, 358], [436, 346], [452, 360], [452, 378], [236, 378]], 2.5, 33, 6), rockAt)
  // stepping stones across the pool, and stalagmites on the banks
  for (const [x, y, w] of [[272, 346, 9], [292, 350, 8], [314, 354, 8], [338, 357, 9], [364, 356, 8], [388, 352, 9], [408, 346, 8]] as Array<[number, number, number]>) {
    poly(c, [[x - w / 2, y], [x - w / 4, y - 2], [x + w / 4, y - 2], [x + w / 2, y], [x + w / 3, y + 2.5], [x - w / 3, y + 2.5]], '#3a3f56')
    poly(c, [[x - w / 4, y - 2], [x + w / 4, y - 2], [x + w / 2, y], [x - w / 2, y]], '#586080')
  }
  for (const [x, y, hgt] of [[246, 352, 16], [256, 356, 10], [436, 350, 18], [448, 356, 11], [424, 358, 8]] as Array<[number, number, number]>) {
    poly(c, [[x - 4, y], [x, y - hgt], [x + 4, y]], '#2a2c3c')
    poly(c, [[x - 4, y], [x, y - hgt], [x, y]], '#4a4e68')
  }
  // legs holding up the lift landing
  for (const lx of [304, 346]) {
    rect(c, lx, 224, 3, 112, '#232838')
    rect(c, lx, 224, 1, 112, '#4a5270')
    for (let y = 232; y < 330; y += 14) line(c, lx, y, lx + 3, y + 12, '#303752', 0.5)
  }
}

/** The lift shaft up through the rock: from the landing to the clock in the manor annex. */
function drawShaft(c: Ctx): void {
  rect(c, 320, 126, 20, 76, '#06080e')
  rect(c, 321, 126, 1, 76, '#3c4260')
  rect(c, 339, 126, 1, 76, '#0e1018')
  for (let y = 130; y < 198; y += 8) {
    rect(c, 323, y, 14, 1, '#1a1e2c')
    rect(c, 325, y + 2, 10, 3, y % 16 === 2 ? '#1c5a74' : '#103044')
  }
  // the car in its shaft, mid-way
  rect(c, 324, 154, 12, 14, '#1d2433')
  rect(c, 325, 155, 10, 9, '#4a7a90')
  rect(c, 327, 156, 6, 7, '#9ee0f2')
  rect(c, 324, 168, 12, 1, '#c9a24a')
}

// -- screens and panels (plan frame) ---------------------------------------------------------------------

function screenY(c: Ctx, gy: number, a: number, b: number, z0: number, z1: number, seed: number, tint = CYAN): void {
  fillWallY(c, gy, a - 0.06, b + 0.06, z0 - 1, z1 + 1, '#10131c')
  fillWallY(c, gy, a, b, z0, z1, '#06202f')
  const r = rng(seed)
  const n = Math.floor((b - a) * 3 + (z1 - z0) / 2)
  for (let i = 0; i < n; i++) {
    const u = a + 0.1 + r() * (b - a - 0.3)
    const z = z0 + 1 + r() * (z1 - z0 - 3)
    const w = 0.15 + r() * 0.5
    fillWallY(c, gy, u, Math.min(b - 0.05, u + w), z, z + 0.8 + r() * 1.5, r() > 0.82 ? RED : r() > 0.9 ? AMBER : tint)
  }
  fillWallY(c, gy, a, b, z0, z0 + 0.6, shade(tint, 0.5))
}

function screenX(c: Ctx, gx: number, a: number, b: number, z0: number, z1: number, seed: number, tint = CYAN): void {
  fillWallX(c, gx, a - 0.06, b + 0.06, z0 - 1, z1 + 1, '#10131c')
  fillWallX(c, gx, a, b, z0, z1, '#06202f')
  const r = rng(seed)
  const n = Math.floor((b - a) * 3 + (z1 - z0) / 2)
  for (let i = 0; i < n; i++) {
    const u = a + 0.1 + r() * (b - a - 0.3)
    const z = z0 + 1 + r() * (z1 - z0 - 3)
    const w = 0.15 + r() * 0.5
    fillWallX(c, gx, u, Math.min(b - 0.05, u + w), z, z + 0.8 + r() * 1.5, r() > 0.85 ? RED : tint)
  }
}

const GRATE = (x: number, y: number): string => (((Math.floor(x * 2) + Math.floor(y * 2)) & 3) === 0 ? '#2a3042' : ((Math.floor(x) + Math.floor(y / 2)) & 1 ? '#171b27' : '#1d2230'))

const FLAG = (x: number, y: number): string => ramp(['#171a25', '#1d2130', '#242a3b', '#2d3448'], vn(x / 6, y / 3, 7) * 0.75 + (((Math.floor(x / 3) + Math.floor(y / 1.5)) & 1) * 0.12) + (h2(Math.floor(x * 2), Math.floor(y * 2), 4) - 0.5) * 0.1)

function rail(c: Ctx, x0: number, y0: number, x1: number, y1: number, z: number, h = 7): void {
  // a railing along a line in plan (gx,gy), posts every tile
  const n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0)))
  for (let i = 0; i <= n; i++) {
    const gx = x0 + ((x1 - x0) * i) / n
    const gy = y0 + ((y1 - y0) * i) / n
    box(c, gx - 0.06, gy - 0.06, z, 0.12, 0.12, h, '#3a4258')
  }
  const a = pt(x0, y0, z + h)
  const b = pt(x1, y1, z + h)
  line(c, a[0], a[1], b[0], b[1], '#8a95b5', 0.5)
  line(c, a[0], a[1] + 0.5, b[0], b[1] + 0.5, '#202638', 0.5)
  const a2 = pt(x0, y0, z + h * 0.5)
  const b2 = pt(x1, y1, z + h * 0.5)
  line(c, a2[0], a2[1], b2[0], b2[1], '#2a3146', 0.5)
}


const rockAt = (x: number, y: number): string => ramp(ROCK, vn(x / 15, y / 2.4, 4) * 0.55 + vn(x / 4.5, y / 3.2, 9) * 0.35 + (1 - y / 380) * 0.18 - 0.04 + (h2(Math.floor(x * 2), Math.floor(y * 2), 1) - 0.5) * 0.1)

/** Rock hanging under a platform's front edge: a ragged pendant that tapers to a point (plan-frame coordinates). */
function skirt(c: Ctx, line0: P[], bottom: number, seed: number): void {
  const r = rng(seed)
  const top = jag(line0, 2.2, seed, 5, false)
  const f = top[0]
  const l = top[top.length - 1]
  const w = l[0] - f[0]
  const yAt = (x: number): number => {
    for (let i = 1; i < top.length; i++) if (x <= top[i][0] && x >= top[i - 1][0]) return top[i - 1][1] + ((top[i][1] - top[i - 1][1]) * (x - top[i - 1][0])) / (top[i][0] - top[i - 1][0] || 1)
    return x < f[0] ? f[1] : l[1]
  }
  const pts: P[] = [[f[0] - 4, f[1] + 3], ...top, [l[0] + 4, l[1] + 3]]
  const n = 14
  let wob = 0
  for (let i = 0; i <= n; i++) {
    const t = 1 - i / n
    const x = f[0] + w * t
    const yt = yAt(x)
    wob = (wob + (r() - 0.5) * 7) * 0.6
    const depth = 8 + (bottom - yt - 8) * (1 - Math.pow(Math.abs(2 * t - 1), 1.25))
    pts.push([x + (r() - 0.5) * 3, yt + depth + wob])
  }
  texPoly(c, pts, (x, y) => rockAt(x + OX, y + OY))
  rim(c, top, '#6a6c88', '#0c0d14', true)
}


/** An extruded plan outline [dx, dy] around (cx, cy), standing from z0 up to z1. */
function prism(c: Ctx, outline: Array<[number, number]>, cx: number, cy: number, z0: number, z1: number, top: string, left: string, right: string): void {
  let area = 0
  for (let i = 0; i < outline.length; i++) {
    const a = outline[i]
    const b = outline[(i + 1) % outline.length]
    area += a[0] * b[1] - b[0] * a[1]
  }
  const sgn = area > 0 ? 1 : -1
  const faces: Array<{ d: number; pts: P[]; col: string }> = []
  for (let i = 0; i < outline.length; i++) {
    const a = outline[i]
    const b = outline[(i + 1) % outline.length]
    const nx = (b[1] - a[1]) * sgn
    const ny = -(b[0] - a[0]) * sgn
    if (nx + ny <= 0) continue
    faces.push({ d: (a[0] + b[0] + a[1] + b[1]) / 2, pts: [pt(cx + a[0], cy + a[1], z1), pt(cx + b[0], cy + b[1], z1), pt(cx + b[0], cy + b[1], z0), pt(cx + a[0], cy + a[1], z0)], col: Math.abs(nx) > Math.abs(ny) ? right : left })
  }
  faces.sort((p, q) => p.d - q.d)
  for (const f of faces) poly(c, f.pts, f.col)
  poly(c, outline.map(([x, y]) => pt(cx + x, cy + y, z1)), top)
}

// -- lower tier: main cavern, dock, garage -----------------------------------------------------------------

function drawLower(c: Ctx): void {
  const r = rng(515)
  // the garage first (the war room mezzanine sits over its back corner)
  box(c, 12, -5, -12, 5.5, 3.5, 12, '#3a3f54')
  floorTex(c, 12, -5, 5.5, 3.5, 0, (x, y) => ramp(['#14171f', '#1a1e29', '#212633', '#2a3040'], vn(x / 9, y / 3, 12) * 0.8 + (h2(Math.floor(x * 2), Math.floor(y * 2), 4) - 0.5) * 0.1))
  // hazard edge along the front
  for (let i = 0; i < 11; i++) {
    const a = 12 + i * 0.5
    fillWallY(c, -1.5, a, a + 0.25, -4, -1.5, i % 2 ? '#14161d' : AMBER)
  }
  fillWallX(c, 17.5, -5, -1.5, -4, -1.5, '#13151c')
  // back wall of the garage, with the bay door
  fillWallY(c, -5, 12, 17.5, 0, 26, '#0b0e17')
  fillWallY(c, -5, 12.3, 17.2, 2, 23, '#0f1420')
  for (let i = 0; i < 6; i++) fillWallY(c, -5, 12.5 + i * 0.78, 12.5 + i * 0.78 + 0.62, 3, 22, i % 2 ? '#121827' : '#161d2e')
  fillWallY(c, -5, 12, 17.5, 23, 26, '#1a1e2b')
  for (let i = 0; i < 6; i++) fillWallY(c, -5, 12.4 + i * 0.95, 12.7 + i * 0.95, 24, 25, AMBER)
  // turntable: ring with amber studs, black deck, hub
  poly(c, discAt(14.2, -3.25, 0.4, 1.7), '#0a0c12')
  poly(c, discAt(14.2, -3.25, 0.4, 1.6), '#2b3040')
  poly(c, discAt(14.2, -3.25, 0.5, 1.45), '#151821')
  poly(c, discAt(14.2, -3.25, 0.5, 0.35), '#4a5270')
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2
    const p = pt(14.2 + Math.cos(a) * 1.52, -3.25 + Math.sin(a) * 1.52, 0.6)
    rect(c, p[0] - 0.5, p[1] - 0.5, 1, 1, i % 2 ? AMBER : '#8a6a1a')
  }
  // the car: a low black wedge with a lit canopy, tail fins and underglow
  const CX = 14.2
  const CY = -3.25
  const hull: Array<[number, number]> = [[-1.5, -0.46], [0.5, -0.52], [1.25, -0.3], [1.7, 0], [1.25, 0.3], [0.5, 0.52], [-1.5, 0.46]]
  for (const [wx, wy] of [[-1.0, -0.62], [0.8, -0.58], [-1.0, 0.62], [0.8, 0.58]] as Array<[number, number]>) prism(c, [[wx - 0.28, wy - 0.12], [wx + 0.28, wy - 0.12], [wx + 0.28, wy + 0.12], [wx - 0.28, wy + 0.12]], CX, CY, 0.6, 3, '#1a1c24', '#0c0d12', '#08090d')
  prism(c, hull, CX, CY, 1.4, 3.6, '#2a3144', '#161a26', '#0d1018')
  prism(c, [[-0.5, -0.32], [0.25, -0.36], [0.55, -0.15], [0.55, 0.15], [0.25, 0.36], [-0.5, 0.32]], CX, CY, 3.6, 5.6, '#3a6a90', '#1d4a6a', '#123650')
  prism(c, [[-1.55, -0.5], [-1.05, -0.5], [-1.0, -0.42], [-1.55, -0.42]], CX, CY, 3.6, 7.8, '#242a3a', '#0e1119', '#080a10')
  prism(c, [[-1.55, 0.42], [-1.05, 0.42], [-1.0, 0.5], [-1.55, 0.5]], CX, CY, 3.6, 7.8, '#242a3a', '#0e1119', '#080a10')
  for (const sy of [-0.5, 0.5]) {
    const h = pt(CX + 1.25, CY + sy * 0.4, 2.6)
    rect(c, h[0] - 0.5, h[1] - 0.5, 2, 1, '#ffffff')
  }
  for (const sy of [-0.3, 0.3]) {
    const t2 = pt(CX - 1.5, CY + sy, 2.6)
    rect(c, t2[0] - 1, t2[1] - 0.5, 1.5, 1, RED)
  }
  const hl = pt(CX, CY + 0.52, 3.55)
  line(c, pt(CX - 1.5, CY + 0.46, 3.6)[0], pt(CX - 1.5, CY + 0.46, 3.6)[1], pt(CX + 0.5, CY + 0.52, 3.6)[0], hl[1], '#8aa0d0', 0.5)

  // the main cavern floor
  box(c, 1.5, 3, -16, 6.5, 4.2, 16, '#30344a')
  floorTex(c, 1.5, 3, 6.5, 4.2, 0, FLAG)
  // the dock and ramp down to the water
  box(c, 8, 4.2, -5, 2.4, 1.6, 5, '#2a2d3d')
  poly(c, [pt(8, 4.2, 0), pt(10.4, 4.2, -8), pt(10.4, 5.8, -8), pt(8, 5.8, 0)], '#232736')
  profY(c, 5.8, [[8, 0], [10.4, -8], [10.4, -13], [8, -13]], '#1a1d2a')
  for (let i = 1; i < 6; i++) {
    const a = pt(8 + i * 0.4, 4.2, -i * 1.33)
    const b = pt(8 + i * 0.4, 5.8, -i * 1.33)
    line(c, a[0], a[1], b[0], b[1], '#3a4058', 0.5)
  }
  // rock under the floors, so they grow out of the cave rather than hang in it
  skirt(c, [pt(1.5, 7.2, -8), pt(8, 7.2, -8), pt(8, 3, -8)], 152, 41)
  skirt(c, [pt(12, -1.5, -5), pt(17.5, -1.5, -5), pt(17.5, -5, -5)], 152, 42)
  // pillars that hold up the computer platform
  for (const gx of [0.5, 4.5]) box(c, gx, 3.1, 0, 0.5, 0.5, 18, '#262b3c')
  // trophies along the back of the cavern floor, drawn as upright pieces standing on the floor
  const BONE = '#e6dfc6'
  const BONE2 = '#a69e86'
  // costume case: glass, a suit on a stand
  const cs = pt(3.0, 4.3, 0)
  box(c, 2.3, 3.7, 0, 1.5, 1.0, 2, '#2a2d3e')
  rect(c, cs[0] - 8, cs[1] - 29, 16, 27, '#1e3a56')
  rect(c, cs[0] - 7, cs[1] - 28, 14, 25, '#0b1a2a')
  rect(c, cs[0] - 3, cs[1] - 25, 6, 4, '#14161d') // cowl and ears
  rect(c, cs[0] - 3, cs[1] - 26, 1, 2, '#14161d')
  rect(c, cs[0] + 2, cs[1] - 26, 1, 2, '#14161d')
  rect(c, cs[0] - 2, cs[1] - 22, 4, 1, '#e8c9a0')
  rect(c, cs[0] - 4, cs[1] - 21, 8, 9, '#2f3a56') // torso
  rect(c, cs[0] - 1, cs[1] - 19, 2, 2, AMBER)
  rect(c, cs[0] - 5, cs[1] - 21, 1, 12, '#14161d') // cape
  rect(c, cs[0] + 4, cs[1] - 21, 1, 12, '#14161d')
  rect(c, cs[0] - 3, cs[1] - 12, 6, 7, '#1a1e2a') // legs
  rect(c, cs[0] - 0.5, cs[1] - 12, 1, 7, '#0b1a2a')
  rect(c, cs[0] - 1, cs[1] - 5, 2, 3, '#4a4f60')
  rect(c, cs[0] - 7, cs[1] - 28, 2, 24, 'rgba(180,230,255,0.22)')
  rect(c, cs[0] - 8, cs[1] - 31, 16, 2, CYAN)
  // T. rex skeleton on its pedestal
  const tb = pt(5.7, 4.0, 0)
  box(c, 4.5, 3.4, 0, 2.6, 1.2, 2, '#2a2d3e')
  const T = (pts: Array<[number, number]>, col: string): void => poly(c, pts.map(([x, y]) => [tb[0] + x, tb[1] - 2 + y] as P), col)
  T([[-7, -11], [-4, -11], [-3, -6], [-4, -1], [-1, -1], [-1, 0], [-8, 0], [-8, -1], [-5, -1], [-6, -6]], BONE2)
  T([[0, -11], [3, -11], [4, -6], [3, -1], [6, -1], [6, 0], [-1, 0], [-1, -1], [1, -1], [0, -6]], BONE)
  T([[-9, -12], [-3, -14], [4, -15], [9, -14], [10, -11], [6, -9], [0, -9], [-6, -10]], BONE)
  T([[-9, -12], [-14, -10], [-20, -6], [-24, -3], [-23, -2], [-18, -4], [-12, -8], [-6, -10]], BONE2)
  for (let k = 0; k < 5; k++) line(c, tb[0] - 3 + k * 2, tb[1] - 2 - 14, tb[0] - 3 + k * 2, tb[1] - 2 - 10, '#8a8268', 0.5)
  T([[7, -15], [10, -20], [13, -24], [21, -24], [23, -22], [21, -20], [15, -19], [13, -17], [10, -13]], BONE)
  T([[15, -19], [21, -20], [20, -18], [14, -17]], BONE2)
  rect(c, tb[0] + 17, tb[1] - 2 - 23, 1, 1, '#2a2518')
  for (let k = 0; k < 4; k++) rect(c, tb[0] + 16 + k * 1.2, tb[1] - 2 - 20, 0.5, 1, '#ffffff')
  T([[8, -11], [11, -9], [10, -8], [7, -10]], BONE)
  // the giant penny, standing on its edge
  const pc = pt(7.5, 3.8, 0)
  box(c, 6.9, 3.4, 0, 1.2, 0.8, 1.5, '#2a2d3e')
  poly(c, ell(pc[0], pc[1] - 15, 9.5, 12.5), '#5a3010')
  poly(c, ell(pc[0], pc[1] - 15, 8.6, 11.6), '#c47a3a')
  poly(c, ell(pc[0] - 0.5, pc[1] - 15.5, 7, 10), '#d98d46')
  rect(c, pc[0] - 3, pc[1] - 24, 5, 3, '#8a4a1c') // a head in profile
  rect(c, pc[0] - 2, pc[1] - 21, 4, 5, '#8a4a1c')
  rect(c, pc[0] - 4, pc[1] - 16, 8, 1, '#8a4a1c')
  rect(c, pc[0] - 5, pc[1] - 13, 1, 5, '#8a4a1c')
  rect(c, pc[0] - 6, pc[1] - 21, 2, 1, '#f0b878')
  rect(c, pc[0] - 5, pc[1] - 25, 8, 1, '#f0b878')

  // a couple of cavern lamps, and crates by the stairs
  for (const [gx, gy2] of [[1.7, 6.8], [7.6, 6.8]] as Array<[number, number]>) {
    box(c, gx, gy2, 0, 0.3, 0.3, 9, '#2a2e40')
    box(c, gx - 0.1, gy2 - 0.1, 9, 0.5, 0.5, 1.5, AMBER)
  }
  box(c, 6.6, 5.7, 0, 0.9, 0.9, 4, '#3a2f22')
  box(c, 6.7, 5.8, 4, 0.7, 0.7, 3, '#4a3b2a')
  void r
}

// -- upper tier: computer, catwalks, landing, war room ---------------------------------------------------

function drawUpper(c: Ctx): void {
  // catwalk to the landing (behind the computer platform's right corner)
  box(c, 4.1, -3, ZA - 3, 0.9, 3.1, 3, '#3a4258')
  floorTex(c, 4.1, -3, 0.9, 3.1, ZA, GRATE)
  rail(c, 4.1, -3, 4.1, 0, ZA)
  // the landing under the lift
  box(c, 3, -6, ZA - 12, 3, 3, 12, '#2c3140')
  floorTex(c, 3, -6, 3, 3, ZA, GRATE)
  poly(c, discAt(4.5, -4.5, ZA, 1.0), '#0a0c12')
  poly(c, discAt(4.5, -4.5, ZA, 0.88), '#2a3042')
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2
    const p = pt(4.5 + Math.cos(a) * 0.95, -4.5 + Math.sin(a) * 0.95, ZA + 0.2)
    rect(c, p[0] - 0.5, p[1] - 0.5, 1, 1, i % 2 ? '#4ad0ff' : '#1a6a8a')
  }
  rail(c, 3, -6, 6, -6, ZA)
  rail(c, 3, -6, 3, -3, ZA)
  // the lift cabin
  box(c, 4.05, -4.95, ZA, 0.9, 0.9, 30, '#3a4560')
  fillWallY(c, -4.05, 4.12, 4.88, ZA + 1.5, ZA + 25, '#1d5a78')
  fillWallY(c, -4.05, 4.12, 4.45, ZA + 1.5, ZA + 25, '#6ac0e0')
  fillWallY(c, -4.05, 4.5, 4.52, ZA + 1.5, ZA + 25, '#14161d')
  fillWallX(c, 4.95, -4.9, -4.1, ZA + 1.5, ZA + 25, '#0f3a52')
  fillWallY(c, -4.05, 4.1, 4.9, ZA + 26, ZA + 28, AMBER)
  // second catwalk to the war room
  box(c, 6, -5.2, ZA - 3, 3.1, 1.0, 3, '#3a4258')
  floorTex(c, 6, -5.2, 3.1, 1.0, ZA, GRATE)
  rail(c, 6, -5.2, 9, -5.2, ZA)

  drawWarRoom(c)
  drawComputer(c)
  drawStairs(c)
}

function drawComputer(c: Ctx): void {
  // platform slab, with a lit edge
  box(c, 0, 0, ZA - 14, 5, 3.5, 14, METAL)
  floorTex(c, 0, 0, 5, 3.5, ZA, GRATE)
  fillWallY(c, 3.5, 0, 5, ZA - 3, ZA - 2, CYAN)
  fillWallX(c, 5, 0, 3.5, ZA - 3, ZA - 2, '#1a6a8a')
  for (let i = 0; i < 5; i++) fillWallY(c, 3.5, 0.3 + i, 0.9 + i, ZA - 12, ZA - 6, i % 2 ? '#222838' : '#1a1e2b')
  // the walls: back (gy = 0) and left (gx = 0)
  fillWallY(c, 0, 0, 3.9, ZA, ZA + 28, '#0b0e17')
  fillWallY(c, 0, 0, 3.9, ZA + 28, ZA + 30, '#1c2130')
  fillWallX(c, 0, 0, 3.3, ZA, ZA + 28, '#0d1019')
  fillWallX(c, 0, 0, 3.3, ZA + 28, ZA + 30, '#232938')
  // a bank of screens: one huge one in the middle, a row of smaller ones either side
  screenY(c, 0, 0.2, 1.3, ZA + 5, ZA + 22, 11)
  screenY(c, 0, 1.4, 3.0, ZA + 8, ZA + 26, 12)
  screenY(c, 0, 3.1, 3.8, ZA + 5, ZA + 22, 13, '#7be08a')
  screenY(c, 0, 0.2, 1.3, ZA + 23, ZA + 27, 14, '#ff9a5a')
  screenX(c, 0, 0.2, 1.6, ZA + 6, ZA + 24, 15)
  screenX(c, 0, 1.7, 3.1, ZA + 6, ZA + 22, 16, '#7be08a')
  // a big radar disc on the central screen
  const rc = pt(2.2, 0, ZA + 17)
  poly(c, ell(rc[0], rc[1], 5.5, 2.8, 20), '#0a3a50')
  poly(c, ell(rc[0], rc[1], 3.6, 1.8, 20), '#06202f')
  line(c, rc[0], rc[1], rc[0] + 4, rc[1] - 1, CYAN, 0.5)
  rect(c, rc[0] + 1, rc[1] - 1, 1, 1, RED)
  // desk, keyboard, chair
  box(c, 0.9, 0.9, ZA, 3.0, 0.9, 6, '#1c2130')
  floorTex(c, 0.9, 0.9, 3.0, 0.9, ZA + 6, () => '#0d1018')
  floorTex(c, 1.2, 1.3, 1.9, 0.4, ZA + 6.1, (x, y) => (((Math.floor(x * 2) + Math.floor(y * 2)) & 1) ? '#3a4054' : '#262b3c'))
  box(c, 1.0, 0.95, ZA + 6, 0.9, 0.1, 5, '#10131c')
  box(c, 2.1, 0.95, ZA + 6, 0.9, 0.1, 5, '#10131c')
  fillWallY(c, 1.05, 1.05, 1.8, ZA + 7.5, ZA + 10.5, '#36a8d4')
  fillWallY(c, 1.05, 2.2, 2.9, ZA + 7.5, ZA + 10.5, '#36d490')
  box(c, 2.0, 1.9, ZA, 0.9, 0.9, 4, '#14161f') // chair
  box(c, 2.0, 2.7, ZA + 4, 0.9, 0.18, 6, '#10121a')
  box(c, 2.28, 2.2, ZA - 2, 0.25, 0.25, 2, '#2a3040')
  // the red phone
  box(c, 3.5, 0.9, ZA + 6, 0.5, 0.5, 1.5, '#3a3f50')
  box(c, 3.55, 0.95, ZA + 7.5, 0.4, 0.4, 1.2, '#ff3a2a')
  rail(c, 0, 3.5, 3.8, 3.5, ZA, 6)
  // overhead light bar
  fillWallY(c, 0, 0.2, 3.7, ZA + 29, ZA + 29.8, '#cfeaff')
}

function drawWarRoom(c: Ctx): void {
  box(c, 9, -7, ZA - 12, 6, 3.5, 12, METAL)
  floorTex(c, 9, -7, 6, 3.5, ZA, GRATE)
  fillWallY(c, -3.5, 9, 15, ZA - 3, ZA - 2, '#ff5a4a')
  fillWallX(c, 15, -7, -3.5, ZA - 3, ZA - 2, '#a83a30')
  for (let i = 0; i < 6; i++) fillWallY(c, -3.5, 9.2 + i, 9.8 + i, ZA - 10, ZA - 5, i % 2 ? '#222838' : '#1a1e2b')
  // back walls
  fillWallY(c, -7, 9, 15, ZA, ZA + 22, '#0b0e17')
  fillWallY(c, -7, 9, 15, ZA + 22, ZA + 24, '#1c2130')
  fillWallX(c, 9, -7, -5.5, ZA, ZA + 22, '#0d1019')
  fillWallX(c, 9, -4.0, -3.5, ZA, ZA + 22, '#0d1019')
  fillWallX(c, 9, -7, -3.5, ZA + 16, ZA + 22, '#0d1019')
  // a wall of maps and feeds
  screenY(c, -7, 9.4, 11.4, ZA + 5, ZA + 18, 21, '#ff9a5a')
  screenY(c, -7, 11.6, 14.0, ZA + 4, ZA + 19, 22)
  screenY(c, -7, 14.1, 14.8, ZA + 5, ZA + 18, 23, '#7be08a')
  // Gotham on the big screen
  for (let i = 0; i < 9; i++) {
    const u = 11.8 + i * 0.22
    const hh = 2 + ((i * 7) % 5)
    fillWallY(c, -7, u, u + 0.16, ZA + 5, ZA + 5 + hh, '#8ee6ff')
  }
  screenX(c, 9, -6.9, -5.6, ZA + 5, ZA + 14, 24, '#7be08a')
  // hologram table
  box(c, 11.1, -6.3, ZA, 2.4, 1.7, 7, '#1b2130')
  floorTex(c, 11.2, -6.2, 2.2, 1.5, ZA + 7, () => '#08202e')
  const tc = pt(12.3, -5.45, ZA + 7)
  poly(c, ell(tc[0], tc[1], 14, 6.6, 24), '#0e3a52')
  poly(c, ell(tc[0], tc[1], 11.5, 5.2, 24), '#12526f')
  // chairs around the table
  for (const [gx, gy] of [[10.2, -5.8], [10.2, -4.9]] as Array<[number, number]>) {
    box(c, gx, gy, ZA, 0.5, 0.5, 3.5, '#14161f')
    box(c, gx - 0.15, gy, ZA + 3.5, 0.15, 0.5, 4, '#10121a')
  }
  // the Joker's calling card, left on the table
  floorTex(c, 13.0, -5.5, 0.38, 0.5, ZA + 7.2, () => '#f4f6fa')
  const jc = pt(13.19, -5.25, ZA + 7.2)
  rect(c, jc[0] - 0.5, jc[1] - 0.5, 1, 1, '#8a2fc0')
  rect(c, jc[0] - 1.5, jc[1] - 1, 1, 1, '#d8353a')
  rail(c, 9, -3.5, 15, -3.5, ZA, 6)
}

function drawStairs(c: Ctx): void {
  const n = 8
  const run = 3.7 / n
  for (let i = n - 1; i >= 0; i--) {
    const gy = 7.2 - (i + 1) * run
    box(c, 0.2, gy, 0, 1.3, run, (i + 1) * (ZA / n), i % 2 ? '#4a4f68' : '#3e4358')
  }
}

// -- Wayne Manor ---------------------------------------------------------------------------------------

const MX = 452
const MY = 70
const SIGNAL: Pt = { x: 481, y: 57 }

function tri(c: Ctx, a: P, b: P, d: P, col: string): void {
  poly(c, [a, b, d], col)
}

function pine(c: Ctx, x: number, y: number, h: number): void {
  rect(c, x - 0.5, y - 3, 1.5, 3, '#2a1c14')
  for (let i = 0; i < 4; i++) {
    const w = 2.5 + (3 - i) * 1.6 + 1
    const ty = y - 3 - i * (h / 4.4)
    tri(c, [x + 0.25, ty - h / 3.2], [x + 0.25 - w, ty], [x + 0.25 + w, ty], '#17402a')
    tri(c, [x + 0.25, ty - h / 3.2], [x + 0.25 - w, ty], [x + 0.25, ty], '#215536')
  }
}

function drawManor(c: Ctx): void {
  const r = rng(99)
  // trees on the lawn and the slopes
  for (const [x, y, h] of [[270, 134, 26], [288, 138, 20], [252, 138, 18], [584, 130, 30], [596, 138, 22], [566, 142, 18], [160, 150, 18], [140, 160, 14], [96, 178, 14]] as Array<[number, number, number]>) pine(c, x, y, h)
  // the drive: from the porch, curling down to the gate
  const dc: P[] = [[452, 122], [448, 128], [432, 134], [408, 138], [388, 144], [374, 150]]
  const edge = (dy: number): P[] => dc.map(([x, y], i) => [x + (i === 0 ? 0 : 0), y + dy] as P)
  poly(c, [...edge(-3), ...edge(3).reverse()], '#8a846f')
  for (let i = 1; i < dc.length; i++) line(c, dc[i - 1][0], dc[i - 1][1] - 3, dc[i][0], dc[i][1] - 3, '#a39c86', 0.5)
  // lamp posts along the drive
  for (const [x, y] of [[430, 128], [398, 134]] as Array<[number, number]>) {
    rect(c, x, y - 9, 1, 9, '#14161d')
    rect(c, x - 1, y - 11, 3, 2, '#ffd36a')
    glow(c, x + 0.5, y - 10, 10, '255,210,110', 0.3)
  }
  // gate pillars and bars
  for (const gx of [358, 384]) {
    rect(c, gx, 124, 5, 27, '#6a6558')
    rect(c, gx, 124, 1, 27, '#8a8474')
    rect(c, gx - 1, 122, 7, 3, '#7e786a')
    rect(c, gx + 1.5, 119, 2, 3, AMBER)
  }
  for (let x = 363; x < 384; x += 2) rect(c, x, 130, 0.5, 21, '#14161d')
  rect(c, 363, 130, 21, 1, '#14161d')
  line(c, 363, 134, 384, 134, '#14161d', 0.5)
  batSym(c, 373.5, 140, 0.7, '#14161d')

  // the study annex with the grandfather clock that opens onto the lift
  c.save()
  c.translate(329, 112)
  box(c, 0, 0, 0, 2.2, 1.3, 20, '#82796a')
  fillWallY(c, 1.3, 0.25, 1.95, 1, 19, '#0c0a08') // open front
  fillWallY(c, 1.3, 0.25, 1.95, 1, 6, '#1c140c')
  fillWallY(c, 1.3, 0.28, 1.0, 1.5, 18, 'rgba(255,200,110,0.35)')
  box(c, 0.7, 0.6, 0, 0.7, 0.4, 16, '#4a2c16') // clock case
  fillWallY(c, 1.0, 0.76, 1.34, 11, 14, '#e8d8a8')
  fillWallY(c, 1.0, 0.98, 1.02, 11.5, 13.5, '#2a1c10')
  fillWallY(c, 1.0, 0.8, 1.3, 2, 9, '#2a1808')
  fillWallY(c, 1.0, 1.04, 1.1, 3, 8, '#e8c060') // pendulum
    poly(c, [pt(-0.3, 1.5, 20), pt(2.5, 1.5, 20), pt(1.1, 0.7, 29)], '#4a3a42')
  poly(c, [pt(2.4, -0.1, 20), pt(2.4, 1.5, 20), pt(1.1, 0.7, 29)], '#2e2228')
  c.restore()

  // the hall
  c.save()
  c.translate(MX, MY)
  floorTex(c, 1.6, 2.4, 3.0, 0.9, 0, () => '#7a7466') // the porch apron
  for (let i = 0; i < 4; i++) box(c, 2.2, 3.0 + i * 0.1, 0, 1.8, 0.1, 1.5 - i * 0.4, '#8a8474')
  box(c, 0, 0, 0, 6.4, 2.4, 26, '#8d8777')
  // a string course and a tall row of pointed windows
  fillWallY(c, 2.4, 0, 6.4, 12.5, 13.5, '#6e695c')
  fillWallX(c, 6.4, 0, 2.4, 12.5, 13.5, '#5a564c')
  for (let i = 0; i < 6; i++) {
    if (i === 2 || i === 3) continue
    const a = 0.4 + i * 1.02
    fillWallY(c, 2.4, a, a + 0.5, 3, 12, '#2a2218')
    fillWallY(c, 2.4, a + 0.05, a + 0.45, 3.5, 11.5, i % 3 === 1 ? '#e8b84a' : '#ffd36a')
    tri(c, pt(a, 2.4, 12), pt(a + 0.5, 2.4, 12), pt(a + 0.25, 2.4, 14.5), '#2a2218')
    tri(c, pt(a + 0.06, 2.4, 12), pt(a + 0.44, 2.4, 12), pt(a + 0.25, 2.4, 13.9), '#ffd36a')
    fillWallY(c, 2.4, a + 0.22, a + 0.28, 3.5, 11.5, '#2a2218')
    fillWallY(c, 2.4, a, a + 0.5, 15.5, 22, '#2a2218')
    fillWallY(c, 2.4, a + 0.05, a + 0.45, 16, 21.5, (i + 1) % 3 === 0 ? '#1a1a2a' : '#e8b84a')
    tri(c, pt(a, 2.4, 22), pt(a + 0.5, 2.4, 22), pt(a + 0.25, 2.4, 24.4), '#2a2218')
  }
  for (let i = 0; i < 4; i++) {
    const a = 0.4 + i * 0.6
    fillWallX(c, 6.4, a, a + 0.34, 3, 11, '#2a2218')
    fillWallX(c, 6.4, a + 0.04, a + 0.3, 3.5, 10.5, i % 2 ? '#ffd36a' : '#e8b84a')
    fillWallX(c, 6.4, a, a + 0.34, 16, 22, '#2a2218')
    fillWallX(c, 6.4, a + 0.04, a + 0.3, 16.5, 21.5, i % 2 ? '#e8b84a' : '#ffd36a')
  }
  // front gable and the arched door
  box(c, 2.2, 2.4, 0, 1.8, 0.5, 22, '#9a9382')
  fillWallY(c, 2.9, 2.55, 3.65, 0, 11, '#14100c')
  tri(c, pt(2.55, 2.9, 11), pt(3.65, 2.9, 11), pt(3.1, 2.9, 15.5), '#14100c')
  fillWallY(c, 2.9, 2.7, 3.5, 0, 10, '#3a2418')
  fillWallY(c, 2.9, 3.05, 3.12, 0, 10, '#14100c')
  tri(c, pt(2.1, 2.95, 22), pt(4.1, 2.95, 22), pt(3.1, 2.95, 32), '#867f6e')
  tri(c, pt(2.5, 2.95, 22.6), pt(3.7, 2.95, 22.6), pt(3.1, 2.95, 29.5), '#ffd36a')
  fillWallY(c, 2.95, 3.06, 3.14, 22.6, 29, '#2a2218')
  // the roof: steep slate, with dormers
  poly(c, [pt(-0.25, 2.7, 26), pt(6.65, 2.7, 26), pt(6.65, 1.2, 44), pt(-0.25, 1.2, 44)], '#4a3a52')
  for (let i = 0; i < 9; i++) {
    const a = pt(-0.25, 2.7 - i * 0.167, 26 + i * 2)
    const b = pt(6.65, 2.7 - i * 0.167, 26 + i * 2)
    line(c, a[0], a[1], b[0], b[1], '#34283c', 0.5)
  }
  poly(c, [pt(-0.25, 1.2, 44), pt(6.65, 1.2, 44), pt(6.65, 0.95, 44.8), pt(-0.25, 0.95, 44.8)], '#8a7a8e')
  poly(c, [pt(6.65, 2.7, 26), pt(6.65, -0.2, 26), pt(6.65, 1.2, 44)], '#6e685c')
  tri(c, pt(6.65, 2.45, 26.8), pt(6.65, 0.0, 26.8), pt(6.65, 1.2, 42), '#5a564c')
  for (const a of [0.9, 4.6, 5.5]) {
    box(c, a, 1.95, 31, 0.8, 0.45, 0.1, '#4a3a52')
    fillWallY(c, 2.4, a, a + 0.8, 30.5, 36.5, '#8d8777')
    fillWallY(c, 2.4, a + 0.12, a + 0.68, 31.5, 35.8, '#ffd36a')
    tri(c, pt(a - 0.1, 2.45, 36.5), pt(a + 0.9, 2.45, 36.5), pt(a + 0.4, 2.45, 41), '#3a2c42')
  }
  // chimneys
  box(c, 1.6, 0.9, 38, 0.45, 0.45, 12, '#6a5a50')
  box(c, 5.0, 0.8, 38, 0.45, 0.45, 11, '#6a5a50')
  // slender towers with needle roofs
  const tower = (gx: number, gy: number, s: number, h: number, sp: number): void => {
    box(c, gx, gy, 0, s, s, h, '#918b7b')
    for (let z = 6; z < h - 6; z += 12) fillWallY(c, gy + s, gx, gx + s, z, z + 1, '#6a655a')
    for (const z of [h - 22, h - 11]) {
      fillWallY(c, gy + s, gx + s * 0.35, gx + s * 0.65, z, z + 7, '#2a2218')
      fillWallY(c, gy + s, gx + s * 0.4, gx + s * 0.6, z + 0.5, z + 6.5, '#ffd36a')
      fillWallX(c, gx + s, gy + s * 0.35, gy + s * 0.65, z, z + 7, '#2a2218')
      fillWallX(c, gx + s, gy + s * 0.4, gy + s * 0.6, z + 0.5, z + 6.5, '#e8b84a')
    }
    box(c, gx - 0.12, gy - 0.12, h - 2, s + 0.24, s + 0.24, 3, '#6a645a')
    const ap = pt(gx + s / 2, gy + s / 2, h + sp)
    tri(c, ap, pt(gx - 0.12, gy + s + 0.12, h + 1), pt(gx + s + 0.12, gy + s + 0.12, h + 1), '#54425e')
    tri(c, ap, pt(gx + s + 0.12, gy + s + 0.12, h + 1), pt(gx + s + 0.12, gy - 0.12, h + 1), '#30263a')
    rect(c, ap[0] - 0.25, ap[1] - 6, 0.5, 6, '#14161d')
    rect(c, ap[0], ap[1] - 6, 3, 1.5, '#6a1a1a')
  }
  tower(-0.9, 0.5, 1.3, 40, 26)
  tower(5.4, 0.45, 1.3, 36, 24)
  tower(2.9, 0.5, 1.0, 30, 18)
  // the signal lamp on the ridge
  box(c, 2.75, 0.95, 44, 0.5, 0.5, 2, '#2a3040')
  rect(c, 0.4, -7, 2, 1, '#ffe88a')
  c.restore()
  void r
}

// -- light, mist, and the glow of everything ------------------------------------------------------------

function drawMood(c: Ctx, W: number, H: number): void {
  const r = rng(2024)
  // warm window light spilling over the lawn, and the signal lamp
  glow(c, 470, 100, 60, '255,200,100', 0.2, 0.55)
  glow(c, 330, 140, 22, '255,200,110', 0.25, 0.6)
  glow(c, 370, 120, 14, '255,210,120', 0.3)
  glow(c, 384, 120, 8, '255,210,120', 0.3)
  glow(c, SIGNAL.x, SIGNAL.y, 10, '255,235,150', 0.55)
  // the Bat-signal: a faint beam up to the cloud, and a ghost of the emblem
  c.save()
  const g = c.createLinearGradient(0, SIGNAL.y, 0, 12)
  g.addColorStop(0, 'rgba(255,240,170,0.28)')
  g.addColorStop(1, 'rgba(255,240,170,0.03)')
  c.fillStyle = g
  c.beginPath()
  c.moveTo(SIGNAL.x - 3, SIGNAL.y)
  c.lineTo(SIGNAL.x + 3, SIGNAL.y)
  c.lineTo(SIGNAL.x + 20, 22)
  c.lineTo(SIGNAL.x - 20, 22)
  c.fill()
  c.fillStyle = 'rgba(255,238,150,0.12)'
  c.beginPath()
  c.ellipse(SIGNAL.x, 18, 22, 11, 0, 0, Math.PI * 2)
  c.fill()
  c.restore()
  batSym(c, SIGNAL.x, 19, 1.5, 'rgba(10,12,20,0.35)')

  // cavern glows
  glow(c, 222, 205, 70, '74,208,255', 0.22, 0.8) // the computer screens
  glow(c, 214, 190, 22, '120,230,255', 0.2)
  glow(c, 482, 215, 60, '255,120,90', 0.14, 0.7) // the war room
  glow(c, 468, 242, 36, '90,220,255', 0.28, 0.6) // hologram
  glow(c, 472, 318, 50, '255,194,60', 0.18, 0.5) // garage lights
  glow(c, 488, 330, 22, '120,220,255', 0.2, 0.4) // car underglow
  glow(c, 342, 340, 70, '120,190,230', 0.16, 0.45) // water
  glow(c, 152, 296, 40, '255,194,60', 0.1)
  glow(c, 246, 296, 30, '255,194,60', 0.1)
  glow(c, 227, 223, 16, '255,50,40', 0.55)
  glow(c, 227, 223, 5, '255,160,140', 0.7)
  // the holo cone
  c.save()
  const hx = 468
  const hy = 258
  const hg = c.createLinearGradient(0, hy, 0, hy - 30)
  hg.addColorStop(0, 'rgba(110,230,255,0.42)')
  hg.addColorStop(1, 'rgba(110,230,255,0.05)')
  c.fillStyle = hg
  c.beginPath()
  c.moveTo(hx - 13, hy)
  c.lineTo(hx + 13, hy)
  c.lineTo(hx + 7, hy - 30)
  c.lineTo(hx - 7, hy - 30)
  c.fill()
  c.restore()
  for (let i = 0; i < 7; i++) rect(c, hx - 8 + i * 2.4, hy - 6 - ((i * 5) % 9), 1.4, 3 + ((i * 5) % 9), 'rgba(170,245,255,0.8)')
  batSym(c, hx, hy - 24, 0.9, 'rgba(210,250,255,0.8)')
  // low mist rolling over the pool and the floors
  for (let i = 0; i < 70; i++) {
    const x = 70 + r() * 480
    const y = 318 + r() * 50
    c.fillStyle = `rgba(150,180,215,${0.04 + r() * 0.05})`
    c.fillRect(x, y, 10 + r() * 28, 1 + r() * 1.5)
  }
  // dust in the shafts of light
  for (let i = 0; i < 40; i++) rect(c, 200 + r() * 40, 170 + r() * 150, 0.5, 0.5, 'rgba(220,230,255,0.5)')
  // darken the edges of the cut so the eye stays in the middle
  c.save()
  c.globalCompositeOperation = 'source-atop'
  const vg = c.createRadialGradient(W / 2, H * 0.52, H * 0.35, W / 2, H * 0.52, W * 0.62)
  vg.addColorStop(0, 'rgba(0,0,0,0)')
  vg.addColorStop(1, 'rgba(2,3,10,0.45)')
  c.fillStyle = vg
  c.fillRect(0, 0, W, H)
  c.restore()
}

// -- where people stand and walk -------------------------------------------------------------------------

function feetOf(gx: number, gy: number, z: number): Pt {
  return PP(gx, gy, z)
}

function manorFeet(gx: number, gy: number): Pt {
  const p = project(gx, gy, 0)
  return { x: MX + p.x, y: MY + p.y }
}

function buildAnchors(m: Marks): void {
  const add = (room: 'dev' | 'meeting' | 'server' | 'lounge' | 'pantry', p: Pt): void => {
    m.anchors[room].push({ x: p.x, y: p.y })
  }
  for (const [gx, gy] of [[0.9, 2.9], [3.5, 3.0], [4.4, 1.9]] as Array<[number, number]>) add('server', feetOf(gx, gy, ZA))
  for (const [gx, gy] of [[3.0, 6.2], [4.6, 5.4], [6.2, 5.2], [7.4, 4.9]] as Array<[number, number]>) add('dev', feetOf(gx, gy, 0))
  for (const [gx, gy] of [[11.2, -3.9], [13.3, -3.9], [14.4, -5.4], [10.4, -6.2]] as Array<[number, number]>) add('meeting', feetOf(gx, gy, ZA))
  for (const [gx, gy] of [[12.4, -2.0], [15.4, -1.8], [16.8, -3.0], [16.8, -4.4]] as Array<[number, number]>) add('pantry', feetOf(gx, gy, 0))
  for (const [gx, gy] of [[1.5, 3.0], [3.0, 3.0], [4.5, 3.1], [5.8, 3.0]] as Array<[number, number]>) add('lounge', manorFeet(gx, gy))
  m.plates.server = { x: 218, y: 154 }
  m.plates.dev = { x: 80, y: 264 }
  m.plates.meeting = { x: 482, y: 176 }
  m.plates.pantry = { x: 556, y: 296 }
  m.plates.lounge = { x: 396, y: 52 }
}

function walkways(): Pt[][] {
  const up: Array<[number, number]> = [[0.8, 3.1], [3.7, 3.1], [4.55, 0.5], [4.55, -3.2], [5.0, -4.7], [9.5, -4.7], [10.4, -3.8], [14.3, -3.8]]
  const lawn: Pt[] = [manorFeet(1.2, 3.0), manorFeet(6.0, 3.0)]
  const low: Array<[number, number]> = [[2.4, 5.8], [7.2, 5.8]]
  return [up.map(([gx, gy]) => feetOf(gx, gy, ZA)), lawn, low.map(([gx, gy]) => feetOf(gx, gy, 0))]
}
