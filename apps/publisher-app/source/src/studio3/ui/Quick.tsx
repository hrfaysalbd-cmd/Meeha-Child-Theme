/** r71 — "দ্রুত ভিডিও": pictures and clips, a script and a style, and the whole edit is made at once. */
import { useMemo, useState } from 'react'
import { cancelled, readNews } from '../actions'
import { keepNewsCanvas } from '../auto'
import { cutLines } from '../lines'
import { makeQuick, newsPictures, planLength, QUICK_STYLES, type Pace, type QuickId, type QuickPlan } from '../quick'
import { CANVASES } from '../model'
import { useStudio, type Studio } from '../store'
import { bn, clock, Ic, Pick, Seg, Toggle, Txt } from './bits'
import { PickMany } from './Tools'
import { tr } from '../i18n'

const KEY = 'meeha-studio3:quick'
type Kept = Pick2<QuickPlan, 'style' | 'pace' | 'whole' | 'light' | 'sound' | 'opening'>
type Pick2<T, K extends keyof T> = { [P in K]: T[P] }
const BASE: Kept = { style: 'daily', pace: 'normal', whole: true, light: true, sound: false, opening: true }
const kept = (): Kept => {
  try {
    const x = JSON.parse(localStorage.getItem(KEY) || '{}') as Partial<Kept>
    return { ...BASE, ...x, style: QUICK_STYLES.some((q) => q.id === x.style) ? (x.style as QuickId) : BASE.style, pace: (['slow', 'normal', 'fast'] as const).find((p) => p === x.pace) ?? BASE.pace }
  } catch {
    return BASE
  }
}

