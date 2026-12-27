/**
 * r66 — one open studio project: its state, undo, saving, and the work that goes on behind it
 * (copying files in, light copies, timeline pictures, the render). The screens read it with
 * useStudio(); the playhead is not in here — it lives in the player, so playing repaints nothing else.
 */
import { useSyncExternalStore } from 'react'
import { AdminVideosApi, PhotocardApi, StudioProjectsApi, VideoKitApi, streamMediaFile, type Video, type VideoKit } from '../lib/api'
import { bnDate } from '../lib/videoEdit/motion'
import { loadFonts, loadLogo } from '../lib/videoEdit/assets'
import { houseInfo } from '../lib/videoEdit/houseads'
import { downloadMediaFile } from '../lib/api'
import { Bank } from './bank'
import { newKit, type Kit } from './compose'
import { filmStrip, kindOf, makeProxy, probe, wantsProxy, wavePeaks, type Strip } from './media'
import {
  canvasOf,
  clipEnd,
  duplicateClips,
  endCards,
  filesOf,
  hasSource,
  followEnd,
  insertClip,
  isAudioType,
  mainTrack,
  missingUsed,
  newClip,
  newProject,
  onCanvas, onTrack,
  pack,
  patchClip,
  removeClips,
  splitAt,
  uid,
  type CanvasId,
  type Clip,
  type MediaItem,
  type Project,
} from './model'
import { Player } from './player'
import { renderProject, RenderCancelled, type Options, type Progress, type Rendered } from './render'
import { copyIn, createProject, fileAt, freeName, lockProject, openProject, readFile, removeFile, saveOpenCopy, saveProject, searchLost, writeFile, type Dir, type StoreMode } from './storage'
import { tr } from './i18n'
import { keepVersion } from './versions'

export interface Job {
  id: string
  label: string
  ratio: number | null
}
export interface Notice {
  text: string
  bad?: boolean
  action?: { label: string; run: () => void }
}
export type RenderState = { kind: 'idle' } | { kind: 'run'; p: Progress; part?: [number, number] } | { kind: 'done'; r: Rendered; url: string; more: { r: Rendered; url: string; canvas: CanvasId }[] } | { kind: 'error'; text: string }

export interface State {
  project: Project
  sel: string[]
  missing: Set<string>
  save: 'saved' | 'dirty' | 'saving' | 'error'
  backedUp: number | null
  canUndo: boolean
  canRedo: boolean
  jobs: Job[]
  strips: Record<string, Strip>
  peaks: Record<string, Uint8Array>
  notice: Notice | null
  render: RenderState
  /** Correspondent's files whose HD has reached the site since. */
  hdReady: { item: MediaItem; id: number }[]
  /** Times chosen in the tools, shown on the timeline. */
  marks: [number, number][]
}

export interface Shared {
  kit: Kit
  api: VideoKit | null
}

/** Fonts, logo and house details; without a connection the studio still opens with the built-in ones. */
export async function loadShared(): Promise<Shared> {
  const [api, card] = await Promise.all([VideoKitApi.get().catch(() => null), PhotocardApi.kit().catch(() => null), loadFonts()])
  const own = api?.logo?.id ? await downloadMediaFile(api.logo.id).catch(() => null) : null
  const logo = await loadLogo(own).catch(() => loadLogo())
  return { api, kit: newKit({ logo, house: houseInfo(card?.house?.social, card?.house?.campus), website: api?.website || 'meeha.news', dateText: bnDate(), reporter: '' }) }
}

const HISTORY = 100
const say = (e: unknown) => (e instanceof Error && e.message ? e.message : tr('কাজটি করা যায়নি।'))
const isAbort = (e: unknown) => e instanceof DOMException && e.name === 'AbortError'

/** The first movements of pictures put on the main row, one after another. */
const KEEP = ['whole', 'float', 'whole-out'] as const

export class Studio {
  state: State
  bank: Bank
  player: Player
  shared: Shared
  root: Dir
  dir: Dir
  folder: string
  mode: StoreMode
  private subs = new Set<() => void>()
  private past: Project[] = []
  private future: Project[] = []
  private lastKey = ''
  private lastAt = 0
  private saveTimer: ReturnType<typeof setTimeout> | undefined
  private backupTimer: ReturnType<typeof setTimeout> | undefined
  private backupDirty = false
  private saving: Promise<void> = Promise.resolve()
  private stop = new AbortController()
  private renderStop: AbortController | null = null
  private behind: Promise<void> = Promise.resolve()
  private behindLight: Promise<void> = Promise.resolve()
  private queued = new Set<string>()
  private clip: Clip[] = []
  private unlock: () => void
  private lastLook = 0
  private coverAt = 0
  private stage: HTMLCanvasElement | null = null

  private constructor(root: Dir, dir: Dir, folder: string, mode: StoreMode, project: Project, shared: Shared, unlock: () => void) {
    this.root = root
    this.dir = dir
    this.folder = folder
    this.mode = mode
    this.shared = shared
    this.unlock = unlock
    this.bank = new Bank(dir)
    this.player = new Player(this.bank, shared.kit, project)
    this.state = { project, sel: [], missing: new Set(), save: 'saved', backedUp: null, canUndo: false, canRedo: false, jobs: [], strips: {}, peaks: {}, notice: null, render: { kind: 'idle' }, hdReady: [], marks: [] }
  }

