/**
 * r60 — সার্টিফিকেট: day-long events, workshops, honours, volunteers,
 * speakers, winners. A4 landscape, 300 dpi. The studio fills one per name
 * (a pasted list or a CSV), gives each a serial number and a যাচাই QR that
 * opens meeha.news/sonod/{code} (NROS_Certificates), and saves one PDF.
 */
import type { DField, Template } from './engine'
import { F, bnDigits, brandLogo, brandLogoH, esc, gold, lin, logoImg, mix, on, plain, poly, qr, rad, rect, seal, site, star, t1, tb, type DCtx, type Values } from './kit'
import { bnDate } from '../../brand/util'

export const CERT_KINDS: { value: string; label: string; title: string; line: string }[] = [
  { value: 'participation', label: 'অংশগ্রহণ', title: 'অংশগ্রহণ সনদ', line: '{তারিখ} {স্থান}-এ অনুষ্ঠিত “{ইভেন্ট}”-এ সক্রিয় অংশগ্রহণের জন্য এই সনদ প্রদান করা হলো।' },
  { value: 'training', label: 'প্রশিক্ষণ সম্পন্ন', title: 'প্রশিক্ষণ সনদ', line: '{তারিখ} {স্থান}-এ আয়োজিত দিনব্যাপী “{ইভেন্ট}” প্রশিক্ষণ সাফল্যের সঙ্গে সম্পন্ন করায় এই সনদ প্রদান করা হলো।' },
  { value: 'honor', label: 'সম্মাননা', title: 'সম্মাননা সনদ', line: 'সাংবাদিকতা ও সমাজে বিশেষ অবদানের স্বীকৃতিস্বরূপ “{ইভেন্ট}” উপলক্ষে {তারিখ} এই সম্মাননা প্রদান করা হলো।' },
  { value: 'volunteer', label: 'স্বেচ্ছাসেবক', title: 'স্বেচ্ছাসেবক সনদ', line: '“{ইভেন্ট}” ({তারিখ}, {স্থান}) সফল করতে নিষ্ঠার সঙ্গে স্বেচ্ছাসেবক হিসেবে দায়িত্ব পালনের জন্য কৃতজ্ঞতাসহ এই সনদ প্রদান করা হলো।' },
  { value: 'speaker', label: 'বক্তা / অতিথি', title: 'কৃতজ্ঞতা সনদ', line: '“{ইভেন্ট}”-এ {ভূমিকা} হিসেবে মূল্যবান বক্তব্য ও অভিজ্ঞতা ভাগ করে নেওয়ার জন্য আন্তরিক কৃতজ্ঞতা।' },
  { value: 'winner', label: 'বিজয়ী', title: 'বিজয়ী সনদ', line: '“{ইভেন্ট}”-এ {ভূমিকা} অর্জন করায় অভিনন্দনসহ এই সনদ প্রদান করা হলো।' },
  { value: 'organizer', label: 'আয়োজক কমিটি', title: 'কৃতজ্ঞতা সনদ', line: '“{ইভেন্ট}” আয়োজনে {ভূমিকা} হিসেবে অক্লান্ত পরিশ্রমের স্বীকৃতিস্বরূপ এই সনদ প্রদান করা হলো।' },
]

