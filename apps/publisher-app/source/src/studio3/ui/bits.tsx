/** r66 — the studio's small parts: icons, buttons and the inspector's fields. */
import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'

import { parseStamp } from '../../lib/videoEdit/subtitles'
import type { MediaKind } from '../model'
import { Gallery } from './Gallery'
import { useStudio, type Studio } from '../store'
import { digits as loc, getLang, setLang, tr } from '../i18n'

const PATHS: Record<string, string> = {
  renew: 'M20 11a8 8 0 0 0-14.500-4L4 8.500M4 4v4.500h4.500M4 13a8 8 0 0 0 14.500 4l1.500-1.500M20 20v-4.500h-4.500',
  preset: 'M4 4h16v5H4zM4 13h7v7H4zM15 13h5M15 16.5h5M15 20h5',
  call: 'M5 4h4l2 5-2.500 1.500a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2M15 4v5M18 5.500v2M21 4v5',
  tag: 'M4 4h8l8.500 8.500-8 8L4 12zM8 8h.010',
  bolt: 'M13 2L5 13.500h6L10 22l9-12h-6.500z',
  motion: 'M4 5h16v14H4zM4 9h16M8 5l-2 4M13 5l-2 4M18 5l-2 4M10.500 12v4.500l4-2.250z',
  star: 'M12 3.500l2.600 5.300 5.900.900-4.200 4.100 1 5.800-5.300-2.800-5.300 2.800 1-5.800-4.200-4.100 5.900-.900z',
  save: 'M12 4v10M8 10l4 4 4-4M5 19h14',
  trima: 'M9 4v16M13 8h7v8h-7M4 8h2M4 16h2',
  trimb: 'M15 4v16M11 8H4v8h7M18 8h2M18 16h2',
  brush: 'M4 20c3 0 4-1 4-3a2 2 0 0 0-4 0zM8 15l9-10 2 2-10 9',
  safe: 'M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M8 8h8v8H8z',
  wand: 'M5 19L15 9M17 4v3M15.500 5.500h3M20 10v3M18.500 11.500h3',
  lang: 'M4 6h9M8.500 4v2M6 6c0 4 3 7 6 8M11 6c0 4-3 7-7 8M13 20l4-9 4 9M14.500 17h5',
  gallery: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15.500 9h.01',
  play: 'M7 4v16l13-8z',
  pause: 'M7 5h3v14H7zM14 5h3v14h-3z',
  undo: 'M9 14l-4-4l4-4M5 10h9a5 5 0 0 1 0 10h-2',
  redo: 'M15 14l4-4l-4-4M19 10h-9a5 5 0 0 0 0 10h2',
  cut: 'M12 3v18M8 7l-4 5l4 5M16 7l4 5l-4 5',
  trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
  copy: 'M8 8h12v12H8zM16 8V4H4v12h4',
  magnet: 'M4 4h4v9a4 4 0 0 0 8 0V4h4v9a8 8 0 0 1-16 0zM4 8h4M16 8h4',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  x: 'M6 6l12 12M18 6L6 18',
  eye: 'M3 12c3-5 6-7 9-7s6 2 9 7c-3 5-6 7-9 7s-6-2-9-7zM12 9.5a2.5 2.5 0 1 1 0 5a2.5 2.5 0 0 1 0-5',
  eyeoff: 'M4 4l16 16M10 6c5-1 8.500 1.500 11 6c-.8 1.400-1.700 2.500-2.700 3.500M6 8c-1.200 1-2.200 2.300-3 4c3 5 7 7.500 12 6',
  sound: 'M4 9v6h4l5 4V5L8 9zM16.500 9a4 4 0 0 1 0 6M19 6.500a8 8 0 0 1 0 11',
  mute: 'M4 9v6h4l5 4V5L8 9zM17 10l4 4M21 10l-4 4',
  lock: 'M6 11h12v9H6zM9 11V7a3 3 0 0 1 6 0v4',
  unlock: 'M6 11h12v9H6zM9 11V7a3 3 0 0 1 6-.500',
  up: 'M6 15l6-6l6 6',
  down: 'M6 9l6 6l6-6',
  left: 'M15 6l-6 6l6 6',
  right: 'M9 6l6 6l-6 6',
  folder: 'M3 6h6l2 2h10v11H3z',
  media: 'M3 5h18v14H3zM10 9l5 3l-5 3z',
  text: 'M5 6V4h14v2M12 4v16M9 20h6',
  chart: 'M4 20h16M6 16v-4M11 16V6M16 16v-7',
  frame: 'M3 5h18v14H3zM3 15h18M7 17.500h7',
  looks: 'M4 4h16v7H4zM4 14h7v6H4zM14 14h6v6h-6z',
  tools: 'M14.500 5.500a4 4 0 0 0-5 5L4 16l4 4l5.500-5.500a4 4 0 0 0 5-5l-2.500 2.500l-3-1l-1-3z',
  brand: 'M12 3l2.600 5.600l6 .700l-4.500 4.100l1.200 6L12 16.400l-5.300 3l1.200-6L3.400 9.300l6-.700z',
  subs: 'M3 6h18v12H3zM6 14h5M13 14h5M6 10.500h3',
  thumb: 'M3 5h18v14H3zM7 9.500v.100M3 16l5-4l4 3l3.500-3l5.500 5',
  pin: 'M12 21v-6M8 3h8l-1 6l3 3v2H6v-2l3-3z',
  clock: 'M12 4a8 8 0 1 0 0 16a8 8 0 0 0 0-16zM12 8v4.500l3 2',
  hook: 'M13 3L5 13.500h5.500L10 21l8.500-11H13z',
  bleep: 'M4 9v6h4l5 4V5L8 9zM16 9.500h5M16 14.500h5',
  scene: 'M4 9h16v11H4zM4 9l2-5h4L8 9M12 9l2-5h4l-2 5',
  shape: 'M4 4h8v8H4zM16 12a4 4 0 1 1 0 8a4 4 0 0 1 0-8',
  music: 'M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0a3 3 0 0 1 6 0M20 16a3 3 0 1 1-6 0a3 3 0 0 1 6 0',
  trans: 'M3 6h7v12H3zM14 6h7v12h-7zM10 12h4',
  full: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5',
  download: 'M12 4v11M7 11l5 5l5-5M4 20h16',
  sun: 'M12 8a4 4 0 1 1 0 8a4 4 0 0 1 0-8M12 3v1M12 20v1M3 12h1M20 12h1M5.600 5.600l.7.7M17.700 17.700l.7.7M18.400 5.600l-.7.7M6.300 17.700l-.7.7',
  moon: 'M12 3a7 7 0 0 0 9 9a9 9 0 1 1-9-9',
  help: 'M12 3a9 9 0 1 1 0 18a9 9 0 0 1 0-18M9.500 9a2.500 2.500 0 1 1 3.500 2.300c-.8.4-1 .9-1 1.700M12 16.500v.100',
  warn: 'M12 4l9 16H3zM12 10v4M12 17v.100',
  check: 'M5 12l5 5L20 7',
  mic: 'M9 4h6v9H9zM6 11a6 6 0 0 0 12 0M12 17v4',
  stop: 'M6 6h12v12H6z',
  sliders: 'M4 7h9M17 7h3M4 17h3M11 17h9M13 5h4v4h-4zM7 15h4v4H7z',
  layers: 'M12 4l8 4l-8 4l-8-4zM4 12l8 4l8-4M4 16l8 4l8-4',
  link: 'M10 14l4-4M8 12l-3 3a3.500 3.500 0 0 0 5 5l3-3M16 12l3-3a3.500 3.500 0 0 0-5-5l-3 3',
  cloud: 'M7 18a4 4 0 0 1 0-8a5.500 5.500 0 0 1 10.500 1a3.500 3.500 0 0 1-.500 7z',
  search: 'M11 5a6 6 0 1 1 0 12a6 6 0 0 1 0-12M15.500 15.500L20 20',
  stretch: 'M3 12h18M6 9l-3 3l3 3M18 9l3 3l-3 3',
  dots: 'M6 12v.100M12 12v.100M18 12v.100',
}
export function Ic({ n, s = 18, fill = false }: { n: keyof typeof PATHS | string; s?: number; fill?: boolean }) {
  return (
    <svg width={s} height={s} viewBox="0 0 24 24" fill={fill ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[n]} />
    </svg>
  )
}

