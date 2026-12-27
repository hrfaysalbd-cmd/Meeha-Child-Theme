/**
 * r60 — ডিজাইন স্টুডিও: templates, free layers (drag-and-drop) and the
 * function that turns a design into an SVG page for preview and export.
 */
import type { Page } from '../../brand/export'
import type { BrandAssets, OrgInfo } from '../../brand/util'
import { F, brandLogo, brandLogoH, esc, makeCtx, palOf, qr, tb, SIZES, type DCtx, type SizeDef, type Values } from './kit'

export type FieldType = 'text' | 'textarea' | 'select' | 'toggle' | 'image' | 'date' | 'number' | 'people' | 'color'

export interface DField {
  key: string
  label: string
  type: FieldType
  options?: { value: string; label: string }[]
  help?: string
  rows?: number
  placeholder?: string
  /** "**…**" highlight button */
  mark?: boolean
  /** an image field: offer the background-removal (cut-out) button */
  cutout?: boolean
  half?: boolean
  /** only shown when another field has this value */
  when?: [string, string[]]
}

export interface Template {
  key: string
  cat: string
  name: string
  about: string
  sizes: string[]
  fields: DField[]
  defaults: (org: OrgInfo) => Values
  presets?: { label: string; values: Values }[]
  /** colour set to start with */
  pal?: string
  isNew?: boolean
  draw: (v: Values, c: DCtx) => string
}

export interface Category {
  key: string
  name: string
  icon: string
  about: string
}

export const CATEGORIES: Category[] = [
  { key: 'style', name: 'নানা স্টাইল', icon: '🎨', about: 'ম্যাগাজিন, পত্রিকা, কাচের কার্ড, কোলাজ, টিকিট, রিকশাচিত্র, আলপনা, নিয়ন… ২০টি ভিন্ন ধাঁচ' },
  { key: 'thumb', name: 'থাম্বনেইল', icon: '🎬', about: 'ইউটিউব/ফেসবুক ভিডিওর কভার — বড় শিরোনাম, মুখ, তুলনা, লাইভ' },
  { key: 'cert', name: 'সার্টিফিকেট', icon: '🏅', about: 'ডে-লং ইভেন্ট, কর্মশালা, সম্মাননা — নামের তালিকা দিলে সবারটা একসাথে, যাচাই QR-সহ' },
  { key: 'event', name: 'ইভেন্ট ব্যানার', icon: '🎪', about: 'ফেসবুক ইভেন্ট, পোস্টার, স্টেজ, ৬×৩ ফুট ব্যানার, রোল-আপ — এক ডিজাইন সব মাপে' },
  { key: 'eventkit', name: 'ইভেন্টের কার্ড', icon: '🎤', about: 'অতিথি পরিচিতি, কাউন্টডাউন, অনুষ্ঠানসূচি, ধন্যবাদ ও পার্টনার' },
  { key: 'social', name: 'সোশ্যাল কভার ও ফিচার', icon: '🖼️', about: 'পেজ কভার, চ্যানেল ব্যানার, লিংক/ফিচার ইমেজ' },
  { key: 'milestone', name: 'ফলোয়ার মাইলস্টোন', icon: '🎉', about: 'ফেসবুক, ইউটিউব, টিকটক, ইনস্টাগ্রাম… ১০ হাজার, ১ লাখ, ১০ লাখ উদযাপন' },
  { key: 'newsroom', name: 'নিউজরুমের কার্ড', icon: '📰', about: 'একনজরে, সংখ্যায়, ঘোষণা, সংশোধনী, ফ্যাক্টচেক' },
]

// ---------------------------------------------------------------------------
// Free layers: what the desk adds on top of a template and drags around
// ---------------------------------------------------------------------------

export type LayerKind = 'text' | 'shape' | 'image' | 'logo' | 'qr' | 'badge'

export interface Layer {
  id: string
  kind: LayerKind
  /** box as fractions of the page (0–1) */
  x: number
  y: number
  w: number
  h: number
  rot?: number
  opacity?: number
  hidden?: boolean
  locked?: boolean
  /** text / badge */
  text?: string
  color?: string
  color2?: string
  weight?: number
  font?: 'bn' | 'serif' | 'display'
  align?: 'start' | 'middle' | 'end'
  /** shape key (SHAPES) */
  shape?: string
  /** image data URL / QR text */
  src?: string
  flip?: boolean
  // ---- r70 ----
  /** text: a plate behind the words */
  plate?: string
  /** text: an outline round the letters */
  outline?: string
  /** text, badge, shape, image: a soft shadow */
  shadow?: boolean
  /** image: cut to a shape (fills the box) */
  mask?: 'round' | 'circle' | 'hex'
  /** image: colour treatment */
  tone?: Tone
}