  static async open(root: Dir, folder: string, mode: StoreMode, shared: Shared): Promise<Studio> {
    const { dir, project } = await openProject(root, folder)
    const unlock = await lockProject(project.id)
    if (!unlock) throw new Error(tr('এই প্রজেক্টটি অন্য একটি ট্যাবে খোলা আছে। আগে সেটি বন্ধ করুন।'))
    const s = new Studio(root, dir, folder, mode, pack(project), shared, unlock)
    await saveOpenCopy(dir, project).catch(() => undefined)
    await s.look()
    const lost = missingUsed(s.state.project, s.state.missing)
    if (lost.length) await s.findLost()
    void keepVersion(dir, project, '', true).catch(() => null)
    s.prepare()
    void s.checkHd()
    document.addEventListener('visibilitychange', s.onVisible)
    window.addEventListener('beforeunload', s.onLeave)
    return s
  }

  // ---- state ----

  subscribe = (f: () => void) => {
    this.subs.add(f)
    return () => void this.subs.delete(f)
  }
  private set(p: Partial<State>) {
    this.state = { ...this.state, ...p }
    this.subs.forEach((f) => f())
  }
  get p() {
    return this.state.project
  }
  setStage(c: HTMLCanvasElement | null) {
    this.stage = c
  }

  private noticeT = 0
  notify(n: Notice | null) {
    clearTimeout(this.noticeT)
    this.set({ notice: n })
    // a fault stays until it is read; the rest goes by itself
    if (n && !n.bad) this.noticeT = window.setTimeout(() => this.set({ notice: null }), n.action ? 14000 : 7000)
  }
  private fail(e: unknown) {
    if (!isAbort(e)) this.notify({ text: say(e), bad: true })
  }

  /** Every change goes through here. Changes with the same `key` close together are one undo step (a drag, a slider). */
  edit(fn: (p: Project) => Project, key = '') {
    const old = this.p
    const made = fn(old)
    if (made === old) return
    const next = followEnd(old, made, this.state.sel)
    const now = performance.now()
    if (!key || key !== this.lastKey || now - this.lastAt > 1500) {
      this.past.push(old)
      if (this.past.length > HISTORY) this.past.shift()
    }
    this.lastKey = key
    this.lastAt = now
    this.future = []
    this.apply({ ...next, updated: Date.now() })
  }
  private apply(project: Project) {
    const have = new Set(project.clips.map((c) => c.id))
    const sel = this.state.sel.every((id) => have.has(id)) ? this.state.sel : this.state.sel.filter((id) => have.has(id))
    this.set({ project, sel, canUndo: this.past.length > 0, canRedo: this.future.length > 0, save: 'dirty' })
    this.player.setProject(project)
    this.saveSoon()
  }
  undo() {
    const p = this.past.pop()
    if (!p) return
    this.future.push(this.p)
    this.lastKey = ''
    this.back(p)
  }
  redo() {
    const p = this.future.pop()
    if (!p) return
    this.past.push(this.p)
    this.lastKey = ''
    this.back(p)
  }
  /** Files relinked or given a light copy since then keep their new place. */
  private back(p: Project) {
    const now = new Map(this.p.media.map((m) => [m.id, m]))
    this.apply({ ...p, media: p.media.map((m) => (now.has(m.id) ? { ...now.get(m.id)!, talk: m.talk } : m)) })
    void this.look().then(() => this.prepare())
  }
  /** Everything done since `before` was the project becomes a single undo step. */
  asOneStep(before: Project) {
    const i = this.past.indexOf(before)
    if (i >= 0) this.past.length = i + 1
    this.lastKey = ''
  }
  endGesture() {
    this.lastKey = ''
  }

  select(ids: string[]) {
    this.set({ sel: ids })
    this.player.showSettled(ids.length === 1 ? ids[0] : '')
  }
  patch(id: string, d: Partial<Clip> | ((c: Clip) => Partial<Clip>), key = '') {
    this.edit((p) => patchClip(p, id, d), key && `${key}:${id}`)
  }

  // ---- editing ----

  add(clip: Clip, track: string | null = null, start = this.player.time) {
    this.edit((p) => insertClip(p, clip, track, start))
    const c = this.p.clips.find((x) => x.id === clip.id)
    // show what was added when the playhead is not on it
    if (c && !this.player.playing && (c.type === 'scene' || this.player.time < c.start || this.player.time >= clipEnd(c))) this.player.seek(c.start + (c.type === 'scene' ? c.dur / 2 : 0))
    this.select([clip.id])
  }

