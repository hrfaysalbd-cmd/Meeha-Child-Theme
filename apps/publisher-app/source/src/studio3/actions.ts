/** r67 — the studio's one-press jobs: cut by time, hook, bleep, freeze, replay, silence, ad break, subtitles, news from a link. */
import { AdminPostsApi, CarouselApi, downloadMediaFile, PhotocardApi, type AdminPost } from '../lib/api'
import { AnalysisCancelled, reframeTrack, waveformPeaks, type Waveform } from '../lib/videoEdit/analyse'
import { AUTOCUT_DEFAULTS, findSilences, type AutoCutSensitivity } from '../lib/videoEdit/autocut'
import { LIMITS, type BleepSound, type SubLine } from '../lib/videoEdit/config'
import { adCards } from '../lib/videoEdit/adCards'
import { grabFrame } from '../lib/videoEdit/thumb'
import { frameAt, isFull, srcTime, videoArea } from './compose'
import { decodeImage, PEAKS_PER_SEC } from './media'
import {
  bodyEnd,
  canvasOf,
  clipEnd,
  cutRanges,
  DEFAULT_TEXT,
  FPS,
  INFO_COLORS,
  INFO_KINDS,
  insertAt,
  insertClip,
  isMix,
  joinRanges,
  keepRanges,
  mainTrack,
  mediaOf,
  MOTIONS,
  newClip,
  onTrack,
  projectEnd,
  sceneDur,
  sliceMain,
  snapFrame,
  trimClip,
  uid,
  type Clip,
  type InfoKind,
  type MediaItem,
  type NewsRef,
  type Project,
  type TransId,
  hasSource,
} from './model'
import type { Studio } from './store'
import { lastSubLook } from './subs'
import { GRAPHIC_THINGS, templateClips, TEMPLATES, type Template } from './ui/things'
import { digits, tr } from './i18n'
import { keepVersion } from './versions'

export type Span = [number, number]

const main = (p: Project) => onTrack(p, mainTrack(p).id)
export const put = (p: Project, clips: Clip[]) => clips.reduce((q, c) => insertClip(q, c, null, c.start), p)

/** Covered faces and bleeped words inside [a, b), as copies starting at `off`: a repeated part must stay covered too. */
function covers(p: Project, a: number, b: number, off: number, slow = 1): Clip[] {
  return p.clips
    .filter((c) => (c.type === 'blur' || c.type === 'bleep') && c.start < b - 1e-3 && clipEnd(c) > a + 1e-3)
    .map((c) => {
      const from = Math.max(a, c.start)
      const to = Math.min(b, clipEnd(c))
      return { ...structuredClone(c), id: uid(), start: snapFrame(off + (from - a) * slow), dur: snapFrame((to - from) * slow) }
    })
}

// ---- cutting ----

export function cutTimes(s: Studio, spans: Span[], keep: boolean) {
  const list = joinRanges(spans.filter(([a, b]) => Math.abs(b - a) > 0.05))
  if (!list.length) {
    s.notify({ text: tr('কোথা থেকে কোথা পর্যন্ত, সময় দুটি দিন।') })
    return false
  }
  const before = projectEnd(s.p)
  s.edit((p) => (keep ? keepRanges(p, list) : cutRanges(p, list)))
  const after = projectEnd(s.p)
  if (before - after < 0.01) {
    s.notify({ text: tr('এই সময়ে কাটার মতো কিছু নেই।') })
    return false
  }
  s.mark([])
  s.player.seek(Math.min(after, keep ? 0 : list[0][0]))
  s.notify({ text: tr('{0} সেকেন্ড বাদ গেছে।', (before - after).toFixed(1)).replace(/[0-9]/g, (d) => '০১২৩৪৫৬৭৮৯'[Number(d)]), action: { label: tr('ফিরিয়ে আনুন'), run: () => s.undo() } })
  return true
}

const waves = new WeakMap<File, Promise<Waveform | null>>()
/** Pauses of the main video, in the project's own times. */
export async function silences(s: Studio, sensitivity: AutoCutSensitivity, minSilence: number, at: (r: number) => void, signal: AbortSignal): Promise<Span[]> {
  const list = main(s.p).filter((c) => c.type === 'video' && c.vol > 0 && mediaOf(s.p, c)?.hasAudio)
  const out: Span[] = []
  let heard = 0
  for (let i = 0; i < list.length; i++) {
    const c = list[i]
    const f = s.bank.files.get(c.media!)
    if (!f) continue
    let w = waves.get(f)
    if (!w) {
      w = waveformPeaks(f, signal, (r) => at((i + r) / list.length))
      waves.set(f, w)
      w.catch(() => waves.delete(f))
    }
    const wave = await w
    if (!wave) continue
    const r = findSilences(wave, c.in, c.in + c.dur * c.speed, { ...AUTOCUT_DEFAULTS, sensitivity, minSilence: minSilence * c.speed })
    if (r.usable) heard++
    for (const x of r.cuts) out.push([c.start + (x.from - c.in) / c.speed, c.start + (x.to - c.in) / c.speed])
  }
  if (!list.length) throw new Error(tr('মূল সারিতে শব্দসহ কোনো ভিডিও নেই।'))
  if (!heard) throw new Error(tr('কথা আর নীরবতার তফাত ধরা যাচ্ছে না। পেছনে টানা গান বা একটানা শব্দ থাকলে এমন হয়।'))
  return joinRanges(out)
}

// ---- hook ----

/** Where a small corner tag sits: the top left, or inside the picture's lower left when a news frame has its title up there. */
function tagSpot(p: Project, t: number): { x: number; y: number } {
  const f = frameAt(p, t)
  if (!f?.frame) return { x: 0.05, y: p.canvas === '9:16' ? 0.12 : 0.06 }
  const { w, h } = canvasOf(p.canvas)
  const r = videoArea(p, f)
  return { x: r.x / w + 0.03, y: (r.y + r.h * 0.84) / h - 0.05 }
}

