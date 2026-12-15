import { useState } from 'react'
import { ApiError, LedgerApi, type PayoutMethod } from '../lib/api'
import { Banner, Button, Field, inputClass } from './ui'

/**
 * r62 — wallet pieces shared by আয় (Earn) and প্রোফাইল: payment-app style method tiles,
 * the saved-account chip and the payout account form.
 * The tiles use each wallet's own brand colour and a text mark (no third-party logos bundled).
 */

export const METHODS = [
  { value: 'bkash', label: 'বিকাশ', bg: '#e2136e', fg: '#fff', mark: 'b' },
  { value: 'nagad', label: 'নগদ', bg: '#f6921e', fg: '#fff', mark: 'ন' },
  { value: 'rocket', label: 'রকেট', bg: '#8c3494', fg: '#fff', mark: 'R' },
  { value: 'bank', label: 'ব্যাংক', bg: '#334155', fg: '#fff', mark: '🏦' },
] as const

export function methodInfo(m: string | null | undefined) {
  return METHODS.find((x) => x.value === m) ?? { value: m || '', label: m || '', bg: '#525252', fg: '#fff', mark: '৳' }
}

export function MethodMark({ method, size = 36 }: { method: string | null | undefined; size?: number }) {
  const m = methodInfo(method)
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-xl font-bold"
      style={{ background: m.bg, color: m.fg, width: size, height: size, fontSize: size * 0.45 }}
      aria-hidden
    >
      {m.mark}
    </span>
  )
}

const ACCT_TYPES = [
  { value: 'personal', label: 'পার্সোনাল' },
  { value: 'agent', label: 'এজেন্ট' },
  { value: 'merchant', label: 'মার্চেন্ট' },
]

export function acctTypeLabel(t?: string) {
  return ACCT_TYPES.find((x) => x.value === t)?.label ?? (t === 'bank' ? 'ব্যাংক একাউন্ট' : '')
}

/** Saved-account chip: brand tile + name + ····1234. */
export function SavedMethod({ m, onChange }: { m: PayoutMethod; onChange?: () => void }) {
  const info = methodInfo(m.method)
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-neutral-100 bg-white p-3" data-testid="saved-method">
      <MethodMark method={m.method} />
      <div className="min-w-0 flex-1">
        <p className="text-[14px] font-semibold text-neutral-900">
          {info.label} <span className="font-mono text-neutral-500">····{m.account_last4}</span>
        </p>
        <p className="text-[12px] text-neutral-500 truncate">
          {[m.account_name, m.method === 'bank' ? m.bank_name : acctTypeLabel(m.account_type)].filter(Boolean).join(' · ')}
        </p>
      </div>
      {onChange && (
        <button type="button" onClick={onChange} className="text-[12.5px] font-semibold text-brand-600 px-1">
          বদলান
        </button>
      )}
    </div>
  )
}

