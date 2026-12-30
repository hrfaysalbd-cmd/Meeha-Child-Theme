/**
 * r71 — listens to a recorded call on this computer: how loud it is, and which of the two is
 * speaking when. A recording with each person on their own channel is read exactly; otherwise the
 * two are told apart by the pitch, tone and loudness of their voices, which is a good guess and
 * not a certainty, so the desk can correct every turn.
 */
import { ALL_FORMATS, AudioBufferSink, BlobSource, Input } from 'mediabunny'
import { tr } from '../i18n'
import { LEVELS_PER_SEC, tidyTurns, type CallTalk, type Turn, type Who } from './data'

const RATE = 8000
const SIZE = 256
const HOP = 160
const FPS = RATE / HOP
const CEPS = 12
const DIM = CEPS + 2

/** Radix-2 power spectrum of a windowed 256-sample frame. */
const cosT = Float32Array.from({ length: SIZE / 2 }, (_, i) => Math.cos((-2 * Math.PI * i) / SIZE))
const sinT = Float32Array.from({ length: SIZE / 2 }, (_, i) => Math.sin((-2 * Math.PI * i) / SIZE))
const hann = Float32Array.from({ length: SIZE }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (SIZE - 1)))
const flip = Uint16Array.from({ length: SIZE }, (_, i) => {
  let r = 0
  for (let b = 0; b < 8; b++) if (i & (1 << b)) r |= 1 << (7 - b)
  return r
})
const re = new Float32Array(SIZE)
const im = new Float32Array(SIZE)
function spectrum(x: Float32Array, out: Float32Array) {
  for (let i = 0; i < SIZE; i++) {
    re[i] = x[flip[i]] * hann[flip[i]]
    im[i] = 0
  }
  for (let n = 2; n <= SIZE; n *= 2) {
    const h = n / 2
    const step = SIZE / n
    for (let i = 0; i < SIZE; i += n)
      for (let j = 0; j < h; j++) {
        const [c, s] = [cosT[j * step], sinT[j * step]]
        const [a, b] = [i + j, i + j + h]
        const [xr, xi] = [re[b] * c - im[b] * s, re[b] * s + im[b] * c]
        re[b] = re[a] - xr
        im[b] = im[a] - xi
        re[a] += xr
        im[a] += xi
      }
  }
  for (let i = 0; i <= SIZE / 2; i++) out[i] = re[i] * re[i] + im[i] * im[i]
}
const BANDS = 20
const mel = (f: number) => 2595 * Math.log10(1 + f / 700)
const edges = Array.from({ length: BANDS + 2 }, (_, i) => {
  const m = mel(120) + ((mel(3800) - mel(120)) * i) / (BANDS + 1)
  return ((700 * (10 ** (m / 2595) - 1)) / RATE) * SIZE
})
const pow = new Float32Array(SIZE / 2 + 1)
const logs = new Float32Array(BANDS)
function cepstra(out: Float32Array, at: number) {
  for (let b = 0; b < BANDS; b++) {
    let sum = 1e-7
    for (let i = Math.ceil(edges[b]); i < edges[b + 2]; i++) sum += pow[i] * (i < edges[b + 1] ? (i - edges[b]) / (edges[b + 1] - edges[b]) : (edges[b + 2] - i) / (edges[b + 2] - edges[b + 1]))
    logs[b] = Math.log(sum)
  }
  for (let k = 1; k <= CEPS; k++) {
    let v = 0
    for (let b = 0; b < BANDS; b++) v += logs[b] * Math.cos((Math.PI * k * (b + 0.5)) / BANDS)
    out[at + k - 1] = v / BANDS
  }
}
/** Pitch in Hz (75..350), 0 when the frame is not voiced. */
function pitch(x: Float32Array): number {
  let e = 1e-9
  for (let i = 0; i < SIZE; i++) e += x[i] * x[i]
  let best = 0
  let lag = 0
  const r = new Float32Array(110)
  for (let l = 22; l < 108; l++) {
    let s = 0
    for (let i = l; i < SIZE; i++) s += x[i] * x[i - l]
    r[l] = s / (SIZE - l)
    if (r[l] > best) {
      best = r[l]
      lag = l
    }
  }
  if (!lag || best / (e / SIZE) < 0.45) return 0
  // the first strong peak, not its double
  for (let l = 23; l < lag * 0.7; l++) if (r[l] > best * 0.88 && r[l] >= r[l - 1] && r[l] >= r[l + 1]) return RATE / l
  return RATE / lag
}

