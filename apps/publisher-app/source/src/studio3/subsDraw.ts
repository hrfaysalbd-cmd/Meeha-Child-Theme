/** r76 — paints one subtitle line in its design. */
import { FONT_BODY, FONT_DISPLAY } from '../lib/videoEdit/assets'
import type { SubLine } from '../lib/videoEdit/config'
import { clamp, ease, win, type Ctx } from '../lib/videoEdit/motion'
import type { Rect } from '../lib/videoEdit/timeline'
import { subDesign, type SubLook } from './subs'

interface W {
  text: string
  mark: boolean
  w: number
  x: number
  /** When it is said, as a share of the line's time. The file gives only the line's times, so longer words get more. */
  from: number
  to: number
}
const graphemes = typeof Intl !== 'undefined' && 'Segmenter' in Intl ? new Intl.Segmenter('bn', { granularity: 'grapheme' }) : null
const letters = (s: string) => (graphemes ? [...graphemes.segment(s)].map((x) => x.segment) : [...s])

function wordsOf(text: string): W[] {
  let hot = false
  const out: W[] = []
  for (const raw of text.split(/\s+/)) {
    if (raw.startsWith('**')) hot = true
    const t = raw.replace(/\*\*/g, '')
    if (t) out.push({ text: t, mark: hot, w: 0, x: 0, from: 0, to: 0 })
    if (raw.endsWith('**') && raw.length > 2) hot = false
  }
  const n = out.map((w) => letters(w.text).length + 1)
  const all = n.reduce((a, b) => a + b, 0) || 1
  let at = 0
  out.forEach((w, i) => {
    w.from = at / all
    at += n[i]
    w.to = at / all
  })
  return out
}

/** Two or three words at a time, never a lone short one at the end. */
function chunks(list: W[]): W[][] {
  const out: W[][] = []
  for (const w of list) {
    const last = out[out.length - 1]
    if (last && last.length < 3 && last.reduce((n, x) => n + x.text.length + 1, 0) + w.text.length <= 16) last.push(w)
    else out.push([w])
  }
  return out
}

const alphaHex = (hex: string, a: number) => `${hex}${Math.round(clamp(a) * 255).toString(16).padStart(2, '0')}`

