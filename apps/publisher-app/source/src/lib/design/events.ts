/**
 * r60 — ইভেন্ট ব্যানার + ইভেন্টের কার্ড. One event design is laid out for
 * every size it is asked for: Facebook event cover, square/portrait posts,
 * story, a 16:9 stage screen, an A4 poster, a 6×3 ft flex banner and a
 * roll-up standee — so the desk types the event once and downloads all.
 */
import type { DField, Template } from './engine'
import { F, bnDigits, brandLogo, brandLogoH, circlePhoto, confetti, dots, gold, infoIcon, lin, lines, logoImg, mix, on, photo, pill, poly, qr, rad, rect, shape, site, star, t1, tb, type DCtx, type Values } from './kit'
import { bnDate } from '../../brand/util'

const EV_SIZES = ['fbevent', 'sq', 'pt', 'story', 'fhd', 'a4p', 'banner', 'rollup']

const EV_FIELDS: DField[] = [
  { key: 'kicker', label: 'ধরন', type: 'text', half: true, placeholder: 'কর্মশালা / সম্মেলন / আলোচনা সভা' },
  { key: 'edition', label: 'আসর / বছর', type: 'text', half: true, placeholder: 'দ্বিতীয় আসর ২০২৬' },
  { key: 'title', label: 'ইভেন্টের নাম', type: 'textarea', rows: 2, mark: true },
  { key: 'subtitle', label: 'প্রতিপাদ্য / উপশিরোনাম', type: 'textarea', rows: 2 },
  { key: 'date', label: 'তারিখ', type: 'date', half: true },
  { key: 'time', label: 'সময়', type: 'text', half: true, placeholder: 'সকাল ১০টা – বিকেল ৫টা' },
  { key: 'venue', label: 'স্থান', type: 'text' },
  { key: 'guests', label: 'অতিথি (প্রতি লাইনে: নাম, পরিচয়)', type: 'textarea', rows: 4, help: 'প্রথম চারজন ছবিসহ দেখায় (ছবি নিচে দিন)।' },
  { key: 'g1', label: 'অতিথি ১-এর ছবি', type: 'image', half: true },
  { key: 'g2', label: 'অতিথি ২-এর ছবি', type: 'image', half: true },
  { key: 'g3', label: 'অতিথি ৩-এর ছবি', type: 'image', half: true },
  { key: 'g4', label: 'অতিথি ৪-এর ছবি', type: 'image', half: true },
  { key: 'cta', label: 'আহ্বান', type: 'text', half: true, placeholder: 'নিবন্ধন করুন' },
  { key: 'link', label: 'নিবন্ধনের লিংক (QR হবে)', type: 'text', half: true, placeholder: 'https://…' },
  { key: 'org_line', label: 'আয়োজক', type: 'text', placeholder: 'আয়োজনে: মিহা নিউজ' },
  { key: 'partner', label: 'সহযোগী/স্পন্সরের লোগো', type: 'image', half: true },
  { key: 'partner2', label: 'আরেকটি লোগো', type: 'image', half: true },
  { key: 'photo', label: 'পেছনের ছবি (ঐচ্ছিক)', type: 'image' },
]

const evDefaults = (kicker: string, title: string, subtitle: string) => (): Values => ({
  kicker,
  edition: '',
  title,
  subtitle,
  date: new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10),
  time: 'সকাল ১০টা – বিকেল ৫টা',
  venue: 'জাতীয় প্রেস ক্লাব, ঢাকা',
  guests: 'প্রধান অতিথির নাম, পদবি\nবিশেষ অতিথির নাম, পদবি\nআলোচকের নাম, পদবি',
  cta: 'নিবন্ধন করুন',
  link: '',
  org_line: 'আয়োজনে: মিহা নিউজ',
})

export const dateLine = (v: Values) => (/^\d{4}-\d{2}-\d{2}/.test(v.date || '') ? bnDate(v.date) : v.date || '')

interface Look {
  bg: (c: DCtx, v: Values) => string
  ink: string
  sub: string
  acc: string
  accInk: string
  chip: string
  chipInk: string
  card: string
  cardInk: string
  ring: string
  logo: string
  fam: string
  /** room above the logo (bunting) */
  top?: number
}

