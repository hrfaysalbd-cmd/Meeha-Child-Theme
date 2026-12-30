/**
 * r71 — নানা স্টাইলের ডিজাইন (Hafiz: "২০ টি প্রি-মেইড টেমপ্লেট করুন বিভিন্ন স্টাইলের"):
 * twenty ready designs, each in a manner of its own: magazine, newspaper,
 * Swiss, glass, brutalist, riso, retro, collage, ticket, chat, photo wall,
 * timeline, versus, bars, ring, rickshaw art, alpona, note, receipt, neon.
 */
import type { DField, Template } from './engine'
import { F, bnDigits, brandLogo, brandLogoH, circlePhoto, dots, enDigits, lin, lines, mix, photo, pill, poly, rad, rect, shape, site, t1, tb, tw, type DCtx, type Values } from './kit'
import { bnDate } from '../../brand/util'

const SZ = ['pt', 'sq', 'story', 'og', 'yt']
interface Box {
  x: number
  y: number
  w: number
  h: number
}

const f = (key: string, label: string, o: Partial<DField> = {}): DField => ({ key, label, type: 'text', ...o })
const TITLE = f('title', 'শিরোনাম', { type: 'textarea', rows: 2, mark: true, help: 'রঙিন করতে শব্দটি ** ** এর ভেতরে রাখুন।' })
const TEXT = f('text', 'ছোট বর্ণনা', { type: 'textarea', rows: 3 })
const PHOTO = f('photo', 'ছবি', { type: 'image' })
const KICKER = f('kicker', 'ওপরের ছোট লেখা', { half: true })
const SOURCE = f('source', 'সূত্র')
const rows = (label: string, n = 5) => f('rows', label, { type: 'textarea', rows: n })
const FOCUS = f('focus', 'ছবির কোন অংশ', { type: 'select', half: true, options: [{ value: 'center', label: 'মাঝ' }, { value: 'top', label: 'ওপর (মুখ)' }, { value: 'bottom', label: 'নিচ' }] })

const rr = (b: Box, r: number, fill: string, extra = '') => `<rect x="${b.x.toFixed(1)}" y="${b.y.toFixed(1)}" width="${b.w.toFixed(1)}" height="${b.h.toFixed(1)}" rx="${r.toFixed(1)}" fill="${fill}"${extra ? ` ${extra}` : ''}/>`
const disc = (cx: number, cy: number, r: number, fill: string, extra = '') => `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${r.toFixed(1)}" fill="${fill}"${extra ? ` ${extra}` : ''}/>`
const line = (x1: number, y1: number, x2: number, y2: number, col: string, w: number, extra = '') => `<path d="M${x1.toFixed(1)} ${y1.toFixed(1)}L${x2.toFixed(1)} ${y2.toFixed(1)}" stroke="${col}" stroke-width="${w.toFixed(1)}" fill="none"${extra ? ` ${extra}` : ''}/>`
const turn = (deg: number, x: number, y: number, svg: string) => `<g transform="rotate(${deg} ${x.toFixed(1)} ${y.toFixed(1)})">${svg}</g>`
const pairs = (v: string | undefined, n: number) => lines(v).slice(0, n).map((l) => {
  const p = l.split('|').map((x) => x.trim())
  return [p[0] ?? '', p.slice(1).join(' | ')] as [string, string]
})
const num = (t: string) => Number((enDigits(t).replace(/,/g, '').match(/-?\d+(\.\d+)?/) ?? ['0'])[0]) || 0
const dl = (d: string | undefined) => (/^\d{4}-\d{2}-\d{2}/.test(d || '') ? bnDate(d) : d || '')

/** A soft shadow for papers, cards and tapes. */
function shade(c: DCtx, blur = 16, dy = 10, op = 0.35) {
  const id = c.id('sh')
  c.def(`<filter id="${id}" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="${(dy * c.s).toFixed(1)}" stdDeviation="${(blur * c.s).toFixed(1)}" flood-color="#000" flood-opacity="${op}"/></filter>`)
  return `filter="url(#${id})"`
}
function blurry(c: DCtx, k: number) {
  const id = c.id('bl')
  c.def(`<filter id="${id}" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="${(k * c.s).toFixed(1)}"/></filter>`)
  return `filter="url(#${id})"`
}
const MONO = '.33 .56 .11 0 0 .33 .56 .11 0 0 .33 .56 .11 0 0 0 0 0 1 0'
function grey(c: DCtx) {
  const id = c.id('gr')
  c.def(`<filter id="${id}" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="${MONO}"/></filter>`)
  return `url(#${id})`
}
/** The photo, or a quiet drawn landscape until one is given. */
function pic(c: DCtx, src: string | undefined, b: Box, o: { focus?: string; clip?: string; filter?: string } = {}) {
  if (src) return photo(c, src, b.x, b.y, b.w, b.h, { focus: o.focus, clipSvg: o.clip, filter: o.filter })
  const { pal } = c
  const id = c.id('cl')
  c.def(`<clipPath id="${id}">${o.clip ?? `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}"/>`}</clipPath>`)
  const q = Math.min(b.w, b.h)
  const y = (k: number) => (b.y + b.h * k).toFixed(1)
  const x = (k: number) => (b.x + b.w * k).toFixed(1)
  const sky = lin(c, [[0, mix(pal.b, '#ffffff', 0.35)], [0.65, mix(pal.acc, '#ffffff', 0.55)]], 0, 0, 0, 1)
  return `<g clip-path="url(#${id})">${rect(b.x, b.y, b.w, b.h, sky)}${disc(b.x + b.w * 0.7, b.y + b.h * 0.34, q * 0.11, '#FFFFFF', 'opacity=".85"')}<path d="M${x(0)} ${y(0.62)}C${x(0.2)} ${y(0.42)} ${x(0.36)} ${y(0.44)} ${x(0.52)} ${y(0.58)}S${x(0.82)} ${y(0.44)} ${x(1)} ${y(0.56)}V${y(1)}H${x(0)}Z" fill="${mix(pal.b, '#ffffff', 0.2)}"/><path d="M${x(0)} ${y(0.76)}C${x(0.3)} ${y(0.6)} ${x(0.6)} ${y(0.86)} ${x(1)} ${y(0.68)}V${y(1)}H${x(0)}Z" fill="${mix(pal.a, pal.b, 0.4)}"/>${b.h > 150 * c.s ? pill('ছবি দিন', b.x + b.w / 2, b.y + b.h * 0.12, { size: Math.max(16, q * 0.045), bg: 'rgba(0,0,0,.35)', ink: '#FFFFFF', anchor: 'middle' }).svg : ''}</g>`
}
/** Logo on one side, address on the other. */
function foot(c: DCtx, col: string, o: { y?: number; w?: number; site?: string } = {}) {
  const { W, H, s } = c
  const w = o.w ?? 170 * s
  const h = brandLogoH(w)
  const cy = o.y ?? H - 62 * s
  return brandLogo(c, 60 * s, cy - h / 2, w, col) + t1(site(c), W - 60 * s, cy + 9 * s, { size: 26 * s, color: o.site ?? col, anchor: 'end', weight: 700, fam: F.en })
}
/** Stories are half as tall again: pictures take the extra room. */
const isStory = (c: DCtx) => c.H / c.W > 1.5
const today = () => bnDate(new Date().toISOString().slice(0, 10))
const make = (key: string, name: string, about: string, pal: string, fields: DField[], defaults: Values, draw: Template['draw'], sizes = SZ): Template => ({ key: `st-${key}`, cat: 'style', name, about, sizes, pal, isNew: true, fields, defaults: () => ({ ...defaults }), draw })

const magazine = make('magazine', 'ম্যাগাজিনের প্রচ্ছদ', 'পাতাজোড়া ছবি, বড় নামফলক, পাশে ছোট ছোট খবরের শিরোনাম', 'lal', [f('name', 'ওপরের বড় নাম', { half: true }), KICKER, TITLE, rows('পাশের শিরোনাম (প্রতি লাইনে একটি)', 4), PHOTO, FOCUS], { name: 'সাপ্তাহিক', kicker: 'বিশেষ সংখ্যা', title: 'শহরের **শেষ মাঠ**', rows: 'খেলার জায়গা কোথায়\nপাড়ার মানুষ যা বলছেন\nছবিতে পুরোনো শহর' }, (v, c) => {
  const { W, H, s, pal } = c
  const S = shape(W, H)
  const m = 56 * s
  let o = pic(c, v.photo, { x: 0, y: 0, w: W, h: H }, { focus: v.focus })
  o += rect(0, 0, W, H * 0.45, lin(c, [[0, pal.a, 0.85], [1, pal.a, 0]], 0, 0, 0, 1)) + rect(0, H * 0.4, W, H * 0.6, lin(c, [[0, '#000000', 0], [1, '#000000', 0.88]], 0, 0, 0, 1))
  const nameH = S.land ? H * 0.26 : 230 * s
  o += tb(v.name, m, m * 0.7, W - m * 2, nameH, { max: S.land ? 180 * s : 250 * s, min: 50 * s, color: '#FFFFFF', fam: F.bnSerif, maxLines: 1, lh: 1.2, valign: 'top', align: S.land ? 'start' : 'middle' }).svg
  const y0 = m * 0.7 + nameH
  o += rect(m, y0 + 6 * s, W - m * 2, 3 * s, '#FFFFFF', 'opacity=".7"')
  o += t1(v.kicker, m, y0 + 50 * s, { size: 28 * s, color: pal.acc, weight: 700, maxW: W * 0.5 }) + t1(site(c), W - m, y0 + 50 * s, { size: 26 * s, color: '#FFFFFF', anchor: 'end', fam: F.en, weight: 700 })
  const side = lines(v.rows).slice(0, S.land ? 3 : 4)
  const top = y0 + 90 * s
  const each = Math.min(120 * s, (H * 0.4) / Math.max(1, side.length))
  if (!S.land) side.forEach((t, i) => {
    o += rect(m, top + i * each, 7 * s, each * 0.66, pal.acc) + tb(t, m + 24 * s, top + i * each - 4 * s, W * 0.4, each * 0.72, { max: 32 * s, min: 18 * s, color: '#FFFFFF', shadow: true, weight: 600, valign: 'middle', maxLines: 2 }).svg
  })
  const th = S.land ? H * 0.34 : H * 0.27
  o += tb(v.title, m, H - 125 * s - th, W - m * 2, th, { max: 150 * s, min: 40 * s, color: '#FFFFFF', hi: pal.acc, fam: F.bnSerif, valign: 'bottom', shadow: true, maxLines: 3, lh: 1.16 }).svg
  return o + foot(c, '#FFFFFF')
})

