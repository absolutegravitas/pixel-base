// "Wall Street": an exchange trading floor. Dark panelled walls with scrolling ticker boards, trading
// booths with candlestick monitors and a phone, a bronze charging bull, paper littering the carpet, and
// ticker tape drifting down. Procedural art, like the rest.

import { drawBox, fillFloorRect, fillWallY, palette, rng, shade } from './gfx'
import { GRID_H, GRID_W } from './rooms'
import type { RoomId } from './rooms'
import type { Motif } from './motifs'
import { disc, pill, wp, wr } from './trek'

type Ctx = CanvasRenderingContext2D
type Plane = 'y' | 'x'

const UP = '#35e08a'
const DOWN = '#ff5a4a'
const AMBER = '#ffb830'
const BRASS = '#c9a24a'

/** A row of LED "stock" cells on a wall: coloured ticks with a little arrow each. */
function tickerRow(ctx: Ctx, plane: Plane, a: number, b: number, z: number, seed: number): void {
  const r = rng(seed)
  wr(ctx, plane, a, b, z, z + 4, '#06080c')
  for (let u = a + 0.08; u < b - 0.4; u += 0.42) {
    const up = r() > 0.45
    const col = up ? UP : DOWN
    wr(ctx, plane, u, u + 0.1, z + 1, z + 3, AMBER) // symbol
    wr(ctx, plane, u + 0.14, u + 0.2, z + 1, z + 3, AMBER)
    wr(ctx, plane, u + 0.24, u + 0.36, z + 0.8, z + 1.4, col)
    wp(ctx, plane, up ? [[u + 0.3, z + 3.3], [u + 0.25, z + 2.3], [u + 0.35, z + 2.3]] : [[u + 0.3, z + 1.7], [u + 0.25, z + 2.7], [u + 0.35, z + 2.7]], col)
  }
}

function wsWalls(ctx: Ctx): void {
  for (const [plane, len] of [['y', GRID_W], ['x', GRID_H]] as Array<[Plane, number]>) {
    wr(ctx, plane, 0, len, 5, 15, '#2c211b') // dark panelled lower wall
    for (let a = 0; a < len; a += 1.0) {
      wr(ctx, plane, a + 0.05, a + 0.95, 6.5, 13.5, '#3a2c24')
      wr(ctx, plane, a + 0.05, a + 0.95, 13, 13.5, shade('#3a2c24', 1.4))
    }
    wr(ctx, plane, 0, len, 15, 16.2, BRASS)
    wr(ctx, plane, 0, len, 5, 6, '#1a1410')
    wr(ctx, plane, 0, len, 33, 35, '#1a1410')
    wr(ctx, plane, 0, len, 32.2, 33, BRASS)
    // Two ticker boards running along the wall under the cornice.
    tickerRow(ctx, plane, 0.2, len - 0.2, 27, plane === 'y' ? 11 : 13)
    tickerRow(ctx, plane, 0.2, len - 0.2, 22, plane === 'y' ? 12 : 14)
  }
}

function wsWindow(plane: Plane) {
  return (ctx: Ctx, a: number, b: number): void => {
    wr(ctx, plane, a, b, 16, 35, '#1a1410')
    wr(ctx, plane, a + 0.08, b - 0.08, 17.5, 33.5, '#2a3a5a')
    wr(ctx, plane, a + 0.08, b - 0.08, 17.5, 23, '#b0683a') // sunset glow behind the towers
    wr(ctx, plane, a + 0.08, b - 0.08, 23, 28, '#8a5a6a')
    const r = rng(Math.floor(a * 30) + 8)
    for (let u = a + 0.12; u < b - 0.25; ) {
      const w = 0.2 + r() * 0.3
      const h = 20 + r() * 13
      wr(ctx, plane, u, Math.min(u + w, b - 0.1), 17.5, h, '#0c1018')
      for (let z = 19; z < h - 1; z += 2.4) if (r() > 0.5) wr(ctx, plane, u + 0.05, u + 0.1, z, z + 1, '#ffd966')
      if (h > 30) wr(ctx, plane, u + w / 2 - 0.02, u + w / 2 + 0.02, h, h + 2, '#0c1018') // antenna
      u += w + 0.03
    }
    wr(ctx, plane, a - 0.02, b + 0.02, 15.5, 16.5, BRASS)
  }
}

function chart(plane: Plane, rising: boolean) {
  return (ctx: Ctx, a: number, b: number): void => {
    wr(ctx, plane, a, b, 15, 31, BRASS)
    wr(ctx, plane, a + 0.07, b - 0.07, 16, 30, '#0a0e14')
    const w = b - a - 0.3
    const r = rng(rising ? 3 : 4)
    // candlesticks climbing (or sliding) across the framed chart
    const n = Math.max(4, Math.floor(w / 0.12))
    for (let i = 0; i < n; i++) {
      const trend = rising ? i / n : 1 - i / n
      const z = 17.5 + trend * 8 + r() * 2.5
      const up = r() > (rising ? 0.3 : 0.7)
      const u = a + 0.15 + (i / n) * w
      wr(ctx, plane, u + 0.03, u + 0.05, z - 1, z + 3.2, up ? UP : DOWN)
      wr(ctx, plane, u, u + 0.08, z, z + 2, up ? UP : DOWN)
    }
    wr(ctx, plane, a + 0.1, b - 0.1, 28.6, 29.2, '#1c2a3a')
  }
}

