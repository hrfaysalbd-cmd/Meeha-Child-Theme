/** r66 — what the library offers, each as a ready clip with sensible words, size and place. */
import { DEFAULT_CONFIG, FRAMES, graphicAspect, GRAPHICS, INTROS, LOGO_STYLES, MUSIC, MUSIC_GROUPS, OUTROS, STICKERS, TRANSITIONS, WATERMARK_STYLES, type FrameId, type Graphic, type GraphicKind, type MusicId } from '../../lib/videoEdit/config'
import { HOUSE_ADS } from '../../lib/videoEdit/houseads'
import { SFX, SFX_GROUPS, sfxLength } from '../../lib/videoEdit/sfxlib'
import { videoArea } from '../compose'
import { BASIC_SHAPES, canvasOf, DEFAULT_TEXT, INFO_COLORS, INFO_KINDS, LOWERS, MIXES, newClip, sceneDur, type Clip, type LowerId, type MediaItem, type Project, type TextProps, type TransId } from '../model'
import { MOGRAPHS, moOf } from '../motion'
import { digits, tr } from '../i18n'

export interface Thing {
  key: string
  name: string
  hint?: string
  group: string
  /** `long`: how long the video is so far (frames and music cover it all). */
  make: (long: number, p: Project) => Clip
  /** Which moment of it the little picture shows (share of its length). */
  at?: number
  /** Spreads over the whole video when added. */
  whole?: boolean
  isNew?: boolean
}

export type Carried = { thing: Thing } | { media: MediaItem } | { trans: TransId; from?: string }
/** What is being dragged from the library (a browser hides the data until it is dropped). */
export const carry: { now: Carried | null } = { now: null }
export const CARRY = 'application/x-meeha-studio'

const text = (key: string, name: string, words: string, t: Partial<TextProps>, box: Partial<Clip>, isNew?: boolean): Thing => ({
  isNew,
  key: `text-${key}`,
  name,
  group: 'লেখা',
  at: 0.6,
  make: () => newClip('text', { x: 0.1, y: 0.4, w: 0.8, h: 0.1, dur: 4, animIn: 'up', animOut: 'fade', ...box, text: { ...DEFAULT_TEXT, text: words, ...t } }),
})

