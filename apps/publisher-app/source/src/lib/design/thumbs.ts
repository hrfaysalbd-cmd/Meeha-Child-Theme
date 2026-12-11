/**
 * r60 — থাম্বনেইল: video covers for YouTube / Facebook (1280×720 first, and
 * the same design at 1080 square, portrait and story for reels).
 * Big words, a face, strong contrast: readable on a phone at thumb size.
 */
import type { DField, Template } from './engine'
import { F, brandLogo, circlePhoto, lin, mix, on, photo, pill, poly, rad, rect, shape, site, star, t1, tb, type DCtx, type Values } from './kit'

const SZ = ['yt', 'fhd', 'sq', 'pt', 'story']

const FOCUS: DField = {
  key: 'focus',
  label: 'ছবির কোন অংশ',
  type: 'select',
  half: true,
  options: [
    { value: 'top', label: 'ওপর (মুখ)' },
    { value: 'center', label: 'মাঝ' },
    { value: 'bottom', label: 'নিচ' },
  ],
}
const HI: DField = {
  key: 'hi',
  label: 'চিহ্নিত শব্দ',
  type: 'select',
  half: true,
  options: [
    { value: 'color', label: 'রঙিন অক্ষর' },
    { value: 'box', label: 'রঙিন বাক্সে' },
  ],
}
const TITLE: DField = { key: 'title', label: 'শিরোনাম (৩–৮ শব্দ ভালো)', type: 'textarea', rows: 2, mark: true, help: 'যে শব্দে চোখ আটকাবে তা ** ** দিয়ে চিহ্নিত করুন।' }
const PHOTO: DField = { key: 'photo', label: 'ছবি (মুখ)', type: 'image', cutout: true, help: '“পেছন মুছুন” চাপলে মানুষটি কেটে ডিজাইনের ওপর দাঁড়িয়ে যায়।' }
const LOGO: DField = { key: 'logo', label: 'মিহার লোগো দেখান', type: 'toggle', half: true }

const isCut = (src: string | undefined) => !!src && src.startsWith('data:image/png')

function headline(c: DCtx, v: Values, x: number, y: number, w: number, h: number, o: { color?: string; max?: number; align?: 'start' | 'middle' | 'end'; valign?: 'top' | 'middle' | 'bottom'; fam?: string; stroke?: string } = {}) {
  const box = v.hi === 'box'
  return tb(v.title, x, y, w, h, {
    max: o.max ?? (shape(c.W, c.H).land ? 175 : 150) * c.s,
    min: 34 * c.s,
    lh: 1.14,
    color: o.color ?? '#FFFFFF',
    hi: c.pal.acc,
    hiBg: box ? c.pal.acc : undefined,
    hiInk: c.pal.accInk,
    align: o.align,
    valign: o.valign ?? 'middle',
    fam: o.fam ?? F.bn,
    weight: 700,
    shadow: !box && !o.stroke,
    stroke: o.stroke,
    maxLines: 4,
  })
}

/** A person: cut-out stands on the bottom with a glow; a normal photo fills the box. */
function hero(c: DCtx, src: string | undefined, x: number, y: number, w: number, h: number, focus?: string, glow = true) {
  if (isCut(src)) {
    const g = glow ? `<ellipse cx="${x + w / 2}" cy="${y + h * 0.62}" rx="${w * 0.48}" ry="${h * 0.5}" fill="${rad(c, [[0, c.pal.acc, 0.55], [1, c.pal.acc, 0]])}"/>` : ''
    return g + photo(c, src, x, y, w, h, { cut: true, focus })
  }
  return photo(c, src, x, y, w, h, { focus: focus || 'top' })
}

