/** r54 — the উক্তি section's screens: the quotes, the vote dashboard, the weekly round-up (r55: and the carousel studio). */
import { NavLink } from 'react-router-dom'

const TABS = [
  { to: '/app/quotes', label: 'সব উক্তি', end: true },
  { to: '/app/quotes/polls', label: 'ভোটের ড্যাশবোর্ড', end: false },
  { to: '/app/quotes/weekly', label: 'সাপ্তাহিক সংকলন', end: false },
  { to: '/app/carousel', label: 'ক্যারোসেল স্টুডিও', end: false },
]

export default function QuoteTabs() {
  return (
    <nav className="flex gap-1 overflow-x-auto -mt-3 mb-5 border-b border-neutral-200" aria-label="উক্তির অংশ" data-testid="quote-tabs">
      {TABS.map((t) => (
        <NavLink
          key={t.to}
          to={t.to}
          end={t.end}
          className={({ isActive }) =>
            `whitespace-nowrap px-3.5 py-2 text-[13.5px] font-medium border-b-2 -mb-px ${isActive ? 'border-brand-600 text-brand-700' : 'border-transparent text-neutral-500 hover:text-neutral-800'}`
          }
        >
          {t.label}
        </NavLink>
      ))}
    </nav>
  )
}
