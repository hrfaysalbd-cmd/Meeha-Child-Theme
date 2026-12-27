import { useEffect, useRef, useState } from 'react'
import { Api, type AnswerResult, type Item, type NumberHint } from '../api'
import { bn, bnNum, enDigits, vibrate } from '../util'
import RevealBox from './RevealBox'

const NEAR: Record<NumberHint['near'], { label: string; icon: string }> = {
  cold: { label: 'অনেক দূরে', icon: '🧊' },
  warm: { label: 'কাছাকাছি', icon: '🌤️' },
  hot: { label: 'খুব কাছে!', icon: '🔥' },
  ok: { label: 'ঠিক!', icon: '🎯' },
}

/** সংখ্যার খোঁজ — guess the number in the news; we say higher or lower. */
export default function NumberGame({ item, onDone, onError }: { item: Item; onDone: (r: AnswerResult) => void; onError: (m: string) => void }) {
  const tries = item.tries ?? 6
  const [mine, setMine] = useState(item.mine ?? null)
  const [reveal, setReveal] = useState(item.reveal)
  const [val, setVal] = useState('')
  const [busy, setBusy] = useState(false)
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!item.mine?.done) Api.open(item.id).catch(() => undefined)
  }, [item.id, item.mine?.done])

  const hints = (mine?.hints ?? []) as NumberHint[]
  const done = !!mine?.done
  const used = hints.length

  // the range still possible, from the hints so far
  let lo = item.lo ?? 0
  let hi = item.hi ?? 0
  for (const h of hints) {
    if (h.dir === 'up') lo = Math.max(lo, h.g)
    if (h.dir === 'down') hi = Math.min(hi, h.g)
  }

  const submit = (e?: React.FormEvent) => {
    e?.preventDefault()
    const s = enDigits(val).replace(/[,\s]/g, '')
    if (!s || isNaN(Number(s)) || busy) return
    setBusy(true)
    Api.answer(item.id, s)
      .then((r) => {
        setMine(r.mine)
        if (r.reveal) setReveal(r.reveal)
        const last = (r.mine.hints as NumberHint[]).at(-1)
        vibrate(last?.near === 'ok' ? 30 : last?.near === 'hot' ? [20, 30, 20] : 15)
        setVal('')
        if (r.mine.done) onDone(r)
        else input.current?.focus()
      })
      .catch((err: Error) => onError(err.message))
      .finally(() => setBusy(false))
  }

  const parts = (item.q ?? '').split(/_{2,}/)

  return (
    <div className="n">
      <h2 className="q-text">
        {parts.map((p, i) => (
          <span key={i}>
            {p}
            {i < parts.length - 1 ? <span className="n-blank">{done && reveal?.value !== undefined ? bnNum(reveal.value) : '?'}</span> : null}
          </span>
        ))}
      </h2>

      {!done && (
        <div className="n-range" aria-label="সম্ভাব্য সীমা">
          <span>{bnNum(lo)}</span>
          <div className="n-range-bar">
            <div
              className="n-range-fill"
              style={{
                left: `${((lo - (item.lo ?? 0)) / Math.max(1, (item.hi ?? 1) - (item.lo ?? 0))) * 100}%`,
                right: `${(((item.hi ?? 0) - hi) / Math.max(1, (item.hi ?? 1) - (item.lo ?? 0))) * 100}%`,
              }}
            />
          </div>
          <span>{bnNum(hi)}</span>
        </div>
      )}

      {hints.length > 0 && (
        <ol className="n-hist">
          {hints.map((h, i) => (
            <li key={i} data-near={h.near}>
              <span className="n-g">{bnNum(h.g)}</span>
              <span className="n-dir">{h.dir === 'up' ? '⬆ আরও বেশি' : h.dir === 'down' ? '⬇ আরও কম' : '✓'}</span>
              <span className="n-near">
                {NEAR[h.near].icon} {NEAR[h.near].label}
              </span>
            </li>
          ))}
        </ol>
      )}

      {!done && (
        <form className="n-form" onSubmit={submit}>
          <input
            ref={input}
            className="n-input"
            inputMode="decimal"
            autoComplete="off"
            placeholder="আন্দাজ"
            value={val}
            onChange={(e) => setVal(e.target.value)}
            aria-label="আন্দাজের সংখ্যা"
          />
          {item.unit ? <span className="n-unit">{item.unit}</span> : null}
          <button type="submit" className="btn primary" disabled={busy || !val.trim()}>
            বলুন
          </button>
          <div className="n-left">{bn(tries - used)} বার সুযোগ বাকি</div>
        </form>
      )}

      {done && mine && (
        <RevealBox
          ok={mine.ok}
          points={mine.points}
          reveal={reveal}
          extra={
            !mine.ok && reveal?.value !== undefined ? (
              <div className="n-truth">
                সঠিক সংখ্যা: <b>{bnNum(reveal.value)}</b> {item.unit}
              </div>
            ) : null
          }
        />
      )}
    </div>
  )
}
