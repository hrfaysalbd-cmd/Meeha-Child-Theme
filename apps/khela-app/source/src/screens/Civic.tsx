import { useEffect, useRef, useState } from 'react'
import { Api, type CivicItem, type CivicKind, type FactHub, type Me, type NewsCard, type Solutions } from '../api'
import { bn, bnDate } from '../util'

export type CivicTab = 'problem' | 'claim' | 'hero' | 'mine'

const TABS: { key: CivicTab; label: string }[] = [
  { key: 'problem', label: '📣 পাঠক সাংবাদিক' },
  { key: 'claim', label: '🔍 যাচাই কেন্দ্র' },
  { key: 'hero', label: '🌱 সমাধান কর্নার' },
  { key: 'mine', label: '📬 আমার পাঠানো' },
]

const STEPS = ['খোলা', 'প্রতিনিধি কাজ করছেন', 'খবর হয়েছে', 'সমাধান হয়েছে']

/** One reader's problem: status steps, votes, the desk's reply, the story when there is one. */
export function ProblemCard({ item, toast }: { item: CivicItem; toast: (m: string) => void }) {
  const [it, setIt] = useState(item)
  const [busy, setBusy] = useState(false)
  const step = STEPS.indexOf(it.label)
  const vote = () => {
    if (it.voted || it.mine || busy) return
    setBusy(true)
    Api.civicVote(it.id)
      .then((r) => setIt({ ...it, votes: r.votes, voted: true }))
      .catch((e: Error) => toast(e.message))
      .finally(() => setBusy(false))
  }
  return (
    <article className="cv" data-kind={it.kind}>
      {it.photo ? <img className="cv-img" src={it.photo} alt="" loading="lazy" /> : null}
      <div className="cv-body">
        <div className="cv-meta">
          <span className="cv-dist">📍 {it.district || '—'}</span>
          <span>{it.ago}</span>
        </div>
        <h4>{it.title}</h4>
        {it.body ? <p className="cv-text">{it.body}</p> : null}
        {it.kind === 'problem' && step >= 0 ? (
          <ol className="cv-steps" aria-label={`অবস্থা: ${it.label}`}>
            {STEPS.map((s, i) => (
              <li key={s} data-on={i <= step ? '1' : '0'}>
                <i />
                <small>{s}</small>
              </li>
            ))}
          </ol>
        ) : (
          <span className="cv-label">{it.label}</span>
        )}
        {it.reply ? (
          <p className="cv-reply">
            <b>মিহা ডেস্ক:</b> {it.reply}
          </p>
        ) : null}
        {it.post ? (
          <a className="cv-post" href={it.post.url} target="_blank" rel="noopener">
            📰 {it.post.title}
          </a>
        ) : null}
        <div className="cv-foot">
          <small className="muted">পাঠিয়েছেন {it.nick}</small>
          <button type="button" className="cv-vote" data-on={it.voted ? '1' : '0'} onClick={vote} disabled={busy || it.voted || it.mine}>
            {it.kind === 'claim' ? '🙋 আমিও জানতে চাই' : '✋ আমিও ভুগছি'} · {bn(it.votes)}
          </button>
        </div>
      </div>
    </article>
  )
}

function ClaimCard({ item, toast }: { item: CivicItem; toast: (m: string) => void }) {
  if (!item.verdict) return <ProblemCard item={item} toast={toast} />
  return (
    <article className="cv cv-claim">
      <div className="cv-body">
        <span className="fc-chip" style={{ ['--fc' as string]: item.verdict.color }}>
          {item.verdict.label}
        </span>
        <h4>{item.title}</h4>
        {item.reply ? <p className="cv-text">{item.reply}</p> : null}
        {item.post ? (
          <a className="cv-post" href={item.post.url} target="_blank" rel="noopener">
            📰 পুরো যাচাই: {item.post.title}
          </a>
        ) : null}
        <small className="muted">
          {item.votes > 0 ? `${bn(item.votes)} জন জানতে চেয়েছিলেন · ` : ''}
          {item.ago}
        </small>
      </div>
    </article>
  )
}

