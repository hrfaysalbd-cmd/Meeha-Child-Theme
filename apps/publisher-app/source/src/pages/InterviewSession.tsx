import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { InterviewsApi, QuotesApi, describeError, type Interview, type IvItem, type IvSession } from '../lib/api'
import { IV_LIVE_FOLLOWUPS, IV_LIVE_OPENERS } from '../lib/interviewPresets'
import { Badge, Banner, Button, Card, ErrorRetry, Modal, Spinner, bnNumber, inputClass } from '../components/ui'
import { IconArrowLeft, IconCopy, IconEye, IconNews, IconPencil, IconQuote, IconSettings, IconTrash, IconX } from '../components/Icon'
import { IvFace, IvHeader, IvRow, type IvPeople } from '../components/interview/IvThread'
import { IV_REVIEW, IV_STATUS } from './Interviews'
import { LinkCard } from './InterviewEdit'

/**
 * r54 (site r56) — one সাক্ষাৎকার for the desk: the same design readers will see, with tools to fix
 * a typo (the original is kept), hide a part, approve, show on the site, copy its ID for the editor's
 * "সাক্ষাৎকার" button, make a draft news or a quote from an answer. A live one is also the console:
 * chat with the guest, one-tap prepared questions, typing / online signs, end.
 */

export default function InterviewSession() {
  const { id } = useParams()
  const sid = Number(id)
  const navigate = useNavigate()
  const [s, setS] = useState<IvSession | null>(null)
  const [iv, setIv] = useState<Interview | null>(null)
  const [err, setErr] = useState<unknown>(null)
  const [msg, setMsg] = useState<{ kind: 'error' | 'success' | 'info'; text: string } | null>(null)
  const [busy, setBusy] = useState('')
  const [quoteFrom, setQuoteFrom] = useState<IvItem | null>(null)

  const load = useCallback(() => {
    setErr(null)
    InterviewsApi.session(sid)
      .then((d) => {
        setS(d)
        return InterviewsApi.get(d.iv_id).then(setIv)
      })
      .catch(setErr)
  }, [sid])
  useEffect(() => {
    load()
  }, [load])

  const patch = async (body: Parameters<typeof InterviewsApi.updateSession>[1], ok: string) => {
    setBusy('patch')
    setMsg(null)
    try {
      setS(await InterviewsApi.updateSession(sid, body))
      setMsg({ kind: 'success', text: ok })
    } catch (e) {
      setMsg({ kind: 'error', text: describeError(e).message })
    } finally {
      setBusy('')
    }
  }

  async function draft() {
    setBusy('draft')
    setMsg(null)
    try {
      const r = await InterviewsApi.draft(sid)
      navigate(`/app/write/${r.post_id}`)
    } catch (e) {
      setMsg({ kind: 'error', text: describeError(e).message })
      setBusy('')
    }
  }

  async function remove() {
    if (!s || !window.confirm(`${s.guest.name || 'এই'} সাক্ষাৎকারটি সব উত্তর ও ছবির তালিকাসহ মুছে যাবে। নিশ্চিত?`)) return
    try {
      await InterviewsApi.removeSession(sid)
      navigate('/app/interviews', { replace: true })
    } catch (e) {
      setMsg({ kind: 'error', text: describeError(e).message })
    }
  }

  if (err) return <ErrorRetry error={err} onRetry={load} />
  if (!s) return <Spinner className="mt-16" />

  const live = s.kind === 'live'
  const people: IvPeople = {
    host: { name: s.host?.name ?? '', photo: s.host?.photo },
    guest: { name: s.guest.name || 'অতিথি', photo: s.guest.photo?.url },
  }
  const copy = (t: string, ok: string) => navigator.clipboard?.writeText(t).then(() => setMsg({ kind: 'success', text: ok }))

  return (
    <div className="max-w-6xl">
      <Link to="/app/interviews" className="inline-flex items-center gap-1 text-[13px] text-neutral-500 hover:text-neutral-800 mb-2">
        <IconArrowLeft className="w-4 h-4" /> সাক্ষাৎকার
      </Link>
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <h1 className="text-[20px] font-bold text-neutral-900 mr-1">{s.iv_title}</h1>
        <Badge tone={IV_STATUS[s.status].tone}>{IV_STATUS[s.status].label}</Badge>
        <Badge tone={IV_REVIEW[s.review].tone}>{IV_REVIEW[s.review].label}</Badge>
        {s.public && <Badge tone="emerald">সাইটে দেখানো যায়</Badge>}
        <span className="text-[12px] text-neutral-500">আইডি {bnNumber(s.id)}</span>
        <Link to={`/app/interviews/${s.iv_id}`} className="ml-auto inline-flex items-center gap-1 text-[12.5px] text-neutral-500 hover:text-brand-600">
          <IconSettings className="w-4 h-4" /> {live ? 'প্রশ্ন ও তথ্য বদলান' : 'ফর্মটি দেখুন'}
        </Link>
      </div>
      {msg && <Banner kind={msg.kind}>{msg.text}</Banner>}
      {live && iv && s.status !== 'ended' && !s.guest.name && <LinkCard iv={iv} />}

      <div className="grid lg:grid-cols-[minmax(0,3fr)_minmax(0,1.35fr)] gap-4 items-start">
        {live ? (
          <LiveConsole s={s} iv={iv} people={people} onChange={setS} onQuote={setQuoteFrom} />
        ) : (
          <Card className="overflow-hidden">
            <IvHeader kind={s.kind} guest={{ name: people.guest.name, role: s.guest.role, photo: people.guest.photo }} host={{ name: people.host.name, role: s.host?.role, photo: people.host.photo }} when={s.when_bn} />
            {iv?.intro && <p className="px-4 py-3 border-b border-neutral-100 text-[13.5px] italic text-neutral-700 bg-white">{iv.intro}</p>}
            <ol className="space-y-4 p-4 bg-[#F3F5F8]">
              {(s.items ?? []).map((it) => (
                <IvRow key={it.id} it={it} people={people} faded={it.hidden} tools={<ItemTools it={it} onSaved={(n) => setS((o) => (o ? { ...o, items: o.items?.map((x) => (x.id === n.id ? n : x)) } : o))} onQuote={setQuoteFrom} />} />
              ))}
            </ol>
          </Card>
        )}

        <div className="space-y-3 lg:sticky lg:top-4">
          <Card className="p-4">
            <div className="flex items-center gap-3 mb-3">
              <IvFace url={s.guest.photo?.url} name={s.guest.name} size={52} />
              <div className="min-w-0">
                <GuestEdit s={s} onSave={(b) => patch(b, 'অতিথির তথ্য সংরক্ষিত হয়েছে।')} />
              </div>
            </div>
            {s.guest.phone && (
              <p className="text-[12.5px] text-neutral-600 mb-1">
                ফোন: <a className="text-brand-600 font-semibold" href={`tel:${s.guest.phone}`}>{s.guest.phone}</a> <span className="text-neutral-400">(শুধু ডেস্কের জন্য)</span>
              </p>
            )}
            <p className="text-[12px] text-neutral-500">{live ? (s.started_at ? `যুক্ত হয়েছেন: ${s.when_bn}` : 'অতিথি এখনো যুক্ত হননি') : `জমা: ${s.when_bn}`}</p>
          </Card>

          <Card className="p-4 space-y-3">
            <label className="flex items-start gap-2.5 cursor-pointer">
              <input type="checkbox" className="mt-1" checked={s.public} disabled={busy === 'patch'} onChange={(e) => patch({ public: e.target.checked }, e.target.checked ? 'এখন নিউজে বসালে সাইটে দেখা যাবে।' : 'সাইট থেকে সরানো হয়েছে।')} data-testid="iv-public" />
              <span>
                <b className="block text-[13.5px] text-neutral-900">{live ? 'সাইটে লাইভ দেখান' : 'সাইটে দেখানো যাবে'}</b>
                <span className="block text-[12px] text-neutral-500">{live ? 'চালু থাকলে নিউজে বসানো সাক্ষাৎকারটি পাঠকের পাতায় নিজে থেকে নতুন প্রশ্ন-উত্তর দেখাবে।' : 'বন্ধ থাকলে নিউজে বসালেও পাঠক দেখবেন না।'}</span>
              </span>
            </label>
            <div className="flex gap-2">
              <Button size="sm" variant={s.review === 'approved' ? 'success' : 'secondary'} onClick={() => patch({ review: 'approved' }, 'অনুমোদিত।')} disabled={busy === 'patch'}>
                অনুমোদন
              </Button>
              <Button size="sm" variant={s.review === 'rejected' ? 'danger' : 'secondary'} onClick={() => patch({ review: 'rejected' }, 'বাতিল করা হয়েছে; সাইটে দেখাবে না।')} disabled={busy === 'patch'}>
                বাতিল
              </Button>
            </div>
          </Card>

          <Card className="p-4 space-y-2.5">
            <p className="text-[13.5px] font-semibold text-neutral-800">নিউজে বসান</p>
            <div className="flex items-center gap-2">
              <code className="flex-1 text-[12.5px] bg-neutral-50 border border-neutral-200 rounded-lg px-2.5 py-1.5">আইডি: {s.id}</code>
              <Button size="sm" variant="secondary" onClick={() => copy(String(s.id), 'আইডি কপি হয়েছে। এডিটরের টুলবারে "সাক্ষাৎকার" চেপে বসান।')}>
                <IconCopy className="w-4 h-4" /> আইডি
              </Button>
              <Button size="sm" variant="secondary" onClick={() => copy(s.shortcode, 'শর্টকোড কপি হয়েছে।')}>
                শর্টকোড
              </Button>
            </div>
            <Button onClick={draft} disabled={busy === 'draft'} className="w-full" data-testid="iv-draft">
              <IconNews className="w-4 h-4" /> {s.post_id ? 'নিউজটি খুলুন' : busy === 'draft' ? 'খসড়া হচ্ছে…' : 'নিউজের খসড়া বানান'}
            </Button>
            <p className="text-[11.5px] text-neutral-500">খসড়ায় শিরোনাম, শুরুর কথা, পুরো সাক্ষাৎকার ও অতিথির ছবি (ফিচার্ড ইমেজ) বসে যায়; প্রকাশ আপনি করবেন।</p>
          </Card>
          <button onClick={remove} className="inline-flex items-center gap-1 text-[12.5px] text-red-600 hover:underline">
            <IconTrash className="w-4 h-4" /> সাক্ষাৎকারটি মুছুন
          </button>
        </div>
      </div>
      {quoteFrom && <QuoteModal it={quoteFrom} s={s} onClose={() => setQuoteFrom(null)} onDone={(t) => setMsg({ kind: 'success', text: t })} />}
    </div>
  )
}

