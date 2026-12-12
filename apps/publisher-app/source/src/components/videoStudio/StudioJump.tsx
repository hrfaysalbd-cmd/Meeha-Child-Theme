/**
 * r53 — "কোন সেটিং কোথায়?" Hafiz found settings by scrolling through long panels. This box finds a
 * setting by name (স্ক্রল, লোগো, গালি, হাইলাইট…) and opens its tab — and for the frame its own small
 * tab — in one tap.
 */
import { useMemo, useRef, useState } from 'react'

export interface JumpTarget {
  label: string
  tab: string
  sub?: 'design' | 'title' | 'footer' | 'size'
  words?: string
}

const JUMPS: JumpTarget[] = [
  { label: 'ফ্রেম বদলান (নকশা)', tab: 'frame', sub: 'design', words: 'frame design নকশা ডিজাইন' },
  { label: 'এক ক্লিকে সাজান', tab: 'frame', sub: 'design', words: 'quick look টকশো' },
  { label: 'শিরোনাম লেখা, আকার ও ফন্ট', tab: 'frame', sub: 'title', words: 'title headline font হেডলাইন' },
  { label: 'ফ্রেমের ট্যাগ (ব্রেকিং, বিশেষ…)', tab: 'frame', sub: 'title', words: 'badge tag ব্যাজ' },
  { label: 'শিরোনাম ছবির ওপরে/নিচে', tab: 'frame', sub: 'title', words: 'lower third লোয়ার থার্ড' },
  { label: 'চলমান স্ক্রল (টিকার)', tab: 'frame', sub: 'footer', words: 'ticker scroll স্ক্রল নিউজ' },
  { label: 'ফুটারে বিজ্ঞাপন (ব্যানার/লেখা)', tab: 'frame', sub: 'footer', words: 'footer ad banner ব্যানার' },
  { label: 'প্রগ্রেস বার', tab: 'frame', sub: 'footer', words: 'progress bar' },
  { label: 'ফ্রেমের আকার, উচ্চতা ও অ্যানিমেশন', tab: 'frame', sub: 'size', words: 'size motion height গতি' },
  { label: 'লোগো ও ওয়াটারমার্ক', tab: 'logo', words: 'logo watermark' },
  { label: 'কোণার বিজ্ঞাপন (লোগোর পাশে)', tab: 'logo', words: 'corner ad' },
  { label: 'হাইলাইট সামনে আনা', tab: 'intro', words: 'highlight teaser টিজার' },
  { label: 'ইন্ট্রো ও আউট্রো', tab: 'intro', words: 'intro outro শুরু শেষ' },
  { label: 'নামফলক (কে কথা বলছেন)', tab: 'captions', words: 'name plate caption lower' },
  { label: 'সাবটাইটেল / SRT', tab: 'captions', words: 'subtitle srt লেখা' },
  { label: 'ভিডিওর মাঝে বিজ্ঞাপন', tab: 'ads', words: 'mid roll ad বিরতি' },
  { label: 'কাটা, ট্রিম, গতি, ঝাপসা বক্স', tab: 'tools', words: 'cut trim speed blur কাট' },
  { label: 'চুপ অংশ বাদ, স্লো-মো রিপ্লে', tab: 'tools', words: 'silence slow motion replay' },
  { label: 'স্টিকার, তীর, ইফেক্ট', tab: 'fx', words: 'sticker arrow effect' },
  { label: 'গালি ঢাকা (বিপ)', tab: 'sound', words: 'bleep beep swear গালি' },
  { label: 'মিউজিক ও সাউন্ড ইফেক্ট', tab: 'sound', words: 'music sound sfx গান' },
  { label: 'ভয়েস-ওভার', tab: 'sound', words: 'voice over কণ্ঠ রেকর্ড' },
  { label: 'মাপ: রিল ৯:১৬ / ইউটিউব ১৬:৯', tab: 'layout', words: 'size ratio reel youtube aspect' },
]

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim()

export default function StudioJump({ onJump, tabs }: { onJump: (t: JumpTarget) => void; tabs: string[] }) {
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const list = useMemo(() => {
    const qq = norm(q)
    const all = JUMPS.filter((j) => tabs.includes(j.tab))
    if (!qq) return all
    return all.filter((j) => norm(`${j.label} ${j.words ?? ''}`).includes(qq))
  }, [q, tabs])
  const go = (j: JumpTarget) => {
    onJump(j)
    setQ('')
    setOpen(false)
  }
  return (
    <div
      className="relative px-3 pt-2.5"
      ref={box}
      onBlur={(e) => {
        if (!box.current?.contains(e.relatedTarget as Node)) setOpen(false)
      }}
    >
      <input
        type="search"
        value={q}
        onChange={(e) => {
          setQ(e.target.value)
          setOpen(true)
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && list[0]) {
            e.preventDefault()
            go(list[0])
          }
          if (e.key === 'Escape') setOpen(false)
        }}
        placeholder="কোন সেটিং খুঁজছেন? যেমন: স্ক্রল, লোগো, গালি"
        data-testid="studio-jump"
        className="w-full rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-1.5 text-[12.5px] focus:outline-none focus:ring-2 focus:ring-brand-500/30 focus:bg-white"
      />
      {open && list.length > 0 && (
        <ul className="absolute left-3 right-3 top-full mt-1 z-30 max-h-72 overflow-y-auto rounded-xl border border-neutral-200 bg-white shadow-lg py-1" data-testid="studio-jump-list">
          {list.map((j) => (
            <li key={j.label}>
              <button type="button" onClick={() => go(j)} className="w-full text-left px-3 py-1.5 text-[12.5px] text-neutral-700 hover:bg-brand-50">
                {j.label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
