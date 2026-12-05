/**
 * r54 — উক্তির ভোটের ড্যাশবোর্ড: how the quote polls are doing. Counts only (the server never sends a
 * voter's name, phone or e-mail). A running poll's split is shown here for the newsroom; the site keeps it
 * hidden until the poll closes.
 */
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { QuotesApi, type QuotePollSort, type QuotePollStats, type QuoteStatItem } from '../lib/api'
import { Badge, Card, EmptyState, ErrorRetry, PageHeader, Spinner, bnNumber, inputClass } from '../components/ui'
import { IconExternalLink, IconPhoto } from '../components/Icon'
import QuoteTabs from '../components/QuoteTabs'

const RANGES = [
  [7, '৭ দিন'],
  [30, '৩০ দিন'],
  [90, '৯০ দিন'],
  [365, '১ বছর'],
] as const

const SORTS: [QuotePollSort, string][] = [
  ['votes', 'সবচেয়ে বেশি ভোট'],
  ['range', 'এই সময়ে বেশি ভোট'],
  ['recent', 'নতুন আগে'],
  ['closing', 'শিগগির শেষ হবে'],
]

const BRAND = '#025AB2'
const OTHER = '#C4161C'
const tooltipStyle = { fontSize: 12, borderRadius: 10, border: '1px solid #e5e7eb' }
const MONTHS = ['জানু', 'ফেব্রু', 'মার্চ', 'এপ্রিল', 'মে', 'জুন', 'জুলাই', 'আগস্ট', 'সেপ্টে', 'অক্টো', 'নভে', 'ডিসে']

const bnInt = (n: number) => bnNumber(Math.round(n).toLocaleString('en-IN'))
const pct = (a: number, t: number) => (t ? Math.round((a * 100) / t) : 0)
function dayLabel(ymd: string) {
  const [, m, d] = ymd.split('-').map(Number)
  return `${bnNumber(d)} ${MONTHS[m - 1] || ''}`
}
/** "রাত ৯টা" for an hour of the day (site time) */
function hourLabel(h: number) {
  const part = h < 4 ? 'রাত' : h < 6 ? 'ভোর' : h < 12 ? 'সকাল' : h < 15 ? 'দুপুর' : h < 18 ? 'বিকেল' : h < 20 ? 'সন্ধ্যা' : 'রাত'
  const h12 = h % 12 === 0 ? 12 : h % 12
  return `${part} ${bnNumber(h12)}টা`
}
function left(endsAt: string) {
  const ms = new Date(endsAt).getTime() - Date.now()
  if (ms <= 0) return 'শেষ'
  const d = Math.floor(ms / 86400000)
  if (d >= 1) return `${bnNumber(d)} দিন বাকি`
  const h = Math.max(1, Math.floor(ms / 3600000))
  return `${bnNumber(h)} ঘণ্টা বাকি`
}

