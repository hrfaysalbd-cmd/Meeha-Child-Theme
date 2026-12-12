/**
 * r54 — the card renderer, set up the way the studio sets it up (the site's logo, the real Meeha wordmark,
 * the watermark), for screens that draw cards outside the studio (সাপ্তাহিক সংকলন).
 */
import { PhotocardApi } from '../api'
import { logo as brandLogoSvg, logoH as brandLogoH } from '../../brand/logo'
import { loadCards, type MeehaCardsApi } from './cards'
import { imageByUrl } from './images'

/** The real Meeha wordmark (src/brand/logo.ts) as path data for the renderer. */
export function brandLogoShape(): { d: string; w: number; h: number } | null {
  const svg = brandLogoSvg(0, 0, 1000, '#000')
  const d = /\sd="([^"]+)"/.exec(svg)?.[1]
  const k = Number(/scale\(([^)]+)\)/.exec(svg)?.[1])
  if (!d || !k) return null
  const w = 1000 / k
  return { d, w, h: brandLogoH(w) }
}

let booted: Promise<MeehaCardsApi> | null = null

export function bootCards(): Promise<MeehaCardsApi> {
  if (booted) return booted
  booted = Promise.all([PhotocardApi.kit(), loadCards()])
    .then(async ([k, mc]) => {
      const c = k.cards
      const logo = c?.logo
      let logoCfg: Record<string, unknown> = { mode: 'vector' }
      if (logo?.mode === 'image' && logo.url) {
        const [u, l] = await Promise.all([imageByUrl(logo.url), logo.light?.url ? imageByUrl(logo.light.url) : Promise.resolve(null)])
        logoCfg = u ? { mode: 'image', url: u, ...(l ? { light: { url: l } } : {}) } : { mode: 'vector' }
      }
      const bl = brandLogoShape()
      mc.configure({
        logo: logoCfg,
        ...(bl ? { brandLogo: bl } : {}),
        ...(c?.brand ? { brand: c.brand } : {}),
        ...(c?.watermark !== undefined ? { watermark: c.watermark } : {}),
        ...(c?.qrSize ? { qrSize: c.qrSize } : {}),
      })
      return mc
    })
    .catch((e) => {
      booted = null
      throw e
    })
  return booted
}
