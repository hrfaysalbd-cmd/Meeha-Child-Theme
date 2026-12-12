/**
 * r54 — "ব্যাকগ্রাউন্ড মুছুন": cuts the person out of a photo in the browser, so the quote cards can stand
 * them on the design like the sample cards (cards.js draws a transparent PNG whole, see ukPerson()).
 *
 * The photo never leaves the computer. MediaPipe's Image Segmenter (Apache-2.0) runs as WebAssembly;
 * its runtime and the person models are served from the app's own public/segment/ folder
 * (scripts/sync-segment.mjs), with Google's/jsDelivr's copies as a fallback.
 *
 * Steps: model mask at ≤1024 px → drop specks away from the person → guided filter (the edges follow the
 * photo's own edges, hair and shoulders included) → a soft S-curve → edge colours pulled from the inside
 * (no light fringe from the old background) → cropped to the person, bottom kept on the picture's edge.
 */
import { loadImageElement } from './images'

export type CutoutQuality = 'fine' | 'light'

export type CutoutResult = {
  url: string
  blob: Blob
  width: number
  height: number
  /** share of the picture that is person (0..1) */
  coverage: number
}

const MP_VERSION = '1.2.3'
const MODEL_FILE: Record<CutoutQuality, string> = { fine: 'selfie_multiclass.tflite', light: 'selfie.tflite' }
const MODEL_CDN: Record<CutoutQuality, string> = {
  fine: 'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/latest/selfie_multiclass_256x256.tflite',
  light: 'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite',
}

type Segmenter = import('@mediapipe/tasks-vision').ImageSegmenter

const QKEY = 'meeha-cutout:quality'
export function cutoutQuality(): CutoutQuality {
  try {
    return localStorage.getItem(QKEY) === 'light' ? 'light' : 'fine'
  } catch {
    return 'fine'
  }
}
export function setCutoutQuality(q: CutoutQuality) {
  try {
    localStorage.setItem(QKEY, q)
  } catch {
    /* private mode */
  }
}

function localBase() {
  return new URL(`${import.meta.env.BASE_URL}segment/${MP_VERSION}`, window.location.href).href
}

const segmenters = new Map<CutoutQuality, Promise<Segmenter>>()

async function makeSegmenter(q: CutoutQuality): Promise<Segmenter> {
  const { FilesetResolver, ImageSegmenter } = await import('@mediapipe/tasks-vision')
  const tryMake = async (wasmBase: string, model: string) => {
    const files = await FilesetResolver.forVisionTasks(wasmBase)
    return ImageSegmenter.createFromOptions(files, {
      baseOptions: { modelAssetPath: model, delegate: 'CPU' },
      runningMode: 'IMAGE',
      outputConfidenceMasks: true,
      outputCategoryMask: false,
    })
  }
  try {
    return await tryMake(localBase(), `${localBase()}/${MODEL_FILE[q]}`)
  } catch {
    // the app's own copy is missing (a build made offline): the same files from the publishers' servers
    return tryMake(`https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VERSION}/wasm`, MODEL_CDN[q])
  }
}

function segmenter(q: CutoutQuality) {
  let p = segmenters.get(q)
  if (!p) {
    p = makeSegmenter(q)
    p.catch(() => segmenters.delete(q))
    segmenters.set(q, p)
  }
  return p
}

/* ---------------------------------------------------------------- mask maths (pure) */

/** mean over a (2r+1)² box, from an integral image */
export function boxMean(src: Float32Array, w: number, h: number, r: number): Float32Array {
  const W1 = w + 1
  const S = new Float64Array(W1 * (h + 1))
  for (let y = 0; y < h; y++) {
    let row = 0
    for (let x = 0; x < w; x++) {
      row += src[y * w + x]
      S[(y + 1) * W1 + x + 1] = S[y * W1 + x + 1] + row
    }
  }
  const out = new Float32Array(w * h)
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r)
    const y1 = Math.min(h, y + r + 1)
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r)
      const x1 = Math.min(w, x + r + 1)
      out[y * w + x] = (S[y1 * W1 + x1] - S[y0 * W1 + x1] - S[y1 * W1 + x0] + S[y0 * W1 + x0]) / ((x1 - x0) * (y1 - y0))
    }
  }
  return out
}

