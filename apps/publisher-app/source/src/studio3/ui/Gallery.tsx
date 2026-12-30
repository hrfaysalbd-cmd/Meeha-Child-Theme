/** r68 — the publisher's gallery inside the studio: the ad folder first, then every picture and video. A chosen file is copied to the project's folder. */
import { useEffect, useRef, useState } from 'react'
import { AdsApi, describeError, MediaApi, VideoKitApi } from '../../lib/api'
import { adBreak } from '../actions'
import { mainEnd, newClip, projectEnd, type MediaItem, type MediaKind } from '../model'
import type { Studio } from '../store'
import { clock, Ic, Modal, Toggle } from './bits'
import { setAdCards, useAdCards } from '../../lib/videoEdit/adCards'
import { newAd, newFrame, titleOf } from './things'
import { tr } from '../i18n'

type Source = 'ad-pics' | 'ad-vids' | 'pics' | 'vids'
const SOURCES: { id: Source; name: string; kind: MediaKind }[] = [
  { id: 'ad-pics', name: 'বিজ্ঞাপনের ছবি', kind: 'image' },
  { id: 'ad-vids', name: 'বিজ্ঞাপনের ভিডিও', kind: 'video' },
  { id: 'pics', name: 'সব ছবি', kind: 'image' },
  { id: 'vids', name: 'সব ভিডিও', kind: 'video' },
]
interface Item {
  id: number
  name: string
  thumb: string | null
  kind: MediaKind
  dur: number
  used?: boolean
}

async function page(src: Source, offset: number, q: string): Promise<{ items: Item[]; more: boolean }> {
  if (src === 'ad-pics') {
    const r = await AdsApi.library(offset, q)
    return { more: r.has_more, items: r.items.map((x) => ({ id: x.id, name: x.title || x.alt || `#${x.id}`, thumb: x.thumb || x.url, kind: 'image', dur: 0, used: x.in_use })) }
  }
  if (src === 'pics') {
    const r = await MediaApi.library(offset, q)
    return { more: r.has_more, items: r.items.map((x) => ({ id: x.id, name: x.title || x.alt || x.caption || `#${x.id}`, thumb: x.thumb || x.url, kind: 'image', dur: 0 })) }
  }
  const r = await VideoKitApi.library(offset, q, src === 'ad-vids')
  return { more: r.has_more, items: r.items.map((x) => ({ id: x.id, name: x.title || `#${x.id}`, thumb: x.thumb, kind: 'video', dur: x.duration ?? 0 })) }
}

