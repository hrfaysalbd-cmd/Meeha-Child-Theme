/**
 * r61 (publisher r59) — নিউজ ব্লক: graphs and infographics inside a news.
 *
 * The HTML that is saved, and the drawing, come from the theme's own file
 * (theme/meeha/assets/js/newsblocks.js, copied to ./site by scripts/sync-newsblocks.mjs),
 * so the editor shows exactly what the site shows.
 */
import './noAuto'
import './site/newsblocks.js'
import './site/newsblocks.css'

export type NbKind =
  | 'chart'
  | 'stats'
  | 'timeline'
  | 'faq'
  | 'video'
  | 'source'
  | 'headcard'
  | 'keypoints'
  | 'compare'
  | 'steps'
  | 'beforeafter'
  | 'related'
  | 'update'
  | 'deadline'

// Block data is plain JSON saved in the post (data-mb); each form knows its own fields.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type NbData = Record<string, any>

interface MeehaNBApi {
  render: (kind: string, data: NbData) => string
  hydrate: (root: ParentNode, opts?: { editor?: boolean }) => void
  read: (el: Element) => NbData | null
  num: (s: unknown) => number
  fmt: (n: number) => string
  /** r63: epoch ms of a typed Bangladesh time ("2026-12-31" = end of that day) */
  bdMs?: (v: string) => number
  bdWhen?: (v: string) => string
  kinds: string[]
}

declare global {
  interface Window {
    MeehaNB?: MeehaNBApi
    __MEEHA_NB_NO_AUTO?: boolean
  }
}

export function NB(): MeehaNBApi {
  if (!window.MeehaNB) throw new Error('নিউজ ব্লকের ফাইল লোড হয়নি।')
  return window.MeehaNB
}

export const NB_KINDS: { kind: NbKind; label: string; icon: string; hint: string }[] = [
  { kind: 'chart', label: 'গ্রাফ / চার্ট', icon: '📊', hint: 'বার, আড়াআড়ি বার, লাইন বা ডোনাট — সংখ্যা দিলেই আঁকা হয়' },
  { kind: 'stats', label: 'সংখ্যার কার্ড', icon: '🔢', hint: 'বড় করে ২–৬টি মূল সংখ্যা' },
  { kind: 'timeline', label: 'টাইমলাইন', icon: '🕒', hint: 'তারিখ ধরে ঘটনাক্রম' },
  { kind: 'faq', label: 'প্রশ্ন ও উত্তর (FAQ)', icon: '❓', hint: 'খোলা-বন্ধ করা যায়; গুগলের জন্য FAQ স্কিমাও যায়' },
  { kind: 'video', label: 'ভিডিও', icon: '▶️', hint: 'ইউটিউব/ফেসবুক বা মিহার ভিডিওর লিংক দিলেই প্রিভিউ' },
  { kind: 'headcard', label: 'শিরোনাম-ছবি কার্ড', icon: '🖼️', hint: 'বড় চিকন শিরোনাম, ছবি, ওপরে মাঝে বক্তার ছবি' },
  { kind: 'source', label: 'তথ্যসূত্র ও কপিরাইট', icon: '©', hint: 'সূত্রের তালিকা, ছবির কৃতিত্ব, কপিরাইট — আলাদা নকশা' },
  { kind: 'keypoints', label: 'মূল পয়েন্ট', icon: '✔', hint: 'এক নজরে খবরের মূল কথা' },
  { kind: 'compare', label: 'তুলনা', icon: '⚖', hint: 'দুই পাশ: আগে/এখন, পক্ষ/বিপক্ষ' },
  { kind: 'steps', label: 'ধাপে ধাপে', icon: '➜', hint: 'কীভাবে করবেন — নম্বর দেওয়া ধাপ' },
  { kind: 'beforeafter', label: 'আগে ও পরে ছবি', icon: '↔', hint: 'দুটি ছবি, মাঝের দাগ টেনে তুলনা' },
  { kind: 'related', label: 'সম্পর্কিত খবর', icon: '🔗', hint: 'মিহার অন্য খবরের কার্ড — শিরোনাম লিখে খুঁজে বাছুন' },
  { kind: 'update', label: 'হালনাগাদ / সংশোধনী', icon: '↻', hint: 'সময়সহ নোট; সংরক্ষণ করলে খবরের হালনাগাদের সময়ও বদলায়' },
  { kind: 'deadline', label: 'গুরুত্বপূর্ণ তারিখ / শেষ সময়', icon: '⏰', hint: 'ভর্তি, নিয়োগ, আবেদন: শেষ তারিখ, ফি ও লিংক এক জায়গায়' },
]

