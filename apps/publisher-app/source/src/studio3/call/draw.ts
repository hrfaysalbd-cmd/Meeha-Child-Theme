/** r71 — paints a recorded call: twelve settings, five kinds of sound waves, light that follows the talk. */
import type { Picture } from '../../lib/videoEdit/draw'
import type { Rect } from '../../lib/videoEdit/timeline'
import { cutLines } from '../lines'
import { around, bnDigits, box, clamp, clipTo, disc, ease, icon, inkOn, inn, lerp, mixHex, poly, rgba, ring, rnd, TAU, trail, wave as swing, widthOf, words, type Draw, type Pt } from '../motion/kit'
import { roundRect, type Ctx } from '../../lib/videoEdit/motion'
import { levelAt, speaking, turnAt, type CallData, type Caller, type CallTalk } from './data'

export interface CallScene {
  c: CallData
  talk?: CallTalk
  /** Second of the recording, seconds since the clip began, length of the clip and the recording. */
  T: number
  t: number
  dur: number
  total: number
  photo: (id: string) => Picture | null
}
interface G extends Omit<Draw, 'd'> {
  s: CallScene
  c: CallData
  tall: boolean
  /** How much each is speaking, and how loud it is now. */
  act: [number, number]
  loud: number
  who: [Caller, Caller]
}
interface Zones {
  head: Rect
  pics: Rect
  wave: Rect
  cap: Rect
  foot: Rect
}

const clock = (t: number) => {
  const n = Math.max(0, Math.floor(t))
  const h = Math.floor(n / 3600)
  const m = Math.floor((n % 3600) / 60)
  return bnDigits(`${h ? `${h}:${String(m).padStart(2, '0')}` : m}:${String(n % 60).padStart(2, '0')}`)
}

export function drawCall(ctx: Ctx, r: Rect, s: CallScene) {
  const u = Math.min(r.w, r.h) / 1080
  const [W, H] = [r.w / u, r.h / u]
  const { c } = s
  const talk = speaking(s.talk, s.T)
  const ink = inkOn(c.bg)
  ctx.save()
  ctx.beginPath()
  ctx.rect(r.x, r.y, r.w, r.h)
  ctx.clip()
  ctx.translate(r.x, r.y)
  ctx.scale(u, u)
  const g: G = { ctx, W, H, t: s.t, dur: s.dur, col: c.bg, ink, k: u * ctx.getTransform().a / u, s, c, tall: H > W * 0.95, act: talk, loud: levelAt(s.talk, s.T), who: [c.a, c.b] }
  STYLES[c.style](g, zones(g))
  ctx.restore()
}

function zones(g: G): Zones {
  const { W, H, c, tall } = g
  const roomy = H > 1500
  const M = tall ? 54 : 70
  const head = c.title || c.kicker ? (c.title ? (tall ? (roomy ? 290 : 200) : 170) : 104) : tall ? 60 : 44
  const foot = (c.player ? 66 : 0) + (c.note ? 50 : 0) + (roomy ? 150 : 30)
  const says = c.lines && !!g.s.talk?.turns.some((x) => x.text)
  const cap = says ? (tall ? (roomy ? 250 : 160) : 130) : 0
  const wave = c.waveAt === 'mid' && !tall ? 0 : tall ? (roomy ? 210 : 130) : 130
  const picH = H - head - foot - cap - wave
  const y = head
  const x = M
  const w = W - M * 2
  const pics = { x, y, w, h: picH }
  if (c.waveAt === 'mid' && !tall) return { head: { x, y: 0, w, h: head }, pics, wave: { x: W / 2 - 190, y: y + picH * 0.5 - 110, w: 380, h: 220 }, cap: { x, y: y + picH, w, h: cap }, foot: { x, y: H - foot, w, h: foot } }
  const wy = c.waveAt === 'mid' ? y + picH : y + picH + cap
  return { head: { x, y: 0, w, h: head }, pics, wave: { x, y: wy + 14, w, h: wave - 28 }, cap: { x, y: c.waveAt === 'mid' ? wy + wave : y + picH, w, h: cap }, foot: { x, y: H - foot, w, h: foot } }
}

// ---- parts ----

/** A person's picture filling a box, dimmed while the other one speaks. */
function face(g: G, i: 0 | 1, b: Rect, o: { r?: number; circle?: boolean; dim?: number; z?: number } = {}) {
  const { ctx, c } = g
  const p = g.who[i]
  const pic = p.photo ? g.s.photo(p.photo) : null
  const rad = o.circle ? Math.min(b.w, b.h) / 2 : (o.r ?? 0)
  clipTo(ctx, b.x, b.y, b.w, b.h, rad, () => {
    if (pic) {
      const src = p.hide ? blurred(p.photo, pic) : pic
      // a slow breath, stronger while speaking
      const z = p.z * (o.z ?? 1) * (1.02 + 0.02 * swing(g.t + i * 3, 11) + 0.02 * g.act[i])
      const k = Math.max(b.w / src.w, b.h / src.h) * z
      const [w, h] = [src.w * k, src.h * k]
      ctx.imageSmoothingEnabled = true
      ctx.drawImage(src.src, b.x + (b.w - w) * p.x, b.y + (b.h - h) * p.y, w, h)
    } else {
      const bg = ctx.createLinearGradient(b.x, b.y, b.x, b.y + b.h)
      bg.addColorStop(0, mixHex(p.color, '#FFFFFF', 0.12))
      bg.addColorStop(1, mixHex(p.color, '#0B1420', 0.55))
      ctx.fillStyle = bg
      ctx.fillRect(b.x, b.y, b.w, b.h)
      const m = Math.min(b.w, b.h)
      const [cx, base] = [b.x + b.w / 2, b.y + b.h]
      ctx.fillStyle = 'rgba(255,255,255,0.86)'
      const hr = m * 0.19
      const cy = Math.max(b.y + m * 0.36, base - m * 0.66)
      disc(ctx, cx, cy, hr, 'rgba(255,255,255,0.86)')
      ctx.beginPath()
      ctx.ellipse(cx, cy + hr * 2.9, hr * 1.95, hr * 1.6, 0, Math.PI, TAU)
      ctx.lineTo(cx + hr * 1.95, base + 4)
      ctx.lineTo(cx - hr * 1.95, base + 4)
      ctx.closePath()
      ctx.fill()
    }
    const off = c.light * (1 - g.act[i])
    if (off > 0.01) {
      ctx.fillStyle = `rgba(4,8,16,${(o.dim ?? 0.6) * off})`
      ctx.fillRect(b.x, b.y, b.w, b.h)
    }
    // the light on the one who speaks breathes with the voice
    const lit = c.light * g.act[i]
    if (lit > 0.02) {
      const gl = ctx.createRadialGradient(b.x + b.w / 2, b.y, 0, b.x + b.w / 2, b.y, Math.max(b.w, b.h))
      gl.addColorStop(0, `rgba(255,246,225,${0.2 * lit * (0.5 + 0.8 * g.loud)})`)
      gl.addColorStop(1, 'rgba(255,246,225,0)')
      ctx.fillStyle = gl
      ctx.fillRect(b.x, b.y, b.w, b.h)
    }
  })
}
const small = new Map<string, Picture>()
/** A hidden face: only soft patches of colour are left. */
function blurred(id: string, pic: Picture): Picture {
  const key = `${id}:${pic.w}x${pic.h}`
  const have = small.get(key)
  if (have) return have
  const shrink = (src: CanvasImageSource, w: number, h: number) => {
    const cv = document.createElement('canvas')
    cv.width = w
    cv.height = h
    const x = cv.getContext('2d')!
    x.imageSmoothingQuality = 'high'
    x.drawImage(src, 0, 0, w, h)
    return cv
  }
  const ar = pic.h / pic.w
  const tiny = shrink(shrink(pic.src, 64, Math.max(1, Math.round(64 * ar))), 9, Math.max(1, Math.round(9 * ar)))
  const cv = shrink(shrink(tiny, 48, Math.max(1, Math.round(48 * ar))), 480, Math.max(1, Math.round(480 * ar)))
  const out = { src: cv, w: cv.width, h: cv.height }
  if (small.size > 12) small.clear()
  small.set(key, out)
  return out
}

