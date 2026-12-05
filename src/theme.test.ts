// Run with `orca plugin test .` (Node). Theme palettes.
import { assert, test } from 'orca/testing'
import { ORIGINAL, THEMES, getTheme, setTheme, themeById } from './theme'

const HEX = /^#[0-9a-f]{6}$/i
const ROOMS = ['dev', 'meeting', 'server', 'lounge', 'pantry', 'bay', 'medbay', 'holodeck', 'shuttle'] as const

test('fourteen themes with unique ids, original first', () => {
  assert.equal(THEMES.length, 14)
  assert.equal(new Set(THEMES.map((t) => t.id)).size, 14)
  assert.equal(THEMES[0].id, 'original')
})

test('every colour in every theme is a #rrggbb string (the drawing code shades them)', () => {
  for (const t of THEMES) {
    for (const k of ['bg', 'wall', 'partition', 'wood', 'woodDark', 'fabric', 'fabricAlt', 'leaf', 'pot', 'screen'] as const) assert.ok(HEX.test(t[k]), `${t.id}.${k}`)
    assert.ok(t.chairs.length >= 6, `${t.id} chairs`)
    for (const c of t.chairs) assert.ok(HEX.test(c), `${t.id} chair`)
    for (const r of ROOMS) for (const k of ['floorA', 'floorB', 'accent'] as const) assert.ok(HEX.test(t.rooms[r][k]), `${t.id}.${r}.${k}`)
  }
})

test('original keeps the colours the office always had', () => {
  assert.equal(ORIGINAL.rooms.dev.floorA, '#b98d5c')
  assert.equal(ORIGINAL.wall, '#d6dae5')
  assert.equal(ORIGINAL.bg, '#141821')
})

test('unknown ids fall back to original, and setTheme switches the current one', () => {
  assert.equal(themeById('nope').id, 'original')
  assert.equal(themeById(null).id, 'original')
  setTheme('night')
  assert.equal(getTheme().id, 'night')
  setTheme('???')
  assert.equal(getTheme().id, 'original')
})

test('the Star Trek, Xmas and Batman themes rename the rooms and dress the crew', () => {
  assert.equal(themeById('tos').uniform, 'tos')
  assert.equal(themeById('tng').uniform, 'tng')
  assert.equal(themeById('xmas').uniform, 'xmas')
  assert.equal(themeById('batman').uniform, 'batman')
  assert.equal(themeById('wallstreet').uniform, 'trader')
  for (const id of ['tos', 'tng', 'xmas', 'batman', 'wallstreet']) for (const r of ROOMS) assert.ok((themeById(id).roomNames?.[r] ?? '').length > 0, `${id}.${r}`)
  assert.equal(ORIGINAL.uniform, undefined)
})
