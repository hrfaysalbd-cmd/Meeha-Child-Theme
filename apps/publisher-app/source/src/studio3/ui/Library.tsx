/** r66 — the library on the left: the project's files and every ready-made thing, to drag or to add with "+". */
import { useEffect, useMemo, useRef, useState, type DragEvent, type ReactNode } from 'react'
import { playSfx, SAMPLE_RATE } from '../../lib/videoEdit/audio'
import type { SfxKind } from '../../lib/videoEdit/draw'
import { musicBuffer } from '../../lib/videoEdit/music'
import type { TransitionId } from '../../lib/videoEdit/config'
import { ACCEPT } from '../media'
import { clipEnd, onTrack, projectEnd, type Clip, type MediaItem } from '../model'
import { useStudio, type Studio } from '../store'
import { clock, fileSize, IBtn, Ic, bn } from './bits'
import { Thumb } from './Thumb'
import { BRAND_THINGS, CARRY, carry, FRAME_THINGS, GRAPHIC_THINGS, INFO_THINGS, LOWER_THINGS, MUSIC_THINGS, SCENE_THINGS, SFX_THINGS, SHAPE_THINGS, TEXTS, TRANS, type Carried, type Thing } from './things'

export type LibTab = 'media' | 'text' | 'graphics' | 'frames' | 'scenes' | 'shapes' | 'sound' | 'trans'
export const LIB_TABS: { id: LibTab; name: string; icon: string }[] = [
  { id: 'media', name: 'মিডিয়া', icon: 'media' },
  { id: 'text', name: 'লেখা', icon: 'text' },
  { id: 'graphics', name: 'গ্রাফিক্স', icon: 'chart' },
  { id: 'frames', name: 'ফ্রেম', icon: 'frame' },
  { id: 'scenes', name: 'দৃশ্য', icon: 'scene' },
  { id: 'shapes', name: 'শেপ', icon: 'shape' },
  { id: 'sound', name: 'শব্দ', icon: 'music' },
  { id: 'trans', name: 'ট্রানজিশন', icon: 'trans' },
]
const LISTS: Partial<Record<LibTab, Thing[]>> = {
  text: TEXTS,
  graphics: [...INFO_THINGS, ...GRAPHIC_THINGS],
  frames: [...FRAME_THINGS, ...LOWER_THINGS, ...BRAND_THINGS],
  scenes: SCENE_THINGS,
  shapes: SHAPE_THINGS,
}

