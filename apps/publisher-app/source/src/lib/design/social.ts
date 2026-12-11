/**
 * r60 — সোশ্যাল কভার ও ফিচার ইমেজ + ফলোয়ার মাইলস্টোন.
 * Covers keep everything important inside the box every device shows
 * (SIZES[..].safe); milestones turn 100000 into "১ লাখ" and use each
 * platform's colour.
 */
import type { DField, Template } from './engine'
import { F, PLATFORMS, bigNumber, bnDigits, brandLogo, brandLogoH, circlePhoto, confetti, dots, gold, lin, lines, mix, on, pIcon, photo, pill, poly, rad, rect, seal, shape, site, star, t1, tb, type DCtx, type Values } from './kit'

/** The box to lay out in: the safe area when the size has one. */
function safe(c: DCtx) {
  const s = c.size.safe
  return s ? { x: s.x, y: s.y, w: s.w, h: s.h } : { x: 0, y: 0, w: c.W, h: c.H }
}

function handles(c: DCtx, v: Values) {
  const out: { k: string; t: string }[] = []
  if (v.web !== '') out.push({ k: 'website', t: v.web || site(c) })
  if (v.fb) out.push({ k: 'facebook', t: v.fb })
  if (v.yt) out.push({ k: 'youtube', t: v.yt })
  if (v.tt) out.push({ k: 'tiktok', t: v.tt })
  if (v.wa) out.push({ k: 'whatsapp', t: v.wa })
  return out
}

function handleRow(c: DCtx, v: Values, x: number, y: number, w: number, size: number, ink: string, iconBg: string, anchor: 'start' | 'middle' = 'start') {
  const hs = handles(c, v)
  if (!hs.length) return ''
  const s = size
  const items = hs.map((h) => ({ ...h, w: s * 1.3 + Math.min(w / hs.length, s * 0.56 * h.t.length + s) }))
  const total = items.reduce((a, b) => a + b.w + s * 0.8, -s * 0.8)
  let cx = anchor === 'middle' ? x + (w - Math.min(total, w)) / 2 : x
  let o = ''
  for (const it of items) {
    o += `<circle cx="${cx + s * 0.5}" cy="${y}" r="${s * 0.62}" fill="${iconBg}"/>` + pIcon(it.k, cx + s * 0.08, y - s * 0.42, s * 0.84, it.k === 'website' ? ink === '#FFFFFF' ? '#0B2A6B' : '#FFFFFF' : PLATFORMS[it.k].color)
    o += t1(it.t, cx + s * 1.3, y + s * 0.34, { size: s * 0.82, color: ink, weight: 600, maxW: it.w - s * 1.3, fam: F.en })
    cx += it.w + s * 0.8
  }
  return o
}

const COVER_SIZES = ['fbcover', 'ytbanner', 'xheader', 'og', 'fhd']
const HANDLE_FIELDS: DField[] = [
  { key: 'web', label: 'ওয়েবসাইট', type: 'text', half: true, placeholder: 'meeha.news' },
  { key: 'fb', label: 'ফেসবুক', type: 'text', half: true, placeholder: '/meehanews' },
  { key: 'yt', label: 'ইউটিউব', type: 'text', half: true, placeholder: '@meehanews' },
  { key: 'tt', label: 'টিকটক', type: 'text', half: true },
  { key: 'wa', label: 'হোয়াটসঅ্যাপ', type: 'text', half: true },
]

