/**
 * r66 — a library card's picture: the real design drawn by the studio's own painter, so the card
 * is what the clip will look like. It plays while the pointer is on it.
 */
import { useEffect, useRef } from 'react'
import { drawTransition } from '../../lib/videoEdit/overlays'
import { boxOf, drawFrame, type Kit, type Pictures } from '../compose'
import { canvasOf, insertClip, isMix, newClip, newProject, type CanvasId, type Project, type TransId } from '../model'
import { templateClips, type Template, type Thing } from './things'

const none: Pictures = { get: () => null, missing: () => false }

/** Two plain views, so a transition is seen going from one picture to the other. */
function view(g: CanvasRenderingContext2D, W: number, H: number, second: boolean) {
  const [top, low, disc, far, close] = second ? ['#F2B36B', '#F6DDB0', '#FFF3D6', '#8A5A44', '#5B3A33'] : ['#5E93C8', '#BFD9EC', '#FFFFFF', '#4F7A66', '#2F5546']
  const b = g.createLinearGradient(0, 0, 0, H)
  b.addColorStop(0, top)
  b.addColorStop(1, low)
  g.fillStyle = b
  g.fillRect(0, 0, W, H)
  g.fillStyle = disc
  g.beginPath()
  g.arc(W * (second ? 0.3 : 0.72), H * 0.3, H * 0.09, 0, Math.PI * 2)
  g.fill()
  const hill = (color: string, y: number, peaks: number[]) => {
    g.fillStyle = color
    g.beginPath()
    g.moveTo(0, H)
    peaks.forEach((v, i) => g.lineTo((W * i) / (peaks.length - 1), H * (y - v)))
    g.lineTo(W, H)
    g.fill()
  }
  hill(far, 0.72, second ? [0.02, 0.22, 0.06, 0.16, 0] : [0.05, 0.12, 0.26, 0.08, 0.14])
  hill(close, 0.86, second ? [0.14, 0.02, 0.1, 0.05] : [0, 0.12, 0.03, 0.1])
}

/** A plain view as a picture of the project. */
function still(W: number, H: number, second: boolean) {
  const c = document.createElement('canvas')
  c.width = 480
  c.height = Math.round((480 * H) / W)
  const g = c.getContext('2d')!
  g.setTransform(480 / W, 0, 0, 480 / W, 0, 0)
  view(g, W, H, second)
  return { src: c, w: c.width, h: c.height }
}

/** `whole`: a ready project whose only picture is a plain view (a preset). */
export function Thumb({ thing, trans, look, whole, kit, canvas }: { thing?: Thing; trans?: TransId; look?: Template; whole?: Project; kit: Kit; canvas: CanvasId }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = ref.current!
    const g = c.getContext('2d')!
    const { w: W, h: H } = canvasOf(canvas)
    const k = 232 / W
    c.width = 232
    c.height = Math.round(H * k)
    let p = newProject('ভিডিও', canvas)
    const mix = !!trans && isMix(trans)
    const clip = thing?.make(6, p)
    if (clip) {
      if (['frame', 'brand', 'ad', 'progress', 'subs'].includes(clip.type)) clip.dur = 6
      p.clips = [{ ...clip, track: p.tracks[0].id, start: 0 }]
      p.bg = clip.mo?.id === 'highlight' ? '#F4F7FB' : '#2B4059'
    }
    let pics = none
    if (clip?.type === 'blur') {
      // there has to be a picture for the cover to hide
      const back = still(W, H, false)
      pics = { missing: () => false, get: () => back }
      p.clips = [{ ...newClip('image', { media: 'x', motion: 'still', dur: 9 }), track: p.tracks.find((t) => t.magnet)!.id, start: 0 }, ...p.clips]
    }
    const row = p.tracks.find((t) => t.magnet)!.id
    if (look || mix) {
      const two = [still(W, H, false), still(W, H, true)]
      pics = { missing: () => false, get: (c) => two[c.media === 'b' ? 1 : 0] }
      p.media = ['a', 'b'].map((id) => ({ id, name: id, path: '', kind: 'image' as const, size: 1, duration: 0, w: 1600, h: 900, hasAudio: false }))
      p.clips = [{ ...newClip('image', { media: 'a', motion: 'still', dur: look ? 8 : 1 }), track: row, start: 0 }]
      if (mix) p.clips.push({ ...newClip('image', { media: 'b', motion: 'still', dur: 1.4, trans, transDur: 0.9 }), track: row, start: 1 })
    }
    if (look) p = templateClips(look, { ...p, clips: [...p.clips, { ...newClip('frame', { frame: { ...templateClips(look, p)[0].frame!, title: 'শিরোনাম এখানে বসবে' } }), tpl: true, dur: 0.1, start: 0, track: p.tracks[0].id }] }).reduce((q, c) => insertClip(q, c, null, c.start), p)
    if (whole) {
      const back = still(W, H, false)
      pics = { missing: () => false, get: (c) => (c.type === 'image' ? back : null) }
      p = whole
    }
    const dur = look || whole ? 8 : mix ? 2.4 : (clip?.dur ?? 1.4)
    // small things are shown close up; what fills the screen is shown whole
    let near = { x: 0, y: 0, z: 1 }
    if (clip && ['graphic', 'mograph', 'text', 'shape', 'blur', 'lower'].includes(clip.type) && clip.shape?.kind !== 'gradient') {
      const b = clip.type === 'lower' ? { x: 0, y: H * 0.72, w: Math.min(W, H * 0.72), h: H * 0.26 } : boxOf(p, p.clips[p.clips.length - 1])
      const z = Math.min(4, Math.max(1, Math.min(W / (b.w * 1.12), H / (b.h * 1.2))))
      const mid = (at: number, len: number, room: number) => Math.min(room - room / z, Math.max(0, at + len / 2 - room / z / 2))
      near = { x: mid(b.x, b.w, W), y: mid(b.y, b.h, H), z }
    }
    const paint = (t: number) => {
      g.setTransform(k * near.z, 0, 0, k * near.z, -near.x * k * near.z, -near.y * k * near.z)
      if (clip || look || mix || whole) drawFrame(g, p, Math.min(t, dur - 0.04), pics, kit)
      else if (trans) {
        const q = Math.min(1, t / 0.9)
        view(g, W, H, q > 0.5)
        if (q < 1) drawTransition(g, trans, q, { x: 0, y: 0, w: W, h: H }, Math.min(W, H) / 1080, kit.scratch.box, kit.logo)
      }
    }
    const rest = look || whole ? 4 : mix ? 1.42 : clip ? dur * (thing?.at ?? 0.5) : 0.27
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
  }, [thing, trans, look, whole, kit, canvas])
  return <canvas ref={ref} className="thumb" aria-hidden="true" />
}
