// The Wall Street cutaway: a trading tower and the street.

import { drawBox, fillFloorRect, palette, rng, shade } from './gfx'
import { BD, BW, Marks, X, Y, cavity, makeCanvas, skyfield, slab } from './cutaway-kit'
import type { Bounds, Cutaway } from './cutaway-kit'

// -- Wall Street: a trading tower, and the bull out front -------------------------------------------------

export function tower(o: Bounds): Cutaway {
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
