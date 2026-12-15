import { useEffect, useMemo, useState } from 'react'
import { LedgerApi, ApiError, type LedgerEntry, type PayoutMethod, type WithdrawRequest } from '../lib/api'
import { useOptionalNotifications } from '../lib/notifications'
import { Banner, Button, ErrorRetry, Spinner, bnDate, bnNumber, inputClass } from '../components/ui'
import { MethodForm, MethodMark, SavedMethod, methodInfo } from '../components/Wallet'

/**
 * r62 — আয় as a payment-app wallet: balance card, saved payout account, a 3-step withdraw
 * (amount → review → done), a live tracker for the open request, and one history list
 * (income + withdrawals). Reloads when a payment notification arrives.
 */

const typeLabel: Record<string, string> = {
  honorarium: 'সম্মানী',
  commission: 'কমিশন',
  bonus: 'বোনাস',
  adjustment: 'সমন্বয়',
  post_payment: 'পোস্ট পেমেন্ট',
  video_payment: 'ভিডিও পেমেন্ট',
  video: 'ভিডিও পেমেন্ট',
  view_bonus: 'ভিউ-স্ল্যাব বোনাস',
  salary: 'মাসিক স্যালারি',
  idcard_fee: 'আইডি কার্ড ফি',
  assignment: 'কাজের সম্মানী',
  travel: 'যাতায়াত ভাতা',
}

const W_STATUS: Record<string, { label: string; cls: string }> = {
  pending: { label: 'অপেক্ষমাণ', cls: 'bg-amber-50 text-amber-700' },
  processing: { label: 'পাঠানো হচ্ছে', cls: 'bg-sky-50 text-sky-700' },
  paid: { label: 'পাঠানো হয়েছে', cls: 'bg-emerald-50 text-emerald-700' },
  rejected: { label: 'বাতিল', cls: 'bg-red-50 text-red-700' },
  cancelled: { label: 'আপনি বাতিল করেছেন', cls: 'bg-neutral-100 text-neutral-500' },
}

async function copyText(t: string) {
  try {
    await navigator.clipboard.writeText(t)
  } catch {
    const ta = document.createElement('textarea')
    ta.value = t
    document.body.appendChild(ta)
    ta.select()
    document.execCommand('copy')
    document.body.removeChild(ta)
  }
}

function Tracker({ r, onCancel, busy }: { r: WithdrawRequest; onCancel: () => void; busy: boolean }) {
  const steps = ['রিকোয়েস্ট পাঠানো', 'টাকা পাঠানো হচ্ছে', 'পৌঁছে গেছে']
  const at = r.status === 'pending' ? 0 : r.status === 'processing' ? 1 : 2
  const m = methodInfo(r.method)
  return (
    <div className="rounded-2xl border border-sky-100 bg-sky-50/50 p-4 mb-5" data-testid="wd-tracker">
      <div className="flex items-center justify-between mb-3">
        <p className="text-[13px] font-semibold text-neutral-800">চলমান উইথড্র</p>
        <p className="text-[18px] font-bold text-neutral-900">৳ {bnNumber(Number(r.amount))}</p>
      </div>
      <ol className="flex items-start">
        {steps.map((s, i) => (
          <li key={s} className="flex-1 flex flex-col items-center text-center relative">
            {i > 0 && <span className={`absolute top-3 right-1/2 w-full h-0.5 ${i <= at ? 'bg-brand-600' : 'bg-neutral-200'}`} />}
            <span
              className={`relative z-10 w-6 h-6 rounded-full flex items-center justify-center text-[12px] font-bold ${
                i < at ? 'bg-brand-600 text-white' : i === at ? 'bg-brand-600 text-white ring-4 ring-brand-100' : 'bg-neutral-200 text-neutral-500'
              }`}
            >
              {i < at ? '✓' : bnNumber(i + 1)}
            </span>
            <span className={`mt-1.5 text-[11.5px] leading-tight ${i <= at ? 'text-neutral-800 font-medium' : 'text-neutral-400'}`}>{s}</span>
          </li>
        ))}
      </ol>
      <p className="mt-3 text-[12px] text-neutral-500">
        {m.label} ····{r.account_last4} · {bnDate(r.created_at)}
      </p>
      {r.status === 'pending' && (
        <button type="button" disabled={busy} onClick={onCancel} className="mt-2 text-[12.5px] font-semibold text-red-600">
          {busy ? 'বাতিল হচ্ছে…' : 'রিকোয়েস্ট বাতিল করুন'}
        </button>
      )}
    </div>
  )
}

