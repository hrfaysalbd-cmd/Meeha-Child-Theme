/**
 * r52 (Hafiz) — two studio tools:
 *
 * - TeaserSection ("শুরুতে হাইলাইট"): instead of an intro, two or three peak moments of the news
 *   (a few seconds each) are copied to the very start, each joined to the next with a quick
 *   animation and a small "হাইলাইট" tag, then the news plays from its beginning.
 * - BleepSection ("গালি ঢাকুন"): where someone swears, a sound effect plays and the voice drops
 *   to about 5% for exactly that stretch.
 *
 * Both take source seconds of the main video; mark the start and end while the preview plays
 * (buttons here, or H / B on the keyboard).
 */
import { useState } from 'react'
import { BLEEP_SOUNDS, LIMITS, TRANSITIONS, type Bleep, type BleepSound, type EditConfig, type TransitionId } from '../../lib/videoEdit/config'
import { scheduleBleep } from '../../lib/videoEdit/bleep'
import { bnClock } from '../../lib/videoEdit/motion'
import { bnNumber } from '../ui'
import { IconChevronDown, IconPlayerPlay, IconPlus, IconTrash } from '../Icon'
import { Section, Slider, SwitchRow, TimeField } from './StudioFields'
import type { Setter } from './StudioPanels'

const r1 = (v: number) => Math.round(v * 10) / 10
const r2 = (v: number) => Math.round(v * 100) / 100

const TEASER_JOINS: TransitionId[] = ['zoom', 'flash', 'slide', 'wipe', 'dip', 'st-tri', 'st-logo', 'st-glitch', 'none']
const TAG_PRESETS = ['হাইলাইট', 'দেখুন ভিডিওতে', 'এক নজরে', 'সবচেয়ে আলোচিত']

const markBtn = 'flex-1 min-w-[140px] flex items-center justify-center gap-1.5 rounded-xl border py-2.5 text-[12.5px] font-semibold disabled:opacity-45'

function Trash({ onClick, label = 'সরান' }: { onClick: () => void; label?: string }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} className="text-red-500 hover:text-red-700 p-1">
      <IconTrash className="w-4 h-4" />
    </button>
  )
}

