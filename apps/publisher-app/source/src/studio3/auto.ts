/**
 * r76 (Hafiz: "আরো অটোমোশ্যান … যাতে ভিডিও তৈরি আরো স্মুথ হয়") — whole videos made by themselves:
 * a draft from one published news, a bulletin from several, and a correspondent's footage put in
 * order the moment it arrives. What comes out is an ordinary project; everything can be changed.
 */
import type { Video } from '../lib/api'
import { cancelled, put, tidyUp, type NewsParts } from './actions'
import { cutLines } from './lines'
import { mainTrack, mediaOf, newClip, onTrack, snapFrame, type CanvasId, type Clip, type Project } from './model'
import { applyPreset, type Preset } from './presets'
import { makeQuick, newsPictures, type QuickId, type QuickPlan, type Scene } from './quick'
import type { Studio } from './store'
import { bnDigits } from '../lib/videoEdit/motion'
import { tr } from './i18n'
import { keepVersion } from './versions'

type Step = (text: string, ratio?: number) => void

const read = (k: string) => {
  try {
    return localStorage.getItem(k) ?? ''
  } catch {
    return ''
  }
}
const keep = (k: string, v: string) => {
  try {
    localStorage.setItem(k, v)
  } catch {
    // private mode: lasts for this visit
  }
}
const CANVAS = 'meeha-studio3:news-canvas'
/** The shape chosen last for a video made from news; a reel to begin with. */
export const newsCanvas = (): CanvasId => (['16:9', '9:16', '1:1', '4:5'] as const).find((x) => x === read(CANVAS)) ?? '9:16'
export const keepNewsCanvas = (c: CanvasId) => keep(CANVAS, c)

const TIDY = 'meeha-studio3:auto-tidy'
export const autoTidy = () => read(TIDY) !== '0'
export const setAutoTidy = (on: boolean) => keep(TIDY, on ? '1' : '0')

/** Grief never gets a fast beat; the desk's own marks come next. */
export function styleOf(n: NewsParts): QuickId {
  if (/(মারা গেছেন|মারা গেলেন|মৃত্যুবরণ|ইন্তেকাল|আর নেই|শোক|জানাজা|প্রয়াত|স্মরণ)/.test(n.title)) return 'tribute'
  if (n.breaking) return 'breaking'
  if (n.probe) return 'probe'
  return 'daily'
}

/** A plain ground in the house colours, for a news without any picture. */
async function ground(s: Studio, name: string): Promise<string> {
  const c = new OffscreenCanvas(1920, 1920)
  const g = c.getContext('2d')!
  const b = g.createLinearGradient(0, 0, 1920, 1920)
  b.addColorStop(0, '#0B2746')
  b.addColorStop(1, '#025AB2')
  g.fillStyle = b
  g.fillRect(0, 0, 1920, 1920)
  g.strokeStyle = 'rgba(255,255,255,0.06)'
  g.lineWidth = 90
  for (let i = -8; i < 12; i++) {
    g.beginPath()
    g.moveTo(i * 260, 1920)
    g.lineTo(i * 260 + 1100, 0)
    g.stroke()
  }
  const m = await s.takeOne(new File([await c.convertToBlob({ type: 'image/jpeg', quality: 0.9 })], name, { type: 'image/jpeg' }), ['image'])
  if (!m) throw new Error(tr('খবরের ছবি আনা গেল না।'))
  return m.id
}

/** With the starred preset the desk's own frame, logo and music dress the video, not those of a style. */
async function dressed(s: Studio, preset: Preset | undefined, plan: QuickPlan) {
  if (!preset) return makeQuick(s, plan)
  await applyPreset(s, preset)
  await makeQuick(s, { ...plan, dressed: true, opening: plan.opening && !preset.parts.includes('intro'), noClose: preset.parts.includes('outro') })
  // laid again over the finished length, with its intro and outro
  await applyPreset(s, preset)
}

