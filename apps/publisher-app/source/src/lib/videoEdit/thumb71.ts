/** r71 (Hafiz: "থাম্বনেইল টেমপ্লেট আরো আকর্ষণীয় ২০ টি") — twenty bolder thumbnails, drawn with the tools of thumb.ts. */
import type { ThumbTemplate } from './config'
import type { Picture } from './draw'
import { bnDigits, clamp, rnd } from './motion'
import { bigArrow, body, circle, cover, disp, drawRich, fitTitle, FULL, hGrad, inkOn, lines, picture, pill, rgba, shade, smallText, star, type TC } from './thumb'
import type { Rect } from './timeline'

const TAU = Math.PI * 2

interface Block {
  max?: number
  /** Most lines on a wide, square and tall picture. */
  n?: [number, number, number]
  color?: string
  hi?: string
  sub?: string
  al?: 'left' | 'center' | 'right'
  v?: 'top' | 'mid' | 'bottom'
  shadow?: boolean
  stroke?: string
  marker?: boolean
  markerInk?: string
}
/** The small line and the headline together, fitted into a box. */
function block(c: TC, r: Rect, o: Block = {}) {
  const { u } = c
  const al = o.al ?? 'left'
  const subH = c.sub ? 48 * u : 0
  const [a, b, t] = o.n ?? [4, 3, 4]
  const f = fitTitle(c, r.w, lines(c, a, b, t), o.max ?? 84, 26, disp, o.marker ? 1.3 : 1.18, r.h - subH)
  const h = f.h + subH
  const y = o.v === 'top' ? r.y : o.v === 'bottom' ? r.y + r.h - h : r.y + (r.h - h) / 2
  const x = al === 'center' ? r.x + r.w / 2 : al === 'right' ? r.x + r.w : r.x
  smallText(c, c.sub, x, y, o.sub ?? c.pal.accent, 31, al, 700)
  drawRich(c.ctx, f, disp, x, y + subH, { color: o.color ?? '#fff', hi: o.hi ?? c.pal.accent, align: al, shadow: o.shadow, stroke: o.stroke, marker: o.marker, markerInk: o.markerInk })
  return { x, y, w: f.w, h, f }
}
/** Text side and picture side: beside each other on a wide picture, one under the other otherwise. */
function halves(c: TC, share = 0.5): { text: Rect; pic: Rect } {
  const { W, H, pad } = c
  if (c.wide) return { text: { x: pad, y: pad * 2.3, w: W * share - pad * 1.5, h: H - pad * 4.6 }, pic: { x: W * share, y: 0, w: W * (1 - share), h: H } }
  const cut = H * (c.tall ? 0.58 : 0.54)
  return { text: { x: pad, y: cut + pad * 0.7, w: W - pad * 2, h: H - cut - pad * 1.5 }, pic: { x: 0, y: 0, w: W, h: cut } }
}
function fill(c: TC, color: string | CanvasGradient, r: Rect = FULL(c)) {
  c.ctx.fillStyle = color
  c.ctx.fillRect(r.x, r.y, r.w, r.h)
}
function diag(c: TC, a: string, b: string) {
  const g = c.ctx.createLinearGradient(0, 0, c.W, c.H)
  g.addColorStop(0, a)
  g.addColorStop(1, b)
  return g
}
function path(c: TC, pts: [number, number][]) {
  c.ctx.beginPath()
  pts.forEach(([x, y], i) => (i ? c.ctx.lineTo(x, y) : c.ctx.moveTo(x, y)))
  c.ctx.closePath()
}
function within(c: TC, f: () => void, g: () => void) {
  c.ctx.save()
  f()
  c.ctx.clip()
  g()
  c.ctx.restore()
}
function tilt(c: TC, x: number, y: number, a: number, f: () => void) {
  c.ctx.save()
  c.ctx.translate(x, y)
  c.ctx.rotate(a)
  f()
  c.ctx.restore()
}
function glow(c: TC, color: string, blur: number, f: () => void) {
  c.ctx.save()
  c.ctx.shadowColor = color
  c.ctx.shadowBlur = blur * c.u
  f()
  c.ctx.restore()
}
const two = (c: TC): [Picture | null, Picture | null] => [c.pic, c.face ?? c.pic]
/** The scene as it would be with `z` times zoom round a point of the box. */
function closer(c: TC, r: Rect, z: number, fx = 0.5, fy = 0.4, pic: Picture | null = c.pic) {
  within(c, () => {
    c.ctx.beginPath()
    c.ctx.rect(r.x, r.y, r.w, r.h)
  }, () => picture(c, { x: r.x - r.w * (z - 1) * fx, y: r.y - r.h * (z - 1) * fy, w: r.w * z, h: r.h * z }, pic))
}
function round(c: TC, r: Rect, rad: number) {
  c.ctx.beginPath()
  c.ctx.roundRect(r.x, r.y, r.w, r.h, rad)
}

