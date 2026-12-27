/** r71 — what this person keeps within reach: starred things, and the ones used last (in this browser). */
import { useSyncExternalStore } from 'react'

const RECENT = 'meeha-studio3:recent'
const FAVS = 'meeha-studio3:favs'
const read = (k: string): string[] => {
  try {
    const l = JSON.parse(localStorage.getItem(k) || '[]')
    return Array.isArray(l) ? l.filter((x) => typeof x === 'string') : []
  } catch {
    return []
  }
}
let now = { recent: read(RECENT).slice(0, 16), favs: read(FAVS).slice(0, 200) }
const subs = new Set<() => void>()
const put = (d: Partial<typeof now>) => {
  now = { ...now, ...d }
  try {
    if (d.recent) localStorage.setItem(RECENT, JSON.stringify(d.recent))
    if (d.favs) localStorage.setItem(FAVS, JSON.stringify(d.favs))
  } catch {
    // private mode: kept for this visit only
  }
  subs.forEach((f) => f())
}
export const recent = () => now.recent
export const remember = (key: string) => put({ recent: [key, ...now.recent.filter((x) => x !== key)].slice(0, 16) })
/** Newest star first. */
export const flipFav = (key: string) => put({ favs: now.favs.includes(key) ? now.favs.filter((x) => x !== key) : [key, ...now.favs].slice(0, 200) })
export const useShelf = () => useSyncExternalStore((f) => (subs.add(f), () => void subs.delete(f)), () => now)

/** What a news video needs every day, for a shelf that is still empty. */
export const EVERYDAY = ['mo-slam', 'lower-lt-nil', 'mo-pindrop', 'text-head', 'mo-quotemarks', 'mo-percent', 'mo-callout', 'mo-datestamp', 'text-credit', 'text-symbol', 'brand-logo', 'mo-subscribe', 'sfx-whoosh', 'sfx-news-open', 'music-signature']
