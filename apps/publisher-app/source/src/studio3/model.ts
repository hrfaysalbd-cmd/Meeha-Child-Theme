/**
 * r66 — "ভিডিও স্টুডিও" (the full-page studio): the project model.
 *
 * A project is plain JSON (`project.json` in the user's own folder): which files it uses, the
 * tracks, and the clips on them. No media is inside it, so it stays a few KB, saves in an instant
 * and can be kept on the server as a backup. Everything here is pure: each edit returns a new
 * project, which is what undo / redo keeps.
 *
 * Positions and sizes are fractions of the canvas, so one project works at 720p and 1080p.
 */
import { readCall, readTalk, type CallData, type CallTalk } from './call/data'
import { moOf, type MoData } from './motion'
import { normalizeSubLook, type SubLook } from './subs'
import type { BleepSound, FrameId, FrameSize, Graphic, GraphicKind, IntroId, LogoStyle, LookFilter, LowerThirdId, MusicId, OutroId, StickerKind, SubLine, ThumbDesign, TransitionId, WatermarkStyle } from '../lib/videoEdit/config'
import { AD_IN_CARD, AD_OUT_CARD, BLEEP_SOUNDS, CAPTION_STYLES, DEFAULT_CONFIG, FRAME_SIZES, FRAMES, GRAPHICS, INTROS, LOGO_STYLES, LOOK_FILTERS, LOWER_THIRDS, MUSIC, normalizeConfig, OUTROS, STICKERS, TRANSITIONS, WATERMARK_STYLES } from '../lib/videoEdit/config'
import { SFX_IDS, sfxLength, type SfxId } from '../lib/videoEdit/sfxlib'
import { HOUSE_ADS, houseAdDur } from '../lib/videoEdit/houseads'

export const FPS = 30
export const MIN_CLIP = 0.2

export type CanvasId = '16:9' | '9:16' | '1:1' | '4:5'
export const CANVASES: { id: CanvasId; w: number; h: number; name: string; hint: string }[] = [
  { id: '16:9', w: 1920, h: 1080, name: '১৬:৯', hint: 'ইউটিউব, ওয়েবসাইট, টিভি' },
  { id: '9:16', w: 1080, h: 1920, name: '৯:১৬', hint: 'রিল, শর্টস, স্টোরি' },
  { id: '1:1', w: 1080, h: 1080, name: '১:১', hint: 'ফেসবুক, ইনস্টাগ্রাম' },
  { id: '4:5', w: 1080, h: 1350, name: '৪:৫', hint: 'ফেসবুক ফিড' },
]
export const canvasOf = (id: CanvasId) => CANVASES.find((c) => c.id === id) ?? CANVASES[0]

export type MediaKind = 'video' | 'image' | 'audio'

/** One file of the project. `path` is inside the project's folder ("media/abc.mp4"). */
export interface MediaItem {
  id: string
  kind: MediaKind
  name: string
  path: string
  size: number
  /** Seconds (0 for a picture). */
  duration: number
  w: number
  h: number
  hasAudio: boolean
  /** A small copy for editing ("cache/abc.mp4"); the render always uses the original. */
  proxy?: string
  /** Where it came from, for files of a correspondent's video news. */
  origin?: { videoId: number; attachmentId: number; hd: boolean; clip: number }
  /** r68: its number in the publisher's gallery, so it can be fetched again. */
  lib?: number
  /** r71: a recorded call — how loud it is and who speaks when. */
  talk?: CallTalk
}

export interface Track {
  id: string
  kind: 'visual' | 'audio'
  name: string
  hidden: boolean
  muted: boolean
  locked: boolean
  /** The main track: clips stay joined end to end, dragging reorders them. */
  magnet: boolean
}

export type ClipType = 'video' | 'image' | 'text' | 'shape' | 'graphic' | 'mograph' | 'info' | 'lower' | 'frame' | 'scene' | 'call' | 'brand' | 'ad' | 'progress' | 'subs' | 'blur' | 'audio' | 'music' | 'sfx' | 'bleep'

export type AnimId = 'none' | 'fade' | 'left' | 'right' | 'up' | 'down' | 'zoom' | 'pop' | 'wipe' | 'blur' | 'type' | 'words'
export const ANIMS: { id: AnimId; name: string; textOnly?: boolean }[] = [
  { id: 'none', name: 'কিছু না' },
  { id: 'fade', name: 'ফুটে ওঠা' },
  { id: 'up', name: 'নিচ থেকে' },
  { id: 'down', name: 'ওপর থেকে' },
  { id: 'left', name: 'বাঁ থেকে' },
  { id: 'right', name: 'ডান থেকে' },
  { id: 'zoom', name: 'জুম' },
  { id: 'pop', name: 'লাফিয়ে' },
  { id: 'wipe', name: 'মুছে আসা' },
  { id: 'blur', name: 'ঝাপসা থেকে' },
  { id: 'type', name: 'টাইপ হওয়া', textOnly: true },
  { id: 'words', name: 'শব্দে শব্দে', textOnly: true },
]

/** How a picture moves while it is on screen ("ছবি থেকে ভিডিও"). */
export type MotionId = 'whole' | 'whole-out' | 'float' | 'still' | 'zoom-in' | 'zoom-out' | 'pan-left' | 'pan-right' | 'pan-up' | 'pan-down' | 'drift' | 'custom' | 'parts' | 'tiles'
export const MOTIONS: { id: MotionId; name: string; hint: string; keeps?: boolean }[] = [
  { id: 'whole', name: 'এগিয়ে আসা', hint: 'পুরো ছবি ধীরে বড় হয়, কোনো পাশ কাটে না', keeps: true },
  { id: 'whole-out', name: 'পিছিয়ে যাওয়া', hint: 'পুরো ছবি ধীরে ছোট হয়, কোনো পাশ কাটে না', keeps: true },
  { id: 'float', name: 'ভেসে থাকা', hint: 'পুরো ছবি আস্তে এপাশ-ওপাশ ভাসে, কোনো পাশ কাটে না', keeps: true },
  { id: 'still', name: 'স্থির', hint: 'ছবি নড়বে না', keeps: true },
  { id: 'zoom-in', name: 'ধীরে কাছে', hint: 'ছবির মাঝে আস্তে জুম' },
  { id: 'zoom-out', name: 'ধীরে দূরে', hint: 'কাছ থেকে পুরো ছবি' },
  { id: 'pan-left', name: 'বাঁ থেকে ডানে', hint: 'ক্যামেরা ডানে যায়' },
  { id: 'pan-right', name: 'ডান থেকে বাঁয়ে', hint: 'ক্যামেরা বাঁয়ে যায়' },
  { id: 'pan-up', name: 'ওপর থেকে নিচে', hint: 'লম্বা ছবি, পেপার কাটিং পড়া' },
  { id: 'pan-down', name: 'নিচ থেকে ওপরে', hint: 'উঁচু ভবন, মিছিল' },
  { id: 'drift', name: 'কোনাকুনি ভাসা', hint: 'জুমের সাথে হালকা সরে' },
  { id: 'custom', name: 'নিজে ঠিক করুন', hint: 'শুরুর আর শেষের জায়গা দেখিয়ে দিন' },
  { id: 'parts', name: 'অংশ ধরে দেখানো', hint: 'ছবিতে জায়গা দেখিয়ে দিন, ক্যামেরা একে একে যাবে' },
  { id: 'tiles', name: 'টুকরো টুকরো রিভিল', hint: 'ছবি ভাগে ভাগে ফুটে ওঠে' },
]

/** A view of the picture: its centre (0..1 of the picture) and zoom (1 = the whole fitted picture). */
export interface View {
  x: number
  y: number
  z: number
}

export interface Look {
  filter: LookFilter
  brightness: number
  contrast: number
  saturation: number
  /** r71: −1 cool … 1 warm. */
  warmth: number
  /** r71: brings out the dark parts, the bright ones stay. */
  lift: number
  /** r71: darker towards the corners. */
  vignette: number
}

export interface TextProps {
  text: string
  font: 'sans' | 'display'
  bold: boolean
  /** Font size as a fraction of the canvas's shorter side. */
  size: number
  color: string
  /** Colour of the **marked** words. */
  accent: string
  align: 'left' | 'center' | 'right'
  bg: string
  bgOn: boolean
  /** Background per line (a caption look) or one plate behind all lines. */
  bgPerLine: boolean
  radius: number
  stroke: string
  strokeW: number
  shadow: boolean
  lineH: number
}