function looks(c: DCtx, key: string): Look {
  const { pal, W, H, s } = c
  const base = { ink: '#FFFFFF', sub: mix(pal.c, '#ffffff', 0.2), acc: pal.acc, accInk: pal.accInk, chip: pal.acc, chipInk: pal.accInk, card: 'rgba(255,255,255,.1)', cardInk: '#FFFFFF', ring: pal.acc, logo: '#FFFFFF', fam: F.bn }
  switch (key) {
    case 'workshop':
      return {
        ...base,
        ink: pal.a,
        sub: '#475569',
        chip: pal.b,
        chipInk: '#FFFFFF',
        card: mix(pal.c, '#ffffff', 0.35),
        cardInk: pal.a,
        ring: pal.b,
        logo: pal.b,
        bg: () =>
          rect(0, 0, W, H, '#FFFFFF') +
          dots(0, 0, W, H, 46 * s, 3 * s, mix(pal.b, '#ffffff', 0.85)) +
          (H > W * 1.1
            ? poly([[W, 0], [W, H * 0.2], [W * 0.72, 0]], pal.b) + poly([[W, 0], [W, H * 0.11], [W * 0.85, 0]], pal.a)
            : poly([[W, 0], [W, H * 0.55], [W * 0.62, 0]], pal.b) + poly([[W, 0], [W, H * 0.3], [W * 0.8, 0]], pal.a)) +
          poly([[0, H], [W * 0.3, H], [0, H * 0.72]], pal.acc) +
          poly([[0, H], [W * 0.16, H], [0, H * 0.86]], pal.b),
      }
    case 'award':
      return {
        ...base,
        ink: '#F5EBD7',
        sub: '#CFC3A8',
        acc: '#E9CD7A',
        chip: gold(c),
        chipInk: '#1A1305',
        ring: '#D9B55B',
        logo: '#D9B55B',
        fam: F.bnSerif,
        bg: () => {
          let o = rect(0, 0, W, H, rad(c, [[0, '#2A241B'], [1, '#050403']], 0.5, 0.35, 0.85))
          for (let i = 0; i < 9; i++) o += `<path d="M${W / 2} ${-H * 0.1}L${W * (i / 8) - W * 0.1} ${H}L${W * (i / 8) + W * 0.02} ${H}Z" fill="#E9CD7A" opacity=".035"/>`
          o += confetti(0, 0, W, H * 0.5, 40, ['#E9CD7A', '#B38A2E', '#F6E7AD'], 14 * s, 3)
          for (let i = 0; i < 14; i++) o += star(W * ((i * 0.173) % 1), H * ((i * 0.311) % 1), (4 + (i % 3) * 3) * s, '#F6E7AD')
          return o
        },
      }
    case 'seminar':
      return {
        ...base,
        ink: '#111827',
        sub: '#4b5563',
        acc: '#C4161C',
        accInk: '#FFFFFF',
        chip: '#C4161C',
        chipInk: '#FFFFFF',
        card: '#F3F4F6',
        cardInk: '#111827',
        ring: '#C4161C',
        logo: '#C4161C',
        fam: F.bnSerif,
        bg: () => {
          let o = rect(0, 0, W, H, '#FBFAF7')
          o += rect(0, 0, W, 22 * s, '#C4161C') + rect(0, 30 * s, W, 4 * s, '#111827') + rect(0, H - 22 * s, W, 22 * s, '#111827')
          o += `<g opacity=".06">${infoIcon('mic', W * 0.6, H * 0.15, Math.min(W, H) * 0.9, '#111827', 1.2)}</g>`
          return o
        },
      }
    case 'fest':
      return {
        ...base,
        top: 90 * s,
        acc: '#FDE047',
        accInk: '#2E0757',
        chip: '#FDE047',
        chipInk: '#2E0757',
        ring: '#FDE047',
        bg: () => {
          let o = rect(0, 0, W, H, lin(c, [[0, '#7E22CE'], [0.55, '#C026D3'], [1, '#EA580C']], 0, 0, 1, 1))
          const flags = ['#FDE047', '#22C55E', '#38BDF8', '#F43F5E', '#FFFFFF']
          const n = Math.round(W / (70 * s))
          let fl = `<path d="M0 ${18 * s}Q${W / 2} ${90 * s} ${W} ${18 * s}" fill="none" stroke="#fff" stroke-width="${3 * s}" opacity=".8"/>`
          for (let i = 0; i < n; i++) {
            const x = (i + 0.5) * (W / n)
            const y = 18 * s + 72 * s * (1 - Math.pow((x - W / 2) / (W / 2), 2))
            fl += `<path d="M${x - 24 * s} ${y}L${x + 24 * s} ${y}L${x} ${y + 52 * s}Z" fill="${flags[i % flags.length]}"/>`
          }
          o += fl + confetti(0, H * 0.15, W, H * 0.85, 60, flags, 16 * s, 11)
          return o
        },
      }
    default:
      return {
        ...base,
        bg: (cc, v) => {
          let o = rect(0, 0, W, H, lin(cc, [[0, pal.a], [1, pal.b]], 0, 0, 1, 1))
          if (v.photo) o += photo(cc, v.photo, 0, 0, W, H, { opacity: 0.22 }) + rect(0, 0, W, H, lin(cc, [[0, pal.a, 0.9], [1, pal.a, 0.4]], 0, 0, 1, 0))
          for (let i = 0; i < 7; i++) o += `<circle cx="${W * 0.92}" cy="${H * 0.1}" r="${(Math.max(W, H) * (0.12 + i * 0.12)).toFixed(0)}" fill="none" stroke="#fff" stroke-opacity="${0.1 - i * 0.012}" stroke-width="${2 * s}"/>`
          o += dots(0, H * 0.7, W * 0.3, H * 0.3, 40 * s, 3 * s, 'rgba(255,255,255,.12)')
          return o
        },
      }
  }
}

function guestList(v: Values) {
  return lines(v.guests)
    .slice(0, 4)
    .map((ln, i) => {
      const [name, ...rest] = ln.split(/[,،]/)
      return { name: name.trim(), role: rest.join(',').trim(), img: v[`g${i + 1}`] }
    })
}