const newspaper = make('frontpage', 'পত্রিকার প্রথম পাতা', 'কাগজের রং, নামফলক, বড় শিরোনাম, সাদা-কালো ছবি ও কলাম', 'kalo', [f('name', 'পত্রিকার নাম', { half: true }), f('date', 'তারিখ', { type: 'date', half: true }), TITLE, f('text', 'সংবাদের লেখা', { type: 'textarea', rows: 5 }), PHOTO, FOCUS], { name: 'মিহা নিউজ', date: '', title: 'নদীর ঘাটে ফিরল **পুরোনো হাট**', text: 'এখানে সংবাদের প্রথম অংশ লিখুন। দুই বা তিনটি ছোট বাক্যে মূল কথা বলুন, যাতে পাঠক এক নজরে বুঝতে পারেন কী ঘটেছে, কোথায় ঘটেছে এবং এরপর কী হতে পারে।' }, (v, c) => {
  const { W, H, s, pal } = c
  const S = shape(W, H)
  const m = 56 * s
  const ink = '#1C1917'
  let o = rect(0, 0, W, H, '#F3ECDC') + dots(0, 0, W, H, 15 * s, 1.1 * s, 'rgba(90,70,40,.13)')
  const nh = S.land ? 100 * s : 150 * s
  o += tb(v.name, m, m * 0.5, W - m * 2, nh, { max: 130 * s, min: 40 * s, color: ink, fam: F.bnSerif, align: 'middle', valign: 'middle', maxLines: 1 }).svg
  const y0 = m * 0.5 + nh + 8 * s
  o += rect(m, y0, W - m * 2, 5 * s, ink) + rect(m, y0 + 50 * s, W - m * 2, 2 * s, ink)
  o += t1(dl(v.date) || today(), m, y0 + 37 * s, { size: 24 * s, color: ink, weight: 600 }) + t1(site(c), W - m, y0 + 37 * s, { size: 23 * s, color: ink, anchor: 'end', fam: F.en, weight: 700 })
  const top = y0 + 74 * s
  const end = H - m * 0.8
  const title = (x: number, w: number, h: number) => tb(v.title, x, top, w, h, { max: 104 * s, min: 34 * s, color: ink, hi: pal.acc, fam: F.bnSerif, maxLines: 4, lh: 1.17 })
  const col = (x: number, y: number, w: number, h: number) => tb(v.text, x, y, w, h, { max: 34 * s, min: 17 * s, color: '#292524', weight: 400, lh: 1.5 }).svg
  if (S.land) {
    const w = (W - m * 2.6) / 2
    const t = title(m, w, (end - top) * 0.6)
    o += t.svg + rect(m, t.bottom + 14 * s, w, 2 * s, ink) + col(m, t.bottom + 28 * s, w, end - t.bottom - 28 * s)
    o += pic(c, v.photo, { x: m * 1.6 + w, y: top + 8 * s, w, h: end - top - 8 * s }, { focus: v.focus, filter: grey(c) })
  } else {
    const t = title(m, W - m * 2, (end - top) * 0.33)
    const ph = (end - t.bottom) * (isStory(c) ? 0.7 : 0.56)
    o += t.svg + pic(c, v.photo, { x: m, y: t.bottom + 18 * s, w: W - m * 2, h: ph }, { focus: v.focus, filter: grey(c) })
    const y = t.bottom + ph + 38 * s
    o += col(m, y, W - m * 2, end - y)
  }
  return o + `<rect x="${m * 0.4}" y="${m * 0.4}" width="${W - m * 0.8}" height="${H - m * 0.8}" fill="none" stroke="${ink}" stroke-width="${2 * s}" opacity=".5"/>`
})

const swiss = make('swiss', 'সুইস গ্রিড', 'বিশাল একটি সংখ্যা বা শব্দ, পরিষ্কার জমিন, অনেক ফাঁকা জায়গা', 'lal', [f('big', 'বড় সংখ্যা বা শব্দ', { half: true }), KICKER, TITLE, TEXT, SOURCE], { big: '৩ দিন', kicker: 'সময়রেখা', title: 'বড় সংখ্যা দিয়ে **খবর শুরু** হোক', text: 'সংখ্যাটি কী বোঝায় তা এক-দুই বাক্যে লিখুন।', source: 'সূত্র লিখুন' }, (v, c) => {
  const { W, H, s, pal } = c
  const S = shape(W, H)
  const m = 64 * s
  let o = rect(0, 0, W, H, '#F7F7F5')
  const top: Box = S.land ? { x: 0, y: 0, w: W * 0.48, h: H } : { x: 0, y: 0, w: W, h: H * (isStory(c) ? 0.6 : 0.47) }
  o += rect(top.x, top.y, top.w, top.h, pal.b) + disc(top.w * 0.86, top.h * 0.18, Math.min(top.w, top.h) * 0.3, pal.acc, 'opacity=".95"')
  o += t1(v.kicker, m, m + 24 * s, { size: 34 * s, color: '#FFFFFF', weight: 700, maxW: top.w * 0.55 }) + rect(m, m + 48 * s, 90 * s, 7 * s, '#FFFFFF')
  o += tb(v.big, m * 0.9, top.h * 0.3, top.w - m * 1.5, top.h * 0.68, { max: 430 * s, min: 60 * s, color: '#FFFFFF', valign: 'bottom', maxLines: 2, lh: 1.02 }).svg
  if (S.land) o += rect(top.w, 0, W - top.w, H, '#F7F7F5')
  const t: Box = S.land ? { x: top.w + m, y: m, w: W - top.w - m * 2, h: H - m - 130 * s } : { x: m, y: top.h + m * 0.8, w: W - m * 2, h: H - top.h - m * 0.8 - 130 * s }
  const a = tb(v.title, t.x, t.y, t.w, t.h * 0.62, { max: 88 * s, min: 30 * s, color: '#111111', hi: pal.b, maxLines: 4, lh: 1.2 })
  o += a.svg + tb(v.text, t.x, a.bottom + 20 * s, t.w, t.y + t.h - a.bottom - 60 * s, { max: 36 * s, min: 18 * s, color: '#44403C', weight: 400, lh: 1.45 }).svg
  o += t1(v.source, t.x, H - 108 * s, { size: 23 * s, color: '#78716C', maxW: t.w, weight: 400 })
  o += rect(t.x, H - 96 * s, t.w, 2 * s, '#D6D3D1') + brandLogo(c, t.x, H - 62 * s - brandLogoH(150 * s) / 2, 150 * s, pal.b) + t1(site(c), t.x + t.w, H - 53 * s, { size: 25 * s, color: '#111111', anchor: 'end', fam: F.en, weight: 700 })
  return o
})

const glass = make('glass', 'কাচের কার্ড', 'রঙিন আলোর জমিনে আধা-স্বচ্ছ কাচের কার্ড', 'begun', [KICKER, TITLE, TEXT, PHOTO, FOCUS], { kicker: 'আজকের ভাবনা', title: 'ছোট পদক্ষেপেই **বড় বদল**', text: 'এখানে দুই লাইনে মূল কথাটি লিখুন।' }, (v, c) => {
  const { W, H, s, pal } = c
  const S = shape(W, H)
  let o = rect(0, 0, W, H, lin(c, [[0, pal.a], [1, pal.b]]))
  const bl = blurry(c, 60)
  o += disc(W * 0.14, H * 0.16, 260 * s, pal.acc, `opacity=".75" ${bl}`) + disc(W * 0.92, H * 0.42, 300 * s, mix(pal.b, '#22D3EE', 0.6), `opacity=".8" ${bl}`) + disc(W * 0.25, H * 0.94, 300 * s, mix(pal.b, '#FF4D9D', 0.65), `opacity=".75" ${bl}`)
  const m = 74 * s
  const b: Box = { x: m, y: m, w: W - m * 2, h: H - m * 2 - 70 * s }
  o += rr(b, 44 * s, 'rgba(255,255,255,.16)', `stroke="rgba(255,255,255,.55)" stroke-width="${2.5 * s}" ${shade(c, 26, 18, 0.28)}`)
  o += rr({ x: b.x, y: b.y, w: b.w, h: b.h * 0.5 }, 44 * s, lin(c, [[0, '#FFFFFF', 0.2], [1, '#FFFFFF', 0]], 0, 0, 0, 1))
  const q = 46 * s
  const p: Box = S.land ? { x: b.x + b.w * 0.55, y: b.y + q * 0.6, w: b.w * 0.45 - q * 0.6, h: b.h - q * 1.2 } : { x: b.x + q * 0.6, y: b.y + q * 0.6, w: b.w - q * 1.2, h: b.h * (isStory(c) ? 0.6 : 0.46) }
  o += pic(c, v.photo, p, { focus: v.focus, clip: rr(p, 30 * s, '#000') })
  const t: Box = S.land ? { x: b.x + q, y: b.y + q, w: b.w * 0.55 - q * 1.7, h: b.h - q * 2 } : { x: b.x + q, y: p.y + p.h + q * 0.7, w: b.w - q * 2, h: b.y + b.h - p.y - p.h - q * 1.5 }
  o += pill(v.kicker, t.x, t.y, { size: 27 * s, bg: 'rgba(255,255,255,.24)', ink: '#FFFFFF', stroke: 'rgba(255,255,255,.5)' }).svg
  const a = tb(v.title, t.x, t.y + 66 * s, t.w, (t.h - 66 * s) * 0.66, { max: 92 * s, min: 30 * s, color: '#FFFFFF', hi: pal.acc, maxLines: 4, lh: 1.2 })
  o += a.svg + tb(v.text, t.x, a.bottom + 12 * s, t.w, t.y + t.h - a.bottom - 12 * s, { max: 34 * s, min: 17 * s, color: 'rgba(255,255,255,.92)', weight: 400, lh: 1.45 }).svg
  return o + foot(c, '#FFFFFF', { y: H - 66 * s })
})

