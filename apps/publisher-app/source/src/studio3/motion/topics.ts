/** r71 — motion graphics: weather, crime, sport, votes, markets, social, and what covers the whole picture. */
import { around, BLUE, box, clamp, clipTo, disc, ease, GOLD, GREEN, group, icon, inn, lerp, linear, loop, mixHex, NAVY, num, PAPER, poly, pop, radial, RED, rgba, ring, rnd, SOFT, TAU, trail, WHITE, widthOf, win, wave, words, type Draw, type IconId, type Pt } from './kit'

// ---- weather ----
const A = group('আবহাওয়া ও দুর্যোগ')
/** A sky card: the drawing on the left, a big word and a small one on the right. */
const sky = (top: string, low: string, art: (g: Draw) => void) => (g: Draw) => {
  const { ctx, W, H, t, d } = g
  around(ctx, W / 2, H / 2, { z: lerp(0.9, 1, inn(t, 0, 0.4)), alpha: win(t, 0, 0.25) }, () => {
    box(g, 0, 0, W, H, 24, linear(ctx, 0, 0, 0, H, [0, top], [1, low]), 18)
    clipTo(ctx, 0, 0, W, H, 24, () => art(g))
    words(ctx, d.text, 250, H / 2 - 22, { px: 58, disp: true, max: W - 276, from: 0.3, t })
    words(ctx, d.sub, 250, H / 2 + 38, { px: 28, max: W - 276, lines: 2, from: 0.5, t })
  })
}
const cloudAt = (g: Draw, x: number, y: number, s: number, c: string) => icon(g.ctx, 'cloud', x, y, s, c)
const SKY = { ar: 0.36, w: 0.46, y: 0.32, dur: 5 }

A.add('sunny', 'রোদ', 'সূর্যের রশ্মি ঘোরে', { ...SKY, color: GOLD, text: '৩৪°', sub: 'রোদ থাকবে', sfx: 'birds' }, sky('#2F8FDB', '#9BD3F5', ({ ctx, t, H, col }) => {
  for (let i = 0; i < 12; i++) around(ctx, 125, H / 2, { a: (i / 12) * TAU + t * 0.5 }, () => box({ ctx } as Draw, 118, H / 2 - 98 - wave(t, 2) * 6, 14, 28, 7, col))
  disc(ctx, 125, H / 2, 58, col)
}))
A.add('rainy', 'বৃষ্টি', 'মেঘ থেকে ফোঁটা পড়ে', { ...SKY, color: '#7CC4F5', text: 'বৃষ্টি', sub: 'কোথায়, কখন লিখুন', sfx: 'rain' }, sky('#33506F', '#6F8FAE', (g) => {
  for (let i = 0; i < 26; i++) {
    const q = loop(g.t, 0.7, rnd(i))
    const x = 60 + rnd(i + 50) * 140
    trail(g.ctx, [[x - q * 14, 120 + q * 120], [x - q * 14 - 4, 136 + q * 120]], 1, 4, rgba(g.col, 1 - q * 0.6))
  }
  cloudAt(g, 128 + Math.sin(g.t) * 5, 86, 170, '#E9F1F8')
}))
A.add('storm', 'বজ্রঝড়', 'বিদ্যুৎ চমকায়', { ...SKY, color: '#FFE34D', text: 'বজ্রবৃষ্টি', sub: 'খোলা জায়গায় থাকবেন না', sfx: 'thunder' }, sky('#141C33', '#3B4A72', (g) => {
  const f = loop(g.t, 1.7)
  const on = f < 0.08 || (f > 0.14 && f < 0.2)
  if (on) {
    g.ctx.fillStyle = 'rgba(255,255,255,0.35)'
    g.ctx.fillRect(0, 0, g.W, g.H)
  }
  icon(g.ctx, 'bolt', 130, 146, 108, on ? WHITE : g.col)
  cloudAt(g, 125, 82, 170, '#A9B8D0')
}))
A.add('cyclone', 'ঘূর্ণিঝড়', 'ঘূর্ণি ঘোরে, সংকেত লেখা', { ...SKY, color: WHITE, text: 'সংকেত নম্বর লিখুন', sub: 'কোন বন্দর বা উপকূল', sfx: 'wind' }, sky('#0B2F4F', '#1E6A8F', (g) => {
  const { ctx, t, H, col } = g
  for (let a = 0; a < 3; a++) {
    const pts = Array.from({ length: 34 }, (_, i): Pt => {
      const q = i / 33
      const an = a * (TAU / 3) - t * 3 - q * 3.4
      return [125 + Math.cos(an) * q * 96, H / 2 + Math.sin(an) * q * 96]
    })
    trail(ctx, pts, 1, 17, rgba(col, 0.85))
  }
  disc(ctx, 125, H / 2, 17, '#0B2F4F')
}))
A.add('flood', 'বন্যার পানি', 'পানি ধীরে ওঠে, ঢেউ খেলে', { ...SKY, color: '#5CC1F2', text: 'বিপৎসীমার ওপরে', sub: 'নদীর নাম ও উচ্চতা', sfx: 'water' }, sky('#23405E', '#3E6F96', (g) => {
  const { ctx, t, W, H, col } = g
  poly(ctx, [[60, 130], [125, 76], [190, 130]], '#C8573F')
  box(g, 76, 128, 98, 90, 0, '#F3E3C3')
  box(g, 112, 150, 28, 60, 0, '#7A4A2B')
  const lv = lerp(H + 10, H - 44, ease.outCubic(win(t, 0.2, 2.6)))
  for (const [o, al] of [[0, 0.55], [2, 0.8]]) {
    ctx.beginPath()
    ctx.moveTo(0, H + 5)
    for (let x = 0; x <= W; x += 12) ctx.lineTo(x, lv + o * 5 + Math.sin(x / 34 + t * 2.4 + o) * 6)
    ctx.lineTo(W, H + 5)
    ctx.fillStyle = rgba(col, al)
    ctx.fill()
  }
}))
A.add('cold', 'শীত ও কুয়াশা', 'কুয়াশার স্তর ভেসে যায়', { ...SKY, color: '#DCEBFA', text: '৯°', sub: 'ঘন কুয়াশা', sfx: 'wind' }, sky('#5D7893', '#A9BFD2', ({ ctx, t, H, col }) => {
  for (let i = 0; i < 6; i++) around(ctx, 125, H / 2 - 8, { a: (i / 6) * TAU + t * 0.25 }, () => {
    trail(ctx, [[125, H / 2 - 8], [125, H / 2 - 88]], 1, 9, WHITE)
    trail(ctx, [[105, H / 2 - 76], [125, H / 2 - 56], [145, H / 2 - 76]], 1, 7, WHITE)
  })
  for (let i = 0; i < 3; i++) box({ ctx } as Draw, -80 + loop(t, 9, i / 3) * 260, H - 60 + i * 16, 210, 12, 6, rgba(col, 0.55))
}))
A.add('thermo', 'থার্মোমিটার', 'পারদ উঠে তাপমাত্রা দেখায়', { ar: 1.25, w: 0.16, x: 0.76, y: 0.24, color: RED, text: 'আজকের তাপমাত্রা', value: 38, dur: 5, ask: { text: 'লেখা', value: 'ডিগ্রি' }, sfx: 'riser' }, (g) => {
  const { ctx, W, H, t, d, col } = g
  around(ctx, W / 2, H / 2, { z: pop(t, 0, 0.4) }, () => {
    box(g, 0, 0, W, H, 50, 'rgba(8,24,46,0.94)', 20)
    const q = clamp(d.value / 50) * ease.outCubic(win(t, 0.3, 1.8))
    box(g, 120, 60, 84, 420, 42, WHITE)
    disc(ctx, 162, 500, 78, WHITE)
    disc(ctx, 162, 500, 58, col)
    box(g, 142, 470 - 370 * q, 40, 400 * q + 20, 20, col)
    for (let i = 0; i <= 5; i++) trail(ctx, [[218, 470 - i * 74], [246, 470 - i * 74]], 1, 7, 'rgba(255,255,255,0.5)')
    words(ctx, `${num(Math.round(d.value * ease.outCubic(win(t, 0.3, 1.8))))}°`, 420, 280, { px: 180, disp: true, al: 'center', max: 300 })
    words(ctx, d.text, W / 2, H - 90, { px: 50, al: 'center', max: W - 80, lines: 2, lh: 1.15, color: GOLD })
  })
})
A.add('fire', 'আগুন', 'আগুনের শিখা কাঁপে', { ar: 0.3, w: 0.48, y: 0.6, color: '#F5641E', text: 'আগুনের খবর লিখুন', sub: 'জায়গার নাম', sfx: 'fire' }, (g) => {
  const { ctx, W, H, t, d, col } = g
  box(g, 80, 26, (W - 80) * inn(t, 0.15), H - 40, 16, 'rgba(24,10,6,0.94)', 14)
  if (t > 0.4) {
    words(ctx, d.text, 196, 80, { px: 46, disp: true, max: W - 220, from: 0.4, t })
    words(ctx, d.sub, 196, 132, { px: 27, max: W - 220, color: GOLD, from: 0.6, t })
  }
  around(ctx, 98, H - 4, { zx: pop(t, 0), zy: pop(t, 0) * (1 + 0.07 * Math.sin(t * 13)) }, () => {
    icon(ctx, 'flame', 98, H / 2 - 4, 178, col)
    around(ctx, 98, H - 14, { zy: 1 + 0.12 * Math.sin(t * 17 + 1) }, () => icon(ctx, 'flame', 98, H - 62, 92, GOLD))
  })
})

