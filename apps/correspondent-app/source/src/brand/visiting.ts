/**
 * r43 — ভিজিটিং কার্ড (90 × 54 mm, the usual Bangladesh size), two
 * designs, front + back. Made by itself from a journalist's ID card
 * (correspondent app) or filled by hand (publisher স্টেশনারি).
 *
 *  midnight — নেভি + গোল্ড, ছবি-সহ
 *  splash   — সাদা + মিহা নীল তির্যক প্যানেল, লাল রেখা
 *
 * r65 — nothing smaller than 9 pt (body 10 pt by default, 9–12 pt), and a
 * "বিজ্ঞাপন" box on the back with a WhatsApp and a call number.
 */
import { F } from './fonts'
import { logo, logoH } from './logo'
import { qr } from './qr'
import { bnDigits, esc, fitSize, goldGrad, guilloche, ICON, icon, mix, silhouette, svgDoc, textWidth, uid, type OrgInfo } from './util'

export const VC_W = 90
export const VC_H = 54

export interface VisitingAd {
  /** the tab's word — "বিজ্ঞাপন" by default */
  label: string
  whatsapp: string
  phone: string
}

export interface VisitingData {
  name_bn: string
  name_en: string
  designation: string
  designation_en?: string
  phone: string
  email: string
  area: string
  photo?: string
  /** the QR on the back (verify page, profile or website) */
  qr_url?: string
  qr_label?: string
  show_photo?: boolean
  /**
   * r65 — body text size in points (9–12, default 10). Nothing on the card
   * is drawn smaller than 9 pt; the name is bigger and grows with it.
   */
  font_pt?: number
  /**
   * r65 — the "বিজ্ঞাপন" box on the back (WhatsApp + call numbers).
   * Left out: Meeha's own WhatsApp / phone from মিহার তথ্য. null: no box.
   */
  ad?: VisitingAd | null
}

export const VC_TEMPLATES = [
  { key: 'midnight', name: 'মিডনাইট গোল্ড', about: 'নেভি জমিন, সোনালি রেখা, ছবি-সহ' },
  { key: 'splash', name: 'ব্লু স্প্ল্যাশ', about: 'সাদা জমিন, মিহা-নীল তির্যক প্যানেল' },
]

/** 1 pt in mm (the card is drawn in mm). */
export const PT = 25.4 / 72
export const VC_FONT_MIN = 9
export const VC_FONT_MAX = 12
export const VC_FONT_DEFAULT = 10

/** Body size and the smallest size (never under 9 pt), in mm. */
function sizes(d: VisitingData) {
  const pt = Math.min(VC_FONT_MAX, Math.max(VC_FONT_MIN, Number(d.font_pt) || VC_FONT_DEFAULT))
  const b = pt * PT
  return { b, sm: Math.max(VC_FONT_MIN * PT, b - PT) }
}

const fam = (t: string) => (/[ঀ-৿]/.test(t) ? F.bn : F.en)
const MIN = VC_FONT_MIN * PT

/**
 * Size for `text` within `maxW` (from `size` down to 9 pt), plus a
 * textLength squeeze when even 9 pt is too wide (a long email), so the
 * letters keep their 9 pt height and never run off the card.
 */
function fitText(text: string, family: string, size: number, maxW: number, weight: number) {
  const fs = fitSize(text, family, size, maxW, weight, MIN)
  const w = textWidth(text, family, fs, weight)
  const squeeze = w > maxW ? ` textLength="${maxW.toFixed(2)}" lengthAdjust="spacingAndGlyphs"` : ''
  return { fs, attr: `font-size="${fs.toFixed(3)}"${squeeze}` }
}

/**
 * Contact lines stacked upwards from `bottom` (baseline of the last line),
 * as many as fit below `top`. Each line shrinks to its width but never
 * under 9 pt.
 */