const brutal = make('brutal', 'মোটা দাগের পপ', 'চড়া রং, মোটা কালো দাগ, শক্ত ছায়া: তরুণদের জন্য', 'komla', [KICKER, TITLE, TEXT, PHOTO, FOCUS], { kicker: 'জেনে নিন', title: 'এই ভুলটি **আপনিও** করছেন?', text: 'এক লাইনে কারণটি লিখুন, বাকিটা খবরে।' }, (v, c) => {
  const { W, H, s, pal } = c
  const S = shape(W, H)
  const k = '#0A0A0A'
  const bg = mix(pal.b, '#FFE14D', 0.72)
  const card = (b: Box, fill: string, r = 0) => rr({ ...b, x: b.x + 14 * s, y: b.y + 14 * s }, r, k) + rr(b, r, fill, `stroke="${k}" stroke-width="${7 * s}"`)
  const m = 64 * s
  let o = rect(0, 0, W, H, bg) + dots(0, 0, W, H, 40 * s, 3.4 * s, 'rgba(0,0,0,.16)')
  const p: Box = S.land ? { x: W * 0.55, y: m * 1.2, w: W * 0.45 - m * 1.3, h: H - m * 3.1 } : { x: m, y: m * 1.5, w: W - m * 2.3, h: H * (isStory(c) ? 0.54 : 0.4) }
  o += card(p, '#FFFFFF') + pic(c, v.photo, { x: p.x + 4 * s, y: p.y + 4 * s, w: p.w - 8 * s, h: p.h - 8 * s }, { focus: v.focus })
  const t: Box = S.land ? { x: m, y: m * 2.2, w: W * 0.55 - m * 1.8, h: H - m * 2.2 - 160 * s } : { x: m, y: p.y + p.h + m, w: W - m * 2.3, h: H - p.y - p.h - m - 150 * s }
  const a = tb(v.title, t.x + 34 * s, t.y + 34 * s, t.w - 68 * s, t.h * 0.66 - 30 * s, { max: 104 * s, min: 32 * s, color: k, hiBg: pal.b, hiInk: '#FFFFFF', maxLines: 4, lh: 1.24 })
  const x = tb(v.text, t.x + 34 * s, a.bottom + 12 * s, t.w - 68 * s, t.y + t.h - a.bottom - 40 * s, { max: 34 * s, min: 17 * s, color: k, weight: 600, lh: 1.4 })
  o += card({ ...t, h: Math.min(t.h, Math.max(x.bottom, a.bottom) - t.y + 32 * s) }, '#FFFFFF') + a.svg + x.svg
  const kw = tw(v.kicker || '', 36 * s, F.bn, 700) + 60 * s
  if (v.kicker) o += turn(-4, (S.land ? m : p.x) + kw / 2, S.land ? m : p.y, card({ x: S.land ? m : p.x - 14 * s, y: S.land ? m * 0.6 : p.y - 40 * s, w: kw, h: 72 * s }, pal.b) + t1(v.kicker, (S.land ? m : p.x - 14 * s) + kw / 2, (S.land ? m * 0.6 : p.y - 40 * s) + 49 * s, { size: 36 * s, color: '#FFFFFF', anchor: 'middle', weight: 700 }))
  return o + foot(c, k)
})

const riso = make('riso', 'রিসো প্রিন্ট পোস্টার', 'দুই রঙের বৃত্ত একে অন্যের ওপর, সাদা-কালো ছবি, শিল্পিত পোস্টার', 'teal', [KICKER, TITLE, TEXT, PHOTO, FOCUS], { kicker: 'সংস্কৃতি', title: 'গান, কবিতা আর **একটি বিকেল**', text: 'স্থান, সময় বা ছোট বর্ণনা এখানে লিখুন' }, (v, c) => {
  const { W, H, s, pal } = c
  const S = shape(W, H)
  const m = 64 * s
  const pink = mix(pal.acc, '#FF3D6E', 0.7)
  let o = rect(0, 0, W, H, '#FBF5E9')
  const r = S.land ? H * 0.36 : Math.min(W * 0.38, H * 0.27)
  const cx = S.land ? W * 0.73 : W * 0.52
  const cy = S.land ? H * 0.45 : m * 1.2 + r * 1.1
  const mul = 'style="mix-blend-mode:multiply"'
  o += disc(cx + r * 0.42, cy + r * 0.24, r * 0.86, pink, mul) + disc(cx - r * 0.34, cy - r * 0.12, r, mix(pal.b, '#ffffff', 0.12), mul)
  o += pic(c, v.photo, { x: cx - r * 0.8, y: cy - r * 0.8, w: r * 1.6, h: r * 1.6 }, { focus: v.focus, clip: `<circle cx="${cx}" cy="${cy}" r="${r * 0.8}"/>`, filter: grey(c) })
  o += dots(cx - r * 1.35, cy + r * 0.42, r * 0.9, r * 0.62, 17 * s, 4.4 * s, pal.a)
  const t: Box = S.land ? { x: m, y: m, w: cx - r * 1.4 - m * 1.3, h: H - m - 130 * s } : { x: m, y: cy + r * 1.2, w: W - m * 2, h: H - cy - r * 1.2 - 130 * s }
  o += t1(v.kicker, t.x, t.y + 34 * s, { size: 34 * s, color: pink, weight: 700, maxW: t.w }) + rect(t.x, t.y + 52 * s, 120 * s, 6 * s, pal.a)
  const a = tb(v.title, t.x, t.y + 72 * s, t.w, (t.h - 72 * s) * 0.74, { max: 120 * s, min: 32 * s, color: pal.a, hi: pink, fam: F.bnSerif, maxLines: 4, lh: 1.17 })
  o += a.svg + tb(v.text, t.x, a.bottom + 14 * s, t.w, t.y + t.h - a.bottom - 14 * s, { max: 33 * s, min: 17 * s, color: pal.a, weight: 600, lh: 1.4 }).svg
  return o + foot(c, pal.a)
})

const retro = make('retro', 'পুরোনো দিনের পোস্টার', 'সূর্যের রশ্মি, ফিতার ওপর নাম, পুরোনো সিনেমার পোস্টারের ঢং', 'komla', [KICKER, TITLE, TEXT, PHOTO, FOCUS], { kicker: 'স্মৃতির পাতা', title: 'সেই **রেডিওর** দিনগুলি', text: 'পুরোনো দিনের গল্প, নতুন করে' }, (v, c) => {
  const { W, H, s, pal } = c
  const S = shape(W, H)
  const paper = '#F6E7C6'
  const cx = S.land ? W * 0.73 : W / 2
  const r = S.land ? H * 0.31 : Math.min(W * 0.33, H * 0.22)
  const cy = S.land ? H * 0.47 : r + 130 * s
  let o = rect(0, 0, W, H, paper)
  const R = Math.hypot(W, H)
  for (let i = 0; i < 32; i += 2) {
    const [a, b] = [(i * Math.PI) / 16, ((i + 1) * Math.PI) / 16]
    o += poly([[cx, cy], [cx + Math.cos(a) * R, cy + Math.sin(a) * R], [cx + Math.cos(b) * R, cy + Math.sin(b) * R]], mix(pal.b, paper, 0.45))
  }
  o += rect(0, 0, W, H, rad(c, [[0, paper, 0], [1, pal.a, 0.45]], cx / W, cy / H, 0.85))
  o += circlePhoto(c, undefined, cx, cy, r, [[14 * s, paper], [10 * s, pal.a], [8 * s, pal.acc]]) + pic(c, v.photo, { x: cx - r, y: cy - r, w: r * 2, h: r * 2 }, { focus: v.focus, clip: `<circle cx="${cx}" cy="${cy}" r="${r}"/>` })
  const kw = Math.max(260 * s, tw(v.kicker || '', 40 * s, F.bnSerif, 700) + 90 * s)
  const ky = cy + r - 26 * s
  if (v.kicker) o += poly([[cx - kw / 2 - 50 * s, ky + 20 * s], [cx - kw / 2 + 20 * s, ky + 20 * s], [cx - kw / 2 + 20 * s, ky + 98 * s], [cx - kw / 2 - 50 * s, ky + 98 * s], [cx - kw / 2 - 22 * s, ky + 59 * s]], pal.a) + poly([[cx + kw / 2 + 50 * s, ky + 20 * s], [cx + kw / 2 - 20 * s, ky + 20 * s], [cx + kw / 2 - 20 * s, ky + 98 * s], [cx + kw / 2 + 50 * s, ky + 98 * s], [cx + kw / 2 + 22 * s, ky + 59 * s]], pal.a) + rect(cx - kw / 2, ky, kw, 78 * s, pal.b) + t1(v.kicker, cx, ky + 54 * s, { size: 40 * s, color: '#FFFFFF', anchor: 'middle', fam: F.bnSerif, weight: 700 })
  const m = 74 * s
  const t: Box = S.land ? { x: m, y: m, w: cx - r - m * 2, h: H - m - 140 * s } : { x: m, y: ky + 116 * s, w: W - m * 2, h: H - ky - 116 * s - 130 * s }
  const al = S.land ? ('start' as const) : ('middle' as const)
  const a = tb(v.title, t.x, t.y, t.w, t.h * 0.76, { max: 140 * s, min: 36 * s, color: pal.a, hi: mix(pal.b, '#A00000', 0.35), fam: F.bnSerif, align: al, valign: S.land ? 'middle' : 'top', maxLines: 4, lh: 1.17, stroke: paper, strokeW: 12 * s })
  o += a.svg + tb(v.text, t.x, a.bottom + 10 * s, t.w, t.y + t.h - a.bottom - 10 * s, { max: 36 * s, min: 18 * s, color: pal.a, weight: 600, align: al, stroke: paper, strokeW: 7 * s }).svg
  o += `<rect x="${22 * s}" y="${22 * s}" width="${W - 44 * s}" height="${H - 44 * s}" fill="none" stroke="${pal.a}" stroke-width="${7 * s}"/>`
  return o + rect(25 * s, H - 104 * s, W - 50 * s, 79 * s, pal.a) + foot(c, paper, { y: H - 64 * s })
})

