// The toy factory: the big barn at the heart of the village, its front cut away along a ragged line.
// Ground floor is the workshop (conveyor, benches, shelves); a loft over the left end is Elf Tech.
import type { Pt } from './gfx'
import { shade } from './gfx'
import type { RoomId } from './rooms'
import { crag, elfOnShelf, toyShelf } from './pole-buildings'
import {
  Fr, GOLD, GREEN, RED, SNOW, SNOW_MID, TOYS, WARM, WOOD, WOOD_DARK,
  arch, drift, ell, gears, glow, line, lights, makeMask, planksX, planksY, poly, present, rect, roofStrip, shell, smoke, snowTopX
} from './pole-kit'
import type { C, P3 } from './pole-kit'

const W = 11
const D = 6
const WALL = 62
const RIDGE = 92
const LOFT = 30

export function toyFactory(c: C, anchors: Record<RoomId, Pt[]>, plates: Record<RoomId, Pt>, x: number, y: number): { lane: Pt[]; chimney: Pt } {
  const f = new Fr(c, x, y)
  const mask = makeMask(W, D, 11, 3, [[5.2, 4.9], [6.4, 5.0], [7.6, 4.9], [8.8, 5.0], [10.0, 4.9], [5.9, 5.7], [7.1, 5.7], [8.3, 5.7], [9.5, 5.7], [1.6, 5.0], [3.0, 5.3], [3.7, 4.6]])
  crag(f, mask, 12, 11, '#7487ad')
  // the gable end tapers away along a jagged cut towards the viewer
  const jag = (u: number): number => (u > 3.6 ? ((Math.floor(u * 3) * 5) % 7) + 3 + (u - 3.6) * 2 : 0)
  const hx = (gy: number): number => (gy <= 3 ? WALL + (gy / 3) * (RIDGE - WALL) : RIDGE - (gy - 3) * 10 - jag(gy) * 1.2)
  shell(f, { w: W, d: D, hx, hy: () => WALL, wallL: '#a8683f', wallR: '#8f5a38', floor: '#7a6044', seed: 10, mask })

  // --- back wall: big arched barn window, pegboard of tools, sign ----------------------------------
  arch(f, 'y', 0, 5.0, 7.6, 20, 38, '#0e1a3a', '#f4efe0')
  for (let i = 0; i < 12; i++) {
    const p = f.p(5.2 + ((i * 41) % 24) * 0.1, 0, 26 + ((i * 53) % 30))
    rect(c, p[0], p[1], 0.7, 0.7, '#fff')
  }
  const aur = f.p(6.3, 0, 36)
  glow(c, aur[0], aur[1], 16, '70,230,160', 0.35)
  f.wy(0, 6.25, 6.35, 20, 44, '#f4efe0')
  f.wy(0, 5.0, 7.6, 31, 32, '#f4efe0')
  f.wy(0, 8.2, 10.4, 30, 50, '#c9a070')
  for (let i = 0; i < 7; i++) f.wy(0.02, 8.35 + i * 0.3, 8.5 + i * 0.3, 33 + (i % 3) * 5, 41 + (i % 3) * 5, i % 2 ? '#b0b4c0' : '#e8d8a0')
  f.wy(0, 0.2, 4.6, 52, 60, '#3a2418') // sign board over the loft door
  for (let u = 0.3; u < 4.5; u += 0.6) f.wy(0.01, u, u + 0.3, 52.6, 59.4, RED)
  f.wy(0.02, 1.3, 3.5, 54, 58, '#f4efe0')
  for (let i = 0; i < 6; i++) f.wy(0.03, 1.5 + i * 0.33, 1.7 + i * 0.33, 55, 57, i % 2 ? GREEN : RED)

  // --- left wall: shelves of toys, the elf on the shelf, a big wreath --------------------------------
  toyShelf(f, 'x', 4.2, 5.8, 22, 21)
  toyShelf(f, 'x', 4.2, 5.8, 38, 22)
  elfOnShelf(f, 0.4, 5.0, 23.4)
  const wr = f.p(0, 4.6, 52)
  poly(c, ell(wr[0], wr[1], 7, 7, 20), GREEN)
  poly(c, ell(wr[0], wr[1], 4, 4, 20), '#a8683f')
  rect(c, wr[0] - 2, wr[1] + 5, 4, 3, RED)

  // --- the conveyor, its presents and the toy-o-matic machine -----------------------------------------
  f.box(4.8, 1.5, 0, 4.4, 1.0, 8, '#3a3a44')
  f.floor(4.8, 1.5, 9.2, 2.5, 8, '#23232b')
  for (let u = 4.9; u < 9.1; u += 0.5) f.floor(u, 1.55, u + 0.12, 2.45, 8.05, '#4a4a56')
  for (let i = 0; i < 6; i++) {
    const [body, rib] = [['#c8372d', GOLD], ['#2f72c4', '#f4efe0'], ['#2f8f4a', GOLD], ['#8a3fc0', '#f4efe0'], ['#e8731a', '#fdfdfd'], ['#ff9ad6', '#c8372d']][i]
    present(f, 5.0 + i * 0.7, 1.75, 8, 0.5 + (i % 2) * 0.1, body, rib)
  }
  f.box(9.3, 0.4, 0, 1.5, 1.8, 28, '#c8372d') // the machine
  f.box(9.3, 0.4, 28, 1.5, 1.8, 2, '#8a2a24')
  f.wy(2.2, 9.45, 10.65, 4, 24, '#2a2a30')
  gears(c, f.p(9.7, 2.2, 18)[0], f.p(9.7, 2.2, 18)[1], 4.4, '#d8b04a')
  gears(c, f.p(10.4, 2.2, 11)[0], f.p(10.4, 2.2, 11)[1], 3, '#b0b4c0')
  f.box(9.7, 0.8, 30, 0.5, 0.5, 26, '#8a8a96') // funnel + pipe up through the roof
  f.box(9.4, 0.5, 56, 1.1, 1.1, 2, '#6a6a76')
  f.wx(10.8, 0.5, 2.1, 6, 20, '#2f8f4a')
  f.wx(10.8, 0.5, 2.1, 6, 7, '#f4efe0')

  // --- workbenches with half-built toys and tools -------------------------------------------------------
  for (const [g0, g1] of [[4.9, 6.5], [7.1, 8.7], [9.2, 10.6]] as Array<[number, number]>) {
    f.box(g0, 3.1, 0, g1 - g0, 0.9, 9, WOOD)
    f.floor(g0 - 0.05, 3.05, g1 + 0.05, 4.05, 9, '#a07850')
    for (let u = g0 + 0.2; u < g1 - 0.3; u += 0.45) {
      f.box(u, 3.3, 9, 0.28, 0.4, 2 + ((u * 7) % 4), TOYS[Math.floor(u * 3) % TOYS.length])
    }
    f.box(g0 + 0.1, 4.1, 0, 0.18, 0.18, 6, WOOD_DARK) // stools
    f.box(g1 - 0.3, 4.1, 0, 0.18, 0.18, 6, WOOD_DARK)
  }
  const dl = f.p(7.9, 3.4, 15)
  glow(c, dl[0], dl[1], 14, '255,225,150', 0.4)
  rect(c, dl[0] - 1, dl[1] - 3, 2, 3, WARM)
  // a rocking horse and a drum by the loft
  const rh = f.p(2.4, 5.2, 0)
  poly(c, ell(rh[0], rh[1] - 5, 5, 2.6, 12), '#a86a3a')
  rect(c, rh[0] - 6, rh[1] - 9, 2.6, 4, '#a86a3a')
  rect(c, rh[0] - 5, rh[1] - 3, 10, 0.9, WOOD_DARK)
  rect(c, rh[0] - 2, rh[1] - 5, 1.6, 4, WOOD_DARK)
  rect(c, rh[0] + 2, rh[1] - 5, 1.6, 4, WOOD_DARK)
  // stacks of boxed toys at the right end
  for (let i = 0; i < 3; i++) present(f, 10.2, 4.6 + i * 0.5, 0, 0.6, TOYS[i], GOLD)
  present(f, 10.25, 4.65, 7.2, 0.5, '#2f72c4', '#f4efe0')

  // --- the loft over the left end: Elf Tech ----------------------------------------------------------------
  f.box(0, 0, LOFT - 3, 4.6, 4.2, 3, '#6a4a30') // slab (top is drawn as the floor)
  f.floor(0, 0, 4.6, 4.2, LOFT, '#8a6a4a')
  for (let u = 0.5; u < 4.6; u += 1) f.seg([u, 0, LOFT], [u, 4.2, LOFT], '#6a4a30')
  // desks with glowing monitors along the back wall, the list scroll on the left wall
  for (const g0 of [0.5, 2.0, 3.4]) {
    f.box(g0, 0.15, LOFT, 1.2, 0.9, 7, '#c9a070')
    f.box(g0 + 0.3, 0.3, LOFT + 7, 0.7, 0.14, 7, '#2a2a30')
    f.wy(0.44, g0 + 0.34, g0 + 0.96, LOFT + 8, LOFT + 13.4, '#10331f')
    for (let i = 0; i < 3; i++) f.wy(0.45, g0 + 0.4, g0 + 0.4 + 0.18 + ((g0 * 7 + i * 3) % 3) * 0.1, LOFT + 9 + i * 1.6, LOFT + 9.8 + i * 1.6, i % 2 ? '#ff6a5c' : '#3ef08a')
    const mp = f.p(g0 + 0.65, 0.6, LOFT + 11)
    glow(c, mp[0], mp[1], 12, '90,255,160', 0.3)
  }
  // naughty / nice list: a long scroll hanging from a rod down to the floor
  f.wx(0.02, 1.0, 3.0, LOFT + 20, LOFT + 22, '#8a4a2a')
  f.wx(0.02, 1.15, 2.85, LOFT + 1, LOFT + 20, '#f4efe0')
  for (let k = 0; k < 9; k++) f.wx(0.03, 1.3, 1.5 + ((k * 7) % 3) * 0.45, LOFT + 3 + k * 1.8, LOFT + 4 + k * 1.8, k % 2 ? '#2f8f4a' : '#c0392b')
  f.wx(0.03, 1.15, 2.85, LOFT + 1, LOFT + 2.2, '#e0d6bc')
  const cu = f.p(0, 2.0, LOFT + 1)
  poly(c, ell(cu[0] + 3, cu[1] - 1, 6, 2.2, 14), '#e8dec6')
  // front railing with candy-cane rails, and the ladder down
  for (let u = 0; u <= 4.6; u += 0.6) f.box(u, 4.05, LOFT, 0.12, 0.12, 8, u % 1.2 < 0.6 ? RED : '#f6efe6')
  for (let u = 0; u <= 4.0; u += 0.6) f.box(4.45, u, LOFT, 0.12, 0.12, 8, u % 1.2 < 0.6 ? RED : '#f6efe6')
  f.seg([0, 4.1, LOFT + 8], [4.6, 4.1, LOFT + 8], '#f6efe6', 1.2)
  f.seg([4.5, 0, LOFT + 8], [4.5, 4.1, LOFT + 8], '#f6efe6', 1.2)
  for (const gy of [4.25, 4.6]) f.seg([3.7, gy, 0], [3.7, gy - 0.1, LOFT + 4], WOOD_DARK, 1)
  for (let z = 4; z < LOFT + 2; z += 4) f.seg([3.7, 4.25, z], [3.7, 4.6, z], '#a07850', 1)
  // string lights across the rafters and a few trusses
  for (const g0 of [3.2, 7.4]) {
    f.seg([g0, 0, WALL], [g0, 3, RIDGE], '#3a2418', 2)
    f.seg([g0, 0, WALL], [g0, 5, WALL - 4], '#3a2418', 2)
  }
  lights(c, f.p(0.4, 4.0, 50), f.p(5.2, 0, 56), 8, 12, 12)
  lights(c, f.p(5.5, 0, 56), f.p(10.8, 0.4, 54), 8, 14, 13)
  lights(c, f.p(0, 0, LOFT + 8), f.p(4.6, 4.1, LOFT + 8), 4, 10, 14)

  // --- roof: back slope inside, ridge, ragged candy-striped remnant on the right, chimney -------------------
  f.q([[0, 0, WALL], [W, 0, WALL], [W, 3, RIDGE], [0, 3, RIDGE]], '#4a3022')
  for (let u = 0.5; u < W; u += 1) f.seg([u, 0, WALL], [u, 3, RIDGE], '#2f1e14', 0.9)
  f.seg([0, 3, RIDGE], [W, 3, RIDGE], '#2f1e14', 1.6)
  snowTopX(f, 0, 0, D, hx)
  roofStrip(f, 8.4, W, 3, RIDGE, D, WALL, (u) => 0.28 + ((Math.floor(u * 3) * 5) % 5) * 0.07, 14)
  roofStrip(f, 0, 1.2, 3, RIDGE, D, WALL, (u) => 0.3 + ((Math.floor(u * 4) * 3) % 4) * 0.1, 15)
  // ridge snow
  for (let u = 0; u < W; u += 0.5) f.q([[u, 3, RIDGE + 1.6], [u + 0.5, 3, RIDGE + 1.6], [u + 0.5, 3.15, RIDGE - 0.4], [u, 3.15, RIDGE - 0.4]], SNOW)
  f.box(8.6, 3.4, RIDGE - 4, 1.0, 1.0, 22, '#8a4a38') // brick chimney
  f.box(8.5, 3.3, RIDGE + 16, 1.2, 1.2, 2, SNOW)
  const ch = f.p(9.1, 3.9, RIDGE + 20)
  smoke(c, ch[0], ch[1], 123)
  drift(c, f.p(W, D, -14)[0] - 20, f.p(W, D, -14)[1] + 4, 40, 8, 2) // snow bank at the front corner
  void SNOW_MID
  void shade
  void planksX
  void planksY

  // --- standing places ----------------------------------------------------------------------------------------
  for (const [gx, gy] of [[5.2, 4.9], [6.4, 5.0], [7.6, 4.9], [8.8, 5.0], [10.0, 4.9], [5.9, 5.7], [7.1, 5.7], [8.3, 5.7], [9.5, 5.7], [1.6, 5.0], [3.0, 5.3]] as Array<[number, number]>) anchors.dev.push(f.pt(gx, gy, 0))
  for (const [gx, gy] of [[1.2, 2.6], [2.6, 2.4], [4.0, 2.6], [2.6, 3.3]] as Array<[number, number]>) anchors.server.push(f.pt(gx, gy, LOFT))
  plates.dev = f.pt(7.0, D, -12)
  plates.server = f.pt(1.6, 4.2, LOFT - 10)
  const lane: Pt[] = [f.pt(0.8, 5.3, 0), f.pt(10.6, 5.3, 0)]
  const p3: P3 = [0, 0, 0]
  void p3
  void line
  return { lane, chimney: { x: ch[0], y: ch[1] } }
}