const quant = (list: number[], q: number) => {
  const s = Float64Array.from(list).sort()
  return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * q))] : 0
}

export async function scanCall(file: Blob, duration: number, onProgress: (r: number) => void, signal: AbortSignal): Promise<CallTalk> {
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS })
  const eL: number[] = []
  const eR: number[] = []
  const feats: Float32Array[] = []
  const tones: number[] = []
  const peaks = new Float32Array(Math.ceil(duration * LEVELS_PER_SEC) + 1)
  const [dotLR, sumL, sumR] = [[0], [0], [0]]
  let two = false
  try {
    const track = await input.getPrimaryAudioTrack()
    if (!track || !(await track.canDecode())) throw new Error(tr('ফাইলটির শব্দ এই ব্রাউজার পড়তে পারে না। MP3, M4A বা WAV করে আবার দিন।'))
    let bufL = new Float32Array(SIZE)
    let bufR = new Float32Array(SIZE)
    let fill = 0
    let [accL, accR, accN, pos] = [0, 0, 0, 0]
    let last = performance.now()
    let start = -1
    for await (const { buffer, timestamp } of new AudioBufferSink(track).buffers()) {
      signal.throwIfAborted()
      if (start < 0) start = Math.max(0, timestamp)
      const L = buffer.getChannelData(0)
      const R = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : L
      two ||= buffer.numberOfChannels > 1
      const step = RATE / buffer.sampleRate
      for (let i = 0; i < L.length; i++) {
        accL += L[i]
        accR += R[i]
        accN++
        pos += step
        if (pos < 1) continue
        pos -= 1
        bufL[fill] = accL / accN
        bufR[fill] = accR / accN
        accL = accR = accN = 0
        if (++fill < SIZE) continue
        const mono = new Float32Array(SIZE)
        let [l, r, m] = [0, 0, 0]
        for (let j = 0; j < SIZE; j++) {
          const [a, b] = [bufL[j], bufR[j]]
          l += a * a
          r += b * b
          dotLR[0] += a * b
          mono[j] = (a + b) / 2
          m += mono[j] * mono[j]
        }
        sumL[0] += l
        sumR[0] += r
        const n = eL.length
        eL.push(Math.sqrt(l / SIZE))
        eR.push(Math.sqrt(r / SIZE))
        const t = start + (n * HOP + SIZE / 2) / RATE
        const k = Math.floor(t * LEVELS_PER_SEC)
        // both sides count, also when they are on different channels
        if (k < peaks.length) peaks[k] = Math.max(peaks[k], Math.sqrt(m / SIZE), Math.max(eL[n], eR[n]) * 0.8)
        const f = new Float32Array(CEPS)
        spectrum(mono, pow)
        cepstra(f, 0)
        feats.push(f)
        tones.push(n % 2 ? tones[n - 1] : pitch(mono))
        bufL = bufL.copyWithin(0, HOP)
        bufR = bufR.copyWithin(0, HOP)
        fill = SIZE - HOP
      }
      if (performance.now() - last > 14) {
        onProgress(Math.min(0.97, timestamp / Math.max(1, duration)))
        await new Promise((r) => setTimeout(r))
        last = performance.now()
      }
    }
    const top = quant([...peaks].filter((v) => v > 0.0005), 0.97) || 1
    // quiet parts stay visible, as they do to the ear
    const levels = Array.from(peaks, (v) => String.fromCharCode(48 + Math.round(63 * Math.min(1, Math.max(0, v / top - 0.02)) ** 0.7))).join('')
    const corr = dotLR[0] / Math.sqrt(sumL[0] * sumR[0] + 1e-12)
    const share = Math.min(sumL[0], sumR[0]) / Math.max(sumL[0], sumR[0], 1e-12)
    const offset = start < 0 ? 0 : start
    if (two && corr < 0.6 && share > 0.01) return { levels, ...byChannel(eL, eR, offset) }
    return { levels, ...byVoice(eL.map((v, i) => Math.max(v, eR[i])), feats, tones, offset) }
  } finally {
    input.dispose()
  }
}

type Found = Pick<CallTalk, 'turns' | 'how' | 'sure'>

