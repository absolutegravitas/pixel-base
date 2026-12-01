// Run with `orca plugin test .` (Node). The Star Trek ambient: scheduler and event state machines (no DOM).
import { assert, test } from 'orca/testing'
import { Director, EVENT_KINDS, FightEv, HAIL_LEN, HailEv, TransportEv, TribbleEv, cutPoint, mulberry, pickEvent, trekAmbient, walkTo } from './ambient-trek'
import type { Ev, EventKind } from './ambient-trek'
import type { Cutaway } from './cutaway'

const SECOND = 1 / 20

function run(ev: Ev, limit = 120): number {
  let t = 0
  while (!ev.done && t < limit) {
    ev.update(SECOND, false)
    t += SECOND
    for (const a of ev.actors) {
      assert.ok(Number.isFinite(a.gx) && Number.isFinite(a.gy), `${a.id} has a position`)
      assert.ok(a.vis >= -0.001 && a.vis <= 1.001, `${a.id} visibility ${a.vis}`)
    }
  }
  return t
}

test('the director waits, fires one event at a time, then waits again', () => {
  const d = new Director('tos', mulberry(1))
  let t = 0
  let first = -1
  const starts: number[] = []
  while (t < 600) {
    const k = d.update(1)
    t += 1
    if (k) {
      if (first < 0) first = t
      starts.push(t)
      assert.ok(EVENT_KINDS.includes(k))
      assert.equal(d.busy, true)
      // while busy it never fires again, however long the event runs
      for (let i = 0; i < 200; i++) assert.equal(d.update(1), null)
      t += 200
      d.finished()
    }
  }
  assert.ok(first >= 8 && first <= 23, `first event at ${first}`)
  assert.ok(starts.length >= 3)
})

test('gaps are 20 to 60 s normally and a few seconds in fast mode', () => {
  for (const [fast, lo, hi] of [[false, 20, 60], [true, 3, 7]] as const) {
    const d = new Director('tng', mulberry(5), { fast })
    let t = 0
    let last = -1
    for (let n = 0; n < 12; n++) {
      let k = null
      while (!k) {
        k = d.update(0.5)
        t += 0.5
      }
      d.finished()
      if (last >= 0) assert.ok(t - last >= lo - 0.6 && t - last <= hi + 0.6, `${fast} gap ${t - last}`)
      last = t
    }
  }
})

test('?event forces the first event and the same kind never runs twice in a row', () => {
  const d = new Director('tos', mulberry(3), { fast: true, force: 'hail' })
  let k = null
  while (!k) k = d.update(0.1)
  assert.equal(k, 'hail')
  d.finished()
  let prev: EventKind = 'hail'
  for (let i = 0; i < 40; i++) {
    let n = null
    while (!n) n = d.update(1)
    assert.notEqual(n, prev)
    prev = n
    d.finished()
  }
})

test('tribbles are a TOS regular and a TNG rarity', () => {
  const count = (era: 'tos' | 'tng'): number => {
    const r = mulberry(9)
    let n = 0
    for (let i = 0; i < 2000; i++) if (pickEvent(era, r) === 'tribbles') n++
    return n
  }
  assert.ok(count('tos') > 400)
  assert.ok(count('tng') < 150)
})

test('transporter visitors beam in, wander near the pad and beam out', () => {
  for (const place of ['pantry', 'bridge'] as const) {
    const ev = new TransportEv(mulberry(4), 'tng', place)
    assert.ok(ev.actors.length >= 1)
    for (const a of ev.actors) assert.equal(a.vis, 0)
    let sawFull = false
    let t = 0
    while (!ev.done && t < 60) {
      ev.update(SECOND, false)
      t += SECOND
      for (const a of ev.actors) if (a.vis > 0.99) sawFull = true
    }
    assert.ok(sawFull)
    assert.ok(ev.done)
    for (const a of ev.actors) assert.equal(a.vis, 0)
  }
})

test('the hail runs its length and the alert pulses only early on', () => {
  const ev = new HailEv(mulberry(2), 'tos')
  assert.equal(ev.alien, 'klingon')
  let peak = 0
  let late = 0
  while (!ev.done) {
    ev.update(SECOND, false)
    peak = Math.max(peak, ev.alert())
    if (ev.t > 7) late = Math.max(late, ev.alert())
  }
  assert.ok(peak > 0.9)
  assert.equal(late, 0)
  assert.ok(ev.t >= HAIL_LEN)
  assert.equal(new HailEv(mulberry(2), 'tng').alien === 'romulan' || new HailEv(mulberry(7), 'tng').alien === 'romulan', true)
})

