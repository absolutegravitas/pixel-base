// Native 2x character art. Everything here is drawn on a half-pixel grid ("hp": 1 logical pixel = 2 hp):
// a standing character is about 48 hp (24 logical px) tall, the same size the office has always used,
// but with real detail: shaded limbs and clothes, jaw and ears, eyes with highlights, brows, hair
// strands and highlights, cuffs, hands and shoes. A dark outline in each edge's own colour goes on at
// the end. The same function draws every pose, view, mood, hairstyle, accessory and outfit.

import { shade } from './gfx'
import type { Look, Mood, SpriteState } from './character'

// Sprite box in logical pixels, and the feet anchor inside it.
export const HW = 32
export const HH = 44
const AX = 16
const AY = 36
const W = HW * 2
const H = HH * 2
const GX = AX * 2
const GY = AY * 2

const INK = '#1d2230'
const MOUTH = '#8a2f3a'

let cv: { c: HTMLCanvasElement; g: CanvasRenderingContext2D } | null = null

function mix(a: string, b: string, t: number): string {
  const pa = parseInt(a.slice(1), 16)
  const pb = parseInt(b.slice(1), 16)
  const ch = (s: number): number => Math.round(((pa >> s) & 255) * (1 - t) + ((pb >> s) & 255) * t)
  return `#${((1 << 24) | (ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).slice(1)}`
}

/** Dark line of each neighbour's own colour round the silhouette (alpha < 200 counts as empty). */
function outline(px: Uint32Array, w: number, h: number): void {
  const out: Array<[number, number]> = []
  const lum = (v: number): number => (v & 255) + ((v >> 8) & 255) + ((v >> 16) & 255)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (px[y * w + x] >>> 24 >= 200) continue
      let n = 0
      for (const [dx, dy] of [[0, -1], [1, 0], [-1, 0], [0, 1]]) {
        const nx = x + dx
        const ny = y + dy
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue
        const v = px[ny * w + nx]
        if (v >>> 24 >= 200 && (n === 0 || lum(v) < lum(n))) n = v
      }
      if (n) {
        const r = Math.round((n & 255) * 0.34)
        const g = Math.round(((n >> 8) & 255) * 0.34)
        const b = Math.round(((n >> 16) & 255) * 0.4)
        out.push([y * w + x, (255 << 24) | (b << 16) | (g << 8) | r])
      }
    }
  }
  for (const [i, v] of out) px[i] = v
}

type Paint = (color: string, x: number, z: number, w: number, h: number) => void

/** Draw a character with its feet at (x, y) in the context's pixel space. About 24 px tall. */
export function drawSprite(ctx: CanvasRenderingContext2D, x: number, y: number, look: Look, s: SpriteState): void {
  if (!cv) {
    const c = document.createElement('canvas')
    c.width = W
    c.height = H
    const g = c.getContext('2d', { willReadFrequently: true })
    if (!g) throw new Error('2D canvas is not available')
    g.imageSmoothingEnabled = false
    cv = { c, g }
  }
  const { c, g } = cv
  g.clearRect(0, 0, W, H)
  render(g, look, s)
  const img = g.getImageData(0, 0, W, H)
  outline(new Uint32Array(img.data.buffer), W, H)
  g.putImageData(img, 0, 0)
  ctx.drawImage(c, Math.round(x) - AX, Math.round(y) - AY, HW, HH)
}

