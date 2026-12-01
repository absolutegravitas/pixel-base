// Procedural pixel-art characters in a chibi office-worker style (big head, suit / blouse):
// 14 looks (6 men, 8 women; suit, hoodie, lab coat, sweater or safety vest), front/back views,
// six facial expressions and icon speech bubbles.
// Everything is a handful of integer fillRect calls (no image assets), anchored at the feet.

import { drawPixelText, textWidth } from './gfx'
import { drawSprite } from './sprite'
import { getTheme } from './theme'

export type Pose = 'stand' | 'walk' | 'sit'
/** What the character feels like: picks the face, arms and bubble icon. */
export type Mood = 'none' | 'think' | 'wait' | 'blocked' | 'done' | 'celebrate' | 'fail'
export type HairStyle = 'short' | 'side' | 'spiky' | 'ponytail' | 'bob' | 'bun' | 'long'
export type Accessory = 'none' | 'glasses' | 'headset' | 'beanie' | 'beret' | 'cap'
export type Body = 'm' | 'f'
/** What they wear on top: the default suit / blouse, or a work outfit for another kind of job. */
export type Outfit = 'suit' | 'hoodie' | 'labcoat' | 'sweater' | 'vest' | 'tos' | 'tng' | 'xmas' | 'batman' | 'trader'

export interface Look {
  name: string
  body: Body
  skin: string
  hair: string
  hairStyle: HairStyle
  /** Suit jacket / blouse / hoodie / sweater colour (the shirt under a vest). */
  jacket: string
  /** Tie (men) or neck bow (women); the shirt under a lab coat; the vest colour. */
  accent: string
  pants: string
  shoes: string
  accessory: Accessory
  /** Defaults to 'suit'. */
  outfit?: Outfit
  /** Colour of a beanie, beret or cap. */
  hat?: string
}

export const LOOKS: Look[] = [
  { name: 'Ken', body: 'm', skin: '#f1c9a5', hair: '#6b3f26', hairStyle: 'short', jacket: '#4b5160', accent: '#d64550', pants: '#3a3f4c', shoes: '#1d2230', accessory: 'none' },
  { name: 'Yuki', body: 'f', skin: '#f6d6bd', hair: '#7a4a2a', hairStyle: 'ponytail', jacket: '#d9c3a0', accent: '#b5704a', pants: '#b89a72', shoes: '#6b4a2f', accessory: 'none' },
  { name: 'Ray', body: 'm', skin: '#d9a47a', hair: '#1a1a22', hairStyle: 'spiky', jacket: '#2f5fa8', accent: '#f4f6fa', pants: '#2b2f3a', shoes: '#1d2230', accessory: 'glasses' },
  { name: 'Mina', body: 'f', skin: '#e6b48a', hair: '#26211f', hairStyle: 'bob', jacket: '#e86d9a', accent: '#fff3f8', pants: '#5a3a52', shoes: '#2b2f3a', accessory: 'headset' },
  { name: 'Leo', body: 'm', skin: '#a96f4b', hair: '#2a1a12', hairStyle: 'side', jacket: '#3f7d5c', accent: '#ffd23f', pants: '#2f3b52', shoes: '#f4f6fa', accessory: 'none' },
  { name: 'Sora', body: 'f', skin: '#f1c9a5', hair: '#8a3fc0', hairStyle: 'bun', jacket: '#7a5fb8', accent: '#f4f6fa', pants: '#3a3f6a', shoes: '#2b2f3a', accessory: 'glasses' },
  { name: 'Dan', body: 'm', skin: '#c98e62', hair: '#d9a441', hairStyle: 'spiky', jacket: '#d98a3d', accent: '#2b2f3a', pants: '#3a3f4c', shoes: '#1d2230', accessory: 'headset' },
  { name: 'Hana', body: 'f', skin: '#7a4f35', hair: '#101014', hairStyle: 'long', jacket: '#4cc3c9', accent: '#f4f6fa', pants: '#2f4a5a', shoes: '#f4f6fa', accessory: 'none' },
  // work outfits for other kinds of jobs: developer, data scientist, ops, designer
  { name: 'Kai', body: 'm', skin: '#e9bd96', hair: '#3b2a20', hairStyle: 'short', jacket: '#3d4a63', accent: '#f4f6fa', pants: '#23283a', shoes: '#f4f6fa', accessory: 'beanie', outfit: 'hoodie', hat: '#e0674a' },
  { name: 'Nova', body: 'f', skin: '#f2cdb0', hair: '#1c2a4a', hairStyle: 'long', jacket: '#f4f6fa', accent: '#4cb6a8', pants: '#3a4a64', shoes: '#2b2f3a', accessory: 'glasses', outfit: 'labcoat' },
  { name: 'Max', body: 'm', skin: '#b87d57', hair: '#1a1410', hairStyle: 'short', jacket: '#5a6272', accent: '#f08a24', pants: '#2f3340', shoes: '#4a3a2a', accessory: 'cap', outfit: 'vest', hat: '#2f6fb0' },
  { name: 'Ivy', body: 'f', skin: '#d9a47a', hair: '#5a2a1f', hairStyle: 'bob', jacket: '#e9d5b8', accent: '#d9486a', pants: '#2b2f3a', shoes: '#8a4a3a', accessory: 'beret', outfit: 'sweater', hat: '#d9486a' },
  // support desk and analyst
  { name: 'Pim', body: 'f', skin: '#a9714d', hair: '#2b1d3a', hairStyle: 'ponytail', jacket: '#58b89a', accent: '#f4f6fa', pants: '#3a4a64', shoes: '#f4f6fa', accessory: 'headset', outfit: 'hoodie' },
  { name: 'Dara', body: 'f', skin: '#fbe0cc', hair: '#c9772e', hairStyle: 'bun', jacket: '#d9a43a', accent: '#6a4a9a', pants: '#3a3f4c', shoes: '#6b4a2f', accessory: 'glasses', outfit: 'sweater' }
]