function guestsRow(c: DCtx, L: Look, v: Values, x: number, y: number, w: number, maxR: number) {
  const g = guestList(v)
  if (!g.length) return { svg: '', h: 0 }
  const s = c.s
  const n = g.length
  const cw = w / n
  const r = Math.min(maxR, cw * 0.36)
  let o = ''
  g.forEach((p, i) => {
    const cx = x + cw * (i + 0.5)
    o += circlePhoto(c, p.img, cx, y + r, r, [[6 * s, '#FFFFFF'], [6 * s, L.ring]])
    o += tb(p.name, cx - cw / 2 + 8 * s, y + r * 2 + 22 * s, cw - 16 * s, r * 0.55, { max: Math.max(18 * s, r * 0.3), min: 14 * s, color: L.ink, align: 'middle', valign: 'top', weight: 700, maxLines: 2, lh: 1.15 }).svg
    o += tb(p.role, cx - cw / 2 + 8 * s, y + r * 2 + 22 * s + r * 0.5, cw - 16 * s, r * 0.5, { max: Math.max(15 * s, r * 0.22), min: 12 * s, color: L.sub, align: 'middle', valign: 'top', weight: 400, maxLines: 2, lh: 1.2 }).svg
  })
  return { svg: o, h: r * 2 + 22 * s + r * 1.05 }
}

function infoRows(_c: DCtx, L: Look, v: Values, x: number, y: number, w: number, size: number, vertical = true) {
  const rows = [
    ['date', dateLine(v)],
    ['time', v.time],
    ['place', v.venue],
  ].filter((r) => r[1]) as [string, string][]
  let o = ''
  if (vertical) {
    rows.forEach(([k, t], i) => {
      const yy = y + i * size * 1.75
      o += `<circle cx="${x + size * 0.6}" cy="${yy + size * 0.55}" r="${size * 0.75}" fill="${L.chip}"/>` + infoIcon(k, x + size * 0.12, yy + size * 0.07, size * 0.96, L.chipInk, 2.4)
      o += t1(t, x + size * 1.7, yy + size * 0.88, { size, color: L.ink, weight: 600, maxW: w - size * 1.8 })
    })
    return { svg: o, h: rows.length * size * 1.75 }
  }
  const cw = w / Math.max(1, rows.length)
  rows.forEach(([k, t], i) => {
    const xx = x + i * cw
    o += infoIcon(k, xx, y, size, L.acc, 2.4) + t1(t, xx + size * 1.3, y + size * 0.82, { size: size * 0.9, color: L.ink, weight: 600, maxW: cw - size * 1.6 })
  })
  return { svg: o, h: size * 1.4 }
}

function ctaBlock(c: DCtx, L: Look, v: Values, x: number, y: number, qrSize: number, anchor: 'start' | 'middle' = 'start') {
  const s = c.s
  let o = ''
  const hasQr = !!v.link
  const tx = anchor === 'middle' ? x : x + (hasQr ? qrSize + 26 * s : 0)
  if (hasQr) o += qr(v.link, anchor === 'middle' ? x - qrSize / 2 : x, y, qrSize, { plate: '#FFFFFF', radius: qrSize * 0.08 })
  const py = anchor === 'middle' ? y + (hasQr ? qrSize + 20 * s : 0) : y + qrSize / 2 - 34 * s
  if (v.cta) o += pill(v.cta, tx, py, { size: 34 * s, bg: L.chip, ink: L.chipInk, r: 10 * s, anchor, h: 68 * s }).svg
  return o
}

function partners(c: DCtx, _L: Look, v: Values, x: number, y: number, h: number, anchor: 'start' | 'middle' | 'end' = 'end') {
  const s = c.s
  const imgs = [v.partner, v.partner2].filter(Boolean) as string[]
  const lw = h * 2.2
  const total = imgs.length * lw + Math.max(0, imgs.length - 1) * 24 * s
  let x0 = anchor === 'end' ? x - total : anchor === 'middle' ? x - total / 2 : x
  let o = ''
  imgs.forEach((src) => {
    o += logoImg(src, x0, y, lw, h, '#FFFFFF')
    x0 += lw + 24 * s
  })
  return o
}

