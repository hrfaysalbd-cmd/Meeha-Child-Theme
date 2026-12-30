/**
 * r77 — সোশ্যালে দিন: Facebook Pages and Instagram straight from the publisher (newsroom-os 1.48.0,
 * routes under /social). The keys stay on the server; this app only draws the card and sends the words.
 */
import { PhotocardApi, apiRequest as request, type CardDates, type CardImage, type CardSource, type PhotocardKit } from './api'
import type { MeehaCardsApi } from './photocard/cards'
import { imageById, imageByUrl } from './photocard/images'

export type SoPlatform = 'facebook' | 'instagram'
export type LinkMode = 'comment' | 'body' | 'none' | 'preview'

export interface SoAccount {
  id: number
  platform: SoPlatform
  name: string
  handle: string
  url: string
  avatar: string
  status: 'ok' | 'expired' | 'error'
  last_error: string
  /** permissions Meta did not give */
  missing: string[]
  /** ticked by itself on a new post */
  picked: boolean
}

export interface SoSettings {
  editors: boolean
  ask: boolean
  link_mode: 'comment' | 'body' | 'none'
  comment_text: string
  config_id?: string
}

export interface SoState {
  accounts: SoAccount[]
  settings: SoSettings
  boss: boolean
  ready: boolean
  last_run: string | null
  app?: { id: string; redirect: string; version: string; privacy: string }
}

export interface SoPost {
  id: number
  batch: string
  account_id: number
  account: string
  platform: SoPlatform
  kind: 'news' | 'card' | 'carousel' | 'morning'
  post_id: number
  title: string
  caption: string
  thumbs: string[]
  link_mode: LinkMode
  scheduled_at: string | null
  next_try: string | null
  posted_at: string | null
  status: 'queued' | 'posted' | 'failed' | 'missed' | 'cancelled'
  attempts: number
  url: string
  error: string
  comment_status: 'none' | 'pending' | 'done' | 'failed'
  comment_error: string
  by: string
}

export type SoNewPost = {
  batch: string
  accounts: number[]
  kind: 'news' | 'card' | 'carousel'
  post_id?: number
  title?: string
  caption: string
  captions?: Record<number, string>
  images: number[]
  link?: string
  link_mode: LinkMode
  comment_text?: string
  at?: string
}

export interface SoPending {
  key: string
  platform: SoPlatform
  name: string
  handle: string
  picture: string
  connected: boolean
}

export interface MorningDay {
  day: string
  image: number
  thumb: string
  caption: string
  off: boolean
  sent: boolean
}
export interface Morning {
  on: boolean
  time: string
  accounts: number[]
  days: MorningDay[]
  today: string
}

export type SoTab = 'all' | 'queue' | 'done' | 'failed'

export const SocialApi = {
  state: () => request<SoState>('/social/state'),
  saveSettings: (body: Partial<SoSettings>) => request<SoState>('/social/settings', { method: 'POST', body }),
  connect: (instagram: boolean, returnUrl: string) => request<{ url: string }>('/social/connect', { method: 'POST', body: { instagram, return: returnUrl } }),
  pending: (key: string) => request<{ instagram: boolean; items: SoPending[] }>(`/social/pending?key=${encodeURIComponent(key)}`),
  add: (key: string, items: string[]) => request<{ added: number }>('/social/pending', { method: 'POST', body: { key, items }, timeoutMs: 120_000 }),
  patchAccount: (id: number, body: { picked: boolean }) => request<SoAccount>(`/social/accounts/${id}`, { method: 'PATCH', body }),
  checkAccount: (id: number) => request<SoAccount>(`/social/accounts/${id}/check`, { method: 'POST', timeoutMs: 60_000 }),
  removeAccount: (id: number) => request<{ deleted: true }>(`/social/accounts/${id}`, { method: 'DELETE' }),
  posts: (tab: SoTab, page = 1, postId = 0) =>
    request<{ items: SoPost[]; counts: Record<'queue' | 'done' | 'failed', number>; more: boolean }>(`/social/posts?tab=${tab}&page=${page}${postId ? `&post_id=${postId}` : ''}`),
  create: (body: SoNewPost) => request<{ items: SoPost[] }>('/social/posts', { method: 'POST', body }),
  run: (batch: string) => request<{ items: SoPost[] }>('/social/posts/run', { method: 'POST', body: { batch }, timeoutMs: 150_000 }),
  act: (id: number, body: { action: 'cancel' | 'retry' | 'retry_comment' } | { action: 'edit'; caption: string; at: string }) =>
    request<SoPost>(`/social/posts/${id}`, { method: 'PATCH', body }),
  morning: () => request<Morning>('/social/morning'),
  saveMorning: (body: { on?: boolean; time?: string; accounts?: number[] }) => request<Morning>('/social/morning', { method: 'POST', body }),
  saveDay: (body: { day: string; image?: number; caption?: string; off?: boolean }) => request<Morning>('/social/morning/day', { method: 'POST', body }),
}

