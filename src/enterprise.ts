// The Enterprise in section: a procedural, isometric-style cutaway of the NCC-1701 (TOS) and the
// NCC-1701-D (TNG). The ship points to the right; the near half is sliced away along its length so you look
// into the decks, while the far half shows its top (saucer tiers, hull strip) and both nacelles sit on
// their pylons, one behind and one in front of the cut. Drawn in screen space onto the cutaway canvas
// (bitmap px = logical px, origin at the canvas corner), once, at build time, so detail is free.

import { RES, drawPixelText, shade, textWidth } from './gfx'
import type { Pt } from './gfx'
import type { RoomId } from './rooms'

type C = CanvasRenderingContext2D
type P = [number, number]

export interface ShipMarks {
  anchors: Record<RoomId, Pt[]>
  plates: Record<RoomId, Pt>
}

// --- tiny raster toolkit (hard pixel edges at 2x) ------------------------------------------------

function rect(c: C, x: number, y: number, w: number, h: number, col: string): void {
  const l = Math.round(x * RES)
  const r = Math.round((x + w) * RES)
  const t = Math.round(y * RES)
  const b = Math.round((y + h) * RES)
  if (r <= l || b <= t) return
  c.fillStyle = col
  c.fillRect(l / RES, t / RES, (r - l) / RES, (b - t) / RES)
}

/** Even-odd scanline fill of any simple polygon. */
function poly(c: C, pts: P[], col: string): void {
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

function arc(cx: number, cy: number, rx: number, ry: number, a0 = 0, a1 = Math.PI * 2, n = 48): P[] {
  const out: P[] = []
  for (let i = 0; i <= n; i++) {
    const t = a0 + ((a1 - a0) * i) / n
    out.push([cx + Math.cos(t) * rx, cy + Math.sin(t) * ry])
  }
  return out
}

function line(c: C, x0: number, y0: number, x1: number, y1: number, col: string, t = 0.5): void {
  const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * RES))
  c.fillStyle = col
  for (let i = 0; i <= n; i++) {
    const x = x0 + ((x1 - x0) * i) / n
    const y = y0 + ((y1 - y0) * i) / n
    c.fillRect(Math.round(x * RES) / RES, Math.round(y * RES) / RES, t, t)
  }
}

function polyline(c: C, pts: P[], col: string, t = 0.5): void {
  for (let i = 1; i < pts.length; i++) line(c, pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1], col, t)
}

const SHADES = [1.28, 1.16, 1.05, 0.94, 0.83, 0.72, 0.6]

/** A lit round body along a (possibly sloped) axis: banded top-to-bottom so it reads as a cylinder. */
function tube(c: C, x0: number, x1: number, cy: (x: number) => number, rad: (x: number) => number, base: string): void {
  for (let x = x0; x < x1; x += 0.5) {
    const y = cy(x)
    const r = rad(x)
    if (r <= 0) continue
    const n = SHADES.length
    for (let i = 0; i < n; i++) rect(c, x, y - r + (i * 2 * r) / n, 0.5, (2 * r) / n + 0.25, shade(base, SHADES[i]))
  }
}

function sphere(c: C, cx: number, cy: number, r: number, base: string): void {
  for (let i = 0; i < 6; i++) {
    const k = 1 - i / 6
    poly(c, arc(cx - (1 - k) * r * 0.35, cy - (1 - k) * r * 0.35, r * k, r * k, 0, Math.PI * 2, 28), shade(base, 0.62 + i * 0.13))
  }
}

// --- profile of a cut face --------------------------------------------------------------------------

interface Prof {
  x0: number
  x1: number
  top: (x: number) => number
  bot: (x: number) => number
}
const SKIN = 3

function lerpFn(pts: P[]): (x: number) => number {
  return (x) => {
    if (x <= pts[0][0]) return pts[0][1]
    for (let i = 1; i < pts.length; i++) {
      if (x <= pts[i][0]) {
        const a = pts[i - 1]
        const b = pts[i]
        return a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0] || 1)
      }
    }
    return pts[pts.length - 1][1]
  }
}

function cutPoly(p: Prof, inset: number): P[] {
  const a = p.x0 + (inset ? inset : 0)
  const b = p.x1 - (inset ? inset : 0)
  const top: P[] = []
  const bot: P[] = []
  for (let x = a; x <= b + 0.01; x += 1) {
    let t = p.top(x) + inset
    let u = p.bot(x) - inset
    if (u < t) t = u = (t + u) / 2
    top.push([x, t])
    bot.push([x, u])
  }
  return [...top, ...bot.reverse()]
}

/** Widest x range around `hint` where a room with ceiling yt and floor line yb (plus the floor strip) fits. */
function span(p: Prof, yt: number, yb: number, hint: number): [number, number] {
  const ok = (x: number): boolean => x > p.x0 + SKIN && x < p.x1 - SKIN && p.top(x) + SKIN <= yt && p.bot(x) - SKIN >= yb + 3
  let a = hint
  let b = hint
  while (ok(a - 1)) a -= 1
  while (ok(b + 1)) b += 1
  return [a + 1, b - 1]
}

