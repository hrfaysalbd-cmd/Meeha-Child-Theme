/**
 * r66 — the timeline: rows of clips to drag, trim and cut. The playhead moves on its own (it is
 * not React state), so playing a video does not repaint the rows.
 */
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type DragEvent, type MouseEvent as RME, type PointerEvent as RPE } from 'react'
import { autoColour, detachSound, trimHere } from '../actions'
import { kindOf, PEAKS_PER_SEC, STRIP_H, type Strip } from '../media'
import { addTrack, clipEnd, isAudioType, mediaOf, moveClips, projectEnd, removeTrack, shiftTrack, snapPoints, trackKindFor, trimClip, type Clip, type Project, type Track } from '../model'
import { useStudio, type Studio } from '../store'
import { clipBefore } from '../compose'
import { bn, clock, IBtn, Ic } from './bits'
import { placeThing, placeTrans, startCarry, type LibTab } from './Library'
import { CARRY, carry, clipLabel, TRANS, TYPE_NAME } from './things'
import type { ToolId } from './Tools'
import { tr } from '../i18n'

const MIN_Z = 2
const MAX_Z = 260
const rowH = (t: Track) => (t.magnet ? 64 : t.kind === 'audio' ? 44 : 34)
const STEPS = [0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600]

const PICTURE = ['video', 'image', 'scene', 'call']
/** Clips that begin right where another picture ends: the places a transition can go. */
const joinsOf = (p: Project) => p.clips.filter((c) => PICTURE.includes(c.type) && c.start > 0.05 && clipBefore(p, c))

