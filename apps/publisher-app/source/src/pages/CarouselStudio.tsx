/**
 * r55 — ক্যারোসেল স্টুডিও (Hafiz: "একটা মতামত বা উপসম্পাদকীয় এর অনেক গুলা উক্তি থাকতে পারে … ক্যারোসেল আকারে
 * ডাউনলোড"). One article, or a handful of quotes, becomes a swipeable set of slides:
 *   প্রচ্ছদ (title, writer, photo) → one slide per line → শেষ পাতা ("পুরো লেখাটি পড়ুন" + link)
 * - the editor types or pastes a line into each slide's own box (Hafiz: "এক একটা কার্ডের জন্য এক একটা উক্তি"),
 *   or takes the lines the server suggests from the article (highlight box, quotes, marked and bold text first),
 *   or picks quotes from the site's উক্তি list;
 * - portrait 1080 × 1350 by default, square, or story 9:16; the 9:16 set can go straight to
 *   the video studio to become a reel (r75);
 * - a numbered ZIP, the site's gallery, a ready caption, and (only when asked) the lines saved as উক্তি.
 * Everything is drawn in the browser with the site's own card renderer.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { CarouselApi, PhotocardApi, QuotesApi, type CardQuote, type CardRecent, type CarouselLine, type CarouselWhy } from '../lib/api'
import type { MeehaCardsApi } from '../lib/photocard/cards'
import { bootCards } from '../lib/photocard/boot'
import { imageSharp } from '../lib/photocard/images'
import { smartFocus } from '../lib/photocard/smartFocus'
import { pickQuoteDesigns } from '../lib/photocard/quoteAuto'
import { makeZip, saveBlob } from '../lib/photocard/zip'
import { handStills } from '../lib/videoEdit/handoff'
import { CARD_SIZE, SendToStudio } from '../components/SendToStudio'
import ShareSheet, { type ReadyPictures } from '../components/social/ShareSheet'
import { useAuth } from '../lib/AuthContext'
import { toJpg } from '../lib/social'
import { Thumb } from '../components/photocard/DesignGrid'
import { Banner, Button, Card, PageHeader, Spinner, bnNumber, inputClass } from '../components/ui'
import { IconArrowLeft, IconChevronRight, IconCopy, IconDeviceFloppy, IconDownload, IconFileZip, IconMovie, IconPlus, IconQuote, IconSearch, IconShare, IconTrash } from '../components/Icon'

const MAX_SLIDES = 10
const STYLES: { id: string; label: string }[] = [
  { id: 'nil', label: 'মিহা নীল' },
  { id: 'kagoj', label: 'কাগজের পাতা' },
  { id: 'lal', label: 'লাল' },
  { id: 'sada', label: 'সাদা ও নীল' },
  { id: 'kalo', label: 'কালো ও হলুদ' },
  { id: 'quote', label: 'উক্তি কার্ডের নকশা (প্রতিটিতে মানানসই)' },
]
/** Round 70 — ten more looks (theme 2.9.3). The names are the ones the card renderer gives them. */
const NEW_STYLES: { id: string; label: string }[] = [
  { id: 'akash', label: 'ভোরের আকাশ' },
  { id: 'banglar', label: 'লাল-সবুজ' },
  { id: 'nokshi', label: 'নকশিকাঁথা' },
  { id: 'khata', label: 'খাতার পাতা' },
  { id: 'begun', label: 'বেগুনি আভা' },
  { id: 'komola', label: 'কমলা পোস্টার' },
  { id: 'kachh', label: 'সাদা কার্ড' },
  { id: 'mati', label: 'মাটির রং' },
  { id: 'neon', label: 'নিয়ন রাত' },
  { id: 'sobuj', label: 'চায়ের বাগান' },
]
const SIZES = [
  { id: '1080x1350', label: 'পোর্ট্রেট ১০৮০×১৩৫০ (ফিডে সবচেয়ে বড়)' },
  { id: '1080x1080', label: 'বর্গ ১০৮০×১০৮০' },
  { id: '1080x1920', label: 'স্টোরি/রিলস ৯:১৬ (১০৮০×১৯২০)' },
]
const WHY: Record<CarouselWhy, string> = {
  highlight: 'হাইলাইট',
  quote: 'উদ্ধৃতি',
  mark: 'চিহ্নিত',
  bold: 'মোটা হরফ',
  quotemark: 'উদ্ধৃতিচিহ্ন',
  sentence: 'বাক্য',
}

type Who = { name: string; role: string; photo: string; verify?: string }
type Line = { key: number; text: string; who?: Who }
type Meta = { postId: number; title: string; kicker: string; author: string; role: string; photo: string; image: string; imageId: number; url: string; verify: string }
type Slide = { key: string; label: string; canvas: HTMLCanvasElement; thumb: string; read: number }
type Photo = { url: string; focus: { x: number; y: number } } | null