function GuestEdit({ s, onSave }: { s: IvSession; onSave: (b: { guest_name: string; guest_role: string }) => void }) {
  const [edit, setEdit] = useState(false)
  const [name, setName] = useState(s.guest.name)
  const [role, setRole] = useState(s.guest.role)
  if (!edit)
    return (
      <>
        <b className="block text-[15px] text-neutral-900 leading-snug">
          {s.guest.name || 'অতিথি'}{' '}
          <button className="text-neutral-400 hover:text-brand-600 align-middle" onClick={() => setEdit(true)} aria-label="নাম ও পরিচয় ঠিক করুন">
            <IconPencil className="w-3.5 h-3.5" />
          </button>
        </b>
        {s.guest.role && <span className="block text-[12.5px] text-neutral-500">{s.guest.role}</span>}
      </>
    )
  return (
    <div className="space-y-1.5">
      <input className={`${inputClass} py-1.5`} value={name} onChange={(e) => setName(e.target.value)} aria-label="নাম" />
      <input className={`${inputClass} py-1.5`} value={role} onChange={(e) => setRole(e.target.value)} aria-label="পরিচয়" placeholder="পরিচয়" />
      <div className="flex gap-1.5">
        <Button
          size="sm"
          onClick={() => {
            onSave({ guest_name: name, guest_role: role })
            setEdit(false)
          }}
        >
          রাখুন
        </Button>
        <Button size="sm" variant="secondary" onClick={() => setEdit(false)}>
          থাক
        </Button>
      </div>
    </div>
  )
}