export interface HookOptions {
  trans: TransId
  tag: string
  zoom: boolean
}
/** Copies the best moments to the very front. The parts stay where they were as well. */
export function makeHook(s: Studio, spans: Span[], o: HookOptions) {
  const parts = spans.filter(([a, b]) => b - a > 0.2)
  const p0 = s.p
  const add: Clip[] = []
  const over: Clip[] = []
  let off = 0
  for (const [a, b] of parts) {
    const cut = sliceMain(p0, a, b)
    cut.forEach((c, i) => {
      if (o.zoom && c.type === 'video') c.zoom = Math.min(5, c.zoom * 1.1)
      if (!i && add.length) c.trans = o.trans
    })
    over.push(...covers(p0, a, b, off))
    add.push(...cut)
    off += cut.reduce((n, c) => n + c.dur, 0)
  }
  if (!add.length) {
    s.notify({ text: tr('আগে ভিডিওর সেরা মুহূর্তের শুরু আর শেষ দিন।') })
    return false
  }
  const len = snapFrame(off)
  s.edit((p) => {
    let q = insertAt(p, 0, add)
    const next = main(q).find((c) => c.start >= len - 0.02)
    if (next && o.trans !== 'none') q = { ...q, clips: q.clips.map((c) => (c.id === next.id ? { ...c, trans: isMix(o.trans) ? 'x-white' : 'flash' } : c)) }
    if (o.tag.trim()) over.push(newClip('text', { start: 0, dur: len, ...tagSpot(p, 0), w: 0.5, h: 0.08, animIn: 'left', animOut: 'fade', text: { ...DEFAULT_TEXT, text: o.tag.trim(), size: 0.05, bgOn: true, bg: '#C8102E', radius: 0.08, shadow: false, align: 'left' } }))
    return put(q, over)
  })
  s.mark([])
  s.player.seek(0)
  void s.player.play()
  s.notify({ text: tr('হুক ভিডিওর শুরুতে বসেছে। মূল জায়গায়ও অংশগুলো আছে।'), action: { label: tr('ফিরিয়ে আনুন'), run: () => s.undo() } })
  return true
}

// ---- bleep ----

export function addBleep(s: Studio, from: number, to: number, sound: BleepSound = 'beep') {
  const a = snapFrame(Math.max(0, Math.min(from, to)))
  const c = newClip('bleep', { start: a, dur: snapFrame(Math.max(0.2, Math.abs(to - from))), vol: 0.7, bleep: { sound } })
  s.edit((p) => insertClip(p, c, null, a))
  s.select([c.id])
}

// ---- moments ----

export const mainAt = (p: Project, t: number) => main(p).find((c) => t >= c.start - 1e-3 && t < clipEnd(c) - 1e-3)

/** The picture stands still for a while; the video goes on after it. */
export async function freeze(s: Studio, dur: number) {
  const T = snapFrame(s.player.time)
  const c = mainAt(s.p, T)
  if (c?.type !== 'video') {
    s.notify({ text: tr('লাল দাগটি ভিডিওর ওপর রাখুন, সেই দৃশ্য থেমে থাকবে।') })
    return
  }
  s.player.pause()
  const src = srcTime(c, T)
  const f = s.bank.files.get(c.media!)
  const pic = f && (await grabFrame(f, src))
  if (!pic) throw new Error(tr('দৃশ্যটি পড়া যায়নি।'))
  const cv = new OffscreenCanvas(pic.w, pic.h)
  cv.getContext('2d')!.drawImage(pic.src, 0, 0)
  const blob = await cv.convertToBlob({ type: 'image/jpeg', quality: 0.93 })
  const m = await s.takeOne(new File([blob], tr('থামা দৃশ্য {0}.jpg', Date.now().toString(36).slice(-5)), { type: 'image/jpeg' }), ['image'])
  if (!m) return
  let follow = c.follow
  if (follow) {
    const i = Math.min(follow.xs.length - 1, Math.round(src / follow.step))
    follow = { step: 1, xs: [follow.xs[i]], ys: [follow.ys[i] ?? 0.5] }
  }
  const still: Clip = { ...structuredClone(c), id: uid(), type: 'image', media: m.id, in: 0, speed: 1, dur, follow, motion: 'still', span: [0, 1], trans: 'none', animIn: 'none', animOut: 'none', fadeIn: 0, fadeOut: 0, start: T }
  s.edit((p) => insertAt(p, T, [still]))
  s.select([still.id])
}

/** The last seconds again, slowly, with a tag. */
export function replay(s: Studio, from: number, to: number, speed: number) {
  const cut = sliceMain(s.p, from, to).filter((c) => c.type === 'video')
  if (!cut.length) {
    s.notify({ text: tr('এই সময়ে মূল সারিতে ভিডিও নেই।') })
    return false
  }
  const add = cut.map((c, i) => ({ ...c, speed: Math.max(0.25, c.speed * speed), dur: snapFrame(c.dur * (c.speed / Math.max(0.25, c.speed * speed))), vol: 0, trans: (i ? 'none' : 'flash') as TransId }))
  const len = add.reduce((n, c) => n + c.dur, 0)
  const over = covers(s.p, from, to, to, len / Math.max(0.1, to - from)).filter((c) => c.type === 'blur')
  over.push(newClip('text', { start: to, dur: len, ...tagSpot(s.p, to - 0.05), w: 0.3, h: 0.08, animIn: 'left', animOut: 'fade', text: { ...DEFAULT_TEXT, text: 'রিপ্লে', size: 0.055, bgOn: true, bg: '#0B2746', radius: 0.08, shadow: false } }))
  s.edit((p) => put(insertAt(p, to, add), over))
  s.player.seek(Math.max(0, to - 0.5))
  void s.player.play()
  return true
}