// ---- 1 · বড় শিরোনাম ও মুখ -------------------------------------------------
const bold: Template = {
  key: 'th-bold',
  cat: 'thumb',
  name: 'বড় শিরোনাম ও মুখ',
  about: 'এক পাশে মুখ, অন্য পাশে বিশাল লেখা — সবচেয়ে বেশি ক্লিক পাওয়া ধরন',
  sizes: SZ,
  isNew: true,
  fields: [TITLE, { key: 'tag', label: 'ট্যাগ', type: 'text', half: true, placeholder: 'যেমন: বিশেষ প্রতিবেদন' }, LOGO, PHOTO, FOCUS, HI],
  defaults: () => ({ title: 'চালের দাম **হঠাৎ কেন** বাড়ল?', tag: 'অনুসন্ধান', logo: '1', focus: 'top', hi: 'color' }),
  draw(v, c) {
    const { W, H, pal } = c
    const S = shape(W, H)
    let o = rect(0, 0, W, H, lin(c, [[0, pal.a], [1, pal.b]], 0, 0, 1, 1))
    o += `<circle cx="${W * 0.78}" cy="${H * 0.45}" r="${Math.max(W, H) * 0.42}" fill="${rad(c, [[0, '#ffffff', 0.18], [1, '#ffffff', 0]])}"/>`
    if (S.land) {
      const pw = W * 0.56
      o += hero(c, v.photo, W - pw, isCut(v.photo) ? H * 0.06 : 0, pw, isCut(v.photo) ? H * 0.94 : H, v.focus)
      if (!isCut(v.photo)) o += rect(W - pw, 0, pw * 0.6, H, lin(c, [[0, pal.a, 1], [1, pal.a, 0]], 0, 0, 1, 0))
      o += rect(0, H - 14 * c.s, W, 14 * c.s, pal.acc)
      const tg = pill(v.tag, 46 * c.s, 40 * c.s, { size: 34 * c.s, bg: '#E11D2A', ink: '#fff', r: 8 * c.s })
      o += tg.svg
      o += headline(c, v, 46 * c.s, 120 * c.s, W * 0.56, H - 190 * c.s).svg
      if (on(v.logo)) o += brandLogo(c, W - 40 * c.s, 34 * c.s, 200 * c.s, '#FFFFFF', 'end')
    } else {
      const ph = H * (S.tall ? 0.58 : 0.55)
      o += hero(c, v.photo, 0, 0, W, ph, v.focus)
      o += rect(0, ph * 0.55, W, ph * 0.45 + 2, lin(c, [[0, pal.a, 0], [1, pal.a, 1]], 0, 0, 0, 1))
      o += rect(0, H - 16 * c.s, W, 16 * c.s, pal.acc)
      o += pill(v.tag, W / 2, ph - 40 * c.s, { size: 38 * c.s, bg: '#E11D2A', ink: '#fff', anchor: 'middle', r: 8 * c.s }).svg
      o += headline(c, v, 50 * c.s, ph + 50 * c.s, W - 100 * c.s, H - ph - 140 * c.s, { align: 'middle' }).svg
      if (on(v.logo)) o += brandLogo(c, W - 40 * c.s, 40 * c.s, 200 * c.s, '#FFFFFF', 'end')
    }
    return o
  },
}

// ---- 2 · ব্রেকিং ----------------------------------------------------------
const breaking: Template = {
  key: 'th-breaking',
  cat: 'thumb',
  name: 'ব্রেকিং লাল পাটা',
  about: 'পুরো ছবির ওপর লাল-কালো পাটায় জরুরি খবর',
  sizes: SZ,
  pal: 'lal',
  fields: [{ key: 'label', label: 'লেবেল', type: 'text', half: true }, { key: 'time', label: 'সময়/তারিখ', type: 'text', half: true }, TITLE, { key: 'photo', label: 'ছবি', type: 'image' }, FOCUS, LOGO],
  defaults: () => ({ label: 'ব্রেকিং', time: '', title: 'রাজধানীতে **ভয়াবহ আগুন**, নিয়ন্ত্রণে ১২ ইউনিট', logo: '1', focus: 'center' }),
  draw(v, c) {
    const { W, H, pal } = c
    const S = shape(W, H)
    let o = photo(c, v.photo, 0, 0, W, H, { focus: v.focus, bg: '#1f2937' })
    o += rect(0, 0, W, H, lin(c, [[0, '#000', 0.05], [0.45, '#000', 0.15], [1, '#000', 0.85]], 0, 0, 0, 1))
    const bh = S.land ? H * 0.42 : H * 0.34
    const by = H - bh - 26 * c.s
    o += poly([[0, by], [W * (S.land ? 0.92 : 1), by], [W * (S.land ? 0.88 : 1), H], [0, H]], pal.b)
    o += rect(0, by - 12 * c.s, W * (S.land ? 0.6 : 1), 12 * c.s, pal.acc)
    const lb = pill(v.label || 'ব্রেকিং', 40 * c.s, by - 96 * c.s, { size: 46 * c.s, bg: '#FFFFFF', ink: pal.b, r: 6 * c.s, h: 78 * c.s })
    o += lb.svg
    o += `<circle cx="${40 * c.s + lb.w + 34 * c.s}" cy="${by - 57 * c.s}" r="${14 * c.s}" fill="#FFFFFF"/>`
    o += t1(v.time, 40 * c.s + lb.w + 64 * c.s, by - 42 * c.s, { size: 38 * c.s, color: '#FFFFFF', weight: 600 })
    o += tb(v.title, 40 * c.s, by + 24 * c.s, W * (S.land ? 0.82 : 1) - 80 * c.s, bh - 30 * c.s, { max: 110 * c.s, min: 34 * c.s, color: '#FFFFFF', hi: pal.acc, lh: 1.16, valign: 'middle', maxLines: 3 }).svg
    if (on(v.logo)) o += brandLogo(c, W - 40 * c.s, 36 * c.s, 190 * c.s, '#FFFFFF', 'end')
    return o
  },
}

