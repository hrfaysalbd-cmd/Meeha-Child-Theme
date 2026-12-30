/**
 * r76 (Hafiz: "ভিডিও ব্যাকগ্রাউন্ডে রেন্ডার হবে … অন্য ভিডিও এডিট হতে থাকবে") — the finished videos are made
 * behind the editor. A job takes the edit as it stood when it was started and has its own hold on the
 * files, so its project can be changed or closed and another one opened meanwhile. One is made at a
 * time; the next begins by itself. The tab has to stay open.
 */
import { useSyncExternalStore } from 'react'
import { Bank } from './bank'
import { newKit, type Kit } from './compose'
import { onCanvas, type CanvasId, type Project } from './model'
import { RenderCancelled, renderProject, type Options, type Progress, type Rendered } from './render'
import { makeShip, saveShip, type Ship } from './ship'
import { writeFile, type Dir, type StoreMode } from './storage'
import { digits, tr } from './i18n'

export interface Made {
  r: Rendered
  url: string
  canvas: CanvasId
}
export interface Job {
  id: number
  folder: string
  mode: StoreMode
  project: Project
  opts: Options
  state: 'wait' | 'run' | 'done' | 'error'
  p: Progress
  part?: [number, number]
  made: Made[]
  ship: Ship | null
  error: string
  /** Its result has been looked at: opening "ভিডিও তৈরি" again starts anew. */
  seen: boolean
  /** Some of the shapes could not be made. */
  note: string
}
interface Work {
  dir: Dir
  kit: Kit
  files: Map<string, File>
  missing: Set<string>
  stop: AbortController
}

const AUTO = 'meeha-studio3:auto-download'
const say = (e: unknown) => (e instanceof Error && e.message ? e.message : tr('ভিডিওটি তৈরি করা যায়নি।'))

class Desk {
  jobs: Job[] = []
  private work = new Map<number, Work>()
  private subs = new Set<() => void>()
  private done = new Set<(j: Job) => void>()
  private n = 0
  /** The editor plays: rendering gives way, so the picture and the sound do not stumble. */
  playing = false

  subscribe = (f: () => void) => (this.subs.add(f), () => void this.subs.delete(f))
  get = () => this.jobs
  onDone(f: (j: Job) => void) {
    this.done.add(f)
    return () => void this.done.delete(f)
  }
  private set(id: number, d: Partial<Job>) {
    this.jobs = this.jobs.map((j) => (j.id === id ? { ...j, ...d } : j))
    this.subs.forEach((f) => f())
  }
  get busy() {
    return this.jobs.some((j) => j.state === 'run' || j.state === 'wait')
  }
  /** Whether finished videos are also put in the browser's downloads. By itself only where there is no folder. */
  auto(mode: StoreMode) {
    try {
      const v = localStorage.getItem(AUTO)
      return v === null ? mode === 'browser' : v === '1'
    } catch {
      return mode === 'browser'
    }
  }
  setAuto(on: boolean) {
    try {
      localStorage.setItem(AUTO, on ? '1' : '0')
    } catch {
      // private mode: the default stays
    }
    this.jobs = [...this.jobs]
    this.subs.forEach((f) => f())
  }

  start(x: { folder: string; mode: StoreMode; project: Project; opts: Options; dir: Dir; kit: Kit; files: Map<string, File>; missing: Set<string> }) {
    const id = ++this.n
    // asked in the press itself: the browser shows its question only then
    if ('Notification' in window && Notification.permission === 'default') void Notification.requestPermission().catch(() => undefined)
    this.work.set(id, { dir: x.dir, kit: newKit(x.kit), files: new Map(x.files), missing: new Set(x.missing), stop: new AbortController() })
    this.jobs = [...this.jobs, { id, folder: x.folder, mode: x.mode, project: x.project, opts: x.opts, state: 'wait', p: { stage: 'prepare', ratio: 0, eta: null }, made: [], ship: null, error: '', seen: false, note: '' }]
    this.subs.forEach((f) => f())
    void this.next()
    return id
  }
  cancel(id: number) {
    const j = this.jobs.find((x) => x.id === id)
    if (j?.state === 'wait') this.drop(id)
    else this.work.get(id)?.stop.abort()
  }
  look(id: number) {
    const j = this.jobs.find((x) => x.id === id)
    if (j && !j.seen && (j.state === 'done' || j.state === 'error')) this.set(id, { seen: true })
  }
  drop(id: number) {
    const j = this.jobs.find((x) => x.id === id)
    if (!j || j.state === 'run') return
    for (const m of j.made) URL.revokeObjectURL(m.url)
    for (const t of j.ship?.thumbs ?? []) URL.revokeObjectURL(t.url)
    this.work.delete(id)
    this.jobs = this.jobs.filter((x) => x.id !== id)
    this.subs.forEach((f) => f())
  }

