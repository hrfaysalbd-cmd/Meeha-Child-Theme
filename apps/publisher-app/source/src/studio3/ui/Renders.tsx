/** r76 — the videos being made behind the editor: a small sign in the top bar, and the list with downloads. */
import { useState } from 'react'
import { canvasOf } from '../model'
import { firstPlan } from '../ship'
import { desk, download, percent, ratioOf, useDesk, type Job } from '../desk'
import type { StoreMode } from '../storage'
import type { Studio } from '../store'
import { AfterUpload, left, WebmNote } from './Export'
import { bn, fileSize, IBtn, Ic, Modal, Toggle } from './bits'
import { ShipKit } from './Ship'
import { tr } from '../i18n'

export function stageOf(j: Job) {
  if (j.state === 'wait') return tr('অপেক্ষায়, আগেরটি শেষ হলে নিজে শুরু হবে')
  return j.p.stage === 'prepare' ? tr('ফাইল খোলা হচ্ছে') : j.p.stage === 'loudness' ? tr('শব্দের মাত্রা মাপা হচ্ছে') : j.p.stage === 'finish' ? tr('ফাইল গুছিয়ে রাখা হচ্ছে') : j.p.eta ? tr('আর প্রায় {0} লাগবে', left(j.p.eta)) : tr('ভিডিও তৈরি হচ্ছে')
}

export function RenderChip({ onOpen }: { onOpen: () => void }) {
  const jobs = useDesk()
  if (!jobs.length) return null
  const run = jobs.find((j) => j.state === 'run')
  const fresh = jobs.filter((j) => (j.state === 'done' || j.state === 'error') && !j.seen).length
  const wait = jobs.filter((j) => j.state === 'wait').length
  return (
    <button type="button" className={`btn rchip ${fresh ? 'ready' : ''}`} onClick={onOpen} data-testid="render-chip" title={tr('তৈরি হওয়া ভিডিও')} aria-label={run ? tr('ভিডিও তৈরি হচ্ছে, {0}%', percent(run)) : tr('তৈরি হওয়া ভিডিও')}>
      {run ? (
        <>
          <i style={{ '--r': ratioOf(run) } as React.CSSProperties} />
          <b>{percent(run)}%</b>
          {wait > 0 && <small>+{bn(wait)}</small>}
        </>
      ) : (
        <>
          <Ic n="check" s={15} />
          <b>{bn(jobs.length)}</b>
        </>
      )}
      {fresh > 0 && <span className="dot" />}
    </button>
  )
}

export function AutoDownload({ mode }: { mode: StoreMode }) {
  useDesk()
  return <Toggle label={tr('শেষ হলে নিজে ডাউনলোড হবে')} value={desk.auto(mode)} onChange={(v) => desk.setAuto(v)} hint={mode === 'folder' ? tr('বন্ধ থাকলেও ভিডিওটি প্রজেক্ট ফোল্ডারে থাকে।') : undefined} />
}

