/**
 * r63 — publish flow helpers for the news editor:
 *  - SEO checklist (green / yellow) next to the publish button
 *  - empty "[এখানে …]" slot finder (blocks publishing)
 *  - SEO title / meta drafts when they are empty
 *  - Google result and Facebook share previews
 *  - the "প্রকাশ করবেন?" confirmation sheet
 *  - a phone-size preview of the news
 */
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Button } from '../ui'
import { drawShareCard } from '../../lib/shareImage'

const bn = (n: number | string) => String(n).replace(/[0-9]/g, (d) => '০১২৩৪৫৬৭৮৯'[Number(d)])
/** Letters as a reader counts them (Bengali vowel signs are code points of their own). */
export const charLen = (s: string) => [...s.trim()].length

export const SEO_TITLE_MAX = 60
export const META_MIN = 120
export const META_MAX = 155

function plain(html: string) {
  const d = document.createElement('div')
  d.innerHTML = html
  // Blocks carry their data in attributes; their rendered text is real reader text and stays.
  return (d.textContent || '').replace(/\s+/g, ' ').trim()
}

// ---------------------------------------------------------------------------
// Empty slots
// ---------------------------------------------------------------------------
/** "[এখানে ছবি]", "[লিংক দিন]", "[নাম]", "XXX" … left in the text. Shortcodes like [meeha_interview id=3] are not slots. */
export function findPlaceholders(html: string, title = ''): string[] {
  const text = `${title}\n${plain(html)}`
  const out = new Set<string>()
  for (const m of text.matchAll(/\[[^[\]\n]{1,80}\]/g)) {
    const s = m[0]
    if (/[\u0980-\u09FF]/.test(s) || /\b(todo|tbd|here|insert|link|photo|name|xx+)\b/i.test(s)) out.add(s)
  }
  for (const m of text.matchAll(/(?:^|[\s(])((?:XXX+|xxx+|এখানে লিখুন))(?=[\s).,।]|$)/g)) out.add(m[1])
  return [...out].slice(0, 12)
}

// ---------------------------------------------------------------------------
// SEO checklist
// ---------------------------------------------------------------------------
export interface SeoInput {
  title: string
  seoTitle: string
  seoDescription: string
  content: string
  featuredImage: string | null
  featuredAlt: string
  categoryId: number
  tags: string[]
  /** host of the site, e.g. meeha.news */
  siteHost: string
}

export type CheckState = 'ok' | 'warn'
export interface SeoCheck {
  k: string
  label: string
  state: CheckState
  hint: string
}

export function internalLinks(html: string, siteHost: string) {
  const d = document.createElement('div')
  d.innerHTML = html
  const host = siteHost.replace(/^www\./, '')
  let n = 0
  d.querySelectorAll('a[href]').forEach((a) => {
    const href = a.getAttribute('href') || ''
    if (href.startsWith('/') && !href.startsWith('//')) n++
    else {
      try {
        const h = new URL(href).host.replace(/^www\./, '')
        if (h === host || h.endsWith('.' + host)) n++
      } catch {
        /* not a link */
      }
    }
  })
  // A "সম্পর্কিত খবর" block is an internal link too.
  n += d.querySelectorAll('.m-nb-related a').length
  return n
}

export function seoChecks(i: SeoInput): SeoCheck[] {
  const t = i.seoTitle.trim() || i.title.trim()
  const tl = charLen(t)
  const ml = charLen(i.seoDescription)
  const links = internalLinks(i.content, i.siteHost)
  return [
    {
      k: 'title',
      label: 'শিরোনাম ৬০ অক্ষরের মধ্যে',
      state: tl > 0 && tl <= SEO_TITLE_MAX ? 'ok' : 'warn',
      hint: tl ? `এখন ${bn(tl)} অক্ষর${i.seoTitle.trim() ? ' (এসইও টাইটেল)' : ''}` : 'শিরোনাম নেই',
    },
    {
      k: 'meta',
      label: 'মেটা ডিসক্রিপশন ১২০–১৫৫ অক্ষর',
      state: ml >= META_MIN && ml <= META_MAX ? 'ok' : 'warn',
      hint: ml ? `এখন ${bn(ml)} অক্ষর` : 'খালি — প্রকাশের আগে খসড়া বসানো যাবে',
    },
    {
      k: 'image',
      label: 'ফিচার ছবি ও তার অল্ট টেক্সট',
      state: i.featuredImage && i.featuredAlt.trim() ? 'ok' : 'warn',
      hint: !i.featuredImage ? 'ফিচার ছবি নেই' : i.featuredAlt.trim() ? 'আছে' : 'অল্ট খালি — সংরক্ষণে শিরোনাম থেকে বসবে',
    },
    {
      k: 'link',
      label: 'অন্তত একটি মিহার ভেতরের লিংক',
      state: links > 0 ? 'ok' : 'warn',
      hint: links ? `${bn(links)}টি লিংক` : 'লেখায় মিহার অন্য খবরের লিংক বা “সম্পর্কিত খবর” ব্লক দিন',
    },
    {
      k: 'cat',
      label: 'ক্যাটেগরি ও ট্যাগ',
      state: i.categoryId && i.tags.length ? 'ok' : 'warn',
      hint: !i.categoryId ? 'ক্যাটেগরি বাছুন' : i.tags.length ? `${bn(i.tags.length)}টি ট্যাগ` : 'অন্তত একটি ট্যাগ দিন',
    },
  ]
}

