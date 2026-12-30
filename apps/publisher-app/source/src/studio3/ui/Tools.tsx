/** r67 — "টুল": the jobs that take several steps by hand, each done from one small form. */
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { BLEEP_SOUNDS, type BleepSound } from '../../lib/videoEdit/config'
import type { AutoCutSensitivity } from '../../lib/videoEdit/autocut'
import { HOUSE_ADS } from '../../lib/videoEdit/houseads'
import { setAdCards, useAdCards } from '../../lib/videoEdit/adCards'
import { adBreak, adCardsIn, addBleep, cutTimes, dropAdCards, followPeople, hideJumps, freeze, levelVoices, makeHook, replay, silences, slideshow, SPLITS, splitScreen, tidyUp, type Span, type SplitId, type TidyOptions } from '../actions'
import { ALL_TRANS, cutRanges, projectEnd, type TransId } from '../model'
import { useStudio, type Studio } from '../store'
import { Gallery } from './Gallery'
import { bn, clock, FilePick, IBtn, Ic, Pick, Range, Seg, TimeIn, Toggle, Txt } from './bits'
import { digits, getLang, tr } from '../i18n'
import { autoTidy, setAutoTidy } from '../auto'
import { fitToVoice, voicesIn } from '../voice'
import { dropVersion, keepVersion, listVersions, type Version } from '../versions'

export type ToolId = 'tidy' | 'voice' | 'jumps' | 'versions' | 'cut' | 'hook' | 'bleep' | 'quiet' | 'slides' | 'split' | 'level' | 'freeze' | 'replay' | 'ad' | 'follow'
export const TOOLS: { id: ToolId; name: string; hint: string; isNew?: boolean }[] = [
  { id: 'tidy', name: 'এক চাপে গোছান', hint: 'ফাঁক কাটা, জাম্প কাট ঢাকা, আলো ও কণ্ঠ ঠিক করা একসাথে', isNew: true },
  { id: 'voice', name: 'ভয়েস অনুযায়ী দৃশ্য', hint: 'ভয়েস ওভারের বিরতি ধরে ছবি ও লেখা বদলায়', isNew: true },
  { id: 'cut', name: 'সময় লিখে কাটা', hint: 'ভুল অংশ বাদ, বা শুধু ভালো অংশ রাখা' },
  { id: 'hook', name: 'হুক: সেরা মুহূর্ত সবার আগে', hint: 'শুরুর ৩ থেকে ১০ সেকেন্ডে দর্শক ধরে রাখুন' },
  { id: 'bleep', name: 'গালি বা নাম ঢাকা', hint: 'শব্দের ওপর টিভির মতো বিপ' },
  { id: 'quiet', name: 'নীরব অংশ কাটা', hint: 'কথার মাঝের ফাঁক নিজে খুঁজে বাদ দেয়' },
  { id: 'jumps', name: 'জাম্প কাট ঢাকা', hint: 'কাটার জায়গায় ছবি একটু কাছে আসে, যেন দ্বিতীয় ক্যামেরা', isNew: true },
  { id: 'versions', name: 'আগের সংস্করণ', hint: 'কাজের আগের অবস্থা রাখা ও ফিরিয়ে আনা', isNew: true },
  { id: 'slides', name: 'ছবির স্লাইডশো', hint: 'কয়েকটি ছবি বেছে দিন, নড়াচড়া ও ট্রানজিশনসহ বসবে' },
  { id: 'split', name: 'এক পর্দায় দুই থেকে চার ভিডিও', hint: 'মুখোমুখি বক্তব্য, আগে-পরে, লাইভ আলোচনা' },
  { id: 'level', name: 'কণ্ঠ সমান করা', hint: 'কেউ আস্তে, কেউ জোরে: সবাইকে কাছাকাছি মাত্রায় আনে' },
  { id: 'freeze', name: 'দৃশ্য থামিয়ে রাখা', hint: 'এক মুহূর্ত ধরে রেখে গোল দাগ বা তীর দিন' },
  { id: 'replay', name: 'স্লো-মোশন রিপ্লে', hint: 'গোল, ধাক্কা বা দুর্ঘটনার মুহূর্ত আবার, ধীরে' },
  { id: 'ad', name: 'বিজ্ঞাপন বিরতি', hint: 'লাল দাগের জায়গায় বিজ্ঞাপন, তারপর আবার খবর' },
  { id: 'follow', name: 'মানুষকে অনুসরণ', hint: 'চওড়া ভিডিও লম্বা রিলে, মুখ মাঝখানে রেখে' },
]
type Row = [number | null, number | null]
const spans = (rows: Row[]): Span[] => rows.flatMap(([a, b]) => (a !== null && b !== null && Math.abs(b - a) > 0.05 ? [[Math.min(a, b), Math.max(a, b)] as Span] : []))

