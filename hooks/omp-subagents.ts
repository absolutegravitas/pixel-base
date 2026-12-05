// Mirrors OMP subagent starts and ends into ~/.orca/pixel-base/subagents.jsonl, in the same format as the
// Claude Code hook (subagent-hook.py), so Pixel Base can draw OMP subagents as crew. Writes ids, the agent
// type and times only: never prompts, descriptions or output. Does nothing outside an Orca terminal.

import { appendFileSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'

const LOG = join(homedir(), '.orca', 'pixel-base', 'subagents.jsonl')
const MAX_BYTES = 256 * 1024

type Ev = Record<string, unknown>

function str(v: unknown): string {
  return typeof v === 'string' ? v : ''
}

function write(event: 'SubagentStart' | 'SubagentStop', id: string, agentType: string, pane: string): void {
  try {
    mkdirSync(dirname(LOG), { recursive: true })
    const size = statSync(LOG, { throwIfNoEntry: false })?.size ?? 0
    if (size > MAX_BYTES) {
      const lines = readFileSync(LOG, 'utf8').split('\n').filter(Boolean).slice(-200)
      writeFileSync(LOG, lines.join('\n') + '\n')
    }
    const rec = { event, ts: Date.now(), session: '', agent_id: `omp-${id}`, agent_type: agentType, pane }
    appendFileSync(LOG, JSON.stringify(rec) + '\n')
  } catch {
    // The status line must never break a run.
  }
}

export default function (pi: {
  on?: (name: string, handler: (event: unknown) => void) => void
  events?: { on?: (name: string, handler: (event: unknown) => void) => void }
}): void {
  const pane = process.env.ORCA_PANE_KEY ?? ''
  if (!pane) return
  const open = new Map<string, string>() // subagent id -> type, for the ones started and not yet ended

  const start = (id: string, agentType: string): void => {
    if (!id || open.has(id)) return
    open.set(id, agentType)
    write('SubagentStart', id, agentType, pane)
  }
  const end = (id: string): void => {
    if (!id || !open.has(id)) return
    const agentType = open.get(id) ?? 'subagent'
    open.delete(id)
    write('SubagentStop', id, agentType, pane)
  }
  const idOf = (e: Ev): string => str(e.id) || str(e.runId)
  const typeOf = (e: Ev): string => str(e.agent) || 'subagent'

  const bus = pi.events
  bus?.on?.('task:subagent:lifecycle', (raw) => {
    const e = (raw ?? {}) as Ev
    const status = str(e.status)
    if (status === 'started') start(idOf(e), typeOf(e))
    else if (status === 'completed' || status === 'failed' || status === 'aborted') end(idOf(e))
  })
  bus?.on?.('subagent:async-started', (raw) => start(idOf((raw ?? {}) as Ev), typeOf((raw ?? {}) as Ev)))
  bus?.on?.('subagent:async-complete', (raw) => end(idOf((raw ?? {}) as Ev)))
  bus?.on?.('subagent:process-terminal', (raw) => end(idOf((raw ?? {}) as Ev)))

  pi.on?.('session_shutdown', () => {
    for (const id of [...open.keys()]) end(id)
  })
}