// ---- crime and law ----
const C = group('অপরাধ ও আইন')
C.add('tape', 'পুলিশের ফিতা', 'হলুদ ফিতা কোণাকুনি টানা', { ar: 0, w: 1, x: 0, y: 0, color: '#FFCC1A', text: 'প্রবেশ নিষেধ', dur: 5, sfx: 'whoosh' }, (g) => {
  const { ctx, W, H, t, d, col } = g
  const band = (y: number, a: number, from: number, dir: 1 | -1) => {
    const q = inn(t, from, 0.6)
    if (q <= 0) return
    ctx.save()
    ctx.translate(W / 2, y)
    ctx.rotate(a)
    ctx.translate(dir * -(1 - q) * W * 1.5, 0)
    const L = Math.hypot(W, H) * 1.1
    box(g, -L / 2, -44, L, 88, 0, col, 16)
    ctx.fillStyle = '#14110A'
    ctx.fillRect(-L / 2, -44, L, 7)
    ctx.fillRect(-L / 2, 37, L, 7)
    const step = widthOf(ctx, d.text, 48, true) + 110
    for (let x = -L / 2 + ((t * 26 * dir) % step); x < L / 2; x += step) {
      words(ctx, d.text, x, 0, { px: 48, disp: true, max: 900, color: '#14110A' })
      for (let i = 0; i < 2; i++) poly(ctx, [[x + step - 84 + i * 26, 28], [x + step - 68 + i * 26, 28], [x + step - 50 + i * 26, -28], [x + step - 66 + i * 26, -28]], '#14110A')
    }
    ctx.restore()
  }
  band(H * 0.8, -0.09, 0, 1)
  band(H * 0.88, 0.07, 0.2, -1)
})
C.add('stampbig', 'সিলমোহর', 'কাগজে সিল পড়ার মতো', { ar: 0.36, w: 0.34, x: 0.33, y: 0.38, color: RED, text: 'সিলের লেখা', sfx: 'stamp' }, (g) => {
  const { ctx, W, H, t, d, col } = g
  const q = win(t, 0, 0.18)
  const shake = Math.sin(t * 70) * 6 * (1 - win(t, 0.18, 0.4)) * (q >= 1 ? 1 : 0)
  around(ctx, W / 2 + shake, H / 2, { z: lerp(2.2, 1, q * q) * 0.94, a: -0.1, alpha: q }, () => {
    box(g, 16, 16, W - 32, H - 32, 18, 'rgba(255,255,255,0.9)')
    ctx.lineWidth = 12
    ctx.strokeStyle = col
    ctx.beginPath()
    ctx.roundRect(24, 24, W - 48, H - 48, 14)
    ctx.stroke()
    ctx.lineWidth = 4
    ctx.beginPath()
    ctx.roundRect(42, 42, W - 84, H - 84, 8)
    ctx.stroke()
    words(ctx, d.text, W / 2, H / 2, { px: 108, disp: true, al: 'center', max: W - 120, color: col })
  })
})
C.add('gavel', 'আদালতের হাতুড়ি', 'হাতুড়ি পড়ে, রায়ের কথা আসে', { ar: 0.32, w: 0.52, y: 0.58, color: '#7A2230', text: 'রায়ের কথা লিখুন', sub: 'আদালতের নাম', dur: 5, sfx: 'gavel' }, (g) => {
  const { ctx, W, H, t, d, col } = g
  box(g, 90, 20, (W - 90) * inn(t, 0.35), H - 34, 14, col, 16)
  if (t > 0.6) {
    words(ctx, d.sub, 218, 58, { px: 25, max: W - 240, color: GOLD, from: 0.6, t })
    words(ctx, d.text, 218, 116, { px: 44, disp: true, max: W - 240, lines: 2, from: 0.7, t })
  }
  disc(ctx, 100, H / 2, 92, '#2B0F14')
  const s = t < 0.35 ? lerp(-0.9, 0.12, Math.pow(win(t, 0, 0.35), 3)) : lerp(-0.35, 0.12, Math.abs(Math.cos(win(t, 0.35, 0.8) * Math.PI)))
  around(ctx, 160, 132, { a: s }, () => {
    box(g, 62, 100, 110, 15, 7, '#C98B4B')
    box(g, 30, 74, 46, 68, 8, '#E0A761')
    box(g, 26, 66, 54, 13, 5, GOLD)
    box(g, 26, 136, 54, 13, 5, GOLD)
  })
  box(g, 22, 156, 78, 14, 5, '#E0A761')
})
C.add('scales', 'ন্যায়ের দাঁড়িপাল্লা', 'পাল্লা দুলে থামে', { ar: 0.52, w: 0.4, x: 0.3, y: 0.3, color: GOLD, text: 'এক পক্ষ\nঅন্য পক্ষ', sub: 'মামলার নাম', dur: 5, ask: { text: 'দুই পক্ষ (দুই লাইন)', sub: 'নিচের লেখা' }, sfx: 'soft' }, (g) => {
  const { ctx, W, H, t, d, col } = g
  const [a = '', b = ''] = d.text.split('\n')
  box(g, 0, 0, W, H, 18, `rgba(8,24,46,${0.94 * inn(t, 0, 0.3)})`, 16)
  if (t < 0.2) return
  const s = Math.sin(t * 2.6) * 0.16 * Math.exp(-t * 0.35)
  const [cx, cy] = [W / 2, 52]
  trail(ctx, [[cx, 40], [cx, 226]], inn(t, 0.2), 10, col)
  trail(ctx, [[cx - 60, 230], [cx + 60, 230]], inn(t, 0.3), 12, col)
  for (const [dir, name] of [[-1, a], [1, b]] as const) {
    const x = cx + dir * Math.cos(s) * 170
    const y = cy + dir * Math.sin(s) * 170
    trail(ctx, [[cx, cy], [x, y]], inn(t, 0.25), 9, col)
    trail(ctx, [[x, y], [x - 60, y + 96]], 1, 3, col)
    trail(ctx, [[x, y], [x + 60, y + 96]], 1, 3, col)
    ctx.beginPath()
    ctx.ellipse(x, y + 96, 72, 26, 0, 0, Math.PI)
    ctx.fillStyle = col
    ctx.fill()
    words(ctx, name, x, y + 72, { px: 26, al: 'center', max: 110, lines: 2, lh: 1.1 })
  }
  disc(ctx, cx, cy, 13, WHITE)
  words(ctx, d.sub, cx, H - 40, { px: 32, disp: true, al: 'center', max: W - 60, from: 0.6, t })
})
C.add('evidence', 'প্রমাণের নম্বর', 'হলুদ তাঁবুর মতো নম্বর বসে', { ar: 0.9, w: 0.13, x: 0.44, y: 0.45, color: '#FFCC1A', text: 'আলামত', value: 1, sfx: 'camera' }, (g) => {
  const { ctx, W, H, t, d, col } = g
  if (t < 0.12) {
    ctx.fillStyle = `rgba(255,255,255,${1 - t / 0.12})`
    ctx.fillRect(0, 0, W, H)
  }
  around(ctx, W / 2, H, { z: pop(t, 0.05) }, () => {
    poly(ctx, [[W * 0.78, 40], [W - 10, H - 20], [W * 0.88, H - 20]], '#B98E00')
    poly(ctx, [[W * 0.2, 40], [W * 0.78, 40], [W * 0.9, H - 20], [20, H - 20]], col)
    words(ctx, num(d.value), W * 0.48, H * 0.42, { px: 280, disp: true, al: 'center', max: 330, color: '#14110A' })
    words(ctx, d.text, W * 0.46, H - 90, { px: 80, disp: true, al: 'center', max: 400, color: '#14110A' })
  })
})
C.add('casefile', 'মামলার নথি', 'ফাইল খুলে তথ্য লেখা হয়', { ar: 0.6, w: 0.4, y: 0.24, color: '#C99A4E', text: 'প্রথম তথ্য\nদ্বিতীয় তথ্য\nতৃতীয় তথ্য', sub: 'নথির শিরোনাম', dur: 7, ask: { text: 'তথ্য (প্রতি লাইনে একটি)', sub: 'শিরোনাম' }, sfx: 'paper' }, (g) => {
  const { ctx, W, H, t, d, col } = g
  around(ctx, 0, H / 2, { zx: inn(t, 0, 0.4) }, () => {
    poly(ctx, [[0, 34], [190, 34], [222, 0], [400, 0], [430, 34], [W, 34], [W, H], [0, H]], col)
    box(g, 22, 56, W - 44, H - 78, 4, '#FBF8F0', 10)
  })
  if (t < 0.35) return
  words(ctx, d.sub, 48, 96, { px: 36, disp: true, max: W - 96, color: '#5A2E0C', from: 0.35, t })
  trail(ctx, [[48, 124], [W - 48, 124]], inn(t, 0.5), 3, col)
  const rows = d.text.split('\n').filter((x) => x.trim()).slice(0, 5)
  const h = (H - 160) / Math.max(1, rows.length)
  rows.forEach((r, i) => {
    const y = 134 + (i + 0.5) * h
    const at = 0.7 + i * 0.6
    box(g, 48, y - 11, 22, 22, 4, rgba(col, 0.35))
    trail(ctx, [[52, y], [58, y + 7], [74, y - 14]], inn(t, at, 0.25), 5, RED)
    words(ctx, r, 86, y, { px: 29, max: W - 130, lines: 2, lh: 1.15, color: '#33261A', from: at, t })
  })
})
C.add('policelight', 'পুলিশের আলো', 'লাল-নীল আলো দুই পাশে ঘোরে', { ar: 0, w: 1, x: 0, y: 0, color: RED, dur: 5, sfx: 'siren' }, (g) => {
  const { ctx, W, H, t, col } = g
  const f = wave(t, 0.7)
  for (const [x, c, a] of [[0, col, f], [W, '#1D4ED8', 1 - f]] as const) {
    ctx.fillStyle = radial(ctx, x, H * 0.4, W * 0.62, [0, rgba(c, 0.75 * a)], [1, rgba(c, 0)])
    ctx.fillRect(0, 0, W, H)
  }
})