export const TEXTS: Thing[] = [
  text('head', 'বড় শিরোনাম', 'নদীভাঙনে **দুই গ্রাম** বিলীন', { font: 'display', size: 0.11, lineH: 1.2 }, { x: 0.08, y: 0.34, w: 0.84, animIn: 'words', animInDur: 1.2 }),
  text('plate', 'পট্টির ওপর লেখা', 'সেতু খুলছে আগামীকাল', { bgOn: true, bg: '#C8102E', radius: 0.12, size: 0.075, shadow: false }, { y: 0.72, animIn: 'wipe' }),
  text('line', 'লাইন ধরে পট্টি', 'তিন দিন ধরে\nবিদ্যুৎ নেই ৪০ গ্রামে', { bgOn: true, bgPerLine: true, bg: '#0B2746', size: 0.07, align: 'left', shadow: false, lineH: 1.45 }, { x: 0.06, y: 0.62, w: 0.7, animIn: 'left' }),
  text('sub', 'সাবটাইটেল', 'আমরা কারও কাছ থেকে সাহায্য পাইনি।', { bgOn: true, bg: '#000000', size: 0.048, radius: 0.2, bold: true, shadow: false }, { y: 0.84, animIn: 'fade' }),
  text('gold', 'সোনালি-নীল', 'বিশেষ **প্রতিবেদন**', { bgOn: true, bg: '#0B2746', size: 0.08, radius: 0.1, shadow: false }, { animIn: 'zoom' }),
  text('stroke', 'মোটা বর্ডার', 'এ কী **কাণ্ড!**', { font: 'display', size: 0.14, strokeW: 0.08, stroke: '#000000' }, { animIn: 'pop' }),
  text('type', 'টাইপ হওয়া', 'ঢাকা, রাত ১১টা ৪০ মিনিট', { size: 0.055, align: 'left' }, { x: 0.06, y: 0.08, w: 0.7, animIn: 'type', animInDur: 1.6 }),
  text('quote', 'উক্তি', '“আমার সব শেষ হয়ে গেছে”', { size: 0.085, bold: true, color: '#FFC20E' }, { animIn: 'words', animInDur: 1.4 }),
  text('list', 'তালিকা', '• প্রথম কথা\n• দ্বিতীয় কথা\n• তৃতীয় কথা', { size: 0.065, align: 'left', lineH: 1.6 }, { x: 0.08, y: 0.3, w: 0.8, animIn: 'words', animInDur: 2 }),
  // r67
  text('reel', 'রিলের ক্যাপশন', 'একটা কথাই\n**বলার ছিল**', { font: 'display', size: 0.12, strokeW: 0.1, stroke: '#000000', lineH: 1.25 }, { y: 0.6, animIn: 'pop' }),
  text('question', 'প্রশ্ন', 'দাম বাড়ল **কেন?**', { font: 'display', size: 0.115, bgOn: true, bg: '#FFC20E', color: '#14243A', accent: '#C8102E', radius: 0.08, shadow: false }, { animIn: 'zoom' }),
  text('exclusive', 'এক্সক্লুসিভ', 'শুধু মিহা নিউজে', { size: 0.055, bgOn: true, bg: '#C8102E', radius: 0.06, shadow: false }, { x: 0.05, y: 0.06, w: 0.42, animIn: 'left' }),
  text('credit', 'ভিডিওর সূত্র', 'ভিডিও: সংগৃহীত', { size: 0.034, bgOn: true, bg: '#000000', radius: 0.2, shadow: false, bold: false }, { x: 0.62, y: 0.92, w: 0.35, animIn: 'fade' }),
  text('old', 'পুরোনো ভিডিও', 'পুরোনো ফুটেজ', { size: 0.04, bgOn: true, bg: '#5B6B80', radius: 0.12, shadow: false }, { x: 0.05, y: 0.06, w: 0.32, animIn: 'fade' }),
  text('symbol', 'প্রতীকী ছবি', 'প্রতীকী ছবি', { size: 0.036, bgOn: true, bg: '#000000', radius: 0.2, shadow: false, bold: false }, { x: 0.7, y: 0.05, w: 0.27, animIn: 'fade' }),
  text('cctv', 'সিসিটিভির সময়', 'সিসিটিভি ফুটেজ\nরাত ২টা ১৪ মিনিট', { size: 0.042, align: 'left', color: '#FFFFFF', bold: true, lineH: 1.4 }, { x: 0.05, y: 0.07, w: 0.5, animIn: 'type', animInDur: 1 }),
  text('soon', 'সামনে আসছে', 'একটু পরেই **যা দেখবেন**', { size: 0.07, bgOn: true, bg: '#0B2746', radius: 0.1, shadow: false }, { y: 0.78, animIn: 'up' }),
  text('warning', 'সতর্কতা', 'দৃশ্যগুলো কারও জন্য অস্বস্তিকর হতে পারে', { size: 0.055, bgOn: true, bg: '#7D1216', radius: 0.12, shadow: false }, { y: 0.44, animIn: 'fade' }),
  text('end', 'শেষের আহ্বান', 'আপনার মতামত লিখুন **কমেন্টে**', { font: 'display', size: 0.085 }, { y: 0.42, animIn: 'words', animInDur: 1.2 }),
  // r68
  text('tri', 'তিন লাইনের ধাক্কা', 'টাকা গেল\n**কোথায় গেল**\nকেউ জানে না', { font: 'display', size: 0.1, bgOn: true, bgPerLine: true, bg: '#0B2746', lineH: 1.5, align: 'left', shadow: false, radius: 0.06 }, { x: 0.06, y: 0.4, w: 0.8, animIn: 'words', animInDur: 1.4 }, true),
  text('neon', 'নিয়ন আলো', 'রাতের **ঢাকা**', { font: 'display', size: 0.13, color: '#FFFFFF', accent: '#22D3EE', strokeW: 0.04, stroke: '#7C3AED' }, { animIn: 'blur' }, true),
  text('stamp', 'সিলমোহর', 'যাচাই করা', { font: 'display', size: 0.09, color: '#15803D', bgOn: true, bg: '#FFFFFF', radius: 0.1, shadow: false }, { x: 0.55, y: 0.12, w: 0.36, rot: -8, animIn: 'pop' }, true),
  text('false', 'গুজবের সিল', 'ভুয়া', { font: 'display', size: 0.14, color: '#FFFFFF', bgOn: true, bg: '#C8102E', radius: 0.08, shadow: false }, { x: 0.3, y: 0.4, w: 0.4, rot: -10, animIn: 'pop' }, true),
  text('number', 'বড় সংখ্যা ও কথা', '**৩ দিন**\nপানিবন্দি পাঁচ গ্রাম', { font: 'display', size: 0.1, lineH: 1.35 }, { y: 0.36, animIn: 'zoom' }, true),
  text('timeplace', 'সময় ও স্থান', '**সকাল ৯টা**\nজেলা প্রশাসকের কার্যালয়', { size: 0.045, align: 'left', bgOn: true, bg: '#0B2746', radius: 0.12, shadow: false, lineH: 1.45 }, { x: 0.05, y: 0.07, w: 0.5, animIn: 'left' }, true),
  text('voice', 'ফোনালাপের লেখা', '“হ্যালো, শুনতে পাচ্ছেন?”', { size: 0.062, bgOn: true, bgPerLine: true, bg: '#15803D', radius: 0.45, shadow: false }, { y: 0.66, animIn: 'type', animInDur: 1.4 }, true),
  text('swipe', 'রিলের শেষ কথা', 'পুরো খবর **meeha.news**-এ', { size: 0.062, bgOn: true, bg: '#FFC20E', color: '#14243A', accent: '#C8102E', radius: 0.4, shadow: false }, { y: 0.74, animIn: 'up' }, true),
  text('versus', 'দুই পক্ষ', 'তারা যা বলছে\n**আসলে যা ঘটেছে**', { font: 'display', size: 0.085, lineH: 1.4, accent: '#22C55E', strokeW: 0.05, stroke: '#000000' }, { y: 0.38, animIn: 'words', animInDur: 1.2 }, true),
  text('hush', 'আবেগের লাইন', 'মা আজও দরজায় **দাঁড়িয়ে থাকেন**', { size: 0.068, bold: false, accent: '#FDE68A' }, { y: 0.46, animIn: 'blur', animInDur: 1.2 }, true),
  text('plain', 'সাধারণ লেখা', 'এখানে লিখুন', { size: 0.06 }, { animIn: 'fade' }),
]