function eventDraw(key: string) {
  return (v: Values, c: DCtx) => {
    const { W, H, s } = c
    const L = looks(c, key)
    const S = shape(W, H)
    let o = L.bg(c, v)
    const pad = (S.wide ? 80 : 70) * s
    if (S.land) {
      const colW = W * (guestList(v).length ? 0.56 : 0.8)
      const top0 = pad + (L.top ?? 0)
      o += brandLogo(c, pad, top0, 230 * s, L.logo)
      const kk = pill([v.kicker, v.edition].filter(Boolean).join(' · '), pad, top0 + brandLogoH(230 * s) + 40 * s, { size: 32 * s, bg: L.chip, ink: L.chipInk, r: 8 * s })
      o += kk.svg
      const ty = top0 + brandLogoH(230 * s) + 130 * s
      const t = tb(v.title, pad, ty, colW - pad, H * 0.34, { max: 120 * s, min: 40 * s, color: L.ink, hi: L.acc, fam: L.fam, weight: 700, lh: 1.15, valign: 'top', maxLines: 3 })
      o += t.svg
      const st = tb(v.subtitle, pad, t.bottom + 18 * s, colW - pad, 120 * s, { max: 44 * s, min: 24 * s, color: L.sub, weight: 400, lh: 1.35, valign: 'top', maxLines: 2 })
      o += st.svg
      const ir = infoRows(c, L, v, pad, st.bottom + 34 * s, colW - pad, 38 * s)
      o += ir.svg
      o += ctaBlock(c, L, v, pad, Math.min(H - pad - 150 * s, st.bottom + 50 * s + ir.h), 150 * s)
      if (guestList(v).length) {
        const gx = colW + 20 * s
        const gw = W - gx - pad
        const card = `<rect x="${gx}" y="${pad}" width="${gw}" height="${H - pad * 2}" rx="${30 * s}" fill="${L.card}"/>`
        o += card + t1('অতিথি', gx + gw / 2, pad + 64 * s, { size: 34 * s, color: L.acc, anchor: 'middle', weight: 700 })
        const two = guestList(v).length > 2
        if (two && S.r < 2.3) {
          const g = guestList(v)
          const half = { ...v, guests: lines(v.guests).slice(0, 2).join('\n'), g1: v.g1, g2: v.g2 }
          const rest = { ...v, guests: lines(v.guests).slice(2, 4).join('\n'), g1: v.g3, g2: v.g4 }
          const r = Math.min(110 * s, (H - pad * 2 - 140 * s) / 6.4)
          const a = guestsRow(c, L, half, gx + 10 * s, pad + 100 * s, gw - 20 * s, r)
          o += a.svg + guestsRow(c, L, rest, gx + 10 * s, pad + 100 * s + a.h + 10 * s, gw - 20 * s, r).svg
          void g
        } else o += guestsRow(c, L, v, gx + 10 * s, pad + 110 * s, gw - 20 * s, Math.min(130 * s, (H - pad * 2) / 3.6)).svg
      }
      o += t1(v.org_line, W - pad, H - pad * 0.45, { size: 26 * s, color: L.sub, anchor: 'end', maxW: W * 0.4 })
      o += partners(c, L, v, W - pad, pad * 0.35, 70 * s, 'end')
      return o
    }
    // square / tall: one centred column, laid out twice — big type first, then centred in the free space
    const cx = W / 2
    const cw = W - pad * 2
    const gl = guestList(v)
    const footer = (v.partner || v.partner2 ? 150 : 70) * s + pad * 0.6
    const column = (k: number, off: number) => {
      let o2 = ''
      let y = pad + off
      const lw = (S.tall ? 260 : 220) * s
      const top0 = pad + (L.top ?? 0)
      o2 += brandLogo(c, cx, top0, lw, L.logo, 'middle')
      y = Math.max(y, top0 + brandLogoH(lw) + 40 * s)
      o2 += pill([v.kicker, v.edition].filter(Boolean).join(' · '), cx, y, { size: 34 * s * k, bg: L.chip, ink: L.chipInk, anchor: 'middle', r: 8 * s }).svg
      y += 100 * s * k
      const t = tb(v.title, pad, y, cw, (S.tall ? 520 : 250) * s * k, { max: (S.tall ? 130 : 100) * s * k, min: 40 * s, color: L.ink, hi: L.acc, fam: L.fam, weight: 700, lh: 1.15, align: 'middle', valign: 'top', maxLines: S.tall ? 4 : 3 })
      o2 += t.svg
      y = t.bottom + 18 * s * k
      const st = tb(v.subtitle, pad, y, cw, 120 * s * k, { max: 40 * s * k, min: 24 * s, color: L.sub, weight: 400, lh: 1.35, align: 'middle', valign: 'top', maxLines: 2 })
      o2 += st.svg
      y = st.bottom + 44 * s * k
      if (gl.length) {
        const r = Math.min((S.tall ? 120 : 80) * s * k, (cw / gl.length) * 0.36)
        const g = guestsRow(c, L, v, pad, y, cw, r)
        o2 += g.svg
        y += g.h + 24 * s * k
      }
      const isz = (S.tall ? 38 : 30) * s * k
      const ir = S.tall ? infoRows(c, L, v, pad + cw * 0.12, y, cw * 0.8, isz, true) : infoRows(c, L, v, pad, y, cw, isz, false)
      o2 += ir.svg
      y += ir.h + 34 * s * k
      if (v.link || v.cta) {
        o2 += ctaBlock(c, L, v, cx, y, 150 * s * k, 'middle')
        y += (v.link ? 150 * s * k + 20 * s : 0) + 70 * s * k
      }
      return { svg: o2, end: y }
    }
    const limit = H - footer
    let k = S.tall ? 1.35 : 1.1
    let col = column(k, 0)
    while (col.end > limit && k > 0.7) {
      k -= 0.08
      col = column(k, 0)
    }
    const spare = limit - col.end
    if (spare > 40 * s) col = column(k, spare * (S.tall ? 0.45 : 0.5))
    o += col.svg
    o += partners(c, L, v, cx, H - pad * 0.6 - 120 * s, 66 * s, 'middle')
    o += t1(v.org_line, cx, H - pad * 0.6, { size: 28 * s, color: L.sub, anchor: 'middle', maxW: cw })
    return o
  }
}

