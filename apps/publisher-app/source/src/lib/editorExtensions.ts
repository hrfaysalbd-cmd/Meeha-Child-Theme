/**
 * Round 12 — rich-editor building blocks (identical file in correspondent-app
 * and publisher-app; keep the two copies aligned).
 *
 *  - HighlightBox: the theme's "হাইলাইট বক্স" block, stored exactly as the
 *      theme styles it:
 *        <blockquote class="wp-block-quote is-style-meeha-highlight"><p>…</p></blockquote>
 *  - MeehaMark: inline highlight, stored as <mark class="m-mark">…</mark>.
 *  - BlockEscape: fixes the "cursor can't leave a selected image" trap —
 *      with an image/figure/divider selected, Enter / ArrowDown / ArrowRight
 *      / typing put the caret in a paragraph after it (creating one when
 *      needed), ArrowUp / ArrowLeft on the first block create one before it.
 *  - cleanPastedHtml(): turns Word / Google Docs / web HTML into the small
 *      allow-list the site uses (p, h2, h3, strong, em, a, mark, lists,
 *      blockquote) — no fonts, colours, classes, tables-as-layout or remote
 *      images.
 *  - MeehaTable (round 26): a real data table, stored the way WordPress's own
 *      table block stores it, so wp-admin and the theme both understand it:
 *        <figure class="wp-block-table m-table"><table><tbody><tr><th><p>…</p></th>…
 *      (no colgroup / inline widths — the theme sizes and scrolls it).
 *  - insertBlockAtom(): inserts a figure (or any block atom) at the caret —
 *      splitting the paragraph when the caret is mid-text, replacing an empty
 *      line — and leaves the caret in the paragraph right after it.
 */
import { Extension, Mark, Node, mergeAttributes, type Editor } from '@tiptap/core'
import { NodeSelection, Plugin, PluginKey, TextSelection, type EditorState, type Transaction } from '@tiptap/pm/state'
import type { Node as PMNode } from '@tiptap/pm/model'
import { Table, TableCell, TableHeader, TableRow } from '@tiptap/extension-table'

export const HIGHLIGHT_BOX_CLASS = 'wp-block-quote is-style-meeha-highlight'
export const INLINE_MARK_CLASS = 'm-mark'

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    highlightBox: {
      /** Wraps the selected paragraph(s) in a highlight box, or unwraps them. */
      toggleHighlightBox: () => ReturnType
    }
    meehaMark: {
      toggleMeehaMark: () => ReturnType
      unsetMeehaMark: () => ReturnType
    }
  }
}

export const HighlightBox = Node.create({
  name: 'highlightBox',
  group: 'block',
  content: 'paragraph+',
  defining: true,

  parseHTML() {
    // Checked before StarterKit's plain <blockquote> rule (priority 50).
    return [
      { tag: 'blockquote.is-style-meeha-highlight', priority: 60 },
      { tag: 'div.is-style-meeha-highlight', priority: 60 },
    ]
  },

  renderHTML({ HTMLAttributes }) {
    return ['blockquote', mergeAttributes(HTMLAttributes, { class: HIGHLIGHT_BOX_CLASS }), 0]
  },

  addCommands() {
    return {
      toggleHighlightBox:
        () =>
        ({ editor, chain }) => {
          if (editor.isActive(this.name)) return chain().lift(this.name).run()
          // Only paragraphs fit inside; a selected heading/quote is turned
          // into a paragraph first so the wrap never silently fails.
          if (chain().wrapIn(this.name).run()) return true
          return chain().clearNodes().wrapIn(this.name).run()
        },
    }
  },

  addKeyboardShortcuts() {
    return { 'Mod-Alt-h': () => this.editor.commands.toggleHighlightBox() }
  },
})

export const MeehaMark = Mark.create({
  name: 'meehaMark',

  parseHTML() {
    return [{ tag: 'mark' }]
  },

  renderHTML({ HTMLAttributes }) {
    return ['mark', mergeAttributes(HTMLAttributes, { class: INLINE_MARK_CLASS }), 0]
  },

  addCommands() {
    return {
      toggleMeehaMark:
        () =>
        ({ commands }) =>
          commands.toggleMark(this.name),
      unsetMeehaMark:
        () =>
        ({ commands }) =>
          commands.unsetMark(this.name),
    }
  },

  addKeyboardShortcuts() {
    return { 'Mod-Shift-h': () => this.editor.commands.toggleMeehaMark() }
  },
})

