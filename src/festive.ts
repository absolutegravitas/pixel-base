// Two playful reskins: "Xmas Mode" (garlands, fairy lights, trees, a fireplace, falling snow, Santa hats and
// jumpers) and "Batman Mode" (a cave with a Gotham skyline and a bat-signal, a bank of glowing computers,
// a hologram table, a model car on a turntable, rain, and cowls and capes). All procedural, no images.

import { drawBox, fillFloorRect, fillWallX, fillWallY, palette, project, rng, shade } from './gfx'
import { blinkOff, hash, px, rgba, seedAt } from './animate'
import { GRID_H, GRID_W } from './rooms'
import type { RoomId } from './rooms'
import type { Animate, Motif, PropKind } from './motifs'
import { disc, mix, pill, planet, wp, wr } from './trek'

type Ctx = CanvasRenderingContext2D
type Plane = 'y' | 'x'

const XMAS_LIGHTS = ['#ff4a4a', '#ffd35c', '#5ac8ff', '#6fe08a', '#ffffff', '#ff9ad6']

// =============================================================================================
// Xmas
// =============================================================================================

function garland(ctx: Ctx, plane: Plane, len: number): void {
  const r = rng(plane === 'y' ? 5 : 6)
  for (let a = 0; a < len - 0.5; a += 2) {
    // One swag between two pins: a green rope that sags in the middle, with lights underneath.
    for (let k = 0; k < 8; k++) {
      const u = a + k * 0.25
      const z = 33.5 - 3.2 * Math.sin((Math.PI * (k + 0.5)) / 8)
      wr(ctx, plane, u, u + 0.27, z, z + 1.6, k % 2 === 0 ? '#2f8f4a' : '#256f3a')
      wr(ctx, plane, u, u + 0.27, z + 1, z + 1.6, '#4ab868')
      if (k % 2 === 1) wr(ctx, plane, u + 0.08, u + 0.15, z - 1.2, z - 0.2, XMAS_LIGHTS[Math.floor(r() * XMAS_LIGHTS.length)])
    }
    // Bow at the pin.
    wr(ctx, plane, a - 0.12, a + 0.12, 33, 35.5, '#c0392b')
    wr(ctx, plane, a - 0.2, a + 0.2, 33.8, 34.8, '#e04a3a')
    wr(ctx, plane, a - 0.04, a + 0.04, 30.5, 33.2, '#c0392b')
  }
}

function xmasWalls(ctx: Ctx): void {
  for (const [plane, len] of [['y', GRID_W], ['x', GRID_H]] as Array<[Plane, number]>) {
    wr(ctx, plane, 0, len, 5, 14, '#8a2a2e') // red wainscot
    wr(ctx, plane, 0, len, 14, 15, '#f4efe0')
    for (let a = 0.25; a < len; a += 0.5) wr(ctx, plane, a, a + 0.05, 6, 13.5, '#722227')
    wr(ctx, plane, 0, len, 5, 6, '#4f1a1d')
    garland(ctx, plane, len)
  }
}

function xmasWindow(plane: Plane) {
  return (ctx: Ctx, a: number, b: number): void => {
    wr(ctx, plane, a, b, 16, 35, '#f4efe0')
    wr(ctx, plane, a + 0.1, b - 0.1, 17.5, 33.5, '#0e1a33')
    wr(ctx, plane, a + 0.1, b - 0.1, 17.5, 21, '#cfd8e8') // snow on the sill
    const r = rng(Math.floor(a * 40) + (plane === 'y' ? 1 : 2))
    for (let i = 0; i < 24; i++) {
      const u = a + 0.15 + r() * (b - a - 0.35)
      const z = 22 + r() * 11
      wr(ctx, plane, u, u + 0.05, z, z + 0.7, '#ffffff')
    }
    // Pines against the sky and a moon.
    for (let u = a + 0.2; u < b - 0.3; u += 0.55) {
      wp(ctx, plane, [[u + 0.18, 27 + (u * 7) % 4], [u, 21], [u + 0.36, 21]], '#10382a')
      wp(ctx, plane, [[u + 0.18, 30 + (u * 5) % 3], [u + 0.04, 25], [u + 0.32, 25]], '#175038')
    }
    planet(ctx, plane, b - 0.4, 30, 2.2, '#f6f2d0', '#e8e4b8')
    wr(ctx, plane, (a + b) / 2 - 0.04, (a + b) / 2 + 0.04, 17.5, 33.5, '#f4efe0')
    wr(ctx, plane, a + 0.1, b - 0.1, 25.2, 26, '#f4efe0')
    wr(ctx, plane, a - 0.02, b + 0.02, 15.2, 16.5, '#e8e0cc')
  }
}

function xmasWreath(plane: Plane) {
  return (ctx: Ctx, a: number, b: number): void => {
    wr(ctx, plane, a, b, 15, 31, '#f4efe0')
    const m = (a + b) / 2
    planet(ctx, plane, m, 23, 7.5, '#2f8f4a', '#256f3a')
    planet(ctx, plane, m, 23, 4, '#f4efe0', '#f4efe0')
    const r = rng(12)
    for (let i = 0; i < 9; i++) {
      const ang = (i / 9) * Math.PI * 2
      const u = m + (Math.cos(ang) * 5.8) / 18
      const z = 23 + Math.sin(ang) * 5.8
      wr(ctx, plane, u - 0.04, u + 0.04, z - 0.5, z + 0.5, r() > 0.5 ? '#e04a3a' : '#ffd35c')
    }
    wr(ctx, plane, m - 0.18, m + 0.18, 15.5, 18, '#c0392b') // bow
    wr(ctx, plane, m - 0.06, m + 0.06, 16.5, 19, '#e04a3a')
  }
}

function xmasBoard(ctx: Ctx, a: number, b: number): boolean {
  wr(ctx, 'y', a, b, 13, 32, '#7a4a2a')
  wr(ctx, 'y', a + 0.1, b - 0.1, 14.5, 30.5, '#1f5a3a') // green felt
  wr(ctx, 'y', a + 0.1, b - 0.1, 21.5, 23, '#c0392b') // ribbon across
  const m = (a + b) / 2
  wr(ctx, 'y', m - 0.1, m + 0.1, 14.5, 30.5, '#c0392b')
  const cards = ['#f4efe0', '#ffd35c', '#f4efe0', '#ff9ad6']
  for (let i = 0; i < 4; i++) {
    const u = a + 0.4 + i * ((b - a - 1) / 3.2)
    const z = i % 2 === 0 ? 24.5 : 16.5
    wr(ctx, 'y', u, u + 0.45, z, z + 4.5, cards[i])
    wr(ctx, 'y', u + 0.05, u + 0.4, z + 3, z + 3.5, '#c0392b')
    wr(ctx, 'y', u + 0.05, u + 0.3, z + 1.5, z + 2, '#9a8f78')
  }
  // A star on top and candy canes at the sides.
  planet(ctx, 'y', m, 28.5, 1.8, '#ffd35c', '#ffe48a')
  for (const u of [a + 0.2, b - 0.32]) for (let z = 15; z < 26; z += 2) wr(ctx, 'y', u, u + 0.12, z, z + 1, Math.floor(z / 2) % 2 === 0 ? '#c0392b' : '#ffffff')
  return true
}

