// Colour themes. The office is drawn from code, so a theme is just the palette it is drawn in.
// Palettes are re-keyed from the Pixel Agents themes (floors per room, walls, wood, fabric, plants,
// screens); the four motif themes (cyberpunk, elven hall, greek agora, ski lodge) take their colours
// only - Pixel Agents also swaps their furniture, which Pixel Base does not do.
//
// 'original' is exactly the colours the office always had.

import { shade } from './gfx'
import type { RoomId } from './rooms'

export interface RoomColors {
  floorA: string
  floorB: string
  accent: string
}

export interface Theme {
  id: string
  label: string
  /** Behind the office (canvas and page). */
  bg: string
  wall: string
  partition: string
  /** Desk tops, tables. */
  wood: string
  /** Desk panels, shelves. */
  woodDark: string
  fabric: string
  fabricAlt: string
  leaf: string
  pot: string
  screen: string
  /** Desk chairs, in order. */
  chairs: string[]
  rooms: Record<RoomId, RoomColors>
  /** Replaces the room names on the plates and the profile card (a starship has a bridge, not a dev room). */
  roomNames?: Partial<Record<RoomId, string>>
  /** Dresses every character in this kind of uniform instead of their own clothes. */
  uniform?: 'tos' | 'tng' | 'xmas' | 'batman' | 'trader'
}

const CHAIRS = ['#e86d5a', '#4f8fe0', '#6bbf6f', '#b07be0', '#f0b35a', '#4cc3c9']

function floors(a: string): { floorA: string; floorB: string } {
  return { floorA: a, floorB: shade(a, 0.95) }
}

interface Spec {
  id: string
  label: string
  bg: string
  wall: string
  wood: string
  fabric: string
  fabricAlt: string
  leaf: string
  screen: string
  /** Floors for dev, meeting, server, lounge, pantry. */
  f: [string, string, string, string, string]
  /** Accents for dev, meeting, server, lounge, pantry (name plates, wall trim). */
  a: [string, string, string, string, string]
  /** The science bay's floor and accent. Themes without one get a tone from their own rooms. */
  bay?: [string, string]
  /** The med bay's floor and accent. Themes without one use the pantry's. */
  med?: [string, string]
  /** The holodeck's and the shuttle bay's floor and accent. Themes without them get tones from their own rooms. */
  hol?: [string, string]
  shut?: [string, string]
}

function fromSpec(s: Spec): Theme {
  const ids: RoomId[] = ['dev', 'meeting', 'server', 'lounge', 'pantry', 'bay', 'medbay', 'holodeck', 'shuttle']
  const floorsOf: string[] = [...s.f, s.bay?.[0] ?? s.f[2], s.med?.[0] ?? s.f[4], s.hol?.[0] ?? s.f[2], s.shut?.[0] ?? s.f[0]]
  const accents: string[] = [...s.a, s.bay?.[1] ?? s.a[1], s.med?.[1] ?? s.a[4], s.hol?.[1] ?? s.a[2], s.shut?.[1] ?? s.a[0]]
  const rooms = {} as Record<RoomId, RoomColors>
  ids.forEach((id, i) => (rooms[id] = { ...floors(floorsOf[i]), accent: accents[i] }))
  return {
    id: s.id,
    label: s.label,
    bg: s.bg,
    wall: s.wall,
    partition: shade(s.wall, 1.08),
    wood: s.wood,
    woodDark: shade(s.wood, 0.62),
    fabric: s.fabric,
    fabricAlt: s.fabricAlt,
    leaf: s.leaf,
    pot: shade(s.wood, 0.8),
    screen: s.screen,
    chairs: [s.fabric, s.fabricAlt, s.leaf, s.screen, s.wood, s.a[0]],
    rooms
  }
}