function render(g: CanvasRenderingContext2D, look: Look, s: SpriteState): void {
  const sgn = s.flip ? -1 : 1
  const lift = Math.round(s.lift) * 2
  /** Paint a rectangle in hp: x from the centre (towards the character's right), z up from the feet. */
  const P: Paint = (color, x, z, w, h) => {
    g.fillStyle = color
    g.fillRect(GX + (sgn > 0 ? x : -(x + w)), GY - lift - (z + h), w, h)
  }
  const ground: Paint = (color, x, z, w, h) => {
    g.fillStyle = color
    g.fillRect(GX + (sgn > 0 ? x : -(x + w)), GY - (z + h), w, h)
  }

  const frame = Math.floor(s.t * 8) % 4
  const seated = s.pose === 'sit'
  const walking = s.pose === 'walk'
  const front = s.view === 'front'
  const woman = look.body === 'f'
  const outfit = look.outfit ?? 'suit'
  const skin = look.skin
  const skinD = shade(skin, 0.84)
  const skinL = shade(skin, 1.07)

  if (!seated) {
    ground('rgba(10,12,24,0.3)', -8, 0, 16, 2)
    ground('rgba(10,12,24,0.3)', -6, -2, 12, 2)
  }

  const hip = seated ? 8 : 10
  const bob = walking && frame % 2 === 1 ? 2 : 0
  const base = hip + bob
  const headZ = base + 16

  let hdx = 0
  if (s.mood === 'blocked') hdx = Math.floor(s.t * 12) % 2 === 0 ? -2 : 2
  else if (s.pose === 'stand' && s.mood === 'none' && Math.floor(s.t * 0.8) % 4 === 3) hdx = 2
  const blink = Math.floor(s.t * 3.3) % 11 === 0

  // --- cape (batman), behind the body in front view ---------------------------------------------
  const cape = outfit === 'batman' ? shade(look.jacket, 0.4) : ''
  if (cape && front) {
    P(cape, -12, base - 4, 24, 22)
    P(shade(cape, 1.7), -12, base - 4, 2, 22)
    P(shade(cape, 0.7), 9, base - 4, 3, 22)
    P(shade(cape, 0.75), -12, base - 4, 24, 2)
  }

  // --- legs / skirt ---------------------------------------------------------------------------
  if (!seated) {
    const liftL = walking && frame === 1 ? 4 : 0
    const liftR = walking && frame === 3 ? 4 : 0
    const shoe = look.shoes
    const shoeHi = shade(shoe, 1.6)
    if (woman) {
      for (const [x0, lf] of [[-6, liftL], [2, liftR]] as Array<[number, number]>) {
        P(skin, x0, 3 + lf, 4, 5)
        P(skinD, x0 + 3, 3 + lf, 1, 5)
        P(shoe, x0 - 1, lf, 6, 3)
        P(shoeHi, x0 - 1, lf + 2, 4, 1)
        P(shade(shoe, 0.7), x0 - 1, lf, 6, 1)
      }
      P(look.pants, -9, 6, 18, 6 + bob)
      P(shade(look.pants, 1.18), -9, 11 + bob, 18, 1)
      P(shade(look.pants, 0.78), -9, 6, 18, 2)
      P(shade(look.pants, 0.86), -4, 8, 1, 4 + bob)
      P(shade(look.pants, 0.86), 3, 8, 1, 4 + bob)
    } else {
      for (const [x0, lf] of [[-7, liftL], [1, liftR]] as Array<[number, number]>) {
        P(look.pants, x0, 3 + lf, 6, 8 - lf + bob)
        P(shade(look.pants, 1.15), x0, 9 + bob, 1, 2 - lf)
        P(shade(look.pants, 0.78), x0 + 5, 3 + lf, 1, 8 - lf + bob)
        P(shade(look.pants, 0.88), x0, 6 + lf, 6, 1) // knee crease
        P(look.shoes, x0 - 1, lf, 7, 3)
        P(shade(look.shoes, 1.6), x0 - 1, lf + 2, 5, 1)
        P(shade(look.shoes, 0.7), x0 - 1, lf, 7, 1)
      }
      P(look.pants, -7, 8, 14, 3 + bob)
    }
  } else {
    P(look.pants, -8, base - 3, 16, 4)
    P(shade(look.pants, 0.8), -8, base - 3, 16, 1)
  }

  // --- torso ----------------------------------------------------------------------------------
  const J = look.jacket
  const jD = shade(J, 0.78)
  const jL = shade(J, 1.18)
  P(J, -8, base, 16, 14)
  P(J, -7, base + 14, 14, 2) // rounded shoulders
  P(jL, -8, base + 2, 1, 11)
  P(jL, -7, base + 14, 5, 1)
  P(jD, 6, base, 2, 14)
  P(jD, 5, base + 14, 2, 1)
  P(shade(J, 0.7), -8, base, 16, 1) // hem
  P(shade(J, 0.9), -8, base + 1, 16, 1)
  P(skinD, -3, base + 15, 6, 3) // neck (head covers the top)
  P(skin, -3, base + 16, 5, 2)

  if (outfit === 'suit') {
    if (front) {
      if (woman) {
        P('#fbf6ee', -4, base + 12, 8, 4) // blouse collar
        P(shade('#fbf6ee', 0.88), -4, base + 12, 8, 1)
        P(skinD, -2, base + 14, 4, 2)
        P(look.accent, -2, base + 10, 4, 3) // bow
        P(look.accent, -4, base + 10, 2, 2)
        P(look.accent, 2, base + 10, 2, 2)
        P(shade(look.accent, 0.7), -1, base + 10, 2, 1)
        P(jD, -8, base + 6, 1, 1)
      } else {
        P('#fbf6ee', -4, base + 8, 8, 8) // shirt front
        P(shade('#fbf6ee', 0.88), -4, base + 8, 1, 8)
        P(shade(J, 0.85), -6, base + 6, 2, 10) // lapels
        P(shade(J, 0.85), 4, base + 6, 2, 10)
        P(jL, -6, base + 14, 2, 1)
        P(skinD, -2, base + 14, 4, 2)
        P(look.accent, -1, base + 2, 3, 12) // tie
        P(shade(look.accent, 0.7), -1, base + 12, 3, 2)
        P(shade(look.accent, 1.3), -1, base + 3, 1, 8)
        for (const z of [base + 3, base + 6]) P(shade(J, 0.6), 4, z, 1, 1) // buttons
        P(shade(J, 0.6), -5, base + 3, 3, 1) // pocket line
      }
    } else {
      if (woman) P(shade(J, 0.9), -8, base + 8, 16, 1)
      P(shade(J, 0.9), -1, base + 1, 1, 13) // back seam
      P(shade(J, 0.88), -8, base + 13, 16, 1)
    }
  } else {
    drawOutfit(P, look, outfit, front, base)
  }

  // --- arms -----------------------------------------------------------------------------------
  const sleeve = shade(J, 0.92)
  const sleeveD = shade(J, 0.7)
  const cuff = outfit === 'suit' ? '#fbf6ee' : shade(J, 0.7)
  const arm = (x0: number, zb: number, len: number): void => {
    P(sleeve, x0, zb, 3, len)
    P(sleeveD, x0 + (x0 < 0 ? 0 : 2), zb, 1, len)
    P(shade(J, 1.12), x0 + (x0 < 0 ? 2 : 0), zb + 1, 1, len - 2)
    P(cuff, x0, zb, 3, 1)
  }
  const hand = (x0: number, z0: number): void => {
    P(skin, x0, z0, 3, 3)
    P(skinD, x0, z0, 3, 1)
    P(skinL, x0 + 1, z0 + 2, 1, 1)
  }
  const armsUp = s.mood === 'done' || s.mood === 'celebrate'
  if (armsUp) {
    const alt = s.mood === 'celebrate' && frame % 2 === 0
    const lh = alt ? 18 : 12
    const rh = alt ? 12 : 18
    arm(-11, base + 6, lh)
    hand(-11, base + 6 + lh)
    arm(8, base + 6, rh)
    hand(8, base + 6 + rh)
  } else if (s.mood === 'fail') {
    arm(-11, base + 4, 14)
    arm(8, base + 4, 14)
    hand(-12, base + 18)
    hand(9, base + 18)
    P(skin, -12, base + 21, 2, 3)
    P(skin, 10, base + 21, 2, 3)
  } else if (s.mood === 'blocked') {
    const up = Math.floor(s.t * 6) % 2
    arm(-11, base + 4, 10 + up * 2)
    P(skin, -12, base + 14 + up * 2, 4, 4)
    P(skinD, -12, base + 14 + up * 2, 4, 1)
    P(skinD, -10, base + 15 + up * 2, 1, 2)
    arm(8, base + 4, 10 + (1 - up) * 2)
    P(skin, 8, base + 14 + (1 - up) * 2, 4, 4)
    P(skinD, 8, base + 14 + (1 - up) * 2, 4, 1)
    P(skinD, 10, base + 15 + (1 - up) * 2, 1, 2)
  } else if (s.mood === 'think' || s.mood === 'wait') {
    arm(-11, base + 2, 12)
    hand(-11, base - 1)
    arm(8, base + 2, 8)
    hand(8, base + 10)
  } else {
    const swing = walking ? [0, 2, 0, -2][frame] : 0
    const typing = seated ? (Math.floor(s.t * 6) % 2 === 0 ? 2 : 0) : 0
    arm(-11, base + 2 + swing - typing, 12)
    hand(-11, base - 1 + swing - typing)
    arm(8, base + 2 - swing, 12)
    hand(8, base - 1 - swing)
  }
  if (cape && !front) {
    P(cape, -10, base - 6, 20, 24)
    P(shade(cape, 1.6), 0, base - 6, 1, 24)
    P(shade(cape, 1.3), -10, base - 6, 1, 24)
    P(shade(cape, 0.7), 8, base - 6, 2, 24)
    P(shade(cape, 0.75), -10, base - 6, 20, 2)
  }

  // --- head -----------------------------------------------------------------------------------
  const hx = hdx
  const faceSkin = s.mood === 'blocked' ? mix(skin, '#ff6b5a', 0.55) : skin
  const faceD = shade(faceSkin, 0.86)
  const faceL = shade(faceSkin, 1.07)
  const z = headZ
  // jaw to crown, widest at the cheeks, rounded at chin and top
  P(faceSkin, -5 + hx, z, 10, 1)
  P(faceSkin, -7 + hx, z + 1, 14, 2)
  P(faceSkin, -9 + hx, z + 3, 18, 12)
  P(faceSkin, -8 + hx, z + 15, 16, 3)
  P(faceD, 6 + hx, z + 1, 2, 3) // jaw shade on the far side
  P(faceD, 8 + hx, z + 3, 1, 10)
  P(faceL, -9 + hx, z + 6, 1, 6)
  // ears
  P(faceSkin, -11 + hx, z + 6, 2, 5)
  P(faceSkin, 9 + hx, z + 6, 2, 5)
  P(faceD, -11 + hx, z + 7, 1, 3)
  P(faceD, 10 + hx, z + 7, 1, 3)

  if (front) drawFace(P, look, s, hx, z, blink, faceSkin, faceD)

  drawHair(P, look, front, hx, z)

  // --- accessories ----------------------------------------------------------------------------
  if (front && look.accessory === 'glasses') {
    const f = '#566078'
    for (const lx of [-9, 2]) {
      P(f, lx + hx, z + 6, 7, 1)
      P(f, lx + hx, z + 12, 7, 1)
      P(f, lx + hx, z + 7, 1, 5)
      P(f, lx + 6 + hx, z + 7, 1, 5)
      P('rgba(205,232,250,0.16)', lx + 1 + hx, z + 7, 5, 5)
      P('rgba(255,255,255,0.55)', lx + 2 + hx, z + 10, 2, 1)
    }
    P(f, -2 + hx, z + 10, 4, 1)
    P(f, -11 + hx, z + 10, 2, 1)
    P(f, 9 + hx, z + 10, 2, 1)
  }
  drawHat(P, look, front, hx, z)
  if (look.accessory === 'headset') {
    const hs = '#2b2f3a'
    const hl = '#6a7388'
    P(hs, -13 + hx, z + 6, 3, 8)
    P(hs, 10 + hx, z + 6, 3, 8)
    P(hl, -13 + hx, z + 12, 3, 1)
    P(hl, 10 + hx, z + 12, 3, 1)
    P(hs, -11 + hx, z + 18, 22, 2)
    P(hl, -8 + hx, z + 19, 12, 1)
    P(hs, -12 + hx, z + 14, 2, 5)
    P(hs, 10 + hx, z + 14, 2, 5)
    if (front) {
      P(hs, -11 + hx, z + 2, 2, 5)
      P(hs, -11 + hx, z + 2, 9, 1)
      P('#e86d5a', -12 + hx, z + 1, 3, 2)
    }
  }
  drawGear(P, look, front, hx, z, s.mood)

  // --- sparkles on a happy face ---------------------------------------------------------------
  if (s.mood === 'done' || s.mood === 'celebrate') {
    const on = Math.floor(s.t * 4) % 2 === 0
    sparkle(P, on ? '#ffe45c' : '#fff3a8', -18, z + 14)
    sparkle(P, on ? '#fff3a8' : '#ffe45c', 16, z + 6)
    sparkle(P, '#ffffff', -14, z + 20, true)
  }
}

