/**
 * r68 — "প্রিসেট": the studio's whole set-up under one name (frame, title size, footer, logo, watermark,
 * sound, end card, voice cleaning …), put into any video with one press.
 *
 * A preset is a few KB of JSON. It lives in `presets.json` of the chosen folder, and the same text is
 * kept on the server (as one of the user's studio backups), so it is there on another computer too.
 * Pictures and clips it needs stay in the folder's `presets/`; those of the publisher's gallery also
 * keep their number there and are fetched again where the folder does not have them. Nothing is uploaded.
 */
import { useSyncExternalStore } from 'react'
import { StudioProjectsApi } from '../lib/api'
import { INTROS } from '../lib/videoEdit/config'
import { onCanvas,
  bodyEnd,
  CANVASES,
  clipEnd,
  endCards,
  filesOf,
  GUESS,
  insertClip,
  isAudioType,
  mainEnd,
  mainTrack,
  mediaOf,
  newClip,
  newProject,
  normalizeDefaults,
  normalizeProject,
  normalizeThumb,
  onTrack,
  pack,
  snapFrame,
  uid,
  type CanvasId,
  type Clip,
  type Defaults,
  type MediaItem,
  type Project,
  type ThumbPlan,
  type Track,
} from './model'
import { copyIn, freeName, readFile, writeFile, type Dir } from './storage'
import type { Studio } from './store'
import { titleOf } from './ui/things'
import { tr } from './i18n'

export type PartId = 'canvas' | 'frame' | 'logo' | 'mark' | 'progress' | 'music' | 'intro' | 'outro' | 'voice' | 'loudness' | 'trans' | 'subs' | 'thumb' | 'lower' | 'layers' | 'ads'
export const PARTS: { id: PartId; name: string; hint: string }[] = [
  { id: 'canvas', name: 'ভিডিওর মাপ', hint: 'রিল, ইউটিউব বা ফেসবুকের মাপ, পেছনের রং' },
  { id: 'frame', name: 'ফ্রেম, শিরোনামের আকার ও ফুটার', hint: 'ডিজাইন, পট্টির মাপ, হরফ, ব্যাজ, টিকার' },
  { id: 'logo', name: 'লোগো', hint: 'কোণ, আকার ও ধরন' },
  { id: 'mark', name: 'ওয়াটারমার্ক', hint: 'ধরন ও কত স্পষ্ট' },
  { id: 'progress', name: 'সময়ের দাগ', hint: 'রং' },
  { id: 'music', name: 'মিউজিক', hint: 'সুর, আওয়াজ, কথার সময় কমে যাওয়া' },
  { id: 'intro', name: 'ইন্ট্রো', hint: 'ভিডিওর শুরুর কার্ড' },
  { id: 'outro', name: 'আউট্রো', hint: 'ভিডিওর শেষের কার্ড' },
  { id: 'voice', name: 'কণ্ঠ পরিষ্কার ও আওয়াজ', hint: 'আওয়াজের মাত্রা, পেছনের আওয়াজ ও গান কমানো' },
  { id: 'loudness', name: 'রেন্ডারের শব্দের মাত্রা', hint: 'সোশ্যাল মিডিয়ার জন্য সমান মাত্রা' },
  { id: 'trans', name: 'ট্রানজিশন', hint: 'সব জোড়ায় একই ট্রানজিশন' },
  { id: 'subs', name: 'সাবটাইটেলের সাজ', hint: 'ধরন ও লেখার আকার' },
  { id: 'thumb', name: 'থাম্বনেইলের নকশা', hint: 'নকশা, রং, লোগো; শিরোনাম নয়' },
  { id: 'lower', name: 'নাম-পরিচয়', hint: 'লেখাসহ সেভ হবে, যেমন প্রতিবেদকের নাম' },
  { id: 'layers', name: 'অন্য লেখা, ছবি ও গ্রাফিক্স', hint: 'যেগুলো প্রতিটি ভিডিওতে একই থাকে' },
  { id: 'ads', name: 'বিজ্ঞাপন', hint: 'কোণার বিজ্ঞাপন ও ফুটারের বিজ্ঞাপন' },
]
/** Ticked by themselves in the save dialog; words of one particular video and ads are the user's choice. */
export const BY_HAND: PartId[] = ['ads', 'lower', 'layers']