export function IBtn({ n, label, on, fill, s, className = '', ...p }: { n: string; label: string; on?: boolean; fill?: boolean; s?: number } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" className={`ib ${on ? 'on' : ''} ${className}`} title={label} aria-label={label} aria-pressed={on} {...p}>
      <Ic n={n} fill={fill} s={s} />
    </button>
  )
}

export const bn = (n: number, d = 0) => loc(n.toFixed(d))
export function clock(t: number, frames = false) {
  const s = Math.max(0, t)
  const m = Math.floor(s / 60)
  const base = `${String(m).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`
  return loc(frames ? `${base}.${String(Math.floor(((s % 1) + 1e-6) * 10))}` : base)
}
export function fileSize(b: number) {
  return b > 1e9 ? tr('{0} জিবি', bn(b / 1e9, 1)) : b > 1e6 ? tr('{0} এমবি', bn(b / 1e6)) : tr('{0} কেবি', bn(Math.max(1, b / 1e3)))
}

export function Sec({ title, children, open = true }: { title: string; children: ReactNode; open?: boolean }) {
  return (
    <details className="sec" open={open}>
      <summary>
        {title}
        <Ic n="down" s={14} />
      </summary>
      <div className="sec-in">{children}</div>
    </details>
  )
}

export function Range({ label, value, min, max, step = 0.01, show, onChange, onDone, reset }: { label: string; value: number; min: number; max: number; step?: number; show?: (v: number) => string; onChange: (v: number) => void; onDone?: () => void; reset?: number }) {
  const id = useId()
  return (
    <div className="f">
      <div className="f-top">
        <label htmlFor={id}>{label}</label>
        <button type="button" className="val" title={reset === undefined ? undefined : tr('আগের মানে ফিরুন')} disabled={reset === undefined || reset === value} onClick={() => onChange(reset!)}>
          {show ? show(value) : bn(value, 2)}
        </button>
      </div>
      <input id={id} type="range" min={min} max={max} step={step} value={value} style={{ '--p': `${((value - min) / (max - min)) * 100}%` } as React.CSSProperties} onChange={(e) => onChange(Number(e.target.value))} onPointerUp={onDone} onKeyUp={onDone} />
    </div>
  )
}

