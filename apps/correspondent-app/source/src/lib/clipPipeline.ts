/**
 * r46 — how one video clip goes up (used for the main video and for every
 * extra footage clip):
 *
 *   1. quick copy: on the phone, 720p at ~1.8 Mbit/s (480p on a slow line),
 *      like YouTube's "SD first";
 *   2. that copy goes up in several pieces at once (newsroom-os 1.28.0);
 *   3. the untouched original then goes up in the background as the HD file
 *      (see hdQueue below), linked to the quick copy on the server, so the
 *      editor can start at once and the studio renders from HD once it is in.
 *
 * Every step is timed, so a slow upload can be explained ("কোথায় সময় গেল").
 */
import { ApiError, MediaApi, blobReadable, formatBytes, unreadableError, videoTooLargeMessage, type UploadProgress } from './api'
import { canShrink, etaText, hdPref, onWifi, quickPlan } from './videoTarget'
import { hdKeepAlive } from './native'

export interface ClipStep {
  phase: 'check' | 'shrink' | 'send' | 'done'
  percent: number
  loaded: number
  total: number
  note?: string
  status?: string
}

export interface ClipResult {
  id: number
  url: string
  name: string
  size: number
  /** The original is going up separately as the HD file. */
  hdPending: boolean
  /** "ছোট করা ৪২ সে · পাঠানো ১ মি ১০ সে · ২.১ MB/s" */
  timing: string
}

const bn = (n: number | string) => String(n).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[+d])
export function secsText(ms: number) {
  const s = Math.max(1, Math.round(ms / 1000))
  return s < 60 ? `${bn(s)} সে` : `${bn(Math.floor(s / 60))} মি ${bn(s % 60)} সে`
}

let lastSpeed: { at: number; bps: number | null } | null = null
/** One line-speed check per few minutes is enough for a batch of clips. */
async function speed(signal?: AbortSignal) {
  if (lastSpeed && Date.now() - lastSpeed.at < 5 * 60_000) return lastSpeed.bps
  const bps = await MediaApi.speedTest(signal)
  lastSpeed = { at: Date.now(), bps }
  return bps
}

/**
 * Prepares (quick copy) and uploads one clip. `serverMax` is the server's
 * limit for a normal upload; the original is checked against the HD limit.
 */