const FIELDS: DField[] = [
  { key: 'kind', label: 'সনদের ধরন', type: 'select', options: CERT_KINDS.map((k) => ({ value: k.value, label: k.label })), help: 'ধরন বদলালে শিরোনাম ও বিবরণ নিজে থেকে বসে (নিজে লিখলে আপনারটাই থাকে)।' },
  { key: 'event', label: 'ইভেন্টের নাম', type: 'text' },
  { key: 'date', label: 'তারিখ', type: 'date', half: true },
  { key: 'venue', label: 'স্থান', type: 'text', half: true },
  { key: 'name', label: 'প্রাপকের নাম (নমুনা)', type: 'text', half: true, help: 'অনেকের জন্য নিচে “সবার সনদ একসাথে” ব্যবহার করুন।' },
  { key: 'role', label: 'ভূমিকা / স্থান', type: 'text', half: true, placeholder: 'যেমন: ১ম স্থান, প্রধান অতিথি, জেলা প্রতিনিধি' },
  { key: 'title', label: 'শিরোনাম (খালি = ধরন অনুযায়ী)', type: 'text' },
  { key: 'line', label: 'বিবরণ (খালি = ধরন অনুযায়ী)', type: 'textarea', rows: 3, help: '{নাম} {ইভেন্ট} {তারিখ} {স্থান} {ভূমিকা} লিখলে প্রত্যেকের সনদে নিজে থেকে বসে।' },
  { key: 'org_line', label: 'আয়োজক', type: 'text', placeholder: 'আয়োজনে: মিহা নিউজ' },
  { key: 'partner', label: 'সহযোগী প্রতিষ্ঠানের লোগো (ঐচ্ছিক)', type: 'image' },
  { key: 'sign1_name', label: 'স্বাক্ষর ১ — নাম', type: 'text', half: true },
  { key: 'sign1_title', label: 'স্বাক্ষর ১ — পদবি', type: 'text', half: true },
  { key: 'sign2_name', label: 'স্বাক্ষর ২ — নাম', type: 'text', half: true },
  { key: 'sign2_title', label: 'স্বাক্ষর ২ — পদবি', type: 'text', half: true },
  { key: 'show_sign', label: 'স্বাক্ষর ১-এ সংরক্ষিত স্বাক্ষর বসান', type: 'toggle', half: true },
  { key: 'show_seal', label: 'সংরক্ষিত সিল বসান', type: 'toggle', half: true },
  { key: 'show_qr', label: 'যাচাই QR ও সনদ নম্বর', type: 'toggle', help: 'স্ক্যান করলে meeha.news-এ সনদটি সত্যি কি না দেখায়।' },
]

const defaults = (org: Values | { [k: string]: string | undefined }): Values => ({
  kind: 'participation',
  event: 'দিনব্যাপী সাংবাদিকতা কর্মশালা',
  date: new Date().toISOString().slice(0, 10),
  venue: 'ঢাকা',
  name: 'প্রাপকের নাম',
  role: '',
  title: '',
  line: '',
  org_line: `আয়োজনে: ${org.name_bn || 'মিহা নিউজ'}`,
  sign1_name: org.editor_name || '',
  sign1_title: org.editor_title || 'সম্পাদক',
  sign2_name: org.publisher_name || '',
  sign2_title: org.publisher_title || 'প্রকাশক',
  show_sign: '1',
  show_seal: '',
  show_qr: '1',
})

/** The title and the body with {নাম} … filled in. */
export function certText(v: Values) {
  const k = CERT_KINDS.find((x) => x.value === v.kind) ?? CERT_KINDS[0]
  const date = /^\d{4}-\d{2}-\d{2}/.test(v.date || '') ? bnDate(v.date) : v.date || ''
  const fill = (s: string) =>
    s
      .replace(/\{নাম\}/g, v.name || '')
      .replace(/\{ইভেন্ট\}/g, v.event || '')
      .replace(/\{তারিখ\}/g, date)
      .replace(/\{স্থান\}/g, v.venue || '')
      .replace(/\{ভূমিকা\}/g, v.role || k.label)
      .replace(/\s+-এ/g, '-এ')
      .replace(/\s{2,}/g, ' ')
      .replace(/\(\s*,\s*/g, '(')
      .replace(/,\s*\)/g, ')')
      .trim()
  return { title: v.title || k.title, line: fill(v.line || k.line), date }
}

function signs(c: DCtx, v: Values, y: number, x1: number, x2: number, ink: string, sub: string, lineCol: string, half = 160) {
  const s = c.s
  const one = (x: number, n?: string, t?: string, img?: string) =>
    !n && !t
      ? ''
      : `${img ? `<image href="${esc(img)}" x="${x - half * 0.8 * s}" y="${y - 96 * s}" width="${half * 1.6 * s}" height="${86 * s}" preserveAspectRatio="xMidYMax meet"/>` : ''}<line x1="${x - half * s}" y1="${y}" x2="${x + half * s}" y2="${y}" stroke="${lineCol}" stroke-width="${2 * s}"/>${t1(n, x, y + 40 * s, { size: 28 * s, color: ink, anchor: 'middle', weight: 600, maxW: half * 2 * s })}${t1(t, x, y + 74 * s, { size: 23 * s, color: sub, anchor: 'middle', weight: 400, maxW: half * 2 * s })}`
  return one(x1, v.sign1_name, v.sign1_title, on(v.show_sign) ? c.assets.signature : '') + one(x2, v.sign2_name, v.sign2_title)
}

