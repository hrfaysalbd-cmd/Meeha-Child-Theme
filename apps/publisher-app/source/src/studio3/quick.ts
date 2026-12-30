/**
 * r71 (Hafiz: "ইমেজ এবং ভিডিও সাথে লেখা যুক্ত করে দ্রুত সময়ে প্রফেশনাল ভিডিও") — pictures, clips and a
 * script become a finished edit in one go: scenes long enough to read, moving pictures that keep
 * their sides, captions, an opening and a closing design, the news frame, logo and music. What
 * comes out is an ordinary project, so every part of it can still be changed by hand.
 */
import { autoColour, cancelled, photoFile, put, WALK, type NewsParts } from './actions'
import { boxOf, videoArea } from './compose'
import { canvasOf, DEFAULT_TEXT, insertAt, mainTrack, newClip, onTrack, projectEnd, snapFrame, uid, type AnimId, type Clip, type MediaItem, type Project, type TextProps, type TransId } from './model'
import { cutLines } from './lines'
import type { Studio } from './store'
import { moClip, newBrand, templateClips, TEMPLATES } from './ui/things'
import { digits, tr } from './i18n'
import { alignCuts, pausesOf, type Pause } from './voice'

export type QuickId = 'daily' | 'breaking' | 'reel' | 'story' | 'probe' | 'explain' | 'bulletin' | 'tribute'
interface Style {
  id: QuickId
  name: string
  hint: string
  colors: [string, string]
  look?: string
  open: string
  close?: string
  trans: TransId[]
  text: Partial<TextProps>
  anims: AnimId[]
  music: string
}
export const QUICK_STYLES: Style[] = [
  { id: 'daily', name: 'প্রতিদিনের খবর', hint: 'নীল ফ্রেম, লাইন ধরে পট্টি', colors: ['#025AB2', '#FFFFFF'], look: 'daily', open: 'sweep', close: 'follow', trans: ['x-fade', 'x-left'], text: { bgOn: true, bgPerLine: true, bg: '#0B2746', align: 'left', shadow: false, lineH: 1.45, size: 0.056 }, anims: ['left', 'up'], music: 'signature' },
  { id: 'breaking', name: 'ব্রেকিং', hint: 'লাল ফ্রেম, দ্রুত কাট, জরুরি সুর', colors: ['#CC2A1F', '#FFC20E'], look: 'breaking', open: 'slam', close: 'follow', trans: ['x-zoom', 'x-glitch', 'x-left'], text: { font: 'display', bgOn: true, bgPerLine: true, bg: '#A3160E', align: 'left', shadow: false, lineH: 1.42, size: 0.062 }, anims: ['wipe', 'left'], music: 'urgent' },
  { id: 'reel', name: 'রিল', hint: 'ফ্রেম ছাড়া, মাঝে মোটা লেখা', colors: ['#14110A', '#FFC20E'], open: 'slabs', close: 'swipeup', trans: ['x-up', 'x-zoom', 'x-spin'], text: { font: 'display', strokeW: 0.1, stroke: '#000000', lineH: 1.24, size: 0.092, align: 'center' }, anims: ['pop', 'words'], music: 'reel' },
  { id: 'story', name: 'মানুষের গল্প', hint: 'ধীর ছবি, নরম লেখা, আশার সুর', colors: ['#8C6A3A', '#FDE68A'], look: 'human', open: 'outline', close: 'thanks', trans: ['x-fade', 'x-blur'], text: { bold: false, accent: '#FDE68A', lineH: 1.4, size: 0.062, align: 'center' }, anims: ['blur', 'words'], music: 'hope' },
  { id: 'probe', name: 'অনুসন্ধান', hint: 'গাঢ় ফ্রেম, টাইপ হওয়া লেখা', colors: ['#111C2B', '#22C55E'], look: 'probe', open: 'typing', close: 'follow', trans: ['x-black', 'x-glitch'], text: { bgOn: true, bg: '#000000', align: 'left', shadow: false, lineH: 1.4, size: 0.052, accent: '#8FE0AE', radius: 0.08 }, anims: ['type'], music: 'probe' },
  { id: 'explain', name: 'সহজ ব্যাখ্যা', hint: 'সাদা পট্টি, প্রশ্ন দিয়ে শুরু', colors: ['#0E7490', '#FFFFFF'], look: 'explain', open: 'question', close: 'commentask', trans: ['x-left', 'x-up'], text: { bgOn: true, bg: '#FFFFFF', color: '#0B2746', accent: '#C8102E', align: 'left', shadow: false, lineH: 1.38, size: 0.056, radius: 0.18 }, anims: ['up', 'zoom'], music: 'explainer' },
  { id: 'bulletin', name: 'টিভি বুলেটিন', hint: 'সোনালি স্ল্যাব, চ্যানেলের মতো', colors: ['#0B2746', '#F2B01E'], look: 'bulletin', open: 'justin', close: 'thanks', trans: ['x-wipe', 'x-fade'], text: { bgOn: true, bgPerLine: true, bg: '#F2B01E', color: '#14110A', accent: '#A3160E', align: 'left', shadow: false, lineH: 1.45, size: 0.054 }, anims: ['wipe'], music: 'bulletin' },
  { id: 'tribute', name: 'শোক ও স্মরণ', hint: 'শান্ত ফ্রেম, ধীর পিয়ানো, শব্দ ইফেক্ট নেই', colors: ['#3A4452', '#E5E7EB'], look: 'mourn', open: 'outline', trans: ['x-fade'], text: { bold: false, lineH: 1.42, size: 0.058, align: 'center' }, anims: ['fade'], music: 'condolence' },
]