function sparkle(P: Paint, color: string, x: number, z: number, small = false): void {
  if (small) {
    P(color, x, z, 1, 3)
    P(color, x - 1, z + 1, 3, 1)
    return
  }
  P(color, x, z - 2, 2, 6)
  P(color, x - 2, z, 6, 2)
  P(mix(color, '#ffffff', 0.6), x, z, 2, 2)
}

function drawFace(P: Paint, look: Look, s: SpriteState, hx: number, z: number, blink: boolean, faceSkin: string, faceD: string): void {
  const mood = s.mood
  const eyeL = -6 + hx
  const eyeR = 4 + hx
  const cheek = mix(look.skin, '#ff8a8a', 0.5)
  const brow = shade(look.hair, 0.85)
  // nose and soft cheeks on every face
  P(faceD, -1 + hx, z + 6, 2, 1)
  const eye = (ex: number, h: number): void => {
    P(INK, ex, z + 7, 2, h)
    if (h > 1) P('#ffffff', ex + 1, z + 7 + h - 2, 1, 1)
    if (h > 1) P('#4a5a82', ex, z + 7, 1, 1)
  }
  switch (mood) {
    case 'done':
    case 'celebrate': {
      for (const ex of [eyeL - 1, eyeR - 1]) {
        P(INK, ex, z + 8, 1, 1)
        P(INK, ex + 1, z + 9, 3, 1)
        P(INK, ex + 4, z + 8, 1, 1)
      }
      P(cheek, -9 + hx, z + 4, 3, 2)
      P(cheek, 6 + hx, z + 4, 3, 2)
      if (mood === 'celebrate') {
        P(MOUTH, -3 + hx, z + 1, 6, 1)
        P(MOUTH, -4 + hx, z + 2, 8, 3)
        P(MOUTH, -3 + hx, z + 5, 6, 1)
        P('#fbf6ee', -3 + hx, z + 4, 6, 1)
        P('#e8788a', -2 + hx, z + 1, 4, 2)
      } else {
        P(MOUTH, -3 + hx, z + 2, 6, 1)
        P(MOUTH, -5 + hx, z + 3, 2, 1)
        P(MOUTH, 3 + hx, z + 3, 2, 1)
        P('#e8788a', -2 + hx, z + 1, 4, 1)
      }
      break
    }
    case 'blocked': {
      for (const ex of [eyeL, eyeR]) {
        P(INK, ex, z + 7, 2, 3)
        P('#ffffff', ex + 1, z + 8, 1, 1)
      }
      P(INK, -9 + hx, z + 12, 3, 1)
      P(INK, -7 + hx, z + 11, 3, 1)
      P(INK, -4 + hx, z + 10, 3, 1)
      P(INK, 6 + hx, z + 12, 3, 1)
      P(INK, 4 + hx, z + 11, 3, 1)
      P(INK, 1 + hx, z + 10, 3, 1)
      P(MOUTH, -4 + hx, z + 1, 8, 4)
      P('#fbf6ee', -3 + hx, z + 3, 6, 2)
      P('#5a1e28', -3 + hx, z + 1, 6, 1)
      break
    }
    case 'fail': {
      P(INK, eyeL - 1, z + 9, 4, 1)
      P(INK, eyeR - 1, z + 9, 4, 1)
      const drop = Math.floor(s.t * 6) % 3
      for (const ex of [eyeL, eyeR + 1]) {
        P('#6fb9e6', ex, z + 5 - drop * 2, 1, 5)
        P('#bfe3f7', ex, z + 8 - drop * 2, 1, 1)
      }
      P(INK, -2 + hx, z + 2, 4, 1)
      P(INK, -3 + hx, z + 1, 1, 1)
      P(INK, 2 + hx, z + 1, 1, 1)
      P(MOUTH, -1 + hx, z + 1, 2, 1)
      break
    }
    case 'wait': {
      eye(eyeL, blink ? 1 : 4)
      eye(eyeR, blink ? 1 : 4)
      P(brow, -9 + hx, z + 12, 4, 1)
      P(brow, -6 + hx, z + 13, 2, 1)
      P(brow, 5 + hx, z + 12, 4, 1)
      P(brow, 4 + hx, z + 13, 2, 1)
      P(INK, -2 + hx, z + 2, 4, 1)
      P('#6fb9e6', 9 + hx, z + 11, 2, 4)
      P('#bfe3f7', 9 + hx, z + 13, 1, 1)
      P(cheek, -9 + hx, z + 4, 2, 1)
      P(cheek, 7 + hx, z + 4, 2, 1)
      break
    }
    default: {
      eye(eyeL, blink ? 1 : 4)
      eye(eyeR, blink ? 1 : 4)
      P(brow, -8 + hx, z + 12, 4, 1)
      P(brow, 4 + hx, z + 12, 4, 1)
      P(cheek, -9 + hx, z + 4, 3, 2)
      P(cheek, 6 + hx, z + 4, 3, 2)
      P('#b5654a', -2 + hx, z + 2, 4, 1)
      P(shade('#b5654a', 1.25), -1 + hx, z + 1, 2, 1)
      if (mood === 'think') {
        P(look.skin, 2 + hx, z, 6, 4) // hand at the chin
        P(faceD, 2 + hx, z, 6, 1)
        P(faceD, 4 + hx, z + 1, 1, 2)
        P(faceD, 6 + hx, z + 1, 1, 2)
      }
    }
  }
  void faceSkin
}

