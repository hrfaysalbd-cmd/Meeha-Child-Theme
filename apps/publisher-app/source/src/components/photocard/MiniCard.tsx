/** Round 70 — on phones and tablets the card stays in sight: a small copy in the corner while the big one is scrolled away. */
import { useEffect, useRef, useState, type RefObject } from 'react'
import type { CardCanvas } from '../../lib/photocard/cards'

export default function MiniCard({ card, target }: { card: CardCanvas | null; target: RefObject<HTMLDivElement | null> }) {
  const [away, setAway] = useState(false)
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const el = target.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(([e]) => setAway(!e.isIntersecting && e.boundingClientRect.top < 0))
    io.observe(el)
    return () => io.disconnect()
  }, [target])
  useEffect(() => {
    const v = ref.current
    if (!v || !card || !away) return
    v.width = 220
    v.height = Math.round((220 * card.height) / card.width)
    v.getContext('2d')!.drawImage(card, 0, 0, v.width, v.height)
  }, [card, away])
  if (!away || !card) return null
  return (
    <button type="button" onClick={() => target.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })} aria-label="বড় প্রিভিউতে ফিরুন" data-testid="mini-card" className="lg:hidden fixed right-3 bottom-24 z-30 w-[88px] rounded-lg overflow-hidden shadow-xl ring-2 ring-white">
      <canvas ref={ref} className="block w-full h-auto" aria-hidden="true" />
    </button>
  )
}
