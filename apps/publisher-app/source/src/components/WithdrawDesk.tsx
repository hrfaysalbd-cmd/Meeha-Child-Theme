import { useMemo, useState } from 'react'
import { WithdrawalsApi, type WithdrawRequest, type WithdrawStatus } from '../lib/api'
import { Banner, Button, Card, EmptyState, Field, Modal, bnDate, bnNumber, inputClass } from './ui'

/**
 * r62 — উইথড্র ডেস্ক: one card per request with the full payout number and copy buttons,
 * status tabs, a processing → paid (TrxID) / reject (reason) flow, and a CSV for bulk payouts.
 * Cards (not a table) so it works the same on a phone.
 */

const METHOD_STYLE: Record<string, { label: string; cls: string }> = {
  bkash: { label: 'বিকাশ', cls: 'bg-[#e2136e] text-white' },
  nagad: { label: 'নগদ', cls: 'bg-[#f6921e] text-white' },
  rocket: { label: 'রকেট', cls: 'bg-[#8c3494] text-white' },
  bank: { label: 'ব্যাংক', cls: 'bg-slate-700 text-white' },
}

const STATUS: Record<WithdrawStatus, { label: string; cls: string }> = {
  pending: { label: 'অপেক্ষমাণ', cls: 'bg-amber-50 text-amber-700 ring-amber-200' },
  processing: { label: 'পাঠানো হচ্ছে', cls: 'bg-sky-50 text-sky-700 ring-sky-200' },
  paid: { label: 'পরিশোধিত', cls: 'bg-emerald-50 text-emerald-700 ring-emerald-200' },
  rejected: { label: 'বাতিল', cls: 'bg-red-50 text-red-700 ring-red-200' },
  cancelled: { label: 'প্রতিনিধি বাতিল করেছেন', cls: 'bg-neutral-100 text-neutral-600 ring-neutral-200' },
}

const ACCT_TYPE: Record<string, string> = { personal: 'পার্সোনাল', agent: 'এজেন্ট', merchant: 'মার্চেন্ট', bank: 'ব্যাংক একাউন্ট' }

type Tab = 'open' | 'paid' | 'rejected' | 'all'
const TABS: { key: Tab; label: string }[] = [
  { key: 'open', label: 'করণীয়' },
  { key: 'paid', label: 'পরিশোধিত' },
  { key: 'rejected', label: 'বাতিল' },
  { key: 'all', label: 'সব' },
]

/** Copy text; falls back to a hidden textarea where the Clipboard API is unavailable (http / old WebView). */
async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    const ta = document.createElement('textarea')
    ta.value = text
    ta.style.position = 'fixed'
    ta.style.opacity = '0'
    document.body.appendChild(ta)
    ta.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(ta)
    return ok
  }
}