// Starfleet-style uniforms (the Star Trek themes). The division colour comes from the character's
// place in the list, so the crew mixes command, science and operations. TOS command is gold and
// engineering red; TNG swapped them (command red, engineering gold).
const UNIFORM_DIVISIONS = {
  tos: ['#d6b02a', '#2f72c4', '#c23a2f'],
  tng: ['#b8372f', '#d4a828', '#2f6fb8'],
  xmas: ['#c0392b', '#2f7d4f', '#e8e2d2'],
  batman: ['#3a3f4d', '#1f3a6e', '#8a2228'],
  trader: ['#d6c04a', '#86b2de', '#c9c2ae']
} as const

/** The look worn by a character in the current theme: their own, or a uniform when the theme has one. */
export function lookOf(id: number): Look {
  const base = LOOKS[((id % LOOKS.length) + LOOKS.length) % LOOKS.length]
  const kind = getTheme().uniform
  if (!kind) return base
  const colour = UNIFORM_DIVISIONS[kind][((id % 3) + 3) % 3]
  const woman = base.body === 'f'
  if (kind === 'trader') {
    // Exchange-floor jackets in the three colours, a red tie, dark trousers; a phone headset stays.
    return {
      ...base,
      jacket: colour,
      accent: '#c0392b',
      pants: '#2a2f3c',
      shoes: '#1d2230',
      outfit: 'trader',
      accessory: base.accessory === 'glasses' || base.accessory === 'headset' ? base.accessory : 'none',
      hat: undefined
    }
  }
  if (kind === 'xmas' || kind === 'batman') {
    const bat = kind === 'batman'
    return {
      ...base,
      jacket: colour,
      accent: bat ? '#f2c230' : '#f4f6fa',
      pants: bat ? '#14161d' : '#2a2f3c',
      shoes: bat ? '#0e0f14' : '#3a2a22',
      outfit: kind,
      accessory: !bat && (base.accessory === 'glasses' || base.accessory === 'headset') ? base.accessory : 'none',
      hat: undefined
    }
  }
  return {
    ...base,
    jacket: colour,
    accent: '#16181d',
    // TOS women wore the mini-dress; everyone else black trousers.
    pants: kind === 'tos' && woman ? colour : '#1b1d24',
    shoes: '#15171c',
    outfit: kind,
    accessory: base.accessory === 'glasses' || base.accessory === 'headset' ? base.accessory : 'none',
    hat: undefined
  }
}

