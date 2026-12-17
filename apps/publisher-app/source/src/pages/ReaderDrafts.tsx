// r63 — রিডার ড্রাফট: news that readers send from the site's /write/ form (replaces the Forminator form).
// Each piece is a draft post. The writer's name/phone/email are for verification only and never go on the site.
import { useEffect, useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { ReaderDraftsApi, type ReaderDraft } from '../lib/api'
import { Badge, Banner, Button, Card, EmptyState, Field, Modal, PageHeader, Spinner, inputClass } from '../components/ui'
import { IconPencil } from '../components/Icon'
import { useOptionalNotifications } from '../lib/notifications'

const bn = (n: number | string) => String(n).replace(/[0-9]/g, (d) => '০১২৩৪৫৬৭৮৯'[Number(d)])
const TABS: { k: 'new' | 'done' | 'all'; label: string }[] = [
  { k: 'new', label: 'অপেক্ষমাণ' },
  { k: 'done', label: 'প্রকাশিত / বাতিল' },
  { k: 'all', label: 'সব' },
]
const STATE: Record<string, { label: string; tone: 'blue' | 'amber' | 'emerald' | 'neutral' }> = {
  new: { label: 'নতুন', tone: 'blue' },
  seen: { label: 'দেখা হয়েছে', tone: 'amber' },
  published: { label: 'প্রকাশিত', tone: 'emerald' },
  rejected: { label: 'বাতিল', tone: 'neutral' },
}

function when(iso: string) {
  const d = new Date(iso)
  if (isNaN(d.getTime())) return ''
  return bn(d.toLocaleString('bn-BD', { timeZone: 'Asia/Dhaka', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }))
}

export default function ReaderDrafts() {
  const navigate = useNavigate()
  const [tab, setTab] = useState<'new' | 'done' | 'all'>('new')
  const [page, setPage] = useState(1)
  const [items, setItems] = useState<ReaderDraft[]>([])
  const [pages, setPages] = useState(1)
  const [newCount, setNewCount] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [rejecting, setRejecting] = useState<ReaderDraft | null>(null)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState<number | null>(null)
  const notifVersion = useOptionalNotifications()?.version ?? 0

  function load(quiet = false) {
    if (!quiet) setLoading(true)
    ReaderDraftsApi.list(tab, page)
      .then((r) => {
        setItems(r.items)
        setPages(r.pages || 1)
        setNewCount(r.counts?.new ?? 0)
        setError('')
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false))
  }
  useEffect(() => load(), [tab, page]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (notifVersion) load(true)
  }, [notifVersion]) // eslint-disable-line react-hooks/exhaustive-deps

  async function open(d: ReaderDraft) {
    if (d.state === 'new') ReaderDraftsApi.seen(d.id).catch(() => {})
    navigate(`/app/write/${d.id}`)
  }

  async function submitReject() {
    if (!rejecting) return
    setBusy(rejecting.id)
    try {
      await ReaderDraftsApi.reject(rejecting.id, reason.trim())
      setItems((prev) => prev.filter((i) => i.id !== rejecting.id))
      setRejecting(null)
      setReason('')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'সমস্যা হয়েছে।')
    } finally {
      setBusy(null)
    }
  }

  return (
    <div>
      <PageHeader
        title="রিডার ড্রাফট"
        subtitle="পাঠকেরা ওয়েবসাইটের “লেখা পাঠান” ফর্ম থেকে যে খবর পাঠিয়েছেন। নাম-ফোন শুধু যাচাইয়ের জন্য, সাইটে দেখানো হয় না।"
      />
      <div className="flex items-center gap-2 mb-4 -mt-3 text-[12.5px]">
        <Link to="/app/queue" className="text-neutral-500 hover:text-neutral-800">এডিটোরিয়াল কিউ</Link>
        <span className="text-neutral-300">›</span>
        <span className="font-semibold text-neutral-800">রিডার ড্রাফট</span>
      </div>
      <div className="flex gap-1.5 mb-4 overflow-x-auto" role="tablist">
        {TABS.map((t) => (
          <button
            key={t.k}
            role="tab"
            aria-selected={tab === t.k}
            onClick={() => { setTab(t.k); setPage(1) }}
            className={`shrink-0 px-3.5 py-2 rounded-full text-[13px] font-medium ${tab === t.k ? 'bg-neutral-900 text-white' : 'bg-white ring-1 ring-neutral-200 text-neutral-600'}`}
          >
            {t.label}
            {t.k === 'new' && newCount > 0 && <span className="ml-1.5 text-[11px] font-bold">({bn(newCount)} নতুন)</span>}
          </button>
        ))}
      </div>
      {error && <Banner kind="error">{error}</Banner>}

      {loading ? (
        <Spinner className="mt-10" />
      ) : items.length === 0 ? (
        <Card>
          <EmptyState>{tab === 'new' ? 'পাঠকের পাঠানো কোনো লেখা এখন অপেক্ষায় নেই।' : 'এখানে কিছু নেই।'}</EmptyState>
        </Card>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((d) => {
            const st = STATE[d.state] ?? STATE.new
            return (
              <Card key={d.id} className="overflow-hidden flex flex-col" data-testid="reader-draft">
                {d.image && <img src={d.image} alt="" className="w-full h-36 object-cover" />}
                <div className="p-4 flex-1 flex flex-col gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Badge tone={st.tone}>{st.label}</Badge>
                    {d.category && <span className="text-[11.5px] text-neutral-500">{d.category}</span>}
                    <span className="text-[11.5px] text-neutral-400 ml-auto">{when(d.created)}</span>
                  </div>
                  <p className="text-[14.5px] font-semibold text-neutral-900 line-clamp-2">{d.title || 'শিরোনামহীন'}</p>
                  <p className="text-[12.5px] text-neutral-500 line-clamp-3 flex-1">{d.excerpt}</p>
                  {d.contact && (
                    <div className="rounded-xl bg-amber-50/70 ring-1 ring-amber-100 px-3 py-2 text-[12.5px] text-neutral-700">
                      <p className="text-[11px] font-semibold text-amber-800 mb-0.5">যাচাইয়ের জন্য · প্রকাশ হবে না</p>
                      <p className="font-medium">{d.contact.name || '—'}</p>
                      <p className="flex flex-wrap gap-x-3">
                        {d.contact.phone && <a className="text-blue-700 underline" href={`tel:${d.contact.phone.replace(/[^\d+]/g, '')}`}>{d.contact.phone}</a>}
                        {d.contact.email && <a className="text-blue-700 underline break-all" href={`mailto:${d.contact.email}`}>{d.contact.email}</a>}
                      </p>
                    </div>
                  )}
                  {d.state === 'rejected' && d.reason && <p className="text-[12px] text-neutral-500">কারণ: {d.reason}</p>}
                  <div className="flex gap-2 mt-1">
                    {d.state === 'published' && d.link ? (
                      <a href={d.link} target="_blank" rel="noreferrer" className="flex-1">
                        <Button variant="secondary" size="sm" className="w-full">সাইটে দেখুন</Button>
                      </a>
                    ) : d.state !== 'rejected' ? (
                      <>
                        <Button size="sm" onClick={() => open(d)} className="flex-1">
                          <IconPencil className="w-3.5 h-3.5" />
                          যাচাই ও সম্পাদনা
                        </Button>
                        <Button variant="danger" size="sm" disabled={busy === d.id} onClick={() => setRejecting(d)}>
                          বাতিল
                        </Button>
                      </>
                    ) : null}
                  </div>
                </div>
              </Card>
            )
          })}
        </div>
      )}

      {pages > 1 && (
        <div className="flex justify-center gap-2 mt-5">
          <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>আগের</Button>
          <span className="text-[13px] text-neutral-500 self-center">{bn(page)} / {bn(pages)}</span>
          <Button variant="secondary" size="sm" disabled={page >= pages} onClick={() => setPage(page + 1)}>পরের</Button>
        </div>
      )}

      {rejecting && (
        <Modal title="লেখাটি বাতিল করবেন?" onClose={() => setRejecting(null)}>
          <p className="text-[13px] text-neutral-600 mb-3">“{rejecting.title}” ট্র্যাশে যাবে (wp-admin-এর ট্র্যাশ থেকে ফেরত আনা যায়)। পাঠক কোনো বার্তা পাবেন না।</p>
          <Field label="কারণ (শুধু ডেস্কের জন্য)">
            <textarea className={inputClass} rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="যেমন: যাচাই করা যায়নি, আগেই প্রকাশিত, বিজ্ঞাপন" />
          </Field>
          <Button variant="danger" onClick={submitReject} disabled={busy === rejecting.id} className="w-full">
            বাতিল নিশ্চিত করুন
          </Button>
        </Modal>
      )}
    </div>
  )
}
