/** r66 — the library on the left: the project's files and every ready-made thing, to drag or to add with "+". */
import { useEffect, useMemo, useRef, useState, type DragEvent, type ReactNode } from 'react'
import { playSfx, SAMPLE_RATE } from '../../lib/videoEdit/audio'
import type { SfxKind } from '../../lib/videoEdit/draw'
import { musicBuffer } from '../../lib/videoEdit/music'
import { parseTimed, looksTimed, spreadPlain, toSrt } from '../../lib/videoEdit/subtitles'
import { downloadBlob } from '../../lib/videoEdit/wav'
import { ACCEPT } from '../media'
import { addSubs, applyTemplate, transAll } from '../actions'
import { clipEnd, filesOf, isAudioType, onTrack, projectEnd, type Clip, type MediaItem, type TransId } from '../model'
import { useStudio, type Studio } from '../store'
import { offerFit } from '../voice'
import { clock, fileSize, IBtn, Ic, bn } from './bits'
import { AdShelf } from './Gallery'
import { NewsPane } from './News'
import { PresetPane } from './Presets'
import { CallMaker } from './Call'
import { Quick } from './Quick'
import { EVERYDAY, flipFav, remember, useShelf } from './shelf'
import { Thumb } from './Thumb'
import { ThumbCards, type ThumbData } from './ThumbTab'
import { Tools, type ToolId } from './Tools'
import { Cards } from './Cards'
import { SubDesigns, SubSettings } from './Subs'
import { BRAND_THINGS, CARRY, carry, FRAME_THINGS, GRAPHIC_THINGS, INFO_THINGS, LOWER_THINGS, MOTION_THINGS, MUSIC_THINGS, READY_THINGS, SCENE_THINGS, SFX_THINGS, SHAPE_THINGS, TEMPLATES, TEXTS, TRANS, type Carried, type Thing } from './things'
import { tr } from '../i18n'

export type LibTab = 'media' | 'mine' | 'quick' | 'call' | 'motion' | 'presets' | 'looks' | 'text' | 'graphics' | 'frames' | 'brand' | 'scenes' | 'shapes' | 'sound' | 'trans' | 'subs' | 'tools' | 'news' | 'thumb'
export const LIB_TABS: { id: LibTab; name: string; icon: string }[] = [
  { id: 'media', name: 'মিডিয়া', icon: 'media' },
  { id: 'mine', name: 'হাতের কাছে', icon: 'star' },
  { id: 'quick', name: 'দ্রুত ভিডিও', icon: 'bolt' },
  { id: 'call', name: 'কল রেকর্ড', icon: 'call' },
  { id: 'presets', name: 'প্রিসেট', icon: 'preset' },
  { id: 'looks', name: 'টেমপ্লেট', icon: 'looks' },
  { id: 'motion', name: 'মোশন গ্রাফিক্স', icon: 'motion' },
  { id: 'tools', name: 'টুল', icon: 'tools' },
  { id: 'text', name: 'লেখা', icon: 'text' },
  { id: 'graphics', name: 'গ্রাফিক্স', icon: 'chart' },
  { id: 'frames', name: 'ফ্রেম', icon: 'frame' },
  { id: 'brand', name: 'লোগো-বিজ্ঞাপন', icon: 'tag' },
  { id: 'trans', name: 'ট্রানজিশন', icon: 'trans' },
  { id: 'sound', name: 'শব্দ', icon: 'music' },
  { id: 'subs', name: 'সাবটাইটেল', icon: 'subs' },
  { id: 'thumb', name: 'থাম্বনেইল', icon: 'thumb' },
  { id: 'news', name: 'খবর থেকে', icon: 'link' },
  { id: 'shapes', name: 'শেপ', icon: 'shape' },
  { id: 'scenes', name: 'ইন্ট্রো-আউট্রো', icon: 'scene' },
]
export const LISTS: Partial<Record<LibTab, Thing[]>> = {
  motion: MOTION_THINGS,
  text: TEXTS,
  graphics: [...INFO_THINGS, ...READY_THINGS, ...GRAPHIC_THINGS],
  frames: [...FRAME_THINGS, ...LOWER_THINGS],
  brand: BRAND_THINGS,
  scenes: SCENE_THINGS,
  shapes: SHAPE_THINGS,
}