export function SeoChecklist({ checks, compact = false }: { checks: SeoCheck[]; compact?: boolean }) {
  const ok = checks.filter((c) => c.state === 'ok').length
  return (
    <div data-testid="seo-checklist">
      <p className="flex items-center justify-between text-[12.5px] font-semibold text-neutral-700 mb-1.5">
        এসইও চেকলিস্ট
        <span className={`text-[11.5px] rounded-full px-2 py-0.5 ${ok === checks.length ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-800'}`}>
          {bn(ok)}/{bn(checks.length)}
        </span>
      </p>
      <ul className="grid gap-1">
        {checks.map((c) => (
          <li key={c.k} className="flex items-start gap-2 text-[12.5px] leading-snug">
            <span
              aria-hidden
              className={`mt-[3px] shrink-0 w-3.5 h-3.5 rounded-full ${c.state === 'ok' ? 'bg-emerald-500' : 'bg-amber-400'}`}
            />
            <span className="min-w-0">
              <span className="text-neutral-800">{c.label}</span>
              <span className="sr-only">{c.state === 'ok' ? ' — ঠিক আছে' : ' — দেখে নিন'}</span>
              {!compact && <span className="block text-[11.5px] text-neutral-500">{c.hint}</span>}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

// ---------------------------------------------------------------------------
// SEO drafts
// ---------------------------------------------------------------------------
function cutWords(s: string, max: number) {
  const chars = [...s.trim()]
  if (chars.length <= max) return s.trim()
  const head = chars.slice(0, max).join('')
  const sp = head.lastIndexOf(' ')
  return (sp > max * 0.6 ? head.slice(0, sp) : head).replace(/[\s,;:।\-–—]+$/, '')
}

/** A short headline for search results, when the headline itself is too long. */
export function draftSeoTitle(title: string) {
  return cutWords(title.replace(/\s+/g, ' '), SEO_TITLE_MAX)
}

/** 120–155 letters from the summary, else the first sentences of the text. */
export function draftMeta(summary: string, html: string) {
  const src = (summary.trim() ? summary : plain(html)).replace(/\s+/g, ' ').trim()
  if (!src) return ''
  const sentences = src.split(/(?<=[।!?.])\s+/)
  let out = ''
  for (const s of sentences) {
    const next = out ? `${out} ${s}` : s
    if (charLen(next) > META_MAX) break
    out = next
    if (charLen(out) >= META_MIN) break
  }
  if (charLen(out) < META_MIN) out = cutWords(src, META_MAX - 1)
  if (charLen(out) < charLen(src) && !/[।!?.]$/.test(out)) out += '…'
  return out
}

// ---------------------------------------------------------------------------
// Previews
// ---------------------------------------------------------------------------
export function GooglePreview({ title, desc, url }: { title: string; desc: string; url: string }) {
  let crumb = url
  try {
    const u = new URL(url)
    crumb = [u.host, ...decodeURIComponent(u.pathname).split('/').filter(Boolean)].join(' › ')
  } catch {
    /* draft without link */
  }
  return (
    <div className="rounded-xl border border-neutral-200 bg-white p-3.5" data-testid="google-preview" style={{ fontFamily: 'Arial, "Noto Sans Bengali", sans-serif' }}>
      <div className="flex items-center gap-2 mb-1">
        <span className="w-7 h-7 rounded-full bg-brand-600 text-white text-[11px] font-bold flex items-center justify-center">মি</span>
        <span className="min-w-0">
          <span className="block text-[13px] text-[#202124] leading-tight">মিহা নিউজ</span>
          <span className="block text-[11.5px] text-[#4d5156] truncate leading-tight">{crumb}</span>
        </span>
      </div>
      <p className="text-[18px] leading-snug text-[#1a0dab] line-clamp-2 break-words">{title || 'শিরোনাম'}</p>
      <p className="text-[13px] leading-snug text-[#4d5156] mt-0.5 line-clamp-2 break-words">{desc || 'মেটা ডিসক্রিপশন খালি — গুগল লেখা থেকে নিজে কিছু অংশ বেছে নেবে।'}</p>
    </div>
  )
}

export function FacebookPreview({ image, title, desc, host }: { image: string | null; title: string; desc: string; host: string }) {
  return (
    <div className="rounded-xl border border-neutral-200 bg-[#f0f2f5] overflow-hidden" data-testid="fb-preview" style={{ fontFamily: 'Helvetica, Arial, "Noto Sans Bengali", sans-serif' }}>
      <div className="aspect-[1200/630] bg-neutral-200">
        {image ? <img src={image} alt="" className="w-full h-full object-cover" /> : <div className="w-full h-full flex items-center justify-center text-[12px] text-neutral-500">শেয়ার ছবি নেই</div>}
      </div>
      <div className="px-3 py-2">
        <p className="text-[11.5px] uppercase text-[#65676b] tracking-wide">{host.toUpperCase()}</p>
        <p className="text-[15px] font-semibold text-[#050505] leading-snug line-clamp-2">{title || 'শিরোনাম'}</p>
        {desc && <p className="text-[13px] text-[#65676b] leading-snug line-clamp-1">{desc}</p>}
      </div>
    </div>
  )
}

/** The share picture as it will be drawn (featured image + headline + logo), for the previews. */
export function useShareDraft(inp: { title: string; category: string; image: string | null }, on: boolean, existing: string | null) {
  const [url, setUrl] = useState<string | null>(existing)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (!on || !inp.image || !inp.title.trim()) return
    let gone = false
    setBusy(true)
    drawShareCard(inp)
      .then((c) => {
        if (!gone) setUrl(c.toDataURL('image/jpeg', 0.8))
      })
      .catch(() => {
        /* keep the stored one */
      })
      .finally(() => !gone && setBusy(false))
    return () => {
      gone = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on, inp.title, inp.category, inp.image])
  return { url: url || existing || inp.image, busy }
}

// ---------------------------------------------------------------------------
// Sheets
// ---------------------------------------------------------------------------
function Sheet({ title, onClose, children, wide = false, testId }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean; testId?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', k)
    ref.current?.focus()
    return () => document.removeEventListener('keydown', k)
  }, [onClose])
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 sm:px-4" onClick={onClose}>
      <div
        ref={ref}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        data-testid={testId}
        onClick={(e) => e.stopPropagation()}
        className={`bg-white w-full ${wide ? 'sm:max-w-2xl' : 'sm:max-w-md'} max-h-[92vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl shadow-xl outline-none`}
      >
        <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 border-b border-neutral-100 sticky top-0 bg-white z-10">
          <h2 className="text-[15.5px] font-semibold text-neutral-900">{title}</h2>
          <button onClick={onClose} aria-label="বন্ধ করুন" className="w-9 h-9 -mr-2 rounded-full text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700 flex items-center justify-center">
            <svg xmlns="http://www.w3.org/2000/svg" width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
              <path d="M18 6l-12 12" />
              <path d="M6 6l12 12" />
            </svg>
          </button>
        </div>
        <div className="p-4 sm:p-5">{children}</div>
      </div>
    </div>
  )
}

export interface ConfirmProps {
  isUpdate: boolean
  title: string
  category: string
  tags: string[]
  scheduledFor?: string
  checks: SeoCheck[]
  placeholders: string[]
  seoTitle: string
  seoDescription: string
  onSeoTitle: (v: string) => void
  onSeoDescription: (v: string) => void
  draftTitle: string
  draftDesc: string
  url: string
  host: string
  share: { url: string | null; busy: boolean }
  busy: boolean
  onConfirm: () => void
  onClose: () => void
}

export function PublishConfirm(p: ConfirmProps) {
  const blocked = p.placeholders.length > 0
  const warn = p.checks.filter((c) => c.state === 'warn').length
  const showTitle = p.seoTitle.trim() || p.title
  const showDesc = p.seoDescription.trim()
  return (
    <Sheet title={p.isUpdate ? 'হালনাগাদ প্রকাশ করবেন?' : 'প্রকাশ করবেন?'} onClose={p.onClose} wide testId="publish-confirm">
      <div className="rounded-xl bg-neutral-50 ring-1 ring-neutral-200 px-3.5 py-3 mb-4">
        <p className="text-[11.5px] text-neutral-500 mb-0.5">শিরোনাম</p>
        <p className="text-[16px] font-semibold text-neutral-900 leading-snug break-words">{p.title}</p>
        <p className="text-[12.5px] text-neutral-600 mt-1.5">
          ক্যাটেগরি: <b className="font-semibold">{p.category || 'নেই'}</b>
          {p.tags.length > 0 && <> · ট্যাগ: {p.tags.slice(0, 5).join(', ')}{p.tags.length > 5 ? ' …' : ''}</>}
        </p>
        {p.scheduledFor && <p className="text-[12.5px] text-blue-700 mt-1">নির্ধারিত সময়: {p.scheduledFor}</p>}
      </div>

      {blocked && (
        <div className="rounded-xl bg-red-50 ring-1 ring-red-200 px-3.5 py-3 mb-4" role="alert" data-testid="placeholder-block">
          <p className="text-[13.5px] font-semibold text-red-800">লেখায় খালি ঘর রয়ে গেছে — আগে পূরণ করুন</p>
          <ul className="mt-1.5 flex flex-wrap gap-1.5">
            {p.placeholders.map((s) => (
              <li key={s} className="rounded-md bg-white ring-1 ring-red-200 px-2 py-0.5 text-[12.5px] text-red-800 break-all">{s}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid sm:grid-cols-2 gap-4 mb-4">
        <div className="min-w-0">
          <SeoChecklist checks={p.checks} />
          {warn > 0 && !blocked && <p className="text-[11.5px] text-amber-800 mt-2">হলুদগুলো প্রকাশ আটকায় না, তবে ঠিক করলে গুগল ও ফেসবুকে খবরটি ভালো দেখাবে।</p>}
        </div>
        <div className="min-w-0 grid gap-2.5">
          <label className="block">
            <span className="flex justify-between text-[12px] font-medium text-neutral-600 mb-1">
              এসইও টাইটেল
              <span className={charLen(showTitle) > SEO_TITLE_MAX ? 'text-amber-700' : 'text-neutral-400'}>{bn(charLen(showTitle))}/{bn(SEO_TITLE_MAX)}</span>
            </span>
            <input className="w-full rounded-lg border border-neutral-200 px-3 py-2 text-[13.5px] min-h-[44px]" value={p.seoTitle} placeholder={p.title} onChange={(e) => p.onSeoTitle(e.target.value)} />
          </label>
          <label className="block">
            <span className="flex justify-between text-[12px] font-medium text-neutral-600 mb-1">
              মেটা ডিসক্রিপশন
              <span className={charLen(p.seoDescription) < META_MIN || charLen(p.seoDescription) > META_MAX ? 'text-amber-700' : 'text-emerald-700'}>{bn(charLen(p.seoDescription))}/{bn(META_MAX)}</span>
            </span>
            <textarea className="w-full rounded-lg border border-neutral-200 px-3 py-2 text-[13.5px]" rows={3} value={p.seoDescription} onChange={(e) => p.onSeoDescription(e.target.value)} />
          </label>
          {(!p.seoDescription.trim() && p.draftDesc) || (charLen(p.title) > SEO_TITLE_MAX && !p.seoTitle.trim() && p.draftTitle) ? (
            <button
              type="button"
              data-testid="seo-draft-fill"
              onClick={() => {
                if (!p.seoDescription.trim() && p.draftDesc) p.onSeoDescription(p.draftDesc)
                if (!p.seoTitle.trim() && charLen(p.title) > SEO_TITLE_MAX && p.draftTitle) p.onSeoTitle(p.draftTitle)
              }}
              className="justify-self-start rounded-lg bg-blue-50 text-blue-800 ring-1 ring-blue-100 px-3 py-2 text-[12.5px] font-medium min-h-[40px]"
            >
              ✨ খসড়া বসান (দেখে নিয়ে বদলাতে পারবেন)
            </button>
          ) : null}
        </div>
      </div>

      <div className="grid sm:grid-cols-2 gap-4 mb-5">
        <div className="min-w-0">
          <p className="text-[12px] font-semibold text-neutral-600 mb-1.5">গুগলে যেমন দেখাবে</p>
          <GooglePreview title={showTitle} desc={showDesc} url={p.url} />
        </div>
        <div className="min-w-0">
          <p className="text-[12px] font-semibold text-neutral-600 mb-1.5">ফেসবুকে শেয়ার করলে {p.share.busy && <span className="font-normal text-neutral-400">· ছবি তৈরি হচ্ছে…</span>}</p>
          <FacebookPreview image={p.share.url} title={showTitle} desc={showDesc} host={p.host} />
        </div>
      </div>

      <div className="flex flex-col-reverse sm:flex-row gap-2 sm:justify-end sticky bottom-0 bg-white pt-2 -mb-1">
        <Button variant="secondary" onClick={p.onClose}>ফিরে গিয়ে ঠিক করি</Button>
        <Button variant="publish" onClick={p.onConfirm} disabled={blocked || p.busy} data-testid="publish-confirm-yes">
          {p.busy ? 'হচ্ছে…' : blocked ? 'খালি ঘর পূরণ না করে প্রকাশ হবে না' : p.isUpdate ? 'হ্যাঁ, হালনাগাদ প্রকাশ করুন' : 'হ্যাঁ, প্রকাশ করুন'}
        </Button>
      </div>
    </Sheet>
  )
}

/** The news at phone width, drawn with the site's own block renderer. */
export function MobilePreview({ title, topic, image, imageAlt, html, onClose }: { title: string; topic: string; image: string | null; imageAlt: string; html: string; onClose: () => void }) {
  const body = useRef<HTMLDivElement>(null)
  const [w, setW] = useState(390)
  useEffect(() => {
    const el = body.current
    if (!el) return
    el.innerHTML = html
    const nb = (window as unknown as { MeehaNB?: { hydrate: (r: Element) => void } }).MeehaNB
    try {
      nb?.hydrate(el)
    } catch {
      /* preview only */
    }
  }, [html, w])
  return (
    <Sheet title="মোবাইলে যেমন দেখাবে" onClose={onClose} wide testId="mobile-preview">
      <div className="flex justify-center gap-1.5 mb-3">
        {[360, 390, 414].map((x) => (
          <button key={x} type="button" onClick={() => setW(x)} className={`px-3 py-1.5 rounded-full text-[12px] font-medium ${w === x ? 'bg-neutral-900 text-white' : 'bg-neutral-100 text-neutral-600'}`}>
            {bn(x)} px
          </button>
        ))}
      </div>
      <div className="mx-auto rounded-[28px] border-[10px] border-neutral-900 bg-white overflow-hidden shadow-lg max-w-full" style={{ width: w + 20 }}>
        <div className="h-[70vh] overflow-y-auto overflow-x-hidden mobile-preview-page" style={{ width: '100%' }}>
          <div className="px-4 pt-4 pb-8" style={{ fontFamily: '"Noto Serif Bengali", "SolaimanLipi", serif', fontSize: 18, lineHeight: 1.75, color: '#111' }}>
            {topic && <p style={{ color: '#b91c1c', fontSize: 13, fontWeight: 700, margin: '0 0 6px' }}>{topic}</p>}
            <h1 style={{ fontSize: 24, lineHeight: 1.35, fontWeight: 700, margin: '0 0 12px' }}>{title || 'শিরোনাম'}</h1>
            {image && <img src={image} alt={imageAlt} style={{ width: '100%', aspectRatio: '16/9', objectFit: 'cover', borderRadius: 6, margin: '0 0 14px' }} />}
            <div ref={body} className="mobile-preview-body" />
          </div>
        </div>
      </div>
      <p className="text-[11.5px] text-neutral-400 text-center mt-2">আনুমানিক চেহারা — সাইটের থিমের ফন্ট ও বিজ্ঞাপন এখানে নেই। ব্লকগুলো সাইটের নিজের নকশায় দেখানো হয়েছে।</p>
    </Sheet>
  )
}