type Row =
  | { kind: 'in'; at: string; e: LedgerEntry }
  | { kind: 'out'; at: string; w: WithdrawRequest }

export default function Earn() {
  const notif = useOptionalNotifications()
  const [balance, setBalance] = useState(0)
  const [entries, setEntries] = useState<LedgerEntry[]>([])
  const [requests, setRequests] = useState<WithdrawRequest[]>([])
  const [pm, setPm] = useState<PayoutMethod | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<unknown>(null)

  const [step, setStep] = useState<'' | 'method' | 'amount' | 'review' | 'done'>('')
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [cancelBusy, setCancelBusy] = useState(false)
  const [filter, setFilter] = useState<'all' | 'in' | 'out'>('all')
  const [copied, setCopied] = useState('')

  async function loadAll() {
    const [earnings, method, reqs] = await Promise.all([LedgerApi.earnings(), LedgerApi.getMethod(), LedgerApi.listWithdrawRequests()])
    setBalance(earnings.available_balance)
    setEntries(earnings.entries)
    setPm(method)
    setRequests(reqs)
  }

  function load() {
    setLoading(true)
    setLoadError(null)
    loadAll()
      .catch((err) => setLoadError(err ?? new Error('unknown')))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    load()
  }, [])

  // A payment / withdraw notification arrived → refresh right away.
  useEffect(() => {
    if (notif && notif.version > 0) loadAll().catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [notif?.version])

  useEffect(() => {
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') loadAll().catch(() => {})
    }, 60_000)
    return () => clearInterval(interval)
  }, [])

  const open = requests.find((r) => r.status === 'pending' || r.status === 'processing')
  const monthKey = new Date().toISOString().slice(0, 7)
  const stats = useMemo(() => {
    let month = 0
    let waiting = 0
    let paidOut = 0
    for (const e of entries) {
      if (e.status === 'pending') waiting += Number(e.amount)
      else if (e.created_at.slice(0, 7) === monthKey && Number(e.amount) > 0) month += Number(e.amount)
    }
    for (const r of requests) if (r.status === 'paid') paidOut += Number(r.amount)
    return { month, waiting, paidOut }
  }, [entries, requests, monthKey])

  const rows: Row[] = useMemo(() => {
    const list: Row[] = []
    if (filter !== 'out') for (const e of entries) list.push({ kind: 'in', at: e.created_at, e })
    if (filter !== 'in') for (const w of requests) list.push({ kind: 'out', at: w.created_at, w })
    return list.sort((a, b) => (a.at < b.at ? 1 : -1))
  }, [entries, requests, filter])

  function startWithdraw() {
    setError('')
    setAmount('')
    setNote('')
    setStep(pm?.configured ? 'amount' : 'method')
  }

  function toReview() {
    setError('')
    const amt = Number(amount)
    if (!amt || amt <= 0) return setError('সঠিক পরিমাণ লিখুন।')
    if (amt > balance) return setError('উপলব্ধ ব্যালেন্সের চেয়ে বেশি লেখা হয়েছে।')
    setStep('review')
  }

  async function confirm() {
    setSubmitting(true)
    setError('')
    try {
      await LedgerApi.requestWithdraw(Number(amount), note.trim())
      setStep('done')
      await loadAll()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'রিকোয়েস্ট পাঠানো যায়নি।')
    } finally {
      setSubmitting(false)
    }
  }

  async function cancelOpen() {
    if (!open || !window.confirm('এই উইথড্র রিকোয়েস্ট বাতিল করবেন? টাকা ব্যালেন্সে ফেরত আসবে।')) return
    setCancelBusy(true)
    try {
      await LedgerApi.cancelWithdraw(open.id)
      await loadAll()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'বাতিল করা যায়নি।')
    } finally {
      setCancelBusy(false)
    }
  }

  if (loading) return <Spinner className="mt-10" />
  if (loadError != null) return <ErrorRetry error={loadError} onRetry={load} />

  const quick = [500, 1000, 2000].filter((q) => q < balance)

  return (
    <div className="px-5 pt-5 pb-6" data-testid="wallet">
      <h1 className="text-[18px] font-bold text-neutral-900 mb-4">আয় ও পেমেন্ট</h1>

      {/* Balance card */}
      <div className="relative overflow-hidden rounded-3xl p-5 mb-4 text-white shadow-lg" style={{ background: 'linear-gradient(135deg,#7f1d1d 0%,#b91c1c 55%,#e0453a 100%)' }}>
        <span className="pointer-events-none absolute -right-10 -top-10 w-40 h-40 rounded-full bg-white/10" />
        <span className="pointer-events-none absolute -right-2 bottom-[-50px] w-32 h-32 rounded-full bg-white/10" />
        <p className="text-[12.5px] opacity-85">উত্তোলনযোগ্য ব্যালেন্স</p>
        <p className="text-[32px] font-bold leading-tight mb-1" data-testid="balance">৳ {bnNumber(balance.toFixed(2))}</p>
        {stats.waiting > 0 && <p className="text-[12px] opacity-85 mb-3">নিশ্চিতের অপেক্ষায় আরও ৳ {bnNumber(Math.round(stats.waiting))}</p>}
        <button
          onClick={startWithdraw}
          disabled={!!open || balance <= 0}
          className="mt-2 w-full bg-white text-brand-700 rounded-2xl py-3 text-[15px] font-bold active:scale-[0.98] transition disabled:opacity-60"
          data-testid="withdraw-btn"
        >
          {open ? 'একটি উইথড্র চলছে' : 'টাকা তুলুন'}
        </button>
      </div>

      <div className="grid grid-cols-2 gap-2.5 mb-4">
        <div className="rounded-2xl border border-neutral-100 p-3">
          <p className="text-[11.5px] text-neutral-500">এ মাসের আয়</p>
          <p className="text-[16px] font-bold text-neutral-900">৳ {bnNumber(Math.round(stats.month))}</p>
        </div>
        <div className="rounded-2xl border border-neutral-100 p-3">
          <p className="text-[11.5px] text-neutral-500">মোট তোলা হয়েছে</p>
          <p className="text-[16px] font-bold text-neutral-900">৳ {bnNumber(Math.round(stats.paidOut))}</p>
        </div>
      </div>

      {error && !step && <Banner kind="error">{error}</Banner>}

      {open && <Tracker r={open} onCancel={cancelOpen} busy={cancelBusy} />}

      {!step && (
        <div className="mb-5">
          <p className="text-[13px] font-semibold text-neutral-700 mb-2">পেমেন্ট নেওয়ার একাউন্ট</p>
          {pm?.configured ? (
            <SavedMethod m={pm} onChange={() => setStep('method')} />
          ) : (
            <button type="button" onClick={() => setStep('method')} className="w-full rounded-2xl border-2 border-dashed border-neutral-200 p-4 text-[13.5px] font-semibold text-brand-600">
              + বিকাশ / নগদ / রকেট / ব্যাংক যোগ করুন
            </button>
          )}
        </div>
      )}

      {/* Withdraw flow */}
      {step === 'method' && (
        <div className="mb-5">
          <MethodForm
            initial={pm}
            onSaved={async () => {
              await loadAll().catch(() => {})
              setStep(balance > 0 && !open ? 'amount' : '')
            }}
            onCancel={() => setStep('')}
          />
        </div>
      )}

      {step === 'amount' && pm && (
        <div className="rounded-2xl border border-neutral-100 p-4 mb-5" data-testid="wd-amount">
          {error && <Banner kind="error">{error}</Banner>}
          <p className="text-[12.5px] text-neutral-500 mb-1">কত টাকা তুলবেন?</p>
          <div className="flex items-baseline gap-1 border-b-2 border-brand-600 pb-1 mb-3">
            <span className="text-[24px] font-bold text-neutral-400">৳</span>
            <input
              className="w-full text-[30px] font-bold text-neutral-900 outline-none bg-transparent"
              type="number"
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0"
              autoFocus
            />
          </div>
          <div className="flex flex-wrap gap-2 mb-3">
            {quick.map((q) => (
              <button key={q} type="button" onClick={() => setAmount(String(q))} className="rounded-full border border-neutral-200 px-3 py-1 text-[13px]">
                ৳ {bnNumber(q)}
              </button>
            ))}
            <button type="button" onClick={() => setAmount(String(balance))} className="rounded-full bg-brand-50 text-brand-700 px-3 py-1 text-[13px] font-semibold">
              সব (৳ {bnNumber(balance)})
            </button>
          </div>
          <input className={`${inputClass} mb-3`} value={note} onChange={(e) => setNote(e.target.value)} placeholder="নোট (ঐচ্ছিক)" maxLength={250} />
          <div className="flex gap-2">
            <Button onClick={toReview}>পরবর্তী</Button>
            <Button variant="secondary" full={false} className="px-5" onClick={() => setStep('')}>বাতিল</Button>
          </div>
        </div>
      )}

      {step === 'review' && pm && (
        <div className="rounded-2xl border border-neutral-100 p-4 mb-5" data-testid="wd-review">
          {error && <Banner kind="error">{error}</Banner>}
          <p className="text-[12.5px] text-neutral-500">আপনি তুলছেন</p>
          <p className="text-[30px] font-bold text-neutral-900 mb-3">৳ {bnNumber(Number(amount))}</p>
          <div className="flex items-center gap-3 rounded-xl bg-neutral-50 p-3 mb-3">
            <MethodMark method={pm.method} />
            <div className="min-w-0">
              <p className="text-[14px] font-semibold text-neutral-900">{methodInfo(pm.method).label} ····{pm.account_last4}</p>
              <p className="text-[12px] text-neutral-500 truncate">{pm.account_name}</p>
            </div>
          </div>
          {note && <p className="text-[12.5px] text-neutral-600 mb-3">নোট: {note}</p>}
          <p className="text-[12px] text-neutral-500 mb-3">ফাইন্যান্স টিম টাকা পাঠালে নোটিফিকেশনে TrxID সহ জানানো হবে। পাঠানো শুরুর আগে চাইলে রিকোয়েস্ট বাতিল করতে পারবেন।</p>
          <div className="flex gap-2">
            <Button onClick={confirm} disabled={submitting}>{submitting ? 'পাঠানো হচ্ছে…' : 'নিশ্চিত করুন'}</Button>
            <Button variant="secondary" full={false} className="px-5" onClick={() => setStep('amount')}>পেছনে</Button>
          </div>
        </div>
      )}

      {step === 'done' && (
        <div className="rounded-2xl border border-emerald-100 bg-emerald-50 p-5 mb-5 text-center" data-testid="wd-done">
          <span className="mx-auto mb-2 flex w-12 h-12 items-center justify-center rounded-full bg-emerald-600 text-white text-[24px]">✓</span>
          <p className="text-[16px] font-bold text-emerald-800">রিকোয়েস্ট পাঠানো হয়েছে</p>
          <p className="text-[13px] text-emerald-700 mb-3">টাকা পাঠানো হলে নোটিফিকেশন পাবেন।</p>
          <Button variant="secondary" onClick={() => setStep('')}>ঠিক আছে</Button>
        </div>
      )}

      {/* History */}
      <div className="flex items-center justify-between mb-2.5">
        <p className="text-[13px] font-semibold text-neutral-700">লেনদেন</p>
        <div className="flex gap-1 rounded-lg bg-neutral-100 p-0.5 text-[12px]">
          {(['all', 'in', 'out'] as const).map((f) => (
            <button key={f} type="button" onClick={() => setFilter(f)} className={`rounded-md px-2.5 py-1 ${filter === f ? 'bg-white shadow-sm font-semibold' : 'text-neutral-500'}`}>
              {f === 'all' ? 'সব' : f === 'in' ? 'আয়' : 'উইথড্র'}
            </button>
          ))}
        </div>
      </div>

      {rows.length === 0 ? (
        <p className="text-[13px] text-neutral-400 py-6 text-center">এখনো কোনো লেনদেন নেই।</p>
      ) : (
        <div className="flex flex-col gap-2">
          {rows.map((row) =>
            row.kind === 'in' ? (
              <div key={`in-${row.e.id}`} className="flex items-center gap-3 rounded-2xl border border-neutral-100 p-3">
                <span className="w-9 h-9 shrink-0 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center text-[16px] font-bold">+</span>
                <div className="min-w-0 flex-1">
                  <p className="text-[14px] font-medium text-neutral-900 flex items-center gap-1.5">
                    {typeLabel[row.e.type] ?? row.e.type_label ?? row.e.type}
                    {row.e.status === 'pending' && <span className="text-[11px] px-1.5 py-0.5 rounded-full bg-amber-50 text-amber-700">নিশ্চিতের অপেক্ষায়</span>}
                  </p>
                  {row.e.note && <p className="text-[12px] text-neutral-400 truncate">{row.e.note}</p>}
                  <p className="text-[11.5px] text-neutral-400">{bnDate(row.e.created_at)}</p>
                </div>
                <span className={`text-[14px] font-semibold shrink-0 ${row.e.status === 'pending' ? 'text-amber-600' : Number(row.e.amount) < 0 ? 'text-red-600' : 'text-emerald-600'}`}>
                  {Number(row.e.amount) < 0 ? '−' : '+'}৳{bnNumber(Math.abs(Number(row.e.amount)))}
                </span>
              </div>
            ) : (
              <div key={`out-${row.w.id}`} className="rounded-2xl border border-neutral-100 p-3">
                <div className="flex items-center gap-3">
                  <MethodMark method={row.w.method} />
                  <div className="min-w-0 flex-1">
                    <p className="text-[14px] font-medium text-neutral-900">উইথড্র · {methodInfo(row.w.method).label}{row.w.account_last4 ? ` ····${row.w.account_last4}` : ''}</p>
                    <p className="text-[11.5px] text-neutral-400">{bnDate(row.w.created_at)}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-[14px] font-semibold text-neutral-900">−৳{bnNumber(Number(row.w.amount))}</p>
                    <span className={`text-[11px] font-medium px-1.5 py-0.5 rounded-full ${W_STATUS[row.w.status]?.cls}`}>{W_STATUS[row.w.status]?.label}</span>
                  </div>
                </div>
                {row.w.status === 'paid' && row.w.trx_id && (
                  <button
                    type="button"
                    onClick={async () => {
                      await copyText(row.w.trx_id || '')
                      setCopied(row.w.trx_id || '')
                      setTimeout(() => setCopied(''), 1500)
                    }}
                    className="mt-2 text-[12px] text-neutral-600"
                  >
                    TrxID: <b className="font-mono">{row.w.trx_id}</b> · <span className="text-brand-600 font-semibold">{copied === row.w.trx_id ? 'কপি হয়েছে' : 'কপি'}</span>
                  </button>
                )}
                {row.w.status === 'rejected' && row.w.reject_reason && (
                  <p className="mt-2 text-[12px] text-red-700">কারণ: {row.w.reject_reason} · টাকা ব্যালেন্সে ফেরত এসেছে।</p>
                )}
              </div>
            )
          )}
        </div>
      )}
    </div>
  )
}
