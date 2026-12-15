import { compressImageForUpload, uploadTimeoutFor, AVATAR_SHRINK } from './imageCompress'
import { trackRequest, trackUpload } from './netActivity'

/**
 * API client for the newsroom-os plugin's REST API (nros/v1).
 *
 * Auth model: a short-lived (15 min) access token kept in memory (never
 * localStorage, to limit XSS blast radius) plus a rotating refresh token
 * that lives in an httpOnly cookie set by the backend. The cookie's *name*
 * is this app's own (nros_refresh_correspondent, chosen server-side from the
 * Origin header) and each login is its own server-side session, so neither
 * another app nor another device of the same account can disturb it.
 *
 * Every request automatically retries once after a silent refresh if the
 * access token has expired (401 nros_no_token / nros_* token errors).
 *
 * Round 8: on top of that reactive retry, setAccessToken() now also
 * schedules a *proactive* refresh a couple of minutes before the access
 * token's own 15-minute lifetime runs out — so an open tab renews its
 * session quietly in the background and (combined with each page's own
 * auto-refresh polling) a correspondent who leaves the dashboard open
 * never actually hits an expired-token request in the first place. If a
 * refresh — proactive or reactive — ever comes back definitively rejected
 * (refresh token itself invalid/expired, not just a network blip),
 * setSessionExpiredHandler()'s callback runs so the app can drop back to a
 * clean login screen instead of leaving stale, increasingly-failing state
 * on screen.
 *
 * Tabs of the same browser share one refresh cookie, so their refreshes
 * can race. Since round 9 follow-up 3 the backend absorbs that by design
 * (a session rotates at most once a minute and still accepts the previous
 * id without rotating again — verified with a multi-worker test harness);
 * PROACTIVE_REFRESH_JITTER_MS remains as a cheap extra spreading of tabs'
 * background refreshes. Network problems never log anyone out any more —
 * see "network resilience" below.
 */

// Set at build time via .env (VITE_API_BASE). Falls back to the production
// API origin so a plain `npm run build` still points at the real site.
export const API_BASE = import.meta.env.VITE_API_BASE || 'https://meeha.news/wp-json/nros/v1'

// Mirrors the backend's NROS_Auth::ACCESS_TTL (900s) — refreshing ~2
// minutes ahead of that leaves comfortable margin for clock drift/slow
// requests while still renewing well before expiry.
const PROACTIVE_REFRESH_MS = 13 * 60 * 1000
// Up to an extra minute of random jitter on top of PROACTIVE_REFRESH_MS, so
// several tabs opened together don't all fire their proactive refresh in
// the same instant (see the docblock above). Still comfortably inside the
// 15-minute access-token lifetime.
const PROACTIVE_REFRESH_JITTER_MS = 60 * 1000

let accessToken: string | null = null
// When the current access token was received — lets a long video upload
// start with a freshly renewed token (see MediaApi.uploadVideo).
let accessTokenSetAt = 0
let refreshPromise: Promise<RefreshOutcome> | null = null
let refreshTimer: ReturnType<typeof setTimeout> | null = null
let sessionExpiredHandler: (() => void) | null = null

// ---- Round 9 follow-up 3: network resilience ----
//
// Before this, every failure looked the same: a one-second mobile-data
// dropout during /auth/refresh was treated exactly like a genuinely rejected
// session (→ logged out), any failed request showed the same generic "ডাটা
// লোড করতে সমস্যা হয়েছে", a hung request could spin forever, and a non-JSON
// reply (a PHP warning, a host error page) crashed JSON.parse with no clue
// left behind. Now:
//   - a refresh has three outcomes: 'ok', 'rejected' (the server answered 401
//     — the session really is gone → log out) and 'unavailable' (network /
//     timeout / 5xx / garbled reply → keep the session, report a connection
//     problem, try again later). Only 'rejected' ever logs anyone out.
//   - every request has a timeout; GETs retry automatically (twice, with
//     backoff) on network errors, timeouts and 502/503/504.
//   - every failure becomes an ApiError with a `kind`, the endpoint `path`,
//     the HTTP status and (for a non-JSON reply) a short snippet, which
//     describeError() turns into a specific message plus a one-line technical
//     detail the error screen shows — so a screenshot identifies the cause.
export type RefreshOutcome = 'ok' | 'rejected' | 'unavailable'

const REQUEST_TIMEOUT_MS = 20_000
const UPLOAD_TIMEOUT_MS = 120_000
const RETRY_DELAYS_MS = [700, 2000]
const PROACTIVE_RETRY_MS = 30_000
const RETRYABLE_STATUSES = new Set([502, 503, 504])

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

export function setSessionExpiredHandler(fn: (() => void) | null) {
  sessionExpiredHandler = fn
}

function scheduleProactiveRefresh(delayMs: number) {
  if (refreshTimer) clearTimeout(refreshTimer)
  refreshTimer = setTimeout(() => {
    refreshTimer = null
    refreshOnce().then((outcome) => {
      if (outcome === 'rejected') {
        sessionExpiredHandler?.()
      } else if (outcome === 'unavailable' && accessToken) {
        // Couldn't reach the server right now (phone asleep, tunnel, weak
        // signal) — that says nothing about the session itself, so keep it
        // and simply try again shortly.
        scheduleProactiveRefresh(PROACTIVE_RETRY_MS)
      }
      // 'ok': doRefresh → setAccessToken already scheduled the next one.
    })
  }, delayMs)
}

export function setAccessToken(token: string | null) {
  accessToken = token
  accessTokenSetAt = token ? Date.now() : 0

  if (refreshTimer) {
    clearTimeout(refreshTimer)
    refreshTimer = null
  }

  if (token) {
    scheduleProactiveRefresh(PROACTIVE_REFRESH_MS + Math.random() * PROACTIVE_REFRESH_JITTER_MS)
  }
}

export function getAccessToken() {
  return accessToken
}

export type ApiErrorKind = 'offline' | 'network' | 'timeout' | 'session' | 'server' | 'client'

export class ApiError extends Error {
  status: number
  code?: string
  kind: ApiErrorKind
  path?: string
  snippet?: string
  // The WP_Error `data` object of an error reply (e.g. OTP: restart, attempts_left, resend_after).
  data?: Record<string, unknown>
  constructor(message: string, status: number, code?: string, kind?: ApiErrorKind, path?: string, snippet?: string) {
    super(message)
    this.status = status
    this.code = code
    this.kind = kind ?? (status === 0 ? 'network' : status >= 500 ? 'server' : 'client')
    this.path = path
    this.snippet = snippet
  }
}

class RequestTimeout extends Error {}

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs: number) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  const end = trackRequest(url.startsWith(API_BASE) ? url.slice(API_BASE.length) : url, (init.method || 'GET').toUpperCase(), init.body)
  try {
    return await fetch(url, { ...init, signal: controller.signal })
  } catch (err) {
    if (controller.signal.aborted) throw new RequestTimeout('timeout')
    throw err
  } finally {
    clearTimeout(timer)
    end()
  }
}

function connectionError(err: unknown, path: string) {
  if (err instanceof ApiError) return err
  if (err instanceof RequestTimeout) {
    return new ApiError('সার্ভার সময়মতো সাড়া দেয়নি।', 0, 'nros_timeout', 'timeout', path)
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return new ApiError('ইন্টারনেট সংযোগ নেই।', 0, 'nros_offline', 'offline', path)
  }
  return new ApiError('সার্ভারের সাথে সংযোগ করা যায়নি।', 0, 'nros_network', 'network', path)
}

// Strips markup from an unexpected (non-JSON) reply so the first words of a
// PHP warning or a host's error page fit on one line of the error screen.
function snippetOf(text: string) {
  return text
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/ ([:;,.!?])/g, '$1')
    .trim()
    .slice(0, 90)
}

async function doRefreshAttempt(): Promise<RefreshOutcome> {
  let res: Response
  try {
    res = await fetchWithTimeout(`${API_BASE}/auth/refresh`, { method: 'POST', credentials: 'include' }, REQUEST_TIMEOUT_MS)
  } catch {
    return 'unavailable'
  }
  if (res.status === 401) return 'rejected'
  if (!res.ok) return 'unavailable'
  try {
    const data = await res.json()
    if (!data || typeof data.access_token !== 'string') return 'unavailable'
    setAccessToken(data.access_token)
    return 'ok'
  } catch {
    return 'unavailable'
  }
}