export type ShapeKind = 'rect' | 'ellipse' | 'triangle' | 'line' | 'gradient' | StickerKind
export const BASIC_SHAPES: { id: ShapeKind; name: string }[] = [
  { id: 'rect', name: 'আয়তক্ষেত্র' },
  { id: 'ellipse', name: 'গোল' },
  { id: 'triangle', name: 'ত্রিভুজ' },
  { id: 'line', name: 'রেখা' },
  { id: 'gradient', name: 'ছায়া পট্টি' },
]
export const SHAPES: { id: ShapeKind; name: string; marker: boolean }[] = [
  ...BASIC_SHAPES.map((s) => ({ ...s, marker: false })),
  ...STICKERS.map((s) => ({ id: s.id as ShapeKind, name: s.name, marker: true })),
]

export type InfoKind = 'bars' | 'columns' | 'line' | 'donut' | 'stats' | 'steps' | 'list' | 'table' | 'ring' | 'people' | 'versus' | 'rank'

/** r67 — transitions that show both clips at once (the older ones cover the cut). */
export type MixId = 'x-fade' | 'x-blur' | 'x-zoom' | 'x-left' | 'x-up' | 'x-wipe' | 'x-black' | 'x-white' | 'x-right' | 'x-down' | 'x-circle' | 'x-blinds' | 'x-diagonal' | 'x-spin' | 'x-glitch'
export type TransId = TransitionId | MixId
export const MIXES: { id: MixId; name: string; hint: string; isNew?: boolean }[] = [
  { id: 'x-fade', name: 'ক্রসফেড', hint: 'এক ছবি গলে আরেক ছবি হয়' },
  { id: 'x-blur', name: 'ঝাপসা মিলন', hint: 'ঝাপসা হয়ে পরের দৃশ্যে' },
  { id: 'x-zoom', name: 'জুম করে ঢোকা', hint: 'কাছে গিয়ে পরের দৃশ্যে' },
  { id: 'x-left', name: 'পাশে ঠেলা', hint: 'পরের দৃশ্য আগেরটিকে বাঁয়ে ঠেলে দেয়' },
  { id: 'x-up', name: 'ওপরে ঠেলা', hint: 'রিলের মতো নিচ থেকে ওঠে' },
  { id: 'x-wipe', name: 'মুছে দেখানো', hint: 'আলোর দাগ টেনে পরের দৃশ্য' },
  { id: 'x-black', name: 'কালোয় মিলিয়ে', hint: 'সময় বা জায়গা বদলালে' },
  { id: 'x-white', name: 'সাদায় মিলিয়ে', hint: 'স্মৃতি বা পুরোনো দৃশ্যে' },
  // r68
  { id: 'x-diagonal', name: 'তিন রঙের কোণাকুনি', hint: 'লাল-হলুদ-সবুজ দাগ টেনে পরের দৃশ্য', isNew: true },
  { id: 'x-circle', name: 'গোল হয়ে খোলা', hint: 'মাঝ থেকে বৃত্ত বড় হয়', isNew: true },
  { id: 'x-blinds', name: 'জানালার খড়খড়ি', hint: 'ফালি ফালি হয়ে বদলায়', isNew: true },
  { id: 'x-spin', name: 'ঘুরে যাওয়া', hint: 'ক্যামেরা ঘুরে পরের দৃশ্যে, রিলের জন্য', isNew: true },
  { id: 'x-glitch', name: 'সিগন্যাল কাটা', hint: 'ছবি ছিঁড়ে যায়: অপরাধ, প্রযুক্তি, ফাঁস', isNew: true },
  { id: 'x-right', name: 'ডানে ঠেলা', hint: 'আগের কথায় ফেরা, উল্টো দিকে ঠেলা', isNew: true },
  { id: 'x-down', name: 'নিচে ঠেলা', hint: 'পরের দৃশ্য ওপর থেকে নামে', isNew: true },
]
export const ALL_TRANS: { id: TransId; name: string; hint?: string }[] = [TRANSITIONS.find((t) => t.id === 'none')!, ...MIXES, ...TRANSITIONS.filter((t) => t.id !== 'none')]
export const isMix = (id: TransId): id is MixId => id.startsWith('x-')

export type Level = 'off' | 'low' | 'medium' | 'high'
export const LEVELS: { id: Level; name: string }[] = [
  { id: 'off', name: 'বন্ধ' },
  { id: 'low', name: 'কম' },
  { id: 'medium', name: 'মাঝারি' },
  { id: 'high', name: 'বেশি' },
]

export interface Clip {
  id: string
  type: ClipType
  track: string
  /** Output seconds. */
  start: number
  dur: number
  /** Fractions of the canvas: top-left corner and size, turned by `rot` degrees round the middle. */
  x: number
  y: number
  w: number
  h: number
  rot: number
  opacity: number
  animIn: AnimId
  animInDur: number
  animOut: AnimId
  animOutDur: number
  /** A cover transition at the start of the clip (over the whole picture). */
  trans: TransId
  transDur: number

  // ---- video / image / audio ----
  media?: string
  /** Source second where the clip begins. */
  in: number
  speed: number
  vol: number
  fadeIn: number
  fadeOut: number
  fit: 'cover' | 'contain' | 'blur'
  zoom: number
  panX: number
  panY: number
  flip: boolean
  /** Quarter turns, for footage filmed sideways. */
  turn: 0 | 90 | 180 | 270
  /** Where the subject is over the source's time, so a wide video follows it on a tall canvas. */
  follow?: { step: number; xs: number[]; ys: number[] }
  radius: number
  border: number
  borderColor: string
  shadow: boolean
  look: Look
  motion: MotionId
  from: View
  to: View
  parts: View[]
  /** Which share of the movement this clip plays: a clip cut in two carries on where it was. */
  span: [number, number]

  // ---- drawn things ----
  text?: TextProps
  shape?: { kind: ShapeKind; color: string; filled: boolean; label: string; angle: number }
  graphic?: { kind: GraphicKind; text: string; sub: string; value: number; value2: number; color: Graphic['color'] }
  /** r71: a design of the motion graphics library. */
  mo?: MoData
  /** r71: a recorded call (`media`) with the two people's pictures. */
  call?: CallData
  info?: { kind: InfoKind; title: string; rows: string; unit: string; source: string; dark: boolean; color: string; titleScale: number; textScale: number }
  lower?: { style: LowerId; text: string; sub: string; pos: 'bl' | 'br' | 'tl' | 'tr' | 'bc'; scale: number }
  frame?: { id: FrameId; title: string; kicker: string; footer: 'ticker' | 'brand' | 'ad-text' | 'ad-image' | 'none'; ticker: string; adText: string; adMedia: string; size: FrameSize; top: number; bottom: number; motion: 'lively' | 'calm'; titleFont: 'sans' | 'display'; date: boolean; titlePos: 'top' | 'bottom'; titleScale: number; badgeMode: 'auto' | 'custom' | 'off'; badge: string; inset: boolean }
  scene?: { id: string; text: string; sfx: boolean }
  brand?: { kind: 'logo' | 'watermark'; corner: Corner; size: number; plate: boolean; anim: LogoStyle; every: number; style: WatermarkStyle; alpha: number; site: boolean }
  /** A client's small ad in a corner: a picture or a short clip (`media`), words, or both taking turns. */
  ad?: { text: string; sub: string; corner: Corner; size: number; plate: boolean; label: boolean; show: 'always' | 'cycle'; every: number; stay: number; swap: number; anim: 'flip' | 'roll' | 'fade'; accent: string }
  progress?: { color: 'red' | 'yellow' | 'blue' | 'white' | 'tri' }
  /** Subtitles; times are counted from the start of the clip. */
  subs?: SubLook & { items: SubLine[] }
  /** Covers a bad word: speech goes down and this sounds instead. */
  bleep?: { sound: BleepSound }
  blur?: { mode: 'blur' | 'pixel' }
  music?: MusicId
  sfx?: SfxId
  /** Music: goes down while someone speaks. */
  duck: boolean
  /** Speech: low hum cut, voice brought forward. */
  clean: 'off' | 'clear' | 'strong'
  /** Background noise taken down. */
  denoise: Level
  /** Music under the speech taken down. */
  unmusic: Level
  /** Placed by a news template: the next template takes its place. */
  tpl?: boolean
  /** r68: placed by a preset at a distance from the video's end; it keeps that distance. */
  tail?: boolean
}

export type Corner = 'tr' | 'tl' | 'br' | 'bl'
export type LowerId = LowerThirdId | (typeof CAPTION_STYLES)[number]['id']
export const LOWERS: { id: LowerId; name: string; hint: string }[] = [...LOWER_THIRDS, ...CAPTION_STYLES.filter((c) => c.id !== 'subtitle')]

/** The thumbnail made in the studio. */
export interface ThumbPlan extends Omit<ThumbDesign, 'on' | 'at' | 'face'> {
  /** Project second of the picture; null = the studio picks one. */
  at: number | null
  /** A picture of the project instead of a moment of the video. */
  image: string
  face: string
}