export const nbLabel = (k: string) => NB_KINDS.find((x) => x.kind === k)?.label ?? 'নিউজ ব্লক'

/** Ready sample data so a new block shows something at once (all fields stay editable). */
export function nbDefaults(kind: NbKind): NbData {
  switch (kind) {
    case 'chart':
      return { type: 'auto', title: '', unit: '', note: '', source: '', series: ['', ''], rows: [{ l: '', v: [''] }, { l: '', v: [''] }, { l: '', v: [''] }] }
    case 'stats':
      return { title: '', items: [{ v: '', l: '', n: '' }, { v: '', l: '', n: '' }, { v: '', l: '', n: '' }] }
    case 'timeline':
      return { title: '', items: [{ d: '', t: '', x: '' }, { d: '', t: '', x: '' }] }
    case 'faq':
      return { title: 'যা জানা দরকার', items: [{ q: '', a: '' }, { q: '', a: '' }] }
    case 'video':
      return { url: '', provider: 'link', title: '', caption: '', thumb: '', yt: '', mp4: '', link: '', orient: 'landscape' }
    case 'source':
      return {
        title: 'তথ্যসূত্র ও কপিরাইট',
        items: [{ n: '', u: '', x: '' }],
        photo: '',
        copy: '© মিহা নিউজ। অনুমতি ছাড়া এই প্রতিবেদনের লেখা, ছবি বা ভিডিও অন্য কোথাও প্রকাশ করা যাবে না।',
      }
    case 'headcard':
      return { style: 'over', title: '', text: '', image: '', person: { name: '', role: '', photo: '' } }
    case 'keypoints':
      return { label: 'মূল পয়েন্ট', title: '', items: ['', '', ''] }
    case 'compare':
      return { title: '', a: { label: 'আগে', items: ['', ''] }, b: { label: 'এখন', items: ['', ''] }, source: '' }
    case 'steps':
      return { title: '', items: [{ t: '', x: '' }, { t: '', x: '' }, { t: '', x: '' }] }
    case 'beforeafter':
      return { title: '', before: { src: '', label: 'আগে' }, after: { src: '', label: 'পরে' }, caption: '' }
    case 'related':
      return { label: 'সম্পর্কিত খবর', title: '', items: [] }
    case 'update':
      return { type: 'update', at: nowBd(), text: '' }
    case 'deadline':
      return { label: 'গুরুত্বপূর্ণ তারিখ', title: '', last: '', items: [{ l: 'আবেদন শুরু', d: '' }, { l: 'প্রবেশপত্র', d: '' }], fee: '', link: '', linkLabel: 'আবেদনের লিংক', note: '' }
  }
}

/** Now in Bangladesh time as "YYYY-MM-DDTHH:MM" (what a datetime-local field holds). */
export function nowBd(): string {
  const d = new Date(Date.now() + 6 * 3600 * 1000)
  return d.toISOString().slice(0, 16)
}

