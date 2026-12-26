/** r67 — "থাম্বনেইল": the video's cover picture, made next to the video. Designs left, the picture in the middle, its settings right. */
import { useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as RPE } from 'react'
import { LIMITS, THUMB_COLORS, THUMB_GROUPS, THUMB_LAYER_KINDS, THUMB_PALETTES, THUMB_SIZES, THUMB_TEMPLATES, type ThumbLayer, type ThumbSize, type ThumbTemplate } from '../../lib/videoEdit/config'
import type { DrawEnv, Picture } from '../../lib/videoEdit/draw'
import { computeLayout } from '../../lib/videoEdit/timeline'
import { drawThumbnail, newLayer, thumbDims, thumbnailJpeg, type LayerBox } from '../../lib/videoEdit/thumb'
import { downloadBlob } from '../../lib/videoEdit/wav'
import { configFor, envFor } from '../compose'
import { canvasOf, clipEnd, mainTrack, normalizeThumb, onTrack, type Project, type ThumbPlan } from '../model'
import { stillAt } from '../render'
import { freeName, writeFile } from '../storage'
import { useStudio, type Studio } from '../store'
import { bn, clock, FilePick, IBtn, Ic, Pick, Range, Sec, Seg, Toggle, Txt } from './bits'
import { titleOf } from './things'
import { tr } from '../i18n'

export interface ThumbData {
  s: Studio
  plan: ThumbPlan
  env: DrawEnv
  pic: Picture | null
  face: Picture | null
  /** Project second of the picture. */
  at: number
  W: number
  H: number
  sel: number | null
  setSel: (i: number | null) => void
  patch: (d: Partial<ThumbPlan>, key?: string) => void
}

const firstPlan = (p: Project) => normalizeThumb({ size: p.canvas })
/** A moment inside the first shot, past its opening. */
const autoAt = (p: Project) => {
  const c = onTrack(p, mainTrack(p).id).find((x) => x.type === 'video' || x.type === 'image')
  return c ? c.start + Math.min(2.5, c.dur / 3) : 0
}

export function useThumb(s: Studio, on: boolean): ThumbData {
  const project = useStudio(s, (x) => x.project)
  const missing = useStudio(s, (x) => x.missing)
  const [sel, setSel] = useState<number | null>(null)
  const [pic, setPic] = useState<Picture | null>(null)
  const [face, setFace] = useState<Picture | null>(null)
  const plan = useMemo(() => project.thumb ?? firstPlan(project), [project])
  const at = plan.at ?? autoAt(project)
  const row = mainTrack(project).id
  // the still is taken again only when what is in it changes
  const shot = useMemo(() => JSON.stringify(project.clips.filter((c) => c.track === row && at >= c.start && at < clipEnd(c)).map((c) => [c.id, c.media, c.in, c.start, c.dur, c.speed, c.zoom, c.panX, c.panY, c.fit, c.look])), [project.clips, row, at])
  useEffect(() => {
    if (!on) return
    let live = true
    const t = setTimeout(async () => {
      try {
        const got = plan.image
          ? await s.bank.loadImage(plan.image)
          : await stillAt(s.p, s.bank, s.shared.kit, at, 1080, (c) => c.track === row && (c.type === 'video' || c.type === 'image')).then((c) => ({ src: c as CanvasImageSource, w: c.width, h: c.height }))
        if (live) setPic(shot === '[]' && !plan.image ? null : got)
      } catch {
        if (live) setPic(null)
      }
    }, 160)
    return () => {
      live = false
      clearTimeout(t)
    }
  }, [on, s, plan.image, at, shot, row, project.canvas, missing])
  useEffect(() => {
    if (!on) return
    let live = true
    if (!plan.face) setFace(null)
    else void s.bank.loadImage(plan.face).then((x) => live && setFace(x))
    return () => {
      live = false
    }
  }, [on, s, plan.face, missing])
  const title = titleOf(project) || project.name
  const env = useMemo(() => {
    const p = s.p
    const { w, h } = canvasOf(project.canvas)
    const base = configFor(p, undefined)
    const cfg = { ...base, thumb: { ...base.thumb, ...plan, on: true, at: null, face: null } }
    return envFor(p, s.shared.kit, cfg, computeLayout(cfg, w, h), title, 10)
  }, [s, project.canvas, plan, title])
  const { W, H } = thumbDims(plan.size, env.L)
  const patch = (d: Partial<ThumbPlan>, key = '') => s.edit((p) => ({ ...p, thumb: { ...(p.thumb ?? firstPlan(p)), ...d } }), key && `thumb-${key}`)
  return { s, plan, env, pic, face, at, W, H, sel: sel !== null && sel < plan.layers.length ? sel : null, setSel, patch }
}

