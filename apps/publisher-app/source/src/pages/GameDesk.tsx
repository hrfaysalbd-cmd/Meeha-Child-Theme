import { useCallback, useEffect, useMemo, useState } from 'react'
import { describeError, PlayApi, type PlayDay, type PlayGameKey, type PlayItem, type PlayStats, type PlayStatus } from '../lib/api'
import { useAuth } from '../lib/AuthContext'
import { Badge, Banner, Button, Card, EmptyState, ErrorRetry, Field, Modal, PageHeader, Spinner, bnDate, bnNumber, inputClass } from '../components/ui'
import { IconCheck, IconExternalLink, IconPencil, IconPlus, IconRefresh, IconSparkles, IconTrash, IconX } from '../components/Icon'

/**
 * r72 — মিহা খেলা গেম ডেস্ক. Every morning (05:10) newsroom-os drafts the day's
 * games from Meeha's own recent news; the desk checks, edits, adds and approves
 * them here. Readers only ever see "ready" items. Answers are checked on the server.
 */

const GAME_ICON: Record<PlayGameKey, string> = { quiz: '❓', truth: '🔍', quote: '💬', word: '🔤', number: '🔢', order: '🗂️', map: '🗺️', price: '🛒' }
const DIVISIONS = ['রংপুর', 'রাজশাহী', 'ময়মনসিংহ', 'সিলেট', 'ঢাকা', 'খুলনা', 'বরিশাল', 'চট্টগ্রাম']
const STATUS_LABEL: Record<PlayStatus, string> = { draft: 'খসড়া', ready: 'চালু', off: 'বন্ধ' }
const STATUS_TONE: Record<PlayStatus, 'amber' | 'emerald' | 'neutral'> = { draft: 'amber', ready: 'emerald', off: 'neutral' }
const SOURCE_LABEL: Record<string, string> = { auto: 'স্বয়ংক্রিয়', ai: 'AI', desk: 'ডেস্ক' }

const dhakaToday = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Dhaka' })
const s = (v: unknown) => (v === undefined || v === null ? '' : String(v))

/** One line that says what the item asks, for the list. */
function summary(it: PlayItem): { title: string; answer: string } {
  const d = it.data
  const a = it.answer
  const opts = (d.options as string[] | undefined) ?? []
  switch (it.game) {
    case 'quiz':
      return { title: s(d.q), answer: opts[Number(a.correct)] ?? '' }
    case 'quote':
      return { title: `“${s(d.quote)}”`, answer: opts[Number(a.correct)] ?? '' }
    case 'truth':
      return { title: s(d.claim), answer: Number(a.correct) ? `গুজব${a.verdict ? ` (${s(a.verdict)})` : ''}` : 'সত্য' }
    case 'word':
      return { title: s(d.clue), answer: s(a.word) }
    case 'number':
    case 'price':
      return { title: s(d.q), answer: `${bnNumber(s(a.value))} ${s(d.unit)}` }
    case 'map':
      return { title: s(d.q), answer: `${s(a.district) ? s(a.district) + ', ' : ''}${s(a.division)} বিভাগ` }
    case 'order': {
      const cards = ((a.cards as { title: string; when?: string }[]) ?? []).map((c, i) => `${bnNumber(i + 1)}. ${c.title}`)
      return { title: ((d.cards as string[]) ?? []).join(' · '), answer: cards.join('  ') }
    }
  }
}

