/**
 * r66 — the studio's preview. The sound card's clock leads; every screen refresh paints the frame
 * that belongs to that moment. Videos are read a little ahead of time, so a cut plays through.
 */
import { SAMPLE_RATE } from '../lib/videoEdit/audio'
import type { Picture } from '../lib/videoEdit/draw'
import { musicBuffer } from '../lib/videoEdit/music'
import type { WrappedCanvas } from 'mediabunny'
import { Bank, sinkFor } from './bank'
import { drawFrame, forgetTextLayouts, srcTime, tailOf, type Kit, type Pictures } from './compose'
import { Mixer, newState, type MixState } from './mixer'
import { canvasOf, clipEnd, FPS, projectEnd, type Clip, type Project } from './model'

const WINDOW = 0.5
const AHEAD = 1.6
const POOL = 9
const QUEUE = 4

/** Reads one clip's video: in order while playing, one picture at a time while scrubbing. */
class ClipReader {
  private sink: ReturnType<typeof sinkFor> | null = null
  private first = 0
  private end = 0
  private queue: WrappedCanvas[] = []
  private now: WrappedCanvas | null = null
  private run = 0
  private pulling = false
  private wanted = -1
  private still = false
  private shown = -1
  /** Everything has been read: the last picture stays. */
  ended = false
  ready: Promise<void>
  used = 0
  media: string
  private wake: () => void

  constructor(bank: Bank, mediaId: string, width: number, wake: () => void) {
    this.wake = wake
    this.media = mediaId
    this.ready = bank.video(mediaId).then((v) => {
      if (!v) return
      this.sink = sinkFor(v, width, POOL)
      this.first = v.first
      this.end = v.end
    })
  }

  private clampT = (t: number) => Math.max(this.first, Math.min(t, this.end - 0.001))

  /** Playing: starts reading from `src`. */
  start(src: number) {
    const run = ++this.run
    this.queue = []
    this.still = false
    this.ended = false
    void this.ready.then(async () => {
      if (!this.sink || run !== this.run) return
      this.pulling = true
      const it = this.sink.canvases(this.clampT(src))
      try {
        for (;;) {
          const r = await it.next()
          if (r.done) this.ended = run === this.run
          if (r.done || run !== this.run) break
          this.queue.push(r.value)
          while (run === this.run && this.queue.length >= QUEUE) await new Promise((ok) => setTimeout(ok, 8))
          if (run !== this.run) break
        }
      } catch {
        // a damaged part of the file: the last good picture stays
      } finally {
        if (run === this.run) this.pulling = false
        await it.return(undefined)
      }
    })
  }

  get started() {
    return this.run > 0 && (this.pulling || this.queue.length > 0)
  }

  take(src: number): Picture | null {
    // a little early is right: the picture whose time has come
    while (this.queue.length && this.queue[0].timestamp <= src + 0.004) this.now = this.queue.shift()!
    // reading fell far behind (a slow computer): jump to the present
    if (this.queue.length && this.now && src - this.now.timestamp > 1.5) this.start(src + 0.2)
    return this.pic() ?? (this.queue[0] ? wrap(this.queue[0]) : null)
  }

  stop() {
    this.run++
    this.pulling = false
    this.queue = []
    this.still = false
    this.ended = false
  }

  /** Paused: the picture at `src`; the last wish wins. */
  seek(src: number): Picture | null {
    if (Math.abs(src - this.shown) > 1e-4 || !this.now) {
      this.wanted = src
      if (!this.still) void this.pump()
    }
    return this.pic()
  }
  private async pump() {
    this.still = true
    const run = this.run
    await this.ready
    while (this.sink && run === this.run && this.wanted !== this.shown) {
      const t = this.wanted
      const c = await this.sink.getCanvas(this.clampT(t)).catch(() => null)
      if (run !== this.run) return
      this.shown = t
      if (c) this.now = c
      this.wake()
    }
    if (run === this.run) this.still = false
  }
  forgetShown() {
    this.shown = -1
  }
  private pic(): Picture | null {
    return this.now ? wrap(this.now) : null
  }
}
const wrap = (c: WrappedCanvas): Picture => ({ src: c.canvas as CanvasImageSource, w: c.canvas.width, h: c.canvas.height })

export class Player {
  playing = false
  time = 0
  bank: Bank
  kit: Kit
  private p: Project
  private canvas: HTMLCanvasElement | null = null
  private scale = 0.5
  private raf = 0
  private readers = new Map<string, ClipReader>()
  private ac: AudioContext | null = null
  private out: GainNode | null = null
  private run = 0
  private clock = { at: 0, from: 0 }
  private timers = new Set<(t: number) => void>()
  private states = new Set<() => void>()
  volume = 1
  /** Getting ready to play (the first sound is being mixed). */
  starting = false
  private rest = ''