export async function videoFromNews(s: Studio, n: NewsParts, preset: Preset | undefined, step: Step, signal: AbortSignal) {
  step(tr('খবরের ছবি আনা হচ্ছে'), 0)
  let media = await newsPictures(s, n, 8, (r) => step(tr('খবরের ছবি আনা হচ্ছে'), r), signal)
  const bare = !media.length
  if (bare) media = [await ground(s, tr('রঙিন পটভূমি.jpg'))]
  step(tr('ভিডিও সাজানো হচ্ছে'))
  const same = (a: string, b: string) => a.replace(/[\s।.,!?'"‘’“”-]+/g, '') === b.replace(/[\s।.,!?'"‘’“”-]+/g, '')
  const lines = n.lines.filter((l) => !same(l, n.title)).slice(0, 6)
  const plan: QuickPlan = { media, title: n.title, script: (lines.length ? lines : cutLines(n.ref.summary).slice(0, 5)).join('\n'), style: styleOf(n), pace: 'normal', whole: true, light: !bare, sound: false, opening: true, voice: '', fresh: true, silent: true }
  await dressed(s, preset, plan)
  s.edit((p) => ({ ...p, news: [n.ref] }))
  s.quick = plan
  s.forget()
  s.player.seek(0)
  s.notify({
    text: bare ? tr('খসড়া তৈরি। খবরে ছবি ছিল না, তাই রঙিন পটভূমি বসেছে। বাঁয়ে ধরন, মাপ বা লেখা বদলে আবার বানানো যায়।') : tr('খসড়া তৈরি। চালিয়ে দেখুন। বাঁয়ে ধরন, মাপ বা লেখা বদলে আবার বানানো যায়।'),
  })
}

// ---- several news in one ----

export const BULLETIN = { min: 3, max: 7 }
const TITLE = 'আজকের শিরোনাম'
export async function bulletin(s: Studio, list: NewsParts[], preset: Preset | undefined, step: Step, signal: AbortSignal) {
  const scenes: Scene[] = []
  const parts: { title: string; from: number; dur: number }[] = []
  let t = 0
  let plain = ''
  for (const [i, n] of list.entries()) {
    const say = (r: number) => step(tr('{0} নম্বর খবরের ছবি আসছে', bnDigits(String(i + 1))), (i + r) / list.length)
    say(0)
    let ids = await newsPictures(s, n, 2, say, signal)
    if (!ids.length) ids = [(plain ||= await ground(s, tr('রঙিন পটভূমি.jpg')))]
    const squash = (x: string) => x.replace(/[\s।.,!?'"‘’“”-]+/g, '')
    const line = [...n.lines, ...cutLines(n.ref.summary)].find((l) => squash(l) !== squash(n.title) && l.length > 12 && l.length <= 110) ?? ''
    // long enough to read the headline and its line without hurry
    const dur = snapFrame(Math.min(11, Math.max(5.5, 1.8 + (n.title.length + line.length) / 15)) + (i ? 0 : 1.6))
    scenes.push({ line, ids, dur })
    parts.push({ title: n.title, from: t, dur })
    t += dur
  }
  step(tr('ভিডিও সাজানো হচ্ছে'))
  const media = [...new Set(scenes.flatMap((x) => x.ids))]
  await dressed(s, preset, { media, title: TITLE, script: '', style: 'bulletin', pace: 'normal', whole: true, light: true, sound: false, opening: true, voice: '', fresh: true, silent: true, scenes })
  s.edit((p) => ({ ...headlines(p, parts, list.length), news: list.map((n) => n.ref) }))
  s.forget()
  s.player.seek(0)
  s.notify({ text: tr('{0}টি খবরের বুলেটিন তৈরি। চালিয়ে দেখুন, যা দরকার বদলান।', bnDigits(String(list.length))) })
}

/** The frame's title changes with every news. Without a frame each headline stands on its own. */
function headlines(p: Project, parts: { title: string; from: number; dur: number }[], n: number): Project {
  const row = onTrack(p, mainTrack(p).id).filter((c) => c.type === 'image' || c.type === 'video')
  const off = row[0]?.start ?? 0
  const f = p.clips.find((c) => c.frame)
  const kick = (i: number) => bnDigits(`খবর ${i + 1}/${n}`)
  if (f) {
    const end = f.start + f.dur
    const made = parts.map((x, i): Clip => {
      const start = i ? snapFrame(off + x.from) : f.start
      const stop = i < parts.length - 1 ? snapFrame(off + parts[i + 1].from) : end
      return { ...structuredClone(f), id: `${f.id}${i || ''}`, start, dur: Math.max(0.2, stop - start), frame: { ...f.frame!, title: x.title, kicker: kick(i) } }
    })
    return { ...p, clips: [...p.clips.filter((c) => c.id !== f.id), ...made] }
  }
  return put(p, parts.map((x) => newClip('text', { start: off + x.from + 0.2, dur: x.dur - 0.4, x: 0.05, y: 0.12, w: 0.9, animIn: 'left', animOut: 'fade', text: { text: x.title, font: 'display', bold: true, size: 0.07, color: '#FFFFFF', accent: '#FFC20E', align: 'left', bg: '#C8102E', bgOn: true, bgPerLine: true, radius: 0.1, stroke: '#000000', strokeW: 0, shadow: false, lineH: 1.42 } })))
}

// ---- a correspondent's footage ----

export async function dressReport(s: Studio, v: Video, preset: Preset | undefined, step: Step, signal: AbortSignal) {
  const before = s.p
  const did: string[] = []
  await keepVersion(s.dir, before, tr('নিজে গোছানোর আগে'), true).catch(() => null)
  try {
    if (preset) {
      step(tr('প্রিসেট বসছে'))
      await applyPreset(s, preset)
      did.push(tr('“{0}” প্রিসেট', preset.name))
    }
    const say = tr('ভিডিও গোছানো হচ্ছে')
    step(say, 0)
    const w = await waitPeaks(s, signal)
    did.push(...(await tidyUp(s, { quiet: true, jumps: true, colour: true, level: w }, (r) => step(say, r), signal, true)))
    const who = s.shared.api?.reporters.find((r) => r.id === v.author?.id)
    if (who && !s.p.clips.some((c) => c.lower)) {
      const first = onTrack(s.p, mainTrack(s.p).id).find((c) => c.type === 'video')
      if (first) {
        const [text, sub] = [who.name, who.role]
        s.edit((p) => put(p, [newClip('lower', { start: snapFrame(first.start + 1.2), dur: 5, lower: { style: 'lt-tri', text, sub, pos: 'bl', scale: 1 } })]))
        did.push(tr('নাম ও এলাকার পট্টি'))
      }
    }
  } catch (e) {
    if (signal.aborted || cancelled(e)) {
      s.edit(() => ({ ...before, media: s.p.media }))
      s.forget()
      return
    }
    // what was done until the fault stays, and is told
    s.notify({ text: e instanceof Error && e.message ? e.message : tr('ভিডিওটি পুরো গোছানো যায়নি।'), bad: true })
  }
  s.asOneStep(before)
  s.select([])
  s.player.seek(0)
  if (did.length) s.tellAuto({ did, before })
}
/** The sound levels are read behind the scenes when a project opens; evening the voices needs them. */
async function waitPeaks(s: Studio, signal: AbortSignal): Promise<boolean> {
  const want = new Set(onTrack(s.p, mainTrack(s.p).id).filter((c) => c.type === 'video' && mediaOf(s.p, c)?.hasAudio).map((c) => c.media!))
  for (let i = 0; i < 480; i++) {
    if ([...want].every((id) => s.state.peaks[id])) return want.size > 0
    if (signal.aborted) return false
    await new Promise((r) => setTimeout(r, 250))
  }
  return false
}