export interface SpriteState {
  pose: Pose
  view: 'front' | 'back'
  flip: boolean
  /** Seconds, drives every animation. */
  t: number
  mood: Mood
  /** Pixels the character is lifted off the ground (jumping). */
  lift: number
}

const INK = '#1d2230'

/** Draw a character with its feet at (x, y) in the context's pixel space: about 24 px tall, drawn in half pixels. */
export function drawCharacter(ctx: CanvasRenderingContext2D, x: number, y: number, look: Look, s: SpriteState): void {
  drawSprite(ctx, x, y, look, s)
}

// --- icon speech bubbles ------------------------------------------------------------------

export type BubbleKind = 'think' | 'wait' | 'blocked' | 'done' | 'celebrate' | 'new'

/** Which bubble (if any) a mood shows. */
export function bubbleFor(mood: Mood): BubbleKind | null {
  switch (mood) {
    case 'think':
    case 'wait':
    case 'blocked':
    case 'done':
    case 'celebrate':
      return mood
    default:
      return null
  }
}

// 7x7 icon bitmaps; each letter maps to a colour in the icon's palette.
const ICONS: Record<BubbleKind, { rows: string[]; colors: Record<string, string> }> = {
  wait: {
    rows: ['.AAAAA.', 'AA...AA', '.....AA', '...AAA.', '...A...', '.......', '...A...'],
    colors: { A: '#2b6fd6' }
  },
  blocked: {
    rows: ['...AA..', '...AA..', '...AA..', '...AA..', '...AA..', '.......', '...AA..'],
    colors: { A: '#e03a3a' }
  },
  think: {
    rows: ['.AAAAA.', 'A.....A', 'A.AAA.A', 'A.A.A.A', 'A.A.AAA', 'A.AAA..', '.A.....'],
    colors: { A: '#4a4f66' }
  },
  done: {
    rows: ['..BBB..', '.BBBBB.', '.BBBBB.', '.BBBBB.', '..BBB..', '..CCC..', '...C...'],
    colors: { B: '#ffc933', C: '#8d94a6' }
  },
  celebrate: {
    rows: ['...AAAA', '...A..A', '...A...', '...A...', '.AAA...', 'AAAA...', '.AA....'],
    colors: { A: '#3a3f55' }
  },
  new: {
    rows: ['AA...AA', 'AAA.AAA', '.AAAAA.', '..AAA..', '...B...', '...B...', '...B...'],
    colors: { A: '#3fae4f', B: '#8a5a2f' }
  }
}

