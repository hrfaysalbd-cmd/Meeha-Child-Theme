/** r66 — the studio's screen: top bar, library, picture, settings, timeline. On a phone the library and settings are sheets. */
import { useCallback, useEffect, useRef, useState } from 'react'
import { channel, getSet } from '../../lib/studioInbox'
import { addBleep, trimHere } from '../actions'
import { takeCards } from '../cards'
import { clipEnd, missingUsed, projectEnd } from '../model'
import { useStudio, type Studio } from '../store'
import { bn, IBtn, Ic, LangBtn, Modal } from './bits'
import { Export } from './Export'
import { Gallery } from './Gallery'
import { Inspector } from './Inspector'
import { LIB_TABS, Library, type LibTab } from './Library'
import { MissingDialog } from './Missing'
import { Palette } from './Palette'
import { SavePreset } from './Presets'
import { RenderChip, Renders } from './Renders'
import { desk, download } from '../desk'
import { Stage, Transport } from './Stage'
import { ThumbSettings, ThumbStage, useThumb } from './ThumbTab'
import { Timeline } from './Timeline'
import type { ToolId } from './Tools'
import { tr } from '../i18n'

const useNarrow = () => {
  const q = '(max-width: 900px)'
  const [v, set] = useState(() => matchMedia(q).matches)
  useEffect(() => {
    const m = matchMedia(q)
    const f = () => set(m.matches)
    m.addEventListener('change', f)
    return () => m.removeEventListener('change', f)
  }, [])
  return v
}

