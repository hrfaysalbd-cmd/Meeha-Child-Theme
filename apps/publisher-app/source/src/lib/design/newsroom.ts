/**
 * r60 — নিউজরুমের কার্ড: things a professional newsroom posts every week
 * that were not in the studio yet — একনজরে (key points), সংখ্যায় (stats),
 * ঘোষণা/বিজ্ঞপ্তি, সংশোধনী (an honest correction notice) and ফ্যাক্টচেক রায়.
 */
import type { Template } from './engine'
import { F, brandLogo, lin, lines, mix, photo, pill, rect, seal, shape, site, t1, tb } from './kit'
import { bnDate, bnDigits } from '../../brand/util'

const SZ = ['sq', 'pt', 'story', 'og']
const dl = (d: string | undefined) => (/^\d{4}-\d{2}-\d{2}/.test(d || '') ? bnDate(d) : d || '')

const glance: Template = {
  key: 'nr-glance',
  cat: 'newsroom',
  name: 'একনজরে — মূল কথা',
  about: 'একটি খবরের ৩–৬টি মূল কথা, নম্বর দেওয়া — শেয়ার হয় বেশি',
  sizes: SZ,
  pal: 'nil',
  isNew: true,
  fields: [
    { key: 'kicker', label: 'ওপরের লেখা', type: 'text', half: true },
    { key: 'date', label: 'তারিখ', type: 'date', half: true },
    { key: 'title', label: 'শিরোনাম', type: 'textarea', rows: 2, mark: true },
    { key: 'points', label: 'মূল কথা (প্রতি লাইনে একটি)', type: 'textarea', rows: 6, mark: true },
    { key: 'source', label: 'সূত্র', type: 'text' },
    { key: 'photo', label: 'ছবি (ঐচ্ছিক)', type: 'image' },
  ],
  defaults: () => ({ kicker: 'একনজরে', date: '', title: 'নতুন বাজেটে **কী আছে**', points: 'করমুক্ত আয়সীমা বেড়ে সাড়ে ৩ লাখ টাকা\nশিক্ষায় বরাদ্দ বেড়েছে ১২ শতাংশ\nমোবাইল ফোনে নতুন শুল্ক\nকৃষিতে ভর্তুকি অপরিবর্তিত', source: 'সূত্র: অর্থ মন্ত্রণালয়' }),
  draw(v, c) {
    const { W, H, s, pal } = c
    const S = shape(W, H)
    const pts = lines(v.points).slice(0, 6)
    let o = rect(0, 0, W, H, '#FFFFFF')
    const head = S.land ? H * 0.3 : v.photo ? H * 0.3 : H * 0.24
    if (v.photo) o += photo(c, v.photo, 0, 0, W, head, { focus: 'center' }) + rect(0, 0, W, head, lin(c, [[0, pal.a, 0.35], [1, pal.a, 0.95]], 0, 0, 0, 1))
    else o += rect(0, 0, W, head, lin(c, [[0, pal.a], [1, pal.b]], 0, 0, 1, 1))
    o += brandLogo(c, W - 50 * s, 40 * s, 150 * s, '#FFFFFF', 'end')
    o += pill([v.kicker, dl(v.date)].filter(Boolean).join(' · '), 50 * s, 40 * s, { size: 28 * s, bg: pal.acc, ink: pal.accInk, r: 6 * s }).svg
    o += tb(v.title, 50 * s, 110 * s, W - 100 * s, head - 130 * s, { max: 76 * s, min: 30 * s, color: '#FFFFFF', hi: pal.acc, valign: 'bottom', maxLines: 2 }).svg
    const top = head + 40 * s
    const avail = H - top - 100 * s
    const rh = avail / Math.max(1, pts.length)
    pts.forEach((p, i) => {
      const y = top + i * rh
      const r = Math.min(34 * s, rh * 0.3)
      o += `<circle cx="${50 * s + r}" cy="${y + rh * 0.42}" r="${r}" fill="${pal.b}"/>` + t1(bnDigits(i + 1), 50 * s + r, y + rh * 0.42 + r * 0.38, { size: r * 1.05, color: '#FFFFFF', anchor: 'middle', weight: 700 })
      o += tb(p, 50 * s + r * 2 + 26 * s, y, W - 100 * s - r * 2 - 26 * s, rh * 0.84, { max: Math.min(44 * s, rh * 0.36), min: 20 * s, color: '#0f172a', hi: pal.b, hiBg: mix(pal.acc, '#ffffff', 0.55), hiInk: '#0f172a', weight: 600, valign: 'middle', lh: 1.3 }).svg
      if (i < pts.length - 1) o += rect(50 * s + r * 2 + 26 * s, y + rh - 2 * s, W - 150 * s - r * 2, 2 * s, '#e2e8f0')
    })
    o += rect(0, H - 70 * s, W, 70 * s, pal.c)
    o += t1(v.source, 50 * s, H - 26 * s, { size: 24 * s, color: '#475569', weight: 400, maxW: W * 0.6 }) + t1(site(c), W - 50 * s, H - 26 * s, { size: 24 * s, color: pal.b, anchor: 'end', weight: 700 })
    return o
  },
}