function toTurns(who: (Who | -1)[], perSec: number, offset: number, least: number): Turn[] {
  const runs: { who: Who; from: number; n: number }[] = []
  who.forEach((w, i) => {
    if (w < 0) return
    const last = runs[runs.length - 1]
    if (last && last.who === w) last.n = i - last.from + 1
    else runs.push({ who: w as Who, from: i, n: 1 })
  })
  // a cough or an "হুম" under the other's words is not a turn
  const kept = runs.filter((r, i) => r.n / perSec >= least || (i === 0 && runs.length === 1))
  return tidyTurns(kept.map((r) => ({ t: Math.max(0, Math.round((offset + r.from / perSec - 0.05) * 20) / 20), who: r.who, text: '' })))
}

function byChannel(l: number[], r: number[], offset: number): Found {
  const gate = (e: number[]) => Math.max(0.002, quant(e, 0.1) * 3, quant(e, 0.97) * 0.07)
  const [gl, gr] = [gate(l), gate(r)]
  const [nl, nr] = [quant(l, 0.97) || 1, quant(r, 0.97) || 1]
  // half a second at a time, each channel against its own loudness
  const W = Math.round(FPS * 0.2)
  const who: (Who | -1)[] = []
  for (let i = 0; i < l.length; i += W) {
    let [a, b] = [0, 0]
    for (let j = Math.max(0, i - W); j < Math.min(l.length, i + W * 2); j++) {
      if (l[j] > gl) a += l[j] / nl
      if (r[j] > gr) b += r[j] / nr
    }
    who.push(a + b < 0.4 ? -1 : a > b * 3 ? 0 : b > a * 3 ? 1 : 2)
  }
  return { turns: toTurns(who, FPS / W, offset, 0.5), how: 'channels', sure: 1 }
}