function xmasFloor(ctx: Ctx, gx: number, gy: number, room: RoomId, base: string): boolean {
  fillFloorRect(ctx, gx, gy, 1, 1, base)
  const seam = shade(base, 0.88)
  if (room === 'dev') {
    // planks
    fillFloorRect(ctx, gx, gy, 1, 0.04, seam)
    fillFloorRect(ctx, gx + ((gy * 3) % 2 === 0 ? 0.3 : 0.7), gy, 0.03, 1, seam)
  } else if (room === 'pantry') {
    if ((gx + gy) % 2 === 0) fillFloorRect(ctx, gx + 0.1, gy + 0.1, 0.8, 0.8, '#d4cbb8')
  } else {
    fillFloorRect(ctx, gx, gy, 1, 0.04, seam)
    fillFloorRect(ctx, gx, gy, 0.04, 1, seam)
  }
  return true
}

function xmasRugs(ctx: Ctx): boolean {
  fillFloorRect(ctx, 3.85, 0.2, 0.7, 7.6, '#2f7d4f')
  fillFloorRect(ctx, 3.85, 0.2, 0.06, 7.6, '#f4efe0')
  fillFloorRect(ctx, 4.49, 0.2, 0.06, 7.6, '#f4efe0')
  // Grand hall: a plaid rug.
  fillFloorRect(ctx, 12.4, 1.5, 6.6, 4.8, '#1f5a3a')
  for (let i = 0; i < 7; i++) fillFloorRect(ctx, 12.4 + i * 1.0, 1.5, 0.3, 4.8, '#17452d')
  for (let i = 0; i < 5; i++) fillFloorRect(ctx, 12.4, 1.5 + i * 1.0, 6.6, 0.25, '#e8e0cc')
  // Fireside: sheepskin-white rug.
  fillFloorRect(ctx, 7.0, 9.9, 4.2, 2.8, '#d9d2c0')
  fillFloorRect(ctx, 7.2, 10.1, 3.8, 2.4, '#efe9d8')
  fillFloorRect(ctx, 2.0, 8.2, 0.35, 5.8, '#2a3a30')
  return true
}

function xmasTree(ctx: Ctx, gx: number, gy: number): boolean {
  // Pot, trunk, four tiers of branches with lights and baubles, a star, presents.
  drawBox(ctx, gx + 0.1, gy + 0.1, 0, 0.4, 0.4, 3, palette('#8a2a2e'))
  drawBox(ctx, gx + 0.24, gy + 0.24, 3, 0.12, 0.12, 4, palette('#5a3a22'))
  const tiers: Array<[number, number, number]> = [[6, 0.86, 7], [12, 0.7, 7], [18, 0.54, 7], [24, 0.38, 6]]
  const r = rng(Math.floor(gx * 13 + gy * 7))
  tiers.forEach(([z, w, h], i) => {
    const off = (0.6 - w) / 2
    drawBox(ctx, gx + off, gy + off, z, w, w, h, palette(i % 2 === 0 ? '#1f7a3c' : '#2a9a4a'))
    for (let k = 0; k < 4; k++) {
      const px = gx + off + r() * w
      const py = gy + off + w
      const p = project(px, py, z + 1 + r() * (h - 2))
      ctx.fillStyle = XMAS_LIGHTS[Math.floor(r() * XMAS_LIGHTS.length)]
      ctx.fillRect(Math.round(p.x * 2) / 2, Math.round(p.y * 2) / 2, 1, 1)
    }
  })
  drawBox(ctx, gx + 0.2, gy + 0.2, 30, 0.2, 0.2, 3, palette('#ffd35c')) // star
  drawBox(ctx, gx + 0.26, gy + 0.26, 33, 0.08, 0.08, 1.5, palette('#fff2a8'))
  // Presents by the pot.
  drawBox(ctx, gx + 0.62, gy + 0.42, 0, 0.3, 0.3, 3, palette('#c0392b'))
  drawBox(ctx, gx + 0.74, gy + 0.42, 0, 0.04, 0.3, 3.2, palette('#ffd35c'))
  drawBox(ctx, gx - 0.1, gy + 0.5, 0, 0.3, 0.26, 2.2, palette('#4a86d6'))
  drawBox(ctx, gx + 0.0, gy + 0.5, 0, 0.04, 0.26, 2.4, palette('#f4efe0'))
  return true
}

function fireplace(ctx: Ctx, gx: number, gy: number, d: number): boolean {
  drawBox(ctx, gx, gy, 0, 0.8, d, 34, palette('#8a5a42'))
  const X = gx + 0.8
  // Brick pattern.
  for (let row = 0; row < 8; row++) {
    const z = 2 + row * 4
    const off = row % 2 === 0 ? 0 : 0.2
    for (let u = gy + 0.05 + off; u < gy + d - 0.1; u += 0.4) fillWallX(ctx, X, u, Math.min(u + 0.36, gy + d - 0.05), z, z + 3.4, row % 3 === 0 ? '#a0654a' : '#935b43')
  }
  // The opening and the fire.
  fillWallX(ctx, X, gy + 0.55, gy + d - 0.55, 2, 16, '#1a0f0c')
  fillWallX(ctx, X, gy + 0.55, gy + d - 0.55, 2, 4, '#3a2a22')
  const r = rng(31)
  for (let u = gy + 0.65; u < gy + d - 0.7; u += 0.12) {
    const h = 3 + r() * 7
    fillWallX(ctx, X, u, u + 0.12, 4, 4 + h, '#e8541a')
    fillWallX(ctx, X, u + 0.02, u + 0.1, 4, 4 + h * 0.6, '#ffb030')
    fillWallX(ctx, X, u + 0.04, u + 0.08, 4, 4 + h * 0.3, '#fff2a8')
  }
  fillFloorRect(ctx, X, gy + 0.3, 0.5, d - 0.6, 'rgba(255,150,60,0.18)', 0)
  // Mantel and stockings.
  drawBox(ctx, gx - 0.05, gy - 0.05, 22, 0.95, d + 0.1, 2, palette('#f4efe0'))
  const cols = ['#c0392b', '#2f7d4f', '#c0392b']
  cols.forEach((c, i) => {
    const u = gy + 0.35 + i * ((d - 0.9) / 2)
    fillWallX(ctx, X + 0.12, u, u + 0.22, 14, 22, c)
    fillWallX(ctx, X + 0.12, u, u + 0.3, 12, 14.5, c)
    fillWallX(ctx, X + 0.12, u - 0.02, u + 0.24, 20, 22, '#f4efe0')
  })
  return true
}

