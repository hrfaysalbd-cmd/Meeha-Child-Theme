/** r66 — the studio's first screen: choose the folder, then a project. */
import { useCallback, useEffect, useState } from 'react'
import { StudioProjectsApi, type StudioBackup } from '../../lib/api'
import { CANVASES, newProject, normalizeProject, type CanvasId } from '../model'
import { allowFolder, browserFolder, canUseBrowserStore, canUseFolder, createProject, deleteProject, listProjects, pickFolder, rememberedFolder, type Dir, type ProjectInfo, type StoreMode } from '../storage'
import { clock, IBtn, Ic, Modal } from './bits'

const ago = (t: number) => {
  const m = (Date.now() - t) / 60000
  const f = new Intl.RelativeTimeFormat('bn', { numeric: 'auto' })
  return m < 1 ? 'এইমাত্র' : m < 60 ? f.format(-Math.round(m), 'minute') : m < 1440 ? f.format(-Math.round(m / 60), 'hour') : m < 43200 ? f.format(-Math.round(m / 1440), 'day') : new Date(t).toLocaleDateString('bn-BD')
}

/** Settles the folder first; `children` get it once it may be used. */
export function FolderGate({ children }: { children: (root: Dir, mode: StoreMode, change: () => void) => React.ReactNode }) {
  const [state, setState] = useState<{ kind: 'look' } | { kind: 'ask'; dir: Dir | null } | { kind: 'ok'; dir: Dir; mode: StoreMode } | { kind: 'no' }>({ kind: 'look' })
  const [error, setError] = useState('')
  useEffect(() => {
    let on = true
    void (async () => {
      if (canUseFolder()) {
        const r = await rememberedFolder()
        if (on) setState(r?.ready ? { kind: 'ok', dir: r.dir, mode: 'folder' } : { kind: 'ask', dir: r?.dir ?? null })
      } else if (canUseBrowserStore()) {
        const dir = await browserFolder().catch(() => null)
        if (on) setState(dir ? { kind: 'ok', dir, mode: 'browser' } : { kind: 'no' })
      } else setState({ kind: 'no' })
    })()
    return () => {
      on = false
    }
  }, [])
  const choose = useCallback(async () => {
    setError('')
    try {
      const dir = await pickFolder()
      if (dir) setState({ kind: 'ok', dir, mode: 'folder' })
    } catch {
      setError('এই ফোল্ডারটি নেওয়া গেল না। “ভিডিও” বা “ডকুমেন্টস”-এর ভেতরে নতুন একটি ফোল্ডার বানিয়ে সেটি বেছে নিন।')
    }
  }, [])
  const allow = async (dir: Dir) => {
    setError('')
    try {
      // the folder may have been deleted or moved since
      if (await allowFolder(dir)) {
        await listProjects(dir)
        setState({ kind: 'ok', dir, mode: 'folder' })
      } else setError('অনুমতি না দিলে প্রজেক্ট খোলা যাবে না।')
    } catch {
      setError('আগের ফোল্ডারটি পাওয়া যাচ্ছে না। অন্য ফোল্ডার বেছে নিন।')
      setState({ kind: 'ask', dir: null })
    }
  }
  if (state.kind === 'look') return <Wait text="স্টুডিও খুলছে" />
  if (state.kind === 'ok') return <>{children(state.dir, state.mode, () => void choose())}</>
  return (
    <div className="gate">
      <div className="gate-in">
        {state.kind === 'no' ? (
          <>
            <h1>এই ব্রাউজারে স্টুডিও চলবে না</h1>
            <p>কম্পিউটারে Google Chrome বা Microsoft Edge দিয়ে খুলুন।</p>
          </>
        ) : state.dir ? (
          <>
            <h1>আপনার ফোল্ডারটি খুলতে দিন</h1>
            <p>
              আগের বার বেছেছিলেন <b>“{state.dir.name}”</b>। ব্রাউজার নিরাপত্তার জন্য প্রতিবার অনুমতি চায়। পরের বাক্সে “Allow” চাপুন, “every visit” থাকলে সেটি চাপলে বারবার চাইবে না।
            </p>
            <button type="button" className="btn pri big" onClick={() => void allow(state.dir!)} data-testid="allow-folder">
              <Ic n="folder" s={18} /> ফোল্ডার খুলুন
            </button>
            <button type="button" className="btn" onClick={() => void choose()}>
              অন্য ফোল্ডার বাছুন
            </button>
          </>
        ) : (
          <>
            <h1>কোথায় কাজ রাখবেন?</h1>
            <p>কম্পিউটারে একটি ফোল্ডার বেছে নিন। ভিডিও, ছবি আর তৈরি ভিডিও সব ওই ফোল্ডারে থাকবে। কোনো ভিডিও সার্ভারে যাবে না।</p>
            <button type="button" className="btn pri big" onClick={() => void choose()} data-testid="pick-folder">
              <Ic n="folder" s={18} /> ফোল্ডার বেছে নিন
            </button>
            <p className="hint">যে ড্রাইভে জায়গা বেশি সেখানে নতুন ফোল্ডার বানালে ভালো। এক মিনিটের HD ভিডিওতে ১০০ থেকে ২০০ এমবি লাগতে পারে।</p>
          </>
        )}
        {error && (
          <p className="err" role="alert">
            {error}
          </p>
        )}
      </div>
    </div>
  )
}

