/**
 * r59 — ভিডিও স্টুডিও ২.০: the layers timeline under the main strip. Every timed thing on the
 * video gets its own row (লেখা · গ্রাফিক্স · শেপ · ঝাপসা · শব্দ). Drag a block to move it,
 * drag its edges to change when it starts / ends; edges snap to the playhead, to each other
 * and to the joins between parts. A small pro toolbar adds things at the playhead.
 *
 * Times in the config stay in ORIGINAL-video seconds (as before); this view only maps them to
 * the finished video's clock with sourceToOutput / outputToSource, so cuts and speed changes
 * are respected and nothing else in the studio has to change.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { GRAPHICS, LIMITS, STICKERS, type EditConfig } from '../../lib/videoEdit/config'
import { bnClock, bnDigits } from '../../lib/videoEdit/motion'
import { SFX, sfxLength } from '../../lib/videoEdit/sfxlib'
import { outputAtOrAfter, outputToSource, sourceToOutput, type Timeline } from '../../lib/videoEdit/timeline'
import type { Setter } from './StudioPanels'

export type LayerRow = 'captions' | 'graphics' | 'stickers' | 'blurs' | 'sounds'
export type LayerSel = { row: LayerRow; i: number }

const ROWS: { id: LayerRow; name: string; bar: string; ring: string }[] = [
  { id: 'captions', name: 'লেখা', bar: 'bg-sky-500', ring: 'ring-sky-300' },
  { id: 'graphics', name: 'গ্রাফিক্স', bar: 'bg-rose-500', ring: 'ring-rose-300' },
  { id: 'stickers', name: 'শেপ', bar: 'bg-amber-500', ring: 'ring-amber-300' },
  { id: 'blurs', name: 'ঝাপসা', bar: 'bg-slate-500', ring: 'ring-slate-300' },
  { id: 'sounds', name: 'শব্দ', bar: 'bg-emerald-500', ring: 'ring-emerald-300' },
]

const SNAP_KEY = 'meeha-layers-snap'
const LANE_H = 26
const r1 = (v: number) => Math.round(v * 10) / 10

type Item = { row: LayerRow; i: number; at: number; dur: number | null; a: number; b: number; label: string; fixed?: boolean; lane: number }
type Drag = { sel: LayerSel; mode: 'move' | 'start' | 'end'; px: number; a: number; b: number; at: number; dur: number | null; moved: boolean }

/** Read one timed item from the config (source seconds). */
function timing(cfg: EditConfig, row: LayerRow, i: number): { at: number; dur: number | null } | null {
  const x = row === 'sounds' ? cfg.sounds[i] : (cfg[row] as { at: number; dur: number | null }[])[i]
  if (!x) return null
  return { at: x.at, dur: row === 'sounds' ? null : (x as { dur: number | null }).dur }
}

/** Write one item's start / length back (source seconds). */
export function retime(c: EditConfig, row: LayerRow, i: number, at: number, dur: number | null | undefined): EditConfig {
  const fix = <T extends { at: number }>(list: T[]) => list.map((x, j) => (j === i ? { ...x, at: r1(Math.max(0, at)), ...(dur === undefined ? {} : { dur: dur === null ? null : r1(dur) }) } : x))
  switch (row) {
    case 'captions':
      return { ...c, captions: fix(c.captions) }
    case 'graphics':
      return { ...c, graphics: fix(c.graphics).map((g) => ({ ...g, dur: g.dur ?? 4 })) }
    case 'stickers':
      return { ...c, stickers: fix(c.stickers) }
    case 'blurs':
      return { ...c, blurs: fix(c.blurs) }
    case 'sounds':
      return { ...c, sounds: c.sounds.map((x, j) => (j === i ? { ...x, at: r1(Math.max(0, at)) } : x)) }
  }
}

export function removeLayer(c: EditConfig, s: LayerSel): EditConfig {
  const drop = <T,>(list: T[]) => list.filter((_, j) => j !== s.i)
  return { ...c, [s.row]: drop(c[s.row] as unknown[]) } as EditConfig
}