export const DESIGNS_71 = {
  /** Rays from behind the person, thick outlined words. */
  sunburst: (c) => {
    const { ctx, W, H, u, pad, pal } = c
    const cx = c.wide ? W * 0.72 : W / 2
    const cy = c.wide ? H * 0.52 : H * (c.tall ? 0.33 : 0.31)
    fill(c, pal.mid)
    const far = Math.hypot(W, H)
    for (let i = 0; i < 24; i += 2) {
      const [a, b] = [(i * TAU) / 24, ((i + 1) * TAU) / 24]
      path(c, [[cx, cy], [cx + Math.cos(a) * far, cy + Math.sin(a) * far], [cx + Math.cos(b) * far, cy + Math.sin(b) * far]])
      ctx.fillStyle = rgba(pal.accent, 0.3)
      ctx.fill()
    }
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, far * 0.5)
    g.addColorStop(0, 'rgba(255,255,255,0.5)')
    g.addColorStop(1, rgba(pal.dark, 0.7))
    fill(c, g)
    const r = c.wide ? H * 0.41 : W * (c.tall ? 0.43 : 0.31)
    glow(c, 'rgba(0,0,0,0.5)', 40, () => {
      ctx.beginPath()
      ctx.arc(cx, cy, r + 14 * u, 0, TAU)
      ctx.fillStyle = '#fff'
      ctx.fill()
    })
    within(c, () => {
      ctx.beginPath()
      ctx.arc(cx, cy, r, 0, TAU)
    }, () => picture(c, { x: cx - r, y: cy - r, w: r * 2, h: r * 2 }, c.face ?? c.pic))
    const y0 = cy + r + pad * 0.3
    block(c, c.wide ? { x: pad, y: pad * 2.4, w: cx - r - pad * 1.2, h: H - pad * 4.6 } : { x: pad, y: y0, w: W - pad * 2, h: H - y0 - pad }, { max: c.wide ? 92 : 104, n: [5, 2, 4], al: c.wide ? 'left' : 'center', stroke: '#0A0A0A', sub: '#fff' })
    if (c.badge) pill(c, c.badge, pad, pad * 0.8, pal.hot, 38)
    c.logo = { corner: c.wide ? 'bl' : 'tr', plate: true, inset: 0 }
  },
  /** Printed dots, one colour, as on an old poster. */
  halftone: (c) => {
    const { ctx, W, H, u, pad, pal } = c
    ctx.save()
    ctx.filter = 'grayscale(1) contrast(1.35)'
    cover(ctx, c.pic, FULL(c))
    ctx.restore()
    ctx.save()
    ctx.globalCompositeOperation = 'multiply'
    fill(c, pal.accent)
    ctx.restore()
    const step = 15 * u
    ctx.fillStyle = rgba(pal.dark, 0.5)
    ctx.beginPath()
    const [tx, ty] = c.wide ? [1, 0.35] : [0.25, 1]
    for (let y = 0, row = 0; y < H + step; y += step * 0.86, row++)
      for (let x = row % 2 ? step / 2 : 0; x < W + step; x += step) {
        const k = c.wide ? 1 - x / W : y / H
        const r = step * 0.62 * clamp(k * 1.5 - 0.35 + 0.1 * Math.sin((x * tx + y * ty) / (90 * u)))
        if (r < 0.6 * u) continue
        ctx.moveTo(x + r, y)
        ctx.arc(x, y, r, 0, TAU)
      }
    ctx.fill()
    const r: Rect = c.wide ? { x: pad, y: pad * 2.4, w: W * 0.58, h: H - pad * 4 } : { x: pad, y: H * 0.5, w: W - pad * 2, h: H * 0.5 - pad }
    block(c, r, { max: 90, v: 'bottom', marker: true, hi: pal.hot, markerInk: inkOn(pal.hot), stroke: '#0A0A0A', sub: '#fff' })
    if (c.badge) pill(c, c.badge, pad, pad * 0.8, '#0A0A0A', 36)
    c.logo = { corner: 'tr', plate: true, inset: 0 }
  },
  /** A magnifying glass over the part that matters. */
  lens: (c) => {
    const { ctx, W, H, u, pad, pal } = c
    picture(c, FULL(c))
    fill(c, rgba('#04080F', 0.45))
    const r = c.wide ? H * 0.34 : W * 0.33
    const cx = c.wide ? W * 0.72 : W * 0.55
    const cy = c.wide ? H * 0.42 : H * (c.tall ? 0.34 : 0.32)
    tilt(c, cx, cy, Math.PI / 4, () => {
      ctx.shadowColor = 'rgba(0,0,0,0.6)'
      ctx.shadowBlur = 30 * u
      ctx.fillStyle = '#1F2937'
      ctx.beginPath()
      ctx.roundRect(r + 6 * u, -26 * u, r * 0.95, 52 * u, 26 * u)
      ctx.fill()
      ctx.shadowColor = 'transparent'
      ctx.fillStyle = pal.accent
      ctx.fillRect(r + 22 * u, -26 * u, 20 * u, 52 * u)
    })
    glow(c, 'rgba(0,0,0,0.6)', 40, () => {
      ctx.beginPath()
      ctx.arc(cx, cy, r + 18 * u, 0, TAU)
      ctx.fillStyle = pal.accent
      ctx.fill()
    })
    within(c, () => {
      ctx.beginPath()
      ctx.arc(cx, cy, r, 0, TAU)
    }, () => {
      const box = { x: cx - r, y: cy - r, w: r * 2, h: r * 2 }
      if (c.face) cover(ctx, c.face, box)
      else closer(c, box, 1.5)
      const g = ctx.createLinearGradient(cx - r, cy - r, cx + r * 0.3, cy + r * 0.3)
      g.addColorStop(0, 'rgba(255,255,255,0.45)')
      g.addColorStop(0.4, 'rgba(255,255,255,0)')
      fill(c, g, box)
    })
    if (c.wide) {
      block(c, { x: pad, y: pad * 2.4, w: cx - r - pad * 2, h: H - pad * 4.8 }, { max: 82, n: [5, 3, 4], shadow: true })
    } else {
      const y0 = cy + r * 1.35
      shade(c, y0 - 120 * u, H, '#04080F', 0, 0.95)
      block(c, { x: pad, y: y0, w: W - pad * 2, h: H - y0 - pad }, { max: 90, v: 'bottom', n: [3, 2, 4], shadow: true })
    }
    if (c.badge) pill(c, c.badge, pad, pad * 0.8, pal.hot, 36)
    c.logo = { corner: c.wide ? 'bl' : 'tr', plate: false, inset: 0 }
  },
  /** Three leaning strips of picture: far, near, person. */
  strips: (c) => {
    const { ctx, W, H, u, pad, pal } = c
    fill(c, pal.dark)
    const h = c.wide ? H * 0.68 : H * (c.tall ? 0.6 : 0.58)
    const lean = h * 0.16
    const n = 3
    const w = (W + lean) / n
    for (let i = 0; i < n; i++) {
      const x = i * w - lean
      within(c, () => path(c, [[x + lean + 5 * u, 0], [x + w + lean - 5 * u, 0], [x + w - 5 * u, h], [x + 5 * u, h]]), () => {
        const r = { x: x - 4, y: 0, w: w + lean + 8, h }
        if (i === 1 && c.face) cover(ctx, c.face, r)
        else closer(c, r, i === 1 ? 1.5 : i ? 1.2 : 1, i / 2, 0.35)
        if (i !== 1) fill(c, rgba(pal.dark, 0.28), r)
      })
    }
    for (let i = 1; i < n; i++) {
      const x = i * w - lean
      path(c, [[x + lean - 5 * u, 0], [x + lean + 5 * u, 0], [x + 5 * u, h], [x - 5 * u, h]])
      ctx.fillStyle = pal.accent
      ctx.fill()
    }
    fill(c, hGrad(c, 0, W, pal.accent, pal.hot), { x: 0, y: h, w: W, h: 10 * u })
    block(c, { x: pad, y: h + 10 * u + pad * 0.5, w: W - pad * 2 - (c.wide ? 330 * u : 0), h: H - h - pad * 1.1 }, { max: 80, n: [2, 2, 4] })
    if (c.badge) pill(c, c.badge, pad, h - 74 * u, pal.hot, 38)
    c.logo = { corner: c.wide ? 'br' : 'tr', plate: false, inset: 0 }
  },
  /** Every line on its own strip of tape, stuck at an angle. */
  tape: (c) => {
    const { ctx, W, H, u, pad, pal } = c
    picture(c, FULL(c))
    if (c.wide) fill(c, hGrad(c, 0, W * 0.7, 'rgba(0,0,0,0.65)', 'rgba(0,0,0,0)'))
    else shade(c, H * 0.4, H, '#000000', 0, 0.75)
    const f = fitTitle(c, c.wide ? W * 0.6 : W - pad * 3.4, lines(c, 4, 3, 4), 84, 32, disp, 1.62, H * 0.62)
    const top = c.wide ? (H - f.h) / 2 : H - f.h - pad * (c.sub ? 1.9 : 1.1)
    ctx.textAlign = 'left'
    f.lines.forEach((line, i) => {
      const y = top + i * f.lineHeight
      const col = ['#FFFFFF', pal.accent, pal.hot][i % 3]
      const lw = f.widths[i]
      const x = pad * 1.2 + (i % 2) * 26 * u
      tilt(c, x + lw / 2, y + f.size * 0.75, [-0.022, 0.014, -0.012, 0.02][i % 4], () => {
        const [w, h] = [lw + 52 * u, f.size * 1.44]
        ctx.shadowColor = 'rgba(0,0,0,0.45)'
        ctx.shadowBlur = 16 * u
        ctx.shadowOffsetY = 6 * u
        // the torn ends of a tape
        const pts: [number, number][] = [[-w / 2, -h / 2], [w / 2, -h / 2]]
        for (let k = 1; k < 6; k++) pts.push([w / 2 + (k % 2 ? 9 : 0) * u, -h / 2 + (h * k) / 6])
        pts.push([w / 2, h / 2], [-w / 2, h / 2])
        for (let k = 5; k > 0; k--) pts.push([-w / 2 - (k % 2 ? 9 : 0) * u, -h / 2 + (h * k) / 6])
        path(c, pts)
        ctx.fillStyle = col
        ctx.fill()
        ctx.shadowColor = 'transparent'
        drawRich(ctx, { ...f, lines: [line], widths: [lw] }, disp, -lw / 2, -f.size * 0.62, { color: inkOn(col), hi: col === '#FFFFFF' ? pal.hot === '#FFD54F' ? '#C62828' : pal.hot : inkOn(col) })
      })
    })
    smallText(c, c.sub, pad * 1.2, top + f.h + 14 * u, '#fff', 32, 'left', 700)
    if (c.badge) pill(c, c.badge, pad, pad * 0.8, pal.hot, 36)
    c.logo = { corner: 'tr', plate: false, inset: 0 }
  },
  /** The picture in two colours, words as large as they go. */
  duotone: (c) => {
    const { ctx, W, H, u, pad, pal } = c
    ctx.save()
    ctx.filter = 'grayscale(1) contrast(1.25) brightness(1.1)'
    cover(ctx, c.pic, FULL(c))
    ctx.restore()
    ctx.save()
    ctx.globalCompositeOperation = 'multiply'
    fill(c, diag(c, pal.mid, pal.hot))
    ctx.globalCompositeOperation = 'lighten'
    fill(c, pal.dark)
    ctx.restore()
    shade(c, H * 0.2, H, pal.dark, 0, 0.75)
    ctx.fillStyle = pal.accent
    ctx.fillRect(pad, H - pad * 0.75, W * 0.22, 9 * u)
    block(c, { x: pad, y: pad * 2.4, w: W - pad * 2, h: H - pad * 3.7 }, { max: c.wide ? 122 : 126, n: [3, 4, 6], v: 'bottom' })
    if (c.badge) pill(c, c.badge, pad, pad * 0.8, '#FFFFFF', 36)
    c.logo = { corner: 'tr', plate: false, inset: 0 }
  },
  /** A framed picture with the headline lying across its edge. */
  overlap: (c) => {
    const { ctx, W, H, u, pad, pal } = c
    fill(c, diag(c, '#FFFFFF', '#E3EAF4'))
    ctx.fillStyle = pal.accent
    path(c, [[W, 0], [W, H * 0.62], [W * 0.62, 0]])
    ctx.fill()
    const r: Rect = c.wide ? { x: W * 0.34, y: pad * 0.9, w: W * 0.66 - pad, h: H * 0.72 } : { x: pad, y: pad * 2.6, w: W - pad * 2, h: H * (c.tall ? 0.52 : 0.5) }
    glow(c, 'rgba(10,25,60,0.4)', 40, () => fill(c, '#fff', { x: r.x - 10 * u, y: r.y - 10 * u, w: r.w + 20 * u, h: r.h + 20 * u }))
    picture(c, r)
    const f = fitTitle(c, c.wide ? W * 0.62 : W - pad * 3.4, lines(c, 3, 3, 4), 82, 30, disp, 1.2, H - r.y - r.h + r.h * (c.wide ? 0.4 : 0.1))
    const bw = f.w + pad * 1.6
    const bh = f.h + pad * 1.1 + (c.sub ? 46 * u : 0)
    const b = { x: pad * 0.6, y: H - pad * 0.8 - bh, w: bw, h: bh }
    glow(c, 'rgba(10,25,60,0.45)', 34, () => fill(c, pal.dark, b))
    fill(c, pal.hot, { x: b.x, y: b.y, w: 14 * u, h: b.h })
    smallText(c, c.sub, b.x + pad, b.y + pad * 0.5, pal.accent, 31, 'left', 700)
    drawRich(ctx, f, disp, b.x + pad, b.y + pad * 0.5 + (c.sub ? 46 * u : 0), { color: '#fff', hi: pal.accent })
    if (c.badge) pill(c, c.badge, c.wide ? pad * 0.6 : pad, pad * 0.9, pal.hot, 38)
    c.logo = { corner: c.wide ? 'br' : 'tr', plate: true, inset: 0 }
  },
  /** Two sides, lightning between them. */
  clash: (c) => {
    const { ctx, W, H, u, pad, pal } = c
    const [a, b] = two(c)
    const h = c.wide ? H : H * (c.tall ? 0.62 : 0.6)
    const zig: [number, number][] = [[0.56, 0], [0.47, 0.3], [0.55, 0.34], [0.44, 0.66], [0.52, 0.7], [0.45, 1]].map(([x, y]) => [x * W, y * h])
    within(c, () => path(c, [[0, 0], ...zig, [0, h]]), () => picture(c, { x: 0, y: 0, w: W * 0.56, h }, a))
    within(c, () => path(c, [[W, 0], ...zig, [W, h]]), () => {
      if (c.face) cover(ctx, b, { x: W * 0.44, y: 0, w: W * 0.56, h })
      else closer(c, { x: W * 0.44, y: 0, w: W * 0.56, h }, 1.35, 1)
    })
    fill(c, hGrad(c, 0, W * 0.5, rgba(pal.mid, 0.55), rgba(pal.mid, 0)), { x: 0, y: 0, w: W * 0.5, h })
    fill(c, hGrad(c, W * 0.5, W, rgba(pal.hot, 0), rgba(pal.hot, 0.55)), { x: W * 0.5, y: 0, w: W * 0.5, h })
    glow(c, pal.accent, 50, () => {
      ctx.lineJoin = 'miter'
      ctx.strokeStyle = pal.accent
      ctx.lineWidth = 22 * u
      ctx.beginPath()
      zig.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y - 20)))
      ctx.stroke()
      ctx.strokeStyle = '#fff'
      ctx.lineWidth = 9 * u
      ctx.stroke()
    })
    if (c.wide) shade(c, H * 0.45, H, '#000000', 0, 0.94)
    else fill(c, pal.dark, { x: 0, y: h, w: W, h: H - h })
    block(c, { x: pad, y: c.wide ? H * 0.56 : h + pad * 0.4, w: W - pad * 2, h: c.wide ? H * 0.44 - pad * 0.7 : H - h - pad }, { max: 84, n: [2, 2, 4], al: 'center', v: c.wide ? 'bottom' : 'mid', shadow: true })
    if (c.badge) pill(c, c.badge, c.wide ? W / 2 : pad, pad * 0.8, pal.hot, 38, c.wide ? 'center' : 'left')
    c.logo = { corner: 'tr', plate: false, inset: 0 }
  },
  /** The headline arrives as a message. */
  message: (c) => {
    const { ctx, W, H, u, pad, pal } = c
    ctx.save()
    ctx.filter = `blur(${10 * u}px) brightness(0.6)`
    cover(ctx, c.pic, { x: -30 * u, y: -30 * u, w: W + 60 * u, h: H + 60 * u })
    ctx.restore()
    const cw = c.wide ? W * 0.6 : W - pad * 2
    const x = c.wide ? pad * 1.2 : pad
    const f = fitTitle(c, cw - pad * 1.6, lines(c, 4, 3, 5), 74, 28, disp, 1.24, H * 0.42)
    const head = 104 * u
    const h = head + f.h + pad * 1.3
    const y = c.wide ? (H - h) / 2 + 10 * u : H - h - pad * (c.sub ? 3 : 1.7)
    if (c.wide) {
      const r = H * 0.33
      circle(c, c.face ?? c.pic, W * 0.82, H * 0.5, r * 0.82)
    } else circle(c, c.face ?? c.pic, W / 2, y / 2 + pad * 0.5, Math.min(W * 0.33, y * 0.36))
    glow(c, 'rgba(0,0,0,0.5)', 36, () => {
      round(c, { x, y, w: cw, h }, 34 * u)
      ctx.fillStyle = '#F8FAFC'
      ctx.fill()
      path(c, [[x + 60 * u, y + h - 4], [x + 130 * u, y + h - 4], [x + 50 * u, y + h + 44 * u]])
      ctx.fill()
    })
    ctx.beginPath()
    ctx.arc(x + pad * 0.8 + 32 * u, y + 62 * u, 32 * u, 0, TAU)
    ctx.fillStyle = pal.mid
    ctx.fill()
    ctx.fillStyle = '#fff'
    ctx.beginPath()
    ctx.roundRect(x + pad * 0.8 + 15 * u, y + 48 * u, 34 * u, 24 * u, 8 * u)
    ctx.fill()
    smallText(c, c.badge || 'নতুন বার্তা', x + pad * 0.8 + 80 * u, y + 44 * u, pal.mid, 34, 'left', 700)
    for (let i = 0; i < 3; i++) {
      ctx.beginPath()
      ctx.arc(x + cw - pad * 0.9 - i * 22 * u, y + 62 * u, 6 * u, 0, TAU)
      ctx.fillStyle = '#94A3B8'
      ctx.fill()
    }
    drawRich(ctx, f, disp, x + pad * 0.8, y + head + pad * 0.1, { color: '#0F172A', hi: pal.hot === '#FFD54F' ? pal.mid : pal.hot })
    smallText(c, c.sub, x + 150 * u, y + h + 22 * u, '#fff', 32, 'left', 700)
    c.logo = { corner: 'tr', plate: false, inset: 0 }
  },
  /** The question everybody is typing. */
  search: (c) => {
    const { ctx, W, H, u, pad, pal } = c
    picture(c, FULL(c))
    fill(c, rgba('#060B16', 0.42))
    const w = W - pad * 2
    const f = fitTitle(c, w - 210 * u, c.wide ? 2 : 3, 66, 30, disp, 1.24, H * 0.4)
    const h = Math.max(120 * u, f.h + 60 * u)
    const y = c.wide ? H * 0.5 - h / 2 : H * 0.54
    const n = c.sub ? 1 : 0
    glow(c, 'rgba(0,0,0,0.55)', 40, () => {
      round(c, { x: pad, y, w, h: h + n * 92 * u }, Math.min(h / 2, 60 * u))
      ctx.fillStyle = '#fff'
      ctx.fill()
    })
    const [sx, sy] = [pad + 66 * u, y + h / 2 - 6 * u]
    ctx.strokeStyle = pal.mid
    ctx.lineWidth = 10 * u
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.arc(sx, sy, 21 * u, 0, TAU)
    ctx.moveTo(sx + 16 * u, sy + 16 * u)
    ctx.lineTo(sx + 34 * u, sy + 34 * u)
    ctx.stroke()
    drawRich(ctx, f, disp, pad + 124 * u, y + (h - f.h) / 2, { color: '#0F172A', hi: pal.hot === '#FFD54F' ? pal.mid : pal.hot })
    // the caret after the last word
    const last = f.lines.length - 1
    if (last >= 0) fill(c, pal.hot, { x: pad + 124 * u + f.widths[last] + 10 * u, y: y + (h - f.h) / 2 + last * f.lineHeight + f.size * 0.16, w: 6 * u, h: f.size * 0.96 })
    if (n) {
      fill(c, '#E2E8F0', { x: pad + 40 * u, y: y + h, w: w - 80 * u, h: 2.5 * u })
      smallText(c, c.sub, pad + 124 * u, y + h + 28 * u, '#475569', 33, 'left', 600)
    }
    if (c.badge) pill(c, c.badge, pad, y - 82 * u, pal.hot, 38)
    c.logo = { corner: 'tr', plate: false, inset: 0 }
  },
  /** A page torn from the calendar; the badge is the date. */
  datepage: (c) => {
    const { ctx, W, H, u, pad, pal } = c
    const { text, pic } = halves(c, 0.5)
    fill(c, diag(c, pal.dark, pal.mid))
    within(c, () => (c.wide ? path(c, [[pic.x + 60 * u, 0], [W, 0], [W, H], [pic.x - 60 * u, H]]) : path(c, [[0, 0], [W, 0], [W, pic.h - 50 * u], [0, pic.h + 20 * u]])), () => picture(c, c.wide ? { x: pic.x - 60 * u, y: 0, w: pic.w + 60 * u, h: H } : { ...pic, h: pic.h + 20 * u }))
    const word = c.badge || 'আজ'
    const m = /^([০-৯\d]+)\s+(.+)$/.exec(word)
    const s = c.wide ? 210 * u : 230 * u
    const [x, y] = c.wide ? [pic.x - s * 0.62, pad * 1.1] : [pad, pad * 2.6]
    tilt(c, x + s / 2, y + s / 2, -0.06, () => {
      glow(c, 'rgba(0,0,0,0.5)', 30, () => {
        ctx.fillStyle = '#fff'
        ctx.beginPath()
        ctx.roundRect(-s / 2, -s / 2, s, s * 1.08, 16 * u)
        ctx.fill()
      })
      ctx.fillStyle = pal.hot
      ctx.beginPath()
      ctx.roundRect(-s / 2, -s / 2, s, s * 0.3, [16 * u, 16 * u, 0, 0])
      ctx.fill()
      ctx.fillStyle = '#334155'
      for (const k of [-0.25, 0.25]) {
        ctx.beginPath()
        ctx.roundRect(k * s - 7 * u, -s / 2 - 20 * u, 14 * u, 40 * u, 7 * u)
        ctx.fill()
      }
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      const put = (t: string, px: number, ty: number, col: string) => {
        let p = px
        ctx.font = disp(p)
        while (p > 16 * u && ctx.measureText(t).width > s * 0.86) ctx.font = disp((p *= 0.93))
        ctx.fillStyle = col
        ctx.fillText(t, 0, ty)
      }
      put(m ? bnDigits(m[1]) : word, m ? s * 0.5 : s * 0.3, s * (m ? 0.07 : 0.16), '#0F172A')
      if (m) put(m[2], s * 0.17, s * 0.43, '#475569')
    })
    ctx.textAlign = 'left'
    block(c, c.wide ? { ...text, y: s + pad * 2, h: H - s - pad * 3.4, w: text.w - 40 * u } : text, { max: 80, n: [4, 3, 4], v: c.wide ? 'top' : 'mid' })
    c.logo = { corner: c.wide ? 'tl' : 'tr', plate: false, inset: 0 }
  },
  /** A price tag on a string; the badge is the price. */
  pricetag: (c) => {
    const { ctx, W, H, u, pad, pal } = c
    picture(c, FULL(c))
    if (c.wide) fill(c, hGrad(c, 0, W * 0.75, rgba(pal.dark, 0.94), rgba(pal.dark, 0)))
    else shade(c, H * 0.35, H, pal.dark, 0, 0.96)
    const word = c.badge || 'কত দাম?'
    const [w, h] = [c.wide ? 400 * u : 430 * u, 190 * u]
    const [x, y] = c.wide ? [W - w - pad * 1.2, H * 0.52] : [W - w - pad * 0.6, H * 0.2]
    ctx.strokeStyle = '#F8FAFC'
    ctx.lineWidth = 5 * u
    ctx.beginPath()
    ctx.moveTo(x + 40 * u, -10)
    ctx.quadraticCurveTo(x - 40 * u, y * 0.6, x + 34 * u, y + h / 2)
    ctx.stroke()
    tilt(c, x + 34 * u, y + h / 2, 0.1, () => {
      ctx.translate(-34 * u, -h / 2)
      glow(c, 'rgba(0,0,0,0.55)', 30, () => {
        path(c, [[0, h / 2], [64 * u, 0], [w, 0], [w, h], [64 * u, h]])
        ctx.fillStyle = pal.accent
        ctx.fill()
      })
      ctx.setLineDash([12 * u, 9 * u])
      ctx.strokeStyle = 'rgba(0,0,0,0.35)'
      ctx.lineWidth = 3 * u
      path(c, [[18 * u, h / 2], [72 * u, 13 * u], [w - 13 * u, 13 * u], [w - 13 * u, h - 13 * u], [72 * u, h - 13 * u]])
      ctx.stroke()
      ctx.setLineDash([])
      ctx.beginPath()
      ctx.arc(46 * u, h / 2, 13 * u, 0, TAU)
      ctx.fillStyle = pal.dark
      ctx.fill()
      let px = 100 * u
      ctx.font = disp(px)
      while (px > 24 * u && ctx.measureText(word).width > w - 130 * u) ctx.font = disp((px *= 0.94))
      ctx.fillStyle = inkOn(pal.accent)
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(word, w / 2 + 28 * u, h / 2 + px * 0.05)
    })
    ctx.textAlign = 'left'
    block(c, c.wide ? { x: pad, y: pad * 1.6, w: W * 0.6, h: H - pad * 3 } : { x: pad, y: H * 0.48, w: W - pad * 2, h: H * 0.52 - pad }, { max: 88, v: c.wide ? 'mid' : 'bottom', shadow: true })
    c.logo = { corner: c.wide ? 'tr' : 'tl', plate: false, inset: 0 }
  },
  /** Where it happened: a drawn map, a pin holding the picture. */
  mapview: (c) => {
    const { ctx, W, H, u, pad, pal } = c
    fill(c, '#DDE8EE')
    ctx.lineCap = 'round'
    // streets and a river, nowhere in particular
    for (let i = 0; i < 16; i++) {
      const v = i % 2 === 0
      const p = rnd(i * 3 + 1)
      ctx.strokeStyle = i % 5 === 0 ? '#F6D58A' : '#FFFFFF'
      ctx.lineWidth = (i % 5 === 0 ? 20 : 11) * u
      ctx.beginPath()
      if (v) {
        ctx.moveTo(p * W, -20)
        ctx.lineTo((p + (rnd(i) - 0.5) * 0.35) * W, H + 20)
      } else {
        ctx.moveTo(-20, p * H)
        ctx.lineTo(W + 20, (p + (rnd(i + 9) - 0.5) * 0.4) * H)
      }
      ctx.stroke()
    }
    ctx.strokeStyle = '#9CC8E3'
    ctx.lineWidth = 58 * u
    ctx.beginPath()
    ctx.moveTo(W * 0.3, -40)
    ctx.bezierCurveTo(W * 0.62, H * 0.3, W * 0.2, H * 0.62, W * 0.55, H + 40)
    ctx.stroke()
    const r = c.wide ? H * 0.3 : W * (c.tall ? 0.33 : 0.2)
    const cx = c.wide ? W * 0.74 : W / 2
    const cy = c.wide ? H * 0.4 : r + pad * (c.tall ? 3 : 1.6)
    const tip = cy + r * 1.72
    ctx.fillStyle = 'rgba(10,30,60,0.25)'
    ctx.beginPath()
    ctx.ellipse(cx, tip, r * 0.5, r * 0.12, 0, 0, TAU)
    ctx.fill()
    glow(c, 'rgba(10,30,60,0.45)', 26, () => {
      ctx.fillStyle = pal.hot
      ctx.beginPath()
      ctx.arc(cx, cy, r + 20 * u, Math.PI * 0.86, Math.PI * 0.14)
      ctx.lineTo(cx, tip)
      ctx.closePath()
      ctx.fill()
    })
    within(c, () => {
      ctx.beginPath()
      ctx.arc(cx, cy, r, 0, TAU)
    }, () => picture(c, { x: cx - r, y: cy - r, w: r * 2, h: r * 2 }))
    const y0 = c.wide ? 0 : tip + pad * 0.4
    const t: Rect = c.wide ? { x: pad, y: pad * 1.5, w: cx - r - pad * 2.6, h: H - pad * 4.2 } : { x: pad, y: y0, w: W - pad * 2, h: H - y0 - pad * 0.8 }
    const f = fitTitle(c, t.w - pad, lines(c, 4, 2, 3), 76, 28, disp, 1.2, t.h - pad * (c.sub ? 2 : 1))
    const h = f.h + pad * 1.1 + (c.sub ? 46 * u : 0)
    const by = c.wide ? (H - h) / 2 : t.y + (t.h - h) / 2
    glow(c, 'rgba(10,30,60,0.35)', 30, () => {
      round(c, { x: t.x, y: by, w: t.w, h }, 22 * u)
      ctx.fillStyle = '#fff'
      ctx.fill()
    })
    smallText(c, c.sub, t.x + pad * 0.6, by + pad * 0.5, pal.mid, 31, 'left', 700)
    drawRich(ctx, f, disp, t.x + pad * 0.6, by + pad * 0.5 + (c.sub ? 46 * u : 0), { color: pal.dark, hi: pal.hot === '#FFD54F' ? pal.mid : pal.hot })
    if (c.badge) pill(c, c.badge, pad, c.wide ? by - 84 * u : pad * 0.8, pal.hot, 36)
    c.logo = { corner: c.wide ? 'bl' : 'tr', plate: true, inset: 0 }
  },
  /** Marks of a thick pen over the picture. */
  scribble: (c) => {
    const { ctx, W, H, u, pad, pal } = c
    picture(c, FULL(c))
    shade(c, H * 0.35, H, '#000000', 0, 0.86)
    const pen = pal.accent
    const [cx, cy] = [c.wide ? W * 0.68 : W * 0.54, H * (c.wide ? 0.36 : 0.3)]
    const [rx, ry] = [c.wide ? W * 0.17 : W * 0.32, c.wide ? H * 0.29 : H * 0.17]
    ctx.strokeStyle = pen
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    // round twice, never quite the same way
    glow(c, 'rgba(0,0,0,0.5)', 10, () => {
      ctx.lineWidth = 11 * u
      ctx.beginPath()
      for (let i = 0; i <= 96; i++) {
        const a = (i / 44) * TAU - 2.3
        const w = 1 + 0.05 * Math.sin(a * 2.3 + 1) + i * 0.0009
        const [x, y] = [cx + Math.cos(a) * rx * w, cy + Math.sin(a) * ry * w]
        if (i) ctx.lineTo(x, y)
        else ctx.moveTo(x, y)
      }
      ctx.stroke()
    })
    const b = block(c, { x: pad, y: H * (c.wide ? 0.6 : 0.56), w: W - pad * 2, h: H * (c.wide ? 0.4 : 0.44) - pad * 1.7 }, { max: 90, n: [2, 3, 4], v: 'bottom', shadow: true, hi: pen })
    // an underline in one breath
    ctx.strokeStyle = pal.hot
    ctx.lineWidth = 9 * u
    ctx.beginPath()
    const uy = b.y + b.h + 20 * u
    for (let i = 0; i <= 40; i++) {
      const k = i / 40
      const x = pad + k * Math.min(b.f.w, W - pad * 2)
      const y = uy + Math.sin(k * 9) * 5 * u - k * 8 * u
      if (i) ctx.lineTo(x, y)
      else ctx.moveTo(x, y)
    }
    ctx.stroke()
    if (c.badge) {
      const ww = pill(c, c.badge, pad, pad * 0.8, pal.hot, 38)
      bigArrow(ctx, pad + ww.w + 24 * u, pad * 0.8 + ww.h / 2, cx - rx * (c.wide ? 0.95 : 0.55), cy - ry * 0.75, pen, 13 * u, -0.18)
    }
    c.logo = { corner: 'tr', plate: false, inset: 0 }
  },
  /** Chalk on a blackboard: explained simply. */
  board: (c) => {
    const { ctx, W, H, u, pad, pal } = c
    fill(c, '#8A5A33')
    const b = 24 * u
    const g = ctx.createLinearGradient(0, 0, W, H)
    g.addColorStop(0, '#1F4A3C')
    g.addColorStop(1, '#14332A')
    fill(c, g, { x: b, y: b, w: W - b * 2, h: H - b * 2 })
    for (let i = 0; i < 14; i++) {
      ctx.strokeStyle = `rgba(255,255,255,${0.015 + rnd(i) * 0.03})`
      ctx.lineWidth = (30 + rnd(i + 5) * 60) * u
      ctx.beginPath()
      ctx.moveTo(b * 2 + rnd(i * 2) * W * 0.5, b * 2 + rnd(i * 3) * (H - b * 4))
      ctx.lineTo(W * (0.5 + rnd(i * 5) * 0.45), b * 2 + rnd(i * 7) * (H - b * 4))
      ctx.stroke()
    }
    const s = c.wide ? { w: W * 0.36, h: H * 0.62 } : { w: W * 0.68, h: H * (c.tall ? 0.36 : 0.38) }
    const [cx, cy] = c.wide ? [W * 0.76, H * 0.46] : [W * 0.5, pad * 2.6 + s.h / 2]
    tilt(c, cx, cy, 0.03, () => {
      glow(c, 'rgba(0,0,0,0.5)', 24, () => fill(c, '#fff', { x: -s.w / 2 - 12 * u, y: -s.h / 2 - 12 * u, w: s.w + 24 * u, h: s.h + 24 * u }))
      picture(c, { x: -s.w / 2, y: -s.h / 2, w: s.w, h: s.h })
      ctx.fillStyle = pal.hot
      ctx.beginPath()
      ctx.arc(0, -s.h / 2 - 2 * u, 15 * u, 0, TAU)
      ctx.fill()
    })
    const y0 = cy + s.h / 2 + pad * 0.9
    const t = block(c, c.wide ? { x: pad * 1.6, y: pad * 2.6, w: cx - s.w / 2 - pad * 2.8, h: H - pad * 5 } : { x: pad * 1.4, y: y0, w: W - pad * 2.8, h: H - y0 - pad * 1.5 }, { max: 80, n: [5, 3, 5], color: '#F4F7F2', hi: '#FDE68A', sub: '#A7F3D0' })
    ctx.strokeStyle = 'rgba(253,230,138,0.85)'
    ctx.lineWidth = 6 * u
    ctx.setLineDash([26 * u, 8 * u, 60 * u, 6 * u])
    ctx.beginPath()
    ctx.moveTo(t.x, t.y + t.h + 14 * u)
    ctx.lineTo(t.x + t.f.w * 0.7, t.y + t.h + 9 * u)
    ctx.stroke()
    ctx.setLineDash([])
    if (c.badge) {
      ctx.font = body(700, 36 * u)
      const w = ctx.measureText(c.badge).width
      ctx.strokeStyle = '#FDE68A'
      ctx.lineWidth = 4 * u
      ctx.beginPath()
      ctx.ellipse(pad * 1.5 + w / 2 + 16 * u, pad * 1.6, w / 2 + 34 * u, 37 * u, -0.02, 0, TAU)
      ctx.stroke()
      smallText(c, c.badge, pad * 1.5 + 16 * u, pad * 1.6 - 21 * u, '#FDE68A', 36, 'left', 700)
    }
    c.logo = { corner: c.wide ? 'br' : 'tr', plate: false, inset: 0 }
  },
  /** Moments on a strip of film. */
  film: (c) => {
    const { ctx, W, H, u, pad, pal } = c
    fill(c, diag(c, pal.dark, '#05070C'))
    const h = H * (c.wide ? 0.62 : c.tall ? 0.36 : 0.44)
    const y = c.wide ? pad * 0.2 : pad * (c.tall ? 4 : 2.2)
    tilt(c, W / 2, y + h / 2, -0.045, () => {
      const [x0, w] = [-W * 0.56, W * 1.12]
      glow(c, 'rgba(0,0,0,0.7)', 30, () => fill(c, '#0B0B0D', { x: x0, y: -h / 2, w, h }))
      const e = h * 0.12
      for (let x = x0 + 14 * u; x < x0 + w; x += 44 * u)
        for (const yy of [-h / 2 + e * 0.27, h / 2 - e * 0.73]) {
          ctx.fillStyle = 'rgba(255,255,255,0.85)'
          ctx.beginPath()
          ctx.roundRect(x, yy, 24 * u, e * 0.46, 4 * u)
          ctx.fill()
        }
      const n = c.wide ? 3 : 2
      const fw = (w - 20 * u) / (c.wide ? 2.9 : 1.9)
      for (let i = 0; i < n; i++) {
        const r = { x: x0 + 14 * u + i * fw - (c.wide ? 40 * u : 0), y: -h / 2 + e, w: fw - 14 * u, h: h - e * 2 }
        if (i === 1 && c.face) cover(ctx, c.face, r)
        else closer(c, r, 1 + i * 0.35, 0.5, 0.35)
      }
    })
    const y0 = c.wide ? H * 0.66 : y + h + pad * 1.2
    block(c, { x: pad, y: y0, w: W - pad * 2 - (c.wide ? 330 * u : 0), h: H - y0 - pad * 0.8 }, { max: 84, n: [2, 3, 5], v: 'mid' })
    if (c.badge) pill(c, c.badge, pad, pad * 0.7, pal.hot, 38)
    c.logo = { corner: c.wide ? 'br' : 'tr', plate: false, inset: 0 }
  },
  /** The picture on the big screen of a news studio. */
  studio: (c) => {
    const { ctx, W, H, u, pad, pal } = c
    fill(c, diag(c, pal.mid, pal.dark))
    for (let i = 0; i < 9; i++) {
      const x = (i / 8) * W
      fill(c, hGrad(c, x - 30 * u, x + 30 * u, rgba('#FFFFFF', 0), rgba('#FFFFFF', 0.09)), { x: x - 30 * u, y: 0, w: 60 * u, h: H })
    }
    const r: Rect = c.wide ? { x: W * 0.4, y: pad * 1.2, w: W * 0.6 - pad * 1.2, h: H * 0.66 } : { x: pad, y: pad * (c.tall ? 3.4 : 2.4), w: W - pad * 2, h: H * (c.tall ? 0.42 : 0.44) }
    glow(c, pal.accent, 60, () => {
      round(c, { x: r.x - 12 * u, y: r.y - 12 * u, w: r.w + 24 * u, h: r.h + 24 * u }, 20 * u)
      ctx.fillStyle = '#0A0F1C'
      ctx.fill()
      ctx.strokeStyle = pal.accent
      ctx.lineWidth = 5 * u
      ctx.stroke()
    })
    within(c, () => round(c, r, 10 * u), () => {
      picture(c, r)
      const g = ctx.createLinearGradient(r.x, r.y, r.x + r.w, r.y + r.h)
      g.addColorStop(0.2, 'rgba(255,255,255,0)')
      g.addColorStop(0.35, 'rgba(255,255,255,0.16)')
      g.addColorStop(0.5, 'rgba(255,255,255,0)')
      fill(c, g, r)
    })
    // the shining floor
    const fl = c.wide ? H * 0.8 : r.y + r.h + pad * 0.8
    ctx.save()
    ctx.globalAlpha = 0.5
    fill(c, hGrad(c, 0, W, rgba(pal.accent, 0), rgba(pal.accent, 0.9)), { x: 0, y: fl, w: W, h: 5 * u })
    ctx.restore()
    if (c.wide) block(c, { x: pad, y: pad * 2.3, w: r.x - pad * 2.1, h: H * 0.8 - pad * 2.8 }, { max: 76, n: [5, 3, 4] })
    else block(c, { x: pad, y: fl + pad * 0.5, w: W - pad * 2, h: H - fl - pad * 1.3 }, { max: 88, n: [5, 3, 5] })
    if (c.badge) pill(c, c.badge, pad, pad * 0.75, pal.hot, 36)
    c.logo = { corner: c.wide ? 'bl' : 'tr', plate: false, inset: 0 }
  },
  /** The badge word again and again behind the person. */
  echo: (c) => {
    const { ctx, W, H, u, pad, pal } = c
    fill(c, diag(c, pal.hot, pal.mid))
    const word = (c.badge || 'মিহা নিউজ').toUpperCase()
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'left'
    const px = 118 * u
    ctx.font = disp(px)
    const step = ctx.measureText(word).width + 54 * u
    ctx.lineWidth = 3 * u
    for (let y = px * 0.45, k = 0; y < H + px; y += px * 1.16, k++)
      for (let x = -step * (k % 2 ? 0.55 : 0.1); x < W; x += step) {
        if (k % 3 === 1) {
          ctx.fillStyle = 'rgba(255,255,255,0.13)'
          ctx.fillText(word, x, y)
        } else {
          ctx.strokeStyle = 'rgba(255,255,255,0.22)'
          ctx.strokeText(word, x, y)
        }
      }
    const r: Rect = c.wide ? { x: W * 0.55, y: pad, w: W * 0.45 - pad, h: H - pad * 2 } : { x: W * 0.12, y: pad * (c.tall ? 3.6 : 2.4), w: W * 0.76, h: H * (c.tall ? 0.46 : 0.45) }
    fill(c, pal.accent, { x: r.x + 18 * u, y: r.y + 18 * u, w: r.w, h: r.h })
    fill(c, '#fff', { x: r.x - 8 * u, y: r.y - 8 * u, w: r.w + 16 * u, h: r.h + 16 * u })
    picture(c, r, c.face ?? c.pic)
    const y0 = r.y + r.h + pad
    block(c, c.wide ? { x: pad, y: pad * 1.4, w: r.x - pad * 2, h: H - pad * 4 } : { x: pad, y: y0, w: W - pad * 2, h: H - y0 - pad * 0.8 }, { max: 90, n: [5, 3, 4], shadow: true, sub: '#fff' })
    c.logo = { corner: c.wide ? 'bl' : 'tr', plate: true, inset: 0 }
  },
  /** Everything grey but the place that matters. */
  colorpop: (c) => {
    const { ctx, W, H, u, pad, pal } = c
    ctx.save()
    ctx.filter = 'grayscale(1) brightness(0.62)'
    picture(c, FULL(c))
    ctx.restore()
    ctx.save()
    ctx.globalCompositeOperation = 'saturation'
    fill(c, '#808080')
    ctx.globalCompositeOperation = 'source-over'
    fill(c, 'rgba(0,0,0,0.3)')
    ctx.restore()
    const w = c.wide ? W * 0.36 : W * 0.7
    const h = c.wide ? H * 0.78 : H * (c.tall ? 0.44 : 0.42)
    const cx = c.wide ? W * 0.74 : W / 2
    const cy = c.wide ? H * 0.5 : pad * (c.tall ? 3.6 : 2.2) + h / 2
    const k = w * 0.12
    const shape = () => path(c, [[cx - w / 2 + k, cy - h / 2], [cx + w / 2 + k, cy - h / 2], [cx + w / 2 - k, cy + h / 2], [cx - w / 2 - k, cy + h / 2]])
    glow(c, rgba(pal.accent, 0.9), 34, () => {
      shape()
      ctx.lineWidth = 16 * u
      ctx.strokeStyle = pal.accent
      ctx.stroke()
    })
    within(c, shape, () => (c.face ? cover(ctx, c.face, { x: cx - w * 0.65, y: cy - h / 2, w: w * 1.3, h }) : picture(c, FULL(c))))
    const y0 = cy + h / 2 + pad * 0.6
    if (!c.wide) shade(c, y0 - 60 * u, H, '#000000', 0, 0.85)
    block(c, c.wide ? { x: pad, y: pad * 2.3, w: cx - w / 2 - k - pad * 2, h: H - pad * 4.6 } : { x: pad, y: y0, w: W - pad * 2, h: H - y0 - pad * 0.8 }, { max: 88, n: [5, 3, 4], shadow: true })
    if (c.badge) pill(c, c.badge, pad, pad * 0.8, pal.hot, 38)
    c.logo = { corner: c.wide ? 'bl' : 'tr', plate: false, inset: 0 }
  },
  /** Black and gold: the big story of the day. */
  gold: (c) => {
    const { ctx, W, H, u, pad } = c
    const { pic } = halves(c, 0.46)
    fill(c, '#0B0906')
    picture(c, pic)
    if (c.wide) fill(c, hGrad(c, pic.x, pic.x + pic.w * 0.55, '#0B0906', rgba('#0B0906', 0)), pic)
    else shade(c, pic.h * 0.5, pic.h + 1, '#0B0906', 0, 1)
    const g = ctx.createLinearGradient(0, 0, W, H)
    ;['#8A6420', '#F7E3A1', '#C2933B', '#FFF2C4', '#9A7228'].forEach((x, i) => g.addColorStop(i / 4, x))
    ctx.strokeStyle = g
    ctx.lineWidth = 5 * u
    const m = 20 * u
    ctx.strokeRect(m, m, W - m * 2, H - m * 2)
    ctx.lineWidth = 2 * u
    ctx.strokeRect(m + 12 * u, m + 12 * u, W - (m + 12 * u) * 2, H - (m + 12 * u) * 2)
    for (const [x, y] of [[m, m], [W - m, m], [m, H - m], [W - m, H - m]]) {
      star(ctx, x, y, 20 * u, 4, 0.36)
      ctx.fillStyle = g
      ctx.fill()
    }
    const r: Rect = c.wide ? { x: pad * 1.6, y: pad * 2.8, w: W * 0.55, h: H - pad * 5.6 } : { x: pad * 1.4, y: pic.h * 0.94, w: W - pad * 2.8, h: H - pic.h * 0.94 - pad * 1.7 }
    const b = block(c, r, { max: 86, n: [4, 3, 5], color: '#FFF8E4', hi: '#F2CF74', sub: '#D9B25A', v: c.wide ? 'mid' : 'top' })
    fill(c, g, { x: r.x, y: b.y + b.h + 18 * u, w: 170 * u, h: 6 * u })
    if (c.badge) {
      ctx.font = body(700, 34 * u)
      const w = ctx.measureText(c.badge).width + 50 * u
      fill(c, g, { x: pad * 1.4, y: pad * 1.3, w, h: 58 * u })
      smallText(c, c.badge, pad * 1.4 + 25 * u, pad * 1.3 + 10 * u, '#1A1206', 34, 'left', 700)
    }
    c.logo = { corner: c.wide ? 'bl' : 'tr', plate: false, inset: 22 * u }
  },
} satisfies Partial<Record<ThumbTemplate, (c: TC) => void>>