function FcCard({ n }: { n: NewsCard }) {
  return (
    <a className="fc-card" href={n.url} target="_blank" rel="noopener" onClick={() => Api.event('read', 'truth')}>
      {n.verdict ? (
        <span className="fc-chip" style={{ ['--fc' as string]: n.verdict.color }}>
          {n.verdict.label}
        </span>
      ) : null}
      <b>{n.claim || n.title}</b>
      <small>
        {n.claim ? `${n.title} · ` : ''}
        {n.ago}
      </small>
    </a>
  )
}

/** The form: a problem, a claim to check, or a hero to nominate. */
function SubmitForm({ kind, me, districts, onClose, onSent, toast }: { kind: CivicKind; me: Me | null; districts: string[]; onClose: () => void; onSent: (msg: string) => void; toast: (m: string) => void }) {
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [link, setLink] = useState('')
  const [district, setDistrict] = useState(me?.district ?? '')
  const [photo, setPhoto] = useState<File | null>(null)
  const [preview, setPreview] = useState('')
  const [busy, setBusy] = useState(false)
  const [agree, setAgree] = useState(false)
  const hp = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!photo) return setPreview('')
    const u = URL.createObjectURL(photo)
    setPreview(u)
    return () => URL.revokeObjectURL(u)
  }, [photo])

  const words = {
    problem: { h: 'এলাকার সমস্যা জানান', t: 'শিরোনাম (যেমন: মিরপুর ১০-এর রাস্তায় বড় গর্ত)', b: 'কী হয়েছে, কতদিন ধরে, কার দায়িত্ব', ph: 'সমস্যার ছবি (ঐচ্ছিক)' },
    claim: { h: 'যাচাই করতে পাঠান', t: 'দাবিটি লিখুন (যেমন: কাল থেকে সব স্কুল বন্ধ)', b: 'কোথায় দেখেছেন, কবে (ঐচ্ছিক)', ph: 'স্ক্রিনশট বা ছবি (ঐচ্ছিক)' },
    hero: { h: 'সমাধানের নায়কের নাম দিন', t: 'নাম ও পরিচয় (যেমন: রহিমা বেগম, স্কুলশিক্ষক)', b: 'তিনি কোন সমস্যার কীভাবে সমাধান করেছেন', ph: 'ছবি (তাঁর অনুমতি নিয়ে, ঐচ্ছিক)' },
  }[kind]

  const send = () => {
    if (busy) return
    const f = new FormData()
    f.set('kind', kind)
    f.set('title', title)
    f.set('body', body)
    f.set('link', link)
    f.set('district', district)
    f.set('website', hp.current?.value ?? '')
    if (photo) f.set('photo', photo)
    setBusy(true)
    Api.civicSubmit(f)
      .then((r) => onSent(r.msg))
      .catch((e: Error) => toast(e.message))
      .finally(() => setBusy(false))
  }

  return (
    <div className="sheet" role="dialog" aria-modal="true" aria-label={words.h}>
      <div className="sheet-box">
        <header className="sheet-head">
          <h3>{words.h}</h3>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="বন্ধ করুন">
            ✕
          </button>
        </header>
        <label className="field">
          <span>{words.t}</span>
          <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={160} />
        </label>
        <label className="field">
          <span>{words.b}</span>
          <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={4} maxLength={2000} />
        </label>
        {kind === 'claim' ? (
          <label className="field">
            <span>লিংক (ফেসবুক পোস্ট, ভিডিও, খবর — ঐচ্ছিক)</span>
            <input value={link} onChange={(e) => setLink(e.target.value)} inputMode="url" placeholder="https://" />
          </label>
        ) : null}
        <label className="field">
          <span>জেলা{kind === 'problem' ? '' : ' (ঐচ্ছিক)'}</span>
          <select value={district} onChange={(e) => setDistrict(e.target.value)}>
            <option value="">বাছুন</option>
            {districts.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </label>
        <label className="field photo-field">
          <span>{words.ph}</span>
          <input type="file" accept="image/*" onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} />
          {preview ? <img src={preview} alt="" /> : null}
        </label>
        <input ref={hp} name="website" className="hp" tabIndex={-1} autoComplete="off" aria-hidden="true" />
        <label className="agree">
          <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
          <span>আমি যা লিখেছি তা আমার জানামতে সত্য। কারও ফোন নম্বর, ঠিকানা বা কোনো শিশুর ছবি দিইনি। মিহা ডেস্ক দেখে প্রকাশ করবে।</span>
        </label>
        <button type="button" className="btn primary big" onClick={send} disabled={busy || !agree || title.trim().length < 6}>
          {busy ? 'পাঠানো হচ্ছে…' : 'পাঠান'}
        </button>
      </div>
    </div>
  )
}

