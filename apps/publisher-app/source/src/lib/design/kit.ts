/**
 * r60 — ডিজাইন স্টুডিও: the drawing kit every template uses.
 *
 * A template draws an SVG in its own units (px for screen sizes, 0.1 mm for
 * print), using these helpers: text blocks that wrap and shrink until every
 * word fits (with **highlight** marks), photos cropped into boxes/circles,
 * the Meeha logo, QR codes, platform icons and the colour sets.
 *
 * Fonts are the brand fonts (src/brand/fonts.ts) so the preview, the PNG/JPG
 * and the PDF all look the same.
 */
import { F } from '../../brand/fonts'
import { logo, logoH, mark } from '../../brand/logo'
import { qr } from '../../brand/qr'
import { bnDigits, enDigits, esc, mix, textWidth, uid, type BrandAssets, type OrgInfo } from '../../brand/util'

export { F, esc, mix, bnDigits, enDigits, logo, logoH, mark, qr }

export type Values = Record<string, string>

// ---------------------------------------------------------------------------
// Sizes
// ---------------------------------------------------------------------------

export interface SizeDef {
  key: string
  label: string
  hint: string
  /** drawing units */
  w: number
  h: number
  /** the file: paper size in mm and the dpi it is rasterised at */
  mmW: number
  mmH: number
  dpi: number
  /** a print size (PDF first, bleed-safe margins) */
  print?: boolean
  /** a box that every device shows (covers crop the rest) */
  safe?: { x: number; y: number; w: number; h: number }
}

const px = (key: string, label: string, hint: string, w: number, h: number, safe?: SizeDef['safe']): SizeDef => ({ key, label, hint, w, h, mmW: w / 10, mmH: h / 10, dpi: 254, safe })
const paper = (key: string, label: string, hint: string, mmW: number, mmH: number, dpi: number, unit = 10): SizeDef => ({ key, label, hint, w: Math.round(mmW * unit), h: Math.round(mmH * unit), mmW, mmH, dpi, print: true })

export const SIZES: Record<string, SizeDef> = {
  yt: px('yt', 'ইউটিউব থাম্বনেইল', '১২৮০×৭২০', 1280, 720),
  fhd: px('fhd', '১৬:৯ ফুল এইচডি', '১৯২০×১০৮০ · স্টেজের পর্দা, টিভি', 1920, 1080),
  sq: px('sq', 'বর্গ', '১০৮০×১০৮০ · ফেসবুক/ইনস্টা পোস্ট', 1080, 1080),
  pt: px('pt', 'পোর্ট্রেট', '১০৮০×১৩৫০ · ফিডে সবচেয়ে বড়', 1080, 1350),
  story: px('story', 'স্টোরি', '১০৮০×১৯২০ · স্টোরি, রিলস, স্ট্যাটাস', 1080, 1920),
  og: px('og', 'লিংক / ফিচার ইমেজ', '১২০০×৬৩০ · লিংক প্রিভিউ, ওয়েবসাইট', 1200, 630),
  fbevent: px('fbevent', 'ফেসবুক ইভেন্ট কভার', '১৯২০×১০০৫', 1920, 1005),
  fbcover: px('fbcover', 'ফেসবুক পেজ কভার', '১৬৪০×৬২৪ · মোবাইলে দুই পাশ কাটে', 1640, 624, { x: 176, y: 0, w: 1288, h: 624 }),
  ytbanner: px('ytbanner', 'ইউটিউব চ্যানেল ব্যানার', '২৫৬০×১৪৪০ · সব ডিভাইসে মাঝের ১৫৪৬×৪২৩ দেখায়', 2560, 1440, { x: 507, y: 508, w: 1546, h: 423 }),
  xheader: px('xheader', 'এক্স (টুইটার) হেডার', '১৫০০×৫০০ · নিচে-বাঁয়ে প্রোফাইল ছবি বসে', 1500, 500, { x: 300, y: 40, w: 1150, h: 420 }),
  a4l: paper('a4l', 'A4 আড়াআড়ি', '২৯৭×২১০ মিমি · ৩০০ dpi প্রিন্ট', 297, 210, 300),
  a4p: paper('a4p', 'A4 পোস্টার', '২১০×২৯৭ মিমি · ৩০০ dpi প্রিন্ট', 210, 297, 300),
  banner: paper('banner', 'ব্যানার ৬×৩ ফুট', '১৮২৯×৯১৪ মিমি · ৭২ dpi (ফ্লেক্স প্রিন্ট)', 1828.8, 914.4, 72, 2),
  rollup: paper('rollup', 'রোল-আপ স্ট্যান্ডি', '৮৩৮×২০৩২ মিমি (৩৩×৮০ ইঞ্চি) · ৭২ dpi', 838.2, 2032, 72, 2),
}

