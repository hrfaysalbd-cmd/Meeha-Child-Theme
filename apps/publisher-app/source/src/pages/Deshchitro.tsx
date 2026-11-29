/**
 * দেশচিত্র — "মিহার চোখে দেশচিত্র" (publisher r49, theme 2.8.1 + plugin 1.33.0).
 *
 * Nothing is typed by hand any more. Every night after 12 a.m. the site reads the previous day's Meeha News posts
 * and builds the day itself: the type of each story from its words, the district from its area (or a district name
 * in the title), the count from the title ("দুইজন নিহত") or one per story, and the prices from the feeds.
 *
 * This page shows the status, lets the desk rebuild days, add / edit types (with the words that recognise them),
 * and set up the price feeds (RSS / JSON / web page) with a test button and a setup guide.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { DeshchitroAutoApi, describeError, type DcAutoEconomy, type DcAutoIndicator, type DcAutoStatus, type DcFeedTest } from '../lib/api'
import { Badge, Banner, Button, Card, PageHeader, Spinner, inputClass } from '../components/ui'
import { IconChevronDown, IconExternalLink, IconPlus, IconRefresh } from '../components/Icon'

const BN = '০১২৩৪৫৬৭৮৯'
const bn = (v: number | string) => String(v).replace(/[0-9]/g, (d) => BN[Number(d)])
const TONE_DOT: Record<string, string> = { bad: 'bg-red-500', warn: 'bg-amber-500', good: 'bg-emerald-500', info: 'bg-blue-500' }

/** Ready-made types the desk can add with one tap (words can be changed after). */
const PRESETS: Omit<DcAutoIndicator, 'key' | 'on'>[] = [
  { label: 'দুর্নীতি ও অনিয়ম', short: 'দুর্নীতি', icon: 'alert', tone: 'bad', kw: 'দুর্নীতি|ঘুষ|অনিয়ম|আত্মসাৎ|দুদক|জালিয়াতি' },
  { label: 'সংঘর্ষ ও সহিংসতা', short: 'সহিংসতা', icon: 'people', tone: 'bad', kw: 'সংঘর্ষ|সহিংসতা|হামলা|ভাঙচুর|সংঘাত' },
  { label: 'নিখোঁজ', short: 'নিখোঁজ', icon: 'missing', tone: 'warn', kw: 'নিখোঁজ|খোঁজ মিলছে না|সন্ধান মিলছে না' },
  { label: 'মাদক উদ্ধার', short: 'মাদক', icon: 'pill', tone: 'info', kw: 'মাদক|ইয়াবা|ফেনসিডিল|গাঁজা|হেরোইন' },
  { label: 'বজ্রপাত ও দুর্যোগ', short: 'দুর্যোগ', icon: 'bolt', tone: 'warn', kw: 'বজ্রপাত|বন্যা|ঘূর্ণিঝড়|পাহাড়ধস|ভূমিকম্প' },
  { label: 'বাল্যবিবাহ', short: 'বাল্যবিবাহ', icon: 'shield', tone: 'bad', kw: 'বাল্যবিবাহ|বাল্যবিয়ে' },
  { label: 'সাইবার অপরাধ', short: 'সাইবার', icon: 'alert', tone: 'warn', kw: 'সাইবার|হ্যাক|অনলাইনে প্রতারণা|প্রতারক চক্র' },
]

