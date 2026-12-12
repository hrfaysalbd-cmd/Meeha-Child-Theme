/**
 * r56 (site r58) — "এই ব্রাউজারে স্টুডিও চলবে কি?"
 *
 * The studio edits and renders in the browser (WebCodecs through Mediabunny);
 * the server only keeps the uploads. Whether that works, and how fast, depends
 * on the browser and the computer. This asks the browser itself instead of
 * guessing from its name, so the answer is about this machine.
 */

import { bnDigits } from '../insightFormat'

export type Level = 'ok' | 'warn' | 'bad'

export interface CheckItem {
  key: string
  label: string
  level: Level
  detail: string
}

export interface BrowserReport {
  browser: string
  mobile: boolean
  level: Level
  verdict: string
  items: CheckItem[]
  at: number
}

function browserName(): { name: string; mobile: boolean } {
  const ua = navigator.userAgent
  const uad = (navigator as unknown as { userAgentData?: { mobile?: boolean; brands?: { brand: string; version: string }[] } }).userAgentData
  const mobile = uad?.mobile ?? /Android|iPhone|iPad|Mobile/i.test(ua)
  const brand = uad?.brands?.find((b) => /Edge|Opera|Brave|Chrome|Chromium/i.test(b.brand) && !/Not.?A.?Brand/i.test(b.brand))
  let name = 'অজানা ব্রাউজার'
  if (/Edg\//.test(ua)) name = 'Microsoft Edge'
  else if (/OPR\//.test(ua)) name = 'Opera'
  else if (/SamsungBrowser/.test(ua)) name = 'Samsung Internet'
  else if (/Firefox\//.test(ua)) name = 'Firefox'
  else if (/Chrome\//.test(ua)) name = brand && /Brave/i.test(brand.brand) ? 'Brave' : 'Google Chrome'
  else if (/Safari\//.test(ua)) name = 'Safari'
  const ver = (ua.match(/(?:Edg|OPR|Firefox|Chrome|Version)\/(\d+)/) || [])[1]
  return { name: ver ? `${name} ${ver}` : name, mobile }
}

async function videoEnc(codec: string, width: number, height: number): Promise<boolean> {
  const VE = (window as unknown as { VideoEncoder?: { isConfigSupported(c: unknown): Promise<{ supported?: boolean }> } }).VideoEncoder
  if (!VE) return false
  try {
    const r = await VE.isConfigSupported({ codec, width, height, bitrate: 8_000_000, framerate: 30 })
    return !!r.supported
  } catch {
    return false
  }
}

async function videoDec(codec: string): Promise<boolean> {
  const VD = (window as unknown as { VideoDecoder?: { isConfigSupported(c: unknown): Promise<{ supported?: boolean }> } }).VideoDecoder
  if (!VD) return false
  try {
    const r = await VD.isConfigSupported({ codec, codedWidth: 1920, codedHeight: 1080 })
    return !!r.supported
  } catch {
    return false
  }
}

async function audioEnc(codec: string): Promise<boolean> {
  const AE = (window as unknown as { AudioEncoder?: { isConfigSupported(c: unknown): Promise<{ supported?: boolean }> } }).AudioEncoder
  if (!AE) return false
  try {
    const r = await AE.isConfigSupported({ codec, sampleRate: 48000, numberOfChannels: 2, bitrate: 160_000 })
    return !!r.supported
  } catch {
    return false
  }
}

function webgl(): boolean {
  try {
    const c = document.createElement('canvas')
    return !!(c.getContext('webgl2') || c.getContext('webgl'))
  } catch {
    return false
  }
}

const GB = 1024 ** 3

export async function checkBrowser(): Promise<BrowserReport> {
  const { name, mobile } = browserName()
  const items: CheckItem[] = []
  const hasCodecs = 'VideoEncoder' in window && 'VideoDecoder' in window
  items.push({
    key: 'webcodecs',
    label: 'ভিডিও তৈরির ব্যবস্থা (WebCodecs)',
    level: hasCodecs ? 'ok' : 'bad',
    detail: hasCodecs ? 'আছে' : 'নেই — এই ব্রাউজারে ভিডিও রেন্ডার হবে না',
  })
  const [h264Dec, hevcDec, h264Enc1080, h264Enc720, vp9Enc, aac, opus] = await Promise.all([
    videoDec('avc1.640028'),
    videoDec('hvc1.1.6.L120.90'),
    videoEnc('avc1.640028', 1920, 1080),
    videoEnc('avc1.4d001f', 1280, 720),
    videoEnc('vp09.00.40.08', 1920, 1080),
    audioEnc('mp4a.40.2'),
    audioEnc('opus'),
  ])
  items.push({
    key: 'decode',
    label: 'প্রতিনিধির ভিডিও খোলা (H.264)',
    level: h264Dec ? 'ok' : 'bad',
    detail: h264Dec ? `পারে${hevcDec ? ', iPhone-এর HEVC ভিডিওও' : '; iPhone-এর HEVC ভিডিও পারে না — সেগুলো ৭২০p কপি দিয়ে চলবে'}` : 'পারে না',
  })
  items.push({
    key: 'encode',
    label: 'MP4 (H.264) বানানো',
    level: h264Enc1080 ? 'ok' : h264Enc720 || vp9Enc ? 'warn' : 'bad',
    detail: h264Enc1080
      ? '১০৮০p পর্যন্ত পারে'
      : h264Enc720
        ? 'শুধু ৭২০p পর্যন্ত — ১০৮০p ভিডিও ছোট করে বানানো হবে'
        : vp9Enc
          ? 'MP4 পারে না, WebM বানাবে — ফেসবুক/ইউটিউব নেয়, তবে কিছু ফোনে চলে না'
          : 'পারে না',
  })
  items.push({
    key: 'audio',
    label: 'শব্দ (AAC)',
    level: aac ? 'ok' : 'warn',
    detail: aac ? 'পারে' : opus ? 'নিজে পারে না — স্টুডিও আলাদা এনকোডার নামিয়ে কাজ চালাবে (একটু ধীর)' : 'নিজে পারে না — আলাদা এনকোডার লাগবে',
  })
  const g = webgl()
  items.push({ key: 'gpu', label: 'গ্রাফিক্স (WebGL)', level: g ? 'ok' : 'warn', detail: g ? 'চালু' : 'বন্ধ — ব্রাউজারের সেটিংসে hardware acceleration চালু করুন' })
  const mem = (navigator as unknown as { deviceMemory?: number }).deviceMemory
  const cpu = navigator.hardwareConcurrency || 0
  items.push({
    key: 'machine',
    label: 'কম্পিউটারের শক্তি',
    level: (mem !== undefined && mem < 4) || (cpu && cpu < 4) ? 'warn' : 'ok',
    detail: `${mem !== undefined ? `RAM অন্তত ${mem >= 8 ? '৮' : bnDigits(mem)} GB` : 'RAM জানা যায়নি'}, প্রসেসরের ${cpu ? bnDigits(cpu) : '?'}টি কোর${(mem !== undefined && mem < 4) || (cpu && cpu < 4) ? ' — লম্বা ভিডিওতে ধীর হতে পারে' : ''}`,
  })
  try {
    const est = await navigator.storage?.estimate?.()
    if (est?.quota) {
      const free = (est.quota - (est.usage || 0)) / GB
      items.push({
        key: 'disk',
        label: 'ব্রাউজারের জায়গা',
        level: free < 2 ? 'warn' : 'ok',
        detail: `প্রায় ${bnDigits(Math.max(0, Math.round(free)))} GB খালি${free < 2 ? ' — বড় ভিডিওর জন্য কম; ডিস্কে জায়গা খালি করুন' : ''}`,
      })
    }
  } catch {
    // not available
  }
  if (mobile) {
    items.push({ key: 'mobile', label: 'ডিভাইস', level: 'warn', detail: 'মোবাইল ব্রাউজার — ছোট কাজ চলবে, পুরো স্টুডিও কম্পিউটারে ব্যবহার করুন' })
  }
  const level: Level = items.some((i) => i.level === 'bad') ? 'bad' : items.some((i) => i.level === 'warn') ? 'warn' : 'ok'
  const verdict =
    level === 'ok'
      ? 'এই ব্রাউজারে স্টুডিও পুরোপুরি চলবে।'
      : level === 'warn'
        ? 'চলবে, তবে নিচের হলুদ বিষয়গুলো দেখুন।'
        : 'এই ব্রাউজারে ভিডিও বানানো যাবে না। কম্পিউটারে সর্বশেষ Google Chrome বা Microsoft Edge ব্যবহার করুন।'
  return { browser: name, mobile, level, verdict, items, at: Date.now() }
}

const KEY = 'meeha-browser-check'

/** The last answer for this browser (kept a day; a browser update can change it). */
export function cachedReport(): BrowserReport | null {
  try {
    const r = JSON.parse(localStorage.getItem(KEY) || 'null') as BrowserReport | null
    return r && Date.now() - r.at < 86400_000 && r.browser === browserName().name ? r : null
  } catch {
    return null
  }
}

export async function report(force = false): Promise<BrowserReport> {
  const c = force ? null : cachedReport()
  if (c) return c
  const r = await checkBrowser()
  try {
    localStorage.setItem(KEY, JSON.stringify(r))
  } catch {
    // private mode
  }
  return r
}