// ---- sport ----
const S = group('খেলা')
S.add('scorebug', 'স্কোরের পাত', 'কোণার ছোট স্কোর', { ar: 0.17, w: 0.36, y: 0.07, color: GREEN, text: 'দল এক\nদল দুই', sub: 'প্রথমার্ধ', value: 2, value2: 1, dur: 8, ask: { text: 'দুই দল (দুই লাইন)', sub: 'সময় বা ওভার', value: 'প্রথম দলের স্কোর', value2: 'দ্বিতীয় দলের স্কোর' }, sfx: 'whistle' }, (g) => {
  const { ctx, W, H, t, d, col, ink } = g
  const [a = '', b = ''] = d.text.split('\n')
  const q = inn(t, 0, 0.45)
  clipTo(ctx, 0, 0, W * q, H, 14, () => {
    box(g, 0, 0, W, H, 0, NAVY)
    box(g, W * 0.33, 0, W * 0.34, 68, 0, col)
    words(ctx, a, W * 0.165, 35, { px: 34, disp: true, al: 'center', max: W * 0.3 })
    words(ctx, b, W * 0.835, 35, { px: 34, disp: true, al: 'center', max: W * 0.3 })
    around(ctx, W / 2, 35, { z: pop(t, 0.35) }, () => words(ctx, `${num(d.value)} : ${num(d.value2)}`, W / 2, 35, { px: 50, disp: true, al: 'center', max: W * 0.32, color: ink }))
    box(g, 0, 68, W, H - 68, 0, 'rgba(255,255,255,0.95)')
    words(ctx, d.sub, W / 2, 86, { px: 22, al: 'center', max: W - 40, color: NAVY })
  })
})
S.add('goal', 'গোল!', 'বল ছুটে আসে, লেখা ফেটে বেরোয়', { ar: 0, w: 1, x: 0, y: 0, color: GOLD, text: 'গোল!', sub: 'গোলদাতার নাম', dur: 3.5, sfx: 'cheer' }, (g) => {
  const { ctx, W, H, t, d, col } = g
  const s = win(t, 0.4, 1)
  ctx.fillStyle = `rgba(4,40,20,${0.55 * inn(t, 0.3, 0.3)})`
  ctx.fillRect(0, 0, W, H)
  if (t > 0.35) for (let i = 0; i < 20; i++) around(ctx, W / 2, H / 2, { a: (i / 20) * TAU + t * 0.15 }, () => poly(ctx, [[W / 2, H / 2], [W / 2 + W, H / 2 - 50], [W / 2 + W, H / 2 + 50]], rgba(col, 0.16)))
  const q = win(t, 0, 0.42)
  if (q < 1) {
    const [x, y, r] = [lerp(-80, W / 2, q), lerp(H, H / 2, ease.outCubic(q)), lerp(40, 190, q)]
    disc(ctx, x, y, r, WHITE)
    around(ctx, x, y, { a: t * 16 }, () => {
      for (let i = 0; i < 5; i++) disc(ctx, x + Math.cos((i / 5) * TAU) * r * 0.72, y + Math.sin((i / 5) * TAU) * r * 0.72, r * 0.2, '#14110A')
      disc(ctx, x, y, r * 0.24, '#14110A')
    })
  }
  for (let i = 0; i < 70 && t > 0.4; i++) {
    const a = rnd(i) * TAU
    const v = 260 + rnd(i + 99) * 900
    const e = t - 0.4
    around(ctx, W / 2 + Math.cos(a) * v * e, H / 2 + Math.sin(a) * v * e + 380 * e * e, { a: e * 9 * (rnd(i + 7) - 0.5) }, () => box(g, W / 2 + Math.cos(a) * v * e - 9, H / 2 + Math.sin(a) * v * e + 380 * e * e - 6, 18, 12, 2, [col, RED, WHITE, '#22C55E'][i % 4]))
  }
  around(ctx, W / 2, H / 2, { z: t < 0.4 ? 0 : ease.outBack(clamp(s * 1.4)) * (1 + 0.03 * Math.sin(t * 9)), a: -0.05 }, () => {
    ctx.lineJoin = 'round'
    words(ctx, d.text, W / 2 + 8, H / 2 - 20, { px: 300, disp: true, al: 'center', max: W * 0.84, color: 'rgba(0,0,0,0.5)' })
    words(ctx, d.text, W / 2, H / 2 - 30, { px: 300, disp: true, al: 'center', max: W * 0.84, color: col })
  })
  words(ctx, d.sub, W / 2, H / 2 + 190, { px: 64, disp: true, al: 'center', max: W * 0.8, from: 0.9, t })
})
S.add('trophy', 'বিজয়ী', 'কাপ ওঠে, চারপাশে আলো', { ar: 0.9, w: 0.28, x: 0.36, y: 0.18, color: GOLD, text: 'বিজয়ীর নাম', sub: 'চ্যাম্পিয়ন', dur: 5, sfx: 'applause' }, (g) => {
  const { ctx, W, t, d, col, ink } = g
  for (let i = 0; i < 12; i++) around(ctx, W / 2, 190, { a: (i / 12) * TAU + t * 0.4, alpha: 0.5 * win(t, 0.3, 0.8) }, () => poly(ctx, [[W / 2, 190], [W / 2 + 300, 160], [W / 2 + 300, 220]], rgba(col, 0.45)))
  around(ctx, W / 2, 190, { z: pop(t, 0, 0.6) }, () => {
    disc(ctx, W / 2, 190, 168, NAVY)
    ring(ctx, W / 2, 190, 160, 9, col)
    icon(ctx, 'cup', W / 2, 192, 210, col)
  })
  const q = inn(t, 0.4)
  poly(ctx, [[W / 2 - (W / 2) * q, 372], [W / 2 + (W / 2) * q, 372], [W / 2 + (W / 2 - 30) * q, 418], [W / 2 + (W / 2) * q, 466], [W / 2 - (W / 2) * q, 466], [W / 2 - (W / 2 - 30) * q, 418]], col)
  if (q > 0.7) {
    words(ctx, d.text, W / 2, 420, { px: 62, disp: true, al: 'center', max: W - 120, color: ink })
    ctx.shadowColor = 'rgba(0,0,0,0.7)'
    ctx.shadowBlur = 10 * g.k
    words(ctx, d.sub, W / 2, 504, { px: 38, al: 'center', max: W - 60, from: 0.8, t })
    ctx.shadowColor = 'transparent'
  }
})
S.add('wicket', 'উইকেট', 'স্টাম্প ছিটকে পড়ে', { ar: 0.4, w: 0.44, x: 0.28, y: 0.35, color: RED, text: 'আউট!', sub: 'ব্যাটারের নাম ও রান', sfx: 'hit' }, (g) => {
  const { ctx, W, H, t, d, col } = g
  box(g, 0, 0, W, H, 18, `rgba(10,46,26,${0.95 * inn(t, 0, 0.25)})`, 16)
  clipTo(ctx, 0, 0, W, H, 18, () => {
    const hit = win(t, 0.4, 0.42)
    const e = Math.max(0, t - 0.4)
    for (let i = 0; i < 3; i++) around(ctx, 90 + i * 34, 200, { a: hit * [-0.5, 0.18, 0.62][i] * inn(e, 0, 0.35) }, () => box(g, 84 + i * 34 + hit * [-22, 0, 26][i] * inn(e, 0, 0.35), 70, 12, 134, 5, '#F0D9A8'))
    for (let i = 0; i < 2; i++) around(ctx, 107 + i * 34, 64, { a: e * 9 }, () => box(g, 94 + i * 34 + e * (i ? 130 : -90), 58 - e * 260 + e * e * 420, 28, 9, 4, GOLD))
    const b = t < 0.4 ? win(t, 0.1, 0.4) : 1
    disc(ctx, t < 0.4 ? lerp(330, 130, b) : 130 - e * 160, t < 0.4 ? lerp(40, 130, b) : 130 + e * 120, 15, col)
    box(g, 30, 206, 190, 5, 2, 'rgba(255,255,255,0.4)')
  })
  around(ctx, 410, 92, { z: pop(t, 0.5) }, () => words(ctx, d.text, 410, 92, { px: 110, disp: true, al: 'center', max: 330, color: GOLD }))
  words(ctx, d.sub, 410, 178, { px: 29, al: 'center', max: 330, lines: 2, from: 0.8, t })
})