// ---------------------------------------------------------------------------
// Colour sets
// ---------------------------------------------------------------------------

export interface Pal {
  key: string
  label: string
  /** darkest base */
  a: string
  /** main colour */
  b: string
  /** light tint (pages, panels) */
  c: string
  /** accent (keywords, badges) */
  acc: string
  accInk: string
}

export const PALS: Pal[] = [
  { key: 'nil', label: 'মিহা নীল', a: '#0B2A6B', b: '#1546B8', c: '#E8F0FF', acc: '#FFC20E', accInk: '#1B1400' },
  { key: 'lal', label: 'লাল', a: '#6E0A0E', b: '#C4161C', c: '#FFE8E9', acc: '#FFC20E', accInk: '#1B1400' },
  { key: 'sonali', label: 'কালো-সোনালি', a: '#0A0907', b: '#2A241B', c: '#F7EFDD', acc: '#D9B55B', accInk: '#1A1305' },
  { key: 'sobuj', label: 'সবুজ', a: '#053B2C', b: '#0A7D57', c: '#E3F7EF', acc: '#FACC15', accInk: '#1B1400' },
  { key: 'begun', label: 'বেগুনি', a: '#2E0757', b: '#7E22CE', c: '#F3E8FF', acc: '#FDE047', accInk: '#1B1400' },
  { key: 'komla', label: 'কমলা', a: '#6B230B', b: '#EA580C', c: '#FFEDD5', acc: '#FDE68A', accInk: '#2A1300' },
  { key: 'teal', label: 'সবুজাভ নীল', a: '#0B3B3A', b: '#0D9488', c: '#E0F7F5', acc: '#FDE047', accInk: '#1B1400' },
  { key: 'kalo', label: 'কালো-লাল', a: '#0B0B0E', b: '#1F1F25', c: '#F3F4F6', acc: '#E11D2A', accInk: '#FFFFFF' },
]

export function palOf(key: string | undefined, org: OrgInfo): Pal {
  if (key === 'brand') {
    const b = org.color_primary || '#025AB2'
    return { key: 'brand', label: 'মিহার নিজের রং', a: mix(b, '#000000', 0.55), b, c: mix(b, '#ffffff', 0.9), acc: org.color_gold || '#FFC20E', accInk: '#1B1400' }
  }
  return PALS.find((p) => p.key === key) ?? PALS[0]
}

// ---------------------------------------------------------------------------
// The drawing context
// ---------------------------------------------------------------------------

export interface DCtx {
  org: OrgInfo
  assets: BrandAssets
  pal: Pal
  W: number
  H: number
  size: SizeDef
  /** scale: 1 on a 1080-wide (or 1080-tall) page */
  s: number
  /** a unique id for gradients/clips */
  id: (p?: string) => string
  /** adds to <defs> */
  def: (svg: string) => void
  /** verification link for this design (certificates), if any */
  verify?: string
}

export function makeCtx(org: OrgInfo, assets: BrandAssets, pal: Pal, size: SizeDef, verify?: string) {
  const defs: string[] = []
  const pre = uid('d')
  let n = 0
  const c: DCtx = {
    org,
    assets,
    pal,
    W: size.w,
    H: size.h,
    size,
    s: Math.min(size.w, size.h) / 1080,
    id: (p = 'g') => `${pre}${p}${++n}`,
    def: (svg) => void defs.push(svg),
    verify,
  }
  return { c, defs }
}

export const shape = (W: number, H: number) => {
  const r = W / H
  return { wide: r >= 1.6, land: r > 1.15, square: r <= 1.15 && r >= 0.87, tall: r < 0.87, r }
}

// ---------------------------------------------------------------------------
// Text
// ---------------------------------------------------------------------------

interface Tok {
  t: string
  hi: boolean
  br?: boolean
  /** stuck to the word before (punctuation right after a ** mark) */
  glue?: boolean
}

/** "আজ **বড়** খবর" → words with highlight flags; a newline is a forced break. */
function tokens(text: string): Tok[] {
  const out: Tok[] = []
  let hi = false
  let prevEnd = true
  String(text ?? '')
    .split('**')
    .forEach((part, i) => {
      if (i > 0) hi = !hi
      part.split('\n').forEach((ln, j) => {
        if (j > 0) out.push({ t: '', hi, br: true })
        const glueFirst = i > 0 && j === 0 && !prevEnd && ln.length > 0 && !/^[ \t]/.test(ln) && out.length > 0 && !out[out.length - 1].br
        ln.split(/[ \t]+/).forEach((w, k) => w && out.push({ t: w, hi, glue: k === 0 && glueFirst }))
      })
      if (part.length) prevEnd = /[\s]$/.test(part)
    })
  return out
}

