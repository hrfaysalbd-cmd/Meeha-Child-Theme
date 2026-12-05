import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { InterviewsApi, describeError, type Interview, type IvInput, type IvKind, type IvPhotoAsk, type IvQuestion } from '../lib/api'
import { useAuth } from '../lib/AuthContext'
import { IV_PRESETS } from '../lib/interviewPresets'
import { Badge, Banner, Button, Card, Field, PageHeader, Spinner, bnNumber, inputClass } from '../components/ui'
import { IconArrowLeft, IconCamera, IconCopy, IconPlus, IconRefresh, IconShare, IconTrash, IconX } from '../components/Icon'
import { IV_REVIEW, IV_STATUS } from './Interviews'
import { IvFace } from '../components/interview/IvThread'

/**
 * r54 (site r56) — make or change a সাক্ষাৎকার: ready-made question sets, the pictures to ask for at
 * the end, whether to ask a phone number / a photo, the thank-you line, and the link to send.
 * A live interview uses the same screen (its prepared questions become one-tap chips in the console).
 */

const DEFAULT_THANKS = 'ধন্যবাদ {নাম}, আপনার সাক্ষাৎকারটি গ্রহণ করা হয়েছে। কোনো তথ্যের প্রয়োজন হলে আবার যোগাযোগ করা হবে।'
const ASK = ['জিজ্ঞেস করবেন না', 'ইচ্ছা হলে', 'অবশ্যই দিতে হবে']

export function shareText(iv: { title: string; link: string; kind: IvKind }) {
  return iv.kind === 'live'
    ? `আসসালামু আলাইকুম। মিহা নিউজের লাইভ সাক্ষাৎকার: "${iv.title}"। সময়মতো এই লিংকটি খুলে যুক্ত হোন: ${iv.link}`
    : `আসসালামু আলাইকুম। মিহা নিউজের পক্ষ থেকে "${iv.title}" বিষয়ে আপনার সাক্ষাৎকার নিতে চাই। এই লিংকে প্রশ্নগুলোর উত্তর দিন: ${iv.link}`
}

