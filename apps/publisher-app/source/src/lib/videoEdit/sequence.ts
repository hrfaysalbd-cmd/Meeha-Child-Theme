/**
 * r52 (Hafiz) — "নতুন ভিডিও বানান": the live preview of a video built from pictures, newspaper
 * cuttings and short clips under a voice. It paints with the same drawStill() / drawFitted() /
 * drawTransition() as the join, so what plays here is what gets made.
 */
import { drawFitted, drawTransition, planJoin, type JoinPlan, type TransitionKind } from './join'
import { drawStill, resolveMotion, type StillMotion, type StillSource, type StillStyle } from './still'

export interface SeqImage {
  kind: 'image'
  still: StillSource
  motion: StillMotion
  style: StillStyle
  len: number
}
export interface SeqVideo {
  kind: 'video'
  el: HTMLVideoElement
  trimStart: number
  len: number
  volume: number
}
export type SeqItem = SeqImage | SeqVideo

/** The joins between the items: one design for all, or "মিশ্র" (a different one each time). */
export const MIX_KINDS: TransitionKind[] = ['crossfade', 'zoom', 'slideLeft', 'wipe', 'dipBlack', 'blur', 'slideUp']
export function joinKinds(n: number, mode: TransitionKind | 'mix'): TransitionKind[] {
  return Array.from({ length: Math.max(0, n - 1) }, (_, i) => (mode === 'mix' ? MIX_KINDS[i % MIX_KINDS.length] : mode))
}

export class SequencePreview {
  private canvas: HTMLCanvasElement
  private ctx: CanvasRenderingContext2D
  private layers: { c: HTMLCanvasElement; g: CanvasRenderingContext2D }[]
  private items: SeqItem[] = []
  private kinds: TransitionKind[] = []
  private plan: JoinPlan = { starts: [], lengths: [], overlaps: [], total: 0 }
  private W = 1080
  private H = 1920
  private T = 0
  private playing = false
  private wall = 0
  private t0 = 0
  private raf = 0
  private voice: HTMLAudioElement | null = null
  private voiceVol = 1
  private onTime: (t: number, playing: boolean) => void
  private active = new Set<number>()

  constructor(canvas: HTMLCanvasElement, onTime: (t: number, playing: boolean) => void) {
    this.canvas = canvas
    this.ctx = canvas.getContext('2d')!
    this.layers = [0, 1].map(() => {
      const c = document.createElement('canvas')
      return { c, g: c.getContext('2d')! }
    })
    this.onTime = onTime
    this.raf = requestAnimationFrame(this.loop)
  }

  get duration() {
    return this.plan.total
  }

  get time() {
    return this.T
  }

