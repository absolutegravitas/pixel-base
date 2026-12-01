// Ambient life: things that happen in a themed office that no agent caused. Each theme can supply an
// Ambient that runs its own little events (visitors beaming in, a crowd flooding the floor, lights
// flickering, a viewscreen call) and hands the world non-agent avatars ("actors") to draw, plus effect
// layers behind and in front of the scene. Actors are never agents: they are not listed in the Agents dock,
// cannot be selected and carry no status.
//
// The world calls update() once per frame, drawBack() after the picture (office base or cutaway) and
// before the furniture and crew, then draws actors depth-sorted with the crew, then drawFront() on top
// (flashes, dimming, banners). Everything draws in logical office-bitmap pixels (the context is already
// scaled for 2x), in the same space as the base canvas.

import type { Look, Mood, Pose } from './character'
import type { Cutaway } from './cutaway'

type Ctx = CanvasRenderingContext2D

export interface Actor {
  id: string
  /** Where the actor stands in the office view, in grid units. */
  gx: number
  gy: number
  /** Where the actor stands in the cutaway view: feet, in office bitmap pixels. */
  x: number
  y: number
  look: Look
  pose: Pose
  view: 'front' | 'back'
  flip: boolean
  mood: Mood
  /** Seconds; drives the walk cycle, blinking and so on. */
  t: number
  /** 0..1, for fading in and out. */
  alpha: number
  /** Size relative to a crew member in the same view (1 = same). */
  scale: number
  /** Extra drawing in the actor's own space (feet at 0,0; units are the view's logical pixels), e.g. a held phaser. */
  after?: (ctx: Ctx, scale: number) => void
}

export interface AmbientEnv {
  /** Office bitmap size and origin (project() minus these gives bitmap pixels). */
  width: number
  height: number
  minX: number
  minY: number
  /** True while the cutaway is the visible view. */
  cut: boolean
  cutaway: Cutaway | null
  /** Seconds since the page started (wall clock; keeps running while the sim is paused). */
  now: number
}

export interface Ambient {
  update(dt: number, env: AmbientEnv): void
  actors(): Actor[]
  drawBack?(ctx: Ctx, env: AmbientEnv): void
  drawFront?(ctx: Ctx, env: AmbientEnv): void
}

export type AmbientFactory = () => Ambient

/** An ambient that does nothing; handy as a starting point. */
export function nullAmbient(): Ambient {
  return { update: () => undefined, actors: () => [] }
}

/** Convenience for building an actor with sensible defaults. */
export function makeActor(partial: Pick<Actor, 'id' | 'look'> & Partial<Actor>): Actor {
  return { gx: 0, gy: 0, x: 0, y: 0, pose: 'stand', view: 'front', flip: false, mood: 'none', t: 0, alpha: 1, scale: 1, ...partial }
}