export function Wait({ text, ratio, onCancel }: { text: string; ratio?: number; onCancel?: () => void }) {
  return (
    <div className="gate" role="status">
      <div className="gate-in">
        <p>{text}</p>
        <progress max={1} value={ratio} />
        {onCancel && (
          <button type="button" className="btn" onClick={onCancel}>
            থামান
          </button>
        )}
      </div>
    </div>
  )
}

export function Home({ root, mode, onOpen, onChange, light, onLight }: { root: Dir; mode: StoreMode; onOpen: (folder: string) => void; onChange: () => void; light: boolean; onLight: () => void }) {
  const [list, setList] = useState<(ProjectInfo & { url: string | null })[] | null>(null)
  const [cloud, setCloud] = useState<StudioBackup[]>([])
  const [make, setMake] = useState(false)
  const [kill, setKill] = useState<ProjectInfo | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const load = useCallback(async () => {
    try {
      const p = await listProjects(root)
      setList(p.map((x) => ({ ...x, url: x.thumb ? URL.createObjectURL(x.thumb) : null })))
      const c = await StudioProjectsApi.list().catch(() => null)
      setCloud((c?.items ?? []).filter((b) => !p.some((x) => x.id === b.pid)))
    } catch {
      setList([])
      setError('ফোল্ডারটি পড়া যাচ্ছে না। অন্য ফোল্ডার বেছে নিন।')
    }
  }, [root])
  useEffect(() => {
    document.title = 'ভিডিও স্টুডিও'
    void load()
  }, [load])

  const create = async (name: string, canvas: CanvasId) => {
    setBusy(true)
    try {
      onOpen((await createProject(root, newProject(name, canvas))).folder)
    } catch {
      setError('প্রজেক্ট বানানো গেল না। ফোল্ডারে জায়গা ও অনুমতি আছে কি না দেখুন।')
      setMake(false)
    } finally {
      setBusy(false)
    }
  }
  const restore = async (b: StudioBackup) => {
    setBusy(true)
    try {
      const p = normalizeProject((await StudioProjectsApi.get(b.pid)).data)
      if (!p) throw new Error()
      onOpen((await createProject(root, p)).folder)
    } catch {
      setError('ব্যাকআপটি আনা গেল না। ইন্টারনেট দেখে আবার চেষ্টা করুন।')
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="home">
      <header className="home-top">
        <h1>ভিডিও স্টুডিও</h1>
        <span className="grow" />
        <IBtn n={light ? 'moon' : 'sun'} label={light ? 'গাঢ় পর্দা' : 'হালকা পর্দা'} onClick={onLight} />
        <a className="btn" href="/app/videos">
          ভিডিও নিউজ
        </a>
      </header>
      {mode === 'browser' ? (
        <div className="note">
          <p>
            <b>এই ব্রাউজারে কম্পিউটারের ফোল্ডার খোলা যায় না।</b> কাজ চলবে, তবে ফাইল থাকবে ব্রাউজারের ভেতরে; ব্রাউজারের ডেটা মুছলে সব হারাবে। বড় কাজের জন্য কম্পিউটারে Chrome বা Edge ব্যবহার করুন।
          </p>
        </div>
      ) : (
        <p className="where">
          <Ic n="folder" s={16} /> {root.name}
          <button type="button" className="lnk" onClick={onChange}>
            ফোল্ডার বদলান
          </button>
        </p>
      )}
      {error && (
        <p className="err" role="alert">
          {error}
        </p>
      )}
      <div className="projects">
        <button type="button" className="new" onClick={() => setMake(true)} data-testid="new-project">
          <Ic n="plus" s={26} />
          নতুন ভিডিও
        </button>
        {list?.map((p) => (
          <article key={p.folder} data-testid="project-card">
            <button type="button" className="cover" onClick={() => onOpen(p.folder)} aria-label={`${p.name} খুলুন`}>
              {p.url ? <img src={p.url} alt="" /> : <Ic n="media" s={28} />}
              <i>{clock(p.seconds)}</i>
            </button>
            <div>
              <b title={p.name}>{p.name}</b>
              <small>
                {ago(p.updated)}, {CANVASES.find((c) => c.id === p.canvas)!.name}
              </small>
            </div>
            <IBtn n="trash" s={16} label={`${p.name} মুছুন`} onClick={() => setKill(p)} />
          </article>
        ))}
      </div>
      {list && !list.length && <p className="hint">এখনও কোনো প্রজেক্ট নেই। প্রতিনিধির ভিডিও এডিট করতে ভিডিও নিউজে গিয়ে “Edit in Studio” চাপুন।</p>}
      {cloud.length > 0 && (
        <section className="cloud">
          <h2>এই ফোল্ডারে নেই, ব্যাকআপ আছে</h2>
          <p className="hint">সার্ভারে শুধু কাটা-জোড়ার হিসাব থাকে, ভিডিও নয়। ফিরিয়ে আনার পর ভিডিও ফাইলগুলো দেখিয়ে দিতে হবে।</p>
          <ul>
            {cloud.map((b) => (
              <li key={b.pid}>
                <Ic n="cloud" s={18} />
                <b>{b.name}</b>
                <small>{ago(Date.parse(b.updated))}</small>
                <button type="button" className="btn sm" disabled={busy} onClick={() => void restore(b)}>
                  ফিরিয়ে আনুন
                </button>
                <IBtn n="x" s={15} label={`${b.name}-এর ব্যাকআপ মুছুন`} onClick={() => void StudioProjectsApi.remove(b.pid).then(() => setCloud((c) => c.filter((x) => x.pid !== b.pid))).catch(() => setError('ব্যাকআপ মোছা গেল না।'))} />
              </li>
            ))}
          </ul>
        </section>
      )}
      {make && <NewDialog busy={busy} onClose={() => setMake(false)} onMake={create} />}
      {kill && (
        <Modal title="প্রজেক্ট মুছবেন?" onClose={() => setKill(null)}>
          <p>
            <b>{kill.name}</b>-এর পুরো ফোল্ডার মুছে যাবে, ভেতরের ভিডিও, ছবি আর তৈরি ভিডিওসহ। এটি আর ফেরানো যাবে না।
          </p>
          <div className="two">
            <button type="button" className="btn" onClick={() => setKill(null)}>
              থাক
            </button>
            <button
              type="button"
              className="btn warn"
              data-testid="delete-project"
              onClick={() => {
                const k = kill
                setKill(null)
                void deleteProject(root, k.folder)
                  .then(() => StudioProjectsApi.remove(k.id).catch(() => undefined))
                  .catch(() => setError('ফোল্ডারটি মোছা গেল না। কোনো ফাইল অন্য অ্যাপে খোলা থাকলে বন্ধ করুন।'))
                  .then(load)
              }}
            >
              সব মুছুন
            </button>
          </div>
        </Modal>
      )}
    </div>
  )
}

function NewDialog({ onClose, onMake, busy }: { onClose: () => void; onMake: (name: string, c: CanvasId) => void; busy: boolean }) {
  const [name, setName] = useState('')
  const [canvas, setCanvas] = useState<CanvasId>('16:9')
  return (
    <Modal title="নতুন ভিডিও" onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          onMake(name || 'নতুন ভিডিও', canvas)
        }}
      >
        <label className="f">
          <span className="f-top">নাম</span>
          <input type="text" autoFocus value={name} maxLength={100} placeholder="যেমন: পদ্মায় ভাঙন" onChange={(e) => setName(e.target.value)} data-testid="new-name" />
        </label>
        <div className="f">
          <div className="f-top">কোন মাপে (পরে বদলানো যাবে)</div>
          <div className="ratios">
            {CANVASES.map((c) => (
              <button key={c.id} type="button" className={canvas === c.id ? 'on' : ''} aria-pressed={canvas === c.id} onClick={() => setCanvas(c.id)} data-testid={`new-${c.id}`}>
                <i style={{ aspectRatio: `${c.w}/${c.h}` }} />
                <b>{c.name}</b>
                <small>{c.hint}</small>
              </button>
            ))}
          </div>
        </div>
        <button type="submit" className="btn pri full big" disabled={busy} data-testid="create">
          শুরু করুন
        </button>
      </form>
    </Modal>
  )
}
