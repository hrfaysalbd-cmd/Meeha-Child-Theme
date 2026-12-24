/**
 * r66 — a library card's picture: the real design drawn by the studio's own painter, so the card
 * is what the clip will look like. It plays while the pointer is on it.
 */
import { useEffect, useRef } from 'react'
import { drawTransition } from '../../lib/videoEdit/overlays'
import type { TransitionId } from '../../lib/videoEdit/config'
import { boxOf, drawFrame, type Kit, type Pictures } from '../compose'
import { canvasOf, newProject, type CanvasId } from '../model'
import type { Thing } from './things'

const none: Pictures = { get: () => null, missing: () => false }

/** Things look different on a light and a dark picture: a quiet blue-grey stands in for the video. */
function backdrop(g: CanvasRenderingContext2D, W: number, H: number) {
  const b = g.createLinearGradient(0, 0, W, H)
  b.addColorStop(0, '#3C5573')
  b.addColorStop(1, '#1B2C42')
  g.fillStyle = b
  g.fillRect(0, 0, W, H)
}

export function Thumb({ thing, trans, kit, canvas }: { thing?: Thing; trans?: TransitionId; kit: Kit; canvas: CanvasId }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = ref.current!
    const g = c.getContext('2d')!
    const { w: W, h: H } = canvasOf(canvas)
    const k = 232 / W
    c.width = 232
    c.height = Math.round(H * k)
    const p = newProject('x', canvas)
    const clip = thing?.make(6, p)
    if (clip) {
      if (clip.type === 'frame' || clip.type === 'brand') clip.dur = 6
      p.clips = [{ ...clip, track: p.tracks[0].id, start: 0 }]
      p.bg = '#2B4059'
    }
    const dur = clip?.dur ?? 1.4
    // small things are shown close up; what fills the screen is shown whole
    let near = { x: 0, y: 0, z: 1 }
    if (clip && ['graphic', 'text', 'shape', 'blur', 'lower'].includes(clip.type) && clip.shape?.kind !== 'gradient') {
      const b = clip.type === 'lower' ? { x: 0, y: H * 0.72, w: Math.min(W, H * 0.72), h: H * 0.26 } : boxOf(p, p.clips[0])
      const z = Math.min(4, Math.max(1, Math.min(W / (b.w * 1.12), H / (b.h * 1.2))))
      const mid = (at: number, len: number, room: number) => Math.min(room - room / z, Math.max(0, at + len / 2 - room / z / 2))
      near = { x: mid(b.x, b.w, W), y: mid(b.y, b.h, H), z }
    }
    const paint = (t: number) => {
      g.setTransform(k * near.z, 0, 0, k * near.z, -near.x * k * near.z, -near.y * k * near.z)
      if (clip) drawFrame(g, p, Math.min(t, dur - 0.04), none, kit)
      else if (trans) {
        backdrop(g, W, H)
        const q = Math.min(1, t / 0.9)
        if (q > 0.5) {
          g.fillStyle = '#7A4B2A'
          g.fillRect(0, 0, W, H)
        }
        if (q < 1) drawTransition(g, trans, q, { x: 0, y: 0, w: W, h: H }, Math.min(W, H) / 1080, kit.scratch.box, kit.logo)
      }
    }
    const rest = clip ? dur * (thing?.at ?? 0.5) : 0.4
    let raf = 0
    let alive = true
    let drawn = false
    const see = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting && !drawn) {
          drawn = true
          // spread the drawing out, so opening a tab stays smooth
          setTimeout(() => alive && paint(rest))
        }
      },
      { rootMargin: '200px' },
    )
    see.observe(c)
    const card = c.closest('.card')
    const go = () => {
      const t0 = performance.now()
      const step = () => {
        paint(((performance.now() - t0) / 1000) % dur)
        raf = requestAnimationFrame(step)
      }
      cancelAnimationFrame(raf)
      step()
    }
    const halt = () => {
      cancelAnimationFrame(raf)
      paint(rest)
    }
    card?.addEventListener('pointerenter', go)
    card?.addEventListener('pointerleave', halt)
    return () => {
      alive = false
      cancelAnimationFrame(raf)
      see.disconnect()
      card?.removeEventListener('pointerenter', go)
      card?.removeEventListener('pointerleave', halt)
    }
  }, [thing, trans, kit, canvas])
  return <canvas ref={ref} className="thumb" aria-hidden="true" />
}