export default function Deshchitro() {
  const [st, setSt] = useState<DcAutoStatus | null>(null)
  const [inds, setInds] = useState<DcAutoIndicator[]>([])
  const [eco, setEco] = useState<DcAutoEconomy[]>([])
  const [dirty, setDirty] = useState(false)
  const [kwChanged, setKwChanged] = useState(false)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [open, setOpen] = useState<string>('')
  const [tests, setTests] = useState<Record<string, DcFeedTest | 'wait'>>({})
  const stop = useRef(false)

  const take = useCallback((s: DcAutoStatus) => {
    setSt(s)
    setInds(s.indicators.map((r) => ({ ...r })))
    setEco(s.economy.map((r) => ({ ...r })))
    setDirty(false)
  }, [])

  useEffect(() => {
    stop.current = false
    DeshchitroAutoApi.status().then(take).catch((e) => setError(describeError(e).message))
    return () => {
      stop.current = true
    }
  }, [take])

  const flash = (m: string) => {
    setNotice(m)
    setTimeout(() => setNotice(''), 6000)
  }

  const run = async (label: string, fn: () => Promise<void>) => {
    setBusy(label)
    setError('')
    try {
      await fn()
    } catch (e) {
      setError(describeError(e).message)
    } finally {
      setBusy('')
    }
  }

  const save = () =>
    run('save', async () => {
      const s = await DeshchitroAutoApi.save({ indicators: inds, economy: eco })
      take(s)
      flash('সংরক্ষণ হয়েছে। আজকের লাইভ হিসাব আর আজ রাতের হিসাব নতুন নিয়মে হবে।')
    })

  const toggle = (k: 'auto' | 'live', v: number) =>
    run(k, async () => {
      const s = await DeshchitroAutoApi.save({ [k]: v })
      setSt(s)
    })

  const rebuild = (scope: 'yesterday' | 'all') =>
    run(scope, async () => {
      let r = await DeshchitroAutoApi.rebuild(scope)
      setSt(r.status)
      if (scope === 'all') {
        // Keep going while the page is open; the server also finishes on its own in the background.
        while (!stop.current && r.status.backfill && !r.status.backfill.ended) {
          r = await DeshchitroAutoApi.rebuild('continue')
          setSt(r.status)
        }
        setKwChanged(false)
        flash('আগের সব দিনের হিসাব মিহা নিউজের খবর থেকে নতুন করে তৈরি হয়েছে।')
      } else {
        flash('গতকালের হিসাব আবার তৈরি হয়ে প্রকাশ হয়েছে।')
      }
    })

  const feeds = () =>
    run('feeds', async () => {
      const s = await DeshchitroAutoApi.runFeeds()
      setSt(s)
      setEco((cur) => cur.map((r) => ({ ...r, ...pickLive(s.economy.find((x) => x.key === r.key)) })))
      flash('সব ফিড এইমাত্র পড়া হয়েছে।')
    })

  const testFeed = async (r: DcAutoEconomy) => {
    setTests((t) => ({ ...t, [r.key]: 'wait' }))
    try {
      const res = await DeshchitroAutoApi.testFeed(r.feed, r.pick)
      setTests((t) => ({ ...t, [r.key]: res }))
    } catch (e) {
      setTests((t) => ({ ...t, [r.key]: { ok: false, err: describeError(e).message } }))
    }
  }

  const setInd = (i: number, patch: Partial<DcAutoIndicator>) => {
    setInds((cur) => cur.map((r, j) => (j === i ? { ...r, ...patch } : r)))
    setDirty(true)
    if ('kw' in patch) setKwChanged(true)
  }
  const setEcoRow = (i: number, patch: Partial<DcAutoEconomy>) => {
    setEco((cur) => cur.map((r, j) => (j === i ? { ...r, ...patch } : r)))
    setDirty(true)
  }
  const addType = (p?: (typeof PRESETS)[number]) => {
    const row: DcAutoIndicator = p ? { key: '', on: 1, ...p } : { key: '', label: '', short: '', icon: 'alert', tone: 'bad', kw: '', on: 1 }
    setInds((cur) => [...cur, row])
    setOpen(`new-${inds.length}`)
    setDirty(true)
    setKwChanged(true)
  }

  if (!st) {
    return (
      <div>
        <PageHeader title="দেশচিত্র" subtitle="মিহার চোখে দেশচিত্র" />
        {error ? <Banner kind="error">{error}</Banner> : <div className="py-16 flex justify-center"><Spinner /></div>}
      </div>
    )
  }

  const bf = st.backfill
  const running = !!bf && !bf.ended
  const have = new Set(inds.map((r) => r.label.trim()))
  const presets = PRESETS.filter((p) => !have.has(p.label))

  return (
    <div className="pb-24" data-testid="dc-auto">
      <PageHeader
        title="দেশচিত্র — মিহার চোখে"
        subtitle="হাতে লেখা লাগে না: প্রতিদিন রাত ১২টার পর আগের দিনের মিহা নিউজের খবর থেকে নিজে তৈরি ও প্রকাশ হয়"
        actions={
          st.pageUrl ? (
            <a href={st.pageUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[13px] font-semibold text-brand-600 hover:underline">
              পাতা দেখুন <IconExternalLink className="w-4 h-4" />
            </a>
          ) : undefined
        }
      />
      {error && <Banner kind="error">{error}</Banner>}
      {notice && <Banner kind="success">{notice}</Banner>}

      {/* ---------------- status */}
      <Card className="p-4 mb-4">
        <div className="flex flex-wrap items-center gap-3 justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={st.auto ? 'emerald' : 'red'}>{st.auto ? 'স্বয়ংক্রিয় চালু' : 'স্বয়ংক্রিয় বন্ধ'}</Badge>
            <Badge tone="blue">আজ এ পর্যন্ত {bn(st.todayCount)}টি খবর হিসাবে</Badge>
            {st.last && <span className="text-[12.5px] text-neutral-500">শেষবার চলেছে {st.last}</span>}
            {st.next && <span className="text-[12.5px] text-neutral-500">· পরের বার {st.next}</span>}
          </div>
          <div className="flex flex-wrap gap-2">
            <label className="inline-flex items-center gap-2 text-[13px]">
              <input type="checkbox" checked={!!st.auto} disabled={!!busy} onChange={(e) => toggle('auto', e.target.checked ? 1 : 0)} /> রাতে নিজে তৈরি
            </label>
            <label className="inline-flex items-center gap-2 text-[13px]">
              <input type="checkbox" checked={!!st.live} disabled={!!busy} onChange={(e) => toggle('live', e.target.checked ? 1 : 0)} /> আজকের লাইভ অংশ
            </label>
          </div>
        </div>
        <div className="flex flex-wrap gap-2 mt-3">
          <Button size="sm" onClick={() => rebuild('yesterday')} disabled={!!busy} data-testid="dc-rebuild-yday">
            {busy === 'yesterday' ? <Spinner className="w-4 h-4" /> : <IconRefresh className="w-4 h-4" />} গতকাল আবার তৈরি করুন
          </Button>
          <Button size="sm" variant="secondary" onClick={() => rebuild('all')} disabled={!!busy} data-testid="dc-rebuild-all">
            {busy === 'all' ? <Spinner className="w-4 h-4" /> : <IconRefresh className="w-4 h-4" />} আগের সব দিন আবার তৈরি করুন
          </Button>
        </div>
        {bf && (
          <div className="mt-3">
            <div className="flex justify-between text-[12.5px] text-neutral-600 mb-1">
              <span>
                আগের দিনগুলো ({bn(bf.from)} থেকে {bn(bf.to)}): {bn(bf.done)}/{bn(bf.total)} দিন {running ? 'চলছে…' : 'শেষ'}
              </span>
              <span>{bn(bf.counted)}টি খবর গোনা হয়েছে</span>
            </div>
            <div className="h-2 rounded-full bg-neutral-100 overflow-hidden">
              <div className="h-full bg-brand-600 transition-all" style={{ width: `${bf.total ? Math.round((bf.done / bf.total) * 100) : 0}%` }} />
            </div>
          </div>
        )}
        {st.backup && (
          <p className="mt-2 text-[12px] text-neutral-500">আগে হাতে লেখা {bn(st.backup.rows)} দিনের হিসাবের কপি সাইটে রাখা আছে ({st.backup.at})।</p>
        )}
        {kwChanged && !dirty && (
          <p className="mt-2 text-[12.5px] text-amber-700">ধরন বা শব্দ বদলেছে। আগের দিনগুলোও নতুন শব্দে হিসাব করতে "আগের সব দিন আবার তৈরি করুন" চাপুন।</p>
        )}
        {st.days.length > 0 && (
          <details className="mt-3">
            <summary className="cursor-pointer text-[13px] font-semibold text-neutral-700">শেষ কয়েক দিন</summary>
            <ul className="mt-2 divide-y divide-neutral-100 text-[13px]">
              {st.days.map((d) => (
                <li key={d.day} className="py-1.5 flex justify-between gap-3">
                  <span>{d.label}</span>
                  <span className="text-neutral-500">{d.n ? `${bn(d.n)}টি খবর` : 'খবর নেই (লুকানো)'} · {d.at}</span>
                </li>
              ))}
            </ul>
          </details>
        )}
      </Card>

      {/* ---------------- types */}
      <Card className="p-4 mb-4">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
          <h2 className="text-[15px] font-bold text-neutral-900">ধরন (কী কী গোনা হবে)</h2>
          <Button size="sm" variant="ghost" onClick={() => addType()} data-testid="dc-add-type">
            <IconPlus className="w-4 h-4" /> নিজের ধরন যোগ করুন
          </Button>
        </div>
        <p className="text-[12.5px] text-neutral-500 mb-3">
          খবরের শিরোনাম বা সারাংশে কোনো ধরনের "শব্দ" থাকলে খবরটি সেই ধরনে যায়। শব্দগুলো | বা কমা দিয়ে আলাদা করুন। কোনো ধরন বাদ দিতে মুছবেন না, টিক তুলে দিন — পুরোনো দিনের হিসাব তাতে থেকে যায়।
        </p>
        {presets.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mb-3">
            <span className="text-[12px] text-neutral-500 self-center">এক চাপে যোগ:</span>
            {presets.map((p) => (
              <button key={p.label} type="button" onClick={() => addType(p)} className="text-[12.5px] px-2.5 py-1 rounded-full border border-neutral-200 hover:border-brand-500 hover:text-brand-600">
                + {p.short}
              </button>
            ))}
          </div>
        )}
        <ul className="divide-y divide-neutral-100">
          {inds.map((r, i) => {
            const id = r.key || `new-${i}`
            const isOpen = open === id
            const words = r.kw.split(/[|,\n]+/).map((w) => w.trim()).filter(Boolean)
            return (
              <li key={id} className="py-2">
                <div className="flex items-center gap-2">
                  <input type="checkbox" checked={!!r.on} onChange={(e) => setInd(i, { on: e.target.checked ? 1 : 0 })} aria-label="চালু" />
                  <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${TONE_DOT[r.tone] || 'bg-neutral-400'}`} />
                  <button type="button" className="flex-1 min-w-0 text-left" onClick={() => setOpen(isOpen ? '' : id)}>
                    <span className={`text-[13.5px] font-semibold ${r.on ? 'text-neutral-900' : 'text-neutral-400 line-through'}`}>{r.label || 'নতুন ধরন'}</span>
                    <span className="block text-[12px] text-neutral-500 truncate">{words.length ? words.join(', ') : 'শব্দ নেই — খবর থেকে গোনা হবে না'}</span>
                  </button>
                  {!r.key && <Badge tone="amber">নতুন</Badge>}
                  <IconChevronDown className={`w-4 h-4 text-neutral-400 transition ${isOpen ? 'rotate-180' : ''}`} />
                </div>
                {isOpen && (
                  <div className="grid sm:grid-cols-2 gap-2 mt-2 pl-6">
                    <label className="text-[12px] text-neutral-600">
                      পুরো নাম
                      <input className={inputClass} value={r.label} onChange={(e) => setInd(i, { label: e.target.value })} placeholder="যেমন: দুর্নীতি ও অনিয়ম" />
                    </label>
                    <label className="text-[12px] text-neutral-600">
                      ছোট নাম (ম্যাপ ও কার্ডে)
                      <input className={inputClass} value={r.short} maxLength={18} onChange={(e) => setInd(i, { short: e.target.value })} />
                    </label>
                    <label className="text-[12px] text-neutral-600">
                      চিহ্ন
                      <select className={inputClass} value={r.icon} onChange={(e) => setInd(i, { icon: e.target.value })}>
                        {Object.entries(st.icons).map(([k, l]) => (
                          <option key={k} value={k}>{l}</option>
                        ))}
                      </select>
                    </label>
                    <label className="text-[12px] text-neutral-600">
                      রং
                      <select className={inputClass} value={r.tone} onChange={(e) => setInd(i, { tone: e.target.value as DcAutoIndicator['tone'] })}>
                        {Object.entries(st.tones).map(([k, l]) => (
                          <option key={k} value={k}>{l}</option>
                        ))}
                      </select>
                    </label>
                    <label className="text-[12px] text-neutral-600 sm:col-span-2">
                      খবর চেনার শব্দ
                      <textarea className={inputClass} rows={2} value={r.kw.split('|').join(', ')} onChange={(e) => setInd(i, { kw: e.target.value })} placeholder="যেমন: দুর্নীতি, ঘুষ, আত্মসাৎ" />
                    </label>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      </Card>

      {/* ---------------- prices */}
      <Card className="p-4 mb-4">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
          <h2 className="text-[15px] font-bold text-neutral-900">দর-দাম — ফিড থেকে নিজে</h2>
          <Button size="sm" variant="secondary" onClick={feeds} disabled={!!busy} data-testid="dc-feeds-run">
            {busy === 'feeds' ? <Spinner className="w-4 h-4" /> : <IconRefresh className="w-4 h-4" />} এখনই সব ফিড পড়ুন
          </Button>
        </div>
        <p className="text-[12.5px] text-neutral-500 mb-3">প্রতি ঘণ্টায় সাইট নিজে ফিড পড়ে। দিনের শেষ ঠিক মানটিই সেই দিনের দাম। ফিড না থাকলে সেই দাম পাতায় খালি থাকে, আন্দাজে বসানো হয় না।</p>
        <FeedGuide />
        <ul className="divide-y divide-neutral-100 mt-3">
          {eco.map((r, i) => {
            const t = tests[r.key]
            return (
              <li key={r.key} className="py-2.5" data-testid={`dc-eco-${r.key}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[13.5px] font-semibold text-neutral-900">
                    {r.label} <span className="font-normal text-[12px] text-neutral-400">· {st.groups[r.group] || r.group}</span>
                  </span>
                  <span className="text-[12.5px]">
                    {r.live !== null && r.live !== undefined ? (
                      <span className="text-neutral-700">সর্বশেষ <b>{bn(r.live)}</b> {r.unit} <span className="text-neutral-400">({r.liveAt})</span></span>
                    ) : (
                      <span className="text-neutral-400">{r.feed ? 'এখনো পড়া হয়নি' : 'ফিড নেই'}</span>
                    )}
                  </span>
                </div>
                {r.liveErr && <p className="text-[12px] text-red-600 mt-0.5">{r.liveErr}</p>}
                <div className="grid sm:grid-cols-[1fr_200px_auto] gap-2 mt-1.5">
                  <input className={inputClass} value={r.feed} onChange={(e) => setEcoRow(i, { feed: e.target.value.trim() })} placeholder="ফিড লিংক: https://… (RSS, JSON বা ওয়েব পাতা)" inputMode="url" />
                  <input className={inputClass} value={r.pick} onChange={(e) => setEcoRow(i, { pick: e.target.value })} placeholder="কোথা থেকে নেবে" />
                  <Button size="sm" variant="secondary" disabled={!r.feed || t === 'wait'} onClick={() => testFeed(r)}>
                    {t === 'wait' ? <Spinner className="w-4 h-4" /> : null} পরীক্ষা করুন
                  </Button>
                </div>
                {t && t !== 'wait' && (
                  <div className={`mt-1.5 rounded-lg px-3 py-2 text-[12.5px] ${t.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-700'}`}>
                    {t.ok ? (
                      <>
                        পাওয়া মান: <b>{bn(Math.round((t.value || 0) * 10000) / 10000)}</b>
                        {t.near ? <span className="block text-emerald-700/80">আশপাশের লেখা: {t.near}</span> : null}
                        <span className="block">ঠিক থাকলে নিচে "সংরক্ষণ" চাপুন।</span>
                      </>
                    ) : (
                      <>
                        {t.err}
                        {t.sample ? <span className="block text-red-600/80 mt-1">ফিডের শুরুর লেখা: {t.sample.slice(0, 200)}…</span> : null}
                      </>
                    )}
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      </Card>

      {dirty && (
        <div className="fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur border-t border-neutral-200 px-4 py-3 flex items-center justify-end gap-2 lg:pl-72">
          <span className="text-[12.5px] text-neutral-500 mr-auto">পরিবর্তন সংরক্ষণ হয়নি</span>
          <Button variant="secondary" onClick={() => take(st)} disabled={!!busy}>বাতিল</Button>
          <Button onClick={save} disabled={!!busy} data-testid="dc-save">
            {busy === 'save' ? <Spinner className="w-4 h-4" /> : null} সংরক্ষণ করুন
          </Button>
        </div>
      )}
    </div>
  )
}

const pickLive = (r?: DcAutoEconomy) => (r ? { live: r.live, liveAt: r.liveAt, liveErr: r.liveErr } : {})

/** Setup guide for the price feeds (plain words, no links we have not checked). */
function FeedGuide() {
  return (
    <details className="rounded-xl border border-blue-100 bg-blue-50/60 px-3.5 py-2.5 text-[13px] text-neutral-700" data-testid="dc-feed-guide">
      <summary className="cursor-pointer font-semibold text-blue-800">সেটাপ গাইড — দর-দামের ফিড কীভাবে বসাবেন</summary>
      <ol className="list-decimal pl-5 mt-2 space-y-1.5">
        <li>
          যে সাইটে দামটি নিয়মিত প্রকাশ হয়, তার একটি লিংক নিন। তিন রকম লিংক চলে: <b>RSS/Atom ফিড</b>, <b>JSON</b> (এপিআই), অথবা <b>সাধারণ ওয়েব পাতা</b> যেখানে দামটি লেখা থাকে।
        </li>
        <li>লিংকটি "ফিড লিংক" ঘরে বসান। একই লিংক একাধিক দামে দেওয়া যায় (যেমন একটি মুদ্রা-পাতা থেকে ডলার, ইউরো, পাউন্ড)।</li>
        <li>
          "কোথা থেকে নেবে" ঘরে লিখুন:
          <ul className="list-disc pl-5 mt-1 space-y-1">
            <li>
              <b>ওয়েব পাতা বা RSS:</b> দামের ঠিক আগে যে লেখা থাকে, যেমন <code>২২ ক্যারেট</code> বা <code>DSEX</code>। ওই লেখার পরের প্রথম সংখ্যাটি নেওয়া হয়; দ্বিতীয় সংখ্যা চাইলে শেষে <code>#2</code> লিখুন (যেমন <code>২২ ক্যারেট #2</code>)।
            </li>
            <li>
              <b>JSON:</b> মানের পথ, যেমন <code>rates.BDT</code> বা <code>data[0].price</code>। যে এপিআই ডলারের হিসাবে সব মুদ্রা দেয়, সেখানে ইউরোর টাকায় দাম: <code>rates.BDT / rates.EUR</code>।
            </li>
          </ul>
        </li>
        <li>"পরীক্ষা করুন" চাপুন। পাওয়া মান আর তার আশপাশের লেখা দেখাবে; ঠিক থাকলে "সংরক্ষণ করুন"।</li>
        <li>এরপর সাইট প্রতি ঘণ্টায় নিজে পড়বে। আগের মানের চেয়ে হঠাৎ অর্ধেকের বেশি বদলালে পরপর তিনবার একই না আসা পর্যন্ত নেওয়া হয় না, যাতে ভুল সংখ্যা না বসে।</li>
      </ol>
      <p className="mt-2 text-[12.5px] text-neutral-600">
        সাধারণত দাম যেখান থেকে আসে: বিনিময় হার — বাংলাদেশ ব্যাংক বা কোনো মুদ্রা-এপিআই; সোনা — বাজুস; ডিএসইএক্স — ঢাকা স্টক এক্সচেঞ্জ; বাজারদর — টিসিবি। এসব সাইটের ঠিক কোন পাতায় দামটি পাওয়া যায়, তা আমরা এখান থেকে যাচাই করতে পারিনি; লিংক বসিয়ে "পরীক্ষা করুন" দিয়ে মিলিয়ে নিন, আর সাইটের ব্যবহারের শর্ত মেনে চলুন।
      </p>
      <p className="mt-1 text-[12.5px] text-neutral-600">যে পাতায় দাম পরে জাভাস্ক্রিপ্ট দিয়ে আসে (পাতার উৎসে সংখ্যাটি থাকে না), সেটি কাজ করবে না — তখন ওই সাইটের RSS বা JSON লিংক খুঁজুন।</p>
    </details>
  )
}
