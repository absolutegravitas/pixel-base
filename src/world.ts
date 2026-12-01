// Composites one frame of the office: base layer + furniture sprites + characters, depth sorted.
// The result lives in `canvas` (office bitmap coordinates); the camera just blits it.

import { bubbleFor, drawBubble, drawCharacter, drawConfetti, drawRing, drawTag, lookOf, STATUS_COLOR } from './character'
import type { BubbleKind } from './character'
import { drawPlate, project, RES } from './gfx'
import { ROOMS, roomAt, roomColors, roomName } from './rooms'
import type { RoomId } from './rooms'
import type { Cutaway } from './cutaway'
import type { Actor, Ambient, AmbientEnv } from './ambient'
import { motifFor } from './motifs'
import { getTheme } from './theme'
import type { Character, Sim } from './sim'
import type { Office, Prop } from './scene'

/** How see-through a ghost (no terminal, or idle crew) is drawn. */
export const GHOST_ALPHA = 0.5

export class World {
  readonly canvas: HTMLCanvasElement
  private readonly ctx: CanvasRenderingContext2D
  selectedId: string | null = null
  /** The theme's cutaway picture (ship, cave, workshop, tower), if it has one. */
  cutaway: Cutaway | null = null
  /** True while the cutaway is shown instead of the office. */
  cutView = false
  private slotMap = new Map<string, { x: number; y: number }>()
  /** The theme's own events and non-agent actors (see ambient.ts). */
  ambient: Ambient | null = null
  private ambientAt = 0

  constructor(
    public office: Office,
    readonly sim: Sim
  ) {
    this.canvas = document.createElement('canvas')
    this.canvas.width = office.width * RES
    this.canvas.height = office.height * RES
    const ctx = this.canvas.getContext('2d')
    if (!ctx) throw new Error('2D canvas is not available')
    ctx.imageSmoothingEnabled = false
    ctx.scale(RES, RES)
    this.ctx = ctx
  }

  private get cutting(): boolean {
    return this.cutView && this.cutaway !== null
  }

  /** How big a character is drawn: 1 in the office, smaller in a cutaway. */
  get charScale(): number {
    return this.cutting ? (this.cutaway as Cutaway).scale : 1
  }

  /** In a cutaway everyone stands in the room they are in, spread over that room's places. */
  private layoutSlots(): void {
    this.slotMap.clear()
    if (!this.cutaway) return
    const byRoom = new Map<RoomId, Character[]>()
    for (const ch of this.sim.chars.values()) {
      const id = roomAt(ch.gx, ch.gy).id
      const list = byRoom.get(id) ?? []
      list.push(ch)
      byRoom.set(id, list)
    }
    for (const [room, list] of byRoom) {
      list.sort((a, b) => (a.info.id < b.info.id ? -1 : 1))
      const places = this.cutaway.anchors[room]
      list.forEach((ch, i) => {
        const p = places.length ? places[i % places.length] : this.cutaway?.plates[room] ?? { x: 0, y: 0 }
        // a little offset when more characters than places share a room, so nobody hides behind another
        const lap = places.length ? Math.floor(i / places.length) : 0
        this.slotMap.set(ch.info.id, { x: p.x + lap * 5, y: p.y + lap * 1.5 })
      })
    }
  }

  /** Feet position of a character in bitmap coordinates. */
  feet(ch: Character): { x: number; y: number } {
    if (this.cutting) {
      let p = this.slotMap.get(ch.info.id)
      if (!p) {
        this.layoutSlots()
        p = this.slotMap.get(ch.info.id)
      }
      if (p) return p
    }
    const p = project(ch.gx, ch.gy, 0)
    return { x: p.x - this.office.minX, y: p.y - this.office.minY }
  }

  /** The character under a bitmap-space point, nearest to the camera first. */
  hitTest(wx: number, wy: number): string | null {
    let best: Character | null = null
    for (const ch of this.sim.chars.values()) {
      const f = this.feet(ch)
      const k = this.charScale
      if (wx >= f.x - 8 * k && wx <= f.x + 8 * k && wy >= f.y - 28 * k && wy <= f.y + 3) {
        if (!best || ch.gx + ch.gy > best.gx + best.gy) best = ch
      }
    }
    return best ? best.info.id : null
  }

  private ambientEnv(): AmbientEnv {
    const o = this.office
    return { width: o.width, height: o.height, minX: o.minX, minY: o.minY, cut: this.cutting, cutaway: this.cutaway, now: performance.now() / 1000 }
  }