// Retrying a refresh is safe: since round 9 follow-up 3 the backend accepts
// the previous refresh-token id without rotating again, so resending the
// same cookie after a lost response can't strand the session.
async function doRefresh(): Promise<RefreshOutcome> {
  let outcome = await doRefreshAttempt()
  for (const delay of RETRY_DELAYS_MS) {
    if (outcome !== 'unavailable') break
    await sleep(delay)
    outcome = await doRefreshAttempt()
  }
  return outcome
}

async function refreshOnce(): Promise<RefreshOutcome> {
  if (!refreshPromise) {
    refreshPromise = doRefresh().finally(() => {
      refreshPromise = null
    })
  }
  return refreshPromise
}

interface RequestOpts {
  method?: string
  body?: Record<string, unknown> | FormData
  auth?: boolean // defaults true
  retry?: boolean // allow automatic retries for a non-GET that is safe to repeat (e.g. logout)
  timeoutMs?: number // overrides the default timeout (a slow server-side step)
}

async function request<T>(path: string, opts: RequestOpts = {}): Promise<T> {
  const { method = 'GET', body, auth = true, retry = false } = opts

  const headers: Record<string, string> = {
    // Belt-and-suspenders against any caching layer (hosting-level page
    // cache, a misconfigured CDN, etc.) ever serving a stale GET response
    // — the backend also sends matching no-store response headers on every
    // nros/v1 route (see class-nros-core.php).
    'Cache-Control': 'no-cache',
  }
  let payload: BodyInit | undefined

  if (body instanceof FormData) {
    payload = body
  } else if (body) {
    headers['Content-Type'] = 'application/json'
    payload = JSON.stringify(body)
  }

  if (auth && accessToken) {
    headers['Authorization'] = `Bearer ${accessToken}`
  }

  // Only reads are retried automatically — repeating a POST/PATCH/DELETE
  // whose reply was lost could apply it twice.
  const idempotent = method === 'GET' || retry
  const timeoutMs = opts.timeoutMs ?? (body instanceof FormData ? UPLOAD_TIMEOUT_MS : REQUEST_TIMEOUT_MS)
  const attempts = idempotent ? RETRY_DELAYS_MS.length + 1 : 1

  const doFetch = async (): Promise<Response> => {
    let lastErr: unknown
    for (let i = 0; i < attempts; i++) {
      if (i > 0) await sleep(RETRY_DELAYS_MS[i - 1])
      try {
        const res = await fetchWithTimeout(
          `${API_BASE}${path}`,
          { method, headers, body: payload, credentials: 'include' },
          timeoutMs,
        )
        if (RETRYABLE_STATUSES.has(res.status) && i < attempts - 1) continue
        return res
      } catch (err) {
        lastErr = err
      }
    }
    throw connectionError(lastErr, path)
  }

  let res = await doFetch()

  if (res.status === 401 && auth) {
    await renewAfterUnauthorized(path)
    headers['Authorization'] = `Bearer ${accessToken}`
    res = await doFetch()
  }

  let text: string
  try {
    text = await res.text()
  } catch (err) {
    throw connectionError(err, path)
  }

  return parseApiResponse<T>(res.status, text, path)
}

/**
 * Shared by request() and the XHR-based video upload: a request came back
 * 401, so silently renew the access token. Resolves when a fresh token is in
 * place (the caller then repeats its request once); otherwise throws the
 * right ApiError — a definitively rejected refresh logs the user out, an
 * unreachable server does NOT.
 */
async function renewAfterUnauthorized(path: string): Promise<void> {
  const outcome = await refreshOnce()
  if (outcome === 'ok') return
  if (outcome === 'rejected') {
    // The session is really gone (logged out elsewhere, expired, evicted)
    // — drop back to a clean login screen instead of failing forever.
    sessionExpiredHandler?.()
    throw new ApiError('সেশন শেষ হয়ে গেছে, আবার লগইন করুন।', 401, 'nros_session_expired', 'session', path)
  }
  // Couldn't reach the server to renew — NOT a logout.
  throw new ApiError('সার্ভারের সাথে সংযোগ করা যায়নি।', 0, 'nros_refresh_unavailable', 'network', path)
}

/** Turns a raw reply (status + body text) into data or a descriptive ApiError. */
function parseApiResponse<T>(status: number, text: string, path: string): T {
  const ok = status >= 200 && status < 300
  let data: { message?: string; code?: string } & Record<string, unknown> = {}
  if (text) {
    try {
      data = JSON.parse(text)
    } catch {
      throw new ApiError(
        ok ? 'সার্ভার থেকে অপ্রত্যাশিত উত্তর এসেছে।' : `সার্ভারে সমস্যা হয়েছে (HTTP ${status})।`,
        status,
        'nros_bad_response',
        'server',
        path,
        snippetOf(text),
      )
    }
  }

  if (!ok) {
    const fallback = status >= 500 ? `সার্ভারে সমস্যা হয়েছে (HTTP ${status})।` : 'একটি সমস্যা হয়েছে।'
    const e = new ApiError(data.message || fallback, status, data.code, status >= 500 ? 'server' : 'client', path)
    if (data.data && typeof data.data === 'object') e.data = data.data as Record<string, unknown>
    throw e
  }

  return data as T
}

/**
 * Turns any thrown value into what an error screen should say: a plain
 * Bengali `message`, plus a short technical `detail` (endpoint · status ·
 * code · snippet) shown in small print — enough for one screenshot to say
 * whether it was the phone's connection, the server, or the session.
 */
/** r36 — the chat module (src/chat) calls the API through this. */
export function apiRequest<T>(path: string, opts: RequestOpts = {}) {
  return request<T>(path, opts)
}

export function describeError(err: unknown): { message: string; detail: string } {
  if (err instanceof ApiError) {
    const kindLabel: Record<ApiErrorKind, string> = {
      offline: 'অফলাইন',
      network: 'নেটওয়ার্ক',
      timeout: 'টাইমআউট',
      session: 'সেশন',
      server: 'সার্ভার',
      client: 'রিকোয়েস্ট',
    }
    const messages: Partial<Record<ApiErrorKind, string>> = {
      offline: 'আপনার ডিভাইসে এখন ইন্টারনেট সংযোগ নেই। সংযোগ চালু করে আবার চেষ্টা করুন।',
      network: 'সার্ভারের সাথে সংযোগ করা যায়নি — সম্ভবত নেটওয়ার্ক দুর্বল, অথবা সার্ভার এই মুহূর্তে সাড়া দিচ্ছে না।',
      timeout: 'সার্ভার সময়মতো সাড়া দেয়নি। একটু পরে আবার চেষ্টা করুন।',
      session: 'সেশন শেষ হয়ে গেছে, আবার লগইন করুন।',
    }
    const detail = [
      err.path ? err.path.split('?')[0] : '',
      err.status ? `HTTP ${err.status}` : kindLabel[err.kind],
      err.code ?? '',
      err.snippet ? `“${err.snippet}”` : '',
    ]
      .filter(Boolean)
      .join(' · ')
    return { message: messages[err.kind] ?? err.message, detail }
  }
  const raw = err instanceof Error ? err.message : String(err)
  return { message: 'অপ্রত্যাশিত একটি সমস্যা হয়েছে।', detail: raw.slice(0, 120) }
}

// ---- Types ----

export interface Profile {
  id: number
  name: string
  email: string
  phone: string
  title: string
  division: string
  district: string
  upazila: string
  avatar: string
  // The backend always returns these (publisher-app uses them to gate its
  // own UI) — this app previously ignored them entirely. Now used to make
  // sure the account authenticated via the shared .meeha.news cookie is
  // actually a correspondent (see AuthContext.tsx) before showing this
  // app's dashboard.
  role: string
  roles: string[]
}

