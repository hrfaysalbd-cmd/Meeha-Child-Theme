/**
 * r66 — paints one frame of a studio project. The preview and the render both call drawFrame(),
 * so what is seen while editing is what comes out. Everything is drawn in the canvas's own
 * 1080-line size; the caller scales the context for a smaller preview.
 *
 * The news frames, name plates, intros, graphics, stickers and stingers are the ones of the
 * existing editor (lib/videoEdit), placed here as clips on the timeline.
 */
import { DEFAULT_CONFIG, lookFilter, type EditConfig, type TransitionId } from '../lib/videoEdit/config'
import { adClipFrame, type AdClip } from '../lib/videoEdit/adclip'
import { drawTransition as drawMix, type TransitionKind } from '../lib/videoEdit/join'
import { BRAND, FONT_BODY, FONT_DISPLAY, type LogoAsset } from '../lib/videoEdit/assets'
import { drawCaption, drawCornerAd, drawFrameBands, drawLogoBug, drawProgress, drawScene, drawSubtitle, drawWatermark, makeScratch, sfxCues, themeOf, type DrawEnv, type Picture, type SfxKind } from '../lib/videoEdit/draw'
import { drawGraphic, graphicRect } from '../lib/videoEdit/graphics'
import type { HouseInfo } from '../lib/videoEdit/houseads'
import { drawSticker, drawTransition } from '../lib/videoEdit/overlays'
import { clamp, ease, lerp, win, type Ctx } from '../lib/videoEdit/motion'
import { computeLayout, type Layout, type Rect, type SceneId } from '../lib/videoEdit/timeline'
import { drawInfo } from './info'
import { drawMotion, moOf } from './motion'
import { BASIC_SHAPES, canvasOf, clipEnd, isMix, mediaOf, type Clip, type MixId, type Project, type TextProps, type View } from './model'
import { drawCall } from './call/draw'

export interface Kit {
  logo: LogoAsset
  house: HouseInfo
  website: string
  dateText: string
  reporter: string
  scratch: DrawEnv['scratch']
  /** Blurred backgrounds of still pictures, by media id. */
  backs: Map<string, HTMLCanvasElement>
}
export const newKit = (k: Omit<Kit, 'scratch' | 'backs'>): Kit => ({ ...k, scratch: makeScratch(), backs: new Map() })

export interface Pictures {
  /** The picture of a video / image clip at its source second (null while it loads). */
  get(c: Clip, src: number): Picture | null
  missing(mediaId: string): boolean
  /** A picture of the project by its file (an advertiser's banner). */
  still?(mediaId: string): Picture | null
  /** A moving ad, decoded once and shown on a loop. */
  loop?(mediaId: string): AdClip | null
}

export const srcTime = (c: Clip, T: number) => c.in + (T - c.start) * c.speed

/** Clips on screen at T, bottom first. */
export function activeClips(p: Project, T: number): Clip[] {
  const out: Clip[] = []
  for (let i = p.tracks.length - 1; i >= 0; i--) {
    const t = p.tracks[i]
    if (t.kind !== 'visual' || t.hidden) continue
    for (const c of p.clips) if (c.track === t.id && T >= c.start - 1e-6 && T < clipEnd(c) - 1e-6) out.push(c)
  }
  return out
}

export function configFor(p: Project, frame: Clip | undefined, brand?: Clip): EditConfig {
  const f = frame?.frame
  const b = brand?.brand
  const a = brand?.ad
  return {
    ...DEFAULT_CONFIG,
    format: p.canvas,
    quality: '1080',
    frame: f ? { ...DEFAULT_CONFIG.frame, id: f.id, title: f.title, kicker: f.kicker, footer: f.footer, ticker: f.ticker, adText: f.adText, date: f.date, titlePos: f.titlePos, titleScale: f.titleScale, titleFont: f.titleFont, size: f.size, top: f.top, bottom: f.bottom, motion: f.motion, badgeMode: f.badgeMode, badge: f.badge } : DEFAULT_CONFIG.frame,
    logo: { ...DEFAULT_CONFIG.logo, on: b?.kind === 'logo', corner: b?.corner ?? 'tr', size: b?.size ?? 6, plate: b?.plate ?? true, style: b?.anim ?? 'reveal', every: b?.every ?? 12 },
    watermark: { ...DEFAULT_CONFIG.watermark, on: b?.kind === 'watermark', size: b?.size ?? 6, style: b?.style ?? 'hop', every: b?.every ?? 9, opacity: b?.alpha ?? 0.42, site: b?.site ?? true },
    cornerAd: a ? { ...DEFAULT_CONFIG.cornerAd, ...a, on: true, opacity: 1 } : DEFAULT_CONFIG.cornerAd,
  }
}

export function envFor(p: Project, kit: Kit, cfg: EditConfig, L: Layout, title: string, dur: number, more: Partial<DrawEnv> = {}): DrawEnv {
  return {
    cfg,
    L,
    tl: { segments: [], duration: dur, mainStart: 0, mainDuration: dur },
    logo: kit.logo,
    adImage: null,
    title,
    introTitle: title || p.name,
    kicker: cfg.frame.kicker,
    ticker: cfg.frame.ticker.trim() || title,
    dateText: kit.dateText,
    website: kit.website,
    house: kit.house,
    reporter: kit.reporter,
    scratch: kit.scratch,
    ...more,
  }
}

/** Where the news frame leaves room for the picture at T (the whole canvas without one). */
export function videoArea(p: Project, frame: Clip | undefined): Rect {
  const { w, h } = canvasOf(p.canvas)
  return frame ? computeLayout(configFor(p, frame), w, h).video : { x: 0, y: 0, w, h }
}

export const isFull = (c: Clip) => c.x === 0 && c.y === 0 && c.w === 1 && c.h === 1 && c.rot === 0

