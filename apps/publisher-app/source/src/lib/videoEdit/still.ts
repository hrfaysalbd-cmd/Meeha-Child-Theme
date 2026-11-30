/**
 * r52 (Hafiz) — "নতুন ভিডিও বানান": a picture (a photo or a newspaper cutting) shown for a few
 * seconds with movement, so a news-reading video can be built from pictures and short clips under
 * a voice. Used by the join (export) and by the create page's live preview, so both look the same.
 *
 * Movements: slow zoom in / out, pan left / right, scroll up / down (a long cutting is read from
 * top to bottom), or a near-still push. "auto" picks one by the picture's shape and its place in
 * the list, so a row of pictures never repeats the same move.
 */
export type StillMotion = 'auto' | 'zoom-in' | 'zoom-out' | 'pan-left' | 'pan-right' | 'pan-up' | 'pan-down' | 'still'
export type StillStyle = 'photo' | 'clipping'

export const STILL_MOTIONS: { id: StillMotion; name: string }[] = [
  { id: 'auto', name: 'নিজে থেকে' },
  { id: 'zoom-in', name: 'জুম ইন' },
  { id: 'zoom-out', name: 'জুম আউট' },
  { id: 'pan-left', name: 'বাঁয়ে সরে' },
  { id: 'pan-right', name: 'ডানে সরে' },
  { id: 'pan-up', name: 'ওপর থেকে নিচে পড়া' },
  { id: 'pan-down', name: 'নিচ থেকে ওপরে' },
  { id: 'still', name: 'প্রায় স্থির' },
]

export interface StillSource {
  img: CanvasImageSource
  w: number
  h: number
  /** Blurred, darkened copy that fills the frame behind (made once per size). */
  bg: HTMLCanvasElement | null
  bgFor: string
}

export function stillSource(img: CanvasImageSource, w: number, h: number): StillSource {
  return { img, w, h, bg: null, bgFor: '' }
}

const easeInOut = (t: number) => 0.5 - Math.cos(Math.PI * Math.max(0, Math.min(1, t))) / 2

/** The move a picture gets when the desk leaves "নিজে থেকে". */
export function resolveMotion(m: StillMotion, index: number, w: number, h: number, W: number, H: number, style: StillStyle): Exclude<StillMotion, 'auto'> {
  if (m !== 'auto') return m
  const pr = h / Math.max(1, w)
  const fr = H / Math.max(1, W)
  // a cutting much taller than the frame is read top to bottom
  if (pr > fr * 1.35) return 'pan-up'
  if (style === 'clipping') return index % 2 ? 'zoom-out' : 'zoom-in'
  // a wide picture in a tall frame pans across it
  if (pr < fr * 0.7) return index % 2 ? 'pan-right' : 'pan-left'
  return (['zoom-in', 'pan-left', 'zoom-out', 'pan-right'] as const)[index % 4]
}

function background(src: StillSource, W: number, H: number, dark: number) {
  const key = `${W}x${H}:${dark}`
  if (src.bg && src.bgFor === key) return src.bg
  const k = 1 / 10
  const bw = Math.max(8, Math.round(W * k))
  const bh = Math.max(8, Math.round(H * k))
  const small = document.createElement('canvas')
  small.width = bw
  small.height = bh
  const s = small.getContext('2d')!
  const ck = Math.max(bw / src.w, bh / src.h) * 1.12
  s.filter = 'blur(2px)'
  s.drawImage(src.img, (bw - src.w * ck) / 2, (bh - src.h * ck) / 2, src.w * ck, src.h * ck)
  s.filter = 'none'
  s.fillStyle = `rgba(0,0,0,${dark})`
  s.fillRect(0, 0, bw, bh)
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const g = c.getContext('2d')!
  g.imageSmoothingEnabled = true
  g.imageSmoothingQuality = 'high'
  g.drawImage(small, 0, 0, W, H)
  src.bg = c
  src.bgFor = key
  return c
}

/**
 * Paints the picture at `p` (0 → 1 through its time on screen) over the whole W×H canvas.
 * `motion` must already be resolved (not "auto").
 */