let keySeq = 1
const blankLines = (n: number): Line[] => Array.from({ length: n }, () => ({ key: keySeq++, text: '' }))
const EMPTY_META: Meta = { postId: 0, title: '', kicker: 'মতামত', author: '', role: '', photo: '', image: '', imageId: 0, url: '', verify: '' }
const plain = (s: string) => s.replace(/\*\*/g, '').replace(/\s+/g, ' ').trim()
const slugDate = () => new Date().toISOString().slice(0, 10)
/** the link as the end slide shows it: without https://, and a long Bengali address as site/?p=ID (WordPress sends it on) */
const shortLink = (u: string, id: number) => {
  const t = u.replace(/^https?:\/\//, '').replace(/\/$/, '')
  if (t.length <= 34 || !id) return t
  return `${t.split('/')[0]}/?p=${id}`
}
/** a link with Bengali letters reads as Bengali, not %E0%A6… */
const safeDecode = (u: string) => {
  try {
    return decodeURI(u)
  } catch {
    return u
  }
}

export default function CarouselStudio() {
  const { profile } = useAuth()
  const [social, setSocial] = useState<ReadyPictures | null>(null)
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [MC, setMC] = useState<MeehaCardsApi | null>(null)
  const [bootErr, setBootErr] = useState<unknown>(null)

  const [src, setSrc] = useState<'post' | 'quotes'>('post')
  const [meta, setMeta] = useState<Meta>(EMPTY_META)
  const [lines, setLines] = useState<Line[]>(() => blankLines(5))
  const [suggest, setSuggest] = useState<CarouselLine[]>([])
  const [postQ, setPostQ] = useState('')
  const [recent, setRecent] = useState<CardRecent[]>([])
  const [quoteQ, setQuoteQ] = useState('')
  const [quotes, setQuotes] = useState<CardQuote[]>([])
  const [loadingSrc, setLoadingSrc] = useState(false)

  const [style, setStyle] = useState('nil')
  const [palette, setPalette] = useState('')
  const [size, setSize] = useState('1080x1350')
  const [withCover, setWithCover] = useState(true)
  const [withEnd, setWithEnd] = useState(true)
  const [cta, setCta] = useState('পুরো লেখাটি পড়ুন')
  // r55 (site r57): the যাচাই QR in a corner of every slide (same switch as the photocard studio)
  const [qrOn, setQrOn] = useState(() => {
    try {
      return localStorage.getItem('meeha-pc-qr') !== '0'
    } catch {
      return true
    }
  })

  const [slides, setSlides] = useState<Slide[]>([])
  const [busy, setBusy] = useState('')
  const [msg, setMsg] = useState<{ kind: 'success' | 'error' | 'info'; text: string } | null>(null)
  const [savedQuotes, setSavedQuotes] = useState(false)
  const photos = useRef(new Map<string, Promise<Photo>>())

  useEffect(() => {
    bootCards().then(setMC).catch(setBootErr)
  }, [])

  // the article list (recent first, or a search)
  useEffect(() => {
    if (src !== 'post') return
    let live = true
    const t = setTimeout(() => {
      PhotocardApi.recent(0, postQ.trim())
        .then((r) => live && setRecent(r.items))
        .catch(() => live && setRecent([]))
    }, 300)
    return () => {
      live = false
      clearTimeout(t)
    }
  }, [src, postQ])

  useEffect(() => {
    if (src !== 'quotes') return
    let live = true
    const t = setTimeout(() => {
      PhotocardApi.quotes(quoteQ.trim())
        .then((r) => live && setQuotes(r.items))
        .catch(() => live && setQuotes([]))
    }, 300)
    return () => {
      live = false
      clearTimeout(t)
    }
  }, [src, quoteQ])

  const filled = useMemo(() => lines.filter((l) => plain(l.text)), [lines])
  const room = MAX_SLIDES - (withCover ? 1 : 0) - (withEnd ? 1 : 0)
  const total = Math.min(filled.length, room) + (withCover ? 1 : 0) + (withEnd ? 1 : 0)

  /** an article: its title, writer, photo and link, and the lines the server suggests (the best few go in) */
  const openPost = useCallback(async (post: string | number) => {
    setLoadingSrc(true)
    setMsg(null)
    try {
      const [s, l] = await Promise.all([PhotocardApi.source(post), CarouselApi.lines(post)])
      setMeta({
        postId: s.id,
        title: s.title,
        kicker: s.category || 'মতামত',
        author: s.author_name,
        role: s.author_title,
        photo: s.author_photo,
        image: s.image,
        imageId: s.image_id,
        url: safeDecode(s.permalink),
        verify: s.verify_url || l.verify_url || '',
      })
      setSuggest(l.lines)
      const best = l.lines.filter((x) => x.why !== 'sentence' || x.score >= 30).slice(0, 6)
      const pick = (best.length >= 3 ? best : l.lines.slice(0, 6)).map((x) => ({ key: keySeq++, text: x.text }))
      setLines(pick.length ? pick : blankLines(5))
      setSlides([])
      setSavedQuotes(false)
      setMsg({ kind: 'info', text: `“${s.title}” থেকে ${bnNumber(pick.length)}টি লাইন বসানো হয়েছে। বদলাতে, মুছতে বা নিচের প্রস্তাব থেকে যোগ করতে পারেন।` })
    } catch (e) {
      setMsg({ kind: 'error', text: e instanceof Error ? e.message : 'লেখাটি আনা যায়নি।' })
    } finally {
      setLoadingSrc(false)
    }
  }, [])

  // ?post=ID opens that article straight away (a link from the news list or a post page)
  useEffect(() => {
    const p = params.get('post')
    if (p) void openPost(p)
  }, [params, openPost])

  const setLine = (key: number, text: string) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, text } : l)))
  const removeLine = (key: number) => setLines((ls) => (ls.length > 1 ? ls.filter((l) => l.key !== key) : [{ key: keySeq++, text: '' }]))
  const moveLine = (key: number, d: -1 | 1) =>
    setLines((ls) => {
      const i = ls.findIndex((l) => l.key === key)
      const j = i + d
      if (i < 0 || j < 0 || j >= ls.length) return ls
      const n = ls.slice()
      ;[n[i], n[j]] = [n[j], n[i]]
      return n
    })
  /** into the first empty box, or a new one while there is room */
  const addLine = (text: string, who?: Who) =>
    setLines((ls) => {
      if (ls.some((l) => plain(l.text) === plain(text))) return ls
      const i = ls.findIndex((l) => !plain(l.text))
      if (i >= 0) return ls.map((l, k) => (k === i ? { ...l, text, who } : l))
      if (ls.length >= room) return ls
      return [...ls, { key: keySeq++, text, who }]
    })
  const pasteMany = () => {
    const t = window.prompt('প্রতি লাইনে একটি স্লাইডের লেখা দিন (ফাঁকা লাইন দিয়ে আলাদা করলেও চলবে):')
    if (!t) return
    const parts = t
      .split(/\n+/)
      .map((x) => x.trim())
      .filter(Boolean)
      .slice(0, room)
    if (parts.length) setLines(parts.map((text) => ({ key: keySeq++, text })))
  }

  /** a photo as same-origin bytes, its face found */
  const photoOf = useCallback((url: string, id = 0): Promise<Photo> => {
    if (!url && !id) return Promise.resolve(null)
    const k = `${id}|${url}`
    let p = photos.current.get(k)
    if (!p) {
      p = (async () => {
        const u = await imageSharp(url, id || undefined).catch(() => null)
        if (!u) return null
        const g = await smartFocus(u).catch(() => null)
        return { url: u, focus: g ? { x: g.x, y: g.how === 'face' ? g.y : Math.min(g.y, 45) } : { x: 50, y: 38 } }
      })()
      photos.current.set(k, p)
    }
    return p
  }, [])

  /** draws the whole set at one size */
  const renderSet = useCallback(
    async (sz: string, say: (s: string) => void): Promise<Slide[]> => {
      if (!MC) return []
      const use = filled.slice(0, room)
      const n = use.length + (withCover ? 1 : 0) + (withEnd ? 1 : 0)
      const crStyle = style === 'quote' ? 'nil' : style
      const opts = (preset: string) => ({ preset, size: sz, ...(palette ? { palette } : {}) })
      const thumbOf = (key: string, label: string, canvas: HTMLCanvasElement, read: number): Slide => {
        const t = document.createElement('canvas')
        t.width = 300
        t.height = Math.round((300 * canvas.height) / canvas.width)
        t.getContext('2d')!.drawImage(canvas, 0, 0, t.width, t.height)
        return { key, label, canvas, thumb: t.toDataURL('image/jpeg', 0.85), read }
      }
      say('ছবি আনা হচ্ছে…')
      const [ap, img] = await Promise.all([photoOf(meta.photo), withCover ? photoOf(meta.image, meta.imageId) : Promise.resolve(null)])
      const whoPhotos = await Promise.all(use.map((l) => (l.who?.photo ? photoOf(l.who.photo) : Promise.resolve(null))))
      const base = {
        total: n,
        kicker: meta.kicker,
        title: meta.title,
        author: meta.author,
        author_role: meta.role,
        author_photo: ap?.url || '',
        ...(ap ? { author_focus: ap.focus } : {}),
        url_text: shortLink(meta.url, meta.postId),
        cta,
        ...(qrOn && meta.verify ? { qr: meta.verify } : {}),
      }
      /** a site উক্তি's slide opens that উক্তি; the article's lines open the article */
      const qrOf = (who?: Who) => (qrOn && (who?.verify || meta.verify) ? { qr: who?.verify || meta.verify } : {})
      const out: Slide[] = []
      let at = 1
      if (withCover) {
        say('প্রচ্ছদ আঁকা হচ্ছে…')
        const c = await MC.render('carousel', { ...base, kind: 'cover', n: at, image: img?.url || '', ...(img ? { focus: img.focus } : {}) }, opts(crStyle))
        out.push(thumbOf('cover', 'প্রচ্ছদ', c, 3))
        at++
      }
      for (const [i, l] of use.entries()) {
        say(`স্লাইড ${bnNumber(at)}/${bnNumber(n)} আঁকা হচ্ছে…`)
        const wp = whoPhotos[i]
        const who = l.who
        const len = plain(l.text).length
        const read = Math.max(4, Math.min(10, Math.round(2.5 + len / 14)))
        let c: HTMLCanvasElement
        if (style === 'quote') {
          const sp = who ? wp : ap
          let id = 'ukstage'
          if (MC.quoteDesigns) id = pickQuoteDesigns(MC.quoteDesigns, { len, hasPhoto: !!sp, aspect: 0.8, faceX: sp?.focus.x ?? 50 }, 1)[0] || id
          c = await MC.render(
            'quote',
            {
              text: l.text,
              speaker: who ? who.name : meta.author,
              role: who ? who.role : meta.role,
              type_label: meta.kicker,
              speaker_photo: sp?.url || '',
              ...(sp ? { speaker_focus: sp.focus } : {}),
              ...qrOf(who),
            },
            opts(id),
          )
        } else {
          c = await MC.render(
            'carousel',
            {
              ...base,
              kind: 'line',
              n: at,
              text: l.text,
              ...(who ? { author: who.name, author_role: who.role, author_photo: wp?.url || '', author_focus: wp?.focus } : {}),
              ...qrOf(who),
            },
            opts(crStyle),
          )
        }
        out.push(thumbOf(`s${at}`, `লাইন ${bnNumber(i + 1)}`, c, read))
        at++
      }
      if (withEnd) {
        say('শেষ পাতা আঁকা হচ্ছে…')
        out.push(thumbOf('end', 'শেষ পাতা', await MC.render('carousel', { ...base, kind: 'end', n: at }, opts(crStyle)), 4))
      }
      return out
    },
    [MC, filled, room, withCover, withEnd, style, palette, meta, cta, photoOf, qrOn],
  )

  /** Small picture of a look: a line of this very carousel, so the choice is made on the real words. */
  const sampleText = filled[0] ? filled[0].text.slice(0, 150) : 'যে কথাটি পাঠকের **মনে থাকবে**, সেটিই এখানে বড় করে বসবে।'
  const [sample, setSample] = useState(sampleText)
  useEffect(() => {
    const t = setTimeout(() => setSample(sampleText), 700)
    return () => clearTimeout(t)
  }, [sampleText])
  const drawStyle = useCallback(
    async (id: string) => {
      if (!MC) return null
      const o = { size: '1080x1350', ...(palette ? { palette } : {}) }
      if (id === 'quote') return MC.render('quote', { text: sample, speaker: meta.author || 'বক্তার নাম', type_label: meta.kicker }, { preset: 'ukstage', ...o })
      return MC.render('carousel', { kind: 'line', n: 2, total: 6, text: sample, kicker: meta.kicker, author: meta.author || 'লেখকের নাম', cta }, { preset: id, ...o })
    },
    [MC, sample, palette, meta.author, meta.kicker, cta],
  )

  async function build() {
    if (!MC || !filled.length) return
    setMsg(null)
    try {
      const out = await renderSet(size, setBusy)
      setSlides(out)
      setMsg({ kind: 'success', text: `${bnNumber(out.length)}টি স্লাইড তৈরি। নিচে দেখে নামিয়ে নিন।` })
    } catch (e) {
      setMsg({ kind: 'error', text: e instanceof Error ? e.message : 'স্লাইড তৈরি করা যায়নি।' })
    } finally {
      setBusy('')
    }
  }

  // redraw when a look changes (after the first build); the text waits for "আবার আঁকুন"
  const built = slides.length > 0
  useEffect(() => {
    if (built) void build()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size, style, palette, withCover, withEnd, qrOn])

  const stem = useMemo(() => {
    const id = meta.postId ? `post-${meta.postId}` : slugDate()
    return `meeha-carousel-${id}`
  }, [meta.postId])
  const fileOf = (s: Slide, i: number, sz: string) => `${stem}${sz === '1080x1920' ? '-story' : ''}-${String(i + 1).padStart(2, '0')}-${s.key}.png`

  async function zipOf(set: Slide[], sz: string) {
    if (!MC) return
    setBusy('জিপ তৈরি হচ্ছে…')
    try {
      const files = await Promise.all(set.map(async (s, i) => ({ name: fileOf(s, i, sz), blob: await MC.toBlob(s.canvas, 'image/png') })))
      saveBlob(await makeZip(files), `${stem}${sz === '1080x1920' ? '-story' : ''}.zip`)
      setMsg({ kind: 'success', text: `${bnNumber(files.length)}টি স্লাইড ক্রম অনুযায়ী (০১, ০২…) একটি জিপে নামানো হয়েছে।` })
    } finally {
      setBusy('')
    }
  }
  async function downloadOne(s: Slide, i: number) {
    if (!MC) return
    saveBlob(await MC.toBlob(s.canvas, 'image/png'), fileOf(s, i, size))
  }
  /** the same set at 9:16, for stories */
  async function storyZip() {
    try {
      const set = size === '1080x1920' ? slides : await renderSet('1080x1920', setBusy)
      await zipOf(set, '1080x1920')
    } catch (e) {
      setMsg({ kind: 'error', text: e instanceof Error ? e.message : 'স্টোরি সাইজ তৈরি করা যায়নি।' })
      setBusy('')
    }
  }
  /** the 9:16 set into "নতুন ভিডিও বানান", each slide held long enough to read */
  async function toReel() {
    if (!MC) return
    try {
      const set = size === '1080x1920' ? slides : await renderSet('1080x1920', setBusy)
      setBusy('ভিডিও স্টুডিওতে পাঠানো হচ্ছে…')
      const images = await Promise.all(
        set.map(async (s, i) => ({ blob: await MC.toBlob(s.canvas, 'image/png'), name: fileOf(s, i, '1080x1920'), dur: s.read, motion: 'still' as const })),
      )
      handStills({ title: meta.title ? `${meta.title} | ক্যারোসেল` : 'ক্যারোসেল', format: '9:16', images })
      navigate('/app/videos/create')
    } catch (e) {
      setMsg({ kind: 'error', text: e instanceof Error ? e.message : 'রিলস তৈরি শুরু করা যায়নি।' })
    } finally {
      setBusy('')
    }
  }
  async function saveAll() {
    if (!MC || !slides.length) return
    try {
      for (const [i, s] of slides.entries()) {
        setBusy(`গ্যালারিতে রাখা হচ্ছে ${bnNumber(i + 1)}/${bnNumber(slides.length)}…`)
        await PhotocardApi.save(await MC.toBlob(s.canvas, 'image/png'), fileOf(s, i, size), {
          type: 'carousel',
          title: `${meta.title || 'ক্যারোসেল'} · ${s.label}`,
          ...(meta.postId ? { post_id: meta.postId } : {}),
        })
      }
      setMsg({ kind: 'success', text: `${bnNumber(slides.length)}টি স্লাইড সাইটের গ্যালারিতে রাখা হয়েছে (ফটোকার্ড › বানানো কার্ড)।` })
    } catch (e) {
      setMsg({ kind: 'error', text: e instanceof Error ? e.message : 'গ্যালারিতে রাখা যায়নি।' })
    } finally {
      setBusy('')
    }
  }
  /** only when asked: each line becomes a উক্তি (a draft), linked to the article */
  async function saveAsQuotes() {
    const use = filled.slice(0, room)
    if (!use.length) return
    if (!window.confirm(`${bnNumber(use.length)}টি লাইন উক্তি হিসেবে খসড়া রাখা হবে। উক্তি পাতায় দেখে প্রকাশ করবেন। রাখবেন?`)) return
    try {
      for (const [i, l] of use.entries()) {
        setBusy(`উক্তি রাখা হচ্ছে ${bnNumber(i + 1)}/${bnNumber(use.length)}…`)
        await QuotesApi.create({
          text: plain(l.text),
          speaker: l.who ? l.who.name : meta.author,
          role: l.who ? l.who.role : meta.role,
          source: meta.title,
          source_year: '',
          year: '',
          context: meta.url,
          type_id: 0,
          photo_id: 0,
          status: 'draft',
          poll: { enabled: false, option_a: '', option_b: '', days: 0 },
        })
      }
      setSavedQuotes(true)
      setMsg({ kind: 'success', text: `${bnNumber(use.length)}টি উক্তি খসড়া হিসেবে রাখা হয়েছে। উক্তি পাতায় দেখে প্রকাশ করুন।` })
    } catch (e) {
      setMsg({ kind: 'error', text: e instanceof Error ? e.message : 'উক্তি রাখা যায়নি।' })
    } finally {
      setBusy('')
    }
  }

  const caption = useMemo(() => {
    const use = filled.slice(0, room)
    if (!use.length) return ''
    const head = meta.title ? `${meta.kicker ? `${meta.kicker} | ` : ''}${meta.title}${meta.author ? ` — ${meta.author}` : ''}` : ''
    const body = use.map((l) => `“${plain(l.text)}”${l.who ? ` — ${l.who.name}` : ''}`)
    const tags = ['#মিহা_নিউজ', meta.kicker ? `#${meta.kicker.replace(/\s+/g, '_')}` : ''].filter(Boolean).join(' ')
    return [head, head ? '' : null, ...body.flatMap((b) => [b, '']), meta.url ? `পুরো লেখাটি পড়ুন: ${meta.url}` : null, '', tags]
      .filter((x) => x !== null)
      .join('\n')
      .trim()
  }, [filled, room, meta])

  const used = new Set(lines.map((l) => plain(l.text)))

  return (
    <div>
      {social && <ShareSheet ready={social} onClose={() => setSocial(null)} />}
      <PageHeader title="ক্যারোসেল স্টুডিও" subtitle="একটি মতামত বা উপসম্পাদকীয়র সেরা লাইনগুলো, অথবা কয়েকটি উক্তি, সোয়াইপ করা যায় এমন স্লাইডে।" />

      <div className="grid xl:grid-cols-[minmax(0,460px)_minmax(0,1fr)] gap-4 items-start">
        <div className="space-y-4">
          {/* ১. কোথা থেকে */}
          <Card className="p-4">
            <p className="text-[13px] font-semibold text-neutral-800 mb-2">১. লেখা বা উক্তি বাছুন</p>
            <div className="flex gap-1 mb-3" role="tablist">
              {(
                [
                  ['post', 'লেখা থেকে'],
                  ['quotes', 'সাইটের উক্তি থেকে'],
                ] as const
              ).map(([k, l]) => (
                <button
                  key={k}
                  type="button"
                  role="tab"
                  aria-selected={src === k}
                  onClick={() => setSrc(k)}
                  className={`rounded-full px-3 py-1 text-[12.5px] border ${src === k ? 'bg-brand-600 border-brand-600 text-white' : 'border-neutral-200 text-neutral-700 hover:bg-neutral-50'}`}
                  data-testid={`cr-src-${k}`}
                >
                  {l}
                </button>
              ))}
            </div>
            {src === 'post' ? (
              <>
                <form
                  className="flex gap-2 mb-2"
                  onSubmit={(e) => {
                    e.preventDefault()
                    const v = postQ.trim()
                    if (/^(https?:\/\/|[\d০-৯]+$)/.test(v)) void openPost(v)
                  }}
                >
                  <div className="relative flex-1">
                    <IconSearch className="w-4 h-4 absolute left-2.5 top-1/2 -translate-y-1/2 text-neutral-400" />
                    <input
                      value={postQ}
                      onChange={(e) => setPostQ(e.target.value)}
                      placeholder="শিরোনাম খুঁজুন, অথবা লিংক/আইডি দিয়ে Enter"
                      className={`${inputClass} !pl-8`}
                      data-testid="cr-post-q"
                    />
                  </div>
                </form>
                <ul className="max-h-[220px] overflow-y-auto space-y-1 pr-1" data-testid="cr-recent">
                  {recent.map((r) => (
                    <li key={r.id}>
                      <button
                        type="button"
                        onClick={() => void openPost(r.id)}
                        className={`w-full text-left rounded-lg px-2 py-1.5 flex gap-2 items-center hover:bg-neutral-50 ${meta.postId === r.id ? 'bg-brand-50' : ''}`}
                      >
                        {r.thumb ? <img src={r.thumb} alt="" className="w-12 h-9 object-cover rounded shrink-0" /> : <span className="w-12 h-9 rounded bg-neutral-100 shrink-0" />}
                        <span className="min-w-0">
                          <span className="block text-[12.5px] text-neutral-900 line-clamp-1">{r.title}</span>
                          <span className="block text-[11px] text-neutral-500">
                            {r.category} · {r.date}
                          </span>
                        </span>
                      </button>
                    </li>
                  ))}
                  {!recent.length && <li className="text-[12px] text-neutral-500 px-2 py-3">কিছু পাওয়া যায়নি।</li>}
                </ul>
                {loadingSrc && <Spinner className="my-3" />}
              </>
            ) : (
              <>
                <div className="relative mb-2">
                  <IconSearch className="w-4 h-4 absolute left-2.5 top-1/2 -translate-y-1/2 text-neutral-400" />
                  <input value={quoteQ} onChange={(e) => setQuoteQ(e.target.value)} placeholder="উক্তি বা বক্তার নাম খুঁজুন" className={`${inputClass} !pl-8`} />
                </div>
                <p className="text-[11.5px] text-neutral-500 mb-1.5">চাপলে উক্তিটি পরের ফাঁকা ঘরে বসে, বক্তার নাম ও ছবিসহ।</p>
                <ul className="max-h-[260px] overflow-y-auto space-y-1 pr-1" data-testid="cr-quotes">
                  {quotes.map((q) => (
                    <li key={q.id}>
                      <button
                        type="button"
                        disabled={used.has(plain(q.text))}
                        onClick={() => addLine(q.text, { name: q.speaker, role: q.role, photo: q.photo, verify: q.verify_url || '' })}
                        className="w-full text-left rounded-lg px-2 py-1.5 hover:bg-neutral-50 disabled:opacity-40"
                      >
                        <span className="block text-[12.5px] text-neutral-900 line-clamp-2">“{q.text}”</span>
                        <span className="block text-[11px] text-neutral-500">{q.speaker || 'বক্তা নেই'}</span>
                      </button>
                    </li>
                  ))}
                  {!quotes.length && <li className="text-[12px] text-neutral-500 px-2 py-3">কোনো উক্তি পাওয়া যায়নি।</li>}
                </ul>
              </>
            )}
          </Card>

          {/* ২. স্লাইডের লেখা */}
          <Card className="p-4">
            <div className="flex items-center gap-2 mb-1">
              <p className="text-[13px] font-semibold text-neutral-800 mr-auto">২. প্রতিটি স্লাইডের লেখা</p>
              <Button size="sm" variant="ghost" onClick={pasteMany}>
                একসাথে পেস্ট
              </Button>
            </div>
            <p className="text-[11.5px] text-neutral-500 mb-2">
              এক ঘরে এক স্লাইড। কোনো শব্দ রঙিন করতে দুই পাশে ** দিন, যেমন: **গুরুত্বপূর্ণ কথা**। মোট সর্বোচ্চ {bnNumber(MAX_SLIDES)}টি স্লাইড (প্রচ্ছদ ও শেষ পাতাসহ)।
            </p>
            <ol className="space-y-2" data-testid="cr-lines">
              {lines.map((l, i) => {
                const over = i >= room
                const len = plain(l.text).length
                return (
                  <li key={l.key} className={`rounded-xl border p-2 ${over ? 'border-amber-300 bg-amber-50/40' : 'border-neutral-200'}`}>
                    <div className="flex items-center gap-1 mb-1 text-[11.5px] text-neutral-500">
                      <b className="text-neutral-700">স্লাইড {bnNumber(i + (withCover ? 2 : 1))}</b>
                      {l.who?.name && <span>· {l.who.name}</span>}
                      <span className={`ml-auto ${len > 260 ? 'text-amber-700' : ''}`}>{bnNumber(len)} অক্ষর</span>
                      <button type="button" onClick={() => moveLine(l.key, -1)} className="p-0.5 hover:text-neutral-900 rotate-90" aria-label="ওপরে">
                        <IconArrowLeft className="w-3.5 h-3.5" />
                      </button>
                      <button type="button" onClick={() => moveLine(l.key, 1)} className="p-0.5 hover:text-neutral-900 rotate-90" aria-label="নিচে">
                        <IconChevronRight className="w-3.5 h-3.5" />
                      </button>
                      <button type="button" onClick={() => removeLine(l.key)} className="p-0.5 hover:text-red-600" aria-label="মুছুন">
                        <IconTrash className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <textarea
                      value={l.text}
                      onChange={(e) => setLine(l.key, e.target.value)}
                      rows={2}
                      placeholder="এই স্লাইডের উক্তি বা লাইন"
                      className={`${inputClass} text-[13px] font-normal`}
                      data-testid={`cr-line-${i}`}
                    />
                    {over && <p className="text-[11px] text-amber-700 mt-1">১০টির বেশি হয়ে যাচ্ছে, এটি বাদ যাবে।</p>}
                  </li>
                )
              })}
            </ol>
            <Button size="sm" variant="secondary" className="mt-2" onClick={() => setLines((ls) => [...ls, ...blankLines(1)])} disabled={lines.length >= room} data-testid="cr-add">
              <IconPlus className="w-4 h-4" /> আরেকটি স্লাইড
            </Button>

            {suggest.length > 0 && (
              <details className="mt-3" open>
                <summary className="text-[12.5px] font-semibold text-neutral-700 cursor-pointer">লেখা থেকে আরও প্রস্তাব ({bnNumber(suggest.length)})</summary>
                <ul className="mt-2 space-y-1 max-h-[240px] overflow-y-auto pr-1" data-testid="cr-suggest">
                  {suggest.map((s, i) => {
                    const on = used.has(plain(s.text))
                    return (
                      <li key={i} className="flex gap-2 items-start text-[12px]">
                        <button
                          type="button"
                          disabled={on || filled.length >= room}
                          onClick={() => addLine(s.text)}
                          className="shrink-0 mt-0.5 rounded border border-neutral-200 p-0.5 text-brand-700 disabled:opacity-30"
                          aria-label="যোগ করুন"
                        >
                          <IconPlus className="w-3.5 h-3.5" />
                        </button>
                        <span className={on ? 'text-neutral-400' : 'text-neutral-800'}>
                          <span className="inline-block rounded bg-neutral-100 px-1 mr-1 text-[10.5px] text-neutral-600">{WHY[s.why]}</span>
                          {s.text}
                        </span>
                      </li>
                    )
                  })}
                </ul>
              </details>
            )}
          </Card>

          {/* ৩. প্রচ্ছদ, শেষ পাতা ও নকশা */}
          <Card className="p-4 space-y-2.5 text-[12.5px]">
            <p className="text-[13px] font-semibold text-neutral-800">৩. প্রচ্ছদ, শেষ পাতা ও নকশা</p>
            <label className="block">
              <span className="text-neutral-600">শিরোনাম</span>
              <input value={meta.title} onChange={(e) => setMeta({ ...meta, title: e.target.value })} className={inputClass} data-testid="cr-title" />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="block">
                <span className="text-neutral-600">ট্যাগ</span>
                <input value={meta.kicker} onChange={(e) => setMeta({ ...meta, kicker: e.target.value })} className={inputClass} />
              </label>
              <label className="block">
                <span className="text-neutral-600">লেখক</span>
                <input value={meta.author} onChange={(e) => setMeta({ ...meta, author: e.target.value })} className={inputClass} />
              </label>
              <label className="block">
                <span className="text-neutral-600">লেখকের পরিচয়</span>
                <input value={meta.role} onChange={(e) => setMeta({ ...meta, role: e.target.value })} className={inputClass} />
              </label>
              <label className="block">
                <span className="text-neutral-600">শেষ পাতার ডাক</span>
                <input value={cta} onChange={(e) => setCta(e.target.value)} className={inputClass} />
              </label>
            </div>
            <label className="block">
              <span className="text-neutral-600">লিংক</span>
              <input value={meta.url} onChange={(e) => setMeta({ ...meta, url: e.target.value })} className={inputClass} placeholder="https://meeha.news/…" />
            </label>
            <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-neutral-700">
              <label className="inline-flex items-center gap-1.5">
                <input type="checkbox" checked={withCover} onChange={(e) => setWithCover(e.target.checked)} /> প্রচ্ছদ
              </label>
              <label className="inline-flex items-center gap-1.5">
                <input type="checkbox" checked={withEnd} onChange={(e) => setWithEnd(e.target.checked)} /> শেষ পাতা
              </label>
              <label className="inline-flex items-center gap-1.5" title="স্ক্যান করলে সরাসরি লেখাটি (বা উক্তিটি) খোলে, সেখানে &quot;যাচাইকৃত ফটোকার্ড&quot; লেখা দেখায়">
                <input
                  type="checkbox"
                  data-testid="cr-qr"
                  checked={qrOn}
                  onChange={(e) => {
                    setQrOn(e.target.checked)
                    try {
                      localStorage.setItem('meeha-pc-qr', e.target.checked ? '1' : '0')
                    } catch {
                      /* private mode */
                    }
                  }}
                />{' '}
                যাচাই QR কোড
              </label>
            </div>
            <label className="block">
              <span className="text-neutral-600">মাপ</span>
              <select value={size} onChange={(e) => setSize(e.target.value)} className={inputClass} data-testid="cr-size">
                {SIZES.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </label>
            <div role="radiogroup" aria-label="নকশা" data-testid="cr-style">
              <span className="text-neutral-600">নকশা</span>
              <ul className="mt-1 grid grid-cols-4 gap-2 max-h-[420px] overflow-y-auto pr-1">
                {[...NEW_STYLES, ...STYLES].map((s) => (
                  <li key={s.id}>
                    <button type="button" role="radio" aria-checked={style === s.id} onClick={() => setStyle(s.id)} data-testid={`cr-style-${s.id}`} className={`w-full rounded-lg overflow-hidden border-2 text-left ${style === s.id ? 'border-brand-600' : 'border-neutral-200 hover:border-neutral-300'}`}>
                      {MC && <Thumb rowKey={s.id} version={`${sample}|${palette}|${meta.author}|${meta.kicker}`} draw={drawStyle} ratio={1.25} />}
                      <span className="block px-1.5 py-1 text-[11px] leading-tight text-neutral-700">
                        {NEW_STYLES.includes(s) && <b className="text-amber-700">নতুন </b>}
                        {s.label}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <label className="block">
                <span className="text-neutral-600">রং</span>
                <select value={palette} onChange={(e) => setPalette(e.target.value)} className={inputClass} disabled={style !== 'nil' && style !== 'quote'}>
                  <option value="">মিহা নীল</option>
                  {Object.entries(MC?.palettes || {}).map(([k, l]) => (
                    <option key={k} value={k}>
                      {l}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <Button onClick={build} disabled={!MC || !filled.length || !!busy} className="w-full" data-testid="cr-build">
              {busy || (built ? 'আবার আঁকুন' : `ক্যারোসেল বানান (${bnNumber(total)}টি স্লাইড)`)}
            </Button>
            {bootErr ? <Banner kind="error">কার্ড রেন্ডারার চালু হয়নি। পাতাটি আবার লোড করুন।</Banner> : null}
          </Card>
        </div>

        <div className="space-y-4 min-w-0 xl:sticky xl:top-4">
          {msg && <Banner kind={msg.kind}>{msg.text}</Banner>}
          {!built ? (
            <Card className="p-8 text-center text-[13.5px] text-neutral-500">
              একটি লেখা বাছুন, অথবা প্রতিটি ঘরে নিজে লাইন দিন। তারপর “ক্যারোসেল বানান” চাপুন। প্রচ্ছদ, প্রতিটি লাইনের স্লাইড আর শেষ পাতা তৈরি হবে, সঙ্গে পোস্টের লেখা।
            </Card>
          ) : (
            <>
              <Card className="p-4">
                <div className="flex flex-wrap items-center gap-2 mb-3">
                  <h2 className="text-[14px] font-semibold text-neutral-800 mr-auto">ক্যারোসেল ({bnNumber(slides.length)}টি স্লাইড)</h2>
                  <Button size="sm" variant="secondary" onClick={() => zipOf(slides, size)} disabled={!!busy} data-testid="cr-zip">
                    <IconFileZip className="w-4 h-4" /> সব জিপে নামান
                  </Button>
                  {size !== '1080x1920' && (
                    <Button size="sm" variant="secondary" onClick={storyZip} disabled={!!busy} data-testid="cr-story">
                      <IconFileZip className="w-4 h-4" /> স্টোরি ৯:১৬ জিপ
                    </Button>
                  )}
                  <Button size="sm" variant="secondary" onClick={saveAll} disabled={!!busy}>
                    <IconDeviceFloppy className="w-4 h-4" /> গ্যালারিতে রাখুন
                  </Button>
                </div>
                <div className="flex gap-3 overflow-x-auto pb-2 snap-x" data-testid="cr-slides">
                  {slides.map((s, i) => (
                    <figure key={s.key} className={`shrink-0 snap-start ${size === '1080x1920' ? 'w-36' : 'w-48'}`}>
                      <img src={s.thumb} alt={s.label} className="w-full rounded-lg border border-neutral-200" />
                      <figcaption className="flex items-center justify-between mt-1 text-[12px] text-neutral-600">
                        <span>
                          {bnNumber(i + 1)}. {s.label}
                        </span>
                        <button type="button" onClick={() => downloadOne(s, i)} className="p-1 text-neutral-500 hover:text-brand-700" aria-label="নামান">
                          <IconDownload className="w-4 h-4" />
                        </button>
                      </figcaption>
                    </figure>
                  ))}
                </div>
                {profile?.can?.social_post && size !== '1080x1920' && (
                  <Button
                    className="w-full mt-2 min-h-[42px]"
                    disabled={!!busy}
                    data-testid="cr-social"
                    onClick={() =>
                      setSocial({
                        kind: 'carousel',
                        title: meta.title || 'ক্যারোসেল',
                        // the link has its own place in the next screen
                        caption: meta.url ? caption.replace(`পুরো লেখাটি পড়ুন: ${meta.url}`, '').replace(/\n{3,}/g, '\n\n').trim() : caption,
                        link: meta.url || undefined,
                        thumbs: slides.map((s) => s.thumb),
                        make: () => Promise.all(slides.slice(0, 10).map((s) => toJpg(s.canvas))),
                      })
                    }
                  >
                    <IconShare className="w-4 h-4" /> সোশ্যালে দিন
                  </Button>
                )}
                <div className="mt-2">
                  <SendToStudio
                    kind="carousel"
                    title={meta.title || 'ক্যারোসেল'}
                    disabled={!!busy || !MC}
                    make={async (canvas, say) => {
                      const sz = CARD_SIZE[canvas]
                      const set = size === sz ? slides : await renderSet(sz, say)
                      return Promise.all(set.map(async (s, i) => ({ blob: await MC!.toBlob(s.canvas, 'image/png'), name: `${bnNumber(i + 1)} ${s.label}.png`, read: s.read })))
                    }}
                    onBusy={setBusy}
                    onDone={(text) => setMsg({ kind: 'success', text })}
                    onError={(text) => setMsg({ kind: 'error', text })}
                  />
                  <button type="button" onClick={toReel} disabled={!!busy} className="mt-1.5 inline-flex items-center gap-1 text-[12px] text-neutral-500 underline disabled:opacity-60" data-testid="cr-reel">
                    <IconMovie className="w-3.5 h-3.5" /> পুরোনো স্টুডিওতে পাঠান
                  </button>
                </div>
              </Card>
              <Card className="p-3">
                <div className="flex items-center justify-between mb-2">
                  <p className="text-[12.5px] font-semibold text-neutral-800">পোস্টের লেখা</p>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => navigator.clipboard?.writeText(caption).then(() => setMsg({ kind: 'success', text: 'পোস্টের লেখা কপি হয়েছে।' }))}
                  >
                    <IconCopy className="w-4 h-4" /> কপি
                  </Button>
                </div>
                <textarea readOnly value={caption} rows={9} className={`${inputClass} text-[12.5px] font-normal`} data-testid="cr-caption" />
              </Card>
              <Card className="p-3 flex flex-wrap items-center gap-2">
                <IconQuote className="w-4 h-4 text-neutral-500" />
                <p className="text-[12.5px] text-neutral-700 mr-auto">লাইনগুলো সাইটের উক্তি তালিকাতেও রাখতে চান? খসড়া হিসেবে যাবে, লেখার লিংকসহ।</p>
                <Button size="sm" variant="secondary" onClick={saveAsQuotes} disabled={!!busy || savedQuotes} data-testid="cr-save-quotes">
                  {savedQuotes ? 'রাখা হয়েছে' : 'উক্তি হিসেবেও রাখুন'}
                </Button>
              </Card>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