export function drawSubs(ctx: Ctx, look: SubLook, line: SubLine, t: number, v: Rect) {
  const d = subDesign(look.style)
  const [color, accent, plate, move] = [look.color ?? d.color, look.accent ?? d.accent, look.plate ?? d.plate, look.move ?? d.move]
  const age = t - line.at
  const dur = Math.max(0.1, line.end - line.at)
  const alpha = win(age, 0, 0.12) * (1 - win(t, line.end - 0.08, line.end))
  if (alpha <= 0) return
  const q = clamp(age / Math.max(0.1, dur * 0.94))
  let words = wordsOf(line.text)
  if (!words.length) return
  let since = age
  if (move === 'chunk') {
    const list = chunks(words)
    const now = [...list].reverse().find((c) => q >= c[0].from - 1e-6) ?? list[0]
    since = age - now[0].from * dur * 0.94
    words = now
  }
  const tall = v.h > v.w * 1.2
  const base = v.w * (tall ? 0.05 : v.h > v.w * 0.8 ? 0.042 : 0.032)
  const font = (px: number) => `${d.weight} ${px}px ${d.font === 'display' ? FONT_DISPLAY : FONT_BODY}`
  ctx.save()
  // the chosen size is kept: a long line takes more rows, and only what would not fit at all is made smaller
  let px = base * d.scale * look.size
  const maxW = v.w * (d.back === 'bar' ? 0.94 : 0.88)
  let rows: W[][] = []
  let lh = 0
  for (let i = 0; i < 12; i++) {
    ctx.font = font(px)
    const space = ctx.measureText(' ').width
    const room = maxW - (d.back === 'none' && !d.wordBox ? 0 : px * 0.9)
    rows = []
    let x = 0
    let widest = 0
    for (const w of words) {
      w.w = ctx.measureText(w.text).width
      widest = Math.max(widest, w.w)
      const row = rows[rows.length - 1]
      if (row && x + space + w.w <= room) {
        w.x = x + space
        row.push(w)
      } else {
        w.x = 0
        rows.push([w])
      }
      x = w.x + w.w
    }
    lh = px * (d.back === 'line' ? 1.4 : 1.32)
    if (widest <= room && rows.length * lh <= v.h * 0.55) break
    px *= 0.92
  }
  const wide = (r: W[]) => r[r.length - 1].x + r[r.length - 1].w
  const [padX, padY] = d.back === 'none' ? [0, 0] : [px * 0.5, d.back === 'line' ? 0 : px * 0.26]
  const h = rows.length * lh + padY * 2
  const low = d.back === 'bar' ? (tall ? v.h * 0.16 : v.h * 0.05) : tall ? v.h * 0.2 : v.h * 0.07
  const y0 = v.y + Math.max(v.h * 0.03, (v.h - low - h) * (1 - (look.y ?? 0)) + v.h * 0.05 * (look.y ?? 0))
  const cx = v.x + v.w / 2

  ctx.globalAlpha *= alpha
  const enter = move === 'pop' || move === 'chunk' ? ease.outBack(win(since, 0, 0.18)) : 1
  const rise = move === 'up' ? (1 - ease.outCubic(win(age, 0, 0.25))) * px * 0.7 : 0
  ctx.translate(cx, y0 + h / 2 + rise)
  ctx.scale(Math.max(0.01, enter), Math.max(0.01, enter))
  ctx.translate(-cx, -(y0 + h / 2))

  const box = (x: number, y: number, w: number, hh: number, r: number, fill: string) => {
    ctx.fillStyle = fill
    ctx.beginPath()
    ctx.roundRect(x, y, w, hh, Math.min(r, hh / 2))
    ctx.fill()
  }
  const all = Math.max(...rows.map(wide))
  const bx = d.back === 'bar' ? v.x : cx - all / 2 - padX
  const bw = d.back === 'bar' ? v.w : all + padX * 2
  if (d.back === 'line') for (const [i, r] of rows.entries()) box(cx - wide(r) / 2 - px * 0.45, y0 + i * lh + px * 0.03, wide(r) + px * 0.9, lh - px * 0.06, d.radius * px, alphaHex(plate, d.alpha))
  else if (d.back !== 'none') box(bx, y0, bw, h, d.back === 'bar' ? 0 : d.radius * px, alphaHex(plate, d.alpha))
  const e = px * 0.12
  if (d.edge === 'left') box(bx - e, y0, e, h, 0, accent)
  else if (d.edge === 'top') box(bx, y0 - e * 0.6, bw * ease.outCubic(win(age, 0, 0.4)), e * 0.6, 0, accent)
  else if (d.edge === 'tri') for (const [i, c] of ['#D7261E', '#FFC20E', '#16914A'].entries()) box(bx + (bw / 3) * i, y0 + h, bw / 3 + 0.5, e, 0, c)
  else if (d.edge === 'under') box(cx - all / 2, y0 + h + e * 0.6, all * ease.outCubic(win(age, 0.05, Math.min(0.7, dur * 0.6))), e * 0.8, e, accent)

  ctx.font = font(px)
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.lineJoin = 'round'
  const k = ctx.getTransform().a
  let shown = move === 'type' ? Math.floor(words.reduce((n, w) => n + letters(w.text).length + 1, 0) * clamp(age / Math.min(dur * 0.7, words.length * 0.28))) : Infinity
  rows.forEach((r, i) => {
    const x0 = cx - wide(r) / 2
    const y = y0 + padY + (i + 0.5) * lh + px * 0.04
    for (const w of r) {
      const now = move === 'hot' && q >= w.from && q < (w.to >= 0.999 ? 1.01 : w.to)
      let text = w.text
      let dy = 0
      ctx.save()
      if (move === 'words') {
        // all there by the middle of the line, so the last word can be read as well
        const a = win(age, w.from * dur * 0.5, w.from * dur * 0.5 + 0.2)
        ctx.globalAlpha *= a
        dy = (1 - ease.outCubic(a)) * px * 0.4
      } else if (move === 'type') {
        const g = letters(text)
        text = shown >= g.length ? text : g.slice(0, Math.max(0, shown)).join('')
        shown -= g.length + 1
      }
      if (now && d.wordBox) box(x0 + w.x - px * 0.16, y - lh * 0.48, w.w + px * 0.32, lh * 0.94, px * 0.18, accent)
      if (d.stroke) {
        ctx.strokeStyle = 'rgba(0,0,0,0.92)'
        ctx.lineWidth = d.stroke * px * 2
        ctx.strokeText(text, x0 + w.x, y + dy)
      }
      if (d.shadow || d.glow) {
        ctx.shadowColor = d.glow ? accent : 'rgba(0,0,0,0.85)'
        ctx.shadowBlur = px * (d.glow ? 0.55 : 0.22) * k
        ctx.shadowOffsetY = d.glow ? 0 : px * 0.04 * k
      }
      ctx.fillStyle = (now && !d.wordBox) || w.mark ? accent : color
      ctx.fillText(text, x0 + w.x, y + dy)
      if (d.shadow || d.glow) ctx.fillText(text, x0 + w.x, y + dy)
      ctx.restore()
    }
  })
  ctx.restore()
}