// ---------------------------------------------------------------------------
// Table (round 26)

export const TABLE_FIGURE_CLASS = 'wp-block-table m-table'

const MeehaTableNode = Table.extend({
  renderHTML({ HTMLAttributes }) {
    // Plain markup for the site: drop the editor's min-width style + colgroup.
    const { style: _style, ...attrs } = HTMLAttributes as Record<string, unknown>
    void _style
    return ['figure', { class: TABLE_FIGURE_CLASS }, ['table', mergeAttributes(this.options.HTMLAttributes, attrs), ['tbody', 0]]]
  },
})

/** Table + rows + header/body cells, configured for the article body. */
export const MeehaTable = [
  MeehaTableNode.configure({ resizable: false, HTMLAttributes: {} }),
  TableRow,
  TableHeader,
  TableCell,
]

// ---------------------------------------------------------------------------
// Node-selection escape

function selectedBlockAtom(state: EditorState): { node: PMNode; from: number; to: number } | null {
  const sel = state.selection
  if (!(sel instanceof NodeSelection)) return null
  const node = sel.node
  if (!node.isBlock || !(node.isAtom || node.isLeaf)) return null
  return { node, from: sel.from, to: sel.to }
}

/**
 * Puts the caret in the textblock right after `pos`, creating a paragraph
 * when there is none (or, with `fresh`, unless the next one is empty).
 */
function caretAfter(tr: Transaction, pos: number, fresh = false): Transaction {
  const $pos = tr.doc.resolve(pos)
  const after = $pos.nodeAfter
  if (after && after.isTextblock && (!fresh || after.content.size === 0)) {
    return tr.setSelection(TextSelection.create(tr.doc, pos + 1)).scrollIntoView()
  }
  const paragraph = tr.doc.type.schema.nodes.paragraph.create()
  tr.insert(pos, paragraph)
  return tr.setSelection(TextSelection.create(tr.doc, pos + 1)).scrollIntoView()
}

function caretBefore(tr: Transaction, pos: number): Transaction {
  const $pos = tr.doc.resolve(pos)
  const before = $pos.nodeBefore
  if (before && before.isTextblock) {
    return tr.setSelection(TextSelection.create(tr.doc, pos - 1)).scrollIntoView()
  }
  const paragraph = tr.doc.type.schema.nodes.paragraph.create()
  tr.insert(pos, paragraph)
  return tr.setSelection(TextSelection.create(tr.doc, pos + 1)).scrollIntoView()
}

/** Commands also used by the figure's own "উপরে/নিচে লিখুন" buttons. */
export function moveCaretAfterNode(editor: Editor, nodePos: number, fresh = false) {
  const node = editor.state.doc.nodeAt(nodePos)
  if (!node) return
  editor.view.dispatch(caretAfter(editor.state.tr, nodePos + node.nodeSize, fresh))
  editor.view.focus()
}

export function moveCaretBeforeNode(editor: Editor, nodePos: number) {
  editor.view.dispatch(caretBefore(editor.state.tr, nodePos))
  editor.view.focus()
}