/** A number typed in Bengali or English digits; taken when the field is left or Enter is pressed. */
export function Num({ label, value, digits = 1, min = -Infinity, max = Infinity, unit, onChange }: { label: string; value: number; digits?: number; min?: number; max?: number; unit?: string; onChange: (v: number) => void }) {
  const [text, setText] = useState<string | null>(null)
  const shown = loc(String(Number(value.toFixed(digits))))
  const done = () => {
    if (text === null) return
    const v = Number(text.replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d))))
    setText(null)
    if (Number.isFinite(v) && text.trim()) onChange(Math.min(max, Math.max(min, v)))
  }
  return (
    <label className="num">
      <span>{label}</span>
      <input inputMode="decimal" value={text ?? shown} onChange={(e) => setText(e.target.value)} onBlur={done} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
      {unit && <i>{unit}</i>}
    </label>
  )
}

/** A moment typed as 1:23.5 (or in Bengali digits), or taken from the playhead. */
export function TimeIn({ label, value, onChange, s }: { label: string; value: number | null; onChange: (v: number | null) => void; s: Studio }) {
  const [text, setText] = useState<string | null>(null)
  const done = () => {
    if (text === null) return
    const v = parseStamp(text)
    setText(null)
    onChange(text.trim() ? (v === null ? value : v) : null)
  }
  return (
    <div className="tin">
      <label>
        <span>{label}</span>
        <input inputMode="decimal" placeholder={tr('০:০০')} value={text ?? (value === null ? '' : clock(value, true))} onChange={(e) => setText(e.target.value)} onBlur={done} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
      </label>
      <button type="button" className="ib" title={tr('লাল দাগের সময়টি নিন')} aria-label={tr('{0}: লাল দাগের সময়টি নিন', label)} onClick={() => onChange(Math.round(s.player.time * 100) / 100)}>
        <Ic n="pin" s={15} />
      </button>
    </div>
  )
}

export function Seg<T extends string>({ label, value, options, onChange }: { label?: string; value: T; options: { id: T; name: string; hint?: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="f">
      {label && <div className="f-top">{label}</div>}
      <div className="seg" role="group" aria-label={label}>
        {options.map((o) => (
          <button key={o.id} type="button" title={o.hint && tr(o.hint)} aria-pressed={o.id === value} className={o.id === value ? 'on' : ''} onClick={() => onChange(o.id)}>
            {tr(o.name)}
          </button>
        ))}
      </div>
    </div>
  )
}

export function Pick<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { id: T; name: string }[]; onChange: (v: T) => void }) {
  return (
    <label className="f">
      <span className="f-top">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value as T)}>
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {tr(o.name)}
          </option>
        ))}
      </select>
    </label>
  )
}

export function Toggle({ label, value, onChange, hint }: { label: string; value: boolean; onChange: (v: boolean) => void; hint?: string }) {
  return (
    <label className="tog">
      <span>
        {label}
        {hint && <small>{hint}</small>}
      </span>
      <input type="checkbox" checked={value} onChange={(e) => onChange(e.target.checked)} />
      <i />
    </label>
  )
}