const coverBrand: Template = {
  key: 'so-cover',
  cat: 'social',
  name: 'পেজ কভার — ব্র্যান্ড',
  about: 'লোগো, স্লোগান, ওয়েবসাইট ও সোশ্যাল ঠিকানা — সব ডিভাইসে দেখা যায় এমন জায়গায়',
  sizes: COVER_SIZES,
  pal: 'nil',
  isNew: true,
  fields: [
    { key: 'tagline', label: 'স্লোগান', type: 'textarea', rows: 2, mark: true },
    { key: 'sub', label: 'ছোট লেখা', type: 'text' },
    ...HANDLE_FIELDS,
    { key: 'photo', label: 'ডানের ছবি (ঐচ্ছিক)', type: 'image' },
  ],
  defaults: (org) => ({ tagline: org.tagline_bn || 'সত্যের **সন্ধানে**, প্রতিদিন', sub: 'অনুসন্ধানী ও সর্বশেষ বাংলা সংবাদ', web: org.website || 'meeha.news', fb: org.facebook ? org.facebook.replace(/^https?:\/\/(www\.)?facebook\.com/, '') : '', yt: '', tt: '', wa: '' }),
  draw(v, c) {
    const { W, H, pal } = c
    const b = safe(c)
    const k = Math.min(b.w / 1300, b.h / 420)
    let o = rect(0, 0, W, H, lin(c, [[0, pal.a], [0.6, pal.b], [1, mix(pal.b, '#ffffff', 0.15)]], 0, 0, 1, 1))
    for (let i = 0; i < 9; i++) o += `<path d="M0 ${H * (0.35 + i * 0.08)}C${W * 0.3} ${H * (0.2 + i * 0.08)} ${W * 0.6} ${H * (0.55 + i * 0.08)} ${W} ${H * (0.3 + i * 0.08)}" fill="none" stroke="#fff" stroke-opacity="${0.05 + (i % 3) * 0.02}" stroke-width="${2 * k}"/>`
    if (v.photo) {
      const px = b.x + b.w * 0.62
      o += photo(c, v.photo, px, 0, W - px, H, { focus: 'center' })
      o += rect(px, 0, (W - px) * 0.6, H, lin(c, [[0, pal.b, 1], [1, pal.b, 0]], 0, 0, 1, 0))
    }
    const tx = b.x + 30 * k
    const tw = b.w * (v.photo ? 0.58 : 0.9)
    const lw = Math.min(tw * 0.5, 360 * k)
    o += brandLogo(c, tx, b.y + 40 * k, lw, '#FFFFFF')
    const t = tb(v.tagline, tx, b.y + 60 * k + brandLogoH(lw), tw, b.h * 0.34, { max: 70 * k, min: 26 * k, color: '#FFFFFF', hi: pal.acc, valign: 'top', maxLines: 2 })
    o += t.svg + t1(v.sub, tx, t.bottom + 40 * k, { size: 28 * k, color: pal.c, weight: 400, maxW: tw })
    o += handleRow(c, v, tx, Math.min(b.y + b.h - 40 * k, t.bottom + 110 * k), tw, 30 * k, '#FFFFFF', '#FFFFFF')
    return o
  },
}

const coverPhotos: Template = {
  key: 'so-cover-photos',
  cat: 'social',
  name: 'পেজ কভার — ছবির সারি',
  about: 'তিনটি ছবি পাশাপাশি (মাঠের প্রতিবেদক, নিউজরুম, শহর), মাঝে লোগোর পাটা',
  sizes: COVER_SIZES,
  pal: 'nil',
  fields: [
    { key: 'p1', label: 'ছবি ১', type: 'image', half: true },
    { key: 'p2', label: 'ছবি ২', type: 'image', half: true },
    { key: 'p3', label: 'ছবি ৩', type: 'image', half: true },
    { key: 'tagline', label: 'স্লোগান', type: 'text' },
    ...HANDLE_FIELDS.slice(0, 3),
  ],
  defaults: (org) => ({ tagline: org.tagline_bn || 'অনুসন্ধানী ও সর্বশেষ বাংলা সংবাদ', web: org.website || 'meeha.news', fb: '', yt: '' }),
  draw(v, c) {
    const { W, H, pal } = c
    const b = safe(c)
    const k = Math.min(b.w / 1300, b.h / 420)
    let o = rect(0, 0, W, H, pal.a)
    const ps = [v.p1, v.p2, v.p3]
    const cw = W / 3
    ps.forEach((p, i) => {
      const x = i * cw
      o += photo(c, p, x - (i ? 40 * k : 0), 0, cw + 80 * k, H, { clipSvg: `<path d="M${x + (i ? 40 * k : 0)} 0H${x + cw + 40 * k}L${x + cw - 40 * k} ${H}H${x - (i ? 40 * k : 0)}Z"/>`, bg: mix(pal.b, '#000', 0.25 + i * 0.1) })
    })
    o += rect(0, 0, W, H, lin(c, [[0, '#000', 0.1], [1, '#000', 0.55]], 0, 0, 0, 1))
    const bh = Math.min(b.h * 0.5, 210 * k)
    const by = b.y + b.h - bh - 10 * k
    o += `<rect x="${b.x + 20 * k}" y="${by}" width="${b.w - 40 * k}" height="${bh}" rx="${24 * k}" fill="${pal.b}" opacity=".94"/>`
    const lw = Math.min(300 * k, (bh - 40 * k) * 4)
    o += brandLogo(c, b.x + 60 * k, by + (bh - brandLogoH(lw)) / 2, lw, '#FFFFFF')
    o += rect(b.x + 90 * k + lw, by + 30 * k, 3 * k, bh - 60 * k, pal.acc)
    o += tb(v.tagline, b.x + 120 * k + lw, by + 24 * k, b.w - lw - 180 * k, bh * 0.5, { max: 40 * k, min: 20 * k, color: '#FFFFFF', valign: 'middle', maxLines: 2 }).svg
    o += handleRow(c, v, b.x + 120 * k + lw, by + bh * 0.74, b.w - lw - 180 * k, 22 * k, '#FFFFFF', '#FFFFFF')
    return o
  },
}