export default function QuotePolls() {
  const [days, setDays] = useState(30)
  const [status, setStatus] = useState<'' | 'open' | 'closed'>('')
  const [type, setType] = useState(0)
  const [sort, setSort] = useState<QuotePollSort>('votes')
  const [page, setPage] = useState(1)
  const [data, setData] = useState<QuotePollStats | null>(null)
  const [err, setErr] = useState<unknown>(null)
  const [loading, setLoading] = useState(true)
  const [tick, setTick] = useState(0)

  useEffect(() => {
    let live = true
    setLoading(true)
    setErr(null)
    QuotesApi.polls({ days, status, type, sort, page })
      .then((d) => live && setData(d))
      .catch((e) => live && setErr(e))
      .finally(() => live && setLoading(false))
    return () => {
      live = false
    }
  }, [days, status, type, sort, page, tick])

  // a few plain sentences the newsroom can act on, worked out from the same numbers
  const glance = useMemo(() => {
    if (!data) return []
    const out: string[] = []
    const t = data.totals
    if (!t.polls) return out
    const hMax = Math.max(...data.hourly)
    if (hMax > 0) out.push(`সবচেয়ে বেশি ভোট পড়ে ${hourLabel(data.hourly.indexOf(hMax))}র দিকে, তাই নতুন ভোটের উক্তি এর একটু আগে দিন।`)
    const topType = data.by_type.find((b) => b.window > 0 && b.type_id)
    if (topType) out.push(`এই সময়ে সবচেয়ে বেশি সাড়া “${topType.name}” ধরনের উক্তিতে (${bnInt(topType.window)} ভোট)।`)
    const soon = data.items.filter((i) => i.poll && !i.poll.closed && new Date(i.poll.ends_at).getTime() - Date.now() < 86400000)
    if (soon.length) out.push(`${bnNumber(soon.length)}টি ভোট ২৪ ঘণ্টার মধ্যে শেষ হবে। শেয়ার করলে আরও ভোট পড়তে পারে।`)
    if (t.no_votes) out.push(`${bnNumber(t.no_votes)}টি উক্তিতে এখনো একটিও ভোট পড়েনি।`)
    return out
  }, [data])

  const t = data?.totals
  return (
    <div>
      <PageHeader title="উক্তি" subtitle="ভোট কোথায় কেমন পড়ছে। এখানে শুধু গণনা দেখায়, কোনো ভোটারের নাম বা নম্বর নয়।" />
      <QuoteTabs />

      <div className="flex flex-wrap items-center gap-2 mb-4" data-testid="poll-range">
        {RANGES.map(([d, l]) => (
          <button
            key={d}
            type="button"
            onClick={() => (setDays(d), setPage(1))}
            className={`rounded-full border px-3 py-1 text-[12.5px] ${days === d ? 'border-brand-600 bg-brand-50 text-brand-700 font-semibold' : 'border-neutral-200 text-neutral-600 hover:bg-neutral-50'}`}
          >
            শেষ {l}
          </button>
        ))}
        {loading && <Spinner className="ml-1" />}
      </div>

      {err ? (
        <ErrorRetry error={err} onRetry={() => setTick((n) => n + 1)} />
      ) : !data ? (
        <Spinner className="mt-10" />
      ) : !t?.polls ? (
        <EmptyState>এখনো কোনো উক্তিতে ভোট চালু নেই। উক্তি লেখার সময় “ভোট” অংশটি চালু করুন।</EmptyState>
      ) : (
        <>
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3 mb-4" data-testid="poll-kpis">
            <Kpi label={`শেষ ${bnNumber(days)} দিনে ভোট`} value={bnInt(t.votes_window)} strong />
            <Kpi label={`শেষ ${bnNumber(days)} দিনে ভোটার`} value={bnInt(t.voters)} hint="একই নম্বর একবার" />
            <Kpi label="চলমান ভোট" value={bnInt(t.open)} />
            <Kpi label="শেষ হওয়া ভোট" value={bnInt(t.closed)} />
            <Kpi label="সব সময়ের ভোট" value={bnInt(t.votes)} />
            <Kpi label="ভোট পড়েনি" value={bnInt(t.no_votes)} hint="উক্তি" />
          </div>

          {glance.length > 0 && (
            <Card className="p-4 mb-4" data-testid="poll-glance">
              <h2 className="text-[14px] font-semibold text-neutral-800 mb-2">এক নজরে</h2>
              <ul className="space-y-1 text-[13px] text-neutral-700 list-disc pl-5">
                {glance.map((g) => (
                  <li key={g}>{g}</li>
                ))}
              </ul>
            </Card>
          )}

          <div className="grid lg:grid-cols-3 gap-4 mb-4">
            <Card className="p-4 lg:col-span-2">
              <h2 className="text-[14px] font-semibold text-neutral-800">দিনে কত ভোট</h2>
              <p className="text-[12px] text-neutral-500 mb-2">সাইটের সময় অনুযায়ী, সব উক্তি মিলিয়ে</p>
              <div className="h-56" data-testid="poll-daily">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.daily.map((d) => ({ name: dayLabel(d.date), ভোট: d.votes }))} margin={{ top: 6, right: 8, bottom: 0, left: 0 }}>
                    <CartesianGrid vertical={false} stroke="#eeede8" />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#898781' }} tickLine={false} axisLine={false} interval="preserveStartEnd" minTickGap={18} />
                    <YAxis tick={{ fontSize: 11, fill: '#898781' }} tickLine={false} axisLine={false} width={40} allowDecimals={false} tickFormatter={(v) => bnNumber(Number(v))} />
                    <Tooltip contentStyle={tooltipStyle} formatter={(v) => bnInt(Number(v))} cursor={{ fill: 'rgba(0,0,0,.04)' }} />
                    <Bar dataKey="ভোট" fill={BRAND} radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
            <Card className="p-4">
              <h2 className="text-[14px] font-semibold text-neutral-800">ধরন অনুযায়ী</h2>
              <p className="text-[12px] text-neutral-500 mb-3">শেষ {bnNumber(days)} দিনের ভোট</p>
              <TypeBars rows={data.by_type} />
            </Card>
          </div>

          <Card className="p-4 mb-4">
            <h2 className="text-[14px] font-semibold text-neutral-800">কখন বেশি ভোট পড়ে</h2>
            <p className="text-[12px] text-neutral-500 mb-2">দিনের প্রতি ঘণ্টায়, শেষ {bnNumber(days)} দিন মিলিয়ে</p>
            <div className="h-44" data-testid="poll-hourly">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.hourly.map((v, h) => ({ name: hourLabel(h), ভোট: v }))} margin={{ top: 6, right: 8, bottom: 0, left: 0 }}>
                  <CartesianGrid vertical={false} stroke="#eeede8" />
                  <XAxis dataKey="name" tick={{ fontSize: 10.5, fill: '#898781' }} tickLine={false} axisLine={false} interval={2} />
                  <YAxis tick={{ fontSize: 11, fill: '#898781' }} tickLine={false} axisLine={false} width={40} allowDecimals={false} tickFormatter={(v) => bnNumber(Number(v))} />
                  <Tooltip contentStyle={tooltipStyle} formatter={(v) => bnInt(Number(v))} cursor={{ fill: 'rgba(0,0,0,.04)' }} />
                  <Bar dataKey="ভোট" fill={BRAND} radius={[4, 4, 0, 0]} maxBarSize={22} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <Card className="p-4">
            <div className="flex flex-wrap items-center gap-2 mb-3">
              <h2 className="text-[14px] font-semibold text-neutral-800 mr-auto">উক্তি ধরে ধরে</h2>
              {(
                [
                  ['', 'সব'],
                  ['open', 'চলছে'],
                  ['closed', 'শেষ'],
                ] as const
              ).map(([k, l]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => (setStatus(k), setPage(1))}
                  className={`rounded-full border px-3 py-1 text-[12.5px] ${status === k ? 'border-brand-600 bg-brand-50 text-brand-700 font-semibold' : 'border-neutral-200 text-neutral-600 hover:bg-neutral-50'}`}
                >
                  {l}
                </button>
              ))}
              <select className={`${inputClass} !w-auto !py-1.5`} value={type} onChange={(e) => (setType(Number(e.target.value)), setPage(1))} aria-label="ধরন">
                <option value={0}>সব ধরন</option>
                {data.by_type
                  .filter((b) => b.type_id)
                  .map((b) => (
                    <option key={b.type_id} value={b.type_id}>
                      {b.name}
                    </option>
                  ))}
              </select>
              <select className={`${inputClass} !w-auto !py-1.5`} value={sort} onChange={(e) => (setSort(e.target.value as QuotePollSort), setPage(1))} aria-label="সাজান" data-testid="poll-sort">
                {SORTS.map(([k, l]) => (
                  <option key={k} value={k}>
                    {l}
                  </option>
                ))}
              </select>
            </div>
            <p className="text-[11.5px] text-neutral-500 mb-3">চলমান ভোটের ভাগ শুধু এখানে দেখা যায়। সাইটে পাঠকেরা ভাগ দেখেন ভোট শেষ হলে।</p>
            {data.items.length === 0 ? (
              <EmptyState>এই বাছাইয়ে কোনো উক্তি নেই।</EmptyState>
            ) : (
              <ul className="divide-y divide-neutral-100" data-testid="poll-list">
                {data.items.map((it) => (
                  <PollRow key={it.id} it={it} days={days} />
                ))}
              </ul>
            )}
            {data.pages > 1 && (
              <div className="flex items-center justify-center gap-2 mt-4 text-[13px]">
                <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="rounded-lg border border-neutral-200 px-3 py-1.5 disabled:opacity-40">
                  আগের
                </button>
                <span className="text-neutral-500">
                  {bnNumber(page)} / {bnNumber(data.pages)}
                </span>
                <button type="button" disabled={page >= data.pages} onClick={() => setPage((p) => p + 1)} className="rounded-lg border border-neutral-200 px-3 py-1.5 disabled:opacity-40">
                  পরের
                </button>
              </div>
            )}
          </Card>
        </>
      )}
    </div>
  )
}