// ---- 3 · তুলনা (বনাম) ------------------------------------------------------
const vs: Template = {
  key: 'th-vs',
  cat: 'thumb',
  name: 'দুই পক্ষ — বনাম',
  about: 'দুই ছবি তির্যকভাবে ভাগ, মাঝে “বনাম”, নিচে প্রশ্ন',
  sizes: SZ,
  isNew: true,
  fields: [
    TITLE,
    { key: 'photo', label: 'বাঁয়ের ছবি', type: 'image', cutout: true, half: true },
    { key: 'photo2', label: 'ডানের ছবি', type: 'image', cutout: true, half: true },
    { key: 'name1', label: 'বাঁয়ের নাম', type: 'text', half: true },
    { key: 'name2', label: 'ডানের নাম', type: 'text', half: true },
    { key: 'vs', label: 'মাঝের শব্দ', type: 'text', half: true },
    LOGO,
  ],
  defaults: () => ({ title: 'কার যুক্তি **বেশি শক্ত**?', name1: 'পক্ষ ক', name2: 'পক্ষ খ', vs: 'বনাম', logo: '1' }),
  draw(v, c) {
    const { W, H, pal } = c
    const S = shape(W, H)
    const red = '#C4161C'
    let o = ''
    const top = S.land ? 0 : H * 0.12
    const ph = S.land ? H * 0.78 : H * 0.6
    const left = [[0, top], [W * 0.56, top], [W * 0.44, top + ph], [0, top + ph]] as [number, number][]
    const right = [[W * 0.56, top], [W, top], [W, top + ph], [W * 0.44, top + ph]] as [number, number][]
    const P = (pts: [number, number][]) => `<path d="M${pts.map((p) => p.join(' ')).join('L')}Z"/>`
    o += rect(0, 0, W, H, '#0b0f1a')
    o += `<g>${poly(left, pal.b)}${poly(right, red)}</g>`
    o += photo(c, v.photo, 0, top, W * 0.56, ph, { clipSvg: P(left), cut: isCut(v.photo), focus: isCut(v.photo) ? 'left' : 'top', ph: false })
    o += photo(c, v.photo2, W * 0.44, top, W * 0.56, ph, { clipSvg: P(right), cut: isCut(v.photo2), focus: isCut(v.photo2) ? 'right' : 'top', ph: false })
    o += `<path d="M${W * 0.56} ${top}L${W * 0.44} ${top + ph}" stroke="#FFFFFF" stroke-width="${10 * c.s}"/>`
    const r = 92 * c.s
    const cy = top + ph * 0.5
    o += `<circle cx="${W / 2}" cy="${cy}" r="${r + 10 * c.s}" fill="#FFFFFF"/><circle cx="${W / 2}" cy="${cy}" r="${r}" fill="${pal.acc}"/>`
    o += t1(v.vs || 'বনাম', W / 2, cy + 22 * c.s, { size: 64 * c.s, color: pal.accInk, anchor: 'middle', weight: 700, maxW: r * 1.7 })
    const ny = top + ph - 70 * c.s
    o += pill(v.name1, 36 * c.s, ny, { size: 36 * c.s, bg: '#FFFFFF', ink: pal.b, r: 8 * c.s }).svg
    o += pill(v.name2, W - 36 * c.s, ny, { size: 36 * c.s, bg: '#FFFFFF', ink: red, r: 8 * c.s, anchor: 'end' }).svg
    const ty = top + ph
    o += rect(0, ty, W, H - ty, '#0b0f1a')
    o += headline(c, v, 40 * c.s, ty + 10 * c.s, W - 80 * c.s, H - ty - 20 * c.s - (S.land ? 0 : 0), { align: 'middle', max: (S.land ? 96 : 110) * c.s }).svg
    if (on(v.logo)) o += brandLogo(c, S.land ? W - 30 * c.s : W / 2, S.land ? 26 * c.s : 30 * c.s, 170 * c.s, '#FFFFFF', S.land ? 'end' : 'middle')
    return o
  },
}