export function adBreak(s: Studio, what: { media: MediaItem } | { house: string }) {
  const T = snapFrame(s.player.time)
  const scene = (id: string) => newClip('scene', { dur: sceneDur(id), scene: { id, text: '', sfx: true } })
  const ad = 'house' in what ? scene(`house-${what.house}`) : newClip(what.media.kind === 'image' ? 'image' : 'video', { media: what.media.id, dur: what.media.kind === 'image' ? 6 : Math.max(0.3, Math.floor(what.media.duration * FPS) / FPS), fit: 'contain' })
  // r70: the two cards only when they are switched on
  const add = adCards() ? [scene('ad-in'), ad, scene('ad-out')] : [ad]
  const at = T + (add.length > 1 ? add[0].dur : 0)
  const tag = newClip('text', { start: at, dur: ad.dur, x: 0.03, y: 0.04, w: 0.22, h: 0.06, animIn: 'fade', animOut: 'fade', text: { ...DEFAULT_TEXT, text: 'বিজ্ঞাপন', size: 0.034, bgOn: true, bg: '#000000', radius: 0.15, shadow: false } })
  const timer = { ...GRAPHIC_THINGS.find((t) => t.key === 'graphic-timer')!.make(10, s.p), start: at, dur: ad.dur }
  timer.graphic = { ...timer.graphic!, text: 'পরে খবর', value: Math.ceil(ad.dur) }
  s.edit((p) => put(insertAt(p, T, add), 'media' in what ? [tag, timer] : [tag]))
  s.select([ad.id])
  s.notify({ text: tr('বিজ্ঞাপন বিরতি বসেছে। খবর এর পরে আবার চলবে।'), action: { label: tr('ফিরিয়ে আনুন'), run: () => s.undo() } })
}

const isAdCard = (c: Clip) => c.type === 'scene' && (c.scene?.id === 'ad-in' || c.scene?.id === 'ad-out')
export const adCardsIn = (p: Project) => p.clips.filter(isAdCard).length
/** Takes the cards out of the breaks already made; the ads stay and everything after moves up. */
export function dropAdCards(s: Studio) {
  const gone = s.p.clips.filter(isAdCard)
  if (!gone.length) return
  s.edit((p) => cutRanges(p, joinRanges(gone.map((c) => [c.start, clipEnd(c)] as Span))))
  s.notify({ text: tr('বিরতির কার্ডগুলো বাদ গেছে, বিজ্ঞাপন আছে।'), action: { label: tr('ফিরিয়ে আনুন'), run: () => s.undo() } })
}

// ---- r70: jump cuts and the whole tidy-up ----

/** Where one take was cut and goes on, every second piece is a little closer: the jump looks like a second camera. */
export function hideJumps(p: Project, zoom = 1.12): { project: Project; n: number } {
  const row = main(p)
  const near = new Set<string>()
  let n = 0
  for (let i = 1; i < row.length; i++) {
    const [a, b] = [row[i - 1], row[i]]
    const jump = a.type === 'video' && b.type === 'video' && a.media === b.media && b.trans === 'none' && Math.abs(b.start - clipEnd(a)) < 0.05 && Math.abs(b.in - (a.in + a.dur * a.speed)) > 0.08
    if (!jump) continue
    n++
    if (!near.has(a.id)) near.add(b.id)
  }
  return { n, project: n ? { ...p, clips: p.clips.map((c) => (near.has(c.id) && c.zoom < 1.05 ? { ...c, zoom } : c)) } : p }
}

export interface TidyOptions {
  quiet: boolean
  jumps: boolean
  colour: boolean
  level: boolean
}
/** One press: pauses out, jumps hidden, light and voices evened. One undo step, and the edit before it is kept as a version. */
export async function tidyUp(s: Studio, o: TidyOptions, at: (r: number) => void, signal: AbortSignal, quiet = false): Promise<string[]> {
  const before = s.p
  if (!main(before).some((c) => c.type === 'video' || c.type === 'image')) throw new Error(tr('আগে মূল সারিতে একটি ভিডিও দিন।'))
  if (!quiet) await keepVersion(s.dir, before, tr('নিজে গোছানোর আগে'), true).catch(() => null)
  const did: string[] = []
  const skipped: string[] = []
  const number = (n: number) => digits(String(Math.round(n * 10) / 10))
  if (o.quiet) {
    try {
      const cuts = await silences(s, 'medium', 0.7, (r) => at(r * 0.6), signal)
      if (cuts.length) {
        const len = projectEnd(s.p)
        s.edit((p) => cutRanges(p, cuts))
        did.push(tr('{0} সেকেন্ড ফাঁক বাদ', number(len - projectEnd(s.p))))
      }
    } catch (e) {
      if (signal.aborted) throw e
      skipped.push(tr('ফাঁক কাটা'))
    }
  }
  if (o.jumps) {
    const r = hideJumps(s.p)
    if (r.n) {
      s.edit(() => r.project)
      did.push(tr('{0}টি জাম্প কাট ঢাকা', number(r.n)))
    }
  }
  at(0.7)
  if (o.colour) {
    try {
      await autoColour(s, main(s.p).map((c) => c.id))
      did.push(tr('আলো ও রং'))
    } catch {
      skipped.push(tr('আলো ও রং'))
    }
  }
  if (o.level) {
    if (levelVoices(s)) did.push(tr('কণ্ঠের মাত্রা'))
    else skipped.push(tr('কণ্ঠের মাত্রা'))
  }
  at(1)
  s.asOneStep(before)
  s.mark([])
  if (quiet) {
    s.notify(null)
    return did
  }
  const rest = skipped.length ? ` ${tr('করা যায়নি: {0}।', skipped.join(', '))}` : ''
  s.notify(did.length ? { text: `${tr('গোছানো হয়েছে: {0}।', did.join(', '))}${rest}`, action: { label: tr('ফিরিয়ে আনুন'), run: () => s.undo() } } : { text: `${tr('বদলানোর মতো কিছু পাওয়া যায়নি।')}${rest}` })
  return did
}

