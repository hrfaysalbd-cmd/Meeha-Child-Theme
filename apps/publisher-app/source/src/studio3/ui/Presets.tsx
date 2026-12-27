/** r68 — "প্রিসেট": the user's own set-ups, one press each, and the box that saves one. */
import { useEffect, useMemo, useState } from 'react'
import { applyPreset, BY_HAND, capture, PARTS, partsIn, presetsOf, sample, setAutoPreset, useAutoPreset, usePresets, type PartId, type Preset } from '../presets'
import { canvasOf } from '../model'
import { useStudio, type Studio } from '../store'
import { IBtn, Ic, Modal, Txt } from './bits'
import { Thumb } from './Thumb'
import { titleOf } from './things'
import { tr } from '../i18n'

export function PresetPane({ s, onAdded, onSave }: { s: Studio; onAdded: () => void; onSave: () => void }) {
  const list = usePresets(s.root)
  const [busy, setBusy] = useState('')
  return (
    <>
      <p className="hint">{tr('ফ্রেম, শিরোনামের আকার, ফুটার, লোগো, মিউজিক, আউট্রো ও কণ্ঠের সেটিং একবার সাজিয়ে নাম দিয়ে রাখুন। পরের ভিডিওতে এক চাপে সব বসবে।')}</p>
      <button type="button" className="btn pri full" onClick={onSave} data-testid="preset-save">
        <Ic n="plus" s={16} />{' '}{tr('এখনকার সাজ প্রিসেট করে রাখুন')}</button>
      {!list.length && (
        <div className="empty">
          <Ic n="preset" s={30} />
          <p>{tr('এখনো কোনো প্রিসেট নেই।')}</p>
          <p className="hint">{tr('যেমন: একটি রিলের জন্য, একটি ইউটিউবের জন্য, একটি লাইভের জন্য।')}</p>
        </div>
      )}
      <div className="cards">
        {list.map((x) => (
          <PresetCard
            key={x.id}
            s={s}
            x={x}
            busy={busy === x.id}
            onUse={() => {
              setBusy(x.id)
              void applyPreset(s, x)
                .then(onAdded, () => s.notify({ text: tr('প্রিসেট বসানো গেল না। আবার চেষ্টা করুন।'), bad: true }))
                .finally(() => setBusy(''))
            }}
          />
        ))}
      </div>
      {list.length > 0 && <p className="hint">{tr('আপনার শিরোনাম ও ভিডিও ঠিক থাকে। প্রিসেট আপনার লগইনের সাথে থাকে, অন্য কম্পিউটারেও পাবেন।')}</p>}
    </>
  )
}

function PresetCard({ s, x, busy, onUse }: { s: Studio; x: Preset; busy: boolean; onUse: () => void }) {
  const [more, setMore] = useState<'' | 'name' | 'kill' | 'update'>('')
  const [name, setName] = useState(x.name)
  const store = presetsOf(s.root)
  const auto = useAutoPreset() === x.id
  const say = (e: unknown) => s.notify({ text: e instanceof Error && !(e instanceof DOMException) ? e.message : tr('প্রিসেট সেভ হয়নি। ফোল্ডারে জায়গা ও অনুমতি আছে কি না দেখুন।'), bad: true })
  const look = useMemo(() => sample(x, 'শিরোনাম এখানে বসবে'), [x])
  return (
    <div className="card preset" data-testid="preset-card">
      <button type="button" className="use" disabled={busy} onClick={onUse} title={tr('“{0}” বসান', x.name)}>
        <Thumb whole={look} kit={s.shared.kit} canvas={x.canvas} />
        {x.parts.includes('ads') && x.clips.some((c) => c.part === 'ads' || c.clip.frame?.footer.startsWith('ad')) && <i className="new">{tr('বিজ্ঞাপনসহ')}</i>}
        <b>{busy ? tr('বসছে…') : x.name}</b>
      </button>
      <div className="file-act">
        <small>{tr(canvasOf(x.canvas).name)}</small>
        <IBtn n="star" s={14} fill={auto} label={auto ? tr('{0}: নতুন ভিডিওতে আর নিজে বসবে না', x.name) : tr('{0}: প্রতিটি নতুন ভিডিওতে নিজে বসুক', x.name)} aria-pressed={auto} onClick={() => (setAutoPreset(auto ? '' : x.id), s.notify({ text: auto ? tr('নতুন ভিডিওতে আর কোনো প্রিসেট নিজে বসবে না।') : tr('এখন থেকে প্রতিটি নতুন ভিডিও “{0}” সাজে শুরু হবে।', x.name) }))} data-testid="preset-auto" />
        <IBtn n="text" s={14} label={tr('{0}: নাম বদলান', x.name)} onClick={() => (setName(x.name), setMore('name'))} />
        <IBtn n="renew" s={14} label={tr('{0}: এখনকার সাজ দিয়ে হালনাগাদ', x.name)} onClick={() => setMore('update')} data-testid="preset-update" />
        <IBtn n="trash" s={14} label={tr('{0}: মুছুন', x.name)} onClick={() => setMore('kill')} data-testid="preset-kill" />
      </div>
      {more === 'name' && (
        <Modal title={tr('প্রিসেটের নাম')} onClose={() => setMore('')}>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              void store.rename(x, name).catch(say)
              setMore('')
            }}
          >
            <Txt label={tr('নাম')} value={name} onChange={setName} />
            <button type="submit" className="btn pri full" disabled={!name.trim()}>{tr('রাখুন')}</button>
          </form>
        </Modal>
      )}
      {more === 'update' && (
        <SavePreset s={s} old={x} onClose={() => setMore('')} />
      )}
      {more === 'kill' && (
        <Modal title={tr('প্রিসেট মুছবেন?')} onClose={() => setMore('')}>
          <p>{tr('“{0}” তালিকা থেকে চলে যাবে, আপনার অন্য কম্পিউটার থেকেও। আগে বানানো ভিডিওর কিছু হবে না।', x.name)}</p>
          <div className="two">
            <button type="button" className="btn" onClick={() => setMore('')}>{tr('থাক')}</button>
            <button type="button" className="btn warn" data-testid="preset-kill-yes" onClick={() => (void store.remove(x).catch(say), setMore(''))}>{tr('মুছুন')}</button>
          </div>
        </Modal>
      )}
    </div>
  )
}

