/**
 * r59 — the selected ready-made graphic over the preview: drag to move, drag the corner
 * to size it (its height follows the design). Positions are fractions of the video area,
 * so they stay right in every format. Snaps to the safe edges and the centre line.
 */
import { useEffect, useRef, useState } from 'react'
import { graphicAspect, type EditConfig } from '../../lib/videoEdit/config'
import type { Layout } from '../../lib/videoEdit/timeline'
import type { Setter } from './StudioPanels'

type Drag = { mode: 'move' | 'size'; px: number; py: number; x: number; y: number; w: number }

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
/** Snap a fraction to the 5% safe edges and the centre when within 1.2%. */
function snap(v: number, size: number) {
  const marks: [number, number][] = [
    [0.05, 0],
    [1 - 0.05 - size, 0],
    [0.5 - size / 2, 0],
  ]
  for (const [m] of marks) if (Math.abs(v - m) < 0.012) return m
  return v
}

export default function GraphicOverlay({ canvas, cfg, L, index, set }: { canvas: HTMLCanvasElement | null; cfg: EditConfig; L: Layout; index: number; set: Setter }) {
  const [box, setBox] = useState<{ x: number; y: number; w: number } | null>(null)
  const drag = useRef<Drag | null>(null)

  useEffect(() => {
    if (!canvas) return
    const update = () => setBox({ x: canvas.offsetLeft, y: canvas.offsetTop, w: canvas.offsetWidth })
    update()
    const ro = new ResizeObserver(update)
    ro.observe(canvas)
    window.addEventListener('resize', update)
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', update)
    }
  }, [canvas])

  const g = cfg.graphics[index]
  if (!g || !box || !box.w) return null
  const k = box.w / L.W
  const v = L.video
  const asp = graphicAspect(g.kind)
  const hFrac = (g.w * v.w * asp) / v.h
  const style = {
    left: box.x + (v.x + g.x * v.w) * k,
    top: box.y + (v.y + g.y * v.h) * k,
    width: g.w * v.w * k,
    height: g.w * v.w * asp * k,
  }

  const start = (mode: Drag['mode']) => (e: React.PointerEvent) => {
    e.stopPropagation()
    e.preventDefault()
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    drag.current = { mode, px: e.clientX, py: e.clientY, x: g.x, y: g.y, w: g.w }
  }
  const move = (e: React.PointerEvent) => {
    const d = drag.current
    if (!d) return
    e.stopPropagation()
    const dx = (e.clientX - d.px) / (v.w * k)
    const dy = (e.clientY - d.py) / (v.h * k)
    set((c) => ({
      ...c,
      graphics: c.graphics.map((x, j) => {
        if (j !== index) return x
        if (d.mode === 'move') {
          const nx = snap(clamp(d.x + dx, -0.1, 1 - d.w * 0.3), d.w)
          const ny = snap(clamp(d.y + dy, -0.1, 1 - hFrac * 0.3), hFrac)
          return { ...x, x: nx, y: ny }
        }
        return { ...x, w: clamp(d.w + dx, 0.08, 1.05 - d.x) }
      }),
    }))
  }
  const end = (e: React.PointerEvent) => {
    e.stopPropagation()
    drag.current = null
  }

  return (
    <div
      className="absolute border-2 border-dashed border-white rounded-md shadow-[0_0_0_1px_rgba(0,0,0,0.5)] cursor-move touch-none"
      style={style}
      onPointerDown={start('move')}
      onPointerMove={move}
      onPointerUp={end}
      onClick={(e) => e.stopPropagation()}
      data-testid="graphic-box"
    >
      <span className="absolute -top-6 left-0 text-[11px] font-semibold text-white bg-black/60 rounded px-1.5 py-0.5 whitespace-nowrap pointer-events-none">গ্রাফিক্স</span>
      <span
        className="absolute -right-2 -bottom-2 w-4 h-4 rounded-sm bg-white border border-neutral-500 cursor-nwse-resize"
        onPointerDown={start('size')}
        onPointerMove={move}
        onPointerUp={end}
        data-testid="graphic-resize"
      />
    </div>
  )
}