  /** A file of the project onto the timeline: `where` = a row and a time, or 'over' = on top of the picture at the playhead. */
  addMedia(m: MediaItem, where?: { track: string | null; start: number } | 'over') {
    const p = this.p
    const { w: W, h: H } = canvasOf(p.canvas)
    const base = { media: m.id, dur: m.kind === 'image' ? 5 : Math.max(0.3, Math.floor(m.duration * 30) / 30) }
    if (m.kind === 'audio') {
      this.add(newClip('audio', { ...base, ...this.preset(m) }), where && where !== 'over' ? where.track : null, where && where !== 'over' ? where.start : this.player.time)
      return
    }
    const clip = newClip(m.kind, { ...base, ...this.preset(m) })
    const main = mainTrack(p)
    // a picture moves by itself from the start, and never loses a side to it
    if (m.kind === 'image') clip.motion = KEEP[onTrack(p, main.id).filter((c) => c.type === 'image').length % KEEP.length]
    const row = where && where !== 'over' ? where.track : null
    const onMain = where === undefined || row === main.id || !onTrack(p, main.id).some((c) => c.type !== 'scene')
    if (onMain) {
      const at = where && where !== 'over' && row === main.id ? where.start : 1e6
      const row0 = onTrack(p, main.id)
      const card = endCards(p)[0]
      // what is added goes before the end card, not after it
      const to = card && at >= card.start ? card.start - 1e-3 : at
      this.add(row0.length && row0[0] !== card && p.defaults?.trans ? { ...clip, trans: p.defaults.trans } : clip, main.id, to)
      this.suggestCanvas(m)
      return
    }
    // over the main picture: a smaller box in the middle, its own shape
    const ar = m.w && m.h ? m.w / m.h : 16 / 9
    const w = Math.min(0.45, (0.6 * H * ar) / W)
    const h = (w * W) / ar / H
    this.add({ ...clip, motion: 'still', fit: 'contain', w, h, x: (1 - w) / 2, y: (1 - h) / 2, animIn: 'zoom', animInDur: 0.5, animOut: 'fade', animOutDur: 0.35, vol: m.kind === 'video' ? 0 : 1 }, row, where && where !== 'over' ? where.start : this.player.time)
  }

  /** What the project's preset says about sound and fit, for a clip that has just come. */
  private preset(m: MediaItem): Partial<Clip> {
    const d = this.p.defaults
    if (!d) return {}
    return {
      ...(m.hasAudio && d.vol !== undefined ? { vol: d.vol, clean: d.clean ?? 'off', denoise: d.denoise ?? 'off', unmusic: d.unmusic ?? 'off' } : {}),
      ...(m.kind !== 'audio' && d.fit ? { fit: d.fit } : {}),
    }
  }

  private suggestCanvas(m: MediaItem) {
    if (this.p.clips.filter((c) => c.media && c.type !== 'ad').length > 1 || !m.w || !m.h) return
    const best = bestCanvas(m.w, m.h)
    const tall = (id: CanvasId) => canvasOf(id).h > canvasOf(id).w
    if (tall(best) !== tall(this.p.canvas) && m.w !== m.h) this.notify({ text: tall(best) ? tr('ফাইলটি লম্বা, ক্যানভাস চওড়া।') : tr('ফাইলটি চওড়া, ক্যানভাস লম্বা।'), action: { label: tr('ক্যানভাস {0} করুন', tr(canvasOf(best).name)), run: () => this.setCanvas(best) } })
  }
  setCanvas(id: CanvasId) {
    this.edit((p) => onCanvas(p, id))
  }