let ruler: CanvasRenderingContext2D | null = null
const measurer = () => (ruler ??= document.createElement('canvas').getContext('2d')!)

/** The clip's box on the canvas, in canvas pixels (a text's height follows its lines). */
export function boxOf(p: Project, c: Clip, frame?: Clip): Rect {
  const { w: W, h: H } = canvasOf(p.canvas)
  const r = { x: c.x * W, y: c.y * H, w: c.w * W, h: c.h * H }
  if (c.type === 'text' && c.text) r.h = layoutText(measurer(), c.text, r.w, Math.min(W, H)).h
  else if (c.type === 'graphic' && c.graphic) return graphicRect({ ...c.graphic, x: c.x, y: c.y, w: c.w, at: 0, dur: c.dur }, { x: 0, y: 0, w: W, h: H })
  else if ((c.type === 'mograph' || c.type === 'call') && isFull(c) && frame?.frame?.inset) return videoArea(p, frame)
  else if ((c.type === 'video' || c.type === 'image') && isFull(c) && frame?.frame?.inset && below(p, c, frame)) return videoArea(p, frame)
  return r
}
const below = (p: Project, c: Clip, frame: Clip) => p.tracks.findIndex((t) => t.id === c.track) > p.tracks.findIndex((t) => t.id === frame.track)

export function frameAt(p: Project, T: number): Clip | undefined {
  return activeClips(p, T).reverse().find((c) => c.type === 'frame')
}

/** `rest`: a clip just added or chosen while paused is shown settled, not at the empty first moment of its entrance. */
export function drawFrame(ctx: Ctx, p: Project, T: number, pics: Pictures, kit: Kit, rest = '') {
  const { w: W, h: H } = canvasOf(p.canvas)
  const s = Math.min(W, H) / 1080
  ctx.save()
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'
  ctx.filter = 'none'
  ctx.fillStyle = p.bg
  ctx.fillRect(0, 0, W, H)
  const act = activeClips(p, T)
  const frame = [...act].reverse().find((c) => c.type === 'frame')
  for (const c of act) {
    const before = mixingAt(p, c, T)
    ctx.save()
    if (before) drawMixed(ctx, p, before, c, T, pics, kit, frame, W, H, s)
    else drawClip(ctx, p, c, c.id === rest ? settled(c, T) : T, pics, kit, frame, W, H, s)
    ctx.restore()
  }
  for (const c of p.clips) {
    if (c.trans === 'none' || isMix(c.trans) || c.start < 0.05) continue
    const half = c.transDur / 2
    if (T < c.start - half || T >= c.start + half) continue
    const t = p.tracks.find((x) => x.id === c.track)
    if (t?.hidden) continue
    drawTransition(ctx, c.trans as TransitionId, (T - c.start + half) / c.transDur, frame?.frame?.inset ? videoArea(p, frame) : { x: 0, y: 0, w: W, h: H }, s, kit.scratch.box, kit.logo)
  }
  ctx.restore()
}

/** The clip just before `c` in its row, touching it. */
export const clipBefore = (p: Project, c: Clip) => p.clips.find((x) => x.track === c.track && x !== c && Math.abs(clipEnd(x) - c.start) < 0.02)
const mixLen = (c: Clip) => Math.min(c.transDur, c.dur * 0.9)
/** While a crossfade runs, the clip it comes from: that one plays on past its cut (or holds its last picture). */
export function mixingAt(p: Project, c: Clip, T: number): Clip | undefined {
  if (!isMix(c.trans) || c.start < 0.05 || T >= c.start + mixLen(c)) return undefined
  return clipBefore(p, c)
}
/** How much longer than its own length a clip is seen, because the next one melts out of it. */
export function tailOf(p: Project, c: Clip): number {
  const next = p.clips.find((x) => x.track === c.track && x !== c && isMix(x.trans) && x.start > 0.05 && Math.abs(clipEnd(c) - x.start) < 0.02)
  return next ? mixLen(next) : 0
}
const MIX: Record<MixId, TransitionKind> = { 'x-fade': 'crossfade', 'x-blur': 'blur', 'x-zoom': 'zoom', 'x-left': 'slideLeft', 'x-up': 'slideUp', 'x-wipe': 'wipe', 'x-black': 'dipBlack', 'x-white': 'dipWhite', 'x-right': 'slideRight', 'x-down': 'slideDown', 'x-circle': 'circle', 'x-blinds': 'blinds', 'x-diagonal': 'diagonal', 'x-spin': 'spin', 'x-glitch': 'glitch' }
let sides: [HTMLCanvasElement, HTMLCanvasElement] | null = null
function drawMixed(ctx: Ctx, p: Project, a: Clip, b: Clip, T: number, pics: Pictures, kit: Kit, frame: Clip | undefined, W: number, H: number, s: number) {
  sides ??= [document.createElement('canvas'), document.createElement('canvas')]
  const k = ctx.getTransform().a
  ;[a, b].forEach((c, i) => {
    const cv = sides![i]
    const w = Math.max(2, Math.round(W * k))
    const h = Math.max(2, Math.round(H * k))
    if (cv.width !== w || cv.height !== h) {
      cv.width = w
      cv.height = h
    }
    const g = cv.getContext('2d')!
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.clearRect(0, 0, w, h)
    g.setTransform(k, 0, 0, k, 0, 0)
    g.save()
    // the leaving clip is over by its own clock: it stays on without its exit
    drawClip(g, p, i ? c : { ...c, animOut: 'none' }, T, pics, kit, frame, W, H, s)
    g.restore()
  })
  const r = frame?.frame?.inset ? videoArea(p, frame) : { x: 0, y: 0, w: W, h: H }
  ctx.beginPath()
  ctx.rect(r.x, r.y, r.w, r.h)
  ctx.clip()
  drawMix(ctx as CanvasRenderingContext2D, MIX[b.trans as MixId], sides[0], sides[1], (T - b.start) / mixLen(b), W, H)
}