export function Tools({ s, open, onDone }: { s: Studio; open: { id: ToolId; n: number } | null; onDone: () => void }) {
  const [on, setOn] = useState<ToolId>(open?.id ?? 'tidy')
  useEffect(() => {
    if (open) setOn(open.id)
  }, [open])
  useEffect(() => () => s.mark([]), [s])
  const body: Record<ToolId, ReactNode> = {
    tidy: <Tidy s={s} />,
    voice: <VoiceFit s={s} />,
    jumps: <Jumps s={s} />,
    versions: <Versions s={s} />,
    cut: <Cut s={s} />,
    hook: <Hook s={s} onDone={onDone} />,
    bleep: <Bleep s={s} />,
    quiet: <Quiet s={s} />,
    slides: <Slides s={s} onDone={onDone} />,
    split: <Split s={s} onDone={onDone} />,
    level: <Level s={s} />,
    freeze: <Freeze s={s} onDone={onDone} />,
    replay: <Replay s={s} />,
    ad: <Ad s={s} onDone={onDone} />,
    follow: <Follow s={s} />,
  }
  return (
    <>
      {TOOLS.map((t) => (
        <section className={`tool ${on === t.id ? 'on' : ''}`} key={t.id}>
          <button
            type="button"
            className="tool-top"
            aria-expanded={on === t.id}
            data-testid={`tool-${t.id}`}
            onClick={() => {
              s.mark([])
              setOn(on === t.id ? ('' as ToolId) : t.id)
            }}
          >
            <b>
              {tr(t.name)}
              {t.isNew && <i className="new">{tr('নতুন')}</i>}
            </b>
            <small>{tr(t.hint)}</small>
            <Ic n="down" s={14} />
          </button>
          {on === t.id && <div className="tool-in">{body[t.id]}</div>}
        </section>
      ))}
    </>
  )
}

/** The pairs of times; what is typed is shaded on the timeline at once. */
function Rows({ s, rows, set, max, more }: { s: Studio; rows: Row[]; set: (r: Row[]) => void; max: number; more: string }) {
  useEffect(() => {
    s.mark(spans(rows))
  }, [s, rows])
  const put = (i: number, j: 0 | 1, v: number | null) => set(rows.map((r, k) => (k === i ? (j ? [r[0], v] : [v, r[1]]) : r)))
  return (
    <>
      {rows.map((r, i) => (
        <div className="trow" key={i}>
          <TimeIn label={tr('শুরু')} value={r[0]} onChange={(v) => put(i, 0, v)} s={s} />
          <TimeIn label={tr('শেষ')} value={r[1]} onChange={(v) => put(i, 1, v)} s={s} />
          <IBtn
            n="play"
            s={14}
            fill
            label={tr('এই অংশটি দেখুন')}
            disabled={!spans([r]).length}
            onClick={() => {
              const [a, b] = spans([r])[0]
              s.player.seek(a)
              void s.player.play()
              const off = s.player.onTime((t) => {
                if (t >= b || t < a - 0.2) {
                  off()
                  if (t >= b) s.player.pause()
                }
              })
            }}
          />
          {rows.length > 1 && <IBtn n="x" s={14} label={tr('এই সারি বাদ')} onClick={() => set(rows.filter((_, k) => k !== i))} />}
        </div>
      ))}
      {rows.length < max && (
        <button type="button" className="btn sm" onClick={() => set([...rows, [null, null]])}>
          <Ic n="plus" s={14} /> {more}
        </button>
      )}
    </>
  )
}

function Cut({ s }: { s: Studio }) {
  const [rows, set] = useState<Row[]>([[null, null]])
  const go = (keep: boolean) => cutTimes(s, spans(rows), keep) && set([[null, null]])
  const list = spans(rows)
  return (
    <>
      <p className="hint">{tr('সময় লিখুন (যেমন ১:২৫.৫), অথবা লাল দাগ জায়গায় নিয়ে পিনে চাপুন। সব লেয়ার একসাথে কাটে, তাই লেখা ও শব্দ মিলে থাকে।')}</p>
      <Rows s={s} rows={rows} set={set} max={20} more={tr('আরও অংশ')} />
      <button type="button" className="btn pri full" disabled={!list.length} onClick={() => go(false)} data-testid="cut-drop">
        <Ic n="cut" s={16} />{' '}{tr('এই অংশ বাদ দিন')}</button>
      <button type="button" className="btn full" disabled={!list.length} onClick={() => go(true)} data-testid="cut-keep">{tr('শুধু এই অংশ রাখুন')}</button>
    </>
  )
}