/** QR + serial in a corner; `x, y` = top-left of the QR. */
function verifyBox(c: DCtx, v: Values, x: number, y: number, size: number, ink: string, plate = '#FFFFFF', align: 'start' | 'end' | 'below' = 'start') {
  if (!on(v.show_qr)) return ''
  const s = c.s
  const url = c.verify || `https://${site(c)}/sonod/`
  const serial = v._serial || 'নম্বর বসবে ডাউনলোডের সময়'
  const code = qr(url, x, y, size, { plate, color: '#0b1324', radius: size * 0.08 })
  if (align === 'below') {
    const cx = x + size / 2
    return `${code}${t1('সনদ নং ' + serial, cx, y + size + 30 * s, { size: 20 * s, color: ink, anchor: 'middle', weight: 700, maxW: size * 2 })}${t1(`যাচাই: ${site(c)}/sonod`, cx, y + size + 56 * s, { size: 16 * s, color: ink, anchor: 'middle', weight: 400, opacity: 0.8, maxW: size * 2 })}`
  }
  const tx = align === 'start' ? x + size + 16 * s : x - 16 * s
  return `${code}${t1('সনদ নং', tx, y + size * 0.36, { size: 18 * s, color: ink, anchor: align, weight: 400, opacity: 0.8 })}${t1(serial, tx, y + size * 0.62, { size: 22 * s, color: ink, anchor: align, weight: 700, fam: F.en, maxW: 300 * s })}${t1(`যাচাই: ${site(c)}/sonod`, tx, y + size * 0.88, { size: 16 * s, color: ink, anchor: align, weight: 400, opacity: 0.75, fam: F.bn })}`
}

/** fine security waves (light: a few rows, step 12) */
function waves(x: number, y: number, w: number, h: number, color: string, rows: number, op = 0.12, sw = 1.4) {
  let d = ''
  for (let i = 0; i < rows; i++) {
    const y0 = y + (h * (i + 0.5)) / rows
    const amp = h / rows / 2.2
    const wl = 90 + (i % 4) * 22
    let p = ''
    for (let t = 0; t <= w; t += 12) p += `${t === 0 ? 'M' : 'L'}${(x + t).toFixed(0)} ${(y0 + amp * Math.sin(((t + i * 17) / wl) * Math.PI * 2)).toFixed(1)}`
    d += p
  }
  return `<path d="${d}" fill="none" stroke="${color}" stroke-width="${sw}" opacity="${op}"/>`
}

function nameBlock(c: DCtx, v: Values, cx: number, y: number, w: number, ink: string, lineCol: string, fam = F.bnSerif) {
  const s = c.s
  const name = plain(v.name)
  let o = tb(name || ' ', cx - w / 2, y, w, 110 * s, { max: 92 * s, min: 40 * s, color: ink, align: 'middle', valign: 'bottom', fam, weight: 700, maxLines: 1 }).svg
  o += `<line x1="${cx - w * 0.42}" y1="${y + 126 * s}" x2="${cx + w * 0.42}" y2="${y + 126 * s}" stroke="${lineCol}" stroke-width="${2 * s}"/>`
  if (v.role && v.kind !== 'winner') o += t1(v.role, cx, y + 166 * s, { size: 28 * s, color: ink, anchor: 'middle', weight: 600, opacity: 0.85, maxW: w })
  return o
}