export function Timeline({ s, small, onOpen }: { s: Studio; small: boolean; onOpen: (tab: LibTab, tool?: ToolId) => void }) {
  const project = useStudio(s, (x) => x.project)
  const sel = useStudio(s, (x) => x.sel)
  const canUndo = useStudio(s, (x) => x.canUndo)
  const canRedo = useStudio(s, (x) => x.canRedo)
  const HEAD = small ? 44 : 148
  const [zoom, setZoom] = useState(40)
  const [snap, setSnap] = useState(true)
  const [view, setView] = useState({ left: 0, w: 900 })
  const [ghost, setGhost] = useState<{ track: string | null; start: number; dur: number } | null>(null)
  const [guide, setGuide] = useState<number | null>(null)
  /** While a transition is being dragged: the join it will go to. */
  const [join, setJoin] = useState<string | null>(null)
  const [carrying, setCarrying] = useState(false)
  const marks = useStudio(s, (x) => x.marks)
  const [menu, setMenu] = useState<{ x: number; y: number; id: string } | null>(null)
  const openMenu = useCallback((e: RME<HTMLElement>, c: Clip) => {
    e.preventDefault()
    if (!s.state.sel.includes(c.id)) s.select([c.id])
    setMenu({ x: e.clientX, y: e.clientY, id: c.id })
  }, [s])
  const box = useRef<HTMLDivElement>(null)
  const head = useRef<HTMLDivElement>(null)
  const zoomRef = useRef(zoom)
  zoomRef.current = zoom
  const end = projectEnd(project)
  const width = Math.max(view.w - HEAD, (end + 8) * zoom + 80)

  // the playhead, moved without React
  useLayoutEffect(() => {
    const put = (t: number) => {
      const el = head.current
      const b = box.current
      if (!el || !b) return
      const x = t * zoomRef.current
      el.style.transform = `translateX(${x}px)`
      if (s.player.playing) {
        const room = b.clientWidth - HEAD
        if (x < b.scrollLeft || x > b.scrollLeft + room - 60) b.scrollLeft = Math.max(0, x - 60)
      }
    }
    put(s.player.time)
    return s.player.onTime(put)
  }, [s, zoom, HEAD])

  useEffect(() => {
    const b = box.current!
    const read = () => setView({ left: b.scrollLeft, w: b.clientWidth })
    read()
    const ro = new ResizeObserver(read)
    ro.observe(b)
    let raf = 0
    const onScroll = () => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(read)
    }
    b.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      ro.disconnect()
      cancelAnimationFrame(raf)
      b.removeEventListener('scroll', onScroll)
    }
  }, [])

  /** Zooms round the pointer (or the playhead). */
  const zoomTo = useCallback(
    (z: number, atX?: number) => {
      const b = box.current!
      const old = zoomRef.current
      const next = Math.min(MAX_Z, Math.max(MIN_Z, z))
      const px = atX ?? s.player.time * old - b.scrollLeft
      const t = (b.scrollLeft + px) / old
      setZoom(next)
      zoomRef.current = next
      requestAnimationFrame(() => {
        b.scrollLeft = Math.max(0, t * next - px)
      })
    },
    [s],
  )
  const fit = useCallback(() => {
    const b = box.current!
    const e = projectEnd(s.p)
    if (e > 0) zoomTo(Math.min(90, (b.clientWidth - HEAD - 60) / e), 0)
    b.scrollLeft = 0
  }, [s, HEAD, zoomTo])
  // the whole video stays in view until the user zooms (never while a clip is being dragged)
  const own = useRef(false)
  // a new row above must not push the main video out of sight
  const rows = project.tracks.length
  useEffect(() => {
    const b = box.current!
    const el = b.querySelector<HTMLElement>('.tr.main')
    if (!el) return
    const low = el.offsetTop + el.offsetHeight - b.clientHeight
    if (b.scrollTop < low) b.scrollTop = low
  }, [rows])
  const dragging = useRef(false)
  useEffect(() => {
    if (!own.current && !dragging.current && end > 0) fit()
  }, [end, fit, view.w])

  useEffect(() => {
    const b = box.current!
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return
      e.preventDefault()
      own.current = true
      zoomTo(zoomRef.current * Math.exp(-e.deltaY * 0.004), e.clientX - b.getBoundingClientRect().left - HEAD)
    }
    b.addEventListener('wheel', wheel, { passive: false })
    return () => b.removeEventListener('wheel', wheel)
  }, [zoomTo, HEAD])

  const timeAt = useCallback(
    (clientX: number) => {
      const b = box.current!
      return Math.max(0, (clientX - b.getBoundingClientRect().left - HEAD + b.scrollLeft) / zoomRef.current)
    },
    [HEAD],
  )
  const trackAt = (y: number) => {
    for (const el of box.current!.querySelectorAll<HTMLElement>('[data-track]')) {
      const r = el.getBoundingClientRect()
      if (y >= r.top && y < r.bottom) return el.dataset.track!
    }
    return null
  }

  // ---- scrubbing ----
  const scrub = (e: RPE<HTMLElement>) => {
    if (e.button) return
    const el = e.currentTarget
    el.setPointerCapture(e.pointerId)
    s.player.pause()
    s.player.seek(timeAt(e.clientX))
    const move = (m: PointerEvent) => s.player.seek(timeAt(m.clientX))
    const up = () => {
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
      el.removeEventListener('pointercancel', up)
    }
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', up)
  }

  // ---- moving and trimming ----
  const grab = useCallback(
    (e: RPE<HTMLElement>, c: Clip, what: 'move' | 'start' | 'end') => {
      if (e.button) return
      e.stopPropagation()
      const st = s.state
      const locked = s.p.tracks.find((t) => t.id === c.track)?.locked
      const many = e.shiftKey || e.ctrlKey || e.metaKey
      const already = st.sel.includes(c.id)
      const touch = e.pointerType === 'touch'
      if (many && what === 'move') s.select(already ? st.sel.filter((x) => x !== c.id) : [...st.sel, c.id])
      else if (!already) s.select([c.id])
      // on a phone a finger scrolls the timeline; a clip already chosen is what it moves
      if (locked || (touch && !already && what === 'move')) return
      const el = e.currentTarget
      el.setPointerCapture(e.pointerId)
      const base = s.p
      const ids = already && !many ? st.sel : [c.id]
      const x0 = e.clientX
      const t0 = timeAt(e.clientX)
      const key = `drag${performance.now()}`
      const points = snapPoints(base, new Set(ids), s.player.time)
      let moved = false
      let raf = 0
      let last: PointerEvent | null = null
      const run = () => {
        raf = 0
        const m = last!
        const b = box.current!
        const r = b.getBoundingClientRect()
        // near an edge the row slides along
        if (m.clientX > r.right - 30) b.scrollLeft += 14
        else if (m.clientX < r.left + HEAD + 24 && b.scrollLeft > 0) b.scrollLeft -= 14
        let dt = timeAt(m.clientX) - t0
        const near = 8 / zoomRef.current
        let line: number | null = null
        if (snap && !m.altKey) {
          const edges = what === 'move' ? [c.start, clipEnd(c)] : [what === 'start' ? c.start : clipEnd(c)]
          let best = near
          for (const edge of edges)
            for (const p of points) {
              const d = p - (edge + dt)
              if (Math.abs(d) < best) {
                best = Math.abs(d)
                line = p
              }
            }
          if (line !== null) {
            const hit = line
            const edge = edges.reduce((a, x) => (Math.abs(hit - (x + dt)) < Math.abs(hit - (a + dt)) ? x : a))
            dt = hit - edge
          }
        }
        setGuide(line)
        if (what === 'move') s.edit(() => moveClips(base, ids, c.id, dt, ids.length > 1 ? null : trackAt(m.clientY)), key)
        else s.edit(() => trimClip(base, c.id, what, (what === 'start' ? c.start : clipEnd(c)) + dt), key)
      }
      const move = (m: PointerEvent) => {
        if (!moved && Math.abs(m.clientX - x0) < 4 && Math.abs(m.clientY - e.clientY) < 6) return
        if (!moved) {
          moved = true
          dragging.current = true
          s.player.pause()
        }
        last = m
        if (!raf) raf = requestAnimationFrame(run)
      }
      const up = () => {
        el.removeEventListener('pointermove', move)
        el.removeEventListener('pointerup', up)
        el.removeEventListener('pointercancel', up)
        cancelAnimationFrame(raf)
        if (raf && last) run()
        setGuide(null)
        dragging.current = false
        s.endGesture()
        if (!moved && already && !many && st.sel.length > 1) s.select([c.id])
      }
      el.addEventListener('pointermove', move)
      el.addEventListener('pointerup', up)
      el.addEventListener('pointercancel', up)
    },
    [s, snap, timeAt, HEAD],
  )

  // ---- dropping things and files ----
  const over = (e: DragEvent) => {
    const files = e.dataTransfer.types.includes('Files')
    if (!files && !e.dataTransfer.types.includes(CARRY)) return
    e.preventDefault()
    e.dataTransfer.dropEffect = 'copy'
    const what = carry.now
    if (what && 'trans' in what) {
      setCarrying(true)
      setJoin(nearJoin(e.clientX, e.clientY)?.id ?? null)
      return
    }
    const t = trackAt(e.clientY)
    const row = s.p.tracks.find((x) => x.id === t)
    let kind: Track['kind'] | null = null
    let dur = 5
    if (what && 'thing' in what) {
      const c = what.thing.make(end, s.p)
      kind = trackKindFor(c.type)
      dur = c.dur
    } else if (what && 'media' in what) {
      kind = what.media.kind === 'audio' ? 'audio' : 'visual'
      dur = what.media.duration || 5
    }
    const at = snapTo(timeAt(e.clientX))
    setGhost({ track: row && (!kind || row.kind === kind) && !row.locked ? row.id : null, start: at, dur })
  }
  /** The join closest to the pointer; its own row counts first. */
  const nearJoin = (x: number, y: number) => {
    const row = trackAt(y)
    const t = timeAt(x)
    const far = (c: Clip) => Math.abs(c.start - t) * zoomRef.current + (c.track === row ? 0 : 400)
    return joinsOf(s.p).filter((c) => !s.p.tracks.find((k) => k.id === c.track)?.locked).sort((a, b) => far(a) - far(b))[0]
  }
  const snapTo = (t: number) => {
    if (!snap) return t
    const p = snapPoints(s.p, new Set(), s.player.time).reduce((a, x) => (Math.abs(x - t) < Math.abs(a - t) ? x : a), Infinity)
    return Math.abs(p - t) < 10 / zoomRef.current ? p : t
  }
  const drop = (e: DragEvent) => {
    e.preventDefault()
    const g = ghost
    setGhost(null)
    setJoin(null)
    setCarrying(false)
    const what = carry.now
    carry.now = null
    const files = [...e.dataTransfer.files]
    if (what && 'trans' in what) {
      const to = nearJoin(e.clientX, e.clientY)
      // one taken from another join moves here
      if (what.from && to && what.from !== to.id) s.patch(what.from, { trans: 'none' })
      placeTrans(s, what.trans, to)
      return
    }
    const at = g?.start ?? timeAt(e.clientX)
    const track = g?.track ?? null
    if (what && 'thing' in what) placeThing(s, what.thing, { track, start: at })
    else if (what && 'media' in what) s.addMedia(what.media, { track, start: at })
    else if (files.length) void s.importFiles(files, { track: track && kindOf(files[0]) === 'audio' && s.p.tracks.find((t) => t.id === track)?.kind !== 'audio' ? null : track, start: at })
  }

  const step = STEPS.find((x) => x * zoom >= 64) ?? 900
  const ticks: number[] = []
  for (let t = Math.floor(view.left / zoom / step) * step; t * zoom < view.left + view.w; t += step) ticks.push(t)

  const joins = useMemo(() => joinsOf(project), [project])
  const byTrack = useMemo(() => {
    const m = new Map<string, Clip[]>()
    for (const c of project.clips) m.set(c.track, [...(m.get(c.track) ?? []), c])
    return m
  }, [project.clips])
  const one = sel.length === 1 ? project.clips.find((c) => c.id === sel[0]) : undefined

  return (
    <section className="tl" aria-label={tr('টাইমলাইন')} data-testid="timeline">
      <div className="tl-bar">
        <IBtn n="undo" label={tr('আগের অবস্থায় (Ctrl+Z)')} disabled={!canUndo} onClick={() => s.undo()} />
        <IBtn n="redo" label={tr('আবার করুন (Ctrl+Y)')} disabled={!canRedo} onClick={() => s.redo()} />
        <span className="sep" />
        <button type="button" className="tb" title={tr('লাল দাগে কাটুন (S)')} onClick={() => s.split()} data-testid="split">
          <Ic n="cut" s={17} />{' '}{tr('কাটুন')}</button>
        <IBtn n="trima" label={tr('লাল দাগের আগেরটুকু বাদ (Q)')} onClick={() => trimHere(s, 'start')} data-testid="trim-a" />
        <IBtn n="trimb" label={tr('লাল দাগের পরেরটুকু বাদ (W)')} onClick={() => trimHere(s, 'end')} data-testid="trim-b" />
        <button type="button" className="tb" title={tr('মুছুন (Delete)')} disabled={!sel.length} onClick={() => s.remove()} data-testid="delete">
          <Ic n="trash" s={17} />{' '}{tr('মুছুন')}</button>
        <button type="button" className="tb" title={tr('সময় লিখে অংশ বাদ দিন বা রাখুন')} onClick={() => onOpen('tools', 'cut')} data-testid="tb-times">
          <Ic n="clock" s={17} />{' '}{tr('সময় লিখে কাটুন')}</button>
        <button type="button" className="tb" title={tr('সেরা মুহূর্ত ভিডিওর শুরুতে')} onClick={() => onOpen('tools', 'hook')} data-testid="tb-hook">
          <Ic n="hook" s={17} />{' '}{tr('হুক')}</button>
        <button type="button" className="tb" title={tr('গালি বা নাম ঢাকতে বিপ (B)')} onClick={() => onOpen('tools', 'bleep')} data-testid="tb-bleep">
          <Ic n="bleep" s={17} />{' '}{tr('বিপ')}</button>
        <button type="button" className="tb" title={tr('দুই ক্লিপের মাঝে ট্রানজিশন')} onClick={() => onOpen('trans')} data-testid="tb-trans">
          <Ic n="trans" s={17} />{' '}{tr('ট্রানজিশন')}</button>
        <button type="button" className="tb" title={tr('আরেকটি কপি (Ctrl+D)')} disabled={!sel.length} onClick={() => s.duplicate()}>
          <Ic n="copy" s={17} />{' '}{tr('কপি')}</button>
        {one && (
          <button type="button" className="tb" title={tr('ভিডিওর শুরু থেকে শেষ পর্যন্ত ছড়িয়ে দিন')} hidden={one.type === 'video' || one.type === 'call' || one.type === 'audio' || one.type === 'sfx' || one.type === 'scene'} onClick={() => s.stretch(one.id)}>
            <Ic n="stretch" s={17} />{' '}{tr('পুরোটা জুড়ে')}</button>
        )}
        <span className="grow" />
        <IBtn n="magnet" label={tr('ক্লিপের কিনারায় লেগে যাওয়া')} on={snap} onClick={() => setSnap(!snap)} />
        <button type="button" className="tb" title={tr('নতুন লেয়ার')} onClick={() => s.edit((p) => addTrack(p, 'visual'))}>
          <Ic n="plus" s={15} />{' '}{tr('লেয়ার')}</button>
        <span className="sep" />
        <IBtn n="minus" label={tr('ছোট করে দেখুন')} onClick={() => { own.current = true; zoomTo(zoom / 1.5) }} />
        <input className="zoom" type="range" aria-label={tr('টাইমলাইনের জুম')} min={0} max={1} step={0.01} value={Math.log(zoom / MIN_Z) / Math.log(MAX_Z / MIN_Z)} onChange={(e) => { own.current = true; zoomTo(MIN_Z * Math.pow(MAX_Z / MIN_Z, Number(e.target.value))) }} />
        <IBtn n="plus" label={tr('বড় করে দেখুন')} onClick={() => { own.current = true; zoomTo(zoom * 1.5) }} />
        <button type="button" className="tb" onClick={() => { own.current = false; fit() }} title={tr('পুরো ভিডিও দেখুন (Shift+Z)')} data-fit>{tr('পুরোটা')}</button>
      </div>
      <div className="tl-box" ref={box} onDragOver={over} onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && (setGhost(null), setJoin(null), setCarrying(false))} onDrop={drop} style={{ '--head': `${HEAD}px` } as React.CSSProperties}>
        <div className="tl-in" style={{ width: width + HEAD }}>
          <div className="ruler">
            <div className="corner">{!small && clock(end, true)}</div>
            <div className="ruler-in" onPointerDown={scrub} data-testid="ruler">
              {ticks.map((t) => (
                <span key={t} style={{ left: t * zoom }}>
                  {step < 1 ? clock(t, true) : clock(t)}
                </span>
              ))}
            </div>
          </div>
          {project.tracks.map((t, i) => (
            <div key={t.id} className={`tr ${t.kind} ${t.magnet ? 'main' : ''} ${t.hidden ? 'off' : ''}`} style={{ height: rowH(t) }} data-track={t.id}>
              <TrackHead s={s} t={t} small={small} canUp={project.tracks[i - 1]?.kind === t.kind} canDown={project.tracks[i + 1]?.kind === t.kind} empty={!byTrack.get(t.id)?.length} last={project.tracks.filter((x) => x.kind === t.kind).length < 2} />
              <div className="lane" onPointerDown={(e) => e.target === e.currentTarget && s.select([])} onClick={(e) => e.target === e.currentTarget && s.player.seek(timeAt(e.clientX))}>
                {(byTrack.get(t.id) ?? []).map((c) =>
                  // clips far outside the view are not drawn
                  clipEnd(c) * zoom < view.left - 400 || c.start * zoom > view.left + view.w + 400 ? null : <ClipBox key={c.id} s={s} c={c} zoom={zoom} on={sel.includes(c.id)} locked={t.locked} h={rowH(t) - 6} onGrab={grab} onMenu={openMenu} from={view.left} to={view.left + view.w} />,
                )}
                {joins.map((c) =>
                  c.track !== t.id || (!t.magnet && c.trans === 'none' && !carrying) || (zoom * c.dur < 24 && !carrying && c.trans === 'none') ? null : (
                    <button
                      key={`j${c.id}`}
                      type="button"
                      className={`jn ${c.trans !== 'none' ? 'has' : ''} ${carrying ? 'open' : ''} ${join === c.id ? 'hit' : ''}`}
                      style={{ left: c.start * zoom }}
                      draggable={c.trans !== 'none'}
                      title={c.trans === 'none' ? tr('এই জোড়ায় ট্রানজিশন দিন') : tr('ট্রানজিশন: {0}। টেনে অন্য জোড়ায় নেওয়া যায়।', TRANS.find((x) => x.id === c.trans)?.name ?? '')}
                      aria-label={c.trans === 'none' ? tr('{0}: এই জোড়ায় ট্রানজিশন দিন', clock(c.start)) : tr('{0}: ট্রানজিশন বদলান', clock(c.start))}
                      data-testid="join"
                      onDragStart={(e) => startCarry(e, { trans: c.trans, from: c.id })}
                      onDragEnd={() => {
                        carry.now = null
                        setJoin(null)
                        setCarrying(false)
                      }}
                      onClick={() => {
                        s.select([c.id])
                        s.player.seek(c.start)
                        onOpen('trans')
                      }}
                    >
                      <Ic n={c.trans === 'none' ? 'plus' : 'trans'} s={13} />
                    </button>
                  ),
                )}
                {t.magnet && !byTrack.get(t.id)?.length && <p className="tr-empty">{tr('ভিডিও বা ছবি টেনে এনে এখানে ছাড়ুন')}</p>}
                {ghost?.track === t.id && <div className="ghost" style={{ left: ghost.start * zoom, width: t.magnet ? 4 : Math.max(8, ghost.dur * zoom) }} />}
              </div>
            </div>
          ))}
          {ghost && !ghost.track && <div className="ghost-new" style={{ left: HEAD + ghost.start * zoom }}>{tr('নতুন লেয়ারে বসবে')}</div>}
          {marks.map(([a, b], i) => (
            <div key={i} className="mk" style={{ left: HEAD + a * zoom, width: Math.max(2, (b - a) * zoom) }} />
          ))}
          {guide !== null && <div className="guide" style={{ left: HEAD + guide * zoom }} />}
          <div className="ph" ref={head} style={{ left: HEAD }}>
            <i onPointerDown={scrub} />
          </div>
        </div>
      </div>
      {menu && <ClipMenu s={s} at={menu} onClose={() => setMenu(null)} />}
    </section>
  )
}

