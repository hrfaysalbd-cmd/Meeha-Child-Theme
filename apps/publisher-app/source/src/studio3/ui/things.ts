/** r66 — what the library offers, each as a ready clip with sensible words, size and place. */
import { FRAMES, GRAPHICS, INTROS, LOWER_THIRDS, MUSIC, MUSIC_GROUPS, OUTROS, STICKERS, TRANSITIONS, type TransitionId } from '../../lib/videoEdit/config'
import { HOUSE_ADS } from '../../lib/videoEdit/houseads'
import { SFX, SFX_GROUPS, sfxLength } from '../../lib/videoEdit/sfxlib'
import { BASIC_SHAPES, DEFAULT_TEXT, INFO_COLORS, INFO_KINDS, newClip, sceneDur, type Clip, type MediaItem, type Project, type TextProps } from '../model'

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
}

export type Carried = { thing: Thing } | { media: MediaItem } | { trans: TransitionId }
/** What is being dragged from the library (a browser hides the data until it is dropped). */
export const carry: { now: Carried | null } = { now: null }
export const CARRY = 'application/x-meeha-studio'

const text = (key: string, name: string, words: string, t: Partial<TextProps>, box: Partial<Clip>): Thing => ({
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

export const INFO_THINGS: Thing[] = INFO_KINDS.map((k) => ({
  key: `info-${k.id}`,
  name: k.name,
  hint: k.hint,
  group: 'ইনফোগ্রাফিক',
  at: 0.7,
  make: (_l, p) => {
    const box = p.canvas === '16:9' ? { x: 0.08, y: 0.1, w: 0.84, h: 0.8 } : p.canvas === '9:16' ? { x: 0.05, y: 0.24, w: 0.9, h: 0.46 } : { x: 0.05, y: 0.12, w: 0.9, h: 0.74 }
    return newClip('info', { ...box, dur: 7, info: { kind: k.id, title: k.title, rows: k.rows, unit: k.unit, source: '', dark: false, color: INFO_COLORS[0] } })
  },
}))

export const FRAME_THINGS: Thing[] = FRAMES.map((f) => ({
  key: `frame-${f.id}`,
  name: f.name,
  hint: f.hint,
  group: 'নিউজ ফ্রেম',
  at: 0.5,
  whole: true,
  make: (long) => newClip('frame', { dur: Math.max(5, long), frame: { id: f.id, title: 'এখানে খবরের শিরোনাম লিখুন', kicker: '', footer: 'ticker', ticker: '', adText: '', date: true, titlePos: 'top', titleScale: 1, badgeMode: 'auto', badge: '', inset: true } }),
}))
export const LOWER_THINGS: Thing[] = LOWER_THIRDS.map((l) => ({
  key: `lower-${l.id}`,
  name: l.name,
  hint: l.hint,
  group: 'নাম-পরিচয়',
  at: 0.5,
  make: () => newClip('lower', { dur: 5, lower: { style: l.id, text: 'নাম লিখুন', sub: 'পদবি বা পরিচয়', pos: 'bl' } }),
}))
export const BRAND_THINGS: Thing[] = [
  { key: 'brand-logo', name: 'কোণার লোগো', hint: 'পুরো ভিডিওতে থাকে', group: 'লোগো', at: 0.6, whole: true, make: (long) => newClip('brand', { dur: Math.max(5, long), brand: { kind: 'logo', corner: 'tr', size: 6, plate: true, anim: 'reveal' } }) },
  { key: 'brand-mark', name: 'চলমান জলছাপ', hint: 'হালকা লোগো ঘুরে বেড়ায়, চুরি ঠেকায়', group: 'লোগো', at: 0.6, whole: true, make: (long) => newClip('brand', { dur: Math.max(5, long), brand: { kind: 'watermark', corner: 'tr', size: 6, plate: false, anim: 'static' } }) },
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
  group: MUSIC_GROUPS.find((g) => g.id === m.group)?.name ?? 'মিউজিক',
  whole: true,
  make: (long) => newClip('music', { dur: Math.max(5, long), music: m.id, vol: 0.35, fadeIn: 0.8, fadeOut: 2 }),
}))
export const SFX_THINGS: Thing[] = SFX.map((s) => ({
  key: `sfx-${s.id}`,
  name: s.name,
  hint: s.hint,
  group: SFX_GROUPS.find((g) => g.id === s.group)?.name ?? 'ইফেক্ট',
  make: () => newClip('sfx', { dur: Math.max(0.3, Math.round(sfxLength(s.id) * 30) / 30), sfx: s.id, vol: 0.8 }),
}))

export const TRANS = TRANSITIONS.filter((t) => t.id !== 'none')

const nameIn = (list: Thing[], key: string) => list.find((t) => t.key === key)?.name
/** The words on a clip in the timeline. */
export function clipLabel(p: Project, c: Clip): string {
  const first = (s: string | undefined) => (s ?? '').replace(/\*\*/g, '').split('\n')[0].trim()
  switch (c.type) {
    case 'video':
    case 'image':
    case 'audio':
      return p.media.find((m) => m.id === c.media)?.name ?? ''
    case 'text':
      return first(c.text?.text) || 'লেখা'
    case 'graphic':
      return `${nameIn(GRAPHIC_THINGS, `graphic-${c.graphic?.kind}`)}: ${first(c.graphic?.text)}`
    case 'info':
      return first(c.info?.title) || 'ইনফোগ্রাফিক'
    case 'lower':
      return first(c.lower?.text) || 'নাম-পরিচয়'
    case 'frame':
      return `ফ্রেম: ${nameIn(FRAME_THINGS, `frame-${c.frame?.id}`) ?? ''}`
    case 'scene':
      return nameIn(SCENE_THINGS, `scene-${c.scene?.id}`) ?? 'দৃশ্য'
    case 'brand':
      return c.brand?.kind === 'watermark' ? 'জলছাপ' : 'লোগো'
    case 'blur':
      return 'ঝাপসা ঢাকা'
    case 'shape':
      return nameIn(SHAPE_THINGS, `shape-${c.shape?.kind}`) ?? 'শেপ'
    case 'music':
      return nameIn(MUSIC_THINGS, `music-${c.music}`) ?? 'মিউজিক'
    case 'sfx':
      return nameIn(SFX_THINGS, `sfx-${c.sfx}`) ?? 'শব্দ'
  }
}
export const TYPE_NAME: Record<Clip['type'], string> = { video: 'ভিডিও', image: 'ছবি', text: 'লেখা', shape: 'শেপ', graphic: 'গ্রাফিক্স', info: 'ইনফোগ্রাফিক', lower: 'নাম-পরিচয়', frame: 'নিউজ ফ্রেম', scene: 'দৃশ্য', brand: 'লোগো', blur: 'ঝাপসা ঢাকা', audio: 'শব্দ', music: 'মিউজিক', sfx: 'শব্দ ইফেক্ট' }
