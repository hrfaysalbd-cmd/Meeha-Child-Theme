/**
 * r61 — the form for one নিউজ ব্লক, with a live preview drawn by the site's own file.
 * Phone: full screen, "লিখুন / দেখুন" tabs. Desktop: form left, preview right.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { apiRequest, AuthorsApi, describeError, type AuthorOption } from '../../lib/api'
import { useAuth } from '../../lib/AuthContext'
import { NB, NB_KINDS, nbClean, nbDefaults, nbLabel, nbProblem, splitLines, youtubeId, type LinkPreview, type NbData, type NbKind } from '../../lib/newsBlocks'
import MediaGallery from '../MediaGallery'
import { Button, inputClass } from '../ui'

type Fld = { key: string; label: string; area?: boolean; w?: string; ph?: string }

const lbl = 'block text-[12px] font-semibold text-neutral-600 mb-1'
const area = `${inputClass} min-h-[72px] resize-y`

function L({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block mb-3">
      <span className={lbl}>{label}</span>
      {children}
      {hint && <span className="block text-[11px] text-neutral-400 mt-1">{hint}</span>}
    </label>
  )
}

/** A list of rows (add, remove, move) + "একসাথে পেস্ট" from Excel / lines. */
function Rows({
  value,
  onChange,
  fields,
  blank,
  max = 30,
  addLabel = '+ আরেকটি',
  bulkHint,
}: {
  value: NbData[]
  onChange: (v: NbData[]) => void
  fields: Fld[]
  blank: NbData
  max?: number
  addLabel?: string
  bulkHint?: string
}) {
  const [bulk, setBulk] = useState<string | null>(null)
  const set = (i: number, k: string, v: string) => onChange(value.map((r, j) => (j === i ? { ...r, [k]: v } : r)))
  const move = (i: number, d: number) => {
    const j = i + d
    if (j < 0 || j >= value.length) return
    const n = value.slice()
    ;[n[i], n[j]] = [n[j], n[i]]
    onChange(n)
  }
  return (
    <div className="mb-3">
      <div className="space-y-2">
        {value.map((r, i) => (
          <div key={i} className="flex gap-1.5 rounded-xl border border-neutral-200 bg-neutral-50/60 p-2" data-testid="nb-row">
            <div className="flex flex-wrap gap-2 flex-1 min-w-0">
              {fields.map((f) =>
                f.area ? (
                  <textarea key={f.key} className={`${area} basis-full`} placeholder={f.ph ?? f.label} aria-label={f.label} value={r[f.key] ?? ''} onChange={(e) => set(i, f.key, e.target.value)} />
                ) : (
                  <input key={f.key} className={`${inputClass} ${f.w ?? 'flex-1 min-w-[120px]'}`} placeholder={f.ph ?? f.label} aria-label={f.label} value={r[f.key] ?? ''} onChange={(e) => set(i, f.key, e.target.value)} />
                ),
              )}
            </div>
            <div className="flex flex-col shrink-0 text-[13px] -my-0.5">
              <button type="button" className="w-8 h-8 rounded-md hover:bg-white text-neutral-500" onClick={() => move(i, -1)} aria-label="ওপরে" title="ওপরে">↑</button>
              <button type="button" className="w-8 h-8 rounded-md hover:bg-white text-neutral-500" onClick={() => move(i, 1)} aria-label="নিচে" title="নিচে">↓</button>
              <button type="button" className="w-8 h-8 rounded-md hover:bg-red-50 text-red-600" onClick={() => onChange(value.filter((_, j) => j !== i))} aria-label="সরান" title="সরান">✕</button>
            </div>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-2 mt-2">
        {value.length < max && (
          <Button size="sm" variant="secondary" onClick={() => onChange([...value, { ...blank }])} data-testid="nb-add-row">
            {addLabel}
          </Button>
        )}
        <Button size="sm" variant="ghost" onClick={() => setBulk(bulk === null ? '' : null)}>
          একসাথে পেস্ট
        </Button>
      </div>
      {bulk !== null && (
        <div className="mt-2 rounded-xl border border-brand-100 bg-brand-50/40 p-2">
          <textarea
            className={`${area} min-h-[110px]`}
            value={bulk}
            onChange={(e) => setBulk(e.target.value)}
            placeholder={bulkHint ?? `প্রতি লাইনে একটি। ঘর আলাদা করতে | দিন, বা এক্সেল থেকে কপি করে পেস্ট করুন।\nযেমন: ${fields.map((f) => f.label).join(' | ')}`}
            data-testid="nb-bulk"
          />
          <div className="flex gap-2 mt-1.5">
            <Button
              size="sm"
              onClick={() => {
                const rows = splitLines(bulk).map((cells) => Object.fromEntries(fields.map((f, k) => [f.key, cells[k] ?? ''])))
                if (rows.length) onChange(rows.slice(0, max))
                setBulk(null)
              }}
              data-testid="nb-bulk-apply"
            >
              বসান (আগের সারি বদলে যাবে)
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setBulk(null)}>
              বাতিল
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}

/** Lines of text ↔ string[] (key points, comparison sides). */
function Lines({ value, onChange, ph }: { value: string[]; onChange: (v: string[]) => void; ph: string }) {
  return <textarea className={`${area} min-h-[110px]`} value={value.join('\n')} placeholder={ph} onChange={(e) => onChange(e.target.value.split('\n'))} />
}

function ImagePick({ label, value, onChange, testid }: { label: string; value: string; onChange: (u: string) => void; testid?: string }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="mb-3">
      <span className={lbl}>{label}</span>
      <div className="flex items-center gap-2">
        {value ? <img src={value} alt="" className="w-14 h-14 rounded-lg object-cover border border-neutral-200 shrink-0" /> : <span className="w-14 h-14 rounded-lg bg-neutral-100 border border-dashed border-neutral-300 shrink-0" />}
        <div className="flex flex-wrap gap-1.5">
          <Button size="sm" variant="secondary" onClick={() => setOpen(true)} data-testid={testid}>
            গ্যালারি / আপলোড
          </Button>
          {value && (
            <Button size="sm" variant="ghost" onClick={() => onChange('')}>
              সরান
            </Button>
          )}
        </div>
      </div>
      <input className={`${inputClass} mt-1.5 text-[12px]`} value={value} placeholder="অথবা ছবির লিংক (https://…)" onChange={(e) => onChange(e.target.value.trim())} />
      {open && (
        <MediaGallery
          upload
          title={label}
          onClose={() => setOpen(false)}
          onSelect={(img) => {
            setOpen(false)
            onChange(img.url)
          }}
        />
      )}
    </div>
  )
}

/** The speaker / reporter on the headline card: reporter list, own photo, or any picture. */
function PersonPick({ value, onChange }: { value: NbData; onChange: (v: NbData) => void }) {
  const { profile } = useAuth()
  const [q, setQ] = useState('')
  const [list, setList] = useState<AuthorOption[] | null>(null)
  const [open, setOpen] = useState(false)
  useEffect(() => {
    if (!open) return
    const t = setTimeout(() => AuthorsApi.search(q).then(setList).catch(() => setList([])), 250)
    return () => clearTimeout(t)
  }, [q, open])
  return (
    <div className="rounded-xl border border-neutral-200 p-2.5 mb-3">
      <p className={lbl}>ওপরে মাঝে বক্তার ছবি (প্রতিবেদক, মতামতদাতা, যেকোনো ছবি বা দৃশ্য)</p>
      <div className="flex flex-wrap gap-1.5 mb-2">
        <Button size="sm" variant="secondary" onClick={() => setOpen(!open)} data-testid="nb-person-reporter">
          প্রতিবেদক বাছুন
        </Button>
        {profile?.avatar && (
          <Button size="sm" variant="ghost" onClick={() => onChange({ ...value, name: profile.name, role: value.role || profile.title || 'প্রতিবেদক', photo: profile.avatar })}>
            আমার ছবি
          </Button>
        )}
      </div>
      {open && (
        <div className="mb-2">
          <input className={inputClass} value={q} onChange={(e) => setQ(e.target.value)} placeholder="নাম লিখে খুঁজুন" autoFocus />
          <div className="max-h-48 overflow-y-auto mt-1 divide-y divide-neutral-100">
            {(list ?? []).slice(0, 20).map((a) => (
              <button
                type="button"
                key={a.id}
                className="w-full flex items-center gap-2 px-1.5 py-2 text-left hover:bg-neutral-50 min-h-[44px]"
                onClick={() => {
                  onChange({ ...value, name: a.name, role: value.role || 'প্রতিবেদক', photo: a.avatar })
                  setOpen(false)
                }}
              >
                {a.avatar ? <img src={a.avatar} alt="" className="w-8 h-8 rounded-full object-cover" /> : <span className="w-8 h-8 rounded-full bg-neutral-200" />}
                <span className="text-[13px] font-semibold">{a.name}</span>
              </button>
            ))}
            {list && !list.length && <p className="text-[12px] text-neutral-400 py-2">কেউ পাওয়া যায়নি</p>}
          </div>
        </div>
      )}
      <ImagePick label="ছবি" value={value.photo ?? ''} onChange={(photo) => onChange({ ...value, photo })} testid="nb-person-photo" />
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <input className={inputClass} value={value.name ?? ''} placeholder="নাম" onChange={(e) => onChange({ ...value, name: e.target.value })} />
        <input className={inputClass} value={value.role ?? ''} placeholder="পরিচয় (যেমন: অর্থনীতিবিদ)" onChange={(e) => onChange({ ...value, role: e.target.value })} />
      </div>
    </div>
  )
}

function VideoForm({ d, set }: { d: NbData; set: (p: NbData) => void }) {
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const last = useRef('')
  async function fetchPreview(u: string) {
    u = u.trim()
    if (!/^https?:\/\//i.test(u) || u === last.current) return
    last.current = u
    setBusy(true)
    setMsg('')
    const yt = youtubeId(u)
    try {
      const p = await apiRequest<LinkPreview>(`/admin/link-preview?url=${encodeURIComponent(u)}`, { timeoutMs: 15000 })
      set({
        url: u,
        provider: p.provider,
        title: d.title || p.title,
        thumb: p.thumbnail,
        yt: p.youtube_id,
        mp4: p.video_url,
        link: p.link,
        orient: p.orientation === 'portrait' ? 'portrait' : 'landscape',
      })
      setMsg(p.provider === 'meeha' ? 'মিহার ভিডিও পাওয়া গেছে।' : p.thumbnail ? 'প্রিভিউ পাওয়া গেছে।' : 'ছবি পাওয়া যায়নি — নিচে নিজে ছবি দিতে পারেন।')
    } catch (e) {
      if (yt) {
        set({ url: u, provider: 'youtube', yt, thumb: `https://i.ytimg.com/vi/${yt}/hqdefault.jpg`, link: `https://www.youtube.com/watch?v=${yt}`, orient: /\/shorts\//.test(u) ? 'portrait' : 'landscape' })
        setMsg('ইউটিউব ভিডিও।')
      } else {
        set({ url: u, provider: /facebook\.com|fb\.watch/i.test(u) ? 'facebook' : 'link', link: u })
        setMsg(describeError(e).message)
      }
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <L label="ভিডিওর লিংক" hint="ইউটিউব, ফেসবুক, অথবা মিহায় প্রকাশিত ভিডিও/সংবাদের লিংক। লিংক দিলেই প্রিভিউ আসবে।">
        <input
          className={inputClass}
          value={d.url ?? ''}
          placeholder="https://…"
          onChange={(e) => set({ url: e.target.value })}
          onBlur={(e) => void fetchPreview(e.target.value)}
          onPaste={(e) => {
            const t = e.clipboardData.getData('text')
            setTimeout(() => void fetchPreview(t), 0)
          }}
          data-testid="nb-video-url"
        />
      </L>
      {busy && <p className="text-[12px] text-brand-700 -mt-2 mb-2">প্রিভিউ আনা হচ্ছে…</p>}
      {msg && !busy && <p className="text-[12px] text-neutral-500 -mt-2 mb-2" data-testid="nb-video-msg">{msg}</p>}
      <L label="শিরোনাম">
        <input className={inputClass} value={d.title ?? ''} onChange={(e) => set({ title: e.target.value })} />
      </L>
      <L label="ক্যাপশন (ঐচ্ছিক)">
        <input className={inputClass} value={d.caption ?? ''} onChange={(e) => set({ caption: e.target.value })} />
      </L>
      <ImagePick label="প্রিভিউ ছবি" value={d.thumb ?? ''} onChange={(thumb) => set({ thumb })} />
      <L label="ভিডিওর আকার">
        <select className={inputClass} value={d.orient ?? 'landscape'} onChange={(e) => set({ orient: e.target.value })}>
          <option value="landscape">আড়াআড়ি ১৬:৯</option>
          <option value="portrait">খাড়া ৯:১৬ (রিলস/শর্টস)</option>
        </select>
      </L>
    </>
  )
}

function Form({ kind, d, set }: { kind: NbKind; d: NbData; set: (p: NbData) => void }) {
  const title = (label = 'শিরোনাম (ঐচ্ছিক)') => (
    <L label={label}>
      <input className={inputClass} value={d.title ?? ''} onChange={(e) => set({ title: e.target.value })} data-testid="nb-title" />
    </L>
  )
  const source = (
    <L label="সূত্র (ঐচ্ছিক)">
      <input className={inputClass} value={d.source ?? ''} placeholder="যেমন: বিবিএস, ২০২৫" onChange={(e) => set({ source: e.target.value })} />
    </L>
  )
  switch (kind) {
    case 'chart': {
      const rows = (d.rows as NbData[]).map((r) => ({ l: r.l ?? '', v1: r.v?.[0] ?? '', v2: r.v?.[1] ?? '' }))
      const two = !!String(d.series?.[1] ?? '').trim() || rows.some((r) => String(r.v2).trim())
      return (
        <>
          <L label="গ্রাফের ধরন">
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
              {[
                ['auto', 'নিজে বাছুক'],
                ['bar', 'খাড়া বার'],
                ['hbar', 'আড়াআড়ি বার'],
                ['line', 'লাইন'],
                ['donut', 'ডোনাট'],
              ].map(([k, t]) => (
                <button
                  type="button"
                  key={k}
                  onClick={() => set({ type: k })}
                  className={`rounded-lg border px-2 py-2 text-[12.5px] min-h-[40px] ${d.type === k ? 'border-brand-600 bg-brand-50 text-brand-800 font-semibold' : 'border-neutral-200'}`}
                  data-testid={`nb-type-${k}`}
                >
                  {t}
                </button>
              ))}
            </div>
          </L>
          {title()}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-2">
            <L label="একক (ঐচ্ছিক)">
              <input className={inputClass} value={d.unit ?? ''} placeholder="যেমন: কোটি টাকা, %, জন" onChange={(e) => set({ unit: e.target.value })} />
            </L>
            <L label="ছোট ব্যাখ্যা (ঐচ্ছিক)">
              <input className={inputClass} value={d.note ?? ''} onChange={(e) => set({ note: e.target.value })} />
            </L>
          </div>
          <div className="grid grid-cols-2 gap-2 mb-3">
            <input className={inputClass} value={d.series?.[0] ?? ''} placeholder="প্রথম সারির নাম (যেমন ২০২৪)" onChange={(e) => set({ series: [e.target.value, d.series?.[1] ?? ''] })} />
            <input className={inputClass} value={d.series?.[1] ?? ''} placeholder="দ্বিতীয় (থাকলে, যেমন ২০২৫)" onChange={(e) => set({ series: [d.series?.[0] ?? '', e.target.value] })} />
          </div>
          <span className={lbl}>সংখ্যাগুলো</span>
          <Rows
            value={rows}
            blank={{ l: '', v1: '', v2: '' }}
            fields={[
              { key: 'l', label: 'নাম', w: 'flex-[2] min-w-[130px]' },
              { key: 'v1', label: 'সংখ্যা', w: 'flex-1 min-w-[80px]' },
              ...(two ? [{ key: 'v2', label: 'দ্বিতীয় সংখ্যা', w: 'flex-1 min-w-[80px]' }] : []),
            ]}
            onChange={(v) => set({ rows: v.map((r) => ({ l: r.l, v: String(r.v2 ?? '').trim() ? [r.v1, r.v2] : [r.v1] })) })}
            bulkHint={'প্রতি লাইনে: নাম | সংখ্যা (| দ্বিতীয় সংখ্যা)\nএক্সেল/গুগল শিট থেকে দুই-তিন কলাম কপি করে সরাসরি পেস্ট করুন।'}
          />
          {source}
        </>
      )
    }
    case 'stats':
      return (
        <>
          {title()}
          <Rows value={d.items} max={6} blank={{ v: '', l: '', n: '' }} fields={[{ key: 'v', label: 'সংখ্যা', w: 'w-[110px]', ph: 'যেমন ৪২%' }, { key: 'l', label: 'কী', ph: 'যেমন ভোট পড়েছে' }, { key: 'n', label: 'ছোট টীকা (ঐচ্ছিক)', w: 'basis-full' }]} onChange={(items) => set({ items })} />
          {source}
        </>
      )
    case 'timeline':
      return (
        <>
          {title()}
          <Rows value={d.items} blank={{ d: '', t: '', x: '' }} fields={[{ key: 'd', label: 'তারিখ/সময়', w: 'w-[140px]' }, { key: 't', label: 'ঘটনা' }, { key: 'x', label: 'বিস্তারিত (ঐচ্ছিক)', area: true }]} onChange={(items) => set({ items })} addLabel="+ আরেকটি ঘটনা" />
          {source}
        </>
      )
    case 'faq':
      return (
        <>
          {title()}
          <Rows value={d.items} blank={{ q: '', a: '' }} fields={[{ key: 'q', label: 'প্রশ্ন', w: 'basis-full' }, { key: 'a', label: 'উত্তর', area: true }]} onChange={(items) => set({ items })} addLabel="+ আরেকটি প্রশ্ন" bulkHint={'প্রতি লাইনে: প্রশ্ন | উত্তর'} />
          <p className="text-[11.5px] text-neutral-500 -mt-1 mb-2">সাইটে এই প্রশ্নোত্তর গুগলের জন্য FAQ স্কিমা হিসেবেও যাবে।</p>
        </>
      )
    case 'video':
      return <VideoForm d={d} set={set} />
    case 'source':
      return (
        <>
          <L label="শিরোনাম">
            <input className={inputClass} value={d.title ?? ''} onChange={(e) => set({ title: e.target.value })} />
          </L>
          <span className={lbl}>সূত্র</span>
          <Rows value={d.items} blank={{ n: '', u: '', x: '' }} fields={[{ key: 'n', label: 'সূত্রের নাম', ph: 'যেমন: বাংলাদেশ ব্যাংক' }, { key: 'u', label: 'লিংক (ঐচ্ছিক)', ph: 'https://…' }, { key: 'x', label: 'কী নেওয়া হয়েছে (ঐচ্ছিক)', w: 'basis-full' }]} onChange={(items) => set({ items })} addLabel="+ আরেকটি সূত্র" />
          <L label="ছবির কৃতিত্ব (ঐচ্ছিক)">
            <input className={inputClass} value={d.photo ?? ''} placeholder="যেমন: ছবি — প্রতিবেদক" onChange={(e) => set({ photo: e.target.value })} />
          </L>
          <L label="কপিরাইট লেখা">
            <textarea className={area} value={d.copy ?? ''} onChange={(e) => set({ copy: e.target.value })} />
          </L>
        </>
      )
    case 'headcard':
      return (
        <>
          <L label="নকশা">
            <div className="grid grid-cols-2 gap-1.5">
              {[
                ['over', 'ছবির ওপর শিরোনাম'],
                ['stack', 'শিরোনাম, নিচে ছবি'],
              ].map(([k, t]) => (
                <button type="button" key={k} onClick={() => set({ style: k })} className={`rounded-lg border px-2 py-2 text-[12.5px] min-h-[40px] ${d.style === k ? 'border-brand-600 bg-brand-50 text-brand-800 font-semibold' : 'border-neutral-200'}`} data-testid={`nb-style-${k}`}>
                  {t}
                </button>
              ))}
            </div>
          </L>
          <L label="বড় চিকন শিরোনাম">
            <textarea className={area} value={d.title ?? ''} onChange={(e) => set({ title: e.target.value })} data-testid="nb-title" />
          </L>
          <L label="ছোট লেখা (ঐচ্ছিক)">
            <textarea className={area} value={d.text ?? ''} onChange={(e) => set({ text: e.target.value })} />
          </L>
          <ImagePick label="কার্ডের ছবি / দৃশ্য" value={d.image ?? ''} onChange={(image) => set({ image })} testid="nb-hc-image" />
          <PersonPick value={d.person ?? {}} onChange={(person) => set({ person })} />
        </>
      )
    case 'keypoints':
      return (
        <>
          <L label="লেবেল">
            <input className={inputClass} value={d.label ?? ''} onChange={(e) => set({ label: e.target.value })} />
          </L>
          {title()}
          <L label="পয়েন্টগুলো (প্রতি লাইনে একটি)">
            <Lines value={d.items} onChange={(items) => set({ items })} ph="প্রতি লাইনে একটি পয়েন্ট" />
          </L>
        </>
      )
    case 'compare':
      return (
        <>
          {title()}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {(['a', 'b'] as const).map((s) => (
              <div key={s} className="rounded-xl border border-neutral-200 p-2.5">
                <input className={`${inputClass} mb-2 font-semibold`} value={d[s]?.label ?? ''} placeholder={s === 'a' ? 'বাম পাশ (যেমন আগে)' : 'ডান পাশ (যেমন এখন)'} onChange={(e) => set({ [s]: { ...d[s], label: e.target.value } })} />
                <Lines value={d[s]?.items ?? []} onChange={(items) => set({ [s]: { ...d[s], items } })} ph="প্রতি লাইনে একটি কথা" />
              </div>
            ))}
          </div>
          <div className="mt-3">{source}</div>
        </>
      )
    case 'steps':
      return (
        <>
          {title()}
          <Rows value={d.items} blank={{ t: '', x: '' }} fields={[{ key: 't', label: 'ধাপ', w: 'basis-full' }, { key: 'x', label: 'বিস্তারিত (ঐচ্ছিক)', area: true }]} onChange={(items) => set({ items })} addLabel="+ আরেকটি ধাপ" />
        </>
      )
    case 'beforeafter':
      return (
        <>
          {title()}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {(['before', 'after'] as const).map((s) => (
              <div key={s} className="rounded-xl border border-neutral-200 p-2.5">
                <ImagePick label={s === 'before' ? 'আগের ছবি' : 'পরের ছবি'} value={d[s]?.src ?? ''} onChange={(src) => set({ [s]: { ...d[s], src } })} testid={`nb-ba-${s}`} />
                <input className={inputClass} value={d[s]?.label ?? ''} placeholder="লেবেল" onChange={(e) => set({ [s]: { ...d[s], label: e.target.value } })} />
              </div>
            ))}
          </div>
          <L label="ক্যাপশন (ঐচ্ছিক)">
            <input className={`${inputClass} mt-3`} value={d.caption ?? ''} onChange={(e) => set({ caption: e.target.value })} />
          </L>
        </>
      )
  }
}

export function NbPreview({ kind, data }: { kind: NbKind; data: NbData }) {
  const ref = useRef<HTMLDivElement>(null)
  const html = useMemo(() => NB().render(kind, nbClean(kind, data)), [kind, data])
  useEffect(() => {
    if (ref.current) NB().hydrate(ref.current, { editor: true })
  }, [html])
  return <div ref={ref} className="nb-preview" dangerouslySetInnerHTML={{ __html: html }} />
}

export default function NewsBlockDialog({
  initial,
  onClose,
  onSave,
}: {
  initial?: { kind: NbKind; data: NbData; isNew?: boolean }
  onClose: () => void
  onSave: (kind: NbKind, data: NbData) => void
}) {
  const [kind, setKind] = useState<NbKind | null>(initial?.kind ?? null)
  const [data, setData] = useState<NbData>(initial?.data ?? {})
  const [tab, setTab] = useState<'form' | 'view'>('form')
  const [err, setErr] = useState('')
  const editing = !!initial && !initial.isNew
  const set = (p: NbData) => setData((d) => ({ ...d, ...p }))
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [onClose])

  function save() {
    if (!kind) return
    const p = nbProblem(kind, data)
    if (p) {
      setErr(p)
      return
    }
    onSave(kind, nbClean(kind, data))
  }

  return (
    <div className="fixed inset-0 z-[60] flex sm:items-center justify-center bg-black/45 sm:p-4" role="dialog" aria-modal="true" aria-label="নিউজ ব্লক" data-testid="nb-dialog">
      <div className="bg-white w-full h-full sm:h-auto sm:max-h-[92vh] sm:max-w-5xl sm:rounded-2xl shadow-xl flex flex-col overflow-hidden">
        <div className="flex items-center gap-2 px-4 py-3 border-b border-neutral-100 shrink-0">
          {kind && !editing && (
            <button type="button" className="text-[13px] text-brand-700 px-1 min-h-[36px]" onClick={() => setKind(null)}>
              ← সব ব্লক
            </button>
          )}
          <h2 className="text-[15px] font-semibold text-neutral-900 flex-1 truncate">{kind ? nbLabel(kind) : 'নিউজ ব্লক যোগ করুন'}</h2>
          <button type="button" onClick={onClose} className="w-9 h-9 grid place-items-center rounded-lg text-neutral-500 hover:bg-neutral-100" aria-label="বন্ধ">
            ✕
          </button>
        </div>

        {!kind ? (
          <div className="p-4 overflow-y-auto grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5" data-testid="nb-kinds">
            {NB_KINDS.map((k) => (
              <button
                type="button"
                key={k.kind}
                className="text-left rounded-xl border border-neutral-200 hover:border-brand-400 hover:bg-brand-50/40 p-3 min-h-[96px]"
                onClick={() => {
                  setKind(k.kind)
                  setData(nbDefaults(k.kind))
                  setErr('')
                }}
                data-testid={`nb-kind-${k.kind}`}
              >
                <span className="text-[22px] leading-none">{k.icon}</span>
                <b className="block text-[13.5px] mt-1.5">{k.label}</b>
                <span className="block text-[11.5px] text-neutral-500 leading-snug mt-0.5">{k.hint}</span>
              </button>
            ))}
          </div>
        ) : (
          <>
            <div className="lg:hidden flex border-b border-neutral-100 shrink-0">
              {(
                [
                  ['form', 'লিখুন'],
                  ['view', 'দেখুন'],
                ] as const
              ).map(([t, l]) => (
                <button type="button" key={t} onClick={() => setTab(t)} className={`flex-1 py-2.5 text-[13.5px] font-semibold border-b-2 ${tab === t ? 'border-brand-600 text-brand-700' : 'border-transparent text-neutral-500'}`} data-testid={`nb-tab-${t}`}>
                  {l}
                </button>
              ))}
            </div>
            <div className="flex-1 min-h-0 lg:grid lg:grid-cols-2">
              <div className={`${tab === 'form' ? 'block' : 'hidden'} lg:block h-full overflow-y-auto p-4`}>
                <Form kind={kind} d={data} set={set} />
              </div>
              <div className={`${tab === 'view' ? 'block' : 'hidden'} lg:block h-full overflow-y-auto p-4 bg-neutral-50 lg:border-l border-neutral-100`}>
                <p className="text-[11.5px] text-neutral-500 mb-2">সাইটে ঠিক এভাবে দেখাবে</p>
                <div className="bg-white rounded-xl p-3 max-w-[680px]" data-testid="nb-preview">
                  <NbPreview key={tab} kind={kind} data={data} />
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2 px-4 py-3 border-t border-neutral-100 shrink-0 pb-[max(12px,env(safe-area-inset-bottom))]">
              <p className="flex-1 text-[12.5px] text-red-600 min-w-0" data-testid="nb-err">{err}</p>
              <Button variant="secondary" onClick={onClose}>
                বাতিল
              </Button>
              <Button onClick={save} data-testid="nb-save">
                {editing ? 'হালনাগাদ করুন' : 'বসান'}
              </Button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
