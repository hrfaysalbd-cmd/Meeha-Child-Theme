/**
 * r66 — makes the finished video on the user's own computer, from the original files, and writes
 * it straight into the project's folder (a long video never has to fit in memory). Nothing is
 * sent to a server.
 */
import { AudioBufferSource, CanvasSource, Mp4OutputFormat, Output, Quality, StreamTarget, WebMOutputFormat, canEncodeAudio, canEncodeVideo, type StreamTargetChunk } from 'mediabunny'
import type { Picture } from '../lib/videoEdit/draw'
import { exportCapability, RenderCancelled } from '../lib/videoEdit/render'
import { openVideo, sinkFor, type Bank, type VideoIn } from './bank'
import { boxOf, drawFrame, frameAt, motionAt, pictureRect, srcTime, tailOf, type Kit, type Pictures } from './compose'
import { Mixer, newState } from './mixer'
import { canvasOf, clipEnd, filesOf, FPS, mediaOf, projectEnd, type Clip, type Project } from './model'
import { fileAt, freeName, removeFile } from './storage'
import { tr } from './i18n'

export { exportCapability, RenderCancelled }

export type SizeChoice = 'small' | 'balanced' | 'high'
const BPP: Record<SizeChoice, number> = { small: 0.05, balanced: 0.085, high: 0.13 }

export interface Options {
  short: 720 | 1080
  size: SizeChoice
  /** r70: the same edit on these canvases as well. */
  also?: Project['canvas'][]
}
export interface Progress {
  stage: 'prepare' | 'loudness' | 'render' | 'finish'
  ratio: number
  eta: number | null
}
export interface Rendered {
  path: string
  file: File
  ext: 'mp4' | 'webm'
  seconds: number
  took: number
}

export function videoBitrate(W: number, H: number, size: SizeChoice) {
  return Math.round(Math.min(20_000_000, Math.max(1_200_000, W * H * FPS * BPP[size])))
}
export function estimateBytes(p: Project, o: Options) {
  const { w, h } = canvasOf(p.canvas)
  const k = o.short / Math.min(w, h)
  return ((videoBitrate(w * k, h * k, o.size) + 192_000) * projectEnd(p)) / 8
}

/** The widest a clip's picture is ever drawn, in output pixels. */
function widest(p: Project, c: Clip, v: VideoIn, k: number): number {
  let w = 0
  const [pw, ph] = [v.track.displayWidth, v.track.displayHeight]
  for (const q of [0, 0.25, 0.5, 0.75, 1]) {
    const T = c.start + Math.min(q * c.dur, c.dur - 0.01)
    if (c.turn === 90 || c.turn === 270) w = Math.max(w, pictureRect(c, ph, pw, boxOf(p, c, frameAt(p, T)), motionAt(c, T)).h)
    else w = Math.max(w, pictureRect(c, pw, ph, boxOf(p, c, frameAt(p, T)), motionAt(c, T)).w)
  }
  return w * k
}