/** r68 — what a preset sets for clips that are still to come. */
export interface Defaults {
  vol: number
  clean: Clip['clean']
  denoise: Level
  unmusic: Level
  fit: Clip['fit']
  trans: TransId
  /** r76: design, size, colours, place and movement of the subtitles. */
  subLook: SubLook
}

export interface NewsRef {
  id: number
  title: string
  url: string
  summary: string
  tags: string[]
}
export interface ShareText {
  title: string
  body: string
  tags: string
}

export interface Project {
  v: 1
  id: string
  name: string
  created: number
  updated: number
  canvas: CanvasId
  bg: string
  media: MediaItem[]
  /** Top row first; a track covers the ones under it. */
  tracks: Track[]
  clips: Clip[]
  loudness: 'off' | '-14' | '-16'
  /** The video news this project was opened from. */
  source?: { videoId: number; title: string }
  /** r76: the news this video tells, for its description, links and hashtags. */
  news?: NewsRef[]
  /** r76: words for the post, once the user has changed them. */
  share?: Partial<ShareText>
  thumb?: ThumbPlan
  defaults?: Partial<Defaults>
}

export const uid = () => Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4)
const r3 = (n: number) => Math.round(n * 1000) / 1000
/** Clip edges sit on whole frames. */
export const snapFrame = (t: number) => Math.round(t * FPS) / FPS

export const DEFAULT_LOOK3: Look = { filter: 'none', brightness: 1, contrast: 1, saturation: 1, warmth: 0, lift: 0, vignette: 0 }

export const DEFAULT_TEXT: TextProps = {
  text: 'এখানে লিখুন',
  font: 'sans',
  bold: true,
  size: 0.07,
  color: '#FFFFFF',
  accent: '#FFC20E',
  align: 'center',
  bg: '#0B2746',
  bgOn: false,
  bgPerLine: false,
  radius: 0.2,
  stroke: '#000000',
  strokeW: 0,
  shadow: true,
  lineH: 1.28,
}

export function newClip(type: ClipType, patch: Partial<Clip> = {}): Clip {
  return {
    id: uid(),
    type,
    track: '',
    start: 0,
    dur: 5,
    x: 0,
    y: 0,
    w: 1,
    h: 1,
    rot: 0,
    opacity: 1,
    animIn: 'none',
    animInDur: 0.5,
    animOut: 'none',
    animOutDur: 0.4,
    trans: 'none',
    transDur: 0.6,
    in: 0,
    speed: 1,
    vol: 1,
    fadeIn: 0,
    fadeOut: 0,
    fit: 'blur',
    zoom: 1,
    panX: 0,
    panY: 0,
    flip: false,
    turn: 0,
    radius: 0,
    border: 0,
    borderColor: '#FFFFFF',
    shadow: false,
    look: { ...DEFAULT_LOOK3 },
    motion: 'still',
    from: { x: 0.5, y: 0.5, z: 1 },
    to: { x: 0.5, y: 0.5, z: 1.3 },
    parts: [],
    span: [0, 1],
    duck: true,
    clean: 'off',
    denoise: 'off',
    unmusic: 'off',
    ...patch,
  }
}

const newTrack = (kind: Track['kind'], name: string, magnet = false): Track => ({ id: uid(), kind, name, hidden: false, muted: false, locked: false, magnet })

export function newProject(name: string, canvas: CanvasId = '16:9'): Project {
  return {
    v: 1,
    id: uid(),
    name: name.trim() || 'নতুন ভিডিও',
    created: Date.now(),
    updated: Date.now(),
    canvas,
    bg: '#000000',
    media: [],
    tracks: [newTrack('visual', 'লেখা ও গ্রাফিক্স'), newTrack('visual', 'ওপরের ছবি'), newTrack('visual', 'মূল ভিডিও', true), newTrack('audio', 'ভয়েস ও শব্দ'), newTrack('audio', 'মিউজিক')],
    clips: [],
    loudness: '-14',
  }
}

/** Clips that play a stretch of a file: their beginning lies somewhere in it. */
export const hasSource = (c: Clip) => c.type === 'video' || c.type === 'audio' || c.type === 'call'
export const clipEnd = (c: Clip) => c.start + c.dur
export const projectEnd = (p: Project) => p.clips.reduce((m, c) => Math.max(m, clipEnd(c)), 0)
export const isAudioType = (t: ClipType) => t === 'audio' || t === 'music' || t === 'sfx' || t === 'bleep'
export const trackKindFor = (t: ClipType): Track['kind'] => (isAudioType(t) ? 'audio' : 'visual')
/** Things with a box on the canvas that can be dragged and resized. */
/** The same edit on another canvas. A picture placed by hand keeps its own shape there: its box is measured in shares of the canvas, so it would otherwise be squeezed and its sides cut off. */
export function onCanvas(p: Project, id: CanvasId): Project {
  const [a, b] = [canvasOf(p.canvas), canvasOf(id)]
  if (a.w * b.h === a.h * b.w) return { ...p, canvas: id }
  return {
    ...p,
    canvas: id,
    clips: p.clips.map((c) => {
      if (c.w >= 0.99 && c.h >= 0.99) return c
      const now = (c.w * a.w) / (c.h * a.h)
      const drawn = c.type === 'mograph' && !!moOf(c.mo?.id)?.ar
      const m = c.type === 'video' || c.type === 'image' ? mediaOf(p, c) : undefined
      if (!drawn && (!m?.w || !m.h)) return c
      const own = drawn ? now : c.turn % 180 ? m!.h / m!.w : m!.w / m!.h
      // a part of a split screen, or a box cropped on purpose, follows the canvas
      if (Math.abs(now / own - 1) > 0.04) return c
      // words have to stay readable on a narrow canvas
      let w = drawn ? (a.w > a.h && b.w <= b.h ? Math.min(0.92, c.w * 1.6) : a.w <= a.h && b.w > b.h ? c.w / 1.6 : c.w) : c.w
      let h = (w * b.w) / own / b.h
      if (h > 0.9) {
        w *= 0.9 / h
        h = 0.9
      }
      const at = (from: number, was: number, now: number) => Math.min(Math.max(from + (was - now) / 2, Math.min(0, from)), Math.max(1 - now, from))
      return { ...c, w, h, x: at(c.x, c.w, w), y: at(c.y, c.h, h) }
    }),
  }
}

export const hasBox = (c: Clip) => ['video', 'image', 'text', 'shape', 'graphic', 'mograph', 'info', 'blur'].includes(c.type)
/** Every file a clip needs (a frame can carry an advertiser's banner). */
export const filesOf = (c: Clip) => [c.media, c.frame?.footer === 'ad-image' ? c.frame.adMedia : '', c.call?.a.photo, c.call?.b.photo].filter((x): x is string => !!x)
export const mediaOf = (p: Project, c: Clip) => (c.media ? p.media.find((m) => m.id === c.media) : undefined)
export const mainTrack = (p: Project) => p.tracks.find((t) => t.magnet) ?? [...p.tracks].reverse().find((t) => t.kind === 'visual')!
export const onTrack = (p: Project, id: string) => p.clips.filter((c) => c.track === id).sort((a, b) => a.start - b.start)

/** The longest the clip may be (its file's end), Infinity for pictures and drawn things. */
export function maxDur(p: Project, c: Clip): number {
  const m = mediaOf(p, c)
  if (!m || (c.type !== 'video' && c.type !== 'audio') || !m.duration) return Infinity
  return Math.max(MIN_CLIP, (m.duration - c.in) / c.speed)
}

/** Magnetic tracks: clips joined end to end, in the order of their start. */
export function pack(p: Project): Project {
  let changed = false
  const next = new Map<string, number>()
  for (const t of p.tracks) {
    if (!t.magnet) continue
    let at = 0
    for (const c of onTrack(p, t.id)) {
      if (Math.abs(c.start - at) > 1e-6) {
        next.set(c.id, at)
        changed = true
      }
      at = snapFrame(at + c.dur)
    }
  }
  if (!changed) return p
  return { ...p, clips: p.clips.map((c) => (next.has(c.id) ? { ...c, start: next.get(c.id)! } : c)) }
}

/** The free place on a track nearest to `start` for something `dur` long (ignoring `skip`). */
export function freeSlot(p: Project, trackId: string, start: number, dur: number, skip: Set<string>): number {
  const others = onTrack(p, trackId).filter((c) => !skip.has(c.id))
  const want = Math.max(0, start)
  let best = -1
  let bestGap = Infinity
  let from = 0
  const consider = (a: number, b: number) => {
    if (b - a < dur - 1e-6) return
    const s = Math.min(Math.max(want, a), b - dur)
    if (Math.abs(s - want) < bestGap) {
      bestGap = Math.abs(s - want)
      best = s
    }
  }
  for (const c of others) {
    consider(from, c.start)
    from = Math.max(from, clipEnd(c))
  }
  consider(from, Infinity)
  return snapFrame(best < 0 ? from : best)
}