/** Where a clip belongs in a video of any length. */
type Place =
  | { at: 'span'; from: number; short: number }
  | { at: 'start'; from: number }
  | { at: 'tail'; before: number }
  | { at: 'front' }
  | { at: 'back' }
export interface PresetClip {
  part: PartId
  clip: Clip
  place: Place
  /** Its row, counted from the bottom, so what covered what stays so. */
  row: number
}
export interface PresetFile {
  name: string
  kind: MediaItem['kind']
  size: number
  /** In the chosen folder: "presets/x.png". */
  path?: string
  /** Number in the publisher's gallery. */
  lib?: number
}
export interface Preset {
  id: string
  name: string
  updated: number
  /** Deleted: kept as a mark, so another computer deletes it as well. */
  gone?: boolean
  parts: PartId[]
  canvas: CanvasId
  bg: string
  loudness: Project['loudness']
  defaults: Partial<Defaults>
  thumb?: ThumbPlan
  clips: PresetClip[]
  files: Record<string, PresetFile>
}

// ---- taking the set-up out of a project ----

const SPREAD: Clip['type'][] = ['frame', 'brand', 'ad', 'progress', 'music']
/** These stand for the whole video; one that stopped early in the video it was saved from must not stop early in the next. */
const WHOLE: Clip['type'][] = ['frame', 'brand', 'progress']
const LAYER: Clip['type'][] = ['text', 'shape', 'graphic', 'mograph', 'info', 'image', 'video', 'sfx']
const isIntro = (c: Clip) => c.type === 'scene' && INTROS.some((x) => x.id === c.scene?.id)
const isAdFooter = (c: Clip) => !!c.frame && c.frame.footer.startsWith('ad')

function partOf(p: Project, c: Clip): PartId | null {
  const main = mainTrack(p).id
  if (c.type === 'frame') return 'frame'
  if (c.type === 'brand') return c.brand?.kind === 'watermark' ? 'mark' : 'logo'
  if (c.type === 'progress') return 'progress'
  if (c.type === 'music') return 'music'
  if (c.type === 'ad') return 'ads'
  if (c.type === 'lower') return 'lower'
  if (c.type === 'scene') return c.track !== main ? null : endCards(p).includes(c) ? 'outro' : isIntro(c) && c.start < 0.05 ? 'intro' : null
  if (LAYER.includes(c.type) && c.track !== main) return 'layers'
  return null
}
const talk = (p: Project) => onTrack(p, mainTrack(p).id).find((c) => c.type === 'video' && mediaOf(p, c)?.hasAudio) ?? p.clips.find((c) => c.type === 'audio')
function commonTrans(p: Project) {
  const n = new Map<Clip['trans'], number>()
  const row = onTrack(p, mainTrack(p).id).slice(1).filter((c) => c.type !== 'scene')
  for (const c of row) if (c.trans !== 'none') n.set(c.trans, (n.get(c.trans) ?? 0) + 1)
  return [...n].sort((a, b) => b[1] - a[1])[0]?.[0] ?? p.defaults?.trans
}

/** What there is in this project to put in a preset. */
export function partsIn(p: Project): PartId[] {
  const has = new Set<PartId>(['canvas', 'loudness'])
  for (const c of p.clips) {
    const x = partOf(p, c)
    if (x) has.add(x)
    if (isAdFooter(c)) has.add('ads')
  }
  if (talk(p) || p.defaults?.vol !== undefined) has.add('voice')
  if (commonTrans(p)) has.add('trans')
  if (p.clips.some((c) => c.type === 'subs') || p.defaults?.subStyle) has.add('subs')
  if (p.thumb) has.add('thumb')
  return PARTS.map((x) => x.id).filter((x) => has.has(x))
}