  constructor(bank: Bank, kit: Kit, p: Project) {
    this.bank = bank
    this.kit = kit
    this.p = p
    bank.onReady = () => this.draw()
    bank.onClosed = (id) => this.reopen(id)
    this.warm()
  }

  /** Music is made in the browser: ready before play is pressed. */
  private warm() {
    for (const c of this.p.clips) if (c.music) void musicBuffer(c.music)
  }

  onTime(fn: (t: number) => void) {
    this.timers.add(fn)
    return () => void this.timers.delete(fn)
  }
  onState(fn: () => void) {
    this.states.add(fn)
    return () => void this.states.delete(fn)
  }

  /** `width`: how many screen pixels the preview is wide (it is painted no larger than that). */
  attach(canvas: HTMLCanvasElement | null, width = 960) {
    this.canvas = canvas
    // the graphics card was reset: paint again as soon as the canvas is back
    if (canvas) canvas.oncontextrestored = () => this.draw()
    if (!canvas) return
    const { w, h } = canvasOf(this.p.canvas)
    const k = Math.min(1, Math.max(320, width) / w, 1280 / Math.max(w, h))
    this.scale = k
    const W = Math.round(w * k)
    const H = Math.round(h * k)
    if (canvas.width !== W || canvas.height !== H) {
      canvas.width = W
      canvas.height = H
    }
    this.draw()
  }

  setProject(p: Project) {
    const soundChanged = this.playing && soundKey(p) !== soundKey(this.p)
    this.p = p
    this.warm()
    for (const [id, r] of this.readers) {
      if (!p.clips.some((c) => c.id === id)) {
        r.stop()
        this.readers.delete(id)
      }
    }
    if (this.playing && this.time >= projectEnd(p)) this.pause()
    else if (soundChanged) this.restart()
    this.draw()
  }

  /** The files changed (relinked, or a light copy is ready). */
  refresh() {
    for (const r of this.readers.values()) r.stop()
    this.readers.clear()
    this.kit.backs.clear()
    forgetTextLayouts()
    if (this.playing) this.restart()
    this.draw()
  }

  private reopen(media: string) {
    for (const [id, r] of this.readers) {
      if (r.media !== media) continue
      r.stop()
      this.readers.delete(id)
    }
    if (this.playing) this.restart()
    this.draw()
  }

  private reader(c: Clip) {
    let r = this.readers.get(c.id)
    if (!r) {
      r = new ClipReader(this.bank, c.media!, canvasOf(this.p.canvas).w * this.scale * Math.max(c.w, 0.2) * (c.motion === 'still' ? c.zoom : 1.5), () => this.draw())
      this.readers.set(c.id, r)
    }
    r.used = performance.now()
    return r
  }

  private pics: Pictures = {
    missing: (id) => this.bank.missing.has(id),
    get: (c, src) => {
      if (c.type === 'image') return this.bank.image(c.media!)
      const r = this.reader(c)
      if (!this.playing) return r.seek(src)
      if (!r.started && !r.ended) r.start(src)
      return r.take(src)
    },
    still: (id) => this.bank.image(id),
    loop: (id) => this.bank.loop(id),
  }

  /** Paints at the next refresh (many asks, one painting). */
  draw() {
    if (!this.raf) this.raf = requestAnimationFrame(this.frame)
  }

  private frame = () => {
    this.raf = 0
    if (this.playing && this.ac) {
      this.time = Math.max(this.clock.from, this.clock.from + this.ac.currentTime - this.clock.at)
      const end = projectEnd(this.p)
      if (this.time >= end) {
        this.time = end
        this.pause()
        this.timers.forEach((f) => f(this.time))
        return
      }
      // videos about to come on start reading now
      for (const c of this.p.clips) {
        if (c.type !== 'video' || !c.media || this.bank.missing.has(c.media)) continue
        if (c.start > this.time && c.start < this.time + 1) {
          const r = this.reader(c)
          if (!r.started) r.start(c.in)
        } else if (clipEnd(c) + tailOf(this.p, c) < this.time - 0.2 && this.readers.has(c.id)) {
          this.readers.get(c.id)!.stop()
          this.readers.delete(c.id)
        }
      }
      this.timers.forEach((f) => f(this.time))
    }
    this.paint()
    if (this.playing) this.draw()
  }

  private paint() {
    const ctx = this.canvas?.getContext('2d', { alpha: false })
    if (!ctx) return
    ctx.setTransform(this.scale, 0, 0, this.scale, 0, 0)
    // at the very end the last picture stays on instead of an empty screen
    const end = projectEnd(this.p)
    drawFrame(ctx, this.p, Math.min(this.time, Math.max(0, end - 1 / FPS)), this.pics, this.kit, this.playing ? '' : this.rest)
    if (this.readers.size > 12) {
      const old = [...this.readers].sort((a, b) => a[1].used - b[1].used).slice(0, this.readers.size - 8)
      for (const [id, r] of old) {
        r.stop()
        this.readers.delete(id)
      }
    }
  }