/** A wide video on a tall canvas: the picture goes along with the people in it. */
export async function followPeople(s: Studio, at: (r: number) => void, signal: AbortSignal) {
  const { w: W, h: H } = canvasOf(s.p.canvas)
  const ids = [...new Set(main(s.p).filter((c) => c.type === 'video').map((c) => c.media!))].filter((id) => {
    const m = s.p.media.find((x) => x.id === id)
    return m && m.w / Math.max(1, m.h) > (W / H) * 1.05
  })
  if (!ids.length) throw new Error(W >= H ? tr('আগে ক্যানভাস লম্বা (৯:১৬, ৪:৫ বা ১:১) করুন, তারপর এটি চালান।') : tr('মূল সারিতে চওড়া কোনো ভিডিও নেই।'))
  for (let i = 0; i < ids.length; i++) {
    const f = s.bank.light.get(ids[i]) ?? s.bank.files.get(ids[i])
    if (!f) continue
    const r = await reframeTrack(f, LIMITS.reframe, signal, (q) => at((i + q) / ids.length))
    if (!r) continue
    s.edit((p) => ({ ...p, clips: p.clips.map((c) => (c.media === ids[i] && c.type === 'video' ? { ...c, fit: 'cover' as const, motion: 'still' as const, follow: { step: r.step, xs: r.xs, ys: r.ys } } : c)) }), 'follow')
  }
  s.endGesture()
  s.notify({ text: tr('ক্যামেরা এখন মানুষকে অনুসরণ করবে। একবার চালিয়ে দেখে নিন।') })
}

/** The same transition on every join of the main row. */
export function transAll(s: Studio, id: TransId) {
  const joins = new Set(main(s.p).slice(1).map((c) => c.id))
  if (!joins.size) {
    s.notify({ text: tr('মূল সারিতে এখনো কোনো জোড়া নেই। আগে কাটুন বা আরেকটি ক্লিপ দিন।') })
    return
  }
  s.edit((p) => ({ ...p, clips: p.clips.map((c) => (joins.has(c.id) ? { ...c, trans: id } : c)) }))
}

// ---- r68: pictures in a row, several at once, sound and colour ----

export const WALK: Clip['motion'][] = ['whole', 'float', 'whole-out']
/** Chosen pictures one after another, each moving a little differently. */
export function slideshow(s: Studio, ids: string[], o: { sec: number; trans: TransId; move: boolean; at: 'end' | 'playhead' }) {
  const list = ids.map((id) => s.p.media.find((m) => m.id === id)).filter((m): m is MediaItem => m?.kind === 'image')
  if (!list.length) return false
  const dur = snapFrame(o.sec)
  const add = list.map((m, i) => newClip('image', { media: m.id, dur, fit: s.p.defaults?.fit ?? 'blur', motion: o.move ? WALK[i % WALK.length] : 'still', trans: i ? o.trans : 'none' }))
  const at = o.at === 'playhead' ? snapFrame(s.player.time) : bodyEnd(s.p)
  s.edit((p) => {
    const q = insertAt(p, at, at > 0.05 ? [{ ...add[0], trans: o.trans }, ...add.slice(1)] : add)
    const next = main(q).find((c) => Math.abs(c.start - at - dur * add.length) < 0.02 && c.type !== 'scene')
    return next && o.trans !== 'none' ? { ...q, clips: q.clips.map((c) => (c.id === next.id ? { ...c, trans: o.trans } : c)) } : q
  })
  s.player.seek(at)
  void s.player.play()
  s.notify({ text: tr('{0}টি ছবির স্লাইডশো বসেছে।', add.length).replace(/[0-9]/g, (d) => '০১২৩৪৫৬৭৮৯'[Number(d)]), action: { label: tr('ফিরিয়ে আনুন'), run: () => s.undo() } })
  return true
}

