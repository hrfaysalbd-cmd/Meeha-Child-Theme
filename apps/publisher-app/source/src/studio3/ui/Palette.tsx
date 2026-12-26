/** r68 — Ctrl+K: type a word and put any tool, template, preset, transition, sound or design to work without looking for its tab. */
import { useEffect, useMemo, useRef, useState } from 'react'
import { applyTemplate, levelVoices, trimHere } from '../actions'
import { applyPreset, usePresets } from '../presets'
import type { Studio } from '../store'
import { Ic } from './bits'
import { LIB_TABS, LISTS, placeThing, placeTrans, type LibTab } from './Library'
import { MUSIC_THINGS, SFX_THINGS, TEMPLATES, TRANS } from './things'
import { TOOLS, type ToolId } from './Tools'
import { tr } from '../i18n'

export interface Command {
  key: string
  name: string
  hint?: string
  group: string
  icon: string
  run: () => void
}
const KEY = 'meeha-studio3:recent'
const recent = (): string[] => {
  try {
    const l = JSON.parse(localStorage.getItem(KEY) || '[]')
    return Array.isArray(l) ? l.filter((x) => typeof x === 'string').slice(0, 12) : []
  } catch {
    return []
  }
}
export const remember = (key: string) => {
  try {
    localStorage.setItem(KEY, JSON.stringify([key, ...recent().filter((x) => x !== key)].slice(0, 12)))
  } catch {
    // private mode: nothing is remembered
  }
}