/** Puts a library thing on the timeline (dropped on a row, or at the playhead). */
export function placeThing(s: Studio, t: Thing, where?: { track: string | null; start: number }) {
  const long = projectEnd(s.p)
  const clip = t.make(long, s.p)
  if (t.key === 'ad-foot') {
    // the frame already on the video gets the advertisement; a second frame would hide it
    const f = s.p.clips.find((c) => c.frame)
    if (f) {
      s.patch(f.id, { frame: { ...f.frame!, footer: 'ad-text', adText: f.frame!.adText || clip.frame!.adText } })
      s.select([f.id])
      return
    }
  }
  if (clip.type === 'scene') {
    // an intro belongs at the front of the main row, everything else of this kind at its end
    const main = s.p.tracks.find((x) => x.magnet)
    const front = t.group === 'ইন্ট্রো'
    s.add(clip, where?.track ?? main?.id ?? null, where ? where.start : front ? 0 : 1e6)
    return
  }
  s.add(clip, where?.track ?? null, where ? where.start : t.whole ? 0 : s.player.time)
}
/** A transition goes to the start of the chosen clip, or of the cut nearest to the playhead. */
export function placeTrans(s: Studio, id: TransId, clip?: Clip) {
  const p = s.p
  const main = p.tracks.find((t) => t.magnet)
  const cuts = main ? onTrack(p, main.id).slice(1) : []
  const c = clip ?? p.clips.find((x) => s.state.sel.includes(x.id) && x.start > 0.05 && ['video', 'image', 'scene'].includes(x.type)) ?? [...cuts].sort((a, b) => Math.abs(a.start - s.player.time) - Math.abs(b.start - s.player.time))[0]
  if (!c || c.start < 0.05) {
    s.notify({ text: tr('ট্রানজিশন দুই ক্লিপের মাঝে বসে। আগে ভিডিও কাটুন বা আরেকটি ক্লিপ দিন।') })
    return
  }
  s.patch(c.id, { trans: id })
  s.select([c.id])
  s.player.seek(Math.max(0, c.start - 0.4))
  void s.player.play()
  const off = s.player.onTime((t) => {
    if (t > c.start + 0.6) {
      off()
      s.player.pause()
    }
  })
  setTimeout(off, 4000)
}

export function startCarry(e: DragEvent, what: Carried) {
  carry.now = what
  e.dataTransfer.setData(CARRY, '1')
  e.dataTransfer.effectAllowed = 'copy'
}
const endCarry = () => {
  carry.now = null
}