/** The tree's fairy lights, in the same seeded order xmasTree draws them: where (office pixels) and what colour. */
function treeLights(gx: number, gy: number): Array<{ x: number; y: number; color: string }> {
  const tiers: Array<[number, number, number]> = [[6, 0.86, 7], [12, 0.7, 7], [18, 0.54, 7], [24, 0.38, 6]]
  const r = rng(Math.floor(gx * 13 + gy * 7))
  const out: Array<{ x: number; y: number; color: string }> = []
  for (const [z, w, h] of tiers) {
    const off = (0.6 - w) / 2
    for (let k = 0; k < 4; k++) {
      const px = gx + off + r() * w
      const py = gy + off + w
      const p = project(px, py, z + 1 + r() * (h - 2))
      out.push({ x: Math.round(p.x * 2) / 2, y: Math.round(p.y * 2) / 2, color: XMAS_LIGHTS[Math.floor(r() * XMAS_LIGHTS.length)] })
    }
  }
  return out
}

/** Fairy lights twinkle (some dim, some flare with a halo) and the star sparkles. */
function treeAnim(gx: number, gy: number): Animate {
  const lights = treeLights(gx, gy)
  const seed = seedAt(gx, gy)
  const star = project(gx + 0.3, gy + 0.3, 35)
  return (ctx, t) => {
    lights.forEach((l, i) => {
      const h = hash(i, seed)
      const b = 0.5 + 0.5 * Math.sin(t * (1.6 + h * 3.2) + h * 40)
      if (b < 0.3) {
        px(ctx, l.x, l.y, 1, 1, mix(l.color, '#1c6e36', 0.78))
      } else if (b > 0.86) {
        px(ctx, l.x - 0.5, l.y - 0.5, 2, 2, rgba(l.color, 0.3))
        px(ctx, l.x, l.y, 1, 1, '#ffffff')
      } else {
        px(ctx, l.x, l.y, 1, 1, l.color)
      }
    })
    const s = 0.5 + 0.5 * Math.sin(t * 2.4 + hash(seed) * 6)
    px(ctx, star.x - 0.5, star.y - 0.5, 1.5, 1, rgba('#fff2a8', 0.5 + s * 0.5))
    if (s > 0.8) {
      px(ctx, star.x - 2, star.y - 0.25, 4.5, 0.5, rgba('#ffffff', (s - 0.8) * 4))
      px(ctx, star.x + 0.25, star.y - 2.5, 0.5, 4.5, rgba('#ffffff', (s - 0.8) * 4))
    }
  }
}

/** Flames lick up and down, sparks rise, and the hearth throws a flickering warm glow over the floor. */
function fireAnim(gx: number, gy: number, d: number): Animate {
  const X = gx + 0.8
  const r = rng(31)
  const cols: Array<{ u: number; h: number }> = []
  for (let u = gy + 0.65; u < gy + d - 0.7; u += 0.12) cols.push({ u, h: 3 + r() * 7 })
  return (ctx, t) => {
    fillWallX(ctx, X, gy + 0.55, gy + d - 0.55, 4, 16, '#1a0f0c')
    const tick = Math.floor(t * 14)
    cols.forEach((c, i) => {
      const wob = 0.72 + 0.28 * Math.sin(t * (6 + hash(i, 2) * 6) + i * 1.9)
      const h = Math.min(11, Math.max(2, c.h * wob + hash(tick, i) * 2.2))
      fillWallX(ctx, X, c.u, c.u + 0.12, 4, 4 + h, '#e8541a')
      fillWallX(ctx, X, c.u + 0.02, c.u + 0.1, 4, 4 + h * 0.62, '#ffb030')
      fillWallX(ctx, X, c.u + 0.04, c.u + 0.08, 4, 4 + h * 0.3, '#fff2a8')
    })
    // Sparks.
    for (let k = 0; k < 4; k++) {
      const ph = (t * (0.7 + hash(k, 5) * 0.5) + hash(k, 6)) % 1
      const u = gy + 0.7 + hash(k, 7) * (d - 1.4) + Math.sin(t * 3 + k) * 0.05
      const p = project(X + 0.02, u, 8 + ph * 13)
      px(ctx, p.x, p.y, 0.5, 0.5, rgba('#ffd070', 1 - ph))
    }
    // Warm glow on the hearth rug and floor.
    const fl = 0.5 + 0.5 * Math.sin(t * 5.1) * Math.sin(t * 3.3 + 1) + hash(tick, 99) * 0.4
    fillFloorRect(ctx, X, gy + 0.3, 0.55, d - 0.6, rgba('#ff9640', 0.05 + fl * 0.09), 0)
    fillFloorRect(ctx, X, gy, 1.4, d, rgba('#ff8a30', 0.03 + fl * 0.04), 0)
  }
}

/** The string lights along a desk's front edge chase and twinkle; the mini tree's tip glints. */
function deskLightsAnim(gx: number, gy: number): Animate {
  const r = rng(Math.floor(gx * 5 + gy * 3))
  const cols: string[] = []
  for (let i = 0; i < 12; i++) cols.push(XMAS_LIGHTS[Math.floor(r() * XMAS_LIGHTS.length)])
  const seed = seedAt(gx, gy)
  return (ctx, t) => {
    for (let i = 0; i < 12; i++) {
      const dim = (Math.floor(t * 2.5) + i) % 3 === 0 || blinkOff(i, seed, t, 1.2, 0.2)
      fillWallY(ctx, gy + 1, gx + 0.08 + i * 0.16, gx + 0.16 + i * 0.16, 7.2, 8, dim ? mix(cols[i], '#3a2a20', 0.7) : cols[i])
    }
    if (Math.sin(t * 2.2 + seed) > 0.5) {
      const p = project(gx + 1.65, gy + 0.35, 14.5)
      px(ctx, p.x - 0.5, p.y, 1.5, 0.5, '#ffffff')
    }
  }
}

/** Candle flames on the meeting table. */
function candleAnim(gx: number, gy: number): Animate {
  return (ctx, t) => {
    for (const x of [1.4, 3.3]) {
      const p = project(gx + x + 0.06, gy + 1.06, 12.4)
      const f = hash(Math.floor(t * 11), Math.floor(x * 10))
      px(ctx, p.x - 0.5, p.y - 1 - f * 0.5, 1, 1 + f * 0.5, '#ffd35c')
      px(ctx, p.x - 0.25, p.y - 0.5 - f * 0.5, 0.5, 1, '#fff2a8')
    }
  }
}