// ---- the designs ----

function Card({ d, id, name, hint, isNew, on, onPick }: { d: ThumbData; id: ThumbTemplate; name: string; hint: string; isNew?: boolean; on: boolean; onPick: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const env = useDeferredValue(d.env)
  const ratio = d.W / d.H
  useEffect(() => {
    const c = ref.current!
    const W = Math.round(ratio >= 1 ? 400 : 400 * ratio)
    c.width = W
    c.height = Math.round(W / ratio)
    let drawn = false
    let live = true
    const see = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting || drawn) return
        drawn = true
        void document.fonts.ready.then(() => live && drawThumbnail(c.getContext('2d')!, env, d.pic, d.face, c.width, c.height, d.at, { template: id, noLayers: true }))
      },
      { rootMargin: '200px' },
    )
    see.observe(c)
    return () => {
      live = false
      see.disconnect()
    }
  }, [env, d.pic, d.face, d.at, id, ratio])
  return (
    <button type="button" className={`card ${on ? 'on' : ''}`} title={tr(hint ?? '')} aria-pressed={on} onClick={onPick} data-testid={`thumb-${id}`}>
      <canvas ref={ref} className="thumb" aria-hidden="true" />
      {isNew && <i className="new">{tr('নতুন')}</i>}
      <span>{tr(name)}</span>
    </button>
  )
}

export function ThumbCards({ d, onPick }: { d: ThumbData; onPick: () => void }) {
  return (
    <>
      <p className="hint">{tr('নকশা বাছুন। শিরোনাম ভিডিওর ফ্রেম থেকে নিজে আসে, “সেটিংস”-এ বদলানো যায়।')}</p>
      {THUMB_GROUPS.map((g) => (
        <section key={g.id}>
          <h3>{tr(g.name)}</h3>
          <div className={`cards ${d.W < d.H ? 'slim' : ''}`}>
            {THUMB_TEMPLATES.filter((t) => t.group === g.id).map((t) => (
              <Card
                key={t.id}
                d={d}
                {...t}
                on={d.plan.template === t.id}
                onPick={() => {
                  d.patch({ template: t.id })
                  onPick()
                }}
              />
            ))}
          </div>
        </section>
      ))}
    </>
  )
}

// ---- the picture ----