test('tribbles multiply, roam inside the deck and all leave again', () => {
  const ev = new TribbleEv(mulberry(6), 'cameo')
  const start = ev.actors.length
  let max = start
  let t = 0
  while (!ev.done && t < 60) {
    ev.update(SECOND, false)
    t += SECOND
    max = Math.max(max, ev.actors.length)
    for (const a of ev.actors) {
      assert.ok(a.gx > -1 && a.gx < 21 && a.gy > -1 && a.gy < 15, `${a.id} wandered off to ${a.gx},${a.gy}`)
    }
  }
  assert.ok(max > start)
  assert.ok(ev.done)
  assert.equal(ev.actors.length, 0)
})

test('a tribble flood pours out of an engineering rack, then goes', () => {
  const ev = new TribbleEv(mulberry(8), 'flood')
  let max = 0
  let t = 0
  while (!ev.done && t < 60) {
    ev.update(SECOND, false)
    t += SECOND
    max = Math.max(max, ev.actors.length)
  }
  assert.ok(max >= 20, `flood size ${max}`)
  assert.ok(ev.done)
})

test('phaser fight: redshirts always fall first, foes lose, everyone leaves', () => {
  for (const era of ['tos', 'tng'] as const) {
    for (let seed = 1; seed <= 12; seed++) {
      const ev = new FightEv(mulberry(seed * 31), era, seed % 2 ? 'lounge' : 'meeting')
      const t = run(ev, 90)
      assert.ok(ev.done, `seed ${seed} finished (${t}s)`)
      assert.ok(t < 45, `seed ${seed} took ${t}s`)
      const redIds = ev.redshirts.map((a) => a.id)
      const foeIds = ev.foes.map((a) => a.id)
      const lastRed = Math.max(...redIds.map((id) => ev.fallen.indexOf(id)))
      const firstFoe = Math.min(...foeIds.map((id) => ev.fallen.indexOf(id)))
      assert.ok(lastRed >= 0 && firstFoe >= 0, 'all of them fell')
      assert.ok(lastRed < firstFoe, `seed ${seed}: redshirts fell first`)
      assert.equal(ev.fallen.includes(ev.officer.id), false)
      for (const a of ev.actors) assert.equal(a.vis, 0)
    }
  }
})

test('cut-view positions stay inside a room span and follow the grid', () => {
  const pts = (xs: number[], y: number) => xs.map((x) => ({ x, y }))
  const cw = {
    anchors: { dev: pts([300, 310, 320, 330], 200), meeting: pts([200, 210, 220], 250), server: pts([100, 110, 130], 300), lounge: pts([140, 150, 160], 250), pantry: pts([90, 95, 140, 145], 300) },
    plates: {},
    scale: 0.5
  } as unknown as Cutaway
  const a = cutPoint(1, 4, cw)
  const b = cutPoint(10, 4, cw)
  assert.ok(b.x > a.x)
  assert.ok(Math.abs(a.y - 200) < 10)
  const p0 = cutPoint(16.5, 10, cw)
  const p1 = cutPoint(19.5, 10, cw)
  assert.ok(p0.x > 100 && p1.x < 200 && p1.x > p0.x) // pantry maps to the transporter end of engineering
})

test('walkTo arrives exactly and faces the way it goes', () => {
  const ev = new TransportEv(mulberry(1), 'tos', 'pantry')
  const a = ev.actors[0]
  a.gx = 0
  a.gy = 0
  let n = 0
  while (!walkTo(a, 3, 0, 1, 0.1) && n++ < 100);
  assert.ok(Math.abs(a.gx - 3) < 1e-6)
  assert.equal(a.flip, false)
  a.gx = 3
  a.gy = 0
  while (!walkTo(a, 0, 0, 1, 0.1) && n++ < 200);
  assert.equal(a.flip, true)
})

test('the ambient yields no actors until an event starts, and never throws without a canvas', () => {
  const amb = trekAmbient('tos')
  const env = { width: 100, height: 100, minX: 0, minY: 0, cut: false, cutaway: null, now: 0 }
  assert.deepEqual(amb.actors(), [])
  for (let i = 0; i < 20 * 120; i++) amb.update(SECOND, env)
  for (const a of amb.actors()) assert.ok(a.id.startsWith('trek-'))
})
