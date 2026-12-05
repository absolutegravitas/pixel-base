// Panel settings, kept in the plugin's own storage (`window.orca.storage`) with localStorage and then
// memory as fallbacks (a plain browser preview has no Orca). Reads are cached, writes are best effort.

import type { LayoutChoice } from './layout'

export type RoomPref = 'dev' | 'meeting' | 'server' | 'lounge' | 'pantry' | 'bay' | 'medbay' | 'holodeck' | 'shuttle'

export interface Settings {
  theme: string
  layout: LayoutChoice
  /** Idle crew: wandering stand-ins shown only when no agent runs. Off by default. */
  crew: boolean
  chimes: boolean
  radio: boolean
  /** Display name per workspace (or agent kind) key. */
  names: Record<string, string>
  /** Preferred room per workspace (or agent kind) key. */
  rooms: Record<string, RoomPref>
  /** User-added looks (validated again on load). */
  looks: unknown[]
}

export const DEFAULTS: Settings = { theme: 'original', layout: 'standard', crew: false, chimes: false, radio: false, names: {}, rooms: {}, looks: [] }

const KEY = 'pixelbase.settings'

interface OrcaStorage {
  get(key: string): Promise<unknown>
  set(key: string, value: unknown): Promise<void>
}

function orcaStorage(): OrcaStorage | null {
  const s = (globalThis as { orca?: { storage?: OrcaStorage } }).orca?.storage
  return s && typeof s.get === 'function' && typeof s.set === 'function' ? s : null
}

let cache: Settings = clone(DEFAULTS)
let memory: string | null = null

function clone(s: Settings): Settings {
  return JSON.parse(JSON.stringify(s)) as Settings
}

/** Only known keys of the right type survive; everything else falls back to the default. */
export function sanitize(input: unknown): Settings {
  const r = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>
  const out = clone(DEFAULTS)
  if (typeof r.theme === 'string') out.theme = r.theme.slice(0, 32)
  if (typeof r.layout === 'string') out.layout = r.layout.slice(0, 32)
  else if (r.layout && typeof r.layout === 'object') out.layout = r.layout as LayoutChoice
  for (const k of ['crew', 'chimes', 'radio'] as const) if (typeof r[k] === 'boolean') out[k] = r[k] as boolean
  if (r.names && typeof r.names === 'object') {
    for (const [k, v] of Object.entries(r.names as Record<string, unknown>)) if (typeof v === 'string' && v.trim()) out.names[k.slice(0, 80)] = v.trim().slice(0, 9)
  }
  if (r.rooms && typeof r.rooms === 'object') {
    for (const [k, v] of Object.entries(r.rooms as Record<string, unknown>)) {
      if (v === 'dev' || v === 'meeting' || v === 'server' || v === 'lounge' || v === 'pantry' || v === 'bay' || v === 'medbay' || v === 'holodeck' || v === 'shuttle') out.rooms[k.slice(0, 80)] = v
    }
  }
  if (Array.isArray(r.looks)) out.looks = r.looks.slice(0, 16)
  return out
}

export function get(): Settings {
  return cache
}

export async function load(): Promise<Settings> {
  let raw: unknown = null
  try {
    const s = orcaStorage()
    if (s) raw = await s.get(KEY)
  } catch {
    raw = null
  }
  if (raw == null) {
    try {
      const text = localStorage.getItem(KEY)
      if (text) raw = JSON.parse(text)
    } catch {
      raw = memory ? (JSON.parse(memory) as unknown) : null
    }
  }
  cache = sanitize(raw)
  return cache
}

export function update(patch: Partial<Settings>): Settings {
  cache = sanitize({ ...cache, ...patch })
  const text = JSON.stringify(cache)
  memory = text
  const s = orcaStorage()
  if (s) void s.set(KEY, JSON.parse(text)).catch(() => undefined)
  try {
    localStorage.setItem(KEY, text)
  } catch {
    // no storage: the choice lasts until the panel is closed
  }
  return cache
}