/** Back wall and floor of a whole deck, edge to edge, so the ends past the rooms are not empty voids. */
function deckFill(c: C, p: Prof, yt: number, yf: number, wall: string, floor: string): void {
  for (let x = p.x0 + SKIN; x < p.x1 - SKIN; x += 0.5) {
    const t = Math.max(p.top(x) + SKIN, yt)
    const b = Math.min(p.bot(x) - SKIN, yf + 3)
    if (b <= t) continue
    rect(c, x, t, 0.5, Math.min(b, yf) - t, wall)
    if (b > yf) rect(c, x, yf, 0.5, b - yf, floor)
  }
  for (let x = p.x0 + 8; x < p.x1 - 8; x += 6) {
    if (p.top(x) + SKIN <= yt + 5 && p.bot(x) - SKIN >= yf + 3) rect(c, x, yt + 6, 2, 3, '#ffd98a')
  }
}

// --- palette --------------------------------------------------------------------------------------------

interface Pal {
  hull: string
  wall: string
  wall2: string
  floor: string
  plate: string
  trim: string
  a1: string // main accent (bridge consoles, trim)
  a2: string
  glow: string
}
const TOS: Pal = { hull: '#d6dae2', wall: '#47536f', wall2: '#39435c', floor: '#9aa4bd', plate: '#6a7592', trim: '#c7ceda', a1: '#e5483b', a2: '#f2b632', glow: '#59c8ff' }
const TNG: Pal = { hull: '#b9c1d0', wall: '#363a58', wall2: '#2b2e47', floor: '#8089ab', plate: '#575d80', trim: '#a8b0c8', a1: '#ff9c33', a2: '#c58cf0', glow: '#59a8ff' }

// --- furniture and room interiors --------------------------------------------------------------------
// Every room is the rectangle a..b, ceiling yt, floor line yf (feet stand at yf + 2 on a 3 px floor strip).

type Spots = number[]

function roomShell(c: C, pal: Pal, a: number, b: number, yt: number, yf: number, alt = false): void {
  rect(c, a, yt, b - a, yf - yt, alt ? pal.wall2 : pal.wall)
  rect(c, a, yt, b - a, 1.5, shade(pal.wall, 0.55))
  for (let x = a + 6; x < b - 4; x += 12) rect(c, x, yt + 0.5, 3, 0.5, '#fff6c8') // ceiling lights
  for (let x = a + 14; x < b - 2; x += 28) rect(c, x, yt + 1.5, 0.5, yf - yt - 1.5, shade(pal.wall, 0.8)) // panel seams
  rect(c, a, yf - 1, b - a, 1, shade(pal.wall, 1.25))
  rect(c, a, yf, b - a, 3, pal.floor)
  rect(c, a, yf + 2, b - a, 1, shade(pal.floor, 0.7))
}

function console_(c: C, x: number, yf: number, w: number, h: number, scr: string, lit = '#5bd68a'): void {
  rect(c, x, yf - h, w, h, '#3a4256')
  rect(c, x, yf - h, w, 1, '#6a7490')
  rect(c, x + 1, yf - h + 2, w - 2, Math.max(2, h * 0.4), scr)
  for (let i = 0; i < Math.floor((w - 2) / 2); i++) rect(c, x + 1 + i * 2, yf - 2.5, 1, 1, i % 3 === 0 ? '#e5483b' : i % 3 === 1 ? '#f2b632' : lit)
}

function chair(c: C, x: number, yf: number, col: string, big = false): void {
  const h = big ? 9 : 6
  rect(c, x, yf - h, 2, h, shade(col, 0.8)) // back
  rect(c, x - 0.5, yf - h, 0.5, 1, shade(col, 1.3))
  rect(c, x - (big ? 4 : 3), yf - 3, big ? 6 : 5, 1.5, col) // seat
  rect(c, x - 1, yf - 1.5, 1, 1.5, '#2a2f3e')
}

function viewscreen(c: C, x: number, y: number, w: number, h: number, seed: number, tng: boolean): void {
  rect(c, x - 1, y - 1, w + 2, h + 2, '#a8b0c4')
  rect(c, x, y, w, h, '#050a1c')
  for (let i = 0; i < w * h * 0.04; i++) {
    const t = (Math.sin(seed * 9.1 + i * 12.989) * 43758.5453) % 1
    const u = (Math.sin(seed * 3.7 + i * 78.233) * 12345.6789) % 1
    rect(c, x + Math.abs(t) * (w - 1), y + Math.abs(u) * (h - 1), 0.5, 0.5, '#e8f0ff')
  }
  const pr = h * 0.42
  poly(c, arc(x + w * 0.7, y + h * 0.62, pr, pr, Math.PI, Math.PI * 2, 24).map(([px, py]): P => [Math.min(x + w, Math.max(x, px)), py]), tng ? '#3a6ab5' : '#4b8a58')
  poly(c, arc(x + w * 0.7, y + h * 0.62, pr * 0.8, pr * 0.8, Math.PI * 1.05, Math.PI * 1.7, 20), tng ? '#6aa0e0' : '#7ab67a')
}

