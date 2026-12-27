import { useEffect, useState } from 'react'
import { Api, type AnswerResult, type Item } from '../api'
import { bn, vibrate } from '../util'
import RevealBox from './RevealBox'

type Card = { t: string; c: string }

/** সম্পাদকের চেয়ার — pick the stories for the top of the front page. */
export default function Editor({ item, onDone, onError }: { item: Item; onDone: (r: AnswerResult) => void; onError: (m: string) => void }) {
  const cards = (item.cards ?? []) as Card[]
  const need = item.pick ?? 3
  const [mine, setMine] = useState(item.mine ?? null)
  const [reveal, setReveal] = useState(item.reveal)
  const [sel, setSel] = useState<number[]>([])
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!item.mine?.done) Api.open(item.id).catch(() => undefined)
  }, [item.id, item.mine?.done])

  const done = !!mine?.done
  const tap = (i: number) => {
    if (done || busy) return
    vibrate(8)
    setSel((s) => (s.includes(i) ? s.filter((x) => x !== i) : s.length >= need ? s : [...s, i]))
  }
  const submit = () => {
    if (sel.length !== need || busy) return
    setBusy(true)
    Api.answer(item.id, sel)
      .then((r) => {
        setMine(r.mine)
        if (r.reveal) setReveal(r.reveal)
        vibrate(r.mine.ok ? 30 : [40, 60, 40])
        onDone(r)
      })
      .catch((e: Error) => onError(e.message))
      .finally(() => setBusy(false))
  }

  const my = done ? String(mine?.guesses[0] ?? '').split(',').map(Number) : sel
  const picks = reveal?.picks ?? []
  const crowd = reveal?.crowd
  const info = reveal?.cards ?? []
  const label = reveal?.source === 'views' ? 'পাঠকের পছন্দ (গতকাল সবচেয়ে বেশি পড়া)' : 'মিহা সম্পাদকের বাছাই'
  const matched = my.filter((i) => picks.includes(i)).length

  return (
    <div className="ed">
      {item.when ? <div className="ed-when">🗞️ {item.when}</div> : null}
      <h2 className="q-text small-q">{item.q}</h2>
      {!done ? (
        <p className="muted small o-help">
          {bn(need)}টি বেছে নিন · বাছা হয়েছে {bn(sel.length)}/{bn(need)}
        </p>
      ) : null}
      <div className="ed-list">
        {cards.map((c, i) => {
          const on = my.includes(i)
          const isPick = picks.includes(i)
          const st = !done ? (on ? 'on' : '') : isPick && on ? 'hit' : isPick ? 'pick' : on ? 'miss' : ''
          const link = info[i]?.url
          return (
            <button key={i} type="button" className="ed-card" data-st={st} onClick={() => tap(i)} disabled={busy || (done && !link)} aria-pressed={on}>
              <span className="ed-top">
                {c.c ? <span className="ed-cat">{c.c}</span> : <span />}
                <span className="ed-mark">{!done ? (on ? '✓' : '') : isPick ? '★' : ''}</span>
              </span>
              <span className="ed-title">{c.t}</span>
              {done && crowd && crowd.n > 0 ? (
                <span className="ed-crowd" aria-label={`${bn(crowd.pct[i] ?? 0)}% পাঠক বেছেছেন`}>
                  <i style={{ width: `${crowd.pct[i] ?? 0}%` }} />
                  <small>{bn(crowd.pct[i] ?? 0)}% পাঠক</small>
                </span>
              ) : null}
              {done && link ? (
                <a className="ed-read" href={link} target="_blank" rel="noopener" onClick={(e) => { e.stopPropagation(); Api.event('read', 'editor') }}>
                  পড়ুন →
                </a>
              ) : null}
            </button>
          )
        })}
      </div>
      {!done ? (
        <div className="o-actions">
          <button type="button" className="btn ghost" onClick={() => setSel([])} disabled={!sel.length || busy}>
            আবার বাছুন
          </button>
          <button type="button" className="btn primary" onClick={submit} disabled={sel.length !== need || busy}>
            প্রথম পাতা ঠিক করুন
          </button>
        </div>
      ) : null}
      {done && mine && (
        <RevealBox
          ok={mine.ok}
          points={mine.points}
          reveal={reveal ? { ...reveal, url: '', explain: reveal.why || reveal.explain } : undefined}
          extra={
            <div className="o-score">
              ★ = {label} · মিলেছে {bn(matched)}/{bn(need)}
              {crowd && crowd.n > 0 ? <small> · {bn(crowd.n)} জন খেলেছেন</small> : null}
            </div>
          }
        />
      )}
    </div>
  )
}
