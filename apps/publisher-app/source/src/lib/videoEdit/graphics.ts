/**
 * r59 (Hafiz: "প্রিমেইড এ্যানিমেশান, লোয়ার থার্ড") — ready-made animated graphics for the
 * news: a counting number, a place pin, a breaking strip, a live badge, a quote card, a
 * follow card, a fact card, a countdown, a big kinetic headline, a part/step bar, a
 * two-number comparison and a modern name plate.
 *
 * Each is drawn into a box inside the video area (x/y/w fractions of it, height from the
 * design's aspect), comes in with its own movement and leaves in the last 0.35 s. All
 * text is in the brand fonts; colours come from a small brand palette, so a desk cannot
 * end up with an off-brand graphic. Plain canvas 2D: the preview and the export draw the
 * exact same pixels.
 */
import { BRAND, FONT_BODY, FONT_DISPLAY } from './assets'
import { GRAPHIC_COLORS, graphicAspect, type Graphic } from './config'
import { bnDigits, clamp, ease, fillRoundRect, fitText, lerp, win, type Ctx } from './motion'
import type { Rect } from './timeline'

const body = (w: number, px: number) => `${w} ${px}px ${FONT_BODY}`
const display = (w: number, px: number) => `${w} ${px}px ${FONT_DISPLAY}`

