/** r77 (Hafiz) — সোশ্যাল: what is waiting and what went out, the daily শুভ সকাল card, and the connected pages. */
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import MediaGallery from '../components/MediaGallery'
import { AccountPicks, Avatar, PLATFORM_LABEL, PlatformMark, PostLine } from '../components/social/bits'
import { IconCopy, IconPlus, IconRefresh, IconTrash } from '../components/Icon'
import { Badge, Banner, Button, Card, EmptyState, ErrorRetry, Field, Modal, PageHeader, Spinner, bnNumber, inputClass } from '../components/ui'
import { PhotocardApi, describeError, type LibraryImage } from '../lib/api'
import { useAuth } from '../lib/AuthContext'
import { bootCards } from '../lib/photocard/boot'
import { LINK_LABEL, MORNING_ALL, MORNING_PLAIN, SocialApi, addDays, bnDay, bnWhen, localInput, makeMorningDay, type Morning, type MorningDay, type SoAccount, type SoPending, type SoPost, type SoState, type SoTab } from '../lib/social'
import { ViApi } from '../lib/viewInsights'

type Msg = { kind: 'success' | 'error' | 'info'; text: string } | null
type PageTab = 'posts' | 'morning' | 'accounts'

export default function Social() {
  const { profile, isPublisher } = useAuth()
  const [sp, setSp] = useSearchParams()
  const [state, setState] = useState<SoState | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [msg, setMsg] = useState<Msg>(null)
  const want = sp.get('tab') as PageTab | null
  const pick = sp.get('so_pick')
  const tab: PageTab = isPublisher ? (pick || sp.get('so_error') ? 'accounts' : want && ['posts', 'morning', 'accounts'].includes(want) ? want : state && !state.accounts.length ? 'accounts' : 'posts') : 'posts'

  const load = useCallback(() => {
    setError(null)
    SocialApi.state().then(setState).catch(setError)
  }, [])
  useEffect(load, [load])

  // back from Meta's sign-in with an error
  useEffect(() => {
    const e = sp.get('so_error')
    if (!e) return
    setMsg({ kind: 'error', text: `Meta থেকে সংযোগ হয়নি: ${e}` })
    setSp({ tab: 'accounts' }, { replace: true })
  }, [sp, setSp])

  if (!profile?.can?.social_post) return <EmptyState>সোশ্যালে পোস্ট করার অনুমতি নেই। পাবলিশার চালু করে দিতে পারেন।</EmptyState>
  if (error) return <ErrorRetry error={error} onRetry={load} />
  if (!state) return <Spinner className="mt-10" />

  const tabs: { id: PageTab; label: string }[] = [
    { id: 'posts', label: 'পোস্ট ও সারি' },
    ...(isPublisher ? ([{ id: 'morning', label: 'শুভ সকাল' }, { id: 'accounts', label: 'পেজ ও সেটিংস' }] as const) : []),
  ]
  return (
    <div className="max-w-4xl">
      <PageHeader title="সোশ্যাল" subtitle="ফেসবুক পেজ ও ইনস্টাগ্রামে সরাসরি পোস্ট।" />
      {tabs.length > 1 && (
        <div className="flex gap-1 mb-4 overflow-x-auto border-b border-neutral-200" role="tablist">
          {tabs.map((t) => (
            <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} data-testid={`so-tab-${t.id}`} onClick={() => { setMsg(null); setSp({ tab: t.id }, { replace: true }) }} className={`shrink-0 min-h-[44px] px-3.5 text-[14px] font-semibold border-b-2 -mb-px ${tab === t.id ? 'border-brand-600 text-brand-700' : 'border-transparent text-neutral-500'}`}>
              {t.label}
            </button>
          ))}
        </div>
      )}
      {msg && <Banner kind={msg.kind}>{msg.text}</Banner>}
      {tab === 'posts' && <Posts state={state} />}
      {tab === 'morning' && <MorningTab accounts={state.accounts} onMsg={setMsg} />}
      {tab === 'accounts' && <Accounts state={state} setState={setState} reload={load} pick={pick} onPicked={() => setSp({ tab: 'accounts' }, { replace: true })} onMsg={setMsg} />}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Queue and history
// ---------------------------------------------------------------------------
function Posts({ state }: { state: SoState }) {
  const nav = useNavigate()
  const [tab, setTab] = useState<SoTab>('queue')
  const [items, setItems] = useState<SoPost[] | null>(null)
  const [counts, setCounts] = useState({ queue: 0, done: 0, failed: 0 })
  const [more, setMore] = useState(false)
  const [page, setPage] = useState(1)
  const [error, setError] = useState<unknown>(null)
  const [editing, setEditing] = useState<SoPost | null>(null)
  const [cancelling, setCancelling] = useState<SoPost | null>(null)
  const [busy, setBusy] = useState(false)
  const seq = useRef(0)

  const load = useCallback((t: SoTab, p: number) => {
    const mine = ++seq.current
    setError(null)
    SocialApi.posts(t, p)
      .then((r) => {
        if (mine !== seq.current) return
        setItems((old) => (p > 1 && old ? [...old, ...r.items.filter((x) => !old.some((o) => o.id === x.id))] : r.items))
        setCounts(r.counts)
        setMore(r.more)
      })
      .catch((e) => mine === seq.current && setError(e))
  }, [])
  useEffect(() => {
    setItems(null)
    setPage(1)
    load(tab, 1)
  }, [tab, load])

  const swap = (n: SoPost) => setItems((l) => l && l.map((x) => (x.id === n.id ? n : x)))
  const stale = state.last_run ? Date.now() - Date.parse(state.last_run) > 20 * 60_000 : counts.queue > 0
  const TABS: { id: SoTab; label: string }[] = [
    { id: 'queue', label: `সারি ${bnNumber(counts.queue)}` },
    { id: 'done', label: `হয়েছে ${bnNumber(counts.done)}` },
    { id: 'failed', label: `সমস্যা ${bnNumber(counts.failed)}` },
  ]

  return (
    <>
      {stale && <Banner kind="error">সার্ভারের নিয়মিত কাজ ২০ মিনিটের বেশি চলেনি, তাই সময় দেওয়া পোস্ট আটকে থাকতে পারে। সার্ভারের ক্রন ঠিক আছে কি না দেখুন।</Banner>}
      <div className="flex flex-wrap items-center gap-1.5 mb-3">
        {TABS.map((t) => (
          <button key={t.id} type="button" aria-pressed={tab === t.id} data-testid={`so-list-${t.id}`} onClick={() => setTab(t.id)} className={`min-h-[38px] rounded-full px-3.5 text-[13px] font-medium ${tab === t.id ? 'bg-neutral-900 text-white' : 'bg-neutral-100 text-neutral-700'}`}>
            {t.label}
          </button>
        ))}
        <button type="button" onClick={() => { setPage(1); load(tab, 1) }} aria-label="তালিকা আবার আনুন" className="w-10 h-10 rounded-full text-neutral-500 hover:bg-neutral-100 flex items-center justify-center">
          <IconRefresh className="w-4 h-4" />
        </button>
        <Button size="sm" className="ml-auto min-h-[38px]" onClick={() => nav('/app/posts')}>খবর বেছে পোস্ট দিন</Button>
      </div>
      {error ? (
        <ErrorRetry error={error} onRetry={() => load(tab, 1)} />
      ) : !items ? (
        <Spinner />
      ) : !items.length ? (
        <EmptyState>{tab === 'queue' ? 'সারিতে কিছু নেই।' : tab === 'failed' ? 'কোনো সমস্যা নেই।' : 'এখনো কোনো পোস্ট হয়নি।'}</EmptyState>
      ) : (
        <ul className="space-y-2.5">
          {items.map((p) => (
            <li key={p.id}>
              <Card className="p-3 flex gap-3" data-testid="so-item">
                {p.thumbs[0] && <img src={p.thumbs[0]} alt="" className="w-16 sm:w-20 self-start rounded-lg border border-neutral-200 shrink-0" />}
                <div className="min-w-0 flex-1">
                  <p className="text-[14px] font-semibold text-neutral-900 leading-snug break-words">{p.title || p.caption.split('\n')[0]}</p>
                  <p className="text-[12px] text-neutral-500 mt-0.5 mb-1.5">
                    {p.posted_at ? bnWhen(p.posted_at) : `সময়: ${bnWhen(p.scheduled_at)}`}
                    {p.by && ` · ${p.by}`}
                  </p>
                  <PostLine p={p} onChange={swap} />
                  {p.status === 'queued' && (
                    <div className="flex gap-2 mt-2">
                      <Button size="sm" variant="secondary" className="min-h-[36px]" onClick={() => setEditing(p)}>লেখা বা সময় বদলান</Button>
                      <Button size="sm" variant="danger" className="min-h-[36px]" onClick={() => setCancelling(p)}>বাতিল</Button>
                    </div>
                  )}
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
      {more && items && (
        <div className="text-center mt-4">
          <Button variant="secondary" onClick={() => { setPage(page + 1); load(tab, page + 1) }}>আরও দেখুন</Button>
        </div>
      )}
      {editing && <EditPost p={editing} onClose={() => setEditing(null)} onSaved={(n) => { swap(n); setEditing(null) }} />}
      {cancelling && (
        <Modal title="পোস্টটি বাতিল করবেন?" onClose={() => setCancelling(null)}>
          <p className="text-[13.5px] text-neutral-700 mb-4">{cancelling.account} এ এই পোস্ট আর যাবে না।</p>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setCancelling(null)}>থাক</Button>
            <Button
              variant="destructive"
              disabled={busy}
              onClick={async () => {
                setBusy(true)
                try {
                  await SocialApi.act(cancelling.id, { action: 'cancel' })
                  load(tab, 1)
                } catch (e) {
                  setError(e)
                } finally {
                  setBusy(false)
                  setCancelling(null)
                }
              }}
            >
              বাতিল করুন
            </Button>
          </div>
        </Modal>
      )}
    </>
  )
}

function EditPost({ p, onClose, onSaved }: { p: SoPost; onClose: () => void; onSaved: (p: SoPost) => void }) {
  const [caption, setCaption] = useState(p.caption)
  const [at, setAt] = useState(localInput(new Date(p.scheduled_at || Date.now())))
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  return (
    <Modal title="পোস্ট বদলান" onClose={onClose}>
      <Field label="লেখা"><textarea rows={6} value={caption} onChange={(e) => setCaption(e.target.value)} className={`${inputClass} !text-[16px] sm:!text-[14px]`} /></Field>
      <Field label="সময়"><input type="datetime-local" value={at} onChange={(e) => setAt(e.target.value)} className={`${inputClass} !text-[16px]`} /></Field>
      {err && <Banner kind="error">{err}</Banner>}
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>থাক</Button>
        <Button
          disabled={busy || !at}
          onClick={async () => {
            setBusy(true)
            try {
              onSaved(await SocialApi.act(p.id, { action: 'edit', caption, at: new Date(at).toISOString() }))
            } catch (e) {
              setErr(describeError(e).message)
              setBusy(false)
            }
          }}
        >
          রাখুন
        </Button>
      </div>
    </Modal>
  )
}

// ---------------------------------------------------------------------------
// শুভ সকাল
// ---------------------------------------------------------------------------
function MorningTab({ accounts, onMsg }: { accounts: SoAccount[]; onMsg: (m: Msg) => void }) {
  const [m, setM] = useState<Morning | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [time, setTime] = useState('07:00')
  const [acc, setAcc] = useState<number[]>([])
  const [photos, setPhotos] = useState<LibraryImage[]>([])
  const [gallery, setGallery] = useState(false)
  const [making, setMaking] = useState('')
  const [saving, setSaving] = useState(false)
  const [open, setOpen] = useState<MorningDay | null>(null)
  const stop = useRef(false)

  const take = useCallback((x: Morning) => {
    setM(x)
    setTime(x.time)
    setAcc(x.accounts)
  }, [])
  const load = useCallback(() => {
    setError(null)
    SocialApi.morning().then(take).catch(setError)
  }, [take])
  useEffect(() => {
    load()
    return () => {
      stop.current = true
    }
  }, [load])

  if (error) return <ErrorRetry error={error} onRetry={load} />
  if (!m) return <Spinner />

  async function save(on: boolean) {
    onMsg(null)
    setSaving(true)
    try {
      take(await SocialApi.saveMorning({ on, time, accounts: acc }))
      onMsg({ kind: 'success', text: on ? 'চালু আছে। প্রতিদিন নির্ধারিত সময়ে কার্ড নিজে থেকে যাবে।' : 'বন্ধ করা হয়েছে।' })
    } catch (e) {
      onMsg({ kind: 'error', text: describeError(e).message })
    } finally {
      setSaving(false)
    }
  }

  /** Fills the days that have no card yet; days already made stay as they are. */
  async function make(n: number) {
    onMsg(null)
    stop.current = false
    const have = new Set(m!.days.map((d) => d.day))
    const todo = Array.from({ length: n }, (_, i) => addDays(m!.today, i)).filter((d) => !have.has(d))
    if (!todo.length) return onMsg({ kind: 'info', text: `সামনের ${bnNumber(n)} দিনের কার্ড আগেই তৈরি আছে।` })
    let done = 0
    try {
      setMaking('নকশা আনা হচ্ছে…')
      const [mc, kit] = await Promise.all([bootCards(), PhotocardApi.kit()])
      const set = (photos.length ? MORNING_ALL : MORNING_PLAIN).filter((p) => mc.templates.morning.presets[p])
      for (const day of todo) {
        if (stop.current) break
        setMaking(`${bnNumber(done + 1)}/${bnNumber(todo.length)}: ${bnDay(day)}`)
        // counted from the date, so neighbours differ also across two runs
        const k = Math.round(Date.parse(`${day}T00:00:00Z`) / 86400_000)
        const next = await makeMorningDay(mc, day, kit.studio_config?.hijriOffset || 0, set[k % set.length], photos.length ? photos[k % photos.length].id : 0)
        done++
        setM(next)
      }
      onMsg({ kind: 'success', text: `${bnNumber(done)} দিনের কার্ড তৈরি হয়েছে। নিচে একবার দেখে নিন।` })
    } catch (e) {
      onMsg({ kind: 'error', text: `${describeError(e).message}${done ? ` ${bnNumber(done)} দিনের কার্ড রাখা আছে, আবার চাপলে বাকিগুলো হবে।` : ''}` })
    } finally {
      setMaking('')
    }
  }

  const left = m.days.filter((d) => d.day > m.today && !d.off).length
  const dirty = time !== m.time || [...acc].sort().join() !== [...m.accounts].sort().join()
  return (
    <>
      <Card className="p-4 mb-4">
        <div className="flex items-center gap-2 mb-3">
          <h2 className="text-[15px] font-semibold text-neutral-900">প্রতিদিন নিজে থেকে শুভ সকাল</h2>
          <Badge tone={m.on ? 'emerald' : 'neutral'}>{m.on ? 'চালু' : 'বন্ধ'}</Badge>
        </div>
        {accounts.length ? (
          <>
            <Field label="প্রতিদিনের সময় (সাইটের সময় অনুযায়ী)">
              <input type="time" value={time} onChange={(e) => setTime(e.target.value)} className={`${inputClass} !w-40 !text-[16px]`} data-testid="mo-time" />
            </Field>
            <p className="text-[12.5px] font-medium text-neutral-600 mb-1.5">কোথায় যাবে</p>
            <AccountPicks accounts={accounts} value={acc} onChange={setAcc} />
            <div className="flex flex-wrap gap-2 mt-4">
              {!m.on ? (
                <Button className="min-h-[42px]" disabled={saving || !acc.length || !time} onClick={() => save(true)} data-testid="mo-on">চালু করুন</Button>
              ) : (
                <>
                  {dirty && <Button className="min-h-[42px]" disabled={saving || !acc.length || !time} onClick={() => save(true)}>বদল রাখুন</Button>}
                  <Button variant="danger" className="min-h-[42px]" disabled={saving} onClick={() => save(false)}>বন্ধ করুন</Button>
                </>
              )}
            </div>
          </>
        ) : (
          <p className="text-[13.5px] text-neutral-600">আগে “পেজ ও সেটিংস” থেকে একটি পেজ যোগ করুন। কার্ড এখনই বানিয়ে রাখা যায়।</p>
        )}
      </Card>

      <Card className="p-4">
        <h2 className="text-[15px] font-semibold text-neutral-900 mb-1">সামনের দিনের কার্ড</h2>
        <p className="text-[13px] text-neutral-600 mb-3">
          {left ? `আজকের পরে আরও ${bnNumber(left)} দিনের কার্ড আছে। ` : ''}কার্ড শেষ হওয়ার তিন দিন আগে নোটিফিকেশন যাবে। হিজরি তারিখ চাঁদ দেখার ওপর নির্ভর করে, তাই দূরের দিনে এক দিন এদিক-ওদিক হতে পারে।
        </p>
        <div className="flex flex-wrap items-center gap-2 mb-2">
          {photos.map((p) => (
            <button key={p.id} type="button" onClick={() => setPhotos(photos.filter((x) => x.id !== p.id))} aria-label="ছবি সরান" title="সরাতে চাপুন" className="relative w-14 h-14 rounded-lg overflow-hidden border border-neutral-200">
              <img src={p.thumb || p.url} alt="" className="w-full h-full object-cover" />
              <span className="absolute inset-x-0 bottom-0 bg-black/60 text-white text-[10px]">সরান</span>
            </button>
          ))}
          <Button size="sm" variant="secondary" className="min-h-[40px]" onClick={() => setGallery(true)} disabled={!!making}>
            <IconPlus className="w-4 h-4" /> ছবি যোগ করুন
          </Button>
          <span className="text-[12px] text-neutral-500">{photos.length ? 'ছবিগুলো পালা করে বসবে, ছয় রকম নকশায়।' : 'ছবি ছাড়াও হয়: ভোরের আকাশ ও চায়ের কাপ নকশা।'}</span>
        </div>
        <div className="flex flex-wrap items-center gap-2 mb-4">
          <Button className="min-h-[42px]" disabled={!!making} onClick={() => make(7)} data-testid="mo-make7">৭ দিনের কার্ড বানান</Button>
          <Button variant="secondary" className="min-h-[42px]" disabled={!!making} onClick={() => make(30)}>৩০ দিনের কার্ড বানান</Button>
          {making && (
            <span className="inline-flex items-center gap-2 text-[13px] text-neutral-700" role="status">
              {making}
              <button type="button" onClick={() => { stop.current = true }} className="underline text-red-600 min-h-[36px]">থামান</button>
            </span>
          )}
        </div>
        {!m.days.length ? (
          <EmptyState>এখনো কোনো কার্ড বানানো হয়নি।</EmptyState>
        ) : (
          <ul className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {m.days.map((d) => (
              <li key={d.day}>
                <button type="button" onClick={() => setOpen(d)} data-testid="mo-day" className="w-full text-left">
                  <span className="relative block rounded-xl overflow-hidden border border-neutral-200 bg-neutral-100 aspect-[4/5]">
                    <img src={d.thumb} alt="" className={`w-full h-full object-cover ${d.off ? 'grayscale opacity-40' : ''}`} loading="lazy" />
                    {(d.off || d.sent) && <span className="absolute left-1.5 top-1.5"><Badge tone={d.sent ? 'emerald' : 'red'}>{d.sent ? 'পাঠানো হয়েছে' : 'এই দিন বন্ধ'}</Badge></span>}
                  </span>
                  <span className="block text-[12.5px] font-medium text-neutral-800 mt-1">{bnDay(d.day)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>
      {gallery && <MediaGallery title="শুভ সকালের ছবি বাছুন" upload onClose={() => setGallery(false)} onSelect={(i) => { setPhotos((p) => (p.some((x) => x.id === i.id) ? p : [...p, i])); setGallery(false) }} />}
      {open && <DayEdit d={open} photos={photos} onClose={() => setOpen(null)} onSaved={(x) => { setM(x); setOpen(null) }} />}
    </>
  )
}

function DayEdit({ d, photos, onClose, onSaved }: { d: MorningDay; photos: LibraryImage[]; onClose: () => void; onSaved: (m: Morning) => void }) {
  const [caption, setCaption] = useState(d.caption)
  const [message, setMessage] = useState('')
  const [preset, setPreset] = useState('')
  const [photo, setPhoto] = useState<LibraryImage | null>(photos[0] || null)
  const [gallery, setGallery] = useState(false)
  const [labels, setLabels] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  useEffect(() => {
    bootCards().then((mc) => setLabels(mc.templates.morning.presets)).catch(() => undefined)
  }, [])
  const run = async (job: () => Promise<Morning>) => {
    setBusy(true)
    setErr('')
    try {
      onSaved(await job())
    } catch (e) {
      setErr(describeError(e).message)
      setBusy(false)
    }
  }
  const redraw = async () => {
    const [mc, kit] = await Promise.all([bootCards(), PhotocardApi.kit()])
    return makeMorningDay(mc, d.day, kit.studio_config?.hijriOffset || 0, preset, MORNING_PLAIN.includes(preset) && !photo ? 0 : photo!.id, message.trim(), caption)
  }
  const needPhoto = !!preset && !MORNING_PLAIN.includes(preset) && !photo
  if (gallery) return <MediaGallery title="ছবি বাছুন" upload onClose={() => setGallery(false)} onSelect={(i) => { setPhoto(i); setGallery(false) }} />
  return (
    <Modal title={bnDay(d.day)} onClose={onClose}>
      <img src={d.thumb} alt="" className="w-40 mx-auto rounded-lg border border-neutral-200 mb-3" />
      {d.sent ? (
        <p className="text-[13.5px] text-neutral-700">আজকের কার্ড সারিতে গেছে বা পোস্ট হয়েছে। “পোস্ট ও সারি” অংশে দেখুন।</p>
      ) : (
        <>
          <button type="button" role="switch" aria-checked={d.off} disabled={busy} onClick={() => run(() => SocialApi.saveDay({ day: d.day, off: !d.off }))} data-testid="mo-off" className={`w-full min-h-[44px] rounded-lg text-[13.5px] font-semibold mb-4 ${d.off ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-600'}`}>
            {d.off ? 'এই দিন আবার চালু করুন' : 'এই দিন পোস্ট বন্ধ রাখুন (শোক বা জরুরি দিন)'}
          </button>
          <Field label="পোস্টের লেখা"><textarea rows={4} value={caption} onChange={(e) => setCaption(e.target.value)} className={`${inputClass} !text-[16px] sm:!text-[14px]`} /></Field>
          <Field label="কার্ড বদলাতে নকশা বাছুন">
            <select value={preset} onChange={(e) => setPreset(e.target.value)} className={`${inputClass} !text-[16px] sm:!text-[14px]`} data-testid="mo-preset">
              <option value="">যেমন আছে থাক</option>
              {Object.keys(labels).filter((k) => MORNING_ALL.includes(k)).map((k) => <option key={k} value={k}>{labels[k].replace(' (নতুন)', '')}{MORNING_PLAIN.includes(k) ? '' : ' (ছবি লাগবে)'}</option>)}
            </select>
          </Field>
          {preset && (
            <>
              <Field label="কার্ডের বার্তা (খালি রাখলে নিজে থেকে বসবে)"><input value={message} maxLength={140} onChange={(e) => setMessage(e.target.value)} className={`${inputClass} !text-[16px] sm:!text-[14px]`} /></Field>
              <div className="flex items-center gap-2 mb-4">
                {photo && <img src={photo.thumb || photo.url} alt="" className="w-12 h-12 rounded-lg object-cover" />}
                <Button size="sm" variant="secondary" className="min-h-[38px]" onClick={() => setGallery(true)}>{photo ? 'ছবি বদলান' : 'ছবি বাছুন'}</Button>
                {photo && <Button size="sm" variant="ghost" className="min-h-[38px]" onClick={() => setPhoto(null)}>ছবি ছাড়া</Button>}
              </div>
            </>
          )}
          {err && <Banner kind="error">{err}</Banner>}
          <Button className="w-full min-h-[44px]" disabled={busy || needPhoto} onClick={() => run(() => (preset ? redraw() : SocialApi.saveDay({ day: d.day, caption })))} data-testid="mo-save">
            {busy ? 'রাখা হচ্ছে…' : needPhoto ? 'এই নকশায় ছবি লাগবে' : preset ? 'নতুন কার্ড বানিয়ে রাখুন' : 'রাখুন'}
          </Button>
        </>
      )}
    </Modal>
  )
}

// ---------------------------------------------------------------------------
// Pages and settings
// ---------------------------------------------------------------------------
const MISSING: Record<string, string> = { pages_manage_posts: 'পোস্ট করা', pages_manage_engagement: 'কমেন্ট করা', instagram_content_publish: 'পোস্ট করা', instagram_manage_comments: 'কমেন্ট করা' }

function Accounts({ state, setState, reload, pick, onPicked, onMsg }: { state: SoState; setState: (s: SoState) => void; reload: () => void; pick: string | null; onPicked: () => void; onMsg: (m: Msg) => void }) {
  const [busy, setBusy] = useState('')
  const [removing, setRemoving] = useState<SoAccount | null>(null)
  const [setup, setSetup] = useState(!state.ready)
  const put = (a: SoAccount) => setState({ ...state, accounts: state.accounts.map((x) => (x.id === a.id ? a : x)) })
  const fail = (e: unknown) => onMsg({ kind: 'error', text: describeError(e).message })

  const connect = async (ig: boolean) => {
    onMsg(null)
    setBusy('connect')
    try {
      const r = await SocialApi.connect(ig, `${window.location.origin}${window.location.pathname}`)
      window.location.href = r.url
    } catch (e) {
      fail(e)
      setBusy('')
    }
  }
  const save = async (body: Parameters<typeof SocialApi.saveSettings>[0]) => {
    try {
      setState(await SocialApi.saveSettings(body))
      onMsg({ kind: 'success', text: 'সেটিংস রাখা হয়েছে।' })
    } catch (e) {
      fail(e)
    }
  }

  return (
    <>
      <Card className="p-4 mb-4">
        <h2 className="text-[15px] font-semibold text-neutral-900 mb-1">যোগ করা পেজ</h2>
        <p className="text-[13px] text-neutral-600 mb-3">বোতাম চাপলে ফেসবুক অনুমতি চাইবে। অনুমতি দিলে পেজের তালিকা আসবে, টিক দিলেই যোগ হবে।</p>
        <div className="flex flex-wrap gap-2 mb-4">
          <Button className="min-h-[44px] !whitespace-normal" disabled={!state.ready || !!busy} onClick={() => connect(false)} data-testid="so-connect">ফেসবুক পেজ যোগ করুন</Button>
          <Button variant="secondary" className="min-h-[44px] !whitespace-normal" disabled={!state.ready || !!busy} onClick={() => connect(true)} data-testid="so-connect-ig">ফেসবুক + ইনস্টাগ্রাম যোগ করুন</Button>
        </div>
        {!state.ready && <Banner kind="info">প্রথমবার নিচের “একবারের Meta সেটআপ” শেষ করতে হবে। তারপর এই বোতাম চালু হবে।</Banner>}
        {!state.accounts.length ? (
          <EmptyState>এখনো কোনো পেজ যোগ হয়নি।</EmptyState>
        ) : (
          <ul className="divide-y divide-neutral-100">
            {state.accounts.map((a) => (
              <li key={a.id} className="py-3" data-testid="so-account">
                <div className="flex items-center gap-3">
                  <Avatar src={a.avatar} p={a.platform} name={a.name} />
                  <div className="min-w-0 flex-1">
                    <p className="text-[14px] font-semibold text-neutral-900 break-words">{a.name}</p>
                    <p className="text-[12px] text-neutral-500">{PLATFORM_LABEL[a.platform]}{a.handle ? ` · @${a.handle}` : ''}</p>
                  </div>
                  <Badge tone={a.status === 'ok' ? (a.missing.length ? 'amber' : 'emerald') : 'red'}>{a.status === 'ok' ? (a.missing.length ? 'অনুমতি কম' : 'ঠিক আছে') : a.status === 'expired' ? 'আবার যোগ করুন' : 'সমস্যা'}</Badge>
                </div>
                {a.missing.length > 0 && <p className="text-[12.5px] text-amber-800 mt-1.5">Meta যে অনুমতি দেয়নি: {a.missing.map((m) => MISSING[m] || m).join(', ')} ({a.missing.join(', ')})। Meta অ্যাপে অনুমতিটি যোগ করে আবার সংযোগ দিন।</p>}
                {a.last_error && <p className="text-[12.5px] text-red-600 mt-1.5 break-words">{a.last_error}</p>}
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1.5">
                  <label className="inline-flex items-center gap-2 min-h-[40px] text-[13px] text-neutral-700">
                    <input type="checkbox" checked={a.picked} className="w-4 h-4 accent-brand-600" onChange={(e) => SocialApi.patchAccount(a.id, { picked: e.target.checked }).then(put).catch(fail)} />
                    নতুন পোস্টে আগে থেকে টিক থাকবে
                  </label>
                  <button type="button" disabled={!!busy} className="min-h-[40px] text-[13px] font-medium text-brand-700" onClick={() => { setBusy(`c${a.id}`); SocialApi.checkAccount(a.id).then(put).catch(fail).finally(() => setBusy('')) }}>{busy === `c${a.id}` ? 'দেখা হচ্ছে…' : 'সংযোগ যাচাই'}</button>
                  <button type="button" className="min-h-[40px] inline-flex items-center gap-1 text-[13px] font-medium text-red-600" onClick={() => setRemoving(a)}><IconTrash className="w-3.5 h-3.5" /> সরান</button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <PostSettings key={JSON.stringify(state.settings)} state={state} save={save} />

      <Card className="p-4">
        <button type="button" aria-expanded={setup} onClick={() => setSetup((o) => !o)} className="w-full flex items-center justify-between gap-2 min-h-[40px] text-left" data-testid="so-setup">
          <span className="text-[15px] font-semibold text-neutral-900">একবারের Meta সেটআপ</span>
          <Badge tone={state.ready ? 'emerald' : 'amber'}>{state.ready ? 'অ্যাপ বসানো আছে' : 'বাকি আছে'}</Badge>
        </button>
        {setup && <Setup state={state} saved={() => { reload(); onMsg({ kind: 'success', text: 'Meta অ্যাপ বসানো হয়েছে। এখন পেজ যোগ করুন।' }) }} save={save} fail={fail} />}
      </Card>

      {pick && <PickPages k={pick} onClose={onPicked} onDone={(n) => { onPicked(); reload(); onMsg({ kind: 'success', text: `${bnNumber(n)}টি যোগ হয়েছে।` }) }} />}
      {removing && (
        <Modal title={`${removing.name} সরাবেন?`} onClose={() => setRemoving(null)}>
          <p className="text-[13.5px] text-neutral-700 mb-4">এই পেজে আর পোস্ট যাবে না, সারিতে থাকা পোস্টগুলোও বাতিল হবে। আগে হওয়া পোস্ট ফেসবুক বা ইনস্টাগ্রামে থেকে যাবে।</p>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setRemoving(null)}>থাক</Button>
            <Button variant="destructive" onClick={() => SocialApi.removeAccount(removing.id).then(reload).catch(fail).finally(() => setRemoving(null))}>সরান</Button>
          </div>
        </Modal>
      )}
    </>
  )
}

function PickPages({ k, onClose, onDone }: { k: string; onClose: () => void; onDone: (n: number) => void }) {
  const [list, setList] = useState<{ instagram: boolean; items: SoPending[] } | null>(null)
  const [on, setOn] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  useEffect(() => {
    SocialApi.pending(k)
      .then((r) => {
        setList(r)
        setOn(r.items.length <= 2 ? r.items.map((i) => i.key) : r.items.filter((i) => i.connected).map((i) => i.key))
      })
      .catch((e) => setErr(describeError(e).message))
  }, [k])
  return (
    <Modal title="কোনগুলো যোগ করবেন?" onClose={onClose}>
      {err && <Banner kind="error">{err}</Banner>}
      {!list && !err && <Spinner />}
      {list && (
        <>
          <ul className="space-y-1 mb-4">
            {list.items.map((i) => (
              <li key={i.key}>
                <label className="flex items-center gap-3 min-h-[52px] rounded-lg px-2 hover:bg-neutral-50">
                  <input type="checkbox" data-testid="so-pick" className="w-5 h-5 accent-brand-600" checked={on.includes(i.key)} onChange={(e) => setOn(e.target.checked ? [...on, i.key] : on.filter((x) => x !== i.key))} />
                  <Avatar src={i.picture} p={i.platform} name={i.name} />
                  <span className="min-w-0">
                    <span className="block text-[14px] font-medium text-neutral-900 break-words">{i.name}</span>
                    <span className="block text-[12px] text-neutral-500">{PLATFORM_LABEL[i.platform]}{i.connected ? ' · আগে থেকে আছে, সংযোগ নতুন হবে' : ''}</span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
          {list.instagram && !list.items.some((i) => i.platform === 'instagram') && <Banner kind="info">কোনো ইনস্টাগ্রাম পাওয়া যায়নি। ইনস্টাগ্রামটি প্রফেশনাল (বিজনেস বা ক্রিয়েটর) হতে হবে আর ফেসবুক পেজের সঙ্গে যুক্ত থাকতে হবে।</Banner>}
          <Button className="w-full min-h-[44px]" disabled={busy || !on.length} data-testid="so-add" onClick={() => { setBusy(true); SocialApi.add(k, on).then((r) => onDone(r.added)).catch((e) => { setErr(describeError(e).message); setBusy(false) }) }}>
            {busy ? 'যোগ হচ্ছে…' : `যোগ করুন (${bnNumber(on.length)}টি)`}
          </Button>
        </>
      )}
    </Modal>
  )
}

function PostSettings({ state, save }: { state: SoState; save: (b: Parameters<typeof SocialApi.saveSettings>[0]) => Promise<void> }) {
  const s = state.settings
  const [comment, setComment] = useState(s.comment_text)
  const row = 'flex items-start gap-2.5 min-h-[44px] py-1.5 text-[13.5px] text-neutral-800'
  return (
    <Card className="p-4 mb-4">
      <h2 className="text-[15px] font-semibold text-neutral-900 mb-2">পোস্টের নিয়ম</h2>
      <label className={row}>
        <input type="checkbox" className="w-4 h-4 mt-1 accent-brand-600" checked={s.ask} onChange={(e) => save({ ask: e.target.checked })} />
        <span>নতুন খবর প্রকাশ করলেই “সোশ্যালে দিন” পর্দা নিজে থেকে খুলবে</span>
      </label>
      <label className={row}>
        <input type="checkbox" className="w-4 h-4 mt-1 accent-brand-600" checked={s.editors} onChange={(e) => save({ editors: e.target.checked })} data-testid="so-editors" />
        <span>এডিটররাও সোশ্যালে পোস্ট করতে পারবেন <span className="block text-[12px] text-neutral-500">পেজ যোগ-বিয়োগ ও শুভ সকাল শুধু পাবলিশারের হাতে থাকবে।</span></span>
      </label>
      <div className="grid sm:grid-cols-2 gap-x-4 mt-2">
        <Field label="খবরের লিংক সাধারণত কোথায় থাকবে">
          <select className={`${inputClass} !text-[16px] sm:!text-[14px]`} value={s.link_mode} onChange={(e) => save({ link_mode: e.target.value as SoState['settings']['link_mode'] })}>
            {(['comment', 'body', 'none'] as const).map((m) => <option key={m} value={m}>{LINK_LABEL[m]}</option>)}
          </select>
        </Field>
        <Field label="প্রথম কমেন্টের লেখা ({link} এর জায়গায় লিংক বসে)">
          <span className="flex gap-2">
            <input className={`${inputClass} !text-[16px] sm:!text-[14px]`} value={comment} onChange={(e) => setComment(e.target.value)} />
            {comment !== s.comment_text && <Button size="sm" onClick={() => save({ comment_text: comment })}>রাখুন</Button>}
          </span>
        </Field>
      </div>
    </Card>
  )
}

function CopyLine({ value }: { value: string }) {
  const [done, setDone] = useState(false)
  return (
    <span className="flex items-center gap-1.5 my-1.5">
      <code className="text-[12px] bg-neutral-50 border border-neutral-200 rounded px-2 py-1.5 break-all flex-1 min-w-0">{value}</code>
      <button type="button" aria-label="কপি করুন" className="w-10 h-10 shrink-0 rounded-lg hover:bg-neutral-100 text-neutral-600 flex items-center justify-center" onClick={() => navigator.clipboard?.writeText(value).then(() => { setDone(true); setTimeout(() => setDone(false), 1500) }).catch(() => undefined)}>
        {done ? <span className="text-[11px] text-emerald-700">হয়েছে</span> : <IconCopy className="w-4 h-4" />}
      </button>
    </span>
  )
}

function Setup({ state, saved, save, fail }: { state: SoState; saved: () => void; save: (b: Parameters<typeof SocialApi.saveSettings>[0]) => Promise<void>; fail: (e: unknown) => void }) {
  const app = state.app!
  const [id, setId] = useState(app.id)
  const [secret, setSecret] = useState('')
  const [version, setVersion] = useState(app.version)
  const [config, setConfig] = useState(state.settings.config_id || '')
  const [busy, setBusy] = useState(false)
  const li = 'pl-1 leading-relaxed'
  const steps: ReactNode[] = [
    <><a className="text-brand-700 underline font-medium" href="https://developers.facebook.com/apps" target="_blank" rel="noreferrer">developers.facebook.com/apps</a> এ যান। “ভিউ/ইনসাইট” এর জন্য অ্যাপ আগে বানানো থাকলে সেটিই খুলুন, নইলে Create app চাপুন। যিনি পেজের অ্যাডমিন, তাঁর ফেসবুক থেকে করুন।</>,
    <>Use case হিসেবে “Manage everything on your Page” নিন। ইনস্টাগ্রামেও দিতে চাইলে ইনস্টাগ্রামের use case-ও যোগ করুন।</>,
    <>Use case-এর Customize থেকে এই অনুমতিগুলোর পাশে Add চাপুন: <CopyLine value="pages_show_list, pages_read_engagement, pages_read_user_content, pages_manage_posts, pages_manage_engagement, business_management" /> ইনস্টাগ্রামের জন্য আরও: <CopyLine value="instagram_basic, instagram_content_publish, instagram_manage_comments" /></>,
    <>Facebook Login (বা Facebook Login for Business) এর Settings-এ “Valid OAuth Redirect URIs” ঘরে এই ঠিকানা বসান: <CopyLine value={app.redirect} /></>,
    <>App settings › Basic থেকে App ID ও App Secret নিয়ে নিচে বসান। ওখানেই অ্যাপের আইকন (৫১২ থেকে ১০২৪ পিক্সেল), Privacy Policy URL ও Data deletion URL দিন। দুটি URL ঘরেই সাইটের প্রাইভেসি পলিসি পাতার ঠিকানা দেওয়া যায়{app.privacy ? <>: <CopyLine value={app.privacy} /></> : '।'}</>,
    <>সবশেষে অ্যাপটি <b>Publish</b> (Live) করুন। না করলে পোস্ট শুধু আপনি দেখবেন, পাঠক দেখবেন না। প্রথম পোস্টটি লগ-আউট অবস্থায় খুলে দেখে নিন।</>,
  ]
  return (
    <div className="mt-3 text-[13.5px] text-neutral-800">
      <ol className="list-decimal pl-5 space-y-2.5 marker:font-semibold">
        {steps.map((s, i) => <li key={i} className={li}>{s}</li>)}
      </ol>
      <p className="text-[12.5px] text-neutral-500 mt-3">Meta-র পর্দার লেখা সময়ে সময়ে বদলায়, তাই বোতামের নাম একটু আলাদা হতে পারে।</p>
      <div className="grid sm:grid-cols-2 gap-x-4 mt-4">
        <Field label="App ID"><input className={`${inputClass} !text-[16px] sm:!text-[14px]`} inputMode="numeric" value={id} onChange={(e) => setId(e.target.value.trim())} autoComplete="off" data-testid="so-app-id" /></Field>
        <Field label="App Secret"><input className={`${inputClass} !text-[16px] sm:!text-[14px]`} type="password" value={secret} onChange={(e) => setSecret(e.target.value.trim())} autoComplete="new-password" placeholder={state.ready ? 'রাখা আছে, বদলাতে নতুনটি লিখুন' : ''} data-testid="so-app-secret" /></Field>
        <Field label="Graph API সংস্করণ"><input className={`${inputClass} !text-[16px] sm:!text-[14px]`} value={version} onChange={(e) => setVersion(e.target.value.trim())} /></Field>
        <Field label="Configuration ID (শুধু Facebook Login for Business হলে)"><input className={`${inputClass} !text-[16px] sm:!text-[14px]`} inputMode="numeric" value={config} onChange={(e) => setConfig(e.target.value.trim())} /></Field>
      </div>
      <Button
        className="min-h-[44px]"
        disabled={busy || !id || (!secret && !state.ready)}
        data-testid="so-save-app"
        onClick={async () => {
          setBusy(true)
          try {
            await ViApi.saveSetup({ facebook: { id, version, ...(secret ? { secret } : {}) } })
            if (config !== (state.settings.config_id || '')) await save({ config_id: config })
            setSecret('')
            saved()
          } catch (e) {
            fail(e)
          } finally {
            setBusy(false)
          }
        }}
      >
        রাখুন
      </Button>
      <p className="text-[12px] text-neutral-500 mt-2 inline-flex items-center gap-1"><PlatformMark p="facebook" className="w-3.5 h-3.5" /> এই অ্যাপ “ভিউ/ইনসাইট” এর সঙ্গে একই।</p>
    </div>
  )
}