function xmasMeetingTable(ctx: Ctx, gx: number, gy: number): boolean {
  const w = 5
  const d = 2.2
  drawBox(ctx, gx + 0.1, gy + 0.1, 0, w - 0.2, d - 0.2, 7, palette('#b8302f')) // cloth to the floor
  drawBox(ctx, gx, gy, 6, w, d, 2, palette('#c0392b'))
  fillFloorRect(ctx, gx + 0.3, gy + d / 2 - 0.25, w - 0.6, 0.5, '#f4efe0', 8) // runner
  for (let i = 0; i < 6; i++) fillFloorRect(ctx, gx + 0.3 + i * 0.84, gy + d - 0.06, 0.4, 0.06, '#f4efe0', 6.5)
  // Centrepiece: a small tree and two candles.
  for (const [x, z, w2] of [[0, 8, 0.5], [0.08, 11, 0.34], [0.16, 14, 0.2]] as Array<[number, number, number]>) drawBox(ctx, gx + 2.2 + x, gy + 0.9 + x, z, w2, w2, 3.5, palette('#2a9a4a'))
  for (const x of [1.4, 3.3]) {
    drawBox(ctx, gx + x, gy + 1.0, 8, 0.12, 0.12, 3, palette('#f4efe0'))
    drawBox(ctx, gx + x + 0.02, gy + 1.02, 11, 0.08, 0.08, 1.2, palette('#ffb030'))
  }
  for (const x of [0.8, 2.3, 3.8]) {
    fillFloorRect(ctx, gx + x, gy + 0.3, 0.5, 0.4, '#f4efe0', 8)
    fillFloorRect(ctx, gx + x, gy + d - 0.7, 0.5, 0.4, '#f4efe0', 8)
  }
  return true
}

function xmasDeskAfter(ctx: Ctx, gx: number, gy: number): void {
  // String lights along the front edge, a mini tree and a red mug.
  const r = rng(Math.floor(gx * 5 + gy * 3))
  for (let i = 0; i < 12; i++) fillWallY(ctx, gy + 1, gx + 0.08 + i * 0.16, gx + 0.16 + i * 0.16, 7.2, 8, XMAS_LIGHTS[Math.floor(r() * XMAS_LIGHTS.length)])
  drawBox(ctx, gx + 1.5, gy + 0.2, 9, 0.3, 0.3, 2, palette('#2a9a4a'))
  drawBox(ctx, gx + 1.55, gy + 0.25, 11, 0.2, 0.2, 2, palette('#2a9a4a'))
  drawBox(ctx, gx + 1.6, gy + 0.3, 13, 0.1, 0.1, 1, palette('#ffd35c'))
}

/** Snow: two layers of flakes drifting down at different speeds. */
function snow(ctx: Ctx, t: number, w: number, h: number): void {
  const r = rng(99)
  for (let i = 0; i < 90; i++) {
    const near = i % 3 === 0
    const speed = near ? 22 : 11
    const x0 = r() * w
    const y0 = r() * h
    const x = (x0 + Math.sin(t * 0.8 + i) * 4 + t * 2) % w
    const y = (y0 + t * speed) % h
    ctx.fillStyle = near ? 'rgba(255,255,255,0.9)' : 'rgba(235,243,255,0.6)'
    const s = near ? 1 : 0.5
    ctx.fillRect(Math.round(x * 2) / 2, Math.round(y * 2) / 2, s, s)
  }
}

export const xmas: Motif = {
  floorTile: xmasFloor,
  rugs: xmasRugs,
  walls: xmasWalls,
  windowY: xmasWindow('y'),
  windowX: xmasWindow('x'),
  posterY: xmasWreath('y'),
  posterX: xmasWreath('x'),
  whiteboard: xmasBoard,
  plant: xmasTree,
  bookshelf: fireplace,
  meetingTable: xmasMeetingTable,
  deskAfter: xmasDeskAfter,
  animated: (kind: PropKind, gx: number, gy: number, _w: number, d: number) =>
    kind === 'plant' ? treeAnim(gx, gy) : kind === 'bookshelf' ? fireAnim(gx, gy, d) : kind === 'desk' ? deskLightsAnim(gx, gy) : kind === 'meetingTable' ? candleAnim(gx, gy) : null,
  overlay: snow,
  heights: { plant: 40, bookshelf: 36, desk: 22, meetingTable: 16 }
}

// =============================================================================================
// Batman
// =============================================================================================

const BAT = { yellow: '#f2c230', cyan: '#4ad0ff', green: '#7dffb0', dark: '#14161d' }

function batWalls(ctx: Ctx): void {
  for (const [plane, len] of [['y', GRID_W], ['x', GRID_H]] as Array<[Plane, number]>) {
    const r = rng(plane === 'y' ? 17 : 19)
    // Rough rock: random lighter and darker blocks.
    for (let a = 0; a < len; a += 0.5) {
      for (let z = 6; z < 33; z += 5) {
        const f = 0.78 + r() * 0.5
        wr(ctx, plane, a, a + 0.5, z, z + 5, shade('#2c313d', f))
      }
    }
    // Stalactites.
    for (let a = 0.2; a < len - 0.3; a += 0.4 + r() * 0.6) {
      const hh = 3 + r() * 6
      wp(ctx, plane, [[a, 35], [a + 0.35, 35], [a + 0.17, 35 - hh]], '#1c2029')
    }
    // Hazard strip and a rail of lamps.
    wr(ctx, plane, 0, len, 5, 7, BAT.yellow)
    for (let a = 0; a < len; a += 0.5) wr(ctx, plane, a + 0.25, a + 0.5, 5, 7, BAT.dark)
    for (let a = 1; a < len; a += 3) {
      wr(ctx, plane, a, a + 0.3, 29, 31, '#0c0e13')
      wr(ctx, plane, a + 0.05, a + 0.25, 29.5, 30.5, '#cfe8ff')
    }
  }
}

function batWindow(plane: Plane) {
  return (ctx: Ctx, a: number, b: number): void => {
    const big = plane === 'y' && a > 6.5 && a < 8
    const x0 = big ? 6.6 : a
    const x1 = big ? 10.9 : b
    wr(ctx, plane, x0, x1, big ? 12 : 16, big ? 37 : 35, '#0c0e13')
    const zb = big ? 13.5 : 17.5
    const zt = big ? 35.5 : 33.5
    wr(ctx, plane, x0 + 0.1, x1 - 0.1, zb, zt, '#0b1022')
    wr(ctx, plane, x0 + 0.1, x1 - 0.1, zt - 4, zt, '#18203a') // low cloud glow
    const r = rng(Math.floor(a * 30) + 4)
    for (let i = 0; i < 8; i++) {
      const u = x0 + 0.15 + r() * (x1 - x0 - 0.4)
      wr(ctx, plane, u, u + 0.4 + r() * 0.5, zt - 3 - r() * 6, zt - 2 - r() * 6, '#232c4a')
    }
    // Skyline with lit windows.
    for (let u = x0 + 0.12; u < x1 - 0.3; ) {
      const w = 0.25 + r() * 0.3
      const h = zb + 4 + r() * (big ? 14 : 8)
      wr(ctx, plane, u, Math.min(u + w, x1 - 0.1), zb, h, '#0a0d18')
      for (let z = zb + 2; z < h - 1; z += 2.5) if (r() > 0.55) wr(ctx, plane, u + 0.06, u + 0.12, z, z + 1, r() > 0.5 ? '#ffd966' : '#9fd8ff')
      u += w + 0.04
    }
    if (big) {
      // The signal: a lit oval with a bat shape in it, and a beam from below.
      const m = (x0 + x1) / 2 + 0.3
      wp(ctx, plane, [[m - 1.3, zb], [m - 0.5, zb], [m - 0.2, 27], [m - 0.9, 27]], 'rgba(242,226,122,0.12)')
      planet(ctx, plane, m, 27.5, 6, '#f2e27a', '#ffe98a')
      const bat = BAT.dark
      wr(ctx, plane, m - 0.12, m + 0.12, 25.5, 29.5, bat)
      wp(ctx, plane, [[m - 0.12, 29], [m - 0.55, 28.5], [m - 0.4, 27], [m - 0.12, 26]], bat)
      wp(ctx, plane, [[m + 0.12, 29], [m + 0.55, 28.5], [m + 0.4, 27], [m + 0.12, 26]], bat)
      wr(ctx, plane, m - 0.2, m - 0.08, 29.5, 31, bat)
      wr(ctx, plane, m + 0.08, m + 0.2, 29.5, 31, bat)
    } else if (r() > 0.5) {
      planet(ctx, plane, x1 - 0.5, 29, 2.2, '#cfd8e8', '#aab4c8')
    }
    wr(ctx, plane, x0, x1, big ? 12 : 16, big ? 13.5 : 17.5, BAT.yellow)
  }
}