const feature: Template = {
  key: 'so-feature',
  cat: 'social',
  name: 'ফিচার ইমেজ — খবরের',
  about: 'ওয়েবসাইটের ফিচার ছবি ও লিংক প্রিভিউ: বিভাগ, শিরোনাম, ছবি, লোগো',
  sizes: ['og', 'sq', 'pt', 'yt', 'story'],
  pal: 'nil',
  isNew: true,
  fields: [
    { key: 'cat', label: 'বিভাগ', type: 'text', half: true },
    { key: 'style', label: 'ধরন', type: 'select', half: true, options: [{ value: 'split', label: 'ছবি পাশে' }, { value: 'full', label: 'পুরো ছবিতে' }, { value: 'card', label: 'সাদা কার্ড' }] },
    { key: 'title', label: 'শিরোনাম', type: 'textarea', rows: 2, mark: true },
    { key: 'photo', label: 'ছবি', type: 'image' },
    { key: 'focus', label: 'ছবির কোন অংশ', type: 'select', half: true, options: [{ value: 'top', label: 'ওপর' }, { value: 'center', label: 'মাঝ' }, { value: 'bottom', label: 'নিচ' }] },
  ],
  defaults: () => ({ cat: 'বিশেষ প্রতিবেদন', style: 'split', title: 'উপকূলে **লবণাক্ততা** বাড়ছে, বদলে যাচ্ছে চাষাবাদ', focus: 'center' }),
  draw(v, c) {
    const { W, H, s, pal } = c
    const S = shape(W, H)
    let o = ''
    if (v.style === 'full') {
      o += photo(c, v.photo, 0, 0, W, H, { focus: v.focus, bg: mix(pal.a, '#000', 0.3) })
      o += rect(0, 0, W, H, lin(c, [[0, '#000', 0.05], [0.45, '#000', 0.2], [1, pal.a, 0.95]], 0, 0, 0, 1))
      o += pill(v.cat, 50 * s, H * 0.52, { size: 30 * s, bg: pal.acc, ink: pal.accInk, r: 6 * s }).svg
      o += tb(v.title, 50 * s, H * 0.52 + 70 * s, W - 100 * s, H * 0.48 - 150 * s, { max: 88 * s, min: 30 * s, color: '#FFFFFF', hi: pal.acc, valign: 'top', maxLines: 4, shadow: true }).svg
      o += brandLogo(c, 50 * s, H - 70 * s, 150 * s, '#FFFFFF')
      o += rect(0, H - 10 * s, W, 10 * s, pal.acc)
      return o
    }
    if (v.style === 'card') {
      o += photo(c, v.photo, 0, 0, W, H, { focus: v.focus, bg: mix(pal.a, '#000', 0.3) })
      const cw = S.land ? W * 0.56 : W - 100 * s
      const ch = S.land ? H - 100 * s : H * 0.46
      const cx = S.land ? 50 * s : 50 * s
      const cy = S.land ? 50 * s : H - ch - 50 * s
      o += `<rect x="${cx}" y="${cy}" width="${cw}" height="${ch}" rx="${20 * s}" fill="#FFFFFF"/>` + rect(cx, cy, 14 * s, ch, pal.b)
      o += t1(v.cat, cx + 50 * s, cy + 70 * s, { size: 30 * s, color: pal.b, weight: 700, maxW: cw - 100 * s })
      o += tb(v.title, cx + 50 * s, cy + 100 * s, cw - 100 * s, ch - 190 * s, { max: 80 * s, min: 28 * s, color: '#0f172a', hi: '#0f172a', hiBg: mix(pal.acc, '#ffffff', 0.35), hiInk: '#0f172a', valign: 'middle', maxLines: 5 }).svg
      o += brandLogo(c, cx + 50 * s, cy + ch - 70 * s, 150 * s, pal.b)
      return o
    }
    if (S.land) {
      o += rect(0, 0, W, H, pal.a)
      o += photo(c, v.photo, W * 0.48, 0, W * 0.52, H, { focus: v.focus, clipSvg: `<path d="M${W * 0.52} 0H${W}V${H}H${W * 0.46}Z"/>` })
      o += poly([[W * 0.5, 0], [W * 0.53, 0], [W * 0.47, H], [W * 0.44, H]], pal.acc)
      o += pill(v.cat, 50 * s, 60 * s, { size: 28 * s, bg: pal.acc, ink: pal.accInk, r: 6 * s }).svg
      o += tb(v.title, 50 * s, 140 * s, W * 0.42, H - 260 * s, { max: 76 * s, min: 28 * s, color: '#FFFFFF', hi: pal.acc, valign: 'middle', maxLines: 5 }).svg
      o += brandLogo(c, 50 * s, H - 90 * s, 160 * s, '#FFFFFF')
    } else {
      o += rect(0, 0, W, H, pal.a)
      const ph = H * 0.55
      o += photo(c, v.photo, 0, 0, W, ph, { focus: v.focus })
      o += rect(0, ph - 8 * s, W, 8 * s, pal.acc)
      o += pill(v.cat, 50 * s, ph + 40 * s, { size: 30 * s, bg: pal.acc, ink: pal.accInk, r: 6 * s }).svg
      o += tb(v.title, 50 * s, ph + 120 * s, W - 100 * s, H - ph - 230 * s, { max: 80 * s, min: 30 * s, color: '#FFFFFF', hi: pal.acc, valign: 'top', maxLines: 4 }).svg
      o += brandLogo(c, 50 * s, H - 90 * s, 160 * s, '#FFFFFF')
      o += brandLogo(c, W - 40 * s, 40 * s, 150 * s, '#FFFFFF', 'end')
    }
    return o
  },
}

