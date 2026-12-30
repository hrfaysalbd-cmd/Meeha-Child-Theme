/**
 * r77 (Hafiz) — "সোশ্যালে দিন": pick the card's design, adjust the words, tick the pages, one press.
 * The link goes as the first comment (or in the text, or not at all).
 *
 * news    opens with a news post: the card is drawn here, last-used design first.
 * ready   opens with finished pictures from the photocard or carousel studio.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { PhotocardApi, describeError, type CardSource, type PhotocardKit } from '../../lib/api'
import { bootCards } from '../../lib/photocard/boot'
import type { MeehaCardsApi } from '../../lib/photocard/cards'
import { LINK_LABEL, SocialApi, drawNewsCard, inMotion, lastLook, localInput, newBatch, recentDesigns, rememberLook, toJpg, type CardLook, type CardPhotoPos, type LinkMode, type SoPost, type SoState } from '../../lib/social'
import { IconShare, IconX } from '../Icon'
import DesignGrid, { Thumb, type DesignRow } from '../photocard/DesignGrid'
import { Banner, Button, Spinner, bnNumber, inputClass } from '../ui'
import { AccountPicks, PostLine } from './bits'

export interface ReadyPictures {
  kind: 'card' | 'carousel'
  title: string
  caption: string
  link?: string
  postId?: number
  /** Drawn only when really posting. */
  make: () => Promise<Blob[]>
  thumbs: string[]
}

type Props = { onClose: () => void } & ({ postId: number; auto?: boolean; ready?: undefined } | { ready: ReadyPictures; postId?: undefined; auto?: undefined })

const TONES: [string, string, string][] = [
  ['royal', 'রয়্যাল নীল', '#1546B8'],
  ['navy', 'গভীর নেভি', '#0D2C6E'],
  ['sky', 'আকাশি', '#0098F5'],
  ['teal', 'টিল', '#0A6C8C'],
  ['#0B7A4B', 'সবুজ', '#0B7A4B'],
  ['red', 'লাল', '#C4161C'],
  ['#8A1538', 'মেরুন', '#8A1538'],
  ['indigo', 'বেগুনি', '#5230CF'],
  ['#1F2937', 'কালচে', '#1F2937'],
]
const HIS: [string, string, string][] = [
  ['#FFC20E', 'হলুদ', '#FFC20E'],
  ['#FF8A3D', 'কমলা', '#FF8A3D'],
  ['#7CE0A3', 'সবুজ', '#7CE0A3'],
  ['#7CC8FF', 'আকাশি', '#7CC8FF'],
  ['#FF8FA3', 'গোলাপি', '#FF8FA3'],
]

function Swatches({ label, value, items, onChange, testid }: { label: string; value: string; items: [string, string, string][]; onChange: (v: string) => void; testid: string }) {
  const own = value.startsWith('#') && !items.some((i) => i[0] === value)
  const ring = (on: boolean) => `w-9 h-9 rounded-full border-2 border-white ${on ? 'ring-2 ring-neutral-900' : 'ring-1 ring-neutral-300'}`
  return (
    <div className="mb-3">
      <p className="text-[12.5px] text-neutral-700 mb-1.5">{label}</p>
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label={label}>
        <button type="button" aria-pressed={!value} onClick={() => onChange('')} data-testid={`${testid}-own`} className={`h-9 rounded-lg border px-2.5 text-[12.5px] font-medium ${!value ? 'border-brand-600 bg-brand-50 text-brand-800' : 'border-neutral-200 bg-white text-neutral-700'}`}>
          নকশার নিজের
        </button>
        {items.map(([id, name, c]) => (
          <button key={id} type="button" aria-pressed={value === id} aria-label={name} title={name} data-testid={testid} onClick={() => onChange(id)} className={ring(value === id)} style={{ background: c }} />
        ))}
        <label title="নিজের রঙ" className={`relative inline-flex items-center h-9 rounded-lg border px-2.5 text-[12.5px] font-medium cursor-pointer focus-within:ring-2 focus-within:ring-brand-600 ${own ? 'border-brand-600 bg-brand-50 text-brand-800' : 'border-neutral-200 bg-white text-neutral-700'}`}>
          {own && <span className="w-4 h-4 rounded-full mr-1.5 border border-neutral-300" style={{ background: value }} />}
          নিজের রঙ
          <input type="color" value={own ? value : '#0B7A4B'} onChange={(e) => onChange(e.target.value)} data-testid={`${testid}-pick`} aria-label={`${label}: নিজের রঙ`} className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" />
        </label>
      </div>
    </div>
  )
}