function Hook({ s, onDone }: { s: Studio; onDone: () => void }) {
  const [rows, set] = useState<Row[]>([[null, null]])
  const [trans, setTrans] = useState<TransId>('x-white')
  const [tag, setTag] = useState(tr('একটু পরেই'))
  const [zoom, setZoom] = useState(true)
  const list = spans(rows)
  const len = list.reduce((n, [a, b]) => n + b - a, 0)
  return (
    <>
      <p className="hint">{tr('১ থেকে ৫টি জোরালো মুহূর্ত দিন। এগুলোর কপি ভিডিওর একদম শুরুতে বসবে, মূল জায়গা থেকে কিছু সরবে না।')}</p>
      <Rows s={s} rows={rows} set={set} max={5} more={tr('আরও মুহূর্ত')} />
      {len > 0 && <p className={len > 12 ? 'hint err' : 'hint'}>{tr('মোট {0} সেকেন্ড{1}', bn(len, 1), len > 12 ? tr('। ১০ সেকেন্ডের বেশি হলে দর্শক চলে যেতে পারে।') : '')}</p>}
      <Txt label={tr('কোণার লেখা (খালি রাখা যায়)')} value={tag} onChange={setTag} />
      <Pick label={tr('মুহূর্তগুলোর মাঝে')} value={trans} options={ALL_TRANS} onChange={setTrans} />
      <Toggle label={tr('একটু কাছে এনে দেখানো')} value={zoom} onChange={setZoom} />
      <button
        type="button"
        className="btn pri full"
        disabled={!list.length}
        data-testid="hook-make"
        onClick={() => {
          if (!makeHook(s, list, { trans, tag, zoom })) return
          set([[null, null]])
          onDone()
        }}
      >{tr('ভিডিওর শুরুতে বসান')}</button>
    </>
  )
}

