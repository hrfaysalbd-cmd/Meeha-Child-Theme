/**
 * Round 21 — the video editor's side panels: ফ্রেম, লোগো, ইন্ট্রো/আউট্রো,
 * বিজ্ঞাপন, ক্যাপশন, আকার ও অডিও. Each panel edits one part of the
 * EditConfig through `set` (an immutable updater), nothing else.
 */
import { setAdCards } from '../../lib/videoEdit/adCards'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  CAPTION_POSITIONS,
  CAPTION_PRESETS,
  CAPTION_STYLES,
  FOOTERS,
  FORMATS,
  DESIGN_GROUPS,
  FRAMES,
  FRAME_SIZES,
  INTROS,
  LIMITS,
  LOWER_THIRDS,
  LOGO_STYLES,
  QUICK_LOOKS,
  WATERMARK_STYLES,
  OUTROS,
  type Caption,
  type Corner,
  type DesignGroup,
  type EditConfig,
  type IntroId,
  type MediaRef,
  type OutroId,
} from '../../lib/videoEdit/config'
import { bnClock } from '../../lib/videoEdit/motion'
import { frameOwnTag } from '../../lib/videoEdit/draw'
import type { VideoKit } from '../../lib/api'
import { bnNumber } from '../ui'
import { IconPlus, IconTrash, IconUsers, IconX } from '../Icon'
import PeoplePicker from './StudioPeople'
import { ChoiceCard, Group, Section, Segmented, Slider, SwitchRow, TextInput, TimeField, useGroups } from './StudioFields'
import { HOUSE_ADS, type HouseAdId } from '../../lib/videoEdit/houseads'
import AssetBrowser from './AssetBrowser'
import AdClientPick from '../AdClientPick'

export type Setter = (fn: (c: EditConfig) => EditConfig) => void

/** Paints a small still of a design (supplied by the page, which owns the renderer). */
export function Thumb({ paint, ratio, deps }: { paint: (c: HTMLCanvasElement) => void; ratio: number; deps: unknown[] }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    if (ref.current) paint(ref.current)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
  return <canvas ref={ref} className="block w-full bg-neutral-900" style={{ aspectRatio: String(ratio) }} />
}

export type ThumbPainter = (kind: 'frame' | 'intro' | 'outro' | 'house', id: string) => ((c: HTMLCanvasElement) => void) | null

// ---------------------------------------------------------------------------
// Frame
// ---------------------------------------------------------------------------

const TAG_PRESETS = ['বিশেষ', 'অনুসন্ধান', 'ব্রেকিং', 'সর্বশেষ', 'ক্যাম্পাস', 'জাতীয়', 'সরাসরি', 'এক্সক্লুসিভ', 'আন্তর্জাতিক', 'খেলা', 'বিনোদন', 'রাজনীতি']

type FrameSub = 'design' | 'title' | 'footer' | 'size'
const FRAME_SUBS: { id: FrameSub; name: string }[] = [
  { id: 'design', name: 'নকশা' },
  { id: 'title', name: 'শিরোনাম ও ট্যাগ' },
  { id: 'footer', name: 'ফুটার ও স্ক্রল' },
  { id: 'size', name: 'আকার ও গতি' },
]
const FRAME_SUB_KEY = 'meeha-studio:frame-sub'
function readFrameSub(): FrameSub {
  try {
    const v = localStorage.getItem(FRAME_SUB_KEY)
    return FRAME_SUBS.some((t) => t.id === v) ? (v as FrameSub) : 'design'
  } catch {
    return 'design'
  }
}