// ---- votes ----
const V = group('ভোট ও রাজনীতি')
V.add('ballot', 'ব্যালট বাক্স', 'ব্যালট বাক্সে পড়ে', { ar: 0.32, w: 0.5, y: 0.56, color: GREEN, text: 'ভোটের খবর লিখুন', sub: 'আসন বা এলাকার নাম', dur: 5, sfx: 'paper' }, (g) => {
  const { ctx, W, H, t, d, col, ink } = g
  box(g, 80, 26, (W - 80) * inn(t, 0.2), H - 40, 14, NAVY, 14)
  if (t > 0.5) {
    words(ctx, d.text, 226, 82, { px: 44, disp: true, max: W - 250, from: 0.5, t })
    words(ctx, d.sub, 226, 132, { px: 26, max: W - 250, color: GOLD, from: 0.7, t })
  }
  const q = loop(Math.max(0, t - 0.3), 1.8)
  const y = lerp(-60, 74, ease.inOutCubic(clamp(q * 1.7)))
  clipTo(ctx, 0, -80, 220, 160, 0, () => {
    if (t > 0.3) {
      box(g, 66, y - 30, 84, 74, 5, WHITE, 6)
      trail(ctx, [[86, y + 4], [102, y + 20], [132, y - 12]], 1, 9, RED)
    }
  })
  around(ctx, 108, H, { z: pop(t, 0) }, () => {
    box(g, 14, 80, 188, H - 86, 12, col, 10)
    box(g, 4, 72, 208, 24, 8, mixHex(col, '#000000', 0.3))
    box(g, 58, 79, 100, 9, 4, '#06121E')
    words(ctx, 'ভোট', 108, 142, { px: 44, disp: true, al: 'center', max: 150, color: ink })
  })
})
V.add('votebar', 'ভোটের দুই পক্ষ', 'দুই রঙের দাগ মাঝখানে ঠেলাঠেলি', { ar: 0.37, w: 0.62, x: 0.19, y: 0.58, color: BLUE, text: 'প্রথম প্রার্থী\nদ্বিতীয় প্রার্থী', sub: 'আসনের নাম', value: 52, value2: 41, dur: 6, ask: { text: 'দুই প্রার্থী (দুই লাইন)', sub: 'শিরোনাম', value: 'প্রথমজনের ভোট', value2: 'দ্বিতীয়জনের ভোট' }, sfx: 'drumroll' }, (g) => {
  const { ctx, W, H, t, d, col } = g
  const [a = '', b = ''] = d.text.split('\n')
  box(g, 0, 0, W, H, 16, `rgba(255,255,255,${0.97 * inn(t, 0, 0.3)})`, 16)
  words(ctx, d.sub, W / 2, 34, { px: 28, disp: true, al: 'center', max: W - 60, color: SOFT, from: 0.1, t })
  const sum = Math.max(1e-6, d.value + d.value2)
  const q = ease.outCubic(win(t, 0.4, 1.8))
  const w = W - 60
  const wide = (v: number) => w * (v / sum) * q
  box(g, 30, 116, w, 34, 17, 'rgba(11,39,70,0.1)')
  clipTo(ctx, 30, 116, w, 34, 17, () => {
    box(g, 30, 116, wide(d.value) - 2, 34, 0, col)
    box(g, 30 + w - wide(d.value2) + 2, 116, wide(d.value2), 34, 0, RED)
  })
  words(ctx, a, 30, 90, { px: 28, max: w / 2 - 14, color: NAVY, from: 0.3, t })
  words(ctx, b, W - 30, 90, { px: 28, al: 'right', max: w / 2 - 14, color: NAVY, from: 0.4, t })
  words(ctx, num(Math.round(d.value * q)), 30, 186, { px: 36, disp: true, max: w / 2, color: col })
  words(ctx, num(Math.round(d.value2 * q)), W - 30, 186, { px: 36, disp: true, al: 'right', max: w / 2, color: RED })
})
V.add('seats', 'সংসদের আসন', 'অর্ধবৃত্তে আসনগুলো ভরে', { ar: 0.62, w: 0.42, x: 0.29, y: 0.24, color: GREEN, text: 'দল বা জোটের নাম', value: 151, value2: 300, dur: 6, ask: { text: 'লেখা', value: 'পাওয়া আসন', value2: 'মোট আসন' }, sfx: 'count-beep' }, (g) => {
  const { ctx, W, H, t, d, col } = g
  box(g, 0, 0, W, H, 18, `rgba(8,24,46,${0.95 * inn(t, 0, 0.3)})`, 18)
  const rows = 6
  const dots: { x: number; y: number; a: number }[] = []
  for (let r = 0; r < rows; r++) {
    const R = 118 + r * 25
    const n = Math.round(R / 8.6)
    for (let i = 0; i < n; i++) {
      const a = Math.PI + (i / (n - 1)) * Math.PI
      dots.push({ x: W / 2 + Math.cos(a) * R, y: 280 + Math.sin(a) * R, a })
    }
  }
  dots.sort((p, q) => p.a - q.a)
  const on = clamp(d.value / Math.max(1, d.value2)) * dots.length * ease.inOutCubic(win(t, 0.4, 2.2))
  dots.forEach((p, i) => disc(ctx, p.x, p.y, 8.6 * pop(t, 0.1 + (i / dots.length) * 0.3), i < on ? col : '#3A5273'))
  words(ctx, num(Math.round(d.value * ease.inOutCubic(win(t, 0.4, 2.2)))), W / 2, 244, { px: 92, disp: true, al: 'center', max: 190 })
  words(ctx, `${d.text}, মোট আসন ${num(d.value2)}`, W / 2, H - 42, { px: 30, al: 'center', max: W - 50, from: 0.5, t })
})
V.add('press', 'সংবাদ সম্মেলন', 'চারদিক থেকে মাইক আসে', { ar: 0.34, w: 0.5, x: 0.25, y: 0.6, color: RED, text: 'কে কথা বলছেন', sub: 'সংবাদ সম্মেলন', dur: 5, sfx: 'shutter' }, (g) => {
  const { ctx, W, H, t, d, col, ink } = g
  for (let i = 0; i < 5; i++) {
    const q = inn(t, 0.1 + i * 0.08, 0.4)
    const x = W / 2 + (i - 2) * 66
    around(ctx, x, 200, { a: (i - 2) * 0.16 }, () => {
      box(g, x - 7, 70 + (1 - q) * 140, 14, 120, 6, '#2B3B52')
      box(g, x - 21, 10 + (1 - q) * 140, 42, 70, 21, '#14202F')
      box(g, x - 24, 62 + (1 - q) * 140, 48, 26, 5, [col, BLUE, GOLD, GREEN, '#7C3AED'][i])
    })
  }
  const f = loop(t, 1.1)
  if (f < 0.09) {
    ctx.fillStyle = `rgba(255,255,255,${0.5 * (1 - f / 0.09)})`
    ctx.fillRect(0, 0, W, H)
  }
  const q = inn(t, 0.3)
  box(g, 0, 112, W * q, H - 112, 12, NAVY, 14)
  box(g, 0, 112, Math.min(250, widthOf(ctx, d.sub, 24, true) + 40) * q, 38, 8, col)
  if (q > 0.7) {
    words(ctx, d.sub, 20, 132, { px: 24, disp: true, max: 220, color: ink })
    words(ctx, d.text, 20, 176, { px: 40, disp: true, max: W - 40, from: 0.5, t })
  }
})

