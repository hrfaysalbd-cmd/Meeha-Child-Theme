/** r71 — motion graphics: quotes and people, time, pointers. */
import { around, BLUE, box, clamp, clipTo, curve, disc, ease, GOLD, GREEN, group, icon, inn, lerp, linear, loop, mixHex, NAVY, num, PAPER, poly, pop, RED, rgba, ring, SOFT, TAU, trail, WHITE, widthOf, win, wave, words, type Draw, type Pt } from './kit'

// ---- quotes and people ----
const Q = group('উক্তি ও মানুষ')

Q.add('quotemarks', 'উদ্ধৃতি চিহ্ন', 'বড় চিহ্ন এসে কথাটি ফোটে', { ar: 0.52, w: 0.52, x: 0.24, y: 0.28, color: RED, text: 'এখানে উক্তিটি লিখুন', sub: 'বক্তার নাম, পরিচয়', dur: 6, sfx: 'soft' }, (g) => {
  const { ctx, W, H, t, d, col, ink } = g
  const q = inn(t, 0, 0.45)
  box(g, 0, 34, W, (H - 34) * q, 18, 'rgba(255,255,255,0.97)', 20)
  around(ctx, 72, 40, { z: pop(t, 0.15) }, () => {
    disc(ctx, 72, 40, 40, col)
    words(ctx, '“', 72, 66, { px: 110, disp: true, al: 'center', max: 80, color: ink })
  })
  if (q > 0.6) {
    words(ctx, d.text, 34, 160, { px: 44, max: W - 68, lines: 3, color: NAVY, from: 0.45, t })
    box(g, 34, H - 62, 60 * inn(t, 1), 5, 2, col)
    words(ctx, d.sub, 108, H - 58, { px: 26, max: W - 140, color: SOFT, from: 1.1, t })
  }
})
Q.add('quoteside', 'পাশে দাগের উক্তি', 'ভিডিওর ওপর হালকা, পাশে রঙিন দাগ', { ar: 0.36, w: 0.56, y: 0.5, color: GOLD, text: 'এখানে উক্তিটি লিখুন', sub: 'বক্তার নাম', dur: 6 }, (g) => {
  const { ctx, W, H, t, d, col } = g
  ctx.fillStyle = linear(ctx, 0, 0, W, 0, [0, `rgba(4,14,28,${0.82 * inn(t, 0)})`], [1, 'rgba(4,14,28,0)'])
  ctx.fillRect(0, 0, W, H)
  const q = inn(t, 0, 0.5)
  box(g, 0, (H / 2) * (1 - q), 10, H * q, 0, col)
  words(ctx, `“${d.text}”`, 38, H / 2 - 22, { px: 50, max: W - 70, lines: 3, from: 0.3, t })
  words(ctx, d.sub, 38, H - 28, { px: 27, max: W - 70, color: col, from: 1, t })
})
Q.add('bubble', 'কথার বুদবুদ', 'বুদবুদ ফুলে ওঠে, ভেতরে কথা', { ar: 0.44, w: 0.38, x: 0.55, y: 0.15, color: WHITE, text: 'এখানে কথাটি লিখুন', sfx: 'bubble' }, (g) => {
  const { ctx, W, H, t, d, col, ink } = g
  around(ctx, 120, H, { z: pop(t, 0, 0.5) }, () => {
    box(g, 0, 0, W, H - 50, 40, col, 18)
    poly(ctx, [[90, H - 54], [180, H - 54], [84, H]], col)
    if (t > 0.3) words(ctx, d.text, W / 2, (H - 50) / 2, { px: 50, disp: true, al: 'center', max: W - 70, lines: 3, color: ink, from: 0.3, t })
  })
})
Q.add('messages', 'মেসেজের কথোপকথন', 'ফোনের বার্তার মতো একে একে আসে', { ar: 0.95, w: 0.32, x: 0.62, y: 0.12, color: '#1E88E5', text: 'প্রথম বার্তা এখানে\nউত্তর এখানে\nতৃতীয় বার্তা এখানে', sub: 'কার সঙ্গে কথা', dur: 8, ask: { text: 'বার্তা (প্রতি লাইনে একটি, একবার বাঁয়ে একবার ডানে)', sub: 'ওপরের নাম' }, sfx: 'message' }, (g) => {
  const { ctx, W, H, t, d, dur, col, ink } = g
  box(g, 0, 0, W, H, 36, `rgba(242,246,251,${0.98 * inn(t, 0, 0.3)})`, 22)
  clipTo(ctx, 0, 0, W, 92, 36, () => {
    ctx.fillStyle = NAVY
    ctx.fillRect(0, 0, W, 92)
  })
  ctx.fillStyle = NAVY
  ctx.fillRect(0, 50, W, 42)
  disc(ctx, 56, 46, 28, '#51688A')
  icon(ctx, 'user', 56, 46, 36, WHITE)
  words(ctx, d.sub, 100, 46, { px: 34, max: W - 130 })
  const rows = d.text.split('\n').filter((x) => x.trim()).slice(0, 4)
  const step = Math.min(1.5, (dur - 1.6) / Math.max(1, rows.length))
  const h = (H - 110) / Math.max(3, rows.length)
  rows.forEach((r, i) => {
    const from = 0.5 + i * step
    const mine = i % 2 === 1
    if (t < from) {
      if (t > from - Math.min(0.6, step * 0.5)) {
        const x = mine ? W - 110 : 30
        box(g, x, 112 + i * h, 84, 44, 22, mine ? rgba(col, 0.4) : '#DCE5EF')
        for (let j = 0; j < 3; j++) disc(ctx, x + 22 + j * 20, 134 + i * h - wave(t, 0.6, j * 0.2) * 8, 6, SOFT)
      }
      return
    }
    const w = Math.min(W * 0.78, widthOf(ctx, r, 32) + 52)
    const x = mine ? W - w - 24 : 24
    around(ctx, mine ? W - 24 : 24, 112 + i * h + h, { z: pop(t, from, 0.35) }, () => {
      box(g, x, 112 + i * h, w, h - 16, 26, mine ? col : WHITE, 5)
      words(ctx, r, x + 26, 112 + i * h + (h - 16) / 2, { px: 32, max: w - 48, lines: 3, lh: 1.2, color: mine ? ink : NAVY })
    })
  })
})
Q.add('call', 'ফোনে যুক্ত', 'ফোন কাঁপে, পাশে গলার ঢেউ', { ar: 0.3, w: 0.5, y: 0.6, color: GREEN, text: 'অতিথির নাম', sub: 'ফোনে যুক্ত আছেন', dur: 6, sfx: 'phone' }, (g) => {
  const { ctx, W, H, t, d, col, ink } = g
  const R = H / 2 - 6
  box(g, R, 14, (W - R) * inn(t, 0.15), H - 28, 22, 'rgba(8,24,46,0.95)', 14)
  if (t > 0.4) {
    words(ctx, d.text, H + 14, 58, { px: 46, disp: true, max: W - H - 40, from: 0.4, t })
    words(ctx, d.sub, H + 14, 100, { px: 24, max: W - H - 40, color: '#8FE0AE' })
    for (let i = 0; i < 34; i++) {
      const h = 6 + 26 * Math.abs(Math.sin(t * 7 + i * 1.7) * Math.sin(t * 2.3 + i * 0.6))
      box(g, H + 16 + i * ((W - H - 50) / 34), 138 - h / 2, 5, h, 2.5, col)
    }
  }
  for (let i = 0; i < 2; i++) ring(ctx, H / 2, H / 2, R * (0.75 + loop(t, 1.4, i / 2) * 0.5), 4, rgba(col, 1 - loop(t, 1.4, i / 2)))
  disc(ctx, H / 2, H / 2, R * 0.8, col)
  around(ctx, H / 2, H / 2, { a: Math.sin(t * 40) * 0.14 * (loop(t, 1.6) < 0.45 ? 1 : 0) }, () => icon(ctx, 'phone', H / 2, H / 2, 78, ink))
})
Q.add('nameplate', 'ভাঁজ খোলা নাম', 'তিন ভাঁজে নাম ও পরিচয় খোলে', { ar: 0.22, w: 0.44, y: 0.74, color: RED, text: 'নাম লিখুন', sub: 'পদবি বা পরিচয়', dur: 5, sfx: 'whoosh-air' }, (g) => {
  const { ctx, W, H, t, d, col, ink } = g
  const a = inn(t, 0, 0.35)
  const b = inn(t, 0.25, 0.4)
  poly(ctx, [[0, 0], [22 * a, 0], [22 * a, H], [0, H]], GOLD)
  poly(ctx, [[22, 0], [22 + (W - 60) * b, 0], [22 + (W - 60) * b - 30 * b, 84], [22, 84]], col)
  const c = inn(t, 0.45, 0.4)
  poly(ctx, [[22, 84], [22 + W * 0.7 * c, 84], [22 + W * 0.7 * c - 18 * c, H], [22, H]], WHITE)
  if (b > 0.6) words(ctx, d.text, 48, 43, { px: 52, disp: true, max: W - 150, color: ink, from: 0.35, t })
  if (c > 0.6) words(ctx, d.sub, 48, 108, { px: 27, max: W * 0.6, color: NAVY, from: 0.6, t })
})
Q.add('hidden', 'পরিচয় গোপন', 'তালা বন্ধ হয়, পরিচয় ঢাকা', { ar: 0.2, w: 0.46, y: 0.76, color: '#46628A', text: 'পরিচয় গোপন রাখা হয়েছে', sub: 'নিরাপত্তার জন্য', sfx: 'click' }, (g) => {
  const { ctx, W, H, t, d, col, ink } = g
  box(g, 0, 0, W * inn(t, 0, 0.4), H, 60, 'rgba(8,18,32,0.94)', 14)
  around(ctx, H / 2, H / 2, { z: pop(t, 0.1) }, () => {
    disc(ctx, H / 2, H / 2, H / 2 - 8, col)
    around(ctx, H / 2, H / 2, { a: Math.sin(win(t, 0.5, 0.9) * TAU * 1.5) * 0.2 }, () => icon(ctx, 'lock', H / 2, H / 2, 58, ink))
  })
  words(ctx, d.text, H + 12, 48, { px: 36, max: W - H - 50, from: 0.35, t })
  words(ctx, d.sub, H + 12, 88, { px: 23, max: W - H - 50, color: '#9DB2CC', from: 0.6, t })
})
Q.add('comment', 'দর্শকের মন্তব্য', 'সোশ্যাল মন্তব্যের কার্ড, পছন্দ বাড়ে', { ar: 0.4, w: 0.46, x: 0.27, y: 0.32, color: '#1877F2', text: 'এখানে মন্তব্যটি লিখুন', sub: 'মন্তব্যকারীর নাম', value: 120, dur: 5, ask: { text: 'মন্তব্য', sub: 'নাম', value: 'কতজন পছন্দ করেছেন' }, sfx: 'pop' }, (g) => {
  const { ctx, W, H, t, d, col } = g
  around(ctx, W / 2, H / 2, { z: pop(t, 0, 0.4) }, () => {
    box(g, 0, 0, W, H, 24, WHITE, 20)
    disc(ctx, 62, 62, 34, '#C8D6E6')
    icon(ctx, 'user', 62, 64, 42, WHITE)
    words(ctx, d.sub, 112, 62, { px: 32, max: W - 140, color: NAVY })
    words(ctx, d.text, 32, 136, { px: 32, max: W - 64, lines: 2, w: 500, color: '#23364F', from: 0.3, t })
    const z = pop(t, 1)
    around(ctx, 50, H - 32, { z }, () => {
      disc(ctx, 50, H - 32, 20, col)
      icon(ctx, 'thumb', 50, H - 33, 22, WHITE)
    })
    if (z > 0) words(ctx, num(Math.round(d.value * ease.outCubic(win(t, 1, 2.2)))), 80, H - 31, { px: 26, max: 200, color: SOFT })
  })
})
Q.add('panel', 'আলোচনার অতিথি', 'তিনজনের নাম একসাথে', { ar: 0.36, w: 0.66, x: 0.17, y: 0.58, color: BLUE, text: 'প্রথম অতিথি\nদ্বিতীয় অতিথি\nতৃতীয় অতিথি', sub: 'আজকের আলোচনায়', dur: 6, ask: { text: 'অতিথিদের নাম (প্রতি লাইনে একজন)', sub: 'শিরোনাম' }, sfx: 'whoosh' }, (g) => {
  const { ctx, W, H, t, d, col, ink } = g
  const rows = d.text.split('\n').filter((x) => x.trim()).slice(0, 4)
  const w = W / Math.max(1, rows.length)
  rows.forEach((r, i) => {
    const q = inn(t, 0.2 + i * 0.14, 0.45)
    if (q <= 0) return
    const x = i * w + 6
    const y = 54 + (1 - q) * 80
    ctx.save()
    ctx.globalAlpha *= q
    box(g, x, y, w - 12, H - 60, 14, WHITE, 12)
    clipTo(ctx, x, y, w - 12, 94, 14, () => {
      ctx.fillStyle = linear(ctx, x, y, x, y + 94, [0, mixHex(col, WHITE, 0.65)], [1, mixHex(col, WHITE, 0.4)])
      ctx.fillRect(x, y, w, 94)
      icon(ctx, 'user', x + w / 2 - 6, y + 58, 84, col)
    })
    words(ctx, r, x + w / 2 - 6, y + 94 + (H - 154) / 2, { px: 27, al: 'center', max: w - 34, lines: 2, lh: 1.15, color: NAVY })
    ctx.restore()
  })
  const tw = widthOf(ctx, d.sub, 28, true) + 50
  const q = pop(t, 0)
  around(ctx, W / 2, 24, { z: q }, () => {
    box(g, W / 2 - tw / 2, 0, tw, 48, 24, col, 8)
    words(ctx, d.sub, W / 2, 25, { px: 28, disp: true, al: 'center', max: W, color: ink })
  })
})