export function drawStill(ctx: CanvasRenderingContext2D, src: StillSource, W: number, H: number, p: number, motion: Exclude<StillMotion, 'auto'>, style: StillStyle) {
  const e = easeInOut(p)
  const { w, h } = src
  if (!(w > 0 && h > 0)) {
    ctx.fillStyle = '#000'
    ctx.fillRect(0, 0, W, H)
    return
  }
  ctx.save()
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  const pr = h / w
  const fr = H / W
  const tall = pr > fr * 1.35

  if (style === 'clipping') {
    // a paper cutting on a dark, blurred copy of itself, with a soft shadow and a slight tilt
    ctx.drawImage(background(src, W, H, 0.55), 0, 0, W, H)
    const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.2, W / 2, H / 2, Math.max(W, H) * 0.75)
    vg.addColorStop(0, 'rgba(0,0,0,0)')
    vg.addColorStop(1, 'rgba(0,0,0,0.45)')
    ctx.fillStyle = vg
    ctx.fillRect(0, 0, W, H)
    const boxW = W * (tall ? 0.8 : 0.86)
    const boxH = H * 0.84
    let cw: number
    let ch: number
    if (tall && (motion === 'pan-up' || motion === 'pan-down')) {
      cw = boxW
      ch = cw * pr
    } else {
      const k = Math.min(boxW / w, boxH / h)
      cw = w * k
      ch = h * k
    }
    const zoom = motion === 'zoom-in' ? 1 + 0.08 * e : motion === 'zoom-out' ? 1.08 - 0.08 * e : motion === 'still' ? 1 + 0.025 * e : 1.02
    const tilt = ((-2.2 + 1.6 * e) * Math.PI) / 180
    let cy = H / 2
    let cx = W / 2
    if (ch * zoom > H * 0.92 && (motion === 'pan-up' || motion === 'pan-down')) {
      const over = ch * zoom - H * 0.84
      const k = motion === 'pan-up' ? e : 1 - e
      cy = H / 2 + over / 2 - over * k
    } else if (motion === 'pan-left' || motion === 'pan-right') {
      const d = W * 0.04
      cx = W / 2 + (motion === 'pan-left' ? d - 2 * d * e : -d + 2 * d * e)
    }
    ctx.translate(cx, cy)
    ctx.rotate(tilt)
    ctx.scale(zoom, zoom)
    const border = Math.max(4, Math.round(Math.min(W, H) * 0.012))
    ctx.shadowColor = 'rgba(0,0,0,0.55)'
    ctx.shadowBlur = Math.min(W, H) * 0.04
    ctx.shadowOffsetY = Math.min(W, H) * 0.012
    ctx.fillStyle = '#F7F3E8'
    ctx.fillRect(-cw / 2 - border, -ch / 2 - border, cw + border * 2, ch + border * 2)
    ctx.shadowColor = 'transparent'
    ctx.drawImage(src.img, -cw / 2, -ch / 2, cw, ch)
    ctx.restore()
    return
  }

  // a photo: fills the frame when its shape is close, else sits on its own blurred copy
  const close = Math.abs(Math.log(pr / fr)) < Math.log(1.25)
  const fitIn = Math.min(W / w, H / h)
  let base: number
  if (close) base = Math.max(W / w, H / h)
  // a pan travels across the picture: fill the frame's other side (at most 2.2× the frame's width / height)
  else if ((motion === 'pan-left' || motion === 'pan-right') && pr < fr) base = Math.max(fitIn, Math.min(H / h, (2.2 * W) / w))
  else if ((motion === 'pan-up' || motion === 'pan-down') && pr > fr) base = Math.max(fitIn, Math.min(W / w, (2.2 * H) / h))
  else base = fitIn
  const filled = w * base >= W - 1 && h * base >= H - 1
  if (!filled) ctx.drawImage(background(src, W, H, 0.35), 0, 0, W, H)
  const panZoom = 1.12
  let z = 1
  let dx = 0
  let dy = 0
  switch (motion) {
    case 'zoom-in':
      z = 1 + 0.14 * e
      break
    case 'zoom-out':
      z = 1.14 - 0.14 * e
      break
    case 'still':
      z = 1 + 0.03 * e
      break
    case 'pan-left':
    case 'pan-right': {
      z = close ? panZoom : 1.02
      const room = Math.max(0, w * base * z - W) / 2 || W * 0.03
      dx = motion === 'pan-left' ? room - 2 * room * e : -room + 2 * room * e
      break
    }
    case 'pan-up':
    case 'pan-down': {
      z = close ? panZoom : 1.02
      const room = Math.max(0, h * base * z - H) / 2 || H * 0.03
      dy = motion === 'pan-up' ? room - 2 * room * e : -room + 2 * room * e
      break
    }
  }
  const dw = w * base * z
  const dh = h * base * z
  if (!filled) {
    ctx.shadowColor = 'rgba(0,0,0,0.45)'
    ctx.shadowBlur = Math.min(W, H) * 0.03
  }
  ctx.drawImage(src.img, (W - dw) / 2 + dx, (H - dh) / 2 + dy, dw, dh)
  ctx.restore()
}
