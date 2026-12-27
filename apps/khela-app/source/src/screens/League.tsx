import { useEffect, useState } from 'react'
import { Api, type League as LeagueT, type Me } from '../api'
import { bn } from '../util'

const APP_URL = typeof location !== 'undefined' ? location.origin + location.pathname : 'https://khela.meeha.news/'

/** The certificate as a picture (1600×1131, A4 landscape) — drawn here, checked by its code on the server. */
async function certImage(l: LeagueT): Promise<Blob | null> {
  const m = l.mine
  if (!m?.cert) return null
  const c = document.createElement('canvas')
  c.width = 1600
  c.height = 1131
  const x = c.getContext('2d')
  if (!x) return null
  try {
    await document.fonts.ready
  } catch {
    /* empty */
  }
  const sans = '"Meeha Sans", "Noto Sans Bengali", sans-serif'
  const serif = '"Meeha Serif", "Noto Serif Bengali", serif'
  x.fillStyle = '#FFFDF7'
  x.fillRect(0, 0, 1600, 1131)
  // border
  x.strokeStyle = '#025AB2'
  x.lineWidth = 18
  x.strokeRect(40, 40, 1520, 1051)
  x.strokeStyle = '#C9A227'
  x.lineWidth = 4
  x.strokeRect(74, 74, 1452, 983)
  // logo
  const logo = new Image()
  logo.src = './logo.svg'
  await new Promise((res) => {
    logo.onload = res
    logo.onerror = res
  })
  if (logo.naturalWidth) {
    const h = 74
    const w = (logo.naturalWidth / logo.naturalHeight) * h
    x.drawImage(logo, 800 - w / 2, 120, w, h)
  }
  x.textAlign = 'center'
  x.fillStyle = '#5B6B80'
  x.font = `600 34px ${sans}`
  x.fillText('মিহা খেলা · মাসিক লিগ', 800, 250)
  x.fillStyle = '#142030'
  x.font = `700 86px ${serif}`
  x.fillText('সম্মাননা সনদ', 800, 360)
  x.font = `400 34px ${sans}`
  x.fillStyle = '#5B6B80'
  x.fillText('এই সনদ দেওয়া হলো', 800, 440)
  x.fillStyle = '#025AB2'
  x.font = `700 82px ${serif}`
  x.fillText(m.nick, 800, 540)
  x.fillStyle = '#142030'
  x.font = `400 38px ${sans}`
  x.fillText(`${m.district ? `${m.district} · ` : ''}${l.label} মাসে খবরের খেলায়`, 800, 620)
  x.fillStyle = '#CC2A1F'
  x.font = `700 56px ${sans}`
  x.fillText(m.cert.title, 800, 710)
  x.fillStyle = '#142030'
  x.font = `400 34px ${sans}`
  x.fillText(`${bn(m.score)} পয়েন্ট · ${bn(m.days)} দিন খেলেছেন`, 800, 780)
  if (l.sponsor) {
    x.fillStyle = '#5B6B80'
    x.font = `400 28px ${sans}`
    x.fillText(`সহযোগিতায়: ${l.sponsor}`, 800, 850)
  }
  x.fillStyle = '#5B6B80'
  x.font = `400 26px ${sans}`
  x.fillText(`যাচাই কোড: ${l.month}-${m.cert.code}`, 800, 960)
  x.fillText(`যাচাই করুন: ${APP_URL.replace(/^https?:\/\//, '').replace(/\/$/, '')}/?cert=${l.month}-${m.cert.code}`, 800, 1000)
  return new Promise((res) => c.toBlob((b) => res(b), 'image/png'))
}