const isFree = (p: Project, trackId: string, start: number, dur: number, skip: Set<string>) =>
  !p.clips.some((c) => c.track === trackId && !skip.has(c.id) && start < clipEnd(c) - 1e-4 && start + dur > c.start + 1e-4)

/** Drops a new clip in: on `trackId` when given, else on the first fitting free track (a new one if all are busy). */
export function insertClip(p: Project, clip: Clip, trackId: string | null, start: number): Project {
  const kind = trackKindFor(clip.type)
  const asked = trackId ? p.tracks.find((t) => t.id === trackId && t.kind === kind && !t.locked) : undefined
  if (asked) {
    // a magnetic track takes it at the nearest join; pack() closes the row up
    if (asked.magnet) return pack({ ...p, clips: [...p.clips, { ...clip, track: asked.id, start: magnetStart(p, asked.id, start, new Set()) }] })
    return { ...p, clips: [...p.clips, { ...clip, track: asked.id, start: freeSlot(p, asked.id, start, clip.dur, new Set()) }] }
  }
  const rows = p.tracks.filter((t) => t.kind === kind && !t.magnet && !t.locked)
  // text and graphics go to the top rows; pictures over the video just above the main one
  const order = clip.type === 'image' || clip.type === 'video' || clip.type === 'music' ? [...rows].reverse() : rows
  const at = snapFrame(Math.max(0, start))
  const free = order.find((t) => isFree(p, t.id, at, clip.dur, new Set()))
  if (free) return { ...p, clips: [...p.clips, { ...clip, track: free.id, start: at }] }
  const t = newTrack(kind, kind === 'audio' ? 'শব্দ' : 'লেয়ার')
  const tracks = kind === 'audio' ? [...p.tracks, t] : [t, ...p.tracks]
  return { ...p, tracks, clips: [...p.clips, { ...clip, track: t.id, start: at }] }
}

/** Where a clip dropped at `start` belongs in a magnetic row: just before the clip whose middle is after it. */
function magnetStart(p: Project, trackId: string, start: number, skip: Set<string>): number {
  const row = onTrack(p, trackId).filter((c) => !skip.has(c.id))
  const next = row.find((c) => start < c.start + c.dur / 2)
  if (!next) return row.length ? clipEnd(row[row.length - 1]) + 1 : 0
  return next.start - 1e-4
}

/** Moves clips by `dt`, and the grabbed one's row to `trackId`. */
export function moveClips(p: Project, ids: string[], grabbed: string, dt: number, trackId: string | null): Project {
  const set = new Set(ids)
  const g = p.clips.find((c) => c.id === grabbed)
  if (!g) return p
  const target = trackId ? p.tracks.find((t) => t.id === trackId) : undefined
  const okTarget = target && target.kind === trackKindFor(g.type) && !target.locked ? target : p.tracks.find((t) => t.id === g.track)!
  if (ids.length === 1) {
    const want = Math.max(0, g.start + dt)
    if (okTarget.magnet) {
      const edge = g.track === okTarget.id ? (dt >= 0 ? want + g.dur : want) : want
      const at = magnetStart(p, okTarget.id, edge, set)
      return pack({ ...p, clips: p.clips.map((c) => (c.id === g.id ? { ...c, track: okTarget.id, start: at } : c)) })
    }
    const at = freeSlot(p, okTarget.id, want, g.dur, set)
    return pack({ ...p, clips: p.clips.map((c) => (c.id === g.id ? { ...c, track: okTarget.id, start: at } : c)) })
  }
  // several: they keep their rows and their distances; refused where one would land on another clip
  const moving = p.clips.filter((c) => set.has(c.id) && !p.tracks.find((t) => t.id === c.track)?.magnet)
  const d = Math.max(dt, -Math.min(...moving.map((c) => c.start), Infinity))
  if (!moving.length || !Number.isFinite(d) || moving.some((c) => !isFree(p, c.track, c.start + d, c.dur, set))) return p
  const mv = new Set(moving.map((c) => c.id))
  return { ...p, clips: p.clips.map((c) => (mv.has(c.id) ? { ...c, start: snapFrame(c.start + d) } : c)) }
}

/** Drags one edge of a clip to output second `t`. */
export function trimClip(p: Project, id: string, edge: 'start' | 'end', t: number): Project {
  const c = p.clips.find((x) => x.id === id)
  if (!c) return p
  const magnet = !!p.tracks.find((x) => x.id === c.track)?.magnet
  const row = onTrack(p, c.track).filter((x) => x.id !== id)
  const media = hasSource(c)
  if (edge === 'end') {
    const next = magnet ? Infinity : Math.min(...row.filter((x) => x.start >= c.start).map((x) => x.start), Infinity)
    const end = Math.min(Math.max(t, c.start + MIN_CLIP), c.start + maxDur(p, c), next)
    return pack({ ...p, clips: p.clips.map((x) => (x.id === id ? { ...x, dur: snapFrame(end - c.start) } : x)) })
  }
  const prev = magnet ? -Infinity : Math.max(...row.filter((x) => x.start < c.start).map(clipEnd), 0)
  const earliest = media ? c.start - c.in / c.speed : -Infinity
  const start = snapFrame(Math.max(Math.min(t, clipEnd(c) - MIN_CLIP), prev, earliest, magnet ? -Infinity : 0))
  const d = start - c.start
  const upd = { ...c, start: magnet ? c.start : start, dur: snapFrame(c.dur - d), in: media ? Math.max(0, r3(c.in + d * c.speed)) : c.in }
  return pack({ ...p, clips: p.clips.map((x) => (x.id === id ? upd : x)) })
}

/** Cuts the clips under `t` in two (only the chosen ones when any of them is there). */
export function splitAt(p: Project, t: number, ids: string[]): { project: Project; made: string[] } {
  const at = snapFrame(t)
  const under = p.clips.filter((c) => at > c.start + MIN_CLIP / 2 && at < clipEnd(c) - MIN_CLIP / 2 && !p.tracks.find((x) => x.id === c.track)?.locked)
  const chosen = under.filter((c) => ids.includes(c.id))
  // nothing chosen under the playhead: the main video is what an editor means
  const cut = chosen.length ? chosen : under.filter((c) => c.track === mainTrack(p).id)
  if (!cut.length) return { project: p, made: [] }
  const made: string[] = []
  const clips: Clip[] = []
  for (const c of p.clips) {
    if (!cut.includes(c)) {
      clips.push(c)
      continue
    }
    const left = snapFrame(at - c.start)
    const mid = c.span[0] + (c.span[1] - c.span[0]) * (left / c.dur)
    const b: Clip = { ...c, id: uid(), start: at, dur: snapFrame(c.dur - left), in: r3(c.in + left * c.speed), animIn: 'none', trans: 'none', fadeIn: 0, span: [mid, c.span[1]] }
    made.push(b.id)
    clips.push({ ...c, dur: left, animOut: 'none', fadeOut: 0, span: [c.span[0], mid] }, b)
  }
  return { project: { ...p, clips }, made }
}

export function removeClips(p: Project, ids: string[], ripple = false): Project {
  const set = new Set(ids.filter((id) => !p.tracks.find((t) => t.id === p.clips.find((c) => c.id === id)?.track)?.locked))
  const gone = p.clips.filter((c) => set.has(c.id))
  let clips = p.clips.filter((c) => !set.has(c.id))
  if (ripple) {
    for (const g of [...gone].sort((a, b) => b.start - a.start)) clips = clips.map((c) => (c.track === g.track && c.start >= clipEnd(g) - 1e-4 ? { ...c, start: snapFrame(c.start - g.dur) } : c))
  }
  return pack({ ...p, clips })
}

export function duplicateClips(p: Project, ids: string[]): { project: Project; made: string[] } {
  let out = p
  const made: string[] = []
  for (const c of p.clips.filter((x) => ids.includes(x.id)).sort((a, b) => a.start - b.start)) {
    const n = { ...structuredClone(c), id: uid() }
    made.push(n.id)
    out = insertClip(out, n, c.track, clipEnd(c) + 1e-3)
  }
  return { project: out, made }
}

export function patchClip(p: Project, id: string, patch: Partial<Clip> | ((c: Clip) => Partial<Clip>)): Project {
  let timed = false
  const clips = p.clips.map((c) => {
    if (c.id !== id) return c
    const d = typeof patch === 'function' ? patch(c) : patch
    timed = 'dur' in d || 'speed' in d || 'start' in d
    return { ...c, ...d }
  })
  const out = { ...p, clips }
  return timed ? pack(out) : out
}

