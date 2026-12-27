import { useEffect, useState } from 'react'
import { Api, type Board as BoardT, type Me } from '../api'
import { bn, GAME_ICON } from '../util'

const TABS: { key: string; label: string }[] = [
  { key: '', label: 'আজ সব খেলা' },
  { key: 'quiz', label: `${GAME_ICON.quiz} ধাঁধা` },
  { key: 'truth', label: `${GAME_ICON.truth} সত্য/গুজব` },
  { key: 'quote', label: `${GAME_ICON.quote} কে বলেছে` },
  { key: 'word', label: `${GAME_ICON.word} শব্দ` },
  { key: 'number', label: `${GAME_ICON.number} সংখ্যা` },
  { key: 'order', label: `${GAME_ICON.order} ক্রম` },
  { key: 'map', label: `${GAME_ICON.map} মানচিত্র` },
  { key: 'price', label: `${GAME_ICON.price} দাম` },
  { key: 'editor', label: `${GAME_ICON.editor} সম্পাদক` },
  { key: 'story', label: `${GAME_ICON.story} মাঠ` },
  { key: 'week', label: '📅 এই সপ্তাহ' },
  { key: 'month', label: '🗓️ এই মাস' },
  { key: 'all', label: '⭐ সর্বকালের' },
]

export default function Board({ me, districts, onBack, onProfile, onLeague }: { me: Me | null; districts: string[]; onBack: () => void; onProfile: () => void; onLeague: () => void }) {
  const [tab, setTab] = useState('')
  const [district, setDistrict] = useState('')
  const [data, setData] = useState<BoardT | null>(null)
  const [err, setErr] = useState('')

  useEffect(() => {
    let live = true
    setData(null)
    setErr('')
    Api.board(tab === 'all' || tab === 'week' || tab === 'month' ? { scope: tab, district } : { game: tab, district })
      .then((d) => live && setData(d))
      .catch((e: Error) => live && setErr(e.message))
    return () => {
      live = false
    }
  }, [tab, district])

  return (
    <div className="board">
      <header className="play-top">
        <button type="button" className="icon-btn" onClick={onBack} aria-label="ফিরে যান">
          ←
        </button>
        <div className="play-title">🏅 সেরা তালিকা</div>
        <span />
      </header>

      <div className="chips" role="tablist">
        {TABS.map((t) => (
          <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} className="chip" onClick={() => setTab(t.key)}>
            {t.label}
          </button>
        ))}
      </div>

      <label className="district-pick">
        <span>জেলা</span>
        <select value={district} onChange={(e) => setDistrict(e.target.value)}>
          <option value="">সারা দেশ</option>
          {me?.district && <option value={me.district}>আমার জেলা ({me.district})</option>}
          {districts
            .filter((d) => d !== me?.district)
            .map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
        </select>
      </label>

      <div className="card list">
        {err ? <p className="muted">{err}</p> : null}
        {!data && !err ? <p className="muted">লোড হচ্ছে…</p> : null}
        {data && data.rows.length === 0 ? <p className="muted">এখনো কেউ খেলেনি। আপনি প্রথম হোন!</p> : null}
        {data?.rows.map((r) => (
          <div key={r.rank} className="row" data-me={r.me ? '1' : '0'}>
            <span className="rank">{r.rank <= 3 ? ['🥇', '🥈', '🥉'][r.rank - 1] : bn(r.rank)}</span>
            <span className="who">
              <b>{r.nick}</b>
              <small>
                {r.district || '—'}
                {r.streak > 1 ? ` · 🔥${bn(r.streak)}` : ''}
              </small>
            </span>
            <span className="pts">{bn(r.score)}</span>
          </div>
        ))}
        {data?.mine && !data.rows.some((r) => r.me) ? (
          <div className="row" data-me="1">
            <span className="rank">{bn(data.mine.rank)}</span>
            <span className="who">
              <b>আপনি</b>
            </span>
            <span className="pts">{bn(data.mine.score)}</span>
          </div>
        ) : null}
      </div>

      <button type="button" className="btn ghost wide" onClick={onLeague}>
        🏆 মাসিক লিগ ও সনদ
      </button>

      {me && !me.nick_set ? (
        <button type="button" className="btn ghost wide" onClick={onProfile}>
          ✏️ তালিকায় আপনার নাম ও জেলা দিন
        </button>
      ) : null}
    </div>
  )
}