function settled(c: Clip, T: number) {
  if (c.type === 'video' || c.type === 'image' || c.type === 'scene' || c.type === 'call') return T
  const at = c.start + Math.min(c.dur * 0.6, Math.max(1.6, c.animIn === 'none' ? 0 : c.animInDur + 0.4, c.type === 'info' ? 3.2 : c.type === 'mograph' ? 2.4 : 0))
  return Math.min(Math.max(T, at), c.start + c.dur * 0.7)
}

function drawClip(ctx: Ctx, p: Project, c: Clip, T: number, pics: Pictures, kit: Kit, frame: Clip | undefined, W: number, H: number, s: number) {
  const t = T - c.start
  if (c.type === 'frame' && c.frame) {
    const cfg = configFor(p, c)
    const L = computeLayout(cfg, W, H)
    ctx.globalAlpha *= c.opacity
    const banner = c.frame.footer === 'ad-image' && c.frame.adMedia ? (pics.still?.(c.frame.adMedia) ?? null) : null
    drawFrameBands(ctx, envFor(p, kit, cfg, L, c.frame.title, c.dur, { adImage: banner }), t)
    return
  }
  if (c.type === 'scene' && c.scene) {
    const cfg = configFor(p, undefined)
    drawScene(ctx, envFor(p, kit, cfg, computeLayout(cfg, W, H), c.scene.text, c.dur), c.scene.id as SceneId, t, c.dur)
    return
  }
  if (c.type === 'brand') {
    const cfg = configFor(p, frame, c)
    ctx.globalAlpha *= c.opacity
    const env = envFor(p, kit, cfg, computeLayout(cfg, W, H), '', c.dur)
    if (c.brand?.kind === 'watermark') drawWatermark(ctx, env, t + 1.5)
    else drawLogoBug(ctx, env, t + 0.6)
    return
  }
  if (c.type === 'ad' && c.ad) {
    const cfg = configFor(p, frame, c)
    const L = computeLayout(cfg, W, H)
    const loop = c.media ? (pics.loop?.(c.media) ?? null) : null
    ctx.globalAlpha *= c.opacity * (1 - win(T, c.start + c.dur - 0.4, c.start + c.dur))
    ctx.beginPath()
    ctx.rect(0, 0, W, H)
    ctx.clip()
    drawCornerAd(ctx, envFor(p, kit, cfg, L, '', c.dur, { cornerClip: loop, cornerAd: loop ? adClipFrame(loop, 0) : c.media ? (pics.still?.(c.media) ?? null) : null }), t + 1)
    return
  }
  if (c.type === 'progress' && c.progress) {
    const cfg = { ...configFor(p, frame), progress: { on: true, color: c.progress.color } }
    drawProgress(ctx, envFor(p, kit, cfg, computeLayout(cfg, W, H), '', c.dur), t)
    return
  }
  if (c.type === 'subs' && c.subs) {
    const cfg = { ...configFor(p, frame), subtitles: { on: true, style: c.subs.style, size: c.subs.size, shift: 0, items: c.subs.items } }
    drawSubtitle(ctx, envFor(p, kit, cfg, computeLayout(cfg, W, H), '', c.dur), t, 0)
    return
  }
  if (c.type === 'lower' && c.lower) {
    const cfg = configFor(p, frame)
    const L = computeLayout(cfg, W, H)
    ctx.globalAlpha *= c.opacity
    // bigger or smaller from the corner it stands in, so it never leaves the picture
    const v = L.video
    const z = c.lower.scale
    const pos = c.lower.pos
    const ax = pos === 'bc' ? v.x + v.w / 2 : pos[1] === 'r' ? v.x + v.w : v.x
    const ay = pos[0] === 't' ? v.y : v.y + v.h
    ctx.translate(ax, ay)
    ctx.scale(z, z)
    ctx.translate(-ax, -ay)
    drawCaption(ctx, envFor(p, kit, cfg, L, '', c.dur), { text: c.lower.text || ' ', sub: c.lower.sub, style: c.lower.style, pos: c.lower.pos, at: 0, dur: c.dur }, t, c.dur, themeOf(cfg.frame.id)?.accent ?? BRAND.red, 0)
    return
  }

  const r = boxOf(p, c, frame)
  if (c.type === 'blur') {
    drawBlurBox(ctx, c, r, kit, s)
    return
  }
  // graphics, infographics and marker shapes bring their own entrance; the chosen one adds to it
  const a = clamp(t / Math.max(0.05, Math.min(c.animInDur, c.dur / 2)))
  const b = clamp((c.start + c.dur - T) / Math.max(0.05, Math.min(c.animOutDur, c.dur / 2)))
  ctx.globalAlpha *= c.opacity
  enter(ctx, c.animIn, a, r, W, H, s)
  if (b < 1) enter(ctx, c.animOut, b, r, W, H, s)
  if (c.rot) {
    ctx.translate(r.x + r.w / 2, r.y + r.h / 2)
    ctx.rotate((c.rot * Math.PI) / 180)
    ctx.translate(-r.x - r.w / 2, -r.y - r.h / 2)
  }
  if (c.type === 'video' || c.type === 'image') drawMedia(ctx, p, c, T, r, pics, kit, s)
  else if (c.type === 'text' && c.text) drawText(ctx, c.text, r, Math.min(W, H), c.animIn, c.animInDur, t)
  else if (c.type === 'shape' && c.shape) drawShape(ctx, c, r, W, H, t, s)
  else if (c.type === 'graphic' && c.graphic) drawGraphic(ctx, { ...c.graphic, x: c.x, y: c.y, w: c.w, at: 0, dur: c.dur }, { x: 0, y: 0, w: W, h: H }, t)
  else if (c.type === 'mograph' && c.mo) drawMotion(ctx, c.mo, r, t, c.dur)
  else if (c.type === 'info') drawInfo(ctx, c, r, t)
  else if (c.type === 'call' && c.call) {
    const m = mediaOf(p, c)
    // everything is in place from the first frame, which is also what a feed shows as the cover
    drawCall(ctx, r, { c: c.call, talk: m?.talk, T: srcTime(c, T), t: t + 3, dur: c.dur, total: m?.duration ?? c.dur, photo: (id) => pics.still?.(id) ?? null })
  }
}

