/**
 * r54 — "ব্যাকগ্রাউন্ড মুছুন" for a person photo on the quote cards. Runs in the browser (cutout.ts):
 * the picture is never uploaded. Gives a transparent PNG, which the quote designs stand whole on the card;
 * "আগের ছবি" brings the original back. With "নতুন ছবিতে নিজে থেকে" on, every new photo is cut at once.
 */
import { useEffect, useRef, useState } from 'react'
import { cutoutPerson, cutoutQuality, setCutoutQuality, type CutoutQuality } from '../../lib/photocard/cutout'
import { IconUndo, IconWand } from '../Icon'

const AUTO_KEY = 'meeha-cutout:auto'
function readAuto() {
  try {
    return localStorage.getItem(AUTO_KEY) === '1'
  } catch {
    return false
  }
}

export default function CutoutButton({
  photo,
  original,
  onCut,
  onRestore,
  testid,
  showOptions = true,
}: {
  photo: string
  /** the photo before cutting ('' when the current photo is not a cut-out) */
  original: string
  onCut: (url: string) => void
  onRestore: () => void
  testid: string
  showOptions?: boolean
}) {
  const [busy, setBusy] = useState(false)
  const [step, setStep] = useState('')
  const [err, setErr] = useState('')
  const [q, setQ] = useState<CutoutQuality>(cutoutQuality)
  const [auto, setAuto] = useState(readAuto)
  const tried = useRef(new Set<string>())

  async function run(src: string) {
    if (!src || busy) return
    tried.current.add(src)
    setBusy(true)
    setErr('')
    try {
      const r = await cutoutPerson(src, q, setStep)
      onCut(r.url)
    } catch (e) {
      setErr(e instanceof Error && /[ঀ-৿]/.test(e.message) ? e.message : 'ব্যাকগ্রাউন্ড মোছা যায়নি। ইন্টারনেট দেখে আবার চেষ্টা করুন।')
    } finally {
      setBusy(false)
      setStep('')
    }
  }

  // automatic: a new (not yet cut) photo is cut once
  useEffect(() => {
    if (auto && photo && !original && !busy && !tried.current.has(photo)) void run(photo)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auto, photo, original])

  if (!photo) return null
  const chip = (on: boolean) => `rounded-full border px-2 py-0.5 ${on ? 'border-brand-600 bg-brand-50 text-brand-700' : 'border-neutral-200 text-neutral-500 hover:bg-neutral-50'}`
  return (
    <div className="mt-1.5 space-y-1" data-testid={testid}>
      <div className="flex flex-wrap items-center gap-1.5">
        {original ? (
          <button
            type="button"
            className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 hover:bg-neutral-50 text-neutral-700 text-[12.5px] px-2.5 py-1.5"
            onClick={onRestore}
            data-testid={`${testid}-restore`}
          >
            <IconUndo className="w-4 h-4" /> আগের ছবি
          </button>
        ) : (
          <button
            type="button"
            disabled={busy}
            className="inline-flex items-center gap-1.5 rounded-lg border border-brand-200 bg-brand-50 hover:bg-brand-100 text-brand-700 text-[12.5px] px-2.5 py-1.5 disabled:opacity-60"
            onClick={() => run(photo)}
            data-testid={`${testid}-run`}
          >
            <IconWand className="w-4 h-4" /> {busy ? step || 'কাজ চলছে…' : 'ব্যাকগ্রাউন্ড মুছুন'}
          </button>
        )}
        {original && <span className="text-[11.5px] text-emerald-700">ব্যাকগ্রাউন্ড মোছা হয়েছে, মানুষটি কার্ডে দাঁড়িয়ে থাকবে।</span>}
      </div>
      {showOptions && !original && (
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <button type="button" className={chip(q === 'fine')} onClick={() => (setQ('fine'), setCutoutQuality('fine'))} title="প্রথমবার প্রায় ৩০ MB নামে">
            সূক্ষ্ম
          </button>
          <button type="button" className={chip(q === 'light')} onClick={() => (setQ('light'), setCutoutQuality('light'))} title="প্রথমবার প্রায় ১৫ MB নামে">
            হালকা (কম ডেটা)
          </button>
          <label className="inline-flex items-center gap-1 text-neutral-500 ml-1">
            <input
              type="checkbox"
              checked={auto}
              onChange={(e) => {
                setAuto(e.target.checked)
                try {
                  localStorage.setItem(AUTO_KEY, e.target.checked ? '1' : '0')
                } catch {
                  /* private mode */
                }
              }}
              data-testid={`${testid}-auto`}
            />
            নতুন ছবিতে নিজে থেকে
          </label>
        </div>
      )}
      {err && <p className="text-[11.5px] text-red-600">{err}</p>}
    </div>
  )
}
