import { useEffect, useState } from 'react'
import { Api, type AnswerResult, type Item } from '../api'
import { bn, vibrate } from '../util'

/** মাঠের সাংবাদিক — a short reporting story; each choice leads on, the end shows what each choice meant. */
export default function Story({ item, onDone, onError }: { item: Item; onDone: (r: AnswerResult) => void; onError: (m: string) => void }) {
  const nodes = item.nodes ?? {}
  const [mine, setMine] = useState(item.mine ?? null)
  const [reveal, setReveal] = useState(item.reveal)
  const [path, setPath] = useState<number[]>([])
  const [at, setAt] = useState(item.start ?? 'a')
  const [told, setTold] = useState<{ q: string; pick: string }[]>([])
  const [busy, setBusy] = useState(false)
  const [started, setStarted] = useState(!!item.mine?.done)

  useEffect(() => {
    if (!item.mine?.done) Api.open(item.id).catch(() => undefined)
  }, [item.id, item.mine?.done])

  const done = !!mine?.done
  const node = nodes[at]

  const finish = (p: number[]) => {
    setBusy(true)
    Api.answer(item.id, p)
      .then((r) => {
        setMine(r.mine)
        if (r.reveal) setReveal(r.reveal)
        vibrate(r.mine.ok ? 30 : [40, 60, 40])
        onDone(r)
      })
      .catch((e: Error) => onError(e.message))
      .finally(() => setBusy(false))
  }

  const choose = (i: number) => {
    if (!node?.choices || busy) return
    vibrate(10)
    const c = node.choices[i]
    const p = [...path, i]
    setPath(p)
    setTold((t) => [...t, { q: node.text ?? '', pick: c.t }])
    setAt(c.to)
    if (nodes[c.to]?.end) finish(p)
  }

  const walk = reveal?.story

  return (
    <div className="st">
      <div className="st-head">
        <h2 className="st-title">{item.title}</h2>
        <p className="st-role">{item.role}</p>
      </div>
      {!started ? (
        <>
          <p className="st-intro">{item.intro}</p>
          <button type="button" className="btn primary big" onClick={() => setStarted(true)}>
            কাজ শুরু করুন
          </button>
        </>
      ) : !done ? (
        <>
          <p className="st-intro small-intro">{item.intro}</p>
          {told.map((t, i) => (
            <div key={i} className="st-past">
              <p>{t.q}</p>
              <b>➜ {t.pick}</b>
            </div>
          ))}
          {node && !node.end ? (
            <div className="st-now">
              <div className="st-step">ধাপ {bn(path.length + 1)}</div>
              <p className="st-q">{node.text}</p>
              <div className="st-choices">
                {(node.choices ?? []).map((c, i) => (
                  <button key={i} type="button" className="st-choice" onClick={() => choose(i)} disabled={busy}>
                    <span className="st-letter">{['ক', 'খ', 'গ', 'ঘ'][i]}</span>
                    <span>{c.t}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <p className="muted">ফলাফল আসছে…</p>
          )}
        </>
      ) : walk ? (
        <div className="st-end" data-ok={mine?.ok ? '1' : '0'}>
          <div className="st-grade">
            <b>{walk.grade}</b>
            <span>
              {bn(walk.pts)}/{bn(walk.max)}
            </span>
          </div>
          <p className="st-ending">{walk.text}</p>
          <h3 className="st-h">আপনার সিদ্ধান্তগুলো</h3>
          <ol className="st-steps">
            {walk.steps.map((s, i) => (
              <li key={i} data-best={s.pts >= s.best ? '1' : s.pts > 0 ? '2' : '0'}>
                <p className="st-sq">{s.q}</p>
                <p className="st-sp">
                  ➜ {s.pick} <b>+{bn(s.pts)}</b>
                </p>
                <p className="st-note">{s.note}</p>
              </li>
            ))}
          </ol>
          {reveal?.explain ? <p className="muted small">{reveal.explain}</p> : null}
        </div>
      ) : (
        <p className="muted">গল্পটি শেষ হয়েছে।</p>
      )}
    </div>
  )
}
