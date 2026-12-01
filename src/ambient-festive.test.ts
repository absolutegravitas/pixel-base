// Run with `orca plugin test .` (Node). The scheduler and event timelines run without a canvas.
import { assert, test } from 'orca/testing'
import { EVENT_NAMES, Scheduler, Sparks, along, captionAt, eventDelay, lightningState, makeEvent, pickEvent } from './ambient-festive'
import type { AmbientEnv } from './ambient'

function lcg(seed: number): () => number {
  let s = seed
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296
    return s / 4294967296
  }
}

const env = (cut: boolean): AmbientEnv => ({ width: 544, height: 400, minX: -272, minY: -40, cut, cutaway: null, now: 0 })

test('delays stay in the 20-60 s window (4-9 s in fast mode)', () => {
  const r = lcg(1)
  for (let i = 0; i < 200; i++) {
    const d = eventDelay(r, false)
    assert.ok(d >= 20 && d <= 60)
    const f = eventDelay(r, true)
    assert.ok(f >= 4 && f <= 9)
  }
})

test('pickEvent never repeats the last event and only picks known names', () => {
  const r = lcg(2)
  for (const mode of ['xmas', 'batman'] as const) {
    let last: string | null = null
    for (let i = 0; i < 100; i++) {
      const n = pickEvent(r, mode, last)
      assert.ok(EVENT_NAMES[mode].includes(n))
      assert.notEqual(n, last)
      last = n
    }
  }
})

test('the scheduler fires a forced event first, then on its own schedule', () => {
  const s = new Scheduler('batman', lcg(3), false, 'joker')
  assert.equal(s.tick(1), null)
  assert.equal(s.tick(1), 'joker')
  let fired = 0
  for (let t = 0; t < 130; t++) if (s.tick(1)) fired++
  assert.ok(fired >= 2 && fired <= 6)
  assert.equal(new Scheduler('xmas', lcg(4), true, 'nonsense').tick(0.1), null)
})

test('lightning flickers, flashes with a bolt, then calms', () => {
  assert.equal(lightningState(0).dark, 0)
  assert.ok(lightningState(0.35).dark > 0)
  const f = lightningState(1.25)
  assert.ok(f.flash > 0.5 && f.bolt)
  const end = lightningState(2.9)
  assert.equal(end.flash, 0)
  assert.equal(end.dark, 0)
})

test('captions cycle', () => {
  assert.equal(captionAt(0.5, 1, 1, ['A', 'B']), null)
  assert.equal(captionAt(1.2, 1, 1, ['A', 'B']), 'A')
  assert.equal(captionAt(2.2, 1, 1, ['A', 'B']), 'B')
  assert.equal(captionAt(3.2, 1, 1, ['A', 'B']), 'A')
})

test('the walkway runs left to right in both views', () => {
  for (const cut of [false, true]) {
    const a = along(env(cut), 0.1, 0)
    const b = along(env(cut), 0.5, 0)
    assert.ok(Number.isFinite(a.x) && Number.isFinite(b.y))
    assert.ok(a.gx < b.gx)
  }
})

test('every event runs to its end in both views with non-agent actors only', () => {
  const names = [...EVENT_NAMES.xmas, ...EVENT_NAMES.batman]
  for (const cut of [false, true]) {
    for (const name of names) {
      const sparks = new Sparks()
      const ev = makeEvent(name, lcg(9), sparks)
      assert.ok(ev, name)
      if (!ev) continue
      const seen = new Set<string>()
      for (let t = 0; t < ev.dur + 1; t += 0.05) {
        ev.update(0.05, env(cut), { rand: lcg(5), sparks })
        sparks.update(0.05)
        for (const a of ev.actors?.() ?? []) {
          assert.ok(a.id.startsWith('fx-'), `${name}: ${a.id}`)
          assert.ok(Number.isFinite(a.gx) && Number.isFinite(a.x) && a.scale > 0)
          seen.add(a.id)
        }
      }
      assert.ok(ev.t >= ev.dur, name)
      assert.ok(sparks.items.length < 400)
    }
  }
})

test('visitors exist for the person events', () => {
  for (const name of ['elves', 'santa', 'grinch', 'joker', 'signal']) {
    const ev = makeEvent(name, lcg(7))
    assert.ok(ev)
    if (!ev) continue
    let any = false
    for (let t = 0; t < ev.dur; t += 0.05) {
      ev.update(0.05, env(false), { rand: lcg(1), sparks: new Sparks() })
      if ((ev.actors?.() ?? []).length) any = true
    }
    assert.ok(any, name)
  }
})
