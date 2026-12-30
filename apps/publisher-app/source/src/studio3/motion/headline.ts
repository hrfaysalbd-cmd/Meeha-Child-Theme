/** r71 — motion graphics: headlines and breaking news, places, numbers. */
import { around, BLUE, box, clamp, clipTo, curve, disc, ease, GOLD, GREEN, group, icon, inn, lerp, linear, loop, mixHex, NAVY, num, poly, pop, RED, rgba, ring, SOFT, TAU, trail, WHITE, widthOf, win, wave, words, type Draw, type Pt } from './kit'

// ---- headlines ----
const H = group('শিরোনাম ও ব্রেকিং')

H.add('slam', 'ব্রেকিং স্ল্যাম', 'দুই লাল পাত এসে মিলে যায়, মাঝে বড় লেখা', { ar: 0.3, w: 0.6, x: 0.2, y: 0.35, text: 'ব্রেকিং নিউজ', sfx: 'breaking' }, (g) => {
  const { ctx, W, H, t, d, col, ink } = g
  const q = inn(t, 0, 0.3)
  poly(ctx, [[-W * (1 - q), 0], [W * q, 0], [W * q - 26, H / 2], [-W * (1 - q), H / 2]], col)
  poly(ctx, [[W * (1 - q) + 26, H / 2], [W * (2 - q), H / 2], [W * (2 - q), H], [W * (1 - q), H]], mixHex(col, '#000000', 0.22))
  const z = t < 0.3 ? 0 : lerp(1.5, 1, inn(t, 0.3, 0.22))
  around(ctx, W / 2, H / 2, { z, alpha: win(t, 0.3, 0.42) }, () => words(ctx, d.text, W / 2, H / 2, { px: 92, disp: true, al: 'center', max: W - 60, color: ink }))
  clipTo(ctx, 0, 0, W, H, 0, () => {
    const x = lerp(-120, W + 120, win(t % 3, 0.7, 1.4))
    poly(ctx, [[x, 0], [x + 60, 0], [x + 10, H], [x - 50, H]], 'rgba(255,255,255,0.28)')
  })
})
H.add('siren', 'সতর্ক আলো', 'ঘুরন্ত আলোর পাশে জরুরি খবর', { ar: 0.24, w: 0.56, y: 0.7, text: 'জরুরি খবর', sub: 'এইমাত্র পাওয়া', sfx: 'siren-soft' }, (g) => {
  const { ctx, W, H, t, d, col, ink } = g
  const q = inn(t, 0.15)
  box(g, H / 2, 12, (W - H / 2) * q, H - 24, 10, NAVY, 16)
  if (q > 0.6) {
    words(ctx, d.sub, H + 14, 40, { px: 24, color: GOLD, max: W - H - 40 })
    words(ctx, d.text, H + 14, 88, { px: 50, disp: true, max: W - H - 40, from: 0.45, t })
  }
  around(ctx, H / 2, H / 2, { z: pop(t, 0) }, () => {
    disc(ctx, H / 2, H / 2, H / 2, col)
    for (let i = 0; i < 2; i++) {
      const a = t * 5 + i * Math.PI
      ctx.beginPath()
      ctx.moveTo(H / 2, H / 2)
      ctx.arc(H / 2, H / 2, H / 2, a - 0.45, a + 0.45)
      ctx.fillStyle = 'rgba(255,255,255,0.35)'
      ctx.fill()
    }
    icon(ctx, 'warn', H / 2, H / 2 - 5, 74, ink)
  })
})
H.add('justin', 'এইমাত্র', 'ঘণ্টা দুলে ওঠে, পাশে খবর টেনে আসে', { ar: 0.17, w: 0.62, y: 0.78, color: BLUE, text: 'এখানে নতুন খবরটি লিখুন', sub: 'এইমাত্র', sfx: 'notify' }, (g) => {
  const { ctx, W, H, t, d, col, ink } = g
  const tag = Math.min(210, widthOf(ctx, d.sub, 34, true) + 84)
  const q = inn(t, 0.25, 0.5)
  box(g, 10, 6, 10 + (W - 20) * q, H - 12, 12, WHITE, 14)
  if (q > 0.5) words(ctx, d.text, tag + 26, H / 2, { px: 34, max: W - tag - 50, color: NAVY, lines: 2, from: 0.5, t })
  box(g, 0, 0, tag * inn(t, 0, 0.3), H, 12, col, 10)
  if (t > 0.2) {
    around(ctx, 36, H / 2 - 16, { a: Math.sin(t * 16) * 0.35 * (1 - win(t % 2.4, 0.1, 1.1)) }, () => icon(ctx, 'bell', 36, H / 2, 42, ink))
    words(ctx, d.sub, 64, H / 2, { px: 34, disp: true, max: tag - 74, color: ink })
  }
})
H.add('slabs', 'তিন স্ল্যাব শিরোনাম', 'লেখা লাইনে লাইনে পাতে চড়ে ঢোকে', { ar: 0.52, w: 0.56, y: 0.36, text: 'এখানে শিরোনামের\nপ্রথম কথাটি\nলিখুন', dur: 5, sfx: 'whoosh' }, (g) => {
  const { ctx, W, H, t, d, col, ink } = g
  const rows = d.text.split('\n').filter((x) => x.trim()).slice(0, 4)
  const h = Math.min(H / Math.max(1, rows.length), 112)
  rows.forEach((row, i) => {
    const q = inn(t, i * 0.14, 0.42)
    const px = Math.min(62, h * 0.6)
    const w = Math.min(W, widthOf(ctx, row, px, true) + 56)
    const fill = [col, NAVY, WHITE][i % 3]
    const y = i * h
    clipTo(ctx, 0, y, W, h - 8, 0, () => {
      box(g, -w * (1 - q), y, w, h - 8, 0, fill)
      words(ctx, row, 28 - w * (1 - q), y + h / 2 - 4, { px, disp: true, max: W - 56, color: i % 3 === 0 ? ink : i % 3 === 1 ? WHITE : NAVY })
    })
  })
})
H.add('sweep', 'দাগ টানা শিরোনাম', 'বড় শিরোনাম, নিচে রঙিন দাগ ছুটে যায়', { ar: 0.42, w: 0.6, y: 0.38, text: 'এখানে শিরোনাম লিখুন', sub: 'বিশেষ খবর', color: GOLD, sfx: 'whoosh-air' }, (g) => {
  const { ctx, W, H, t, d, col } = g
  ctx.shadowColor = 'rgba(0,0,0,0.7)'
  ctx.shadowBlur = 14 * g.k
  words(ctx, d.sub, 0, 22, { px: 28, max: W, color: col, from: 0, t })
  words(ctx, d.text, 0, 140, { px: 76, disp: true, max: W, lines: 2, lh: 1.12, from: 0.15, t })
  ctx.shadowColor = 'transparent'
  const q = inn(t, 0.4, 0.6)
  box(g, 0, H - 12, W * q, 10, 5, col)
  box(g, 0, H - 12, W * 0.18 * q, 10, 5, RED)
})
H.add('outline', 'বাক্সের শিরোনাম', 'রেখা ঘুরে বাক্স হয়, ভেতরে লেখা ফোটে', { ar: 0.4, w: 0.5, x: 0.25, y: 0.33, color: WHITE, text: 'এখানে শিরোনাম লিখুন', sub: 'আজকের আলোচনা', sfx: 'soft' }, (g) => {
  const { ctx, W, H, t, d, col } = g
  box(g, 6, 6, W - 12, H - 12, 0, `rgba(8,22,42,${0.72 * win(t, 0.3, 0.8)})`)
  trail(ctx, [[W / 2, 6], [W - 6, 6], [W - 6, H - 6], [6, H - 6], [6, 6], [W / 2, 6]], inn(t, 0, 0.9), 7, col)
  words(ctx, d.sub, W / 2, 52, { px: 26, al: 'center', max: W - 80, color: GOLD, from: 0.5, t })
  words(ctx, d.text, W / 2, H / 2 + 24, { px: 62, disp: true, al: 'center', max: W - 70, lines: 2, from: 0.6, t })
})
H.add('typing', 'টাইপ হওয়া খবর', 'টার্মিনালের মতো অক্ষরে অক্ষরে', { ar: 0.3, w: 0.56, y: 0.62, color: '#22C55E', text: 'রাত ১০টা ১৫ মিনিটে প্রথম খবর আসে', sub: 'ঘটনাক্রম', dur: 5, sfx: 'typing' }, (g) => {
  const { ctx, W, H, t, d, col } = g
  const q = inn(t, 0, 0.3)
  box(g, 0, (H / 2) * (1 - q), W, H * q, 12, 'rgba(7,14,24,0.92)', 16)
  if (q < 0.9) return
  ;['#EF4444', '#F2B01E', '#22C55E'].forEach((c, i) => disc(ctx, 26 + i * 22, 24, 6, c))
  words(ctx, d.sub, W - 22, 25, { px: 20, al: 'right', max: W - 130, color: '#8FA6C2' })
  const parts = d.text.split(' ')
  const chars = [...new Intl.Segmenter('bn', { granularity: 'grapheme' }).segment(d.text)].map((x) => x.segment)
  const n = Math.floor(chars.length * win(t, 0.35, 0.35 + Math.min(g.dur * 0.55, chars.length * 0.055)))
  const shown = chars.slice(0, n).join('')
  // the size is settled by the whole text, so it does not jump while typing
  ctx.save()
  ctx.globalAlpha = 0
  const full = words(ctx, d.text, 26, 0, { px: 40, max: W - 60, lines: 3 })
  ctx.restore()
  const wrap = words(ctx, shown || ' ', 26, 46 + (Math.max(1, Math.ceil(shown.split(' ').length / Math.max(1, parts.length) * full.lines.length)) * full.px * 1.32) / 2 + 10, { px: full.px, max: W - 60, lines: 3, color: col })
  if (Math.floor(t * 2.6) % 2 === 0) {
    const last = wrap.lines[wrap.lines.length - 1] ?? ''
    box(g, 30 + widthOf(ctx, last, full.px), 56 + Math.max(0, wrap.lines.length - 1) * full.px * 1.32 + full.px * 0.14, 5, full.px, 1, col)
  }
})
H.add('flip', 'উল্টে আসা শিরোনাম', 'একটির পর একটি লাইন উল্টে দেখায়', { ar: 0.22, w: 0.6, y: 0.7, color: NAVY, text: 'প্রথম খবরটি এখানে\nদ্বিতীয় খবরটি এখানে\nতৃতীয় খবরটি এখানে', sub: 'শিরোনাম', dur: 9, sfx: 'swipeup' }, (g) => {
  const { ctx, W, H, t, d, dur, col, ink } = g
  const rows = d.text.split('\n').filter((x) => x.trim())
  const each = (dur - 0.3) / Math.max(1, rows.length)
  const i = Math.min(rows.length - 1, Math.floor(t / each))
  const at = t - i * each
  const q = i || t < 0.4 ? inn(at, 0, 0.4) : 1
  around(ctx, W / 2, H / 2, { zy: Math.max(0.02, q) }, () => {
    box(g, 0, 0, W, H, 12, col, 16)
    box(g, 0, 0, 14, H, 6, RED)
    words(ctx, rows[i] ?? '', 110, H / 2 + 14, { px: 42, max: W - 140, lines: 2, color: ink })
    words(ctx, d.sub, 110, 22, { px: 19, max: W - 220, color: GOLD })
    words(ctx, num(i + 1), 62, H / 2 + 6, { px: 72, disp: true, al: 'center', max: 80, color: GOLD })
  })
  rows.forEach((_, n) => box(g, W - 24 - (rows.length - n) * 30, 16, 24, 6, 3, n === i ? RED : rgba(ink, 0.25)))
})
H.add('stack', 'শিরোনামের তালিকা', 'আজকের বড় খবরগুলো একে একে', { ar: 0.72, w: 0.42, y: 0.2, color: RED, text: 'প্রথম খবর\nদ্বিতীয় খবর\nতৃতীয় খবর\nচতুর্থ খবর', sub: 'আজকের শিরোনাম', dur: 8, sfx: 'news-open' }, (g) => {
  const { ctx, W, H, t, d, col, ink } = g
  const rows = d.text.split('\n').filter((x) => x.trim()).slice(0, 5)
  box(g, 0, 0, W * inn(t, 0, 0.4), 78, 10, col, 14)
  if (t > 0.25) words(ctx, d.sub, 24, 41, { px: 42, disp: true, max: W - 48, color: ink })
  const h = (H - 88) / Math.max(1, rows.length)
  rows.forEach((row, i) => {
    const q = inn(t, 0.4 + i * 0.35, 0.45)
    if (q <= 0) return
    const y = 88 + i * h
    ctx.save()
    ctx.globalAlpha *= q
    ctx.translate((1 - q) * -60, 0)
    box(g, 0, y, W, h - 8, 8, 'rgba(255,255,255,0.96)', 8)
    box(g, 0, y, 62, h - 8, 8, NAVY)
    words(ctx, num(i + 1), 31, y + h / 2 - 2, { px: 36, disp: true, al: 'center', max: 50 })
    words(ctx, row, 80, y + h / 2 - 4, { px: 30, max: W - 100, lines: 2, lh: 1.2, color: NAVY })
    ctx.restore()
  })
})
H.add('exclusive', 'এক্সক্লুসিভ ফিতা', 'কোণাকুনি ফিতা, আলো বয়ে যায়', { ar: 0.26, w: 0.36, x: 0.03, y: 0.06, color: GOLD, text: 'এক্সক্লুসিভ', sub: 'শুধু মিহা নিউজে', sfx: 'sparkle' }, (g) => {
  const { ctx, W, H, t, d, col, ink } = g
  const q = inn(t, 0, 0.5)
  const w = W * q
  poly(ctx, [[0, 0], [w, 0], [w - 40 * q, H * 0.36], [w, H * 0.72], [0, H * 0.72]], col)
  poly(ctx, [[0, H * 0.72], [w * 0.62, H * 0.72], [w * 0.58, H], [0, H]], NAVY)
  if (q > 0.5) {
    words(ctx, d.text, 24, H * 0.37, { px: 68, disp: true, max: W - 90, color: ink })
    words(ctx, d.sub, 24, H * 0.865, { px: 25, max: W * 0.52 })
  }
  clipTo(ctx, 0, 0, w, H * 0.72, 0, () => {
    const x = lerp(-100, W + 100, loop(t, 2.6))
    poly(ctx, [[x, 0], [x + 40, 0], [x, H], [x - 40, H]], 'rgba(255,255,255,0.45)')
  })
})
H.add('question', 'বড় প্রশ্ন', 'প্রশ্নচিহ্ন ঘুরে আসে, পাশে প্রশ্ন', { ar: 0.32, w: 0.56, y: 0.55, color: GOLD, text: 'এখানে প্রশ্নটি লিখুন', sub: 'যে প্রশ্নের উত্তর নেই', sfx: 'suspense' }, (g) => {
  const { ctx, W, H, t, d, col, ink } = g
  box(g, H / 2, 20, (W - H / 2) * inn(t, 0.2), H - 40, 14, NAVY, 16)
  if (t > 0.45) {
    words(ctx, d.sub, H + 24, 54, { px: 23, max: W - H - 44, color: col })
    words(ctx, d.text, H + 24, 118, { px: 44, disp: true, max: W - H - 44, lines: 2, from: 0.5, t })
  }
  around(ctx, H / 2, H / 2, { z: pop(t, 0, 0.6), a: (1 - inn(t, 0, 0.7)) * -2.4 + Math.sin(t * 2) * 0.06 }, () => {
    disc(ctx, H / 2, H / 2, H / 2 - 4, col)
    words(ctx, '?', H / 2, H / 2, { px: 150, disp: true, al: 'center', max: 140, color: ink })
  })
})
H.add('versuswords', 'দাবি ও বাস্তব', 'দুই ভাগে দুটি কথা, মাঝে দাগ', { ar: 0.42, w: 0.6, x: 0.2, y: 0.3, color: RED, text: 'যা বলা হচ্ছে\nযা জানা গেছে', sub: 'এখানে দাবিটি লিখুন\nএখানে তথ্যটি লিখুন', dur: 6, sfx: 'transition', ask: { text: 'দুই পাশের নাম (দুই লাইন)', sub: 'দুই পাশের কথা (দুই লাইন)' } }, (g) => {
  const { ctx, W, H, t, d, col } = g
  const [a = '', b = ''] = d.text.split('\n')
  const [x = '', y = ''] = d.sub.split('\n')
  const q = inn(t, 0, 0.5)
  const half = W / 2 - 5
  ;[[a, x, col, 0], [b, y, GREEN, 1]].forEach(([head, say, c, i]) => {
    const n = i as number
    const left = n ? W / 2 + 5 + (1 - q) * 200 : -(1 - q) * 200
    ctx.save()
    ctx.globalAlpha *= q
    box(g, left, 0, half, H, 14, WHITE, 16)
    box(g, left, 0, half, 66, 14, c as string)
    ctx.fillStyle = c as string
    ctx.fillRect(left, 40, half, 26)
    words(ctx, head as string, left + half / 2, 35, { px: 32, disp: true, al: 'center', max: half - 30 })
    words(ctx, say as string, left + half / 2, 66 + (H - 66) / 2, { px: 30, al: 'center', max: half - 34, lines: 4, color: NAVY, from: 0.5 + n * 0.7, t })
    ctx.restore()
  })
})

