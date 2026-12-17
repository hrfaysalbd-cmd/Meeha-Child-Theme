/**
 * r63 — every news gets its own 1200 × 630 share picture (Facebook, X, WhatsApp): the featured image
 * with the headline and Meeha's logo, in the blue "নীল ব্লক" card the photocard studio already draws.
 *
 * Drawn in the browser by the site's own card renderer (cards.js): only a browser shapes Bengali
 * letters correctly (a server-side PHP picture breaks যুক্তাক্ষর), and the studio already does this.
 * Saved as a kept card (type "share"), then set on the post (Rank Math's own Facebook/X image fields).
 */
import { PhotocardApi, SeoAutoApi } from './api'
import { bootCards } from './photocard/boot'
import { imageByUrl, originalUrl } from './photocard/images'

export const SHARE_PRESET = 'nilblock'

export interface ShareInput {
  title: string
  category: string
  /** featured image (any copy; the original is asked for first) */
  image: string | null
}

/** The card as a canvas (for a preview) — throws when the renderer can't load. */
export async function drawShareCard(inp: ShareInput): Promise<HTMLCanvasElement> {
  const mc = await bootCards()
  let photo: string | null = null
  if (inp.image) photo = (await imageByUrl(originalUrl(inp.image))) || (await imageByUrl(inp.image))
  const data: Record<string, unknown> = {
    image: photo || '',
    focus: { x: 50, y: 40 },
    zoom: 1,
    title: inp.title.trim(),
    category: inp.category.trim(),
    date: '',
    gallery: [],
    gallery_more: 0,
  }
  return mc.render('news', data, { size: '1200x630', preset: SHARE_PRESET })
}

/** Key that says when the picture must be drawn again. */
export function shareKey(inp: ShareInput) {
  return `${inp.title.trim()}|${inp.category.trim()}|${(inp.image || '').replace(/-\d+x\d+(\.\w+)$/, '$1')}`
}

const KEY = (id: number) => `nros_share_${id}`

/** True when the post has no share picture yet, or the headline / category / photo changed since. */
export function shareNeedsUpdate(postId: number, hasImage: boolean, inp: ShareInput) {
  if (!inp.image || !inp.title.trim()) return false
  if (!hasImage) return true
  try {
    return localStorage.getItem(KEY(postId)) !== shareKey(inp)
  } catch {
    return false
  }
}

/** Draws, saves and sets the share picture. Returns its URL. */
export async function makeShareImage(postId: number, inp: ShareInput): Promise<string | null> {
  const canvas = await drawShareCard(inp)
  const blob: Blob = await new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('ছবি তৈরি হয়নি'))), 'image/jpeg', 0.9))
  const made = await PhotocardApi.save(blob, `meeha-share-${postId}.jpg`, { type: 'share', title: `শেয়ার ছবি — ${inp.title}`.slice(0, 180), alt: inp.title.slice(0, 180), post_id: postId })
  const r = await SeoAutoApi.setShareImage(postId, made.id)
  try {
    localStorage.setItem(KEY(postId), shareKey(inp))
  } catch {
    /* private mode */
  }
  return r.url
}
