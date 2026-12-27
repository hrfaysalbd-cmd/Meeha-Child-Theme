/**
 * r60 — ডিজাইন স্টুডিও: থাম্বনেইল, সনদ (নামের তালিকা থেকে একসাথে, যাচাই QR-সহ),
 * ইভেন্ট ব্যানার ও কার্ড, সোশ্যাল কভার/ফিচার, ফলোয়ার মাইলস্টোন, নিউজরুমের কার্ড।
 *
 * Every design is a template (lib/design) + the desk's own layers on top
 * (text, word badges, ready shapes, logo, QR, picture) that are dragged,
 * resized and turned on the preview. One design exports to every size it
 * supports (PNG/JPG/PDF, or all sizes in one ZIP). Work is kept in this
 * browser (autosave + saved designs); nothing is uploaded except the
 * certificate numbers.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type CSSProperties, type PointerEvent as RPointerEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { BrandApi } from '../brand/api'
import { canvasBlob, exportPages, pdfFromPages, rasterize, saveBlob, type Format } from '../brand/export'
import { fileToDataUrl, fitSvg, useBrandFonts } from '../brand/ui'
import { ORG_FALLBACK, bnDigits, uid, withOrg, type BrandAssets, type OrgInfo } from '../brand/util'
import { Banner, Button, Card, PageHeader, Spinner, inputClass } from '../components/ui'
import MediaGallery from '../components/MediaGallery'
import { PhotocardApi, type LibraryImage } from '../lib/api'
import { CATEGORIES, TEMPLATES, byCategory, templateOf } from '../lib/design'
import { CertsApi } from '../lib/design/api'
import { parsePeople } from '../lib/design/certs'
import { BADGES, SHAPES, TEXT_STYLES, TONES, renderPage, renderSvg, type DField, type Layer, type Template } from '../lib/design/engine'
import { PALS, SIZES, bigNumber, lastMilestone, nextMilestone, on, type Values } from '../lib/design/kit'
import { makeZip } from '../lib/photocard/zip'
import { ViApi } from '../lib/viewInsights'

interface Doc {
  tpl: string
  size: string
  pal: string
  values: Values
  layers: Layer[]
}
interface Saved extends Doc {
  id: string
  name: string
  at: number
}

const LS_SAVED = 'meeha-design:saved'
const LS_DRAFT = 'meeha-design:draft'
// r70
const LS_FAVS = 'meeha-design:favs'
const LS_RECENT = 'meeha-design:recent'
const LS_CLIP = 'meeha-design:clip'

/** A picture of the site's gallery as a data URL (the export needs it inside the design). */
async function libraryPic(img: LibraryImage): Promise<string> {
  const b = await PhotocardApi.imageById(img.id, 'full')
  return fileToDataUrl(new File([b], 'gallery', { type: b.type || 'image/jpeg' }), 1800, b.type === 'image/png' ? 'image/png' : 'image/jpeg')
}

function readLS<T>(k: string, d: T): T {
  try {
    const v = localStorage.getItem(k)
    return v ? (JSON.parse(v) as T) : d
  } catch {
    return d
  }
}
function writeLS(k: string, v: unknown): boolean {
  try {
    localStorage.setItem(k, JSON.stringify(v))
    return true
  } catch {
    return false
  }
}

const blobToDataUrl = (b: Blob) =>
  new Promise<string>((res, rej) => {
    const f = new FileReader()
    f.onload = () => res(String(f.result))
    f.onerror = () => rej(new Error('ছবি পড়া যায়নি।'))
    f.readAsDataURL(b)
  })

const fileName = (t: Template, v: Values) => `${t.name}-${(v.title || v.headline || v.name || v.event || '').replace(/\*\*/g, '').slice(0, 40)}`.trim()