/** He et al.'s guided filter: smooths the mask p while keeping the edges of the guide I */
export function guidedFilter(I: Float32Array, p: Float32Array, w: number, h: number, r: number, eps: number) {
  const n = w * h
  const II = new Float32Array(n)
  const Ip = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    II[i] = I[i] * I[i]
    Ip[i] = I[i] * p[i]
  }
  const mI = boxMean(I, w, h, r)
  const mp = boxMean(p, w, h, r)
  const mII = boxMean(II, w, h, r)
  const mIp = boxMean(Ip, w, h, r)
  const a = new Float32Array(n)
  const b = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const v = mII[i] - mI[i] * mI[i]
    a[i] = (mIp[i] - mI[i] * mp[i]) / (v + eps)
    b[i] = mp[i] - a[i] * mI[i]
  }
  const ma = boxMean(a, w, h, r)
  const mb = boxMean(b, w, h, r)
  const q = new Float32Array(n)
  for (let i = 0; i < n; i++) q[i] = ma[i] * I[i] + mb[i]
  return q
}

/** keeps the big blobs (the person) and drops specks the model saw in the background */
export function keepMainBlobs(alpha: Float32Array, w: number, h: number): Float32Array {
  const n = w * h
  const lab = new Int32Array(n)
  const sizes = [0]
  const stack = new Int32Array(n)
  let next = 1
  for (let i = 0; i < n; i++) {
    if (alpha[i] < 0.5 || lab[i]) continue
    let sp = 0
    let size = 0
    stack[sp++] = i
    lab[i] = next
    while (sp) {
      const k = stack[--sp]
      size++
      const x = k % w
      const y = (k / w) | 0
      if (x > 0 && !lab[k - 1] && alpha[k - 1] >= 0.5) {
        lab[k - 1] = next
        stack[sp++] = k - 1
      }
      if (x < w - 1 && !lab[k + 1] && alpha[k + 1] >= 0.5) {
        lab[k + 1] = next
        stack[sp++] = k + 1
      }
      if (y > 0 && !lab[k - w] && alpha[k - w] >= 0.5) {
        lab[k - w] = next
        stack[sp++] = k - w
      }
      if (y < h - 1 && !lab[k + w] && alpha[k + w] >= 0.5) {
        lab[k + w] = next
        stack[sp++] = k + w
      }
    }
    sizes.push(size)
    next++
  }
  let big = 0
  for (const s of sizes) big = Math.max(big, s)
  if (!big) return alpha
  const keep = sizes.map((s) => s >= big * 0.12)
  const km = new Float32Array(n)
  for (let i = 0; i < n; i++) km[i] = lab[i] ? (keep[lab[i]] ? 1 : 0) : 1
  const kb = boxMean(km, w, h, Math.max(2, Math.round(Math.max(w, h) / 300)))
  const out = new Float32Array(n)
  for (let i = 0; i < n; i++) out[i] = lab[i] && !keep[lab[i]] ? 0 : alpha[i] * Math.min(1, kb[i] * 1.6)
  return out
}

function smoothstep(e0: number, e1: number, x: number) {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)))
  return t * t * (3 - 2 * t)
}