function Bleep({ s }: { s: Studio }) {
  const [sound, setSound] = useState<BleepSound>('beep')
  const clips = useStudio(s, (x) => x.project.clips)
  const list = clips.filter((c) => c.type === 'bleep').sort((a, b) => a.start - b.start)
  const from = useRef<number | null>(null)
  const [held, setHeld] = useState(false)
  const down = () => {
    if (from.current !== null) return
    from.current = s.player.time
    setHeld(true)
    if (!s.player.playing) void s.player.play()
  }
  const up = () => {
    if (from.current === null) return
    const a = from.current
    from.current = null
    setHeld(false)
    s.player.pause()
    // a hand is about a fifth of a second late
    addBleep(s, a - 0.2, Math.max(a + 0.25, s.player.time - 0.05), sound)
  }
  return (
    <>
      <Pick label={tr('কোন শব্দ বাজবে')} value={sound} options={BLEEP_SOUNDS} onChange={setSound} />
      <button type="button" className="btn pri full" data-testid="bleep-add" onClick={() => addBleep(s, s.player.time, s.player.time + 0.6, sound)}>
        <Ic n="bleep" s={16} />{' '}{tr('লাল দাগে বিপ বসান')}</button>
      <button type="button" className={`btn full ${held ? 'rec' : ''}`} style={{ touchAction: 'none' }} onPointerDown={(e) => (e.currentTarget.setPointerCapture(e.pointerId), down())} onPointerUp={up} onPointerCancel={up}>
        {held ? tr('ধরে রাখুন, শব্দ শেষে ছাড়ুন') : tr('চেপে ধরে শুনুন, যতক্ষণ ধরবেন ততক্ষণ বিপ')}
      </button>
      <p className="hint">{tr('কিবোর্ডে B চাপলেও লাল দাগে বিপ বসে। তারপর টাইমলাইনে কিনারা টেনে শব্দের সাথে মিলিয়ে নিন। মুখ বা নম্বর ঢাকতে “শেপ” থেকে ঝাপসা দিন।')}</p>
      {list.length > 0 && (
        <ul className="lines">
          {list.map((c) => (
            <li key={c.id}>
              <button type="button" className="val" onClick={() => (s.select([c.id]), s.player.seek(Math.max(0, c.start - 1)), void s.player.play())}>
                {clock(c.start, true)}
              </button>
              <span>{tr('{0} সে. {1}', bn(c.dur, 1), BLEEP_SOUNDS.find((x) => x.id === c.bleep!.sound)?.name)}</span>
              <IBtn n="x" s={14} label={tr('এই বিপ বাদ')} onClick={() => s.edit((p) => ({ ...p, clips: p.clips.filter((x) => x.id !== c.id) }))} />
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

function Quiet({ s }: { s: Studio }) {
  const [sens, setSens] = useState<AutoCutSensitivity>('medium')
  const [min, setMin] = useState(0.7)
  const [found, setFound] = useState<Span[] | null>(null)
  const [busy, setBusy] = useState(false)
  const project = useStudio(s, (x) => x.project)
  const seen = useRef(project)
  // the times found belong to the video as it was then
  useEffect(() => {
    if (seen.current.clips !== project.clips) {
      seen.current = project
      setFound(null)
      s.mark([])
    }
  }, [project, s])
  const find = () => {
    setBusy(true)
    void s
      .work(tr('নীরব অংশ খোঁজা হচ্ছে'), async (at, signal) => {
        const r = await silences(s, sens, min, at, signal)
        seen.current = s.p
        setFound(r)
        s.mark(r)
      })
      .finally(() => setBusy(false))
  }
  const total = found?.reduce((n, [a, b]) => n + b - a, 0) ?? 0
  return (
    <>
      <Seg
        label={tr('কতটা কাটবে')}
        value={sens}
        options={[
          { id: 'low', name: tr('কম'), hint: tr('শুধু একদম চুপ অংশ') },
          { id: 'medium', name: tr('মাঝারি') },
          { id: 'high', name: tr('বেশি'), hint: tr('আস্তে কথাও বাদ যেতে পারে') },
        ]}
        onChange={(v) => (setSens(v), setFound(null))}
      />
      <Range label={tr('এর চেয়ে লম্বা ফাঁক')} value={min} min={0.3} max={3} step={0.1} show={(v) => tr('{0} সে.', bn(v, 1))} onChange={(v) => (setMin(v), setFound(null))} reset={0.7} />
      {!found && (
        <button type="button" className="btn pri full" disabled={busy} onClick={find} data-testid="quiet-find">
          {busy ? tr('শুনে দেখা হচ্ছে…') : tr('ফাঁকগুলো খুঁজুন')}
        </button>
      )}
      {found && !found.length && <p className="hint">{tr('এত লম্বা কোনো ফাঁক পাওয়া যায়নি।')}</p>}
      {found && found.length > 0 && (
        <>
          <p>{tr('{0}টি ফাঁক, মোট {1} সেকেন্ড। টাইমলাইনে লাল করে দেখানো আছে।', bn(found.length), bn(total, 1))}</p>
          <button
            type="button"
            className="btn pri full"
            data-testid="quiet-cut"
            onClick={() => {
              s.edit((p) => cutRanges(p, found))
              setFound(null)
              s.mark([])
              s.notify({ text: tr('ফাঁকগুলো বাদ গেছে।'), action: { label: tr('ফিরিয়ে আনুন'), run: () => s.undo() } })
            }}
          >{tr('সব ফাঁক কেটে দিন')}</button>
        </>
      )}
    </>
  )
}

function Freeze({ s, onDone }: { s: Studio; onDone: () => void }) {
  const [dur, setDur] = useState(2.5)
  return (
    <>
      <p className="hint">{tr('লাল দাগের দৃশ্যটি থেমে থাকবে, তারপর ভিডিও আবার চলবে। থামা অবস্থায় তীর, বৃত্ত বা নাম বসিয়ে দেখাতে পারেন।')}</p>
      <Range label={tr('কতক্ষণ থামবে')} value={dur} min={0.5} max={8} step={0.1} show={(v) => tr('{0} সে.', bn(v, 1))} onChange={setDur} reset={2.5} />
      <button type="button" className="btn pri full" data-testid="freeze" onClick={() => void s.work(tr('দৃশ্যটি নেওয়া হচ্ছে'), () => freeze(s, dur)).then(onDone)}>{tr('এখানে থামান')}</button>
    </>
  )
}

function Replay({ s }: { s: Studio }) {
  const [rows, set] = useState<Row[]>([[null, null]])
  const [speed, setSpeed] = useState<'0.25' | '0.5' | '0.7'>('0.5')
  const list = spans(rows)
  return (
    <>
      <p className="hint">{tr('অংশটি একবার স্বাভাবিক গতিতে চলার ঠিক পরেই ধীরে আবার দেখাবে, “রিপ্লে” লেখাসহ।')}</p>
      <Rows s={s} rows={rows} set={set} max={1} more="" />
      <Seg
        label={tr('গতি')}
        value={speed}
        options={[
          { id: '0.7', name: tr('একটু ধীর') },
          { id: '0.5', name: tr('অর্ধেক') },
          { id: '0.25', name: tr('খুব ধীর') },
        ]}
        onChange={setSpeed}
      />
      <button type="button" className="btn pri full" disabled={!list.length} data-testid="replay" onClick={() => replay(s, list[0][0], list[0][1], Number(speed)) && set([[null, null]])}>{tr('রিপ্লে বসান')}</button>
    </>
  )
}

function Ad({ s, onDone }: { s: Studio; onDone: () => void }) {
  const media = useStudio(s, (x) => x.project.media)
  const [id, setId] = useState('')
  const m = media.find((x) => x.id === id)
  const cards = useAdCards()
  const old = useStudio(s, (x) => adCardsIn(x.project))
  return (
    <>
      <p className="hint">{tr('লাল দাগের জায়গায় বিজ্ঞাপন বসে, তারপর খবর আবার চলে। কত সেকেন্ড বাকি তা কোণায় দেখায়।')}</p>
      <Toggle label={tr('বিরতির আগে-পরে কার্ড')} hint={tr('“বিজ্ঞাপন বিরতি” ও “সংবাদে ফিরছি”')} value={cards} onChange={setAdCards} />
      {!cards && old > 0 && (
        <button type="button" className="btn full" data-testid="drop-cards" onClick={() => dropAdCards(s)}>{tr('আগে বসানো {0}টি কার্ড বাদ দিন', bn(old))}</button>
      )}
      <FilePick ads s={s} label={tr('বিজ্ঞাপনের ভিডিও বা ছবি')} kinds={['video', 'image']} value={id} onChange={setId} />
      <button type="button" className="btn pri full" disabled={!m} data-testid="ad-break" onClick={() => m && (adBreak(s, { media: m }), onDone())}>{tr('লাল দাগে বিরতি বসান')}</button>
      <div className="f">
        <div className="f-top">{tr('অথবা নিজেদের প্রচার')}</div>
        <div className="chips">
          {HOUSE_ADS.map((h) => (
            <button key={h.id} type="button" className="btn sm" title={tr(h.hint)} onClick={() => (adBreak(s, { house: h.id }), onDone())}>
              {tr(h.name)}
            </button>
          ))}
        </div>
      </div>
    </>
  )
}

function Tidy({ s }: { s: Studio }) {
  const [byItself, setByItself] = useState(autoTidy)
  const [o, setO] = useState<TidyOptions>({ quiet: true, jumps: true, colour: true, level: true })
  const [busy, setBusy] = useState(false)
  const set = (d: Partial<TidyOptions>) => setO({ ...o, ...d })
  return (
    <>
      <p className="hint">{tr('কাঁচা ভিডিও দিয়ে একবার চাপুন। পছন্দ না হলে এক চাপে আগের অবস্থায় ফেরা যায়।')}</p>
      <Toggle label={tr('নীরব ফাঁক বাদ')} value={o.quiet} onChange={(quiet) => set({ quiet })} />
      <Toggle label={tr('জাম্প কাট ঢাকা')} value={o.jumps} onChange={(jumps) => set({ jumps })} />
      <Toggle label={tr('আলো ও রং ঠিক')} value={o.colour} onChange={(colour) => set({ colour })} />
      <Toggle label={tr('কণ্ঠ সমান মাত্রায়')} value={o.level} onChange={(level) => set({ level })} />
      <button
        type="button"
        className="btn pri full"
        data-testid="tidy"
        disabled={busy || !Object.values(o).some(Boolean)}
        onClick={() => {
          setBusy(true)
          void s.work(tr('ভিডিও গোছানো হচ্ছে'), async (at, signal) => void (await tidyUp(s, o, at, signal))).finally(() => setBusy(false))
        }}
      >
        {busy ? tr('গোছানো হচ্ছে…') : tr('গুছিয়ে দিন')}
      </button>
      <Toggle label={tr('প্রতিনিধির ভিডিও এলে নিজেই গোছাবে')} value={byItself} onChange={(v) => (setAutoTidy(v), setByItself(v))} hint={tr('ভিডিও নিউজের “Edit in Studio” চাপলে নীরব ফাঁক, আলো, কণ্ঠ, নামের পট্টি ও ★ প্রিসেট বসে যাবে')} />
    </>
  )
}

/** r76 */
function VoiceFit({ s }: { s: Studio }) {
  const project = useStudio(s, (x) => x.project)
  const list = voicesIn(project.clips)
  const [id, setId] = useState('')
  const [busy, setBusy] = useState(false)
  const v = list.find((c) => c.id === id) ?? [...list].sort((a, b) => b.dur - a.dur)[0]
  return (
    <>
      <p className="hint">{tr('মূল সারিতে ছবি বা ভিডিওগুলো ক্রমে সাজান, একটি ভয়েস দিন, তারপর চাপুন। কথার বিরতিতে দৃশ্য বদলাবে, ওপরের লেখাগুলোও সাথে সরবে।')}</p>
      {!list.length && <p className="hint">{tr('টাইমলাইনে এখনো কোনো ভয়েস নেই। “শব্দ” ট্যাবে রেকর্ড করুন, বা শব্দের ফাইল দিন।')}</p>}
      {list.length > 1 && <Pick label={tr('কোন ভয়েস')} value={v!.id} options={list.map((c) => ({ id: c.id, name: `${project.media.find((m) => m.id === c.media)?.name ?? ''} (${clock(c.dur)})` }))} onChange={setId} />}
      <button
        type="button"
        className="btn pri full"
        data-testid="voice-fit"
        disabled={!v || busy}
        onClick={() => {
          setBusy(true)
          void s.work(tr('ভয়েসের বিরতি খোঁজা হচ্ছে'), (at, signal) => fitToVoice(s, v!.id, at, signal)).finally(() => setBusy(false))
        }}
      >
        {tr('ভয়েসের সাথে মিলিয়ে দিন')}
      </button>
    </>
  )
}

function Jumps({ s }: { s: Studio }) {
  const [zoom, setZoom] = useState(1.12)
  const n = useStudio(s, (x) => hideJumps(x.project).n)
  return (
    <>
      <p className="hint">{n ? tr('{0}টি জোড়ায় একই ভিডিও কেটে জোড়া লেগেছে।', bn(n)) : tr('একই ভিডিওর মাঝখান কেটে বাদ দেওয়া কোনো জোড়া এখন নেই। আগে কাটুন, তারপর এখানে আসুন।')}</p>
      <Range label={tr('কতটা কাছে')} value={zoom} min={1.06} max={1.3} step={0.02} show={(v) => `${bn(Math.round(v * 100))}%`} onChange={setZoom} reset={1.12} />
      <button
        type="button"
        className="btn pri full"
        disabled={!n}
        data-testid="jumps"
        onClick={() => {
          s.edit((p) => hideJumps(p, zoom).project)
          s.notify({ text: tr('জোড়াগুলো ঢাকা হয়েছে।'), action: { label: tr('ফিরিয়ে আনুন'), run: () => s.undo() } })
        }}
      >{tr('জোড়াগুলো ঢেকে দিন')}</button>
    </>
  )
}

function Versions({ s }: { s: Studio }) {
  const [list, setList] = useState<Version[] | null>(null)
  const [name, setName] = useState('')
  useEffect(() => {
    let on = true
    void listVersions(s.dir).then((l) => on && setList(l))
    return () => void (on = false)
  }, [s])
  const bad = () => s.notify({ text: tr('সংস্করণ রাখা গেল না। ফোল্ডারে জায়গা ও অনুমতি আছে কি না দেখুন।'), bad: true })
  const when = (t: number) => new Date(t).toLocaleString(getLang() === 'en' ? 'en-GB' : 'bn-BD', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
  return (
    <>
      <p className="hint">{tr('প্রজেক্ট খুললে আগের অবস্থা নিজে রাখা হয়। বড় বদলের আগে নিজেও নাম দিয়ে রাখতে পারেন। ভিডিও ফাইল নকল হয় না।')}</p>
      <Txt label={tr('নাম')} value={name} onChange={setName} />
      <button
        type="button"
        className="btn pri full"
        data-testid="version-save"
        onClick={() =>
          void keepVersion(s.dir, s.p, name.trim() || s.p.name, false).then((l) => {
            if (l) setList(l)
            setName('')
            s.notify({ text: l ? tr('এই অবস্থাটি রাখা হয়েছে।') : tr('টাইমলাইনে এখনো কিছু নেই।') })
          }, bad)
        }
      >{tr('এখনকার অবস্থা রাখুন')}</button>
      {list && !list.length && <p className="hint">{tr('এখনো কোনো আগের সংস্করণ নেই।')}</p>}
      <ul className="vers" data-testid="versions">
        {list?.map((v) => (
          <li key={v.at}>
            <span>
              <b>{v.name || tr('খোলার সময়')}</b>
              <small>{when(v.at)} · {digits(clock(projectEnd(v.project)))}</small>
            </span>
            <button
              type="button"
              className="btn sm"
              onClick={() => {
                // files added since stay in the project
                s.edit((p) => ({ ...v.project, id: p.id, name: p.name, media: [...p.media, ...v.project.media.filter((m) => !p.media.some((x) => x.id === m.id))] }))
                s.notify({ text: tr('আগের অবস্থা ফিরে এসেছে।'), action: { label: tr('ফিরিয়ে আনুন'), run: () => s.undo() } })
              }}
            >{tr('এতে ফিরুন')}</button>
            <IBtn n="trash" s={14} label={tr('{0}: মুছুন', v.name || when(v.at))} onClick={() => void dropVersion(s.dir, v.at).then(setList, bad)} />
          </li>
        ))}
      </ul>
    </>
  )
}

function Follow({ s }: { s: Studio }) {
  const [busy, setBusy] = useState(false)
  const has = useStudio(s, (x) => x.project.clips.some((c) => c.follow))
  const long = useStudio(s, (x) => projectEnd(x.project))
  return (
    <>
      <p className="hint">{tr('আগে ক্যানভাস ৯:১৬ বা ১:১ করুন। এরপর ভিডিওটি একবার দেখে মুখ ও নড়াচড়া কোথায় তা বের করা হয়। কাজটি আপনার কম্পিউটারেই হয়।')}</p>
      <button
        type="button"
        className="btn pri full"
        disabled={busy || !long}
        data-testid="follow"
        onClick={() => {
          setBusy(true)
          void s.work(tr('মানুষ কোথায় দেখা হচ্ছে'), (at, signal) => followPeople(s, at, signal)).finally(() => setBusy(false))
        }}
      >
        {busy ? tr('দেখা হচ্ছে…') : tr('অনুসরণ চালু করুন')}
      </button>
      {has && (
        <button type="button" className="btn full" onClick={() => s.edit((p) => ({ ...p, clips: p.clips.map((c) => (c.follow ? { ...c, follow: undefined } : c)) }))}>{tr('অনুসরণ বন্ধ করুন')}</button>
      )}
    </>
  )
}

/** Pictures (or videos) of the project to tick, in the order they were ticked. */
export function PickMany({ s, kinds, ids, set, max }: { s: Studio; kinds: ('image' | 'video')[]; ids: string[]; set: (ids: string[]) => void; max: number }) {
  const all = useStudio(s, (x) => x.project.media)
  const strips = useStudio(s, (x) => x.strips)
  const missing = useStudio(s, (x) => x.missing)
  const pick = useRef<HTMLInputElement>(null)
  const [open, setOpen] = useState(false)
  const list = all.filter((m) => (m.kind === 'image' || m.kind === 'video') && kinds.includes(m.kind) && !missing.has(m.id))
  const latest = useRef(ids)
  latest.current = ids
  const add = (id: string) => !latest.current.includes(id) && set([...latest.current, id].slice(-max))
  return (
    <>
      <div className="two">
        <button type="button" className="btn sm" onClick={() => pick.current?.click()}>
          <Ic n="plus" s={14} />{' '}{tr('ফাইল দিন')}</button>
        <button type="button" className="btn sm" onClick={() => setOpen(true)}>
          <Ic n="gallery" s={14} />{' '}{tr('গ্যালারি')}</button>
      </div>
      <input
        ref={pick}
        type="file"
        hidden
        multiple
        data-testid="many-input"
        accept={kinds.map((k) => `${k}/*`).join(',')}
        onChange={(e) => {
          const files = [...(e.target.files ?? [])]
          e.target.value = ''
          void (async () => {
            for (const f of files) {
              const m = await s.takeOne(f, kinds)
              if (m) add(m.id)
            }
          })()
        }}
      />
      {open && <Gallery s={s} kinds={kinds} ads={false} onPick={(m) => add(m.id)} onClose={() => setOpen(false)} />}
      <div className="picks" data-testid="picks">
        {list.map((m) => {
          const n = ids.indexOf(m.id)
          return (
            <button key={m.id} type="button" title={m.name} aria-label={m.name} aria-pressed={n >= 0} className={n >= 0 ? 'on' : ''} onClick={() => (n >= 0 ? set(ids.filter((x) => x !== m.id)) : add(m.id))}>
              <i style={strips[m.id] ? { backgroundImage: `url(${strips[m.id].url})`, backgroundSize: 'cover' } : undefined} />
              {n >= 0 && <b>{bn(n + 1)}</b>}
            </button>
          )
        })}
      </div>
    </>
  )
}

function Slides({ s, onDone }: { s: Studio; onDone: () => void }) {
  const [ids, set] = useState<string[]>([])
  const [sec, setSec] = useState(3.5)
  const [trans, setTrans] = useState<TransId>('x-fade')
  const [move, setMove] = useState(true)
  const [at, setAt] = useState<'end' | 'playhead'>('end')
  return (
    <>
      <p className="hint">{tr('যে ক্রমে ছবি চাপবেন সে ক্রমেই আসবে।')}</p>
      <PickMany s={s} kinds={['image']} ids={ids} set={set} max={40} />
      <Range label={tr('প্রতিটি ছবি')} value={sec} min={1} max={10} step={0.5} show={(v) => tr('{0} সে.', bn(v, 1))} onChange={setSec} reset={3.5} />
      <Pick label={tr('ছবির মাঝে')} value={trans} options={ALL_TRANS} onChange={setTrans} />
      <Toggle label={tr('ছবি ধীরে নড়বে')} value={move} onChange={setMove} />
      <Seg
        label={tr('কোথায় বসবে')}
        value={at}
        options={[
          { id: 'end', name: tr('ভিডিওর শেষে') },
          { id: 'playhead', name: tr('লাল দাগে') },
        ]}
        onChange={setAt}
      />
      <button type="button" className="btn pri full" disabled={!ids.length} data-testid="slides-make" onClick={() => slideshow(s, ids, { sec, trans, move, at }) && (set([]), onDone())}>
        {ids.length ? tr('{0}টি ছবি বসান ({1} সে.)', bn(ids.length), bn(ids.length * sec, 1)) : tr('আগে ছবি বাছুন')}
      </button>
    </>
  )
}

function Split({ s, onDone }: { s: Studio; onDone: () => void }) {
  const [layout, setLayout] = useState<SplitId>('side')
  const [ids, set] = useState<string[]>([])
  const [dur, setDur] = useState(8)
  const [sound, setSound] = useState(0)
  const [gap, setGap] = useState(true)
  const L = SPLITS.find((x) => x.id === layout)!
  return (
    <>
      <div className="splits" role="group" aria-label={tr('সাজানোর ধরন')}>
        {SPLITS.map((x) => (
          <button key={x.id} type="button" className={x.id === layout ? 'on' : ''} aria-pressed={x.id === layout} onClick={() => (setLayout(x.id), set(ids.slice(0, x.n)), setSound(0))} data-testid={`split-${x.id}`}>
            <i>
              {x.boxes.map(([a, b, w, h], i) => (
                <u key={i} style={{ left: `${a * 100}%`, top: `${b * 100}%`, width: `${w * 100}%`, height: `${h * 100}%` }} />
              ))}
            </i>
            {tr(x.name)}
          </button>
        ))}
      </div>
      <p className="hint">{tr('{0}টি ভিডিও বা ছবি বাছুন। লাল দাগ থেকে বসবে, পরে প্রতিটি আলাদা সরানো যায়।', bn(L.n))}</p>
      <PickMany s={s} kinds={['video', 'image']} ids={ids} set={set} max={L.n} />
      <Range label={tr('কতক্ষণ থাকবে')} value={dur} min={1} max={60} step={0.5} show={(v) => tr('{0} সে.', bn(v, 1))} onChange={setDur} reset={8} />
      <Seg label={tr('কার শব্দ শোনা যাবে')} value={String(sound)} options={[...Array.from({ length: L.n }, (_, i) => ({ id: String(i), name: bn(i + 1) })), { id: '-1', name: tr('কারও না') }]} onChange={(v) => setSound(Number(v))} />
      <Toggle label={tr('মাঝে ফাঁক')} value={gap} onChange={setGap} />
      <button type="button" className="btn pri full" disabled={ids.length < L.n} data-testid="split-make" onClick={() => splitScreen(s, layout, ids, { dur, sound, gap }) && (set([]), onDone())}>{tr('এক পর্দায় বসান')}</button>
    </>
  )
}

function Level({ s }: { s: Studio }) {
  return (
    <>
      <p className="hint">{tr('প্রতিটি ক্লিপের আওয়াজ মেপে কাছাকাছি মাত্রায় আনে। মিউজিক ও ইফেক্টে হাত দেয় না।')}</p>
      <button type="button" className="btn pri full" data-testid="level" onClick={() => levelVoices(s)}>
        <Ic n="sound" s={16} />{' '}{tr('সব কণ্ঠ সমান করুন')}</button>
    </>
  )
}