export const ORIGINAL: Theme = {
  id: 'original',
  label: 'Original',
  bg: '#141821',
  wall: '#d6dae5',
  partition: '#b9c0cf',
  wood: '#d0a36b',
  woodDark: '#8a5f3a',
  fabric: '#e0735c',
  fabricAlt: '#4f8fe0',
  leaf: '#4fb35e',
  pot: '#b5654a',
  screen: '#3fb2dc',
  chairs: CHAIRS,
  rooms: {
    dev: { floorA: '#b98d5c', floorB: '#ae8454', accent: '#f0b35a' },
    meeting: { floorA: '#4d8a92', floorB: '#468189', accent: '#6fd3de' },
    server: { floorA: '#3a4152', floorB: '#343a4a', accent: '#7be08a' },
    lounge: { floorA: '#6c5d93', floorB: '#645689', accent: '#c9a2ff' },
    pantry: { floorA: '#cdd1da', floorB: '#c3c8d2', accent: '#ffd36b' },
    bay: { floorA: '#5a7d70', floorB: '#52746a', accent: '#9ff0cc' },
    medbay: { floorA: '#c4cfd6', floorB: '#bcc7cf', accent: '#8fd8ff' },
    holodeck: { floorA: '#2a3a52', floorB: '#263349', accent: '#7fe8ff' },
    shuttle: { floorA: '#4a5260', floorB: '#434a57', accent: '#e0b030' }
  }
}

/** Starfleet-style decks: the five rooms become a bridge, briefing room, engineering and so on. */
const TOS: Theme = {
  ...fromSpec({ id: 'tos', label: 'Star Trek: TOS', bg: '#05070d', wall: '#b9bdc4', wood: '#7a808c', fabric: '#c2402f', fabricAlt: '#2f6fb5', leaf: '#4fb3a0', screen: '#7ff0ff', f: ['#7b818b', '#56667a', '#4f555f', '#6b5a4a', '#a8c8c4'], a: ['#e0b030', '#4aa3df', '#d9503f', '#e0b030', '#4acfae'], bay: ['#4b7463', '#9cf0c8'], med: ['#c4cfd6', '#8fd8ff'], hol: ['#2b3a52', '#7ff0ff'], shut: ['#50555f', '#e0b030'] }),
  chairs: ['#2a2d35', '#383c47', '#2a2d35', '#383c47', '#2a2d35', '#383c47'],
  roomNames: { dev: 'BRIDGE', meeting: 'READY ROOM', server: 'ENGINEERING', lounge: 'REC ROOM', pantry: 'TRANSPORTER', bay: 'SCIENCE LAB', medbay: 'SICKBAY', holodeck: 'HOLODECK', shuttle: 'SHUTTLE BAY' },
  uniform: 'tos'
}

const TNG: Theme = {
  ...fromSpec({ id: 'tng', label: 'Star Trek: TNG', bg: '#06070e', wall: '#aaa196', wood: '#4a5266', fabric: '#8c5a8a', fabricAlt: '#4a78a8', leaf: '#5aa88a', screen: '#ff9c33', f: ['#43566b', '#33485a', '#4b5666', '#53374f', '#6a7078'], a: ['#ff9c33', '#99ccff', '#9999ff', '#cc99cc', '#ffcc99'], bay: ['#2e5a5c', '#7fe8d8'], med: ['#b9c6cc', '#8fd8ff'], hol: ['#2a3f5c', '#99ccff'], shut: ['#3d4658', '#ff9c33'] }),
  chairs: ['#6b4a72', '#4a5f86', '#6b4a72', '#4a5f86', '#6b4a72', '#4a5f86'],
  roomNames: { dev: 'BRIDGE', meeting: 'READY ROOM', server: 'ENGINEERING', lounge: 'TEN FORWARD', pantry: 'TRANSPORTER', bay: 'ASTROMETRICS', medbay: 'SICKBAY', holodeck: 'HOLODECK', shuttle: 'SHUTTLE BAY' },
  uniform: 'tng'
}