const collage = make('collage', 'ছেঁড়া কাগজের কোলাজ', 'ছেঁড়া কাগজ, টেপ আর কাটা অক্ষরের কোলাজ: অনুসন্ধানী ও ফিচার', 'kalo', [KICKER, TITLE, TEXT, PHOTO, FOCUS], { kicker: 'অনুসন্ধান', title: 'কাগজে আছে, **মাঠে নেই**', text: 'কী খুঁজে পাওয়া গেল, এক বাক্যে' }, (v, c) => {
  const { W, H, s, pal } = c
  const S = shape(W, H)
  const sh = shade(c, 12, 8, 0.4)
  let o = rect(0, 0, W, H, mix(pal.b, '#C9B99A', pal.key === 'kalo' ? 0.75 : 0.3)) + dots(0, 0, W, H, 11 * s, 1.2 * s, 'rgba(0,0,0,.14)')
  /** A ragged piece of paper: the same tear every time. */
  const torn = (b: Box, seed: number) => {
    let q = seed
    const rnd = () => ((q = (q * 9301 + 49297) % 233280) / 233280)
    const p: [number, number][] = []
    const st = 26 * s
    const j = () => (rnd() - 0.5) * 15 * s
    for (let x = b.x; x < b.x + b.w; x += st) p.push([x, b.y + j()])
    for (let y = b.y; y < b.y + b.h; y += st) p.push([b.x + b.w + j(), y])
    for (let x = b.x + b.w; x > b.x; x -= st) p.push([x, b.y + b.h + j()])
    for (let y = b.y + b.h; y > b.y; y -= st) p.push([b.x + j(), y])
    return p
  }
  const m = 60 * s
  const p: Box = S.land ? { x: W * 0.47, y: m, w: W * 0.53 - m, h: H - m * 3.3 } : { x: m, y: m * 1.1, w: W - m * 2, h: H * (isStory(c) ? 0.6 : 0.5) }
  o += turn(2, p.x + p.w / 2, p.y + p.h / 2, poly(torn({ x: p.x - 16 * s, y: p.y - 16 * s, w: p.w + 32 * s, h: p.h + 32 * s }, 5), '#FFFFFF', sh) + pic(c, v.photo, p, { focus: v.focus, filter: grey(c) }))
  const tape = (x: number, y: number, a: number) => turn(a, x, y, rect(x - 90 * s, y - 24 * s, 180 * s, 48 * s, 'rgba(255,226,120,.82)'))
  o += tape(p.x + p.w * 0.2, p.y, -12) + tape(p.x + p.w * 0.86, p.y + 8 * s, 9)
  const t: Box = S.land ? { x: m, y: H * 0.2, w: W * 0.5, h: H * 0.56 } : { x: m * 1.1, y: p.y + p.h - 40 * s, w: W - m * 2.2, h: H - p.y - p.h - 90 * s }
  const a = tb(v.title, t.x + 40 * s, t.y + 48 * s, t.w - 80 * s, t.h * 0.68 - 40 * s, { max: 112 * s, min: 32 * s, color: '#111111', hiBg: pal.acc, hiInk: pal.accInk, fam: F.bnSerif, maxLines: 4, lh: 1.24 })
  const x = tb(v.text, t.x + 40 * s, a.bottom + 10 * s, t.w - 80 * s, Math.max(30 * s, t.y + t.h - a.bottom - 50 * s), { max: 33 * s, min: 17 * s, color: '#292524', weight: 600, lh: 1.4 })
  o += turn(-1.2, t.x + t.w / 2, t.y, poly(torn({ ...t, h: Math.max(x.bottom, a.bottom) - t.y + 34 * s }, 77), '#F8F1E1', sh) + a.svg + x.svg)
  if (v.kicker) o += turn(-5, t.x + 100 * s, t.y, pill(v.kicker, t.x + 10 * s, t.y - 38 * s, { size: 40 * s, bg: '#111111', ink: '#FFFFFF', r: 0 }).svg)
  const col = pal.key === 'kalo' ? '#111111' : '#FFFFFF'
  return o + foot(c, col, { y: H - 48 * s })
})

const ticket = make('ticket', 'টিকিট', 'টিকিটের আদলে: অনুষ্ঠান, মেলা, খেলা বা ভ্রমণের খবর', 'nil', [KICKER, TITLE, rows('তথ্য: প্রতি লাইনে নাম | মান', 4), f('stub', 'ছেঁড়া অংশের লেখা', { half: true }), PHOTO, FOCUS], { kicker: 'প্রবেশপত্র', title: 'বইমেলার **প্রথম দিন**', rows: 'তারিখ | তারিখ লিখুন\nসময় | বিকেল ৩টা\nস্থান | জায়গার নাম', stub: 'সবার জন্য উন্মুক্ত' }, (v, c) => {
  const { W, H, s, pal } = c
  const S = shape(W, H)
  const bg = mix(pal.b, '#ffffff', 0.08)
  let o = rect(0, 0, W, H, lin(c, [[0, pal.a], [1, bg]])) + dots(0, 0, W, H, 46 * s, 2.6 * s, 'rgba(255,255,255,.14)')
  const m = 62 * s
  const b: Box = { x: m, y: m, w: W - m * 2, h: H - m - 130 * s }
  const cut = S.land ? b.w * 0.76 : b.h * 0.8
  const n = 30 * s
  const id = c.id('mk')
  const holes = S.land ? disc(b.x + cut, b.y, n, '#000') + disc(b.x + cut, b.y + b.h, n, '#000') : disc(b.x, b.y + cut, n, '#000') + disc(b.x + b.w, b.y + cut, n, '#000')
  c.def(`<mask id="${id}">${rr(b, 30 * s, '#fff')}${holes}</mask>`)
  const p: Box = S.land ? { x: b.x, y: b.y, w: cut * 0.42, h: b.h } : { x: b.x, y: b.y, w: b.w, h: b.h * 0.36 }
  const stub: Box = S.land ? { x: b.x + cut, y: b.y, w: b.w - cut, h: b.h } : { x: b.x, y: b.y + cut, w: b.w, h: b.h - cut }
  o += `<g mask="url(#${id})">${rect(b.x, b.y, b.w, b.h, '#FFFDF7')}${pic(c, v.photo, p, { focus: v.focus })}${rect(stub.x, stub.y, stub.w, stub.h, pal.acc)}</g>`
  o += S.land ? line(stub.x, b.y + n * 1.5, stub.x, b.y + b.h - n * 1.5, pal.a, 5 * s, `stroke-dasharray="${14 * s} ${12 * s}"`) : line(b.x + n * 1.5, stub.y, b.x + b.w - n * 1.5, stub.y, pal.a, 5 * s, `stroke-dasharray="${14 * s} ${12 * s}"`)
  const q = 40 * s
  const t: Box = S.land ? { x: p.x + p.w + q, y: b.y + q, w: cut - p.w - q * 2, h: b.h - q * 2 } : { x: b.x + q, y: p.y + p.h + q * 0.8, w: b.w - q * 2, h: cut - p.h - q * 1.6 }
  o += t1(v.kicker, t.x, t.y + 28 * s, { size: 31 * s, color: pal.b, weight: 700, maxW: t.w })
  const a = tb(v.title, t.x, t.y + 42 * s, t.w, t.h * 0.46, { max: 100 * s, min: 32 * s, color: pal.a, hi: pal.b, maxLines: 3, lh: 1.18 })
  o += a.svg
  const rw = pairs(v.rows, 4)
  const top = a.bottom + 22 * s
  const h = Math.min(104 * s, (t.y + t.h - top) / Math.max(1, rw.length))
  rw.forEach(([k, x], i) => {
    const y = top + i * h
    o += line(t.x, y, t.x + t.w, y, '#D9D2C2', 2 * s) + t1(k, t.x, y + h * 0.62, { size: Math.min(28 * s, h * 0.4), color: '#6B6355', weight: 400, maxW: t.w * 0.3 }) + t1(x, t.x + t.w * 0.33, y + h * 0.64, { size: Math.min(38 * s, h * 0.5), color: '#1C1917', weight: 700, maxW: t.w * 0.67 })
  })
  let bars = ''
  let bx = 0
  const bw = S.land ? stub.h * 0.34 : stub.w * 0.26
  for (let i = 0; bx < bw; i++) {
    const w = (2 + ((i * 7) % 5) * 1.6) * s
    bars += rect(bx, 0, w, 74 * s, pal.accInk)
    bx += w + (3 + ((i * 5) % 4)) * s
  }
  if (S.land) o += `<g transform="translate(${stub.x + stub.w * 0.5 - 37 * s} ${stub.y + stub.h - 40 * s}) rotate(-90)">${bars}</g>` + tb(v.stub, stub.x + 24 * s, stub.y + 40 * s, stub.w - 48 * s, stub.h * 0.46, { max: 48 * s, min: 18 * s, color: pal.accInk, align: 'middle', maxLines: 4 }).svg
  else o += `<g transform="translate(${stub.x + stub.w - bw - q} ${stub.y + stub.h / 2 - 37 * s})">${bars}</g>` + tb(v.stub, stub.x + q, stub.y + 14 * s, stub.w - bw - q * 2.6, stub.h - 28 * s, { max: 50 * s, min: 20 * s, color: pal.accInk, valign: 'middle', maxLines: 2 }).svg
  return o + foot(c, '#FFFFFF')
})

const chat = make('chat', 'কথোপকথন', 'প্রশ্ন-উত্তর বা দুজনের কথা মেসেজের বুদবুদে', 'teal', [TITLE, f('left', 'বাঁ পাশের নাম', { half: true }), f('right', 'ডান পাশের নাম', { half: true }), rows('কথা (প্রতি লাইনে একটি; ডান পাশের কথার আগে > দিন)', 6)], { title: 'সহজ ভাষায় **প্রশ্ন-উত্তর**', left: 'পাঠক', right: 'মিহা নিউজ', rows: 'এই নিয়ম কবে থেকে চালু?\n> এখানে উত্তরটি লিখুন।\nকারা এর আওতায় পড়বেন?\n> যাঁদের জন্য প্রযোজ্য, তাঁদের কথা লিখুন।' }, (v, c) => {
  const { W, H, s, pal } = c
  const S = shape(W, H)
  const m = 60 * s
  let o = rect(0, 0, W, H, pal.c) + dots(0, 0, W, H, 60 * s, 3 * s, mix(pal.c, pal.b, 0.16))
  const hh = S.land ? 190 * s : 270 * s
  o += rect(0, 0, W, hh, lin(c, [[0, pal.a], [1, pal.b]]))
  o += tb(v.title, m, 24 * s, W - m * 2, hh - 48 * s, { max: 82 * s, min: 30 * s, color: '#FFFFFF', hi: pal.acc, valign: 'middle', maxLines: 2, lh: 1.2 }).svg
  const talk = lines(v.rows).slice(0, 8).map((t) => ({ r: t.startsWith('>'), t: t.replace(/^>\s*/, '') }))
  const top = hh + 30 * s
  const h = H - top - 120 * s
  const bw = W * (S.land ? 0.6 : 0.76)
  // one size for every bubble: the largest at which all of them fit
  let size = 48 * s
  const gap = 26 * s
  let boxes = talk.map((x) => tb(x.t, 0, 0, bw - 72 * s, 1e5, { max: size, min: size, color: '#000', weight: 600, lh: 1.35 }))
  const sum = () => boxes.reduce((n, b) => n + b.bottom + 48 * s + 34 * s + gap, 0)
  while (sum() > h && size > 17 * s) {
    size *= 0.95
    boxes = talk.map((x) => tb(x.t, 0, 0, bw - 72 * s, 1e5, { max: size, min: size, color: '#000', weight: 600, lh: 1.35 }))
  }
  let y = top + Math.max(0, (h - sum()) / 2)
  talk.forEach((x, i) => {
    const w = Math.max(boxes[i].width + 72 * s, 150 * s)
    const bh = boxes[i].bottom + 48 * s
    const bx = x.r ? W - m - w : m
    o += t1(x.r ? v.right : v.left, x.r ? W - m - 10 * s : m + 10 * s, y + 24 * s, { size: 24 * s, color: mix(pal.a, '#ffffff', 0.25), anchor: x.r ? 'end' : 'start', weight: 700, maxW: bw })
    y += 34 * s
    o += rr({ x: bx, y, w, h: bh }, 32 * s, x.r ? pal.b : '#FFFFFF', shade(c, 8, 4, 0.14)) + (x.r ? poly([[bx + w - 40 * s, y + bh - 34 * s], [bx + w, y + bh - 34 * s], [bx + w + 14 * s, y + bh + 6 * s]], pal.b) : poly([[bx, y + bh - 34 * s], [bx + 40 * s, y + bh - 34 * s], [bx - 14 * s, y + bh + 6 * s]], '#FFFFFF'))
    o += tb(x.t, bx + 36 * s, y + 24 * s, bw - 72 * s, bh, { max: size, min: size, color: x.r ? '#FFFFFF' : '#0F172A', weight: 600, lh: 1.35 }).svg
    y += bh + gap
  })
  return o + foot(c, pal.a)
})

