import { useEffect, useRef, useState } from 'react'
import { Api, type AnswerResult, type Item } from '../api'
import { bn, vibrate } from '../util'
import RevealBox from './RevealBox'

/**
 * মানচিত্রে খবর — tap the division the story comes from.
 * The map is a simplified sketch of the eight divisions (shapes are approximate, for play).
 */
const SHAPES: Record<string, { d: string; x: number; y: number }> = {
  রংপুর: { d: 'M60 10 L140 5 L150 60 L120 85 L70 80 L50 45 Z', x: 100, y: 45 },
  রাজশাহী: { d: 'M20 95 L70 80 L120 85 L125 140 L80 160 L30 140 Z', x: 72, y: 120 },
  ময়মনসিংহ: { d: 'M150 60 L215 55 L215 110 L175 130 L130 115 L120 85 Z', x: 170, y: 92 },
  সিলেট: { d: 'M215 55 L290 60 L295 120 L250 140 L215 110 Z', x: 255, y: 95 },
  ঢাকা: { d: 'M125 140 L130 115 L175 130 L215 110 L210 175 L180 215 L130 205 L110 170 Z', x: 163, y: 165 },
  খুলনা: { d: 'M30 140 L80 160 L110 170 L130 205 L115 290 L60 300 L35 230 Z', x: 78, y: 225 },
  বরিশাল: { d: 'M130 205 L180 215 L185 250 L170 305 L115 290 Z', x: 150, y: 255 },
  চট্টগ্রাম: { d: 'M215 110 L250 140 L265 190 L285 260 L270 385 L235 330 L215 270 L185 250 L180 215 L210 175 Z', x: 238, y: 230 },
}

export default function MapGame({ item, onDone, onError }: { item: Item; onDone: (r: AnswerResult) => void; onError: (m: string) => void }) {
  const seconds = item.seconds ?? 15
  const options = item.options ?? []
  const already = item.mine?.done ? item.mine : null
  const [res, setRes] = useState<AnswerResult | null>(already ? { mine: already, run: { score: 0, correct: 0, total: 0, done: false }, reveal: item.reveal } : null)
  const [left, setLeft] = useState(seconds)
  const [picked, setPicked] = useState<number | null>(already?.pick ?? null)
  const sent = useRef(false)

  const send = (v: number | null) => {
    if (sent.current) return
    sent.current = true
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

  const correct = res?.reveal?.correct ?? null
  const parts = (item.q ?? '').split(/_{2,}/)

  return (
    <div className="m">
      {!res && (
        <div className="clock" aria-label={`${bn(Math.ceil(left))} সেকেন্ড বাকি`}>
          <div className="clock-bar" style={{ width: `${(left / seconds) * 100}%` }} data-low={left < 5 ? '1' : '0'} />
          <span className="clock-num">{bn(Math.ceil(left))}</span>
        </div>
      )}
      <h2 className="q-text small-q">
        {parts.map((p, i) => (
          <span key={i}>
            {p}
            {i < parts.length - 1 ? <span className="n-blank">{res?.reveal?.district ?? '?'}</span> : null}
          </span>
        ))}
      </h2>
      <p className="muted small m-help">খবরটি কোন বিভাগের? মানচিত্রে চাপুন।</p>
      <svg className="m-map" viewBox="0 0 310 395" role="group" aria-label="বাংলাদেশের বিভাগ">
        {options.map((name, i) => {
          const sh = SHAPES[name]
          if (!sh) return null
          let state = ''
          if (res) state = i === correct ? 'right' : i === picked ? 'wrong' : 'dim'
          else if (i === picked) state = 'picked'
          return (
            <g
              key={name}
              className="m-div"
              data-state={state}
              role="button"
              tabIndex={res ? -1 : 0}
              aria-label={name}
              onClick={() => !res && send(i)}
              onKeyDown={(e) => {
                if (!res && (e.key === 'Enter' || e.key === ' ')) send(i)
              }}
            >
              <path d={sh.d} />
              <text x={sh.x} y={sh.y} textAnchor="middle" dominantBaseline="middle">
                {name}
              </text>
            </g>
          )
        })}
      </svg>
      <p className="muted tiny">মানচিত্রটি আনুমানিক নকশা, সঠিক সীমানা নয়।</p>
      {res && (
        <RevealBox
          ok={res.mine.ok}
          points={res.mine.points}
          late={res.mine.pick === -1}
          reveal={res.reveal}
          extra={res.reveal?.division ? <div className="speaker"><span className="speaker-dot">📍</span><div><b>{res.reveal.district}</b><small>{res.reveal.division} বিভাগ</small></div></div> : null}
        />
      )}
    </div>
  )
}