function newDoc(t: Template, org: OrgInfo): Doc {
  return { tpl: t.key, size: t.sizes[0], pal: t.pal || 'nil', values: t.defaults(org), layers: [] }
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

export default function DesignStudio() {
  const [sp, setSp] = useSearchParams()
  const fonts = useBrandFonts()
  const [org, setOrg] = useState<OrgInfo | null>(null)
  const [assets, setAssets] = useState<BrandAssets>({})
  const [err, setErr] = useState('')

  useEffect(() => {
    BrandApi.org()
      .then((r) => {
        setOrg(withOrg(r.org))
        setAssets(r.assets ?? {})
      })
      .catch((e) => {
        setErr(e instanceof Error ? e.message : 'মিহার তথ্য আনা যায়নি।')
        setOrg(ORG_FALLBACK)
      })
  }, [])

  if (!org || !fonts) return <Spinner className="mt-10" />
  const tKey = sp.get('t')
  const savedId = sp.get('s')
  const tpl = templateOf(tKey)
  if (tpl) {
    return (
      <Editor
        key={`${tpl.key}-${savedId ?? ''}`}
        tpl={tpl}
        org={org}
        assets={assets}
        savedId={savedId}
        onBack={() => setSp(sp.get('c') ? { c: sp.get('c')! } : {})}
      />
    )
  }
  return <Gallery org={org} assets={assets} err={err} cat={sp.get('c') || 'all'} setCat={(c) => setSp(c === 'all' ? {} : { c })} open={(t, s) => setSp({ ...(sp.get('c') ? { c: sp.get('c')! } : {}), t, ...(s ? { s } : {}) })} />
}

// ---------------------------------------------------------------------------
// Gallery
// ---------------------------------------------------------------------------

function Thumb({ t, org, assets }: { t: Template; org: OrgInfo; assets: BrandAssets }) {
  const svg = useMemo(() => fitSvg(renderSvg({ tpl: t, values: t.defaults(org), size: t.sizes[0], org, assets }).svg), [t, org, assets])
  return <div className="rounded-lg overflow-hidden bg-neutral-100 [&_svg]:max-h-56 [&_svg]:mx-auto" dangerouslySetInnerHTML={{ __html: svg }} />
}

function Gallery({ org, assets, err, cat, setCat, open }: { org: OrgInfo; assets: BrandAssets; err: string; cat: string; setCat: (c: string) => void; open: (t: string, s?: string) => void }) {
  const [saved, setSaved] = useState<Saved[]>(() => readLS<Saved[]>(LS_SAVED, []))
  const [q, setQ] = useState('')
  const [favs, setFavs] = useState<string[]>(() => readLS<string[]>(LS_FAVS, []))
  const recent = readLS<string[]>(LS_RECENT, [])
  const pool = cat === 'fav' ? TEMPLATES.filter((t) => favs.includes(t.key)) : cat === 'recent' ? recent.flatMap((k) => templateOf(k) ?? []) : cat === 'all' ? TEMPLATES : byCategory(cat)
  const list = pool.filter((t) => !q.trim() || `${t.name} ${t.about}`.toLowerCase().includes(q.trim().toLowerCase()))
  const flip = (k: string) => {
    const n = favs.includes(k) ? favs.filter((x) => x !== k) : [k, ...favs]
    writeLS(LS_FAVS, n)
    setFavs(n)
  }
  const draft = readLS<Doc | null>(LS_DRAFT, null)
  const dt = draft ? templateOf(draft.tpl) : null
  return (
    <div className="space-y-5">
      <PageHeader title="ডিজাইন স্টুডিও" subtitle="থাম্বনেইল, সনদ, ইভেন্ট ব্যানার, সোশ্যাল কভার, ফলোয়ার মাইলস্টোন ও নিউজরুমের কার্ড — এক ডিজাইন, সব মাপে" />
      {err && <Banner kind="info">মিহার তথ্য আনা যায়নি ({err}) — সাধারণ তথ্য দিয়ে দেখানো হচ্ছে।</Banner>}
      {dt && (
        <Card className="p-3 flex flex-wrap items-center gap-3">
          <span className="text-[13px] text-neutral-600">শেষ কাজটি রাখা আছে: <b>{dt.name}</b></span>
          <Button size="sm" variant="secondary" onClick={() => open(dt.key, 'draft')}>আবার খুলুন</Button>
        </Card>
      )}
      <div className="flex flex-wrap gap-2">
        {[{ key: 'all', name: 'সব', icon: '✨' }, ...(favs.length || cat === 'fav' ? [{ key: 'fav', name: 'পছন্দের', icon: '★' }] : []), ...(recent.length ? [{ key: 'recent', name: 'সম্প্রতি', icon: '🕘' }] : []), ...CATEGORIES].map((c) => (
          <button key={c.key} type="button" onClick={() => setCat(c.key)} className={`px-3 py-1.5 rounded-full text-[13px] font-semibold border ${cat === c.key ? 'bg-brand-600 text-white border-brand-600' : 'bg-white border-neutral-200 text-neutral-700'}`}>
            {c.icon} {c.name}
          </button>
        ))}
        <input className={`${inputClass} !w-48 !py-1.5`} placeholder="খুঁজুন…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {cat !== 'all' && <p className="text-[13px] text-neutral-500 -mt-2">{CATEGORIES.find((c) => c.key === cat)?.about}</p>}
      <div className="grid gap-4 grid-cols-2 md:grid-cols-3 xl:grid-cols-4">
        {list.map((t) => (
          <div key={t.key} className="relative">
          <button type="button" onClick={() => open(t.key)} className="w-full h-full text-left bg-white rounded-2xl border border-neutral-200 hover:border-brand-400 hover:shadow-md transition p-2.5" data-testid={`tpl-${t.key}`}>
            <Thumb t={t} org={org} assets={assets} />
            <div className="mt-2 flex items-center gap-2">
              <b className="text-[14px]">{t.name}</b>
              {t.isNew && <span className="text-[10.5px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">নতুন</span>}
            </div>
            <p className="text-[12px] text-neutral-500 leading-snug mt-0.5">{t.about}</p>
            <p className="text-[11px] text-neutral-400 mt-1">{t.sizes.map((s) => SIZES[s]?.label).filter(Boolean).join(' · ')}</p>
          </button>
          <button type="button" aria-pressed={favs.includes(t.key)} aria-label={favs.includes(t.key) ? `পছন্দ থেকে সরান: ${t.name}` : `পছন্দে রাখুন: ${t.name}`} onClick={() => flip(t.key)} className={`absolute top-4 right-4 w-8 h-8 rounded-full shadow text-[16px] leading-none ${favs.includes(t.key) ? 'bg-amber-400 text-white' : 'bg-white/90 text-neutral-400 hover:text-amber-500'}`}>
            {favs.includes(t.key) ? '★' : '☆'}
          </button>
          </div>
        ))}
      </div>
      {!list.length && <p className="py-8 text-center text-[13.5px] text-neutral-500">{cat === 'fav' && !q ? 'এখনো কিছু পছন্দে নেই। যেকোনো ডিজাইনের কোণের ☆ চাপুন।' : 'এই নামে কোনো ডিজাইন নেই।'}</p>}
      {saved.length > 0 && (
        <Card className="p-4">
          <h3 className="font-bold mb-2">সেভ করা ডিজাইন (এই ব্রাউজারে)</h3>
          <ul className="divide-y divide-neutral-100">
            {saved.map((s) => (
              <li key={s.id} className="py-2 flex items-center gap-3 text-[13px]">
                <span className="flex-1">
                  <b>{s.name}</b> <span className="text-neutral-400">· {templateOf(s.tpl)?.name} · {new Date(s.at).toLocaleString('bn-BD')}</span>
                </span>
                <Button size="sm" variant="secondary" onClick={() => open(s.tpl, s.id)}>খুলুন</Button>
                <button
                  type="button"
                  className="text-red-600 text-[12px]"
                  onClick={() => {
                    const n = saved.filter((x) => x.id !== s.id)
                    writeLS(LS_SAVED, n)
                    setSaved(n)
                  }}
                >
                  মুছুন
                </button>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <Card className="p-4 text-[13px] text-neutral-600 leading-relaxed">
        <b>কীভাবে কাজ করে:</b> সব ডিজাইন আপনার ব্রাউজারেই আঁকা হয় — সার্ভারে কোনো ছবি যায় না (শুধু সনদের নম্বর)। ডেস্কটপে Chrome বা Edge-এ সবচেয়ে ভালো চলে। ছবি দিলে “পেছন মুছুন” চাপলে মানুষটি আলাদা হয়ে ডিজাইনের ওপর দাঁড়ায়। প্রিভিউতে লেখা, ব্যাজ, শেপ, লোগো বা QR টেনে সরান, কোণ ধরে বড়-ছোট করুন।
      </Card>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Editor
// ---------------------------------------------------------------------------

function Editor({ tpl, org, assets, savedId, onBack }: { tpl: Template; org: OrgInfo; assets: BrandAssets; savedId: string | null; onBack: () => void }) {
  const initial = useMemo<Doc>(() => {
    if (savedId === 'draft') {
      const d = readLS<Doc | null>(LS_DRAFT, null)
      if (d && d.tpl === tpl.key) return { ...newDoc(tpl, org), ...d }
    } else if (savedId) {
      const s = readLS<Saved[]>(LS_SAVED, []).find((x) => x.id === savedId)
      if (s) return { tpl: s.tpl, size: s.size, pal: s.pal, values: s.values, layers: s.layers }
    }
    return newDoc(tpl, org)
  }, [tpl, org, savedId])
  const [doc, setDocRaw] = useState<Doc>(initial)
  const past = useRef<Doc[]>([])
  const future = useRef<Doc[]>([])
  const [, force] = useState(0)
  const [sel, setSel] = useState<string | null>(null)
  const [tab, setTab] = useState<'fields' | 'add' | 'layers' | 'batch'>('fields')
  const [guide, setGuide] = useState(true)
  const [msg, setMsg] = useState<{ kind: 'error' | 'success' | 'info'; text: string } | null>(null)
  const [busy, setBusy] = useState('')
  useEffect(() => {
    writeLS(LS_RECENT, [tpl.key, ...readLS<string[]>(LS_RECENT, []).filter((k) => k !== tpl.key)].slice(0, 8))
  }, [tpl])

  /** a change that can be undone */
  const commit = useCallback((fn: (d: Doc) => Doc) => {
    setDocRaw((d) => {
      past.current = [...past.current.slice(-59), d]
      future.current = []
      return fn(d)
    })
    force((n) => n + 1)
  }, [])
  /** a live change (dragging): no history step */
  const live = useCallback((fn: (d: Doc) => Doc) => setDocRaw(fn), [])
  const undo = useCallback(() => {
    const p = past.current.pop()
    if (!p) return
    setDocRaw((d) => {
      future.current.push(d)
      return p
    })
    force((n) => n + 1)
  }, [])
  const redo = useCallback(() => {
    const f = future.current.pop()
    if (!f) return
    setDocRaw((d) => {
      past.current.push(d)
      return f
    })
    force((n) => n + 1)
  }, [])

  // autosave (debounced)
  useEffect(() => {
    const t = setTimeout(() => {
      if (!writeLS(LS_DRAFT, doc)) writeLS(LS_DRAFT, { ...doc, values: Object.fromEntries(Object.entries(doc.values).filter(([, v]) => !String(v).startsWith('data:'))), layers: doc.layers.filter((l) => l.kind !== 'image') })
    }, 600)
    return () => clearTimeout(t)
  }, [doc])

  const setVal = (k: string, v: string) => commit((d) => ({ ...d, values: { ...d.values, [k]: v } }))
  const verifyPreview = `https://${(org.website || 'meeha.news').replace(/^https?:\/\//, '').replace(/\/$/, '')}/sonod/xxxxxxxx`
  const { svg } = useMemo(() => renderSvg({ tpl, values: doc.values, size: doc.size, pal: doc.pal, layers: doc.layers, org, assets, verify: verifyPreview, guide }), [tpl, doc, org, assets, guide, verifyPreview])
  const size = SIZES[doc.size] ?? SIZES[tpl.sizes[0]]
  const selLayer = doc.layers.find((l) => l.id === sel) || null

  const updLayer = (id: string, p: Partial<Layer>, hist = true) => (hist ? commit : live)((d) => ({ ...d, layers: d.layers.map((l) => (l.id === id ? { ...l, ...p } : l)) }))
  const addLayer = (l: Omit<Layer, 'id'>) => {
    const n = { ...l, id: uid() } as Layer
    commit((d) => ({ ...d, layers: [...d.layers, n] }))
    setSel(n.id)
    setTab('layers')
  }
  const delLayer = (id: string) => {
    commit((d) => ({ ...d, layers: d.layers.filter((l) => l.id !== id) }))
    setSel(null)
  }
  const dupLayer = (id: string) => {
    const l = doc.layers.find((x) => x.id === id)
    if (!l) return
    const n = { ...l, id: uid(), x: Math.min(0.95, l.x + 0.03), y: Math.min(0.95, l.y + 0.03) }
    commit((d) => ({ ...d, layers: [...d.layers, n] }))
    setSel(n.id)
  }
  /** Copy here, paste in this or another design. */
  const copyLayer = (id: string) => {
    const l = doc.layers.find((x) => x.id === id)
    if (l) setMsg(writeLS(LS_CLIP, l) ? { kind: 'info', text: 'লেয়ার কপি হয়েছে। অন্য ডিজাইনেও বসাতে পারবেন (Ctrl+V বা “পেস্ট”)।' } : { kind: 'error', text: 'ছবিটি বড়, তাই কপি করে রাখা গেল না।' })
  }
  const pasteLayer = () => {
    const l = readLS<Layer | null>(LS_CLIP, null)
    if (l?.kind) addLayer({ ...l, x: Math.min(0.9, l.x + 0.02), y: Math.min(0.9, l.y + 0.02), locked: false, hidden: false })
    else setMsg({ kind: 'info', text: 'আগে কোনো লেয়ার কপি করুন।' })
  }
  const moveZ = (id: string, dir: 1 | -1) =>
    commit((d) => {
      const i = d.layers.findIndex((l) => l.id === id)
      const j = i + dir
      if (i < 0 || j < 0 || j >= d.layers.length) return d
      const a = [...d.layers]
      ;[a[i], a[j]] = [a[j], a[i]]
      return { ...d, layers: a }
    })

  // keyboard: undo/redo, delete, duplicate, nudge
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
      const mod = e.ctrlKey || e.metaKey
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        if (e.shiftKey) redo()
        else undo()
      } else if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault()
        redo()
      } else if (sel && mod && e.key.toLowerCase() === 'd') {
        e.preventDefault()
        dupLayer(sel)
      } else if (sel && mod && e.key.toLowerCase() === 'c' && !window.getSelection()?.toString()) {
        e.preventDefault()
        copyLayer(sel)
      } else if (mod && e.key.toLowerCase() === 'v') {
        e.preventDefault()
        pasteLayer()
      } else if (sel && (e.key === 'Delete' || e.key === 'Backspace')) {
        e.preventDefault()
        delLayer(sel)
      } else if (sel && e.key.startsWith('Arrow')) {
        e.preventDefault()
        const st = e.shiftKey ? 0.02 : 0.004
        const l = doc.layers.find((x) => x.id === sel)
        if (!l || l.locked) return
        const dx = e.key === 'ArrowLeft' ? -st : e.key === 'ArrowRight' ? st : 0
        const dy = e.key === 'ArrowUp' ? -st : e.key === 'ArrowDown' ? st : 0
        updLayer(sel, { x: l.x + dx, y: l.y + dy })
      } else if (e.key === 'Escape') setSel(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  // ------------------------------------------------------------- export
  // a sample name (the placeholder) gets no number, so previews do not fill the register
  const certNeedsNo = tpl.cat === 'cert' && on(doc.values.show_qr) && !!doc.values.name?.trim() && doc.values.name.trim() !== tpl.defaults(org).name
  async function issue(people: { name: string; role: string }[]) {
    const r = await CertsApi.issue({
      event: { title: doc.values.event || '', kind: doc.values.kind || '', date: doc.values.date || '', venue: doc.values.venue || '', template: tpl.key },
      title: doc.values.title || '',
      people,
    })
    return r.items
  }
  async function pagesFor(sizes: string[]) {
    let values = doc.values
    let verify: string | undefined
    if (certNeedsNo) {
      try {
        const [c] = await issue([{ name: doc.values.name || '', role: doc.values.role || '' }])
        if (c) {
          values = { ...values, _serial: c.serial }
          verify = c.url
        }
      } catch (e) {
        setMsg({ kind: 'error', text: `সনদের নম্বর নেওয়া যায়নি (${e instanceof Error ? e.message : ''})। প্লাগইন newsroom-os 1.39.0 বসানো আছে কি না দেখুন, অথবা “যাচাই QR” বন্ধ করে নামান।` })
        throw e
      }
    }
    return sizes.map((s) => renderPage({ tpl, values, size: s, pal: doc.pal, layers: doc.layers, org, assets, verify }))
  }
  async function doExport(fmt: Format) {
    setBusy(fmt)
    setMsg(null)
    try {
      const [p] = await pagesFor([doc.size])
      await exportPages([p], fmt, `${fileName(tpl, doc.values)}-${size.key}`, p.dpi)
    } catch (e) {
      if (!msg) setMsg({ kind: 'error', text: e instanceof Error ? e.message : 'ডাউনলোড করা যায়নি।' })
    } finally {
      setBusy('')
    }
  }
  async function copyPng() {
    setBusy('copy')
    setMsg(null)
    try {
      // the promise goes in at once: some browsers only allow the clipboard during the press itself
      const blob = pagesFor([doc.size]).then(async ([p]) => canvasBlob(await rasterize(p, p.dpi, ''), 'image/png'))
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
      setMsg({ kind: 'success', text: 'ছবি কপি হয়েছে। ফেসবুক, মেসেঞ্জার বা ওয়ার্ডে পেস্ট করুন।' })
    } catch {
      setMsg({ kind: 'error', text: 'এই ব্রাউজারে ছবি কপি করা গেল না। PNG নামিয়ে নিন।' })
    } finally {
      setBusy('')
    }
  }
  async function exportAll() {
    setBusy('zip')
    setMsg(null)
    try {
      const pages = await pagesFor(tpl.sizes)
      const files: { name: string; blob: Blob }[] = []
      for (const p of pages) {
        const sd = SIZES[p.name ?? '']
        const print = !!sd?.print
        const c = await rasterize(p, p.dpi, print ? '#ffffff' : '')
        files.push({ name: `${sd?.label ?? p.name} ${sd ? `${c.width}x${c.height}` : ''}.${print ? 'jpg' : 'png'}`.trim(), blob: await canvasBlob(c, print ? 'image/jpeg' : 'image/png') })
        if (print) files.push({ name: `${sd?.label ?? p.name} (প্রিন্ট).pdf`, blob: await pdfFromPages([p], p.dpi, tpl.name) })
      }
      await saveBlob(await makeZip(files), `${fileName(tpl, doc.values)}-সব-মাপ.zip`)
      setMsg({ kind: 'success', text: `${bnDigits(pages.length)}টি মাপ এক ZIP-এ নামানো হয়েছে।` })
    } catch (e) {
      setMsg({ kind: 'error', text: e instanceof Error ? e.message : 'ZIP বানানো যায়নি।' })
    } finally {
      setBusy('')
    }
  }
  function saveDesign() {
    const name = window.prompt('ডিজাইনের নাম', fileName(tpl, doc.values))
    if (!name) return
    const list = readLS<Saved[]>(LS_SAVED, [])
    const item: Saved = { ...doc, id: savedId && savedId !== 'draft' ? savedId : uid(), name, at: Date.now() }
    const n = [item, ...list.filter((x) => x.id !== item.id)].slice(0, 40)
    setMsg(writeLS(LS_SAVED, n) ? { kind: 'success', text: 'এই ব্রাউজারে সেভ হয়েছে।' } : { kind: 'error', text: 'ব্রাউজারের জায়গা ভরে গেছে — বড় ছবিসহ ডিজাইন সেভ হয়নি। পুরোনো সেভ মুছে আবার চেষ্টা করুন।' })
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={onBack} className="text-[13px] text-brand-700 font-semibold">
          ← সব ডিজাইন
        </button>
        <h1 className="text-xl font-bold mr-auto">{tpl.name}</h1>
        <Button size="sm" variant="secondary" onClick={undo} disabled={!past.current.length}>
          ↶ আগের অবস্থা
        </Button>
        <Button size="sm" variant="secondary" onClick={redo} disabled={!future.current.length}>
          ↷
        </Button>
        <Button size="sm" variant="secondary" onClick={saveDesign}>💾 সেভ</Button>
        <Button
          onClick={() => {
            if (window.confirm('সব লেখা আর লেয়ার শুরুর অবস্থায় ফিরবে। নিশ্চিত?')) commit(() => newDoc(tpl, org))
          }}
        >
          নতুন করে
        </Button>
      </div>
      {msg && <Banner kind={msg.kind}>{msg.text}</Banner>}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_400px]">
        {/* ------------------------------------------------ preview */}
        {/* on a phone the picture stays in sight while the panel under it is used */}
        <div className="min-w-0 max-lg:contents lg:space-y-3">
          <div className="flex gap-1.5 min-w-0 overflow-x-auto lg:flex-wrap pb-1 [&>button]:shrink-0">
            {tpl.sizes.map((s) => (
              <button key={s} type="button" title={SIZES[s]?.hint} onClick={() => commit((d) => ({ ...d, size: s }))} className={`px-2.5 py-1 rounded-lg text-[12.5px] border ${doc.size === s ? 'bg-neutral-900 text-white border-neutral-900' : 'bg-white border-neutral-200'}`}>
                {SIZES[s]?.label}
              </button>
            ))}
          </div>
          <p className="text-[12px] text-neutral-500 -mt-1">
            {size.hint}
            {size.safe && (
              <label className="ml-3 inline-flex items-center gap-1">
                <input type="checkbox" checked={guide} onChange={(e) => setGuide(e.target.checked)} /> সব ডিভাইসে দেখা যায় এমন জায়গা দেখান
              </label>
            )}
          </p>
          <Stage svg={svg} ratio={size.w / size.h} layers={doc.layers} sel={sel} setSel={setSel} live={(id, p) => updLayer(id, p, false)} begin={() => commit((d) => d)} onEdit={() => setTab('layers')} />
          <div className="flex flex-wrap gap-2 items-center">
            {(['png', 'jpg', 'pdf'] as Format[]).map((f) => (
              <button key={f} type="button" disabled={!!busy} onClick={() => doExport(f)} className={`px-3.5 py-2 rounded-xl text-[13px] font-semibold border disabled:opacity-60 ${f === (size.print ? 'pdf' : 'png') ? 'bg-brand-600 text-white border-brand-600' : 'bg-white border-neutral-200'}`}>
                {busy === f ? 'তৈরি হচ্ছে…' : `⬇ ${f.toUpperCase()}`}
              </button>
            ))}
            <button type="button" disabled={!!busy} onClick={copyPng} className="px-3.5 py-2 rounded-xl text-[13px] font-semibold border bg-white border-neutral-200 disabled:opacity-60" data-testid="copy-png">
              {busy === 'copy' ? 'কপি হচ্ছে…' : 'ছবি কপি'}
            </button>
            {tpl.sizes.length > 1 && (
              <button type="button" disabled={!!busy} onClick={exportAll} className="px-3.5 py-2 rounded-xl text-[13px] font-semibold border bg-emerald-600 text-white border-emerald-600 disabled:opacity-60">
                {busy === 'zip' ? 'সব মাপ বানানো হচ্ছে…' : `⬇ সব ${bnDigits(tpl.sizes.length)}টি মাপ একসাথে (ZIP)`}
              </button>
            )}
          </div>
          {size.print && <p className="text-[12px] text-neutral-500">প্রিন্টের মাপ: PDF নিন — প্রেসে ঠিক মাপে ছাপা হবে। কিনারা থেকে অন্তত ৫ মিমি ভেতরে লেখা রাখা আছে।</p>}
        </div>

        {/* ------------------------------------------------ side panel */}
        <Card className="p-0 overflow-hidden self-start">
          <div className="flex border-b border-neutral-200 text-[13px] font-semibold">
            {(
              [
                ['fields', 'লেখা ও ছবি'],
                ['add', '+ যোগ করুন'],
                ['layers', `লেয়ার (${doc.layers.length})`],
                ...(tpl.cat === 'cert' ? [['batch', 'একসাথে অনেক']] : []),
              ] as [typeof tab, string][]
            ).map(([k, l]) => (
              <button key={k} type="button" onClick={() => setTab(k)} className={`flex-1 py-2.5 ${tab === k ? 'text-brand-700 border-b-2 border-brand-600' : 'text-neutral-500'}`}>
                {l}
              </button>
            ))}
          </div>
          <div className="p-4 space-y-4 max-h-[78vh] overflow-y-auto">
            {tab === 'fields' && <FieldsPanel tpl={tpl} doc={doc} setVal={setVal} commit={commit} setMsg={setMsg} />}
            {tab === 'add' && <AddPanel addLayer={addLayer} org={org} />}
            {tab === 'layers' && <LayersPanel doc={doc} sel={sel} setSel={setSel} layer={selLayer} upd={updLayer} del={delLayer} dup={dupLayer} moveZ={moveZ} copy={copyLayer} paste={pasteLayer} commit={commit} />}
            {tab === 'batch' && <BatchPanel tpl={tpl} doc={doc} org={org} assets={assets} issue={issue} setMsg={setMsg} />}
          </div>
        </Card>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Stage: the preview with draggable layer boxes on top
// ---------------------------------------------------------------------------

function Stage({ svg, ratio, layers, sel, setSel, live, begin, onEdit }: { svg: string; ratio: number; layers: Layer[]; sel: string | null; setSel: (id: string | null) => void; live: (id: string, p: Partial<Layer>) => void; begin: () => void; onEdit: () => void }) {
  const box = useRef<HTMLDivElement>(null)
  const drag = useRef<{ id: string; mode: 'move' | 'size' | 'turn'; sx: number; sy: number; l: Layer } | null>(null)
  /** Lines the layer is held by: fractions across and down. */
  const [snap, setSnap] = useState<{ v: number | null; h: number | null }>({ v: null, h: null })
  const html = useMemo(() => fitSvg(svg), [svg])

  function down(e: RPointerEvent, l: Layer, mode: 'move' | 'size' | 'turn') {
    e.stopPropagation()
    setSel(l.id)
    if (l.locked) return
    begin()
    drag.current = { id: l.id, mode, sx: e.clientX, sy: e.clientY, l }
    ;(e.target as HTMLElement).setPointerCapture(e.pointerId)
  }
  function move(e: RPointerEvent) {
    const d = drag.current
    const r = box.current?.getBoundingClientRect()
    if (!d || !r) return
    const dx = (e.clientX - d.sx) / r.width
    const dy = (e.clientY - d.sy) / r.height
    if (d.mode === 'move') {
      let x = d.l.x + dx
      let y = d.l.y + dy
      // r70: the middle, the margins, and the edges and middles of the other layers (Alt = free)
      const others = layers.filter((o) => o.id !== d.id && !o.hidden)
      const hold = (at: number, len: number, lines: number[], px: number): [number, number | null] => {
        let best: [number, number, number] | null = null
        for (const line of lines)
          for (const part of [len / 2, 0, len]) {
            const gap = Math.abs(at + part - line)
            if (gap < 7 / px && (!best || gap < best[0])) best = [gap, line - part, line]
          }
        return best && !e.altKey ? [best[1], best[2]] : [at, null]
      }
      const m = 0.04
      const [nx, v] = hold(x, d.l.w, [0.5, m, 1 - m, 0, 1, ...others.flatMap((o) => [o.x, o.x + o.w / 2, o.x + o.w])], r.width)
      const [ny, h] = hold(y, d.l.h, [0.5, m * ratio, 1 - m * ratio, 0, 1, ...others.flatMap((o) => [o.y, o.y + o.h / 2, o.y + o.h])], r.height)
      x = nx
      y = ny
      setSnap({ v, h })
      live(d.id, { x, y })
    } else if (d.mode === 'turn') {
      const cx = r.left + (d.l.x + d.l.w / 2) * r.width
      const cy = r.top + (d.l.y + d.l.h / 2) * r.height
      let a = Math.round((Math.atan2(e.clientY - cy, e.clientX - cx) * 180) / Math.PI + 90)
      if (a > 180) a -= 360
      const near = Math.round(a / 45) * 45
      live(d.id, { rot: !e.altKey && Math.abs(a - near) <= 4 ? near : a })
    } else {
      const keep = d.l.kind === 'logo' || d.l.kind === 'qr' || d.l.kind === 'image'
      let w = Math.max(0.03, d.l.w + dx)
      let h = Math.max(0.02, d.l.h + dy)
      if (keep || e.shiftKey) {
        const k = Math.max(w / d.l.w, h / d.l.h)
        w = d.l.w * k
        h = d.l.h * k
      }
      live(d.id, { w, h })
    }
  }
  function up() {
    drag.current = null
    setSnap({ v: null, h: null })
  }

  return (
    <div className="bg-[repeating-conic-gradient(#e5e7eb_0_25%,#f8fafc_0_50%)] [background-size:20px_20px] rounded-2xl p-3 flex justify-center min-w-0 overflow-x-clip max-lg:sticky max-lg:top-16 max-lg:z-20 max-lg:p-2 max-lg:shadow-lg">
      <div ref={box} className="relative w-full select-none touch-none shadow-xl max-w-[var(--sm)] lg:max-w-[var(--lg)]" style={{ '--sm': `${Math.round(ratio * 32)}vh`, '--lg': ratio < 0.8 ? `${Math.round(ratio * 78)}vh` : 'none', aspectRatio: String(ratio) } as CSSProperties} onPointerDown={() => setSel(null)} onPointerMove={move} onPointerUp={up} data-testid="design-stage">
        <div className="absolute inset-0 [&_svg]:w-full [&_svg]:h-full" dangerouslySetInnerHTML={{ __html: html }} />
        {snap.v !== null && <div className="absolute top-0 bottom-0 w-px bg-fuchsia-500 pointer-events-none" style={{ left: `${snap.v * 100}%` }} />}
        {snap.h !== null && <div className="absolute left-0 right-0 h-px bg-fuchsia-500 pointer-events-none" style={{ top: `${snap.h * 100}%` }} />}
        {layers.map((l) =>
          l.hidden ? null : (
            <div
              key={l.id}
              onPointerDown={(e) => down(e, l, 'move')}
              onDoubleClick={onEdit}
              data-testid="stage-layer"
              className={`absolute ${l.locked ? 'cursor-default' : 'cursor-move'} ${sel === l.id ? 'outline outline-2 outline-sky-500' : 'hover:outline hover:outline-1 hover:outline-sky-300'}`}
              style={{ left: `${l.x * 100}%`, top: `${l.y * 100}%`, width: `${l.w * 100}%`, height: `${l.h * 100}%`, transform: l.rot ? `rotate(${l.rot}deg)` : undefined }}
            >
              {sel === l.id && !l.locked && (
                <>
                  <div onPointerDown={(e) => down(e, l, 'size')} className="absolute -right-2 -bottom-2 w-4 h-4 rounded-full bg-white border-2 border-sky-500 cursor-nwse-resize after:absolute after:-inset-3 after:content-['']" />
                  <div onPointerDown={(e) => down(e, l, 'turn')} title="ঘোরান" data-testid="turn" className={`absolute left-1/2 -ml-2.5 w-5 h-5 rounded-full bg-sky-500 border-2 border-white text-white grid place-items-center text-[12px] leading-none cursor-grab after:absolute after:-inset-2 after:content-[''] ${l.y < 0.09 ? '-bottom-8' : '-top-8'}`}>
                    ↻
                  </div>
                </>
              )}
            </div>
          ),
        )}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Fields
// ---------------------------------------------------------------------------

function MarkText({ f, value, onChange }: { f: DField; value: string; onChange: (v: string) => void }) {
  const ref = useRef<HTMLTextAreaElement & HTMLInputElement>(null)
  const [txt, setTxt] = useState(value)
  useEffect(() => setTxt(value), [value])
  const mark = () => {
    const el = ref.current
    if (!el) return
    const a = el.selectionStart ?? 0
    const b = el.selectionEnd ?? 0
    if (a === b) return
    const n = `${txt.slice(0, a)}**${txt.slice(a, b)}**${txt.slice(b)}`
    setTxt(n)
    onChange(n)
  }
  const props = { ref, className: inputClass, value: txt, placeholder: f.placeholder, onChange: (e: ChangeEvent<HTMLTextAreaElement & HTMLInputElement>) => setTxt(e.target.value), onBlur: () => txt !== value && onChange(txt) }
  return (
    <div>
      {f.type === 'textarea' ? <textarea rows={f.rows ?? 3} {...props} /> : <input {...props} />}
      {f.mark && (
        <button type="button" onClick={mark} className="mt-1 text-[11.5px] px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold">
          বাছাই করা শব্দ রঙিন করুন (**…**)
        </button>
      )}
    </div>
  )
}

function ImageField({ f, value, onChange, setMsg }: { f: DField; value: string; onChange: (v: string) => void; setMsg: (m: { kind: 'error' | 'success' | 'info'; text: string } | null) => void }) {
  const [busy, setBusy] = useState('')
  const [post, setPost] = useState('')
  const [lib, setLib] = useState(false)
  async function pick(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      onChange(await fileToDataUrl(file, 1800, file.type === 'image/png' ? 'image/png' : 'image/jpeg'))
    } catch (er) {
      setMsg({ kind: 'error', text: er instanceof Error ? er.message : 'ছবি পড়া যায়নি।' })
    }
  }
  async function cut() {
    setBusy('cut')
    try {
      const { cutoutPerson } = await import('../lib/photocard/cutout')
      const r = await cutoutPerson(value)
      onChange(await blobToDataUrl(r.blob))
      setMsg({ kind: 'success', text: 'পেছন মোছা হয়েছে — মানুষটি এখন ডিজাইনের ওপর দাঁড়াবে।' })
    } catch (er) {
      setMsg({ kind: 'error', text: `পেছন মোছা যায়নি: ${er instanceof Error ? er.message : ''}` })
    } finally {
      setBusy('')
    }
  }
  async function fromPost() {
    if (!post.trim()) return
    setBusy('post')
    try {
      const s = await PhotocardApi.source(post.trim())
      const b = s.image_id ? await PhotocardApi.imageById(s.image_id, 'full') : s.image ? await PhotocardApi.imageByUrl(s.image) : null
      if (!b) throw new Error('পোস্টে ছবি নেই।')
      onChange(await fileToDataUrl(new File([b], 'post.jpg', { type: b.type || 'image/jpeg' }), 1800))
    } catch (er) {
      setMsg({ kind: 'error', text: er instanceof Error ? er.message : 'পোস্টের ছবি আনা যায়নি।' })
    } finally {
      setBusy('')
    }
  }
  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-2">
        {value ? <img src={value} alt="" className="w-14 h-14 object-cover rounded-lg border bg-[repeating-conic-gradient(#e5e7eb_0_25%,#fff_0_50%)] [background-size:10px_10px]" /> : <div className="w-14 h-14 rounded-lg border border-dashed grid place-items-center text-neutral-400 text-[11px]">ছবি নেই</div>}
        <label className="px-2.5 py-1.5 rounded-lg border text-[12.5px] cursor-pointer bg-white">
          ছবি দিন
          <input type="file" accept="image/*" className="hidden" onChange={pick} />
        </label>
        <button type="button" disabled={!!busy} onClick={() => setLib(true)} className="px-2.5 py-1.5 rounded-lg border text-[12.5px] bg-white">
          {busy === 'lib' ? 'আনা হচ্ছে…' : 'গ্যালারি'}
        </button>
        {lib && (
          <MediaGallery
            onClose={() => setLib(false)}
            onSelect={(img) => {
              setLib(false)
              setBusy('lib')
              libraryPic(img)
                .then(onChange, () => setMsg({ kind: 'error', text: 'গ্যালারির ছবিটি আনা যায়নি।' }))
                .finally(() => setBusy(''))
            }}
          />
        )}
        {value && f.cutout && (
          <button type="button" disabled={!!busy} onClick={cut} className="px-2.5 py-1.5 rounded-lg text-[12.5px] bg-violet-600 text-white disabled:opacity-60">
            {busy === 'cut' ? 'মোছা হচ্ছে…' : '✂ পেছন মুছুন'}
          </button>
        )}
        {value && (
          <button type="button" onClick={() => onChange('')} className="text-[12px] text-red-600">
            সরান
          </button>
        )}
      </div>
      <div className="flex gap-1.5">
        <input className={`${inputClass} !py-1 text-[12.5px]`} placeholder="পোস্টের আইডি বা লিংক থেকে ছবি" value={post} onChange={(e) => setPost(e.target.value)} />
        <button type="button" disabled={!!busy} onClick={fromPost} className="px-2.5 rounded-lg border text-[12px] bg-white whitespace-nowrap">
          {busy === 'post' ? 'আনা হচ্ছে…' : 'আনুন'}
        </button>
      </div>
    </div>
  )
}

function FieldsPanel({ tpl, doc, setVal, commit, setMsg }: { tpl: Template; doc: Doc; setVal: (k: string, v: string) => void; commit: (fn: (d: Doc) => Doc) => void; setMsg: (m: { kind: 'error' | 'success' | 'info'; text: string } | null) => void }) {
  const [busy, setBusy] = useState(false)
  const [post, setPost] = useState('')
  const hasPlatform = tpl.fields.some((f) => f.key === 'platform') && tpl.fields.some((f) => f.key === 'count')

  async function realCount() {
    setBusy(true)
    try {
      const o = await ViApi.overview('lifetime')
      const p = o.platforms.find((x) => x.key === doc.values.platform)
      if (!p || !p.followers) throw new Error('এই প্ল্যাটফর্মের ফলোয়ার সংখ্যা ইনসাইটে নেই (ভিউ/ইনসাইট-এ অ্যাকাউন্ট যুক্ত করুন)।')
      const m = lastMilestone(p.followers)
      setVal('count', String(m))
      setMsg({ kind: 'info', text: `এখন ${bigNumber(String(p.followers))} — শেষ পার হওয়া মাইলফলক ${bigNumber(String(m))} বসানো হলো। পরেরটা ${bigNumber(String(nextMilestone(p.followers)))}।` })
    } catch (e) {
      setMsg({ kind: 'error', text: e instanceof Error ? e.message : 'সংখ্যা আনা যায়নি।' })
    } finally {
      setBusy(false)
    }
  }
  async function fromPost() {
    if (!post.trim()) return
    setBusy(true)
    try {
      const s = await PhotocardApi.source(post.trim())
      const tKey = tpl.fields.find((f) => ['headline', 'title'].includes(f.key))?.key
      const iKey = tpl.fields.find((f) => f.type === 'image')?.key
      let img = ''
      if (iKey) {
        const b = s.image_id ? await PhotocardApi.imageById(s.image_id, 'full') : s.image ? await PhotocardApi.imageByUrl(s.image) : null
        if (b) img = await fileToDataUrl(new File([b], 'post.jpg', { type: b.type || 'image/jpeg' }), 1800)
      }
      commit((d) => ({ ...d, values: { ...d.values, ...(tKey ? { [tKey]: s.title } : {}), ...(img && iKey ? { [iKey]: img } : {}), ...(tpl.fields.some((f) => f.key === 'kicker') && s.category ? { kicker: s.category } : {}) } }))
      setMsg({ kind: 'success', text: 'পোস্টের শিরোনাম ও ছবি বসানো হয়েছে।' })
    } catch (e) {
      setMsg({ kind: 'error', text: e instanceof Error ? e.message : 'পোস্ট আনা যায়নি।' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      {(tpl.cat === 'thumb' || tpl.cat === 'social' || tpl.cat === 'newsroom' || tpl.cat === 'style') && (
        <div className="rounded-xl bg-sky-50 p-2.5 space-y-1.5">
          <p className="text-[12px] text-sky-900 font-semibold">⚡ পোস্ট থেকে নিজে ভরুন</p>
          <div className="flex gap-1.5">
            <input className={`${inputClass} !py-1 text-[12.5px]`} placeholder="পোস্টের আইডি বা লিংক" value={post} onChange={(e) => setPost(e.target.value)} />
            <Button size="sm" variant="secondary" onClick={fromPost} disabled={busy}>
              আনুন
            </Button>
          </div>
        </div>
      )}
      {hasPlatform && (
        <div className="rounded-xl bg-emerald-50 p-2.5 flex items-center gap-2">
          <p className="text-[12px] text-emerald-900 flex-1">ইনসাইট থেকে আসল ফলোয়ার সংখ্যা এনে শেষ মাইলফলকটি বসান।</p>
          <Button size="sm" variant="secondary" onClick={realCount} disabled={busy}>
            আনুন
          </Button>
        </div>
      )}
      {tpl.presets && (
        <div className="flex flex-wrap gap-1.5">
          {tpl.presets.map((p) => (
            <button key={p.label} type="button" onClick={() => commit((d) => ({ ...d, values: { ...d.values, ...p.values } }))} className="px-2 py-1 rounded-lg bg-neutral-100 text-[12px]">
              {p.label}
            </button>
          ))}
        </div>
      )}
      <div>
        <p className="text-[12px] font-semibold text-neutral-600 mb-1">রং</p>
        <div className="flex flex-wrap gap-1.5">
          {[...PALS, { key: 'brand', label: 'মিহার রং', a: '#025AB2', b: '#025AB2', c: '#fff', acc: '#FFC20E', accInk: '#000' }].map((p) => (
            <button key={p.key} type="button" title={p.label} onClick={() => commit((d) => ({ ...d, pal: p.key }))} className={`w-8 h-8 rounded-full border-2 ${doc.pal === p.key ? 'border-neutral-900 scale-110' : 'border-white shadow'}`} style={{ background: `linear-gradient(135deg, ${p.a} 0 50%, ${p.b} 50% 75%, ${p.acc} 75%)` }} />
          ))}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-x-3 gap-y-3">
        {tpl.fields
          .filter((f) => !f.when || f.when[1].includes(doc.values[f.when[0]] ?? ''))
          .map((f) => (
            <div key={f.key} className={f.half ? '' : 'col-span-2'}>
              <label className="block text-[12px] font-semibold text-neutral-600 mb-1">{f.label}</label>
              {f.type === 'select' ? (
                <select className={inputClass} value={doc.values[f.key] ?? ''} onChange={(e) => setVal(f.key, e.target.value)}>
                  {f.options?.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              ) : f.type === 'toggle' ? (
                <label className="inline-flex items-center gap-2 text-[13px]">
                  <input type="checkbox" checked={on(doc.values[f.key])} onChange={(e) => setVal(f.key, e.target.checked ? '1' : '')} /> চালু
                </label>
              ) : f.type === 'image' ? (
                <ImageField f={f} value={doc.values[f.key] ?? ''} onChange={(v) => setVal(f.key, v)} setMsg={setMsg} />
              ) : f.type === 'date' ? (
                <input type="date" className={inputClass} value={doc.values[f.key] ?? ''} onChange={(e) => setVal(f.key, e.target.value)} />
              ) : f.type === 'color' ? (
                <input type="color" className="h-9 w-16" value={doc.values[f.key] || '#025AB2'} onChange={(e) => setVal(f.key, e.target.value)} />
              ) : (
                <MarkText f={f} value={doc.values[f.key] ?? ''} onChange={(v) => setVal(f.key, v)} />
              )}
              {f.help && <p className="text-[11px] text-neutral-400 mt-0.5 leading-snug">{f.help}</p>}
            </div>
          ))}
      </div>
    </>
  )
}

// ---------------------------------------------------------------------------
// Add layers
// ---------------------------------------------------------------------------

function AddPanel({ addLayer, org }: { addLayer: (l: Omit<Layer, 'id'>) => void; org: OrgInfo }) {
  const [qrText, setQrText] = useState(`https://${(org.website || 'meeha.news').replace(/^https?:\/\//, '')}`)
  const [lib, setLib] = useState(false)
  const [err, setErr] = useState('')
  const putPic = (src: string) => addLayer({ kind: 'image', x: 0.35, y: 0.3, w: 0.3, h: 0.3, src })
  async function pic(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    const src = await fileToDataUrl(file, 1400, file.type === 'image/png' ? 'image/png' : 'image/jpeg')
    putPic(src)
  }
  return (
    <>
      <div>
        <p className="text-[12px] font-semibold text-neutral-600 mb-1.5">লেখা</p>
        <div className="flex flex-wrap gap-1.5">
          <Button size="sm" variant="secondary" onClick={() => addLayer({ kind: 'text', x: 0.1, y: 0.4, w: 0.8, h: 0.12, text: 'নতুন লেখা — **রঙিন শব্দ**', color: '#FFFFFF', color2: '#FFC20E', weight: 700, font: 'bn', align: 'middle' })}>+ বড় লেখা</Button>
          <Button size="sm" variant="secondary" onClick={() => addLayer({ kind: 'text', x: 0.1, y: 0.8, w: 0.8, h: 0.05, text: 'ছোট লেখা', color: '#FFFFFF', weight: 500, font: 'bn', align: 'start' })}>+ ছোট লেখা</Button>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 mt-2" data-testid="text-styles">
          {TEXT_STYLES.map((s) => (
            <button key={s.label} type="button" title={s.label} onClick={() => addLayer({ ...s.layer, kind: 'text', x: 0.5 - s.layer.w / 2, y: 0.42 })} className="h-12 rounded-lg bg-slate-500 grid place-items-center px-2 overflow-hidden">
              <span className="px-2 py-0.5 rounded text-[13px] font-bold truncate max-w-full" style={{ background: s.layer.plate, color: s.layer.color, WebkitTextStroke: s.layer.outline ? `3px ${s.layer.outline}` : undefined, paintOrder: 'stroke fill', textShadow: s.layer.shadow ? '2px 2px 2px rgba(0,0,0,.6)' : undefined }}>
                {s.label}
              </span>
            </button>
          ))}
        </div>
      </div>
      <div>
        <p className="text-[12px] font-semibold text-neutral-600 mb-1.5">শব্দ-ব্যাজ</p>
        <div className="flex flex-wrap gap-1.5">
          {BADGES.map((b) => (
            <button key={b.text} type="button" onClick={() => addLayer({ kind: 'badge', x: 0.06, y: 0.06, w: Math.min(0.5, 0.05 + b.text.length * 0.022), h: 0.08, text: b.text, color: b.color, color2: b.color2, font: 'bn' })} className="px-2 py-1 rounded text-[12px] font-bold" style={{ background: b.color, color: b.color2 }}>
              {b.text}
            </button>
          ))}
        </div>
      </div>
      <div>
        <p className="text-[12px] font-semibold text-neutral-600 mb-1.5">রেডিমেড শেপ</p>
        <div className="grid grid-cols-6 gap-1.5">
          {Object.entries(SHAPES).map(([k, s]) => (
            <button key={k} type="button" title={s.label} onClick={() => addLayer({ kind: 'shape', shape: k, x: 0.4, y: 0.4, w: 0.18, h: 0.18, color: '#FFC20E' })} className="aspect-square rounded-lg bg-neutral-100 hover:bg-amber-50 p-1.5">
              <svg viewBox="0 0 100 100" className="w-full h-full">
                <path d={s.d} fill={s.mode === 'f' ? '#1546B8' : 'none'} stroke={s.mode === 's' ? '#1546B8' : 'none'} strokeWidth={8} strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          ))}
        </div>
      </div>
      <div>
        <p className="text-[12px] font-semibold text-neutral-600 mb-1.5">লোগো, QR, ছবি</p>
        <div className="flex flex-wrap gap-1.5 items-center">
          <Button size="sm" variant="secondary" onClick={() => addLayer({ kind: 'logo', x: 0.04, y: 0.04, w: 0.22, h: 0.07, color: '#FFFFFF' })}>+ মিহার লোগো</Button>
          <label className="px-3 py-2 rounded-xl border text-[13px] font-semibold cursor-pointer bg-white">
            + ছবি/লোগো (PNG)
            <input type="file" accept="image/*" className="hidden" onChange={pic} />
          </label>
          <Button size="sm" variant="secondary" onClick={() => setLib(true)}>+ গ্যালারির ছবি</Button>
        </div>
        {err && <p className="text-[12px] text-red-600 mt-1">{err}</p>}
        {lib && (
          <MediaGallery
            onClose={() => setLib(false)}
            onSelect={(img) => {
              setLib(false)
              setErr('')
              libraryPic(img).then(putPic, () => setErr('গ্যালারির ছবিটি আনা যায়নি।'))
            }}
          />
        )}
        <div className="flex gap-1.5 mt-2">
          <input className={`${inputClass} !py-1 text-[12.5px]`} value={qrText} onChange={(e) => setQrText(e.target.value)} placeholder="QR-এ কোন লিংক" />
          <Button size="sm" variant="secondary" onClick={() => addLayer({ kind: 'qr', x: 0.78, y: 0.72, w: 0.16, h: 0.16, src: qrText, color: '#0b1324', color2: '#FFFFFF' })}>+ QR</Button>
        </div>
      </div>
      <p className="text-[11.5px] text-neutral-400">যোগ করার পর প্রিভিউতে টেনে সরান, কোণের গোল বিন্দু ধরে বড়-ছোট করুন (Shift চেপে রাখলে মাপের অনুপাত ঠিক থাকে)। মাঝ, কিনারা বা অন্য লেয়ারের সমান হলে গোলাপি দাগ ধরে রাখে (Alt চাপলে ধরে না)। ↻ ধরে ঘোরান। Delete = মুছুন, Ctrl+D = আরেকটি, Ctrl+C / Ctrl+V = কপি ও পেস্ট, তীর-চাবি = সামান্য সরান।</p>
    </>
  )
}

// ---------------------------------------------------------------------------
// Layers list + the selected layer's settings
// ---------------------------------------------------------------------------

const KIND_LABEL: Record<string, string> = { text: 'লেখা', badge: 'ব্যাজ', shape: 'শেপ', image: 'ছবি', logo: 'লোগো', qr: 'QR' }

function LayersPanel({ doc, sel, setSel, layer, upd, del, dup, moveZ, copy, paste, commit }: { doc: Doc; sel: string | null; setSel: (id: string | null) => void; layer: Layer | null; upd: (id: string, p: Partial<Layer>, hist?: boolean) => void; del: (id: string) => void; dup: (id: string) => void; moveZ: (id: string, d: 1 | -1) => void; copy: (id: string) => void; paste: () => void; commit: (fn: (d: Doc) => Doc) => void }) {
  if (!doc.layers.length)
    return (
      <>
        <p className="text-[13px] text-neutral-500">এখনো কোনো লেয়ার নেই। “+ যোগ করুন” থেকে লেখা, ব্যাজ, শেপ, লোগো বা QR দিন।</p>
        <Button size="sm" variant="secondary" onClick={paste}>কপি করা লেয়ার পেস্ট</Button>
      </>
    )
  const slide = { onPointerDown: () => commit((d) => d) }
  return (
    <>
      <ul className="space-y-1">
        {[...doc.layers].reverse().map((l) => (
          <li key={l.id}>
            <button type="button" onClick={() => setSel(l.id)} className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-[12.5px] text-left ${sel === l.id ? 'bg-sky-100' : 'hover:bg-neutral-50'}`}>
              <span className="text-neutral-400 w-10">{KIND_LABEL[l.kind]}</span>
              <span className="flex-1 truncate">{l.text?.replace(/\*\*/g, '') || SHAPES[l.shape || '']?.label || ''}</span>
              <span onClick={(e) => (e.stopPropagation(), upd(l.id, { hidden: !l.hidden }))} title="দেখান/লুকান">
                {l.hidden ? '🙈' : '👁'}
              </span>
              <span onClick={(e) => (e.stopPropagation(), upd(l.id, { locked: !l.locked }))} title="আটকান">
                {l.locked ? '🔒' : '🔓'}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {layer && (
        <div className="border-t pt-3 space-y-3">
          <div className="flex flex-wrap gap-1.5">
            <Button size="sm" variant="secondary" onClick={() => moveZ(layer.id, 1)}>▲ ওপরে</Button>
            <Button size="sm" variant="secondary" onClick={() => moveZ(layer.id, -1)}>▼ নিচে</Button>
            <Button size="sm" variant="secondary" onClick={() => dup(layer.id)}>আরেকটি</Button>
            <Button size="sm" variant="secondary" onClick={() => copy(layer.id)}>কপি</Button>
            <Button size="sm" variant="secondary" onClick={paste}>পেস্ট</Button>
            <button type="button" onClick={() => del(layer.id)} className="px-3 py-2 rounded-xl text-[13px] font-semibold text-red-600 border border-red-200">
              মুছুন
            </button>
          </div>
          <div className="grid grid-cols-6 gap-1 text-[11.5px]" role="group" aria-label="পাতায় জায়গা">
            {(
              [
                ['বাঁয়ে', { x: 0.04 }],
                ['মাঝে', { x: 0.5 - layer.w / 2 }],
                ['ডানে', { x: 0.96 - layer.w }],
                ['ওপরে', { y: 0.04 }],
                ['মাঝ বরাবর', { y: 0.5 - layer.h / 2 }],
                ['নিচে', { y: 0.96 - layer.h }],
              ] as [string, Partial<Layer>][]
            ).map(([l, p]) => (
              <button key={l} type="button" onClick={() => upd(layer.id, p)} className="rounded-lg border border-neutral-200 bg-white px-1 py-1.5 leading-tight">
                {l}
              </button>
            ))}
          </div>
          {(layer.kind === 'text' || layer.kind === 'badge') && (
            <>
              <textarea rows={2} className={inputClass} value={layer.text ?? ''} onChange={(e) => upd(layer.id, { text: e.target.value })} />
              <div className="grid grid-cols-3 gap-2">
                <select className={inputClass} value={layer.font ?? 'bn'} onChange={(e) => upd(layer.id, { font: e.target.value as Layer['font'] })}>
                  <option value="bn">সাধারণ</option>
                  <option value="serif">শিরোনাম (সেরিফ)</option>
                  <option value="display">ডিসপ্লে</option>
                </select>
                <select className={inputClass} value={layer.weight ?? 700} onChange={(e) => upd(layer.id, { weight: Number(e.target.value) })}>
                  <option value={400}>হালকা</option>
                  <option value={600}>মাঝারি</option>
                  <option value={700}>মোটা</option>
                </select>
                <select className={inputClass} value={layer.align ?? 'start'} onChange={(e) => upd(layer.id, { align: e.target.value as Layer['align'] })}>
                  <option value="start">বাঁয়ে</option>
                  <option value="middle">মাঝে</option>
                  <option value="end">ডানে</option>
                </select>
              </div>
            </>
          )}
          {layer.kind === 'text' && (
            <div className="flex flex-wrap items-center gap-3 text-[12.5px]">
              {(
                [
                  ['plate', 'ফলক', '#C4161C'],
                  ['outline', 'ঘেরা দাগ', '#0B0B0E'],
                ] as ['plate' | 'outline', string, string][]
              ).map(([k, l, c]) => (
                <label key={k} className="flex items-center gap-1">
                  <input type="checkbox" checked={!!layer[k]} onChange={(e) => upd(layer.id, { [k]: e.target.checked ? c : undefined })} /> {l}
                  {layer[k] && <input type="color" aria-label={`${l} রং`} value={layer[k]} onChange={(e) => upd(layer.id, { [k]: e.target.value })} />}
                </label>
              ))}
            </div>
          )}
          {layer.kind === 'image' && (
            <div className="grid grid-cols-2 gap-2">
              <select aria-label="ছবির আকৃতি" className={inputClass} value={layer.mask ?? ''} onChange={(e) => upd(layer.id, { mask: (e.target.value || undefined) as Layer['mask'] })}>
                <option value="">পুরো ছবি</option>
                <option value="round">গোল কোণ</option>
                <option value="circle">গোল</option>
                <option value="hex">ষড়ভুজ</option>
              </select>
              <select aria-label="ছবির রং" className={inputClass} value={layer.tone ?? ''} onChange={(e) => upd(layer.id, { tone: (e.target.value || undefined) as Layer['tone'] })}>
                <option value="">স্বাভাবিক রং</option>
                {TONES.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>
          )}
          {layer.kind === 'qr' && <input className={inputClass} value={layer.src ?? ''} onChange={(e) => upd(layer.id, { src: e.target.value })} />}
          <div className="flex flex-wrap items-center gap-3 text-[12.5px]">
            {layer.kind !== 'image' && (
              <label className="flex items-center gap-1">
                রং <input type="color" value={layer.color || '#ffffff'} onChange={(e) => upd(layer.id, { color: e.target.value })} />
              </label>
            )}
            {(layer.kind === 'text' || layer.kind === 'badge' || layer.kind === 'qr') && (
              <label className="flex items-center gap-1">
                {layer.kind === 'text' ? 'রঙিন শব্দ' : layer.kind === 'qr' ? 'পেছন' : 'লেখা'} <input type="color" value={layer.color2 || '#FFC20E'} onChange={(e) => upd(layer.id, { color2: e.target.value })} />
              </label>
            )}
            {((layer.kind === 'text' && !layer.plate) || layer.kind === 'shape' || (layer.kind === 'image' && layer.mask)) && (
              <label className="flex items-center gap-1">
                <input type="checkbox" checked={!!layer.shadow} onChange={(e) => upd(layer.id, { shadow: e.target.checked })} /> ছায়া
              </label>
            )}
            {(layer.kind === 'shape' || layer.kind === 'image') && (
              <label className="flex items-center gap-1">
                <input type="checkbox" checked={!!layer.flip} onChange={(e) => upd(layer.id, { flip: e.target.checked })} /> উল্টান
              </label>
            )}
          </div>
          <label className="block text-[12px]">
            ঘোরান ({layer.rot ?? 0}°)
            <input type="range" {...slide} min={-180} max={180} value={layer.rot ?? 0} onChange={(e) => upd(layer.id, { rot: Number(e.target.value) }, false)} className="w-full" />
          </label>
          <label className="block text-[12px]">
            স্বচ্ছতা ({Math.round((layer.opacity ?? 1) * 100)}%)
            <input type="range" {...slide} min={10} max={100} value={Math.round((layer.opacity ?? 1) * 100)} onChange={(e) => upd(layer.id, { opacity: Number(e.target.value) / 100 }, false)} className="w-full" />
          </label>
        </div>
      )}
    </>
  )
}

// ---------------------------------------------------------------------------
// Certificates for a whole list of names
// ---------------------------------------------------------------------------

function BatchPanel({ tpl, doc, org, assets, issue, setMsg }: { tpl: Template; doc: Doc; org: OrgInfo; assets: BrandAssets; issue: (p: { name: string; role: string }[]) => Promise<{ serial: string; url: string; name: string; role: string }[]>; setMsg: (m: { kind: 'error' | 'success' | 'info'; text: string } | null) => void }) {
  const [text, setText] = useState('')
  const [zip, setZip] = useState(false)
  const [busy, setBusy] = useState('')
  const people = useMemo(() => parsePeople(text), [text])
  async function readFile(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (f) setText(await f.text())
  }
  async function run() {
    if (!people.length) return
    setMsg(null)
    const withNo = on(doc.values.show_qr)
    let issued: { serial: string; url: string; name: string; role: string }[] = people.map((p) => ({ ...p, serial: '', url: '' }))
    try {
      if (withNo) {
        setBusy('সনদ নম্বর নেওয়া হচ্ছে…')
        const r = await issue(people)
        const by = new Map(r.map((x) => [x.name, x]))
        issued = people.map((p) => ({ ...p, serial: by.get(p.name)?.serial ?? '', url: by.get(p.name)?.url ?? '' }))
      }
      const size = SIZES[doc.size]?.print ? doc.size : tpl.sizes[0]
      const pages = issued.map((p) => renderPage({ tpl, values: { ...doc.values, name: p.name, role: p.role, _serial: p.serial }, size, pal: doc.pal, layers: doc.layers, org, assets, verify: p.url || undefined }))
      setBusy(`PDF বানানো হচ্ছে (${pages.length}টি পাতা)…`)
      const base = `${doc.values.event || tpl.name}-সনদ`.replace(/[\\/:*?"<>|]+/g, '-')
      await saveBlob(await pdfFromPages(pages, pages[0].dpi, base), `${base}.pdf`)
      if (zip) {
        const files: { name: string; blob: Blob }[] = []
        for (let i = 0; i < pages.length; i++) {
          setBusy(`ছবি ${i + 1}/${pages.length}…`)
          const c = await rasterize(pages[i], 200, '#ffffff')
          files.push({ name: `${String(i + 1).padStart(3, '0')} ${issued[i].name}${issued[i].serial ? ` ${issued[i].serial}` : ''}.jpg`, blob: await canvasBlob(c, 'image/jpeg') })
        }
        files.push({ name: 'তালিকা.csv', blob: new Blob(['﻿নাম,ভূমিকা,সনদ নম্বর,যাচাই লিংক\n' + issued.map((p) => [p.name, p.role, p.serial, p.url].map((x) => `"${x.replace(/"/g, '""')}"`).join(',')).join('\n')], { type: 'text/csv' }) })
        await saveBlob(await makeZip(files), `${base}.zip`)
      }
      setMsg({ kind: 'success', text: `${bnDigits(pages.length)} জনের সনদ এক PDF-এ নামানো হয়েছে${withNo ? '; প্রত্যেকের নিজের নম্বর ও যাচাই QR আছে' : ''}।` })
    } catch (e) {
      setMsg({ kind: 'error', text: `সনদ বানানো যায়নি: ${e instanceof Error ? e.message : ''}${withNo ? ' — নম্বরের জন্য newsroom-os 1.39.0 লাগবে; না থাকলে “যাচাই QR” বন্ধ করে বানান।' : ''}` })
    } finally {
      setBusy('')
    }
  }
  return (
    <>
      <p className="text-[12.5px] text-neutral-600 leading-relaxed">প্রতি লাইনে একজন: <b>নাম, ভূমিকা</b> (ভূমিকা না দিলেও চলে)। Excel/Google Sheet থেকে কপি করে বসাতে পারেন, বা CSV ফাইল দিন (প্রথম সারিতে “নাম” ও “ভূমিকা”)।</p>
      <textarea rows={9} className={inputClass} value={text} onChange={(e) => setText(e.target.value)} placeholder={'রাফি আহমেদ, অংশগ্রহণকারী\nসুমাইয়া খান, প্রশিক্ষক\n…'} />
      <div className="flex items-center gap-3 text-[12.5px]">
        <label className="px-2.5 py-1.5 rounded-lg border cursor-pointer bg-white">
          CSV ফাইল
          <input type="file" accept=".csv,.tsv,.txt" className="hidden" onChange={readFile} />
        </label>
        <label className="flex items-center gap-1">
          <input type="checkbox" checked={zip} onChange={(e) => setZip(e.target.checked)} /> আলাদা ছবিও (ZIP)
        </label>
        <span className="ml-auto text-neutral-500">{bnDigits(people.length)} জন</span>
      </div>
      {people.length > 0 && (
        <ul className="text-[12px] text-neutral-600 max-h-32 overflow-y-auto border rounded-lg p-2">
          {people.slice(0, 50).map((p, i) => (
            <li key={i}>
              {i + 1}. {p.name}
              {p.role && <span className="text-neutral-400"> — {p.role}</span>}
            </li>
          ))}
        </ul>
      )}
      <Button onClick={run} disabled={!people.length || !!busy}>
        {busy || `${people.length ? bnDigits(people.length) : ''} জনের সনদ বানান (PDF)`}
      </Button>
      <p className="text-[11.5px] text-neutral-400">“যাচাই QR” চালু থাকলে প্রত্যেকে নিজের সনদ নম্বর পান; QR স্ক্যান করলে {org.website || 'meeha.news'}/sonod/… পাতায় নাম, ইভেন্ট ও তারিখ দেখায়। একই ইভেন্টে একই নাম আবার দিলে নম্বর বদলায় না।</p>
    </>
  )
}