/** An entrance at `k` (0 = not there, 1 = in place); an exit is the same thing run backwards. */
function enter(ctx: Ctx, id: Clip['animIn'], k: number, r: Rect, W: number, H: number, s: number) {
  if (id === 'none' || id === 'type' || id === 'words' || k >= 1) return
  const e = ease.outCubic(k)
  const cx = r.x + r.w / 2
  const cy = r.y + r.h / 2
  const scale = (z: number) => {
    ctx.translate(cx, cy)
    ctx.scale(z, z)
    ctx.translate(-cx, -cy)
  }
  switch (id) {
    case 'fade':
      ctx.globalAlpha *= k
      break
    case 'left':
      ctx.translate(-(r.x + r.w) * (1 - e), 0)
      break
    case 'right':
      ctx.translate((W - r.x) * (1 - e), 0)
      break
    case 'up':
      ctx.globalAlpha *= Math.min(1, k * 2)
      ctx.translate(0, Math.min(H - r.y, H * 0.25) * (1 - e))
      break
    case 'down':
      ctx.globalAlpha *= Math.min(1, k * 2)
      ctx.translate(0, -Math.min(r.y + r.h, H * 0.25) * (1 - e))
      break
    case 'zoom':
      ctx.globalAlpha *= Math.min(1, k * 1.6)
      scale(0.6 + 0.4 * e)
      break
    case 'pop':
      ctx.globalAlpha *= Math.min(1, k * 3)
      scale(Math.max(0.001, ease.outBack(k)))
      break
    case 'wipe':
      ctx.beginPath()
      ctx.rect(r.x - 60 * s, r.y - 60 * s, (r.w + 120 * s) * e, r.h + 120 * s)
      ctx.clip()
      break
    case 'blur':
      ctx.globalAlpha *= k
      ctx.filter = `blur(${((1 - e) * 24 * s * ctx.getTransform().a).toFixed(1)}px)`
      break
  }
}

// ---- pictures and videos ----

const soft = (t: number) => 0.5 - Math.cos(Math.PI * clamp(t)) / 2

/** The camera's stops for "অংশ ধরে দেখানো": the whole picture, each part, the whole again. */
function partsView(parts: View[], k: number): View {
  const whole: View = { x: 0.5, y: 0.5, z: 1 }
  const stops = parts.length ? [whole, ...parts, whole] : [whole, { x: 0.5, y: 0.5, z: 1.15 }]
  // short holds on the whole picture, longer ones on the parts
  const weight = stops.map((_, i) => (i === 0 || i === stops.length - 1 ? 0.6 : 1))
  const sum = weight.reduce((a, b) => a + b, 0)
  let at = 0
  for (let i = 0; i < stops.length; i++) {
    const len = weight[i] / sum
    if (k <= at + len || i === stops.length - 1) {
      const q = clamp((k - at) / len)
      const next = stops[i + 1]
      if (!next || q < 0.55) return stops[i]
      const e = ease.inOutCubic((q - 0.55) / 0.45)
      return { x: lerp(stops[i].x, next.x, e), y: lerp(stops[i].y, next.y, e), z: lerp(stops[i].z, next.z, e) }
    }
    at += len
  }
  return whole
}

/** Where the whole picture lands so that `v` is in the middle of `r` (never showing an edge it does not have to). */
export function viewRect(pw: number, ph: number, r: Rect, fit: 'cover' | 'contain', v: View): Rect {
  const k = (fit === 'cover' ? Math.max(r.w / pw, r.h / ph) : Math.min(r.w / pw, r.h / ph)) * v.z
  const w = pw * k
  const h = ph * k
  const place = (size: number, room: number, at: number, from: number) => (size <= room + 0.5 ? from + (room - size) / 2 : from + clamp(room / 2 - at * size, room - size, 0))
  return { x: place(w, r.w, v.x, r.x), y: place(h, r.h, v.y, r.y), w, h }
}

const mix = (a: Rect, b: Rect, k: number): Rect => ({ x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), w: lerp(a.w, b.w, k), h: lerp(a.h, b.h, k) })

/** How far through its movement a clip is at T. */
export const motionAt = (c: Clip, T: number) => lerp(c.span[0], c.span[1], clamp((T - c.start) / c.dur))

/** The picture's rectangle at `k` (0..1 through the movement). */
export function pictureRect(c: Clip, pw: number, ph: number, r: Rect, k: number): Rect {
  const same = Math.abs(pw / ph - r.w / r.h) < 0.012
  const fit = same || c.fit === 'cover' ? 'cover' : 'contain'
  const at = (f: 'cover' | 'contain', x: number, y: number, z: number) => viewRect(pw, ph, r, f, { x, y, z: z * c.zoom })
  const px = 0.5 + c.panX / 2
  const py = 0.5 + c.panY / 2
  const e = soft(k)
  const d = movedRect(c, pw, ph, r, k, fit, at, px, py, e)
  if (c.motion === 'custom' || c.motion === 'parts') return d
  // where the picture is smaller than its box there is nothing to slide behind the edge: it moves inside the box instead
  return { ...d, x: d.x + (Math.max(0, r.w - d.w) / 2) * c.panX, y: d.y + (Math.max(0, r.h - d.h) / 2) * c.panY }
}