const r2 = (n: number) => Math.round(n * 100) / 100
function placeOf(p: Project, c: Clip, part: PartId): Place {
  if (part === 'intro') return { at: 'front' }
  if (part === 'outro') return { at: 'back' }
  const body = bodyEnd(p) || Math.max(GUESS, ...p.clips.map(clipEnd))
  const end = c.type === 'music' ? Math.max(body, mainEnd(p)) : body
  const e = clipEnd(c)
  if (WHOLE.includes(c.type)) return { at: 'span', from: c.start < 3 ? r2(c.start) : 0, short: end - e > 0.1 && end - e < 3 ? r2(end - e) : 0 }
  // an advertisement sold for some seconds keeps its seconds
  if (c.type === 'ad' && end - e > 3) return { at: 'start', from: r2(c.start) }
  // one that lies over (nearly) all of it belongs to the whole video
  if (SPREAD.includes(c.type) || (c.type !== 'sfx' && c.dur > body * 0.8)) return { at: 'span', from: r2(c.start), short: r2(Math.max(0, end - e) < 0.1 || e > end ? 0 : end - e) }
  if (c.start > body / 2 && body - e < 8) return { at: 'tail', before: r2(body - c.start) }
  return { at: 'start', from: r2(c.start) }
}

/** The project's present set-up as a preset (its files are still the project's own). */
export function capture(p: Project, name: string, parts: PartId[], id = uid()): Preset {
  const want = new Set(parts)
  const rows = [...p.tracks].reverse()
  const clips: PresetClip[] = []
  const files: Record<string, PresetFile> = {}
  for (const c of p.clips) {
    const part = partOf(p, c)
    if (!part || !want.has(part)) continue
    const clip: Clip = { ...structuredClone(c), track: '', start: 0, tpl: undefined, tail: undefined }
    if (clip.frame) {
      // this news' own words stay behind; the design and the footer go along
      clip.frame = { ...clip.frame, title: '', kicker: '' }
      if (!want.has('ads') && isAdFooter(clip)) clip.frame = { ...clip.frame, footer: 'ticker', adText: '', adMedia: '' }
    }
    clips.push({ part, clip, place: placeOf(p, c, part), row: rows.findIndex((t) => t.id === c.track) })
    for (const f of filesOf(clip)) {
      const m = p.media.find((x) => x.id === f)
      if (m) files[f] = { name: m.name, kind: m.kind, size: m.size, ...(m.lib ? { lib: m.lib } : {}) }
    }
  }
  const v = talk(p)
  const subs = p.clips.find((c) => c.subs)?.subs
  const trans = commonTrans(p)
  const main = onTrack(p, mainTrack(p).id).find((c) => c.type === 'video' || c.type === 'image')
  const defaults: Partial<Defaults> = {
    ...(want.has('canvas') && (main || p.defaults?.fit) ? { fit: main?.fit ?? p.defaults!.fit } : {}),
    ...(want.has('voice') ? (v ? { vol: v.vol, clean: v.clean, denoise: v.denoise, unmusic: v.unmusic } : { vol: p.defaults?.vol ?? 1, clean: p.defaults?.clean ?? 'off', denoise: p.defaults?.denoise ?? 'off', unmusic: p.defaults?.unmusic ?? 'off' }) : {}),
    ...(want.has('trans') && trans ? { trans } : {}),
    ...(want.has('subs') ? { subStyle: subs?.style ?? p.defaults?.subStyle ?? 'box', subSize: subs?.size ?? p.defaults?.subSize ?? 1 } : {}),
  }
  return {
    id,
    name: name.trim().slice(0, 60) || tr('প্রিসেট'),
    updated: Date.now(),
    parts: PARTS.map((x) => x.id).filter((x) => want.has(x)),
    canvas: p.canvas,
    bg: p.bg,
    loudness: p.loudness,
    defaults,
    ...(want.has('thumb') && p.thumb ? { thumb: { ...p.thumb, title: '', sub: '', at: null, image: '', face: '' } } : {}),
    clips,
    files,
  }
}

// ---- putting it into a project ----