export function ThumbStage({ d, onBack, onOpen }: { d: ThumbData; onBack: () => void; onOpen?: (what: 'lib' | 'insp') => void }) {
  const { env, pic, face, at, W, H, sel, plan } = d
  const wrap = useRef<HTMLDivElement>(null)
  const ref = useRef<HTMLCanvasElement>(null)
  const boxes = useRef<LayerBox[]>([])
  const [size, setSize] = useState({ w: 640, h: 360 })
  const [mark, setMark] = useState<LayerBox | null>(null)
  useLayoutEffect(() => {
    const el = wrap.current!
    const fit = () => {
      const k = Math.min((el.clientWidth - 16) / W, (el.clientHeight - 16) / H)
      setSize({ w: Math.max(40, Math.floor(W * k)), h: Math.max(40, Math.floor(H * k)) })
    }
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(el)
    return () => ro.disconnect()
  }, [W, H])
  useEffect(() => {
    const c = ref.current!
    if (c.width !== W || c.height !== H) {
      c.width = W
      c.height = H
    }
    let live = true
    void document.fonts.ready.then(() => {
      if (!live) return
      boxes.current = drawThumbnail(c.getContext('2d')!, env, pic, face, W, H, at)
      setMark(sel === null ? null : (boxes.current[sel] ?? null))
    })
    return () => {
      live = false
    }
  }, [env, pic, face, W, H, at, sel])
  const down = (e: RPE<HTMLCanvasElement>) => {
    if (e.button) return
    const el = e.currentTarget
    const k = W / size.w
    const r = el.getBoundingClientRect()
    const pt = (m: { clientX: number; clientY: number }) => ({ x: (m.clientX - r.left) * k, y: (m.clientY - r.top) * k })
    const p = pt(e)
    const slack = 10 * k
    const i = boxes.current.findLastIndex((b) => p.x >= b.x - slack && p.x <= b.x + b.w + slack && p.y >= b.y - slack && p.y <= b.y + b.h + slack)
    if (i < 0) {
      d.setSel(null)
      return
    }
    d.setSel(i)
    el.setPointerCapture(e.pointerId)
    const l = plan.layers[i]
    const key = `drag${performance.now()}`
    const move = (m: PointerEvent) => {
      const q = pt(m)
      const put = (v: number) => Math.min(1, Math.max(0, Math.round(v * 1000) / 1000))
      const layers = (d.s.p.thumb ?? plan).layers
      d.patch({ layers: layers.map((x, j) => (j === i ? { ...x, x: put(l.x + (q.x - p.x) / W), y: put(l.y + (q.y - p.y) / H) } : x)) }, key)
    }
    const up = () => {
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
      el.removeEventListener('pointercancel', up)
      d.s.endGesture()
    }
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', up)
  }
  const k = size.w / W
  return (
    <>
      <div className="stage" ref={wrap} onPointerDown={(e) => e.target === e.currentTarget && d.setSel(null)}>
        <div className="screen" style={{ width: size.w, height: size.h }}>
          <canvas ref={ref} style={{ width: size.w, height: size.h, touchAction: plan.layers.length ? 'none' : 'auto' }} aria-label={tr('থাম্বনেইলের প্রিভিউ')} onPointerDown={down} data-testid="thumb-canvas" />
          {mark && <div className="bx" style={{ left: mark.x * k, top: mark.y * k, width: mark.w * k, height: mark.h * k }} />}
        </div>
      </div>
      <div className="tp thumb-bar">
        <button type="button" className="btn sm" onClick={onBack} data-testid="thumb-back">
          <Ic n="left" s={15} />{' '}{tr('ভিডিওতে ফিরুন')}</button>
        <div className="tp-mid">
          {onOpen && (
            <>
              <button type="button" className="btn sm" onClick={() => onOpen('lib')}>{tr('নকশা')}</button>
              <button type="button" className="btn sm" onClick={() => onOpen('insp')} data-testid="thumb-settings">{tr('সেটিংস')}</button>
            </>
          )}
        </div>
        <div className="tp-end">
          <button type="button" className="btn sm pri" onClick={() => void save(d, [plan.size])} data-testid="thumb-save">
            <Ic n="download" s={15} /> {onOpen ? tr('নামান') : tr('ছবিটি নামান')}
          </button>
        </div>
      </div>
    </>
  )
}

/** Downloads the picture and keeps a copy in the project's own folder. */
async function save(d: ThumbData, sizes: ThumbSize[]) {
  await d.s.work(tr('থাম্বনেইল তৈরি হচ্ছে'), async (at) => {
    await document.fonts.ready
    for (let i = 0; i < sizes.length; i++) {
      const jpg = await thumbnailJpeg(d.env, d.pic, d.face, d.at, sizes[i])
      if (!jpg) throw new Error(tr('ছবিটি তৈরি করা যায়নি।'))
      const { W, H } = thumbDims(sizes[i], d.env.L)
      const name = tr('{0} থাম্বনেইল {1}x{2}.jpg', d.s.p.name.trim() || tr('ভিডিও'), W, H)
      const path = await freeName(d.s.dir, 'renders', name)
      await writeFile(d.s.dir, path, jpg)
      downloadBlob(jpg, path.split('/').pop()!)
      at((i + 1) / sizes.length)
      // browsers drop downloads that come all at once
      if (i < sizes.length - 1) await new Promise((r) => setTimeout(r, 350))
    }
    d.s.notify({ text: tr('{0} নেমেছে। প্রজেক্টের renders ফোল্ডারেও কপি আছে।', sizes.length > 1 ? tr('{0}টি থাম্বনেইল', bn(sizes.length)) : tr('থাম্বনেইল')) })
  })
}

