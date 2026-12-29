import { useEffect, useRef, useState } from 'react'
import { Api, type AnswerResult, type Item } from '../api'
import { bn, vibrate } from '../util'
import RevealBox from './RevealBox'

/** খবরের ধাঁধা, সত্য না গুজব?, কে বলেছে? — one question, a few choices, a clock. */
export default function Choice({ item, onDone, onError }: { item: Item; onDone: (r: AnswerResult) => void; onError: (m: string) => void }) {
  const seconds = item.seconds ?? 15
  const already = item.mine?.done ? item.mine : null
  const [res, setRes] = useState<AnswerResult | null>(already ? { mine: already, run: { score: 0, correct: 0, total: 0, done: false }, reveal: item.reveal } : null)
  const [left, setLeft] = useState(seconds)
  const [busy, setBusy] = useState(false)
  const [picked, setPicked] = useState<number | null>(already?.pick ?? null)
  const sent = useRef(false)

  const send = (v: number | null) => {
    if (sent.current) return
    sent.current = true
    setBusy(true)
    setPicked(v)
    Api.answer(item.id, v === null ? '' : v)
      .then((r) => {
        setRes(r)
        vibrate(r.mine.ok ? 30 : [40, 60, 40])
        onDone(r)
      })
      .catch((e: Error) => {
        sent.current = false
        setPicked(null)
        onError(e.message)
      })
      .finally(() => setBusy(false))
  }

  useEffect(() => {
    if (already) return
    Api.open(item.id).catch(() => undefined)
    const started = Date.now()
    const t = window.setInterval(() => {
      const l = Math.max(0, seconds - (Date.now() - started) / 1000)
      setLeft(l)
      if (l <= 0) {
        window.clearInterval(t)
        send(null)
      }
    }, 100)
    return () => window.clearInterval(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item.id])

  useEffect(() => {
    if (res) setLeft(0)
  }, [res])

  const correct = res?.reveal?.correct ?? null
  const isTruth = item.game === 'truth'
  const prompt = item.game === 'quiz' ? item.q : item.game === 'truth' ? item.claim : item.quote

  return (
    <div className="q">
      {!res && (
        <div className="clock" aria-label={`${bn(Math.ceil(left))} সেকেন্ড বাকি`}>
          <div className="clock-bar" style={{ width: `${(left / seconds) * 100}%` }} data-low={left < 5 ? '1' : '0'} />
          <span className="clock-num">{bn(Math.ceil(left))}</span>
        </div>
      )}

      {item.game === 'quote' ? (
        <blockquote className="q-quote">
          <span className="q-mark">“</span>
          {prompt}
          <span className="q-mark">”</span>
        </blockquote>
      ) : isTruth ? (
        <div className="q-claim">
          <div className="q-claim-label">দাবি{item.who ? ` · ${item.who}` : ''}</div>
          <p>{prompt}</p>
        </div>
      ) : (
        <h2 className="q-text">{prompt}</h2>
      )}

      <div className={isTruth ? 'opts opts-2' : 'opts'}>
        {(item.options ?? []).map((o, i) => {
          let state = ''
          if (res) {
            if (i === correct) state = 'right'
            else if (i === picked) state = 'wrong'
            else state = 'dim'
          } else if (i === picked) state = 'picked'
          return (
            <button
              key={i}
              type="button"
              className={`opt ${isTruth ? (i === 0 ? 'opt-true' : 'opt-false') : ''}`}
              data-state={state}
              disabled={!!res || busy}
              onClick={() => send(i)}
            >
              {!isTruth && <span className="opt-key">{['ক', 'খ', 'গ', 'ঘ'][i]}</span>}
              <span className="opt-text">{isTruth ? (i === 0 ? '✓ ' : '✗ ') + o : o}</span>
            </button>
          )
        })}
      </div>

      {res && (
        <RevealBox
          ok={res.mine.ok}
          points={res.mine.points}
          late={res.mine.pick === -1}
          reveal={res.reveal}
          extra={
            item.game === 'truth' && res.reveal?.verdict ? (
              <div className="verdict" data-true={correct === 0 ? '1' : '0'}>
                রায়: {res.reveal.verdict}
              </div>
            ) : item.game === 'quote' && res.reveal?.speaker ? (
              <div className="speaker">
                {res.reveal.photo ? <img src={res.reveal.photo} alt="" /> : <span className="speaker-dot">{res.reveal.speaker.slice(0, 1)}</span>}
                <div>
                  <b>{res.reveal.speaker}</b>
                  {res.reveal.role ? <small>{res.reveal.role}</small> : null}
                </div>
              </div>
            ) : null
          }
        />
      )}
    </div>
  )
}
