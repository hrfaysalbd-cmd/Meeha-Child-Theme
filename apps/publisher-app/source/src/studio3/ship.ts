/** r76 — what goes out with a finished video: three covers to choose from, and its title, description and hashtags. Made on this computer. */
import type { ThumbTemplate } from '../lib/videoEdit/config'
import { computeLayout } from '../lib/videoEdit/timeline'
import type { Picture } from '../lib/videoEdit/draw'
import { thumbnailJpeg } from '../lib/videoEdit/thumb'
import type { Bank } from './bank'
import { configFor, envFor, type Kit } from './compose'
import { canvasOf, mainTrack, normalizeThumb, onTrack, type Project, type ShareText, type ThumbPlan } from './model'
import { stillAt } from './render'
import { titleOf } from './ui/things'

export interface Cover {
  template: ThumbTemplate
  /** Project second of its picture. */
  at: number
  blob: Blob
  url: string
}
export interface Ship {
  thumbs: Cover[]
  text: ShareText
}

export const firstPlan = (p: Project): ThumbPlan => normalizeThumb({ size: p.canvas })
export function thumbEnv(p: Project, kit: Kit, plan: ThumbPlan) {
  const { w, h } = canvasOf(p.canvas)
  const base = configFor(p, undefined)
  const cfg = { ...base, thumb: { ...base.thumb, ...plan, on: true, at: null, face: null } }
  return envFor(p, kit, cfg, computeLayout(cfg, w, h), titleOf(p) || p.name, 10)
}
/** The moment of the video alone, without the words and frames over it. */
export const plainStill = (p: Project, bank: Bank, kit: Kit, at: number, short: number) => {
  const row = mainTrack(p).id
  return stillAt(p, bank, kit, at, short, (c) => c.track === row && (c.type === 'video' || c.type === 'image'))
}

/** Bright, detailed moments first, and not three times the same one. */
async function moments(p: Project, bank: Bank, kit: Kit): Promise<number[]> {
  const row = onTrack(p, mainTrack(p).id).filter((c) => (c.type === 'video' || c.type === 'image') && c.dur > 0.4)
  if (!row.length) return []
  const tries: number[] = []
  if (row.length >= 6) for (let i = 0; i < 9; i++) tries.push(((c) => c.start + c.dur * 0.5)(row[Math.min(row.length - 1, Math.floor((i * row.length) / 9))]))
  else for (const c of row) for (let k = 1; k <= Math.ceil(9 / row.length); k++) tries.push(c.start + (c.dur * k) / (Math.ceil(9 / row.length) + 1))
  const seen: { t: number; score: number; small: Uint8ClampedArray }[] = []
  for (const t of [...new Set(tries)].slice(0, 10)) {
    const c = await plainStill(p, bank, kit, t, 96)
    const px = c.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, c.width, c.height).data
    let sum = 0
    let sq = 0
    let edge = 0
    const n = px.length / 4
    for (let i = 0; i < px.length; i += 4) {
      const l = px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11
      sum += l
      sq += l * l
      if (i > 4) edge += Math.abs(l - (px[i - 4] * 0.3 + px[i - 3] * 0.59 + px[i - 2] * 0.11))
    }
    const mean = sum / n
    const tiny = new OffscreenCanvas(8, 8)
    const g = tiny.getContext('2d', { willReadFrequently: true })!
    g.drawImage(c, 0, 0, 8, 8)
    seen.push({ t, score: Math.sqrt(Math.max(0, sq / n - mean * mean)) + (edge / n) * 2 - Math.max(0, 60 - mean) - Math.max(0, mean - 205), small: g.getImageData(0, 0, 8, 8).data })
  }
  const far = (a: Uint8ClampedArray, b: Uint8ClampedArray) => a.reduce((s, v, i) => s + Math.abs(v - b[i]), 0) / a.length
  const out: typeof seen = []
  for (const x of seen.sort((a, b) => b.score - a.score)) if (out.length < 3 && out.every((y) => far(x.small, y.small) > 9)) out.push(x)
  return (out.length ? out : seen.slice(0, 1)).map((x) => x.t)
}

const SETS: Record<string, ThumbTemplate[]> = {
  sad: ['mourning', 'cinematic', 'nil-bar'],
  hot: ['bold', 'ribbon', 'torn'],
  dark: ['file', 'cinematic', 'gold'],
  plain: ['nil-poster', 'stack', 'bluebox'],
}
const setOf = (p: Project) => {
  const f = p.clips.find((c) => c.frame)?.frame?.id
  const m = p.clips.find((c) => c.music)?.music
  if (m === 'condolence' || m === 'tribute') return SETS.sad
  if (f === 'breaking' || f === 'alert' || m === 'urgent') return SETS.hot
  if (f === 'investigation' || f === 'crime' || m === 'probe') return SETS.dark
  return SETS.plain
}

