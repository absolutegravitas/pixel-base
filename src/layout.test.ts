// Run with `orca plugin test .` (Node). Desk layouts: presets, validation, import / export.
import { assert, test } from 'orca/testing'
import { MAX_DESKS, PRESETS, applyLayout, exportLayout, parseLayout, resolveLayout } from './layout'
import { DESKS, GRID_W, MAIN_W, ROOMS, STANDARD_DESKS, roomAt } from './rooms'

test('presets: 6, 7, 10 and 19 desks, all valid and never overlapping', () => {
  assert.deepEqual(PRESETS.map((p) => p.spec.desks.length), [6, 7, 10, 19])
  for (const p of PRESETS) assert.equal(parseLayout(p.spec).ok, true, p.id)
})

test('the large office seats nine more in the science bay', () => {
  assert.equal(applyLayout('large'), 'large')
  assert.equal(DESKS.length, 19)
  assert.deepEqual(DESKS.slice(10).map((d) => d.roomId), Array(9).fill('bay'))
  assert.equal(DESKS[18].id, 'desk-19')
  applyLayout('standard')
})

test('applyLayout fills DESKS in place, numbers them and puts each desk in a room', () => {
  const same = DESKS
  assert.equal(applyLayout('full'), 'full')
  assert.equal(DESKS, same)
  assert.equal(DESKS.length, 10)
  assert.equal(DESKS[0].id, 'desk-01')
  assert.equal(DESKS[9].id, 'desk-10')
  assert.equal(DESKS[6].roomId, 'server')
  assert.equal(DESKS[7].roomId, 'meeting')
  applyLayout('standard')
  assert.equal(DESKS.length, 6)
  assert.equal(DESKS[0].roomId, 'dev')
})

test('an unknown or broken choice falls back to the standard layout', () => {
  assert.equal(resolveLayout('nope').id, 'standard')
  assert.equal(resolveLayout({ name: 'x', desks: [] }).id, 'standard')
  assert.equal(resolveLayout(null).id, 'standard')
})

test('a custom layout round-trips through export and import', () => {
  const text = exportLayout(STANDARD_DESKS.slice(0, 2), 'Mine')
  const parsed = parseLayout(JSON.parse(text))
  assert.ok(parsed.ok)
  assert.equal(parsed.layout.name, 'Mine')
  assert.deepEqual(parsed.layout.desks, STANDARD_DESKS.slice(0, 2))
  assert.equal(resolveLayout(parsed.layout).id, 'custom')
})

test('import refuses bad shapes with a reason', () => {
  const bad = (input: unknown): string => {
    const r = parseLayout(input)
    assert.equal(r.ok, false)
    return r.ok ? '' : r.error
  }
  assert.match(bad({}), /desks/)
  assert.match(bad({ desks: [{ gx: 'a', gy: 1 }] }), /numbers/)
  assert.match(bad({ desks: [{ gx: 99, gy: 5 }] }), /outside/)
  assert.match(bad({ desks: [{ gx: 2, gy: 3 }, { gx: 2.5, gy: 3.2 }] }), /overlaps/)
  assert.match(bad({ desks: Array.from({ length: MAX_DESKS + 1 }, (_, i) => ({ gx: 1 + (i % 8) * 2, gy: 2 + Math.floor(i / 8) * 2.5 })) }), /At most/)
})

test('the science bay is the east wing beyond the original office, and the grid covers it', () => {
  assert.equal(MAIN_W, 20)
  assert.equal(GRID_W, 30)
  assert.equal(roomAt(19.5, 4).id, 'meeting')
  assert.equal(roomAt(25, 4).id, 'bay')
  assert.equal(roomAt(25, 12).id, 'bay')
  assert.equal(ROOMS.find((r) => r.id === 'bay')?.x1, GRID_W)
})