export type Tone = 'bw' | 'bright' | 'warm' | 'cool' | 'strong'
export const TONES: { id: Tone; label: string; m: string }[] = [
  { id: 'bw', label: 'সাদা-কালো', m: '.3 .59 .11 0 0 .3 .59 .11 0 0 .3 .59 .11 0 0 0 0 0 1 0' },
  { id: 'bright', label: 'উজ্জ্বল', m: '1.15 0 0 0 .04 0 1.15 0 0 .04 0 0 1.15 0 .04 0 0 0 1 0' },
  { id: 'warm', label: 'উষ্ণ', m: '1.1 .04 0 0 .02 0 1.02 0 0 .01 0 0 .86 0 0 0 0 0 1 0' },
  { id: 'cool', label: 'শীতল', m: '.88 0 0 0 0 0 1 0 0 .01 0 .04 1.12 0 .02 0 0 0 1 0' },
  { id: 'strong', label: 'গাঢ়', m: '1.35 0 0 0 -.16 0 1.35 0 0 -.16 0 0 1.35 0 -.16 0 0 0 1 0' },
]

/** r70 — ready title styles: one tap adds a well-dressed line. */
export const TEXT_STYLES: { label: string; layer: Omit<Layer, 'id' | 'kind' | 'x' | 'y'> }[] = [
  { label: 'হলুদ ফলক', layer: { w: 0.8, h: 0.13, text: 'বড় শিরোনাম', color: '#1B1400', color2: '#C4161C', plate: '#FFC20E', weight: 700, font: 'bn', align: 'middle' } },
  { label: 'লাল ফলক', layer: { w: 0.8, h: 0.13, text: 'বড় শিরোনাম', color: '#FFFFFF', color2: '#FFE08A', plate: '#C4161C', weight: 700, font: 'bn', align: 'middle' } },
  { label: 'কালো দাগ ঘেরা', layer: { w: 0.8, h: 0.15, text: 'বড় **শিরোনাম**', color: '#FFFFFF', color2: '#FFD21F', outline: '#0B0B0E', weight: 700, font: 'bn', align: 'middle' } },
  { label: 'ছায়াসহ সাদা', layer: { w: 0.8, h: 0.14, text: 'বড় **শিরোনাম**', color: '#FFFFFF', color2: '#FFC20E', shadow: true, weight: 700, font: 'serif', align: 'start' } },
  { label: 'নীল ডিসপ্লে', layer: { w: 0.8, h: 0.15, text: 'বড় শিরোনাম', color: '#FFFFFF', color2: '#9BE1FF', plate: '#025AB2', weight: 700, font: 'display', align: 'middle' } },
  { label: 'সাদা ফলকে নাম', layer: { w: 0.5, h: 0.07, text: 'নাম ও পরিচয়', color: '#0B2746', color2: '#025AB2', plate: '#FFFFFF', weight: 600, font: 'bn', align: 'start' } },
]

