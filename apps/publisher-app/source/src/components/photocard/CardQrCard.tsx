import { useEffect, useState } from 'react'
import { PhotocardApi, describeError, type CardQrSettings } from '../../lib/api'
import { Card, bnNumber } from '../ui'
import { IconShieldSearch } from '../Icon'

/**
 * r55.1 (site r57.1) — Hafiz: the যাচাই QR in the card's corner should be smaller, and its size a setting.
 * The size is the width of the QR's white plate on a 1080 px card. It is stored with the theme's ফটোকার্ড
 * settings, so the reader's downloads, wp-admin's studio and this app's studios all use it.
 */
export default function CardQrCard({ canEdit }: { canEdit: boolean }) {
  const [st, setSt] = useState<CardQrSettings | null>(null)
  const [size, setSize] = useState(100)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  useEffect(() => {
    PhotocardApi.qrSettings()
      .then((d) => {
        setSt(d)
        setSize(d.size)
      })
      .catch((e) => setMsg({ ok: false, text: describeError(e).message }))
  }, [])

  async function save() {
    setBusy(true)
    setMsg(null)
    try {
      const d = await PhotocardApi.saveQrSettings(size)
      setSt(d)
      setSize(d.size)
      // a studio already open in this tab draws the new size at once
      ;(window as unknown as { MeehaCards?: { configure?: (c: Record<string, unknown>) => void } }).MeehaCards?.configure?.({ qrSize: d.size })
      setMsg({ ok: true, text: 'QR-এর মাপ রাখা হয়েছে। এখন থেকে সব কার্ডে এই মাপ বসবে।' })
    } catch (e) {
      setMsg({ ok: false, text: describeError(e).message })
    } finally {
      setBusy(false)
    }
  }

  const min = st?.min ?? 70
  const max = st?.max ?? 220
  const small = size < 90
  const k = 216 / 1080 // the preview card is 216 px for 1080
  const plate = Math.round(size * k)
  return (
    <Card className="p-5 mb-5 max-w-xl">
      <p className="text-[14px] font-semibold text-neutral-800 mb-1 flex items-center gap-1.5">
        <IconShieldSearch className="w-4 h-4 text-brand-600" />
        ফটোকার্ডের যাচাই QR কোড
      </p>
      <p className="text-[12.5px] text-neutral-500 mb-3">
        সংবাদ, উক্তি আর ক্যারোসেলের কার্ডের ডান কোণে বসে। এখানে ঠিক করুন ১০৮০ পিক্সেল চওড়া কার্ডে QR-এর সাদা বাক্স কত পিক্সেল হবে। অন্য মাপের কার্ডে সেই অনুপাতে বসে।
      </p>
      <div className="flex items-start gap-5">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-3">
            <input
              type="range"
              min={min}
              max={max}
              step={5}
              value={size}
              disabled={!canEdit || !st}
              onChange={(e) => setSize(+e.target.value)}
              className="flex-1 min-w-0"
              aria-label="QR কোডের মাপ"
            />
            <label className="flex items-center gap-1 text-[13px] text-neutral-700 shrink-0">
              <input
                type="number"
                min={min}
                max={max}
                value={size}
                disabled={!canEdit || !st}
                onChange={(e) => setSize(Math.max(0, Math.min(max, +e.target.value || 0)))}
                className="w-16 rounded-md border border-neutral-200 px-2 py-1 text-[13px] tabular-nums"
                data-testid="qr-size"
              />
              পিক্সেল
            </label>
          </div>
          <p className="text-[11.5px] text-neutral-400 mt-1">
            {bnNumber(min)}–{bnNumber(max)} পিক্সেল। ডিফল্ট {bnNumber(st?.default ?? 100)}। কার্ডের প্রস্থের প্রায় {bnNumber(Math.round((size / 1080) * 100))}%।
            {size < 120 ? ' এই মাপে নিচের "স্ক্যান করে যাচাই" লেখাটি বাদ যায়।' : ''}
          </p>
          {small && <p className="text-[11.5px] text-amber-700 mt-1">৯০-র নিচে হলে ফেসবুকে ছোট করে দেখানো ছবি থেকে স্ক্যান কঠিন হতে পারে।</p>}
          {canEdit ? (
            <button
              type="button"
              onClick={save}
              disabled={busy || !st || size < min || size > max || size === st?.size || st?.theme === false}
              className="mt-3 inline-flex items-center rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-[13px] font-semibold px-3.5 py-1.5 disabled:opacity-50"
              data-testid="qr-size-save"
            >
              {busy ? 'রাখা হচ্ছে…' : 'মাপ রাখুন'}
            </button>
          ) : (
            <p className="text-[11.5px] text-neutral-400 mt-1.5">শুধু পাবলিশার এটি বদলাতে পারেন।</p>
          )}
          {st?.theme === false && <p className="text-[12px] text-amber-700 mt-1.5">সাইটের থিম পুরোনো। মাপ বদলাতে মিহা থিম 2.8.10 বসান।</p>}
          {msg && <p className={`text-[12px] mt-1.5 ${msg.ok ? 'text-emerald-700' : 'text-red-600'}`}>{msg.text}</p>}
        </div>
        {/* a 1080 card at a fifth of its size, the plate in its corner */}
        <div className="relative shrink-0 rounded-md bg-gradient-to-br from-[#0B4D8C] to-[#06284A] overflow-hidden" style={{ width: 108, height: 108 }} aria-hidden>
          <div className="absolute left-2 bottom-3 right-10 space-y-1">
            <div className="h-1.5 rounded bg-white/80" />
            <div className="h-1.5 w-2/3 rounded bg-white/80" />
          </div>
          <div
            className="absolute bg-white rounded-[2px] shadow"
            style={{ width: plate / 2, height: plate / 2 + (size >= 120 ? (plate / 2) * 0.12 : 0), right: 6, bottom: 6 }}
          >
            <div className="absolute inset-[15%] bg-[repeating-linear-gradient(45deg,#0B2746_0_1px,transparent_1px_2px)]" />
          </div>
        </div>
      </div>
    </Card>
  )
}