/** Puts clips in rows above `floor` in the order they had, using empty rows before making new ones. */
function lay(p: Project, list: { clip: Clip; row: number }[]): Project {
  let q = p
  let floor = q.tracks.findIndex((t) => t.id === mainTrack(q).id)
  const free = (id: string, c: Clip) => !q.clips.some((x) => x.track === id && c.start < clipEnd(x) - 1e-3 && clipEnd(c) > x.start + 1e-3)
  for (const row of [...new Set(list.map((x) => x.row))].sort((a, b) => a - b)) {
    const group = list.filter((x) => x.row === row).map((x) => x.clip)
    let at = -1
    // the logo, the watermark and an ad must not end up behind a picture the user laid over the video
    if (group.some((c) => c.type === 'brand' || c.type === 'ad')) {
      const cover = q.tracks.findIndex((t) => t.kind === 'visual' && q.clips.some((c) => c.track === t.id && (c.type === 'video' || c.type === 'image') && c.w > 0.8 && c.h > 0.8))
      if (cover >= 0) floor = Math.min(floor, cover)
    }
    for (let i = floor - 1; i >= 0 && at < 0; i--) {
      const t = q.tracks[i]
      if (t.kind === 'visual' && !t.magnet && !t.locked && !t.hidden && group.every((c) => free(t.id, c))) at = i
    }
    if (at < 0) {
      const t: Track = { id: uid(), kind: 'visual', name: 'লেয়ার', hidden: false, muted: false, locked: false, magnet: false }
      at = Math.max(0, floor)
      q = { ...q, tracks: [...q.tracks.slice(0, at), t, ...q.tracks.slice(at)] }
    }
    const id = q.tracks[at].id
    q = { ...q, clips: [...q.clips, ...group.map((c) => ({ ...c, track: id }))] }
    floor = at
  }
  return q
}

/** `ids`: the preset's files as they are called in this project ('' = could not be found). */
export function putPreset(p: Project, x: Preset, ids: Record<string, string>): Project {
  const has = new Set(x.parts)
  const old = p.clips.find((c) => c.frame)?.frame
  const title = titleOf(p)
  let q: Project = { ...p, clips: p.clips.filter((c) => {
    const part = partOf(p, c)
    if (part === 'ads') return !has.has('ads') || !x.clips.some((y) => y.part === 'ads')
    // names and words the user put in stay; those an earlier preset or template brought are replaced
    if (c.tpl) return false
    return !part || part === 'lower' || part === 'layers' || !has.has(part)
  }) }
  if (has.has('canvas')) q = { ...onCanvas(q, x.canvas), bg: x.bg }
  if (has.has('loudness')) q = { ...q, loudness: x.loudness }
  q = { ...q, defaults: { ...q.defaults, ...x.defaults } }
  const d = x.defaults
  const main0 = mainTrack(q).id
  q = {
    ...q,
    clips: q.clips.map((c) => {
      const n = { ...c }
      if (d.vol !== undefined && (c.type === 'video' || c.type === 'audio') && c.vol > 0 && mediaOf(q, c)?.hasAudio) Object.assign(n, { vol: d.vol, clean: d.clean ?? 'off', denoise: d.denoise ?? 'off', unmusic: d.unmusic ?? 'off' })
      if (d.fit && c.track === main0 && (c.type === 'video' || c.type === 'image')) n.fit = d.fit
      if (d.trans && c.track === main0 && c.start > 0.05 && c.type !== 'scene') n.trans = d.trans
      if (d.subStyle && c.subs) n.subs = { ...c.subs, style: d.subStyle, size: d.subSize ?? 1 }
      return n
    }),
  }
  if (x.thumb) q = { ...q, thumb: { ...x.thumb, title: p.thumb?.title ?? '', sub: p.thumb?.sub ?? '', at: p.thumb?.at ?? null, image: p.thumb?.image ?? '', face: p.thumb?.face ?? '' } }

  const made = (y: PresetClip): Clip | null => {
    const c: Clip = { ...structuredClone(y.clip), id: uid(), tpl: y.part === 'ads' ? undefined : true }
    if (c.media) {
      const m = ids[c.media]
      if (!m && c.type !== 'ad') return null
      c.media = m || undefined
      if (!c.media && !c.ad?.text) return null
    }
    if (c.frame) {
      const f = c.frame
      const adMedia = f.adMedia ? (ids[f.adMedia] ?? '') : ''
      c.frame = { ...f, adMedia, title: title || 'এখানে খবরের শিরোনাম লিখুন', kicker: old?.kicker ?? '', ticker: f.ticker || old?.ticker || '' }
      if (f.footer === 'ad-image' && !adMedia) c.frame.footer = f.adText ? 'ad-text' : 'ticker'
      // an advertisement already sold for this video is not taken off by a preset without one
      if (!has.has('ads') && old?.footer.startsWith('ad')) c.frame = { ...c.frame, footer: old.footer, adText: old.adText, adMedia: old.adMedia }
    }
    return c
  }
  const main = mainTrack(q).id
  for (const y of x.clips.filter((c) => c.place.at === 'front').reverse()) {
    const c = made(y)
    if (c) q = insertClip(q, c, main, 0)
  }
  for (const y of x.clips.filter((c) => c.place.at === 'back')) {
    const c = made(y)
    if (c) q = insertClip(q, c, main, 1e6)
  }
  q = pack(q)
  const body = bodyEnd(q) || GUESS
  const all = Math.max(body, mainEnd(q))
  const over: { clip: Clip; row: number }[] = []
  for (const y of x.clips) {
    const w = y.place
    if (w.at === 'front' || w.at === 'back') continue
    const c = made(y)
    if (!c) continue
    if (w.at === 'span') {
      // presets saved before r70 may carry a long "short": the logo then lasted a second in a shorter video
      const whole = WHOLE.includes(c.type)
      const end = (c.type === 'music' ? all : body) - (whole && w.short >= 3 ? 0 : w.short)
      c.start = snapFrame(w.from < end - 1 && !(whole && w.from >= 3) ? w.from : 0)
      c.dur = snapFrame(Math.max(1, end - c.start))
    } else if (w.at === 'tail') {
      c.start = snapFrame(Math.max(0, body - w.before))
      c.tail = true
    } else {
      c.start = snapFrame(Math.min(w.from, Math.max(0, body - 1)))
      if (c.type !== 'sfx') c.dur = snapFrame(Math.min(c.dur, Math.max(1, body - c.start)))
    }
    if (isAudioType(c.type)) q = insertClip(q, c, null, c.start)
    else over.push({ clip: c, row: y.row })
  }
  return lay(q, over)
}