/** Payout account form with tappable method tiles. */
export function MethodForm({ initial, onSaved, onCancel }: { initial?: PayoutMethod | null; onSaved: () => void; onCancel?: () => void }) {
  const [method, setMethod] = useState<string>(initial?.method || '')
  const [number, setNumber] = useState('')
  const [name, setName] = useState(initial?.account_name || '')
  const [type, setType] = useState(initial?.account_type && initial.account_type !== 'bank' ? initial.account_type : 'personal')
  const [bank, setBank] = useState(initial?.bank_name || '')
  const [branch, setBranch] = useState(initial?.bank_branch || '')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const isBank = method === 'bank'

  async function save() {
    setError('')
    if (!method) return setError('একটি পদ্ধতি বেছে নিন।')
    const digits = number.replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d))).replace(/[\s\-.]/g, '').replace(/^\+?88(?=01)/, '')
    if (!isBank && !/^01[3-9]\d{8,9}$/.test(digits)) return setError('সঠিক মোবাইল নম্বর দিন (01XXXXXXXXX)।')
    if (isBank && !/^\d{6,20}$/.test(digits)) return setError('ব্যাংক একাউন্ট নম্বর সঠিক নয়।')
    if (isBank && !bank.trim()) return setError('ব্যাংকের নাম দিন।')
    if (name.trim().length < 2) return setError('একাউন্টধারীর নাম দিন।')
    setSaving(true)
    try {
      await LedgerApi.saveMethod({ method, account_number: digits, account_name: name.trim(), account_type: isBank ? 'bank' : type, bank_name: bank.trim(), bank_branch: branch.trim() })
      onSaved()
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'সংরক্ষণ করা যায়নি।')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="rounded-2xl border border-neutral-100 bg-white p-4" data-testid="method-form">
      {error && <Banner kind="error">{error}</Banner>}
      <p className="text-[12.5px] font-medium text-neutral-600 mb-2">কোথায় টাকা নেবেন?</p>
      <div className="grid grid-cols-4 gap-2 mb-4">
        {METHODS.map((m) => (
          <button
            key={m.value}
            type="button"
            onClick={() => setMethod(m.value)}
            data-testid={`pick-${m.value}`}
            className={`flex flex-col items-center gap-1.5 rounded-xl border p-2 transition ${
              method === m.value ? 'border-brand-600 ring-2 ring-brand-100 bg-brand-50/40' : 'border-neutral-200'
            }`}
          >
            <MethodMark method={m.value} size={34} />
            <span className="text-[12px] font-medium text-neutral-800">{m.label}</span>
          </button>
        ))}
      </div>
      {method && (
        <>
          <Field label={isBank ? 'একাউন্ট নম্বর' : `${methodInfo(method).label} নম্বর`} required>
            <input
              className={`${inputClass} font-mono tracking-wide`}
              inputMode="numeric"
              value={number}
              onChange={(e) => setNumber(e.target.value)}
              placeholder={isBank ? 'একাউন্ট নম্বর' : '01XXXXXXXXX'}
            />
          </Field>
          {initial?.configured && <p className="-mt-2 mb-3 text-[11.5px] text-neutral-400">নিরাপত্তার জন্য আগের নম্বর দেখানো হয় না; নতুন করে লিখুন।</p>}
          <Field label="একাউন্টধারীর নাম" required>
            <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} placeholder="যে নামে একাউন্ট খোলা" />
          </Field>
          {!isBank ? (
            <Field label="একাউন্টের ধরন">
              <div className="flex gap-2">
                {ACCT_TYPES.map((t) => (
                  <button
                    key={t.value}
                    type="button"
                    onClick={() => setType(t.value)}
                    className={`flex-1 rounded-xl border py-2 text-[13px] ${type === t.value ? 'border-brand-600 bg-brand-50 text-brand-700 font-semibold' : 'border-neutral-200 text-neutral-600'}`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </Field>
          ) : (
            <>
              <Field label="ব্যাংকের নাম" required>
                <input className={inputClass} value={bank} onChange={(e) => setBank(e.target.value)} placeholder="যেমন: ডাচ্‌-বাংলা ব্যাংক" />
              </Field>
              <Field label="শাখা">
                <input className={inputClass} value={branch} onChange={(e) => setBranch(e.target.value)} />
              </Field>
            </>
          )}
          <div className="flex gap-2">
            <Button onClick={save} disabled={saving}>{saving ? 'সংরক্ষণ হচ্ছে…' : 'সংরক্ষণ করুন'}</Button>
            {onCancel && (
              <Button variant="secondary" onClick={onCancel} full={false} className="px-5">বাতিল</Button>
            )}
          </div>
          <p className="mt-2 text-[11.5px] text-neutral-400">নম্বর এনক্রিপ্ট করে রাখা হয়; শুধু ফাইন্যান্স টিম টাকা পাঠানোর সময় দেখে।</p>
        </>
      )}
    </div>
  )
}