// ---- its settings ----

const LOGOS = [
  { id: 'auto', name: 'নকশা অনুযায়ী' },
  { id: 'tl', name: 'ওপরে বামে' },
  { id: 'tr', name: 'ওপরে ডানে' },
  { id: 'bl', name: 'নিচে বামে' },
  { id: 'br', name: 'নিচে ডানে' },
  { id: 'off', name: 'লোগো নেই' },
] as const

export function ThumbSettings({ d }: { d: ThumbData }) {
  const { s, plan: t, patch, sel, setSel, at } = d
  const project = useStudio(s, (x) => x.project)
  const row = onTrack(project, mainTrack(project).id)
  const end = Math.max(0.1, ...row.map(clipEnd)) - 0.05
  const l = sel === null ? undefined : t.layers[sel]
  const setL = (p: Partial<ThumbLayer>, key = '') => patch({ layers: t.layers.map((x, i) => (i === sel ? { ...x, ...p } : x)) }, key && `layer${sel}${key}`)
  const add = (x: ThumbLayer) => {
    patch({ layers: [...t.layers, x] })
    setSel(t.layers.length)
  }
  const full = t.layers.length >= LIMITS.thumbLayers
  return (
    <div className="insp" data-testid="thumb-panel">
      <h2>{tr('থাম্বনেইলের সেটিংস')}</h2>
      <Seg label={tr('মাপ')} value={t.size} options={THUMB_SIZES.filter((x) => x.id !== 'video')} onChange={(v) => patch({ size: v })} />
      <Sec title={tr('লেখা')}>
        <Txt label={tr('শিরোনাম')} rows={2} value={t.title} placeholder={d.env.title} onChange={(v) => patch({ title: v.slice(0, LIMITS.thumbTitle) }, 'title')} hint={tr('**শব্দ** এভাবে লিখলে শব্দটি রঙিন হয়।')} />
        <Range label={tr('শিরোনাম ছোট-বড়')} value={t.scale} min={0.75} max={1.35} step={0.05} show={(v) => `${bn(v * 100)}%`} onChange={(v) => patch({ scale: v }, 'scale')} reset={1} />
        <Txt label={tr('ছোট লাইন (নাম, স্থান, তারিখ)')} value={t.sub} onChange={(v) => patch({ sub: v.slice(0, LIMITS.thumbSub) }, 'sub')} />
        <Txt label={tr('ব্যাজ')} value={t.badge} placeholder={tr('যেমন: এক্সক্লুসিভ')} onChange={(v) => patch({ badge: v.slice(0, LIMITS.thumbBadge) }, 'badge')} />
      </Sec>
      <Sec title={tr('ছবি')}>
        <FilePick s={s} label={tr('পেছনের ছবি')} kinds={['image']} value={t.image} empty={tr('ভিডিওর দৃশ্য')} onChange={(v) => patch({ image: v })} />
        {!t.image && row.length > 0 && (
          <>
            <Range label={tr('ভিডিওর কোন মুহূর্ত')} value={Math.min(at, end)} min={0} max={end} step={0.1} show={(v) => clock(v, true)} onChange={(v) => patch({ at: v }, 'at')} />
            <button type="button" className="btn sm" onClick={() => patch({ at: Math.min(end, s.player.time) })} data-testid="thumb-here">
              <Ic n="pin" s={14} />{' '}{tr('লাল দাগের দৃশ্য নিন')}</button>
          </>
        )}
        <FilePick s={s} label={tr('মুখের ছবি')} kinds={['image']} value={t.face} empty={tr('ভিডিওর দৃশ্যই থাকুক')} onChange={(v) => patch({ face: v })} />
        <p className="hint">{tr('মুখোমুখি, উক্তি, সাক্ষাৎকার ও এমন নকশায় দ্বিতীয় ছবি হিসেবে বসে।')}</p>
        <Seg
          label={tr('ছবির রং')}
          value={t.grade}
          options={[
            { id: 'none', name: tr('যেমন আছে') },
            { id: 'pop', name: tr('উজ্জ্বল') },
            { id: 'dark', name: tr('গাঢ়') },
          ]}
          onChange={(v) => patch({ grade: v })}
        />
      </Sec>
      <Sec title={tr('রং ও লোগো')}>
        <div className="pals" role="group" aria-label={tr('রঙের সাজ')}>
          {THUMB_PALETTES.map((p) => (
            <button key={p.id} type="button" className={t.palette === p.id ? 'on' : ''} aria-pressed={t.palette === p.id} onClick={() => patch({ palette: p.id })}>
              {p.id !== 'auto' && <i style={{ background: `linear-gradient(90deg, ${p.dark} 0 34%, ${p.mid} 34% 67%, ${p.accent} 67%)` }} />}
              {tr(p.name)}
            </button>
          ))}
        </div>
        <Pick label={tr('লোগো')} value={t.logo} options={[...LOGOS]} onChange={(v) => patch({ logo: v })} />
      </Sec>
      <Sec title={tr('বাড়তি লেখা, তীর ও আকৃতি')}>
        <div className="chips">
          {THUMB_LAYER_KINDS.map((k) => (
            <button key={k.id} type="button" className="btn sm" disabled={full} onClick={() => add(newLayer(k.id, k.id === 'text' ? '#FFC20E' : '#E53935'))} data-testid={`thumb-add-${k.id}`}>
              <Ic n="plus" s={13} /> {tr(k.name)}
            </button>
          ))}
        </div>
        {t.layers.length > 0 && (
          <ul className="lines">
            {t.layers.map((x, i) => (
              <li key={i} className={i === sel ? 'on' : ''}>
                <button type="button" className="val" onClick={() => setSel(i)}>
                  {tr(THUMB_LAYER_KINDS.find((k) => k.id === x.kind)?.name ?? '')}
                </button>
                <span>{x.text}</span>
                <IBtn
                  n="trash"
                  s={14}
                  label={tr('মুছুন')}
                  onClick={() => {
                    patch({ layers: t.layers.filter((_, j) => j !== i) })
                    setSel(null)
                  }}
                />
              </li>
            ))}
          </ul>
        )}
        {l && (
          <>
            {(l.kind === 'text' || l.kind === 'burst') && <Txt label={tr('লেখা')} value={l.text} onChange={(v) => setL({ text: v.slice(0, LIMITS.thumbLayerText) }, 'text')} />}
            <div className="f">
              <div className="f-top">{tr('রং')}</div>
              <div className="sw">
                {THUMB_COLORS.map((c) => (
                  <button key={c} type="button" style={{ background: c }} className={l.color === c ? 'on' : ''} aria-label={tr('রং {0}', c)} aria-pressed={l.color === c} onClick={() => setL({ color: c })} />
                ))}
              </div>
            </div>
            {l.kind === 'text' ? (
              <>
                <Range label={tr('ছোট-বড়')} value={l.h} min={0.03} max={0.25} step={0.005} show={(v) => bn(v * 100)} onChange={(v) => setL({ h: v }, 'h')} />
                <Toggle label={tr('রঙিন পটভূমি')} value={l.plate} onChange={(v) => setL({ plate: v })} />
              </>
            ) : (
              <>
                <Range label={tr('চওড়া')} value={l.w} min={0.03} max={0.9} show={(v) => `${bn(v * 100)}%`} onChange={(v) => setL({ w: v }, 'w')} />
                <Range label={tr('উঁচু')} value={l.h} min={0.03} max={0.9} show={(v) => `${bn(v * 100)}%`} onChange={(v) => setL({ h: v }, 'h')} />
              </>
            )}
            <Range label={tr('ঘোরানো')} value={l.angle} min={-180} max={180} step={1} show={(v) => `${bn(v)}°`} onChange={(v) => setL({ angle: v }, 'angle')} reset={0} />
            <button type="button" className="btn sm" disabled={full} onClick={() => add({ ...l, x: Math.min(1, l.x + 0.04), y: Math.min(1, l.y + 0.05) })}>
              <Ic n="copy" s={14} />{' '}{tr('আরেকটি কপি')}</button>
          </>
        )}
      </Sec>
      <button type="button" className="btn full" onClick={() => void save(d, ['16:9', '9:16', '1:1', '4:5'])} data-testid="thumb-save-all">
        <Ic n="download" s={16} />{' '}{tr('চার মাপেই নামান')}</button>
    </div>
  )
}