/** Coloured light round a box while its person speaks. */
function halo(g: G, i: 0 | 1, b: Rect, r: number, w = 8) {
  const { ctx, c } = g
  const p = g.who[i]
  const on = g.act[i]
  const lit = on * (0.45 + 0.75 * g.loud) * c.light
  if (lit > 0.02) {
    ctx.save()
    ctx.shadowColor = rgba(p.color, Math.min(1, lit))
    ctx.shadowBlur = (30 + 60 * g.loud) * g.k
    roundRect(ctx, b.x, b.y, b.w, b.h, r)
    ctx.fillStyle = p.color
    ctx.fill()
    ctx.restore()
  }
  roundRect(ctx, b.x - w / 2, b.y - w / 2, b.w + w, b.h + w, r + w / 2)
  ctx.lineWidth = w
  ctx.strokeStyle = mixHex(mixHex(p.color, c.bg, 0.55), p.color, Math.max(on, 1 - c.light))
  ctx.stroke()
}

function ground(g: G, glow = 1) {
  const { ctx, W, H, c } = g
  ctx.fillStyle = c.bg
  ctx.fillRect(0, 0, W, H)
  const light = inkOn(c.bg) !== '#FFFFFF'
  // each side is lit in the colour of its person while they speak
  for (const i of [0, 1] as const) {
    const a = glow * c.light * (0.07 + g.act[i] * (0.16 + 0.24 * g.loud)) * (light ? 0.8 : 1)
    const x = g.tall ? W * (i ? 0.85 : 0.15) : W * (i ? 0.8 : 0.2)
    const y = H * 0.42
    const gr = ctx.createRadialGradient(x, y, 0, x, y, Math.max(W * 0.55, H * 0.5))
    gr.addColorStop(0, rgba(g.who[i].color, a))
    gr.addColorStop(1, rgba(g.who[i].color, 0))
    ctx.fillStyle = gr
    ctx.fillRect(0, 0, W, H)
  }
}

function heading(g: G, z: Rect, o: { ink?: string; tag?: string; al?: 'left' | 'center' } = {}) {
  const { ctx, c, t } = g
  if (!c.title && !c.kicker) return
  const ink = o.ink ?? g.ink
  const q = inn(t, 0.1, 0.5)
  const al = o.al ?? 'center'
  const cx = al === 'center' ? z.x + z.w / 2 : z.x
  const roomy = z.h > 250
  let y = roomy ? z.h - 212 : c.title ? 28 : 34
  ctx.save()
  ctx.globalAlpha *= q
  ctx.translate(0, (1 - q) * -20)
  if (c.kicker) {
    const px = 30
    const w = widthOf(ctx, c.kicker, px) + 76
    const x = al === 'center' ? cx - w / 2 : cx
    box(g as unknown as Draw, x, y, w, 50, 25, o.tag ?? '#CC2A1F')
    disc(ctx, x + 30, y + 25, 8 + 2 * swing(t, 1.1), '#FFFFFF')
    words(ctx, c.kicker, x + 50, y + 26, { px, max: z.w - 80, color: '#FFFFFF' })
    y += 58
  }
  if (c.title) words(ctx, c.title, cx, (y + z.h - 14) / 2, { px: roomy ? 58 : 50, max: z.w, lines: roomy ? 2 : z.h - y > 105 ? 2 : 1, al, color: ink, disp: true, from: 0.25, t })
  ctx.restore()
}

/** Name and identity; `al` is the side it stands on. */
function plate(g: G, i: 0 | 1, x: number, y: number, max: number, al: 'left' | 'center' | 'right', o: { ink?: string; bar?: boolean; px?: number } = {}) {
  const { ctx } = g
  const p = g.who[i]
  if (!p.name && !p.role) return 0
  const px = o.px ?? 38
  const ink = o.ink ?? g.ink
  ctx.save()
  ctx.globalAlpha *= inn(g.t, 0.45 + i * 0.12, 0.45)
  let h = 0
  if (p.name) h += words(ctx, p.name, x, y + px * 0.62, { px, max, al, color: ink }).px * 1.32
  if (p.role) h += words(ctx, p.role, x, y + h + px * 0.4, { px: px * 0.68, max, al, color: rgba(ink.length === 7 ? ink : '#FFFFFF', 0.78), w: 500 }).px * 1.3
  if (o.bar !== false) {
    const w = 64 + 46 * g.act[i]
    box(g as unknown as Draw, al === 'left' ? x : al === 'right' ? x - w : x - w / 2, y + h + 10, w, 6, 3, p.color)
  }
  ctx.restore()
  return h + 16
}