// ---- ১ · ক্লাসিক সোনালি ----------------------------------------------------
const classic: Template = {
  key: 'ce-gold',
  cat: 'cert',
  name: 'ক্লাসিক সোনালি',
  about: 'ক্রিম কাগজ, সোনালি দ্বিগুণ বর্ডার, সিল — সম্মাননা ও প্রশিক্ষণ',
  sizes: ['a4l'],
  pal: 'nil',
  fields: FIELDS,
  defaults: (org) => defaults(org as unknown as Values),
  draw(v, c) {
    const { W, H, s } = c
    const navy = '#0b1f3a'
    const g = gold(c)
    const { title, line } = certText(v)
    let o = rect(0, 0, W, H, rad(c, [[0, '#fffdf6'], [1, '#f2e6c8']], 0.5, 0.5, 0.75))
    o += waves(0, 0, W, H, '#b38a2e', 30, 0.1)
    o += `<rect x="${36 * s}" y="${36 * s}" width="${W - 72 * s}" height="${H - 72 * s}" fill="none" stroke="${g}" stroke-width="${13 * s}"/>`
    o += `<rect x="${62 * s}" y="${62 * s}" width="${W - 124 * s}" height="${H - 124 * s}" fill="none" stroke="${navy}" stroke-width="${2 * s}"/>`
    ;[[62 * s, 62 * s], [W - 62 * s, 62 * s], [62 * s, H - 62 * s], [W - 62 * s, H - 62 * s]].forEach(([x, y]) => (o += `<rect x="${x - 10 * s}" y="${y - 10 * s}" width="${20 * s}" height="${20 * s}" fill="${g}" transform="rotate(45 ${x} ${y})"/>`))
    o += brandLogo(c, W / 2, 100 * s, 250 * s, navy, 'middle')
    o += logoImg(v.partner, W - 300 * s, 100 * s, 180 * s, 80 * s)
    o += t1(title, W / 2, 262 * s, { size: 84 * s, color: navy, anchor: 'middle', weight: 700, fam: F.bnSerif, maxW: W * 0.66 })
    o += `<path d="M${W / 2 - 230 * s} ${292 * s}H${W / 2 - 24 * s}M${W / 2 + 24 * s} ${292 * s}H${W / 2 + 230 * s}" stroke="${g}" stroke-width="${4 * s}"/>${star(W / 2, 292 * s, 13 * s, '#b38a2e')}`
    o += t1('এই সনদ প্রদান করা হলো', W / 2, 352 * s, { size: 30 * s, color: '#475569', anchor: 'middle', weight: 400 })
    o += nameBlock(c, v, W / 2, 366 * s, W * 0.6, navy, '#b38a2e')
    o += tb(line, W * 0.17, 570 * s, W * 0.66, 160 * s, { max: 32 * s, min: 22 * s, color: '#334155', align: 'middle', valign: 'top', weight: 400, lh: 1.5 }).svg
    const sy = 880 * s
    o += signs(c, v, sy, W * 0.29, W * 0.71, navy, '#64748b', navy, 150)
    if (on(v.show_seal) && c.assets.seal) o += `<image href="${esc(c.assets.seal)}" x="${W / 2 - 90 * s}" y="${sy - 140 * s}" width="${180 * s}" height="${180 * s}" opacity=".92"/>`
    else {
      o += seal(W / 2, sy - 40 * s, 88 * s, g, 30)
      o += `<circle cx="${W / 2}" cy="${sy - 40 * s}" r="${66 * s}" fill="none" stroke="#fff" stroke-width="${2.5 * s}" stroke-dasharray="${5 * s} ${5 * s}"/>`
      o += brandLogo(c, W / 2, sy - 40 * s - brandLogoH(92 * s) / 2, 92 * s, navy, 'middle')
    }
    o += t1(v.org_line, W / 2, 1000 * s, { size: 24 * s, color: '#64748b', anchor: 'middle', weight: 600, maxW: W * 0.4 })
    o += verifyBox(c, v, 100 * s, 100 * s, 120 * s, navy, '#FFFFFF', 'below')
    return o
  },
}