const mk = (key: string, name: string, about: string, pal: string, d: () => Values, isNew = true): Template => ({
  key: `ev-${key}`,
  cat: 'event',
  name,
  about,
  sizes: EV_SIZES,
  pal,
  isNew,
  fields: EV_FIELDS,
  defaults: d,
  draw: eventDraw(key),
})

const EVENTS: Template[] = [
  mk('summit', 'সম্মেলন — নীল আলো', 'নেভি-নীল, আলোর বৃত্ত, ডানে অতিথিরা — বড় সম্মেলন ও ডে-লং ইভেন্ট', 'nil', evDefaults('সম্মেলন', 'মিহা **তরুণ সাংবাদিক** সম্মেলন ২০২৬', 'সত্য, সাহস ও প্রযুক্তি: আগামীর সাংবাদিকতা')),
  mk('workshop', 'কর্মশালা — সাদা ও নীল কোণ', 'সাদা পাতা, ডট, কোণে নীল-হলুদ ত্রিভুজ — প্রশিক্ষণ ও কর্মশালা', 'nil', evDefaults('দিনব্যাপী কর্মশালা', 'মোবাইল সাংবাদিকতা **হাতে-কলমে**', 'ভিডিও ধারণ, সম্পাদনা ও ফ্যাক্টচেক')),
  mk('award', 'পুরস্কার রাত — কালো-সোনালি', 'স্পটলাইট, সোনালি তারা — সম্মাননা ও পুরস্কার বিতরণী', 'sonali', evDefaults('সম্মাননা অনুষ্ঠান', 'মিহা **সাহসী সাংবাদিকতা** সম্মাননা', 'বছরের সেরা প্রতিবেদন ও প্রতিবেদকদের সম্মান')),
  mk('seminar', 'আলোচনা সভা — খবরের কাগজ', 'সাদা কাগজ, লাল-কালো রেখা, মাইক্রোফোন — সেমিনার ও গোলটেবিল', 'lal', evDefaults('গোলটেবিল আলোচনা', 'স্থানীয় সাংবাদিকের **নিরাপত্তা**', 'আইন, ঝুঁকি ও করণীয়')),
  mk('fest', 'উৎসব — রঙিন পতাকা', 'বেগুনি-কমলা, পতাকা, কনফেটি — সাংস্কৃতিক অনুষ্ঠান ও বর্ষপূর্তি', 'begun', evDefaults('বর্ষপূর্তি উৎসব', 'মিহা নিউজের **প্রথম** বর্ষপূর্তি', 'পাঠক, লেখক ও প্রতিনিধিদের মিলনমেলা')),
]

// ---------------------------------------------------------------------------
// ইভেন্টের কার্ড: speaker, countdown, schedule, thanks
// ---------------------------------------------------------------------------

const KIT = ['sq', 'pt', 'story', 'fhd']