/** The sound itself: the middle is now, and what was just said runs out to both sides. */
function sound(g: G, b: Rect, o: { ink?: string; cols?: [string, string]; kind?: CallData['wave'] } = {}) {
  const { ctx, s } = g
  const kind = o.kind ?? g.c.wave
  const cols = o.cols ?? [g.who[0].color, g.who[1].color]
  const ink = o.ink ?? g.ink
  const idle = 0.3
  const step = kind === 'dots' ? 22 : kind === 'blocks' ? 26 : kind === 'bars' ? 17 : 9
  const n = Math.max(9, Math.floor(b.w / step)) | 1
  const mid = (n - 1) / 2
  const cy = b.y + b.h / 2
  const val = (i: number) => {
    const d = Math.abs(i - mid) / mid
    const beat = Math.floor(s.T * 9)
    const wob = lerp(rnd(i * 7 + beat * 13), rnd(i * 7 + (beat + 1) * 13), ease.inOutCubic(s.T * 9 - beat))
    const hum = 0.03 + 0.02 * swing(s.T + i * 0.13, 1.7)
    return Math.min(1, hum + levelAt(s.talk, s.T - d * 0.9) * (1 - 0.62 * d * d) * (0.45 + 0.65 * wob))
  }
  const both = g.act[0] > 0.3 && g.act[1] > 0.3
  const on = Math.min(1, g.act[0] + g.act[1])
  const lean = on > 0.01 ? g.act[1] / (g.act[0] + g.act[1]) : 0.5
  const tint = (i: number) => {
    const c = both ? cols[i < mid ? 0 : 1] : mixHex(cols[0], cols[1], lean)
    return mixHex(mixHex(ink, g.c.bg, 1 - idle), c, on)
  }
  const at = (i: number) => b.x + ((i + 0.5) * b.w) / n
  if (kind === 'line' || kind === 'ribbon') {
    const pts = (up: number): Pt[] => Array.from({ length: n }, (_, i) => [at(i), cy + up * val(i) * b.h * 0.48 * (kind === 'line' ? (i % 2 ? 1 : -1) * 0.95 : 1)])
    if (kind === 'line') {
      ctx.lineJoin = 'round'
      trail(ctx, pts(1), 1, 6, tint(both ? 0 : mid))
      return
    }
    const gr = ctx.createLinearGradient(b.x, 0, b.x + b.w, 0)
    for (const [k, i] of [[0, 0], [0.5, mid - 1], [0.501, mid + 1], [1, n - 1]] as const) gr.addColorStop(k, tint(i))
    ctx.globalAlpha *= 0.9
    poly(ctx, [...pts(-1), ...pts(1).reverse()], gr)
    ctx.globalAlpha /= 0.9
    return
  }
  const w = Math.max(3, (b.w / n) * (kind === 'blocks' ? 0.8 : 0.58))
  for (let i = 0; i < n; i++) {
    const v = val(i)
    const fill = tint(i)
    if (kind === 'dots') disc(ctx, at(i), cy, 3 + v * Math.min(b.h * 0.42, (b.w / n) * 1.5), rgba(fill, 0.85))
    else if (kind === 'blocks') {
      const bh = 13
      const rows = Math.max(1, Math.round((v * b.h * 0.94) / (bh + 4)))
      for (let k = 0; k < rows; k++) {
        ctx.fillStyle = k / (b.h / (bh + 4)) > 0.72 ? '#EF4444' : fill
        ctx.fillRect(at(i) - w / 2, b.y + b.h - (k + 1) * (bh + 4), w, bh)
      }
    } else {
      const h = Math.max(w, v * b.h)
      box(g as unknown as Draw, at(i) - w / 2, cy - h / 2, w, h, w / 2, fill)
    }
  }
}

/** Time, and a bar in the two colours: who spoke when. */
function player(g: G, z: Rect, o: { ink?: string } = {}) {
  const { ctx, c, s } = g
  const ink = o.ink ?? g.ink
  if (c.note) words(ctx, c.note, z.x + z.w / 2, z.y + (c.player ? 66 : 0) + 24, { px: 25, max: z.w, al: 'center', color: rgba(ink, 0.72), w: 500 })
  if (!c.player || !s.total) return
  const cy = z.y + 32
  disc(ctx, z.x + 24, cy, 24, rgba(ink, 0.16))
  box(g as unknown as Draw, z.x + 15, cy - 10, 6, 20, 2, ink)
  box(g as unknown as Draw, z.x + 27, cy - 10, 6, 20, 2, ink)
  const a = words(ctx, clock(s.T), z.x + 64, cy, { px: 28, max: 130, color: ink }).w
  const e = widthOf(ctx, clock(s.total), 28)
  words(ctx, clock(s.total), z.x + z.w, cy, { px: 28, max: 130, al: 'right', color: rgba(ink, 0.7) })
  const x = z.x + 64 + Math.max(a, 62) + 22
  const w = z.x + z.w - e - 22 - x
  const k = clamp(s.T / s.total)
  clipTo(ctx, x, cy - 6, w, 12, 6, () => {
    const turns = s.talk?.turns ?? [{ t: 0, who: 0 as const, text: '' }]
    turns.forEach((q, i) => {
      const [x0, x1] = [x + (w * q.t) / s.total, x + (w * (turns[i + 1]?.t ?? s.total)) / s.total]
      const col = q.who === 2 ? ink : g.who[q.who].color
      ctx.fillStyle = mixHex(col, c.bg, 0.62)
      ctx.fillRect(x0, cy - 6, x1 - x0 + 0.5, 12)
      ctx.fillStyle = col
      ctx.fillRect(x0, cy - 6, Math.max(0, Math.min(x1, x + w * k) - x0), 12)
    })
  })
  disc(ctx, x + w * k, cy, 13, '#FFFFFF')
  ring(ctx, x + w * k, cy, 13, 4, rgba('#0B1420', 0.4))
}

const cut = new Map<string, string[]>()
/** The words being said, in pieces short enough to read, each for as long as its share of the turn. */
export function lineAt(talk: CallTalk | undefined, T: number, total: number, most = 74): { text: string; who: number; k: number } | null {
  if (!talk?.turns.length) return null
  const i = turnAt(talk.turns, T)
  const x = talk.turns[i]
  if (!x.text.trim()) return null
  const key = `${most}:${x.text}`
  let list = cut.get(key)
  if (!list) {
    if (cut.size > 400) cut.clear()
    cut.set(key, (list = cutLines(x.text, most)))
  }
  const end = talk.turns[i + 1]?.t ?? total
  // a slow reader's turn: the last words stay, they do not hang for a minute
  const sum = list.reduce((a, l) => a + l.length, 0) || 1
  let at = x.t
  for (const [n, l] of list.entries()) {
    const d = ((end - x.t) * l.length) / sum
    if (T < at + d || n === list.length - 1) return { text: l, who: x.who, k: T - at }
    at += d
  }
  return null
}
function said(g: G, z: Rect, o: { ink?: string; plain?: boolean } = {}) {
  if (!z.h) return
  const l = lineAt(g.s.talk, g.s.T, g.s.total)
  if (!l) return
  const { ctx } = g
  const q = ease.outCubic(clamp(l.k / 0.25))
  const col = l.who === 2 ? g.ink : g.who[l.who as 0 | 1].color
  const cy = z.y + z.h / 2
  ctx.save()
  ctx.globalAlpha *= q
  const px = g.tall ? (z.h > 200 ? 50 : 42) : 42
  const lines = g.tall && z.h > 200 ? 3 : 2
  const m = words(ctx, l.text, -9999, cy, { px, max: z.w - 90, lines, al: 'center' })
  if (!o.plain) {
    box(g as unknown as Draw, z.x + z.w / 2 - m.w / 2 - 34, cy - m.h / 2 - 12, m.w + 68, m.h + 24, 18, 'rgba(5,10,18,0.78)')
    box(g as unknown as Draw, z.x + z.w / 2 - m.w / 2 - 34, cy - m.h / 2 + 4, 7, m.h - 8, 3.5, col)
  }
  words(ctx, l.text, z.x + z.w / 2, cy, { px, max: z.w - 90, lines, al: 'center', color: o.plain ? (o.ink ?? g.ink) : '#FFFFFF' })
  ctx.restore()
}