// ---- ২ · নীল পাশের পাটা ------------------------------------------------------
const navy: Template = {
  key: 'ce-navy',
  cat: 'cert',
  name: 'নীল পাটা ও পদক',
  about: 'বাঁয়ে নীল পাটা, ফিতা ও সোনালি পদক — আধুনিক ও দাপ্তরিক',
  sizes: ['a4l'],
  pal: 'nil',
  isNew: true,
  fields: FIELDS,
  defaults: (org) => defaults(org as unknown as Values),
  draw(v, c) {
    const { W, H, s, pal } = c
    const g = gold(c)
    const { title, line } = certText(v)
    const bw = W * 0.28
    let o = rect(0, 0, W, H, '#FFFFFF')
    o += waves(bw, 0, W - bw, H, pal.b, 22, 0.06)
    o += rect(0, 0, bw, H, lin(c, [[0, pal.b], [1, pal.a]], 0, 0, 0.3, 1))
    o += waves(0, 0, bw, H, '#ffffff', 26, 0.08)
    o += rect(bw, 0, 10 * s, H, g)
    o += brandLogo(c, bw / 2, 80 * s, bw * 0.62, '#FFFFFF', 'middle')
    const mx = bw / 2
    const my = 440 * s
    o += poly([[mx - 70 * s, my], [mx - 24 * s, my], [mx - 6 * s, my + 300 * s], [mx - 44 * s, my + 262 * s], [mx - 96 * s, my + 288 * s]], '#C4161C')
    o += poly([[mx + 70 * s, my], [mx + 24 * s, my], [mx + 6 * s, my + 300 * s], [mx + 44 * s, my + 262 * s], [mx + 96 * s, my + 288 * s]], '#9F1218')
    o += seal(mx, my, 132 * s, g, 28)
    o += `<circle cx="${mx}" cy="${my}" r="${100 * s}" fill="${pal.a}"/><circle cx="${mx}" cy="${my}" r="${91 * s}" fill="none" stroke="${g}" stroke-width="${3 * s}"/>`
    o += star(mx, my - 18 * s, 32 * s, pal.acc)
    const yr = /^(\d{4})/.exec(v.date || '')?.[1]
    o += t1(yr ? bnDigits(yr) : '', mx, my + 56 * s, { size: 32 * s, color: '#FFFFFF', anchor: 'middle', weight: 700 })
    o += verifyBox(c, v, bw / 2 - 60 * s, H - 230 * s, 120 * s, '#FFFFFF', '#FFFFFF', 'below')
    const x0 = bw + 90 * s
    const cw = W - x0 - 90 * s
    o += logoImg(v.partner, W - 290 * s, 70 * s, 180 * s, 80 * s)
    o += t1('CERTIFICATE', x0, 150 * s, { size: 40 * s, color: pal.b, fam: F.display, ls: 9 * s, weight: 400 })
    o += t1(title, x0, 250 * s, { size: 84 * s, color: pal.a, weight: 700, fam: F.bnSerif, maxW: cw })
    o += rect(x0, 278 * s, 130 * s, 6 * s, g)
    o += t1('প্রদান করা হলো', x0, 350 * s, { size: 30 * s, color: '#64748b', weight: 400 })
    o += tb(plain(v.name) || ' ', x0, 366 * s, cw, 110 * s, { max: 92 * s, min: 40 * s, color: '#0f172a', fam: F.bnSerif, weight: 700, valign: 'bottom', maxLines: 1 }).svg
    o += rect(x0, 492 * s, cw * 0.75, 2 * s, '#cbd5e1')
    if (v.role && v.kind !== 'winner') o += t1(v.role, x0, 534 * s, { size: 28 * s, color: pal.b, weight: 600, maxW: cw })
    o += tb(line, x0, 570 * s, cw * 0.95, 180 * s, { max: 32 * s, min: 22 * s, color: '#334155', weight: 400, lh: 1.5, valign: 'top' }).svg
    o += signs(c, v, 880 * s, x0 + 170 * s, x0 + cw - 170 * s, '#0f172a', '#64748b', '#94a3b8', 150)
    o += t1(v.org_line, x0 + cw / 2, 1020 * s, { size: 22 * s, color: '#64748b', anchor: 'middle', maxW: cw })
    return o
  },
}