export interface Submission {
  id: number
  title: string
  content: string
  excerpt: string
  // The theme's own "এ.আই সারাংশ" field (_meeha_summary postmeta), shown
  // on the live site as the "সারাংশ পড়ুন" popup — separate from 'excerpt'
  // (the article's subtitle/teaser). Round 8.
  ai_summary: string
  status: 'draft' | 'pending' | 'publish'
  category_id: number
  topic: string
  division: string
  district: string
  upazila: string
  // Round 12 (CONTRACT-R12 §A): tag names and the area as one object — the
  // flat division/district/upazila keys above stay for older plugin versions.
  tags?: string[]
  area?: { division: string; district: string; upazila: string }
  views: number
  featured_image: string | null
  featured_image_id: number | null
  featured_image_alt: string
  featured_image_caption: string
  // Set by a Publisher per-post, or auto-applied from this correspondent's
  // default per-post rate; null means this post has no configured payment,
  // in which case it must show NO income anywhere (not zero).
  payment: number | null
  // 'pending' = auto-applied from a default rate, awaiting the Publisher's
  // confirmation — shown, but NOT YET part of /me/earnings' available
  // balance. 'approved' = set directly or confirmed. null alongside a null
  // payment.
  payment_status: 'pending' | 'approved' | null
  // True only for a draft that was sent back from the editorial queue and
  // hasn't been meaningfully edited since — see `reject_reason` and the
  // backend's submit_for_review() guard (resubmitting without a real edit
  // is rejected with a 409).
  rejected: boolean
  reject_reason: string | null
  created_at: string
  updated_at: string
  permalink: string | null
}

export interface RevisionEntry {
  id: number
  author: string | null
  date: string
  title_diff: string
  excerpt_diff: string
  content_diff: string
}

export interface Category {
  id: number
  name: string
  slug: string
  // Round 18 (plugin 1.3.0+): the tree and popularity, used by the category
  // picker. Older plugins send neither — the picker then shows a flat list.
  parent?: number
  count?: number
  is_default?: boolean
}

export interface AnalyticsTotals {
  views: number
  reactions: number
  shares: number
  comments: number
}

export interface AnalyticsTrendPoint {
  stat_date: string
  views: string
  reactions: string
  shares: string
  comments: string
}

export interface LedgerEntry {
  id: number
  type: 'honorarium' | 'commission' | 'bonus' | 'adjustment' | 'post_payment' | 'view_bonus' | 'salary' | 'video_payment' | 'video'
  amount: string
  type_label?: string
  post_id?: number | null
  status: string
  note: string
  created_at: string
}

export type WithdrawStatus = 'pending' | 'processing' | 'paid' | 'rejected' | 'cancelled'

export interface WithdrawRequest {
  id: number
  amount: string
  method: string
  /** r62 (newsroom-os 1.41.0) */
  method_label?: string
  status: WithdrawStatus
  account_last4?: string
  account_name?: string
  user_note?: string
  trx_id?: string
  reject_reason?: string | null
  processed_at?: string | null
  paid_at?: string | null
  created_at: string
  updated_at: string
}

export interface PayoutMethod {
  method: string | null
  method_label?: string | null
  account_last4: string | null
  account_name?: string
  account_type?: string
  bank_name?: string
  bank_branch?: string
  configured: boolean
  /** id of the request still pending/processing, 0 if none */
  open_request?: number
}

export interface PayoutMethodInput {
  method: string
  account_number: string
  account_name: string
  account_type?: string
  bank_name?: string
  bank_branch?: string
}

// ---- Video news (round 10, see the shared CONTRACT §2) ----

export type VideoStatus = 'draft' | 'pending' | 'publish' | 'future'
export type VideoSource = 'upload' | 'youtube'
export type VideoOrientation = 'portrait' | 'landscape'

export interface Video {
  id: number
  /** r46 (newsroom-os 1.28.0): every footage clip, in order (only when more than one). */
  footage?: { id: number; url: string; name: string; hd_url?: string | null }[]
  hd_url?: string | null
  title: string
  excerpt: string
  slug: string
  status: VideoStatus
  link: string
  date: string // post_date 'YYYY-MM-DD HH:MM:SS' (site local time)
  modified: string
  author: { id: number; name: string; avatar: string }
  source: VideoSource
  video_url: string // uploaded file URL, or the YouTube URL as pasted
  video_attachment_id: number | null
  youtube_id: string | null
  orientation: VideoOrientation
  duration: number | null
  thumbnail: string | null // for YouTube without a custom thumbnail: i.ytimg.com hqdefault
  thumbnail_id: number | null
  category_id: number | null
  seo: { title: string; description: string; focus_keyword: string }
  stats: { views: number; likes: number; comments: number; shares: number }
  rejected: boolean
  reject_reason: string | null
  // Round 12 (CONTRACT-R12 §C): per-video payment, same semantics as an
  // article's — null = no payment configured (show nothing, not zero);
  // 'pending' = default rate auto-applied, awaiting the publisher.
  payment?: number | null
  payment_status?: 'pending' | 'approved' | null
}

export interface VideoInput {
  /** r46: all clips in order (the first is the main video). */
  footage_ids?: number[]
  title?: string
  excerpt?: string
  slug?: string
  source?: VideoSource
  video_attachment_id?: number
  video_url?: string
  thumbnail_id?: number | null
  category_id?: number | null
  orientation?: VideoOrientation
  duration?: number | null
  seo?: { title?: string; description?: string; focus_keyword?: string }
  status?: 'draft' | 'pending' // a correspondent may only use these two
}

export interface VideoUploadResult {
  id: number
  url: string
  mime: string
  size: number
}

export interface VideoLimits {
  max_bytes: number
  /** newsroom-os 1.13.0+: resumable uploads in pieces (limit not bound by PHP). */
  resumable?: { max_bytes: number; chunk_size: number; hd_max_bytes?: number; parallel?: number }
}

export interface UploadProgress {
  loaded: number
  total: number
  percent: number // 0–100, integer
  /** r35: what the upload is doing when it is not simply sending (connecting, retrying, saving) */
  status?: string
}

export interface AreasResponse {
  divisions: Array<{ name: string; districts: Array<{ name: string } | string> }>
  upazilas: Record<string, string[]>
  source: string
}

// ---- Auth ----

export interface LoginSuccess {
  access_token: string
  expires_in: number
  user: Profile
}

// Round 12 (CONTRACT-R12 §D): when the theme requires a one-time code for
// this account, /auth/login answers with this challenge instead of tokens.
export interface OtpChallenge {
  otp_required: true
  otp_token: string
  method: 'email' | 'sms'
  destination: string // masked, e.g. h***@gmail.com
  resend_after: number // seconds
  expires_in?: number
  message?: string
}

export const LOGIN_APP = 'correspondent'

export const AuthApi = {
  login: (identifier: string, password: string) =>
    request<LoginSuccess | OtpChallenge>('/auth/login', {
      method: 'POST',
      body: { identifier, password, app: LOGIN_APP },
      auth: false,
    }),
  loginOtp: (otp_token: string, code: string) =>
    request<LoginSuccess>('/auth/login/otp', {
      method: 'POST',
      body: { otp_token, code, app: LOGIN_APP },
      auth: false,
    }),
  resendOtp: (otp_token: string) =>
    request<{ ok: boolean; resend_after: number; otp_token?: string; destination?: string; method?: 'email' | 'sms' }>('/auth/login/otp/resend', {
      method: 'POST',
      body: { otp_token },
      auth: false,
    }),
  // Shares any refresh already in flight instead of starting a second one.
  refresh: () => refreshOnce(),
  // Waits for an in-flight refresh first (so it can't land after the logout
  // and set the cookie again), stops the background refresh timer, and is
  // retried on a network blip — logging out twice is harmless.
  logout: async () => {
    if (refreshPromise) await refreshPromise.catch(() => undefined)
    if (refreshTimer) {
      clearTimeout(refreshTimer)
      refreshTimer = null
    }
    return request<{ ok: true }>('/auth/logout', { method: 'POST', auth: false, retry: true })
  },
  me: () => request<Profile>('/me'),
}

// ---- Areas (public, pre-login) ----