function movedRect(c: Clip, pw: number, ph: number, r: Rect, k: number, fit: 'cover' | 'contain', at: (f: 'cover' | 'contain', x: number, y: number, z: number) => Rect, px: number, py: number, e: number): Rect {
  switch (c.motion) {
    case 'whole':
      // "কেটে ভরাট" was chosen: it fills the box and moves only a little
      return c.fit === 'cover' ? at('cover', px, py, 1 + 0.06 * e) : at('contain', px, py, lerp(0.88, 1, e))
    case 'whole-out':
      return c.fit === 'cover' ? at('cover', px, py, 1.06 - 0.06 * e) : at('contain', px, py, lerp(1, 0.88, e))
    case 'float': {
      const d = c.fit === 'cover' ? at('cover', px, py, 1.06) : at('contain', px, py, 0.92)
      const room = Math.min(Math.abs(r.w - d.w) / 2, r.w * 0.04)
      return { ...d, x: d.x + lerp(-room, room, e), y: d.y + Math.sin(k * Math.PI) * Math.min(Math.abs(r.h - d.h) / 2, r.h * 0.02) }
    }
    case 'zoom-in':
      return at(fit, px, py, 1 + 0.18 * e)
    case 'zoom-out':
      return at(fit, px, py, 1.18 - 0.18 * e)
    case 'drift':
      return mix(at(fit, 0.36, 0.4, 1.08), at(fit, 0.64, 0.6, 1.22), e)
    case 'pan-left':
    case 'pan-right':
    case 'pan-up':
    case 'pan-down': {
      const across = c.motion === 'pan-left' || c.motion === 'pan-right'
      const cover = viewRect(pw, ph, r, 'cover', { x: 0.5, y: 0.5, z: 1 })
      const slack = across ? cover.w / r.w : cover.h / r.h
      const z = slack < 1.12 ? 1.16 : 1
      const a = across ? at('cover', 0, py, z) : at('cover', px, 0, z)
      const b = across ? at('cover', 1, py, z) : at('cover', px, 1, z)
      return c.motion === 'pan-left' || c.motion === 'pan-up' ? mix(a, b, e) : mix(b, a, e)
    }
    case 'custom': {
      // zoom evenly to the eye: the size changes by the same share every moment
      const z = c.from.z * Math.pow(c.to.z / c.from.z, e)
      const q = Math.abs(c.to.z - c.from.z) < 0.01 ? e : (z - c.from.z) / (c.to.z - c.from.z)
      return mix(viewRect(pw, ph, r, fit, c.from), viewRect(pw, ph, r, fit, c.to), q)
    }
    case 'parts':
      return viewRect(pw, ph, r, fit, partsView(c.parts, k))
    case 'tiles':
      return at(fit, px, py, 1 + 0.08 * e)
    default:
      return at(fit, px, py, 1)
  }
}

function blurredBack(kit: Kit, c: Clip, pic: Picture, r: Rect): HTMLCanvasElement {
  const still = c.type === 'image'
  const bw = 96
  const bh = Math.max(8, Math.round((bw * r.h) / r.w))
  const key = still ? `${c.media}:${bh}` : 'video'
  let cv = kit.backs.get(key)
  if (cv && still) return cv
  if (!cv) {
    cv = document.createElement('canvas')
    kit.backs.set(key, cv)
  }
  if (cv.width !== bw || cv.height !== bh) {
    cv.width = bw
    cv.height = bh
  }
  const g = cv.getContext('2d')!
  const d = viewRect(pic.w, pic.h, { x: -6, y: -6, w: bw + 12, h: bh + 12 }, 'cover', { x: 0.5, y: 0.5, z: 1 })
  g.filter = 'blur(4px)'
  g.drawImage(pic.src, d.x, d.y, d.w, d.h)
  g.filter = 'none'
  g.fillStyle = 'rgba(0,0,0,0.36)'
  g.fillRect(0, 0, bw, bh)
  return cv
}

/** Footage filmed sideways, stood up. */
function turned(pic: Picture, c: Clip, kit: Kit): Picture {
  const side = c.turn !== 180
  const [w, h] = side ? [pic.h, pic.w] : [pic.w, pic.h]
  const key = `turn:${c.type === 'image' ? c.media : c.id}:${c.turn}`
  let cv = kit.backs.get(key)
  if (cv && c.type === 'image') return { src: cv, w: cv.width, h: cv.height }
  if (!cv) {
    cv = document.createElement('canvas')
    kit.backs.set(key, cv)
  }
  if (cv.width !== w || cv.height !== h) {
    cv.width = w
    cv.height = h
  }
  const g = cv.getContext('2d')!
  g.setTransform(1, 0, 0, 1, w / 2, h / 2)
  g.rotate((c.turn * Math.PI) / 180)
  g.drawImage(pic.src, -pic.w / 2, -pic.h / 2, pic.w, pic.h)
  return { src: cv, w, h }
}

/** Where the subject is at source second `src`, gliding between the measured points. */
function followAt(f: NonNullable<Clip['follow']>, src: number, flip: boolean) {
  const q = clamp(src / f.step, 0, f.xs.length - 1)
  const i = Math.floor(q)
  const at = (v: number[]) => lerp(v[i] ?? 0.5, v[i + 1] ?? v[i] ?? 0.5, q - i)
  return { x: flip ? 1 - at(f.xs) : at(f.xs), y: at(f.ys) }
}