// ---- ৩ · আধুনিক কোণ --------------------------------------------------------
const modern: Template = {
  key: 'ce-modern',
  cat: 'cert',
  name: 'আধুনিক নীল-লাল কোণ',
  about: 'সাদা পাতা, কোণে নীল-লাল তির্যক — কর্মশালা ও ডে-লং ইভেন্ট',
  sizes: ['a4l'],
  pal: 'nil',
  isNew: true,
  fields: FIELDS,
  defaults: (org) => ({ ...defaults(org as unknown as Values), kind: 'training' }),
  draw(v, c) {
    const { W, H, s, pal } = c
    const red = '#C4161C'
    const { title, line } = certText(v)
    let o = rect(0, 0, W, H, '#FFFFFF')
    o += poly([[0, 0], [W * 0.34, 0], [0, H * 0.5]], pal.b)
    o += poly([[0, 0], [W * 0.22, 0], [0, H * 0.3]], pal.a)
    o += poly([[W * 0.34, 0], [W * 0.37, 0], [0, H * 0.55], [0, H * 0.5]], red)
    o += poly([[W, H], [W * 0.66, H], [W, H * 0.5]], pal.b)
    o += poly([[W, H], [W * 0.78, H], [W, H * 0.7]], pal.a)
    o += poly([[W * 0.66, H], [W * 0.63, H], [W, H * 0.45], [W, H * 0.5]], red)
    o += `<rect x="${34 * s}" y="${34 * s}" width="${W - 68 * s}" height="${H - 68 * s}" fill="none" stroke="${mix(pal.b, '#ffffff', 0.6)}" stroke-width="${2 * s}"/>`
    o += brandLogo(c, W - 110 * s, 90 * s, 240 * s, pal.b, 'end')
    if (v.partner) o += logoImg(v.partner, W - 600 * s, 80 * s, 180 * s, 80 * s)
    o += t1(title, W / 2, 330 * s, { size: 92 * s, color: pal.a, anchor: 'middle', weight: 700, fam: F.bnSerif, maxW: W * 0.58 })
    o += t1('CERTIFICATE OF ' + ({ participation: 'PARTICIPATION', training: 'COMPLETION', honor: 'HONOUR', volunteer: 'APPRECIATION', speaker: 'APPRECIATION', winner: 'ACHIEVEMENT', organizer: 'APPRECIATION' }[v.kind] ?? 'PARTICIPATION'), W / 2, 380 * s, { size: 24 * s, color: red, anchor: 'middle', fam: F.en, weight: 700, ls: 5 * s })
    o += t1('প্রদান করা হলো', W / 2, 446 * s, { size: 30 * s, color: '#64748b', anchor: 'middle', weight: 400 })
    o += nameBlock(c, v, W / 2, 458 * s, W * 0.56, '#0f172a', pal.b)
    o += tb(line, W * 0.2, 664 * s, W * 0.6, 150 * s, { max: 32 * s, min: 22 * s, color: '#334155', align: 'middle', weight: 400, lh: 1.5, valign: 'top' }).svg
    o += signs(c, v, 900 * s, W * 0.34, W * 0.62, '#0f172a', '#64748b', '#94a3b8', 140)
    o += t1(v.org_line, W * 0.48, 1030 * s, { size: 22 * s, color: '#64748b', anchor: 'middle', maxW: W * 0.3 })
    o += verifyBox(c, v, 90 * s, 810 * s, 120 * s, '#0f172a', '#FFFFFF', 'below')
    return o
  },
}

