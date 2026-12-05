// Run with `orca plugin test .` (Node). Desk assignment, looks and idle behaviour of the simulation.
import { assert, test } from 'orca/testing'
import { NavGrid } from './nav'
import { DESKS, HANGOUTS, roomAt } from './rooms'
import { Sim, wantsDesk } from './sim'
import type { AgentInfo } from './sim'
import { LOOKS } from './character'
import type { VisualStatus } from './character'

function info(id: string, status: VisualStatus, deskId = DESKS[0].id): AgentInfo {
  return { id, name: id.toUpperCase(), status, deskId }
}

const solids = DESKS.map((d) => ({ gx: d.gx, gy: d.gy, w: 2, d: 1 }))
const make = (): Sim => new Sim(new NavGrid(solids), DESKS, HANGOUTS)

test('the office has six desks', () => {
  assert.equal(DESKS.length, 6)
  assert.equal(make().deskCount, 6)
})

test('only busy statuses want a desk', () => {
  for (const s of ['working', 'thinking', 'waiting', 'blocked', 'completed', 'failed'] as VisualStatus[]) assert.equal(wantsDesk(s), true)
  for (const s of ['idle', 'celebrating'] as VisualStatus[]) assert.equal(wantsDesk(s), false)
})

test('a working agent appears seated at its desk, an idle one stands elsewhere', () => {
  const sim = make()
  const a = sim.upsert(info('a', 'working', DESKS[2].id))
  assert.ok(a)
  assert.equal(a.mode, 'seated')
  assert.equal(a.gx, DESKS[2].seat.gx)
  const b = sim.upsert(info('b', 'idle', DESKS[3].id))
  assert.ok(b)
  assert.equal(b.mode, 'standing')
})

test('an unknown desk id adds nothing', () => {
  assert.equal(make().upsert(info('a', 'working', 'desk-99')), null)
})

test('new agents get distinct looks while looks last, and setLook swaps instead of duplicating', () => {
  const sim = make()
  for (let i = 0; i < 6; i++) sim.upsert(info(`a${i}`, 'working', DESKS[i].id))
  const ids = [...sim.chars.values()].map((c) => c.lookId)
  assert.equal(new Set(ids).size, 6)
  const first = sim.chars.get('a0')!.lookId
  const second = sim.chars.get('a1')!.lookId
  sim.setLook('a0', second)
  assert.equal(sim.chars.get('a0')!.lookId, second)
  assert.equal(sim.chars.get('a1')!.lookId, first)
  sim.setLook('a0', LOOKS.length + 3) // wraps
  assert.equal(sim.chars.get('a0')!.lookId, 3)
})

test('upsert on an existing id updates it without moving it', () => {
  const sim = make()
  const a = sim.upsert(info('a', 'working'))!
  const again = sim.upsert(info('a', 'waiting'))!
  assert.equal(a, again)
  assert.equal(again.info.status, 'waiting')
  assert.equal(sim.chars.size, 1)
})

test('a seated agent stands up when idle, then walks to a hangout spot', () => {
  const sim = make()
  const a = sim.upsert(info('a', 'working'))!
  sim.setStatus('a', 'idle')
  for (let i = 0; i < 600; i++) sim.update(0.05)
  assert.notEqual(a.mode, 'seated')
  assert.ok(a.spot >= 0, 'holds a hangout spot')
})

test('an idle agent returns to its desk when work starts', () => {
  const sim = make()
  const a = sim.upsert(info('a', 'idle'))!
  sim.setStatus('a', 'working')
  for (let i = 0; i < 800; i++) sim.update(0.05)
  assert.equal(a.mode, 'seated')
  assert.equal(a.spot, -1)
})

test('hangout spots are never shared between agents', () => {
  const sim = make()
  for (let i = 0; i < 6; i++) sim.upsert(info(`a${i}`, 'idle', DESKS[i].id))
  for (let i = 0; i < 400; i++) sim.update(0.05)
  const spots = [...sim.chars.values()].map((c) => c.spot).filter((s) => s >= 0)
  assert.equal(new Set(spots).size, spots.length)
})

test('remove frees the hangout spot', () => {
  const sim = make()
  const a = sim.upsert(info('a', 'idle'))!
  const spot = a.spot
  assert.ok(spot >= 0)
  sim.remove('a')
  const b = sim.upsert(info('b', 'idle', DESKS[1].id))!
  assert.equal(sim.chars.has('a'), false)
  assert.ok(b.spot >= 0)
})

test('an idle agent that prefers a room picks a hangout spot there when one is free', () => {
  const sim = make()
  const a = sim.upsert({ ...info('a', 'idle'), room: 'server' })!
  assert.ok(a.spot >= 0)
  const spot = HANGOUTS[a.spot] ?? null
  assert.ok(spot)
  assert.ok(a.gx >= 0 && a.gx < 6 && a.gy >= 8, 'standing in the server room')
})

function subagent(id: string): AgentInfo {
  return { id, name: 'EXPLORE', tag: 'SUB EXPLORE', status: 'working', deskId: DESKS[0].id, meeting: true }
}

test('a subagent stands in the Meeting room and takes no desk', () => {
  const sim = make()
  const s = sim.upsert(subagent('sub-1'))!
  assert.ok(s)
  assert.equal(roomAt(s.gx, s.gy).id, 'meeting')
  assert.equal(s.mode, 'standing')
  const before = [s.gx, s.gy]
  for (let i = 0; i < 200; i++) sim.update(0.05)
  assert.deepEqual([s.gx, s.gy], before, 'a subagent never walks')
  assert.equal(sim.upsert(info('a', 'working', DESKS[2].id))!.mode, 'seated', 'an agent still gets its desk')
})

test('subagents share the Meeting room spots, and a full room shows no more', () => {
  const sim = make()
  const made: string[] = []
  for (let i = 0; i < 20; i++) {
    const id = `sub-${i}`
    if (sim.upsert(subagent(id))) made.push(id)
  }
  assert.ok(made.length >= 1 && made.length < 20, 'some fit, the rest are not shown')
  const spots = new Set(made.map((id) => `${sim.chars.get(id)!.gx},${sim.chars.get(id)!.gy}`))
  assert.equal(spots.size, made.length, 'no two subagents share a spot')
  sim.remove(made[0])
  assert.ok(sim.upsert(subagent('late')), 'a freed spot is taken again')
})

test('a subagent leaves when removed, and never disturbs the agents', () => {
  const sim = make()
  sim.upsert(subagent('sub-1'))
  const a = sim.upsert(info('a', 'working'))!
  assert.equal(a.mode, 'seated')
  sim.remove('sub-1')
  assert.equal(sim.chars.has('sub-1'), false)
  assert.equal(sim.chars.get('a')!.mode, 'seated')
  sim.clear()
  assert.equal(sim.chars.size, 0)
  assert.ok(sim.upsert(subagent('sub-2')), 'clear frees the Meeting room spots too')
})

test('the Meeting room holds its round, second-row and standing spots, and no more', () => {
  const sim = make()
  const cap = sim.meetingCapacity
  assert.ok(cap >= 12, `room for a dozen or more subagents (has ${cap})`)
  let placed = 0
  for (let i = 0; i < cap + 5; i++) if (sim.upsert(subagent(`sub-${i}`))) placed++
  assert.equal(placed, cap, 'the spots fill up and the rest are not drawn')
  for (const ch of sim.chars.values()) assert.equal(roomAt(ch.gx, ch.gy).id, 'meeting', 'every spot is in the Meeting room')
})