export function FramePanel({
  cfg,
  set,
  postTitle,
  thumb,
  thumbRatio,
  thumbKey,
  onPickAdImage,
}: {
  cfg: EditConfig
  set: Setter
  postTitle: string
  thumb: ThumbPainter
  thumbRatio: number
  thumbKey: string
  onPickAdImage: () => void
}) {
  const f = cfg.frame
  const setF = (patch: Partial<EditConfig['frame']>) => set((c) => ({ ...c, frame: { ...c.frame, ...patch } }))
  const frameTagName = frameOwnTag(f.id)
  const [sub, setSub] = useState<FrameSub>(readFrameSub)
  const pick = (v: FrameSub) => {
    setSub(v)
    try {
      localStorage.setItem(FRAME_SUB_KEY, v)
    } catch {
      // private mode: the sub-tab is not remembered
    }
  }
  const curName = f.id === 'none' ? 'ফ্রেম নেই' : FRAMES.find((x) => x.id === f.id)?.name || ''
  const needFrame = f.id === 'none' && sub !== 'design' && sub !== 'footer'
  return (
    <div>
      {/* r53: the frame's settings in four small tabs that stay on top, so nothing needs a long scroll */}
      <div className="sticky top-0 lg:-top-4 z-10 -mx-4 px-4 pt-1 pb-2 mb-3 bg-white/95 backdrop-blur border-b border-neutral-100" data-testid="frame-subtabs">
        <div className="flex items-center gap-2 mb-1.5 text-[11.5px] text-neutral-500">
          <span>চালু ফ্রেম:</span>
          <b className="text-neutral-800 truncate" data-testid="frame-current">{curName}</b>
        </div>
        <div className="grid grid-cols-4 gap-1" role="tablist">
          {FRAME_SUBS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={sub === t.id}
              onClick={() => pick(t.id)}
              data-testid={`frame-sub-${t.id}`}
              className={`rounded-lg px-1 py-1.5 text-[11.5px] font-semibold leading-tight ${sub === t.id ? 'bg-brand-600 text-white' : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200'}`}
            >
              {t.name}
            </button>
          ))}
        </div>
      </div>

      {needFrame && (
        <div className="rounded-xl border border-dashed border-neutral-300 p-4 text-center text-[12.5px] text-neutral-600">
          এই সেটিংস ফ্রেমের জন্য। আগে{' '}
          <button type="button" className="text-brand-700 font-semibold underline" onClick={() => pick('design')}>
            “নকশা”
          </button>{' '}
          থেকে একটি ফ্রেম বাছুন।
        </div>
      )}

      {sub === 'design' && (
        <>
          <Section title="এক ক্লিকে সাজান" hint="ফ্রেম, ইন্ট্রো, আউট্রো ও মাপ একসাথে বসে। আপনার লেখা, কাটা অংশ ও ক্যাপশন যেমন আছে থাকবে।">
            <div className="flex gap-1.5 overflow-x-auto pb-1 -mx-0.5 px-0.5" data-testid="quick-looks">
              {QUICK_LOOKS.map((q) => (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => set((c) => q.apply(c))}
                  title={q.hint}
                  className="shrink-0 rounded-full border border-neutral-200 px-3 py-1.5 text-[12px] font-semibold text-neutral-700 hover:border-brand-400 hover:bg-brand-50/40"
                  data-testid={`look-${q.id}`}
                >
                  {q.name}
                </button>
              ))}
            </div>
          </Section>
          <Section title="এনিমেটেড ফ্রেম" hint="বিষয় বেছে নিন, তারপর সারিটি পাশে সরিয়ে নকশা দেখুন। সব নকশা একসাথে দেখতে “সব একসাথে” চাপুন।">
            <AssetBrowser
              kind="frame"
              items={FRAMES}
              groups={DESIGN_GROUPS}
              current={f.id}
              onPick={(id) => setF({ id })}
              none={{ label: 'ফ্রেম নেই', hint: 'শুধু ভিডিও' }}
              strip
              preview={(o) => <Thumb paint={thumb('frame', o.id) ?? (() => {})} ratio={thumbRatio} deps={[thumbKey, o.id]} />}
            />
          </Section>
        </>
      )}

      {sub === 'title' && f.id !== 'none' && (
        <>
          <Section title="শিরোনাম কোথায় থাকবে" hint="নিচে দিলে শিরোনামের পট্টি ছবির নিচে, স্ক্রলের ঠিক উপরে বসে — টিভির লোয়ার-থার্ডের মতো।">
            <Segmented
              value={f.titlePos}
              options={[
                { id: 'top', name: 'ছবির উপরে' },
                { id: 'bottom', name: 'ছবির নিচে (নতুন)' },
              ]}
              onChange={(v) => setF({ titlePos: v })}
              size="sm"
            />
          </Section>
          <Section title="ফ্রেমের ট্যাগ" hint="ফ্রেমের ওপরের ছোট ট্যাগ — বিশেষ, অনুসন্ধান, ব্রেকিং, সর্বশেষ, ক্যাম্পাস… যেকোনো ফ্রেমে যেকোনো লেখা। ইন্ট্রোর বড় শব্দও এটাই নেয়।">
            <div data-testid="frame-tag">
              <div className="flex flex-wrap gap-1.5 mb-2">
                <button
                  type="button"
                  onClick={() => setF({ badgeMode: 'auto' })}
                  aria-pressed={f.badgeMode === 'auto'}
                  className={`rounded-full border px-2.5 py-1 text-[12px] font-medium ${f.badgeMode === 'auto' ? 'border-brand-500 bg-brand-50 text-brand-700' : 'border-neutral-200 text-neutral-600'}`}
                >
                  নকশার নিজের{frameTagName ? ` (${frameTagName})` : ''}
                </button>
                {TAG_PRESETS.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setF({ badgeMode: 'custom', badge: t })}
                    aria-pressed={f.badgeMode === 'custom' && f.badge.trim() === t}
                    className={`rounded-full border px-2.5 py-1 text-[12px] font-medium ${f.badgeMode === 'custom' && f.badge.trim() === t ? 'border-brand-500 bg-brand-50 text-brand-700' : 'border-neutral-200 text-neutral-600'}`}
                  >
                    {t}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setF({ badgeMode: 'off' })}
                  aria-pressed={f.badgeMode === 'off'}
                  className={`rounded-full border px-2.5 py-1 text-[12px] font-medium ${f.badgeMode === 'off' ? 'border-red-400 bg-red-50 text-red-700' : 'border-neutral-200 text-neutral-500'}`}
                >
                  ট্যাগ নেই
                </button>
              </div>
              <TextInput
                label="নিজের ট্যাগ লিখুন"
                value={f.badgeMode === 'custom' ? f.badge : ''}
                onChange={(v) => setF(v.trim() ? { badgeMode: 'custom', badge: v } : { badgeMode: 'auto', badge: '' })}
                max={LIMITS.frameBadge}
                placeholder="যেমন: জাতীয়, বিশেষ খবর, সরাসরি"
                testId="frame-badge"
              />
            </div>
          </Section>
          <Section title={f.titlePos === 'bottom' ? 'শিরোনাম পট্টি' : 'উপরের অংশ'}>
            <TextInput label="শিরোনাম / নিজের লেখা" value={f.title} onChange={(v) => setF({ title: v })} max={LIMITS.title} placeholder={postTitle || 'ভিডিওর শিরোনাম'} testId="frame-title" />
            <div className="mb-3" data-testid="title-style">
              <Slider
                label="শিরোনামের আকার"
                value={Math.round(f.titleScale * 100)}
                min={70}
                max={200}
                step={5}
                onChange={(v) => setF({ titleScale: v / 100 })}
                format={(v) => (v === 100 ? 'স্বয়ংক্রিয়' : `${bnNumber(v)}%`)}
              />
              <p className="text-[11.5px] text-neutral-500 mt-1 mb-1">শিরোনামের ফন্ট</p>
              <Segmented
                value={f.titleFont}
                options={[
                  { id: 'sans', name: 'নোটো সান্স (পরিষ্কার)' },
                  { id: 'display', name: 'বালু দা (মোটা, গোল)' },
                ]}
                onChange={(v) => setF({ titleFont: v })}
                size="sm"
              />
              <p className="text-[11px] text-neutral-400 mt-1">
                লেখা পুরো জায়গায় যতটা বড় ধরে ততটা বসে। ১০০%-এর বেশি দিলে শিরোনামের পট্টিও সেই অনুপাতে উঁচু হয়, তাই লেখা সত্যিই বড় হয় — আর আটকে থাকে না।
              </p>
            </div>
            <TextInput label="ক্যাটেগরি / লেবেল (ঐচ্ছিক)" value={f.kicker} onChange={(v) => setF({ kicker: v })} max={LIMITS.kicker} placeholder="যেমন: জাতীয়, খেলা, ক্যাম্পাস" />
            <SwitchRow label="তারিখ দেখান" checked={f.date} onChange={(v) => setF({ date: v })} />
          </Section>
        </>
      )}

      {sub === 'footer' && (
        <>
          {f.id !== 'none' && (
            <>
              <Section title="নিচের অংশ (ফুটার)" hint="স্ক্রল, বিজ্ঞাপন বা ব্র্যান্ডিং — ফুটার না চাইলে “ফুটার নেই”।">
                <Segmented value={f.footer} options={FOOTERS} onChange={(v) => setF({ footer: v })} size="sm" />
                <div className="mt-3">
                  {f.footer === 'ticker' && (
                    <TextInput label="চলমান স্ক্রলের লেখা" value={f.ticker} onChange={(v) => setF({ ticker: v })} max={LIMITS.ticker} placeholder="খালি রাখলে শিরোনামটিই চলবে" multiline />
                  )}
                  {f.footer === 'ad-text' && (
                    <TextInput label="বিজ্ঞাপনের লেখা" value={f.adText} onChange={(v) => setF({ adText: v })} max={LIMITS.adText} placeholder="যেমন: রহমান ইলেকট্রনিক্স — ঈদ অফারে ২০% ছাড়, ফোন ০১৭…" multiline testId="ad-text" />
                  )}
                  {f.footer === 'ad-image' && (
                    <div className="flex items-center gap-2">
                      {f.adImage ? (
                        <>
                          <img src={f.adImage.url} alt="" className="h-12 max-w-[200px] object-cover rounded-lg border border-neutral-200" />
                          <button type="button" onClick={onPickAdImage} className="text-[12px] px-2.5 py-1.5 rounded-lg bg-neutral-100">
                            বদলান
                          </button>
                          <button type="button" onClick={() => setF({ adImage: null })} className="text-[12px] px-2.5 py-1.5 rounded-lg bg-red-50 text-red-600">
                            সরান
                          </button>
                        </>
                      ) : (
                        <button type="button" onClick={onPickAdImage} className="text-[12.5px] px-3 py-2 rounded-lg border border-dashed border-neutral-300 text-neutral-600 w-full" data-testid="footer-ad-pick">
                          ব্যানার ছবি বেছে নিন বা আপলোড করুন
                        </button>
                      )}
                    </div>
                  )}
                  {(f.footer === 'ad-image' || f.footer === 'ad-text') && <AdClientPick value={f.adClient} onChange={(v) => setF({ adClient: v })} testId="footer-ad-client" />}
                  {f.footer === 'ad-image' && (
                    <p className="text-[11px] text-neutral-400 mt-1.5">
                      মাপ: ১৬:৯ ভিডিওতে ১৯২০×১২০ px, রিলে (৯:১৬) ১০৮০×১৭০ px। PNG/JPG/WebP। পুরো ব্যানার দেখা যায়, কাটা পড়ে না; মাপ না মিললে দুপাশে ঝাপসা পটভূমি বসে।
                    </p>
                  )}
                  {f.footer === 'ad-text' && (
                    <p className="text-[11px] text-neutral-500 mt-1.5">
                      ছবির ব্যানার দিতে চাইলে ওপরে “বিজ্ঞাপন (ব্যানার ছবি)” বেছে নিন। লোগোর পাশে ছোট বিজ্ঞাপন বসাতে “লোগো” প্যানেলে “কোণার বিজ্ঞাপন” দেখুন।
                    </p>
                  )}
                </div>
              </Section>
            </>
          )}
          <Section title="প্রগ্রেস বার" hint="ছবির নিচে সরু দাগ — খবরের কতটা বাকি দেখায়, রিলে দর্শক শেষ পর্যন্ত থাকে।">
            <SwitchRow label="প্রগ্রেস বার দেখান" checked={cfg.progress.on} onChange={(v) => set((c) => ({ ...c, progress: { ...c.progress, on: v } }))} testId="progress-on" />
            {cfg.progress.on && (
              <Segmented
                value={cfg.progress.color}
                options={[
                  { id: 'red', name: 'লাল' },
                  { id: 'yellow', name: 'হলুদ' },
                  { id: 'blue', name: 'নীল' },
                  { id: 'white', name: 'সাদা' },
                  { id: 'tri', name: 'লাল-হলুদ-সবুজ' },
                ]}
                onChange={(v) => set((c) => ({ ...c, progress: { ...c.progress, color: v } }))}
                size="sm"
              />
            )}
          </Section>
        </>
      )}

      {sub === 'size' && f.id !== 'none' && (
        <>
          <Section title="ফ্রেমের আকার" hint="স্বয়ংক্রিয়: রিল (৯:১৬) ভিডিওতে ফ্রেম ও লেখা বড় হয়, কারণ ফোনে পুরো স্ক্রিনে দেখা হয়।">
            <Segmented value={f.size} options={FRAME_SIZES} onChange={(v) => setF({ size: v })} size="sm" />
            <div className="mt-2">
              <Slider label={f.titlePos === 'bottom' ? 'শিরোনাম পট্টির উচ্চতা' : 'উপরের অংশের উচ্চতা'} value={Math.round(f.top * 100)} min={100} max={200} step={10} onChange={(v) => setF({ top: v / 100 })} format={(v) => (v === 100 ? 'স্বাভাবিক' : `${bnNumber(v)}%`)} />
              {f.footer !== 'none' && (
                <Slider label="নিচের অংশের উচ্চতা" value={Math.round(f.bottom * 100)} min={100} max={200} step={10} onChange={(v) => setF({ bottom: v / 100 })} format={(v) => (v === 100 ? 'স্বাভাবিক' : `${bnNumber(v)}%`)} />
              )}
              <p className="text-[11px] text-neutral-400">বড় করলে শিরোনাম ও স্ক্রলের লেখাও বড় হয়। ১৬:৯ / ৯:১৬ মাপে ছবির জায়গা একটু কমে।</p>
            </div>
            <p className="text-[11.5px] text-neutral-500 mt-3 mb-1">অ্যানিমেশন</p>
            <Segmented
              value={f.motion}
              options={[
                { id: 'lively', name: 'প্রাণবন্ত (নতুন)' },
                { id: 'calm', name: 'শান্ত' },
              ]}
              onChange={(v) => setF({ motion: v })}
              size="sm"
            />
            <p className="text-[11px] text-neutral-400 mt-1">প্রথম ফ্রেম থেকেই পুরো ফ্রেম দেখা যায় (কালো দিয়ে শুরু হয় না)। প্রাণবন্ত: শুরুতে শিরোনামের উপর দিয়ে রঙের বার যায়, মাঝে মাঝে আলোর ঝলক।</p>
          </Section>
        </>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Logo
// ---------------------------------------------------------------------------

/** r49 — the client's small ad in the corner opposite the logo, with its size guide. */
export interface CornerAdInfo {
  busy: string
  moving: boolean
  seconds: number
}

function CornerAdSection({ cfg, set, onPick, onPickClip, info }: { cfg: EditConfig; set: Setter; onPick: () => void; onPickClip?: () => void; info?: CornerAdInfo }) {
  const a = cfg.cornerAd
  const setA = (patch: Partial<EditConfig['cornerAd']>) => set((c) => ({ ...c, cornerAd: { ...c.cornerAd, ...patch } }))
  const corners: { id: EditConfig['cornerAd']['corner']; name: string }[] = [
    { id: 'auto', name: 'লোগোর উল্টো পাশে' },
    { id: 'tl', name: 'উপরে বামে' },
    { id: 'tr', name: 'উপরে ডানে' },
    { id: 'bl', name: 'নিচে বামে' },
    { id: 'br', name: 'নিচে ডানে' },
  ]
  return (
    <div className="border-t border-neutral-100 pt-3 mt-3" data-testid="corner-ad">
      <SwitchRow
        label="কোণার বিজ্ঞাপন (লোগোর পাশে)"
        hint="একপাশে মিহার এনিমেটেড লোগো, অন্য পাশে বিজ্ঞাপনদাতার ছোট লোগো বা ব্যানার, সাথে এনিমেটেড শিরোনাম — লোগোর মতোই ছোট, পুরো ভিডিও জুড়ে।"
        checked={a.on}
        // the ad sits opposite the logo, so switching it on brings the logo too
        onChange={(v) => set((c) => ({ ...c, cornerAd: { ...c.cornerAd, on: v }, logo: v ? { ...c.logo, on: true } : c.logo }))}
        testId="corner-ad-on"
      />
      {a.on && (
        <div className="mt-3">
          <div className="mb-3">
            <AdClientPick value={a.client} onChange={(v) => setA({ client: v })} testId="corner-ad-client" />
          </div>
          <div className="flex items-center gap-2 mb-2">
            {a.image ? (
              <>
                <img src={a.image.url} alt="" className="h-12 max-w-[160px] object-contain rounded-lg border border-neutral-200 bg-[repeating-conic-gradient(#f3f4f6_0_25%,#fff_0_50%)] bg-[length:12px_12px]" />
                <button type="button" onClick={onPick} className="text-[12px] px-2.5 py-1.5 rounded-lg bg-neutral-100">
                  বদলান
                </button>
                <button type="button" onClick={() => setA({ image: null })} className="text-[12px] px-2.5 py-1.5 rounded-lg bg-red-50 text-red-600">
                  সরান
                </button>
              </>
            ) : (
              <button type="button" onClick={onPick} className="text-[12.5px] px-3 py-2 rounded-lg border border-dashed border-neutral-300 text-neutral-600 w-full" data-testid="corner-ad-pick">
                বিজ্ঞাপনের ছবি বেছে নিন বা আপলোড করুন
              </button>
            )}
          </div>
          {onPickClip && (
            <div className="rounded-lg border border-neutral-200 px-3 py-2.5 mb-3" data-testid="corner-ad-clip">
              <p className="text-[12.5px] font-semibold text-neutral-800 mb-0.5">চলমান বিজ্ঞাপন (ভিডিও ক্লিপ বা GIF)</p>
              <p className="text-[11px] text-neutral-500 mb-2">
                বিজ্ঞাপনদাতার দেওয়া ছোট এনিমেটেড বিজ্ঞাপন (যেমন ব্যাংকের ৫–১০ সেকেন্ডের স্পট) বাক্সের ভেতরে বারবার চলবে, পুরো ভিডিও জুড়ে। ওপরে ছবি হিসেবে GIF বা এনিমেটেড WebP দিলেও সেটা নড়বে।
              </p>
              {a.clip ? (
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[12px] text-neutral-700 truncate max-w-[180px]" title={a.clip.title}>
                    🎬 {a.clip.title || 'ক্লিপ'}
                  </span>
                  <button type="button" onClick={onPickClip} className="text-[12px] px-2.5 py-1.5 rounded-lg bg-neutral-100">
                    বদলান
                  </button>
                  <button type="button" onClick={() => setA({ clip: null })} className="text-[12px] px-2.5 py-1.5 rounded-lg bg-red-50 text-red-600" data-testid="corner-ad-clip-remove">
                    সরান
                  </button>
                </div>
              ) : (
                <button type="button" onClick={onPickClip} className="text-[12.5px] px-3 py-2 rounded-lg border border-dashed border-neutral-300 text-neutral-600 w-full" data-testid="corner-ad-clip-pick">
                  ভিডিও ক্লিপ বেছে নিন বা আপলোড করুন (MP4, ১৫ সেকেন্ডের মধ্যে)
                </button>
              )}
              {info?.busy && <p className="text-[11.5px] text-neutral-600 mt-1.5">{info.busy}</p>}
              {info?.moving && !info.busy && (
                <p className="text-[11.5px] text-emerald-700 mt-1.5" data-testid="corner-ad-moving">
                  ✓ চলমান বিজ্ঞাপন চলছে — {bnNumber(Math.round(info.seconds * 10) / 10)} সেকেন্ডের লুপ{a.clip && a.image ? ' (ক্লিপ থাকায় ওপরের স্থির ছবি এখন দেখাবে না)' : ''}
                </p>
              )}
              <p className="text-[11px] text-neutral-400 mt-1.5">ক্লিপের মাপ: চৌকো ৪০০×৪০০ বা ৫০০×৪০০, শব্দ ছাড়া। ১৫ সেকেন্ডের বেশি হলে প্রথম ১৫ সেকেন্ড চলে।</p>
            </div>
          )}
          <div className="rounded-lg bg-amber-50 border border-amber-100 px-3 py-2 text-[11.5px] text-amber-900 mb-3">
            <b>সাইজ গাইড:</b> চওড়া লোগো/ব্যানার ৬০০×২৪০ px, চৌকো লোগো ৪০০×৪০০ px। স্বচ্ছ পটভূমির PNG (বা WebP) সবচেয়ে ভালো, ৩০০ KB-এর মধ্যে। লেখা বড় ও মোটা রাখুন — ভিডিওতে এটি
            ছোট দেখায়।
          </div>
          <div className="rounded-lg border border-neutral-200 px-3 py-2.5 mb-3" data-testid="corner-ad-text">
            <p className="text-[12.5px] font-semibold text-neutral-800 mb-0.5">বিজ্ঞাপনের শিরোনাম (এনিমেশনে)</p>
            <p className="text-[11px] text-neutral-500 mb-2">
              {a.image || a.clip ? 'একই বাক্সে ছবি/ক্লিপ আর শিরোনাম পালা করে ঘুরে ঘুরে আসে, পুরো ভিডিও জুড়ে।' : 'ছবি ছাড়াও চলে — তখন বাক্সে শুধু শিরোনাম থাকে।'}
            </p>
            <TextInput label="শিরোনাম" value={a.text} onChange={(v) => setA({ text: v })} max={LIMITS.cornerAdText} placeholder="যেমন: রহমান ইলেকট্রনিক্স — ঈদে ২০% ছাড়" testId="corner-ad-title" />
            <TextInput label="দ্বিতীয় লাইন (ইচ্ছা করলে)" value={a.sub} onChange={(v) => setA({ sub: v })} max={LIMITS.cornerAdSub} placeholder="যেমন: ফোন ০১৭১১-০০০০০০" testId="corner-ad-sub" />
            {a.text.trim() !== '' && (
              <>
                <p className="text-[11.5px] text-neutral-600 mt-2 mb-1">কীভাবে বদলাবে</p>
                <Segmented
                  value={a.anim}
                  options={[
                    { id: 'flip', name: 'কার্ডের মতো ঘুরে' },
                    { id: 'roll', name: 'ওপরে গড়িয়ে' },
                    { id: 'fade', name: 'মিলিয়ে' },
                  ]}
                  onChange={(v) => setA({ anim: v })}
                  size="sm"
                />
                {(a.image || a.clip) && (
                  <div className="mt-2">
                    <Slider label="প্রতিটি কত সেকেন্ড থাকবে" value={a.swap} min={2} max={15} step={0.5} onChange={(v) => setA({ swap: v })} format={(v) => `${bnNumber(v)} সে.`} />
                  </div>
                )}
                <p className="text-[11.5px] text-neutral-600 mt-2 mb-1">বিজ্ঞাপনদাতার রং</p>
                <div className="flex flex-wrap gap-1.5">
                  {['#E30613', '#F59E0B', '#16A34A', '#2563EB', '#7C3AED', '#DB2777', '#111827'].map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setA({ accent: c })}
                      aria-label={c}
                      aria-pressed={a.accent === c}
                      className={`w-7 h-7 rounded-full border-2 ${a.accent === c ? 'border-neutral-900' : 'border-white shadow'}`}
                      style={{ background: c }}
                    />
                  ))}
                </div>
              </>
            )}
          </div>
          <Section title="কোথায়">
            <div className="flex flex-wrap gap-1.5">
              {corners.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setA({ corner: c.id })}
                  aria-pressed={a.corner === c.id}
                  className={`rounded-lg border px-2 py-1.5 text-[12px] font-medium ${a.corner === c.id ? 'border-brand-500 bg-brand-50 text-brand-700' : 'border-neutral-200 text-neutral-600'}`}
                >
                  {c.name}
                </button>
              ))}
            </div>
          </Section>
          <Slider label="আকার (উচ্চতা)" value={a.size} min={4} max={20} step={0.5} onChange={(v) => setA({ size: v })} format={(v) => `${bnNumber(v)}%`} />
          <Slider label="স্বচ্ছতা" value={Math.round(a.opacity * 100)} min={30} max={100} step={5} onChange={(v) => setA({ opacity: v / 100 })} format={(v) => `${bnNumber(v)}%`} />
          <SwitchRow label="সাদা কার্ডের ওপর" hint="বন্ধ করলে ছবিটি সরাসরি ভিডিওর ওপর (স্বচ্ছ PNG হলে ভালো দেখায়)" checked={a.plate} onChange={(v) => setA({ plate: v })} />
          <SwitchRow label="নিচে ছোট “বিজ্ঞাপন” লেখা" checked={a.label} onChange={(v) => setA({ label: v })} />
          <Segmented
            value={a.show}
            options={[
              { id: 'always', name: 'সব সময়' },
              { id: 'cycle', name: 'মাঝে মাঝে' },
            ]}
            onChange={(v) => setA({ show: v })}
            size="sm"
          />
          {a.show === 'cycle' && (
            <div className="mt-2">
              <Slider label="কত সেকেন্ড দেখাবে" value={a.stay} min={3} max={60} onChange={(v) => setA({ stay: v })} format={(v) => `${bnNumber(v)} সে.`} />
              <Slider label="কত সেকেন্ড পরপর" value={a.every} min={10} max={300} step={5} onChange={(v) => setA({ every: v })} format={(v) => `${bnNumber(v)} সে.`} />
            </div>
          )}
        </div>
      )}
    </div>
  )
}

