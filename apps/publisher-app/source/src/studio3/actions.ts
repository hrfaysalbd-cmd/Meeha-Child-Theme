/** r67 — the studio's one-press jobs: cut by time, hook, bleep, freeze, replay, silence, ad break, subtitles, news from a link. */
import { AdminPostsApi, CarouselApi, downloadMediaFile, type AdminPost } from '../lib/api'
import { AnalysisCancelled, reframeTrack, waveformPeaks, type Waveform } from '../lib/videoEdit/analyse'
import { AUTOCUT_DEFAULTS, findSilences, type AutoCutSensitivity } from '../lib/videoEdit/autocut'
import { LIMITS, type BleepSound, type SubLine } from '../lib/videoEdit/config'
import { grabFrame } from '../lib/videoEdit/thumb'
import { frameAt, srcTime, videoArea } from './compose'
import {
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
  newClip,
  onTrack,
  projectEnd,
  sceneDur,
  sliceMain,
  snapFrame,
  uid,
  type Clip,
  type InfoKind,
  type MediaItem,
  type Project,
  type TransId,
} from './model'
import type { Studio } from './store'
import { GRAPHIC_THINGS, templateClips, TEMPLATES, type Template } from './ui/things'

export type Span = [number, number]

const main = (p: Project) => onTrack(p, mainTrack(p).id)
const put = (p: Project, clips: Clip[]) => clips.reduce((q, c) => insertClip(q, c, null, c.start), p)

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
    s.notify({ text: 'কোথা থেকে কোথা পর্যন্ত, সময় দুটি দিন।' })
    return false
  }
  const before = projectEnd(s.p)
  s.edit((p) => (keep ? keepRanges(p, list) : cutRanges(p, list)))
  const after = projectEnd(s.p)
  if (before - after < 0.01) {
    s.notify({ text: 'এই সময়ে কাটার মতো কিছু নেই।' })
    return false
  }
  s.mark([])
  s.player.seek(Math.min(after, keep ? 0 : list[0][0]))
  s.notify({ text: `${(before - after).toFixed(1)} সেকেন্ড বাদ গেছে।`.replace(/[0-9]/g, (d) => '০১২৩৪৫৬৭৮৯'[Number(d)]), action: { label: 'ফিরিয়ে আনুন', run: () => s.undo() } })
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
  if (!list.length) throw new Error('মূল সারিতে শব্দসহ কোনো ভিডিও নেই।')
  if (!heard) throw new Error('কথা আর নীরবতার তফাত ধরা যাচ্ছে না। পেছনে টানা গান বা একটানা শব্দ থাকলে এমন হয়।')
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
    s.notify({ text: 'আগে ভিডিওর সেরা মুহূর্তের শুরু আর শেষ দিন।' })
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
  s.notify({ text: 'হুক ভিডিওর শুরুতে বসেছে। মূল জায়গায়ও অংশগুলো আছে।', action: { label: 'ফিরিয়ে আনুন', run: () => s.undo() } })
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
    s.notify({ text: 'লাল দাগটি ভিডিওর ওপর রাখুন, সেই দৃশ্য থেমে থাকবে।' })
    return
  }
  s.player.pause()
  const src = srcTime(c, T)
  const f = s.bank.files.get(c.media!)
  const pic = f && (await grabFrame(f, src))
  if (!pic) throw new Error('দৃশ্যটি পড়া যায়নি।')
  const cv = new OffscreenCanvas(pic.w, pic.h)
  cv.getContext('2d')!.drawImage(pic.src, 0, 0)
  const blob = await cv.convertToBlob({ type: 'image/jpeg', quality: 0.93 })
  const m = await s.takeOne(new File([blob], `থামা দৃশ্য ${Date.now().toString(36).slice(-5)}.jpg`, { type: 'image/jpeg' }), ['image'])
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
    s.notify({ text: 'এই সময়ে মূল সারিতে ভিডিও নেই।' })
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
  const add = [scene('ad-in'), ad, scene('ad-out')]
  const at = T + add[0].dur
  const tag = newClip('text', { start: at, dur: ad.dur, x: 0.03, y: 0.04, w: 0.22, h: 0.06, animIn: 'fade', animOut: 'fade', text: { ...DEFAULT_TEXT, text: 'বিজ্ঞাপন', size: 0.034, bgOn: true, bg: '#000000', radius: 0.15, shadow: false } })
  const timer = { ...GRAPHIC_THINGS.find((t) => t.key === 'graphic-timer')!.make(10, s.p), start: at, dur: ad.dur }
  timer.graphic = { ...timer.graphic!, text: 'পরে খবর', value: Math.ceil(ad.dur) }
  s.edit((p) => put(insertAt(p, T, add), 'media' in what ? [tag, timer] : [tag]))
  s.select([ad.id])
  s.notify({ text: 'বিজ্ঞাপন বিরতি বসেছে। খবর এর পরে আবার চলবে।', action: { label: 'ফিরিয়ে আনুন', run: () => s.undo() } })
}

