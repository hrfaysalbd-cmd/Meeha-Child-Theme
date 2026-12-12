import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { InterviewsApi, type Interview, type IvSession } from '../lib/api'
import { Badge, Button, Card, EmptyState, ErrorRetry, PageHeader, Spinner, bnNumber, inputClass } from '../components/ui'
import { IconMessage, IconMicrophone, IconPlus, IconSearch } from '../components/Icon'
import { IvFace } from '../components/interview/IvThread'

/**
 * r54 (site r56) — সাক্ষাৎকার: what guests sent in (online forms) and the live interviews, plus the
 * forms themselves. Publisher and Editor only (Hafiz); correspondents get it only when the
 * publisher turns it on in Settings.
 */

export const IV_STATUS: Record<IvSession['status'], { label: string; tone: 'blue' | 'amber' | 'emerald' | 'neutral' | 'red' }> = {
  answering: { label: 'উত্তর দিচ্ছেন', tone: 'amber' },
  submitted: { label: 'জমা পড়েছে', tone: 'blue' },
  waiting: { label: 'অতিথির অপেক্ষায়', tone: 'amber' },
  live: { label: 'লাইভ চলছে', tone: 'red' },
  ended: { label: 'শেষ হয়েছে', tone: 'neutral' },
}
export const IV_REVIEW: Record<IvSession['review'], { label: string; tone: 'blue' | 'emerald' | 'neutral' }> = {
  new: { label: 'নতুন', tone: 'blue' },
  approved: { label: 'অনুমোদিত', tone: 'emerald' },
  rejected: { label: 'বাতিল', tone: 'neutral' },
}

export default function Interviews() {
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') === 'forms' ? 'forms' : 'sessions'
  const setTab = (t: string) => setParams(t === 'forms' ? { tab: 'forms' } : {}, { replace: true })
  return (
    <div>
      <PageHeader
        title="সাক্ষাৎকার"
        subtitle="অনলাইন ফর্মে প্রশ্ন পাঠান বা চ্যাটের মতো লাইভ সাক্ষাৎকার নিন; ওয়েবসাইটে দুটোই একই নকশায় বসে।"
        actions={
          <div className="flex flex-wrap gap-2">
            <Link to="/app/interviews/new?kind=form" className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 text-white px-3.5 py-2 text-[13px] font-semibold hover:bg-brand-700">
              <IconPlus className="w-4 h-4" /> অনলাইন ফর্ম
            </Link>
            <Link to="/app/interviews/new?kind=live" className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 text-white px-3.5 py-2 text-[13px] font-semibold hover:bg-red-700">
              <IconMicrophone className="w-4 h-4" /> লাইভ সাক্ষাৎকার
            </Link>
          </div>
        }
      />
      <div className="flex gap-1 border-b border-neutral-200 mb-4">
        {[
          ['sessions', 'জমা পড়া ও লাইভ'],
          ['forms', 'ফর্ম ও লিংক'],
        ].map(([k, l]) => (
          <button
            key={k}
            onClick={() => setTab(k)}
            className={`px-4 py-2 text-[13.5px] font-semibold border-b-2 -mb-px ${tab === k ? 'border-brand-600 text-neutral-900' : 'border-transparent text-neutral-500 hover:text-neutral-800'}`}
          >
            {l}
          </button>
        ))}
      </div>
      {tab === 'forms' ? <FormsList /> : <SessionsList />}
    </div>
  )
}

