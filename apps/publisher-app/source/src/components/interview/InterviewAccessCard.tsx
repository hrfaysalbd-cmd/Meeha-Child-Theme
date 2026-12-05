import { useEffect, useState } from 'react'
import { InterviewsApi, describeError } from '../../lib/api'
import { Card } from '../ui'
import { IconMicrophone } from '../Icon'

/**
 * r54 (site r56) — Hafiz: সাক্ষাৎকার starts with Publisher and Editor only. After it has been tried,
 * the publisher can open it to correspondents here (off by default); they then see only the
 * interviews they made themselves. The correspondent app has no screen for it yet.
 */
export default function InterviewAccessCard({ canEdit }: { canEdit: boolean }) {
  const [on, setOn] = useState<boolean | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  useEffect(() => {
    InterviewsApi.settings()
      .then((d) => setOn(d.correspondents))
      .catch((e) => setErr(describeError(e).message))
  }, [])
  async function toggle(v: boolean) {
    setBusy(true)
    setErr('')
    try {
      setOn((await InterviewsApi.saveSettings(v)).correspondents)
    } catch (e) {
      setErr(describeError(e).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Card className="p-5 mb-5 max-w-xl">
      <p className="text-[14px] font-semibold text-neutral-800 mb-1 flex items-center gap-1.5">
        <IconMicrophone className="w-4 h-4 text-brand-600" />
        সাক্ষাৎকার
      </p>
      <p className="text-[12.5px] text-neutral-500 mb-3">এখন শুধু পাবলিশার ও এডিটর সাক্ষাৎকার নিতে পারেন। পরীক্ষা শেষে সংবাদদাতাদের জন্য খুলে দিতে পারবেন; তাঁরা শুধু নিজের নেওয়া সাক্ষাৎকার দেখবেন।</p>
      <label className={`flex items-center gap-2.5 ${canEdit ? 'cursor-pointer' : 'opacity-60'}`}>
        <input type="checkbox" checked={!!on} disabled={!canEdit || busy || on === null} onChange={(e) => toggle(e.target.checked)} data-testid="iv-for-correspondents" />
        <span className="text-[13.5px] font-medium text-neutral-800">সাংবাদিকদের (সংবাদদাতা) জন্য চালু</span>
      </label>
      {!canEdit && <p className="text-[11.5px] text-neutral-400 mt-1.5">শুধু পাবলিশার এটি বদলাতে পারেন।</p>}
      {on && <p className="text-[11.5px] text-amber-700 mt-1.5">চালু আছে। সংবাদদাতা অ্যাপে এর পাতা এখনো নেই; দরকার হলে পরের ধাপে যোগ করা হবে।</p>}
      {err && <p className="text-[12px] text-red-600 mt-1.5">{err}</p>}
    </Card>
  )
}
