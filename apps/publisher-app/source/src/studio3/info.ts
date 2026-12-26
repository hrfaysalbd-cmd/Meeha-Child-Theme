/**
 * r66 — animated infographics for the studio: charts, big numbers, a timeline of events, key
 * points and a table, on a clean card. The desk types rows as "নাম | মান" and the drawing
 * follows; bars start from zero and only the donut uses more than one colour, each slice named.
 */
import { FONT_BODY, FONT_DISPLAY } from '../lib/videoEdit/assets'
import { bnNumberFmt } from '../lib/videoEdit/graphics'
import { bnDigits, clamp, ease, fillRoundRect, fitText, win, type Ctx } from '../lib/videoEdit/motion'
import type { Rect } from '../lib/videoEdit/timeline'
import { INFO_COLORS, type Clip } from './model'

const body = (w: number, px: number) => `${w} ${px}px ${FONT_BODY}`
const display = (px: number) => `800 ${px}px ${FONT_DISPLAY}`

export interface Row {
  label: string
  value: number | null
  text: string
}

/** "১২,৫০০" / "12.5" → a number (null when there is none). */
export function parseNum(s: string): number | null {
  const t = s.replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d))).replace(/,/g, '')
  const m = /-?\d+(\.\d+)?/.exec(t)
  return m ? Number(m[0]) : null
}

export function parseRows(raw: string): Row[] {
  return raw
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 12)
    .map((l) => {
      const [a, ...rest] = l.split('|').map((x) => x.trim())
      const text = rest.join(' | ')
      return { label: a, text, value: rest.length ? parseNum(text) : parseNum(a) }
    })
}

const fmt = (v: number, unit: string) => {
  const n = bnNumberFmt(v, Number.isInteger(v) ? 0 : Math.abs(v) < 10 ? 2 : 1)
  return unit === '৳' ? `৳${n}` : unit === '%' ? `${n}%` : unit ? `${n} ${unit}` : n
}

function line(ctx: Ctx, text: string, x: number, y: number, maxW: number, font: (px: number) => string, px: number) {
  let size = px
  ctx.font = font(size)
  while (size > 8 && ctx.measureText(text).width > maxW) {
    size *= 0.94
    ctx.font = font(size)
  }
  ctx.fillText(text, x, y)
}

/** Draws the card in `r`, `t` seconds after it appeared. */
export function drawInfo(ctx: Ctx, c: Clip, r: Rect, t: number) {
  const g = c.info!
  const ink = g.dark ? '#FFFFFF' : '#0B1F38'
  const soft = g.dark ? '#A9BCD6' : '#5B6B80'
  const grid = g.dark ? 'rgba(255,255,255,0.14)' : 'rgba(11,31,56,0.12)'
  const card = g.dark ? '#0B2746' : '#FFFFFF'
  const u = Math.min(r.w / 900, r.h / 560)
  /** Words' size: title and body on their own, chosen by the desk. */
  const ts = g.titleScale
  const out = 1 - win(t, c.dur - 0.35, c.dur)
  const open = ease.outCubic(win(t, 0, 0.45))
  if (out <= 0) return
  ctx.save()
  ctx.globalAlpha *= out * Math.min(1, open * 1.5)
  ctx.translate(0, (1 - open) * 40 * u)
  ctx.shadowColor = 'rgba(0,0,0,0.35)'
  ctx.shadowBlur = 30 * u
  fillRoundRect(ctx, r.x, r.y, r.w, r.h, 18 * u, card)
  ctx.shadowColor = 'transparent'
  ctx.shadowBlur = 0
  ctx.beginPath()
  ctx.roundRect(r.x, r.y, r.w, r.h, 18 * u)
  ctx.clip()
  const pad = 40 * u
  const x = r.x + pad
  const w = r.w - pad * 2
  let y = r.y + 32 * u
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'left'
  if (g.title.trim()) {
    const f = fitText(ctx, g.title, display, w, ts > 1.2 ? 3 : 2, 46 * u * ts, 26 * u * Math.min(1, ts), 1.2)
    ctx.fillStyle = ink
    ctx.font = display(f.size)
    f.lines.forEach((l, i) => ctx.fillText(l, x, y + f.lineHeight * (i + 0.55)))
    y += f.lines.length * f.lineHeight + 10 * u
    ctx.fillStyle = g.color
    ctx.fillRect(x, y, 90 * u * ease.outCubic(win(t, 0.2, 0.7)), 6 * u)
    y += 24 * u
  }
  let bottom = r.y + r.h - 28 * u
  if (g.source.trim()) {
    ctx.fillStyle = soft
    line(ctx, `সূত্র: ${g.source.trim()}`, x, bottom - 8 * u, w, (px) => body(500, px), 21 * u * Math.min(1.5, g.textScale))
    bottom -= 38 * u * Math.min(1.5, Math.max(1, g.textScale))
  }
  const area: Rect = { x, y, w, h: Math.max(20, bottom - y) }
  const rows = parseRows(g.rows)
  if (rows.length) {
    const args: Args = { ctx, c, rows, a: area, t: t - 0.35, u, z: g.textScale, ink, soft, grid, card }
    DRAW[g.kind](args)
  }
  ctx.restore()
}