export type SplitId = 'side' | 'stack' | 'big' | 'three' | 'four'
export const SPLITS: { id: SplitId; name: string; n: number; boxes: [number, number, number, number][] }[] = [
  { id: 'side', name: 'পাশাপাশি', n: 2, boxes: [[0, 0, 0.5, 1], [0.5, 0, 0.5, 1]] },
  { id: 'stack', name: 'ওপর-নিচ', n: 2, boxes: [[0, 0, 1, 0.5], [0, 0.5, 1, 0.5]] },
  { id: 'big', name: 'বড় ও ছোট', n: 2, boxes: [[0, 0, 0.66, 1], [0.66, 0, 0.34, 1]] },
  { id: 'three', name: 'তিনজন', n: 3, boxes: [[0, 0, 0.5, 1], [0.5, 0, 0.5, 0.5], [0.5, 0.5, 0.5, 0.5]] },
  { id: 'four', name: 'চারজন', n: 4, boxes: [[0, 0, 0.5, 0.5], [0.5, 0, 0.5, 0.5], [0, 0.5, 0.5, 0.5], [0.5, 0.5, 0.5, 0.5]] },
]
/** Two to four pictures or videos on the screen together, inside the news frame when there is one. */
export function splitScreen(s: Studio, layout: SplitId, ids: string[], o: { dur: number; sound: number; gap: boolean }) {
  const L = SPLITS.find((x) => x.id === layout)!
  const list = ids.slice(0, L.n).map((id) => s.p.media.find((m) => m.id === id))
  if (list.length < L.n || list.some((m) => !m || m.kind === 'audio')) return false
  const p = s.p
  const at = snapFrame(s.player.time)
  const { w: W, h: H } = canvasOf(p.canvas)
  const f = frameAt(p, at)
  const area = f?.frame?.inset ? videoArea(p, f) : { x: 0, y: 0, w: W, h: H }
  // every part ends together: a shorter video would leave a hole in the screen
  const shortest = Math.min(...list.map((m) => (m!.kind === 'image' ? Infinity : m!.duration)))
  const dur = snapFrame(Math.max(0.5, Math.min(o.dur, shortest)))
  const g = o.gap ? 0.006 : 0
  const add = list.map((m, i) => {
    const [x, y, w, h] = L.boxes[i]
    const gx = g * Math.min(W, H)
    const box = { x: area.x + x * area.w + (x > 0 ? gx / 2 : 0), y: area.y + y * area.h + (y > 0 ? gx / 2 : 0), w: w * area.w - (x > 0 ? gx / 2 : 0) - (x + w < 0.99 ? gx / 2 : 0), h: h * area.h - (y > 0 ? gx / 2 : 0) - (y + h < 0.99 ? gx / 2 : 0) }
    return newClip(m!.kind === 'image' ? 'image' : 'video', { media: m!.id, start: at, dur: m!.kind === 'image' ? dur : Math.min(dur, snapFrame(m!.duration)), x: box.x / W, y: box.y / H, w: box.w / W, h: box.h / H, fit: 'cover', vol: o.sound === i ? 1 : 0, motion: m!.kind === 'image' ? 'zoom-in' : 'still', animIn: 'fade', animInDur: 0.3 })
  })
  s.edit((q) => {
    // on an empty video the first picture becomes the main one, so the row has something to hold
    const base = main(q).length ? q : insertAt(q, 0, [newClip(add[0].type, { media: add[0].media, dur: add[0].dur, vol: 0, fit: 'blur' })])
    return put(base, add)
  })
  s.select(add.map((c) => c.id))
  s.player.seek(at + 0.4)
  return true
}

/** The video's own sound as a clip of its own, so it can be cut and moved apart from the picture. */
export function detachSound(s: Studio, id: string) {
  const c = s.p.clips.find((x) => x.id === id)
  if (c?.type !== 'video' || !mediaOf(s.p, c)?.hasAudio) return
  const a = newClip('audio', { media: c.media, start: c.start, dur: c.dur, in: c.in, speed: c.speed, vol: c.vol || 1, fadeIn: c.fadeIn, fadeOut: c.fadeOut, clean: c.clean, denoise: c.denoise, unmusic: c.unmusic })
  s.edit((p) => insertClip({ ...p, clips: p.clips.map((x) => (x.id === id ? { ...x, vol: 0 } : x)) }, a, null, c.start))
  s.select([a.id])
  s.notify({ text: tr('শব্দ আলাদা সারিতে এসেছে। ছবির সাথে মিলিয়ে রাখতে দুটিই একসাথে সরান।'), action: { label: tr('ফিরিয়ে আনুন'), run: () => s.undo() } })
}

/** Light, contrast and colour set from what the clip's middle picture looks like. */
export async function autoColour(s: Studio, ids: string[]) {
  const got = new Map<string, Clip['look']>()
  for (const c of s.p.clips.filter((x) => ids.includes(x.id) && (x.type === 'video' || x.type === 'image'))) {
    const f = s.bank.files.get(c.media!)
    if (!f) continue
    let pic: { src: CanvasImageSource; w: number; h: number } | null = null
    if (c.type === 'image') {
      const d = await decodeImage(f)
      pic = { src: d.bmp, w: d.bmp.width, h: d.bmp.height }
    } else pic = await grabFrame(s.bank.light.get(c.media!) ?? f, c.in + (c.dur * c.speed) / 2)
    if (!pic) continue
    const cv = new OffscreenCanvas(96, 54)
    const g = cv.getContext('2d', { willReadFrequently: true })!
    g.drawImage(pic.src, 0, 0, 96, 54)
    const px = g.getImageData(0, 0, 96, 54).data
    const lum: number[] = []
    let sat = 0
    for (let i = 0; i < px.length; i += 4) {
      const [r, gr, b] = [px[i], px[i + 1], px[i + 2]]
      lum.push(0.299 * r + 0.587 * gr + 0.114 * b)
      const hi = Math.max(r, gr, b)
      sat += hi ? (hi - Math.min(r, gr, b)) / hi : 0
    }
    lum.sort((a, b) => a - b)
    const q = (k: number) => lum[Math.floor(k * (lum.length - 1))]
    const mid = lum.reduce((a, b) => a + b, 0) / lum.length
    sat /= lum.length
    const clamp = (v: number, a: number, b: number) => Math.round(Math.min(b, Math.max(a, v)) * 100) / 100
    // gentle steps: a news picture has to stay true
    const night = mid < 38
    got.set(c.id, {
      ...c.look,
      // a dark picture is opened up from its shadows, so a bright sky does not burn out
      lift: mid < 95 ? clamp((95 - mid) / 130, 0, 0.45) : 0,
      brightness: clamp(night ? 1.12 : Math.pow(118 / Math.max(20, mid), 0.45), 0.85, 1.2),
      contrast: clamp(Math.pow(205 / Math.max(60, q(0.97) - q(0.03)), 0.5), 0.95, 1.25),
      saturation: sat < 0.04 ? 1 : clamp(Math.pow(0.36 / Math.max(0.08, sat), 0.35), 0.92, 1.3),
    })
  }
  if (!got.size) throw new Error(tr('আগে একটি ভিডিও বা ছবির ক্লিপ বেছে নিন।'))
  s.edit((p) => ({ ...p, clips: p.clips.map((c) => (got.has(c.id) ? { ...c, look: got.get(c.id)! } : c)) }))
  s.notify({ text: tr('আলো ও রং ঠিক করা হয়েছে। বেশি মনে হলে “আলো ও রং” থেকে কমান।'), action: { label: tr('ফিরিয়ে আনুন'), run: () => s.undo() } })
}