const stats: Template = {
  key: 'nr-stats',
  cat: 'newsroom',
  name: 'সংখ্যায় খবর',
  about: 'এক কার্ডে ১–৩টি বড় সংখ্যা, প্রত্যেকটির নিচে ছোট ব্যাখ্যা, সূত্রসহ',
  sizes: SZ,
  pal: 'teal',
  isNew: true,
  fields: [
    { key: 'title', label: 'শিরোনাম', type: 'textarea', rows: 2, mark: true },
    { key: 'rows', label: 'প্রতি লাইনে: সংখ্যা | ব্যাখ্যা', type: 'textarea', rows: 4 },
    { key: 'source', label: 'সূত্র', type: 'text' },
  ],
  defaults: () => ({ title: 'ডেঙ্গু: **এ বছর** এখন পর্যন্ত', rows: '৮৪,২১০ | জন হাসপাতালে ভর্তি\n৩৯৬ | জনের মৃত্যু\n৬২% | রোগী ঢাকার বাইরে', source: 'সূত্র: স্বাস্থ্য অধিদপ্তর' }),
  draw(v, c) {
    const { W, H, s, pal } = c
    const S = shape(W, H)
    const rows = lines(v.rows).slice(0, 3).map((l) => l.split('|').map((x) => x.trim()))
    let o = rect(0, 0, W, H, lin(c, [[0, pal.a], [1, pal.b]], 0, 0, 0.5, 1))
    o += brandLogo(c, 50 * s, 50 * s, 160 * s, '#FFFFFF')
    o += pill('সংখ্যায়', W - 50 * s, 46 * s, { size: 28 * s, bg: pal.acc, ink: pal.accInk, anchor: 'end', r: 6 * s }).svg
    const t = tb(v.title, 50 * s, 150 * s, W - 100 * s, S.land ? 110 * s : 170 * s, { max: 64 * s, min: 28 * s, color: '#FFFFFF', hi: pal.acc, valign: 'top', maxLines: 2 })
    o += t.svg
    const top = t.bottom + 40 * s
    const bot = H - 100 * s
    if (S.land) {
      const cw = (W - 100 * s) / Math.max(1, rows.length)
      rows.forEach(([n, d], i) => {
        const x = 50 * s + i * cw
        o += `<rect x="${x}" y="${top}" width="${cw - 20 * s}" height="${bot - top}" rx="${20 * s}" fill="rgba(255,255,255,.1)"/>`
        o += t1(n, x + 30 * s, top + (bot - top) * 0.5, { size: 90 * s, color: pal.acc, weight: 700, maxW: cw - 70 * s })
        o += tb(d, x + 30 * s, top + (bot - top) * 0.58, cw - 80 * s, (bot - top) * 0.38, { max: 30 * s, min: 18 * s, color: '#FFFFFF', weight: 400, valign: 'top', lh: 1.3 }).svg
      })
    } else {
      const rh = (bot - top) / Math.max(1, rows.length)
      rows.forEach(([n, d], i) => {
        const y = top + i * rh
        o += `<rect x="${50 * s}" y="${y}" width="${W - 100 * s}" height="${rh - 24 * s}" rx="${22 * s}" fill="rgba(255,255,255,.1)"/>` + rect(50 * s, y, 12 * s, rh - 24 * s, pal.acc)
        o += t1(n, 100 * s, y + (rh - 24 * s) * 0.55, { size: Math.min(130 * s, rh * 0.5), color: pal.acc, weight: 700, maxW: W * 0.5 })
        o += tb(d, W * 0.56, y + 10 * s, W * 0.44 - 90 * s, rh - 44 * s, { max: Math.min(40 * s, rh * 0.18), min: 18 * s, color: '#FFFFFF', weight: 600, valign: 'middle', lh: 1.3 }).svg
      })
    }
    o += t1(v.source, 50 * s, H - 46 * s, { size: 24 * s, color: mix(pal.c, '#ffffff', 0.2), weight: 400, maxW: W * 0.6 }) + t1(site(c), W - 50 * s, H - 46 * s, { size: 24 * s, color: '#FFFFFF', anchor: 'end', weight: 700 })
    return o
  },
}

