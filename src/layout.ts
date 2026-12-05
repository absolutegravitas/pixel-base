// Desk layouts as data: presets plus import / export of a JSON layout. Rooms and furniture stay as
// they are; the layout says where the desks (and their chairs) stand.

import { GRID_H, GRID_W, STANDARD_DESKS, setDesks } from './rooms'
import type { DeskSpec } from './rooms'

export const MAX_DESKS = 24

export interface LayoutSpec {
  name: string
  desks: DeskSpec[]
}

const MEETING_ROW: DeskSpec[] = [12.6, 14.9, 17.2].map((gx) => ({ gx, gy: 6.6 }))
const SERVER_DESK: DeskSpec = { gx: 3.0, gy: 12.4 }
/** The science bay (x 20–30): three rows of three, with aisles between them and the door gaps kept clear. */
const BAY_DESKS: DeskSpec[] = [3.0, 6.0, 9.0].flatMap((gy) => [21.0, 24.2, 27.4].map((gx) => ({ gx, gy })))
const FULL_DESKS: DeskSpec[] = [...STANDARD_DESKS, SERVER_DESK, ...MEETING_ROW]

export const PRESETS: Array<{ id: string; label: string; spec: LayoutSpec }> = [
  { id: 'standard', label: 'Standard (6 desks)', spec: { name: 'Standard', desks: STANDARD_DESKS } },
  { id: 'server', label: 'Plus server desk (7)', spec: { name: 'Plus server desk', desks: [...STANDARD_DESKS, SERVER_DESK] } },
  { id: 'full', label: 'Full office (10)', spec: { name: 'Full office', desks: FULL_DESKS } },
  { id: 'large', label: 'Large office (19)', spec: { name: 'Large office', desks: [...FULL_DESKS, ...BAY_DESKS] } }
]

function overlap(a: DeskSpec, b: DeskSpec): boolean {
  // Desks are 2 x 1 tiles; the chair behind one needs the strip above it.
  return Math.abs(a.gx - b.gx) < 2.0 && Math.abs(a.gy - b.gy) < 1.9
}

/** Checks untrusted JSON. Returns the layout, or why it was refused. */
export function parseLayout(input: unknown): { ok: true; layout: LayoutSpec } | { ok: false; error: string } {
  const raw = (input ?? {}) as { name?: unknown; desks?: unknown }
  if (!Array.isArray(raw.desks)) return { ok: false, error: 'Expected {"desks": [{"gx": n, "gy": n}, …]}' }
  if (raw.desks.length < 1) return { ok: false, error: 'A layout needs at least one desk' }
  if (raw.desks.length > MAX_DESKS) return { ok: false, error: `At most ${MAX_DESKS} desks` }
  const desks: DeskSpec[] = []
  for (const [i, d] of raw.desks.entries()) {
    const { gx, gy } = (d ?? {}) as { gx?: unknown; gy?: unknown }
    if (typeof gx !== 'number' || typeof gy !== 'number' || !Number.isFinite(gx) || !Number.isFinite(gy)) return { ok: false, error: `Desk ${i + 1}: gx and gy must be numbers` }
    if (gx < 0.5 || gx > GRID_W - 2.5 || gy < 1.5 || gy > GRID_H - 1.5) return { ok: false, error: `Desk ${i + 1}: outside the office (gx 0.5–${GRID_W - 2.5}, gy 1.5–${GRID_H - 1.5})` }
    const spec = { gx: Math.round(gx * 10) / 10, gy: Math.round(gy * 10) / 10 }
    if (desks.some((o) => overlap(o, spec))) return { ok: false, error: `Desk ${i + 1} overlaps another desk` }
    desks.push(spec)
  }
  const name = typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim().slice(0, 40) : 'Custom'
  return { ok: true, layout: { name, desks } }
}

export function exportLayout(desks: DeskSpec[], name = 'Custom'): string {
  return JSON.stringify({ name, desks: desks.map((d) => ({ gx: d.gx, gy: d.gy })) }, null, 2)
}

/** Layout setting: a preset id, or a custom layout object. */
export type LayoutChoice = string | LayoutSpec

export function resolveLayout(choice: LayoutChoice | null | undefined): { id: string; spec: LayoutSpec } {
  if (typeof choice === 'string') {
    const p = PRESETS.find((x) => x.id === choice)
    if (p) return { id: p.id, spec: p.spec }
  } else if (choice) {
    const parsed = parseLayout(choice)
    if (parsed.ok) return { id: 'custom', spec: parsed.layout }
  }
  return { id: PRESETS[0].id, spec: PRESETS[0].spec }
}

/** Puts the layout into effect (the desks every other module reads). Returns the id used. */
export function applyLayout(choice: LayoutChoice | null | undefined): string {
  const r = resolveLayout(choice)
  setDesks(r.spec.desks)
  return r.id
}