export const BlockEscape = Extension.create({
  name: 'blockEscape',

  addKeyboardShortcuts() {
    const after = (fresh = false) => {
      const hit = selectedBlockAtom(this.editor.state)
      if (!hit) return false
      this.editor.view.dispatch(caretAfter(this.editor.state.tr, hit.to, fresh))
      return true
    }
    const before = () => {
      const hit = selectedBlockAtom(this.editor.state)
      if (!hit) return false
      const $from = this.editor.state.doc.resolve(hit.from)
      // Only when nothing selectable sits above it — otherwise the default
      // arrow behaviour (move to the previous line) is what people expect.
      if ($from.nodeBefore) return false
      this.editor.view.dispatch(caretBefore(this.editor.state.tr, hit.from))
      return true
    }
    const downOrRight = () => {
      const hit = selectedBlockAtom(this.editor.state)
      if (!hit) return false
      const next = this.editor.state.doc.resolve(hit.to).nodeAfter
      // Next block is another image: let the default move select it.
      if (next && !next.isTextblock) return false
      return after()
    }
    return {
      // Enter = "new line below the image" (like the block editor).
      Enter: () => after(true),
      ArrowDown: downOrRight,
      ArrowRight: downOrRight,
      ArrowUp: before,
      ArrowLeft: before,
    }
  },

  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: new PluginKey('blockEscape'),
        props: {
          // Typing while an image is selected used to REPLACE the image
          // with the typed letter; now the letter starts a new paragraph
          // after it and the image stays.
          handleTextInput(view, _from, _to, text) {
            const hit = selectedBlockAtom(view.state)
            if (!hit) return false
            const tr = caretAfter(view.state.tr, hit.to, true)
            tr.insertText(text)
            view.dispatch(tr)
            return true
          },
          handleDOMEvents: {
            // Some browsers deliver a typed character on a selected
            // (non-editable) node as beforeinput without a usable DOM
            // change — catch it here so it never replaces the image.
            // Chrome on Android: ProseMirror deliberately ignores Enter on
            // keydown there and waits for the DOM change — which a selected
            // non-editable image never produces, so Enter did nothing (the
            // phone "cursor stuck on the image" bug). Handle Enter here,
            // before ProseMirror's own keydown handler (ported from the
            // correspondent app's fix).
            keydown(view, event) {
              const hit = selectedBlockAtom(view.state)
              if (!hit) return false
              if (event.key === 'Enter' || event.keyCode === 13) {
                event.preventDefault()
                view.dispatch(caretAfter(view.state.tr, hit.to, true))
                return true
              }
              return false
            },
            // The same inputs as they arrive from soft keyboards / IMEs.
            beforeinput(view, event) {
              const e = event as InputEvent
              const hit = selectedBlockAtom(view.state)
              if (!hit) return false
              if (e.inputType === 'insertParagraph' || e.inputType === 'insertLineBreak') {
                e.preventDefault()
                view.dispatch(caretAfter(view.state.tr, hit.to, true))
                return true
              }
              if (e.inputType === 'insertText' && e.data) {
                e.preventDefault()
                const tr = caretAfter(view.state.tr, hit.to, true)
                tr.insertText(e.data)
                view.dispatch(tr)
                return true
              }
              if (e.inputType === 'deleteContentBackward' || e.inputType === 'deleteContentForward') {
                e.preventDefault()
                view.dispatch(view.state.tr.deleteSelection().scrollIntoView())
                return true
              }
              return false
            },
            // IME (Bengali keyboards) composition starting on a selected
            // image: move into a fresh paragraph below it first.
            compositionstart(view) {
              const hit = selectedBlockAtom(view.state)
              if (hit) view.dispatch(caretAfter(view.state.tr, hit.to, true))
              return false
            },
            // A click in the empty space under the last block puts the
            // caret at the end (in the trailing paragraph) instead of
            // re-selecting the image above it.
            mousedown(view, event) {
              if (event.target !== view.dom || event.button !== 0) return false
              const last = view.dom.lastElementChild
              if (!last || event.clientY <= last.getBoundingClientRect().bottom) return false
              event.preventDefault()
              const doc = view.state.doc
              const lastNode = doc.lastChild
              const tr = view.state.tr
              if (lastNode && lastNode.isTextblock) tr.setSelection(TextSelection.create(doc, doc.content.size - 1))
              else caretAfter(tr, doc.content.size)
              view.dispatch(tr.scrollIntoView())
              view.focus()
              return true
            },
          },
        },
      }),
    ]
  },
})

// ---------------------------------------------------------------------------
// Insert a block atom (figure) at the caret

export function insertBlockAtom(editor: Editor, type: string, attrs: Record<string, unknown>) {
  const { state, view } = editor
  const nodeType = state.schema.nodes[type]
  if (!nodeType) return
  const node = nodeType.create(attrs)
  const tr = state.tr
  const sel = tr.selection
  const { $from } = sel
  let insertAt: number
  if (sel instanceof NodeSelection) {
    // Another image/divider selected → right after it.
    insertAt = sel.to
    tr.insert(insertAt, node)
  } else if ($from.depth > 1) {
    // Caret inside a list / quote / highlight box, where a figure can't
    // live → right after that container.
    insertAt = $from.after(1)
    tr.insert(insertAt, node)
  } else if ($from.parent.isTextblock && $from.parent.content.size === 0) {
    // Empty line → the figure takes its place.
    insertAt = $from.before()
    tr.replaceWith(insertAt, $from.after(), node)
  } else {
    if (!sel.empty) tr.deleteSelection()
    const $pos = tr.selection.$from
    if ($pos.parentOffset === 0) {
      insertAt = $pos.before()
    } else if ($pos.parentOffset === $pos.parent.content.size) {
      insertAt = $pos.after()
    } else {
      // Mid-text → split the paragraph at the caret.
      tr.split($pos.pos)
      insertAt = $pos.pos + 1
    }
    tr.insert(insertAt, node)
  }
  caretAfter(tr, insertAt + node.nodeSize)
  view.dispatch(tr)
  view.focus()
}

