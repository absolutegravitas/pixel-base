// Office layout data. Grid units are tiles; the office is GRID_W x GRID_H.
// Later phases (characters, agent mapping) read desks and rooms from here.

/** The original office's width. The rooms west of gx = MAIN_W are unchanged; the science bay sits east of it. */
export const MAIN_W = 20
export const GRID_W = 30
export const GRID_H = 26
export const WALL_H = 40
export const PARTITION_H = 14

export type RoomId = 'dev' | 'meeting' | 'server' | 'lounge' | 'pantry' | 'bay' | 'medbay' | 'holodeck' | 'shuttle'

export interface Room {
  id: RoomId
  name: string
  x0: number
  y0: number
  x1: number
  y1: number
  floorA: string
  floorB: string
  accent: string
  /** Where the name plate floats (grid coordinates, floor level). */
  label: { gx: number; gy: number }
}

export const ROOMS: Room[] = [
  { id: 'dev', name: 'DEV ROOM', x0: 0, y0: 0, x1: 11, y1: 8, floorA: '#b98d5c', floorB: '#ae8454', accent: '#f0b35a', label: { gx: 3.2, gy: 7.15 } },
  { id: 'meeting', name: 'MEETING', x0: 11, y0: 0, x1: 20, y1: 8, floorA: '#4d8a92', floorB: '#468189', accent: '#6fd3de', label: { gx: 12.6, gy: 6.9 } },
  { id: 'server', name: 'SERVER', x0: 0, y0: 8, x1: 6, y1: 20, floorA: '#3a4152', floorB: '#343a4a', accent: '#7be08a', label: { gx: 3, gy: 19.3 } },
  { id: 'lounge', name: 'LOUNGE', x0: 6, y0: 8, x1: 20, y1: 20, floorA: '#6c5d93', floorB: '#645689', accent: '#c9a2ff', label: { gx: 13, gy: 19.3 } },
  { id: 'pantry', name: 'PANTRY', x0: 20, y0: 13, x1: 25, y1: 20, floorA: '#cdd1da', floorB: '#c3c8d2', accent: '#ffd36b', label: { gx: 22.5, gy: 13.6 } },
  { id: 'bay', name: 'SCIENCE BAY', x0: 20, y0: 0, x1: 30, y1: 13, floorA: '#5a7d70', floorB: '#52746a', accent: '#9ff0cc', label: { gx: 21.6, gy: 12.4 } },
  { id: 'medbay', name: 'MED BAY', x0: 25, y0: 13, x1: 30, y1: 20, floorA: '#c4cfd6', floorB: '#bcc7cf', accent: '#8fd8ff', label: { gx: 27.5, gy: 13.6 } },
  { id: 'holodeck', name: 'HOLODECK', x0: 0, y0: 20, x1: 10, y1: 26, floorA: '#2a3a52', floorB: '#263349', accent: '#7fe8ff', label: { gx: 5, gy: 25.3 } },
  { id: 'shuttle', name: 'SHUTTLE BAY', x0: 10, y0: 20, x1: 30, y1: 26, floorA: '#4a5260', floorB: '#434a57', accent: '#e0b030', label: { gx: 20, gy: 25.3 } }
]

import { getTheme } from './theme'

/** Room colours for the current theme. */
export function roomColors(id: RoomId): { floorA: string; floorB: string; accent: string } {
  return getTheme().rooms[id]
}

/** What a room is called in the current theme. */
export function roomName(id: RoomId): string {
  return getTheme().roomNames?.[id] ?? ROOMS.find((r) => r.id === id)?.name ?? id
}

export function roomAt(gx: number, gy: number): Room {
  for (const r of ROOMS) {
    if (gx >= r.x0 && gx < r.x1 && gy >= r.y0 && gy < r.y1) return r
  }
  return ROOMS[0]
}

export interface DeskSlot {
  id: string
  roomId: RoomId
  /** Desk top-left corner (grid). Desks are 2 x 1 tiles. */
  gx: number
  gy: number
  /** Where the occupant sits (grid): the middle of the chair behind the right half of the desk. */
  seat: { gx: number; gy: number }
}

// Wide aisle (1.4 tiles) between the first two columns so two agents can pass each other.
const DESK_COLS = [1.5, 4.9, 8.3]
const DESK_ROWS = [2.5, 5.5]

/** Where a desk goes (grid, top-left corner of its 2 x 1 tiles). The layout is a list of these. */
export interface DeskSpec {
  gx: number
  gy: number
}

export const STANDARD_DESKS: DeskSpec[] = DESK_ROWS.flatMap((gy) => DESK_COLS.map((gx) => ({ gx, gy })))