const wall = make('wall', 'তিন ছবির দেয়াল', 'দড়িতে ক্লিপ দিয়ে ঝোলানো তিনটি ছবি, নিচে গল্পের নাম', 'sobuj', [KICKER, TITLE, f('photo', 'প্রথম ছবি', { type: 'image' }), f('photo2', 'দ্বিতীয় ছবি', { type: 'image' }), f('photo3', 'তৃতীয় ছবি', { type: 'image' }), rows('ছবির নিচের লেখা (প্রতি লাইনে একটি)', 3)], { kicker: 'ছবির গল্প', title: 'হাওরে **একদিন**', rows: 'ভোর\nদুপুর\nসন্ধ্যা' }, (v, c) => {
  const { W, H, s, pal } = c
  const S = shape(W, H)
  let o = rect(0, 0, W, H, lin(c, [[0, mix(pal.c, '#ffffff', 0.3)], [1, mix(pal.c, pal.b, 0.18)]], 0, 0, 0, 1))
  const cap = lines(v.rows)
  const src = [v.photo, v.photo2, v.photo3]
  const sh = shade(c, 12, 8, 0.28)
  const story = H / W > 1.5
  const wP = S.land ? W * 0.25 : story ? W * 0.52 : W * (S.tall ? 0.38 : 0.34)
  const hP = wP * (S.land ? 1 : 1.12)
  const at: [number, number, number][] = S.land ? [[0.19, 0.12, -4], [0.5, 0.16, 2], [0.81, 0.12, 4]] : story ? [[0.3, 0.07, -5], [0.7, 0.25, 4], [0.32, 0.43, -3]] : [[0.25, 0.09, -5], [0.75, 0.12, 5], [0.5, 0.34, 0]]
  const rope = (y: number) => `<path d="M-10 ${H * y - 26 * s}Q${W / 2} ${H * (y + 0.09)} ${W + 10} ${H * y - 26 * s}" stroke="${mix(pal.a, '#8B6B43', 0.6)}" stroke-width="${5 * s}" fill="none"/>`
  o += story ? '' : rope(at[0][1])
  at.forEach(([x, y, a], i) => {
    const px = W * x
    const py = H * y
    const b: Box = { x: px - wP / 2, y: py, w: wP, h: hP }
    o += turn(a, px, py, rr(b, 6 * s, '#FFFFFF', sh) + pic(c, src[i], { x: b.x + wP * 0.05, y: b.y + wP * 0.05, w: wP * 0.9, h: hP - wP * 0.21 }) + t1(cap[i], S.land || story || i === 2 ? px : i ? b.x + wP * 0.94 : b.x + wP * 0.06, py + hP - wP * 0.05, { size: wP * 0.085, color: '#292524', anchor: S.land || story || i === 2 ? 'middle' : i ? 'end' : 'start', fam: F.bnSerif, weight: 700, maxW: wP * (S.land || story || i === 2 ? 0.86 : 0.58) }) + rr({ x: px - 11 * s, y: py - 34 * s, w: 22 * s, h: 66 * s }, 5 * s, pal.acc))
  })
  const m = 60 * s
  const y0 = S.land ? H * 0.16 + hP + 40 * s : H * at[2][1] + hP + 40 * s
  o += t1(v.kicker, W / 2, y0 + 26 * s, { size: 33 * s, color: pal.b, anchor: 'middle', weight: 700, maxW: W * 0.8 })
  o += tb(v.title, m, y0 + 36 * s, W - m * 2, H - y0 - 36 * s - 110 * s, { max: 116 * s, min: 32 * s, color: pal.a, hi: pal.b, align: 'middle', valign: 'middle', fam: F.bnSerif, maxLines: 3, lh: 1.17 }).svg
  return o + foot(c, pal.a)
})

const timeline = make('timeline', 'সময়রেখা', 'ঘটনা কীভাবে এগোল: সময় ধরে ধরে ৩ থেকে ৬ ধাপ', 'nil', [KICKER, TITLE, rows('প্রতি লাইনে: সময় | কী ঘটল', 6), SOURCE], { kicker: 'সময়রেখা', title: 'যেভাবে **ঘটনা এগোল**', rows: 'সকাল ৮টা | প্রথম ঘটনাটি এখানে লিখুন\nসকাল ১০টা | এরপর কী হলো\nদুপুর ১টা | কর্তৃপক্ষ কী বলল\nবিকেল ৫টা | সর্বশেষ অবস্থা', source: 'সূত্র লিখুন' }, (v, c) => {
  const { W, H, s, pal } = c
  const S = shape(W, H)
  const m = 60 * s
  let o = rect(0, 0, W, H, '#FFFFFF')
  const it = pairs(v.rows, 6)
  const head: Box = S.land ? { x: 0, y: 0, w: W * 0.36, h: H } : { x: 0, y: 0, w: W, h: H * 0.25 }
  o += rect(head.x, head.y, head.w, head.h, lin(c, [[0, pal.a], [1, pal.b]]))
  o += pill(v.kicker, m, m * 0.8, { size: 28 * s, bg: pal.acc, ink: pal.accInk, r: 8 * s }).svg
  o += tb(v.title, m, m * 0.8 + 66 * s, head.w - m * (S.land ? 1.5 : 2), (S.land ? H * 0.62 : head.h) - m * 0.8 - 92 * s, { max: 90 * s, min: 30 * s, color: '#FFFFFF', hi: pal.acc, maxLines: S.land ? 5 : 2, lh: 1.2, valign: S.land ? 'top' : 'middle' }).svg
  const b: Box = S.land ? { x: head.w + m, y: m * 0.7, w: W - head.w - m * 2, h: H - m * 1.5 - 20 * s } : { x: m, y: head.h + m * 0.7, w: W - m * 2, h: H - head.h - m * 0.7 - 150 * s }
  const h = b.h / Math.max(1, it.length)
  const x = b.x + 22 * s
  o += rect(x - 3 * s, b.y + h * 0.24, 6 * s, h * Math.max(0, it.length - 1), mix(pal.b, '#ffffff', 0.65))
  it.forEach(([t, d], i) => {
    const y = b.y + i * h
    const last = i === it.length - 1
    o += (last ? disc(x, y + h * 0.24, 30 * s, pal.acc, 'opacity=".4"') : '') + disc(x, y + h * 0.24, 19 * s, last ? pal.acc : pal.b) + disc(x, y + h * 0.24, 8 * s, '#FFFFFF')
    const ts = Math.min(36 * s, h * 0.24)
    o += t1(t, x + 52 * s, y + h * 0.24 + ts * 0.36, { size: ts, color: pal.b, weight: 700, maxW: b.w - 60 * s })
    o += tb(d, x + 52 * s, y + h * 0.24 + ts * 0.62, b.w - 74 * s, h * 0.72 - ts * 0.7, { max: Math.min(42 * s, h * 0.28), min: 16 * s, color: '#0F172A', weight: 600, lh: 1.32, maxLines: 3 }).svg
  })
  if (S.land) return o + t1(v.source, m, H - 118 * s, { size: 22 * s, color: 'rgba(255,255,255,.8)', weight: 400, maxW: head.w - m * 1.5 }) + brandLogo(c, m, H - 88 * s, 160 * s, '#FFFFFF')
  return o + t1(v.source, m, H - 112 * s, { size: 23 * s, color: '#64748B', weight: 400, maxW: W - m * 2 }) + foot(c, pal.b, { y: H - 58 * s })
})

const versus = make('versus', 'মুখোমুখি তুলনা', 'দুটি বিষয় পাশাপাশি: কোনটিতে কী আছে', 'nil', [TITLE, f('left', 'বাঁ পাশের নাম', { half: true }), f('right', 'ডান পাশের নাম', { half: true }), rows('প্রতি লাইনে: বিষয় | বাঁ পাশ | ডান পাশ', 5), f('photo', 'বাঁ পাশের ছবি', { type: 'image' }), f('photo2', 'ডান পাশের ছবি', { type: 'image' }), SOURCE], { title: 'কোনটি **আপনার জন্য?**', left: 'বাসে', right: 'ট্রেনে', rows: 'সময় | লিখুন | লিখুন\nভাড়া | লিখুন | লিখুন\nসুবিধা | লিখুন | লিখুন', source: 'সূত্র লিখুন' }, (v, c) => {
  const { W, H, s, pal } = c
  const S = shape(W, H)
  const alt = mix(pal.acc, '#D9480F', 0.55)
  const m = 54 * s
  let o = rect(0, 0, W, H, '#F8FAFC')
  const hh = S.land ? 130 * s : 200 * s
  o += tb(v.title, m, 20 * s, W - m * 2, hh - 30 * s, { max: 86 * s, min: 30 * s, color: pal.a, hi: alt, align: 'middle', valign: 'middle', maxLines: 2, lh: 1.18 }).svg
  const ph = S.land ? H * 0.27 : H * 0.27
  const half = W / 2
  o += pic(c, v.photo, { x: 0, y: hh, w: half, h: ph }) + pic({ ...c, pal: { ...pal, b: alt, a: mix(alt, '#000000', 0.5) } }, v.photo2, { x: half, y: hh, w: half, h: ph })
  o += rect(0, hh + ph, half, 88 * s, pal.b) + rect(half, hh + ph, half, 88 * s, alt)
  o += t1(v.left, half / 2, hh + ph + 60 * s, { size: 46 * s, color: '#FFFFFF', anchor: 'middle', weight: 700, maxW: half - 60 * s }) + t1(v.right, half * 1.5, hh + ph + 60 * s, { size: 46 * s, color: '#FFFFFF', anchor: 'middle', weight: 700, maxW: half - 60 * s })
  o += disc(half, hh + ph, 62 * s, '#FFFFFF', shade(c, 8, 4, 0.3)) + t1('বনাম', half, hh + ph + 11 * s, { size: 33 * s, color: pal.a, anchor: 'middle', weight: 700 })
  const it = lines(v.rows).slice(0, 5).map((l) => l.split('|').map((x) => x.trim()))
  const top = hh + ph + 100 * s
  const h = (H - top - (S.land ? 92 : 140) * s) / Math.max(1, it.length)
  it.forEach(([k, a, b], i) => {
    const y = top + i * h
    if (i % 2 === 0) o += rect(0, y, W, h, '#EEF2F7')
    const cw = W * 0.2
    const box = { max: Math.min(42 * s, h * 0.4), min: 16 * s, valign: 'middle' as const, align: 'middle' as const, maxLines: 2, weight: 700, lh: 1.25 }
    o += tb(k, half - cw / 2, y, cw, h, { ...box, max: Math.min(29 * s, h * 0.32), color: '#64748B' }).svg + tb(a, m * 0.6, y, half - cw / 2 - m * 0.8, h, { ...box, color: pal.b }).svg + tb(b, half + cw / 2 + m * 0.2, y, half - cw / 2 - m * 0.8, h, { ...box, color: mix(alt, '#000000', 0.2) }).svg
  })
  if (!S.land) o += t1(v.source, m, H - 108 * s, { size: 22 * s, color: '#64748B', weight: 400, maxW: W - m * 2 })
  else o += t1(v.source, W / 2, H - 38 * s, { size: 21 * s, color: '#64748B', anchor: 'middle', weight: 400, maxW: W * 0.45 })
  return o + foot(c, pal.a, { y: H - (S.land ? 46 : 56) * s, w: 150 * s })
})

