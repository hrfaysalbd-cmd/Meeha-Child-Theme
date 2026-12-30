import { useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../lib/AuthContext'
import {
  IconBan,
  IconBuildingStore,
  IconDashboard,
  IconDotsVertical,
  IconFileCheck,
  IconInbox,
  IconListDetails,
  IconLogout,
  IconPencil,
  IconSettings,
  IconShieldSearch,
  IconSparkles,
  IconUserShield,
  IconUsers,
  IconVideo,
  IconQuote,
  IconBroadcast,
  IconPhoto,
  IconLibraryPhoto,
  IconMapStats,
  IconWalletCoins,
  IconX,
  IconChartBar,
  IconIdBadge,
  IconShare,
  IconStationery,
  IconPalette,
  IconLock,
  IconAd,
  IconBolt,
  IconTrash,
  IconMicrophone,
  IconUnlink,
  IconMovie,
  IconExternalLink,
} from '../components/Icon'
import { NotificationsProvider, useNotifications } from '../lib/notifications'
import NotificationBell, { NotificationToasts } from '../components/NotificationBell'
import InboxButton from '../components/InboxBox'
import { ChatProvider, ChatToast, useChat } from '../chat/ChatContext'
import type { NotificationCounts } from '../lib/api'
import { IconAddressBook } from '../components/profileDesk/icons'
import CommandPalette from '../components/profileDesk/CommandPalette'

interface NavItem {
  to: string
  label: string
  icon: typeof IconDashboard
  publisherOnly?: boolean
  /** r30: shown only to those the publisher gave প্রোফাইল ডেস্ক access */
  profileDesk?: boolean
  /** r34: ভিউ/ইনসাইট — Publisher always, Editors when allowed */
  viewInsights?: boolean
  /** r77: সোশ্যাল — Publisher always, Editors when allowed */
  social?: boolean
  /** Round 18: live "waiting" count shown as a badge (from GET /notifications). */
  count?: keyof NotificationCounts | 'inbox'
  /** r63: a sub-item, drawn indented under the item above it */
  sub?: boolean
  /** r66: a page of its own, opened in a new tab (ভিডিও স্টুডিও) */
  tab?: boolean
}

const NAV: NavItem[] = [
  { to: '/app', label: 'ওভারভিউ', icon: IconDashboard },
  { to: '/app/insights', label: 'ভিউ/ইনসাইট', icon: IconChartBar, viewInsights: true },
  { to: '/app/inbox', label: 'ইনবক্স', icon: IconInbox, count: 'inbox' },
  { to: '/app/write', label: 'লিখুন', icon: IconPencil },
  { to: '/app/queue', label: 'এডিটোরিয়াল কিউ', icon: IconInbox, count: 'queue' },
  { to: '/app/reader-drafts', label: 'রিডার ড্রাফট', icon: IconPencil, count: 'reader_drafts', sub: true },
  { to: '/app/posts', label: 'নিউজ লিস্ট', icon: IconListDetails },
  { to: '/app/broken-links', label: 'ভাঙা লিংক', icon: IconUnlink, sub: true },
  { to: '/app/social', label: 'সোশ্যাল', icon: IconShare, social: true },
  { to: '/app/videos', label: 'ভিডিও নিউজ', icon: IconVideo, count: 'videos' },
  { to: '/studio', label: 'ভিডিও স্টুডিও', icon: IconMovie, sub: true, tab: true },
  { to: '/app/live', label: 'লাইভ', icon: IconBroadcast },
  { to: '/app/quotes', label: 'উক্তি', icon: IconQuote },
  { to: '/app/photocard', label: 'ফটোকার্ড', icon: IconPhoto },
  { to: '/app/carousel', label: 'ক্যারোসেল স্টুডিও', icon: IconLibraryPhoto },
  { to: '/app/design', label: 'ডিজাইন স্টুডিও', icon: IconPalette },
  { to: '/app/deshchitro', label: 'দেশচিত্র', icon: IconMapStats },
  { to: '/app/profile-desk', label: 'প্রোফাইল ডেস্ক', icon: IconAddressBook, count: 'profile_desk', profileDesk: true },
  { to: '/app/field', label: 'মাঠ ডেস্ক', icon: IconMapStats, count: 'field' },
  { to: '/app/interviews', label: 'সাক্ষাৎকার', icon: IconMicrophone, count: 'interviews' },
  { to: '/app/tips', label: 'টিপস', icon: IconLock, count: 'tips' },
  { to: '/app/id-cards', label: 'আইডি কার্ড', icon: IconIdBadge, count: 'idcards' },
  { to: '/app/stationery', label: 'স্টেশনারি', icon: IconStationery },
  { to: '/app/correspondents', label: 'সংবাদদাতা', icon: IconUsers },
  { to: '/app/applications', label: 'আবেদন', icon: IconFileCheck, count: 'applications' },
  { to: '/app/ad-clients', label: 'বিজ্ঞাপনদাতা', icon: IconBuildingStore },
  { to: '/app/ads', label: 'বিজ্ঞাপন ব্যবস্থাপনা', icon: IconAd },
  { to: '/app/alerts', label: 'নিউজ এলার্ট', icon: IconBolt },
  { to: '/app/storage', label: 'স্টোরেজ ম্যানেজার', icon: IconTrash, publisherOnly: true },
  { to: '/app/campus', label: 'শিক্ষা/ক্যাম্পাস', icon: IconListDetails },
  { to: '/app/finance', label: 'ফাইন্যান্স', icon: IconWalletCoins, count: 'withdrawals' },
  { to: '/app/investigations', label: 'তদন্ত', icon: IconShieldSearch },
  { to: '/app/suspensions', label: 'সাসপেনশন', icon: IconBan },
  { to: '/app/prompts', label: 'প্রোম্পট', icon: IconSparkles },
  { to: '/app/users', label: 'ইউজার ও রোল', icon: IconUserShield, publisherOnly: true },
  { to: '/app/settings', label: 'সেটিংস', icon: IconSettings },
]

// Round 8 — "ফিল লাইক এ্যপ": on mobile, the four most-used screens (the
// daily editorial loop: check the dashboard, clear the review queue, see
// the news list, write) sit in a fixed bottom tab bar like a native app,
// instead of every screen being one tap behind a hamburger drawer. The
// other eight screens (correspondents, applications, ad-clients, finance,
// investigations, suspensions, users, settings) are reached through the
// 5th "আরও" tab, which opens the same slide-over panel the desktop
// sidebar is built from — nothing there was removed, just reorganized by
// how often each screen gets opened.
const MOBILE_PRIMARY: NavItem[] = [
  { to: '/app', label: 'ওভারভিউ', icon: IconDashboard },
  { to: '/app/queue', label: 'কিউ', icon: IconInbox, count: 'queue' },
  { to: '/app/posts', label: 'নিউজ', icon: IconListDetails },
  { to: '/app/write', label: 'লিখুন', icon: IconPencil },
]

const bn = (n: number) => String(n).replace(/[0-9]/g, (d) => '০১২৩৪৫৬৭৮৯'[Number(d)])

function CountBadge({ n, className = '' }: { n?: number; className?: string }) {
  if (!n) return null
  return (
    <span className={`min-w-[18px] h-[18px] px-1 rounded-full bg-brand-600 text-white text-[10.5px] font-bold leading-[18px] text-center ${className}`}>
      {n > 99 ? '৯৯+' : bn(n)}
    </span>
  )
}

// Round 18: the provider lives above the shell so the sidebar badges, the
// bell and every page can read the same live notifications.
export default function DashboardShell() {
  const navigate = useNavigate()
  return (
    <NotificationsProvider enabled onOpen={(n) => n.link && navigate(n.link)}>
      <ChatProvider>
        <Shell />
      </ChatProvider>
    </NotificationsProvider>
  )
}

function Shell() {
  const { profile, logout, isPublisher } = useAuth()
  const { counts: liveCounts, unreadInbox } = useNotifications()
  const chat = useChat()
  // r35: the ইনবক্স item shows its unread count next to the live counters
  // (r36: chat messages count too).
  const counts = { ...(liveCounts ?? {}), inbox: unreadInbox + chat.unread } as Partial<Record<keyof NotificationCounts | 'inbox', number>>
  const navigate = useNavigate()
  const location = useLocation()
  // r48: the video studio gets the whole width of a desktop screen (a bigger preview)
  const wide = /\/edit-video\/?$/.test(location.pathname)
  const [mobileOpen, setMobileOpen] = useState(false)

  const items = NAV.filter((n) => (!n.publisherOnly || isPublisher) && (!n.profileDesk || !!profile?.can?.profile_desk) && (!n.viewInsights || !!profile?.can?.view_insights) && (!n.social || !!profile?.can?.social_post))
  // The "আরও" tab lights up when the current screen is one of the ones
  // tucked inside it, so the tab bar always shows where you are.
  // (Prefix match, so e.g. /app/write/12 counts as the "লিখুন" tab.)
  const overflowCount = items
    .filter((i) => i.count && !MOBILE_PRIMARY.some((m) => m.to === i.to))
    .reduce((sum, i) => sum + (counts?.[i.count!] ?? 0), 0)
  const isOverflowActive = !MOBILE_PRIMARY.some(({ to }) =>
    to === '/app' ? location.pathname === '/app' || location.pathname === '/app/' : location.pathname.startsWith(to),
  )

  async function onLogout() {
    await logout()
    navigate('/login')
  }

  const sidebar = (
    <nav className="flex flex-col h-full">
      <div className="px-5 py-5 flex items-center gap-2 border-b border-neutral-100">
        <div className="w-8 h-8 rounded-lg bg-brand-600 text-white flex items-center justify-center font-bold text-[14px]">মি</div>
        <div>
          <p className="text-[14px] font-bold text-neutral-900 leading-none">মিহা নিউজ</p>
          <p className="text-[11px] text-neutral-400 leading-none mt-0.5">পাবলিশার ড্যাশবোর্ড</p>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto py-3 px-3">
        {items.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === '/app'}
            target={item.tab ? '_blank' : undefined}
            onClick={() => setMobileOpen(false)}
            className={({ isActive }) =>
              `flex items-center gap-2.5 rounded-xl font-medium mb-0.5 transition ${item.sub ? 'ml-5 pl-3 pr-3 py-2 text-[13px] border-l border-neutral-200 rounded-l-none' : 'px-3 py-2.5 text-[13.5px]'} ${
                isActive ? 'bg-brand-50 text-brand-700' : 'text-neutral-600 hover:bg-neutral-100'
              }`
            }
          >
            <item.icon className={item.sub ? 'w-4 h-4' : 'w-[18px] h-[18px]'} />
            <span className="flex-1">{item.label}</span>
            {item.tab && <IconExternalLink className="w-3.5 h-3.5 text-neutral-400" aria-label="নতুন ট্যাবে খোলে" />}
            {item.count && <CountBadge n={counts?.[item.count]} />}
          </NavLink>
        ))}
      </div>

      <div className="px-3 py-3 border-t border-neutral-100">
        <div className="flex items-center gap-2.5 px-2 py-2 mb-1.5">
          <img src={profile?.avatar} alt="" className="w-9 h-9 rounded-full bg-neutral-100 object-cover" />
          <div className="min-w-0">
            <p className="text-[13px] font-semibold text-neutral-900 truncate">{profile?.name}</p>
            <p className="text-[11.5px] text-neutral-400">{isPublisher ? 'পাবলিশার' : 'এডিটর'}</p>
          </div>
        </div>
        <button
          onClick={onLogout}
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-[13px] font-medium text-neutral-500 hover:bg-neutral-100"
        >
          <IconLogout className="w-[17px] h-[17px]" />
          লগআউট
        </button>
      </div>
    </nav>
  )

  return (
    <div className="min-h-screen flex bg-neutral-50">
      <ChatToast onOpen={(id) => navigate(`/app/inbox?tab=chat&room=${id}`)} />
      <div className="lg:hidden">
        <NotificationToasts position="top" />
      </div>
      <div className="hidden lg:block">
        <NotificationToasts position="bottom-right" />
      </div>
      {/* r31: Ctrl+K profile search, for everyone with desk access */}
      {profile?.can?.profile_desk && <CommandPalette />}
      {/* Desktop sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-64 shrink-0 bg-white border-r border-neutral-200/80">{sidebar}</aside>

      {/* Mobile "আরও" overflow panel — same nav list as the desktop sidebar,
          opened from the bottom tab bar's 5th tab instead of a header
          hamburger. */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-black/40" onClick={() => setMobileOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-64 bg-white shadow-xl">{sidebar}</div>
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Topbar — on mobile this is now just a compact brand header; all
            navigation lives in the bottom tab bar below. */}
        <header className="lg:hidden sticky top-0 z-30 bg-white border-b border-neutral-200/80 px-4 py-3 flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-lg bg-brand-600 text-white flex items-center justify-center font-bold text-[12.5px]">মি</div>
          <p className="flex-1 text-[15px] font-bold text-neutral-900">মিহা নিউজ ড্যাশবোর্ড</p>
          <InboxButton placement="sheet" />
          <NotificationBell placement="sheet" />
        </header>
        <header className={`hidden lg:flex relative z-30 justify-end w-full mx-auto pt-4 ${wide ? 'max-w-[1920px] px-5' : 'max-w-[1400px] px-8'}`}>
          <div className="flex items-center gap-0.5 rounded-full bg-white shadow-sm ring-1 ring-neutral-200/80 px-0.5">
            <InboxButton placement="dropdown" />
            <NotificationBell placement="dropdown" />
          </div>
        </header>

        <main className={`flex-1 p-4 sm:p-6 lg:pt-2 pb-[calc(76px+env(safe-area-inset-bottom))] lg:pb-8 w-full mx-auto ${wide ? 'lg:px-5 max-w-[1920px]' : 'lg:p-8 max-w-[1400px]'}`}>
          <Outlet />
        </main>
      </div>

      {/* Mobile bottom tab bar */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-white border-t border-neutral-200/80 pb-[env(safe-area-inset-bottom)]">
        <div className="flex">
          {MOBILE_PRIMARY.map(({ to, label, icon: Icon, count }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/app'}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `flex-1 flex flex-col items-center gap-0.5 py-2.5 text-[11px] font-medium ${
                  isActive ? 'text-brand-600' : 'text-neutral-400'
                }`
              }
            >
              <span className="relative">
                <Icon className="w-[21px] h-[21px]" />
                {count && <CountBadge n={counts?.[count]} className="absolute -top-1.5 left-3.5" />}
              </span>
              {label}
            </NavLink>
          ))}
          <button
            onClick={() => setMobileOpen((v) => !v)}
            className={`flex-1 flex flex-col items-center gap-0.5 py-2.5 text-[11px] font-medium ${
              mobileOpen || isOverflowActive ? 'text-brand-600' : 'text-neutral-400'
            }`}
          >
            <span className="relative">
              {mobileOpen ? <IconX className="w-[21px] h-[21px]" /> : <IconDotsVertical className="w-[21px] h-[21px]" />}
              {!mobileOpen && overflowCount > 0 && <span className="absolute -top-0.5 -right-1 w-2 h-2 rounded-full bg-brand-600" />}
            </span>
            আরও
          </button>
        </div>
      </nav>
    </div>
  )
}
