import { useCallback, useEffect, useState } from 'react'
import { CivicApi, describeError, PlayApi, TipsApi, type CivicKind, type CivicList, type CivicRow, type CivicSettings, type PlayInsights, type TipPerson } from '../lib/api'
import { Badge, Banner, Button, Card, EmptyState, ErrorRetry, Field, Modal, Spinner, bnNumber, inputClass } from '../components/ui'
import { IconCheck, IconExternalLink, IconPlus, IconRefresh, IconTrash, IconX } from '../components/Icon'

/**
 * r70 — মিহা খেলা ফেজ ৩–৪ ডেস্ক পাতা:
 *  - পাঠকের জমা: এলাকার সমস্যা (পাঠক সাংবাদিক), যাচাইয়ের অনুরোধ, সমাধান কর্নারের নায়ক
 *  - ইনসাইট: কারা ফিরে আসছে, কোন খেলা শেষ হয় না, কোন প্রশ্ন সবচেয়ে কঠিন, Meeha Prep-এ পাঠানো
 * Nothing a reader sends is public until a person here approves it.
 */

const KIND_LABEL: Record<CivicKind, string> = { problem: '📍 এলাকার সমস্যা', claim: '🔍 যাচাইয়ের অনুরোধ', hero: '🌱 সমাধানের নায়ক' }
const KIND_HELP: Record<CivicKind, string> = {
  problem: 'পাঠকেরা নিজের এলাকার সমস্যা ছবিসহ পাঠান। অনুমোদন দিলে খেলা অ্যাপের "এলাকা" ও "অংশ নিন" পাতায় দেখায়, অন্যরা "আমারও সমস্যা" ভোট দেন। ভোট বেশি হলে ডেস্কে সতর্কবার্তা আসে। প্রতিনিধি দিন, খবর প্রকাশ হলে লিংক বসান।',
  claim: 'পাঠকেরা যে দাবি বা ভাইরাল পোস্ট যাচাই করতে চান। রায় দিলে অনুরোধটি "উত্তর হয়েছে" হয়ে যাচাই কেন্দ্রে দেখায়।',
  hero: 'যাঁরা নিজের এলাকায় সমস্যার সমাধান করেছেন। "মনোনীত" করলে এ সপ্তাহের ভোটে ওঠেন; সপ্তাহ শেষে সবচেয়ে বেশি ভোট পাওয়া জন নিজে থেকেই "সপ্তাহের নায়ক" হন।',
}
const TONE: Record<string, 'amber' | 'emerald' | 'neutral' | 'red' | 'blue'> = {
  pending: 'amber',
  open: 'blue',
  working: 'blue',
  checking: 'blue',
  nominee: 'blue',
  reported: 'emerald',
  solved: 'emerald',
  done: 'emerald',
  winner: 'emerald',
  past: 'neutral',
  rejected: 'red',
}
/** What "approve" means for each kind. */
const APPROVE: Record<CivicKind, [string, string]> = { problem: ['open', 'অনুমোদন'], claim: ['checking', 'যাচাই শুরু'], hero: ['nominee', 'মনোনীত করুন'] }

