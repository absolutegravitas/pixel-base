// The Xmas cutaway: Santa's workshop village at the North Pole. A snowy hill-and-ice landscape under an aurora sky
// with several separate buildings stepping across it (toy factory with a ragged cut front, clock tower, grand hall,
// fireside lodge, gingerbread kitchen, reindeer stable), a landing pad with the loaded sleigh, a frozen pond, pines,
// an igloo, snowmen and the striped pole. Each building is its own little iso frame placed anywhere on the canvas
// and drawn in bitmap pixels with a concave polygon filler, so nothing is forced into one rectangular block.

import { rng } from './gfx'
import type { Pt } from './gfx'
import { makeCanvas, skyfield } from './cutaway-kit'
import type { Bounds, Cutaway } from './cutaway-kit'
import type { RoomId } from './rooms'
import { clockTower, grandHall, kitchen, lodge, stable } from './pole-buildings'
import { toyFactory } from './pole-factory'
import { SNOW, SNOW_MID, aurora, candyTree, drift, ell, glow, line, pine2, poly, rect, ridge, snowman } from './pole-kit'
import type { P, PoleFeatures } from './pole-kit'

export type { PoleFeatures } from './pole-kit'

export function workshop(o: Bounds): Cutaway {
  const { canvas, ctx: c } = makeCanvas(o)
  skyfield(c, o, '#050c22', '#2b4a78', 25, 230)
  c.translate(o.minX, o.minY) // from here on: bitmap pixels, origin at the canvas corner
  const W = o.width
  const H = o.height
  const anchors: Record<RoomId, Pt[]> = { dev: [], meeting: [], server: [], lounge: [], pantry: [] }
  const plates = {} as Record<RoomId, Pt>
  const treeLights: Pt[] = []
  const r = rng(77)

  // ---- sky: aurora, a crescent moon ----
  aurora(c, o)
  const mx = W * 0.9
  glow(c, mx, 34, 50, '230,240,255', 0.2)
  poly(c, ell(mx, 34, 10, 10, 24), '#f3f1d8')
  poly(c, ell(mx + 4, 31, 9, 9, 24), '#101c3a')

  // ---- far peaks, hills, back forest ----
  const peaks = ridge(c, W, H, 150, 30, 3, '#34507f', '#6f8cc0', 0.9)
  for (let i = 4; i < peaks.length - 4; i += 3) {
    const p = peaks[i]
    if (p[1] < 138 && peaks[i - 1][1] >= p[1] && peaks[i + 1][1] >= p[1]) {
      poly(c, [[p[0], p[1] - 1], [p[0] - 10, p[1] + 10], [p[0] - 3, p[1] + 7], [p[0] + 2, p[1] + 11], [p[0] + 9, p[1] + 9]], '#dfeaff')
    }
  }
  ridge(c, W, H, 178, 16, 8, '#5a79ab', '#9ab5df', 1.4)
  for (let x = 6; x < W; x += 9 + r() * 10) pine2(c, x, 184 + Math.sin(x * 0.03) * 6 + r() * 8, 15 + r() * 8, x, '#1b4a40', '#2a6a54')
  ridge(c, W, H, 214, 10, 12, '#b9cfec', '#e6f0ff', 1.8)
  poly(c, [[0, 250], [90, 242], [210, 252], [330, 250], [470, 258], [624, 246], [W, H], [0, H]], SNOW)
  for (let i = 0; i < 26; i++) drift(c, r() * W, 262 + r() * 112, 14 + r() * 26, 3 + r() * 5, 300 + i)

  // ---- back row: the stable on its rise, the clock tower ----
  stable(c, 70, 160)
  clockTower(c, 346, 122)
  for (let x = 140; x < W; x += 20 + r() * 24) pine2(c, x, 214 + r() * 6, 24 + r() * 10, 400 + x)

  // ---- the village ----
  const hall = grandHall(c, anchors, plates, 468, 112, treeLights)
  const fac = toyFactory(c, anchors, plates, 218, 142)
  const lg = lodge(c, anchors, plates, 540, 232)
  kitchen(c, anchors, plates, 72, 256)

  // ---- foreground: pond, igloo, snowmen, landing pad with the sleigh, pole, canes, pines ----
  const pond: P = [262, 346]
  poly(c, ell(pond[0], pond[1] + 3, 66, 22, 40), SNOW_MID)
  poly(c, ell(pond[0], pond[1], 62, 19, 40), '#8fc4ea')
  poly(c, ell(pond[0] - 4, pond[1] - 2, 54, 14, 40), '#a9d8f4')
  poly(c, ell(pond[0] - 12, pond[1] - 5, 30, 6, 30), '#d4effc')
  line(c, [pond[0] - 30, pond[1] + 4], [pond[0] - 10, pond[1] + 8], '#e8f8ff', 0.5)
  line(c, [pond[0] + 10, pond[1] - 6], [pond[0] + 34, pond[1] + 2], '#7aaed6', 0.5)
  line(c, [pond[0] + 34, pond[1] + 2], [pond[0] + 42, pond[1] + 8], '#7aaed6', 0.5)
  rect(c, pond[0] + 17, pond[1] + 5, 8, 1, '#e8f8ff')
  rect(c, pond[0] + 18, pond[1] + 6, 6, 2, '#5a8ab8') // ice-fishing hole
  for (let i = 0; i < 9; i++) drift(c, pond[0] - 66 + i * 16.5, pond[1] + 14 + Math.sin(i) * 3, 12, 4, 500 + i)
  // igloo
  const ig: P = [372, 322]
  poly(c, ell(ig[0], ig[1] + 4, 32, 9, 20), 'rgba(80,110,160,0.35)')
  poly(c, ell(ig[0], ig[1], 28, 24, 24, Math.PI, Math.PI * 2), '#e8f1ff')
  poly(c, ell(ig[0] + 3, ig[1], 24, 21, 24, Math.PI * 1.1, Math.PI * 1.9), '#f9fcff')
  poly(c, [[ig[0] - 28, ig[1]], [ig[0] + 28, ig[1]], [ig[0] + 26, ig[1] + 5], [ig[0] - 26, ig[1] + 5]], '#b8cdea')
  for (let k = 0; k < 4; k++) {
    const rr = 24 - k * 6
    line(c, [ig[0] - rr - 2, ig[1] - k * 5.5], [ig[0] + rr + 2, ig[1] - k * 5.5], '#b4c9e6', 0.5)
  }
  for (let k = -3; k <= 3; k++) line(c, [ig[0] + k * 8, ig[1] - 20 + Math.abs(k) * 2], [ig[0] + k * 8.4, ig[1] - 1], '#b4c9e6', 0.5)
  poly(c, [[ig[0] - 7, ig[1] + 2], [ig[0] - 7, ig[1] - 7], ...ell(ig[0], ig[1] - 7, 7, 6, 12, Math.PI, Math.PI * 2).slice(1), [ig[0] + 7, ig[1] + 2]], '#1d2638')
  glow(c, ig[0], ig[1] - 3, 14, '255,200,110', 0.55)
  poly(c, [[ig[0] - 5, ig[1] + 2], [ig[0] - 5, ig[1] - 5], ...ell(ig[0], ig[1] - 5, 5, 4.4, 10, Math.PI, Math.PI * 2).slice(1), [ig[0] + 5, ig[1] + 2]], '#ffd27a')
  snowman(c, 330, 336, 1.2)
  snowman(c, 40, 346, 1)
  snowman(c, 558, 372, 0.8)

  // landing pad + the loaded sleigh with its reindeer
  const pad: P = [522, 338]
  poly(c, ell(pad[0], pad[1] + 4, 92, 30, 44), SNOW_MID)
  poly(c, ell(pad[0], pad[1], 88, 27, 44), '#dbe9f9')
  poly(c, ell(pad[0], pad[1], 70, 20, 44), '#c8dbf0')
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2
    const lx = pad[0] + Math.cos(a) * 80
    const ly = pad[1] + Math.sin(a) * 23
    glow(c, lx, ly, 4, i % 2 ? '255,90,80' : '255,235,150', 0.55)
    rect(c, lx - 0.7, ly - 0.7, 1.4, 1.4, i % 2 ? '#ff5a4a' : '#ffe680')
  }
  line(c, [pad[0] - 40, pad[1]], [pad[0] + 40, pad[1]], '#f4f8ff', 1)
  const sx = pad[0] + 12
  const sy = pad[1] + 2
  poly(c, [[sx - 22, sy + 1], [sx + 22, sy + 1], [sx + 28, sy - 6], [sx + 22, sy - 3], [sx - 20, sy - 3]], '#c9a230')
  poly(c, [[sx - 20, sy - 2], [sx + 20, sy - 2], [sx + 26, sy - 10], [sx + 14, sy - 12], [sx - 18, sy - 12], [sx - 24, sy - 18], [sx - 24, sy - 8]], '#c8372d')
  poly(c, [[sx - 20, sy - 2], [sx + 20, sy - 2], [sx + 17, sy - 5], [sx - 18, sy - 5]], '#8a2a24')
  rect(c, sx - 22, sy - 8, 3, 2, '#ffd35c')
  poly(c, ell(sx - 6, sy - 15, 14, 9, 18), '#3a8a4a')
  poly(c, ell(sx - 8, sy - 17, 9, 6, 14), '#4aa85a')
  for (const [px, py, col, rib] of [[-12, -21, '#2f72c4', '#f4efe0'], [-4, -23, '#c8372d', '#ffd35c'], [3, -20, '#8a3fc0', '#f4efe0'], [-18, -17, '#f2c230', '#c8372d']] as Array<[number, number, string, string]>) {
    rect(c, sx + px, sy + py, 6, 5, col)
    rect(c, sx + px + 2.4, sy + py, 1.2, 5, rib)
    rect(c, sx + px, sy + py + 2, 6, 1, rib)
  }
  for (let i = 0; i < 3; i++) {
    const rx = pad[0] - 40 - i * 18
    const ry = pad[1] + 4 - i * 2
    rect(c, rx - 5, ry - 9, 10, 5, '#8a5a3a')
    rect(c, rx - 5, ry - 9, 10, 1.4, '#a8754a')
    rect(c, rx - 4, ry - 4, 1.6, 4, '#6a4028')
    rect(c, rx + 2, ry - 4, 1.6, 4, '#6a4028')
    rect(c, rx - 8, ry - 13, 3.4, 5, '#8a5a3a')
    rect(c, rx - 11, ry - 13, 4, 2.6, '#a8754a')
    line(c, [rx - 8, ry - 13], [rx - 10, ry - 18], '#e8e0c0')
    line(c, [rx - 7, ry - 13], [rx - 6, ry - 18], '#e8e0c0')
    rect(c, rx - 8.4, ry - 12, 0.8, 0.8, '#1d2230')
    line(c, [rx + 5, ry - 8], [rx + 22, ry - 7], '#c8a02a')
  }

  // the striped North Pole and its signpost
  const pole: P = [172, 372]
  poly(c, ell(pole[0], pole[1] + 3, 14, 4, 14), 'rgba(80,110,160,0.35)')
  for (let z = 0; z < 80; z += 6) rect(c, pole[0] - 2, pole[1] - z - 6, 4, 6, (z / 6) % 2 === 0 ? '#c8372d' : '#f6efe6')
  poly(c, ell(pole[0], pole[1] - 88, 5.5, 5.5, 18), '#d8b84a')
  poly(c, ell(pole[0] - 1.5, pole[1] - 89.5, 3, 3, 12), '#f6e58a')
  for (const [dy, dir, col] of [[-72, -1, '#c8372d'], [-64, 1, '#2f8f4a'], [-56, -1, '#2f72c4']] as Array<[number, number, string]>) {
    const s = dir
    poly(c, [[pole[0] + 2 * s, pole[1] + dy], [pole[0] + 20 * s, pole[1] + dy], [pole[0] + 24 * s, pole[1] + dy + 3.5], [pole[0] + 20 * s, pole[1] + dy + 7], [pole[0] + 2 * s, pole[1] + dy + 7]], col)
    rect(c, pole[0] + (s < 0 ? -17 : 5), pole[1] + dy + 2.4, 10, 1.4, '#fdfdfd')
  }
  drift(c, pole[0], pole[1] + 2, 16, 4, 888)

  // candy-cane forest, a snow angel, big pines at the edges
  for (let i = 0; i < 6; i++) candyTree(c, 300 + i * 7 + (i % 2) * 3, 374 - (i % 3) * 3, 14 + ((i * 5) % 9))
  const sa: P = [440, 372]
  poly(c, ell(sa[0], sa[1], 9, 3, 12), '#b4c9e6')
  poly(c, [[sa[0] - 14, sa[1] - 3], [sa[0] - 4, sa[1] - 2], [sa[0] - 3, sa[1] + 1], [sa[0] - 12, sa[1] + 3]], '#b4c9e6')
  poly(c, [[sa[0] + 14, sa[1] - 3], [sa[0] + 4, sa[1] - 2], [sa[0] + 3, sa[1] + 1], [sa[0] + 12, sa[1] + 3]], '#b4c9e6')
  poly(c, ell(sa[0], sa[1] - 5, 2.6, 2.6, 10), '#b4c9e6')
  for (const [x, y, h] of [[14, 372, 54], [36, 376, 40], [604, 378, 60], [590, 372, 38], [8, 296, 36]] as Array<[number, number, number]>) pine2(c, x, y, h, x * 3 + y)
  for (let i = 0; i < 14; i++) drift(c, r() * W, 368 + r() * 14, 14 + r() * 20, 3 + r() * 4, 700 + i)

  const features: NonNullable<Cutaway['features']> & { pole: PoleFeatures } = {
    sky: { x: 0, y: 0, w: W, h: 140 },
    signal: { x: pad[0] + 12, y: pad[1] - 8 },
    walkways: [fac.lane],
    pole: { santa: hall.santa, hearth: lg.hearth, hearthFloor: lg.floor, treeLights, glint: hall.star }
  }
  return { label: 'POLE', canvas, anchors, plates, scale: 0.72, features }
}