/** `s`: the project open now; changes to the words of the post are kept in it when it is the same one. */
export function Renders({ s, mode, onClose, onOpen }: { s?: Studio; mode: StoreMode; onClose: () => void; onOpen?: (folder: string) => void }) {
  const jobs = useDesk()
  const [open, setOpen] = useState<number | null>(() => [...jobs].reverse().find((j) => j.state === 'done' && !j.seen)?.id ?? null)
  const j = jobs.find((x) => x.id === open && x.state === 'done')
  const close = () => {
    for (const x of jobs) desk.look(x.id)
    onClose()
  }
  if (j)
    return (
      <Modal title={j.project.name} onClose={close}>
        {jobs.length > 1 && (
          <button type="button" className="lnk" onClick={() => (desk.look(j.id), setOpen(0))}>
            <Ic n="left" s={14} /> {tr('সব ভিডিও')}
          </button>
        )}
        <Done j={j} s={s?.folder === j.folder ? s : undefined} />
      </Modal>
    )
  return (
    <Modal title={tr('তৈরি হওয়া ভিডিও')} onClose={close}>
      <ul className="rlist">
        {[...jobs].reverse().map((x) => (
          <li key={x.id} data-testid={`render-${x.state}`}>
            <div>
              <b>{x.project.name}</b>
              {x.state === 'run' && <progress max={1} value={ratioOf(x)} />}
              <small className={x.state === 'error' ? 'err' : ''}>{x.state === 'done' ? `${fileSize(x.made[0].r.file.size)}${x.made.length > 1 ? `, ${tr('{0}টি মাপ', bn(x.made.length))}` : ''}` : x.state === 'error' ? x.error : stageOf(x)}</small>
            </div>
            {x.state === 'done' ? (
              <>
                <button type="button" className="btn sm" onClick={() => setOpen(x.id)} data-testid="render-open">{tr('দেখুন')}</button>
                <IBtn n="download" label={tr('ডাউনলোড করুন')} onClick={() => x.made.forEach(download)} data-testid="render-download" />
                <IBtn n="x" label={tr('তালিকা থেকে সরান')} onClick={() => desk.drop(x.id)} />
              </>
            ) : x.state === 'error' ? (
              <>
                {onOpen && <button type="button" className="btn sm" onClick={() => (desk.drop(x.id), onOpen(x.folder))}>{tr('প্রজেক্ট খুলুন')}</button>}
                <IBtn n="x" label={tr('তালিকা থেকে সরান')} onClick={() => desk.drop(x.id)} />
              </>
            ) : (
              <button type="button" className="btn sm" onClick={() => desk.cancel(x.id)} data-testid="render-stop">{x.state === 'wait' ? tr('বাদ দিন') : tr('থামান')}</button>
            )}
          </li>
        ))}
        {!jobs.length && <li className="hint">{tr('এখন কিছু নেই।')}</li>}
      </ul>
      <AutoDownload mode={mode} />
    </Modal>
  )
}

/** One finished video: to watch, to download, its covers and words, and the way to the site. */
export function Done({ j, s, onCover }: { j: Job; s?: Studio; onCover?: () => void }) {
  const [first, ...more] = j.made
  return (
    <>
      {j.note && (
        <div className="note bad">
          <p>{j.note}</p>
        </div>
      )}
      <video src={first.url} controls playsInline className="exp-vid" data-testid="export-video" />
      <p className="hint">
        {j.mode === 'folder' ? (
          <>{tr('ফোল্ডারে আছে:')} <b>{j.folder}/{first.r.path}</b></>
        ) : (
          tr('ভিডিওটি ব্রাউজারের ভেতরে আছে। ডাউনলোড করে নিন।')
        )}{' '}
        ({fileSize(first.r.file.size)}, {left(first.r.took)} {tr('লেগেছে)')}
      </p>
      {first.r.ext === 'webm' && <WebmNote />}
      <a className="btn pri full big" href={first.url} download={first.r.path.split('/').pop()} data-testid="export-download">
        <Ic n="download" s={18} /> {tr('ডাউনলোড করুন')}
      </a>
      {more.map((x) => (
        <a key={x.canvas} className="btn full" href={x.url} download={x.r.path.split('/').pop()} data-testid="export-more">
          <Ic n="download" s={16} /> {tr('{0} মাপেরটি নামান', tr(canvasOf(x.canvas).name))} ({fileSize(x.r.file.size)})
        </a>
      ))}
      {j.ship && (
        <ShipKit
          ship={j.ship}
          project={j.project}
          name={first.r.path.split('/').pop()!.replace(/\.[^.]+$/, '')}
          folder={j.mode === 'folder'}
          onText={s && ((d) => s.edit((p) => ({ ...p, share: { ...p.share, ...d } }), 'share'))}
          onCover={
            s && onCover
              ? (c) => {
                  s.edit((p) => ({ ...p, thumb: { ...(p.thumb ?? firstPlan(p)), template: c.template, at: c.at } }))
                  onCover()
                }
              : undefined
          }
        />
      )}
      <AfterUpload source={j.project.source} />
    </>
  )
}