const XMAS: Theme = {
  ...fromSpec({ id: 'xmas', label: 'Xmas Mode', bg: '#0a1420', wall: '#e8e0cc', wood: '#a9774a', fabric: '#c0392b', fabricAlt: '#2f7d4f', leaf: '#2f8f4a', screen: '#a8f0ff', f: ['#a9774a', '#8a2a2e', '#3e5a48', '#6b3a2a', '#e6dfd0'], a: ['#ffd35c', '#ff6a5c', '#6fd08a', '#ff9a3c', '#ffffff'], bay: ['#2f5a3e', '#9ee8a8'] }),
  chairs: ['#c0392b', '#2f7d4f', '#c0392b', '#2f7d4f', '#c0392b', '#2f7d4f'],
  roomNames: { dev: 'WORKSHOP', meeting: 'GRAND HALL', server: 'ELF TECH', lounge: 'FIRESIDE', pantry: 'COOKIES', bay: 'TOY LAB', medbay: 'INFIRMARY', holodeck: 'SNOW GLOBE', shuttle: 'SLEIGH BAY' },
  uniform: 'xmas'
}

const BATMAN: Theme = {
  ...fromSpec({ id: 'batman', label: 'Batman Mode', bg: '#04050a', wall: '#2c313d', wood: '#3a3f4d', fabric: '#7a1f24', fabricAlt: '#2a3550', leaf: '#2f5a46', screen: '#4ad0ff', f: ['#272b36', '#222a3a', '#1b1f28', '#3a2326', '#2d3138'], a: ['#f2c230', '#4ad0ff', '#4ad0ff', '#c0392b', '#f2c230'], bay: ['#1e3340', '#7fe0ff'] }),
  chairs: ['#20232c', '#2a2f3c', '#20232c', '#2a2f3c', '#20232c', '#2a2f3c'],
  roomNames: { dev: 'BATCAVE', meeting: 'WAR ROOM', server: 'BATCOMPUTER', lounge: 'MANOR', pantry: 'GARAGE', bay: 'BAT LAB', medbay: 'INFIRMARY', holodeck: 'SIMULATOR', shuttle: 'BATWING BAY' },
  uniform: 'batman'
}

const WALLST: Theme = {
  ...fromSpec({ id: 'wallstreet', label: 'Wall Street', bg: '#0a0d14', wall: '#4a3a30', wood: '#6a4630', fabric: '#7a2a2e', fabricAlt: '#2f4a6e', leaf: '#3f7a4a', screen: '#5affb0', f: ['#3d4c66', '#5a3a28', '#272c38', '#4a2a30', '#d8d4cc'], a: ['#5affb0', '#d9b44a', '#4ad0ff', '#ff6a5c', '#ffffff'], bay: ['#2e4a3a', '#8fe8c0'] }),
  chairs: ['#4a2a22', '#2a3550', '#4a2a22', '#2a3550', '#4a2a22', '#2a3550'],
  roomNames: { dev: 'TRADING FLOOR', meeting: 'BOARDROOM', server: 'DATA CENTER', lounge: 'THE BAR', pantry: 'DINER', bay: 'RESEARCH', medbay: 'CLINIC', holodeck: 'SIMULATOR', shuttle: 'LOADING DOCK' },
  uniform: 'trader'
}