// ---- markets ----
const E = group('বাজার ও অর্থনীতি')
E.add('pricetag', 'দামের ট্যাগ', 'সুতোয় ঝোলা ট্যাগ দোলে', { ar: 0.62, w: 0.24, x: 0.38, y: 0.18, color: GOLD, text: 'জিনিসের নাম', sub: 'প্রতি কেজি', value: 120, dur: 5, ask: { text: 'জিনিস', sub: 'একক', value: 'দাম (টাকা)' }, sfx: 'cash' }, (g) => {
  const { ctx, W, H, t, d, col, ink } = g
  around(ctx, W / 2, 0, { a: Math.sin(t * 3) * 0.12 * Math.exp(-t * 0.5) + (1 - inn(t, 0, 0.5)) * -0.7, alpha: win(t, 0, 0.2) }, () => {
    trail(ctx, [[W / 2, -20], [W / 2, 74]], 1, 5, WHITE)
    ctx.shadowColor = 'rgba(0,0,0,0.4)'
    ctx.shadowBlur = 18 * g.k
    poly(ctx, [[W / 2 - 70, 40], [W / 2 + 70, 40], [W - 60, 130], [W - 60, H - 8], [60, H - 8], [60, 130]], col)
    ctx.shadowColor = 'transparent'
    disc(ctx, W / 2, 80, 17, 'rgba(8,24,46,0.8)')
    words(ctx, d.text, W / 2, 148, { px: 44, disp: true, al: 'center', max: W - 170, color: ink })
    words(ctx, `৳${num(Math.round(d.value * ease.outCubic(win(t, 0.3, 1.3))))}`, W / 2, 246, { px: 124, disp: true, al: 'center', max: W - 160, color: ink })
    words(ctx, d.sub, W / 2, 330, { px: 34, al: 'center', max: W - 170, color: ink })
  })
})
E.add('coins', 'টাকার স্তূপ', 'পয়সা জমে জমে স্তূপ বাড়ে', { ar: 0.5, w: 0.42, x: 0.3, y: 0.32, color: GOLD, text: 'কোটি টাকা', sub: 'কিসের টাকা লিখুন', value: 350, dur: 5, ask: { text: 'একক', sub: 'ব্যাখ্যা', value: 'পরিমাণ' }, sfx: 'coin' }, (g) => {
  const { ctx, W, H, t, d, col } = g
  box(g, 0, 0, W, H, 18, `rgba(8,24,46,${0.95 * inn(t, 0, 0.3)})`, 18)
  ;[3, 5, 8].forEach((n, s) => {
    for (let i = 0; i < n; i++) {
      const at = 0.2 + s * 0.12 + i * 0.09
      const q = win(t, at, at + 0.22)
      if (q <= 0) continue
      const x = 66 + s * 74
      const y = H - 40 - i * 21 - (1 - q) * 190
      ctx.beginPath()
      ctx.ellipse(x, y + 9, 34, 12, 0, 0, TAU)
      ctx.rect(x - 34, y - 1, 68, 10)
      ctx.fillStyle = '#A87410'
      ctx.fill()
      ctx.beginPath()
      ctx.ellipse(x, y, 34, 12, 0, 0, TAU)
      ctx.fillStyle = col
      ctx.fill()
      ctx.lineWidth = 2
      ctx.strokeStyle = '#A87410'
      ctx.stroke()
    }
  })
  words(ctx, num(Math.round(d.value * ease.outCubic(win(t, 0.3, 1.6)))), 276, 104, { px: 104, disp: true, max: W - 300, color: col })
  words(ctx, d.text, 276, 176, { px: 40, disp: true, max: W - 300, from: 0.6, t })
  words(ctx, d.sub, 276, 232, { px: 27, max: W - 300, lines: 2, color: '#C9D8EC', from: 0.8, t })
})
E.add('stock', 'শেয়ারবাজার', 'মোমবাতি চার্ট ও রেখা এগোয়', { ar: 0.5, w: 0.5, x: 0.25, y: 0.3, color: '#22C55E', text: 'সূচকের নাম', sub: 'আজকের অবস্থা', dur: 5, sfx: 'glitch-data' }, (g) => {
  const { ctx, W, H, t, d, col } = g
  box(g, 0, 0, W, H, 18, `rgba(6,16,30,${0.96 * inn(t, 0, 0.3)})`, 18)
  for (let i = 1; i < 5; i++) trail(ctx, [[24, 80 + i * 40], [W - 24, 80 + i * 40]], 1, 1.5, 'rgba(255,255,255,0.1)')
  const n = 22
  const at = (i: number) => H - 50 - (i / n) * 100 - Math.sin(i * 1.1) * 22 - rnd(i) * 16
  const q = win(t, 0.3, 2) * n
  for (let i = 0; i < n && i < q; i++) {
    const [a, b] = [at(i), at(i + 1)]
    const x = 34 + (i * (W - 80)) / n
    const c = b <= a ? col : '#F0524A'
    trail(ctx, [[x + 8, Math.min(a, b) - 13], [x + 8, Math.max(a, b) + 13]], 1, 2.5, c)
    box(g, x, Math.min(a, b), 16, Math.max(5, Math.abs(a - b)), 2, c)
  }
  words(ctx, d.text, 26, 44, { px: 38, disp: true, max: W * 0.55, from: 0.2, t })
  words(ctx, d.sub, W - 26, 44, { px: 26, al: 'right', max: W * 0.36, color: col, from: 0.4, t })
})
E.add('basket', 'বাজারের তালিকা', 'জিনিস ও দাম একে একে', { ar: 0.74, w: 0.36, y: 0.2, color: GREEN, text: 'প্রথম জিনিস | ১০০\nদ্বিতীয় জিনিস | ২০০\nতৃতীয় জিনিস | ৩০০', sub: 'আজকের বাজারদর', dur: 8, ask: { text: 'জিনিস | দাম (প্রতি লাইনে একটি)', sub: 'শিরোনাম' }, sfx: 'cash' }, (g) => {
  const { ctx, W, H, t, d, col, ink } = g
  around(ctx, W / 2, 0, { zy: inn(t, 0, 0.45) }, () => {
    box(g, 0, 0, W, H, 18, PAPER, 18)
    clipTo(ctx, 0, 0, W, 84, 18, () => box(g, 0, 0, W, 110, 0, col))
    ctx.fillStyle = col
    ctx.fillRect(0, 60, W, 24)
  })
  if (t < 0.35) return
  icon(ctx, 'cart', 54, 43, 48, ink)
  words(ctx, d.sub, 94, 43, { px: 38, disp: true, max: W - 120, color: ink })
  const rows = d.text.split('\n').filter((x) => x.trim()).slice(0, 6)
  const h = (H - 100) / Math.max(1, rows.length)
  rows.forEach((r, i) => {
    const [a, b = ''] = r.split('|').map((x) => x.trim())
    const at = 0.5 + i * 0.4
    const y = 92 + (i + 0.5) * h
    words(ctx, a, 34, y, { px: 38, max: W * 0.55, color: NAVY, from: at, t })
    words(ctx, b ? `৳${b}` : '', W - 34, y, { px: 46, disp: true, al: 'right', max: W * 0.36, color: RED, from: at + 0.15, t })
    if (i < rows.length - 1) trail(ctx, [[34, y + h / 2], [W - 34, y + h / 2]], inn(t, at), 2, 'rgba(11,39,70,0.2)', [6, 6])
  })
})