export const GRAPHIC_THINGS: Thing[] = GRAPHICS.map((g) => ({
  key: `graphic-${g.id}`,
  name: g.name,
  hint: g.hint,
  group: 'নিউজ গ্রাফিক্স',
  at: 0.55,
  make: (_l, p) => {
    // the same reading size on a tall canvas as on a wide one
    const tall = p.canvas !== '16:9'
    const w = tall ? Math.min(0.92, g.place.w * 1.6) : g.place.w
    return newClip('graphic', { dur: g.dur, x: Math.min(g.place.x, Math.max(0, 1 - w)), y: g.place.y, w, graphic: { kind: g.id, text: g.text, sub: g.sub, value: g.value, value2: g.value2, color: g.color } })
  },
}))

/** Where a motion graphic goes on this canvas: as designed on a wide one, wider on a tall one. */
export function moClip(id: string, p: Project, d: Partial<NonNullable<Clip['mo']>> = {}): Clip {
  const m = moOf(id)!
  const mo = { id, text: m.text, sub: m.sub, value: m.value, value2: m.value2, color: m.color, sound: !!m.sfx, ...d }
  if (!m.ar) return newClip('mograph', { dur: m.dur, x: 0, y: 0, w: 1, h: 1, mo })
  const cv = canvasOf(p.canvas ?? '16:9')
  let w = cv.w > cv.h ? m.w : Math.min(0.92, m.w * 1.65)
  let h = (w * cv.w * m.ar) / cv.h
  if (h > 0.8) {
    w *= 0.8 / h
    h = 0.8
  }
  const mid = cv.w <= cv.h && w > 0.55
  return newClip('mograph', { dur: m.dur, w, h, x: mid ? (1 - w) / 2 : Math.min(m.x, 1 - w - 0.03), y: Math.min(m.y, 0.96 - h), mo })
}
export const MOTION_THINGS: Thing[] = MOGRAPHS.map((m) => ({ key: `mo-${m.id}`, name: m.name, hint: m.hint, group: m.group, at: m.ar ? 0.72 : 0.55, make: (_l, p) => moClip(m.id, p) }))

/** The same designs with newsroom words in them, for what is needed every day. */
const ready = (key: string, name: string, kind: GraphicKind, d: Partial<NonNullable<Clip['graphic']>> & { color: Graphic['color'] }, box: Partial<Clip> = {}): Thing => {
  const base = GRAPHIC_THINGS.find((t) => t.key === `graphic-${kind}`)!
  return {
    key: `ready-${key}`,
    name,
    hint: base.name,
    group: 'তৈরি পট্টি',
    at: 0.55,
    make: (l, p) => {
      const c = base.make(l, p)
      return { ...c, ...box, graphic: { ...c.graphic!, ...d } }
    },
  }
}
export const READY_THINGS: Thing[] = [
  ready('dead', 'নিহত', 'counter', { text: 'নিহত', sub: 'জন', value: 5, color: 'red' }),
  ready('hurt', 'আহত', 'counter', { text: 'আহত', sub: 'জন', value: 24, color: 'gold' }),
  ready('price', 'দাম বাড়ল', 'compare', { text: 'গত সপ্তাহ', sub: 'আজ', value: 60, value2: 75, color: 'red' }),
  ready('score', 'খেলার স্কোর', 'compare', { text: 'বাংলাদেশ', sub: 'প্রতিপক্ষ', value: 245, value2: 230, color: 'green' }),
  ready('result', 'ভোটের ফল', 'compare', { text: 'প্রথম প্রার্থী', sub: 'দ্বিতীয় প্রার্থী', value: 52300, value2: 48900, color: 'navy' }),
  ready('update', 'সর্বশেষ আপডেট', 'breaking', { text: 'এখানে নতুন তথ্যটি লিখুন', sub: 'আপডেট', color: 'blue' }),
  ready('notice', 'জরুরি বিজ্ঞপ্তি', 'breaking', { text: 'এখানে বিজ্ঞপ্তির কথা লিখুন', sub: 'জরুরি', color: 'gold' }),
  ready('fact', 'তথ্য যাচাই', 'fact', { text: 'দাবিটি সঠিক নয়। আসল ঘটনা এখানে লিখুন।', sub: 'মিহা যাচাই', color: 'green' }),
  ready('law', 'আইনে যা আছে', 'fact', { text: 'আইনের ধারা ও শাস্তির কথা এখানে লিখুন।', sub: 'আইন কী বলে', color: 'navy' }),
  ready('phone', 'ফোনে যুক্ত', 'handle', { text: 'অতিথির নাম', sub: 'ফোনে যুক্ত আছেন', color: 'blue' }),
  ready('reporter', 'প্রতিবেদক', 'ltbar', { text: 'প্রতিবেদকের নাম', sub: 'মিহা নিউজ', color: 'red' }),
  ready('place', 'জায়গা ও খবর', 'ltduo', { text: 'এক লাইনে খবরটি লিখুন', sub: 'জেলার নাম', color: 'red' }),
]