const bars = make('bars', 'দণ্ডচিত্র', 'নাম ও সংখ্যা দিলেই মাপমতো দণ্ড; সবচেয়ে বড়টি আলাদা রঙে', 'teal', [KICKER, TITLE, rows('প্রতি লাইনে: নাম | সংখ্যা', 7), f('unit', 'একক (সংখ্যার পরে)', { half: true }), SOURCE], { kicker: 'তথ্যচিত্র', title: 'নমুনা: **কোন মাসে** কত', rows: 'জানুয়ারি | ৪০\nফেব্রুয়ারি | ৬৫\nমার্চ | ৯০\nএপ্রিল | ৫৫\nমে | ৭৫', unit: '', source: 'নমুনা সংখ্যা, নিজের তথ্য ও সূত্র বসান' }, (v, c) => {
  const { W, H, s, pal } = c
  const S = shape(W, H)
  const m = 62 * s
  let o = rect(0, 0, W, H, mix(pal.c, '#ffffff', 0.45)) + rect(0, 0, 16 * s, H, pal.b)
  o += t1(v.kicker, m, m + 14 * s, { size: 30 * s, color: pal.b, weight: 700, maxW: W * 0.6 })
  const a = tb(v.title, m, m + 28 * s, W - m * 2, S.land ? 110 * s : 210 * s, { max: 84 * s, min: 30 * s, color: pal.a, hi: pal.b, maxLines: 2, lh: 1.2 })
  o += a.svg
  const it = pairs(v.rows, 8)
  const top = a.bottom + 26 * s
  const h = (H - top - 150 * s) / Math.max(1, it.length)
  const vals = it.map(([, n]) => Math.max(0, num(n)))
  const max = Math.max(1e-9, ...vals)
  const nw = Math.min(W * 0.27, Math.max(0, ...it.map(([k]) => tw(k, Math.min(36 * s, h * 0.42), F.bn, 600))) + 20 * s)
  const label = it.map(([, n]) => `${bnDigits(n)}${v.unit ? ` ${v.unit}` : ''}`)
  const fs = Math.min(42 * s, h * 0.46)
  const lw = Math.max(0, ...label.map((t) => tw(t, fs, F.bn, 700))) + 26 * s
  const full = W - m * 2 - nw - lw
  it.forEach(([k], i) => {
    const y = top + i * h
    const bh = Math.min(h * 0.62, 84 * s)
    const w = (vals[i] / max) * full
    const best = vals[i] === max
    o += t1(k, m + nw - 20 * s, y + h / 2 + 12 * s, { size: Math.min(36 * s, h * 0.42), color: '#334155', anchor: 'end', maxW: nw - 20 * s, weight: 600 })
    const r = Math.min(12 * s, w / 2)
    o += `<path d="M${m + nw} ${y + (h - bh) / 2}h${w - r}a${r} ${r} 0 0 1 ${r} ${r}v${bh - r * 2}a${r} ${r} 0 0 1 -${r} ${r}h-${w - r}z" fill="${best ? pal.b : mix(pal.b, '#ffffff', 0.5)}"/>`
    o += t1(label[i], m + nw + w + 14 * s, y + h / 2 + fs * 0.35, { size: fs, color: pal.a, weight: 700 })
  })
  o += rect(m + nw - 2 * s, top, 3 * s, h * it.length, mix(pal.a, '#ffffff', 0.5))
  return o + t1(v.source, m, H - 112 * s, { size: 23 * s, color: '#64748B', weight: 400, maxW: W - m * 2 }) + foot(c, pal.a, { y: H - 56 * s })
})

const ring = make('ring', 'শতাংশের বলয়', 'একটি শতাংশকে বড় বলয়ে দেখানো, পাশে ব্যাখ্যা', 'begun', [KICKER, f('pct', 'শতাংশ (০-১০০)', { type: 'number', half: true }), f('label', 'বলয়ের ভেতরের লেখা', { half: true }), TITLE, TEXT, SOURCE], { kicker: 'এক সংখ্যায়', pct: '৭০', label: 'নমুনা', title: 'প্রতি ১০ জনে **৭ জন**', text: 'সংখ্যাটি কার, কোথায় ও কবে, এখানে লিখুন।', source: 'নমুনা সংখ্যা, নিজের তথ্য ও সূত্র বসান' }, (v, c) => {
  const { W, H, s, pal } = c
  const S = shape(W, H)
  const m = 62 * s
  let o = rect(0, 0, W, H, lin(c, [[0, pal.a], [1, mix(pal.a, '#000000', 0.45)]])) + rect(0, 0, W, H, rad(c, [[0, pal.b, 0.75], [1, pal.b, 0]], S.land ? 0.25 : 0.5, S.land ? 0.45 : 0.32, 0.6))
  const r = S.land ? H * 0.3 : Math.min(W * 0.34, H * 0.21)
  const cx = S.land ? W * 0.26 : W / 2
  const cy = S.land ? H * 0.46 : r + 170 * s
  const k = Math.max(0, Math.min(100, num(v.pct || '0'))) / 100
  const len = Math.PI * 2 * r
  const sw = r * 0.27
  o += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="rgba(255,255,255,.15)" stroke-width="${sw}"/>`
  if (k > 0) o += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${pal.acc}" stroke-width="${sw}" stroke-linecap="${k < 1 ? 'round' : 'butt'}" stroke-dasharray="${k * len} ${len}" transform="rotate(-90 ${cx} ${cy})"/>`
  o += t1(`${bnDigits(v.pct || '0')}%`, cx, cy + r * 0.17, { size: r * 0.56, color: '#FFFFFF', anchor: 'middle', weight: 700, maxW: r * 1.45 }) + t1(v.label, cx, cy + r * 0.44, { size: r * 0.15, color: 'rgba(255,255,255,.85)', anchor: 'middle', maxW: r * 1.15 })
  o += pill(v.kicker, m, m * 0.8, { size: 29 * s, bg: pal.acc, ink: pal.accInk, r: 8 * s }).svg
  const t: Box = S.land ? { x: W * 0.52, y: m, w: W * 0.48 - m, h: H - m - 150 * s } : { x: m, y: cy + r * 1.28 + 20 * s, w: W - m * 2, h: H - cy - r * 1.28 - 170 * s }
  const al = S.land ? ('start' as const) : ('middle' as const)
  const a = tb(v.title, t.x, t.y, t.w, t.h * 0.62, { max: 104 * s, min: 32 * s, color: '#FFFFFF', hi: pal.acc, align: al, valign: S.land ? 'middle' : 'top', maxLines: 3, lh: 1.18 })
  o += a.svg + tb(v.text, t.x, a.bottom + 16 * s, t.w, t.y + t.h - a.bottom - 16 * s, { max: 37 * s, min: 18 * s, color: 'rgba(255,255,255,.9)', weight: 400, align: al, lh: 1.42 }).svg
  return o + t1(v.source, S.land ? t.x : W / 2, H - 108 * s, { size: 22 * s, color: 'rgba(255,255,255,.7)', weight: 400, anchor: al, maxW: t.w }) + foot(c, '#FFFFFF', { y: H - 56 * s })
})