/** Fix a typo (the original stays and can be restored), hide a part, make a quote from an answer. */
function ItemTools({ it, onSaved, onQuote }: { it: IvItem; onSaved: (n: IvItem) => void; onQuote: (it: IvItem) => void }) {
  const [edit, setEdit] = useState(false)
  const [text, setText] = useState(it.text)
  const [busy, setBusy] = useState(false)
  const [e, setE] = useState('')
  const save = async (body: { text?: string; hidden?: boolean }) => {
    setBusy(true)
    setE('')
    try {
      const n = await InterviewsApi.updateItem(it.id, body)
      onSaved(n)
      setText(n.text)
      setEdit(false)
    } catch (x) {
      setE(describeError(x).message)
    } finally {
      setBusy(false)
    }
  }
  const btn = 'inline-flex items-center gap-1 text-[11.5px] text-neutral-500 hover:text-brand-600'
  return (
    <div className="mt-2 pt-1.5 border-t border-black/5">
      {edit ? (
        <div className="space-y-1.5">
          <textarea className={`${inputClass} min-h-[96px] text-[13.5px]`} value={text} onChange={(x) => setText(x.target.value)} />
          <div className="flex gap-1.5">
            <Button size="sm" onClick={() => save({ text })} disabled={busy}>
              রাখুন
            </Button>
            <Button size="sm" variant="secondary" onClick={() => setEdit(false)}>
              থাক
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          {it.kind !== 'photos' && (
            <button className={btn} onClick={() => setEdit(true)}>
              <IconPencil className="w-3.5 h-3.5" /> ঠিক করুন
            </button>
          )}
          <button className={btn} onClick={() => save({ hidden: !it.hidden })} disabled={busy}>
            {it.hidden ? <IconEye className="w-3.5 h-3.5" /> : <IconX className="w-3.5 h-3.5" />} {it.hidden ? 'আবার দেখান' : 'সাইটে লুকান'}
          </button>
          {it.role === 'guest' && it.text.trim().length > 20 && (
            <button className={btn} onClick={() => onQuote(it)}>
              <IconQuote className="w-3.5 h-3.5" /> উক্তি বানান
            </button>
          )}
          {it.edited && (
            <span className="text-[11px] text-amber-700" title={`মূল লেখা: ${it.original}`}>
              সম্পাদিত ·{' '}
              <button className="underline" onClick={() => save({ text: '' })} disabled={busy}>
                মূল লেখায় ফেরান
              </button>
            </span>
          )}
          {it.hidden && <span className="text-[11px] text-neutral-500">সাইটে লুকানো</span>}
        </div>
      )}
      {e && <p className="text-[11.5px] text-red-600 mt-1">{e}</p>}
    </div>
  )
}