// ---- 4 · প্রশ্ন / ব্যাখ্যা -----------------------------------------------
const explain: Template = {
  key: 'th-explain',
  cat: 'thumb',
  name: 'কেন? কীভাবে? — ব্যাখ্যা',
  about: 'বিশাল প্রশ্ন-শব্দ, গোল দাগে চিহ্নিত ছবি, তীর',
  sizes: SZ,
  pal: 'sonali',
  isNew: true,
  fields: [{ key: 'q', label: 'বড় শব্দ', type: 'text', half: true, placeholder: 'কেন? / কীভাবে? / আসল সত্য' }, TITLE, PHOTO, FOCUS, LOGO],
  defaults: () => ({ q: 'কেন?', title: 'ডলারের দাম **বাড়ছেই**', logo: '1', focus: 'top' }),
  draw(v, c) {
    const { W, H, pal } = c
    const S = shape(W, H)
    let o = rect(0, 0, W, H, pal.a)
    o += rect(0, 0, W, H, rad(c, [[0, pal.b, 1], [1, pal.a, 1]], 0.3, 0.3, 0.9))
    const big = 260 * c.s
    if (S.land) {
      o += hero(c, v.photo, W * 0.5, H * 0.06, W * 0.5, H * 0.94, v.focus)
      o += `<ellipse cx="${W * 0.75}" cy="${H * 0.36}" rx="${W * 0.15}" ry="${H * 0.28}" fill="none" stroke="#E11D2A" stroke-width="${12 * c.s}" transform="rotate(-8 ${W * 0.75} ${H * 0.36})"/>`
      o += `<path d="M${W * 0.47} ${H * 0.3}C${W * 0.53} ${H * 0.18} ${W * 0.56} ${H * 0.2} ${W * 0.6} ${H * 0.28}" fill="none" stroke="#E11D2A" stroke-width="${12 * c.s}" stroke-linecap="round"/><path d="M${W * 0.585} ${H * 0.2}l${22 * c.s} ${40 * c.s}l${-44 * c.s} ${6 * c.s}z" fill="#E11D2A"/>`
      o += t1(v.q, 46 * c.s, 40 * c.s + big * 0.85, { size: big, color: pal.acc, weight: 700, maxW: W * 0.46, fam: F.bnSerif })
      o += headline(c, v, 46 * c.s, 60 * c.s + big, W * 0.46, H - big - 110 * c.s, { valign: 'top' }).svg
      if (on(v.logo)) o += brandLogo(c, 46 * c.s, H - 80 * c.s, 170 * c.s, '#FFFFFF')
    } else {
      o += hero(c, v.photo, 0, H * 0.3, W, H * 0.7, v.focus)
      o += rect(0, H * 0.7, W, H * 0.3, lin(c, [[0, pal.a, 0], [0.6, pal.a, 1]], 0, 0, 0, 1))
      o += t1(v.q, W / 2, 50 * c.s + big * 0.85, { size: big, color: pal.acc, weight: 700, maxW: W - 80 * c.s, anchor: 'middle', fam: F.bnSerif })
      o += headline(c, v, 50 * c.s, H * 0.68, W - 100 * c.s, H * 0.32 - 120 * c.s, { align: 'middle' }).svg
      if (on(v.logo)) o += brandLogo(c, W / 2, H - 80 * c.s, 170 * c.s, '#FFFFFF', 'middle')
    }
    return o
  },
}