interface Args {
  ctx: Ctx
  c: Clip
  rows: Row[]
  a: Rect
  t: number
  u: number
  /** Size of the words chosen by the desk (1 = the design's own). */
  z: number
  ink: string
  soft: string
  grid: string
  card: string
}

const grow = (t: number, i: number) => ease.outCubic(win(t, i * 0.12, i * 0.12 + 0.8))
const nums = (rows: Row[]) => rows.filter((r): r is Row & { value: number } => r.value !== null && !!r.text)

function range(v: number[]): [number, number] {
  const hi = Math.max(0, ...v)
  const lo = Math.min(0, ...v)
  return hi === lo ? [0, 1] : [lo, hi]
}

const DRAW: Record<NonNullable<Clip['info']>['kind'], (a: Args) => void> = {
  bars({ ctx, c, rows, a, t, u, z, ink, grid }) {
    const d = nums(rows)
    if (!d.length) return
    const px = Math.min(32 * u * z, (a.h / d.length) * Math.min(0.8, 0.46 * Math.max(1, z)))
    ctx.font = body(700, px)
    const lw = Math.min(a.w * (z > 1.2 ? 0.46 : 0.36), Math.max(...d.map((r) => ctx.measureText(r.label).width)) + 20 * u)
    const vw = Math.max(...d.map((r) => ctx.measureText(fmt(r.value, c.info!.unit)).width)) + 20 * u
    const [lo, hi] = range(d.map((r) => r.value))
    const span = Math.max(10, a.w - lw - vw)
    const x0 = a.x + lw + (-lo / (hi - lo)) * span
    const rh = a.h / d.length
    const bh = Math.min(rh * 0.56, 46 * u)
    ctx.fillStyle = grid
    ctx.fillRect(x0 - 1 * u, a.y, 2 * u, a.h)
    d.forEach((r, i) => {
      const cy = a.y + rh * (i + 0.5)
      const k = grow(t, i)
      const len = (Math.abs(r.value) / (hi - lo)) * span * k
      ctx.fillStyle = ink
      ctx.textAlign = 'left'
      line(ctx, r.label, a.x, cy + px * 0.05, lw - 14 * u, (p) => body(700, p), px)
      ctx.fillStyle = c.info!.color
      const rad = Math.min(6 * u, len / 2)
      ctx.beginPath()
      if (r.value >= 0) ctx.roundRect(x0, cy - bh / 2, Math.max(1, len), bh, [0, rad, rad, 0])
      else ctx.roundRect(x0 - len, cy - bh / 2, Math.max(1, len), bh, [rad, 0, 0, rad])
      ctx.fill()
      ctx.fillStyle = ink
      ctx.font = body(700, px)
      ctx.fillText(fmt(Number.isInteger(r.value) ? Math.round(r.value * k) : r.value * k, c.info!.unit), x0 + (r.value >= 0 ? len : 0) + 12 * u, cy + px * 0.05)
    })
  },
  columns({ ctx, c, rows, a, t, u, z, ink, soft, grid }) {
    const d = nums(rows)
    if (!d.length) return
    const px = Math.min(28 * u * z, (a.w / d.length) * 0.24 * Math.max(1, z), a.h * 0.16)
    const [lo, hi] = range(d.map((r) => r.value))
    const top = a.y + px * 1.7
    const base = a.y + a.h - px * 1.9
    const y0 = base - (-lo / (hi - lo)) * (base - top)
    const cw = a.w / d.length
    const bw = Math.min(cw * 0.56, 92 * u)
    d.forEach((r, i) => {
      const k = grow(t, i)
      const cx = a.x + cw * (i + 0.5)
      const len = (Math.abs(r.value) / (hi - lo)) * (base - top) * k
      ctx.fillStyle = c.info!.color
      const rad = Math.min(6 * u, len / 2)
      ctx.beginPath()
      if (r.value >= 0) ctx.roundRect(cx - bw / 2, y0 - len, bw, Math.max(1, len), [rad, rad, 0, 0])
      else ctx.roundRect(cx - bw / 2, y0, bw, Math.max(1, len), [0, 0, rad, rad])
      ctx.fill()
      ctx.textAlign = 'center'
      ctx.fillStyle = ink
      line(ctx, fmt(Number.isInteger(r.value) ? Math.round(r.value * k) : r.value * k, c.info!.unit), cx, y0 - (r.value >= 0 ? len : 0) - px * 0.8, cw * 0.96, (p) => body(700, p), px * 1.1)
      ctx.fillStyle = soft
      line(ctx, r.label, cx, a.y + a.h - px * 0.7, cw * 0.94, (p) => body(700, p), px)
    })
    ctx.fillStyle = grid
    ctx.fillRect(a.x, y0, a.w, 2 * u)
  },
  line({ ctx, c, rows, a, t, u, z, ink, soft, grid, card }) {
    const d = nums(rows)
    if (!d.length) return
    const px = Math.min(26 * u * z, (a.w / d.length) * 0.24 * Math.max(1, z), a.h * 0.14)
    const vals = d.map((r) => r.value)
    const hi = Math.max(...vals)
    const lo = Math.min(...vals)
    const room = (hi - lo || Math.abs(hi) || 1) * 0.15
    const [y1, y2] = [lo - room, hi + room]
    const top = a.y + px * 1.8
    const base = a.y + a.h - px * 2
    const cw = a.w / d.length
    const at = (i: number) => ({ x: a.x + cw * (i + 0.5), y: base - ((vals[i] - y1) / (y2 - y1)) * (base - top) })
    ctx.fillStyle = grid
    for (let i = 0; i < 4; i++) ctx.fillRect(a.x, top + ((base - top) * i) / 3, a.w, 1.5 * u)
    const p = ease.inOutCubic(win(t, 0, Math.min(1.8, 0.4 + d.length * 0.2))) * (d.length - 1)
    ctx.strokeStyle = c.info!.color
    ctx.lineWidth = 6 * u
    ctx.lineJoin = 'round'
    ctx.lineCap = 'round'
    ctx.beginPath()
    for (let i = 0; i < d.length; i++) {
      const q = at(i)
      if (i === 0) ctx.moveTo(q.x, q.y)
      else if (i <= p) ctx.lineTo(q.x, q.y)
      else {
        const o = at(i - 1)
        const f = clamp(p - (i - 1))
        if (f > 0) ctx.lineTo(o.x + (q.x - o.x) * f, o.y + (q.y - o.y) * f)
        break
      }
    }
    ctx.stroke()
    ctx.textAlign = 'center'
    // a number on the first, last, highest and lowest points; every point when there are few
    const named = new Set(d.length <= 6 ? d.map((_, i) => i) : [0, d.length - 1, vals.indexOf(hi), vals.indexOf(lo)])
    d.forEach((r, i) => {
      const q = at(i)
      ctx.fillStyle = soft
      line(ctx, r.label, q.x, a.y + a.h - px * 0.7, cw * 0.94, (n) => body(700, n), px)
      if (i > p + 0.02) return
      ctx.fillStyle = card
      ctx.beginPath()
      ctx.arc(q.x, q.y, 11 * u, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = c.info!.color
      ctx.beginPath()
      ctx.arc(q.x, q.y, 8 * u, 0, Math.PI * 2)
      ctx.fill()
      if (named.has(i)) {
        ctx.fillStyle = ink
        line(ctx, fmt(r.value, c.info!.unit), q.x, q.y - px * 1.25, cw * 1.1, (n) => body(700, n), px * 1.1)
      }
    })
  },
  donut({ ctx, c, rows, a, t, u, z, ink, soft }) {
    let d = nums(rows).filter((r) => r.value > 0)
    if (!d.length) return
    if (d.length > 5) {
      const rest = d.slice(4)
      d = [...d.slice(0, 4), { label: 'অন্যান্য', text: '', value: rest.reduce((s, r) => s + r.value, 0) }]
    }
    const sum = d.reduce((s, r) => s + r.value, 0)
    const wide = a.w > a.h * 1.15
    const R = (wide ? Math.min(a.h, a.w * 0.46) : Math.min(a.w, a.h * 0.55)) / 2
    const cx = wide ? a.x + R : a.x + a.w / 2
    const cy = wide ? a.y + a.h / 2 : a.y + R
    const p = ease.inOutCubic(win(t, 0, 1.1))
    const gap = d.length > 1 ? 0.02 : 0
    ctx.lineWidth = R * 0.36
    ctx.lineCap = 'butt'
    let at = 0
    d.forEach((r, i) => {
      const f = r.value / sum
      const a0 = at
      const a1 = Math.min(at + f, p)
      at += f
      if (a1 <= a0) return
      ctx.strokeStyle = INFO_COLORS[i]
      ctx.beginPath()
      const from = -Math.PI / 2 + a0 * Math.PI * 2 + gap
      ctx.arc(cx, cy, R * 0.82, from, Math.max(from + 0.001, -Math.PI / 2 + a1 * Math.PI * 2 - gap))
      ctx.stroke()
    })
    const lx = wide ? cx + R + 44 * u : a.x + a.w * 0.08
    const ly = wide ? a.y : cy + R + 14 * u
    const lh = (wide ? a.h : a.y + a.h - ly) / d.length
    const px = Math.min(32 * u * z, lh * Math.min(0.8, 0.5 * Math.max(1, z)))
    const lw = a.x + a.w - lx
    d.forEach((r, i) => {
      const y = ly + lh * (i + 0.5)
      ctx.fillStyle = INFO_COLORS[i]
      ctx.beginPath()
      ctx.roundRect(lx, y - px * 0.4, px * 0.8, px * 0.8, px * 0.18)
      ctx.fill()
      ctx.textAlign = 'right'
      ctx.fillStyle = ink
      ctx.font = body(700, px)
      const v = c.info!.unit === '%' ? fmt(r.value, '%') : `${bnDigits(Math.round((r.value / sum) * 100))}%`
      ctx.fillText(v, lx + lw, y + px * 0.05)
      const vw = ctx.measureText(v).width
      ctx.textAlign = 'left'
      ctx.fillStyle = soft
      line(ctx, r.label, lx + px * 1.2, y + px * 0.05, lw - vw - px * 1.7, (n) => body(700, n), px)
    })
  },
  stats({ ctx, c, rows, a, t, u, z, soft, grid }) {
    const d = rows.slice(0, 6)
    const cols = a.w > a.h * 1.1 ? Math.min(3, d.length) : Math.min(2, d.length)
    const lines = Math.ceil(d.length / cols)
    const cw = a.w / cols
    const ch = a.h / lines
    d.forEach((r, i) => {
      const k = ease.outCubic(win(t, i * 0.2, i * 0.2 + 1))
      const x = a.x + (i % cols) * cw
      const y = a.y + Math.floor(i / cols) * ch
      if (i % cols) {
        ctx.fillStyle = grid
        ctx.fillRect(x, y + ch * 0.16, 2 * u, ch * 0.68)
      }
      ctx.textAlign = 'center'
      ctx.fillStyle = c.info!.color
      const v = r.value === null ? r.text || '—' : fmt(Number.isInteger(r.value) ? Math.round(r.value * k) : r.value * k, c.info!.unit)
      line(ctx, v, x + cw / 2, y + ch * 0.4, cw * 0.86, display, Math.min(110 * u * z, ch * Math.min(0.62, 0.46 * z)))
      ctx.fillStyle = soft
      line(ctx, r.label, x + cw / 2, y + ch * 0.78, cw * 0.86, (n) => body(700, n), Math.min(32 * u * z, ch * Math.min(0.26, 0.16 * z)))
    })
  },
  steps({ ctx, c, rows, a, t, u, z, ink, soft, grid }) {
    const d = rows.slice(0, 7)
    const rh = a.h / d.length
    const px = Math.min(31 * u * z, rh * Math.min(0.4, 0.3 * Math.max(1, z)))
    const x = a.x + 14 * u
    ctx.fillStyle = grid
    ctx.fillRect(x - 2 * u, a.y + rh / 2, 4 * u, rh * (d.length - 1))
    ctx.fillStyle = c.info!.color
    ctx.fillRect(x - 2 * u, a.y + rh / 2, 4 * u, rh * (d.length - 1) * clamp((t - 0.1) / (d.length * 0.5)))
    d.forEach((r, i) => {
      const k = ease.outCubic(win(t, i * 0.5, i * 0.5 + 0.5))
      if (k <= 0) return
      const cy = a.y + rh * (i + 0.5)
      ctx.save()
      ctx.globalAlpha *= k
      ctx.fillStyle = c.info!.color
      ctx.beginPath()
      ctx.arc(x, cy, 13 * u * k, 0, Math.PI * 2)
      ctx.fill()
      ctx.translate((1 - k) * 30 * u, 0)
      const tx = x + 38 * u
      const tw = a.x + a.w - tx
      ctx.textAlign = 'left'
      ctx.fillStyle = soft
      line(ctx, r.label, tx, r.text ? cy - px * 0.72 : cy, tw, (n) => body(700, n), px * 0.86)
      if (r.text) {
        ctx.fillStyle = ink
        line(ctx, r.text, tx, cy + px * 0.62, tw, (n) => body(700, n), px * 1.08)
      }
      ctx.restore()
    })
  },
  list({ ctx, c, rows, a, t, u, z, ink }) {
    const d = rows.slice(0, 7)
    const rh = a.h / d.length
    d.forEach((r, i) => {
      const k = ease.outCubic(win(t, i * 0.45, i * 0.45 + 0.5))
      if (k <= 0) return
      const cy = a.y + rh * (i + 0.5)
      ctx.save()
      ctx.globalAlpha *= k
      ctx.translate((1 - k) * -30 * u, 0)
      ctx.fillStyle = c.info!.color
      ctx.beginPath()
      ctx.roundRect(a.x, cy - 11 * u, 22 * u, 22 * u, 5 * u)
      ctx.fill()
      const label = r.text ? `${r.label}: ${r.text}` : r.label
      const tw = a.w - 48 * u
      const f = fitText(ctx, label, (n) => body(700, n), tw, 2, Math.min(36 * u * z, rh * (z > 1.2 ? 0.52 : 0.42)), 14 * u, 1.25)
      ctx.font = body(700, f.size)
      ctx.fillStyle = ink
      ctx.textAlign = 'left'
      f.lines.forEach((l, j) => ctx.fillText(l, a.x + 44 * u, cy + (j - (f.lines.length - 1) / 2) * f.lineHeight + f.size * 0.05))
      ctx.restore()
    })
  },
  table({ ctx, c, a, t, u, z, ink, soft, grid }) {
    const d = c.info!.rows
      .split('\n')
      .map((l) => l.split('|').map((x) => x.trim()))
      .filter((r) => r.some(Boolean))
      .slice(0, 9)
    if (!d.length) return
    const cols = Math.min(5, Math.max(...d.map((r) => r.length)))
    const first = cols > 1 ? 1.4 : 1
    const unit = a.w / (first + cols - 1)
    const rh = Math.min(a.h / d.length, 92 * u * Math.max(1, z))
    const px = Math.min(30 * u * z, rh * Math.min(0.7, 0.42 * Math.max(1, z)))
    d.forEach((r, i) => {
      const k = ease.outCubic(win(t, i * 0.14, i * 0.14 + 0.45))
      if (k <= 0) return
      const y = a.y + rh * i
      ctx.save()
      ctx.globalAlpha *= k
      if (i === 0) {
        ctx.fillStyle = c.info!.color
        ctx.beginPath()
        ctx.roundRect(a.x, y, a.w, rh, [8 * u, 8 * u, 0, 0])
        ctx.fill()
      } else {
        ctx.fillStyle = grid
        ctx.fillRect(a.x, y + rh - 1.5 * u, a.w, 1.5 * u)
      }
      for (let j = 0; j < cols; j++) {
        const cw = j === 0 ? unit * first : unit
        const x = a.x + (j === 0 ? 0 : unit * first + unit * (j - 1))
        ctx.fillStyle = i === 0 ? '#FFFFFF' : j === 0 ? ink : soft
        ctx.textAlign = j === 0 ? 'left' : 'center'
        line(ctx, r[j] ?? '', j === 0 ? x + 16 * u : x + cw / 2, y + rh / 2 + px * 0.05, cw - 24 * u, (n) => body(700, n), px)
      }
      ctx.restore()
    })
  },
  ring({ ctx, c, rows, a, t, u, z, ink, soft, grid }) {
    const d = nums(rows).slice(0, 3)
    const wide = a.w > a.h
    const cell = wide ? { w: a.w / d.length, h: a.h } : { w: a.w, h: a.h / d.length }
    d.forEach((r, i) => {
      const x = a.x + (wide ? cell.w * i : 0) + cell.w / 2
      const y0 = a.y + (wide ? 0 : cell.h * i)
      const px = Math.min(32 * u * z, cell.h * 0.16)
      const R = Math.min(cell.w * 0.42, (cell.h - px * 1.8) / 2)
      const y = y0 + (cell.h - px * 1.7) / 2
      // a ring is a share of 100: more than that has no meaning on it
      const v = clamp(r.value / 100)
      const k = grow(t, i * 2)
      ctx.lineWidth = R * 0.24
      ctx.strokeStyle = grid
      ctx.beginPath()
      ctx.arc(x, y, R * 0.86, 0, Math.PI * 2)
      ctx.stroke()
      ctx.strokeStyle = c.info!.color
      ctx.lineCap = 'round'
      ctx.beginPath()
      ctx.arc(x, y, R * 0.86, -Math.PI / 2, -Math.PI / 2 + Math.max(0.001, v * k * Math.PI * 2))
      ctx.stroke()
      ctx.textAlign = 'center'
      ctx.fillStyle = ink
      line(ctx, fmt(Number.isInteger(r.value) ? Math.round(r.value * k) : r.value * k, c.info!.unit), x, y + R * 0.04, R * 1.35, display, R * 0.56 * Math.min(1.25, z))
      ctx.fillStyle = soft
      line(ctx, r.label, x, y0 + cell.h - px * 0.75, cell.w * 0.94, (n) => body(700, n), px)
    })
  },
  people({ ctx, c, rows, a, t, u, z, ink, soft, grid }) {
    const d = nums(rows).slice(0, 3)
    if (!d.length) return
    const rh = a.h / d.length
    const px = Math.min(34 * u * z, rh * 0.24)
    d.forEach((r, i) => {
      const y = a.y + rh * i
      ctx.textAlign = 'left'
      ctx.fillStyle = soft
      line(ctx, r.label, a.x, y + px * 0.7, a.w * 0.72, (n) => body(700, n), px)
      ctx.textAlign = 'right'
      ctx.fillStyle = ink
      line(ctx, `১০ জনে ${fmt(r.value, '')}`, a.x + a.w, y + px * 0.7, a.w * 0.26, (n) => body(700, n), px)
      const w = a.w / 10
      const h = Math.min(rh - px * 1.9, w * 1.9)
      for (let j = 0; j < 10; j++) {
        const k = ease.outBack(win(t, i * 0.5 + j * 0.07, i * 0.5 + j * 0.07 + 0.35))
        const cx = a.x + w * (j + 0.5)
        const top = y + px * 1.55
        // the last person can be partly filled: 6.5 of ten
        const part = clamp(r.value - j)
        for (const [color, share] of [[grid, 1], [c.info!.color, part * Math.min(1, k)]] as const) {
          if (share <= 0) continue
          ctx.save()
          ctx.beginPath()
          ctx.rect(cx - w / 2, top, w * share, h)
          ctx.clip()
          ctx.fillStyle = color
          ctx.beginPath()
          ctx.arc(cx, top + h * 0.17, h * 0.155, 0, Math.PI * 2)
          ctx.fill()
          ctx.beginPath()
          ctx.roundRect(cx - h * 0.19, top + h * 0.37, h * 0.38, h * 0.6, [h * 0.16, h * 0.16, h * 0.06, h * 0.06])
          ctx.fill()
          ctx.restore()
        }
      }
    })
  },
  versus({ ctx, c, rows, a, t, u, z, ink, soft, grid }) {
    const d = rows.slice(0, 2)
    const max = Math.max(1e-9, ...d.map((r) => Math.abs(r.value ?? 0)))
    const w = a.w / 2
    d.forEach((r, i) => {
      const k = ease.outCubic(win(t, i * 0.25, i * 0.25 + 0.9))
      const cx = a.x + w * (i + 0.5)
      ctx.textAlign = 'center'
      ctx.fillStyle = soft
      line(ctx, r.label, cx, a.y + a.h * 0.12, w * 0.86, (n) => body(700, n), Math.min(40 * u * z, a.h * 0.18))
      ctx.fillStyle = i ? c.info!.color : ink
      line(ctx, r.value === null ? r.text : fmt(Number.isInteger(r.value) ? Math.round(r.value * k) : r.value * k, c.info!.unit), cx, a.y + a.h * 0.46, w * 0.86, display, Math.min(150 * u * z, a.h * 0.46))
      if (r.value !== null) {
        const bw = w * 0.8
        ctx.fillStyle = grid
        fillBar(ctx, cx - bw / 2, a.y + a.h * 0.82, bw, a.h * 0.08)
        ctx.fillStyle = i ? c.info!.color : ink
        fillBar(ctx, cx - bw / 2, a.y + a.h * 0.82, Math.max(1, (Math.abs(r.value) / max) * bw * k), a.h * 0.08)
      }
    })
    ctx.fillStyle = grid
    ctx.fillRect(a.x + w - u, a.y + a.h * 0.06, 2 * u, a.h * 0.86)
  },
  rank({ ctx, c, rows, a, t, u, z, ink, grid }) {
    const d = rows.slice(0, 10)
    const rh = a.h / d.length
    const px = Math.min(34 * u * z, rh * Math.min(0.72, 0.46 * Math.max(1, z)))
    d.forEach((r, i) => {
      const k = ease.outCubic(win(t, i * 0.16, i * 0.16 + 0.45))
      if (k <= 0) return
      const cy = a.y + rh * (i + 0.5)
      ctx.save()
      ctx.globalAlpha *= k
      ctx.translate((1 - k) * 40 * u, 0)
      const b = Math.min(rh * 0.78, px * 1.7)
      ctx.fillStyle = c.info!.color
      ctx.globalAlpha *= i < 3 ? 1 : 0.62
      ctx.beginPath()
      ctx.roundRect(a.x, cy - b / 2, b, b, b * 0.2)
      ctx.fill()
      ctx.globalAlpha = Math.min(1, k)
      ctx.textAlign = 'center'
      ctx.fillStyle = '#FFFFFF'
      line(ctx, bnDigits(i + 1), a.x + b / 2, cy + b * 0.04, b * 0.8, (n) => body(700, n), b * 0.6)
      ctx.fillStyle = ink
      ctx.textAlign = 'right'
      ctx.font = body(700, px)
      const v = !r.text ? '' : r.value === null ? r.text : fmt(r.value, c.info!.unit)
      if (v) line(ctx, v, a.x + a.w, cy + px * 0.05, a.w * 0.3, (n) => body(700, n), px)
      ctx.textAlign = 'left'
      line(ctx, r.label, a.x + b + 20 * u, cy + px * 0.05, a.w * (v ? 0.68 : 0.98) - b - 20 * u, (n) => body(700, n), px)
      if (i < d.length - 1) {
        ctx.fillStyle = grid
        ctx.fillRect(a.x + b + 20 * u, a.y + rh * (i + 1), a.w - b - 20 * u, 1.5 * u)
      }
      ctx.restore()
    })
  },
}

function fillBar(ctx: Ctx, x: number, y: number, w: number, h: number) {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, Math.min(h / 2, w / 2))
  ctx.fill()
}