// Normalizes the /areas response defensively: if the backend (or a future
// change to the theme's area-data functions) ever returns divisions as a
// keyed object instead of a plain array, calling .map()/.find() on it would
// throw and blank the whole screen (this happened once — a theme helper
// returned an associative array and the raw response was passed straight
// through). Coercing to a known-safe shape here means a backend regression
// degrades to "area dropdowns are empty" instead of crashing the app.
function normalizeAreas(raw: unknown): AreasResponse {
  const r = (raw ?? {}) as Record<string, unknown>

  const divisions = Array.isArray(r.divisions)
    ? r.divisions
        .filter((d): d is Record<string, unknown> => !!d && typeof d === 'object')
        .map((d) => ({
          name: typeof d.name === 'string' ? d.name : '',
          districts: Array.isArray(d.districts) ? d.districts.filter((x): x is string => typeof x === 'string') : [],
        }))
        .filter((d) => d.name !== '')
    : []

  const upazilas =
    r.upazilas && typeof r.upazilas === 'object' && !Array.isArray(r.upazilas)
      ? (r.upazilas as Record<string, string[]>)
      : {}

  return {
    divisions,
    upazilas,
    source: typeof r.source === 'string' ? r.source : 'unavailable',
  }
}

export const AreasApi = {
  get: async () => normalizeAreas(await request<unknown>('/areas', { auth: false })),
}

// ---- Applications (public KYC apply) ----

export interface WriterOptions {
  name: string
  groups: { id: string; label: string }[]
  genres: { id: string; label: string }[]
}

export const ApplicationsApi = {
  submit: (form: FormData) =>
    request<{ ok: true; application_id: number }>('/applications', {
      method: 'POST',
      body: form,
      auth: false,
    }),
  /** r47 — মিহা কলম: writer groups and genres for the apply form */
  writerOptions: () => request<WriterOptions>('/writers/options', { auth: false }),
}

// ---- Submissions ----

export const SubmissionsApi = {
  list: () => request<Submission[]>('/submissions'),
  get: (id: number) => request<Submission>(`/submissions/${id}`),
  create: (data: Partial<Submission>) =>
    request<Submission>('/submissions', { method: 'POST', body: data as Record<string, unknown> }),
  update: (id: number, data: Partial<Submission>) =>
    request<Submission>(`/submissions/${id}`, { method: 'PATCH', body: data as Record<string, unknown> }),
  submitForReview: (id: number) =>
    request<Submission>(`/submissions/${id}/submit`, { method: 'POST' }),
  requestEdit: (id: number, reason: string) =>
    request<{ ok: true; edit_request_id: number }>(`/submissions/${id}/edit-request`, {
      method: 'POST',
      body: { reason },
    }),
  setFeaturedImage: (id: number, attachmentId: number, extra?: { alt?: string; caption?: string }) =>
    request<Submission>(`/submissions/${id}/featured-image`, {
      method: 'POST',
      body: { attachment_id: attachmentId, ...extra },
    }),
  // Full edit-history timeline (every revision WordPress kept, diffed
  // against the one before it) — for the correspondent to see exactly
  // what an editor changed before publishing, for training.
  getRevisions: (id: number) => request<RevisionEntry[]>(`/submissions/${id}/revisions`),
}

// ---- Video news ----

export const VideosApi = {
  list: () => request<Video[]>('/videos'),
  get: (id: number) => request<Video>(`/videos/${id}`),
  create: (data: VideoInput) =>
    request<Video>('/videos', { method: 'POST', body: data as unknown as Record<string, unknown> }),
  // Refused with a 409 (Bengali message) once the video is published.
  update: (id: number, data: VideoInput) =>
    request<Video>(`/videos/${id}`, { method: 'PATCH', body: data as unknown as Record<string, unknown> }),
}

// ---- Categories ----

export const CategoriesApi = {
  list: () => request<Category[]>('/categories'),
}

// ---- Prompts (round 9) ----
// Publisher manages these in publisher-app's "প্রোম্পট" menu, each one
// independently role-visible. A correspondent only ever sees prompts whose
// visible_roles includes 'correspondent' — the backend (GET /prompts)
// enforces that filtering, not this client.

export type PromptType = 'news' | 'library'
export type PromptFieldType = 'text' | 'textarea' | 'select'

export interface PromptField {
  key: string
  label: string
  field_type: PromptFieldType
  options?: string[]
}

export interface Prompt {
  id: number
  type: PromptType
  label: string
  body: string
  visible_roles: string[]
  fields: PromptField[]
  sort_order: number
}

export const PromptsApi = {
  list: (type?: PromptType) => request<Prompt[]>(`/prompts${type ? `?type=${type}` : ''}`),
}

// ---- Media ----

export const MediaApi = {
  // Round 18: photos are shrunk on the phone first, then sent with real
  // progress, a timeout scaled to the file size and one automatic retry —
  // see uploadImageFile() below.
  upload: (file: File, extra?: { alt?: string; caption?: string }, onProgress?: (p: UploadProgress) => void) =>
    uploadImageFile(file, extra, onProgress),
  updateMeta: (id: number, data: { alt?: string; caption?: string }) =>
    request<{ id: number; alt: string; caption: string }>(`/media/${id}`, { method: 'PATCH', body: data as Record<string, unknown> }),
  // The real maximum a video upload may be: min(plugin cap, wp_max_upload_size()).
  videoLimits: () => request<VideoLimits>('/media/video-limits'),
  /**
   * Uploads a video (multipart field `nros_video`) with real upload progress
   * and cancellation — see uploadVideoFile() below.
   */
  uploadVideo: (file: File, onProgress?: (p: UploadProgress) => void, opts: { signal?: AbortSignal; hdFor?: number; original?: boolean } = {}) =>
    uploadVideoFile(file, onProgress, opts.signal, opts.hdFor, opts.original),
  /**
   * r39 (site r58): tells the desk where an HD original stands on this phone
   * (waiting, waiting for Wi-Fi, removed, failed), so the publisher sees it
   * even before the first byte arrives. Best effort: never throws.
   */
  hdStatus: async (forId: number, state: 'phone' | 'wifi' | 'cancelled' | 'failed', size: number, note?: string) => {
    try {
      await request<{ ok: boolean }>('/media/hd-status', { method: 'POST', body: { for: forId, state, size, ...(note ? { note: note.slice(0, 120) } : {}) } })
    } catch {
      // older plugin or no line: the server still learns it from the upload itself
    }
  },
  /**
   * r33: a short upload-speed check (≈384 KB to the server, thrown away
   * there). Bytes a second, or null when it could not be measured.
   */
  speedTest: async (signal?: AbortSignal): Promise<number | null> => {
    const size = 512 * 1024
    const bytes = new Uint8Array(size)
    // random bytes, so nothing on the way can squeeze them smaller
    for (let i = 0; i < size; i += 65536) crypto.getRandomValues(bytes.subarray(i, Math.min(size, i + 65536)))
    // r46: every request also waits for the server to start up (often about
    // a second). A tiny request first measures that wait, so it is not
    // counted as a slow line (the old test made fast lines look slow).
    let base = 0
    try {
      const t = performance.now()
      await sendPiece('/media/speedtest', new Blob([bytes.subarray(0, 4096)], { type: 'application/octet-stream' }), () => {}, signal)
      base = performance.now() - t
    } catch {
      base = 0
    }
    const t0 = performance.now()
    try {
      await sendPiece('/media/speedtest', new Blob([bytes], { type: 'application/octet-stream' }), () => {}, signal)
    } catch {
      return null
    }
    const ms = Math.max(50, performance.now() - t0 - base * 0.9)
    return Math.round(size / (ms / 1000))
  },
}

// ---- Video upload (XMLHttpRequest, for real progress) ----
//
// fetch() can't report upload progress, and a phone uploading a 100 MB clip
// over mobile data needs to see that something is happening — so this one
// endpoint goes through XMLHttpRequest. It deliberately shares request()'s
// auth plumbing: the same in-memory access token, the same 401 → silent
// refresh → one retry (renewAfterUnauthorized), and the same reply parsing
// and Bengali errors (parseApiResponse).

const VIDEO_UPLOAD_TIMEOUT_MS = 15 * 60 * 1000
// WordPress only checks the token once the WHOLE body has arrived, so a
// long upload that starts with an old token could finish just after it
// expired (and then have to go up a second time). Renewing first when the
// token is older than this gives the upload a full 15-minute token window.
const FRESH_TOKEN_FOR_UPLOAD_MS = 2 * 60 * 1000
export const ALLOWED_VIDEO_TYPES = ['video/mp4', 'video/webm', 'video/quicktime']
const ALLOWED_VIDEO_EXT = /\.(mp4|m4v|webm|mov)$/i

