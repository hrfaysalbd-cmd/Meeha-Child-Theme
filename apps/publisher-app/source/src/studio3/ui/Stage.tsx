/** r66 — the picture itself, with handles to move, size and turn what is chosen. */
import { useEffect, useLayoutEffect, useRef, useState, type DragEvent, type PointerEvent as RPE } from 'react'
import { autoColour, wholePicture } from '../actions'
import { activeClips, boxOf, frameAt, isFull, motionAt, pictureRect } from '../compose'
import { canvasOf, clipEnd, hasBox, mediaOf, projectEnd, type Clip } from '../model'
import { moOf } from '../motion'
import { useStudio, type Studio } from '../store'
import { bn, clock, IBtn } from './bits'
import { placeThing, placeTrans } from './Library'
import { CARRY, carry } from './things'
import { tr } from '../i18n'

type Grip = 'move' | 'nw' | 'ne' | 'sw' | 'se' | 'e' | 'w' | 'n' | 's' | 'rot'

/** Room under the picture for its own bar (see .stage in studio.css), so the bar never lies on the handles. */
const BAR = 42
/** Where a picture's own bar sits, so it never covers the middle of the picture. */
function PicBar({ s, c, inner, onInner }: { s: Studio; c: Clip; inner: boolean; onInner: (v: boolean) => void }) {
  const full = isFull(c)
  return (
    <div className="picbar" role="toolbar" aria-label={tr('ছবির ব্যবস্থা')} data-testid="picbar" onPointerDown={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}>
      {inner ? (
        <>
          <span>{tr('ছবিটি টেনে জায়গামতো আনুন')}</span>
          <button type="button" aria-label={tr('ছোট করুন')} title={tr('ছোট করুন')} onClick={() => s.patch(c.id, { zoom: Math.max(0.3, Math.round((c.zoom - 0.1) * 100) / 100) }, 'zo')}>−</button>
          <b>{bn(c.zoom * 100)}%</b>
          <button type="button" aria-label={tr('বড় করুন')} title={tr('বড় করুন')} onClick={() => s.patch(c.id, { zoom: Math.min(4, Math.round((c.zoom + 0.1) * 100) / 100) }, 'zo')} data-testid="inner-plus">+</button>
          <button type="button" className="on" onClick={() => onInner(false)} data-testid="inner-done">{tr('ঠিক আছে')}</button>
        </>
      ) : (
        <>
          <button type="button" className={c.fit !== 'cover' ? 'on' : ''} aria-pressed={c.fit !== 'cover'} title={tr('ছবির কোনো পাশ কাটবে না')} onClick={() => wholePicture(s, c, true)} data-testid="pic-whole">{tr('পুরো ছবি')}</button>
          <button type="button" className={c.fit === 'cover' ? 'on' : ''} aria-pressed={c.fit === 'cover'} title={tr('জায়গা ভরে যাবে, বাড়তি পাশ কাটা পড়বে')} onClick={() => wholePicture(s, c, false)} data-testid="pic-fill">{tr('ভরাট')}</button>
          <button type="button" title={tr('ঘরের ভেতরে ছবি টেনে সরান ও জুম করুন (ডাবল ক্লিক)')} onClick={() => onInner(true)} data-testid="pic-inner">{tr('ভেতরে সরান')}</button>
          {!full && <button type="button" title={tr('পুরো পর্দা জুড়ে বসান')} onClick={() => s.patch(c.id, { x: 0, y: 0, w: 1, h: 1, rot: 0, radius: 0, border: 0 })} data-testid="pic-full">{tr('পুরো পর্দা')}</button>}
          <button type="button" title={tr('আলো ও রং নিজে ঠিক করুন')} onClick={() => void s.work(tr('রং দেখা হচ্ছে'), () => autoColour(s, [c.id]))} data-testid="pic-light">{tr('আলো ঠিক')}</button>
        </>
      )}
    </div>
  )
}

