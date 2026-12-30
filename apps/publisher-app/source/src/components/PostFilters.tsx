/**
 * Round 70 — filters of নিউজ লিস্ট: words of the title, category, author,
 * days, picture, payment and order; one-tap shortcuts; and the user's own
 * named filters (kept on this device). The filter lives in the address, so
 * going into an article and back keeps it, and the link can be shared.
 */
import { useEffect, useMemo, useState } from 'react'
import { AuthorsApi, CategoriesApi, type AuthorOption, type Category, type PostListQuery } from '../lib/api'
import { bnNumber, inputClass } from './ui'
import { IconChevronDown, IconSearch } from './Icon'

export const FILTER_KEYS = ['search', 'body', 'category', 'author', 'from', 'to', 'photo', 'pay', 'sort'] as const
type Key = (typeof FILTER_KEYS)[number]

const LS = 'meeha-posts:filters'
interface Saved {
  name: string
  q: string
}
function readSaved(): Saved[] {
  try {
    const v = JSON.parse(localStorage.getItem(LS) || '[]')
    return Array.isArray(v) ? v.filter((x) => x && typeof x.name === 'string' && typeof x.q === 'string') : []
  } catch {
    return []
  }
}

/** A day in the computer's own time zone, n days ago, as Y-m-d. */
export function dayAgo(n: number, now = new Date()): string {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - n)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const CHIPS: { id: string; label: string; make: () => PostListQuery }[] = [
  { id: 'today', label: 'আজ', make: () => ({ from: dayAgo(0), to: dayAgo(0) }) },
  { id: 'yesterday', label: 'গতকাল', make: () => ({ from: dayAgo(1), to: dayAgo(1) }) },
  { id: 'week', label: 'শেষ ৭ দিন', make: () => ({ from: dayAgo(6), to: dayAgo(0) }) },
  { id: 'month', label: 'শেষ ৩০ দিন', make: () => ({ from: dayAgo(29), to: dayAgo(0) }) },
  { id: 'nophoto', label: 'ছবি নেই', make: () => ({ photo: 'no' }) },
  { id: 'nopay', label: 'পেমেন্ট বসানো হয়নি', make: () => ({ pay: 'none' }) },
  { id: 'paywait', label: 'পেমেন্ট নিশ্চিত বাকি', make: () => ({ pay: 'pending' }) },
  { id: 'top', label: 'বেশি পড়া', make: () => ({ sort: 'views' }) },
]