/** Finds the preset's files (in this project, in the folder, or in the gallery) and puts it all in as one step. */
export async function applyPreset(s: Studio, x: Preset) {
  const ids: Record<string, string> = {}
  let lost = 0
  for (const [k, f] of Object.entries(x.files)) {
    const have = s.p.media.find((m) => !s.state.missing.has(m.id) && ((f.lib && m.lib === f.lib) || (m.size === f.size && m.name === f.name)))
    if (have) {
      ids[k] = have.id
      continue
    }
    const file = f.path ? await readFile(s.root, f.path).catch(() => null) : null
    const m = file && file.size > 1 ? await s.takeOne(new File([file], f.name, { type: file.type }), [f.kind], f.lib) : f.lib ? await s.fromGallery({ id: f.lib, name: f.name }) : null
    if (m) ids[k] = m.id
    else lost++
  }
  s.edit((p) => putPreset(p, x, ids))
  s.player.refresh()
  const f = s.p.clips.find((c) => c.tpl && c.type === 'frame')
  s.select(f ? [f.id] : [])
  s.notify({
    text: lost ? tr('“{0}” বসেছে, তবে এর একটি ছবি বা ভিডিও এই কম্পিউটারে নেই। সেটি আবার দিন।', x.name) : tr('“{0}” প্রিসেট বসেছে।', x.name),
    action: { label: tr('ফিরিয়ে আনুন'), run: () => s.undo() },
  })
}

// ---- keeping them ----

const FILE = 'presets.json'
/** The name they go under among the user's studio backups on the server. */
export const PRESET_PID = 'presetsv1'
const MAX = 60