/** One-tap light: what a news desk asks for most. */
export const LIGHTS: { id: string; name: string; hint: string; dot: string; look: Partial<Clip['look']> }[] = [
  { id: 'clean', name: 'পরিষ্কার', hint: 'একটু আলো ও স্পষ্টতা, খবরের সব ছবিতে চলে', dot: '#E8F1FB', look: { brightness: 1.05, contrast: 1.07, saturation: 1.06, lift: 0.15 } },
  { id: 'bright', name: 'উজ্জ্বল', hint: 'ঘরের ভেতরের বা মেঘলা দিনের ছবি', dot: '#FFF6C9', look: { brightness: 1.12, contrast: 1.04, saturation: 1.08, lift: 0.4 } },
  { id: 'night', name: 'রাতের ছবি', hint: 'অন্ধকার থেকে মানুষ ও জায়গা বের করে আনে', dot: '#3C4F78', look: { brightness: 1.12, contrast: 1.02, lift: 0.8 } },
  { id: 'warm', name: 'উষ্ণ', hint: 'বিকেলের রোদ, মানুষের গল্প', dot: '#F5A742', look: { warmth: 0.5, contrast: 1.04, lift: 0.1 } },
  { id: 'cool', name: 'ঠান্ডা', hint: 'অনুসন্ধান, প্রযুক্তি, শীত', dot: '#5B9BE6', look: { warmth: -0.45, contrast: 1.06, saturation: 0.95 } },
  { id: 'drama', name: 'নাটকীয়', hint: 'গাঢ় কোণা ও বেশি কনট্রাস্ট', dot: '#4A3B36', look: { contrast: 1.2, saturation: 0.9, vignette: 0.55 } },
  { id: 'cinema', name: 'সিনেমা', hint: 'নরম রং, হালকা উষ্ণতা, গাঢ় কোণা', dot: '#8C7A55', look: { warmth: 0.25, contrast: 1.1, saturation: 0.86, vignette: 0.4 } },
  { id: 'none', name: 'আসল', hint: 'কোনো বদল নয়', dot: '#9AA7B8', look: {} },
]

/** One tap from the picture's own bar: everything seen, or the box filled. */
export function wholePicture(s: Studio, c: Clip, whole: boolean) {
  const cuts = !MOTIONS.find((m) => m.id === c.motion)?.keeps
  s.patch(c.id, { fit: whole ? (isFull(c) ? 'blur' : 'contain') : 'cover', zoom: 1, panX: 0, panY: 0, ...(whole ? { follow: undefined } : {}), ...(whole && cuts ? { motion: c.type === 'image' && isFull(c) ? 'whole' : 'still' } : {}) })
}

/** Quiet and loud speakers brought to about the same level, from the waves already drawn on the timeline. */
export function levelVoices(s: Studio) {
  const list = s.p.clips.filter((c) => hasSource(c) && c.vol > 0 && mediaOf(s.p, c)?.hasAudio)
  const vol = new Map<string, number>()
  let waiting = 0
  for (const c of list) {
    const w = s.state.peaks[c.media!]
    if (!w) {
      waiting++
      continue
    }
    const part = [...w.slice(Math.floor(c.in * PEAKS_PER_SEC), Math.ceil((c.in + c.dur * c.speed) * PEAKS_PER_SEC))].filter((v) => v > 6).sort((a, b) => a - b)
    if (part.length < 4) continue
    // the level most of the speech reaches; a single knock on the microphone does not count
    const loud = part[Math.floor(part.length * 0.85)] / 255
    vol.set(c.id, Math.round(Math.min(2, Math.max(0.25, 0.42 / loud)) * 100) / 100)
  }
  if (!vol.size) {
    s.notify({ text: waiting ? tr('শব্দের ঢেউ এখনো তৈরি হচ্ছে। একটু পরে আবার চাপুন।') : tr('টাইমলাইনে কথাসহ কোনো ক্লিপ নেই।') })
    return false
  }
  s.edit((p) => ({ ...p, clips: p.clips.map((c) => (vol.has(c.id) ? { ...c, vol: vol.get(c.id)! } : c)) }))
  s.notify({ text: tr('সব ক্লিপের কণ্ঠ কাছাকাছি মাত্রায় এসেছে। একবার শুনে নিন।'), action: { label: tr('ফিরিয়ে আনুন'), run: () => s.undo() } })
  return true
}

/** Drops what is before (or after) the playhead from the clip under it. */
export function trimHere(s: Studio, side: 'start' | 'end') {
  const T = s.player.time
  const under = (c: Clip) => T > c.start + 0.05 && T < clipEnd(c) - 0.05
  const c = s.p.clips.find((x) => s.state.sel.includes(x.id) && under(x)) ?? main(s.p).find(under)
  if (!c) {
    s.notify({ text: tr('লাল দাগটি ক্লিপের মাঝে রাখুন, তারপর চাপুন।') })
    return
  }
  s.edit((p) => trimClip(p, c.id, side, T))
  const now = s.p.clips.find((x) => x.id === c.id)
  if (side === 'start' && now) s.player.seek(now.start)
}

// ---- looks and words ----

export function applyTemplate(s: Studio, t: Template) {
  // one news frame at a time: an older one would show through
  s.edit((p) => put({ ...p, clips: p.clips.filter((c) => !c.tpl && c.type !== 'frame') }, templateClips(t, p)))
  const f = s.p.clips.find((c) => c.tpl && c.type === 'frame')
  if (f) s.select([f.id])
}