export const INFO_THINGS: Thing[] = INFO_KINDS.map((k) => ({
  key: `info-${k.id}`,
  name: k.name,
  hint: k.hint,
  group: 'ইনফোগ্রাফিক',
  at: 0.7,
  make: (_l, p) => {
    const box = p.canvas === '16:9' ? { x: 0.08, y: 0.1, w: 0.84, h: 0.8 } : p.canvas === '9:16' ? { x: 0.05, y: 0.24, w: 0.9, h: 0.46 } : { x: 0.05, y: 0.12, w: 0.9, h: 0.74 }
    return newClip('info', { ...box, dur: 7, info: { kind: k.id, title: k.title, rows: k.rows, unit: k.unit, source: '', dark: false, color: INFO_COLORS[0], titleScale: 1, textScale: 1 } })
  },
}))

/** The words already on this project's frame are kept when the design changes. */
export const titleOf = (p: Project) => p.clips.find((c) => c.frame?.title && !c.frame.title.startsWith('এখানে খবরের'))?.frame!.title ?? p.source?.title ?? (/^(নতুন ভিডিও|ভিডিও)( \d+)?$/.test(p.name.trim()) ? '' : p.name.trim())
export const newFrame = (id: FrameId, title: string): NonNullable<Clip['frame']> => ({ id, title: title || 'এখানে খবরের শিরোনাম লিখুন', kicker: '', footer: 'ticker', ticker: '', adText: '', adMedia: '', size: 'auto', top: 1, bottom: 1, motion: 'lively', titleFont: 'sans', date: true, titlePos: 'top', titleScale: 1, badgeMode: 'auto', badge: '', inset: true })
export const newBrand = (d: Partial<NonNullable<Clip['brand']>> = {}): NonNullable<Clip['brand']> => ({ kind: 'logo', corner: 'tr', size: 6, plate: true, anim: 'reveal', every: d.kind === 'watermark' ? DEFAULT_CONFIG.watermark.every : DEFAULT_CONFIG.logo.every, style: 'hop', alpha: DEFAULT_CONFIG.watermark.opacity, site: true, ...d })
export const newAd = (d: Partial<NonNullable<Clip['ad']>> = {}): NonNullable<Clip['ad']> => ({ text: '', sub: '', corner: 'tl', size: DEFAULT_CONFIG.cornerAd.size, plate: true, label: true, show: 'always', every: DEFAULT_CONFIG.cornerAd.every, stay: DEFAULT_CONFIG.cornerAd.stay, swap: DEFAULT_CONFIG.cornerAd.swap, anim: 'flip', accent: DEFAULT_CONFIG.cornerAd.accent, ...d })

export const FRAME_THINGS: Thing[] = FRAMES.map((f) => ({
  key: `frame-${f.id}`,
  name: f.name,
  hint: f.hint,
  group: 'নিউজ ফ্রেম',
  at: 0.5,
  whole: true,
  make: (long, p) => newClip('frame', { dur: Math.max(5, long), frame: newFrame(f.id, titleOf(p)) }),
}))
const LOWER_WORDS: Partial<Record<LowerId, { text: string; sub: string }>> = {
  tag: { text: 'ভিডিও: সংগৃহীত', sub: '' },
  quote: { text: 'বক্তার কথাটি এখানে লিখুন', sub: 'বক্তার নাম' },
  location: { text: 'জায়গার নাম', sub: 'জেলা' },
}
export const LOWER_THINGS: Thing[] = LOWERS.map((l) => ({
  key: `lower-${l.id}`,
  name: l.name,
  hint: l.hint,
  group: 'নাম-পরিচয়',
  at: 0.5,
  make: () => newClip('lower', { dur: 5, lower: { style: l.id, ...(LOWER_WORDS[l.id] ?? { text: 'নাম লিখুন', sub: 'পদবি বা পরিচয়' }), pos: l.id === 'location' ? 'tl' : 'bl', scale: 1 } }),
}))
const LONG = (long: number) => Math.max(5, long)
export const BRAND_THINGS: Thing[] = [
  ...LOGO_STYLES.map((l): Thing => ({ key: l.id === 'reveal' ? 'brand-logo' : `brand-logo-${l.id}`, name: `লোগো: ${l.name}`, hint: l.hint, group: 'কোণার লোগো', at: 0.6, whole: true, make: (long) => newClip('brand', { dur: LONG(long), brand: newBrand({ anim: l.id }) }) })),
  ...WATERMARK_STYLES.map((w): Thing => ({ key: w.id === 'hop' ? 'brand-mark' : `brand-mark-${w.id}`, name: `জলছাপ: ${w.name}`, hint: w.hint, group: 'ওয়াটারমার্ক (ভিডিও চুরি ঠেকায়)', at: 0.6, whole: true, make: (long) => newClip('brand', { dur: LONG(long), brand: newBrand({ kind: 'watermark', style: w.id, plate: false, anim: 'static' }) }) })),
  { key: 'ad-words', name: 'কোণার বিজ্ঞাপন', hint: 'লেখা দিয়ে। ছবি বা ছোট ভিডিও পরে বসানো যায়।', group: 'বিজ্ঞাপন', at: 0.5, whole: true, make: (long) => newClip('ad', { dur: LONG(long), ad: newAd({ text: 'বিজ্ঞাপনদাতার নাম', sub: '০১XXX-XXXXXX' }) }) },
  { key: 'ad-foot', name: 'ফ্রেমের নিচে বিজ্ঞাপন', hint: 'ফ্রেমের নিচের পট্টিতে বিজ্ঞাপনের লেখা বা ব্যানার', group: 'বিজ্ঞাপন', at: 0.5, whole: true, make: (long, p) => newClip('frame', { dur: LONG(long), frame: { ...newFrame(p.clips.find((c) => c.frame)?.frame?.id ?? 'news', titleOf(p)), footer: 'ad-text', adText: 'এখানে বিজ্ঞাপনের কথা লিখুন' } }) },
  { key: 'progress', name: 'সময়ের দাগ', hint: 'ভিডিও কতদূর গেল, নিচের সরু দাগে দেখায়', group: 'আরও', at: 0.6, whole: true, make: (long) => newClip('progress', { dur: LONG(long), progress: { color: 'tri' } }) },
]