/** A new speed keeps the same part of the file, so the clip gets shorter or longer. */
export function setSpeed(p: Project, id: string, speed: number): Project {
  const c = p.clips.find((x) => x.id === id)
  if (!c) return p
  let dur = snapFrame(Math.max(MIN_CLIP, (c.dur * c.speed) / speed))
  if (!p.tracks.find((t) => t.id === c.track)?.magnet) {
    const next = Math.min(...onTrack(p, c.track).filter((x) => x.id !== id && x.start >= c.start).map((x) => x.start), Infinity)
    dur = Math.min(dur, next - c.start)
  }
  return patchClip(p, id, { speed, dur })
}

export function addTrack(p: Project, kind: Track['kind']): Project {
  const t = newTrack(kind, kind === 'audio' ? 'শব্দ' : 'লেয়ার')
  return { ...p, tracks: kind === 'audio' ? [...p.tracks, t] : [t, ...p.tracks] }
}

export function removeTrack(p: Project, id: string): Project {
  const t = p.tracks.find((x) => x.id === id)
  if (!t || p.tracks.filter((x) => x.kind === t.kind).length < 2) return p
  return { ...p, tracks: p.tracks.filter((x) => x.id !== id), clips: p.clips.filter((c) => c.track !== id) }
}

// ---- working by time (every row together) ----

/** Takes [a, b) out of the whole video: every row closes up, so words, sound and picture stay together. */
export function cutRange(p: Project, from: number, to: number): Project {
  const a = snapFrame(Math.max(0, from))
  const b = snapFrame(Math.min(to, projectEnd(p)))
  const len = b - a
  if (len < 0.5 / FPS) return p
  const clips: Clip[] = []
  for (const c of p.clips) {
    const end = clipEnd(c)
    if (end <= a + 1e-4) clips.push(c)
    else if (c.start >= b - 1e-4) clips.push({ ...c, start: snapFrame(c.start - len) })
    else {
      const left = Math.max(0, snapFrame(a - c.start))
      const right = Math.max(0, snapFrame(end - b))
      const at = (d: number) => c.span[0] + (c.span[1] - c.span[0]) * (d / c.dur)
      if (hasSource(c) || c.type === 'image') {
        if (left >= MIN_CLIP / 2) clips.push({ ...c, dur: left, animOut: 'none', fadeOut: 0, span: [c.span[0], at(left)] })
        if (right >= MIN_CLIP / 2) {
          const gone = snapFrame(b - c.start)
          clips.push({ ...c, id: left >= MIN_CLIP / 2 ? uid() : c.id, start: a, dur: right, in: r3(c.in + gone * c.speed), animIn: 'none', trans: left ? 'none' : c.trans, fadeIn: 0, span: [at(gone), c.span[1]] })
        }
      } else if (left + right >= MIN_CLIP) {
        // a drawn thing simply gets shorter
        const subs = c.subs && { ...c.subs, items: cutLines(c.subs.items, a - c.start, b - c.start) }
        clips.push({ ...c, start: c.start < a ? c.start : a, dur: snapFrame(left + right), ...(subs ? { subs } : {}) })
      }
    }
  }
  return pack({ ...p, clips })
}
function cutLines(items: SubLine[], a: number, b: number): SubLine[] {
  const from = Math.max(0, a)
  const move = (t: number) => (t <= from ? t : t <= b ? from : t - (b - from))
  return items.map((x) => ({ ...x, at: r3(move(x.at)), end: r3(move(x.end)) })).filter((x) => x.end - x.at > 0.15)
}
/** Several parts at once, given in the video's present times. */
export const cutRanges = (p: Project, list: [number, number][]) => joinRanges(list).reverse().reduce((q, [a, b]) => cutRange(q, a, b), p)
export function keepRanges(p: Project, list: [number, number][]): Project {
  const keep = joinRanges(list)
  const out: [number, number][] = []
  let at = 0
  for (const [a, b] of keep) {
    if (a > at) out.push([at, a])
    at = b
  }
  const end = projectEnd(p)
  if (at < end) out.push([at, end])
  return cutRanges(p, out)
}
export function joinRanges(list: [number, number][]): [number, number][] {
  const out: [number, number][] = []
  for (const [x, y] of [...list].sort((a, b) => Math.min(...a) - Math.min(...b))) {
    const [a, b] = [Math.min(x, y), Math.max(x, y)]
    const last = out[out.length - 1]
    if (last && a <= last[1] + 1e-3) last[1] = Math.max(last[1], b)
    else if (b > a) out.push([a, b])
  }
  return out
}

/** Things that belong to the whole video grow with it when time is put in; the rest moves along. */
const SPREADS: ClipType[] = ['frame', 'brand', 'ad', 'progress', 'music', 'subs']
/** Puts `add` (end to end) into the main row at `at` and makes room for them on every row. */
export function insertAt(p: Project, at: number, add: Clip[]): Project {
  const main = mainTrack(p)
  const T = snapFrame(at)
  const len = add.reduce((n, c) => n + c.dur, 0)
  const cut = splitAt(p, T, onTrack(p, main.id).filter((c) => T > c.start && T < clipEnd(c)).map((c) => c.id)).project
  const clips: Clip[] = []
  for (const c of cut.clips) {
    if (c.track === main.id) clips.push(c.start >= T - 1e-3 ? { ...c, start: c.start + len } : c)
    else if (clipEnd(c) <= T + 1e-3) clips.push(c)
    else if (SPREADS.includes(c.type) && c.start < Math.max(T, 0.05) + 1e-3) clips.push({ ...c, dur: snapFrame(c.dur + len), ...(c.subs ? { subs: { ...c.subs, items: c.subs.items.map((x) => (x.at >= T - c.start - 0.05 ? { ...x, at: r3(x.at + len), end: r3(x.end + len) } : x)) } } : {}) })
    else if (c.start >= T - 1e-3) clips.push({ ...c, start: snapFrame(c.start + len) })
    // a covered face stays covered on both sides of what is put in
    else if (c.type === 'blur') clips.push({ ...c, dur: snapFrame(c.dur + len) })
    else if (hasSource(c)) {
      // running sound or picture stops for the new part and carries on after it
      const left = snapFrame(T - c.start)
      clips.push({ ...c, dur: left, animOut: 'none', fadeOut: 0 }, { ...c, id: uid(), start: snapFrame(T + len), dur: snapFrame(c.dur - left), in: r3(c.in + left * c.speed), animIn: 'none', fadeIn: 0, trans: 'none' })
    } else clips.push(c)
  }
  let start = T
  for (const c of add) {
    clips.push({ ...c, track: main.id, start })
    start = snapFrame(start + c.dur)
  }
  return pack({ ...cut, clips })
}

/** Copies of what the main row shows in [a, b). */
export function sliceMain(p: Project, from: number, to: number): Clip[] {
  const out: Clip[] = []
  for (const c of onTrack(p, mainTrack(p).id)) {
    const a = snapFrame(Math.max(from, c.start))
    const b = snapFrame(Math.min(to, clipEnd(c)))
    if (b - a < MIN_CLIP / 2) continue
    const at = (t: number) => c.span[0] + (c.span[1] - c.span[0]) * ((t - c.start) / c.dur)
    out.push({ ...structuredClone(c), id: uid(), start: a, dur: snapFrame(b - a), in: r3(c.in + (a - c.start) * c.speed), trans: 'none', animIn: 'none', animOut: 'none', fadeIn: 0, fadeOut: 0, span: [at(a), at(b)] })
  }
  return out
}

const isOutro = (c: Clip) => c.type === 'scene' && (c.scene!.id.startsWith('house-') || OUTROS.some((o) => o.id === c.scene!.id))
/** The end card(s), or our own promo, standing at the very end of the main row. */
export function endCards(p: Project): Clip[] {
  const row = onTrack(p, mainTrack(p).id)
  let i = row.length
  while (i > 0 && isOutro(row[i - 1])) i--
  return row.slice(i)
}
export const mainEnd = (p: Project) => Math.max(0, ...onTrack(p, mainTrack(p).id).map(clipEnd))
/** Where the news itself ends: before an end card. */
export const bodyEnd = (p: Project) => endCards(p)[0]?.start ?? mainEnd(p)
/** How long the video is taken to be while the main row is still empty. */
export const GUESS = 12

/**
 * Things laid over the whole video keep covering it when it gets longer or shorter, up to the end
 * or up to the end card, whichever they reached. `touched` are the clips the user is working on
 * right now: those are left as they were set.
 */