const BN_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯']
const bnDigits = (s: string | number) => String(s).replace(/[0-9]/g, (d) => BN_DIGITS[Number(d)])

/** Bytes → "২৪.৫ এমবি" / "৮৫০ কেবি" (whole numbers lose the ".0"). */
export function formatBytes(bytes: number) {
  if (bytes < 1024 * 1024) return `${bnDigits(Math.max(0, Math.round(bytes / 1024)))} কেবি`
  const mb = bytes / (1024 * 1024)
  const rounded = mb >= 100 ? Math.round(mb) : Math.round(mb * 10) / 10
  return `${bnDigits(rounded)} এমবি`
}

export function isAllowedVideoFile(file: File) {
  return file.type ? ALLOWED_VIDEO_TYPES.includes(file.type) : ALLOWED_VIDEO_EXT.test(file.name)
}

export function videoTooLargeMessage(size: number, maxBytes: number) {
  return `ভিডিওটি অনেক বড় (${formatBytes(size)}) — সর্বোচ্চ ${formatBytes(maxBytes)} পর্যন্ত আপলোড করা যাবে। ভিডিওটি ছোট/কম্প্রেস করে আবার চেষ্টা করুন।`
}

export function isUploadCancelled(err: unknown) {
  return err instanceof ApiError && err.code === 'nros_upload_cancelled'
}

function cancelledError(path: string) {
  return new ApiError('আপলোড বাতিল করা হয়েছে।', 0, 'nros_upload_cancelled', 'client', path)
}

function xhrPost(
  path: string,
  form: FormData | Blob,
  onProgress: ((p: UploadProgress) => void) | undefined,
  signal: AbortSignal | undefined,
  timeoutMs: number = VIDEO_UPLOAD_TIMEOUT_MS,
  /** r35: give up on this request when its upload makes no progress for this long (only once progress was seen) */
  stallMs = 0,
): Promise<{ status: number; text: string }> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(cancelledError(path))
      return
    }
    const xhr = new XMLHttpRequest()
    let stalled = false
    let watch: ReturnType<typeof setTimeout> | undefined
    const arm = () => {
      if (!stallMs) return
      clearTimeout(watch)
      watch = setTimeout(() => {
        stalled = true
        xhr.abort()
      }, stallMs)
    }
    const onAbortSignal = () => xhr.abort()
    const endUpload = trackUpload()
    const done = () => {
      clearTimeout(watch)
      endUpload()
      signal?.removeEventListener('abort', onAbortSignal)
    }

    xhr.open('POST', `${API_BASE}${path}`)
    xhr.withCredentials = true
    xhr.timeout = timeoutMs
    xhr.setRequestHeader('Cache-Control', 'no-cache')
    if (accessToken) xhr.setRequestHeader('Authorization', `Bearer ${accessToken}`)
    if (form instanceof Blob) xhr.setRequestHeader('Content-Type', 'application/octet-stream')

    xhr.upload.onprogress = (e) => {
      arm()
      if (!onProgress || !e.lengthComputable || e.total <= 0) return
      onProgress({ loaded: e.loaded, total: e.total, percent: Math.min(100, Math.floor((e.loaded / e.total) * 100)) })
    }
    xhr.onload = () => {
      done()
      resolve({ status: xhr.status, text: xhr.responseText })
    }
    xhr.onerror = () => {
      done()
      reject(connectionError(new Error('xhr network error'), path))
    }
    xhr.ontimeout = () => {
      done()
      reject(connectionError(new RequestTimeout('timeout'), path))
    }
    xhr.onabort = () => {
      done()
      reject(stalled ? connectionError(new RequestTimeout('stalled'), path) : cancelledError(path))
    }
    signal?.addEventListener('abort', onAbortSignal)
    xhr.upload.onloadend = () => clearTimeout(watch) // the server is now working on the reply
    xhr.send(form)
    arm()
  })
}

async function uploadVideoFile(
  file: File,
  onProgress?: (p: UploadProgress) => void,
  signal?: AbortSignal,
  hdFor?: number,
  /** 1.28.2 — the untouched original of a clip the phone could not shrink: the server then allows the HD cap. */
  original?: boolean,
): Promise<VideoUploadResult> {
  const path = '/media/video'
  if (!isAllowedVideoFile(file)) {
    throw new ApiError('শুধু MP4, WebM বা MOV ফরম্যাটের ভিডিও আপলোড করা যাবে।', 0, 'nros_bad_video_type', 'client', path)
  }

  // Ask the server for its real limit first — never waste the user's data
  // on a file that would be refused only after it has fully gone up. (This
  // request also goes through request()'s own 401 handling.)
  const limits = await MediaApi.videoLimits()
  // r46: a full-quality original (sent after its quick copy) may be up to 1 GB
  const max_bytes =
    hdFor || (original && limits.resumable)
      ? Math.max(limits.resumable?.hd_max_bytes || 0, limits.resumable?.max_bytes || 0)
      : limits.resumable?.max_bytes || limits.max_bytes
  if (max_bytes > 0 && file.size > max_bytes) {
    throw new ApiError(videoTooLargeMessage(file.size, max_bytes), 413, 'nros_video_too_large', 'client', path)
  }
  // round 27: in pieces — a weak connection resumes instead of starting over
  if (limits.resumable) return uploadVideoInPieces(file, limits.resumable.chunk_size, onProgress, signal, hdFor, original)

  if (!accessToken || Date.now() - accessTokenSetAt > FRESH_TOKEN_FOR_UPLOAD_MS) {
    const outcome = await refreshOnce()
    if (outcome === 'rejected') {
      sessionExpiredHandler?.()
      throw new ApiError('সেশন শেষ হয়ে গেছে, আবার লগইন করুন।', 401, 'nros_session_expired', 'session', path)
    }
    // 'unavailable': go ahead with the current token; a 401 is still handled below.
  }

  const send = () => {
    const form = new FormData()
    form.append('nros_video', file)
    onProgress?.({ loaded: 0, total: file.size, percent: 0 })
    return xhrPost(path, form, onProgress, signal)
  }

  let res = await send()
  if (res.status === 401) {
    await renewAfterUnauthorized(path)
    res = await send()
  }
  // A body-size limit enforced in front of PHP (LiteSpeed/nginx) answers
  // with an HTML 413 page, not the plugin's JSON — say what it means.
  if (res.status === 413) {
    let message = videoTooLargeMessage(file.size, max_bytes)
    try {
      const data = JSON.parse(res.text) as { message?: string }
      if (data.message) message = data.message
    } catch {
      // not JSON — keep our own message
    }
    throw new ApiError(message, 413, 'nros_video_too_large', 'client', path)
  }
  return parseApiResponse<VideoUploadResult>(res.status, res.text, path)
}

// ---- Image upload (round 18) ----
//
// "সার্ভারের সাথে সংযোগ করা যায়নি" on photo uploads came from three things:
// a 3–12 MB phone photo outlasting the fixed 120 s timeout on slow mobile
// data, WordPress taking long to build every thumbnail of a huge photo, and
// a server body-size limit answering without CORS headers (which a browser
// reports as a network error). Now the photo is resized on the phone first
// (compressImageForUpload — usually well under 1 MB), the timeout grows with
// the file size, the upload shows real progress, and a dropped connection or
// timeout is retried once automatically before an error is shown.

const IMAGE_RETRY_DELAY_MS = 2500