export function addSubs(s: Studio, items: SubLine[]) {
  const list = items.filter((x) => x.end > x.at).slice(0, 2000)
  if (!list.length) return false
  const end = Math.max(...list.map((x) => x.end), projectEnd(s.p))
  const old = s.p.clips.find((c) => c.type === 'subs')
  const c = newClip('subs', { start: 0, dur: snapFrame(Math.max(1, end)), subs: { ...(old?.subs ?? s.p.defaults?.subLook ?? lastSubLook()), items: list } })
  s.edit((p) => insertClip({ ...p, clips: p.clips.filter((x) => x.type !== 'subs') }, c, null, 0))
  s.select([c.id])
  return true
}

// ---- news from the site ----

export interface NewsInfo {
  title: string
  kind: InfoKind
  name: string
  rows: string
  unit: string
  source: string
}
export interface NewsPhoto {
  /** Attachment number, or 0 for a picture known only by its address. */
  id: number
  url: string
}
export interface NewsParts {
  id: number
  title: string
  lines: string[]
  infos: NewsInfo[]
  photos: NewsPhoto[]
  /** r76 */
  ref: NewsRef
  breaking: boolean
  probe: boolean
}

const flat = (v: unknown) => String(v ?? '').replace(/<[^>]+>/g, ' ').replace(/[|\n\r]+/g, ' ').replace(/\s+/g, ' ').trim()

/** The editor's news blocks and tables, as the studio's infographics. */
export function infosOf(html: string): NewsInfo[] {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const out: NewsInfo[] = []
  const add = (kind: InfoKind, title: unknown, rows: string[], more: { unit?: unknown; source?: unknown } = {}) => {
    const list = rows.map((r) => r.trim()).filter((r) => r.replace(/[|\s]/g, ''))
    if (list.length) out.push({ kind, title: flat(title), name: INFO_KINDS.find((k) => k.id === kind)!.name, rows: list.join('\n').slice(0, 2000), unit: flat(more.unit).slice(0, 20), source: flat(more.source).slice(0, 160) })
  }
  for (const el of doc.querySelectorAll('[data-mb], table')) {
    if (el.tagName === 'TABLE') {
      if (el.closest('[data-mb]')) continue
      const rows = [...(el as HTMLTableElement).rows].slice(0, 12).map((r) => [...r.cells].slice(0, 5).map((c) => flat(c.textContent)).join(' | '))
      add('table', el.querySelector('caption')?.textContent ?? '', rows)
      continue
    }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let d: any
    try {
      d = JSON.parse(decodeURIComponent(el.getAttribute('data-mb') || ''))
    } catch {
      continue
    }
    if (!d || typeof d !== 'object') continue
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const items: any[] = Array.isArray(d.items) ? d.items : []
    switch (el.getAttribute('data-nb')) {
      case 'chart': {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const rows: any[] = Array.isArray(d.rows) ? d.rows : []
        const two = rows.some((r) => flat(r?.v?.[1]))
        const more = { unit: d.unit, source: d.source }
        if (two) add('table', d.title, [`নাম | ${flat(d.series?.[0]) || '১'} | ${flat(d.series?.[1]) || '২'}`, ...rows.map((r) => `${flat(r?.l)} | ${flat(r?.v?.[0])} | ${flat(r?.v?.[1])}`)], more)
        else add(d.type === 'line' ? 'line' : d.type === 'donut' ? 'donut' : d.type === 'hbar' || rows.length > 6 ? 'bars' : 'columns', d.title, rows.map((r) => `${flat(r?.l)} | ${flat(r?.v?.[0])}`), more)
        break
      }
      case 'stats':
        // "১২ জন": the number counts up, the word goes with the name
        add('stats', d.title, items.map((x) => `${flat(x?.l)} | ${flat(x?.v)}`))
        break
      case 'timeline':
        add('steps', d.title, items.map((x) => `${flat(x?.d)} | ${flat(x?.t) || flat(x?.x)}`))
        break
      case 'steps':
        add('steps', d.title, items.map((x, i) => `ধাপ ${String(i + 1).replace(/\d/g, (n) => '০১২৩৪৫৬৭৮৯'[Number(n)])} | ${flat(x?.t) || flat(x?.x)}`))
        break
      case 'keypoints':
        add('list', d.title || d.label, items.map(flat))
        break
      case 'faq':
        add('list', d.title, items.map((x) => flat(x?.q)))
        break
      case 'deadline':
        add('steps', d.title || d.label, items.map((x) => `${flat(x?.d)} | ${flat(x?.l)}`))
        break
      case 'compare': {
        const a: unknown[] = d.a?.items ?? []
        const b: unknown[] = d.b?.items ?? []
        add('table', d.title, [`${flat(d.a?.label)} | ${flat(d.b?.label)}`, ...Array.from({ length: Math.max(a.length, b.length) }, (_, i) => `${flat(a[i])} | ${flat(b[i])}`)], { source: d.source })
        break
      }
    }
  }
  return out
}

function photosOf(post: AdminPost): NewsPhoto[] {
  const out: NewsPhoto[] = []
  const add = (id: number, url: string) => {
    const key = url.replace(/-\d+x\d+(?=\.\w+$)/, '')
    if (!url || out.some((x) => (id && x.id === id) || x.url.replace(/-\d+x\d+(?=\.\w+$)/, '') === key)) return
    out.push({ id, url })
  }
  if (post.featured_image) add(post.featured_image_id ?? 0, post.featured_image_full || post.featured_image)
  const doc = new DOMParser().parseFromString(post.content, 'text/html')
  for (const img of doc.querySelectorAll('img')) {
    if (img.closest('.m-nb-related, .m-nb-video')) continue
    add(Number(/wp-image-(\d+)/.exec(img.className)?.[1] ?? 0), img.getAttribute('src') ?? '')
  }
  return out.slice(0, 20)
}

