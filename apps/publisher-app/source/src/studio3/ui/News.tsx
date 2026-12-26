/** r67 — "খবর থেকে": the graphs, lines and pictures of a news already written, brought into the video. */
import { useState } from 'react'
import { addInfo, photoStory, readNews, type NewsParts } from '../actions'
import type { Studio } from '../store'
import { bn, Ic, Pick, Txt } from './bits'
import { TEMPLATES } from './things'
import { tr } from '../i18n'

export function NewsPane({ s, onDone }: { s: Studio; onDone: () => void }) {
  const [link, setLink] = useState('')
  const [news, setNews] = useState<NewsParts | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [pics, setPics] = useState<Set<number>>(new Set())
  const [lines, setLines] = useState<string[]>([])
  const [look, setLook] = useState('human')
  const read = async () => {
    setBusy(true)
    setErr('')
    try {
      const r = await readNews(link)
      setNews(r)
      setPics(new Set(r.photos.slice(0, 8).map((_, i) => i)))
      setLines(r.lines.slice(0, Math.min(6, Math.max(3, r.photos.length))))
    } catch (e) {
      setNews(null)
      setErr(e instanceof Error && e.message ? e.message : tr('খবরটি আনা যায়নি।'))
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <p className="hint">{tr('মিহার কোনো খবরের লিংক দিন। তার চার্ট, টাইমলাইন, টেবিল ও ছবি এখানে চলে আসবে।')}</p>
      <form
        className="ask"
        onSubmit={(e) => {
          e.preventDefault()
          if (link.trim()) void read()
        }}
      >
        <Txt label={tr('খবরের লিংক বা আইডি')} value={link} placeholder="https://meeha.news/…" onChange={setLink} />
        <button type="submit" className="btn pri full" disabled={busy || !link.trim()} data-testid="news-read">
          {busy ? tr('আনা হচ্ছে…') : tr('খবর আনুন')}
        </button>
      </form>
      {err && <p className="hint err">{err}</p>}
      {news && (
        <>
          <h3 className="got">{news.title}</h3>
          <section>
            <h3>{tr('ইনফোগ্রাফিক')}</h3>
            {!news.infos.length && <p className="hint">{tr('এই খবরে চার্ট, টাইমলাইন বা টেবিল নেই।')}</p>}
            <div className="rows">
              {news.infos.map((x, i) => (
                <div className="row" key={i}>
                  <div>
                    <b>{x.title || x.name}</b>
                    <small>{x.name}: {x.rows.split('\n').slice(0, 2).join(', ')}</small>
                  </div>
                  <button type="button" className="btn sm" data-testid="news-info" onClick={() => (addInfo(s, x), onDone())}>{tr('বসান')}</button>
                </div>
              ))}
            </div>
          </section>
          <section className="story">
            <h3>{tr('ফটো স্টোরি বানান')}</h3>
            {news.photos.length ? (
              <>
                <p className="hint">{tr('ছবি বাছুন, লেখাগুলো ঠিক করে নিন। ছবি ধীরে নড়বে, একে একে লেখা আসবে।')}</p>
                <div className="picks">
                  {news.photos.map((x, i) => (
                    <button
                      key={i}
                      type="button"
                      aria-pressed={pics.has(i)}
                      aria-label={tr('ছবি {0}', bn(i + 1))}
                      className={pics.has(i) ? 'on' : ''}
                      onClick={() => {
                        const n = new Set(pics)
                        if (!n.delete(i)) n.add(i)
                        setPics(n)
                      }}
                    >
                      <img src={x.url} alt="" loading="lazy" />
                      {pics.has(i) && <Ic n="check" s={14} />}
                    </button>
                  ))}
                </div>
                <Txt label={tr('পর্দার লেখা, প্রতি লাইনে একটি')} rows={8} value={lines.join('\n')} onChange={(v) => setLines(v.split('\n'))} hint={tr('লেখাগুলো খবর থেকেই নেওয়া। ছোট করলে পড়তে সুবিধা হয়।')} />
                <Pick label={tr('সাজ')} value={look} options={[{ id: 'none', name: tr('কোনো ফ্রেম নয়') }, ...TEMPLATES]} onChange={setLook} />
                <button
                  type="button"
                  className="btn pri full"
                  disabled={!pics.size || busy}
                  data-testid="news-story"
                  onClick={() => {
                    setBusy(true)
                    const list = lines.map((x) => x.trim()).filter(Boolean)
                    void s
                      .work(tr('খবরের ছবি আনা হচ্ছে'), (at, signal) => photoStory(s, news, news.photos.filter((_, i) => pics.has(i)), list, look, at, signal).then(onDone))
                      .finally(() => setBusy(false))
                  }}
                >{tr('{0}টি ছবি দিয়ে বানান', bn(pics.size))}</button>
              </>
            ) : (
              <p className="hint">{tr('এই খবরে ছবি নেই।')}</p>
            )}
          </section>
        </>
      )}
    </>
  )
}