export function Quick({ s, onDone }: { s: Studio; onDone: () => void }) {
  const project = useStudio(s, (x) => x.project)
  const [ids, setIds] = useState<string[]>(() => s.quick?.media ?? project.media.filter((m) => m.kind !== 'audio').map((m) => m.id).slice(0, 40))
  const [title, setTitle] = useState(s.quick?.title ?? project.source?.title ?? '')
  const [script, setScript] = useState(s.quick?.script ?? '')
  const [link, setLink] = useState('')
  const [voice, setVoice] = useState('')
  const [k, setK] = useState(() => (s.quick ? { ...kept(), style: s.quick.style } : kept()))
  const [fresh, setFresh] = useState(true)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const set = (d: Partial<Kept>) => {
    const n = { ...k, ...d }
    setK(n)
    try {
      localStorage.setItem(KEY, JSON.stringify(n))
    } catch {
      // private mode: the choice is not remembered
    }
  }
  const plan: QuickPlan = { media: ids, title, script, voice, fresh, ...k }
  const lines = useMemo(() => cutLines(script), [script])
  const long = planLength(project, plan)
  const sounds = project.media.filter((m) => m.kind === 'audio')
  const has = project.clips.some((c) => c.type !== 'brand' && c.type !== 'ad')
  const fromNews = async () => {
    setBusy(true)
    setErr('')
    try {
      const n = await readNews(link)
      setTitle(n.title)
      s.edit((p) => ({ ...p, news: [n.ref] }))
      setScript(n.lines.slice(0, 7).join('\n'))
      await s.work(tr('খবরের ছবি আনা হচ্ছে'), async (at, signal) => {
        const got = await newsPictures(s, n, 10, at, signal)
        setIds((x) => [...new Set([...x, ...got])].slice(0, 40))
      })
    } catch (e) {
      if (!cancelled(e)) setErr(e instanceof Error && e.message ? e.message : tr('খবরটি আনা যায়নি।'))
    } finally {
      setBusy(false)
    }
  }
  const make = () => {
    setBusy(true)
    s.quick = { ...plan }
    void s.work(tr('ভিডিও সাজানো হচ্ছে'), () => makeQuick(s, plan).then(onDone)).finally(() => setBusy(false))
  }
  return (
    <div className="quick">
      <p className="hint">{tr('ছবি বা ভিডিও দিন, লেখা দিন, ধরন বাছুন। কাট, নড়াচড়া, লেখা, ফ্রেম, লোগো ও সুর নিজে বসবে। পরে সব বদলানো যায়।')}</p>
      <details>
        <summary>{tr('মিহার খবরের লিংক থেকে ভরুন')}</summary>
        <form
          className="ask"
          onSubmit={(e) => {
            e.preventDefault()
            if (link.trim()) void fromNews()
          }}
        >
          <Txt label={tr('খবরের লিংক বা আইডি')} value={link} placeholder="https://meeha.news/…" onChange={setLink} />
          <button type="submit" className="btn full" disabled={busy || !link.trim()} data-testid="quick-news">{busy ? tr('আনা হচ্ছে…') : tr('শিরোনাম, লেখা ও ছবি আনুন')}</button>
        </form>
        {err && <p className="hint err">{err}</p>}
      </details>
      <section>
        <h3>{tr('১. ছবি ও ভিডিও')}</h3>
        <PickMany s={s} kinds={['image', 'video']} ids={ids} set={setIds} max={40} />
      </section>
      <section>
        <h3>{tr('২. লেখা')}</h3>
        <Txt label={tr('শিরোনাম')} value={title} placeholder={project.name} onChange={setTitle} />
        <Txt label={tr('পর্দার লেখা')} rows={7} value={script} onChange={setScript} hint={lines.length ? tr('{0}টি দৃশ্যে ভাগ হবে। সংখ্যা নিজে রঙিন হয়, আরও শব্দ রঙিন করতে **এভাবে** লিখুন।', bn(lines.length)) : tr('পুরো স্ক্রিপ্ট একসাথে পেস্ট করুন। লম্বা লেখা নিজে ছোট লাইনে ভাগ হবে। না দিলে শুধু ছবি চলবে।')} />
        {sounds.length > 0 && <Pick label={tr('ভয়েস ওভার')} value={voice} options={[{ id: '', name: 'ভয়েস নেই' }, ...sounds.map((m) => ({ id: m.id, name: m.name }))]} onChange={setVoice} />}
        {voice && <p className="hint">{tr('ভয়েসের বিরতি ধরে দৃশ্য বদলাবে।')}</p>}
      </section>
      <section>
        <h3>{tr('৩. ধরন')}</h3>
        <div className="qstyles" role="group" aria-label={tr('ধরন')}>
          {QUICK_STYLES.map((x) => (
            <button key={x.id} type="button" className={k.style === x.id ? 'on' : ''} aria-pressed={k.style === x.id} onClick={() => set({ style: x.id })} data-testid={`quick-${x.id}`}>
              <i style={{ background: `linear-gradient(120deg, ${x.colors[0]} 62%, ${x.colors[1]} 62%)` }} />
              <b>{tr(x.name)}</b>
              <small>{tr(x.hint)}</small>
            </button>
          ))}
        </div>
        <Pick label={tr('ভিডিওর মাপ')} value={project.canvas} options={CANVASES.map((c) => ({ id: c.id, name: `${tr(c.name)}, ${tr(c.hint)}` }))} onChange={(id) => (s.setCanvas(id), project.news && keepNewsCanvas(id))} />
        <Seg<Pace>
          label={tr('গতি')}
          value={k.pace}
          options={[
            { id: 'slow', name: tr('ধীর') },
            { id: 'normal', name: tr('মাঝারি') },
            { id: 'fast', name: tr('দ্রুত') },
          ]}
          onChange={(pace) => set({ pace })}
        />
        <Seg
          label={tr('ছবি কীভাবে বসবে')}
          value={k.whole ? 'whole' : 'fill'}
          options={[
            { id: 'whole', name: tr('পুরো ছবি') },
            { id: 'fill', name: tr('পর্দা ভরাট') },
          ]}
          onChange={(v) => set({ whole: v === 'whole' })}
        />
        <Toggle label={tr('শুরুতে শিরোনামের অ্যানিমেশন')} value={k.opening} onChange={(opening) => set({ opening })} />
        <Toggle label={tr('আলো ও রং নিজে ঠিক হবে')} value={k.light} onChange={(light) => set({ light })} />
        <Toggle label={tr('ভিডিওর নিজের শব্দ থাকবে')} value={k.sound} onChange={(sound) => set({ sound })} />
        {has && (
          <Seg
            label={tr('টাইমলাইনে যা আছে')}
            value={fresh ? 'new' : 'add'}
            options={[
              { id: 'new', name: tr('সরিয়ে নতুন করে') },
              { id: 'add', name: tr('রেখে শেষে যোগ') },
            ]}
            onChange={(v) => setFresh(v === 'new')}
          />
        )}
      </section>
      <button type="button" className="btn pri full go" disabled={busy || !ids.length} onClick={make} data-testid="quick-make">
        <Ic n="wand" s={16} /> {ids.length ? tr('ভিডিও বানান (প্রায় {0})', clock(long)) : tr('আগে ছবি বা ভিডিও দিন')}
      </button>
    </div>
  )
}