/** A draft quote from an answer (never published automatically). */
function QuoteModal({ it, s, onClose, onDone }: { it: IvItem; s: IvSession; onClose: () => void; onDone: (t: string) => void }) {
  const first = (it.text.match(/^[\s\S]{20,220}?[।?!](\s|$)/)?.[0] ?? it.text.slice(0, 220)).trim()
  const [text, setText] = useState(first)
  const [busy, setBusy] = useState(false)
  const [e, setE] = useState('')
  async function save() {
    setBusy(true)
    setE('')
    try {
      await QuotesApi.create({
        text: text.trim(),
        speaker: s.guest.name,
        role: s.guest.role,
        source: `মিহা নিউজকে দেওয়া সাক্ষাৎকার: ${s.iv_title}`,
        source_year: '',
        year: String(new Date().getFullYear()),
        context: '',
        type_id: 0,
        photo_id: s.guest.photo?.id ?? 0,
        status: 'draft',
        poll: { enabled: false, option_a: '', option_b: '', days: 0 },
      })
      onDone('উক্তিটি খসড়া হিসেবে "উক্তি" তালিকায় রাখা হয়েছে।')
      onClose()
    } catch (x) {
      setE(describeError(x).message)
      setBusy(false)
    }
  }
  return (
    <Modal title="উত্তর থেকে উক্তি" onClose={onClose}>
      <p className="text-[12.5px] text-neutral-500 mb-2">
        {s.guest.name}
        {s.guest.role ? `, ${s.guest.role}` : ''} — উক্তিটি খসড়া থাকবে; উক্তি পাতা থেকে কার্ড বানিয়ে প্রকাশ করবেন।
      </p>
      <textarea className={`${inputClass} min-h-[120px]`} value={text} onChange={(x) => setText(x.target.value)} />
      {e && <p className="text-[12px] text-red-600 mt-1">{e}</p>}
      <div className="flex gap-2 mt-3">
        <Button onClick={save} disabled={busy || text.trim().length < 5}>
          খসড়া উক্তি রাখুন
        </Button>
        <Button variant="secondary" onClick={onClose}>
          থাক
        </Button>
      </div>
    </Modal>
  )
}