export function followEnd(old: Project, next: Project, touched: string[]): Project {
  const [a, b] = [mainEnd(old), mainEnd(next)]
  const [ca, cb] = [bodyEnd(old), bodyEnd(next)]
  if ((Math.abs(a - b) < 1e-3 && Math.abs(ca - cb) < 1e-3) || b < MIN_CLIP) return next
  const was = new Map(old.clips.map((c) => [c.id, c]))
  let changed = false
  // what keeps its distance from the end moves first, so that it does not stand in the way of the rest
  const moved = next.clips.map((c) => {
    const o = was.get(c.id)
    if (!o || (touched.includes(c.id) && o !== c)) return c
    if (c.tail && cb >= MIN_CLIP) {
      const start = snapFrame(Math.max(0, o.start + cb - (ca || GUESS)))
      if (Math.abs(start - c.start) < 1e-3) return c
      changed = true
      return { ...c, start }
    }
    return c
  })
  const clips = moved.map((c) => {
    const o = was.get(c.id)
    if (!o || c.tail || (touched.includes(c.id) && o !== c)) return c
    if (!SPREADS.includes(c.type) || c.type === 'subs') return c
    const end = clipEnd(o)
    // music plays on under the end card; frames and logos stop before it
    if (c.type === 'music' && (ca < MIN_CLIP ? c.start < 0.05 && cb >= MIN_CLIP : Math.abs(end - ca) < 0.06 || Math.abs(end - a) < 0.06)) {
      const stop = Math.min(b, ...moved.filter((x) => x.track === c.track && x.id !== c.id && x.start > c.start).map((x) => x.start))
      if (stop - c.start < MIN_CLIP || Math.abs(clipEnd(c) - stop) < 1e-3) return c
      changed = true
      return { ...c, dur: snapFrame(stop - c.start) }
    }
    const to = ca < MIN_CLIP ? (c.start < 0.05 ? (cb >= MIN_CLIP ? cb : null) : null) : Math.abs(end - ca) < 0.06 ? cb : Math.abs(end - a) < 0.06 ? b : null
    if (to === null || c.start > to - MIN_CLIP) return c
    const stop = Math.min(to, ...moved.filter((x) => x.track === c.track && x.id !== c.id && x.start > c.start).map((x) => x.start))
    if (Math.abs(clipEnd(c) - stop) < 1e-3) return c
    changed = true
    return { ...c, dur: snapFrame(stop - c.start) }
  })
  return changed ? { ...next, clips } : next
}

/** Swaps a row with its neighbour of the same kind (what covers what). */
export function shiftTrack(p: Project, id: string, dir: -1 | 1): Project {
  const i = p.tracks.findIndex((t) => t.id === id)
  const j = i + dir
  if (i < 0 || j < 0 || j >= p.tracks.length || p.tracks[i].kind !== p.tracks[j].kind) return p
  const tracks = [...p.tracks]
  ;[tracks[i], tracks[j]] = [tracks[j], tracks[i]]
  return { ...p, tracks }
}

/** Moments the playhead and clip edges stick to. */
export function snapPoints(p: Project, skip: Set<string>, playhead: number): number[] {
  const out = [0, playhead]
  for (const c of p.clips) if (!skip.has(c.id)) out.push(c.start, clipEnd(c))
  return out
}

/** Files a clip still uses that are not in the folder. */
export function missingUsed(p: Project, missing: Set<string>): MediaItem[] {
  const used = new Set([...p.clips.flatMap(filesOf), p.thumb?.image, p.thumb?.face])
  return p.media.filter((m) => used.has(m.id) && missing.has(m.id))
}

export const sceneDur = (id: string): number => {
  if (id === 'ad-in') return AD_IN_CARD
  if (id === 'ad-out') return AD_OUT_CARD
  if (id.startsWith('house-')) return houseAdDur(id.slice(6) as (typeof HOUSE_ADS)[number]['id'])
  return [...INTROS, ...OUTROS].find((s) => s.id === (id as IntroId & OutroId))?.duration ?? 4
}

// ---- reading a saved project ----

const num = (v: unknown, def: number, min: number, max: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : def)
const str = (v: unknown, max: number, def = '') => (typeof v === 'string' ? v.slice(0, max) : def)
const oneOf = <T extends string>(v: unknown, list: readonly T[], def: T): T => (list.includes(v as T) ? (v as T) : def)
const hex = (v: unknown, def: string) => (typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v) ? v : def)
const view = (v: any, z = 1): View => ({ x: num(v?.x, 0.5, 0, 1), y: num(v?.y, 0.5, 0, 1), z: num(v?.z, z, 1, 8) })
/** A file path inside the project's own folder: never one that climbs out of it. */
const safePath = (v: unknown) => (typeof v === 'string' && /^(media|cache)\/[^/\\]+$/.test(v) && !v.includes('..') ? v : '')

const CORNERS = ['tr', 'tl', 'br', 'bl'] as const
const TYPES: ClipType[] = ['video', 'image', 'text', 'shape', 'graphic', 'mograph', 'info', 'lower', 'frame', 'scene', 'call', 'brand', 'ad', 'progress', 'subs', 'blur', 'audio', 'music', 'sfx', 'bleep']
export const INFO_KINDS: { id: InfoKind; name: string; hint: string; rows: string; title: string; unit: string }[] = [
  { id: 'bars', name: 'দণ্ড চার্ট', hint: 'নামের পাশে লম্বা দণ্ড — কে কত', title: 'কোন জেলায় কত', rows: 'ঢাকা | 45\nচট্টগ্রাম | 32\nরাজশাহী | 18\nখুলনা | 12', unit: '' },
  { id: 'columns', name: 'খাড়া চার্ট', hint: 'বছর বা মাস ধরে তুলনা', title: 'বছর ধরে হিসাব', rows: '২০২৩ | 40\n২০২৪ | 55\n২০২৫ | 48\n২০২৬ | 72', unit: '' },
  { id: 'line', name: 'রেখাচিত্র', hint: 'সময়ের সাথে ওঠানামা', title: 'দামের ওঠানামা', rows: 'জানু | 52\nফেব্রু | 55\nমার্চ | 61\nএপ্রিল | 58\nমে | 66', unit: '৳' },
  { id: 'donut', name: 'ভাগের চার্ট', hint: 'মোটের কত ভাগ কার', title: 'কার ভাগ কত', rows: 'কৃষি | 40\nশিল্প | 35\nসেবা | 25', unit: '%' },
  { id: 'stats', name: 'বড় সংখ্যা', hint: 'এক নজরে দুই-তিনটি সংখ্যা', title: 'এক নজরে', rows: 'নিহত | 12\nআহত | 48\nউদ্ধার | 130', unit: '' },
  { id: 'steps', name: 'ঘটনাক্রম', hint: 'সময় ধরে কী ঘটল', title: 'যেভাবে ঘটল', rows: 'সকাল ৮টা | আগুনের সূত্রপাত\nসকাল ৮:২০ | ফায়ার সার্ভিস পৌঁছায়\nদুপুর ১২টা | আগুন নিয়ন্ত্রণে', unit: '' },
  { id: 'list', name: 'মূল পয়েন্ট', hint: 'পয়েন্ট একে একে আসে', title: 'যা জানা গেল', rows: 'তদন্ত কমিটি গঠন\nতিন দিনের মধ্যে প্রতিবেদন\nক্ষতিগ্রস্তরা সহায়তা পাবেন', unit: '' },
  { id: 'table', name: 'টেবিল', hint: 'সারি ও কলাম — | দিয়ে ভাগ করুন', title: 'বাজারদর', rows: 'পণ্য | গত সপ্তাহ | আজ\nচাল | ৬৫ | ৭০\nডাল | ১২০ | ১২৫\nপেঁয়াজ | ৮০ | ৬০', unit: '' },
  { id: 'ring', name: 'শতাংশের বৃত্ত', hint: '১০০ ভাগের কত ভাগ — বৃত্ত ভরে ওঠে', title: 'পাসের হার', rows: 'এ বছর | 78\nগত বছর | 72', unit: '%' },
  { id: 'people', name: 'প্রতি দশে কজন', hint: 'দশজনের সারিতে কতজন, রঙে দেখায়', title: 'প্রতি দশে কতজন', rows: 'নিরাপদ পানি পান | 7\nপান না | 3', unit: '' },
  { id: 'versus', name: 'মুখোমুখি', hint: 'দুই পক্ষ বা দুই সময়ের তুলনা', title: 'আগে ও এখন', rows: 'আগে | 120\nএখন | 85', unit: '' },
  { id: 'rank', name: 'সেরা তালিকা', hint: 'ক্রমিক নম্বরসহ শীর্ষ তালিকা', title: 'শীর্ষ পাঁচ', rows: 'প্রথম নাম | 98\nদ্বিতীয় নাম | 91\nতৃতীয় নাম | 87\nচতুর্থ নাম | 80\nপঞ্চম নাম | 76', unit: '' },
]
export const INFO_COLORS = ['#2A6FDB', '#D98A0B', '#15803D', '#D6409F', '#7C3AED']