const DRESS: Clip['type'][] = ['frame', 'brand', 'ad', 'progress', 'music']
export type Pace = 'slow' | 'normal' | 'fast'
/** Letters read in a second, the least a scene stays, and the least one picture stays. */
const PACE: Record<Pace, { cps: number; min: number; pic: number }> = { slow: { cps: 11, min: 4.2, pic: 2.8 }, normal: { cps: 14, min: 3.2, pic: 2.1 }, fast: { cps: 18, min: 2.3, pic: 1.4 } }

/** Numbers with their unit take the second colour; what the desk marked by hand is left alone. */
export const markNumbers = (s: string) => (s.includes('**') ? s : s.replace(/(^|\s)([০-৯\d][০-৯\d,.]*(?:%|টি|জন|টা)?(?:\s(?:জন|টাকা|কোটি|লাখ|হাজার|শতাংশ|বছর|দিন|মাস|ঘণ্টা|মিনিট|কিলোমিটার|কেজি|টন)(?=\s|$))?)(?=\s|$)/g, '$1**$2**'))

export interface QuickPlan {
  media: string[]
  title: string
  script: string
  style: QuickId
  pace: Pace
  /** Whole pictures over a blurred back, or the screen filled with the sides cut. */
  whole: boolean
  light: boolean
  /** The clips' own sound. */
  sound: boolean
  opening: boolean
  /** A recorded voice: the scenes are spread over its length. */
  voice: string
  fresh: boolean
  /** r76: the timeline already wears a preset (frame, logo, music …): the style's own frame stays away. */
  dressed?: boolean
  /** r76: scenes made elsewhere (a bulletin). */
  scenes?: Scene[]
  /** r76: nothing is played or said at the end: the caller does. */
  silent?: boolean
  /** The preset has its own end card. */
  noClose?: boolean
}

export interface Scene {
  line: string
  ids: string[]
  dur: number
}
export function planScenes(p: Project, o: QuickPlan, pauses?: Pause[]): Scene[] {
  if (o.scenes) return o.scenes
  const lines = cutLines(o.script)
  const k = PACE[o.pace]
  const ids = o.media.filter((id) => p.media.some((m) => m.id === id && m.kind !== 'audio'))
  if (!ids.length) return []
  const n = Math.max(1, lines.length)
  const scenes: Scene[] = lines.length ? lines.map((line, i) => ({ line, ids: ids.length >= n ? ids.filter((_, j) => Math.floor((j * n) / ids.length) === i) : [ids[i % ids.length]], dur: 0 })) : ids.map((id) => ({ line: '', ids: [id], dur: 0 }))
  for (const s of scenes) s.dur = Math.max(k.min, s.line ? 1.1 + s.line.length / k.cps : 0, s.ids.length * k.pic)
  const voice = p.media.find((m) => m.id === o.voice)
  if (voice?.duration) {
    const sum = scenes.reduce((a, s) => a + s.dur, 0)
    for (const s of scenes) s.dur = Math.max(1, (s.dur / sum) * voice.duration)
    if (pauses?.length && scenes.length > 1) {
      // r76: a scene ends where the speaker stops for breath
      let t = 0
      const { cuts } = alignCuts(scenes.slice(0, -1).map((s) => (t += s.dur)), pauses, voice.duration)
      const marks = [0, ...cuts, voice.duration]
      scenes.forEach((s, i) => (s.dur = marks[i + 1] - marks[i]))
    }
  }
  for (const s of scenes) s.dur = snapFrame(s.dur)
  return scenes
}
export const planLength = (p: Project, o: QuickPlan) => planScenes(p, o).reduce((a, s) => a + s.dur, 0)

