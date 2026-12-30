/** r76 — under a finished video: covers to download, and the words for the post, ready to copy. */
import { useState } from 'react'
import { THUMB_TEMPLATES } from '../../lib/videoEdit/config'
import type { Project, ShareText } from '../model'
import { forFacebook, forYouTube, linksOf, short, type Cover, type Ship } from '../ship'
import { Ic, Txt } from './bits'
import { digits, tr } from '../i18n'

export function CopyBtn({ text, label, id, pri }: { text: string; label: string; id: string; pri?: boolean }) {
  const [state, setState] = useState<'' | 'ok' | 'no'>('')
  return (
    <button
      type="button"
      className={`btn sm ${pri ? 'pri' : ''}`}
      disabled={!text.trim()}
      data-testid={`copy-${id}`}
      onClick={() =>
        void navigator.clipboard.writeText(text).then(
          () => (setState('ok'), setTimeout(() => setState(''), 2500)),
          () => setState('no'),
        )
      }
    >
      <Ic n={state === 'ok' ? 'check' : 'copy'} s={14} /> {state === 'ok' ? tr('কপি হয়েছে') : state === 'no' ? tr('কপি হয়নি, লেখা বেছে নিন') : label}
    </button>
  )
}

export function ShipKit({ ship, project, name, folder, onText, onCover }: { ship: Ship; project: Project; name: string; folder: boolean; onText?: (d: Partial<ShareText>) => void; onCover?: (c: Cover) => void }) {
  const [t, setT] = useState<ShareText>(ship.text)
  const set = (d: Partial<ShareText>) => {
    setT({ ...t, ...d })
    onText?.(d)
  }
  const links = linksOf(project)
  return (
    <>
      {ship.thumbs.length > 0 && (
        <section className="after" data-testid="ship-thumbs">
          <h3>{tr('থাম্বনেইল')}</h3>
          <div className="covers">
            {ship.thumbs.map((c, i) => (
              <figure key={c.url}>
                <img src={c.url} alt={tr('{0} নম্বর থাম্বনেইল', digits(String(i + 1)))} />
                <figcaption>{tr(THUMB_TEMPLATES.find((x) => x.id === c.template)?.name ?? '')}</figcaption>
                <a className="btn sm" href={c.url} download={`${name}-thumbnail-${i + 1}.jpg`}>
                  <Ic n="download" s={14} /> {tr('নামান')}
                </a>
                {onCover && <button type="button" className="lnk" onClick={() => onCover(c)}>{tr('বদলে নিন')}</button>}
              </figure>
            ))}
          </div>
        </section>
      )}
      <section className="after" data-testid="ship-text">
        <h3>{tr('পোস্টের লেখা')}</h3>
        <p className="hint">{tr('খবর ও ভিডিও থেকে নেওয়া। পোস্টের আগে একবার পড়ে নিন, এখানেই বদলানো যায়।')}</p>
        <Txt label={tr('শিরোনাম')} value={t.title} rows={2} onChange={(title) => set({ title })} hint={t.title.length > 100 ? digits(tr('ইউটিউবে ১০০ অক্ষরের বেশি নেয় না, কপি করলে ছোট হয়ে যাবে (এখন {0})।', t.title.length)) : undefined} />
        <Txt label={tr('বর্ণনা')} value={t.body} rows={5} onChange={(body) => set({ body })} />
        <Txt label={tr('হ্যাশট্যাগ')} value={t.tags} rows={2} onChange={(tags) => set({ tags })} />
        <div className="chips">
          <CopyBtn id="yt" pri label={tr('ইউটিউবের জন্য সব')} text={forYouTube(t)} />
          <CopyBtn id="fb" pri label={tr('ফেসবুকের জন্য সব')} text={forFacebook(t)} />
          <CopyBtn id="title" label={tr('শুধু শিরোনাম')} text={short(t.title)} />
          <CopyBtn id="body" label={tr('শুধু বর্ণনা')} text={t.body} />
          <CopyBtn id="tags" label={tr('শুধু হ্যাশট্যাগ')} text={t.tags} />
          {links.length > 0 && <CopyBtn id="link" label={tr('প্রথম কমেন্টের লিংক')} text={links.join('\n')} />}
        </div>
        {folder && <p className="hint">{tr('থাম্বনেইল ও লেখা “renders” ফোল্ডারে ভিডিওর পাশেও রাখা আছে।')}</p>}
      </section>
    </>
  )
}