export function TeaserSection({
  cfg,
  set,
  range,
  playhead,
  onPreview,
}: {
  cfg: EditConfig
  set: Setter
  range: { start: number; end: number }
  playhead: () => number | null
  /** Plays highlight `i` (0-based) in the preview. */
  onPreview: (i: number) => void
}) {
  const [start, setStart] = useState<number | null>(null)
  const items = cfg.teaser.items
  const full = items.length >= LIMITS.teasers
  const total = items.reduce((n, x) => n + x.to - x.from, 0)
  const here = () => {
    const p = playhead()
    return p === null ? null : r1(Math.max(0, Math.min(p, range.end)))
  }
  const update = (i: number, patch: Partial<{ from: number; to: number }>) =>
    set((c) => ({ ...c, teaser: { ...c.teaser, items: c.teaser.items.map((x, j) => (j === i ? { ...x, ...patch } : x)) } }))
  const move = (i: number, d: -1 | 1) =>
    set((c) => {
      const list = c.teaser.items.slice()
      const j = i + d
      if (j < 0 || j >= list.length) return c
      ;[list[i], list[j]] = [list[j], list[i]]
      return { ...c, teaser: { ...c.teaser, items: list } }
    })
  function add(from: number, to: number) {
    const a = Math.min(from, to)
    let b = Math.max(from, to)
    if (b - a < 0.5) b = Math.min(range.end, a + 3)
    b = Math.min(b, a + 15)
    set((c) => ({ ...c, teaser: { ...c.teaser, items: [...c.teaser.items, { from: r1(a), to: r1(b) }].slice(0, LIMITS.teasers) } }))
  }

  return (
    <Section
      title="শুরুতে হাইলাইট (ইন্ট্রোর বদলে)"
      hint="ভিডিওর সেরা ২–৩টা মুহূর্ত কয়েক সেকেন্ড করে একেবারে শুরুতে দেখান। প্রিভিউ চালিয়ে মুহূর্তের শুরুতে ① চাপুন, শেষে ② চাপুন। অংশটি কপি হয়ে সামনে বসবে, অ্যানিমেশন দিয়ে পরেরটার সাথে জুড়ে যাবে। কিবোর্ডে H দুবার চাপলেও হয়।"
    >
      <div data-testid="teaser">
        {cfg.intro.id !== 'none' && (
          <div className="mb-2 rounded-lg bg-amber-50 border border-amber-200 px-2.5 py-2 text-[11.5px] text-amber-900 flex items-center gap-2 flex-wrap">
            <span className="flex-1 min-w-[160px]">ইন্ট্রো চালু আছে, তাই হাইলাইট ইন্ট্রোর পরে আসবে।</span>
            <button type="button" className="px-2 py-1 rounded-md bg-white border border-amber-300 font-medium" onClick={() => set((c) => ({ ...c, intro: { ...c.intro, id: 'none' } }))} data-testid="teaser-intro-off">
              ইন্ট্রো বন্ধ করুন
            </button>
          </div>
        )}
        <div className="flex gap-2 flex-wrap">
          <button
            type="button"
            disabled={full}
            onClick={() => {
              const p = here()
              if (p !== null) setStart(p)
            }}
            className={`${markBtn} ${start !== null ? 'border-orange-400 bg-orange-50 text-orange-800' : 'border-dashed border-neutral-300 bg-neutral-50 text-neutral-700'}`}
            data-testid="teaser-mark-start"
          >
            ① শুরু এখানে{start !== null ? ` (${bnClock(start, true)})` : ''}
          </button>
          <button
            type="button"
            disabled={full || start === null}
            onClick={() => {
              const p = here()
              if (p === null || start === null) return
              add(start, p)
              setStart(null)
            }}
            className={`${markBtn} border-orange-500 bg-orange-500 text-white`}
            data-testid="teaser-add"
          >
            <IconPlus className="w-4 h-4" />② শেষ এখানে, সামনে যোগ করুন
          </button>
        </div>
        {start !== null && (
          <p className="text-[11.5px] text-orange-700 mt-1.5">
            শুরু ধরা হয়েছে {bnClock(start, true)}। এবার প্রিভিউ চালিয়ে শেষ জায়গায় ② চাপুন।{' '}
            <button type="button" className="underline" onClick={() => setStart(null)}>
              বাতিল
            </button>
          </p>
        )}

        {items.length > 0 && (
          <ol className="flex flex-col gap-2 mt-2.5">
            {items.map((x, i) => (
              <li key={i} className="rounded-xl border border-orange-200 bg-orange-50/40 p-2.5" data-testid="teaser-row">
                <div className="flex items-center gap-2 mb-2">
                  <span className="w-6 h-6 rounded-full bg-orange-500 text-white text-[12px] font-bold flex items-center justify-center">{bnNumber(i + 1)}</span>
                  <span className="text-[12.5px] font-medium text-neutral-800 flex-1">
                    {bnClock(x.from, true)} থেকে {bnClock(x.to, true)} · {bnNumber((x.to - x.from).toFixed(1))} সে.
                  </span>
                  <button type="button" className="p-1 text-neutral-600 hover:text-brand-700" aria-label="প্রিভিউতে দেখুন" title="প্রিভিউতে দেখুন" onClick={() => onPreview(i)} data-testid="teaser-play">
                    <IconPlayerPlay className="w-4 h-4" />
                  </button>
                  <button type="button" className="p-1 text-neutral-500 disabled:opacity-30 rotate-180" aria-label="আগে নিন" disabled={i === 0} onClick={() => move(i, -1)}>
                    <IconChevronDown className="w-4 h-4" />
                  </button>
                  <button type="button" className="p-1 text-neutral-500 disabled:opacity-30" aria-label="পরে নিন" disabled={i === items.length - 1} onClick={() => move(i, 1)}>
                    <IconChevronDown className="w-4 h-4" />
                  </button>
                  <Trash onClick={() => set((c) => ({ ...c, teaser: { ...c.teaser, items: c.teaser.items.filter((_, j) => j !== i) } }))} />
                </div>
                <div className="flex items-end gap-3 flex-wrap">
                  <TimeField label="কোথা থেকে" value={x.from} min={0} max={range.end} onChange={(v) => update(i, { from: v })} onPlayhead={() => { const p = here(); if (p !== null) update(i, { from: p }) }} />
                  <TimeField label="কোথা পর্যন্ত" value={x.to} min={0} max={range.end} onChange={(v) => update(i, { to: v })} onPlayhead={() => { const p = here(); if (p !== null) update(i, { to: p }) }} />
                </div>
              </li>
            ))}
          </ol>
        )}
        {items.length > 0 && (
          <p className="text-[11.5px] text-neutral-500 mt-1.5" data-testid="teaser-total">
            শুরুতে মোট {bnNumber(total.toFixed(1))} সেকেন্ড হাইলাইট, তারপর সংবাদ শুরু থেকে।{total > 12 ? ' ১০–১২ সেকেন্ডের বেশি হলে দর্শক অধৈর্য হতে পারে।' : ''}
          </p>
        )}

        <div className="mt-3">
          <p className="text-[12px] text-neutral-600 mb-1.5">হাইলাইটের পর জোড়া (অ্যানিমেশন)</p>
          <div className="flex flex-wrap gap-1.5" role="radiogroup" data-testid="teaser-join">
            {TEASER_JOINS.map((id) => {
              const t = TRANSITIONS.find((x) => x.id === id)
              return (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={cfg.teaser.join === id}
                  title={t?.hint}
                  onClick={() => set((c) => ({ ...c, teaser: { ...c.teaser, join: id } }))}
                  className={`rounded-lg border px-2 py-1 text-[11.5px] font-medium ${cfg.teaser.join === id ? 'border-orange-500 bg-orange-50 text-orange-800' : 'border-neutral-200 text-neutral-600'}`}
                >
                  {id === 'zoom' ? 'জুম + ঝলক (প্রস্তাবিত)' : id === 'none' ? 'সরাসরি কাট' : t?.name ?? id}
                </button>
              )
            })}
          </div>
        </div>
        <div className="mt-3">
          <label className="block">
            <span className="block text-[12px] text-neutral-600 mb-1">কোণের লেখা (খালি রাখলে লেখা থাকবে না)</span>
            <input
              value={cfg.teaser.tag}
              maxLength={LIMITS.teaserTag}
              onChange={(e) => set((c) => ({ ...c, teaser: { ...c.teaser, tag: e.target.value } }))}
              className="w-full rounded-lg border border-neutral-200 px-2.5 py-1.5 text-[13px]"
              data-testid="teaser-tag"
            />
          </label>
          <div className="flex flex-wrap gap-1 mt-1.5">
            {TAG_PRESETS.map((t) => (
              <button key={t} type="button" onClick={() => set((c) => ({ ...c, teaser: { ...c.teaser, tag: t } }))} className="text-[11px] px-2 py-0.5 rounded-full bg-neutral-100 text-neutral-700 hover:bg-neutral-200">
                {t}
              </button>
            ))}
          </div>
        </div>
        <SwitchRow label="ধীরে জুম-ইন" hint="হাইলাইট চলার সময় ছবি একটু একটু করে কাছে আসে, তাই কপি করা অংশও জীবন্ত লাগে।" checked={cfg.teaser.zoom} onChange={(v) => set((c) => ({ ...c, teaser: { ...c.teaser, zoom: v } }))} />
      </div>
    </Section>
  )
}

