/**
 * r71 (Hafiz: "দুই জনের কল রেকর্ড দিয়ে ভিডিও") — a recorded call as a video: a picture on each
 * side, sound waves that follow the recording, and light on whoever is speaking.
 *
 * What was heard in the recording (levels, who speaks when) is kept with the file, so a call cut
 * into pieces still has one list of turns; how it looks is kept with the clip.
 */
export type Who = 0 | 1 | 2
export interface Turn {
  /** Second of the recording from which this person speaks, until the next turn. */
  t: number
  who: Who
  /** What is said, shown on the screen when it is filled in. */
  text: string
}
export interface CallTalk {
  /** Loudness ten times a second, one letter each ('0' = silence … 63 steps). */
  levels: string
  turns: Turn[]
  /** How the turns were found: each person on a channel of their own, by voice, or not at all. */
  how: 'channels' | 'voice' | 'none'
  /** 0..1, how clearly the two were told apart. */
  sure: number
}
export const LEVELS_PER_SEC = 10

export interface Caller {
  name: string
  role: string
  photo: string
  color: string
  /** The face is not to be recognised. */
  hide: boolean
  x: number
  y: number
  z: number
}
export interface CallData {
  style: CallStyle
  wave: CallWave
  waveAt: 'mid' | 'low'
  bg: string
  kicker: string
  title: string
  note: string
  a: Caller
  b: Caller
  /** 0..1: how much the light follows the one who speaks. */
  light: number
  player: boolean
  lines: boolean
}

export type CallStyle = 'split' | 'slant' | 'round' | 'cards' | 'phones' | 'stage' | 'tv' | 'tape' | 'file' | 'focus' | 'chat' | 'neon'
export const CALL_STYLES: { id: CallStyle; name: string; hint: string; bg: string }[] = [
  { id: 'split', name: 'মুখোমুখি', hint: 'দুই পাশে পর্দাজোড়া দুই ছবি, মাঝে ঢেউ', bg: '#0B1420' },
  { id: 'slant', name: 'কোনাকুনি ভাগ', hint: 'তেরছা দাগে দুই পক্ষ, উত্তেজনার খবরে', bg: '#14110A' },
  { id: 'round', name: 'গোল ছবি', hint: 'গোল ছবির চারপাশে কথার তালে বলয়', bg: '#0B2746' },
  { id: 'cards', name: 'কার্ড', hint: 'দুই কার্ড, যিনি বলছেন তাঁরটি এগিয়ে আসে', bg: '#16213A' },
  { id: 'phones', name: 'দুই ফোন', hint: 'কল চলছে এমন দুটি ফোনের পর্দা', bg: '#1B2A41' },
  { id: 'stage', name: 'স্পটলাইট', hint: 'অন্ধকার মঞ্চ, বক্তার ওপর আলো পড়ে', bg: '#07090D' },
  { id: 'tv', name: 'টিভি ফোনো', hint: 'চ্যানেলের ফোনালাপের মতো দুই জানালা', bg: '#062A55' },
  { id: 'tape', name: 'টেপ রেকর্ডার', hint: 'মাঝে ক্যাসেট ঘোরে, দুই পাশে ছবি', bg: '#2A1B14' },
  { id: 'file', name: 'তদন্তের ফাইল', hint: 'কাগজের ওপর পিন করা ছবি, কালির ঢেউ', bg: '#E9E1D0' },
  { id: 'focus', name: 'বক্তা বড়', hint: 'যিনি বলছেন তাঁর ছবি বড় হয়, অন্যটি ছোট', bg: '#101826' },
  { id: 'chat', name: 'ভয়েস মেসেজ', hint: 'কথাগুলো চ্যাটের বুদ্‌বুদ হয়ে আসে, রিলের জন্য', bg: '#0E1B24' },
  { id: 'neon', name: 'নিয়ন', hint: 'অন্ধকারে রঙিন আলোর রেখা', bg: '#0A0714' },
]
export type CallWave = 'bars' | 'blocks' | 'line' | 'dots' | 'ribbon'
export const CALL_WAVES: { id: CallWave; name: string }[] = [
  { id: 'bars', name: 'দণ্ড' },
  { id: 'blocks', name: 'ইকুয়ালাইজার' },
  { id: 'line', name: 'রেখা' },
  { id: 'dots', name: 'ফোঁটা' },
  { id: 'ribbon', name: 'ফিতা' },
]
export const CALL_BGS = ['#0B1420', '#0B2746', '#16213A', '#07090D', '#14110A', '#3A0D12', '#0D2B1E', '#2A1238', '#E9E1D0', '#F4F7FB']