export const newBatch = () => (crypto.randomUUID ? crypto.randomUUID() : `b-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`)

/** Still on its way: worth asking the server again in a moment. */
export const inMotion = (p: SoPost) =>
  (p.status === 'queued' && Date.parse(p.next_try || '') < Date.now() + 15_000) || (p.status === 'posted' && p.comment_status === 'pending' && Date.parse(p.next_try || '') < Date.now() + 15_000)

export const LINK_LABEL: Record<LinkMode, string> = {
  comment: 'প্রথম কমেন্টে',
  body: 'লেখার শেষে',
  none: 'লিংক ছাড়া',
  preview: 'শুধু লিংক, কার্ড ছাড়া',
}

const bn = (s: string | number) => String(s).replace(/[0-9]/g, (d) => '০১২৩৪৫৬৭৮৯'[Number(d)])
const MONTHS = ['জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন', 'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর']

/** "৩ জানুয়ারি, সকাল ৭:০৫" in the reader's own time zone. */
export function bnWhen(iso: string | null) {
  if (!iso) return ''
  const d = new Date(iso)
  const h = d.getHours()
  const part = h < 4 ? 'রাত' : h < 6 ? 'ভোর' : h < 12 ? 'সকাল' : h < 15 ? 'দুপুর' : h < 18 ? 'বিকেল' : h < 20 ? 'সন্ধ্যা' : 'রাত'
  return `${bn(d.getDate())} ${MONTHS[d.getMonth()]}, ${part} ${bn(h % 12 || 12)}:${bn(String(d.getMinutes()).padStart(2, '0'))}`
}

/** Value for <input type="datetime-local">. */
export function localInput(d: Date) {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
}