function wsBoard(ctx: Ctx, a: number, b: number): boolean {
  wr(ctx, 'y', a, b, 13, 32, '#1a1410')
  wr(ctx, 'y', a + 0.08, b - 0.08, 14.5, 30.5, '#05070a')
  for (let row = 0; row < 5; row++) tickerRow(ctx, 'y', a + 0.1, b - 0.1, 15.5 + row * 3, 20 + row)
  pill(ctx, 'y', a + 0.15, a + 1.4, 29.2, 30.2, AMBER)
  pill(ctx, 'y', b - 1.0, b - 0.15, 29.2, 30.2, UP)
  return true
}

function wsFloor(ctx: Ctx, gx: number, gy: number, room: RoomId, base: string): boolean {
  fillFloorRect(ctx, gx, gy, 1, 1, base)
  const r = rng(gx * 29 + gy * 13 + 3)
  if (room === 'dev') {
    // The trading floor is knee-deep in order slips.
    for (let i = 0; i < 6; i++) {
      const w = 0.12 + r() * 0.14
      fillFloorRect(ctx, gx + r() * 0.85, gy + r() * 0.85, w, w * 0.7, r() > 0.15 ? '#ece8dc' : '#ffe9a0')
    }
  } else if (room === 'pantry') {
    if ((gx + gy) % 2 === 0) fillFloorRect(ctx, gx, gy, 1, 1, '#1b1d22')
  } else if (room === 'meeting') {
    fillFloorRect(ctx, gx, gy, 1, 0.04, shade(base, 0.8))
  } else {
    fillFloorRect(ctx, gx, gy, 1, 0.04, shade(base, 0.85))
    fillFloorRect(ctx, gx, gy, 0.04, 1, shade(base, 0.85))
  }
  return true
}

function wsRugs(ctx: Ctx): boolean {
  fillFloorRect(ctx, 3.85, 0.2, 0.7, 7.6, '#8a1e24')
  fillFloorRect(ctx, 3.85, 0.2, 0.06, 7.6, BRASS)
  fillFloorRect(ctx, 4.49, 0.2, 0.06, 7.6, BRASS)
  disc(ctx, 4.2, 4.0, 1.1, '#6a161c')
  disc(ctx, 4.2, 4.0, 0.95, '#a8282f', 0.08)
  disc(ctx, 4.2, 4.0, 0.5, BRASS, 0.1)
  fillFloorRect(ctx, 12.4, 1.5, 6.6, 4.8, '#3a2418')
  fillFloorRect(ctx, 12.55, 1.65, 6.3, 4.5, '#4a2e1e')
  fillFloorRect(ctx, 12.55, 1.65, 6.3, 0.05, BRASS)
  fillFloorRect(ctx, 12.55, 6.1, 6.3, 0.05, BRASS)
  fillFloorRect(ctx, 7.0, 9.9, 4.2, 2.8, '#2a1418')
  fillFloorRect(ctx, 7.2, 10.1, 3.8, 2.4, '#4a2028')
  fillFloorRect(ctx, 2.0, 8.2, 0.35, 5.8, '#1b1f2a')
  return true
}

function booth(ctx: Ctx, gx: number, gy: number): boolean {
  drawBox(ctx, gx, gy, 0, 2, 1, 7.5, palette('#5a3a28'))
  drawBox(ctx, gx - 0.03, gy - 0.03, 7.5, 2.06, 1.06, 1.2, palette('#7a5238'))
  // Order slips and a coiled-cord phone on the desktop.
  const r = rng(Math.floor(gx * 7 + gy * 3))
  for (let i = 0; i < 6; i++) fillFloorRect(ctx, gx + 0.2 + r() * 1.5, gy + 0.55 + r() * 0.3, 0.2, 0.14, '#ece8dc', 8.7)
  drawBox(ctx, gx + 1.45, gy + 0.55, 8.7, 0.35, 0.3, 1.2, palette('#1d2230'))
  drawBox(ctx, gx + 1.4, gy + 0.5, 9.9, 0.45, 0.14, 0.7, palette('#1d2230'))
  fillFloorRect(ctx, gx + 1.55, gy + 0.4, 0.04, 0.2, '#9aa0ac', 8.7)
  // A rack of three monitors with candlestick charts.
  drawBox(ctx, gx + 0.05, gy + 0.04, 8.7, 1.9, 0.3, 11, palette('#1b1f2a'))
  const sy = gy + 0.34
  for (let m = 0; m < 3; m++) {
    const x0 = gx + 0.1 + m * 0.62
    fillWallY(ctx, sy, x0, x0 + 0.56, 10, 18.5, '#04070c')
    const n = 6
    for (let i = 0; i < n; i++) {
      const z = 11.5 + r() * 4 + (m === 1 ? i * 0.5 : 0)
      const up = r() > 0.4
      fillWallY(ctx, sy, x0 + 0.05 + i * 0.08, x0 + 0.09 + i * 0.08, z, z + 2 + r() * 2, up ? UP : DOWN)
    }
    fillWallY(ctx, sy, x0 + 0.04, x0 + 0.52, 17.6, 18.1, AMBER)
  }
  return true
}