// ---------------------------------------------------------------------------
// ফলোয়ার মাইলস্টোন
// ---------------------------------------------------------------------------

const MS_SIZES = ['sq', 'pt', 'story', 'og', 'fbcover']
const PLATFORM_OPTS = Object.entries(PLATFORMS).map(([value, p]) => ({ value, label: p.label }))
const MS_FIELDS: DField[] = [
  { key: 'platform', label: 'প্ল্যাটফর্ম', type: 'select', half: true, options: PLATFORM_OPTS },
  { key: 'count', label: 'সংখ্যা', type: 'text', half: true, placeholder: '100000 বা ১ লাখ', help: 'ইংরেজি বা বাংলা অঙ্কে সংখ্যা দিলে নিজে থেকে “১ লাখ”, “১০ হাজার” লেখা হয়।' },
  { key: 'numstyle', label: 'সংখ্যা লেখার ধরন', type: 'select', half: true, options: [{ value: 'bn', label: '১ লাখ / ১০ হাজার' }, { value: 'k', label: '১০০K / ১M' }] },
  { key: 'unit', label: 'কী (খালি = প্ল্যাটফর্ম অনুযায়ী)', type: 'text', half: true, placeholder: 'ফলোয়ার / সাবস্ক্রাইবার' },
  { key: 'title', label: 'বড় লেখা', type: 'textarea', rows: 2, mark: true },
  { key: 'msg', label: 'ধন্যবাদের বার্তা', type: 'textarea', rows: 2 },
  { key: 'handle', label: 'পেজ/চ্যানেলের নাম', type: 'text', half: true },
  { key: 'photo', label: 'ছবি (দল / লোগো)', type: 'image', half: true },
]
const msDefaults = (title: string) => (org: { name_bn?: string }): Values => ({ platform: 'facebook', count: '100000', numstyle: 'bn', unit: '', title, msg: 'আপনাদের ভালোবাসা আর আস্থায় এতদূর। সঙ্গে থাকুন, সত্যের সঙ্গে থাকুন।', handle: org.name_bn || 'মিহা নিউজ' })

function msNum(v: Values) {
  const n = bigNumber(v.count, v.numstyle === 'k' ? 'k' : 'bn')
  const parts = n.split(' ')
  return { big: parts[0], word: parts.slice(1).join(' '), whole: n }
}

function msUnit(v: Values) {
  return v.unit || PLATFORMS[v.platform]?.unit || 'ফলোয়ার'
}