/** The pictures of one scene, end to end; a clip that is too short is followed by the next picture. */
function shots(p: Project, sc: Scene, at: number, used: Map<string, number>, all: string[], o: QuickPlan, st: Style, first: number): Clip[] {
  const out: Clip[] = []
  let left = sc.dur
  let t = at
  const share = sc.dur / sc.ids.length
  for (let i = 0; left > 0.05 && i < 40; i++) {
    const id = sc.ids[i] ?? all[(all.indexOf(sc.ids[sc.ids.length - 1]) + 1 + i - sc.ids.length) % all.length]
    const m = p.media.find((x) => x.id === id) as MediaItem
    const last = i >= sc.ids.length - 1
    let dur = last ? left : Math.min(left, share)
    let from = 0
    if (m.kind === 'video') {
      from = used.get(id) ?? 0
      if (m.duration - from < 1) from = 0
      dur = Math.min(dur, Math.max(0.3, m.duration - from))
      used.set(id, from + dur)
    }
    // no sliver of a picture at the end of a scene
    if (left - dur < 0.5 && m.kind === 'image') dur = left
    dur = snapFrame(dur)
    if (dur <= 0) break
    const n = first + out.length
    out.push(newClip(m.kind === 'image' ? 'image' : 'video', { media: id, start: t, dur, in: from, vol: m.kind === 'video' ? (o.sound ? 1 : 0) : 1, fit: o.whole ? 'blur' : 'cover', motion: m.kind === 'image' ? WALK[n % WALK.length] : 'still', trans: n ? st.trans[n % st.trans.length] : 'none', transDur: Math.min(0.6, dur / 3) }))
    t = snapFrame(t + dur)
    left -= dur
  }
  return out
}