export async function renderProject(p: Project, bank: Bank, kit: Kit, o: Options, onProgress: (x: Progress) => void, signal: AbortSignal, rest?: () => Promise<void>): Promise<Rendered> {
  const began = performance.now()
  const total = projectEnd(p)
  const full = canvasOf(p.canvas)
  const k = o.short / Math.min(full.w, full.h)
  const W = Math.round((full.w * k) / 2) * 2
  const H = Math.round((full.h * k) / 2) * 2
  const check = () => {
    if (signal.aborted) throw new RenderCancelled()
  }
  onProgress({ stage: 'prepare', ratio: 0, eta: null })
  const cap = exportCapability()
  if (!cap.ok) throw new Error(cap.reason)
  if (total <= 0) throw new Error(tr('টাইমলাইনে কিছু নেই।'))

  const bitrate = videoBitrate(W, H, o.size)
  const mp4 = await canEncodeVideo('avc', { width: W, height: H, bitrate })
  if (!mp4 && !(await canEncodeVideo('vp9', { width: W, height: H, bitrate }))) throw new Error(tr('এই ব্রাউজার ভিডিও তৈরি করতে পারছে না — Chrome বা Edge-এর নতুন সংস্করণে চেষ্টা করুন।'))
  let acodec: 'aac' | 'opus' = mp4 ? 'aac' : 'opus'
  if (mp4 && !(await canEncodeAudio('aac', { numberOfChannels: 2, sampleRate: 48000, bitrate: 192_000 }))) {
    try {
      const { registerAacEncoder } = await import('@mediabunny/aac-encoder')
      registerAacEncoder()
    } catch {
      acodec = 'opus'
    }
  }

  // every picture is decoded before the first frame: none may be missing from the finished video
  for (const m of p.media) if (m.kind === 'image' && p.clips.some((c) => filesOf(c).includes(m.id))) if (!(await bank.loadImage(m.id))) throw new Error(tr('ছবিটি পড়া যাচ্ছে না: {0}', m.name))
  for (const c of p.clips) if (c.type === 'ad' && c.media) await bank.loadLoop(c.media)
  check()

  const ext = mp4 ? 'mp4' : 'webm'
  const path = await freeName(bank.dir, 'renders', `${p.name}.${ext}`)
  const disk = await (await fileAt(bank.dir, path, true)).createWritable()
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d', { alpha: false })!
  const frames = Math.max(1, Math.round(total * FPS))
  const output = new Output({
    format: mp4 ? new Mp4OutputFormat({ fastStart: 'reserve' }) : new WebMOutputFormat(),
    target: new StreamTarget(disk as unknown as WritableStream<StreamTargetChunk>, { chunked: true, chunkSize: 8 * 1024 * 1024 }),
  })
  const video = new CanvasSource(canvas, { codec: mp4 ? 'avc' : 'vp9', quality: new Quality({ bitrate }), keyFrameInterval: 2 })
  const audio = new AudioBufferSource({ codec: acodec, quality: new Quality({ bitrate: 192_000 }) })
  output.addVideoTrack(video, { frameRate: FPS, maximumPacketCount: frames + 8 })
  output.addAudioTrack(audio, { maximumPacketCount: Math.ceil(total * 134) + 64 })

  const opened = new Map<string, Promise<VideoIn | null>>()
  const open = (id: string) => {
    let v = opened.get(id)
    if (!v) {
      const f = bank.files.get(id)
      v = f ? openVideo(f) : Promise.resolve(null)
      opened.set(id, v)
    }
    return v
  }
  const live = new Map<string, { it: AsyncGenerator<{ canvas: HTMLCanvasElement | OffscreenCanvas } | null, void, unknown>; pic: Picture | null }>()
  const hidden = new Set(p.tracks.filter((t) => t.hidden).map((t) => t.id))
  const videos = p.clips.filter((c) => c.type === 'video' && c.media && !hidden.has(c.track))
  const pics: Pictures = {
    missing: (id) => bank.missing.has(id),
    get: (c) => (c.type === 'image' ? bank.image(c.media!) : (live.get(c.id)?.pic ?? null)),
    still: (id) => bank.image(id),
    loop: (id) => bank.loop(id),
  }

  const seen = new Map(videos.map((c) => [c.id, clipEnd(c) + tailOf(p, c)]))

  let done = false
  try {
    await output.start()
    const mixer = new Mixer(p, (id) => (bank.missing.has(id) ? Promise.resolve(null) : bank.sound(id)))
    const gain = await mixer.measure((r) => onProgress({ stage: 'loudness', ratio: r, eta: null }), check)
    const st = newState(gain, p.loudness !== 'off')
    let sounded = 0
    const pump = async (until: number) => {
      while (sounded < Math.min(until, total) - 1e-6) {
        const b = Math.min(total, sounded + 2)
        await audio.add(await mixer.window(sounded, b, st))
        sounded = b
      }
    }
    const t0 = performance.now()
    let told = 0
    for (let i = 0; i < frames; i++) {
      // r76: made behind the editor, so the screen gets its turn
      await rest?.()
      check()
      const T = i / FPS
      for (const c of videos) {
        const on = T >= c.start - 1e-6 && T < seen.get(c.id)! - 1e-6
        let r = live.get(c.id)
        if (!on) {
          if (r) {
            live.delete(c.id)
            await r.it.return(undefined)
          }
          continue
        }
        if (!r) {
          const v = await open(c.media!)
          if (!v) throw new Error(tr('ভিডিওটি পড়া যাচ্ছে না: {0}', mediaOf(p, c)?.name ?? ''))
          const times: number[] = []
          for (let f = i; f < frames && f / FPS < seen.get(c.id)! - 1e-6; f++) times.push(Math.max(v.first, Math.min(srcTime(c, f / FPS), v.end - 0.001)))
          r = { it: sinkFor(v, widest(p, c, v, k), 3).canvasesAtTimestamps(times), pic: null }
          live.set(c.id, r)
        }
        const n = await r.it.next()
        if (!n.done && n.value) r.pic = { src: n.value.canvas as CanvasImageSource, w: n.value.canvas.width, h: n.value.canvas.height }
      }
      ctx.setTransform(W / full.w, 0, 0, H / full.h, 0, 0)
      drawFrame(ctx, p, T, pics, kit)
      await video.add(T, 1 / FPS)
      if (T + 1 / FPS > sounded - 0.5) await pump(T + 2)
      const now = performance.now()
      if (now - told > 200) {
        told = now
        const ratio = (i + 1) / frames
        onProgress({ stage: 'render', ratio, eta: ratio > 0.02 ? ((now - t0) / 1000 / ratio) * (1 - ratio) : null })
      }
    }
    await pump(total)
    check()
    onProgress({ stage: 'finish', ratio: 1, eta: 0 })
    await output.finalize()
    done = true
    const file = await (await fileAt(bank.dir, path)).getFile()
    return { path, file, ext, seconds: total, took: (performance.now() - began) / 1000 }
  } catch (e) {
    if (e instanceof DOMException && e.name === 'QuotaExceededError') throw new Error(tr('কম্পিউটারে জায়গা নেই। কিছু ফাইল মুছে আবার চেষ্টা করুন।'))
    throw e
  } finally {
    for (const r of live.values()) await r.it.return(undefined).catch(() => undefined)
    for (const v of opened.values()) (await v.catch(() => null))?.input.dispose()
    if (!done) {
      await output.cancel().catch(() => undefined)
      await disk.abort().catch(() => undefined)
      await removeFile(bank.dir, path).catch(() => undefined)
    }
  }
}