export function Txt({ label, value, onChange, rows = 1, hint, placeholder, focusKey }: { label: string; value: string; onChange: (v: string) => void; rows?: number; hint?: string; placeholder?: string; focusKey?: number }) {
  const id = useId()
  const ref = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    if (!focusKey) return
    ref.current?.focus()
    ref.current?.select()
  }, [focusKey])
  return (
    <div className="f">
      <label className="f-top" htmlFor={id}>
        {label}
      </label>
      {rows > 1 ? <textarea ref={ref} id={id} rows={rows} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} /> : <input id={id} type="text" value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />}
      {hint && <p className="hint">{hint}</p>}
    </div>
  )
}

/** A file of the project, or a new one from the computer (it goes to the folder, not on the timeline). */
export function FilePick({ s, label, kinds, value, empty = tr('এখনো নেই'), ads = false, onChange }: { ads?: boolean; s: Studio; label: string; kinds: MediaKind[]; value: string; empty?: string; onChange: (id: string) => void }) {
  const all = useStudio(s, (x) => x.project.media)
  const ref = useRef<HTMLInputElement>(null)
  const list = all.filter((m) => kinds.includes(m.kind))
  const [open, setOpen] = useState(false)
  return (
    <div className="f">
      <div className="f-top">{label}</div>
      <div className="fpick">
        <select value={value} aria-label={label} onChange={(e) => onChange(e.target.value)}>
          <option value="">{empty}</option>
          {list.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
        <button type="button" className="btn sm" onClick={() => setOpen(true)} title={tr('পাবলিশারের গ্যালারি থেকে নিন')} data-testid="pick-gallery">
          <Ic n="gallery" s={14} />{' '}{tr('গ্যালারি')}</button>
        <button type="button" className="btn sm" onClick={() => ref.current?.click()} title={tr('কম্পিউটার থেকে নিন')}>
          <Ic n="plus" s={14} />{' '}{tr('ফাইল')}</button>
        {open && <Gallery s={s} kinds={kinds} ads={ads} onPick={(m) => onChange(m.id)} onClose={() => setOpen(false)} />}
        <input
          ref={ref}
          type="file"
          hidden
          data-testid="pick-file"
          accept={kinds.map((k) => `${k}/*`).join(',')}
          onChange={(e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (f) void s.takeOne(f, kinds).then((m) => m && onChange(m.id))
          }}
        />
      </div>
    </div>
  )
}

export const SWATCHES = ['#FFFFFF', '#000000', '#0B2746', '#025AB2', '#C8102E', '#FFC20E', '#15803D', '#F97316', '#7C3AED', '#5B6B80']
export function Colour({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <div className="f">
      <div className="f-top">{label}</div>
      <div className="sw">
        {SWATCHES.map((c) => (
          <button key={c} type="button" style={{ background: c }} className={c.toLowerCase() === value.toLowerCase() ? 'on' : ''} aria-label={tr('রং {0}', c)} aria-pressed={c.toLowerCase() === value.toLowerCase()} onClick={() => onChange(c)} />
        ))}
        <label className="sw-any" title={tr('অন্য রং')}>
          <input type="color" value={value} onChange={(e) => onChange(e.target.value.toUpperCase())} aria-label={tr('{0}: অন্য রং', label)} />
        </label>
      </div>
    </div>
  )
}

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current!
    if (!d.open) d.showModal()
  }, [])
  return (
    <dialog
      ref={ref}
      className={`dlg ${wide ? 'wide' : ''}`}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onPointerDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="dlg-in">
        <header>
          <h2>{title}</h2>
          <IBtn n="x" label={tr('বন্ধ করুন')} onClick={onClose} />
        </header>
        {children}
      </div>
    </dialog>
  )
}

/** The language switch in the corner; each language is named in its own letters. */
export function LangBtn() {
  const en = getLang() === 'en'
  return (
    <div className="lang" role="group" aria-label="ভাষা / Language" data-testid="lang">
      <button type="button" lang="bn" className={en ? '' : 'on'} aria-pressed={!en} aria-label="বাংলা" title="বাংলা" onClick={() => setLang('bn')}>
        বাং
      </button>
      <button type="button" lang="en" className={en ? 'on' : ''} aria-pressed={en} aria-label="English" title="English" onClick={() => setLang('en')}>
        EN
      </button>
    </div>
  )
}
