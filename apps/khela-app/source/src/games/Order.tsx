import { useEffect, useState } from 'react'
import { Api, type AnswerResult, type Item } from '../api'
import { bn, vibrate } from '../util'
import RevealBox from './RevealBox'

/** ঘটনার ক্রম — tap the stories in the order they happened (oldest first). */
export default function Order({ item, onDone, onError }: { item: Item; onDone: (r: AnswerResult) => void; onError: (m: string) => void }) {
  const cards = (item.cards ?? []) as string[]
  const [mine, setMine] = useState(item.mine ?? null)
  const [reveal, setReveal] = useState(item.reveal)
  const [seq, setSeq] = useState<number[]>([]) // card indexes, oldest first
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!item.mine?.done) Api.open(item.id).catch(() => undefined)
  }, [item.id, item.mine?.done])

  const done = !!mine?.done
  const tap = (i: number) => {
    if (done || busy) return
    vibrate(8)
    setSeq((s) => (s.includes(i) ? s.filter((x) => x !== i) : [...s, i]))
  }

  const submit = () => {
    if (seq.length !== cards.length || busy) return
    setBusy(true)
    Api.answer(item.id, seq)
      .then((r) => {
        setMine(r.mine)
        if (r.reveal) setReveal(r.reveal)
        vibrate(r.mine.ok ? 30 : [40, 60, 40])
        onDone(r)
      })
      .catch((e: Error) => onError(e.message))
      .finally(() => setBusy(false))
  }

  // after the answer: the true order, each place marked right or wrong
  const mySeq = done ? String(mine?.guesses[0] ?? '').split(',').map(Number) : seq
  const right = reveal?.order ?? []

  return (
    <div className="o">
      <h2 className="q-text small-q">{item.q}</h2>
      {!done ? (
        <>
          <p className="muted small o-help">সবচেয়ে পুরোনো খবরে প্রথমে চাপুন। ভুল হলে আবার চাপলে উঠে যাবে।</p>
          <div className="o-list">
            {cards.map((c, i) => {
              const n = seq.indexOf(i)
              return (
                <button key={i} type="button" className="o-card" data-on={n >= 0 ? '1' : '0'} onClick={() => tap(i)} disabled={busy}>
                  <span className="o-num">{n >= 0 ? bn(n + 1) : ''}</span>
                  <span className="o-text">{c}</span>
                </button>
              )
            })}
          </div>
          <div className="o-actions">
            <button type="button" className="btn ghost" onClick={() => setSeq([])} disabled={!seq.length || busy}>
              আবার সাজান
            </button>
            <button type="button" className="btn primary" onClick={submit} disabled={seq.length !== cards.length || busy}>
              জমা দিন
            </button>
          </div>
        </>
      ) : (
        <ol className="o-result">
          {(reveal?.cards ?? []).map((c, place) => {
            const ok = mySeq[place] === right[place]
            return (
              <li key={place} data-ok={ok ? '1' : '0'}>
                <span className="o-num">{bn(place + 1)}</span>
                <span className="o-text">
                  {c.url ? (
                    <a href={c.url} target="_blank" rel="noopener">
                      {c.title}
                    </a>
                  ) : (
                    c.title
                  )}
                  {c.when ? <small>{c.when}</small> : null}
                </span>
                <span className="o-mark">{ok ? '✓' : '✗'}</span>
              </li>
            )
          })}
        </ol>
      )}
      {done && mine && (
        <RevealBox
          ok={mine.ok}
          points={mine.points}
          reveal={reveal ? { ...reveal, url: '' } : undefined}
          extra={<div className="o-score">{bn(Number((mine.hints as unknown as number[])[0] ?? 0))}/{bn(cards.length)}টি ঠিক জায়গায়</div>}
        />
      )}
    </div>
  )
}