// ---------------------------------------------------------------------------
// The news card
// ---------------------------------------------------------------------------
export interface CardLook {
  preset: string
  size: '1080x1350' | '1080x1080'
  titleScale: number
  /** Card colour: a palette name or #rrggbb; empty = the design's own. */
  tone: string
  /** Colour of the **marked** words; empty = the design's own. */
  hi: string
}
const okColor = (v: unknown) => (typeof v === 'string' && /^(#[0-9a-f]{6}|royal|navy|teal|indigo|red|sky)$/i.test(v) ? v : '')
const LOOK_KEY = 'meeha-social-look'
const RECENT_KEY = 'meeha-social-designs'

/** What was used last time opens first. */
export function lastLook(fallback: string): CardLook {
  try {
    const v = JSON.parse(localStorage.getItem(LOOK_KEY) || '{}') as Partial<CardLook>
    return { preset: v.preset || fallback, size: v.size === '1080x1080' ? '1080x1080' : '1080x1350', titleScale: v.titleScale && v.titleScale >= 0.6 && v.titleScale <= 1.5 ? v.titleScale : 1, tone: okColor(v.tone), hi: okColor(v.hi) }
  } catch {
    return { preset: fallback, size: '1080x1350', titleScale: 1, tone: '', hi: '' }
  }
}
export function recentDesigns(): string[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]')
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}
export function rememberLook(l: CardLook) {
  try {
    localStorage.setItem(LOOK_KEY, JSON.stringify(l))
    localStorage.setItem(RECENT_KEY, JSON.stringify([l.preset, ...recentDesigns().filter((x) => x !== l.preset)].slice(0, 6)))
  } catch {
    /* private mode */
  }
}

export interface CardPhotoPos {
  x: number
  y: number
  zoom: number
}

export async function drawNewsCard(mc: MeehaCardsApi, kit: PhotocardKit, src: CardSource, words: string, img: CardImage | null, pos: CardPhotoPos, look: CardLook, preset = look.preset) {
  const photo = img ? (img.id ? await imageById(img.id) : null) || (await imageByUrl(img.url)) : null
  // collage designs take the post's other photos
  const need = mc.collageNeed ? mc.collageNeed('news', preset) : 0
  const rest = need > 1 ? src.images.filter((i) => i !== img).slice(0, need - 1) : []
  const gallery = (await Promise.all(rest.map(async (i) => ({ image: (i.id ? await imageById(i.id) : await imageByUrl(i.url)) || '', focus: i.focus || { x: 50, y: 40 }, zoom: i.focus?.zoom || 1 })))).filter((g) => g.image)
  let qr = ''
  try {
    qr = localStorage.getItem('meeha-pc-qr') === '0' ? '' : src.verify_url || ''
  } catch {
    qr = src.verify_url || ''
  }
  const data: Record<string, unknown> = {
    image: photo || '',
    focus: { x: pos.x, y: pos.y },
    zoom: pos.zoom,
    title: words.trim(),
    category: src.category || src.kicker,
    date: src.date_short || src.date,
    gallery,
    gallery_more: 0,
    ...(kit.cards?.cta !== undefined ? { cta: kit.cards.cta } : {}),
    ...(qr ? { qr } : {}),
  }
  // the first designs have no colour of their own for marked words: amber
  const plain = !mc.isNil?.(preset) && !(mc.newDesigns?.news || []).includes(preset)
  const hi = look.hi || (plain ? '#FFC20E' : '')
  return mc.render('news', data, {
    size: look.size,
    preset,
    ...(look.titleScale !== 1 ? { titleScale: look.titleScale } : {}),
    ...(look.tone && (mc.canTone?.(preset) ?? true) ? { tone: look.tone } : {}),
    ...(hi ? { hiColor: hi } : {}),
  })
}

export const toJpg = (c: HTMLCanvasElement) =>
  new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('কার্ডের ছবি তৈরি হয়নি।'))), 'image/jpeg', 0.93))

// ---------------------------------------------------------------------------
// শুভ সকাল
// ---------------------------------------------------------------------------
/** These draw well with no photo; the others need one. */
export const MORNING_PLAIN = ['akash', 'cha']
export const MORNING_ALL = ['surjo', 'akash', 'calendar', 'cha', 'phul', 'dinponji']

export function morningCaption(d: CardDates) {
  return `শুভ সকাল! আজ ${d.weekday}, ${d.gregorian}${d.bangla ? `, ${d.bangla}` : ''}।\nদিনটি সবার ভালো কাটুক।\n\n#শুভ_সকাল #মিহা_নিউজ`
}

export async function drawMorning(mc: MeehaCardsApi, dates: CardDates, preset: string, photoId: number, message: string) {
  const image = photoId ? await imageById(photoId) : null
  return mc.render(
    'morning',
    { title: 'শুভ সকাল', caption: '', credit: '', message, auto_message: true, dates, image: image || '', focus: { x: 50, y: 45 }, zoom: 1 },
    { size: '1080x1350', preset },
  )
}

/** Draws one day's card, keeps it in the media library and puts it in the plan. */
export async function makeMorningDay(mc: MeehaCardsApi, day: string, offset: number, preset: string, photoId: number, message = '', caption?: string) {
  const dates = await PhotocardApi.dates(day, offset)
  const c = await drawMorning(mc, dates, preset, photoId, message)
  const m = await PhotocardApi.save(await toJpg(c), `shuvo-sokal-${day}.jpg`, { type: 'morning', title: `শুভ সকাল — ${dates.gregorian}`, alt: `শুভ সকাল, ${dates.weekday}, ${dates.gregorian}` })
  return SocialApi.saveDay({ day, image: m.id, caption: caption ?? morningCaption(dates) })
}

export function addDays(day: string, n: number) {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10)
}
export function bnDay(day: string) {
  const [y, m, d] = day.split('-').map(Number)
  const wd = ['রবি', 'সোম', 'মঙ্গল', 'বুধ', 'বৃহস্পতি', 'শুক্র', 'শনি'][new Date(Date.UTC(y, m - 1, d)).getUTCDay()]
  return `${wd}, ${bn(d)} ${MONTHS[m - 1]}`
}