export function duplicateLayer(c: EditConfig, s: LayerSel, gap: number): EditConfig | null {
  const list = c[s.row] as { at: number; dur?: number | null }[]
  const x = list[s.i]
  const cap = LIMITS[s.row]
  if (!x || list.length >= cap) return null
  const len = typeof x.dur === 'number' ? x.dur : 1
  return { ...c, [s.row]: [...list, { ...x, at: r1(x.at + len + gap) }] } as EditConfig
}

/**
 * r61 রেজর: splits one block in two at `src` (original-video seconds). Sounds are one-shot
 * effects and are not split. Returns null when the cut would leave a piece under 0.3 s.
 */
export function splitLayer(c: EditConfig, s: LayerSel, src: number): EditConfig | null {
  if (s.row === 'sounds') return null
  const list = c[s.row] as { at: number; dur: number | null }[]
  const x = list[s.i]
  if (!x || list.length >= LIMITS[s.row]) return null
  const endAt = x.dur === null ? Infinity : x.at + x.dur
  if (src < x.at + 0.3 || src > endAt - 0.3) return null
  const first = { ...x, dur: r1(src - x.at) }
  const second = { ...x, at: r1(src), dur: x.dur === null ? null : r1(endAt - src) }
  const next = list.map((y, j) => (j === s.i ? first : y))
  next.splice(s.i + 1, 0, second)
  return { ...c, [s.row]: next } as EditConfig
}

