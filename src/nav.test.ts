// Run with `orca plugin test .` (Node). Walkable grid and A* path finding.
import { assert, test } from 'orca/testing'
import { CELL, NavGrid } from './nav'
import { GRID_H, GRID_W } from './rooms'

test('an empty office is walkable except the border', () => {
  const nav = new NavGrid([])
  assert.equal(nav.isFreeAt(10, 7), true)
  assert.equal(nav.isFreeAt(0.1, 0.1), false)
  assert.equal(nav.isFreeAt(GRID_W - 0.1, GRID_H - 0.1), false)
})

test('a solid footprint blocks the cells it covers and leaves the next ones free', () => {
  const nav = new NavGrid([{ gx: 5, gy: 5, w: 2, d: 1 }])
  assert.equal(nav.isFreeAt(6, 5.5), false)
  assert.equal(nav.isFreeAt(4.5, 5.5), true) // just beside it
  assert.equal(nav.isFreeAt(6, 7), true)
})

test('findPath returns cell centres ending at the goal cell, excluding the start', () => {
  const nav = new NavGrid([])
  const path = nav.findPath({ gx: 2.25, gy: 2.25 }, { gx: 6.25, gy: 2.25 })
  assert.ok(path && path.length === 8)
  const last = path[path.length - 1]
  assert.equal(nav.cellX(last.gx), nav.cellX(6.25))
  assert.equal(nav.cellY(last.gy), nav.cellY(2.25))
})

test('the same start and goal cell give an empty path', () => {
  const nav = new NavGrid([])
  assert.deepEqual(nav.findPath({ gx: 3.1, gy: 3.1 }, { gx: 3.2, gy: 3.2 }), [])
})

test('a path goes around a wall and never steps on a blocked cell', () => {
  // A wall across the office with a gap at the bottom.
  const nav = new NavGrid([{ gx: 9.5, gy: 0, w: 1, d: 11 }])
  const path = nav.findPath({ gx: 3, gy: 3 }, { gx: 15, gy: 3 })
  assert.ok(path && path.length > 0)
  for (const p of path) assert.equal(nav.isFreeAt(p.gx, p.gy), true)
  assert.ok(path.some((p) => p.gy > 11), 'the route uses the gap')
})

test('no path when the goal is walled in completely', () => {
  const nav = new NavGrid([
    { gx: 9, gy: 0, w: 1, d: GRID_H },
    { gx: 10, gy: 0, w: 0.2, d: GRID_H }
  ])
  // nearestFree moves the goal to a free cell, but the other side stays unreachable.
  assert.equal(nav.findPath({ gx: 3, gy: 3 }, { gx: 15, gy: 3 }), null)
})

test('avoid positions are treated as blocked for one search', () => {
  const nav = new NavGrid([])
  const direct = nav.findPath({ gx: 2.25, gy: 5.25 }, { gx: 8.25, gy: 5.25 }) ?? []
  const mid = direct[Math.floor(direct.length / 2)]
  const around = nav.findPath({ gx: 2.25, gy: 5.25 }, { gx: 8.25, gy: 5.25 }, [mid]) ?? []
  assert.ok(around.length >= direct.length)
  assert.ok(!around.some((p) => p.gx === mid.gx && p.gy === mid.gy))
})

test('nearestFree finds the closest free centre', () => {
  const nav = new NavGrid([{ gx: 5, gy: 5, w: 2, d: 2 }])
  const p = nav.nearestFree(6, 6)
  assert.ok(p && nav.isFreeAt(p.gx, p.gy))
  assert.ok(Math.hypot(p.gx - 6, p.gy - 6) < 2 + CELL)
})
