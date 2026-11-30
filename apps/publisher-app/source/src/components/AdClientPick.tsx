/**
 * r51 — "এই বিজ্ঞাপন কোন ক্লায়েন্টের?" — a small select used by the video studio (corner ad, footer ad)
 * and the photocard studio (ad strip). When a client is picked, the finished video/card is recorded for that
 * client, and its social media views are estimated on the client's insight page (no numbers typed by hand).
 */
import { useEffect, useState } from 'react'
import { AdClientsApi, type AdClient } from '../lib/api'

let cache: Promise<AdClient[]> | null = null
function clients() {
  if (!cache) cache = AdClientsApi.list().catch(() => [] as AdClient[])
  return cache
}

export default function AdClientPick({ value, onChange, testId }: { value: number; onChange: (id: number) => void; testId?: string }) {
  const [list, setList] = useState<AdClient[] | null>(null)
  useEffect(() => {
    let live = true
    void clients().then((l) => live && setList(l))
    return () => {
      live = false
    }
  }, [])
  return (
    <label className="block mt-2">
      <span className="block text-[12px] font-medium text-neutral-600 mb-1">এই বিজ্ঞাপন কোন ক্লায়েন্টের? (হিসাবের জন্য)</span>
      <select
        className="w-full rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 text-[12.5px]"
        value={value || 0}
        onChange={(e) => onChange(Number(e.target.value) || 0)}
        data-testid={testId}
      >
        <option value={0}>{list === null ? 'তালিকা আসছে…' : '— ক্লায়েন্ট বাছা হয়নি —'}</option>
        {(list ?? []).map((c) => (
          <option key={c.id} value={c.id}>
            {c.business_name}
          </option>
        ))}
      </select>
      <span className="block text-[10.5px] text-neutral-400 mt-1">ক্লায়েন্ট বাছলে ভিডিও/কার্ডটি তাঁর ফলাফলের পাতায় যুক্ত হয়; ফেসবুক-ইউটিউব-টিকটকের ভিউ নিজে থেকে মিলিয়ে আনুমানিক হিসাব দেখায়।</span>
    </label>
  )
}