function Kpi({ label, value, hint, strong }: { label: string; value: string; hint?: string; strong?: boolean }) {
  return (
    <Card className="p-3.5">
      <p className={`text-[21px] font-bold leading-tight ${strong ? 'text-brand-700' : 'text-neutral-900'}`}>{value}</p>
      <p className="text-[12px] text-neutral-500 mt-0.5">
        {label}
        {hint && <span className="text-neutral-400"> · {hint}</span>}
      </p>
    </Card>
  )
}

function TypeBars({ rows }: { rows: QuotePollStats['by_type'] }) {
  const max = Math.max(1, ...rows.map((r) => r.window))
  if (!rows.length) return <p className="text-[12.5px] text-neutral-500">তথ্য নেই</p>
  return (
    <ul className="space-y-2.5" data-testid="poll-types">
      {rows.map((r) => (
        <li key={r.type_id} className="text-[12.5px]">
          <div className="flex justify-between gap-2 mb-1">
            <span className="text-neutral-700 truncate">{r.name}</span>
            <span className="text-neutral-500 shrink-0">
              {bnInt(r.window)} ভোট · {bnNumber(r.polls)}টি উক্তি
            </span>
          </div>
          <div className="h-2 rounded-full bg-neutral-100 overflow-hidden">
            <div className="h-full rounded-full" style={{ width: `${Math.max(r.window ? 3 : 0, (r.window * 100) / max)}%`, background: BRAND }} />
          </div>
        </li>
      ))}
    </ul>
  )
}