export function normalizeThumb(raw: any): ThumbPlan {
  const { on: _on, at: _at, face: _face, ...design } = normalizeConfig({ thumb: { ...raw, at: null, face: null } }).thumb
  return { ...design, at: raw?.at === null || raw?.at === undefined ? null : num(raw.at, 0, 0, 86400), image: str(raw?.image, 24), face: str(raw?.face, 24) }
}

export function normalizeDefaults(d: any): Partial<Defaults> {
  const out: Partial<Defaults> = {}
  if (d?.vol !== undefined) out.vol = num(d.vol, 1, 0, 2)
  if (d?.clean) out.clean = oneOf(d.clean, ['off', 'clear', 'strong'] as const, 'off')
  if (d?.denoise) out.denoise = oneOf(d.denoise, LEVELS.map((l) => l.id), 'off')
  if (d?.unmusic) out.unmusic = oneOf(d.unmusic, LEVELS.map((l) => l.id), 'off')
  if (d?.fit) out.fit = oneOf(d.fit, ['cover', 'contain', 'blur'] as const, 'blur')
  if (d?.trans) out.trans = oneOf(d.trans, ALL_TRANS.map((t) => t.id), 'none')
  if (d?.subLook && typeof d.subLook === 'object') out.subLook = normalizeSubLook(d.subLook)
  else if (d?.subStyle) out.subLook = normalizeSubLook({ style: d.subStyle, size: d.subSize })
  return out
}