export function Library({ s, tab, tool, thumb, onAdded, onPreset, onGallery }: { onPreset: () => void; onGallery: () => void; s: Studio; tab: LibTab; tool: { id: ToolId; n: number } | null; thumb: ThumbData; onAdded: () => void }) {
  const [q, setQ] = useState('')
  const [fresh, setFresh] = useState(false)
  useEffect(() => {
    setQ('')
    setFresh(false)
  }, [tab])
  const canvas = useStudio(s, (x) => x.project.canvas)
  const list = LISTS[tab]
  return (
    <div className="lib" data-testid={`lib-${tab}`}>
      {tab === 'media' && <MediaPane s={s} onAdded={onAdded} onGallery={onGallery} />}
      {tab === 'mine' && <Mine s={s} onAdded={onAdded} />}
      {tab === 'quick' && <Quick s={s} onDone={onAdded} />}
      {tab === 'call' && <CallMaker s={s} onDone={onAdded} />}
      {tab === 'presets' && <PresetPane s={s} onAdded={onAdded} onSave={onPreset} />}
      {tab === 'brand' && <AdShelf s={s} onAdded={onAdded} />}
      {tab === 'sound' && <SoundPane s={s} onAdded={onAdded} />}
      {tab === 'trans' && (
        <>
          <p className="hint">{tr('টেনে টাইমলাইনের দুই ক্লিপের জোড়ায় ছাড়ুন, কাছের জোড়াটি নিজে জ্বলে উঠবে। চাপলে লাল দাগের কাছের জোড়ায় বসে।')}</p>
          <TransAll s={s} />
          {[...new Set(TRANS.map((t) => t.group))].map((g) => (
          <section key={g}>
          <h3>{tr(g)}</h3>
          <div className="cards">
            {TRANS.filter((t) => t.group === g).map((t) => (
              <TransCard key={t.id} t={t} s={s} onAdded={onAdded} />
            ))}
          </div>
          </section>
          ))}
        </>
      )}
      {tab === 'looks' && <Looks s={s} onAdded={onAdded} />}
      {tab === 'subs' && <SubsTab s={s} onAdded={onAdded} />}
      {tab === 'tools' && <Tools s={s} open={tool} onDone={onAdded} />}
      {tab === 'news' && <NewsPane s={s} onDone={onAdded} />}
      {tab === 'thumb' && <ThumbCards d={thumb} onPick={onAdded} />}
      {list && (
        <>
          {list.length > 14 && <Search value={q} onChange={setQ} fresh={fresh} onFresh={list.some((t) => t.isNew) ? setFresh : undefined} />}
          <Groups list={list} q={q} fresh={fresh}>
            {(t) => (
              <Card key={t.key} t={t} s={s} onAdded={onAdded}>
                <Thumb thing={t} kit={s.shared.kit} canvas={canvas} />
              </Card>
            )}
          </Groups>
        </>
      )}
    </div>
  )
}

/** A star in the card's corner keeps the thing in the "হাতের কাছে" tab. */
function Slot({ id, name, children }: { id: string; name: string; children: ReactNode }) {
  const on = useShelf().favs.includes(id)
  return (
    <div className="slot">
      {children}
      <Star id={id} name={name} on={on} />
    </div>
  )
}
function Star({ id, name, on }: { id: string; name: string; on: boolean }) {
  return (
    <button type="button" className={`star ${on ? 'on' : ''}`} aria-pressed={on} title={on ? tr('হাতের কাছ থেকে সরান') : tr('হাতের কাছে রাখুন')} aria-label={tr('{0}: হাতের কাছে রাখুন', name)} data-testid={`star-${id}`} onClick={() => flipFav(id)}>
      <Ic n="star" s={15} fill={on} />
    </button>
  )
}

function TransCard({ t, s, onAdded }: { t: (typeof TRANS)[number]; s: Studio; onAdded: () => void }) {
  const canvas = useStudio(s, (x) => x.project.canvas)
  return (
    <Slot id={`trans-${t.id}`} name={tr(t.name)}>
      <button
        type="button"
        className="card"
        draggable
        onDragStart={(e) => startCarry(e, { trans: t.id })}
        onDragEnd={endCarry}
        title={tr(t.hint ?? '')}
        data-testid={`card-trans-${t.id}`}
        onClick={() => {
          remember(`trans-${t.id}`)
          placeTrans(s, t.id)
          onAdded()
        }}
      >
        <Thumb trans={t.id} kit={s.shared.kit} canvas={canvas === '16:9' ? canvas : '1:1'} />
        {t.isNew && <i className="new">{tr('নতুন')}</i>}
        <span>{tr(t.name)}</span>
      </button>
    </Slot>
  )
}

const ALL: Map<string, Thing> = new Map([...Object.values(LISTS).flat(), ...MUSIC_THINGS, ...SFX_THINGS].map((t) => [t.key, t]))

