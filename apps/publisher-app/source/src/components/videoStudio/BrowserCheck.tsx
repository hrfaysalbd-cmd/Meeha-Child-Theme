import { useEffect, useState } from 'react'
import { report, type BrowserReport, type Level } from '../../lib/videoEdit/browserCheck'

/**
 * r56 (site r58) — a small line at the top of the studio: does this browser
 * do everything the studio needs? Silent when all is well (just a "✓ ব্রাউজার"
 * link); a yellow or red bar otherwise. The link opens the check and a short guide.
 */

const DOT: Record<Level, string> = { ok: 'text-emerald-600', warn: 'text-amber-600', bad: 'text-red-600' }
const ICON: Record<Level, string> = { ok: '✓', warn: '!', bad: '✕' }

export function BrowserGuide() {
  return (
    <div className="text-[12.5px] text-neutral-700 space-y-2" data-testid="browser-guide">
      <p className="font-semibold text-neutral-900">স্টুডিও কোথায় চলে</p>
      <p>
        ভিডিও এডিট আর রেন্ডার হয় আপনার কম্পিউটারের ব্রাউজারে, সার্ভারে নয়। সার্ভার শুধু আপলোড করা ফাইল আর তথ্য রাখে। তাই সার্ভারের ওপর চাপ পড়ে না, আর
        তৈরি ভিডিও সার্ভারে জমে না। গতি নির্ভর করে আপনার কম্পিউটারের ওপর।
      </p>
      <p className="font-semibold text-neutral-900">সবচেয়ে ভালো চলে</p>
      <ul className="list-disc pl-5 space-y-0.5">
        <li>কম্পিউটারে সর্বশেষ <b>Google Chrome</b> বা <b>Microsoft Edge</b>।</li>
        <li>RAM ৮ GB বা বেশি। ৪ GB-তে ছোট ভিডিও চলবে, লম্বা ভিডিওতে ধীর হবে।</li>
        <li>ব্রাউজারের Settings › System-এ “Use graphics acceleration / hardware acceleration” চালু রাখুন।</li>
        <li>রেন্ডারের সময় অন্য ভারী ট্যাব (ইউটিউব, বড় শিট) বন্ধ রাখলে দ্রুত হয়।</li>
      </ul>
      <p className="font-semibold text-neutral-900">অন্য ব্রাউজার</p>
      <ul className="list-disc pl-5 space-y-0.5">
        <li>Firefox, Safari: নতুন সংস্করণে আংশিক চলতে পারে। কী চলবে তা ওপরের পরীক্ষায় দেখুন।</li>
        <li>মোবাইল ব্রাউজার: ছোট কাজ চলে, পুরো স্টুডিওর জন্য কম্পিউটার ব্যবহার করুন।</li>
      </ul>
      <p className="text-[11.5px] text-neutral-500">ওপরের তালিকা এই ব্রাউজারকেই জিজ্ঞেস করে তৈরি, নাম দেখে অনুমান নয়। ব্রাউজার আপডেট হলে “আবার পরীক্ষা” চাপুন।</p>
    </div>
  )
}

export default function BrowserCheck() {
  const [r, setR] = useState<BrowserReport | null>(null)
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let live = true
    report().then((x) => live && setR(x)).catch(() => undefined)
    return () => {
      live = false
    }
  }, [])

  const again = async () => {
    setBusy(true)
    try {
      setR(await report(true))
    } finally {
      setBusy(false)
    }
  }

  if (!r) return null
  return (
    <div className="mb-3" data-testid="browser-check">
      {r.level === 'ok' ? (
        <button type="button" onClick={() => setOpen((v) => !v)} className="text-[11.5px] text-emerald-700 hover:underline">
          ✓ ব্রাউজার ঠিক আছে ({r.browser}) · নির্দেশিকা
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className={`w-full text-left rounded-xl border px-3 py-2 text-[12.5px] ${r.level === 'bad' ? 'bg-red-50 border-red-100 text-red-800' : 'bg-amber-50 border-amber-100 text-amber-900'}`}
        >
          <b>{r.browser}:</b> {r.verdict} <span className="underline">বিস্তারিত</span>
        </button>
      )}
      {open && (
        <div className="mt-2 rounded-xl border border-neutral-200 bg-white p-3 grid gap-4 md:grid-cols-2">
          <div>
            <p className="text-[12.5px] font-semibold text-neutral-900 mb-1.5">এই ব্রাউজারে ({r.browser})</p>
            <ul className="space-y-1">
              {r.items.map((i) => (
                <li key={i.key} className="text-[12px] flex gap-2">
                  <span className={`w-4 shrink-0 font-bold ${DOT[i.level]}`}>{ICON[i.level]}</span>
                  <span>
                    <span className="text-neutral-800">{i.label}:</span> <span className="text-neutral-500">{i.detail}</span>
                  </span>
                </li>
              ))}
            </ul>
            <p className={`mt-2 text-[12.5px] font-medium ${DOT[r.level]}`}>{r.verdict}</p>
            <button type="button" onClick={again} disabled={busy} className="mt-1.5 text-[12px] text-brand-600 font-semibold disabled:opacity-50">
              {busy ? 'পরীক্ষা হচ্ছে…' : 'আবার পরীক্ষা'}
            </button>
          </div>
          <BrowserGuide />
        </div>
      )}
    </div>
  )
}