/** Ready shapes, each in a 100 × 100 box. f = filled, s = outline. */
export const SHAPES: Record<string, { label: string; d: string; mode: 'f' | 's' }> = {
  arrow: { label: 'তীর', mode: 'f', d: 'M4 40h58V20l34 30-34 30V60H4z' },
  curve: { label: 'বাঁকা তীর', mode: 's', d: 'M8 82C14 40 46 18 84 22M70 8l16 14-18 12' },
  ring: { label: 'গোল দাগ', mode: 's', d: 'M50 6c26 0 44 18 44 42S76 92 48 92 6 74 8 48 26 4 56 8' },
  circle: { label: 'বৃত্ত', mode: 'f', d: 'M50 2a48 48 0 1 0 0 96 48 48 0 1 0 0-96z' },
  box: { label: 'গোল কোণের বাক্স', mode: 'f', d: 'M14 4h72a10 10 0 0 1 10 10v72a10 10 0 0 1-10 10H14A10 10 0 0 1 4 86V14A10 10 0 0 1 14 4z' },
  burst: { label: 'বিস্ফোরণ', mode: 'f', d: 'M50 0l9 18 19-9-3 21 21 3-15 15 15 15-21 3 3 21-19-9-9 18-9-18-19 9 3-21-21-3 15-15L4 33l21-3-3-21 19 9z' },
  star: { label: 'তারা', mode: 'f', d: 'M50 4l13 28 30 3-23 20 7 30-27-16-27 16 7-30L7 35l30-3z' },
  ribbon: { label: 'ফিতা', mode: 'f', d: 'M0 30h14v-8h72v8h14l-8 20 8 20H86v8H14v-8H0l8-20z' },
  bubble: { label: 'কথার বুদবুদ', mode: 'f', d: 'M12 6h76a8 8 0 0 1 8 8v50a8 8 0 0 1-8 8H42L22 94l4-22H12a8 8 0 0 1-8-8V14a8 8 0 0 1 8-8z' },
  brush: { label: 'তুলির দাগ', mode: 'f', d: 'M2 62c20-8 60-10 96-6l-2 12c-34-4-70-2-92 6z' },
  underline: { label: 'নিচে দাগ', mode: 's', d: 'M4 70c24-10 62-12 92-4' },
  check: { label: 'টিক', mode: 's', d: 'M10 54l24 24 56-58' },
  cross: { label: 'ক্রস', mode: 's', d: 'M14 14l72 72M86 14 14 86' },
  pin: { label: 'লোকেশন', mode: 'f', d: 'M50 2a32 32 0 0 0-32 32c0 24 32 64 32 64s32-40 32-64A32 32 0 0 0 50 2zm0 18a14 14 0 1 1 0 28 14 14 0 0 1 0-28z' },
  heart: { label: 'হৃদয়', mode: 'f', d: 'M50 90S6 62 6 32A22 22 0 0 1 50 22a22 22 0 0 1 44 10c0 30-44 58-44 58z' },
  hex: { label: 'ষড়ভুজ', mode: 'f', d: 'M50 2l42 24v48L50 98 8 74V26z' },
  badge: { label: 'সিল', mode: 'f', d: 'M50 0l11 9 14-3 5 13 13 5-3 14 9 11-9 11 3 14-13 5-5 13-14-3-11 9-11-9-14 3-5-13-13-5 3-14-9-11 9-11-3-14 13-5 5-13 14 3z' },
  bolt: { label: 'বিদ্যুৎ', mode: 'f', d: 'M58 2 14 58h30l-8 40 50-60H54z' },
  corner: { label: 'কোণের ফ্রেম', mode: 's', d: 'M4 30V4h26M70 4h26v26M96 70v26H70M30 96H4V70' },
  chevrons: { label: 'ডাবল তীর', mode: 'f', d: 'M6 10h22l30 40-30 40H6l30-40zm40 0h22l30 40-30 40H46l30-40z' },
  play: { label: 'প্লে বাটন', mode: 'f', d: 'M50 2a48 48 0 1 0 0 96 48 48 0 0 0 0-96zM38 28l34 22-34 22z' },
  tri: { label: 'ত্রিভুজ', mode: 'f', d: 'M50 6l46 86H4z' },
  half: { label: 'অর্ধবৃত্ত', mode: 'f', d: 'M2 74a48 48 0 0 1 96 0z' },
  line: { label: 'সোজা দাগ', mode: 's', d: 'M4 50h92' },
  updown: { label: 'দুই দিকের তীর', mode: 's', d: 'M4 50h92M22 32 4 50l18 18M78 32l18 18-18 18' },
  frame: { label: 'ফাঁকা বাক্স', mode: 's', d: 'M6 6h88v88H6z' },
  slant: { label: 'বাঁকা ফলক', mode: 'f', d: 'M16 18h84L84 82H0z' },
  drop: { label: 'পানির ফোঁটা', mode: 'f', d: 'M50 2c18 26 34 42 34 62a34 34 0 0 1-68 0C16 44 32 28 50 2z' },
  trend: { label: 'বাড়ছে', mode: 's', d: 'M4 84l28-30 20 16L94 18M64 16h32v32' },
  fall: { label: 'কমছে', mode: 's', d: 'M4 16l28 30 20-16 42 52M64 84h32V52' },
  quote: { label: 'উদ্ধৃতিচিহ্ন', mode: 'f', d: 'M8 60c0-24 10-40 30-48l4 8c-10 6-14 14-14 22h12v34H8zm50 0c0-24 10-40 30-48l4 8c-10 6-14 14-14 22h12v34H58z' },
}

