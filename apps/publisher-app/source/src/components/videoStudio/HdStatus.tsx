import { useEffect, useRef, useState } from 'react'
import { AdminVideosApi, describeError, type HdState, type Video } from '../../lib/api'
import { bnDigits } from '../../lib/insightFormat'

/**
 * r56 (site r58) — "HD এখনো আসেনি" with the reason.
 *
 * Field report (Hafiz, 2026-12-11): a video sent at night still showed
 * "HD ফাইল এখনো আসছে" the next evening, with no way to tell why. Now the chip
 * says where the HD stands (waiting on the phone, waiting for Wi-Fi, 45% here,
 * stopped since 3 hours), checks again every 30 s, and has a button that sends
 * the correspondent's phone a notice to send it now.
 */

const mb = (b: number) => bnDigits(b >= 100 * 1048576 ? Math.round(b / 1048576) : Math.round((b / 1048576) * 10) / 10)

function ago(sec: number | null): string {
  if (sec === null) return ''
  if (sec < 90) return 'এইমাত্র'
  if (sec < 3600) return `${bnDigits(Math.round(sec / 60))} মিনিট আগে`
  if (sec < 86400) return `${bnDigits(Math.round(sec / 3600))} ঘণ্টা আগে`
  return `${bnDigits(Math.round(sec / 86400))} দিন আগে`
}

/** A sending HD with no new piece for this long counts as stopped. */
const STALL = 10 * 60

export function hdLine(h: HdState | null | undefined): { text: string; tone: 'amber' | 'red' | 'blue'; stalled: boolean } {
  if (!h) return { text: 'HD ফাইল এখনো আসেনি — এখনকার কপি ৭২০p। প্রতিনিধির ফোন থেকে কোনো খবর নেই (পুরোনো অ্যাপ হতে পারে)।', tone: 'amber', stalled: true }
  const last = h.seen_ago !== null ? ` · ফোনের শেষ খবর ${ago(h.seen_ago)}` : ''
  switch (h.state) {
    case 'phone':
      return { text: `HD প্রতিনিধির ফোনে অপেক্ষায় (${mb(h.size)} MB)${h.received ? `, ${bnDigits(h.percent)}% পৌঁছেছে` : ''}${last}`, tone: 'amber', stalled: (h.seen_ago ?? 0) > STALL }
    case 'wifi':
      return { text: `HD Wi-Fi-র অপেক্ষায় — প্রতিনিধি "শুধু Wi-Fi-তে" বেছে রেখেছেন (${mb(h.size)} MB)${last}`, tone: 'amber', stalled: true }
    case 'sending': {
      const stalled = (h.seen_ago ?? 0) > STALL
      return {
        text: `${stalled ? 'HD আসা থেমে আছে' : 'HD আসছে'} ${bnDigits(h.percent)}% (${mb(h.received)} / ${mb(h.size)} MB)${last}`,
        tone: stalled ? 'amber' : 'blue',
        stalled,
      }
    }
    case 'cancelled':
      return { text: 'প্রতিনিধি ফোন থেকে HD পাঠানো বাতিল করেছেন। দরকার হলে ফোন করে আসল ফাইলটি চেয়ে নিন।', tone: 'red', stalled: false }
    case 'failed':
      return { text: `HD পাঠানো যায়নি${h.note ? `: ${h.note}` : ''}`, tone: 'red', stalled: false }
    default:
      return { text: 'HD ফাইল এখনো আসেনি', tone: 'amber', stalled: false }
  }
}

const TONES = {
  amber: 'text-amber-800 bg-amber-50 border-amber-100',
  red: 'text-red-700 bg-red-50 border-red-100',
  blue: 'text-sky-800 bg-sky-50 border-sky-100',
}

export default function HdStatus({ video, onUpdate }: { video: Video; onUpdate: (fresh: Video) => void }) {
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const cb = useRef(onUpdate)
  cb.current = onUpdate

  // look again every 30 s (only while this tab is in front) until the HD is here
  useEffect(() => {
    if (video.hd_url) return
    let stop = false
    const tick = async () => {
      if (stop || document.visibilityState !== 'visible') return
      try {
        const fresh = await AdminVideosApi.get(video.id)
        if (!stop) cb.current(fresh)
      } catch {
        // a bad moment on the line: try again next time
      }
    }
    const t = window.setInterval(tick, 30_000)
    return () => {
      stop = true
      window.clearInterval(t)
    }
  }, [video.id, video.hd_url])

  const nudge = async () => {
    setBusy(true)
    setMsg(null)
    try {
      const r = await AdminVideosApi.hdNudge(video.id)
      setMsg(
        r.devices > 0
          ? { ok: true, text: `প্রতিনিধির ${bnDigits(r.devices)}টি ডিভাইসে নোটিফিকেশন গেছে। ছুঁয়ে দিলেই HD পাঠানো আবার শুরু হবে।` }
          : { ok: false, text: 'প্রতিনিধির ফোনে নোটিফিকেশন চালু নেই। ফোন করে অ্যাপ খুলে রাখতে বলুন।' },
      )
    } catch (e) {
      setMsg({ ok: false, text: describeError(e).message })
    } finally {
      setBusy(false)
    }
  }

  const h = video.hd_state
  const line = hdLine(h)
  const clipsWaiting = (video.footage ?? []).filter((f) => f.id !== video.video_attachment_id && !f.hd_url && f.hd_state && f.hd_state.state !== 'done').length
  const canNudge = !h || !['cancelled', 'done'].includes(h.state)
  return (
    <div className="mt-2 max-w-full" data-testid="hd-pending">
      <div className={`inline-flex flex-wrap items-center gap-x-2 gap-y-1 text-[11.5px] border rounded-xl px-2.5 py-1 ${TONES[line.tone]}`}>
        <span data-testid="hd-line">{line.text}</span>
        {canNudge && (
          <button type="button" onClick={nudge} disabled={busy} className="font-semibold underline underline-offset-2 disabled:opacity-50" data-testid="hd-nudge">
            {busy ? 'বলা হচ্ছে…' : 'প্রতিনিধিকে HD পাঠাতে বলুন'}
          </button>
        )}
      </div>
      {h?.state === 'sending' && (
        <div className="mt-1 h-1 w-56 max-w-full rounded-full bg-neutral-200 overflow-hidden" aria-hidden>
          <div className={`h-full ${line.stalled ? 'bg-amber-500' : 'bg-sky-500'}`} style={{ width: `${h.percent}%` }} />
        </div>
      )}
      {clipsWaiting > 0 && <p className="mt-1 text-[11px] text-neutral-500">আরও {bnDigits(clipsWaiting)}টি ক্লিপের HD আসা বাকি।</p>}
      {msg && <p className={`mt-1 text-[11.5px] ${msg.ok ? 'text-emerald-700' : 'text-red-600'}`} data-testid="hd-nudge-msg">{msg.text}</p>}
      <p className="mt-1 text-[11px] text-neutral-400">HD আসার আগেই ৭২০p কপি দিয়ে এডিট শুরু করা যায়। HD এলে এই লেখা নিজে থেকে বদলাবে।</p>
    </div>
  )
}
