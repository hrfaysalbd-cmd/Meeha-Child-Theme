import { useEffect, useMemo, useState } from 'react'
import { Api, type Prep as PrepT } from '../api'
import { bn, bnDate } from '../util'

/** পরীক্ষা প্রস্তুতি — practice with past খবরের ধাঁধা / সত্য না গুজব? questions, or print the month as a sheet. */
export default function Prep({ toast }: { toast: (m: string) => void }) {
  const [month, setMonth] = useState('')
  const [data, setData] = useState<PrepT | null>(null)
  const [err, setErr] = useState('')
  const [mode, setMode] = useState<'list' | 'practice'>('list')
  const [i, setI] = useState(0)
  const [picked, setPicked] = useState<Record<number, number>>({})

  useEffect(() => {
    let live = true
    setData(null)
    setErr('')
    Api.prep(month || undefined)
      .then((d) => live && setData(d))
      .catch((e: Error) => live && setErr(e.message))
    return () => {
      live = false
    }
  }, [month])

  const rows = useMemo(() => data?.rows ?? [], [data])
  const right = rows.filter((r) => picked[r.id] === r.correct).length
  const answered = rows.filter((r) => picked[r.id] !== undefined).length
  const q = rows[i]

  const print = () => {
    toast('প্রিন্ট পাতায় "PDF হিসেবে সংরক্ষণ" বেছে নিলে ফাইল হবে।')
    window.setTimeout(() => window.print(), 300)
  }

  return (
    <div className="prep">
      <section className="hero hero-prep no-print">
        <div className="hero-date">পরীক্ষা প্রস্তুতি</div>
        <h1>খবর থেকে সাম্প্রতিক</h1>
        <p>BCS, ব্যাংক বা ভর্তি পরীক্ষার সাম্প্রতিক বিষয়: মিহা খেলার আগের প্রশ্নগুলো উত্তর ও ব্যাখ্যাসহ।</p>
        <div className="prep-month">
          <button type="button" className="btn ghost" onClick={() => data && setMonth(data.prev)} disabled={!data}>
            ← আগের মাস
          </button>
          <b>{data?.label ?? '…'}</b>
          {month ? (
            <button type="button" className="btn ghost" onClick={() => setMonth('')}>
              এই মাস
            </button>
          ) : (
            <span />
          )}
        </div>
      </section>

      {err ? <p className="muted">{err}</p> : null}
      {!data && !err ? (
        <div className="loading">
          <div className="spinner" />
        </div>
      ) : null}
      {data && rows.length === 0 ? (
        <div className="card empty">
          <div className="empty-icon">📚</div>
          <h2>এই মাসে এখনো প্রশ্ন জমেনি</h2>
          <p className="muted">প্রতিদিনের খেলা শেষ হলে পরদিন প্রশ্নগুলো এখানে আসে। আগের মাস দেখুন।</p>
        </div>
      ) : null}

      {data && rows.length > 0 ? (
        <>
          <div className="chips no-print">
            <button type="button" className="chip" aria-selected={mode === 'list'} onClick={() => setMode('list')}>
              📄 সব প্রশ্ন ({bn(rows.length)})
            </button>
            <button type="button" className="chip" aria-selected={mode === 'practice'} onClick={() => setMode('practice')}>
              ✍️ অনুশীলন
            </button>
            <button type="button" className="chip" onClick={print}>
              🖨️ প্রিন্ট / PDF
            </button>
          </div>

          {mode === 'practice' && q ? (
            <div className="card stage no-print">
              <div className="prep-top">
                <span>
                  প্রশ্ন {bn(i + 1)}/{bn(rows.length)}
                </span>
                <span>
                  সঠিক {bn(right)}/{bn(answered)}
                </span>
              </div>
              <p className="muted small">{bnDate(q.date)}</p>
              <h2 className="q-text small-q">{q.q}</h2>
              <div className="opts">
                {q.options.map((o, k) => {
                  const p = picked[q.id]
                  const st = p === undefined ? '' : k === q.correct ? 'right' : k === p ? 'wrong' : 'dim'
                  return (
                    <button key={k} type="button" className="opt" data-state={st} disabled={p !== undefined} onClick={() => setPicked({ ...picked, [q.id]: k })}>
                      <span className="opt-key">{['ক', 'খ', 'গ', 'ঘ'][k]}</span>
                      <span className="opt-text">{o}</span>
                    </button>
                  )
                })}
              </div>
              {picked[q.id] !== undefined ? (
                <div className="reveal" data-ok={picked[q.id] === q.correct ? '1' : '0'}>
                  {q.explain ? <p className="reveal-why">{q.explain}</p> : null}
                  {q.url ? (
                    <a className="reveal-link" href={q.url} target="_blank" rel="noopener">
                      <span>খবরটি পড়ুন</span>
                      <small>{q.title}</small>
                    </a>
                  ) : null}
                </div>
              ) : null}
              <div className="o-actions">
                <button type="button" className="btn ghost" onClick={() => setI(Math.max(0, i - 1))} disabled={i === 0}>
                  ← আগের
                </button>
                <button type="button" className="btn primary" onClick={() => setI(Math.min(rows.length - 1, i + 1))} disabled={i >= rows.length - 1}>
                  পরের →
                </button>
              </div>
              <p className="muted tiny">অনুশীলনে পয়েন্ট যোগ হয় না।</p>
            </div>
          ) : null}

          <div className={`card prep-sheet${mode === 'practice' ? ' print-only' : ''}`}>
            <h2 className="print-title">মিহা নিউজ · সাম্প্রতিক বিষয় · {data.label}</h2>
            <ol className="prep-list">
              {rows.map((r) => (
                <li key={r.id}>
                  <p className="pq">
                    {r.q} <small>({bnDate(r.date)})</small>
                  </p>
                  <p className="po">
                    {r.options.map((o, k) => (
                      <span key={k} data-ok={k === r.correct ? '1' : '0'}>
                        {['ক', 'খ', 'গ', 'ঘ'][k]}) {o}
                      </span>
                    ))}
                  </p>
                  {r.explain ? <p className="pe">{r.explain}</p> : null}
                </li>
              ))}
            </ol>
            <p className="muted tiny">উৎস: মিহা নিউজের প্রকাশিত খবর। সাম্প্রতিক তথ্য বদলাতে পারে; পরীক্ষার আগে সর্বশেষ খবর দেখে নিন।</p>
          </div>
        </>
      ) : null}
    </div>
  )
}