export const plain = (s: string | undefined) => String(s ?? '').replace(/\*\*/g, '')

export interface TBOpt {
  fam?: string
  weight?: number
  /** largest and smallest font size (units) */
  max: number
  min?: number
  /** line height (× size) */
  lh?: number
  color: string
  hi?: string
  /** a filled box behind highlighted words */
  hiBg?: string
  hiInk?: string
  align?: 'start' | 'middle' | 'end'
  valign?: 'top' | 'middle' | 'bottom'
  maxLines?: number
  /** letter spacing (units) */
  ls?: number
  /** soft shadow under the text (on photos) */
  shadow?: boolean
  stroke?: string
  strokeW?: number
  opacity?: number
}

export interface TBResult {
  svg: string
  size: number
  lines: number
  top: number
  bottom: number
  /** widest line */
  width: number
}

let shadowSeq = 0

/** A text block that wraps inside (x, y, w, h) and shrinks until every word fits. */
export function tb(text: string | undefined, x: number, y: number, w: number, h: number, o: TBOpt): TBResult {
  const toks = tokens(text ?? '')
  const fam = o.fam ?? F.bn
  const wt = o.weight ?? 700
  const lh = o.lh ?? 1.28
  const min = o.min ?? o.max * 0.4
  if (!toks.length) return { svg: '', size: o.max, lines: 0, top: y, bottom: y, width: 0 }
  const space = (sz: number) => textWidth(' ', fam, sz, wt)
  const layout = (sz: number) => {
    const ls: Tok[][] = []
    let cur: Tok[] = []
    let cw = 0
    const sp = space(sz)
    for (const t of toks) {
      if (t.br) {
        ls.push(cur)
        cur = []
        cw = 0
        continue
      }
      const ww = textWidth(t.t, fam, sz, wt) + (o.ls ?? 0) * t.t.length
      if (t.glue && cur.length) {
        cw += ww
        cur.push(t)
      } else if (cur.length && cw + sp + ww > w) {
        // a glued tail moves with its word
        const tail: Tok[] = []
        ls.push(cur)
        cur = [...tail, t]
        cw = ww
      } else {
        cw += (cur.length ? sp : 0) + ww
        cur.push(t)
      }
    }
    if (cur.length) ls.push(cur)
    return ls
  }
  let size = o.max
  let L = layout(size)
  const fits = (ls: Tok[][], sz: number) => ls.length * sz * lh <= h + 0.5 && (!o.maxLines || ls.length <= o.maxLines)
  const step = Math.max(0.2, (o.max - min) / 24)
  while (!fits(L, size) && size - step >= min) {
    size -= step
    L = layout(size)
  }
  if (!fits(L, size)) {
    const keep = Math.max(1, Math.min(o.maxLines ?? 999, Math.floor((h + 0.5) / (size * lh))))
    if (L.length > keep) {
      L = L.slice(0, keep)
      const last = L[keep - 1]
      if (last.length) last[last.length - 1] = { ...last[last.length - 1], t: last[last.length - 1].t + '…' }
    }
  }
  const lineH = size * lh
  const total = L.length * lineH
  const top = o.valign === 'bottom' ? y + h - total : o.valign === 'middle' ? y + (h - total) / 2 : y
  const sp = space(size)
  let svg = ''
  let widest = 0
  let filt = ''
  if (o.shadow) {
    const fid = `tbsh${++shadowSeq}${Math.random().toString(36).slice(2, 5)}`
    svg += `<defs><filter id="${fid}" x="-10%" y="-20%" width="120%" height="140%"><feDropShadow dx="0" dy="${(size * 0.05).toFixed(1)}" stdDeviation="${(size * 0.08).toFixed(1)}" flood-color="#000" flood-opacity=".55"/></filter></defs>`
    filt = ` filter="url(#${fid})"`
  }
  L.forEach((ln, i) => {
    const ws = ln.map((t) => textWidth(t.t, fam, size, wt) + (o.ls ?? 0) * t.t.length)
    const gaps = ln.filter((t, k) => k > 0 && !t.glue).length
    const lw = ws.reduce((a, b) => a + b, 0) + sp * gaps
    widest = Math.max(widest, lw)
    const x0 = o.align === 'middle' ? x + (w - lw) / 2 : o.align === 'end' ? x + w - lw : x
    const base = top + i * lineH + (lineH + size * 0.68) / 2
    if (o.hiBg) {
      let cx = x0
      let run = -1
      ln.forEach((t, k) => {
        if (t.hi && run < 0) run = cx
        const end = cx + ws[k]
        const nextHi = ln[k + 1]?.hi
        if (t.hi && !nextHi && run >= 0) {
          const pad = size * 0.16
          svg += `<rect x="${(run - pad).toFixed(1)}" y="${(base - size * 0.86).toFixed(1)}" width="${(end - run + pad * 2).toFixed(1)}" height="${(size * 1.14).toFixed(1)}" rx="${(size * 0.1).toFixed(1)}" fill="${o.hiBg}"/>`
          run = -1
        }
        cx = end + (ln[k + 1]?.glue ? 0 : sp)
      })
    }
    const spans = ln
      .map((t, k) => {
        const col = t.hi ? (o.hiBg ? o.hiInk ?? o.color : o.hi ?? o.color) : o.color
        return `<tspan fill="${col}">${esc(t.t)}${k < ln.length - 1 && !ln[k + 1].glue ? ' ' : ''}</tspan>`
      })
      .join('')
    const st = o.stroke ? ` stroke="${o.stroke}" stroke-width="${o.strokeW ?? size * 0.08}" paint-order="stroke" stroke-linejoin="round"` : ''
    svg += `<text x="${x0.toFixed(1)}" y="${base.toFixed(1)}" font-family="${fam}" font-weight="${wt}" font-size="${size.toFixed(1)}"${o.ls ? ` letter-spacing="${o.ls}"` : ''}${st}${filt}${o.opacity !== undefined ? ` opacity="${o.opacity}"` : ''} xml:space="preserve">${spans}</text>`
  })
  return { svg, size, lines: L.length, top, bottom: top + total, width: widest }
}

