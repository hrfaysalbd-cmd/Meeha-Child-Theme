// r63 — three "সম্পর্কিত খবর" suggested from the same tags (then category); one tap puts them at the end of the text.
import { useEffect, useState } from 'react'
import { SeoAutoApi, type PostCard } from '../../lib/api'

export default function RelatedSuggest({
  postId,
  tags,
  categoryId,
  hasBlock,
  onInsert,
}: {
  postId?: number
  tags: string[]
  categoryId: number
  /** the body already has a সম্পর্কিত খবর block */
  hasBlock: boolean
  onInsert: (items: PostCard[]) => void
}) {
  const [items, setItems] = useState<PostCard[]>([])
  const [pick, setPick] = useState<Set<number>>(new Set())
  const [loading, setLoading] = useState(false)
  const key = `${postId || 0}|${tags.join(',')}|${categoryId}`

  useEffect(() => {
    if (!tags.length && !categoryId) {
      setItems([])
      return
    }
    let gone = false
    const t = window.setTimeout(() => {
      setLoading(true)
      SeoAutoApi.related({ post: postId, tags, category: categoryId || undefined, exclude: postId ? [postId] : [] })
        .then((r) => {
          if (gone) return
          setItems(r.items.slice(0, 3))
          setPick(new Set(r.items.slice(0, 3).map((i) => i.id)))
        })
        .catch(() => !gone && setItems([]))
        .finally(() => !gone && setLoading(false))
    }, 600)
    return () => {
      gone = true
      window.clearTimeout(t)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  if (!tags.length && !categoryId) return null
  return (
    <div className="rounded-xl border border-neutral-200 bg-neutral-50/60 p-3 mt-4" data-testid="related-suggest">
      <p className="flex items-center justify-between gap-2 text-[12.5px] font-semibold text-neutral-700 mb-2">
        <span>🔗 সম্পর্কিত খবর — স্বয়ংক্রিয় প্রস্তাব</span>
        {loading && <span className="text-[11.5px] font-normal text-neutral-400">খোঁজা হচ্ছে…</span>}
      </p>
      {items.length === 0 ? (
        !loading && <p className="text-[12px] text-neutral-500">একই ট্যাগ বা ক্যাটেগরির প্রকাশিত খবর পাওয়া যায়নি।</p>
      ) : (
        <>
          <ul className="grid gap-1.5">
            {items.map((it) => (
              <li key={it.id}>
                <label className="flex items-center gap-2.5 rounded-lg bg-white ring-1 ring-neutral-200 p-2 cursor-pointer min-h-[48px]">
                  <input
                    type="checkbox"
                    className="w-4 h-4 shrink-0"
                    checked={pick.has(it.id)}
                    onChange={(e) => {
                      const n = new Set(pick)
                      if (e.target.checked) n.add(it.id)
                      else n.delete(it.id)
                      setPick(n)
                    }}
                  />
                  {it.img ? <img src={it.img} alt="" className="w-14 h-9 rounded object-cover shrink-0" /> : <span className="w-14 h-9 rounded bg-neutral-200 shrink-0" />}
                  <span className="min-w-0">
                    {it.c && <span className="block text-[11px] text-brand-700">{it.c}</span>}
                    <span className="block text-[12.5px] text-neutral-800 leading-snug line-clamp-2">{it.t}</span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap items-center gap-2 mt-2">
            <button
              type="button"
              disabled={!pick.size}
              onClick={() => onInsert(items.filter((i) => pick.has(i.id)))}
              className="rounded-lg bg-blue-600 text-white px-3 py-2 text-[12.5px] font-semibold min-h-[40px] disabled:opacity-50"
              data-testid="related-insert"
            >
              লেখার শেষে বসান
            </button>
            {hasBlock && <span className="text-[11.5px] text-amber-800">লেখায় আগে থেকেই একটি “সম্পর্কিত খবর” ব্লক আছে।</span>}
          </div>
        </>
      )}
    </div>
  )
}