function useLoad<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null)
  const [err, setErr] = useState('')
  const [n, setN] = useState(0)
  useEffect(() => {
    let live = true
    setErr('')
    fn()
      .then((d) => live && setData(d))
      .catch((e: Error) => live && setErr(e.message))
    return () => {
      live = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, n])
  return { data, err, reload: () => setN((x) => x + 1), setData }
}

function Problems({ me, toast, onNew }: { me: Me | null; toast: (m: string) => void; onNew: () => void }) {
  const [sort, setSort] = useState<'top' | 'new'>('top')
  const [mineOnly, setMineOnly] = useState(false)
  const district = mineOnly ? me?.district ?? '' : ''
  const { data, err } = useLoad(() => Api.civicList('problem', { sort, district }), [sort, district])
  return (
    <>
      <div className="intro-card">
        <p>রাস্তা ভাঙা, পানি নেই, বাজারে কারসাজি? জানান। অনেকে একই সমস্যায় থাকলে মিহা প্রতিনিধি খোঁজ নেবেন, আর এখানেই দেখবেন কী হলো।</p>
        <button type="button" className="btn primary wide" onClick={onNew}>
          ➕ সমস্যা জানান
        </button>
      </div>
      <div className="chips small-chips">
        <button type="button" className="chip" aria-selected={sort === 'top'} onClick={() => setSort('top')}>
          বেশি ভোট
        </button>
        <button type="button" className="chip" aria-selected={sort === 'new'} onClick={() => setSort('new')}>
          নতুন
        </button>
        {me?.district ? (
          <button type="button" className="chip" aria-selected={mineOnly} onClick={() => setMineOnly(!mineOnly)}>
            📍 {me.district}
          </button>
        ) : null}
      </div>
      {err ? <p className="muted">{err}</p> : null}
      {!data && !err ? <p className="muted">লোড হচ্ছে…</p> : null}
      {data && data.rows.length === 0 ? <p className="muted center">এখনো কিছু নেই। প্রথম সমস্যাটি আপনিই জানান।</p> : null}
      {data?.rows.map((r) => (
        <ProblemCard key={r.id} item={r} toast={toast} />
      ))}
    </>
  )
}

function Claims({ toast, onNew }: { toast: (m: string) => void; onNew: () => void }) {
  const hub = useLoad<FactHub>(() => Api.factHub(), [])
  const open = useLoad(() => Api.civicList('claim', { sort: 'top' }), [])
  const waiting = (open.data?.rows ?? []).filter((r) => !r.verdict)
  const h = hub.data
  return (
    <>
      <div className="intro-card">
        <p>ফেসবুকে বা হোয়াটসঅ্যাপে কিছু দেখে সন্দেহ হলো? পাঠান। মিহা যাচাই ডেস্ক তথ্যপ্রমাণ দেখে রায় দেবে।</p>
        <button type="button" className="btn primary wide" onClick={onNew}>
          🔍 যাচাই করতে পাঠান
        </button>
      </div>
      {h && h.rumours.length > 0 ? (
        <div className="card">
          <h3 className="sec-h">⚠️ এই সপ্তাহের গুজব</h3>
          {h.rumours.map((n) => (
            <FcCard key={n.url} n={n} />
          ))}
        </div>
      ) : null}
      {h && h.answered.length > 0 ? (
        <div className="card">
          <h3 className="sec-h">✅ পাঠকের প্রশ্ন, মিহার রায়</h3>
          {h.answered.map((c) => (
            <ClaimCard key={c.id} item={c} toast={toast} />
          ))}
        </div>
      ) : null}
      {waiting.length > 0 ? (
        <div className="card">
          <h3 className="sec-h">⏳ যাচাই চলছে</h3>
          {waiting.map((c) => (
            <ProblemCard key={c.id} item={c} toast={toast} />
          ))}
        </div>
      ) : null}
      {h ? (
        <div className="card">
          <h3 className="sec-h">🗂️ সাম্প্রতিক ফ্যাক্টচেক</h3>
          {h.latest.length === 0 ? <p className="muted">এখনো কোনো ফ্যাক্টচেক নেই।</p> : null}
          {h.latest.map((n) => (
            <FcCard key={n.url} n={n} />
          ))}
          <a className="btn ghost wide" href={h.archive} target="_blank" rel="noopener">
            সব ফ্যাক্টচেক দেখুন
          </a>
          <details className="verdicts">
            <summary>রায়গুলোর মানে</summary>
            {h.verdicts.map((v) => (
              <p key={v.key}>
                <span className="fc-chip" style={{ ['--fc' as string]: v.color }}>
                  {v.label}
                </span>{' '}
                {v.meaning}
              </p>
            ))}
          </details>
        </div>
      ) : hub.err ? (
        <p className="muted">{hub.err}</p>
      ) : (
        <p className="muted">লোড হচ্ছে…</p>
      )}
    </>
  )
}

