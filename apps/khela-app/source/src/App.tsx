import { useCallback, useEffect, useRef, useState } from 'react'
import { Api, SITE_URL, type Game, type Me, type Today } from './api'
import Board from './screens/Board'
import Home from './screens/Home'
import Play from './screens/Play'
import Profile from './screens/Profile'

type View = { name: 'home' } | { name: 'play'; game: Game } | { name: 'board' } | { name: 'profile' }

export default function App() {
  const [today, setToday] = useState<Today | null>(null)
  const [me, setMe] = useState<Me | null>(null)
  const [districts, setDistricts] = useState<string[]>([])
  const [err, setErr] = useState('')
  const [view, setView] = useState<View>({ name: 'home' })
  const [toastMsg, setToastMsg] = useState('')
  const timer = useRef(0)

  const toast = useCallback((m: string) => {
    setToastMsg(m)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setToastMsg(''), 3200)
  }, [])

  const load = useCallback(() => {
    setErr('')
    return Promise.all([Api.today(), Api.me()])
      .then(([t, m]) => {
        setToday(t)
        setMe(m.me)
        setDistricts(m.districts)
      })
      .catch((e: Error) => setErr(e.message))
  }, [])

  useEffect(() => {
    load()
  }, [load])

  // phone back button closes the game instead of leaving the app
  const go = (v: View) => {
    if (v.name !== 'home') history.pushState({ v: v.name }, '')
    setView(v)
    window.scrollTo(0, 0)
  }
  useEffect(() => {
    const pop = () => setView({ name: 'home' })
    window.addEventListener('popstate', pop)
    return () => window.removeEventListener('popstate', pop)
  }, [])
  const back = () => {
    if (history.state?.v) history.back()
    else setView({ name: 'home' })
    load()
  }

  const gameChanged = (g: Game) => {
    setToday((t) => (t ? { ...t, games: t.games.map((x) => (x.key === g.key ? g : x)) } : t))
    refreshMe()
  }
  const refreshMe = () => {
    Api.me()
      .then((m) => setMe(m.me))
      .catch(() => undefined)
  }

  return (
    <div className="app">
      <div className="topbar">
        <a href={SITE_URL} className="brand" aria-label="মিহা নিউজ">
          <img src="./logo.svg" alt="মিহা নিউজ" />
        </a>
        <span className="brand-tag">খেলা</span>
        <button type="button" className="me-btn" onClick={() => go({ name: 'profile' })} aria-label="আমার খেলা">
          {me?.nick_set ? me.nick.slice(0, 1) : '👤'}
        </button>
      </div>

      <main>
        {err && !today ? (
          <div className="card empty">
            <div className="empty-icon">📡</div>
            <h2>খেলা লোড হয়নি</h2>
            <p className="muted">{err}</p>
            <button type="button" className="btn primary" onClick={load}>
              আবার চেষ্টা করুন
            </button>
          </div>
        ) : !today ? (
          <div className="loading">
            <div className="spinner" />
          </div>
        ) : view.name === 'play' ? (
          <Play game={view.game} onBack={back} onChanged={gameChanged} onBoard={() => go({ name: 'board' })} toast={toast} />
        ) : view.name === 'board' ? (
          <Board me={me} districts={districts} onBack={back} onProfile={() => go({ name: 'profile' })} />
        ) : view.name === 'profile' ? (
          <Profile me={me} districts={districts} onBack={back} onSaved={setMe} toast={toast} />
        ) : (
          <Home today={today} me={me} onPlay={(g) => go({ name: 'play', game: g })} onBoard={() => go({ name: 'board' })} onProfile={() => go({ name: 'profile' })} />
        )}
      </main>

      {toastMsg ? (
        <div className="toast" role="alert">
          {toastMsg}
        </div>
      ) : null}
    </div>
  )
}
