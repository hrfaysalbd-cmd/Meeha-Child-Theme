import type { GameKey } from './api'

const BN = '০১২৩৪৫৬৭৮৯'

export function bn(n: number | string): string {
  return String(n).replace(/[0-9]/g, (d) => BN[Number(d)])
}

/** 12345.5 → "১২,৩৪৫.৫" */
export function bnNum(n: number): string {
  const [i, f] = String(Math.round(n * 100) / 100).split('.')
  const withCommas = i.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  return bn(f ? `${withCommas}.${f}` : withCommas)
}

export function enDigits(s: string): string {
  return s.replace(/[০-৯]/g, (d) => String(BN.indexOf(d)))
}

export function bnDate(iso: string): string {
  try {
    const d = new Date(`${iso}T12:00:00+06:00`)
    return d.toLocaleDateString('bn-BD', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Dhaka' })
  } catch {
    return bn(iso)
  }
}

export const GAME_ICON: Record<GameKey, string> = {
  quiz: '❓',
  truth: '🔍',
  quote: '💬',
  word: '🔤',
  number: '🔢',
  order: '🗂️',
  map: '🗺️',
  price: '🛒',
  editor: '🪑',
  story: '🎒',
}

export const GAME_COLOR: Record<GameKey, string> = {
  quiz: '#025AB2',
  truth: '#CC2A1F',
  quote: '#7A4FB5',
  word: '#0E8A5F',
  number: '#C77700',
  order: '#B5306E',
  map: '#2E7D32',
  price: '#9A5B00',
  editor: '#1F4E79',
  story: '#6D4C2F',
}

export const GAME_RULES: Record<GameKey, string[]> = {
  quiz: ['গতকাল ও আজকের খবর থেকে প্রশ্ন', 'প্রতিটিতে ১৫ সেকেন্ড, চারটি উত্তর', 'সঠিক উত্তরে ১০০, দ্রুত হলে আরও ৫০ পর্যন্ত'],
  truth: ['একটি দাবি দেখবেন, বলুন সত্য না গুজব', 'প্রতিটিতে ১৫ সেকেন্ড', 'উত্তরের পর দেখুন মিহা নিউজের যাচাই'],
  quote: ['একটি উক্তি, চারটি নাম', 'বলুন কে বলেছেন', 'দ্রুত বললে বেশি পয়েন্ট'],
  word: ['শিরোনাম থেকে একটি শব্দ হারিয়ে গেছে', 'এলোমেলো অক্ষর সাজিয়ে শব্দটি বানান', '৩ বার সুযোগ; ভুল হলে শুরুর অক্ষর দেখাবে'],
  number: ['খবরের সংখ্যাটি লুকানো', 'আন্দাজ করুন; বলে দেব বেশি না কম', '৬ বার সুযোগ; যত কম চেষ্টায়, তত বেশি পয়েন্ট'],
  order: ['চারটি খবর এলোমেলো', 'যেটা আগে ঘটেছে সেটায় আগে চাপুন — ১, ২, ৩, ৪', 'একবারই সুযোগ; সব ঠিক হলে ১৫০, প্রতিটি ঠিক জায়গায় ২৫'],
  map: ['খবরের শিরোনাম থেকে জায়গার নাম ঢাকা', 'মানচিত্রে বিভাগটিতে চাপুন', '১৫ সেকেন্ড; দ্রুত বললে বেশি পয়েন্ট'],
  price: ['বাজারের একটি জিনিসের দাম', 'স্লাইডার টেনে আন্দাজ করুন', 'একবারই সুযোগ; যত কাছে, তত বেশি পয়েন্ট (সর্বোচ্চ ১৫০)'],
  editor: ['গতকালের ৬টি খবর আপনার টেবিলে', 'প্রথম পাতার ওপরে কোন ৩টি যাবে, বেছে নিন', 'সম্পাদকের বাছাইয়ের সাথে মিললে প্রতিটিতে ৪০, সব মিললে ১৫০', 'শেষে দেখুন অন্য পাঠকেরা কী বেছেছেন'],
  story: ['আপনি মিহা নিউজের প্রতিনিধি; একটি ঘটনা কভার করবেন', 'প্রতিটি ধাপে তিনটি পথ, একটি বেছে নিন', 'যাচাই, সব পক্ষের কথা আর সম্মান — ঠিক সিদ্ধান্তে বেশি পয়েন্ট (সর্বোচ্চ ১৫০)', 'গল্পটি কাল্পনিক, নিয়মগুলো সত্যিকারের'],
}

export function vibrate(ms: number | number[]) {
  try {
    navigator.vibrate?.(ms)
  } catch {
    /* not on this phone */
  }
}