/** The torso details of a non-suit outfit (the plain torso is drawn by the caller). */
function drawOutfit(P: Paint, look: Look, outfit: NonNullable<Look['outfit']>, front: boolean, base: number): void {
  const J = look.jacket
  const dark = shade(J, 0.82)
  const light = shade(J, 1.2)
  switch (outfit) {
    case 'hoodie':
      P(dark, -8, base + 14, 16, 2) // hood bunched at the neck
      P(shade(J, 0.7), -7, base + 14, 14, 1)
      if (front) {
        P(dark, -4, base + 2, 8, 4) // kangaroo pocket
        P(shade(J, 0.65), -4, base + 5, 8, 1)
        P('#f4f6fa', -4, base + 6, 1, 8) // drawstrings
        P('#f4f6fa', 3, base + 6, 1, 8)
        P('#cfd4de', -4, base + 6, 1, 1)
        P('#cfd4de', 3, base + 6, 1, 1)
      } else {
        P(dark, -6, base + 6, 12, 8)
        P(light, -5, base + 12, 4, 1)
      }
      break
    case 'labcoat':
      if (front) {
        P(look.accent, -2, base + 8, 4, 8) // shirt under the coat
        P(shade(J, 0.82), 0, base, 1, 9) // centre seam
        P(shade(J, 0.85), -6, base + 4, 4, 4) // pocket
        P(shade(J, 0.7), -6, base + 7, 4, 1)
        P('#5a6a88', -6, base + 7, 1, 3) // pen
        P('#e0674a', -6, base + 9, 1, 1)
        P(shade(J, 0.9), -7, base + 10, 3, 6) // lapels
        P(shade(J, 0.9), 4, base + 10, 3, 6)
      } else {
        P(shade(J, 0.88), 0, base, 1, 14)
        P(shade(J, 0.9), -8, base + 4, 16, 1)
      }
      break
    case 'sweater':
      P(shade(J, 1.12), -5, base + 14, 10, 3) // turtleneck
      P(shade(J, 0.9), -5, base + 15, 10, 1)
      P(look.accent, -8, base + 8, 16, 2) // stripes
      P(look.accent, -8, base + 4, 16, 2)
      P(shade(look.accent, 0.8), -8, base + 8, 16, 1)
      P(shade(look.accent, 0.8), -8, base + 4, 16, 1)
      break
    case 'vest':
      if (front) {
        P(look.accent, -8, base, 6, 14) // vest panels over the shirt
        P(look.accent, 2, base, 6, 14)
        P(shade(look.accent, 1.2), -8, base + 12, 6, 2)
        P(shade(look.accent, 1.2), 2, base + 12, 6, 2)
        P('#f4f6fa', -8, base + 4, 6, 2) // reflective stripes
        P('#f4f6fa', 2, base + 4, 6, 2)
        P('#fbf6ee', -2, base + 12, 4, 4) // collar
        P(skinD(look), -1, base + 14, 2, 2)
      } else {
        P(look.accent, -8, base, 16, 14)
        P('#f4f6fa', -8, base + 4, 16, 2)
        P(shade(look.accent, 0.85), -1, base, 2, 14)
      }
      break
    case 'tos':
      // Velour tunic: black collar and V trim, hem band, braid delta on the left chest.
      if (front) {
        P('#16181d', -4, base + 14, 8, 2)
        P('#16181d', -2, base + 12, 4, 2)
        P('#16181d', -8, base, 16, 2)
        P(skinD(look), -2, base + 14, 4, 2)
        P('#f0d46a', 2, base + 6, 6, 6) // badge
        P(shade('#f0d46a', 0.82), 5, base + 6, 3, 6)
        P(J, 4, base + 6, 2, 3)
        P('#16181d', -8, base + 12, 2, 2)
        P(shade(J, 0.72), -1, base + 2, 1, 10)
      } else {
        P('#16181d', -6, base + 14, 12, 2)
        P('#16181d', -8, base, 16, 2)
      }
      break
    case 'tng':
      // Black shoulders and collar over the division colour, gold-and-silver comm badge.
      P('#16181d', -8, base + 10, 16, 6)
      P('#16181d', -7, base + 14, 14, 2)
      P('#16181d', -8, base, 16, 2)
      P('#2a2e38', -8, base + 14, 3, 1)
      if (front) {
        P(J, -2, base + 10, 4, 2)
        P('#f0d46a', 2, base + 6, 4, 5) // badge
        P('#d8dde6', 4, base + 7, 2, 2)
        P(shade('#f0d46a', 0.8), 2, base + 6, 4, 1)
        P(skinD(look), -2, base + 14, 4, 2)
      }
      break
    case 'xmas':
      // Knitted jumper: white collar, band and a zigzag, with a star.
      P('#f4f6fa', -5, base + 14, 10, 3)
      P(shade('#f4f6fa', 0.85), -5, base + 14, 10, 1)
      P('#f4f6fa', -8, base + 8, 16, 2)
      for (let i = 0; i < 8; i++) P(i % 2 === 0 ? '#f4f6fa' : shade(J, 0.8), -8 + i * 2, base + 5, 2, 2)
      P('#f4f6fa', -8, base, 16, 2)
      if (front) {
        P('#f2c230', -1, base + 10, 3, 3)
        P('#ffe27a', 0, base + 12, 1, 2)
      }
      break
    case 'trader':
      if (front) {
        P('#fbf6ee', -4, base + 8, 8, 8) // shirt front, open collar
        P(shade('#fbf6ee', 0.88), -4, base + 8, 1, 8)
        P(shade(J, 0.85), -6, base + 6, 2, 10) // coat lapels
        P(shade(J, 0.85), 4, base + 6, 2, 10)
        P(skinD(look), -2, base + 14, 4, 2)
        P(look.accent, -1, base + 4, 3, 10) // loosened tie, short
        P(shade(look.accent, 0.7), -1, base + 12, 3, 2)
        P('#fff7c2', 3, base + 7, 4, 5) // ID badge on a clip
        P('#2a2f3c', 4, base + 9, 2, 1)
        P('#cfd4de', 4, base + 12, 2, 1)
        P('#f4f6fa', -7, base + 5, 3, 2) // order slip in the pocket
        P('#d9544a', -6, base + 6, 1, 1)
      } else {
        P(shade(J, 0.9), -1, base + 1, 1, 13)
        P('#f4f6fa', 2, base + 4, 3, 2) // slips tucked in the belt
      }
      break
    case 'batman':
      if (front) {
        P('#e8b923', -8, base + 2, 16, 2) // utility belt
        P('#b8860b', -2, base + 2, 4, 2)
        P('#f2c230', -4, base + 6, 8, 6) // chest emblem
        P('#f2c230', -2, base + 12, 4, 2)
        P('#14161d', -2, base + 8, 4, 2)
        P('#14161d', -4, base + 10, 2, 2)
        P('#14161d', 2, base + 10, 2, 2)
        P(shade(J, 1.25), -8, base + 4, 16, 1)
      } else {
        P('#e8b923', -8, base + 2, 16, 2)
      }
      break
    default:
      break
  }
}

