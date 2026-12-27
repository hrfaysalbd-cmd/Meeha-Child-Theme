/**
 * r70 (Hafiz) — the "বিজ্ঞাপন বিরতি" and "সংবাদে ফিরছি" cards round a video ad are off unless
 * switched on. One switch for both studios, kept on this device.
 */
import { useSyncExternalStore } from 'react'

const KEY = 'meeha-studio:ad-cards'
let on = false
try {
  on = localStorage.getItem(KEY) === '1'
} catch {
  // private mode: off
}
const subs = new Set<() => void>()

export const adCards = () => on
export function setAdCards(v: boolean) {
  on = v
  try {
    localStorage.setItem(KEY, v ? '1' : '0')
  } catch {
    // the choice lasts for this visit
  }
  subs.forEach((f) => f())
}
export const useAdCards = () => useSyncExternalStore((f) => (subs.add(f), () => void subs.delete(f)), adCards)