export function LogoPanel({
  cfg,
  set,
  customLogo,
  onPickCornerAd,
  onPickCornerClip,
  cornerInfo,
}: {
  cfg: EditConfig
  set: Setter
  customLogo: boolean
  onPickCornerAd?: () => void
  onPickCornerClip?: () => void
  cornerInfo?: CornerAdInfo
}) {
  const l = cfg.logo
  const setL = (patch: Partial<EditConfig['logo']>) => set((c) => ({ ...c, logo: { ...c.logo, ...patch } }))
  const corners: { id: Corner; name: string }[] = [
    { id: 'tl', name: 'উপরে বামে' },
    { id: 'tr', name: 'উপরে ডানে' },
    { id: 'bl', name: 'নিচে বামে' },
    { id: 'br', name: 'নিচে ডানে' },
  ]
  const w = cfg.watermark
  const setW = (patch: Partial<EditConfig['watermark']>) => set((c) => ({ ...c, watermark: { ...c.watermark, ...patch } }))
  return (
    <div>
      <SwitchRow
        label="মিহা নিউজ ওয়াটারমার্ক"
        hint="হালকা সাদা লোগো ভিডিওর এখানে-সেখানে ফুটে ওঠে, ধীরে ভেসে মিলিয়ে যায় — কেউ ভিডিও নিয়ে গেলেও মিহা নিউজের নাম থাকে।"
        checked={w.on}
        onChange={(v) => setW({ on: v })}
        testId="watermark-on"
      />
      {w.on && (
        <div className="mt-3 mb-4" data-testid="watermark-settings">
          <Section title="চলাফেরা">
            <div className="grid grid-cols-3 gap-2">
              {WATERMARK_STYLES.map((x) => (
                <ChoiceCard key={x.id} active={w.style === x.id} onClick={() => setW({ style: x.id })} title={x.name} hint={x.hint} />
              ))}
            </div>
          </Section>
          <Slider label="আকার" value={w.size} min={3} max={10} step={0.5} onChange={(v) => setW({ size: v })} format={(v) => `${bnNumber(v)}%`} />
          <Slider
            label={w.style === 'glide' ? 'গতি (এক চক্করের সময়)' : 'এক জায়গায় কত সেকেন্ড'}
            value={w.every}
            min={5}
            max={30}
            onChange={(v) => setW({ every: v })}
            format={(v) => `${bnNumber(v)} সে.`}
          />
          <Slider label="দৃশ্যমানতা" value={Math.round(w.opacity * 100)} min={15} max={80} step={5} onChange={(v) => setW({ opacity: v / 100 })} format={(v) => `${bnNumber(v)}%`} />
          <SwitchRow label="নিচে ওয়েবসাইটের ঠিকানা" hint="লোগোর নিচে ছোট করে সাইটের ঠিকানা" checked={w.site} onChange={(v) => setW({ site: v })} />
        </div>
      )}
      <div className="border-t border-neutral-100 pt-3" />
      <SwitchRow
        label="এনিমেটেড লোগো"
        hint={`পুরো ভিডিও জুড়ে কোণে থাকবে, নির্দিষ্ট সময় পরপর এনিমেশন হবে।${customLogo ? ' (সেটিংসে দেওয়া লোগো)' : ''}`}
        checked={l.on}
        onChange={(v) => setL({ on: v })}
        testId="logo-on"
      />
      {l.on && (
        <div className="mt-3">
          <Section title="এনিমেশন">
            <div className="grid grid-cols-2 gap-2">
              {LOGO_STYLES.map((s) => (
                <ChoiceCard key={s.id} active={l.style === s.id} onClick={() => setL({ style: s.id })} title={s.name} hint={s.hint} />
              ))}
            </div>
          </Section>
          <Section title="কোণ">
            <div className="grid grid-cols-2 gap-1.5 w-[220px]">
              {corners.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setL({ corner: c.id })}
                  aria-pressed={l.corner === c.id}
                  className={`rounded-lg border px-2 py-2 text-[12px] font-medium ${l.corner === c.id ? 'border-brand-500 bg-brand-50 text-brand-700' : 'border-neutral-200 text-neutral-600'}`}
                >
                  {c.name}
                </button>
              ))}
            </div>
          </Section>
          <Slider label="আকার" value={l.size} min={3} max={14} step={0.5} onChange={(v) => setL({ size: v })} format={(v) => `${bnNumber(v)}%`} />
          {l.style !== 'static' && (
            <Slider label="কত সেকেন্ড পরপর এনিমেশন" value={l.every} min={6} max={60} onChange={(v) => setL({ every: v })} format={(v) => `${bnNumber(v)} সে.`} />
          )}
          <Slider label="স্বচ্ছতা" value={Math.round(l.opacity * 100)} min={30} max={100} step={5} onChange={(v) => setL({ opacity: v / 100 })} format={(v) => `${bnNumber(v)}%`} />
          <SwitchRow label="সাদা পটভূমি" hint="বন্ধ করলে সাদা লোগো, ছায়াসহ" checked={l.plate} onChange={(v) => setL({ plate: v })} />
        </div>
      )}
      {onPickCornerAd && <CornerAdSection cfg={cfg} set={set} onPick={onPickCornerAd} onPickClip={onPickCornerClip} info={cornerInfo} />}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Intro / outro
