/**
 * r59 — "গ্রাফিক্স" tab: ready-made animated graphics (graphics.ts). Pick one from the
 * gallery and it lands at the playhead; drag it on the preview to place it, drag the
 * corner to size it; type its words and numbers here. Each card in the gallery is the
 * real design, drawn with the same code as the export.
 */
import { useEffect, useRef, useState } from 'react'
import { GRAPHICS, GRAPHIC_COLORS, LIMITS, graphicAspect, type EditConfig, type Graphic, type GraphicKind } from '../../lib/videoEdit/config'
import { drawGraphic } from '../../lib/videoEdit/graphics'
import { loadFonts } from '../../lib/videoEdit/assets'
import { bnNumber } from '../ui'
import { IconCopy, IconTrash } from '../Icon'
import { Section, TextInput, TimeField } from './StudioFields'
import type { Setter } from './StudioPanels'

const r1 = (v: number) => Math.round(v * 10) / 10

/** A gallery card: the design itself, looping its entrance. */
function GraphicThumb({ kind, active }: { kind: GraphicKind; active: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = ref.current
    if (!c) return
    const def = GRAPHICS.find((g) => g.id === kind)!
    const W = 480
    const H = 270
    c.width = W
    c.height = H
    const ctx = c.getContext('2d')!
    // the design fills most of the card, centred
    const w = Math.min(0.9, (0.78 * H) / (graphicAspect(kind) * W))
    const g: Graphic = { kind, x: (1 - w) / 2, y: (1 - (w * W * graphicAspect(kind)) / H) / 2, w, text: def.text, sub: def.sub, value: def.value, value2: def.value2, color: def.color, at: 0, dur: 1e6 }
    let raf = 0
    let t0 = performance.now()
    const paint = (now: number) => {
      const loop = kind === 'timer' ? 4 : 3.2
      let t = (now - t0) / 1000
      if (!active) t = 2.6
      else if (t > loop) {
        t0 = now
        t = 0
      }
      const grad = ctx.createLinearGradient(0, 0, W, H)
      grad.addColorStop(0, '#334155')
      grad.addColorStop(1, '#0F172A')
      ctx.fillStyle = grad
      ctx.fillRect(0, 0, W, H)
      drawGraphic(ctx, g, { x: 0, y: 0, w: W, h: H }, t)
      if (active) raf = requestAnimationFrame(paint)
    }
    let live = true
    loadFonts()
      .catch(() => undefined)
      .then(() => {
        if (live) raf = requestAnimationFrame(paint)
      })
    return () => {
      live = false
      cancelAnimationFrame(raf)
    }
  }, [kind, active])
  return <canvas ref={ref} className="block w-full rounded-lg" style={{ aspectRatio: '16 / 9' }} />
}