  split() {
    const r = splitAt(this.p, this.player.time, this.state.sel)
    if (!r.made.length) {
      this.notify({ text: tr('লাল দাগটি ক্লিপের মাঝে রাখুন, তারপর কাটুন।') })
      return
    }
    this.edit(() => r.project)
    this.select(r.made)
  }
  remove(ripple = false) {
    if (!this.state.sel.length) return
    this.edit((p) => removeClips(p, this.state.sel, ripple))
  }
  duplicate() {
    if (!this.state.sel.length) return
    const r = duplicateClips(this.p, this.state.sel)
    this.edit(() => r.project)
    this.select(r.made)
  }
  copy() {
    this.clip = this.p.clips.filter((c) => this.state.sel.includes(c.id))
    return this.clip.length
  }
  paste() {
    if (!this.clip.length) return
    const t0 = Math.min(...this.clip.map((c) => c.start))
    const made: string[] = []
    this.edit((p) => {
      let out = p
      for (const c of this.clip) {
        if (c.media && !p.media.some((m) => m.id === c.media)) continue
        const n = { ...structuredClone(c), id: uid() }
        made.push(n.id)
        out = insertClip(out, n, p.tracks.some((t) => t.id === c.track) ? c.track : null, this.player.time + c.start - t0)
      }
      return out
    })
    this.select(made)
  }
  private styleOf: Clip | null = null
  copyStyle(id: string) {
    this.styleOf = this.p.clips.find((c) => c.id === id) ?? null
    if (this.styleOf) this.notify({ text: tr('সাজ কপি হয়েছে। এবার অন্য ক্লিপ বেছে “সাজ বসান” চাপুন।') })
  }
  get hasStyle() {
    return !!this.styleOf
  }
  /** The look, movement and sound settings of one clip onto the chosen ones; words, files and times stay. */
  pasteStyle(ids = this.state.sel) {
    const a = this.styleOf
    if (!a) return
    const pic = (c: Clip) => c.type === 'video' || c.type === 'image'
    const heard = hasSource
    let n = 0
    this.edit((p) => ({
      ...p,
      clips: p.clips.map((c) => {
        if (!ids.includes(c.id) || c.id === a.id) return c
        const d: Partial<Clip> = {}
        if (pic(a) && pic(c)) Object.assign(d, { look: { ...a.look }, fit: a.fit, radius: a.radius, border: a.border, borderColor: a.borderColor, shadow: a.shadow, opacity: a.opacity, ...(a.type === c.type && a.motion !== 'parts' && a.motion !== 'custom' ? { motion: a.motion } : {}) })
        if (heard(a) && heard(c)) Object.assign(d, { vol: a.vol, clean: a.clean, denoise: a.denoise, unmusic: a.unmusic, fadeIn: a.fadeIn, fadeOut: a.fadeOut })
        if (a.type === c.type) {
          if (a.text && c.text) Object.assign(d, { text: { ...a.text, text: c.text.text }, opacity: a.opacity, rot: a.rot })
          if (a.shape && c.shape) d.shape = { ...c.shape, color: a.shape.color, filled: a.shape.filled }
          if (a.graphic && c.graphic) d.graphic = { ...c.graphic, color: a.graphic.color }
          if (a.info && c.info) d.info = { ...c.info, dark: a.info.dark, color: a.info.color, titleScale: a.info.titleScale, textScale: a.info.textScale }
          if (a.lower && c.lower) d.lower = { ...a.lower, text: c.lower.text, sub: c.lower.sub }
        }
        if (c.type !== 'scene' && !isAudioType(c.type)) Object.assign(d, a.type === c.type || (pic(a) && pic(c)) ? { animIn: a.animIn, animInDur: a.animInDur, animOut: a.animOut, animOutDur: a.animOutDur } : {})
        if (!Object.keys(d).length) return c
        n++
        return { ...c, ...d }
      }),
    }))
    this.notify({ text: n ? tr('সাজ বসেছে। লেখা ও সময় আগের মতোই আছে।') : tr('এই ধরনের ক্লিপে ওই সাজ বসে না। একই ধরনের ক্লিপ বেছে নিন।') })
  }
  /** Fills the frame, name plate or music over the whole video. */
  stretch(id: string) {
    this.edit((p) => {
      const c = p.clips.find((x) => x.id === id)
      if (!c) return p
      const rest = p.clips.filter((x) => x.id !== id && x.track === c.track)
      const from = Math.max(0, ...rest.filter((x) => x.start < c.start).map(clipEnd))
      const to = Math.min(...rest.filter((x) => x.start >= c.start).map((x) => x.start), Infinity)
      const end = Math.max(0, ...p.clips.filter((x) => x.id !== id && !(isAudioType(x.type) && x.type !== 'audio')).map(clipEnd))
      if (end <= from) return p
      return patchClip(p, id, { start: from, dur: Math.max(0.2, Math.min(end, to) - from) })
    })
  }

  // ---- files ----

  mark(marks: [number, number][]) {
    this.set({ marks })
  }
  job(label: string, ratio: number | null = null) {
    const id = uid()
    this.set({ jobs: [...this.state.jobs, { id, label, ratio }] })
    let told = 0
    return {
      at: (r: number) => {
        const now = performance.now()
        if (now - told < 120 && r < 1) return
        told = now
        this.set({ jobs: this.state.jobs.map((j) => (j.id === id ? { ...j, ratio: r } : j)) })
      },
      end: () => this.set({ jobs: this.state.jobs.filter((j) => j.id !== id) }),
    }
  }

