/** r76 — "রেন্ডারের আগে নিজে পরীক্ষা": what would spoil the finished video, found before it is made, each with a press that puts it right. */
import { levelVoices } from './actions'
import { boxOf, frameAt, isFull, videoArea } from './compose'
import { PEAKS_PER_SEC } from './media'
import { bodyEnd, canvasOf, clipEnd, cutRanges, hasSource, isAudioType, mainTrack, mediaOf, newClip, onTrack, projectEnd, snapFrame, type Clip, type Project } from './model'
import { moOf } from './motion'
import { stillAt } from './render'
import type { Studio } from './store'
import { GRAPHIC_THINGS, INFO_THINGS, newBrand, READY_THINGS, titleOf } from './ui/things'
import { put } from './actions'
import { digits, tr } from './i18n'

export interface Issue {
  id: string
  /** 'bad' would be seen by every viewer; 'tip' is only advice. */
  level: 'bad' | 'warn' | 'tip'
  text: string
  /** Where to look, in project seconds, and what to choose there. */
  at?: number
  clip?: string
  fix?: { label: string; run: () => void }
}

/** Sample words a template or a design brought in that nobody has replaced yet. */
const SAMPLE = /এখানে [^"]*লিখুন|নাম লিখুন|পদবি বা পরিচয়|বিজ্ঞাপনদাতার নাম|XXX|অতিথির নাম|জায়গার নাম|চিকিৎসকের নাম|শহরের নাম|জন্ম ও মৃত্যুর সাল/
const say = (n: number) => digits(String(n))
const visible = (p: Project) => {
  const off = new Set(p.tracks.filter((t) => t.hidden).map((t) => t.id))
  return p.clips.filter((c) => !off.has(c.track))
}

/** A design's own figures, left as they came, would be told as news. */
const sameNumbers = new Map<string, string>()
function defaults() {
  if (!sameNumbers.size)
    for (const t of [...GRAPHIC_THINGS, ...READY_THINGS, ...INFO_THINGS]) {
      const c = t.make(10, { canvas: '16:9', clips: [], tracks: [], media: [], name: '' } as unknown as Project)
      if (c.graphic && !['timer', 'live'].includes(c.graphic.kind) && (/\d|[০-৯]/.test(c.graphic.text + c.graphic.sub) || c.graphic.value)) sameNumbers.set(JSON.stringify([c.graphic.kind, c.graphic.text, c.graphic.sub, c.graphic.value, c.graphic.value2]), t.key)
      if (c.info) sameNumbers.set(JSON.stringify([c.info.kind, c.info.rows]), t.key)
    }
  return sameNumbers
}
function isSample(c: Clip): boolean {
  if (SAMPLE.test(JSON.stringify([c.text?.text, c.lower, c.frame?.title, c.frame?.footer === 'ad-text' ? c.frame.adText : '', c.ad?.text, c.ad?.sub, c.graphic?.text, c.graphic?.sub, c.mo?.text, c.mo?.sub]))) return true
  if (c.graphic) return defaults().has(JSON.stringify([c.graphic.kind, c.graphic.text, c.graphic.sub, c.graphic.value, c.graphic.value2]))
  if (c.info) return defaults().has(JSON.stringify([c.info.kind, c.info.rows]))
  if (c.mo) {
    const m = moOf(c.mo.id)
    return !!m && (!!m.value || /[০-৯\d]/.test(`${m.text}${m.sub}`)) && m.text === c.mo.text && m.sub === c.mo.sub && m.value === c.mo.value
  }
  return false
}
const nameOf = (c: Clip) => (c.text?.text || c.lower?.text || c.frame?.title || c.ad?.text || c.graphic?.text || c.info?.title || c.mo?.text || '').replace(/\*\*|\n/g, ' ').slice(0, 40)

/** Stretches in which no picture fills the screen. */
export function blanks(p: Project): [number, number][] {
  const full = visible(p)
    .filter((c) => ['video', 'image', 'scene', 'call'].includes(c.type) && (c.type === 'scene' || isFull(c)) || (isFull(c) && (c.type === 'mograph' || (c.type === 'shape' && c.shape?.kind === 'rect' && c.shape.filled) || c.type === 'info')))
    .map((c) => [c.start, clipEnd(c)] as [number, number])
    .sort((a, b) => a[0] - b[0])
  const out: [number, number][] = []
  let t = 0
  for (const [a, b] of full) {
    if (a - t > 0.1) out.push([t, a])
    t = Math.max(t, b)
  }
  const end = projectEnd(p)
  if (end - t > 0.1) out.push([t, end])
  return full.length ? out : []
}

/** The part of the canvas a clip can be seen in: a news frame over it hides what lies under its bands. */
function room(p: Project, c: Clip) {
  const { w, h } = canvasOf(p.canvas)
  const f = frameAt(p, c.start + c.dur / 2)
  const over = f && p.tracks.findIndex((t) => t.id === f.track) < p.tracks.findIndex((t) => t.id === c.track)
  return over ? videoArea(p, f) : { x: 0, y: 0, w, h }
}
const WORDS: Clip['type'][] = ['text', 'graphic', 'info', 'mograph']
function outside(p: Project, c: Clip) {
  if (!WORDS.includes(c.type) || isFull(c) || c.rot) return false
  const [r, b] = [room(p, c), boxOf(p, c)]
  const e = r.w * 0.012
  return b.x < r.x - e || b.y < r.y - e || b.x + b.w > r.x + r.w + e || b.y + b.h > r.y + r.h + e
}
/** Moved in, and made smaller only when it is too big to stand there. */
function bring(p: Project, c: Clip): Clip {
  const { w: W, h: H } = canvasOf(p.canvas)
  const r = room(p, c)
  let q = c
  for (let i = 0; i < 14; i++) {
    const b = boxOf(p, q)
    if (b.w <= r.w * 0.96 && b.h <= r.h * 0.94) break
    if (q.text) q = { ...q, w: Math.min(q.w, (r.w * 0.94) / W), text: { ...q.text, size: b.h > r.h * 0.94 ? q.text.size * 0.9 : q.text.size } }
    else q = { ...q, w: q.w * 0.9, h: q.h * 0.9 }
  }
  const b = boxOf(p, q)
  const x = Math.min(r.x + r.w * 0.98 - b.w, Math.max(r.x + r.w * 0.02, b.x))
  const y = Math.min(r.y + r.h * 0.97 - b.h, Math.max(r.y + r.h * 0.03, b.y))
  return { ...q, x: q.x + (x - b.x) / W, y: q.y + (y - b.y) / H }
}

/** Seconds a line needs; people read about 20 letters of Bengali in one. */
const reading = (s: string) => 0.5 + s.replace(/\*\*/g, '').length / 22

const list = (s: Studio, f: (p: Project) => Project) => () => s.edit(f)

/** What can be told at once, from the recipe alone. */
export function quickCheck(s: Studio): Issue[] {
  const p = s.p
  const out: Issue[] = []
  const end = projectEnd(p)
  if (end <= 0) return out
  const seen = visible(p)
  const main = onTrack(p, mainTrack(p).id)

  const gaps = blanks(p)
  if (gaps.length) {
    const long = gaps.reduce((n, [a, b]) => n + b - a, 0)
    out.push({ id: 'blank', level: 'bad', text: tr('{0} সেকেন্ড পর্দায় কোনো ছবি নেই, খালি থাকবে।', digits(long.toFixed(1))), at: gaps[0][0] + 0.05, fix: { label: tr('ফাঁকা অংশ কেটে দিন'), run: list(s, (q) => cutRanges(q, blanks(q))) } })
  } else if (!main.length) out.push({ id: 'nopic', level: 'warn', text: tr('মূল সারিতে কোনো ছবি বা ভিডিও নেই।') })

  const sample = seen.filter(isSample)
  for (const c of sample) {
    const title = c.frame ? titleOf(p) || p.name : ''
    const foot = c.frame?.footer === 'ad-text' && SAMPLE.test(c.frame.adText)
    out.push({
      id: `sample-${c.id}`,
      level: 'bad',
      text: tr('নমুনা লেখা বা সংখ্যা বদলানো হয়নি: “{0}”', nameOf(c)),
      at: c.start + Math.min(1.5, c.dur / 2),
      clip: c.id,
      fix: c.frame
        ? { label: SAMPLE.test(c.frame.title) ? tr('শিরোনাম বসান') : tr('সরিয়ে দিন'), run: list(s, (q) => ({ ...q, clips: q.clips.map((x) => (x.id === c.id ? { ...x, frame: { ...x.frame!, ...(SAMPLE.test(x.frame!.title) ? { title } : {}), ...(foot ? { footer: 'ticker' as const, adText: '' } : {}) } } : x)) })) }
        : { label: tr('সরিয়ে দিন'), run: list(s, (q) => ({ ...q, clips: q.clips.filter((x) => x.id !== c.id) })) },
    })
  }

  const cut = seen.filter((c) => outside(p, c))
  for (const c of cut.slice(0, 6)) out.push({ id: `cut-${c.id}`, level: 'bad', text: tr('লেখার একটু অংশ কাটা পড়ছে: “{0}”', nameOf(c)), at: c.start + c.dur / 2, clip: c.id, fix: { label: tr('ভেতরে আনুন'), run: list(s, (q) => ({ ...q, clips: q.clips.map((x) => (x.id === c.id ? bring(q, x) : x)) })) } })

  const fast = seen.filter((c) => c.text && c.text.text.length > 14 && !sample.includes(c) && c.dur < reading(c.text.text) * 0.7)
  if (fast.length) {
    const c = fast[0]
    const longer = (q: Project) => ({
      ...q,
      clips: q.clips.map((x) => {
        if (!fast.some((f) => f.id === x.id)) return x
        const next = Math.min(projectEnd(q), ...q.clips.filter((y) => y.track === x.track && y.start > x.start + 0.01).map((y) => y.start))
        return { ...x, dur: Math.max(x.dur, snapFrame(Math.min(next - x.start, reading(x.text!.text)))) }
      }),
    })
    const helps = longer(p).clips.some((x) => fast.some((f) => f.id === x.id && x.dur > f.dur + 0.3))
    out.push({ id: 'fast', level: 'warn', text: tr('{0}টি লেখা পড়ার আগেই চলে যাবে, যেমন “{1}”', say(fast.length), nameOf(c)), at: c.start + c.dur / 2, clip: c.id, ...(helps ? { fix: { label: tr('বেশি সময় দিন'), run: list(s, longer) } } : {}) })
  }

  const muted = new Set(p.tracks.filter((t) => t.muted).map((t) => t.id))
  const voices = p.clips.filter((c) => hasSource(c) && c.vol > 0 && !muted.has(c.track) && mediaOf(p, c)?.hasAudio)
  const music = p.clips.filter((c) => c.type === 'music' && c.vol > 0 && !muted.has(c.track))
  if (!voices.length && !p.clips.some((c) => isAudioType(c.type) && c.vol > 0 && !muted.has(c.track)))
    out.push({ id: 'silent', level: 'warn', text: tr('ভিডিওতে কোনো শব্দ নেই।'), fix: { label: tr('হালকা সুর দিন'), run: list(s, (q) => put(q, [newClip('music', { dur: Math.max(1, projectEnd(q)), music: 'signature', vol: 0.4, fadeIn: 0.8, fadeOut: 2 })])) } })
  const low = voices.filter((c) => {
    const w = s.state.peaks[c.media!]
    if (!w) return false
    const part = [...w.slice(Math.floor(c.in * PEAKS_PER_SEC), Math.ceil((c.in + c.dur * c.speed) * PEAKS_PER_SEC))].filter((v) => v > 6).sort((a, b) => a - b)
    return part.length > 8 && (part[Math.floor(part.length * 0.85)] / 255) * c.vol < 0.17
  })
  // a faulty microphone: the file has a sound track with next to nothing in it
  const mute = voices.length > 0 && !music.length && voices.every((c) => ((w) => w && !w.some((v) => v > 12))(s.state.peaks[c.media!]))
  if (mute) out.push({ id: 'low', level: 'bad', text: tr('রেকর্ডিংয়েই শব্দ খুব কম, পুরো বাড়িয়েও আস্তে শোনাবে।'), at: voices[0].start + Math.min(1, voices[0].dur / 2), clip: voices[0].id })
  else if (low.length) {
    const can = low.some((c) => c.vol < 1.9)
    out.push({ id: 'low', level: 'bad', text: can ? tr('{0}টি ক্লিপে কথার শব্দ কম।', say(low.length)) : tr('রেকর্ডিংয়েই শব্দ খুব কম, পুরো বাড়িয়েও আস্তে শোনাবে।'), at: low[0].start + Math.min(1, low[0].dur / 2), clip: low[0].id, ...(can ? { fix: { label: tr('শব্দ বাড়িয়ে দিন'), run: () => void levelVoices(s) } } : {}) })
  }
  if (p.loudness === 'off' && (voices.length || music.length)) out.push({ id: 'loud', level: 'tip', text: tr('সোশ্যাল মিডিয়ার জন্য শব্দের মাত্রা মেলানো বন্ধ আছে।'), fix: { label: tr('চালু করুন'), run: list(s, (q) => ({ ...q, loudness: '-14' })) } })
  const over = voices.length ? music.filter((c) => !c.duck && c.vol > 0.3) : []
  if (over.length) out.push({ id: 'duck', level: 'warn', text: tr('কথার সময়ও মিউজিক জোরে বাজবে।'), clip: over[0].id, fix: { label: tr('কথার সময় কমিয়ে দিন'), run: list(s, (q) => ({ ...q, clips: q.clips.map((c) => (c.type === 'music' ? { ...c, duck: true } : c)) })) } })
  if (!p.clips.some((c) => c.brand)) out.push({ id: 'logo', level: 'tip', text: tr('ভিডিওতে মিহার লোগো নেই।'), fix: { label: tr('লোগো বসান'), run: list(s, (q) => put(q, [newClip('brand', { dur: Math.max(1, bodyEnd(q) || projectEnd(q)), brand: newBrand() })])) } })
  return out
}

/** Looks at the pictures themselves: a dark stretch in the footage is found only this way. */
export async function lookCheck(s: Studio, signal: AbortSignal): Promise<Issue[]> {
  const p = s.p
  const row = onTrack(p, mainTrack(p).id).filter((c) => c.type === 'video' || c.type === 'image')
  const at = row.length > 14 ? Array.from({ length: 14 }, (_, i) => row[Math.floor((i * row.length) / 14)]) : row
  const dark: number[] = []
  const times = at.flatMap((c) => (row.length < 6 && c.dur > 6 ? [0.15, 0.5, 0.85] : [0.5]).map((k) => c.start + c.dur * k))
  for (const t of times) {
    if (signal.aborted) return []
    const c = await stillAt(p, s.bank, s.shared.kit, t, 72, (x) => x.track === mainTrack(p).id).catch(() => null)
    if (!c) continue
    const px = c.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, c.width, c.height).data
    let most = 0
    let sum = 0
    for (let i = 0; i < px.length; i += 4) {
      const l = px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11
      sum += l
      if (l > most) most = l
    }
    if (sum / (px.length / 4) < 9 && most < 60) dark.push(t)
  }
  return dark.length ? [{ id: 'dark', level: 'warn', text: tr('{0} জায়গায় ছবি প্রায় কালো।', say(dark.length)), at: dark[0] }] : []
}

/** All that can be put right, as one step back. */
export function fixAll(s: Studio) {
  const before = s.p
  const did = new Set<string>()
  for (let i = 0; i < 40; i++) {
    const x = quickCheck(s).find((q) => q.fix && !did.has(q.id))
    if (!x) break
    did.add(x.id)
    x.fix!.run()
  }
  if (s.p === before) return
  s.asOneStep(before)
  s.notify({ text: digits(tr('{0}টি জিনিস ঠিক করা হয়েছে।', did.size)), action: { label: tr('ফিরিয়ে আনুন'), run: () => s.undo() } })
}
