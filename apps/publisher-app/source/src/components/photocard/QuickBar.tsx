/**
 * Round 70 — the edits made most, right under the card: step through the
 * designs, a surprise, a favourite, bigger or smaller words, the shade and
 * the words themselves. On a phone nothing has to be scrolled to.
 */
import { useEffect, useRef, useState } from 'react'
import { bnNumber, inputClass } from '../ui'
import { IconChevronRight, IconPencil } from '../Icon'
import { PAL_COLORS } from './StylePanel'

export interface QuickText {
  key: string
  label: string
  value: string
  mark: boolean
  max?: number
}

export default function QuickBar({
  name,
  at,
  count,
  onStep,
  onRandom,
  fav,
  onFav,
  scale,
  onScale,
  palettes,
  palette,
  onPalette,
  texts,
  onText,
  onAutoMark,
  open,
  setOpen,
}: {
  name: string
  at: number
  count: number
  onStep: (d: 1 | -1) => void
  onRandom: () => void
  fav: boolean
  onFav: () => void
  scale: number
  onScale: (v: number) => void
  /** Empty when the design has colours of its own. */
  palettes: Record<string, string>
  palette: string
  onPalette: (p: string) => void
  texts: QuickText[]
  onText: (key: string, v: string) => void
  onAutoMark: (key: string) => void
  open: boolean
  setOpen: (v: boolean) => void
}) {
  const first = useRef<HTMLTextAreaElement>(null)
  const [sel, setSel] = useState('')
  useEffect(() => {
    if (open) first.current?.focus({ preventScroll: true })
  }, [open])
  const btn = 'h-9 min-w-9 px-2 inline-flex items-center justify-center rounded-lg border border-neutral-200 bg-white text-neutral-700 hover:border-neutral-300 disabled:opacity-40'
  const step = (d: number) => onScale(Math.round(Math.max(0.6, Math.min(1.5, scale + d)) * 100) / 100)

  function markSelection(t: QuickText, el: HTMLTextAreaElement | null) {
    if (!el || el.selectionStart === el.selectionEnd) return
    const [a, b] = [el.selectionStart, el.selectionEnd]
    const s = t.value.slice(a, b)
    onText(t.key, t.value.slice(0, a) + (/^\*\*[\s\S]*\*\*$/.test(s) ? s.slice(2, -2) : `**${s.replace(/\*\*/g, '').trim()}**`) + t.value.slice(b))
  }

  return (
    <div className="mt-3 space-y-2" data-testid="quickbar">
      <div className="flex items-center gap-1.5">
        <button type="button" className={btn} onClick={() => onStep(-1)} aria-label="আগের নকশা" title="আগের নকশা ( [ )" data-testid="qb-prev">
          <IconChevronRight className="w-4 h-4 rotate-180" />
        </button>
        <span className="flex-1 min-w-0 text-center leading-tight" aria-live="polite">
          <b className="block truncate text-[12.5px] text-neutral-800" data-testid="qb-name">{name}</b>
          <small className="text-[11px] text-neutral-400">{bnNumber(at)}/{bnNumber(count)}</small>
        </span>
        <button type="button" className={btn} onClick={() => onStep(1)} aria-label="পরের নকশা" title="পরের নকশা ( ] )" data-testid="qb-next">
          <IconChevronRight className="w-4 h-4" />
        </button>
        <button type="button" className={`${btn} ${fav ? '!border-amber-400 !bg-amber-50 !text-amber-600' : ''}`} aria-pressed={fav} onClick={onFav} aria-label={fav ? 'পছন্দ থেকে সরান' : 'পছন্দে রাখুন'} title={fav ? 'পছন্দ থেকে সরান' : 'পছন্দে রাখুন'} data-testid="qb-fav">
          {fav ? '★' : '☆'}
        </button>
        <button type="button" className={`${btn} text-[12px] font-semibold`} onClick={onRandom} data-testid="qb-random">
          চমক
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="inline-flex items-center" role="group" aria-label="শিরোনামের মাপ">
          <button type="button" className={`${btn} rounded-r-none text-[12px]`} onClick={() => step(-0.05)} disabled={scale <= 0.6} aria-label="লেখা ছোট" data-testid="qb-small">
            অ−
          </button>
          <button type="button" className="h-9 px-2 border-y border-neutral-200 bg-white text-[11.5px] text-neutral-500 tabular-nums" onClick={() => onScale(1)} title="স্বাভাবিক মাপে ফেরান" data-testid="qb-scale">
            {bnNumber(Math.round(scale * 100))}%
          </button>
          <button type="button" className={`${btn} rounded-l-none text-[15px]`} onClick={() => step(0.05)} disabled={scale >= 1.5} aria-label="লেখা বড়" data-testid="qb-big">
            অ+
          </button>
        </span>
        {Object.keys(palettes).length > 0 && (
          <span className="inline-flex items-center gap-1 mx-1" role="radiogroup" aria-label="রং">
            {['auto', ...Object.keys(palettes)].map((p) => {
              const c = PAL_COLORS[p] || ['#025AB2', '#013A75', '#FFC20E']
              return <button key={p} type="button" role="radio" aria-checked={palette === p} aria-label={p === 'auto' ? 'নকশার নিজের রং' : palettes[p]} title={p === 'auto' ? 'নকশার নিজের রং' : palettes[p]} onClick={() => onPalette(p)} className={`w-7 h-7 rounded-full border-2 ${palette === p ? 'border-neutral-900' : 'border-white ring-1 ring-neutral-200'}`} style={{ background: `linear-gradient(135deg, ${c[0]} 0 45%, ${c[1]} 45% 74%, ${c[2]} 74%)` }} />
            })}
          </span>
        )}
        {texts.length > 0 && (
          <button type="button" className={`${btn} ml-auto gap-1 px-3 text-[12.5px] font-semibold ${open ? '!border-brand-600 !text-brand-700 !bg-brand-50' : ''}`} aria-expanded={open} onClick={() => setOpen(!open)} data-testid="qb-text">
            <IconPencil className="w-4 h-4" /> লেখা
          </button>
        )}
      </div>
      {open &&
        texts.map((t, i) => (
          <div key={t.key} className="rounded-xl bg-neutral-50 p-2.5">
            <label className="block text-[12px] font-medium text-neutral-600 mb-1" htmlFor={`qb-${t.key}`}>
              {t.label}
            </label>
            <textarea
              id={`qb-${t.key}`}
              ref={i ? undefined : first}
              rows={t.mark ? 3 : 1}
              maxLength={t.max}
              className={inputClass}
              value={t.value}
              onChange={(e) => onText(t.key, e.target.value)}
              onSelect={(e) => setSel(e.currentTarget.selectionStart !== e.currentTarget.selectionEnd ? t.key : '')}
              data-testid={`qb-in-${t.key}`}
            />
            {t.mark && (
              <div className="flex flex-wrap gap-2 mt-1.5">
                <button type="button" disabled={sel !== t.key} onMouseDown={(e) => e.preventDefault()} onClick={() => markSelection(t, document.getElementById(`qb-${t.key}`) as HTMLTextAreaElement | null)} className="rounded-lg bg-amber-100 text-amber-900 px-2.5 py-1.5 text-[12px] font-semibold disabled:opacity-50">
                  বাছাই করা অংশ রঙিন
                </button>
                <button type="button" onClick={() => onAutoMark(t.key)} className="rounded-lg bg-brand-50 text-brand-700 px-2.5 py-1.5 text-[12px] font-semibold" data-testid="qb-automark">
                  মূল শব্দ নিজে রঙিন
                </button>
              </div>
            )}
          </div>
        ))}
    </div>
  )
}