function byVoice(e: number[], feats: Float32Array[], tones: number[], offset: number): Found {
  const none: Found = { turns: [{ t: 0, who: 0, text: '' }], how: 'none', sure: 0 }
  const gate = Math.max(0.002, quant(e, 0.08) * 2.5, quant(e, 0.95) * 0.08)
  // blocks of a second, four a second
  const [B, S] = [Math.round(FPS), Math.round(FPS * 0.25)]
  const rows: { at: number; v: Float64Array }[] = []
  const total = Math.ceil(e.length / S)
  for (let k = 0; k < total; k++) {
    const mid = k * S + S / 2
    const v = new Float64Array(DIM)
    let [n, voiced] = [0, 0]
    const hz: number[] = []
    for (let j = Math.max(0, Math.round(mid - B / 2)); j < Math.min(e.length, mid + B / 2); j++) {
      if (e[j] < gate) continue
      n++
      for (let d = 0; d < CEPS; d++) v[d] += feats[j][d]
      v[CEPS] += Math.log(e[j])
      if (tones[j]) {
        hz.push(Math.log2(tones[j]))
        voiced++
      }
    }
    if (n < B * 0.25) continue
    for (let d = 0; d <= CEPS; d++) v[d] /= n
    v[CEPS + 1] = voiced > 3 ? quant(hz, 0.5) : NaN
    rows.push({ at: k, v })
  }
  if (rows.length < 12) return none
  // every measure on the same scale; an unvoiced block has the middle pitch
  for (let d = 0; d < DIM; d++) {
    const have = rows.map((r) => r.v[d]).filter((x) => !Number.isNaN(x))
    const mean = have.reduce((a, b) => a + b, 0) / Math.max(1, have.length)
    const sd = Math.sqrt(have.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(1, have.length)) || 1
    for (const r of rows) r.v[d] = Number.isNaN(r.v[d]) ? 0 : Math.max(-3, Math.min(3, (r.v[d] - mean) / sd))
  }
  let weight = Float64Array.from({ length: DIM }, (_, d) => (d === CEPS + 1 ? 2.2 : d === CEPS ? 1 : 0.8))
  const cost = (v: Float64Array, c: Float64Array) => {
    let s = 0
    for (let d = 0; d < DIM; d++) s += weight[d] * (v[d] - c[d]) ** 2
    return s
  }
  const split = (first: Uint8Array) => {
    let who = first
    let c: [Float64Array, Float64Array] = [new Float64Array(DIM), new Float64Array(DIM)]
    for (let round = 0; round < 25; round++) {
      c = [new Float64Array(DIM), new Float64Array(DIM)]
      const n = [0, 0]
      rows.forEach((r, i) => {
        n[who[i]]++
        for (let d = 0; d < DIM; d++) c[who[i]][d] += r.v[d]
      })
      if (!n[0] || !n[1]) break
      for (const w of [0, 1]) for (let d = 0; d < DIM; d++) c[w][d] /= n[w]
      const next = Uint8Array.from(rows, (r) => (cost(r.v, c[0]) <= cost(r.v, c[1]) ? 0 : 1))
      if (next.every((x, i) => x === who[i])) break
      who = next
    }
    return { who, c, sum: rows.reduce((s, r, i) => s + cost(r.v, c[who[i]]), 0) }
  }
  // a person speaks on for a while, a vowel does not: the true split changes sides seldom
  const steady = (who: Uint8Array) => {
    const ones = who.reduce((n, x) => n + x, 0) / who.length
    let [same, n] = [0, 0]
    // blocks a second apart do not share any sound
    for (let i = 4; i < rows.length; i++) {
      if (rows[i].at - rows[i - 4].at > 5) continue
      n++
      if (who[i] === who[i - 4]) same++
    }
    const chance = ones * ones + (1 - ones) * (1 - ones)
    return n ? (same / n - chance) / Math.max(0.05, 1 - chance) : 0
  }
  const plain = weight
  const tries = [CEPS + 1, CEPS, 0, 1, 2, 3, 4, 5].map((d) => {
    // begins from one measure alone, then lets the others in
    weight = plain.map((x, k) => (k === d ? 6 : x * 0.15)) as Float64Array<ArrayBuffer>
    let got = split(Uint8Array.from(rows, (r) => (r.v[d] > 0 ? 1 : 0)))
    // what tells these two voices apart counts more
    for (let round = 0; round < 4; round++) {
      const w = new Float64Array(DIM)
      for (let k = 0; k < DIM; k++) {
        let v = 0
        rows.forEach((r, i) => (v += (r.v[k] - got.c[got.who[i]][k]) ** 2))
        w[k] = Math.min(6, (got.c[0][k] - got.c[1][k]) ** 2 / Math.max(0.05, v / rows.length)) + 0.05
      }
      const sum = w.reduce((x, y) => x + y, 0)
      weight = w.map((x) => (x * DIM) / sum) as Float64Array<ArrayBuffer>
      got = split(got.who)
    }
    return { ...got, weight, steady: steady(got.who) }
  })
  const best = tries.sort((x, y) => y.steady - x.steady)[0]
  weight = best.weight
  // people speak for a while: a change has to be worth it
  const gaps = rows.map((r) => cost(r.v, best.c[1]) - cost(r.v, best.c[0]))
  const scale = quant(gaps.map(Math.abs), 0.5) || 1
  const back: [number, number][] = []
  let s: [number, number] = [0, 0]
  rows.forEach((r, i) => {
    const g = Math.max(-2.5, Math.min(2.5, gaps[i] / scale))
    const sw = i && r.at - rows[i - 1].at > 2 ? 0.8 : 2.6
    const [a, b] = s
    back.push([a >= b - sw ? 0 : 1, b >= a - sw ? 1 : 0])
    s = [Math.max(a, b - sw) + g, Math.max(b, a - sw) - g]
  })
  const path = new Uint8Array(rows.length)
  path[rows.length - 1] = s[0] >= s[1] ? 0 : 1
  for (let i = rows.length - 1; i > 0; i--) path[i - 1] = back[i][path[i]]
  const ones = path.reduce((a, b) => a + b, 0)
  if (Math.min(ones, rows.length - ones) < Math.max(3, rows.length * 0.02)) return none
  // how far the two groups stand from each other, against how much each wanders
  const at = [0, 1].map((w) => gaps.filter((_, i) => path[i] === w))
  const mean = at.map((g) => g.reduce((a, b) => a + b, 0) / g.length)
  const sd = Math.sqrt(at.reduce((sum, g, w) => sum + g.reduce((a, b) => a + (b - mean[w]) ** 2, 0), 0) / gaps.length) || 1
  const apart = Math.max(0, Math.min(1, (Math.abs(mean[0] - mean[1]) / sd - 1.8) / 3))
  const sure = Math.min(apart, Math.max(0, best.steady * 1.3))
  // no real difference heard: better none than a light that jumps about
  if (sure < 0.06) return none
  // whoever speaks first is on the left
  const first = path[0]
  const who: (Who | -1)[] = new Array(total).fill(-1)
  rows.forEach((r, i) => (who[r.at] = path[i] === first ? 0 : 1))
  return { turns: toTurns(who, FPS / S, offset, 0.7), how: 'voice', sure }
}