function Heroes({ toast, onNew }: { toast: (m: string) => void; onNew: () => void }) {
  const { data, err, setData } = useLoad<Solutions>(() => Api.solutions(), [])
  const [busy, setBusy] = useState(false)
  const vote = (id: number) => {
    if (busy || data?.my_vote) return
    setBusy(true)
    Api.heroVote(id)
      .then((d) => {
        setData(d)
        toast('ভোট দেওয়া হয়েছে। শুক্রবার রাতে ফল।')
      })
      .catch((e: Error) => toast(e.message))
      .finally(() => setBusy(false))
  }
  if (err) return <p className="muted">{err}</p>
  if (!data) return <p className="muted">লোড হচ্ছে…</p>
  const total = data.heroes.reduce((s, h) => s + h.votes, 0)
  return (
    <>
      <div className="intro-card">
        <p>সব খবর খারাপ নয়। যাঁরা চুপচাপ সমস্যার সমাধান করছেন, তাঁদের গল্প এখানে। প্রতি সপ্তাহে পাঠকের ভোটে বেছে নেওয়া হয় "এই সপ্তাহের নায়ক"।</p>
        <button type="button" className="btn primary wide" onClick={onNew}>
          🌱 একজন নায়কের নাম দিন
        </button>
      </div>
      {data.winner ? (
        <div className="card hero-win">
          <div className="hw-badge">🏆 গত সপ্তাহের নায়ক</div>
          {data.winner.photo ? <img src={data.winner.photo} alt="" /> : null}
          <h3>{data.winner.title}</h3>
          <p>{data.winner.body}</p>
          <small className="muted">
            {data.winner.district ? `📍 ${data.winner.district} · ` : ''}
            {bn(data.winner.votes)} ভোট
          </small>
        </div>
      ) : null}
      <div className="card">
        <h3 className="sec-h">🗳️ এই সপ্তাহের ভোট</h3>
        <p className="muted small">
          {bnDate(data.week)} থেকে {bnDate(data.ends)} পর্যন্ত · সপ্তাহে একবার ভোট
        </p>
        {data.heroes.length === 0 ? <p className="muted">এ সপ্তাহের মনোনীতদের নাম শিগগির আসছে।</p> : null}
        {data.heroes.map((h) => {
          const pct = total ? Math.round((100 * h.votes) / total) : 0
          return (
            <div key={h.id} className="hv" data-mine={data.my_vote === h.id ? '1' : '0'}>
              {h.photo ? <img src={h.photo} alt="" loading="lazy" /> : null}
              <div className="hv-body">
                <b>{h.title}</b>
                <p>{h.body}</p>
                {h.district ? <small className="muted">📍 {h.district}</small> : null}
                {h.post ? (
                  <a href={h.post.url} target="_blank" rel="noopener">
                    📰 {h.post.title}
                  </a>
                ) : null}
                {data.my_vote ? (
                  <div className="hv-bar">
                    <i style={{ width: `${pct}%` }} />
                    <small>
                      {bn(pct)}% · {bn(h.votes)} ভোট
                    </small>
                  </div>
                ) : (
                  <button type="button" className="btn primary" onClick={() => vote(h.id)} disabled={busy}>
                    ভোট দিন
                  </button>
                )}
              </div>
            </div>
          )
        })}
      </div>
      {data.stories.length > 0 ? (
        <div className="card">
          <h3 className="sec-h">💡 সমাধানের খবর</h3>
          <div className="news-list">
            {data.stories.map((n) => (
              <a key={n.url} className="news-row" href={n.url} target="_blank" rel="noopener">
                {n.img ? <img src={n.img} alt="" loading="lazy" /> : <span className="news-ph">💡</span>}
                <span>
                  <b>{n.title}</b>
                  <small>{n.ago}</small>
                </span>
              </a>
            ))}
          </div>
          {data.tag_url ? (
            <a className="btn ghost wide" href={data.tag_url} target="_blank" rel="noopener">
              আরও সমাধানের খবর
            </a>
          ) : null}
        </div>
      ) : null}
    </>
  )
}