export async function makeShip(p: Project, bank: Bank, kit: Kit): Promise<Ship> {
  const text = shareText(p)
  const at = await moments(p, bank, kit)
  const own = p.thumb
  const list = own ? [own.template, ...setOf(p).filter((t) => t !== own.template)].slice(0, 3) : setOf(p)
  const thumbs: Cover[] = []
  const face = own?.face ? await bank.loadImage(own.face) : null
  for (const [i, template] of list.entries()) {
    // the cover the user has designed keeps its own picture and layers
    const mine = !i && own ? own : null
    const plan: ThumbPlan = mine ?? { ...firstPlan(p), ...(own ? { title: own.title, sub: own.sub, badge: own.badge, palette: own.palette } : {}), template }
    const t = mine?.at ?? at[i % Math.max(1, at.length)] ?? 0
    const pic: Picture | null = mine?.image ? await bank.loadImage(mine.image) : at.length ? await plainStill(p, bank, kit, t, 1080).then((c) => ({ src: c as CanvasImageSource, w: c.width, h: c.height })) : null
    const blob = await thumbnailJpeg(thumbEnv(p, kit, plan), pic, mine ? face : null, t)
    if (blob) thumbs.push({ template, at: t, blob, url: URL.createObjectURL(blob) })
  }
  return { thumbs, text }
}

// ---- words ----

const STOP = new Set('এবং কিন্তু অথবা থেকে জন্য সাথে নিয়ে নিয়ে হয়েছে হয়েছে করেছে করেছেন করলেন হলেন পর্যন্ত আগামী আজকের গতকাল মধ্যে মাধ্যমে বিরুদ্ধে শুরু নতুন কারণে দাবি জানিয়েছেন বলেছেন বললেন হচ্ছে যাচ্ছে করতে করার হবে হয়ে হয়ে তাদের তাঁর যেভাবে'.split(' '))
const tag = (s: string) => s.replace(/^#+/, '').trim().replace(/[\s-]+/g, '_').replace(/[^\p{L}\p{M}\p{N}_]+/gu, '')
const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim()

/** The user's own words first; then those of the news it was made from; then what stands in the video. */
export function shareText(p: Project): ShareText {
  const news = p.news ?? []
  const title = p.share?.title ?? oneLine(news.length > 1 ? `${titleOf({ ...p, clips: [] }) || p.name}: ${news[0].title}` : news[0]?.title || titleOf(p) || p.name)
  const said = p.clips
    .filter((c) => c.text && !c.tpl)
    .sort((a, b) => a.start - b.start)
    .map((c) => oneLine(c.text!.text.replace(/\*\*/g, '')))
    .filter((t, i, l) => t.length > 24 && t !== title && !/লিখুন/.test(t) && l.indexOf(t) === i)
    .slice(0, 5)
  const body = news.length > 1 ? news.map((n, i) => `${'১২৩৪৫৬৭৮৯'[i] ?? i + 1}. ${n.title}${n.url ? `\n${n.url}` : ''}`).join('\n') : news[0]?.summary ? `${news[0].summary}${news[0].url ? `\n\nবিস্তারিত: ${news[0].url}` : ''}` : `${said.join('\n')}${news[0]?.url ? `\n\nবিস্তারিত: ${news[0].url}` : ''}`.trim()
  const own = news.flatMap((n) => n.tags.slice(0, news.length > 1 ? 2 : 8)).map(tag).filter((t) => t.length > 1)
  const from = own.length ? own : title.split(/[^\p{L}\p{M}\p{N}]+/u).filter((w) => w.length > 3 && !STOP.has(w) && !/^[\d০-৯]+$/.test(w)).slice(0, 4)
  return { title, body: p.share?.body ?? body, tags: p.share?.tags ?? [...new Set(from)].slice(0, 10).map((t) => `#${t}`).join(' ') }
}
/** YouTube takes 100 characters at most; cut at a word. */
export function short(title: string, most = 100) {
  if (title.length <= most) return title
  const s = title.slice(0, most - 1)
  return `${s.slice(0, Math.max(40, s.lastIndexOf(' ')))}…`
}
export const forYouTube = (t: ShareText) => `${short(t.title)}\n\n${t.body}\n\n${t.tags}`.trim()
/** On Facebook the link goes in the first comment, so it stands apart. */
export const forFacebook = (t: ShareText) => `${t.title}\n\n${t.body.replace(/^.*https?:\/\/\S+.*$/gm, '').replace(/\n{3,}/g, '\n\n').trim()}\n\n${t.tags}`.replace(/\n{3,}/g, '\n\n').trim()
export const linksOf = (p: Project) => (p.news ?? []).map((n) => n.url).filter(Boolean)

/** Beside the finished file: "নাম-থাম্বনেইল-১.jpg" … and "নাম.txt". */
export async function saveShip(x: Ship, base: string, write: (name: string, data: Blob | string) => Promise<unknown>) {
  for (const [i, t] of x.thumbs.entries()) await write(`${base}-thumbnail-${i + 1}.jpg`, t.blob)
  await write(`${base}.txt`, `YOUTUBE\n\n${forYouTube(x.text)}\n\n\nFACEBOOK\n\n${forFacebook(x.text)}\n`)
}