export async function uploadClip(file: File, serverMax: number, onStep: (s: ClipStep) => void, signal?: AbortSignal): Promise<ClipResult> {
  const t0 = performance.now()
  let toSend = file
  let note = ''
  let shrinkMs = 0
  let shrunk = false
  let bigOriginal = false
  onStep({ phase: 'check', percent: 0, loaded: 0, total: file.size })
  // r40: a file the phone cannot read would fail every step as a "network error"
  if (!(await blobReadable(file))) throw unreadableError('/media/video')
  if (file.size > 12 * 1048576 && !canShrink() && serverMax > 0 && file.size > serverMax) {
    // no encoder on this phone at all — send the original under the HD cap
    bigOriginal = true
    note = 'এই ফোনে ছোট করা যায় না — আসল ফাইলটিই যাচ্ছে (বড় ফাইল, সময় লাগবে)'
  }
  if (file.size > 12 * 1048576 && canShrink()) {
    const bps = await speed(signal)
    const q = quickPlan(bps)
    try {
      const { planShrink, shrinkVideo, ShrinkCancelled } = await import('./videoShrink')
      try {
        const cap = serverMax > 0 ? serverMax * 0.92 : 180 * 1048576
        const plan = await planShrink(file, cap, q)
        const srcShort = plan ? Math.min(plan.width, plan.height) : 0
        if (plan && (plan.short < srcShort || plan.estimate < file.size * 0.8)) {
          onStep({ phase: 'shrink', percent: 0, loaded: 0, total: file.size, note: `${formatBytes(file.size)} → প্রায় ${formatBytes(plan.estimate)} · ${q.label}` })
          const s0 = performance.now()
          const out = await shrinkVideo(file, cap, { ...q, signal, onProgress: (r) => onStep({ phase: 'shrink', percent: Math.min(99, Math.floor(r * 100)), loaded: 0, total: file.size, note: `${formatBytes(file.size)} → প্রায় ${formatBytes(plan.estimate)} · ${q.label}` }) })
          shrinkMs = performance.now() - s0
          const base = file.name.replace(/\.[^.]+$/, '') || 'video'
          toSend = new File([out.blob], `${base}-meeha-${Math.min(out.width, out.height)}p.${out.ext}`, { type: out.mime })
          shrunk = true
          const eta = etaText(toSend.size, bps)
          note = `${formatBytes(file.size)} → ${formatBytes(toSend.size)} · ${bn(Math.min(out.width, out.height))}p${eta ? ' · ' + eta : ''}`
        }
      } catch (err) {
        if (err instanceof ShrinkCancelled || signal?.aborted) throw err
        const why = err instanceof Error && err.message ? err.message : ''
        // 1.28.2 — the phone could not make the quick copy (often an HEVC
        // recording it cannot decode): the untouched original goes up anyway,
        // up to the server's HD cap, and the desk shrinks it in the studio.
        if (serverMax > 0 && file.size > serverMax) bigOriginal = true
        note = `ছোট করা গেল না${why ? ` (${why})` : ''} — আসল ফাইলটিই যাচ্ছে${bigOriginal ? ' (বড় ফাইল, সময় লাগবে)' : ''}`
      }
    } catch (err) {
      if (signal?.aborted) throw err
      throw err
    }
  }
  if (!bigOriginal && serverMax > 0 && toSend.size > serverMax) throw new ApiError(videoTooLargeMessage(toSend.size, serverMax), 413, 'nros_video_too_large', 'client', '/media/video')

  const u0 = performance.now()
  onStep({ phase: 'send', percent: 0, loaded: 0, total: toSend.size, note })
  const res = await MediaApi.uploadVideo(toSend, (p: UploadProgress) => onStep({ phase: 'send', percent: p.percent, loaded: p.loaded, total: p.total, status: p.status, note }), { signal, original: bigOriginal })
  const sendMs = performance.now() - u0
  const rate = sendMs > 500 ? toSend.size / (sendMs / 1000) : 0
  const timing = [shrinkMs ? `ছোট করা ${secsText(shrinkMs)}` : '', `পাঠানো ${secsText(sendMs)}`, rate ? `${bn((rate / 1048576).toFixed(1))} MB/s` : '', `মোট ${secsText(performance.now() - t0)}`].filter(Boolean).join(' · ')
  onStep({ phase: 'done', percent: 100, loaded: toSend.size, total: toSend.size, note })
  if (shrunk) hdQueue.add(file, res.id)
  return { id: res.id, url: res.url, name: toSend.name, size: toSend.size, hdPending: shrunk && hdPref() !== 'never', timing }
}

// ---------------------------------------------------------------------------
// Background HD originals: one at a time.
// r50 (field report: "a 26-second video's HD had not come an hour after the 720p"): the queue
// lived only in memory, so closing the app, the phone killing it in the background, or one
// failed request lost the HD for good. Now every waiting original is copied into the phone's
// storage (IndexedDB) and resumes the next time the app opens; failures retry by themselves
// (and when the line comes back or the app returns to the front).
// ---------------------------------------------------------------------------

export interface HdJob {
  key: string
  name: string
  forId: number
  size: number
  percent: number
  state: 'waiting' | 'sending' | 'done' | 'error' | 'paused'
  error?: string
  /** How many times it has failed in a row. */
  tries?: number
  /** r39: a failure that will not get better by trying again (file refused by the server). */
  final?: boolean
}

type Listener = () => void

const HD_DB = 'nros-hd'
const HD_STORE = 'jobs'
// r39 (site r58): a waiting HD is never given up because the line was bad; it keeps
// trying, at most every 10 minutes, while the phone keeps the app awake (HdUploadService)
const MAX_WAIT = 10 * 60_000
const KEEP_DAYS = 4