// ---- places ----
const P = group('জায়গা ও মানচিত্র')

P.add('radar', 'রাডার', 'সবুজ রাডার ঘুরে জায়গা খোঁজে', { ar: 0.36, w: 0.5, y: 0.55, color: '#22C55E', text: 'জায়গার নাম', sub: 'জেলার নাম', sfx: 'ping' }, (g) => {
  const { ctx, W, H, t, d, col } = g
  const R = H / 2 - 4
  const q = inn(t, 0.2)
  box(g, R, H / 2 - 56, (W - R) * q, 112, 12, 'rgba(6,18,30,0.92)', 14)
  if (q > 0.6) {
    words(ctx, d.text, H + 16, H / 2 - 16, { px: 46, disp: true, max: W - H - 34, from: 0.5, t })
    words(ctx, d.sub, H + 16, H / 2 + 30, { px: 25, max: W - H - 34, color: col })
  }
  around(ctx, R + 4, H / 2, { z: pop(t, 0) }, () => {
    const c = R + 4
    disc(ctx, c, H / 2, R, '#06121E')
    for (const f of [0.33, 0.66, 0.97]) ring(ctx, c, H / 2, R * f, 2, rgba(col, 0.5))
    trail(ctx, [[c - R, H / 2], [c + R, H / 2]], 1, 1.5, rgba(col, 0.4))
    trail(ctx, [[c, H / 2 - R], [c, H / 2 + R]], 1, 1.5, rgba(col, 0.4))
    const a = t * 2.4
    for (let i = 0; i < 22; i++) {
      ctx.beginPath()
      ctx.moveTo(c, H / 2)
      ctx.arc(c, H / 2, R, a - (i + 1) * 0.05, a - i * 0.05 + 0.01)
      ctx.fillStyle = rgba(col, 0.42 * (1 - i / 22))
      ctx.fill()
    }
    const s = loop(t, 1.4)
    disc(ctx, c + R * 0.32, H / 2 - R * 0.3, 8, RED)
    ring(ctx, c + R * 0.32, H / 2 - R * 0.3, 8 + s * 30, 3, rgba(RED, 1 - s))
  })
})
P.add('pindrop', 'পিন পড়া', 'পিন লাফিয়ে পড়ে, নিচে জায়গার নাম', { ar: 0.7, w: 0.26, x: 0.37, y: 0.25, text: 'জায়গার নাম', sub: 'উপজেলা, জেলা', sfx: 'pop' }, (g) => {
  const { ctx, W, t, d, col } = g
  const fall = win(t, 0, 0.35)
  const y = lerp(-140, 150, fall * fall) - Math.abs(Math.sin(win(t, 0.35, 0.95) * Math.PI * 2)) * 36 * (1 - win(t, 0.35, 0.95))
  for (let i = 0; i < 2; i++) {
    const s = loop(t, 1.8, i / 2)
    if (t > 0.4) {
      ctx.save()
      ctx.translate(W / 2, 256)
      ctx.scale(1, 0.34)
      ring(ctx, 0, 0, 20 + s * 150, 7, rgba(col, 1 - s))
      ctx.restore()
    }
  }
  icon(ctx, 'pin', W / 2, y, 230, col)
  disc(ctx, W / 2, y - 29, 22, WHITE)
  const q = inn(t, 0.5)
  if (q > 0) {
    const w = Math.max(widthOf(ctx, d.text, 50, true), widthOf(ctx, d.sub, 26)) + 60
    const ww = Math.min(W, w) * q
    box(g, W / 2 - ww / 2, 300, ww, 116, 14, WHITE, 16)
    if (q > 0.7) {
      words(ctx, d.text, W / 2, 338, { px: 50, disp: true, al: 'center', max: W - 50, color: NAVY })
      words(ctx, d.sub, W / 2, 388, { px: 26, al: 'center', max: W - 50, color: SOFT })
    }
  }
})
P.add('route', 'এক জায়গা থেকে আরেক জায়গা', 'বিন্দু থেকে বিন্দুতে বাস চলে', { ar: 0.46, w: 0.64, x: 0.18, y: 0.32, color: RED, text: 'শুরুর জায়গা\nশেষের জায়গা', sub: 'দূরত্ব বা সময় লিখুন', dur: 6, sfx: 'horn', ask: { text: 'দুই জায়গার নাম (দুই লাইন)', sub: 'মাঝের কথা' } }, (g) => {
  const { ctx, W, H, t, d, col } = g
  const [a = '', b = ''] = d.text.split('\n')
  box(g, 0, 0, W, H, 16, 'rgba(244,247,251,0.96)', 18)
  const pts = curve([70, 150], [200, 10], [400, 170], [530, 60])
  trail(ctx, pts, 1, 6, 'rgba(11,39,70,0.16)', [14, 10])
  const q = ease.inOutCubic(win(t, 0.6, 3))
  const at = trail(ctx, pts, q, 7, col)
  const end = (x: number, y: number, name: string, from: number, side: 'left' | 'right') => {
    around(ctx, x, y, { z: pop(t, from) }, () => {
      disc(ctx, x, y, 17, col)
      disc(ctx, x, y, 7, WHITE)
    })
    ctx.save()
    ctx.globalAlpha *= win(t, from, from + 0.4)
    words(ctx, name, side === 'left' ? 34 : W - 34, y + 46 + (side === 'right' ? 14 : 0), { px: 34, disp: true, al: side, max: W * 0.44, color: NAVY })
    ctx.restore()
  }
  end(70, 150, a, 0.15, 'left')
  end(530, 60, b, 0.45, 'right')
  if (t > 0.5) {
    disc(ctx, at.x, at.y, 27, NAVY)
    icon(ctx, 'bus', at.x, at.y, 32, WHITE)
  }
  words(ctx, d.sub, W / 2, H - 28, { px: 24, al: 'center', max: W - 80, color: SOFT, from: 1.2, t })
})
P.add('coords', 'স্যাটেলাইট খোঁজ', 'চারদিক থেকে দাগ এসে জায়গা ধরে', { ar: 0, w: 1, x: 0, y: 0, color: WHITE, text: 'জায়গার নাম', sub: 'জেলা, বাংলাদেশ', sfx: 'glitch-data' }, (g) => {
  const { ctx, W, H, t, d, col } = g
  const q = ease.inOutCubic(win(t, 0, 0.9))
  const cx = lerp(W * 0.2, W / 2, q)
  const cy = lerp(H * 0.75, H * 0.45, q)
  const s = lerp(420, 170, q)
  ctx.fillStyle = 'rgba(4,14,26,0.25)'
  ctx.fillRect(0, 0, W, H)
  for (const [x1, y1, x2, y2] of [[0, cy, cx - s, cy], [cx + s, cy, W, cy], [cx, 0, cx, cy - s], [cx, cy + s, cx, H]]) trail(ctx, [[x1, y1], [x2, y2]], 1, 2.5, rgba(col, 0.7))
  for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) trail(ctx, [[cx + i * s, cy + j * (s - 60)], [cx + i * s, cy + j * s], [cx + i * (s - 60), cy + j * s]], 1, 8, col)
  ring(ctx, cx, cy, 26 + wave(t, 1.2) * 14, 5, RED)
  disc(ctx, cx, cy, 9, RED)
  if (t > 0.9) {
    const w = Math.max(widthOf(ctx, d.text, 76, true), widthOf(ctx, d.sub, 34)) + 80
    const a = inn(t, 0.9)
    box(g, cx - (w / 2) * a, cy + s + 26, w * a, 150, 10, 'rgba(8,22,42,0.88)', 14)
    if (a > 0.7) {
      words(ctx, d.text, cx, cy + s + 78, { px: 76, disp: true, al: 'center', max: W * 0.8 })
      words(ctx, d.sub, cx, cy + s + 142, { px: 34, al: 'center', max: W * 0.8, color: GOLD })
    }
  }
})
P.add('signboard', 'রাস্তার সাইনবোর্ড', 'সবুজ সাইনবোর্ড ওপর থেকে নামে', { ar: 0.5, w: 0.34, y: 0.1, color: '#0F6B3E', text: 'জায়গার নাম', sub: 'মহাসড়কের নাম', sfx: 'hit' }, (g) => {
  const { ctx, W, H, t, d, col } = g
  const q = win(t, 0, 0.45)
  const y = lerp(-H, 0, ease.outCubic(q))
  around(ctx, W / 2, 0, { a: Math.sin(t * 5) * 0.05 * Math.exp(-t * 1.1) }, () => {
    ctx.translate(0, y)
    box(g, 120, 0, 12, 70, 0, '#8A97A8')
    box(g, W - 132, 0, 12, 70, 0, '#8A97A8')
    box(g, 20, 60, W - 40, H - 70, 18, col, 18)
    ctx.lineWidth = 5
    ctx.strokeStyle = WHITE
    ctx.beginPath()
    ctx.roundRect(32, 72, W - 64, H - 94, 12)
    ctx.stroke()
    icon(ctx, 'pin', 84, 60 + (H - 70) / 2, 66, GOLD)
    words(ctx, d.text, 132, 146, { px: 62, disp: true, max: W - 200 })
    words(ctx, d.sub, 132, 214, { px: 30, max: W - 200, color: '#D7F0DF' })
  })
})
P.add('globe', 'ঘুরন্ত গ্লোব', 'দেশের বাইরের খবরের জন্য', { ar: 0.4, w: 0.48, y: 0.52, color: '#3EA6FF', text: 'শহরের নাম', sub: 'দেশের নাম', sfx: 'whoosh-deep' }, (g) => {
  const { ctx, W, H, t, d, col } = g
  const R = H / 2 - 6
  const c = R + 6
  box(g, c, H / 2 - 58, (W - c) * inn(t, 0.2), 116, 58, NAVY, 14)
  if (t > 0.45) {
    words(ctx, d.text, H + 18, H / 2 - 16, { px: 48, disp: true, max: W - H - 60, from: 0.45, t })
    words(ctx, d.sub, H + 18, H / 2 + 32, { px: 25, max: W - H - 60, color: col })
  }
  around(ctx, c, H / 2, { z: pop(t, 0, 0.6) }, () => {
    disc(ctx, c, H / 2, R, radial3(g, c, H / 2, R))
    ctx.save()
    ctx.beginPath()
    ctx.arc(c, H / 2, R, 0, TAU)
    ctx.clip()
    ctx.lineWidth = 2.5
    ctx.strokeStyle = rgba(col, 0.75)
    for (let i = 0; i < 6; i++) {
      const a = loop(t, 12, i / 6) * Math.PI
      ctx.beginPath()
      ctx.ellipse(c, H / 2, Math.abs(Math.cos(a)) * R, R, 0, 0, TAU)
      ctx.stroke()
    }
    for (const f of [-0.6, -0.3, 0, 0.3, 0.6]) {
      ctx.beginPath()
      ctx.ellipse(c, H / 2 + f * R, Math.sqrt(1 - f * f) * R, R * 0.1, 0, 0, TAU)
      ctx.stroke()
    }
    ctx.restore()
    ring(ctx, c, H / 2, R, 5, col)
  })
})
const radial3 = (g: Draw, x: number, y: number, r: number) => {
  const q = g.ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r)
  q.addColorStop(0, '#2C6FB5')
  q.addColorStop(1, '#071B33')
  return q
}
P.add('distance', 'দূরত্বের মাপ', 'মাপের দাগ দুই দিকে ছড়ায়, মাঝে সংখ্যা', { ar: 0.26, w: 0.5, x: 0.25, y: 0.6, color: GOLD, text: 'কিলোমিটার দূরে', value: 12, sfx: 'whoosh' }, (g) => {
  const { ctx, W, H, t, d, col } = g
  const q = inn(t, 0, 0.7)
  const y = H - 34
  trail(ctx, [[W / 2, y], [W / 2 - (W / 2 - 14) * q, y]], 1, 7, col)
  trail(ctx, [[W / 2, y], [W / 2 + (W / 2 - 14) * q, y]], 1, 7, col)
  for (let i = 0; i <= 20; i++) {
    const x = 14 + (i * (W - 28)) / 20
    if (Math.abs(x - W / 2) < (W / 2) * q) trail(ctx, [[x, y], [x, y - (i % 5 ? 12 : 26)]], 1, 4, col)
  }
  ctx.shadowColor = 'rgba(0,0,0,0.7)'
  ctx.shadowBlur = 12 * g.k
  const n = num(Math.round(d.value * ease.outCubic(win(t, 0.2, 1.4)) * 10) / 10)
  const a = widthOf(ctx, n, 88, true)
  const b = Math.min(300, widthOf(ctx, d.text, 34))
  words(ctx, n, W / 2 - (a + b + 14) / 2, 50, { px: 88, disp: true, max: 280 })
  words(ctx, d.text, W / 2 - (a + b + 14) / 2 + Math.min(280, a) + 14, 62, { px: 34, max: 300, color: col })
  ctx.shadowColor = 'transparent'
})
P.add('citybar', 'শহরের ঘড়ি ও নাম', 'জায়গা, দিন ও সময় এক পাতে', { ar: 0.15, w: 0.44, y: 0.07, color: BLUE, text: 'জায়গার নাম', sub: 'সকাল ৯টা', sfx: 'click' }, (g) => {
  const { ctx, W, H, t, d, col, ink } = g
  const q = inn(t, 0, 0.45)
  clipTo(ctx, 0, 0, W * q, H, 45, () => {
    box(g, 0, 0, W, H, 0, col)
    box(g, W * 0.62, 0, W, H, 0, NAVY)
    icon(ctx, 'pin', 44, H / 2, 46, ink)
    words(ctx, d.text, 76, H / 2, { px: 40, disp: true, max: W * 0.62 - 90, color: ink })
    ring(ctx, W * 0.62 + 40, H / 2, 17, 4, GOLD)
    trail(ctx, [[W * 0.62 + 40, H / 2], [W * 0.62 + 40 + Math.sin(t * 1.5) * 12, H / 2 - Math.cos(t * 1.5) * 12]], 1, 4, GOLD)
    words(ctx, d.sub, W * 0.62 + 70, H / 2, { px: 30, max: W * 0.38 - 90 })
  })
})

