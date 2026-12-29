import type { ReactNode } from 'react'
import { Api, type Reveal } from '../api'
import { bn } from '../util'

/** After an answer: right/wrong, points, why — and the news it came from. */
export default function RevealBox({ ok, points, reveal, extra, late, game }: { ok: boolean; points: number; reveal?: Reveal; extra?: ReactNode; late?: boolean; game?: string }) {
  return (
    <div className="reveal" data-ok={ok ? '1' : '0'} role="status">
      <div className="reveal-head">
        <span className="reveal-badge">{ok ? 'সঠিক!' : late ? 'সময় শেষ' : 'হয়নি'}</span>
        <span className="reveal-pts">+{bn(points)}</span>
      </div>
      {extra}
      {reveal?.explain ? <p className="reveal-why">{reveal.explain}</p> : null}
      {reveal?.url ? (
        <a className="reveal-link" href={reveal.url} target="_blank" rel="noopener" onClick={() => Api.event('read', game ?? 'all')}>
          <span>খবরটি পড়ুন</span>
          <small>{reveal.title}</small>
        </a>
      ) : null}
    </div>
  )
}