/** One line of text, shrunk to fit maxW. */
export function t1(text: string | undefined, x: number, y: number, o: { size: number; color: string; fam?: string; weight?: number; anchor?: 'start' | 'middle' | 'end'; maxW?: number; ls?: number; opacity?: number; min?: number }): string {
  const s = plain(text)
  if (!s) return ''
  const fam = o.fam ?? F.bn
  const wt = o.weight ?? 600
  let size = o.size
  if (o.maxW) {
    const w = textWidth(s, fam, size, wt) + (o.ls ?? 0) * s.length
    if (w > o.maxW) size = Math.max(o.min ?? size * 0.45, (size * o.maxW) / w)
  }
  return `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" font-family="${fam}" font-weight="${wt}" font-size="${size.toFixed(1)}" fill="${o.color}" text-anchor="${o.anchor ?? 'start'}"${o.ls ? ` letter-spacing="${o.ls}"` : ''}${o.opacity !== undefined ? ` opacity="${o.opacity}"` : ''}>${esc(s)}</text>`
}

export const tw = (text: string, size: number, fam = F.bn, weight = 600) => textWidth(plain(text), fam, size, weight)

/** A pill/tag with text; returns its svg and width. */
export function pill(text: string | undefined, x: number, y: number, o: { size: number; bg: string; ink: string; anchor?: 'start' | 'middle' | 'end'; padX?: number; h?: number; r?: number; weight?: number; stroke?: string; fam?: string }) {
  const s = plain(text)
  if (!s) return { svg: '', w: 0 }
  const wt = o.weight ?? 700
  const fam = o.fam ?? F.bn
  const padX = o.padX ?? o.size * 0.7
  const h = o.h ?? o.size * 1.75
  const w = textWidth(s, fam, o.size, wt) + padX * 2
  const x0 = o.anchor === 'middle' ? x - w / 2 : o.anchor === 'end' ? x - w : x
  const svg = `<rect x="${x0.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="${(o.r ?? h / 2).toFixed(1)}" fill="${o.bg}"${o.stroke ? ` stroke="${o.stroke}" stroke-width="${o.size * 0.08}"` : ''}/><text x="${(x0 + w / 2).toFixed(1)}" y="${(y + h / 2 + o.size * 0.36).toFixed(1)}" text-anchor="middle" font-family="${fam}" font-weight="${wt}" font-size="${o.size}" fill="${o.ink}">${esc(s)}</text>`
  return { svg, w }
}

// ---------------------------------------------------------------------------
// Shapes, gradients, photos
// ---------------------------------------------------------------------------

export const rect = (x: number, y: number, w: number, h: number, fill: string, extra = '') =>
  `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" fill="${fill}"${extra ? ' ' + extra : ''}/>`