function bull(ctx: Ctx, gx: number, gy: number): boolean {
  // A small bronze bull on a plinth where the dev room's corner plant would be.
  const bronze = '#a0702a'
  drawBox(ctx, gx - 0.1, gy - 0.1, 0, 0.8, 0.8, 3, palette('#3a3a42'))
  drawBox(ctx, gx + 0.05, gy + 0.05, 3, 0.5, 0.2, 3.5, palette(bronze)) // hind quarters
  drawBox(ctx, gx + 0.05, gy + 0.05, 3, 0.5, 0.5, 4.5, palette(bronze)) // body
  drawBox(ctx, gx + 0.0, gy + 0.3, 3.8, 0.2, 0.3, 4.2, palette(shade(bronze, 1.1))) // shoulders
  drawBox(ctx, gx - 0.08, gy + 0.32, 6, 0.25, 0.28, 2.5, palette(shade(bronze, 1.15))) // head down
  drawBox(ctx, gx - 0.16, gy + 0.3, 7.6, 0.12, 0.12, 1.4, palette('#e8e0c0')) // horns
  drawBox(ctx, gx + 0.42, gy + 0.3, 7.6, 0.12, 0.12, 1.4, palette('#e8e0c0'))
  drawBox(ctx, gx + 0.1, gy + 0.55, 0, 0.1, 0.1, 3, palette(bronze))
  fillFloorRect(ctx, gx - 0.1, gy - 0.1, 0.8, 0.8, 'rgba(255,214,120,0.08)', 3)
  return true
}

function wsMeeting(ctx: Ctx, gx: number, gy: number): boolean {
  const w = 5
  const d = 2.2
  drawBox(ctx, gx + 0.3, gy + 0.4, 0, 0.6, 1.4, 6, palette('#3a2418'))
  drawBox(ctx, gx + w - 0.9, gy + 0.4, 0, 0.6, 1.4, 6, palette('#3a2418'))
  drawBox(ctx, gx, gy, 6, w, d, 2, palette('#5a3a24'))
  fillFloorRect(ctx, gx + 0.1, gy + 0.1, w - 0.2, d - 0.2, '#6a4630', 8)
  fillFloorRect(ctx, gx + 0.1, gy + 0.1, w - 0.2, 0.04, BRASS, 8)
  fillFloorRect(ctx, gx + 0.1, gy + d - 0.14, w - 0.2, 0.04, BRASS, 8)
  const r = rng(6)
  for (const x of [0.8, 2.3, 3.8]) {
    for (const y of [0.35, 1.55]) {
      fillFloorRect(ctx, gx + x, gy + y, 0.5, 0.35, '#ece8dc', 8)
      fillFloorRect(ctx, gx + x + 0.04, gy + y + 0.05, 0.3, 0.04, '#9a9a92', 8)
      fillFloorRect(ctx, gx + x + 0.04, gy + y + 0.14, 0.4, 0.04, '#9a9a92', 8)
    }
  }
  drawBox(ctx, gx + 2.35, gy + 0.95, 8, 0.25, 0.25, 3.5, palette('#9fd0e8')) // water pitcher
  for (let i = 0; i < 4; i++) fillFloorRect(ctx, gx + 1.7 + r() * 1.6, gy + 0.9 + r() * 0.5, 0.18, 0.18, i % 2 === 0 ? '#e0c8a0' : '#ffffff', 8)
  return true
}

/** Ticker tape: thin paper strips drifting down. */
function tape(ctx: Ctx, t: number, w: number, h: number): void {
  const r = rng(77)
  for (let i = 0; i < 60; i++) {
    const x0 = r() * w
    const y0 = r() * h
    const x = (x0 + Math.sin(t * 0.7 + i * 1.3) * 5) % w
    const y = (y0 + t * (9 + (i % 4) * 3)) % h
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.8)' : i % 3 === 1 ? 'rgba(255,214,120,0.7)' : 'rgba(180,230,255,0.6)'
    ctx.fillRect(Math.round(x * 2) / 2, Math.round(y * 2) / 2, 0.5, 2 + (i % 3))
  }
}

export const wallstreet: Motif = {
  floorTile: wsFloor,
  rugs: wsRugs,
  walls: wsWalls,
  windowY: wsWindow('y'),
  windowX: wsWindow('x'),
  posterY: chart('y', true),
  posterX: chart('x', false),
  whiteboard: wsBoard,
  desk: booth,
  plant: (ctx, gx, gy) => (gx > 9.9 && gx < 10.1 && gy < 1 ? bull(ctx, gx, gy) : false),
  meetingTable: wsMeeting,
  overlay: tape,
  heights: { desk: 22, plant: 22, meetingTable: 14 }
}

