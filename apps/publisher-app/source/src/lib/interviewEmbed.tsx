/**
 * r54 (site r56) — a সাক্ষাৎকার inside a news, for the publisher's rich editor.
 *
 * Saved into the post body as
 *
 *   <div class="m-iv-embed" data-iv="12">[meeha_interview id="12"]</div>
 *
 * The theme turns the shortcode into the interview (the same design as on its own; a live one keeps
 * updating on the reader's page). In the editor it shows as a card with the guest's name and photo.
 * Publisher app only — the correspondent app's editor does not have it (Hafiz, r56).
 */
import { Node, NodeViewWrapper, ReactNodeViewRenderer, type ReactNodeViewProps } from '@tiptap/react'
import { useEffect, useState } from 'react'
import { InterviewsApi, describeError, type IvSession } from './api'
import { moveCaretAfterNode, moveCaretBeforeNode } from './editorExtensions'
import { Badge, Button, Modal, Spinner, bnNumber, inputClass } from '../components/ui'
import { IconMicrophone, IconSearch } from '../components/Icon'
import { IvFace } from '../components/interview/IvThread'

const toDigits = (s: string) => s.replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d))).replace(/\D/g, '')

function InterviewEmbedView({ node, selected, editor, getPos, deleteNode }: ReactNodeViewProps) {
  const sid = Number(node.attrs.sid) || 0
  const [s, setS] = useState<IvSession | null | undefined>(undefined)
  useEffect(() => {
    let off = false
    InterviewsApi.sessions({ search: String(sid) })
      .then((r) => !off && setS(r.items.find((x) => x.id === sid) ?? null))
      .catch(() => !off && setS(null))
    return () => {
      off = true
    }
  }, [sid])
  const pos = () => (typeof getPos === 'function' ? getPos() : undefined)
  return (
    <NodeViewWrapper className={`my-3 rounded-xl border-2 ${selected ? 'border-brand-500' : 'border-[#D6E6F7]'} bg-[#EEF4FB] overflow-hidden`} contentEditable={false} data-testid="iv-embed">
      <div className="flex items-center gap-3 px-3 py-2.5 bg-gradient-to-r from-[#0B2746] to-[#163E6B] text-white" data-drag-handle>
        {s ? <IvFace url={s.guest.photo?.url} name={s.guest.name} size={40} ring /> : <IconMicrophone className="w-6 h-6" />}
        <div className="min-w-0">
          <p className="text-[11.5px] font-bold text-white/80">{s?.kind === 'live' ? 'লাইভ সাক্ষাৎকার' : 'সাক্ষাৎকার'} · আইডি {bnNumber(sid)}</p>
          <p className="text-[14px] font-bold truncate">{s === undefined ? 'লোড হচ্ছে…' : s ? `${s.guest.name}${s.guest.role ? `, ${s.guest.role}` : ''}` : 'এই আইডির সাক্ষাৎকার পাওয়া যায়নি'}</p>
        </div>
      </div>
      <p className="px-3 py-2 text-[12px] text-neutral-600">
        {s ? s.iv_title : ''}
        {s && !s.public && <span className="ml-1 text-amber-700 font-semibold">· সাইটে দেখানো বন্ধ — সাক্ষাৎকারের পাতায় চালু করুন</span>}
        {s && s.public && <span className="ml-1 text-emerald-700">· প্রকাশ করলে পুরো সাক্ষাৎকার এখানে দেখা যাবে</span>}
      </p>
      {selected && editor.isEditable && (
        <span className="nros-figure-actions">
          <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => { const p = pos(); if (typeof p === 'number') moveCaretBeforeNode(editor, p) }}>
            ↑ উপরে লিখুন
          </button>
          <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => { const p = pos(); if (typeof p === 'number') moveCaretAfterNode(editor, p, true) }}>
            ↓ নিচে লিখুন
          </button>
          <button type="button" className="danger" onMouseDown={(e) => e.preventDefault()} onClick={() => deleteNode()}>
            সরান
          </button>
        </span>
      )}
    </NodeViewWrapper>
  )
}