const rickshaw = make('rickshaw', 'রিকশাচিত্র', 'রিকশার পেছনের ছবির রঙে: ফুল, পাতা, চড়া রঙের পাড়', 'lal', [KICKER, TITLE, TEXT, PHOTO, FOCUS], { kicker: 'বাংলার রং', title: 'চাকা ঘোরে, **শহর চলে**', text: 'রং, ফুল আর মানুষের গল্প' }, (v, c) => {
  const { W, H, s, pal } = c
  const S = shape(W, H)
  const green = '#0B8F4D'
  const yel = '#FFD21F'
  let o = rect(0, 0, W, H, pal.b)
  const e = 84 * s
  // the painted border: scallops with a flower in every other one
  const petal = (x: number, y: number, r: number, a: string, b: string) => Array.from({ length: 6 }, (_, i) => disc(x + Math.cos((i * Math.PI) / 3) * r * 0.58, y + Math.sin((i * Math.PI) / 3) * r * 0.58, r * 0.4, a)).join('') + disc(x, y, r * 0.34, b)
  const side = (n: number, at: (k: number) => [number, number]) => {
    for (let i = 0; i <= n; i++) {
      const [x, y] = at(i / n)
      o += disc(x, y, e * 0.62, i % 2 ? green : yel) + (i % 2 ? petal(x, y, e * 0.42, '#FF6FA5', yel) : petal(x, y, e * 0.36, pal.b, '#FFFFFF'))
    }
  }
  const nx = Math.round((W - e) / (e * 1.15))
  const ny = Math.round((H - e) / (e * 1.15))
  side(nx, (k) => [e / 2 + k * (W - e), e / 2])
  side(nx, (k) => [e / 2 + k * (W - e), H - e / 2])
  side(ny, (k) => [e / 2, e / 2 + k * (H - e)])
  side(ny, (k) => [W - e / 2, e / 2 + k * (H - e)])
  const b: Box = { x: e * 1.15, y: e * 1.15, w: W - e * 2.3, h: H - e * 2.3 }
  o += rr(b, 26 * s, '#FFF6DA', `stroke="${green}" stroke-width="${10 * s}"`) + rr({ x: b.x + 14 * s, y: b.y + 14 * s, w: b.w - 28 * s, h: b.h - 28 * s }, 18 * s, 'none', `stroke="${pal.b}" stroke-width="${4 * s}"`)
  const q = 44 * s
  const p: Box = S.land ? { x: b.x + b.w * 0.56, y: b.y + q, w: b.w * 0.44 - q, h: b.h - q * 2 } : { x: b.x + q, y: b.y + q, w: b.w - q * 2, h: b.h * 0.46 }
  // the arch of a painted panel
  const arch = `<path d="M${p.x} ${p.y + p.h}V${p.y + p.h * 0.38}C${p.x} ${p.y + p.h * 0.1} ${p.x + p.w * 0.3} ${p.y + p.h * 0.12} ${p.x + p.w / 2} ${p.y}C${p.x + p.w * 0.7} ${p.y + p.h * 0.12} ${p.x + p.w} ${p.y + p.h * 0.1} ${p.x + p.w} ${p.y + p.h * 0.38}V${p.y + p.h}Z"`
  o += pic(c, v.photo, p, { focus: v.focus, clip: `${arch}/>` }) + `${arch} fill="none" stroke="${yel}" stroke-width="${12 * s}"/>${arch} fill="none" stroke="${green}" stroke-width="${4 * s}"/>`
  const t: Box = S.land ? { x: b.x + q, y: b.y + q, w: b.w * 0.56 - q * 1.8, h: b.h - q * 2 - 66 * s } : { x: b.x + q, y: p.y + p.h + 18 * s, w: b.w - q * 2, h: b.y + b.h - p.y - p.h - 18 * s - 106 * s }
  const al = S.land ? ('start' as const) : ('middle' as const)
  o += t1(v.kicker, S.land ? t.x : W / 2, t.y + 34 * s, { size: 34 * s, color: green, weight: 700, anchor: al, maxW: t.w })
  const a = tb(v.title, t.x, t.y + 46 * s, t.w, (t.h - 46 * s) * 0.76, { max: 108 * s, min: 32 * s, color: mix(pal.b, '#000000', 0.15), hi: green, align: al, fam: F.bnSerif, maxLines: 3, lh: 1.18, stroke: yel, strokeW: 9 * s })
  o += a.svg + tb(v.text, t.x, a.bottom + 8 * s, t.w, t.y + t.h - a.bottom - 8 * s, { max: 34 * s, min: 17 * s, color: '#292524', weight: 600, align: al }).svg
  const ly = b.y + b.h - q - brandLogoH(150 * s)
  return o + brandLogo(c, b.x + q, ly, 150 * s, pal.b) + t1(site(c), S.land ? t.x + t.w : b.x + b.w - q, ly + 30 * s, { size: 24 * s, color: green, anchor: 'end', fam: F.en, weight: 700 })
})

const alpona = make('alpona', 'আলপনার শুভেচ্ছা', 'গোল আলপনার ভেতরে শুভেচ্ছা: উৎসব, দিবস, নববর্ষ', 'lal', [KICKER, TITLE, TEXT, f('photo', 'মাঝের ছবি (না দিলে শুধু আলপনা)', { type: 'image' })], { kicker: 'সবাইকে', title: '**শুভ** নববর্ষ', text: 'নতুন বছর ভালো কাটুক' }, (v, c) => {
  const { W, H, s, pal } = c
  const S = shape(W, H)
  let o = rect(0, 0, W, H, rad(c, [[0, mix(pal.b, '#ffffff', 0.06)], [1, pal.a]], S.land ? 0.72 : 0.5, S.land ? 0.5 : 0.36, 0.85))
  const cx = S.land ? W * 0.73 : W / 2
  const cy = S.land ? H * 0.5 : H * 0.35
  const R = S.land ? H * 0.42 : Math.min(W * 0.43, H * 0.3)
  const wh = '#FFF8EA'
  const around = (n: number, off: number, g: (a: number) => string) => Array.from({ length: n }, (_, i) => `<g transform="translate(${cx.toFixed(1)} ${cy.toFixed(1)}) rotate(${((i + off) * 360) / n})">${g(i)}</g>`).join('')
  const leaf = (a: number, b: number, w: number) => `M0 ${-a}C${w} ${-(a * 0.6 + b * 0.4)} ${w} ${-(a * 0.3 + b * 0.7)} 0 ${-b}C${-w} ${-(a * 0.3 + b * 0.7)} ${-w} ${-(a * 0.6 + b * 0.4)} 0 ${-a}Z`
  o += around(24, 0, () => `<path d="${leaf(R * 0.86, R * 1.02, R * 0.055)}" fill="${wh}"/><circle cy="${-R * 1.07}" r="${R * 0.016}" fill="${pal.acc}"/>`)
  o += `<circle cx="${cx}" cy="${cy}" r="${R * 0.83}" fill="none" stroke="${wh}" stroke-width="${R * 0.012}"/><circle cx="${cx}" cy="${cy}" r="${R * 0.8}" fill="none" stroke="${pal.acc}" stroke-width="${R * 0.012}" stroke-dasharray="${R * 0.03} ${R * 0.045}" stroke-linecap="round"/>`
  o += around(12, 0, () => `<path d="${leaf(R * 0.46, R * 0.76, R * 0.12)}" fill="none" stroke="${wh}" stroke-width="${R * 0.018}"/><path d="${leaf(R * 0.52, R * 0.7, R * 0.055)}" fill="${pal.acc}"/>`)
  o += around(12, 0.5, () => `<path d="M0 ${-R * 0.46}Q${R * 0.02} ${-R * 0.62} ${-R * 0.02} ${-R * 0.68}a${R * 0.035} ${R * 0.035} 0 1 1 ${R * 0.05} ${R * 0.03}" fill="none" stroke="${wh}" stroke-width="${R * 0.014}" stroke-linecap="round"/>`)
  o += disc(cx, cy, R * 0.44, wh)
  if (v.photo) o += photo(c, v.photo, cx - R * 0.41, cy - R * 0.41, R * 0.82, R * 0.82, { focus: 'top', clipSvg: `<circle cx="${cx}" cy="${cy}" r="${R * 0.41}"/>` })
  else o += around(8, 0, () => `<path d="${leaf(R * 0.06, R * 0.37, R * 0.12)}" fill="${pal.b}" opacity=".9"/>`) + disc(cx, cy, R * 0.09, pal.acc)
  const m = 66 * s
  const t: Box = S.land ? { x: m, y: m, w: cx - R * 1.12 - m * 1.3, h: H - m - 130 * s } : { x: m, y: cy + R * 1.13, w: W - m * 2, h: H - cy - R * 1.13 - 120 * s }
  const al = S.land ? ('start' as const) : ('middle' as const)
  const ax = S.land ? t.x : W / 2
  o += t1(v.kicker, ax, t.y + 34 * s, { size: 38 * s, color: pal.acc, anchor: al, weight: 600, maxW: t.w })
  const a = tb(v.title, t.x, t.y + 48 * s, t.w, (t.h - 48 * s) * 0.74, { max: 170 * s, min: 36 * s, color: wh, hi: pal.acc, align: al, valign: S.land ? 'middle' : 'top', fam: F.bnSerif, maxLines: 3, lh: 1.16 })
  o += a.svg + tb(v.text, t.x, a.bottom + 8 * s, t.w, t.y + t.h - a.bottom - 8 * s, { max: 40 * s, min: 18 * s, color: wh, weight: 400, align: al }).svg
  return o + foot(c, wh)
})

const note = make('note', 'খাতার পাতা', 'দাগটানা খাতায় টিক চিহ্ন দেওয়া তালিকা: পরামর্শ, করণীয়, প্রস্তুতি', 'sobuj', [KICKER, TITLE, rows('তালিকা (প্রতি লাইনে একটি)', 6)], { kicker: 'করণীয়', title: 'বেরোনোর আগে **মিলিয়ে নিন**', rows: 'জরুরি কাগজপত্র সঙ্গে আছে\nফোনে চার্জ আছে\nপানির বোতল নিয়েছেন\nপথের খবর জেনে নিয়েছেন\nবাড়ির কাউকে জানিয়েছেন' }, (v, c) => {
  const { W, H, s, pal } = c
  const S = shape(W, H)
  let o = rect(0, 0, W, H, lin(c, [[0, mix(pal.b, '#ffffff', 0.25)], [1, pal.a]]))
  const m = 60 * s
  const b: Box = { x: m, y: m * 0.9, w: W - m * 2, h: H - m * 0.9 - 130 * s }
  let page = rr({ ...b, x: b.x + 10 * s, y: b.y + 12 * s }, 18 * s, '#E7E5E4') + rr(b, 18 * s, '#FFFEF9', shade(c, 18, 12, 0.35))
  const red = b.x + 116 * s
  const q = 40 * s
  const tx = red + 28 * s
  const cols = S.land ? 2 : 1
  const a = tb(v.title, tx, b.y + q * 0.7 + 48 * s, b.x + b.w - tx - q, S.land ? 120 * s : 200 * s, { max: 84 * s, min: 30 * s, color: pal.a, hiBg: mix(pal.acc, '#ffffff', 0.3), hiInk: pal.a, maxLines: 2, lh: 1.24 })
  const it = lines(v.rows).slice(0, 8)
  const top = a.bottom + 26 * s
  const n = Math.ceil(it.length / cols)
  const h = Math.min(140 * s, (b.y + b.h - top - 20 * s) / Math.max(1, n))
  for (let y = top; y < b.y + b.h - 10 * s; y += h) page += line(b.x + 4 * s, y, b.x + b.w - 4 * s, y, '#BFDBFE', 2.5 * s)
  page += line(red, b.y, red, b.y + b.h, '#FCA5A5', 3 * s)
  for (let i = 0, k = Math.floor(b.h / (92 * s)); i < k; i++) page += disc(b.x + 40 * s, b.y + (i + 0.5) * (b.h / k), 14 * s, mix(pal.b, '#ffffff', 0.1))
  page += t1(v.kicker, tx, b.y + q * 0.7 + 34 * s, { size: 33 * s, color: pal.b, weight: 700, maxW: b.w * 0.6 }) + a.svg
  const cw = (b.x + b.w - tx - q * 0.6) / cols
  const z = Math.min(48 * s, h * 0.5)
  it.forEach((t, i) => {
    const x = tx + Math.floor(i / n) * cw
    const y = top + (i % n) * h
    page += rr({ x, y: y + (h - z) / 2, w: z, h: z }, z * 0.2, '#FFFFFF', `stroke="${pal.b}" stroke-width="${4 * s}"`)
    page += `<path d="M${x + z * 0.18} ${y + h / 2}l${z * 0.24} ${z * 0.26}l${z * 0.5} ${-z * 0.68}" fill="none" stroke="${pal.b}" stroke-width="${z * 0.17}" stroke-linecap="round" stroke-linejoin="round"/>`
    page += tb(t, x + z + 22 * s, y, cw - z - 40 * s, h * 0.96, { max: Math.min(44 * s, h * 0.42), min: 17 * s, color: '#1F2937', weight: 600, valign: 'middle', maxLines: 2, lh: 1.25 }).svg
  })
  return o + page + foot(c, '#FFFFFF')
})