function drawMedia(ctx: Ctx, p: Project, c: Clip, T: number, r: Rect, pics: Pictures, kit: Kit, s: number) {
  const m = mediaOf(p, c)
  const rad = c.radius * Math.min(r.w, r.h)
  const path = (g: number) => {
    ctx.beginPath()
    ctx.roundRect(r.x - g, r.y - g, r.w + g * 2, r.h + g * 2, rad ? rad + g : 0)
  }
  if (!m || pics.missing(m.id)) {
    path(0)
    ctx.clip()
    drawMissing(ctx, r, m?.name ?? '', s)
    return
  }
  const raw = pics.get(c, srcTime(c, T))
  const pic = raw && c.turn ? turned(raw, c, kit) : raw
  if (!pic) {
    if (isFull(c)) return
    path(0)
    ctx.fillStyle = '#111c2b'
    ctx.fill()
    return
  }
  const bd = c.border * 1080 * s
  if (c.shadow || bd > 0) {
    ctx.save()
    if (c.shadow) {
      const k = ctx.getTransform().a
      ctx.shadowColor = 'rgba(0,0,0,0.55)'
      ctx.shadowBlur = 34 * s * k
      ctx.shadowOffsetY = 10 * s * k
    }
    path(bd)
    ctx.fillStyle = bd > 0 ? c.borderColor : '#000'
    // a transparent logo must not get a black plate behind it
    if (bd > 0 || c.fit !== 'contain') ctx.fill()
    ctx.restore()
  }
  path(0)
  ctx.clip()
  const k = motionAt(c, T)
  const d = c.follow && c.motion === 'still' && c.fit === 'cover' && !c.turn ? viewRect(pic.w, pic.h, r, 'cover', { ...followAt(c.follow, srcTime(c, T), c.flip), z: c.zoom }) : pictureRect(c, pic.w, pic.h, r, k)
  const fills = d.x <= r.x + 0.5 && d.y <= r.y + 0.5 && d.x + d.w >= r.x + r.w - 0.5 && d.y + d.h >= r.y + r.h - 0.5
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  if (!fills && c.fit === 'blur') ctx.drawImage(blurredBack(kit, c, pic, r), r.x, r.y, r.w, r.h)
  if (!fills && c.fit === 'blur' && c.motion !== 'still' && !/\.(png|webp|gif)$/i.test(m.name)) {
    // the whole picture stands out from its own blurred back
    ctx.save()
    ctx.shadowColor = 'rgba(0,0,0,0.5)'
    ctx.shadowBlur = 40 * s * ctx.getTransform().a
    ctx.fillStyle = '#000'
    ctx.fillRect(d.x, d.y, d.w, d.h)
    ctx.restore()
  }
  const f = lookFilter({ ...DEFAULT_CONFIG.look, ...c.look })
  if (f) ctx.filter = ctx.filter && ctx.filter !== 'none' ? `${ctx.filter} ${f}` : f
  if (c.flip) {
    ctx.translate(r.x * 2 + r.w, 0)
    ctx.scale(-1, 1)
  }
  if (c.motion === 'tiles' && c.span[0] === 0) {
    const cols = r.w >= r.h ? 4 : 3
    const rows = r.w >= r.h ? 3 : 4
    const span = Math.min(3, c.dur * 0.5)
    const t = T - c.start
    for (let i = 0; i < cols * rows; i++) {
      const cx = i % cols
      const cy = Math.floor(i / cols)
      const at = ((cx + cy) / (cols + rows - 2)) * (span - 0.5)
      const q = ease.outCubic(win(t, at, at + 0.5))
      if (q <= 0) continue
      const tw = r.w / cols
      const th = r.h / rows
      const x = r.x + cx * tw
      const y = r.y + cy * th
      ctx.save()
      ctx.globalAlpha *= q
      ctx.beginPath()
      // a hair over the edge, so finished tiles show no seams
      const o = q >= 1 ? 0.6 : 0
      ctx.rect(x + (tw * (1 - q)) / 2 - o, y + (th * (1 - q)) / 2 - o, tw * q + o * 2, th * q + o * 2)
      ctx.clip()
      ctx.drawImage(pic.src, d.x, d.y, d.w, d.h)
      ctx.restore()
    }
  } else ctx.drawImage(pic.src, d.x, d.y, d.w, d.h)
  ctx.filter = 'none'
  drawLight(ctx, c, r, d)
}

/** Warmth, brought-out shadows and dark corners, over the picture alone. */
function drawLight(ctx: Ctx, c: Clip, r: Rect, d: Rect) {
  const { warmth, lift, vignette } = c.look
  if (!warmth && !lift && !vignette) return
  const x = Math.max(r.x, d.x)
  const y = Math.max(r.y, d.y)
  const w = Math.min(r.x + r.w, d.x + d.w) - x
  const h = Math.min(r.y + r.h, d.y + d.h) - y
  if (w <= 0 || h <= 0) return
  const a = ctx.globalAlpha
  ctx.globalCompositeOperation = 'soft-light'
  if (lift) {
    ctx.globalAlpha = a * lift * 0.75
    ctx.fillStyle = '#FFFFFF'
    ctx.fillRect(x, y, w, h)
  }
  if (warmth) {
    ctx.globalAlpha = a * Math.abs(warmth) * 0.6
    ctx.fillStyle = warmth > 0 ? '#FF9A2E' : '#2E8BFF'
    ctx.fillRect(x, y, w, h)
  }
  ctx.globalCompositeOperation = 'source-over'
  if (vignette) {
    ctx.globalAlpha = a * vignette * 0.85
    const g = ctx.createRadialGradient(x + w / 2, y + h / 2, Math.min(w, h) * 0.32, x + w / 2, y + h / 2, Math.hypot(w, h) / 2)
    g.addColorStop(0, 'rgba(0,0,0,0)')
    g.addColorStop(1, 'rgba(0,0,0,1)')
    ctx.fillStyle = g
    ctx.fillRect(x, y, w, h)
  }
  ctx.globalAlpha = a
}