/** Everything to do with the chosen clip, at the pointer. */
function ClipMenu({ s, at, onClose }: { s: Studio; at: { x: number; y: number; id: string }; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const c = s.p.clips.find((x) => x.id === at.id)
  const n = s.state.sel.length
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const r = el.getBoundingClientRect()
    el.style.left = `${Math.max(6, Math.min(at.x, window.innerWidth - r.width - 6))}px`
    el.style.top = `${Math.max(6, Math.min(at.y, window.innerHeight - r.height - 6))}px`
    el.querySelector('button')?.focus()
  }, [at])
  useEffect(() => {
    const off = (e: Event) => !ref.current?.contains(e.target as Node) && onClose()
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('pointerdown', off, true)
    window.addEventListener('wheel', off, true)
    window.addEventListener('keydown', key)
    return () => {
      window.removeEventListener('pointerdown', off, true)
      window.removeEventListener('wheel', off, true)
      window.removeEventListener('keydown', key)
    }
  }, [onClose])
  if (!c) return null
  const pic = c.type === 'video' || c.type === 'image'
  const list: [string, string, string, () => void, boolean?][] = [
    ['cut', tr('লাল দাগে কাটুন'), 'S', () => s.split()],
    ['trima', tr('লাল দাগের আগেরটুকু বাদ'), 'Q', () => trimHere(s, 'start')],
    ['trimb', tr('লাল দাগের পরেরটুকু বাদ'), 'W', () => trimHere(s, 'end')],
    ['copy', tr('আরেকটি কপি'), 'Ctrl+D', () => s.duplicate()],
    ['brush', tr('সাজ কপি'), 'Ctrl+Alt+C', () => s.copyStyle(c.id), n > 1],
    ['brush', tr('সাজ বসান'), 'Ctrl+Alt+V', () => s.pasteStyle(), !s.hasStyle],
    ['wand', tr('আলো ও রং নিজে ঠিক করুন'), '', () => void s.work(tr('রং দেখা হচ্ছে'), () => autoColour(s, s.state.sel)), !pic],
    ['music', tr('শব্দ আলাদা করুন'), '', () => detachSound(s, c.id), c.type !== 'video' || !mediaOf(s.p, c)?.hasAudio],
    ['stretch', tr('পুরোটা জুড়ে'), '', () => s.stretch(c.id), pic || c.type === 'call' || c.type === 'audio' || c.type === 'sfx' || c.type === 'scene'],
    ['trash', tr('মুছুন'), 'Del', () => s.remove()],
    ['trash', tr('মুছে ফাঁক বন্ধ করুন'), 'Shift+Del', () => s.remove(true)],
  ]
  return (
    <div className="menu ctx" ref={ref} role="menu" data-testid="clip-menu">
      {list.map(([icon, name, key, run, off]) =>
        off ? null : (
          <button key={name} type="button" role="menuitem" onClick={() => (onClose(), run())}>
            <Ic n={icon} s={15} /> <span>{name}</span> <kbd>{key}</kbd>
          </button>
        ),
      )}
    </div>
  )
}