/** a half-clear edge pixel takes the colour of the person next to it (no fringe of the old background) */
export function decontaminate(rgba: Uint8ClampedArray, alpha: Float32Array, w: number, h: number, r: number) {
  const n = w * h
  const R = new Float32Array(n)
  const G = new Float32Array(n)
  const B = new Float32Array(n)
  const A = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const a = alpha[i] > 0.6 ? alpha[i] * alpha[i] : 0
    A[i] = a
    R[i] = rgba[i * 4] * a
    G[i] = rgba[i * 4 + 1] * a
    B[i] = rgba[i * 4 + 2] * a
  }
  const sR = boxMean(R, w, h, r)
  const sG = boxMean(G, w, h, r)
  const sB = boxMean(B, w, h, r)
  const sA = boxMean(A, w, h, r)
  for (let i = 0; i < n; i++) {
    const a = alpha[i]
    if (a > 0.97 || a < 0.01 || sA[i] < 1e-4) continue
    const t = 1 - a
    rgba[i * 4] = rgba[i * 4] * a + (sR[i] / sA[i]) * t
    rgba[i * 4 + 1] = rgba[i * 4 + 1] * a + (sG[i] / sA[i]) * t
    rgba[i * 4 + 2] = rgba[i * 4 + 2] * a + (sB[i] / sA[i]) * t
  }
}

/** the person's box in a w×h alpha (alpha ≥ 0.1), padded; the bottom stays on the edge when the person reaches it */
export function personBox(alpha: Uint8ClampedArray | Float32Array, w: number, h: number, stride = 1, offset = 0, max = 1) {
  let x0 = w
  let y0 = h
  let x1 = -1
  let y1 = -1
  const cut = 0.1 * max
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (alpha[(y * w + x) * stride + offset] >= cut) {
        if (x < x0) x0 = x
        if (x > x1) x1 = x
        if (y < y0) y0 = y
        if (y > y1) y1 = y
      }
    }
  }
  if (x1 < 0) return null
  const pad = Math.round(Math.max(x1 - x0, y1 - y0) * 0.03)
  x0 = Math.max(0, x0 - pad)
  y0 = Math.max(0, y0 - pad)
  x1 = Math.min(w - 1, x1 + pad)
  y1 = h - y1 < h * 0.06 ? h - 1 : Math.min(h - 1, y1 + pad)
  return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 }
}

/* ---------------------------------------------------------------- the job */

const done = new Map<string, Promise<CutoutResult>>()

/**
 * Cuts the person out of a picture (blob:/same-origin URL). The same picture is only worked out once.
 * Throws a Bengali message when nobody is found.
 */
export function cutoutPerson(src: string, q: CutoutQuality = cutoutQuality(), onStep?: (s: string) => void): Promise<CutoutResult> {
  const key = `${q}|${src}`
  let p = done.get(key)
  if (!p) {
    p = runCutout(src, q, onStep)
    p.catch(() => done.delete(key))
    done.set(key, p)
  }
  return p
}