/** Builds a desk slot: the occupant sits behind the right half, in the chair above it. */
export function deskSlot(spec: DeskSpec, index: number): DeskSlot {
  const seat = { gx: spec.gx + 1.4, gy: spec.gy - 0.5 }
  return {
    id: `desk-${String(index + 1).padStart(2, '0')}`,
    roomId: roomAt(seat.gx, seat.gy).id,
    gx: spec.gx,
    gy: spec.gy,
    seat
  }
}

/** The desks in use. Filled in place by `setDesks` so every importer sees the current layout. */
export const DESKS: DeskSlot[] = []

export function setDesks(specs: DeskSpec[]): void {
  DESKS.splice(0, DESKS.length, ...specs.map(deskSlot))
}
setDesks(STANDARD_DESKS)

/** Places idle agents stand around (grid coordinates). Each one is used by at most one agent. */
export const HANGOUTS: Array<{ gx: number; gy: number }> = [
  { gx: 8.0, gy: 11.9 },
  { gx: 9.4, gy: 12.4 },
  { gx: 10.8, gy: 10.0 },
  { gx: 11.0, gy: 13.0 },
  { gx: 13.5, gy: 13.2 },
  { gx: 14.9, gy: 10.0 },
  { gx: 18.2, gy: 10.2 },
  { gx: 19.2, gy: 10.3 },
  { gx: 16.6, gy: 10.2 },
  { gx: 2.8, gy: 10.2 },
  { gx: 4.9, gy: 10.3 },
  { gx: 9.6, gy: 15.1 },
  { gx: 12.8, gy: 15.1 },
  { gx: 9.6, gy: 18.3 },
  { gx: 12.8, gy: 18.3 }
]

/**
 * Where subagents stand while they run, in the order they fill. Each spot holds one subagent at a time.
 * Not in HANGOUTS: agents never idle here. Positions are checked against the walkable grid when the sim starts
 * (a spot inside furniture moves to the nearest free cell, and two spots that land on the same cell are used once).
 *  - round: the Briefing table (13.2-18.2 x 2.4-4.6, chairs above and below it), 5 spots;
 *  - second row: along the north wall and the table's far ends, 6 spots;
 *  - standing area: the open strip between the table and the desk row, 3 spots (more on a layout with fewer desks).
 */
export const MEETING_TIERS: { round: Array<{ gx: number; gy: number }>; second: Array<{ gx: number; gy: number }>; standing: Array<{ gx: number; gy: number }> } = {
  round: [
    { gx: 12.0, gy: 2.0 },
    { gx: 12.0, gy: 4.2 },
    { gx: 19.2, gy: 2.0 },
    { gx: 19.2, gy: 4.2 },
    { gx: 15.6, gy: 6.0 }
  ],
  second: [
    { gx: 12.0, gy: 0.9 },
    { gx: 13.0, gy: 0.9 },
    { gx: 17.8, gy: 0.9 },
    { gx: 19.2, gy: 0.9 },
    { gx: 12.0, gy: 5.9 },
    { gx: 19.2, gy: 5.9 }
  ],
  standing: [
    { gx: 13.6, gy: 5.9 },
    { gx: 17.2, gy: 5.9 },
    { gx: 18.4, gy: 5.9 }
  ]
}

/** Every subagent spot, in fill order. */
export const MEETING_SPOTS: Array<{ gx: number; gy: number }> = [...MEETING_TIERS.round, ...MEETING_TIERS.second, ...MEETING_TIERS.standing]

/** Door gaps in the low partition walls: [from, to] along the wall. */
export const DOORS = {
  /** partition at gy = 8, gaps along gx */
  gy8: [
    [3, 5],
    [8, 10],
    [13, 15],
    [18.8, 19.8]
  ] as Array<[number, number]>,
  /** partition at gx = 11 (dev | meeting), gaps along gy */
  gx11: [[3, 5]] as Array<[number, number]>,
  /** partition at gx = 6 (server | lounge) */
  gx6: [[10.5, 12.5]] as Array<[number, number]>,
  /** partition at gx = 20 (meeting | science bay, lounge | science bay, lounge | pantry) */
  gx20: [
    [3, 5],
    [10.5, 12.5],
    [15.5, 17.5]
  ] as Array<[number, number]>,
  /** partition at gx = 25 between the pantry and the med bay (y 13-20) */
  gx25: [[16, 18]] as Array<[number, number]>,
  /** partition at gx = 10 between the holodeck and the shuttle bay (y 20-26) */
  gx10: [[22, 24]] as Array<[number, number]>,
  /** partition at gy = 20 (x 0-30): engineering -> holodeck, lounge, pantry and med bay -> shuttle bay */
  gy20: [
    [2, 4],
    [14, 16],
    [22, 24],
    [27, 29]
  ] as Array<[number, number]>
}
