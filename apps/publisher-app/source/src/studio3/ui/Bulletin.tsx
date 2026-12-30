/** r76 — "এক চাপে বুলেটিন": choose 3 to 7 news of the day; the video of their headlines is made by itself. */
import { useEffect, useState } from 'react'
import { describeError, PostsApi, type AdminPostListRow } from '../../lib/api'
import { dayAgo } from '../../components/PostFilters'
import { BULLETIN, keepNewsCanvas, newsCanvas } from '../auto'
import type { CanvasId } from '../model'
import { bn, Ic, Modal, Seg } from './bits'
import { tr } from '../i18n'

type Day = 'today' | 'yesterday' | 'week'
const RANGE: Record<Day, () => { from: string; to: string }> = {
  today: () => ({ from: dayAgo(0), to: dayAgo(0) }),
  yesterday: () => ({ from: dayAgo(1), to: dayAgo(1) }),
  week: () => ({ from: dayAgo(6), to: dayAgo(0) }),
}

export function BulletinPicker({ onClose, onMake }: { onClose: () => void; onMake: (ids: number[], canvas: CanvasId) => void }) {
  const [day, setDay] = useState<Day>('today')
  const [words, setWords] = useState('')
  const [ask, setAsk] = useState('')
  const [rows, setRows] = useState<AdminPostListRow[] | null>(null)
  const [error, setError] = useState('')
  const [on, setOn] = useState<AdminPostListRow[]>([])
  const [touched, setTouched] = useState(false)
  const [canvas, setCanvas] = useState(newsCanvas)
  useEffect(() => {
    const t = setTimeout(() => setAsk(words.trim()), 400)
    return () => clearTimeout(t)
  }, [words])
  useEffect(() => {
    let live = true
    setRows(null)
    setError('')
    PostsApi.listAll('publish', 1, { ...(ask ? { search: ask } : RANGE[day]()), sort: 'views' }).then(
      (r) => {
        if (!live) return
        // an older plugin leaves the filters out; then only what is really of those days is kept
        const { from, to } = RANGE[day]()
        const list = r.items.filter((x) => x.status === 'publish' && (ask || ((d) => d >= from && d <= to)((x.date ?? x.created_at).slice(0, 10))))
        setRows(list)
        // the most read ones are ticked to begin with
        if (!touched && !ask) setOn(list.length >= BULLETIN.min ? list.slice(0, 5) : [])
      },
      (e) => live && (setRows([]), setError(describeError(e).message)),
    )
    return () => {
      live = false
    }
  }, [day, ask]) // eslint-disable-line react-hooks/exhaustive-deps
  const flip = (r: AdminPostListRow) => {
    setTouched(true)
    setOn((l) => (l.some((x) => x.id === r.id) ? l.filter((x) => x.id !== r.id) : l.length < BULLETIN.max ? [...l, r] : l))
  }
  const enough = on.length >= BULLETIN.min
  // what was ticked under another day stays in sight
  const shown = rows && [...on.filter((x) => !rows.some((r) => r.id === x.id)), ...rows]
  return (
    <Modal title={tr('বুলেটিন বানান')} onClose={onClose}>
      <p className="hint">{tr('{0} থেকে {1}টি খবর বাছুন। যে ক্রমে চাপবেন, ভিডিওতে সেই ক্রমে আসবে।', bn(BULLETIN.min), bn(BULLETIN.max))}</p>
      <Seg
        label={tr('কবের খবর')}
        value={day}
        options={[
          { id: 'today', name: tr('আজ') },
          { id: 'yesterday', name: tr('গতকাল') },
          { id: 'week', name: tr('শেষ ৭ দিন') },
        ]}
        onChange={(d) => (setDay(d), setWords(''))}
      />
      <input type="search" value={words} placeholder={tr('শিরোনাম দিয়ে খুঁজুন')} aria-label={tr('শিরোনাম দিয়ে খুঁজুন')} onChange={(e) => setWords(e.target.value)} data-testid="bulletin-search" />
      {error && <p className="err" role="alert">{error}</p>}
      <ul className="pickn" data-testid="bulletin-list">
        {!rows && <li className="hint">{tr('খবর আনা হচ্ছে')}</li>}
        {shown?.map((r) => {
          const i = on.findIndex((x) => x.id === r.id)
          return (
            <li key={r.id}>
              <button type="button" className={i >= 0 ? 'on' : ''} aria-pressed={i >= 0} disabled={i < 0 && on.length >= BULLETIN.max} onClick={() => flip(r)}>
                <i>{i >= 0 ? bn(i + 1) : ''}</i>
                {r.thumb ? <img src={r.thumb} alt="" loading="lazy" /> : <span className="none"><Ic n="media" s={16} /></span>}
                <b>{r.title}</b>
              </button>
            </li>
          )
        })}
        {rows && !shown?.length && !error && <li className="hint">{ask ? tr('কিছু পাওয়া যায়নি।') : tr('এই দিনে প্রকাশিত খবর নেই।')}</li>}
      </ul>
      <Seg
        label={tr('কোন মাপে')}
        value={canvas}
        options={[
          { id: '9:16', name: tr('রিল') },
          { id: '16:9', name: tr('ইউটিউব') },
          { id: '4:5', name: tr('ফেসবুক') },
          { id: '1:1', name: tr('চৌকো') },
        ]}
        onChange={(c) => (setCanvas(c), keepNewsCanvas(c))}
      />
      <button type="button" className="btn pri full big" disabled={!enough} onClick={() => onMake(on.map((x) => x.id), canvas)} data-testid="bulletin-make">
        {enough ? tr('{0}টি খবরের বুলেটিন বানান', bn(on.length)) : tr('আরও {0}টি খবর বাছুন', bn(BULLETIN.min - on.length))}
      </button>
    </Modal>
  )
}