export default function GameDesk() {
  const { isPublisher } = useAuth()
  const [date, setDate] = useState(dhakaToday())
  const [data, setData] = useState<PlayDay | null>(null)
  const [err, setErr] = useState<unknown>(null)
  const [busy, setBusy] = useState('')
  const [msg, setMsg] = useState<{ kind: 'success' | 'error' | 'info'; text: string } | null>(null)
  const [tab, setTab] = useState<PlayGameKey>('quiz')
  const [edit, setEdit] = useState<{ item?: PlayItem; game: PlayGameKey } | null>(null)
  const [useAi, setUseAi] = useState(true)
  const [stats, setStats] = useState<PlayStats | null>(null)

  const load = useCallback(() => {
    setErr(null)
    PlayApi.day(date)
      .then((d) => {
        setData(d)
        setUseAi(d.settings.ai)
      })
      .catch(setErr)
  }, [date])

  useEffect(() => {
    load()
  }, [load])
  useEffect(() => {
    PlayApi.stats(14).then(setStats).catch(() => undefined)
  }, [])

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key)
    setMsg(null)
    try {
      await fn()
    } catch (e) {
      setMsg({ kind: 'error', text: describeError(e).message })
    } finally {
      setBusy('')
    }
  }

  const generate = () =>
    run('gen', async () => {
      const d = await PlayApi.generate(date, useAi)
      setData(d)
      const made = d.generated?.made ?? {}
      const total = Object.values(made).reduce((x, y) => x + y, 0)
      const notes = d.generated?.notes ?? []
      setMsg({
        kind: total ? 'success' : 'info',
        text: total ? `${bnNumber(total)}টি নতুন খসড়া তৈরি হয়েছে। দেখে অনুমোদন দিন।${notes.length ? ' ' + notes.join(' ') : ''}` : `নতুন কিছু তৈরি হয়নি — প্রতিটি খেলায় যথেষ্ট আছে, অথবা নতুন খবর নেই।${notes.length ? ' ' + notes.join(' ') : ''}`,
      })
    })

  const approveAll = (game?: PlayGameKey) =>
    run('approve' + (game ?? ''), async () => {
      const r = await PlayApi.approve(date, game)
      setMsg({ kind: 'success', text: `${bnNumber(r.approved)}টি অনুমোদন হয়েছে — পাঠকেরা এখন খেলতে পারবেন।` })
      load()
    })

  const setStatus = (it: PlayItem, status: PlayStatus) =>
    run('st' + it.id, async () => {
      const r = await PlayApi.update(it.id, { status })
      setData((d) => (d ? { ...d, items: d.items.map((x) => (x.id === it.id ? r.item : x)) } : d))
    })

  const remove = (it: PlayItem) => {
    if (!window.confirm('এটি মুছে ফেলবেন?')) return
    run('del' + it.id, async () => {
      await PlayApi.remove(it.id)
      setData((d) => (d ? { ...d, items: d.items.filter((x) => x.id !== it.id) } : d))
    })
  }

  const items = useMemo(() => (data?.items ?? []).filter((i) => i.game === tab).sort((a, b) => a.seq - b.seq), [data, tab])
  const drafts = (data?.items ?? []).filter((i) => i.status === 'draft').length
  const game = data?.games.find((g) => g.key === tab)

  if (err && !data) return <ErrorRetry error={err} onRetry={load} />
  if (!data) return <Spinner className="mt-10" />

  return (
    <div className="max-w-5xl">
      <PageHeader
        title="মিহা খেলা · গেম ডেস্ক"
        subtitle="প্রতিদিন ভোর ৫:১০-এ খবর থেকে খেলা খসড়া হয়। দেখে, ঠিক করে অনুমোদন দিন — শুধু অনুমোদিত প্রশ্নই পাঠকেরা দেখেন।"
      />

      <Card className="p-4 mb-4">
        <div className="flex flex-wrap items-end gap-3">
          <label className="block">
            <span className="block text-[12.5px] font-medium text-neutral-600 mb-1.5">তারিখ</span>
            <input type="date" className={inputClass + ' w-auto'} value={date} max={data.today} onChange={(e) => setDate(e.target.value || dhakaToday())} />
          </label>
          <label className="flex items-center gap-2 text-[13px] text-neutral-700 pb-2">
            <input type="checkbox" checked={useAi} onChange={(e) => setUseAi(e.target.checked)} disabled={!data.settings.has_ai_key} />
            AI দিয়ে বাড়তি প্রশ্ন {data.settings.has_ai_key ? '' : '(কী নেই)'}
          </label>
          <div className="flex flex-wrap gap-2 ml-auto">
            <Button variant="secondary" onClick={generate} disabled={!!busy}>
              {busy === 'gen' ? <Spinner className="!w-4 !h-4" /> : <IconSparkles className="w-4 h-4" />}
              খেলা তৈরি করুন
            </Button>
            <Button onClick={() => approveAll()} disabled={!!busy || !drafts}>
              <IconCheck className="w-4 h-4" />
              সব অনুমোদন ({bnNumber(drafts)})
            </Button>
          </div>
        </div>
        <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-2 text-[12.5px]">
          <div className="rounded-lg bg-neutral-50 px-3 py-2">
            <div className="text-neutral-500">এ দিনের খেলোয়াড়</div>
            <div className="text-[18px] font-bold text-neutral-900">{bnNumber(data.players)}</div>
          </div>
          <div className="rounded-lg bg-neutral-50 px-3 py-2">
            <div className="text-neutral-500">মোট খেলোয়াড় (সব দিন)</div>
            <div className="text-[18px] font-bold text-neutral-900">{bnNumber(stats?.total_players ?? 0)}</div>
          </div>
          <div className="rounded-lg bg-neutral-50 px-3 py-2 col-span-2">
            <div className="text-neutral-500">শেষ স্বয়ংক্রিয় তৈরি</div>
            <div className="font-medium text-neutral-800">{data.last_gen?.at ? `${bnDate(data.last_gen.at)} · ${bnNumber(Object.values(data.last_gen.made ?? {}).reduce((x, y) => x + y, 0))}টি` : 'এখনো হয়নি'}</div>
          </div>
        </div>
      </Card>

      {msg && <Banner kind={msg.kind}>{msg.text}</Banner>}
      {!data.settings.app_url && (
        <Banner kind="info">খেলার ঠিকানা: khela.meeha.news (আলাদা ঠিকানা হলে নিচের সেটিংসে দিন)।</Banner>
      )}

      <div className="flex gap-1.5 overflow-x-auto pb-2 mb-2" role="tablist">
        {data.games.map((g) => {
          const list = data.items.filter((i) => i.game === g.key)
          const ready = list.filter((i) => i.status === 'ready').length
          const draft = list.filter((i) => i.status === 'draft').length
          return (
            <button
              key={g.key}
              type="button"
              role="tab"
              aria-selected={tab === g.key}
              onClick={() => setTab(g.key)}
              className={`shrink-0 rounded-xl border px-3 py-2 text-left text-[13px] ${tab === g.key ? 'border-brand-500 bg-brand-50 text-brand-700' : 'border-neutral-200 bg-white text-neutral-700'}`}
            >
              <div className="font-semibold whitespace-nowrap">
                {GAME_ICON[g.key]} {g.name}
              </div>
              <div className="text-[11.5px] text-neutral-500 whitespace-nowrap">
                চালু {bnNumber(ready)}/{bnNumber(g.count)}
                {draft ? ` · খসড়া ${bnNumber(draft)}` : ''}
              </div>
            </button>
          )
        })}
      </div>

      <Card className="p-0 mb-4">
        <div className="flex flex-wrap items-center gap-2 px-4 py-3 border-b border-neutral-100">
          <div className="text-[14px] font-semibold text-neutral-900">
            {GAME_ICON[tab]} {game?.name}
          </div>
          {game && (
            <span className="text-[12px] text-neutral-500">
              খেলেছেন {bnNumber(game.stats.players)} · শেষ করেছেন {bnNumber(game.stats.finished)} · গড় স্কোর {bnNumber(game.stats.avg)}
            </span>
          )}
          <div className="flex gap-2 ml-auto">
            {items.some((i) => i.status === 'draft') && (
              <Button size="sm" variant="success" onClick={() => approveAll(tab)} disabled={!!busy}>
                <IconCheck className="w-3.5 h-3.5" /> এই খেলা অনুমোদন
              </Button>
            )}
            <Button size="sm" variant="secondary" onClick={() => setEdit({ game: tab })}>
              <IconPlus className="w-3.5 h-3.5" /> নিজে যোগ করুন
            </Button>
          </div>
        </div>
        {items.length === 0 ? (
          <EmptyState>এ দিনের জন্য কিছু নেই। "খেলা তৈরি করুন" চাপুন অথবা নিজে যোগ করুন।</EmptyState>
        ) : (
          <ul className="divide-y divide-neutral-100">
            {items.map((it, i) => {
              const sm = summary(it)
              return (
                <li key={it.id} className={`px-4 py-3 ${it.status === 'off' ? 'opacity-60' : ''}`}>
                  <div className="flex items-start gap-3">
                    <span className="mt-0.5 w-6 h-6 shrink-0 rounded-full bg-neutral-100 text-neutral-600 text-[12px] font-semibold flex items-center justify-center">{bnNumber(i + 1)}</span>
                    <div className="min-w-0 flex-1">
                      <div className="text-[14px] text-neutral-900 leading-relaxed break-words">{sm.title}</div>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[12px]">
                        <span className="text-emerald-700 font-medium">উত্তর: {sm.answer}</span>
                        <Badge tone={STATUS_TONE[it.status]}>{STATUS_LABEL[it.status]}</Badge>
                        <Badge tone={it.source === 'ai' ? 'blue' : 'neutral'}>{SOURCE_LABEL[it.source] ?? it.source}</Badge>
                        {it.post && (
                          <a href={it.post.url} target="_blank" rel="noopener" className="inline-flex items-center gap-0.5 text-brand-600 hover:underline max-w-[16rem] truncate">
                            <IconExternalLink className="w-3.5 h-3.5 shrink-0" /> {it.post.title}
                          </a>
                        )}
                      </div>
                      {it.game === 'quiz' || it.game === 'quote' ? (
                        <div className="mt-1 text-[12px] text-neutral-500">{((it.data.options as string[]) ?? []).join(' · ')}</div>
                      ) : null}
                    </div>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5 pl-9">
                    {it.status !== 'ready' && (
                      <Button size="sm" variant="success" onClick={() => setStatus(it, 'ready')} disabled={!!busy}>
                        <IconCheck className="w-3.5 h-3.5" /> অনুমোদন
                      </Button>
                    )}
                    {it.status !== 'off' && (
                      <Button size="sm" variant="secondary" onClick={() => setStatus(it, 'off')} disabled={!!busy}>
                        <IconX className="w-3.5 h-3.5" /> বন্ধ
                      </Button>
                    )}
                    <Button size="sm" variant="secondary" onClick={() => setEdit({ item: it, game: it.game })}>
                      <IconPencil className="w-3.5 h-3.5" /> সম্পাদনা
                    </Button>
                    <Button size="sm" variant="danger" onClick={() => remove(it)} disabled={!!busy}>
                      <IconTrash className="w-3.5 h-3.5" /> মুছুন
                    </Button>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </Card>

      {stats && stats.days.length > 0 && <StatsCard stats={stats} />}
      <SettingsCard day={data} canEdit={isPublisher} onSaved={(st) => setData((d) => (d ? { ...d, settings: { ...d.settings, ...st } } : d))} />

      <Card className="p-4 mb-4 text-[12.5px] text-neutral-600 leading-relaxed">
        <div className="font-semibold text-neutral-800 mb-1">নিয়ম (স্বয়ংক্রিয়ভাবে মানা হয়)</div>
        দুর্ঘটনা, মৃত্যু, ধর্ষণ, সহিংসতার খবর থেকে কোনো খেলা হয় না · কোনো খবরে খেলা না চাইলে পোস্ট এডিটরে কাস্টম ফিল্ড <code>_meeha_no_games</code> = 1 দিন · একই খবর ৭ দিনে একই খেলায় আবার আসে না · নগদ পুরস্কার নেই।
      </Card>

      {edit && (
        <ItemModal
          date={date}
          game={edit.game}
          item={edit.item}
          onClose={() => setEdit(null)}
          onSaved={(it) => {
            setData((d) => (d ? { ...d, items: edit.item ? d.items.map((x) => (x.id === it.id ? it : x)) : [...d.items, it] } : d))
            setEdit(null)
            setMsg({ kind: 'success', text: 'সংরক্ষণ হয়েছে।' })
          }}
        />
      )}
    </div>
  )
}

function StatsCard({ stats }: { stats: PlayStats }) {
  const max = Math.max(1, ...stats.days.map((d) => Number(d.players)))
  return (
    <Card className="p-4 mb-4">
      <div className="text-[14px] font-semibold text-neutral-900 mb-3">গত ১৪ দিনে খেলোয়াড়</div>
      <div className="flex items-end gap-1.5 h-28">
        {stats.days.map((d) => (
          <div key={d.play_date} className="flex-1 flex flex-col items-center justify-end h-full min-w-0" title={`${d.play_date}: ${d.players}`}>
            <span className="text-[10.5px] text-neutral-600">{bnNumber(Number(d.players))}</span>
            <div className="w-full max-w-[32px] rounded-t bg-brand-500" style={{ height: `${(Number(d.players) / max) * 80}%`, minHeight: 3 }} />
            <span className="text-[10px] text-neutral-400 mt-1 truncate w-full text-center">{bnNumber(d.play_date.slice(8))}</span>
          </div>
        ))}
      </div>
    </Card>
  )
}

function SettingsCard({ day, canEdit, onSaved }: { day: PlayDay; canEdit: boolean; onSaved: (s: Partial<PlayDay['settings']>) => void }) {
  const [autoReady, setAutoReady] = useState(day.settings.auto_ready)
  const [ai, setAi] = useState(day.settings.ai)
  const [url, setUrl] = useState(day.settings.app_url)
  const [state, setState] = useState<'' | 'saving' | 'saved' | string>('')

  const save = () => {
    setState('saving')
    PlayApi.saveSettings({ auto_ready: autoReady, ai, app_url: url.trim() })
      .then((r) => {
        onSaved(r)
        setState('saved')
      })
      .catch((e) => setState(describeError(e).message))
  }

  return (
    <Card className="p-4 mb-4">
      <div className="text-[14px] font-semibold text-neutral-900 mb-3">সেটিংস {canEdit ? '' : '(শুধু পাবলিশার বদলাতে পারেন)'}</div>
      <label className="flex items-start gap-2 text-[13px] text-neutral-700 mb-2">
        <input type="checkbox" className="mt-1" checked={autoReady} disabled={!canEdit} onChange={(e) => setAutoReady(e.target.checked)} />
        <span>
          সকালের স্বয়ংক্রিয় খসড়া সরাসরি চালু করুন (অনুমোদন ছাড়াই)
          <span className="block text-[12px] text-neutral-500">বন্ধ রাখার পরামর্শ — একজন মানুষ দেখে নিলে ভুল প্রশ্ন পাঠকের কাছে যায় না।</span>
        </span>
      </label>
      <label className="flex items-start gap-2 text-[13px] text-neutral-700 mb-3">
        <input type="checkbox" className="mt-1" checked={ai} disabled={!canEdit} onChange={(e) => setAi(e.target.checked)} />
        <span>
          AI দিয়ে বাড়তি প্রশ্ন বানান (মিহা সহকারীর Claude কী ব্যবহার হয়)
          {!day.settings.has_ai_key && <span className="block text-[12px] text-amber-700">কী দেওয়া নেই — শুধু নিয়মভিত্তিক প্রশ্ন হবে।</span>}
        </span>
      </label>
      <Field label="খেলা অ্যাপের ঠিকানা (খালি = https://khela.meeha.news)">
        <input className={inputClass} value={url} disabled={!canEdit} onChange={(e) => setUrl(e.target.value)} placeholder="https://khela.meeha.news" dir="ltr" />
      </Field>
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

/** Add or edit one item; the fields follow the game. */
function ItemModal({ date, game, item, onClose, onSaved }: { date: string; game: PlayGameKey; item?: PlayItem; onClose: () => void; onSaved: (it: PlayItem) => void }) {
  const d = item?.data ?? {}
  const a = item?.answer ?? {}
  const [q, setQ] = useState(s(d.q ?? d.quote ?? d.claim ?? d.clue))
  const [division, setDivision] = useState(s(a.division) || 'ঢাকা')
  const [district, setDistrict] = useState(s(a.district))
  const [events, setEvents] = useState<string[]>(((a.cards as { title: string }[]) ?? []).map((c) => c.title).concat(['', '', '', '']).slice(0, 4))
  const [when, setWhen] = useState(s(d.when))
  const [opts, setOpts] = useState<string[]>(((d.options as string[]) ?? ['', '', '', '']).concat(['', '', '', '']).slice(0, 4))
  const [correct, setCorrect] = useState(Number(a.correct ?? 0))
  const [who, setWho] = useState(s(d.who))
  const [verdict, setVerdict] = useState(s(a.verdict))
  const [role, setRole] = useState(s(a.role))
  const [word, setWord] = useState(s(a.word))
  const [cat, setCat] = useState(s(d.cat))
  const [value, setValue] = useState(s(a.value))
  const [unit, setUnit] = useState(s(d.unit))
  const [lo, setLo] = useState(s(d.lo))
  const [hi, setHi] = useState(s(d.hi))
  const [explain, setExplain] = useState(s(a.explain))
  const [ready, setReady] = useState(item ? item.status === 'ready' : true)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  const save = async () => {
    setErr('')
    let data: Record<string, unknown> = {}
    let answer: Record<string, unknown> = { explain }
    const options = opts.map((o) => o.trim()).filter(Boolean)
    if (game === 'quiz') {
      data = { q, options }
      answer.correct = correct
    } else if (game === 'quote') {
      data = { quote: q, options }
      answer = { ...answer, correct, role }
    } else if (game === 'truth') {
      data = { claim: q, who }
      answer = { ...answer, correct, verdict: verdict || (correct ? 'গুজব' : 'সত্য') }
    } else if (game === 'word') {
      // keep the tiles (with their decoys) when the word did not change
      data = { clue: q, cat, tiles: word === s(a.word) ? d.tiles : [] }
      answer.word = word
    } else if (game === 'map') {
      data = { q }
      answer = { ...answer, division, district }
    } else if (game === 'order') {
      data = { q: q || 'পুরোনো থেকে নতুন সাজান', cards: events.map((e) => e.trim()).filter(Boolean) }
      answer.cards = a.cards ?? []
    } else if (game === 'price') {
      data = { q, unit: unit || 'টাকা', lo, hi, when }
      answer.value = value
    } else {
      data = { q, unit, lo, hi }
      answer.value = value
    }
    setBusy(true)
    try {
      const r = item ? await PlayApi.update(item.id, { data, answer, status: ready ? 'ready' : 'draft' }) : await PlayApi.create({ date, game, data, answer, status: ready ? 'ready' : 'draft' })
      onSaved(r.item)
    } catch (e) {
      setErr(describeError(e).message)
    } finally {
      setBusy(false)
    }
  }

  const label =
    game === 'quiz' ? 'প্রশ্ন' : game === 'quote' ? 'উক্তি (বক্তার নাম ছাড়া)' : game === 'truth' ? 'দাবি' : game === 'word' ? 'সূত্র — শব্দের জায়গায় _____ দিন' : game === 'map' ? 'খবরের শিরোনাম — জায়গার নাম ___ দিয়ে ঢাকুন' : game === 'order' ? 'প্রশ্ন (খালি রাখলে: পুরোনো থেকে নতুন সাজান)' : game === 'price' ? 'প্রশ্ন, যেমন: এক কেজি মোটা চালের দাম কত?' : 'প্রশ্ন — সংখ্যার জায়গায় ___ দিন'

  return (
    <Modal title={`${GAME_ICON[game]} ${item ? 'সম্পাদনা' : 'নতুন যোগ'}`} onClose={onClose}>
      {err && <Banner kind="error">{err}</Banner>}
      <Field label={label} required={game !== 'order'}>
        <textarea className={inputClass + ' min-h-[80px]'} value={q} onChange={(e) => setQ(e.target.value)} />
      </Field>

      {(game === 'quiz' || game === 'quote') && (
        <Field label={game === 'quote' ? 'চারটি নাম — সঠিকটিতে টিক দিন' : 'উত্তরগুলো — সঠিকটিতে টিক দিন'} required>
          <div className="space-y-2">
            {opts.map((o, i) => (
              <div key={i} className="flex items-center gap-2">
                <input type="radio" name="correct" checked={correct === i} onChange={() => setCorrect(i)} aria-label={`সঠিক ${i + 1}`} />
                <input className={inputClass} value={o} onChange={(e) => setOpts(opts.map((x, j) => (j === i ? e.target.value : x)))} placeholder={`উত্তর ${bnNumber(i + 1)}`} />
              </div>
            ))}
          </div>
        </Field>
      )}
      {game === 'quote' && (
        <Field label="বক্তার পরিচয় (উত্তরের পর দেখাবে)">
          <input className={inputClass} value={role} onChange={(e) => setRole(e.target.value)} />
        </Field>
      )}
      {game === 'truth' && (
        <>
          <Field label="দাবিটি কোথায় ছড়িয়েছে (যেমন: ফেসবুক পোস্ট)">
            <input className={inputClass} value={who} onChange={(e) => setWho(e.target.value)} />
          </Field>
          <Field label="সঠিক উত্তর" required>
            <div className="flex gap-4 text-[13.5px]">
              <label className="flex items-center gap-1.5">
                <input type="radio" checked={correct === 0} onChange={() => setCorrect(0)} /> সত্য
              </label>
              <label className="flex items-center gap-1.5">
                <input type="radio" checked={correct === 1} onChange={() => setCorrect(1)} /> গুজব / বিভ্রান্তিকর
              </label>
            </div>
          </Field>
          <Field label="রায় (যেমন: মিথ্যা, বিভ্রান্তিকর)">
            <input className={inputClass} value={verdict} onChange={(e) => setVerdict(e.target.value)} />
          </Field>
        </>
      )}
      {game === 'word' && (
        <>
          <Field label="হারানো শব্দ (২–৮ অক্ষর)" required>
            <input className={inputClass} value={word} onChange={(e) => setWord(e.target.value)} />
          </Field>
          <Field label="বিভাগ (সূত্রের ওপরে দেখাবে)">
            <input className={inputClass} value={cat} onChange={(e) => setCat(e.target.value)} />
          </Field>
        </>
      )}
      {game === 'map' && (
        <div className="grid grid-cols-2 gap-x-3">
          <Field label="সঠিক বিভাগ" required>
            <select className={inputClass} value={division} onChange={(e) => setDivision(e.target.value)}>
              {DIVISIONS.map((d) => (
                <option key={d}>{d}</option>
              ))}
            </select>
          </Field>
          <Field label="জেলা (উত্তরের পর দেখাবে)">
            <input className={inputClass} value={district} onChange={(e) => setDistrict(e.target.value)} />
          </Field>
        </div>
      )}
      {game === 'order' && (
        <Field label="ঘটনাগুলো — পুরোনো থেকে নতুন ক্রমে লিখুন (৩–৪টি); অ্যাপে এলোমেলো দেখাবে" required>
          <div className="space-y-2">
            {events.map((ev, i) => (
              <div key={i} className="flex items-center gap-2">
                <span className="w-6 text-center text-[12px] font-semibold text-neutral-500">{bnNumber(i + 1)}</span>
                <input className={inputClass} value={ev} onChange={(e) => setEvents(events.map((x, j) => (j === i ? e.target.value : x)))} />
              </div>
            ))}
          </div>
        </Field>
      )}
      {game === 'price' && (
        <div className="grid grid-cols-2 gap-x-3">
          <Field label="সঠিক দাম" required>
            <input className={inputClass} value={value} onChange={(e) => setValue(e.target.value)} inputMode="decimal" />
          </Field>
          <Field label="একক (যেমন: টাকা, ৳)">
            <input className={inputClass} value={unit} onChange={(e) => setUnit(e.target.value)} />
          </Field>
          <Field label="কবের দর (যেমন: ২৮ ডিসেম্বর, কারওয়ান বাজার)">
            <input className={inputClass} value={when} onChange={(e) => setWhen(e.target.value)} />
          </Field>
          <Field label="স্লাইডার: সর্বনিম্ন / সর্বোচ্চ (খালি = নিজে ঠিক হবে)">
            <div className="flex gap-2">
              <input className={inputClass} value={lo} onChange={(e) => setLo(e.target.value)} inputMode="decimal" />
              <input className={inputClass} value={hi} onChange={(e) => setHi(e.target.value)} inputMode="decimal" />
            </div>
          </Field>
        </div>
      )}
      {game === 'number' && (
        <div className="grid grid-cols-2 gap-x-3">
          <Field label="সঠিক সংখ্যা" required>
            <input className={inputClass} value={value} onChange={(e) => setValue(e.target.value)} inputMode="decimal" />
          </Field>
          <Field label="একক (যেমন: টাকা, হাজার)">
            <input className={inputClass} value={unit} onChange={(e) => setUnit(e.target.value)} />
          </Field>
          <Field label="সর্বনিম্ন">
            <input className={inputClass} value={lo} onChange={(e) => setLo(e.target.value)} inputMode="decimal" />
          </Field>
          <Field label="সর্বোচ্চ">
            <input className={inputClass} value={hi} onChange={(e) => setHi(e.target.value)} inputMode="decimal" />
          </Field>
        </div>
      )}

      <Field label="উত্তরের পর ব্যাখ্যা">
        <textarea className={inputClass + ' min-h-[60px]'} value={explain} onChange={(e) => setExplain(e.target.value)} />
      </Field>
      <label className="flex items-center gap-2 text-[13px] text-neutral-700 mb-4">
        <input type="checkbox" checked={ready} onChange={(e) => setReady(e.target.checked)} /> সরাসরি চালু করুন
      </label>
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>
          বাতিল
        </Button>
        <Button onClick={save} disabled={busy}>
          {busy ? <IconRefresh className="w-4 h-4 animate-spin" /> : null}
          সংরক্ষণ
        </Button>
      </div>
    </Modal>
  )
}