  /** Steps the ambient layer by the real time since the last frame. */
  private stepAmbient(): AmbientEnv {
    const env = this.ambientEnv()
    const dt = this.ambientAt ? Math.min(0.1, Math.max(0, env.now - this.ambientAt)) : 0
    this.ambientAt = env.now
    this.ambient?.update(dt, env)
    return env
  }

  private drawActor(a: Actor, x: number, y: number, k: number): void {
    const { ctx } = this
    ctx.globalAlpha = a.alpha
    if (k < 1) ctx.imageSmoothingEnabled = true
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(k, k)
    drawCharacter(ctx, 0, 0, a.look, { pose: a.pose, view: a.view, flip: a.flip, t: a.t, mood: a.mood, lift: 0 })
    a.after?.(ctx, k)
    ctx.restore()
    ctx.imageSmoothingEnabled = false
    ctx.globalAlpha = 1
  }

  /** One frame of the cutaway: the picture, the crew in their rooms, plates, bubbles and tags. */
  private composeCut(cut: Cutaway): void {
    const { ctx, office } = this
    ctx.clearRect(0, 0, office.width, office.height)
    ctx.drawImage(cut.canvas, 0, 0, office.width, office.height)
    const env = this.stepAmbient()
    this.ambient?.drawBack?.(ctx, env)
    this.layoutSlots()
    const k = cut.scale
    const chars = [...this.sim.chars.values()].sort((a, b) => this.feet(a).y - this.feet(b).y)
    for (const ch of chars) {
      const f = this.feet(ch)
      if (ch.info.ghost) ctx.globalAlpha = GHOST_ALPHA
      if (k < 1) ctx.imageSmoothingEnabled = true
      ctx.save()
      ctx.translate(f.x, f.y)
      ctx.scale(k, k)
      drawCharacter(ctx, 0, 0, lookOf(ch.lookId), { pose: 'stand', view: 'front', flip: false, t: ch.t, mood: ch.mood, lift: this.lift(ch) })
      ctx.restore()
      ctx.imageSmoothingEnabled = false
      ctx.globalAlpha = 1
    }
    for (const a of [...(this.ambient?.actors() ?? [])].sort((p, q) => p.y - q.y)) this.drawActor(a, a.x, a.y, cut.scale * a.scale)
    motifFor(getTheme().id)?.overlay?.(ctx, performance.now() / 1000, office.width, office.height)
    this.ambient?.drawFront?.(ctx, env)
    for (const r of ROOMS) {
      const p = cut.plates[r.id]
      if (p) drawPlate(ctx, roomName(r.id), p.x, p.y, roomColors(r.id).accent)
    }
    for (const ch of chars) {
      const f = this.feet(ch)
      const top = f.y - 26 * k - this.lift(ch) * k
      const kind: BubbleKind | null = bubbleFor(ch.mood) ?? (ch.info.details && ch.age < 6 ? 'new' : null)
      if (kind) drawBubble(ctx, f.x, top, kind, ch.t)
      if (ch.mood === 'celebrate') drawConfetti(ctx, f.x, f.y - this.lift(ch) * k, ch.t)
      if (ch.info.ghost) ctx.globalAlpha = GHOST_ALPHA
      drawTag(ctx, ch.info.tag ?? ch.info.name, f.x, f.y + 3, STATUS_COLOR[ch.info.status], ch.info.id === this.selectedId)
      ctx.globalAlpha = 1
    }
  }