function TrackHead({ s, t, small, canUp, canDown, empty, last }: { s: Studio; t: Track; small: boolean; canUp: boolean; canDown: boolean; empty: boolean; last: boolean }) {
  const set = (d: Partial<Track>) => s.edit((p) => ({ ...p, tracks: p.tracks.map((x) => (x.id === t.id ? { ...x, ...d } : x)) }))
  const [more, setMore] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!more) return
    const off = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setMore(false)
    window.addEventListener('pointerdown', off)
    return () => window.removeEventListener('pointerdown', off)
  }, [more])
  const eye = t.kind === 'visual' && <IBtn n={t.hidden ? 'eyeoff' : 'eye'} s={15} label={t.hidden ? tr('{0}: দেখান', tr(t.name)) : tr('{0}: লুকান', tr(t.name))} on={t.hidden} onClick={() => set({ hidden: !t.hidden })} />
  const mute = <IBtn n={t.muted ? 'mute' : 'sound'} s={15} label={t.muted ? tr('{0}: শব্দ চালু', tr(t.name)) : tr('{0}: শব্দ বন্ধ', tr(t.name))} on={t.muted} onClick={() => set({ muted: !t.muted })} />
  return (
    <div className="th" ref={ref}>
      {!small && <span title={tr(t.name)}>{tr(t.name)}</span>}
      {small ? (t.kind === 'visual' ? eye : mute) : (
        <>
          {eye}
          {mute}
          <IBtn n="dots" s={15} label={tr('{0}: আরও', tr(t.name))} onClick={() => setMore(!more)} />
        </>
      )}
      {more && (
        <div className="menu" role="menu" onClick={() => setMore(false)}>
          <button type="button" role="menuitem" onClick={() => set({ locked: !t.locked })}>
            <Ic n={t.locked ? 'unlock' : 'lock'} s={15} /> {t.locked ? tr('তালা খুলুন') : tr('তালা দিন')}
          </button>
          <button type="button" role="menuitem" disabled={!canUp} onClick={() => s.edit((p) => shiftTrack(p, t.id, -1))}>
            <Ic n="up" s={15} />{' '}{tr('ওপরে নিন')}</button>
          <button type="button" role="menuitem" disabled={!canDown} onClick={() => s.edit((p) => shiftTrack(p, t.id, 1))}>
            <Ic n="down" s={15} />{' '}{tr('নিচে নামান')}</button>
          {t.kind === 'visual' && (
            <button type="button" role="menuitem" onClick={() => set({ magnet: !t.magnet })}>
              <Ic n="magnet" s={15} /> {t.magnet ? tr('ফাঁক রাখা যাবে') : tr('ক্লিপ জোড়া লেগে থাকবে')}
            </button>
          )}
          <button type="button" role="menuitem" disabled={last || t.magnet} onClick={() => s.edit((p) => removeTrack(p, t.id))}>
            <Ic n="trash" s={15} /> {empty ? tr('লেয়ার মুছুন') : tr('লেয়ার ও এর ক্লিপ মুছুন')}
          </button>
        </div>
      )}
      {t.locked && !small && (
        <i className="lk">
          <Ic n="lock" s={12} />
        </i>
      )}
    </div>
  )
}