const speaker: Template = {
  key: 'ek-speaker',
  cat: 'eventkit',
  name: 'অতিথি / বক্তা পরিচিতি',
  about: 'বড় ছবি, নাম, পদবি, ভূমিকা (প্রধান অতিথি, আলোচক) আর ইভেন্টের নাম',
  sizes: KIT,
  pal: 'nil',
  isNew: true,
  fields: [
    { key: 'role_tag', label: 'ভূমিকা', type: 'text', half: true, placeholder: 'প্রধান অতিথি' },
    { key: 'event', label: 'ইভেন্ট', type: 'text', half: true },
    { key: 'name', label: 'নাম', type: 'text' },
    { key: 'title', label: 'পদবি ও প্রতিষ্ঠান', type: 'textarea', rows: 2 },
    { key: 'photo', label: 'ছবি', type: 'image', cutout: true },
    { key: 'date', label: 'তারিখ', type: 'date', half: true },
    { key: 'venue', label: 'স্থান', type: 'text', half: true },
  ],
  defaults: () => ({ role_tag: 'প্রধান অতিথি', event: 'মিহা তরুণ সাংবাদিক সম্মেলন', name: 'অতিথির নাম', title: 'পদবি, প্রতিষ্ঠান', date: '', venue: '' }),
  draw(v, c) {
    const { W, H, s, pal } = c
    const S = shape(W, H)
    let o = rect(0, 0, W, H, lin(c, [[0, pal.a], [1, pal.b]], 0, 0, 1, 1))
    o += dots(0, 0, W, H, 44 * s, 2.5 * s, 'rgba(255,255,255,.08)')
    const cut = (v.photo || '').startsWith('data:image/png')
    if (S.land) {
      o += `<circle cx="${W * 0.72}" cy="${H * 0.55}" r="${H * 0.46}" fill="${pal.acc}" opacity=".9"/>`
      o += cut ? photo(c, v.photo, W * 0.46, H * 0.08, W * 0.52, H * 0.92, { cut: true }) : circlePhoto(c, v.photo, W * 0.72, H * 0.55, H * 0.4, [[10 * s, '#FFFFFF']])
      o += brandLogo(c, 70 * s, 60 * s, 200 * s, '#FFFFFF')
      o += pill(v.role_tag, 70 * s, H * 0.3, { size: 40 * s, bg: pal.acc, ink: pal.accInk, r: 8 * s }).svg
      const n = tb(v.name, 70 * s, H * 0.3 + 100 * s, W * 0.44, H * 0.26, { max: 100 * s, min: 40 * s, color: '#FFFFFF', fam: F.bnSerif, valign: 'top', maxLines: 2 })
      o += n.svg + tb(v.title, 70 * s, n.bottom + 20 * s, W * 0.42, 120 * s, { max: 40 * s, min: 24 * s, color: pal.c, weight: 400, valign: 'top', lh: 1.35 }).svg
      o += rect(70 * s, H - 150 * s, W * 0.4, 3 * s, 'rgba(255,255,255,.4)')
      o += t1(v.event, 70 * s, H - 100 * s, { size: 34 * s, color: '#FFFFFF', maxW: W * 0.42 }) + t1([dateLine(v), v.venue].filter(Boolean).join(' · '), 70 * s, H - 56 * s, { size: 28 * s, color: pal.c, weight: 400, maxW: W * 0.42 })
      return o
    }
    const ph = H * (S.tall ? 0.6 : 0.54)
    const cy0 = 60 * s + (ph - 60 * s) * 0.5
    const rr = Math.min(W * 0.34, (ph - 110 * s) * 0.5)
    o += `<circle cx="${W / 2}" cy="${cy0}" r="${rr * 1.18}" fill="${pal.acc}" opacity=".9"/>`
    o += cut ? photo(c, v.photo, W / 2 - rr * 1.3, cy0 - rr * 1.3, rr * 2.6, ph - (cy0 - rr * 1.3), { cut: true }) : circlePhoto(c, v.photo, W / 2, cy0, rr, [[10 * s, '#FFFFFF']])
    o += brandLogo(c, 60 * s, 50 * s, 190 * s, '#FFFFFF')
    o += rect(0, ph, W, H - ph, pal.a)
    o += pill(v.role_tag, W / 2, ph - 36 * s, { size: 40 * s, bg: pal.acc, ink: pal.accInk, anchor: 'middle', r: 8 * s, h: 72 * s }).svg
    const room = H - ph - 170 * s
    const n = tb(v.name, 60 * s, ph + 60 * s + Math.max(0, room - 300 * s) * 0.35, W - 120 * s, Math.min(220 * s, room * 0.5), { max: 104 * s, min: 40 * s, color: '#FFFFFF', fam: F.bnSerif, align: 'middle', valign: 'top', maxLines: 2 })
    o += n.svg + tb(v.title, 60 * s, n.bottom + 14 * s, W - 120 * s, 110 * s, { max: 38 * s, min: 24 * s, color: pal.c, weight: 400, align: 'middle', valign: 'top', lh: 1.35 }).svg
    o += t1(v.event, W / 2, H - 110 * s, { size: 34 * s, color: pal.acc, anchor: 'middle', maxW: W - 120 * s }) + t1([dateLine(v), v.venue].filter(Boolean).join(' · '), W / 2, H - 62 * s, { size: 28 * s, color: pal.c, anchor: 'middle', weight: 400, maxW: W - 120 * s })
    return o
  },
}

