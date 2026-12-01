// The Xmas cutaway: Santa's workshop at the North Pole.

import { drawBox, fillFloorRect, fillWallY, palette, rng } from './gfx'
import { BD, BW, Marks, X, Y, cavity, makeCanvas, pine, skyfield, slab } from './cutaway-kit'
import type { Bounds, Cutaway } from './cutaway-kit'

// -- Xmas: Santa's workshop at the North Pole -------------------------------------------------------

export function workshop(o: Bounds): Cutaway {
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