export function CivicDesk({ canDelete, canSettings }: { canDelete: boolean; canSettings: boolean }) {
  const [kind, setKind] = useState<CivicKind>('problem')
  const [status, setStatus] = useState('')
  const [q, setQ] = useState('')
  const [data, setData] = useState<CivicList | null>(null)
  const [err, setErr] = useState<unknown>(null)
  const [msg, setMsg] = useState<{ kind: 'success' | 'error' | 'info'; text: string } | null>(null)
  const [open, setOpen] = useState<CivicRow | null>(null)
  const [nominate, setNominate] = useState(false)
  const [people, setPeople] = useState<TipPerson[]>([])

  const load = useCallback(() => {
    setErr(null)
    CivicApi.list(kind, status, q.trim())
      .then(setData)
      .catch(setErr)
  }, [kind, status, q])

  useEffect(() => {
    const t = window.setTimeout(load, q ? 350 : 0)
    return () => window.clearTimeout(t)
  }, [load, q])
  useEffect(() => {
    TipsApi.people()
      .then((r) => setPeople(r.items))
      .catch(() => undefined)
  }, [])

  const replace = (it: CivicRow) => {
    setData((d) => (d ? { ...d, rows: d.rows.map((x) => (x.id === it.id ? it : x)) } : d))
    if (open?.id === it.id) setOpen(it)
  }

  const quick = async (it: CivicRow, st: string) => {
    setMsg(null)
    try {
      const r = await CivicApi.update(it.id, { status: st })
      replace(r.item)
    } catch (e) {
      setMsg({ kind: 'error', text: describeError(e).message })
    }
  }

  const statuses = data?.statuses[kind] ?? {}
  const counts = data?.counts[kind] ?? {}
  const pending = (k: CivicKind) => data?.counts[k]?.pending ?? 0

  return (
    <div>
      <div className="flex gap-1.5 overflow-x-auto pb-2 mb-2" role="tablist">
        {(Object.keys(KIND_LABEL) as CivicKind[]).map((k) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={kind === k}
            onClick={() => {
              setKind(k)
              setStatus('')
              setData(null)
            }}
            className={`shrink-0 rounded-xl border px-3 py-2 text-[13px] font-semibold whitespace-nowrap ${kind === k ? 'border-brand-500 bg-brand-50 text-brand-700' : 'border-neutral-200 bg-white text-neutral-700'}`}
          >
            {KIND_LABEL[k]}
            {pending(k) > 0 && <span className="ml-1.5 rounded-full bg-amber-500 text-white text-[11px] px-1.5 py-0.5">{bnNumber(pending(k))}</span>}
          </button>
        ))}
      </div>

      <Card className="p-4 mb-3 text-[12.5px] text-neutral-600 leading-relaxed">{KIND_HELP[kind]}</Card>
      {msg && <Banner kind={msg.kind}>{msg.text}</Banner>}

      <Card className="p-0 mb-4">
        <div className="flex flex-wrap items-center gap-2 px-4 py-3 border-b border-neutral-100">
          <div className="flex gap-1 overflow-x-auto max-w-full">
            <button type="button" onClick={() => setStatus('')} className={`shrink-0 rounded-full px-2.5 py-1 text-[12px] ${status === '' ? 'bg-neutral-900 text-white' : 'bg-neutral-100 text-neutral-700'}`}>
              সব
            </button>
            {Object.entries(statuses).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setStatus(k)}
                className={`shrink-0 rounded-full px-2.5 py-1 text-[12px] whitespace-nowrap ${status === k ? 'bg-neutral-900 text-white' : 'bg-neutral-100 text-neutral-700'}`}
              >
                {label} {counts[k] ? bnNumber(counts[k]) : ''}
              </button>
            ))}
          </div>
          <input className={inputClass + ' !py-1.5 sm:w-56 sm:ml-auto'} placeholder="খুঁজুন: শিরোনাম, জেলা…" value={q} onChange={(e) => setQ(e.target.value)} />
          {kind === 'hero' && (
            <Button size="sm" variant="secondary" onClick={() => setNominate(true)}>
              <IconPlus className="w-3.5 h-3.5" /> ডেস্ক থেকে মনোনয়ন
            </Button>
          )}
        </div>
        {err && !data ? (
          <div className="p-4">
            <ErrorRetry error={err} onRetry={load} />
          </div>
        ) : !data ? (
          <Spinner className="my-8" />
        ) : data.rows.length === 0 ? (
          <EmptyState>এখানে এখনো কিছু নেই।</EmptyState>
        ) : (
          <ul className="divide-y divide-neutral-100">
            {data.rows.map((it) => (
              <li key={it.id} className="px-4 py-3">
                <div className="flex gap-3">
                  {it.photo ? (
                    <button type="button" onClick={() => setOpen(it)} className="shrink-0">
                      <img src={it.photo} alt="" className="w-16 h-16 rounded-lg object-cover bg-neutral-100" loading="lazy" />
                    </button>
                  ) : null}
                  <div className="min-w-0 flex-1">
                    <button type="button" onClick={() => setOpen(it)} className="text-left text-[14px] font-semibold text-neutral-900 leading-snug break-words hover:underline">
                      {it.title}
                    </button>
                    <div className="mt-0.5 text-[12.5px] text-neutral-600 line-clamp-2 break-words">{it.body}</div>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[12px] text-neutral-500">
                      <Badge tone={TONE[it.status] ?? 'neutral'}>{it.label}</Badge>
                      {it.verdict && (
                        <span className="rounded-full px-2 py-0.5 text-[11.5px] font-medium text-white" style={{ background: it.verdict.color }}>
                          {it.verdict.label}
                        </span>
                      )}
                      {it.district && <span>📍 {it.district}</span>}
                      <span>· {it.nick || 'নাম নেই'}</span>
                      <span>· {it.ago}</span>
                      {it.kind !== 'claim' || it.votes ? <span>· 👍 {bnNumber(it.votes)}</span> : null}
                      {it.assignee_name && <span>· 🎙️ {it.assignee_name}</span>}
                      {it.sender && it.sender.sent > 1 && (
                        <span title="এই পাঠক মোট কতগুলো পাঠিয়েছেন / কতগুলো প্রকাশ হয়েছে">
                          · পাঠিয়েছেন {bnNumber(it.sender.sent)}, প্রকাশ {bnNumber(it.sender.published)}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {it.status === 'pending' && (
                    <>
                      <Button size="sm" variant="success" onClick={() => quick(it, APPROVE[kind][0])}>
                        <IconCheck className="w-3.5 h-3.5" /> {APPROVE[kind][1]}
                      </Button>
                      <Button size="sm" variant="secondary" onClick={() => quick(it, 'rejected')}>
                        <IconX className="w-3.5 h-3.5" /> প্রকাশ নয়
                      </Button>
                    </>
                  )}
                  <Button size="sm" variant="secondary" onClick={() => setOpen(it)}>
                    খুলুন ও কাজ করুন
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {data && <CivicSettingsCard initial={data.settings} canEdit={canSettings} onSaved={(st) => setData((d) => (d ? { ...d, settings: st } : d))} />}

      {open && data && (
        <CivicModal
          row={open}
          data={data}
          people={people}
          canDelete={canDelete}
          onClose={() => setOpen(null)}
          onSaved={(it, text) => {
            replace(it)
            setMsg({ kind: 'success', text })
          }}
          onDeleted={(id) => {
            setData((d) => (d ? { ...d, rows: d.rows.filter((x) => x.id !== id) } : d))
            setOpen(null)
            setMsg({ kind: 'success', text: 'মুছে ফেলা হয়েছে।' })
          }}
        />
      )}
      {nominate && (
        <NominateModal
          onClose={() => setNominate(false)}
          onSaved={(it) => {
            setNominate(false)
            setData((d) => (d ? { ...d, rows: [it, ...d.rows] } : d))
            setMsg({ kind: 'success', text: 'মনোনয়ন যোগ হয়েছে — এ সপ্তাহের ভোটে দেখাবে।' })
          }}
        />
      )}
    </div>
  )
}

function CivicModal({
  row,
  data,
  people,
  canDelete,
  onClose,
  onSaved,
  onDeleted,
}: {
  row: CivicRow
  data: CivicList
  people: TipPerson[]
  canDelete: boolean
  onClose: () => void
  onSaved: (it: CivicRow, text: string) => void
  onDeleted: (id: number) => void
}) {
  const [status, setStatus] = useState(row.status)
  const [title, setTitle] = useState(row.title)
  const [body, setBody] = useState(row.body)
  const [reply, setReply] = useState(row.reply)
  const [verdict, setVerdict] = useState(row.verdict?.key ?? '')
  const [postUrl, setPostUrl] = useState(row.post?.url ?? '')
  const [assignee, setAssignee] = useState(row.assignee || 0)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const statuses = data.statuses[row.kind] ?? {}
  const near = people.filter((p) => row.district && p.district && (p.district.includes(row.district) || row.district.includes(p.district)))
  const others = people.filter((p) => !near.includes(p))

  const save = async () => {
    setBusy(true)
    setErr('')
    const body2: Parameters<typeof CivicApi.update>[1] = {}
    if (status !== row.status) body2.status = status
    if (title !== row.title) body2.title = title
    if (body !== row.body) body2.body = body
    if (reply !== row.reply) body2.reply = reply
    if (verdict !== (row.verdict?.key ?? '')) body2.verdict = verdict
    if (assignee !== (row.assignee || 0)) body2.assignee = assignee
    const url = postUrl.trim()
    if (url !== (row.post?.url ?? '')) body2.post_url = url
    try {
      const r = await CivicApi.update(row.id, body2)
      let text = 'সংরক্ষণ হয়েছে।'
      if (url && body2.post_url !== undefined && !r.item.post_id) text = 'সংরক্ষণ হয়েছে, কিন্তু খবরের লিংকটি মিহা নিউজের কোনো পোস্টের সঙ্গে মেলেনি।'
      else if (url && body2.post_url !== undefined && !r.item.post) text = 'সংরক্ষণ হয়েছে। খবরটি প্রকাশ হলে পাঠকেরা লিংক দেখবেন।'
      else if (body2.assignee) text = 'সংরক্ষণ হয়েছে। প্রতিনিধিকে নোটিফিকেশন পাঠানো হয়েছে।'
      onSaved(r.item, text)
      onClose()
    } catch (e) {
      setErr(describeError(e).message)
    } finally {
      setBusy(false)
    }
  }

  const remove = async () => {
    if (!window.confirm('এটি ও এর ছবি পুরোপুরি মুছে ফেলবেন?')) return
    setBusy(true)
    try {
      await CivicApi.remove(row.id)
      onDeleted(row.id)
    } catch (e) {
      setErr(describeError(e).message)
      setBusy(false)
    }
  }

  return (
    <Modal title={KIND_LABEL[row.kind]} onClose={onClose}>
      {err && <Banner kind="error">{err}</Banner>}
      {row.photo && (
        <a href={row.photo} target="_blank" rel="noopener" className="block mb-3">
          <img src={row.photo} alt="" className="w-full max-h-72 object-contain rounded-lg bg-neutral-100" />
        </a>
      )}
      <div className="mb-3 text-[12.5px] text-neutral-500 flex flex-wrap gap-x-2">
        <span>{row.nick || 'নাম নেই'}</span>
        {row.district && <span>· 📍 {row.district}</span>}
        <span>· {row.ago}</span>
        {row.player && <span>· পাঠক #{row.player}</span>}
        {row.sender && <span>· মোট পাঠিয়েছেন {bnNumber(row.sender.sent)}, প্রকাশ {bnNumber(row.sender.published)}</span>}
        {row.link && (
          <a href={row.link} target="_blank" rel="noopener nofollow" className="text-brand-600 hover:underline inline-flex items-center gap-0.5">
            <IconExternalLink className="w-3.5 h-3.5" /> পাঠকের দেওয়া লিংক
          </a>
        )}
      </div>
      <Field label="অবস্থা">
        <select className={inputClass} value={status} onChange={(e) => setStatus(e.target.value)}>
          {Object.entries(statuses).map(([k, l]) => (
            <option key={k} value={k}>
              {l}
            </option>
          ))}
        </select>
      </Field>
      <Field label={row.kind === 'hero' ? 'নাম ও পরিচয়' : row.kind === 'claim' ? 'দাবি' : 'শিরোনাম'}>
        <input className={inputClass} value={title} onChange={(e) => setTitle(e.target.value)} />
      </Field>
      <Field label="বিস্তারিত (দরকার হলে ভাষা ঠিক করে দিন)">
        <textarea className={inputClass + ' min-h-[90px]'} value={body} onChange={(e) => setBody(e.target.value)} />
      </Field>
      {row.kind === 'claim' && (
        <Field label="রায় (দিলে অনুরোধটি 'উত্তর হয়েছে' হবে)">
          <select className={inputClass} value={verdict} onChange={(e) => setVerdict(e.target.value)}>
            <option value="">— এখনো নয় —</option>
            {data.verdicts.map((v) => (
              <option key={v.key} value={v.key}>
                {v.label}
              </option>
            ))}
          </select>
        </Field>
      )}
      {row.kind === 'problem' && (
        <Field label="প্রতিনিধি দিন (তিনি নোটিফিকেশন পাবেন)">
          <select className={inputClass} value={assignee} onChange={(e) => setAssignee(Number(e.target.value))}>
            <option value={0}>— কেউ নয় —</option>
            {near.length > 0 && (
              <optgroup label={`${row.district}-এর কাছে`}>
                {near.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} · {p.district}
                  </option>
                ))}
              </optgroup>
            )}
            <optgroup label="সবাই">
              {others.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                  {p.district ? ` · ${p.district}` : ''}
                </option>
              ))}
            </optgroup>
          </select>
        </Field>
      )}
      <Field label={row.kind === 'claim' ? 'যাচাই প্রতিবেদনের লিংক (মিহা নিউজ)' : 'প্রকাশিত খবরের লিংক (মিহা নিউজ)'}>
        <input className={inputClass} value={postUrl} onChange={(e) => setPostUrl(e.target.value)} placeholder="https://meeha.news/…" dir="ltr" />
      </Field>
      <Field label="পাঠককে ডেস্কের উত্তর (অ্যাপে দেখাবে)">
        <textarea className={inputClass + ' min-h-[60px]'} value={reply} onChange={(e) => setReply(e.target.value)} placeholder="যেমন: আমাদের প্রতিনিধি সরেজমিনে যাচ্ছেন।" />
      </Field>
      <div className="flex flex-wrap justify-between gap-2">
        {canDelete ? (
          <Button variant="danger" onClick={remove} disabled={busy}>
            <IconTrash className="w-4 h-4" /> মুছুন
          </Button>
        ) : (
          <span />
        )}
        <div className="flex gap-2">
          <Button variant="secondary" onClick={onClose}>
            বাতিল
          </Button>
          <Button onClick={save} disabled={busy}>
            {busy ? <IconRefresh className="w-4 h-4 animate-spin" /> : null}
            সংরক্ষণ
          </Button>
        </div>
      </div>
    </Modal>
  )
}

function NominateModal({ onClose, onSaved }: { onClose: () => void; onSaved: (it: CivicRow) => void }) {
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [district, setDistrict] = useState('')
  const [postUrl, setPostUrl] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const save = async () => {
    setBusy(true)
    setErr('')
    try {
      const r = await CivicApi.nominate({ title, body, district, post_url: postUrl.trim() || undefined })
      onSaved(r.item)
    } catch (e) {
      setErr(describeError(e).message)
      setBusy(false)
    }
  }
  return (
    <Modal title="🌱 সমাধানের নায়ক — ডেস্কের মনোনয়ন" onClose={onClose}>
      {err && <Banner kind="error">{err}</Banner>}
      <Field label="নাম ও পরিচয়" required>
        <input className={inputClass} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="যেমন: রহিমা বেগম, স্কুলশিক্ষক" />
      </Field>
      <Field label="কী করেছেন" required>
        <textarea className={inputClass + ' min-h-[90px]'} value={body} onChange={(e) => setBody(e.target.value)} />
      </Field>
      <Field label="জেলা">
        <input className={inputClass} value={district} onChange={(e) => setDistrict(e.target.value)} />
      </Field>
      <Field label="মিহা নিউজের খবরের লিংক (থাকলে)">
        <input className={inputClass} value={postUrl} onChange={(e) => setPostUrl(e.target.value)} dir="ltr" placeholder="https://meeha.news/…" />
      </Field>
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>
          বাতিল
        </Button>
        <Button onClick={save} disabled={busy || !title.trim() || !body.trim()}>
          যোগ করুন
        </Button>
      </div>
    </Modal>
  )
}

function CivicSettingsCard({ initial, canEdit, onSaved }: { initial: CivicSettings; canEdit: boolean; onSaved: (s: CivicSettings) => void }) {
  const [open, setOpen] = useState(initial.open)
  const [tag, setTag] = useState(initial.solutions_tag)
  const [votes, setVotes] = useState(String(initial.escalate_votes))
  const [state, setState] = useState('')
  const save = () => {
    setState('saving')
    CivicApi.saveSettings({ open, solutions_tag: tag.trim(), escalate_votes: Number(votes) || 10 })
      .then((r) => {
        onSaved(r)
        setState('saved')
      })
      .catch((e) => setState(describeError(e).message))
  }
  return (
    <Card className="p-4 mb-4">
      <div className="text-[14px] font-semibold text-neutral-900 mb-3">পাঠকের জমার সেটিংস {canEdit ? '' : '(শুধু পাবলিশার বদলাতে পারেন)'}</div>
      <label className="flex items-start gap-2 text-[13px] text-neutral-700 mb-3">
        <input type="checkbox" className="mt-1" checked={open} disabled={!canEdit} onChange={(e) => setOpen(e.target.checked)} />
        <span>
          পাঠকেরা নতুন কিছু পাঠাতে পারবেন
          <span className="block text-[12px] text-neutral-500">বন্ধ করলে পুরোনোগুলো দেখা যায়, নতুন পাঠানো যায় না।</span>
        </span>
      </label>
      <div className="grid sm:grid-cols-2 gap-x-3">
        <Field label="সমাধান কর্নারে কোন ট্যাগের খবর আসবে">
          <input className={inputClass} value={tag} disabled={!canEdit} onChange={(e) => setTag(e.target.value)} />
        </Field>
        <Field label="কত ভোট হলে ডেস্কে সতর্কবার্তা">
          <input className={inputClass} value={votes} disabled={!canEdit} onChange={(e) => setVotes(e.target.value.replace(/[^0-9]/g, ''))} inputMode="numeric" />
        </Field>
      </div>
      {canEdit && (
        <div className="flex items-center gap-3">
          <Button onClick={save} disabled={state === 'saving'}>
            সংরক্ষণ
          </Button>
          <span className="text-[12.5px] text-neutral-500">{state === 'saved' ? 'সংরক্ষণ হয়েছে।' : state === 'saving' ? '' : state}</span>
        </div>
      )}
    </Card>
  )
}

const pct = (a: number, b: number) => (b ? Math.round((100 * a) / b) : 0)
const lastMonth = () => {
  const d = new Date(new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Dhaka' }) + 'T00:00:00')
  d.setDate(1)
  d.setMonth(d.getMonth() - 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

export function InsightsView() {
  const [days, setDays] = useState(30)
  const [data, setData] = useState<PlayInsights | null>(null)
  const [err, setErr] = useState<unknown>(null)
  const [month, setMonth] = useState(lastMonth())
  const [exp, setExp] = useState<{ kind: 'success' | 'error' | 'info'; text: string; link?: string } | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(() => {
    setErr(null)
    PlayApi.insights(days)
      .then(setData)
      .catch(setErr)
  }, [days])
  useEffect(() => {
    load()
  }, [load])

  const exportPrep = async () => {
    setBusy(true)
    setExp(null)
    try {
      const r = await PlayApi.prepExport(month)
      setExp({
        kind: r.added ? 'success' : 'info',
        text: r.added ? `${bnNumber(r.added)}টি প্রশ্ন Meeha Prep-এ খসড়া হিসেবে গেছে${r.skipped ? ` (${bnNumber(r.skipped)}টি আগেই ছিল)` : ''}। প্রকাশের আগে একবার দেখে নিন।` : `নতুন কিছু যায়নি${r.skipped ? ` — ${bnNumber(r.skipped)}টি আগেই পাঠানো হয়েছে` : ' — এ মাসে কুইজ বা সত্য-গুজবের প্রশ্ন নেই'}।`,
        link: r.link,
      })
    } catch (e) {
      setExp({ kind: 'error', text: describeError(e).message })
    } finally {
      setBusy(false)
    }
  }

  if (err && !data) return <ErrorRetry error={err} onRetry={load} />
  if (!data) return <Spinner className="mt-10" />
  const max = Math.max(1, ...data.series.map((d) => d.players))
  const totalStarted = data.games.reduce((x, g) => x + g.started, 0)

  return (
    <div>
      <div className="flex gap-1.5 mb-3">
        {[7, 30, 90].map((d) => (
          <button key={d} type="button" onClick={() => setDays(d)} className={`rounded-full px-3 py-1 text-[12.5px] ${days === d ? 'bg-neutral-900 text-white' : 'bg-neutral-100 text-neutral-700'}`}>
            {bnNumber(d)} দিন
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-4 text-[12.5px]">
        <Tile label="মোট খেলোয়াড় (সব সময়)" value={bnNumber(data.total)} />
        <Tile label="এ সপ্তাহে খেলেছেন" value={bnNumber(data.week.players)} />
        <Tile label="আগের সপ্তাহের যাঁরা ফিরেছেন" value={`${bnNumber(data.week.pct)}%`} hint={`${bnNumber(data.week.came_back)} জন`} />
        <Tile label="গড় টানা দিন" value={bnNumber(data.avg_streak)} />
        <Tile label="শেয়ার" value={bnNumber(data.shares)} hint={`${bnNumber(days)} দিনে`} />
        <Tile label="খেলা থেকে খবর পড়া" value={bnNumber(data.reads)} hint={`${bnNumber(days)} দিনে`} />
        <Tile label="শুরু করা খেলা" value={bnNumber(totalStarted)} hint={`${bnNumber(days)} দিনে`} />
        <Tile label="শেষ করার হার" value={`${bnNumber(pct(data.games.reduce((x, g) => x + g.finished, 0), totalStarted))}%`} />
      </div>

      <Card className="p-4 mb-4">
        <div className="text-[14px] font-semibold text-neutral-900 mb-1">প্রতিদিন কতজন খেলেছেন</div>
        <div className="text-[12px] text-neutral-500 mb-3">গাঢ় অংশ = সেদিন প্রথমবার এসেছেন</div>
        <div className="flex items-end gap-[2px] h-32">
          {data.series.map((d) => (
            <div key={d.date} className="flex-1 h-full flex flex-col justify-end min-w-0" title={`${d.date}: ${d.players} জন, নতুন ${d.new}`}>
              <div className="w-full rounded-t bg-brand-100 relative" style={{ height: `${(d.players / max) * 100}%`, minHeight: d.players ? 3 : 1 }}>
                <div className="absolute bottom-0 inset-x-0 bg-brand-600 rounded-t" style={{ height: d.players ? `${(d.new / d.players) * 100}%` : 0 }} />
              </div>
            </div>
          ))}
        </div>
        <div className="flex justify-between text-[10.5px] text-neutral-400 mt-1">
          <span>{bnNumber(data.series[0]?.date.slice(5) ?? '')}</span>
          <span>{bnNumber(data.series[data.series.length - 1]?.date.slice(5) ?? '')}</span>
        </div>
      </Card>

      <Card className="p-0 mb-4">
        <div className="px-4 py-3 border-b border-neutral-100 text-[14px] font-semibold text-neutral-900">কোন খেলা কতটা চলছে</div>
        <ul className="divide-y divide-neutral-100">
          {data.games.map((g) => {
            const p = pct(g.finished, g.started)
            return (
              <li key={g.key} className="px-4 py-2.5 text-[13px]">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="font-medium text-neutral-900 w-36 shrink-0">{g.name}</span>
                  <div className="flex-1 min-w-[120px] h-2 rounded-full bg-neutral-100 overflow-hidden">
                    <div className={`h-full ${p < 50 ? 'bg-amber-500' : 'bg-emerald-500'}`} style={{ width: `${p}%` }} />
                  </div>
                  <span className="text-[12px] text-neutral-600 whitespace-nowrap">
                    শুরু {bnNumber(g.started)} · শেষ {bnNumber(p)}% · শেয়ার {bnNumber(g.share)} · পড়া {bnNumber(g.read)}
                  </span>
                </div>
              </li>
            )
          })}
        </ul>
        <div className="px-4 py-2 text-[11.5px] text-neutral-500 border-t border-neutral-100">হলুদ = অর্ধেকের কম শেষ করেন; প্রশ্ন সহজ বা ছোট করার কথা ভাবুন।</div>
      </Card>

      <Card className="p-0 mb-4">
        <div className="px-4 py-3 border-b border-neutral-100 text-[14px] font-semibold text-neutral-900">সবচেয়ে কঠিন প্রশ্ন (গত ১৪ দিন)</div>
        {data.hard.length === 0 ? (
          <EmptyState>অন্তত ৫ জন উত্তর দিলে এখানে দেখাবে।</EmptyState>
        ) : (
          <ul className="divide-y divide-neutral-100">
            {data.hard.map((h) => (
              <li key={h.id} className="px-4 py-2.5 text-[13px]">
                <div className="text-neutral-900 break-words">{h.text}</div>
                <div className="mt-0.5 flex flex-wrap gap-x-2 text-[12px] text-neutral-500">
                  <span className={h.ok_pct < 30 ? 'text-red-600 font-medium' : ''}>সঠিক {bnNumber(h.ok_pct)}%</span>
                  <span>· {bnNumber(h.answers)} জন</span>
                  <span>· {bnNumber(h.date.slice(5))}</span>
                  {h.post && (
                    <a href={h.post.url} target="_blank" rel="noopener" className="text-brand-600 hover:underline truncate max-w-[16rem]">
                      · {h.post.title}
                    </a>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
        <div className="px-4 py-2 text-[11.5px] text-neutral-500 border-t border-neutral-100">খুব কম লোক ঠিক বললে হয় প্রশ্নটি অস্পষ্ট, নয়তো খবরটি ভালোভাবে পৌঁছায়নি — দুটোই কাজের তথ্য।</div>
      </Card>

      <Card className="p-4 mb-4">
        <div className="text-[14px] font-semibold text-neutral-900 mb-1">📚 খবর থেকে MCQ — Meeha Prep-এ পাঠান</div>
        <div className="text-[12.5px] text-neutral-600 mb-3">
          এক মাসের খবরের ধাঁধা ও সত্য-গুজবের প্রশ্ন Meeha Prep-এ "সাম্প্রতিক বিষয়" প্রশ্ন হিসেবে খসড়া হয়ে যায়। একই প্রশ্ন দুবার যায় না। খেলা অ্যাপের "প্রস্তুতি" পাতায় পাঠকেরাও এগুলো অনুশীলন ও PDF করতে পারেন।
        </div>
        {exp && (
          <Banner kind={exp.kind}>
            {exp.text}{' '}
            {exp.link && (
              <a href={exp.link} target="_blank" rel="noopener" className="underline">
                খসড়াগুলো দেখুন
              </a>
            )}
          </Banner>
        )}
        <div className="flex flex-wrap items-end gap-2">
          <label className="block">
            <span className="block text-[12.5px] font-medium text-neutral-600 mb-1.5">মাস</span>
            <input type="month" className={inputClass + ' w-auto'} value={month} onChange={(e) => setMonth(e.target.value || lastMonth())} />
          </label>
          <Button onClick={exportPrep} disabled={busy}>
            {busy ? <Spinner className="!w-4 !h-4" /> : null}
            Meeha Prep-এ পাঠান
          </Button>
        </div>
      </Card>
    </div>
  )
}

function Tile({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-lg bg-white border border-neutral-200 px-3 py-2">
      <div className="text-neutral-500 leading-tight">{label}</div>
      <div className="text-[18px] font-bold text-neutral-900">{value}</div>
      {hint && <div className="text-[11px] text-neutral-400">{hint}</div>}
    </div>
  )
}