export async function makeQuick(s: Studio, o: QuickPlan) {
  const st = QUICK_STYLES.find((x) => x.id === o.style)!
  const spoken = o.voice ? s.bank.files.get(o.voice) : undefined
  const scenes = planScenes(s.p, o, spoken ? await pausesOf(spoken).catch(() => []) : undefined)
  if (!scenes.length) throw new Error(tr('আগে অন্তত একটি ছবি বা ভিডিও বাছুন।'))
  const before = s.p
  const main = mainTrack(before)
  if (main.locked) throw new Error(tr('মূল সারির তালা খুলে আবার চেষ্টা করুন।'))
  const ids = o.media.filter((id) => before.media.some((m) => m.id === id && m.kind !== 'audio'))
  const { w: W, h: H } = canvasOf(before.canvas)
  const title = o.title.trim() || before.name
  const made: string[] = []
  s.edit((p0) => {
    // the logo, watermark and advertisements of the desk stay; the rest makes room
    let p: Project = o.fresh ? { ...p0, clips: p0.clips.filter((c) => (o.dressed ? DRESS.includes(c.type) : !c.tpl && (c.type === 'brand' || c.type === 'ad'))) } : p0
    // they run as long as the new video does; what is put in below would only make them longer
    const kept = o.fresh ? p.clips : []
    if (o.fresh) p = { ...p, clips: [] }
    const at0 = o.fresh ? 0 : onTrack(p, main.id).reduce((a, c) => Math.max(a, c.start + c.dur), 0)
    const used = new Map<string, number>()
    const row: Clip[] = []
    const marks: { line: string; start: number; dur: number }[] = []
    let t = at0
    for (const sc of scenes) {
      const list = shots(p, sc, t, used, ids, o, st, row.length)
      const long = list.reduce((a, c) => a + c.dur, 0)
      marks.push({ line: sc.line, start: t, dur: long })
      row.push(...list)
      t = snapFrame(t + long)
    }
    if (at0 > 0.05 && row[0]) row[0] = { ...row[0], trans: st.trans[0] }
    p = insertAt(p, at0, row)
    made.push(...row.map((c) => c.id))
    const end = t
    p = { ...p, clips: [...p.clips, ...kept.map((c) => (c.start < 0.1 ? { ...c, dur: end } : { ...c, start: Math.min(c.start, Math.max(0, end - c.dur)), dur: Math.min(c.dur, end) }))] }
    if (o.dressed) p = { ...p, clips: p.clips.map((c) => (c.frame ? { ...c, frame: { ...c.frame, title } } : c)) }
    const look = o.dressed ? undefined : TEMPLATES.find((x) => x.id === st.look)
    if (o.fresh && look) {
      const extra = templateClips(look, p)
        .filter((c) => c.type !== 'graphic' && c.type !== 'lower' && c.type !== 'music')
        .map((c) => (c.frame ? { ...c, frame: { ...c.frame, title } } : c))
      p = put(p, extra)
    }
    if (o.fresh && !p.clips.some((c) => c.brand?.kind === 'logo')) p = put(p, [newClip('brand', { dur: end, brand: newBrand(), tpl: true })])
    if (!p.clips.some((c) => c.type === 'music')) p = put(p, [newClip('music', { dur: Math.max(1, end), music: st.music as Clip['music'], vol: o.voice || o.sound ? 0.22 : 0.4, fadeIn: 0.8, fadeOut: 2, tpl: !o.dressed })])
    else p = { ...p, clips: p.clips.map((c) => (c.type === 'music' && Math.abs(c.start + c.dur - at0) < 0.1 ? { ...c, dur: end - c.start } : c)) }
    const voice = p.media.find((m) => m.id === o.voice)
    if (voice) p = put(p, [newClip('audio', { media: voice.id, start: at0, dur: Math.max(0.3, Math.floor(voice.duration * 30) / 30) })])

    const frame = p.clips.find((c) => c.frame)
    const area = videoArea(p, frame?.frame ? frame : undefined)
    const tall = H > W
    const hush = st.id === 'tribute'
    const openLen = o.opening ? Math.min(3.2, Math.max(2.2, (marks[0]?.dur ?? 3) * 0.6)) : 0
    const words: Clip[] = []
    marks.forEach((m, i) => {
      if (!m.line) return
      // the opening has the screen to itself first
      const wait = i === 0 && o.opening ? Math.min(openLen - 0.2, m.dur * 0.55) : 0.25
      const text: TextProps = { ...DEFAULT_TEXT, ...st.text, text: markNumbers(m.line), size: (st.text.size ?? 0.056) * (tall ? 0.94 : 1) }
      const dur = snapFrame(Math.max(0.8, m.dur - wait - 0.12))
      const c = newClip('text', { start: snapFrame(m.start + wait), dur, x: (area.x + area.w * 0.05) / W, y: 0.5, w: (area.w * (st.look || tall ? 0.9 : 0.8) + (st.look || tall ? 0 : area.w * 0.1)) / W, h: 0.1, animIn: st.anims[i % st.anims.length], animInDur: ['words', 'type'].includes(st.anims[i % st.anims.length]) ? Math.min(1.6, dur * 0.4) : 0.45, animOut: 'fade', animOutDur: 0.25, text })
      const high = boxOf(p, c).h
      // a phone's own buttons and caption cover the lowest part of a reel
      const foot = area.y + area.h * (st.look ? 0.95 : tall ? 0.74 : 0.92)
      words.push({ ...c, y: Math.max(area.y + area.h * 0.05, foot - high) / H })
    })
    // words over a bare picture need something dark behind them
    const shade = !st.text.bgOn && words.length ? newClip('shape', { start: at0, dur: end - at0, x: area.x / W, y: (area.y + area.h * 0.45) / H, w: area.w / W, h: (area.h * 0.55) / H, opacity: 0.8, shape: { kind: 'gradient', color: '#000000', filled: true, label: '', angle: 0 } }) : null
    p = put(p, words)
    const within = (c: Clip): Clip => {
      const b = boxOf(p, c, frame)
      if (c.w === 1 && c.h === 1) return c
      const z = Math.min(1, (area.w * 0.92) / b.w, (area.h * 0.8) / b.h)
      const [w, h] = [b.w * z, b.h * z]
      return { ...c, w: w / W, h: h / H, x: Math.min(area.x + area.w * 0.96 - w, Math.max(area.x + area.w * 0.04, st.id === 'reel' || tall ? area.x + (area.w - w) / 2 : b.x)) / W, y: Math.min(area.y + area.h * 0.95 - h, Math.max(area.y + area.h * 0.05, b.y)) / H }
    }
    const sound = !hush
    const more: Clip[] = []
    if (o.opening) {
      const kick: Record<string, Partial<NonNullable<Clip['mo']>>> = { sweep: { text: title, sub: 'আজকের খবর' }, slam: {}, slabs: { text: cutLines(title, 18).slice(0, 4).join('\n') }, typing: { text: title, sub: 'অনুসন্ধান' }, question: { text: title, sub: 'সহজ করে জানুন' }, justin: { text: title, sub: 'শিরোনাম' }, outline: { text: title, sub: st.id === 'story' ? 'মানুষের গল্প' : 'শ্রদ্ধা ও স্মরণ' } }
      more.push(within({ ...moClip(st.open, p, { ...kick[st.open], sound }), start: at0 + 0.15, dur: snapFrame(openLen) }))
    }
    if (st.close && !o.noClose && end - at0 > 9) {
      const len = st.close === 'thanks' ? 2.6 : 3
      more.push(within({ ...moClip(st.close, p, { sound }), start: snapFrame(end - len), dur: len }))
    }
    if (st.close && !o.noClose && end - at0 > 9) {
      // the last line steps aside for the closing
      const len = st.close === 'thanks' ? 2.6 : 3
      p = { ...p, clips: p.clips.flatMap((c) => (words.some((x) => x.id === c.id) && c.type === 'text' && c.start + c.dur > end - len ? (end - len - c.start > 1.2 ? [{ ...c, dur: snapFrame(end - len - c.start) }] : []) : [c])) }
    }
    p = put(p, more)
    if (!shade) return p
    // the shade lies right on the picture, under every word
    const i = p.tracks.findIndex((x) => x.id === main.id)
    const over = p.tracks[i - 1]
    const free = over?.kind === 'visual' && !over.locked && !over.hidden && !p.clips.some((c) => c.track === over.id && c.start < end && c.start + c.dur > at0)
    const under = free ? over : { ...main, id: uid(), name: 'ছায়া', magnet: false, locked: false, hidden: false, muted: false }
    return { ...p, tracks: free ? p.tracks : [...p.tracks.slice(0, i), under, ...p.tracks.slice(i)], clips: [...p.clips, { ...shade, track: under.id }] }
  })
  if (o.light) {
    try {
      await autoColour(s, made)
    } catch (e) {
      if (cancelled(e)) throw e
      // the edit is made either way; the light can be set by hand
    }
  }
  s.asOneStep(before)
  s.select([])
  if (o.silent) return
  s.player.seek(o.fresh ? 0 : Math.max(0, projectEnd(before)))
  s.notify({ text: digits(tr('ভিডিও সাজানো হয়েছে, {0} সেকেন্ড। চালিয়ে দেখে যা দরকার বদলান।', Math.round(projectEnd(s.p) - (o.fresh ? 0 : projectEnd(before))))), action: { label: tr('ফিরিয়ে আনুন'), run: () => s.undo() } })
  void s.player.play()
}

/** The pictures of a news into the project, for the quick video. */
export async function newsPictures(s: Studio, news: NewsParts, most: number, at: (r: number) => void, signal: AbortSignal): Promise<string[]> {
  const out: string[] = []
  const list = news.photos.slice(0, most)
  for (let i = 0; i < list.length; i++) {
    try {
      const m = await s.takeOne(await photoFile(list[i], i + 1, signal), ['image'])
      if (m) out.push(m.id)
    } catch (e) {
      if (signal.aborted) throw e
    }
    at((i + 1) / list.length)
  }
  return out
}