async function runCutout(src: string, q: CutoutQuality, onStep?: (s: string) => void): Promise<CutoutResult> {
  onStep?.('প্রথমবার মডেল নামছে…')
  const seg = await segmenter(q)
  onStep?.('মানুষটি খোঁজা হচ্ছে…')
  const img = await loadImageElement(src)
  const iw = img.naturalWidth
  const ih = img.naturalHeight
  if (!iw || !ih) throw new Error('ছবিটি পড়া যায়নি।')
  // the model works at 256 px anyway; 1024 keeps the refinement sharp and quick
  const k = Math.min(1, 1024 / Math.max(iw, ih))
  const w = Math.max(1, Math.round(iw * k))
  const h = Math.max(1, Math.round(ih * k))
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const cx = c.getContext('2d', { willReadFrequently: true })!
  cx.drawImage(img, 0, 0, w, h)
  const res = seg.segment(c)
  const masks = res.confidenceMasks || []
  if (!masks.length) throw new Error('ছবিতে কোনো মানুষ পাওয়া যায়নি।')
  const mw = masks[0].width
  const mh = masks[0].height
  let alpha: Float32Array
  if (masks.length > 1) {
    // multiclass: 0 = background, the rest is the person (hair, skin, clothes, accessories)
    const bg = masks[0].getAsFloat32Array()
    alpha = new Float32Array(bg.length)
    for (let i = 0; i < bg.length; i++) alpha[i] = 1 - bg[i]
  } else alpha = Float32Array.from(masks[0].getAsFloat32Array())
  masks.forEach((m) => m.close())
  if (mw !== w || mh !== h) {
    // (the segmenter answers at the input size; guard anyway)
    const t = document.createElement('canvas')
    t.width = mw
    t.height = mh
    const tx = t.getContext('2d')!
    const d = tx.createImageData(mw, mh)
    for (let i = 0; i < mw * mh; i++) d.data[i * 4 + 3] = Math.round(alpha[i] * 255)
    tx.putImageData(d, 0, 0)
    cx.clearRect(0, 0, w, h)
    cx.drawImage(t, 0, 0, w, h)
    const back = cx.getImageData(0, 0, w, h).data
    alpha = new Float32Array(w * h)
    for (let i = 0; i < w * h; i++) alpha[i] = back[i * 4 + 3] / 255
    cx.clearRect(0, 0, w, h)
    cx.drawImage(img, 0, 0, w, h)
  }

  onStep?.('কিনারা মসৃণ করা হচ্ছে…')
  const px = cx.getImageData(0, 0, w, h).data
  const I = new Float32Array(w * h)
  for (let i = 0; i < w * h; i++) I[i] = (0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2]) / 255
  let a = keepMainBlobs(alpha, w, h)
  a = guidedFilter(I, a, w, h, Math.max(3, Math.round(Math.max(w, h) / 120)), 1e-3)
  let person = 0
  for (let i = 0; i < a.length; i++) {
    a[i] = smoothstep(0.3, 0.8, a[i])
    if (a[i] >= 0.5) person++
  }
  const coverage = person / (w * h)
  if (coverage < 0.02) throw new Error('ছবিতে কোনো মানুষ পাওয়া যায়নি। মুখ ও কাঁধ স্পষ্ট এমন ছবি দিন।')

  // full size (≤ 1800 px): the mask scaled up, the photo's own pixels, edge colours cleaned
  const k2 = Math.min(1, 1800 / Math.max(iw, ih))
  const W = Math.round(iw * k2)
  const H = Math.round(ih * k2)
  const ac = document.createElement('canvas')
  ac.width = w
  ac.height = h
  const ax = ac.getContext('2d')!
  const ad = ax.createImageData(w, h)
  for (let i = 0; i < w * h; i++) ad.data[i * 4 + 3] = Math.round(a[i] * 255)
  ax.putImageData(ad, 0, 0)
  const out = document.createElement('canvas')
  out.width = W
  out.height = H
  const ox = out.getContext('2d', { willReadFrequently: true })!
  ox.imageSmoothingEnabled = true
  ox.imageSmoothingQuality = 'high'
  ox.drawImage(ac, 0, 0, W, H)
  const am = ox.getImageData(0, 0, W, H).data
  ox.clearRect(0, 0, W, H)
  ox.drawImage(img, 0, 0, W, H)
  const full = ox.getImageData(0, 0, W, H)
  const A2 = new Float32Array(W * H)
  for (let i = 0; i < W * H; i++) A2[i] = am[i * 4 + 3] / 255
  decontaminate(full.data, A2, W, H, Math.max(2, Math.round(Math.max(W, H) / 220)))
  for (let i = 0; i < W * H; i++) full.data[i * 4 + 3] = am[i * 4 + 3]
  ox.putImageData(full, 0, 0)

  const box = personBox(am, W, H, 4, 3, 255) || { x: 0, y: 0, w: W, h: H }
  const fin = document.createElement('canvas')
  fin.width = box.w
  fin.height = box.h
  fin.getContext('2d')!.drawImage(out, box.x, box.y, box.w, box.h, 0, 0, box.w, box.h)
  const blob = await new Promise<Blob>((ok, no) => fin.toBlob((b) => (b ? ok(b) : no(new Error('ছবি বানানো যায়নি।'))), 'image/png'))
  return { url: URL.createObjectURL(blob), blob, width: box.w, height: box.h, coverage }
}