// ---- 5 · টক শো / সাক্ষাৎকার ---------------------------------------------
const talk: Template = {
  key: 'th-talk',
  cat: 'thumb',
  name: 'টক শো ও সাক্ষাৎকার',
  about: 'অনুষ্ঠানের নাম, এক বা দুই অতিথি, পর্ব নম্বর',
  sizes: SZ,
  fields: [
    { key: 'show', label: 'অনুষ্ঠানের নাম', type: 'text', half: true },
    { key: 'ep', label: 'পর্ব', type: 'text', half: true, placeholder: 'পর্ব ১২' },
    TITLE,
    { key: 'photo', label: 'অতিথি ১', type: 'image', cutout: true, half: true },
    { key: 'photo2', label: 'অতিথি ২ (ঐচ্ছিক)', type: 'image', cutout: true, half: true },
    { key: 'name1', label: 'অতিথি ১-এর নাম ও পরিচয়', type: 'text', half: true },
    { key: 'name2', label: 'অতিথি ২-এর নাম ও পরিচয়', type: 'text', half: true },
    LOGO,
  ],
  defaults: () => ({ show: 'মিহা সংলাপ', ep: 'পর্ব ১', title: 'তরুণেরা **কেন** বিদেশে যেতে চায়?', name1: 'অতিথির নাম, পরিচয়', name2: '', logo: '1' }),
  draw(v, c) {
    const { W, H, pal } = c
    const S = shape(W, H)
    let o = rect(0, 0, W, H, lin(c, [[0, pal.a], [1, pal.b]], 0, 0, 1, 1))
    for (let i = 0; i < 7; i++) o += `<circle cx="${W / 2}" cy="${H * 1.1}" r="${(H * 0.25 + i * H * 0.14).toFixed(1)}" fill="none" stroke="#ffffff" stroke-opacity="${0.12 - i * 0.012}" stroke-width="${3 * c.s}"/>`
    const two = !!v.photo2
    const ph = S.land ? H * 0.78 : H * 0.5
    const pw = S.land ? W * (two ? 0.3 : 0.42) : W * (two ? 0.5 : 0.9)
    const py = H - ph
    if (S.land) {
      o += hero(c, v.photo, two ? 0 : W - pw, py, pw, ph, 'top', false)
      if (two) o += hero(c, v.photo2, W - pw, py, pw, ph, 'top', false)
    } else {
      o += hero(c, v.photo, two ? 0 : (W - pw) / 2, py, pw, ph, 'top', false)
      if (two) o += hero(c, v.photo2, W - pw, py, pw, ph, 'top', false)
    }
    o += rect(0, H - 90 * c.s, W, 90 * c.s, lin(c, [[0, '#000', 0], [1, '#000', 0.6]], 0, 0, 0, 1))
    const nm = (txt: string | undefined, x: number, anchor: 'start' | 'end') => pill(txt, x, H - 78 * c.s, { size: 28 * c.s, bg: pal.acc, ink: pal.accInk, r: 6 * c.s, anchor }).svg
    if (S.land) {
      if (two) {
        o += nm(v.name1, 24 * c.s, 'start')
        o += nm(v.name2, W - 24 * c.s, 'end')
      } else o += nm(v.name1, W - 24 * c.s, 'end')
    } else {
      o += nm(v.name1, 24 * c.s, 'start')
      if (two) o += nm(v.name2, W - 24 * c.s, 'end')
    }
    const cx = S.land ? (two ? W * 0.3 : 46 * c.s) : 50 * c.s
    const cw = S.land ? (two ? W * 0.4 : W * 0.52) : W - 100 * c.s
    const al = S.land && two ? 'middle' : S.land ? 'start' : 'middle'
    const sh = pill(v.show, al === 'middle' ? cx + cw / 2 : cx, 40 * c.s, { size: 40 * c.s, bg: '#FFFFFF', ink: pal.a, r: 8 * c.s, anchor: al === 'middle' ? 'middle' : 'start' })
    o += sh.svg
    o += t1(v.ep, al === 'middle' ? cx + cw / 2 : cx, 150 * c.s, { size: 32 * c.s, color: pal.acc, anchor: al === 'middle' ? 'middle' : 'start', weight: 600 })
    o += headline(c, v, cx, 176 * c.s, cw, (S.land ? H * 0.62 : H - ph - 200 * c.s), { align: al, valign: 'top', max: 100 * c.s }).svg
    if (on(v.logo)) o += brandLogo(c, W - 34 * c.s, 34 * c.s, 160 * c.s, '#FFFFFF', 'end')
    return o
  },
}