function drawMissing(ctx: Ctx, r: Rect, name: string, s: number) {
  ctx.fillStyle = '#3A0D12'
  ctx.fillRect(r.x, r.y, r.w, r.h)
  ctx.fillStyle = 'rgba(255,255,255,0.05)'
  const step = 60 * s
  for (let x = r.x - r.h; x < r.x + r.w; x += step * 2) {
    ctx.beginPath()
    ctx.moveTo(x, r.y + r.h)
    ctx.lineTo(x + r.h, r.y)
    ctx.lineTo(x + r.h + step, r.y)
    ctx.lineTo(x + step, r.y + r.h)
    ctx.fill()
  }
  const px = Math.min(44 * s, r.w * 0.06)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#FFD7D7'
  ctx.font = `700 ${px}px ${FONT_BODY}`
  ctx.fillText('ফাইল পাওয়া যাচ্ছে না', r.x + r.w / 2, r.y + r.h / 2 - px * 0.7)
  ctx.font = `500 ${px * 0.7}px ${FONT_BODY}`
  ctx.fillText(name, r.x + r.w / 2, r.y + r.h / 2 + px * 0.7, r.w * 0.9)
}

/** Hides a face or a number plate: the part under the box, blurred or in blocks. */
function drawBlurBox(ctx: Ctx, c: Clip, r: Rect, kit: Kit, s: number) {
  const m = ctx.getTransform()
  const cv = ctx.canvas as HTMLCanvasElement
  const x0 = clamp(m.a * r.x + m.e, 0, cv.width)
  const y0 = clamp(m.d * r.y + m.f, 0, cv.height)
  const sw = clamp(m.a * (r.x + r.w) + m.e, 0, cv.width) - x0
  const sh = clamp(m.d * (r.y + r.h) + m.f, 0, cv.height) - y0
  if (sw < 2 || sh < 2) return
  const cell = (c.blur?.mode === 'pixel' ? 30 : 14) * s
  const b = kit.scratch.box as HTMLCanvasElement
  b.width = Math.max(3, Math.min(160, Math.round(r.w / cell)))
  b.height = Math.max(3, Math.min(160, Math.round(r.h / cell)))
  const g = b.getContext('2d')!
  g.filter = c.blur?.mode === 'pixel' ? 'none' : 'blur(1.4px)'
  g.drawImage(cv, x0, y0, sw, sh, 0, 0, b.width, b.height)
  g.filter = 'none'
  ctx.beginPath()
  ctx.roundRect(r.x, r.y, r.w, r.h, c.blur?.mode === 'pixel' ? 0 : Math.min(r.w, r.h) * 0.2)
  ctx.clip()
  ctx.imageSmoothingEnabled = c.blur?.mode !== 'pixel'
  ctx.drawImage(b, (x0 - m.e) / m.a, (y0 - m.f) / m.d, sw / m.a, sh / m.d)
}

// ---- text ----

interface Word {
  text: string
  hot: boolean
  w: number
  x: number
}
interface TextLayout {
  lines: { words: Word[]; w: number }[]
  px: number
  lh: number
  padX: number
  padY: number
  h: number
}

const fontOf = (t: TextProps, px: number) => (t.font === 'display' ? `${t.bold ? 800 : 700} ${px}px ${FONT_DISPLAY}` : `${t.bold ? 700 : 500} ${px}px ${FONT_BODY}`)
const layouts = new Map<string, TextLayout>()
/** Measured before the fonts were there: measure again. */
export const forgetTextLayouts = () => layouts.clear()

/** Words marked **like this** take the accent colour. */
export function layoutText(ctx: Ctx, t: TextProps, boxW: number, short: number): TextLayout {
  const px = t.size * short
  const key = `${t.text}|${t.font}|${t.bold}|${px.toFixed(2)}|${boxW.toFixed(1)}|${t.lineH}|${t.bgOn}`
  const hit = layouts.get(key)
  if (hit) return hit
  const padX = t.bgOn ? px * 0.5 : px * 0.08
  const padY = t.bgOn ? px * 0.28 : px * 0.04
  const max = Math.max(px, boxW - padX * 2)
  ctx.save()
  ctx.font = fontOf(t, px)
  const space = ctx.measureText(' ').width
  const lines: TextLayout['lines'] = []
  let hot = false
  for (const para of (t.text || ' ').split('\n')) {
    let words: Word[] = []
    let w = 0
    for (const raw of para.split(/\s+/)) {
      const open = raw.startsWith('**')
      const close = raw.length > 2 && raw.endsWith('**')
      if (open) hot = true
      const text = raw.replace(/\*\*/g, '')
      const word = { text, hot, w: ctx.measureText(text).width, x: 0 }
      if (close) hot = false
      if (!text) continue
      if (words.length && w + space + word.w > max) {
        lines.push({ words, w })
        words = []
        w = 0
      }
      word.x = words.length ? w + space : 0
      w = word.x + word.w
      words.push(word)
    }
    hot = false
    lines.push({ words, w })
  }
  ctx.restore()
  const lh = px * t.lineH
  const out = { lines, px, lh, padX, padY, h: lines.length * lh + padY * 2 }
  if (layouts.size > 300) layouts.clear()
  layouts.set(key, out)
  return out
}

const graphemes = typeof Intl !== 'undefined' && 'Segmenter' in Intl ? new Intl.Segmenter('bn', { granularity: 'grapheme' }) : null
const letters = (s: string) => (graphemes ? [...graphemes.segment(s)].map((x) => x.segment) : [...s])