export async function readNews(link: string): Promise<NewsParts> {
  const r = await CarouselApi.lines(link.trim())
  // the site's own hashtags, those of the photocards (left out by an older theme)
  const [post, card] = await Promise.all([AdminPostsApi.get(r.id), PhotocardApi.source(r.id).catch(() => null)])
  const title = post.title || r.title
  const tags = card?.hashtags?.length ? card.hashtags : [...(post.tags ?? []), post.area?.district ?? '', post.topic ?? ''].map(flat).filter(Boolean)
  const ref: NewsRef = { id: r.id, title, url: post.permalink ?? '', summary: flat(post.ai_summary) || flat(post.excerpt), tags: [...new Set(tags)].slice(0, 12) }
  return { ref, breaking: !!post.flags?.breaking, probe: !!post.flags?.investigation, id: r.id, title, lines: r.lines.map((l) => l.text).filter((t) => t.length <= 220), infos: infosOf(post.content), photos: photosOf(post) }
}

export function addInfo(s: Studio, i: NewsInfo) {
  const p = s.p
  const box = p.canvas === '16:9' ? { x: 0.08, y: 0.1, w: 0.84, h: 0.8 } : p.canvas === '9:16' ? { x: 0.05, y: 0.24, w: 0.9, h: 0.46 } : { x: 0.05, y: 0.12, w: 0.9, h: 0.74 }
  s.add(newClip('info', { ...box, dur: 7, info: { kind: i.kind, title: i.title, rows: i.rows, unit: i.unit, source: i.source, dark: false, color: INFO_COLORS[0], titleScale: 1, textScale: 1 } }))
}

export async function photoFile(x: NewsPhoto, n: number, signal: AbortSignal): Promise<File> {
  let blob: Blob
  if (x.id) blob = await downloadMediaFile(x.id, undefined, signal)
  else {
    const res = await fetch(x.url, { signal })
    if (!res.ok) throw new Error(tr('ছবি নামানো যায়নি ({0})।', res.status))
    blob = await res.blob()
  }
  const ext = blob.type.includes('png') ? 'png' : blob.type.includes('webp') ? 'webp' : 'jpg'
  return new File([blob], tr('খবরের ছবি {0}{1}.{2}', n, x.id ? `-${x.id}` : '', ext), { type: blob.type || 'image/jpeg' })
}

/** Pictures of a news, moving gently, each with a line of it, under one of the ready looks. */
export async function photoStory(s: Studio, news: NewsParts, photos: NewsPhoto[], lines: string[], template: string, at: (r: number) => void, signal: AbortSignal) {
  const got: MediaItem[] = []
  let lost = 0
  for (let i = 0; i < photos.length; i++) {
    try {
      const m = await s.takeOne(await photoFile(photos[i], i + 1, signal), ['image'])
      if (m) got.push(m)
      else lost++
    } catch (e) {
      if (signal.aborted) throw e
      lost++
    }
    at((i + 1) / photos.length)
  }
  if (!got.length) throw new Error(tr('কোনো ছবি নামানো যায়নি। “মিডিয়া” থেকে ছবি দিয়ে আবার চেষ্টা করুন।'))
  const p = s.p
  const n = Math.max(got.length, lines.length)
  const start = projectEnd({ ...p, clips: main(p) })
  const pics: Clip[] = []
  const words: Clip[] = []
  let t = start
  for (let i = 0; i < n; i++) {
    const m = got[i % got.length]
    // long enough to read the line without hurry
    const dur = lines[i] ? Math.min(9, Math.max(4, 1.8 + lines[i].length / 16)) : 4
    pics.push(newClip('image', { media: m.id, start: t, dur: snapFrame(dur), motion: WALK[i % WALK.length], fit: 'blur', trans: i || start ? 'x-fade' : 'none', transDur: 0.7 }))
    if (lines[i]) words.push(newClip('text', { start: t + 0.4, dur: snapFrame(dur - 0.5), x: 0.07, y: p.canvas === '9:16' ? 0.58 : 0.56, w: 0.86, h: 0.2, animIn: 'up', animOut: 'fade', text: { ...DEFAULT_TEXT, text: lines[i], size: p.canvas === '16:9' ? 0.058 : 0.052, bgOn: true, bgPerLine: true, bg: '#0B2746', align: 'left', shadow: false, lineH: 1.45 } }))
    t = snapFrame(t + snapFrame(dur))
  }
  const look = TEMPLATES.find((x) => x.id === template)
  s.edit((q) => {
    let out: Project = { ...q, clips: [...q.clips, ...pics.map((c) => ({ ...c, track: mainTrack(q).id }))] }
    if (look) {
      const made = templateClips(look, out)
        .filter((c) => c.type !== 'graphic' && c.type !== 'lower')
        .map((c) => (c.frame ? { ...c, frame: { ...c.frame, title: news.title } } : c))
      out = put({ ...out, clips: out.clips.filter((c) => !c.tpl && c.type !== 'frame') }, made)
    }
    return put(out, words)
  })
  s.select([])
  s.player.seek(start)
  s.notify({ text: lost ? tr('ফটো স্টোরি তৈরি, তবে {0}টি ছবি নামানো যায়নি।', lost) : tr('ফটো স্টোরি তৈরি। প্রতিটি লেখা ও ছবি আলাদা করে বদলানো যায়।') })
}

export const cancelled = (e: unknown) => e instanceof AnalysisCancelled || (e instanceof DOMException && e.name === 'AbortError')
