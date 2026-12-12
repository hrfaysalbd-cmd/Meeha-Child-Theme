/**
 * r61 — a নিউজ ব্লক inside the rich editor: one atom node {kind, data}.
 * Saved as the theme's plain HTML (see ./index.ts); shown in the editor exactly as on the site.
 */
import { Node, NodeViewWrapper, ReactNodeViewRenderer, type ReactNodeViewProps } from '@tiptap/react'
import { useEffect, useMemo, useRef } from 'react'
import { moveCaretAfterNode, moveCaretBeforeNode } from '../editorExtensions'
import { NB, nbLabel, type NbData, type NbKind } from './index'

export interface NewsBlockStorage {
  /** Set by RichEditor: opens the form for the block at `pos`. */
  onEdit: ((pos: number, kind: NbKind, data: NbData) => void) | null
}

function NewsBlockView({ node, selected, editor, getPos, deleteNode }: ReactNodeViewProps) {
  const kind = String(node.attrs.kind) as NbKind
  const data = (node.attrs.data || {}) as NbData
  const ref = useRef<HTMLDivElement>(null)
  const html = useMemo(() => NB().render(kind, data), [kind, data])
  useEffect(() => {
    if (ref.current) NB().hydrate(ref.current, { editor: true })
  }, [html])
  const pos = () => (typeof getPos === 'function' ? getPos() : undefined)
  const edit = () => {
    const p = pos()
    const st = (editor.storage as unknown as { newsBlock?: NewsBlockStorage }).newsBlock
    if (typeof p === 'number' && st?.onEdit) st.onEdit(p, kind, data)
  }
  return (
    <NodeViewWrapper className={`nb-node my-3 rounded-2xl ${selected ? 'ring-2 ring-brand-500 ring-offset-2' : ''}`} contentEditable={false} data-testid="nb-node" data-kind={kind}>
      <div className="nb-node__bar" data-drag-handle>
        <span>{nbLabel(kind)}</span>
        <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={edit} data-testid="nb-edit">
          ✎ সম্পাদনা
        </button>
      </div>
      <div ref={ref} className="nb-node__body" onDoubleClick={edit} dangerouslySetInnerHTML={{ __html: html }} />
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

export const NewsBlock = Node.create<object, NewsBlockStorage>({
  name: 'newsBlock',
  group: 'block',
  atom: true,
  draggable: true,
  selectable: true,
  addStorage() {
    return { onEdit: null }
  },
  addAttributes() {
    return {
      kind: { default: 'chart', parseHTML: (el) => el.getAttribute('data-nb') },
      data: { default: {}, parseHTML: (el) => NB().read(el) ?? {} },
    }
  },
  parseHTML() {
    return [
      {
        tag: 'div.m-nb[data-nb]',
        priority: 80,
        getAttrs: (el) => {
          const dom = el as HTMLElement
          const k = dom.getAttribute('data-nb') || ''
          return NB().kinds.includes(k) && NB().read(dom) ? null : false
        },
      },
    ]
  },
  renderHTML({ node }) {
    const box = document.createElement('div')
    box.innerHTML = NB().render(String(node.attrs.kind), (node.attrs.data || {}) as NbData)
    const dom = box.firstElementChild as HTMLElement | null
    return dom ? { dom } : ['p', 0]
  },
  addNodeView() {
    return ReactNodeViewRenderer(NewsBlockView)
  },
})

/** Rows of the table around the caret, for "টেবিল থেকে গ্রাফ". */
export function tableRowsAtCaret(editor: { state: { selection: { $from: { depth: number; node: (d: number) => import('@tiptap/pm/model').Node } } } }): string[][] | null {
  const { $from } = editor.state.selection
  for (let d = $from.depth; d > 0; d--) {
    const n = $from.node(d)
    if (n.type.name === 'table') {
      const rows: string[][] = []
      n.forEach((row) => {
        const cells: string[] = []
        row.forEach((cell) => cells.push(cell.textContent.trim()))
        rows.push(cells)
      })
      return rows
    }
  }
  return null
}