export const poly = (pts: [number, number][], fill: string, extra = '') => `<path d="M${pts.map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join('L')}Z" fill="${fill}"${extra ? ' ' + extra : ''}/>`

export function lin(c: DCtx, stops: [number, string, number?][], x1 = 0, y1 = 0, x2 = 1, y2 = 1) {
  const id = c.id('lg')
  c.def(`<linearGradient id="${id}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${stops.map(([o, col, op]) => `<stop offset="${o}" stop-color="${col}"${op !== undefined ? ` stop-opacity="${op}"` : ''}/>`).join('')}</linearGradient>`)
  return `url(#${id})`
}

export function rad(c: DCtx, stops: [number, string, number?][], cx = 0.5, cy = 0.5, r = 0.7) {
  const id = c.id('rg')
  c.def(`<radialGradient id="${id}" cx="${cx}" cy="${cy}" r="${r}">${stops.map(([o, col, op]) => `<stop offset="${o}" stop-color="${col}"${op !== undefined ? ` stop-opacity="${op}"` : ''}/>`).join('')}</radialGradient>`)
  return `url(#${id})`
}

export const gold = (c: DCtx) =>
  lin(c, [
    [0, '#8a6a1f'],
    [0.22, '#e9d38c'],
    [0.45, '#b38a2e'],
    [0.7, '#f6e7ad'],
    [1, '#9a7524'],
  ], 0, 0, 1, 0.3)

/** Clip path from an SVG shape; returns the clip-path attribute. */
export function clip(c: DCtx, shapeSvg: string) {
  const id = c.id('cp')
  c.def(`<clipPath id="${id}">${shapeSvg}</clipPath>`)
  return `clip-path="url(#${id})"`
}

export type Fit = 'slice' | 'meet'
/** focus: 'top' | 'center' | 'bottom' (+ left/right) */
export function par(focus: string | undefined, fit: Fit = 'slice') {
  const f = focus || 'center'
  const x = f.includes('left') ? 'xMin' : f.includes('right') ? 'xMax' : 'xMid'
  const y = f.includes('top') ? 'YMin' : f.includes('bottom') ? 'YMax' : 'YMid'
  return `${x}${y} ${fit}`
}

/** A grey "ছবি দিন" box. */
export function noPhoto(x: number, y: number, w: number, h: number, bg = '#cbd5e1', ink = '#64748b', label = 'ছবি দিন') {
  const cx = x + w / 2
  const r = Math.min(w, h)
  return `${rect(x, y, w, h, bg)}<circle cx="${cx}" cy="${y + h * 0.42}" r="${r * 0.16}" fill="${ink}" opacity=".35"/><path d="M${cx - r * 0.3} ${y + h * 0.82}C${cx - r * 0.28} ${y + h * 0.6} ${cx + r * 0.28} ${y + h * 0.6} ${cx + r * 0.3} ${y + h * 0.82}Z" fill="${ink}" opacity=".35"/>${t1(label, cx, y + h * 0.94, { size: Math.max(10, r * 0.07), color: ink, anchor: 'middle' })}`
}

/** A photo filling a box (cropped). `cut` = a transparent cut-out: whole, standing on the bottom edge. */
export function photo(c: DCtx, src: string | undefined, x: number, y: number, w: number, h: number, o: { focus?: string; clipSvg?: string; cut?: boolean; ph?: boolean; bg?: string; opacity?: number; filter?: string } = {}) {
  if (!src) return o.ph === false ? '' : o.clipSvg ? `<g ${clip(c, o.clipSvg)}>${noPhoto(x, y, w, h, o.bg)}</g>` : noPhoto(x, y, w, h, o.bg)
  const p = o.cut ? par(o.focus?.includes('left') ? 'bottom-left' : o.focus?.includes('right') ? 'bottom-right' : 'bottom', 'meet') : par(o.focus)
  const img = `<image href="${esc(src)}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" preserveAspectRatio="${p}"${o.opacity !== undefined ? ` opacity="${o.opacity}"` : ''}${o.filter ? ` filter="${o.filter}"` : ''}/>`
  const cl = o.clipSvg ?? (o.cut ? '' : `<rect x="${x}" y="${y}" width="${w}" height="${h}"/>`)
  return cl ? `<g ${clip(c, cl)}>${img}</g>` : img
}