  compose(): void {
    if (this.cutting) return this.composeCut(this.cutaway as Cutaway)
    const { ctx, office } = this
    ctx.clearRect(0, 0, office.width, office.height)
    ctx.drawImage(office.base, 0, 0, office.width, office.height)
    const tAnim = performance.now() / 1000
    const wallAnim = motifFor(getTheme().id)?.wallAnimated
    if (wallAnim) {
      ctx.save()
      ctx.translate(-office.minX, -office.minY)
      wallAnim(ctx, tAnim)
      ctx.restore()
    }
    const env = this.stepAmbient()
    this.ambient?.drawBack?.(ctx, env)

    // Selection ring goes on the floor, under everything standing on it.
    const sel = this.selectedId ? this.sim.chars.get(this.selectedId) : undefined
    if (sel) {
      const f = this.feet(sel)
      drawRing(ctx, f.x, f.y, '#fdfdfd')
    }

    const props = office.props
    const slots: Character[][] = Array.from({ length: props.length + 1 }, () => [])
    for (const ch of this.sim.chars.values()) slots[slotFor(props, ch)].push(ch)
    // Non-agent actors stand in the same depth order as the crew.
    const actorSlots: Actor[][] = Array.from({ length: props.length + 1 }, () => [])
    for (const a of this.ambient?.actors() ?? []) actorSlots[slotFor(props, { gx: a.gx, gy: a.gy, seated: false, seatKey: 0 } as unknown as Character)].push(a)

    for (let i = 0; i <= props.length; i++) {
      const row: Array<{ d: number; draw: () => void }> = []
      for (const ch of slots[i]) row.push({ d: ch.gx + ch.gy, draw: () => this.drawChar(ch) })
      for (const a of actorSlots[i]) {
        row.push({
          d: a.gx + a.gy,
          draw: () => {
            const p = project(a.gx, a.gy, 0)
            this.drawActor(a, p.x - office.minX, p.y - office.minY, a.scale)
          }
        })
      }
      row.sort((p, q) => p.d - q.d)
      for (const r of row) r.draw()
      if (i < props.length) {
        ctx.drawImage(props[i].sprite, props[i].sx, props[i].sy, props[i].sprite.width / RES, props[i].sprite.height / RES)
        const anim = props[i].animate
        if (anim) {
          ctx.save()
          ctx.translate(-office.minX, -office.minY)
          anim(ctx, tAnim)
          ctx.restore()
        }
      }
    }

    // Weather (snow, rain) falls in front of the furniture and the crew.
    motifFor(getTheme().id)?.overlay?.(ctx, performance.now() / 1000, office.width, office.height)
    this.ambient?.drawFront?.(ctx, env)

    // Overlays: room plates, bubbles, name tags and confetti stay readable on top.
    for (const r of ROOMS) {
      const p = project(r.label.gx, r.label.gy, 0)
      drawPlate(ctx, roomName(r.id), p.x - office.minX, p.y - office.minY, roomColors(r.id).accent)
    }
    for (const ch of this.sim.chars.values()) {
      const f = this.feet(ch)
      const top = f.y - (ch.pose === 'sit' ? 24 : 26) - this.lift(ch)
      // A sprout marks an agent Orca just reported (live mode only), until it has something to say.
      const kind: BubbleKind | null = bubbleFor(ch.mood) ?? (ch.info.details && ch.age < 6 ? 'new' : null)
      if (kind) drawBubble(ctx, f.x, top, kind, ch.t)
      if (ch.mood === 'celebrate') drawConfetti(ctx, f.x, f.y - this.lift(ch), ch.t)
      if (ch.info.ghost) ctx.globalAlpha = GHOST_ALPHA
      drawTag(ctx, ch.info.tag ?? ch.info.name, f.x, f.y + 4, STATUS_COLOR[ch.info.status], ch.info.id === this.selectedId)
      ctx.globalAlpha = 1
    }
  }

  /**
   * Where the message above a character's head is anchored, in world pixels: just above the icon
   * bubble when it has one, else just above the head.
   */
  noteAnchor(ch: Character): { x: number; y: number } {
    const f = this.feet(ch)
    const k = this.charScale
    const top = f.y - (this.cutting ? 26 : ch.pose === 'sit' ? 24 : 26) * k - this.lift(ch) * k
    const bubble = bubbleFor(ch.mood) ?? (ch.info.details && ch.age < 6 ? 'new' : null)
    return { x: f.x, y: top - (bubble ? 18 : 3) }
  }

  private lift(ch: Character): number {
    if (ch.info.status !== 'celebrating' || ch.seated || ch.mode === 'walking') return 0
    return Math.round(Math.abs(Math.sin(ch.t * 7)) * 5)
  }

  private drawChar(ch: Character): void {
    const f = this.feet(ch)
    if (ch.info.ghost) this.ctx.globalAlpha = GHOST_ALPHA
    drawCharacter(this.ctx, f.x, f.y, lookOf(ch.lookId), {
      pose: ch.pose,
      view: ch.view,
      flip: ch.flip,
      t: ch.t,
      mood: ch.mood,
      lift: this.lift(ch)
    })
    this.ctx.globalAlpha = 1
  }
}

/**
 * Index of the prop this character must be drawn *before* (props.length = in front of everything).
 * Seated characters sort by the chair's depth key; walkers go behind the first prop whose far
 * corner is beyond them on both axes.
 */
function slotFor(props: Prop[], ch: Character): number {
  if (ch.seated) {
    const k = ch.seatKey
    for (let i = 0; i < props.length; i++) if (props[i].key > k) return i
    return props.length
  }
  for (let i = 0; i < props.length; i++) {
    const r = props[i].rect
    if (ch.gx < r.gx + r.w && ch.gy < r.gy + r.d) return i
  }
  return props.length
}