export const InterviewEmbed = Node.create({
  name: 'interviewEmbed',
  group: 'block',
  atom: true,
  draggable: true,
  selectable: true,
  addAttributes() {
    return { sid: { default: 0 } }
  },
  parseHTML() {
    return [
      {
        tag: 'div.m-iv-embed',
        getAttrs: (el) => {
          const dom = el as HTMLElement
          const n = Number(dom.getAttribute('data-iv') || toDigits(dom.textContent || ''))
          return n ? { sid: n } : false
        },
      },
    ]
  },
  renderHTML({ node }) {
    const sid = Number(node.attrs.sid) || 0
    return ['div', { class: 'm-iv-embed', 'data-iv': String(sid) }, `[meeha_interview id="${sid}"]`]
  },
  addNodeView() {
    return ReactNodeViewRenderer(InterviewEmbedView)
  },
})

/** "সাক্ষাৎকার" in the toolbar: type an ID or pick a recent one; it is made public on insert. */
export function InterviewPicker({ onClose, onPick }: { onClose: () => void; onPick: (sid: number) => void }) {
  const [q, setQ] = useState('')
  const [items, setItems] = useState<IvSession[] | null>(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => {
      InterviewsApi.sessions({ done: true, search: q.trim() })
        .then((r) => setItems(r.items.filter((s) => s.review !== 'rejected')))
        .catch((e) => setErr(describeError(e).message))
    }, 250)
    return () => clearTimeout(t)
  }, [q])
  async function pick(s: IvSession | number) {
    setBusy(true)
    setErr('')
    try {
      const sid = typeof s === 'number' ? s : s.id
      const cur = typeof s === 'number' ? await InterviewsApi.session(sid) : s
      if (cur.review === 'rejected') throw new Error('সাক্ষাৎকারটি বাতিল করা আছে।')
      if (!cur.public) await InterviewsApi.updateSession(sid, { public: true })
      onPick(sid)
    } catch (e) {
      setErr(describeError(e).message)
      setBusy(false)
    }
  }
  const typed = Number(toDigits(q))
  return (
    <Modal title="সাক্ষাৎকার বসান" onClose={onClose}>
      <p className="text-[12.5px] text-neutral-500 mb-2">সাক্ষাৎকারের আইডি লিখুন, অথবা নিচের তালিকা থেকে বাছুন। বসালে সেটি সাইটে দেখানো চালু হয়ে যাবে।</p>
      <div className="flex gap-2 mb-3">
        <div className="relative flex-1">
          <IconSearch className="w-4 h-4 absolute left-2.5 top-2.5 text-neutral-400" />
          <input className={`${inputClass} pl-8`} value={q} onChange={(e) => setQ(e.target.value)} placeholder="আইডি, নাম বা শিরোনাম" autoFocus data-testid="iv-pick-q" />
        </div>
        {typed > 0 && (
          <Button onClick={() => pick(typed)} disabled={busy} data-testid="iv-pick-id">
            আইডি {bnNumber(typed)} বসান
          </Button>
        )}
      </div>
      {err && <p className="text-[12.5px] text-red-600 mb-2">{err}</p>}
      {!items ? (
        <Spinner className="my-6" />
      ) : !items.length ? (
        <p className="text-[12.5px] text-neutral-500 my-4 text-center">কোনো সাক্ষাৎকার পাওয়া যায়নি।</p>
      ) : (
        <ul className="divide-y divide-neutral-100 -mx-2">
          {items.slice(0, 30).map((s) => (
            <li key={s.id}>
              <button className="w-full flex items-center gap-2.5 px-2 py-2 rounded-lg hover:bg-neutral-50 text-left disabled:opacity-50" onClick={() => pick(s)} disabled={busy}>
                <IvFace url={s.guest.photo?.url} name={s.guest.name} size={34} />
                <span className="min-w-0 flex-1">
                  <b className="block text-[13px] truncate">{s.guest.name}</b>
                  <span className="block text-[11.5px] text-neutral-500 truncate">{s.iv_title}</span>
                </span>
                <span className="text-[11px] text-neutral-400 shrink-0">#{bnNumber(s.id)}</span>
                {s.kind === 'live' && <Badge tone="red">লাইভ</Badge>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  )
}
