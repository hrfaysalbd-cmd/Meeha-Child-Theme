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
}

export const GAME_COLOR: Record<GameKey, string> = {
  quiz: '#025AB2',
  truth: '#CC2A1F',
  quote: '#7A4FB5',
  word: '#0E8A5F',
  number: '#C77700',
}

export const GAME_RULES: Record<GameKey, string[]> = {
  quiz: ['গতকাল ও আজকের খবর থেকে প্রশ্ন', 'প্রতিটিতে ১৫ সেকেন্ড, চারটি উত্তর', 'সঠিক উত্তরে ১০০, দ্রুত হলে আরও ৫০ পর্যন্ত'],
  truth: ['একটি দাবি দেখবেন, বলুন সত্য না গুজব', 'প্রতিটিতে ১৫ সেকেন্ড', 'উত্তরের পর দেখুন মিহা নিউজের যাচাই'],
  quote: ['একটি উক্তি, চারটি নাম', 'বলুন কে বলেছেন', 'দ্রুত বললে বেশি পয়েন্ট'],
  word: ['শিরোনাম থেকে একটি শব্দ হারিয়ে গেছে', 'এলোমেলো অক্ষর সাজিয়ে শব্দটি বানান', '৩ বার সুযোগ; ভুল হলে শুরুর অক্ষর দেখাবে'],
  number: ['খবরের সংখ্যাটি লুকানো', 'আন্দাজ করুন; বলে দেব বেশি না কম', '৬ বার সুযোগ; যত কম চেষ্টায়, তত বেশি পয়েন্ট'],
}

export function vibrate(ms: number | number[]) {
  try {
    navigator.vibrate?.(ms)
  } catch {
    /* not on this phone */
  }
}
