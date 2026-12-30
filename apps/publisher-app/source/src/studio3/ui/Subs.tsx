/** r76 — the subtitles' designs, size, place and colours: the same panel in the library tab and in the settings. */
import { useEffect, useMemo } from 'react'
import { newClip, type Clip } from '../model'
import { useStudio, type Studio } from '../store'
import { keepSubLook, lastSubLook, normalizeSubLook, SUB_DESIGNS, SUB_GROUPS, SUB_MOVES, SUB_SIZE, subDesign, type SubDesign, type SubLook } from '../subs'
import { bn, Colour, IBtn, Pick, Range, Seg } from './bits'
import { Thumb } from './Thumb'
import type { Thing } from './things'
import { tr } from '../i18n'

const SAMPLE = [{ at: 0, end: 5.9, text: 'বন্যার পানি নামতে শুরু করেছে' }]
const card = (d: SubDesign, size: number): Thing => ({ key: `subs-${d.id}`, name: d.name, hint: d.hint, group: d.group, at: 0.45, make: () => newClip('subs', { dur: 6, subs: { style: d.id, size, items: SAMPLE } }) })
/** Shown larger than life: a card is small. */
const CARDS = new Map(SUB_DESIGNS.map((d) => [d.id, card(d, 1.7)]))

/** The look now: of the subtitles on the timeline, or what the next ones will get. */
export function useSubLook(s: Studio): [SubLook, (d: Partial<SubLook>, key?: string) => void, Clip | undefined] {
  const now = useStudio(s, (x) => x.project.clips.find((c) => c.type === 'subs'))
  const set0 = useStudio(s, (x) => x.project.defaults?.subLook)
  const first = useMemo(lastSubLook, [])
  const look = normalizeSubLook(now?.subs ?? set0 ?? first)
  const change = (d: Partial<SubLook>, key = '') => {
    const next = normalizeSubLook({ ...look, ...d })
    keepSubLook(next)
    s.edit((p) => ({ ...p, defaults: { ...p.defaults, subLook: next }, clips: p.clips.map((c) => (c.subs ? { ...c, subs: { ...next, items: c.subs.items } } : c)) }), key && `subs-${key}`)
  }
  return [look, change, now]
}

export function SubDesigns({ s }: { s: Studio }) {
  const [look, change, now] = useSubLook(s)
  const canvas = useStudio(s, (x) => x.project.canvas)
  useEffect(() => {
    document.querySelector('.subs-cards .on')?.scrollIntoView({ block: 'nearest' })
  }, [])
  return (
    <div className="subs-cards">
      {SUB_GROUPS.map((g) => (
        <section key={g.id}>
          <h3>{tr(g.name)}</h3>
          <div className="cards">
            {SUB_DESIGNS.filter((d) => d.group === g.id).map((d) => (
              <button
                key={d.id}
                type="button"
                className={`card ${look.style === d.id ? 'on' : ''}`}
                aria-pressed={look.style === d.id}
                title={tr(d.hint)}
                data-testid={`subs-${d.id}`}
                onClick={() => {
                  // a new design comes with its own colours and movement; the size and the place stay
                  change({ style: d.id, color: undefined, accent: undefined, plate: undefined, move: undefined })
                  const t = s.player.time - (now?.start ?? 0)
                  const x = now?.subs?.items.find((i) => i.end > t)
                  // shown where the line has come in fully: many of them build up word by word
                  if (now && x && !s.player.playing && t < x.at + (x.end - x.at) * 0.6) s.player.seek(now.start + x.at + (x.end - x.at) * 0.7)
                }}
              >
                <Thumb thing={CARDS.get(d.id)!} kit={s.shared.kit} canvas={canvas === '16:9' ? canvas : '1:1'} />
                <span>{tr(d.name)}</span>
              </button>
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}

/** `only`: the size alone, or all but it; the library puts the designs between the two. */
export function SubSettings({ s, only }: { s: Studio; only?: 'size' | 'rest' }) {
  const [u, up] = useSubLook(s)
  const d = subDesign(u.style)
  const step = (by: number) => up({ size: Math.round(Math.min(SUB_SIZE.max, Math.max(SUB_SIZE.min, u.size + by)) * 100) / 100 })
  const y = u.y ?? 0
  const own = u.color || u.accent || u.plate || u.move
  const size = (
      <div className="sizer" role="group" aria-label={tr('লেখার আকার')}>
        <IBtn n="minus" label={tr('লেখা ছোট করুন')} disabled={u.size <= SUB_SIZE.min} onClick={() => step(-0.1)} data-testid="subs-smaller" />
        <Range label={tr('লেখার আকার')} value={u.size} min={SUB_SIZE.min} max={SUB_SIZE.max} step={0.05} show={(v) => `${bn(v * 100)}%`} onChange={(size) => up({ size }, 'size')} reset={1} />
        <IBtn n="plus" label={tr('লেখা বড় করুন')} disabled={u.size >= SUB_SIZE.max} onClick={() => step(0.1)} data-testid="subs-bigger" />
      </div>
  )
  if (only === 'size') return size
  return (
    <>
      {!only && size}
      <Seg
        label={tr('কোথায় বসবে')}
        value={y < 0.02 ? 'low' : Math.abs(y - 0.5) < 0.02 ? 'mid' : y > 0.98 ? 'top' : ('' as 'low')}
        options={[
          { id: 'low' as const, name: tr('নিচে') },
          { id: 'mid' as const, name: tr('মাঝে') },
          { id: 'top' as const, name: tr('ওপরে') },
        ]}
        onChange={(v) => up({ y: v === 'low' ? 0 : v === 'mid' ? 0.5 : 1 })}
      />
      <Range label={tr('একটু ওপরে-নিচে')} value={y} min={0} max={1} step={0.01} show={(v) => `${bn(v * 100)}%`} onChange={(v) => up({ y: v }, 'y')} reset={0} />
      <Pick label={tr('লেখা কীভাবে আসবে')} value={u.move ?? d.move} options={SUB_MOVES} onChange={(move) => up({ move })} />
      {['hot', 'chunk'].includes(u.move ?? d.move) && <p className="hint">{tr('SRT ফাইলে শুধু লাইনের সময় থাকে, শব্দের নয়। তাই কোন শব্দ কখন, তা শব্দের দৈর্ঘ্য ধরে আন্দাজ করা হয়।')}</p>}
      <Colour label={tr('লেখার রং')} value={u.color ?? d.color} onChange={(color) => up({ color }, 'c')} />
      <Colour label={tr('বিশেষ শব্দ ও দাগের রং')} value={u.accent ?? d.accent} onChange={(accent) => up({ accent }, 'a')} />
      {d.back !== 'none' && <Colour label={tr('পটভূমির রং')} value={u.plate ?? d.plate} onChange={(plate) => up({ plate }, 'p')} />}
      {own && (
        <button type="button" className="btn sm" onClick={() => up({ color: undefined, accent: undefined, plate: undefined, move: undefined })}>{tr('ডিজাইনের নিজের রং ও ধরনে ফিরুন')}</button>
      )}
    </>
  )
}