/**
 * One moment of the project as a sharp picture, from the original files (a thumbnail, a held
 * frame, a still to download). `only`: which clips to paint.
 */
export async function stillAt(p: Project, bank: Bank, kit: Kit, T: number, short = 1080, only?: (c: Clip) => boolean): Promise<HTMLCanvasElement> {
  const full = canvasOf(p.canvas)
  const k = short / Math.min(full.w, full.h)
  const cv = document.createElement('canvas')
  cv.width = Math.round(full.w * k)
  cv.height = Math.round(full.h * k)
  const at = Math.min(Math.max(0, T), Math.max(0, projectEnd(p) - 1 / FPS))
  const q: Project = only ? { ...p, clips: p.clips.filter(only) } : p
  const got = new Map<string, Picture>()
  const inputs: VideoIn[] = []
  try {
    for (const c of q.clips) {
      if (at < c.start - 1e-6 || at >= clipEnd(c) + tailOf(q, c)) continue
      if (c.type === 'video' && c.media && bank.files.has(c.media)) {
        const v = await openVideo(bank.files.get(c.media)!)
        if (!v) continue
        inputs.push(v)
        const w = await sinkFor(v, widest(q, c, v, k), 0).getCanvas(Math.max(v.first, Math.min(srcTime(c, at), v.end - 0.001)))
        if (w) got.set(c.id, { src: w.canvas as CanvasImageSource, w: w.canvas.width, h: w.canvas.height })
      } else {
        for (const id of filesOf(c)) if (mediaIs(p, id, 'image')) await bank.loadImage(id)
        if (c.type === 'ad' && c.media) await bank.loadLoop(c.media)
      }
    }
    const ctx = cv.getContext('2d', { alpha: false })!
    ctx.setTransform(k, 0, 0, k, 0, 0)
    drawFrame(ctx, q, at, { missing: (id) => bank.missing.has(id), get: (c) => (c.type === 'image' ? bank.image(c.media!) : (got.get(c.id) ?? null)), still: (id) => bank.image(id), loop: (id) => bank.loop(id) }, kit)
    return cv
  } finally {
    for (const v of inputs) v.input.dispose()
  }
}
const mediaIs = (p: Project, id: string, kind: string) => p.media.find((m) => m.id === id)?.kind === kind