function skinD(look: Look): string {
  return shade(look.skin, 0.84)
}

/** Santa hat (Xmas) or cowl with ears (Batman), drawn over the hair. */
function drawGear(P: Paint, look: Look, front: boolean, hx: number, z: number, mood: Mood): void {
  if (look.outfit === 'xmas') {
    const red = '#d8353a'
    P('#f6f6f2', -11 + hx, z + 14, 22, 4) // fur band
    P('#dcdcd2', -11 + hx, z + 14, 22, 1)
    P(red, -9 + hx, z + 18, 18, 4)
    P(shade(red, 0.82), -9 + hx, z + 18, 18, 1)
    P(shade(red, 1.2), -8 + hx, z + 21, 6, 1)
    P(red, -7 + hx, z + 22, 14, 2)
    P(red, -3 + hx, z + 24, 10, 2)
    P(red, 5 + hx, z + 22, 5, 2)
    P(shade(red, 0.85), 8 + hx, z + 20, 3, 2)
    P('#f6f6f2', 9 + hx, z + 17, 4, 4) // pom-pom
    P('#dcdcd2', 9 + hx, z + 17, 4, 1)
    return
  }
  if (look.outfit !== 'batman') return
  const cowl = shade(look.jacket, 0.4)
  const cowlL = shade(cowl, 1.8)
  if (front) {
    P(cowl, -11 + hx, z + 6, 22, 10)
    P(cowl, -9 + hx, z + 16, 18, 4)
    P(cowl, -10 + hx, z + 20, 4, 4) // ears
    P(cowl, -10 + hx, z + 24, 2, 2)
    P(cowl, 6 + hx, z + 20, 4, 4)
    P(cowl, 8 + hx, z + 24, 2, 2)
    P(cowlL, -8 + hx, z + 18, 6, 1)
    P(cowl, -9 + hx, z + 4, 2, 3) // cheek cut
    P(cowl, 7 + hx, z + 4, 2, 3)
    const slit = mood === 'blocked' ? '#ff6b5a' : '#f4f6fa'
    const high = mood === 'done' || mood === 'celebrate' ? 2 : 0
    for (const ex of [-8, 2]) {
      P(slit, ex + hx, z + 8 + high, 6, 2)
      P(INK, ex + hx + 1, z + 8 + high, 4, 1)
      P('#ffffff', ex + hx + 1, z + 9 + high, 4, 1)
    }
    if (mood === 'blocked') {
      P(slit, -4 + hx, z + 10, 2, 1)
      P(slit, 2 + hx, z + 10, 2, 1)
    }
  } else {
    P(cowl, -9 + hx, z, 18, 20)
    P(cowl, -11 + hx, z + 2, 22, 14)
    P(cowl, -10 + hx, z + 20, 4, 4)
    P(cowl, -10 + hx, z + 24, 2, 2)
    P(cowl, 6 + hx, z + 20, 4, 4)
    P(cowl, 8 + hx, z + 24, 2, 2)
    P(cowlL, -6 + hx, z + 17, 6, 1)
    P(shade(cowl, 0.7), 4 + hx, z + 2, 5, 14)
  }
}