export default function PostFilters({ value, onChange }: { value: PostListQuery; onChange: (q: PostListQuery) => void }) {
  const [words, setWords] = useState(value.search || '')
  const [open, setOpen] = useState(() => !!(value.category || value.author || value.from || value.to || value.photo || value.pay))
  const [cats, setCats] = useState<Category[]>([])
  const [authors, setAuthors] = useState<AuthorOption[]>([])
  const [saved, setSaved] = useState<Saved[]>(readSaved)

  // typed words are sent once the typing stops
  useEffect(() => setWords(value.search || ''), [value.search])
  useEffect(() => {
    if (words.trim() === (value.search || '')) return
    const t = setTimeout(() => onChange({ ...value, search: words.trim() || undefined }), 450)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [words])
  useEffect(() => {
    if (!open) return
    if (!cats.length) CategoriesApi.list().then(setCats).catch(() => undefined)
    if (!authors.length) AuthorsApi.search().then(setAuthors).catch(() => undefined)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const set = (p: PostListQuery) => onChange({ ...value, ...p })
  const active = FILTER_KEYS.filter((k) => k !== 'body' && value[k])
  const inPanel = active.filter((k) => k !== 'search' && k !== 'sort').length
  const chipOn = (c: PostListQuery) => (Object.keys(c) as Key[]).every((k) => String(value[k] ?? '') === String(c[k] ?? ''))
  const sorted = useMemo(() => [...cats].sort((a, b) => a.name.localeCompare(b.name, 'bn')), [cats])
  // "শেষ ৭ দিন" kept under a name stays the last seven days, not the seven days of today
  const rolling = CHIPS.find((c) => c.make().from && chipOn(c.make()))?.id
  const asText = JSON.stringify({ ...Object.fromEntries(FILTER_KEYS.filter((k) => value[k] && !(rolling && (k === 'from' || k === 'to'))).map((k) => [k, value[k]])), ...(rolling ? { days: rolling } : {}) })

  function toggle(c: PostListQuery) {
    const off = chipOn(c)
    set(Object.fromEntries((Object.keys(c) as Key[]).map((k) => [k, off ? undefined : c[k]])) as PostListQuery)
  }
  function keep(next: Saved[]) {
    setSaved(next)
    try {
      localStorage.setItem(LS, JSON.stringify(next))
    } catch {
      /* private window: the shortcut lasts until the page closes */
    }
  }
  function saveNow() {
    const name = window.prompt('ফিল্টারের নাম দিন (যেমন: খেলার ছবি ছাড়া খবর)')?.trim()
    if (name) keep([{ name: name.slice(0, 40), q: asText }, ...saved.filter((s) => s.name !== name)].slice(0, 12))
  }
  function use(s: Saved) {
    try {
      const { days, ...q } = JSON.parse(s.q) as PostListQuery & { days?: string }
      onChange({ ...q, ...(CHIPS.find((c) => c.id === days)?.make() ?? {}) })
    } catch {
      keep(saved.filter((x) => x !== s))
    }
  }

  const label = 'block text-[12px] font-medium text-neutral-600 mb-1'
  return (
    <div className="mb-4 space-y-2.5" data-testid="post-filters">
      <div className="flex gap-2">
        <label className="relative flex-1 min-w-0">
          <IconSearch className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 pointer-events-none" />
          <input type="search" value={words} onChange={(e) => setWords(e.target.value)} placeholder="শিরোনামের শব্দ বা পোস্টের আইডি" aria-label="সংবাদ খুঁজুন" className={`${inputClass} !pl-9`} data-testid="pf-search" />
        </label>
        <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} data-testid="pf-open" className={`shrink-0 inline-flex items-center gap-1.5 rounded-xl border px-3 text-[13px] font-semibold ${inPanel ? 'border-brand-600 text-brand-700 bg-brand-50' : 'border-neutral-200 bg-white text-neutral-700'}`}>
          ফিল্টার{inPanel ? ` (${bnNumber(inPanel)})` : ''}
          <IconChevronDown className={`w-4 h-4 transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
      </div>

      <div className="flex gap-1.5 overflow-x-auto pb-1 -mx-1 px-1">
        {CHIPS.map((c) => {
          const q = c.make()
          const on = chipOn(q)
          return (
            <button key={c.id} type="button" aria-pressed={on} onClick={() => toggle(q)} data-testid={`pf-${c.id}`} className={`shrink-0 rounded-full border px-3 py-1.5 text-[12.5px] ${on ? 'border-brand-600 bg-brand-50 text-brand-700 font-semibold' : 'border-neutral-200 bg-white text-neutral-600'}`}>
              {c.label}
            </button>
          )
        })}
        {saved.map((s) => (
          <span key={s.name} className={`shrink-0 inline-flex items-center rounded-full border text-[12.5px] ${s.q === asText ? 'border-amber-500 bg-amber-50 text-amber-900 font-semibold' : 'border-amber-200 bg-white text-amber-800'}`}>
            <button type="button" onClick={() => use(s)} className="pl-3 pr-1 py-1.5">
              ★ {s.name}
            </button>
            <button type="button" onClick={() => keep(saved.filter((x) => x !== s))} aria-label={`“${s.name}” ফিল্টার মুছুন`} className="pl-1 pr-2.5 py-1.5 text-amber-500 hover:text-red-600">
              ×
            </button>
          </span>
        ))}
      </div>

      {open && (
        <div className="rounded-2xl border border-neutral-200 bg-white p-3.5 grid gap-3 grid-cols-2 lg:grid-cols-4" data-testid="pf-panel">
          <label>
            <span className={label}>বিভাগ</span>
            <select className={inputClass} value={value.category || ''} onChange={(e) => set({ category: e.target.value || undefined })} data-testid="pf-category">
              <option value="">সব বিভাগ</option>
              {sorted.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className={label}>লেখক</span>
            <select className={inputClass} value={value.author || ''} onChange={(e) => set({ author: e.target.value || undefined })} data-testid="pf-author">
              <option value="">সবাই</option>
              {value.author && !authors.some((a) => String(a.id) === String(value.author)) && <option value={value.author}>লেখক #{bnNumber(value.author)}</option>}
              {authors.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className={label}>তারিখ থেকে</span>
            <input type="date" className={inputClass} value={value.from || ''} max={value.to} onChange={(e) => set({ from: e.target.value || undefined })} data-testid="pf-from" />
          </label>
          <label>
            <span className={label}>তারিখ পর্যন্ত</span>
            <input type="date" className={inputClass} value={value.to || ''} min={value.from} onChange={(e) => set({ to: e.target.value || undefined })} data-testid="pf-to" />
          </label>
          <label>
            <span className={label}>ফিচার ছবি</span>
            <select className={inputClass} value={value.photo || ''} onChange={(e) => set({ photo: (e.target.value || undefined) as PostListQuery['photo'] })} data-testid="pf-photo">
              <option value="">সব</option>
              <option value="yes">ছবি আছে</option>
              <option value="no">ছবি নেই</option>
            </select>
          </label>
          <label>
            <span className={label}>পেমেন্ট</span>
            <select className={inputClass} value={value.pay || ''} onChange={(e) => set({ pay: (e.target.value || undefined) as PostListQuery['pay'] })} data-testid="pf-pay">
              <option value="">সব</option>
              <option value="none">বসানো হয়নি</option>
              <option value="pending">নিশ্চিত বাকি</option>
              <option value="approved">নিশ্চিত হয়েছে</option>
            </select>
          </label>
          <label>
            <span className={label}>সাজানো</span>
            <select className={inputClass} value={value.sort || ''} onChange={(e) => set({ sort: (e.target.value || undefined) as PostListQuery['sort'] })} data-testid="pf-sort">
              <option value="">নতুন আগে</option>
              <option value="old">পুরোনো আগে</option>
              <option value="updated">সম্প্রতি বদলানো আগে</option>
              <option value="views">বেশি পড়া আগে</option>
            </select>
          </label>
          <label className="flex items-end gap-2 pb-2 text-[12.5px] text-neutral-700">
            <input type="checkbox" checked={!!value.body} onChange={(e) => set({ body: e.target.checked ? '1' : undefined })} className="mt-0.5" />
            খবরের ভেতরের লেখাতেও খুঁজুন
          </label>
        </div>
      )}

      {active.length > 0 && (
        <div className="flex items-center gap-4 text-[12.5px]">
          <button type="button" onClick={() => onChange({})} className="font-semibold text-red-600" data-testid="pf-clear">
            ফিল্টার মুছুন
          </button>
          <button type="button" onClick={saveNow} className="font-semibold text-brand-700" data-testid="pf-save">
            এই ফিল্টার নাম দিয়ে রাখুন
          </button>
        </div>
      )}
    </div>
  )
}
