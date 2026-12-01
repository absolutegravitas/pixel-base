// The Batman cutaway: Wayne Manor above the Batcave.

import { drawBox, fillFloorRect, fillWallY, palette, project, rng } from './gfx'
import { BD, BW, Marks, X, Y, cavity, makeCanvas, pine, skyfield, slab, texture } from './cutaway-kit'
import type { Bounds, Cutaway } from './cutaway-kit'

// -- Batman: Wayne Manor over the Batcave ------------------------------------------------------------

export function batcave(o: Bounds): Cutaway {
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