function contacts(d: VisitingData, org: OrgInfo, x: number, bottom: number, top: number, maxW: number, size: number, color: string, iconColor: string) {
  const rows: [Parameters<typeof icon>[0], string][] = []
  if (d.phone) rows.push(['phone', bnDigits(d.phone)])
  if (d.email) rows.push(['mail', d.email])
  rows.push(['web', org.website])
  if (d.area) rows.push(['pin', d.area])
  const step = size * 1.5
  // drop the least needed lines (area, then website) until they fit
  while (rows.length > 1 && bottom - (rows.length - 1) * step - size * 0.8 < top) {
    const i = rows.findIndex((r) => r[0] === 'pin')
    rows.splice(i >= 0 ? i : rows.findIndex((r) => r[0] === 'web'), 1)
  }
  const ic = size * 1.05
  const tx = x + size * 1.55
  const y0 = bottom - (rows.length - 1) * step
  return rows
    .map(([k, t], i) => {
      const y = y0 + i * step
      const f = fitText(t, fam(t), size, maxW - (tx - x), 500)
      return `${icon(k, x, y - size * 0.92, ic, iconColor)}<text x="${tx}" y="${y}" font-family="${fam(t)}" font-weight="500" ${f.attr} fill="${color}">${esc(t)}</text>`
    })
    .join('')
}

/** The ad box for this card, or null (no numbers, or switched off). */
function adOf(d: VisitingData, org: OrgInfo): VisitingAd | null {
  if (d.ad === null) return null
  const a = d.ad ?? { label: 'বিজ্ঞাপন', whatsapp: org.whatsapp || '', phone: org.phone2 || org.phone || '' }
  if (!a.whatsapp.trim() && !a.phone.trim()) return null
  return { label: a.label.trim() || 'বিজ্ঞাপন', whatsapp: a.whatsapp.trim(), phone: a.phone.trim() }
}