const receipt = make('receipt', 'বাজারের রসিদ', 'রসিদের কাগজে দামের তালিকা; চাইলে যোগফল নিজে বসে', 'komla', [KICKER, TITLE, rows('প্রতি লাইনে: পণ্য | দাম', 7), f('unit', 'একক', { half: true }), f('sum', 'মোট যোগফল দেখান', { type: 'toggle', half: true }), SOURCE], { kicker: 'বাজারদর', title: 'আজ **কত খরচ?**', rows: 'পণ্য এক | ১০০\nপণ্য দুই | ২০০\nপণ্য তিন | ৩০০\nপণ্য চার | ৪০০', unit: 'টাকা', sum: '1', source: 'নমুনা দাম, নিজের তথ্য ও সূত্র বসান' }, (v, c) => {
  const { W, H, s, pal } = c
  const S = shape(W, H)
  let o = rect(0, 0, W, H, lin(c, [[0, mix(pal.b, pal.acc, 0.35)], [1, pal.b]])) + dots(0, 0, W, H, 52 * s, 4 * s, 'rgba(255,255,255,.16)')
  const m = 60 * s
  const b: Box = S.land ? { x: W * 0.44, y: 26 * s, w: W * 0.56 - m, h: H - 60 * s } : { x: m * 1.3, y: H * 0.23, w: W - m * 2.6, h: H * 0.77 - 125 * s }
  const z = 26 * s
  const pts: [number, number][] = [[b.x, b.y]]
  const n = Math.round(b.w / z)
  for (let i = 0; i <= n; i++) pts.push([b.x + (i * b.w) / n, b.y + (i % 2 ? 14 * s : 0)])
  for (let i = n; i >= 0; i--) pts.push([b.x + (i * b.w) / n, b.y + b.h - (i % 2 ? 14 * s : 0)])
  o += poly(pts, '#FFFEFA', shade(c, 18, 12, 0.35))
  const hd: Box = S.land ? { x: m, y: m, w: b.x - m * 1.8, h: H - m - 170 * s } : { x: m, y: m * 0.7, w: W - m * 2, h: b.y - m }
  o += t1(v.kicker, hd.x, hd.y + 30 * s, { size: 34 * s, color: pal.a, weight: 700, maxW: hd.w }) + tb(v.title, hd.x, hd.y + 42 * s, hd.w, hd.h - 42 * s, { max: 120 * s, min: 34 * s, color: '#FFFFFF', hi: pal.a, valign: S.land ? 'middle' : 'top', maxLines: S.land ? 4 : 2, lh: 1.18 }).svg
  const it = pairs(v.rows, 9)
  const q = 44 * s
  const lh = brandLogoH(170 * s)
  o += brandLogo(c, b.x + b.w / 2, b.y + 42 * s, 170 * s, '#1C1917', 'middle') + t1(today(), b.x + b.w / 2, b.y + 42 * s + lh + 38 * s, { size: 24 * s, color: '#57534E', anchor: 'middle', weight: 400 })
  const top = b.y + 42 * s + lh + 60 * s
  const total = v.sum === '1' || v.sum === 'true'
  const bot = b.y + b.h - (total ? 200 * s : 90 * s)
  const dash = `stroke-dasharray="${10 * s} ${9 * s}"`
  o += line(b.x + q, top, b.x + b.w - q, top, '#A8A29E', 3 * s, dash)
  const h = Math.min(120 * s, (bot - top) / Math.max(1, it.length))
  const fs = Math.min(42 * s, h * 0.5)
  const u = v.unit ? ` ${v.unit}` : ''
  it.forEach(([k, d], i) => {
    const y = top + (i + 0.5) * h + fs * 0.36
    const p = d ? `${bnDigits(d)}${/\d|[০-৯]/.test(d) ? u : ''}` : ''
    const pw = tw(p, fs, F.bn, 700)
    const kw = Math.min(tw(k, fs, F.bn, 600), b.w - q * 2 - pw - 40 * s)
    o += t1(k, b.x + q, y, { size: fs, color: '#1C1917', weight: 600, maxW: b.w - q * 2 - pw - 40 * s }) + t1(p, b.x + b.w - q, y, { size: fs, color: '#1C1917', anchor: 'end', weight: 700 })
    const gap = b.w - q * 2 - pw - kw
    if (gap > 50 * s) o += line(b.x + q + kw + 14 * s, y - 4 * s, b.x + b.w - q - pw - 14 * s, y - 4 * s, '#D6D3D1', 3 * s, `stroke-dasharray="${2 * s} ${10 * s}" stroke-linecap="round"`)
  })
  if (total) {
    const y = top + it.length * h + 10 * s
    const add = Math.round(it.reduce((x, [, d]) => x + num(d), 0) * 100) / 100
    o += line(b.x + q, y, b.x + b.w - q, y, '#1C1917', 4 * s) + t1('মোট', b.x + q, y + 74 * s, { size: 54 * s, color: '#1C1917', weight: 700 }) + t1(`${bnDigits(add.toLocaleString('en-IN'))}${u}`, b.x + b.w - q, y + 74 * s, { size: 62 * s, color: pal.b, anchor: 'end', weight: 700, maxW: b.w * 0.6 })
  }
  o += t1(v.source, b.x + b.w / 2, b.y + b.h - 36 * s, { size: 22 * s, color: '#78716C', anchor: 'middle', weight: 400, maxW: b.w - q * 2 })
  return S.land ? o + brandLogo(c, m, H - 100 * s, 170 * s, '#FFFFFF') : o + foot(c, '#FFFFFF')
})

const neon = make('neon', 'নিয়ন সাইন', 'রাতের দেয়ালে জ্বলা নিয়ন আলো: বিনোদন, রাতের আয়োজন, আজ রাতে', 'begun', [KICKER, TITLE, TEXT], { kicker: 'আজ রাতে', title: '**সরাসরি** গানের আসর', text: 'সময় ও কোথায় দেখবেন, লিখুন' }, (v, c) => {
  const { W, H, s, pal } = c
  const S = shape(W, H)
  let o = rect(0, 0, W, H, '#120B1C')
  // a brick wall in the dark
  const bw = 130 * s
  const bh = 52 * s
  for (let y = 0, r = 0; y < H; y += bh, r++) for (let x = r % 2 ? -bw / 2 : 0; x < W; x += bw) o += rr({ x: x + 3 * s, y: y + 3 * s, w: bw - 6 * s, h: bh - 6 * s }, 3 * s, mix('#2A1B3A', '#1A1026', ((r * 7 + Math.round(x / bw) * 3) % 5) / 5))
  const hot = mix(pal.b, '#FF2FA0', 0.55)
  const cold = mix(pal.acc, '#22E1FF', 0.55)
  o += rect(0, 0, W, H, rad(c, [[0, hot, 0.42], [1, '#07030C', 0.75]], 0.5, 0.45, 0.72))
  const m = 90 * s
  const b: Box = { x: m, y: m, w: W - m * 2, h: H - m - 160 * s }
  const lit = (col: string, w: number, shapeSvg: string) => `<g fill="none" stroke-linecap="round" stroke-linejoin="round"><g stroke="${col}" stroke-width="${w * 2.6}" opacity=".55" ${blurry(c, 14)}>${shapeSvg}</g><g stroke="${col}" stroke-width="${w}">${shapeSvg}</g><g stroke="#FFFFFF" stroke-width="${w * 0.34}" opacity=".9">${shapeSvg}</g></g>`
  o += lit(hot, 11 * s, `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="${50 * s}"/>`)
  const q = 60 * s
  const glow = blurry(c, 16)
  const words = (t: string | undefined, x: number, y: number, w: number, h: number, max: number, col: string, hi: string, fam = F.bn) => {
    const g = tb(t, x, y, w, h, { max, min: 24 * s, color: col, hi, align: 'middle', valign: 'middle', maxLines: 4, lh: 1.24, fam })
    return `<g opacity=".95" ${glow}>${g.svg}</g>${tb(t, x, y, w, h, { max, min: 24 * s, color: mix(col, '#ffffff', 0.72), hi: mix(hi, '#ffffff', 0.62), align: 'middle', valign: 'middle', maxLines: 4, lh: 1.24, fam }).svg}`
  }
  o += words(v.kicker, b.x + q, b.y + 30 * s, b.w - q * 2, 100 * s, 58 * s, cold, cold)
  if (!S.land) {
    const z = 60 * s
    const x = W / 2
    const y = b.y + b.h * 0.2
    o += lit(cold, 8 * s, `<path d="M${x - z * 0.5} ${y + z}V${y - z * 0.6}L${x + z * 0.8} ${y - z * 0.9}V${y + z * 0.7}"/><circle cx="${x - z * 0.8}" cy="${y + z}" r="${z * 0.3}"/><circle cx="${x + z * 0.5}" cy="${y + z * 0.7}" r="${z * 0.3}"/>`)
  }
  const ty = S.land ? b.y + 130 * s : b.y + b.h * 0.2 + 110 * s
  const th = b.y + b.h - ty - 130 * s
  o += words(v.title, b.x + q * 0.8, ty, b.w - q * 1.6, th, S.land ? 150 * s : 170 * s, hot, cold)
  o += tb(v.text, b.x + q, b.y + b.h - 120 * s, b.w - q * 2, 90 * s, { max: 38 * s, min: 18 * s, color: '#FFFFFF', align: 'middle', valign: 'middle', weight: 400, maxLines: 2 }).svg
  return o + foot(c, '#FFFFFF', { y: H - 76 * s })
})

export const STYLES: Template[] = [magazine, newspaper, swiss, glass, brutal, riso, retro, collage, ticket, chat, wall, timeline, versus, bars, ring, rickshaw, alpona, note, receipt, neon]