/** Beanie, beret or cap, drawn over the hair (looks that wear one use short hair). */
function drawHat(P: Paint, look: Look, front: boolean, hx: number, z: number): void {
  const c = look.hat ?? '#c0392b'
  const cL = shade(c, 1.25)
  const cD = shade(c, 0.78)
  switch (look.accessory) {
    case 'beanie':
      P(c, -11 + hx, z + 14, 22, 9)
      P(cL, -9 + hx, z + 20, 6, 1)
      for (let x = -10; x < 10; x += 3) P(cD, x + hx, z + 17, 1, 5) // knit ribs
      P(cD, -11 + hx, z + 14, 22, 4) // folded cuff
      P(shade(c, 0.6), -11 + hx, z + 14, 22, 1)
      P('#f4f6fa', -3 + hx, z + 23, 6, 5) // pom-pom
      P('#d8dde6', -3 + hx, z + 23, 6, 1)
      break
    case 'beret':
      P(c, -11 + hx, z + 14, 22, 4)
      P(c, -9 + hx, z + 18, 18, 2)
      P(c, -7 + hx, z + 20, 12, 2)
      P(cL, -6 + hx, z + 21, 5, 1)
      P(cD, -11 + hx, z + 14, 22, 1)
      P(c, 0 + hx, z + 22, 2, 2) // stalk
      P(c, -13 + hx, z + 14, 2, 2)
      break
    case 'cap':
      if (front) {
        P(c, -11 + hx, z + 16, 22, 4)
        P(c, -9 + hx, z + 20, 18, 2)
        P(cL, -8 + hx, z + 21, 6, 1)
        P(shade(c, 0.6), -13 + hx, z + 14, 26, 2) // brim
        P(shade(c, 0.85), -13 + hx, z + 15, 26, 1)
      } else {
        P(c, -11 + hx, z + 14, 22, 6)
        P(c, -9 + hx, z + 20, 18, 2)
        P(cL, -8 + hx, z + 21, 6, 1)
        P('#e8e8e8', -3 + hx, z + 15, 6, 2) // adjuster strap
      }
      break
  }
}