// ---- time ----
const T = group('সময় ও তারিখ')

T.add('clock', 'দেয়াল ঘড়ি', 'কাঁটা দ্রুত ঘুরে সময় পেরোয়', { ar: 0.3, w: 0.46, y: 0.3, color: RED, text: 'রাত ১০টা ৩০', sub: 'ঘটনার সময়', value: 10, value2: 30, dur: 5, ask: { text: 'সময়ের লেখা', sub: 'ছোট লেখা', value: 'ঘড়ির ঘণ্টা', value2: 'ঘড়ির মিনিট' }, sfx: 'clock' }, (g) => {
  const { ctx, W, H, t, d, col } = g
  const R = H / 2 - 6
  box(g, R, 24, (W - R) * inn(t, 0.2), H - 48, 14, NAVY, 14)
  if (t > 0.45) {
    words(ctx, d.sub, H + 16, 58, { px: 24, max: W - H - 40, color: GOLD })
    words(ctx, d.text, H + 16, 106, { px: 52, disp: true, max: W - H - 40, from: 0.45, t })
  }
  around(ctx, H / 2, H / 2, { z: pop(t, 0) }, () => {
    disc(ctx, H / 2, H / 2, R, WHITE)
    ring(ctx, H / 2, H / 2, R - 4, 9, col)
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU
      trail(ctx, [[H / 2 + Math.cos(a) * (R - 16), H / 2 + Math.sin(a) * (R - 16)], [H / 2 + Math.cos(a) * (R - (i % 3 ? 22 : 30)), H / 2 + Math.sin(a) * (R - (i % 3 ? 22 : 30))]], 1, i % 3 ? 3 : 6, NAVY)
    }
    // the hands run and stop at the hour that is written
    const m = ((d.value % 12) + d.value2 / 60 - (1 - ease.outCubic(win(t, 0.1, 1.8))) * 3) * TAU
    const hand = (a: number, len: number, w: number, c: string) => trail(ctx, [[H / 2, H / 2], [H / 2 + Math.sin(a) * len, H / 2 - Math.cos(a) * len]], 1, w, c)
    hand(m / 12, R * 0.45, 9, NAVY)
    hand(m, R * 0.68, 6, NAVY)
    disc(ctx, H / 2, H / 2, 9, col)
  })
})
T.add('calendar', 'ক্যালেন্ডারের পাতা', 'পাতা উল্টে তারিখে থামে', { ar: 1.05, w: 0.2, x: 0.4, y: 0.28, color: RED, text: 'ডিসেম্বর', sub: 'শনিবার', value: 26, ask: { text: 'মাস', sub: 'বার', value: 'তারিখ' }, sfx: 'paper' }, (g) => {
  const { ctx, W, H, t, d, col, ink } = g
  around(ctx, W / 2, H / 2, { z: pop(t, 0, 0.4) }, () => {
    box(g, 20, 40, W - 40, H - 50, 36, WHITE, 24)
    clipTo(ctx, 20, 40, W - 40, 150, 36, () => {
      ctx.fillStyle = col
      ctx.fillRect(20, 40, W - 40, 150)
    })
    ctx.fillStyle = col
    ctx.fillRect(20, 120, W - 40, 60)
    words(ctx, d.text, W / 2, 124, { px: 74, disp: true, al: 'center', max: W - 120, color: ink })
    for (const x of [150, W - 150]) box(g, x - 13, 6, 26, 78, 13, NAVY)
    const n = 7
    const k = win(t, 0.3, 1.5) * n
    const i = Math.min(n, Math.floor(k))
    const date = (j: number) => num(Math.max(1, d.value - (n - j)))
    const mid = 350
    words(ctx, date(i), W / 2, mid, { px: 260, disp: true, al: 'center', max: W - 100, color: NAVY })
    if (i < n) {
      const q = k - i
      around(ctx, W / 2, 184, { zy: 1 - q }, () => {
        ctx.fillStyle = mixHex('#FFFFFF', '#C8D6E6', q)
        ctx.fillRect(22, 184, W - 44, H - 260)
        words(ctx, num(Math.max(1, d.value - (n - i) - 1)), W / 2, mid, { px: 260, disp: true, al: 'center', max: W - 100, color: NAVY })
      })
    }
    words(ctx, d.sub, W / 2, H - 70, { px: 46, al: 'center', max: W - 100, color: SOFT })
  })
})
T.add('count321', 'তিন দুই এক', 'সিনেমার মতো বৃত্ত কমে শূন্যে নামে', { ar: 1, w: 0.26, x: 0.37, y: 0.27, color: GOLD, text: '', value: 5, dur: 5.3, ask: { value: 'কত থেকে শুরু' }, sfx: 'count-beep' }, (g) => {
  const { ctx, W, H, t, d, dur, col } = g
  const n = Math.max(1, Math.round(d.value))
  const each = (dur - 0.35) / n
  const i = Math.min(n - 1, Math.floor(t / each))
  const q = (t - i * each) / each
  disc(ctx, W / 2, H / 2, W / 2 - 6, 'rgba(6,16,30,0.9)')
  ring(ctx, W / 2, H / 2, W / 2 - 34, 26, 'rgba(255,255,255,0.14)')
  ring(ctx, W / 2, H / 2, W / 2 - 34, 26, col, 0, clamp(1 - q), 'butt')
  around(ctx, W / 2, H / 2, { z: lerp(1.35, 0.95, ease.outCubic(clamp(q * 1.6))) }, () => words(ctx, num(n - i), W / 2, H / 2, { px: 330, disp: true, al: 'center', max: 400 }))
})
T.add('timeline', 'ঘটনার রেখা', 'সময় ধরে ঘটনাগুলো একে একে', { ar: 0.34, w: 0.8, x: 0.1, y: 0.55, color: RED, text: 'সকাল ৮টা | প্রথম ঘটনা\nদুপুর ১২টা | দ্বিতীয় ঘটনা\nবিকেল ৪টা | তৃতীয় ঘটনা', dur: 8, ask: { text: 'সময় | ঘটনা (প্রতি লাইনে একটি)' }, sfx: 'ticking' }, (g) => {
  const { ctx, W, H, t, d, dur, col } = g
  const rows = d.text.split('\n').filter((x) => x.trim()).slice(0, 5)
  const n = rows.length
  box(g, 0, 0, W, H, 14, `rgba(8,24,46,${0.93 * inn(t, 0, 0.3)})`, 16)
  const w = (W - 40) / Math.max(1, n)
  const step = Math.min(1.4, (dur - 1.6) / Math.max(1, n))
  trail(ctx, [[20, 94], [W - 20, 94]], clamp((t - 0.2) / (step * n + 0.1)), 5, col)
  rows.forEach((r, i) => {
    const [a, b = ''] = r.split('|').map((x) => x.trim())
    const x = 20 + w * (i + 0.5)
    const at = 0.2 + step * (i + 0.5)
    around(ctx, x, 94, { z: pop(t, at) }, () => {
      disc(ctx, x, 94, 14, col)
      disc(ctx, x, 94, 6, WHITE)
    })
    words(ctx, a, x, 50, { px: 28, disp: true, al: 'center', max: w - 14, color: GOLD, from: at, t })
    words(ctx, b, x, 152, { px: 23, al: 'center', max: w - 20, lines: 3, lh: 1.22, from: at + 0.1, t })
  })
})
T.add('stopwatch', 'সময় গোনা', 'স্টপওয়াচে সেকেন্ড বাড়ে', { ar: 0.24, w: 0.34, x: 0.62, y: 0.07, color: RED, text: 'মিনিট', value: 5, dur: 6, ask: { text: 'একক', value: 'কত পর্যন্ত' }, sfx: 'ticking' }, (g) => {
  const { ctx, W, H, t, d, dur, col, ink } = g
  box(g, 0, 0, W * inn(t, 0, 0.35), H, H / 2, 'rgba(8,24,46,0.94)', 12)
  if (t < 0.2) return
  const q = win(t, 0.3, dur - 1.2)
  disc(ctx, H / 2, H / 2, H / 2 - 12, col)
  ctx.beginPath()
  ctx.moveTo(H / 2, H / 2)
  ctx.arc(H / 2, H / 2, H / 2 - 22, -Math.PI / 2, -Math.PI / 2 + q * TAU)
  ctx.fillStyle = rgba(ink, 0.85)
  ctx.fill()
  const n = num(Math.round(d.value * q))
  words(ctx, n, H + 18, H / 2, { px: 92, disp: true, max: 210 })
  words(ctx, d.text, H + 30 + Math.min(210, widthOf(ctx, n, 92, true)), H / 2 + 12, { px: 38, max: W - H - 260, color: GOLD })
})
T.add('ago', 'কত দিন আগে', 'ফিতা পেছনে ঘোরে, তারপর সময় লেখা', { ar: 0, w: 1, x: 0, y: 0, color: '#D9C39A', text: '৫ বছর আগে', sub: 'ফিরে দেখা', dur: 3, sfx: 'rewind' }, (g) => {
  const { ctx, W, H, t, d, col } = g
  ctx.fillStyle = `rgba(20,14,6,${0.62 * inn(t, 0, 0.3)})`
  ctx.fillRect(0, 0, W, H)
  for (let i = 0; i < 9; i++) {
    const y = loop(t, 0.5, i / 9) * H
    ctx.fillStyle = `rgba(255,255,255,${0.1 * (1 - win(t, 0.6, 1.1))})`
    ctx.fillRect(0, H - y, W, 5)
  }
  const z = lerp(1.25, 1, inn(t, 0.2, 0.9))
  around(ctx, W / 2, H / 2, { z, alpha: win(t, 0.2, 0.7) }, () => {
    for (const s of [-1, 1]) trail(ctx, [[W / 2 + s * 60, H / 2 - 120], [W / 2 + s * 360, H / 2 - 120]], inn(t, 0.5, 0.7), 4, col)
    words(ctx, '◆', W / 2, H / 2 - 120, { px: 30, al: 'center', max: 60, color: col })
    words(ctx, d.text, W / 2, H / 2, { px: 150, disp: true, al: 'center', max: W * 0.86, color: '#FFF6E2' })
    words(ctx, d.sub, W / 2, H / 2 + 120, { px: 46, al: 'center', max: W * 0.8, color: col })
  })

})
T.add('hourglass', 'সময় ফুরাচ্ছে', 'বালুঘড়ির বালু নামে', { ar: 0.34, w: 0.42, y: 0.55, color: GOLD, text: 'সময় বাকি ২ দিন', sub: 'শেষ সময়', dur: 6, sfx: 'ticking' }, (g) => {
  const { ctx, W, H, t, d, dur, col } = g
  box(g, 0, 0, W * inn(t, 0, 0.4), H, 16, 'rgba(8,24,46,0.95)', 14)
  if (t < 0.2) return
  const c = 100
  const q = win(t, 0.3, dur - 0.6)
  const bulb = (dir: 1 | -1) => {
    ctx.beginPath()
    ctx.moveTo(c - 46, H / 2 + dir * 78)
    ctx.lineTo(c + 46, H / 2 + dir * 78)
    ctx.quadraticCurveTo(c + 46, H / 2 + dir * 26, c, H / 2)
    ctx.quadraticCurveTo(c - 46, H / 2 + dir * 26, c - 46, H / 2 + dir * 78)
  }
  for (const s of [-1, 1] as const) {
    ctx.save()
    bulb(s)
    ctx.fillStyle = 'rgba(255,255,255,0.14)'
    ctx.fill()
    ctx.clip()
    ctx.fillStyle = col
    if (s < 0) ctx.fillRect(c - 50, H / 2 - 70 + 66 * q, 100, 100)
    else ctx.fillRect(c - 50, H / 2 + 78 - 58 * q, 100, 90)
    ctx.restore()
  }
  if (q < 1) trail(ctx, [[c, H / 2 - 4], [c, H / 2 + 74]], 1, 4, col)
  for (const s of [-1, 1]) box(g, c - 58, H / 2 + s * 84 - 6, 116, 12, 6, WHITE)
  words(ctx, d.sub, 190, 58, { px: 25, max: W - 220, color: col, from: 0.3, t })
  words(ctx, d.text, 190, 122, { px: 50, disp: true, max: W - 220, lines: 2, from: 0.4, t })
})
T.add('datestamp', 'তারিখের সিল', 'গোল সিল ঠাস করে বসে', { ar: 1, w: 0.18, x: 0.77, y: 0.1, color: '#B3261E', text: '২৬ ডিসেম্বর', sub: '২০২৬', sfx: 'stamp' }, (g) => {
  const { ctx, W, H, t, d, col } = g
  const q = win(t, 0, 0.22)
  around(ctx, W / 2, H / 2, { z: lerp(1.9, 1, q * q), a: -0.2, alpha: q }, () => {
    disc(ctx, W / 2, H / 2, W / 2 - 14, 'rgba(255,255,255,0.92)')
    ring(ctx, W / 2, H / 2, W / 2 - 26, 16, col)
    ring(ctx, W / 2, H / 2, W / 2 - 54, 5, col)
    words(ctx, d.text, W / 2, H / 2 - 20, { px: 90, disp: true, al: 'center', max: W - 150, color: col })
    words(ctx, d.sub, W / 2, H / 2 + 76, { px: 66, disp: true, al: 'center', max: W - 220, color: col })
  })
})

