/**
 * Round 21 — the video editor's compositor and motion graphics.
 *
 * drawOutputFrame() paints ONE output frame for output time T: the video
 * (fitted into its box), the animated news frame around it (header band
 * with badge/kicker/title/date, footer band with ticker / ad / branding),
 * the animated corner logo, name lower-thirds, and the full-screen drawn
 * scenes (intros, outro, ad-break cards). It is a pure function of
 * (settings, time, current video picture), so the live preview and the
 * MP4 export produce identical pictures.
 *
 * All sizes are in units of `s` (1 at a 1080-pixel shorter side), so every
 * design scales to 720p/1080p and to any aspect ratio.
 */
import { FRAMES, lookFilter, reframeAt, type BlurBox, type Caption, type EditConfig, type FrameId, type TransitionId } from './config'
import { drawGraphicsAt } from './graphics'
import { drawFreezeOverlay, drawSticker, drawTransition, transitionAt, transitionTimes } from './overlays'
import { BRAND, FONT_BODY, FONT_DISPLAY, type LogoAsset } from './assets'
import type { SfxId } from './sfxlib'
import { EMPTY_HOUSE, drawHouseAd, netIcon, type HouseAdId, type HouseInfo } from './houseads'
import { HEADER_ART, clamp, ease, fillRoundRect, fitText, lerp, rnd, win, type Ctx } from './motion'
import { PACK_SCENE_SFX, PACK_THEMES, drawLowerThird, drawPackScene, isLowerThird, packSettledAt } from './pack'
import { adClipFrame, type AdClip } from './adclip'
import { pipActive, segSource, segSourceEnd, titleGrow, type Layout, type Rect, type SceneId, type Segment, type Timeline } from './timeline'

export interface Picture {
  src: CanvasImageSource
  w: number
  h: number
}

export interface DrawEnv {
  cfg: EditConfig
  /** r49.2 — the corner ad's moving clip (video / animated GIF-WebP), looped. */
  cornerClip?: AdClip | null
  L: Layout
  tl: Timeline
  logo: LogoAsset
  adImage: Picture | null
  /** r49: the client's corner ad (beside / opposite the logo). */
  cornerAd?: Picture | null
  /** Header title (custom text, else the post title). */
  title: string
  /** Intro title (custom intro text, else the header title). */
  introTitle: string
  kicker: string
  ticker: string
  dateText: string
  website: string
  /** Round 26: what the Meeha house ads print (social links, campus). */
  house?: HouseInfo
  /** Round 26: the reporter's name (credits outro). */
  reporter?: string
  scratch: { blur: HTMLCanvasElement | OffscreenCanvas; shine: HTMLCanvasElement | OffscreenCanvas; box: HTMLCanvasElement | OffscreenCanvas }
}

export function makeScratch() {
  const mk = () => (typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(8, 8) : Object.assign(document.createElement('canvas'), { width: 8, height: 8 }))
  return { blur: mk(), shine: mk(), box: mk() }
}

const bodyFont = (w: number, px: number) => `${w} ${px}px ${FONT_BODY}`
const dispFont = (w: number, px: number) => `${w} ${px}px ${FONT_DISPLAY}`

// ---------------------------------------------------------------------------
// Video fitting
// ---------------------------------------------------------------------------

export function coverRect(pw: number, ph: number, r: Rect): Rect {
  const k = Math.max(r.w / pw, r.h / ph)
  const w = pw * k
  const h = ph * k
  return { x: r.x + (r.w - w) / 2, y: r.y + (r.h - h) / 2, w, h }
}

function containRect(pw: number, ph: number, r: Rect): Rect {
  const k = Math.min(r.w / pw, r.h / ph)
  const w = pw * k
  const h = ph * k
  return { x: r.x + (r.w - w) / 2, y: r.y + (r.h - h) / 2, w, h }
}

type Rot = 0 | 90 | 180 | 270

/** Draws `pic` turned by `rot` (and mirrored) so that its turned bounds fill `d`. */
function drawRotated(ctx: Ctx, pic: Picture, d: Rect, rot: Rot = 0, flip = false) {
  if (!rot && !flip) {
    ctx.drawImage(pic.src, d.x, d.y, d.w, d.h)
    return
  }
  const turned = rot === 90 || rot === 270
  ctx.save()
  ctx.translate(d.x + d.w / 2, d.y + d.h / 2)
  if (flip) ctx.scale(-1, 1)
  ctx.rotate((rot * Math.PI) / 180)
  const w = turned ? d.h : d.w
  const h = turned ? d.w : d.h
  ctx.drawImage(pic.src, -w / 2, -h / 2, w, h)
  ctx.restore()
}

/** Soft, darkened, blown-up copy of the picture — cheap (drawn tiny, then upscaled). */
function drawBlurFill(ctx: Ctx, env: DrawEnv, pic: Picture, r: Rect, rot: Rot = 0, flip = false) {
  const c = env.scratch.blur
  const bw = 72
  const bh = Math.max(8, Math.round((bw * r.h) / r.w))
  if (c.width !== bw || c.height !== bh) {
    c.width = bw
    c.height = bh
  }
  const b = c.getContext('2d') as Ctx
  b.filter = 'blur(3px)'
  const turned = rot === 90 || rot === 270
  const cr = coverRect(turned ? pic.h : pic.w, turned ? pic.w : pic.h, { x: -6, y: -6, w: bw + 12, h: bh + 12 })
  drawRotated(b, pic, cr, rot, flip)
  b.filter = 'none'
  ctx.save()
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(c as CanvasImageSource, r.x, r.y, r.w, r.h)
  ctx.fillStyle = 'rgba(0,0,0,0.38)'
  ctx.fillRect(r.x, r.y, r.w, r.h)
  ctx.restore()
}

export function drawPicture(ctx: Ctx, env: DrawEnv, pic: Picture | null, r: Rect, fit: EditConfig['fit']) {
  ctx.save()
  ctx.beginPath()
  ctx.rect(r.x, r.y, r.w, r.h)
  ctx.clip()
  ctx.fillStyle = '#000'
  ctx.fillRect(r.x, r.y, r.w, r.h)
  if (pic && pic.w > 0 && pic.h > 0) {
    const same = Math.abs(pic.w / pic.h - r.w / r.h) < 0.012
    if (same || fit === 'cover') {
      const d = coverRect(pic.w, pic.h, r)
      ctx.drawImage(pic.src, d.x, d.y, d.w, d.h)
    } else {
      if (fit === 'blur') drawBlurFill(ctx, env, pic, r)
      const d = containRect(pic.w, pic.h, r)
      ctx.drawImage(pic.src, d.x, d.y, d.w, d.h)
    }
  }
  ctx.restore()
}

/**
 * Where the main picture lands inside `r`: turned, fitted, then zoomed /
 * panned. With smart reframe on (and the picture cropped), the crop
 * follows the tracked centre of interest at source second `src`.
 */
export function mainPictureRect(cfg: EditConfig, pw0: number, ph0: number, r: Rect, src?: number): Rect {
  const turned = cfg.look.rotate === 90 || cfg.look.rotate === 270
  const pw = turned ? ph0 : pw0
  const ph = turned ? pw0 : ph0
  const same = Math.abs(pw / ph - r.w / r.h) < 0.012
  const base = same || cfg.fit === 'cover' ? coverRect(pw, ph, r) : containRect(pw, ph, r)
  const focus = src !== undefined && cfg.fit === 'cover' && !turned ? reframeAt(cfg.reframe, src) : null
  if (focus) {
    const fx = cfg.look.flip ? 1 - focus.x : focus.x
    base.x = clamp(r.x + r.w / 2 - fx * base.w, r.x + r.w - base.w, r.x)
    base.y = clamp(r.y + r.h / 2 - focus.y * base.h, r.y + r.h - base.h, r.y)
  }
  const z = cfg.look.zoom
  if (z <= 1.001) return base
  const ex = (base.w * (z - 1)) / 2
  const ey = (base.h * (z - 1)) / 2
  return { x: base.x - ex - cfg.look.panX * ex, y: base.y - ey - cfg.look.panY * ey, w: base.w * z, h: base.h * z }
}

/** The main video with its look (colour, zoom, rotation) and privacy boxes at source time `src`. */
export function drawMainPicture(ctx: Ctx, env: DrawEnv, pic: Picture | null, r: Rect, src: number) {
  const { cfg } = env
  const look = cfg.look
  ctx.save()
  ctx.beginPath()
  ctx.rect(r.x, r.y, r.w, r.h)
  ctx.clip()
  ctx.fillStyle = '#000'
  ctx.fillRect(r.x, r.y, r.w, r.h)
  if (pic && pic.w > 0 && pic.h > 0) {
    const d = mainPictureRect(cfg, pic.w, pic.h, r, src)
    const fills = d.x <= r.x + 0.5 && d.y <= r.y + 0.5 && d.x + d.w >= r.x + r.w - 0.5 && d.y + d.h >= r.y + r.h - 0.5
    if (!fills && cfg.fit === 'blur') drawBlurFill(ctx, env, pic, r, look.rotate, look.flip)
    const filter = lookFilter(look)
    if (filter) ctx.filter = filter
    drawRotated(ctx, pic, d, look.rotate, look.flip)
    ctx.filter = 'none'
    for (const b of cfg.blurs) {
      const end = b.dur === null ? Infinity : b.at + b.dur
      if (src >= b.at && src < end) drawPrivacyBox(ctx, env, b, d, r)
    }
    for (const st of cfg.stickers) {
      const dur = st.dur ?? Infinity
      if (src >= st.at && src < st.at + dur) drawSticker(ctx, st, d, r, src - st.at, Number.isFinite(dur) ? dur : 1e9, env.L.s / env.L.k)
    }
  }
  ctx.restore()
}

/**
 * Blurs / pixelates one box of what is already painted: copies that part of
 * the canvas small, then scales it back up (smooth = blur, blocky = mosaic).
 */
function drawPrivacyBox(ctx: Ctx, env: DrawEnv, b: BlurBox, d: Rect, clip: Rect) {
  const x0 = Math.max(clip.x, d.x + b.x * d.w)
  const y0 = Math.max(clip.y, d.y + b.y * d.h)
  const x1 = Math.min(clip.x + clip.w, d.x + (b.x + b.w) * d.w)
  const y1 = Math.min(clip.y + clip.h, d.y + (b.y + b.h) * d.h)
  const rw = x1 - x0
  const rh = y1 - y0
  if (rw < 2 || rh < 2) return
  const m = ctx.getTransform()
  const cv = ctx.canvas as HTMLCanvasElement | OffscreenCanvas
  const sx = Math.max(0, m.a * x0 + m.e)
  const sy = Math.max(0, m.d * y0 + m.f)
  const sw = Math.min(cv.width - sx, m.a * rw)
  const sh = Math.min(cv.height - sy, m.d * rh)
  if (sw < 2 || sh < 2) return
  const unit = Math.min(env.L.W, env.L.H) / 1080
  const c = env.scratch.box
  const pixel = b.mode === 'pixel'
  const cell = (pixel ? 26 : 10) * unit
  const cw = Math.max(3, Math.min(160, Math.round(rw / cell)))
  const ch = Math.max(3, Math.min(160, Math.round(rh / cell)))
  if (c.width !== cw || c.height !== ch) {
    c.width = cw
    c.height = ch
  }
  const g = c.getContext('2d') as Ctx
  g.imageSmoothingEnabled = true
  g.filter = pixel ? 'none' : 'blur(1.2px)'
  g.drawImage(cv as CanvasImageSource, sx, sy, sw, sh, 0, 0, cw, ch)
  g.filter = 'none'
  ctx.save()
  ctx.beginPath()
  if (pixel) ctx.rect(x0, y0, rw, rh)
  else ctx.roundRect(x0, y0, rw, rh, Math.min(rw, rh) * 0.22)
  ctx.clip()
  ctx.imageSmoothingEnabled = !pixel
  ctx.drawImage(c as CanvasImageSource, x0, y0, rw, rh)
  ctx.restore()
  ctx.imageSmoothingEnabled = true
}

// ---------------------------------------------------------------------------
// Frame themes
// ---------------------------------------------------------------------------

export interface Theme {
  /** Paints the header band background (+ its continuous animation). */
  headerBg: (ctx: Ctx, r: Rect, t: number, s: number) => void
  footerBg: (ctx: Ctx, r: Rect, t: number, s: number) => void
  title: string
  date: string
  kickerBg: string
  kickerFg: string
  badge?: { text: string; bg: string; fg: string; kind: 'pulse' | 'live' | 'gold' | 'tape' }
  labelBg: string
  labelFg: string
  tickerFg: string
  /** Lower-third accent bar. */
  accent: string
  /** Thin line between header and video. */
  edge?: string
  /** Round 46: room kept free at the right of the header for the frame's icon (× header height). */
  rightRoom?: number
}

/** Round 26: the agreed blue brand look (same as the photocards). */
const NIL = { navy: '#0B2A6B', royal: '#1546B8', amber: '#FFC20E' }

function linear(ctx: Ctx, r: Rect, stops: [number, string][], angle = 0) {
  const cx = r.x + r.w / 2
  const cy = r.y + r.h / 2
  const dx = (Math.cos(angle) * r.w) / 2
  const dy = (Math.sin(angle) * r.h) / 2
  const g = ctx.createLinearGradient(cx - dx, cy - dy, cx + dx, cy + dy)
  for (const [o, c] of stops) g.addColorStop(o, c)
  return g
}

function stripes(ctx: Ctx, r: Rect, t: number, s: number, color: string, gap = 46, width = 16, speed = 40) {
  ctx.save()
  ctx.beginPath()
  ctx.rect(r.x, r.y, r.w, r.h)
  ctx.clip()
  ctx.strokeStyle = color
  ctx.lineWidth = width * s
  const step = gap * s
  const off = ((t * speed * s) % step) - step
  for (let x = r.x - r.h + off; x < r.x + r.w + r.h; x += step) {
    ctx.beginPath()
    ctx.moveTo(x, r.y + r.h + 4)
    ctx.lineTo(x + r.h + 8, r.y - 4)
    ctx.stroke()
  }
  ctx.restore()
}

/** A soft diagonal light that sweeps across `r` once every `period` s. */
function sweep(ctx: Ctx, r: Rect, t: number, period: number, alpha = 0.16) {
  const p = (t % period) / 1.4
  if (p > 1) return
  const x = lerp(r.x - r.w * 0.4, r.x + r.w * 1.2, ease.inOutCubic(p))
  const g = ctx.createLinearGradient(x - r.w * 0.15, r.y, x + r.w * 0.15, r.y + r.h)
  g.addColorStop(0, 'rgba(255,255,255,0)')
  g.addColorStop(0.5, `rgba(255,255,255,${alpha})`)
  g.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.save()
  ctx.beginPath()
  ctx.rect(r.x, r.y, r.w, r.h)
  ctx.clip()
  ctx.fillStyle = g
  ctx.fillRect(r.x, r.y, r.w, r.h)
  ctx.restore()
}

function wave(ctx: Ctx, r: Rect, baseY: number, amp: number, len: number, phase: number, fill: string, toBottom = true) {
  ctx.beginPath()
  ctx.moveTo(r.x, toBottom ? r.y + r.h : r.y)
  for (let x = 0; x <= r.w + 8; x += 8) {
    ctx.lineTo(r.x + x, baseY + Math.sin((x / len) * Math.PI * 2 + phase) * amp)
  }
  ctx.lineTo(r.x + r.w, toBottom ? r.y + r.h : r.y)
  ctx.closePath()
  ctx.fillStyle = fill
  ctx.fill()
}

/** A strip of 35 mm film with sprocket holes, rolling sideways. */
function filmStrip(ctx: Ctx, r: Rect, t: number, s: number, reverse = false) {
  ctx.save()
  ctx.fillStyle = '#171717'
  ctx.fillRect(r.x, r.y, r.w, r.h)
  ctx.beginPath()
  ctx.rect(r.x, r.y, r.w, r.h)
  ctx.clip()
  const step = 26 * s
  const off = ((t * 40 * s * (reverse ? -1 : 1)) % step + step) % step
  ctx.fillStyle = 'rgba(250,250,249,0.85)'
  for (let x = r.x - step + off; x < r.x + r.w + step; x += step) {
    ctx.beginPath()
    ctx.roundRect(x, r.y + r.h * 0.28, step * 0.5, r.h * 0.44, 2 * s)
    ctx.fill()
  }
  ctx.restore()
}

/**
 * Round 30: the red-yellow-green brand colours. Red and yellow are the
 * studio's existing brand red and amber; the green is a vivid one chosen
 * for video (no green is defined in the brand files).
 */
const TRI = { red: '#CC2A1F', yellow: '#FFC20E', green: '#12A150' }
const TRI_LIST = [TRI.red, TRI.yellow, TRI.green]

