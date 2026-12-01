// Cutaway views: instead of the five-room deck you see the whole place in section, with the crew standing in
// their rooms (see cutaway-kit.ts for the shared types and helpers, and one file per scene):
// the Enterprise (enterprise.ts), Wayne Manor over the Batcave, Santa's workshop at the North Pole and a
// Wall Street tower. All procedural, drawn onto a canvas the size of the office bitmap so the camera works.

import { rng } from './gfx'
import { makeCanvas, skyfield } from './cutaway-kit'
import type { Bounds, Cutaway } from './cutaway-kit'
import { drawShip } from './enterprise'
import { batcave } from './cutaway-batcave'
import { workshop } from './cutaway-northpole'
import { tower } from './cutaway-wallstreet'

export { cutawayLabel } from './cutaway-kit'
export type { Bounds, Cutaway } from './cutaway-kit'

// =============================================================================================
// Star Trek: the Enterprise sliced down its length
// =============================================================================================

function ship(o: Bounds, era: 'tos' | 'tng'): Cutaway {
  const { canvas, ctx: c } = makeCanvas(o)
  const tng = era === 'tng'
  skyfield(c, o, '#03050c', '#0a1022', era === 'tos' ? 1701 : 1701.5, 300)
  const r = rng(11)
  for (let i = 0; i < 90; i++) {
    c.fillStyle = `rgba(${tng ? '160,110,220' : '90,150,230'},${0.03 + r() * 0.05})`
    c.fillRect(o.minX + o.width * 0.5 + r() * o.width * 0.5, o.minY + o.height * 0.05 + r() * o.height * 0.3, 3 + r() * 10, 1 + r() * 3)
  }
  c.fillStyle = tng ? '#27406a' : '#3a5a3a'
  c.beginPath()
  c.arc(o.minX + 40, o.minY + o.height - 8, 56, 0, Math.PI * 2)
  c.fill()
  c.fillStyle = tng ? '#34548a' : '#4f7a4f'
  c.beginPath()
  c.arc(o.minX + 30, o.minY + o.height - 16, 46, 0, Math.PI * 2)
  c.fill()
  const marks = drawShip(c, o, era)
  return { label: 'SHIP', canvas, anchors: marks.anchors, plates: marks.plates, scale: 0.5, features: { screen: marks.screen, sky: { x: 0, y: 0, w: o.width, h: o.height } } }
}

/** Builds the cutaway for a theme, or null when it has none. */
export function buildCutaway(themeId: string, o: Bounds): Cutaway | null {
  switch (themeId) {
    case 'tos':
      return ship(o, 'tos')
    case 'tng':
      return ship(o, 'tng')
    case 'batman':
      return batcave(o)
    case 'xmas':
      return workshop(o)
    case 'wallstreet':
      return tower(o)
    default:
      return null
  }
}