// ---------------------------------------------------------------------------

function ClipChooser({ clip, onPick, onClear, label }: { clip: MediaRef | null; onPick: () => void; onClear?: () => void; label: string }) {
  return (
    <div className="mt-2 flex items-center gap-2 rounded-lg bg-neutral-50 border border-neutral-200 px-3 py-2">
      <p className="flex-1 min-w-0 text-[12.5px] text-neutral-700 truncate">{clip ? clip.title || `ভিডিও #${bnNumber(clip.id)}` : label}</p>
      <button type="button" onClick={onPick} className="text-[12px] px-2.5 py-1 rounded-md bg-white border border-neutral-200">
        {clip ? 'বদলান' : 'বেছে নিন'}
      </button>
      {clip && onClear && (
        <button type="button" onClick={onClear} aria-label="সরান" className="text-neutral-400">
          <IconX className="w-4 h-4" />
        </button>
      )}
    </div>
  )
}

export function IntroOutroPanel({
  cfg,
  set,
  postTitle,
  thumb,
  thumbRatio,
  thumbKey,
  kit,
  onPick,
}: {
  cfg: EditConfig
  set: Setter
  postTitle: string
  thumb: ThumbPainter
  thumbRatio: number
  thumbKey: string
  kit: VideoKit | null
  onPick: (which: 'intro' | 'outro') => void
}) {
  const intro = cfg.intro
  const outro = cfg.outro
  const introGroups = null
  const outroGroups = null
  const textIntro = ['breaking', 'headline', 'special', 'swipe', 'live', 'countdown', 'nil-reveal', 'tv-open', 'investigation', 'sports', 'showbiz', 'shatter', 'globe', 'kinetic', 'split'].includes(intro.id) || intro.id.startsWith('i-')
  const pickIntro = (id: IntroId) => {
    set((c) => ({ ...c, intro: { ...c.intro, id, clip: id === 'custom' ? c.intro.clip ?? kit?.intro ?? null : c.intro.clip } }))
    if (id === 'custom' && !intro.clip && !kit?.intro) onPick('intro')
  }
  const pickOutro = (id: OutroId) => {
    set((c) => ({ ...c, outro: { ...c.outro, id, clip: id === 'custom' ? c.outro.clip ?? kit?.outro ?? null : c.outro.clip } }))
    if (id === 'custom' && !outro.clip && !kit?.outro) onPick('outro')
  }
  const grouped = <T extends { id: string; name: string; hint: string; group: DesignGroup; isNew?: boolean }>(
    kind: 'intro' | 'outro',
    list: T[],
    current: string,
    _groups: unknown,
    pick: (id: T['id']) => void,
  ) => (
    <AssetBrowser kind={kind} items={list} groups={DESIGN_GROUPS} current={current} onPick={pick} none={{ label: kind === 'intro' ? 'ইন্ট্রো নেই' : 'আউট্রো নেই' }} preview={(o) => preview(kind, o.id)} />
  )
  const preview = (kind: 'intro' | 'outro', id: string): ReactNode => {
    const p = id === 'none' ? null : thumb(kind, id)
    return p ? <Thumb paint={p} ratio={thumbRatio} deps={[thumbKey, id]} /> : <div className="bg-neutral-100" style={{ aspectRatio: String(thumbRatio) }} />
  }
  return (
    <div>
      <Section title="ইন্ট্রো" hint="ক্লিক করলে ভিডিওর শুরুতে যোগ হবে।">
        {grouped('intro', INTROS, intro.id, introGroups, pickIntro)}
        {intro.id === 'custom' && <ClipChooser clip={intro.clip} label="ইন্ট্রো ভিডিও বেছে নিন" onPick={() => onPick('intro')} />}
        {intro.id !== 'none' && intro.id !== 'custom' && (
          <div className="mt-3">
            <SwitchRow
              label="শুরুতে পূর্ণ ডিজাইন (কভার)"
              hint="ভিডিও কালো দিয়ে শুরু হবে না: প্রথম ০.৮ সেকেন্ড ইন্ট্রোর সম্পূর্ণ ডিজাইন দেখাবে, তারপর এনিমেশন। ফেসবুক/প্লেয়ারের প্রিভিউতেও এটিই দেখাবে।"
              checked={intro.cover}
              onChange={(v) => set((c) => ({ ...c, intro: { ...c.intro, cover: v } }))}
              testId="intro-cover"
            />
          </div>
        )}
        {textIntro && (
          <div className="mt-3">
            <TextInput label="ইন্ট্রোর লেখা" value={intro.text} onChange={(v) => set((c) => ({ ...c, intro: { ...c.intro, text: v } }))} max={LIMITS.introText} placeholder={cfg.frame.title || postTitle || 'শিরোনাম'} />
          </div>
        )}
      </Section>
      <Section title="আউট্রো" hint="ক্লিক করলে ভিডিওর শেষে যোগ হবে।">
        {grouped('outro', OUTROS, outro.id, outroGroups, pickOutro)}
        {outro.id === 'custom' && <ClipChooser clip={outro.clip} label="আউট্রো ভিডিও বেছে নিন" onPick={() => onPick('outro')} />}
      </Section>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Ad breaks
// ---------------------------------------------------------------------------

export function AdsPanel({
  cfg,
  set,
  range,
  playhead,
  onAdd,
  onReplace,
  onAddHouse,
  thumb,
  thumbRatio,
  thumbKey,
}: {
  cfg: EditConfig
  set: Setter
  range: { start: number; end: number }
  playhead: () => number | null
  onAdd: () => void
  onReplace: (index: number) => void
  /** Round 26: a Meeha house ad at the playhead (or in place of break `replace`). */
  onAddHouse: (id: HouseAdId, replace?: number) => void
  thumb: ThumbPainter
  thumbRatio: number
  thumbKey: string
}) {
  const [houseFor, setHouseFor] = useState<number | null>(null)
  const houseOpen = useGroups('house')
  const update = (i: number, patch: Partial<EditConfig['ads'][number]>) =>
    set((c) => ({ ...c, ads: c.ads.map((a, j) => (j === i ? { ...a, ...patch } : a)) }))
  const remove = (i: number) => set((c) => ({ ...c, ads: c.ads.filter((_, j) => j !== i) }))
  const order = cfg.ads.map((a, i) => ({ a, i })).sort((x, y) => x.a.at - y.a.at)
  return (
    <div>
      <Section
        title="ভিডিওর মাঝে বিজ্ঞাপন"
        hint="প্রিভিউ থামিয়ে যেখানে বিজ্ঞাপন চান সেখানে “এখানে বিজ্ঞাপন যোগ করুন” দিন — ভিডিও সেখানে ভাগ হয়ে গ্যালারির বিজ্ঞাপন চলবে, তারপর সংবাদ আবার চলবে।"
      >
        <p className="text-[11.5px] text-neutral-500 mb-2 rounded-lg bg-neutral-50 px-3 py-2">
          পুরো ভিডিও জুড়ে ছোট বিজ্ঞাপন চাইলে: <b>লোগো</b> প্যানেলে “কোণার বিজ্ঞাপন” (লোগোর উল্টো পাশে), অথবা <b>ফ্রেম</b> প্যানেলের ফুটারে “বিজ্ঞাপন (ব্যানার ছবি)”।
        </p>
        <button
          type="button"
          onClick={onAdd}
          disabled={cfg.ads.length >= LIMITS.ads}
          data-testid="add-ad"
          className="w-full flex items-center justify-center gap-1.5 rounded-xl border border-dashed border-amber-400 bg-amber-50 text-amber-800 py-2.5 text-[13px] font-semibold disabled:opacity-50"
        >
          <IconPlus className="w-4 h-4" />
          এখানে বিজ্ঞাপন যোগ করুন (গ্যালারি থেকে)
        </button>
      </Section>
      <div className="mb-4 rounded-xl border border-neutral-200 px-3 py-2.5" data-testid="ad-timer">
        <p className="text-[12.5px] font-semibold text-neutral-800">বিজ্ঞাপনের কাউন্টডাউন ও “ফিরছি” লেবেল</p>
        <p className="text-[11.5px] text-neutral-500 mb-2">বিজ্ঞাপন চলার সময় ভিডিওর ওপর “৫ সেকেন্ডে খবরে ফিরছি” লেখা থাকে, প্রতি সেকেন্ডে সংখ্যা কমে। দর্শক বোঝেন বিজ্ঞাপন কত সেকেন্ডের।</p>
        <div className="flex gap-1.5">
          {([['corner', 'ওপরের কোণে'], ['center', 'ওপরে মাঝে'], ['off', 'দেখাবেন না']] as const).map(([v, l]) => (
            <button
              key={v}
              type="button"
              onClick={() => set((c) => ({ ...c, adTimer: v }))}
              className={`flex-1 rounded-lg border px-2 py-1.5 text-[12.5px] font-semibold ${cfg.adTimer === v ? 'border-brand-500 bg-brand-50 text-brand-700' : 'border-neutral-200 text-neutral-600 hover:border-neutral-300'}`}
            >
              {l}
            </button>
          ))}
        </div>
      </div>
      <div className="mb-5">
        <Group
          title="মিহা নিউজের নিজস্ব ভিডিও বিজ্ঞাপন"
          hint="আঁকা এনিমেশন, আপলোড লাগে না, সব মাপে মানায়"
          count={HOUSE_ADS.length}
          open={houseOpen.isOpen('house') || houseFor !== null}
          onToggle={() => {
            setHouseFor(null)
            houseOpen.toggle('house')
          }}
          testId="house-ads"
        >
          {houseFor !== null && <p className="text-[12px] text-brand-700 mb-2">বিরতি {bnNumber(order.findIndex((o) => o.i === houseFor) + 1)}-এর বিজ্ঞাপন বদলাতে একটি বেছে নিন।</p>}
          <div className="grid grid-cols-2 gap-2.5">
            {HOUSE_ADS.map((h) => {
              const paint = thumb('house', h.id)
              return (
                <ChoiceCard
                  key={h.id}
                  active={false}
                  onClick={() => {
                    onAddHouse(h.id, houseFor ?? undefined)
                    setHouseFor(null)
                  }}
                  title={h.name}
                  hint={`${h.hint} · ${bnNumber(h.dur)} সে.`}
                  testId={`house-${h.id}`}
                  preview={paint ? <Thumb paint={paint} ratio={thumbRatio} deps={[thumbKey, h.id]} /> : <div className="bg-neutral-100" style={{ aspectRatio: String(thumbRatio) }} />}
                />
              )
            })}
          </div>
          <p className="text-[11px] text-neutral-400 mt-2">ক্লিক করলে প্রিভিউ যেখানে থেমে আছে সেখানে বসবে। সোশ্যাল হ্যান্ডেল ও ক্যাম্পাসের ঠিকানা সাইটের সেটিংস থেকে আসে — না থাকলে ওয়েবসাইটের নাম দেখায়।</p>
        </Group>
      </div>
      {order.length === 0 ? (
        <p className="text-[12.5px] text-neutral-400 text-center py-4">এখনো কোনো বিজ্ঞাপন বিরতি নেই।</p>
      ) : (
        <div className="flex flex-col gap-2.5">
          {order.map(({ a, i }, k) => {
            const outside = a.at <= range.start + 0.25 || a.at >= range.end - 0.25
            return (
              <div key={i} className="rounded-xl border border-neutral-200 p-3" data-testid="ad-row">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <p className="text-[12.5px] font-semibold text-neutral-800">বিজ্ঞাপন বিরতি {bnNumber(k + 1)}</p>
                  <button type="button" onClick={() => remove(i)} aria-label="সরান" className="text-red-500 hover:text-red-700">
                    <IconTrash className="w-4 h-4" />
                  </button>
                </div>
                <div className="flex items-end gap-3 flex-wrap">
                  <TimeField
                    label="মূল ভিডিওর কোন সময়ে"
                    value={a.at}
                    min={0}
                    max={range.end}
                    onChange={(v) => update(i, { at: v })}
                    onPlayhead={() => {
                      const p = playhead()
                      if (p !== null) update(i, { at: p })
                    }}
                  />
                  <div className="flex-1 min-w-[120px]">
                    <span className="block text-[11.5px] text-neutral-500 mb-1">{a.house ? 'মিহা নিজস্ব বিজ্ঞাপন' : 'বিজ্ঞাপন ক্লিপ'}</span>
                    {a.house ? (
                      <button type="button" onClick={() => setHouseFor(i)} className="w-full text-left text-[12.5px] rounded-lg border border-brand-200 bg-brand-50/50 px-2.5 py-1.5 truncate hover:border-brand-300">
                        {HOUSE_ADS.find((h) => h.id === a.house)?.name}
                        <span className="text-neutral-400"> · বদলান</span>
                      </button>
                    ) : a.clip ? (
                      <button type="button" onClick={() => onReplace(i)} className="w-full text-left text-[12.5px] rounded-lg border border-neutral-200 px-2.5 py-1.5 truncate hover:border-neutral-300">
                        {a.clip.title || `ভিডিও #${bnNumber(a.clip.id)}`}
                        {a.clip.duration ? <span className="text-neutral-400"> · {bnClock(a.clip.duration)}</span> : null}
                      </button>
                    ) : null}
                  </div>
                </div>
                <SwitchRow label="“বিজ্ঞাপন বিরতি” ও “সংবাদে ফিরছি” কার্ড" checked={a.bumper} onChange={(v) => (setAdCards(v), update(i, { bumper: v }))} />
                {outside && <p className="text-[11.5px] text-amber-700">এই সময়টা কাটছাঁটের বাইরে বা একদম শুরু/শেষে — বিজ্ঞাপনটি বসবে না।</p>}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Captions & credits
// ---------------------------------------------------------------------------

export function CaptionsPanel({
  cfg,
  set,
  range,
  playhead,
  defaultName,
  kit,
  onKit,
}: {
  cfg: EditConfig
  set: Setter
  range: { start: number; end: number }
  playhead: () => number | null
  defaultName: string
  kit: VideoKit | null
  onKit: (k: VideoKit) => void
}) {
  const [people, setPeople] = useState(false)
  const update = (i: number, patch: Partial<Caption>) => set((c) => ({ ...c, captions: c.captions.map((x, j) => (j === i ? { ...x, ...patch } : x)) }))
  const remove = (i: number) => set((c) => ({ ...c, captions: c.captions.filter((_, j) => j !== i) }))
  const add = (preset: (typeof CAPTION_PRESETS)[number]) => {
    const p = playhead()
    const at = preset.caption.dur === null ? range.start : p ?? range.start
    const text = preset.caption.style === 'nameplate' && !preset.caption.text ? defaultName : preset.caption.text
    set((c) => ({ ...c, captions: [...c.captions, { ...preset.caption, text: text || preset.caption.text, at }] }))
  }
  return (
    <div>
      <Section title="ক্যাপশন ও ক্রেডিট" hint="ভিডিওর উপর লেখা — কে পাঠিয়েছেন, কার বক্তব্য, সংগৃহীত কিনা। কখন থেকে কতক্ষণ দেখাবে তা নিচে ঠিক করুন।">
        {people && (
          <PeoplePicker
            kit={kit}
            onKit={onKit}
            onClose={() => setPeople(false)}
            onPick={(person) => {
              if (cfg.captions.length >= LIMITS.captions) return
              const at = playhead() ?? range.start
              set((c) => ({ ...c, captions: [...c.captions, { text: person.name, sub: person.role, style: 'nameplate', pos: 'bl', at, dur: 5 }] }))
              setPeople(false)
            }}
          />
        )}
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setPeople((v) => !v)}
            disabled={cfg.captions.length >= LIMITS.captions}
            className="flex items-center gap-1 rounded-full bg-brand-600 text-white px-2.5 py-1.5 text-[12px] font-semibold disabled:opacity-50"
            data-testid="open-people"
          >
            <IconUsers className="w-3.5 h-3.5" />
            নামের তালিকা থেকে
          </button>
          {CAPTION_PRESETS.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => add(p)}
              disabled={cfg.captions.length >= LIMITS.captions}
              className="flex items-center gap-1 rounded-full border border-neutral-200 px-2.5 py-1.5 text-[12px] font-medium text-neutral-700 hover:border-brand-500 hover:text-brand-700 disabled:opacity-50"
            >
              <IconPlus className="w-3.5 h-3.5" />
              {p.label}
            </button>
          ))}
        </div>
      </Section>
      {cfg.captions.length === 0 ? (
        <p className="text-[12.5px] text-neutral-400 text-center py-4">এখনো কোনো ক্যাপশন নেই — উপরের বোতাম থেকে যোগ করুন।</p>
      ) : (
        <div className="flex flex-col gap-2.5">
          {cfg.captions.map((c, i) => (
            <div key={i} className="rounded-xl border border-neutral-200 p-3" data-testid="caption-row">
              <div className="flex items-center justify-between gap-2 mb-2">
                <Segmented
                  value={c.style.startsWith('lt-') ? 'nameplate' : c.style}
                  options={CAPTION_STYLES}
                  onChange={(v) => update(i, { style: v === 'nameplate' && c.style.startsWith('lt-') ? c.style : v, pos: v === 'subtitle' || v === 'quote' ? 'bc' : c.pos === 'bc' ? 'bl' : c.pos })}
                  size="sm"
                />
                <button type="button" onClick={() => remove(i)} aria-label="সরান" className="text-red-500 hover:text-red-700 shrink-0">
                  <IconTrash className="w-4 h-4" />
                </button>
              </div>
              {(c.style === 'nameplate' || c.style.startsWith('lt-')) && (
                <div className="mb-2" data-testid="lower-thirds">
                  <p className="text-[11.5px] text-neutral-500 mb-1">নাম-পট্টির নকশা ({bnNumber(LOWER_THIRDS.length + 1)}টি)</p>
                  <div className="grid grid-cols-3 gap-1.5">
                    {[{ id: 'nameplate' as const, name: 'ক্লাসিক', hint: 'সাদা নাম, নীল পদবি', swatch: ['#FFFFFF', '#025AB2'] as [string, string] }, ...LOWER_THIRDS].map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        title={d.hint}
                        onClick={() => update(i, { style: d.id })}
                        aria-pressed={c.style === d.id}
                        data-testid={`lt-${d.id}`}
                        className={`group text-left rounded-lg border overflow-hidden ${c.style === d.id ? 'border-brand-500 ring-2 ring-brand-500/25' : 'border-neutral-200 hover:border-neutral-300'}`}
                      >
                        <span className="flex h-6 bg-neutral-700/90 items-end px-1.5 pb-1">
                          <span className="h-2.5 rounded-sm transition-all duration-500 w-1/3 group-hover:w-2/3" style={{ background: d.swatch[0] }} />
                          <span className="h-1.5 ml-0.5 rounded-sm transition-all duration-700 w-1/5 group-hover:w-1/4" style={{ background: d.swatch[1] }} />
                        </span>
                        <span className="block px-1.5 py-1 text-[11px] font-medium text-neutral-700 truncate">{d.name}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <TextInput
                label={c.style === 'nameplate' || c.style.startsWith('lt-') ? 'নাম' : c.style === 'location' ? 'স্থান' : c.style === 'quote' ? 'বক্তব্য' : 'লেখা'}
                value={c.text}
                onChange={(v) => update(i, { text: v })}
                max={LIMITS.capText}
                multiline={c.style === 'quote'}
                placeholder={
                  c.style === 'nameplate' ? 'যেমন: আসিফ মাহমুদ' : c.style === 'location' ? 'যেমন: শাহবাগ, ঢাকা' : c.style === 'quote' ? 'যেমন: আমরা দ্রুত ব্যবস্থা নেব' : 'যেমন: ভিডিও: সংগৃহীত'
                }
              />
              {(c.style === 'nameplate' || c.style === 'quote' || c.style.startsWith('lt-')) && (
                <TextInput
                  label={c.style === 'quote' ? 'বক্তার নাম ও পরিচয়' : 'পদবি / পরিচয়'}
                  value={c.sub}
                  onChange={(v) => update(i, { sub: v })}
                  max={LIMITS.capSub}
                  placeholder={c.style === 'quote' ? 'যেমন: মো. রহিম, জেলা প্রশাসক' : 'যেমন: ক্যাম্পাস সংবাদদাতা'}
                />
              )}
              <p className="text-[11.5px] text-neutral-500 mb-1">অবস্থান</p>
              <Segmented value={c.pos} options={CAPTION_POSITIONS} onChange={(v) => update(i, { pos: v })} size="sm" />
              <div className="flex items-end gap-3 flex-wrap mt-3">
                <TimeField
                  label="কখন থেকে (মূল ভিডিওর সময়)"
                  value={c.at}
                  min={0}
                  max={range.end}
                  onChange={(v) => update(i, { at: v })}
                  onPlayhead={() => {
                    const p = playhead()
                    if (p !== null) update(i, { at: p })
                  }}
                />
                {c.dur !== null && (
                  <label className="block">
                    <span className="block text-[11.5px] text-neutral-500 mb-1">কতক্ষণ (সেকেন্ড)</span>
                    <input
                      type="number"
                      min={1}
                      max={600}
                      step={0.5}
                      value={c.dur}
                      onChange={(e) => update(i, { dur: Math.max(1, Number(e.target.value) || 1) })}
                      className="w-[84px] rounded-lg border border-neutral-200 px-2 py-1.5 text-[13px]"
                    />
                  </label>
                )}
              </div>
              <SwitchRow label="পুরো ভিডিও জুড়ে দেখান" checked={c.dur === null} onChange={(v) => update(i, { dur: v ? null : 5 })} />
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Size, trim & sound
// ---------------------------------------------------------------------------

export type ReframeJob = null | { stage: 'running'; ratio: number; label: string } | { stage: 'done'; faces: boolean } | { stage: 'error'; message: string }

export function LayoutPanel({
  cfg,
  set,
  srcDuration,
  playhead,
  outputSize,
  reframe,
  onReframe,
  onCancelReframe,
}: {
  cfg: EditConfig
  set: Setter
  srcDuration: number
  playhead: () => number | null
  outputSize: string
  reframe: ReframeJob
  onReframe: () => void
  onCancelReframe: () => void
}) {
  const hasTrack = cfg.reframe.xs.length > 0
  const trimEnd = cfg.trim.end ?? srcDuration
  return (
    <div>
      <Section title="ভিডিওর আকার" hint={`আউটপুট: ${outputSize}`}>
        <div className="grid grid-cols-3 gap-2">
          {FORMATS.map((f) => (
            <ChoiceCard key={f.id} active={cfg.format === f.id} onClick={() => set((c) => ({ ...c, format: f.id }))} title={f.name} hint={f.hint} testId={`format-${f.id}`} />
          ))}
        </div>
        {cfg.format !== 'source' && (
          <div className="mt-3">
            <p className="text-[11.5px] text-neutral-500 mb-1">ভিডিও মাপে না মিললে</p>
            <Segmented
              value={cfg.fit}
              options={[
                { id: 'blur', name: 'পাশে ঝাপসা পটভূমি' },
                { id: 'cover', name: 'কেটে পুরো ভরাট' },
                { id: 'black', name: 'কালো পটভূমি' },
              ]}
              onChange={(v) => set((c) => ({ ...c, fit: v }))}
              size="sm"
            />
          </div>
        )}
        {cfg.format !== 'source' && (
          <div className="mt-3 rounded-xl border border-neutral-200 p-2.5" data-testid="reframe">
            <p className="text-[12.5px] font-semibold text-neutral-800">স্মার্ট রিফ্রেম</p>
            <p className="text-[11.5px] text-neutral-400 leading-snug mb-2">
              ১৬:৯ ভিডিও রিল (৯:১৬) বা বর্গ করলে কাটা ফ্রেম মানুষের মুখ ও নড়াচড়া অনুসরণ করে সরবে। চালু করলে “কেটে পুরো ভরাট” হয়।
            </p>
            {reframe?.stage === 'running' ? (
              <div>
                <p className="text-[12px] text-neutral-700 mb-1">{reframe.label}</p>
                <div className="h-2 rounded-full bg-neutral-100 overflow-hidden">
                  <div className="h-full bg-brand-600 transition-[width] duration-200" style={{ width: `${Math.round(reframe.ratio * 100)}%` }} />
                </div>
                <button type="button" onClick={onCancelReframe} className="mt-2 text-[11.5px] px-2 py-1 rounded-md bg-neutral-100">
                  বাতিল
                </button>
              </div>
            ) : hasTrack ? (
              <>
                <SwitchRow
                  label="ফ্রেম অনুসরণ করবে"
                  checked={cfg.reframe.on}
                  onChange={(v) => set((c) => ({ ...c, reframe: { ...c.reframe, on: v }, ...(v ? { fit: 'cover' as const } : {}) }))}
                  testId="reframe-on"
                />
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] text-neutral-400">
                    {reframe?.stage === 'done' ? (reframe.faces ? 'মুখ শনাক্ত করে অনুসরণ করা হচ্ছে।' : 'রং ও নড়াচড়া দেখে অনুসরণ করা হচ্ছে।') : 'বিশ্লেষণ করা আছে।'} প্রিভিউ চালিয়ে দেখে নিন।
                  </p>
                  <button type="button" onClick={onReframe} className="text-[11.5px] px-2 py-1 rounded-md bg-neutral-100 shrink-0">
                    আবার বিশ্লেষণ
                  </button>
                </div>
              </>
            ) : (
              <button
                type="button"
                onClick={onReframe}
                data-testid="reframe-run"
                className="w-full rounded-lg bg-brand-600 text-white py-2 text-[13px] font-semibold"
              >
                ভিডিও বিশ্লেষণ করে চালু করুন
              </button>
            )}
            {reframe?.stage === 'error' && <p className="text-[12px] text-red-700 mt-1.5">{reframe.message}</p>}
          </div>
        )}
        <div className="mt-3">
          <p className="text-[11.5px] text-neutral-500 mb-1">মান</p>
          <Segmented
            value={cfg.quality}
            options={[
              { id: '1080', name: '১০৮০p (সেরা)' },
              { id: '720', name: '৭২০p (দ্রুত, ছোট ফাইল)' },
            ]}
            onChange={(v) => set((c) => ({ ...c, quality: v }))}
            size="sm"
          />
        </div>
      </Section>
      <Section title="কাটছাঁট" hint="মূল ভিডিওর শুরু ও শেষ থেকে বাদ দিন।">
        <div className="flex items-end gap-4 flex-wrap">
          <TimeField
            label="শুরু"
            value={cfg.trim.start}
            min={0}
            max={Math.max(0, trimEnd - 0.5)}
            onChange={(v) => set((c) => ({ ...c, trim: { ...c.trim, start: v } }))}
            onPlayhead={() => {
              const p = playhead()
              if (p !== null) set((c) => ({ ...c, trim: { ...c.trim, start: Math.min(p, (c.trim.end ?? srcDuration) - 0.5) } }))
            }}
          />
          <TimeField
            label="শেষ"
            value={trimEnd}
            min={cfg.trim.start + 0.5}
            max={srcDuration}
            onChange={(v) => set((c) => ({ ...c, trim: { ...c.trim, end: v >= srcDuration - 0.05 ? null : v } }))}
            onPlayhead={() => {
              const p = playhead()
              if (p !== null) set((c) => ({ ...c, trim: { ...c.trim, end: Math.max(p, c.trim.start + 0.5) } }))
            }}
          />
          {(cfg.trim.start > 0 || cfg.trim.end !== null) && (
            <button type="button" onClick={() => set((c) => ({ ...c, trim: { start: 0, end: null } }))} className="text-[12px] px-2.5 py-1.5 rounded-lg bg-neutral-100">
              রিসেট
            </button>
          )}
        </div>
        <p className="text-[11.5px] text-neutral-400 mt-2">
          মূল ভিডিও {bnClock(srcDuration)} · কাটার পর {bnClock(Math.max(0, trimEnd - cfg.trim.start))}
        </p>
      </Section>
    </div>
  )
}