/** Ready word badges (one tap adds them as a layer). */
export const BADGES: { text: string; color: string; color2: string }[] = [
  { text: 'ব্রেকিং', color: '#E11D2A', color2: '#FFFFFF' },
  { text: 'লাইভ', color: '#E11D2A', color2: '#FFFFFF' },
  { text: 'এক্সক্লুসিভ', color: '#FFC20E', color2: '#1B1400' },
  { text: 'নতুন', color: '#16A34A', color2: '#FFFFFF' },
  { text: 'বিশেষ প্রতিবেদন', color: '#1546B8', color2: '#FFFFFF' },
  { text: 'অনুসন্ধান', color: '#0B0B0E', color2: '#FFC20E' },
  { text: 'ভিডিও', color: '#FFFFFF', color2: '#C4161C' },
  { text: 'ফ্যাক্টচেক', color: '#7E22CE', color2: '#FFFFFF' },
]

const fontOf = (f?: string) => (f === 'serif' ? F.bnSerif : f === 'display' ? F.display : F.bn)

export function layerSvg(l: Layer, c: DCtx): string {
  if (l.hidden) return ''
  const { W, H } = c
  const x = l.x * W
  const y = l.y * H
  const w = l.w * W
  const h = l.h * H
  const cx = x + w / 2
  const cy = y + h / 2
  let body = ''
  switch (l.kind) {
    case 'text': {
      const pad = l.plate ? Math.min(h * 0.16, w * 0.05) : 0
      const words = (color: string, hi: string, dx = 0) => tb(l.text || 'লেখা', x + pad + dx, y + pad * 0.6 + dx, w - pad * 2, h - pad * 1.2, { max: h, min: Math.min(h, 10 * c.s), color, hi, fam: fontOf(l.font), weight: l.weight ?? 700, align: l.align ?? 'start', valign: 'middle', lh: 1.22 }).svg
      const [ink, hi] = [l.color || '#FFFFFF', l.color2 || '#FFC20E']
      const plate = l.plate ? `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${(h * 0.08).toFixed(1)}" fill="${l.plate}"/>` : ''
      const shade = l.shadow && !l.plate ? `<g opacity=".5">${words('#000000', '#000000', Math.max(2, h * 0.025))}</g>` : ''
      const line = l.outline ? `<g stroke="${l.outline}" stroke-width="${(h * 0.09).toFixed(1)}" stroke-linejoin="round" fill="${l.outline}">${words(l.outline, l.outline)}</g>` : ''
      body = plate + shade + line + words(ink, hi)
      break
    }
    case 'badge': {
      const r = Math.min(h * 0.22, w * 0.2)
      body = `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${l.color || '#E11D2A'}"/>${tb(l.text || 'ব্রেকিং', x + h * 0.25, y + h * 0.1, w - h * 0.5, h * 0.8, { max: h * 0.62, min: h * 0.2, color: l.color2 || '#FFFFFF', align: 'middle', valign: 'middle', weight: 700, fam: fontOf(l.font) }).svg}`
      break
    }
    case 'shape': {
      const s = SHAPES[l.shape || 'arrow'] ?? SHAPES.arrow
      const sx = w / 100
      const sy = h / 100
      const t = `translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${sx.toFixed(4)} ${sy.toFixed(4)})${l.flip ? ' translate(100 0) scale(-1 1)' : ''}`
      body =
        s.mode === 'f'
          ? `<path transform="${t}" d="${s.d}" fill="${l.color || '#FFC20E'}"/>`
          : `<path transform="${t}" d="${s.d}" fill="none" stroke="${l.color || '#FFC20E'}" stroke-width="${Math.max(3, Math.min(w, h) * 0.08).toFixed(1)}" vector-effect="non-scaling-stroke" stroke-linecap="round" stroke-linejoin="round"/>`
      if (l.shadow) body = `<g transform="translate(${Math.min(w, h) * 0.03} ${Math.min(w, h) * 0.04})" opacity=".35">${body.replace(/(fill|stroke)="#[0-9a-fA-F]+"/g, '$1="#000000"')}</g>${body}`
      break
    }
    case 'image': {
      if (l.src) {
        const f = TONES.find((t) => t.id === l.tone)
        const r = Math.min(w, h)
        const cut =
          l.mask === 'circle' ? `<circle cx="${cx}" cy="${cy}" r="${r / 2}"/>` : l.mask === 'hex' ? `<path transform="translate(${cx - r / 2} ${cy - r / 2}) scale(${r / 100})" d="${SHAPES.hex.d}"/>` : l.mask === 'round' ? `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r * 0.1}"/>` : ''
        const defs = `${cut ? `<clipPath id="lm-${l.id}">${cut}</clipPath>` : ''}${f ? `<filter id="lf-${l.id}" x="0" y="0" width="1" height="1" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="${f.m}"/></filter>` : ''}`
        const pic = `<image href="${esc(l.src)}" x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid ${cut ? 'slice' : 'meet'}"${f ? ` filter="url(#lf-${l.id})"` : ''}${l.flip ? ` transform="translate(${2 * cx} 0) scale(-1 1)"` : ''}/>`
        body = `${defs ? `<defs>${defs}</defs>` : ''}${cut ? `<g clip-path="url(#lm-${l.id})">${pic}</g>` : pic}`
        // without a cut the picture may be see-through, so its box casts no shadow
        if (l.shadow && cut) body = `<g transform="translate(${r * 0.02} ${r * 0.03})" opacity=".35">${cut}</g>${body}`
      }
      break
    }
    case 'logo': {
      const lw = Math.min(w, h / Math.max(0.01, brandLogoH(1)))
      body = brandLogo(c, cx - lw / 2, cy - brandLogoH(lw) / 2, lw, l.color || '#FFFFFF')
      break
    }
    case 'qr': {
      const s = Math.min(w, h)
      body = qr(l.src || `https://${c.org.website || 'meeha.news'}`, cx - s / 2, cy - s / 2, s, { plate: l.color2 || '#FFFFFF', color: l.color || '#0b1324', radius: s * 0.06 })
      break
    }
  }
  if (!body) return ''
  const tr = l.rot ? ` transform="rotate(${l.rot} ${cx.toFixed(1)} ${cy.toFixed(1)})"` : ''
  const op = l.opacity !== undefined && l.opacity < 1 ? ` opacity="${l.opacity}"` : ''
  return `<g${tr}${op}>${body}</g>`
}

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------