/** The pages of one part of the gallery. */
function useGallery(src: Source, q: string) {
  const [items, setItems] = useState<Item[]>([])
  const [more, setMore] = useState(false)
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState('')
  const [again, setAgain] = useState(0)
  const turn = useRef(0)
  const load = async (offset: number) => {
    const me = ++turn.current
    setBusy(true)
    setError('')
    try {
      const r = await page(src, offset, q.trim())
      if (me !== turn.current) return
      setItems((old) => (offset ? [...old, ...r.items.filter((x) => !old.some((y) => y.id === x.id))] : r.items))
      setMore(r.more)
    } catch (e) {
      if (me === turn.current) setError(describeError(e).message)
    } finally {
      if (me === turn.current) setBusy(false)
    }
  }
  useEffect(() => {
    setItems([])
    setMore(false)
    const t = setTimeout(() => void load(0), q ? 350 : 0)
    return () => {
      clearTimeout(t)
      turn.current++
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src, q, again])
  return { items, more, busy, error, next: () => void load(items.length), retry: () => setAgain(again + 1) }
}

export type PutHow = 'corner' | 'footer' | 'break' | 'time' | 'media'
/** Puts a gallery file where an advertisement belongs. */
export function putAd(s: Studio, m: MediaItem, how: PutHow) {
  if (how === 'corner') {
    const old = s.p.clips.find((c) => c.type === 'ad')
    if (old) {
      s.patch(old.id, { media: m.id })
      s.select([old.id])
    } else s.add(newClip('ad', { dur: Math.max(5, mainEnd(s.p)), media: m.id, ad: newAd() }), null, 0)
  } else if (how === 'footer') {
    const f = s.p.clips.find((c) => c.frame)
    if (f) {
      s.patch(f.id, { frame: { ...f.frame!, footer: 'ad-image', adMedia: m.id } })
      s.select([f.id])
    } else s.add(newClip('frame', { dur: Math.max(5, projectEnd(s.p)), frame: { ...newFrame('news', titleOf(s.p)), footer: 'ad-image', adMedia: m.id } }), null, 0)
  } else if (how === 'break') adBreak(s, { media: m })
  else if (how === 'time') s.addMedia(m)
  else s.notify({ text: tr('ফাইলটি “মিডিয়া” ট্যাবে রাখা হয়েছে।') })
}

/** `onPick`: one file for a field. Without it the user says where the file goes. */
export function Gallery({ s, kinds = ['image', 'video'], ads = true, onPick, onClose, onAdded }: { s: Studio; kinds?: MediaKind[]; ads?: boolean; onPick?: (m: MediaItem) => void; onClose: () => void; onAdded?: () => void }) {
  const tabs = SOURCES.filter((x) => kinds.includes(x.kind))
  const [src, setSrc] = useState<Source>(ads ? tabs[0].id : (tabs.find((x) => !x.id.startsWith('ad-')) ?? tabs[0]).id)
  const [q, setQ] = useState('')
  const [on, setOn] = useState<Item | null>(null)
  const cards = useAdCards()
  const [busy, setBusy] = useState(false)
  const g = useGallery(src, q)
  useEffect(() => setOn(null), [src, q])
  const take = async (x: Item, then: (m: MediaItem) => void) => {
    setBusy(true)
    const m = await s.fromGallery({ id: x.id, name: x.name })
    setBusy(false)
    if (!m) return
    then(m)
    onClose()
  }
  const put = (how: PutHow) => on && void take(on, (m) => (putAd(s, m, how), how !== 'media' && onAdded?.()))
  return (
    <Modal title={tr('পাবলিশারের গ্যালারি')} onClose={onClose} wide>
      <div className="seg" role="group" aria-label={tr('গ্যালারির ভাগ')}>
        {tabs.map((x) => (
          <button key={x.id} type="button" className={src === x.id ? 'on' : ''} aria-pressed={src === x.id} onClick={() => setSrc(x.id)} data-testid={`gal-${x.id}`}>
            {tr(x.name)}
          </button>
        ))}
      </div>
      <label className="srch">
        <Ic n="search" s={16} />
        <input type="search" value={q} placeholder={tr('নাম বা খবরের শিরোনাম দিয়ে খুঁজুন')} aria-label={tr('গ্যালারিতে খুঁজুন')} onChange={(e) => setQ(e.target.value)} data-testid="gal-search" />
      </label>
      {g.error ? (
        <div className="note bad">
          <p>{tr('গ্যালারি আনা যায়নি। {0}', g.error)}</p>
          <button type="button" className="btn sm" onClick={g.retry}>{tr('আবার চেষ্টা করুন')}</button>
        </div>
      ) : (
        <div className="gal" data-testid="gallery">
          {g.items.map((x) => (
            <button key={x.id} type="button" className={on?.id === x.id ? 'on' : ''} aria-pressed={on?.id === x.id} title={x.name} disabled={busy} data-testid={`gal-item-${x.id}`} onClick={() => (onPick ? void take(x, onPick) : setOn(x))}>
              {x.thumb ? <img src={x.thumb} alt="" loading="lazy" /> : <Ic n="media" s={26} />}
              {x.dur > 0 && <i>{clock(x.dur)}</i>}
              {x.used && <em>{tr('সাইটে চলছে')}</em>}
              <span>{x.name}</span>
            </button>
          ))}
          {!g.items.length && <p className="hint">{g.busy ? tr('আনা হচ্ছে…') : q ? tr('এই নামে কিছু নেই।') : src.startsWith('ad-') ? tr('বিজ্ঞাপনের ফোল্ডারে এখনো কিছু নেই। “সব ছবি” বা “সব ভিডিও” দেখুন।') : tr('গ্যালারিতে এখনো কিছু নেই।')}</p>}
        </div>
      )}
      {g.more && (
        <button type="button" className="btn full" disabled={g.busy} onClick={g.next}>
          {g.busy ? tr('আনা হচ্ছে…') : tr('আরও দেখুন')}
        </button>
      )}
      {on && !onPick && (
        <div className="put" data-testid="gal-put">
          <b title={on.name}>{busy ? tr('ফোল্ডারে আনা হচ্ছে…') : tr('কোথায় বসাবেন?')}</b>
          <div className="chips">
            <button type="button" className="btn pri sm" disabled={busy} onClick={() => put('corner')} data-testid="put-corner">{tr('কোণার বিজ্ঞাপন')}</button>
            {on.kind === 'image' && (
              <button type="button" className="btn pri sm" disabled={busy} onClick={() => put('footer')} data-testid="put-footer">{tr('ফ্রেমের নিচে')}</button>
            )}
            <button type="button" className="btn pri sm" disabled={busy} onClick={() => put('break')} data-testid="put-break">{tr('বিজ্ঞাপন বিরতি')}</button>
            <button type="button" className="btn sm" disabled={busy} onClick={() => put('time')}>{tr('মূল ভিডিওতে')}</button>
            <button type="button" className="btn sm" disabled={busy} onClick={() => put('media')} data-testid="put-media">{tr('শুধু মিডিয়াতে রাখুন')}</button>
          </div>
        </div>
      )}
      {on && !onPick && <Toggle label={tr('বিরতির আগে-পরে কার্ড')} hint={tr('“বিজ্ঞাপন বিরতি” ও “সংবাদে ফিরছি”')} value={cards} onChange={setAdCards} />}
      <p className="hint">{tr('ফাইলটি একবার আপনার প্রজেক্টের ফোল্ডারে নামে, পরে ইন্টারনেট ছাড়াও চলে। গ্যালারির কিছু বদলায় না।')}</p>
    </Modal>
  )
}

/** A short row of the newest ads, right in the "logo and ads" tab. */
export function AdShelf({ s, onAdded }: { s: Studio; onAdded: () => void }) {
  const [open, setOpen] = useState(false)
  const g = useGallery('ad-pics', '')
  const [busy, setBusy] = useState(0)
  return (
    <section>
      <h3>{tr('গ্যালারির বিজ্ঞাপন')}</h3>
      {g.items.length > 0 && (
        <div className="shelf">
          {g.items.slice(0, 6).map((x) => (
            <button
              key={x.id}
              type="button"
              title={tr('{0}: কোণার বিজ্ঞাপন হিসেবে বসান', x.name)}
              disabled={!!busy}
              data-testid={`shelf-${x.id}`}
              onClick={() => {
                setBusy(x.id)
                void s.fromGallery({ id: x.id, name: x.name }).then((m) => {
                  setBusy(0)
                  if (!m) return
                  putAd(s, m, 'corner')
                  onAdded()
                })
              }}
            >
              <img src={x.thumb ?? ''} alt={x.name} loading="lazy" className={busy === x.id ? 'wait' : ''} />
            </button>
          ))}
        </div>
      )}
      {g.error && <p className="hint">{tr('গ্যালারি আনা যায়নি। ইন্টারনেট দেখে নিচের বোতামে চাপুন।')}</p>}
      <button type="button" className="btn full" onClick={() => setOpen(true)} data-testid="open-ads">
        <Ic n="media" s={16} />{' '}{tr('বিজ্ঞাপনের ফোল্ডার খুলুন')}</button>
      {open && <Gallery s={s} onClose={() => setOpen(false)} onAdded={onAdded} />}
    </section>
  )
}