export function Editor({ s, light, onLight, onHome }: { s: Studio; light: boolean; onLight: () => void; onHome: (make?: boolean) => void }) {
  const project = useStudio(s, (x) => x.project)
  const missing = useStudio(s, (x) => x.missing)
  const sel = useStudio(s, (x) => x.sel)
  const save = useStudio(s, (x) => x.save)
  const backed = useStudio(s, (x) => x.backedUp)
  const jobs = useStudio(s, (x) => x.jobs)
  const notice = useStudio(s, (x) => x.notice)
  const auto = useStudio(s, (x) => x.auto)
  const narrow = useNarrow()
  const [tab, setTab] = useState<LibTab>(() => (s.quick ? 'quick' : 'media'))
  const [sheet, setSheet] = useState<'lib' | 'insp' | null>(null)
  const [dialog, setDialog] = useState<'export' | 'lost' | 'help' | 'preset' | 'gallery' | 'find' | 'renders' | null>(null)
  const [focusText, setFocusText] = useState(0)
  const [safe, setSafe] = useState(() => localStorage.getItem('meeha-studio3:safe') === '1')
  const [tool, setTool] = useState<{ id: ToolId; n: number } | null>(null)
  const thumbing = tab === 'thumb'
  const thumb = useThumb(s, thumbing)
  const [tlH, setTlH] = useState(() => Number(localStorage.getItem('meeha-studio3:tl')) || 300)
  const lost = missingUsed(project, missing)

  useEffect(() => {
    document.title = tr('{0} · ভিডিও স্টুডিও', project.name)
  }, [project.name])
  // r75: the carousel and photocard studios, in other tabs, may add to the project that is open here
  useEffect(() => {
    const here = () => c.say({ t: 'here', id: s.p.id, name: s.p.name })
    const c = channel((m) => {
      if (m.t === 'who') here()
      if (m.t !== 'add' || m.to !== s.p.id) return
      const id = m.set
      void getSet(id)
        .then((x) => {
          if (!x) throw new Error(tr('ছবিগুলো আনা গেল না।'))
          return takeCards(s, x, 'end')
        })
        .then(
          () => c.say({ t: 'added', to: s.p.id, set: id }),
          (e: unknown) => c.say({ t: 'added', to: s.p.id, set: id, error: e instanceof Error ? e.message : tr('ছবিগুলো আনা গেল না।') }),
        )
    })
    here()
    const gone = () => c.say({ t: 'gone', id: s.p.id })
    window.addEventListener('pagehide', gone)
    return () => {
      window.removeEventListener('pagehide', gone)
      gone()
      c.close()
    }
  }, [s, project.name])
  // lost files are the first thing to deal with when a project opens
  const [asked, setAsked] = useState(false)
  useEffect(() => {
    if (lost.length && !asked) {
      setAsked(true)
      setDialog('lost')
    }
  }, [lost.length, asked])
  useEffect(() => {
    if (!notice || notice.bad || notice.keep) return
    const t = setTimeout(() => s.notify(null), notice.action ? 9000 : 5000)
    return () => clearTimeout(t)
  }, [notice, s])
  useEffect(() => {
    if (!sel.length && sheet === 'insp' && !thumbing) setSheet(null)
  }, [sel.length, sheet, thumbing])

  // r76: a video made behind the editor is ready: told here, with its download
  useEffect(
    () =>
      desk.onDone((j) => {
        if (document.querySelector('.st3 dialog[open] [data-testid="export-running"], .st3 dialog[open] [data-testid="export-video"]') && j.folder === s.folder) return
        s.notify(j.state === 'done' ? { text: tr('“{0}” তৈরি হয়েছে।', j.project.name), keep: true, action: { label: desk.auto(j.mode) ? tr('দেখুন') : tr('ডাউনলোড'), run: () => (desk.auto(j.mode) ? setDialog('renders') : j.made.forEach(download)) } } : { text: tr('“{0}” তৈরি হয়নি: {1}', j.project.name, j.error), bad: true })
      }),
    [s],
  )

  const editText = useCallback(() => {
    setFocusText((n) => n + 1)
    if (matchMedia('(max-width: 900px)').matches) setSheet('insp')
  }, [])

  const held = useRef<number | null>(null)
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (t.closest('input:not([type=range]):not([type=checkbox]), textarea, select, dialog') || dialog) return
      const mod = e.ctrlKey || e.metaKey
      const k = e.key.toLowerCase()
      // Space on a focused button would press it as well
      const code = e.code
      const go = (fn: () => void) => {
        e.preventDefault()
        fn()
      }
      const nudge = (dx: number, dy: number) =>
        s.edit((p) => ({ ...p, clips: p.clips.map((c) => (sel.includes(c.id) ? { ...c, x: c.x + dx, y: c.y + dy } : c)) }), 'nudge')
      if (code === 'Space') {
        go(() => {
          ;(document.activeElement as HTMLElement | null)?.blur()
          s.player.toggle()
        })
      } else if (mod && code === 'KeyZ') go(() => (e.shiftKey ? s.redo() : s.undo()))
      else if (mod && code === 'KeyY') go(() => s.redo())
      else if (mod && code === 'KeyK') go(() => setDialog('find'))
      else if (mod && e.altKey && code === 'KeyC') go(() => sel.length === 1 && s.copyStyle(sel[0]))
      else if (mod && e.altKey && code === 'KeyV') go(() => s.pasteStyle())
      else if (mod && code === 'KeyS') go(() => void s.saveNow().then(() => s.notify({ text: tr('সেভ হয়েছে।') })))
      else if (mod && code === 'KeyD') go(() => s.duplicate())
      else if (mod && code === 'KeyC') s.copy()
      else if (mod && code === 'KeyX') go(() => s.copy() && s.remove())
      else if (mod && code === 'KeyV') go(() => s.paste())
      else if (mod && code === 'KeyA') go(() => s.select(s.p.clips.map((c) => c.id)))
      else if (mod) return
      else if (e.shiftKey && code === 'KeyZ') go(() => document.querySelector<HTMLElement>('[data-fit]')?.click())
      else if (code === 'KeyS') go(() => s.split())
      else if (code === 'KeyQ') go(() => trimHere(s, 'start'))
      else if (code === 'KeyW') go(() => trimHere(s, 'end'))
      else if (code === 'KeyB')
        go(() => {
          if (e.repeat) return
          const now = s.player.time
          if (!s.player.playing) addBleep(s, now, now + 0.6)
          else held.current = now
        })
      else if (k === 'delete' || k === 'backspace') go(() => s.remove(e.shiftKey))
      else if (k === 'escape') s.select([])
      else if (k === 'home') go(() => s.player.seek(0))
      else if (k === 'end') go(() => s.player.seek(projectEnd(s.p)))
      else if (e.altKey && k.startsWith('arrow') && sel.length) go(() => nudge(k === 'arrowleft' ? -0.002 : k === 'arrowright' ? 0.002 : 0, k === 'arrowup' ? -0.002 : k === 'arrowdown' ? 0.002 : 0))
      else if (k === 'arrowleft') go(() => s.player.seek(s.player.time - (e.shiftKey ? 1 : 1 / 30)))
      else if (k === 'arrowright') go(() => s.player.seek(s.player.time + (e.shiftKey ? 1 : 1 / 30)))
      else if (k === 'arrowup' || k === 'arrowdown') {
        // from cut to cut
        const cuts = [...new Set([0, ...s.p.clips.flatMap((c) => [c.start, clipEnd(c)])])].sort((a, b) => a - b)
        const now = s.player.time
        const to = k === 'arrowup' ? cuts.filter((c) => c < now - 0.01).pop() : cuts.find((c) => c > now + 0.01)
        if (to !== undefined) go(() => s.player.seek(to))
      }
    }
    // B held while playing covers what was said meanwhile; a hand is about a fifth of a second late
    const up = (e: KeyboardEvent) => {
      if (e.code !== 'KeyB' || held.current === null) return
      const from = held.current
      held.current = null
      const to = s.player.time
      addBleep(s, from - 0.2, to - from > 0.3 ? to - 0.05 : from + 0.4)
    }
    window.addEventListener('keydown', key)
    window.addEventListener('keyup', up)
    return () => {
      window.removeEventListener('keydown', key)
      window.removeEventListener('keyup', up)
    }
  }, [s, sel, dialog])

  const size = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = e.currentTarget
    el.setPointerCapture(e.pointerId)
    const y0 = e.clientY
    const h0 = tlH
    let h = h0
    const move = (m: PointerEvent) => {
      h = Math.min(window.innerHeight * 0.65, Math.max(150, h0 + y0 - m.clientY))
      setTlH(h)
    }
    const up = () => {
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
      localStorage.setItem('meeha-studio3:tl', String(Math.round(h)))
    }
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
  }

  const added = () => narrow && setSheet(null)
  const openTab = (id: LibTab) => {
    if (narrow) setSheet(sheet === 'lib' && tab === id ? null : 'lib')
    setTab(id)
    if (id === 'thumb') s.player.pause()
  }
  const openTool = (id: LibTab, t?: ToolId) => {
    setTab(id)
    if (t) setTool((x) => ({ id: t, n: (x?.n ?? 0) + 1 }))
    if (narrow) setSheet('lib')
  }
  const lib = <Library s={s} tab={tab} tool={tool} thumb={thumb} onAdded={added} onPreset={() => setDialog('preset')} onGallery={() => setDialog('gallery')} />
  const insp = thumbing ? <ThumbSettings d={thumb} /> : <Inspector s={s} focusText={focusText} onPreset={() => setDialog('preset')} />
  const rail = (
    <nav className="rail" aria-label={tr('লাইব্রেরি')}>
      {LIB_TABS.map((t) => (
        <button key={t.id} type="button" className={tab === t.id && (!narrow || sheet === 'lib') ? 'on' : ''} aria-pressed={tab === t.id} onClick={() => openTab(t.id)} data-testid={`tab-${t.id}`}>
          <Ic n={t.icon} s={20} />
          <span>{tr(t.name)}</span>
        </button>
      ))}
    </nav>
  )
  const saveText = save === 'error' ? tr('সেভ হয়নি') : save === 'saved' ? tr('সেভ আছে') : tr('সেভ হচ্ছে')

  return (
    <div className={`ed ${narrow ? 'narrow' : ''}`} style={{ '--tl': `${tlH}px` } as React.CSSProperties}>
      <header className="top">
        <IBtn n="left" label={tr('সব প্রজেক্ট')} onClick={() => onHome()} data-testid="home" />
        <input className="pname" aria-label={tr('প্রজেক্টের নাম')} value={project.name} maxLength={120} onChange={(e) => s.edit((p) => ({ ...p, name: e.target.value }), 'name')} />
        <span className={`sv ${save}`} title={s.mode === 'folder' ? tr('ফোল্ডার: {0}{1}', s.folder, backed ? tr('\nসার্ভারে শুধু এডিটের ব্যাকআপ আছে, ভিডিও নয়') : '') : tr('এই ব্রাউজারের ভেতরে সেভ আছে')}>
          <Ic n={save === 'error' ? 'warn' : backed ? 'cloud' : 'check'} s={15} /> <em>{saveText}</em>
        </span>
        <span className="grow" />
        {lost.length > 0 && (
          <button type="button" className="btn warn" onClick={() => setDialog('lost')} data-testid="lost-badge">
            <Ic n="warn" s={16} /> {tr('{0}টি', bn(lost.length))} <em>{tr('ফাইল নেই')}</em>
          </button>
        )}
        <IBtn n="search" label={tr('সব খুঁজুন (Ctrl+K)')} onClick={() => setDialog('find')} data-testid="find" />
        <span className="wide-only">
          <IBtn n="help" label={tr('শর্টকাট ও সাহায্য')} onClick={() => setDialog('help')} />
          <IBtn n={light ? 'moon' : 'sun'} label={light ? tr('গাঢ় পর্দা') : tr('হালকা পর্দা')} onClick={onLight} />
        </span>
        <LangBtn />
        <RenderChip onOpen={() => setDialog('renders')} />
        <button type="button" className="btn pri" onClick={() => setDialog('export')} data-testid="export">
          <Ic n="download" s={16} /> {tr('ভিডিও তৈরি')}
        </button>
      </header>

      {!narrow && rail}
      {!narrow && (
        <aside className="side" aria-label={tr('লাইব্রেরি')}>
          {lib}
        </aside>
      )}
      <main className="mid">
        {auto && (
          <div className="autobar" role="status" data-testid="auto-bar">
            <Ic n="wand" s={16} />
            <span>{tr('নিজে গোছানো হয়েছে: {0}।', auto.did.join(', '))}</span>
            <button type="button" className="btn sm" onClick={() => s.undoAuto()} data-testid="auto-undo">{tr('আগের অবস্থায় ফিরুন')}</button>
            <IBtn n="x" s={15} label={tr('ঠিক আছে, সরান')} onClick={() => s.tellAuto(null)} />
          </div>
        )}
        {thumbing ? (
          <ThumbStage
            d={thumb}
            onBack={() => {
              setTab('media')
              setSheet(null)
            }}
            onOpen={narrow ? setSheet : undefined}
          />
        ) : (
        <>
        <Stage s={s} onEditText={editText} safe={safe} />
        <Transport s={s}>
          {narrow && sel.length > 0 && (
            <button type="button" className="btn sm" onClick={() => setSheet(sheet === 'insp' ? null : 'insp')} data-testid="open-insp">
              <Ic n="sliders" s={15} />{' '}{tr('সেটিংস')}</button>
          )}
          <IBtn
            n="safe"
            on={safe}
            label={tr('নিরাপদ জায়গা: অ্যাপের বোতামে কোথায় ঢাকা পড়ে')}
            data-testid="safe"
            onClick={() => {
              localStorage.setItem('meeha-studio3:safe', safe ? '0' : '1')
              setSafe(!safe)
            }}
          />
          {!narrow && <IBtn n="full" label={tr('পুরো পর্দায় দেখুন')} onClick={() => void document.querySelector('.st3 .mid')?.requestFullscreen?.()} />}
        </Transport>
        </>
        )}
      </main>
      {!narrow && (
        <aside className="right" aria-label={tr('সেটিংস')}>
          {insp}
        </aside>
      )}
      <div className="bottom">
        <div className="grip" onPointerDown={size} role="separator" aria-orientation="horizontal" aria-label={tr('টাইমলাইনের উচ্চতা')} />
        <Timeline s={s} small={narrow} onOpen={openTool} />
      </div>
      {narrow && rail}
      {narrow && sheet && (
        <div className="sheet" role="dialog" aria-label={sheet === 'lib' ? tr('লাইব্রেরি') : tr('সেটিংস')}>
          <div className="sheet-top">
            <b>{sheet === 'lib' ? tr(LIB_TABS.find((t) => t.id === tab)!.name) : tr('সেটিংস')}</b>
            <IBtn n="x" label={tr('বন্ধ করুন')} onClick={() => setSheet(null)} />
          </div>
          <div className="sheet-in">{sheet === 'lib' ? lib : insp}</div>
        </div>
      )}

      <div className="toasts" aria-live="polite">
        {jobs.map((j) => (
          <div key={j.id} className="toast job">
            <span>{j.label}</span>
            <progress max={1} value={j.ratio ?? undefined} />
          </div>
        ))}
        {notice && (
          <div className={`toast ${notice.bad ? 'bad' : ''}`} role={notice.bad ? 'alert' : undefined} data-testid="notice">
            <span>{notice.text}</span>
            {notice.action && (
              <button
                type="button"
                className="btn sm"
                onClick={() => {
                  s.notify(null)
                  notice.action!.run()
                }}
              >
                {notice.action.label}
              </button>
            )}
            <IBtn n="x" s={15} label={tr('সরান')} onClick={() => s.notify(null)} />
          </div>
        )}
      </div>

      {dialog === 'export' && <Export s={s} onClose={() => setDialog(null)} onNew={() => onHome(true)} onHome={() => onHome()} onThumb={() => openTab('thumb')} />}
      {dialog === 'renders' && <Renders s={s} mode={s.mode} onClose={() => setDialog(null)} />}
      {dialog === 'lost' && lost.length > 0 && <MissingDialog s={s} lost={lost} onClose={() => setDialog(null)} />}
      {dialog === 'preset' && <SavePreset s={s} onClose={() => setDialog(null)} />}
      {dialog === 'gallery' && <Gallery s={s} onClose={() => setDialog(null)} onAdded={added} />}
      {dialog === 'find' && (
        <Palette
          s={s}
          onClose={() => setDialog(null)}
          onTool={openTool}
          onPreset={() => setDialog('preset')}
          onGallery={() => setDialog('gallery')}
          onExport={() => setDialog('export')}
        />
      )}
      {dialog === 'help' && <Help onClose={() => setDialog(null)} />}
    </div>
  )
}