  private leave = (e: BeforeUnloadEvent) => e.preventDefault()
  private async next() {
    if (this.jobs.some((j) => j.state === 'run')) return
    const j = this.jobs.find((x) => x.state === 'wait')
    if (!j) {
      window.removeEventListener('beforeunload', this.leave)
      return
    }
    window.addEventListener('beforeunload', this.leave)
    this.set(j.id, { state: 'run' })
    await this.make(j).catch(() => undefined)
    void this.next()
  }
  private async make(j: Job) {
    const w = this.work.get(j.id)!
    const bank = new Bank(w.dir)
    for (const [k, f] of w.files) bank.files.set(k, f)
    bank.missing = w.missing
    const made: Made[] = []
    const shapes: CanvasId[] = [j.project.canvas, ...(j.opts.also ?? []).filter((c) => c !== j.project.canvas)]
    try {
      for (const [i, canvas] of shapes.entries()) {
        const part: [number, number] | undefined = shapes.length > 1 ? [i + 1, shapes.length] : undefined
        // r70: the same edit on other canvases, one file after another, each named by its shape
        const q = i ? { ...onCanvas(j.project, canvas), name: `${j.project.name} ${canvas.replace(':', 'x')}` } : j.project
        const r = await renderProject(q, bank, w.kit, j.opts, (p) => this.set(j.id, { p, part }), w.stop.signal, this.rest)
        made.push({ r, url: URL.createObjectURL(r.file), canvas })
      }
    } catch (e) {
      const halted = w.stop.signal.aborted || e instanceof RenderCancelled
      if (!made.length) {
        bank.dispose()
        this.work.delete(j.id)
        if (halted) {
          this.set(j.id, { state: 'wait' })
          this.drop(j.id)
        } else {
          this.set(j.id, { state: 'error', error: say(e) })
          this.tell(j.id)
        }
        return
      }
      // the shapes that were ready are not lost
      this.set(j.id, { note: halted ? tr('থামানো হয়েছে। যে মাপগুলো আগেই তৈরি হয়েছিল সেগুলো আছে।') : tr('সব মাপ তৈরি হয়নি: {0}', say(e)) })
    }
    // the covers and the words for the post; a video without them is still a finished video
    const ship = await makeShip(j.project, bank, w.kit).catch(() => null)
    const path = made[0].r.path.replace(/\.[^.]+$/, '')
    if (ship && j.mode === 'folder') await saveShip(ship, path, (name, data) => writeFile(w.dir, name, data)).catch(() => undefined)
    bank.dispose()
    this.work.delete(j.id)
    this.set(j.id, { state: 'done', made, ship })
    if (this.auto(j.mode)) for (const m of made) download(m)
    this.tell(j.id)
  }
  /** Between two frames the screen gets its turn; timers sleep in a hidden tab, a message does not. */
  private rest = async () => {
    if (this.playing && document.visibilityState === 'visible') await new Promise((r) => setTimeout(r, 45))
    else
      await new Promise<void>((r) => {
        const c = new MessageChannel()
        c.port1.onmessage = () => (c.port1.close(), r())
        c.port2.postMessage(0)
      })
  }
  private tell(id: number) {
    const j = this.jobs.find((x) => x.id === id)
    if (!j) return
    this.done.forEach((f) => f(j))
    if (!document.hasFocus() && 'Notification' in window && Notification.permission === 'granted') {
      try {
        const n = new Notification(j.state === 'done' ? tr('ভিডিও তৈরি হয়েছে') : tr('ভিডিও তৈরি হয়নি'), { body: j.state === 'done' ? j.project.name : `${j.project.name}: ${j.error}`, tag: `meeha-render-${id}` })
        n.onclick = () => (window.focus(), n.close())
      } catch {
        // phones allow this only from a service worker; the note on the page is there
      }
    }
  }
}
export const desk = new Desk()
export const useDesk = () => useSyncExternalStore(desk.subscribe, desk.get)

export function download(m: Made) {
  const a = document.createElement('a')
  a.href = m.url
  a.download = m.r.path.split('/').pop()!
  document.body.append(a)
  a.click()
  a.remove()
}
/** 0..1 over all of the stages of the file being made. */
export const ratioOf = (j: Job) => (j.p.stage === 'loudness' ? j.p.ratio * 0.08 : j.p.stage === 'render' ? 0.08 + j.p.ratio * 0.9 : j.p.stage === 'finish' ? 0.99 : 0)
export const percent = (j: Job) => {
  const one = ratioOf(j)
  return digits(String(Math.floor((j.part ? (j.part[0] - 1 + one) / j.part[1] : one) * 100)))
}