const scene = (id: string, name: string, hint: string, group: string): Thing => ({ key: `scene-${id}`, name, hint, group, at: 0.6, make: () => newClip('scene', { dur: sceneDur(id), scene: { id, text: '', sfx: true } }) })
export const SCENE_THINGS: Thing[] = [
  ...INTROS.filter((s) => s.duration).map((s) => scene(s.id, s.name, s.hint, 'ইন্ট্রো')),
  ...OUTROS.filter((s) => s.duration).map((s) => scene(s.id, s.name, s.hint, 'আউট্রো')),
  ...HOUSE_ADS.map((h) => scene(`house-${h.id}`, h.name, h.hint, 'নিজেদের প্রচার')),
]

export const SHAPE_THINGS: Thing[] = [
  ...BASIC_SHAPES.map((s): Thing => ({
    key: `shape-${s.id}`,
    name: s.name,
    group: 'শেপ',
    make: () =>
      newClip('shape', {
        ...(s.id === 'line' ? { x: 0.2, y: 0.5, w: 0.6, h: 0.008 } : s.id === 'gradient' ? { x: 0, y: 0.55, w: 1, h: 0.45 } : { x: 0.35, y: 0.32, w: 0.3, h: 0.36 }),
        animIn: s.id === 'gradient' || s.id === 'line' ? 'none' : 'zoom',
        shape: { kind: s.id, color: s.id === 'gradient' ? '#000000' : '#C8102E', filled: true, label: '', angle: 0 },
      }),
  })),
  ...STICKERS.map((s): Thing => ({
    key: `shape-${s.id}`,
    name: s.name,
    group: 'চিহ্ন',
    at: 0.6,
    make: () => newClip('shape', { x: 0.34, y: 0.3, w: 0.32, h: 0.36, dur: 3, shape: { kind: s.id, color: '#EF4444', filled: false, label: '', angle: 0 } }),
  })),
  { key: 'blur-soft', name: 'ঝাপসা ঢাকা', hint: 'মুখ বা নম্বর প্লেট লুকান', group: 'ঢেকে দিন', make: () => newClip('blur', { x: 0.38, y: 0.25, w: 0.24, h: 0.36, blur: { mode: 'blur' } }) },
  { key: 'blur-pixel', name: 'চৌকো ঝাপসা', hint: 'পিক্সেল করে ঢাকা', group: 'ঢেকে দিন', make: () => newClip('blur', { x: 0.38, y: 0.25, w: 0.24, h: 0.36, blur: { mode: 'pixel' } }) },
]

export const MUSIC_THINGS: Thing[] = MUSIC.map((m) => ({
  key: `music-${m.id}`,
  name: m.name,
  hint: m.hint,
  isNew: m.isNew,
  group: MUSIC_GROUPS.find((g) => g.id === m.group)?.name ?? 'মিউজিক',
  whole: true,
  make: (long) => newClip('music', { dur: Math.max(5, long), music: m.id, vol: 0.35, fadeIn: 0.8, fadeOut: 2 }),
}))
export const SFX_THINGS: Thing[] = SFX.map((s) => ({
  key: `sfx-${s.id}`,
  name: s.name,
  hint: s.hint,
  isNew: s.isNew,
  group: SFX_GROUPS.find((g) => g.id === s.group)?.name ?? 'ইফেক্ট',
  make: () => newClip('sfx', { dur: Math.max(0.3, Math.round(sfxLength(s.id) * 30) / 30), sfx: s.id, vol: 0.8 }),
}))

export const TRANS: { id: TransId; name: string; hint?: string; group: string; isNew?: boolean }[] = [...MIXES.map((t) => ({ ...t, group: 'দুই দৃশ্য মিলিয়ে' })), ...TRANSITIONS.filter((t) => t.id !== 'none').map((t) => ({ ...t, group: 'কাটা ঢেকে দেওয়া' }))]

// ---- ready-made news looks ----