const range = 'w-full h-8 accent-brand-600'

function Step({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className="mb-5">
      <h3 className="text-[13.5px] font-semibold text-neutral-900 mb-2">
        {title} {note && <span className="font-normal text-[12px] text-neutral-500">{note}</span>}
      </h3>
      {children}
    </section>
  )
}

function Chips<T extends string>({ value, items, onChange, label }: { value: T; items: { id: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={label}>
      {items.map((i) => (
        <button key={i.id} type="button" role="radio" aria-checked={value === i.id} data-testid={`so-chip-${i.id}`} onClick={() => onChange(i.id)} className={`min-h-[38px] rounded-lg border px-3 text-[13px] font-medium ${value === i.id ? 'border-brand-600 bg-brand-50 text-brand-800' : 'border-neutral-200 bg-white text-neutral-700'}`}>
          {i.label}
        </button>
      ))}
    </div>
  )
}

export default function ShareSheet(props: Props) {
  const { onClose, ready, auto } = props
  const postId = props.postId ?? ready?.postId ?? 0
  const [state, setState] = useState<SoState | null>(null)
  const [src, setSrc] = useState<CardSource | null>(null)
  const [mc, setMc] = useState<MeehaCardsApi | null>(null)
  const [kit, setKit] = useState<PhotocardKit | null>(null)
  const [loadErr, setLoadErr] = useState('')
  const [before, setBefore] = useState<SoPost[]>([])

  const [picked, setPicked] = useState<number[]>([])
  const [caption, setCaption] = useState(ready?.caption || '')
  const [igOwn, setIgOwn] = useState(false)
  const [igCaption, setIgCaption] = useState('')
  const [mode, setMode] = useState<LinkMode>('comment')
  const [comment, setComment] = useState('')
  const [later, setLater] = useState(false)
  const [at, setAt] = useState(() => localInput(new Date(Date.now() + 3600_000)))

  const [words, setWords] = useState('')
  const [look, setLook] = useState<CardLook>(() => lastLook(''))
  const [imgAt, setImgAt] = useState(0)
  const [pos, setPos] = useState<CardPhotoPos>({ x: 50, y: 40, zoom: 1 })
  const [allDesigns, setAllDesigns] = useState(false)
  const [adjust, setAdjust] = useState(false)
  const [preview, setPreview] = useState('')
  const [drawErr, setDrawErr] = useState('')

  const [busy, setBusy] = useState('')
  const [err, setErr] = useState('')
  const [sent, setSent] = useState<SoPost[] | null>(null)
  /** One press = one batch: a second press after a lost connection cannot post twice. */
  const batch = useRef(newBatch())
  const uploaded = useRef<{ key: string; ids: number[] } | null>(null)
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])

  // ---------------------------------------------------------------- load
  const closeRef = useRef(onClose)
  useEffect(() => {
    closeRef.current = onClose
  }, [onClose])
  useEffect(() => {
    let live = true
    void (async () => {
      try {
        const st = await SocialApi.state()
        if (!live) return
        if (auto && (!st.settings.ask || !st.accounts.length)) {
          closeRef.current()
          return
        }
        setPicked(st.accounts.filter((a) => a.picked && a.status !== 'expired').map((a) => a.id))
        setMode(st.settings.link_mode)
        setComment(st.settings.comment_text)
        setState(st)
        if (!st.accounts.length) return
        if (postId) void SocialApi.posts('all', 1, postId).then((r) => live && setBefore(r.items.filter((p) => p.status === 'posted' || p.status === 'queued'))).catch(() => undefined)
        if (ready) return
        const [s, k, m] = await Promise.all([PhotocardApi.source(postId), PhotocardApi.kit(), bootCards()])
        if (!live) return
        const f = s.images[0]?.focus
        setPos(f ? { x: f.x, y: f.y, zoom: f.zoom || 1 } : { x: 50, y: 40, zoom: 1 })
        setWords(s.title)
        setCaption(s.caption || [s.title, (s.hashtags || []).join(' ')].filter(Boolean).join('\n\n'))
        const presets = m.templates.news.presets
        const def = kitDefault(k, presets)
        setLook((l) => (presets[l.preset] ? l : { ...l, preset: def }))
        setKit(k)
        setMc(m)
        setSrc(s)
      } catch (e) {
        if (live) setLoadErr(describeError(e).message)
      }
    })()
    return () => {
      live = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [postId])

  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && !busy && onClose()
    document.addEventListener('keydown', k)
    const was = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', k)
      document.body.style.overflow = was
    }
  }, [busy, onClose])

  // ---------------------------------------------------------------- card
  const img = src?.images[imgAt] || null
  const rows = useMemo<DesignRow[]>(() => {
    if (!mc || !src) return []
    const fresh = mc.newDesigns?.news || []
    return Object.entries(mc.templates.news.presets)
      .filter(([id]) => (mc.collageNeed ? mc.collageNeed('news', id) : 0) <= Math.max(1, src.images.length))
      .map(([id, label]) => ({ key: id, label, isNew: fresh.includes(id), group: mc.groupOf?.('news', id) }))
  }, [mc, src])
  const quick = useMemo(() => {
    // the one opened with stays first; choosing another does not shuffle the row
    const first = [...recentDesigns(), lastLook('').preset, kit && mc ? kitDefault(kit, mc.templates.news.presets) : '']
    const keys = [...new Set([...first, ...rows.map((r) => r.key)])].filter((k) => rows.some((r) => r.key === k)).slice(0, 10)
    return keys.map((k) => rows.find((r) => r.key === k)!)
  }, [rows, kit, mc])
  const draw = useCallback(
    (preset?: string) => (mc && kit && src ? drawNewsCard(mc, kit, src, words, img, pos, look, preset || look.preset) : Promise.resolve(null)),
    [mc, kit, src, words, img, pos, look],
  )
  const withCard = !ready && mode !== 'preview'
  const seq = useRef(0)
  useEffect(() => {
    if (!src || !withCard) return
    const mine = ++seq.current
    const t = setTimeout(() => {
      draw()
        .then((c) => {
          if (c && mine === seq.current) {
            setPreview(c.toDataURL('image/jpeg', 0.85))
            setDrawErr('')
          }
        })
        .catch((e) => mine === seq.current && setDrawErr(e instanceof Error ? e.message : 'কার্ড আঁকা যায়নি।'))
    }, 180)
    return () => clearTimeout(t)
  }, [draw, src, withCard])
  // the full list opens below the words: bring it into view
  const gridRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (allDesigns) gridRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' })
  }, [allDesigns])
  const thumbVersion = JSON.stringify([words, imgAt, Math.round(pos.x / 5), Math.round(pos.y / 5), pos.zoom, look.size, look.titleScale, look.tone, look.hi])

  const size = (d: number) => setLook((l) => ({ ...l, titleScale: Math.round(Math.max(0.6, Math.min(1.5, l.titleScale + d)) * 100) / 100 }))
  const sizeBtn = 'h-9 w-10 shrink-0 rounded-lg border border-neutral-200 bg-white text-[12.5px] font-semibold text-neutral-700 disabled:opacity-40'

  function markWord() {
    const el = document.getElementById('so-words') as HTMLTextAreaElement | null
    if (!el || el.selectionStart === el.selectionEnd) {
      setErr('আগে শিরোনামের যে শব্দ রঙিন করবেন সেটি বাছুন।')
      return
    }
    setErr('')
    const [a, b] = [el.selectionStart, el.selectionEnd]
    const sel = words.slice(a, b)
    setWords(words.slice(0, a) + (sel.includes('**') ? sel.replace(/\*\*/g, '') : `**${sel.trim()}**${/\s$/.test(sel) ? ' ' : ''}`) + words.slice(b))
  }

  // ---------------------------------------------------------------- send
  const accounts = state?.accounts || []
  const blocked = (a: { platform: string }) => (a.platform === 'instagram' && mode === 'preview' ? 'ইনস্টাগ্রামে ছবি ছাড়া পোস্ট হয় না' : '')
  const chosen = accounts.filter((a) => picked.includes(a.id) && !blocked(a) && a.status !== 'expired')
  const ig = chosen.filter((a) => a.platform === 'instagram')
  const hasLink = !!postId || !!ready?.link
  const again = before.filter((b) => chosen.some((a) => a.id === b.account_id))

  async function send() {
    setErr('')
    if (!chosen.length) return setErr('অন্তত একটি পেজ বা অ্যাকাউন্ট বাছুন।')
    if (later && !(Date.parse(at) > Date.now())) return setErr('সামনের একটি সময় দিন।')
    setBusy('কার্ড তৈরি হচ্ছে…')
    try {
      let ids: number[] = []
      if (mode !== 'preview' || ready) {
        const key = ready ? 'ready' : JSON.stringify([words, look, imgAt, pos])
        if (uploaded.current?.key !== key) {
          const c = ready ? null : await draw()
          const blobs = ready ? await ready.make() : [await toJpg(c!)]
          const made: number[] = []
          for (let i = 0; i < blobs.length; i++) {
            if (alive.current) setBusy(blobs.length > 1 ? `ছবি যাচ্ছে ${bnNumber(i + 1)}/${bnNumber(blobs.length)}…` : 'ছবি যাচ্ছে…')
            const title = (ready?.title || words).replace(/\*\*/g, '').slice(0, 170)
            const m = await PhotocardApi.save(blobs[i], `social-${postId || 'card'}-${Date.now()}-${i + 1}.jpg`, { type: 'social', title: `সোশ্যাল — ${title}`, alt: title, post_id: postId || undefined })
            made.push(m.id)
          }
          uploaded.current = { key, ids: made }
        }
        ids = uploaded.current!.ids
      }
      if (alive.current) setBusy(later ? 'সময় ঠিক করা হচ্ছে…' : 'পোস্ট হচ্ছে…')
      const r = await SocialApi.create({
        batch: batch.current,
        accounts: chosen.map((a) => a.id),
        kind: ready?.kind || 'news',
        post_id: postId || undefined,
        title: (ready?.title || src?.title || '').replace(/\*\*/g, ''),
        caption,
        captions: igOwn ? Object.fromEntries(ig.map((a) => [a.id, igCaption])) : undefined,
        images: ids,
        link: ready?.link,
        link_mode: hasLink ? mode : 'none',
        comment_text: comment,
        at: later ? new Date(at).toISOString() : undefined,
      })
      if (withCard) rememberLook(look)
      if (alive.current) setSent(r.items)
      if (!later) {
        // the server works through the pages; ask until each has its answer
        for (let i = 0; i < 8; i++) {
          const x = await SocialApi.run(batch.current)
          if (!alive.current) return
          setSent(x.items)
          if (!x.items.some(inMotion)) break
          await new Promise((ok) => setTimeout(ok, 2500))
        }
      }
    } catch (e) {
      if (alive.current) setErr(describeError(e).message + ' আবার চাপলে দুবার পোস্ট হবে না।')
    } finally {
      if (alive.current) setBusy('')
    }
  }

  if (auto && !state && !loadErr) return null
  const scheduledNews = src?.status === 'future'
  const allDone = !!sent && !busy

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 sm:px-4" onClick={() => !busy && onClose()}>
      <div role="dialog" aria-modal="true" aria-label="সোশ্যালে দিন" data-testid="so-sheet" onClick={(e) => e.stopPropagation()} className="bg-white w-full sm:max-w-3xl max-h-[94dvh] flex flex-col rounded-t-2xl sm:rounded-2xl shadow-xl min-w-0 overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3 border-b border-neutral-100">
          <h2 className="text-[15.5px] font-semibold text-neutral-900">সোশ্যালে দিন</h2>
          <button type="button" onClick={onClose} disabled={!!busy} aria-label="বন্ধ করুন" className="w-10 h-10 -mr-2 rounded-full text-neutral-500 hover:bg-neutral-100 flex items-center justify-center disabled:opacity-40">
            <IconX className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto overscroll-contain px-4 sm:px-5 py-4 flex-1 min-h-0">
          {loadErr ? (
            <Banner kind="error">{loadErr}</Banner>
          ) : !state || (state.accounts.length > 0 && !ready && !src) ? (
            <Spinner />
          ) : !state.accounts.length ? (
            <div className="py-6 text-center">
              <p className="text-[14px] text-neutral-700 mb-3">এখনো কোনো ফেসবুক পেজ বা ইনস্টাগ্রাম যোগ করা হয়নি।</p>
              {state.boss ? (
                <Link to="/app/social?tab=accounts" onClick={onClose} className="inline-flex items-center min-h-[42px] rounded-lg bg-brand-600 px-4 text-[13.5px] font-semibold text-white">
                  পেজ যোগ করুন
                </Link>
              ) : (
                <p className="text-[13px] text-neutral-500">পাবলিশার “সোশ্যাল” পাতা থেকে যোগ করতে পারবেন।</p>
              )}
            </div>
          ) : sent ? (
            <div data-testid="so-result">
              <p className="text-[14.5px] font-semibold text-neutral-900 mb-3" role="status">
                {busy ? 'পোস্ট হচ্ছে, একটু অপেক্ষা করুন…' : later || scheduledNews ? 'সময় ঠিক করা হয়েছে। নির্ধারিত সময়ে নিজে থেকে যাবে।' : sent.every((p) => p.status === 'posted' && p.comment_status !== 'failed') ? 'সব জায়গায় পোস্ট হয়েছে।' : 'ফলাফল'}
              </p>
              <ul className="space-y-3">
                {sent.map((p) => (
                  <li key={p.id} className="rounded-xl border border-neutral-200 p-3">
                    <PostLine p={p} onChange={(n) => setSent((s) => s && s.map((x) => (x.id === n.id ? n : x)))} />
                  </li>
                ))}
              </ul>
              {allDone && sent.some((p) => p.status === 'queued') && <p className="text-[12.5px] text-neutral-600 mt-3">এই পাতা বন্ধ করলেও বাকিগুলো সার্ভার থেকে যাবে। “সোশ্যাল” পাতার সারিতে দেখা যাবে।</p>}
              {err && <div className="mt-3"><Banner kind="error">{err}</Banner></div>}
            </div>
          ) : (
            <>
              {again.length > 0 && <Banner kind="info">এই খবর আগেই {[...new Set(again.map((a) => a.account))].join(', ')} এ {again.some((a) => a.status === 'posted') ? 'দেওয়া হয়েছে' : 'সারিতে আছে'}। আবার দিলে নতুন পোস্ট হবে।</Banner>}
              {scheduledNews && <Banner kind="info">খবরটির প্রকাশের সময় এখনো আসেনি। খবর প্রকাশ হওয়ার পর পোস্ট যাবে।</Banner>}

              {!ready && withCard && (
                <div className="sm:grid sm:grid-cols-[minmax(0,260px)_minmax(0,1fr)] gap-x-5">
                  {/* stays in view while the words and colours below it change */}
                  <div className="sticky -top-4 z-10 -mx-4 px-4 py-3 mb-3 bg-white border-b border-neutral-100 sm:self-start sm:top-0 sm:mx-0 sm:p-0 sm:mb-4 sm:border-0">
                    <div className="mx-auto max-w-[156px] sm:max-w-none rounded-xl overflow-hidden border border-neutral-200 bg-neutral-100" style={{ aspectRatio: look.size === '1080x1080' ? '1' : '4 / 5' }}>
                      {preview && <img src={preview} alt="কার্ডের প্রিভিউ" className="w-full h-full object-contain" data-testid="so-preview" />}
                    </div>
                    {drawErr && <p className="text-[12px] text-red-600 mt-1">{drawErr}</p>}
                  </div>
                  <div className="min-w-0">
                    <Step title="নকশা" note="আগের বার যেটি ব্যবহার হয়েছে সেটি আগে থাকে">
                      <div className="flex gap-2 overflow-x-auto pb-2 -mx-1 px-1" role="radiogroup" aria-label="নকশা">
                        {quick.map((r) => (
                          <button key={r.key} type="button" role="radio" aria-checked={r.key === look.preset} title={r.label} data-testid="so-design" onClick={() => setLook({ ...look, preset: r.key })} className={`shrink-0 w-[76px] rounded-lg overflow-hidden border-2 bg-white ${r.key === look.preset ? 'border-brand-600' : 'border-neutral-200'}`}>
                            <Thumb rowKey={r.key} version={thumbVersion} draw={draw} ratio={look.size === '1080x1080' ? 1 : 1.25} />
                            <span className="block px-1 py-1 text-[11px] text-neutral-700 truncate">{r.label}</span>
                          </button>
                        ))}
                      </div>
                      <button type="button" onClick={() => setAllDesigns((o) => !o)} aria-expanded={allDesigns} className="min-h-[36px] text-[13px] font-semibold text-brand-700">
                        {allDesigns ? 'তালিকা গুটিয়ে নিন' : `সব নকশা দেখুন (${bnNumber(rows.length)}টি)`}
                      </button>
                    </Step>
                    <Step title="কার্ডের শিরোনাম">
                      <textarea id="so-words" value={words} onChange={(e) => setWords(e.target.value)} rows={3} className={`${inputClass} !text-[16px] sm:!text-[14px]`} aria-label="কার্ডের শিরোনাম" />
                      <div className="flex flex-wrap items-center gap-2 mt-2">
                        <Button size="sm" variant="secondary" className="min-h-[36px]" onClick={markWord}>বাছাই শব্দ রঙিন করুন</Button>
                        <Button size="sm" variant="secondary" className="min-h-[36px]" onClick={() => setAdjust((o) => !o)} data-testid="so-adjust">
                          {adjust ? 'ছবি ও কার্ডের মাপ গুটান' : 'ছবি ও কার্ডের মাপ'}
                        </Button>
                      </div>
                      <div className="flex items-center gap-2 mt-3" role="group" aria-label="শিরোনামের মাপ">
                        <span className="text-[12.5px] text-neutral-700 shrink-0">মাপ</span>
                        <button type="button" onClick={() => size(-0.05)} disabled={look.titleScale <= 0.6} aria-label="শিরোনাম ছোট করুন" data-testid="so-small" className={sizeBtn}>অ−</button>
                        <input type="range" min={0.6} max={1.5} step={0.05} value={look.titleScale} onChange={(e) => setLook({ ...look, titleScale: Number(e.target.value) })} aria-label="শিরোনামের মাপ" className={`${range} flex-1 min-w-0`} />
                        <button type="button" onClick={() => size(0.05)} disabled={look.titleScale >= 1.5} aria-label="শিরোনাম বড় করুন" data-testid="so-big" className={`${sizeBtn} !text-[16px]`}>অ+</button>
                        <button type="button" onClick={() => setLook({ ...look, titleScale: 1 })} title="স্বাভাবিক মাপে ফেরান" data-testid="so-scale" className="h-9 w-12 shrink-0 text-[12.5px] text-neutral-600 tabular-nums">{bnNumber(Math.round(look.titleScale * 100))}%</button>
                      </div>
                    </Step>
                    <Step title="রঙ">
                      {!mc?.canTone || mc.canTone(look.preset) ? (
                        <Swatches label="কার্ডের রঙ" value={look.tone} items={TONES} onChange={(v) => setLook((l) => ({ ...l, tone: v }))} testid="so-tone" />
                      ) : (
                        <p className="text-[12.5px] text-neutral-600 mb-3" data-testid="so-tone-fixed">এই নকশার ফ্রেমের রঙ বাঁধা, তাই কার্ডের রঙ বদলায় না। রঙ বদলাতে অন্য নকশা বাছুন।</p>
                      )}
                      {words.includes('**') ? (
                        <Swatches label="রঙিন শব্দের রঙ" value={look.hi} items={HIS} onChange={(v) => setLook((l) => ({ ...l, hi: v }))} testid="so-hi" />
                      ) : (
                        <p className="text-[12px] text-neutral-500">শিরোনামের কোনো শব্দ রঙিন করলে তার রঙও এখানে বদলানো যাবে।</p>
                      )}
                    </Step>
                  </div>
                  {adjust && (
                    <div className="sm:col-span-2 rounded-xl bg-neutral-50 border border-neutral-200 p-3 mb-5 grid sm:grid-cols-2 gap-x-5 gap-y-2" data-testid="so-adjust-box">
                      <div className="text-[12.5px] text-neutral-700">কার্ডের মাপ
                        <Chips label="কার্ডের মাপ" value={look.size} onChange={(v) => setLook({ ...look, size: v })} items={[{ id: '1080x1350', label: 'লম্বা ৪:৫' }, { id: '1080x1080', label: 'বর্গ ১:১' }]} />
                      </div>
                      {src!.images.length > 1 && (
                        <div className="sm:col-span-2">
                          <p className="text-[12.5px] text-neutral-700 mb-1">ছবি</p>
                          <div className="flex gap-2 overflow-x-auto pb-1">
                            {src!.images.map((i, n) => (
                              <button key={n} type="button" aria-pressed={n === imgAt} aria-label={`ছবি ${bnNumber(n + 1)}`} onClick={() => { setImgAt(n); setPos(i.focus ? { x: i.focus.x, y: i.focus.y, zoom: i.focus.zoom || 1 } : { x: 50, y: 40, zoom: 1 }) }} className={`shrink-0 w-16 h-16 rounded-lg overflow-hidden border-2 ${n === imgAt ? 'border-brand-600' : 'border-neutral-200'}`}>
                                <img src={i.thumb || i.url} alt="" className="w-full h-full object-cover" />
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                      {img && (
                        <>
                          <label className="text-[12.5px] text-neutral-700">ছবি ডানে-বাঁয়ে
                            <input type="range" min={0} max={100} value={pos.x} onChange={(e) => setPos({ ...pos, x: Number(e.target.value) })} className={range} />
                          </label>
                          <label className="text-[12.5px] text-neutral-700">ছবি ওপরে-নিচে
                            <input type="range" min={0} max={100} value={pos.y} onChange={(e) => setPos({ ...pos, y: Number(e.target.value) })} className={range} />
                          </label>
                          <label className="text-[12.5px] text-neutral-700">ছবির জুম
                            <input type="range" min={1} max={2.5} step={0.05} value={pos.zoom} onChange={(e) => setPos({ ...pos, zoom: Number(e.target.value) })} className={range} />
                          </label>
                        </>
                      )}
                    </div>
                  )}
                  {allDesigns && (
                    <div className="sm:col-span-2 mb-5 scroll-mt-[240px] sm:scroll-mt-2" ref={gridRef}>
                      <DesignGrid rows={rows} selected={look.preset} onSelect={(k) => { setLook({ ...look, preset: k }); setAllDesigns(false) }} draw={draw} version={thumbVersion} ratio={look.size === '1080x1080' ? 1 : 1.25} canUpload={false} onUpload={() => undefined} onDelete={() => undefined} sizeLabel={look.size === '1080x1080' ? 'বর্গ' : 'লম্বা'} help="একটি বাছলে তালিকা গুটিয়ে যাবে।" groupLabels={mc?.groupLabels} scope="social" />
                    </div>
                  )}
                </div>
              )}

              {ready && (
                <Step title={ready.thumbs.length > 1 ? `ছবি (${bnNumber(ready.thumbs.length)}টি)` : 'কার্ড'} note={ready.thumbs.length > 10 ? 'প্রথম ১০টি যাবে' : undefined}>
                  <div className="flex gap-2 overflow-x-auto pb-1">
                    {ready.thumbs.map((t, i) => <img key={i} src={t} alt="" className="h-40 w-auto shrink-0 rounded-lg border border-neutral-200" />)}
                  </div>
                </Step>
              )}

              <Step title="কোথায় যাবে">
                <AccountPicks accounts={accounts} value={picked} onChange={setPicked} blocked={blocked} />
              </Step>

              <Step title="পোস্টের লেখা">
                <textarea value={caption} onChange={(e) => setCaption(e.target.value)} rows={5} className={`${inputClass} !text-[16px] sm:!text-[14px]`} aria-label="পোস্টের লেখা" data-testid="so-caption" />
                {ig.length > 0 && (
                  <>
                    <label className="flex items-center gap-2 min-h-[40px] text-[13px] text-neutral-700">
                      <input type="checkbox" checked={igOwn} onChange={(e) => { setIgOwn(e.target.checked); if (e.target.checked && !igCaption) setIgCaption(caption) }} className="w-4 h-4 accent-brand-600" />
                      ইনস্টাগ্রামের জন্য আলাদা লেখা
                    </label>
                    {igOwn && <textarea value={igCaption} onChange={(e) => setIgCaption(e.target.value)} rows={4} className={`${inputClass} !text-[16px] sm:!text-[14px]`} aria-label="ইনস্টাগ্রামের লেখা" data-testid="so-ig-caption" />}
                  </>
                )}
              </Step>

              {hasLink && (
                <Step title="খবরের লিংক">
                  <Chips label="খবরের লিংক" value={mode} onChange={setMode} items={(['comment', 'body', 'none', ...(ready ? [] : ['preview'])] as LinkMode[]).map((id) => ({ id, label: LINK_LABEL[id] }))} />
                  {mode === 'comment' && (
                    <label className="block mt-2.5 text-[12.5px] text-neutral-600">প্রথম কমেন্টের লেখা ({'{link}'} এর জায়গায় লিংক বসে)
                      <input value={comment} onChange={(e) => setComment(e.target.value)} className={`${inputClass} mt-1 !text-[16px] sm:!text-[13.5px]`} data-testid="so-comment" />
                    </label>
                  )}
                  {ig.length > 0 && (mode === 'comment' || mode === 'body') && <p className="text-[12px] text-neutral-500 mt-1.5">ইনস্টাগ্রামে কমেন্ট বা লেখার লিংকে চাপলে খোলে না, পাঠককে কপি করতে হয়।</p>}
                </Step>
              )}

              <Step title="কখন">
                <Chips label="কখন" value={later ? 'later' : 'now'} onChange={(v) => setLater(v === 'later')} items={[{ id: 'now', label: scheduledNews ? 'খবর প্রকাশের পরপর' : 'এখনই' }, { id: 'later', label: 'সময় দিয়ে রাখুন' }]} />
                {later && <input type="datetime-local" value={at} min={localInput(new Date())} onChange={(e) => setAt(e.target.value)} className={`${inputClass} mt-2 !text-[16px] sm:!w-64`} aria-label="পোস্টের সময়" data-testid="so-at" />}
              </Step>
            </>
          )}
        </div>

        {state && state.accounts.length > 0 && (ready || src) && !loadErr && (
          <div className="border-t border-neutral-100 px-4 sm:px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            {!sent && err && <p role="alert" className="text-[12.5px] text-red-600 mb-2">{err}</p>}
            {allDone ? (
              <Button className="w-full min-h-[46px]" onClick={onClose} data-testid="so-done">ঠিক আছে</Button>
            ) : (
              <div className="flex gap-2">
                {!sent && <Button variant="secondary" className="min-h-[46px]" onClick={onClose} disabled={!!busy}>{auto ? 'এখন না' : 'বাতিল'}</Button>}
                <Button className="flex-1 min-h-[46px]" onClick={send} disabled={!!busy || !chosen.length || (withCard && !preview)} data-testid="so-send">
                  <IconShare className="w-4 h-4" />
                  {busy || (later || scheduledNews ? `সারিতে রাখুন (${bnNumber(chosen.length)}টি)` : `এখনই পোস্ট করুন (${bnNumber(chosen.length)}টি)`)}
                </Button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

function kitDefault(k: PhotocardKit, presets: Record<string, string>) {
  const d = k.cards?.newsDefault || ''
  return presets[d] ? d : presets.nilblock ? 'nilblock' : Object.keys(presets)[0]
}
