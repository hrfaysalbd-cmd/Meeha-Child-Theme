import { useEffect, useState } from 'react'
import { Api, type AnswerResult, type Item } from '../api'
import { bn, vibrate } from '../util'
import RevealBox from './RevealBox'

/** শব্দ জট — the headline lost a word; put the letters back in order. */
export default function Word({ item, onDone, onError }: { item: Item; onDone: (r: AnswerResult) => void; onError: (m: string) => void }) {
  const tiles = item.tiles ?? []
  const len = item.len ?? 0
  const tries = item.tries ?? 3
  const [mine, setMine] = useState(item.mine ?? null)
  const [reveal, setReveal] = useState(item.reveal)
  const [picked, setPicked] = useState<number[]>([]) // indexes into tiles
  const [msg, setMsg] = useState('')
  const [shake, setShake] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!item.mine?.done) Api.open(item.id).catch(() => undefined)
  }, [item.id, item.mine?.done])

  const done = !!mine?.done
  const used = mine?.guesses.length ?? 0
  const hints = (mine?.hints ?? []) as string[]

  const tap = (i: number) => {
    if (done || picked.includes(i) || picked.length >= len) return
    vibrate(8)
    setPicked([...picked, i])
    setMsg('')
  }
  const back = () => setPicked(picked.slice(0, -1))
  const clear = () => setPicked([])

  const submit = () => {
    if (picked.length !== len || busy) return
    setBusy(true)
    Api.answer(item.id, picked.map((i) => tiles[i]).join(''))
      .then((r) => {
        setMine(r.mine)
        if (r.reveal) setReveal(r.reveal)
        if (r.mine.done) {
          vibrate(r.mine.ok ? 30 : [40, 60, 40])
          onDone(r)
        } else {
          vibrate([40, 60, 40])
          setShake(true)
          window.setTimeout(() => setShake(false), 450)
          setMsg(r.msg || 'হয়নি, আবার চেষ্টা করুন।')
          setPicked([])
        }
      })
      .catch((e: Error) => onError(e.message))
      .finally(() => setBusy(false))
  }

  const slots = Array.from({ length: len }, (_, i) => {
    if (done && reveal?.word) return null
    const t = picked[i]
    return t === undefined ? (hints[i] ? { hint: hints[i] } : null) : { text: tiles[t] }
  })

  return (
    <div className="w">
      <div className="w-clue">
        {item.cat ? <span className="w-cat">{item.cat}</span> : null}
        <p>{(item.clue ?? '').split(/_{2,}/).map((part, i, arr) => (
          <span key={i}>
            {part}
            {i < arr.length - 1 ? <span className="w-gap">{'_'.repeat(Math.max(3, len))}</span> : null}
          </span>
        ))}</p>
      </div>

      {done && reveal?.word ? (
        <div className="w-answer" data-ok={mine?.ok ? '1' : '0'}>{reveal.word}</div>
      ) : (
        <div className={`w-slots${shake ? ' shake' : ''}`} style={{ ['--n' as string]: len }}>
          {slots.map((s, i) => (
            <div key={i} className="w-slot" data-filled={s && 'text' in s ? '1' : '0'}>
              {s ? ('text' in s ? s.text : <span className="w-hint">{s.hint}</span>) : ''}
            </div>
          ))}
        </div>
      )}

      {!done && (
        <>
          <div className="w-tries" aria-live="polite">
            {Array.from({ length: tries }, (_, i) => (
              <span key={i} className="dot" data-used={i < used ? '1' : '0'} />
            ))}
            <span>{bn(tries - used)} বার সুযোগ বাকি</span>
          </div>
          {msg ? <div className="w-msg">{msg}</div> : null}
          <div className="w-tiles">
            {tiles.map((t, i) => (
              <button key={i} type="button" className="tile" disabled={picked.includes(i) || busy} onClick={() => tap(i)}>
                {t}
              </button>
            ))}
          </div>
          <div className="w-actions">
            <button type="button" className="btn ghost" onClick={back} disabled={!picked.length || busy}>
              ⌫ মুছুন
            </button>
            <button type="button" className="btn ghost" onClick={clear} disabled={!picked.length || busy}>
              আবার সাজান
            </button>
            <button type="button" className="btn primary" onClick={submit} disabled={picked.length !== len || busy}>
              জমা দিন
            </button>
          </div>
        </>
      )}

      {done && mine && <RevealBox ok={mine.ok} points={mine.points} reveal={reveal} />}
    </div>
  )
}