interface BoxProps {
  s: Studio
  c: Clip
  zoom: number
  on: boolean
  locked: boolean
  h: number
  from: number
  to: number
  onGrab: (e: RPE<HTMLElement>, c: Clip, what: 'move' | 'start' | 'end') => void
  onMenu: (e: RME<HTMLElement>, c: Clip) => void
}
const ClipBox = memo(function ClipBox({ s, c, zoom, on, locked, h, from, to, onGrab, onMenu }: BoxProps) {
  const p = s.p
  const lost = useStudio(s, (x) => !!c.media && x.missing.has(c.media))
  const strip = useStudio(s, (x) => (c.media ? x.strips[c.media] : undefined))
  const peaks = useStudio(s, (x) => (c.media ? x.peaks[c.media] : undefined))
  const w = Math.max(3, c.dur * zoom)
  const m = mediaOf(p, c)
  const label = clipLabel(p, c)
  return (
    <div
      className={`cl k-${c.type} ${on ? 'on' : ''} ${lost ? 'lost' : ''} ${locked ? 'locked' : ''}`}
      style={{ left: c.start * zoom, width: w, height: h, touchAction: on ? 'none' : 'auto' }}
      data-clip={c.id}
      data-type={c.type}
      data-testid="clip"
      role="button"
      tabIndex={0}
      aria-label={tr('{0}: {1}, {2} থেকে {3} সেকেন্ড', tr(TYPE_NAME[c.type]), label, clock(c.start), bn(c.dur, 1))}
      aria-pressed={on}
      title={lost ? tr('ফাইল পাওয়া যাচ্ছে না: {0}', label) : label}
      onPointerDown={(e) => onGrab(e, c, 'move')}
      onContextMenu={(e) => onMenu(e, c)}
      onKeyDown={(e) => e.key === 'Enter' && s.select([c.id])}
    >
      {!lost && strip && m && <Film strip={strip} c={c} dur={m.duration} w={w} h={h} from={from - c.start * zoom} to={to - c.start * zoom} />}
      {!lost && peaks && (c.type === 'audio' || c.type === 'call' || (c.type === 'video' && c.vol > 0)) && <Wave peaks={peaks} c={c} w={w} h={c.type === 'video' ? 18 : h} />}
      {w > 26 && (
        <span className="cl-name">
          {lost && <Ic n="warn" s={13} />}
          {c.speed !== 1 && <b>{bn(c.speed, c.speed % 1 ? 2 : 0)}×</b>}
          {label}
        </span>
      )}
      {!locked && (
        <>
          <i className="hd l" onPointerDown={(e) => onGrab(e, c, 'start')} />
          <i className="hd r" onPointerDown={(e) => onGrab(e, c, 'end')} />
        </>
      )}
      {(c.fadeIn > 0 || c.fadeOut > 0) && isAudioType(c.type) && (
        <svg className="fades" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <path d={`M0 0H${(c.fadeIn / c.dur) * 100}L0 100zM100 0H${100 - (c.fadeOut / c.dur) * 100}L100 100z`} />
        </svg>
      )}
    </div>
  )
})