/** One place for what is starred, what was used last and what every news video needs. */
function Mine({ s, onAdded }: { s: Studio; onAdded: () => void }) {
  const { favs, recent } = useShelf()
  const canvas = useStudio(s, (x) => x.project.canvas)
  const show = (keys: string[]) =>
    keys.flatMap((k) => {
      const t = ALL.get(k)
      if (t)
        return (
          <Card key={k} t={t} s={s} onAdded={onAdded}>
            {/^(music|sfx)-/.test(k) ? (
              <div className="pic">
                <Ic n="music" s={24} />
              </div>
            ) : (
              <Thumb thing={t} kit={s.shared.kit} canvas={canvas} />
            )}
          </Card>
        )
      const x = TRANS.find((y) => `trans-${y.id}` === k)
      if (x) return <TransCard key={k} t={x} s={s} onAdded={onAdded} />
      const l = TEMPLATES.find((y) => `look-${y.id}` === k)
      return l ? <LookCard key={k} t={l} s={s} onAdded={onAdded} /> : []
    })
  const starred = show(favs)
  const last = show(recent.filter((k) => !favs.includes(k)).slice(0, 12))
  return (
    <>
      <section data-testid="mine-favs">
        <h3>{tr('পছন্দের')}</h3>
        {starred.length ? <div className="cards">{starred}</div> : <p className="hint">{tr('যেকোনো ট্যাবে কার্ডের কোণের তারা চাপুন, জিনিসটি এখানে জমা থাকবে।')}</p>}
      </section>
      {last.length > 0 && (
        <section data-testid="mine-last">
          <h3>{tr('সম্প্রতি ব্যবহৃত')}</h3>
          <div className="cards">{last}</div>
        </section>
      )}
      <section>
        <h3>{tr('খবরে রোজ যা লাগে')}</h3>
        <div className="cards">{show(EVERYDAY.filter((k) => !favs.includes(k)))}</div>
      </section>
    </>
  )
}

function Card({ t, s, onAdded, children }: { t: Thing; s: Studio; onAdded: () => void; children: ReactNode }) {
  return (
    <Slot id={t.key} name={tr(t.name)}>
    <button
      type="button"
      className="card"
      draggable
      title={tr(t.hint ?? t.name)}
      data-testid={`card-${t.key}`}
      onDragStart={(e) => startCarry(e, { thing: t })}
      onDragEnd={endCarry}
      onClick={() => {
        remember(t.key)
        placeThing(s, t)
        onAdded()
      }}
    >
      {children}
      {t.isNew && <i className="new">{tr('নতুন')}</i>}
      <span>{tr(t.name)}</span>
    </button>
    </Slot>
  )
}

/** `fresh`: a button that shows only what this version brought. */
function Search({ value, onChange, fresh, onFresh }: { value: string; onChange: (v: string) => void; fresh?: boolean; onFresh?: (v: boolean) => void }) {
  const box = (
    <label className="srch">
      <Ic n="search" s={16} />
      <input type="search" value={value} placeholder={tr('নাম দিয়ে খুঁজুন')} aria-label={tr('নাম দিয়ে খুঁজুন')} onChange={(e) => onChange(e.target.value)} />
    </label>
  )
  if (!onFresh) return box
  return (
    <div className="find">
      {box}
      <button type="button" className={`btn sm ${fresh ? 'on' : ''}`} aria-pressed={fresh} onClick={() => onFresh(!fresh)}>{tr('নতুনগুলো')}</button>
    </div>
  )
}

function Groups({ list, q, row, fresh, children }: { fresh?: boolean; list: Thing[]; q: string; row?: boolean; children: (t: Thing) => ReactNode }) {
  const groups = useMemo(() => {
    const w = q.trim().toLowerCase()
    const m = new Map<string, Thing[]>()
    for (const t of list) if ((!fresh || t.isNew) && (!w || `${t.name} ${t.hint ?? ''} ${t.group} ${tr(t.name)} ${tr(t.group)}`.toLowerCase().includes(w))) m.set(t.group, [...(m.get(t.group) ?? []), t])
    return [...m]
  }, [list, q, fresh])
  if (!groups.length) return <p className="hint">{tr('এই নামে কিছু নেই। অন্য শব্দে খুঁজুন।')}</p>
  return (
    <>
      {groups.map(([name, items]) => (
        <section key={name}>
          <h3>{tr(name)}</h3>
          <div className={row ? 'rows' : 'cards'}>{items.map(children)}</div>
        </section>
      ))}
    </>
  )
}