  /** Takes files in: usable at once, copied into the project's folder behind the scenes. */
  async importFiles(files: File[], where?: { track: string | null; start: number } | 'over' | 'none') {
    let at = where && typeof where === 'object' ? where.start : 0
    for (const file of files) {
      try {
        const same = this.p.media.find((m) => m.size === file.size && m.name === file.name && !this.state.missing.has(m.id))
        const m = same ?? (await this.take(file))
        if (!m) continue
        if (where !== 'none') {
          this.addMedia(m, where && typeof where === 'object' ? { track: where.track, start: at } : where)
          at += m.duration || 5
        }
      } catch (e) {
        this.fail(new Error(`${file.name}: ${say(e)}`))
      }
    }
  }
  /** One file into the project, not onto the timeline (a thumbnail's face, an advertiser's picture). */
  async takeOne(file: File, kinds: MediaItem['kind'][], lib?: number): Promise<MediaItem | null> {
    try {
      const k = kindOf(file)
      if (!k || !kinds.includes(k)) throw new Error(kinds.includes('audio') ? tr('এখানে একটি শব্দের ফাইল দিন।') : kinds.length > 1 ? tr('এখানে ছবি বা ভিডিও দিন।') : kinds[0] === 'image' ? tr('এখানে একটি ছবি দিন।') : tr('এখানে একটি ভিডিও দিন।'))
      return this.p.media.find((m) => m.size === file.size && m.name === file.name && !this.state.missing.has(m.id)) ?? (await this.take(file, lib))
    } catch (e) {
      this.fail(new Error(`${file.name}: ${say(e)}`))
      return null
    }
  }
  /** Runs a longer job with its own line at the bottom; a fault is told to the user. */
  async work(label: string, fn: (at: (r: number) => void, signal: AbortSignal) => Promise<void>) {
    const j = this.job(label, 0)
    try {
      await fn(j.at, this.stop.signal)
    } catch (e) {
      this.fail(e)
    } finally {
      j.end()
    }
  }
  /** A file of the publisher's gallery, fetched once into the project's folder. */
  async fromGallery(g: { id: number; name: string }): Promise<MediaItem | null> {
    const have = this.p.media.find((m) => m.lib === g.id)
    if (have && !this.state.missing.has(have.id)) return have
    const j = this.job(tr('গ্যালারি থেকে আসছে: {0}', g.name), 0)
    try {
      const path = await pull(this.dir, g.id, g.name, j.at, this.stop.signal)
      const f = (await readFile(this.dir, path))!
      const info = await probe(f)
      if (have) {
        this.swap(have, { path, size: f.size, ...info })
        await this.look(true)
        this.player.refresh()
        this.prepare()
        return this.p.media.find((m) => m.id === have.id) ?? null
      }
      const m: MediaItem = { id: uid(), name: path.slice(6), path, size: f.size, ...info, lib: g.id }
      this.bank.files.set(m.id, f)
      this.edit((p) => ({ ...p, media: [...p.media, m] }))
      this.prepare()
      return m
    } catch (e) {
      this.fail(e)
      return null
    } finally {
      j.end()
    }
  }
  private async take(file: File, lib?: number): Promise<MediaItem | null> {
    if (!kindOf(file)) throw new Error(tr('এই ধরনের ফাইল নেওয়া যায় না। ভিডিও, ছবি বা শব্দের ফাইল দিন।'))
    const info = await probe(file)
    const id = uid()
    // reserve the name now, so two files dropped together do not take the same one
    const path = await freeName(this.dir, 'media', file.name)
    await writeFile(this.dir, path, new Blob([' ']))
    const m: MediaItem = { id, name: file.name, path, size: file.size, ...info, ...(lib ? { lib } : {}) }
    this.bank.files.set(id, file)
    this.bank.copying.add(id)
    this.edit((p) => ({ ...p, media: [...p.media, m] }))
    void this.bring(m, file)
    return m
  }
  private async bring(m: MediaItem, file: File) {
    const j = this.job(tr('ফোল্ডারে রাখা হচ্ছে: {0}', m.name), 0)
    try {
      await copyIn(this.dir, m.path, file, j.at, this.stop.signal)
      this.bank.copying.delete(m.id)
      await this.look(true)
      this.prepare()
    } catch (e) {
      this.bank.copying.delete(m.id)
      if (isAbort(e)) return
      this.fail(e instanceof DOMException && e.name === 'QuotaExceededError' ? new Error(tr('ফোল্ডারের ডিস্কে জায়গা নেই। জায়গা খালি করে ফাইলটি আবার দিন।')) : e)
      await this.look(true)
    } finally {
      j.end()
    }
  }

  /** Which files are really in the folder. */
  async look(force = false) {
    const now = performance.now()
    if (!force && now - this.lastLook < 1500 && this.lastLook) return
    this.lastLook = now
    const had = this.state.missing
    const missing = await this.bank.refresh(this.p)
    if (missing.size !== had.size || [...missing].some((x) => !had.has(x))) {
      this.set({ missing })
      this.player.refresh()
    }
  }
  private onVisible = () => {
    if (document.visibilityState === 'visible') void this.look()
    else {
      void this.saveNow()
      void this.backup()
    }
  }
  private onLeave = (e: BeforeUnloadEvent) => {
    void this.saveNow()
    if (this.state.render.kind === 'run' || this.bank.copying.size || this.state.save !== 'saved') e.preventDefault()
  }

  /** Looks for lost files by itself; returns how many came back. */
  async findLost(): Promise<number> {
    const lost = missingUsed(this.p, this.state.missing)
    if (!lost.length) return 0
    const j = this.job(tr('হারানো ফাইল খোঁজা হচ্ছে'))
    try {
      const found = await searchLost(this.root, this.dir, lost)
      for (const f of found) {
        const path = f.path ?? (await freeName(this.dir, 'media', f.file.name))
        if (!f.path) await copyIn(this.dir, path, f.file, j.at, this.stop.signal)
        this.setMedia(f.item.id, { path, name: f.file.name })
      }
      if (found.length) {
        await this.look(true)
        this.prepare()
      }
      return found.length
    } catch (e) {
      this.fail(e)
      return 0
    } finally {
      j.end()
    }
  }
  private setMedia(id: string, d: Partial<MediaItem>) {
    // not an undo step: where a file lies is not an edit
    this.apply({ ...this.p, updated: Date.now(), media: this.p.media.map((m) => (m.id === id ? { ...m, ...d } : m)) })
  }

