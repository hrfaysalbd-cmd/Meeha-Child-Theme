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
import type { FrameId, Graphic, GraphicKind, IntroId, LookFilter, LowerThirdId, MusicId, OutroId, StickerKind, TransitionId } from '../lib/videoEdit/config'
import { DEFAULT_CONFIG, FRAMES, GRAPHICS, INTROS, LOOK_FILTERS, LOWER_THIRDS, MUSIC, OUTROS, STICKERS, TRANSITIONS } from '../lib/videoEdit/config'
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

export type ClipType = 'video' | 'image' | 'text' | 'shape' | 'graphic' | 'info' | 'lower' | 'frame' | 'scene' | 'brand' | 'blur' | 'audio' | 'music' | 'sfx'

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
export type MotionId = 'still' | 'zoom-in' | 'zoom-out' | 'pan-left' | 'pan-right' | 'pan-up' | 'pan-down' | 'drift' | 'custom' | 'parts' | 'tiles'
export const MOTIONS: { id: MotionId; name: string; hint: string }[] = [
  { id: 'still', name: 'স্থির', hint: 'ছবি নড়বে না' },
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

export type InfoKind = 'bars' | 'columns' | 'line' | 'donut' | 'stats' | 'steps' | 'list' | 'table'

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
  trans: TransitionId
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
  info?: { kind: InfoKind; title: string; rows: string; unit: string; source: string; dark: boolean; color: string }
  lower?: { style: LowerThirdId; text: string; sub: string; pos: 'bl' | 'br' | 'tl' | 'tr' | 'bc' }
  frame?: { id: FrameId; title: string; kicker: string; footer: 'ticker' | 'brand' | 'ad-text' | 'none'; ticker: string; adText: string; date: boolean; titlePos: 'top' | 'bottom'; titleScale: number; badgeMode: 'auto' | 'custom' | 'off'; badge: string; inset: boolean }
  scene?: { id: string; text: string; sfx: boolean }
  brand?: { kind: 'logo' | 'watermark'; corner: 'tr' | 'tl' | 'br' | 'bl'; size: number; plate: boolean; anim: 'reveal' | 'spin' | 'pulse' | 'static' }
  blur?: { mode: 'blur' | 'pixel' }
  music?: MusicId
  sfx?: SfxId
  /** Music: goes down while someone speaks. */
  duck: boolean
  /** Speech: low hum cut, voice brought forward. */
  clean: boolean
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
}

export const uid = () => Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4)
const r3 = (n: number) => Math.round(n * 1000) / 1000
/** Clip edges sit on whole frames. */
export const snapFrame = (t: number) => Math.round(t * FPS) / FPS

export const DEFAULT_LOOK3: Look = { filter: 'none', brightness: 1, contrast: 1, saturation: 1 }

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
    clean: false,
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

export const clipEnd = (c: Clip) => c.start + c.dur
export const projectEnd = (p: Project) => p.clips.reduce((m, c) => Math.max(m, clipEnd(c)), 0)
export const isAudioType = (t: ClipType) => t === 'audio' || t === 'music' || t === 'sfx'
export const trackKindFor = (t: ClipType): Track['kind'] => (isAudioType(t) ? 'audio' : 'visual')
/** Things with a box on the canvas that can be dragged and resized. */
export const hasBox = (c: Clip) => ['video', 'image', 'text', 'shape', 'graphic', 'info', 'blur'].includes(c.type)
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
  const media = c.type === 'video' || c.type === 'audio'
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
  const used = new Set(p.clips.map((c) => c.media).filter(Boolean))
  return p.media.filter((m) => used.has(m.id) && missing.has(m.id))
}