/** Removes empty rows before saving, so a half-filled form never shows blank lines on the site. */
export function nbClean(kind: NbKind, d: NbData): NbData {
  const t = (s: unknown) => String(s ?? '').trim()
  const o: NbData = JSON.parse(JSON.stringify(d))
  if (kind === 'chart') o.rows = (o.rows || []).filter((r: NbData) => t(r.l) || (r.v || []).some((v: unknown) => t(v)))
  if (kind === 'stats') o.items = (o.items || []).filter((r: NbData) => t(r.v) || t(r.l))
  if (kind === 'timeline') o.items = (o.items || []).filter((r: NbData) => t(r.d) || t(r.t) || t(r.x))
  if (kind === 'faq') o.items = (o.items || []).filter((r: NbData) => t(r.q))
  if (kind === 'source') o.items = (o.items || []).filter((r: NbData) => t(r.n))
  if (kind === 'keypoints') o.items = (o.items || []).filter((x: unknown) => t(x))
  if (kind === 'steps') o.items = (o.items || []).filter((r: NbData) => t(r.t) || t(r.x))
  if (kind === 'related') o.items = (o.items || []).filter((r: NbData) => t(r.t) && t(r.u))
  if (kind === 'deadline') o.items = (o.items || []).filter((r: NbData) => t(r.l) && t(r.d))
  if (kind === 'compare') {
    o.a.items = (o.a?.items || []).filter((x: unknown) => t(x))
    o.b.items = (o.b?.items || []).filter((x: unknown) => t(x))
  }
  return o
}

/** What is missing before a block can be inserted ('' = ready). */
export function nbProblem(kind: NbKind, d: NbData): string {
  const c = nbClean(kind, d)
  const t = (s: unknown) => String(s ?? '').trim()
  switch (kind) {
    case 'chart': {
      const ok = (c.rows || []).filter((r: NbData) => Number.isFinite(NB().num(r.v?.[0])))
      return ok.length < 1 ? 'অন্তত একটি সারিতে নাম ও সংখ্যা দিন।' : ''
    }
    case 'stats':
      return c.items.length ? '' : 'অন্তত একটি সংখ্যা ও তার পরিচয় দিন।'
    case 'timeline':
      return c.items.length ? '' : 'অন্তত একটি ঘটনা দিন।'
    case 'faq':
      return c.items.some((r: NbData) => t(r.q) && t(r.a)) ? '' : 'অন্তত একটি প্রশ্ন ও তার উত্তর দিন।'
    case 'video':
      return t(c.url) ? '' : 'ভিডিওর লিংক দিন।'
    case 'source':
      return c.items.length || t(c.copy) || t(c.photo) ? '' : 'অন্তত একটি সূত্র বা কপিরাইট লেখা দিন।'
    case 'headcard':
      return t(c.title) ? '' : 'শিরোনাম লিখুন।'
    case 'keypoints':
      return c.items.length ? '' : 'অন্তত একটি পয়েন্ট লিখুন।'
    case 'compare':
      return c.a.items.length || c.b.items.length ? '' : 'দুই পাশে অন্তত একটি করে কথা লিখুন।'
    case 'steps':
      return c.items.length ? '' : 'অন্তত একটি ধাপ লিখুন।'
    case 'beforeafter':
      return t(c.before?.src) && t(c.after?.src) ? '' : 'আগের ও পরের — দুটি ছবিই দিন।'
    case 'related':
      return c.items.length ? '' : 'অন্তত একটি খবর বেছে নিন।'
    case 'update':
      return t(c.text) ? '' : 'কী হালনাগাদ বা সংশোধন হলো, লিখুন।'
    case 'deadline':
      return /^\d{4}-\d{2}-\d{2}/.test(t(c.last)) ? '' : 'শেষ তারিখ দিন।'
  }
}

/**
 * Lines → rows: "নাম | ১২০ | ৯০", tab-separated (copied from Excel / Google Sheets) or
 * "নাম: ১২০". Used by every list field's "একসাথে পেস্ট".
 */
export function splitLines(text: string): string[][] {
  return text
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => (/\t/.test(l) ? l.split('\t') : /\|/.test(l) ? l.split('|') : /[:：]\s/.test(l) ? l.split(/[:：]\s+/) : [l]).map((c) => c.trim()))
}

export interface LinkPreview {
  url: string
  provider: 'meeha' | 'youtube' | 'facebook' | 'link'
  title: string
  thumbnail: string
  youtube_id: string
  video_url: string
  link: string
  post_id: number
  orientation: string
}

/** YouTube id from a link, done in the browser too (works even before the plugin is updated). */
export function youtubeId(u: string) {
  return /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/|v\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/.exec(u)?.[1] ?? ''
}