const notice: Template = {
  key: 'nr-notice',
  cat: 'newsroom',
  name: 'ঘোষণা / বিজ্ঞপ্তি',
  about: 'দাপ্তরিক ঘোষণা: অফিস বন্ধ, নতুন নিয়োগ, নতুন বিভাগ, অনুষ্ঠান',
  sizes: ['sq', 'pt', 'story', 'a4p'],
  pal: 'nil',
  fields: [
    { key: 'kicker', label: 'ধরন', type: 'text', half: true, placeholder: 'বিজ্ঞপ্তি / ঘোষণা' },
    { key: 'date', label: 'তারিখ', type: 'date', half: true },
    { key: 'title', label: 'শিরোনাম', type: 'textarea', rows: 2, mark: true },
    { key: 'body', label: 'বিস্তারিত', type: 'textarea', rows: 6 },
    { key: 'sign', label: 'নিচে নাম ও পদবি', type: 'text' },
  ],
  defaults: (org) => ({ kicker: 'বিজ্ঞপ্তি', date: '', title: 'মিহা নিউজের **নতুন অফিস**', body: 'আগামী ১ জানুয়ারি থেকে মিহা নিউজের কার্যালয় নতুন ঠিকানায় স্থানান্তরিত হচ্ছে। সংবাদ, বিজ্ঞাপন ও যোগাযোগের সব নম্বর অপরিবর্তিত থাকবে।', sign: [org.editor_name, org.editor_title].filter(Boolean).join(', ') || 'সম্পাদক' }),
  draw(v, c) {
    const { W, H, s, pal } = c
    let o = rect(0, 0, W, H, mix(pal.c, '#ffffff', 0.55))
    o += rect(0, 0, W, 16 * s, pal.b) + rect(0, 16 * s, W, 4 * s, '#C4161C')
    o += `<rect x="${44 * s}" y="${60 * s}" width="${W - 88 * s}" height="${H - 120 * s}" rx="${24 * s}" fill="#FFFFFF" stroke="${mix(pal.b, '#ffffff', 0.75)}" stroke-width="${2 * s}"/>`
    o += brandLogo(c, W / 2, 110 * s, 230 * s, pal.b, 'middle')
    o += pill([v.kicker, dl(v.date)].filter(Boolean).join(' · '), W / 2, 220 * s, { size: 30 * s, bg: pal.b, ink: '#FFFFFF', anchor: 'middle', r: 8 * s }).svg
    const t = tb(v.title, 100 * s, 310 * s, W - 200 * s, H * 0.18, { max: 80 * s, min: 34 * s, color: pal.a, hi: '#C4161C', align: 'middle', valign: 'top', fam: F.bnSerif, maxLines: 3 })
    o += t.svg
    o += rect(W / 2 - 60 * s, t.bottom + 24 * s, 120 * s, 5 * s, pal.acc)
    o += tb(v.body, 100 * s, t.bottom + 70 * s, W - 200 * s, H - t.bottom - 300 * s, { max: 40 * s, min: 20 * s, color: '#334155', weight: 400, align: 'middle', valign: 'top', lh: 1.55 }).svg
    o += t1(v.sign, W / 2, H - 150 * s, { size: 32 * s, color: '#0f172a', anchor: 'middle', weight: 600, maxW: W - 200 * s }) + t1(site(c), W / 2, H - 100 * s, { size: 24 * s, color: pal.b, anchor: 'middle' })
    return o
  },
}