/** A round photo with rings: rings = [[width, colour], …] from the inside out. */
export function circlePhoto(c: DCtx, src: string | undefined, cx: number, cy: number, r: number, rings: [number, string][] = [], focus = 'top') {
  let out = ''
  let rr = r
  const outer: string[] = []
  for (const [wd, col] of rings) {
    rr += wd
    outer.unshift(`<circle cx="${cx}" cy="${cy}" r="${rr.toFixed(1)}" fill="${col}"/>`)
  }
  out += outer.join('')
  out += photo(c, src, cx - r, cy - r, r * 2, r * 2, { focus, clipSvg: `<circle cx="${cx}" cy="${cy}" r="${r}"/>`, bg: '#dbe3ee' })
  return out
}

/** The Meeha logo `w` wide in one colour (or the uploaded logo). */
export function brandLogo(_c: DCtx, x: number, y: number, w: number, color: string, anchor: 'start' | 'middle' | 'end' = 'start') {
  const x0 = anchor === 'middle' ? x - w / 2 : anchor === 'end' ? x - w : x
  return logo(x0, y, w, color)
}
export const brandLogoH = (w: number) => logoH(w)

/** A partner/extra logo (uploaded image) fitted into a box. */
export function logoImg(src: string | undefined, x: number, y: number, w: number, h: number, plate?: string) {
  if (!src) return ''
  return `${plate ? `<rect x="${x - h * 0.12}" y="${y - h * 0.12}" width="${w + h * 0.24}" height="${h * 1.24}" rx="${h * 0.16}" fill="${plate}"/>` : ''}<image href="${esc(src)}" x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid meet"/>`
}

/** Dots grid (texture) inside a box. */
export function dots(x: number, y: number, w: number, h: number, gap: number, r: number, fill: string) {
  let d = ''
  for (let yy = y + gap / 2; yy < y + h; yy += gap) for (let xx = x + gap / 2; xx < x + w; xx += gap) d += `M${xx.toFixed(1)} ${yy.toFixed(1)}m-${r} 0a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 -${r * 2} 0`
  return `<path d="${d}" fill="${fill}"/>`
}

/** Confetti pieces scattered (seeded, so the same design always looks the same). */
export function confetti(x: number, y: number, w: number, h: number, n: number, colors: string[], size: number, seed = 7) {
  let s = seed
  const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280)
  let out = ''
  for (let i = 0; i < n; i++) {
    const cx = x + rnd() * w
    const cy = y + rnd() * h
    const col = colors[i % colors.length]
    const k = size * (0.5 + rnd())
    const rot = Math.round(rnd() * 180)
    const kind = i % 3
    if (kind === 0) out += `<rect x="${(cx - k / 2).toFixed(1)}" y="${(cy - k / 5).toFixed(1)}" width="${k.toFixed(1)}" height="${(k / 2.5).toFixed(1)}" rx="${(k / 10).toFixed(1)}" fill="${col}" transform="rotate(${rot} ${cx.toFixed(1)} ${cy.toFixed(1)})"/>`
    else if (kind === 1) out += `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${(k / 3.4).toFixed(1)}" fill="${col}"/>`
    else out += `<path d="M${cx.toFixed(1)} ${(cy - k / 2).toFixed(1)}l${(k / 2).toFixed(1)} ${k.toFixed(1)}h-${k.toFixed(1)}z" fill="${col}" transform="rotate(${rot} ${cx.toFixed(1)} ${cy.toFixed(1)})"/>`
  }
  return out
}

/** A five-point star centred at cx, cy. */
export function star(cx: number, cy: number, r: number, fill: string, inner = 0.45) {
  const p: string[] = []
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5
    const rr = i % 2 ? r * inner : r
    p.push(`${(cx + rr * Math.cos(a)).toFixed(1)} ${(cy + rr * Math.sin(a)).toFixed(1)}`)
  }
  return `<path d="M${p.join('L')}Z" fill="${fill}"/>`
}

/** A rosette / medal seal (scalloped circle). */
export function seal(cx: number, cy: number, r: number, fill: string, n = 24) {
  const p: string[] = []
  for (let i = 0; i < n * 2; i++) {
    const a = (i * Math.PI) / n
    const rr = i % 2 ? r * 0.9 : r
    p.push(`${(cx + rr * Math.cos(a)).toFixed(1)} ${(cy + rr * Math.sin(a)).toFixed(1)}`)
  }
  return `<path d="M${p.join('L')}Z" fill="${fill}"/>`
}

// ---------------------------------------------------------------------------
// Platform icons (simple glyphs in a 24 box; drawn, not brand files)
// ---------------------------------------------------------------------------