async function uploadImageFile(
  original: File,
  extra?: { alt?: string; caption?: string },
  onProgress?: (p: UploadProgress) => void,
): Promise<{ id: number; url: string; alt: string; caption: string }> {
  const path = '/media'
  const file = await compressImageForUpload(original)
  const timeoutMs = uploadTimeoutFor(file.size)

  // Same reasoning as video: the token is only checked once the whole body
  // has arrived, so a slow upload starts with a fresh one.
  if (accessToken && Date.now() - accessTokenSetAt > FRESH_TOKEN_FOR_UPLOAD_MS) {
    const outcome = await refreshOnce()
    if (outcome === 'rejected') {
      sessionExpiredHandler?.()
      throw new ApiError('সেশন শেষ হয়ে গেছে, আবার লগইন করুন।', 401, 'nros_session_expired', 'session', path)
    }
  }

  const send = () => {
    const form = new FormData()
    form.append('nros_media', file)
    if (extra?.alt) form.append('alt', extra.alt)
    if (extra?.caption) form.append('caption', extra.caption)
    onProgress?.({ loaded: 0, total: file.size, percent: 0 })
    return xhrPost(path, form, onProgress, undefined, timeoutMs)
  }
  const sendWithRetry = async () => {
    try {
      return await send()
    } catch (err) {
      if (!(err instanceof ApiError) || (err.kind !== 'network' && err.kind !== 'timeout')) throw err
      await sleep(IMAGE_RETRY_DELAY_MS)
      return send()
    }
  }

  let res = await sendWithRetry()
  if (res.status === 401) {
    await renewAfterUnauthorized(path)
    res = await sendWithRetry()
  }
  if (res.status === 413) {
    let message = `ছবিটি সার্ভারের সীমার চেয়ে বড় (${formatBytes(file.size)})। ছোট ছবি দিন।`
    try {
      const data = JSON.parse(res.text) as { message?: string }
      if (data.message) message = data.message
    } catch {
      // not JSON — keep our own message
    }
    throw new ApiError(message, 413, 'nros_image_too_large', 'client', path)
  }
  return parseApiResponse<{ id: number; url: string; alt: string; caption: string }>(res.status, res.text, path)
}

// ---- Notifications (round 18) ----

export interface AppNotification {
  id: number
  type: string
  title: string
  body: string
  link: string
  object_id: number
  read: boolean
  created_at: string
}

/** Live counts for the sidebar badges (staff only; absent for a correspondent). */
export interface NotificationCounts {
  queue?: number
  videos?: number
  applications?: number
  withdrawals?: number
}

export interface NotificationsPoll {
  items: AppNotification[]
  unread: number
  latest_id: number
  counts?: NotificationCounts
}

export const NotificationsApi = {
  poll: (after?: number) => request<NotificationsPoll>(`/notifications${after ? `?after=${after}` : ''}`),
  markRead: (body: { ids: number[] } | { all: true }) =>
    request<{ ok: true; unread: number }>('/notifications/read', { method: 'POST', body, retry: true }),
}

// ---- Ledger / earnings ----

export const LedgerApi = {
  earnings: () => request<{ available_balance: number; entries: LedgerEntry[] }>('/me/earnings'),
  getMethod: () => request<PayoutMethod>('/me/withdraw-method'),
  saveMethod: (body: PayoutMethodInput) => request<{ ok: true }>('/me/withdraw-method', { method: 'POST', body: { ...body } }),
  listWithdrawRequests: () => request<WithdrawRequest[]>('/me/withdraw-requests'),
  requestWithdraw: (amount: number, note = '') =>
    request<{ ok: true; id: number }>('/me/withdraw-requests', { method: 'POST', body: { amount, note } }),
  cancelWithdraw: (id: number) => request<{ ok: true }>(`/me/withdraw-requests/${id}/cancel`, { method: 'POST' }),
}

// ---- Profile picture ----

export const AvatarApi = {
  // Multipart field name is fixed on the backend: "nros_avatar".
  // r33: the photo is shrunk to 800 px first (a 6–12 MB phone photo was
  // refused by the web server's size limit or timed out — the app then said
  // "সার্ভারের সাথে সংযোগ করা যায়নি"). Replacing the picture is safe to
  // repeat, so a dropped connection is retried.
  upload: async (original: File) => {
    const file = await compressImageForUpload(original, AVATAR_SHRINK)
    const form = new FormData()
    form.append('nros_avatar', file, /\.(jpe?g|png|webp)$/i.test(file.name) ? file.name : 'avatar.jpg')
    return request<{ ok: true; avatar: string }>('/me/avatar', { method: 'POST', body: form, retry: true, timeoutMs: uploadTimeoutFor(file.size) })
  },
  // Reverts to the default (Gravatar) picture. Safe to call even if no
  // custom picture was ever uploaded — the backend just no-ops.
  remove: () => request<{ ok: true; avatar: string }>('/me/avatar', { method: 'DELETE' }),
}

// ---- Advertiser/ad-client leads (round 7 — correspondent self-entry) ----

export type DealingStatus = 'interested' | 'final'

export interface AdLead {
  id: number
  business_name: string
  contact_name: string
  phone: string
  whatsapp: string
  address: string
  visiting_card: string | null
  dealing_status: DealingStatus | null
  status: 'active' | 'inactive'
  created_at: string
  updated_at: string
}

export interface AdLeadInput {
  business_name: string
  contact_name?: string
  phone?: string
  whatsapp?: string
  address?: string
  dealing_status?: DealingStatus | ''
}

export const AdLeadsApi = {
  list: () => request<AdLead[]>('/me/ad-clients'),
  create: (data: AdLeadInput) => request<AdLead>('/me/ad-clients', { method: 'POST', body: data as unknown as Record<string, unknown> }),
  update: (id: number, data: Partial<AdLeadInput>) =>
    request<AdLead>(`/me/ad-clients/${id}`, { method: 'PATCH', body: data as unknown as Record<string, unknown> }),
  // Multipart field name is fixed on the backend: "nros_visiting_card".
  uploadCard: (id: number, file: File) => {
    const form = new FormData()
    form.append('nros_visiting_card', file)
    return request<{ ok: true; visiting_card: string }>(`/me/ad-clients/${id}/visiting-card`, { method: 'POST', body: form })
  },
  removeCard: (id: number) => request<{ ok: true }>(`/me/ad-clients/${id}/visiting-card`, { method: 'DELETE' }),
}

// ---- Analytics ----

export type AnalyticsRange = 'today' | '3' | '7' | '15' | '30' | 'all'

export const AnalyticsApi = {
  me: (range: AnalyticsRange = '7') =>
    request<{ totals: AnalyticsTotals; trend: AnalyticsTrendPoint[]; range: AnalyticsRange }>(
      `/me/analytics?range=${range}`
    ),
}

// ---- 1.11.0: live posts the correspondent is assigned to ----

export type LiveKind = 'update' | 'key' | 'breaking' | 'statement' | 'score' | 'document' | 'evidence' | 'milestone'
export interface LivePostRow {
  id: number
  title: string
  link: string
  type: 'event' | 'investigation'
  status: 'live' | 'paused' | 'ended'
  last: number
  count: number
  pending: number
  thumb: string
}
export interface LiveEntry {
  id: number
  title: string
  content: string
  kind: LiveKind
  pinned: boolean
  source: string
  status: 'publish' | 'pending'
  time: number
  modified: number
  author: { id: number; name: string }
  can_edit: boolean
}
export interface LiveDetail {
  post: LivePostRow
  config: { type: 'event' | 'investigation'; status: 'live' | 'paused' | 'ended'; moderate: boolean }
  entries: LiveEntry[]
  me: number
  kinds: { id: LiveKind; label: string; for: 'both' | 'event' | 'investigation' }[]
}
export interface LiveEntryInput {
  title?: string
  content?: string
  kind?: LiveKind
  source?: string
}

export const LiveApi = {
  list: () => request<{ items: LivePostRow[] }>('/live'),
  get: (id: number) => request<LiveDetail>(`/live/${id}`),
  addEntry: (id: number, data: LiveEntryInput) =>
    request<LiveEntry>(`/live/${id}/entries`, { method: 'POST', body: data as Record<string, unknown> }),
  editEntry: (id: number, eid: number, data: LiveEntryInput) =>
    request<LiveEntry>(`/live/${id}/entries/${eid}`, { method: 'PATCH', body: data as Record<string, unknown> }),
  removeEntry: (id: number, eid: number) => request<{ ok: true }>(`/live/${id}/entries/${eid}`, { method: 'DELETE' }),
}


// ---- Round 27: resumable video upload (newsroom-os 1.13.0+) ----

