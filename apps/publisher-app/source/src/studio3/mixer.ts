/**
 * r66 — the soundtrack of a studio project, one window at a time. The preview plays these windows
 * and the render encodes them, so what is heard while editing is what comes out.
 *
 * Clips' own sound, voices and effects are laid down first; music goes under them and dips
 * while there is sound above it; a limiter keeps the sum from clipping.
 */
import { denoisedReader, musicRemovedReader, SAMPLE_RATE, sfxBuffer, voiceChain } from '../lib/videoEdit/audio'
import { scheduleBleep } from '../lib/videoEdit/bleep'
import type { SfxKind } from '../lib/videoEdit/draw'
import { LoudnessMeter, normalizeGain } from '../lib/videoEdit/loudness'
import { musicBuffer } from '../lib/videoEdit/music'
import { sfxLength } from '../lib/videoEdit/sfxlib'
import type { SoundIn } from './bank'
import { autoCues } from './compose'
import { clipEnd, mediaOf, projectEnd, type Clip, type Project } from './model'

const MICRO = 0.012
const PAD = 0.3
/** What is left of a voice under a bleep. */
const BLEEP_KEEP = 0.05
const BLEEP_EDGE = 0.015

export interface MixState {
  env: number
  duck: number
  limit: number
  gain: number
  ceiling: number
}
export const newState = (gain = 1, normalised = false): MixState => ({ env: 0, duck: 1, limit: 1, gain, ceiling: normalised ? 0.83 : 0.95 })

/** Clips that make a sound, with the volume actually used. */
export function soundClips(p: Project): Clip[] {
  const off = new Set(p.tracks.filter((t) => t.muted).map((t) => t.id))
  return p.clips.filter((c) => {
    if (off.has(c.track) || c.vol <= 0) return false
    if (c.type === 'music' || c.type === 'sfx') return true
    return (c.type === 'video' || c.type === 'audio') && !!mediaOf(p, c)?.hasAudio
  })
}

type Point = [number, number]
/** A gain that follows `pts` (window seconds → level), starting in the middle if need be. */
function follow(param: AudioParam, pts: Point[], span: number) {
  const at = (t: number) => {
    if (t <= pts[0][0]) return pts[0][1]
    for (let i = 1; i < pts.length; i++) {
      if (t <= pts[i][0]) {
        const [a, b] = [pts[i - 1], pts[i]]
        return b[0] === a[0] ? b[1] : a[1] + ((b[1] - a[1]) * (t - a[0])) / (b[0] - a[0])
      }
    }
    return pts[pts.length - 1][1]
  }
  param.setValueAtTime(at(0), 0)
  for (const [t, v] of pts) {
    if (t <= 0) continue
    if (t >= span) {
      param.linearRampToValueAtTime(at(span), span)
      break
    }
    param.linearRampToValueAtTime(v, t)
  }
}

/** Two halves of one cut play on without a dip between them. */
const joined = (a: Clip | undefined, b: Clip | undefined) => !!a && !!b && a.media === b.media && a.speed === b.speed && Math.abs(clipEnd(a) - b.start) < 0.002 && Math.abs(a.in + a.dur * a.speed - b.in) < 0.01

function envelope(c: Clip, all: Clip[], r0: number): Point[] {
  const a = c.start - r0
  const b = clipEnd(c) - r0
  const before = all.find((x) => x !== c && x.track === c.track && joined(x, c))
  const after = all.find((x) => x !== c && x.track === c.track && joined(c, x))
  const fi = Math.min(Math.max(c.fadeIn, before ? 0 : MICRO), c.dur / 2)
  const fo = Math.min(Math.max(c.fadeOut, after ? 0 : MICRO), c.dur / 2)
  const pts: Point[] = []
  if (fi > 0) pts.push([a, 0])
  pts.push([a + fi, c.vol], [b - fo, c.vol])
  if (fo > 0) pts.push([b, 0])
  return pts
}

