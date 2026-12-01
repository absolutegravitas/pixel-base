// Looks as data. The 14 built-in looks live in character.ts; people can add their own (JSON, kept in
// the plugin's storage). Art stays procedural: a look is only colours, a hair style and an outfit.
// Also decides which look an agent gets: one recognisable look per kind of agent, and a different
// jacket colour for a second agent of the same kind.

import { LOOKS } from './character'
import type { Accessory, Body, HairStyle, Look, Outfit } from './character'

export const BUILTIN_LOOKS = LOOKS.length
export const MAX_CUSTOM_LOOKS = 16

const HEX = /^#[0-9a-f]{6}$/i
const HAIR: HairStyle[] = ['short', 'side', 'spiky', 'ponytail', 'bob', 'bun', 'long']
const ACCESSORIES: Accessory[] = ['none', 'glasses', 'headset', 'beanie', 'beret', 'cap']
const OUTFITS: Outfit[] = ['suit', 'hoodie', 'labcoat', 'sweater', 'vest']
const BODIES: Body[] = ['m', 'f']
const COLOR_FIELDS = ['skin', 'hair', 'jacket', 'accent', 'pants', 'shoes'] as const

/** Checks one untrusted look; null when anything is off (nothing is guessed or repaired). */
export function parseLook(input: unknown): Look | null {
  if (!input || typeof input !== 'object') return null
  const r = input as Record<string, unknown>
  if (typeof r.name !== 'string' || !r.name.trim()) return null
  if (!BODIES.includes(r.body as Body) || !HAIR.includes(r.hairStyle as HairStyle) || !ACCESSORIES.includes(r.accessory as Accessory)) return null
  for (const k of COLOR_FIELDS) if (typeof r[k] !== 'string' || !HEX.test(r[k] as string)) return null
  const look: Look = {
    name: r.name.trim().slice(0, 12),
    body: r.body as Body,
    skin: r.skin as string,
    hair: r.hair as string,
    hairStyle: r.hairStyle as HairStyle,
    jacket: r.jacket as string,
    accent: r.accent as string,
    pants: r.pants as string,
    shoes: r.shoes as string,
    accessory: r.accessory as Accessory
  }
  if (r.outfit !== undefined) {
    if (!OUTFITS.includes(r.outfit as Outfit)) return null
    look.outfit = r.outfit as Outfit
  }
  if (r.hat !== undefined) {
    if (typeof r.hat !== 'string' || !HEX.test(r.hat)) return null
    look.hat = r.hat
  }
  return look
}

/** Parses a JSON array of looks; reports the first bad entry. */
export function parseLooks(input: unknown): { ok: true; looks: Look[] } | { ok: false; error: string } {
  const list = Array.isArray(input) ? input : (input as { looks?: unknown } | null)?.looks
  if (!Array.isArray(list)) return { ok: false, error: 'Expected a JSON array of looks' }
  if (list.length > MAX_CUSTOM_LOOKS) return { ok: false, error: `At most ${MAX_CUSTOM_LOOKS} custom looks` }
  const looks: Look[] = []
  for (const [i, item] of list.entries()) {
    const look = parseLook(item)
    if (!look) return { ok: false, error: `Look ${i + 1} is not valid (name, body m/f, hairStyle, accessory and #rrggbb colours are required)` }
    looks.push(look)
  }
  return { ok: true, looks }
}

/** Replaces the custom looks (everything after the built-in ones) in the shared LOOKS list. */
export function setCustomLooks(custom: Look[]): void {
  LOOKS.splice(BUILTIN_LOOKS, LOOKS.length, ...custom)
}

export function customLooks(): Look[] {
  return LOOKS.slice(BUILTIN_LOOKS)
}

// --- which look an agent gets ------------------------------------------------------------------------

/** The look each kind of agent prefers, by name (Claude gets the orange beanie). */
const KIND_LOOK: Record<string, string> = {
  claude: 'Kai',
  codex: 'Nova',
  antigravity: 'Ivy',
  agy: 'Ivy',
  omp: 'Max',
  grok: 'Ray',
  cursor: 'Mina',
  gemini: 'Sora',
  kimi: 'Hana'
}

function hash(text: string): number {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  return h >>> 0
}

function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

function jacketDistance(a: Look, b: Look): number {
  const [r1, g1, b1] = rgb(a.jacket)
  const [r2, g2, b2] = rgb(b.jacket)
  return Math.hypot(r1 - r2, g1 - g2, b1 - b2)
}

/** Below this the two jackets read as the same colour on a small sprite. */
export const SAME_JACKET = 70

/**
 * The look for an agent of this kind, given the looks already worn by other agents. The kind's own
 * look when it is free; otherwise the free look whose jacket differs most from those worn. The same
 * kind and the same set of other agents always give the same answer, so reloading changes nothing.
 */
export function pickLook(kind: string, taken: ReadonlySet<number>, looks: readonly Look[] = LOOKS): number {
  const key = kind.toLowerCase()
  const name = KIND_LOOK[key]
  const named = name ? looks.findIndex((l) => l.name === name) : -1
  const home = named >= 0 ? named : hash(key) % looks.length
  const worn = [...taken].map((i) => looks[i]).filter(Boolean)
  const clear = (i: number): boolean => !taken.has(i) && worn.every((w) => jacketDistance(w, looks[i]) >= SAME_JACKET)
  if (clear(home)) return home
  // Walk on from the home look so each kind has its own order of fallbacks.
  for (let step = 1; step < looks.length; step++) {
    const i = (home + step) % looks.length
    if (clear(i)) return i
  }
  // Every free look is close to one in use: take the free one furthest from all of them.
  let best = -1
  let bestD = -1
  for (let step = 0; step < looks.length; step++) {
    const i = (home + step) % looks.length
    if (taken.has(i)) continue
    const d = worn.length ? Math.min(...worn.map((w) => jacketDistance(w, looks[i]))) : 999
    if (d > bestD) {
      bestD = d
      best = i
    }
  }
  return best >= 0 ? best : home
}