function batPoster(plane: Plane) {
  return (ctx: Ctx, a: number, b: number): void => {
    wr(ctx, plane, a, b, 15, 31, '#0c0e13')
    wr(ctx, plane, a + 0.08, b - 0.08, 16, 30, '#1b1f2a')
    const m = (a + b) / 2
    // Wanted-poster style bat emblem.
    planet(ctx, plane, m, 23, 6, BAT.yellow, '#ffd75a')
    wr(ctx, plane, m - 0.08, m + 0.08, 21, 25, BAT.dark)
    wp(ctx, plane, [[m - 0.08, 24.5], [m - 0.42, 24], [m - 0.32, 22.5], [m - 0.08, 21.5]], BAT.dark)
    wp(ctx, plane, [[m + 0.08, 24.5], [m + 0.42, 24], [m + 0.32, 22.5], [m + 0.08, 21.5]], BAT.dark)
  }
}

function batScreenWall(ctx: Ctx, a: number, b: number): boolean {
  wr(ctx, 'y', a, b, 13, 32, '#0c0e13')
  wr(ctx, 'y', a + 0.1, b - 0.1, 14.5, 30.5, '#06101a')
  // A map with blips, a graph and lines of data.
  const r = rng(51)
  for (let u = a + 0.3; u < b - 0.2; u += 0.35) wr(ctx, 'y', u, u + 0.02, 14.5, 30.5, '#0f2e44')
  for (let z = 17; z < 30; z += 2.5) wr(ctx, 'y', a + 0.1, b - 0.1, z, z + 0.25, '#0f2e44')
  for (let i = 0; i < 26; i++) wr(ctx, 'y', a + 0.5 + r() * (b - a - 1.1), a + 0.5 + r() * (b - a - 1.1) + 0.08, 16 + r() * 13, 16.6 + r() * 13, r() > 0.7 ? '#ff5a4a' : BAT.cyan)
  pill(ctx, 'y', a + 0.2, a + 1.2, 28.5, 30, BAT.yellow)
  for (let i = 0; i < 6; i++) wr(ctx, 'y', b - 1.25, b - 0.3 - r() * 0.4, 15.5 + i * 1.2, 16.2 + i * 1.2, BAT.green)
  return true
}

function batFloor(ctx: Ctx, gx: number, gy: number, room: RoomId, base: string): boolean {
  fillFloorRect(ctx, gx, gy, 1, 1, base)
  const seam = shade(base, 0.8)
  fillFloorRect(ctx, gx, gy, 1, 0.04, seam)
  fillFloorRect(ctx, gx, gy, 0.04, 1, seam)
  if (room === 'dev' || room === 'meeting') {
    if ((gx * 5 + gy * 3) % 7 === 0) fillFloorRect(ctx, gx + 0.2, gy + 0.2, 0.6, 0.06, mix(base, BAT.cyan, 0.5))
  }
  if (room === 'pantry' && gy === 13) fillFloorRect(ctx, gx, gy + 0.9, 1, 0.1, BAT.yellow)
  return true
}

function batRugs(ctx: Ctx): boolean {
  // Cave: a glowing circle for the bat emblem in the aisle.
  fillFloorRect(ctx, 3.85, 0.2, 0.7, 7.6, '#14161d')
  fillFloorRect(ctx, 3.85, 0.2, 0.05, 7.6, BAT.yellow)
  fillFloorRect(ctx, 4.5, 0.2, 0.05, 7.6, BAT.yellow)
  disc(ctx, 4.2, 4.0, 1.2, '#0e1016')
  disc(ctx, 4.2, 4.0, 1.05, BAT.yellow, 0.08)
  disc(ctx, 4.2, 4.0, 0.95, '#14161d', 0.1)
  fillFloorRect(ctx, 4.0, 3.7, 0.4, 0.7, BAT.yellow, 0.12)
  // War room: dark carpet with a cyan border.
  fillFloorRect(ctx, 12.4, 1.5, 6.6, 4.8, '#10151f')
  fillFloorRect(ctx, 12.5, 1.6, 6.4, 4.6, '#1a2230')
  fillFloorRect(ctx, 12.5, 1.6, 6.4, 0.05, BAT.cyan)
  fillFloorRect(ctx, 12.5, 6.15, 6.4, 0.05, BAT.cyan)
  // Manor: deep red rug.
  fillFloorRect(ctx, 7.0, 9.9, 4.2, 2.8, '#4a1a1e')
  fillFloorRect(ctx, 7.2, 10.1, 3.8, 2.4, '#6a2328')
  fillFloorRect(ctx, 7.2, 10.1, 3.8, 0.06, '#d4a84a')
  fillFloorRect(ctx, 7.2, 12.44, 3.8, 0.06, '#d4a84a')
  fillFloorRect(ctx, 2.0, 8.2, 0.35, 5.8, '#0f1117')
  return true
}