function drawText(ctx: Ctx, t: TextProps, r: Rect, short: number, anim: Clip['animIn'], animDur: number, local: number) {
  const L = layoutText(ctx, t, r.w, short)
  const lineX = (w: number) => (t.align === 'left' ? r.x + L.padX : t.align === 'right' ? r.x + r.w - L.padX - w : r.x + (r.w - w) / 2)
  if (t.bgOn) {
    ctx.fillStyle = t.bg
    if (t.bgPerLine) {
      L.lines.forEach((l, i) => {
        if (!l.words.length) return
        ctx.beginPath()
        ctx.roundRect(lineX(l.w) - L.px * 0.35, r.y + L.padY + i * L.lh + L.lh * 0.03, l.w + L.px * 0.7, L.lh * 0.94, t.radius * L.px * 0.5)
        ctx.fill()
      })
    } else {
      const w = Math.max(...L.lines.map((l) => l.w)) + L.padX * 2
      const x = t.align === 'left' ? r.x : t.align === 'right' ? r.x + r.w - w : r.x + (r.w - w) / 2
      ctx.beginPath()
      ctx.roundRect(x, r.y, w, L.h, t.radius * L.px)
      ctx.fill()
    }
  }
  ctx.font = fontOf(t, L.px)
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.lineJoin = 'round'
  const total = L.lines.reduce((n, l) => n + l.words.length, 0)
  const count = anim === 'type' ? L.lines.reduce((n, l) => n + l.words.reduce((m, w) => m + letters(w.text).length + 1, 0), 0) : 0
  let shown = anim === 'type' ? Math.floor(count * clamp(local / animDur)) : Infinity
  let n = 0
  const k = ctx.getTransform().a
  L.lines.forEach((l, i) => {
    const x0 = lineX(l.w)
    const y = r.y + L.padY + (i + 0.5) * L.lh + L.px * 0.05
    for (const w of l.words) {
      let text = w.text
      let dy = 0
      ctx.save()
      if (anim === 'words') {
        const at = (n / Math.max(1, total)) * animDur
        const q = win(local, at, at + 0.35)
        ctx.globalAlpha *= q
        dy = (1 - ease.outCubic(q)) * L.px * 0.5
      } else if (anim === 'type') {
        const g = letters(text)
        text = shown >= g.length ? text : g.slice(0, Math.max(0, shown)).join('')
        shown -= g.length + 1
      }
      n++
      if (t.strokeW > 0) {
        ctx.strokeStyle = t.stroke
        ctx.lineWidth = t.strokeW * L.px * 2
        ctx.strokeText(text, x0 + w.x, y + dy)
      }
      if (t.shadow && !t.bgOn) {
        ctx.shadowColor = 'rgba(0,0,0,0.6)'
        ctx.shadowBlur = L.px * 0.14 * k
        ctx.shadowOffsetY = L.px * 0.04 * k
      }
      ctx.fillStyle = w.hot ? t.accent : t.color
      ctx.fillText(text, x0 + w.x, y + dy)
      ctx.restore()
    }
  })
}

// ---- shapes ----

function drawShape(ctx: Ctx, c: Clip, r: Rect, W: number, H: number, t: number, s: number) {
  const sh = c.shape!
  if (!BASIC_SHAPES.some((b) => b.id === sh.kind)) {
    const st = { kind: sh.kind as Parameters<typeof drawSticker>[1]['kind'], x: r.x / W, y: r.y / H, w: r.w / W, h: r.h / H, angle: sh.angle, color: sh.color, label: sh.label, at: 0, dur: c.dur }
    drawSticker(ctx, st, { x: 0, y: 0, w: W, h: H }, { x: -W, y: -H, w: W * 3, h: H * 3 }, t, c.dur, s)
    return
  }
  ctx.fillStyle = sh.color
  ctx.strokeStyle = sh.color
  ctx.lineWidth = 8 * s
  if (sh.kind === 'gradient') {
    // darkens towards the bottom, so white words stay readable on any picture
    const g = ctx.createLinearGradient(0, r.y, 0, r.y + r.h)
    g.addColorStop(0, `${sh.color}00`)
    g.addColorStop(0.55, `${sh.color}B0`)
    g.addColorStop(1, `${sh.color}F2`)
    ctx.fillStyle = g
    ctx.fillRect(r.x, r.y, r.w, r.h)
    return
  }
  ctx.beginPath()
  if (sh.kind === 'rect') ctx.roundRect(r.x, r.y, r.w, r.h, c.radius * Math.min(r.w, r.h))
  else if (sh.kind === 'ellipse') ctx.ellipse(r.x + r.w / 2, r.y + r.h / 2, r.w / 2, r.h / 2, 0, 0, Math.PI * 2)
  else if (sh.kind === 'triangle') {
    ctx.moveTo(r.x + r.w / 2, r.y)
    ctx.lineTo(r.x + r.w, r.y + r.h)
    ctx.lineTo(r.x, r.y + r.h)
    ctx.closePath()
  } else {
    ctx.rect(r.x, r.y, r.w * ease.outCubic(win(t, 0, 0.5)), r.h)
    ctx.fill()
    return
  }
  if (sh.filled) ctx.fill()
  else ctx.stroke()
}

// ---- the sounds that come with scenes and transitions ----

export function autoCues(p: Project): { t: number; kind: SfxKind; gain: number }[] {
  const out: { t: number; kind: SfxKind; gain: number }[] = []
  for (const c of p.clips) {
    const tr = p.tracks.find((t) => t.id === c.track)
    if (!tr || tr.hidden || tr.muted) continue
    if (c.type === 'scene' && c.scene?.sfx) {
      const seg = { kind: 'intro' as const, t0: c.start, dur: c.dur, clipStart: 0, mainOffset: 0, rate: 1, scene: c.scene.id as SceneId }
      out.push(...sfxCues({ segments: [seg], duration: c.dur, mainStart: 0, mainDuration: 0 }, DEFAULT_CONFIG).filter((x) => x.t < clipEnd(c)))
    }
    const cue = c.type === 'mograph' && c.mo?.sound ? moOf(c.mo.id)?.sfx : undefined
    if (cue) out.push({ t: c.start + 0.02, kind: cue, gain: 0.45 })
    if (c.trans !== 'none' && (!isMix(c.trans) || ['x-zoom', 'x-left', 'x-up', 'x-right', 'x-down', 'x-diagonal', 'x-spin'].includes(c.trans)) && c.start > 0.05) out.push({ t: Math.max(0, c.start - c.transDur / 2), kind: 'whoosh-fast', gain: 0.35 })
  }
  return out
}