// ---- 6 · লাইভ ---------------------------------------------------------------
const live: Template = {
  key: 'th-live',
  cat: 'thumb',
  name: 'সরাসরি / লাইভ',
  about: 'লাল “লাইভ” ব্যাজ, স্থান ও সময়, ছবির ওপর শিরোনাম',
  sizes: SZ,
  fields: [TITLE, { key: 'place', label: 'স্থান', type: 'text', half: true }, { key: 'time', label: 'সময়', type: 'text', half: true }, { key: 'photo', label: 'ছবি', type: 'image' }, FOCUS, LOGO],
  defaults: () => ({ title: 'জাতীয় বাজেট **২০২৬-২৭** ঘোষণা', place: 'জাতীয় সংসদ', time: 'বিকেল ৩টা', logo: '1', focus: 'center' }),
  draw(v, c) {
    const { W, H, pal } = c
    let o = photo(c, v.photo, 0, 0, W, H, { focus: v.focus, bg: '#1f2937' })
    o += rect(0, 0, W, H, lin(c, [[0, '#000', 0.55], [0.35, '#000', 0.05], [0.6, '#000', 0.2], [1, '#000', 0.9]], 0, 0, 0, 1))
    const lv = pill('● লাইভ', 40 * c.s, 40 * c.s, { size: 44 * c.s, bg: '#E11D2A', ink: '#FFFFFF', r: 10 * c.s, h: 76 * c.s })
    o += lv.svg
    o += t1([v.place, v.time].filter(Boolean).join(' · '), 40 * c.s + lv.w + 24 * c.s, 92 * c.s, { size: 34 * c.s, color: '#FFFFFF', maxW: W - lv.w - 300 * c.s })
    o += rect(40 * c.s, H * 0.6 - 4 * c.s, 120 * c.s, 10 * c.s, pal.acc)
    o += headline(c, v, 40 * c.s, H * 0.6 + 20 * c.s, W - 80 * c.s, H * 0.4 - 60 * c.s, { valign: 'top', max: 104 * c.s }).svg
    if (on(v.logo)) o += brandLogo(c, W - 40 * c.s, 44 * c.s, 180 * c.s, '#FFFFFF', 'end')
    return o
  },
}

// ---- 7 · তথ্যচিত্র / অনুসন্ধান ---------------------------------------------
const docu: Template = {
  key: 'th-docu',
  cat: 'thumb',
  name: 'তথ্যচিত্র — সিনেমাটিক',
  about: 'কালো পাটির মাঝে ছবি, সেরিফ অক্ষরে নাম — অনুসন্ধানী ও ফিচার ভিডিও',
  sizes: SZ,
  pal: 'sonali',
  isNew: true,
  fields: [{ key: 'kicker', label: 'ওপরের ছোট লেখা', type: 'text', half: true }, TITLE, { key: 'photo', label: 'ছবি', type: 'image' }, FOCUS, LOGO],
  defaults: () => ({ kicker: 'মিহা অনুসন্ধান', title: 'নদী যেভাবে **হারিয়ে গেল**', logo: '1', focus: 'center' }),
  draw(v, c) {
    const { W, H, pal } = c
    const bar = H * 0.12
    let o = rect(0, 0, W, H, '#050505')
    o += photo(c, v.photo, 0, bar, W, H - bar * 2, { focus: v.focus, bg: '#262626', filter: undefined })
    o += rect(0, bar, W, H - bar * 2, lin(c, [[0, '#000', 0.1], [0.5, '#000', 0.25], [1, '#000', 0.75]], 0, 0, 0, 1))
    o += rect(0, bar, W, H - bar * 2, lin(c, [[0, '#000', 0.7], [0.55, '#000', 0]], 0, 0, 1, 0))
    o += t1(v.kicker, 50 * c.s, bar + 70 * c.s, { size: 34 * c.s, color: pal.acc, ls: 3 * c.s, weight: 600 })
    o += rect(50 * c.s, bar + 90 * c.s, 80 * c.s, 4 * c.s, pal.acc)
    o += tb(v.title, 50 * c.s, bar + 110 * c.s, W * (shape(W, H).land ? 0.62 : 0.9), H - bar * 2 - 150 * c.s, { max: 120 * c.s, min: 36 * c.s, color: '#F5EBD7', hi: pal.acc, fam: F.bnSerif, weight: 700, lh: 1.15, valign: 'bottom', shadow: true, maxLines: 4 }).svg
    if (on(v.logo)) o += brandLogo(c, W - 40 * c.s, bar * 0.3, 150 * c.s, '#D9B55B', 'end')
    o += t1(site(c), 50 * c.s, H - bar * 0.38, { size: 26 * c.s, color: '#A89C82', ls: 2 * c.s })
    return o
  },
}