export const THEMES: Theme[] = [
  ORIGINAL,
  fromSpec({ id: 'night', label: 'Night Shift', bg: '#07070f', wall: '#3a4266', wood: '#5d5280', fabric: '#8a3fc0', fabricAlt: '#1f9aa6', leaf: '#2f8a74', screen: '#39ff9f', f: ['#2d2238', '#222848', '#202536', '#28243a', '#2a2f4a'], a: ['#b07be0', '#39ff9f', '#39ff9f', '#c9a2ff', '#6fd3de'] }),
  fromSpec({ id: 'pastel', label: 'Pastel Studio', bg: '#2b2433', wall: '#e4d6f2', wood: '#f2d6b8', fabric: '#f4a6b8', fabricAlt: '#a8e0c8', leaf: '#86c7a0', screen: '#ffb8d6', f: ['#e8cdb0', '#b9d8e8', '#dcd6ec', '#e9dcc8', '#fbe8f0'], a: ['#f4a6b8', '#7fc4de', '#a89ad0', '#e6a0d0', '#f5c46b'] }),
  fromSpec({ id: 'forest', label: 'Forest Lodge', bg: '#0d1810', wall: '#6b7a4c', wood: '#a47a46', fabric: '#a24d2d', fabricAlt: '#c79a3b', leaf: '#4f9a3a', screen: '#d6ff8a', f: ['#6b4a2b', '#4f6b3a', '#55584a', '#6b5a3a', '#7a6a48'], a: ['#d6ff8a', '#8fd36b', '#c79a3b', '#e0a060', '#e6c070'] }),
  fromSpec({ id: 'amber', label: 'Amber Terminal', bg: '#0a0600', wall: '#7a5210', wood: '#9a6414', fabric: '#b77a1a', fabricAlt: '#8a5a12', leaf: '#c88a1c', screen: '#ffb000', f: ['#3a2406', '#2c1b05', '#2e1c05', '#33200a', '#4a2e08'], a: ['#ffb000', '#ffb000', '#ffcc40', '#ffb000', '#ffd070'] }),
  fromSpec({ id: 'cyberpunk', label: 'Cyberpunk', bg: '#07040e', wall: '#2c2150', wood: '#403d5e', fabric: '#9a2fc8', fabricAlt: '#0fa8b8', leaf: '#19c6a0', screen: '#27e8ff', f: ['#241a2e', '#1d1233', '#1a1c2a', '#201a30', '#2a1e3a'], a: ['#ff2bd6', '#27e8ff', '#fcee0a', '#b04aff', '#19c6a0'] }),
  fromSpec({ id: 'fantasy', label: 'Elven Hall', bg: '#090d08', wall: '#8f8978', wood: '#8a5a2e', fabric: '#2f6b4a', fabricAlt: '#8a6a2a', leaf: '#4f8f3a', screen: '#9fe8ff', f: ['#7a5532', '#2f5a3e', '#6f6d64', '#80705a', '#8a8576'], a: ['#ffb347', '#7fd4a0', '#9fe8ff', '#d0a860', '#ffb347'] }),
  fromSpec({ id: 'greek', label: 'Greek Agora', bg: '#13233a', wall: '#ece6d8', wood: '#a0703c', fabric: '#2f5d8a', fabricAlt: '#b5532f', leaf: '#7f9a52', screen: '#e8b923', f: ['#e6e1d6', '#d8cbb0', '#d5d3cc', '#d9cfbd', '#efece4'], a: ['#b5532f', '#2f5d8a', '#b08d3a', '#e8b923', '#7f9a52'] }),
  TOS,
  TNG,
  XMAS,
  BATMAN,
  WALLST,
  fromSpec({ id: 'lodge', label: 'Ski Lodge', bg: '#0e1622', wall: '#a56e3e', wood: '#a8743f', fabric: '#a8322e', fabricAlt: '#2f5a46', leaf: '#2f6b45', screen: '#8fd3ff', f: ['#8a5a34', '#9c2a2a', '#5a5d63', '#6b5f52', '#6e7178'], a: ['#ff9a3c', '#8fd3ff', '#c0c4cc', '#d9533d', '#ffd070'] })
]

export function themeById(id: string | null | undefined): Theme {
  return THEMES.find((t) => t.id === id) ?? ORIGINAL
}

let current: Theme = ORIGINAL

export function getTheme(): Theme {
  return current
}

export function setTheme(id: string | null | undefined): Theme {
  current = themeById(id)
  return current
}