export function Stage({ s, onEditText, safe }: { s: Studio; onEditText: () => void; safe?: boolean }) {
  const project = useStudio(s, (x) => x.project)
  const sel = useStudio(s, (x) => x.sel)
  const wrap = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [size, setSize] = useState({ w: 640, h: 360 })
  const [playing, setPlaying] = useState(false)
  const [now, setNow] = useState(s.player.time)
  const [lines, setLines] = useState<{ x?: number; y?: number }>({})
  const [drop, setDrop] = useState(false)
  const { w: W, h: H } = canvasOf(project.canvas)

  useLayoutEffect(() => {
    const el = wrap.current!
    const fit = () => {
      const k = Math.min((el.clientWidth - 16) / W, (el.clientHeight - 16 - BAR) / H)
      setSize({ w: Math.max(40, Math.floor(W * k)), h: Math.max(40, Math.floor(H * k)) })
    }
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(el)
    return () => ro.disconnect()
  }, [W, H])
  useLayoutEffect(() => {
    s.player.attach(canvas.current, size.w * Math.min(2, window.devicePixelRatio || 1))
    s.setStage(canvas.current)
  }, [s, size, project.canvas])
  useEffect(() => () => {
    s.player.attach(null)
    s.setStage(null)
  }, [s])
  useEffect(() => s.player.onState(() => {
    setPlaying(s.player.playing)
    setNow(s.player.time)
  }), [s])
  useEffect(() => s.player.onTime((t) => !s.player.playing && setNow(t)), [s])

  const k = size.w / W
  const shown = playing ? [] : project.clips.filter((c) => sel.includes(c.id) && hasBox(c) && now >= c.start - 1e-3 && now < clipEnd(c) + 1e-3)
  const one = shown.length === 1 ? shown[0] : undefined
  const [inner, setInner] = useState('')
  const pic = one && (one.type === 'video' || one.type === 'image') && one.media ? one : undefined
  useEffect(() => {
    if (inner && inner !== pic?.id && !playing) setInner('')
  }, [inner, pic?.id, playing])
  /** Moves the picture inside its box, which stays where it is. */
  const slide = (e: RPE<HTMLDivElement>, c: Clip) => {
    const m = mediaOf(s.p, c)
    if (!m?.w || !m.h) return
    const el = e.currentTarget
    el.setPointerCapture(e.pointerId)
    // a movement with its own camera path has no place to drag to
    if (['custom', 'parts', 'pan-left', 'pan-right', 'pan-up', 'pan-down', 'drift'].includes(c.motion)) s.patch(c.id, { motion: c.type === 'image' ? 'whole' : 'still' })
    const c0 = { ...s.p.clips.find((x) => x.id === c.id)!, follow: undefined }
    const side = c0.turn % 180 !== 0
    const b = boxOf(s.p, c0, frameAt(s.p, s.player.time))
    const d = pictureRect(c0, side ? m.h : m.w, side ? m.w : m.h, b, motionAt(c0, s.player.time))
    const p0 = at(e)
    const key = `pan${performance.now()}`
    const step = (by: number, size: number, room: number, from: number) => {
      const spare = Math.abs(size - room)
      if (spare < 1) return from
      // over the edges the picture slides behind the box; smaller than the box it moves inside it
      const lim = size > room ? 1 - room / size : 1
      const start = Math.min(lim, Math.max(-lim, from))
      return Math.min(lim, Math.max(-lim, start + (size > room ? (-2 * by) / size : (2 * by) / spare)))
    }
    const move = (ev: PointerEvent) => {
      const p = at(ev)
      s.patch(c.id, { follow: undefined, panX: step((p.x - p0.x) * (c0.flip ? -1 : 1), d.w, b.w, c0.panX), panY: step(p.y - p0.y, d.h, b.h, c0.panY) }, key)
    }
    const up = () => {
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
      el.removeEventListener('pointercancel', up)
      s.endGesture()
    }
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', up)
  }
  const lock = (c: Clip) => project.tracks.find((t) => t.id === c.track)?.locked

  const at = (e: { clientX: number; clientY: number }) => {
    const r = canvas.current!.getBoundingClientRect()
    return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H }
  }
  const hit = (pt: { x: number; y: number }) => {
    const T = Math.min(s.player.time, Math.max(0, projectEnd(s.p) - 0.02))
    const frame = frameAt(s.p, T)
    return activeClips(s.p, T)
      .reverse()
      .find((c) => {
        if (!hasBox(c) || lock(c)) return false
        const b = boxOf(s.p, c, frame)
        const a = (-c.rot * Math.PI) / 180
        const dx = pt.x - b.x - b.w / 2
        const dy = pt.y - b.y - b.h / 2
        const x = dx * Math.cos(a) - dy * Math.sin(a)
        const y = dx * Math.sin(a) + dy * Math.cos(a)
        const slack = 8 / k
        return Math.abs(x) <= b.w / 2 + slack && Math.abs(y) <= b.h / 2 + slack
      })
  }

  const drag = (e: RPE<Element>, c: Clip, grip: Grip) => {
    if (e.button || lock(c)) return
    e.stopPropagation()
    e.preventDefault()
    const el = e.currentTarget as HTMLElement
    el.setPointerCapture(e.pointerId)
    s.player.pause()
    const p0 = at(e)
    const b0 = boxOf(s.p, c, frameAt(s.p, s.player.time))
    const cx = b0.x + b0.w / 2
    const cy = b0.y + b0.h / 2
    const key = `box${performance.now()}`
    // text and ready graphics keep their shape; pictures do too unless a side is pulled
    const ratio = c.type === 'text' || c.type === 'graphic' || (c.type === 'mograph' && !!moOf(c.mo?.id)?.ar) || ((c.type === 'video' || c.type === 'image') && grip.length === 2)
    let moved = false
    const move = (m: PointerEvent) => {
      const p = at(m)
      let dx = p.x - p0.x
      let dy = p.y - p0.y
      if (!moved && Math.hypot(dx, dy) * k < 3) return
      moved = true
      if (grip === 'rot') {
        let a = (Math.atan2(p.y - cy, p.x - cx) * 180) / Math.PI + 90
        const near = Math.round(a / 45) * 45
        if (Math.abs(a - near) < 4) a = near
        a = ((((a + 180) % 360) + 360) % 360) - 180
        s.patch(c.id, { rot: Math.round(a * 10) / 10 }, key)
        return
      }
      if (grip === 'move') {
        const near = 7 / k
        const g: { x?: number; y?: number } = {}
        if (!m.altKey && !c.rot) {
          for (const [edge, line] of [[b0.x + b0.w / 2, W / 2], [b0.x, 0], [b0.x + b0.w, W], [b0.x, W * 0.05], [b0.x + b0.w, W * 0.95]] as const)
            if (g.x === undefined && Math.abs(edge + dx - line) < near) {
              dx = line - edge
              g.x = line
            }
          for (const [edge, line] of [[b0.y + b0.h / 2, H / 2], [b0.y, 0], [b0.y + b0.h, H], [b0.y, H * 0.05], [b0.y + b0.h, H * 0.95]] as const)
            if (g.y === undefined && Math.abs(edge + dy - line) < near) {
              dy = line - edge
              g.y = line
            }
        }
        setLines(g)
        s.patch(c.id, { x: (b0.x + dx) / W, y: (b0.y + dy) / H, ...(c.type === 'video' || c.type === 'image' ? { w: b0.w / W, h: b0.h / H } : {}) }, key)
        return
      }
      // the opposite side or corner stays where it is
      const a = (c.rot * Math.PI) / 180
      const rx = dx * Math.cos(-a) - dy * Math.sin(-a)
      const ry = dx * Math.sin(-a) + dy * Math.cos(-a)
      let w = b0.w + (grip.includes('e') ? rx : grip.includes('w') ? -rx : 0)
      let h = b0.h + (grip.includes('s') ? ry : grip.includes('n') ? -ry : 0)
      const min = 24
      if ((ratio || m.shiftKey) && grip.length === 2) {
        const q = Math.max(min / b0.w, min / b0.h, (w / b0.w + h / b0.h) / 2)
        w = b0.w * q
        h = b0.h * q
      }
      w = Math.max(min, w)
      h = Math.max(min / 4, h)
      const sx = grip.includes('w') ? -1 : grip.includes('e') ? 1 : 0
      const sy = grip.includes('n') ? -1 : grip.includes('s') ? 1 : 0
      const ox = (sx * (w - b0.w)) / 2
      const oy = (sy * (h - b0.h)) / 2
      const nx = cx + ox * Math.cos(a) - oy * Math.sin(a)
      const ny = cy + ox * Math.sin(a) + oy * Math.cos(a)
      const d: Partial<Clip> = { x: (nx - w / 2) / W, y: (ny - h / 2) / H, w: w / W, h: h / H }
      if (c.type === 'text' && c.text && grip.length === 2) d.text = { ...c.text, size: Math.min(0.6, Math.max(0.01, c.text.size * (w / b0.w))) }
      if (c.type === 'text' && grip.length === 1) d.y = c.y
      s.patch(c.id, d, key)
    }
    const up = () => {
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
      el.removeEventListener('pointercancel', up)
      setLines({})
      s.endGesture()
    }
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', up)
  }

  const down = (e: RPE<HTMLDivElement>) => {
    if (e.button) return
    if (playing) {
      s.player.pause()
      return
    }
    if (inner && pic && pic.id === inner) {
      slide(e, pic)
      return
    }
    const c = hit(at(e))
    if (!c) {
      s.select([])
      return
    }
    if (!sel.includes(c.id)) s.select([c.id])
    // a full-screen picture is chosen by a click, not dragged off by accident
    if (sel.includes(c.id) || !(c.x === 0 && c.y === 0 && c.w === 1 && c.h === 1)) drag(e, c, 'move')
  }

  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setDrop(false)
    const what = carry.now
    carry.now = null
    const files = [...e.dataTransfer.files]
    if (what && 'trans' in what) placeTrans(s, what.trans)
    else if (what && 'media' in what) s.addMedia(what.media, 'over')
    else if (what && 'thing' in what) {
      placeThing(s, what.thing)
      const c = s.p.clips.find((x) => s.state.sel.includes(x.id))
      if (c && hasBox(c) && !what.thing.whole && c.type !== 'info' && c.shape?.kind !== 'gradient' && !(c.mo && isFull(c))) {
        const p = at(e)
        const b = boxOf(s.p, c)
        s.patch(c.id, { x: Math.max(-0.2, (p.x - b.w / 2) / W), y: Math.max(-0.2, (p.y - b.h / 2) / H) })
      }
    } else if (files.length) void s.importFiles(files, 'over')
  }

  const box = (c: Clip) => boxOf(project, c, frameAt(project, now))
  const grips: Grip[] = one ? (one.type === 'graphic' || (one.type === 'mograph' && moOf(one.mo?.id)?.ar) ? ['nw', 'ne', 'sw', 'se'] : one.type === 'text' ? ['nw', 'ne', 'sw', 'se', 'e', 'w'] : ['nw', 'ne', 'sw', 'se', 'e', 'w', 'n', 's']) : []

  return (
    <div
      className={`stage ${drop ? 'drop' : ''}`} data-drop={tr('ছবির ওপর বসাতে ছাড়ুন')}
      ref={wrap}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes('Files') && !e.dataTransfer.types.includes(CARRY)) return
        e.preventDefault()
        e.dataTransfer.dropEffect = 'copy'
        setDrop(true)
      }}
      onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setDrop(false)}
      onDrop={onDrop}
      onPointerDown={(e) => e.target === e.currentTarget && s.select([])}
    >
      <div className="screen" style={{ width: size.w, height: size.h }}>
        {safe && (
          <div className={`safe ${H > W * 1.5 ? 'tall' : ''}`} aria-hidden="true" data-testid="safe-lines">
            {H > W * 1.5 ? (
              <>
                <i style={{ inset: '0 0 auto', height: '12%' }}>{tr('অ্যাপের মেনু')}</i>
                <i style={{ inset: 'auto 0 0', height: '20%' }}>{tr('নাম ও ক্যাপশন')}</i>
                <i style={{ inset: 'auto 0 20% auto', width: '14%', height: '34%' }}>{tr('লাইক, শেয়ার')}</i>
              </>
            ) : (
              <u style={{ inset: '5%' }} />
            )}
          </div>
        )}
        <canvas ref={canvas} style={{ width: size.w, height: size.h }} aria-label={tr('ভিডিওর প্রিভিউ')} data-testid="stage" />
        <div
          className="hits"
          onPointerDown={down}
          onDoubleClick={(e) => {
            const c = hit(at(e))
            if (c && (c.type === 'text' || c.type === 'graphic' || c.type === 'mograph' || c.type === 'info')) {
              s.select([c.id])
              onEditText()
            } else if (c && (c.type === 'image' || c.type === 'video') && !lock(c)) {
              s.select([c.id])
              setInner(c.id)
            }
          }}
          onWheel={(e) => {
            if (!inner || !pic) return
            s.patch(pic.id, { zoom: Math.min(4, Math.max(0.3, pic.zoom * Math.exp(-e.deltaY * 0.0012))) }, 'wheel')
          }}
          style={{ cursor: inner ? 'grab' : one ? 'move' : 'default' }}
        >
          {lines.x !== undefined && <i className="ln v" style={{ left: lines.x * k }} />}
          {lines.y !== undefined && <i className="ln h" style={{ top: lines.y * k }} />}
          {shown.map((c) => {
            const b = box(c)
            return (
              <div key={c.id} className="bx" style={{ left: b.x * k, top: b.y * k, width: b.w * k, height: b.h * k, transform: c.rot ? `rotate(${c.rot}deg)` : undefined }} data-testid="box">
                {one === c && !lock(c) && !inner && (
                  <>
                    {grips.map((g) => (
                      <i key={g} className={`gr ${g}`} onPointerDown={(e) => drag(e, c, g)} />
                    ))}
                    {c.type !== 'blur' && c.type !== 'graphic' && c.type !== 'info' && <i className="gr rot" title={tr('ঘোরান')} onPointerDown={(e) => drag(e, c, 'rot')} />}
                  </>
                )}
              </div>
            )
          })}
        </div>
      </div>
      {pic && !lock(pic) && <PicBar s={s} c={pic} inner={inner === pic.id} onInner={(v) => setInner(v ? pic.id : '')} />}
    </div>
  )
}