function batDesk(ctx: Ctx, gx: number, gy: number): boolean {
  drawBox(ctx, gx, gy, 0, 2, 1, 7.5, palette('#2a2f3c'))
  drawBox(ctx, gx - 0.03, gy - 0.03, 7.5, 2.06, 1.06, 1, palette('#12141a'))
  fillFloorRect(ctx, gx + 0.12, gy + 0.12, 1.76, 0.76, '#06080c', 8.5)
  const r = rng(Math.floor(gx * 9 + gy * 4))
  for (let j = 0; j < 3; j++) for (let i = 0; i < 9; i++) if (r() > 0.2) fillFloorRect(ctx, gx + 0.18 + i * 0.19, gy + 0.18 + j * 0.22, 0.12, 0.13, [BAT.cyan, BAT.green, BAT.yellow, '#ff5a4a'][Math.floor(r() * 4)], 8.5)
  fillWallY(ctx, gy + 1, gx + 0.1, gx + 1.9, 1.5, 6, '#1b1f2a')
  fillWallY(ctx, gy + 1, gx + 0.1, gx + 1.9, 5, 5.6, BAT.yellow)
  drawBox(ctx, gx + 0.04, gy + 0.04, 8.5, 1.92, 0.3, 8.5, palette('#171a22'))
  const sy = gy + 0.34
  // Three screens: a map, a graph and text.
  fillWallY(ctx, sy, gx + 0.1, gx + 0.7, 9.5, 16.5, '#04141c')
  for (let i = 0; i < 12; i++) fillWallY(ctx, sy, gx + 0.14 + r() * 0.48, gx + 0.2 + r() * 0.48, 10 + r() * 6, 10.6 + r() * 6, i % 4 === 0 ? '#ff5a4a' : BAT.cyan)
  fillWallY(ctx, sy, gx + 0.76, gx + 1.3, 9.5, 16.5, '#04141c')
  ;[3, 5, 2, 6, 4, 6.5, 3].forEach((h, i) => fillWallY(ctx, sy, gx + 0.82 + i * 0.07, gx + 0.87 + i * 0.07, 10, 10 + h, BAT.green))
  fillWallY(ctx, sy, gx + 1.36, gx + 1.9, 9.5, 16.5, '#04141c')
  for (let k = 0; k < 5; k++) fillWallY(ctx, sy, gx + 1.42, gx + 1.42 + 0.15 + r() * 0.3, 10.5 + k * 1.2, 11.2 + k * 1.2, BAT.yellow)
  return true
}

function batChair(ctx: Ctx, gx: number, gy: number, color: string, face: 'down' | 'up'): boolean {
  const col = palette(color)
  drawBox(ctx, gx + 0.14, gy + 0.14, 0, 0.52, 0.52, 1, palette('#0c0e13'))
  drawBox(ctx, gx + 0.35, gy + 0.35, 1, 0.1, 0.1, 4, palette('#6a707c'))
  drawBox(ctx, gx + 0.02, gy + 0.02, 5, 0.76, 0.76, 1.8, col)
  if (face === 'down') {
    drawBox(ctx, gx + 0.05, gy - 0.02, 6.5, 0.7, 0.14, 8.5, col)
    drawBox(ctx, gx + 0.3, gy - 0.02, 12, 0.2, 0.14, 1.6, palette(BAT.yellow))
  } else {
    drawBox(ctx, gx + 0.05, gy + 0.68, 6.5, 0.7, 0.14, 8.5, col)
  }
  return true
}

function batPlant(ctx: Ctx, gx: number, gy: number): boolean {
  // A gargoyle-topped pedestal with a glowing lamp where the office has a plant.
  drawBox(ctx, gx, gy, 0, 0.6, 0.6, 3, palette('#2a2f3c'))
  drawBox(ctx, gx + 0.1, gy + 0.1, 3, 0.4, 0.4, 7, palette('#3a3f4d'))
  drawBox(ctx, gx + 0.04, gy + 0.04, 10, 0.52, 0.52, 1.5, palette('#2a2f3c'))
  drawBox(ctx, gx + 0.2, gy + 0.2, 11.5, 0.2, 0.2, 3, palette('#14161d'))
  drawBox(ctx, gx + 0.1, gy + 0.2, 13.5, 0.4, 0.2, 1, palette('#14161d'))
  drawBox(ctx, gx + 0.17, gy + 0.17, 14.5, 0.26, 0.26, 2, palette(BAT.yellow))
  fillFloorRect(ctx, gx - 0.15, gy - 0.15, 0.9, 0.9, 'rgba(242,194,48,0.12)', 0)
  return true
}

function batRack(ctx: Ctx, gx: number, gy: number): boolean {
  drawBox(ctx, gx, gy, 0, 0.9, 1.1, 36, palette('#1d212b'))
  const X = gx + 0.9
  const r = rng(Math.floor(gy * 17) + 7)
  fillWallX(ctx, X, gy + 0.04, gy + 1.06, 1, 35, '#0c0e13')
  for (let i = 0; i < 6; i++) {
    const z0 = 3 + i * 5.3
    fillWallX(ctx, X, gy + 0.1, gy + 1.0, z0, z0 + 4.2, '#10131a')
    fillWallX(ctx, X, gy + 0.1, gy + 1.0, z0, z0 + 0.4, BAT.yellow)
    for (let k = 0; k < 5; k++) fillWallX(ctx, X, gy + 0.16 + k * 0.16, gy + 0.26 + k * 0.16, z0 + 2.4, z0 + 3.4, [BAT.cyan, BAT.green, '#ff5a4a', BAT.cyan][Math.floor(r() * 4)])
    fillWallX(ctx, X, gy + 0.2, gy + 0.9, z0 + 1, z0 + 1.6, '#2a3040')
  }
  return true
}

function suitCase(ctx: Ctx, gx: number, gy: number, d: number): boolean {
  drawBox(ctx, gx, gy, 0, 0.8, d, 34, palette('#1d212b'))
  const X = gx + 0.8
  fillWallX(ctx, X, gy + 0.08, gy + d - 0.08, 3, 33, '#0c1822')
  fillWallX(ctx, X, gy + 0.08, gy + d - 0.08, 3, 33, 'rgba(120,200,255,0.12)')
  const m = gy + d / 2
  const suit = '#222733'
  // A display of the suit: cowl with ears, torso with a chest emblem, belt, cape.
  fillWallX(ctx, X, m - 0.2, m + 0.2, 24, 29, suit)
  fillWallX(ctx, X, m - 0.2, m - 0.12, 29, 32, suit)
  fillWallX(ctx, X, m + 0.12, m + 0.2, 29, 32, suit)
  fillWallX(ctx, X, m - 0.12, m + 0.12, 25.5, 26.3, '#ddc9a8') // chin
  fillWallX(ctx, X, m - 0.4, m + 0.4, 12, 24, suit)
  fillWallX(ctx, X, m - 0.12, m + 0.12, 18, 20, BAT.yellow)
  fillWallX(ctx, X, m - 0.4, m + 0.4, 13, 14, BAT.yellow)
  fillWallX(ctx, X, m - 0.55, m - 0.4, 10, 22, '#14161d')
  fillWallX(ctx, X, m + 0.4, m + 0.55, 10, 22, '#14161d')
  fillWallX(ctx, X, gy + 0.08, gy + d - 0.08, 3, 4, BAT.yellow)
  return true
}

function batMeetingTable(ctx: Ctx, gx: number, gy: number): boolean {
  const w = 5
  const d = 2.2
  drawBox(ctx, gx + 0.4, gy + 0.5, 0, 0.4, 1.2, 6, palette('#1b1f2a'))
  drawBox(ctx, gx + w - 0.8, gy + 0.5, 0, 0.4, 1.2, 6, palette('#1b1f2a'))
  drawBox(ctx, gx, gy, 6, w, d, 2, palette('#14171f'))
  fillFloorRect(ctx, gx, gy, w, 0.06, BAT.cyan, 8)
  fillFloorRect(ctx, gx, gy + d - 0.06, w, 0.06, BAT.cyan, 8)
  fillFloorRect(ctx, gx + 1.1, gy + 0.4, 2.8, 1.4, '#06141c', 8)
  for (let i = 0; i < 6; i++) fillFloorRect(ctx, gx + 1.1 + i * 0.5, gy + 0.4, 0.02, 1.4, '#0f3a52', 8)
  // (The hologram of the city above the table is drawn live: see holoAnim.)
  drawBox(ctx, gx + 2.35, gy + 0.95, 8, 0.3, 0.3, 3, palette(BAT.cyan))
  for (const x of [0.8, 2.3, 3.8]) {
    fillFloorRect(ctx, gx + x, gy + 0.25, 0.5, 0.3, BAT.green, 8)
    fillFloorRect(ctx, gx + x, gy + d - 0.55, 0.5, 0.3, BAT.green, 8)
  }
  return true
}