/** Puts a library thing on the timeline (dropped on a row, or at the playhead). */
export function placeThing(s: Studio, t: Thing, where?: { track: string | null; start: number }) {
  const long = projectEnd(s.p)
  const clip = t.make(long, s.p)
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
export function placeTrans(s: Studio, id: TransitionId, clip?: Clip) {
  const p = s.p
  const main = p.tracks.find((t) => t.magnet)
  const cuts = main ? onTrack(p, main.id).slice(1) : []
  const c = clip ?? p.clips.find((x) => s.state.sel.includes(x.id) && x.start > 0.05 && !['audio', 'music', 'sfx'].includes(x.type)) ?? [...cuts].sort((a, b) => Math.abs(a.start - s.player.time) - Math.abs(b.start - s.player.time))[0]
  if (!c || c.start < 0.05) {
    s.notify({ text: 'ট্রানজিশন দুই ক্লিপের মাঝে বসে। আগে ভিডিও কাটুন বা আরেকটি ক্লিপ দিন।' })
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

export function Library({ s, tab, onAdded }: { s: Studio; tab: LibTab; onAdded: () => void }) {
  const [q, setQ] = useState('')
  useEffect(() => setQ(''), [tab])
  const canvas = useStudio(s, (x) => x.project.canvas)
  const list = LISTS[tab]
  return (
    <div className="lib" data-testid={`lib-${tab}`}>
      {tab === 'media' && <MediaPane s={s} onAdded={onAdded} />}
      {tab === 'sound' && <SoundPane s={s} onAdded={onAdded} />}
      {tab === 'trans' && (
        <>
          <p className="hint">দুই ক্লিপের মাঝে বসে। টাইমলাইনের কোনো ক্লিপের ওপর টেনে ছাড়ুন, অথবা এখানে চাপুন।</p>
          <div className="cards">
            {TRANS.map((t) => (
              <button
                key={t.id}
                type="button"
                className="card"
                draggable
                onDragStart={(e) => startCarry(e, { trans: t.id })}
                onDragEnd={endCarry}
                title={t.hint}
                data-testid={`card-trans-${t.id}`}
                onClick={() => {
                  placeTrans(s, t.id)
                  onAdded()
                }}
              >
                <Thumb trans={t.id} kit={s.shared.kit} canvas={canvas === '16:9' ? canvas : '1:1'} />
                <span>{t.name}</span>
              </button>
            ))}
          </div>
        </>
      )}
      {list && (
        <>
          {list.length > 14 && <Search value={q} onChange={setQ} />}
          <Groups list={list} q={q}>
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

function Card({ t, s, onAdded, children }: { t: Thing; s: Studio; onAdded: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      className="card"
      draggable
      title={t.hint ?? t.name}
      data-testid={`card-${t.key}`}
      onDragStart={(e) => startCarry(e, { thing: t })}
      onDragEnd={endCarry}
      onClick={() => {
        placeThing(s, t)
        onAdded()
      }}
    >
      {children}
      <span>{t.name}</span>
    </button>
  )
}

function Search({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <label className="srch">
      <Ic n="search" s={16} />
      <input type="search" value={value} placeholder="নাম দিয়ে খুঁজুন" aria-label="নাম দিয়ে খুঁজুন" onChange={(e) => onChange(e.target.value)} />
    </label>
  )
}

function Groups({ list, q, row, children }: { list: Thing[]; q: string; row?: boolean; children: (t: Thing) => ReactNode }) {
  const groups = useMemo(() => {
    const w = q.trim().toLowerCase()
    const m = new Map<string, Thing[]>()
    for (const t of list) if (!w || `${t.name} ${t.hint ?? ''} ${t.group}`.toLowerCase().includes(w)) m.set(t.group, [...(m.get(t.group) ?? []), t])
    return [...m]
  }, [list, q])
  if (!groups.length) return <p className="hint">এই নামে কিছু নেই। অন্য শব্দে খুঁজুন।</p>
  return (
    <>
      {groups.map(([name, items]) => (
        <section key={name}>
          <h3>{name}</h3>
          <div className={row ? 'rows' : 'cards'}>{items.map(children)}</div>
        </section>
      ))}
    </>
  )
}

// ---- the project's own files ----

function MediaPane({ s, onAdded }: { s: Studio; onAdded: () => void }) {
  const media = useStudio(s, (x) => x.project.media)
  const clips = useStudio(s, (x) => x.project.clips)
  const missing = useStudio(s, (x) => x.missing)
  const strips = useStudio(s, (x) => x.strips)
  const hd = useStudio(s, (x) => x.hdReady)
  const pick = useRef<HTMLInputElement>(null)
  const used = new Set(clips.map((c) => c.media))
  return (
    <>
      <button type="button" className="btn pri full" onClick={() => pick.current?.click()} data-testid="add-files">
        <Ic n="plus" s={16} /> ভিডিও, ছবি বা শব্দ যোগ করুন
      </button>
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
      {hd.length > 0 && (
        <div className="note good">
          <p>{hd.length > 1 ? `${bn(hd.length)}টি ভিডিওর HD এসে গেছে।` : 'ভিডিওর HD এসে গেছে।'} বদলালে আপনার কাটা-জোড়া ঠিক থাকবে।</p>
          <button type="button" className="btn" onClick={() => hd.forEach((h) => void s.fetchAgain(h.item, h.id, true))}>
            HD দিয়ে বদলান
          </button>
        </div>
      )}
      {!media.length && (
        <div className="empty">
          <Ic n="media" s={30} />
          <p>ফাইল টেনে এনে এখানে, ভিডিওর ওপর বা টাইমলাইনে ছাড়ুন।</p>
          <p className="hint">ফাইল আপনার কম্পিউটারেই থাকে, সার্ভারে যায় না।</p>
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
                title={`${m.name}\nচাপলে টাইমলাইনে যোগ হবে`}
                style={strip ? { backgroundImage: `url(${strip.url})`, backgroundSize: m.kind === 'image' ? 'contain' : 'auto 100%' } : undefined}
                onClick={() => {
                  s.addMedia(m)
                  onAdded()
                }}
              >
                {(m.kind === 'audio' || (!strip && !lost)) && <Ic n={m.kind === 'audio' ? 'music' : 'media'} s={24} />}
                {lost && (
                  <b className="lost-tag">
                    <Ic n="warn" s={13} /> পাওয়া যায়নি
                  </b>
                )}
                {m.duration > 0 && <i>{clock(m.duration)}</i>}
                {used.has(m.id) && (
                  <em title="টাইমলাইনে আছে">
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
                    {m.kind !== 'audio' && <IBtn n="layers" s={15} label="মূল ছবির ওপরে ছোট করে বসান" onClick={() => s.addMedia(m, 'over')} />}
                    {!used.has(m.id) && <IBtn n="x" s={15} label="তালিকা থেকে সরান (ফোল্ডারের ফাইল থেকে যাবে)" onClick={() => s.removeMedia(m.id)} />}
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
      <button type="button" className="btn sm" onClick={() => ref.current?.click()}>
        ফাইল দেখিয়ে দিন
      </button>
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
  const [q, setQ] = useState('')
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
            {k === 'music' ? 'মিউজিক' : 'ইফেক্ট'}
          </button>
        ))}
      </div>
      <Search value={q} onChange={setQ} />
      <Groups list={kind === 'music' ? MUSIC_THINGS : SFX_THINGS} q={q} row>
        {(t) => (
          <div key={t.key} className={`row ${on === t.key ? 'on' : ''}`} draggable onDragStart={(e) => startCarry(e, { thing: t })} onDragEnd={endCarry}>
            <IBtn n={on === t.key ? 'pause' : 'play'} fill label={`${t.name} শুনুন`} s={15} onClick={() => void hear(t)} />
            <div>
              <b>{t.name}</b>
              <small>{t.hint}</small>
            </div>
            <IBtn
              n="plus"
              label={`${t.name} যোগ করুন`}
              data-testid={`card-${t.key}`}
              onClick={() => {
                halt()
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
        if (f.size > 1000) void s.importFiles([f], { track: null, start: at })
      }
      s.player.setVolume(0)
      r.start()
      live.current = () => r.state !== 'inactive' && r.stop()
      setRec({ stop: live.current, at })
      if (s.p.clips.some((c) => clipEnd(c) > at + 0.1)) void s.player.play()
    } catch {
      s.notify({ text: 'মাইক চালু করা যায়নি। ব্রাউজারের ঠিকানার পাশে মাইকের অনুমতি দিন।', bad: true })
    }
  }
  return (
    <button type="button" className={`btn full ${rec ? 'rec' : ''}`} onClick={() => (rec ? rec.stop() : void start())}>
      <Ic n={rec ? 'stop' : 'mic'} s={16} /> {rec ? `রেকর্ড থামান (${clock(sec)})` : 'নিজের কণ্ঠ রেকর্ড করুন'}
    </button>
  )
}
