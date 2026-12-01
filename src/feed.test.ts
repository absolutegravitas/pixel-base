// Run with `orca plugin test .` (Node). Desk assignment by preferred room, display names and re-seating.
import { assert, test } from 'orca/testing'
import { AgentFeed, settingsKeyOf } from './feed'
import type { HostLike, OrcaState } from './feed'

function agent(terminalId: string | null, state: OrcaState = 'working', kind = 'claude'): Record<string, unknown> {
  return { terminalId, title: kind, agent: kind, state, stateStartedAt: 1000 }
}

function hostWith(byWorkspace: Record<string, Array<Record<string, unknown>>>): HostLike {
  const workspaces = Object.keys(byWorkspace).map((name) => ({ id: `id-${name}`, name, kind: 'worktree', branch: null }))
  return {
    host: {
      has: () => true,
      call: async (method: string, params?: unknown) => {
        assert.equal(method, 'agents.list')
        const id = (params as { workspaceId?: string } | undefined)?.workspaceId
        const name = workspaces.find((w) => w.id === id)?.name
        return { agents: name ? byWorkspace[name] : [] }
      }
    },
    on: () => undefined,
    plugin: { request: async () => ({ workspaces }) }
  }
}

const ROOMS = ['dev', 'dev', 'server', 'meeting']

test('agents sit in their preferred room when it has a free desk, else anywhere', async () => {
  const feed = new AgentFeed(hostWith({ alpha: [agent('t1')], beta: [agent('t2')], gamma: [agent('t3')] }), ROOMS)
  feed.preferRoom = (key) => (key === 'beta' ? 'server' : key === 'gamma' ? 'meeting' : null)
  await feed.refresh()
  const desk = (name: string): number => feed.views(2000).find((v) => v.workspaceName === name)!.deskIndex
  assert.equal(ROOMS[desk('beta')], 'server')
  assert.equal(ROOMS[desk('gamma')], 'meeting')
  assert.equal(ROOMS[desk('alpha')], 'dev')
})

test('a full preferred room falls back to the next free desk', async () => {
  const feed = new AgentFeed(hostWith({ a: [agent('t1')], b: [agent('t2')] }), ROOMS)
  feed.preferRoom = () => 'server'
  await feed.refresh()
  const desks = feed.views(2000).map((v) => v.deskIndex)
  assert.equal(new Set(desks).size, 2)
  assert.ok(desks.includes(2))
})

test('changing a preference re-seats the agent', async () => {
  const feed = new AgentFeed(hostWith({ alpha: [agent('t1')] }), ROOMS)
  await feed.refresh()
  assert.equal(ROOMS[feed.views(2000)[0].deskIndex], 'dev')
  feed.preferRoom = () => 'meeting'
  feed.reseat()
  assert.equal(ROOMS[feed.views(2000)[0].deskIndex], 'meeting')
})

test('a new desk layout seats everyone again', async () => {
  const feed = new AgentFeed(hostWith({ alpha: [agent('t1')] }), ROOMS)
  await feed.refresh()
  feed.setDeskRooms(['lounge'])
  assert.equal(feed.views(2000)[0].deskIndex, 0)
})

test('display names replace the workspace name, and duplicates stay distinct', async () => {
  const feed = new AgentFeed(hostWith({ one: [agent('t1')], two: [agent('t2')] }), ROOMS)
  feed.nameFor = () => 'Boss'
  await feed.refresh()
  const names = feed.views(2000).map((v) => v.name)
  assert.deepEqual(names, ['BOSS', 'BOSS 2'])
})

test('settings are keyed by workspace name, else by agent kind', () => {
  assert.equal(settingsKeyOf('repo', 'claude'), 'repo')
  assert.equal(settingsKeyOf('', 'codex'), 'codex')
  assert.equal(settingsKeyOf('', ''), 'agent')
})

test('an agent with no terminal is still listed, so the panel can draw it see-through', async () => {
  const feed = new AgentFeed(hostWith({ alpha: [agent(null)] }), ROOMS)
  await feed.refresh()
  const v = feed.views(2000)[0]
  assert.equal(v.terminalId, null)
})