const msConfetti: Template = {
  key: 'ms-confetti',
  cat: 'milestone',
  name: 'কনফেটি উৎসব',
  about: 'প্ল্যাটফর্মের রঙে বিশাল সংখ্যা, চারপাশে কনফেটি',
  sizes: MS_SIZES,
  isNew: true,
  fields: MS_FIELDS,
  defaults: msDefaults('আমরা এখন'),
  draw(v, c) {
    const { W, H, s } = c
    const P = PLATFORMS[v.platform] ?? PLATFORMS.facebook
    const S = shape(W, H)
    const b = safe(c)
    const k = c.size.safe ? Math.min(b.w / 1300, b.h / 420) * 1.6 : s
    let o = rect(0, 0, W, H, lin(c, [[0, P.color], [1, P.color2]], 0, 0, 1, 1))
    o += rect(0, 0, W, H, rad(c, [[0, '#ffffff', 0.25], [1, '#ffffff', 0]], 0.5, 0.42, 0.6))
    o += confetti(0, 0, W, H, S.tall ? 90 : 70, ['#FFC20E', '#FFFFFF', '#F43F5E', '#22C55E', '#38BDF8'], 18 * k, 9)
    const n = msNum(v)
    const cx = b.x + b.w / 2
    if (S.wide && !c.size.safe) {
      // og: number left, words right
      o += `<circle cx="${W * 0.3}" cy="${H / 2}" r="${H * 0.36}" fill="#FFFFFF"/>` + pIcon(v.platform, W * 0.3 - H * 0.1, H * 0.12, H * 0.2, P.color)
      o += t1(n.big, W * 0.3, H * 0.62, { size: H * 0.2, color: P.color2, anchor: 'middle', weight: 700, maxW: H * 0.6 }) + t1(n.word, W * 0.3, H * 0.74, { size: H * 0.07, color: P.color2, anchor: 'middle', weight: 700 })
      o += t1(v.title, W * 0.56, H * 0.3, { size: 44 * s, color: '#FFFFFF', weight: 600, maxW: W * 0.4 })
      o += t1(`${n.whole} ${msUnit(v)}`, W * 0.56, H * 0.46, { size: 64 * s, color: '#FFFFFF', weight: 700, maxW: W * 0.4 })
      o += tb(v.msg, W * 0.56, H * 0.52, W * 0.4, H * 0.28, { max: 30 * s, min: 18 * s, color: '#FFFFFF', weight: 400, valign: 'top', lh: 1.4 }).svg
      o += brandLogo(c, W * 0.56, H - 90 * s, 160 * s, '#FFFFFF')
      return o
    }
    if (c.size.safe) {
      const r = b.h * 0.4
      o += `<circle cx="${b.x + r + 30 * k}" cy="${b.y + b.h / 2}" r="${r}" fill="#FFFFFF"/>` + pIcon(v.platform, b.x + r + 30 * k - r * 0.5, b.y + b.h / 2 - r * 0.5, r, P.color)
      const tx = b.x + r * 2 + 70 * k
      o += t1(v.title, tx, b.y + b.h * 0.3, { size: 34 * k * 0.8, color: '#FFFFFF', weight: 600, maxW: b.w - tx + b.x })
      o += t1(`${n.whole} ${msUnit(v)}`, tx, b.y + b.h * 0.62, { size: 90 * k * 0.8, color: '#FFFFFF', weight: 700, maxW: b.w - tx + b.x - 20 * k })
      o += t1('ধন্যবাদ!', tx, b.y + b.h * 0.86, { size: 40 * k * 0.8, color: '#FFC20E', weight: 700 })
      return o
    }
    let y = 90 * s
    o += brandLogo(c, cx, y, 220 * s, '#FFFFFF', 'middle')
    y += brandLogoH(220 * s) + 70 * s
    o += t1(v.title, cx, y + 50 * s, { size: 56 * s, color: '#FFFFFF', anchor: 'middle', weight: 600, maxW: W - 120 * s })
    const r = Math.min(W * 0.34, H * (S.tall ? 0.2 : S.square ? 0.18 : 0.22))
    const cy = y + 90 * s + r
    o += `<circle cx="${cx}" cy="${cy}" r="${r + 18 * s}" fill="#FFFFFF" opacity=".25"/><circle cx="${cx}" cy="${cy}" r="${r}" fill="#FFFFFF"/>`
    o += pIcon(v.platform, cx - r * 0.2, cy - r * 0.78, r * 0.4, P.color)
    o += t1(n.big, cx, cy + r * 0.34, { size: r * 0.72, color: P.color2, anchor: 'middle', weight: 700, maxW: r * 1.7 })
    o += t1(n.word, cx, cy + r * 0.66, { size: r * 0.2, color: P.color2, anchor: 'middle', weight: 700 })
    y = cy + r + 90 * s
    o += pill(msUnit(v), cx, y, { size: 40 * s, bg: '#FFC20E', ink: '#1B1400', anchor: 'middle', r: 40 * s }).svg
    y += 120 * s
    o += tb(v.msg, 80 * s, y, W - 160 * s, H - y - 120 * s, { max: 38 * s, min: 22 * s, color: '#FFFFFF', weight: 400, align: 'middle', valign: 'top', lh: 1.45 }).svg
    o += t1(v.handle, cx, H - 70 * s, { size: 30 * s, color: '#FFFFFF', anchor: 'middle', opacity: 0.85, maxW: W - 120 * s })
    return o
  },
}

