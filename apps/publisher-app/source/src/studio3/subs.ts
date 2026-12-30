/**
 * r76 (Hafiz: "সাবটাইটেলের ডিজাইন প্রি-সেট থেকে যেন বেছে নেওয়া যায় … লেখা ছোট-বড়") — the ready
 * designs of the subtitles and what can be changed on each. Only data: compose.ts paints them.
 */
export type SubGroup = 'tv' | 'reel' | 'calm'
export type SubMove = 'fade' | 'pop' | 'up' | 'type' | 'words' | 'hot' | 'chunk'
export interface SubDesign {
  id: string
  name: string
  hint: string
  group: SubGroup
  /** What lies behind the words: a plate per line, one behind all, across the whole picture, or nothing. */
  back: 'line' | 'box' | 'bar' | 'none'
  plate: string
  alpha: number
  radius: number
  color: string
  /** The word being said, words marked **so**, and the small lines beside a plate. */
  accent: string
  font: 'sans' | 'display'
  weight: number
  scale: number
  stroke: number
  shadow: number
  glow?: boolean
  edge?: 'left' | 'top' | 'tri' | 'under'
  /** The word being said stands in a box of the accent colour. */
  wordBox?: boolean
  move: SubMove
}
const D: Omit<SubDesign, 'id' | 'name' | 'hint'> = { group: 'tv', back: 'none', plate: '#000000', alpha: 1, radius: 0.18, color: '#FFFFFF', accent: '#FFC20E', font: 'sans', weight: 700, scale: 1, stroke: 0, shadow: 0, move: 'fade' }
const d = (id: string, name: string, hint: string, x: Partial<SubDesign>): SubDesign => ({ ...D, ...x, id, name, hint })

/** The first three ids are those of the older versions: saved projects keep their look. */
export const SUB_DESIGNS: SubDesign[] = [
  d('box', 'কালো পটভূমি', 'টিভির মতো, সব দৃশ্যে পড়া যায়', { back: 'line', alpha: 0.74 }),
  d('navy', 'নীল বাক্স', 'গাঢ় নীল বাক্স, বাঁয়ে হলুদ দাগ', { back: 'box', plate: '#0B2746', alpha: 0.94, radius: 0.1, edge: 'left', move: 'up' }),
  d('red', 'লাল পট্টি', 'ব্রেকিং ও জরুরি খবরে', { back: 'line', plate: '#C8102E', radius: 0.06 }),
  d('white', 'সাদা পট্টি', 'সাদা জমিনে গাঢ় লেখা', { back: 'line', plate: '#FFFFFF', color: '#0B2746', accent: '#C8102E', radius: 0.12 }),
  d('bar', 'পর্দাজোড়া পট্টি', 'এপাশ থেকে ওপাশ, ওপরে হলুদ রেখা', { back: 'bar', plate: '#0A1626', alpha: 0.86, edge: 'top' }),
  d('tri', 'তিন রঙের দাগ', 'কালো বাক্সের নিচে লাল-হলুদ-সবুজ', { back: 'box', plate: '#0A0F17', alpha: 0.88, radius: 0.06, edge: 'tri', move: 'up' }),
  d('pop', 'রিল স্টাইল', 'হলুদ পটভূমি, বড় ও মোটা লেখা', { group: 'reel', back: 'line', plate: '#FFD400', color: '#111111', accent: '#C8102E', weight: 800, scale: 1.1, move: 'pop' }),
  d('karaoke', 'শব্দে শব্দে রং', 'যে শব্দ চলছে সেটি হলুদ হয়', { group: 'reel', font: 'display', weight: 800, scale: 1.2, stroke: 0.1, move: 'hot' }),
  d('wordbox', 'শব্দের বাক্স', 'যে শব্দ চলছে তার পেছনে লাল বাক্স', { group: 'reel', font: 'display', weight: 800, scale: 1.2, stroke: 0.08, accent: '#E11D2E', wordBox: true, move: 'hot' }),
  d('chunk', 'দুই-তিন শব্দ করে', 'অল্প শব্দ, অনেক বড়, একটার পর একটা', { group: 'reel', font: 'display', weight: 800, scale: 1.75, stroke: 0.09, color: '#FFFFFF', move: 'chunk' }),
  d('punch', 'মোটা হলুদ', 'হলুদ লেখা, মোটা কালো রেখা', { group: 'reel', font: 'display', weight: 800, scale: 1.2, stroke: 0.13, color: '#FFD400', accent: '#FFFFFF', move: 'pop' }),
  d('neon', 'নিয়ন আলো', 'রাতের দৃশ্যে জ্বলজ্বলে লেখা', { group: 'reel', color: '#E9FFF4', accent: '#22E58B', scale: 1.1, glow: true, move: 'pop' }),
  d('outline', 'সাদা লেখা, কালো রেখা', 'ছবি কম ঢাকে', { group: 'calm', stroke: 0.08 }),
  d('soft', 'শুধু ছায়া', 'হালকা ছায়ায় সাদা লেখা, গল্পের জন্য', { group: 'calm', weight: 500, shadow: 1 }),
  d('cinema', 'সিনেমার হলুদ', 'বিদেশি ছবির সাবটাইটেলের মতো', { group: 'calm', weight: 500, color: '#FFE27A', accent: '#FFFFFF', stroke: 0.05 }),
  d('glass', 'কাচের বাক্স', 'আধা স্বচ্ছ সাদা, গোল কোণ', { group: 'calm', back: 'box', plate: '#FFFFFF', alpha: 0.82, radius: 0.5, color: '#14202E', accent: '#025AB2' }),
  d('typed', 'টাইপ হওয়া', 'কালো জমিনে অক্ষরে অক্ষরে আসে', { group: 'calm', back: 'box', alpha: 0.88, radius: 0.04, color: '#8FE0AE', accent: '#FFFFFF', scale: 0.95, move: 'type' }),
  d('under', 'নিচে দাগ', 'লেখার নিচে রঙিন দাগ টানা হয়', { group: 'calm', shadow: 1, edge: 'under', move: 'words' }),
]
export const SUB_GROUPS: { id: SubGroup; name: string }[] = [
  { id: 'tv', name: 'টিভির মতো' },
  { id: 'reel', name: 'রিলের জন্য' },
  { id: 'calm', name: 'হালকা ও শান্ত' },
]
export const subDesign = (id: string | undefined) => SUB_DESIGNS.find((x) => x.id === id) ?? SUB_DESIGNS[0]