const correction: Template = {
  key: 'nr-correction',
  cat: 'newsroom',
  name: 'সংশোধনী',
  about: 'ভুল হলে সৎভাবে জানানো: কী ভুল ছিল, ঠিক তথ্য কী — আস্থা বাড়ায়',
  sizes: ['sq', 'pt', 'og'],
  pal: 'kalo',
  isNew: true,
  fields: [
    { key: 'date', label: 'তারিখ', type: 'date', half: true },
    { key: 'ref', label: 'কোন খবর', type: 'text', half: true, placeholder: 'খবরের শিরোনাম' },
    { key: 'wrong', label: 'যা ভুল ছাপা হয়েছিল', type: 'textarea', rows: 2 },
    { key: 'right', label: 'সঠিক তথ্য', type: 'textarea', rows: 2 },
    { key: 'note', label: 'দুঃখপ্রকাশ / নোট', type: 'textarea', rows: 2 },
  ],
  defaults: () => ({ date: '', ref: 'উপজেলা নির্বাচনের ফল', wrong: 'ভোটার উপস্থিতি ৬৮ শতাংশ', right: 'ভোটার উপস্থিতি ৫৮ শতাংশ', note: 'অনিচ্ছাকৃত এই ভুলের জন্য আমরা আন্তরিকভাবে দুঃখিত। খবরটি সংশোধন করা হয়েছে।' }),
  draw(v, c) {
    const { W, H, s } = c
    const S = shape(W, H)
    let o = rect(0, 0, W, H, '#FFFFFF')
    o += rect(0, 0, W, S.land ? 120 * s : 160 * s, '#111827')
    o += t1('সংশোধনী', 50 * s, S.land ? 84 * s : 108 * s, { size: S.land ? 60 * s : 72 * s, color: '#FFFFFF', weight: 700, fam: F.bnSerif })
    o += brandLogo(c, W - 50 * s, S.land ? 40 * s : 54 * s, 150 * s, '#FFFFFF', 'end')
    let y = (S.land ? 150 : 200) * s
    o += t1([v.ref ? `খবর: ${v.ref}` : '', dl(v.date)].filter(Boolean).join(' · '), 50 * s, y + 20 * s, { size: 28 * s, color: '#475569', weight: 600, maxW: W - 100 * s })
    y += 60 * s
    const box = (label: string, text: string, col: string, bg: string, mark: string, yy: number, h: number) =>
      `<rect x="${50 * s}" y="${yy}" width="${W - 100 * s}" height="${h}" rx="${18 * s}" fill="${bg}"/>${rect(50 * s, yy, 10 * s, h, col)}<circle cx="${110 * s}" cy="${yy + 50 * s}" r="${24 * s}" fill="${col}"/>${t1(mark, 110 * s, yy + 62 * s, { size: 34 * s, color: '#FFFFFF', anchor: 'middle', weight: 700, fam: F.en })}${t1(label, 150 * s, yy + 62 * s, { size: 30 * s, color: col, weight: 700 })}${tb(text, 90 * s, yy + 90 * s, W - 180 * s, h - 110 * s, { max: 44 * s, min: 20 * s, color: '#0f172a', weight: 600, valign: 'top', lh: 1.35 }).svg}`
    const bh = (H - y - (S.land ? 120 : 260) * s) / 2
    o += box('যা ছাপা হয়েছিল', v.wrong, '#C4161C', '#FEF2F2', '×', y, bh - 16 * s)
    o += box('সঠিক তথ্য', v.right, '#15803D', '#F0FDF4', '✓', y + bh, bh - 16 * s)
    if (!S.land) o += tb(v.note, 50 * s, H - 240 * s, W - 100 * s, 140 * s, { max: 32 * s, min: 18 * s, color: '#334155', weight: 400, valign: 'top', lh: 1.45 }).svg
    o += t1(`${site(c)} · সংশোধন নীতিমালা মেনে`, W / 2, H - 40 * s, { size: 22 * s, color: '#64748b', anchor: 'middle' })
    return o
  },
}

const VERDICTS: Record<string, [string, string]> = {
  false: ['মিথ্যা', '#C4161C'],
  misleading: ['বিভ্রান্তিকর', '#EA580C'],
  partly: ['আংশিক সত্য', '#CA8A04'],
  true: ['সত্য', '#15803D'],
  altered: ['বিকৃত ছবি/ভিডিও', '#7E22CE'],
}