function Mine() {
  const { data, err } = useLoad(() => Api.civicMine(), [])
  if (err) return <p className="muted">{err}</p>
  if (!data) return <p className="muted">লোড হচ্ছে…</p>
  if (data.rows.length === 0) return <p className="muted center">আপনি এখনো কিছু পাঠাননি।</p>
  const kindName = { problem: '📣 সমস্যা', claim: '🔍 যাচাই', hero: '🌱 নায়ক' }
  return (
    <>
      <p className="muted small">এই ফোন থেকে যা পাঠিয়েছেন। মিহা ডেস্ক দেখলে অবস্থা বদলাবে।</p>
      {data.rows.map((r) => (
        <div key={r.id} className="mine-row">
          <div className="cv-meta">
            <span>{kindName[r.kind]}</span>
            <span>{r.ago}</span>
          </div>
          <b>{r.title}</b>
          <span className="cv-label" data-st={r.status}>
            {r.label}
          </span>
          {r.verdict ? (
            <span className="fc-chip" style={{ ['--fc' as string]: r.verdict.color }}>
              {r.verdict.label}
            </span>
          ) : null}
          {r.reply ? (
            <p className="cv-reply">
              <b>মিহা ডেস্ক:</b> {r.reply}
            </p>
          ) : null}
          {r.post ? (
            <a className="cv-post" href={r.post.url} target="_blank" rel="noopener">
              📰 {r.post.title}
            </a>
          ) : null}
          {r.status !== 'pending' && r.status !== 'rejected' && r.kind !== 'hero' ? <small className="muted">✋ {bn(r.votes)} জন যোগ দিয়েছেন</small> : null}
        </div>
      ))}
    </>
  )
}

/** অংশ নিন — readers report, ask for checks, nominate heroes. */
export default function Civic({ me, districts, start, startForm, toast }: { me: Me | null; districts: string[]; start?: CivicTab; startForm?: boolean; toast: (m: string) => void }) {
  const [tab, setTab] = useState<CivicTab>(start ?? 'problem')
  const [form, setForm] = useState<CivicKind | null>(startForm ? (start === 'mine' ? 'problem' : (start ?? 'problem')) : null)
  const [key, setKey] = useState(0)
  return (
    <div className="civic">
      <section className="hero hero-civic">
        <div className="hero-date">অংশ নিন</div>
        <h1>খবরে আপনার কণ্ঠ</h1>
        <p>জানান, যাচাই করান, ভালো কাজের গল্প বলুন।</p>
      </section>
      <div className="chips" role="tablist">
        {TABS.map((t) => (
          <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} className="chip" onClick={() => setTab(t.key)}>
            {t.label}
          </button>
        ))}
      </div>
      <div key={`${tab}-${key}`}>
        {tab === 'problem' ? (
          <Problems me={me} toast={toast} onNew={() => setForm('problem')} />
        ) : tab === 'claim' ? (
          <Claims toast={toast} onNew={() => setForm('claim')} />
        ) : tab === 'hero' ? (
          <Heroes toast={toast} onNew={() => setForm('hero')} />
        ) : (
          <Mine />
        )}
      </div>
      <p className="foot muted small">মিহা ডেস্ক প্রতিটি লেখা পড়ে তারপর প্রকাশ করে। ফোন নম্বর বা ঠিকানা চাওয়া হয় না; ছবির লোকেশন তথ্য মুছে ফেলা হয়।</p>
      {form ? (
        <SubmitForm
          kind={form}
          me={me}
          districts={districts}
          toast={toast}
          onClose={() => setForm(null)}
          onSent={(msg) => {
            setForm(null)
            toast(msg)
            setTab('mine')
            setKey((k) => k + 1)
          }}
        />
      ) : null}
    </div>
  )
}
