/** r76 — "ভয়েস অনুযায়ী দৃশ্য": the pictures change where the speaker pauses, not in the middle of a word. */
import { waveformPeaks } from '../lib/videoEdit/analyse'
import { findSilences } from '../lib/videoEdit/autocut'
import { clipEnd, mainTrack, mediaOf, onTrack, snapFrame, type Clip } from './model'
import type { Studio } from './store'
import { digits, tr } from './i18n'

export interface Pause {
  /** Its middle, in seconds of the file. */
  t: number
  len: number
}
const known = new WeakMap<Blob, Promise<Pause[]>>()
export function pausesOf(file: Blob, signal?: AbortSignal, at?: (r: number) => void): Promise<Pause[]> {
  let p = known.get(file)
  if (!p) {
    p = waveformPeaks(file, signal, at).then((w) => {
      if (!w) return []
      const end = w.peaks.length * w.step
      const r = findSilences(w, 0, end, { sensitivity: 'medium', minSilence: 0.22, pad: 0 })
      return r.usable ? r.cuts.filter((c) => c.from > 0.2 && c.to < end - 0.2).map((c) => ({ t: (c.from + c.to) / 2, len: c.to - c.from })) : []
    })
    known.set(file, p)
    p.catch(() => known.delete(file))
  }
  return p
}

/**
 * For every wanted moment the pause that suits best: near it, a long pause (the end of a sentence)
 * before a short one, always in order. A moment with no pause anywhere near stays where it was.
 */
export function alignCuts(want: number[], pauses: Pause[], total: number): { cuts: number[]; hit: number } {
  if (!want.length) return { cuts: [], hit: 0 }
  const each = total / (want.length + 1)
  const gap = Math.min(1, each * 0.4)
  interface Opt {
    t: number
    cost: number
    real: boolean
    best: number
    from: number
  }
  const rows: Opt[][] = want.map((w) => [
    ...pauses.filter((p) => Math.abs(p.t - w) < each * 1.5 && p.t > gap && p.t < total - gap).map((p): Opt => ({ t: p.t, cost: ((p.t - w) / each) ** 2 * 3 - Math.min(0.8, p.len) * 0.6, real: true, best: Infinity, from: -1 })),
    { t: w, cost: 0.6, real: false, best: Infinity, from: -1 },
  ])
  rows.forEach((row, i) => {
    for (const o of row) {
      if (!i) {
        o.best = o.cost
        continue
      }
      rows[i - 1].forEach((q, k) => {
        // a moment that would have to stand before the one in front of it is only a last resort
        const late = q.t + gap > o.t + 1e-6 ? 50 + (q.t - o.t) : 0
        if (q.best + o.cost + late < o.best) {
          o.best = q.best + o.cost + late
          o.from = k
        }
      })
    }
  })
  const cuts: number[] = []
  let hit = 0
  let k = rows[rows.length - 1].reduce((b, o, i, r) => (o.best < r[b].best ? i : b), 0)
  for (let i = rows.length - 1; i >= 0; i--) {
    const o = rows[i][k]
    cuts.unshift(o.t)
    if (o.real) hit++
    k = o.from
  }
  for (let i = 0; i < cuts.length; i++) cuts[i] = Math.min(total - 0.2 * (cuts.length - i), Math.max(cuts[i], (cuts[i - 1] ?? 0) + 0.2))
  return { cuts, hit }
}

const pictures = (s: Studio) => onTrack(s.p, mainTrack(s.p).id).filter((c) => c.type === 'image' || c.type === 'video')
/** The spoken clips the scenes could follow. */
export const voicesIn = (clips: Clip[]) => clips.filter((c) => c.type === 'audio')
export const canFit = (s: Studio) => pictures(s).length > 1 && voicesIn(s.p.clips).length > 0

