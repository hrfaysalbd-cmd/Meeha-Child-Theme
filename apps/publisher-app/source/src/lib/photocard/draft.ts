/**
 * Round 70 — the photocard being made is kept on this device, so a closed
 * tab or a phone that drops the page loses nothing. Words, design, style
 * and layers only: a photo given from the device is not kept (a photo of a
 * post comes back with the post).
 */
import type { CardType, FieldValues } from './types'

const KEY = 'meeha-pc:draft'
const DAYS = 7

export interface CardDraft {
  at: number
  type: CardType
  size: string
  fields: Record<CardType, FieldValues>
  design: Partial<Record<CardType, string>>
  looks: Record<string, unknown>
  post: number
  title: string
}

export function readDraft(): CardDraft | null {
  try {
    const d = JSON.parse(localStorage.getItem(KEY) || 'null') as CardDraft | null
    if (!d || typeof d !== 'object' || !d.fields || !d.type || Date.now() - d.at > DAYS * 864e5) return null
    return d
  } catch {
    return null
  }
}
export function writeDraft(d: CardDraft) {
  try {
    localStorage.setItem(KEY, JSON.stringify(d))
  } catch {
    /* no room or a private window: the studio works without the draft */
  }
}
export function dropDraft() {
  try {
    localStorage.removeItem(KEY)
  } catch {
    /* nothing to drop */
  }
}

const FAV = 'meeha-pc:favs'
export function readFavs(): Record<string, string[]> {
  try {
    const v = JSON.parse(localStorage.getItem(FAV) || '{}')
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {}
  } catch {
    return {}
  }
}
export function writeFavs(v: Record<string, string[]>) {
  try {
    localStorage.setItem(FAV, JSON.stringify(v))
  } catch {
    /* favourites last until the page closes */
  }
}