function bridge(c: C, pal: Pal, a: number, b: number, yt: number, yf: number, tng: boolean): Spots {
  roomShell(c, pal, a, b, yt, yf)
  const h = yf - yt
  const sw = Math.min(64, (b - a) * 0.36)
  viewscreen(c, b - sw - 4, yt + 4, sw, h - 12, tng ? 3 : 7, tng)
  const cx = (a + b) / 2 - 10
  // stations on the aft wall
  let k = 0
  for (let x = a + 6; x < cx - 22; x += 16) {
    console_(c, x, yf, 13, 10, k % 2 ? '#1c4a7a' : '#2a6a52', tng ? '#c58cf0' : '#5bd68a')
    k++
  }
  // helm and navigation in front of the screen
  for (const dx of [-24, -9]) {
    console_(c, b - sw - 6 + dx, yf, 11, 8, '#1c4a7a')
    chair(c, b - sw - 12 + dx, yf, tng ? '#7a6a9a' : '#3a5a8a')
  }
  // captain's chair + rail
  rect(c, cx - 22, yf - 4, 44, 0.8, pal.trim)
  for (let x = cx - 22; x <= cx + 21; x += 8) rect(c, x, yf - 4, 0.8, 4, pal.trim)
  chair(c, cx + 2, yf, tng ? '#8a7aa8' : '#6a8a4a', true)
  if (tng) {
    chair(c, cx - 8, yf, '#8a7aa8')
    chair(c, cx + 12, yf, '#8a7aa8')
  }
  // red alert beacon
  rect(c, a + 3, yt + 2, 2, 2, pal.a1)
  return [a + 30, cx - 12, cx + 14, b - sw - 38, b - sw - 14]
}

function briefing(c: C, pal: Pal, a: number, b: number, yt: number, yf: number, tng: boolean): Spots {
  roomShell(c, pal, a, b, yt, yf, true)
  // star map / display on the back wall
  const w = Math.min(58, (b - a) * 0.5)
  const sx = (a + b) / 2 - w / 2
  rect(c, sx - 1, yt + 4, w + 2, 11, '#a8b0c4')
  rect(c, sx, yt + 5, w, 9, '#06102a')
  for (let i = 0; i < 14; i++) rect(c, sx + 3 + ((i * 37) % (w - 6)), yt + 6 + ((i * 11) % 7), 0.5, 0.5, i % 3 ? '#dfe8ff' : pal.a2)
  polyline(c, [[sx + 6, yt + 11], [sx + 16, yt + 8], [sx + 27, yt + 12], [sx + 40, yt + 8]], pal.glow)
  // the long table with chairs
  const tx = a + 10
  const tw = b - a - 20
  rect(c, tx, yf - 8, tw, 2, tng ? '#9a8ab8' : '#c9ced8')
  rect(c, tx + 2, yf - 6, tw - 4, 1, shade(tng ? '#9a8ab8' : '#c9ced8', 0.6))
  for (let x = tx + 6; x < tx + tw - 5; x += 14) rect(c, x, yf - 6, 1.5, 6, '#2a2f3e')
  for (let x = tx + 3; x < tx + tw - 4; x += 14) chair(c, x, yf - 0.5, tng ? '#7a6a9a' : '#3a5a8a')
  for (let x = tx + 9; x < tx + tw - 8; x += 14) rect(c, x, yf - 9.5, 1.5, 1.5, pal.a2) // table lamps
  const s: Spots = []
  for (let x = tx + 12; x < tx + tw - 6; x += 18) s.push(x)
  return s
}

function recRoom(c: C, pal: Pal, a: number, b: number, yt: number, yf: number, tng: boolean): Spots {
  roomShell(c, pal, a, b, yt, yf, true)
  // big windows on space
  const wx0 = a + 8
  const wx1 = b - 8
  rect(c, wx0 - 1, yt + 4, wx1 - wx0 + 2, 9, '#a8b0c4')
  rect(c, wx0, yt + 5, wx1 - wx0, 7, '#050a1c')
  for (let i = 0; i < 20; i++) rect(c, wx0 + 2 + ((i * 29) % (wx1 - wx0 - 4)), yt + 6 + ((i * 7) % 5), 0.5, 0.5, '#dfe8ff')
  for (let x = wx0 + 20; x < wx1; x += 20) rect(c, x, yt + 5, 1, 7, '#a8b0c4')
  // bar counter with bottles and stools (Ten Forward on the D)
  const bx = b - 52
  rect(c, bx, yf - 7, 44, 7, tng ? '#7a4a30' : '#5a5f78')
  rect(c, bx, yf - 8, 44, 1.5, tng ? '#c58a5a' : '#c9ced8')
  for (let i = 0; i < 5; i++) rect(c, bx + 4 + i * 8, yf - 13, 1.5, 4.5, ['#59c8ff', '#f2b632', '#e5483b', '#5bd68a', '#c58cf0'][i])
  for (let i = 0; i < 4; i++) {
    rect(c, bx + 6 + i * 10, yf - 5, 3, 1, '#2a2f3e')
    rect(c, bx + 7 + i * 10, yf - 4, 1, 4, '#2a2f3e')
  }
  // round tables
  for (const x of [a + 14, a + 44]) {
    rect(c, x, yf - 6, 11, 1.5, '#c9ced8')
    rect(c, x + 5, yf - 4.5, 1, 4.5, '#2a2f3e')
    rect(c, x + 4, yf - 8, 2, 2, pal.a2)
    chair(c, x - 4, yf, '#3a5a8a')
    chair(c, x + 15, yf, '#3a5a8a')
  }
  return [a + 30, a + 60, bx - 8, bx + 12, bx + 30]
}