// ---- numbers ----
const N = group('সংখ্যা ও তথ্য')

N.add('percent', 'শতকরা বৃত্ত', 'বৃত্ত ভরতে ভরতে সংখ্যা বাড়ে', { ar: 1, w: 0.24, x: 0.38, y: 0.25, color: GOLD, text: 'কিসের হার লিখুন', value: 65, dur: 5, sfx: 'riser' }, (g) => {
  const { ctx, W, H, t, d, col } = g
  const q = ease.outCubic(win(t, 0.2, 1.6))
  around(ctx, W / 2, H / 2, { z: pop(t, 0, 0.4) }, () => {
    disc(ctx, W / 2, H / 2, W / 2 - 4, 'rgba(8,24,46,0.94)')
    ring(ctx, W / 2, H / 2, W / 2 - 52, 44, 'rgba(255,255,255,0.13)')
    ring(ctx, W / 2, H / 2, W / 2 - 52, 44, col, 0, clamp(d.value / 100) * q)
    words(ctx, `${num(Math.round(d.value * q))}%`, W / 2, H / 2 - 24, { px: 150, disp: true, al: 'center', max: W * 0.62 })
    words(ctx, d.text, W / 2, H / 2 + 82, { px: 34, al: 'center', max: W * 0.54, lines: 2, color: '#C9D8EC' })
  })
})
const trend = (up: boolean) => (g: Draw) => {
  const { ctx, W, H, t, d, col } = g
  box(g, 0, 0, W * inn(t, 0, 0.35), H, 14, 'rgba(8,24,46,0.95)', 16)
  if (t < 0.25) return
  const pts: Pt[] = [[0, 0.25], [0.18, 0.4], [0.34, 0.3], [0.52, 0.56], [0.68, 0.5], [0.88, 0.92]].map(([x, y]) => [20 + x * 236, up ? H - 26 - y * (H - 70) : 26 + y * (H - 70)])
  const at = trail(ctx, pts, ease.inOutCubic(win(t, 0.3, 1.3)), 10, col)
  around(ctx, at.x, at.y, { a: at.a }, () => poly(ctx, [[at.x + 26, at.y], [at.x - 12, at.y - 22], [at.x - 12, at.y + 22]], col))
  const n = `${num(Math.round(d.value * ease.outCubic(win(t, 0.4, 1.4)) * 10) / 10)}${d.sub}`
  words(ctx, n, 296, 74, { px: 84, disp: true, max: W - 320, color: col })
  words(ctx, d.text, 296, 146, { px: 30, max: W - 320, lines: 2 })
}
N.add('up', 'বেড়েছে', 'ওপরে ওঠা তির ও সংখ্যা', { ar: 0.34, w: 0.48, y: 0.55, color: '#22C55E', text: 'কী বেড়েছে লিখুন', sub: '%', value: 25, sfx: 'swoosh-up', ask: { text: 'লেখা', sub: 'একক (%, টাকা, জন)', value: 'সংখ্যা' } }, trend(true))
N.add('down', 'কমেছে', 'নিচে নামা তির ও সংখ্যা', { ar: 0.34, w: 0.48, y: 0.55, color: '#F0524A', text: 'কী কমেছে লিখুন', sub: '%', value: 12, sfx: 'whoosh-deep', ask: { text: 'লেখা', sub: 'একক (%, টাকা, জন)', value: 'সংখ্যা' } }, trend(false))
N.add('odometer', 'মিটারের সংখ্যা', 'অঙ্কগুলো ঘুরে ঘুরে থামে', { ar: 0.42, w: 0.44, x: 0.28, y: 0.34, color: RED, text: 'কিসের সংখ্যা লিখুন', value: 12500, dur: 5, sfx: 'ticking' }, (g) => {
  const { ctx, W, t, d, col } = g
  const s = num(Math.round(d.value))
  const cells = [...s]
  const cw = Math.min(84, (W - 40) / cells.length)
  const x0 = (W - cw * cells.length) / 2
  const h = 150
  cells.forEach((ch, i) => {
    const n = '০১২৩৪৫৬৭৮৯'.indexOf(ch)
    const x = x0 + i * cw
    const q = inn(t, i * 0.05, 0.3)
    if (n < 0) {
      if (q > 0.5) words(ctx, ch, x + cw / 2, h - 34, { px: 76, disp: true, al: 'center', max: cw, color: col })
      return
    }
    box(g, x + 3, h * (1 - q) * 0.5, cw - 6, h * q, 10, NAVY, 8)
    clipTo(ctx, x + 3, 0, cw - 6, h, 10, () => {
      const roll = (n + 20) * ease.outQuart(win(t, 0.2, 1.4 + i * 0.16))
      const f = Math.floor(roll)
      for (const j of [0, 1]) words(ctx, '০১২৩৪৫৬৭৮৯'[(f + j) % 10], x + cw / 2, h / 2 + (j - (roll - f)) * h, { px: 98, disp: true, al: 'center', max: cw })
      ctx.fillStyle = linear(ctx, 0, 0, 0, h, [0, 'rgba(0,0,0,0.45)'], [0.3, 'rgba(0,0,0,0)'], [0.7, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,0.45)'])
      ctx.fillRect(x, 0, cw, h)
    })
  })
  const q = inn(t, 0.5)
  box(g, W / 2 - (W / 2 - 20) * q, 176, (W - 40) * q, 66, 10, col)
  if (q > 0.7) words(ctx, d.text, W / 2, 210, { px: 34, disp: true, al: 'center', max: W - 80, color: g.ink })
})
N.add('people', 'মানুষের সারি', 'দশজনের মধ্যে কতজন', { ar: 0.36, w: 0.52, x: 0.24, y: 0.4, color: RED, text: 'জনের কী হয়েছে লিখুন', value: 7, dur: 5, ask: { text: 'লেখা', value: 'দশজনে কতজন' }, sfx: 'count-beep' }, (g) => {
  const { ctx, W, H, t, d, col } = g
  box(g, 0, 0, W, H, 16, `rgba(8,24,46,${0.94 * inn(t, 0, 0.3)})`, 14)
  const n = clamp(Math.round(d.value), 0, 10)
  for (let i = 0; i < 10; i++) {
    const x = 48 + (i * (W - 96)) / 9
    around(ctx, x, 78, { z: pop(t, 0.15 + i * 0.05) }, () => icon(ctx, 'user', x, 78, 62, '#51688A'))
    if (i < n) around(ctx, x, 78, { z: pop(t, 0.8 + i * 0.12) }, () => icon(ctx, 'user', x, 78, 62, col))
  }
  words(ctx, `প্রতি ১০ জনে ${num(n)}`, W / 2, 146, { px: 40, disp: true, al: 'center', max: W - 60, color: GOLD, from: 0.8, t })
  words(ctx, d.text, W / 2, 190, { px: 26, al: 'center', max: W - 60, from: 1, t })
})
N.add('gauge', 'মাত্রার কাঁটা', 'কাঁটা ঘুরে মাত্রা দেখায়', { ar: 0.66, w: 0.32, x: 0.34, y: 0.3, color: RED, text: 'ঝুঁকির মাত্রা', value: 72, dur: 5, ask: { text: 'লেখা', value: 'মাত্রা (০ থেকে ১০০)' }, sfx: 'riser' }, (g) => {
  const { ctx, W, H, t, d } = g
  box(g, 0, 0, W, H, 20, `rgba(8,24,46,${0.94 * inn(t, 0, 0.3)})`, 14)
  const [cx, cy, R] = [W / 2, 256, 190]
  const k = clamp(d.value / 100) * ease.outBack(win(t, 0.4, 1.7))
  ;['#22C55E', '#A3C93A', '#F2B01E', '#EE7B22', '#E0362C'].forEach((c, i) => {
    if (win(t, 0.1 + i * 0.07, 0.3 + i * 0.07) <= 0) return
    ctx.beginPath()
    ctx.arc(cx, cy, R, Math.PI * (1 + i / 5) + 0.02, Math.PI * (1 + (i + 1) / 5) - 0.02)
    ctx.lineWidth = 46
    ctx.lineCap = 'butt'
    ctx.strokeStyle = c
    ctx.stroke()
  })
  around(ctx, cx, cy, { a: -Math.PI / 2 + Math.PI * k + (t > 1.7 ? Math.sin(t * 7) * 0.012 : 0) }, () => poly(ctx, [[cx - 11, cy], [cx, cy - R + 8], [cx + 11, cy]], WHITE))
  disc(ctx, cx, cy, 22, WHITE)
  words(ctx, d.text, cx, H - 66, { px: 40, disp: true, al: 'center', max: W - 60, from: 0.5, t })
})
N.add('race', 'তিন বারের তুলনা', 'তিনটি বার পাল্লা দিয়ে বাড়ে', { ar: 0.5, w: 0.5, y: 0.3, color: BLUE, text: 'প্রথম | ৮০\nদ্বিতীয় | ৫৫\nতৃতীয় | ৩০', sub: 'কিসের তুলনা লিখুন', dur: 6, ask: { text: 'নাম | সংখ্যা (প্রতি লাইনে একটি)', sub: 'শিরোনাম' }, sfx: 'whoosh' }, (g) => {
  const { ctx, W, H, t, d, col } = g
  const rows = d.text.split('\n').filter((x) => x.trim()).slice(0, 4).map((l) => {
    const [a, b = ''] = l.split('|').map((x) => x.trim())
    return { a, v: Number(b.replace(/[০-৯]/g, (c) => String('০১২৩৪৫৬৭৮৯'.indexOf(c))).replace(/[^\d.]/g, '')) || 0 }
  })
  const top = Math.max(1, ...rows.map((r) => r.v))
  box(g, 0, 0, W, H, 16, `rgba(255,255,255,${0.96 * inn(t, 0, 0.3)})`, 16)
  words(ctx, d.sub, 26, 38, { px: 32, disp: true, max: W - 52, color: NAVY, from: 0.1, t })
  const h = (H - 78) / Math.max(1, rows.length)
  rows.forEach((r, i) => {
    const y = 70 + i * h
    const q = ease.outCubic(win(t, 0.4 + i * 0.12, 1.8 + i * 0.12))
    words(ctx, r.a, 26, y + 14, { px: 24, max: W - 160, color: SOFT, from: 0.3 + i * 0.12, t })
    box(g, 26, y + 32, W - 170, h - 46, 6, 'rgba(11,39,70,0.09)')
    box(g, 26, y + 32, Math.max(6, (W - 170) * (r.v / top) * q), h - 46, 6, i ? mixHex(col, WHITE, i * 0.24) : col)
    words(ctx, num(Math.round(r.v * q)), W - 26, y + 32 + (h - 46) / 2, { px: 34, disp: true, al: 'right', max: 110, color: NAVY })
  })
})
N.add('beforeafter', 'আগে ও এখন', 'আগের সংখ্যা কেটে নতুনটি বসে', { ar: 0.4, w: 0.5, x: 0.25, y: 0.35, color: RED, text: 'কিসের সংখ্যা লিখুন', sub: 'আগে\nএখন', value: 60, value2: 75, dur: 5, ask: { text: 'শিরোনাম', sub: 'দুই পাশের নাম (দুই লাইন)', value: 'আগের সংখ্যা', value2: 'এখনকার সংখ্যা' }, sfx: 'stamp' }, (g) => {
  const { ctx, W, H, t, d, col } = g
  const [a = '', b = ''] = d.sub.split('\n')
  box(g, 0, 0, W, H, 16, `rgba(8,24,46,${0.95 * inn(t, 0, 0.3)})`, 16)
  words(ctx, d.text, W / 2, 40, { px: 32, al: 'center', max: W - 60, color: '#C9D8EC', from: 0.1, t })
  const side = (x: number, name: string, v: number, from: number, c: string, z: number) => {
    around(ctx, x, 144, { z: pop(t, from) * z }, () => {
      words(ctx, num(v), x, 138, { px: 100, disp: true, al: 'center', max: 230, color: c })
      words(ctx, name, x, 208, { px: 28, al: 'center', max: 220, color: '#C9D8EC' })
    })
  }
  side(150, a, d.value, 0.25, '#8FA6C2', 1)
  const w = Math.min(230, widthOf(ctx, num(d.value), 100, true)) / 2 + 14
  trail(ctx, [[150 - w, 160], [150 + w, 116]], inn(t, 0.9, 0.35), 9, col)
  const q = inn(t, 1.05, 0.3)
  poly(ctx, [[272, 124], [272 + 34 * q, 124], [272 + 34 * q, 106], [272 + 62 * q, 138], [272 + 34 * q, 170], [272 + 34 * q, 152], [272, 152]], GOLD)
  side(W - 150, b, d.value2, 1.25, WHITE, 1.08)
})
N.add('statcard', 'এক তথ্য, এক কার্ড', 'বড় সংখ্যা, নিচে ব্যাখ্যা', { ar: 0.62, w: 0.32, y: 0.28, color: BLUE, text: 'সংখ্যাটি কী বোঝায় লিখুন', sub: 'জানেন কি', value: 40, dur: 5, sfx: 'pop' }, (g) => {
  const { ctx, W, H, t, d, col, ink } = g
  around(ctx, W / 2, H, { zy: inn(t, 0, 0.4) }, () => box(g, 0, 0, W, H, 22, linear(ctx, 0, 0, W, H, [0, col], [1, mixHex(col, '#000000', 0.45)]), 20))
  if (t < 0.3) return
  box(g, 34, 34, Math.min(300, widthOf(ctx, d.sub, 28) + 36), 50, 25, rgba(ink, 0.2))
  words(ctx, d.sub, 52, 60, { px: 28, max: 270, color: ink })
  words(ctx, num(Math.round(d.value * ease.outCubic(win(t, 0.3, 1.3)))), 34, 178, { px: 160, disp: true, max: W - 68, color: ink })
  words(ctx, d.text, 36, 300, { px: 34, max: W - 72, lines: 2, color: ink, from: 0.7, t })
})
N.add('steps', 'এক দুই তিন', 'ধাপগুলো একে একে জ্বলে ওঠে', { ar: 0.3, w: 0.7, x: 0.15, y: 0.4, color: GREEN, text: 'প্রথম ধাপ\nদ্বিতীয় ধাপ\nতৃতীয় ধাপ', dur: 7, ask: { text: 'ধাপগুলো (প্রতি লাইনে একটি)' }, sfx: 'ding' }, (g) => {
  const { ctx, W, H, t, d, dur, col, ink } = g
  const rows = d.text.split('\n').filter((x) => x.trim()).slice(0, 5)
  const n = rows.length
  const w = W / Math.max(1, n)
  box(g, 0, 0, W, H, 16, `rgba(255,255,255,${0.96 * inn(t, 0, 0.3)})`, 16)
  const step = Math.min(1.1, (dur - 1.5) / Math.max(1, n))
  trail(ctx, [[w / 2, 62], [W - w / 2, 62]], 1, 6, 'rgba(11,39,70,0.14)')
  if (n > 1) trail(ctx, [[w / 2, 62], [W - w / 2, 62]], clamp((t - 0.4) / (step * (n - 1))), 6, col)
  rows.forEach((r, i) => {
    const x = w * (i + 0.5)
    const on = pop(t, 0.35 + i * step)
    disc(ctx, x, 62, 27, '#D5DEE9')
    disc(ctx, x, 62, 33 * on, col)
    words(ctx, num(i + 1), x, 62, { px: 34, disp: true, al: 'center', max: 50, color: on > 0.5 ? ink : SOFT })
    words(ctx, r, x, 134, { px: 26, al: 'center', max: w - 20, lines: 3, lh: 1.2, color: NAVY, from: 0.35 + i * step, t })
  })
})
N.add('pie', 'দুই ভাগের পাই', 'পাইয়ের এক টুকরো আলাদা হয়ে আসে', { ar: 0.46, w: 0.5, y: 0.35, color: GOLD, text: 'এই অংশের নাম', sub: 'বাকি অংশের নাম', value: 35, dur: 5, ask: { text: 'রঙিন অংশ', sub: 'বাকি অংশ', value: 'শতকরা কত' }, sfx: 'whoosh' }, (g) => {
  const { ctx, W, H, t, d, col } = g
  box(g, 0, 0, W, H, 16, `rgba(8,24,46,${0.95 * inn(t, 0, 0.3)})`, 16)
  const v = clamp(d.value / 100)
  const q = ease.inOutCubic(win(t, 0.2, 1.1))
  const [cx, cy, R] = [138, H / 2, 102]
  const slice = (a: number, b: number, c: string, off: number) => {
    const m = ((a + b) / 2) * TAU - Math.PI / 2
    ctx.beginPath()
    ctx.moveTo(cx + Math.cos(m) * off, cy + Math.sin(m) * off)
    ctx.arc(cx + Math.cos(m) * off, cy + Math.sin(m) * off, R, a * TAU - Math.PI / 2, b * TAU - Math.PI / 2)
    ctx.fillStyle = c
    ctx.fill()
  }
  if (q > 0) slice(v * q, q, '#46628A', 0)
  if (q > 0) slice(0, v * q, col, 14 * inn(t, 1.1))
  const row = (y: number, c: string, name: string, n: number, from: number) => {
    around(ctx, 292, y, { z: pop(t, from) }, () => box(g, 280, y - 13, 26, 26, 6, c))
    words(ctx, `${num(Math.round(n))}%`, 320, y - 14, { px: 48, disp: true, max: W - 340, color: c === col ? col : '#C9D8EC', from, t })
    words(ctx, name, 320, y + 26, { px: 24, max: W - 340, from, t })
  }
  row(86, col, d.text, d.value, 0.9)
  row(192, '#46628A', d.sub, 100 - d.value, 1.2)
})
N.add('fill', 'ভরে ওঠা পাত্র', 'পানি বাড়ার মতো মাত্রা ওঠে', { ar: 1.1, w: 0.2, x: 0.7, y: 0.25, color: '#2B8FE0', text: 'কিসের পরিমাণ লিখুন', value: 60, dur: 5, sfx: 'water' }, (g) => {
  const { ctx, W, H, t, d, col } = g
  const h = H - 130
  const q = clamp(d.value / 100) * ease.outCubic(win(t, 0.2, 1.8))
  around(ctx, W / 2, h / 2, { z: pop(t, 0, 0.35) }, () => {
    box(g, 90, 0, W - 180, h, 46, 'rgba(8,24,46,0.88)', 14)
    clipTo(ctx, 102, 12, W - 204, h - 24, 36, () => {
      for (const [a, al] of [[0, 0.5], [1.6, 1]]) {
        ctx.beginPath()
        ctx.moveTo(90, h)
        for (let x = 90; x <= W - 90; x += 10) ctx.lineTo(x, h - (h - 24) * q + Math.sin(x / 48 + t * 3 + a) * 9)
        ctx.lineTo(W - 90, h)
        ctx.fillStyle = rgba(col, al)
        ctx.fill()
      }
    })
    words(ctx, `${num(Math.round(q * 100))}%`, W / 2, h / 2, { px: 118, disp: true, al: 'center', max: W - 230 })
  })
  const a = inn(t, 0.4)
  box(g, W / 2 - (W / 2) * a, h + 18, W * a, 100, 16, NAVY, 8)
  if (a > 0.7) words(ctx, d.text, W / 2, h + 69, { px: 38, al: 'center', max: W - 50, lines: 2, lh: 1.15 })
})
N.add('percentbar', 'এক দাগের শতকরা', 'লম্বা দাগ ভরে, মাথায় সংখ্যা চলে', { ar: 0.24, w: 0.6, x: 0.2, y: 0.68, color: GOLD, text: 'কিসের হার লিখুন', value: 82, sfx: 'swoosh-up' }, (g) => {
  const { ctx, W, H, t, d, col, ink } = g
  box(g, 0, 0, W, H, 16, `rgba(8,24,46,${0.94 * inn(t, 0, 0.3)})`, 14)
  const q = clamp(d.value / 100) * ease.outCubic(win(t, 0.3, 1.5))
  const w = W - 60
  words(ctx, d.text, 30, 34, { px: 28, max: w, from: 0.1, t })
  box(g, 30, H - 44, w, 22, 11, 'rgba(255,255,255,0.15)')
  box(g, 30, H - 44, Math.max(22, w * q), 22, 11, col)
  const x = Math.min(W - 76, Math.max(76, 30 + w * q))
  around(ctx, x, H - 52, { z: pop(t, 0.3) }, () => {
    box(g, x - 46, H - 96, 92, 40, 8, col)
    poly(ctx, [[x - 9, H - 57], [x + 9, H - 57], [x, H - 47]], col)
    words(ctx, `${num(Math.round(q * 100))}%`, x, H - 76, { px: 30, disp: true, al: 'center', max: 84, color: ink })
  })
})

export const HEADLINE_SET = [...H.list, ...P.list, ...N.list]