  /** The user shows where a lost file is (or another one to use instead). */
  async relink(id: string, file: File) {
    const m = this.p.media.find((x) => x.id === id)
    if (!m) return
    const j = this.job(tr('জোড়া দেওয়া হচ্ছে: {0}', file.name), 0)
    try {
      const info = await probe(file)
      if (info.kind !== m.kind) throw new Error(m.kind === 'image' ? tr('এখানে একটি ছবি দিন।') : m.kind === 'video' ? tr('এখানে একটি ভিডিও দিন।') : tr('এখানে একটি শব্দের ফাইল দিন।'))
      const path = await freeName(this.dir, 'media', file.name)
      await copyIn(this.dir, path, file, j.at, this.stop.signal)
      this.swap(m, { path, name: file.name, size: file.size, ...info })
      if (m.kind !== 'image' && info.duration > m.duration + 0.5) this.notify({ text: tr('“{0}” আগের ফাইলের চেয়ে লম্বা। ঠিক ফাইলটি দিয়েছেন কি না চালিয়ে দেখে নিন।', file.name) })
      await this.look(true)
      this.player.refresh()
      this.prepare()
    } catch (e) {
      this.fail(e)
    } finally {
      j.end()
    }
  }
  private swap(m: MediaItem, d: Partial<MediaItem>) {
    this.bank.drop(m.id)
    const strips = { ...this.state.strips }
    const peaks = { ...this.state.peaks }
    delete strips[m.id]
    delete peaks[m.id]
    this.queued.delete(m.id)
    this.set({ strips, peaks })
    if (m.proxy) void removeFile(this.dir, m.proxy).catch(() => undefined)
    this.setMedia(m.id, { ...d, proxy: undefined })
    // a shorter file: clips may not run past its end
    const len = d.duration ?? 0
    if (len && len < m.duration - 0.1) {
      const over = this.p.clips.filter((c) => c.media === m.id && c.in + c.dur * c.speed > len + 0.05)
      if (over.length) {
        this.edit((p) => pack({ ...p, clips: p.clips.map((c) => (over.includes(c) ? { ...c, in: Math.min(c.in, Math.max(0, len - 0.3)), dur: Math.max(0.2, Math.min(c.dur, (len - Math.min(c.in, Math.max(0, len - 0.3))) / c.speed)) } : c)) }))
        this.notify({ text: tr('নতুন ফাইলটি আগেরটির চেয়ে ছোট, তাই কিছু ক্লিপ ছোট হয়েছে।') })
      }
    }
  }

  /** Fetches a correspondent's file again (lost here, or its HD has come). */
  async fetchAgain(m: MediaItem, attachmentId: number, hd: boolean) {
    const j = this.job(tr('নামানো হচ্ছে: {0}', m.name), 0)
    try {
      const path = await pull(this.dir, attachmentId, m.name, j.at, this.stop.signal)
      const f = (await readFile(this.dir, path))!
      const info = await probe(f)
      const old = m.path
      this.swap(m, { path, size: f.size, ...info, origin: { ...m.origin!, attachmentId, hd } })
      if (old !== path) await removeFile(this.dir, old).catch(() => undefined)
      this.set({ hdReady: this.state.hdReady.filter((x) => x.item.id !== m.id) })
      await this.look(true)
      this.player.refresh()
      this.prepare()
    } catch (e) {
      this.fail(e)
    } finally {
      j.end()
    }
  }
  private async checkHd() {
    const waiting = this.p.media.filter((m) => m.origin && !m.origin.hd)
    if (!waiting.length) return
    const v = await AdminVideosApi.get(waiting[0].origin!.videoId).catch(() => null)
    if (!v) return
    const hdReady = waiting.flatMap((item) => {
      const f = sourceFiles(v).find((x) => x.clip === item.origin!.clip)
      return f?.hd ? [{ item, id: f.id }] : []
    })
    if (hdReady.length) this.set({ hdReady })
  }

  removeMedia(id: string) {
    this.edit((p) => pack({ ...p, media: p.media.filter((m) => m.id !== id), clips: p.clips.flatMap((c) => {
        if (!filesOf(c).includes(id)) return [c]
        // an advertisement or a frame stays, without the picture
        if (c.type === 'ad') return [{ ...c, media: undefined }]
        if (c.frame) return [{ ...c, frame: { ...c.frame, adMedia: '' } }]
        if (c.call && c.media !== id) return [{ ...c, call: { ...c.call, a: { ...c.call.a, photo: c.call.a.photo === id ? '' : c.call.a.photo }, b: { ...c.call.b, photo: c.call.b.photo === id ? '' : c.call.b.photo } } }]
        return []
      }), ...(p.thumb && (p.thumb.image === id || p.thumb.face === id) ? { thumb: { ...p.thumb, image: p.thumb.image === id ? '' : p.thumb.image, face: p.thumb.face === id ? '' : p.thumb.face } } : {}) }))
  }

  /** Timeline pictures, waves and light copies for files that have none yet, one after another. */
  private prepare() {
    for (const m of this.p.media) {
      if (this.queued.has(m.id) || this.state.missing.has(m.id) || !this.bank.files.has(m.id)) continue
      this.queued.add(m.id)
      this.behind = this.behind.then(() => this.prepareOne(m.id)).catch(() => undefined)
    }
  }
  private async prepareOne(id: string) {
    const now = () => this.p.media.find((x) => x.id === id)
    const m = now()
    const f = this.bank.files.get(id)
    if (!m || !f || this.stop.signal.aborted) return
    if (m.kind !== 'audio' && !this.state.strips[id]) {
      const s = await filmStrip(f, m).catch(() => null)
      if (s) this.set({ strips: { ...this.state.strips, [id]: s } })
    }
    if (m.hasAudio && !this.state.peaks[id]) {
      const w = await wavePeaks(f, m.duration, this.stop.signal).catch(() => null)
      if (w) this.set({ peaks: { ...this.state.peaks, [id]: w } })
    }
    // light copies take longest: every file gets its picture first
    if (wantsProxy(m)) this.behindLight = this.behindLight.then(() => this.makeLight(id)).catch(() => undefined)
  }
  private async makeLight(id: string) {
    const now = () => this.p.media.find((x) => x.id === id)
    const m = now()
    const f = this.bank.files.get(id)
    if (m && f && !this.bank.light.has(id) && !this.stop.signal.aborted) {
      const j = this.job(tr('এডিটের জন্য হালকা কপি: {0}', m.name), 0)
      try {
        const path = await makeProxy(this.dir, m, f, j.at, this.stop.signal)
        const light = await readFile(this.dir, path)
        if (light && now()) {
          this.bank.setLight(id, light)
          this.setMedia(id, { proxy: path })
          this.player.refresh()
        }
      } catch {
        // no light copy: editing goes on with the original, only slower
      } finally {
        j.end()
      }
    }
  }