/** The pictures of the main row spread over a voice already on the timeline; what lies over them goes along. */
export async function fitToVoice(s: Studio, id: string, at: (r: number) => void, signal: AbortSignal) {
  const v = s.p.clips.find((c) => c.id === id)
  const row = pictures(s)
  if (!v) throw new Error(tr('আগে একটি ভয়েস ওভার দিন।'))
  if (row.length < 2) throw new Error(tr('মূল সারিতে অন্তত দুটি ছবি বা ভিডিও দিন, তারপর চাপুন।'))
  if (mainTrack(s.p).locked) throw new Error(tr('মূল সারির তালা খুলে আবার চেষ্টা করুন।'))
  const f = s.bank.files.get(v.media!)
  if (!f) throw new Error(tr('ভয়েসের ফাইলটি পাওয়া যাচ্ছে না।'))
  const all = await pausesOf(f, signal, at)
  const pauses = all.map((p) => ({ t: (p.t - v.in) / v.speed, len: p.len / v.speed })).filter((p) => p.t > 0 && p.t < v.dur)
  const first = row[0].start
  const old = [first, ...row.map(clipEnd)]
  const long = old[old.length - 1] - first
  const want = old.slice(1, -1).map((t) => ((t - first) / long) * v.dur)
  const { cuts, hit } = alignCuts(want, pauses, v.dur)
  const marks = [0, ...cuts, v.dur].map((t) => snapFrame(first + t))
  // a clip that has not enough material is slowed down; what is still missing goes to the next one
  const next = new Map<string, Partial<Clip>>()
  let t = first
  let carry = 0
  row.forEach((c, i) => {
    let dur = marks[i + 1] - marks[i] + carry
    carry = 0
    let speed = c.speed
    if (c.type === 'video') {
      const have = Math.max(0.2, (mediaOf(s.p, c)?.duration ?? 0) - c.in)
      if (have / speed < dur) speed = Math.max(0.4, Math.floor((have / dur) * 1000) / 1000)
      const most = snapFrame(have / speed - 0.02)
      if (most < dur) {
        carry = dur - most
        dur = most
      }
    }
    dur = Math.max(0.2, snapFrame(dur))
    next.set(c.id, { start: t, dur, speed, transDur: Math.min(c.transDur, dur / 3) })
    t = snapFrame(t + dur)
  })
  const now = [first, ...row.map((c) => next.get(c.id)!.start! + next.get(c.id)!.dur!)]
  const map = (x: number) => {
    if (x <= first) return x
    const i = old.findIndex((o, k) => k > 0 && x <= o + 1e-6)
    if (i < 0) return x + now[now.length - 1] - old[old.length - 1]
    return now[i - 1] + ((x - old[i - 1]) / Math.max(1e-6, old[i] - old[i - 1])) * (now[i] - now[i - 1])
  }
  s.edit((p) => ({
    ...p,
    clips: p.clips.map((c) => {
      const d = next.get(c.id)
      if (d) return { ...c, ...d }
      if (c.id === id) return { ...c, start: first }
      if (c.type === 'audio' || c.type === 'subs' || c.type === 'bleep') return c
      const a = snapFrame(map(c.start))
      if (c.type === 'sfx' || c.type === 'scene' || c.type === 'video') return { ...c, start: a }
      return { ...c, start: a, dur: Math.max(0.3, snapFrame(map(clipEnd(c)) - a)) }
    }),
  }))
  s.player.seek(first)
  s.notify({
    text: hit ? digits(tr('{0}টি দৃশ্যের {1}টি কাট ভয়েসের বিরতিতে বসেছে।', row.length, hit)) : tr('ভয়েসে স্পষ্ট বিরতি পাওয়া যায়নি, তাই দৃশ্যগুলো ভয়েসের দৈর্ঘ্যে ভাগ হয়েছে।'),
    action: { label: tr('ফিরিয়ে আনুন'), run: () => s.undo() },
  })
}

/** After a voice has been put on the timeline: one press sets the pictures to it. */
export function offerFit(s: Studio, before: Set<string>) {
  const v = voicesIn(s.p.clips).find((c) => !before.has(c.id) && c.dur > 4)
  if (!v || !canFit(s)) return
  s.notify({ text: tr('ভয়েস বসেছে। ছবি কি ভয়েসের বিরতি ধরে বদলাবে?'), action: { label: tr('হ্যাঁ, মিলিয়ে দিন'), run: () => void s.work(tr('ভয়েসের বিরতি খোঁজা হচ্ছে'), (at, signal) => fitToVoice(s, v.id, at, signal)) } })
}
