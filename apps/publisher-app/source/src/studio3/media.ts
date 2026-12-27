/**
 * r66 — reading the project's files: length and size, small pictures for the timeline, sound
 * waves, and light copies ("proxy") of heavy videos so editing stays quick.
 */
import {
  ALL_FORMATS,
  AudioBufferSink,
  BlobSource,
  CanvasSink,
  Conversion,
  Input,
  Mp4OutputFormat,
  Output,
  Quality,
  StreamTarget,
  WebMOutputFormat,
  canEncodeVideo,
  type StreamTargetChunk,
} from 'mediabunny'
import type { MediaItem, MediaKind } from './model'
import { fileAt, removeFile, type Dir } from './storage'
import { tr } from './i18n'

const EXT_KIND: Record<string, MediaKind> = {
  mp4: 'video', m4v: 'video', mov: 'video', webm: 'video', mkv: 'video',
  jpg: 'image', jpeg: 'image', png: 'image', webp: 'image', gif: 'image', avif: 'image', bmp: 'image', svg: 'image',
  mp3: 'audio', wav: 'audio', m4a: 'audio', aac: 'audio', ogg: 'audio', oga: 'audio', flac: 'audio', opus: 'audio', weba: 'audio',
}
export const ACCEPT = 'video/*,image/*,audio/*,.mkv,.mov,.m4a'

export function kindOf(file: File): MediaKind | null {
  const t = file.type.split('/')[0]
  if (t === 'video' || t === 'image' || t === 'audio') return t
  return EXT_KIND[file.name.split('.').pop()?.toLowerCase() ?? ''] ?? null
}

export type Probe = Pick<MediaItem, 'kind' | 'duration' | 'w' | 'h' | 'hasAudio'>

export async function probe(file: File): Promise<Probe> {
  // what some phones' call recorders write: no browser can play it
  if (/\.(amr|awb|3ga)$/i.test(file.name) || /amr/i.test(file.type)) throw new Error(tr('AMR রেকর্ড ব্রাউজারে চলে না। ফোনের রেকর্ডার বা যেকোনো অডিও কনভার্টারে MP3 বা M4A করে আবার দিন।'))
  const kind = kindOf(file)
  if (!kind) throw new Error(tr('এই ধরনের ফাইল নেওয়া যায় না — ভিডিও, ছবি বা শব্দের ফাইল দিন।'))
  if (kind === 'image') {
    const { w, h, bmp } = await decodeImage(file)
    bmp.close()
    return { kind, duration: 0, w, h, hasAudio: false }
  }
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS })
  try {
    const v = await input.getPrimaryVideoTrack()
    const a = await input.getPrimaryAudioTrack()
    if (!v && !a) throw new Error(tr('ফাইলে ভিডিও বা শব্দ পাওয়া যায়নি।'))
    if (v && !(await v.canDecode())) throw new Error(tr('এই ব্রাউজার ভিডিওটির কোডেক ({0}) পড়তে পারে না। Chrome বা Edge-এর নতুন সংস্করণে চেষ্টা করুন, অথবা MP4 (H.264) ফাইল দিন।', v.codec ?? tr('অজানা')))
    const duration = await input.computeDuration()
    return { kind: v ? 'video' : 'audio', duration, w: v?.displayWidth ?? 0, h: v?.displayHeight ?? 0, hasAudio: !!a && (await a.canDecode()) }
  } finally {
    input.dispose()
  }
}

const MAX_IMAGE = 4096
/** A picture ready to draw; a camera's 50-megapixel photo is brought down to 4096 px. */
export async function decodeImage(file: Blob): Promise<{ bmp: ImageBitmap; w: number; h: number }> {
  let bmp: ImageBitmap
  if (file.type === 'image/svg+xml') {
    const url = URL.createObjectURL(file)
    try {
      const img = new Image()
      img.src = url
      await img.decode()
      const k = 1600 / Math.max(1, img.naturalWidth, img.naturalHeight)
      const c = new OffscreenCanvas(Math.max(1, Math.round((img.naturalWidth || 1600) * k)), Math.max(1, Math.round((img.naturalHeight || 900) * k)))
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
      bmp = c.transferToImageBitmap()
    } finally {
      URL.revokeObjectURL(url)
    }
  } else bmp = await createImageBitmap(file)
  const { width: w, height: h } = bmp
  const k = MAX_IMAGE / Math.max(w, h)
  if (k >= 1) return { bmp, w, h }
  const small = await createImageBitmap(bmp, { resizeWidth: Math.round(w * k), resizeHeight: Math.round(h * k), resizeQuality: 'high' })
  bmp.close()
  return { bmp: small, w, h }
}

// ---- timeline pictures and waves ----

/** `n` small pictures spread over the video, as one strip (each cell STRIP_H high). */
export const STRIP_H = 54
export interface Strip {
  url: string
  n: number
  cell: number
}