export function Palette({ s, onClose, onTool, onPreset, onGallery, onExport }: { s: Studio; onClose: () => void; onTool: (tab: LibTab, tool?: ToolId) => void; onPreset: () => void; onGallery: () => void; onExport: () => void }) {
  const [q, setQ] = useState('')
  const [at, setAt] = useState(0)
  const ref = useRef<HTMLDialogElement>(null)
  const list = useRef<HTMLUListElement>(null)
  const presets = usePresets(s.root)
  useEffect(() => {
    if (!ref.current!.open) ref.current!.showModal()
  }, [])
  const all = useMemo<Command[]>(() => {
    const cmd = (key: string, name: string, icon: string, run: () => void, hint?: string): Command => ({ key: `do-${key}`, name, hint, group: tr('কাজ'), icon, run })
    return [
      ...presets.map((x): Command => ({ key: `preset-${x.id}`, name: x.name, hint: tr('এক চাপে পুরো সাজ'), group: tr('প্রিসেট'), icon: 'preset', run: () => void applyPreset(s, x) })),
      cmd('gallery', tr('গ্যালারি থেকে বিজ্ঞাপন বা ছবি নিন'), 'media', onGallery),
      cmd('save-preset', tr('এখনকার সাজ প্রিসেট করে রাখুন'), 'preset', onPreset),
      cmd('split', tr('লাল দাগে কাটুন'), 'cut', () => s.split(), 'S'),
      cmd('trim-a', tr('লাল দাগের আগেরটুকু বাদ'), 'trima', () => trimHere(s, 'start'), 'Q'),
      cmd('trim-b', tr('লাল দাগের পরেরটুকু বাদ'), 'trimb', () => trimHere(s, 'end'), 'W'),
      cmd('level', tr('সব কণ্ঠ সমান মাত্রায় আনুন'), 'sound', () => levelVoices(s)),
      cmd('export', tr('ভিডিও তৈরি করুন'), 'download', onExport),
      ...TOOLS.map((t): Command => ({ key: `tool-${t.id}`, name: tr(t.name), hint: tr(t.hint ?? ''), group: tr('টুল'), icon: 'tools', run: () => onTool('tools', t.id) })),
      ...LIB_TABS.map((t): Command => ({ key: `tab-${t.id}`, name: tr(t.name), hint: tr('এই ট্যাব খুলুন'), group: tr('ট্যাব'), icon: t.icon, run: () => onTool(t.id) })),
      ...TEMPLATES.map((t): Command => ({ key: `look-${t.id}`, name: tr(t.name), hint: tr(t.hint ?? ''), group: tr('টেমপ্লেট'), icon: 'looks', run: () => applyTemplate(s, t) })),
      ...TRANS.map((t): Command => ({ key: `trans-${t.id}`, name: tr(t.name), hint: tr(t.hint ?? ''), group: tr('ট্রানজিশন'), icon: 'trans', run: () => placeTrans(s, t.id) })),
      ...[...Object.values(LISTS).flat(), ...MUSIC_THINGS, ...SFX_THINGS].map((t): Command => ({ key: t.key, name: tr(t.name), hint: tr(t.hint ?? ''), group: tr(t.group), icon: t.key.startsWith('music') || t.key.startsWith('sfx') ? 'music' : 'plus', run: () => placeThing(s, t) })),
    ]
  }, [s, presets, onGallery, onPreset, onExport, onTool])
  const shown = useMemo(() => {
    const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean)
    if (!words.length) {
      const last = recent().flatMap((k) => all.find((c) => c.key === k) ?? [])
      return [...last, ...all.filter((c) => (c.group === tr('প্রিসেট') || c.group === tr('কাজ') || c.group === tr('টুল')) && !last.includes(c))].slice(0, 40)
    }
    const score = (c: Command) => {
      const n = c.name.toLowerCase()
      const rest = `${n} ${c.hint ?? ''} ${c.group}`.toLowerCase()
      return words.every((w) => rest.includes(w)) ? (n.startsWith(words[0]) ? 0 : words.every((w) => n.includes(w)) ? 1 : 2) : 9
    }
    return all.map((c) => [score(c), c] as const).filter(([x]) => x < 9).sort((a, b) => a[0] - b[0]).map(([, c]) => c).slice(0, 60)
  }, [q, all])
  useEffect(() => setAt(0), [q])
  useEffect(() => {
    // braces matter: newer Chrome returns a promise here, and React would take it for a cleanup
    list.current?.querySelector('.on')?.scrollIntoView({ block: 'nearest' })
  }, [at])
  const go = (c: Command | undefined) => {
    if (!c) return
    remember(c.key)
    onClose()
    c.run()
  }
  return (
    <dialog ref={ref} className="dlg pal" aria-label={tr('সব খুঁজুন')} onCancel={(e) => (e.preventDefault(), onClose())} onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <label className="srch">
        <Ic n="search" s={18} />
        <input
          type="search"
          autoFocus
          value={q}
          placeholder={tr('টুল, টেমপ্লেট, শব্দ, ট্রানজিশন, যা দরকার লিখুন')}
          aria-label={tr('সব খুঁজুন')}
          data-testid="palette-in"
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault()
              setAt((i) => Math.min(shown.length - 1, Math.max(0, i + (e.key === 'ArrowDown' ? 1 : -1))))
            } else if (e.key === 'Enter') {
              e.preventDefault()
              go(shown[at])
            } else if (e.key === 'Escape') {
              // otherwise the first press only empties the search field
              e.preventDefault()
              onClose()
            }
          }}
        />
      </label>
      <ul ref={list} role="listbox" aria-label={tr('ফল')}>
        {shown.map((c, i) => (
          <li key={c.key}>
            <button type="button" role="option" aria-selected={i === at} className={i === at ? 'on' : ''} onPointerMove={() => i !== at && setAt(i)} onClick={() => go(c)}>
              <Ic n={c.icon} s={17} />
              <span>
                <b>{c.name}</b>
                {c.hint && <small>{c.hint}</small>}
              </span>
              <i>{c.group}</i>
            </button>
          </li>
        ))}
        {!shown.length && <li className="hint">{tr('এই নামে কিছু নেই। অন্য শব্দে খুঁজুন।')}</li>}
      </ul>
    </dialog>
  )
}
