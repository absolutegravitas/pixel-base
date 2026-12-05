// Subagents: Claude Code's own helpers (its Task or Agent tool) that an agent is running right now.
// The worker reports them from Orca's tool hook (type and start time only). Each one becomes a
// character in the Meeting room while it runs, next to the agent that started it, and leaves when
// its call finishes. They are not agents: they never appear in the Agents dock and cannot be selected.

export interface SubagentInfo {
  /** The terminal of the agent that started it. */
  key: string
  /** Stable for the life of the subagent (a hash of Claude's call id, from the worker). */
  id: string
  /** Claude's subagent type, e.g. "Explore". */
  type: string
  startedAt: number
}

const PREFIX = 'sub:'

/** The simulation id of a subagent's character. */
export function subagentCharId(key: string, id: string): string {
  return `${PREFIX}${key}:${id}`
}

export function isSubagentId(id: string): boolean {
  return id.startsWith(PREFIX)
}

/**
 * The tag under a subagent: "ENS EXPLORE" in the Star Trek themes, where it is one of the crew (an ensign,
 * the junior rank), otherwise "SUB EXPLORE". `uniform` is the current theme's uniform, if it has one.
 */
export function subagentTag(label: string, uniform: string | undefined): string {
  return `${uniform === 'tos' || uniform === 'tng' ? 'ENS' : 'SUB'} ${label}`
}

/** The name on the subagent's tag: its type, upper case, at most nine letters ("EXPLORE"). */
export function subagentLabel(type: string): string {
  return type.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 9) || 'SUB'
}

/** Reads the worker's list defensively: anything malformed is dropped rather than drawn. */
export function parseSubagents(raw: unknown): SubagentInfo[] {
  if (!Array.isArray(raw)) return []
  const out: SubagentInfo[] = []
  for (const r of raw.slice(0, 40) as Array<Partial<SubagentInfo>>) {
    if (!r || typeof r.key !== 'string' || !r.key || typeof r.id !== 'string' || !r.id) continue
    out.push({
      key: r.key.slice(0, 200),
      id: r.id.slice(0, 40),
      type: typeof r.type === 'string' && r.type ? r.type.slice(0, 32) : 'subagent',
      startedAt: typeof r.startedAt === 'number' && Number.isFinite(r.startedAt) && r.startedAt >= 0 ? r.startedAt : 0
    })
  }
  return out
}