export const newCaller = (color: string): Caller => ({ name: '', role: '', photo: '', color, hide: false, x: 0.5, y: 0.35, z: 1 })
export const newCall = (d: Partial<CallData> = {}): CallData => ({ style: 'split', wave: 'bars', waveAt: 'mid', bg: CALL_STYLES[0].bg, kicker: 'ফোনালাপ', title: '', note: '', a: newCaller('#38BDF8'), b: newCaller('#FFC20E'), light: 0.8, player: true, lines: true, ...d })

/* eslint-disable @typescript-eslint/no-explicit-any */
const str = (v: any, n: number, d = '') => (typeof v === 'string' ? v.slice(0, n) : d)
const num = (v: any, d: number, a: number, b: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : d)
const hex = (v: any, d: string) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : d)
const caller = (c: any, color: string, has: (id: string) => boolean): Caller => ({ name: str(c?.name, 80), role: str(c?.role, 120), photo: has(str(c?.photo, 24)) ? c.photo : '', color: hex(c?.color, color), hide: !!c?.hide, x: num(c?.x, 0.5, 0, 1), y: num(c?.y, 0.35, 0, 1), z: num(c?.z, 1, 1, 4) })
export function readCall(o: any, has: (id: string) => boolean): CallData {
  const d = newCall()
  const style = CALL_STYLES.find((s) => s.id === o?.style) ?? CALL_STYLES[0]
  return { style: style.id, wave: CALL_WAVES.find((w) => w.id === o?.wave)?.id ?? 'bars', waveAt: o?.waveAt === 'low' ? 'low' : 'mid', bg: hex(o?.bg, style.bg), kicker: str(o?.kicker, 60), title: str(o?.title, 300), note: str(o?.note, 200), a: caller(o?.a, d.a.color, has), b: caller(o?.b, d.b.color, has), light: num(o?.light, 0.8, 0, 1), player: o?.player !== false, lines: o?.lines !== false }
}
export function readTalk(o: any): CallTalk | undefined {
  if (!o || typeof o.levels !== 'string') return undefined
  return {
    levels: o.levels.slice(0, 144_000),
    turns: tidyTurns((Array.isArray(o.turns) ? o.turns : []).slice(0, 3000).map((x: any) => ({ t: num(x?.t, 0, 0, 86400), who: x?.who === 1 ? 1 : x?.who === 2 ? 2 : 0, text: str(x?.text, 400) }))),
    how: o.how === 'channels' || o.how === 'voice' ? o.how : 'none',
    sure: num(o.sure, 0, 0, 1),
  }
}
/* eslint-enable */

/** In order, starting at 0, neighbours of one person joined (unless both have words). */
export function tidyTurns(list: Turn[]): Turn[] {
  const out: Turn[] = []
  for (const x of [...list].sort((a, b) => a.t - b.t)) {
    const last = out[out.length - 1]
    if (last && last.who === x.who && !(last.text && x.text)) last.text ||= x.text
    else if (last && x.t - last.t < 0.05) out[out.length - 1] = { ...x, text: x.text || last.text }
    else out.push({ ...x })
  }
  if (!out.length) out.push({ t: 0, who: 0, text: '' })
  out[0].t = 0
  return out
}
/** From `t` to the next turn, `who` speaks. */
export function markTurn(list: Turn[], t: number, who: Who): Turn[] {
  const at = Math.round(t * 20) / 20
  return tidyTurns([...list.filter((x) => Math.abs(x.t - at) > 0.15 || x.t === 0), { t: at, who, text: '' }])
}

export const turnAt = (list: Turn[], t: number): number => {
  let [a, b] = [0, list.length - 1]
  while (a < b) {
    const m = (a + b + 1) >> 1
    if (list[m].t <= t) a = m
    else b = m - 1
  }
  return a
}
/** 0..1 loudness of the recording at second `t`. */
export function levelAt(talk: CallTalk | undefined, t: number): number {
  if (!talk?.levels || t < 0) return 0
  const i = t * LEVELS_PER_SEC - 0.5
  const k = Math.floor(i)
  const v = (n: number) => (n < 0 || n >= talk.levels.length ? 0 : (talk.levels.charCodeAt(n) - 48) / 63)
  return v(k) + (v(k + 1) - v(k)) * (i - k)
}
/** How much each of the two is speaking now, 0..1, changing softly. */
export function speaking(talk: CallTalk | undefined, t: number): [number, number] {
  if (!talk) return [0, 0]
  let [a, b, loud] = [0, 0, 0]
  const N = 8
  for (let i = 0; i < N; i++) {
    // a little ahead, so the light is on when the first word is heard
    const at = Math.max(0, t + 0.15 - i * 0.07)
    const who = talk.turns[turnAt(talk.turns, at)]?.who ?? 0
    if (who !== 1) a += 1 / N
    if (who !== 0) b += 1 / N
  }
  for (let i = 0; i < 7; i++) loud = Math.max(loud, levelAt(talk, t + 0.2 - i * 0.1))
  const on = Math.min(1, loud * 5)
  return [a * on, b * on]
}