function TransAll({ s }: { s: Studio }) {
  const last = useStudio(s, (x) => x.project.clips.find((c) => c.trans !== 'none' && c.start > 0.05 && !isAudioType(c.type))?.trans)
  if (!last) return null
  return (
    <div className="two">
      <button type="button" className="btn sm" onClick={() => transAll(s, last)} data-testid="trans-all">{tr('“{0}” সব জোড়ায়', tr(TRANS.find((t) => t.id === last)?.name ?? ''))}</button>
      <button type="button" className="btn sm" onClick={() => transAll(s, 'none')}>{tr('সব সরান')}</button>
    </div>
  )
}

function LookCard({ t, s, onAdded }: { t: (typeof TEMPLATES)[number]; s: Studio; onAdded: () => void }) {
  const canvas = useStudio(s, (x) => x.project.canvas)
  return (
    <Slot id={`look-${t.id}`} name={tr(t.name)}>
      <button
        type="button"
        className="card"
        title={tr(t.hint ?? '')}
        data-testid={`look-${t.id}`}
        onClick={() => {
          remember(`look-${t.id}`)
          applyTemplate(s, t)
          onAdded()
        }}
      >
        <Thumb look={t} kit={s.shared.kit} canvas={canvas} />
        {t.isNew && <i className="new">{tr('নতুন')}</i>}
        <span>{tr(t.name)}</span>
        <small>{tr(t.hint ?? '')}</small>
      </button>
    </Slot>
  )
}

function Looks({ s, onAdded }: { s: Studio; onAdded: () => void }) {
  return (
    <>
      <p className="hint">{tr('এক চাপে ফ্রেম, লোগো, মিউজিক ও নাম-পরিচয় বসে। আরেকটি বাছলে আগেরটির জায়গা নেয়, আপনার শিরোনাম ও ভিডিও ঠিক থাকে।')}</p>
      {[...new Set(TEMPLATES.map((t) => t.group))].map((g) => (
        <section key={g}>
          <h3>{tr(g)}</h3>
          <div className="cards">
            {TEMPLATES.filter((t) => t.group === g).map((t) => (
              <LookCard key={t.id} t={t} s={s} onAdded={onAdded} />
            ))}
          </div>
        </section>
      ))}
    </>
  )
}

function SubsTab({ s, onAdded }: { s: Studio; onAdded: () => void }) {
  const now = useStudio(s, (x) => x.project.clips.find((c) => c.type === 'subs'))
  const [text, setText] = useState('')
  const pick = useRef<HTMLInputElement>(null)
  const put = (raw: string) => {
    const timed = looksTimed(raw)
    const end = projectEnd(s.p)
    const items = timed ? parseTimed(raw) : spreadPlain(raw, 0, end)
    if (!addSubs(s, items)) {
      s.notify({ text: timed ? tr('ফাইলে পড়ার মতো কোনো লাইন পাওয়া যায়নি।') : end ? tr('আগে কথাগুলো লিখুন বা পেস্ট করুন।') : tr('আগে টাইমলাইনে ভিডিও দিন।') })
      return
    }
    setText('')
    s.player.seek(items[0].at + 0.1)
    onAdded()
  }
  return (
    <>
      <p className="hint">{tr('SRT বা VTT ফাইল দিলে সময়সহ বসে। সাধারণ লেখা পেস্ট করলে পুরো ভিডিও জুড়ে ভাগ হয়ে যায়, পরে সময় আগে-পিছে করা যায়।')}</p>
      <button type="button" className="btn full" onClick={() => pick.current?.click()}>
        <Ic n="folder" s={16} />{' '}{tr('SRT / VTT ফাইল দিন')}</button>
      <input
        ref={pick}
        type="file"
        hidden
        accept=".srt,.vtt,.txt,text/plain"
        data-testid="srt-input"
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (f) void f.text().then(put)
        }}
      />
      <div className="f">
        <label className="f-top" htmlFor="subs-text">{tr('অথবা এখানে লিখুন, প্রতি লাইনে একটি করে')}</label>
        <textarea id="subs-text" rows={8} value={text} onChange={(e) => setText(e.target.value)} placeholder={tr('বন্যায় ঘর ভেসে গেছে।\nতিন দিন ধরে স্কুলে আছি।')} />
      </div>
      <button type="button" className="btn pri full" disabled={!text.trim()} onClick={() => put(text)} data-testid="subs-put">{tr('ভিডিওতে বসান')}</button>
      {now && (
        <div className="two">
          <button type="button" className="btn sm" onClick={() => s.select([now.id])}>{tr('লাইনগুলো দেখুন ও বদলান')}</button>
          <button type="button" className="btn sm" onClick={() => downloadBlob(new Blob([toSrt(now.subs!.items.map((x) => ({ ...x, at: x.at + now.start, end: x.end + now.start })))], { type: 'text/plain' }), `${s.p.name}.srt`)}>
            <Ic n="download" s={14} />{' '}{tr('SRT নামান')}</button>
        </div>
      )}
      <section>
        <p className="hint">{now ? tr('যা বদলাবেন, সব লাইনে একসাথে বসবে।') : tr('আগে থেকেই বেছে রাখা যায়। সাবটাইটেল দিলে এই সাজেই বসবে, পরের ভিডিওতেও মনে থাকবে।')}</p>
        <SubSettings s={s} only="size" />
      </section>
      <SubDesigns s={s} />
      <section>
        <h3>{tr('জায়গা, চলন ও রং')}</h3>
        <SubSettings s={s} only="rest" />
      </section>
    </>
  )
}

