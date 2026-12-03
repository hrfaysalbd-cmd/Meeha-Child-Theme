/**
 * r52 (Hafiz) — "নতুন ভিডিও বানান": build a video news (an elaborate report or a news reading)
 * from pictures, newspaper cuttings and short footage under a recorded or uploaded voice.
 *
 * Each picture moves (zoom, pan, or a cutting read top to bottom) for as long as it needs; with a
 * voice, the pictures share the voice's length by themselves. The parts are joined with a
 * transition (one for all, or a different one each time), made into one file in the browser
 * (join.ts), saved as a draft video, and opened in the studio, where every editing tool is there
 * as before: frames, highlights at the front, bad-word bleeps, ads, music, subtitles…
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AdminVideosApi, MediaApi, describeError, downloadMediaFile, isAbortError, type LibraryImage, type LibraryVideo } from '../lib/api'
import { bnDuration, bnFileSize } from '../lib/postMeta'
import { exportCapability } from '../lib/videoEdit/render'
import { DEFAULT_TRANSITION_DUR, JoinCancelled, TRANSITIONS, joinClips, planJoin, type TransitionKind } from '../lib/videoEdit/join'
import { shrinkVideo } from '../lib/videoEdit/compress'
import { STILL_MOTIONS, stillSource, type StillMotion, type StillSource, type StillStyle } from '../lib/videoEdit/still'
import { SequencePreview, joinKinds, type SeqItem } from '../lib/videoEdit/sequence'
import { rememberOriginal, saveToComputer } from '../lib/videoEdit/sessionFiles'
import { takeStills } from '../lib/videoEdit/handoff'
import { bnClock } from '../lib/videoEdit/motion'
import MediaGallery from '../components/MediaGallery'
import VideoLibraryPicker from '../components/videoStudio/VideoLibraryPicker'
import { Banner, Button, Card, PageHeader, bnNumber, inputClass } from '../components/ui'
import { IconChevronDown, IconMicrophone, IconMovie, IconPhoto, IconPlayerPause, IconPlayerPlay, IconTrash, IconUpload, IconVideo, IconWand } from '../components/Icon'

type Format = '9:16' | '16:9' | '1:1' | '4:5'
const FORMATS: { id: Format; name: string; W: number; H: number }[] = [
  { id: '9:16', name: 'রিল ৯:১৬', W: 1080, H: 1920 },
  { id: '16:9', name: 'ইউটিউব ১৬:৯', W: 1920, H: 1080 },
  { id: '1:1', name: 'বর্গ ১:১', W: 1080, H: 1080 },
  { id: '4:5', name: 'ফেসবুক ৪:৫', W: 1080, H: 1350 },
]

interface ImageItem {
  key: number
  kind: 'image'
  blob: Blob
  name: string
  url: string
  still: StillSource
  w: number
  h: number
  style: StillStyle
  motion: StillMotion
  /** Seconds on screen when not fitted to the voice. */
  dur: number
}
interface VideoItem {
  key: number
  kind: 'video'
  blob: Blob
  name: string
  url: string
  el: HTMLVideoElement
  w: number
  h: number
  /** Full length of the clip. */
  full: number
  trimStart: number
  trimEnd: number | null
  sound: boolean
}
type Item = ImageItem | VideoItem

type Job =
  | { stage: 'fetch'; label: string; ratio: number }
  | { stage: 'render'; ratio: number; eta: number | null }
  | { stage: 'shrink'; ratio: number }
  | { stage: 'upload'; percent: number; note?: string | null }
  | { stage: 'saving' }

const MIN_IMG = 1.5
let keySeq = 1

function pickMime() {
  const options = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus']
  for (const m of options) if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported?.(m)) return m
  return ''
}

function probeVideo(url: string): Promise<{ el: HTMLVideoElement; duration: number; w: number; h: number }> {
  return new Promise((resolve, reject) => {
    const el = document.createElement('video')
    el.preload = 'auto'
    el.playsInline = true
    el.muted = false
    const t = setTimeout(() => reject(new Error('ভিডিওটি খোলা গেল না।')), 20000)
    el.onloadedmetadata = () => {
      clearTimeout(t)
      if (!Number.isFinite(el.duration) || el.duration <= 0) return reject(new Error('ভিডিওর দৈর্ঘ্য পড়া গেল না।'))
      resolve({ el, duration: el.duration, w: el.videoWidth, h: el.videoHeight })
    }
    el.onerror = () => {
      clearTimeout(t)
      reject(new Error('এই ব্রাউজার ভিডিওটি চালাতে পারছে না।'))
    }
    el.src = url
  })
}