function hex(c: Graphic['color']) {
  return GRAPHIC_COLORS.find((x) => x.id === c)?.hex ?? BRAND.red
}
function rgba(h: string, a: number) {
  const n = parseInt(h.slice(1), 16)
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`
}
/** Light text on dark colours, dark text on gold. */
function ink(c: Graphic['color']) {
  return c === 'gold' ? '#14110A' : '#FFFFFF'
}

/** Bengali digits with thousands separators (১২,৫০০). */
export function bnNumberFmt(n: number, decimals = 0) {
  const neg = n < 0
  const fixed = Math.abs(n).toFixed(decimals)
  const [i, f] = fixed.split('.')
  // the Indian grouping (১২,৩৪,৫৬৭) is what Bengali news uses
  const last3 = i.slice(-3)
  const rest = i.slice(0, -3)
  const grouped = rest ? rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',') + ',' + last3 : last3
  return (neg ? '-' : '') + bnDigits(grouped + (f ? '.' + f : ''))
}

/** The box a graphic occupies in output pixels (`v` = the video area). */
export function graphicRect(g: Graphic, v: Rect): Rect {
  const w = g.w * v.w
  return { x: v.x + g.x * v.w, y: v.y + g.y * v.h, w, h: w * graphicAspect(g.kind) }
}

/** How far in (0..1) and out (1..0) the graphic is at `t` of `dur`. */
function phases(t: number, dur: number, inDur = 0.5) {
  const a = win(t, 0, inDur)
  const out = 1 - win(t, dur - 0.35, dur)
  return { a, out }
}

/** A ball dropping and bouncing twice (0..1). */
function bounce(x: number) {
  const n = 7.5625
  const d = 2.75
  if (x < 1 / d) return n * x * x
  if (x < 2 / d) return n * (x -= 1.5 / d) * x + 0.75
  if (x < 2.5 / d) return n * (x -= 2.25 / d) * x + 0.9375
  return n * (x -= 2.625 / d) * x + 0.984375
}

function shadow(ctx: Ctx, u: number, on = true) {
  ctx.shadowColor = on ? 'rgba(0,0,0,0.35)' : 'transparent'
  ctx.shadowBlur = on ? 18 * u : 0
  ctx.shadowOffsetY = on ? 6 * u : 0
}

/** One line that shrinks to fit. */
function fitLine(ctx: Ctx, text: string, font: (px: number) => string, maxW: number, px: number, min = 8) {
  ctx.font = font(px)
  while (px > min && ctx.measureText(text).width > maxW) {
    px *= 0.94
    ctx.font = font(px)
  }
  return px
}

/**
 * Draws one graphic at `t` seconds since it appeared. `v` is the video area in output
 * pixels.
 */
export function drawGraphic(ctx: Ctx, g: Graphic, v: Rect, t: number) {
  const r = graphicRect(g, v)
  const { a, out } = phases(t, g.dur, g.kind === 'breaking' ? 0.6 : 0.5)
  if (out <= 0 || a <= 0) return
  const u = r.w / 600 // the designs are drawn for a 600 px wide box
  const col = hex(g.color)
  ctx.save()
  ctx.globalAlpha *= out
  switch (g.kind) {
    case 'counter':
      counter(ctx, g, r, t, a, u, col)
      break
    case 'pin':
      pin(ctx, g, r, t, a, u, col)
      break
    case 'breaking':
      breaking(ctx, g, r, t, a, u, col)
      break
    case 'live':
      live(ctx, g, r, t, a, u, col)
      break
    case 'quote':
      quote(ctx, g, r, t, a, u, col)
      break
    case 'social':
      social(ctx, g, r, t, a, u, col)
      break
    case 'fact':
      fact(ctx, g, r, t, a, u, col)
      break
    case 'timer':
      timer(ctx, g, r, t, a, u, col)
      break
    case 'title':
      title(ctx, g, r, t, a, u, col)
      break
    case 'progress':
      progress(ctx, g, r, t, a, u, col)
      break
    case 'compare':
      compare(ctx, g, r, t, a, u, col)
      break
    case 'ticker':
      ticker(ctx, g, r, t, a, u, col)
      break
    case 'ltbar':
      ltBar(ctx, g, r, t, a, u, col)
      break
    case 'ltslant':
      ltSlant(ctx, g, r, t, a, u, col)
      break
    case 'ltline':
      ltLine(ctx, g, r, t, a, u, col)
      break
    case 'ltduo':
      ltDuo(ctx, g, r, t, a, u, col)
      break
    case 'handle':
      handle(ctx, g, r, t, a, u, col)
      break
  }
  ctx.restore()
}

// ---------------------------------------------------------------------------

function counter(ctx: Ctx, g: Graphic, r: Rect, t: number, a: number, u: number, col: string) {
  const k = ease.outBack(a)
  ctx.translate(r.x + r.w / 2, r.y + r.h / 2)
  ctx.scale(lerp(0.85, 1, k), lerp(0.85, 1, k))
  ctx.translate(-r.w / 2, -r.h / 2)
  shadow(ctx, u)
  fillRoundRect(ctx, 0, 0, r.w, r.h, 26 * u, BRAND.navy)
  shadow(ctx, u, false)
  fillRoundRect(ctx, 0, 0, 14 * u, r.h, 7 * u, col)
  // the number counts up with a soft landing
  const p = ease.outCubic(win(t, 0.2, 1.5))
  const dec = Math.abs(g.value) < 100 && !Number.isInteger(g.value) ? 1 : 0
  const n = g.value * p
  const txt = bnNumberFmt(dec ? n : Math.round(n), dec)
  const unit = g.sub.trim()
  const maxW = r.w - 70 * u
  let px = r.h * 0.5
  ctx.font = display(800, px)
  const unitPx = () => px * 0.38
  const width = () => {
    ctx.font = display(800, px)
    const w1 = ctx.measureText(txt).width
    ctx.font = body(700, unitPx())
    return w1 + (unit ? ctx.measureText(' ' + unit).width : 0)
  }
  while (px > 10 && width() > maxW) px *= 0.94
  ctx.textBaseline = 'alphabetic'
  ctx.textAlign = 'left'
  const base = r.h * 0.58
  ctx.fillStyle = '#FFFFFF'
  ctx.font = display(800, px)
  ctx.fillText(txt, 40 * u, base)
  if (unit) {
    const w1 = ctx.measureText(txt).width
    ctx.font = body(700, unitPx())
    ctx.fillStyle = 'rgba(255,255,255,0.8)'
    ctx.fillText(' ' + unit, 40 * u + w1, base)
  }
  if (g.text.trim()) {
    const lp = fitLine(ctx, g.text, (x) => body(700, x), maxW, r.h * 0.17)
    ctx.font = body(700, lp)
    ctx.fillStyle = col === BRAND.navy ? '#9EC5F0' : '#FFFFFF'
    const lw = ctx.measureText(g.text).width
    fillRoundRect(ctx, 34 * u, r.h * 0.68, lw + 24 * u, lp * 1.45, 8 * u, col)
    ctx.fillStyle = '#FFFFFF'
    ctx.textBaseline = 'middle'
    ctx.fillText(g.text, 46 * u, r.h * 0.68 + lp * 0.76)
  }
}

function pin(ctx: Ctx, g: Graphic, r: Rect, t: number, _a: number, u: number, col: string) {
  // the pin drops from above and bounces; a ring pulses under it; the label slides out
  const pr = r.h * 0.3
  const px = r.x + pr * 1.2
  const ground = r.y + r.h * 0.78
  const drop = bounce(win(t, 0, 0.7))
  const py = lerp(r.y - r.h * 0.6, ground, drop)
  // pulsing ring on the ground
  const ring = ((t - 0.6) % 1.4) / 1.4
  if (t > 0.6) {
    ctx.strokeStyle = rgba(col, 0.7 * (1 - ring))
    ctx.lineWidth = 5 * u
    ctx.beginPath()
    ctx.ellipse(px, ground, pr * (0.4 + ring * 1.2), pr * (0.14 + ring * 0.4), 0, 0, Math.PI * 2)
    ctx.stroke()
  }
  ctx.fillStyle = 'rgba(0,0,0,0.3)'
  ctx.beginPath()
  ctx.ellipse(px, ground, pr * 0.42, pr * 0.13, 0, 0, Math.PI * 2)
  ctx.fill()
  // pin body
  shadow(ctx, u)
  ctx.fillStyle = col
  ctx.beginPath()
  ctx.arc(px, py - pr * 1.35, pr, Math.PI * 0.82, Math.PI * 2.18)
  ctx.lineTo(px, py)
  ctx.closePath()
  ctx.fill()
  shadow(ctx, u, false)
  ctx.fillStyle = '#FFFFFF'
  ctx.beginPath()
  ctx.arc(px, py - pr * 1.35, pr * 0.4, 0, Math.PI * 2)
  ctx.fill()
  // label
  const lp = ease.outCubic(win(t, 0.55, 1.05))
  if (lp <= 0) return
  const lx = px + pr * 1.3
  const maxW = r.x + r.w - lx
  const tp = fitLine(ctx, g.text || ' ', (x) => body(800, x), maxW - 40 * u, r.h * 0.2)
  const sp = g.sub.trim() ? fitLine(ctx, g.sub, (x) => body(600, x), maxW - 40 * u, r.h * 0.12) : 0
  ctx.font = body(800, tp)
  const tw = ctx.measureText(g.text).width
  ctx.font = body(600, sp || 1)
  const sw = sp ? ctx.measureText(g.sub).width : 0
  const bw = (Math.max(tw, sw) + 40 * u) * lp
  const bh = tp * 1.5 + (sp ? sp * 1.5 : 0)
  const by = ground - pr * 1.35 - bh / 2
  ctx.save()
  ctx.beginPath()
  ctx.rect(lx, by - 10 * u, bw + 10 * u, bh + 20 * u)
  ctx.clip()
  shadow(ctx, u)
  fillRoundRect(ctx, lx, by, Math.max(bw, 1), bh, 12 * u, '#FFFFFF')
  shadow(ctx, u, false)
  fillRoundRect(ctx, lx, by, 8 * u, bh, 4 * u, col)
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#0B0F19'
  ctx.font = body(800, tp)
  ctx.fillText(g.text, lx + 24 * u, by + tp * 0.8)
  if (sp) {
    ctx.fillStyle = '#4B5563'
    ctx.font = body(600, sp)
    ctx.fillText(g.sub, lx + 24 * u, by + tp * 1.5 + sp * 0.72)
  }
  ctx.restore()
}

function breaking(ctx: Ctx, g: Graphic, r: Rect, t: number, _a: number, u: number, col: string) {
  // red strip wipes in from the left, the label box pops, then the text types in; a light sweeps
  const wipe = ease.outCubic(win(t, 0, 0.45))
  ctx.save()
  ctx.beginPath()
  ctx.rect(r.x, r.y - 10 * u, r.w * wipe, r.h + 20 * u)
  ctx.clip()
  shadow(ctx, u)
  fillRoundRect(ctx, r.x, r.y, r.w, r.h, 8 * u, col)
  shadow(ctx, u, false)
  const tag = (g.sub.trim() || 'ব্রেকিং').slice(0, 24)
  const tp = r.h * 0.42
  ctx.font = display(800, tp)
  const tw = ctx.measureText(tag).width + 36 * u
  const pop = ease.outBack(win(t, 0.25, 0.55))
  ctx.save()
  ctx.translate(r.x + tw / 2 + 8 * u, r.y + r.h / 2)
  ctx.scale(pop, pop)
  fillRoundRect(ctx, -tw / 2, -r.h * 0.38, tw, r.h * 0.76, 6 * u, '#FFFFFF')
  ctx.fillStyle = col
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(tag, 0, tp * 0.06)
  ctx.restore()
  // the line itself
  const x0 = r.x + tw + 30 * u
  const maxW = r.x + r.w - x0 - 16 * u
  const lp = fitLine(ctx, g.text || ' ', (x) => body(700, x), maxW, r.h * 0.42)
  const shown = Math.round(g.text.length * win(t, 0.45, 0.45 + Math.min(1.4, g.text.length * 0.025)))
  ctx.font = body(700, lp)
  ctx.fillStyle = '#FFFFFF'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.fillText(g.text.slice(0, shown), x0, r.y + r.h / 2 + lp * 0.06)
  // a moving light every 2.4 s
  const sw = ((t - 0.6) % 2.4) / 2.4
  if (t > 0.6) {
    const gx = r.x + sw * (r.w + 200 * u) - 100 * u
    const grad = ctx.createLinearGradient(gx - 80 * u, 0, gx + 80 * u, 0)
    grad.addColorStop(0, 'rgba(255,255,255,0)')
    grad.addColorStop(0.5, 'rgba(255,255,255,0.22)')
    grad.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = grad
    ctx.fillRect(r.x, r.y, r.w, r.h)
  }
  ctx.restore()
}

function live(ctx: Ctx, g: Graphic, r: Rect, t: number, a: number, u: number, col: string) {
  const k = ease.outBack(a)
  const h = r.h
  const tag = (g.text.trim() || 'লাইভ').slice(0, 14)
  ctx.font = display(800, h * 0.5)
  const tw = ctx.measureText(tag).width
  const bw = h * 0.95 + tw + 26 * u
  ctx.save()
  ctx.translate(r.x, r.y + h / 2)
  ctx.scale(k, k)
  shadow(ctx, u)
  fillRoundRect(ctx, 0, -h / 2, bw, h, h * 0.2, col)
  shadow(ctx, u, false)
  // pulsing dot
  const pulse = 0.5 + 0.5 * Math.sin(t * 6)
  ctx.fillStyle = `rgba(255,255,255,${0.35 + 0.65 * pulse})`
  ctx.beginPath()
  ctx.arc(h * 0.48, 0, h * 0.17, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = `rgba(255,255,255,${0.6 * (1 - pulse)})`
  ctx.lineWidth = 3 * u
  ctx.beginPath()
  ctx.arc(h * 0.48, 0, h * (0.2 + 0.12 * (1 - pulse)), 0, Math.PI * 2)
  ctx.stroke()
  ctx.fillStyle = '#FFFFFF'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.font = display(800, h * 0.5)
  ctx.fillText(tag, h * 0.82, h * 0.03)
  ctx.restore()
  // the place / time beside it slides out
  if (g.sub.trim()) {
    const sp = ease.outCubic(win(t, 0.35, 0.8))
    const x0 = r.x + bw * k + 8 * u
    const maxW = r.x + r.w - x0
    const px = fitLine(ctx, g.sub, (x) => body(700, x), Math.max(20 * u, maxW - 30 * u), h * 0.4)
    ctx.font = body(700, px)
    const w = (ctx.measureText(g.sub).width + 30 * u) * sp
    ctx.save()
    ctx.beginPath()
    ctx.rect(x0, r.y, w, h)
    ctx.clip()
    fillRoundRect(ctx, x0, r.y, w + h * 0.2, h, h * 0.2, 'rgba(11,15,25,0.82)')
    ctx.fillStyle = '#FFFFFF'
    ctx.textBaseline = 'middle'
    ctx.fillText(g.sub, x0 + 15 * u, r.y + h / 2 + px * 0.05)
    ctx.restore()
  }
}

function quote(ctx: Ctx, g: Graphic, r: Rect, t: number, a: number, u: number, col: string) {
  const k = ease.outCubic(a)
  ctx.translate(0, (1 - k) * 30 * u)
  shadow(ctx, u)
  fillRoundRect(ctx, r.x, r.y, r.w, r.h, 24 * u, 'rgba(255,255,255,0.97)')
  shadow(ctx, u, false)
  fillRoundRect(ctx, r.x, r.y, r.w, 10 * u, 5 * u, col)
  // big quote mark
  ctx.fillStyle = rgba(col, 0.9)
  ctx.font = display(800, r.h * 0.5)
  ctx.textAlign = 'left'
  ctx.textBaseline = 'top'
  ctx.fillText('“', r.x + 22 * u, r.y + 6 * u)
  // the words appear line by line
  const padL = 30 * u
  const maxW = r.w - padL * 2
  const subH = g.sub.trim() ? r.h * 0.17 : 0
  const fit = fitText(ctx, g.text || ' ', (px) => body(700, px), maxW, 4, r.h * 0.13, r.h * 0.07, 1.3)
  ctx.fillStyle = '#0B0F19'
  ctx.font = body(700, fit.size)
  ctx.textBaseline = 'middle'
  const top = r.y + r.h * 0.33
  fit.lines.forEach((line, i) => {
    const p = ease.outCubic(win(t, 0.3 + i * 0.18, 0.6 + i * 0.18))
    ctx.globalAlpha = p
    ctx.fillText(line, r.x + padL + (1 - p) * 16 * u, top + i * fit.lineHeight)
  })
  ctx.globalAlpha = 1
  if (subH) {
    const p = win(t, 0.6, 1)
    ctx.globalAlpha = p
    ctx.fillStyle = col
    ctx.fillRect(r.x + padL, r.y + r.h - subH - 6 * u, 40 * u, 5 * u)
    const sp = fitLine(ctx, g.sub, (x) => body(700, x), maxW - 50 * u, subH * 0.62)
    ctx.font = body(700, sp)
    ctx.fillStyle = '#374151'
    ctx.fillText(g.sub, r.x + padL + 52 * u, r.y + r.h - subH - 3 * u)
    ctx.globalAlpha = 1
  }
}

function netBadge(ctx: Ctx, x: number, y: number, s: number, kind: 'fb' | 'yt' | 'web', u: number) {
  if (kind === 'fb') {
    ctx.fillStyle = '#1877F2'
    ctx.beginPath()
    ctx.arc(x, y, s / 2, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#FFFFFF'
    ctx.font = `800 ${s * 0.72}px Arial, sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('f', x + s * 0.03, y + s * 0.06)
  } else if (kind === 'yt') {
    fillRoundRect(ctx, x - s * 0.55, y - s * 0.38, s * 1.1, s * 0.76, s * 0.2, '#FF0000')
    ctx.fillStyle = '#FFFFFF'
    ctx.beginPath()
    ctx.moveTo(x - s * 0.14, y - s * 0.2)
    ctx.lineTo(x + s * 0.22, y)
    ctx.lineTo(x - s * 0.14, y + s * 0.2)
    ctx.closePath()
    ctx.fill()
  } else {
    ctx.strokeStyle = '#FFFFFF'
    ctx.lineWidth = 3 * u
    ctx.beginPath()
    ctx.arc(x, y, s * 0.4, 0, Math.PI * 2)
    ctx.moveTo(x - s * 0.4, y)
    ctx.lineTo(x + s * 0.4, y)
    ctx.ellipse(x, y, s * 0.18, s * 0.4, 0, 0, Math.PI * 2)
    ctx.stroke()
  }
}