const msGold: Template = {
  key: 'ms-gold',
  cat: 'milestone',
  name: 'সোনালি ফলক',
  about: 'কালো-সোনালি ফলক ও পদক — বড় মাইলফলকের (১০ লাখ+) জন্য',
  sizes: MS_SIZES,
  pal: 'sonali',
  fields: MS_FIELDS,
  defaults: (org) => ({ ...msDefaults('অর্জন')(org), count: '1000000' }),
  draw(v, c) {
    const { W, H, s } = c
    const g = gold(c)
    const S = shape(W, H)
    const n = msNum(v)
    let o = rect(0, 0, W, H, rad(c, [[0, '#2A241B'], [1, '#050403']], 0.5, 0.35, 0.85))
    for (let i = 0; i < 16; i++) o += star(W * ((i * 0.173 + 0.05) % 1), H * ((i * 0.311 + 0.03) % 1), (3 + (i % 3) * 3) * s, '#F6E7AD')
    if (S.land) {
      const r = H * 0.3
      o += seal(W * 0.25, H / 2, r * 1.15, g, 36) + `<circle cx="${W * 0.25}" cy="${H / 2}" r="${r}" fill="#1A1305"/>` + pIcon(v.platform, W * 0.25 - r * 0.45, H / 2 - r * 0.45, r * 0.9, '#E9CD7A')
      const tx = W * 0.48
      o += t1(v.title, tx, H * 0.28, { size: 40 * s, color: '#CFC3A8', weight: 600, maxW: W * 0.48 })
      o += t1(n.whole, tx, H * 0.5, { size: 110 * s, color: '#E9CD7A', weight: 700, fam: F.bnSerif, maxW: W * 0.48 })
      o += t1(`${PLATFORMS[v.platform]?.label ?? ''} ${msUnit(v)}`, tx, H * 0.62, { size: 40 * s, color: '#F5EBD7', weight: 600, maxW: W * 0.48 })
      o += brandLogo(c, tx, H * 0.74, 170 * s, '#D9B55B')
      return o
    }
    const cx = W / 2
    o += `<rect x="${60 * s}" y="${60 * s}" width="${W - 120 * s}" height="${H - 120 * s}" fill="none" stroke="${g}" stroke-width="${6 * s}"/>`
    o += brandLogo(c, cx, 110 * s, 200 * s, '#D9B55B', 'middle')
    const r = Math.min(W * 0.22, H * 0.15)
    const cy = H * 0.34
    o += seal(cx, cy, r * 1.18, g, 36) + `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#1A1305"/><circle cx="${cx}" cy="${cy}" r="${r * 0.92}" fill="none" stroke="${g}" stroke-width="${3 * s}"/>` + pIcon(v.platform, cx - r * 0.45, cy - r * 0.45, r * 0.9, '#E9CD7A')
    o += t1(v.title, cx, cy + r + 90 * s, { size: 44 * s, color: '#CFC3A8', anchor: 'middle', weight: 600 })
    o += t1(n.whole, cx, cy + r + 230 * s, { size: 150 * s, color: '#E9CD7A', anchor: 'middle', weight: 700, fam: F.bnSerif, maxW: W - 160 * s })
    o += t1(`${PLATFORMS[v.platform]?.label ?? ''} ${msUnit(v)}`, cx, cy + r + 300 * s, { size: 42 * s, color: '#F5EBD7', anchor: 'middle', weight: 600, maxW: W - 160 * s })
    o += tb(v.msg, 110 * s, cy + r + 350 * s, W - 220 * s, H - cy - r - 470 * s, { max: 34 * s, min: 20 * s, color: '#CFC3A8', weight: 400, align: 'middle', valign: 'top', lh: 1.45 }).svg
    o += t1(v.handle, cx, H - 100 * s, { size: 30 * s, color: '#A89C82', anchor: 'middle', maxW: W - 160 * s })
    return o
  },
}

const msPhoto: Template = {
  key: 'ms-team',
  cat: 'milestone',
  name: 'দলের ছবি ও ফিতা',
  about: 'নিউজরুম বা প্রতিনিধিদের ছবি, ওপরে সংখ্যার ফিতা — “আপনারাই আমাদের শক্তি”',
  sizes: MS_SIZES,
  pal: 'nil',
  fields: MS_FIELDS,
  defaults: (org) => ({ ...msDefaults('আপনারাই আমাদের **শক্তি**')(org), platform: 'youtube', count: '50000' }),
  draw(v, c) {
    const { W, H, s, pal } = c
    const P = PLATFORMS[v.platform] ?? PLATFORMS.facebook
    const S = shape(W, H)
    const n = msNum(v)
    let o = photo(c, v.photo, 0, 0, W, H, { bg: mix(pal.a, '#000', 0.2) })
    o += rect(0, 0, W, H, lin(c, [[0, '#000', 0.1], [0.5, pal.a, 0.35], [1, pal.a, 0.95]], 0, 0, 0, 1))
    const ry = S.land ? H * 0.2 : H * 0.42
    const rh = (S.land ? 190 : 230) * s
    o += poly([[0, ry], [W, ry - 60 * s], [W, ry - 60 * s + rh], [0, ry + rh]], P.color)
    o += pIcon(v.platform, 60 * s, ry + rh * 0.2, rh * 0.55, '#FFFFFF')
    o += t1(n.whole, 60 * s + rh * 0.75, ry + rh * 0.62, { size: rh * 0.5, color: '#FFFFFF', weight: 700, maxW: W * 0.62 })
    o += t1(msUnit(v), W - 60 * s, ry + rh * 0.45, { size: rh * 0.2, color: '#FFFFFF', anchor: 'end', weight: 600 })
    const ty = ry + rh + 50 * s
    const t = tb(v.title, 60 * s, ty, W - 120 * s, (H - ty) * 0.4, { max: 80 * s, min: 30 * s, color: '#FFFFFF', hi: pal.acc, valign: 'top', maxLines: 2 })
    o += t.svg + tb(v.msg, 60 * s, t.bottom + 20 * s, W - 120 * s, H - t.bottom - 140 * s, { max: 34 * s, min: 20 * s, color: '#E2E8F0', weight: 400, valign: 'top', lh: 1.4 }).svg
    o += brandLogo(c, 60 * s, H - 90 * s, 170 * s, '#FFFFFF') + t1(v.handle, W - 60 * s, H - 60 * s, { size: 28 * s, color: '#FFFFFF', anchor: 'end', maxW: W * 0.5 })
    return o
  },
}

