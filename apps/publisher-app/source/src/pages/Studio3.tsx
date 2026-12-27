/**
 * r66 (Hafiz) — ভিডিও স্টুডিও: a full-page editor of its own, opened in a new tab.
 *   /studio            the projects in the user's folder
 *   /studio?cards=ID   slides or a card sent from the carousel or photocard studio (r72)
 *   /studio?video=ID   "Edit in Studio": downloads that video news' files and opens them as a project
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { AdminVideosApi, ApiError, describeError, type Video } from '../lib/api'
import { waitForSet } from '../lib/studioInbox'
import { projectFromCards } from '../studio3/cards'
import { listProjects, type Dir, type ProjectInfo, type StoreMode } from '../studio3/storage'
import { loadShared, projectFromVideo, sourceFiles, Studio, type Shared } from '../studio3/store'
import { applyPreset, loadAutoPreset, type Preset } from '../studio3/presets'
import { Editor } from '../studio3/ui/Editor'
import { FolderGate, Home, Wait } from '../studio3/ui/Home'
import '../studio3/ui/studio.css'
import { tr, useLang } from '../studio3/i18n'

const why = (e: unknown) => (e instanceof ApiError || !(e instanceof Error) || e instanceof TypeError ? describeError(e).message : e.message)
const LIGHT = 'meeha-studio3:light'

export default function Studio3() {
  const [light, setLight] = useState(() => localStorage.getItem(LIGHT) === '1')
  const lang = useLang()
  const flip = () => {
    localStorage.setItem(LIGHT, light ? '0' : '1')
    setLight(!light)
  }
  return (
    <div className={`st3 ${light ? 'light' : ''}`} lang={lang}>
      <FolderGate>{(root, mode, change) => <Room key={root.name} root={root} mode={mode} onChange={change} light={light} onLight={flip} />}</FolderGate>
    </div>
  )
}

/** Changing the language draws the screen again; the open project and its undo steps stay. */
function Room({ root, mode, onChange, light, onLight }: { root: Dir; mode: StoreMode; onChange: () => void; light: boolean; onLight: () => void }) {
  const [q, setQ] = useSearchParams()
  const lang = useLang()
  const video = Number(q.get('video')) || 0
  const cards = q.get('cards') ?? ''
  const [s, setS] = useState<Studio | null>(null)
  const [wait, setWait] = useState<{ text: string; ratio?: number } | null>(null)
  const [error, setError] = useState('')
  const shared = useRef<Promise<Shared> | null>(null)
  const open = useRef<Studio | null>(null)

  const go = useCallback(
    async (folder: string, preset?: Preset) => {
      setError('')
      setWait({ text: tr('প্রজেক্ট খুলছে') })
      try {
        shared.current ??= loadShared()
        const st = await Studio.open(root, folder, mode, await shared.current)
        open.current = st
        setS(st)
        if (preset) void applyPreset(st, preset)
      } catch (e) {
        shared.current = null
        setError(e instanceof Error && !(e instanceof DOMException) ? e.message : tr('প্রজেক্ট খোলা গেল না। ফোল্ডারটি আছে কি না দেখুন।'))
      } finally {
        setWait(null)
      }
    },
    [root, mode],
  )
  useEffect(() => () => void open.current?.close(), [])

  if (wait) return <Wait {...wait} />
  if (s)
    return (
      <Editor
        key={lang}
        s={s}
        light={light}
        onLight={onLight}
        onHome={() => {
          setS(null)
          setWait({ text: tr('সেভ হচ্ছে') })
          open.current = null
          void s.close().then(() => setWait(null))
        }}
      />
    )
  if (video)
    return (
      <FromVideo
        id={video}
        root={root}
        onOpen={(f, made) => {
          setQ({}, { replace: true })
          // r70: a video that has just come in is dressed with the starred preset
          void (made ? loadAutoPreset(root) : Promise.resolve(undefined)).then((x) => go(f, x))
        }}
        onHome={() => setQ({}, { replace: true })}
      />
    )
  if (cards)
    return (
      <FromCards
        id={cards}
        at={Number(q.get('at')) || 0}
        root={root}
        onOpen={(f) => {
          setQ({}, { replace: true })
          void go(f)
        }}
        onHome={() => setQ({}, { replace: true })}
      />
    )
  return (
    <>
      {error && (
        <p className="err top-err" role="alert">
          {error}
        </p>
      )}
      <Home root={root} mode={mode} onOpen={(f, preset) => void go(f, preset)} onChange={onChange} light={light} onLight={onLight} />
    </>
  )
}

