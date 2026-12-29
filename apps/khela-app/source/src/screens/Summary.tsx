import { useState } from 'react'
import { Api, type Game } from '../api'
import { bn, bnDate, GAME_COLOR, GAME_ICON } from '../util'

const APP_URL = typeof location !== 'undefined' ? location.origin + location.pathname : 'https://khela.meeha.news'

function grid(game: Game): string {
  return game.items
    .map((it) => {
      if (!it.mine?.done) return '⬜'
      if (game.key === 'order' || game.key === 'price' || game.key === 'editor' || game.key === 'story') return it.mine.ok ? '🟩' : it.mine.points >= 50 ? '🟨' : '🟥'
      if (!it.mine.ok) return '🟥'
      if (game.key === 'word' || game.key === 'number') {
        const n = it.mine.guesses.length
        return n <= 1 ? '🟩' : n <= 3 ? '🟨' : '🟧'
      }
      return '🟩'
    })
    .join('')
}

function shareText(game: Game, date: string): string {
  const ok = game.items.filter((i) => i.mine?.ok).length
  return `মিহা খেলা · ${game.name}\n${bnDate(date)}\n${grid(game)}  ${bn(ok)}/${bn(game.items.length)} · ${bn(game.score)} পয়েন্ট\n${APP_URL}`
}

/** A square picture of the result for WhatsApp/Facebook. */
async function shareImage(game: Game, date: string): Promise<Blob | null> {
  const c = document.createElement('canvas')
  c.width = 1080
  c.height = 1080
  const x = c.getContext('2d')
  if (!x) return null
  try {
    await document.fonts.ready
  } catch {
    /* empty */
  }
  const color = GAME_COLOR[game.key]
  x.fillStyle = '#F4F7FB'
  x.fillRect(0, 0, 1080, 1080)
  x.fillStyle = color
  x.fillRect(0, 0, 1080, 260)
  x.fillStyle = '#fff'
  x.textAlign = 'center'
  x.font = '600 52px "Meeha Sans", "Noto Sans Bengali", sans-serif'
  x.fillText('মিহা খেলা', 540, 110)
  x.font = '700 76px "Meeha Serif", "Noto Serif Bengali", serif'
  x.fillText(`${GAME_ICON[game.key]} ${game.name}`, 540, 210)
  x.fillStyle = '#142030'
  x.font = '400 40px "Meeha Sans", "Noto Sans Bengali", sans-serif'
  x.fillText(bnDate(date), 540, 350)
  // tiles
  const n = game.items.length
  const size = Math.min(150, Math.floor(860 / Math.max(1, n)) - 20)
  const total = n * size + (n - 1) * 20
  game.items.forEach((it, i) => {
    const left = 540 - total / 2 + i * (size + 20)
    x.fillStyle = !it.mine?.done ? '#D5DCE6' : it.mine.ok ? '#0E8A5F' : '#CC2A1F'
    x.beginPath()
    x.roundRect(left, 420, size, size, 24)
    x.fill()
    x.fillStyle = '#fff'
    x.font = `700 ${Math.round(size * 0.45)}px "Meeha Sans", sans-serif`
    x.fillText(it.mine?.ok ? '✓' : it.mine?.done ? '✗' : '', left + size / 2, 420 + size * 0.64)
  })
  x.fillStyle = color
  x.font = '700 150px "Meeha Serif", "Noto Serif Bengali", serif'
  x.fillText(bn(game.score), 540, 790)
  x.fillStyle = '#142030'
  x.font = '400 44px "Meeha Sans", "Noto Sans Bengali", sans-serif'
  x.fillText('পয়েন্ট', 540, 860)
  x.fillStyle = '#5B6B80'
  x.font = '400 38px "Meeha Sans", "Noto Sans Bengali", sans-serif'
  x.fillText('আপনিও খেলুন: ' + APP_URL.replace(/^https?:\/\//, '').replace(/\/$/, ''), 540, 990)
  return new Promise((res) => c.toBlob((b) => res(b), 'image/png'))
}

export default function Summary({ game, onBack, onBoard }: { game: Game; onBack: () => void; onBoard: () => void }) {
  const [msg, setMsg] = useState('')
  const date = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Dhaka' })
  const ok = game.items.filter((i) => i.mine?.ok).length
  const text = shareText(game, date)
  const links = game.items.filter((i, n, all) => i.reveal?.url && all.findIndex((j) => j.reveal?.url === i.reveal?.url) === n)

  const share = async () => {
    Api.event('share', game.key)
    const blob = await shareImage(game, date)
    const file = blob ? new File([blob], 'meeha-khela.png', { type: 'image/png' }) : null
    try {
      if (file && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], text })
        return
      }
      if (navigator.share) {
        await navigator.share({ text })
        return
      }
    } catch {
      return // closed the share sheet
    }
    try {
      await navigator.clipboard.writeText(text)
      setMsg('ফলাফল কপি হয়েছে। যেকোনো জায়গায় পেস্ট করুন।')
    } catch {
      setMsg('শেয়ার করা গেল না।')
    }
    if (blob) {
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = 'meeha-khela.png'
      a.click()
    }
  }

  return (
    <div className="card summary">
      <div className="sum-emoji">{ok === game.items.length ? '🏆' : ok >= game.items.length / 2 ? '👏' : '💪'}</div>
      <h2>{ok === game.items.length ? 'অসাধারণ!' : ok >= game.items.length / 2 ? 'ভালো খেলেছেন!' : 'কাল আবার চেষ্টা করুন!'}</h2>
      <div className="sum-grid">{grid(game)}</div>
      <div className="sum-score">
        <b>{bn(game.score)}</b>
        <span>পয়েন্ট · {bn(ok)}/{bn(game.items.length)} সঠিক</span>
      </div>
      <div className="sum-actions">
        <button type="button" className="btn primary big" onClick={share}>
          📤 ফলাফল শেয়ার করুন
        </button>
        <button type="button" className="btn ghost" onClick={onBoard}>
          🏅 সেরা তালিকা
        </button>
        <button type="button" className="btn ghost" onClick={onBack}>
          অন্য খেলা
        </button>
      </div>
      {msg ? <p className="muted small">{msg}</p> : null}
      {links.length > 0 ? (
        <div className="sum-read">
          <h3>আজকের খবরগুলো পড়ুন</h3>
          {links.map((i) => (
            <a key={i.id} href={i.reveal!.url} target="_blank" rel="noopener" onClick={() => Api.event('read', game.key)}>
              {i.reveal!.title}
            </a>
          ))}
        </div>
      ) : null}
    </div>
  )
}