/** The war room hologram: a ring of towers slowly turning over the table, a scan ring sliding up and down. */
function holoAnim(gx: number, gy: number): Animate {
  const cx = gx + 2.5
  const cy = gy + 1.1
  const z0 = 8.5
  const towers = Array.from({ length: 9 }, (_, i) => ({ a: (i / 9) * Math.PI * 2, r: 0.35 + hash(i, 3) * 0.5, h: 3 + hash(i, 4) * 8 }))
  const seed = seedAt(gx, gy)
  return (ctx, t) => {
    const flicker = 0.85 + 0.15 * hash(Math.floor(t * 18), seed)
    const pulse = 0.5 + 0.5 * Math.sin(t * 1.6)
    disc(ctx, cx, cy, 0.95, rgba(BAT.cyan, (0.1 + 0.07 * pulse) * flicker), z0 - 0.1)
    disc(ctx, cx, cy, 0.7, rgba(BAT.cyan, 0.08 * flicker), z0 - 0.05)
    const spin = t * 0.45
    const list = towers
      .map((tw) => ({ tw, x: cx + Math.cos(tw.a + spin) * tw.r, y: cy + Math.sin(tw.a + spin) * tw.r * 0.8 }))
      .sort((p, q) => p.y - q.y) // far towers first
    for (const { tw, x, y } of list) {
      const near = (y - (cy - 0.8)) / 1.6 // 0 far .. 1 near
      const h = tw.h * (0.85 + 0.15 * Math.sin(t * 2 + tw.a * 3))
      const base = project(x, y, z0)
      const a = (0.28 + near * 0.4) * flicker
      px(ctx, base.x - 1, base.y - h, 2, h, rgba(BAT.cyan, a))
      px(ctx, base.x - 1, base.y - h, 2, 0.5, rgba('#d8f8ff', Math.min(1, a + 0.3)))
      if (hash(tw.a * 100, Math.floor(t * 3)) > 0.6) px(ctx, base.x - 0.5, base.y - h * 0.5, 1, 0.5, rgba('#ffffff', 0.7))
    }
    // The scan ring.
    const sz = z0 + 1 + (0.5 + 0.5 * Math.sin(t * 0.8)) * 11
    for (let k = 0; k < 20; k++) {
      const ang = (k / 20) * Math.PI * 2 + spin * 2
      const p = project(cx + Math.cos(ang) * 0.95, cy + Math.sin(ang) * 0.95 * 0.8, sz)
      px(ctx, p.x, p.y, 1, 0.5, rgba('#d8f8ff', 0.55 * flicker))
    }
    // The spire at the centre.
    const sp = project(cx, cy, z0)
    px(ctx, sp.x - 0.25, sp.y - 15, 0.5, 15, rgba('#d8f8ff', 0.45 * flicker))
  }
}

/** Batcomputer desk: keys blink, the map shows pinging blips under a sweep, the graph and text scroll. */
function batDeskAnim(gx: number, gy: number): Animate {
  const seed = seedAt(gx, gy)
  const sy = gy + 0.34
  const keyCols = [BAT.cyan, BAT.green, BAT.yellow, '#ff5a4a']
  const r = rng(Math.floor(gx * 9 + gy * 4))
  const keys: Array<string | null> = []
  for (let j = 0; j < 3; j++) for (let i = 0; i < 9; i++) keys.push(r() > 0.2 ? keyCols[Math.floor(r() * 4)] : null)
  const blips = Array.from({ length: 10 }, (_, i) => ({ u: 0.06 + hash(i, seed) * 0.46, z: 10 + hash(i, seed + 1) * 5.5 }))
  return (ctx, t) => {
    // Keys: some go dark, some flash white.
    for (let j = 0; j < 3; j++) {
      for (let i = 0; i < 9; i++) {
        const k = j * 9 + i
        if (!keys[k]) continue
        const x = gx + 0.18 + i * 0.19
        const y = gy + 0.18 + j * 0.22
        if (blinkOff(k, seed, t, 2.2, 0.3)) fillFloorRect(ctx, x, y, 0.12, 0.13, '#06080c', 8.5)
        else if (blinkOff(k, seed + 1, t, 3, 0.08)) fillFloorRect(ctx, x, y, 0.12, 0.13, '#ffffff', 8.5)
      }
    }
    // Map.
    fillWallY(ctx, sy, gx + 0.1, gx + 0.7, 9.5, 16.5, '#04141c')
    const sweep = (t * 0.45 + hash(seed)) % 1
    fillWallY(ctx, sy, gx + 0.1 + sweep * 0.56, gx + 0.14 + sweep * 0.56, 9.5, 16.5, '#0f4a64')
    blips.forEach((b, i) => {
      if (blinkOff(i, seed + 2, t, 1.6, 0.4)) return
      fillWallY(ctx, sy, gx + 0.1 + b.u, gx + 0.16 + b.u, b.z, b.z + 0.6, i % 4 === 0 ? '#ff5a4a' : BAT.cyan)
    })
    // Graph: a bar chart that scrolls left as new samples arrive.
    fillWallY(ctx, sy, gx + 0.76, gx + 1.3, 9.5, 16.5, '#04141c')
    const tick = Math.floor(t * 2.4)
    for (let i = 0; i < 7; i++) {
      const h = 1.5 + hash(tick + i, seed + 3) * 5.5
      fillWallY(ctx, sy, gx + 0.82 + i * 0.07, gx + 0.87 + i * 0.07, 10, 10 + h, i === 6 ? BAT.yellow : BAT.green)
    }
    // Text: lines of data scroll upwards; a cursor blinks at the end.
    fillWallY(ctx, sy, gx + 1.36, gx + 1.9, 9.5, 16.5, '#04141c')
    const line = Math.floor(t * 1.8)
    for (let k = 0; k < 5; k++) {
      const len = 0.15 + hash(line + k, seed + 4) * 0.3
      fillWallY(ctx, sy, gx + 1.42, gx + 1.42 + len, 10.5 + k * 1.2, 11.2 + k * 1.2, BAT.yellow)
    }
    if (Math.floor(t * 3) % 2 === 0) fillWallY(ctx, sy, gx + 1.42, gx + 1.5, 10.5, 11.2, '#ffffff')
  }
}