function PollRow({ it, days }: { it: QuoteStatItem; days: number }) {
  const p = it.poll!
  const pa = pct(p.ca, p.total)
  return (
    <li className="py-3.5 flex gap-3">
      <div className="w-12 h-12 rounded-full overflow-hidden bg-neutral-100 shrink-0">
        {it.photo_url ? <img src={it.photo_url} alt="" className="w-full h-full object-cover" loading="lazy" /> : null}
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-[13.5px] text-neutral-900 font-medium line-clamp-2">“{it.text}”</p>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-1 text-[12px] text-neutral-500">
          {it.speaker && <span>— {it.speaker}</span>}
          {it.type_name && <Badge>{it.type_name}</Badge>}
          {p.closed ? <Badge>শেষ</Badge> : <Badge tone="emerald">চলছে · {left(p.ends_at)}</Badge>}
        </div>
        <div className="mt-2 max-w-xl">
          {p.total ? (
            <>
              <div className="flex justify-between text-[12px] mb-1">
                <span className="font-semibold" style={{ color: BRAND }}>
                  {p.a} {bnNumber(pa)}% ({bnInt(p.ca)})
                </span>
                <span className="font-semibold" style={{ color: OTHER }}>
                  {p.b} {bnNumber(100 - pa)}% ({bnInt(p.cb)})
                </span>
              </div>
              <div className="h-2.5 rounded-full overflow-hidden flex gap-[2px] bg-white">
                {pa > 0 && <div style={{ width: `${pa}%`, background: BRAND }} className="h-full rounded-l-full" />}
                {pa < 100 && <div style={{ width: `${100 - pa}%`, background: OTHER }} className="h-full rounded-r-full" />}
              </div>
            </>
          ) : (
            <p className="text-[12px] text-neutral-500">
              {p.a} / {p.b} · এখনো ভোট পড়েনি
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-1 mt-2 text-[12px] text-neutral-600">
          <span>
            মোট <b>{bnInt(p.total)}</b> ভোট
          </span>
          <span>
            শেষ {bnNumber(days)} দিনে <b>{bnInt(p.window)}</b>
          </span>
          <span>{bnInt(it.reach.views)} বার দেখা</span>
          <span>{bnInt(it.reach.downloads)} বার কার্ড নামানো</span>
        </div>
      </div>
      <div className="flex flex-col gap-1.5 shrink-0">
        <Link to={`/app/photocard?type=quote&quote=${it.id}`} className="inline-flex items-center gap-1 rounded-lg border border-neutral-200 px-2.5 py-1.5 text-[12px] text-neutral-700 hover:bg-neutral-50">
          <IconPhoto className="w-3.5 h-3.5" /> ফটোকার্ড
        </Link>
        {it.url && (
          <a href={it.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-lg border border-neutral-200 px-2.5 py-1.5 text-[12px] text-neutral-700 hover:bg-neutral-50">
            <IconExternalLink className="w-3.5 h-3.5" /> সাইটে
          </a>
        )}
      </div>
    </li>
  )
}