/** Small pictures of the video along the clip, each from its own moment. */
function Film({ strip, c, dur, w, h, from, to }: { strip: Strip; c: Clip; dur: number; w: number; h: number; from: number; to: number }) {
  const tw = Math.max(16, (strip.cell * h) / STRIP_H)
  const out = []
  for (let i = Math.max(0, Math.floor(from / tw) - 2); i * tw < Math.min(w, to + tw * 2) && out.length < 160; i++) {
    const t = c.in + (((i + 0.5) * tw) / w) * c.dur * c.speed
    const n = strip.n < 2 ? 0 : Math.min(strip.n - 1, Math.max(0, Math.floor((t / Math.max(0.01, dur)) * strip.n)))
    out.push(<i key={i} style={{ left: i * tw, width: tw + 0.5, backgroundImage: `url(${strip.url})`, backgroundSize: `${strip.n * tw}px ${h}px`, backgroundPosition: `${-n * tw}px 0` }} />)
  }
  return <div className="film">{out}</div>
}

function Wave({ peaks, c, w, h }: { peaks: Uint8Array; c: Clip; w: number; h: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const W = Math.min(3000, Math.max(8, Math.round(w)))
  useEffect(() => {
    const cv = ref.current!
    cv.width = W
    cv.height = h
    const g = cv.getContext('2d')!
    g.fillStyle = 'rgba(255,255,255,0.72)'
    const span = c.dur * c.speed * PEAKS_PER_SEC
    const from = c.in * PEAKS_PER_SEC
    for (let x = 0; x < W; x += 3) {
      const a = Math.floor(from + (x / W) * span)
      const b = Math.max(a + 1, Math.floor(from + ((x + 3) / W) * span))
      let v = 0
      for (let i = a; i < b && i < peaks.length; i++) v = Math.max(v, peaks[i])
      const y = Math.max(1, Math.min(1, (v / 255) * c.vol) * (h - 4))
      g.fillRect(x, (h - y) / 2, 2, y)
    }
  }, [peaks, W, h, c.in, c.dur, c.speed, c.vol])
  return <canvas ref={ref} className="wave" style={{ height: h }} aria-hidden="true" />
}