/* ------------------------------------------------------------------
   live console
   ------------------------------------------------------------------ */
function LiveConsole({ s, iv, people, onChange, onQuote }: { s: IvSession; iv: Interview | null; people: IvPeople; onChange: (s: IvSession) => void; onQuote: (it: IvItem) => void }) {
  const [items, setItems] = useState<IvItem[]>(s.items ?? [])
  const [typing, setTyping] = useState(false)
  const [online, setOnline] = useState(s.online)
  const [status, setStatus] = useState(s.status)
  const [guest, setGuest] = useState(s.guest)
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [err, setErr] = useState('')
  const last = useRef(s.last_id ?? 0)
  const logRef = useRef<HTMLDivElement>(null)
  const ping = useRef(0)
  const asked = new Set(items.filter((i) => i.role === 'host').map((i) => i.text.trim()))

  const add = useCallback((list: IvItem[]) => {
    if (!list.length) return
    setItems((o) => {
      const seen = new Set(o.map((x) => x.id))
      const n = [...o, ...list.filter((x) => !seen.has(x.id))]
      last.current = Math.max(last.current, ...list.map((x) => x.id))
      return n
    })
  }, [])

  useEffect(() => {
    const el = logRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [items.length, typing])

  useEffect(() => {
    if (status === 'ended') return
    let stop = false
    let t = 0
    const tick = () => {
      InterviewsApi.feed(s.id, last.current)
        .then((f) => {
          if (stop) return
          add(f.items)
          setTyping(f.typing)
          setOnline(f.online)
          if (f.claimed && f.guest.name) setGuest((g) => ({ ...g, name: f.guest.name, role: f.guest.role, photo: f.guest.photo ?? g.photo }))
          if (f.status !== status) setStatus(f.status)
        })
        .catch(() => {})
        .finally(() => {
          if (!stop) t = window.setTimeout(tick, document.hidden ? 8000 : 2000)
        })
    }
    tick()
    return () => {
      stop = true
      clearTimeout(t)
    }
  }, [s.id, status, add])

  async function send(t: string) {
    const body = t.trim()
    if (!body) return
    setSending(true)
    setErr('')
    try {
      const r = await InterviewsApi.say(s.id, body)
      add([r.item])
      setText('')
    } catch (e) {
      setErr(describeError(e).message)
    } finally {
      setSending(false)
    }
  }
  async function end() {
    if (!window.confirm('লাইভ সাক্ষাৎকারটি শেষ করবেন? অতিথি আর লিখতে পারবেন না।')) return
    try {
      const d = await InterviewsApi.end(s.id)
      setStatus('ended')
      onChange(d)
    } catch (e) {
      setErr(describeError(e).message)
    }
  }

  const ppl: IvPeople = { host: people.host, guest: { name: guest.name || 'অতিথি', photo: guest.photo?.url } }
  const chips = [...IV_LIVE_OPENERS, ...(iv?.questions ?? []).map((q) => q.text), ...IV_LIVE_FOLLOWUPS]
  const ended = status === 'ended'
  return (
    <Card className="overflow-hidden flex flex-col h-[calc(100vh-170px)] min-h-[520px]">
      <IvHeader kind="live" live={status === 'live'} guest={{ name: guest.name, role: guest.role, photo: guest.photo?.url }} host={{ name: people.host.name, photo: people.host.photo }} />
      <div className="flex items-center gap-2 px-4 py-2 border-b border-neutral-100 text-[12.5px] bg-white">
        <span className={`w-2.5 h-2.5 rounded-full ${online ? 'bg-emerald-500 shadow-[0_0_0_3px_rgba(16,185,129,.2)]' : 'bg-neutral-300'}`} />
        <span className="text-neutral-600">{!guest.name ? 'অতিথি এখনো লিংক খোলেননি' : online ? `${guest.name} অনলাইনে আছেন` : `${guest.name} এই মুহূর্তে অনলাইনে নেই`}</span>
        {!ended && (
          <Button size="sm" variant="danger" className="ml-auto" onClick={end} data-testid="iv-end">
            সাক্ষাৎকার শেষ করুন
          </Button>
        )}
      </div>
      <div ref={logRef} className="flex-1 overflow-y-auto bg-[#F3F5F8] p-4">
        {!items.length && <p className="text-center text-[13px] text-neutral-500 my-8">প্রথম প্রশ্নটি নিচে লিখুন বা একটি চিপে চাপুন। অতিথি যুক্ত হলে সঙ্গে সঙ্গে দেখবেন।</p>}
        <ol className="space-y-3.5">
          {items.map((it) => (
            <IvRow key={it.id} it={it} people={ppl} tools={it.role === 'guest' && it.text.trim().length > 20 ? <button className="mt-1.5 inline-flex items-center gap-1 text-[11.5px] text-neutral-500 hover:text-brand-600" onClick={() => onQuote(it)}><IconQuote className="w-3.5 h-3.5" /> উক্তি বানান</button> : undefined} />
          ))}
        </ol>
        {typing && !ended && (
          <p className="flex items-center gap-2 mt-3 text-[12.5px] text-neutral-500">
            <span className="inline-flex gap-0.5 px-2 py-1.5 rounded-xl bg-white border border-neutral-200">
              <span className="w-1.5 h-1.5 rounded-full bg-neutral-400 animate-bounce" />
              <span className="w-1.5 h-1.5 rounded-full bg-neutral-400 animate-bounce [animation-delay:.15s]" />
              <span className="w-1.5 h-1.5 rounded-full bg-neutral-400 animate-bounce [animation-delay:.3s]" />
            </span>
            {guest.name} উত্তর লিখছেন…
          </p>
        )}
      </div>
      {ended ? (
        <div className="px-4 py-3 bg-emerald-50 text-emerald-800 text-[13px] font-semibold border-t border-emerald-100">সাক্ষাৎকারটি শেষ হয়েছে। লেখা ঠিক করতে বা নিউজে বসাতে ডান পাশের বোতাম ব্যবহার করুন।</div>
      ) : (
        <div className="border-t border-neutral-200 bg-white">
          <div className="flex gap-1.5 overflow-x-auto px-3 pt-2.5 pb-1" aria-label="প্রস্তুত প্রশ্ন">
            {chips.map((c, i) => (
              <button
                key={i}
                onClick={() => send(c)}
                disabled={sending}
                title={c}
                className={`shrink-0 max-w-[16rem] truncate px-3 py-1 rounded-full border text-[12px] ${asked.has(c.trim()) ? 'border-neutral-200 text-neutral-400 line-through' : 'border-brand-200 text-brand-700 bg-brand-50 hover:bg-brand-100'}`}
              >
                {c}
              </button>
            ))}
          </div>
          <form
            className="flex gap-2 items-end p-3"
            onSubmit={(e) => {
              e.preventDefault()
              void send(text)
            }}
          >
            <textarea
              className={`${inputClass} min-h-[44px] max-h-32 resize-none`}
              rows={1}
              value={text}
              placeholder="প্রশ্ন লিখুন… (Enter চাপলে যাবে, Shift+Enter নতুন লাইন)"
              onChange={(e) => {
                setText(e.target.value)
                if (Date.now() - ping.current > 3000 && e.target.value.trim()) {
                  ping.current = Date.now()
                  InterviewsApi.typing(s.id).catch(() => {})
                }
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault()
                  void send(text)
                }
              }}
              data-testid="iv-say"
            />
            <Button type="submit" disabled={sending || !text.trim()}>
              পাঠান
            </Button>
          </form>
          {err && <p className="px-3 pb-2 text-[12px] text-red-600">{err}</p>}
        </div>
      )}
    </Card>
  )
}