function hexA(hex: string, a: number) {
  const n = parseInt(hex.slice(1), 16)
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${clamp(a, 0, 1).toFixed(3)})`
}

/** A glossy top on a colour bar. */
function gloss(ctx: Ctx, r: Rect) {
  const g = ctx.createLinearGradient(0, r.y, 0, r.y + r.h)
  g.addColorStop(0, 'rgba(255,255,255,0.28)')
  g.addColorStop(0.5, 'rgba(255,255,255,0.05)')
  g.addColorStop(1, 'rgba(0,0,0,0.12)')
  ctx.fillStyle = g
  ctx.fillRect(r.x, r.y, r.w, r.h)
}

/** Red, yellow and green blocks gliding along the bar (negative speed: to the left). */
function triSlide(ctx: Ctx, r: Rect, t: number, s: number, speed: number) {
  ctx.save()
  ctx.beginPath()
  ctx.rect(r.x, r.y, r.w, r.h)
  ctx.clip()
  const seg = Math.max(r.w / 7, 90 * s)
  const period = seg * 3
  const off = (((t * speed * s) % period) + period) % period
  for (let i = -3; i * seg < r.w + period; i++) {
    const x = r.x + i * seg + off - period
    ctx.fillStyle = TRI_LIST[((i % 3) + 3) % 3]
    ctx.fillRect(x, r.y, seg + 1, r.h)
  }
  // soft joins between the colours
  for (let i = -3; i * seg < r.w + period; i++) {
    const x = r.x + i * seg + off - period
    const g = ctx.createLinearGradient(x - seg * 0.12, 0, x + seg * 0.12, 0)
    g.addColorStop(0, hexA(TRI_LIST[(((i - 1) % 3) + 3) % 3], 0))
    g.addColorStop(0.5, hexA(TRI_LIST[(((i - 1) % 3) + 3) % 3], 0.55))
    g.addColorStop(1, hexA(TRI_LIST[(((i - 1) % 3) + 3) % 3], 0))
    ctx.fillStyle = g
    ctx.fillRect(x - seg * 0.12, r.y, seg * 0.24, r.h)
  }
  gloss(ctx, r)
  ctx.restore()
}

/** Three parts whose widths swell and shrink in turn, with a running glint. */
function triBreathe(ctx: Ctx, r: Rect, t: number) {
  const w = TRI_LIST.map((_, i) => 1 + 0.55 * Math.sin(t * 1.6 - (i * Math.PI * 2) / 3))
  const sum = w[0] + w[1] + w[2]
  let x = r.x
  TRI_LIST.forEach((c, i) => {
    const ww = (w[i] / sum) * r.w
    ctx.fillStyle = c
    ctx.fillRect(x, r.y, ww + 1, r.h)
    x += ww
  })
  gloss(ctx, r)
  const p = (t % 3.2) / 3.2
  const gx = r.x + r.w * (p * 1.4 - 0.2)
  const g = ctx.createLinearGradient(gx - r.w * 0.08, 0, gx + r.w * 0.08, 0)
  g.addColorStop(0, 'rgba(255,255,255,0)')
  g.addColorStop(0.5, 'rgba(255,255,255,0.6)')
  g.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = g
  ctx.fillRect(r.x, r.y, r.w, r.h)
}

/** A row of round lights in the three colours, with a bright wave running along it. */
function chaseLights(ctx: Ctx, r: Rect, t: number, s: number) {
  const step = 26 * s
  const rad = Math.min(r.h * 0.3, 6 * s)
  const n = Math.ceil(r.w / step) + 1
  const head = (t * 9) % (n + 12)
  for (let i = 0; i < n; i++) {
    const d = Math.abs(i - head)
    const lit = d < 4 ? 1 - d / 4 : 0
    const cx = r.x + step * 0.5 + i * step
    const cy = r.y + r.h / 2
    const c = TRI_LIST[i % 3]
    if (lit > 0) {
      ctx.fillStyle = hexA(c, 0.35 * lit)
      ctx.beginPath()
      ctx.arc(cx, cy, rad * 2.2, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.fillStyle = hexA(c, 0.45 + 0.55 * lit)
    ctx.beginPath()
    ctx.arc(cx, cy, rad, 0, Math.PI * 2)
    ctx.fill()
  }
}

/** Three equal parts that light up one after another, like a signal. */
function triSignal(ctx: Ctx, r: Rect, t: number) {
  const ph = (t / 0.9) % 3
  const w = r.w / 3
  TRI_LIST.forEach((c, i) => {
    const d = Math.min(Math.abs(ph - i - 0.5), 3 - Math.abs(ph - i - 0.5))
    const on = clamp(1.25 - d, 0.38, 1)
    ctx.fillStyle = c
    ctx.globalAlpha = on
    ctx.fillRect(r.x + i * w, r.y, w + 1, r.h)
  })
  ctx.globalAlpha = 1
  gloss(ctx, r)
}

const THEMES: Record<Exclude<FrameId, 'none'>, Theme> = {
  ...PACK_THEMES,
  breaking: {
    headerBg: (ctx, r, t, s) => {
      ctx.fillStyle = linear(ctx, r, [
        [0, '#8E0B10'],
        [0.55, '#D11B22'],
        [1, '#E5322F'],
      ])
      ctx.fillRect(r.x, r.y, r.w, r.h)
      stripes(ctx, r, t, s, 'rgba(255,255,255,0.06)', 54, 18, 70)
      sweep(ctx, r, t, 5, 0.18)
      ctx.fillStyle = '#111827'
      ctx.fillRect(r.x, r.y + r.h - 6 * s, r.w, 6 * s)
    },
    footerBg: (ctx, r) => {
      ctx.fillStyle = '#111827'
      ctx.fillRect(r.x, r.y, r.w, r.h)
    },
    title: '#FFFFFF',
    date: 'rgba(255,255,255,0.85)',
    kickerBg: '#111827',
    kickerFg: '#FFFFFF',
    badge: { text: 'ব্রেকিং নিউজ', bg: '#FFFFFF', fg: '#C8102E', kind: 'pulse' },
    labelBg: '#D11B22',
    labelFg: '#FFFFFF',
    tickerFg: '#FFFFFF',
    accent: '#D11B22',
  },
  news: {
    headerBg: (ctx, r, t) => {
      ctx.fillStyle = linear(
        ctx,
        r,
        [
          [0, BRAND.navy],
          [1, BRAND.blue],
        ],
        -0.35,
      )
      ctx.fillRect(r.x, r.y, r.w, r.h)
      sweep(ctx, r, t, 7, 0.14)
    },
    footerBg: (ctx, r) => {
      ctx.fillStyle = '#FFFFFF'
      ctx.fillRect(r.x, r.y, r.w, r.h)
    },
    title: '#FFFFFF',
    date: '#BFD8F5',
    kickerBg: BRAND.red,
    kickerFg: '#FFFFFF',
    labelBg: BRAND.blue,
    labelFg: '#FFFFFF',
    tickerFg: '#0B2746',
    accent: BRAND.red,
    edge: BRAND.red,
  },
  live: {
    headerBg: (ctx, r, t) => {
      ctx.fillStyle = linear(ctx, r, [
        [0, '#0B1120'],
        [1, '#1E293B'],
      ])
      ctx.fillRect(r.x, r.y, r.w, r.h)
      sweep(ctx, r, t, 9, 0.08)
    },
    footerBg: (ctx, r) => {
      ctx.fillStyle = '#B91C1C'
      ctx.fillRect(r.x, r.y, r.w, r.h)
    },
    title: '#FFFFFF',
    date: '#94A3B8',
    kickerBg: '#334155',
    kickerFg: '#FFFFFF',
    badge: { text: 'সরাসরি', bg: '#DC2626', fg: '#FFFFFF', kind: 'live' },
    labelBg: '#0B1120',
    labelFg: '#FFFFFF',
    tickerFg: '#FFFFFF',
    accent: '#DC2626',
    edge: '#DC2626',
  },
  special: {
    headerBg: (ctx, r, t, s) => {
      ctx.fillStyle = linear(ctx, r, [
        [0, '#070D18'],
        [1, '#0F1F3D'],
      ])
      ctx.fillRect(r.x, r.y, r.w, r.h)
      stripes(ctx, r, t, s, 'rgba(232,179,58,0.05)', 38, 2, 12)
      sweep(ctx, r, t, 8, 0.07)
    },
    footerBg: (ctx, r) => {
      ctx.fillStyle = '#0B1220'
      ctx.fillRect(r.x, r.y, r.w, r.h)
    },
    title: '#FFFFFF',
    date: '#E8B33A',
    kickerBg: 'rgba(232,179,58,0.16)',
    kickerFg: '#F5CF72',
    badge: { text: 'বিশেষ প্রতিবেদন', bg: 'transparent', fg: '#E8B33A', kind: 'gold' },
    labelBg: '#E8B33A',
    labelFg: '#0B1220',
    tickerFg: '#F8FAFC',
    accent: '#E8B33A',
    edge: '#E8B33A',
  },
  wave: {
    headerBg: (ctx, r, t, s) => {
      ctx.fillStyle = linear(
        ctx,
        r,
        [
          [0, '#014A93'],
          [1, BRAND.blue],
        ],
        -0.2,
      )
      ctx.fillRect(r.x, r.y, r.w, r.h)
      const base = r.y + r.h - 26 * s
      wave(ctx, r, base - 10 * s, 12 * s, r.w * 0.55, t * 1.4, 'rgba(255,255,255,0.10)')
      wave(ctx, r, base, 9 * s, r.w * 0.38, -t * 1.9 + 1, 'rgba(255,255,255,0.12)')
      wave(ctx, r, base + 12 * s, 7 * s, r.w * 0.46, t * 2.3 + 2, BRAND.red)
    },
    footerBg: (ctx, r, t, s) => {
      ctx.fillStyle = BRAND.navy
      ctx.fillRect(r.x, r.y, r.w, r.h)
      wave(ctx, r, r.y + 8 * s, 6 * s, r.w * 0.4, t * 2, 'rgba(255,255,255,0.08)', false)
    },
    title: '#FFFFFF',
    date: '#CFE3FA',
    kickerBg: '#FFFFFF',
    kickerFg: BRAND.blue,
    labelBg: BRAND.red,
    labelFg: '#FFFFFF',
    tickerFg: '#FFFFFF',
    accent: BRAND.red,
  },
  exclusive: {
    headerBg: (ctx, r, t, s) => {
      ctx.fillStyle = '#0A0A0A'
      ctx.fillRect(r.x, r.y, r.w, r.h)
      const band = { x: r.x, y: r.y + r.h - 14 * s, w: r.w, h: 14 * s }
      ctx.fillStyle = '#FACC15'
      ctx.fillRect(band.x, band.y, band.w, band.h)
      stripes(ctx, band, t, s, '#0A0A0A', 34, 12, 50)
      sweep(ctx, r, t, 6, 0.08)
    },
    footerBg: (ctx, r) => {
      ctx.fillStyle = '#FACC15'
      ctx.fillRect(r.x, r.y, r.w, r.h)
    },
    title: '#FFFFFF',
    date: '#FDE68A',
    kickerBg: '#262626',
    kickerFg: '#FACC15',
    badge: { text: 'এক্সক্লুসিভ', bg: '#FACC15', fg: '#0A0A0A', kind: 'tape' },
    labelBg: '#0A0A0A',
    labelFg: '#FACC15',
    tickerFg: '#0A0A0A',
    accent: '#FACC15',
  },
  minimal: {
    headerBg: (ctx, r, _t, s) => {
      ctx.fillStyle = '#FFFFFF'
      ctx.fillRect(r.x, r.y, r.w, r.h)
      ctx.fillStyle = '#E5E7EB'
      ctx.fillRect(r.x, r.y + r.h - 2 * s, r.w, 2 * s)
    },
    footerBg: (ctx, r) => {
      ctx.fillStyle = '#F3F4F6'
      ctx.fillRect(r.x, r.y, r.w, r.h)
    },
    title: '#111827',
    date: '#6B7280',
    kickerBg: '#E8F1FB',
    kickerFg: BRAND.blue,
    labelBg: BRAND.blue,
    labelFg: '#FFFFFF',
    tickerFg: '#111827',
    accent: BRAND.blue,
  },
  sports: {
    headerBg: (ctx, r, t, s) => {
      ctx.fillStyle = linear(ctx, r, [
        [0, '#022C22'],
        [0.6, '#065F46'],
        [1, '#059669'],
      ])
      ctx.fillRect(r.x, r.y, r.w, r.h)
      // speed lines racing to the left
      ctx.save()
      ctx.beginPath()
      ctx.rect(r.x, r.y, r.w, r.h)
      ctx.clip()
      for (let i = 0; i < 9; i++) {
        const y = r.y + (0.12 + rnd(i + 11) * 0.76) * r.h
        const len = (120 + rnd(i + 3) * 260) * s
        const sp = (500 + rnd(i + 5) * 700) * s
        const x = r.x + r.w - ((t * sp + rnd(i) * (r.w + len)) % (r.w + len * 2)) + len
        const g = ctx.createLinearGradient(x, 0, x + len, 0)
        g.addColorStop(0, 'rgba(163,230,53,0)')
        g.addColorStop(1, 'rgba(163,230,53,0.28)')
        ctx.fillStyle = g
        ctx.fillRect(x, y, len, Math.max(1, 3 * s))
      }
      ctx.restore()
      sweep(ctx, r, t, 6, 0.1)
    },
    footerBg: (ctx, r) => {
      ctx.fillStyle = '#022C22'
      ctx.fillRect(r.x, r.y, r.w, r.h)
    },
    title: '#FFFFFF',
    date: '#BBF7D0',
    kickerBg: 'rgba(255,255,255,0.14)',
    kickerFg: '#FFFFFF',
    badge: { text: 'খেলা', bg: '#A3E635', fg: '#052E16', kind: 'tape' },
    labelBg: '#A3E635',
    labelFg: '#052E16',
    tickerFg: '#FFFFFF',
    accent: '#A3E635',
    edge: '#A3E635',
  },
  election: {
    headerBg: (ctx, r, t, s) => {
      ctx.fillStyle = linear(
        ctx,
        r,
        [
          [0, '#1E1B4B'],
          [1, '#4C1D95'],
        ],
        -0.3,
      )
      ctx.fillRect(r.x, r.y, r.w, r.h)
      // twinkling stars
      for (let i = 0; i < 14; i++) {
        const x = r.x + rnd(i + 21) * r.w
        const y = r.y + (0.1 + rnd(i + 41) * 0.8) * r.h
        const a = Math.max(0, Math.sin(t * (1.4 + rnd(i) * 1.6) + i * 1.7))
        const k = (3 + rnd(i + 61) * 5) * s
        ctx.fillStyle = `rgba(253,230,138,${0.5 * a})`
        ctx.beginPath()
        ctx.moveTo(x, y - k)
        ctx.lineTo(x + k * 0.28, y)
        ctx.lineTo(x, y + k)
        ctx.lineTo(x - k * 0.28, y)
        ctx.closePath()
        ctx.moveTo(x - k, y)
        ctx.lineTo(x, y + k * 0.28)
        ctx.lineTo(x + k, y)
        ctx.lineTo(x, y - k * 0.28)
        ctx.closePath()
        ctx.fill()
      }
      sweep(ctx, r, t, 7, 0.1)
    },
    footerBg: (ctx, r) => {
      ctx.fillStyle = '#1E1B4B'
      ctx.fillRect(r.x, r.y, r.w, r.h)
    },
    title: '#FFFFFF',
    date: '#FDE68A',
    kickerBg: 'rgba(245,158,11,0.18)',
    kickerFg: '#FCD34D',
    badge: { text: 'নির্বাচন', bg: '#F59E0B', fg: '#1E1B4B', kind: 'tape' },
    labelBg: '#F59E0B',
    labelFg: '#1E1B4B',
    tickerFg: '#FFFFFF',
    accent: '#F59E0B',
    edge: '#F59E0B',
  },
  alert: {
    headerBg: (ctx, r, t, s) => {
      ctx.fillStyle = linear(ctx, r, [
        [0, '#0A0A0A'],
        [1, '#7F1D1D'],
      ])
      ctx.fillRect(r.x, r.y, r.w, r.h)
      // flashing hazard tape along the bottom edge
      const on = Math.sin(t * Math.PI * 2 * 1.1) > -0.3
      const band = { x: r.x, y: r.y + r.h - 16 * s, w: r.w, h: 16 * s }
      ctx.fillStyle = on ? '#F59E0B' : '#B45309'
      ctx.fillRect(band.x, band.y, band.w, band.h)
      stripes(ctx, band, t, s, '#0A0A0A', 30, 11, 60)
      // red glow pulsing from the left
      const g = ctx.createRadialGradient(r.x, r.y + r.h / 2, 0, r.x, r.y + r.h / 2, r.w * 0.6)
      g.addColorStop(0, `rgba(239,68,68,${0.22 + 0.12 * Math.sin(t * Math.PI * 2)})`)
      g.addColorStop(1, 'rgba(239,68,68,0)')
      ctx.fillStyle = g
      ctx.fillRect(r.x, r.y, r.w, r.h - 16 * s)
    },
    footerBg: (ctx, r) => {
      ctx.fillStyle = '#F59E0B'
      ctx.fillRect(r.x, r.y, r.w, r.h)
    },
    title: '#FFFFFF',
    date: '#FCD34D',
    kickerBg: '#262626',
    kickerFg: '#FCD34D',
    badge: { text: 'জরুরি', bg: '#DC2626', fg: '#FFFFFF', kind: 'live' },
    labelBg: '#0A0A0A',
    labelFg: '#F59E0B',
    tickerFg: '#0A0A0A',
    accent: '#F59E0B',
  },
  glass: {
    // drawn over a frosted copy of the video (see drawMain)
    headerBg: (ctx, r, t, s) => {
      ctx.fillStyle = 'rgba(15,23,42,0.42)'
      ctx.fillRect(r.x, r.y, r.w, r.h)
      ctx.fillStyle = linear(
        ctx,
        r,
        [
          [0, 'rgba(255,255,255,0.14)'],
          [1, 'rgba(255,255,255,0)'],
        ],
        Math.PI / 2,
      )
      ctx.fillRect(r.x, r.y, r.w, r.h)
      sweep(ctx, r, t, 6, 0.1)
      ctx.fillStyle = 'rgba(255,255,255,0.35)'
      ctx.fillRect(r.x, r.y + r.h - 2 * s, r.w, 2 * s)
    },
    footerBg: (ctx, r, _t, s) => {
      ctx.fillStyle = 'rgba(15,23,42,0.55)'
      ctx.fillRect(r.x, r.y, r.w, r.h)
      ctx.fillStyle = 'rgba(255,255,255,0.3)'
      ctx.fillRect(r.x, r.y, r.w, 2 * s)
    },
    title: '#FFFFFF',
    date: '#E2E8F0',
    kickerBg: 'rgba(255,255,255,0.18)',
    kickerFg: '#FFFFFF',
    labelBg: '#38BDF8',
    labelFg: '#0B1220',
    tickerFg: '#F8FAFC',
    accent: '#38BDF8',
  },
  campus: {
    headerBg: (ctx, r, t, s) => {
      ctx.fillStyle = linear(ctx, r, [
        [0, '#FFFFFF'],
        [1, '#E0EDFF'],
      ])
      ctx.fillRect(r.x, r.y, r.w, r.h)
      // two ribbons drifting at the right end
      if (HEADER_ART) {
        ctx.save()
        ctx.beginPath()
        ctx.rect(r.x, r.y, r.w, r.h)
        ctx.clip()
        const drift = Math.sin(t * 0.8) * 18 * s
        const rib = (x: number, w: number, color: string) => {
          ctx.beginPath()
          ctx.moveTo(x + r.h * 0.5, r.y)
          ctx.lineTo(x + r.h * 0.5 + w, r.y)
          ctx.lineTo(x + w, r.y + r.h)
          ctx.lineTo(x, r.y + r.h)
          ctx.closePath()
          ctx.fillStyle = color
          ctx.fill()
        }
        rib(r.x + r.w - 150 * s + drift, 46 * s, 'rgba(249,115,22,0.85)')
        rib(r.x + r.w - 92 * s + drift * 0.6, 24 * s, 'rgba(2,90,178,0.85)')
        rib(r.x + r.w - 220 * s - drift * 0.5, 14 * s, 'rgba(2,90,178,0.18)')
        ctx.restore()
      }
    },
    footerBg: (ctx, r) => {
      ctx.fillStyle = BRAND.blue
      ctx.fillRect(r.x, r.y, r.w, r.h)
    },
    title: '#0B2746',
    date: '#475569',
    kickerBg: '#DBEAFE',
    kickerFg: BRAND.blue,
    badge: { text: 'ক্যাম্পাস', bg: '#F97316', fg: '#FFFFFF', kind: 'tape' },
    labelBg: '#F97316',
    labelFg: '#FFFFFF',
    tickerFg: '#FFFFFF',
    accent: '#F97316',
    edge: '#F97316',
  },
  showbiz: {
    headerBg: (ctx, r, t, s) => {
      ctx.fillStyle = linear(
        ctx,
        r,
        [
          [0, '#701A75'],
          [0.55, '#BE185D'],
          [1, '#F472B6'],
        ],
        -0.2,
      )
      ctx.fillRect(r.x, r.y, r.w, r.h)
      ctx.save()
      ctx.beginPath()
      ctx.rect(r.x, r.y, r.w, r.h)
      ctx.clip()
      // soft bokeh drifting up
      for (let i = 0; i < 8; i++) {
        const rad = (18 + rnd(i + 5) * 40) * s
        const x = r.x + rnd(i + 31) * r.w + Math.sin(t * 0.5 + i) * 14 * s
        const y = r.y + r.h + rad - ((t * (10 + rnd(i) * 16) * s + rnd(i + 9) * (r.h + 2 * rad)) % (r.h + 2 * rad))
        const g = ctx.createRadialGradient(x, y, 0, x, y, rad)
        g.addColorStop(0, 'rgba(255,255,255,0.22)')
        g.addColorStop(1, 'rgba(255,255,255,0)')
        ctx.fillStyle = g
        ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2)
      }
      // four-point sparkles that pop in and out
      for (let i = 0; i < 10; i++) {
        const x = r.x + rnd(i + 71) * r.w
        const y = r.y + (0.12 + rnd(i + 91) * 0.76) * r.h
        const a = Math.pow(Math.max(0, Math.sin(t * (1.8 + rnd(i) * 1.4) + i * 2.3)), 3)
        const k = (5 + rnd(i + 13) * 7) * s * (0.6 + 0.4 * a)
        ctx.fillStyle = `rgba(255,255,255,${0.85 * a})`
        ctx.beginPath()
        ctx.moveTo(x, y - k)
        ctx.quadraticCurveTo(x, y, x + k, y)
        ctx.quadraticCurveTo(x, y, x, y + k)
        ctx.quadraticCurveTo(x, y, x - k, y)
        ctx.quadraticCurveTo(x, y, x, y - k)
        ctx.fill()
      }
      ctx.restore()
      sweep(ctx, r, t, 5, 0.14)
    },
    footerBg: (ctx, r) => {
      ctx.fillStyle = linear(ctx, r, [
        [0, '#4A044E'],
        [1, '#831843'],
      ])
      ctx.fillRect(r.x, r.y, r.w, r.h)
    },
    title: '#FFFFFF',
    date: '#FBCFE8',
    kickerBg: 'rgba(255,255,255,0.18)',
    kickerFg: '#FFFFFF',
    badge: { text: 'বিনোদন', bg: '#FDE047', fg: '#701A75', kind: 'tape' },
    labelBg: '#FDE047',
    labelFg: '#701A75',
    tickerFg: '#FFFFFF',
    accent: '#F472B6',
    edge: '#FDE047',
  },
  cinema: {
    headerBg: (ctx, r, t, s) => {
      ctx.fillStyle = linear(
        ctx,
        r,
        [
          [0, '#0A0A0A'],
          [1, '#1C1917'],
        ],
        Math.PI / 2,
      )
      ctx.fillRect(r.x, r.y, r.w, r.h)
      ctx.save()
      ctx.beginPath()
      ctx.rect(r.x, r.y, r.w, r.h)
      ctx.clip()
      // two spotlight beams swinging from the top
      for (const [i, base] of [
        [0, 0.22],
        [1, 0.78],
      ] as const) {
        const ang = Math.sin(t * 0.7 + i * 2.1) * 0.35
        const ox = r.x + r.w * base
        const len = r.h * 1.6
        const spread = r.h * 0.55
        const tipX = ox + Math.sin(ang) * len
        const tipY = r.y + Math.cos(ang) * len
        const g = ctx.createLinearGradient(ox, r.y, tipX, tipY)
        g.addColorStop(0, 'rgba(253,224,71,0.38)')
        g.addColorStop(1, 'rgba(253,224,71,0)')
        ctx.fillStyle = g
        ctx.beginPath()
        ctx.moveTo(ox - 6 * s, r.y)
        ctx.lineTo(tipX - spread * Math.cos(ang), tipY + spread * Math.sin(ang))
        ctx.lineTo(tipX + spread * Math.cos(ang), tipY - spread * Math.sin(ang))
        ctx.lineTo(ox + 6 * s, r.y)
        ctx.closePath()
        ctx.fill()
      }
      ctx.restore()
      // film strip along the bottom edge, rolling
      filmStrip(ctx, { x: r.x, y: r.y + r.h - 18 * s, w: r.w, h: 18 * s }, t, s)
    },
    footerBg: (ctx, r, t, s) => {
      ctx.fillStyle = '#0A0A0A'
      ctx.fillRect(r.x, r.y, r.w, r.h)
      filmStrip(ctx, { x: r.x, y: r.y, w: r.w, h: 14 * s }, t, s, true)
    },
    title: '#FFFFFF',
    date: '#FDE68A',
    kickerBg: 'rgba(253,224,71,0.16)',
    kickerFg: '#FDE047',
    badge: { text: 'সিনেমা', bg: 'transparent', fg: '#FACC15', kind: 'gold' },
    labelBg: '#FACC15',
    labelFg: '#0A0A0A',
    tickerFg: '#FFFFFF',
    accent: '#FACC15',
  },
  music: {
    headerBg: (ctx, r, t, s) => {
      ctx.fillStyle = linear(ctx, r, [
        [0, '#0F172A'],
        [0.5, '#312E81'],
        [1, '#0E7490'],
      ])
      ctx.fillRect(r.x, r.y, r.w, r.h)
      ctx.save()
      ctx.beginPath()
      ctx.rect(r.x, r.y, r.w, r.h)
      ctx.clip()
      // pulsing rings on the beat (120 BPM)
      const beat = (t * 2) % 1
      const cx = r.x + r.w * 0.9
      const cy = r.y + r.h * 0.5
      for (let i = 0; i < 3; i++) {
        const p = (beat + i / 3) % 1
        ctx.strokeStyle = `rgba(34,211,238,${0.22 * (1 - p)})`
        ctx.lineWidth = 3 * s
        ctx.beginPath()
        ctx.arc(cx, cy, (20 + p * 120) * s, 0, Math.PI * 2)
        ctx.stroke()
      }
      // equaliser bars rising from the bottom edge
      const n = 28
      const bw = r.w / n
      for (let i = 0; i < n; i++) {
        const v = 0.5 + 0.5 * Math.sin(t * (3 + rnd(i) * 5) + i * 0.9)
        const v2 = 0.5 + 0.5 * Math.sin(t * (1.3 + rnd(i + 40) * 2) + i * 0.4)
        const h = r.h * (0.05 + 0.2 * v * v2)
        const g = ctx.createLinearGradient(0, r.y + r.h - h, 0, r.y + r.h)
        g.addColorStop(0, 'rgba(232,121,249,0.4)')
        g.addColorStop(1, 'rgba(34,211,238,0.15)')
        ctx.fillStyle = g
        ctx.fillRect(r.x + i * bw + bw * 0.18, r.y + r.h - h, bw * 0.64, h)
      }
      ctx.restore()
    },
    footerBg: (ctx, r) => {
      ctx.fillStyle = linear(ctx, r, [
        [0, '#1E1B4B'],
        [1, '#164E63'],
      ])
      ctx.fillRect(r.x, r.y, r.w, r.h)
    },
    title: '#FFFFFF',
    date: '#A5F3FC',
    kickerBg: 'rgba(232,121,249,0.2)',
    kickerFg: '#F5D0FE',
    badge: { text: 'গান-বাজনা', bg: '#22D3EE', fg: '#0F172A', kind: 'tape' },
    labelBg: '#E879F9',
    labelFg: '#1E1B4B',
    tickerFg: '#FFFFFF',
    accent: '#22D3EE',
    edge: '#E879F9',
  },
  // ---------------- round 26: the blue "NIL" brand family and topic frames ----------------
  nil: {
    headerBg: (ctx, r, t, s) => {
      ctx.fillStyle = linear(ctx, r, [
        [0, NIL.navy],
        [1, NIL.royal],
      ], -0.3)
      ctx.fillRect(r.x, r.y, r.w, r.h)
      // soft circles on the right, like the photocards
      ctx.save()
      ctx.beginPath()
      ctx.rect(r.x, r.y, r.w, r.h)
      ctx.clip()
      ctx.fillStyle = 'rgba(255,255,255,0.06)'
      ctx.beginPath()
      ctx.arc(r.x + r.w * 0.92, r.y + r.h * 0.1, r.h * 0.9, 0, Math.PI * 2)
      ctx.fill()
      ctx.beginPath()
      ctx.arc(r.x + r.w * 0.78 + Math.sin(t * 0.5) * 10 * s, r.y + r.h * 1.1, r.h * 0.55, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
      sweep(ctx, r, t, 7, 0.1)
    },
    footerBg: (ctx, r, _t, s) => {
      ctx.fillStyle = '#FFFFFF'
      ctx.fillRect(r.x, r.y, r.w, r.h)
      ctx.fillStyle = NIL.amber
      ctx.fillRect(r.x, r.y, r.w, 5 * s)
    },
    title: '#FFFFFF',
    date: '#C7D6F5',
    kickerBg: NIL.amber,
    kickerFg: '#1B1400',
    labelBg: NIL.navy,
    labelFg: NIL.amber,
    tickerFg: NIL.navy,
    accent: NIL.amber,
    edge: NIL.amber,
  },
  tv: {
    headerBg: (ctx, r, t, s) => {
      ctx.fillStyle = linear(ctx, r, [
        [0, NIL.royal],
        [1, NIL.navy],
      ], Math.PI / 2)
      ctx.fillRect(r.x, r.y, r.w, r.h)
      // an amber slab cut at an angle on the left, like a broadcast graphic
      ctx.save()
      ctx.beginPath()
      ctx.rect(r.x, r.y, r.w, r.h)
      ctx.clip()
      ctx.fillStyle = NIL.amber
      ctx.beginPath()
      ctx.moveTo(r.x, r.y)
      ctx.lineTo(r.x + 22 * s, r.y)
      ctx.lineTo(r.x + 22 * s - r.h * 0.25, r.y + r.h)
      ctx.lineTo(r.x, r.y + r.h)
      ctx.closePath()
      ctx.fill()
      // thin moving scan lines
      ctx.fillStyle = 'rgba(255,255,255,0.05)'
      for (let y = r.y + ((t * 30 * s) % (8 * s)); y < r.y + r.h; y += 8 * s) ctx.fillRect(r.x, y, r.w, 2 * s)
      ctx.restore()
      sweep(ctx, r, t, 6, 0.12)
    },
    footerBg: (ctx, r, _t, s) => {
      ctx.fillStyle = NIL.navy
      ctx.fillRect(r.x, r.y, r.w, r.h)
      ctx.fillStyle = 'rgba(255,255,255,0.12)'
      ctx.fillRect(r.x, r.y, r.w, 2 * s)
    },
    title: '#FFFFFF',
    date: '#FFE08A',
    kickerBg: '#FFFFFF',
    kickerFg: NIL.navy,
    badge: { text: 'মিহা নিউজ', bg: '#FFFFFF', fg: NIL.royal, kind: 'pulse' },
    labelBg: NIL.amber,
    labelFg: '#1B1400',
    tickerFg: '#FFFFFF',
    accent: NIL.amber,
    edge: '#FFFFFF',
  },
  ujjol: {
    headerBg: (ctx, r, t, s) => {
      ctx.fillStyle = linear(ctx, r, [
        [0, '#1546B8'],
        [1, '#2E6BFF'],
      ])
      ctx.fillRect(r.x, r.y, r.w, r.h)
      stripes(ctx, r, t, s, 'rgba(255,194,14,0.16)', 120, 34, 30)
      sweep(ctx, r, t, 5, 0.16)
    },
    footerBg: (ctx, r) => {
      ctx.fillStyle = NIL.amber
      ctx.fillRect(r.x, r.y, r.w, r.h)
    },
    title: '#FFFFFF',
    date: '#FFE08A',
    kickerBg: NIL.amber,
    kickerFg: '#1B1400',
    badge: { text: 'সর্বশেষ', bg: NIL.amber, fg: '#1B1400', kind: 'tape' },
    labelBg: NIL.navy,
    labelFg: '#FFFFFF',
    tickerFg: '#1B1400',
    accent: NIL.amber,
    edge: NIL.amber,
  },
  investigation: {
    headerBg: (ctx, r, t, s) => {
      ctx.fillStyle = linear(ctx, r, [
        [0, '#05070D'],
        [1, '#0B1A3A'],
      ])
      ctx.fillRect(r.x, r.y, r.w, r.h)
      ctx.save()
      ctx.beginPath()
      ctx.rect(r.x, r.y, r.w, r.h)
      ctx.clip()
      // case-file grid and a slow scanning light
      ctx.strokeStyle = 'rgba(255,194,14,0.07)'
      ctx.lineWidth = 1.5 * s
      for (let x = r.x; x < r.x + r.w; x += 40 * s) {
        ctx.beginPath()
        ctx.moveTo(x, r.y)
        ctx.lineTo(x, r.y + r.h)
        ctx.stroke()
      }
      for (let y = r.y; y < r.y + r.h; y += 40 * s) {
        ctx.beginPath()
        ctx.moveTo(r.x, y)
        ctx.lineTo(r.x + r.w, y)
        ctx.stroke()
      }
      const sx = r.x + ((t * 0.25) % 1) * r.w * 1.3 - r.w * 0.15
      const g = ctx.createLinearGradient(sx - 80 * s, 0, sx + 80 * s, 0)
      g.addColorStop(0, 'rgba(255,194,14,0)')
      g.addColorStop(0.5, 'rgba(255,194,14,0.12)')
      g.addColorStop(1, 'rgba(255,194,14,0)')
      ctx.fillStyle = g
      ctx.fillRect(sx - 80 * s, r.y, 160 * s, r.h)
      ctx.restore()
    },
    footerBg: (ctx, r, t, s) => {
      ctx.fillStyle = '#05070D'
      ctx.fillRect(r.x, r.y, r.w, r.h)
      stripes(ctx, { x: r.x, y: r.y, w: r.w, h: 6 * s }, t, s, NIL.amber, 26, 9, 20)
    },
    title: '#FFFFFF',
    date: '#B8C3DA',
    kickerBg: 'rgba(255,194,14,0.16)',
    kickerFg: NIL.amber,
    badge: { text: 'অনুসন্ধান', bg: NIL.amber, fg: NIL.amber, kind: 'gold' },
    labelBg: NIL.amber,
    labelFg: '#05070D',
    tickerFg: '#E5E7EB',
    accent: NIL.amber,
    edge: NIL.amber,
  },
  interview: {
    headerBg: (ctx, r, t, s) => {
      ctx.fillStyle = linear(ctx, r, [
        [0, '#1E1B4B'],
        [1, '#3730A3'],
      ], -0.25)
      ctx.fillRect(r.x, r.y, r.w, r.h)
      // a big soft quotation mark on the right
      ctx.save()
      ctx.globalAlpha = 0.12 + 0.03 * Math.sin(t)
      ctx.fillStyle = '#FFFFFF'
      ctx.font = `800 ${r.h * 1.5}px Georgia, serif`
      ctx.textBaseline = 'top'
      ctx.textAlign = 'right'
      ctx.fillText('”', r.x + r.w - 30 * s, r.y - r.h * 0.2)
      ctx.restore()
      sweep(ctx, r, t, 8, 0.08)
    },
    footerBg: (ctx, r) => {
      ctx.fillStyle = '#F5F3FF'
      ctx.fillRect(r.x, r.y, r.w, r.h)
    },
    title: '#FFFFFF',
    date: '#C7D2FE',
    kickerBg: NIL.amber,
    kickerFg: '#1B1400',
    badge: { text: 'সাক্ষাৎকার', bg: '#FFFFFF', fg: '#3730A3', kind: 'tape' },
    labelBg: '#3730A3',
    labelFg: '#FFFFFF',
    tickerFg: '#1E1B4B',
    accent: NIL.amber,
    edge: NIL.amber,
  },
  economy: {
    headerBg: (ctx, r, t, s) => {
      ctx.fillStyle = linear(ctx, r, [
        [0, '#0B3B3A'],
        [1, '#0F766E'],
      ], -0.3)
      ctx.fillRect(r.x, r.y, r.w, r.h)
      // a market line drawing itself along the band, then holding
      ctx.save()
      ctx.beginPath()
      ctx.rect(r.x, r.y, r.w, r.h)
      ctx.clip()
      const pts = 18
      const shown = Math.min(1, t / 2.5)
      ctx.strokeStyle = 'rgba(255,194,14,0.35)'
      ctx.lineWidth = 4 * s
      ctx.beginPath()
      for (let i = 0; i <= pts * shown; i++) {
        const x = r.x + r.w * 0.45 + (i / pts) * r.w * 0.55
        const y = r.y + r.h * (0.8 - 0.55 * (i / pts) + 0.12 * Math.sin(i * 1.7 + t * 0.6))
        if (i === 0) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      }
      ctx.stroke()
      ctx.restore()
      sweep(ctx, r, t, 7, 0.08)
    },
    footerBg: (ctx, r) => {
      ctx.fillStyle = '#ECFDF5'
      ctx.fillRect(r.x, r.y, r.w, r.h)
    },
    title: '#FFFFFF',
    date: '#99F6E4',
    kickerBg: NIL.amber,
    kickerFg: '#1B1400',
    badge: { text: 'অর্থনীতি', bg: NIL.amber, fg: '#1B1400', kind: 'tape' },
    labelBg: '#0F766E',
    labelFg: '#FFFFFF',
    tickerFg: '#0B3B3A',
    accent: NIL.amber,
    edge: NIL.amber,
  },
  national: {
    headerBg: (ctx, r, t) => {
      ctx.fillStyle = linear(ctx, r, [
        [0, '#00412F'],
        [1, '#006A4E'],
      ], -0.3)
      ctx.fillRect(r.x, r.y, r.w, r.h)
      // the red disc of the flag, rising gently at the right
      if (HEADER_ART) {
        ctx.save()
        ctx.beginPath()
        ctx.rect(r.x, r.y, r.w, r.h)
        ctx.clip()
        const rr = r.h * 0.42
        ctx.fillStyle = '#F42A41'
        ctx.beginPath()
        ctx.arc(r.x + r.w - rr * 1.6, r.y + r.h * 0.55 - Math.min(1, t / 1.5) * r.h * 0.05, rr, 0, Math.PI * 2)
        ctx.fill()
        ctx.restore()
      }
      sweep(ctx, r, t, 7, 0.1)
    },
    footerBg: (ctx, r, _t, s) => {
      ctx.fillStyle = '#FFFFFF'
      ctx.fillRect(r.x, r.y, r.w, r.h)
      ctx.fillStyle = '#F42A41'
      ctx.fillRect(r.x, r.y, r.w, 5 * s)
    },
    title: '#FFFFFF',
    date: '#BBF7D0',
    kickerBg: '#F42A41',
    kickerFg: '#FFFFFF',
    labelBg: '#006A4E',
    labelFg: '#FFFFFF',
    tickerFg: '#00412F',
    accent: '#F42A41',
    edge: '#F42A41',
  },
  // ---- round 27 ----
  weather: {
    headerBg: (ctx, r, t, s) => {
      ctx.fillStyle = linear(ctx, r, [
        [0, '#0C4A8F'],
        [1, '#38A3E8'],
      ], Math.PI / 2)
      ctx.fillRect(r.x, r.y, r.w, r.h)
      if (HEADER_ART) {
        ctx.save()
        ctx.beginPath()
        ctx.rect(r.x, r.y, r.w, r.h)
        ctx.clip()
        // a sun behind slow clouds at the right
        const sx = r.x + r.w - r.h * 0.9
        const sy = r.y + r.h * 0.45
        ctx.fillStyle = 'rgba(255,214,90,0.9)'
        ctx.beginPath()
        ctx.arc(sx, sy, r.h * 0.26, 0, Math.PI * 2)
        ctx.fill()
        ctx.fillStyle = 'rgba(255,255,255,0.75)'
        const zone = Math.min(r.w * 0.3, r.h * 2.2)
        for (let i = 0; i < 3; i++) {
          const cx = r.x + r.w - zone + ((zone * (0.1 + i * 0.3) + t * (10 + i * 5) * s) % (zone * 0.85))
          const cy = r.y + r.h * (0.35 + (i % 2) * 0.3)
          const cr = Math.min(r.h * (0.1 + (i % 3) * 0.025), zone * 0.07)
          ctx.beginPath()
          ctx.arc(cx, cy, cr, 0, Math.PI * 2)
          ctx.arc(cx + cr * 1.1, cy - cr * 0.3, cr * 1.2, 0, Math.PI * 2)
          ctx.arc(cx + cr * 2.2, cy, cr * 0.9, 0, Math.PI * 2)
          ctx.fill()
        }
        ctx.restore()
      }
      sweep(ctx, r, t, 8, 0.1)
    },
    footerBg: (ctx, r, _t, s) => {
      ctx.fillStyle = '#F0F9FF'
      ctx.fillRect(r.x, r.y, r.w, r.h)
      ctx.fillStyle = '#38A3E8'
      ctx.fillRect(r.x, r.y, r.w, 5 * s)
    },
    title: '#FFFFFF',
    date: '#E0F2FE',
    kickerBg: '#FFD65A',
    kickerFg: '#3B2A00',
    badge: { text: 'আবহাওয়া', bg: '#FFFFFF', fg: '#0C4A8F', kind: 'tape' },
    labelBg: '#0C4A8F',
    labelFg: '#FFFFFF',
    tickerFg: '#0C3A6B',
    accent: '#FFD65A',
    edge: '#FFD65A',
  },
  crime: {
    headerBg: (ctx, r, t, s) => {
      ctx.fillStyle = linear(ctx, r, [
        [0, '#0A0A0A'],
        [1, '#1C1917'],
      ], 0)
      ctx.fillRect(r.x, r.y, r.w, r.h)
      ctx.save()
      ctx.beginPath()
      ctx.rect(r.x, r.y, r.w, r.h)
      ctx.clip()
      // red and blue lights taking turns at the right, like a patrol car
      const on = Math.floor(t * 2.5) % 2
      for (const [i, c] of [
        [0, 'rgba(239,68,68,'],
        [1, 'rgba(59,130,246,'],
      ] as const) {
        const a = on === i ? 0.55 : 0.12
        const gx = r.x + r.w - r.h * (i ? 0.6 : 1.5)
        const g = ctx.createRadialGradient(gx, r.y + r.h / 2, 0, gx, r.y + r.h / 2, r.h)
        g.addColorStop(0, `${c}${a})`)
        g.addColorStop(1, `${c}0)`)
        ctx.fillStyle = g
        ctx.fillRect(r.x, r.y, r.w, r.h)
      }
      // a strip of crime-scene tape along the bottom edge
      const th = 16 * s
      ctx.fillStyle = '#FACC15'
      ctx.fillRect(r.x, r.y + r.h - th, r.w, th)
      ctx.fillStyle = '#0A0A0A'
      const step = 40 * s
      for (let x = r.x - step + ((t * 50 * s) % step); x < r.x + r.w; x += step) {
        ctx.beginPath()
        ctx.moveTo(x, r.y + r.h)
        ctx.lineTo(x + th, r.y + r.h - th)
        ctx.lineTo(x + th + step * 0.35, r.y + r.h - th)
        ctx.lineTo(x + step * 0.35, r.y + r.h)
        ctx.fill()
      }
      ctx.restore()
    },
    footerBg: (ctx, r) => {
      ctx.fillStyle = '#FACC15'
      ctx.fillRect(r.x, r.y, r.w, r.h)
    },
    title: '#FFFFFF',
    date: '#FDE68A',
    kickerBg: '#DC2626',
    kickerFg: '#FFFFFF',
    badge: { text: 'অপরাধ', bg: '#DC2626', fg: '#FFFFFF', kind: 'live' },
    labelBg: '#0A0A0A',
    labelFg: '#FACC15',
    tickerFg: '#0A0A0A',
    accent: '#DC2626',
    edge: '#FACC15',
  },
  health: {
    headerBg: (ctx, r, t, s) => {
      ctx.fillStyle = linear(ctx, r, [
        [0, '#065F5B'],
        [1, '#0EA5A0'],
      ], -0.3)
      ctx.fillRect(r.x, r.y, r.w, r.h)
      if (HEADER_ART) {
        ctx.save()
        ctx.beginPath()
        ctx.rect(r.x, r.y, r.w, r.h)
        ctx.clip()
        // a heartbeat line running across the right half
        const w = Math.max(0, Math.min(r.w * 0.3, r.h * 3.3) - r.h * 0.9)
        const x0 = r.x + r.w - w - r.h * 0.9
        const cy = r.y + r.h * 0.55
        const head = (t * 0.35) % 1
        ctx.strokeStyle = 'rgba(255,255,255,0.55)'
        ctx.lineWidth = 4 * s
        ctx.lineJoin = 'round'
        ctx.beginPath()
        const n = 60
        for (let i = 0; i <= n; i++) {
          const u = i / n
          const ph = (u * 3) % 1
          let y = 0
          if (ph > 0.4 && ph < 0.45) y = -0.3
          else if (ph >= 0.45 && ph < 0.5) y = 0.45
          else if (ph >= 0.5 && ph < 0.55) y = -0.15
          const x = x0 + u * w
          const fade = u <= head ? 1 : 0.25
          if (i === 0) ctx.moveTo(x, cy + y * r.h)
          else ctx.lineTo(x, cy + y * r.h * fade)
        }
        ctx.stroke()
        // the white cross
        const cx = r.x + r.w - r.h * 0.45
        const k = r.h * 0.11
        ctx.fillStyle = 'rgba(255,255,255,0.9)'
        ctx.fillRect(cx - k, r.y + r.h * 0.18, k * 2, k * 6)
        ctx.fillRect(cx - k * 3, r.y + r.h * 0.18 + k * 2, k * 6, k * 2)
        ctx.restore()
      }
    },
    footerBg: (ctx, r, _t, s) => {
      ctx.fillStyle = '#FFFFFF'
      ctx.fillRect(r.x, r.y, r.w, r.h)
      ctx.fillStyle = '#E11D48'
      ctx.fillRect(r.x, r.y, r.w, 5 * s)
    },
    title: '#FFFFFF',
    date: '#CCFBF1',
    kickerBg: '#E11D48',
    kickerFg: '#FFFFFF',
    badge: { text: 'স্বাস্থ্য', bg: '#FFFFFF', fg: '#065F5B', kind: 'tape' },
    labelBg: '#E11D48',
    labelFg: '#FFFFFF',
    tickerFg: '#064E4B',
    accent: '#E11D48',
    edge: '#FFFFFF',
  },
  tech: {
    headerBg: (ctx, r, t, s) => {
      ctx.fillStyle = linear(ctx, r, [
        [0, '#020617'],
        [1, '#0B1E4A'],
      ], 0)
      ctx.fillRect(r.x, r.y, r.w, r.h)
      if (HEADER_ART) {
        ctx.save()
        ctx.beginPath()
        ctx.rect(r.x, r.y, r.w, r.h)
        ctx.clip()
        // circuit traces with pulses of light running along them
        ctx.strokeStyle = 'rgba(34,211,238,0.22)'
        ctx.lineWidth = 2 * s
        for (let i = 0; i < 7; i++) {
          const y = r.y + r.h * (0.12 + i * 0.13)
          const x0 = r.x + r.w * (0.68 + rnd(i) * 0.08)
          const bend = r.x + r.w * (0.8 + rnd(i + 9) * 0.1)
          ctx.beginPath()
          ctx.moveTo(x0, y)
          ctx.lineTo(bend, y)
          ctx.lineTo(bend + 20 * s, y + 20 * s * (i % 2 ? 1 : -1))
          ctx.lineTo(r.x + r.w, y + 20 * s * (i % 2 ? 1 : -1))
          ctx.stroke()
          const p = (t * (0.25 + rnd(i + 3) * 0.2) + rnd(i + 5)) % 1
          const px = x0 + (r.x + r.w - x0) * p
          const py = px < bend ? y : y + 20 * s * (i % 2 ? 1 : -1)
          ctx.fillStyle = 'rgba(34,211,238,0.9)'
          ctx.beginPath()
          ctx.arc(px, py, 4 * s, 0, Math.PI * 2)
          ctx.fill()
        }
        ctx.restore()
      }
      sweep(ctx, r, t, 6, 0.08)
    },
    footerBg: (ctx, r, _t, s) => {
      ctx.fillStyle = '#020617'
      ctx.fillRect(r.x, r.y, r.w, r.h)
      ctx.fillStyle = '#22D3EE'
      ctx.fillRect(r.x, r.y, r.w, 3 * s)
    },
    title: '#FFFFFF',
    date: '#A5F3FC',
    kickerBg: '#22D3EE',
    kickerFg: '#042F3A',
    badge: { text: 'প্রযুক্তি', bg: '#22D3EE', fg: '#042F3A', kind: 'pulse' },
    labelBg: '#22D3EE',
    labelFg: '#042F3A',
    tickerFg: '#E0F2FE',
    accent: '#22D3EE',
    edge: '#22D3EE',
  },
  world: {
    headerBg: (ctx, r, t, s) => {
      ctx.fillStyle = linear(ctx, r, [
        [0, '#071A44'],
        [1, NIL.royal],
      ], -0.2)
      ctx.fillRect(r.x, r.y, r.w, r.h)
      if (HEADER_ART) {
        ctx.save()
        ctx.beginPath()
        ctx.rect(r.x, r.y, r.w, r.h)
        ctx.clip()
        // a turning wire globe at the right
        const R = r.h * 0.62
        const cx = r.x + r.w - R * 0.9
        const cy = r.y + r.h * 0.6
        ctx.strokeStyle = 'rgba(255,255,255,0.22)'
        ctx.lineWidth = 2 * s
        ctx.beginPath()
        ctx.arc(cx, cy, R, 0, Math.PI * 2)
        ctx.stroke()
        for (let i = 0; i < 5; i++) {
          const ph = ((i / 5) * Math.PI + t * 0.5) % Math.PI
          ctx.beginPath()
          ctx.ellipse(cx, cy, Math.max(0.5, Math.abs(Math.cos(ph)) * R), R, 0, 0, Math.PI * 2)
          ctx.stroke()
        }
        for (let i = -2; i <= 2; i++) {
          const y = cy + (R * i) / 3
          const rw = Math.sqrt(Math.max(0, R * R - (y - cy) * (y - cy)))
          ctx.beginPath()
          ctx.ellipse(cx, y, rw, rw * 0.1, 0, 0, Math.PI * 2)
          ctx.stroke()
        }
        ctx.restore()
      }
      sweep(ctx, r, t, 7, 0.1)
    },
    footerBg: (ctx, r, _t, s) => {
      ctx.fillStyle = '#FFFFFF'
      ctx.fillRect(r.x, r.y, r.w, r.h)
      ctx.fillStyle = NIL.amber
      ctx.fillRect(r.x, r.y, r.w, 4 * s)
    },
    title: '#FFFFFF',
    date: '#C7D6F5',
    kickerBg: NIL.amber,
    kickerFg: '#1B1400',
    badge: { text: 'আন্তর্জাতিক', bg: '#FFFFFF', fg: NIL.royal, kind: 'tape' },
    labelBg: NIL.royal,
    labelFg: '#FFFFFF',
    tickerFg: NIL.navy,
    accent: NIL.amber,
    edge: NIL.amber,
  },
  gold: {
    headerBg: (ctx, r, t, s) => {
      ctx.fillStyle = '#0B0905'
      ctx.fillRect(r.x, r.y, r.w, r.h)
      ctx.save()
      ctx.beginPath()
      ctx.rect(r.x, r.y, r.w, r.h)
      ctx.clip()
      // fine gold lines and a slow shimmer
      const g = ctx.createLinearGradient(r.x, 0, r.x + r.w, 0)
      g.addColorStop(0, '#7A5A14')
      g.addColorStop(0.5, '#F5D27A')
      g.addColorStop(1, '#7A5A14')
      ctx.fillStyle = g
      ctx.fillRect(r.x, r.y + 10 * s, r.w, 3 * s)
      ctx.fillRect(r.x, r.y + r.h - 13 * s, r.w, 3 * s)
      ctx.restore()
      sweep(ctx, r, t, 5, 0.18)
    },
    footerBg: (ctx, r, _t, s) => {
      ctx.fillStyle = '#0B0905'
      ctx.fillRect(r.x, r.y, r.w, r.h)
      const g = ctx.createLinearGradient(r.x, 0, r.x + r.w, 0)
      g.addColorStop(0, '#7A5A14')
      g.addColorStop(0.5, '#F5D27A')
      g.addColorStop(1, '#7A5A14')
      ctx.fillStyle = g
      ctx.fillRect(r.x, r.y, r.w, 3 * s)
    },
    title: '#F8E7B5',
    date: '#D6B45E',
    kickerBg: '#D6B45E',
    kickerFg: '#1A1405',
    badge: { text: 'বিশেষ', bg: '#D6B45E', fg: '#F5D27A', kind: 'gold' },
    labelBg: '#D6B45E',
    labelFg: '#1A1405',
    tickerFg: '#F8E7B5',
    accent: '#D6B45E',
    edge: '#D6B45E',
  },
  // ---- round 30: the red-yellow-green brand bars, animated on the top of the band ----
  tricolor: {
    headerBg: (ctx, r, t, s) => {
      ctx.fillStyle = linear(ctx, r, [
        [0, '#0A1430'],
        [1, '#14295A'],
      ], -0.25)
      ctx.fillRect(r.x, r.y, r.w, r.h)
      triSlide(ctx, { x: r.x, y: r.y, w: r.w, h: 16 * s }, t, s, 60)
      triSlide(ctx, { x: r.x, y: r.y + r.h - 5 * s, w: r.w, h: 5 * s }, t, s, -40)
      sweep(ctx, r, t, 6, 0.12)
    },
    footerBg: (ctx, r, t, s) => {
      ctx.fillStyle = '#0A1430'
      ctx.fillRect(r.x, r.y, r.w, r.h)
      triSlide(ctx, { x: r.x, y: r.y, w: r.w, h: 4 * s }, t, s, 40)
    },
    title: '#FFFFFF',
    date: '#FDE68A',
    kickerBg: TRI.red,
    kickerFg: '#FFFFFF',
    labelBg: TRI.green,
    labelFg: '#FFFFFF',
    tickerFg: '#FFFFFF',
    accent: TRI.yellow,
  },
  ribbon: {
    headerBg: (ctx, r, t, s) => {
      ctx.fillStyle = '#FFFFFF'
      ctx.fillRect(r.x, r.y, r.w, r.h)
      ctx.save()
      ctx.beginPath()
      ctx.rect(r.x, r.y, r.w, r.h)
      ctx.clip()
      // three ribbons waving like a flag, each a little behind the last
      const band = 7 * s
      ;[TRI.green, TRI.yellow, TRI.red].forEach((c, i) => {
        const y0 = r.y + band * (3 - i)
        wave(ctx, { x: r.x, y: r.y, w: r.w, h: y0 - r.y }, y0, 3 * s, r.w * 0.38, t * 2.6 - i * 0.7, c, false)
      })
      ctx.restore()
      ctx.fillStyle = 'rgba(11,39,70,0.06)'
      ctx.fillRect(r.x, r.y + r.h - 3 * s, r.w, 3 * s)
    },
    footerBg: (ctx, r, t, s) => {
      ctx.fillStyle = '#FFFFFF'
      ctx.fillRect(r.x, r.y, r.w, r.h)
      triSlide(ctx, { x: r.x, y: r.y, w: r.w, h: 4 * s }, t, s, 30)
    },
    title: '#0B2746',
    date: '#565A66',
    kickerBg: TRI.green,
    kickerFg: '#FFFFFF',
    labelBg: TRI.red,
    labelFg: '#FFFFFF',
    tickerFg: '#0B2746',
    accent: TRI.red,
    edge: TRI.green,
  },
  rhythm: {
    headerBg: (ctx, r, t, s) => {
      ctx.fillStyle = linear(ctx, r, [
        [0, '#070707'],
        [1, '#1A1A1A'],
      ], 0.4)
      ctx.fillRect(r.x, r.y, r.w, r.h)
      // a soft glow at the right that slowly turns red, yellow, green
      const ph = (t / 2.4) % 3
      const i = Math.floor(ph)
      const glow = ctx.createRadialGradient(r.x + r.w * 0.92, r.y + r.h * 0.5, 0, r.x + r.w * 0.92, r.y + r.h * 0.5, r.h * 1.6)
      glow.addColorStop(0, hexA(TRI_LIST[i], 0.28 * (1 - Math.abs(ph - i - 0.5))))
      glow.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.fillStyle = glow
      ctx.fillRect(r.x, r.y, r.w, r.h)
      triBreathe(ctx, { x: r.x, y: r.y, w: r.w, h: 15 * s }, t)
    },
    footerBg: (ctx, r, t, s) => {
      ctx.fillStyle = '#0D0D0D'
      ctx.fillRect(r.x, r.y, r.w, r.h)
      triBreathe(ctx, { x: r.x, y: r.y, w: r.w, h: 4 * s }, t + 1.3)
    },
    title: '#FFFFFF',
    date: 'rgba(255,255,255,0.75)',
    kickerBg: TRI.yellow,
    kickerFg: '#111111',
    labelBg: TRI.red,
    labelFg: '#FFFFFF',
    tickerFg: '#FFFFFF',
    accent: TRI.green,
  },
  festive: {
    headerBg: (ctx, r, t, s) => {
      ctx.fillStyle = linear(ctx, r, [
        [0, '#063B2C'],
        [1, '#0B2746'],
      ], -0.4)
      ctx.fillRect(r.x, r.y, r.w, r.h)
      // faint diagonal stripes in the three colours, drifting
      ctx.save()
      ctx.globalAlpha = 0.09
      stripes(ctx, r, t, s, TRI.red, 132, 16, 26)
      ctx.translate(44 * s, 0)
      stripes(ctx, r, t, s, TRI.yellow, 132, 16, 26)
      ctx.translate(44 * s, 0)
      stripes(ctx, r, t, s, TRI.green, 132, 16, 26)
      ctx.restore()
      chaseLights(ctx, { x: r.x, y: r.y, w: r.w, h: 20 * s }, t, s)
      sweep(ctx, r, t, 7, 0.1)
    },
    footerBg: (ctx, r, t, s) => {
      ctx.fillStyle = '#062B22'
      ctx.fillRect(r.x, r.y, r.w, r.h)
      triSlide(ctx, { x: r.x, y: r.y, w: r.w, h: 4 * s }, t, s, -36)
    },
    title: '#FFFFFF',
    date: '#BBF7D0',
    kickerBg: TRI.red,
    kickerFg: '#FFFFFF',
    labelBg: TRI.yellow,
    labelFg: '#111111',
    tickerFg: '#FFFFFF',
    accent: TRI.yellow,
    edge: TRI.yellow,
  },
  signal: {
    headerBg: (ctx, r, t, s) => {
      ctx.fillStyle = linear(ctx, r, [
        [0, '#0F172A'],
        [1, '#1E293B'],
      ])
      ctx.fillRect(r.x, r.y, r.w, r.h)
      triSignal(ctx, { x: r.x, y: r.y, w: r.w, h: 16 * s }, t)
      stripes(ctx, r, t, s, 'rgba(255,255,255,0.025)', 40, 12, 30)
    },
    footerBg: (ctx, r, t, s) => {
      ctx.fillStyle = '#0F172A'
      ctx.fillRect(r.x, r.y, r.w, r.h)
      triSignal(ctx, { x: r.x, y: r.y, w: r.w, h: 4 * s }, t + 0.4)
    },
    title: '#FFFFFF',
    date: '#CBD5E1',
    kickerBg: TRI.green,
    kickerFg: '#FFFFFF',
    badge: { text: 'সর্বশেষ', bg: TRI.red, fg: '#FFFFFF', kind: 'pulse' },
    labelBg: TRI.red,
    labelFg: '#FFFFFF',
    tickerFg: '#FFFFFF',
    accent: TRI.red,
  },
}

export function themeOf(id: FrameId): Theme | null {
  return id === 'none' ? null : THEMES[id]
}

// ---------------------------------------------------------------------------
// Header band
// ---------------------------------------------------------------------------

/**
 * r49 — the frame's tag: the design's own word ("নির্বাচন", "খেলা"…), the publisher's own words
 * (any frame works for any news — no frame is tied to one category), or none.
 */
/** r50 — the design's own tag word (for the studio's tag chips). */
export function frameOwnTag(id: FrameId): string {
  return id === 'none' ? '' : (THEMES[id]?.badge?.text ?? '')
}

function frameBadge(env: DrawEnv, theme: Theme): Theme['badge'] {
  const f = env.cfg.frame
  if (f.badgeMode === 'off') return undefined
  if (f.badgeMode === 'custom') {
    const text = (f.badge || '').trim()
    if (!text) return undefined
    const base = theme.badge
    // a "gold" (text-only) tag keeps its look; otherwise the design's colours on a tape
    if (base) return { ...base, text }
    return { text, bg: theme.accent, fg: '#FFFFFF', kind: 'tape' }
  }
  return theme.badge
}

function drawBadge(ctx: Ctx, theme: Theme, x: number, cy: number, h: number, t: number, s: number, appear: number) {
  const b = theme.badge!
  ctx.save()
  ctx.font = dispFont(800, h * 0.62)
  const isLive = b.kind === 'live'
  const dot = isLive ? h * 0.32 : 0
  const padX = h * 0.36
  const tw = ctx.measureText(b.text).width
  const w = tw + padX * 2 + (isLive ? dot + h * 0.22 : 0)
  const sc = ease.outBack(appear)
  ctx.translate(x, cy)
  ctx.scale(sc, sc)

  if (b.kind === 'gold') {
    ctx.fillStyle = b.fg
    ctx.textBaseline = 'middle'
    ctx.fillText(b.text, 0, h * 0.04)
    // underline that draws itself, with a light running along it
    const lw = tw * ease.outCubic(win(appear, 0.2, 1))
    ctx.fillRect(0, h * 0.42, lw, 3 * s)
    const p = (t % 3) / 3
    const g = ctx.createLinearGradient(lw * p - 60 * s, 0, lw * p + 60 * s, 0)
    g.addColorStop(0, 'rgba(255,255,255,0)')
    g.addColorStop(0.5, 'rgba(255,245,210,0.9)')
    g.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = g
    ctx.fillRect(0, h * 0.42, lw, 3 * s)
    ctx.restore()
    return tw
  }

  let glow = 0
  if (b.kind === 'pulse') glow = 0.5 + 0.5 * Math.sin(t * Math.PI * 2 * 1.2)
  if (glow > 0) {
    ctx.shadowColor = 'rgba(255,255,255,0.85)'
    ctx.shadowBlur = 18 * s * glow
  }
  if (b.kind === 'tape') {
    ctx.beginPath()
    const sk = h * 0.28
    ctx.moveTo(sk, -h / 2)
    ctx.lineTo(w + sk, -h / 2)
    ctx.lineTo(w, h / 2)
    ctx.lineTo(0, h / 2)
    ctx.closePath()
    ctx.fillStyle = b.bg
    ctx.fill()
  } else {
    fillRoundRect(ctx, 0, -h / 2, w, h, h * 0.18, b.bg)
  }
  ctx.shadowBlur = 0
  let tx = padX + (b.kind === 'tape' ? h * 0.14 : 0)
  if (isLive) {
    const on = Math.sin(t * Math.PI * 2) > -0.2
    ctx.beginPath()
    ctx.arc(padX + dot / 2, 0, dot / 2, 0, Math.PI * 2)
    ctx.fillStyle = on ? '#FFFFFF' : 'rgba(255,255,255,0.35)'
    ctx.fill()
    if (on) {
      ctx.beginPath()
      ctx.arc(padX + dot / 2, 0, (dot / 2) * (1.4 + 0.6 * ((t * 1.5) % 1)), 0, Math.PI * 2)
      ctx.strokeStyle = `rgba(255,255,255,${0.5 * (1 - ((t * 1.5) % 1))})`
      ctx.lineWidth = 2 * s
      ctx.stroke()
    }
    tx += dot + h * 0.22
  }
  ctx.fillStyle = b.fg
  ctx.textBaseline = 'middle'
  ctx.fillText(b.text, tx, h * 0.04)
  ctx.restore()
  return w
}

function drawChip(ctx: Ctx, text: string, x: number, cy: number, h: number, bg: string, fg: string, appear: number) {
  ctx.save()
  ctx.globalAlpha *= appear
  ctx.font = bodyFont(700, h * 0.56)
  const w = ctx.measureText(text).width + h * 0.8
  const dx = (1 - ease.outCubic(appear)) * -20
  fillRoundRect(ctx, x + dx, cy - h / 2, w, h, h / 2, bg)
  ctx.fillStyle = fg
  ctx.textBaseline = 'middle'
  ctx.fillText(text, x + dx + h * 0.4, cy + h * 0.04)
  ctx.restore()
  return w
}

/** Round 27 ("lively" frames): a soft band of light that crosses `r` once every `every` s. */
function lightSweep(ctx: Ctx, r: Rect, t: number, every: number, delay: number, alpha = 0.22) {
  if (t < delay) return
  const p = ((t - delay) % every) / 1.1
  if (p >= 1) return
  const w = Math.max(r.h * 1.2, r.w * 0.16)
  const x = lerp(r.x - w * 1.5, r.x + r.w + w * 0.5, ease.inOutCubic(p))
  ctx.save()
  ctx.beginPath()
  ctx.rect(r.x, r.y, r.w, r.h)
  ctx.clip()
  const g = ctx.createLinearGradient(x, r.y, x + w, r.y + r.h * 0.6)
  g.addColorStop(0, 'rgba(255,255,255,0)')
  g.addColorStop(0.5, `rgba(255,255,255,${alpha})`)
  g.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = g
  ctx.fillRect(r.x, r.y, r.w, r.h)
  ctx.restore()
}

/**
 * Round 29: the frame is already in place on the very first frame of the
 * news (no black, so every preview and thumbnail shows the full design).
 * Entrance animations are drawn as if this many seconds had passed; the
 * opening movement is a colour bar running over the title and a light
 * sweep instead.
 */
export const FRAME_SETTLE = 1.6

function drawHeader(ctx: Ctx, env: DrawEnv, theme: Theme, r: Rect, t0: number) {
  const s0 = env.L.s
  const open = t0
  const t = t0 + FRAME_SETTLE
  // round 29: a taller band (frame.top) makes everything in it bigger, not just the title
  // r49: the part of the height added for a bigger title (titleGrow) goes to the title only
  // r50: judged from the band as it really is — a tall reel or a big footer can squeeze it
  const units = r.h / (210 * s0)
  const hk = clamp(Math.min(env.cfg.frame.top, units / titleGrow(env.cfg)), 1, 2.2)
  const s = s0 * (1 + (hk - 1) * 0.55)
  const badge = frameBadge(env, theme)
  const enter = win(t, 0, 0.5)
  // background wipes in from the left on the first frames of the video
  ctx.save()
  ctx.beginPath()
  ctx.rect(r.x, r.y, r.w * ease.outCubic(enter), r.h)
  ctx.clip()
  theme.headerBg(ctx, r, t, s)
  ctx.restore()
  if (enter < 1) {
    ctx.fillStyle = '#000'
    ctx.fillRect(r.x + r.w * ease.outCubic(enter), r.y, r.w * (1 - ease.outCubic(enter)), r.h)
  }
  const lively = env.cfg.frame.motion === 'lively'
  if (lively) lightSweep(ctx, r, t, 9, 2.2)
  else lightSweep(ctx, r, open + 0.9, 1000, 0, 0.18) // one soft sweep at the start

  const padX = 44 * s
  const rowCy = r.y + 50 * s
  const rowH = 48 * s
  let x = r.x + padX
  const minimal = env.cfg.frame.id === 'minimal'
  // room kept free for the campus frame's ribbons
  const fid = env.cfg.frame.id
  const extraR = !HEADER_ART
    ? 0
    : fid === 'campus'
      ? 170 * s
      : fid === 'national'
        ? Math.min(r.h * 0.9, 190 * s)
        : fid === 'weather' || fid === 'health' || fid === 'tech'
          ? Math.min(r.w * 0.3, r.h * 2.4 + (fid === 'health' ? r.h * 0.9 : 0))
          : fid === 'world'
            ? r.h * 1.5
            : theme.rightRoom
              ? Math.min(r.w * 0.3, r.h * theme.rightRoom)
              : 0
  if (minimal) {
    // accent bar left of the text block
    const bh = (r.h - 44 * s) * ease.outCubic(win(t, 0.15, 0.6))
    ctx.fillStyle = theme.accent
    ctx.fillRect(r.x + padX, r.y + 22 * s, 8 * s, bh)
    x += 26 * s
  }

  let hasRow = false
  if (badge) {
    const w = drawBadge(ctx, { ...theme, badge }, x, rowCy, rowH, t, s, win(t, 0.2, 0.55))
    x += w + 16 * s
    hasRow = true
  }
  if (env.kicker.trim()) {
    x += drawChip(ctx, env.kicker.trim(), x, rowCy, 40 * s, theme.kickerBg, theme.kickerFg, win(t, 0.3, 0.65)) + 16 * s
    hasRow = true
  }
  ctx.font = bodyFont(500, 26 * s)
  // round 29: the date only when it does not run into the badge / label (bigger bands, narrow reels)
  const dateFits = x + ctx.measureText(env.dateText).width + 12 * s < r.x + r.w - padX - extraR
  if (env.cfg.frame.date && env.dateText && dateFits) {
    ctx.save()
    ctx.globalAlpha *= win(t, 0.45, 0.8)
    ctx.font = bodyFont(500, 26 * s)
    ctx.fillStyle = theme.date
    ctx.textAlign = 'right'
    ctx.textBaseline = 'middle'
    ctx.fillText(env.dateText, r.x + r.w - padX - extraR, rowCy + 2 * s)
    ctx.restore()
    hasRow = true
  }

  // Title — one big line if it fits, else two smaller ones.
  const title = env.title.trim()
  if (!title) return
  const left = r.x + padX + (minimal ? 26 * s : 0)
  const maxW = r.x + r.w - padX - extraR - left
  const top = hasRow ? r.y + 84 * s : r.y + 18 * s
  const bottom = r.y + r.h - 20 * s
  const avail = bottom - top
  const font = env.cfg.frame.titleFont === 'display' ? (px: number) => `800 ${px}px ${FONT_DISPLAY}` : (px: number) => bodyFont(700, px)
  // the room the title would have at 100% (the band without the part added for a bigger title)
  const availBase = Math.max(avail * 0.35, avail - (r.h - 210 * s0 * Math.max(1, Math.min(env.cfg.frame.top, units))))
  const fit = headerFit(ctx, title, font, maxW, avail, availBase, s0, hk, env.cfg.frame.titleScale)
  const blockH = fit.lines.length * fit.lineHeight
  const y0 = top + (avail - blockH) / 2
  ctx.save()
  ctx.beginPath()
  ctx.rect(r.x, top - 6 * s, r.w, avail + 12 * s)
  ctx.clip()
  ctx.font = font(fit.size)
  ctx.fillStyle = theme.title
  ctx.textBaseline = 'middle'
  if (!lively) {
    fit.lines.forEach((line, i) => {
      const p = ease.outCubic(win(t, 0.35 + i * 0.1, 0.8 + i * 0.1))
      ctx.globalAlpha = p
      ctx.fillText(line, left, y0 + fit.lineHeight * (i + 0.5) + (1 - p) * fit.lineHeight * 0.8)
    })
    ctx.restore()
    return
  }
  // lively: a TV-style colour bar wipes across each line and leaves the text behind it
  // (round 29: the text is already there; the bar runs over it once at the start)
  fit.lines.forEach((line, i) => {
    const lw = Math.min(maxW, fit.widths[i])
    const cy = y0 + fit.lineHeight * (i + 0.5)
    const a = 0.25 + i * 0.12
    const grow = ease.outCubic(win(open, a, a + 0.32))
    const leave = ease.inOutCubic(win(open, a + 0.32, a + 0.62))
    ctx.fillStyle = theme.title
    ctx.fillText(line, left, cy)
    if (grow > 0 && leave < 1) {
      const x0 = left - 6 * s + (lw + 12 * s) * leave
      const x1 = left - 6 * s + (lw + 12 * s) * grow
      fillRoundRect(ctx, x0, cy - fit.lineHeight * 0.46, Math.max(0, x1 - x0), fit.lineHeight * 0.92, 4 * s, theme.accent)
    }
  })
  ctx.restore()
}

/**
 * r48 — the header title's size and line breaks, worked out once per title/size/width and then
 * reused: it used to be measured again on every frame (a few hundred measureText calls per frame,
 * 36,000 frames in a 20-minute video). `scale` is the publisher's size slider on top of the fit.
 */
const headerFitCache = new Map<string, { size: number; lines: string[]; lineHeight: number; widths: number[] }>()

/** The 100% title: the biggest size that shows the whole title in 1–4 lines (round 29 / r47 rules). */
function headerBaseFit(ctx: Ctx, title: string, font: (px: number) => string, maxW: number, avail: number, s0: number, hk: number) {
  let fit = fitText(ctx, title, font, maxW, 3, Math.min(54 * s0 * hk, avail / 2.2), 30 * s0)
  for (const n of [1, 2, 3, 4]) {
    const cap = n === 1 ? Math.min(68 * s0 * hk, avail * 0.8) : Math.min((n === 2 ? 58 : n === 3 ? 50 : 44) * s0 * hk, avail / (n * 1.15))
    const f2 = fitText(ctx, title, font, maxW, n, cap, Math.min(cap, (n === 1 ? 44 : 30) * s0))
    ctx.font = font(f2.size)
    const whole = f2.lines.length > 0 && !f2.lines[f2.lines.length - 1].endsWith('…') && f2.lines.every((l) => ctx.measureText(l).width <= maxW + 0.5)
    if (whole && f2.size > fit.size) fit = f2
  }
  return intoBox(ctx, title, font, maxW, avail, fit, s0)
}

/** Shrinks a fitted title until all its lines fit the band's height (6 lines at most). */
function intoBox(ctx: Ctx, title: string, font: (px: number) => string, maxW: number, avail: number, fit: { size: number; lines: string[]; lineHeight: number }, s0: number) {
  if (fit.lines.length * fit.lineHeight <= avail + 0.5) return fit
  const words = title.split(/\s+/).filter(Boolean)
  for (let size = fit.size * 0.96; size >= 14 * s0; size *= 0.96) {
    ctx.font = font(size)
    const lines = wrapWords(ctx, words, maxW)
    if (lines.length <= 6 && lines.length * size * 1.22 <= avail + 0.5 && lines.every((l) => ctx.measureText(l).width <= maxW + 0.5)) {
      return { size, lines, lineHeight: size * 1.22 }
    }
  }
  return fit
}

/**
 * r48 — the header title's size and line breaks, worked out once per title/size/width and then
 * reused (it used to be measured on every frame).
 * r50 (field report: "the title stops at a fixed edge, the letters don't grow"): the size slider
 * now multiplies the real 100% letter size. A bigger title wraps onto more lines (up to 6) and
 * uses the taller band; only when even that has no room does it settle at the biggest size that
 * fits. Before, the caps were scaled but the width still held the letters back.
 */
function headerFit(ctx: Ctx, title: string, font: (px: number) => string, maxW: number, avail: number, availBase: number, s0: number, hk: number, scale: number) {
  const k = scale > 0 ? scale : 1
  const key = `${font(10)}|${title}|${Math.round(maxW)}|${Math.round(avail)}|${Math.round(availBase)}|${s0.toFixed(4)}|${hk.toFixed(4)}|${k}`
  const hit = headerFitCache.get(key)
  if (hit) return hit
  const base = headerBaseFit(ctx, title, font, maxW, Math.min(avail, availBase), s0, hk)
  let fit = base
  if (Math.abs(k - 1) > 0.001) {
    const words = title.split(/\s+/).filter(Boolean)
    const target = base.size * k
    const floor = k > 1 ? base.size : target * 0.85
    const step = Math.max(0.5, (target - floor) / 24)
    let found: typeof base | null = null
    for (let size = target; size >= floor - 0.01; size -= step) {
      ctx.font = font(size)
      const lines = wrapWords(ctx, words, maxW)
      const lh = size * 1.22
      if (lines.length <= 6 && lines.length * lh <= avail + 0.5 && lines.every((l) => ctx.measureText(l).width <= maxW + 0.5)) {
        found = { size, lines, lineHeight: lh }
        break
      }
    }
    if (found) fit = found
  }
  // r50: never taller than the band (a long title in a reel used to spill over the top and bottom)
  fit = intoBox(ctx, title, font, maxW, avail, fit, s0)
  ctx.font = font(fit.size)
  const out = { size: fit.size, lines: fit.lines, lineHeight: fit.lineHeight, widths: fit.lines.map((l) => ctx.measureText(l).width) }
  if (headerFitCache.size > 200) headerFitCache.clear()
  headerFitCache.set(key, out)
  return out
}

/** Greedy word wrap (a single over-long word stays on its own line). */
function wrapWords(ctx: Ctx, words: string[], maxW: number) {
  const lines: string[] = []
  let cur = ''
  for (const w of words) {
    const t = cur ? `${cur} ${w}` : w
    if (!cur || ctx.measureText(t).width <= maxW) cur = t
    else {
      lines.push(cur)
      cur = w
    }
  }
  if (cur) lines.push(cur)
  return lines
}

// ---------------------------------------------------------------------------
// Footer band
// ---------------------------------------------------------------------------

function drawLabel(ctx: Ctx, text: string, r: Rect, bg: string, fg: string, s: number, appear: number, k = 1) {
  ctx.save()
  ctx.font = dispFont(800, Math.min(34 * s * k, r.h * 0.42))
  const w = ctx.measureText(text).width + 52 * s
  const shown = w * ease.outCubic(appear)
  ctx.beginPath()
  ctx.moveTo(r.x, r.y)
  ctx.lineTo(r.x + shown + 18 * s, r.y)
  ctx.lineTo(r.x + shown, r.y + r.h)
  ctx.lineTo(r.x, r.y + r.h)
  ctx.closePath()
  ctx.fillStyle = bg
  ctx.fill()
  ctx.clip()
  ctx.fillStyle = fg
  ctx.textBaseline = 'middle'
  ctx.fillText(text, r.x + 24 * s, r.y + r.h / 2 + 2 * s)
  ctx.restore()
  return w + 18 * s
}

/** Endless right-to-left scroll of `text` inside `r`. */
function scroll(ctx: Ctx, text: string, r: Rect, t: number, s: number, color: string, px: number, weight = 500) {
  ctx.save()
  ctx.beginPath()
  ctx.rect(r.x, r.y, r.w, r.h)
  ctx.clip()
  ctx.font = bodyFont(weight, px)
  ctx.fillStyle = color
  ctx.textBaseline = 'middle'
  const item = `${text}     ●     `
  const iw = ctx.measureText(item).width
  const speed = 120 * s
  const off = (t * speed) % iw
  for (let x = r.x + r.w * 0.35 - off; x < r.x + r.w; x += iw) {
    if (x + iw > r.x) ctx.fillText(item, x, r.y + r.h / 2 + 2 * s)
  }
  ctx.restore()
}

function drawFooter(ctx: Ctx, env: DrawEnv, theme: Theme, r: Rect, t0: number) {
  const s = env.L.s
  const f = env.cfg.frame
  const t = t0 + FRAME_SETTLE
  const enter = win(t, 0.1, 0.55)
  ctx.save()
  ctx.beginPath()
  const shown = r.w * ease.outCubic(enter)
  ctx.rect(r.x + r.w - shown, r.y, shown, r.h)
  ctx.clip()
  theme.footerBg(ctx, r, t, s)
  ctx.restore()
  if (enter < 1) {
    ctx.fillStyle = '#000'
    ctx.fillRect(r.x, r.y, r.w - shown, r.h)
  }
  const fade = win(t, 0.4, 0.8)
  const info = FRAMES.find((x) => x.id === f.id)
  // round 27: a taller footer (frame.bottom) gets bigger text
  const fk = clamp(r.h / (118 * s), 1, 1.8)
  const lively = f.motion === 'lively'

  if (f.footer === 'ad-image' && env.adImage) {
    ctx.save()
    ctx.globalAlpha = fade
    // r49: the whole banner shows (no cropping), on a soft blurred copy of itself
    drawPicture(ctx, env, env.adImage, r, 'blur')
    ctx.font = bodyFont(700, 18 * s)
    const tw = ctx.measureText('বিজ্ঞাপন').width + 16 * s
    fillRoundRect(ctx, r.x + 8 * s, r.y + 8 * s, tw, 28 * s, 6 * s, 'rgba(0,0,0,0.6)')
    ctx.fillStyle = '#fff'
    ctx.textBaseline = 'middle'
    ctx.fillText('বিজ্ঞাপন', r.x + 16 * s, r.y + 23 * s)
    ctx.restore()
    return
  }

  if (f.footer === 'brand') {
    ctx.save()
    ctx.globalAlpha = fade
    const lh = r.h * 0.46
    const lw = (env.logo.w / env.logo.h) * lh
    const plateX = r.x + 30 * s
    const dark = theme.tickerFg === '#FFFFFF' || theme.tickerFg === '#F8FAFC'
    if (dark) fillRoundRect(ctx, plateX - 14 * s, r.y + (r.h - lh) / 2 - 10 * s, lw + 28 * s, lh + 20 * s, (lh + 20 * s) / 2, '#FFFFFF')
    ctx.drawImage(env.logo.color, plateX, r.y + (r.h - lh) / 2, lw, lh)
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'right'
    ctx.font = bodyFont(700, 34 * s * fk)
    ctx.fillStyle = theme.tickerFg
    const site = env.website || 'meeha.news'
    ctx.fillText(site, r.x + r.w - 34 * s, r.y + r.h / 2)
    const siteW = ctx.measureText(site).width
    ctx.font = bodyFont(500, 26 * s * fk)
    const msg = 'সর্বশেষ সংবাদ পেতে ভিজিট করুন'
    const room = r.w - (plateX + lw + 40 * s - r.x) - siteW - 70 * s
    if (ctx.measureText(msg).width < room) {
      ctx.globalAlpha = fade * 0.8
      ctx.fillText(msg, r.x + r.w - 34 * s - siteW - 24 * s, r.y + r.h / 2 + 2 * s)
    }
    ctx.restore()
    if (lively) lightSweep(ctx, r, t, 11, 3, 0.16)
    return
  }

  const isAd = f.footer === 'ad-text'
  // r49: the ticker's label follows the publisher's own tag (a frame is not tied to one category)
  const ownTag = f.badgeMode === 'custom' && f.badge.trim() ? f.badge.trim() : ''
  const label = isAd ? 'বিজ্ঞাপন' : ownTag || (f.badgeMode === 'off' ? 'শিরোনাম' : info?.label ?? 'শিরোনাম')
  const lw = drawLabel(ctx, label, r, theme.labelBg, theme.labelFg, s, win(t, 0.3, 0.7), fk)
  if (lively) lightSweep(ctx, { x: r.x, y: r.y, w: lw, h: r.h }, t, 6, 1.5, 0.35)
  const text = (isAd ? f.adText : env.ticker).trim()
  if (!text) return
  const area = { x: r.x + lw + 8 * s, y: r.y, w: r.w - lw - 8 * s, h: r.h }
  const px = 36 * s * fk
  ctx.save()
  ctx.globalAlpha = fade
  ctx.font = bodyFont(isAd ? 700 : 500, px)
  if (isAd && ctx.measureText(text).width < area.w - 40 * s) {
    ctx.fillStyle = theme.tickerFg
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'center'
    ctx.fillText(text, area.x + area.w / 2, area.y + area.h / 2 + 2 * s)
  } else {
    scroll(ctx, text, area, t, s, theme.tickerFg, px, isAd ? 700 : 500)
  }
  ctx.restore()
}

/** Gold corner brackets around the video (বিশেষ প্রতিবেদন). */
function drawBrackets(ctx: Ctx, r: Rect, t: number, s: number, color: string) {
  const len = Math.min(r.w, r.h) * 0.09 * ease.outCubic(win(t, 0.3, 0.9))
  if (len <= 0) return
  const m = 22 * s
  ctx.save()
  ctx.strokeStyle = color
  ctx.lineWidth = 4 * s
  ctx.lineCap = 'square'
  const corners: [number, number, number, number][] = [
    [r.x + m, r.y + m, 1, 1],
    [r.x + r.w - m, r.y + m, -1, 1],
    [r.x + m, r.y + r.h - m, 1, -1],
    [r.x + r.w - m, r.y + r.h - m, -1, -1],
  ]
  for (const [x, y, dx, dy] of corners) {
    ctx.beginPath()
    ctx.moveTo(x, y + dy * len)
    ctx.lineTo(x, y)
    ctx.lineTo(x + dx * len, y)
    ctx.stroke()
  }
  ctx.restore()
}

// ---------------------------------------------------------------------------
// Corner logo
// ---------------------------------------------------------------------------

function shineOver(ctx: Ctx, env: DrawEnv, img: CanvasImageSource, x: number, y: number, w: number, h: number, p: number) {
  if (p <= 0 || p >= 1) return
  const c = env.scratch.shine
  const cw = Math.max(2, Math.ceil(w))
  const ch = Math.max(2, Math.ceil(h))
  if (c.width !== cw || c.height !== ch) {
    c.width = cw
    c.height = ch
  }
  const g = c.getContext('2d') as Ctx
  g.globalCompositeOperation = 'source-over'
  g.clearRect(0, 0, cw, ch)
  g.drawImage(img, 0, 0, cw, ch)
  g.globalCompositeOperation = 'source-in'
  const sx = lerp(-cw * 0.4, cw * 1.4, p)
  const gr = g.createLinearGradient(sx - ch, 0, sx + ch, ch)
  gr.addColorStop(0, 'rgba(255,255,255,0)')
  gr.addColorStop(0.5, 'rgba(255,255,255,0.85)')
  gr.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = gr
  g.fillRect(0, 0, cw, ch)
  ctx.drawImage(c as CanvasImageSource, x, y, w, h)
}

/**
 * Round 28 — the Meeha News watermark. A soft white logo (with the site
 * address under it) that never sits still long enough to become wallpaper:
 *
 * hop:     rests in one place for `every` s, drifting a little and breathing,
 *          then melts away and blooms up somewhere else (never twice in a
 *          row in the same place, never over the captions or the corner logo).
 * glide:   travels very slowly over the picture on a looping path.
 * corners: the four corners in turn, like a TV channel's mark.
 *
 * Each appearance carries one golden light sweep across the logo.
 * `t` = seconds of main content shown.
 */
const WM_SPOTS: [number, number][] = [
  [0.14, 0.14],
  [0.86, 0.14],
  [0.5, 0.1],
  [0.12, 0.46],
  [0.88, 0.46],
  [0.2, 0.72],
  [0.8, 0.72],
  [0.36, 0.3],
  [0.64, 0.3],
]
const WM_CORNERS: [number, number][] = [
  [0, 0],
  [1, 0],
  [1, 1],
  [0, 1],
]

export function drawWatermark(ctx: Ctx, env: DrawEnv, t: number) {
  const wm = env.cfg.watermark
  if (!wm.on) return
  const t0 = 1.5
  if (t < t0) return
  const lt = t - t0
  const v = env.L.video
  const short = Math.min(v.w, v.h)
  const h = (wm.size / 100) * short
  const lw = (env.logo.w / env.logo.h) * h
  const site = wm.site && env.website ? env.website.replace(/^https?:\/\//, '').replace(/\/$/, '') : ''
  const siteH = site ? h * 0.36 : 0
  const boxW = lw
  const boxH = h + (site ? siteH * 1.45 : 0)
  const m = short * 0.045
  // where its centre may go: inside the picture, above the caption zone
  const x0 = v.x + m + boxW / 2
  const x1 = v.x + v.w - m - boxW / 2
  const y0 = v.y + m + boxH / 2
  const y1 = Math.max(y0, v.y + v.h * 0.76 - boxH / 2)
  const yFull = Math.max(y0, v.y + v.h - m - boxH / 2)
  if (x1 <= x0) return
  const lg = env.cfg.logo
  const busyCorner = (nx: number, ny: number) => {
    if (!lg.on) return false
    const right = lg.corner === 'tr' || lg.corner === 'br'
    const bottom = lg.corner === 'br' || lg.corner === 'bl'
    return (right ? nx > 0.6 : nx < 0.4) && (bottom ? ny > 0.6 : ny < 0.4)
  }

  let cx: number
  let cy: number
  let alpha: number
  let grow = 1
  let sweep = -1
  const P = wm.every
  if (wm.style === 'glide') {
    // a slow looping (Lissajous) path; one lap = 6 × every
    const a = (lt / (P * 6)) * Math.PI * 2
    const nx = 0.5 + 0.5 * Math.sin(a * 2 + 0.6)
    const ny = 0.5 + 0.5 * Math.sin(a * 3)
    cx = lerp(x0, x1, nx)
    cy = lerp(y0, y1, ny)
    alpha = win(lt, 0, 1.2) * (0.78 + 0.22 * Math.sin(lt * 0.7))
    sweep = ((lt % P) / P) * 3 - 1 // one light sweep every `every` s
  } else {
    const n = Math.floor(lt / P)
    const local = lt - n * P
    const fade = Math.min(1.1, P * 0.18)
    let nx: number
    let ny: number
    if (wm.style === 'corners') {
      const free = WM_CORNERS.filter(([a, b]) => !busyCorner(a, b))
      ;[nx, ny] = free[n % free.length]
      cx = lerp(x0, x1, nx)
      cy = lerp(y0, yFull, ny)
    } else {
      // a fixed shuffle: the same video always looks the same, and no place repeats back to back
      const free = WM_SPOTS.filter(([a, b]) => !busyCorner(a, b))
      const pick = (i: number) => Math.floor(rnd(i * 7.31 + 3.7) * free.length) % free.length
      let k = pick(n)
      if (n > 0 && k === pick(n - 1)) k = (k + 1 + Math.floor(rnd(n * 1.9) * (free.length - 1))) % free.length
      ;[nx, ny] = free[k]
      // a gentle drift away from the centre of the picture while it rests
      const dir = Math.atan2(ny - 0.45, nx - 0.5) + (rnd(n * 3.3) - 0.5) * 1.2
      const drift = short * 0.035 * (local / P - 0.5)
      cx = lerp(x0, x1, nx) + Math.cos(dir) * drift
      cy = lerp(y0, y1, ny) + Math.sin(dir) * drift
    }
    const inP = ease.outCubic(win(local, 0, fade))
    const outP = win(local, P - fade, P)
    alpha = inP * (1 - ease.inOutCubic(outP))
    // blooms up from a little smaller, and shrinks a touch as it melts away
    grow = 0.86 + 0.14 * inP - 0.06 * outP + 0.015 * Math.sin(local * 1.6)
    sweep = win(local, fade + 0.3, fade + 1.6)
  }
  cx = clamp(cx, x0, x1)
  cy = clamp(cy, y0, yFull)
  alpha *= wm.opacity
  if (alpha <= 0.005) return

  ctx.save()
  ctx.translate(cx, cy)
  ctx.scale(grow, grow)
  ctx.globalAlpha = alpha
  ctx.shadowColor = 'rgba(0,0,0,0.45)'
  ctx.shadowBlur = h * 0.28
  ctx.shadowOffsetY = h * 0.04
  const lx = -lw / 2
  const ly = -boxH / 2
  ctx.drawImage(env.logo.white, lx, ly, lw, h)
  if (site) {
    ctx.font = bodyFont(600, siteH)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'top'
    ctx.fillStyle = '#FFFFFF'
    ctx.fillText(site, 0, ly + h + siteH * 0.35, lw * 1.2)
  }
  ctx.shadowColor = 'transparent'
  // the golden light sweep, clipped to the logo's own shapes
  if (sweep > 0 && sweep < 1) {
    const c = env.scratch.shine
    const cw = Math.max(2, Math.ceil(lw))
    const ch = Math.max(2, Math.ceil(h))
    if (c.width !== cw || c.height !== ch) {
      c.width = cw
      c.height = ch
    }
    const g = c.getContext('2d') as Ctx
    g.globalCompositeOperation = 'source-over'
    g.clearRect(0, 0, cw, ch)
    g.drawImage(env.logo.white, 0, 0, cw, ch)
    g.globalCompositeOperation = 'source-in'
    const sx = lerp(-cw * 0.3, cw * 1.3, ease.inOutCubic(sweep))
    const gr = g.createLinearGradient(sx - ch * 0.9, 0, sx + ch * 0.9, ch)
    gr.addColorStop(0, 'rgba(255,194,14,0)')
    gr.addColorStop(0.5, 'rgba(255,214,90,1)')
    gr.addColorStop(1, 'rgba(255,194,14,0)')
    g.fillStyle = gr
    g.fillRect(0, 0, cw, ch)
    ctx.globalAlpha = Math.min(1, alpha * 1.9)
    ctx.drawImage(c as CanvasImageSource, lx, ly, lw, h)
  }
  ctx.restore()
}

/**
 * The corner logo over the video. `t` = seconds of main content shown.
 *
 * reveal: the round "M" stays; every `every` s the pill opens and the full
 *         wordmark slides out of it, a light runs across, and it closes.
 * spin:   the "M" alone, coin-flipping every `every` s.
 * pulse:  the full logo, with a light sweep + small bounce every `every` s.
 * static: the full logo, fading in once.
 */
/** r49 — which corner the client's ad takes ('auto' = the logo's side mirrored). */
export function cornerAdCorner(cfg: EditConfig): 'tr' | 'tl' | 'br' | 'bl' {
  const c = cfg.cornerAd.corner
  if (c !== 'auto') return c
  if (!cfg.logo.on) return 'tl'
  const lc = cfg.logo.corner
  return lc === 'tr' ? 'tl' : lc === 'tl' ? 'tr' : lc === 'br' ? 'bl' : 'br'
}

/** Cut a line to `maxW` with an ellipsis. */
function fitLine(ctx: Ctx, s: string, maxW: number) {
  if (ctx.measureText(s).width <= maxW) return s
  let t = s
  while (t.length > 1 && ctx.measureText(t + '…').width > maxW) t = t.slice(0, -1)
  return t.trimEnd() + '…'
}

/** Split a headline into two balanced lines at a word gap. */
function twoLines(ctx: Ctx, s: string): [string, string] {
  const words = s.split(/\s+/).filter(Boolean)
  if (words.length < 2) return [s, '']
  let best: [string, string] = [s, '']
  let bestW = Infinity
  for (let i = 1; i < words.length; i++) {
    const l1 = words.slice(0, i).join(' ')
    const l2 = words.slice(i).join(' ')
    const w = Math.max(ctx.measureText(l1).width, ctx.measureText(l2).width)
    if (w < bestW) {
      bestW = w
      best = [l1, l2]
    }
  }
  return best
}

interface CornerText {
  lines: string[]
  fs: number
  sub: string
  subFs: number
  w: number
}

/** Lay out the headline side of the corner ad inside a box of height `boxH`, at most `maxW` wide. */
function cornerAdText(ctx: Ctx, title: string, sub: string, boxH: number, maxW: number, lead: number): CornerText {
  const padX = boxH * 0.2
  const room = maxW - padX * 2 - lead
  let lines = [title]
  let fs = boxH * (sub ? 0.36 : 0.44)
  const subFs = boxH * 0.24
  ctx.font = bodyFont(800, fs)
  if (!sub && ctx.measureText(title).width > room) {
    // a long headline: two lines first, then smaller letters
    fs = boxH * 0.3
    ctx.font = bodyFont(800, fs)
    const two = twoLines(ctx, title)
    lines = two[1] ? two : [title]
  }
  let tw = Math.max(...lines.map((l) => ctx.measureText(l).width))
  if (tw > room) {
    fs = Math.max(fs * 0.7, fs * (room / tw))
    ctx.font = bodyFont(800, fs)
  }
  lines = lines.map((l) => fitLine(ctx, l, room))
  tw = Math.max(...lines.map((l) => ctx.measureText(l).width))
  let sw = 0
  let subLine = ''
  if (sub) {
    ctx.font = bodyFont(600, subFs)
    subLine = fitLine(ctx, sub, room)
    sw = ctx.measureText(subLine).width
  }
  return { lines, fs, sub: subLine, subFs, w: Math.min(maxW, Math.max(tw, sw) + padX * 2 + lead) }
}

/**
 * r49 — the client's small ad in a corner of the picture, opposite the logo: a transparent PNG
 * logo or a short banner, on a white card (or bare), with a tiny "বিজ্ঞাপন" tag. It comes in
 * softly, and in 'cycle' mode shows for `stay` seconds every `every` seconds.
 * r49.1 — the box can also carry the ad's headline (and a second line): image and headline take
 * turns in the same box every `swap` seconds (flip / roll / fade), over and over through the
 * video. With no image it shows only the headline.
 */
export function drawCornerAd(ctx: Ctx, env: DrawEnv, t: number) {
  const ca = env.cfg.cornerAd
  const clip = env.cornerClip && env.cornerClip.frames.length ? env.cornerClip : null
  const pic = clip ? adClipFrame(clip, 0) : env.cornerAd && env.cornerAd.w > 0 && env.cornerAd.h > 0 ? env.cornerAd : null
  const title = ca.text.trim()
  if (!ca.on || (!pic && !title)) return
  const t0 = 1
  if (t < t0) return
  const lt = t - t0
  let vis = win(lt, 0, 0.6)
  let faceT = lt
  if (ca.show === 'cycle') {
    const c = lt % Math.max(ca.every, ca.stay + 2)
    vis = Math.min(win(c, 0, 0.6), 1 - win(c, ca.stay, ca.stay + 0.6))
    faceT = c
  }
  if (vis <= 0) return
  const v = env.L.video
  const short = Math.min(v.w, v.h)
  const maxW = v.w * 0.42
  let h = (ca.size / 100) * short
  let w = pic ? (pic.w / pic.h) * h : 0
  if (w > maxW) {
    h *= maxW / w
    w = maxW
  }
  // the box keeps one height for both sides; the headline side needs a plate even when the image has none
  const pad = ca.plate || !pic ? h * 0.14 : 0
  const boxH = Math.max(h + pad * 2, (ca.size / 100) * short * 1.1)
  const m = short * 0.035
  const corner = cornerAdCorner(env.cfg)
  const right = corner === 'tr' || corner === 'br'
  const bottom = corner === 'br' || corner === 'bl'
  const tagH = ca.label ? Math.max(10, boxH * 0.2, short * 0.022) : 0
  const lead = boxH * 0.1 + boxH * 0.12
  const txt = title ? cornerAdText(ctx, title, ca.sub.trim(), boxH, maxW, lead) : null

  type Face = 'img' | 'text'
  const faces: Face[] = []
  if (pic) faces.push('img')
  if (txt) faces.push('text')
  const faceW = (f: Face) => (f === 'img' ? w + pad * 2 : txt!.w)

  // which side shows now, and how far the turn to it has gone
  const D = 0.6
  let cur: Face = faces[0]
  let prev: Face = faces[0]
  let tp = 1
  let since = faceT
  if (faces.length === 2) {
    const k = Math.floor(faceT / ca.swap)
    since = faceT - k * ca.swap
    cur = faces[k % 2]
    prev = faces[(k + 1) % 2]
    tp = k === 0 ? 1 : Math.min(1, since / D)
  }
  const turning = tp < 1
  const te = ease.inOutCubic(tp)

  let push = 0
  if (env.cfg.logo.on && env.cfg.logo.corner === corner) push = (env.cfg.logo.size / 100) * short * (env.cfg.logo.plate ? 1.52 : 1) + m * 0.5
  const by = bottom ? v.y + v.h - m - boxH - push - tagH : v.y + m + push
  const edge = right ? v.x + v.w - m : v.x + m
  const xFor = (bw: number) => (right ? edge - bw : edge)
  const radius = Math.min(boxH * 0.18, 14 * env.L.s)
  const plated = (f: Face) => f === 'text' || ca.plate

  const card = (f: Face, x: number, bw: number, y: number, alpha: number) => {
    if (alpha <= 0) return
    ctx.save()
    ctx.globalAlpha *= alpha
    if (plated(f)) {
      ctx.shadowColor = 'rgba(0,0,0,0.28)'
      ctx.shadowBlur = boxH * 0.16
      ctx.shadowOffsetY = boxH * 0.04
      fillRoundRect(ctx, x, y, bw, boxH, radius, ca.plate ? '#FFFFFF' : 'rgba(10,14,22,0.78)')
      ctx.shadowColor = 'transparent'
      ctx.shadowBlur = 0
      ctx.shadowOffsetY = 0
    }
    if (f === 'img' && pic) {
      if (!ca.plate) {
        ctx.shadowColor = 'rgba(0,0,0,0.45)'
        ctx.shadowBlur = h * 0.12
      }
      // a moving ad plays on a loop from the moment the box comes in
      const fp = clip ? adClipFrame(clip, faceT) : pic
      ctx.drawImage(fp.src, x + (bw - w) / 2, y + (boxH - h) / 2, w, h)
      ctx.shadowColor = 'transparent'
      ctx.shadowBlur = 0
    } else if (f === 'text' && txt) {
      const padX = boxH * 0.2
      const barW = boxH * 0.1
      fillRoundRect(ctx, x + padX * 0.7, y + boxH * 0.2, barW, boxH * 0.6, barW / 2, ca.accent)
      const tx = x + padX * 0.7 + barW + boxH * 0.12
      const lh = txt.fs * 1.18
      const blockH = txt.lines.length * lh + (txt.sub ? txt.subFs * 1.25 : 0)
      let ty = y + (boxH - blockH) / 2
      ctx.textBaseline = 'middle'
      ctx.fillStyle = ca.plate ? '#111827' : '#FFFFFF'
      ctx.font = bodyFont(800, txt.fs)
      for (const l of txt.lines) {
        ctx.fillText(l, tx, ty + lh * 0.55)
        ty += lh
      }
      if (txt.sub) {
        ctx.font = bodyFont(600, txt.subFs)
        ctx.fillStyle = ca.plate ? ca.accent : 'rgba(255,255,255,0.85)'
        ctx.fillText(txt.sub, tx, ty + txt.subFs * 0.68)
      }
    }
    // a light shine passes over the box once each time a side settles
    const sp = (since - D) / 0.9
    if (faces.length === 2 && sp > 0 && sp < 1 && plated(f)) {
      ctx.save()
      ctx.beginPath()
      ctx.roundRect(x, y, bw, boxH, radius)
      ctx.clip()
      const sx = x - boxH + (bw + boxH * 2) * ease.inOutCubic(sp)
      const g = ctx.createLinearGradient(sx - boxH * 0.6, y, sx + boxH * 0.6, y + boxH)
      g.addColorStop(0, 'rgba(255,255,255,0)')
      g.addColorStop(0.5, ca.plate ? 'rgba(255,255,255,0.55)' : 'rgba(255,255,255,0.18)')
      g.addColorStop(1, 'rgba(255,255,255,0)')
      ctx.fillStyle = g
      ctx.fillRect(x, y, bw, boxH)
      ctx.restore()
    }
    ctx.restore()
  }

  ctx.save()
  const ve = ease.outCubic(vis)
  ctx.globalAlpha = ca.opacity * ve
  let bw = faceW(cur)
  if (ca.anim === 'flip') {
    // the whole card turns round its middle; it pops in at the start
    const half = tp < 0.5
    const f = turning && half ? prev : cur
    bw = faceW(f)
    const x = xFor(bw)
    const sx = turning ? Math.max(0.02, Math.abs(Math.cos(Math.PI * tp))) : 1
    const pop = vis < 1 ? 0.6 + 0.4 * ease.outBack(vis) : 1
    const cx = x + bw / 2
    const cy = by + boxH / 2
    ctx.save()
    ctx.translate(cx, cy)
    ctx.scale(sx * pop, pop)
    ctx.translate(-cx, -cy)
    card(f, x, bw, by, 1)
    ctx.restore()
  } else {
    const slide = ca.anim === 'roll' ? (1 - ve) * (right ? 1 : -1) * short * 0.04 : 0
    ctx.translate(slide, 0)
    bw = turning ? faceW(prev) + (faceW(cur) - faceW(prev)) * te : faceW(cur)
    const x = xFor(bw)
    if (!turning) card(cur, x, bw, by, 1)
    else if (ca.anim === 'roll') {
      ctx.save()
      ctx.beginPath()
      ctx.rect(x - boxH, by, bw + boxH * 2, boxH)
      ctx.clip()
      card(prev, x, bw, by - boxH * te, 1 - te)
      card(cur, x, bw, by + boxH * (1 - te), te)
      ctx.restore()
    } else {
      card(prev, x, bw, by, 1 - te)
      card(cur, x, bw, by, te)
    }
  }
  if (ca.label) {
    ctx.font = bodyFont(700, tagH * 0.72)
    const tw = ctx.measureText('বিজ্ঞাপন').width + tagH * 0.7
    const tx = right ? edge - tw : edge
    const ty = by + boxH + tagH * 0.18
    fillRoundRect(ctx, tx, ty, tw, tagH, tagH * 0.3, 'rgba(0,0,0,0.55)')
    ctx.fillStyle = '#FFFFFF'
    ctx.textBaseline = 'middle'
    ctx.fillText('বিজ্ঞাপন', tx + tagH * 0.35, ty + tagH * 0.54)
  }
  ctx.restore()
}

export function drawLogoBug(ctx: Ctx, env: DrawEnv, t: number) {
  const lg = env.cfg.logo
  if (!lg.on) return
  const v = env.L.video
  const short = Math.min(v.w, v.h)
  const h = (lg.size / 100) * short
  const scale = h / env.logo.h
  const fullW = env.logo.w * scale
  const markW = env.logo.markW * scale
  const splittable = env.logo.markW < env.logo.w
  const pad = lg.plate ? h * 0.26 : 0
  const m = short * 0.035
  const right = lg.corner === 'tr' || lg.corner === 'br'
  const bottom = lg.corner === 'br' || lg.corner === 'bl'
  const img = lg.plate ? env.logo.color : env.logo.white

  const t0 = 0.6
  if (t < t0) return
  const lt = t - t0
  const appear = win(lt, 0, 0.5)
  const P = lg.every

  // How open the wordmark is (0 = mark only, 1 = full logo).
  let open = 1
  let shine = 0
  let rot = 0
  let bounce = 1
  if (lg.style === 'reveal' && splittable) {
    const c = lt % P
    const first = lt < P
    const o0 = first ? 0.55 : 0
    open = ease.inOutCubic(win(c, o0, o0 + 0.6)) * (1 - ease.inOutCubic(win(c, o0 + 4, o0 + 4.6)))
    shine = win(c, o0 + 1.1, o0 + 1.9)
  } else if (lg.style === 'spin' && splittable) {
    open = 0
    const c = lt % P
    rot = c > 1.2 && c < 2.1 ? ease.inOutCubic(win(c, 1.2, 2.1)) : 0
  } else if (lg.style === 'pulse') {
    const c = lt % P
    shine = win(c, 1, 1.8)
    bounce = 1 + 0.06 * Math.sin(Math.PI * win(c, 1, 1.5))
  }
  if (!splittable) open = 1

  const innerW = markW + (fullW - markW) * open
  const boxW = innerW + pad * 2
  const boxH = h + pad * 2
  const bx = right ? v.x + v.w - m - boxW : v.x + m
  const by = bottom ? v.y + v.h - m - boxH : v.y + m

  ctx.save()
  ctx.globalAlpha = lg.opacity * ease.outCubic(appear)
  const pop = ease.outBack(appear) * bounce
  const ox = right ? bx + boxW - boxH / 2 : bx + boxH / 2
  const oy = by + boxH / 2
  ctx.translate(ox, oy)
  ctx.scale(pop, pop)
  ctx.translate(-ox, -oy)

  if (lg.plate) {
    ctx.shadowColor = 'rgba(0,0,0,0.28)'
    ctx.shadowBlur = 14 * env.L.s
    ctx.shadowOffsetY = 3 * env.L.s
    fillRoundRect(ctx, bx, by, boxW, boxH, boxH / 2, '#FFFFFF')
    ctx.shadowColor = 'transparent'
  } else {
    ctx.shadowColor = 'rgba(0,0,0,0.45)'
    ctx.shadowBlur = 10 * env.L.s
  }

  const ix = bx + pad
  const iy = by + pad
  // wordmark, clipped to the open part of the pill
  if (open > 0.001 && splittable) {
    ctx.save()
    ctx.beginPath()
    ctx.rect(ix + markW * 0.5, by, innerW - markW * 0.5, boxH)
    ctx.clip()
    const wx = env.logo.wordX
    const shift = (1 - open) * -(fullW - markW) * 0.35
    ctx.globalAlpha *= ease.inCubic(open) * 0.6 + 0.4 * open
    ctx.drawImage(img, wx, 0, env.logo.w - wx, env.logo.h, ix + wx * scale + shift, iy, (env.logo.w - wx) * scale, h)
    ctx.restore()
  }
  // the mark (or the whole logo when it can't be split)
  if (splittable) {
    ctx.save()
    const cx = ix + markW / 2
    const cy = iy + h / 2
    ctx.translate(cx, cy)
    if (rot > 0) ctx.scale(Math.cos(rot * Math.PI * 2), 1)
    if (lt < 0.5) ctx.rotate((1 - ease.outCubic(appear)) * -Math.PI)
    ctx.drawImage(img, 0, 0, env.logo.markW, env.logo.h, -markW / 2, -h / 2, markW, h)
    ctx.restore()
  } else {
    ctx.drawImage(img, ix, iy, fullW, h)
  }
  ctx.shadowColor = 'transparent'
  if (shine > 0 && shine < 1) shineOver(ctx, env, img, ix, iy, innerW >= fullW - 1 ? fullW : innerW, h, shine)
  ctx.restore()
}

// ---------------------------------------------------------------------------
// Captions & credits (name plate / credit tag / subtitle)
// ---------------------------------------------------------------------------

/**
 * Draws one caption; returns the height it takes so several captions at the
 * same position stack instead of overlapping. `local` = seconds since it
 * appeared, `dur` = how long it stays (already resolved for "till the end").
 */
export function drawCaption(ctx: Ctx, env: DrawEnv, c: Caption, local: number, dur: number, accent: string, stack: number): number {
  const v = env.L.video
  const s = (Math.min(v.w, v.h) / 1080) * env.L.k
  const inP = win(local, 0, 0.6)
  const outP = win(local, dur - 0.45, dur)
  if (outP >= 1) return 0
  const close = ease.inCubic(outP)
  const margin = Math.max(40 * s, Math.min(v.w, v.h) * 0.045)
  const top = c.pos === 'tl' || c.pos === 'tr'
  const right = c.pos === 'br' || c.pos === 'tr'
  const centre = c.pos === 'bc'
  const maxW = v.w * (centre ? 0.88 : 0.78)
  // keep clear of the corner logo when it sits in the same corner
  const lg = env.cfg.logo
  const logoHere = lg.on && ((top && c.pos[0] === lg.corner[0] && c.pos[1] === lg.corner[1]) || (!top && !centre && c.pos === lg.corner))
  const logoGap = logoHere ? (lg.size / 100) * Math.min(v.w, v.h) * 1.55 + 10 * s : 0

  if (isLowerThird(c.style)) return drawLowerThird(ctx, env, c, local, dur, accent, stack, logoGap)
  ctx.save()
  if (c.style === 'tag' || c.style === 'location') {
    const pin = c.style === 'location'
    const h = (pin ? 56 : 50) * s
    ctx.font = bodyFont(700, (pin ? 30 : 27) * s)
    const pinW = pin ? 40 * s : 0
    const tw = Math.min(maxW - 46 * s - pinW, ctx.measureText(c.text).width)
    const w = tw + 46 * s + pinW
    const shown = w * ease.outCubic(win(inP, 0, 0.7)) * (1 - close)
    const x = right ? v.x + v.w - margin - shown : centre ? v.x + (v.w - shown) / 2 : v.x + margin
    const y = top ? v.y + margin + logoGap + stack : v.y + v.h - margin - h - stack - logoGap
    if (shown > 1) {
      ctx.globalAlpha = clamp(inP * 2) * (1 - close)
      fillRoundRect(ctx, x, y, shown, h, 10 * s, 'rgba(10,14,24,0.72)')
      ctx.fillStyle = accent
      ctx.fillRect(right ? x + shown - 6 * s : x, y + 10 * s, 6 * s, h - 20 * s)
      ctx.beginPath()
      ctx.rect(x, y, shown, h)
      ctx.clip()
      const bx = right ? x + shown - w : x
      if (pin) {
        // map pin: a red drop with a white hole, bouncing in once
        const drop = ease.outBack(win(inP, 0.25, 0.8))
        const px = bx + 24 * s + 13 * s
        const py = y + h / 2 - 3 * s - (1 - drop) * 14 * s
        const pr = 11 * s
        ctx.fillStyle = '#EF4444'
        ctx.beginPath()
        ctx.arc(px, py - 2 * s, pr, Math.PI * 0.85, Math.PI * 2.15)
        ctx.lineTo(px, py + pr * 1.55)
        ctx.closePath()
        ctx.fill()
        ctx.fillStyle = '#FFFFFF'
        ctx.beginPath()
        ctx.arc(px, py - 2 * s, pr * 0.42, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.fillStyle = '#FFFFFF'
      ctx.textBaseline = 'middle'
      ctx.fillText(c.text, bx + 24 * s + pinW, y + h / 2 + 2 * s, tw)
    }
    ctx.restore()
    return h + 12 * s
  }

  if (c.style === 'quote') {
    const qMaxW = v.w * (centre ? 0.86 : 0.74)
    const fit = fitText(ctx, c.text, (px) => bodyFont(700, px), qMaxW - 120 * s, 3, 42 * s, 28 * s, 1.3)
    const who = c.sub.trim()
    const whoH = who ? 44 * s : 0
    const h = fit.lines.length * fit.lineHeight + whoH + 52 * s
    ctx.font = bodyFont(700, fit.size)
    let tw = Math.max(...fit.lines.map((l) => ctx.measureText(l).width))
    if (who) {
      ctx.font = bodyFont(500, 27 * s)
      tw = Math.max(tw, ctx.measureText(`— ${who}`).width)
    }
    const w = Math.min(qMaxW, tw + 120 * s)
    const x = centre ? v.x + (v.w - w) / 2 : right ? v.x + v.w - margin - w : v.x + margin
    const y = top ? v.y + margin + logoGap + stack : v.y + v.h - margin - h - stack
    const a = ease.outCubic(win(inP, 0, 0.5)) * (1 - close)
    ctx.globalAlpha = a
    ctx.translate(0, (1 - a) * 20 * s)
    fillRoundRect(ctx, x, y, w, h, 16 * s, 'rgba(10,14,24,0.8)')
    ctx.fillStyle = accent
    ctx.fillRect(x, y + 14 * s, 7 * s, h - 28 * s)
    // the big opening quote mark pops in
    const q = ease.outBack(win(inP, 0.15, 0.6))
    ctx.save()
    ctx.translate(x + 52 * s, y + 46 * s)
    ctx.scale(q, q)
    ctx.font = dispFont(800, 110 * s)
    ctx.fillStyle = accent
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('“', 0, 26 * s)
    ctx.restore()
    ctx.font = bodyFont(700, fit.size)
    ctx.fillStyle = '#FFFFFF'
    ctx.textBaseline = 'middle'
    fit.lines.forEach((l, i) => {
      const p = ease.outCubic(win(inP, 0.2 + i * 0.12, 0.7 + i * 0.12))
      ctx.globalAlpha = a * p
      ctx.fillText(l, x + 92 * s, y + 26 * s + fit.lineHeight * (i + 0.5))
    })
    if (who) {
      ctx.globalAlpha = a * win(inP, 0.5, 0.9)
      ctx.font = bodyFont(500, 27 * s)
      ctx.fillStyle = '#CBD5E1'
      ctx.fillText(`— ${who}`, x + 92 * s, y + 26 * s + fit.lines.length * fit.lineHeight + whoH / 2)
    }
    ctx.restore()
    return h + 14 * s
  }

  if (c.style === 'subtitle') {
    const fit = fitText(ctx, c.text, (px) => bodyFont(700, px), maxW - 48 * s, 2, 44 * s, 30 * s, 1.3)
    const h = fit.lines.length * fit.lineHeight + 26 * s
    ctx.font = bodyFont(700, fit.size)
    const w = Math.max(...fit.lines.map((l) => ctx.measureText(l).width)) + 48 * s
    const x = centre ? v.x + (v.w - w) / 2 : right ? v.x + v.w - margin - w : v.x + margin
    const y = top ? v.y + margin + logoGap + stack : v.y + v.h - margin - h - stack
    ctx.globalAlpha = ease.outCubic(win(inP, 0, 0.5)) * (1 - close)
    ctx.translate(0, (1 - ease.outCubic(win(inP, 0, 0.5))) * 16 * s)
    fillRoundRect(ctx, x, y, w, h, 10 * s, 'rgba(0,0,0,0.68)')
    ctx.fillStyle = '#FFFFFF'
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'center'
    fit.lines.forEach((l, i) => ctx.fillText(l, x + w / 2, y + 13 * s + fit.lineHeight * (i + 0.5) + 2 * s))
    ctx.restore()
    return h + 12 * s
  }

  // name plate
  const nameH = 64 * s
  const roleH = c.sub.trim() ? 46 * s : 0
  const total = nameH + roleH
  const y = top ? v.y + margin + logoGap + stack : v.y + v.h - Math.max(60 * s, v.h * 0.08) - total - stack
  ctx.font = bodyFont(700, 38 * s)
  const nameW = Math.min(maxW, ctx.measureText(c.text).width + 52 * s)
  ctx.font = bodyFont(500, 27 * s)
  const roleW = Math.min(maxW, ctx.measureText(c.sub).width + 44 * s)
  const boxW = Math.max(nameW, roleW)
  const x = right ? v.x + v.w - margin - boxW - 10 * s : centre ? v.x + (v.w - boxW) / 2 - 5 * s : v.x + margin
  const barH = total * ease.outCubic(win(inP, 0, 0.4)) * (1 - close)
  ctx.fillStyle = accent
  ctx.fillRect(x, y + total - barH, 10 * s, barH)
  const nw = nameW * ease.outCubic(win(inP, 0.15, 0.7)) * (1 - close)
  if (nw > 1) {
    ctx.save()
    ctx.shadowColor = 'rgba(0,0,0,0.25)'
    ctx.shadowBlur = 12 * s
    ctx.fillStyle = '#FFFFFF'
    ctx.fillRect(x + 10 * s, y, nw, nameH)
    ctx.restore()
    ctx.save()
    ctx.beginPath()
    ctx.rect(x + 10 * s, y, nw, nameH)
    ctx.clip()
    ctx.font = bodyFont(700, 38 * s)
    ctx.fillStyle = '#0B1220'
    ctx.textBaseline = 'middle'
    ctx.fillText(c.text, x + 34 * s, y + nameH / 2 + 2 * s, maxW - 52 * s)
    ctx.restore()
  }
  const rw = roleW * ease.outCubic(win(inP, 0.3, 0.85)) * (1 - close)
  if (roleH && rw > 1) {
    ctx.fillStyle = BRAND.blue
    ctx.fillRect(x + 10 * s, y + nameH, rw, roleH)
    ctx.beginPath()
    ctx.rect(x + 10 * s, y + nameH, rw, roleH)
    ctx.clip()
    ctx.font = bodyFont(500, 27 * s)
    ctx.fillStyle = '#FFFFFF'
    ctx.textBaseline = 'middle'
    ctx.fillText(c.sub, x + 32 * s, y + nameH + roleH / 2 + 2 * s, maxW - 44 * s)
  }
  ctx.restore()
  return total + 16 * s
}

// ---------------------------------------------------------------------------
// Full-screen scenes (intros, outro, ad-break cards)
// ---------------------------------------------------------------------------

function bokeh(ctx: Ctx, W: number, H: number, t: number, s: number, n = 16, color = '255,255,255') {
  for (let i = 0; i < n; i++) {
    const r = (40 + rnd(i) * 140) * s
    const x = rnd(i + 50) * W + Math.sin(t * 0.4 + i) * 30 * s
    const y = ((rnd(i + 99) * (H + 2 * r) - t * (14 + rnd(i + 7) * 26) * s) % (H + 2 * r) + H + 2 * r) % (H + 2 * r) - r
    const a = 0.035 + rnd(i + 3) * 0.06
    const g = ctx.createRadialGradient(x, y, 0, x, y, r)
    g.addColorStop(0, `rgba(${color},${a})`)
    g.addColorStop(0.7, `rgba(${color},${a * 0.6})`)
    g.addColorStop(1, `rgba(${color},0)`)
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
  }
}

function blackFade(ctx: Ctx, W: number, H: number, a: number) {
  if (a <= 0) return
  ctx.fillStyle = `rgba(0,0,0,${clamp(a)})`
  ctx.fillRect(0, 0, W, H)
}

function logoPill(ctx: Ctx, env: DrawEnv, cx: number, cy: number, h: number, appear: number) {
  if (appear <= 0) return
  const lw = (env.logo.w / env.logo.h) * h
  const pad = h * 0.32
  ctx.save()
  ctx.translate(cx, cy)
  const sc = ease.outBack(clamp(appear))
  ctx.scale(sc, sc)
  ctx.shadowColor = 'rgba(0,0,0,0.25)'
  ctx.shadowBlur = h * 0.5
  fillRoundRect(ctx, -lw / 2 - pad, -h / 2 - pad, lw + pad * 2, h + pad * 2, h / 2 + pad, '#FFFFFF')
  ctx.shadowColor = 'transparent'
  ctx.drawImage(env.logo.color, -lw / 2, -h / 2, lw, h)
  ctx.restore()
}

/** r50 — an intro scene's big word follows the frame tag the publisher wrote (else its own word). */
function introTag(env: DrawEnv, own: string) {
  const f = env.cfg.frame
  return f.badgeMode === 'custom' && f.badge.trim() ? f.badge.trim() : own
}

function sceneBreaking(ctx: Ctx, env: DrawEnv, t: number, dur: number) {
  const brk = introTag(env, 'ব্রেকিং')
  const { W, H } = env.L
  const s = Math.min(W, H) / 1080
  const cx = W / 2
  const cy = H * 0.46
  const exit = win(t, dur - 0.45, dur)
  ctx.save()
  const zoom = 1 + 0.12 * ease.inCubic(exit)
  ctx.translate(cx, cy)
  ctx.scale(zoom, zoom)
  ctx.translate(-cx, -cy)

  const bg = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.hypot(W, H) * 0.6)
  bg.addColorStop(0, '#E3262B')
  bg.addColorStop(1, '#6E070B')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, W, H)
  // rotating rays
  ctx.save()
  ctx.translate(cx, cy)
  ctx.rotate(t * 0.25)
  const R = Math.hypot(W, H)
  for (let i = 0; i < 18; i++) {
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.arc(0, 0, R, (i / 18) * Math.PI * 2, ((i + 0.5) / 18) * Math.PI * 2)
    ctx.closePath()
    ctx.fillStyle = 'rgba(255,255,255,0.045)'
    ctx.fill()
  }
  ctx.restore()
  // band behind the words
  const bandH = 330 * s
  const band = { x: 0, y: cy - bandH / 2, w: W, h: bandH }
  ctx.fillStyle = 'rgba(0,0,0,0.30)'
  ctx.fillRect(band.x, band.y, band.w, band.h * ease.outCubic(win(t, 0.05, 0.3)))
  stripes(ctx, band, t, s, 'rgba(255,255,255,0.05)', 60, 22, 160)

  // logo
  logoPill(ctx, env, cx, H * 0.14 + 20 * s, 54 * s, win(t, 0.45, 0.85))

  // "ব্রেকিং" slam + shake
  const slam = win(t, 0.15, 0.42)
  if (slam > 0) {
    const shake = t > 0.38 && t < 0.7 ? (1 - win(t, 0.38, 0.7)) * 16 * s : 0
    const sx = Math.sin(t * 90) * shake
    const sy = Math.cos(t * 77) * shake
    ctx.save()
    ctx.font = dispFont(800, 210 * s)
    let size = 210 * s
    const maxW = W * 0.86
    const w0 = ctx.measureText(brk).width
    if (w0 > maxW) size *= maxW / w0
    ctx.font = dispFont(800, size)
    const sc = lerp(2.3, 1, ease.outCubic(slam))
    ctx.translate(cx + sx, cy - 40 * s + sy)
    ctx.scale(sc, sc)
    ctx.globalAlpha = ease.outCubic(slam)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    const glitch = t > 1.3 && t < 1.42
    if (glitch) {
      ctx.globalCompositeOperation = 'lighter'
      ctx.fillStyle = 'rgba(0,255,255,0.6)'
      ctx.fillText(brk, -8 * s, 0)
      ctx.fillStyle = 'rgba(255,0,80,0.6)'
      ctx.fillText(brk, 8 * s, 0)
      ctx.globalCompositeOperation = 'source-over'
    }
    ctx.shadowColor = 'rgba(0,0,0,0.35)'
    ctx.shadowBlur = 24 * s
    ctx.fillStyle = '#FFFFFF'
    ctx.fillText(brk, 0, 0)
    ctx.restore()
  }
  // "নিউজ" box slides in
  const box = ease.outCubic(win(t, 0.38, 0.65))
  if (box > 0) {
    ctx.save()
    ctx.font = dispFont(800, 92 * s)
    const tw = ctx.measureText('নিউজ').width
    const bw = tw + 70 * s
    const bh = 112 * s
    const x = cx - bw / 2 + (1 - box) * W * 0.6
    const y = cy + 70 * s
    fillRoundRect(ctx, x, y, bw, bh, 14 * s, '#FFFFFF')
    ctx.fillStyle = '#C8102E'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('নিউজ', x + bw / 2, y + bh / 2 + 4 * s)
    ctx.restore()
  }
  // headline strip at the bottom
  const title = env.introTitle.trim()
  const strip = ease.outCubic(win(t, 0.8, 1.2))
  if (title && strip > 0) {
    ctx.save()
    const maxW = W * 0.84
    const fit = fitText(ctx, title, (px) => bodyFont(700, px), maxW, 2, 56 * s, 34 * s)
    const sh = fit.lines.length * fit.lineHeight + 44 * s
    const y = H * 0.8 - sh / 2 + (1 - strip) * 80 * s
    ctx.globalAlpha = strip
    fillRoundRect(ctx, (W - maxW) / 2 - 30 * s, y, maxW + 60 * s, sh, 14 * s, '#FFFFFF')
    ctx.fillStyle = '#C8102E'
    ctx.fillRect((W - maxW) / 2 - 30 * s, y, 12 * s, sh)
    ctx.font = bodyFont(700, fit.size)
    ctx.fillStyle = '#111827'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    fit.lines.forEach((l, i) => ctx.fillText(l, W / 2, y + 22 * s + fit.lineHeight * (i + 0.5)))
    ctx.restore()
  }
  ctx.restore()
  // white flash at the start, fade to black at the end
  const flash = 1 - win(t, 0, 0.16)
  if (flash > 0) {
    ctx.fillStyle = `rgba(255,255,255,${flash})`
    ctx.fillRect(0, 0, W, H)
  }
  blackFade(ctx, W, H, ease.inCubic(win(t, dur - 0.25, dur)))
}

function sceneHeadline(ctx: Ctx, env: DrawEnv, t: number, dur: number) {
  const { W, H } = env.L
  const s = Math.min(W, H) / 1080
  const portrait = H > W * 1.1
  ctx.fillStyle = linear(
    ctx,
    { x: 0, y: 0, w: W, h: H },
    [
      [0, BRAND.navy],
      [1, BRAND.blue],
    ],
    portrait ? Math.PI / 2.4 : 0.5,
  )
  ctx.fillRect(0, 0, W, H)
  bokeh(ctx, W, H, t, s)
  const exitP = ease.inCubic(win(t, dur - 0.55, dur))
  ctx.save()
  ctx.translate(0, -exitP * 60 * s)
  ctx.globalAlpha = 1 - exitP * 0.6

  const left = W * (portrait ? 0.08 : 0.1)
  const maxW = W - left * 2
  logoPill(ctx, env, W / 2, H * (portrait ? 0.2 : 0.17), (portrait ? 64 : 56) * s, win(t, 0.12, 0.55))

  const title = env.introTitle.trim() || 'মিহা নিউজ'
  const fit = fitText(ctx, title, (px) => bodyFont(700, px), maxW, portrait ? 5 : 3, (portrait ? 96 : 86) * s, 48 * s, 1.25)
  const blockH = fit.lines.length * fit.lineHeight
  const y0 = H * (portrait ? 0.47 : 0.5) - blockH / 2
  const kicker = env.kicker.trim() || 'সংবাদ'
  const chipH = 58 * s
  ctx.font = bodyFont(700, chipH * 0.56)
  const chipW = ctx.measureText(kicker).width + chipH * 0.8
  drawChip(ctx, kicker, W / 2 - chipW / 2, y0 - 76 * s, chipH, BRAND.red, '#FFFFFF', win(t, 0.45, 0.8))

  ctx.font = bodyFont(700, fit.size)
  ctx.fillStyle = '#FFFFFF'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  fit.lines.forEach((line, i) => {
    const p = ease.outCubic(win(t, 0.65 + i * 0.13, 1.1 + i * 0.13))
    const cy = y0 + fit.lineHeight * (i + 0.5)
    ctx.save()
    ctx.globalAlpha *= p
    ctx.fillText(line, W / 2, cy + (1 - p) * fit.lineHeight * 0.6)
    ctx.restore()
  })
  // accent bar
  const bar = ease.outCubic(win(t, 1.1, 1.6))
  const bw = Math.min(maxW, 260 * s) * bar
  ctx.fillStyle = BRAND.red
  ctx.fillRect(W / 2 - bw / 2, y0 + blockH + 26 * s, bw, 8 * s)
  // date + site
  ctx.globalAlpha *= win(t, 1.3, 1.8)
  ctx.font = bodyFont(500, 32 * s)
  ctx.fillStyle = '#CFE3FA'
  ctx.fillText([env.dateText, env.website].filter(Boolean).join('  •  '), W / 2, H * (portrait ? 0.86 : 0.88))
  ctx.restore()
  blackFade(ctx, W, H, 1 - win(t, 0, 0.18))
  blackFade(ctx, W, H, ease.inCubic(win(t, dur - 0.3, dur)))
}

function sceneSpecial(ctx: Ctx, env: DrawEnv, t: number, dur: number) {
  const { W, H } = env.L
  const s = Math.min(W, H) / 1080
  const full = { x: 0, y: 0, w: W, h: H }
  ctx.fillStyle = linear(ctx, full, [
    [0, '#05090F'],
    [1, '#0F1F3D'],
  ], 0.9)
  ctx.fillRect(0, 0, W, H)
  stripes(ctx, full, t, s, 'rgba(232,179,58,0.04)', 44, 2, 18)
  // gold frame drawing itself
  const inset = Math.min(W, H) * 0.07
  const per = ease.inOutCubic(win(t, 0.1, 1.0))
  const rw = W - inset * 2
  const rh = H - inset * 2
  const total = 2 * (rw + rh)
  let left = total * per
  ctx.save()
  ctx.strokeStyle = '#E8B33A'
  ctx.lineWidth = 3 * s
  ctx.beginPath()
  ctx.moveTo(inset, inset)
  const pts: [number, number][] = [
    [inset + rw, inset],
    [inset + rw, inset + rh],
    [inset, inset + rh],
    [inset, inset],
  ]
  let px = inset
  let py = inset
  for (const [qx, qy] of pts) {
    const seg = Math.hypot(qx - px, qy - py)
    if (left <= 0) break
    const k = Math.min(1, left / seg)
    ctx.lineTo(lerp(px, qx, k), lerp(py, qy, k))
    left -= seg
    px = qx
    py = qy
  }
  ctx.stroke()
  ctx.restore()

  const cy = H * 0.44
  // title text in gold, revealed from the centre outwards
  const rev = ease.outCubic(win(t, 0.45, 1.1))
  if (rev > 0) {
    ctx.save()
    let size = 120 * s
    ctx.font = dispFont(800, size)
    const text = introTag(env, 'বিশেষ প্রতিবেদন')
    const tw = ctx.measureText(text).width
    if (tw > W * 0.8) size *= (W * 0.8) / tw
    ctx.font = dispFont(800, size)
    const w = ctx.measureText(text).width
    ctx.beginPath()
    ctx.rect(W / 2 - (w / 2 + 20 * s) * rev, cy - size, (w + 40 * s) * rev, size * 2)
    ctx.clip()
    const g = ctx.createLinearGradient(W / 2 - w / 2, 0, W / 2 + w / 2, 0)
    const p = (t * 0.6) % 1
    g.addColorStop(0, '#C8901F')
    g.addColorStop(clamp(p - 0.1), '#E8B33A')
    g.addColorStop(clamp(p), '#FFF1C2')
    g.addColorStop(clamp(p + 0.1), '#E8B33A')
    g.addColorStop(1, '#C8901F')
    ctx.fillStyle = g
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(text, W / 2, cy)
    ctx.restore()
  }
  const title = env.introTitle.trim()
  if (title) {
    const a = ease.outCubic(win(t, 1.0, 1.5))
    ctx.save()
    ctx.globalAlpha = a
    const fit = fitText(ctx, title, (px) => bodyFont(700, px), W * 0.74, 3, 62 * s, 38 * s)
    ctx.font = bodyFont(700, fit.size)
    ctx.fillStyle = '#FFFFFF'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    fit.lines.forEach((l, i) => ctx.fillText(l, W / 2, cy + 120 * s + fit.lineHeight * (i + 0.5) + (1 - a) * 30 * s))
    ctx.restore()
  }
  ctx.save()
  ctx.globalAlpha = win(t, 1.2, 1.7) * 0.9
  const lh = 44 * s
  const lw = (env.logo.w / env.logo.h) * lh
  ctx.drawImage(env.logo.white, W / 2 - lw / 2, H - inset - lh - 40 * s, lw, lh)
  ctx.restore()
  blackFade(ctx, W, H, 1 - win(t, 0, 0.2))
  blackFade(ctx, W, H, ease.inCubic(win(t, dur - 0.45, dur)))
}

function sceneThanks(ctx: Ctx, env: DrawEnv, t: number, dur: number) {
  const { W, H } = env.L
  const s = Math.min(W, H) / 1080
  ctx.fillStyle = linear(ctx, { x: 0, y: 0, w: W, h: H }, [
    [0, BRAND.blue],
    [1, BRAND.navy],
  ], 1)
  ctx.fillRect(0, 0, W, H)
  bokeh(ctx, W, H, t + 3, s, 18)
  logoPill(ctx, env, W / 2, H * 0.3, 70 * s, win(t, 0.15, 0.6))
  const a = ease.outCubic(win(t, 0.5, 0.95))
  ctx.save()
  ctx.globalAlpha = a
  let size = 104 * s
  ctx.font = dispFont(800, size)
  const text = 'দেখার জন্য ধন্যবাদ'
  const tw = ctx.measureText(text).width
  if (tw > W * 0.86) size *= (W * 0.86) / tw
  ctx.font = dispFont(800, size)
  ctx.fillStyle = '#FFFFFF'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, W / 2, H * 0.5 + (1 - a) * 40 * s)
  ctx.globalAlpha = ease.outCubic(win(t, 0.8, 1.2))
  ctx.font = bodyFont(500, 38 * s)
  ctx.fillStyle = '#CFE3FA'
  ctx.fillText('আরও খবর পেতে চোখ রাখুন মিহা নিউজে', W / 2, H * 0.5 + 100 * s, W * 0.9)
  // website button with a soft pulse
  const b = ease.outBack(win(t, 1.0, 1.4))
  if (b > 0) {
    const pulse = 1 + 0.04 * Math.sin(Math.max(0, t - 1.4) * Math.PI * 2 * 0.9)
    ctx.translate(W / 2, H * 0.5 + 210 * s)
    ctx.scale(b * pulse, b * pulse)
    ctx.font = bodyFont(700, 42 * s)
    const site = env.website || 'meeha.news'
    const bw = ctx.measureText(site).width + 90 * s
    const bh = 84 * s
    ctx.globalAlpha = 1
    fillRoundRect(ctx, -bw / 2, -bh / 2, bw, bh, bh / 2, '#FFFFFF')
    ctx.fillStyle = BRAND.blue
    ctx.fillText(site, 0, 3 * s)
  }
  ctx.restore()
  blackFade(ctx, W, H, 1 - win(t, 0, 0.25))
  blackFade(ctx, W, H, ease.inCubic(win(t, dur - 0.4, dur)))
}

function sceneAdCard(ctx: Ctx, env: DrawEnv, t: number, dur: number, into: boolean) {
  const { W, H } = env.L
  const s = Math.min(W, H) / 1080
  ctx.fillStyle = into ? '#0B0F19' : BRAND.navy
  ctx.fillRect(0, 0, W, H)
  if (!into) bokeh(ctx, W, H, t, s, 10)
  const a = ease.outCubic(win(t, 0.05, 0.35))
  ctx.save()
  ctx.globalAlpha = a
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  if (into) {
    ctx.font = dispFont(800, 88 * s)
    const text = 'বিজ্ঞাপন বিরতি'
    const tw = ctx.measureText(text).width
    fillRoundRect(ctx, W / 2 - tw / 2 - 40 * s, H / 2 - 80 * s, tw + 80 * s, 130 * s, 18 * s, '#FACC15')
    ctx.fillStyle = '#0B0F19'
    ctx.fillText(text, W / 2, H / 2 - 12 * s)
    ctx.font = bodyFont(500, 34 * s)
    ctx.fillStyle = '#CBD5E1'
    ctx.fillText('বিজ্ঞাপনের পর সংবাদ চলবে', W / 2, H / 2 + 110 * s)
    const pw = Math.min(W * 0.5, 420 * s)
    ctx.fillStyle = 'rgba(255,255,255,0.15)'
    ctx.fillRect(W / 2 - pw / 2, H / 2 + 170 * s, pw, 6 * s)
    ctx.fillStyle = '#FACC15'
    ctx.fillRect(W / 2 - pw / 2, H / 2 + 170 * s, pw * win(t, 0.1, dur - 0.1), 6 * s)
  } else {
    const lh = 60 * s
    const mw = (env.logo.markW / env.logo.h) * lh
    ctx.drawImage(env.logo.white, 0, 0, env.logo.markW, env.logo.h, W / 2 - mw / 2, H / 2 - 120 * s, mw, lh)
    ctx.font = dispFont(800, 80 * s)
    ctx.fillStyle = '#FFFFFF'
    ctx.fillText('সংবাদে ফিরছি', W / 2, H / 2 + 20 * s)
  }
  ctx.restore()
  blackFade(ctx, W, H, 1 - win(t, 0, 0.15))
  blackFade(ctx, W, H, win(t, dur - 0.15, dur))
}

/** Kicker chip + title lines, centred, fading up line by line from `t0`. */
function centredTitle(ctx: Ctx, env: DrawEnv, t: number, t0: number, cy: number, maxW: number, color: string, s: number, maxLines: number, big: number) {
  const title = env.introTitle.trim() || 'মিহা নিউজ'
  const fit = fitText(ctx, title, (px) => bodyFont(700, px), maxW, maxLines, big * s, 44 * s, 1.25)
  const blockH = fit.lines.length * fit.lineHeight
  const y0 = cy - blockH / 2
  ctx.save()
  ctx.font = bodyFont(700, fit.size)
  ctx.fillStyle = color
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  fit.lines.forEach((line, i) => {
    const p = ease.outCubic(win(t, t0 + i * 0.12, t0 + 0.45 + i * 0.12))
    ctx.globalAlpha = p
    ctx.fillText(line, env.L.W / 2, y0 + fit.lineHeight * (i + 0.5) + (1 - p) * fit.lineHeight * 0.6)
  })
  ctx.restore()
  return { top: y0, bottom: y0 + blockH }
}

/** Colour panels sweep across, revealing the logo, kicker and title on white. */
function sceneSwipe(ctx: Ctx, env: DrawEnv, t: number, dur: number) {
  const { W, H } = env.L
  const s = Math.min(W, H) / 1080
  const portrait = H > W * 1.1
  ctx.fillStyle = linear(ctx, { x: 0, y: 0, w: W, h: H }, [
    [0, '#FFFFFF'],
    [1, '#E3EEFB'],
  ], 1.1)
  ctx.fillRect(0, 0, W, H)
  // faint brand rings
  ctx.save()
  ctx.strokeStyle = 'rgba(2,90,178,0.07)'
  ctx.lineWidth = 2 * s
  for (let i = 1; i <= 4; i++) {
    ctx.beginPath()
    ctx.arc(W * 0.5, H * 0.45, (i * 170 + ((t * 40) % 170)) * s, 0, Math.PI * 2)
    ctx.stroke()
  }
  ctx.restore()

  logoPill(ctx, env, W / 2, H * (portrait ? 0.24 : 0.2), (portrait ? 70 : 58) * s, win(t, 0.75, 1.15))
  const kicker = env.kicker.trim() || 'সংবাদ'
  const chipH = 56 * s
  ctx.font = bodyFont(700, chipH * 0.56)
  const chipW = ctx.measureText(kicker).width + chipH * 0.8
  const titleBox = centredTitle(ctx, env, t, 1.05, H * (portrait ? 0.5 : 0.53), W * (portrait ? 0.84 : 0.78), BRAND.navy, s, portrait ? 4 : 3, portrait ? 92 : 80)
  drawChip(ctx, kicker, W / 2 - chipW / 2, titleBox.top - 60 * s, chipH, BRAND.red, '#FFFFFF', win(t, 0.95, 1.3))
  const bar = ease.outCubic(win(t, 1.5, 2))
  ctx.fillStyle = BRAND.red
  ctx.fillRect(W / 2 - 130 * s * bar, titleBox.bottom + 30 * s, 260 * s * bar, 8 * s)
  ctx.save()
  ctx.globalAlpha = win(t, 1.7, 2.1)
  ctx.font = bodyFont(500, 32 * s)
  ctx.fillStyle = '#475569'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText([env.dateText, env.website].filter(Boolean).join('  •  '), W / 2, H * (portrait ? 0.86 : 0.88))
  ctx.restore()

  // the panels: in (covering), out (revealing); a blue one closes the scene
  const skew = H * 0.28
  const panel = (from: number, to: number, color: string) => {
    if (to <= from) return
    ctx.beginPath()
    ctx.moveTo(from + skew, 0)
    ctx.lineTo(to + skew, 0)
    ctx.lineTo(to, H)
    ctx.lineTo(from, H)
    ctx.closePath()
    ctx.fillStyle = color
    ctx.fill()
  }
  const span = W + skew * 2
  const colors = [BRAND.navy, BRAND.red, BRAND.blue]
  colors.forEach((c, i) => {
    const pin = ease.inOutCubic(win(t, i * 0.09, 0.42 + i * 0.09))
    const pout = ease.inOutCubic(win(t, 0.5 + i * 0.07, 0.95 + i * 0.07))
    panel(-skew * 2 + span * pout, -skew * 2 + span * pin, c)
  })
  const close = ease.inOutCubic(win(t, dur - 0.5, dur - 0.05))
  if (close > 0) panel(-skew * 2, -skew * 2 + span * close, BRAND.blue)
  blackFade(ctx, W, H, win(t, dur - 0.12, dur))
}

/** Radar rings from a red dot, "সরাসরি" and the title. */
function sceneLive(ctx: Ctx, env: DrawEnv, t: number, dur: number) {
  const { W, H } = env.L
  const s = Math.min(W, H) / 1080
  const portrait = H > W * 1.1
  const bg = ctx.createRadialGradient(W / 2, H * 0.4, 0, W / 2, H * 0.4, Math.hypot(W, H) * 0.65)
  bg.addColorStop(0, '#1E293B')
  bg.addColorStop(1, '#020617')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, W, H)
  // grid
  ctx.save()
  ctx.strokeStyle = 'rgba(148,163,184,0.07)'
  ctx.lineWidth = 1.5 * s
  const step = 90 * s
  for (let x = (W / 2) % step; x < W; x += step) {
    ctx.beginPath()
    ctx.moveTo(x, 0)
    ctx.lineTo(x, H)
    ctx.stroke()
  }
  for (let y = (H * 0.4) % step; y < H; y += step) {
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.lineTo(W, y)
    ctx.stroke()
  }
  ctx.restore()
  const cx = W / 2
  const cy = H * (portrait ? 0.33 : 0.3)
  // radar rings
  for (let i = 0; i < 3; i++) {
    const p = ((t + i * 0.45) % 1.35) / 1.35
    ctx.beginPath()
    ctx.arc(cx, cy, (30 + p * 260) * s, 0, Math.PI * 2)
    ctx.strokeStyle = `rgba(239,68,68,${0.55 * (1 - p) * win(t, 0, 0.3)})`
    ctx.lineWidth = 5 * s
    ctx.stroke()
  }
  const dot = ease.outBack(win(t, 0.05, 0.4))
  ctx.beginPath()
  ctx.arc(cx, cy, 34 * s * dot, 0, Math.PI * 2)
  ctx.fillStyle = '#EF4444'
  ctx.shadowColor = 'rgba(239,68,68,0.8)'
  ctx.shadowBlur = 40 * s
  ctx.fill()
  ctx.shadowBlur = 0
  // "সরাসরি" in a red pill
  const a = ease.outCubic(win(t, 0.35, 0.75))
  if (a > 0) {
    ctx.save()
    let size = 104 * s
    ctx.font = dispFont(800, size)
    const tw0 = ctx.measureText('সরাসরি').width
    if (tw0 > W * 0.7) size *= (W * 0.7) / tw0
    ctx.font = dispFont(800, size)
    const tw = ctx.measureText('সরাসরি').width
    const ph = size * 1.3
    const pw = tw + size * 0.9
    const py = H * (portrait ? 0.47 : 0.5)
    ctx.globalAlpha = a
    ctx.translate(W / 2, py)
    ctx.scale(lerp(0.8, 1, a), lerp(0.8, 1, a))
    fillRoundRect(ctx, -pw / 2, -ph / 2, pw, ph, ph * 0.22, '#DC2626')
    ctx.fillStyle = '#FFFFFF'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('সরাসরি', 0, size * 0.06)
    ctx.restore()
  }
  centredTitle(ctx, env, t, 0.85, H * (portrait ? 0.67 : 0.72), W * 0.84, '#FFFFFF', s, portrait ? 3 : 2, 64)
  logoPill(ctx, env, W / 2, H * (portrait ? 0.88 : 0.9), 44 * s, win(t, 1.1, 1.5))
  blackFade(ctx, W, H, 1 - win(t, 0, 0.15))
  blackFade(ctx, W, H, ease.inCubic(win(t, dur - 0.35, dur)))
}

/** ৩ · ২ · ১ inside a sweeping ring, a flash, then the title card. */
function sceneCountdown(ctx: Ctx, env: DrawEnv, t: number, dur: number) {
  const { W, H } = env.L
  const s = Math.min(W, H) / 1080
  const portrait = H > W * 1.1
  const cx = W / 2
  const cy = H * 0.45
  const STEP = 0.8
  const nums = ['৩', '২', '১']
  const endCount = 0.1 + STEP * 3
  if (t < endCount) {
    ctx.fillStyle = '#0B1220'
    ctx.fillRect(0, 0, W, H)
    // film-leader cross and circles
    ctx.save()
    ctx.strokeStyle = 'rgba(255,255,255,0.08)'
    ctx.lineWidth = 3 * s
    ctx.beginPath()
    ctx.moveTo(0, cy)
    ctx.lineTo(W, cy)
    ctx.moveTo(cx, 0)
    ctx.lineTo(cx, H)
    ctx.stroke()
    ctx.restore()
    const i = Math.min(2, Math.max(0, Math.floor((t - 0.1) / STEP)))
    const local = clamp((t - 0.1 - i * STEP) / STEP)
    const R = 230 * s
    ctx.beginPath()
    ctx.arc(cx, cy, R, 0, Math.PI * 2)
    ctx.strokeStyle = 'rgba(255,255,255,0.15)'
    ctx.lineWidth = 10 * s
    ctx.stroke()
    // the sweep fills a sector behind the number
    ctx.beginPath()
    ctx.moveTo(cx, cy)
    ctx.arc(cx, cy, R - 12 * s, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * local)
    ctx.closePath()
    ctx.fillStyle = 'rgba(2,90,178,0.35)'
    ctx.fill()
    ctx.beginPath()
    ctx.arc(cx, cy, R, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * local)
    ctx.strokeStyle = BRAND.red
    ctx.lineWidth = 10 * s
    ctx.lineCap = 'round'
    ctx.stroke()
    ctx.lineCap = 'butt'
    const pop = ease.outBack(win(local, 0, 0.3))
    ctx.save()
    ctx.translate(cx, cy)
    ctx.scale(pop, pop)
    ctx.font = dispFont(800, 260 * s)
    ctx.fillStyle = '#FFFFFF'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(nums[i], 0, 20 * s)
    ctx.restore()
    ctx.save()
    ctx.globalAlpha = 0.85
    ctx.font = bodyFont(600, 34 * s)
    ctx.fillStyle = '#94A3B8'
    ctx.textAlign = 'center'
    ctx.fillText('খবর শুরু হচ্ছে', cx, cy + R + 80 * s)
    ctx.restore()
  } else {
    const lt = t - endCount
    ctx.fillStyle = linear(ctx, { x: 0, y: 0, w: W, h: H }, [
      [0, BRAND.navy],
      [1, BRAND.blue],
    ], portrait ? Math.PI / 2.4 : 0.5)
    ctx.fillRect(0, 0, W, H)
    bokeh(ctx, W, H, t, s, 12)
    logoPill(ctx, env, W / 2, H * (portrait ? 0.24 : 0.2), (portrait ? 64 : 54) * s, win(lt, 0, 0.35))
    centredTitle(ctx, env, lt, 0.1, H * 0.52, W * 0.84, '#FFFFFF', s, portrait ? 4 : 3, portrait ? 88 : 76)
    // white flash on the cut
    ctx.fillStyle = `rgba(255,255,255,${1 - win(lt, 0, 0.22)})`
    ctx.fillRect(0, 0, W, H)
  }
  blackFade(ctx, W, H, 1 - win(t, 0, 0.12))
  blackFade(ctx, W, H, ease.inCubic(win(t, dur - 0.3, dur)))
}

function heart(ctx: Ctx, x: number, y: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(x, y + r * 0.75)
  ctx.bezierCurveTo(x - r * 1.25, y - r * 0.05, x - r * 0.65, y - r * 1.05, x, y - r * 0.35)
  ctx.bezierCurveTo(x + r * 0.65, y - r * 1.05, x + r * 1.25, y - r * 0.05, x, y + r * 0.75)
  ctx.fill()
}

function shareIcon(ctx: Ctx, x: number, y: number, r: number, color: string) {
  const pts: [number, number][] = [
    [x + r * 0.6, y - r * 0.65],
    [x - r * 0.6, y],
    [x + r * 0.6, y + r * 0.65],
  ]
  ctx.strokeStyle = color
  ctx.lineWidth = r * 0.22
  ctx.beginPath()
  ctx.moveTo(...pts[0])
  ctx.lineTo(...pts[1])
  ctx.lineTo(...pts[2])
  ctx.stroke()
  ctx.fillStyle = color
  for (const [px, py] of pts) {
    ctx.beginPath()
    ctx.arc(px, py, r * 0.3, 0, Math.PI * 2)
    ctx.fill()
  }
}

/** "আমাদের ফলো করুন": a finger taps লাইক → শেয়ার → ফলো, each lights up. */
function sceneFollow(ctx: Ctx, env: DrawEnv, t: number, dur: number) {
  const { W, H } = env.L
  const s = Math.min(W, H) / 1080
  const portrait = H > W * 1.1
  ctx.fillStyle = linear(ctx, { x: 0, y: 0, w: W, h: H }, [
    [0, BRAND.blue],
    [1, BRAND.navy],
  ], 1)
  ctx.fillRect(0, 0, W, H)
  bokeh(ctx, W, H, t + 5, s, 16)
  logoPill(ctx, env, W / 2, H * (portrait ? 0.2 : 0.17), (portrait ? 66 : 56) * s, win(t, 0.1, 0.5))
  const a = ease.outCubic(win(t, 0.35, 0.8))
  ctx.save()
  ctx.globalAlpha = a
  let size = 96 * s
  ctx.font = dispFont(800, size)
  const head = 'আমাদের ফলো করুন'
  const hw = ctx.measureText(head).width
  if (hw > W * 0.86) size *= (W * 0.86) / hw
  ctx.font = dispFont(800, size)
  ctx.fillStyle = '#FFFFFF'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(head, W / 2, H * (portrait ? 0.36 : 0.36) + (1 - a) * 30 * s)
  ctx.font = bodyFont(500, 34 * s)
  ctx.fillStyle = '#CFE3FA'
  ctx.fillText('সবার আগে খবর পেতে', W / 2, H * (portrait ? 0.36 : 0.36) + size * 0.85)
  ctx.restore()

  // three buttons — a row on wide video, a column on reels
  const labels = ['লাইক', 'শেয়ার', 'ফলো']
  const bw = (portrait ? 560 : 330) * s
  const bh = (portrait ? 118 : 108) * s
  const gap = 34 * s
  const pos = labels.map((_, i) =>
    portrait
      ? { x: W / 2, y: H * 0.53 + i * (bh + gap) }
      : { x: W / 2 + (i - 1) * (bw + gap), y: H * 0.62 },
  )
  const taps = [1.3, 2.05, 2.8]
  labels.forEach((label, i) => {
    const appear = ease.outBack(win(t, 0.6 + i * 0.12, 1.0 + i * 0.12))
    if (appear <= 0) return
    const on = t >= taps[i] + 0.05
    const press = t > taps[i] - 0.05 && t < taps[i] + 0.2 ? 0.93 : 1
    const { x, y } = pos[i]
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(appear * press, appear * press)
    fillRoundRect(ctx, -bw / 2, -bh / 2, bw, bh, bh / 2, on ? BRAND.red : '#FFFFFF')
    const fg = on ? '#FFFFFF' : BRAND.navy
    const ix = -bw / 2 + bh * 0.62
    ctx.fillStyle = fg
    if (i === 0) heart(ctx, ix, 2 * s, bh * 0.24)
    else if (i === 1) shareIcon(ctx, ix, 0, bh * 0.26, fg)
    else {
      ctx.fillRect(ix - bh * 0.22, -bh * 0.04, bh * 0.44, bh * 0.08)
      ctx.fillRect(ix - bh * 0.04, -bh * 0.22, bh * 0.08, bh * 0.44)
    }
    ctx.font = bodyFont(700, bh * 0.36)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(label, bh * 0.3, 3 * s)
    ctx.restore()
    // ripple on the tap
    const rp = win(t, taps[i], taps[i] + 0.6)
    if (rp > 0 && rp < 1) {
      ctx.beginPath()
      ctx.arc(x + bw * 0.36, y, (30 + rp * 120) * s, 0, Math.PI * 2)
      ctx.strokeStyle = `rgba(255,255,255,${0.7 * (1 - rp)})`
      ctx.lineWidth = 5 * s
      ctx.stroke()
    }
  })
  // the finger: a white dot gliding to each button
  if (t > 0.9 && t < 3.4) {
    let k = 0
    while (k < 2 && t > taps[k] + 0.3) k++
    const prev = k === 0 ? { x: W * 0.8, y: H * 0.95 } : { x: pos[k - 1].x + bw * 0.36, y: pos[k - 1].y }
    const startT = k === 0 ? 0.9 : taps[k - 1] + 0.3
    const m = ease.inOutCubic(win(t, startT, taps[k]))
    const fx = lerp(prev.x, pos[k].x + bw * 0.36, m)
    const fy = lerp(prev.y, pos[k].y, m)
    ctx.save()
    ctx.globalAlpha = win(t, 0.9, 1.1) * (1 - win(t, 3.1, 3.4))
    ctx.shadowColor = 'rgba(0,0,0,0.3)'
    ctx.shadowBlur = 16 * s
    ctx.beginPath()
    ctx.arc(fx, fy, 26 * s, 0, Math.PI * 2)
    ctx.fillStyle = 'rgba(255,255,255,0.92)'
    ctx.fill()
    ctx.restore()
  }
  // website
  const b = ease.outBack(win(t, 3.0, 3.4))
  if (b > 0) {
    ctx.save()
    ctx.translate(W / 2, H * (portrait ? 0.9 : 0.86))
    ctx.scale(b, b)
    ctx.font = bodyFont(700, 40 * s)
    const site = env.website || 'meeha.news'
    const sw = ctx.measureText(site).width + 80 * s
    fillRoundRect(ctx, -sw / 2, -38 * s, sw, 76 * s, 38 * s, 'rgba(255,255,255,0.16)')
    ctx.fillStyle = '#FFFFFF'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(site, 0, 3 * s)
    ctx.restore()
  }
  blackFade(ctx, W, H, 1 - win(t, 0, 0.25))
  blackFade(ctx, W, H, ease.inCubic(win(t, dur - 0.4, dur)))
}

// ---------------------------------------------------------------------------
// Round 26 — new intros and outros (the blue NIL family and topic scenes)
// ---------------------------------------------------------------------------

const full = (env: DrawEnv): Rect => ({ x: 0, y: 0, w: env.L.W, h: env.L.H })
const tall = (env: DrawEnv) => env.L.H > env.L.W * 1.1

function nilBg(ctx: Ctx, env: DrawEnv, t: number, from = NIL.navy, to = NIL.royal) {
  const { W, H } = env.L
  ctx.fillStyle = linear(ctx, full(env), [
    [0, from],
    [1, to],
  ], tall(env) ? Math.PI / 2.4 : 0.45)
  ctx.fillRect(0, 0, W, H)
  const u = Math.min(W, H)
  ctx.fillStyle = 'rgba(255,255,255,0.05)'
  ctx.beginPath()
  ctx.arc(W * 0.88, H * 0.12, u * 0.5 + Math.sin(t * 0.7) * u * 0.02, 0, Math.PI * 2)
  ctx.fill()
  ctx.beginPath()
  ctx.arc(W * 0.08, H * 0.95, u * 0.34, 0, Math.PI * 2)
  ctx.fill()
}

/** NIL reveal: an amber line draws across, the logo pops out of it, the headline rises line by line. */
function sceneNilReveal(ctx: Ctx, env: DrawEnv, t: number, dur: number) {
  const { W, H } = env.L
  const s = Math.min(W, H) / 1080
  const portrait = tall(env)
  nilBg(ctx, env, t)
  sweep(ctx, full(env), t, 2.6, 0.12)
  const ly = H * (portrait ? 0.3 : 0.3)
  const line = ease.inOutCubic(win(t, 0.1, 0.7))
  ctx.fillStyle = NIL.amber
  ctx.fillRect(W / 2 - (W * 0.36 * line), ly, W * 0.72 * line, 6 * s)
  logoPill(ctx, env, W / 2, ly - 70 * s, (portrait ? 70 : 62) * s, win(t, 0.5, 1))
  const kicker = env.kicker.trim()
  if (kicker) {
    const chipH = 56 * s
    ctx.font = bodyFont(700, chipH * 0.56)
    const cw = ctx.measureText(kicker).width + chipH * 0.8
    drawChip(ctx, kicker, W / 2 - cw / 2, ly + 62 * s, chipH, NIL.amber, '#1B1400', win(t, 0.8, 1.15))
  }
  centredTitle(ctx, env, t, 1.0, H * (portrait ? 0.56 : 0.62), W * (portrait ? 0.84 : 0.8), '#FFFFFF', s, portrait ? 5 : 3, portrait ? 92 : 84)
  ctx.save()
  ctx.globalAlpha = win(t, 1.5, 2)
  ctx.font = bodyFont(500, 30 * s)
  ctx.fillStyle = '#C7D6F5'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText([env.dateText, env.website].filter(Boolean).join('  •  '), W / 2, H * (portrait ? 0.88 : 0.9))
  ctx.restore()
  blackFade(ctx, W, H, 1 - win(t, 0, 0.15))
  blackFade(ctx, W, H, ease.inCubic(win(t, dur - 0.3, dur)))
}

/** TV opening: light streaks and turning rings, the logo, "সংবাদ" and the date, then the headline on a lower third. */
function sceneTvOpen(ctx: Ctx, env: DrawEnv, t: number, dur: number) {
  const { W, H } = env.L
  const s = Math.min(W, H) / 1080
  const portrait = tall(env)
  nilBg(ctx, env, t, '#06143A', NIL.royal)
  const cx = W / 2
  const cy = H * (portrait ? 0.36 : 0.42)
  const u = Math.min(W, H)
  ctx.save()
  ctx.lineWidth = 3 * s
  for (let i = 0; i < 4; i++) {
    const rr = u * (0.2 + i * 0.08) * ease.outCubic(win(t, 0.05 * i, 0.8 + 0.05 * i))
    ctx.strokeStyle = i % 2 ? 'rgba(255,194,14,0.5)' : 'rgba(255,255,255,0.25)'
    ctx.beginPath()
    ctx.ellipse(cx, cy, rr, rr * 0.36, t * (0.4 + i * 0.15) * (i % 2 ? -1 : 1), 0, Math.PI * 2)
    ctx.stroke()
  }
  // streaks
  for (let i = 0; i < 6; i++) {
    const p = (t * (0.5 + rnd(i) * 0.6) + rnd(i + 7)) % 1
    const y = H * (0.1 + rnd(i + 3) * 0.8)
    const x = -W * 0.3 + p * W * 1.6
    const g = ctx.createLinearGradient(x - W * 0.25, 0, x, 0)
    g.addColorStop(0, 'rgba(255,255,255,0)')
    g.addColorStop(1, 'rgba(255,255,255,0.35)')
    ctx.fillStyle = g
    ctx.fillRect(x - W * 0.25, y, W * 0.25, 3 * s)
  }
  ctx.restore()
  logoPill(ctx, env, cx, cy, (portrait ? 74 : 66) * s, win(t, 0.4, 0.9))
  // lower third with the headline
  const lt = ease.outCubic(win(t, 1.2, 1.7))
  const bh = (portrait ? 330 : 230) * s
  const by = H * (portrait ? 0.62 : 0.68)
  ctx.save()
  ctx.beginPath()
  ctx.rect(0, by, W * lt, bh)
  ctx.clip()
  ctx.fillStyle = 'rgba(255,255,255,0.97)'
  ctx.fillRect(0, by, W, bh)
  ctx.fillStyle = NIL.amber
  ctx.fillRect(0, by, 18 * s, bh)
  ctx.restore()
  const label = (env.kicker.trim() || 'সংবাদ') + (env.dateText ? '  •  ' + env.dateText : '')
  ctx.save()
  ctx.globalAlpha = win(t, 1.5, 1.9)
  ctx.font = bodyFont(700, 30 * s)
  ctx.fillStyle = NIL.royal
  ctx.textBaseline = 'top'
  ctx.fillText(label, 50 * s, by + 22 * s)
  const title = env.introTitle.trim() || 'মিহা নিউজ'
  const fit = fitText(ctx, title, (px) => bodyFont(700, px), W - 100 * s, portrait ? 4 : 2, (portrait ? 62 : 58) * s, 34 * s, 1.22)
  ctx.font = bodyFont(700, fit.size)
  ctx.fillStyle = NIL.navy
  fit.lines.forEach((l, i) => ctx.fillText(l, 50 * s, by + 70 * s + i * fit.lineHeight))
  ctx.restore()
  blackFade(ctx, W, H, 1 - win(t, 0, 0.15))
  blackFade(ctx, W, H, ease.inCubic(win(t, dur - 0.3, dur)))
}

/** Investigation: dark case-file grid, a spotlight sweeps, "অনুসন্ধান" types itself, then the headline. */
function sceneInvestigation(ctx: Ctx, env: DrawEnv, t: number, dur: number) {
  const { W, H } = env.L
  const s = Math.min(W, H) / 1080
  const portrait = tall(env)
  ctx.fillStyle = '#05070D'
  ctx.fillRect(0, 0, W, H)
  ctx.strokeStyle = 'rgba(255,194,14,0.06)'
  ctx.lineWidth = 2 * s
  for (let x = 0; x < W; x += 60 * s) {
    ctx.beginPath()
    ctx.moveTo(x, 0)
    ctx.lineTo(x, H)
    ctx.stroke()
  }
  for (let y = 0; y < H; y += 60 * s) {
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.lineTo(W, y)
    ctx.stroke()
  }
  const sx = W * (0.15 + 0.7 * (0.5 + 0.5 * Math.sin(t * 1.3 - 1.2)))
  const g = ctx.createRadialGradient(sx, H * 0.45, 0, sx, H * 0.45, Math.max(W, H) * 0.45)
  g.addColorStop(0, 'rgba(255,230,160,0.22)')
  g.addColorStop(1, 'rgba(255,230,160,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, H)
  const word = introTag(env, 'অনুসন্ধান')
  const chars = [...word]
  const n = Math.floor(chars.length * win(t, 0.3, 1.2))
  ctx.save()
  ctx.font = dispFont(800, (portrait ? 120 : 110) * s)
  ctx.fillStyle = NIL.amber
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(chars.slice(0, n).join('') + (n < chars.length && Math.floor(t * 4) % 2 ? '|' : ''), W / 2, H * (portrait ? 0.3 : 0.28))
  ctx.restore()
  const bar = ease.outCubic(win(t, 1.2, 1.6))
  ctx.fillStyle = NIL.amber
  ctx.fillRect(W / 2 - 160 * s * bar, H * (portrait ? 0.3 : 0.28) + 80 * s, 320 * s * bar, 6 * s)
  centredTitle(ctx, env, t, 1.5, H * (portrait ? 0.56 : 0.6), W * 0.82, '#FFFFFF', s, portrait ? 5 : 3, portrait ? 84 : 76)
  ctx.save()
  ctx.globalAlpha = win(t, 2, 2.4) * 0.8
  ctx.font = bodyFont(500, 28 * s)
  ctx.fillStyle = '#B8C3DA'
  ctx.textAlign = 'center'
  ctx.fillText('মিহা নিউজ অনুসন্ধানী প্রতিবেদন', W / 2, H * (portrait ? 0.88 : 0.9))
  ctx.restore()
  blackFade(ctx, W, H, 1 - win(t, 0, 0.2))
  blackFade(ctx, W, H, ease.inCubic(win(t, dur - 0.3, dur)))
}

/** Sport: green/blue stripes race across, the title slams in. */
function sceneSports(ctx: Ctx, env: DrawEnv, t: number, dur: number) {
  const { W, H } = env.L
  const s = Math.min(W, H) / 1080
  const portrait = tall(env)
  ctx.fillStyle = linear(ctx, full(env), [
    [0, '#064E3B'],
    [1, '#065F46'],
  ], 0.4)
  ctx.fillRect(0, 0, W, H)
  stripes(ctx, full(env), t, s, 'rgba(163,230,53,0.12)', 140, 46, 260)
  for (let i = 0; i < 3; i++) {
    const p = ease.inOutCubic(win(t, 0.05 + i * 0.1, 0.6 + i * 0.1))
    const y = H * (0.2 + i * 0.25)
    ctx.fillStyle = [NIL.royal, '#A3E635', NIL.amber][i]
    ctx.beginPath()
    ctx.moveTo(-W + p * W * 2, y)
    ctx.lineTo(p * W * 2, y)
    ctx.lineTo(p * W * 2 - 60 * s, y + 26 * s)
    ctx.lineTo(-W + p * W * 2 - 60 * s, y + 26 * s)
    ctx.closePath()
    ctx.fill()
  }
  const slam = win(t, 0.6, 0.85)
  ctx.save()
  ctx.translate(W / 2, H * (portrait ? 0.3 : 0.27))
  const k = slam < 1 ? 2.2 - 1.2 * ease.outCubic(slam) : 1
  ctx.scale(k, k)
  ctx.globalAlpha = slam
  ctx.font = dispFont(800, 120 * s)
  ctx.fillStyle = '#FFFFFF'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(env.kicker.trim() || 'খেলা', 0, 0)
  ctx.restore()
  centredTitle(ctx, env, t, 1.0, H * (portrait ? 0.58 : 0.62), W * 0.84, '#FFFFFF', s, portrait ? 5 : 3, portrait ? 88 : 80)
  blackFade(ctx, W, H, 1 - win(t, 0, 0.12))
  blackFade(ctx, W, H, ease.inCubic(win(t, dur - 0.3, dur)))
}

/** Entertainment: pink–violet, sparkles, the title pops. */
function sceneShowbiz(ctx: Ctx, env: DrawEnv, t: number, dur: number) {
  const { W, H } = env.L
  const s = Math.min(W, H) / 1080
  const portrait = tall(env)
  ctx.fillStyle = linear(ctx, full(env), [
    [0, '#4C1D95'],
    [0.6, '#BE185D'],
    [1, '#F472B6'],
  ], 0.6)
  ctx.fillRect(0, 0, W, H)
  bokeh(ctx, W, H, t, s, 22, '255,220,240')
  for (let i = 0; i < 14; i++) {
    const tw = 0.5 + 0.5 * Math.sin(t * (3 + rnd(i) * 4) + i)
    const x = W * rnd(i + 30)
    const y = H * rnd(i + 60)
    const r = (6 + rnd(i) * 12) * s * tw
    ctx.fillStyle = `rgba(253,224,71,${0.4 + 0.6 * tw})`
    ctx.beginPath()
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4
      const rr = k % 2 ? r * 0.3 : r
      ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr)
    }
    ctx.closePath()
    ctx.fill()
  }
  const pop = ease.outBack(win(t, 0.3, 0.8))
  ctx.save()
  ctx.translate(W / 2, H * (portrait ? 0.3 : 0.27))
  ctx.scale(pop, pop)
  ctx.font = dispFont(800, 110 * s)
  ctx.fillStyle = '#FDE047'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.shadowColor = 'rgba(0,0,0,0.3)'
  ctx.shadowBlur = 20 * s
  ctx.fillText(env.kicker.trim() || 'বিনোদন', 0, 0)
  ctx.restore()
  centredTitle(ctx, env, t, 0.9, H * (portrait ? 0.58 : 0.62), W * 0.84, '#FFFFFF', s, portrait ? 5 : 3, portrait ? 86 : 78)
  blackFade(ctx, W, H, 1 - win(t, 0, 0.15))
  blackFade(ctx, W, H, ease.inCubic(win(t, dur - 0.3, dur)))
}

/** NIL end card: the logo, "আরও খবর পেতে ফলো করুন", social icons and the website. */
function sceneNilEnd(ctx: Ctx, env: DrawEnv, t: number, dur: number) {
  const { W, H } = env.L
  const s = Math.min(W, H) / 1080
  const portrait = tall(env)
  nilBg(ctx, env, t)
  sweep(ctx, full(env), t, 3, 0.1)
  logoPill(ctx, env, W / 2, H * (portrait ? 0.3 : 0.27), (portrait ? 84 : 72) * s, win(t, 0.1, 0.6))
  ctx.save()
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.globalAlpha = win(t, 0.5, 0.9)
  ctx.font = dispFont(800, (portrait ? 74 : 66) * s)
  ctx.fillStyle = '#FFFFFF'
  ctx.fillText('আরও খবর পেতে ফলো করুন', W / 2, H * (portrait ? 0.46 : 0.47), W * 0.9)
  ctx.restore()
  const nets = env.house?.nets.length ? env.house.nets.slice(0, 5) : ['facebook', 'youtube']
  const ir = 46 * s
  nets.forEach((n, i) => {
    const k = ease.outBack(win(t, 0.8 + i * 0.15, 1.2 + i * 0.15))
    const x = W / 2 + (i - (nets.length - 1) / 2) * ir * 2.6
    ctx.save()
    ctx.translate(x, H * (portrait ? 0.6 : 0.63))
    ctx.scale(k, k)
    ctx.fillStyle = '#FFFFFF'
    ctx.beginPath()
    ctx.arc(0, 0, ir * 1.14, 0, Math.PI * 2)
    ctx.fill()
    netIcon(ctx, n, 0, 0, ir)
    ctx.restore()
  })
  const pill = ease.outBack(win(t, 1.5, 2))
  if (pill > 0.01) {
    const text = env.house?.handle || env.website || 'meeha.news'
    ctx.save()
    ctx.font = bodyFont(700, 40 * s)
    const w = ctx.measureText(text).width + 70 * s
    ctx.translate(W / 2, H * (portrait ? 0.74 : 0.8))
    ctx.scale(pill, pill)
    fillRoundRect(ctx, -w / 2, -40 * s, w, 80 * s, 40 * s, NIL.amber)
    ctx.fillStyle = '#1B1400'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(text, 0, 3 * s)
    ctx.restore()
  }
  blackFade(ctx, W, H, 1 - win(t, 0, 0.2))
  blackFade(ctx, W, H, ease.inCubic(win(t, dur - 0.4, dur)))
}

/**
 * YouTube end screen: room for YouTube's own end-screen elements (two video
 * boxes and the round subscribe button) on a branded background. The boxes
 * are only guides; YouTube places its clickable elements over them.
 */
function sceneEndScreen(ctx: Ctx, env: DrawEnv, t: number, dur: number) {
  const { W, H } = env.L
  const s = Math.min(W, H) / 1080
  const portrait = tall(env)
  nilBg(ctx, env, t, '#06143A', NIL.navy)
  ctx.save()
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.globalAlpha = win(t, 0.2, 0.6)
  ctx.font = dispFont(800, 64 * s)
  ctx.fillStyle = '#FFFFFF'
  ctx.fillText('আরও দেখুন', W / 2, H * 0.14)
  ctx.restore()
  const boxW = portrait ? W * 0.8 : W * 0.34
  const boxH = boxW * 9 / 16
  const boxes = portrait
    ? [
        { x: W / 2 - boxW / 2, y: H * 0.22 },
        { x: W / 2 - boxW / 2, y: H * 0.22 + boxH + 40 * s },
      ]
    : [
        { x: W * 0.08, y: H * 0.3 },
        { x: W * 0.08 + boxW + W * 0.04, y: H * 0.3 },
      ]
  boxes.forEach((b, i) => {
    const k = ease.outCubic(win(t, 0.3 + i * 0.15, 0.8 + i * 0.15))
    ctx.save()
    ctx.globalAlpha = k
    fillRoundRect(ctx, b.x, b.y, boxW, boxH, 16 * s, 'rgba(255,255,255,0.08)')
    ctx.setLineDash([16 * s, 12 * s])
    ctx.strokeStyle = 'rgba(255,255,255,0.45)'
    ctx.lineWidth = 3 * s
    ctx.beginPath()
    ctx.roundRect(b.x, b.y, boxW, boxH, 16 * s)
    ctx.stroke()
    ctx.setLineDash([])
    ctx.font = bodyFont(700, 30 * s)
    ctx.fillStyle = 'rgba(255,255,255,0.7)'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(i ? 'আরেকটি ভিডিও' : 'পরের ভিডিও', b.x + boxW / 2, b.y + boxH / 2)
    ctx.restore()
  })
  // round subscribe spot with the logo inside
  const rr = (portrait ? 110 : 120) * s
  const sx = portrait ? W / 2 : W * 0.86
  const sy = portrait ? H * 0.22 + boxH * 2 + 40 * s + rr + 70 * s : H * 0.3 + boxH / 2
  const k = ease.outBack(win(t, 0.7, 1.2))
  ctx.save()
  ctx.translate(sx, sy)
  ctx.scale(k, k)
  ctx.fillStyle = '#FFFFFF'
  ctx.beginPath()
  ctx.arc(0, 0, rr, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = NIL.amber
  ctx.lineWidth = 8 * s
  ctx.beginPath()
  ctx.arc(0, 0, rr + 10 * s, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * win(t, 1, 2.2))
  ctx.stroke()
  const markH = rr * 1.1
  const mw = env.logo.markW / env.logo.h * markH
  ctx.drawImage(env.logo.color, 0, 0, env.logo.markW, env.logo.h, -mw / 2, -markH / 2, mw, markH)
  ctx.restore()
  ctx.save()
  ctx.globalAlpha = win(t, 1.1, 1.5)
  ctx.font = bodyFont(700, 32 * s)
  ctx.fillStyle = NIL.amber
  ctx.textAlign = 'center'
  ctx.fillText('সাবস্ক্রাইব করুন', sx, sy + rr + 52 * s)
  ctx.restore()
  blackFade(ctx, W, H, 1 - win(t, 0, 0.2))
  blackFade(ctx, W, H, ease.inCubic(win(t, dur - 0.4, dur)))
}

/** Credits: who reported, the desk, the date, then the logo. */
function sceneCredits(ctx: Ctx, env: DrawEnv, t: number, dur: number) {
  const { W, H } = env.L
  const s = Math.min(W, H) / 1080
  const portrait = tall(env)
  nilBg(ctx, env, t, '#05102E', NIL.navy)
  const rows: [string, string][] = [
    ['প্রতিবেদন', env.reporter?.trim() || 'মিহা নিউজ প্রতিবেদক'],
    ['ভিডিও সম্পাদনা', 'মিহা নিউজ ডেস্ক'],
    ['প্রকাশ', env.dateText || ''],
  ].filter((r) => r[1]) as [string, string][]
  const top = H * (portrait ? 0.3 : 0.26)
  const gap = (portrait ? 150 : 130) * s
  rows.forEach(([a, b], i) => {
    const k = ease.outCubic(win(t, 0.3 + i * 0.35, 0.8 + i * 0.35))
    ctx.save()
    ctx.globalAlpha = k
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = bodyFont(600, 32 * s)
    ctx.fillStyle = NIL.amber
    ctx.fillText(a, W / 2, top + i * gap + (1 - k) * 20 * s)
    ctx.font = bodyFont(700, 52 * s)
    ctx.fillStyle = '#FFFFFF'
    ctx.fillText(b, W / 2, top + i * gap + 50 * s + (1 - k) * 20 * s, W * 0.9)
    ctx.restore()
  })
  logoPill(ctx, env, W / 2, H * (portrait ? 0.8 : 0.82), 60 * s, win(t, 1.6, 2.1))
  blackFade(ctx, W, H, 1 - win(t, 0, 0.2))
  blackFade(ctx, W, H, ease.inCubic(win(t, dur - 0.4, dur)))
}

// ---------------------------------------------------------------------------
// Round 27: more striking intros and outros
// ---------------------------------------------------------------------------

/** Breaking shock: a white flash, glass shards fly together into a red slab, "ব্রেকিং নিউজ" slams in and shakes. */
function sceneShatter(ctx: Ctx, env: DrawEnv, t: number, dur: number) {
  const { W, H } = env.L
  const s = Math.min(W, H) / 1080
  const portrait = tall(env)
  const bg = ctx.createRadialGradient(W / 2, H * 0.4, 0, W / 2, H * 0.4, Math.max(W, H) * 0.75)
  bg.addColorStop(0, '#5A0610')
  bg.addColorStop(1, '#0A0103')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, W, H)
  // moving warning stripes, top and bottom
  const sh = 26 * s
  for (const y of [0, H - sh]) {
    ctx.save()
    ctx.beginPath()
    ctx.rect(0, y, W, sh)
    ctx.clip()
    ctx.fillStyle = '#C8102E'
    ctx.fillRect(0, y, W, sh)
    ctx.fillStyle = 'rgba(255,255,255,0.9)'
    const step = 60 * s
    const off = (t * 160 * s) % step
    for (let x = -step + off; x < W + step; x += step) {
      ctx.beginPath()
      ctx.moveTo(x, y + sh)
      ctx.lineTo(x + step * 0.4, y)
      ctx.lineTo(x + step * 0.7, y)
      ctx.lineTo(x + step * 0.3, y + sh)
      ctx.fill()
    }
    ctx.restore()
  }
  // the slab, assembled from shards
  const sw = W * (portrait ? 0.86 : 0.7)
  const shH = (portrait ? 190 : 170) * s
  const sx = (W - sw) / 2
  const sy = H * (portrait ? 0.34 : 0.3) - shH / 2
  const shake = win(t, 0.75, 0.8) * (1 - win(t, 0.8, 1.4))
  const jx = Math.sin(t * 90) * 14 * s * shake
  const jy = Math.cos(t * 77) * 9 * s * shake
  ctx.save()
  ctx.translate(jx, jy)
  const cols = 5
  const rows = 2
  const p = ease.outCubic(win(t, 0.12, 0.75))
  if (p < 1) {
    for (let c = 0; c < cols; c++) {
      for (let r = 0; r < rows; r++) {
        const x0 = sx + (sw * c) / cols
        const y0 = sy + (shH * r) / rows
        const cw = sw / cols
        const ch = shH / rows
        const tris: [number, number][][] = [
          [[x0, y0], [x0 + cw, y0], [x0, y0 + ch]],
          [[x0 + cw, y0], [x0 + cw, y0 + ch], [x0, y0 + ch]],
        ]
        tris.forEach((tri, k) => {
          const i = c * 4 + r * 2 + k
          const cx = (tri[0][0] + tri[1][0] + tri[2][0]) / 3
          const cy = (tri[0][1] + tri[1][1] + tri[2][1]) / 3
          const ang = rnd(i + 3) * Math.PI * 2
          const far = Math.max(W, H) * (0.6 + rnd(i + 9) * 0.5)
          const px = cx + Math.cos(ang) * far * (1 - p)
          const py = cy + Math.sin(ang) * far * (1 - p)
          const rot = (rnd(i + 17) - 0.5) * 6 * (1 - p)
          ctx.save()
          ctx.translate(px, py)
          ctx.rotate(rot)
          ctx.beginPath()
          ctx.moveTo(tri[0][0] - cx, tri[0][1] - cy)
          ctx.lineTo(tri[1][0] - cx, tri[1][1] - cy)
          ctx.lineTo(tri[2][0] - cx, tri[2][1] - cy)
          ctx.closePath()
          ctx.fillStyle = k ? '#B00D26' : '#D9142F'
          ctx.fill()
          ctx.strokeStyle = 'rgba(255,255,255,0.5)'
          ctx.lineWidth = 2 * s
          ctx.stroke()
          ctx.restore()
        })
      }
    }
  } else {
    ctx.shadowColor = 'rgba(255,40,60,0.6)'
    ctx.shadowBlur = 40 * s
    fillRoundRect(ctx, sx, sy, sw, shH, 10 * s, '#D9142F')
    ctx.shadowColor = 'transparent'
    ctx.fillStyle = 'rgba(255,255,255,0.12)'
    ctx.fillRect(sx, sy, sw, shH * 0.45)
  }
  // the words slam in
  const slam = win(t, 0.72, 0.9)
  if (slam > 0) {
    const k = 1 + (1 - ease.outCubic(slam)) * 1.4
    ctx.save()
    ctx.translate(W / 2, sy + shH / 2)
    ctx.scale(k, k)
    ctx.globalAlpha = slam
    ctx.font = dispFont(900, (portrait ? 92 : 100) * s)
    ctx.fillStyle = '#FFFFFF'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(introTag(env, 'ব্রেকিং নিউজ'), 0, 4 * s, sw * 0.92)
    ctx.restore()
  }
  ctx.restore()
  sweep(ctx, { x: sx, y: sy, w: sw, h: shH }, Math.max(0, t - 1), 2.2, 0.3)
  logoPill(ctx, env, W / 2, sy - (portrait ? 110 : 90) * s, (portrait ? 56 : 50) * s, win(t, 1.3, 1.7))
  centredTitle(ctx, env, t, 1.25, H * (portrait ? 0.62 : 0.68), W * (portrait ? 0.86 : 0.8), '#FFFFFF', s, portrait ? 5 : 3, portrait ? 86 : 76)
  // the flash
  const flash = 1 - win(t, 0, 0.22)
  if (flash > 0) {
    ctx.fillStyle = `rgba(255,255,255,${flash})`
    ctx.fillRect(0, 0, W, H)
  }
  const flash2 = win(t, 0.74, 0.78) * (1 - win(t, 0.78, 0.95))
  if (flash2 > 0) {
    ctx.fillStyle = `rgba(255,255,255,${flash2 * 0.7})`
    ctx.fillRect(0, 0, W, H)
  }
  blackFade(ctx, W, H, ease.inCubic(win(t, dur - 0.3, dur)))
}

/** Globe: a turning wire globe with an orbiting ring, the logo at its heart, then the headline. */
function sceneGlobe(ctx: Ctx, env: DrawEnv, t: number, dur: number) {
  const { W, H } = env.L
  const s = Math.min(W, H) / 1080
  const portrait = tall(env)
  nilBg(ctx, env, t, '#020820', '#0B2A6B')
  const cx = W / 2
  const cy = H * (portrait ? 0.34 : 0.38)
  const R = Math.min(W, H) * (portrait ? 0.3 : 0.26) * ease.outBack(win(t, 0.05, 0.75))
  if (R > 1) {
    // glow
    const glow = ctx.createRadialGradient(cx, cy, R * 0.2, cx, cy, R * 1.5)
    glow.addColorStop(0, 'rgba(46,107,255,0.35)')
    glow.addColorStop(1, 'rgba(46,107,255,0)')
    ctx.fillStyle = glow
    ctx.fillRect(cx - R * 1.6, cy - R * 1.6, R * 3.2, R * 3.2)
    ctx.save()
    ctx.beginPath()
    ctx.arc(cx, cy, R, 0, Math.PI * 2)
    ctx.fillStyle = 'rgba(8,30,90,0.75)'
    ctx.fill()
    ctx.clip()
    ctx.lineWidth = 2 * s
    ctx.strokeStyle = 'rgba(140,180,255,0.45)'
    // latitudes
    for (let i = -3; i <= 3; i++) {
      const y = cy + (R * i) / 4
      const rw = Math.sqrt(Math.max(0, R * R - (y - cy) * (y - cy)))
      ctx.beginPath()
      ctx.ellipse(cx, y, rw, rw * 0.12, 0, 0, Math.PI * 2)
      ctx.stroke()
    }
    // longitudes, turning
    for (let i = 0; i < 6; i++) {
      const ph = ((i / 6) * Math.PI + t * 0.6) % Math.PI
      const rx = Math.abs(Math.cos(ph)) * R
      ctx.beginPath()
      ctx.ellipse(cx, cy, Math.max(0.5, rx), R, 0, 0, Math.PI * 2)
      ctx.stroke()
    }
    // city lights on the front face
    for (let i = 0; i < 26; i++) {
      const lon = rnd(i + 5) * Math.PI * 2 + t * 0.6
      const lat = (rnd(i + 41) - 0.5) * Math.PI * 0.8
      const z = Math.cos(lat) * Math.cos(lon)
      if (z < 0) continue
      const x = cx + R * Math.cos(lat) * Math.sin(lon)
      const y = cy + R * Math.sin(lat)
      ctx.fillStyle = `rgba(255,194,14,${0.4 + z * 0.6})`
      ctx.beginPath()
      ctx.arc(x, y, (2 + z * 3) * s, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.restore()
    ctx.strokeStyle = 'rgba(160,200,255,0.7)'
    ctx.lineWidth = 3 * s
    ctx.beginPath()
    ctx.arc(cx, cy, R, 0, Math.PI * 2)
    ctx.stroke()
    // orbit
    const o = ease.outCubic(win(t, 0.4, 1.1))
    ctx.save()
    ctx.translate(cx, cy)
    ctx.rotate(-0.35)
    ctx.strokeStyle = 'rgba(255,194,14,0.85)'
    ctx.lineWidth = 4 * s
    ctx.beginPath()
    ctx.ellipse(0, 0, R * 1.45, R * 0.36, 0, Math.PI * (1 - o), Math.PI * (1 + o) + Math.PI * o)
    ctx.stroke()
    const a = t * 1.8
    ctx.fillStyle = '#FFFFFF'
    ctx.shadowColor = '#FFC20E'
    ctx.shadowBlur = 20 * s
    ctx.globalAlpha = o
    ctx.beginPath()
    ctx.arc(Math.cos(a) * R * 1.45, Math.sin(a) * R * 0.36, 8 * s, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }
  logoPill(ctx, env, cx, cy, (portrait ? 64 : 58) * s, win(t, 0.8, 1.2))
  const kicker = env.kicker.trim() || 'বিশ্ব ও দেশ'
  const chipH = 54 * s
  ctx.font = bodyFont(700, chipH * 0.56)
  const cw = ctx.measureText(kicker).width + chipH * 0.8
  const ty = H * (portrait ? 0.62 : 0.7)
  drawChip(ctx, kicker, W / 2 - cw / 2, ty - (portrait ? 130 : 110) * s, chipH, NIL.amber, '#1B1400', win(t, 1.2, 1.5))
  centredTitle(ctx, env, t, 1.4, ty + (portrait ? 40 : 20) * s, W * (portrait ? 0.86 : 0.8), '#FFFFFF', s, portrait ? 4 : 2, portrait ? 84 : 74)
  blackFade(ctx, W, H, 1 - win(t, 0, 0.2))
  blackFade(ctx, W, H, ease.inCubic(win(t, dur - 0.3, dur)))
}

/** Kinetic type: the headline's words punch in one by one on changing colours, then the whole line settles. */
function sceneKinetic(ctx: Ctx, env: DrawEnv, t: number, dur: number) {
  const { W, H } = env.L
  const s = Math.min(W, H) / 1080
  const portrait = tall(env)
  const title = env.introTitle.trim() || 'মিহা নিউজ'
  const words = title.split(/\s+/).filter(Boolean).slice(0, 6)
  const step = 1.7 / Math.max(1, words.length)
  const phaseB = 0.15 + words.length * step
  const colours: [string, string][] = [
    [NIL.navy, '#FFFFFF'],
    [NIL.amber, NIL.navy],
    ['#C8102E', '#FFFFFF'],
    ['#FFFFFF', NIL.navy],
  ]
  if (t < phaseB) {
    const i = Math.min(words.length - 1, Math.max(0, Math.floor((t - 0.15) / step)))
    const [bgc, fg] = colours[i % colours.length]
    ctx.fillStyle = bgc
    ctx.fillRect(0, 0, W, H)
    // a diagonal band slides through each word
    const lt = clamp((t - 0.15 - i * step) / step)
    ctx.fillStyle = 'rgba(255,255,255,0.08)'
    ctx.save()
    ctx.translate(lerp(-W * 0.5, W * 0.5, lt), 0)
    ctx.beginPath()
    ctx.moveTo(W * 0.3, 0)
    ctx.lineTo(W * 0.6, 0)
    ctx.lineTo(W * 0.4, H)
    ctx.lineTo(W * 0.1, H)
    ctx.fill()
    ctx.restore()
    const k = 1 + (1 - ease.outBack(clamp(lt * 2.2))) * 0.6
    ctx.save()
    ctx.translate(W / 2, H / 2)
    ctx.scale(k, k)
    const fit = fitText(ctx, words[i], (px) => dispFont(900, px), W * 0.86, 1, (portrait ? 200 : 220) * s, 60 * s, 1.1)
    ctx.font = dispFont(900, fit.size)
    ctx.fillStyle = fg
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(fit.lines[0] ?? words[i], 0, 8 * s)
    ctx.restore()
  } else {
    nilBg(ctx, env, t)
    sweep(ctx, full(env), t - phaseB, 3, 0.12)
    logoPill(ctx, env, W / 2, H * (portrait ? 0.24 : 0.2), (portrait ? 60 : 54) * s, win(t, phaseB, phaseB + 0.4))
    const box = centredTitle(ctx, env, t, phaseB + 0.05, H * (portrait ? 0.5 : 0.52), W * 0.84, '#FFFFFF', s, portrait ? 5 : 3, portrait ? 96 : 86)
    const u = ease.outCubic(win(t, phaseB + 0.3, phaseB + 0.8))
    ctx.fillStyle = NIL.amber
    ctx.fillRect(W / 2 - W * 0.2 * u, box.bottom + 30 * s, W * 0.4 * u, 8 * s)
    ctx.save()
    ctx.globalAlpha = win(t, phaseB + 0.6, phaseB + 1)
    ctx.font = bodyFont(500, 30 * s)
    ctx.fillStyle = '#C7D6F5'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText([env.kicker.trim(), env.dateText].filter(Boolean).join('  •  '), W / 2, box.bottom + 90 * s)
    ctx.restore()
  }
  blackFade(ctx, W, H, 1 - win(t, 0, 0.12))
  blackFade(ctx, W, H, ease.inCubic(win(t, dur - 0.3, dur)))
}

/** Split reveal: navy and gold halves part along a diagonal, the logo sits in the light, the headline follows. */
function sceneSplit(ctx: Ctx, env: DrawEnv, t: number, dur: number) {
  const { W, H } = env.L
  const s = Math.min(W, H) / 1080
  const portrait = tall(env)
  ctx.fillStyle = '#F7F9FF'
  ctx.fillRect(0, 0, W, H)
  // fine pattern on the light ground
  ctx.fillStyle = 'rgba(21,70,184,0.06)'
  for (let y = 0; y < H; y += 40 * s) for (let x = (y / (40 * s)) % 2 ? 20 * s : 0; x < W; x += 40 * s) ctx.fillRect(x, y, 4 * s, 4 * s)
  const open = ease.inOutCubic(win(t, 0.35, 1.05))
  const d = Math.hypot(W, H)
  const nx = W / d
  const ny = H / d
  const push = open * d * 0.75
  const half = (sign: number, colour: string) => {
    ctx.save()
    // move each half away from the diagonal, along its normal
    ctx.translate(sign * push * ny, sign * push * nx)
    ctx.beginPath()
    if (sign < 0) {
      ctx.moveTo(-W, -H)
      ctx.lineTo(W * 2, -H)
      ctx.lineTo(W, 0)
      ctx.lineTo(0, H)
      ctx.lineTo(-W, H * 2)
    } else {
      ctx.moveTo(W * 2, -H)
      ctx.lineTo(W * 2, H * 2)
      ctx.lineTo(-W, H * 2)
      ctx.lineTo(0, H)
      ctx.lineTo(W, 0)
    }
    ctx.closePath()
    ctx.fillStyle = colour
    ctx.fill()
    ctx.restore()
  }
  half(-1, NIL.navy)
  half(1, NIL.amber)
  const lift = ease.inOutCubic(win(t, 1.3, 1.8))
  const ly = lerp(H / 2, H * (portrait ? 0.26 : 0.24), lift)
  logoPill(ctx, env, W / 2, ly, lerp(110, portrait ? 64 : 58, lift) * s, win(t, 0.75, 1.15))
  if (t > 1.5) {
    const box = centredTitle(ctx, env, t, 1.55, H * (portrait ? 0.52 : 0.55), W * 0.84, NIL.navy, s, portrait ? 5 : 3, portrait ? 92 : 80)
    const u = ease.outCubic(win(t, 1.9, 2.3))
    ctx.fillStyle = NIL.amber
    ctx.fillRect(W / 2 - W * 0.16 * u, box.top - 36 * s, W * 0.32 * u, 8 * s)
    ctx.save()
    ctx.globalAlpha = win(t, 2.1, 2.5)
    ctx.font = bodyFont(600, 30 * s)
    ctx.fillStyle = NIL.royal
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText([env.kicker.trim(), env.dateText, env.website].filter(Boolean).join('  •  '), W / 2, H * (portrait ? 0.88 : 0.9), W * 0.9)
    ctx.restore()
  }
  blackFade(ctx, W, H, ease.inCubic(win(t, dur - 0.3, dur)))
}

function cursorArrow(ctx: Ctx, x: number, y: number, size: number) {
  ctx.save()
  ctx.translate(x, y)
  ctx.beginPath()
  ctx.moveTo(0, 0)
  ctx.lineTo(0, size)
  ctx.lineTo(size * 0.28, size * 0.74)
  ctx.lineTo(size * 0.5, size * 1.12)
  ctx.lineTo(size * 0.64, size * 1.04)
  ctx.lineTo(size * 0.44, size * 0.68)
  ctx.lineTo(size * 0.78, size * 0.68)
  ctx.closePath()
  ctx.fillStyle = '#FFFFFF'
  ctx.fill()
  ctx.lineWidth = size * 0.06
  ctx.strokeStyle = '#111827'
  ctx.stroke()
  ctx.restore()
}

function bellIcon(ctx: Ctx, x: number, y: number, size: number, swing: number, colour: string) {
  ctx.save()
  ctx.translate(x, y - size * 0.45)
  ctx.rotate(swing)
  ctx.translate(0, size * 0.45)
  ctx.fillStyle = colour
  ctx.beginPath()
  ctx.moveTo(-size * 0.42, size * 0.25)
  ctx.quadraticCurveTo(-size * 0.36, -size * 0.45, 0, -size * 0.45)
  ctx.quadraticCurveTo(size * 0.36, -size * 0.45, size * 0.42, size * 0.25)
  ctx.lineTo(size * 0.5, size * 0.34)
  ctx.lineTo(-size * 0.5, size * 0.34)
  ctx.closePath()
  ctx.fill()
  ctx.beginPath()
  ctx.arc(0, size * 0.42, size * 0.1, 0, Math.PI * 2)
  ctx.fill()
  ctx.beginPath()
  ctx.arc(0, -size * 0.5, size * 0.07, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

/** Subscribe call: a big button, a pointer taps it, it turns to "সাবস্ক্রাইবড", the bell rings. */
function sceneSubscribe(ctx: Ctx, env: DrawEnv, t: number, dur: number) {
  const { W, H } = env.L
  const s = Math.min(W, H) / 1080
  const portrait = tall(env)
  nilBg(ctx, env, t, '#06143A', NIL.navy)
  sweep(ctx, full(env), t, 3.5, 0.08)
  logoPill(ctx, env, W / 2, H * (portrait ? 0.2 : 0.17), (portrait ? 64 : 56) * s, win(t, 0.05, 0.5))
  ctx.save()
  ctx.globalAlpha = win(t, 0.25, 0.6)
  ctx.font = dispFont(800, (portrait ? 64 : 58) * s)
  ctx.fillStyle = '#FFFFFF'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('প্রতিদিনের খবর পেতে', W / 2, H * (portrait ? 0.34 : 0.33), W * 0.9)
  ctx.restore()
  const bx = W / 2 - 50 * s
  const by = H * (portrait ? 0.5 : 0.52)
  const bw = (portrait ? 520 : 480) * s
  const bh = 120 * s
  const tap = 1.75
  const pressed = t >= tap
  const press = win(t, tap - 0.05, tap) * (1 - win(t, tap, tap + 0.15))
  const pop = ease.outBack(win(t, 0.5, 0.9))
  if (pop > 0.01) {
    ctx.save()
    ctx.translate(bx, by)
    ctx.scale(pop * (1 - press * 0.08), pop * (1 - press * 0.08))
    fillRoundRect(ctx, -bw / 2, -bh / 2, bw, bh, 18 * s, pressed ? '#3F4A5E' : '#E11D2A')
    ctx.font = bodyFont(800, 52 * s)
    ctx.fillStyle = '#FFFFFF'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(pressed ? 'সাবস্ক্রাইবড ✓' : 'সাবস্ক্রাইব', 0, 4 * s, bw * 0.88)
    ctx.restore()
    // the ripple of the tap
    const rp = win(t, tap, tap + 0.6)
    if (rp > 0 && rp < 1) {
      ctx.strokeStyle = `rgba(255,255,255,${1 - rp})`
      ctx.lineWidth = 6 * s
      ctx.beginPath()
      ctx.arc(bx + bw * 0.12, by + bh * 0.1, 30 * s + rp * 140 * s, 0, Math.PI * 2)
      ctx.stroke()
    }
  }
  // the bell beside it
  const bellIn = ease.outBack(win(t, 2, 2.3))
  if (bellIn > 0.01) {
    const ring = win(t, 2.2, 3.4)
    const swing = Math.sin(ring * Math.PI * 9) * 0.45 * (1 - ring)
    const gx = bx + bw / 2 + 90 * s
    ctx.save()
    ctx.translate(gx, by)
    ctx.scale(bellIn, bellIn)
    ctx.fillStyle = '#FFFFFF'
    ctx.beginPath()
    ctx.arc(0, 0, 62 * s, 0, Math.PI * 2)
    ctx.fill()
    bellIcon(ctx, 0, 6 * s, 64 * s, swing, NIL.navy)
    ctx.restore()
  }
  // the pointer
  const mv = ease.inOutCubic(win(t, 0.9, tap - 0.05))
  const leave = ease.inCubic(win(t, tap + 0.35, tap + 0.9))
  if (mv > 0 && leave < 1) {
    const x = lerp(W * 0.95, bx + bw * 0.12, mv) + leave * W * 0.3
    const y = lerp(H * 0.95, by + bh * 0.1, mv) + leave * H * 0.3
    cursorArrow(ctx, x, y, 70 * s * (1 - press * 0.15))
  }
  ctx.save()
  ctx.globalAlpha = win(t, 2.4, 2.8)
  ctx.font = bodyFont(500, 32 * s)
  ctx.fillStyle = '#C7D6F5'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('বেল আইকনে চাপ দিলে নতুন ভিডিওর খবর পাবেন', W / 2, by + (portrait ? 150 : 130) * s, W * 0.9)
  const text = env.house?.handle || env.website || 'meeha.news'
  ctx.font = bodyFont(700, 38 * s)
  ctx.fillStyle = NIL.amber
  ctx.fillText(text, W / 2, H * (portrait ? 0.84 : 0.86))
  ctx.restore()
  blackFade(ctx, W, H, 1 - win(t, 0, 0.2))
  blackFade(ctx, W, H, ease.inCubic(win(t, dur - 0.4, dur)))
}

/** Stay tuned: light rays turn behind the logo as it lands, "চোখ রাখুন মিহা নিউজে", embers drift up. */
function sceneStayTuned(ctx: Ctx, env: DrawEnv, t: number, dur: number) {
  const { W, H } = env.L
  const s = Math.min(W, H) / 1080
  const portrait = tall(env)
  ctx.fillStyle = '#040A1F'
  ctx.fillRect(0, 0, W, H)
  const cx = W / 2
  const cy = H * (portrait ? 0.38 : 0.4)
  const rays = 14
  const R = Math.max(W, H)
  ctx.save()
  ctx.translate(cx, cy)
  ctx.rotate(t * 0.25)
  ctx.globalAlpha = 0.5 * win(t, 0.1, 0.8)
  for (let i = 0; i < rays; i++) {
    const a0 = (i / rays) * Math.PI * 2
    const a1 = a0 + (Math.PI / rays) * 0.6
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, R * 0.7)
    g.addColorStop(0, 'rgba(255,194,14,0.55)')
    g.addColorStop(1, 'rgba(255,194,14,0)')
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.arc(0, 0, R, a0, a1)
    ctx.closePath()
    ctx.fill()
  }
  ctx.restore()
  const halo = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.min(W, H) * 0.45)
  halo.addColorStop(0, 'rgba(46,107,255,0.45)')
  halo.addColorStop(1, 'rgba(46,107,255,0)')
  ctx.fillStyle = halo
  ctx.fillRect(0, 0, W, H)
  // embers
  for (let i = 0; i < 40; i++) {
    const sp = 0.05 + rnd(i + 2) * 0.12
    const y = H - (((t * sp + rnd(i + 30)) % 1) * H * 1.1)
    const x = W * rnd(i + 60) + Math.sin(t * 1.5 + i) * 12 * s
    ctx.fillStyle = `rgba(255,${180 + Math.round(rnd(i) * 60)},80,${0.25 + rnd(i + 90) * 0.5})`
    ctx.beginPath()
    ctx.arc(x, y, (1.5 + rnd(i + 7) * 3) * s, 0, Math.PI * 2)
    ctx.fill()
  }
  const land = ease.outCubic(win(t, 0, 0.8))
  const lh = (portrait ? 80 : 72) * s * lerp(2.4, 1, land)
  ctx.save()
  ctx.globalAlpha = land
  logoPill(ctx, env, cx, cy, lh, 1)
  ctx.restore()
  ctx.save()
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const a = ease.outCubic(win(t, 0.8, 1.3))
  ctx.globalAlpha = a
  ctx.font = dispFont(800, (portrait ? 80 : 74) * s)
  ctx.fillStyle = '#FFFFFF'
  ctx.fillText('চোখ রাখুন মিহা নিউজে', W / 2, H * (portrait ? 0.58 : 0.64) + (1 - a) * 30 * s, W * 0.92)
  ctx.globalAlpha = win(t, 1.3, 1.7)
  ctx.font = bodyFont(500, 34 * s)
  ctx.fillStyle = '#C7D6F5'
  ctx.fillText('সত্য খবর, সবার আগে', W / 2, H * (portrait ? 0.65 : 0.73), W * 0.9)
  ctx.globalAlpha = win(t, 1.6, 2)
  ctx.font = bodyFont(700, 40 * s)
  ctx.fillStyle = NIL.amber
  ctx.fillText(env.website || 'meeha.news', W / 2, H * (portrait ? 0.82 : 0.86))
  ctx.restore()
  blackFade(ctx, W, H, 1 - win(t, 0, 0.2))
  blackFade(ctx, W, H, ease.inCubic(win(t, dur - 0.4, dur)))
}

/** Colourful thanks: confetti bursts from the middle, "দেখার জন্য ধন্যবাদ", like · share · comment. */
function sceneThanksBurst(ctx: Ctx, env: DrawEnv, t: number, dur: number) {
  const { W, H } = env.L
  const s = Math.min(W, H) / 1080
  const portrait = tall(env)
  ctx.fillStyle = '#FFFFFF'
  ctx.fillRect(0, 0, W, H)
  const ring = ctx.createRadialGradient(W / 2, H * 0.45, 0, W / 2, H * 0.45, Math.max(W, H) * 0.7)
  ring.addColorStop(0, '#FFFFFF')
  ring.addColorStop(1, '#E6EEFF')
  ctx.fillStyle = ring
  ctx.fillRect(0, 0, W, H)
  const colours = [NIL.amber, NIL.royal, '#E11D2A', '#16A34A', '#9333EA', NIL.navy]
  const bt = t - 0.3
  if (bt > 0) {
    for (let i = 0; i < 90; i++) {
      const ang = rnd(i + 1) * Math.PI * 2
      const v = (0.5 + rnd(i + 11) * 0.9) * Math.min(W, H)
      const x = W / 2 + Math.cos(ang) * v * Math.min(bt, 1.2) * 0.9
      const y = H * 0.45 + Math.sin(ang) * v * Math.min(bt, 1.2) * 0.9 + 0.5 * 900 * s * bt * bt * 0.6
      if (y > H + 40 * s) continue
      ctx.save()
      ctx.translate(x, y)
      ctx.rotate(bt * (4 + rnd(i + 3) * 8))
      ctx.fillStyle = colours[i % colours.length]
      ctx.globalAlpha = 1 - win(t, dur - 1, dur - 0.3)
      if (i % 3 === 0) {
        ctx.beginPath()
        ctx.arc(0, 0, 7 * s, 0, Math.PI * 2)
        ctx.fill()
      } else ctx.fillRect(-9 * s, -4 * s, 18 * s, 8 * s)
      ctx.restore()
    }
  }
  logoPill(ctx, env, W / 2, H * (portrait ? 0.28 : 0.24), (portrait ? 64 : 58) * s, win(t, 0.05, 0.45))
  const pop = ease.outBack(win(t, 0.3, 0.75))
  ctx.save()
  ctx.translate(W / 2, H * (portrait ? 0.46 : 0.47))
  ctx.scale(pop, pop)
  ctx.font = dispFont(900, (portrait ? 96 : 92) * s)
  ctx.fillStyle = NIL.navy
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('দেখার জন্য ধন্যবাদ', 0, 0, W * 0.92)
  ctx.restore()
  const items = ['লাইক', 'শেয়ার', 'কমেন্ট']
  items.forEach((label, i) => {
    const k = ease.outBack(win(t, 1 + i * 0.18, 1.4 + i * 0.18))
    if (k <= 0.01) return
    ctx.save()
    ctx.font = bodyFont(700, 38 * s)
    const w = ctx.measureText(label).width + 60 * s
    const total = (portrait ? 230 : 250) * s * 3
    const x = W / 2 - total / 2 + (i + 0.5) * (total / 3)
    const y = H * (portrait ? 0.62 : 0.66)
    ctx.translate(x, y)
    ctx.scale(k, k)
    fillRoundRect(ctx, -w / 2, -36 * s, w, 72 * s, 36 * s, [NIL.royal, NIL.amber, '#E11D2A'][i])
    ctx.fillStyle = i === 1 ? '#1B1400' : '#FFFFFF'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(label, 0, 3 * s)
    ctx.restore()
  })
  ctx.save()
  ctx.globalAlpha = win(t, 1.8, 2.2)
  ctx.font = bodyFont(700, 38 * s)
  ctx.fillStyle = NIL.royal
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(env.house?.handle || env.website || 'meeha.news', W / 2, H * (portrait ? 0.82 : 0.85))
  ctx.restore()
  blackFade(ctx, W, H, 1 - win(t, 0, 0.15))
  blackFade(ctx, W, H, ease.inCubic(win(t, dur - 0.35, dur)))
}

export function drawScene(ctx: Ctx, env: DrawEnv, id: SceneId, t: number, dur: number) {
  if (id.startsWith('house-')) return drawHouseAd(ctx, id.slice(6) as HouseAdId, env.L.W, env.L.H, t, dur, env.house ?? EMPTY_HOUSE, env.logo, env.website || 'meeha.news')
  switch (id) {
    case 'breaking':
      return sceneBreaking(ctx, env, t, dur)
    case 'headline':
      return sceneHeadline(ctx, env, t, dur)
    case 'special':
      return sceneSpecial(ctx, env, t, dur)
    case 'swipe':
      return sceneSwipe(ctx, env, t, dur)
    case 'live':
      return sceneLive(ctx, env, t, dur)
    case 'countdown':
      return sceneCountdown(ctx, env, t, dur)
    case 'thanks':
      return sceneThanks(ctx, env, t, dur)
    case 'follow':
      return sceneFollow(ctx, env, t, dur)
    case 'ad-in':
      return sceneAdCard(ctx, env, t, dur, true)
    case 'ad-out':
      return sceneAdCard(ctx, env, t, dur, false)
    case 'nil-reveal':
      return sceneNilReveal(ctx, env, t, dur)
    case 'tv-open':
      return sceneTvOpen(ctx, env, t, dur)
    case 'investigation':
      return sceneInvestigation(ctx, env, t, dur)
    case 'sports':
      return sceneSports(ctx, env, t, dur)
    case 'showbiz':
      return sceneShowbiz(ctx, env, t, dur)
    case 'nil-end':
      return sceneNilEnd(ctx, env, t, dur)
    case 'endscreen':
      return sceneEndScreen(ctx, env, t, dur)
    case 'credits':
      return sceneCredits(ctx, env, t, dur)
    case 'shatter':
      return sceneShatter(ctx, env, t, dur)
    case 'globe':
      return sceneGlobe(ctx, env, t, dur)
    case 'kinetic':
      return sceneKinetic(ctx, env, t, dur)
    case 'split':
      return sceneSplit(ctx, env, t, dur)
    case 'subscribe':
      return sceneSubscribe(ctx, env, t, dur)
    case 'staytuned':
      return sceneStayTuned(ctx, env, t, dur)
    case 'thanks-burst':
      return sceneThanksBurst(ctx, env, t, dur)
    default:
      return drawPackScene(ctx, env, id, t, dur)
  }
}

// ---------------------------------------------------------------------------
// One output frame
// ---------------------------------------------------------------------------

/** Side-by-side halves of the video box: left/right on a wide box, top/bottom on a tall one. */
export function splitRects(r: Rect): [Rect, Rect] {
  const g = Math.max(2, Math.round(Math.min(r.w, r.h) * 0.006))
  if (r.w >= r.h) {
    const w = (r.w - g) / 2
    return [
      { x: r.x, y: r.y, w, h: r.h },
      { x: r.x + w + g, y: r.y, w, h: r.h },
    ]
  }
  const h = (r.h - g) / 2
  return [
    { x: r.x, y: r.y, w: r.w, h },
    { x: r.x, y: r.y + h + g, w: r.w, h },
  ]
}

/** The picture-in-picture window inside the video box. */
export function pipRect(cfg: EditConfig, r: Rect, pip: Picture | null, s: number): Rect {
  const p = cfg.pip!
  const aspect = pip && pip.w > 0 ? pip.h / pip.w : 9 / 16
  let w = r.w * p.size
  let h = w * aspect
  if (h > r.h * 0.5) {
    h = r.h * 0.5
    w = h / aspect
  }
  const m = 30 * s
  const x = p.corner === 'tl' || p.corner === 'bl' ? r.x + m : r.x + r.w - w - m
  const y = p.corner === 'tl' || p.corner === 'tr' ? r.y + m : r.y + r.h - h - m
  return { x, y, w, h }
}

function pipLabel(ctx: Ctx, text: string, x: number, y: number, s: number, accent: string) {
  if (!text.trim()) return
  ctx.save()
  ctx.font = bodyFont(700, 40 * s)
  const w = ctx.measureText(text).width + 44 * s
  fillRoundRect(ctx, x, y, w, 64 * s, 10 * s, 'rgba(11,15,25,0.84)')
  ctx.fillStyle = accent
  ctx.fillRect(x, y, 9 * s, 64 * s)
  ctx.fillStyle = '#FFFFFF'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, x + 25 * s, y + 34 * s)
  ctx.restore()
}

/** The main picture, with the second video beside it or in a window when one is on. */
function drawMainArea(ctx: Ctx, env: DrawEnv, seg: Segment, local: number, src: number, pic: Picture | null, pip: Picture | null) {
  const { L, cfg } = env
  const s = L.s / L.k
  const accent = themeOf(cfg.frame.id)?.accent ?? BRAND.red
  const on = pipActive(cfg, src)
  // r52: a highlight at the front pushes in slowly, so the copied moment feels lively
  const freezeZoom = seg.rate === 0 ? 1 + 0.06 * ease.outCubic(win(local, 0, Math.max(0.5, seg.dur))) : seg.teaser && cfg.teaser.zoom ? 1 + 0.08 * ease.inOutCubic(win(local, 0, Math.max(0.5, seg.dur))) : 1
  const picture = (r: Rect, e: DrawEnv) => {
    if (freezeZoom === 1) return drawMainPicture(ctx, e, pic, r, src)
    ctx.save()
    ctx.beginPath()
    ctx.rect(r.x, r.y, r.w, r.h)
    ctx.clip()
    ctx.translate(r.x + r.w / 2, r.y + r.h / 2)
    ctx.scale(freezeZoom, freezeZoom)
    ctx.translate(-(r.x + r.w / 2), -(r.y + r.h / 2))
    drawMainPicture(ctx, e, pic, r, src)
    ctx.restore()
  }
  if (!on || !cfg.pip) {
    picture(L.video, env)
    return
  }
  const p = cfg.pip
  const since = src - p.at
  const left = p.dur === null ? Infinity : p.at + p.dur - src
  if (p.layout === 'split') {
    const [a, b] = splitRects(L.video)
    const k = ease.outCubic(win(since, 0, 0.5)) * (Number.isFinite(left) ? 1 - ease.inCubic(win(0.5 - left, 0, 0.5)) : 1)
    // the halves slide apart from the full picture
    const ka: Rect = { x: lerp(L.video.x, a.x, k), y: lerp(L.video.y, a.y, k), w: lerp(L.video.w, a.w, k), h: lerp(L.video.h, a.h, k) }
    picture(ka, { ...env, cfg: { ...cfg, fit: 'cover' } })
    if (k > 0.02) {
      ctx.save()
      ctx.globalAlpha = Math.min(1, k * 1.5)
      drawPicture(ctx, env, pip, b, 'cover')
      ctx.restore()
      ctx.fillStyle = accent
      if (L.video.w >= L.video.h) ctx.fillRect(a.x + a.w, L.video.y, b.x - a.x - a.w, L.video.h)
      else ctx.fillRect(L.video.x, a.y + a.h, L.video.w, b.y - a.y - a.h)
      ctx.save()
      ctx.globalAlpha = k
      pipLabel(ctx, p.mainLabel, a.x + 20 * s, a.y + 20 * s, s, accent)
      pipLabel(ctx, p.label, b.x + 20 * s, b.y + 20 * s, s, accent)
      ctx.restore()
    }
    return
  }
  picture(L.video, env)
  const r = pipRect(cfg, L.video, pip, s)
  const k = ease.outBack(win(since, 0, 0.45)) * (Number.isFinite(left) ? 1 - ease.inCubic(win(0.4 - left, 0, 0.4)) : 1)
  if (k <= 0.01) return
  ctx.save()
  ctx.translate(r.x + r.w / 2, r.y + r.h / 2)
  ctx.scale(k, k)
  ctx.translate(-(r.x + r.w / 2), -(r.y + r.h / 2))
  ctx.shadowColor = 'rgba(0,0,0,0.5)'
  ctx.shadowBlur = 24 * s
  const bw = 6 * s
  fillRoundRect(ctx, r.x - bw, r.y - bw, r.w + bw * 2, r.h + bw * 2, 16 * s, '#FFFFFF')
  ctx.shadowBlur = 0
  ctx.beginPath()
  ctx.roundRect(r.x, r.y, r.w, r.h, 11 * s)
  ctx.clip()
  drawPicture(ctx, env, pip, r, 'cover')
  ctx.restore()
  ctx.save()
  ctx.globalAlpha = Math.min(1, k)
  const ly = p.corner === 'tl' || p.corner === 'tr' ? r.y + r.h + 14 * s : r.y - 78 * s
  pipLabel(ctx, p.label, r.x, ly, s, accent)
  pipLabel(ctx, p.mainLabel, L.video.x + 24 * s, p.corner === 'tl' || p.corner === 'tr' ? L.video.y + L.video.h - 88 * s : L.video.y + 24 * s, s, accent)
  ctx.restore()
}

/** r66 — only the frame's bands (title above, ticker / ad below), for the full-page studio where the picture is a layer of its own. */
export function drawFrameBands(ctx: Ctx, env: DrawEnv, t: number) {
  const { L, cfg } = env
  const theme = themeOf(cfg.frame.id)
  if (!theme) return
  if (L.header) drawHeader(ctx, env, theme, L.header, t)
  if (L.footer) drawFooter(ctx, env, theme, L.footer, t)
  if (theme.edge && L.header) {
    const p = ease.outCubic(win(t + FRAME_SETTLE, 0.2, 0.7))
    ctx.fillStyle = theme.edge
    ctx.fillRect(L.header.x, cfg.frame.titlePos === 'bottom' ? L.header.y : L.header.y + L.header.h - 5 * L.s, L.header.w * p, 5 * L.s)
  }
  if (cfg.frame.id === 'special') drawBrackets(ctx, L.video, t + FRAME_SETTLE, L.s, '#E8B33A')
}

function drawMain(ctx: Ctx, env: DrawEnv, seg: Segment, local: number, pic: Picture | null, pip: Picture | null = null) {
  const { L, cfg } = env
  const mainT = seg.mainOffset + local
  const theme = themeOf(cfg.frame.id)
  if (theme) {
    ctx.fillStyle = '#000'
    ctx.fillRect(0, 0, L.W, L.H)
  }
  const src = segSource(seg, local)
  drawMainArea(ctx, env, seg, local, src, pic, pip)
  if (seg.rate === 0) drawFreezeOverlay(ctx, L, seg.freezeText ?? '', local, seg.dur)
  if (seg.replay) drawReplayTag(ctx, env, local, seg.dur)
  if (seg.teaser) drawTeaserTag(ctx, env, local, seg.dur, seg.teaser)
  // the glass frame's bands are a frosted copy of the picture
  if (cfg.frame.id === 'glass' && pic) {
    if (L.header) drawBlurFill(ctx, env, pic, L.header, cfg.look.rotate, cfg.look.flip)
    if (L.footer) drawBlurFill(ctx, env, pic, L.footer, cfg.look.rotate, cfg.look.flip)
  }
  // video fades up from black at the very start of the news
  // round 29: only after an intro (a video that starts with the news shows a full picture on frame one)
  if (seg.mainOffset === 0 && env.tl.mainStart > 0.01) blackFade(ctx, L.W, L.H, 1 - win(local, 0, 0.3))

  if (theme) {
    if (L.header) drawHeader(ctx, env, theme, L.header, mainT)
    if (L.footer) drawFooter(ctx, env, theme, L.footer, mainT)
    if (theme.edge && L.header) {
      const p = ease.outCubic(win(mainT + FRAME_SETTLE, 0.2, 0.7))
      ctx.fillStyle = theme.edge
      // under the picture the accent line sits on the band's top edge
      ctx.fillRect(L.header.x, cfg.frame.titlePos === 'bottom' ? L.header.y : L.header.y + L.header.h - 5 * L.s, L.header.w * p, 5 * L.s)
    }
    if (cfg.frame.id === 'special') drawBrackets(ctx, L.video, mainT + FRAME_SETTLE, L.s, '#E8B33A')
  }

  drawLogoBug(ctx, env, mainT)
  drawCornerAd(ctx, env, mainT)
  drawWatermark(ctx, env, mainT)
  const srcEnd = env.tl.segments.reduce((m, x) => (x.kind === 'main' ? Math.max(m, segSourceEnd(x)) : m), 0)
  const stacks: Record<string, number> = {}
  // a highlight shows the moment itself: no name plates over it (subtitles stay)
  for (const c of seg.teaser ? [] : cfg.captions) {
    const dur = c.dur ?? Math.max(1, srcEnd - c.at)
    if (src < c.at || src >= c.at + dur) continue
    const used = drawCaption(ctx, env, c, src - c.at, c.dur === null ? dur + 1 : dur, theme?.accent ?? BRAND.red, stacks[c.pos] ?? 0)
    stacks[c.pos] = (stacks[c.pos] ?? 0) + used
  }
  // r59: ready-made animated graphics (not over a highlight at the front)
  if (!seg.teaser && cfg.graphics.length) drawGraphicsAt(ctx, cfg.graphics, L.video, src)
  drawSubtitle(ctx, env, src, stacks.bc ?? 0)
  drawProgress(ctx, env, mainT)
}

/** Round 29 — the subtitle line showing at main-video second `src`. */
export function drawSubtitle(ctx: Ctx, env: DrawEnv, src: number, lift: number) {
  const st = env.cfg.subtitles
  if (!st.on || !st.items.length) return
  const at = src - st.shift
  const line = st.items.find((x) => at >= x.at && at < x.end)
  if (!line) return
  const v = env.L.video
  const u = Math.min(v.w, v.h) / 1080
  const tall = v.h > v.w * 1.2
  // sized by the picture's width: readable on a phone in a reel and on a TV-shaped video alike
  const px = v.w * (tall ? 0.05 : v.h > v.w * 0.8 ? 0.042 : 0.032) * st.size * (st.style === 'pop' ? 1.1 : 1)
  const maxW = v.w * 0.86
  const font = (n: number) => bodyFont(st.style === 'pop' ? 800 : 700, n)
  const fit = fitText(ctx, line.text, font, maxW, 2, px, px * 0.7, 1.28)
  const age = at - line.at
  const pop = st.style === 'pop' ? ease.outBack(win(age, 0, 0.18)) : 1
  const alpha = win(age, 0, 0.12) * (1 - win(at, line.end - 0.08, line.end))
  if (alpha <= 0) return
  const bottom = v.y + v.h - (tall ? v.h * 0.2 : v.h * 0.07) - lift
  ctx.save()
  ctx.globalAlpha *= alpha
  ctx.font = font(fit.size)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const cx = v.x + v.w / 2
  const n = fit.lines.length
  fit.lines.forEach((l, i) => {
    const cy = bottom - (n - i - 0.5) * fit.lineHeight
    const w = ctx.measureText(l).width
    ctx.save()
    ctx.translate(cx, cy)
    ctx.scale(pop, pop)
    if (st.style === 'box' || st.style === 'pop') {
      const padX = fit.size * 0.45
      fillRoundRect(ctx, -w / 2 - padX, -fit.lineHeight / 2 + 2 * u, w + padX * 2, fit.lineHeight - 4 * u, fit.size * 0.18, st.style === 'pop' ? '#FFD400' : 'rgba(0,0,0,0.74)')
      ctx.fillStyle = st.style === 'pop' ? '#111111' : '#FFFFFF'
    } else {
      ctx.lineJoin = 'round'
      ctx.lineWidth = fit.size * 0.16
      ctx.strokeStyle = 'rgba(0,0,0,0.9)'
      ctx.strokeText(l, 0, fit.size * 0.04)
      ctx.fillStyle = '#FFFFFF'
    }
    ctx.fillText(l, 0, fit.size * 0.04)
    ctx.restore()
  })
  ctx.restore()
}

const PROGRESS_COLORS = { red: '#E11D2E', yellow: '#FFC20E', blue: '#2563EB', white: '#FFFFFF', tri: '#FFC20E' } as const

/** Round 29 — a reel-style bar along the bottom of the picture: how much of the news has played. */
export function drawProgress(ctx: Ctx, env: DrawEnv, mainT: number) {
  const pr = env.cfg.progress
  if (!pr.on || env.tl.mainDuration <= 0) return
  const v = env.L.video
  const h = Math.max(6, Math.round(Math.max(v.w, v.h) * 0.0055))
  const p = clamp(mainT / env.tl.mainDuration)
  const y = v.y + v.h - h
  ctx.save()
  ctx.fillStyle = 'rgba(255,255,255,0.28)'
  ctx.fillRect(v.x, y, v.w, h)
  if (pr.color === 'tri') {
    // round 30: the brand red, yellow and green along the played part
    const g = ctx.createLinearGradient(v.x, 0, v.x + v.w, 0)
    g.addColorStop(0, TRI.red)
    g.addColorStop(0.5, TRI.yellow)
    g.addColorStop(1, TRI.green)
    ctx.fillStyle = g
  } else ctx.fillStyle = PROGRESS_COLORS[pr.color]
  ctx.fillRect(v.x, y, v.w * p, h)
  // a small glowing head
  ctx.shadowColor = PROGRESS_COLORS[pr.color]
  ctx.shadowBlur = h * 2
  ctx.fillRect(v.x + v.w * p - h, y, h, h)
  ctx.restore()
}

/** Round 26 — the slowed second pass of an action replay: a white flash, then a "রিপ্লে" tag in the corner. */
function drawReplayTag(ctx: Ctx, env: DrawEnv, local: number, dur: number) {
  const { L } = env
  const s = L.s / L.k
  const v = L.video
  const flash = 1 - win(local, 0, 0.35)
  if (flash > 0) {
    ctx.save()
    ctx.globalAlpha = flash * 0.75
    ctx.fillStyle = '#FFFFFF'
    ctx.fillRect(v.x, v.y, v.w, v.h)
    ctx.restore()
  }
  const appear = ease.outBack(win(local, 0.15, 0.55)) * (1 - win(local, dur - 0.4, dur))
  if (appear <= 0.01) return
  const h = 58 * s
  const x = v.x + 28 * s
  const y = v.y + 28 * s
  ctx.save()
  ctx.font = dispFont(800, h * 0.52)
  const text = 'স্লো মোশন রিপ্লে'
  const w = ctx.measureText(text).width + h * 1.5
  ctx.translate(x, y + h / 2)
  ctx.scale(appear, appear)
  fillRoundRect(ctx, 0, -h / 2, w, h, h / 2, 'rgba(11,42,107,0.92)')
  // a turning "replay" ring
  ctx.strokeStyle = '#FFC20E'
  ctx.lineWidth = 5 * s
  ctx.beginPath()
  const a0 = local * 4
  ctx.arc(h * 0.55, 0, h * 0.24, a0, a0 + Math.PI * 1.5)
  ctx.stroke()
  ctx.fillStyle = '#FFFFFF'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, h * 1.0, h * 0.04)
  ctx.restore()
}

/** r52 — the small tag over a highlight at the front ("হাইলাইট"), with dots for how many there are. */
function drawTeaserTag(ctx: Ctx, env: DrawEnv, local: number, dur: number, n: number) {
  const text = env.cfg.teaser.tag.trim()
  const count = env.cfg.teaser.items.length
  if (!text && count < 2) return
  const { L } = env
  const s = L.s / L.k
  const v = L.video
  const appear = ease.outBack(win(local, 0.12, 0.5)) * (1 - win(local, dur - 0.3, dur))
  if (appear <= 0.01) return
  const h = 56 * s
  const x = v.x + 28 * s
  const y = v.y + 28 * s
  ctx.save()
  ctx.font = dispFont(800, h * 0.5)
  const tw = text ? ctx.measureText(text).width : 0
  const dots = count > 1 ? count * 16 * s + 8 * s : 0
  const w = h * 0.95 + tw + dots + h * 0.45
  ctx.translate(x, y + h / 2)
  ctx.scale(appear, appear)
  fillRoundRect(ctx, 0, -h / 2, w, h, h / 2, 'rgba(227,6,19,0.94)')
  // a small "play" triangle
  ctx.fillStyle = '#FFFFFF'
  ctx.beginPath()
  ctx.moveTo(h * 0.38, -h * 0.18)
  ctx.lineTo(h * 0.38, h * 0.18)
  ctx.lineTo(h * 0.68, 0)
  ctx.closePath()
  ctx.fill()
  ctx.textBaseline = 'middle'
  if (text) ctx.fillText(text, h * 0.92, h * 0.04)
  for (let i = 0; i < count && count > 1; i++) {
    ctx.globalAlpha = i + 1 === n ? 1 : 0.45
    ctx.beginPath()
    ctx.arc(h * 0.92 + tw + 16 * s + i * 16 * s, 0, (i + 1 === n ? 5 : 4) * s, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
}

function drawClipFull(ctx: Ctx, env: DrawEnv, pic: Picture | null, local: number, dur: number, fadeIn: boolean) {
  const { W, H } = env.L
  drawPicture(ctx, env, pic, { x: 0, y: 0, w: W, h: H }, 'blur')
  if (fadeIn) blackFade(ctx, W, H, 1 - win(local, 0, 0.2))
  blackFade(ctx, W, H, win(local, dur - 0.2, dur))
}

function drawAdTag(ctx: Ctx, env: DrawEnv) {
  const s = env.L.s
  ctx.save()
  ctx.font = bodyFont(700, 26 * s)
  const w = ctx.measureText('বিজ্ঞাপন').width + 36 * s
  fillRoundRect(ctx, 24 * s, 24 * s, w, 46 * s, 10 * s, 'rgba(250,204,21,0.95)')
  ctx.fillStyle = '#0B0F19'
  ctx.textBaseline = 'middle'
  ctx.fillText('বিজ্ঞাপন', 42 * s, 48 * s)
  ctx.restore()
}

const BN_DIGITS = '০১২৩৪৫৬৭৮৯'
const bnDig = (n: number) => String(n).replace(/[0-9]/g, (d) => BN_DIGITS[Number(d)])

/**
 * r51 (Hafiz) — how long the mid-video ad still runs: "৫ সেকেন্ডে খবরে ফিরছি" with a ring that empties, in the top
 * corner (opposite the ad tag) or at the top middle, so the viewer knows the ad is 5 s and not 7 s.
 */
function drawAdTimer(ctx: Ctx, env: DrawEnv, local: number, dur: number) {
  const where = env.cfg.adTimer ?? 'corner'
  if (where === 'off' || dur <= 0) return
  const s = env.L.s
  const left = Math.max(0, Math.ceil(dur - local - 0.001))
  const p = clamp(local / dur, 0, 1)
  const label = left > 0 ? `${bnDig(left)} সেকেন্ডে খবরে ফিরছি` : 'খবরে ফিরছি'
  ctx.save()
  ctx.globalAlpha = 1 - win(local, dur - 0.15, dur) // leaves with the ad
  ctx.font = bodyFont(700, 36 * s)
  const h = 68 * s
  const rr = 19 * s
  const tw = ctx.measureText(label).width
  const w = tw + rr * 2 + 50 * s
  const x = where === 'center' ? (env.L.W - w) / 2 : env.L.W - w - 28 * s
  const y = 28 * s
  fillRoundRect(ctx, x, y, w, h, h / 2, 'rgba(11,15,25,0.78)')
  const cx = x + 18 * s + rr
  const cy = y + h / 2
  ctx.lineWidth = 5 * s
  ctx.strokeStyle = 'rgba(255,255,255,0.25)'
  ctx.beginPath()
  ctx.arc(cx, cy, rr, 0, Math.PI * 2)
  ctx.stroke()
  ctx.strokeStyle = '#FACC15'
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.arc(cx, cy, rr, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - p))
  ctx.stroke()
  ctx.fillStyle = '#FFFFFF'
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'left'
  ctx.fillText(label, cx + rr + 14 * s, cy + 1 * s)
  ctx.restore()
}

/** Paints output time T. `pic` is the current picture of the segment's clip (if any). */
export function drawOutputFrame(ctx: Ctx, env: DrawEnv, seg: Segment, T: number, pic: Picture | null, pip: Picture | null = null) {
  const local = clamp(T - seg.t0, 0, seg.dur)
  ctx.save()
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'
  ctx.textAlign = 'left'
  switch (seg.kind) {
    case 'main':
      drawMain(ctx, env, seg, local, pic, pip)
      break
    case 'intro':
    case 'outro':
      if (seg.scene && seg.cover) drawCover(ctx, env, seg.scene, seg.cover, local, seg.dur)
      else if (seg.scene) drawScene(ctx, env, seg.scene, local, seg.dur)
      else drawClipFull(ctx, env, pic, local, seg.dur, seg.kind === 'outro')
      break
    case 'ad':
      if (seg.scene) drawScene(ctx, env, seg.scene, local, seg.dur)
      else {
        drawClipFull(ctx, env, pic, local, seg.dur, true)
        drawAdTag(ctx, env)
      }
      drawAdTimer(ctx, env, local, seg.dur)
      break
    case 'card':
      if (seg.scene) drawScene(ctx, env, seg.scene, local, seg.dur)
      break
  }
  const tr = transitionAt(env.tl, env.cfg, T)
  if (tr) drawTransition(ctx, tr.id, tr.p, tr.region === 'video' ? env.L.video : { x: 0, y: 0, w: env.L.W, h: env.L.H }, env.L.s / env.L.k, env.scratch.box, env.logo)
  ctx.restore()
}

/** When an intro looks finished: its title and design are all in, nothing has left yet. */
export function introSettledAt(scene: SceneId, dur: number) {
  const custom: Partial<Record<SceneId, number>> = { kinetic: 3, 'tv-open': 2.6, countdown: 3 }
  return Math.min(custom[scene] ?? packSettledAt(scene) ?? dur * 0.55, dur - 0.6)
}

/**
 * Round 29 — the opening cover: the intro's finished look, held still with
 * a slow push-in and one light sweep, so the first frame (what players and
 * feeds show before play) is the full design. Without a transition it melts
 * into the start of the intro.
 */
function drawCover(ctx: Ctx, env: DrawEnv, scene: SceneId, sceneDur: number, local: number, dur: number) {
  const { W, H } = env.L
  const at = introSettledAt(scene, sceneDur)
  ctx.save()
  const z = 1 + 0.025 * ease.outCubic(win(local, 0, dur))
  ctx.translate(W / 2, H / 2)
  ctx.scale(z, z)
  ctx.translate(-W / 2, -H / 2)
  drawScene(ctx, env, scene, at, sceneDur)
  ctx.restore()
  lightSweep(ctx, { x: 0, y: 0, w: W, h: H }, local, 1000, 0.1, 0.16)
  if (env.cfg.transition.id === 'none') {
    const p = win(local, dur - 0.3, dur)
    if (p > 0) {
      ctx.save()
      ctx.globalAlpha = p
      drawScene(ctx, env, scene, 0, sceneDur)
      ctx.restore()
    }
  }
}

/** Sound-effect cues on the output timeline (whoosh / hit / chime). */
export type SfxKind = SfxId
export function sfxCues(tl: Timeline, cfg: EditConfig): { t: number; kind: SfxKind; gain: number }[] {
  const cues: { t: number; kind: SfxKind; gain: number }[] = []
  // round 26: sounds placed from the library play wherever their moment of the news is shown
  for (const p of cfg.sounds) {
    for (const s of tl.segments) {
      if (s.kind !== 'main' || s.rate <= 0 || s.teaser) continue
      const end = segSourceEnd(s)
      if (p.at >= s.clipStart - 1e-3 && p.at < end) {
        cues.push({ t: s.t0 + (p.at - s.clipStart) / s.rate, kind: p.id, gain: p.vol })
        break
      }
    }
  }
  if (!cfg.audio.sfx) return cues
  for (const s of tl.segments) {
    if (s.cover) continue
    if (s.scene === 'breaking') cues.push({ t: s.t0, kind: 'whoosh', gain: 0.8 }, { t: s.t0 + 0.17, kind: 'hit', gain: 1 }, { t: s.t0 + s.dur - 0.5, kind: 'whoosh', gain: 0.6 })
    else if (s.scene === 'headline') cues.push({ t: s.t0 + 0.05, kind: 'whoosh', gain: 0.6 }, { t: s.t0 + 0.6, kind: 'chime', gain: 0.6 })
    else if (s.scene === 'special') cues.push({ t: s.t0 + 0.08, kind: 'hit', gain: 0.6 }, { t: s.t0 + 0.5, kind: 'chime', gain: 0.55 })
    else if (s.scene === 'thanks') cues.push({ t: s.t0 + 0.45, kind: 'chime', gain: 0.55 })
    else if (s.scene === 'swipe') cues.push({ t: s.t0, kind: 'whoosh', gain: 0.7 }, { t: s.t0 + 0.5, kind: 'whoosh', gain: 0.5 }, { t: s.t0 + 1.05, kind: 'chime', gain: 0.5 }, { t: s.t0 + s.dur - 0.5, kind: 'whoosh', gain: 0.5 })
    else if (s.scene === 'live') cues.push({ t: s.t0 + 0.05, kind: 'soft', gain: 0.6 }, { t: s.t0 + 0.4, kind: 'hit', gain: 0.5 })
    else if (s.scene === 'countdown') cues.push({ t: s.t0 + 0.1, kind: 'hit', gain: 0.55 }, { t: s.t0 + 0.9, kind: 'hit', gain: 0.55 }, { t: s.t0 + 1.7, kind: 'hit', gain: 0.55 }, { t: s.t0 + 2.5, kind: 'whoosh', gain: 0.7 }, { t: s.t0 + 2.6, kind: 'chime', gain: 0.5 })
    else if (s.scene === 'follow') cues.push({ t: s.t0 + 0.4, kind: 'chime', gain: 0.45 }, { t: s.t0 + 1.3, kind: 'soft', gain: 0.6 }, { t: s.t0 + 2.05, kind: 'soft', gain: 0.6 }, { t: s.t0 + 2.8, kind: 'soft', gain: 0.6 })
    else if (s.scene === 'ad-in' || s.scene === 'ad-out') cues.push({ t: s.t0, kind: 'soft', gain: 0.5 })
    else if (s.scene === 'nil-reveal' || s.scene === 'tv-open') cues.push({ t: s.t0 + 0.1, kind: 'whoosh', gain: 0.6 }, { t: s.t0 + 0.5, kind: 'ident', gain: 0.7 })
    else if (s.scene === 'investigation') cues.push({ t: s.t0 + 0.1, kind: 'heartbeat', gain: 0.6 }, { t: s.t0 + 0.35, kind: 'typing', gain: 0.35 }, { t: s.t0 + 1.4, kind: 'hit', gain: 0.5 })
    else if (s.scene === 'sports') cues.push({ t: s.t0, kind: 'whoosh', gain: 0.7 }, { t: s.t0 + 0.6, kind: 'impact', gain: 0.6 })
    else if (s.scene === 'showbiz') cues.push({ t: s.t0 + 0.2, kind: 'riser', gain: 0.4 }, { t: s.t0 + 0.35, kind: 'pop', gain: 0.6 }, { t: s.t0 + 0.6, kind: 'chime', gain: 0.5 })
    else if (s.scene === 'nil-end' || s.scene === 'endscreen' || s.scene === 'credits') cues.push({ t: s.t0 + 0.15, kind: 'ident', gain: 0.55 })
    else if (s.scene === 'shatter') cues.push({ t: s.t0, kind: 'breaking', gain: 0.55 }, { t: s.t0 + 0.72, kind: 'impact', gain: 0.7 }, { t: s.t0 + 1.25, kind: 'whoosh', gain: 0.4 })
    else if (s.scene === 'globe') cues.push({ t: s.t0 + 0.05, kind: 'riser', gain: 0.35 }, { t: s.t0 + 0.8, kind: 'ident', gain: 0.6 })
    // the words take 1.7 s whatever their number; the drum roll's last hit lands as the full line appears
    else if (s.scene === 'kinetic') cues.push({ t: s.t0, kind: 'drumroll', gain: 0.6 }, { t: s.t0 + 1.85, kind: 'sting', gain: 0.45 })
    else if (s.scene === 'split') cues.push({ t: s.t0 + 0.3, kind: 'transition', gain: 0.5 }, { t: s.t0 + 1.5, kind: 'chime', gain: 0.45 })
    else if (s.scene === 'subscribe') cues.push({ t: s.t0 + 0.5, kind: 'pop', gain: 0.6 }, { t: s.t0 + 1.75, kind: 'camera', gain: 0.4 }, { t: s.t0 + 2.2, kind: 'notify', gain: 0.6 })
    else if (s.scene === 'staytuned') cues.push({ t: s.t0 + 0.05, kind: 'reverse', gain: 0.45 }, { t: s.t0 + 0.7, kind: 'ident', gain: 0.6 })
    else if (s.scene === 'thanks-burst') cues.push({ t: s.t0 + 0.3, kind: 'pop', gain: 0.6 }, { t: s.t0 + 0.32, kind: 'sparkle', gain: 0.5 }, { t: s.t0 + 0.6, kind: 'applause', gain: 0.35 })
    else if (s.scene && PACK_SCENE_SFX[s.scene]) for (const [dt, kind, gain] of PACK_SCENE_SFX[s.scene]!) cues.push({ t: s.t0 + dt, kind, gain })
    else if (s.scene?.startsWith('house-')) cues.push({ t: s.t0 + 0.1, kind: 'whoosh', gain: 0.5 }, { t: s.t0 + 1.3, kind: 'pop', gain: 0.6 }, { t: s.t0 + 0.5, kind: 'chime', gain: 0.4 })
  }
  if (cfg.frame.id !== 'none') cues.push({ t: tl.mainStart, kind: 'whoosh', gain: 0.35 })
  for (const s of tl.segments) if (s.rate === 0) cues.push({ t: s.t0, kind: 'hit', gain: 0.35 })
  for (const s of tl.segments) if (s.replay) cues.push({ t: s.t0, kind: 'whoosh', gain: 0.4 })
  const trKind = (id: TransitionId): SfxKind => (id === 'fade' ? 'soft' : id === 'st-glitch' ? 'glitch' : id === 'st-breaking' ? 'whoosh-fast' : id === 'st-ink' || id === 'st-nil' ? 'whoosh-air' : 'whoosh')
  for (const x of transitionTimes(tl, cfg)) cues.push({ t: x.t - x.dur * 0.4, kind: trKind(x.id), gain: 0.45 })
  return cues
}