export interface RenderInput {
  tpl: Template
  values: Values
  size: string
  pal?: string
  layers?: Layer[]
  org: OrgInfo
  assets: BrandAssets
  /** verification link (certificates) */
  verify?: string
  /** draw the safe-area guide (preview only) */
  guide?: boolean
}

export function renderSvg(r: RenderInput): { svg: string; size: SizeDef } {
  const size = SIZES[r.size] ?? SIZES[r.tpl.sizes[0]]
  const { c, defs } = makeCtx(r.org, r.assets, palOf(r.pal || r.tpl.pal, r.org), size, r.verify)
  let body = ''
  try {
    body = r.tpl.draw(r.values, c)
  } catch (e) {
    body = `<rect width="${size.w}" height="${size.h}" fill="#fee2e2"/><text x="20" y="60" font-size="32" fill="#991b1b">ডিজাইন আঁকা যায়নি: ${esc(e instanceof Error ? e.message : String(e))}</text>`
  }
  const lay = (r.layers ?? []).map((l) => layerSvg(l, c)).join('')
  let guide = ''
  if (r.guide && size.safe) {
    const s = size.safe
    guide = `<rect x="${s.x}" y="${s.y}" width="${s.w}" height="${s.h}" fill="none" stroke="#22d3ee" stroke-width="${Math.max(2, size.w / 500)}" stroke-dasharray="${size.w / 100} ${size.w / 160}" opacity=".9"/>`
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${size.mmW}mm" height="${size.mmH}mm" viewBox="0 0 ${size.w} ${size.h}"><defs>${defs.join('')}</defs><rect width="${size.w}" height="${size.h}" fill="#ffffff"/>${body}${lay}${guide}</svg>`
  return { svg, size }
}

export function renderPage(r: RenderInput): Page & { dpi: number } {
  const { svg, size } = renderSvg({ ...r, guide: false })
  return { svg, w: size.mmW, h: size.mmH, name: size.key, dpi: size.dpi }
}