// ---- pointers ----
const M = group('চিহ্ন ও নির্দেশক')
const glow = (g: Draw, on = true) => {
  g.ctx.shadowColor = on ? 'rgba(0,0,0,0.55)' : 'transparent'
  g.ctx.shadowBlur = on ? 12 * g.k : 0
}

M.add('arrowcurve', 'বাঁকা তির', 'তির এঁকে জায়গাটি দেখায়', { ar: 0.7, w: 0.2, x: 0.4, y: 0.3, color: GOLD, sfx: 'whoosh-fast' }, (g) => {
  const { ctx, W, H, t, col } = g
  glow(g)
  const at = trail(ctx, curve([50, H - 60], [90, 80], [380, 10], [W - 90, H - 130]), ease.inOutCubic(win(t, 0, 0.6)), 32, col)
  around(ctx, at.x, at.y, { a: at.a, z: 1 + 0.05 * Math.sin(t * 6) }, () => poly(ctx, [[at.x + 74, at.y], [at.x - 26, at.y - 62], [at.x - 8, at.y], [at.x - 26, at.y + 62]], col))
  glow(g, false)
})
M.add('arrowbounce', 'লাফানো তির', 'নিচের দিকে ঠেলে ঠেলে দেখায়', { ar: 1.2, w: 0.09, x: 0.45, y: 0.25, color: RED, sfx: 'pop' }, (g) => {
  const { ctx, W, H, t, col } = g
  const y = Math.abs(Math.sin(t * 4)) * -70
  around(ctx, W / 2, H / 2, { z: pop(t, 0) }, () => {
    glow(g)
    poly(ctx, [[W / 2 - 90, 90 + y], [W / 2 + 90, 90 + y], [W / 2 + 90, 370 + y], [W / 2 + 220, 370 + y], [W / 2, 650 + y], [W / 2 - 220, 370 + y], [W / 2 - 90, 370 + y]].map(([a, b]) => [a, b] as Pt), WHITE)
    glow(g, false)
    poly(ctx, [[W / 2 - 66, 114 + y], [W / 2 + 66, 114 + y], [W / 2 + 66, 394 + y], [W / 2 + 166, 394 + y], [W / 2, 610 + y], [W / 2 - 166, 394 + y], [W / 2 - 66, 394 + y]], col)
  })
})
M.add('circledraw', 'হাতে আঁকা গোল', 'মার্কারের টানে গোল দাগ', { ar: 0.7, w: 0.22, x: 0.39, y: 0.3, color: RED, sfx: 'whoosh-fast' }, (g) => {
  const { ctx, W, H, t, col } = g
  const pts = Array.from({ length: 90 }, (_, i): Pt => {
    const a = -2.4 + (i / 89) * TAU * 1.16
    const r = 1 - i * 0.0011
    return [W / 2 + Math.cos(a) * (W / 2 - 34) * r, H / 2 + Math.sin(a) * (H / 2 - 32) * r + i * 0.12]
  })
  glow(g)
  trail(ctx, pts, ease.inOutCubic(win(t, 0, 0.8)), 20, col)
  glow(g, false)
})
M.add('underline', 'মার্কারের দাগ', 'লেখার নিচে দুই টানের দাগ', { ar: 0.14, w: 0.34, x: 0.33, y: 0.5, color: GOLD, sfx: 'whoosh-fast' }, (g) => {
  const { ctx, W, t, col } = g
  trail(ctx, curve([16, 26], [200, 4], [420, 14], [W - 18, 22]), ease.inOutCubic(win(t, 0, 0.35)), 18, col)
  trail(ctx, curve([W - 60, 50], [380, 34], [240, 48], [90, 62]), ease.inOutCubic(win(t, 0.3, 0.6)), 13, col)
})
M.add('highlight', 'হাইলাইটার', 'কাগজের লাইনের ওপর হলুদ রং', { ar: 0.14, w: 0.4, x: 0.3, y: 0.45, color: '#FFE34D', sfx: 'paper' }, (g) => {
  const { ctx, W, H, t, col } = g
  ctx.globalCompositeOperation = 'multiply'
  const w = (W - 12) * ease.inOutCubic(win(t, 0, 0.6))
  if (w > 4) poly(ctx, [[8, 10], [w * 0.5, 6], [w, 10], [w + 6, H * 0.5], [w - 3, H - 8], [w * 0.4, H - 4], [4, H - 9], [10, H / 2]], col)
  ctx.globalCompositeOperation = 'source-over'
})
M.add('crossout', 'কাটা দাগ', 'দুই টানে ভুল জিনিস কেটে দেয়', { ar: 1, w: 0.14, x: 0.43, y: 0.36, color: RED, sfx: 'buzzer' }, (g) => {
  const { ctx, W, H, t, col } = g
  glow(g)
  trail(ctx, curve([80, 80], [220, 200], [360, 390], [W - 80, H - 80]), inn(t, 0, 0.25), 74, col)
  trail(ctx, curve([W - 90, 90], [360, 220], [230, 380], [90, H - 90]), inn(t, 0.22, 0.25), 74, col)
  glow(g, false)
})
M.add('checkmark', 'সঠিক চিহ্ন', 'সবুজ গোলে টিক চিহ্ন', { ar: 1, w: 0.14, x: 0.43, y: 0.36, color: '#16A34A', sfx: 'success' }, (g) => {
  const { ctx, W, H, t, col, ink } = g
  const s = win(t, 0.35, 0.9)
  if (s > 0 && s < 1) for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU
    trail(ctx, [[W / 2 + Math.cos(a) * (230 + s * 20), H / 2 + Math.sin(a) * (230 + s * 20)], [W / 2 + Math.cos(a) * (230 + s * 64), H / 2 + Math.sin(a) * (230 + s * 64)]], 1, 14 * (1 - s), col)
  }
  around(ctx, W / 2, H / 2, { z: pop(t, 0) }, () => disc(ctx, W / 2, H / 2, 216, col))
  trail(ctx, [[196, 306], [270, 380], [410, 226]], inn(t, 0.22, 0.35), 54, ink)
})
M.add('bracket', 'ক্যামেরার ফোকাস', 'চার কোণা এসে জিনিসটি ধরে', { ar: 0.66, w: 0.3, x: 0.35, y: 0.28, color: WHITE, text: 'এখানে দেখুন', sfx: 'camera' }, (g) => {
  const { ctx, W, H, t, d, col } = g
  const q = lerp(60, 14, inn(t, 0, 0.45)) - Math.sin(t * 3) * 3
  const h = H - 66
  ctx.globalAlpha *= win(t, 0, 0.2)
  glow(g)
  for (const [x, y, i, j] of [[q, q, 1, 1], [W - q, q, -1, 1], [W - q, h - q, -1, -1], [q, h - q, 1, -1]]) trail(ctx, [[x, y + j * 74], [x, y], [x + i * 74, y]], 1, 12, col)
  glow(g, false)
  disc(ctx, 50 + q, 50 + q, 11, Math.floor(t * 2) % 2 ? RED : 'rgba(204,42,31,0.35)')
  const w = Math.min(W - 40, widthOf(ctx, d.text, 34) + 44) * inn(t, 0.35)
  box(g, W / 2 - w / 2, h + 8, w, 54, 8, 'rgba(8,24,46,0.9)')
  if (t > 0.6) words(ctx, d.text, W / 2, h + 36, { px: 34, al: 'center', max: W - 70 })
}
)
M.add('spotlight', 'আলোর গোল', 'চারপাশ অন্ধকার, মাঝে আলো', { ar: 0, w: 1, x: 0, y: 0, color: '#000000', value: 26, dur: 5, ask: { value: 'গোলের মাপ (১০ থেকে ৬০)' }, sfx: 'soft' }, (g) => {
  const { ctx, W, H, t, d, col } = g
  const R = lerp(Math.max(W, H) * 0.8, (Math.min(W, H) * clamp(d.value, 10, 60)) / 100, inn(t, 0, 0.7))
  const f = ctx.createRadialGradient(W / 2, H / 2, R * 0.86, W / 2, H / 2, R * 1.12)
  f.addColorStop(0, rgba(col, 0))
  f.addColorStop(1, rgba(col, 0.74))
  ctx.fillStyle = f
  ctx.fillRect(-W, -H, W * 3, H * 3)
})
M.add('magnifier', 'আতশ কাচ', 'আতশ কাচ ঘুরে ঘুরে খোঁজে', { ar: 1, w: 0.2, x: 0.4, y: 0.3, color: NAVY, sfx: 'soft' }, (g) => {
  const { ctx, W, H, t, col } = g
  const x = W / 2 - 40 + Math.cos(t * 2) * 42
  const y = H / 2 - 40 + Math.sin(t * 2.6) * 34
  around(ctx, x, y, { z: pop(t, 0) }, () => {
    glow(g)
    trail(ctx, [[x + 126, y + 126], [x + 226, y + 226]], 1, 48, col)
    ring(ctx, x, y, 160, 30, WHITE)
    glow(g, false)
    ring(ctx, x, y, 160, 14, col)
    disc(ctx, x, y, 146, 'rgba(190,225,255,0.18)')
    ring(ctx, x, y, 118, 12, 'rgba(255,255,255,0.75)', 0.78, 0.92)
  })
})
M.add('tap', 'আঙুলের চাপ', 'এখানে চাপুন, ঢেউ ছড়ায়', { ar: 1, w: 0.12, x: 0.44, y: 0.6, color: WHITE, sfx: 'click' }, (g) => {
  const { ctx, W, H, t, col } = g
  const s = loop(t, 1.2)
  const down = s < 0.18 ? s / 0.18 : 1 - win(s, 0.3, 0.6)
  for (const o of [0, 0.18]) {
    const q = clamp((s - 0.15 - o) / 0.6)
    if (q > 0) ring(ctx, W / 2, H / 2 - 100, 40 + q * 170, 20 * (1 - q), rgba(col, 1 - q))
  }
  ctx.save()
  ctx.translate(W / 2, H / 2 - 100 + (1 - down) * 40)
  ctx.scale(1 - down * 0.06, 1 - down * 0.06)
  ctx.rotate(-0.2)
  glow(g)
  ctx.beginPath()
  ctx.roundRect(-38, 0, 76, 250, 38)
  ctx.roundRect(-100, 170, 250, 200, 60)
  ctx.fillStyle = col
  ctx.fill()
  glow(g, false)
  ctx.lineWidth = 8
  ctx.strokeStyle = 'rgba(11,39,70,0.35)'
  ctx.beginPath()
  ctx.moveTo(38, 170)
  ctx.lineTo(38, 250)
  ctx.moveTo(92, 182)
  ctx.lineTo(92, 250)
  ctx.stroke()
  ctx.restore()
})
M.add('callout', 'দাগ টানা পরিচয়', 'জিনিস থেকে দাগ বেরিয়ে নাম লেখে', { ar: 0.4, w: 0.36, x: 0.4, y: 0.25, color: GOLD, text: 'জিনিসটির নাম', sub: 'ছোট ব্যাখ্যা', sfx: 'pop' }, (g) => {
  const { ctx, W, H, t, d, col } = g
  const s = loop(t, 1.6)
  ring(ctx, 40, H - 40, 12 + s * 26, 5, rgba(col, 1 - s))
  disc(ctx, 40, H - 40, 13 * pop(t, 0), col)
  trail(ctx, [[40, H - 40], [150, 96], [W - 10, 96]], ease.inOutCubic(win(t, 0.1, 0.8)), 6, col)
  glow(g)
  words(ctx, d.text, 160, 56, { px: 50, disp: true, max: W - 180, from: 0.55, t })
  words(ctx, d.sub, 160, 130, { px: 29, max: W - 180, color: '#E6EEF8', from: 0.8, t })
  glow(g, false)
})
M.add('alertbox', 'মনে রাখুন', 'বাতি জ্বলে, পাশে দরকারি কথা', { ar: 0.3, w: 0.52, x: 0.24, y: 0.62, color: GOLD, text: 'এখানে দরকারি কথাটি লিখুন', sub: 'মনে রাখুন', dur: 5, sfx: 'ding' }, (g) => {
  const { ctx, W, H, t, d, col, ink } = g
  around(ctx, W / 2, H / 2, { z: pop(t, 0, 0.45) }, () => {
    box(g, 0, 0, W, H, 18, PAPER, 18)
    clipTo(ctx, 0, 0, 130, H, 18, () => {
      ctx.fillStyle = col
      ctx.fillRect(0, 0, 130, H)
    })
    ctx.fillStyle = col
    ctx.fillRect(100, 0, 30, H)
    around(ctx, 65, H / 2, { z: 1 + 0.08 * Math.sin(t * 5) }, () => icon(ctx, 'warn', 65, H / 2 - 4, 76, ink))
    words(ctx, d.sub, 156, 40, { px: 27, disp: true, max: W - 180, color: RED })
    words(ctx, d.text, 156, 112, { px: 36, max: W - 184, lines: 3, lh: 1.24, color: NAVY, from: 0.35, t })
  })
})

export const PEOPLE_SET = [...Q.list, ...T.list, ...M.list]