function audioLength(url: string): Promise<number> {
  return new Promise((resolve) => {
    const a = new Audio()
    a.preload = 'metadata'
    const done = (v: number) => {
      a.removeAttribute('src')
      resolve(v)
    }
    a.onloadedmetadata = () => {
      if (Number.isFinite(a.duration) && a.duration > 0) return done(a.duration)
      // a fresh MediaRecorder webm has no duration in its header: seek far to make the browser find it
      a.currentTime = 1e7
      a.ontimeupdate = () => {
        a.ontimeupdate = null
        done(Number.isFinite(a.duration) ? a.duration : 0)
      }
    }
    a.onerror = () => done(0)
    a.src = url
  })
}

export default function CreateVideo() {
  const navigate = useNavigate()
  const capability = useMemo(() => exportCapability(), [])
  const [title, setTitle] = useState('')
  const [format, setFormat] = useState<Format>('9:16')
  const [items, setItems] = useState<Item[]>([])
  const [mode, setMode] = useState<TransitionKind | 'mix'>('mix')
  const [tdur, setTdur] = useState(DEFAULT_TRANSITION_DUR)
  const [voice, setVoice] = useState<{ blob: Blob; url: string; name: string; len: number } | null>(null)
  const [voiceVol, setVoiceVol] = useState(1)
  const [footVol, setFootVol] = useState(0.25)
  const [fit, setFit] = useState(true)
  const [keepCopy, setKeepCopy] = useState(true)
  const [picker, setPicker] = useState<null | 'image' | 'video'>(null)
  const [rec, setRec] = useState<null | { started: number }>(null)
  const [recNow, setRecNow] = useState(0)
  const [job, setJob] = useState<Job | null>(null)
  const [error, setError] = useState('')
  const [maxBytes, setMaxBytes] = useState<number | null>(null)
  const [time, setTime] = useState(0)
  const [playing, setPlaying] = useState(false)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const previewRef = useRef<SequencePreview | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const voiceFileRef = useRef<HTMLInputElement>(null)
  const recorder = useRef<MediaRecorder | null>(null)
  const abortRef = useRef<AbortController | null>(null)
  const lastTick = useRef(0)

  const fmt = FORMATS.find((f) => f.id === format)!
  const withVoice = !!voice && voice.len > 0
  const kinds = joinKinds(items.length, mode)

  // how long every part shows: videos by their trim; pictures share what the voice leaves
  const lengths = useMemo(() => {
    const vidLen = (x: VideoItem) => Math.max(0.3, (x.trimEnd ?? x.full) - x.trimStart)
    const imgs = items.filter((x) => x.kind === 'image').length
    let per: number | null = null
    if (fit && withVoice && imgs > 0) {
      const videos = items.reduce((n, x) => n + (x.kind === 'video' ? vidLen(x) : 0), 0)
      const joins = kinds.filter((k) => k !== 'cut').length * Math.min(1.5, Math.max(0.3, tdur))
      per = Math.max(MIN_IMG, Math.min(60, (voice!.len + joins - videos) / imgs))
    }
    return items.map((x) => (x.kind === 'video' ? vidLen(x) : (per ?? x.dur)))
  }, [items, fit, withVoice, voice, kinds, tdur])
  const plan = useMemo(() => planJoin(lengths, kinds, tdur), [lengths, kinds, tdur])
  const voiceTooLong = withVoice && voice!.len > plan.total + 0.3

  useEffect(() => {
    MediaApi.videoLimits()
      .then((r) => setMaxBytes(r.resumable?.max_bytes ? r.resumable.max_bytes : r.max_bytes > 0 ? r.max_bytes : null))
      .catch(() => setMaxBytes(null))
  }, [])

  // the preview player
  useEffect(() => {
    const c = canvasRef.current
    if (!c) return
    const p = new SequencePreview(c, (t, pl) => {
      const now = performance.now()
      if (!pl || now - lastTick.current > 90) {
        lastTick.current = now
        setTime(t)
        setPlaying(pl)
      }
    })
    previewRef.current = p
    return () => {
      p.destroy()
      previewRef.current = null
    }
  }, [])
  useEffect(() => {
    const seq: SeqItem[] = items.map((x, i) =>
      x.kind === 'image'
        ? { kind: 'image', still: x.still, motion: x.motion, style: x.style, len: lengths[i] }
        : { kind: 'video', el: x.el, trimStart: x.trimStart, len: lengths[i], volume: x.sound ? (withVoice ? footVol : 1) : 0 },
    )
    previewRef.current?.set(seq, mode, tdur, fmt.W, fmt.H)
  }, [items, lengths, mode, tdur, fmt, withVoice, footVol])
  useEffect(() => {
    previewRef.current?.setVoice(voice?.url ?? null, voiceVol)
  }, [voice, voiceVol])

  // the recording clock
  useEffect(() => {
    if (!rec) return
    const t = setInterval(() => setRecNow((performance.now() - rec.started) / 1000), 200)
    return () => clearInterval(t)
  }, [rec])

  // don't leave while the video is being made
  useEffect(() => {
    if (!job) return
    const h = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', h)
    return () => window.removeEventListener('beforeunload', h)
  }, [job])
  useEffect(() => () => abortRef.current?.abort(), [])

  // r55: slides sent from the carousel studio (9:16), in their order, each held long enough to read
  useEffect(() => {
    const h = takeStills()
    if (!h) return
    setTitle(h.title)
    setFormat(h.format)
    void (async () => {
      for (const im of h.images) await addBlob(im.blob, im.name, { dur: im.dur, motion: im.motion })
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function addBlob(blob: Blob, name: string, opt?: { dur?: number; motion?: StillMotion }) {
    const url = URL.createObjectURL(blob)
    try {
      if (blob.type.startsWith('image/')) {
        const bmp = await createImageBitmap(blob)
        // a cutting is usually long and narrow, or a scan with lots of text: guess by shape, the desk can switch
        const tall = bmp.height / bmp.width > 1.9
        const it: ImageItem = { key: keySeq++, kind: 'image', blob, name, url, still: stillSource(bmp, bmp.width, bmp.height), w: bmp.width, h: bmp.height, style: tall ? 'clipping' : 'photo', motion: opt?.motion || 'auto', dur: opt?.dur || 4 }
        setItems((l) => [...l, it])
      } else if (blob.type.startsWith('video/') || /\.(mp4|mov|webm|m4v)$/i.test(name)) {
        const v = await probeVideo(url)
        const it: VideoItem = { key: keySeq++, kind: 'video', blob, name, url, el: v.el, w: v.w, h: v.h, full: v.duration, trimStart: 0, trimEnd: null, sound: true }
        setItems((l) => [...l, it])
      } else {
        URL.revokeObjectURL(url)
        setError(`“${name}” ছবি বা ভিডিও নয়।`)
      }
    } catch (err) {
      URL.revokeObjectURL(url)
      setError(describeError(err).message)
    }
  }

  async function addFiles(files: FileList | null) {
    setError('')
    for (const f of Array.from(files ?? [])) await addBlob(f, f.name)
  }

  async function fromGallery(id: number, name: string, kind: 'image' | 'video') {
    setError('')
    setJob({ stage: 'fetch', label: kind === 'image' ? 'ছবি আনা হচ্ছে…' : 'ভিডিও আনা হচ্ছে…', ratio: 0 })
    try {
      const blob = await downloadMediaFile(id, (l, t) => setJob({ stage: 'fetch', label: kind === 'image' ? 'ছবি আনা হচ্ছে…' : 'ভিডিও আনা হচ্ছে…', ratio: t ? l / t : 0 }))
      await addBlob(blob, name)
    } catch (err) {
      setError(describeError(err).message)
    } finally {
      setJob(null)
    }
  }

  const update = (key: number, patch: Partial<ImageItem> | Partial<VideoItem>) => setItems((l) => l.map((x) => (x.key === key ? ({ ...x, ...patch } as Item) : x)))
  const move = (i: number, d: -1 | 1) =>
    setItems((l) => {
      const j = i + d
      if (j < 0 || j >= l.length) return l
      const n = l.slice()
      ;[n[i], n[j]] = [n[j], n[i]]
      return n
    })
  const remove = (key: number) =>
    setItems((l) => {
      const x = l.find((y) => y.key === key)
      if (x) URL.revokeObjectURL(x.url)
      return l.filter((y) => y.key !== key)
    })

  async function setVoiceBlob(blob: Blob, name: string) {
    if (voice) URL.revokeObjectURL(voice.url)
    const url = URL.createObjectURL(blob)
    const len = await audioLength(url)
    setVoice({ blob, url, name, len })
  }

  async function startRec() {
    setError('')
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('এই ব্রাউজারে রেকর্ড করা যায় না। Chrome বা Edge ব্যবহার করুন, অথবা রেকর্ড করা ফাইল দিন।')
      return
    }
    let s: MediaStream
    try {
      s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } })
    } catch {
      setError('মাইক্রোফোন চালু করা যায়নি। ঠিকানার পাশের তালা চিহ্নে চাপ দিয়ে মাইক্রোফোনের অনুমতি দিন।')
      return
    }
    const mime = pickMime()
    const r = new MediaRecorder(s, mime ? { mimeType: mime, audioBitsPerSecond: 128_000 } : undefined)
    const parts: Blob[] = []
    r.ondataavailable = (e) => {
      if (e.data.size) parts.push(e.data)
    }
    r.onstop = () => {
      s.getTracks().forEach((t) => t.stop())
      setRec(null)
      const blob = new Blob(parts, { type: r.mimeType || mime || 'audio/webm' })
      if (blob.size < 1000) {
        setError('রেকর্ডে কোনো শব্দ পাওয়া যায়নি।')
        return
      }
      void setVoiceBlob(blob, 'রেকর্ড করা ভয়েস')
    }
    recorder.current = r
    r.start(1000)
    setRecNow(0)
    setRec({ started: performance.now() })
  }

  function stopRec() {
    const r = recorder.current
    recorder.current = null
    if (r && r.state !== 'inactive') r.stop()
  }

  async function make() {
    setError('')
    if (!capability.ok) return setError(capability.reason ?? 'এই ব্রাউজারে ভিডিও বানানো যাবে না।')
    if (!title.trim()) return setError('ভিডিওর একটি শিরোনাম দিন।')
    if (!items.length) return setError('অন্তত একটি ছবি বা ফুটেজ দিন।')
    previewRef.current?.pause()
    abortRef.current?.abort()
    const ac = new AbortController()
    abortRef.current = ac
    const signal = ac.signal
    try {
      setJob({ stage: 'render', ratio: 0, eta: null })
      const res = await joinClips({
        clips: items.map((x, i) =>
          x.kind === 'image'
            ? { blob: x.blob, image: { duration: lengths[i], motion: x.motion, style: x.style } }
            : { blob: x.blob, trimStart: x.trimStart, trimEnd: x.trimEnd, volume: x.sound ? (withVoice ? footVol : 1) : 0 },
        ),
        transition: mode === 'mix' ? 'crossfade' : mode,
        transitions: kinds,
        transitionDur: tdur,
        size: { W: fmt.W, H: fmt.H },
        voice: voice ? { blob: voice.blob, vol: voiceVol } : undefined,
        maxBytes,
        signal,
        onProgress: (p) => p.stage === 'render' && setJob({ stage: 'render', ratio: p.ratio, eta: p.eta }),
      })
      let out: { blob: Blob; mime: string; ext: string } = res
      if (maxBytes && out.blob.size > maxBytes) {
        setJob({ stage: 'shrink', ratio: 0 })
        out = await shrinkVideo(out.blob, Math.floor(maxBytes * 0.92), { signal, onProgress: (r) => setJob({ stage: 'shrink', ratio: r }) })
        if (out.blob.size > maxBytes) throw new Error('ভিডিওটি ছোট করার পরও সার্ভারের সীমার চেয়ে বড়। কয়েকটি অংশ ছোট করে আবার চেষ্টা করুন।')
      }
      const slug = `meeha-new-video-${new Date().toISOString().slice(0, 16).replace(/\D/g, '')}`
      const name = `${slug}.${out.ext}`
      if (keepCopy) saveToComputer(out.blob, name)
      setJob({ stage: 'upload', percent: 0 })
      const up = await MediaApi.uploadResumable(new File([out.blob], name, { type: out.mime }), {
        signal,
        onProgress: (p) => setJob((j) => ({ stage: 'upload', percent: p.percent, note: j?.stage === 'upload' ? j.note : null })),
        onStatus: (note) => setJob((j) => (j?.stage === 'upload' ? { ...j, note } : { stage: 'upload', percent: 0, note })),
      })
      setJob({ stage: 'saving' })
      let thumbId: number | undefined
      if (res.poster) {
        try {
          thumbId = (await MediaApi.upload(new File([res.poster], `${slug}-thumbnail.jpg`, { type: 'image/jpeg' }))).id
        } catch {
          // the video matters more than its thumbnail
        }
      }
      const v = await AdminVideosApi.create({
        title: title.trim(),
        status: 'draft',
        source: 'upload',
        video_attachment_id: up.id,
        duration: Math.round(res.duration),
        orientation: res.height >= res.width ? 'portrait' : 'landscape',
        ...(thumbId ? { thumbnail_id: thumbId } : {}),
      })
      rememberOriginal(up.id, out.blob, name)
      setJob(null)
      navigate(`/app/videos/${v.id}/edit-video`)
    } catch (err) {
      setJob(null)
      if (err instanceof JoinCancelled || isAbortError(err) || signal.aborted) return
      setError(describeError(err).message)
    }
  }

  function cancel() {
    abortRef.current?.abort()
    setJob(null)
  }

  const progress =
    job?.stage === 'fetch'
      ? { label: job.label, ratio: job.ratio, eta: null as number | null }
      : job?.stage === 'render'
        ? { label: 'ভিডিও বানানো হচ্ছে… (এই ট্যাব খোলা রাখুন)', ratio: job.ratio, eta: job.eta }
        : job?.stage === 'shrink'
          ? { label: 'আপলোডের জন্য ছোট করা হচ্ছে…', ratio: job.ratio, eta: null }
          : job?.stage === 'upload'
            ? { label: job.note || (job.percent >= 100 ? 'সার্ভারে প্রসেস হচ্ছে…' : 'আপলোড হচ্ছে…'), ratio: job.percent / 100, eta: null }
            : job?.stage === 'saving'
              ? { label: 'ড্রাফট ভিডিও তৈরি হচ্ছে, তারপর স্টুডিও খুলবে…', ratio: 1, eta: null }
              : null
  const busy = !!job

  return (
    <div className="max-w-[1500px] mx-auto">
      <PageHeader
        title="নতুন ভিডিও বানান"
        subtitle="ছবি, পত্রিকার কাটিং ও ছোট ফুটেজ দিয়ে ভয়েসের সাথে মিলিয়ে সংবাদ ভিডিও। তারপর স্টুডিওতে ফ্রেম, হাইলাইট, বিজ্ঞাপন সবই আগের মতো।"
        actions={
          <Button variant="secondary" onClick={() => navigate('/app/videos')}>
            ভিডিও তালিকা
          </Button>
        }
      />
      {!capability.ok && <Banner kind="error">{capability.reason}</Banner>}
      {error && <Banner kind="error">{error}</Banner>}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_420px] items-start">
        <div className="flex flex-col gap-4 min-w-0">
          <Card className="p-4">
            <label className="block">
              <span className="block text-[12.5px] font-semibold text-neutral-700 mb-1">শিরোনাম</span>
              <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="যেমন: বন্যায় তলিয়ে গেছে তিন উপজেলার ফসল" className={inputClass} data-testid="cv-title" />
            </label>
          </Card>

          {/* parts */}
          <Card className="p-4" data-testid="cv-items">
            <div className="flex items-start justify-between gap-2 flex-wrap mb-3">
              <div>
                <p className="text-[13.5px] font-semibold text-neutral-900">ছবি, পত্রিকার কাটিং ও ফুটেজ</p>
                <p className="text-[11.5px] text-neutral-500">যে ক্রমে দেবেন সেই ক্রমে চলবে। ↑↓ দিয়ে ক্রম বদলান।</p>
              </div>
              <div className="flex gap-1.5 flex-wrap">
                <Button size="sm" onClick={() => fileRef.current?.click()} disabled={busy} data-testid="cv-add-files">
                  <IconUpload className="w-3.5 h-3.5" />
                  কম্পিউটার থেকে
                </Button>
                <Button size="sm" variant="secondary" onClick={() => setPicker('image')} disabled={busy}>
                  <IconPhoto className="w-3.5 h-3.5" />
                  গ্যালারির ছবি
                </Button>
                <Button size="sm" variant="secondary" onClick={() => setPicker('video')} disabled={busy}>
                  <IconVideo className="w-3.5 h-3.5" />
                  গ্যালারির ভিডিও
                </Button>
              </div>
              <input
                ref={fileRef}
                type="file"
                multiple
                accept="image/*,video/*"
                className="hidden"
                data-testid="cv-file"
                onChange={(e) => {
                  void addFiles(e.target.files)
                  e.target.value = ''
                }}
              />
            </div>
            {!items.length && (
              <button type="button" onClick={() => fileRef.current?.click()} className="w-full rounded-xl border-2 border-dashed border-neutral-300 bg-neutral-50 py-10 text-[13px] text-neutral-600">
                এখানে চাপ দিয়ে ছবি ও ভিডিও বেছে নিন (একসাথে অনেকগুলো দেওয়া যায়)
              </button>
            )}
            <ol className="flex flex-col gap-2">
              {items.map((x, i) => (
                <li key={x.key} className="rounded-xl border border-neutral-200 p-2.5 flex gap-3" data-testid="cv-item">
                  <button type="button" className="shrink-0 w-[92px] h-[92px] rounded-lg overflow-hidden bg-neutral-900 relative" onClick={() => previewRef.current?.seek(plan.starts[i] + 0.05)} title="প্রিভিউতে দেখুন">
                    {x.kind === 'image' ? <img src={x.url} alt="" className="w-full h-full object-cover" /> : <video src={x.url} muted className="w-full h-full object-cover" />}
                    <span className="absolute top-1 left-1 w-5 h-5 rounded-full bg-black/70 text-white text-[11px] font-bold flex items-center justify-center">{bnNumber(i + 1)}</span>
                    <span className="absolute bottom-1 right-1 text-[10px] px-1 rounded bg-black/70 text-white">{bnNumber(lengths[i].toFixed(1))} সে.</span>
                  </button>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 mb-1.5">
                      <span className={`text-[11px] px-1.5 py-0.5 rounded font-semibold ${x.kind === 'video' ? 'bg-sky-100 text-sky-800' : x.style === 'clipping' ? 'bg-amber-100 text-amber-900' : 'bg-emerald-100 text-emerald-800'}`}>
                        {x.kind === 'video' ? 'ফুটেজ' : x.style === 'clipping' ? 'পত্রিকার কাটিং' : 'ছবি'}
                      </span>
                      <span className="text-[12px] text-neutral-500 truncate flex-1">{x.name}</span>
                      <button type="button" className="p-1 text-neutral-500 disabled:opacity-30 rotate-180" aria-label="আগে নিন" disabled={i === 0} onClick={() => move(i, -1)}>
                        <IconChevronDown className="w-4 h-4" />
                      </button>
                      <button type="button" className="p-1 text-neutral-500 disabled:opacity-30" aria-label="পরে নিন" disabled={i === items.length - 1} onClick={() => move(i, 1)}>
                        <IconChevronDown className="w-4 h-4" />
                      </button>
                      <button type="button" className="p-1 text-red-500" aria-label="সরান" onClick={() => remove(x.key)}>
                        <IconTrash className="w-4 h-4" />
                      </button>
                    </div>
                    {x.kind === 'image' ? (
                      <div className="flex flex-wrap items-end gap-2.5">
                        <div className="flex rounded-lg border border-neutral-200 overflow-hidden text-[12px]" role="radiogroup">
                          {(['photo', 'clipping'] as const).map((st) => (
                            <button key={st} type="button" role="radio" aria-checked={x.style === st} onClick={() => update(x.key, { style: st })} className={`px-2 py-1.5 ${x.style === st ? 'bg-brand-600 text-white' : 'text-neutral-600'}`} data-testid={`cv-style-${st}`}>
                              {st === 'photo' ? 'ছবি' : 'পত্রিকার কাটিং'}
                            </button>
                          ))}
                        </div>
                        <label className="block">
                          <span className="block text-[11px] text-neutral-500 mb-0.5">অ্যানিমেশন</span>
                          <select value={x.motion} onChange={(e) => update(x.key, { motion: e.target.value as StillMotion })} className="rounded-lg border border-neutral-200 px-2 py-1.5 text-[12.5px] bg-white" data-testid="cv-motion">
                            {STILL_MOTIONS.map((m) => (
                              <option key={m.id} value={m.id}>
                                {m.name}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="block">
                          <span className="block text-[11px] text-neutral-500 mb-0.5">কত সেকেন্ড</span>
                          <input
                            type="number"
                            min={MIN_IMG}
                            max={60}
                            step={0.5}
                            disabled={fit && withVoice}
                            value={fit && withVoice ? Number(lengths[i].toFixed(1)) : x.dur}
                            onChange={(e) => update(x.key, { dur: Math.min(60, Math.max(MIN_IMG, Number(e.target.value) || 4)) })}
                            className="w-[76px] rounded-lg border border-neutral-200 px-2 py-1.5 text-[12.5px] disabled:bg-neutral-50 disabled:text-neutral-500"
                          />
                        </label>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-end gap-2.5">
                        <label className="block">
                          <span className="block text-[11px] text-neutral-500 mb-0.5">শুরু (সে.)</span>
                          <input type="number" min={0} step={0.5} value={x.trimStart} onChange={(e) => update(x.key, { trimStart: Math.max(0, Math.min(x.full - 0.5, Number(e.target.value) || 0)) })} className="w-[76px] rounded-lg border border-neutral-200 px-2 py-1.5 text-[12.5px]" />
                        </label>
                        <label className="block">
                          <span className="block text-[11px] text-neutral-500 mb-0.5">শেষ (সে.)</span>
                          <input
                            type="number"
                            min={0}
                            step={0.5}
                            value={Number((x.trimEnd ?? x.full).toFixed(1))}
                            onChange={(e) => {
                              const v = Number(e.target.value) || x.full
                              update(x.key, { trimEnd: v >= x.full - 0.05 ? null : Math.max(x.trimStart + 0.5, v) })
                            }}
                            className="w-[76px] rounded-lg border border-neutral-200 px-2 py-1.5 text-[12.5px]"
                          />
                        </label>
                        <label className="flex items-center gap-1.5 text-[12px] text-neutral-700 pb-1.5">
                          <input type="checkbox" checked={x.sound} onChange={(e) => update(x.key, { sound: e.target.checked })} className="accent-[#b91c1c]" />
                          নিজের শব্দ
                        </label>
                        <span className="text-[11px] text-neutral-400 pb-2">পুরো {bnClock(x.full)}</span>
                      </div>
                    )}
                  </div>
                </li>
              ))}
            </ol>
            {items.length > 1 && (
              <div className="mt-3 pt-3 border-t border-neutral-100">
                <p className="text-[12px] font-semibold text-neutral-700 mb-1.5">অংশগুলোর জোড়া</p>
                <div className="flex flex-wrap gap-1.5" role="radiogroup" data-testid="cv-join">
                  {([{ id: 'mix', label: 'মিশ্র (প্রতিবার আলাদা)' }, ...TRANSITIONS] as { id: TransitionKind | 'mix'; label: string }[]).map((t) => (
                    <button key={t.id} type="button" role="radio" aria-checked={mode === t.id} onClick={() => setMode(t.id)} className={`rounded-lg border px-2 py-1 text-[11.5px] font-medium ${mode === t.id ? 'border-brand-500 bg-brand-50 text-brand-700' : 'border-neutral-200 text-neutral-600'}`}>
                      {t.label}
                    </button>
                  ))}
                </div>
                {mode !== 'cut' && (
                  <label className="block mt-2 text-[12px] text-neutral-600">
                    জোড়ার সময়: {bnNumber(tdur.toFixed(1))} সে.
                    <input type="range" min={0.3} max={1.5} step={0.1} value={tdur} onChange={(e) => setTdur(Number(e.target.value))} className="w-full accent-[#b91c1c]" />
                  </label>
                )}
              </div>
            )}
          </Card>

          {/* voice */}
          <Card className="p-4" data-testid="cv-voice">
            <p className="text-[13.5px] font-semibold text-neutral-900 mb-0.5">ভয়েস (সংবাদ পাঠ)</p>
            <p className="text-[11.5px] text-neutral-500 mb-3">এখানেই রেকর্ড করুন, অথবা রেকর্ড করা ফাইল দিন। ছবিগুলো নিজে থেকে ভয়েসের দৈর্ঘ্যে ভাগ হয়ে যাবে।</p>
            <div className="flex gap-2 flex-wrap items-center">
              {rec ? (
                <Button variant="destructive" onClick={stopRec} data-testid="cv-rec-stop">
                  <span className="w-2.5 h-2.5 rounded-full bg-white animate-pulse" />
                  থামান ({bnClock(recNow)})
                </Button>
              ) : (
                <Button onClick={startRec} disabled={busy} data-testid="cv-rec">
                  <IconMicrophone className="w-4 h-4" />
                  {voice ? 'আবার রেকর্ড করুন' : 'রেকর্ড করুন'}
                </Button>
              )}
              <Button variant="secondary" onClick={() => voiceFileRef.current?.click()} disabled={busy || !!rec}>
                <IconUpload className="w-4 h-4" />
                ফাইল দিন
              </Button>
              <input
                ref={voiceFileRef}
                type="file"
                accept="audio/*,video/webm,.m4a,.mp3,.wav,.ogg,.webm"
                className="hidden"
                data-testid="cv-voice-file"
                onChange={(e) => {
                  const f = e.target.files?.[0]
                  if (f) void setVoiceBlob(f, f.name)
                  e.target.value = ''
                }}
              />
              {voice && (
                <span className="flex items-center gap-2 text-[12.5px] text-neutral-700" data-testid="cv-voice-info">
                  {voice.name} · {voice.len > 0 ? bnClock(voice.len, true) : 'দৈর্ঘ্য অজানা'}
                  <button
                    type="button"
                    className="text-red-500"
                    aria-label="ভয়েস সরান"
                    onClick={() => {
                      URL.revokeObjectURL(voice.url)
                      setVoice(null)
                    }}
                  >
                    <IconTrash className="w-4 h-4" />
                  </button>
                </span>
              )}
            </div>
            {voice && (
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                <label className="block text-[12px] text-neutral-600">
                  ভয়েসের জোর: {bnNumber(Math.round(voiceVol * 100))}%
                  <input type="range" min={0.3} max={2} step={0.05} value={voiceVol} onChange={(e) => setVoiceVol(Number(e.target.value))} className="w-full accent-[#b91c1c]" />
                </label>
                <label className="block text-[12px] text-neutral-600">
                  ভয়েসের নিচে ফুটেজের শব্দ: {bnNumber(Math.round(footVol * 100))}%
                  <input type="range" min={0} max={1} step={0.05} value={footVol} onChange={(e) => setFootVol(Number(e.target.value))} className="w-full accent-[#b91c1c]" />
                </label>
                <label className="flex items-center gap-2 text-[12.5px] text-neutral-800 sm:col-span-2">
                  <input type="checkbox" checked={fit} onChange={(e) => setFit(e.target.checked)} className="accent-[#b91c1c]" data-testid="cv-fit" />
                  ছবিগুলোর সময় ভয়েসের দৈর্ঘ্যে মিলিয়ে নিন
                </label>
              </div>
            )}
            {voiceTooLong && (
              <p className="mt-2 text-[12px] text-amber-800 bg-amber-50 rounded-lg px-2.5 py-1.5">
                ভয়েস ({bnClock(voice!.len)}) ভিডিওর ({bnClock(plan.total)}) চেয়ে লম্বা। শেষের অংশ কেটে যাবে, তাই আরও ছবি বা ফুটেজ দিন{items.some((x) => x.kind === 'image') ? ', অথবা “ভয়েসের দৈর্ঘ্যে মিলিয়ে নিন” চালু করুন' : ''}।
              </p>
            )}
          </Card>
        </div>

        {/* preview + make */}
        <div className="lg:sticky lg:top-3 flex flex-col gap-3">
          <Card className="p-3">
            <div className="flex gap-1.5 flex-wrap mb-2" role="radiogroup" data-testid="cv-format">
              {FORMATS.map((f) => (
                <button key={f.id} type="button" role="radio" aria-checked={format === f.id} onClick={() => setFormat(f.id)} className={`rounded-lg border px-2 py-1 text-[11.5px] font-medium ${format === f.id ? 'border-brand-500 bg-brand-50 text-brand-700' : 'border-neutral-200 text-neutral-600'}`}>
                  {f.name}
                </button>
              ))}
            </div>
            <div className="bg-neutral-900 rounded-lg flex items-center justify-center overflow-hidden" style={{ aspectRatio: '1 / 1' }}>
              <canvas ref={canvasRef} className="max-w-full max-h-full" style={{ aspectRatio: `${fmt.W} / ${fmt.H}`, height: fmt.H >= fmt.W ? '100%' : 'auto', width: fmt.W > fmt.H ? '100%' : 'auto' }} data-testid="cv-canvas" />
            </div>
            <div className="flex items-center gap-2 mt-2">
              <button type="button" onClick={() => previewRef.current?.toggle()} disabled={!items.length} className="w-9 h-9 rounded-full bg-brand-600 text-white flex items-center justify-center disabled:opacity-40" aria-label={playing ? 'থামান' : 'চালান'} data-testid="cv-play">
                {playing ? <IconPlayerPause className="w-4 h-4" /> : <IconPlayerPlay className="w-4 h-4" />}
              </button>
              <input type="range" min={0} max={Math.max(0.1, plan.total)} step={0.05} value={Math.min(time, plan.total)} onChange={(e) => previewRef.current?.seek(Number(e.target.value))} className="flex-1 accent-[#b91c1c]" aria-label="সময়" />
              <span className="text-[11.5px] tabular-nums text-neutral-600 w-[84px] text-right" data-testid="cv-time">
                {bnClock(time)} / {bnClock(plan.total)}
              </span>
            </div>
          </Card>
          <Card className="p-3">
            <p className="text-[12px] text-neutral-600 mb-2">
              {items.length ? `${bnNumber(items.length)}টি অংশ · মোট ${bnDuration(plan.total) || bnClock(plan.total)} · ${fmt.W}×${fmt.H}` : 'অংশ যোগ করলে এখানে মোট দৈর্ঘ্য দেখাবে।'}
              {maxBytes ? ` · সার্ভারের সীমা ${bnFileSize(maxBytes)}` : ''}
            </p>
            <label className="flex items-center gap-2 text-[12.5px] text-neutral-700 mb-2">
              <input type="checkbox" checked={keepCopy} onChange={(e) => setKeepCopy(e.target.checked)} className="accent-[#b91c1c]" />
              তৈরি ভিডিওটি কম্পিউটারেও রাখুন (আসল কপি)
            </label>
            {progress ? (
              <div data-testid="cv-progress">
                <div className="flex justify-between text-[12px] text-neutral-700 mb-1">
                  <span>{progress.label}</span>
                  <span className="tabular-nums">
                    {bnNumber(Math.round(progress.ratio * 100))}%{progress.eta ? ` · আর ${bnClock(progress.eta)}` : ''}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-neutral-100 overflow-hidden">
                  <div className="h-full bg-brand-600 transition-[width]" style={{ width: `${Math.round(progress.ratio * 100)}%` }} />
                </div>
                {job?.stage !== 'fetch' && (
                  <button type="button" onClick={cancel} className="mt-2 text-[12px] text-neutral-500 underline">
                    বাতিল
                  </button>
                )}
              </div>
            ) : (
              <Button className="w-full" onClick={make} disabled={!items.length || !capability.ok || !!rec} data-testid="cv-make">
                <IconWand className="w-4 h-4" />
                ভিডিও বানিয়ে স্টুডিওতে খুলুন
              </Button>
            )}
            <p className="text-[11px] text-neutral-400 mt-2 leading-snug">
              <IconMovie className="w-3.5 h-3.5 inline -mt-0.5" /> স্টুডিওতে পাবেন: ফ্রেম ও শিরোনাম, শুরুতে হাইলাইট, গালি ঢাকা, বিজ্ঞাপন, মিউজিক, সাবটাইটেল, থাম্বনেইল।
            </p>
          </Card>
        </div>
      </div>

      {picker === 'image' && (
        <MediaGallery
          title="ছবি বা পত্রিকার কাটিং বেছে নিন"
          upload
          onClose={() => setPicker(null)}
          onSelect={(img: LibraryImage) => {
            setPicker(null)
            void fromGallery(img.id, img.title || `image-${img.id}`, 'image')
          }}
        />
      )}
      {picker === 'video' && (
        <VideoLibraryPicker
          title="ফুটেজ বেছে নিন"
          adsFirst={false}
          onClose={() => setPicker(null)}
          onSelect={(v: LibraryVideo) => {
            setPicker(null)
            void fromGallery(v.id, v.title || `video-${v.id}`, 'video')
          }}
        />
      )}
    </div>
  )
}