// ---- ৪ · সবুজ কৃতজ্ঞতা -----------------------------------------------------
const green: Template = {
  key: 'ce-green',
  cat: 'cert',
  name: 'সবুজ ঢেউ — কৃতজ্ঞতা',
  about: 'সবুজ-সোনালি ঢেউ, নরম রং — স্বেচ্ছাসেবক ও আয়োজক কমিটি',
  sizes: ['a4l'],
  pal: 'sobuj',
  fields: FIELDS,
  defaults: (org) => ({ ...defaults(org as unknown as Values), kind: 'volunteer' }),
  draw(v, c) {
    const { W, H, s, pal } = c
    const g = gold(c)
    const { title, line } = certText(v)
    let o = rect(0, 0, W, H, mix(pal.c, '#ffffff', 0.5))
    const wave = (y: number, amp: number, col: string, op = 1) => `<path d="M0 ${y}C${W * 0.25} ${y - amp} ${W * 0.5} ${y + amp} ${W} ${y - amp * 0.4}V${H}H0Z" fill="${col}" opacity="${op}"/>`
    o += wave(H * 0.84, 70 * s, pal.b, 0.25) + wave(H * 0.88, 50 * s, pal.b) + wave(H * 0.93, 34 * s, pal.a)
    o += `<path d="M0 ${H * 0.88 - 3 * s}C${W * 0.25} ${H * 0.88 - 53 * s} ${W * 0.5} ${H * 0.88 + 47 * s} ${W} ${H * 0.88 - 23 * s}" fill="none" stroke="${g}" stroke-width="${6 * s}"/>`
    o += `<path d="M0 ${H * 0.2}C${W * 0.25} ${H * 0.2 - 120 * s} ${W * 0.5} ${H * 0.2 + 80 * s} ${W} ${H * 0.1}V0H0Z" fill="${pal.b}" opacity=".12"/>`
    o += brandLogo(c, 100 * s, 80 * s, 240 * s, pal.a)
    o += logoImg(v.partner, W - 290 * s, 70 * s, 180 * s, 80 * s)
    o += t1(title, W / 2, 290 * s, { size: 88 * s, color: pal.a, anchor: 'middle', weight: 700, fam: F.bnSerif, maxW: W * 0.62 })
    o += `<path d="M${W / 2 - 200 * s} ${322 * s}H${W / 2 + 200 * s}" stroke="${g}" stroke-width="${4 * s}"/>`
    o += t1('আন্তরিক কৃতজ্ঞতার সঙ্গে প্রদান করা হলো', W / 2, 390 * s, { size: 30 * s, color: '#475569', anchor: 'middle', weight: 400 })
    o += nameBlock(c, v, W / 2, 402 * s, W * 0.56, pal.a, pal.b)
    o += tb(line, W * 0.21, 610 * s, W * 0.58, 140 * s, { max: 32 * s, min: 22 * s, color: '#334155', align: 'middle', weight: 400, lh: 1.5, valign: 'top' }).svg
    o += signs(c, v, 806 * s, W * 0.3, W * 0.7, '#0f172a', '#475569', pal.a, 150)
    o += t1(v.org_line, W / 2, H - 28 * s, { size: 22 * s, color: '#FFFFFF', anchor: 'middle', maxW: W * 0.5 })
    o += verifyBox(c, v, W - 200 * s, 600 * s, 110 * s, '#0f172a', '#FFFFFF', 'below')
    return o
  },
}