/** Every voice goes down while a bad word is covered. */
function covered(bleeps: Clip[], r0: number): Point[] {
  const pts: Point[] = [[-1e6, 1]]
  for (const b of [...bleeps].sort((x, y) => x.start - y.start)) {
    const a = b.start - r0
    const e = clipEnd(b) - r0
    const last = pts[pts.length - 1]
    // two covers touching: stay down between them
    if (pts.length > 1 && last[0] >= a - BLEEP_EDGE * 2) {
      pts.pop()
      pts.pop()
    } else pts.push([a - BLEEP_EDGE, 1], [a, BLEEP_KEEP])
    pts.push([e, BLEEP_KEEP], [e + BLEEP_EDGE, 1])
  }
  return pts
}

export class Mixer {
  private p: Project
  private read: (mediaId: string) => Promise<SoundIn | null>
  private clips: Clip[]
  private bleeps: Clip[]
  /** One cleaner per clip: it learns that recording's noise as it goes. */
  private cleaned = new Map<string, SoundIn>()
  private cues: { t: number; kind: SfxKind; gain: number }[]

  constructor(p: Project, read: (mediaId: string) => Promise<SoundIn | null>) {
    this.p = p
    this.read = read
    this.clips = soundClips(p)
    // a covered word stays covered even when its row is muted
    this.bleeps = p.clips.filter((c) => c.type === 'bleep')
    this.cues = [...autoCues(p), ...this.clips.filter((c) => c.type === 'sfx' && c.sfx).map((c) => ({ t: c.start, kind: c.sfx as SfxKind, gain: c.vol }))]
  }

  private reader(c: Clip, base: SoundIn): SoundIn {
    if (c.denoise === 'off' && c.unmusic === 'off') return base
    let r = this.cleaned.get(c.id)
    if (!r) {
      r = base
      if (c.unmusic !== 'off') r = musicRemovedReader(r, c.unmusic)
      if (c.denoise !== 'off') r = denoisedReader(r, c.denoise)
      this.cleaned.set(c.id, r)
    }
    return r
  }

  /** Output seconds [t0, t1) as stereo sound. */
  async window(t0: number, t1: number, st: MixState): Promise<AudioBuffer> {
    const r0 = Math.max(0, t0 - PAD)
    const lead = Math.round((t0 - r0) * SAMPLE_RATE)
    const frames = Math.max(1, Math.round((t1 - t0) * SAMPLE_RATE))
    const span = (frames + lead) / SAMPLE_RATE
    const ctx = new OfflineAudioContext(2, frames + lead, SAMPLE_RATE)
    const chains: Partial<Record<'clear' | 'strong', AudioNode>> = {}
    const voices = ctx.createGain()
    voices.connect(ctx.destination)
    const over = this.bleeps.filter((b) => b.start < t1 + 1 && clipEnd(b) > r0 - 1)
    if (over.length) follow(voices.gain, covered(over, r0), span)
    const near = this.clips.filter((c) => c.start < t1 && clipEnd(c) > r0)

    await Promise.all(
      near.map(async (c) => {
        if ((c.type !== 'video' && c.type !== 'audio') || !c.media) return
        const base = await this.read(c.media)
        if (!base) return
        const reader = this.reader(c, base)
        const g = ctx.createGain()
        follow(g.gain, envelope(c, this.clips, r0), span)
        g.connect(c.clean === 'off' ? voices : (chains[c.clean] ??= voiceChain(ctx, c.clean, voices)))
        const a = Math.max(r0, c.start)
        const b = Math.min(t1, clipEnd(c))
        const from = c.in + (a - c.start) * c.speed
        const to = c.in + (b - c.start) * c.speed
        const stopAt = clipEnd(c) - r0
        for await (const { buffer, timestamp } of reader.buffers(from, to)) {
          const when = c.start + (timestamp - c.in) / c.speed - r0
          const start = Math.max(0, when, c.start - r0)
          const offset = (start - when) * c.speed
          const len = Math.min(buffer.duration - offset, (Math.min(span, stopAt) - start) * c.speed)
          if (len <= 0) continue
          const src = ctx.createBufferSource()
          src.buffer = buffer
          src.playbackRate.value = c.speed
          src.connect(g)
          src.start(start, offset, len)
        }
      }),
    )
    for (const b of over) {
      const from = Math.max(b.start, r0)
      if (clipEnd(b) > r0 && b.start < t1) scheduleBleep(ctx, ctx.destination, b.bleep!.sound, from - r0, b.dur, b.vol, from - b.start)
    }
    for (const q of this.cues) {
      if (q.t >= t1 || q.t + sfxLength(q.kind) + 0.2 <= r0) continue
      const src = ctx.createBufferSource()
      src.buffer = await sfxBuffer(q.kind)
      const g = ctx.createGain()
      g.gain.value = q.gain
      src.connect(g).connect(ctx.destination)
      src.start(Math.max(0, q.t - r0), Math.max(0, r0 - q.t))
    }
    const mixed = await ctx.startRendering()
    const music = await Promise.all(near.filter((c) => c.type === 'music' && c.music && clipEnd(c) > t0).map(async (c) => ({ c, buf: await musicBuffer(c.music!) })))
    return this.finish(mixed, lead, frames, t0, music, st)
  }

