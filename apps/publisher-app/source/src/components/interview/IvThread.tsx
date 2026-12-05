import { useState, type ReactNode } from 'react'
import type { IvItem } from '../../lib/api'
import { IconCamera, IconMicrophone, IconMessage } from '../Icon'

/**
 * r54 (site r56) — the সাক্ষাৎকার design inside the app: the journalist's thumb before each
 * question, the guest's before each answer, the pictures. It is the same layout the website draws
 * ([meeha_interview] in the theme), so the desk sees what readers will see.
 */

export function IvFace({ url, name, size = 40, ring = false }: { url?: string | null; name: string; size?: number; ring?: boolean }) {
  const cls = `shrink-0 rounded-full object-cover ${ring ? 'ring-2 ring-white shadow' : ''}`
  // a photo that does not load (an avatar service blocked on the network) falls back to the first letter
  const [bad, setBad] = useState('')
  if (url && bad !== url) return <img src={url} alt={name} width={size} height={size} className={cls} style={{ width: size, height: size }} onError={() => setBad(url)} />
  return (
    <span
      className={`${cls} inline-flex items-center justify-center bg-brand-600 text-white font-bold`}
      style={{ width: size, height: size, fontSize: size * 0.42 }}
      aria-hidden
    >
      {(name || '?').trim().charAt(0) || '?'}
    </span>
  )
}

export interface IvPeople {
  host: { name: string; photo?: string | null }
  guest: { name: string; photo?: string | null }
}

export function IvHeader({
  kind,
  live,
  guest,
  host,
  when,
}: {
  kind: 'form' | 'live'
  live?: boolean
  guest: { name: string; role?: string; photo?: string | null }
  host: { name: string; role?: string; photo?: string | null }
  when?: string
}) {
  return (
    <div className="flex items-center gap-4 px-4 py-4 bg-gradient-to-br from-[#0B2746] to-[#163E6B] text-white">
      <div className="relative w-[84px] h-[60px] shrink-0">
        <div className="absolute left-0 top-0">
          <IvFace url={guest.photo} name={guest.name} size={60} ring />
        </div>
        <div className="absolute right-0 bottom-0">
          <IvFace url={host.photo} name={host.name} size={34} ring />
        </div>
      </div>
      <div className="min-w-0">
        <div className="flex flex-wrap gap-1.5 mb-1">
          <span className="inline-flex items-center gap-1 text-[11.5px] font-bold px-2 py-0.5 rounded-full bg-white/15">
            {kind === 'live' ? <IconMicrophone className="w-3.5 h-3.5" /> : <IconMessage className="w-3.5 h-3.5" />}
            {kind === 'live' ? 'লাইভ সাক্ষাৎকার' : 'অনলাইন সাক্ষাৎকার'}
          </span>
          {live && (
            <span className="inline-flex items-center gap-1 text-[11.5px] font-bold px-2 py-0.5 rounded-full bg-red-600">
              <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
              লাইভ চলছে
            </span>
          )}
        </div>
        <p className="font-bold text-[17px] leading-snug truncate">{guest.name || 'অতিথি এখনো যুক্ত হননি'}</p>
        {guest.role && <p className="text-[12.5px] text-white/80 truncate">{guest.role}</p>}
        <p className="text-[11.5px] text-white/70 mt-0.5">
          সাক্ষাৎকার নিয়েছেন <b className="text-white font-semibold">{host.name}</b>
          {host.role ? `, ${host.role}` : ''}
          {when ? ` · ${when}` : ''}
        </p>
      </div>
    </div>
  )
}

/** One question / answer / pictures row. `tools` adds the desk's buttons under the bubble. */
export function IvRow({ it, people, tools, faded }: { it: IvItem; people: IvPeople; tools?: ReactNode; faded?: boolean }) {
  const q = it.role === 'host'
  const who = q ? people.host : people.guest
  const isPhotos = it.kind === 'photos'
  return (
    <li className={`flex gap-2.5 items-start ${q ? 'mr-6' : 'flex-row-reverse ml-6'} ${faded ? 'opacity-45' : ''}`} data-id={it.id}>
      <IvFace url={who.photo} name={who.name} size={36} ring />
      <div
        className={`min-w-0 ${q ? '' : 'flex-1'} rounded-2xl px-3.5 pt-2 pb-2.5 border ${
          q ? 'rounded-tl-sm bg-[#EEF4FB] border-[#D6E6F7]' : 'rounded-tr-sm bg-white border-neutral-200 shadow-sm'
        }`}
      >
        <div className="flex flex-wrap items-center gap-x-1.5 text-[11.5px] text-neutral-500 mb-0.5">
          {isPhotos ? (
            <>
              <IconCamera className="w-3.5 h-3.5 text-emerald-700" />
              <b className="text-neutral-800">{it.text}</b>
            </>
          ) : (
            <>
              <b className={q ? 'text-brand-600' : 'text-emerald-700'}>{q ? 'প্রশ্ন' : 'উত্তর'}</b>
              <span>· {who.name}</span>
            </>
          )}
          {it.time_bn && <span className="ml-auto tabular-nums">{it.time_bn}</span>}
        </div>
        {!isPhotos && it.text.trim() !== '' && (
          <div className={`whitespace-pre-wrap break-words ${q ? 'font-bold text-neutral-900 text-[14.5px] leading-relaxed' : 'text-neutral-800 text-[14px] leading-7'}`}>{it.text}</div>
        )}
        {!isPhotos && it.text.trim() === '' && !it.photos.length && <div className="text-[13px] italic text-neutral-400">উত্তর দেওয়া হয়নি</div>}
        {it.photos.length > 0 && (
          <div className={`grid gap-1 mt-2 rounded-lg overflow-hidden ${it.photos.length > 2 ? 'grid-cols-3' : it.photos.length === 2 ? 'grid-cols-2' : ''}`}>
            {it.photos.map((p) => (
              <a key={p.id} href={p.full} target="_blank" rel="noreferrer" className="block bg-neutral-100">
                <img src={p.url} alt="" className={`w-full object-cover ${it.photos.length > 1 ? 'aspect-square' : 'max-h-80'}`} />
              </a>
            ))}
          </div>
        )}
        {tools}
      </div>
    </li>
  )
}