// ---- ৫ · কালো-সোনালি পদক (বিজয়ী) -------------------------------------------
const award: Template = {
  key: 'ce-award',
  cat: 'cert',
  name: 'কালো-সোনালি বিজয়ী',
  about: 'কালো পাতা, সোনালি পদকে স্থান (১ম/২য়/৩য়) — প্রতিযোগিতা ও পুরস্কার',
  sizes: ['a4l'],
  pal: 'sonali',
  isNew: true,
  fields: FIELDS,
  defaults: (org) => ({ ...defaults(org as unknown as Values), kind: 'winner', role: '১ম স্থান', event: 'মিহা তরুণ প্রতিবেদক প্রতিযোগিতা' }),
  draw(v, c) {
    const { W, H, s } = c
    const g = gold(c)
    const { title, line } = certText(v)
    let o = rect(0, 0, W, H, rad(c, [[0, '#2A241B'], [1, '#0A0907']], 0.5, 0.4, 0.8))
    o += waves(0, 0, W, H, '#D9B55B', 26, 0.08)
    o += `<rect x="${36 * s}" y="${36 * s}" width="${W - 72 * s}" height="${H - 72 * s}" fill="none" stroke="${g}" stroke-width="${5 * s}"/><rect x="${52 * s}" y="${52 * s}" width="${W - 104 * s}" height="${H - 104 * s}" fill="none" stroke="#D9B55B" stroke-width="${1.5 * s}"/>`
    o += brandLogo(c, W * 0.42, 90 * s, 220 * s, '#D9B55B', 'middle')
    o += logoImg(v.partner, 110 * s, 80 * s, 160 * s, 70 * s, '#FFFFFF')
    const mx = W * 0.83
    const my = 470 * s
    o += poly([[mx - 60 * s, my - 290 * s], [mx - 12 * s, my - 290 * s], [mx + 8 * s, my - 80 * s], [mx - 40 * s, my - 80 * s]], '#C4161C')
    o += poly([[mx + 60 * s, my - 290 * s], [mx + 12 * s, my - 290 * s], [mx - 8 * s, my - 80 * s], [mx + 40 * s, my - 80 * s]], '#1546B8')
    o += seal(mx, my, 150 * s, g, 32)
    o += `<circle cx="${mx}" cy="${my}" r="${114 * s}" fill="#1A1305"/><circle cx="${mx}" cy="${my}" r="${104 * s}" fill="none" stroke="${g}" stroke-width="${4 * s}"/>`
    o += tb(v.role || 'বিজয়ী', mx - 90 * s, my - 64 * s, 180 * s, 128 * s, { max: 62 * s, min: 22 * s, color: '#F3DE96', align: 'middle', valign: 'middle', weight: 700, fam: F.bnSerif, lh: 1.1 }).svg
    o += t1(title, W * 0.42, 290 * s, { size: 86 * s, color: '#F5EBD7', anchor: 'middle', weight: 700, fam: F.bnSerif, maxW: W * 0.56 })
    o += `<path d="M${W * 0.42 - 200 * s} ${322 * s}H${W * 0.42 + 200 * s}" stroke="${g}" stroke-width="${3 * s}"/>`
    o += t1('অভিনন্দনসহ প্রদান করা হলো', W * 0.42, 392 * s, { size: 30 * s, color: '#CFC3A8', anchor: 'middle', weight: 400 })
    o += tb(plain(v.name) || ' ', W * 0.12, 404 * s, W * 0.6, 110 * s, { max: 92 * s, min: 40 * s, color: '#E9CD7A', align: 'middle', valign: 'bottom', fam: F.bnSerif, weight: 700, maxLines: 1 }).svg
    o += `<line x1="${W * 0.18}" y1="${530 * s}" x2="${W * 0.66}" y2="${530 * s}" stroke="#D9B55B" stroke-width="${2 * s}"/>`
    o += tb(line, W * 0.14, 570 * s, W * 0.56, 160 * s, { max: 32 * s, min: 22 * s, color: '#E7DFCC', align: 'middle', weight: 400, lh: 1.5, valign: 'top' }).svg
    o += signs(c, v, 880 * s, W * 0.22, W * 0.58, '#F5EBD7', '#CFC3A8', '#D9B55B', 150)
    o += t1(v.org_line, W * 0.42, 1010 * s, { size: 22 * s, color: '#A89C82', anchor: 'middle', maxW: W * 0.5 })
    o += verifyBox(c, v, mx - 60 * s, 720 * s, 120 * s, '#E7DFCC', '#FFFFFF', 'below')
    return o
  },
}

export const CERTS: Template[] = [classic, navy, modern, green, award]

/** "নাম, ভূমিকা" per line (or CSV with a header row: নাম,ভূমিকা,ইমেইল) → people. */
export function parsePeople(text: string): { name: string; role: string }[] {
  const rows = String(text ?? '')
    .split(/\r?\n/)
    .map((r) => r.trim())
    .filter(Boolean)
  if (!rows.length) return []
  const split = (r: string) => (r.includes('\t') ? r.split('\t') : r.split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/)).map((x) => x.trim().replace(/^"|"$/g, ''))
  const head = split(rows[0]).map((h) => h.toLowerCase())
  const isHead = head.some((h) => ['নাম', 'name', 'ভূমিকা', 'role'].includes(h))
  const ni = isHead ? Math.max(0, head.findIndex((h) => h === 'নাম' || h === 'name')) : 0
  const ri = isHead ? head.findIndex((h) => h === 'ভূমিকা' || h === 'role' || h === 'পদবি') : 1
  const out: { name: string; role: string }[] = []
  const seen = new Set<string>()
  for (const r of rows.slice(isHead ? 1 : 0)) {
    const cells = split(r)
    const name = (cells[ni] ?? '').replace(/^\d+[.)]\s*/, '').trim()
    if (!name) continue
    const role = ri >= 0 ? (cells[ri] ?? '').trim() : ''
    const k = `${name}|${role}`
    if (seen.has(k)) continue
    seen.add(k)
    out.push({ name, role })
  }
  return out
}