  private finish(mixed: AudioBuffer, lead: number, frames: number, t0: number, music: { c: Clip; buf: AudioBuffer }[], st: MixState): AudioBuffer {
    const L = mixed.getChannelData(0).subarray(lead, lead + frames)
    const R = mixed.getChannelData(1).subarray(lead, lead + frames)
    const out = new AudioBuffer({ numberOfChannels: 2, length: frames, sampleRate: SAMPLE_RATE })
    const outL = out.getChannelData(0)
    const outR = out.getChannelData(1)
    const rows = music.map(({ c, buf }) => ({
      c,
      l: buf.getChannelData(0),
      r: buf.getChannelData(1),
      n: buf.length,
      from: Math.round((c.start - c.in) * SAMPLE_RATE),
      fi: Math.max(c.fadeIn, 0.03),
      fo: Math.max(c.fadeOut, 0.03),
      end: clipEnd(c),
    }))
    const first = Math.round(t0 * SAMPLE_RATE)
    let target = st.duck
    for (let i = 0; i < frames; i++) {
      let l = L[i]
      let r = R[i]
      if (rows.length) {
        const x = (Math.abs(l) + Math.abs(r)) * 0.5
        st.env += (x - st.env) * (x > st.env ? ENV_ATTACK : ENV_RELEASE)
        if ((i & 63) === 0) target = 1 - Math.min(1, Math.max(0, (20 * Math.log10(st.env * 1.6 + 1e-9) + 50) / 20)) * (1 - DUCK_FLOOR)
        st.duck += (target - st.duck) * (target < st.duck ? DUCK_DOWN : DUCK_UP)
        const t = t0 + i / SAMPLE_RATE
        for (const m of rows) {
          if (t < m.c.start || t >= m.end) continue
          const g = m.c.vol * (m.c.duck ? st.duck : 1) * Math.min(1, (t - m.c.start) / m.fi, (m.end - t) / m.fo)
          const k = (first + i - m.from) % m.n
          l += m.l[k] * g
          r += m.r[k] * g
        }
      }
      l *= st.gain
      r *= st.gain
      const peak = Math.max(Math.abs(l), Math.abs(r))
      const want = peak > st.ceiling ? st.ceiling / peak : 1
      st.limit = want < st.limit ? want : st.limit + (want - st.limit) * LIMIT_UP
      outL[i] = l * st.limit
      outR[i] = r * st.limit
    }
    return out
  }

  /** Listens through once (samples of a long video) and returns the gain that reaches the target level. */
  async measure(onProgress: (r: number) => void, check: () => void): Promise<number> {
    if (this.p.loudness === 'off') return 1
    const total = projectEnd(this.p)
    const meter = new LoudnessMeter()
    const st = newState()
    const stride = total > 90 ? 6 : 2
    for (let a = 0; a < total - 1e-6; a += stride) {
      check()
      const buf = await this.window(a, Math.min(total, a + 2), st)
      meter.feed(buf.getChannelData(0), buf.getChannelData(1))
      onProgress(Math.min(1, (a + stride) / total))
    }
    return normalizeGain(meter.integrated(), Number(this.p.loudness))
  }
}

const coef = (s: number) => 1 - Math.exp(-1 / (s * SAMPLE_RATE))
const ENV_ATTACK = coef(0.01)
const ENV_RELEASE = coef(0.3)
const DUCK_DOWN = coef(0.08)
const DUCK_UP = coef(0.7)
const LIMIT_UP = coef(0.08)
/** Music dips to 40% (about -8 dB) under speech. */
const DUCK_FLOOR = 0.4
