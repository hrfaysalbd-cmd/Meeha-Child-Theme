/** r75 — "ভিডিও স্টুডিওতে নিন": the finished slides or card, straight onto the timeline of the video studio. */
import { useState } from 'react'
import { channel, saveSet, useOpenProjects, type CardCanvas, type CardItem, type CardSet } from '../lib/studioInbox'
import { Button } from './ui'
import { IconMovie } from './Icon'

const SIZES: { id: CardCanvas; label: string }[] = [
  { id: '9:16', label: 'রিল ৯:১৬' },
  { id: '4:5', label: 'ফিড ৪:৫' },
  { id: '1:1', label: 'বর্গ ১:১' },
]
const KEY = 'meeha-to-studio-size'
export const CARD_SIZE: Record<CardCanvas, string> = { '9:16': '1080x1920', '4:5': '1080x1350', '1:1': '1080x1080' }

/** Resolves when the open project says it has them. */
function addTo(project: string, set: string) {
  return new Promise<void>((ok, no) => {
    const t = setTimeout(() => done(() => no(new Error('স্টুডিও থেকে সাড়া আসেনি। প্রজেক্টটি খোলা আছে কি না দেখুন।'))), 60000)
    const c = channel((m) => m.t === 'added' && m.to === project && m.set === set && done(() => (m.error ? no(new Error(m.error)) : ok())))
    const done = (fn: () => void) => {
      clearTimeout(t)
      c.close()
      fn()
    }
    c.say({ t: 'add', to: project, set })
  })
}

export function SendToStudio({
  kind,
  title,
  make,
  disabled,
  sizes = true,
  onBusy,
  onDone,
  onError,
}: {
  kind: CardSet['kind']
  title: string
  make: (canvas: CardCanvas, say: (text: string) => void) => Promise<CardItem[]>
  disabled?: boolean
  sizes?: boolean
  onBusy: (text: string) => void
  onDone: (text: string) => void
  onError: (text: string) => void
}) {
  const [canvas, setCanvas] = useState<CardCanvas>(() => {
    const x = sizes ? localStorage.getItem(KEY) : ''
    return SIZES.find((s) => s.id === x)?.id ?? '9:16'
  })
  const [link, setLink] = useState('')
  const open = useOpenProjects()

  async function send(to?: { id: string; name: string }) {
    const id = `${kind}-${Date.now().toString(36)}`
    const at = Date.now()
    const url = `/studio?cards=${id}&at=${at}`
    setLink('')
    // opened within the click, or the browser would block it; the studio waits there for the slides
    const tab = to ? null : window.open(url, '_blank')
    const c = channel(() => undefined)
    const say = (text: string) => {
      onBusy(text)
      c.say({ t: 'step', set: id, text })
    }
    try {
      say('ছবি তৈরি হচ্ছে…')
      const items = await make(canvas, say)
      if (!items.length) throw new Error('পাঠানোর মতো কোনো ছবি নেই।')
      await saveSet({ id, kind, title, canvas, at: Date.now(), items })
      if (to) {
        onBusy('স্টুডিওতে বসানো হচ্ছে…')
        await addTo(to.id, id)
        onDone(`“${to.name}” প্রজেক্টের টাইমলাইনের শেষে বসেছে। স্টুডিওর ট্যাবে যান।`)
      } else if (tab) onDone('ভিডিও স্টুডিওর নতুন ট্যাবে পাঠানো হয়েছে।')
      else {
        setLink(url)
        onDone('ছবি তৈরি। ব্রাউজার নতুন ট্যাব আটকে দিয়েছে, নিচের “স্টুডিও খুলুন” চাপুন।')
      }
    } catch (e) {
      const text = e instanceof DOMException && e.name === 'QuotaExceededError' ? 'ব্রাউজারে জায়গা নেই। জায়গা খালি করে আবার চেষ্টা করুন।' : e instanceof Error && e.message ? e.message : 'স্টুডিওতে পাঠানো যায়নি।'
      c.say({ t: 'failed', set: id, text })
      onError(text)
    } finally {
      c.close()
      onBusy('')
    }
  }

  return (
    <div className="rounded-xl border border-brand-200 bg-brand-50 p-3" data-testid="to-studio">
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" onClick={() => void send()} disabled={disabled} data-testid="to-studio-new">
          <IconMovie className="w-4 h-4" /> ভিডিও স্টুডিওতে নিন
        </Button>
        {sizes && (
          <div className="flex gap-1" role="group" aria-label="ভিডিওর মাপ">
            {SIZES.map((s) => (
              <button
                key={s.id}
                type="button"
                aria-pressed={canvas === s.id}
                onClick={() => {
                  setCanvas(s.id)
                  localStorage.setItem(KEY, s.id)
                }}
                className={`rounded-full px-2.5 py-1 text-[12px] border ${canvas === s.id ? 'bg-white border-brand-600 text-brand-700 font-semibold' : 'border-neutral-200 bg-white text-neutral-700'}`}
                data-testid={`to-studio-${s.id}`}
              >
                {s.label}
              </button>
            ))}
          </div>
        )}
        {link && (
          <a href={link} target="_blank" rel="noreferrer" className="text-[13px] font-semibold text-brand-700 underline" onClick={() => setLink('')}>
            স্টুডিও খুলুন
          </a>
        )}
      </div>
      {open.map((p) => (
        <button key={p.id} type="button" disabled={disabled} onClick={() => void send(p)} className="mt-2 block max-w-full truncate text-left text-[12.5px] text-brand-700 underline disabled:opacity-60" data-testid="to-studio-open">
          খোলা প্রজেক্টে যোগ করুন: {p.name}
        </button>
      ))}
      <p className="mt-1.5 text-[11.5px] text-neutral-600">
        {kind === 'carousel' ? 'নতুন ট্যাবে প্রজেক্ট খোলে, স্লাইডগুলো ক্রম অনুযায়ী টাইমলাইনে বসে। প্রতিটি পড়ার মতো সময় থাকে।' : 'নতুন ট্যাবে প্রজেক্ট খোলে, কার্ডটি টাইমলাইনে বসে।'} কিছুই সার্ভারে যায় না।
      </p>
    </div>
  )
}
