/** r77 — small parts shared by "সোশ্যালে দিন" and the সোশ্যাল page. */
import { useState } from 'react'
import { describeError } from '../../lib/api'
import { SocialApi, bnWhen, type SoAccount, type SoPlatform, type SoPost } from '../../lib/social'
import { IconBrandFacebook, IconCamera, IconCheck } from '../Icon'
import { Badge, Button } from '../ui'

export const PLATFORM_LABEL: Record<SoPlatform, string> = { facebook: 'ফেসবুক', instagram: 'ইনস্টাগ্রাম' }

export function PlatformMark({ p, className = 'w-4 h-4' }: { p: SoPlatform; className?: string }) {
  return p === 'facebook' ? <IconBrandFacebook className={`${className} text-blue-600`} /> : <IconCamera className={`${className} text-pink-600`} />
}

export function Avatar({ src, p, name }: { src: string; p: SoPlatform; name: string }) {
  const [bad, setBad] = useState(false)
  return (
    <span className="relative shrink-0">
      {src && !bad ? (
        <img src={src} alt="" onError={() => setBad(true)} className="w-9 h-9 rounded-full object-cover bg-neutral-100" />
      ) : (
        <span className="w-9 h-9 rounded-full bg-neutral-200 text-neutral-600 text-[14px] font-semibold flex items-center justify-center" aria-hidden="true">{Array.from(name)[0]}</span>
      )}
      <span className="absolute -right-1 -bottom-1 rounded-full bg-white p-0.5 shadow-sm">
        <PlatformMark p={p} className="w-3 h-3" />
      </span>
    </span>
  )
}

/** Accounts to tick. */
export function AccountPicks({ accounts, value, onChange, blocked }: { accounts: SoAccount[]; value: number[]; onChange: (v: number[]) => void; blocked?: (a: SoAccount) => string }) {
  return (
    <ul className="grid sm:grid-cols-2 gap-2">
      {accounts.map((a) => {
        const why = blocked?.(a) || (a.status === 'expired' ? 'সংযোগের মেয়াদ শেষ, আবার যোগ করতে হবে' : '')
        const on = value.includes(a.id) && !why
        return (
          <li key={a.id}>
            <button
              type="button"
              role="checkbox"
              aria-checked={on}
              disabled={!!why}
              data-testid={`so-acc-${a.platform}`}
              onClick={() => onChange(on ? value.filter((x) => x !== a.id) : [...value, a.id])}
              className={`w-full min-h-[52px] flex items-center gap-2.5 rounded-xl border-2 px-2.5 py-2 text-left disabled:opacity-60 ${on ? 'border-brand-600 bg-brand-50' : 'border-neutral-200 bg-white'}`}
            >
              <Avatar src={a.avatar} p={a.platform} name={a.name} />
              <span className="min-w-0 flex-1">
                <span className="block text-[13.5px] font-semibold text-neutral-900 truncate">{a.name}</span>
                <span className="block text-[11.5px] text-neutral-500 leading-snug">{why || (a.handle ? `@${a.handle}` : PLATFORM_LABEL[a.platform])}</span>
              </span>
              <span className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${on ? 'bg-brand-600 border-brand-600 text-white' : 'border-neutral-300'}`}>{on && <IconCheck className="w-3.5 h-3.5" />}</span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}

export function PostStatus({ p }: { p: SoPost }) {
  if (p.status === 'posted') return <Badge tone={p.comment_status === 'failed' ? 'amber' : 'emerald'}>{p.comment_status === 'failed' ? 'পোস্ট হয়েছে, কমেন্ট যায়নি' : p.comment_status === 'pending' ? 'পোস্ট হয়েছে, কমেন্ট যাচ্ছে' : p.comment_status === 'done' ? 'পোস্ট ও কমেন্ট হয়েছে' : 'পোস্ট হয়েছে'}</Badge>
  if (p.status === 'failed') return <Badge tone="red">পোস্ট হয়নি</Badge>
  if (p.status === 'missed') return <Badge tone="red">সময় পেরিয়ে গেছে</Badge>
  if (p.status === 'cancelled') return <Badge>বাতিল</Badge>
  return <Badge tone={p.attempts ? 'amber' : 'blue'}>{p.attempts ? 'আবার চেষ্টা হবে' : 'অপেক্ষায়'}</Badge>
}

/** One account's answer: where it stands, why it failed, and the button that fixes it. */
export function PostLine({ p, onChange, showAccount = true }: { p: SoPost; onChange: (p: SoPost) => void; showAccount?: boolean }) {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const act = async (action: 'retry' | 'retry_comment') => {
    setBusy(true)
    setErr('')
    try {
      onChange(await SocialApi.act(p.id, { action }))
      const r = await SocialApi.run(p.batch)
      const mine = r.items.find((x) => x.id === p.id)
      if (mine) onChange(mine)
    } catch (e) {
      setErr(describeError(e).message)
    } finally {
      setBusy(false)
    }
  }
  const why = p.status === 'posted' ? (p.comment_status === 'done' ? '' : p.comment_error) : p.error
  const waiting = p.status === 'queued' && p.attempts > 0
  return (
    <div data-testid="so-line">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <PlatformMark p={p.platform} />
        {showAccount && <span className="text-[13.5px] font-semibold text-neutral-900 break-words min-w-0">{p.account}</span>}
        <PostStatus p={p} />
        {p.url && (
          <a href={p.url} target="_blank" rel="noreferrer" className="text-[12.5px] font-semibold text-brand-700 underline py-1">
            পোস্ট দেখুন
          </a>
        )}
      </div>
      {why && <p className="text-[12px] text-neutral-600 mt-1 break-words leading-relaxed">{why}{waiting ? ` পরের চেষ্টা: ${bnWhen(p.next_try)}।` : ''}</p>}
      {err && <p className="text-[12px] text-red-600 mt-1">{err}</p>}
      {(p.status === 'failed' || p.status === 'missed' || waiting) && (
        <Button size="sm" variant="secondary" className="mt-1.5 min-h-[36px]" disabled={busy} onClick={() => act('retry')} data-testid="so-retry">
          {busy ? 'পাঠানো হচ্ছে…' : p.status === 'missed' ? 'এখন দিন' : 'আবার চেষ্টা'}
        </Button>
      )}
      {p.status === 'posted' && p.comment_status === 'failed' && (
        <Button size="sm" variant="secondary" className="mt-1.5 min-h-[36px]" disabled={busy} onClick={() => act('retry_comment')} data-testid="so-retry-comment">
          {busy ? 'পাঠানো হচ্ছে…' : 'শুধু কমেন্ট আবার দিন'}
        </Button>
      )}
    </div>
  )
}