const pauseFor = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const t = setTimeout(finish, ms)
    const onOnline = () => finish()
    function finish() {
      clearTimeout(t)
      window.removeEventListener('online', onOnline)
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }
    function onAbort() {
      clearTimeout(t)
      window.removeEventListener('online', onOnline)
      reject(cancelledError('/media/upload-session'))
    }
    window.addEventListener('online', onOnline)
    signal?.addEventListener('abort', onAbort)
  })

/**
 * r40 (field report: a 16 MB clip sat at 0% with "লাইন দুর্বল" on good Wi-Fi, and even the quick
 * copy said "network error"): when the PHONE cannot read the picked file, every send fails in a way
 * that looks like a network error, so the app kept retrying forever. Read a few bytes first: if the
 * bytes cannot be read, the line is not the problem.
 */
export const UNREADABLE_FILE_MESSAGE = 'ফোন থেকে ভিডিও ফাইলটি পড়া যাচ্ছে না — নেটের সমস্যা নয়। "বাতিল" চেপে ভিডিওটি আবার বেছে নিন। তাতেও না হলে গ্যালারির বদলে ফোনের "Files / ফাইল" অ্যাপ থেকে বেছে নিন, অথবা ভিডিওটি ফোনে ডাউনলোড করা আছে কিনা দেখুন।'
export async function blobReadable(b: Blob): Promise<boolean> {
  if (!b.size) return true
  const slow = new Promise<'slow'>((res) => setTimeout(() => res('slow'), 20_000))
  const read = async () => {
    await b.slice(0, Math.min(b.size, 4096)).arrayBuffer()
    if (b.size > 4096) await b.slice(b.size - 4096).arrayBuffer()
    return 'ok' as const
  }
  try {
    // a very slow read is not proof of an unreadable file
    await Promise.race([read(), slow])
    return true
  } catch {
    return false
  }
}
export function unreadableError(path = '/media/upload-session') {
  return new ApiError(UNREADABLE_FILE_MESSAGE, 0, 'nros_file_unreadable', 'client', path)
}

function worthRetrying(err: unknown) {
  if (!(err instanceof ApiError)) return true
  if (err.code === 'nros_upload_cancelled' || err.kind === 'client') return false
  return err.status === 0 || err.status >= 500 || err.status === 429 || err.kind === 'network' || err.kind === 'timeout'
}

/** One piece (raw bytes) with a fresh token on 401. */
async function sendPiece(path: string, piece: Blob, onProgress: (loaded: number) => void, signal?: AbortSignal, timeoutMs = 5 * 60_000, stallMs = 0) {
  const go = () => xhrPost(path, piece, (p) => onProgress(p.loaded), signal, timeoutMs, stallMs)
  let res = await go()
  if (res.status === 401) {
    await renewAfterUnauthorized(path)
    res = await go()
  }
  return parseApiResponse<{ received: number }>(res.status, res.text, path)
}

/**
 * r35: errors no retry can fix — the server's disk is full or it cannot
 * write its temporary file. Before, these were retried silently for up to
 * ~25 minutes while the screen sat at "০% · ০ কেবি".
 */
function storageError(err: unknown) {
  return err instanceof ApiError && (err.status === 507 || (err.status >= 500 && err.code === 'nros_upload_failed'))
}

/** r35: the same file picked again resumes its earlier upload (kept on the phone for 20 hours). */
const RESUME_KEY = (f: File) => `nros-upsess:${f.name}:${f.size}:${f.lastModified}`
const RESUME_MS = 20 * 3600_000
function rememberSession(f: File, id: string | null) {
  try {
    if (id) localStorage.setItem(RESUME_KEY(f), JSON.stringify({ id, at: Date.now() }))
    else localStorage.removeItem(RESUME_KEY(f))
  } catch {
    // private mode / full storage: just no resume
  }
}
function earlierSession(f: File): string | null {
  try {
    const v = JSON.parse(localStorage.getItem(RESUME_KEY(f)) || 'null') as { id?: string; at?: number } | null
    return v?.id && v.at && Date.now() - v.at < RESUME_MS ? v.id : null
  } catch {
    return null
  }
}

const KB = 1024
const MIN_PIECE = 256 * KB
const FIRST_PIECE = 1024 * KB

async function uploadVideoInPieces(file: File, chunkMax: number, onProgress?: (p: UploadProgress) => void, signal?: AbortSignal, hdFor?: number, original?: boolean): Promise<VideoUploadResult> {
  let status = ''
  let loadedNow = 0
  const report = (loaded: number) => {
    loadedNow = loaded
    onProgress?.({ loaded, total: file.size, percent: Math.min(100, Math.floor((loaded / file.size) * 100)), status })
  }
  const say = (text: string) => {
    status = text
    report(loadedNow)
  }
  let fails = 0
  const retry = async <T,>(fn: () => Promise<T>, what: string, max = 60): Promise<T> => {
    for (;;) {
      if (signal?.aborted) throw cancelledError('/media/upload-session')
      try {
        const r = await fn()
        return r
      } catch (err) {
        if (!worthRetrying(err) || storageError(err) || ++fails > max) throw err
        const wait = Math.min(30_000, 2000 * Math.pow(1.6, Math.min(fails, 8)))
        say(`${what} — ${navigator.onLine === false ? 'নেট নেই, ফিরলেই আবার শুরু' : `আবার চেষ্টা (${bnDigits(fails)})`}`)
        await pauseFor(wait, signal)
      }
    }
  }

  say('সার্ভারের সঙ্গে সংযোগ হচ্ছে…')
  // the same file again: pick up where the last try stopped
  let id = earlierSession(file)
  let received = 0
  let par: { streams: number; piece: number; have: number[] } | null = null
  if (id) {
    try {
      const st = await request<{ received: number; size: number; done: boolean; have?: number[]; piece_size?: number; parallel?: number }>(`/media/upload-session/${id}`)
      if (st.size === file.size && !st.done) {
        received = st.received
        if (st.have && st.piece_size) par = { streams: st.parallel || 4, piece: st.piece_size, have: st.have }
      } else id = null
    } catch {
      id = null
    }
  }
  let full = Math.max(MIN_PIECE, Math.min(chunkMax || 4194304, 4 * 1048576))
  if (!id) {
    // a few quick tries only: when the server keeps failing here, say so
    // r46: ask for several pieces at once (newsroom-os 1.28.0); an older server ignores it
    const sess = await retry(
      () =>
        request<{ id: string; chunk_size: number; parallel?: number; piece_size?: number }>('/media/upload-session', {
          method: 'POST',
          body: { kind: 'video', name: file.name, size: file.size, parallel: true, ...(hdFor ? { hd_for: hdFor } : {}), ...(original ? { original: true } : {}) },
        }),
      'সংযোগ হয়নি',
      6,
    )
    id = sess.id
    full = Math.max(MIN_PIECE, Math.min(sess.chunk_size || full, 4 * 1048576))
    if (sess.parallel && sess.piece_size) par = { streams: sess.parallel, piece: sess.piece_size, have: [] }
    rememberSession(file, id)
  } else if (received > 0) {
    say(`আগের আপলোড থেকে চলছে (${formatBytes(received)} আগেই পৌঁছেছে)`)
  }
  const sid = id
  fails = 0
  if (par) {
    // r40: the "connecting…" line stayed up the whole upload; the bytes and speed now speak instead
    say('')
    await sendPiecesParallel(file, sid, par, report, say, signal)
    return finishUpload(file, sid, (t) => (report(file.size), say(t)), signal, () => fails, (n) => (fails = n), retry)
  }
  // start small, so the first bytes show at once even on a weak line; grow when it is fast
  let chunk = Math.min(full, FIRST_PIECE)
  let sawProgress = false
  status = received > 0 ? status : ''
  report(received)
  while (received < file.size) {
    const from = received
    const piece = file.slice(from, Math.min(file.size, from + chunk))
    // time allowed: at least 60 s, or what 6 KB/s needs, at most 5 minutes
    const allow = Math.min(300_000, Math.max(60_000, (piece.size / (6 * KB)) * 1000))
    try {
      const t0 = Date.now()
      const r = await sendPiece(
        `/media/upload-session/${sid}/chunk?offset=${from}`,
        piece,
        (l) => {
          if (l > 0) sawProgress = true
          report(from + l)
        },
        signal,
        allow,
        sawProgress ? 75_000 : 0,
      )
      received = r.received
      fails = 0
      if (status) status = ''
      report(received)
      const took = Date.now() - t0
      if (took > 40_000) chunk = Math.max(MIN_PIECE, Math.floor(chunk / 2))
      else if (chunk < full && took < 12_000) chunk = Math.min(full, chunk * 2)
    } catch (err) {
      if (signal?.aborted) throw cancelledError('/media/upload-session')
      if (storageError(err)) {
        rememberSession(file, null)
        throw new ApiError('সার্ভারে এখন জায়গা নেই বা ফাইল লেখা যাচ্ছে না। আবার চেষ্টা করে লাভ হবে না — ডেস্ককে জানান।', (err as ApiError).status, 'nros_upload_storage', 'server', '/media/upload-session')
      }
      const conflict = err instanceof ApiError && err.status === 409
      const gone = err instanceof ApiError && err.status === 404
      if (gone) {
        // the server forgot this upload (older than a day): start over
        rememberSession(file, null)
        throw new ApiError('আগের আপলোডটি সার্ভারে আর নেই — আবার চেষ্টা করুন, নতুন করে শুরু হবে।', 404, 'nros_upload_session_missing', 'server', '/media/upload-session')
      }
      if (err instanceof ApiError && err.status === 413) {
        chunk = Math.max(MIN_PIECE, Math.floor(chunk / 2))
        full = chunk
      } else if (!conflict) {
        if (!worthRetrying(err) || ++fails > 60) throw err
        if (!(await blobReadable(piece))) {
          rememberSession(file, null)
          throw unreadableError()
        }
        chunk = Math.max(MIN_PIECE, Math.floor(chunk / 2))
        say(`${navigator.onLine === false ? 'নেট নেই — ফিরলেই আবার চলবে' : `লাইন দুর্বল — আবার চেষ্টা (${bnDigits(fails)})`}`)
        await pauseFor(Math.min(30_000, 2000 * Math.pow(1.6, Math.min(fails, 8))), signal)
      }
      received = (await retry(() => request<{ received: number }>(`/media/upload-session/${sid}`), 'অবস্থান মিলানো হচ্ছে')).received
      report(received)
    }
  }
  return finishUpload(file, sid, (t) => (report(file.size), say(t)), signal, () => fails, (n) => (fails = n), retry)
}