/** Two boxes side by side in the picture zone, with a gap in the middle. */
function pair(g: G, z: Zones, ar: number, o: { gap?: number; below?: number } = {}): [Rect, Rect] {
  const mid = g.c.waveAt === 'mid' && !g.tall
  const gap = o.gap ?? (mid ? 470 : g.tall ? 40 : 320)
  const h0 = z.pics.h - (o.below ?? 0) - 24
  let w = (z.pics.w - gap) / 2
  let h = w / ar
  if (h > h0) {
    h = h0
    w = h * ar
  }
  const y = z.pics.y + 12 + (h0 - h) / 2
  const cx = g.W / 2
  const g2 = Math.min(gap, g.W - 2 * w - 40)
  const from = inn(g.t, 0.05, 0.6)
  return [
    { x: cx - g2 / 2 - w - (1 - from) * 120, y, w, h },
    { x: cx + g2 / 2 + (1 - from) * 120, y, w, h },
  ]
}
/** The badge between two halves, where the sound runs. */
function hub(g: G, z: Zones, fill: string) {
  if (g.c.waveAt !== 'mid' || g.tall) return
  const b = z.wave
  box(g as unknown as Draw, b.x - 26, b.y + 30, b.w + 52, b.h - 60, (b.h - 60) / 2, fill, 30)
  sound(g, { x: b.x + 18, y: b.y + 46, w: b.w - 36, h: b.h - 92 }, { ink: '#FFFFFF' })
}
const isMid = (g: G) => g.c.waveAt === 'mid' && !g.tall
const D = (g: G) => g as unknown as Draw

// ---- the twelve settings ----