/** r72: the slides may still be being drawn in the tab they were sent from. */
function FromCards({ id, at, root, onOpen, onHome }: { id: string; at: number; root: Dir; onOpen: (folder: string) => void; onHome: () => void }) {
  const [text, setText] = useState(tr('ছবিগুলো আসছে'))
  const [error, setError] = useState('')
  const stop = useRef<AbortController | null>(null)
  const done = useRef(onOpen)
  done.current = onOpen
  useEffect(() => {
    const c = new AbortController()
    stop.current = c
    void (async () => {
      try {
        const set = await waitForSet(id, at, setText, c.signal)
        if (c.signal.aborted) return
        if (!set) throw new Error(tr('ছবিগুলো পাওয়া যায়নি। আগের ট্যাবে গিয়ে আবার “ভিডিও স্টুডিওতে নিন” চাপুন।'))
        setText(tr('প্রজেক্ট তৈরি হচ্ছে'))
        const f = await projectFromCards(root, set)
        if (!c.signal.aborted) done.current(f)
      } catch (e) {
        if (!c.signal.aborted) setError(e instanceof DOMException && e.name === 'QuotaExceededError' ? tr('ডিস্কে জায়গা নেই। জায়গা খালি করে আবার চেষ্টা করুন।') : why(e))
      }
    })()
    return () => c.abort()
  }, [id, at, root])
  if (error)
    return (
      <div className="gate">
        <div className="gate-in">
          <h1>{tr('ছবিগুলো আনা গেল না')}</h1>
          <p role="alert">{error}</p>
          <button type="button" className="btn pri" onClick={onHome}>{tr('সব প্রজেক্ট দেখুন')}</button>
        </div>
      </div>
    )
  return <Wait text={text} onCancel={() => { stop.current?.abort(); onHome() }} />
}

/** Downloads the correspondent's files; if this news was opened before, offers that project first. */
function FromVideo({ id, root, onOpen, onHome }: { id: number; root: Dir; onOpen: (folder: string, made: boolean) => void; onHome: () => void }) {
  const [old, setOld] = useState<{ v: Video; p: ProjectInfo } | null>(null)
  const [step, setStep] = useState<{ text: string; ratio?: number }>({ text: tr('ভিডিও নিউজ খোঁজা হচ্ছে') })
  const [error, setError] = useState('')
  const [again, setAgain] = useState(0)
  const stop = useRef<AbortController | null>(null)
  const done = useRef(onOpen)
  done.current = onOpen

  const make = useCallback(
    async (v: Video) => {
      setOld(null)
      const c = new AbortController()
      stop.current = c
      try {
        const f = await projectFromVideo(root, v, (text, ratio) => !c.signal.aborted && setStep({ text: `${text} · ${v.title}`, ratio }), c.signal)
        if (!c.signal.aborted) done.current(f, true)
      } catch (e) {
        if (!c.signal.aborted) setError(e instanceof DOMException && e.name === 'QuotaExceededError' ? tr('ডিস্কে জায়গা নেই। জায়গা খালি করে আবার চেষ্টা করুন।') : why(e))
      }
    },
    [root],
  )
  useEffect(() => {
    let on = true
    setError('')
    void (async () => {
      try {
        const [v, have] = await Promise.all([AdminVideosApi.get(id), listProjects(root)])
        if (!on) return
        if (!sourceFiles(v).length) {
          setError(tr('এই ভিডিও নিউজে কোনো ভিডিও ফাইল নেই, শুধু লিংক আছে। তাই নামানোর কিছু নেই।'))
          return
        }
        const p = have.find((x) => x.sourceVideo === id)
        if (p) setOld({ v, p })
        else void make(v)
      } catch (e) {
        if (on) setError(why(e))
      }
    })()
    return () => {
      on = false
      stop.current?.abort()
    }
  }, [id, root, make, again])

  if (error)
    return (
      <div className="gate">
        <div className="gate-in">
          <h1>{tr('ভিডিওটি আনা গেল না')}</h1>
          <p role="alert">{error}</p>
          <button type="button" className="btn pri" onClick={() => setAgain(again + 1)}>{tr('আবার চেষ্টা করুন')}</button>
          <button type="button" className="btn" onClick={onHome}>{tr('সব প্রজেক্ট দেখুন')}</button>
        </div>
      </div>
    )
  if (old)
    return (
      <div className="gate">
        <div className="gate-in">
          <h1>{tr('এই ভিডিওর কাজ আগেই শুরু হয়েছে')}</h1>
          <p>{tr('“{0}” প্রজেক্টটি আপনার ফোল্ডারে আছে।', old.p.name)}</p>
          <button type="button" className="btn pri big" onClick={() => onOpen(old.p.folder, false)}>{tr('আগের কাজ খুলুন')}</button>
          <button type="button" className="btn" onClick={() => void make(old.v)}>{tr('নতুন করে শুরু করুন')}</button>
        </div>
      </div>
    )
  return <Wait text={step.text} ratio={step.ratio} onCancel={() => { stop.current?.abort(); onHome() }} />
}
