// Run with `orca plugin test .` (Node). Scheduling, timing curves and walking for the Wall Street events.
import { assert, test } from 'orca/testing'
import { rng } from './gfx'
import {
  BUBBLE_POP, KINDS, Scheduler, Walker, bubbleLevel, crashLevel, facing, flickerDim, isFreeCell, kindFromName, lighting,
  makeFlicker, nextDelay, pickFreeCell, pickKind, popFlash, routeIn
} from './ambient-wallstreet'

test('events never repeat back to back and every kind turns up', () => {
  const r = rng(1)
  let last = null as ReturnType<typeof pickKind> | null
  const seen = new Set<string>()
  for (let i = 0; i < 200; i++) {
    const k = pickKind(r, last)
    assert.notEqual(k, last)
    seen.add(k)
    last = k
  }
  assert.equal(seen.size, KINDS.length)
})

test('delays are 20..60 s, or a few seconds in fast mode', () => {
  const r = rng(2)
  for (let i = 0; i < 50; i++) {
    const d = nextDelay(r, false)
    assert.equal(d >= 20 && d <= 60, true)
    const f = nextDelay(r, true)
    assert.equal(f >= 3 && f <= 8, true)
  }
})

test('the scheduler starts an event after its wait, then idles until finished', () => {
  const s = new Scheduler(rng(3), true, 'ipo')
  assert.equal(s.update(0.5), null)
  assert.equal(s.update(1), 'ipo')
  assert.equal(s.update(1), null)
  s.finish()
  assert.equal(s.kind, null)
  let started = null as string | null
  for (let i = 0; i < 200 && !started; i++) started = s.update(0.1)
  assert.notEqual(started, null)
  assert.notEqual(started, 'ipo')
  assert.equal(kindFromName('flood'), 'flood')
  assert.equal(kindFromName('nope'), null)
})

test('crash falls fast, holds, and recovers slowly', () => {
  assert.equal(crashLevel(0), 0)
  assert.equal(crashLevel(3), 1)
  assert.equal(crashLevel(10.5) > 0 && crashLevel(10.5) < 1, true)
  assert.equal(crashLevel(14.5), 0)
})

test('the bubble swells, then pops with a white flash', () => {
  assert.equal(bubbleLevel(5), 1)
  assert.equal(bubbleLevel(BUBBLE_POP + 0.1), 0)
  assert.equal(popFlash(BUBBLE_POP - 0.1), 0)
  assert.equal(popFlash(BUBBLE_POP) > 0.99, true)
  assert.equal(popFlash(BUBBLE_POP + 2), 0)
  assert.equal(lighting('bubble', 5, []).boardGreen > 0, true)
  assert.equal(lighting('crash', 3, []).boardRed > 0, true)
  assert.equal(lighting(null, 3, []).red, 0)
})

test('flicker pulses are ordered and finish inside the span', () => {
  const p = makeFlicker(rng(4), 3.2)
  assert.equal(p.length > 0, true)
  for (let i = 0; i < p.length; i++) {
    assert.equal(p[i].t1 > p[i].t0 && p[i].t1 <= 3.2 + 1e-9, true)
    if (i) assert.equal(p[i].t0 >= p[i - 1].t1, true)
  }
  assert.equal(flickerDim(p, (p[0].t0 + p[0].t1) / 2) > 0, true)
  assert.equal(flickerDim(p, 0), 0)
})

test('crowd cells are free of desks and routes stay in the aisles', () => {
  assert.equal(isFreeCell(2.5, 3.0), false) // inside the first desk
  assert.equal(isFreeCell(4.15, 3.0), true) // the aisle
  const r = rng(5)
  const taken: Array<{ gx: number; gy: number }> = []
  for (let i = 0; i < 40; i++) {
    const c = pickFreeCell(r, taken, 0.5)
    assert.equal(isFreeCell(c.gx, c.gy), true)
    taken.push(c)
    const route = routeIn(9, c)
    for (const q of route.slice(2)) assert.equal(isFreeCell(q.gx, q.gy), true)
  }
})

test('a walker follows its path at a steady speed and stops at the end', () => {
  const w = new Walker([{ gx: 0, gy: 0 }, { gx: 3, gy: 0 }, { gx: 3, gy: 4 }], 2)
  assert.equal(w.step(1), true)
  assert.equal(w.gx, 2)
  assert.equal(w.step(1), true)
  assert.equal(w.gx, 3)
  assert.equal(w.gy, 1)
  assert.equal(w.step(1), true)
  assert.equal(w.gy, 3)
  assert.equal(w.step(2), false)
  assert.equal(w.done, true)
  assert.equal(w.gy, 4)
  assert.equal(facing(0, 1).view, 'front')
  assert.equal(facing(0, -1).view, 'back')
})