const msTotal: Template = {
  key: 'ms-total',
  cat: 'milestone',
  name: 'সব প্ল্যাটফর্ম মিলিয়ে',
  about: 'মোট পাঠক-দর্শক আর প্রতিটি প্ল্যাটফর্মের সংখ্যা এক কার্ডে',
  sizes: ['sq', 'pt', 'story'],
  pal: 'nil',
  isNew: true,
  fields: [
    { key: 'title', label: 'বড় লেখা', type: 'textarea', rows: 2, mark: true },
    { key: 'total', label: 'মোট (খালি = যোগফল)', type: 'text', half: true },
    { key: 'numstyle', label: 'সংখ্যা লেখার ধরন', type: 'select', half: true, options: [{ value: 'bn', label: '১ লাখ / ১০ হাজার' }, { value: 'k', label: '১০০K / ১M' }] },
    { key: 'rows', label: 'প্রতি লাইনে: প্ল্যাটফর্ম | সংখ্যা', type: 'textarea', rows: 5, help: 'প্ল্যাটফর্ম: facebook, youtube, tiktok, instagram, x, whatsapp, website, telegram, linkedin' },
    { key: 'msg', label: 'বার্তা', type: 'text' },
  ],
  defaults: () => ({ title: 'এক পরিবারে **আমরা**', total: '', numstyle: 'bn', rows: 'facebook | 250000\nyoutube | 80000\ntiktok | 120000\nwebsite | 300000', msg: 'সবাইকে ধন্যবাদ — সঙ্গে থাকুন মিহা নিউজের' }),
  draw(v, c) {
    const { W, H, s, pal } = c
    const rows = lines(v.rows)
      .map((l) => l.split('|').map((x) => x.trim()))
      .filter((r) => r[0])
      .slice(0, 6)
    const sum = rows.reduce((a, r) => a + (Number(String(r[1] ?? '').replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d))).replace(/[,\s]/g, '')) || 0), 0)
    const total = v.total || String(sum)
    let o = rect(0, 0, W, H, lin(c, [[0, pal.a], [1, pal.b]], 0, 0, 0.4, 1))
    o += dots(0, 0, W, H * 0.4, 40 * s, 2.5 * s, 'rgba(255,255,255,.1)')
    o += brandLogo(c, W / 2, 70 * s, 220 * s, '#FFFFFF', 'middle')
    const t = tb(v.title, 60 * s, 180 * s, W - 120 * s, 150 * s, { max: 64 * s, min: 30 * s, color: '#FFFFFF', hi: pal.acc, align: 'middle', valign: 'top', maxLines: 2 })
    o += t.svg
    o += t1(bigNumber(total, v.numstyle === 'k' ? 'k' : 'bn') + '+', W / 2, t.bottom + 150 * s, { size: 140 * s, color: pal.acc, anchor: 'middle', weight: 700, maxW: W - 120 * s })
    const top0 = t.bottom + 210 * s
    const avail = H - top0 - 150 * s
    const rh = Math.min((H > W * 1.4 ? 170 : H > W * 1.1 ? 140 : 120) * s, avail / Math.max(1, rows.length))
    const top = top0 + Math.max(0, avail - rh * rows.length) * 0.35
    rows.forEach(([p, num], i) => {
      const y = top + i * rh
      const P = PLATFORMS[p.toLowerCase()] ?? PLATFORMS.website
      o += `<rect x="${80 * s}" y="${y}" width="${W - 160 * s}" height="${rh - 16 * s}" rx="${(rh - 16 * s) / 2}" fill="#FFFFFF"/>`
      o += `<circle cx="${80 * s + (rh - 16 * s) / 2}" cy="${y + (rh - 16 * s) / 2}" r="${(rh - 16 * s) / 2 - 8 * s}" fill="${P.color}"/>` + pIcon(p.toLowerCase(), 80 * s + (rh - 16 * s) / 2 - rh * 0.22, y + (rh - 16 * s) / 2 - rh * 0.22, rh * 0.44, '#FFFFFF')
      o += t1(P.label, 80 * s + rh + 10 * s, y + rh * 0.54, { size: rh * 0.3, color: '#0f172a', weight: 600, maxW: W * 0.4 })
      o += t1(bigNumber(num ?? '', v.numstyle === 'k' ? 'k' : 'bn'), W - 120 * s, y + rh * 0.56, { size: rh * 0.36, color: pal.b, anchor: 'end', weight: 700 })
    })
    o += t1(v.msg, W / 2, H - 70 * s, { size: 30 * s, color: '#FFFFFF', anchor: 'middle', weight: 400, maxW: W - 120 * s })
    return o
  },
}