function social(ctx: Ctx, g: Graphic, r: Rect, t: number, _a: number, u: number, col: string) {
  const h = r.h
  const wipe = ease.outCubic(win(t, 0, 0.5))
  ctx.save()
  ctx.beginPath()
  ctx.rect(r.x, r.y - 20 * u, r.w * wipe + 4, h + 40 * u)
  ctx.clip()
  shadow(ctx, u)
  fillRoundRect(ctx, r.x, r.y, r.w, h, h / 2, BRAND.navy)
  shadow(ctx, u, false)
  // icons pop one after another
  const icons: ('fb' | 'yt' | 'web')[] = ['fb', 'yt', 'web']
  const s = h * 0.56
  icons.forEach((k, i) => {
    const p = ease.outBack(win(t, 0.25 + i * 0.12, 0.55 + i * 0.12))
    if (p <= 0) return
    ctx.save()
    const cx = r.x + h * 0.55 + i * s * 1.25
    ctx.translate(cx, r.y + h / 2)
    ctx.scale(p, p)
    netBadge(ctx, 0, 0, s, k, u)
    ctx.restore()
  })
  const x0 = r.x + h * 0.55 + 3 * s * 1.25 - s * 0.2
  const maxW = r.x + r.w - x0 - h * 0.4
  const tp = fitLine(ctx, g.text || ' ', (x) => body(800, x), maxW, h * 0.34)
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#FFFFFF'
  ctx.font = body(800, tp)
  ctx.fillText(g.text, x0, r.y + h * (g.sub.trim() ? 0.38 : 0.52))
  if (g.sub.trim()) {
    const sp = fitLine(ctx, g.sub, (x) => body(600, x), maxW, h * 0.22)
    ctx.font = body(600, sp)
    ctx.fillStyle = col === BRAND.navy ? '#9EC5F0' : rgba('#FFFFFF', 0.85)
    ctx.fillText(g.sub, x0, r.y + h * 0.72)
  }
  ctx.restore()
}