interface StoredHd {
  key: string
  name: string
  type: string
  forId: number
  size: number
  added: number
  blob: Blob
}

function hdDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(HD_DB, 1)
      req.onupgradeneeded = () => req.result.createObjectStore(HD_STORE, { keyPath: 'key' })
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => resolve(null)
    } catch {
      resolve(null)
    }
  })
}

async function hdTx<T>(mode: IDBTransactionMode, fn: (st: IDBObjectStore) => IDBRequest<T> | void): Promise<T | null> {
  const db = await hdDb()
  if (!db) return null
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(HD_STORE, mode)
      const r = fn(tx.objectStore(HD_STORE))
      tx.oncomplete = () => {
        db.close()
        resolve(r ? (r.result as T) : null)
      }
      tx.onerror = tx.onabort = () => {
        db.close()
        resolve(null)
      }
    } catch {
      db.close()
      resolve(null)
    }
  })
}

class HdQueue {
  private jobs: (HdJob & { file: File })[] = []
  private listeners = new Set<Listener>()
  private busy = false
  private ctrl: AbortController | null = null
  private snapshot: HdJob[] = []
  private restored = false
  private timer: ReturnType<typeof setTimeout> | null = null

  subscribe = (l: Listener) => {
    this.listeners.add(l)
    return () => this.listeners.delete(l)
  }
  list = () => this.snapshot
  private emit() {
    this.snapshot = this.jobs.map(({ file: _f, ...j }) => j)
    this.listeners.forEach((l) => l())
  }
  add(file: File, forId: number) {
    if (hdPref() === 'never') return
    const key = `${forId}-${file.size}`
    if (this.jobs.some((j) => j.key === key)) return
    this.jobs.push({ key, name: file.name, forId, size: file.size, percent: 0, state: 'waiting', file, tries: 0 })
    this.emit()
    // keep a copy on the phone first, so the HD survives the app being closed
    void hdTx('readwrite', (st) => st.put({ key, name: file.name, type: file.type, forId, size: file.size, added: Date.now(), blob: file } satisfies StoredHd))
    void MediaApi.hdStatus(forId, 'phone', file.size)
    void this.run()
  }
  /**
   * Picks up the originals that were still waiting when the app was last closed. Called once
   * when the app shell opens; also hooks "line is back" and "app in front again" to retry.
   */
  async restore() {
    if (this.restored) return
    this.restored = true
    window.addEventListener('online', () => this.retryFailed())
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') this.retryFailed()
    })
    const all = (await hdTx<StoredHd[]>('readonly', (st) => st.getAll())) ?? []
    const now = Date.now()
    for (const r of all) {
      if (now - r.added > KEEP_DAYS * 86400000 || hdPref() === 'never') {
        void hdTx('readwrite', (st) => st.delete(r.key))
        continue
      }
      if (this.jobs.some((j) => j.key === r.key)) continue
      const file = new File([r.blob], r.name, { type: r.type || 'video/mp4' })
      this.jobs.push({ key: r.key, name: r.name, forId: r.forId, size: r.size, percent: 0, state: 'waiting', file, tries: 0 })
      void MediaApi.hdStatus(r.forId, 'phone', r.size)
    }
    this.emit()
    void this.run()
  }
  private forget(key: string) {
    void hdTx('readwrite', (st) => st.delete(key))
  }
  /** Removes a finished/failed job, or cancels one. */
  remove(key: string) {
    const j = this.jobs.find((x) => x.key === key)
    if (j?.state === 'sending') this.ctrl?.abort()
    if (j && j.state !== 'done') void MediaApi.hdStatus(j.forId, 'cancelled', j.size)
    this.jobs = this.jobs.filter((x) => x.key !== key)
    this.forget(key)
    this.emit()
  }
  retry(key: string) {
    const j = this.jobs.find((x) => x.key === key)
    if (j && (j.state === 'error' || j.state === 'paused')) {
      j.state = 'waiting'
      j.error = undefined
      j.tries = 0
      j.final = false
      this.emit()
      void this.run()
    }
  }
  /** r39: a push from the desk ("HD পাঠান") or the app coming back: try every stopped one now. */
  kick() {
    void this.restore()
    for (const j of this.jobs) {
      if (j.state === 'error' && !j.final) {
        j.state = 'waiting'
        j.error = undefined
      }
    }
    this.emit()
    void this.run()
  }
  private retryFailed() {
    let any = false
    for (const j of this.jobs) {
      if (j.state === 'error' && !j.final) {
        j.state = 'waiting'
        j.error = undefined
        any = true
      }
    }
    if (any) {
      this.emit()
      void this.run()
    }
  }
  pending() {
    return this.jobs.some((j) => j.state === 'waiting' || j.state === 'sending')
  }
  private async run() {
    if (this.busy) return
    this.busy = true
    let lastNote = 0
    try {
      for (;;) {
        const j = this.jobs.find((x) => x.state === 'waiting')
        if (!j) return
        if (hdPref() === 'wifi' && onWifi() === false) {
          j.state = 'paused'
          j.error = 'Wi-Fi পেলে পাঠানো হবে'
          void MediaApi.hdStatus(j.forId, 'wifi', j.size)
          this.emit()
          const again = () => {
            if (onWifi() !== false) {
              ;(navigator as unknown as { connection?: EventTarget }).connection?.removeEventListener?.('change', again)
              this.retry(j.key)
            }
          }
          ;(navigator as unknown as { connection?: EventTarget }).connection?.addEventListener?.('change', again)
          continue
        }
        j.state = 'sending'
        this.emit()
        this.ctrl = new AbortController()
        const left = this.jobs.filter((x) => x !== j && (x.state === 'waiting' || x.state === 'paused')).length
        const note = (pc: number) => `${j.name} · ${pc}%${left ? ` · আরও ${left}টি অপেক্ষায়` : ''}`
        void hdKeepAlive.start(note(j.percent), j.percent)
        try {
          await MediaApi.uploadVideo(
            j.file,
            (p) => {
              j.percent = p.percent
              this.emit()
              const now = Date.now()
              if (now - lastNote > 3000) {
                lastNote = now
                void hdKeepAlive.update(note(p.percent), p.percent)
              }
            },
            { signal: this.ctrl.signal, hdFor: j.forId },
          )
          j.state = 'done'
          j.percent = 100
          this.forget(j.key)
        } catch (err) {
          if (!this.jobs.includes(j)) continue
          j.tries = (j.tries ?? 0) + 1
          j.state = 'error'
          j.error = err instanceof Error ? err.message : 'HD পাঠানো যায়নি'
          // the server refused this file (not found, too big, not allowed): trying again won't help
          j.final = err instanceof ApiError && err.kind === 'client' && err.status !== 408 && err.status !== 429
          if (j.final) {
            void MediaApi.hdStatus(j.forId, 'failed', j.size, j.error)
          } else {
            // try again by itself: 15 s, 30 s, 1 min, 2 min … then every 10 minutes
            const wait = Math.min(MAX_WAIT, 15000 * Math.pow(2, Math.min(j.tries, 8) - 1))
            j.error = `${j.error} — ${wait >= 60_000 ? `${Math.round(wait / 60_000)} মিনিট` : `${Math.round(wait / 1000)} সেকেন্ড`} পর আবার চেষ্টা হবে`
            if (this.timer) clearTimeout(this.timer)
            this.timer = setTimeout(() => this.retryFailed(), wait)
          }
        }
        this.emit()
      }
    } finally {
      this.busy = false
      this.ctrl = null
      // keep the phone awake while a retry is still due; otherwise let it sleep
      const due = this.jobs.some((x) => x.state === 'error' && !x.final)
      if (due) void hdKeepAlive.update('নেট ঠিক হলে আবার পাঠানো হবে', -1)
      else void hdKeepAlive.stop()
    }
  }
}

export const hdQueue = new HdQueue()
