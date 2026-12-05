/**
 * r54 — সাপ্তাহিক উক্তি সংকলন: the week's quotes, worked out by the server (published in the week, or voted
 * on in it; best first by the week's votes), turned into
 *   - a carousel: প্রচ্ছদ → one slide per quote (the উক্তি কার্ড designs) → পাঠকের রায় → শেষ পাতা
 *   - or one card with the week's best quotes,
 * plus a ready Facebook caption. Everything is drawn in the browser with the site's own card renderer.
 * A running poll's split is never put on a card (the site keeps it hidden until the poll closes).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { PhotocardApi, QuotesApi, type QuoteStatItem, type QuoteWeekly as WeeklyData } from '../lib/api'
import type { MeehaCardsApi } from '../lib/photocard/cards'
import { bootCards } from '../lib/photocard/boot'
import { imageById, loadImageElement } from '../lib/photocard/images'
import { pickQuoteDesigns } from '../lib/photocard/quoteAuto'
import { smartFocus } from '../lib/photocard/smartFocus'
import { cutoutPerson } from '../lib/photocard/cutout'
import { makeZip, saveBlob } from '../lib/photocard/zip'
import { Banner, Button, Card, EmptyState, ErrorRetry, PageHeader, Spinner, bnNumber, inputClass } from '../components/ui'
import { IconArrowLeft, IconChevronRight, IconCopy, IconDeviceFloppy, IconDownload, IconFileZip } from '../components/Icon'
import QuoteTabs from '../components/QuoteTabs'

const MONTHS = ['জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন', 'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর']
const MAX_PICK = 6

function ymd(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
function bnRange(from: string, to: string) {
  const [fy, fm, fd] = from.split('-').map(Number)
  const [ty, tm, td] = to.split('-').map(Number)
  const left = `${bnNumber(fd)} ${MONTHS[fm - 1]}${fy !== ty ? ` ${bnNumber(fy)}` : ''}`
  return `${left} – ${bnNumber(td)} ${MONTHS[tm - 1]} ${bnNumber(ty)}`
}
const bnInt = (n: number) => bnNumber(Math.round(n).toLocaleString('en-IN'))

type Slide = { key: string; label: string; canvas: HTMLCanvasElement; thumb: string }
type Person = { url: string; focus: { x: number; y: number }; aspect: number }

export default function QuoteWeekly() {
  const [end, setEnd] = useState(() => ymd(new Date()))
  const [sort, setSort] = useState<'votes' | 'views' | 'recent'>('votes')
  const [data, setData] = useState<WeeklyData | null>(null)
  const [err, setErr] = useState<unknown>(null)
  const [loading, setLoading] = useState(true)
  const [tick, setTick] = useState(0)
  const [picked, setPicked] = useState<number[]>([])

  const [MC, setMC] = useState<MeehaCardsApi | null>(null)
  const [bootErr, setBootErr] = useState<unknown>(null)
  const [size, setSize] = useState<'1080x1350' | '1080x1080' | '1080x1920'>('1080x1350')
  const [palette, setPalette] = useState('')
  const [design, setDesign] = useState('auto')
  const [title, setTitle] = useState('সপ্তাহের আলোচিত উক্তি')
  const [withResult, setWithResult] = useState(true)
  const [withEnd, setWithEnd] = useState(true)
  const [cutout, setCutout] = useState(false)

  const [slides, setSlides] = useState<Slide[]>([])
  const [single, setSingle] = useState<Slide | null>(null)
  const [busy, setBusy] = useState('')
  const [msg, setMsg] = useState<{ kind: 'success' | 'error' | 'info'; text: string } | null>(null)
  const people = useRef(new Map<string, Promise<Person | null>>())

  useEffect(() => {
    bootCards().then(setMC).catch(setBootErr)
  }, [])

  useEffect(() => {
    let live = true
    setLoading(true)
    setErr(null)
    QuotesApi.weekly({ end, sort })
      .then((d) => {
        if (!live) return
        setData(d)
        // the five best with a real quote are picked by themselves
        // (those with a speaker first: a card without a name reads like a stray line)
        const real = d.items.filter((i) => i.text.trim())
        setPicked(
          [...real.filter((i) => i.speaker), ...real.filter((i) => !i.speaker)]
            .slice(0, 5)
            .map((i) => i.id),
        )
      })
      .catch((e) => live && setErr(e))
      .finally(() => live && setLoading(false))
    return () => {
      live = false
    }
  }, [end, sort, tick])

  const byId = useMemo(() => new Map((data?.items || []).map((i) => [i.id, i])), [data])
  const chosen = useMemo(() => picked.map((id) => byId.get(id)).filter(Boolean) as QuoteStatItem[], [picked, byId])
  const range = data ? bnRange(data.from, data.to) : ''

  /** a speaker photo as same-origin bytes, its face found (and cut out, when asked) */
  const person = useCallback(
    (it: QuoteStatItem): Promise<Person | null> => {
      if (!it.photo_id) return Promise.resolve(null)
      const key = `${it.photo_id}|${cutout ? 'cut' : 'plain'}`
      let p = people.current.get(key)
      if (!p) {
        p = (async () => {
          let url = await imageById(it.photo_id, 'large')
          if (!url) return null
          if (cutout) url = await cutoutPerson(url).then((r) => r.url).catch(() => url!)
          const [g, im] = await Promise.all([smartFocus(url).catch(() => null), loadImageElement(url).catch(() => null)])
          return {
            url,
            focus: g ? { x: g.x, y: g.how === 'face' ? g.y : Math.min(g.y, 45) } : { x: 50, y: 38 },
            aspect: im ? im.naturalWidth / Math.max(1, im.naturalHeight) : 0,
          }
        })()
        people.current.set(key, p)
      }
      return p
    },
    [cutout],
  )

  const pollOf = (it: QuoteStatItem) =>
    it.poll ? { a: it.poll.a, b: it.poll.b, ca: it.poll.closed ? it.poll.ca : 0, cb: it.poll.closed ? it.poll.cb : 0, total: it.poll.total, closed: it.poll.closed } : null

  async function build() {
    if (!MC || !chosen.length) return
    setMsg(null)
    const out: Slide[] = []
    const opts = (preset: string) => ({ preset, size, ...(palette ? { palette } : {}) })
    const keep = (key: string, label: string, canvas: HTMLCanvasElement): Slide => {
      const t = document.createElement('canvas')
      t.width = 300
      t.height = Math.round((300 * canvas.height) / canvas.width)
      t.getContext('2d')!.drawImage(canvas, 0, 0, t.width, t.height)
      return { key, label, canvas, thumb: t.toDataURL('image/jpeg', 0.85) }
    }
    try {
      setBusy(cutout ? 'ছবি আনা ও ব্যাকগ্রাউন্ড মোছা হচ্ছে…' : 'ছবি আনা হচ্ছে…')
      const ps = await Promise.all(chosen.map((it) => person(it)))
      const items = chosen.map((it, i) => ({
        text: it.text,
        speaker: it.speaker,
        role: it.role,
        type_label: it.type_name,
        photo: ps[i]?.url || '',
        focus: ps[i]?.focus,
        poll: pollOf(it),
      }))
      const base = { title, range, items }
      setBusy('প্রচ্ছদ আঁকা হচ্ছে…')
      out.push(keep('cover', 'প্রচ্ছদ', await MC.render('weekly', base, opts('cover'))))
      for (const [i, it] of chosen.entries()) {
        setBusy(`উক্তি ${bnNumber(i + 1)}/${bnNumber(chosen.length)} আঁকা হচ্ছে…`)
        const p = ps[i]
        let id = design
        if (id === 'auto' && MC.quoteDesigns) {
          id = pickQuoteDesigns(MC.quoteDesigns, { len: it.text.length, hasPhoto: !!p, aspect: p?.aspect || 0, faceX: p?.focus.x ?? 50 }, 1)[0] || 'ukstage'
        }
        const d = {
          text: it.text,
          speaker: it.speaker,
          role: it.role,
          type_label: it.type_name,
          frame: it.frame,
          speaker_photo: p?.url || '',
          ...(p ? { speaker_focus: p.focus } : {}),
        }
        out.push(keep(`q${i + 1}`, `উক্তি ${bnNumber(i + 1)}`, await MC.render('quote', d, opts(id))))
      }
      if (withResult && chosen.some((c) => c.poll)) {
        setBusy('পাঠকের রায় আঁকা হচ্ছে…')
        out.push(keep('result', 'পাঠকের রায়', await MC.render('weekly', base, opts('result'))))
      }
      if (withEnd) out.push(keep('end', 'শেষ পাতা', await MC.render('weekly', base, opts('end'))))
      setBusy('এক কার্ডের সংকলন আঁকা হচ্ছে…')
      setSingle(keep('list', 'এক কার্ডে', await MC.render('weekly', base, opts('list'))))
      setSlides(out)
      setMsg({ kind: 'success', text: `${bnNumber(out.length)}টি স্লাইড আর এক কার্ডের সংকলন তৈরি। নিচে দেখে নামিয়ে নিন।` })
    } catch (e) {
      setMsg({ kind: 'error', text: e instanceof Error ? e.message : 'কার্ড তৈরি করা যায়নি।' })
    } finally {
      setBusy('')
    }
  }

  // redraw when the choices change (after the first build)
  const built = slides.length > 0
  useEffect(() => {
    if (built) void build()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size, palette, design, withResult, withEnd, cutout])

  const fileOf = (s: Slide, i: number) => `meeha-saptahik-${data?.to || end}-${String(i + 1).padStart(2, '0')}-${s.key}.png`

  async function downloadOne(s: Slide, i: number) {
    if (!MC) return
    saveBlob(await MC.toBlob(s.canvas, 'image/png'), fileOf(s, i))
  }
  async function downloadAll() {
    if (!MC || !slides.length) return
    setBusy('জিপ তৈরি হচ্ছে…')
    try {
      const files = await Promise.all(slides.map(async (s, i) => ({ name: fileOf(s, i), blob: await MC.toBlob(s.canvas, 'image/png') })))
      if (single) files.push({ name: `meeha-saptahik-${data?.to || end}-ek-carde.png`, blob: await MC.toBlob(single.canvas, 'image/png') })
      saveBlob(await makeZip(files), `meeha-saptahik-${data?.to || end}.zip`)
      setMsg({ kind: 'success', text: `${bnNumber(files.length)}টি ছবি একটি জিপে নামানো হয়েছে।` })
    } finally {
      setBusy('')
    }
  }
  async function saveAll() {
    if (!MC || !slides.length) return
    try {
      const all = single ? [...slides, single] : slides
      for (const [i, s] of all.entries()) {
        setBusy(`গ্যালারিতে রাখা হচ্ছে ${bnNumber(i + 1)}/${bnNumber(all.length)}…`)
        await PhotocardApi.save(await MC.toBlob(s.canvas, 'image/png'), fileOf(s, i), { type: 'weekly', title: `${title} · ${range} · ${s.label}` })
      }
      setMsg({ kind: 'success', text: `${bnNumber(all.length)}টি ছবি সাইটের গ্যালারিতে রাখা হয়েছে (ফটোকার্ড › বানানো কার্ড)।` })
    } catch (e) {
      setMsg({ kind: 'error', text: e instanceof Error ? e.message : 'গ্যালারিতে রাখা যায়নি।' })
    } finally {
      setBusy('')
    }
  }

  const caption = useMemo(() => {
    if (!chosen.length) return ''
    const lines = chosen.map((c, i) => `${bnNumber(i + 1)}. “${c.text.replace(/\s+/g, ' ').trim()}”${c.speaker ? ` — ${c.speaker}` : ''}`)
    const links = chosen.filter((c) => c.url).map((c, i) => `${bnNumber(i + 1)}. ${c.url}`)
    return [`${title} | ${range}`, '', ...lines, '', 'আপনি কোনটির সঙ্গে একমত? প্রতিটি উক্তিতে ভোট দিন:', ...links, '', '#মিহা_নিউজ #সপ্তাহের_উক্তি'].join('\n')
  }, [chosen, title, range])

  const move = (id: number, d: -1 | 1) =>
    setPicked((p) => {
      const i = p.indexOf(id)
      const j = i + d
      if (i < 0 || j < 0 || j >= p.length) return p
      const n = p.slice()
      ;[n[i], n[j]] = [n[j], n[i]]
      return n
    })
  const toggle = (id: number) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length >= MAX_PICK ? p : [...p, id]))
  const weekBack = (n: number) => {
    const d = new Date()
    d.setDate(d.getDate() - 7 * n)
    setEnd(ymd(d))
  }

  return (
    <div>
      <PageHeader title="উক্তি" subtitle="সপ্তাহের আলোচিত উক্তি থেকে ক্যারোসেল আর এক কার্ডের সংকলন, সঙ্গে পোস্টের লেখা।" />
      <QuoteTabs />

      <div className="grid xl:grid-cols-[minmax(0,420px)_minmax(0,1fr)] gap-4 items-start">
        <Card className="p-4">
          <div className="flex flex-wrap items-center gap-2 mb-3">
            <button type="button" onClick={() => weekBack(0)} className="rounded-full border border-neutral-200 px-3 py-1 text-[12.5px] hover:bg-neutral-50" data-testid="week-this">
              এই সপ্তাহ
            </button>
            <button type="button" onClick={() => weekBack(1)} className="rounded-full border border-neutral-200 px-3 py-1 text-[12.5px] hover:bg-neutral-50">
              গত সপ্তাহ
            </button>
            <label className="text-[12px] text-neutral-500 inline-flex items-center gap-1.5">
              শেষ দিন
              <input type="date" value={end} onChange={(e) => e.target.value && setEnd(e.target.value)} className={`${inputClass} !w-auto !py-1`} />
            </label>
          </div>
          {data && <p className="text-[13px] text-neutral-700 mb-1 font-medium">{range}</p>}
          <label className="text-[12px] text-neutral-500 inline-flex items-center gap-1.5 mb-3">
            সাজানো
            <select value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} className={`${inputClass} !w-auto !py-1`}>
              <option value="votes">এই সপ্তাহের ভোট</option>
              <option value="views">সবচেয়ে বেশি দেখা</option>
              <option value="recent">নতুন আগে</option>
            </select>
          </label>

          {err ? (
            <ErrorRetry error={err} onRetry={() => setTick((n) => n + 1)} />
          ) : loading && !data ? (
            <Spinner className="my-8" />
          ) : !data?.items.length ? (
            <EmptyState>এই সাত দিনে কোনো উক্তি প্রকাশ হয়নি, ভোটও পড়েনি।</EmptyState>
          ) : (
            <>
              <p className="text-[11.5px] text-neutral-500 mb-2">
                সর্বোচ্চ {bnNumber(MAX_PICK)}টি বাছুন। ক্রম বদলাতে তীর চাপুন। ({bnNumber(picked.length)}টি বাছা)
              </p>
              <ul className="space-y-1.5 max-h-[460px] overflow-y-auto pr-1" data-testid="week-list">
                {data.items.map((it) => {
                  const on = picked.includes(it.id)
                  const n = picked.indexOf(it.id)
                  return (
                    <li key={it.id} className={`rounded-xl border p-2.5 flex gap-2 items-start ${on ? 'border-brand-300 bg-brand-50/40' : 'border-neutral-200'}`}>
                      <input type="checkbox" checked={on} onChange={() => toggle(it.id)} className="mt-1" aria-label="বাছুন" />
                      <div className="min-w-0 flex-1">
                        <p className="text-[12.5px] text-neutral-900 line-clamp-2">
                          {on && <b className="text-brand-700">{bnNumber(n + 1)}. </b>}“{it.text || '(লেখা নেই)'}”
                        </p>
                        <p className="text-[11.5px] text-neutral-500 mt-0.5">
                          {it.speaker || 'বক্তা নেই'} · এই সপ্তাহে {bnInt(it.week_votes || 0)} ভোট · {bnInt(it.reach.views)} বার দেখা
                          {!it.photo_id && ' · ছবি নেই'}
                        </p>
                      </div>
                      {on && (
                        <div className="flex flex-col">
                          <button type="button" onClick={() => move(it.id, -1)} className="p-0.5 text-neutral-500 hover:text-neutral-900 rotate-90" aria-label="ওপরে">
                            <IconArrowLeft className="w-4 h-4" />
                          </button>
                          <button type="button" onClick={() => move(it.id, 1)} className="p-0.5 text-neutral-500 hover:text-neutral-900 rotate-90" aria-label="নিচে">
                            <IconChevronRight className="w-4 h-4 rotate-0" />
                          </button>
                        </div>
                      )}
                    </li>
                  )
                })}
              </ul>
            </>
          )}

          <div className="border-t border-neutral-100 mt-4 pt-3 space-y-2.5 text-[12.5px]">
            <label className="block">
              <span className="text-neutral-600">শিরোনাম</span>
              <input value={title} onChange={(e) => setTitle(e.target.value)} className={inputClass} />
            </label>
            <div className="flex flex-wrap gap-2">
              <label className="inline-flex items-center gap-1.5">
                মাপ
                <select value={size} onChange={(e) => setSize(e.target.value as typeof size)} className={`${inputClass} !w-auto !py-1`} data-testid="week-size">
                  <option value="1080x1350">পোর্ট্রেট ১০৮০×১৩৫০</option>
                  <option value="1080x1080">বর্গ ১০৮০×১০৮০</option>
                  <option value="1080x1920">স্টোরি/রিলস ৯:১৬</option>
                </select>
              </label>
              <label className="inline-flex items-center gap-1.5">
                রং
                <select value={palette} onChange={(e) => setPalette(e.target.value)} className={`${inputClass} !w-auto !py-1`}>
                  <option value="">মিহা নীল</option>
                  {Object.entries(MC?.palettes || {}).map(([k, l]) => (
                    <option key={k} value={k}>
                      {l}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label className="inline-flex items-center gap-1.5">
              উক্তির স্লাইডের নকশা
              <select value={design} onChange={(e) => setDesign(e.target.value)} className={`${inputClass} !w-auto !py-1`} data-testid="week-design">
                <option value="auto">প্রতিটিতে মানানসই (স্বয়ংক্রিয়)</option>
                {Object.entries(MC?.quoteDesigns || {}).map(([k, m]) => (
                  <option key={k} value={k}>
                    সবগুলোতে: {m.label}
                  </option>
                ))}
              </select>
            </label>
            <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-neutral-700">
              <label className="inline-flex items-center gap-1.5">
                <input type="checkbox" checked={withResult} onChange={(e) => setWithResult(e.target.checked)} /> পাঠকের রায় স্লাইড
              </label>
              <label className="inline-flex items-center gap-1.5">
                <input type="checkbox" checked={withEnd} onChange={(e) => setWithEnd(e.target.checked)} /> শেষ পাতা
              </label>
              <label className="inline-flex items-center gap-1.5" title="প্রথমবার মডেল নামতে কিছুটা সময় লাগে">
                <input type="checkbox" checked={cutout} onChange={(e) => setCutout(e.target.checked)} data-testid="week-cutout" /> ছবির ব্যাকগ্রাউন্ড মুছে নিন
              </label>
            </div>
            <Button onClick={build} disabled={!MC || !chosen.length || !!busy} className="w-full" data-testid="week-build">
              {busy || (built ? 'আবার আঁকুন' : `ক্যারোসেল বানান (${bnNumber(chosen.length)}টি উক্তি)`)}
            </Button>
            {bootErr ? <Banner kind="error">কার্ড রেন্ডারার চালু হয়নি। পাতাটি আবার লোড করুন।</Banner> : null}
          </div>
        </Card>

        <div className="space-y-4 min-w-0">
          {msg && <Banner kind={msg.kind}>{msg.text}</Banner>}
          {!built ? (
            <Card className="p-8 text-center text-[13.5px] text-neutral-500">
              বাঁয়ে উক্তি বেছে “ক্যারোসেল বানান” চাপুন। প্রচ্ছদ, প্রতিটি উক্তির স্লাইড, পাঠকের রায় আর শেষ পাতা তৈরি হবে, সঙ্গে এক কার্ডের সংকলন ও পোস্টের লেখা।
            </Card>
          ) : (
            <>
              <Card className="p-4">
                <div className="flex flex-wrap items-center gap-2 mb-3">
                  <h2 className="text-[14px] font-semibold text-neutral-800 mr-auto">ক্যারোসেল ({bnNumber(slides.length)}টি স্লাইড)</h2>
                  <Button size="sm" variant="secondary" onClick={downloadAll} disabled={!!busy} data-testid="week-zip">
                    <IconFileZip className="w-4 h-4" /> সব জিপে নামান
                  </Button>
                  <Button size="sm" variant="secondary" onClick={saveAll} disabled={!!busy}>
                    <IconDeviceFloppy className="w-4 h-4" /> সব গ্যালারিতে রাখুন
                  </Button>
                </div>
                <div className="flex gap-3 overflow-x-auto pb-2 snap-x" data-testid="week-slides">
                  {slides.map((s, i) => (
                    <figure key={s.key} className="shrink-0 w-44 snap-start">
                      <img src={s.thumb} alt={s.label} className="w-full rounded-lg border border-neutral-200" />
                      <figcaption className="flex items-center justify-between mt-1 text-[12px] text-neutral-600">
                        <span>
                          {bnNumber(i + 1)}. {s.label}
                        </span>
                        <button type="button" onClick={() => downloadOne(s, i)} className="p-1 text-neutral-500 hover:text-brand-700" aria-label="নামান">
                          <IconDownload className="w-4 h-4" />
                        </button>
                      </figcaption>
                    </figure>
                  ))}
                </div>
              </Card>
              <div className="grid md:grid-cols-[220px_minmax(0,1fr)] gap-4 items-start">
                {single && (
                  <Card className="p-3">
                    <p className="text-[12.5px] font-semibold text-neutral-800 mb-2">এক কার্ডে সংকলন</p>
                    <img src={single.thumb} alt="এক কার্ডে সংকলন" className="w-full rounded-lg border border-neutral-200" data-testid="week-single" />
                    <Button size="sm" variant="secondary" className="w-full mt-2" onClick={() => downloadOne(single, slides.length)}>
                      <IconDownload className="w-4 h-4" /> নামান
                    </Button>
                  </Card>
                )}
                <Card className="p-3">
                  <div className="flex items-center justify-between mb-2">
                    <p className="text-[12.5px] font-semibold text-neutral-800">পোস্টের লেখা</p>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => navigator.clipboard?.writeText(caption).then(() => setMsg({ kind: 'success', text: 'পোস্টের লেখা কপি হয়েছে।' }))}
                    >
                      <IconCopy className="w-4 h-4" /> কপি
                    </Button>
                  </div>
                  <textarea readOnly value={caption} rows={10} className={`${inputClass} text-[12.5px] font-normal`} data-testid="week-caption" />
                </Card>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