function fact(ctx: Ctx, g: Graphic, r: Rect, t: number, a: number, u: number, col: string) {
  const k = ease.outCubic(a)
  ctx.translate((1 - k) * -40 * u, 0)
  ctx.globalAlpha *= k
  shadow(ctx, u)
  fillRoundRect(ctx, r.x, r.y, r.w, r.h, 20 * u, 'rgba(11,39,70,0.94)')
  shadow(ctx, u, false)
  // header chip with an "i" mark
  const head = (g.sub.trim() || 'জানা দরকার').slice(0, 30)
  const hp = r.h * 0.13
  ctx.font = body(800, hp)
  const hw = ctx.measureText(head).width + hp * 2.6
  fillRoundRect(ctx, r.x + 24 * u, r.y + 22 * u, hw, hp * 1.8, hp * 0.9, col)
  ctx.fillStyle = ink(g.color)
  ctx.beginPath()
  ctx.arc(r.x + 24 * u + hp * 0.95, r.y + 22 * u + hp * 0.9, hp * 0.55, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = col
  ctx.font = body(800, hp * 0.8)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('i', r.x + 24 * u + hp * 0.95, r.y + 22 * u + hp * 0.95)
  ctx.fillStyle = ink(g.color)
  ctx.font = body(800, hp)
  ctx.textAlign = 'left'
  ctx.fillText(head, r.x + 24 * u + hp * 1.8, r.y + 22 * u + hp * 0.98)
  const top = r.y + 22 * u + hp * 1.8 + 18 * u
  const fit = fitText(ctx, g.text || ' ', (px) => body(700, px), r.w - 56 * u, 3, r.h * 0.14, r.h * 0.07, 1.3)
  ctx.font = body(700, fit.size)
  ctx.fillStyle = '#FFFFFF'
  fit.lines.forEach((line, i) => {
    const p = ease.outCubic(win(t, 0.35 + i * 0.15, 0.65 + i * 0.15))
    ctx.globalAlpha = k * p
    ctx.fillText(line, r.x + 28 * u, top + fit.lineHeight * (i + 0.5))
  })
}

function timer(ctx: Ctx, g: Graphic, r: Rect, t: number, a: number, u: number, col: string) {
  const total = Math.max(1, Math.round(g.value || 10))
  const left = Math.max(0, total - t)
  const cx = r.x + r.w / 2
  const R = r.w * 0.44
  const cy = r.y + R + r.w * 0.04
  const k = ease.outBack(a)
  ctx.translate(cx, cy)
  ctx.scale(k, k)
  shadow(ctx, u)
  ctx.fillStyle = 'rgba(11,15,25,0.86)'
  ctx.beginPath()
  ctx.arc(0, 0, R, 0, Math.PI * 2)
  ctx.fill()
  shadow(ctx, u, false)
  ctx.lineWidth = R * 0.13
  ctx.strokeStyle = 'rgba(255,255,255,0.18)'
  ctx.beginPath()
  ctx.arc(0, 0, R * 0.84, 0, Math.PI * 2)
  ctx.stroke()
  ctx.strokeStyle = left <= 3 ? '#EF4444' : col === BRAND.navy ? '#60A5FA' : col
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.arc(0, 0, R * 0.84, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamp(left / total, 0, 1))
  ctx.stroke()
  const n = Math.ceil(left - 1e-6)
  const tick = 1 - (left - Math.floor(left))
  const pop = n <= 3 ? 1 + 0.12 * (1 - ease.outCubic(clamp(tick * 3))) : 1
  ctx.fillStyle = '#FFFFFF'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = display(800, R * (n >= 100 ? 0.62 : 0.85) * pop)
  ctx.fillText(bnDigits(n), 0, R * 0.04)
  if (g.text.trim()) {
    ctx.font = body(700, r.w * 0.1)
    ctx.fillStyle = '#FFFFFF'
    ctx.shadowColor = 'rgba(0,0,0,0.6)'
    ctx.shadowBlur = 8 * u
    ctx.fillText(g.text.slice(0, 20), 0, R + r.w * 0.11)
  }
}

function title(ctx: Ctx, g: Graphic, r: Rect, t: number, _a: number, u: number, col: string) {
  const kickH = g.sub.trim() ? r.h * 0.2 : 0
  const fit = fitText(ctx, g.text || ' ', (px) => display(800, px), r.w, 2, r.h * 0.4, r.h * 0.16, 1.12)
  ctx.font = display(800, fit.size)
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  // kicker
  if (kickH) {
    const p = ease.outCubic(win(t, 0, 0.35))
    ctx.font = body(800, kickH * 0.62)
    const kw = ctx.measureText(g.sub).width + 24 * u
    ctx.save()
    ctx.beginPath()
    ctx.rect(r.x, r.y, kw * p, kickH)
    ctx.clip()
    fillRoundRect(ctx, r.x, r.y, kw, kickH, 6 * u, col)
    ctx.fillStyle = ink(g.color)
    ctx.fillText(g.sub, r.x + 12 * u, r.y + kickH / 2 + 1 * u)
    ctx.restore()
  }
  // words rise one by one, line by line
  ctx.font = display(800, fit.size)
  let wi = 0
  const top = r.y + kickH + 10 * u
  fit.lines.forEach((line, li) => {
    let x = r.x
    const cy = top + fit.lineHeight * (li + 0.5)
    for (const w of line.split(/\s+/)) {
      const p = ease.outBack(win(t, 0.15 + wi * 0.09, 0.45 + wi * 0.09))
      const ww = ctx.measureText(w + ' ').width
      if (p > 0) {
        ctx.save()
        ctx.globalAlpha *= clamp(p)
        ctx.translate(x, cy + (1 - p) * fit.size * 0.5)
        ctx.shadowColor = 'rgba(0,0,0,0.55)'
        ctx.shadowBlur = 14 * u
        ctx.fillStyle = '#FFFFFF'
        ctx.fillText(w, 0, 0)
        ctx.restore()
      }
      x += ww
      wi++
    }
  })
  // underline sweeps under the last line
  const lastW = (() => {
    const l = fit.lines[fit.lines.length - 1] || ''
    return ctx.measureText(l).width
  })()
  const p = ease.outCubic(win(t, 0.4 + wi * 0.09, 0.8 + wi * 0.09))
  fillRoundRect(ctx, r.x, top + fit.lineHeight * fit.lines.length + 4 * u, Math.max(1, lastW * p), 10 * u, 5 * u, col)
}

function progress(ctx: Ctx, g: Graphic, r: Rect, t: number, a: number, u: number, col: string) {
  const n = Math.max(1, Math.min(12, Math.round(g.value2 || 1)))
  const at = Math.max(1, Math.min(n, Math.round(g.value || 1)))
  const k = ease.outCubic(a)
  ctx.globalAlpha *= k
  shadow(ctx, u)
  fillRoundRect(ctx, r.x, r.y, r.w, r.h, r.h * 0.22, 'rgba(11,15,25,0.86)')
  shadow(ctx, u, false)
  const word = (g.sub.trim() || 'পর্ব').slice(0, 12)
  const head = `${word} ${bnDigits(at)}/${bnDigits(n)}`
  const hp = r.h * 0.36
  ctx.font = display(800, hp)
  const hw = ctx.measureText(head).width + 28 * u
  fillRoundRect(ctx, r.x + 8 * u, r.y + 8 * u, hw, r.h - 16 * u, r.h * 0.18, col)
  ctx.fillStyle = ink(g.color)
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.fillText(head, r.x + 22 * u, r.y + r.h / 2 + hp * 0.05)
  const x0 = r.x + hw + 22 * u
  const maxW = r.x + r.w - x0 - 16 * u
  if (g.text.trim()) {
    const tp = fitLine(ctx, g.text, (x) => body(700, x), maxW, r.h * 0.32)
    ctx.font = body(700, tp)
    ctx.fillStyle = '#FFFFFF'
    ctx.fillText(g.text, x0, r.y + r.h * 0.4)
  }
  // the segmented bar, this step filling in
  const gap = 6 * u
  const sw = (maxW - gap * (n - 1)) / n
  const by = r.y + r.h * 0.72
  for (let i = 0; i < n; i++) {
    const fill = i + 1 < at ? 1 : i + 1 === at ? ease.outCubic(win(t, 0.3, 1.1)) : 0
    fillRoundRect(ctx, x0 + i * (sw + gap), by, sw, 8 * u, 4 * u, 'rgba(255,255,255,0.25)')
    if (fill > 0) fillRoundRect(ctx, x0 + i * (sw + gap), by, Math.max(1, sw * fill), 8 * u, 4 * u, col === BRAND.navy ? '#60A5FA' : col)
  }
}

function compare(ctx: Ctx, g: Graphic, r: Rect, t: number, a: number, u: number, col: string) {
  const k = ease.outCubic(a)
  ctx.globalAlpha *= k
  shadow(ctx, u)
  fillRoundRect(ctx, r.x, r.y, r.w, r.h, 22 * u, 'rgba(255,255,255,0.97)')
  shadow(ctx, u, false)
  const vals = [g.value, g.value2]
  const names = [g.text || 'আগে', g.sub || 'এখন']
  const max = Math.max(1e-9, Math.abs(vals[0]), Math.abs(vals[1]))
  const rows = 2
  const padX = 28 * u
  const rowH = (r.h - 40 * u) / rows
  const colours = ['#94A3B8', col === BRAND.navy ? BRAND.blue : col]
  const dec = vals.some((v) => !Number.isInteger(v)) ? 1 : 0
  for (let i = 0; i < rows; i++) {
    const y = r.y + 20 * u + i * rowH
    const np = fitLine(ctx, names[i], (x) => body(700, x), r.w * 0.6, rowH * 0.26)
    ctx.font = body(700, np)
    ctx.fillStyle = '#374151'
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.fillText(names[i], r.x + padX, y + rowH * 0.22)
    const p = ease.outCubic(win(t, 0.3 + i * 0.25, 1.2 + i * 0.25))
    const barMax = r.w - padX * 2
    const bw = Math.max(6 * u, (barMax * 0.72 * Math.abs(vals[i])) / max) * p
    fillRoundRect(ctx, r.x + padX, y + rowH * 0.42, bw, rowH * 0.36, 8 * u, colours[i])
    const v = bnNumberFmt(vals[i] * p, dec)
    ctx.font = display(800, rowH * 0.34)
    ctx.fillStyle = '#0B0F19'
    ctx.fillText(v, r.x + padX + bw + 12 * u, y + rowH * 0.61)
  }
}

function handle(ctx: Ctx, g: Graphic, r: Rect, t: number, _a: number, u: number, col: string) {
  const h = r.h
  // the round badge pops, then the plate unrolls from behind it
  const pop = ease.outBack(win(t, 0, 0.4))
  const roll = ease.outCubic(win(t, 0.2, 0.7))
  const R = h * 0.5
  const cx = r.x + R
  const cy = r.y + h / 2
  ctx.save()
  ctx.beginPath()
  ctx.rect(r.x + R, r.y - 10 * u, (r.w - R) * roll, h + 20 * u)
  ctx.clip()
  shadow(ctx, u)
  fillRoundRect(ctx, r.x + R * 0.6, r.y + h * 0.12, r.w - R * 0.6, h * 0.76, h * 0.38, '#FFFFFF')
  shadow(ctx, u, false)
  const x0 = r.x + R * 2 + 16 * u
  const maxW = r.x + r.w - x0 - 24 * u
  const tp = fitLine(ctx, g.text || ' ', (x) => body(800, x), maxW, h * 0.27)
  ctx.font = body(800, tp)
  ctx.fillStyle = '#0B0F19'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.fillText(g.text, x0, cy - (g.sub.trim() ? h * 0.12 : 0))
  if (g.sub.trim()) {
    const sp = fitLine(ctx, g.sub, (x) => body(600, x), maxW, h * 0.18)
    ctx.font = body(600, sp)
    ctx.fillStyle = col === BRAND.navy ? BRAND.blue : col
    ctx.fillText(g.sub, x0, cy + h * 0.17)
  }
  ctx.restore()
  ctx.save()
  ctx.translate(cx, cy)
  ctx.scale(pop, pop)
  shadow(ctx, u)
  ctx.fillStyle = col
  ctx.beginPath()
  ctx.arc(0, 0, R, 0, Math.PI * 2)
  ctx.fill()
  shadow(ctx, u, false)
  // initials of the name, like a profile badge
  const initials = (g.text.trim().split(/\s+/)[0] || 'ম').slice(0, 1)
  ctx.fillStyle = ink(g.color)
  ctx.font = display(800, R * 0.95)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(initials, 0, R * 0.06)
  ctx.restore()
}

// ---------------------------------------------------------------------------
// r61: news ticker + four more lower thirds
// ---------------------------------------------------------------------------

/** A scrolling news strip: label box on the left, the items run right to left, forever. */
function ticker(ctx: Ctx, g: Graphic, r: Rect, t: number, _a: number, u: number, col: string) {
  const h = r.h
  const rise = ease.outCubic(win(t, 0, 0.4))
  ctx.save()
  ctx.translate(0, (1 - rise) * h * 1.2)
  ctx.fillStyle = 'rgba(11,15,25,0.92)'
  ctx.fillRect(r.x, r.y, r.w, h)
  ctx.fillStyle = col
  ctx.fillRect(r.x, r.y, r.w, Math.max(2, 3 * u))
  const tag = (g.sub.trim() || 'সর্বশেষ').slice(0, 16)
  ctx.font = display(800, h * 0.5)
  const tw = ctx.measureText(tag).width + h * 0.9
  // the running text, clipped to the right of the label
  const items = g.text.split('|').map((x) => x.trim()).filter(Boolean)
  const line = (items.length ? items : ['…']).join('     ◆     ') + '     ◆     '
  const fs = h * 0.46
  ctx.font = body(700, fs)
  const lw = Math.max(1, ctx.measureText(line).width)
  const speed = (clamp(g.value || 5, 1, 10) * 22 + 30) * u * (r.w / Math.max(1, r.w)) // px per second
  const x0 = r.x + tw
  const off = ((Math.max(0, t - 0.4) * speed) % lw) || 0
  ctx.save()
  ctx.beginPath()
  ctx.rect(x0, r.y, r.x + r.w - x0, h)
  ctx.clip()
  ctx.fillStyle = '#FFFFFF'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  for (let x = x0 + h * 0.4 - off; x < r.x + r.w; x += lw) ctx.fillText(line, x, r.y + h / 2 + fs * 0.06)
  ctx.restore()
  // label box with a slanted edge
  ctx.fillStyle = col
  ctx.beginPath()
  ctx.moveTo(r.x, r.y)
  ctx.lineTo(r.x + tw, r.y)
  ctx.lineTo(r.x + tw - h * 0.3, r.y + h)
  ctx.lineTo(r.x, r.y + h)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = ink(g.color)
  ctx.font = display(800, h * 0.5)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(tag, r.x + (tw - h * 0.3) / 2 + h * 0.05, r.y + h / 2 + h * 0.03)
  ctx.restore()
}

/** Two tiers: name on a colour bar, role on a white bar under it; both wipe in. */
function ltBar(ctx: Ctx, g: Graphic, r: Rect, t: number, _a: number, u: number, col: string) {
  const h1 = r.h * 0.56
  const h2 = r.h * 0.4
  const w1 = ease.outCubic(win(t, 0, 0.45))
  const w2 = ease.outCubic(win(t, 0.2, 0.65))
  const pad = 22 * u
  ctx.save()
  shadow(ctx, u)
  ctx.font = body(800, h1 * 0.56)
  const nameW = Math.min(r.w, ctx.measureText(g.text || ' ').width + pad * 2 + 10 * u)
  fillRoundRect(ctx, r.x, r.y, nameW * w1, h1, 4 * u, col)
  ctx.font = body(600, h2 * 0.56)
  const subW = g.sub.trim() ? Math.min(r.w, Math.max(nameW * 0.6, ctx.measureText(g.sub).width + pad * 2)) : 0
  if (subW) fillRoundRect(ctx, r.x, r.y + h1, subW * w2, h2, 4 * u, '#FFFFFF')
  shadow(ctx, u, false)
  // accent notch
  ctx.fillStyle = '#FFFFFF'
  ctx.fillRect(r.x, r.y, 6 * u * w1, h1)
  ctx.beginPath()
  ctx.rect(r.x, r.y, nameW * w1, h1)
  ctx.clip()
  const np = fitLine(ctx, g.text || ' ', (x) => body(800, x), nameW - pad * 2, h1 * 0.56)
  ctx.font = body(800, np)
  ctx.fillStyle = ink(g.color)
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.fillText(g.text, r.x + pad, r.y + h1 / 2 + np * 0.06)
  ctx.restore()
  if (subW) {
    ctx.save()
    ctx.beginPath()
    ctx.rect(r.x, r.y + h1, subW * w2, h2)
    ctx.clip()
    const sp = fitLine(ctx, g.sub, (x) => body(600, x), subW - pad * 2, h2 * 0.56)
    ctx.font = body(600, sp)
    ctx.fillStyle = '#1F2937'
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.fillText(g.sub, r.x + pad, r.y + h1 + h2 / 2 + sp * 0.06)
    ctx.restore()
  }
}

/** A slanted colour block slides in, the name and role follow on a dark plate. */
function ltSlant(ctx: Ctx, g: Graphic, r: Rect, t: number, _a: number, u: number, col: string) {
  const h = r.h
  const k = ease.outCubic(win(t, 0, 0.45))
  const p = ease.outCubic(win(t, 0.2, 0.7))
  const sl = h * 0.35
  const bw = h * 0.55
  ctx.save()
  shadow(ctx, u)
  // dark plate
  const pw = (r.w - bw * 0.6) * p
  ctx.fillStyle = 'rgba(11,15,25,0.9)'
  ctx.beginPath()
  ctx.moveTo(r.x + bw * 0.6, r.y)
  ctx.lineTo(r.x + bw * 0.6 + pw, r.y)
  ctx.lineTo(r.x + bw * 0.6 + pw - sl, r.y + h)
  ctx.lineTo(r.x + bw * 0.6 - sl, r.y + h)
  ctx.closePath()
  ctx.fill()
  // colour block
  const bx = r.x - (1 - k) * bw * 2
  ctx.fillStyle = col
  ctx.beginPath()
  ctx.moveTo(bx + sl, r.y)
  ctx.lineTo(bx + bw + sl, r.y)
  ctx.lineTo(bx + bw, r.y + h)
  ctx.lineTo(bx, r.y + h)
  ctx.closePath()
  ctx.fill()
  shadow(ctx, u, false)
  ctx.beginPath()
  ctx.rect(r.x + bw * 0.6, r.y, pw, h)
  ctx.clip()
  const x0 = r.x + bw + sl + 14 * u
  const maxW = r.x + r.w - x0 - sl - 10 * u
  const np = fitLine(ctx, g.text || ' ', (x) => display(800, x), maxW, h * (g.sub.trim() ? 0.36 : 0.46))
  ctx.font = display(800, np)
  ctx.fillStyle = '#FFFFFF'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.fillText(g.text, x0, r.y + h * (g.sub.trim() ? 0.38 : 0.52))
  if (g.sub.trim()) {
    const sp = fitLine(ctx, g.sub, (x) => body(600, x), maxW, h * 0.24)
    ctx.font = body(600, sp)
    ctx.fillStyle = 'rgba(255,255,255,0.82)'
    ctx.fillText(g.sub, x0, r.y + h * 0.74)
  }
  ctx.restore()
}

/** Minimal: a thin line draws across, the name rises above it, the role drops below. */
function ltLine(ctx: Ctx, g: Graphic, r: Rect, t: number, _a: number, u: number, col: string) {
  const h = r.h
  const line = ease.inOutCubic(win(t, 0, 0.5))
  const up = ease.outCubic(win(t, 0.3, 0.75))
  const mid = r.y + h * 0.56
  ctx.save()
  ctx.shadowColor = 'rgba(0,0,0,0.55)'
  ctx.shadowBlur = 10 * u
  ctx.fillStyle = col
  ctx.fillRect(r.x, mid - 2 * u, r.w * line, 4 * u)
  ctx.beginPath()
  ctx.rect(r.x - 4 * u, r.y - 20 * u, r.w + 8 * u, mid - r.y + 18 * u)
  ctx.clip()
  const np = fitLine(ctx, g.text || ' ', (x) => display(800, x), r.w, h * 0.42)
  ctx.font = display(800, np)
  ctx.fillStyle = '#FFFFFF'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  ctx.fillText(g.text, r.x, mid - 8 * u + (1 - up) * h * 0.5)
  ctx.restore()
  if (g.sub.trim()) {
    ctx.save()
    ctx.shadowColor = 'rgba(0,0,0,0.55)'
    ctx.shadowBlur = 8 * u
    ctx.beginPath()
    ctx.rect(r.x - 4 * u, mid + 2 * u, r.w + 8 * u, h)
    ctx.clip()
    const sp = fitLine(ctx, g.sub, (x) => body(600, x), r.w, h * 0.3)
    ctx.font = body(600, sp)
    ctx.fillStyle = '#F3F4F6'
    ctx.textAlign = 'left'
    ctx.textBaseline = 'top'
    ctx.fillText(g.sub, r.x, mid + 8 * u - (1 - up) * h * 0.4)
    ctx.restore()
  }
}

/** Place box on the left, the headline on a white plate beside it. */
function ltDuo(ctx: Ctx, g: Graphic, r: Rect, t: number, _a: number, u: number, col: string) {
  const h = r.h
  const pop = ease.outBack(win(t, 0, 0.4))
  const roll = ease.outCubic(win(t, 0.2, 0.7))
  const place = (g.sub.trim() || 'স্থান').slice(0, 20)
  ctx.font = display(800, h * 0.4)
  const pw = ctx.measureText(place).width + h * 0.9
  ctx.save()
  shadow(ctx, u)
  ctx.save()
  ctx.beginPath()
  ctx.rect(r.x + pw * 0.5, r.y - 10 * u, (r.w - pw * 0.5) * roll, h + 20 * u)
  ctx.clip()
  fillRoundRect(ctx, r.x + pw * 0.5, r.y + h * 0.08, r.w - pw * 0.5, h * 0.84, 6 * u, '#FFFFFF')
  shadow(ctx, u, false)
  const x0 = r.x + pw + 16 * u
  const lp = fitLine(ctx, g.text || ' ', (x) => body(800, x), r.x + r.w - x0 - 16 * u, h * 0.42)
  ctx.font = body(800, lp)
  ctx.fillStyle = '#0B0F19'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.fillText(g.text, x0, r.y + h / 2 + lp * 0.06)
  ctx.restore()
  shadow(ctx, u)
  ctx.translate(r.x + pw / 2, r.y + h / 2)
  ctx.scale(pop, pop)
  fillRoundRect(ctx, -pw / 2, -h / 2, pw, h, 6 * u, col)
  shadow(ctx, u, false)
  // a small pin dot before the place
  ctx.fillStyle = ink(g.color)
  ctx.beginPath()
  ctx.arc(-pw / 2 + h * 0.32, 0, h * 0.09, 0, Math.PI * 2)
  ctx.fill()
  ctx.font = display(800, h * 0.4)
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.fillText(place, -pw / 2 + h * 0.52, h * 0.04)
  ctx.restore()
}

/** Every graphic showing at main-video second `src`, drawn in order. */
export function drawGraphicsAt(ctx: Ctx, list: Graphic[], v: Rect, src: number) {
  for (const g of list) {
    if (src >= g.at && src < g.at + g.dur) drawGraphic(ctx, g, v, src - g.at)
  }
}
