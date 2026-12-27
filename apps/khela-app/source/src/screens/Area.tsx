import { useEffect, useState } from 'react'
import { Api, type Area as AreaT, type Me } from '../api'
import { bn, bnNum } from '../util'
import { ProblemCard } from './Civic'

/** আমার এলাকা — one district: Meeha news from there, readers' problems, prices, the best players. */
export default function Area({ me, districts, onSaved, onReport, toast }: { me: Me | null; districts: string[]; onSaved: (m: Me) => void; onReport: () => void; toast: (m: string) => void }) {
  const [district, setDistrict] = useState(me?.district ?? '')
  const [data, setData] = useState<AreaT | null>(null)
  const [err, setErr] = useState('')

  useEffect(() => {
    if (!district) return
    let live = true
    setData(null)
    setErr('')
    Api.area(district)
      .then((d) => live && setData(d))
      .catch((e: Error) => live && setErr(e.message))
    return () => {
      live = false
    }
  }, [district])

  const pick = (d: string) => {
    setDistrict(d)
    if (d && !me?.district) {
      Api.saveMe({ district: d })
        .then((r) => onSaved(r.me))
        .catch(() => undefined)
    }
  }

  return (
    <div className="area">
      <section className="hero hero-area">
        <div className="hero-date">আমার এলাকা</div>
        <h1>{district || 'আপনার জেলা'}</h1>
        <p>নিজের জেলার খবর, সমস্যা আর সেরা খেলোয়াড় এক জায়গায়।</p>
        <label className="area-pick">
          <span className="sr">জেলা বাছুন</span>
          <select value={district} onChange={(e) => pick(e.target.value)}>
            <option value="">জেলা বাছুন</option>
            {districts.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </label>
      </section>

      {!district ? (
        <div className="card empty">
          <div className="empty-icon">📍</div>
          <h2>আপনার জেলা বেছে নিন</h2>
          <p className="muted">জেলা বাছলে সেখানকার খবর, পাঠকের জানানো সমস্যা আর জেলার সেরা খেলোয়াড় দেখাবে।</p>
        </div>
      ) : err ? (
        <div className="card">
          <p className="muted">{err}</p>
        </div>
      ) : !data ? (
        <div className="loading">
          <div className="spinner" />
        </div>
      ) : (
        <>
          {data.prices.length > 0 ? (
            <div className="card">
              <h3 className="sec-h">🛒 আজকের বাজারদর</h3>
              <div className="price-row">
                {data.prices.map((p) => (
                  <div key={p.name} className="price-pill">
                    <b>
                      {p.unit === '৳' ? '৳' : ''}
                      {bnNum(p.value)}
                      {p.unit && p.unit !== '৳' ? ` ${p.unit}` : ''}
                    </b>
                    <small>{p.name}</small>
                  </div>
                ))}
              </div>
              <p className="muted tiny">সারা দেশের গড় দর, মিহার দেশচিত্র থেকে।</p>
            </div>
          ) : null}

          <div className="card">
            <h3 className="sec-h">📰 {data.district}-এর খবর</h3>
            {data.news.length === 0 ? <p className="muted">গত দেড় মাসে এই জেলার কোনো খবর পাওয়া যায়নি।</p> : null}
            <div className="news-list">
              {data.news.map((n) => (
                <a key={n.url} className="news-row" href={n.url} target="_blank" rel="noopener" onClick={() => Api.event('read', 'all')}>
                  {n.img ? <img src={n.img} alt="" loading="lazy" /> : <span className="news-ph">📰</span>}
                  <span>
                    <b>{n.title}</b>
                    <small>
                      {n.cat ? `${n.cat} · ` : ''}
                      {n.ago}
                    </small>
                  </span>
                </a>
              ))}
            </div>
            <a className="btn ghost wide" href={data.site} target="_blank" rel="noopener">
              মিহা নিউজে আরও খুঁজুন
            </a>
          </div>

          <div className="card">
            <h3 className="sec-h">📣 পাঠকের জানানো সমস্যা</h3>
            {data.problems.length === 0 ? <p className="muted">এখনো কেউ কিছু জানাননি। আপনার এলাকার সমস্যা জানান, মিহা প্রতিনিধি খোঁজ নেবেন।</p> : null}
            {data.problems.map((p) => (
              <ProblemCard key={p.id} item={p} toast={toast} />
            ))}
            <button type="button" className="btn primary wide" onClick={onReport}>
              ➕ এলাকার সমস্যা জানান
            </button>
          </div>

          <div className="card list">
            <h3 className="sec-h">🏅 এই সপ্তাহে {data.district}-এর সেরা</h3>
            {data.top.length === 0 ? <p className="muted">এই জেলা থেকে এ সপ্তাহে কেউ খেলেননি। আপনি প্রথম হোন!</p> : null}
            {data.top.map((r) => (
              <div key={r.rank} className="row" data-me={r.me ? '1' : '0'}>
                <span className="rank">{r.rank <= 3 ? ['🥇', '🥈', '🥉'][r.rank - 1] : bn(r.rank)}</span>
                <span className="who">
                  <b>{r.nick}</b>
                </span>
                <span className="pts">{bn(r.score)}</span>
              </div>
            ))}
            <p className="muted tiny">এই জেলার {bn(data.players)} জন মিহা খেলা খেলেন।</p>
          </div>
        </>
      )}
    </div>
  )
}