const countdown: Template = {
  key: 'ek-countdown',
  cat: 'eventkit',
  name: 'কাউন্টডাউন — আর কদিন',
  about: 'বিশাল সংখ্যায় “আর ৩ দিন” — তারিখ দিলে নিজে থেকেই দিন গোনে',
  sizes: ['sq', 'pt', 'story'],
  pal: 'komla',
  isNew: true,
  fields: [
    { key: 'event', label: 'ইভেন্ট', type: 'textarea', rows: 2, mark: true },
    { key: 'date', label: 'ইভেন্টের তারিখ', type: 'date', half: true, help: 'আজ থেকে দিন গুনে নিজে বসে।' },
    { key: 'days', label: 'দিন (খালি = নিজে গুনবে)', type: 'text', half: true },
    { key: 'venue', label: 'স্থান', type: 'text' },
    { key: 'cta', label: 'নিচের লেখা', type: 'text' },
  ],
  defaults: () => ({ event: 'মিহা **তরুণ সাংবাদিক** সম্মেলন', date: new Date(Date.now() + 3 * 864e5).toISOString().slice(0, 10), days: '', venue: 'জাতীয় প্রেস ক্লাব, ঢাকা', cta: 'আসন সীমিত — আজই নিবন্ধন করুন' }),
  draw(v, c) {
    const { W, H, s, pal } = c
    let n = v.days
    if (!n && v.date) {
      const d = Math.ceil((new Date(v.date + 'T00:00:00').getTime() - new Date(new Date().toDateString()).getTime()) / 864e5)
      n = String(Math.max(0, d))
    }
    const today = n === '0'
    let o = rect(0, 0, W, H, lin(c, [[0, pal.a], [1, pal.b]], 0, 0, 0.6, 1))
    o += confetti(0, 0, W, H * 0.4, 30, [pal.acc, '#FFFFFF', pal.c], 14 * s, 5)
    o += brandLogo(c, W / 2, 70 * s, 220 * s, '#FFFFFF', 'middle')
    const cy = H * 0.44
    const r = Math.min(W * 0.32, H * 0.22)
    o += `<circle cx="${W / 2}" cy="${cy}" r="${r + 24 * s}" fill="none" stroke="${pal.acc}" stroke-width="${8 * s}" stroke-dasharray="${18 * s} ${12 * s}"/><circle cx="${W / 2}" cy="${cy}" r="${r}" fill="#FFFFFF"/>`
    if (today) o += t1('আজ', W / 2, cy + r * 0.24, { size: r * 0.75, color: pal.a, anchor: 'middle', weight: 700 })
    else {
      o += t1('আর', W / 2, cy - r * 0.42, { size: r * 0.22, color: pal.b, anchor: 'middle', weight: 600 })
      o += t1(bnDigits(n || '৩'), W / 2, cy + r * 0.34, { size: r * 0.9, color: pal.a, anchor: 'middle', weight: 700, maxW: r * 1.6 })
      o += t1('দিন', W / 2, cy + r * 0.68, { size: r * 0.22, color: pal.b, anchor: 'middle', weight: 600 })
    }
    o += tb(v.event, 60 * s, cy + r + 70 * s, W - 120 * s, H * 0.16, { max: 80 * s, min: 34 * s, color: '#FFFFFF', hi: pal.acc, align: 'middle', valign: 'top', maxLines: 3 }).svg
    o += t1([dateLine(v), v.venue].filter(Boolean).join(' · '), W / 2, H - 150 * s, { size: 34 * s, color: pal.c, anchor: 'middle', maxW: W - 120 * s })
    o += pill(v.cta, W / 2, H - 110 * s, { size: 30 * s, bg: pal.acc, ink: pal.accInk, anchor: 'middle', r: 30 * s }).svg
    return o
  },
}

const schedule: Template = {
  key: 'ek-schedule',
  cat: 'eventkit',
  name: 'অনুষ্ঠানসূচি',
  about: 'সময় ধরে ধরে পর্ব — প্রতি লাইনে “সময় | পর্ব | কে”',
  sizes: ['pt', 'a4p', 'story', 'sq'],
  pal: 'nil',
  isNew: true,
  fields: [
    { key: 'title', label: 'শিরোনাম', type: 'text', half: true },
    { key: 'event', label: 'ইভেন্ট', type: 'text', half: true },
    { key: 'date', label: 'তারিখ', type: 'date', half: true },
    { key: 'venue', label: 'স্থান', type: 'text', half: true },
    { key: 'items', label: 'সূচি (প্রতি লাইনে: সময় | পর্ব | কে)', type: 'textarea', rows: 8 },
  ],
  defaults: () => ({
    title: 'অনুষ্ঠানসূচি',
    event: 'দিনব্যাপী সাংবাদিকতা কর্মশালা',
    date: '',
    venue: 'ঢাকা',
    items: '৯:৩০ | নিবন্ধন ও সকালের নাস্তা |\n১০:০০ | উদ্বোধন ও স্বাগত বক্তব্য | সম্পাদক\n১০:৩০ | মোবাইলে ভিডিও ধারণ | প্রশিক্ষক\n১২:০০ | ফ্যাক্টচেকের কৌশল | প্রশিক্ষক\n১:০০ | মধ্যাহ্নভোজ ও নামাজ |\n২:০০ | হাতে-কলমে সম্পাদনা | দলগত কাজ\n৪:০০ | সনদ বিতরণ ও সমাপনী | প্রধান অতিথি',
  }),
  draw(v, c) {
    const { W, H, s, pal } = c
    let o = rect(0, 0, W, H, '#FFFFFF')
    const head = Math.max(H * 0.2, 290 * s)
    o += rect(0, 0, W, head, lin(c, [[0, pal.a], [1, pal.b]], 0, 0, 1, 1))
    o += brandLogo(c, 60 * s, 50 * s, 190 * s, '#FFFFFF')
    o += t1(v.title, 60 * s, head - 90 * s, { size: 80 * s, color: '#FFFFFF', weight: 700, fam: F.bnSerif, maxW: W - 120 * s })
    o += t1([v.event, dateLine(v), v.venue].filter(Boolean).join(' · '), 60 * s, head - 40 * s, { size: 30 * s, color: pal.c, weight: 400, maxW: W - 120 * s })
    const items = lines(v.items).map((l) => l.split('|').map((x) => x.trim()))
    const avail = H - head - 130 * s
    const rowH = Math.min((H > W * 1.4 ? 190 : 130) * s, avail / Math.max(1, items.length))
    const top = head + 50 * s + Math.max(0, avail - rowH * items.length) * 0.4
    o += rect(60 * s + 150 * s, top, 4 * s, rowH * items.length - 20 * s, mix(pal.b, '#ffffff', 0.6))
    items.forEach(([t, what, who], i) => {
      const y = top + i * rowH
      o += t1(t, 60 * s, y + rowH * 0.42, { size: Math.min(40 * s, rowH * 0.3), color: pal.b, weight: 700, maxW: 130 * s })
      o += `<circle cx="${212 * s}" cy="${y + rowH * 0.32}" r="${12 * s}" fill="${pal.acc}" stroke="#fff" stroke-width="${4 * s}"/>`
      o += tb(what, 250 * s, y + rowH * 0.08, W - 310 * s, rowH * 0.5, { max: Math.min(44 * s, rowH * 0.32), min: 18 * s, color: '#0f172a', weight: 700, valign: 'middle', maxLines: 1 }).svg
      if (who) o += t1(who, 250 * s, y + rowH * 0.78, { size: Math.min(32 * s, rowH * 0.22), color: '#64748b', weight: 400, maxW: W - 310 * s })
    })
    o += rect(0, H - 20 * s, W, 20 * s, pal.b)
    o += t1(site(c), W - 60 * s, H - 40 * s, { size: 24 * s, color: '#94a3b8', anchor: 'end' })
    return o
  },
}

