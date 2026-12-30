/** r71 — "কল রেকর্ড": a recorded call of two people becomes a video; and its settings afterwards. */
import { useEffect, useRef, useState } from 'react'
import { drawCall } from '../call/draw'
import { CALL_BGS, CALL_STYLES, CALL_WAVES, markTurn, newCall, newCaller, turnAt, type CallData, type Caller, type CallStyle, type CallTalk, type CallWave, type Who } from '../call/data'
import { listen, makeCall, pourLines, setCall, setTalk, setTurns, trust } from '../call/make'
import { canvasOf, mediaOf, onTrack, mainTrack, type Clip } from '../model'
import { useStudio, type Studio } from '../store'
import { bn, clock, Colour, FilePick, Ic, Pick, Range, Sec, Seg, Toggle, Txt } from './bits'
import { digits, tr } from '../i18n'

/** A made-up exchange, so a style can be seen before there is a recording. */
const SAMPLE: CallTalk = {
  levels: Array.from({ length: 120 }, (_, i) => String.fromCharCode(48 + Math.round(63 * (0.35 + 0.5 * Math.abs(Math.sin(i * 0.9) * Math.cos(i * 0.37)))))).join(''),
  turns: [{ t: 0, who: 1, text: '' }, { t: 1.6, who: 0, text: '' }, { t: 3.4, who: 1, text: '' }, { t: 5, who: 0, text: '' }],
  how: 'channels',
  sure: 1,
}