// ---- the project's own files ----

function MediaPane({ s, onAdded, onGallery }: { s: Studio; onAdded: () => void; onGallery: () => void }) {
  const media = useStudio(s, (x) => x.project.media)
  const clips = useStudio(s, (x) => x.project.clips)
  const missing = useStudio(s, (x) => x.missing)
  const strips = useStudio(s, (x) => x.strips)
  const hd = useStudio(s, (x) => x.hdReady)
  const pick = useRef<HTMLInputElement>(null)
  const [cards, setCards] = useState(false)
  const used = new Set(clips.flatMap(filesOf))
  return (
    <>
      <button type="button" className="btn pri full" onClick={() => pick.current?.click()} data-testid="add-files">
        <Ic n="plus" s={16} />{' '}{tr('ভিডিও, ছবি বা শব্দ যোগ করুন')}</button>
      <input
        ref={pick}
        type="file"
        hidden
        multiple
        accept={ACCEPT}
        data-testid="file-input"
        onChange={(e) => {
          const f = [...(e.target.files ?? [])]
          e.target.value = ''
          void s.importFiles(f)
        }}
      />
      <button type="button" className="btn full" onClick={onGallery} data-testid="open-gallery">
        <Ic n="gallery" s={16} />{' '}{tr('পাবলিশারের গ্যালারি থেকে নিন')}</button>
      <button type="button" className="btn full" onClick={() => setCards(true)} data-testid="open-cards">
        <Ic n="layers" s={16} />{' '}{tr('ক্যারোসেল ও ফটোকার্ড থেকে নিন')}</button>
      {cards && <Cards s={s} onClose={() => setCards(false)} onAdded={onAdded} />}
      {hd.length > 0 && (
        <div className="note good">
          <p>{tr('{0} বদলালে আপনার কাটা-জোড়া ঠিক থাকবে।', hd.length > 1 ? tr('{0}টি ভিডিওর HD এসে গেছে।', bn(hd.length)) : tr('ভিডিওর HD এসে গেছে।'))}</p>
          <button type="button" className="btn" onClick={() => hd.forEach((h) => void s.fetchAgain(h.item, h.id, true))}>{tr('HD দিয়ে বদলান')}</button>
        </div>
      )}
      {!media.length && (
        <div className="empty">
          <Ic n="media" s={30} />
          <p>{tr('ফাইল টেনে এনে এখানে, ভিডিওর ওপর বা টাইমলাইনে ছাড়ুন।')}</p>
          <p className="hint">{tr('ফাইল আপনার কম্পিউটারেই থাকে, সার্ভারে যায় না।')}</p>
        </div>
      )}
      <div className="cards">
        {media.map((m) => {
          const lost = missing.has(m.id)
          const strip = strips[m.id]
          return (
            <div key={m.id} className={`card file ${lost ? 'lost' : ''}`} draggable={!lost} onDragStart={(e) => startCarry(e, { media: m })} onDragEnd={endCarry} data-testid="media-card">
              <button
                type="button"
                className="pic"
                disabled={lost}
                title={tr('{0}\nচাপলে টাইমলাইনে যোগ হবে', m.name)}
                style={strip ? { backgroundImage: `url(${strip.url})`, backgroundSize: m.kind === 'image' ? 'contain' : 'auto 100%' } : undefined}
                onClick={() => {
                  const had = new Set(s.p.clips.map((c) => c.id))
                  s.addMedia(m)
                  if (m.kind === 'audio') offerFit(s, had)
                  onAdded()
                }}
              >
                {(m.kind === 'audio' || (!strip && !lost)) && <Ic n={m.kind === 'audio' ? 'music' : 'media'} s={24} />}
                {lost && (
                  <b className="lost-tag">
                    <Ic n="warn" s={13} />{' '}{tr('পাওয়া যায়নি')}</b>
                )}
                {m.duration > 0 && <i>{clock(m.duration)}</i>}
                {used.has(m.id) && (
                  <em title={tr('টাইমলাইনে আছে')}>
                    <Ic n="check" s={12} />
                  </em>
                )}
              </button>
              <span title={m.name}>{m.name}</span>
              <div className="file-act">
                <small>{fileSize(m.size)}</small>
                {lost ? (
                  <RelinkButton s={s} m={m} />
                ) : (
                  <>
                    {m.kind !== 'audio' && <IBtn n="layers" s={15} label={tr('মূল ছবির ওপরে ছোট করে বসান')} onClick={() => s.addMedia(m, 'over')} />}
                    {!used.has(m.id) && <IBtn n="x" s={15} label={tr('তালিকা থেকে সরান (ফোল্ডারের ফাইল থেকে যাবে)')} onClick={() => s.removeMedia(m.id)} />}
                  </>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </>
  )
}

export function RelinkButton({ s, m }: { s: Studio; m: MediaItem }) {
  const ref = useRef<HTMLInputElement>(null)
  return (
    <>
      <button type="button" className="btn sm" onClick={() => ref.current?.click()}>{tr('ফাইল দেখিয়ে দিন')}</button>
      <input
        ref={ref}
        type="file"
        hidden
        data-testid="relink-input"
        accept={`${m.kind}/*,.mkv,.mov`}
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (f) void s.relink(m.id, f)
        }}
      />
    </>
  )
}

// ---- music, effects, your own voice ----

let ac: AudioContext | null = null
let playing: { key: string; stop: () => void } | null = null

function SoundPane({ s, onAdded }: { s: Studio; onAdded: () => void }) {
  const { favs } = useShelf()
  const [q, setQ] = useState('')
  const [fresh, setFresh] = useState(false)
  const [kind, setKind] = useState<'music' | 'sfx'>('music')
  const [on, setOn] = useState('')
  const run = useRef(0)
  const halt = () => {
    run.current++
    playing?.stop()
    playing = null
    setOn('')
  }
  useEffect(() => halt, [])
  const hear = async (t: Thing) => {
    const was = on
    halt()
    if (was === t.key) return
    s.player.pause()
    const me = run.current
    setOn(t.key)
    ac ??= new AudioContext({ sampleRate: SAMPLE_RATE })
    await ac.resume()
    const c = t.make(5, s.p)
    if (c.sfx) {
      await playSfx(ac, c.sfx as SfxKind, 0.8)
      setTimeout(() => me === run.current && setOn(''), c.dur * 1000)
      return
    }
    const buf = await musicBuffer(c.music!)
    if (me !== run.current) return
    const src = ac.createBufferSource()
    src.buffer = buf
    src.loop = true
    const g = ac.createGain()
    g.gain.value = 0.7
    src.connect(g).connect(ac.destination)
    src.start()
    playing = { key: t.key, stop: () => src.stop() }
  }
  return (
    <>
      <Recorder s={s} />
      <div className="seg">
        {(['music', 'sfx'] as const).map((k) => (
          <button key={k} type="button" aria-pressed={kind === k} className={kind === k ? 'on' : ''} onClick={() => setKind(k)}>
            {k === 'music' ? tr('মিউজিক') : tr('ইফেক্ট')}
          </button>
        ))}
      </div>
      <Search value={q} onChange={setQ} fresh={fresh} onFresh={setFresh} />
      <Groups list={kind === 'music' ? MUSIC_THINGS : SFX_THINGS} q={q} fresh={fresh} row>
        {(t) => (
          <div key={t.key} className={`row ${on === t.key ? 'on' : ''}`} draggable onDragStart={(e) => startCarry(e, { thing: t })} onDragEnd={endCarry}>
            <IBtn n={on === t.key ? 'pause' : 'play'} fill label={tr('{0} শুনুন', tr(t.name))} s={15} onClick={() => void hear(t)} />
            <div>
              <b>
                {tr(t.name)}
                {t.isNew && <i className="new">{tr('নতুন')}</i>}
              </b>
              <small>{tr(t.hint ?? '')}</small>
            </div>
            <Star id={t.key} name={tr(t.name)} on={favs.includes(t.key)} />
            <IBtn
              n="plus"
              label={tr('{0} যোগ করুন', tr(t.name))}
              data-testid={`card-${t.key}`}
              onClick={() => {
                halt()
                remember(t.key)
                placeThing(s, t)
                onAdded()
              }}
            />
          </div>
        )}
      </Groups>
    </>
  )
}

/** Speak over the video: it plays (silently) while you record, and the voice lands where you began. */
function Recorder({ s }: { s: Studio }) {
  const [rec, setRec] = useState<{ stop: () => void; at: number } | null>(null)
  const [sec, setSec] = useState(0)
  useEffect(() => {
    if (!rec) return
    const t0 = performance.now()
    const i = setInterval(() => setSec((performance.now() - t0) / 1000), 200)
    return () => clearInterval(i)
  }, [rec])
  const live = useRef<(() => void) | null>(null)
  useEffect(() => () => live.current?.(), [])
  const start = async () => {
    try {
      const mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
      const type = ['audio/mp4', 'audio/webm;codecs=opus'].find((t) => MediaRecorder.isTypeSupported(t))
      const r = new MediaRecorder(mic, { mimeType: type, audioBitsPerSecond: 160_000 })
      const parts: Blob[] = []
      const at = s.player.time
      const vol = s.player.volume
      r.ondataavailable = (e) => parts.push(e.data)
      r.onstop = () => {
        mic.getTracks().forEach((t) => t.stop())
        s.player.pause()
        s.player.setVolume(vol)
        live.current = null
        setRec(null)
        setSec(0)
        const ext = type?.includes('mp4') ? 'm4a' : 'webm'
        const n = s.p.media.filter((m) => m.name.startsWith('ভয়েস')).length + 1
        const f = new File(parts, `ভয়েস ${bn(n)}.${ext}`, { type: `audio/${ext === 'm4a' ? 'mp4' : 'webm'}` })
        if (f.size > 1000) {
          const had = new Set(s.p.clips.map((c) => c.id))
          void s.importFiles([f], { track: null, start: at }).then(() => offerFit(s, had))
        }
      }
      s.player.setVolume(0)
      r.start()
      live.current = () => r.state !== 'inactive' && r.stop()
      setRec({ stop: live.current, at })
      if (s.p.clips.some((c) => clipEnd(c) > at + 0.1)) void s.player.play()
    } catch {
      s.notify({ text: tr('মাইক চালু করা যায়নি। ব্রাউজারের ঠিকানার পাশে মাইকের অনুমতি দিন।'), bad: true })
    }
  }
  return (
    <button type="button" className={`btn full ${rec ? 'rec' : ''}`} onClick={() => (rec ? rec.stop() : void start())}>
      <Ic n={rec ? 'stop' : 'mic'} s={16} /> {rec ? tr('রেকর্ড থামান ({0})', clock(sec)) : tr('নিজের কণ্ঠ রেকর্ড করুন')}
    </button>
  )
}