const factcheck: Template = {
  key: 'nr-factcheck',
  cat: 'newsroom',
  name: 'ফ্যাক্টচেক রায়',
  about: 'দাবি, ছবি আর বড় সিলে রায় (মিথ্যা / বিভ্রান্তিকর / সত্য) — ছোট ব্যাখ্যাসহ',
  sizes: SZ,
  pal: 'begun',
  isNew: true,
  fields: [
    { key: 'claim', label: 'দাবি (যা ছড়িয়েছে)', type: 'textarea', rows: 3 },
    { key: 'verdict', label: 'রায়', type: 'select', half: true, options: Object.entries(VERDICTS).map(([value, [label]]) => ({ value, label })) },
    { key: 'where', label: 'কোথায় ছড়িয়েছে', type: 'text', half: true, placeholder: 'ফেসবুক, টিকটক' },
    { key: 'fact', label: 'আসল তথ্য', type: 'textarea', rows: 3 },
    { key: 'photo', label: 'ছড়ানো ছবি/স্ক্রিনশট', type: 'image' },
  ],
  defaults: () => ({ claim: 'ভিডিওতে দেখা যাচ্ছে গতকালের বন্যায় সেতু ভেসে যাচ্ছে', verdict: 'false', where: 'ফেসবুক', fact: 'ভিডিওটি ২০১৯ সালের, অন্য দেশের। রিভার্স সার্চে মূল ভিডিও পাওয়া গেছে।' }),
  draw(v, c) {
    const { W, H, s, pal } = c
    const S = shape(W, H)
    const [label, col] = VERDICTS[v.verdict] ?? VERDICTS.false
    let o = rect(0, 0, W, H, pal.a)
    o += brandLogo(c, 50 * s, 44 * s, 160 * s, '#FFFFFF') + pill('ফ্যাক্টচেক', W - 50 * s, 40 * s, { size: 30 * s, bg: pal.acc, ink: pal.accInk, anchor: 'end', r: 6 * s }).svg
    const pw = S.land ? W * 0.42 : W - 100 * s
    const ph = S.land ? H - 200 * s : H * 0.34
    const px = 50 * s
    const py = 130 * s
    o += photo(c, v.photo, px, py, pw, ph, { clipSvg: `<rect x="${px}" y="${py}" width="${pw}" height="${ph}" rx="${18 * s}"/>`, bg: mix(pal.b, '#000', 0.3) })
    o += `<rect x="${px}" y="${py}" width="${pw}" height="${ph}" rx="${18 * s}" fill="${col}" opacity=".18"/>`
    const sr = Math.min(pw, ph) * 0.3
    o += `<g transform="rotate(-12 ${px + pw - sr * 0.9} ${py + ph - sr * 0.9})">${seal(px + pw - sr * 0.9, py + ph - sr * 0.9, sr, col, 28)}<circle cx="${px + pw - sr * 0.9}" cy="${py + ph - sr * 0.9}" r="${sr * 0.78}" fill="none" stroke="#fff" stroke-width="${4 * s}"/>${t1(label, px + pw - sr * 0.9, py + ph - sr * 0.9 + sr * 0.14, { size: sr * 0.42, color: '#FFFFFF', anchor: 'middle', weight: 700, maxW: sr * 1.4 })}</g>`
    const tx = S.land ? px + pw + 50 * s : 50 * s
    const tw = S.land ? W - tx - 50 * s : W - 100 * s
    let y = S.land ? 140 * s : py + ph + 40 * s
    o += t1(`দাবি${v.where ? ` · ${v.where}` : ''}`, tx, y + 30 * s, { size: 28 * s, color: pal.acc, weight: 700 })
    const cl = tb(v.claim, tx, y + 50 * s, tw, (H - y) * 0.3, { max: 46 * s, min: 22 * s, color: '#FFFFFF', weight: 600, valign: 'top', lh: 1.35 })
    o += cl.svg
    y = cl.bottom + 30 * s
    o += pill(`রায়: ${label}`, tx, y, { size: 34 * s, bg: col, ink: '#FFFFFF', r: 8 * s }).svg
    y += 90 * s
    o += tb(v.fact, tx, y, tw, H - y - 80 * s, { max: 38 * s, min: 20 * s, color: mix(pal.c, '#ffffff', 0.3), weight: 400, valign: 'top', lh: 1.45 }).svg
    o += t1(site(c), W - 50 * s, H - 36 * s, { size: 22 * s, color: '#FFFFFF', anchor: 'end', opacity: 0.8 })
    return o
  },
}

export const NEWSROOM: Template[] = [glance, stats, factcheck, correction, notice]
void bnDigits