/** WhatsApp mark: green disc, white chat ring with a tail, white handset. */
function waIcon(x: number, y: number, s: number) {
  const r = s / 2
  const cx = x + r
  const cy = y + r
  const k = s / 12
  return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#25D366"/>
  <g transform="translate(${x} ${y}) scale(${k})" fill="none" stroke="#fff" stroke-width=".85" stroke-linejoin="round"><path d="M3.1 9.3 2.6 10.9 4.3 10.4A4.3 4.3 0 1 0 3.1 9.3Z"/></g>
  <g transform="translate(${x + s * 0.3} ${y + s * 0.3}) scale(${(s * 0.4) / 12})"><path d="${ICON.phone}" fill="#fff"/></g>`
}

/** Call mark: a disc in `bg` with a white handset. */
function callIcon(x: number, y: number, s: number, bg: string) {
  return `<circle cx="${x + s / 2}" cy="${y + s / 2}" r="${s / 2}" fill="${bg}"/><g transform="translate(${x + s * 0.24} ${y + s * 0.24}) scale(${(s * 0.52) / 12})"><path d="${ICON.phone}" fill="#fff"/></g>`
}

/**
 * r65 — the "বিজ্ঞাপন" box: a soft-shadowed card with the word on a tab
 * across its top edge, then a WhatsApp line and a call line. Centred on
 * `cx` (moved left if it would run into `maxRight`), middle at `cy`,
 * kept inside the free band between the top text and the bottom edge.
 */
function adBox(a: VisitingAd, cx: number, cy: number, maxRight: number, band: [number, number], o: { b: number; sm: number; card: string; ink: string; tab: string; tabInk: string; call: string; shadow: string; edge?: string }) {
  const g = uid('vad')
  const lines = [a.whatsapp && { wa: true, t: bnDigits(a.whatsapp) }, a.phone && { wa: false, t: bnDigits(a.phone) }].filter(Boolean) as { wa: boolean; t: string }[]
  const ic = o.b * 1.25
  const gap = o.b * 0.55
  const padX = o.b * 0.9
  const numW = Math.max(...lines.map((l) => textWidth(l.t, F.bn, o.b, 700)))
  const tabW = textWidth(a.label, F.bn, o.sm, 700) + o.sm * 1.6
  const w = Math.min(maxRight - 4, Math.max(ic + gap + numW, tabW) + padX * 2)
  const step = o.b * 1.6
  const tabH = o.sm * 1.5
  const h = tabH / 2 + o.b * 0.65 + lines.length * step + o.b * 0.25
  let x = cx - w / 2
  if (x + w > maxRight) x = maxRight - w
  x = Math.max(4, x)
  // middle on cy, but the tab stays under band[0] and the box above band[1]
  let y = cy - h / 2 + tabH / 4
  y = Math.max(band[0] + tabH / 2, Math.min(y, band[1] - h))
  const rows = lines
    .map((l, i) => {
      const by = y + tabH / 2 + o.b * 0.65 + i * step + o.b * 0.95
      const f = fitText(l.t, F.bn, o.b, w - padX * 2 - ic - gap, 700)
      return `${l.wa ? waIcon(x + padX, by - ic * 0.82, ic) : callIcon(x + padX, by - ic * 0.82, ic, o.call)}<text x="${x + padX + ic + gap}" y="${by}" font-family="${F.bn}" font-weight="700" ${f.attr} fill="${o.ink}">${esc(l.t)}</text>`
    })
    .join('')
  const tx = x + w / 2
  return `<defs><filter id="${g}sh" x="-20%" y="-30%" width="140%" height="170%"><feDropShadow dx="0" dy=".35" stdDeviation=".55" flood-color="${o.shadow}" flood-opacity=".28"/></filter></defs>
  <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="1.6" fill="${o.card}" filter="url(#${g}sh)"${o.edge ? ` stroke="${o.edge}" stroke-width=".18"` : ''}/>
  <rect x="${tx - tabW / 2}" y="${y - tabH / 2}" width="${tabW}" height="${tabH}" rx="${tabH / 2}" fill="${o.tab}" filter="url(#${g}sh)"/>
  <text x="${tx}" y="${y + o.sm * 0.36}" text-anchor="middle" font-family="${F.bn}" font-weight="700" font-size="${o.sm.toFixed(3)}" fill="${o.tabInk}">${esc(a.label)}</text>
  ${rows}`
}

function midnightFront(d: VisitingData, org: OrgInfo, bleed: number) {
  const W = VC_W
  const H = VC_H
  const g = uid('vm')
  const gold = org.color_gold || '#C9A54C'
  const { b, sm } = sizes(d)
  const defs = `<linearGradient id="${g}bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0d2f63"/><stop offset=".6" stop-color="#071a36"/><stop offset="1" stop-color="#040e1f"/></linearGradient>${goldGrad(g + 'au', 0.2)}
  <clipPath id="${g}pc"><circle cx="72" cy="19" r="10.2"/></clipPath>`
  const photo = d.show_photo !== false
  const nx = 7
  const colW = photo ? 51 : 76
  const nameSize = fitSize(d.name_bn, F.bnSerif, b * 1.75, colW, 700, b)
  let y = 5.6 + nameSize * 0.82
  const name = `<text x="${nx}" y="${y.toFixed(2)}" font-family="${F.bnSerif}" font-weight="700" font-size="${nameSize.toFixed(3)}" fill="#fff">${esc(d.name_bn)}</text>`
  let en = ''
  if (d.name_en) {
    const t = d.name_en.toUpperCase()
    const fs = fitSize(t, F.en, sm, colW, 700, MIN)
    y += fs * 1.3
    en = `<text x="${nx}" y="${y.toFixed(2)}" font-family="${F.en}" font-weight="700" font-size="${fs.toFixed(3)}" letter-spacing=".2" fill="${gold}">${esc(t)}</text>`
  }
  y += b * 1.4
  // measured as Bengali + Latin parts; the English part goes if 9 pt can't hold both
  const desW = (sz: number, withEn: boolean) => textWidth(d.designation, F.bn, sz, 600) + (withEn ? textWidth(` · ${d.designation_en}`, F.en, sz, 600) : 0)
  let withEn = !!d.designation_en
  let desS = b
  if (desW(desS, withEn) > colW) desS = Math.max(MIN, (b * colW) / desW(b, withEn))
  if (withEn && desW(desS, true) > colW) {
    withEn = false
    desS = Math.max(MIN, Math.min(b, (b * colW) / desW(b, false)))
  }
  const des = `<text x="${nx}" y="${y.toFixed(2)}" font-family="${F.bn}" font-weight="600" font-size="${desS.toFixed(3)}" fill="#e9eef7">${esc(d.designation)}${withEn ? ` <tspan font-family="${F.en}" fill="#9fb3cf">· ${esc(d.designation_en)}</tspan>` : ''}</text>`
  const lineY = y + b * 0.75
  return svgDoc(
    W,
    H,
    `<rect x="-3" y="-3" width="${W + 6}" height="${H + 6}" fill="url(#${g}bg)"/>
    ${guilloche(-3, -3, W + 6, H + 6, gold, 0.09, 14, 0.08)}
    <path d="M${W - 30} -3H${W + 3}V${H + 3}H${W - 12}Z" fill="#ffffff" opacity=".035"/>
    <rect x="${nx - 3}" y="5.4" width=".7" height="${(y - 4.6).toFixed(2)}" fill="url(#${g}au)"/>
    ${name}${en}${des}
    <line x1="${nx}" y1="${lineY.toFixed(2)}" x2="${photo ? 58 : 82}" y2="${lineY.toFixed(2)}" stroke="url(#${g}au)" stroke-width=".22"/>
    ${contacts(d, org, nx, H - 4.4, lineY + 1.2, photo ? 50 : 76, b, '#eef3fb', gold)}
    ${photo ? `<circle cx="72" cy="19" r="11.4" fill="url(#${g}au)"/><g clip-path="url(#${g}pc)">${d.photo ? `<image href="${esc(d.photo)}" x="61.8" y="8.8" width="20.4" height="20.4" preserveAspectRatio="xMidYMin slice"/>` : silhouette(61.8, 8.8, 20.4, 20.4)}</g>` : ''}
    ${logo(photo ? 62.5 : 58, photo ? 34.5 : 7, photo ? 20 : 26, '#ffffff', gold)}
    ${photo ? `<text x="72.5" y="${(34.5 + logoH(20) + sm + 0.6).toFixed(2)}" text-anchor="middle" font-family="${F.en}" font-weight="700" font-size="${sm.toFixed(3)}" letter-spacing=".5" fill="${gold}">PRESS</text>` : ''}
    <rect x="-3" y="${H - 1.6}" width="${W + 6}" height="4.6" fill="url(#${g}au)"/>`,
    { bleed, defs },
  )
}

function midnightBack(d: VisitingData, org: OrgInfo, bleed: number) {
  const W = VC_W
  const H = VC_H
  const g = uid('vmb')
  const gold = org.color_gold || '#C9A54C'
  const { b, sm } = sizes(d)
  const defs = `<radialGradient id="${g}bg" cx=".5" cy=".45" r=".75"><stop offset="0" stop-color="#11407f"/><stop offset=".6" stop-color="#071a36"/><stop offset="1" stop-color="#030b19"/></radialGradient>${goldGrad(g + 'au', 0.2)}`
  const ad = adOf(d, org)
  const lw = ad ? 38 : 46
  const ly = ad ? 5.2 : 13
  const tagY = ly + logoH(lw) + sm * 1.35
  const tag = fitSize(org.tagline_bn, F.bn, sm, W - 14, 400, MIN)
  // the QR and its word sit bottom right; the ad box on the same line
  const qs = 14
  const labT = d.qr_label || 'স্ক্যান করুন'
  const lab = fitSize(labT, fam(labT), sm, 21, 500, MIN)
  const labY = H - 3.4
  const qy = labY - lab - 0.9 - qs
  const qx = W - 6 - qs
  const web = org.website.toUpperCase()
  const webS = fitSize(web, F.en, sm, ad ? W - 14 : qx - 10, 700, MIN)
  return svgDoc(
    W,
    H,
    `<rect x="-3" y="-3" width="${W + 6}" height="${H + 6}" fill="url(#${g}bg)"/>
    ${[14, 20, 26, 32].map((r) => `<circle cx="${W / 2}" cy="${H / 2 - 2}" r="${r}" fill="none" stroke="${gold}" stroke-width=".08" opacity=".25"/>`).join('')}
    ${logo((W - lw) / 2, ly, lw, '#ffffff', gold)}
    <text x="${W / 2}" y="${tagY.toFixed(2)}" text-anchor="middle" font-family="${F.bn}" font-size="${tag.toFixed(3)}" fill="${gold}">${esc(org.tagline_bn)}</text>
    ${
      ad
        ? `<text x="${W / 2}" y="${(tagY + sm * 1.45).toFixed(2)}" text-anchor="middle" font-family="${F.en}" font-weight="700" font-size="${webS.toFixed(3)}" letter-spacing=".5" fill="#e9eef7">${esc(web)}</text>`
        : `<text x="7" y="${H - 5}" font-family="${F.en}" font-weight="700" font-size="${webS.toFixed(3)}" letter-spacing=".5" fill="#e9eef7">${esc(web)}</text>`
    }
    ${d.qr_url ? `${qr(d.qr_url, qx, qy, qs, { plate: '#ffffff', radius: 1.2, color: '#071a36' })}<text x="${qx + qs / 2}" y="${labY.toFixed(2)}" text-anchor="middle" font-family="${fam(labT)}" font-weight="500" font-size="${lab.toFixed(3)}" fill="${gold}">${esc(labT)}</text>` : ''}
    ${ad ? adBox(ad, W / 2 - 4, qy + qs / 2, d.qr_url ? qx - 3 : W - 5, [tagY + sm * 1.45 + 1.6, H - 2.2], { b, sm, card: '#ffffff', ink: '#071a36', tab: gold, tabInk: '#071a36', call: '#0d2f63', shadow: '#000000' }) : ''}
    <rect x="-3" y="-3" width="${W + 6}" height="4.6" fill="url(#${g}au)"/>`,
    { bleed, defs },
  )
}

function splashFront(d: VisitingData, org: OrgInfo, bleed: number) {
  const W = VC_W
  const H = VC_H
  const g = uid('vs')
  const blue = org.color_primary || '#025AB2'
  const red = org.color_accent || '#C8102E'
  const ink = '#0b1f3a'
  const { b, sm } = sizes(d)
  const defs = `<linearGradient id="${g}bl" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${mix(blue, '#3aa0ff', 0.25)}"/><stop offset="1" stop-color="${mix(blue, '#001a3d', 0.5)}"/></linearGradient>
  <clipPath id="${g}pc"><circle cx="16" cy="20" r="9.6"/></clipPath>`
  const photo = d.show_photo !== false
  const tx = 37
  const colW = W - tx - 4
  const nameSize = fitSize(d.name_bn, F.bnSerif, b * 1.6, colW, 700, b)
  let y = 5.6 + nameSize * 0.82
  const name = `<text x="${tx}" y="${y.toFixed(2)}" font-family="${F.bnSerif}" font-weight="700" font-size="${nameSize.toFixed(3)}" fill="${ink}">${esc(d.name_bn)}</text>`
  let en = ''
  if (d.name_en) {
    const t = d.name_en.toUpperCase()
    const fs = fitSize(t, F.en, sm, colW, 700, MIN)
    y += fs * 1.3
    en = `<text x="${tx}" y="${y.toFixed(2)}" font-family="${F.en}" font-weight="700" font-size="${fs.toFixed(3)}" letter-spacing=".2" fill="${blue}">${esc(t)}</text>`
  }
  y += b * 1.4
  const desS = fitSize(d.designation, F.bn, b, colW, 600, MIN)
  const des = `<text x="${tx}" y="${y.toFixed(2)}" font-family="${F.bn}" font-weight="600" font-size="${desS.toFixed(3)}" fill="${red}">${esc(d.designation)}</text>`
  const lineY = y + b * 0.75
  return svgDoc(
    W,
    H,
    `<rect x="-3" y="-3" width="${W + 6}" height="${H + 6}" fill="#fff"/>
    <path d="M-3 -3H31L23 ${H + 3}H-3Z" fill="url(#${g}bl)"/>
    <path d="M31 -3H33.2L25.2 ${H + 3}H23Z" fill="${red}"/>
    ${guilloche(-3, -3, 34, H + 6, '#ffffff', 0.08, 10, 0.08)}
    ${photo ? `<circle cx="16" cy="20" r="10.8" fill="#ffffff"/><g clip-path="url(#${g}pc)">${d.photo ? `<image href="${esc(d.photo)}" x="6.4" y="10.4" width="19.2" height="19.2" preserveAspectRatio="xMidYMin slice"/>` : silhouette(6.4, 10.4, 19.2, 19.2)}</g>` : ''}
    ${logo(5, photo ? 39 : 22, 18, '#ffffff', '#ffd2d8')}
    ${name}${en}${des}
    <rect x="${tx}" y="${lineY.toFixed(2)}" width="9" height=".5" fill="${red}"/><rect x="${tx + 9.6}" y="${lineY.toFixed(2)}" width="${W - tx - 9.6 - 4}" height=".5" fill="#e2e8f0"/>
    ${contacts(d, org, tx, H - 4.6, lineY + 1.4, colW, b, '#1e293b', blue)}`,
    { bleed, defs },
  )
}

function splashBack(d: VisitingData, org: OrgInfo, bleed: number) {
  const W = VC_W
  const H = VC_H
  const g = uid('vsb')
  const blue = org.color_primary || '#025AB2'
  const red = org.color_accent || '#C8102E'
  const { b, sm } = sizes(d)
  const defs = `<pattern id="${g}dot" width="2.4" height="2.4" patternUnits="userSpaceOnUse"><circle cx="1.2" cy="1.2" r=".2" fill="${blue}" opacity=".16"/></pattern>`
  const ad = adOf(d, org)
  const lw = ad ? 38 : 48
  const ly = ad ? 4.6 : 13
  const barH = sm + 3
  const web = org.website.toUpperCase()
  const webS = fitSize(web, F.en, sm, W - 10, 700, MIN)
  const tag = fitSize(org.tagline_bn, F.bn, sm, W - 14, 400, MIN)
  const tagY = ly + logoH(lw) + 2.6 + sm * 1.15
  const band: [number, number] = [tagY + 1.8, H - barH - 1.6]
  const qs = 13
  const qx = W - 6 - qs
  const qy = ad ? (band[0] + band[1]) / 2 - qs / 2 : H - barH - 2.4 - qs
  return svgDoc(
    W,
    H,
    `<rect x="-3" y="-3" width="${W + 6}" height="${H + 6}" fill="#fff"/><rect x="-3" y="-3" width="${W + 6}" height="${H + 6}" fill="url(#${g}dot)"/>
    ${logo((W - lw) / 2, ly, lw, blue, red)}
    <rect x="${W / 2 - 6}" y="${(ly + logoH(lw) + 1.8).toFixed(2)}" width="12" height=".6" fill="${red}"/>
    <text x="${W / 2}" y="${tagY.toFixed(2)}" text-anchor="middle" font-family="${F.bn}" font-size="${tag.toFixed(3)}" fill="#334155">${esc(org.tagline_bn)}</text>
    ${d.qr_url ? qr(d.qr_url, qx, qy, qs, { plate: '#ffffff', color: '#0b1f3a', pad: 0.4 }) : ''}
    ${ad ? adBox(ad, W / 2 - 4, (band[0] + band[1]) / 2, d.qr_url ? qx - 3 : W - 5, band, { b, sm, card: '#ffffff', ink: '#0b1f3a', tab: red, tabInk: '#ffffff', call: blue, shadow: '#0b1f3a', edge: '#e2e8f0' }) : ''}
    <rect x="-3" y="${H - barH}" width="${W + 6}" height="${barH + 3}" fill="${blue}"/>
    <text x="${W / 2}" y="${(H - barH / 2 + webS * 0.36).toFixed(2)}" text-anchor="middle" font-family="${F.en}" font-weight="700" font-size="${webS.toFixed(3)}" letter-spacing=".6" fill="#fff">${esc(web)}</text>`,
    { bleed, defs },
  )
}

export function visitingFront(tpl: string, d: VisitingData, org: OrgInfo, bleed = 0) {
  return tpl === 'splash' ? splashFront(d, org, bleed) : midnightFront(d, org, bleed)
}
export function visitingBack(tpl: string, d: VisitingData, org: OrgInfo, bleed = 0) {
  return tpl === 'splash' ? splashBack(d, org, bleed) : midnightBack(d, org, bleed)
}
export function visitingPages(tpl: string, d: VisitingData, org: OrgInfo, bleed = 0) {
  return [
    { svg: visitingFront(tpl, d, org, bleed), w: VC_W + bleed * 2, h: VC_H + bleed * 2, name: 'front' },
    { svg: visitingBack(tpl, d, org, bleed), w: VC_W + bleed * 2, h: VC_H + bleed * 2, name: 'back' },
  ]
}