function SessionsList() {
  const [review, setReview] = useState('')
  const [kind, setKind] = useState('')
  const [search, setSearch] = useState('')
  const [data, setData] = useState<IvSession[] | null>(null)
  const [err, setErr] = useState<unknown>(null)
  const load = useCallback(() => {
    setErr(null)
    InterviewsApi.sessions({ review, kind, search, done: true })
      .then((r) => setData(r.items))
      .catch(setErr)
  }, [review, kind, search])
  useEffect(() => {
    load()
  }, [load])

  const chip = (on: boolean) =>
    `px-3 py-1.5 rounded-full text-[12.5px] font-medium border ${on ? 'bg-neutral-900 text-white border-neutral-900' : 'bg-white text-neutral-700 border-neutral-200 hover:border-neutral-400'}`
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 mb-3">
        {[
          ['', 'সব'],
          ['new', 'নতুন'],
          ['approved', 'অনুমোদিত'],
          ['rejected', 'বাতিল'],
        ].map(([k, l]) => (
          <button key={k || 'all'} className={chip(review === k)} onClick={() => setReview(k)}>
            {l}
          </button>
        ))}
        <span className="w-px h-5 bg-neutral-200 mx-1" />
        {[
          ['', 'দুটোই'],
          ['form', 'অনলাইন'],
          ['live', 'লাইভ'],
        ].map(([k, l]) => (
          <button key={k || 'both'} className={chip(kind === k)} onClick={() => setKind(k)}>
            {l}
          </button>
        ))}
        <form
          className="relative ml-auto w-full sm:w-64"
          onSubmit={(e) => {
            e.preventDefault()
            setSearch(((e.currentTarget.elements.namedItem('q') as HTMLInputElement).value || '').trim())
          }}
        >
          <IconSearch className="w-4 h-4 absolute left-2.5 top-2.5 text-neutral-400" />
          <input name="q" className={`${inputClass} pl-8`} placeholder="নাম, শিরোনাম বা আইডি" />
        </form>
      </div>
      <Card className="overflow-hidden">
        {err ? (
          <ErrorRetry error={err} onRetry={load} />
        ) : !data ? (
          <Spinner className="my-10" />
        ) : !data.length ? (
          <EmptyState>এখনো কোনো সাক্ষাৎকার আসেনি। "অনলাইন ফর্ম" বানিয়ে লিংকটি অতিথিকে পাঠান।</EmptyState>
        ) : (
          <ul className="divide-y divide-neutral-100">
            {data.map((s) => (
              <li key={s.id}>
                <Link to={`/app/interviews/session/${s.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-neutral-50">
                  <IvFace url={s.guest.photo?.url} name={s.guest.name} size={42} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {s.unread && <span className="w-2 h-2 rounded-full bg-brand-600" aria-label="পড়া হয়নি" />}
                      <b className={`text-[14px] ${s.unread ? 'text-neutral-900' : 'text-neutral-800'}`}>{s.guest.name || 'অতিথি'}</b>
                      {s.guest.role && <span className="text-[12px] text-neutral-500 truncate">· {s.guest.role}</span>}
                    </div>
                    <p className="text-[12.5px] text-neutral-600 truncate">{s.iv_title}</p>
                    <div className="flex items-center gap-1.5 flex-wrap mt-1">
                      <Badge tone={s.kind === 'live' ? 'red' : 'blue'}>{s.kind === 'live' ? 'লাইভ' : 'অনলাইন'}</Badge>
                      <Badge tone={IV_STATUS[s.status].tone}>{IV_STATUS[s.status].label}</Badge>
                      <Badge tone={IV_REVIEW[s.review].tone}>{IV_REVIEW[s.review].label}</Badge>
                      {s.public && <Badge tone="emerald">সাইটে দেখানো যায়</Badge>}
                      <span className="text-[11.5px] text-neutral-400">আইডি {bnNumber(s.id)} · {s.kind === 'form' ? `${bnNumber(s.answers)}টি উত্তর · ` : ''}{s.when_bn}</span>
                    </div>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  )
}

function FormsList() {
  const navigate = useNavigate()
  const [data, setData] = useState<Interview[] | null>(null)
  const [err, setErr] = useState<unknown>(null)
  const load = useCallback(() => {
    setErr(null)
    InterviewsApi.list()
      .then((r) => setData(r.items))
      .catch(setErr)
  }, [])
  useEffect(() => {
    load()
  }, [load])
  if (err) return <ErrorRetry error={err} onRetry={load} />
  if (!data) return <Spinner className="my-10" />
  if (!data.length)
    return (
      <Card className="p-6 text-center">
        <p className="text-[14px] text-neutral-600 mb-3">কোনো সাক্ষাৎকার ফর্ম নেই।</p>
        <Button onClick={() => navigate('/app/interviews/new?kind=form')}>
          <IconPlus className="w-4 h-4" /> প্রথম ফর্ম বানান
        </Button>
      </Card>
    )
  return (
    <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3">
      {data.map((iv) => (
        <Link key={iv.id} to={iv.kind === 'live' && iv.session_id ? `/app/interviews/session/${iv.session_id}` : `/app/interviews/${iv.id}`} className="block">
          <Card className="p-4 h-full hover:border-brand-300 hover:shadow-sm transition">
            <div className="flex items-center gap-1.5 mb-2">
              {iv.kind === 'live' ? <IconMicrophone className="w-4 h-4 text-red-600" /> : <IconMessage className="w-4 h-4 text-brand-600" />}
              <span className="text-[12px] font-semibold text-neutral-500">{iv.kind === 'live' ? 'লাইভ সাক্ষাৎকার' : 'অনলাইন ফর্ম'}</span>
              <span className="ml-auto">
                {iv.kind === 'live' ? (
                  <Badge tone={iv.live_status === 'live' ? 'red' : iv.live_status === 'ended' ? 'neutral' : 'amber'}>{IV_STATUS[(iv.live_status || 'waiting') as IvSession['status']].label}</Badge>
                ) : (
                  <Badge tone={iv.open ? 'emerald' : 'neutral'}>{iv.open ? 'খোলা' : 'বন্ধ'}</Badge>
                )}
              </span>
            </div>
            <p className="font-bold text-[15px] text-neutral-900 leading-snug mb-1.5">{iv.title}</p>
            <p className="text-[12px] text-neutral-500">
              {iv.kind === 'form' ? `${bnNumber(iv.questions.length)}টি প্রশ্ন · ${bnNumber(iv.done ?? 0)}টি জমা` : `প্রস্তুত প্রশ্ন ${bnNumber(iv.questions.length)}টি`}
              {iv.unread ? ` · ${bnNumber(iv.unread)}টি নতুন` : ''} · {iv.host.name}
            </p>
          </Card>
        </Link>
      ))}
    </div>
  )
}