const msThanks: Template = {
  key: 'ms-ring',
  cat: 'milestone',
  name: 'আইকনের রিং ও তারা',
  about: 'মিহার নীলে প্ল্যাটফর্মের আইকন ঘিরে রিং আর তারা — পরিষ্কার ও শান্ত',
  sizes: MS_SIZES,
  pal: 'nil',
  fields: MS_FIELDS,
  defaults: (org) => ({ ...msDefaults('ধন্যবাদ')(org), platform: 'tiktok', count: '10000' }),
  draw(v, c) {
    const { W, H, s, pal } = c
    const P = PLATFORMS[v.platform] ?? PLATFORMS.facebook
    const S = shape(W, H)
    const n = msNum(v)
    let o = rect(0, 0, W, H, '#FFFFFF')
    o += rect(0, 0, W, H, rad(c, [[0, pal.c], [1, '#FFFFFF']], 0.5, 0.3, 0.8))
    const cx = S.land ? W * 0.3 : W / 2
    const cy = S.land ? H / 2 : H * (S.tall ? 0.3 : 0.36)
    const r = S.land ? H * 0.26 : Math.min(W * 0.2, H * (S.tall ? 0.14 : 0.11))
    for (let i = 0; i < 4; i++) o += `<circle cx="${cx}" cy="${cy}" r="${r * (1.25 + i * 0.28)}" fill="none" stroke="${pal.b}" stroke-opacity="${0.35 - i * 0.07}" stroke-width="${4 * s}" stroke-dasharray="${i % 2 ? `${10 * s} ${10 * s}` : 'none'}"/>`
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2
      o += star(cx + Math.cos(a) * r * 1.9, cy + Math.sin(a) * r * 1.9, (8 + (i % 3) * 5) * s, i % 2 ? pal.acc : pal.b)
    }
    o += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${P.color}"/>` + pIcon(v.platform, cx - r * 0.55, cy - r * 0.55, r * 1.1, '#FFFFFF')
    if (S.land) {
      const tx = W * 0.56
      o += t1(v.title, tx, H * 0.3, { size: 50 * s, color: pal.b, weight: 700 })
      o += t1(n.whole, tx, H * 0.52, { size: 120 * s, color: pal.a, weight: 700, maxW: W * 0.4 })
      o += t1(msUnit(v), tx, H * 0.64, { size: 40 * s, color: '#475569', weight: 600 })
      o += brandLogo(c, tx, H * 0.74, 170 * s, pal.b)
      return o
    }
    let y = cy + r * 2.3
    o += t1(v.title, W / 2, y, { size: 60 * s, color: pal.b, anchor: 'middle', weight: 700 })
    y += 160 * s
    o += t1(n.whole, W / 2, y, { size: 150 * s, color: pal.a, anchor: 'middle', weight: 700, maxW: W - 120 * s })
    y += 70 * s
    o += t1(`${P.label} ${msUnit(v)}`, W / 2, y, { size: 42 * s, color: '#475569', anchor: 'middle', weight: 600 })
    o += tb(v.msg, 90 * s, y + 40 * s, W - 180 * s, H - y - 170 * s, { max: 34 * s, min: 20 * s, color: '#334155', weight: 400, align: 'middle', valign: 'top', lh: 1.45 }).svg
    o += brandLogo(c, W / 2, H - 110 * s, 190 * s, pal.b, 'middle')
    return o
  },
}

export const SOCIAL_TEMPLATES: Template[] = [coverBrand, coverPhotos, feature]
export const MILESTONES: Template[] = [msConfetti, msGold, msPhoto, msThanks, msTotal]
void on
void circlePhoto
void bnDigits
