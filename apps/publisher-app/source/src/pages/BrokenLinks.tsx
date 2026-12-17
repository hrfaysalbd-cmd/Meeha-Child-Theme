// r63 — ভাঙা লিংক: the weekly check of outside links in published news (newsroom-os 1.42.0, Friday night).
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { SeoAutoApi, type BrokenLinksReport } from '../lib/api'
import { Banner, Button, Card, EmptyState, PageHeader, Spinner } from '../components/ui'
import { IconExternalLink, IconPencil, IconRefresh } from '../components/Icon'
import { useAuth } from '../lib/AuthContext'

const bn = (n: number | string) => String(n).replace(/[0-9]/g, (d) => '০১২৩৪৫৬৭৮৯'[Number(d)])
function when(iso: string | null) {
  if (!iso) return '—'
  const d = new Date(iso)
  return isNaN(d.getTime()) ? '—' : bn(d.toLocaleString('bn-BD', { timeZone: 'Asia/Dhaka', weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }))
}
function statusText(s: number) {
  if (s === 1) return 'সাড়া নেই'
  if (s === 404) return '৪০৪ · পাতা নেই'
  if (s === 410) return '৪১০ · সরিয়ে ফেলা'
  if (s >= 500) return `${bn(s)} · সার্ভার সমস্যা`
  return bn(s)
}

export default function BrokenLinks() {
  const { isPublisher } = useAuth()
  const [r, setR] = useState<BrokenLinksReport | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    SeoAutoApi.brokenLinks().then(setR).catch((e) => setError(e.message))
  }, [])
  // While a check runs, refresh every 30 s.
  useEffect(() => {
    if (!r?.running) return
    const t = window.setInterval(() => SeoAutoApi.brokenLinks().then(setR).catch(() => {}), 30000)
    return () => window.clearInterval(t)
  }, [r?.running])

  async function run() {
    setBusy(true)
    try { setR(await SeoAutoApi.runBrokenLinks()) } catch (e) { setError(e instanceof Error ? e.message : 'সমস্যা হয়েছে।') } finally { setBusy(false) }
  }
  async function ignore(url: string) {
    try { setR(await SeoAutoApi.ignoreBrokenLink(url)) } catch (e) { setError(e instanceof Error ? e.message : 'সমস্যা হয়েছে।') }
  }

  return (
    <div>
      <PageHeader
        title="ভাঙা লিংক"
        subtitle="প্রকাশিত খবরের ভেতরের বাইরের লিংক প্রতি সপ্তাহে একবার পরীক্ষা হয়। যেগুলো আর খোলে না, এখানে দেখা যায়।"
        actions={isPublisher ? (
          <Button variant="secondary" size="sm" onClick={run} disabled={busy || !!r?.running}>
            <IconRefresh className="w-3.5 h-3.5" />
            {r?.running ? 'পরীক্ষা চলছে…' : 'এখন পরীক্ষা করুন'}
          </Button>
        ) : undefined}
      />
      {error && <Banner kind="error">{error}</Banner>}
      {!r ? (
        !error && <Spinner className="mt-10" />
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-4 text-[12.5px]">
            <Card className="p-3"><p className="text-neutral-400">শেষ পরীক্ষা</p><p className="font-semibold text-neutral-800">{when(r.checked_at)}</p></Card>
            <Card className="p-3"><p className="text-neutral-400">পরীক্ষিত লিংক</p><p className="font-semibold text-neutral-800">{bn(r.links)}</p></Card>
            <Card className="p-3"><p className="text-neutral-400">ভাঙা</p><p className="font-semibold text-red-700">{bn(r.items.length)}</p></Card>
            <Card className="p-3"><p className="text-neutral-400">পরের পরীক্ষা</p><p className="font-semibold text-neutral-800">{r.running ? `চলছে · ${bn(r.left)} খবর বাকি` : when(r.next_run)}</p></Card>
          </div>
          {r.items.length === 0 ? (
            <Card><EmptyState>{r.checked_at ? 'কোনো ভাঙা লিংক পাওয়া যায়নি।' : 'প্রথম পরীক্ষা এখনো হয়নি।'}</EmptyState></Card>
          ) : (
            <div className="grid gap-2.5">
              {r.items.map((it) => (
                <Card key={it.url} className="p-3.5">
                  <div className="flex items-start gap-2 flex-wrap">
                    <span className="shrink-0 rounded-full bg-red-50 text-red-700 px-2 py-0.5 text-[11.5px] font-semibold">{statusText(it.status)}</span>
                    <a href={it.url} target="_blank" rel="noreferrer noopener" className="min-w-0 flex-1 text-[13px] text-blue-700 underline break-all">
                      {it.url} <IconExternalLink className="inline w-3 h-3" />
                    </a>
                    <Button variant="ghost" size="sm" onClick={() => ignore(it.url)}>ঠিক আছে, বাদ দিন</Button>
                  </div>
                  <ul className="mt-2 grid gap-1">
                    {it.posts.map((p) => (
                      <li key={p.id} className="flex items-center gap-2 text-[12.5px]">
                        <Link to={`/app/write/${p.id}`} className="inline-flex items-center gap-1 text-neutral-700 hover:text-brand-700 min-w-0">
                          <IconPencil className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{p.title}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </Card>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  )
}
