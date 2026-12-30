import { Suspense, lazy } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './lib/AuthContext'
import { Spinner } from './components/ui'
import { IconAlertTriangle, IconRefresh } from './components/Icon'
import Login from './pages/Login'
import DashboardShell from './layouts/DashboardShell'
import Overview from './pages/Overview'
import PostEditor from './pages/PostEditor'
import Queue from './pages/Queue'
import ReaderDrafts from './pages/ReaderDrafts'
import BrokenLinks from './pages/BrokenLinks'
import Posts from './pages/Posts'
import Correspondents from './pages/Correspondents'
import Applications from './pages/Applications'
import AdClients from './pages/AdClients'
import Finance from './pages/Finance'
import Investigations from './pages/Investigations'
import Suspensions from './pages/Suspensions'
import Users from './pages/Users'
import Settings from './pages/Settings'
import Prompts from './pages/Prompts'
import PromptLibrary from './pages/PromptLibrary'
import Videos from './pages/Videos'
import VideoEditor from './pages/VideoEditor'
import Quotes from './pages/Quotes'
import Live from './pages/Live'
import LiveConsole from './pages/LiveConsole'
import Deshchitro from './pages/Deshchitro'
import ProfileDesk from './pages/ProfileDesk'
import ProfileDeskEntity from './pages/ProfileDeskEntity'
import Insights from './pages/Insights'
import Inbox from './pages/Inbox'

// Round 21 — the video editor pulls in the encoder (mediabunny): its own chunk.
const VideoStudio = lazy(() => import('./pages/VideoStudio'))
// r66 (Hafiz) — ভিডিও স্টুডিও: full page, its own tab, projects in a folder on the user's computer
const Studio3 = lazy(() => import('./pages/Studio3'))
const QuotePolls = lazy(() => import('./pages/QuotePolls'))
const QuoteWeekly = lazy(() => import('./pages/QuoteWeekly'))
// r77 — সোশ্যাল: queue, শুভ সকাল, connected pages
const Social = lazy(() => import('./pages/Social'))
const CarouselStudio = lazy(() => import('./pages/CarouselStudio'))
// r52 (Hafiz): build a video from pictures, newspaper cuttings and footage under a voice
const CreateVideo = lazy(() => import('./pages/CreateVideo'))
// Round 24 — ফটোকার্ড স্টুডিও (its renderer loads only when it opens).
const PhotocardStudio = lazy(() => import('./pages/PhotocardStudio'))
// r43 — স্টেশনারি (designs + PDF writer in its own chunk).
const Stationery = lazy(() => import('./pages/Stationery'))
const DesignStudio = lazy(() => import('./pages/DesignStudio'))
const IdCards = lazy(() => import('./pages/IdCards'))
// r44 — মাঠ ডেস্ক: paid jobs, field safety, coverage
const FieldDesk = lazy(() => import('./pages/FieldDesk'))
// r46 — টিপস: গোপন তথ্য from the website's tipline
const Tips = lazy(() => import('./pages/Tips'))
// r54 (site r56) — সাক্ষাৎকার
const Interviews = lazy(() => import('./pages/Interviews'))
const InterviewEdit = lazy(() => import('./pages/InterviewEdit'))
const InterviewSession = lazy(() => import('./pages/InterviewSession'))
// r47 — বিজ্ঞাপন ব্যবস্থাপনা: the website's ad slots managed here
const AdsManager = lazy(() => import('./pages/AdsManager'))
// r47 — নিউজ এলার্ট: visitor web-push settings
const Alerts = lazy(() => import('./pages/Alerts'))
const Storage = lazy(() => import('./pages/Storage'))
// r47 — শিক্ষা/ক্যাম্পাস: the campus run from here
const Campus = lazy(() => import('./pages/Campus'))

function RequireAuth({ children }: { children: React.ReactNode }) {
  const { profile, loading } = useAuth()
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Spinner />
      </div>
    )
  }
  if (!profile) return <Navigate to="/login" replace />
  return <>{children}</>
}

function RequirePublisher({ children }: { children: React.ReactNode }) {
  const { isPublisher } = useAuth()
  if (!isPublisher) return <Navigate to="/app" replace />
  return <>{children}</>
}

// Round 9 follow-up 3: shown when the server couldn't be reached while
// resuming the session on app open. Previously that case fell through to the
// landing/login page, which looked exactly like being logged out even though
// the session itself was fine.
function ConnectionErrorScreen({ onRetry }: { onRetry: () => void }) {
  const offline = typeof navigator !== 'undefined' && navigator.onLine === false
  return (
    <div className="min-h-screen flex-1 flex flex-col items-center justify-center gap-3 px-6 text-center">
      <div className="w-12 h-12 rounded-full bg-red-50 text-red-500 flex items-center justify-center">
        <IconAlertTriangle className="w-6 h-6" />
      </div>
      <p className="text-[15px] font-semibold text-neutral-800">সার্ভারের সাথে সংযোগ করা যাচ্ছে না</p>
      <p className="text-[13px] leading-relaxed text-neutral-500 max-w-xs">
        {offline ? 'আপনার ডিভাইসে এখন ইন্টারনেট সংযোগ নেই।' : 'নেটওয়ার্ক দুর্বল, অথবা সার্ভার এই মুহূর্তে সাড়া দিচ্ছে না।'} আপনি
        লগ-আউট হননি — সংযোগ ফিরলে আবার চেষ্টা করুন।
      </p>
      <button
        onClick={onRetry}
        className="mt-1 flex items-center gap-1.5 px-4 py-2 rounded-xl bg-neutral-100 text-neutral-700 text-[13px] font-medium active:scale-[0.98]"
      >
        <IconRefresh className="w-4 h-4" />
        আবার চেষ্টা করুন
      </button>
    </div>
  )
}