/** মাসিক লিগ — this month's (or an earlier month's) top ten, district winners, my certificate. */
export default function League({ me, onProfile, toast }: { me: Me | null; onProfile: () => void; toast: (m: string) => void }) {
  const [month, setMonth] = useState('')
  const [data, setData] = useState<LeagueT | null>(null)
  const [err, setErr] = useState('')

  useEffect(() => {
    let live = true
    setData(null)
    setErr('')
    Api.league(month || undefined)
      .then((d) => live && setData(d))
      .catch((e: Error) => live && setErr(e.message))
    return () => {
      live = false
    }
  }, [month])

  const download = async () => {
    if (!data) return
    const blob = await certImage(data)
    if (!blob) return
    const file = new File([blob], `meeha-sonod-${data.month}.png`, { type: 'image/png' })
    try {
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], text: `মিহা খেলা · ${data.label} · ${data.mine?.cert?.title}` })
        Api.event('share', 'all')
        return
      }
    } catch {
      return
    }
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = file.name
    a.click()
    toast('সনদ ডাউনলোড হয়েছে।')
  }

  return (
    <div className="league">
      <section className="hero hero-league">
        <div className="hero-date">মাসিক লিগ</div>
        <h1>{data?.label ?? '…'}</h1>
        <p>মাসের সেরা দশ আর প্রতিটি জেলার সেরা খেলোয়াড় পাবেন মিহা সনদ।</p>
        <div className="prep-month">
          <button type="button" className="btn ghost" onClick={() => data && setMonth(data.prev)} disabled={!data}>
            ← আগের মাস
          </button>
          <span>{data ? `${bn(data.players)} জন খেলছেন` : ''}</span>
          {month ? (
            <button type="button" className="btn ghost" onClick={() => setMonth('')}>
              এই মাস
            </button>
          ) : (
            <span />
          )}
        </div>
      </section>

      {err ? <p className="muted">{err}</p> : null}
      {!data && !err ? (
        <div className="loading">
          <div className="spinner" />
        </div>
      ) : null}

      {data ? (
        <>
          {data.mine?.cert ? (
            <div className="card cert-card">
              <div className="cert-icon">🎖️</div>
              <h3>অভিনন্দন! {data.mine.cert.title}</h3>
              <p className="muted small">আপনার সনদ তৈরি। ছবিটি নামিয়ে বা শেয়ার করে রাখুন; কোড দিয়ে যে কেউ যাচাই করতে পারবেন।</p>
              <button type="button" className="btn primary big" onClick={download}>
                📜 সনদ নিন
              </button>
              {!me?.nick_set ? (
                <button type="button" className="btn ghost wide" onClick={onProfile}>
                  ✏️ সনদে নাম ঠিক করুন
                </button>
              ) : null}
            </div>
          ) : data.mine?.cert_soon ? (
            <div className="card cert-card">
              <div className="cert-icon">⏳</div>
              <h3>আপনি এখন {data.mine.cert_soon}!</h3>
              <p className="muted small">মাস শেষে জায়গাটা ধরে রাখলে সনদ পাবেন।</p>
            </div>
          ) : null}

          <div className="card list">
            <h3 className="sec-h">🏆 সেরা দশ</h3>
            {data.top.length === 0 ? <p className="muted">এই মাসে এখনো কেউ পয়েন্ট পাননি।</p> : null}
            {data.top.map((r) => (
              <div key={r.rank} className="row" data-me={r.me ? '1' : '0'}>
                <span className="rank">{r.rank <= 3 ? ['🥇', '🥈', '🥉'][r.rank - 1] : bn(r.rank)}</span>
                <span className="who">
                  <b>{r.nick}</b>
                  <small>
                    {r.district || '—'} · {bn(r.days)} দিন
                  </small>
                </span>
                <span className="pts">{bn(r.score)}</span>
              </div>
            ))}
            {data.mine && data.mine.rank > 10 ? (
              <div className="row" data-me="1">
                <span className="rank">{bn(data.mine.rank)}</span>
                <span className="who">
                  <b>আপনি</b>
                </span>
                <span className="pts">{bn(data.mine.score)}</span>
              </div>
            ) : null}
          </div>

          {data.districts.length > 0 ? (
            <div className="card list">
              <h3 className="sec-h">📍 জেলার সেরা</h3>
              {data.districts.map((r) => (
                <div key={r.district} className="row" data-me={r.me ? '1' : '0'}>
                  <span className="rank small-rank">{r.district}</span>
                  <span className="who">
                    <b>{r.nick}</b>
                    <small>{bn(r.players ?? 0)} জনের মধ্যে</small>
                  </span>
                  <span className="pts">{bn(r.score)}</span>
                </div>
              ))}
              <p className="muted tiny">যে জেলায় অন্তত ৩ জন খেলেছেন, সেখানকার সেরা জন।</p>
            </div>
          ) : null}

          <div className="card">
            <h3 className="sec-h">🎁 পুরস্কার</h3>
            <p>{data.prize}</p>
            {data.sponsor ? <p className="muted small">সহযোগিতায়: {data.sponsor}</p> : null}
            <p className="muted tiny">খেলা পুরোপুরি বিনা মূল্যে। কোনো টাকা দিয়ে খেলা বা টাকার পুরস্কার নেই।</p>
          </div>
        </>
      ) : null}
    </div>
  )
}

/** ?cert=YYYY-MM-CODE — anyone checks a certificate. */
export function CertCheck({ value, onClose }: { value: string; onClose: () => void }) {
  const [res, setRes] = useState<{ ok: boolean; nick?: string; district?: string; title?: string; score?: number; label?: string } | null>(null)
  useEffect(() => {
    const m = /^(\d{4}-\d{2})-([A-Za-z0-9]{10})$/.exec(value.trim())
    if (!m) {
      setRes({ ok: false })
      return
    }
    Api.cert(m[1], m[2])
      .then(setRes)
      .catch(() => setRes({ ok: false }))
  }, [value])
  return (
    <div className="card cert-check">
      <div className="cert-icon">{!res ? '⏳' : res.ok ? '✅' : '❌'}</div>
      {!res ? (
        <p>যাচাই হচ্ছে…</p>
      ) : res.ok ? (
        <>
          <h2>সনদটি সঠিক</h2>
          <p>
            <b>{res.nick}</b>
            {res.district ? ` (${res.district})` : ''} — {res.title}, {res.label}। {bn(res.score ?? 0)} পয়েন্ট।
          </p>
        </>
      ) : (
        <>
          <h2>এই কোডের কোনো সনদ পাওয়া যায়নি</h2>
          <p className="muted">কোডটি ঠিকমতো লিখেছেন কিনা দেখুন, যেমন ২০২৬-১১-ABCDE12345।</p>
        </>
      )}
      <button type="button" className="btn primary wide" onClick={onClose}>
        মিহা খেলায় যান
      </button>
    </div>
  )
}