function CopyButton({ text, label = 'কপি', testId }: { text: string; label?: string; testId?: string }) {
  const [done, setDone] = useState(false)
  return (
    <button
      type="button"
      data-testid={testId}
      onClick={async () => {
        if (await copyText(text)) {
          setDone(true)
          setTimeout(() => setDone(false), 1500)
        }
      }}
      className={`shrink-0 inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[12.5px] font-semibold transition active:scale-95 ${
        done ? 'bg-emerald-600 text-white' : 'bg-neutral-900 text-white hover:bg-neutral-700'
      }`}
      aria-label={`${label}: ${text}`}
    >
      <svg viewBox="0 0 24 24" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth={2}>
        {done ? <path d="M5 12l5 5L20 7" /> : <><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M5 15V6a2 2 0 0 1 2-2h9" /></>}
      </svg>
      {done ? 'কপি হয়েছে' : label}
    </button>
  )
}

/** 01712345678 → 01712-345678 for easy reading (the copy button copies the plain digits). */
function prettyNumber(n: string, method: string) {
  if (method !== 'bank' && /^01\d{9,10}$/.test(n)) return `${n.slice(0, 5)}-${n.slice(5)}`
  return n.replace(/(\d{4})(?=\d)/g, '$1 ')
}

function csvCell(v: string) {
  return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v
}

export default function WithdrawDesk({ items, onChanged }: { items: WithdrawRequest[]; onChanged: () => void }) {
  const [tab, setTab] = useState<Tab>('open')
  const [q, setQ] = useState('')
  const [paying, setPaying] = useState<WithdrawRequest | null>(null)
  const [rejecting, setRejecting] = useState<WithdrawRequest | null>(null)
  const [trx, setTrx] = useState('')
  const [note, setNote] = useState('')
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(0)
  const [error, setError] = useState('')

  const counts = useMemo(() => {
    const c = { open: 0, paid: 0, rejected: 0, all: items.length, openAmount: 0 }
    for (const w of items) {
      if (w.status === 'pending' || w.status === 'processing') {
        c.open++
        c.openAmount += Number(w.amount)
      } else if (w.status === 'paid') c.paid++
      else c.rejected++
    }
    return c
  }, [items])

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return items.filter((w) => {
      const inTab =
        tab === 'all' ||
        (tab === 'open' && (w.status === 'pending' || w.status === 'processing')) ||
        (tab === 'paid' && w.status === 'paid') ||
        (tab === 'rejected' && (w.status === 'rejected' || w.status === 'cancelled'))
      if (!inTab) return false
      if (!needle) return true
      return [w.display_name, w.account_number, w.account_name, w.trx_id, w.phone].some((v) => (v || '').toLowerCase().includes(needle))
    })
  }, [items, tab, q])

  async function act(id: number, fn: () => Promise<unknown>) {
    setBusy(id)
    setError('')
    try {
      await fn()
      onChanged()
      return true
    } catch (e) {
      setError(e instanceof Error ? e.message : 'সমস্যা হয়েছে।')
      return false
    } finally {
      setBusy(0)
    }
  }

  function exportCsv() {
    const rows = items.filter((w) => w.status === 'pending' || w.status === 'processing')
    const head = ['রিকোয়েস্ট', 'নাম', 'পদ্ধতি', 'একাউন্ট নম্বর', 'একাউন্টধারী', 'ধরন', 'ব্যাংক', 'শাখা', 'পরিমাণ', 'তারিখ']
    const lines = [head, ...rows.map((w) => [
      String(w.id), w.display_name, w.method_label || w.method, w.account_number || '', w.account_name || '',
      ACCT_TYPE[w.account_type || ''] || '', w.bank_name || '', w.bank_branch || '', String(Number(w.amount)), w.created_at,
    ])]
    // BOM so Excel opens Bengali correctly.
    const blob = new Blob(['﻿' + lines.map((l) => l.map(csvCell).join(',')).join('\n')], { type: 'text/csv;charset=utf-8' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `meeha-withdraw-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  return (
    <div data-testid="withdraw-desk">
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <div className="flex gap-1 rounded-xl bg-neutral-100 p-1 overflow-x-auto">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-[13px] font-medium ${tab === t.key ? 'bg-white shadow-sm text-neutral-900' : 'text-neutral-500'}`}
            >
              {t.label}
              <span className="ml-1 text-[11.5px] text-neutral-400">{bnNumber(counts[t.key])}</span>
            </button>
          ))}
        </div>
        <input
          className={`${inputClass} !w-auto flex-1 min-w-[160px] !py-1.5`}
          placeholder="নাম, নম্বর বা TrxID খুঁজুন"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        {counts.open > 0 && (
          <Button size="sm" variant="secondary" onClick={exportCsv}>CSV ডাউনলোড</Button>
        )}
      </div>

      {counts.open > 0 && tab === 'open' && (
        <p className="text-[12.5px] text-neutral-500 mb-3">
          পাঠাতে হবে মোট <b className="text-neutral-900">৳ {bnNumber(Math.round(counts.openAmount))}</b> · {bnNumber(counts.open)}টি রিকোয়েস্ট
        </p>
      )}

      {error && <Banner kind="error">{error}</Banner>}

      {shown.length === 0 ? (
        <Card><EmptyState>{tab === 'open' ? 'এখন কোনো উইথড্র রিকোয়েস্ট বাকি নেই।' : 'কিছু পাওয়া যায়নি।'}</EmptyState></Card>
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {shown.map((w) => {
            const m = METHOD_STYLE[w.method] || { label: w.method_label || w.method, cls: 'bg-neutral-700 text-white' }
            const st = STATUS[w.status] || STATUS.pending
            const open = w.status === 'pending' || w.status === 'processing'
            const amount = String(Number(w.amount))
            return (
              <div key={w.id} className="rounded-2xl border border-neutral-200 bg-white p-4" data-testid={`wd-${w.id}`}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[15px] font-semibold text-neutral-900 truncate">{w.display_name}</p>
                    <p className="text-[12px] text-neutral-400">
                      #{bnNumber(w.id)} · {bnDate(w.created_at)}
                      {w.phone ? ` · ${w.phone}` : ''}
                    </p>
                  </div>
                  <span className={`shrink-0 rounded-full px-2.5 py-1 text-[12px] font-medium ring-1 ${st.cls}`}>{st.label}</span>
                </div>

                <div className="mt-3 flex items-center justify-between gap-2">
                  <p className="text-[24px] font-bold text-neutral-900 leading-none">৳ {bnNumber(amount)}</p>
                  {open && <CopyButton text={amount} label="টাকা কপি" />}
                </div>

                <div className="mt-3 rounded-xl bg-neutral-50 p-3">
                  <div className="flex items-center gap-2 mb-2">
                    <span className={`rounded-md px-2 py-0.5 text-[12px] font-bold ${m.cls}`}>{m.label}</span>
                    {w.account_type && <span className="text-[12px] text-neutral-500">{ACCT_TYPE[w.account_type] || w.account_type}</span>}
                  </div>
                  {w.account_number ? (
                    <div className="flex items-center justify-between gap-2">
                      <p className={`font-mono font-semibold tracking-wide text-neutral-900 break-all ${w.account_number.length > 12 ? 'text-[16px] sm:text-[18px]' : 'text-[19px] sm:text-[20px]'}`} data-testid="wd-number">
                        {prettyNumber(w.account_number, w.method)}
                      </p>
                      <CopyButton text={w.account_number} label="নম্বর কপি" testId="copy-number" />
                    </div>
                  ) : (
                    <p className="text-[13px] text-red-600">প্রতিনিধি এখনো পেমেন্ট নম্বর সেট করেননি।</p>
                  )}
                  {w.account_name && <p className="mt-1 text-[13px] text-neutral-700">নাম: {w.account_name}</p>}
                  {w.method === 'bank' && (w.bank_name || w.bank_branch) && (
                    <p className="text-[13px] text-neutral-700">{[w.bank_name, w.bank_branch].filter(Boolean).join(', ')}</p>
                  )}
                  {w.account_from === 'profile' && (
                    <p className="mt-1 text-[11.5px] text-amber-700">পুরোনো রিকোয়েস্ট: প্রোফাইলে এখন যে নম্বর আছে সেটি দেখানো হচ্ছে।</p>
                  )}
                  {w.account_changed && (
                    <p className="mt-1 text-[11.5px] text-amber-700">প্রতিনিধি পরে নম্বর বদলেছেন। এই রিকোয়েস্টের সময়ের নম্বর দেখানো হচ্ছে।</p>
                  )}
                </div>

                {w.user_note && <p className="mt-2 text-[13px] text-neutral-600">প্রতিনিধির নোট: {w.user_note}</p>}

                {w.status === 'paid' && (
                  <div className="mt-2 text-[13px] text-neutral-700">
                    {w.trx_id && (
                      <div className="flex items-center gap-2">
                        <span>TrxID: <b className="font-mono">{w.trx_id}</b></span>
                        <CopyButton text={w.trx_id} />
                      </div>
                    )}
                    <p className="text-[12px] text-neutral-400 mt-0.5">
                      {w.paid_at ? bnDate(w.paid_at) : ''}{w.processed_by_name ? ` · ${w.processed_by_name}` : ''}
                    </p>
                    {w.admin_note && <p className="text-[12.5px] text-neutral-500">নোট: {w.admin_note}</p>}
                  </div>
                )}
                {w.status === 'rejected' && w.reject_reason && (
                  <p className="mt-2 text-[13px] text-red-700">কারণ: {w.reject_reason}{w.processed_by_name ? ` · ${w.processed_by_name}` : ''}</p>
                )}

                {open && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {w.status === 'pending' && (
                      <Button size="sm" variant="secondary" disabled={busy === w.id} onClick={() => act(w.id, () => WithdrawalsApi.markProcessing(w.id))}>
                        পাঠানো শুরু
                      </Button>
                    )}
                    <Button size="sm" variant="success" disabled={busy === w.id || !w.account_number} onClick={() => { setPaying(w); setTrx(''); setNote('') }}>
                      পরিশোধিত চিহ্নিত করুন
                    </Button>
                    <button
                      type="button"
                      className="text-[13px] font-medium text-red-600 px-2"
                      onClick={() => { setRejecting(w); setReason('') }}
                    >
                      বাতিল
                    </button>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      {paying && (
        <Modal title="পরিশোধিত চিহ্নিত করুন" onClose={() => setPaying(null)}>
          <p className="text-[13.5px] text-neutral-600 mb-3">
            {paying.display_name} · <b>৳ {bnNumber(Number(paying.amount))}</b> · {METHOD_STYLE[paying.method]?.label || paying.method} {paying.account_number}
          </p>
          <Field label={paying.method === 'bank' ? 'ব্যাংক রেফারেন্স (ঐচ্ছিক)' : 'ট্রানজেকশন আইডি (TrxID)'} required={paying.method !== 'bank'}>
            <input
              className={`${inputClass} font-mono uppercase`}
              value={trx}
              onChange={(e) => setTrx(e.target.value)}
              placeholder={paying.method === 'bank' ? '' : 'যেমন 9C7A1B2D3E'}
              autoFocus
            />
          </Field>
          <Field label="নোট (ঐচ্ছিক)">
            <textarea className={inputClass} rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
          <p className="text-[12px] text-neutral-500 mb-3">প্রতিনিধি সঙ্গে সঙ্গে নোটিফিকেশন পাবেন, TrxID সহ।</p>
          <Button
            className="w-full"
            disabled={busy === paying.id || (paying.method !== 'bank' && trx.trim().length < 6)}
            onClick={async () => {
              if (await act(paying.id, () => WithdrawalsApi.markPaid(paying.id, trx.trim(), note))) setPaying(null)
            }}
          >
            নিশ্চিত করুন
          </Button>
        </Modal>
      )}

      {rejecting && (
        <Modal title="রিকোয়েস্ট বাতিল করুন" onClose={() => setRejecting(null)}>
          <p className="text-[13.5px] text-neutral-600 mb-3">
            ৳ {bnNumber(Number(rejecting.amount))} প্রতিনিধির ব্যালেন্সে ফেরত যাবে। কারণটি প্রতিনিধি দেখতে পাবেন।
          </p>
          <Field label="কারণ" required>
            <textarea className={inputClass} rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="যেমন: নম্বরটি বিকাশ একাউন্ট নয়, সঠিক নম্বর দিন।" />
          </Field>
          <Button
            variant="destructive"
            className="w-full"
            disabled={busy === rejecting.id || reason.trim().length < 3}
            onClick={async () => {
              if (await act(rejecting.id, () => WithdrawalsApi.reject(rejecting.id, reason.trim()))) setRejecting(null)
            }}
          >
            বাতিল করুন
          </Button>
        </Modal>
      )}
    </div>
  )
}