/** Server rack LEDs blink. */
function batRackAnim(gx: number, gy: number): Animate {
  const X = gx + 0.9
  const seed = seedAt(gx, gy)
  const cols = [BAT.cyan, BAT.green, '#ff5a4a', BAT.cyan]
  return (ctx, t) => {
    for (let i = 0; i < 6; i++) {
      const z0 = 3 + i * 5.3
      for (let k = 0; k < 5; k++) {
        const n = i * 5 + k
        const off = blinkOff(n, seed, t, 2.6, 0.4)
        const c = off ? '#10131a' : cols[Math.floor(hash(n, seed + 9) * 4)]
        fillWallX(ctx, X, gy + 0.16 + k * 0.16, gy + 0.26 + k * 0.16, z0 + 2.4, z0 + 3.4, c)
      }
    }
  }
}

function batCounter(ctx: Ctx, gx: number, gy: number, w: number): boolean {
  drawBox(ctx, gx, gy, 0, w, 0.9, 10, palette('#2a2f3c'))
  drawBox(ctx, gx - 0.03, gy - 0.03, 10, w + 0.06, 0.96, 1.2, palette('#12141a'))
  drawBox(ctx, gx + 0.04, gy, 11.2, w - 0.08, 0.16, 11, palette('#171a22'))
  const sy = gy + 0.16
  // Pegboard of tools above the bench.
  fillWallY(ctx, sy, gx + 0.08, gx + w - 0.08, 13, 21.5, '#1b1f2a')
  const tools = [BAT.yellow, '#c0392b', BAT.cyan, '#9aa0ac']
  for (let i = 0; i < 4; i++) {
    const u = gx + 0.15 + i * ((w - 0.45) / 3.4)
    fillWallY(ctx, sy, u, u + 0.08, 14, 20 - (i % 2) * 2, tools[i])
    fillWallY(ctx, sy, u - 0.05, u + 0.13, 20 - (i % 2) * 2, 21 - (i % 2) * 2, tools[i])
  }
  drawBox(ctx, gx + w - 0.5, gy + 0.3, 11.2, 0.3, 0.3, 2, palette(BAT.yellow))
  return true
}

function batFridge(ctx: Ctx, gx: number, gy: number): boolean {
  drawBox(ctx, gx, gy, 0, 0.9, 0.9, 36, palette('#2a2f3c'))
  const Y = gy + 0.9
  fillWallY(ctx, Y, gx + 0.06, gx + 0.84, 2, 34, '#1b1f2a')
  fillWallY(ctx, Y, gx + 0.06, gx + 0.84, 2, 3.5, BAT.yellow)
  fillWallY(ctx, Y, gx + 0.06, gx + 0.84, 32.5, 34, BAT.yellow)
  // Emblem lock.
  const m = gx + 0.45
  fillWallY(ctx, Y, m - 0.2, m + 0.2, 17, 22, BAT.yellow)
  fillWallY(ctx, Y, m - 0.06, m + 0.06, 18, 21, BAT.dark)
  fillWallY(ctx, Y, gx + 0.12, gx + 0.3, 8, 14, '#6a707c')
  return true
}

function batMobile(ctx: Ctx, gx: number, gy: number, w: number, d: number): boolean {
  drawBox(ctx, gx, gy, 0, w, d, 2, palette('#14161d'))
  fillFloorRect(ctx, gx + 0.08, gy + 0.08, w - 0.16, d - 0.16, '#1b1f2a', 2)
  disc(ctx, gx + w / 2, gy + d / 2, 0.7, '#0c0e13', 2.2)
  fillFloorRect(ctx, gx + 0.1, gy + 0.1, w - 0.2, 0.05, BAT.yellow, 2.2)
  // The model car: a low black wedge with a bubble canopy and two tail fins.
  drawBox(ctx, gx + 0.6, gy + 0.25, 2.5, 0.4, 1.15, 2.2, palette('#0e1016'))
  drawBox(ctx, gx + 0.66, gy + 0.1, 2.5, 0.28, 0.2, 1.4, palette('#0e1016'))
  drawBox(ctx, gx + 0.64, gy + 0.6, 4.7, 0.32, 0.4, 1.6, palette('#2a4a7a'))
  drawBox(ctx, gx + 0.4, gy + 1.05, 2.5, 0.12, 0.45, 4.2, palette('#14161d'))
  drawBox(ctx, gx + 1.0, gy + 1.05, 2.5, 0.12, 0.45, 4.2, palette('#14161d'))
  fillFloorRect(ctx, gx + 0.64, gy + 0.2, 0.32, 0.08, BAT.cyan, 4.8)
  fillFloorRect(ctx, gx - 0.15, gy - 0.15, w + 0.3, d + 0.3, 'rgba(74,208,255,0.1)', 0)
  return true
}

function batStool(ctx: Ctx, gx: number, gy: number): boolean {
  drawBox(ctx, gx + 0.16, gy + 0.16, 0, 0.24, 0.24, 4, palette('#6a707c'))
  drawBox(ctx, gx + 0.05, gy + 0.05, 0, 0.45, 0.45, 0.8, palette('#0c0e13'))
  drawBox(ctx, gx, gy, 4, 0.55, 0.55, 1.4, palette('#20232c'))
  fillFloorRect(ctx, gx + 0.02, gy + 0.02, 0.51, 0.05, BAT.yellow, 5.4)
  return true
}

/** Rain: slanted streaks, plus a rare flash of lightning. */
function rain(ctx: Ctx, t: number, w: number, h: number): void {
  const r = rng(7)
  ctx.fillStyle = 'rgba(170,200,235,0.45)'
  for (let i = 0; i < 70; i++) {
    const x0 = r() * w
    const y0 = r() * h
    const sp = 70 + r() * 40
    const x = (x0 - t * sp * 0.25 + w * 4) % w
    const y = (y0 + t * sp) % h
    ctx.fillRect(Math.round(x * 2) / 2, Math.round(y * 2) / 2, 0.5, 2.5)
  }
  const flash = Math.sin(t * 0.7) > 0.992 ? 0.12 : 0
  if (flash) {
    ctx.fillStyle = `rgba(210,225,255,${flash})`
    ctx.fillRect(0, 0, w, h)
  }
}

export const batman: Motif = {
  floorTile: batFloor,
  rugs: batRugs,
  walls: batWalls,
  windowY: batWindow('y'),
  windowX: batWindow('x'),
  posterY: batPoster('y'),
  posterX: batPoster('x'),
  whiteboard: batScreenWall,
  desk: batDesk,
  chair: batChair,
  plant: batPlant,
  bookshelf: suitCase,
  rack: batRack,
  meetingTable: batMeetingTable,
  counter: batCounter,
  fridge: batFridge,
  table: batMobile,
  stool: (ctx, gx, gy) => batStool(ctx, gx, gy),
  animated: (kind: PropKind, gx: number, gy: number) => (kind === 'desk' ? batDeskAnim(gx, gy) : kind === 'rack' ? batRackAnim(gx, gy) : kind === 'meetingTable' ? holoAnim(gx, gy) : null),
  overlay: rain,
  heights: { plant: 20, table: 14, meetingTable: 20 }
}
