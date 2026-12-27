import { useCallback, useEffect, useRef, useState } from 'react'
import { Api, SITE_URL, type Game, type Me, type Today } from './api'
import Area from './screens/Area'
import Board from './screens/Board'
import Civic, { type CivicTab } from './screens/Civic'
import Home from './screens/Home'
import League, { CertCheck } from './screens/League'
import Play from './screens/Play'
import Prep from './screens/Prep'
import Profile from './screens/Profile'
import { enDigits } from './util'

type View =
  | { name: 'home' }
  | { name: 'play'; game: Game }
  | { name: 'board' }
  | { name: 'profile' }
  | { name: 'area' }
  | { name: 'civic'; tab?: CivicTab; form?: boolean }
  | { name: 'prep' }
  | { name: 'league' }

const NAV: { name: 'home' | 'area' | 'civic' | 'prep' | 'league'; icon: string; label: string }[] = [
  { name: 'home', icon: '🎮', label: 'খেলা' },
  { name: 'area', icon: '📍', label: 'এলাকা' },
  { name: 'civic', icon: '📣', label: 'অংশ নিন' },
  { name: 'prep', icon: '📚', label: 'প্রস্তুতি' },
  { name: 'league', icon: '🏆', label: 'লিগ' },
]

function certParam(): string {
  try {
    return enDigits(new URLSearchParams(location.search).get('cert') ?? '')
  } catch {
    return ''
  }
}

export default function App() {
  const [today, setToday] = useState<Today | null>(null)
  const [me, setMe] = useState<Me | null>(null)
  const [districts, setDistricts] = useState<string[]>([])
  const [err, setErr] = useState('')
  const [view, setView] = useState<View>({ name: 'home' })
  const [toastMsg, setToastMsg] = useState('')
  const [cert, setCert] = useState(certParam())
  const timer = useRef(0)

  const toast = useCallback((m: string) => {
    setToastMsg(m)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setToastMsg(''), 3600)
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

  // phone back button closes the screen instead of leaving the app
  const go = (v: View) => {
    if (v.name !== 'home') history.pushState({ v: v.name }, '')
    setView(v)
    window.scrollTo(0, 0)
  }
  // bottom menu: switch without piling up history
  const tab = (v: View) => {
    if (v.name === 'home') {
      if (history.state?.v) history.back()
      setView(v)
    } else if (history.state?.v) {
      history.replaceState({ v: v.name }, '')
      setView(v)
    } else {
      go(v)
    }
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

  const closeCert = () => {
    setCert('')
    try {
      history.replaceState(null, '', location.pathname)
    } catch {
      /* empty */
    }
  }

  const showNav = view.name !== 'play' && !cert

  return (
    <div className="app" data-nav={showNav ? '1' : '0'}>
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
        {cert ? (
          <CertCheck value={cert} onClose={closeCert} />
        ) : err && !today ? (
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
          <Board me={me} districts={districts} onBack={back} onProfile={() => go({ name: 'profile' })} onLeague={() => tab({ name: 'league' })} />
        ) : view.name === 'profile' ? (
          <Profile me={me} districts={districts} onBack={back} onSaved={setMe} toast={toast} />
        ) : view.name === 'area' ? (
          <Area me={me} districts={districts} onSaved={setMe} onReport={() => tab({ name: 'civic', tab: 'problem', form: true })} toast={toast} />
        ) : view.name === 'civic' ? (
          <Civic key={`${view.tab ?? ''}${view.form ? 'f' : ''}`} me={me} districts={districts} start={view.tab} startForm={view.form} toast={toast} />
        ) : view.name === 'prep' ? (
          <Prep toast={toast} />
        ) : view.name === 'league' ? (
          <League me={me} onProfile={() => go({ name: 'profile' })} toast={toast} />
        ) : (
          <Home today={today} me={me} onPlay={(g) => go({ name: 'play', game: g })} onBoard={() => go({ name: 'board' })} onProfile={() => go({ name: 'profile' })} onGo={(n) => tab(n === 'civic' ? { name: 'civic' } : { name: n })} />
        )}
      </main>

      {showNav ? (
        <nav className="bottom-nav no-print" aria-label="মেনু">
          {NAV.map((n) => (
            <button key={n.name} type="button" aria-current={view.name === n.name || (n.name === 'home' && (view.name === 'board' || view.name === 'profile')) ? 'page' : undefined} onClick={() => tab(n.name === 'civic' ? { name: 'civic' } : { name: n.name } as View)}>
              <span aria-hidden="true">{n.icon}</span>
              <small>{n.label}</small>
            </button>
          ))}
        </nav>
      ) : null}

      {toastMsg ? (
        <div className="toast" role="alert">
          {toastMsg}
        </div>
      ) : null}
    </div>
  )
}