export const SUB_MOVES: { id: SubMove; name: string }[] = [
  { id: 'fade', name: 'ফুটে ওঠা' },
  { id: 'pop', name: 'লাফিয়ে' },
  { id: 'up', name: 'নিচ থেকে' },
  { id: 'words', name: 'শব্দে শব্দে আসা' },
  { id: 'hot', name: 'চলতি শব্দ রঙিন' },
  { id: 'chunk', name: 'দুই-তিন শব্দ করে' },
  { id: 'type', name: 'টাইপ হওয়া' },
]

/** How the subtitles look; what is not set is the design's own. */
export interface SubLook {
  style: string
  size: number
  /** 0 = at the bottom, 1 = at the top of the picture. */
  y?: number
  color?: string
  accent?: string
  plate?: string
  move?: SubMove
}
export const SUB_SIZE = { min: 0.5, max: 2.5 }

export function normalizeSubLook(o: any): SubLook {
  const hex = (v: unknown) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : undefined)
  const n = (v: unknown, a: number, b: number, z: number) => (Number.isFinite(Number(v)) && v !== null && v !== undefined ? Math.min(b, Math.max(a, Number(v))) : z)
  const y = n(o?.y, 0, 1, 0)
  const move = SUB_MOVES.find((m) => m.id === o?.move)?.id
  return {
    style: subDesign(o?.style).id,
    size: n(o?.size, SUB_SIZE.min, SUB_SIZE.max, 1),
    ...(y > 0.005 ? { y } : {}),
    ...(hex(o?.color) ? { color: hex(o.color) } : {}),
    ...(hex(o?.accent) ? { accent: hex(o.accent) } : {}),
    ...(hex(o?.plate) ? { plate: hex(o.plate) } : {}),
    ...(move ? { move } : {}),
  }
}

// the look used last on this device dresses the next project's subtitles
const KEY = 'meeha-studio3:subs'
export function lastSubLook(): SubLook {
  try {
    return normalizeSubLook(JSON.parse(localStorage.getItem(KEY) || '{}'))
  } catch {
    return normalizeSubLook({})
  }
}
export function keepSubLook(x: SubLook) {
  try {
    localStorage.setItem(KEY, JSON.stringify(normalizeSubLook(x)))
  } catch {
    // private mode: not remembered
  }
}