const STYLES: Record<CallData['style'], (g: G, z: Zones) => void> = {
  split(g, z) {
    const { ctx, W, H } = g
    ctx.fillStyle = g.c.bg
    ctx.fillRect(0, 0, W, H)
    const end = g.tall ? z.pics.y + z.pics.h + 40 : H
    const q = inn(g.t, 0, 0.7)
    // the one who speaks gets a little more of the screen
    const edge = W / 2 + (g.act[0] - g.act[1]) * 26 * g.c.light
    face(g, 0, { x: -(1 - q) * W * 0.5, y: 0, w: edge, h: end })
    face(g, 1, { x: edge + (1 - q) * W * 0.5, y: 0, w: W - edge, h: end })
    const gr = ctx.createLinearGradient(0, end - 460, 0, end)
    gr.addColorStop(0, rgba(g.c.bg, 0))
    gr.addColorStop(1, g.c.bg)
    ctx.fillStyle = gr
    ctx.fillRect(0, end - 460, W, 462)
    if (z.head.h > 80) {
      const up = ctx.createLinearGradient(0, 0, 0, z.head.h + 90)
      up.addColorStop(0, rgba(g.c.bg, 0.92))
      up.addColorStop(1, rgba(g.c.bg, 0))
      ctx.fillStyle = up
      ctx.fillRect(0, 0, W, z.head.h + 90)
    }
    ctx.fillStyle = mixHex(g.who[0].color, g.who[1].color, g.act[1] / Math.max(0.01, g.act[0] + g.act[1]))
    const from = z.head.h > 80 ? z.head.h + 6 : 0
    ctx.fillRect(edge - 4, from, 8, Math.max(0, (g.tall ? end - 60 : z.cap.h ? z.cap.y : z.foot.y) - from - 10) * q)
    const y = z.pics.y + z.pics.h - 122
    plate(g, 0, z.pics.x, y, W / 2 - z.pics.x - 40, 'left')
    plate(g, 1, W - z.pics.x, y, W / 2 - z.pics.x - 40, 'right')
    if (isMid(g)) hub(g, z, rgba(g.c.bg, 0.86))
    else sound(g, z.wave)
    heading(g, z.head)
    said(g, z.cap)
    player(g, z.foot)
  },
  slant(g, z) {
    const { ctx, W, H } = g
    ctx.fillStyle = g.c.bg
    ctx.fillRect(0, 0, W, H)
    const end = g.tall ? z.pics.y + z.pics.h + 30 : H
    const q = inn(g.t, 0, 0.7)
    const lean = g.tall ? 90 : 170
    const mid = W / 2 + (g.act[0] - g.act[1]) * 30 * g.c.light
    const cutTo = (pts: Pt[], f: () => void) => {
      ctx.save()
      ctx.beginPath()
      pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
      ctx.clip()
      f()
      ctx.restore()
    }
    cutTo([[0, 0], [mid + lean, 0], [mid - lean, end], [0, end]], () => face(g, 0, { x: -(1 - q) * 500, y: 0, w: mid + lean, h: end }))
    cutTo([[mid + lean, 0], [W, 0], [W, end], [mid - lean, end]], () => face(g, 1, { x: mid - lean + (1 - q) * 500, y: 0, w: W - mid + lean, h: end }))
    const gr = ctx.createLinearGradient(0, end - 420, 0, end)
    gr.addColorStop(0, rgba(g.c.bg, 0))
    gr.addColorStop(1, g.c.bg)
    ctx.fillStyle = gr
    ctx.fillRect(0, end - 420, W, 422)
    const w = 9
    for (const [dx, col] of [[-w * 2.2, g.who[0].color], [0, '#FFFFFF'], [w * 2.2, g.who[1].color]] as const) {
      const xAt = (y: number) => mid + lean - (2 * lean * y) / end + dx
      const y0 = z.head.h > 80 ? z.head.h + 6 : 0
      const y1 = lerp(y0, g.tall ? end - 50 : (z.cap.h ? z.cap.y : z.foot.y) - 10, q)
      poly(ctx, [[xAt(y0) - w, y0], [xAt(y0) + w, y0], [xAt(y1) + w, y1], [xAt(y1) - w, y1]], col)
    }
    if (z.head.h > 80) {
      const up = ctx.createLinearGradient(0, 0, 0, z.head.h + 80)
      up.addColorStop(0, rgba(g.c.bg, 0.94))
      up.addColorStop(1, rgba(g.c.bg, 0))
      ctx.fillStyle = up
      ctx.fillRect(0, 0, W, z.head.h + 80)
    }
    const y = z.pics.y + z.pics.h - 122
    plate(g, 0, z.pics.x, y, W / 2 - z.pics.x - lean * 0.6, 'left')
    plate(g, 1, W - z.pics.x, y, W / 2 - z.pics.x - 30, 'right')
    if (isMid(g)) hub(g, z, rgba(g.c.bg, 0.9))
    else sound(g, z.wave)
    heading(g, z.head)
    said(g, z.cap)
    player(g, z.foot)
  },
  round(g, z) {
    ground(g)
    const { ctx } = g
    const box2 = pair(g, z, 1, { below: 150 })
    box2.forEach((b0, n) => {
      const i = n as 0 | 1
      const p = g.who[i]
      const m = b0.w * 0.06
      const b = { x: b0.x + m, y: b0.y + m, w: b0.w - m * 2, h: b0.h - m * 2 }
      const [cx, cy, r] = [b.x + b.w / 2, b.y + b.h / 2, b.w / 2]
      for (let k = 0; k < 3; k++) {
        const v = levelAt(g.s.talk, g.s.T - k * 0.12) * g.act[i]
        ring(ctx, cx, cy, r + 8 + k * 9 + v * (12 + k * 16), 5 - k, rgba(p.color, (0.55 - k * 0.16) * (0.2 + 0.8 * g.act[i])))
      }
      halo(g, i, b, r, 10)
      face(g, i, b, { circle: true })
      plate(g, i, cx, b0.y + b0.h + 12, b0.w + (isMid(g) ? 60 : 30), 'center')
    })
    sound(g, z.wave)
    heading(g, z.head)
    said(g, z.cap)
    player(g, z.foot)
  },
  cards(g, z) {
    ground(g)
    const { ctx } = g
    pair(g, z, g.tall ? 0.72 : 0.86).forEach((b, n) => {
      const i = n as 0 | 1
      const foot = Math.min(150, b.h * 0.26)
      around(ctx, b.x + b.w / 2, b.y + b.h / 2, { z: 0.95 + 0.05 * Math.max(g.act[i], 1 - g.c.light) }, () => {
        halo(g, i, b, 30, 7)
        box(D(g), b.x, b.y, b.w, b.h, 30, mixHex(g.c.bg, '#FFFFFF', 0.1))
        clipTo(ctx, b.x, b.y, b.w, b.h, 30, () => face(g, i, { ...b, h: b.h - foot }))
        plate(g, i, b.x + b.w / 2, b.y + b.h - foot + 16, b.w - 50, 'center', { px: 36, bar: false })
      })
    })
    sound(g, z.wave)
    heading(g, z.head)
    said(g, z.cap)
    player(g, z.foot)
  },
  phones(g, z) {
    ground(g)
    const { ctx } = g
    pair(g, z, 0.56).forEach((b, n) => {
      const i = n as 0 | 1
      const p = g.who[i]
      const u = b.w / 400
      around(ctx, b.x + b.w / 2, b.y + b.h, { a: (i ? 1 : -1) * 0.02 + Math.sin(g.s.T * 38) * 0.004 * g.act[i] * g.loud }, () => {
        halo(g, i, b, 52 * u, 4)
        box(D(g), b.x, b.y, b.w, b.h, 52 * u, '#0A0C10')
        const q = { x: b.x + 13 * u, y: b.y + 13 * u, w: b.w - 26 * u, h: b.h - 26 * u }
        clipTo(ctx, q.x, q.y, q.w, q.h, 41 * u, () => {
          const gr = ctx.createLinearGradient(0, q.y, 0, q.y + q.h)
          gr.addColorStop(0, mixHex(p.color, '#0B1420', 0.45))
          gr.addColorStop(1, '#0B1420')
          ctx.fillStyle = gr
          ctx.fillRect(q.x, q.y, q.w, q.h)
          const r = Math.min(q.w * 0.32, q.h * 0.2)
          const [cx, cy] = [b.x + b.w / 2, q.y + q.h * 0.34]
          for (let k = 0; k < 2; k++) disc(ctx, cx, cy, r + 10 + (k + 1) * 34 * levelAt(g.s.talk, g.s.T - k * 0.1) * g.act[i], rgba(p.color, 0.22))
          face(g, i, { x: cx - r, y: cy - r, w: r * 2, h: r * 2 }, { circle: true, dim: 0.45 })
          const h = plate(g, i, cx, cy + r + 24 * u, q.w - 40 * u, 'center', { ink: '#FFFFFF', px: 40 * u, bar: false })
          words(ctx, clock(g.s.T), cx, cy + r + 24 * u + Math.max(h, 20) + 22 * u, { px: 28 * u, max: q.w, al: 'center', color: 'rgba(255,255,255,0.75)', w: 500 })
          const by = q.y + q.h - 74 * u
          ;(['mic', 'phone', 'chat'] as const).forEach((ic, k) => {
            const x = cx + (k - 1) * 98 * u
            disc(ctx, x, by, 38 * u, ic === 'phone' ? '#DC2626' : 'rgba(255,255,255,0.18)')
            around(ctx, x, by, { a: ic === 'phone' ? 2.36 : 0 }, () => icon(ctx, ic, x, by, 38 * u, '#FFFFFF'))
          })
        })
        box(D(g), b.x + b.w / 2 - 46 * u, b.y + 24 * u, 92 * u, 22 * u, 11 * u, '#000000')
      })
    })
    sound(g, z.wave)
    heading(g, z.head)
    said(g, z.cap)
    player(g, z.foot)
  },
  stage(g, z) {
    const { ctx, W, H, c } = g
    ctx.fillStyle = c.bg
    ctx.fillRect(0, 0, W, H)
    const two = pair(g, z, 0.78, { below: 130 })
    two.forEach((b, n) => {
      const i = n as 0 | 1
      const on = 0.12 + g.act[i] * (0.55 + 0.45 * g.loud)
      const cx = b.x + b.w / 2
      const sway = Math.sin(g.t * 0.6 + i * 2) * 14
      const beam = ctx.createLinearGradient(0, -40, 0, b.y + b.h + 60)
      beam.addColorStop(0, rgba(mixHex(g.who[i].color, '#FFFFFF', 0.5), 0.62 * on))
      beam.addColorStop(1, rgba(g.who[i].color, 0.02))
      for (const k of [1, 0.72, 0.46]) {
        ctx.globalAlpha *= 0.5
        poly(ctx, [[cx - 22 + sway, -40], [cx + 22 + sway, -40], [cx + b.w * 0.78 * k, b.y + b.h + 50], [cx - b.w * 0.78 * k, b.y + b.h + 50]], beam)
        ctx.globalAlpha /= 0.5
      }
      ctx.save()
      ctx.translate(cx, b.y + b.h + 18)
      ctx.scale(1, 0.16)
      const pool = ctx.createRadialGradient(0, 0, 0, 0, 0, b.w * 0.85)
      pool.addColorStop(0, rgba(mixHex(g.who[i].color, '#FFFFFF', 0.4), 0.75 * on))
      pool.addColorStop(1, rgba(g.who[i].color, 0))
      ctx.fillStyle = pool
      ctx.fillRect(-b.w, -b.w, b.w * 2, b.w * 2)
      ctx.restore()
      box(D(g), b.x - 5, b.y - 5, b.w + 10, b.h + 10, 14, mixHex('#1B2230', g.who[i].color, g.act[i]))
      face(g, i, b, { r: 10, dim: 0.82 })
      plate(g, i, cx, b.y + b.h + 34, b.w + 40, 'center', { ink: '#FFFFFF' })
    })
    sound(g, z.wave, { ink: '#FFFFFF' })
    heading(g, z.head, { ink: '#FFFFFF' })
    said(g, z.cap)
    player(g, z.foot, { ink: '#FFFFFF' })
  },
  tv(g, z) {
    const { ctx, W, H, c } = g
    ground(g, 0.7)
    for (let i = 0; i < 7; i++) {
      const x = ((i * 0.19 + g.t * 0.012) % 1.3) * W - W * 0.15
      poly(ctx, [[x, 0], [x + 120, 0], [x - 180, H], [x - 300, H]], rgba(g.ink, 0.025))
    }
    pair(g, z, g.tall ? 0.82 : 1.18, { gap: isMid(g) ? 420 : g.tall ? 28 : 220 }).forEach((b, n) => {
      const i = n as 0 | 1
      const p = g.who[i]
      const bar = g.tall ? 96 : 92
      halo(g, i, b, 4, 8)
      face(g, i, { ...b, h: b.h - bar })
      box(D(g), b.x, b.y + b.h - bar, b.w, bar, 0, mixHex(c.bg, '#000000', 0.25))
      box(D(g), b.x, b.y + b.h - bar, 12, bar, 0, p.color)
      plate(g, i, b.x + 30, b.y + b.h - bar + (p.role ? 6 : 18), b.w - 120, 'left', { ink: '#FFFFFF', px: 38, bar: false })
      const [ix, iy] = [b.x + b.w - 48, b.y + b.h - bar / 2]
      disc(ctx, ix, iy, 27 + 10 * g.act[i] * g.loud, rgba(p.color, 0.35))
      disc(ctx, ix, iy, 26, p.color)
      icon(ctx, 'phone', ix, iy, 28, inkOn(p.color))
    })
    sound(g, z.wave)
    heading(g, z.head, { al: g.tall ? 'center' : 'left' })
    said(g, z.cap)
    player(g, z.foot)
  },
  tape(g, z) {
    const { ctx } = g
    ground(g)
    const two = pair(g, z, 0.84, { gap: isMid(g) ? 560 : g.tall ? 44 : 520 })
    two.forEach((b, n) => {
      const i = n as 0 | 1
      around(ctx, b.x + b.w / 2, b.y + b.h / 2, { a: (i ? 1 : -1) * 0.035 }, () => {
        if (g.act[i] > 0.05) halo(g, i, b, 6, 2)
        box(D(g), b.x, b.y, b.w, b.h, 6, '#FBF7EE', 26)
        const foot = Math.min(118, b.h * 0.24)
        face(g, i, { x: b.x + 16, y: b.y + 16, w: b.w - 32, h: b.h - foot - 16 })
        plate(g, i, b.x + b.w / 2, b.y + b.h - foot + 8, b.w - 40, 'center', { ink: '#2A1B14', px: 34, bar: false })
      })
    })
    // the cassette
    const w = g.tall ? Math.min(560, g.W * 0.56) : 500
    const h = w * 0.62
    const cx = g.W / 2
    const cy = g.tall ? z.wave.y + z.wave.h / 2 : z.pics.y + z.pics.h / 2
    const k = g.tall ? Math.min(1, (z.wave.h + 60) / h) : 1
    const run = g.s.T
    around(ctx, cx, cy, { z: k * inn(g.t, 0.2, 0.5) }, () => {
      const [x, y] = [cx - w / 2, cy - h / 2]
      box(D(g), x, y, w, h, 22, '#1C1C20', 34)
      box(D(g), x + 22, y + 22, w - 44, h * 0.7, 12, '#F2E8D0')
      box(D(g), x + 22, y + 22, w - 44, 46, 12, g.who[0].color)
      box(D(g), x + 22, y + 60, w - 44, 14, 0, g.who[1].color)
      words(ctx, g.c.kicker || 'কল রেকর্ড', cx, y + 46, { px: 28, max: w - 90, al: 'center', color: inkOn(g.who[0].color) })
      const wy = y + h * 0.5
      box(D(g), x + w * 0.16, wy - 48, w * 0.68, 96, 48, '#2B2B31')
      const left = 1 - clamp(g.s.T / Math.max(1, g.s.total))
      for (const e of [0, 1]) {
        const ex = x + w * (e ? 0.72 : 0.28)
        disc(ctx, ex, wy, 24 + 18 * (e ? 1 - left : left), '#5B3A24')
        disc(ctx, ex, wy, 22, '#F2E8D0')
        for (let j = 0; j < 6; j++) around(ctx, ex, wy, { a: run * 2.4 + (j * TAU) / 6 }, () => box(D(g), ex - 3, wy - 20, 6, 9, 1, '#2B2B31'))
      }
      clipTo(ctx, x + w * 0.39, wy - 36, w * 0.22, 72, 8, () => {
        ctx.fillStyle = '#0B0B0E'
        ctx.fillRect(x + w * 0.39, wy - 36, w * 0.22, 72)
        sound(g, { x: x + w * 0.39 + 4, y: wy - 32, w: w * 0.22 - 8, h: 64 }, { ink: '#FFFFFF', kind: 'bars' })
      })
      poly(ctx, [[x + w * 0.2, y + h], [x + w * 0.24, y + h * 0.84], [x + w * 0.76, y + h * 0.84], [x + w * 0.8, y + h]], '#101013')
    })
    if (!g.tall && g.c.waveAt === 'low') sound(g, z.wave)
    heading(g, z.head)
    said(g, z.cap)
    player(g, z.foot)
  },
  file(g, z) {
    const { ctx, W, H, c } = g
    ctx.fillStyle = c.bg
    ctx.fillRect(0, 0, W, H)
    ctx.strokeStyle = rgba(g.ink, 0.08)
    ctx.lineWidth = 2
    for (let y = 70; y < H; y += 54) {
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.lineTo(W, y)
      ctx.stroke()
    }
    const two = pair(g, z, 0.86, { gap: isMid(g) ? 460 : g.tall ? 40 : 340 })
    // a thread from pin to pin
    const pins = two.map((b) => [b.x + b.w / 2, b.y + 10] as Pt)
    two.forEach((b, n) => {
      const i = n as 0 | 1
      around(ctx, b.x + b.w / 2, b.y, { a: (i ? 1 : -1) * 0.03 + Math.sin(g.t * 1.1 + i) * 0.006 }, () => {
        box(D(g), b.x, b.y, b.w, b.h, 3, '#FFFFFF', 24)
        const foot = Math.min(128, b.h * 0.25)
        face(g, i, { x: b.x + 16, y: b.y + 16, w: b.w - 32, h: b.h - foot - 16 }, { dim: 0.5 })
        if (g.act[i] > 0.02) {
          ctx.lineWidth = 7
          ctx.strokeStyle = rgba(g.who[i].color, g.act[i])
          ctx.strokeRect(b.x + 16, b.y + 16, b.w - 32, b.h - foot - 16)
        }
        plate(g, i, b.x + b.w / 2, b.y + b.h - foot + 10, b.w - 40, 'center', { ink: '#1F2937', px: 36, bar: false })
      })
    })
    const sag = (a: Pt, b: Pt): Pt[] => Array.from({ length: 21 }, (_, i) => [lerp(a[0], b[0], i / 20), lerp(a[1], b[1], i / 20) + Math.sin((i / 20) * Math.PI) * 46])
    trail(ctx, sag(pins[0], pins[1]), inn(g.t, 0.5, 0.8), 4, '#B91C1C')
    for (const [x, y] of pins) {
      disc(ctx, x + 3, y + 5, 14, 'rgba(0,0,0,0.25)')
      disc(ctx, x, y, 14, '#DC2626')
      disc(ctx, x - 4, y - 4, 4, 'rgba(255,255,255,0.7)')
    }
    sound(g, z.wave)
    heading(g, z.head, { tag: '#B91C1C' })
    said(g, z.cap)
    player(g, z.foot)
  },
  focus(g, z) {
    const { ctx, W } = g
    ground(g)
    // the share follows the talk softly; silence leaves both as they are
    let lean = 0
    for (let k = 0; k < 10; k++) {
      const at = g.s.T + 0.2 - k * 0.09
      const who = g.s.talk ? g.s.talk.turns[turnAt(g.s.talk.turns, Math.max(0, at))].who : 2
      lean += who === 0 ? 0.1 : who === 1 ? -0.1 : 0
    }
    lean = Math.sign(lean) * ease.inOutCubic(Math.abs(lean)) * g.c.light
    const mid = isMid(g)
    const gap = mid ? 440 : g.tall ? 30 : 60
    let seam = W / 2
    const room = z.pics.w - gap
    const h0 = z.pics.h - 24
    for (const i of [0, 1] as const) {
      const share = 0.5 + (i ? -lean : lean) * 0.13
      const w = Math.min(room * share, h0 * 1.15 * share * 2)
      const h = Math.min(h0, h0 * (0.86 + (i ? -lean : lean) * 0.14))
      const free = (room - Math.min(room, h0 * 1.15 * 2 * 0.5 * 2)) / 2
      const x = i ? W - z.pics.x - Math.max(0, free) - w : z.pics.x + Math.max(0, free)
      const b = { x, y: z.pics.y + 12 + (h0 - h) / 2, w, h }
      seam += (i ? b.x - W / 2 : b.x + b.w - W / 2) / 2
      halo(g, i, b, 26, 7)
      face(g, i, b, { r: 26, dim: 0.66 })
      clipTo(ctx, b.x, b.y, b.w, b.h, 26, () => {
        const gr = ctx.createLinearGradient(0, b.y + b.h - 220, 0, b.y + b.h)
        gr.addColorStop(0, 'rgba(4,8,16,0)')
        gr.addColorStop(1, 'rgba(4,8,16,0.88)')
        ctx.fillStyle = gr
        ctx.fillRect(b.x, b.y + b.h - 220, b.w, 220)
        plate(g, i, b.x + 28, b.y + b.h - (g.who[i].role ? 112 : 84), b.w - 56, 'left', { ink: '#FFFFFF', px: 38 })
      })
    }
    sound(g, mid ? { ...z.wave, x: seam - z.wave.w / 2 } : z.wave)
    heading(g, z.head)
    said(g, z.cap)
    player(g, z.foot)
  },
  chat(g, z) {
    const { ctx, W, s } = g
    ground(g, 0.6)
    const talk = s.talk
    const r = g.tall ? 74 : 92
    const top = z.head.h + 14
    // the two at the sides, bubbles between them
    const side = g.tall ? 0 : r * 2 + 60
    for (const i of [0, 1] as const) {
      const cx = g.tall ? (i ? W - 60 - r : 60 + r) : i ? W - z.pics.x - r : z.pics.x + r
      const cy = g.tall ? top + r + 10 : z.pics.y + z.pics.h * 0.38
      const b = { x: cx - r, y: cy - r, w: r * 2, h: r * 2 }
      ring(ctx, cx, cy, r + 10 + 26 * g.loud * g.act[i], 5, rgba(g.who[i].color, 0.5 * g.act[i]))
      halo(g, i, b, r, 7)
      face(g, i, b, { circle: true })
      if (g.tall) plate(g, i, i ? cx - r - 24 : cx + r + 24, cy - 46, W / 2 - r * 2 - 100, i ? 'right' : 'left', { px: 36 })
      else plate(g, i, cx, cy + r + 20, r * 2 + 90, 'center', { px: 34 })
    }
    if (g.tall && !g.who[0].name && !g.who[1].name) sound(g, { x: W / 2 - 60, y: top + r - 30, w: 120, h: 80 }, { kind: 'bars' })
    const [x0, x1] = [z.pics.x + side, W - z.pics.x - side]
    const y0 = g.tall ? top + r * 2 + 40 : z.pics.y
    const y1 = z.foot.y - 20
    if (!talk) return
    const now = turnAt(talk.turns, s.T)
    const px = g.tall ? 40 : 36
    const max = (x1 - x0) * (g.tall ? 0.72 : 0.66)
    let y = y1
    clipTo(ctx, 0, y0, W, y1 - y0 + 4, 0, () => {
      for (let n = now; n >= 0 && y > y0 - 200; n--) {
        const q = talk.turns[n]
        const end = talk.turns[n + 1]?.t ?? s.total
        const live = n === now
        const i = (q.who === 2 ? 0 : q.who) as 0 | 1
        const p = g.who[i]
        const said = live ? lineAt(talk, s.T, s.total, 90) : null
        const text = q.text ? (live ? (said?.text ?? '') : cutLines(q.text, 90).slice(-1)[0]) : ''
        const m = text ? words(ctx, text, -9999, 0, { px, max: max - 60, lines: 4 }) : null
        const bh = m ? m.h + 92 : 108
        const bw = m ? Math.max(360, m.w + 60) : Math.min(max, 340 + Math.min(1, (end - q.t) / 20) * (max - 340))
        const come = live ? ease.outBack(clamp((s.T - q.t + 0.05) / 0.35)) : 1
        y -= (bh + 22) * Math.min(1, come)
        const x = i ? x1 - bw : x0
        const fill = mixHex(p.color, g.c.bg, live ? 0.62 : 0.8)
        const ink = inkOn(fill)
        around(ctx, i ? x1 : x0, y + bh, { z: Math.max(0.01, come), alpha: live ? 1 : 0.75 }, () => {
          if (live) {
            ctx.save()
            ctx.shadowColor = rgba(p.color, 0.6 * g.c.light * g.act[i])
            ctx.shadowBlur = 40 * g.k
            box(D(g), x, y, bw, bh, 30, fill)
            ctx.restore()
          } else box(D(g), x, y, bw, bh, 30, fill)
          poly(ctx, i ? [[x + bw - 40, y + bh - 6], [x + bw + 16, y + bh + 6], [x + bw - 6, y + bh - 44]] : [[x + 40, y + bh - 6], [x - 16, y + bh + 6], [x + 6, y + bh - 44]], fill)
          if (m) words(ctx, text, x + 30, y + 24 + m.h / 2, { px, max: max - 60, lines: 4, color: ink })
          // the waves of this very turn, filling as it is heard
          const wy = y + bh - (m ? 38 : 54)
          const hh = m ? 34 : 60
          disc(ctx, x + 54, wy, m ? 17 : 28, p.color)
          if (live) for (const dx of [-5, 5]) box(D(g), x + 54 + dx * (m ? 0.8 : 1.2) - 2.5, wy - (m ? 7 : 11), 5, m ? 14 : 22, 2, inkOn(p.color))
          else icon(ctx, 'play', x + 54, wy, m ? 20 : 32, inkOn(p.color))
          const [wx, ww] = [x + 98, bw - 98 - 104]
          const bars = Math.max(6, Math.floor(ww / 11))
          const k = clamp((s.T - q.t) / Math.max(0.2, end - q.t))
          for (let j = 0; j < bars; j++) {
            const v = levelAt(talk, q.t + ((j + 0.5) / bars) * (end - q.t)) * (0.6 + 0.4 * rnd(j * 3 + n))
            const h = Math.max(5, v * hh)
            box(D(g), wx + (j * ww) / bars, wy - h / 2, 6, h, 3, j / bars <= k ? mixHex(p.color, ink, 0.25) : rgba(ink, 0.32))
          }
          words(ctx, clock(live ? s.T - q.t : end - q.t), x + bw - 24, wy, { px: 25, max: 90, al: 'right', color: rgba(ink, 0.75), w: 500 })
        })
      }
    })
    heading(g, z.head)
    player(g, z.foot)
  },
  neon(g, z) {
    const { ctx, W, H, c } = g
    ctx.fillStyle = c.bg
    ctx.fillRect(0, 0, W, H)
    // a floor of light lines
    const hz = H * 0.62
    ctx.lineWidth = 2
    for (let i = 0; i < 12; i++) {
      const y = hz + (H - hz) * ((i + ((g.t * 0.35) % 1)) / 12) ** 2
      ctx.strokeStyle = rgba(mixHex(g.who[0].color, g.who[1].color, 0.5), 0.06 + 0.16 * ((y - hz) / (H - hz)))
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.lineTo(W, y)
      ctx.stroke()
    }
    for (let i = -9; i <= 9; i++) {
      ctx.strokeStyle = rgba(g.who[i < 0 ? 0 : 1].color, 0.14)
      ctx.beginPath()
      ctx.moveTo(W / 2 + i * 60, hz)
      ctx.lineTo(W / 2 + i * 260, H)
      ctx.stroke()
    }
    pair(g, z, 0.86, { below: 110 }).forEach((b, n) => {
      const i = n as 0 | 1
      const p = g.who[i]
      const m = 20
      const on = 0.35 + 0.65 * Math.max(g.act[i], 1 - c.light)
      const f = { x: b.x + m, y: b.y + m, w: b.w - m * 2, h: b.h - m * 2 }
      face(g, i, f, { r: 6 })
      ctx.save()
      ctx.shadowColor = p.color
      ctx.shadowBlur = (18 + 46 * g.loud * g.act[i]) * g.k * on
      ctx.strokeStyle = mixHex(c.bg, mixHex(p.color, '#FFFFFF', 0.35 * g.act[i]), on)
      ctx.lineWidth = 7
      ctx.lineCap = 'round'
      const L = 0.62 * inn(g.t, 0.1, 0.8)
      // two brackets that do not quite close
      for (const d of [0, 1]) {
        around(ctx, b.x + b.w / 2, b.y + b.h / 2, { a: d ? Math.PI : 0 }, () => {
          ctx.beginPath()
          ctx.moveTo(b.x + b.w * L, b.y)
          ctx.lineTo(b.x + 26, b.y)
          ctx.quadraticCurveTo(b.x, b.y, b.x, b.y + 26)
          ctx.lineTo(b.x, b.y + b.h * L)
          ctx.stroke()
        })
      }
      ctx.restore()
      plate(g, i, b.x + b.w / 2, b.y + b.h + 16, b.w + 30, 'center')
    })
    ctx.save()
    ctx.shadowColor = mixHex(g.who[0].color, g.who[1].color, g.act[1] / Math.max(0.01, g.act[0] + g.act[1]))
    ctx.shadowBlur = 22 * g.k * Math.min(1, g.act[0] + g.act[1])
    sound(g, z.wave)
    ctx.restore()
    heading(g, z.head, { tag: mixHex(g.who[1].color, '#000000', 0.35) })
    said(g, z.cap)
    player(g, z.foot)
  },
}
