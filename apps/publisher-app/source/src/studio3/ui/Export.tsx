/** r66 — making the finished video, and what comes after: download, upload it yourself, paste the link. */
import { useEffect, useMemo, useRef, useState } from 'react'
import { AdminVideosApi } from '../../lib/api'
import { CANVASES, canvasOf, missingUsed, onCanvas, projectEnd, type CanvasId, type Project } from '../model'
import { estimateBytes, exportCapability, stillAt, type Options } from '../render'
import { useStudio, type Studio } from '../store'
import { bn, clock, fileSize, Ic, Modal, Seg } from './bits'
import { LostList } from './Missing'
import { AutoDownload, Done, stageOf } from './Renders'
import { fixAll, lookCheck, quickCheck, type Issue } from '../check'
import { desk, percent, ratioOf, useDesk } from '../desk'
import { tr } from '../i18n'

const KEY = 'meeha-studio3:export'
const saved = (): Options => {
  try {
    const o = JSON.parse(localStorage.getItem(KEY) || '{}')
    return { short: o.short === 720 ? 720 : 1080, size: ['small', 'balanced', 'high'].includes(o.size) ? o.size : 'balanced' }
  } catch {
    return { short: 1080, size: 'balanced' }
  }
}
export const left = (s: number) => (s > 90 ? tr('{0} মিনিট', bn(Math.round(s / 60))) : tr('{0} সেকেন্ড', bn(Math.max(1, Math.round(s)))))

export function Export({ s, onClose, onNew, onHome, onThumb }: { s: Studio; onClose: () => void; onNew: () => void; onHome: () => void; onThumb: () => void }) {
  const project = useStudio(s, (x) => x.project)
  const missing = useStudio(s, (x) => x.missing)
  const jobs = useDesk()
  // the newest of this project; one that has been looked at makes room for a new start
  const job = [...jobs].reverse().find((j) => j.folder === s.folder)
  const [again, setAgain] = useState(() => !!job?.seen)
  const [o, setO] = useState(saved)
  const [also, setAlso] = useState<CanvasId[]>([])
  const [busy, setBusy] = useState(false)
  const lost = missingUsed(project, missing)
  const cap = exportCapability()
  const total = projectEnd(project)
  const other = jobs.find((j) => j.state === 'run' && j.folder !== s.folder)
  const change = (d: Partial<Options>) => {
    const n = { ...o, ...d }
    setO(n)
    try {
      localStorage.setItem(KEY, JSON.stringify(n))
    } catch {
      // private mode: the choice lasts for this visit
    }
  }
  const close = () => {
    if (job) desk.look(job.id)
    onClose()
  }
  const start = () => {
    setBusy(true)
    void s.render({ ...o, also }).finally(() => {
      setBusy(false)
      setAgain(false)
    })
  }
  const live = job && (job.state === 'run' || job.state === 'wait') ? job : null
  const done = job?.state === 'done' && !again ? job : null
  return (
    <Modal title={done ? tr('ভিডিও তৈরি') : tr('ভিডিও তৈরি করুন')} onClose={close}>
      {live && (
        <div className="exp-run" data-testid="export-running">
          <b>{percent(live)}%</b>
          <progress max={1} value={ratioOf(live)} />
          {live.part && <p>{tr('{0}টি মাপের মধ্যে {1} নম্বর', bn(live.part[1]), bn(live.part[0]))}</p>}
          <p>{stageOf(live)}</p>
          <p className="hint">{tr('ভিডিও পেছনে তৈরি হতে থাকবে। শেষ হলে জানানো হবে, ওপরের বোতামে ডাউনলোড পাবেন। শুধু এই ট্যাব খোলা রাখুন।')}</p>
          <div className="two">
            <button type="button" className="btn pri" onClick={onNew} data-testid="export-new">
              <Ic n="plus" s={16} /> {tr('নতুন ভিডিও')}
            </button>
            <button type="button" className="btn" onClick={onHome}>{tr('অন্য ভিডিও খুলুন')}</button>
          </div>
          <AutoDownload mode={s.mode} />
          <button type="button" className="lnk" onClick={() => (setAgain(true), desk.cancel(live.id))} data-testid="export-stop">{tr('তৈরি থামান')}</button>
        </div>
      )}
      {!live && !done && (
        <>
          {job?.state === 'error' && (
            <div className="note bad" role="alert">
              <p>{job.error}</p>
            </div>
          )}
          {!cap.ok && (
            <div className="note bad">
              <p>{cap.reason}</p>
            </div>
          )}
          {lost.length > 0 ? (
            <>
              <div className="note bad">
                <p>{tr('{0}টি ফাইল পাওয়া যাচ্ছে না। আগে এগুলো দেখিয়ে দিন, নইলে ভিডিওতে ফাঁকা জায়গা থেকে যাবে।', bn(lost.length))}</p>
              </div>
              <LostList s={s} lost={lost} />
            </>
          ) : (
            <>
              <Checks s={s} onShow={close} />
              <Seg
                label={tr('মান')}
                value={String(o.short) as '720' | '1080'}
                options={[
                  { id: '1080', name: tr('ফুল HD (১০৮০)'), hint: tr('ইউটিউব ও ফেসবুকের জন্য') },
                  { id: '720', name: tr('HD (৭২০)'), hint: tr('তাড়াতাড়ি হয়, ফাইল ছোট') },
                ]}
                onChange={(v) => change({ short: v === '720' ? 720 : 1080 })}
              />
              <Seg
                label={tr('ফাইলের আকার')}
                value={o.size}
                options={[
                  { id: 'small', name: tr('ছোট') },
                  { id: 'balanced', name: tr('মাঝারি') },
                  { id: 'high', name: tr('সেরা মান') },
                ]}
                onChange={(size) => change({ size })}
              />
              <Also s={s} on={also} set={setAlso} />
              <p className="hint">{tr('{0} মিনিটের ভিডিও, বড়জোর প্রায় {1}। {2}', clock(total), fileSize([project.canvas, ...also].reduce((n, canvas) => n + estimateBytes({ ...project, canvas }, o), 0)), s.mode === 'folder' ? tr('আপনার কম্পিউটারেই তৈরি হয়ে প্রজেক্টের “renders” ফোল্ডারে থাকবে, সার্ভারে যাবে না।') : tr('এই ডিভাইসেই তৈরি হবে, সার্ভারে যাবে না। শেষে ডাউনলোড করে নেবেন।'))}</p>
              {other && <p className="hint">{tr('“{0}” এখন তৈরি হচ্ছে। এটি তার পরে নিজে শুরু হবে।', other.project.name)}</p>}
              <button type="button" className="btn pri full big" disabled={!total || !cap.ok || busy} onClick={start} data-testid="export-start">{also.length ? tr('{0}টি মাপে ভিডিও তৈরি করুন', bn(also.length + 1)) : tr('ভিডিও তৈরি শুরু করুন')}</button>
            </>
          )}
        </>
      )}
      {done && (
        <>
          <Done j={done} s={s} onCover={() => (close(), onThumb())} />
          <div className="two">
            <button type="button" className="btn" onClick={() => setAgain(true)} data-testid="export-again">{tr('আবার তৈরি করুন')}</button>
            <button type="button" className="btn" onClick={() => (close(), onNew())}>
              <Ic n="plus" s={16} /> {tr('নতুন ভিডিও')}
            </button>
          </div>
        </>
      )}
    </Modal>
  )
}