// ---------------------------------------------------------------------------
// Paste cleanup

const DROP_TAGS = new Set([
  'SCRIPT', 'STYLE', 'META', 'LINK', 'TITLE', 'XML', 'IFRAME', 'OBJECT', 'EMBED', 'VIDEO', 'AUDIO', 'SVG', 'CANVAS',
  'FORM', 'INPUT', 'BUTTON', 'SELECT', 'TEXTAREA', 'NOSCRIPT', 'TEMPLATE', 'HEAD',
])
const IMAGE_TAGS = new Set(['IMG', 'PICTURE', 'SOURCE'])

function isHighlightColour(v: string) {
  const c = v.trim().toLowerCase()
  if (!c) return false
  return !/^(transparent|none|inherit|initial|unset|white|#fff|#ffffff|rgb\(255,\s*255,\s*255\)|rgba\(0,\s*0,\s*0,\s*0\)|windowtext|auto)/.test(c)
}

function rename(el: Element, tag: string) {
  const doc = el.ownerDocument
  const repl = doc.createElement(tag)
  while (el.firstChild) repl.appendChild(el.firstChild)
  el.replaceWith(repl)
  return repl
}

function unwrap(el: Element) {
  const parent = el.parentNode
  if (!parent) return
  while (el.firstChild) parent.insertBefore(el.firstChild, el)
  parent.removeChild(el)
}

/**
 * @returns cleaned HTML plus how many images were dropped (pasted images
 *          would hot-link other sites or arrive as unusable data:/file: URLs —
 *          the editor asks people to add them through ছবি instead).
 */
export function cleanPastedHtml(html: string): { html: string; droppedImages: number } {
  // A copy from inside this same editor (ProseMirror marks it) is already clean.
  if (html.includes('data-pm-slice')) return { html, droppedImages: 0 }
  const doc = new DOMParser().parseFromString(html, 'text/html')
  let droppedImages = 0

  // Comments (Word's conditional comments) and XML namespaced junk.
  const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_COMMENT)
  const comments: globalThis.Node[] = []
  while (walker.nextNode()) comments.push(walker.currentNode)
  comments.forEach((c) => c.parentNode?.removeChild(c))

  // r61 (Hafiz: some pasted text came out broken): hidden text from web
  // pages (share labels, screen-reader copies) and Word's hidden runs.
  for (const el of Array.from(doc.body.querySelectorAll('[style], [hidden]'))) {
    const st = (el.getAttribute('style') || '').toLowerCase()
    if (el.hasAttribute('hidden') || /display:\s*none|visibility:\s*hidden|mso-hide:\s*all/.test(st)) el.remove()
  }

  // r61: emoji drawn as pictures (Facebook, Messenger, X) keep their emoji.
  for (const img of Array.from(doc.body.querySelectorAll('img[alt]'))) {
    const alt = (img.getAttribute('alt') || '').trim()
    if (alt && [...alt].length <= 4 && /\p{Extended_Pictographic}/u.test(alt)) img.replaceWith(doc.createTextNode(alt))
  }

  // r61: Word's lists are paragraphs with fake "·" / "1." markers. They used
  // to lose their bullets and numbers; now they become real lists.
  wordListsToLists(doc)

  // Round 26: real data tables (2+ rows, 2+ columns, no table inside) are
  // kept as tables; layout tables (web pages, e-mails) are flattened.
  const dataTables = new Set<Element>()
  for (const t of Array.from(doc.body.querySelectorAll('table'))) {
    if (t.querySelector('table') || t.parentElement?.closest('table')) continue
    const rows = Array.from(t.querySelectorAll('tr'))
    const maxCols = Math.max(0, ...rows.map((r) => r.querySelectorAll(':scope > td, :scope > th').length))
    if (rows.length >= 2 && maxCols >= 2 && maxCols <= 12) dataTables.add(t)
  }
  const inDataTable = (el: Element) => {
    const t = el.closest('table')
    return !!t && dataTables.has(t)
  }

  // Depth-first, children before parents, over a static list.
  const all = Array.from(doc.body.querySelectorAll('*')).reverse()
  for (const el of all) {
    if (!el.isConnected) continue
    const tag = el.tagName.toUpperCase()
    if (DROP_TAGS.has(tag) || tag.includes(':')) {
      // o:p, v:shape, w:… (Word)
      if (tag.includes(':') && tag !== 'O:P' && el.textContent?.trim()) unwrap(el)
      else el.remove()
      continue
    }
    if (IMAGE_TAGS.has(tag)) {
      if (tag === 'IMG') droppedImages++
      el.remove()
      continue
    }
    const style = (el.getAttribute('style') || '').toLowerCase()
    // Word's fake list bullets ("·", "1.") live in mso-list:Ignore spans.
    if (/mso-list:\s*ignore/.test(style)) {
      el.remove()
      continue
    }
    if (tag === 'FIGURE' && !el.textContent?.trim()) {
      el.remove()
      continue
    }

    if (tag === 'SPAN' || tag === 'FONT' || ((tag === 'B' || tag === 'STRONG') && /font-weight:\s*(normal|400)/.test(style))) {
      const bold = /font-weight:\s*(bold|[6-9]00)/.test(style)
      const italic = /font-style:\s*italic/.test(style)
      const bg = /(?:^|;)\s*(?:background-color|background|mso-highlight)\s*:\s*([^;]+)/.exec(style)
      const mark = !!bg && isHighlightColour(bg[1])
      if (!bold && !italic && !mark) {
        unwrap(el)
        continue
      }
      let inner: Element = rename(el, mark ? 'mark' : bold ? 'strong' : 'em')
      if (mark && bold) {
        const s = doc.createElement('strong')
        while (inner.firstChild) s.appendChild(inner.firstChild)
        inner.appendChild(s)
        inner = s
      }
      if ((mark || bold) && italic) {
        const em = doc.createElement('em')
        while (inner.firstChild) em.appendChild(inner.firstChild)
        inner.appendChild(em)
      }
      continue
    }

    if ((tag === 'TABLE' || tag === 'TBODY' || tag === 'THEAD' || tag === 'TFOOT' || tag === 'TR' || tag === 'TD' || tag === 'TH') && inDataTable(el)) {
      for (const attr of Array.from(el.attributes)) {
        if ((tag === 'TD' || tag === 'TH') && (attr.name === 'colspan' || attr.name === 'rowspan')) continue
        el.removeAttribute(attr.name)
      }
      continue
    }
    if (tag === 'CAPTION' || tag === 'COLGROUP' || tag === 'COL') {
      el.remove()
      continue
    }

    let cur: Element = el
    if (tag === 'H1') cur = rename(el, 'h2')
    else if (tag === 'H4' || tag === 'H5' || tag === 'H6') cur = rename(el, 'h3')
    else if (tag === 'B') cur = rename(el, 'strong')
    else if (tag === 'I') cur = rename(el, 'em')
    else if (tag === 'U' || tag === 'S' || tag === 'STRIKE' || tag === 'DEL' || tag === 'INS' || tag === 'SUP' || tag === 'SUB' || tag === 'SMALL' || tag === 'BIG' || tag === 'CODE' || tag === 'KBD' || tag === 'ABBR' || tag === 'CITE' || tag === 'Q' || tag === 'LABEL') {
      unwrap(el)
      continue
    } else if (tag === 'PRE') cur = rename(el, 'p')
    else if (tag === 'TD' || tag === 'TH' || tag === 'DT' || tag === 'DD') cur = rename(el, 'p')
    else if (tag === 'TABLE' || tag === 'TBODY' || tag === 'THEAD' || tag === 'TFOOT' || tag === 'TR' || tag === 'DL' || tag === 'SECTION' || tag === 'ARTICLE' || tag === 'HEADER' || tag === 'FOOTER' || tag === 'MAIN' || tag === 'ASIDE' || tag === 'NAV' || tag === 'CENTER') {
      unwrap(el)
      continue
    }

    // Attributes: keep only href on links and our own two classes.
    const keepClass =
      (cur.tagName === 'BLOCKQUOTE' && (cur.getAttribute('class') || '').includes('is-style-meeha-highlight')) ||
      (cur.tagName === 'MARK' && (cur.getAttribute('class') || '').includes(INLINE_MARK_CLASS))
    for (const attr of Array.from(cur.attributes)) {
      if (cur.tagName === 'A' && attr.name === 'href') continue
      if (attr.name === 'class' && keepClass) continue
      cur.removeAttribute(attr.name)
    }
    if (cur.tagName === 'A') {
      const href = cur.getAttribute('href') || ''
      if (!/^(https?:|mailto:|tel:)/i.test(href)) unwrap(cur)
    }
  }

  // r61: pages that separate paragraphs with <br><br> (WordPress turns
  // these into paragraphs too) are split into real paragraphs.
  splitDoubleBreaks(doc)

  // r61: stray <br> between blocks (Google Docs blank lines) and a <br> at
  // the start or end of a paragraph.
  const isBlock = (n: globalThis.Node | null) =>
    !!n && n.nodeType === 1 && /^(P|H2|H3|UL|OL|BLOCKQUOTE|TABLE|DIV|FIGURE)$/.test((n as Element).tagName)
  for (const br of Array.from(doc.body.querySelectorAll('br'))) {
    const parent = br.parentElement
    if (!parent) continue
    const prev = br.previousSibling
    const next = br.nextSibling
    if (/^(BODY|DIV|LI|BLOCKQUOTE)$/.test(parent.tagName) && (isBlock(prev) || isBlock(next))) {
      br.remove()
      continue
    }
    if (/^(P|H2|H3)$/.test(parent.tagName) && (parent.firstChild === br || parent.lastChild === br)) br.remove()
  }

  // Word / Docs empty spacer paragraphs, empty list items, empty lists.
  const blank = (el: Element) => !(el.textContent || '').replace(/[\s\u00a0\u200b\ufeff]/g, '')
  for (const p of Array.from(doc.body.querySelectorAll('p, h2, h3'))) if (blank(p)) p.remove()
  for (const li of Array.from(doc.body.querySelectorAll('li'))) if (blank(li)) li.remove()
  for (const list of Array.from(doc.body.querySelectorAll('ul, ol'))) if (!list.querySelector('li')) list.remove()

  return { html: cleanText(doc.body.innerHTML), droppedImages }
}

