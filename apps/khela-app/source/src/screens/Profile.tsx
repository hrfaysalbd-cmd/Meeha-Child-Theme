import { useState } from 'react'
import { Api, type Me } from '../api'
import { bn } from '../util'

export default function Profile({ me, districts, onBack, onSaved, toast }: { me: Me | null; districts: string[]; onBack: () => void; onSaved: (m: Me) => void; toast: (m: string) => void }) {
  const [nick, setNick] = useState(me?.nick_set ? me.nick : '')
  const [district, setDistrict] = useState(me?.district ?? '')
  const [busy, setBusy] = useState(false)

  const save = (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    Api.saveMe({ nick: nick.trim(), district })
      .then((r) => {
        onSaved(r.me)
        toast('সংরক্ষণ হয়েছে।')
        onBack()
      })
      .catch((err: Error) => toast(err.message))
      .finally(() => setBusy(false))
  }

  return (
    <div className="profile">
      <header className="play-top">
        <button type="button" className="icon-btn" onClick={onBack} aria-label="ফিরে যান">
          ←
        </button>
        <div className="play-title">👤 আমার খেলা</div>
        <span />
      </header>

      <div className="stats card">
        <div className="stat">
          <b>🔥 {bn(me?.streak ?? 0)}</b>
          <span>চলতি ধারা</span>
        </div>
        <div className="stat">
          <b>{bn(me?.best_streak ?? 0)}</b>
          <span>সেরা ধারা</span>
        </div>
        <div className="stat">
          <b>{bn(me?.points ?? 0)}</b>
          <span>মোট পয়েন্ট</span>
        </div>
        <div className="stat">
          <b>{bn(me?.days ?? 0)}</b>
          <span>দিন খেলেছেন</span>
        </div>
      </div>

      {me?.level && (
        <div className="card level">
          <div className="level-head">
            <span className="level-n">ধাপ {bn(me.level.n)}</span>
            <b>{me.level.name}</b>
          </div>
          {me.level.next ? (
            <>
              <div className="level-bar">
                <div style={{ width: `${Math.min(100, ((me.points - me.level.from) / Math.max(1, me.level.next - me.level.from)) * 100)}%` }} />
              </div>
              <p className="muted small">
                “{me.level.next_name}” হতে আর {bn(Math.max(0, me.level.next - me.points))} পয়েন্ট
              </p>
            </>
          ) : (
            <p className="muted small">সর্বোচ্চ ধাপে পৌঁছেছেন!</p>
          )}
        </div>
      )}

      {me?.badges && (
        <div className="card">
          <h3 className="badges-title">ব্যাজ</h3>
          <div className="badges">
            {me.badges.map((b) => (
              <div key={b.key} className="badge" data-got={b.got ? '1' : '0'} title={b.name}>
                <span>{b.icon}</span>
                <small>{b.name}</small>
              </div>
            ))}
          </div>
        </div>
      )}

      <form className="card form" onSubmit={save}>
        <label>
          <span>ডাকনাম (সেরা তালিকায় দেখাবে)</span>
          <input value={nick} onChange={(e) => setNick(e.target.value)} maxLength={24} placeholder="যেমন: রাতের পাঠক" autoComplete="nickname" />
        </label>
        <label>
          <span>জেলা</span>
          <select value={district} onChange={(e) => setDistrict(e.target.value)}>
            <option value="">বেছে নিন</option>
            {districts.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </label>
        <p className="muted small">কোনো ফোন নম্বর বা ইমেইল লাগে না। এই ফোনেই আপনার খেলা মনে রাখা হয়।</p>
        <button type="submit" className="btn primary big" disabled={busy}>
          সংরক্ষণ করুন
        </button>
      </form>
    </div>
  )
}
