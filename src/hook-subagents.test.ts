// Run with `orca plugin test .`. Reads the Claude Code subagent hook's log (see subagent-hook.py).
import { assert, test } from 'orca/testing'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { hookSubagents } from './worker'

function log(lines: unknown[]): string {
  const dir = mkdtempSync(join(tmpdir(), 'pixel-base-hook-'))
  const path = join(dir, 'subagents.jsonl')
  writeFileSync(path, lines.map((l) => JSON.stringify(l)).join('\n') + '\n')
  return path
}

test('a start adds a subagent to its pane, a stop removes it', () => {
  const now = 1_000_000
  const path = log([
    { event: 'SubagentStart', ts: now - 5000, pane: 'tab:leaf', agent_id: 'a1', agent_type: 'Explore' },
    { event: 'SubagentStart', ts: now - 4000, pane: 'tab:leaf', agent_id: 'a2', agent_type: 'general-purpose' },
    { event: 'SubagentStop', ts: now - 3000, pane: 'tab:leaf', agent_id: 'a1', agent_type: 'Explore' }
  ])
  const subs = hookSubagents(now, path)
  assert.equal(subs.length, 1)
  assert.equal(subs[0].key, 'tab:leaf')
  assert.equal(subs[0].type, 'general-purpose')
})

test('events without a pane, an id or a time are ignored, and a stale start is dropped', () => {
  const now = 10 * 60 * 60 * 1000
  const path = log([
    { event: 'SubagentStart', ts: now - 1000, pane: '', agent_id: 'x', agent_type: 'Explore' },
    { event: 'SubagentStart', ts: now - 1000, pane: 'p', agent_id: '', agent_type: 'Explore' },
    { event: 'SubagentStart', ts: 0, pane: 'p', agent_id: 'y', agent_type: 'Explore' },
    { event: 'SubagentStart', ts: now - 2 * 60 * 60 * 1000, pane: 'p', agent_id: 'old', agent_type: 'Explore' },
    { event: 'SubagentStart', ts: now - 1000, pane: 'p', agent_id: 'ok', agent_type: 'bad type!' }
  ])
  const subs = hookSubagents(now, path)
  assert.equal(subs.length, 1)
  assert.equal(subs[0].type, 'subagent')
})

test('subagents are keyed by the run key of their pane, and an unmapped pane is dropped', () => {
  const now = 1_000_000
  const path = log([
    { event: 'SubagentStart', ts: now - 2000, pane: 'tab:leaf', agent_id: 'a1', agent_type: 'Explore' },
    { event: 'SubagentStart', ts: now - 2000, pane: 'other:leaf', agent_id: 'a2', agent_type: 'Explore' }
  ])
  const subs = hookSubagents(now, path, (pane) => (pane === 'tab:leaf' ? 'term_1' : ''))
  assert.equal(subs.length, 1)
  assert.equal(subs[0].key, 'term_1')
})

test('a missing log gives no subagents', () => {
  assert.deepEqual(hookSubagents(1000, join(tmpdir(), 'pixel-base-no-such-log', 'subagents.jsonl')), [])
})