function Styles({ s, d, onPick }: { s: Studio; d: CallData; onPick: (id: CallStyle, bg: string) => void }) {
  const canvas = useStudio(s, (x) => x.project.canvas)
  const box = useRef<HTMLDivElement>(null)
  const { w, h } = canvasOf(canvas)
  const look = JSON.stringify([d.a, d.b, d.wave, d.waveAt, canvas])
  useEffect(() => {
    let live = true
    let n = 0
    const paint = () => {
      if (!live || !box.current) return
      let wait = false
      for (const cv of box.current.querySelectorAll('canvas')) {
        const st = CALL_STYLES.find((x) => x.id === cv.dataset.style)!
        const g = cv.getContext('2d')!
        const photo = (id: string) => {
          const p = s.bank.image(id)
          if (!p) wait = true
          return p
        }
        drawCall(g, { x: 0, y: 0, w: cv.width, h: cv.height }, { c: { ...d, style: st.id, bg: st.bg, title: '', kicker: '', note: '', a: { ...d.a, name: d.a.name || 'প্রথম জন', role: '' }, b: { ...d.b, name: d.b.name || 'দ্বিতীয় জন', role: '' } }, talk: SAMPLE, T: 6.3, t: 6, dur: 12, total: 12, photo })
      }
      // photographs are decoded a moment later
      if (wait && n++ < 8) setTimeout(paint, 250)
    }
    const t = setTimeout(paint, 120)
    return () => {
      live = false
      clearTimeout(t)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [look, s])
  const k = 260 / Math.max(w, h)
  return (
    <div className="cstyles" ref={box} role="group" aria-label={tr('স্টাইল')}>
      {CALL_STYLES.map((x) => (
        <button key={x.id} type="button" className={d.style === x.id ? 'on' : ''} aria-pressed={d.style === x.id} title={tr(x.hint)} onClick={() => onPick(x.id, x.bg)} data-testid={`call-${x.id}`}>
          <canvas data-style={x.id} width={Math.round(w * k)} height={Math.round(h * k)} />
          <b>{tr(x.name)}</b>
        </button>
      ))}
    </div>
  )
}

function Person({ s, label, v, set }: { s: Studio; label: string; v: Caller; set: (d: Partial<Caller>, key?: string) => void }) {
  const api = s.shared.api
  const known = [...(api?.people ?? []), ...(api?.reporters ?? [])]
  return (
    <div className="caller" style={{ borderColor: v.color }}>
      <h4>{label}</h4>
      <Txt label={tr('নাম')} value={v.name} onChange={(name) => set({ name }, 'n')} />
      <Txt label={tr('পরিচয়')} value={v.role} onChange={(role) => set({ role }, 'r')} />
      {known.length > 0 && <Pick label={tr('সেভ করা নাম')} value="" options={[{ id: '', name: 'তালিকা থেকে নিন' }, ...known.map((p, i) => ({ id: String(i), name: p.name }))]} onChange={(i) => i && set({ name: known[Number(i)].name, role: known[Number(i)].role })} />}
      <FilePick s={s} label={tr('ছবি')} kinds={['image']} value={v.photo} empty={tr('ছবি নেই, ছায়ামূর্তি')} onChange={(photo) => set({ photo })} />
      <details>
        <summary>{tr('ছবির জায়গা, রং ও পরিচয় গোপন')}</summary>
        {v.photo && (
          <>
            <Range label={tr('ডানে-বাঁয়ে')} value={v.x} min={0} max={1} onChange={(x) => set({ x }, 'x')} reset={0.5} />
            <Range label={tr('ওপরে-নিচে')} value={v.y} min={0} max={1} onChange={(y) => set({ y }, 'y')} reset={0.35} />
            <Range label={tr('কাছে')} value={v.z} min={1} max={3} onChange={(z) => set({ z }, 'z')} reset={1} />
          </>
        )}
        <Colour label={tr('রং')} value={v.color} onChange={(color) => set({ color }, 'c')} />
        <Toggle label={tr('মুখ ঝাপসা থাকবে')} hint={tr('কণ্ঠ বদলায় না, তাই চেনা যেতে পারে')} value={v.hide} onChange={(hide) => set({ hide })} />
      </details>
    </div>
  )
}

export function CallMaker({ s, onDone }: { s: Studio; onDone: () => void }) {
  const project = useStudio(s, (x) => x.project)
  const [rec, setRec] = useState(() => project.media.find((m) => m.kind === 'audio')?.id ?? '')
  const [d, setD] = useState<CallData>(() => newCall({ title: project.source?.title ?? '' }))
  const [busy, setBusy] = useState(false)
  const up = (x: Partial<CallData>) => setD((v) => ({ ...v, ...x }))
  const m = project.media.find((x) => x.id === rec)
  return (
    <div className="quick">
      <p className="hint">{tr('দুজনের কলের রেকর্ড আর দুটি ছবি দিন। কে কখন বলছেন তা শুনে নিজে ধরা হবে, তাঁর দিকে আলো পড়বে, শব্দের ঢেউ কথার সাথে চলবে। রেকর্ড কম্পিউটারেই থাকে, কোথাও পাঠানো হয় না।')}</p>
      <section>
        <h3>{tr('১. কল রেকর্ড')}</h3>
        <FilePick s={s} label={tr('রেকর্ডের ফাইল (MP3, M4A, WAV বা ভিডিও)')} kinds={['audio', 'video']} value={rec} onChange={setRec} />
        {m && !m.hasAudio && <p className="hint err">{tr('এই ফাইলে শব্দ নেই।')}</p>}
      </section>
      <section>
        <h3>{tr('২. দুজন')}</h3>
        <Person s={s} label={tr('বাঁ পাশে')} v={d.a} set={(x) => setD((v) => ({ ...v, a: { ...v.a, ...x } }))} />
        <Person s={s} label={tr('ডান পাশে')} v={d.b} set={(x) => setD((v) => ({ ...v, b: { ...v.b, ...x } }))} />
      </section>
      <section>
        <h3>{tr('৩. স্টাইল')}</h3>
        <Styles s={s} d={d} onPick={(style, bg) => up({ style, bg })} />
        <Look d={d} up={up} />
        <Txt label={tr('শিরোনাম')} value={d.title} onChange={(title) => up({ title })} />
      </section>
      {onTrack(project, mainTrack(project).id).length > 0 && <p className="hint">{tr('মূল সারিতে যা আছে তার শেষে বসবে।')}</p>}
      <button
        type="button"
        className="btn pri full go"
        disabled={busy || !m?.hasAudio}
        data-testid="call-make"
        onClick={() => {
          setBusy(true)
          void s.work(tr('কলটি শোনা হচ্ছে'), (at, signal) => makeCall(s, rec, d, at, signal).then(onDone)).finally(() => setBusy(false))
        }}
      >
        <Ic n="wand" s={16} /> {m?.hasAudio ? tr('কলের ভিডিও বানান ({0})', clock(m.duration)) : tr('আগে রেকর্ডের ফাইল দিন')}
      </button>
    </div>
  )
}

function Look({ d, up }: { d: CallData; up: (x: Partial<CallData>, key?: string) => void }) {
  return (
    <>
      <Pick<CallWave> label={tr('শব্দের ঢেউ')} value={d.wave} options={CALL_WAVES} onChange={(wave) => up({ wave })} />
      <Seg
        label={tr('ঢেউ কোথায়')}
        value={d.waveAt}
        options={[
          { id: 'mid', name: tr('মাঝে') },
          { id: 'low', name: tr('নিচে') },
        ]}
        onChange={(waveAt) => up({ waveAt })}
      />
      <Range label={tr('বক্তার দিকে আলো')} value={d.light} min={0} max={1} show={(v) => `${bn(v * 100)}%`} onChange={(light) => up({ light }, 'li')} reset={0.8} />
    </>
  )
}

const PAGE = 30
export function CallPane({ s, c }: { s: Studio; c: Clip }) {
  const project = useStudio(s, (x) => x.project)
  const m = mediaOf(project, c)
  const d = c.call!
  const talk = m?.talk
  const up = (x: Partial<CallData>, key = '') => setCall(s, c, x, key)
  const [page, setPage] = useState(0)
  const [paste, setPaste] = useState<string | null>(null)
  const [now, setNow] = useState(-1)
  const turns = talk?.turns ?? []
  useEffect(() => {
    if (!talk) return
    const see = (t: number) => setNow(t >= c.start && t < c.start + c.dur ? turnAt(talk.turns, c.in + (t - c.start) * c.speed) : -1)
    see(s.player.time)
    return s.player.onTime(see)
  }, [s, talk, c.start, c.dur, c.in, c.speed])
  const names = [d.a.name || tr('বাঁ পাশের জন'), d.b.name || tr('ডান পাশের জন')]
  const src = () => c.in + (s.player.time - c.start) * c.speed
  const inside = () => s.player.time >= c.start - 0.01 && s.player.time < c.start + c.dur
  const mark = (who: Who) => (inside() ? setTurns(s, m!.id, (t) => markTurn(t, src(), who)) : s.notify({ text: tr('লাল দাগ এই কলের ওপর রাখুন।') }))
  const go = (t: number) => {
    // a call cut in pieces: the piece that holds this moment
    const x = s.p.clips.find((q) => q.media === c.media && q.call && t >= q.in - 0.01 && t < q.in + q.dur * q.speed)
    if (!x) return s.notify({ text: tr('এই অংশটি কেটে বাদ দেওয়া হয়েছে।') })
    s.player.seek(x.start + Math.max(0, t - x.in) / x.speed + 0.01)
    void s.player.play()
  }
  return (
    <>
      <Sec title={tr('স্টাইল')}>
        <Styles s={s} d={d} onPick={(style, bg) => up({ style, bg })} />
        <Look d={d} up={up} />
        <div className="f">
          <div className="f-top">{tr('পেছনের রং')}</div>
          <div className="sw">
            {CALL_BGS.map((x) => (
              <button key={x} type="button" style={{ background: x }} aria-label={tr('রং {0}', x)} aria-pressed={d.bg === x} className={d.bg === x ? 'on' : ''} onClick={() => up({ bg: x })} />
            ))}
          </div>
        </div>
      </Sec>
      {talk && (
        <Sec title={tr('কে কখন বলছেন')}>
          <p className="hint">{trust(talk)}</p>
          <div className="f-top">{tr('চালিয়ে শুনুন, বক্তা বদলালেই তাঁর নাম চাপুন')}</div>
          <div className="marks3">
            {([0, 1, 2] as const).map((w) => (
              <button key={w} type="button" className="btn sm" onClick={() => mark(w)} data-testid={`mark-${w}`}>
                <i style={{ background: w === 2 ? `linear-gradient(90deg, ${d.a.color} 50%, ${d.b.color} 50%)` : w ? d.b.color : d.a.color }} />
                {w === 2 ? tr('দুজনই') : names[w]}
              </button>
            ))}
          </div>
          <div className="two">
            <button type="button" className="btn sm" onClick={() => setTurns(s, m!.id, (t) => t.map((x) => ({ ...x, who: x.who === 2 ? 2 : x.who ? 0 : 1 })))} data-testid="call-swap">
              <Ic n="trans" s={14} />{' '}{tr('দুজন উল্টো হয়েছে')}</button>
            <button type="button" className="btn sm" onClick={() => setPaste(paste === null ? '' : null)} data-testid="call-paste">
              <Ic n="text" s={14} />{' '}{tr('কথাগুলো একসাথে বসান')}</button>
          </div>
          {paste !== null && (
            <>
              <Txt label={tr('পুরো কথোপকথন')} rows={6} value={paste} onChange={setPaste} hint={tr('এক লাইনে একজনের কথা। লাইনের শুরুতে “নাম:” বা “ক:” “খ:” থাকলে তাঁর পালায় বসবে।')} />
              <button
                type="button"
                className="btn full"
                disabled={!paste.trim()}
                onClick={() => {
                  const r = pourLines(turns, paste, [d.a.name, d.b.name])
                  setTurns(s, m!.id, () => r.turns)
                  setPaste(null)
                  s.notify({ text: r.left ? digits(tr('{0}টি লাইনের জন্য পালা পাওয়া যায়নি। তালিকা মিলিয়ে নিন।', r.left)) : tr('কথাগুলো বসেছে। চালিয়ে মিলিয়ে নিন।'), action: { label: tr('ফিরিয়ে আনুন'), run: () => s.undo() } })
                }}
              >{tr('পালা অনুযায়ী বসান')}</button>
            </>
          )}
          <Toggle label={tr('কথাগুলো পর্দায় দেখাবে')} value={d.lines} onChange={(lines) => up({ lines })} />
          <ol className="turns" data-testid="turns">
            {turns.slice(page * PAGE, page * PAGE + PAGE).map((x, j) => {
              const i = page * PAGE + j
              return (
                <li key={i} className={i === now ? 'now' : ''} style={{ borderColor: x.who === 2 ? '#94A3B8' : x.who ? d.b.color : d.a.color }}>
                  <button type="button" className="ib" aria-label={tr('{0} থেকে শুনুন', clock(x.t))} onClick={() => go(x.t)}>
                    <Ic n="play" s={13} fill />
                  </button>
                  <time>{clock(x.t)}</time>
                  <button type="button" className="who" title={tr('চাপলে বক্তা বদলায়')} onClick={() => setTurns(s, m!.id, (t) => t.map((q, k) => (k === i ? { ...q, who: ((q.who + 1) % 3) as Who } : q)))}>{x.who === 2 ? tr('দুজনই') : names[x.who]}</button>
                  {i > 0 && (
                    <button type="button" className="ib" title={tr('আগের জনের কথার সাথে জোড়া দিন')} aria-label={tr('আগের জনের কথার সাথে জোড়া দিন')} onClick={() => setTurns(s, m!.id, (t) => t.filter((_, k) => k !== i))}>
                      <Ic n="trash" s={13} />
                    </button>
                  )}
                  <input type="text" value={x.text} aria-label={tr('কী বলছেন')} placeholder={tr('কী বলছেন (ঐচ্ছিক)')} onChange={(e) => setTurns(s, m!.id, (t) => t.map((q, k) => (k === i ? { ...q, text: e.target.value } : q)), `t${i}`)} />
                </li>
              )
            })}
          </ol>
          {turns.length > PAGE && (
            <div className="two">
              <button type="button" className="btn sm" disabled={!page} onClick={() => setPage(page - 1)}>{tr('আগের')}</button>
              <button type="button" className="btn sm" disabled={(page + 1) * PAGE >= turns.length} onClick={() => setPage(page + 1)}>{tr('পরের ({0}টির মধ্যে)', bn(turns.length))}</button>
            </div>
          )}
        </Sec>
      )}
      <Sec title={tr('দুজনের ছবি ও নাম')} open={false}>
        <Person s={s} label={tr('বাঁ পাশে')} v={d.a} set={(x, k) => up({ a: { ...d.a, ...x } }, k && `a${k}`)} />
        <Person s={s} label={tr('ডান পাশে')} v={d.b} set={(x, k) => up({ b: { ...d.b, ...x } }, k && `b${k}`)} />
        <button type="button" className="btn sm" onClick={() => up({ a: { ...d.b, color: d.a.color }, b: { ...d.a, color: d.b.color } })}>{tr('ছবি ও নাম পাশ বদলান')}</button>
        <button type="button" className="btn sm" onClick={() => up({ a: { ...d.a, color: newCaller('#38BDF8').color }, b: { ...d.b, color: '#FFC20E' } })}>{tr('রং আগের মতো')}</button>
      </Sec>
      <Sec title={tr('শিরোনাম ও তথ্য')}>
        <Txt label={tr('ছোট ট্যাগ')} value={d.kicker} onChange={(kicker) => up({ kicker }, 'k')} />
        <Txt label={tr('শিরোনাম')} rows={2} value={d.title} onChange={(title) => up({ title }, 't')} />
        <Txt label={tr('নিচের ছোট লেখা')} value={d.note} onChange={(note) => up({ note }, 'o')} placeholder={tr('যেমন: রেকর্ডটি স্বাধীনভাবে যাচাই করা যায়নি')} />
        <Toggle label={tr('সময় ও চলার দাগ')} value={d.player} onChange={(player) => up({ player })} />
      </Sec>
      <button
        type="button"
        className="btn sm full"
        onClick={() =>
          void s.work(tr('কলটি শোনা হচ্ছে'), async (at, signal) => {
            const t = await listen(s, m!.id, at, signal)
            setTalk(s, m!.id, t)
            s.notify({ text: trust(t), action: { label: tr('ফিরিয়ে আনুন'), run: () => s.undo() } })
          })
        }
      >{tr('আবার শুনে নতুন করে ভাগ করুন')}</button>
    </>
  )
}
