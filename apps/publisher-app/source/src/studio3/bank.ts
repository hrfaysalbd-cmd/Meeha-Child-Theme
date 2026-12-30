/**
 * r66 — the open files of a project: originals from the folder, light copies, decoded pictures.
 * The preview reads the light copy of a heavy video when there is one; the render never does.
 */
import { ALL_FORMATS, AudioBufferSink, BlobSource, CanvasSink, Input, type InputVideoTrack } from 'mediabunny'
import { closeAdClip, loadAdClip, type AdClip } from '../lib/videoEdit/adclip'
import type { Picture } from '../lib/videoEdit/draw'
import { decodeImage } from './media'
import type { MediaItem, Project } from './model'
import { readFile, type Dir } from './storage'

export interface VideoIn {
  input: Input
  track: InputVideoTrack
  first: number
  end: number
}
export interface SoundIn {
  buffers(from: number, to: number): AsyncIterable<{ buffer: AudioBuffer; timestamp: number }>
}

export class Bank {
  files = new Map<string, File>()
  light = new Map<string, File>()
  missing = new Set<string>()
  /** Still being copied into the folder: read from where the user picked them. */
  copying = new Set<string>()
  private pics = new Map<string, Picture | Promise<Picture | null>>()
  private videos = new Map<string, Promise<VideoIn | null>>()
  private sounds = new Map<string, Promise<{ input: Input; sound: SoundIn | null }>>()
  private loops = new Map<string, AdClip | null | Promise<AdClip | null>>()
  /** A picture has just been decoded: the stage draws again. */
  onReady: () => void = () => undefined
  /** An open file was closed: whoever reads from it must open it again. */
  onClosed: (id: string) => void = () => undefined

  dir: Dir

  constructor(dir: Dir) {
    this.dir = dir
  }

  /** Looks at every file again; returns the ids that are not there. */
  async refresh(p: Project): Promise<Set<string>> {
    const missing = new Set<string>()
    await Promise.all(
      p.media.map(async (m) => {
        if (this.copying.has(m.id)) return
        const f = await readFile(this.dir, m.path).catch(() => null)
        // a one-byte file is what an interrupted copy leaves behind
        if (!f || f.size <= 1) {
          missing.add(m.id)
          this.drop(m.id)
          return
        }
        const old = this.files.get(m.id)
        if (!old || old.size !== f.size || old.lastModified !== f.lastModified) {
          this.drop(m.id)
          this.files.set(m.id, f)
        }
        if (m.proxy) {
          const l = await readFile(this.dir, m.proxy).catch(() => null)
          if (l?.size) this.light.set(m.id, l)
          else this.light.delete(m.id)
        }
      }),
    )
    this.missing = missing
    return missing
  }

  /** Forgets a file (gone, replaced, or its light copy has just been made). */
  drop(id: string) {
    this.files.delete(id)
    this.light.delete(id)
    const pic = this.pics.get(id)
    this.pics.delete(id)
    if (pic) Promise.resolve(pic).then((x) => (x?.src as ImageBitmap | undefined)?.close?.())
    const loop = this.loops.get(id)
    this.loops.delete(id)
    if (loop && !(loop instanceof Promise)) closeAdClip(loop)
    this.close(id)
  }

  private close(id: string) {
    const open = this.videos.has(id) || this.sounds.has(id)
    this.videos.get(id)?.then((v) => v?.input.dispose()).catch(() => undefined)
    this.videos.delete(id)
    this.sounds.get(id)?.then((s) => s.input.dispose()).catch(() => undefined)
    this.sounds.delete(id)
    if (open) this.onClosed(id)
  }

  setLight(id: string, f: File) {
    this.light.set(id, f)
    this.videos.get(id)?.then((v) => v?.input.dispose()).catch(() => undefined)
    if (this.videos.delete(id)) this.onClosed(id)
  }

  /** A decoded still picture, or null while it is being decoded. */
  image(id: string): Picture | null {
    const have = this.pics.get(id)
    if (have) return have instanceof Promise ? null : have
    void this.loadImage(id)
    return null
  }

  loadImage(id: string): Promise<Picture | null> {
    const have = this.pics.get(id)
    if (have) return Promise.resolve(have)
    const f = this.files.get(id)
    if (!f) return Promise.resolve(null)
    const p = decodeImage(f)
      .then(({ bmp }) => {
        const pic: Picture = { src: bmp, w: bmp.width, h: bmp.height }
        if (this.pics.get(id) !== p) {
          bmp.close()
          return null
        }
        this.pics.set(id, pic)
        this.onReady()
        return pic
      })
      .catch(() => null)
    this.pics.set(id, p)
    return p
  }

  /** A moving ad (short clip, GIF): null while it loads, or when the file is a still picture. */
  loop(id: string): AdClip | null {
    const have = this.loops.get(id)
    if (have !== undefined) return have instanceof Promise ? null : have
    void this.loadLoop(id)
    return null
  }
  loadLoop(id: string): Promise<AdClip | null> {
    const have = this.loops.get(id)
    if (have !== undefined) return Promise.resolve(have)
    const f = this.files.get(id)
    if (!f) return Promise.resolve(null)
    const p: Promise<AdClip | null> = loadAdClip(f)
      .catch(() => null)
      .then((clip) => {
        if (this.loops.get(id) !== p) {
          closeAdClip(clip)
          return null
        }
        this.loops.set(id, clip)
        this.onReady()
        return clip
      })
    this.loops.set(id, p)
    return p
  }

  /** The video to edit from (light copy first), shared by its clips. */
  video(id: string): Promise<VideoIn | null> {
    let v = this.videos.get(id)
    if (!v) {
      const f = this.light.get(id) ?? this.files.get(id)
      v = f ? openVideo(f) : Promise.resolve(null)
      this.videos.set(id, v)
    }
    return v
  }

  async sound(id: string): Promise<SoundIn | null> {
    let s = this.sounds.get(id)
    if (!s) {
      const f = this.files.get(id)
      if (!f) return null
      s = openSound(f)
      this.sounds.set(id, s)
    }
    return (await s).sound
  }

  dispose() {
    for (const id of new Set([...this.files.keys(), ...this.videos.keys(), ...this.sounds.keys()])) this.drop(id)
  }
}

export async function openVideo(f: Blob): Promise<VideoIn | null> {
  const input = new Input({ source: new BlobSource(f), formats: ALL_FORMATS })
  const track = await input.getPrimaryVideoTrack()
  if (!track || !(await track.canDecode())) {
    input.dispose()
    return null
  }
  return { input, track, first: await track.getFirstTimestamp(), end: await track.computeDuration() }
}

async function openSound(f: Blob): Promise<{ input: Input; sound: SoundIn | null }> {
  const input = new Input({ source: new BlobSource(f), formats: ALL_FORMATS })
  const track = await input.getPrimaryAudioTrack()
  if (!track || !(await track.canDecode())) return { input, sound: null }
  const sink = new AudioBufferSink(track)
  return { input, sound: { buffers: (a, b) => sink.buffers(a, b) } }
}

/** Pictures no larger than they are drawn: less memory, quicker decoding. */
export function sinkFor(v: VideoIn, width: number, poolSize: number) {
  const w = Math.max(2, Math.min(v.track.displayWidth, Math.ceil(width)))
  return new CanvasSink(v.track, { width: w, poolSize })
}

export const usable = (b: Bank, m: MediaItem | undefined) => !!m && !b.missing.has(m.id) && b.files.has(m.id)