export interface Template {
  id: string
  name: string
  hint: string
  group: string
  frame: FrameId
  music: MusicId
  f?: Partial<NonNullable<Clip['frame']>>
  logo?: Partial<NonNullable<Clip['brand']>>
  mark?: boolean
  progress?: NonNullable<Clip['progress']>['color']
  /** A name plate or a small strip early in the video. */
  extra?: (p: Project) => Clip
  isNew?: boolean
}
const lower = (style: LowerId, text = 'নাম লিখুন', sub = 'পদবি বা পরিচয়') => () => newClip('lower', { start: 2, dur: 5, lower: { style, text, sub, pos: 'bl', scale: 1 } })
// put in by itself, so it carries no made-up number or claim that could slip into a published video
const strip = (key: string) => (p: Project) => {
  const c = READY_THINGS.concat(GRAPHIC_THINGS).find((t) => t.key === key)!.make(10, p)
  const g = c.graphic!
  return { ...c, start: 1.5, graphic: { ...g, value: 0, value2: 0, ...(g.kind === 'fact' ? { text: 'তথ্যটি এখানে লিখুন' } : {}) } }
}
/** Text designs do not look at the project. */
const NO_PROJECT = {} as Project
export const TEMPLATES: Template[] = [
  { id: 'daily', name: 'প্রতিদিনের খবর', hint: 'মিহা নীল ফ্রেম, স্ক্রল, নাম-পরিচয়', group: 'খবর', frame: 'nil', music: 'signature', extra: lower('lt-nil') },
  { id: 'breaking', name: 'ব্রেকিং নিউজ', hint: 'লাল ফ্রেম ও জরুরি সুর', group: 'খবর', frame: 'breaking', music: 'urgent', f: { titleFont: 'display' }, extra: strip('ready-update') },
  { id: 'bulletin', name: 'টিভি বুলেটিন', hint: 'সোনালি স্ল্যাব, চ্যানেলের মতো', group: 'খবর', frame: 'tv', music: 'bulletin', f: { titlePos: 'bottom' }, extra: lower('lt-tv') },
  { id: 'headlines', name: 'এক মিনিটের শিরোনাম', hint: 'তিন রঙের বার, দ্রুত সুর, সময়ের দাগ', group: 'খবর', frame: 'signal', music: 'fastdesk', progress: 'tri', logo: { corner: 'tl' } },
  { id: 'live', name: 'সরাসরি', hint: 'লাইভ ফ্রেম ও ব্যাজ', group: 'খবর', frame: 'live', music: 'pulse', extra: strip('graphic-live') },
  { id: 'reel', name: 'রিল', hint: 'পুরো পর্দার ছবি, নিচে শিরোনাম, দ্রুত বিট', group: 'সোশ্যাল', frame: 'glass', music: 'reel', f: { titlePos: 'bottom', footer: 'none', inset: false, titleFont: 'display' }, progress: 'yellow', mark: true },
  { id: 'explain', name: 'সহজ ব্যাখ্যা', hint: 'কী, কেন, কীভাবে: তথ্য কার্ডসহ', group: 'সোশ্যাল', frame: 'minimal', music: 'explainer', progress: 'blue', extra: strip('graphic-fact') },
  { id: 'talk', name: 'কথার ভিডিও', hint: 'একজনের বক্তব্য বা মতামত', group: 'সোশ্যাল', frame: 'rhythm', music: 'calm', extra: lower('lt-reel') },
  { id: 'interview', name: 'সাক্ষাৎকার', hint: 'বেগুনি-নীল, অতিথির নাম', group: 'বিশেষ', frame: 'interview', music: 'talkshow', f: { motion: 'calm' }, extra: lower('lt-glass', 'অতিথির নাম', 'পরিচয়') },
  { id: 'probe', name: 'অনুসন্ধান', hint: 'গাঢ় নথির গ্রিড, চাপা সুর', group: 'বিশেষ', frame: 'investigation', music: 'probe', mark: true, extra: lower('location', 'জায়গার নাম', 'জেলা') },
  { id: 'special', name: 'বিশেষ প্রতিবেদন', hint: 'কালো-সোনালি, ডকুমেন্টারি আবহ', group: 'বিশেষ', frame: 'gold', music: 'documentary', f: { motion: 'calm' }, extra: lower('lt-gold') },
  { id: 'human', name: 'মানুষের গল্প', hint: 'শান্ত ফ্রেম, আশার সুর', group: 'বিশেষ', frame: 'wave', music: 'hope', f: { motion: 'calm' }, extra: lower('lt-minimal') },
  { id: 'crime', name: 'অপরাধ', hint: 'পুলিশের আলো ও হলুদ টেপ', group: 'বিষয়', frame: 'crime', music: 'mystery', extra: lower('location', 'জায়গার নাম', 'জেলা') },
  { id: 'accident', name: 'দুর্ঘটনা', hint: 'সতর্ক রেখা, হতাহতের সংখ্যা', group: 'বিষয়', frame: 'accident', music: 'tension', extra: strip('ready-hurt') },
  { id: 'court', name: 'আদালত', hint: 'দাঁড়িপাল্লা, মেরুন-সোনালি', group: 'বিষয়', frame: 'court', music: 'analysis', extra: strip('ready-law') },
  { id: 'vote', name: 'নির্বাচন', hint: 'ব্যালট ফ্রেম ও ভোটের ফল', group: 'বিষয়', frame: 'vote', music: 'ballot', extra: strip('ready-result') },
  { id: 'economy', name: 'বাজার ও অর্থনীতি', hint: 'বার-চার্ট, দামের তুলনা', group: 'বিষয়', frame: 'budget', music: 'corporate', extra: strip('ready-price') },
  { id: 'sports', name: 'খেলা', hint: 'স্টেডিয়াম, স্কোর, মাঠের সুর', group: 'বিষয়', frame: 'stadium', music: 'matchday', extra: strip('ready-score') },
  { id: 'weather', name: 'আবহাওয়া', hint: 'আকাশি ফ্রেম, নরম সুর', group: 'বিষয়', frame: 'weather', music: 'monsoon' },
  { id: 'health', name: 'স্বাস্থ্য', hint: 'সাদা-টিল, পরামর্শের জন্য', group: 'বিষয়', frame: 'medical', music: 'nature', extra: lower('lt-minimal', 'চিকিৎসকের নাম', 'বিশেষজ্ঞ') },
  { id: 'campus', name: 'শিক্ষা ও ক্যাম্পাস', hint: 'খাতার রেখা, উজ্জ্বল সুর', group: 'বিষয়', frame: 'education', music: 'upbeat', extra: lower('lt-split') },
  { id: 'world', name: 'আন্তর্জাতিক', hint: 'ঘুরন্ত গ্লোব', group: 'বিষয়', frame: 'world', music: 'signature', extra: lower('location', 'শহরের নাম', 'দেশ') },
  { id: 'showbiz', name: 'বিনোদন', hint: 'রেড কার্পেট', group: 'বিষয়', frame: 'glamour', music: 'showbiz', extra: lower('lt-split') },
  { id: 'village', name: 'গ্রাম ও কৃষি', hint: 'ধানক্ষেত, বাউল সুর', group: 'বিষয়', frame: 'agri', music: 'baul', extra: lower('lt-tri') },
  { id: 'history', name: 'ইতিহাস ও জাতীয় দিবস', hint: 'সবুজ-লাল, আর্কাইভের আবহ', group: 'বিষয়', frame: 'national', music: 'archive', f: { motion: 'calm' } },
  { id: 'mourn', name: 'শোক', hint: 'সংযত ফ্রেম, ধীর সুর', group: 'বিষয়', frame: 'minimal', music: 'condolence', f: { motion: 'calm', footer: 'brand' }, logo: { anim: 'static' }, extra: lower('lt-mourn', 'নাম', 'জন্ম ও মৃত্যুর সাল') },
  // r68
  { id: 'shorts', name: 'ভাইরাল শর্টস', hint: 'পুরো পর্দার ভিডিও, মোটা শিরোনাম, টানটান বিট', group: 'সোশ্যাল', frame: 'glass', music: 'shorts', f: { titlePos: 'top', footer: 'none', inset: false, titleFont: 'display', titleScale: 1.2, date: false }, progress: 'tri', mark: true, isNew: true },
  { id: 'factcheck', name: 'সত্য না গুজব', hint: 'দাবি যাচাইয়ের ভিডিও, তথ্য কার্ডসহ', group: 'সোশ্যাল', frame: 'tech', music: 'crimefile', f: { titleFont: 'display' }, progress: 'blue', extra: strip('ready-fact'), isNew: true },
  { id: 'phoneclip', name: 'দর্শকের পাঠানো ভিডিও', hint: 'মোবাইলে তোলা ফুটেজ, সূত্রের লেখাসহ', group: 'সোশ্যাল', frame: 'signal', music: 'pulse', f: { titlePos: 'bottom', footer: 'brand' }, mark: true, extra: () => ({ ...TEXTS.find((t) => t.key === 'text-credit')!.make(10, NO_PROJECT), start: 1, dur: 8 }), isNew: true },
  { id: 'morning', name: 'সকালের খবর', hint: 'উজ্জ্বল ফ্রেম, ভোরের সুর', group: 'খবর', frame: 'ujjol', music: 'dawn', extra: lower('lt-tri'), isNew: true },
  { id: 'night', name: 'রাতের সারসংক্ষেপ', hint: 'সিনেমার আবহ, দিনের বড় খবর একসাথে', group: 'খবর', frame: 'cinema', music: 'bulletin', f: { motion: 'calm' }, progress: 'white', isNew: true },
  { id: 'market', name: 'বাজারদর', hint: 'দামের তুলনা, হাটের সুর', group: 'বিষয়', frame: 'economy', music: 'marketday', extra: strip('ready-price'), isNew: true },
  { id: 'faith', name: 'ধর্ম ও উৎসব', hint: 'ঈদ, পূজা, ওয়াজ, মেলা', group: 'বিষয়', frame: 'religion', music: 'dawn', f: { motion: 'calm' }, isNew: true },
  { id: 'warn', name: 'দুর্যোগ সতর্কতা', hint: 'ঝড়, বন্যা, নদীর পানি: সতর্ক ফ্রেম', group: 'বিষয়', frame: 'alert', music: 'urgent', f: { titleFont: 'display' }, extra: strip('ready-notice'), isNew: true },
  { id: 'tribute', name: 'শ্রদ্ধা ও স্মরণ', hint: 'জাতীয় দিবস, স্মরণসভা, ধীর পিয়ানো', group: 'বিশেষ', frame: 'national', music: 'tribute', f: { motion: 'calm', footer: 'brand' }, extra: lower('lt-minimal'), isNew: true },
  { id: 'trend', name: 'ট্রেন্ডিং বিনোদন', hint: 'রঙিন ফ্রেম, নাচের তাল', group: 'সোশ্যাল', frame: 'music', music: 'trendy', f: { titleFont: 'display' }, progress: 'yellow', extra: lower('lt-reel'), isNew: true },
]
/** The clips of a template; what the project already has (a logo, music, the title) is respected. */
export function templateClips(t: Template, p: Project): Clip[] {
  const own = p.clips.filter((c) => !c.tpl)
  const main = Math.max(0, ...own.filter((c) => c.type === 'video' || c.type === 'image' || c.type === 'scene').map((c) => c.start + c.dur))
  const long = main || 12
  const tall = p.canvas !== '16:9'
  const old = p.clips.find((c) => c.frame)?.frame
  const words = old ? { kicker: old.kicker, ticker: old.ticker, badge: old.badge, ...(old.footer.startsWith('ad') ? { footer: old.footer, adText: old.adText, adMedia: old.adMedia } : {}) } : {}
  const out = [newClip('frame', { dur: long, frame: { ...newFrame(t.frame, titleOf(p)), ...t.f, ...words } })]
  if (!own.some((c) => c.brand?.kind === 'logo')) out.push(newClip('brand', { dur: long, brand: newBrand(t.logo) }))
  if (t.mark && !own.some((c) => c.brand?.kind === 'watermark')) out.push(newClip('brand', { dur: long, brand: newBrand({ kind: 'watermark', style: 'glide', plate: false, anim: 'static' }) }))
  if (t.progress && !own.some((c) => c.progress)) out.push(newClip('progress', { dur: long, progress: { color: t.progress } }))
  const extra = t.extra?.(p)
  if (extra) {
    const said = p.clips.find((c) => c.tpl && c.lower)?.lower
    if (extra.lower && said && !/^(নাম|অতিথির|জায়গার|চিকিৎসকের|শহরের)/.test(said.text)) extra.lower = { ...extra.lower, text: said.text, sub: said.sub }
    if (extra.graphic && tall && extra.w < 0.8) extra.x = (1 - extra.w) / 2
    if (extra.graphic) {
      // clear of the frame's bands, which lie over it
      const { w, h } = canvasOf(p.canvas)
      const high = (extra.w * w * graphicAspect(extra.graphic.kind)) / h
      const v = videoArea(p, out[0])
      const [top, foot] = [v.y / h + 0.02, (v.y + v.h) / h - 0.02]
      extra.y = Math.max(top, Math.min(extra.y, foot - high))
    }
    out.push({ ...extra, dur: Math.min(extra.dur, Math.max(2, long - extra.start)) })
  }
  if (!own.some((c) => c.type === 'music')) out.push(newClip('music', { dur: long, music: t.music, vol: 0.3, fadeIn: 0.8, fadeOut: 2 }))
  return out.map((c) => ({ ...c, tpl: true }))
}