/** r76 — what would spoil the video, found before it is made. Nothing here stops the start. */
function Checks({ s, onShow }: { s: Studio; onShow: () => void }) {
  const project = useStudio(s, (x) => x.project)
  const peaks = useStudio(s, (x) => x.peaks)
  const [dark, setDark] = useState<Issue[] | null>(null)
  const quick = useMemo(() => quickCheck(s), [s, project, peaks]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const c = new AbortController()
    void lookCheck(s, c.signal).then((x) => !c.signal.aborted && setDark(x), () => !c.signal.aborted && setDark([]))
    return () => c.abort()
  }, [s, project])
  if (!project.clips.length) return null
  const list = [...quick, ...(dark ?? [])].sort((a, b) => 'bad warn tip'.indexOf(a.level) - 'bad warn tip'.indexOf(b.level))
  const can = quick.filter((x) => x.fix).length
  const show = (x: Issue) => {
    if (x.clip) s.select([x.clip])
    if (x.at !== undefined) s.player.seek(x.at)
    onShow()
  }
  return (
    <section className="checks" data-testid="checks" aria-live="polite">
      <div className="checks-top">
        <h3>{tr('রেন্ডারের আগে পরীক্ষা')}</h3>
        {can > 1 && (
          <button type="button" className="btn sm pri" onClick={() => fixAll(s)} data-testid="fix-all">
            <Ic n="wand" s={14} /> {tr('সব ঠিক করে দিন')}
          </button>
        )}
      </div>
      {!list.length && (
        <p className="ok">
          {dark ? <Ic n="check" s={16} /> : null} {dark ? tr('সব ঠিক আছে।') : tr('ছবিগুলো দেখা হচ্ছে…')}
        </p>
      )}
      {list.length > 0 && (
        <ul>
          {list.map((x) => (
            <li key={x.id} className={x.level} data-testid={`issue-${x.id.split('-')[0]}`}>
              <Ic n={x.level === 'tip' ? 'help' : 'warn'} s={15} />
              <span>{x.text}</span>
              {(x.at !== undefined || x.clip) && <button type="button" className="lnk" onClick={() => show(x)}>{tr('দেখান')}</button>}
              {x.fix && <button type="button" className="btn sm" onClick={x.fix.run}>{x.fix.label}</button>}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

export const WebmNote = () => (
  <div className="note">
    <p>{tr('এই ব্রাউজারে MP4 বানানো যায় না, তাই WebM হয়েছে। ইউটিউব WebM নেয়। MP4 লাগলে Chrome বা Edge-এ তৈরি করুন।')}</p>
  </div>
)

/** r70 — the same edit in other shapes in one go, each shown first as it will come out. */
function Also({ s, on, set }: { s: Studio; on: CanvasId[]; set: (l: CanvasId[]) => void }) {
  const project = useStudio(s, (x) => x.project)
  return (
    <div className="f">
      <div className="f-top">{tr('একসাথে আরও মাপে')}</div>
      <div className="chips">
        {CANVASES.filter((c) => c.id !== project.canvas).map((c) => (
          <button key={c.id} type="button" className={`btn sm ${on.includes(c.id) ? 'pri' : ''}`} aria-pressed={on.includes(c.id)} data-testid={`also-${c.id}`} onClick={() => set(on.includes(c.id) ? on.filter((x) => x !== c.id) : [...on, c.id])}>
            {on.includes(c.id) && <Ic n="check" s={13} />} {tr(c.name)}
          </button>
        ))}
      </div>
      {on.length > 0 && (
        <>
          <div className="also">
            {on.map((c) => (
              <AlsoPic key={c} s={s} canvas={c} />
            ))}
          </div>
          <p className="hint">{tr('একটির পর একটি তৈরি হয়, তাই সময় বেশি লাগে। হাতে সরানো লেখা বা লোগো অন্য মাপে ঠিক জায়গায় আছে কি না ছবিতে দেখে নিন।')}</p>
        </>
      )}
    </div>
  )
}
function AlsoPic({ s, canvas }: { s: Studio; canvas: CanvasId }) {
  const box = useRef<HTMLElement>(null)
  useEffect(() => {
    let live = true
    void stillAt(onCanvas(s.p, canvas), s.bank, s.shared.kit, Math.min(s.player.time, Math.max(0, projectEnd(s.p) - 0.1)), 240)
      .then((c) => live && box.current?.querySelector('span')?.replaceChildren(c))
      .catch(() => undefined)
    return () => void (live = false)
  }, [s, canvas])
  return (
    <figure ref={box}>
      <span />
      <figcaption>{tr(canvasOf(canvas).name)}</figcaption>
    </figure>
  )
}

const YT = /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|live\/|embed\/)|youtu\.be\/)([\w-]{11})/

export function AfterUpload({ source: src }: { source: Project['source'] }) {
  const [url, setUrl] = useState('')
  const [state, setState] = useState<'idle' | 'busy' | 'ok' | string>('idle')
  const good = YT.test(url)
  const save = async () => {
    if (!src) return
    setState('busy')
    try {
      await AdminVideosApi.update(src.videoId, { source: 'youtube', video_url: url.trim() })
      setState('ok')
    } catch (e) {
      setState(e instanceof Error ? e.message : tr('সেভ করা যায়নি।'))
    }
  }
  return (
    <div className="after">
      <h3>{tr('এবার আপলোড করে লিংক দিন')}</h3>
      <div className="two">
        <a className="btn" href="https://studio.youtube.com/" target="_blank" rel="noreferrer">{tr('ইউটিউব স্টুডিও')}</a>
        <a className="btn" href="https://business.facebook.com/" target="_blank" rel="noreferrer">{tr('ফেসবুক')}</a>
      </div>
      <label className="f">
        <span className="f-top">{tr('ইউটিউব লিংক')}</span>
        <input type="url" value={url} placeholder="https://youtu.be/…" onChange={(e) => setUrl(e.target.value)} />
      </label>
      {src ? (
        state === 'ok' ? (
          <p className="ok">
            <Ic n="check" s={16} />{' '}{tr('ভিডিও নিউজে লিংক বসেছে।')}{' '}
            <a href={`/app/videos/${src.videoId}`} target="_blank" rel="noreferrer">{tr('খুলে দেখুন')}</a>
          </p>
        ) : (
          <>
            <button type="button" className="btn full" disabled={!good || state === 'busy'} onClick={() => void save()}>{tr('“{0}” খবরে এই লিংক বসান', src.title || tr('ভিডিও নিউজ'))}</button>
            <p className="hint">{tr('সাইটে আগের ভিডিওর জায়গায় ইউটিউবের ভিডিওটি চলবে।')}</p>
            {state !== 'idle' && state !== 'busy' && <p className="err">{state}</p>}
          </>
        )
      ) : (
        <a className={`btn full ${good ? '' : 'dis'}`} aria-disabled={!good} href={good ? `/app/videos/new?yt=${encodeURIComponent(url.trim())}` : undefined} target="_blank" rel="noreferrer">{tr('এই লিংক দিয়ে নতুন ভিডিও নিউজ খুলুন')}</a>
      )}
    </div>
  )
}