/**
 * r61: invisible characters that break Bengali on screen or in search.
 * Keeps ZWJ/ZWNJ (U+200C/U+200D): Bengali needs them (র‍্যাব).
 */
export function cleanText(s: string) {
  return s
    .replace(/[\ufeff\u00ad\u200b\u2028\u2029\u202a-\u202e\u2066-\u2069]/g, '')
    .replace(/\u00a0/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .normalize('NFC')
}

const BLOCK_RE = /^(P|H1|H2|H3|H4|H5|H6|UL|OL|LI|BLOCKQUOTE|TABLE|DIV|FIGURE|SECTION|ARTICLE|PRE)$/
const emptyText = (n: globalThis.Node) => n.nodeType === 3 && !(n.textContent || '').replace(/[\s\u00a0]/g, '')

/** <p>a<br><br>b</p> and <div>a<br><br>b</div> → two paragraphs. */
function splitDoubleBreaks(doc: Document) {
  const hosts = Array.from(doc.body.querySelectorAll('p, div')).filter((el) => {
    if (el.closest('li, table')) return false
    if (Array.from(el.children).some((c) => BLOCK_RE.test(c.tagName))) return false
    return /<br[^>]*>(?:\s|&nbsp;)*<br/i.test(el.innerHTML)
  })
  for (const host of hosts) {
    const parts: globalThis.Node[][] = [[]]
    const kids = Array.from(host.childNodes)
    for (let i = 0; i < kids.length; i++) {
      const n = kids[i]
      if (n.nodeName === 'BR') {
        let j = i + 1
        while (j < kids.length && emptyText(kids[j])) j++
        if (j < kids.length && kids[j].nodeName === 'BR') {
          while (j < kids.length && (kids[j].nodeName === 'BR' || emptyText(kids[j]))) j++
          parts.push([])
          i = j - 1
          continue
        }
      }
      parts[parts.length - 1].push(n)
    }
    const frag = doc.createDocumentFragment()
    for (const part of parts) {
      if (!part.length) continue
      const p = doc.createElement('p')
      part.forEach((n) => p.appendChild(n))
      frag.appendChild(p)
    }
    host.replaceWith(frag)
  }
}

/** Word list paragraphs (style "mso-list:l0 level1 lfo1") → <ul>/<ol>. */
function wordListsToLists(doc: Document) {
  const isItem = (el: Element | null): el is Element =>
    !!el && /mso-list:\s*l\d+\s+level\d+/i.test(el.getAttribute('style') || '')
  const seen = new Set<Element>()
  for (const first of Array.from(doc.body.querySelectorAll('p, h1, h2, h3, h4, h5, h6'))) {
    if (seen.has(first) || !isItem(first)) continue
    // One run = one Word list (same "l0" id); a new id starts a new list.
    const listId = (el: Element) => /mso-list:\s*(l\d+)/i.exec(el.getAttribute('style') || '')?.[1] ?? ''
    const run: Element[] = []
    let cur: Element | null = first
    while (isItem(cur) && listId(cur) === listId(first)) {
      run.push(cur)
      seen.add(cur)
      cur = cur.nextElementSibling
    }
    const stack: { level: number; list: Element }[] = []
    for (const p of run) {
      const level = Number(/level(\d+)/i.exec(p.getAttribute('style') || '')?.[1] || 1)
      const ignore = Array.from(p.querySelectorAll('[style]')).find((x) => /mso-list:\s*ignore/i.test(x.getAttribute('style') || ''))
      const marker = (ignore?.textContent || '').replace(/[\s\u00a0]/g, '')
      const ordered = /^\(?([0-9০-৯]+|[a-zA-Z]|[ivxlcIVXLC]+|[ক-হ])[.)]$/.test(marker)
      ignore?.remove()
      while (stack.length && stack[stack.length - 1].level > level) stack.pop()
      if (!stack.length || stack[stack.length - 1].level < level) {
        const list = doc.createElement(ordered ? 'ol' : 'ul')
        const host = stack.length ? stack[stack.length - 1].list.lastElementChild || stack[stack.length - 1].list : null
        if (host) host.appendChild(list)
        else p.before(list)
        stack.push({ level, list })
      }
      const li = doc.createElement('li')
      const para = doc.createElement('p')
      while (p.firstChild) para.appendChild(p.firstChild)
      li.appendChild(para)
      stack[stack.length - 1].list.appendChild(li)
      p.remove()
    }
  }
}

/**
 * r61: plain text (WhatsApp, Notepad, PDF, apps that give no HTML) → HTML.
 * Each line stays a paragraph, as before. Lines that start with "•", "-",
 * "১.", "1)" become bullet / numbered lists.
 */
export function plainTextToHtml(text: string) {
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  const lines = cleanText(text).replace(/\r\n?/g, '\n').split('\n')
  const out: string[] = []
  let list: 'ul' | 'ol' | null = null
  const close = () => {
    if (list) out.push(`</${list}>`)
    list = null
  }
  for (const raw of lines) {
    const line = raw.replace(/[ \t]+/g, ' ').trim()
    if (!line) {
      close()
      continue
    }
    const b = /^[•●▪■◆►✓✔➤*–-]\s+(.+)$/.exec(line)
    const n = /^[0-9০-৯]{1,3}[.)।]\s+(.+)$/.exec(line)
    const kind: 'ul' | 'ol' | null = b ? 'ul' : n ? 'ol' : null
    if (kind) {
      if (list !== kind) {
        close()
        out.push(`<${kind}>`)
        list = kind
      }
      out.push(`<li><p>${esc((b || n)![1])}</p></li>`)
      continue
    }
    close()
    out.push(`<p>${esc(line)}</p>`)
  }
  close()
  return out.join('')
}

/** Bengali digits for counters. */
export function toBnDigits(n: number | string) {
  return String(n).replace(/[0-9]/g, (d) => '০১২৩৪৫৬৭৮৯'[Number(d)])
}