const nameIn = (list: Thing[], key: string) => list.find((t) => t.key === key)?.name
/** The words on a clip in the timeline. */
export function clipLabel(p: Project, c: Clip): string {
  const first = (s: string | undefined) => (s ?? '').replace(/\*\*/g, '').split('\n')[0].trim()
  switch (c.type) {
    case 'video':
    case 'image':
    case 'audio':
    case 'call':
      return c.call?.title || (p.media.find((m) => m.id === c.media)?.name ?? '')
    case 'text':
      return first(c.text?.text) || tr('লেখা')
    case 'graphic':
      return `${tr(nameIn(GRAPHIC_THINGS, `graphic-${c.graphic?.kind}`) ?? '')}: ${first(c.graphic?.text)}`
    case 'mograph':
      return [tr(moOf(c.mo?.id)?.name ?? ''), first(c.mo?.text)].filter(Boolean).join(': ')
    case 'info':
      return first(c.info?.title) || tr('ইনফোগ্রাফিক')
    case 'lower':
      return first(c.lower?.text) || tr('নাম-পরিচয়')
    case 'frame':
      return `${tr('ফ্রেম')}: ${tr(nameIn(FRAME_THINGS, `frame-${c.frame?.id}`) ?? '')}`
    case 'scene':
      return tr(nameIn(SCENE_THINGS, `scene-${c.scene?.id}`) ?? 'দৃশ্য')
    case 'brand':
      return c.brand?.kind === 'watermark' ? tr('ওয়াটারমার্ক') : tr('লোগো')
    case 'ad':
      return `${tr('বিজ্ঞাপন')}: ${first(c.ad?.text) || p.media.find((m) => m.id === c.media)?.name || ''}`
    case 'progress':
      return tr('সময়ের দাগ')
    case 'subs':
      return tr('সাবটাইটেল ({0} লাইন)', digits(String(c.subs?.items.length ?? 0)))
    case 'bleep':
      return tr('বিপ')
    case 'blur':
      return tr('ঝাপসা ঢাকা')
    case 'shape':
      return tr(nameIn(SHAPE_THINGS, `shape-${c.shape?.kind}`) ?? 'শেপ')
    case 'music':
      return tr(nameIn(MUSIC_THINGS, `music-${c.music}`) ?? 'মিউজিক')
    case 'sfx':
      return tr(nameIn(SFX_THINGS, `sfx-${c.sfx}`) ?? 'শব্দ')
  }
}
export const TYPE_NAME: Record<Clip['type'], string> = { video: 'ভিডিও', image: 'ছবি', text: 'লেখা', shape: 'শেপ', graphic: 'গ্রাফিক্স', mograph: 'মোশন গ্রাফিক্স', info: 'ইনফোগ্রাফিক', lower: 'নাম-পরিচয়', frame: 'নিউজ ফ্রেম', scene: 'দৃশ্য', call: 'কল রেকর্ড', brand: 'লোগো', ad: 'কোণার বিজ্ঞাপন', progress: 'সময়ের দাগ', subs: 'সাবটাইটেল', bleep: 'গালি ঢাকা', blur: 'ঝাপসা ঢাকা', audio: 'শব্দ', music: 'মিউজিক', sfx: 'শব্দ ইফেক্ট' }