export const PLATFORMS: Record<string, { label: string; color: string; color2: string; unit: string; d: string; stroke?: boolean }> = {
  facebook: { label: 'ফেসবুক', color: '#1877F2', color2: '#0B4FB3', unit: 'ফলোয়ার', d: 'M13.5 22v-8h2.7l.4-3.2h-3.1V8.8c0-.9.3-1.6 1.6-1.6h1.7V4.4c-.3 0-1.3-.1-2.5-.1-2.5 0-4.1 1.5-4.1 4.2v2.3H7.5V14h2.7v8z' },
  youtube: { label: 'ইউটিউব', color: '#FF0000', color2: '#A30000', unit: 'সাবস্ক্রাইবার', d: 'M2 12c0-3.6.3-5.3 2.2-5.7C6.1 6 17.9 6 19.8 6.3 21.7 6.7 22 8.4 22 12s-.3 5.3-2.2 5.7c-1.9.3-13.7.3-15.6 0C2.3 17.3 2 15.6 2 12zm8-3.2v6.4l5.4-3.2z' },
  instagram: { label: 'ইনস্টাগ্রাম', color: '#D62976', color2: '#7A2BB5', unit: 'ফলোয়ার', stroke: true, d: 'M7 3h10a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4zm5 5a4 4 0 1 0 0 8 4 4 0 0 0 0-8zm5.4-1.6v.1' },
  tiktok: { label: 'টিকটক', color: '#111111', color2: '#25F4EE', unit: 'ফলোয়ার', d: 'M14.5 3h3c.2 2 1.5 3.4 3.5 3.6v3c-1.3 0-2.5-.4-3.5-1v6.2a5.6 5.6 0 1 1-5.6-5.6h.6v3.1a2.6 2.6 0 1 0 2 2.5z' },
  x: { label: 'এক্স (টুইটার)', color: '#111111', color2: '#3F3F46', unit: 'ফলোয়ার', d: 'M3.5 3.5h5l4 5.6 4.8-5.6h2.2l-6 7 6.9 9.9h-5l-4.4-6.2-5.4 6.2H3.4l6.6-7.6z' },
  whatsapp: { label: 'হোয়াটসঅ্যাপ চ্যানেল', color: '#25D366', color2: '#128C4A', unit: 'ফলোয়ার', d: 'M12 2.5a9.5 9.5 0 0 0-8.2 14.3L2.5 21.5l4.8-1.3A9.5 9.5 0 1 0 12 2.5zm5.3 13.1c-.2.6-1.3 1.2-1.8 1.2-.5.1-1 .2-3.3-.7-2.8-1.1-4.5-3.9-4.7-4.1-.1-.2-1.1-1.5-1.1-2.9s.7-2 1-2.3c.2-.3.5-.3.7-.3h.5c.2 0 .4 0 .6.5l.8 2c.1.2.1.4 0 .5l-.3.5-.4.4c-.1.1-.3.3-.1.6.2.3.7 1.2 1.6 1.9 1.1 1 2 1.3 2.3 1.4.3.1.4.1.6-.1l.8-1c.2-.3.4-.2.6-.1l1.9.9c.3.1.5.2.5.3.1.1.1.6-.2 1.3z' },
  website: { label: 'ওয়েবসাইট', color: '#1546B8', color2: '#0B2A6B', unit: 'পাঠক', stroke: true, d: 'M12 2.5a9.5 9.5 0 1 0 0 19 9.5 9.5 0 0 0 0-19zM2.5 12h19M12 2.5c2.6 2.7 2.6 16.3 0 19M12 2.5c-2.6 2.7-2.6 16.3 0 19' },
  linkedin: { label: 'লিংকডইন', color: '#0A66C2', color2: '#084A8D', unit: 'ফলোয়ার', d: 'M4 9h3.6v11H4zM5.8 3.5a2.1 2.1 0 1 1 0 4.2 2.1 2.1 0 0 1 0-4.2zM10 9h3.4v1.6c.5-.9 1.7-1.9 3.5-1.9 3.7 0 4.4 2.4 4.4 5.6V20h-3.6v-5c0-1.2 0-2.7-1.7-2.7s-1.9 1.3-1.9 2.6V20H10z' },
  telegram: { label: 'টেলিগ্রাম', color: '#229ED9', color2: '#156C96', unit: 'সাবস্ক্রাইবার', d: 'M21 4.5 2.9 11.4c-1.2.5-1.2 1.2-.2 1.5l4.6 1.4 1.8 5.4c.2.6.4.8.8.8s.6-.2.9-.5l2.2-2.1 4.6 3.4c.8.5 1.4.2 1.6-.8l3-14.1c.3-1.2-.5-1.8-1.2-1.4zM8.8 14l8.8-5.6c.4-.3.8-.1.5.2l-7.3 6.6-.3 3.1z' },
}