// ---- social and the end ----
const O = group('সোশ্যাল ও শেষ')
O.add('subscribe', 'সাবস্ক্রাইব ও ঘণ্টা', 'বোতামে চাপ পড়ে, ঘণ্টা বাজে', { ar: 0.2, w: 0.38, x: 0.31, y: 0.74, color: '#E02020', text: 'সাবস্ক্রাইব করুন', sub: 'সাবস্ক্রাইব হয়েছে', dur: 5, ask: { text: 'বোতামের লেখা', sub: 'চাপার পরের লেখা' }, sfx: 'click' }, (g) => {
  const { ctx, W, H, t, d, col, ink } = g
  const on = t > 1.7
  const press = 1 - 0.07 * (1 - Math.abs(clamp((t - 1.7) / 0.14, -1, 1)))
  around(ctx, W / 2, H / 2, { z: pop(t, 0) * press }, () => {
    box(g, 0, 8, W - 130, H - 16, 52, on ? '#5B6B80' : col, 14)
    if (!on) icon(ctx, 'play', 58, H / 2, 46, ink)
    words(ctx, on ? d.sub : d.text, on ? (W - 130) / 2 : 90 + (W - 240) / 2, H / 2, { px: 42, disp: true, al: 'center', max: W - 250, color: on ? WHITE : ink })
    disc(ctx, W - 60, H / 2, 54, WHITE)
    around(ctx, W - 60, H / 2 - 26, { a: on ? Math.sin(t * 22) * 0.4 * Math.max(0, 1 - win(t, 2.1, 3.4)) : 0 }, () => icon(ctx, 'bell', W - 60, H / 2, 58, on ? '#E8A317' : SOFT))
  })
  if (t > 0.9 && t < 2.3) {
    const q = ease.inOutCubic(win(t, 0.9, 1.6))
    const [x, y] = [lerp(W * 0.8, W * 0.45, q), lerp(H * 1.7, H * 0.62, q)]
    poly(ctx, [[x, y], [x, y + 56], [x + 14, y + 44], [x + 25, y + 66], [x + 36, y + 61], [x + 26, y + 40], [x + 44, y + 38]], WHITE)
  }
})
O.add('likebar', 'লাইক, কমেন্ট, শেয়ার', 'তিনটি চিহ্ন একে একে লাফায়', { ar: 0.28, w: 0.42, x: 0.29, y: 0.66, color: BLUE, text: 'লাইক\nমন্তব্য\nশেয়ার', dur: 5, ask: { text: 'তিনটি লেখা (তিন লাইন)' }, sfx: 'pop' }, (g) => {
  const { ctx, W, t, d, col } = g
  const names = d.text.split('\n')
  ;(['heart', 'chat', 'share'] as IconId[]).forEach((ic, i) => {
    const x = W * (0.18 + i * 0.32)
    const beat = 1 + 0.1 * Math.max(0, Math.sin((t - i * 0.35) * 5)) * (loop(t, 2.4) > 0.5 ? 1 : 0)
    around(ctx, x, 62, { z: pop(t, i * 0.16) * beat }, () => {
      disc(ctx, x, 62, 56, [RED, col, GREEN][i])
      icon(ctx, ic, x, 64, 62, WHITE)
    })
    const w = Math.min(180, widthOf(ctx, names[i] ?? '', 28) + 30)
    const q = inn(t, 0.25 + i * 0.16)
    if (names[i]) box(g, x - (w / 2) * q, 126, w * q, 40, 20, 'rgba(8,24,46,0.88)')
    if (q > 0.7) words(ctx, names[i] ?? '', x, 147, { px: 28, al: 'center', max: 170 })
  })
})
O.add('follow', 'পেজের ঠিকানা', 'পেজের নাম টাইপ হয়, পাশে ফলো', { ar: 0.17, w: 0.5, x: 0.25, y: 0.78, color: BLUE, text: 'meeha.news', sub: 'ফলো করুন', dur: 5, sfx: 'typing' }, (g) => {
  const { ctx, W, H, t, d, col, ink } = g
  box(g, 0, 0, W * inn(t, 0, 0.4), H, H / 2, WHITE, 16)
  if (t < 0.3) return
  icon(ctx, 'link', 58, H / 2, 46, col)
  const n = Math.floor(d.text.length * win(t, 0.4, 1.4))
  words(ctx, d.text.slice(0, n) || ' ', 98, H / 2, { px: 40, disp: true, max: W - 330, color: NAVY })
  around(ctx, W - 112, H / 2, { z: pop(t, 1.3) * (1 + 0.04 * Math.sin(t * 6)) }, () => {
    box(g, W - 212, 14, 200, H - 28, 40, col)
    words(ctx, d.sub, W - 112, H / 2, { px: 30, disp: true, al: 'center', max: 176, color: ink })
  })
})
O.add('swipeup', 'ওপরে টানুন', 'তিনটি তির ওপরে ওঠে', { ar: 0.56, w: 0.22, x: 0.39, y: 0.66, color: WHITE, text: 'পুরো খবর দেখুন', dur: 5, sfx: 'swipeup' }, (g) => {
  const { ctx, W, t, d, col, ink } = g
  for (let i = 0; i < 3; i++) {
    const y = 60 + i * 52 - loop(t, 1.2) * 20
    trail(ctx, [[W / 2 - 62, y + 34], [W / 2, y - 16], [W / 2 + 62, y + 34]], 1, 20, rgba(col, 0.25 + 0.75 * wave(t, 1.2, i / 3)))
  }
  const q = inn(t, 0.2)
  box(g, W / 2 - (W / 2 - 10) * q, 226, (W - 20) * q, 96, 48, col, 14)
  if (q > 0.7) words(ctx, d.text, W / 2, 275, { px: 48, disp: true, al: 'center', max: W - 80, color: ink })
})
O.add('commentask', 'আপনার মত কী', 'মন্তব্যের বাক্সে লেখা চলে', { ar: 0.34, w: 0.48, x: 0.26, y: 0.6, color: GOLD, text: 'আপনি কী ভাবছেন?', sub: 'মন্তব্যে লিখুন', dur: 5, sfx: 'message' }, (g) => {
  const { ctx, W, H, t, d, col } = g
  around(ctx, W / 2, H / 2, { z: pop(t, 0, 0.4) }, () => {
    box(g, 0, 0, W, H, 24, NAVY, 18)
    words(ctx, d.text, W / 2, 62, { px: 54, disp: true, al: 'center', max: W - 60, color: col, from: 0.25, t })
    box(g, 36, 114, W - 72, 62, 31, WHITE)
    words(ctx, d.sub, 66, 146, { px: 30, max: W - 200, color: SOFT })
    const x = 74 + Math.min(W - 200, widthOf(ctx, d.sub, 30))
    if (Math.floor(t * 2.4) % 2 === 0) box(g, x, 128, 4, 34, 2, NAVY)
    icon(ctx, 'chat', W - 72, 146, 36, col === WHITE ? NAVY : col)
  })
})
O.add('views', 'কতজন দেখেছেন', 'চোখের পাশে সংখ্যা ছুটে বাড়ে', { ar: 0.2, w: 0.32, x: 0.64, y: 0.08, color: RED, text: 'বার দেখা হয়েছে', value: 250000, dur: 5, sfx: 'ticking' }, (g) => {
  const { ctx, W, H, t, d, col, ink } = g
  box(g, 0, 0, W * inn(t, 0, 0.35), H, 18, 'rgba(8,24,46,0.94)', 12)
  if (t < 0.2) return
  box(g, 0, 0, 122, H, 18, col)
  around(ctx, 61, H / 2, { zy: loop(t, 2.2) > 0.94 ? 0.15 : 1 }, () => icon(ctx, 'eye', 61, H / 2, 74, ink))
  words(ctx, num(Math.round(d.value * ease.outQuart(win(t, 0.2, 2)))), 146, 44, { px: 56, disp: true, max: W - 170 })
  words(ctx, d.text, 146, 92, { px: 26, max: W - 170, color: GOLD })
})
O.add('nextup', 'এরপর দেখুন', 'পরের ভিডিওর ছোট কার্ড', { ar: 0.3, w: 0.42, x: 0.54, y: 0.62, color: RED, text: 'পরের ভিডিওর শিরোনাম', sub: 'এরপর দেখুন', dur: 6, sfx: 'whoosh' }, (g) => {
  const { ctx, W, H, t, d, dur, col, ink } = g
  ctx.translate((1 - inn(t, 0, 0.5)) * W * 1.3, 0)
  box(g, 0, 0, W, H, 16, WHITE, 18)
  clipTo(ctx, 0, 0, 190, H, 16, () => box(g, 0, 0, 220, H, 0, linear(ctx, 0, 0, 190, H, [0, col], [1, mixHex(col, '#000000', 0.5)])))
  around(ctx, 95, H / 2, { z: 1 + 0.06 * Math.sin(t * 5) }, () => {
    disc(ctx, 95, H / 2, 46, rgba(ink, 0.22))
    icon(ctx, 'play', 98, H / 2, 54, ink)
  })
  ring(ctx, 95, H / 2, 54, 6, ink, 0, win(t, 0.5, dur - 0.5))
  words(ctx, d.sub, 214, 38, { px: 25, max: W - 236, color: col })
  words(ctx, d.text, 214, 108, { px: 36, max: W - 236, lines: 3, lh: 1.2, color: NAVY, from: 0.4, t })
})
O.add('thanks', 'ধন্যবাদ', 'শেষের পর্দা, নাম ও ঠিকানা', { ar: 0, w: 1, x: 0, y: 0, color: NAVY, text: 'সঙ্গে থাকার জন্য ধন্যবাদ', sub: 'meeha.news', dur: 5, sfx: 'chime' }, (g) => {
  const { ctx, W, H, t, d, col, ink } = g
  const R = Math.hypot(W, H) / 2
  ;[RED, GOLD, col].forEach((c, i) => {
    const q = ease.inOutCubic(win(t, i * 0.12, 0.7 + i * 0.12))
    disc(ctx, W / 2, H / 2, R * q * 1.02, c)
  })
  words(ctx, d.text, W / 2, H / 2 - 40, { px: 108, disp: true, al: 'center', max: W * 0.84, lines: 2, color: ink, from: 0.8, t })
  const w = Math.min(W * 0.8, widthOf(ctx, d.sub, 52, true) + 100) * inn(t, 1.3)
  box(g, W / 2 - w / 2, H / 2 + 118, w, 92, 46, RED)
  if (t > 1.55) words(ctx, d.sub, W / 2, H / 2 + 166, { px: 52, disp: true, al: 'center', max: W * 0.7 })
})