  /** Shows this clip settled until the playhead moves. */
  showSettled(id: string) {
    this.rest = id
    this.draw()
  }

  seek(t: number) {
    this.rest = ''
    this.time = Math.max(0, Math.min(t, projectEnd(this.p)))
    this.timers.forEach((f) => f(this.time))
    if (this.playing || this.starting) this.restart()
    this.draw()
  }

  toggle() {
    if (this.playing || this.starting) this.pause()
    else void this.play()
  }

  private restart() {
    for (const r of this.readers.values()) r.stop()
    void this.play()
  }

  async play() {
    const end = projectEnd(this.p)
    if (end <= 0) return
    if (this.time >= end - 0.05) this.time = 0
    const run = ++this.run
    this.starting = true
    this.states.forEach((f) => f())
    if (!this.ac) this.ac = new AudioContext({ sampleRate: SAMPLE_RATE, latencyHint: 'interactive' })
    const ac = this.ac
    if (ac.state !== 'running') await ac.resume()
    this.silence()
    const out = ac.createGain()
    out.gain.value = this.volume
    out.connect(ac.destination)
    this.out = out
    const from = this.time
    const mixer = new Mixer(this.p, (id) => (this.bank.missing.has(id) ? Promise.resolve(null) : this.bank.sound(id)))
    const st = newState()
    const first = await this.mix(mixer, from, Math.min(end, from + WINDOW), st)
    if (run !== this.run) return
    // the first pictures should be there before the clock starts
    const on = this.p.clips.filter((c) => c.type === 'video' && c.media && from >= c.start && from < clipEnd(c) + tailOf(this.p, c) && !this.bank.missing.has(c.media))
    for (const c of on) {
      const r = this.reader(c)
      r.stop()
      r.start(srcTime(c, from))
      await Promise.race([r.ready, new Promise((ok) => setTimeout(ok, 600))])
    }
    if (run !== this.run) return
    this.clock = { at: ac.currentTime + 0.08, from }
    this.playing = true
    this.starting = false
    this.rest = ''
    this.states.forEach((f) => f())
    this.draw()
    void this.feed(run, mixer, st, first, out, end)
  }

  private async mix(m: Mixer, a: number, b: number, st: MixState): Promise<AudioBuffer | null> {
    try {
      return await m.window(a, b, st)
    } catch {
      // a sound that cannot be read: silence for this moment, the picture goes on
      return null
    }
  }

  private async feed(run: number, mixer: Mixer, st: MixState, first: AudioBuffer | null, out: GainNode, end: number) {
    let a = this.clock.from
    let buf = first
    const ac = this.ac!
    while (run === this.run && a < end) {
      const b = Math.min(end, a + WINDOW)
      if (a > this.clock.from) buf = await this.mix(mixer, a, b, st)
      if (run !== this.run) return
      if (buf) {
        const src = ac.createBufferSource()
        src.buffer = buf
        src.connect(out)
        const when = this.clock.at + (a - this.clock.from)
        const late = Math.max(0, ac.currentTime - when)
        if (late < buf.duration) src.start(Math.max(when, ac.currentTime), late)
      }
      a = b
      while (run === this.run && a - this.time > AHEAD) await new Promise((ok) => setTimeout(ok, 80))
    }
  }

  private silence() {
    const out = this.out
    this.out = null
    if (!out || !this.ac) return
    out.gain.setTargetAtTime(0, this.ac.currentTime, 0.008)
    setTimeout(() => out.disconnect(), 80)
  }

  setVolume(v: number) {
    this.volume = v
    if (this.out) this.out.gain.value = v
  }

  pause() {
    this.run++
    const was = this.playing || this.starting
    this.playing = false
    this.starting = false
    this.silence()
    for (const r of this.readers.values()) {
      r.stop()
      r.forgetShown()
    }
    if (was) this.states.forEach((f) => f())
    this.draw()
  }

  dispose() {
    this.pause()
    cancelAnimationFrame(this.raf)
    this.raf = 0
    this.timers.clear()
    this.states.clear()
    void this.ac?.close().catch(() => undefined)
    this.ac = null
  }
}

/** What the sound depends on: moving a caption while it plays must not restart it. */
function soundKey(p: Project): string {
  return JSON.stringify([
    p.tracks.map((t) => [t.id, t.muted, t.hidden]),
    p.clips.map((c) => (c.media || c.bleep || c.music || c.sfx || c.trans !== 'none' || c.scene ? [c.id, c.track, c.start, c.dur, c.in, c.speed, c.vol, c.fadeIn, c.fadeOut, c.music, c.sfx, c.duck, c.clean, c.denoise, c.unmusic, c.bleep?.sound, c.trans, c.transDur, c.scene?.id, c.scene?.sfx] : 0)),
  ])
}