const KEYS: [string, string][] = [
  ['Space', 'চালান বা থামান'],
  ['Ctrl + K', 'নাম লিখে যেকোনো টুল, টেমপ্লেট বা শব্দ খুঁজুন'],
  ['S', 'লাল দাগে কাটুন'],
  ['Q / W', 'লাল দাগের আগেরটুকু / পরেরটুকু বাদ'],
  ['B', 'লাল দাগে বিপ। চলার সময় চেপে ধরলে ততক্ষণ বিপ'],
  ['Delete', 'মুছুন'],
  ['Shift + Delete', 'মুছে ফাঁকা জায়গা বন্ধ করুন'],
  ['Ctrl + Z / Ctrl + Y', 'আগের অবস্থা / আবার করুন'],
  ['Ctrl + C / Ctrl + V', 'কপি / পেস্ট'],
  ['Ctrl + D', 'আরেকটি কপি'],
  ['Ctrl + Alt + C / V', 'ক্লিপের সাজ কপি / অন্য ক্লিপে বসান'],
  ['ডান ক্লিক', 'ক্লিপের সব কাজ এক মেনুতে'],
  ['← →', 'এক ফ্রেম (Shift চাপলে এক সেকেন্ড)'],
  ['↑ ↓', 'আগের বা পরের কাটায় যান'],
  ['Alt + তীর', 'ছবিতে জিনিসটি একটু সরান'],
  ['Ctrl + চাকা', 'টাইমলাইন বড়-ছোট'],
  ['Shift + Z', 'পুরো টাইমলাইন দেখুন'],
]
function Help({ onClose }: { onClose: () => void }) {
  return (
    <Modal title={tr('শর্টকাট ও সাহায্য')} onClose={onClose}>
      <dl className="keys">
        {KEYS.map(([k, v]) => (
          <div key={k}>
            <dt>
              <kbd>{tr(k)}</kbd>
            </dt>
            <dd>{tr(v)}</dd>
          </div>
        ))}
      </dl>
      <p className="hint">{tr('ওপরের লেয়ার নিচেরটিকে ঢেকে রাখে। “মূল ভিডিও” সারির ক্লিপ সব সময় জোড়া লেগে থাকে, টেনে আগে-পরে করা যায়। ক্লিপ টানার সময় Alt চেপে রাখলে কিনারায় লেগে যাবে না।')}</p>
    </Modal>
  )
}