/** Play, the time, and the canvas shape. */
export function Transport({ s, children }: { s: Studio; children?: React.ReactNode }) {
  const [playing, setPlaying] = useState(s.player.playing)
  const [wait, setWait] = useState(false)
  const total = useStudio(s, (x) => projectEnd(x.project))
  const t = useRef<HTMLElement>(null)
  const [vol, setVol] = useState(s.player.volume)
  useEffect(() => s.player.onState(() => {
    setPlaying(s.player.playing)
    setWait(s.player.starting)
  }), [s])
  useEffect(() => {
    const put = (x: number) => {
      if (t.current) t.current.textContent = clock(x, true)
    }
    put(s.player.time)
    return s.player.onTime(put)
  }, [s])
  return (
    <div className="tp">
      <div className="time" data-testid="time">
        <b ref={t} />
        <span>/ {clock(total, true)}</span>
      </div>
      <div className="tp-mid">
        <IBtn n="left" label={tr('এক ফ্রেম পেছনে (←)')} onClick={() => s.player.seek(s.player.time - 1 / 30)} />
        <button type="button" className={`play ${wait ? 'wait' : ''}`} aria-label={playing ? tr('থামান (Space)') : tr('চালান (Space)')} title={playing ? tr('থামান (Space)') : tr('চালান (Space)')} disabled={!total} onClick={() => s.player.toggle()} data-testid="play">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d={playing ? 'M7 5h3.500v14H7zM13.500 5H17v14h-3.500z' : 'M8 5v14l11-7z'} />
          </svg>
        </button>
        <IBtn n="right" label={tr('এক ফ্রেম সামনে (→)')} onClick={() => s.player.seek(s.player.time + 1 / 30)} />
      </div>
      <div className="tp-end">
        <span className="vol">
          <IBtn
            n={vol ? 'sound' : 'mute'}
            label={tr('প্রিভিউর শব্দ (রেন্ডারে প্রভাব নেই)')}
            onClick={() => {
              const v = vol ? 0 : 1
              setVol(v)
              s.player.setVolume(v)
            }}
          />
        </span>
        {children}
      </div>
    </div>
  )
}
