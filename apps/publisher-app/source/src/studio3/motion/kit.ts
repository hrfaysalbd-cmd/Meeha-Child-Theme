/**
 * r71 (Hafiz: "মোশান গ্রাফিক্স লাইব্রেরি") — the tools every motion graphic is drawn with.
 *
 * A design is drawn in its own small space, 600 units wide (a full-screen one: 1080 on the
 * shorter side), and scaled into its box, so it is equally sharp at any size. Everything follows
 * from the time alone, so the preview and the finished video show the same picture.
 */
import { FONT_BODY, FONT_DISPLAY } from '../../lib/videoEdit/assets'
import { bnNumberFmt } from '../../lib/videoEdit/graphics'
import { bnDigits, clamp, ease, lerp, rnd, roundRect, win, type Ctx } from '../../lib/videoEdit/motion'
import type { SfxId } from '../../lib/videoEdit/sfxlib'

export interface MoData {
  id: string
  text: string
  sub: string
  value: number
  value2: number
  color: string
  /** The sound that belongs to it. */
  sound: boolean
}

export interface Draw {
  ctx: Ctx
  W: number
  H: number
  /** Seconds since it appeared, and how long it stays. */
  t: number
  dur: number
  d: MoData
  col: string
  /** Words that read well on `col`. */
  ink: string
  /** Output pixels per design unit: shadows and blurs are not scaled by the canvas. */
  k: number
}

export interface MoDef {
  id: string
  name: string
  hint: string
  group: string
  /** Height ÷ width; 0 = covers the whole picture. */
  ar: number
  /** Width and top-left corner on a wide canvas, as shares of it. */
  w: number
  x: number
  y: number
  dur: number
  color: string
  text: string
  sub: string
  value: number
  value2: number
  /** What each field means for this design; a field without a name is not asked for. */
  ask: { text?: string; sub?: string; value?: string; value2?: string }
  sfx?: SfxId
  draw: (g: Draw) => void
}

export const NAVY = '#0B2746'
export const RED = '#CC2A1F'
export const BLUE = '#025AB2'
export const GOLD = '#F2B01E'
export const GREEN = '#15803D'
export const WHITE = '#FFFFFF'
export const PAPER = '#F4F7FB'
export const SOFT = '#5B6B80'

export { bnDigits, clamp, ease, lerp, rnd, win }
export const num = (v: number) => bnNumberFmt(v, Number.isInteger(v) ? 0 : Math.abs(v) < 10 ? 2 : 1)
export const TAU = Math.PI * 2

