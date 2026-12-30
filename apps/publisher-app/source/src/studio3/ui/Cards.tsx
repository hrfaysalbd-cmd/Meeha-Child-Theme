/** r75 — the slides and cards sent from the carousel and photocard studios, to use again. */
import { useCallback, useEffect, useState } from 'react'
import { dropSet, listSets, type CardSet } from '../../lib/studioInbox'
import { takeCards } from '../cards'
import type { Studio } from '../store'
import { tr } from '../i18n'
import { bn, IBtn, Ic, Modal } from './bits'

type Row = CardSet & { urls: string[] }

export function Cards({ s, onClose, onAdded }: { s: Studio; onClose: () => void; onAdded: () => void }) {
  const [list, setList] = useState<Row[] | null>(null)
  const [busy, setBusy] = useState(false)
  const load = useCallback(async () => {
    const x = await listSets().catch(() => [])
    setList((old) => {
      old?.forEach((r) => r.urls.forEach((u) => URL.revokeObjectURL(u)))
      return x.map((r) => ({ ...r, urls: r.items.slice(0, 5).map((i) => URL.createObjectURL(i.blob)) }))
    })
  }, [])
  useEffect(() => {
    void load()
    // a set made meanwhile in the other tab
    const f = () => void load()
    window.addEventListener('focus', f)
    return () => window.removeEventListener('focus', f)
  }, [load])
  const take = (x: CardSet, place: 'end' | 'none') => {
    setBusy(true)
    void s.work(tr('ছবিগুলো আসছে'), async () => {
      await takeCards(s, x, place)
      onAdded()
      onClose()
    }).finally(() => setBusy(false))
  }
  return (
    <Modal title={tr('ক্যারোসেল ও ফটোকার্ড')} onClose={onClose}>
      {list && !list.length && <p className="hint">{tr('এখনো কিছু পাঠানো হয়নি। ক্যারোসেল বা ফটোকার্ড স্টুডিওতে “ভিডিও স্টুডিওতে নিন” চাপলে এখানে জমা হবে।')}</p>}
      <ul className="cardsets">
        {list?.map((x) => (
          <li key={x.id} data-testid="card-set">
            <div className="cs-top">
              <b title={x.title}>{x.title}</b>
              <small>{tr('{0}টি ছবি', bn(x.items.length))}</small>
              <IBtn n="trash" s={15} label={tr('তালিকা থেকে সরান')} onClick={() => void dropSet(x.id).then(load)} />
            </div>
            <div className="cs-pics">
              {x.urls.map((u) => (
                <img key={u} src={u} alt="" />
              ))}
            </div>
            <div className="two">
              <button type="button" className="btn pri sm" disabled={busy} onClick={() => take(x, 'end')} data-testid="set-time">
                <Ic n="plus" s={14} />{' '}{tr('টাইমলাইনে বসান')}</button>
              <button type="button" className="btn sm" disabled={busy} onClick={() => take(x, 'none')} data-testid="set-media">{tr('শুধু মিডিয়াতে রাখুন')}</button>
            </div>
          </li>
        ))}
      </ul>
      <p className="hint">{tr('শেষ ১০টি সেট এই ব্রাউজারে থাকে। প্রজেক্টে নিলে ছবিগুলো প্রজেক্টের ফোল্ডারে কপি হয়।')}</p>
    </Modal>
  )
}
