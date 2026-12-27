/** r66 — making the finished video, and what comes after: download, upload it yourself, paste the link. */
import { useEffect, useRef, useState } from 'react'
import { AdminVideosApi } from '../../lib/api'
import { CANVASES, canvasOf, missingUsed, onCanvas, projectEnd, type CanvasId, type Clip } from '../model'
import { estimateBytes, exportCapability, stillAt, type Options } from '../render'
import { useStudio, type Studio } from '../store'
import { bn, clock, fileSize, Ic, Modal, Seg } from './bits'
import { LostList } from './Missing'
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
const left = (s: number) => (s > 90 ? tr('{0} মিনিট', bn(Math.round(s / 60))) : tr('{0} সেকেন্ড', bn(Math.max(1, Math.round(s)))))

/** Sample words a template or a design brought in that nobody has replaced yet. */
const SAMPLE = /এখানে [^"]*লিখুন|নাম লিখুন|পদবি বা পরিচয়|বিজ্ঞাপনদাতার নাম|XXX/
const unfilled = (clips: Clip[]) => clips.filter((c) => SAMPLE.test(JSON.stringify([c.text?.text, c.lower, c.frame?.title, c.ad?.text, c.ad?.sub, c.graphic?.text, c.graphic?.sub])))

export function Export({ s, onClose }: { s: Studio; onClose: () => void }) {
  const project = useStudio(s, (x) => x.project)
  const missing = useStudio(s, (x) => x.missing)
  const render = useStudio(s, (x) => x.render)
  const [o, setO] = useState(saved)
  const [also, setAlso] = useState<CanvasId[]>([])
  const lost = missingUsed(project, missing)
  const cap = exportCapability()
  const blank = unfilled(project.clips)
  const total = projectEnd(project)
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
    if (render.kind === 'done' || render.kind === 'error') s.clearRender()
    onClose()
  }
  return (
    <Modal title={render.kind === 'done' ? tr('ভিডিও তৈরি') : tr('ভিডিও তৈরি করুন')} onClose={close}>
      {render.kind === 'run' && (
        <div className="exp-run" data-testid="export-running">
          <b>{bn(Math.floor((render.p.stage === 'loudness' ? render.p.ratio * 0.08 : render.p.stage === 'render' ? 0.08 + render.p.ratio * 0.9 : render.p.stage === 'finish' ? 0.99 : 0) * 100))}%</b>
          <progress max={1} value={render.p.stage === 'loudness' ? render.p.ratio * 0.08 : render.p.stage === 'render' ? 0.08 + render.p.ratio * 0.9 : render.p.stage === 'finish' ? 0.99 : 0} />
          {render.part && <p>{tr('{0}টি মাপের মধ্যে {1} নম্বর', bn(render.part[1]), bn(render.part[0]))}</p>}
          <p>{render.p.stage === 'prepare' ? tr('ফাইল খোলা হচ্ছে') : render.p.stage === 'loudness' ? tr('শব্দের মাত্রা মাপা হচ্ছে') : render.p.stage === 'finish' ? tr('ফাইল গুছিয়ে রাখা হচ্ছে') : render.p.eta ? tr('আর প্রায় {0} লাগবে', left(render.p.eta)) : tr('ভিডিও তৈরি হচ্ছে')}</p>
          <p className="hint">{tr('এই ট্যাব খোলা রাখুন। অন্য ট্যাবে কাজ করতে পারেন।')}</p>
          <button type="button" className="btn" onClick={() => s.cancelRender()}>{tr('থামান')}</button>
        </div>
      )}
      {(render.kind === 'idle' || render.kind === 'error') && (
        <>
          {render.kind === 'error' && (
            <div className="note bad" role="alert">
              <p>{render.text}</p>
            </div>
          )}
          {!cap.ok && (
            <div className="note bad">
              <p>{cap.reason}</p>
            </div>
          )}
          {blank.length > 0 && (
            <div className="note" data-testid="unfilled">
              <p>{tr('{0} জায়গায় এখনো নমুনা লেখা রয়ে গেছে (যেমন “নাম লিখুন”)। না বদলালে ভিডিওতে এভাবেই আসবে।', bn(blank.length))}</p>
              <button
                type="button"
                className="btn sm"
                onClick={() => {
                  s.select([blank[0].id])
                  s.player.seek(blank[0].start + Math.min(1.5, blank[0].dur / 2))
                  close()
                }}
              >{tr('লেখাটি দেখান')}</button>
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
              <button type="button" className="btn pri full big" disabled={!total || !cap.ok} onClick={() => void s.render({ ...o, also })} data-testid="export-start">{also.length ? tr('{0}টি মাপে ভিডিও তৈরি করুন', bn(also.length + 1)) : tr('ভিডিও তৈরি শুরু করুন')}</button>
            </>
          )}
        </>
      )}
      {render.kind === 'done' && (
        <>
          <video src={render.url} controls playsInline className="exp-vid" data-testid="export-video" />
          <p className="hint">
            {s.mode === 'folder' ? (
              <>{tr('ফোল্ডারে আছে:')}{' '}<b>{s.folder}/{render.r.path}</b>
              </>
            ) : (
              tr('ভিডিওটি ব্রাউজারের ভেতরে আছে। ডাউনলোড করে নিন।')
            )}{' '}
            ({fileSize(render.r.file.size)}, {left(render.r.took)}{' '}{tr('লেগেছে)')}</p>
          {render.r.ext === 'webm' && (
            <div className="note">
              <p>{tr('এই ব্রাউজারে MP4 বানানো যায় না, তাই WebM হয়েছে। ইউটিউব WebM নেয়। MP4 লাগলে Chrome বা Edge-এ তৈরি করুন।')}</p>
            </div>
          )}
          <a className="btn pri full big" href={render.url} download={render.r.path.split('/').pop()} data-testid="export-download">
            <Ic n="download" s={18} />{' '}{tr('ডাউনলোড করুন')}</a>
          {render.more.map((x) => (
            <a key={x.canvas} className="btn full" href={x.url} download={x.r.path.split('/').pop()} data-testid="export-more">
              <Ic n="download" s={16} />{' '}{tr('{0} মাপেরটি নামান', tr(canvasOf(x.canvas).name))} ({fileSize(x.r.file.size)})</a>
          ))}
          <AfterUpload s={s} />
        </>
      )}
    </Modal>
  )
}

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

function AfterUpload({ s }: { s: Studio }) {
  const src = useStudio(s, (x) => x.project.source)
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