/** A wide video on a tall canvas: the picture goes along with the people in it. */
export async function followPeople(s: Studio, at: (r: number) => void, signal: AbortSignal) {
  const { w: W, h: H } = canvasOf(s.p.canvas)
  const ids = [...new Set(main(s.p).filter((c) => c.type === 'video').map((c) => c.media!))].filter((id) => {
    const m = s.p.media.find((x) => x.id === id)
    return m && m.w / Math.max(1, m.h) > (W / H) * 1.05
  })
  if (!ids.length) throw new Error(W >= H ? 'আগে ক্যানভাস লম্বা (৯:১৬, ৪:৫ বা ১:১) করুন, তারপর এটি চালান।' : 'মূল সারিতে চওড়া কোনো ভিডিও নেই।')
  for (let i = 0; i < ids.length; i++) {
    const f = s.bank.light.get(ids[i]) ?? s.bank.files.get(ids[i])
    if (!f) continue
    const r = await reframeTrack(f, LIMITS.reframe, signal, (q) => at((i + q) / ids.length))
    if (!r) continue
    s.edit((p) => ({ ...p, clips: p.clips.map((c) => (c.media === ids[i] && c.type === 'video' ? { ...c, fit: 'cover' as const, motion: 'still' as const, follow: { step: r.step, xs: r.xs, ys: r.ys } } : c)) }), 'follow')
  }
  s.endGesture()
  s.notify({ text: 'ক্যামেরা এখন মানুষকে অনুসরণ করবে। একবার চালিয়ে দেখে নিন।' })
}

/** The same transition on every join of the main row. */
export function transAll(s: Studio, id: TransId) {
  const joins = new Set(main(s.p).slice(1).map((c) => c.id))
  if (!joins.size) {
    s.notify({ text: 'মূল সারিতে এখনো কোনো জোড়া নেই। আগে কাটুন বা আরেকটি ক্লিপ দিন।' })
    return
  }
  s.edit((p) => ({ ...p, clips: p.clips.map((c) => (joins.has(c.id) ? { ...c, trans: id } : c)) }))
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
  const c = newClip('subs', { start: 0, dur: snapFrame(Math.max(1, end)), subs: { style: old?.subs?.style ?? 'box', size: old?.subs?.size ?? 1, items: list } })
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
  const post = await AdminPostsApi.get(r.id)
  return { id: r.id, title: post.title || r.title, lines: r.lines.map((l) => l.text).filter((t) => t.length <= 220), infos: infosOf(post.content), photos: photosOf(post) }
}

export function addInfo(s: Studio, i: NewsInfo) {
  const p = s.p
  const box = p.canvas === '16:9' ? { x: 0.08, y: 0.1, w: 0.84, h: 0.8 } : p.canvas === '9:16' ? { x: 0.05, y: 0.24, w: 0.9, h: 0.46 } : { x: 0.05, y: 0.12, w: 0.9, h: 0.74 }
  s.add(newClip('info', { ...box, dur: 7, info: { kind: i.kind, title: i.title, rows: i.rows, unit: i.unit, source: i.source, dark: false, color: INFO_COLORS[0], titleScale: 1, textScale: 1 } }))
}

async function photoFile(x: NewsPhoto, n: number, signal: AbortSignal): Promise<File> {
  let blob: Blob
  if (x.id) blob = await downloadMediaFile(x.id, undefined, signal)
  else {
    const res = await fetch(x.url, { signal })
    if (!res.ok) throw new Error(`ছবি নামানো যায়নি (${res.status})।`)
    blob = await res.blob()
  }
  const ext = blob.type.includes('png') ? 'png' : blob.type.includes('webp') ? 'webp' : 'jpg'
  return new File([blob], `খবরের ছবি ${n}${x.id ? `-${x.id}` : ''}.${ext}`, { type: blob.type || 'image/jpeg' })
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
  if (!got.length) throw new Error('কোনো ছবি নামানো যায়নি। “মিডিয়া” থেকে ছবি দিয়ে আবার চেষ্টা করুন।')
  const p = s.p
  const { w: W, h: H } = canvasOf(p.canvas)
  const n = Math.max(got.length, lines.length)
  const start = projectEnd({ ...p, clips: main(p) })
  const pics: Clip[] = []
  const words: Clip[] = []
  let t = start
  for (let i = 0; i < n; i++) {
    const m = got[i % got.length]
    // long enough to read the line without hurry
    const dur = lines[i] ? Math.min(9, Math.max(4, 1.8 + lines[i].length / 16)) : 4
    const wide = m.w / m.h > (W / H) * 1.2
    const motions = wide ? (['pan-left', 'zoom-in', 'pan-right', 'zoom-out'] as const) : (['zoom-in', 'pan-up', 'zoom-out', 'drift'] as const)
    pics.push(newClip('image', { media: m.id, start: t, dur: snapFrame(dur), motion: motions[i % 4], fit: 'cover', trans: i || start ? 'x-fade' : 'none', transDur: 0.7 }))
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
  s.notify({ text: lost ? `ফটো স্টোরি তৈরি, তবে ${lost}টি ছবি নামানো যায়নি।` : 'ফটো স্টোরি তৈরি। প্রতিটি লেখা ও ছবি আলাদা করে বদলানো যায়।' })
}

export const cancelled = (e: unknown) => e instanceof AnalysisCancelled || (e instanceof DOMException && e.name === 'AbortError')