// ---- 8 · বড় সংখ্যা -----------------------------------------------------------
const number: Template = {
  key: 'th-number',
  cat: 'thumb',
  name: 'বড় সংখ্যা',
  about: 'একটি চমকানো সংখ্যা (৭২%, ৫০০ কোটি) আর ছোট শিরোনাম',
  sizes: SZ,
  pal: 'teal',
  fields: [{ key: 'num', label: 'সংখ্যা', type: 'text', half: true, placeholder: '৭২%' }, { key: 'unit', label: 'সংখ্যার নিচে', type: 'text', half: true, placeholder: 'মানুষ ঋণগ্রস্ত' }, TITLE, PHOTO, FOCUS, LOGO],
  defaults: () => ({ num: '৭২%', unit: 'পরিবার ঋণ করে চলে', title: 'গ্রামের সংসার **কীভাবে** চলছে', logo: '1', focus: 'top' }),
  draw(v, c) {
    const { W, H, pal } = c
    const S = shape(W, H)
    let o = rect(0, 0, W, H, lin(c, [[0, pal.a], [1, pal.b]], 0, 0, 1, 1))
    for (let i = 0; i < 6; i++) o += star(W * (0.05 + i * 0.17), H * (0.1 + ((i * 37) % 80) / 100), 6 * c.s, '#ffffff')
    if (S.land) {
      o += hero(c, v.photo, W * 0.58, H * 0.1, W * 0.42, H * 0.9, v.focus)
      o += t1(v.num, 46 * c.s, H * 0.5, { size: 260 * c.s, color: pal.acc, weight: 700, maxW: W * 0.55, fam: F.bn })
      o += t1(v.unit, 52 * c.s, H * 0.5 + 64 * c.s, { size: 46 * c.s, color: '#FFFFFF', maxW: W * 0.55 })
      o += headline(c, v, 46 * c.s, H * 0.62, W * 0.55, H * 0.3, { max: 76 * c.s, valign: 'top' }).svg
      if (on(v.logo)) o += brandLogo(c, 46 * c.s, 40 * c.s, 170 * c.s, '#FFFFFF')
    } else {
      o += hero(c, v.photo, W * 0.2, H * 0.52, W * 0.8, H * 0.48, v.focus)
      o += t1(v.num, 50 * c.s, H * 0.3, { size: 280 * c.s, color: pal.acc, weight: 700, maxW: W - 100 * c.s })
      o += t1(v.unit, 56 * c.s, H * 0.3 + 70 * c.s, { size: 50 * c.s, color: '#FFFFFF', maxW: W - 100 * c.s })
      o += headline(c, v, 50 * c.s, H * 0.4, W * 0.62, H * 0.25, { max: 80 * c.s, valign: 'top' }).svg
      if (on(v.logo)) o += brandLogo(c, 50 * c.s, 44 * c.s, 170 * c.s, '#FFFFFF')
    }
    return o
  },
}