export function BleepSection({
  cfg,
  set,
  range,
  playhead,
  audioContext,
}: {
  cfg: EditConfig
  set: Setter
  range: { start: number; end: number }
  playhead: () => number | null
  audioContext: () => AudioContext | null
}) {
  const [start, setStart] = useState<number | null>(null)
  const [sound, setSound] = useState<BleepSound>(() => cfg.bleeps[cfg.bleeps.length - 1]?.sound ?? 'beep')
  const full = cfg.bleeps.length >= LIMITS.bleeps
  const here = () => {
    const p = playhead()
    return p === null ? null : r2(Math.max(0, Math.min(p, range.end)))
  }
  const update = (i: number, patch: Partial<Bleep>) => set((c) => ({ ...c, bleeps: c.bleeps.map((x, j) => (j === i ? { ...x, ...patch } : x)) }))
  function add(from: number, to: number) {
    const a = Math.min(from, to)
    let b = Math.max(from, to)
    if (b - a < 0.15) b = a + 0.7
    set((c) => ({ ...c, bleeps: [...c.bleeps, { from: r2(a), to: r2(Math.min(b, a + 30)), sound, vol: c.bleeps[c.bleeps.length - 1]?.vol ?? 0.6 }].sort((p, q) => p.from - q.from).slice(0, LIMITS.bleeps) }))
  }
  function listen(s: BleepSound, vol: number) {
    const ctx = audioContext()
    if (!ctx) return
    void ctx.resume().catch(() => undefined)
    scheduleBleep(ctx, ctx.destination, s, ctx.currentTime + 0.02, 0.8, vol)
  }

  return (
    <Section
      title="গালি / আপত্তিকর শব্দ ঢাকুন"
      hint="যেখানে গালি আছে, সেখানে শুধু সাউন্ড ইফেক্ট বাজবে। ওই সময় কণ্ঠ প্রায় শোনা যাবে না। প্রিভিউ চালিয়ে শব্দের শুরুতে ①, শেষে ② চাপুন। কিবোর্ডে B দুবার চাপলেও হয়।"
    >
      <div data-testid="bleeps">
        <div className="flex flex-wrap gap-1.5 mb-2" role="radiogroup" aria-label="কোন শব্দ বাজবে">
          {BLEEP_SOUNDS.map((b) => (
            <span key={b.id} className={`inline-flex items-center rounded-lg border text-[11.5px] font-medium ${sound === b.id ? 'border-fuchsia-500 bg-fuchsia-50 text-fuchsia-800' : 'border-neutral-200 text-neutral-600'}`}>
              <button type="button" role="radio" aria-checked={sound === b.id} title={b.hint} onClick={() => setSound(b.id)} className="px-2 py-1" data-testid={`bleep-sound-${b.id}`}>
                {b.name}
              </button>
              {b.id !== 'mute' && (
                <button type="button" aria-label={`${b.name} শুনুন`} onClick={() => listen(b.id, 0.6)} className="pr-1.5 pl-0.5 py-1 opacity-70 hover:opacity-100">
                  <IconPlayerPlay className="w-3 h-3" />
                </button>
              )}
            </span>
          ))}
        </div>
        <div className="flex gap-2 flex-wrap">
          <button
            type="button"
            disabled={full}
            onClick={() => {
              const p = here()
              if (p !== null) setStart(p)
            }}
            className={`${markBtn} ${start !== null ? 'border-fuchsia-400 bg-fuchsia-50 text-fuchsia-800' : 'border-dashed border-neutral-300 bg-neutral-50 text-neutral-700'}`}
            data-testid="bleep-mark-start"
          >
            ① গালির শুরু{start !== null ? ` (${bnClock(start, true)})` : ''}
          </button>
          <button
            type="button"
            disabled={full}
            onClick={() => {
              const p = here()
              if (p === null) return
              add(start ?? p, start === null ? p + 0.7 : p)
              setStart(null)
            }}
            className={`${markBtn} border-fuchsia-600 bg-fuchsia-600 text-white`}
            data-testid="bleep-add"
          >
            {start === null ? 'এখানে ০.৭ সে. ঢাকুন' : '② গালির শেষ, ঢাকুন'}
          </button>
        </div>
        <div className="mt-2">
          <Slider
            label="ঢাকা অংশে কণ্ঠ কতটা শোনা যাবে"
            value={cfg.bleepKeep}
            min={0}
            max={0.3}
            step={0.01}
            onChange={(v) => set((c) => ({ ...c, bleepKeep: v }))}
            format={(v) => (v <= 0 ? 'একদম না' : `${bnNumber(Math.round(v * 100))}%`)}
          />
        </div>
        {cfg.bleeps.length > 0 && (
          <div className="flex flex-col gap-2 mt-1.5">
            {cfg.bleeps.map((b, i) => (
              <div key={i} className="rounded-xl border border-fuchsia-200 bg-fuchsia-50/30 p-2.5" data-testid="bleep-row">
                <div className="flex items-end gap-3 flex-wrap">
                  <TimeField label="শুরু" value={b.from} min={0} max={range.end} onChange={(v) => update(i, { from: v })} onPlayhead={() => { const p = here(); if (p !== null) update(i, { from: p }) }} />
                  <TimeField label="শেষ" value={b.to} min={0} max={range.end} onChange={(v) => update(i, { to: v })} onPlayhead={() => { const p = here(); if (p !== null) update(i, { to: p }) }} />
                  <label className="block">
                    <span className="block text-[11.5px] text-neutral-500 mb-1">শব্দ</span>
                    <select value={b.sound} onChange={(e) => update(i, { sound: e.target.value as BleepSound })} className="rounded-lg border border-neutral-200 px-2 py-1.5 text-[12.5px] bg-white">
                      {BLEEP_SOUNDS.map((x) => (
                        <option key={x.id} value={x.id}>
                          {x.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <span className="ml-auto mb-1 flex items-center gap-1">
                    {b.sound !== 'mute' && (
                      <button type="button" className="p-1 text-neutral-600" aria-label="শুনুন" onClick={() => listen(b.sound, b.vol)}>
                        <IconPlayerPlay className="w-4 h-4" />
                      </button>
                    )}
                    <Trash onClick={() => set((c) => ({ ...c, bleeps: c.bleeps.filter((_, j) => j !== i) }))} />
                  </span>
                </div>
                {b.sound !== 'mute' && (
                  <Slider label="ইফেক্টের জোর" value={b.vol} min={0.1} max={1.5} step={0.05} onChange={(v) => update(i, { vol: v })} format={(v) => `${bnNumber(Math.round(v * 100))}%`} />
                )}
              </div>
            ))}
            <p className="text-[11px] text-neutral-400">
              {bnNumber(cfg.bleeps.length)}টি জায়গা ঢাকা · মোট {bnNumber(cfg.bleeps.reduce((n, b) => n + b.to - b.from, 0).toFixed(1))} সেকেন্ড · টাইমলাইনে গোলাপি দাগ
            </p>
          </div>
        )}
      </div>
    </Section>
  )
}