  // ---- saving ----

  private saveSoon() {
    clearTimeout(this.saveTimer)
    this.saveTimer = setTimeout(() => void this.saveNow(), 1500)
    this.backupDirty = true
    if (!this.backupTimer) this.backupTimer = setTimeout(() => void this.backup(), 20_000)
  }
  saveNow(): Promise<void> {
    clearTimeout(this.saveTimer)
    if (this.state.save === 'saved') return this.saving
    this.saving = this.saving.then(async () => {
      const p = this.p
      this.set({ save: 'saving' })
      try {
        await saveProject(this.dir, p)
        this.set({ save: this.p === p ? 'saved' : 'dirty' })
        await this.cover()
      } catch (e) {
        this.set({ save: 'error' })
        this.notify({ text: tr('ফোল্ডারে সেভ করা যায়নি। {0}', e instanceof DOMException && e.name === 'NotAllowedError' ? tr('ফোল্ডারের অনুমতি উঠে গেছে, পাতাটি আবার খুলে “Allow” দিন।') : tr('ফোল্ডারটি আছে কি না দেখুন।')), bad: true, action: { label: tr('আবার চেষ্টা'), run: () => void this.saveNow() } })
      }
    })
    return this.saving
  }
  private async cover() {
    const c = this.stage
    if (!c?.width || !this.p.clips.length || performance.now() - this.coverAt < 8000) return
    this.coverAt = performance.now()
    const k = 320 / Math.max(c.width, c.height)
    const s = new OffscreenCanvas(Math.round(c.width * k), Math.round(c.height * k))
    s.getContext('2d')!.drawImage(c, 0, 0, s.width, s.height)
    await writeFile(this.dir, 'cache/cover.jpg', await s.convertToBlob({ type: 'image/jpeg', quality: 0.75 })).catch(() => undefined)
  }
  /** The recipe only: names, times, texts. Never a picture or a video. */
  private async backup() {
    clearTimeout(this.backupTimer)
    this.backupTimer = undefined
    if (!this.backupDirty) return
    this.backupDirty = false
    const p = this.p
    await StudioProjectsApi.save(p.id, p.name, p)
      .then(() => this.set({ backedUp: Date.now() }))
      .catch(() => {
        this.backupDirty = true
      })
  }

  // ---- the finished video ----

  async render(o: Options) {
    if (this.state.render.kind === 'run') return
    this.player.pause()
    this.clearRender()
    const stop = new AbortController()
    this.renderStop = stop
    this.set({ render: { kind: 'run', p: { stage: 'prepare', ratio: 0, eta: null } } })
    const made: { r: Rendered; url: string; canvas: CanvasId }[] = []
    try {
      await this.look(true)
      const p0 = this.p
      const shapes = [p0.canvas, ...(o.also ?? []).filter((c) => c !== p0.canvas)]
      for (const [i, canvas] of shapes.entries()) {
        const part: [number, number] | undefined = shapes.length > 1 ? [i + 1, shapes.length] : undefined
        // r70: the same edit on other canvases, one file after another, each named by its shape
        const q = i ? { ...onCanvas(p0, canvas), name: `${p0.name} ${canvas.replace(':', 'x')}` } : p0
        const r = await renderProject(q, this.bank, this.shared.kit, o, (p) => this.set({ render: { kind: 'run', p, part } }), stop.signal)
        made.push({ r, url: URL.createObjectURL(r.file), canvas })
      }
      const [first, ...more] = made
      this.set({ render: { kind: 'done', r: first.r, url: first.url, more } })
    } catch (e) {
      // the shapes that were ready are not lost
      const [first, ...more] = made
      if (first) {
        this.set({ render: { kind: 'done', r: first.r, url: first.url, more } })
        this.notify({ text: stop.signal.aborted || e instanceof RenderCancelled ? tr('থামানো হয়েছে। যে মাপগুলো আগেই তৈরি হয়েছিল সেগুলো আছে।') : tr('সব মাপ তৈরি হয়নি: {0}', say(e)), bad: !stop.signal.aborted })
        return
      }
      this.set({ render: stop.signal.aborted || e instanceof RenderCancelled ? { kind: 'idle' } : { kind: 'error', text: say(e) } })
    }
  }
  cancelRender() {
    this.renderStop?.abort()
  }
  clearRender() {
    if (this.state.render.kind === 'done') for (const x of [this.state.render, ...this.state.render.more]) URL.revokeObjectURL(x.url)
    if (this.state.render.kind !== 'run') this.set({ render: { kind: 'idle' } })
  }