/** What goes in is ticked; an advertisement goes in only when its own tick is set. */
export function SavePreset({ s, old, onClose }: { s: Studio; old?: Preset; onClose: () => void }) {
  const project = useStudio(s, (x) => x.project)
  const list = usePresets(s.root)
  const have = useMemo(() => partsIn(project), [project])
  const [name, setName] = useState(old?.name ?? '')
  const [on, setOn] = useState<Set<PartId>>(() => new Set(have.filter((x) => (old ? old.parts.includes(x) || !BY_HAND.includes(x) : !BY_HAND.includes(x)))))
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  useEffect(() => setErr(''), [name])
  const flip = (x: PartId) => {
    const n = new Set(on)
    if (!n.delete(x)) n.add(x)
    setOn(n)
  }
  const same = list.find((x) => x.name === name.trim() && x.id !== old?.id)
  const parts = have.filter((x) => on.has(x))
  const look = useMemo(() => sample(capture(project, 'x', parts), titleOf(project) || 'শিরোনাম এখানে বসবে'), [project, parts.join()])
  const save = async () => {
    setBusy(true)
    try {
      const x = await presetsOf(s.root).add(s, name, parts, old?.id ?? same?.id)
      s.notify({ text: tr('“{0}” প্রিসেট রাখা হয়েছে।', x.name) })
      onClose()
    } catch (e) {
      setErr(e instanceof Error && !(e instanceof DOMException) ? e.message : tr('প্রিসেট সেভ হয়নি। ফোল্ডারে জায়গা ও অনুমতি আছে কি না দেখুন।'))
      setBusy(false)
    }
  }
  const row = (id: PartId) => {
    const p = PARTS.find((x) => x.id === id)!
    return (
      <label key={id} className="tick">
        <input type="checkbox" checked={on.has(id)} onChange={() => flip(id)} data-testid={`part-${id}`} />
        <span>
          {tr(p.name)}
          <small>{tr(p.hint)}</small>
        </span>
      </label>
    )
  }
  return (
    <Modal title={old ? tr('প্রিসেট হালনাগাদ') : tr('প্রিসেট করে রাখুন')} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (name.trim() && parts.length && !busy) void save()
        }}
      >
        <div className="pre-top">
          <div className="pre-pic">
            <Thumb whole={look} kit={s.shared.kit} canvas={project.canvas} />
          </div>
          <label className="f">
            <span className="f-top">{tr('নাম')}</span>
            <input type="text" autoFocus value={name} maxLength={60} placeholder={tr('যেমন: রিল, ইউটিউব খবর')} onChange={(e) => setName(e.target.value)} data-testid="preset-name" />
            {same && <small className="hint">{tr('এই নামে একটি আছে। রাখলে সেটির জায়গা নেবে।')}</small>}
          </label>
        </div>
        <label className={`tick ad ${have.includes('ads') ? '' : 'none'}`}>
          <input type="checkbox" checked={on.has('ads')} disabled={!have.includes('ads')} onChange={() => flip('ads')} data-testid="part-ads" />
          <span>{tr('বিজ্ঞাপনসহ রাখুন')}<small>{have.includes('ads') ? (on.has('ads') ? tr('কোণার ও ফুটারের বিজ্ঞাপন প্রতিবার বসবে।') : tr('টিক না দিলে বিজ্ঞাপন ছাড়া সেভ হবে।')) : tr('এই ভিডিওতে এখন কোনো বিজ্ঞাপন নেই।')}</small>
          </span>
        </label>
        <div className="f">
          <div className="f-top">{tr('আর যা যা থাকবে')}</div>
          <div className="ticks">{have.filter((x) => x !== 'ads').map(row)}</div>
        </div>
        <p className="hint">{tr('খবরের শিরোনাম, ভিডিও আর সাবটাইটেলের কথা প্রিসেটে যায় না।')}</p>
        {err && (
          <p className="err" role="alert">
            {err}
          </p>
        )}
        <button type="submit" className="btn pri full big" disabled={!name.trim() || !parts.length || busy} data-testid="preset-keep">
          {busy ? tr('রাখা হচ্ছে…') : old || same ? tr('হালনাগাদ করুন') : tr('প্রিসেট রাখুন')}
        </button>
      </form>
    </Modal>
  )
}