/** The warp core: a glowing banded column in a frame, orange caps, a glow on the floor. */
function warpCore(c: C, x: number, yt: number, yf: number, cw: number): void {
  const h = yf - yt
  rect(c, x - cw / 2 - 2, yt, cw + 4, h, '#2a3248')
  rect(c, x - cw / 2, yt + 1, cw, h - 2, '#07182c')
  for (let z = yt + 2; z < yf - 3; z += 0.5) {
    const p = (Math.sin(z * 0.75) + 1) / 2
    rect(c, x - cw / 2 + 1, z, cw - 2, 0.5, `rgb(${50 + p * 70},${150 + p * 90},255)`)
  }
  rect(c, x - 1, yt + 2, 2, h - 5, '#e8fbff')
  rect(c, x - cw / 2 - 3, yf - 3, cw + 6, 3, '#ff9c33')
  rect(c, x - cw / 2 - 3, yt, cw + 6, 2.5, '#ff9c33')
  rect(c, x - 14, yf, 28, 1, 'rgba(120,200,255,0.55)')
}

function engineering(c: C, pal: Pal, a: number, b: number, yt: number, yf: number, coreX: number, tng: boolean): Spots {
  roomShell(c, pal, a, b, yt, yf, true)
  // pipes along the ceiling
  rect(c, a, yt + 2, b - a, 1.5, '#5a6580')
  rect(c, a, yt + 4, b - a, 0.5, '#3a4256')
  // consoles on both sides
  for (const x of [a + 6, a + 22]) console_(c, x, yf, 13, 10, '#1c4a7a', '#ffb830')
  for (const x of [b - 36, b - 20]) console_(c, x, yf, 13, 10, '#2a6a52', '#59e0ff')
  if (tng) {
    // tall wall: stacked display panels (the big core is drawn over the whole hull afterwards)
    for (let x = b - 110; x < b - 12; x += 22) {
      rect(c, x, yt + 8, 18, 16, '#1a2040')
      rect(c, x + 1, yt + 9, 16, 14, '#2a3a6a')
      for (let i = 0; i < 4; i++) rect(c, x + 2, yt + 10.5 + i * 3.2, 5 + ((x * 7 + i * 5) % 9), 1.4, [pal.a1, pal.a2, '#59a8ff', '#e5483b'][i])
    }
  } else {
    warpCore(c, coreX, yt, yf, 10)
  }
  return [coreX - 24, coreX + 24, a + 40, b - 52, coreX + 38]
}

function sickbay(c: C, pal: Pal, a: number, b: number, yt: number, yf: number): Spots {
  roomShell(c, pal, a, b, yt, yf)
  rect(c, a, yt + 1.5, b - a, yf - yt - 1.5, '#cfe0e6') // white sickbay walls
  rect(c, a, yt + 1.5, b - a, 1, '#9ab8c4')
  for (let x = a + 12; x < b - 4; x += 28) rect(c, x, yt + 2, 0.5, yf - yt - 3, '#a8c4cc')
  // biobeds with green monitors
  for (const x of [a + 6, a + 38]) {
    rect(c, x, yf - 6, 22, 2.5, '#e8eef2')
    rect(c, x, yf - 4, 22, 1, '#8aa0aa')
    rect(c, x + 2, yf - 3, 1, 3, '#4a5468')
    rect(c, x + 19, yf - 3, 1, 3, '#4a5468')
    rect(c, x + 3, yf - 7.5, 6, 1.5, '#9bb0ba') // pillow
    rect(c, x + 10, yf - 15, 9, 6, '#1c3a2a')
    rect(c, x + 11, yf - 14, 7, 4, '#0a1a12')
    polyline(c, [[x + 11, yf - 12], [x + 13, yf - 12], [x + 14, yf - 14], [x + 15, yf - 11], [x + 17, yf - 12]], '#5bd68a')
  }
  // a red cross
  rect(c, b - 12, yt + 5, 2, 7, '#e5483b')
  rect(c, b - 14.5, yt + 7.5, 7, 2, '#e5483b')
  return [a + 20, a + 52, a + 76, b - 22]
}

function transporter(c: C, pal: Pal, a: number, b: number, yt: number, yf: number, tng: boolean): Spots {
  roomShell(c, pal, a, b, yt, yf, true)
  // the pad: a raised platform with three glowing discs, and a control console
  const px = a + 12
  rect(c, px, yf - 3, 40, 3, '#4a5468')
  rect(c, px, yf - 4, 40, 1, '#8a93a6')
  for (const x of [px + 6, px + 17, px + 28]) {
    rect(c, x, yf - 5, 7, 1.5, tng ? '#59a8ff' : '#7ae0ff')
    rect(c, x + 1, yf - 5.5, 5, 0.5, '#e8fbff')
    rect(c, x + 2, yf - 17, 3, 12, 'rgba(110,200,255,0.25)')
  }
  rect(c, px + 14, yt + 3, 12, 2, '#59c8ff') // emitter above
  console_(c, px + 48, yf, 16, 11, '#1c4a7a', '#ffb830')
  return [px + 9, px + 20, px + 31, px + 52]
}

// --- the ship --------------------------------------------------------------------------------------------