function drawHair(P: Paint, look: Look, front: boolean, hx: number, z: number): void {
  const h = look.hair
  const hL = shade(h, 1.55)
  const hM = shade(h, 1.25)
  const hD = shade(h, 0.72)
  const style = look.hairStyle
  if (!front) {
    // the back of the head is all hair
    P(h, -9 + hx, z + 1, 18, 18)
    P(h, -10 + hx, z + 3, 20, 14)
    P(h, -8 + hx, z + 19, 16, 2)
    P(hD, 5 + hx, z + 2, 4, 14)
    P(hD, -9 + hx, z + 1, 18, 2)
    P(hM, -6 + hx, z + 12, 3, 5)
    P(hL, -4 + hx, z + 18, 6, 1)
    P(hD, -1 + hx, z + 5, 1, 9)
    if (style === 'bob') {
      P(h, -11 + hx, z - 3, 22, 7)
      P(hD, -11 + hx, z - 3, 22, 1)
      P(hD, 6 + hx, z - 3, 4, 7)
    }
    if (style === 'long') {
      P(h, -11 + hx, z - 16, 22, 18)
      P(hD, 5 + hx, z - 16, 6, 18)
      P(hM, -7 + hx, z - 12, 3, 14)
      P(hD, -1 + hx, z - 14, 1, 14)
    }
    if (style === 'ponytail') {
      P(h, -2 + hx, z - 8, 5, 16)
      P(hD, 1 + hx, z - 8, 2, 16)
      P(hM, -2 + hx, z - 4, 1, 10)
      P('#d9486a', -3 + hx, z + 7, 7, 2)
    }
    if (style === 'bun') {
      P(h, -4 + hx, z + 20, 8, 5)
      P(hL, -3 + hx, z + 23, 3, 1)
      P(hD, 2 + hx, z + 20, 2, 4)
    }
    if (style === 'spiky') {
      P(h, -8 + hx, z + 20, 4, 3)
      P(h, -3 + hx, z + 20, 6, 5)
      P(h, 4 + hx, z + 20, 4, 3)
      P(h, -6 + hx, z + 23, 2, 2)
      P(h, 0 + hx, z + 25, 2, 2)
    }
    return
  }
  // cap of hair over the forehead, shared by most styles
  const cap = (fringe: boolean): void => {
    P(h, -9 + hx, z + 19, 18, 2)
    P(h, -10 + hx, z + 14, 20, 5)
    P(h, -9 + hx, z + 13, 18, 1)
    P(hL, -6 + hx, z + 19, 7, 1)
    P(hM, -8 + hx, z + 16, 5, 2)
    P(hD, 6 + hx, z + 14, 4, 5)
    P(hD, -9 + hx, z + 14, 18, 1)
    P(h, -10 + hx, z + 8, 2, 6) // sideburns
    P(h, 8 + hx, z + 8, 2, 6)
    P(hD, 9 + hx, z + 8, 1, 6)
    if (fringe) {
      P(h, -9 + hx, z + 12, 7, 2)
      P(h, 1 + hx, z + 12, 8, 2)
      P(h, -6 + hx, z + 11, 3, 1)
      P(h, 4 + hx, z + 11, 3, 1)
      P(hD, -9 + hx, z + 12, 7, 1)
      P(hD, 1 + hx, z + 12, 8, 1)
    }
  }
  switch (style) {
    case 'short':
      cap(true)
      break
    case 'side':
      cap(false)
      P(h, -10 + hx, z + 11, 14, 3)
      P(h, 3 + hx, z + 13, 6, 1)
      P(hD, -10 + hx, z + 11, 14, 1)
      P(hM, -6 + hx, z + 12, 4, 1)
      P(h, 5 + hx, z + 12, 4, 1)
      break
    case 'spiky':
      cap(true)
      P(h, -9 + hx, z + 21, 4, 3)
      P(h, -4 + hx, z + 21, 5, 5)
      P(h, 2 + hx, z + 21, 5, 3)
      P(h, 6 + hx, z + 21, 3, 2)
      P(h, -7 + hx, z + 24, 2, 2)
      P(h, -2 + hx, z + 26, 2, 2)
      P(hL, -3 + hx, z + 22, 1, 3)
      break
    case 'ponytail':
      cap(true)
      P(h, 10 + hx, z + 4, 4, 12)
      P(hD, 12 + hx, z + 4, 2, 12)
      P(hM, 10 + hx, z + 8, 1, 6)
      P('#d9486a', 10 + hx, z + 14, 4, 2)
      break
    case 'bob':
      cap(true)
      P(h, -12 + hx, z + 2, 4, 14)
      P(h, 8 + hx, z + 2, 4, 14)
      P(hD, 10 + hx, z + 2, 2, 14)
      P(hM, -12 + hx, z + 6, 1, 8)
      P(h, -12 + hx, z + 1, 24, 1)
      break
    case 'bun':
      cap(true)
      P(h, -4 + hx, z + 21, 8, 5)
      P(hL, -3 + hx, z + 24, 3, 1)
      P(hD, 2 + hx, z + 21, 2, 4)
      break
    case 'long':
      cap(true)
      P(h, -12 + hx, z - 14, 4, 30)
      P(h, 8 + hx, z - 14, 4, 30)
      P(hD, 10 + hx, z - 14, 2, 30)
      P(hM, -12 + hx, z - 6, 1, 18)
      break
  }
}