  async close() {
    this.cancelRender()
    this.player.pause()
    this.coverAt = -1e9
    await this.saveNow()
    void this.backup()
    this.stop.abort()
    document.removeEventListener('visibilitychange', this.onVisible)
    window.removeEventListener('beforeunload', this.onLeave)
    this.player.dispose()
    this.clearRender()
    for (const s of Object.values(this.state.strips)) URL.revokeObjectURL(s.url)
    this.bank.dispose()
    this.unlock()
  }
}

export function useStudio<T>(s: Studio, pick: (st: State) => T): T {
  return useSyncExternalStore(s.subscribe, () => pick(s.state))
}

export function bestCanvas(w: number, h: number): CanvasId {
  const r = w / Math.max(1, h)
  return r > 1.2 ? '16:9' : r > 0.9 ? '1:1' : r > 0.7 ? '4:5' : '9:16'
}

// ---- "Edit in Studio" ----

export interface SourceFile {
  /** Which attachment to download. */
  id: number
  /** The clip it belongs to (the quick copy's id: the same before and after the HD comes). */
  clip: number
  hd: boolean
  name: string
}

/** The correspondent's originals of a video news, in order; the HD where it has arrived. */
export function sourceFiles(v: Video): SourceFile[] {
  const base = (v.title || `video-${v.id}`).trim()
  if (v.footage?.length) return v.footage.map((f, i) => ({ id: f.hd_id ?? f.id, clip: f.id, hd: !!f.hd_id, name: `${base} ${i + 1}` }))
  const main = v.edit?.original_attachment_id ?? v.video_attachment_id
  if (!main && !v.hd_attachment_id) return []
  return [{ id: v.hd_attachment_id ?? main!, clip: main ?? v.hd_attachment_id!, hd: !!v.hd_attachment_id || !v.hd_state || v.hd_state.state === 'done', name: base }]
}

const EXT: Record<string, string> = { 'video/mp4': 'mp4', 'video/quicktime': 'mov', 'video/webm': 'webm', 'video/x-matroska': 'mkv', 'video/x-m4v': 'm4v', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'image/avif': 'avif', 'image/svg+xml': 'svg', 'audio/mpeg': 'mp3', 'audio/mp4': 'm4a', 'audio/wav': 'wav', 'audio/ogg': 'ogg' }

/** Downloads one of the site's files straight to the project's media folder. */
async function pull(dir: Dir, id: number, name: string, onProgress: (r: number) => void, signal: AbortSignal): Promise<string> {
  const tmp = `cache/download-${id}-${uid()}`
  const w = await (await fileAt(dir, tmp, true)).createWritable()
  try {
    const type = await streamMediaFile(id, (c) => w.write(c as Uint8Array<ArrayBuffer>), (a, b) => b && onProgress(a / b), signal)
    await w.close()
    const ext = EXT[type.split(';')[0].trim()] ?? 'mp4'
    const path = await freeName(dir, 'media', `${name.replace(/\.[a-z0-9]{2,4}$/i, '')}.${ext}`)
    const f = (await readFile(dir, tmp))!
    const h = (await fileAt(dir, tmp)) as FileSystemFileHandle & { move?: (d: Dir, n: string) => Promise<void> }
    try {
      if (!h.move) throw new Error('no move')
      await h.move(await dir.getDirectoryHandle('media', { create: true }), path.slice(6))
    } catch {
      await copyIn(dir, path, f)
    }
    return path
  } catch (e) {
    await w.abort().catch(() => undefined)
    if (signal.aborted) throw new DOMException('cancelled', 'AbortError')
    throw e
  } finally {
    await removeFile(dir, tmp).catch(() => undefined)
  }
}

/** Downloads a video news' files and makes a project of them. Returns the project's folder. */
export async function projectFromVideo(root: Dir, v: Video, onProgress: (text: string, r: number) => void, signal: AbortSignal): Promise<string> {
  const files = sourceFiles(v)
  if (!files.length) throw new Error(tr('এই ভিডিও নিউজে কোনো ভিডিও ফাইল নেই (শুধু ইউটিউব লিংক)।'))
  let p = newProject(v.title || tr('ভিডিও {0}', v.id))
  p.source = { videoId: v.id, title: v.title }
  const { dir, folder } = await createProject(root, p)
  try {
    for (let i = 0; i < files.length; i++) {
      const s = files[i]
      const label = files.length > 1 ? tr('ভিডিও {0}/{1} নামছে', i + 1, files.length) : tr('ভিডিও নামছে')
      onProgress(label, 0)
      const path = await pull(dir, s.id, s.name, (r) => onProgress(label, r), signal)
      const f = (await readFile(dir, path))!
      const info = await probe(f)
      const m: MediaItem = { id: uid(), name: path.slice(6), path, size: f.size, ...info, origin: { videoId: v.id, attachmentId: s.id, hd: s.hd, clip: s.clip } }
      if (!i) p.canvas = bestCanvas(m.w, m.h)
      p = { ...p, media: [...p.media, m] }
      p = insertClip(p, newClip('video', { media: m.id, dur: Math.floor(m.duration * 30) / 30 }), mainTrack(p).id, 1e6)
    }
    await saveProject(dir, p)
    return folder
  } catch (e) {
    await root.removeEntry(folder, { recursive: true }).catch(() => undefined)
    throw e
  }
}
