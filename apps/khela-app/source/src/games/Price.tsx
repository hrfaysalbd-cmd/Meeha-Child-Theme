import { useEffect, useState } from 'react'
import { Api, type AnswerResult, type Item, type NumberHint } from '../api'
import { bnNum, vibrate } from '../util'
import RevealBox from './RevealBox'

/** দাম আন্দাজ — one guess on a slider; the closer, the more points. */
export default function Price({ item, onDone, onError }: { item: Item; onDone: (r: AnswerResult) => void; onError: (m: string) => void }) {
  const lo = item.lo ?? 0
  const hi = item.hi ?? 100
  const step = item.step || 1
  const [mine, setMine] = useState(item.mine ?? null)
  const [reveal, setReveal] = useState(item.reveal)
  const [val, setVal] = useState(() => Math.round((lo + (hi - lo) / 2) / step) * step)
  const [touched, setTouched] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!item.mine?.done) Api.open(item.id).catch(() => undefined)
  }, [item.id, item.mine?.done])

  const done = !!mine?.done
  const nudge = (d: number) => {
    setTouched(true)
    setVal((v) => Math.min(hi, Math.max(lo, Math.round((v + d) / step) * step)))
  }

  const submit = () => {
    if (busy) return
    setBusy(true)
    Api.answer(item.id, String(val))
      .then((r) => {
        setMine(r.mine)
        if (r.reveal) setReveal(r.reveal)
        vibrate(r.mine.ok ? 30 : 15)
        onDone(r)
      })
      .catch((e: Error) => onError(e.message))
      .finally(() => setBusy(false))
  }

  const parts = (item.q ?? '').split(/_{2,}/)
  const guess = done ? Number(mine?.guesses[0] ?? val) : val
  const truth = reveal?.value
  const pos = (v: number) => `${Math.min(100, Math.max(0, ((v - lo) / Math.max(1, hi - lo)) * 100))}%`
  const near = done ? ((mine?.hints?.[0] as NumberHint | undefined)?.near ?? 'cold') : null
  const nearLabel: Record<string, string> = { ok: '🎯 একদম ঠিক!', hot: '🔥 খুব কাছে', warm: '🌤️ কাছাকাছি', cold: '🧊 অনেক দূরে' }

  return (
    <div className="p">
      <h2 className="q-text small-q">
        {parts.map((p, i) => (
          <span key={i}>
            {p}
            {i < parts.length - 1 ? <span className="n-blank">{done && truth !== undefined ? bnNum(truth) : '?'}</span> : null}
          </span>
        ))}
      </h2>
      {item.when ? <p className="muted small p-when">{item.when}</p> : null}

      <div className="p-value" aria-live="polite">
        <b>{bnNum(guess)}</b> <span>{item.unit}</span>
      </div>

      {!done ? (
        <>
          <div className="p-slider">
            <button type="button" className="icon-btn" onClick={() => nudge(-step)} aria-label="কমান">
              −
            </button>
            <input
              type="range"
              min={lo}
              max={hi}
              step={step}
              value={val}
              onChange={(e) => {
                setTouched(true)
                setVal(Number(e.target.value))
              }}
              aria-label="দাম"
            />
            <button type="button" className="icon-btn" onClick={() => nudge(step)} aria-label="বাড়ান">
              +
            </button>
          </div>
          <div className="p-ends">
            <span>{bnNum(lo)}</span>
            <span>{bnNum(hi)}</span>
          </div>
          <button type="button" className="btn primary big" onClick={submit} disabled={busy || !touched}>
            {touched ? 'এই দাম বলছি' : 'স্লাইডার টেনে দাম বাছুন'}
          </button>
        </>
      ) : (
        <div className="p-bar">
          <div className="p-track" />
          {truth !== undefined && (
            <span className="p-pin truth" style={{ left: pos(truth) }}>
              <i />
              <small>সঠিক {bnNum(truth)}</small>
            </span>
          )}
          <span className="p-pin mine" style={{ left: pos(guess) }}>
            <i />
            <small>আপনি {bnNum(guess)}</small>
          </span>
        </div>
      )}

      {done && mine && (
        <RevealBox
          ok={mine.ok}
          points={mine.points}
          reveal={reveal}
          extra={
            <div className="p-near">
              {nearLabel[near ?? 'cold']}
              {reveal?.source ? <small> · তথ্য: {reveal.source}</small> : null}
            </div>
          }
        />
      )}
    </div>
  )
}