export function drawShip(c: C, o: { minX: number; minY: number; width: number; height: number }, era: 'tos' | 'tng'): ShipMarks {
  c.save()
  c.translate(o.minX, o.minY + (era === 'tng' ? 0 : 14)) // from here on, coordinates are bitmap pixels
  const tng = era === 'tng'
  const pal = tng ? TNG : TOS
  const hullC = pal.hull
  const outline = '#161a28'
  const anchors: Record<RoomId, Pt[]> = { dev: [], meeting: [], server: [], lounge: [], pantry: [] }
  const plates = {} as Record<RoomId, Pt>
  const stand = (room: RoomId, xs: number[], yf: number): void => {
    for (const x of xs) anchors[room].push({ x, y: yf + 2 })
  }

  // ---- geometry per era ----
  const S = tng
    ? { cx: 452, base: 176, R: 166, ratio: 0.46, rim: 4, ht: 48, hb: 38, dd: 28, dr: 30, dh: 15 }
    : { cx: 464, base: 170, R: 150, ratio: 0.44, rim: 4, ht: 40, hb: 30, dd: 0, dr: 26, dh: 13 }
  const upBase = (r: number): number => S.rim + S.ht * Math.pow(Math.max(0, 1 - Math.pow(r / S.R, 4)), 0.8)
  const dnBase = (r: number): number => S.rim + S.hb * Math.pow(Math.max(0, 1 - Math.pow(r / S.R, 4)), 0.8)
  const domeUp = (x: number): number => {
    const d = Math.abs(x - (S.cx + S.dd)) / S.dr
    return d >= 1 ? 0 : S.dh * Math.sqrt(1 - d * d)
  }
  const saucer: Prof = {
    x0: S.cx - S.R,
    x1: S.cx + S.R,
    top: (x) => S.base - upBase(Math.abs(x - S.cx)) - domeUp(x),
    bot: (x) => S.base + dnBase(Math.abs(x - S.cx))
  }

  // Secondary hull
  let hull: Prof
  let hullTopY: number
  if (tng) {
    const T = lerpFn([[96, 272], [140, 252], [230, 254], [300, 262], [340, 276], [398, 302]])
    const B = lerpFn([[96, 320], [130, 344], [230, 354], [320, 352], [372, 344], [398, 334]])
    hull = { x0: 96, x1: 398, top: T, bot: B }
    hullTopY = 252
  } else {
    const x0 = 128
    const x1 = 462
    const rmax = 36
    const cy = 300
    const rf = (x: number): number => {
      const t = (x - x0) / (x1 - x0)
      const aft = t < 0.5 ? 0.5 + 0.5 * Math.sin((t / 0.5) * (Math.PI / 2)) : 1
      const fore = t > 0.92 ? Math.sqrt(Math.max(0, 1 - Math.pow((t - 0.92) / 0.08, 2))) * 0.8 + 0.2 : 1
      return rmax * Math.min(aft, fore)
    }
    hull = { x0, x1, top: (x) => cy - rf(x), bot: (x) => cy + rf(x) }
    hullTopY = cy - rmax
  }

  // ======== far nacelle + pylon (behind everything) ========
  const nacelle = (near: boolean): void => {
    const dy = near ? 0 : -56
    const shadeK = near ? 1 : 0.8
    const col = shade(hullC, shadeK)
    const rn = tng ? 14 : 13
    if (tng) {
      const ax = 44
      const fx = 282
      const cyF = (x: number): number => 164 + dy + ((x - ax) / (fx - ax)) * 44
      // pylon: swept forward and out from the hull's upper aft
      const base = near ? hullTopY + 6 : hullTopY - 3
      poly(c, [[176, base + 4], [250, base + 6], [208, cyF(208) + rn - 2], [150, cyF(150) + rn - 2]], shade(hullC, near ? 0.74 : 0.6))
      poly(c, [[176, base + 4], [204, base + 5], [172, cyF(172) + rn - 2], [150, cyF(150) + rn - 2]], shade(hullC, near ? 0.9 : 0.7))
      tube(c, ax, fx, cyF, () => rn, col)
      // blue warp coil glowing along the nacelle, with the aft grille
      for (let x = ax + 36; x < fx - 28; x += 0.5) {
        const y = cyF(x)
        rect(c, x, y - 3.5, 0.5, 7, x % 6 < 4 ? '#58b8ff' : '#2a78c8')
        rect(c, x, y - 1, 0.5, 2, '#d8f0ff')
      }
      rect(c, ax - 2, cyF(ax) - rn + 2, 3, rn * 2 - 4, '#3a4256')
      for (let i = 0; i < 4; i++) rect(c, ax + 6 + i * 6, cyF(ax + 6 + i * 6) - rn + 1, 1, 2 * rn - 2, shade(col, 0.55)) // plating seams
      // bussard collector: red dome with a blue ring behind it
      rect(c, fx - 6, cyF(fx) - rn + 1, 5, 2 * rn - 2, '#3a6ac8')
      poly(c, arc(fx, cyF(fx), 12, rn - 1, -Math.PI / 2, Math.PI / 2, 22), '#9a1a24')
      poly(c, arc(fx + 1, cyF(fx), 8, rn - 4, -Math.PI / 2, Math.PI / 2, 18), '#e83a3a')
      poly(c, arc(fx + 2, cyF(fx) - 2, 4, 5, -Math.PI / 2, Math.PI / 2, 12), '#ff9a8a')
    } else {
      const ax = 36
      const fx = 292
      const cyF = (): number => 213 + dy
      // pylon: a thin strut up from the hull, sloping outward
      const base = near ? hullTopY + 4 : hullTopY - 4
      poly(c, [[196, base], [226, base], [212, cyF() + rn - 2], [196, cyF() + rn - 2]], shade(hullC, near ? 0.78 : 0.62))
      poly(c, [[196, base], [208, base], [204, cyF() + rn - 2], [196, cyF() + rn - 2]], shade(hullC, near ? 0.92 : 0.72))
      const rr = (x: number): number => (x < ax + 8 ? rn * 0.8 : rn)
      tube(c, ax, fx, cyF, rr, col)
      // glowing aft grille and the blue band
      rect(c, ax + 4, cyF() - 8, 30, 16, '#1a2a44')
      for (let x = ax + 5; x < ax + 33; x += 1.5) rect(c, x, cyF() - 7, 0.8, 14, x % 3 < 1.6 ? '#ff7a3a' : '#ffc470')
      rect(c, ax + 38, cyF() - 6, 150, 3.5, '#4aa8e8')
      rect(c, ax + 38, cyF() - 6, 150, 0.5, '#bfe6ff')
      for (let x = ax + 44; x < ax + 190; x += 14) rect(c, x, cyF() - rn, 0.5, rn * 2, shade(col, 0.6))
      // red bussard dome at the front
      sphere(c, fx, cyF(), rn, '#e8483b')
      rect(c, fx - 6, cyF() - 6, 4, 2, '#ffb8a0')
    }
  }
  nacelle(false)

  // ======== far half of the hull and the far half of the saucer's top (seen from above) ========
  // secondary hull: a thin top strip above the cut (the far half curving away)
  {
    const strip = cutPoly({ x0: hull.x0, x1: hull.x1, top: (x) => hull.top(x) - (tng ? 5 : 4), bot: hull.bot }, 0)
    poly(c, strip, shade(hullC, 1.12))
  }
  // saucer tiers: half ellipses stacked from the rim up to the dome, lit more towards the middle
  const tiers = 30
  for (let k = 0; k <= tiers; k++) {
    const r = S.R * Math.pow(1 - k / (tiers + 1), 1.15)
    const yc = S.base - upBase(r)
    const band = tng && r > S.R * 0.9 ? 0.86 : 1 // the darker outer rim band of the D
    poly(c, arc(S.cx, yc, r, r * S.ratio, Math.PI, Math.PI * 2, 56), shade(hullC, band * (0.7 + 0.5 * (k / tiers) + (k % 6 === 0 ? -0.07 : 0))))
  }
  // dome on top of the far half
  {
    const dxc = S.cx + S.dd
    const dyc = S.base - upBase(Math.abs(dxc - S.cx))
    for (let k = 0; k < 6; k++) {
      const r = S.dr * (1 - k / 6)
      poly(c, arc(dxc, dyc - S.dh * Math.sqrt(1 - Math.pow(1 - k / 6, 2)) + 0, r, r * S.ratio, Math.PI, Math.PI * 2, 30), shade(hullC, 0.9 + k * 0.08))
    }
  }
  // plating lines: radial seams and a few concentric ring lines
  for (let a = Math.PI * 1.06; a < Math.PI * 1.96; a += tng ? 0.16 : 0.2) {
    const pts: P[] = []
    for (let r = S.R * 0.3; r <= S.R * 0.98; r += 4) pts.push([S.cx + Math.cos(a) * r, S.base - upBase(r) + Math.sin(a) * r * S.ratio])
    polyline(c, pts, shade(hullC, 0.66))
  }
  for (const f of tng ? [0.46, 0.7, 0.86] : [0.5, 0.75]) {
    const r = S.R * f
    polyline(c, arc(S.cx, S.base - upBase(r), r, r * S.ratio, Math.PI, Math.PI * 2, 70), shade(hullC, 0.58))
  }
  // rim lights / windows on the far rim, a second ring of windows on the TNG saucer
  const rimR = S.R * 0.975
  for (let a = Math.PI * 1.02; a < Math.PI * 1.99; a += tng ? 0.07 : 0.1) {
    const x = S.cx + Math.cos(a) * rimR
    const y = S.base - upBase(rimR) + Math.sin(a) * rimR * S.ratio
    rect(c, x, y, 1, 0.5, tng ? (Math.round(a * 14) % 4 === 0 ? '#9ad0ff' : '#ffe9a8') : '#ffe9a8')
  }
  if (tng) {
    for (let a = Math.PI * 1.04; a < Math.PI * 1.97; a += 0.11) {
      const r = S.R * 0.9
      rect(c, S.cx + Math.cos(a) * r, S.base - upBase(r) + Math.sin(a) * r * S.ratio, 0.8, 0.5, '#ffe9a8')
    }
  }
  // impulse engines: glowing slits at the aft of the saucer's top
  {
    const xi = S.cx - S.R * 0.62
    const yi = S.base - upBase(S.R * 0.62) - S.R * 0.62 * S.ratio * 0.28
    rect(c, xi - 9, yi - 1, 18, 2.5, '#2a1a1a')
    rect(c, xi - 8, yi - 0.5, 16, 1.5, tng ? '#ff5a3a' : '#ff9c33')
    rect(c, xi - 5, yi, 10, 0.5, '#ffe0a0')
  }
  // registry marks across the top surface
  {
    const txt = tng ? 'NCC-1701-D' : 'NCC-1701'
    const tw = textWidth(txt)
    const rr = S.R * 0.66
    drawPixelText(c, txt, S.cx - tw / 2 - (tng ? 40 : 0), S.base - upBase(rr) - rr * S.ratio * 0.88 - 2, '#6a7488')
  }

  // ======== neck (cut) ========
  const scaleAbout = (pts: P[], k: number): P[] => {
    const mx = pts.reduce((t, p) => t + p[0], 0) / pts.length
    const my = pts.reduce((t, p) => t + p[1], 0) / pts.length
    return pts.map(([x, y]): P => [mx + (x - mx) * k, my + (y - my) * k])
  }
  const neck: P[] = tng
    ? [[338, saucer.bot(338) - 2], [418, saucer.bot(418) - 2], [388, hull.top(388) + 3], [304, hull.top(304) + 3]]
    : [[404, saucer.bot(404) - 2], [440, saucer.bot(440) - 2], [446, hull.top(446) + 3], [412, hull.top(412) + 3]]
  poly(c, scaleAbout(neck, 1.03), outline)
  poly(c, neck, hullC)
  poly(c, scaleAbout(neck, tng ? 0.6 : 0.62), '#0c1020')
  // a turbolift car in the shaft, with a cable
  {
    const mx = neck.reduce((t, p) => t + p[0], 0) / 4
    const my = neck.reduce((t, p) => t + p[1], 0) / 4
    rect(c, mx - 3, my - 6, 8, 12, '#3a4256')
    rect(c, mx - 2, my - 5, 6, 6, '#173a7a')
    rect(c, mx, my + 1, 2, 4, '#e8c050')
    rect(c, mx + 0.5, my - 26, 1, 20, '#5a6580')
    if (tng) for (let i = 0; i < 5; i++) rect(c, mx - 22 + i * 3 + (i % 2) * 40, my - 20 + i * 8, 2, 2, '#ffd98a')
  }

  // ======== the cut faces ========
  const face = (p: Prof): void => {
    poly(c, cutPoly(p, -1), outline) // outline
    poly(c, cutPoly(p, 0), hullC) // skin
    poly(c, cutPoly(p, SKIN), '#161c30') // inside
  }
  face(hull)
  face(saucer)
  // skin lighting: a bright upper edge, a darker belly
  polyline(c, Array.from({ length: Math.floor(hull.x1 - hull.x0) }, (_, i): P => [hull.x0 + i, hull.top(hull.x0 + i) + 0.5]), '#f4f7fb')
  polyline(c, Array.from({ length: Math.floor(saucer.x1 - saucer.x0) }, (_, i): P => [saucer.x0 + i, saucer.top(saucer.x0 + i) + 0.5]), '#f4f7fb')
  polyline(c, Array.from({ length: Math.floor(saucer.x1 - saucer.x0) }, (_, i): P => [saucer.x0 + i, saucer.bot(saucer.x0 + i) - 0.5]), shade(hullC, 0.55))
  polyline(c, Array.from({ length: Math.floor(hull.x1 - hull.x0) }, (_, i): P => [hull.x0 + i, hull.bot(hull.x0 + i) - 0.5]), shade(hullC, 0.55))
  // hull plating lines across the cut skin
  for (let x = saucer.x0 + 14; x < saucer.x1 - 6; x += 18) rect(c, x, saucer.top(x), 0.5, SKIN, shade(hullC, 0.6))
  for (let x = hull.x0 + 14; x < hull.x1 - 6; x += 16) rect(c, x, hull.top(x), 0.5, SKIN, shade(hullC, 0.6))

  // ---- saucer decks ----
  const sfU = S.base - 6 // upper deck floor line
  const sfL = S.base + 22 // lower deck floor line
  const dH = 25
  deckFill(c, saucer, sfU - dH, sfU, shade(pal.wall2, 0.8), shade(pal.floor, 0.8))
  deckFill(c, saucer, sfL - dH, sfL, shade(pal.wall2, 0.8), shade(pal.floor, 0.8))
  // the bridge module: its glass band above the room ceiling
  for (let x = S.cx + S.dd - S.dr + 1; x < S.cx + S.dd + S.dr - 1; x += 0.5) {
    const t = saucer.top(x) + SKIN
    if (t < sfU - dH) {
      rect(c, x, t, 0.5, sfU - dH - t, '#3a4a70')
      if (t < sfU - dH - 3) rect(c, x, t + 1.5, 0.5, Math.min(4, sfU - dH - t - 3), '#ffd98a')
      if (Math.round(x * 2) % 14 === 0) rect(c, x, t, 0.5, sfU - dH - t, '#222c48') // window mullions
    }
  }
  rect(c, S.cx - S.R + 8, sfU + 3, 2 * S.R - 16, 3, '#2a3040') // deck plate between
  {
    const [a, b] = span(saucer, sfU - dH, sfU, S.cx)
    const sp = bridge(c, pal, a + 1, b - 1, sfU - dH, sfU, tng)
    stand('dev', sp.filter((x) => x > a + 8 && x < b - 8), sfU)
    plates.dev = { x: S.cx + S.dd, y: 124 - (tng ? 66 : 54) }
  }
  {
    const [a, b] = span(saucer, sfL - dH, sfL, S.cx)
    const mid = S.cx + (tng ? 6 : 4)
    const sp1 = recRoom(c, pal, a + 1, mid - 2, sfL - dH, sfL, tng)
    const sp2 = briefing(c, pal, mid + 2, b - 1, sfL - dH, sfL, tng)
    rect(c, mid - 2, sfL - dH, 4, dH + 3, '#2a3040')
    rect(c, mid - 1, sfL - 12, 2, 12, '#8a93a6') // door
    stand('lounge', sp1.slice(0, 4), sfL)
    stand('meeting', sp2, sfL)
    plates.lounge = { x: S.cx - (tng ? 100 : 80), y: S.base + 52 }
    plates.meeting = { x: S.cx + 84, y: S.base + 52 }
  }

  // ---- hull decks ----
  if (tng) {
    // upper level: transporter room and sickbay; lower level: double-height engineering, the core runs through both
    const yU = 284
    const yL = 336
    const dw = shade(pal.wall2, 0.8)
    const df = shade(pal.floor, 0.8)
    deckFill(c, hull, 259, yU, dw, df)
    deckFill(c, hull, 291, yL, dw, df)
    const coreX = 214
    {
      const [a, b] = span(hull, 291, yL, 230)
      const sp = engineering(c, pal, a + 1, b - 1, 291, yL, coreX, true)
      stand('server', sp.filter((x) => x > a + 6 && x < b - 6), yL)
    }
    rect(c, 100, yU + 3, 270, 3, '#2a3040')
    {
      const [a, b] = span(hull, 259, yU, 180)
      const sp2 = transporter(c, pal, a + 1, coreX - 12, 259, yU, true)
      const sp1 = sickbay(c, pal, coreX + 12, b - 1, 259, yU)
      stand('pantry', [...sp2.slice(0, 2), ...sp1.slice(0, 2)], yU)
    }
    // the warp core runs from the hull roof to the engineering floor, through the deck plate
    warpCore(c, coreX, hull.top(coreX) + SKIN, yL, 14)
    plates.server = { x: 214, y: 367 }
    plates.pantry = { x: 330, y: 367 }
  } else {
    const yU = 289
    const yL = 322
    const hH = 25
    deckFill(c, hull, yL - hH, yL, shade(pal.wall2, 0.8), shade(pal.floor, 0.8))
    deckFill(c, hull, yU - hH, yU, shade(pal.wall2, 0.8), shade(pal.floor, 0.8))
    {
      const [a, b] = span(hull, yL - hH, yL, 330)
      const sp = engineering(c, pal, a + 1, b - 1, yL - hH, yL, 280, false)
      stand('server', sp, yL)
    }
    rect(c, hull.x0 + 20, yU + 3, hull.x1 - hull.x0 - 44, 3, '#2a3040')
    {
      const [a, b] = span(hull, yU - hH, yU, 355)
      const mid = (a + b) / 2 - 4
      const sp1 = transporter(c, pal, a + 1, mid - 2, yU - hH, yU, false)
      const sp2 = sickbay(c, pal, mid + 2, b - 1, yU - hH, yU)
      rect(c, mid - 2, yU - hH, 4, hH + 3, '#2a3040')
      stand('pantry', [...sp1.slice(0, 2), ...sp2.slice(0, 2)], yU)
    }
    warpCore(c, 280, hull.top(280) + SKIN, yL, 10) // runs up through the deck plate
    plates.server = { x: 285, y: 352 }
    plates.pantry = { x: 392, y: 258 }
  }

  // ======== deflector dish at the hull's front ========
  {
    const fx = hull.x1
    const cyH = (hull.top(fx - 4) + hull.bot(fx - 4)) / 2
    const ry = (hull.bot(fx - 4) - hull.top(fx - 4)) / 2
    poly(c, arc(fx - 1, cyH, 7, ry - 1, -Math.PI / 2, Math.PI / 2, 26), '#3a4256')
    poly(c, arc(fx + 0.5, cyH, 5.5, ry - 4, -Math.PI / 2, Math.PI / 2, 26), tng ? '#ff9c33' : '#59c8ff')
    poly(c, arc(fx + 1.5, cyH, 3.2, ry - 9, -Math.PI / 2, Math.PI / 2, 22), tng ? '#ffe0a0' : '#d8f4ff')
    rect(c, fx + 2, cyH - 1, 2, 2, '#ffffff')
  }

  // ======== near nacelle (in front of the cut), then running lights ========
  nacelle(true)
  // running lights: red/green nav lights and a white strobe on the nacelle tips and saucer rim
  const beacon = (x: number, y: number, col: string): void => {
    rect(c, x - 1, y - 1, 3, 3, 'rgba(255,255,255,0.18)')
    rect(c, x, y, 1, 1, col)
  }
  beacon(S.cx - S.R + 1, S.base, '#ff4a3a')
  beacon(S.cx + S.R - 1, S.base, '#4aff7a')
  beacon(hull.x0 + 2, (hull.top(hull.x0 + 2) + hull.bot(hull.x0 + 2)) / 2, '#ffffff')
  beacon(S.cx + S.dd, S.base - upBase(Math.abs(S.dd)) - S.dh - 2, '#ffffff')
  // windows along the hull skin and the neck
  for (let x = hull.x0 + 20; x < hull.x1 - 10; x += 6) rect(c, x, hull.bot(x) + 0.0, 1, 0.5, '#ffe9a8')

  c.restore()
  const dy = tng ? 0 : 14 // sit the TOS ship lower in its canvas
  for (const id of Object.keys(anchors) as RoomId[]) {
    for (const p of anchors[id]) p.y += dy
    plates[id].y += dy
  }
  return { anchors, plates }
}