function NumField({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return (
    <label className="block">
      <span className="block text-[11.5px] text-neutral-500 mb-1">{label}</span>
      <input
        type="number"
        value={value}
        onChange={(e) => onChange(Number(e.target.value) || 0)}
        className="w-[110px] rounded-lg border border-neutral-200 px-2 py-1.5 text-[13px] tabular-nums"
      />
    </label>
  )
}

export default function GraphicsPanel({
  cfg,
  set,
  range,
  playhead,
  selected,
  onSelect,
  ar = 16 / 9,
}: {
  cfg: EditConfig
  set: Setter
  range: { start: number; end: number }
  playhead: () => number | null
  selected: number | null
  onSelect: (i: number | null) => void
  /** r61: width / height of the video area — on a tall (9:16) video graphics start wider */
  ar?: number
}) {
  const [hover, setHover] = useState<GraphicKind | null>(null)
  const here = () => {
    const p = playhead() ?? range.start
    return r1(Math.max(range.start, Math.min(p, range.end - 0.5)))
  }
  const update = (i: number, patch: Partial<Graphic>) => set((c) => ({ ...c, graphics: c.graphics.map((x, j) => (j === i ? { ...x, ...patch } : x)) }))
  const full = cfg.graphics.length >= LIMITS.graphics

  function add(kind: GraphicKind) {
    const d = GRAPHICS.find((g) => g.id === kind)!
    // r61: on a tall video the landscape sizes are too small — widen and keep inside the frame
    let place = d.place
    if (ar < 0.9 && kind !== 'timer' && d.place.w < 0.9) {
      const w = Math.min(0.92, d.place.w * 1.65)
      place = { w, x: Math.min(d.place.x, 1 - w - 0.04), y: d.place.y }
    }
    const g: Graphic = { kind, ...place, text: d.text, sub: d.sub, value: d.value, value2: d.value2, color: d.color, at: here(), dur: d.dur }
    set((c) => ({ ...c, graphics: [...c.graphics, g] }))
    onSelect(cfg.graphics.length)
  }

  return (
    <div data-testid="graphics-panel">
      <Section title="প্রি-মেড গ্রাফিক্স" hint="একটিতে চাপ দিলে প্রিভিউ যেখানে থেমে আছে সেখানে বসবে। প্রিভিউতে টেনে জায়গা আর কোণা টেনে মাপ ঠিক করুন।">
        <div className="grid grid-cols-2 gap-2">
          {GRAPHICS.map((g) => (
            <button
              key={g.id}
              type="button"
              disabled={full}
              onClick={() => add(g.id)}
              onMouseEnter={() => setHover(g.id)}
              onMouseLeave={() => setHover(null)}
              className="text-left rounded-xl border border-neutral-200 hover:border-brand-400 p-1.5 disabled:opacity-50"
              data-testid={`graphic-add-${g.id}`}
            >
              <GraphicThumb kind={g.id} active={hover === g.id} />
              <span className="block text-[12.5px] font-semibold text-neutral-800 mt-1 px-0.5">{g.name}</span>
              <span className="block text-[11px] text-neutral-500 px-0.5 leading-snug">{g.hint}</span>
            </button>
          ))}
        </div>
        {full && <p className="mt-2 text-[11.5px] text-amber-700">একটি ভিডিওতে সর্বোচ্চ {bnNumber(LIMITS.graphics)}টি গ্রাফিক্স।</p>}
      </Section>

      {cfg.graphics.length > 0 && (
        <Section title="বসানো গ্রাফিক্স" hint="যেটিতে চাপ দেবেন সেটি প্রিভিউতে সরানো যাবে। টাইমলাইনের “গ্রাফিক্স” সারিতেও টেনে সময় বদলানো যায়।">
          <div className="space-y-2">
            {cfg.graphics.map((g, i) => {
              const def = GRAPHICS.find((x) => x.id === g.kind)!
              const on = selected === i
              return (
                <div
                  key={i}
                  onClick={() => onSelect(i)}
                  className={`rounded-xl border p-2.5 cursor-pointer ${on ? 'border-brand-500 ring-2 ring-brand-500/20' : 'border-neutral-200'}`}
                  data-testid={`graphic-item-${i}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13px] font-semibold text-neutral-800">
                      {def.name} {on && <span className="text-[11px] font-normal text-brand-700">· প্রিভিউতে সরানো যাবে</span>}
                    </span>
                    <span className="flex items-center gap-2">
                      <button
                        type="button"
                        title="আরেকটি কপি"
                        disabled={full}
                        onClick={(e) => {
                          e.stopPropagation()
                          set((c) => ({ ...c, graphics: [...c.graphics, { ...g, at: r1(g.at + g.dur), y: Math.min(0.85, g.y + 0.04) }] }))
                        }}
                        className="text-neutral-500 hover:text-neutral-800 disabled:opacity-40"
                      >
                        <IconCopy className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        aria-label="সরান"
                        onClick={(e) => {
                          e.stopPropagation()
                          set((c) => ({ ...c, graphics: c.graphics.filter((_, j) => j !== i) }))
                          onSelect(null)
                        }}
                        className="text-red-500 hover:text-red-700"
                      >
                        <IconTrash className="w-4 h-4" />
                      </button>
                    </span>
                  </div>
                  {on && (
                    <div className="mt-2 space-y-2" onClick={(e) => e.stopPropagation()}>
                      <TextInput label={def.labels.text} value={g.text} max={LIMITS.graphicText} onChange={(v) => update(i, { text: v })} />
                      {def.labels.sub && <TextInput label={def.labels.sub} value={g.sub} max={LIMITS.graphicSub} onChange={(v) => update(i, { sub: v })} />}
                      {(def.labels.value || def.labels.value2) && (
                        <div className="flex gap-3 flex-wrap">
                          {def.labels.value && <NumField label={def.labels.value} value={g.value} onChange={(v) => update(i, { value: v })} />}
                          {def.labels.value2 && <NumField label={def.labels.value2} value={g.value2} onChange={(v) => update(i, { value2: v })} />}
                        </div>
                      )}
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11.5px] text-neutral-500 mr-1">রং</span>
                        {GRAPHIC_COLORS.map((c) => (
                          <button
                            key={c.id}
                            type="button"
                            title={c.name}
                            onClick={() => update(i, { color: c.id })}
                            className={`w-6 h-6 rounded-full border-2 ${g.color === c.id ? 'border-neutral-900' : 'border-white shadow'}`}
                            style={{ background: c.hex }}
                          />
                        ))}
                      </div>
                      <div className="flex gap-3 flex-wrap items-end">
                        <TimeField label="কখন থেকে" value={g.at} min={0} max={range.end} onChange={(v) => update(i, { at: v })} onPlayhead={() => update(i, { at: here() })} />
                        <label className="block">
                          <span className="block text-[11.5px] text-neutral-500 mb-1">কতক্ষণ (সেকেন্ড)</span>
                          <input
                            type="number"
                            min={0.5}
                            max={600}
                            step={0.5}
                            value={g.dur}
                            onChange={(e) => update(i, { dur: Math.min(600, Math.max(0.5, Number(e.target.value) || 0.5)) })}
                            className="w-[84px] rounded-lg border border-neutral-200 px-2 py-1.5 text-[13px]"
                          />
                        </label>
                      </div>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </Section>
      )}
    </div>
  )
}