function readOne(o: any): Preset | null {
  if (!o || typeof o.id !== 'string' || !/^[a-z0-9]{4,24}$/.test(o.id) || typeof o.name !== 'string') return null
  const base = { id: o.id, name: o.name.slice(0, 60), updated: Number(o.updated) || 0 }
  const blank = newProject('x')
  const empty: Preset = { ...base, parts: [], canvas: '16:9', bg: '#000000', loudness: '-14', defaults: {}, clips: [], files: {} }
  if (o.gone) return { ...empty, gone: true }
  const files: Preset['files'] = {}
  for (const [k, f] of Object.entries((o.files ?? {}) as Record<string, any>)) {
    if (!f || !/^[a-z0-9]{1,24}$/.test(k)) continue
    files[k] = {
      name: String(f.name ?? 'file').slice(0, 200),
      kind: f.kind === 'video' || f.kind === 'audio' ? f.kind : 'image',
      size: Number(f.size) || 0,
      ...(typeof f.path === 'string' && /^presets\/[^/\\]+$/.test(f.path) && !f.path.includes('..') ? { path: f.path } : {}),
      ...(Number(f.lib) > 0 ? { lib: Number(f.lib) } : {}),
    }
  }
  const media = Object.entries(files).map(([id, f]) => ({ id, name: f.name, kind: f.kind, path: 'media/x', size: f.size, duration: 0, w: 1, h: 1, hasAudio: f.kind !== 'image' }))
  const clips: PresetClip[] = []
  for (const y of Array.isArray(o.clips) ? o.clips.slice(0, 80) : []) {
    // one clip at a time through the project's own reader, which knows every field
    const p = normalizeProject({ ...blank, media, clips: [{ ...y?.clip, track: blank.tracks[0].id }] })
    const clip = p?.clips[0]
    const part = PARTS.find((x) => x.id === y?.part)?.id
    const w = y?.place
    if (!clip || !part || !['span', 'start', 'tail', 'front', 'back'].includes(w?.at)) continue
    const n = (v: unknown) => (Number.isFinite(Number(v)) ? Math.max(0, Number(v)) : 0)
    clips.push({ part, clip: { ...clip, track: '' }, row: n(y.row), place: w.at === 'span' ? { at: 'span', from: n(w.from), short: n(w.short) } : w.at === 'start' ? { at: 'start', from: n(w.from) } : w.at === 'tail' ? { at: 'tail', before: Number(w.before) || 0 } : { at: w.at } })
  }
  const p = normalizeProject({ ...blank, canvas: o.canvas, bg: o.bg, loudness: o.loudness })!
  return {
    ...base,
    parts: PARTS.map((x) => x.id).filter((x) => Array.isArray(o.parts) && o.parts.includes(x)),
    canvas: CANVASES.some((c) => c.id === o.canvas) ? o.canvas : '16:9',
    bg: p.bg,
    loudness: p.loudness,
    defaults: normalizeDefaults(o.defaults ?? {}),
    ...(o.thumb && typeof o.thumb === 'object' ? { thumb: normalizeThumb(o.thumb) } : {}),
    clips,
    files,
  }
}
const readAll = (list: unknown): Preset[] => (Array.isArray(list) ? list.map(readOne).filter((x): x is Preset => !!x) : [])
/** The newer of each; a deleted one stays deleted. */
export function mergePresets(a: Preset[], b: Preset[]): Preset[] {
  const m = new Map(a.map((x) => [x.id, x]))
  for (const x of b) {
    const y = m.get(x.id)
    if (!y || x.updated > y.updated) {
      // where a file lies is known only to the folder it lies in
      m.set(x.id, y && !x.gone ? { ...x, files: Object.fromEntries(Object.entries(x.files).map(([k, f]) => [k, { ...f, path: f.path ?? y.files[k]?.path }])) } : x)
    }
  }
  return [...m.values()].sort((x, y) => y.updated - x.updated)
}

export class PresetStore {
  private list: Preset[] = []
  private shown: Preset[] = []
  private subs = new Set<() => void>()
  private ready: Promise<void> | null = null
  root: Dir
  constructor(root: Dir) {
    this.root = root
  }
  subscribe = (f: () => void) => {
    this.subs.add(f)
    void this.load()
    return () => void this.subs.delete(f)
  }
  get = () => this.shown
  private set(list: Preset[]) {
    this.list = list
    this.shown = list.filter((x) => !x.gone)
    this.subs.forEach((f) => f())
  }
  private async local(): Promise<Preset[]> {
    const f = await readFile(this.root, FILE).catch(() => null)
    if (!f) return []
    try {
      return readAll(JSON.parse(await f.text()).presets)
    } catch {
      return []
    }
  }
  load(): Promise<void> {
    this.ready ??= (async () => {
      this.set(mergePresets(await this.local(), this.list))
      const far = await StudioProjectsApi.get(PRESET_PID).then((r) => readAll((r.data as { presets?: unknown })?.presets), () => null)
      const mine = this.list
      const all = mergePresets(mine, far ?? [])
      this.set(all)
      if (JSON.stringify(all) !== JSON.stringify(mine)) await this.write()
      else if (mine.length && far && JSON.stringify(mergePresets(far, mine).map((x) => [x.id, x.updated])) !== JSON.stringify(mergePresets(far, []).map((x) => [x.id, x.updated]))) void this.send()
      // nothing on the server yet (or it was cleared away): put it there again
      else if (mine.length && !far) void this.send()
    })()
    return this.ready
  }
  private write = () => writeFile(this.root, FILE, JSON.stringify({ v: 1, presets: this.list }))
  private send = () =>
    StudioProjectsApi.save(PRESET_PID, 'স্টুডিওর প্রিসেট', { tracks: [], clips: [], presets: this.list }).catch(() => undefined)

