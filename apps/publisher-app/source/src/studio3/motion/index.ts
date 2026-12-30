/** r71 — the motion graphics library: every design, and the one painter the preview and the render share. */
import { ease, win, type Ctx } from '../../lib/videoEdit/motion'
import type { Rect } from '../../lib/videoEdit/timeline'
import { HEADLINE_SET } from './headline'
import { inkOn, type MoData, type MoDef } from './kit'
import { PEOPLE_SET } from './people'
import { TOPIC_SET } from './topics'

export type { MoData, MoDef } from './kit'
export const MOGRAPHS: MoDef[] = [...HEADLINE_SET, ...PEOPLE_SET, ...TOPIC_SET]
const BY_ID = new Map(MOGRAPHS.map((m) => [m.id, m]))
export const moOf = (id: string | undefined) => BY_ID.get(id ?? '')
export const MO_COLORS = ['#CC2A1F', '#025AB2', '#0B2746', '#F2B01E', '#15803D', '#6D28D9', '#0E7490', '#FFFFFF']

/** Paints a design into `r`, `t` seconds after it appeared; it fades away in its last moments. */
export function drawMotion(ctx: Ctx, d: MoData, r: Rect, t: number, dur: number) {
  const def = moOf(d.id)
  if (!def || t < 0 || r.w < 2 || r.h < 2) return
  const s = def.ar ? Math.min(r.w / 600, r.h / (600 * def.ar)) : Math.min(r.w, r.h) / 1080
  const [W, H] = def.ar ? [600, 600 * def.ar] : [r.w / s, r.h / s]
  const out = ease.outCubic(win(t, dur - 0.35, dur))
  if (out >= 1) return
  ctx.save()
  if (!def.ar) {
    ctx.beginPath()
    ctx.rect(r.x, r.y, r.w, r.h)
    ctx.clip()
  }
  ctx.globalAlpha *= 1 - out
  ctx.translate(r.x + (r.w - W * s) / 2, r.y + (r.h - H * s) / 2 + (def.ar ? out * 24 * s : 0))
  ctx.scale(s, s)
  def.draw({ ctx, W, H, t, dur, d, col: d.color, ink: inkOn(d.color), k: Math.abs(ctx.getTransform().a) || s })
  ctx.restore()
}
