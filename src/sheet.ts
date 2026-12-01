// Dev tool (not part of the panel): renders every character combination onto one canvas so redraws can be
// compared cell by cell. Built by scripts/sheet.mjs. Open the result with ?page=a|b|c.
import { drawCharacter, LOOKS, lookOf } from './character'
import type { Mood, Pose, SpriteState } from './character'
import { setTheme } from './theme'

const page = new URLSearchParams(location.search).get('page') ?? 'a'
const Z = 4
const CW = 30
const CH = 40
const canvas = document.createElement('canvas')
document.body.style.cssText = 'margin:0;background:#2b303c'
document.body.append(canvas)

interface Cell {
  id: number
  theme?: string
  pose: Pose
  view: 'front' | 'back'
  mood: Mood
  t?: number
  flip?: boolean
}

function layout(): Cell[][] {
  const rows: Cell[][] = []
  const st = (id: number, pose: Pose, view: 'front' | 'back', mood: Mood = 'none', extra: Partial<Cell> = {}): Cell => ({ id, pose, view, mood, ...extra })
  if (page === 'a') {
    // every look in the main poses
    for (let id = 0; id < LOOKS.length; id++) {
      rows.push([st(id, 'stand', 'front'), st(id, 'stand', 'back'), st(id, 'stand', 'front', 'none', { flip: true }), st(id, 'walk', 'front', 'none', { t: 0.0 }), st(id, 'walk', 'front', 'none', { t: 0.13 }), st(id, 'walk', 'back', 'none', { t: 0.58 }), st(id, 'sit', 'front'), st(id, 'sit', 'back')])
    }
  } else if (page === 'b') {
    // moods across front, sit and back for four looks
    const moods: Mood[] = ['none', 'think', 'wait', 'blocked', 'done', 'celebrate', 'fail']
    for (const id of [0, 3, 8, 9, 10, 11, 12]) {
      rows.push(moods.map((m) => st(id, 'stand', 'front', m, { t: 0.5 })))
      rows.push(moods.map((m) => st(id, 'sit', 'front', m, { t: 0.5 })))
      rows.push(moods.map((m) => st(id, 'stand', 'back', m, { t: 0.5 })))
    }
  } else {
    // theme uniforms
    for (const theme of ['tos', 'tng', 'xmas', 'batman']) {
      for (const id of [0, 3, 6, 7]) {
        const r: Cell[] = []
        for (const m of ['none', 'blocked', 'celebrate', 'fail'] as Mood[]) r.push(st(id, 'stand', 'front', m, { theme, t: 0.5 }))
        r.push(st(id, 'stand', 'back', 'none', { theme }), st(id, 'sit', 'front', 'none', { theme }), st(id, 'sit', 'back', 'none', { theme }), st(id, 'walk', 'front', 'none', { theme, t: 0.13 }))
        rows.push(r)
      }
    }
  }
  return rows
}

const rows = layout()
const cols = Math.max(...rows.map((r) => r.length))
canvas.width = cols * CW * Z
canvas.height = rows.length * CH * Z
const g = canvas.getContext('2d') as CanvasRenderingContext2D
g.imageSmoothingEnabled = false
g.scale(Z, Z)
rows.forEach((row, ry) => {
  row.forEach((c, cx) => {
    setTheme(c.theme ?? 'original')
    const x0 = cx * CW
    const y0 = ry * CH
    g.fillStyle = (cx + ry) % 2 === 0 ? '#3a4150' : '#353b49'
    g.fillRect(x0, y0, CW, CH)
    const s: SpriteState = { pose: c.pose, view: c.view, flip: !!c.flip, t: c.t ?? 0.5, mood: c.mood, lift: 0 }
    drawCharacter(g, x0 + CW / 2, y0 + CH - 5, lookOf(c.id), s)
  })
})
;(window as unknown as { __sheetDone: boolean }).__sheetDone = true