  /** Another tab may have saved since: its presets are read again first. */
  private async keep(x: Preset) {
    await this.load()
    const all = mergePresets(mergePresets(await this.local(), this.list), [x])
    const live = all.filter((y) => !y.gone)
    if (live.length > MAX) throw new Error(tr('একসাথে ৬০টির বেশি প্রিসেট রাখা যায় না। পুরোনো কিছু মুছে আবার চেষ্টা করুন।'))
    this.set([...live, ...all.filter((y) => y.gone).slice(0, 60)])
    await this.write()
    void this.send()
  }

  /** Saves the project's set-up, with copies of the files it needs in the folder's `presets/`. */
  async add(s: Studio, name: string, parts: PartId[], id?: string): Promise<Preset> {
    const x = capture(s.p, name, parts, id)
    for (const [k, f] of Object.entries(x.files)) {
      const same = this.list.flatMap((y) => Object.values(y.files)).find((y) => y.path && y.size === f.size && y.name === f.name)
      if (same) {
        f.path = same.path
        continue
      }
      const file = s.bank.files.get(k)
      if (!file) {
        if (f.lib) continue
        throw new Error(tr('“{0}” ফাইলটি পাওয়া যাচ্ছে না, তাই প্রিসেটে রাখা গেল না। আগে ফাইলটি দেখিয়ে দিন।', f.name))
      }
      f.path = await freeName(this.root, 'presets', f.name)
      await copyIn(this.root, f.path, file)
    }
    await this.keep(x)
    return x
  }
  async rename(x: Preset, name: string) {
    await this.keep({ ...x, name: name.trim().slice(0, 60) || x.name, updated: Date.now() })
  }
  async remove(x: Preset) {
    await this.keep({ ...x, gone: true, parts: [], clips: [], files: {}, thumb: undefined, updated: Date.now() })
  }
}

// r70: one preset may be starred to dress every new video by itself (this device's choice)
const AUTO = 'meeha-studio3:auto-preset'
let auto = ''
try {
  auto = localStorage.getItem(AUTO) ?? ''
} catch {
  // private mode: none
}
const autoSubs = new Set<() => void>()
export const autoPreset = () => auto
export function setAutoPreset(id: string) {
  auto = id
  try {
    localStorage.setItem(AUTO, id)
  } catch {
    // lasts for this visit
  }
  autoSubs.forEach((f) => f())
}
export const useAutoPreset = () => useSyncExternalStore((f) => (autoSubs.add(f), () => void autoSubs.delete(f)), autoPreset)
/** The starred preset, once the list is read. */
export async function loadAutoPreset(root: Dir): Promise<Preset | undefined> {
  if (!auto) return undefined
  const s = presetsOf(root)
  await s.load().catch(() => undefined)
  return s.get().find((x) => x.id === auto)
}

const stores = new WeakMap<Dir, PresetStore>()
export function presetsOf(root: Dir): PresetStore {
  let s = stores.get(root)
  if (!s) stores.set(root, (s = new PresetStore(root)))
  return s
}
export function usePresets(root: Dir): Preset[] {
  const s = presetsOf(root)
  return useSyncExternalStore(s.subscribe, s.get)
}

/** A plain project with the preset in it, for its little picture. */
export function sample(x: Preset, title: string): Project {
  const p = newProject('ভিডিও', x.canvas)
  p.media = [{ id: 'a', name: 'a', path: '', kind: 'image', size: 1, duration: 0, w: 1600, h: 900, hasAudio: false }]
  p.clips = [
    { ...newClip('image', { media: 'a', motion: 'still', dur: 8 }), track: mainTrack(p).id, start: 0 },
    ...(title ? [{ ...newClip('frame', { dur: 0.1, tpl: true }), track: p.tracks[0].id, frame: { ...(x.clips.find((c) => c.clip.frame)?.clip.frame ?? ({} as NonNullable<Clip['frame']>)), title } }] : []),
  ]
  return putPreset(p, x, {})
}
