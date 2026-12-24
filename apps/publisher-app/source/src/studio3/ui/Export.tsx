/** r66 — making the finished video, and what comes after: download, upload it yourself, paste the link. */
import { useState } from 'react'
import { AdminVideosApi } from '../../lib/api'
import { missingUsed, projectEnd, type Clip } from '../model'
import { estimateBytes, exportCapability, type Options } from '../render'
import { useStudio, type Studio } from '../store'
import { bn, clock, fileSize, Ic, Modal, Seg } from './bits'
import { LostList } from './Missing'

const KEY = 'meeha-studio3:export'
const saved = (): Options => {
  try {
    const o = JSON.parse(localStorage.getItem(KEY) || '{}')
    return { short: o.short === 720 ? 720 : 1080, size: ['small', 'balanced', 'high'].includes(o.size) ? o.size : 'balanced' }
  } catch {
    return { short: 1080, size: 'balanced' }
  }
}
const left = (s: number) => (s > 90 ? `${bn(Math.round(s / 60))} মিনিট` : `${bn(Math.max(1, Math.round(s)))} সেকেন্ড`)

/** Sample words a template or a design brought in that nobody has replaced yet. */
const SAMPLE = /এখানে [^"]*লিখুন|নাম লিখুন|পদবি বা পরিচয়|বিজ্ঞাপনদাতার নাম|XXX/
const unfilled = (clips: Clip[]) => clips.filter((c) => SAMPLE.test(JSON.stringify([c.text?.text, c.lower, c.frame?.title, c.ad?.text, c.ad?.sub, c.graphic?.text, c.graphic?.sub])))

export function Export({ s, onClose }: { s: Studio; onClose: () => void }) {
  const project = useStudio(s, (x) => x.project)
  const missing = useStudio(s, (x) => x.missing)
  const render = useStudio(s, (x) => x.render)
  const [o, setO] = useState(saved)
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
    <Modal title={render.kind === 'done' ? 'ভিডিও তৈরি' : 'ভিডিও তৈরি করুন'} onClose={close}>
      {render.kind === 'run' && (
        <div className="exp-run" data-testid="export-running">
          <b>{bn(Math.floor((render.p.stage === 'loudness' ? render.p.ratio * 0.08 : render.p.stage === 'render' ? 0.08 + render.p.ratio * 0.9 : render.p.stage === 'finish' ? 0.99 : 0) * 100))}%</b>
          <progress max={1} value={render.p.stage === 'loudness' ? render.p.ratio * 0.08 : render.p.stage === 'render' ? 0.08 + render.p.ratio * 0.9 : render.p.stage === 'finish' ? 0.99 : 0} />
          <p>{render.p.stage === 'prepare' ? 'ফাইল খোলা হচ্ছে' : render.p.stage === 'loudness' ? 'শব্দের মাত্রা মাপা হচ্ছে' : render.p.stage === 'finish' ? 'ফাইল গুছিয়ে রাখা হচ্ছে' : render.p.eta ? `আর প্রায় ${left(render.p.eta)} লাগবে` : 'ভিডিও তৈরি হচ্ছে'}</p>
          <p className="hint">এই ট্যাব খোলা রাখুন। অন্য ট্যাবে কাজ করতে পারেন।</p>
          <button type="button" className="btn" onClick={() => s.cancelRender()}>
            থামান
          </button>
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
              <p>{bn(blank.length)} জায়গায় এখনো নমুনা লেখা রয়ে গেছে (যেমন “নাম লিখুন”)। না বদলালে ভিডিওতে এভাবেই আসবে।</p>
              <button
                type="button"
                className="btn sm"
                onClick={() => {
                  s.select([blank[0].id])
                  s.player.seek(blank[0].start + Math.min(1.5, blank[0].dur / 2))
                  close()
                }}
              >
                লেখাটি দেখান
              </button>
            </div>
          )}
          {lost.length > 0 ? (
            <>
              <div className="note bad">
                <p>{bn(lost.length)}টি ফাইল পাওয়া যাচ্ছে না। আগে এগুলো দেখিয়ে দিন, নইলে ভিডিওতে ফাঁকা জায়গা থেকে যাবে।</p>
              </div>
              <LostList s={s} lost={lost} />
            </>
          ) : (
            <>
              <Seg
                label="মান"
                value={String(o.short) as '720' | '1080'}
                options={[
                  { id: '1080', name: 'ফুল HD (১০৮০)', hint: 'ইউটিউব ও ফেসবুকের জন্য' },
                  { id: '720', name: 'HD (৭২০)', hint: 'তাড়াতাড়ি হয়, ফাইল ছোট' },
                ]}
                onChange={(v) => change({ short: v === '720' ? 720 : 1080 })}
              />
              <Seg
                label="ফাইলের আকার"
                value={o.size}
                options={[
                  { id: 'small', name: 'ছোট' },
                  { id: 'balanced', name: 'মাঝারি' },
                  { id: 'high', name: 'সেরা মান' },
                ]}
                onChange={(size) => change({ size })}
              />
              <p className="hint">
                {clock(total)} মিনিটের ভিডিও, বড়জোর প্রায় {fileSize(estimateBytes(project, o))}। {s.mode === 'folder' ? 'আপনার কম্পিউটারেই তৈরি হয়ে প্রজেক্টের “renders” ফোল্ডারে থাকবে, সার্ভারে যাবে না।' : 'এই ডিভাইসেই তৈরি হবে, সার্ভারে যাবে না। শেষে ডাউনলোড করে নেবেন।'}
              </p>
              <button type="button" className="btn pri full big" disabled={!total || !cap.ok} onClick={() => void s.render(o)} data-testid="export-start">
                ভিডিও তৈরি শুরু করুন
              </button>
            </>
          )}
        </>
      )}
      {render.kind === 'done' && (
        <>
          <video src={render.url} controls playsInline className="exp-vid" data-testid="export-video" />
          <p className="hint">
            {s.mode === 'folder' ? (
              <>
                ফোল্ডারে আছে: <b>{s.folder}/{render.r.path}</b>
              </>
            ) : (
              'ভিডিওটি ব্রাউজারের ভেতরে আছে। ডাউনলোড করে নিন।'
            )}{' '}
            ({fileSize(render.r.file.size)}, {left(render.r.took)} লেগেছে)
          </p>
          {render.r.ext === 'webm' && (
            <div className="note">
              <p>এই ব্রাউজারে MP4 বানানো যায় না, তাই WebM হয়েছে। ইউটিউব WebM নেয়। MP4 লাগলে Chrome বা Edge-এ তৈরি করুন।</p>
            </div>
          )}
          <a className="btn pri full big" href={render.url} download={render.r.path.split('/').pop()} data-testid="export-download">
            <Ic n="download" s={18} /> ডাউনলোড করুন
          </a>
          <AfterUpload s={s} />
        </>
      )}
    </Modal>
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
      setState(e instanceof Error ? e.message : 'সেভ করা যায়নি।')
    }
  }
  return (
    <div className="after">
      <h3>এবার আপলোড করে লিংক দিন</h3>
      <div className="two">
        <a className="btn" href="https://studio.youtube.com/" target="_blank" rel="noreferrer">
          ইউটিউব স্টুডিও
        </a>
        <a className="btn" href="https://business.facebook.com/" target="_blank" rel="noreferrer">
          ফেসবুক
        </a>
      </div>
      <label className="f">
        <span className="f-top">ইউটিউব লিংক</span>
        <input type="url" value={url} placeholder="https://youtu.be/…" onChange={(e) => setUrl(e.target.value)} />
      </label>
      {src ? (
        state === 'ok' ? (
          <p className="ok">
            <Ic n="check" s={16} /> ভিডিও নিউজে লিংক বসেছে।{' '}
            <a href={`/app/videos/${src.videoId}`} target="_blank" rel="noreferrer">
              খুলে দেখুন
            </a>
          </p>
        ) : (
          <>
            <button type="button" className="btn full" disabled={!good || state === 'busy'} onClick={() => void save()}>
              “{src.title || 'ভিডিও নিউজ'}” খবরে এই লিংক বসান
            </button>
            <p className="hint">সাইটে আগের ভিডিওর জায়গায় ইউটিউবের ভিডিওটি চলবে।</p>
            {state !== 'idle' && state !== 'busy' && <p className="err">{state}</p>}
          </>
        )
      ) : (
        <a className={`btn full ${good ? '' : 'dis'}`} aria-disabled={!good} href={good ? `/app/videos/new?yt=${encodeURIComponent(url.trim())}` : undefined} target="_blank" rel="noreferrer">
          এই লিংক দিয়ে নতুন ভিডিও নিউজ খুলুন
        </a>
      )}
    </div>
  )
}