export function pIcon(key: string, x: number, y: number, s: number, color: string) {
  const p = PLATFORMS[key] ?? PLATFORMS.website
  const k = s / 24
  return p.stroke
    ? `<path transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${k.toFixed(3)})" d="${p.d}" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`
    : `<path transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${k.toFixed(3)})" d="${p.d}" fill="${color}" fill-rule="evenodd"/>`
}

/** Small line icons for date/time/place rows (24 box, stroked). */
const INFO: Record<string, string> = {
  date: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
  time: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2',
  place: 'M12 21s-6-5.6-6-10.2A6 6 0 0 1 18 10.8C18 15.4 12 21 12 21zM12 8.4a2.3 2.3 0 1 0 0 4.6 2.3 2.3 0 0 0 0-4.6z',
  phone: 'M6.6 3.5 9 6.6c.4.5.3 1.2-.1 1.6l-1.2 1.1c.9 1.8 2.3 3.2 4.1 4.1l1.1-1.2c.4-.5 1.1-.5 1.6-.1l3.1 2.4c.5.4.6 1.2.1 1.7l-1.4 1.5C12 20.2 3.8 12 4.8 6.2l1.5-1.4c.5-.5 1.3-.4 1.7.1z',
  web: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c2.4 2.5 2.4 15.5 0 18M12 3c-2.4 2.5-2.4 15.5 0 18',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 21c1.2-3.6 4-5.4 7.5-5.4s6.3 1.8 7.5 5.4',
  mic: 'M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM6 11a6 6 0 0 0 12 0M12 17v4M8.5 21h7',
  ticket: 'M3 8a2 2 0 0 0 0 4v4h18v-4a2 2 0 0 1 0-4V4H3zM14 4v12',
  check: 'M4 12.5 9.5 18 20 6.5',
  star: 'M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z',
}
export function infoIcon(k: string, x: number, y: number, s: number, color: string, sw = 2) {
  return `<path transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${(s / 24).toFixed(3)})" d="${INFO[k] ?? INFO.check}" fill="none" stroke="${color}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"/>`
}

// ---------------------------------------------------------------------------
// Numbers
// ---------------------------------------------------------------------------

/** "100000" → { big: '১ লাখ', small: '' }; "1500000" → '১৫ লাখ'; "১০K" → as typed. */
export function bigNumber(raw: string, style: 'bn' | 'k' = 'bn'): string {
  const s = String(raw ?? '').trim()
  const n = Number(enDigits(s).replace(/[,\s]/g, ''))
  if (!s || !Number.isFinite(n) || /[^\d,\s০-৯]/.test(s)) return bnDigits(s)
  const trim = (x: number) => String(Math.round(x * 10) / 10)
  if (style === 'k') {
    if (n >= 1e6) return bnDigits(trim(n / 1e6)) + 'M'
    if (n >= 1e3) return bnDigits(trim(n / 1e3)) + 'K'
    return bnDigits(String(n))
  }
  if (n >= 1e7) return `${bnDigits(trim(n / 1e7))} কোটি`
  if (n >= 1e5) return `${bnDigits(trim(n / 1e5))} লাখ`
  if (n >= 1e3) return `${bnDigits(trim(n / 1e3))} হাজার`
  return bnDigits(String(n))
}

/** The next round milestone above n (10K, 25K, 50K, 100K, 250K, 500K, 1M …). */
export function nextMilestone(n: number): number {
  const steps = [1000, 2000, 5000, 10000, 25000, 50000, 75000, 100000, 150000, 200000, 250000, 300000, 400000, 500000, 750000, 1e6, 1.5e6, 2e6, 2.5e6, 3e6, 4e6, 5e6, 7.5e6, 1e7, 2e7, 5e7, 1e8]
  return steps.find((s) => s > n) ?? Math.ceil((n + 1) / 1e7) * 1e7
}
export function lastMilestone(n: number): number {
  const steps = [1000, 2000, 5000, 10000, 25000, 50000, 75000, 100000, 150000, 200000, 250000, 300000, 400000, 500000, 750000, 1e6, 1.5e6, 2e6, 2.5e6, 3e6, 4e6, 5e6, 7.5e6, 1e7, 2e7, 5e7, 1e8]
  let best = 0
  for (const s of steps) if (s <= n) best = s
  return best
}

export const on = (v: string | undefined) => v === '1' || v === 'true'
export const lines = (s: string | undefined) =>
  String(s ?? '')
    .split('\n')
    .map((x) => x.trim())
    .filter(Boolean)

/** The site address, short ("meeha.news"). */
export const site = (c: DCtx) => (c.org.website || 'meeha.news').replace(/^https?:\/\//, '').replace(/\/$/, '')