export default function InterviewEdit() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const { profile } = useAuth()
  const isNew = !id
  const [kind, setKind] = useState<IvKind>(params.get('kind') === 'live' ? 'live' : 'form')
  const [iv, setIv] = useState<Interview | null>(null)
  const [v, setV] = useState<Required<Omit<IvInput, 'kind'>>>({
    title: '',
    intro: '',
    questions: [],
    photo_asks: [],
    ask_phone: 1,
    ask_photo: 1,
    thanks: DEFAULT_THANKS,
    status: 'open',
    closes_at: '',
    host_name: profile?.name ?? '',
    host_role: profile?.title || 'মিহা নিউজ',
  })
  const [loading, setLoading] = useState(!isNew)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ kind: 'error' | 'success' | 'info'; text: string } | null>(null)
  const [preset, setPreset] = useState('')

  useEffect(() => {
    if (isNew) return
    InterviewsApi.get(Number(id))
      .then((d) => {
        setIv(d)
        setKind(d.kind)
        setV({
          title: d.title,
          intro: d.intro,
          questions: d.questions,
          photo_asks: d.photo_asks,
          ask_phone: d.ask_phone,
          ask_photo: d.ask_photo,
          thanks: d.thanks,
          status: d.status,
          closes_at: d.closes_at,
          host_name: d.host.name,
          host_role: d.host.role,
        })
      })
      .catch((e) => setMsg({ kind: 'error', text: describeError(e).message }))
      .finally(() => setLoading(false))
  }, [id, isNew])

  const set = <K extends keyof typeof v>(k: K, val: (typeof v)[K]) => setV((p) => ({ ...p, [k]: val }))
  const setQ = (i: number, patch: Partial<IvQuestion>) => set('questions', v.questions.map((q, j) => (j === i ? { ...q, ...patch } : q)))
  const moveQ = (i: number, d: number) => {
    const a = [...v.questions]
    const j = i + d
    if (j < 0 || j >= a.length) return
    ;[a[i], a[j]] = [a[j], a[i]]
    set('questions', a)
  }
  const setP = (i: number, patch: Partial<IvPhotoAsk>) => set('photo_asks', v.photo_asks.map((p, j) => (j === i ? { ...p, ...patch } : p)))

  function applyPreset(key: string) {
    setPreset(key)
    const p = IV_PRESETS.find((x) => x.key === key)
    if (!p) return
    const keep = v.questions.filter((q) => q.text.trim()).length
    if (keep && !window.confirm('এখনকার প্রশ্নগুলোর জায়গায় এই সেটের প্রশ্ন বসবে। চালিয়ে যাবেন?')) return
    setV((o) => ({ ...o, intro: o.intro.trim() ? o.intro : p.intro, questions: p.questions.map((q) => ({ ...q })), photo_asks: kind === 'form' ? p.photo_asks.map((a) => ({ ...a })) : o.photo_asks }))
  }

  async function save() {
    setMsg(null)
    if (!v.title.trim()) return setMsg({ kind: 'error', text: 'সাক্ষাৎকারের একটি শিরোনাম দিন।' })
    const questions = v.questions.filter((q) => q.text.trim())
    if (kind === 'form' && !questions.length) return setMsg({ kind: 'error', text: 'অন্তত একটি প্রশ্ন দিন।' })
    setBusy(true)
    try {
      const body: IvInput = { ...v, questions, photo_asks: v.photo_asks.filter((p) => p.label.trim()) }
      if (isNew) {
        const d = await InterviewsApi.create({ ...body, kind })
        if (d.kind === 'live' && d.session_id) navigate(`/app/interviews/session/${d.session_id}`, { replace: true })
        else navigate(`/app/interviews/${d.id}`, { replace: true, state: { created: true } })
        return
      }
      const d = await InterviewsApi.update(Number(id), body)
      setIv((o) => ({ ...d, list: o?.list }))
      setMsg({ kind: 'success', text: 'সংরক্ষিত হয়েছে। আগে জমা পড়া সাক্ষাৎকারের প্রশ্ন বদলাবে না।' })
    } catch (e) {
      setMsg({ kind: 'error', text: describeError(e).message })
    } finally {
      setBusy(false)
    }
  }

  async function relink() {
    if (!iv || !window.confirm('নতুন লিংক বানালে আগের লিংকটি আর কাজ করবে না। চালিয়ে যাবেন?')) return
    try {
      const d = await InterviewsApi.relink(iv.id)
      setIv((o) => ({ ...d, list: o?.list }))
      setMsg({ kind: 'success', text: 'নতুন লিংক তৈরি হয়েছে।' })
    } catch (e) {
      setMsg({ kind: 'error', text: describeError(e).message })
    }
  }

  async function remove() {
    if (!iv || !window.confirm('ফর্মটি ও এর সব জমা পড়া উত্তর মুছে যাবে। নিশ্চিত?')) return
    try {
      await InterviewsApi.remove(iv.id)
      navigate('/app/interviews?tab=forms', { replace: true })
    } catch (e) {
      setMsg({ kind: 'error', text: describeError(e).message })
    }
  }

  if (loading) return <Spinner className="mt-16" />

  return (
    <div className="max-w-5xl">
      <Link to="/app/interviews?tab=forms" className="inline-flex items-center gap-1 text-[13px] text-neutral-500 hover:text-neutral-800 mb-2">
        <IconArrowLeft className="w-4 h-4" /> সাক্ষাৎকার
      </Link>
      <PageHeader
        title={isNew ? (kind === 'live' ? 'নতুন লাইভ সাক্ষাৎকার' : 'নতুন অনলাইন সাক্ষাৎকার ফর্ম') : v.title || 'সাক্ষাৎকার'}
        subtitle={kind === 'live' ? 'অতিথি লিংক খুলে যুক্ত হলে চ্যাটের মতো করে প্রশ্ন করবেন; সাইটে চাইলে লাইভ দেখানো যায়।' : 'অতিথি লিংক খুলে নাম, পরিচয়, ছবি দিয়ে একটি একটি করে প্রশ্নের উত্তর দেবেন।'}
      />
      {msg && <Banner kind={msg.kind}>{msg.text}</Banner>}

      {iv && <LinkCard iv={iv} onRelink={relink} />}

      <div className="grid lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-4 items-start">
        <div className="space-y-4">
          <Card className="p-5 space-y-3">
            <Field label="শিরোনাম" required>
              <input className={inputClass} value={v.title} onChange={(e) => set('title', e.target.value)} placeholder="যেমন: শিল্পনগরীর আগুন — প্রত্যক্ষদর্শীর বয়ান" maxLength={250} />
            </Field>
            <Field label="শুরুর কথা (অতিথি প্রথমে দেখবেন, সাইটেও থাকবে)">
              <textarea className={`${inputClass} min-h-[72px]`} value={v.intro} onChange={(e) => set('intro', e.target.value)} maxLength={2000} />
            </Field>
            <div className="grid sm:grid-cols-2 gap-3">
              <Field label="সাক্ষাৎকার নিচ্ছেন">
                <input className={inputClass} value={v.host_name} onChange={(e) => set('host_name', e.target.value)} />
              </Field>
              <Field label="পদবি">
                <input className={inputClass} value={v.host_role} onChange={(e) => set('host_role', e.target.value)} />
              </Field>
            </div>
          </Card>

          <Card className="p-5">
            <div className="flex items-center justify-between gap-2 mb-3">
              <p className="text-[14px] font-semibold text-neutral-800">
                {kind === 'live' ? 'প্রস্তুত প্রশ্ন (কনসোলে এক চাপে পাঠানো যাবে)' : 'প্রশ্ন'} <span className="text-neutral-400 font-normal">{bnNumber(v.questions.length)}টি</span>
              </p>
              <select className={`${inputClass} w-auto`} value={preset} onChange={(e) => applyPreset(e.target.value)} aria-label="তৈরি প্রশ্নের সেট">
                <option value="">তৈরি প্রশ্নের সেট বাছুন…</option>
                {IV_PRESETS.map((p) => (
                  <option key={p.key} value={p.key}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
            <ol className="space-y-2.5">
              {v.questions.map((q, i) => (
                <li key={i} className="rounded-xl border border-neutral-200 p-3">
                  <div className="flex items-start gap-2">
                    <span className="mt-2 w-6 h-6 shrink-0 rounded-full bg-brand-50 text-brand-700 text-[12px] font-bold inline-flex items-center justify-center">{bnNumber(i + 1)}</span>
                    <textarea
                      className={`${inputClass} min-h-[44px]`}
                      rows={2}
                      value={q.text}
                      onChange={(e) => setQ(i, { text: e.target.value })}
                      placeholder="প্রশ্নটি লিখুন"
                      aria-label={`প্রশ্ন ${i + 1}`}
                    />
                    <div className="flex flex-col">
                      <button className="text-neutral-400 hover:text-neutral-800 px-1 disabled:opacity-30" onClick={() => moveQ(i, -1)} disabled={i === 0} aria-label="ওপরে">
                        ▲
                      </button>
                      <button className="text-neutral-400 hover:text-neutral-800 px-1 disabled:opacity-30" onClick={() => moveQ(i, 1)} disabled={i === v.questions.length - 1} aria-label="নিচে">
                        ▼
                      </button>
                    </div>
                    <button className="mt-2 text-neutral-400 hover:text-red-600" onClick={() => set('questions', v.questions.filter((_, j) => j !== i))} aria-label="প্রশ্নটি বাদ দিন">
                      <IconX className="w-4 h-4" />
                    </button>
                  </div>
                  {kind === 'form' && (
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 mt-2 pl-8 text-[12.5px] text-neutral-600">
                      <label className="flex items-center gap-1.5">
                        <input type="checkbox" checked={!!q.required} onChange={(e) => setQ(i, { required: e.target.checked })} /> উত্তর জরুরি
                      </label>
                      <label className="flex items-center gap-1.5">
                        <input type="checkbox" checked={!!q.long} onChange={(e) => setQ(i, { long: e.target.checked })} /> বড় উত্তর
                      </label>
                      <input className={`${inputClass} flex-1 min-w-[12rem] py-1.5 text-[12.5px]`} value={q.hint ?? ''} onChange={(e) => setQ(i, { hint: e.target.value })} placeholder="ছোট নির্দেশনা (ইচ্ছা হলে)" />
                    </div>
                  )}
                </li>
              ))}
            </ol>
            <button className="mt-3 inline-flex items-center gap-1 text-[13px] font-semibold text-brand-600" onClick={() => set('questions', [...v.questions, { text: '', long: false, required: false, hint: '' }])}>
              <IconPlus className="w-4 h-4" /> প্রশ্ন যোগ করুন
            </button>
          </Card>

          {kind === 'form' && (
            <Card className="p-5">
              <p className="text-[14px] font-semibold text-neutral-800 mb-1 flex items-center gap-1.5">
                <IconCamera className="w-4 h-4 text-brand-600" /> শেষে যে ছবি চাইবেন
              </p>
              <p className="text-[12.5px] text-neutral-500 mb-3">যেমন "ঘটনার ছবি"। প্রশ্নগুলোর পরে অতিথি এখানে ছবি দেবেন; সাইটে উত্তরের সঙ্গে দেখানো হবে।</p>
              <div className="space-y-2.5">
                {v.photo_asks.map((p, i) => (
                  <div key={i} className="rounded-xl border border-neutral-200 p-3 grid sm:grid-cols-[1fr_auto_auto_auto] gap-2 items-center">
                    <input className={inputClass} value={p.label} onChange={(e) => setP(i, { label: e.target.value })} placeholder="যেমন: ঘটনার ছবি" aria-label="ছবির ঘরের নাম" />
                    <label className="flex items-center gap-1 text-[12.5px] text-neutral-600">
                      সর্বোচ্চ
                      <select className={`${inputClass} w-auto py-1`} value={p.max ?? 3} onChange={(e) => setP(i, { max: Number(e.target.value) })}>
                        {[1, 2, 3, 4, 5, 6, 8, 10].map((n) => (
                          <option key={n} value={n}>
                            {bnNumber(n)}টি
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="flex items-center gap-1 text-[12.5px] text-neutral-600">
                      <input type="checkbox" checked={!!p.required} onChange={(e) => setP(i, { required: e.target.checked })} /> জরুরি
                    </label>
                    <button className="text-neutral-400 hover:text-red-600 justify-self-end" onClick={() => set('photo_asks', v.photo_asks.filter((_, j) => j !== i))} aria-label="বাদ দিন">
                      <IconX className="w-4 h-4" />
                    </button>
                    <input className={`${inputClass} sm:col-span-4 py-1.5 text-[12.5px]`} value={p.hint ?? ''} onChange={(e) => setP(i, { hint: e.target.value })} placeholder="ছোট নির্দেশনা (ইচ্ছা হলে)" />
                  </div>
                ))}
              </div>
              {v.photo_asks.length < 5 && (
                <button className="mt-3 inline-flex items-center gap-1 text-[13px] font-semibold text-brand-600" onClick={() => set('photo_asks', [...v.photo_asks, { label: '', hint: '', max: 3, required: false }])}>
                  <IconPlus className="w-4 h-4" /> ছবির ঘর যোগ করুন
                </button>
              )}
            </Card>
          )}
        </div>

        <div className="space-y-4">
          <Card className="p-5 space-y-3">
            <p className="text-[14px] font-semibold text-neutral-800">অতিথির কাছে যা চাইবেন</p>
            {(
              [
                ['ask_phone', 'মোবাইল নম্বর (সাইটে কখনো দেখানো হয় না)'],
                ['ask_photo', 'অতিথির নিজের ছবি'],
              ] as const
            ).map(([k, l]) => (
              <Field key={k} label={l}>
                <div className="flex rounded-lg border border-neutral-200 overflow-hidden text-[12.5px]">
                  {ASK.map((a, n) => (
                    <button key={n} onClick={() => set(k, n)} className={`flex-1 px-2 py-1.5 ${v[k] === n ? 'bg-neutral-900 text-white' : 'bg-white text-neutral-700 hover:bg-neutral-50'}`}>
                      {a}
                    </button>
                  ))}
                </div>
              </Field>
            ))}
            {kind === 'form' && (
              <>
                <Field label="ধন্যবাদ বার্তা ({নাম} জায়গায় অতিথির নাম বসবে)">
                  <textarea className={`${inputClass} min-h-[72px]`} value={v.thanks} onChange={(e) => set('thanks', e.target.value)} maxLength={600} />
                </Field>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="অবস্থা">
                    <select className={inputClass} value={v.status} onChange={(e) => set('status', e.target.value as 'open' | 'closed')}>
                      <option value="open">খোলা</option>
                      <option value="closed">বন্ধ</option>
                    </select>
                  </Field>
                  <Field label="শেষ তারিখ (ইচ্ছা হলে)">
                    <input type="date" className={inputClass} value={v.closes_at} onChange={(e) => set('closes_at', e.target.value)} />
                  </Field>
                </div>
              </>
            )}
          </Card>
          <div className="flex flex-wrap gap-2">
            <Button onClick={save} disabled={busy} data-testid="iv-save">
              {busy ? 'সংরক্ষণ হচ্ছে…' : isNew ? (kind === 'live' ? 'লাইভ সাক্ষাৎকার তৈরি করুন' : 'ফর্ম তৈরি করে লিংক নিন') : 'সংরক্ষণ করুন'}
            </Button>
            {iv && (
              <Button variant="danger" onClick={remove}>
                <IconTrash className="w-4 h-4" /> মুছুন
              </Button>
            )}
          </div>
          {iv?.list && iv.kind === 'form' && (
            <Card className="overflow-hidden">
              <p className="px-4 pt-3 pb-2 text-[13.5px] font-semibold text-neutral-800">এই ফর্মে যাঁরা উত্তর দিয়েছেন ({bnNumber(iv.list.length)})</p>
              {!iv.list.length ? (
                <p className="px-4 pb-4 text-[12.5px] text-neutral-500">এখনো কেউ উত্তর দেননি। লিংকটি অতিথিকে পাঠান।</p>
              ) : (
                <ul className="divide-y divide-neutral-100">
                  {iv.list.map((s) => (
                    <li key={s.id}>
                      <Link to={`/app/interviews/session/${s.id}`} className="flex items-center gap-2.5 px-4 py-2.5 hover:bg-neutral-50">
                        <IvFace url={s.guest.photo?.url} name={s.guest.name} size={32} />
                        <span className="min-w-0 flex-1">
                          <b className="block text-[13px] truncate">{s.guest.name}</b>
                          <span className="block text-[11.5px] text-neutral-500">{s.when_bn}</span>
                        </span>
                        <Badge tone={IV_STATUS[s.status].tone}>{IV_STATUS[s.status].label}</Badge>
                        <Badge tone={IV_REVIEW[s.review].tone}>{IV_REVIEW[s.review].label}</Badge>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          )}
        </div>
      </div>
    </div>
  )
}

export function LinkCard({ iv, onRelink }: { iv: Pick<Interview, 'title' | 'link' | 'kind' | 'open'>; onRelink?: () => void }) {
  const [copied, setCopied] = useState('')
  const copy = (text: string, what: string) =>
    navigator.clipboard?.writeText(text).then(() => {
      setCopied(what)
      setTimeout(() => setCopied(''), 1800)
    })
  return (
    <Card className="p-4 mb-4 bg-gradient-to-r from-brand-50 to-white border-brand-100">
      <p className="text-[12.5px] font-semibold text-neutral-600 mb-1.5">অতিথিকে এই লিংকটি পাঠান {iv.kind === 'form' && !iv.open && <Badge tone="neutral">ফর্মটি এখন বন্ধ</Badge>}</p>
      <div className="flex flex-wrap items-center gap-2">
        <code className="flex-1 min-w-[14rem] text-[13px] bg-white border border-neutral-200 rounded-lg px-3 py-2 break-all" data-testid="iv-link">
          {iv.link}
        </code>
        <Button size="sm" variant="secondary" onClick={() => copy(iv.link, 'link')}>
          <IconCopy className="w-4 h-4" /> {copied === 'link' ? 'কপি হয়েছে' : 'লিংক কপি'}
        </Button>
        <Button size="sm" variant="secondary" onClick={() => copy(shareText(iv), 'msg')}>
          <IconCopy className="w-4 h-4" /> {copied === 'msg' ? 'কপি হয়েছে' : 'বার্তাসহ কপি'}
        </Button>
        <a href={`https://wa.me/?text=${encodeURIComponent(shareText(iv))}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 text-white px-2.5 py-1.5 text-[12.5px] font-semibold hover:bg-emerald-700">
          <IconShare className="w-4 h-4" /> হোয়াটসঅ্যাপ
        </a>
        {onRelink && (
          <Button size="sm" variant="ghost" onClick={onRelink}>
            <IconRefresh className="w-4 h-4" /> নতুন লিংক
          </Button>
        )}
      </div>
    </Card>
  )
}