/** Makes any saved value a valid project (an old or hand-edited file never breaks the studio). */
export function normalizeProject(raw: unknown): Project | null {
  const o = raw as any
  if (!o || typeof o !== 'object' || !Array.isArray(o.tracks) || !Array.isArray(o.clips)) return null
  const base = newProject(str(o.name, 120, 'ভিডিও'), oneOf(o.canvas, CANVASES.map((c) => c.id), '16:9'))
  const tracks: Track[] = o.tracks
    .filter((t: any) => t && typeof t.id === 'string')
    .slice(0, 40)
    .map((t: any) => ({ id: str(t.id, 24), kind: t.kind === 'audio' ? 'audio' : 'visual', name: str(t.name, 40, 'লেয়ার'), hidden: !!t.hidden, muted: !!t.muted, locked: !!t.locked, magnet: !!t.magnet && t.kind !== 'audio' }))
  if (!tracks.some((t) => t.kind === 'visual')) tracks.unshift(...base.tracks.filter((t) => t.kind === 'visual'))
  if (!tracks.some((t) => t.kind === 'audio')) tracks.push(...base.tracks.filter((t) => t.kind === 'audio'))
  const media: MediaItem[] = (Array.isArray(o.media) ? o.media : [])
    .filter((m: any) => m && typeof m.id === 'string' && safePath(m.path))
    .map((m: any) => ({
      id: str(m.id, 24),
      kind: oneOf(m.kind, ['video', 'image', 'audio'] as const, 'video'),
      name: str(m.name, 200, 'ফাইল'),
      path: safePath(m.path),
      size: num(m.size, 0, 0, 1e13),
      duration: num(m.duration, 0, 0, 1e6),
      w: num(m.w, 0, 0, 20000),
      h: num(m.h, 0, 0, 20000),
      hasAudio: !!m.hasAudio,
      ...(num(m.lib, 0, 0, 1e12) ? { lib: num(m.lib, 0, 0, 1e12) } : {}),
      ...(readTalk(m.talk) ? { talk: readTalk(m.talk) } : {}),
      ...(safePath(m.proxy) ? { proxy: safePath(m.proxy) } : {}),
      ...(m.origin && num(m.origin.videoId, 0, 0, 1e12) ? { origin: { videoId: num(m.origin.videoId, 0, 0, 1e12), attachmentId: num(m.origin.attachmentId, 0, 0, 1e12), hd: !!m.origin.hd, clip: num(m.origin.clip, 0, 0, 1e12) } } : {}),
    }))
  const ids = new Set(tracks.map((t) => t.id))
  const mediaIds = new Set(media.map((m) => m.id))
  const anims = ANIMS.map((a) => a.id)
  const clips: Clip[] = []
  for (const c of o.clips as any[]) {
    if (!c || !TYPES.includes(c.type) || !ids.has(c.track)) continue
    if (['video', 'image', 'audio', 'call'].includes(c.type) && !mediaIds.has(c.media)) continue
    const d = newClip(c.type)
    const out: Clip = {
      ...d,
      id: str(c.id, 24, d.id),
      track: c.track,
      start: num(c.start, 0, 0, 86400),
      dur: num(c.dur, 5, MIN_CLIP / 2, 86400),
      x: num(c.x, 0, -3, 3),
      y: num(c.y, 0, -3, 3),
      w: num(c.w, 1, 0.01, 6),
      h: num(c.h, 1, 0.005, 6),
      rot: num(c.rot, 0, -360, 360),
      opacity: num(c.opacity, 1, 0, 1),
      animIn: oneOf(c.animIn, anims, 'none'),
      animInDur: num(c.animInDur, 0.5, 0.1, 5),
      animOut: oneOf(c.animOut, anims, 'none'),
      animOutDur: num(c.animOutDur, 0.4, 0.1, 5),
      trans: oneOf(c.trans, ALL_TRANS.map((t) => t.id), 'none'),
      transDur: num(c.transDur, 0.6, 0.3, 1.5),
      media: typeof c.media === 'string' ? c.media : undefined,
      in: num(c.in, 0, 0, 86400),
      speed: num(c.speed, 1, 0.25, 4),
      vol: num(c.vol, 1, 0, 2),
      fadeIn: num(c.fadeIn, 0, 0, 20),
      fadeOut: num(c.fadeOut, 0, 0, 20),
      fit: oneOf(c.fit, ['cover', 'contain', 'blur'] as const, 'blur'),
      zoom: num(c.zoom, 1, 0.3, 5),
      panX: num(c.panX, 0, -1, 1),
      panY: num(c.panY, 0, -1, 1),
      flip: !!c.flip,
      turn: ([90, 180, 270] as const).find((x) => x === c.turn) ?? 0,
      ...(Array.isArray(c.follow?.xs) && c.follow.xs.length ? { follow: { step: num(c.follow.step, 0.5, 0.1, 5), xs: c.follow.xs.slice(0, 5000).map((v: any) => num(v, 0.5, 0, 1)), ys: (Array.isArray(c.follow.ys) ? c.follow.ys : []).slice(0, 5000).map((v: any) => num(v, 0.5, 0, 1)) } } : {}),
      radius: num(c.radius, 0, 0, 0.5),
      border: num(c.border, 0, 0, 0.05),
      borderColor: hex(c.borderColor, '#FFFFFF'),
      shadow: !!c.shadow,
      look: { filter: oneOf(c.look?.filter, LOOK_FILTERS.map((f) => f.id), 'none'), brightness: num(c.look?.brightness, 1, 0.5, 1.6), contrast: num(c.look?.contrast, 1, 0.5, 1.6), saturation: num(c.look?.saturation, 1, 0, 2), warmth: num(c.look?.warmth, 0, -1, 1), lift: num(c.look?.lift, 0, 0, 1), vignette: num(c.look?.vignette, 0, 0, 1) },
      motion: oneOf(c.motion, MOTIONS.map((m) => m.id), 'still'),
      from: view(c.from),
      to: view(c.to, 1.3),
      parts: (Array.isArray(c.parts) ? c.parts : []).slice(0, 10).map((v: any) => view(v, 2.2)),
      span: [num(c.span?.[0], 0, 0, 1), num(c.span?.[1], 1, 0, 1)],
      duck: c.duck !== false,
      // r66 kept only on / off
      clean: c.clean === true ? 'clear' : oneOf(c.clean, ['off', 'clear', 'strong'] as const, 'off'),
      denoise: oneOf(c.denoise, LEVELS.map((l) => l.id), 'off'),
      unmusic: oneOf(c.unmusic, LEVELS.map((l) => l.id), 'off'),
      ...(c.tpl ? { tpl: true } : {}),
      ...(c.tail ? { tail: true } : {}),
    }
    if (c.type === 'text') {
      const t = c.text ?? {}
      out.text = {
        text: str(t.text, 1000),
        font: oneOf(t.font, ['sans', 'display'] as const, 'sans'),
        bold: t.bold !== false,
        size: num(t.size, 0.07, 0.01, 0.6),
        color: hex(t.color, '#FFFFFF'),
        accent: hex(t.accent, '#FFC20E'),
        align: oneOf(t.align, ['left', 'center', 'right'] as const, 'center'),
        bg: hex(t.bg, '#0B2746'),
        bgOn: !!t.bgOn,
        bgPerLine: !!t.bgPerLine,
        radius: num(t.radius, 0.2, 0, 1),
        stroke: hex(t.stroke, '#000000'),
        strokeW: num(t.strokeW, 0, 0, 0.3),
        shadow: t.shadow !== false,
        lineH: num(t.lineH, 1.28, 0.9, 2.5),
      }
    } else if (c.type === 'shape') {
      out.shape = { kind: oneOf(c.shape?.kind, SHAPES.map((s) => s.id), 'rect'), color: hex(c.shape?.color, '#EF4444'), filled: c.shape?.filled !== false, label: str(c.shape?.label, 80), angle: num(c.shape?.angle, 0, -360, 360) }
    } else if (c.type === 'graphic') {
      const g = c.graphic ?? {}
      out.graphic = { kind: oneOf(g.kind, GRAPHICS.map((x) => x.id), 'counter'), text: str(g.text, 400), sub: str(g.sub, 160), value: num(g.value, 0, -1e12, 1e12), value2: num(g.value2, 0, -1e12, 1e12), color: oneOf(g.color, ['red', 'blue', 'navy', 'gold', 'green'] as const, 'red') }
    } else if (c.type === 'mograph') {
      const g = c.mo ?? {}
      const def = moOf(g.id)
      if (!def) continue
      out.mo = { id: def.id, text: str(g.text, 800), sub: str(g.sub, 400), value: num(g.value, def.value, -1e12, 1e12), value2: num(g.value2, def.value2, -1e12, 1e12), color: hex(g.color, def.color), sound: g.sound !== false }
    } else if (c.type === 'call') {
      out.call = readCall(c.call, (id) => mediaIds.has(id))
    } else if (c.type === 'info') {
      const g = c.info ?? {}
      out.info = { kind: oneOf(g.kind, INFO_KINDS.map((x) => x.id), 'bars'), title: str(g.title, 160), rows: str(g.rows, 2000), unit: str(g.unit, 20), source: str(g.source, 160), dark: !!g.dark, color: hex(g.color, INFO_COLORS[0]), titleScale: num(g.titleScale, 1, 0.5, 2.5), textScale: num(g.textScale, 1, 0.5, 2.5) }
    } else if (c.type === 'lower') {
      out.lower = { style: oneOf(c.lower?.style, LOWERS.map((x) => x.id), 'lt-nil'), text: str(c.lower?.text, 120), sub: str(c.lower?.sub, 160), pos: oneOf(c.lower?.pos, ['bl', 'br', 'tl', 'tr', 'bc'] as const, 'bl'), scale: num(c.lower?.scale, 1, 0.6, 2) }
    } else if (c.type === 'frame') {
      const f = c.frame ?? {}
      out.frame = {
        id: oneOf(f.id, FRAMES.map((x) => x.id) as FrameId[], 'news'),
        title: str(f.title, 300),
        kicker: str(f.kicker, 60),
        footer: oneOf(f.footer, ['ticker', 'brand', 'ad-text', 'ad-image', 'none'] as const, 'ticker'),
        adMedia: str(f.adMedia, 24),
        size: oneOf(f.size, FRAME_SIZES.map((x) => x.id), 'auto'),
        top: num(f.top, 1, 1, 2),
        bottom: num(f.bottom, 1, 1, 2),
        motion: oneOf(f.motion, ['lively', 'calm'] as const, 'lively'),
        titleFont: oneOf(f.titleFont, ['sans', 'display'] as const, 'sans'),
        ticker: str(f.ticker, 1000),
        adText: str(f.adText, 300),
        date: f.date !== false,
        titlePos: oneOf(f.titlePos, ['top', 'bottom'] as const, 'top'),
        titleScale: num(f.titleScale, 1, 0.7, 2),
        badgeMode: oneOf(f.badgeMode, ['auto', 'custom', 'off'] as const, 'auto'),
        badge: str(f.badge, 40),
        inset: f.inset !== false,
      }
    } else if (c.type === 'scene') {
      const known = [...INTROS, ...OUTROS].some((s) => s.id === c.scene?.id && s.duration) || HOUSE_ADS.some((h) => `house-${h.id}` === c.scene?.id) || ['ad-in', 'ad-out'].includes(c.scene?.id)
      if (!known) continue
      out.scene = { id: c.scene.id, text: str(c.scene.text, 300), sfx: c.scene.sfx !== false }
    } else if (c.type === 'brand') {
      const b = c.brand ?? {}
      const w = DEFAULT_CONFIG.watermark
      out.brand = {
        kind: b.kind === 'watermark' ? 'watermark' : 'logo',
        corner: oneOf(b.corner, CORNERS, 'tr'),
        size: num(b.size, DEFAULT_CONFIG.logo.size, 3, 14),
        plate: b.plate !== false,
        anim: oneOf(b.anim, LOGO_STYLES.map((x) => x.id), 'reveal'),
        every: num(b.every, b.kind === 'watermark' ? w.every : DEFAULT_CONFIG.logo.every, 5, 60),
        style: oneOf(b.style, WATERMARK_STYLES.map((x) => x.id), w.style),
        alpha: num(b.alpha, w.opacity, 0.15, 1),
        site: b.site !== false,
      }
    } else if (c.type === 'ad') {
      const a = c.ad ?? {}
      const d2 = DEFAULT_CONFIG.cornerAd
      if (out.media && !mediaIds.has(out.media)) out.media = undefined
      out.ad = {
        text: str(a.text, 80),
        sub: str(a.sub, 80),
        corner: oneOf(a.corner, CORNERS, 'tl'),
        size: num(a.size, d2.size, 4, 24),
        plate: a.plate !== false,
        label: a.label !== false,
        show: oneOf(a.show, ['always', 'cycle'] as const, 'always'),
        every: num(a.every, d2.every, 10, 300),
        stay: num(a.stay, d2.stay, 3, 120),
        swap: num(a.swap, d2.swap, 2, 15),
        anim: oneOf(a.anim, ['flip', 'roll', 'fade'] as const, 'flip'),
        accent: hex(a.accent, d2.accent),
      }
    } else if (c.type === 'progress') {
      out.progress = { color: oneOf(c.progress?.color, ['red', 'yellow', 'blue', 'white', 'tri'] as const, 'red') }
    } else if (c.type === 'subs') {
      out.subs = {
        ...normalizeSubLook(c.subs),
        items: (Array.isArray(c.subs?.items) ? c.subs.items : [])
          .map((x: any) => ({ at: num(x?.at, 0, 0, 86400), end: num(x?.end, 0, 0, 86400), text: str(x?.text, 300) }))
          .filter((x: SubLine) => x.end > x.at)
          .slice(0, 2000),
      }
    } else if (c.type === 'bleep') {
      out.bleep = { sound: oneOf(c.bleep?.sound, BLEEP_SOUNDS.map((x) => x.id), 'beep') }
    } else if (c.type === 'blur') out.blur = { mode: c.blur?.mode === 'pixel' ? 'pixel' : 'blur' }
    else if (c.type === 'music') {
      if (!MUSIC.some((m) => m.id === c.music)) continue
      out.music = c.music
    } else if (c.type === 'sfx') {
      if (!SFX_IDS.includes(c.sfx)) continue
      out.sfx = c.sfx
    }
    clips.push(out)
  }
  return {
    ...base,
    id: /^[a-z0-9]{6,24}$/.test(o.id) ? o.id : base.id,
    created: num(o.created, Date.now(), 0, 1e14),
    updated: num(o.updated, Date.now(), 0, 1e14),
    bg: hex(o.bg, '#000000'),
    media,
    tracks,
    clips,
    loudness: oneOf(o.loudness, ['off', '-14', '-16'] as const, '-14'),
    ...(o.defaults && typeof o.defaults === 'object' ? { defaults: normalizeDefaults(o.defaults) } : {}),
    ...(o.thumb && typeof o.thumb === 'object' ? { thumb: normalizeThumb(o.thumb) } : {}),
    ...(Array.isArray(o.news) && o.news.length
      ? {
          news: o.news.slice(0, 12).map((x: any): NewsRef => ({ id: num(x?.id, 0, 0, 1e12), title: str(x?.title, 300), url: /^https?:\/\//.test(x?.url) ? str(x.url, 500) : '', summary: str(x?.summary, 1200), tags: (Array.isArray(x?.tags) ? x.tags : []).slice(0, 20).map((t: unknown) => str(t, 60)).filter(Boolean) })),
        }
      : {}),
    ...(o.share && typeof o.share === 'object' ? { share: Object.fromEntries((['title', 'body', 'tags'] as const).filter((k) => typeof o.share[k] === 'string').map((k) => [k, str(o.share[k], 5000)])) } : {}),
    ...(o.source && num(o.source.videoId, 0, 0, 1e12) ? { source: { videoId: num(o.source.videoId, 0, 0, 1e12), title: str(o.source.title, 300) } } : {}),
  }
}

export const sfxClipDur = (id: SfxId) => snapFrame(sfxLength(id) + 0.1)