export default function StudioLayers({
  tl,
  cfg,
  set,
  time,
  onSeek,
  range,
  playhead,
  sel,
  onSel,
  onOpenTab,
  ar = 16 / 9,
}: {
  tl: Timeline
  cfg: EditConfig
  set: Setter
  time: number
  onSeek: (t: number) => void
  range: { start: number; end: number }
  playhead: () => number | null
  sel: LayerSel | null
  onSel: (s: LayerSel | null) => void
  onOpenTab: (tab: 'graphics') => void
  /** width / height of the picture area (keeps the quick circle round) */
  ar?: number
}) {
  const total = Math.max(0.01, tl.duration)
  const [zoom, setZoom] = useState(1)
  const [snapOn, setSnapOn] = useState(() => {
    try {
      return localStorage.getItem(SNAP_KEY) !== '0'
    } catch {
      return true
    }
  })
  const [guide, setGuide] = useState<number | null>(null)
  // r61 রেজর on the main video: split points (original seconds) and the chosen piece
  const [marks, setMarks] = useState<number[]>([])
  const [piece, setPiece] = useState<{ from: number; to: number } | null>(null)
  const lane = useRef<HTMLDivElement>(null)
  const drag = useRef<Drag | null>(null)

  // first / last moment of the main video on the finished clock
  const mains = tl.segments.filter((s) => s.kind === 'main' && !s.teaser && s.rate > 0)
  const mainA = mains.length ? mains[0].t0 : 0
  const mainB = mains.length ? mains[mains.length - 1].t0 + mains[mains.length - 1].dur : total
  const toOut = (src: number) => sourceToOutput(tl, src) ?? outputAtOrAfter(tl, src) ?? mainB
  const toSrc = (t: number) => {
    const s = outputToSource(tl, t)
    if (s !== null) return s
    if (t <= mainA) return range.start
    return range.end
  }

  const { list: items, lanes } = useMemo(() => {
    const out: Item[] = []
    const push = (row: LayerRow, i: number, at: number, dur: number | null, label: string, fixedLen?: number) => {
      if (at > range.end + 0.01) return
      const a = toOut(at)
      const b = fixedLen !== undefined ? Math.min(total, a + fixedLen) : dur === null ? mainB : Math.max(a + 0.1, at + dur >= range.end ? mainB : toOut(at + dur))
      out.push({ row, i, at, dur, a, b, label, fixed: fixedLen !== undefined, lane: 0 })
    }
    cfg.captions.forEach((c, i) => push('captions', i, c.at, c.dur, c.text || c.sub || 'লেখা'))
    cfg.graphics.forEach((g, i) => push('graphics', i, g.at, g.dur, g.text || GRAPHICS.find((x) => x.id === g.kind)?.name || 'গ্রাফিক'))
    cfg.stickers.forEach((s, i) => push('stickers', i, s.at, s.dur, s.label || STICKERS.find((x) => x.id === s.kind)?.name || 'শেপ'))
    cfg.blurs.forEach((b, i) => push('blurs', i, b.at, b.dur, b.mode === 'pixel' ? 'পিক্সেল' : 'ঝাপসা'))
    cfg.sounds.forEach((s, i) => push('sounds', i, s.at, null, SFX.find((x) => x.id === s.id)?.name || 'শব্দ', sfxLength(s.id)))
    // blocks that overlap in time go on separate lanes of their row, so none hides another
    const lanes: Record<LayerRow, number> = { captions: 1, graphics: 1, stickers: 1, blurs: 1, sounds: 1 }
    for (const r of ROWS) {
      const ends: number[] = []
      for (const it of out.filter((x) => x.row === r.id).sort((x, y) => x.a - y.a || x.i - y.i)) {
        let k = ends.findIndex((e) => e <= it.a + 1e-3)
        if (k < 0) {
          k = ends.length
          ends.push(0)
        }
        ends[k] = it.b
        it.lane = k
      }
      lanes[r.id] = Math.max(1, Math.min(4, ends.length))
    }
    return { list: out, lanes }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cfg.captions, cfg.graphics, cfg.stickers, cfg.blurs, cfg.sounds, tl, range.start, range.end])

  // ---- snapping ----
  const pxPerSec = () => (lane.current ? lane.current.getBoundingClientRect().width / total : 100)
  const snapTo = (t: number, self: LayerSel | null) => {
    if (!snapOn) return { t, hit: null as number | null }
    const tol = 8 / pxPerSec()
    const marks = [time, mainA, mainB, ...tl.segments.map((s) => s.t0)]
    for (const it of items) if (!self || it.row !== self.row || it.i !== self.i) marks.push(it.a, it.b)
    let best = t
    let d = tol
    let hit: number | null = null
    for (const m of marks) {
      if (Math.abs(m - t) < d) {
        d = Math.abs(m - t)
        best = m
        hit = m
      }
    }
    return { t: best, hit }
  }

  const begin = (it: Item, mode: Drag['mode']) => (e: React.PointerEvent) => {
    e.stopPropagation()
    e.preventDefault()
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    drag.current = { sel: { row: it.row, i: it.i }, mode, px: e.clientX, a: it.a, b: it.b, at: it.at, dur: it.dur, moved: false }
    onSel({ row: it.row, i: it.i })
  }
  const move = (e: React.PointerEvent) => {
    const d = drag.current
    if (!d) return
    const dt = (e.clientX - d.px) / pxPerSec()
    if (!d.moved && Math.abs(e.clientX - d.px) < 3) return
    d.moved = true
    const { row, i } = d.sel
    if (d.mode === 'move') {
      const len = d.b - d.a
      let a = Math.max(mainA, Math.min(mainB - 0.1, d.a + dt))
      const s1 = snapTo(a, d.sel)
      const s2 = snapTo(a + len, d.sel)
      if (s1.hit !== null && (s2.hit === null || Math.abs(s1.t - a) <= Math.abs(s2.t - (a + len)))) a = s1.t
      else if (s2.hit !== null) a = s2.t - len
      setGuide(s1.hit ?? s2.hit)
      const at = toSrc(Math.max(mainA, a))
      set((c) => retime(c, row, i, at, undefined))
    } else if (d.mode === 'end') {
      const s = snapTo(Math.max(d.a + 0.2, Math.min(mainB, d.b + dt)), d.sel)
      setGuide(s.hit)
      const endSrc = toSrc(s.t)
      set((c) => retime(c, row, i, d.at, Math.max(0.5, endSrc - d.at)))
    } else {
      const s = snapTo(Math.max(mainA, Math.min(d.b - 0.2, d.a + dt)), d.sel)
      setGuide(s.hit)
      const at = Math.min(toSrc(s.t), d.dur === null ? range.end - 0.5 : d.at + d.dur - 0.5)
      const dur = d.dur === null ? null : Math.max(0.5, d.at + d.dur - at)
      set((c) => retime(c, row, i, at, dur))
    }
  }
  const end = () => {
    const d = drag.current
    drag.current = null
    setGuide(null)
    // a plain click (no drag) also moves the playhead to the block's start
    if (d && !d.moved) onSeek(d.a + 0.05)
  }

  // ---- toolbar actions (all at the playhead) ----
  const here = () => playhead() ?? range.start
  const add = (row: LayerRow) => {
    const at = r1(here())
    if (row === 'captions') {
      if (cfg.captions.length >= LIMITS.captions) return
      set((c) => ({ ...c, captions: [...c.captions, { text: 'নতুন লেখা', sub: '', style: 'tag', pos: 'tl', at, dur: 4 }] }))
      onSel({ row, i: cfg.captions.length })
    } else if (row === 'stickers') {
      if (cfg.stickers.length >= LIMITS.stickers) return
      set((c) => ({ ...c, stickers: [...c.stickers, { kind: 'circle', x: ar < 1 ? 0.28 : 0.38, y: 0.32, w: ar < 1 ? 0.43 : 0.24, h: Math.min(0.9, (ar < 1 ? 0.43 : 0.24) * 0.84 * ar), angle: 0, color: '#EF4444', label: '', at, dur: 4 }] }))
      onSel({ row, i: cfg.stickers.length })
    } else if (row === 'blurs') {
      if (cfg.blurs.length >= LIMITS.blurs) return
      set((c) => ({ ...c, blurs: [...c.blurs, { x: 0.35, y: 0.3, w: 0.3, h: 0.3, mode: 'blur', at, dur: 4 }] }))
      onSel({ row, i: cfg.blurs.length })
    }
  }
  const cutHere = () => {
    const p = here()
    const from = Math.max(range.start, Math.min(p, range.end - 0.5))
    const to = Math.min(range.end, from + 3)
    if (cfg.cuts.length >= LIMITS.cuts) return
    set((c) => ({ ...c, cuts: [...c.cuts, { from: r1(from), to: r1(to) }] }))
  }
  /** S / ✂ রেজর: the selected block splits at the playhead; with nothing selected, the main video gets a split point. */
  const razor = () => {
    const p = playhead()
    if (p === null) return
    if (sel) {
      const next = splitLayer(cfg, sel, p)
      if (next) {
        set(() => next)
        onSel({ row: sel.row, i: sel.i + 1 })
        return
      }
    }
    if (p <= range.start + 0.2 || p >= range.end - 0.2) return
    setMarks((m) => (m.some((x) => Math.abs(x - p) < 0.2) ? m : [...m, r1(p)].sort((a, b) => a - b)))
    onSel(null)
  }
  const pieces = useMemo(() => {
    const inside = marks.filter((m) => m > range.start && m < range.end)
    if (!inside.length) return []
    const pts = [range.start, ...inside, range.end]
    return pts.slice(1).map((to, k) => ({ from: pts[k], to }))
  }, [marks, range.start, range.end])
  const dropPiece = () => {
    if (!piece || cfg.cuts.length >= LIMITS.cuts) return
    set((c) => ({ ...c, cuts: [...c.cuts, { from: r1(piece.from), to: r1(piece.to) }] }))
    setMarks((m) => m.filter((x) => x !== piece.from && x !== piece.to))
    setPiece(null)
  }

  const toPlayhead = (edge: 'start' | 'end') => {
    if (!sel) return
    const t = timing(cfg, sel.row, sel.i)
    const p = playhead()
    if (!t || p === null) return
    if (edge === 'start') {
      const endSrc = t.dur === null ? null : t.at + t.dur
      set((c) => retime(c, sel.row, sel.i, p, endSrc === null ? undefined : Math.max(0.5, endSrc - p)))
    } else if (sel.row !== 'sounds') {
      set((c) => retime(c, sel.row, sel.i, t.at, Math.max(0.5, p - t.at)))
    }
  }

  // Delete / Ctrl+D / [ ] on the selected block (never while typing)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null
      if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return
      const mod = e.ctrlKey || e.metaKey
      if (!mod && (e.key === 's' || e.key === 'S')) {
        e.preventDefault()
        razor()
        return
      }
      if (!sel) {
        if (piece && (e.key === 'Delete' || e.key === 'Backspace') && !mod) {
          e.preventDefault()
          dropPiece()
        }
        return
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && !mod) {
        e.preventDefault()
        set((c) => removeLayer(c, sel))
        onSel(null)
      } else if (mod && e.key.toLowerCase() === 'd') {
        e.preventDefault()
        set((c) => duplicateLayer(c, sel, 0.2) ?? c)
      } else if (!mod && (e.key === '[' || e.key === ']')) {
        e.preventDefault()
        toPlayhead(e.key === '[' ? 'start' : 'end')
      } else if (e.key === 'Escape') {
        onSel(null)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sel, cfg, tl, piece, marks, range.start, range.end])

  // drop a stale selection (the item was removed elsewhere)
  useEffect(() => {
    if (sel && !timing(cfg, sel.row, sel.i)) onSel(null)
  }, [cfg, sel, onSel])

  const pct = (t: number) => `${(t / total) * 100}%`
  // ruler ticks: about one every 60–120 px
  const step = useMemo(() => {
    const w = (lane.current?.getBoundingClientRect().width ?? 800) * 1
    const per = w / total
    for (const s of [1, 2, 5, 10, 15, 30, 60, 120, 300]) if (s * per >= 70) return s
    return 600
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [total, zoom])
  const ticks: number[] = []
  for (let t = 0; t <= total + 1e-6; t += step) ticks.push(t)

  const tb = 'inline-flex items-center gap-1 rounded-md border border-neutral-200 bg-white px-2 py-1 text-[11.5px] font-medium text-neutral-700 hover:bg-neutral-50 disabled:opacity-40'
  const selItem = sel ? items.find((x) => x.row === sel.row && x.i === sel.i) : undefined

  return (
    <div className="mt-2 rounded-xl border border-neutral-200 bg-neutral-50/60 p-2" data-testid="layers">
      {/* pro toolbar */}
      <div className="flex items-center gap-1.5 flex-wrap mb-2" role="toolbar" aria-label="লেয়ার টুলবার">
        <span className="text-[11.5px] font-semibold text-neutral-600 mr-1">প্লে-হেডে যোগ:</span>
        <button type="button" className={tb} onClick={() => add('captions')} disabled={cfg.captions.length >= LIMITS.captions} data-testid="tb-add-text">
          + লেখা
        </button>
        <button type="button" className={tb} onClick={() => onOpenTab('graphics')} data-testid="tb-add-graphic">
          + গ্রাফিক্স
        </button>
        <button type="button" className={tb} onClick={() => add('stickers')} disabled={cfg.stickers.length >= LIMITS.stickers} data-testid="tb-add-shape">
          + শেপ
        </button>
        <button type="button" className={tb} onClick={() => add('blurs')} disabled={cfg.blurs.length >= LIMITS.blurs} data-testid="tb-add-blur">
          + ঝাপসা
        </button>
        <button type="button" className={tb} onClick={cutHere} title="প্লে-হেড থেকে ৩ সেকেন্ড বাদ — পরে সম্পাদনা প্যানেলে ঠিক করুন" data-testid="tb-cut">
          ✂ এখান থেকে কাটুন
        </button>
        <button type="button" className={`${tb} border-red-300 text-red-700`} onClick={razor} title="রেজর (S): বাছাই করা ব্লক প্লে-হেডে দুই ভাগ হবে; কিছু বাছাই না থাকলে মূল ভিডিওতে কাটার দাগ পড়বে" data-testid="tb-razor">
          ✂ রেজর (S)
        </button>
        {piece && (
          <button type="button" className={`${tb} bg-red-600 border-red-600 text-white hover:bg-red-700`} onClick={dropPiece} title="Delete" data-testid="tb-drop-piece">
            এই অংশ বাদ দিন ({bnDigits(r1(piece.to - piece.from))} সে.)
          </button>
        )}
        {marks.length > 0 && (
          <button type="button" className={tb} onClick={() => { setMarks([]); setPiece(null) }} title="সব কাটার দাগ মুছুন">
            দাগ মুছুন
          </button>
        )}
        <span className="mx-1 h-5 w-px bg-neutral-300" />
        <button type="button" className={tb} disabled={!sel} onClick={() => toPlayhead('start')} title="শুরু প্লে-হেডে ( [ )">
          ⇤ শুরু এখানে
        </button>
        <button type="button" className={tb} disabled={!sel || sel.row === 'sounds'} onClick={() => toPlayhead('end')} title="শেষ প্লে-হেডে ( ] )">
          শেষ এখানে ⇥
        </button>
        <button type="button" className={tb} disabled={!sel} onClick={() => sel && set((c) => duplicateLayer(c, sel, 0.2) ?? c)} title="Ctrl + D" data-testid="tb-dup">
          কপি
        </button>
        <button
          type="button"
          className={`${tb} text-red-600`}
          disabled={!sel}
          onClick={() => {
            if (!sel) return
            set((c) => removeLayer(c, sel))
            onSel(null)
          }}
          title="Delete"
          data-testid="tb-del"
        >
          মুছুন
        </button>
        <span className="flex-1" />
        <button
          type="button"
          className={`${tb} ${snapOn ? 'border-brand-400 text-brand-700 bg-brand-50' : ''}`}
          aria-pressed={snapOn}
          onClick={() => {
            setSnapOn((v) => {
              try {
                localStorage.setItem(SNAP_KEY, v ? '0' : '1')
              } catch {
                /* private mode */
              }
              return !v
            })
          }}
          data-testid="tb-snap"
          title="টানার সময় প্লে-হেড ও অন্য ব্লকের কিনারায় লেগে যাবে"
        >
          চুম্বক {snapOn ? 'চালু' : 'বন্ধ'}
        </button>
        <button type="button" className={tb} onClick={() => setZoom((z) => Math.max(1, z / 1.5))} disabled={zoom <= 1} aria-label="ছোট করুন">
          −
        </button>
        <span className="text-[11px] tabular-nums text-neutral-500 w-8 text-center">{bnDigits(Math.round(zoom * 10) / 10)}×</span>
        <button type="button" className={tb} onClick={() => setZoom((z) => Math.min(12, z * 1.5))} disabled={zoom >= 12} aria-label="বড় করুন" data-testid="tb-zoom-in">
          +
        </button>
      </div>

      <div className="flex">
        {/* row names */}
        <div className="shrink-0 w-[58px] pt-4">
          <div className="flex items-center text-[11px] font-medium text-neutral-500" style={{ height: LANE_H + 1 }}>
            <span className="w-2 h-2 rounded-full mr-1.5 bg-neutral-700" />
            ভিডিও
          </div>
          {ROWS.map((r) => (
            <div key={r.id} className="flex items-center text-[11px] font-medium text-neutral-500" style={{ height: LANE_H * lanes[r.id] + 1 }}>
              <span className={`w-2 h-2 rounded-full mr-1.5 ${r.bar}`} />
              {r.name}
            </div>
          ))}
        </div>
        <div className="flex-1 overflow-x-auto overflow-y-hidden">
          <div ref={lane} className="relative select-none" style={{ width: `${zoom * 100}%`, minWidth: '100%' }} onPointerMove={move} onPointerUp={end} onPointerCancel={end}>
            {/* ruler — click to move the playhead */}
            <div
              className="relative h-4 cursor-pointer border-b border-neutral-200"
              onPointerDown={(e) => {
                const r = lane.current!.getBoundingClientRect()
                onSeek(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * total)
              }}
            >
              {ticks.map((t) => (
                <span key={t} className="absolute top-0 h-full border-l border-neutral-300 pl-0.5 text-[9.5px] leading-[14px] text-neutral-400 tabular-nums" style={{ left: pct(t) }}>
                  {bnClock(t)}
                </span>
              ))}
            </div>
            {/* the parts that are not the main video (ইন্ট্রো, বিজ্ঞাপন …) are shaded: nothing sits there */}
            {tl.segments
              .filter((s) => s.kind !== 'main' || s.teaser)
              .map((s, k) => (
                <span key={k} className="absolute top-4 bottom-0 bg-neutral-200/70 pointer-events-none" style={{ left: pct(s.t0), width: pct(s.dur) }} />
              ))}
            {/* r61: the main video; ✂ রেজর puts split points here, a click picks a piece to leave out */}
            <div className="relative border-b border-neutral-200" style={{ height: LANE_H + 1 }} data-testid="layer-row-main">
              {(pieces.length ? pieces : [{ from: range.start, to: range.end }]).map((pc, k) => {
                const a = toOut(pc.from)
                const b = toOut(pc.to)
                const on = !!piece && piece.from === pc.from && piece.to === pc.to
                if (b - a < 0.05) return null
                return (
                  <button
                    type="button"
                    key={k}
                    className={`absolute top-[4px] h-[20px] rounded-md text-[10.5px] leading-[20px] px-1.5 overflow-hidden whitespace-nowrap text-left ${on ? 'bg-red-600 text-white ring-2 ring-red-300 z-10' : 'bg-neutral-700/85 text-white hover:bg-neutral-800'}`}
                    style={{ left: pct(a), width: `max(8px, calc(${pct(b - a)} - 2px))` }}
                    onPointerDown={(e) => {
                      e.stopPropagation()
                      onSel(null)
                      if (pieces.length) setPiece(on ? null : pc)
                      onSeek(a + 0.05)
                    }}
                    title={pieces.length ? `${bnClock(a, true)}–${bnClock(b, true)} · বেছে নিয়ে "এই অংশ বাদ দিন" বা Delete` : 'প্লে-হেড রেখে ✂ রেজর (S) চাপুন — ভিডিও এখানে দুই ভাগ হবে'}
                    data-testid={`main-piece-${k}`}
                  >
                    {pieces.length ? `অংশ ${bnDigits(k + 1)}` : 'মূল ভিডিও'}
                  </button>
                )
              })}
              {marks.map((m) => (
                <span key={m} className="absolute top-0 bottom-0 w-0.5 -ml-px bg-red-500 pointer-events-none z-10" style={{ left: pct(toOut(m)) }} />
              ))}
            </div>
            {ROWS.map((r) => (
              <div key={r.id} className="relative border-b border-neutral-100" style={{ height: LANE_H * lanes[r.id] + 1 }} data-testid={`layer-row-${r.id}`} onPointerDown={() => onSel(null)}>
                {items
                  .filter((it) => it.row === r.id)
                  .map((it) => {
                    const on = sel?.row === it.row && sel.i === it.i
                    return (
                      <div
                        key={it.i}
                        className={`absolute h-[20px] rounded-md ${r.bar} text-white text-[10.5px] leading-[20px] px-1.5 overflow-hidden whitespace-nowrap cursor-grab active:cursor-grabbing shadow-sm ${on ? `ring-2 ring-offset-1 ${r.ring} z-10` : 'opacity-90 hover:opacity-100'}`}
                        style={{ left: pct(it.a), width: `max(10px, ${pct(it.b - it.a)})`, top: 4 + Math.min(it.lane, 3) * LANE_H }}
                        title={`${it.label} · ${bnClock(it.a, true)}${it.fixed ? '' : `–${bnClock(it.b, true)}`}${it.dur === null && !it.fixed ? ' (শেষ পর্যন্ত)' : ''}`}
                        onPointerDown={begin(it, 'move')}
                        data-testid={`layer-${it.row}-${it.i}`}
                      >
                        {!it.fixed && <span className="absolute left-0 top-0 bottom-0 w-1.5 cursor-ew-resize bg-black/15 hover:bg-black/30" onPointerDown={begin(it, 'start')} data-testid="layer-edge-start" />}
                        <span className="pointer-events-none pl-1">{it.label}</span>
                        {!it.fixed && <span className="absolute right-0 top-0 bottom-0 w-1.5 cursor-ew-resize bg-black/15 hover:bg-black/30" onPointerDown={begin(it, 'end')} data-testid="layer-edge-end" />}
                      </div>
                    )
                  })}
              </div>
            ))}
            {guide !== null && <span className="absolute top-0 bottom-0 w-px bg-fuchsia-500 pointer-events-none z-20" style={{ left: pct(guide) }} />}
            <span className="absolute top-0 bottom-0 w-0.5 -ml-px bg-red-600 pointer-events-none z-20" style={{ left: pct(time) }} />
          </div>
        </div>
      </div>
      <p className="mt-1 text-[10.5px] text-neutral-400">
        {selItem ? `বাছাই: ${selItem.label} · ${bnClock(selItem.a, true)} থেকে · ` : ''}ব্লক টেনে সরান, দুই কিনারা টেনে সময় বদলান · S = রেজর (কাটা) · Delete = মুছুন · Ctrl+D = কপি · [ ] = শুরু/শেষ প্লে-হেডে
      </p>
    </div>
  )
}