export default function App() {
  const { connectionError, retryConnection } = useAuth()
  if (connectionError) return <ConnectionErrorScreen onRetry={retryConnection} />

  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route
        path="/studio"
        element={
          <RequireAuth>
            <Suspense fallback={<Spinner className="mt-10" />}>
              <Studio3 />
            </Suspense>
          </RequireAuth>
        }
      />

      <Route
        path="/app"
        element={
          <RequireAuth>
            <DashboardShell />
          </RequireAuth>
        }
      >
        <Route index element={<Overview />} />
        <Route path="insights" element={<Insights />} />
        <Route path="inbox" element={<Inbox />} />
        <Route path="write" element={<PostEditor />} />
        <Route path="write/:id" element={<PostEditor />} />
        <Route path="queue" element={<Queue />} />
        <Route path="reader-drafts" element={<ReaderDrafts />} />
        <Route path="broken-links" element={<BrokenLinks />} />
        <Route path="posts" element={<Posts />} />
        <Route path="videos" element={<Videos />} />
        <Route path="videos/new" element={<VideoEditor />} />
        <Route
          path="videos/create"
          element={
            <Suspense fallback={<Spinner className="mt-10" />}>
              <CreateVideo />
            </Suspense>
          }
        />
        <Route path="videos/:id" element={<VideoEditor />} />
        <Route
          path="videos/:id/edit-video"
          element={
            <Suspense fallback={<Spinner className="mt-10" />}>
              <VideoStudio />
            </Suspense>
          }
        />
        <Route path="quotes" element={<Quotes />} />
        <Route
          path="quotes/polls"
          element={
            <Suspense fallback={<Spinner className="mt-10" />}>
              <QuotePolls />
            </Suspense>
          }
        />
        <Route
          path="quotes/weekly"
          element={
            <Suspense fallback={<Spinner className="mt-10" />}>
              <QuoteWeekly />
            </Suspense>
          }
        />
        <Route
          path="carousel"
          element={
            <Suspense fallback={<Spinner className="mt-10" />}>
              <CarouselStudio />
            </Suspense>
          }
        />
        <Route
          path="social"
          element={
            <Suspense fallback={<Spinner className="mt-10" />}>
              <Social />
            </Suspense>
          }
        />
        <Route path="live" element={<Live />} />
        <Route path="live/:id" element={<LiveConsole />} />
        <Route path="deshchitro" element={<Deshchitro />} />
        <Route path="profile-desk" element={<ProfileDesk />} />
        <Route path="profile-desk/:id" element={<ProfileDeskEntity />} />
        <Route
          path="photocard"
          element={
            <Suspense fallback={<Spinner className="mt-10" />}>
              <PhotocardStudio />
            </Suspense>
          }
        />
        <Route
          path="design"
          element={
            <Suspense fallback={<Spinner className="mt-10" />}>
              <DesignStudio />
            </Suspense>
          }
        />
        <Route
          path="stationery"
          element={
            <Suspense fallback={<Spinner className="mt-10" />}>
              <Stationery />
            </Suspense>
          }
        />
        <Route
          path="field"
          element={
            <Suspense fallback={<Spinner className="mt-10" />}>
              <FieldDesk />
            </Suspense>
          }
        />
        <Route
          path="interviews"
          element={
            <Suspense fallback={<Spinner className="mt-10" />}>
              <Interviews />
            </Suspense>
          }
        />
        <Route
          path="interviews/new"
          element={
            <Suspense fallback={<Spinner className="mt-10" />}>
              <InterviewEdit />
            </Suspense>
          }
        />
        <Route
          path="interviews/session/:id"
          element={
            <Suspense fallback={<Spinner className="mt-10" />}>
              <InterviewSession />
            </Suspense>
          }
        />
        <Route
          path="interviews/:id"
          element={
            <Suspense fallback={<Spinner className="mt-10" />}>
              <InterviewEdit />
            </Suspense>
          }
        />
        <Route
          path="tips"
          element={
            <Suspense fallback={<Spinner className="mt-10" />}>
              <Tips />
            </Suspense>
          }
        />
        <Route
          path="id-cards"
          element={
            <Suspense fallback={<Spinner className="mt-10" />}>
              <IdCards />
            </Suspense>
          }
        />
        <Route path="correspondents" element={<Correspondents />} />
        <Route path="applications" element={<Applications />} />
        <Route path="ad-clients" element={<AdClients />} />
        <Route
          path="ads"
          element={
            <Suspense fallback={<Spinner className="mt-16 mx-auto" />}>
              <AdsManager />
            </Suspense>
          }
        />
        <Route
          path="campus"
          element={
            <Suspense fallback={<Spinner className="mt-10" />}>
              <Campus />
            </Suspense>
          }
        />
        <Route
          path="alerts"
          element={
            <Suspense fallback={<Spinner className="mt-10" />}>
              <Alerts />
            </Suspense>
          }
        />
        <Route
          path="storage"
          element={
            <Suspense fallback={<Spinner className="mt-10" />}>
              <Storage />
            </Suspense>
          }
        />
        <Route path="finance" element={<Finance />} />
        <Route path="investigations" element={<Investigations />} />
        <Route path="suspensions" element={<Suspensions />} />
        <Route
          path="users"
          element={
            <RequirePublisher>
              <Users />
            </RequirePublisher>
          }
        />
        <Route path="settings" element={<Settings />} />
        <Route path="prompts" element={<Prompts />} />
        <Route path="prompt-library" element={<PromptLibrary />} />
      </Route>

      <Route path="/" element={<Navigate to="/app" replace />} />
      <Route path="*" element={<Navigate to="/app" replace />} />
    </Routes>
  )
}