export async function filmStrip(file: Blob, item: MediaItem): Promise<Strip> {
  const cell = Math.max(20, Math.round((STRIP_H * item.w) / Math.max(1, item.h)))
  const image = item.kind === 'image'
  const n = image ? 1 : Math.min(40, Math.max(4, Math.ceil(item.duration / 2)))
  const c = new OffscreenCanvas(cell * n, STRIP_H)
  const g = c.getContext('2d')!
  g.fillStyle = '#0b1420'
  g.fillRect(0, 0, c.width, c.height)
  if (image) {
    const { bmp } = await decodeImage(file)
    g.drawImage(bmp, 0, 0, cell, STRIP_H)
    bmp.close()
  } else {
    const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS })
    try {
      const track = await input.getPrimaryVideoTrack()
      if (track) {
        const sink = new CanvasSink(track, { width: cell, height: STRIP_H, fit: 'cover', poolSize: 1 })
        const first = await track.getFirstTimestamp()
        const times = Array.from({ length: n }, (_, i) => first + ((i + 0.5) / n) * item.duration)
        let i = 0
        for await (const f of sink.canvasesAtTimestamps(times)) {
          if (f) g.drawImage(f.canvas, i * cell, 0)
          i++
        }
      }
    } finally {
      input.dispose()
    }
  }
  return { url: URL.createObjectURL(await c.convertToBlob({ type: 'image/jpeg', quality: 0.7 })), n, cell }
}

/** Loudest sample in every 1/PEAKS_PER_SEC second, 0..255. */
export const PEAKS_PER_SEC = 20
export async function wavePeaks(file: Blob, duration: number, signal?: AbortSignal): Promise<Uint8Array> {
  const out = new Uint8Array(Math.ceil(duration * PEAKS_PER_SEC) + 1)
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS })
  try {
    const track = await input.getPrimaryAudioTrack()
    if (!track || !(await track.canDecode())) return out
    let last = performance.now()
    for await (const { buffer, timestamp } of new AudioBufferSink(track).buffers()) {
      if (signal?.aborted) break
      const d = buffer.getChannelData(0)
      const step = Math.max(1, Math.floor(buffer.sampleRate / 4000))
      for (let i = 0; i < d.length; i += step) {
        const k = Math.floor((timestamp + i / buffer.sampleRate) * PEAKS_PER_SEC)
        const v = Math.min(255, Math.abs(d[i]) * 255)
        if (k >= 0 && k < out.length && v > out[k]) out[k] = v
      }
      if (performance.now() - last > 12) {
        await new Promise((r) => setTimeout(r))
        last = performance.now()
      }
    }
  } finally {
    input.dispose()
  }
  return out
}

// ---- light copies ----

const PROXY_SHORT = 540
/** Full HD phone videos and up edit from a light copy; smaller ones are quick enough as they are. */
export const wantsProxy = (m: MediaItem) => m.kind === 'video' && (Math.min(m.w, m.h) > 760 || (m.duration > 0 && m.size / m.duration > 1_500_000))

/** A 540p copy with a key frame every half second (instant scrubbing). Returns its path in the project. */
export async function makeProxy(dir: Dir, item: MediaItem, file: Blob, onProgress: (r: number) => void, signal: AbortSignal): Promise<string> {
  const k = Math.min(1, PROXY_SHORT / Math.min(item.w, item.h))
  const W = Math.max(2, Math.round((item.w * k) / 2) * 2)
  const H = Math.max(2, Math.round((item.h * k) / 2) * 2)
  const bitrate = 1_800_000
  const avc = await canEncodeVideo('avc', { width: W, height: H, bitrate })
  const path = `cache/${item.id}.${avc ? 'mp4' : 'webm'}`
  const handle = await fileAt(dir, path, true)
  const w = await handle.createWritable()
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS })
  let ok = false
  try {
    const output = new Output({
      format: avc ? new Mp4OutputFormat({ fastStart: false }) : new WebMOutputFormat(),
      target: new StreamTarget(w as unknown as WritableStream<StreamTargetChunk>, { chunked: true, chunkSize: 4 * 1024 * 1024 }),
    })
    const conv = await Conversion.init({
      input,
      output,
      tracks: 'primary',
      video: { width: W, height: H, fit: 'contain', codec: avc ? 'avc' : 'vp9', quality: new Quality({ bitrate }), keyFrameInterval: 0.5, forceTranscode: true },
      audio: { discard: true },
      showWarnings: false,
    })
    if (!conv.isValid) throw new Error(tr('হালকা কপি বানানো গেল না।'))
    conv.onProgress = onProgress
    const stop = () => void conv.cancel()
    signal.addEventListener('abort', stop)
    try {
      await conv.execute()
    } finally {
      signal.removeEventListener('abort', stop)
    }
    if (signal.aborted) throw new DOMException('cancelled', 'AbortError')
    ok = true
    return path
  } finally {
    input.dispose()
    if (!ok) {
      await w.abort().catch(() => undefined)
      await removeFile(dir, path).catch(() => undefined)
    }
  }
}