/** Round speech bubble with a pixel icon, above a head (x = head centre, y = top of the head). */
export function drawBubble(ctx: CanvasRenderingContext2D, x: number, y: number, kind: BubbleKind, t: number): void {
  const size = 13
  const bx = Math.round(x) - 6
  const by = Math.round(y) - size - 3 + (Math.floor(t * 2) % 2 === 0 ? 0 : 1)
  const bg = kind === 'blocked' ? '#ffe1e1' : '#ffffff'
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const d = Math.hypot(px - 6, py - 6)
      if (d >= 6.5) continue
      ctx.fillStyle = d >= 5.4 ? INK : bg
      ctx.fillRect(bx + px, by + py, 1, 1)
    }
  }
  // tail
  ctx.fillStyle = INK
  ctx.fillRect(bx + 5, by + size - 1, 3, 1)
  ctx.fillRect(bx + 6, by + size, 1, 2)
  ctx.fillStyle = bg
  ctx.fillRect(bx + 6, by + size - 1, 1, 1)

  const icon = ICONS[kind]
  icon.rows.forEach((row, ry) => {
    for (let rx = 0; rx < 7; rx++) {
      const c = row[rx]
      if (c === '.') continue
      ctx.fillStyle = icon.colors[c]
      ctx.fillRect(bx + 3 + rx, by + 3 + ry, 1, 1)
    }
  })
  if (kind === 'think') {
    // the swirl "spins": a bright pixel travels along it
    const ring = [
      [1, 0],
      [2, 0],
      [3, 0],
      [4, 0],
      [5, 0],
      [6, 1]
    ]
    const [rx, ry] = ring[Math.floor(t * 8) % ring.length]
    ctx.fillStyle = '#f0b35a'
    ctx.fillRect(bx + 3 + rx, by + 3 + ry, 1, 1)
  }
}

const CONFETTI = ['#ff6b6b', '#ffd23f', '#6df08a', '#6fb9e6', '#c9a2ff', '#ff9ecb']

export function drawConfetti(ctx: CanvasRenderingContext2D, x: number, y: number, t: number): void {
  for (let i = 0; i < 14; i++) {
    const phase = (t * 16 + i * 7) % 28
    const px = Math.round(x) + ((i * 37) % 25) - 12 + Math.round(Math.sin(t * 3 + i) * 2)
    const py = Math.round(y) - 32 + Math.round(phase)
    ctx.fillStyle = CONFETTI[i % CONFETTI.length]
    ctx.fillRect(px, py, i % 3 === 0 ? 2 : 1, 1 + (i % 2))
  }
}

/**
 * What a character looks like doing. `waiting`/`working`/`blocked` mirror Orca's reported states;
 * `completed`/`celebrating`/`failed`/`idle` are derived from `done`; `thinking` exists only in demo mode.
 */
export type VisualStatus = 'idle' | 'working' | 'thinking' | 'waiting' | 'blocked' | 'completed' | 'celebrating' | 'failed'

export const STATUS_COLOR: Record<VisualStatus, string> = {
  idle: '#9aa3b8',
  working: '#f0b35a',
  thinking: '#6fb9e6',
  waiting: '#ffd23f',
  blocked: '#ff6b6b',
  completed: '#6df08a',
  celebrating: '#c9a2ff',
  failed: '#ff8a5a'
}

/** Small name tag under a character. */
export function drawTag(ctx: CanvasRenderingContext2D, text: string, cx: number, y: number, color: string, selected: boolean): void {
  const w = textWidth(text) + 5
  const x = Math.round(cx - w / 2)
  const top = Math.round(y)
  ctx.fillStyle = selected ? '#fdfdfd' : INK
  ctx.fillRect(x - (selected ? 1 : 0), top - (selected ? 1 : 0), w + (selected ? 2 : 0), 7 + (selected ? 2 : 0))
  ctx.fillStyle = INK
  ctx.fillRect(x, top, w, 7)
  ctx.fillStyle = color
  ctx.fillRect(x, top, 1, 7)
  drawPixelText(ctx, text, x + 3, top + 1, '#f2f4fa')
}

/** Selection ring on the floor (isometric diamond outline) centred on the character's feet. */
export function drawRing(ctx: CanvasRenderingContext2D, x: number, y: number, color: string): void {
  const rx = 11
  ctx.fillStyle = color
  for (let i = 0; i <= rx; i++) {
    const dy = Math.round((rx - i) / 2)
    ctx.fillRect(Math.round(x) + i, Math.round(y) - dy, 1, 1)
    ctx.fillRect(Math.round(x) - i, Math.round(y) - dy, 1, 1)
    ctx.fillRect(Math.round(x) + i, Math.round(y) + dy, 1, 1)
    ctx.fillRect(Math.round(x) - i, Math.round(y) + dy, 1, 1)
  }
}