const thanks: Template = {
  key: 'ek-thanks',
  cat: 'eventkit',
  name: 'ধন্যবাদ ও পার্টনার',
  about: 'ইভেন্ট শেষে ধন্যবাদ — ছবি, সংখ্যা (কতজন এসেছিলেন) আর পার্টনারদের লোগো',
  sizes: KIT,
  pal: 'sobuj',
  fields: [
    { key: 'title', label: 'শিরোনাম', type: 'textarea', rows: 2, mark: true },
    { key: 'event', label: 'ইভেন্ট', type: 'text' },
    { key: 'stats', label: 'সংখ্যা (প্রতি লাইনে: সংখ্যা | কী)', type: 'textarea', rows: 3 },
    { key: 'photo', label: 'ইভেন্টের ছবি', type: 'image' },
    { key: 'partner', label: 'পার্টনার লোগো ১', type: 'image', half: true },
    { key: 'partner2', label: 'পার্টনার লোগো ২', type: 'image', half: true },
  ],
  defaults: () => ({ title: 'আপনাদের উপস্থিতিতে **সফল** হলো', event: 'মিহা তরুণ সাংবাদিক সম্মেলন ২০২৬', stats: '৩৫০+ | অংশগ্রহণকারী\n১২ | বক্তা\n৬৪ | জেলা' }),
  draw(v, c) {
    const { W, H, s, pal } = c
    const S = shape(W, H)
    let o = rect(0, 0, W, H, pal.a)
    const ph = S.land ? H : H * 0.45
    o += photo(c, v.photo, S.land ? W * 0.5 : 0, 0, S.land ? W * 0.5 : W, ph, { bg: mix(pal.b, '#000', 0.2) })
    if (!S.land) o += rect(0, ph * 0.6, W, ph * 0.4 + 2, lin(c, [[0, pal.a, 0], [1, pal.a, 1]], 0, 0, 0, 1))
    const x = 60 * s
    const w = S.land ? W * 0.5 - 100 * s : W - 120 * s
    let y = S.land ? 70 * s : ph + 10 * s
    o += brandLogo(c, S.land ? x : W - 60 * s, S.land ? y : 50 * s, 190 * s, '#FFFFFF', S.land ? 'start' : 'end')
    if (S.land) y += 120 * s
    o += t1('ধন্যবাদ', x, y + 90 * s, { size: 110 * s, color: pal.acc, weight: 700, fam: F.bnSerif })
    const t = tb(v.title, x, y + 120 * s, w, 160 * s, { max: 56 * s, min: 28 * s, color: '#FFFFFF', hi: pal.acc, valign: 'top', maxLines: 3 })
    o += t.svg + t1(v.event, x, t.bottom + 50 * s, { size: 30 * s, color: pal.c, weight: 400, maxW: w })
    const st = lines(v.stats).slice(0, 3).map((l) => l.split('|').map((z) => z.trim()))
    const sy = t.bottom + 90 * s
    const cw = w / Math.max(1, st.length)
    st.forEach(([n, k], i) => {
      o += `<rect x="${x + i * cw}" y="${sy}" width="${cw - 16 * s}" height="${150 * s}" rx="${18 * s}" fill="rgba(255,255,255,.1)"/>`
      o += t1(n, x + i * cw + (cw - 16 * s) / 2, sy + 78 * s, { size: 60 * s, color: pal.acc, anchor: 'middle', weight: 700, maxW: cw - 30 * s })
      o += t1(k, x + i * cw + (cw - 16 * s) / 2, sy + 124 * s, { size: 26 * s, color: '#FFFFFF', anchor: 'middle', weight: 400, maxW: cw - 30 * s })
    })
    o += partners(c, looks(c, 'summit'), v, S.land ? x : W / 2, H - 120 * s, 70 * s, S.land ? 'start' : 'middle')
    return o
  },
}

export const EVENT_TEMPLATES: Template[] = [...EVENTS, speaker, countdown, schedule, thanks]
export { gold }
void on