// ---- 9 · খবরের কাটিং + ছবি -------------------------------------------------
const clip: Template = {
  key: 'th-paper',
  cat: 'thumb',
  name: 'কাগজের কাটিং',
  about: 'খবরের কাগজের টুকরোর মতো শিরোনাম, পাশে ছবি — ব্যাখ্যা ও পর্যালোচনা',
  sizes: SZ,
  pal: 'nil',
  fields: [TITLE, { key: 'sub', label: 'ছোট লেখা', type: 'text' }, PHOTO, FOCUS, LOGO],
  defaults: () => ({ title: 'যে খবর **আড়ালে** থেকে গেল', sub: 'সপ্তাহের পর্যালোচনা', logo: '1', focus: 'top' }),
  draw(v, c) {
    const { W, H, pal } = c
    const S = shape(W, H)
    let o = rect(0, 0, W, H, mix(pal.c, '#ffffff', 0.3))
    o += hero(c, v.photo, S.land ? W * 0.52 : 0, S.land ? 0 : H * 0.42, S.land ? W * 0.48 : W, S.land ? H : H * 0.58, v.focus, false)
    const px = S.land ? 40 * c.s : 50 * c.s
    const py = S.land ? 60 * c.s : 80 * c.s
    const pw = S.land ? W * 0.56 : W - 100 * c.s
    const ph = S.land ? H - 120 * c.s : H * 0.46
    const jag = Array.from({ length: 24 }, (_, i) => [px + (pw * i) / 23, py + ph + (i % 2 ? 10 : -6) * c.s] as [number, number])
    o += `<g transform="rotate(-2 ${px + pw / 2} ${py + ph / 2})">${poly([[px, py], [px + pw, py], ...jag.reverse()], '#FFFDF6')}`
    o += rect(px + 30 * c.s, py + 34 * c.s, pw - 60 * c.s, 3 * c.s, '#111827')
    o += t1(v.sub, px + 30 * c.s, py + 86 * c.s, { size: 32 * c.s, color: pal.b, weight: 600, maxW: pw - 60 * c.s })
    o += tb(v.title, px + 30 * c.s, py + 110 * c.s, pw - 60 * c.s, ph - 150 * c.s, { max: 160 * c.s, min: 34 * c.s, color: '#111827', hi: '#111827', hiBg: pal.acc, hiInk: '#111827', fam: F.bnSerif, lh: 1.16, valign: 'middle', maxLines: 4 }).svg
    o += '</g>'
    if (on(v.logo)) o += brandLogo(c, W - 36 * c.s, 34 * c.s, 160 * c.s, S.land ? '#FFFFFF' : pal.b, 'end')
    return o
  },
}

// ---- 10 · গোল ছবি ও রিং ----------------------------------------------------
const ring: Template = {
  key: 'th-ring',
  cat: 'thumb',
  name: 'গোল ছবি ও আলোর রিং',
  about: 'মাঝে গোল ছবি, চারপাশে আলো — ব্যক্তিকেন্দ্রিক খবর',
  sizes: SZ,
  pal: 'begun',
  fields: [TITLE, { key: 'name', label: 'নাম/পরিচয়', type: 'text' }, { key: 'photo', label: 'ছবি', type: 'image' }, LOGO],
  defaults: () => ({ title: 'যাঁর হাত ধরে **বদলে গেল** গ্রাম', name: '', logo: '1' }),
  draw(v, c) {
    const { W, H, pal } = c
    const S = shape(W, H)
    let o = rect(0, 0, W, H, rad(c, [[0, pal.b], [1, pal.a]], 0.5, 0.4, 0.8))
    const r = S.land ? H * 0.3 : S.tall ? W * 0.28 : W * 0.22
    const cx = S.land ? W * 0.74 : W / 2
    const cy = S.land ? H * 0.5 : S.tall ? H * 0.34 : H * 0.36
    o += `<circle cx="${cx}" cy="${cy}" r="${r * 1.45}" fill="${rad(c, [[0, pal.acc, 0.45], [1, pal.acc, 0]])}"/>`
    o += circlePhoto(c, v.photo, cx, cy, r, [[10 * c.s, '#FFFFFF'], [16 * c.s, pal.acc]])
    o += pill(v.name, cx, cy + r + 34 * c.s, { size: 30 * c.s, bg: '#FFFFFF', ink: pal.a, anchor: 'middle', r: 8 * c.s }).svg
    if (S.land) o += headline(c, v, 46 * c.s, 60 * c.s, W * 0.5, H - 120 * c.s).svg
    else o += headline(c, v, 50 * c.s, cy + r + 110 * c.s, W - 100 * c.s, H - cy - r - 170 * c.s, { align: 'middle' }).svg
    if (on(v.logo)) o += brandLogo(c, S.land ? 46 * c.s : W / 2, S.land ? H - 80 * c.s : 40 * c.s, 160 * c.s, '#FFFFFF', S.land ? 'start' : 'middle')
    return o
  },
}

export const THUMBS: Template[] = [bold, breaking, vs, explain, talk, live, docu, number, clip, ring]