  set(items: SeqItem[], mode: TransitionKind | 'mix', tdur: number, W: number, H: number) {
    this.items = items
    // a paused preview repaints when a clip has found the asked-for frame
    for (const it of items) {
      if (it.kind !== 'video') continue
      it.el.onseeked = () => !this.playing && this.draw()
      it.el.onloadeddata = () => !this.playing && this.draw()
    }
    this.kinds = joinKinds(items.length, mode)
    this.plan = planJoin(
      items.map((x) => x.len),
      this.kinds,
      tdur,
    )
    // a small preview canvas: the shape of the finished video, at most 640 on the long side
    const k = Math.min(1, 640 / Math.max(W, H))
    const w = Math.max(2, Math.round(W * k))
    const h = Math.max(2, Math.round(H * k))
    this.W = w
    this.H = h
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w
      this.canvas.height = h
    }
    for (const l of this.layers) {
      l.c.width = w
      l.c.height = h
    }
    if (this.T > this.plan.total) this.T = Math.max(0, this.plan.total - 0.05)
    this.draw()
  }

  setVoice(url: string | null, vol: number) {
    this.voiceVol = vol
    if (this.voice && this.voice.src !== url) {
      this.voice.pause()
      this.voice = null
    }
    if (url && !this.voice) {
      this.voice = new Audio(url)
      this.voice.preload = 'auto'
    }
    if (this.voice) this.voice.volume = Math.min(1, Math.max(0, vol))
  }

  play() {
    if (!this.items.length) return
    if (this.T >= this.plan.total - 0.05) this.T = 0
    this.playing = true
    this.wall = performance.now()
    this.t0 = this.T
    this.active.clear()
    if (this.voice) {
      this.voice.currentTime = this.T
      this.voice.volume = Math.min(1, this.voiceVol)
      if (this.T < (this.voice.duration || Infinity)) this.voice.play().catch(() => undefined)
    }
    this.onTime(this.T, true)
  }

  pause() {
    this.playing = false
    this.voice?.pause()
    for (const it of this.items) if (it.kind === 'video') it.el.pause()
    this.active.clear()
    this.onTime(this.T, false)
  }

  toggle() {
    if (this.playing) this.pause()
    else this.play()
  }

  seek(t: number) {
    this.T = Math.max(0, Math.min(t, Math.max(0, this.plan.total - 0.01)))
    if (this.playing) {
      this.pause()
      this.play()
    } else this.draw()
    this.onTime(this.T, this.playing)
  }

  private videoAt(i: number, it: SeqVideo) {
    const want = it.trimStart + Math.max(0, this.T - this.plan.starts[i])
    if (this.playing) {
      if (!this.active.has(i)) {
        this.active.add(i)
        it.el.currentTime = want
        it.el.muted = it.volume <= 0
        it.el.volume = Math.min(1, Math.max(0, it.volume))
        it.el.play().catch(() => {
          it.el.muted = true
          it.el.play().catch(() => undefined)
        })
      } else if (Math.abs(it.el.currentTime - want) > 0.35 && !it.el.seeking) it.el.currentTime = want
    } else if (Math.abs(it.el.currentTime - want) > 0.04 && !it.el.seeking) it.el.currentTime = want
  }

  private paintItem(g: CanvasRenderingContext2D, i: number) {
    const it = this.items[i]
    const { W, H } = this
    if (it.kind === 'image') {
      const p = (this.T - this.plan.starts[i]) / Math.max(0.01, this.plan.lengths[i])
      drawStill(g, it.still, W, H, p, resolveMotion(it.motion, i, it.still.w, it.still.h, W, H, it.style), it.style)
      return
    }
    this.videoAt(i, it)
    const el = it.el
    if (el.readyState >= 2 && el.videoWidth) drawFitted(g, el, el.videoWidth, el.videoHeight, W, H)
    else {
      g.fillStyle = '#000'
      g.fillRect(0, 0, W, H)
    }
  }

  draw() {
    const { W, H, plan } = this
    const ctx = this.ctx
    if (!this.items.length) {
      ctx.fillStyle = '#0b1220'
      ctx.fillRect(0, 0, W, H)
      return
    }
    const act: number[] = []
    for (let i = 0; i < this.items.length; i++) {
      const a = plan.starts[i]
      const b = a + plan.lengths[i]
      if (this.T >= a && this.T < b) act.push(i)
    }
    if (!act.length) act.push(this.items.length - 1)
    // clips that are not showing stop playing
    for (let i = 0; i < this.items.length; i++) {
      const it = this.items[i]
      if (it.kind === 'video' && !act.includes(i) && this.active.has(i)) {
        it.el.pause()
        this.active.delete(i)
      }
    }
    if (act.length >= 2) {
      const [ia, ib] = act
      this.paintItem(this.layers[0].g, ia)
      this.paintItem(this.layers[1].g, ib)
      const d = plan.overlaps[ia] || 0.04
      drawTransition(ctx, this.kinds[ia] ?? 'crossfade', this.layers[0].c, this.layers[1].c, (this.T - plan.starts[ib]) / d, W, H)
    } else this.paintItem(ctx, act[0])
  }

  private loop = () => {
    this.raf = requestAnimationFrame(this.loop)
    if (!this.playing) return
    this.T = this.t0 + (performance.now() - this.wall) / 1000
    if (this.T >= this.plan.total) {
      this.T = Math.max(0, this.plan.total - 0.01)
      this.draw()
      this.pause()
      return
    }
    this.draw()
    this.onTime(this.T, true)
  }

  destroy() {
    cancelAnimationFrame(this.raf)
    this.pause()
    this.voice = null
  }
}