export function rgba(hex: string, a: number) {
  const n = parseInt(hex.slice(1), 16)
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`
}
export function inkOn(hex: string) {
  const n = parseInt(hex.slice(1), 16)
  return 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) > 150 ? '#14110A' : WHITE
}
export function mixHex(a: string, b: string, k: number) {
  const [x, y] = [parseInt(a.slice(1), 16), parseInt(b.slice(1), 16)]
  const c = [16, 8, 0].map((s) => Math.round(lerp((x >> s) & 255, (y >> s) & 255, k)))
  return `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`
}

/** 0 → 1 between two moments, easing out. */
export const inn = (t: number, a: number, len = 0.45) => ease.outCubic(win(t, a, a + len))
export const pop = (t: number, a: number, len = 0.45) => (t <= a ? 0 : ease.outBack(win(t, a, a + len)))
/** Goes round 0..1 every `every` seconds. */
export const loop = (t: number, every: number, off = 0) => (((t / every + off) % 1) + 1) % 1
export const wave = (t: number, every: number, off = 0) => (1 - Math.cos((t / every + off) * TAU)) / 2

export function box(g: Draw, x: number, y: number, w: number, h: number, r: number, fill: string | CanvasGradient, shade = 0) {
  if (w <= 0 || h <= 0) return
  const { ctx, k } = g
  if (shade) {
    ctx.shadowColor = 'rgba(0,0,0,0.35)'
    ctx.shadowBlur = shade * k
    ctx.shadowOffsetY = shade * 0.3 * k
  }
  roundRect(ctx, x, y, w, h, r)
  ctx.fillStyle = fill
  ctx.fill()
  if (shade) {
    ctx.shadowColor = 'transparent'
    ctx.shadowBlur = 0
    ctx.shadowOffsetY = 0
  }
}
export function disc(ctx: Ctx, x: number, y: number, r: number, fill: string | CanvasGradient) {
  if (r <= 0) return
  ctx.beginPath()
  ctx.arc(x, y, r, 0, TAU)
  ctx.fillStyle = fill
  ctx.fill()
}
export function ring(ctx: Ctx, x: number, y: number, r: number, w: number, color: string, from = 0, to = 1, cap: CanvasLineCap = 'round') {
  if (r <= 0 || to <= from) return
  ctx.beginPath()
  ctx.arc(x, y, r, -Math.PI / 2 + from * TAU, -Math.PI / 2 + to * TAU)
  ctx.lineWidth = w
  ctx.lineCap = cap
  ctx.strokeStyle = color
  ctx.stroke()
}
export type Pt = [number, number]
export function poly(ctx: Ctx, pts: Pt[], fill: string | CanvasGradient) {
  ctx.beginPath()
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
  ctx.closePath()
  ctx.fillStyle = fill
  ctx.fill()
}
/** A line drawn up to share `k` of its length; returns where the pen is and which way it goes. */
export function trail(ctx: Ctx, pts: Pt[], k: number, w: number, color: string, dash: number[] = []): { x: number; y: number; a: number } {
  let total = 0
  for (let i = 1; i < pts.length; i++) total += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])
  let left = total * clamp(k)
  let [x, y] = pts[0]
  let a = Math.atan2(pts[1][1] - y, pts[1][0] - x)
  ctx.beginPath()
  ctx.moveTo(x, y)
  for (let i = 1; i < pts.length && left > 0; i++) {
    const [px, py] = pts[i - 1]
    const len = Math.hypot(pts[i][0] - px, pts[i][1] - py)
    const q = Math.min(1, left / (len || 1))
    x = lerp(px, pts[i][0], q)
    y = lerp(py, pts[i][1], q)
    a = Math.atan2(pts[i][1] - py, pts[i][0] - px)
    ctx.lineTo(x, y)
    left -= len
  }
  ctx.lineWidth = w
  ctx.strokeStyle = color
  ctx.lineCap = dash.length ? 'butt' : 'round'
  ctx.lineJoin = 'round'
  ctx.setLineDash(dash)
  if (k > 0) ctx.stroke()
  ctx.setLineDash([])
  return { x, y, a }
}
/** A smooth curve as points. */
export function curve(a: Pt, b: Pt, c: Pt, d: Pt, n = 40): Pt[] {
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n
    const u = 1 - t
    const f = (j: 0 | 1) => u * u * u * a[j] + 3 * u * u * t * b[j] + 3 * u * t * t * c[j] + t * t * t * d[j]
    return [f(0), f(1)]
  })
}

const font = (px: number, disp: boolean, w: number) => `${w} ${px}px ${disp ? FONT_DISPLAY : FONT_BODY}`
export interface Words {
  px: number
  color?: string
  /** Heavy display letters. */
  disp?: boolean
  w?: number
  al?: 'left' | 'center' | 'right'
  max: number
  lines?: number
  lh?: number
  /** Words come one after another from this moment. */
  from?: number
  t?: number
}
/** Words that shrink to fit; `y` is the middle of the block. Returns its size. */
export function words(ctx: Ctx, text: string, x: number, y: number, o: Words): { w: number; h: number; px: number; lines: string[] } {
  const { al = 'left', disp = false, max, lines: most = 1, lh = disp ? 1.2 : 1.32 } = o
  const weight = o.w ?? (disp ? 800 : 700)
  const list = text.trim().split(/\s+/).filter(Boolean)
  if (!list.length) return { w: 0, h: 0, px: o.px, lines: [] }
  let px = o.px
  let lines: string[] = []
  for (;;) {
    ctx.font = font(px, disp, weight)
    lines = []
    let line = ''
    for (const w of list) {
      const next = line ? `${line} ${w}` : w
      if (line && ctx.measureText(next).width > max) {
        lines.push(line)
        line = w
      } else line = next
    }
    lines.push(line)
    if ((lines.length <= most && lines.every((l) => ctx.measureText(l).width <= max)) || px < 9) break
    px *= 0.94
  }
  lines = lines.slice(0, most)
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'left'
  ctx.fillStyle = o.color ?? WHITE
  const h = lines.length * px * lh
  let n = 0
  let wide = 0
  const a = ctx.globalAlpha
  lines.forEach((l, i) => {
    const lw = ctx.measureText(l).width
    wide = Math.max(wide, lw)
    const cy = y - h / 2 + (i + 0.5) * px * lh + px * 0.05
    let cx = al === 'left' ? x : al === 'right' ? x - lw : x - lw / 2
    if (o.from === undefined || o.t === undefined) {
      ctx.fillText(l, cx, cy)
      return
    }
    for (const w of l.split(' ')) {
      const q = inn(o.t, o.from + n++ * 0.09, 0.35)
      if (q > 0) {
        ctx.globalAlpha = a * q
        ctx.fillText(w, cx, cy + (1 - q) * px * 0.5)
      }
      cx += ctx.measureText(`${w} `).width
    }
    ctx.globalAlpha = a
  })
  return { w: wide, h, px, lines }
}
export const widthOf = (ctx: Ctx, text: string, px: number, disp = false, w = disp ? 800 : 700) => {
  ctx.font = font(px, disp, w)
  return ctx.measureText(text).width
}

/** Runs `f` turned / scaled round a point. */
export function around(ctx: Ctx, x: number, y: number, o: { z?: number; zx?: number; zy?: number; a?: number; alpha?: number }, f: () => void) {
  if (o.z === 0 || o.alpha === 0) return
  ctx.save()
  ctx.translate(x, y)
  if (o.a) ctx.rotate(o.a)
  ctx.scale((o.zx ?? 1) * (o.z ?? 1), (o.zy ?? 1) * (o.z ?? 1))
  ctx.translate(-x, -y)
  if (o.alpha !== undefined) ctx.globalAlpha *= o.alpha
  f()
  ctx.restore()
}
export function clipTo(ctx: Ctx, x: number, y: number, w: number, h: number, r: number, f: () => void) {
  if (w <= 0 || h <= 0) return
  ctx.save()
  roundRect(ctx, x, y, w, h, r)
  ctx.clip()
  f()
  ctx.restore()
}

/** Small pictures on a 24 × 24 grid. */
const ICONS = {
  pin: 'M12 2a7 7 0 0 0-7 7c0 5 7 13 7 13s7-8 7-13a7 7 0 0 0-7-7zm0 9.500a2.500 2.500 0 1 1 0-5 2.500 2.500 0 0 1 0 5z',
  phone: 'M6.600 10.800a15 15 0 0 0 6.600 6.600l2.200-2.200a1 1 0 0 1 1-.250 11.500 11.500 0 0 0 3.600.600 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.500a1 1 0 0 1 1 1c0 1.250.200 2.450.570 3.570a1 1 0 0 1-.250 1z',
  mic: 'M12 15a3.500 3.500 0 0 0 3.500-3.500v-6a3.500 3.500 0 0 0-7 0v6A3.500 3.500 0 0 0 12 15zm6-3.500a6 6 0 0 1-12 0H4a8 8 0 0 0 7 7.900V22h2v-2.600a8 8 0 0 0 7-7.900z',
  bell: 'M12 22a2.300 2.300 0 0 0 2.300-2.200H9.700A2.300 2.300 0 0 0 12 22zm7-6v-5a7 7 0 0 0-5.500-6.800V3.500a1.500 1.500 0 0 0-3 0v.700A7 7 0 0 0 5 11v5l-2 2v1h18v-1z',
  heart: 'M12 21l-1.500-1.300C5.400 15.200 2 12.100 2 8.300A5.300 5.300 0 0 1 7.400 3 6 6 0 0 1 12 5.100 6 6 0 0 1 16.600 3 5.300 5.300 0 0 1 22 8.300c0 3.800-3.400 6.900-8.500 11.400z',
  thumb: 'M2 21h4V9H2zm20-11a2 2 0 0 0-2-2h-6.300l1-4.600v-.300a1.500 1.500 0 0 0-.450-1.050L13.200 1 6.600 7.600A2 2 0 0 0 6 9v10a2 2 0 0 0 2 2h9a2 2 0 0 0 1.850-1.200l3-7A2 2 0 0 0 22 12z',
  share: 'M18 16.100a3 3 0 0 0-2 .800l-7.100-4.200a3.300 3.300 0 0 0 0-1.400L16 7.200A3 3 0 1 0 15 5a3 3 0 0 0 .100.700L8 9.800a3 3 0 1 0 0 4.400l7.100 4.200a2.800 2.800 0 0 0-.100.600 2.900 2.900 0 1 0 3-2.900z',
  chat: 'M20 2H4a2 2 0 0 0-2 2v18l4-4h14a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2z',
  play: 'M7 4v16l13-8z',
  eye: 'M12 5C6 5 2.200 9.600 1 12c1.200 2.400 5 7 11 7s9.800-4.600 11-7c-1.200-2.400-5-7-11-7zm0 11.500a4.500 4.500 0 1 1 0-9 4.500 4.500 0 0 1 0 9zm0-2.200a2.300 2.300 0 1 0 0-4.600 2.300 2.300 0 0 0 0 4.600z',
  user: 'M12 12a4.500 4.500 0 1 0 0-9 4.500 4.500 0 0 0 0 9zm0 2c-4 0-9 2-9 5.500V22h18v-2.500C21 16 16 14 12 14z',
  drop: 'M12 2S5 10.500 5 15a7 7 0 0 0 14 0c0-4.500-7-13-7-13z',
  bolt: 'M13 1L4 14h6l-1 9 10-14h-7z',
  cloud: 'M19 10.200A7 7 0 0 0 5.700 8.300 5.500 5.500 0 0 0 6.500 19h12a4.400 4.400 0 0 0 .500-8.800z',
  flame: 'M13.500 1s.700 2.700.700 4.900c0 2-1.300 3.700-3.400 3.700S7.300 7.900 7.300 5.900l.050-.400A13 13 0 0 0 4 14a8 8 0 0 0 16 0c0-5.300-2.600-10-6.500-13zM11.700 19a3 3 0 0 1-3-3c0-1.600 1-2.700 2.800-3a7.200 7.200 0 0 0 4-2c.350 1.100.500 2.300.500 3.500A4.300 4.300 0 0 1 11.700 19z',
  warn: 'M12 2L1 21h22zm1 16h-2v-2h2zm0-4h-2V9h2z',
  lock: 'M18 9h-1V7A5 5 0 0 0 7 7v2H6a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-9a2 2 0 0 0-2-2zM9 7a3 3 0 0 1 6 0v2H9zm3 10a2 2 0 1 1 0-4 2 2 0 0 1 0 4z',
  cup: 'M19 4h-2V2H7v2H5a2 2 0 0 0-2 2v1.500A4.500 4.500 0 0 0 7.300 12 5 5 0 0 0 11 14.900V18H7v3h10v-3h-4v-3.100A5 5 0 0 0 16.700 12 4.500 4.500 0 0 0 21 7.500V6a2 2 0 0 0-2-2zM5 7.500V6h2v3.800A2.500 2.500 0 0 1 5 7.500zm14 0A2.500 2.500 0 0 1 17 9.800V6h2z',
  cart: 'M7 18a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM1 2v2h2l3.600 7.600-1.400 2.400A2 2 0 0 0 7 17h12v-2H7.400l1.100-2h7.500a2 2 0 0 0 1.700-1L21.300 5.500 21 4H5.200l-.950-2zm16 16a2 2 0 1 0 0 4 2 2 0 0 0 0-4z',
  book: 'M18 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2zM8 4h3v8l-1.500-1L8 12z',
  plus: 'M9 2h6v7h7v6h-7v7H9v-7H2V9h7z',
  bus: 'M4 16a3 3 0 0 0 1 2.200V20a1 1 0 0 0 1 1h1a1 1 0 0 0 1-1v-1h8v1a1 1 0 0 0 1 1h1a1 1 0 0 0 1-1v-1.800A3 3 0 0 0 20 16V6c0-3.500-3.600-4-8-4s-8 .500-8 4zm3.500 1a1.500 1.500 0 1 1 0-3 1.500 1.500 0 0 1 0 3zm9 0a1.500 1.500 0 1 1 0-3 1.500 1.500 0 0 1 0 3zM18 11H6V6h12z',
  doc: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zm2 16H8v-2h8zm0-4H8v-2h8zm-3-5V3.500L18.500 9z',
  cam: 'M17 10.500V7a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-3.500l4 4v-11z',
  link: 'M3.900 12A3.100 3.100 0 0 1 7 8.900h4V7H7a5 5 0 0 0 0 10h4v-1.900H7A3.100 3.100 0 0 1 3.900 12zM8 13h8v-2H8zm9-6h-4v1.900h4a3.100 3.100 0 0 1 0 6.200h-4V17h4a5 5 0 0 0 0-10z',
  leaf: 'M17 8C8 10 5.900 16.200 3.800 21.300l1.900.700 1-2.300c.500.200 1 .300 1.300.300C19 20 22 3 22 3c-1 2-8 2.250-13 3.250S2 11.500 2 13.500s1.750 3.750 1.750 3.750C7 8 17 8 17 8z',
}
export type IconId = keyof typeof ICONS
const paths = new Map<IconId, Path2D>()
export function icon(ctx: Ctx, id: IconId, x: number, y: number, size: number, color: string) {
  let p = paths.get(id)
  if (!p) paths.set(id, (p = new Path2D(ICONS[id])))
  ctx.save()
  ctx.translate(x - size / 2, y - size / 2)
  ctx.scale(size / 24, size / 24)
  ctx.fillStyle = color
  ctx.fill(p, 'evenodd')
  ctx.restore()
}
export function linear(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, ...stops: [number, string][]) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1)
  for (const [at, c] of stops) g.addColorStop(at, c)
  return g
}
export function radial(ctx: Ctx, x: number, y: number, r: number, ...stops: [number, string][]) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r)
  for (const [at, c] of stops) g.addColorStop(at, c)
  return g
}

type Opt = Partial<Omit<MoDef, 'id' | 'name' | 'hint' | 'group' | 'draw'>>
const TOP: Omit<MoDef, 'id' | 'name' | 'hint' | 'group' | 'draw' | 'ask'> = { ar: 0.4, w: 0.44, x: 0.05, y: 0.3, dur: 4, color: RED, text: '', sub: '', value: 0, value2: 0 }
/** One group of designs, written as short rows. */
export const group = (name: string) => {
  const list: MoDef[] = []
  const add = (id: string, title: string, hint: string, o: Opt, draw: MoDef['draw']) => {
    const d = { ...TOP, ...o }
    list.push({ ...d, ask: o.ask ?? { ...(d.text ? { text: 'লেখা' } : {}), ...(d.sub ? { sub: 'ছোট লেখা' } : {}), ...(o.value !== undefined ? { value: 'সংখ্যা' } : {}), ...(o.value2 !== undefined ? { value2: 'দ্বিতীয় সংখ্যা' } : {}) }, id, name: title, hint, group: name, draw })
  }
  return { list, add }
}
