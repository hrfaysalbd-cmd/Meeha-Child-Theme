/**
 * r55 — hands finished pictures (a carousel's 9:16 slides) from another screen to "নতুন ভিডিও বানান",
 * kept in memory only: nothing is uploaded, and a reload simply starts the page empty.
 */
import type { StillMotion } from './still'

export interface StillsHandoff {
  title: string
  format: '9:16' | '4:5' | '1:1'
  images: { blob: Blob; name: string; dur?: number; motion?: StillMotion }[]
}

let pending: StillsHandoff | null = null

export function handStills(h: StillsHandoff) {
  pending = h
}

/** The waiting pictures, once (the next visit starts empty). */
export function takeStills(): StillsHandoff | null {
  const h = pending
  pending = null
  return h
}