export const sceneDur = (id: string): number => {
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

const TYPES: ClipType[] = ['video', 'image', 'text', 'shape', 'graphic', 'info', 'lower', 'frame', 'scene', 'brand', 'blur', 'audio', 'music', 'sfx']
export const INFO_KINDS: { id: InfoKind; name: string; hint: string; rows: string; title: string; unit: string }[] = [
  { id: 'bars', name: 'দণ্ড চার্ট', hint: 'নামের পাশে লম্বা দণ্ড — কে কত', title: 'কোন জেলায় কত', rows: 'ঢাকা | 45\nচট্টগ্রাম | 32\nরাজশাহী | 18\nখুলনা | 12', unit: '' },
  { id: 'columns', name: 'খাড়া চার্ট', hint: 'বছর বা মাস ধরে তুলনা', title: 'বছর ধরে হিসাব', rows: '২০২৩ | 40\n২০২৪ | 55\n২০২৫ | 48\n২০২৬ | 72', unit: '' },
  { id: 'line', name: 'রেখাচিত্র', hint: 'সময়ের সাথে ওঠানামা', title: 'দামের ওঠানামা', rows: 'জানু | 52\nফেব্রু | 55\nমার্চ | 61\nএপ্রিল | 58\nমে | 66', unit: '৳' },
  { id: 'donut', name: 'ভাগের চার্ট', hint: 'মোটের কত ভাগ কার', title: 'কার ভাগ কত', rows: 'কৃষি | 40\nশিল্প | 35\nসেবা | 25', unit: '%' },
  { id: 'stats', name: 'বড় সংখ্যা', hint: 'এক নজরে দুই-তিনটি সংখ্যা', title: 'এক নজরে', rows: 'নিহত | 12\nআহত | 48\nউদ্ধার | 130', unit: '' },
  { id: 'steps', name: 'ঘটনাক্রম', hint: 'সময় ধরে কী ঘটল', title: 'যেভাবে ঘটল', rows: 'সকাল ৮টা | আগুনের সূত্রপাত\nসকাল ৮:২০ | ফায়ার সার্ভিস পৌঁছায়\nদুপুর ১২টা | আগুন নিয়ন্ত্রণে', unit: '' },
  { id: 'list', name: 'মূল পয়েন্ট', hint: 'পয়েন্ট একে একে আসে', title: 'যা জানা গেল', rows: 'তদন্ত কমিটি গঠন\nতিন দিনের মধ্যে প্রতিবেদন\nক্ষতিগ্রস্তরা সহায়তা পাবেন', unit: '' },
  { id: 'table', name: 'টেবিল', hint: 'সারি ও কলাম — | দিয়ে ভাগ করুন', title: 'বাজারদর', rows: 'পণ্য | গত সপ্তাহ | আজ\nচাল | ৬৫ | ৭০\nডাল | ১২০ | ১২৫\nপেঁয়াজ | ৮০ | ৬০', unit: '' },
]
export const INFO_COLORS = ['#2A6FDB', '#D98A0B', '#15803D', '#D6409F', '#7C3AED']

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
      ...(safePath(m.proxy) ? { proxy: safePath(m.proxy) } : {}),
      ...(m.origin && num(m.origin.videoId, 0, 0, 1e12) ? { origin: { videoId: num(m.origin.videoId, 0, 0, 1e12), attachmentId: num(m.origin.attachmentId, 0, 0, 1e12), hd: !!m.origin.hd, clip: num(m.origin.clip, 0, 0, 1e12) } } : {}),
    }))
  const ids = new Set(tracks.map((t) => t.id))
  const mediaIds = new Set(media.map((m) => m.id))
  const anims = ANIMS.map((a) => a.id)
  const clips: Clip[] = []
  for (const c of o.clips as any[]) {
    if (!c || !TYPES.includes(c.type) || !ids.has(c.track)) continue
    if (['video', 'image', 'audio'].includes(c.type) && !mediaIds.has(c.media)) continue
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
      trans: oneOf(c.trans, TRANSITIONS.map((t) => t.id), 'none'),
      transDur: num(c.transDur, 0.6, 0.3, 1.5),
      media: typeof c.media === 'string' ? c.media : undefined,
      in: num(c.in, 0, 0, 86400),
      speed: num(c.speed, 1, 0.25, 4),
      vol: num(c.vol, 1, 0, 2),
      fadeIn: num(c.fadeIn, 0, 0, 20),
      fadeOut: num(c.fadeOut, 0, 0, 20),
      fit: oneOf(c.fit, ['cover', 'contain', 'blur'] as const, 'blur'),
      zoom: num(c.zoom, 1, 1, 5),
      panX: num(c.panX, 0, -1, 1),
      panY: num(c.panY, 0, -1, 1),
      flip: !!c.flip,
      radius: num(c.radius, 0, 0, 0.5),
      border: num(c.border, 0, 0, 0.05),
      borderColor: hex(c.borderColor, '#FFFFFF'),
      shadow: !!c.shadow,
      look: { filter: oneOf(c.look?.filter, LOOK_FILTERS.map((f) => f.id), 'none'), brightness: num(c.look?.brightness, 1, 0.5, 1.6), contrast: num(c.look?.contrast, 1, 0.5, 1.6), saturation: num(c.look?.saturation, 1, 0, 2) },
      motion: oneOf(c.motion, MOTIONS.map((m) => m.id), 'still'),
      from: view(c.from),
      to: view(c.to, 1.3),
      parts: (Array.isArray(c.parts) ? c.parts : []).slice(0, 10).map((v: any) => view(v, 2.2)),
      span: [num(c.span?.[0], 0, 0, 1), num(c.span?.[1], 1, 0, 1)],
      duck: c.duck !== false,
      clean: !!c.clean,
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
    } else if (c.type === 'info') {
      const g = c.info ?? {}
      out.info = { kind: oneOf(g.kind, INFO_KINDS.map((x) => x.id), 'bars'), title: str(g.title, 160), rows: str(g.rows, 2000), unit: str(g.unit, 20), source: str(g.source, 160), dark: !!g.dark, color: hex(g.color, INFO_COLORS[0]) }
    } else if (c.type === 'lower') {
      out.lower = { style: oneOf(c.lower?.style, LOWER_THIRDS.map((x) => x.id), 'lt-nil'), text: str(c.lower?.text, 120), sub: str(c.lower?.sub, 160), pos: oneOf(c.lower?.pos, ['bl', 'br', 'tl', 'tr', 'bc'] as const, 'bl') }
    } else if (c.type === 'frame') {
      const f = c.frame ?? {}
      out.frame = {
        id: oneOf(f.id, FRAMES.map((x) => x.id) as FrameId[], 'news'),
        title: str(f.title, 300),
        kicker: str(f.kicker, 60),
        footer: oneOf(f.footer, ['ticker', 'brand', 'ad-text', 'none'] as const, 'ticker'),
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
      const known = [...INTROS, ...OUTROS].some((s) => s.id === c.scene?.id && s.duration) || HOUSE_ADS.some((h) => `house-${h.id}` === c.scene?.id)
      if (!known) continue
      out.scene = { id: c.scene.id, text: str(c.scene.text, 300), sfx: c.scene.sfx !== false }
    } else if (c.type === 'brand') {
      out.brand = { kind: c.brand?.kind === 'watermark' ? 'watermark' : 'logo', corner: oneOf(c.brand?.corner, ['tr', 'tl', 'br', 'bl'] as const, 'tr'), size: num(c.brand?.size, DEFAULT_CONFIG.logo.size, 3, 14), plate: c.brand?.plate !== false, anim: oneOf(c.brand?.anim, ['reveal', 'spin', 'pulse', 'static'] as const, 'reveal') }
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
    ...(o.source && num(o.source.videoId, 0, 0, 1e12) ? { source: { videoId: num(o.source.videoId, 0, 0, 1e12), title: str(o.source.title, 300) } } : {}),
  }
}

export const sfxClipDur = (id: SfxId) => snapFrame(sfxLength(id) + 0.1)