type Retry = <T>(fn: () => Promise<T>, what: string, max?: number) => Promise<T>

async function finishUpload(file: File, sid: string, say: (text: string) => void, signal: AbortSignal | undefined, getFails: () => number, setFails: (n: number) => void, retry: Retry): Promise<VideoUploadResult> {
  say('সার্ভারে সংরক্ষণ হচ্ছে…')
  // Saving a big file into the library can outlast one reply: a timeout or a
  // 409 from a second "finish" while the first still runs is not a failure —
  // watch the status until the server says the file is in.
  for (let round = 0; round < 80; round++) {
    try {
      const res = await request<VideoUploadResult & { processing?: boolean }>(`/media/upload-session/${sid}/finish`, { method: 'POST', body: {}, timeoutMs: 330_000 })
      if (!res.processing && res.id) {
        rememberSession(file, null)
        return res
      }
    } catch (err) {
      const conflict = err instanceof ApiError && err.status === 409
      if (storageError(err)) {
        rememberSession(file, null)
        throw err
      }
      if (!conflict && (!worthRetrying(err) || (setFails(getFails() + 1), getFails() > 60))) throw err
    }
    await pauseFor(round < 6 ? 5000 : 10000, signal)
    const st = await retry(() => request<{ received: number; size: number; done: boolean; processing?: boolean }>(`/media/upload-session/${sid}`), 'সংরক্ষণের খবর নেওয়া হচ্ছে')
    if (!st.done && !st.processing && st.received > 0 && st.received < file.size) throw new ApiError('ভিডিওর একটি অংশ সার্ভারে পৌঁছায়নি — আবার আপলোড করুন।', 409, 'nros_upload_incomplete', 'server', `/media/upload-session/${sid}`)
  }
  throw new ApiError('সার্ভার ভিডিওটি সংরক্ষণ শেষ করেনি — একটু পরে আবার চেষ্টা করুন।', 0, 'nros_finish_slow', 'timeout', `/media/upload-session/${sid}`)
}

/**
 * r46 — several pieces in flight at once, in any order (newsroom-os 1.28.0).
 * One-after-another pieces left the line idle while the server started up
 * for each piece (about a second each time), which is why a video that
 * WhatsApp sends in seconds took many minutes here.
 */
async function sendPiecesParallel(
  file: File,
  sid: string,
  par: { streams: number; piece: number; have: number[] },
  report: (loaded: number) => void,
  say: (text: string) => void,
  signal?: AbortSignal,
) {
  const piece = par.piece
  const offsets: number[] = []
  for (let o = 0; o < file.size; o += piece) offsets.push(o)
  const done = new Set(par.have)
  const todo = offsets.filter((o) => !done.has(o))
  const sizeOf = (o: number) => Math.min(piece, file.size - o)
  let doneBytes = offsets.filter((o) => done.has(o)).reduce((a, o) => a + sizeOf(o), 0)
  const inflight = new Map<number, number>()
  const show = () => {
    let f = 0
    for (const v of inflight.values()) f += v
    report(Math.min(file.size, doneBytes + f))
  }
  show()
  let streams = Math.max(1, Math.min(6, par.streams))
  let fails = 0
  let running = 0
  const queue = [...todo]
  const worker = async (): Promise<void> => {
    running++
    try {
      for (;;) {
        if (signal?.aborted) throw cancelledError('/media/upload-session')
        // fewer pieces at a time after failures: extra workers stop here
        if (running > streams) return
        const off = queue.shift()
        if (off === undefined) return
        const blob = file.slice(off, off + sizeOf(off))
        const allow = Math.min(300_000, Math.max(60_000, (blob.size / (4 * KB)) * 1000))
        inflight.set(off, 0)
        try {
          await sendPiece(
            `/media/upload-session/${sid}/chunk?offset=${off}`,
            blob,
            (l) => {
              inflight.set(off, l)
              show()
            },
            signal,
            allow,
            75_000,
          )
          inflight.delete(off)
          doneBytes += blob.size
          fails = 0
          show()
        } catch (err) {
          inflight.delete(off)
          queue.unshift(off)
          show()
          if (signal?.aborted) throw cancelledError('/media/upload-session')
          if (storageError(err) || (err instanceof ApiError && err.status === 404)) throw err
          if (!worthRetrying(err) || ++fails > 60) throw err
          if (!(await blobReadable(blob))) throw unreadableError()
          if (streams > 1) streams--
          say(navigator.onLine === false ? 'নেট নেই — ফিরলেই আবার চলবে' : `লাইন দুর্বল — আবার চেষ্টা (${bnDigits(fails)})`)
          await pauseFor(Math.min(30_000, 1500 * Math.pow(1.6, Math.min(fails, 8))), signal)
          say('')
        }
      }
    } finally {
      running--
    }
  }
  const pool: Promise<void>[] = []
  for (let i = 0; i < Math.min(streams, Math.max(1, queue.length)); i++) pool.push(worker())
  // the first error (cancel, full disk, too many failures) stops the upload
  await Promise.all(pool)
  // a worker that stopped after a throttle leaves at least one running; finish any rest
  while (queue.length) await worker()
  report(file.size)
}


// ---- r46 (newsroom-os 1.28.0): tips from readers routed to me (no tipster contact) ----
export interface TipFile { id: number; name: string; mime: string; kind: string; size: number; url: string; download: string }
export interface TipNote { id: number; kind: string; body: string; who: string; at: string }
export interface AssignedTip {
  id: number
  code: string
  excerpt: string
  category_label: string
  district: string
  status: string
  status_label: string
  urgent: boolean
  files_count: number
  created_at: string
  body?: string
  files?: TipFile[]
  notes?: TipNote[]
}
export const TipsApi = {
  mine: () => request<{ items: AssignedTip[] }>('/tips/assigned'),
  get: (id: number) => request<AssignedTip>(`/tips/assigned/${id}`),
  note: (id: number, body: string) => request<unknown>(`/tips/assigned/${id}/notes`, { method: 'POST', body: { body } }),
}
