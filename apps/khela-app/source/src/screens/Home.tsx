import type { Game, Me, Today } from '../api'
import { bn, bnDate, GAME_COLOR, GAME_ICON } from '../util'

export default function Home({ today, me, onPlay, onBoard, onProfile, onGo }: { today: Today; me: Me | null; onPlay: (g: Game) => void; onBoard: () => void; onProfile: () => void; onGo: (n: 'area' | 'civic' | 'prep' | 'league') => void }) {
  const playable = today.games.filter((g) => g.items.length > 0)
  const doneCount = playable.filter((g) => g.items.every((i) => i.mine?.done)).length
  const todayPts = playable.reduce((s, g) => s + g.score, 0)

  return (
    <div className="home">
      <section className="hero">
        <div className="hero-date">{bnDate(today.date)}</div>
        <h1>আজকের খেলা</h1>
        <p>খবর পড়েছেন তো? ৫ মিনিটে যাচাই করে নিন।</p>
        <div className="stats">
          <button type="button" className="stat" onClick={onProfile}>
            <b>🔥 {bn(me?.streak ?? 0)}</b>
            <span>দিনের ধারা</span>
          </button>
          <div className="stat">
            <b>{bn(todayPts)}</b>
            <span>আজকের পয়েন্ট</span>
          </div>
          <button type="button" className="stat" onClick={onBoard}>
            <b>🏅</b>
            <span>সেরা তালিকা</span>
          </button>
        </div>
        {playable.length > 0 && (
          <div className="progress" aria-label={`${bn(doneCount)}/${bn(playable.length)} খেলা শেষ`}>
            <div style={{ width: `${(doneCount / playable.length) * 100}%` }} />
          </div>
        )}
      </section>

      {playable.length === 0 ? (
        <div className="card empty">
          <div className="empty-icon">🗞️</div>
          <h2>আজকের খেলা এখনো তৈরি হচ্ছে</h2>
          <p className="muted">সকালে নতুন খেলা আসে। একটু পরে আবার দেখুন।</p>
        </div>
      ) : (
        <div className="games">
          {playable.map((g) => {
            const done = g.items.filter((i) => i.mine?.done).length
            const finished = done === g.items.length
            return (
              <button key={g.key} type="button" className="game-card" style={{ ['--g' as string]: GAME_COLOR[g.key] }} onClick={() => onPlay(g)}>
                <span className="gc-icon">{GAME_ICON[g.key]}</span>
                <span className="gc-body">
                  <b>{g.name}</b>
                  <small>{g.tag}</small>
                </span>
                <span className="gc-state" data-done={finished ? '1' : '0'}>
                  {finished ? (
                    <>
                      ✓ {bn(g.score)}
                    </>
                  ) : done > 0 ? (
                    `${bn(done)}/${bn(g.items.length)}`
                  ) : (
                    'খেলুন'
                  )}
                </span>
              </button>
            )
          })}
        </div>
      )}

      <div className="more-grid">
        <button type="button" className="more-card" onClick={() => onGo('civic')}>
          <span>📣</span>
          <b>পাঠক সাংবাদিক</b>
          <small>এলাকার সমস্যা জানান</small>
        </button>
        <button type="button" className="more-card" onClick={() => onGo('civic')}>
          <span>🔍</span>
          <b>যাচাই কেন্দ্র</b>
          <small>সন্দেহের খবর পাঠান</small>
        </button>
        <button type="button" className="more-card" onClick={() => onGo('area')}>
          <span>📍</span>
          <b>আমার এলাকা</b>
          <small>{me?.district || 'জেলার খবর'}</small>
        </button>
        <button type="button" className="more-card" onClick={() => onGo('league')}>
          <span>🏆</span>
          <b>মাসিক লিগ</b>
          <small>সেরা দশ পাবেন সনদ</small>
        </button>
      </div>

      <p className="foot muted small">
        প্রশ্নগুলো মিহা নিউজের প্রকাশিত খবর থেকে নেওয়া এবং ডেস্ক যাচাই করে। কোনো ভুল চোখে পড়লে জানান।
      </p>
    </div>
  )
}