// ---- over the whole picture ----
const F = group('পর্দাজোড়া আবহ')
const FULL = { ar: 0, w: 1, x: 0, y: 0, dur: 6 }
F.add('rec', 'ক্যামেরার পর্দা', 'লাল বিন্দু, ব্যাটারি, কোণার দাগ', { ...FULL, color: WHITE, sfx: 'rec-beep' }, (g) => {
  const { ctx, W, H, t, col } = g
  const m = 60
  for (const [x, y, i, j] of [[m, m, 1, 1], [W - m, m, -1, 1], [W - m, H - m, -1, -1], [m, H - m, 1, -1]]) trail(ctx, [[x, y + j * 90], [x, y], [x + i * 90, y]], 1, 6, col)
  if (Math.floor(t * 1.6) % 2 === 0) disc(ctx, m + 60, m + 58, 16, RED)
  words(ctx, 'REC', m + 90, m + 58, { px: 40, max: 200, color: col })
  const s = Math.floor(t)
  words(ctx, `00:00:${String(s).padStart(2, '0')}:${String(Math.floor((t - s) * 30)).padStart(2, '0')}`, W / 2, H - m - 50, { px: 40, al: 'center', max: 500, color: col })
  ctx.lineWidth = 5
  ctx.strokeStyle = col
  ctx.strokeRect(W - m - 130, m + 40, 76, 36)
  box(g, W - m - 125, m + 45, 48, 26, 0, col)
  box(g, W - m - 53, m + 50, 7, 16, 0, col)
  trail(ctx, [[W / 2 - 26, H / 2], [W / 2 + 26, H / 2]], 1, 3, rgba(col, 0.7))
  trail(ctx, [[W / 2, H / 2 - 26], [W / 2, H / 2 + 26]], 1, 3, rgba(col, 0.7))
})
F.add('cctvlook', 'সিসিটিভির ছাপ', 'প্রতীকী দৃশ্যের জন্য। আসল সিসিটিভি না হলে “প্রতীকী ছবি” লিখে দিন', { ...FULL, color: '#C8FFD8', text: 'ক্যামেরা ০১', sub: 'তারিখ ও সময় লিখুন', sfx: 'radio' }, (g) => {
  const { ctx, W, H, t, d, col } = g
  ctx.fillStyle = 'rgba(0,40,20,0.16)'
  ctx.fillRect(0, 0, W, H)
  ctx.fillStyle = 'rgba(0,0,0,0.2)'
  for (let y = 0; y < H; y += 8) ctx.fillRect(0, y, W, 3)
  ctx.fillStyle = 'rgba(255,255,255,0.09)'
  ctx.fillRect(0, loop(t, 4) * (H + 160) - 160, W, 120)
  const n = Math.floor(t * 15)
  for (let i = 0; i < 26; i++) ctx.fillRect(rnd(i + n * 31) * W, rnd(i + n * 17 + 5) * H, 20 + rnd(i + n) * 90, 2.5)
  words(ctx, d.text, 60, 74, { px: 44, max: W * 0.5, color: col })
  words(ctx, d.sub, 60, H - 74, { px: 40, max: W * 0.7, color: col })
  if (Math.floor(t * 1.5) % 2 === 0) disc(ctx, W - 76, 74, 15, RED)
})
F.add('oldfilm', 'পুরোনো ফিল্ম', 'আঁচড়, ধুলা, কাঁপা আলো', { ...FULL, color: '#B08A4E' }, (g) => {
  const { ctx, W, H, t, col } = g
  const n = Math.floor(t * 12)
  ctx.fillStyle = rgba(col, 0.2 + rnd(n) * 0.06)
  ctx.fillRect(0, 0, W, H)
  for (let i = 0; i < 3; i++) if (rnd(n * 3 + i) > 0.45) {
    ctx.fillStyle = 'rgba(255,248,225,0.35)'
    ctx.fillRect(rnd(Math.floor(n / 4) + i * 9) * W, 0, 2 + rnd(i + n) * 2, H)
  }
  for (let i = 0; i < 14; i++) disc(ctx, rnd(n * 13 + i) * W, rnd(n * 7 + i * 3) * H, 1.5 + rnd(n + i) * 5, i % 2 ? 'rgba(20,12,4,0.6)' : 'rgba(255,248,225,0.5)')
  ctx.fillStyle = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.hypot(W, H) * 0.55)
  const v = ctx.fillStyle as CanvasGradient
  v.addColorStop(0, 'rgba(20,12,4,0)')
  v.addColorStop(1, 'rgba(20,12,4,0.75)')
  ctx.fillRect(0, 0, W, H)
})
F.add('letterbox', 'সিনেমার কালো দাগ', 'ওপর-নিচে কালো পাত ঢোকে', { ...FULL, color: '#000000', sfx: 'boom' }, ({ ctx, W, H, t, col }) => {
  const h = H * (H > W ? 0.09 : 0.115) * inn(t, 0, 0.7)
  ctx.fillStyle = col
  ctx.fillRect(0, 0, W, h)
  ctx.fillRect(0, H - h, W, h)
})
F.add('lightleak', 'আলোর ছটা', 'উষ্ণ আলো পর্দায় ভেসে যায়', { ...FULL, color: '#FF8A2A' }, ({ ctx, W, H, t, col }) => {
  ctx.globalCompositeOperation = 'screen'
  for (let i = 0; i < 3; i++) {
    const x = W * (0.5 + 0.6 * Math.sin(t * 0.6 + i * 2.1))
    const y = H * (0.4 + 0.5 * Math.cos(t * 0.45 + i * 1.7))
    ctx.fillStyle = radial(ctx, x, y, Math.max(W, H) * 0.42, [0, rgba(i === 1 ? '#FFD36B' : i ? '#FF4D6D' : col, 0.42)], [1, 'rgba(0,0,0,0)'])
    ctx.fillRect(0, 0, W, H)
  }
  ctx.globalCompositeOperation = 'source-over'
})
F.add('dust', 'ভাসা কণা', 'আলোর কণা ধীরে ওঠে', { ...FULL, color: '#FFE9B0' }, ({ ctx, W, H, t, col }) => {
  for (let i = 0; i < 60; i++) {
    const q = loop(t, 7 + rnd(i) * 7, rnd(i + 40))
    const x = rnd(i + 80) * W + Math.sin(t + i) * 26
    disc(ctx, x, H * (1.05 - q * 1.1), 2 + rnd(i + 3) * 6, rgba(col, Math.sin(q * Math.PI) * (0.25 + rnd(i + 9) * 0.5)))
  }
})
F.add('confetti', 'রঙিন কাগজ', 'উৎসবের কাগজ ঝরে', { ...FULL, color: RED, sfx: 'applause' }, (g) => {
  const { ctx, W, H, t, col } = g
  for (let i = 0; i < 90; i++) {
    const y = -60 + ((t * (160 + rnd(i) * 190) + rnd(i + 20) * H * 1.2) % (H + 120)) * Math.min(1, t * 1.2 + 0.1)
    const x = rnd(i + 60) * W + Math.sin(t * 2 + i) * 34
    around(ctx, x, y, { a: t * (rnd(i + 5) * 8 - 4), zy: Math.cos(t * 5 + i) }, () => box(g, x - 10, y - 7, 20, 14, 2, [col, GOLD, '#22C55E', '#3EA6FF', WHITE][i % 5]))
  }
})
F.add('static', 'সিগন্যাল গোলমাল', 'টিভির মতো ঝিরঝির ও কাটা দাগ', { ...FULL, dur: 1.2, color: WHITE, sfx: 'glitch' }, ({ ctx, W, H, t, col }) => {
  const n = Math.floor(t * 24)
  const c = 27
  for (let y = 0; y < H; y += c) for (let x = 0; x < W; x += c) {
    const v = rnd(x * 0.7 + y * 1.3 + n * 7.7)
    if (v > 0.5) {
      ctx.fillStyle = v > 0.75 ? rgba(col, 0.5) : 'rgba(0,0,0,0.5)'
      ctx.fillRect(x, y, c, c)
    }
  }
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = ['rgba(255,0,80,0.5)', 'rgba(0,220,255,0.5)', rgba(col, 0.6)][i % 3]
    ctx.fillRect(0, rnd(n + i * 5) * H, W, 6 + rnd(n * 2 + i) * 40)
  }
})
F.add('newsglobe', 'খবরের পটভূমি', 'লেখার পেছনে ঘুরন্ত রেখা ও আলো', { ...FULL, dur: 8, color: BLUE, sfx: 'news-open' }, ({ ctx, W, H, t, col }) => {
  ctx.fillStyle = linear(ctx, 0, 0, W, H, [0, '#04101F'], [0.55, mixHex(col, '#04101F', 0.45)], [1, '#04101F'])
  ctx.fillRect(0, 0, W, H)
  const [cx, cy, R] = [W * 0.72, H * 0.55, Math.min(W, H) * 0.62]
  ctx.lineWidth = 2
  ctx.strokeStyle = 'rgba(160,205,255,0.28)'
  for (let i = 0; i < 10; i++) {
    ctx.beginPath()
    ctx.ellipse(cx, cy, Math.abs(Math.cos(loop(t, 26, i / 10) * Math.PI)) * R, R, 0.3, 0, TAU)
    ctx.stroke()
  }
  for (let i = 1; i < 8; i++) {
    const f = i / 4 - 1
    ctx.beginPath()
    ctx.ellipse(cx - f * R * 0.29, cy + f * R * 0.95, Math.sqrt(1 - f * f) * R, R * 0.09, 0.3, 0, TAU)
    ctx.stroke()
  }
  for (let i = 0; i < 7; i++) {
    const x = loop(t, 5 + i, rnd(i)) * (W + 700) - 500
    const y = rnd(i + 11) * H
    ctx.fillStyle = linear(ctx, x, 0, x + 420, 0, [0, 'rgba(255,255,255,0)'], [1, 'rgba(255,255,255,0.35)'])
    ctx.fillRect(x, y, 420, 3)
  }
})
F.add('stripes', 'চলন্ত রেখা', 'তির্যক রেখার পটভূমি', { ...FULL, dur: 8, color: RED }, ({ ctx, W, H, t, col }) => {
  ctx.fillStyle = linear(ctx, 0, 0, W, H, [0, col], [1, mixHex(col, '#000000', 0.55)])
  ctx.fillRect(0, 0, W, H)
  const step = 150
  for (let x = -H - step + ((t * 40) % step); x < W + step; x += step) poly(ctx, [[x, H], [x + 62, H], [x + 62 + H * 0.6, 0], [x + H * 0.6, 0]], 'rgba(255,255,255,0.07)')
})
F.add('mesh', 'নরম রঙের পটভূমি', 'রঙের মেঘ ধীরে মেশে', { ...FULL, dur: 8, color: '#6D28D9' }, ({ ctx, W, H, t, col }) => {
  ctx.fillStyle = NAVY
  ctx.fillRect(0, 0, W, H)
  ;[col, BLUE, mixHex(col, '#FF5C8A', 0.55), '#0E7490'].forEach((c, i) => {
    const x = W * (0.5 + 0.42 * Math.sin(t * 0.35 + i * 1.7))
    const y = H * (0.5 + 0.42 * Math.cos(t * 0.28 + i * 2.3))
    ctx.fillStyle = radial(ctx, x, y, Math.max(W, H) * 0.55, [0, rgba(c, 0.85)], [1, rgba(c, 0)])
    ctx.fillRect(0, 0, W, H)
  })
})
F.add('dotmap', 'বিন্দুর পটভূমি', 'বিন্দুর জাল ঢেউয়ের মতো জ্বলে', { ...FULL, dur: 8, color: '#3EA6FF' }, ({ ctx, W, H, t, col }) => {
  ctx.fillStyle = linear(ctx, 0, 0, 0, H, [0, '#061426'], [1, NAVY])
  ctx.fillRect(0, 0, W, H)
  const step = 48
  for (let y = step / 2; y < H; y += step) for (let x = step / 2; x < W; x += step) {
    const v = (Math.sin(x / 210 + t * 1.4) + Math.sin(y / 170 - t) + 2) / 4
    disc(ctx, x, y, 2 + v * 7, rgba(col, 0.12 + v * 0.55))
  }
})
F.add('focuslines', 'চমকের রেখা', 'কিনারা থেকে রেখা ছুটে আসে', { ...FULL, dur: 2.5, color: WHITE, sfx: 'impact' }, ({ ctx, W, H, t, col }) => {
  const n = Math.floor(t * 14)
  const R = Math.hypot(W, H)
  for (let i = 0; i < 60; i++) {
    const a = ((i + rnd(n + i) * 0.8) / 60) * TAU
    const from = Math.min(W, H) * (0.5 + rnd(n * 3 + i) * 0.25)
    const s = 0.006 + rnd(i + n) * 0.012
    poly(ctx, [[W / 2 + Math.cos(a) * from, H / 2 + Math.sin(a) * from], [W / 2 + Math.cos(a - s) * R, H / 2 + Math.sin(a - s) * R], [W / 2 + Math.cos(a + s) * R, H / 2 + Math.sin(a + s) * R]], rgba(col, 0.75))
  }
})
F.add('flash', 'ক্যামেরার ফ্ল্যাশ', 'একের পর এক সাদা ঝলক', { ...FULL, dur: 2, color: WHITE, sfx: 'shutter' }, ({ ctx, W, H, t, col }) => {
  for (const at of [0.05, 0.42, 0.7, 1.25]) {
    const q = t >= at ? 1 - win(t, at, at + 0.28) : 0
    if (q <= 0) continue
    ctx.fillStyle = radial(ctx, W * rnd(at * 91), H * rnd(at * 57), Math.max(W, H) * 0.8, [0, rgba(col, q)], [1, rgba(col, q * 0.25)])
    ctx.fillRect(0, 0, W, H)
  }
})
F.add('frameglow', 'আলো ঘোরা ফ্রেম', 'পর্দার কিনারায় আলো ঘোরে', { ...FULL, color: GOLD }, ({ ctx, W, H, t, col, k }) => {
  const m = 34
  const pts: Pt[] = [[m, m], [W - m, m], [W - m, H - m], [m, H - m], [m, m]]
  trail(ctx, pts, inn(t, 0, 0.8), 5, rgba(col, 0.55))
  const len = (W + H - m * 4) * 2
  ctx.save()
  ctx.beginPath()
  ctx.rect(m, m, W - m * 2, H - m * 2)
  ctx.setLineDash([len * 0.16, len * 0.34])
  ctx.lineDashOffset = -loop(t, 5) * len
  ctx.lineWidth = 9
  ctx.lineCap = 'round'
  ctx.strokeStyle = col
  ctx.shadowColor = col
  ctx.shadowBlur = 26 * k
  ctx.globalAlpha *= win(t, 0.4, 1)
  ctx.stroke()
  ctx.restore()
})

export const TOPIC_SET = [...A.list, ...C.list, ...S.list, ...V.list, ...E.list, ...O.list, ...F.list]
