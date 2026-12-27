import { compressImageForUpload, uploadTimeoutFor, AVATAR_SHRINK } from './imageCompress'

/**
 * API client for the newsroom-os plugin's REST API (nros/v1) — the same
 * backend as the correspondent app, but its OWN session: the backend gives
 * this app its own refresh-cookie name (nros_refresh_staff, chosen from the
 * Origin header) and every login is its own per-device server-side session,
 * so a correspondent session in the same browser, or this account on another
 * device, can never disturb it.
 *
 * Auth model: a short-lived (15 min) access token kept in memory plus a
 * rotating refresh token in an httpOnly cookie. Every request automatically
 * retries once after a silent refresh on a 401; network problems never log
 * anyone out (see "network resilience" below).
 *
 * Round 8: setAccessToken() also schedules a *proactive* refresh a couple
 * of minutes before the access token's own 15-minute lifetime runs out, so
 * a dashboard tab left open renews its session quietly in the background
 * instead of only reacting after a request has already failed. If a
 * refresh — proactive or reactive — ever comes back definitively
 * rejected, setSessionExpiredHandler()'s callback runs so the app can drop
 * back to a clean login screen instead of leaving stale, increasingly-
 * failing state on screen (this was the "ড্যাশবোর্ড ব্ল্যাংক হয়ে যায়"
 * complaint).
 */

export const API_BASE = import.meta.env.VITE_API_BASE || 'https://meeha.news/wp-json/nros/v1'

// Mirrors the backend's NROS_Auth::ACCESS_TTL (900s).
const PROACTIVE_REFRESH_MS = 13 * 60 * 1000
// Spreads tabs' background refreshes out over a minute. Since round 9
// follow-up 3 the backend tolerates simultaneous tab refreshes by design
// (rotation at most once a minute, previous id still accepted), so this is
// now just a cheap extra, not the thing preventing the race.
const PROACTIVE_REFRESH_JITTER_MS = 60 * 1000

let accessToken: string | null = null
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
  try {
    return await fetch(url, { ...init, signal: controller.signal })
  } catch (err) {
    if (controller.signal.aborted) throw new RequestTimeout('timeout')
    throw err
  } finally {
    clearTimeout(timer)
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
  headers?: Record<string, string> // r30: extra headers (প্রোফাইল ডেস্কের ভল্ট টোকেন)
}

async function request<T>(path: string, opts: RequestOpts = {}): Promise<T> {
  const { method = 'GET', body, auth = true, retry = false } = opts

  const headers: Record<string, string> = {
    // Belt-and-suspenders against any caching layer (hosting-level page
    // cache, a misconfigured CDN, etc.) ever serving a stale GET response
    // — the backend also sends matching no-store response headers on every
    // nros/v1 route (see class-nros-core.php).
    'Cache-Control': 'no-cache',
    ...(opts.headers ?? {}),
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
    const outcome = await refreshOnce()
    if (outcome === 'ok') {
      headers['Authorization'] = `Bearer ${accessToken}`
      res = await doFetch()
    } else if (outcome === 'rejected') {
      // The session is really gone (logged out elsewhere, expired, evicted)
      // — drop back to a clean login screen instead of failing forever.
      sessionExpiredHandler?.()
      throw new ApiError('সেশন শেষ হয়ে গেছে, আবার লগইন করুন।', 401, 'nros_session_expired', 'session', path)
    } else {
      // Couldn't reach the server to renew — NOT a logout.
      throw new ApiError('সার্ভারের সাথে সংযোগ করা যায়নি।', 0, 'nros_refresh_unavailable', 'network', path)
    }
  }

  let text: string
  try {
    text = await res.text()
  } catch (err) {
    throw connectionError(err, path)
  }

  return parseReply<T>(res.status, text, path)
}

// Shared by request() and uploadWithProgress(): turns a raw reply into the
// parsed JSON body, or the same ApiError shapes for a non-JSON / non-2xx reply.
function parseReply<T>(status: number, text: string, path: string): T {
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
    throw new ApiError(data.message || fallback, status, data.code, status >= 500 ? 'server' : 'client', path)
  }

  return data as T
}

/** r30 — the shared request helper, for feature modules kept in their own file (lib/profileDesk.ts). */
export function apiRequest<T>(path: string, opts: RequestOpts = {}) {
  return request<T>(path, opts)
}

/** GET a private file with the access token (one silent refresh on a 401). */
async function requestBlob(path: string): Promise<Blob> {
  const get = () =>
    fetchWithTimeout(
      `${API_BASE}${path}`,
      { headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {}, credentials: 'include' },
      UPLOAD_TIMEOUT_MS,
    ).catch((err) => {
      throw connectionError(err, path)
    })
  let res = await get()
  if (res.status === 401 && (await refreshOnce()) === 'ok') res = await get()
  if (!res.ok) {
    const text = await res.text().catch(() => '')
    return parseReply<never>(res.status, text, path)
  }
  return res.blob()
}

// ---- Round 18: notifications ----

export type NotificationChannel = 'inbox' | 'alerts'

export interface AppNotification {
  id: number
  type: string
  /** r35 — 'alerts' (প্রোফাইল ডেস্কের পোস্ট/ভিডিও এলার্ট, the bell) or 'inbox' (everything else). */
  channel?: NotificationChannel
  title: string
  body: string
  link: string
  object_id: number
  read: boolean
  created_at: string
}

/** Live counts for the sidebar badges. `withdrawals` only for finance-visible staff. */
export interface NotificationCounts {
  queue?: number
  videos?: number
  applications?: number
  withdrawals?: number
  /** r30 — new posts/videos on the profiles this person watches (প্রোফাইল ডেস্ক). */
  profile_desk?: number
  /** r43 — ID card orders waiting for the desk (newsroom-os 1.26.0). */
  idcards?: number
  /** r44 — মাঠ ডেস্ক: SOS / late check-ins + work to accept */
  field?: number
}

export interface NotificationsPoll {
  items: AppNotification[]
  unread: number
  /** r35 (newsroom-os 1.18.0); older servers leave it out. */
  unread_by?: { inbox: number; alerts: number }
  latest_id: number
  counts?: NotificationCounts
}

export const NotificationsApi = {
  poll: (after?: number, channel?: NotificationChannel, limit?: number) => {
    const q = new URLSearchParams()
    if (after) q.set('after', String(after))
    if (channel) q.set('channel', channel)
    if (limit) q.set('limit', String(limit))
    const qs = q.toString()
    return request<NotificationsPoll>(`/notifications${qs ? `?${qs}` : ''}`)
  },
  markRead: (body: { ids: number[] } | { all: true; channel?: NotificationChannel }) =>
    request<{ ok: true; unread: number; unread_by?: { inbox: number; alerts: number } }>('/notifications/read', { method: 'POST', body, retry: true }),
}

// ---- Round 10: uploads with real progress ----
//
// fetch() can't report upload progress, so large files (videos) go through
// XMLHttpRequest instead — but with the SAME auth behaviour as request():
// the in-memory access token, one silent refresh + retry on a 401, a
// definitively rejected session → sessionExpiredHandler, and the same
// ApiError shapes. Instead of a fixed timeout (a 150 MB video on mobile data
// legitimately takes minutes) the upload is abandoned only when NOTHING has
// moved for UPLOAD_STALL_MS. Never retried automatically (a POST).

const UPLOAD_STALL_MS = 90_000

export interface UploadProgress {
  loaded: number
  total: number
  /** 0–100 */
  percent: number
}

export const UPLOAD_ABORTED_CODE = 'nros_upload_aborted'

export function isAbortError(err: unknown) {
  return err instanceof ApiError && err.code === UPLOAD_ABORTED_CODE
}

function xhrOnce(
  path: string,
  form: FormData | Blob,
  onProgress?: (p: UploadProgress) => void,
  signal?: AbortSignal,
): Promise<{ status: number; text: string }> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new ApiError('আপলোড বাতিল করা হয়েছে।', 0, UPLOAD_ABORTED_CODE, 'client', path))
      return
    }
    const xhr = new XMLHttpRequest()
    let stallTimer: ReturnType<typeof setTimeout> | null = null
    let stalled = false
    const armStall = () => {
      if (stallTimer) clearTimeout(stallTimer)
      stallTimer = setTimeout(() => {
        stalled = true
        xhr.abort()
      }, UPLOAD_STALL_MS)
    }
    const cleanup = () => {
      if (stallTimer) clearTimeout(stallTimer)
      signal?.removeEventListener('abort', onAbort)
    }
    const onAbort = () => xhr.abort()

    xhr.open('POST', `${API_BASE}${path}`)
    xhr.withCredentials = true
    xhr.setRequestHeader('Cache-Control', 'no-cache')
    if (accessToken) xhr.setRequestHeader('Authorization', `Bearer ${accessToken}`)
    if (form instanceof Blob) xhr.setRequestHeader('Content-Type', 'application/octet-stream')

    xhr.upload.onprogress = (e) => {
      armStall()
      if (e.lengthComputable && onProgress) {
        onProgress({ loaded: e.loaded, total: e.total, percent: Math.min(100, Math.round((e.loaded / e.total) * 100)) })
      }
    }
    xhr.onprogress = armStall
    xhr.onload = () => {
      cleanup()
      resolve({ status: xhr.status, text: xhr.responseText })
    }
    xhr.onerror = () => {
      cleanup()
      reject(connectionError(new Error('xhr error'), path))
    }
    xhr.onabort = () => {
      cleanup()
      reject(
        stalled
          ? new ApiError('আপলোড অনেকক্ষণ আটকে ছিল — সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।', 0, 'nros_timeout', 'timeout', path)
          : new ApiError('আপলোড বাতিল করা হয়েছে।', 0, UPLOAD_ABORTED_CODE, 'client', path),
      )
    }
    signal?.addEventListener('abort', onAbort)
    armStall()
    xhr.send(form)
  })
}

export async function uploadWithProgress<T>(
  path: string,
  form: FormData | Blob,
  opts: { onProgress?: (p: UploadProgress) => void; signal?: AbortSignal } = {},
): Promise<T> {
  let reply = await xhrOnce(path, form, opts.onProgress, opts.signal)
  if (reply.status === 401) {
    const outcome = await refreshOnce()
    if (outcome === 'ok') {
      opts.onProgress?.({ loaded: 0, total: 0, percent: 0 })
      reply = await xhrOnce(path, form, opts.onProgress, opts.signal)
    } else if (outcome === 'rejected') {
      sessionExpiredHandler?.()
      throw new ApiError('সেশন শেষ হয়ে গেছে, আবার লগইন করুন।', 401, 'nros_session_expired', 'session', path)
    } else {
      throw new ApiError('সার্ভারের সাথে সংযোগ করা যায়নি।', 0, 'nros_refresh_unavailable', 'network', path)
    }
  }
  return parseReply<T>(reply.status, reply.text, path)
}

/**
 * Turns any thrown value into what an error screen should say: a plain
 * Bengali `message`, plus a short technical `detail` (endpoint · status ·
 * code · snippet) shown in small print — enough for one screenshot to say
 * whether it was the phone's connection, the server, or the session.
 */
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

export type Role = 'administrator' | 'meeha_publisher' | 'editor' | 'correspondent' | string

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
  role: Role
  roles: Role[]
  can: {
    publisher: boolean
    manage_staff: boolean
    manage_options: boolean
    // Round 10 — effective post/video management rights for THIS user
    // (Publisher/Administrator always; Editor per Settings → এডিটরের অনুমতি).
    // Optional only so an older backend that omits them reads as "not allowed".
    delete_posts?: boolean
    change_post_date?: boolean
    change_post_author?: boolean
    /** r30 — প্রোফাইল ডেস্ক (Publisher always; an Editor once the Publisher allows it). */
    profile_desk?: boolean
    /** r34 — ভিউ/ইনসাইট (Publisher always; Editors when the Publisher allows). */
    view_insights?: boolean
  }
}

// Round 10 — what the Publisher lets Editors do (Settings → এডিটরের অনুমতি).
export interface EditorPermissions {
  delete_posts: boolean
  change_date: boolean
  change_author: boolean
}

export const DEFAULT_EDITOR_PERMISSIONS: EditorPermissions = {
  delete_posts: false,
  change_date: true,
  change_author: true,
}

// Round 10 — GET /admin/authors row (author picker).
export interface AuthorOption {
  id: number
  name: string
  role: Role
  avatar: string
}

export interface QueueItem {
  id: number
  title: string
  excerpt: string
  featured_image: string | null
  category_id: number
  author: { id: number; name: string } | null
  created_at: string
}

export interface Application {
  id: number
  full_name: string
  email: string
  phone: string
  division: string
  district: string
  upazila: string
  status: 'pending' | 'approved' | 'rejected'
  reject_reason: string | null
  created_at: string
  // Round 18 (plugin 1.3.0+): which KYC files were sent ('nid', 'cv', 'certificate').
  files?: string[]
  // r47 — মিহা কলম: which way in, and the writer's details
  track?: 'journalist' | 'writer'
  writer_group?: string
  institution?: string
  designation?: string
  pen_name?: string
  genres?: string
  sample?: string | null
}

export interface Correspondent {
  id: number
  name: string
  email: string
  phone: string
  division: string
  /** r46: পদবি shown under the name on the website (WordPress user field). */
  title?: string
  suspensions: string[]
  // r47 — মিহা কলম
  track?: 'journalist' | 'writer'
  writer_group?: string
  institution?: string
  // Round 7 — only present when the viewer has finance visibility (same
  // gate as every other money figure in this API).
  default_post_rate?: number | null
  // Round 12 — standing per-VIDEO rate (same visibility/permission as the post rate).
  default_video_payment?: number | null
}

export interface CorrespondentDetail extends Correspondent {
  district: string
  upazila: string
  post_counts: { draft: number; pending: number; publish: number }
  title_log?: { from: string; to: string; by: string; at: string }[]
  title_presets?: string[]
  available_balance?: number
  monthly_salary?: number | null
  /** r62: 'YYYY-MM' of the last salary credit. */
  salary_last_paid?: string
  // Round 7 — a standing per-post rate (contract-based average), applied
  // automatically (as a pending payment awaiting confirmation) whenever
  // this correspondent's article is published and no explicit per-post
  // amount already exists. Present only alongside available_balance (both
  // gated by the same finance-visibility check on the backend).
  default_post_rate?: number | null
  default_video_payment?: number | null
}

export type WithdrawStatus = 'pending' | 'processing' | 'paid' | 'rejected' | 'cancelled'

export interface WithdrawRequest {
  id: number
  user_id: number
  display_name: string
  user_email: string
  amount: string
  method: string
  /** r62 (newsroom-os 1.41.0) */
  method_label?: string
  status: WithdrawStatus
  admin_note: string | null
  /** r62: full payout number — finance-visible staff only. */
  account_number?: string
  account_name?: string
  account_type?: string
  bank_name?: string
  bank_branch?: string
  /** 'request' = the account saved with the request; 'profile' = an old request, account saved now. */
  account_from?: 'request' | 'profile'
  account_changed?: boolean
  phone?: string
  user_note?: string
  trx_id?: string
  reject_reason?: string | null
  processed_by_name?: string | null
  processed_at?: string | null
  paid_at?: string | null
  created_at: string
  updated_at: string
}

export type DealingStatus = 'interested' | 'final'

export interface AdClient {
  id: number
  business_name: string
  contact_name: string
  phone: string
  // Round 7 — these may be entered by the correspondent themselves (from
  // their own app's Profile page) rather than by staff.
  whatsapp?: string
  address?: string
  visiting_card?: string | null
  dealing_status?: DealingStatus | null
  referred_by: number | null
  status: 'active' | 'inactive'
  notes: string
  created_at: string
}

export interface InvestigationCase {
  id: number
  correspondent_id: number
  correspondent_name: string | null
  client_id: number | null
  client_name: string | null
  status: 'open' | 'no_violation' | 'violation_confirmed'
  summary: string
  evidence_notes: string | null
  resolution_notes: string | null
  created_at: string
  resolved_at: string | null
}

export type SuspensionType = 'client_commission' | 'all_commission' | 'news_submission' | 'account'
export type SuspensionDuration = '1m' | '3m' | '6m' | 'lifetime'

export interface Suspension {
  id: number
  correspondent_id: number
  correspondent_name: string | null
  case_id: number | null
  type: SuspensionType
  client_id: number | null
  duration: SuspensionDuration
  starts_at: string
  ends_at: string | null
  reason: string
  status: 'active' | 'lifted' | 'expired'
  appeal_status: 'pending' | 'upheld' | 'overturned' | null
  appeal_notes: string | null
  created_at: string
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

export interface StaffUser {
  id: number
  name: string
  email: string
  roles: Role[]
}

export interface Overview {
  correspondents: number
  pending_applications: number
  pending_queue: number
  pending_withdrawals: number
  open_cases: number
  active_suspensions: number
  active_clients: number
  finance_visible: boolean
  pending_withdrawal_amount?: number
  // Round 10 — correspondent videos awaiting review (optional for an older backend).
  pending_videos?: number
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

export type AnalyticsRange = 'today' | '3' | '7' | '15' | '30' | 'all'

export interface ViewTier {
  views: number
  amount: number
}

export interface Settings {
  editor_finance_visible: boolean
  seo_title: string
  seo_description: string
  view_tiers: ViewTier[]
  // Round 10 — writable by the Publisher only.
  editor_permissions: EditorPermissions
}

// Round 9 — the unified prompt-management system (প্রোম্পট menu), replacing
// round 8's single summary template + staff template list.
export type PromptType = 'news' | 'library'
export type PromptRole = 'correspondent' | 'editor' | 'publisher'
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
  visible_roles: PromptRole[]
  // Only meaningful for type === 'library' — the custom input fields this
  // prompt needs filled in before copying (e.g. a rewrite prompt's original
  // URL/title + body). News-type prompts always substitute the fixed
  // {title}/{body}/{summary}/{category} shortcodes instead.
  fields: PromptField[]
  sort_order: number
  created_at: string
  updated_at: string
}

export interface PromptInput {
  type?: PromptType
  label?: string
  body?: string
  visible_roles?: PromptRole[]
  fields?: PromptField[]
  sort_order?: number
}

export interface Seo {
  title: string
  description: string
  focus_keyword: string
}

// ---- r46.1: ফ্যাক্টচেক fields (theme 2.5.0 module, read/written through /admin/posts) ----
export interface FactcheckVerdict { key: string; label: string; color: string; meaning: string }
export interface FactcheckSource { title: string; url: string }
export interface FactcheckFields {
  on: boolean
  claim: string
  claimant: string
  claimant_type: 'person' | 'org'
  claim_date: string
  spread: string[]
  verdict: string
  evidence: string
  sources: FactcheckSource[]
}
export interface FactcheckData extends FactcheckFields { verdicts: FactcheckVerdict[] }

export interface AdminPost {
  id: number
  title: string
  content: string
  excerpt: string
  // The theme's own "এ.আই সারাংশ" field (_meeha_summary postmeta) — see
  // the matching field in the correspondent app's api.ts for the full
  // explanation. Round 8.
  ai_summary: string
  // 'future' = scheduled: published with a future date (round 10).
  status: 'draft' | 'pending' | 'publish' | 'future'
  slug: string
  category_id: number
  featured_image: string | null
  featured_image_id: number | null
  featured_image_alt: string
  featured_image_caption: string
  /** r63 (newsroom-os 1.42.0) — the big copy of the featured image, for the 1200×630 share picture */
  featured_image_full?: string | null
  /** r63 — the post's own automatic share picture (Facebook / X), null when none yet */
  share_image?: { id: number; url: string } | null
  /** r63 — set when a reader sent this piece from the site's /write/ form; contact is for verification only. */
  reader?: ReaderContact | null
  seo: Seo
  payment: number | null
  // 'pending' = auto-applied from the correspondent's default rate, not
  // yet confirmed (not in their balance yet); 'approved' = set directly or
  // confirmed; null alongside a null payment.
  payment_status?: 'pending' | 'approved' | null
  author: { id: number; name: string } | null
  // Round 10 — post_date ('YYYY-MM-DD HH:MM:SS', site time). Optional only
  // for an older backend; created_at carries the same value there.
  date?: string
  // Round 13 — true for a draft/pending post whose publish date is not set
  // yet: `date` is then only the last save time and publishing stamps "now".
  date_floating?: boolean
  // Round 13 — "অতিথি লেখক": shown on the site instead of the WP author.
  guest_author?: GuestAuthor | null
  created_at: string
  updated_at: string
  permalink: string | null
  // Round 12 — the theme's "মিহা সম্পাদকীয়" fields (optional only so an
  // older backend that omits them still loads).
  tags?: string[]
  area?: PostArea
  topic?: string
  flags?: PostFlags
  glance_text?: string
  lit?: Record<string, string> | null
  lit_cover_url?: string | null
  lit_genre_effective?: string
  is_literature?: boolean
  // Unix seconds — the theme shows a trending pin for 24 h after trending_at.
  flag_times?: { breaking_at: number | null; trending_at: number | null }
  // Plugin 1.12.0 — দেশচিত্র counts typed on this news ({} = none).
  dc?: Record<string, number>
  factcheck?: FactcheckData | null
}

// ---- Round 12: editorial fields ----

export interface PostArea {
  division: string
  district: string
  upazila: string
}

export interface PostFlags {
  breaking: boolean
  trending: boolean
  investigation: boolean
  glance: boolean
}

export const EMPTY_AREA: PostArea = { division: '', district: '', upazila: '' }
export const EMPTY_FLAGS: PostFlags = { breaking: false, trending: false, investigation: false, glance: false }

export interface TagOption {
  id: number
  name: string
  count: number
}

export type LitFieldType = 'text' | 'textarea' | 'url' | 'number' | 'checkbox' | 'rating' | 'image' | string

export interface LitSchema {
  genres: { id: string; label: string; category_id?: number | null; category_ids?: number[] }[]
  fields: { key: string; label: string; type: LitFieldType; genres: string[] }[]
  // Category ids of the whole বাঙালি সাহিত্য-সংস্কৃতি tree, when the backend sends them.
  category_ids?: number[]
}

export interface AreasResponse {
  divisions: { name: string; districts: string[] }[]
  upazilas: Record<string, string[]>
  source: string
}

// Defensive reshaping (same as the correspondent app): a backend regression
// degrades to empty dropdowns instead of a crash.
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
    r.upazilas && typeof r.upazilas === 'object' && !Array.isArray(r.upazilas) ? (r.upazilas as Record<string, string[]>) : {}
  return { divisions, upazilas, source: typeof r.source === 'string' ? r.source : 'unavailable' }
}

let areasCache: Promise<AreasResponse> | null = null
let litSchemaCache: Promise<LitSchema> | null = null

export const EditorialApi = {
  searchTags: (search: string) =>
    request<TagOption[]>(`/admin/tags${search.trim() ? `?search=${encodeURIComponent(search.trim())}` : ''}`),
  areas: () => {
    if (!areasCache) {
      areasCache = request<unknown>('/areas', { auth: false })
        .then(normalizeAreas)
        .catch((e) => {
          areasCache = null
          throw e
        })
    }
    return areasCache
  },
  litSchema: () => {
    if (!litSchemaCache) {
      litSchemaCache = request<LitSchema>('/admin/lit-schema')
        .then((s) => ({
          genres: Array.isArray(s?.genres) ? s.genres : [],
          fields: Array.isArray(s?.fields) ? s.fields.map((f) => ({ ...f, genres: Array.isArray(f.genres) ? f.genres : [] })) : [],
          category_ids: Array.isArray(s?.category_ids) ? s.category_ids : undefined,
        }))
        .catch((e) => {
          litSchemaCache = null
          throw e
        })
    }
    return litSchemaCache
  },
}

// Round 7 — the lighter row shape GET /admin/posts/all returns, for the
// news-list screen (potentially hundreds of rows at once).
export interface AdminPostListRow {
  id: number
  title: string
  status: 'draft' | 'pending' | 'publish' | 'future'
  rejected: boolean
  author: { id: number; name: string } | null
  views: number
  payment: number | null
  payment_status: 'pending' | 'approved' | null
  date?: string // round 10, if the backend sends it; created_at is post_date too
  date_floating?: boolean // round 13
  guest_author?: GuestAuthor | null // round 13
  created_at: string
  updated_at: string
  permalink: string | null
  thumb?: string | null // round 70
  categories?: string[] // round 70
}

// ---- Round 13: guest authors (অতিথি লেখক) ----

export interface GuestAuthor {
  name: string
  title: string
  photo_id: number
  photo_url: string | null
}

export interface GuestAuthorInput {
  name: string
  title: string
  photo_id: number
}

export interface SavedGuestAuthor extends GuestAuthor {
  id: string
}

export const GUEST_NAME_MAX = 80
export const GUEST_TITLE_MAX = 120

export const GuestAuthorsApi = {
  search: (search = '') =>
    request<SavedGuestAuthor[]>(`/admin/guest-authors${search.trim() ? `?search=${encodeURIComponent(search.trim())}` : ''}`),
  save: (data: GuestAuthorInput) =>
    request<SavedGuestAuthor>('/admin/guest-authors', { method: 'POST', body: data as unknown as Record<string, unknown> }),
  remove: (id: string) => request<{ ok: true }>(`/admin/guest-authors/${encodeURIComponent(id)}`, { method: 'DELETE' }),
}

export type PostListFilter = 'all' | 'publish' | 'future' | 'pending' | 'rejected' | 'draft'

export interface RevisionEntry {
  id: number
  author: string | null
  date: string
  title_diff: string
  excerpt_diff: string
  content_diff: string
}

// ---- Auth ----

export interface LoginSuccess {
  access_token: string
  expires_in: number
  user: Profile
}

// Round 12 — the theme requires a one-time code for this account: no tokens
// yet, the code was sent (email/SMS) and POST /auth/login/otp finishes the login.
export interface OtpChallenge {
  otp_required: true
  otp_token: string
  method: 'email' | 'sms'
  destination: string
  resend_after: number
  expires_in?: number
  message?: string
}

// Error codes after which the OTP step can't continue (back to the password step).
export const OTP_RESTART_CODES = new Set([
  'nros_otp_expired',
  'nros_otp_locked',
  'nros_otp_rate',
  'nros_otp_resend_limit',
  'nros_invalid_credentials',
  'nros_suspended',
])

export const AuthApi = {
  login: (identifier: string, password: string) =>
    request<LoginSuccess | OtpChallenge>('/auth/login', {
      method: 'POST',
      body: { identifier, password, app: 'publisher' },
      auth: false,
    }),
  loginOtp: (otp_token: string, code: string) =>
    request<LoginSuccess>('/auth/login/otp', {
      method: 'POST',
      body: { otp_token, code, app: 'publisher' },
      auth: false,
    }),
  resendOtp: (otp_token: string) =>
    request<Omit<OtpChallenge, 'otp_required'> & { ok: true }>('/auth/login/otp/resend', {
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

// ---- Profile picture ----

export const AvatarApi = {
  // Multipart field name is fixed on the backend: "nros_avatar".
  // r41: the photo is shrunk to 800 px first (a 6–12 MB phone photo was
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

// ---- Overview / analytics / finance ----

export const OverviewApi = {
  get: () => request<Overview>('/admin/overview'),
}

export const AnalyticsApi = {
  site: (range: AnalyticsRange = '7') =>
    request<{ totals: AnalyticsTotals; trend: AnalyticsTrendPoint[]; range: AnalyticsRange }>(
      `/admin/analytics?range=${range}`
    ),
}

// ---- Round 20: smart analytics (newsroom-os 1.5.0) ----

export type InsightPeriod = 'today' | 'yesterday' | '7d' | 'this_month' | 'last_month' | 'all'

export interface InsightCard {
  key: InsightPeriod
  label: string
  published: { news: number; video: number; total: number }
  views: number
  prev_published?: number
  prev_views?: number
}

export interface InsightKpi {
  period: InsightPeriod
  label: string
  views: number
  shares: number
  reactions: number
  comments: number
  published: number
  avg_views_per_news: number
  prev_views?: number
  prev_shares?: number
  prev_reactions?: number
  prev_comments?: number
  prev_published?: number
}

export interface InsightDay {
  stat_date: string
  views: number
  reactions: number
  shares: number
  comments: number
  published: number
}

export interface InsightTopPost {
  id: number
  title: string
  url: string
  type: string
  views: number
  lifetime: number
  shares: number
  author: string
  category: string
  date: string
  thumb: string
}

export interface InsightHealth {
  theme_metrics: boolean
  live: boolean
  cron_lag: number
  cron_disabled: boolean
  lists_last_run: number
  rescued_at: number
}

export interface Insights {
  generated_at: number
  timezone: string
  cards: InsightCard[]
  kpi: InsightKpi
  trend: InsightDay[]
  hourly: { today: number[]; yesterday: number[]; hour: number }
  top_posts: InsightTopPost[]
  categories: Array<{ id: number; name: string; published: number; views: number }>
  sources: Record<string, number>
  health: InsightHealth
}

export interface Realtime {
  supported: boolean
  enabled: boolean
  window: number
  now: number
  last30: number
  today: number
  views_this_hour: number
  devices: Record<string, number>
  sources: Record<string, number>
  pages: Array<{ id: number; title: string; url: string; n: number }>
  time: number
}

export type ReporterFilter = 'all' | 'active' | 'zero'

export interface ReporterRow {
  id: number
  name: string
  avatar: string
  role: string
  role_label: string
  division: string
  published: number
  videos: number
  pending: number
  views: number
  total: number
  last_published: string | null
}

export interface ReportersReport {
  period: { key: string; label: string; start: string; end: string }
  filter: ReporterFilter
  summary: { reporters: number; active: number; zero: number; published: number; videos: number; pending: number }
  items: ReporterRow[]
}

export const InsightsApi = {
  get: (period: InsightPeriod, range: 7 | 30 | 90) => request<Insights>(`/admin/insights?period=${period}&range=${range}`),
  realtime: () => request<Realtime>('/admin/realtime'),
  reporters: (period: InsightPeriod | 'date', filter: ReporterFilter, date?: string) =>
    request<ReportersReport>(`/admin/reporters?period=${period}&filter=${filter}${date ? `&date=${date}` : ''}`),
}

export interface FinanceSummary {
  by_type: Array<{ type: string; total: string; type_label?: string }>
  // Round 12 — pending (unconfirmed) post/video payments.
  pending_by_type?: Array<{ type: string; total: string; type_label?: string; count: number }>
  paid_out: number
  pending_withdraw: number
}

export const FinanceApi = {
  summary: () => request<FinanceSummary>('/admin/finance-summary'),
}

// ---- Editorial queue ----

export const QueueApi = {
  list: () => request<QueueItem[]>('/admin/queue'),
  approve: (id: number) => request<{ ok: true }>(`/admin/queue/${id}/approve`, { method: 'POST' }),
  reject: (id: number, reason: string) =>
    request<{ ok: true }>(`/admin/queue/${id}/reject`, { method: 'POST', body: { reason } }),
}

// ---- Applications (KYC onboarding) ----

export const ApplicationsApi = {
  list: (status?: string) => request<Application[]>(`/applications${status ? `?status=${status}` : ''}`),
  // Round 18: the KYC files are private (staff-only, bearer token), so they
  // are fetched with the token and opened from a blob URL.
  file: (id: number, field: string) => requestBlob(`/applications/${id}/files/${field}`),
  // r47: optional উপাধি set at approval ('' = the writer group's default)
  approve: (id: number, title = '') =>
    request<{ ok: true; user_id: number }>(`/applications/${id}/approve`, { method: 'POST', body: title ? { title } : {} }),
  reject: (id: number, reason: string) =>
    request<{ ok: true }>(`/applications/${id}/reject`, { method: 'POST', body: { reason } }),
}

// ---- Correspondents ----

export const CorrespondentsApi = {
  list: () => request<Correspondent[]>('/admin/correspondents'),
  detail: (id: number) => request<CorrespondentDetail>(`/admin/correspondents/${id}`),
  // Publisher-only: switches a correspondent's WP role to "editor" in place
  // (same user id, no separate Editor subdomain/app — see NROS_Admin_API's
  // docblock). They then sign in here at publisher.meeha.news instead of
  // at correspondent.meeha.news.
  promoteEditor: (id: number) => request<{ ok: true }>(`/admin/correspondents/${id}/promote-editor`, { method: 'POST' }),
  // r46 (newsroom-os 1.28.0): the পদবি under the reporter's name on the website
  setTitle: (id: number, title: string) => request<{ ok: true; title: string }>(`/admin/correspondents/${id}/title`, { method: 'POST', body: { title } }),
  // Publisher-only: sets (amount > 0) or clears (amount <= 0 / omitted) a
  // correspondent's optional fixed monthly salary. Takes effect from the
  // next payroll run onward.
  setSalary: (id: number, amount: number) =>
    request<{ ok: true; monthly_salary: number | null; salary_last_paid?: string }>(`/admin/correspondents/${id}/salary`, {
      method: 'POST',
      body: { amount },
    }),
  // Round 7: sets (amount > 0) or clears (amount <= 0 / omitted) a
  // correspondent's standing per-post rate — applied automatically (as a
  // pending payment) the next time one of their articles publishes with no
  // explicit per-post amount already set.
  setDefaultRate: (id: number, amount: number) =>
    request<{ ok: true; default_post_rate: number | null }>(`/admin/correspondents/${id}/default-rate`, {
      method: 'POST',
      body: { amount },
    }),
  // Round 12: the same, for this correspondent's uploaded video news.
  setDefaultVideoRate: (id: number, amount: number) =>
    request<{ ok: true; default_video_payment: number | null }>(`/admin/correspondents/${id}/default-video-rate`, {
      method: 'POST',
      body: { amount },
    }),
}

// ---- Withdrawals / ledger (finance-gated on the backend) ----

export const WithdrawalsApi = {
  list: (status?: string) => request<WithdrawRequest[]>(`/admin/withdraw-requests${status ? `?status=${status}` : ''}`),
  markPaid: (id: number, trx_id: string, note: string) =>
    request<{ ok: true }>(`/admin/withdraw-requests/${id}/mark-paid`, { method: 'POST', body: { trx_id, note } }),
  markProcessing: (id: number) => request<{ ok: true }>(`/admin/withdraw-requests/${id}/processing`, { method: 'POST' }),
  reject: (id: number, reason: string) =>
    request<{ ok: true }>(`/admin/withdraw-requests/${id}/reject`, { method: 'POST', body: { reason } }),
  addLedgerEntry: (user_id: number, type: string, amount: number, note: string) =>
    request<{ ok: true; id: number }>('/admin/ledger', { method: 'POST', body: { user_id, type, amount, note } }),
}

// ---- Ad clients ----

export const AdClientsApi = {
  list: () => request<AdClient[]>('/admin/ad-clients'),
  create: (data: {
    business_name: string
    contact_name?: string
    phone?: string
    whatsapp?: string
    address?: string
    referred_by?: number
    notes?: string
  }) => request<{ ok: true; id: number }>('/admin/ad-clients', { method: 'POST', body: data }),
  update: (id: number, data: Partial<Pick<AdClient, 'status' | 'notes'>>) =>
    request<{ ok: true }>(`/admin/ad-clients/${id}`, { method: 'PATCH', body: data as Record<string, unknown> }),
}

// ---- Investigations ----

export const InvestigationsApi = {
  list: (status?: string) => request<InvestigationCase[]>(`/admin/investigations${status ? `?status=${status}` : ''}`),
  open: (data: { correspondent_id: number; client_id?: number; summary: string }) =>
    request<{ ok: true; id: number }>('/admin/investigations', { method: 'POST', body: data }),
  resolve: (id: number, status: 'no_violation' | 'violation_confirmed', evidence_notes: string, resolution_notes: string) =>
    request<{ ok: true }>(`/admin/investigations/${id}/resolve`, {
      method: 'POST',
      body: { status, evidence_notes, resolution_notes },
    }),
}

// ---- Suspensions ----

export const SuspensionsApi = {
  list: (correspondent_id?: number) =>
    request<Suspension[]>(`/admin/suspensions${correspondent_id ? `?correspondent_id=${correspondent_id}` : ''}`),
  issue: (data: {
    correspondent_id: number
    type: SuspensionType
    duration: SuspensionDuration
    client_id?: number
    case_id?: number
    reason: string
  }) => request<{ ok: true; id: number }>('/admin/suspensions', { method: 'POST', body: data }),
  lift: (id: number) => request<{ ok: true }>(`/admin/suspensions/${id}/lift`, { method: 'POST' }),
  reviewAppeal: (id: number, verdict: 'upheld' | 'overturned') =>
    request<{ ok: true }>(`/admin/suspensions/${id}/review-appeal`, { method: 'POST', body: { verdict } }),
}

// ---- Users & roles (Publisher only) ----

export const UsersApi = {
  list: () => request<StaffUser[]>('/admin/users'),
  create: (data: { name: string; email: string; role: 'editor' | 'meeha_publisher' }) =>
    request<{ ok: true; user_id: number }>('/admin/users', { method: 'POST', body: data }),
  setRole: (id: number, role: 'editor' | 'meeha_publisher') =>
    request<{ ok: true }>(`/admin/users/${id}/role`, { method: 'POST', body: { role } }),
}

// ---- Categories (real WP taxonomy, for the post editor's category picker) ----

export const CategoriesApi = {
  list: () => request<Category[]>('/categories'),
}

// ---- Settings ----

export const SettingsApi = {
  get: () => request<Settings>('/admin/settings'),
  update: (data: Partial<Settings>) => request<{ ok: true }>('/admin/settings', { method: 'POST', body: data as Record<string, unknown> }),
}

// ---- Prompts (প্রোম্পট) ----
//
// GET /admin/prompts — every prompt, any staff role (Publisher manages;
// Editor views + copies only — enforced in the UI, since the backend's
// require_staff already allows both to read this).
// GET /prompts — role-filtered (used by PostEditor's title-adjacent
// dropdown and by the correspondent app), kept here too since the
// publisher-app's own editor also calls it.
export const PromptsApi = {
  listAll: (type?: PromptType) => request<Prompt[]>(`/admin/prompts${type ? `?type=${type}` : ''}`),
  listForViewer: (type?: PromptType) => request<Prompt[]>(`/prompts${type ? `?type=${type}` : ''}`),
  create: (data: PromptInput) => request<{ ok: true; id: number }>('/admin/prompts', { method: 'POST', body: data as Record<string, unknown> }),
  update: (id: number, data: PromptInput) =>
    request<{ ok: true }>(`/admin/prompts/${id}`, { method: 'PATCH', body: data as Record<string, unknown> }),
  remove: (id: number) => request<{ ok: true }>(`/admin/prompts/${id}`, { method: 'DELETE' }),
}

// ---- Round 19: উক্তি (the theme's quotes, post type meeha_photocard) ----
//
// GET/POST /admin/quotes, GET/PATCH/DELETE /admin/quotes/{id} (staff; delete
// needs the same delete_posts right as articles), GET/POST /admin/quote-types.
export type QuoteFrame = 'politics' | 'faith' | 'literature' | 'inspire' | 'history' | 'sports' | 'opinion'
export type QuoteStatus = 'publish' | 'draft'

export interface QuotePoll {
  enabled: boolean
  option_a: string
  option_b: string
  days: number
  total?: number | null
}

export interface Quote {
  id: number
  text: string
  speaker: string
  role: string
  source: string
  source_year: string
  year: string
  context: string
  type_id: number
  type_name: string
  frame: QuoteFrame
  photo_id: number
  photo_url: string
  status: string
  date: string
  modified: string
  author: string
  url: string
  /** r55 (site r57): the signed যাচাই link the card's corner QR opens */
  verify_url?: string
  poll: QuotePoll
}

export interface QuoteInput {
  text: string
  speaker: string
  role: string
  source: string
  source_year: string
  year: string
  context: string
  type_id: number
  photo_id: number
  status: QuoteStatus
  poll: QuotePoll
}

export interface QuoteType {
  id: number
  name: string
  frame: QuoteFrame
  count: number
}

export interface QuoteFrameInfo {
  id: QuoteFrame
  label: string
  swatch: string
}

export const QUOTE_TEXT_MAX = 600

// r49 — উক্তির ব্যক্তি: pick a speaker from the team, প্রোফাইল ডেস্ক or earlier quotes.
export interface QuotePerson {
  src: 'team' | 'crm' | 'past'
  id: number
  name: string
  role: string
  kind: string
  photo: string
  photo_id: number
  has_photo?: boolean
  restricted?: boolean
}

export const QuotePeopleApi = {
  search: (q: string, src: 'all' | 'team' | 'crm' | 'past' = 'all') =>
    request<{ team: QuotePerson[]; crm: QuotePerson[]; past: QuotePerson[]; crm_ok: boolean }>(
      `/admin/quotes/people?src=${src}${q ? `&q=${encodeURIComponent(q)}` : ''}`,
    ),
  crmPhoto: (id: number) => request<{ id: number; url: string }>('/admin/quotes/people/photo', { method: 'POST', body: { src: 'crm', id } }),
  toCrm: (body: { name: string; role: string; photo_id: number; category: string; force?: boolean }) =>
    request<{ ok: true; id: number; warning: string }>('/admin/quotes/people/to-crm', {
      method: 'POST',
      body: { ...body, force: body.force ? 1 : 0 },
    }),
}

export const QuotesApi = {
  list: (params: { search?: string; type?: number; status?: '' | QuoteStatus; page?: number }) => {
    const q = new URLSearchParams()
    if (params.search) q.set('search', params.search)
    if (params.type) q.set('type', String(params.type))
    if (params.status) q.set('status', params.status)
    if (params.page && params.page > 1) q.set('page', String(params.page))
    const qs = q.toString()
    return request<{ items: Quote[]; total: number; pages: number }>(`/admin/quotes${qs ? `?${qs}` : ''}`)
  },
  get: (id: number) => request<Quote>(`/admin/quotes/${id}`),
  create: (data: QuoteInput) => request<Quote>('/admin/quotes', { method: 'POST', body: data as unknown as Record<string, unknown> }),
  update: (id: number, data: QuoteInput) =>
    request<Quote>(`/admin/quotes/${id}`, { method: 'PATCH', body: data as unknown as Record<string, unknown> }),
  remove: (id: number) => request<{ ok: true }>(`/admin/quotes/${id}`, { method: 'DELETE' }),
  types: () => request<{ types: QuoteType[]; frames: QuoteFrameInfo[] }>('/admin/quote-types'),
  createType: (name: string, frame: QuoteFrame) =>
    request<QuoteType>('/admin/quote-types', { method: 'POST', body: { name, frame } }),
  /** r54 — the vote dashboard (counts only; no voter's details ever leave the server) */
  polls: (params: { days?: number; status?: '' | 'open' | 'closed'; type?: number; sort?: QuotePollSort; page?: number }) => {
    const q = new URLSearchParams()
    if (params.days) q.set('days', String(params.days))
    if (params.status) q.set('status', params.status)
    if (params.type) q.set('type', String(params.type))
    if (params.sort) q.set('sort', params.sort)
    if (params.page && params.page > 1) q.set('page', String(params.page))
    return request<QuotePollStats>(`/admin/quote-polls?${q.toString()}`)
  },
  /** r54 — the week's quotes for the round-up (published in the window or voted on in it) */
  weekly: (params: { end?: string; days?: number; sort?: 'votes' | 'views' | 'recent' }) => {
    const q = new URLSearchParams()
    if (params.end) q.set('end', params.end)
    if (params.days) q.set('days', String(params.days))
    if (params.sort) q.set('sort', params.sort)
    return request<QuoteWeekly>(`/admin/quotes/weekly?${q.toString()}`)
  },
}

export type QuotePollSort = 'votes' | 'recent' | 'range' | 'closing'

export interface QuoteStatItem {
  id: number
  text: string
  speaker: string
  role: string
  type_id: number
  type_name: string
  frame: QuoteFrame
  swatch: string
  photo_id: number
  photo_url: string
  status: string
  date: string
  url: string
  poll: {
    a: string
    b: string
    ca: number
    cb: number
    total: number
    /** votes inside the asked window */
    window: number
    ends_at: string
    closed: boolean
  } | null
  reach: { views: number; downloads: number; shares: number }
  /** weekly only */
  week_votes?: number
  in_week?: boolean
}

export interface QuotePollStats {
  days: number
  since: string
  totals: { polls: number; open: number; closed: number; votes: number; votes_window: number; no_votes: number; voters: number }
  daily: { date: string; votes: number }[]
  hourly: number[]
  by_type: { type_id: number; name: string; swatch: string; polls: number; votes: number; window: number }[]
  items: QuoteStatItem[]
  total: number
  pages: number
}

export interface QuoteWeekly {
  from: string
  to: string
  days: number
  items: QuoteStatItem[]
  total: number
}

// ---- Media (image upload + alt/caption) ----

export const MediaApi = {
  // Round 18: the photo is shrunk in the browser first (a 3–12 MB phone
  // photo on slow data used to end in "সার্ভারের সাথে সংযোগ করা যায়নি"), then
  // sent with real progress and a stall timeout instead of a fixed 120 s
  // one, and a dropped connection is retried once automatically.
  upload: async (file: File, extra?: { alt?: string; caption?: string }, onProgress?: (p: UploadProgress) => void) => {
    const small = await compressImageForUpload(file)
    const form = new FormData()
    form.append('nros_media', small)
    if (extra?.alt) form.append('alt', extra.alt)
    if (extra?.caption) form.append('caption', extra.caption)
    type Uploaded = { id: number; url: string; alt: string; caption: string }
    try {
      return await uploadWithProgress<Uploaded>('/media', form, { onProgress })
    } catch (err) {
      if (!(err instanceof ApiError) || (err.kind !== 'network' && err.kind !== 'timeout')) throw err
      await sleep(2500)
      return uploadWithProgress<Uploaded>('/media', form, { onProgress })
    }
  },
  updateMeta: (id: number, data: { alt?: string; caption?: string }) =>
    request<{ id: number; alt: string; caption: string }>(`/media/${id}`, {
      method: 'PATCH',
      body: data as Record<string, unknown>,
    }),
  // Round 9 follow-up 5 — recent article images for the gallery picker
  // (20 per page, never beyond the 50 most recent; staff only).
  // Round 18: `search` finds older images too — by the image's own title,
  // caption, alt text or file name, or the headline of the post using it.
  library: (offset = 0, search = '') =>
    request<{ items: LibraryImage[]; has_more: boolean; total?: number }>(
      `/admin/media?offset=${offset}${search ? `&search=${encodeURIComponent(search)}` : ''}`,
    ),
  // Round 10 — video upload with real progress (multipart field "nros_video").
  uploadVideo: (file: File, onProgress?: (p: UploadProgress) => void, signal?: AbortSignal) => {
    const form = new FormData()
    form.append('nros_video', file)
    return uploadWithProgress<{ id: number; url: string; mime: string; size: number }>('/media/video', form, {
      onProgress,
      signal,
    })
  },
  videoLimits: () => request<{ max_bytes: number; allowed_mimes?: string[]; resumable?: { max_bytes: number; chunk_size: number } }>('/media/video-limits'),
  /**
   * Round 27 — resumable upload in pieces (newsroom-os 1.13.0+). A failed
   * piece is retried (after asking the server what it has) instead of the
   * whole file, and it waits for the connection to come back. Falls back to
   * the single-request upload on an older plugin.
   */
  uploadResumable: (file: File, opts: ResumableOpts = {}) => uploadResumable(file, opts),
}

export interface LibraryImage {
  id: number
  url: string
  thumb: string
  alt: string
  caption: string
  title: string
  date: string
}

// ---- Staff's own posts (Editor/Publisher write + full-edit any article) ----

export interface AdminPostInput {
  title?: string
  content?: string
  excerpt?: string
  ai_summary?: string
  status?: 'draft' | 'pending' | 'publish'
  category_id?: number
  slug?: string
  seo_title?: string
  seo_description?: string
  focus_keyword?: string
  topic?: string
  division?: string
  district?: string
  upazila?: string
  // Round 12
  tags?: string[]
  area?: PostArea
  flags?: Partial<PostFlags>
  glance_text?: string
  lit?: Record<string, string>
  // Plugin 1.12.0 — দেশচিত্র counts ({} clears them).
  dc?: Record<string, number>
  factcheck?: FactcheckFields
  // Round 10 — PATCH only, and only when profile.can allows it.
  date?: string // 'YYYY-MM-DD HH:MM:SS', site time; future → scheduled
  author_id?: number
  // Round 13 — null removes the guest byline; same permission as author_id.
  guest_author?: GuestAuthorInput | null
  save_guest_author?: boolean
}

export const AdminPostsApi = {
  create: (data: AdminPostInput) => request<AdminPost>('/admin/posts', { method: 'POST', body: data as Record<string, unknown> }),
  listMine: () => request<AdminPost[]>('/admin/posts/mine'),
  get: (id: number) => request<AdminPost>(`/admin/posts/${id}`),
  update: (id: number, data: AdminPostInput) =>
    request<AdminPost>(`/admin/posts/${id}`, { method: 'PATCH', body: data as Record<string, unknown> }),
  setFeaturedImage: (id: number, attachmentId: number, extra?: { alt?: string; caption?: string }) =>
    request<AdminPost>(`/admin/posts/${id}/featured-image`, {
      method: 'POST',
      body: { attachment_id: attachmentId, ...extra } as Record<string, unknown>,
    }),
  // Publisher-only: sets (amount > 0) or clears (amount <= 0) this one
  // article's flat payment. Independent of, and stacks with, any view-tier
  // bonus the same post earns automatically.
  setPayment: (id: number, amount: number) =>
    request<{ ok: true; amount: number | null; payment_status: 'approved' }>(`/admin/posts/${id}/payment`, {
      method: 'POST',
      body: { amount },
    }),
  // Round 7: confirms an auto-applied default-rate payment (status
  // 'pending') WITHOUT changing its amount, moving it into the
  // correspondent's available balance.
  confirmPayment: (id: number) =>
    request<{ ok: true; amount: number | null; payment_status: 'approved' }>(`/admin/posts/${id}/payment/confirm`, {
      method: 'POST',
    }),
  getRevisions: (id: number) => request<RevisionEntry[]>(`/admin/posts/${id}/revisions`),
  // Round 10 — moves the post to the trash (restorable from wp-admin).
  remove: (id: number) => request<{ ok: true }>(`/admin/posts/${id}`, { method: 'DELETE' }),
}

// ---- Round 10: authors (author picker for posts + videos) ----

export const AuthorsApi = {
  search: (search = '') =>
    request<AuthorOption[]>(`/admin/authors${search.trim() ? `?search=${encodeURIComponent(search.trim())}` : ''}`),
}

// ---- Round 10: video news (meeha_video) ----

export type VideoStatus = 'draft' | 'pending' | 'publish' | 'future'
export type VideoSource = 'upload' | 'youtube'
export type VideoOrientation = 'portrait' | 'landscape'
export type VideoListFilter = 'all' | 'publish' | 'pending' | 'draft'

export interface Video {
  id: number
  title: string
  excerpt: string
  slug: string
  status: VideoStatus
  link: string
  date: string // post_date 'YYYY-MM-DD HH:MM:SS' (site time)
  date_floating?: boolean // round 13: draft/pending without a set date
  modified: string
  author: { id: number; name: string; avatar: string }
  source: VideoSource
  video_url: string
  video_attachment_id: number | null
  // r46 (newsroom-os 1.28.0) — the full-quality original of the main file
  // (the main file may be a quick 720p copy; this arrives later, in background).
  hd_attachment_id?: number | null
  hd_url?: string | null
  // r56 (site r58, newsroom-os 1.38.0) — where the HD stands while it is not here yet
  hd_state?: HdState | null
  // r46 — every footage clip the correspondent sent, in order (only when >1).
  footage?: VideoFootage[]
  youtube_id: string | null
  orientation: VideoOrientation
  duration: number | null
  thumbnail: string | null
  thumbnail_id: number | null
  category_id: number | null
  seo: Seo
  stats: { views: number; likes: number; comments: number; shares: number }
  rejected: boolean
  reject_reason: string | null
  // Round 12 — per-video payment (correspondents' uploaded videos), same
  // semantics as an article's: 'pending' = auto-applied default rate.
  payment?: number | null
  payment_status?: 'pending' | 'approved' | null
  // Round 21 — set when the current file was made in the video editor.
  edit?: VideoEditInfo | null
}

/**
 * r56 (site r58) — an HD original on its way from a correspondent's phone.
 * phone: waiting on the phone · wifi: waiting for Wi-Fi · sending: pieces arriving ·
 * done · cancelled: removed on the phone · failed: the server refused it.
 */
export interface HdState {
  state: 'phone' | 'wifi' | 'sending' | 'done' | 'cancelled' | 'failed'
  size: number
  received: number
  percent: number
  seen: string | null
  /** seconds since the phone last said anything about it */
  seen_ago: number | null
  started: string | null
  note: string
}

export interface VideoFootage {
  id: number
  url: string
  hd_id: number | null
  hd_url: string | null
  hd_state?: HdState | null
  mime: string
  size: number
  name: string
}

export interface VideoEditInfo {
  original_attachment_id: number
  original_url: string
  config: Record<string, unknown> | null
}

export interface VideoInput {
  title?: string
  excerpt?: string
  slug?: string
  source?: VideoSource
  video_attachment_id?: number
  video_url?: string
  // r46 — the footage clips, in order (omit to leave them unchanged)
  footage_ids?: number[]
  thumbnail_id?: number | null
  category_id?: number | null
  orientation?: VideoOrientation
  duration?: number | null
  seo?: { title?: string; description?: string; focus_keyword?: string }
  status?: 'draft' | 'pending' | 'publish'
  date?: string // staff only, 'YYYY-MM-DD HH:MM:SS'
  author_id?: number // staff only
  // Round 21 — staff only: record (or with null, forget) a video-editor edit.
  edit?: { original_attachment_id: number; config: Record<string, unknown> } | null
}

export const AdminVideosApi = {
  list: (status: VideoListFilter = 'all') => request<Video[]>(`/admin/videos?status=${status}`),
  get: (id: number) => request<Video>(`/admin/videos/${id}`),
  create: (data: VideoInput) => request<Video>('/admin/videos', { method: 'POST', body: data as Record<string, unknown> }),
  update: (id: number, data: VideoInput) =>
    request<Video>(`/admin/videos/${id}`, { method: 'PATCH', body: data as Record<string, unknown> }),
  reject: (id: number, reason: string) =>
    request<Video>(`/admin/videos/${id}/reject`, { method: 'POST', body: { reason } }),
  /** r56 (site r58): a notice to the correspondent's phone to send the waiting HD now. */
  hdNudge: (id: number) => request<{ sent: boolean; devices: number }>(`/admin/videos/${id}/hd-nudge`, { method: 'POST' }),
  remove: (id: number) => request<{ ok: true }>(`/admin/videos/${id}`, { method: 'DELETE' }),
  // Round 12 — Publisher-only, mirroring AdminPostsApi.setPayment/confirmPayment.
  setPayment: (id: number, amount: number) =>
    request<{ ok: true; amount: number | null; payment_status: 'approved' | null }>(`/admin/videos/${id}/payment`, {
      method: 'POST',
      body: { amount },
    }),
  confirmPayment: (id: number) =>
    request<{ ok: true; amount: number | null; payment_status: 'approved' }>(`/admin/videos/${id}/payment/confirm`, {
      method: 'POST',
    }),
}

// ---- All posts (news list — every author, filterable by status) ----

/** Round 70 — filters of the news list (plugin 1.44.0; an older one ignores them and answers without `filters`). */
export interface PostListQuery {
  search?: string
  /** '1' = look inside the article text too */
  body?: string
  category?: string
  author?: string
  /** Y-m-d, both days included */
  from?: string
  to?: string
  photo?: 'yes' | 'no'
  pay?: 'none' | 'pending' | 'approved'
  sort?: 'old' | 'updated' | 'views'
}

export const PostsApi = {
  listAll: (filter: PostListFilter = 'all', page = 1, q: PostListQuery = {}) => {
    const p = new URLSearchParams({ filter, page: String(page) })
    for (const [k, v] of Object.entries(q)) if (v) p.set(k, String(v))
    return request<{ items: AdminPostListRow[]; total: number; pages: number; filters?: boolean }>(`/admin/posts/all?${p}`)
  },
}

// ---- Round 21: video editor (ভিডিও এডিট) ----

export interface LibraryVideo {
  id: number
  url: string
  title: string
  mime: string
  size: number
  duration: number | null
  width: number | null
  height: number | null
  thumb: string | null
  date: string
  is_ad: boolean
  edited_from: number | null
}

export interface VideoKitRef {
  id: number
  url: string
  title: string
  duration?: number | null
}

export interface VideoKitPreset {
  id: string
  name: string
  config: Record<string, unknown>
}

export interface VideoKit {
  logo: VideoKitRef | null
  intro: VideoKitRef | null
  outro: VideoKitRef | null
  website: string
  ticker: string
  ad_text: string
  presets: VideoKitPreset[]
  /** Round 23: saved name plates (guests, officials). */
  people: VideoKitPerson[]
  /** Round 23: every correspondent, as a ready name plate. */
  reporters: (VideoKitPerson & { id: number })[]
}

export interface VideoKitPerson {
  name: string
  role: string
}

export interface VideoKitInput {
  logo_id?: number
  intro_id?: number
  outro_id?: number
  website?: string
  ticker?: string
  ad_text?: string
}

export const VideoKitApi = {
  get: () => request<VideoKit>('/admin/video-kit'),
  save: (data: VideoKitInput) => request<VideoKit>('/admin/video-kit', { method: 'POST', body: data as Record<string, unknown> }),
  savePeople: (people: VideoKitPerson[]) =>
    request<VideoKit>('/admin/video-kit/people', { method: 'POST', body: { people } as unknown as Record<string, unknown> }),
  savePresets: (presets: VideoKitPreset[]) =>
    request<VideoKit>('/admin/video-kit/presets', { method: 'POST', body: { presets } as unknown as Record<string, unknown> }),
  library: (offset = 0, search = '', adsOnly = false) =>
    request<{ items: LibraryVideo[]; has_more: boolean; total: number }>(
      `/admin/media/videos?offset=${offset}${search ? `&search=${encodeURIComponent(search)}` : ''}${adsOnly ? '&ads=1' : ''}`,
    ),
  updateVideo: (id: number, data: { is_ad?: boolean; title?: string }) =>
    request<LibraryVideo>(`/admin/media/videos/${id}`, { method: 'PATCH', body: data as Record<string, unknown> }),
}

/**
 * Downloads a library file (video or image) through the API, with progress
 * — the editor needs the bytes from the same origin rules as the API (the
 * uploads folder itself sends no CORS headers). No overall timeout: only a
 * stall (no bytes for 60 s) fails it.
 */
export async function downloadMediaFile(id: number, onProgress?: (loaded: number, total: number) => void, signal?: AbortSignal): Promise<Blob> {
  const chunks: Uint8Array[] = []
  const type = await streamMediaFile(id, async (c) => void chunks.push(c), onProgress, signal)
  return new Blob(chunks as BlobPart[], { type })
}

/**
 * r66 (ভিডিও স্টুডিও): the same download handed over piece by piece, so a 2 GB video goes to the
 * disk without ever sitting in memory. Resolves with the file's type; fails if bytes are missing.
 */
export async function streamMediaFile(
  id: number,
  write: (chunk: Uint8Array) => Promise<void>,
  onProgress?: (loaded: number, total: number) => void,
  signal?: AbortSignal,
): Promise<string> {
  const path = `/admin/media/${id}/file`
  const attempt = async (): Promise<Response> => {
    try {
      return await fetch(`${API_BASE}${path}`, {
        headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
        credentials: 'include',
        signal,
      })
    } catch (err) {
      if (signal?.aborted) throw new ApiError('বাতিল করা হয়েছে।', 0, UPLOAD_ABORTED_CODE, 'client', path)
      throw connectionError(err, path)
    }
  }
  let res = await attempt()
  if (res.status === 401 && (await refreshOnce()) === 'ok') res = await attempt()
  if (!res.ok) {
    const text = await res.text().catch(() => '')
    return parseReply<never>(res.status, text, path)
  }
  const total = Number(res.headers.get('Content-Length')) || 0
  const type = res.headers.get('Content-Type') || 'application/octet-stream'
  if (!res.body) {
    const all = new Uint8Array(await res.arrayBuffer())
    await write(all)
    onProgress?.(all.byteLength, all.byteLength)
    return type
  }
  const reader = res.body.getReader()
  let loaded = 0
  let writeError: unknown = null
  let stall: ReturnType<typeof setTimeout> | null = null
  const arm = () => {
    if (stall) clearTimeout(stall)
    stall = setTimeout(() => reader.cancel('stall').catch(() => undefined), 60_000)
  }
  try {
    arm()
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      try {
        await write(value)
      } catch (err) {
        // the disk, not the line: say what it was
        writeError = err
        throw err
      }
      loaded += value.byteLength
      onProgress?.(loaded, total)
      arm()
    }
  } catch (err) {
    if (writeError) {
      reader.cancel().catch(() => undefined)
      throw writeError
    }
    if (signal?.aborted) throw new ApiError('বাতিল করা হয়েছে।', 0, UPLOAD_ABORTED_CODE, 'client', path)
    throw connectionError(err, path)
  } finally {
    if (stall) clearTimeout(stall)
  }
  if (total && loaded < total) throw new ApiError('ফাইল পুরোটা নামানো যায়নি — সংযোগ দেখে আবার চেষ্টা করুন।', 0, 'nros_network', 'network', path)
  return type
}

/** r66 — ভিডিও স্টুডিও: backups of projects. Only the recipe (a few KB), never a video. */
export interface StudioBackup {
  pid: string
  name: string
  updated: string
  bytes: number
}
export const StudioProjectsApi = {
  list: () => request<{ items: StudioBackup[] }>('/admin/studio/projects'),
  get: (pid: string) => request<StudioBackup & { data: unknown }>(`/admin/studio/projects/${pid}`),
  save: (pid: string, name: string, data: unknown) => request<{ ok: true; updated: string }>(`/admin/studio/projects/${pid}`, { method: 'POST', body: { name, data } }),
  remove: (pid: string) => request<{ ok: true }>(`/admin/studio/projects/${pid}`, { method: 'DELETE' }),
}

// ---- Round 24: ফটোকার্ড স্টুডিও (theme studio, bridged by newsroom-os 1.8.0) ----

export interface CardDates {
  weekday: string
  gregorian: string
  bangla: string
  hijri: string
}

export interface CardFrame {
  id: string
  type: string
  size: string
  label: string
  url: string
  alpha: boolean
  by: string
  date: string
  can_delete: boolean
  readymade: boolean
  warning?: string
}

export interface CardAd {
  id: string
  label: string
  url: string
}

export interface CardTypeInfo {
  label: string
  presets: Record<string, string>
  photo: boolean
  ad: boolean
}

export interface StudioConfig {
  types: Record<string, CardTypeInfo>
  sizes: Record<string, string>
  frames: CardFrame[]
  canUpload: boolean
  canManage: boolean
  canSave: boolean
  ads: CardAd[]
  adDefault: boolean
  today: string
  now: string
  dates: CardDates
  hijriOffset: number
  titles: string[]
  condPre: string[]
  defaults: Record<string, string>
  categories: { id: number; name: string; color: string }[]
  quoteFrames: Record<string, string>
  maxBytes: number
  days: { title: string; subtitle: string; theme: string; message: string }[]
  newsDefault: string
  litLabel: string
  storyCta: string
}

export interface CardsLogo {
  mode: 'vector' | 'image'
  url?: string
  fallback?: string
  light?: { url: string; fallback?: string }
}

export interface PhotocardKit {
  studio: boolean
  theme_version: string
  /** Theme 2.4.3+: the site's own "ফটোকার্ড ডাউনলোড" uses the saved photo position. */
  focus_sync: boolean
  site: string
  cards?: {
    logo: CardsLogo
    brand?: { primary: string; accent: string }
    newsDefault?: string
    watermark?: string
    cta?: string
    storyCta?: string
    /** r55.1 (site r57.1): width of the যাচাই QR plate on a 1080 card */
    qrSize?: number
  }
  studio_config?: StudioConfig
  /** newsroom-os 1.9.0: what the built-in Meeha house ads print. */
  house?: {
    social: [string, string, string][]
    campus: { title: string; url: string }
  }
}

/** Round 25: one file of the ad gallery (images, GIFs, videos kept as ads). */
export interface CardAdItem {
  id: number
  url: string
  thumb: string
  title: string
  mime: string
  kind: 'image' | 'gif' | 'video'
  width: number | null
  height: number | null
  date: string
}

export interface CardFocus {
  x: number
  y: number
  zoom: number
}

export interface CardImage {
  id: number
  url: string
  thumb: string
  width: number | null
  height: number | null
  alt: string
  caption: string
  featured: boolean
  focus: CardFocus | null
}

export interface CardQuote {
  id: number
  text: string
  speaker: string
  role: string
  type_label: string
  frame: string
  photo: string
  year: string
  /** r55 (site r57): the signed যাচাই link drawn as the card's corner QR ('' = none) */
  verify_url?: string
}

export interface CardSource {
  id: number
  post_type: string
  type: string
  status: string
  title: string
  author_name: string
  author_title: string
  author_photo: string
  category: string
  category_id: number
  category_color: string
  kicker: string
  permalink: string
  image: string
  image_id: number
  excerpt: string
  summary: string
  date: string
  date_short: string
  time: string
  is_breaking: boolean
  /** r55 (site r57): the card's যাচাই QR link, hashtags from the সারাংশ, and "ক্যাপশন কপি" (title + hashtags) */
  verify_url?: string
  hashtags?: string[]
  caption?: string
  quote?: CardQuote
  lit_genre?: string
  lit_label?: string
  lit_writer?: string
  poem_lines?: string[]
  lit_excerpt?: string
  images: CardImage[]
}

export interface CardRecent {
  id: number
  title: string
  date: string
  thumb: string
  category: string
  type: string
}

export interface MadeCard {
  id: number
  url: string
  thumb: string
  type: string
  title: string
  post_id: number | null
  by: string
  date: string
}

export interface CardQrSettings {
  size: number
  min: number
  max: number
  default: number
  /** false: the site's theme is older than 2.8.10 and cannot store the size */
  theme: boolean
}
export const PhotocardApi = {
  kit: () => request<PhotocardKit>('/admin/photocard/kit'),
  /** r55.1 (site r57.1): the যাচাই QR's size — read by all, set by the publisher */
  qrSettings: () => request<CardQrSettings>('/admin/photocard/qr-settings'),
  saveQrSettings: (size: number) => request<CardQrSettings>('/admin/photocard/qr-settings', { method: 'POST', body: { size } }),
  source: (post: string | number) => request<CardSource>(`/admin/photocard/source?post=${encodeURIComponent(String(post))}`),
  recent: (offset = 0, search = '') =>
    request<{ items: CardRecent[]; per: number; more: boolean }>(
      `/admin/photocard/recent?offset=${offset}${search ? `&search=${encodeURIComponent(search)}` : ''}`,
    ),
  quotes: (search = '', page = 1) =>
    request<{ items: CardQuote[]; total: number; pages: number }>(
      `/admin/photocard/quotes?page=${page}${search ? `&search=${encodeURIComponent(search)}` : ''}`,
    ),
  dates: (d: string, offset: number) => request<CardDates>(`/admin/photocard/dates?d=${encodeURIComponent(d)}&offset=${offset}`),
  /** The bytes of one of the site's images (the canvas needs them same-origin). */
  imageById: (id: number, size = 'large') => requestBlob(`/admin/photocard/file?id=${id}&size=${encodeURIComponent(size)}`),
  imageByUrl: (url: string) => requestBlob(`/admin/photocard/file?url=${encodeURIComponent(url)}`),
  saveFocus: (attachmentId: number, f: CardFocus) =>
    request<{ ok: true; focus: CardFocus | null }>('/admin/photocard/focus', {
      method: 'POST',
      body: { attachment_id: attachmentId, x: f.x, y: f.y, zoom: f.zoom },
    }),
  save: (blob: Blob, filename: string, data: { type: string; title: string; alt?: string; post_id?: number }) => {
    const form = new FormData()
    form.append('file', blob, filename)
    form.append('type', data.type)
    form.append('title', data.title)
    if (data.alt) form.append('alt', data.alt)
    if (data.post_id) form.append('post_id', String(data.post_id))
    return request<MadeCard>('/admin/photocard/save', { method: 'POST', body: form })
  },
  made: (page = 1, type = '') => request<{ items: MadeCard[]; total: number; pages: number }>(`/admin/photocard/made?page=${page}${type ? `&type=${type}` : ''}`),
  uploadFrame: (file: File, data: { type: string; size: string; label: string }) => {
    const form = new FormData()
    form.append('file', file, file.name)
    form.append('type', data.type)
    form.append('size', data.size)
    form.append('label', data.label)
    return request<CardFrame>('/admin/photocard/frames', { method: 'POST', body: form })
  },
  ads: (offset = 0, search = '') =>
    request<{ items: CardAdItem[]; has_more: boolean; total: number }>(
      `/admin/photocard/ads?offset=${offset}${search ? `&search=${encodeURIComponent(search)}` : ''}`,
    ),
  uploadAd: (file: File, title: string) => {
    const form = new FormData()
    form.append('file', file, file.name)
    form.append('title', title)
    return request<CardAdItem>('/admin/photocard/ads', { method: 'POST', body: form })
  },
  markAd: (id: number, isAd: boolean) => request<CardAdItem>(`/admin/photocard/ads/${id}`, { method: 'POST', body: { is_ad: isAd } }),
  deleteFrame: (id: string) => request<{ deleted: true }>(`/admin/photocard/frames/${encodeURIComponent(id)}`, { method: 'DELETE' }),
}

// ---- 1.11.0: live posts (লাইভ ইভেন্ট / অপরাধ তদন্ত লাইভ) ----

export type LiveType = 'event' | 'investigation'
export type LiveStatus = 'live' | 'paused' | 'ended'
export type LiveKind = 'update' | 'key' | 'breaking' | 'statement' | 'score' | 'document' | 'evidence' | 'milestone'
export interface LiveFact { label: string; value: string }
export interface LivePerson { name: string; role: string; status: string; share: number; note: string; photo: number }
export interface LiveVictim { name: string; age: string; detail: string; photo: number }
export interface LivePoint { text: string; weight: number }
export interface LiveConfig {
  type: LiveType
  status: LiveStatus
  started: number
  ended: number
  reporters: number[]
  moderate: boolean
  facts: LiveFact[]
  board: { on: boolean; a_name: string; a_score: string; b_name: string; b_score: string; note: string }
  case: {
    state: 'open' | 'stalled' | 'closed'
    stage: 'filed' | 'investigating' | 'arrests' | 'chargesheet' | 'trial' | 'verdict'
    case_no: string
    filed: string
    incident: string
    place: string
    summary: string
    victims: LiveVictim[]
    people: LivePerson[]
    show_share: boolean
    strengths: LivePoint[]
    weaknesses: LivePoint[]
    disclaimer: string
  }
}
export interface LivePostRow {
  id: number
  title: string
  link: string
  post_status: string
  type: LiveType
  status: LiveStatus
  started: number
  last: number
  count: number
  pending: number
  thumb: string
  reporters: number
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
  config: LiveConfig
  entries: LiveEntry[]
  reporters: { id: number; name: string }[]
  photos: Record<string, string>
  can_manage: boolean
  me: number
  kinds: { id: LiveKind; label: string; for: 'both' | 'event' | 'investigation' }[]
  default_disclaimer: string
}
export interface LiveEntryInput {
  title?: string
  content?: string
  kind?: LiveKind
  pinned?: boolean
  source?: string
  status?: 'publish' | 'pending'
  time?: number
}
export interface LiveCandidate { id: number; title: string; status: string; date: number; thumb: string; is_live: boolean }

export const LiveApi = {
  list: () => request<{ items: LivePostRow[] }>('/live'),
  get: (id: number) => request<LiveDetail>(`/live/${id}`),
  addEntry: (id: number, data: LiveEntryInput) =>
    request<LiveEntry>(`/live/${id}/entries`, { method: 'POST', body: data as Record<string, unknown> }),
  editEntry: (id: number, eid: number, data: LiveEntryInput) =>
    request<LiveEntry>(`/live/${id}/entries/${eid}`, { method: 'PATCH', body: data as Record<string, unknown> }),
  removeEntry: (id: number, eid: number) => request<{ ok: true }>(`/live/${id}/entries/${eid}`, { method: 'DELETE' }),
  save: (id: number, data: Partial<LiveConfig>) =>
    request<LiveDetail>(`/admin/live/${id}`, { method: 'POST', body: data as unknown as Record<string, unknown> }),
  disable: (id: number) => request<{ ok: true }>(`/admin/live/${id}`, { method: 'DELETE' }),
  candidates: (search = '') =>
    request<{ items: LiveCandidate[] }>(`/admin/live-candidates?search=${encodeURIComponent(search)}`),
}

// ---- দেশচিত্র (theme 2.4.7 + plugin 1.10.0): the national daily-figures sheet ----
// GET/POST/DELETE /admin/deshchitro — the theme stores and validates; the plugin only proxies (staff only).
export type DcTone = 'bad' | 'warn' | 'good' | 'info'
export interface DcIndicator { key: string; label: string; short: string; icon: string; tone: DcTone; on: number }
export interface DcEconomy { key: string; label: string; group: string; unit: string; dec: number; good: '' | 'up' | 'down'; code: string; on: number }
export interface DcHighlight { t: string; u: string; d: string }
export interface DcData {
  inc: Record<string, Record<string, number>>
  unk: Record<string, number>
  notes: Record<string, string>
  eco: Record<string, number>
  hl: DcHighlight[]
  summary: string
  sources: string
}
export interface DcNews { id: number; title: string; url: string; d: string; tags: string[]; time: string; c?: Record<string, number> }
// Theme 2.4.9: Meeha's own posts that carry দেশচিত্র counts for the day (district from the post's area).
export interface DcMeehaPost { id: number; title: string; url: string; day: string; time: string; d: string; dn: string; up: string; c: Record<string, number>; img: string }
export interface DcMeeha {
  inc: Record<string, Record<string, number>>
  unk: Record<string, number>
  tot: Record<string, number>
  n: number
  posts: DcMeehaPost[]
}
/** GET /admin/deshchitro/fields (plugin 1.12.0) — the দেশচিত্র box under the news editor. */
export interface DcFields {
  available: boolean
  indicators: Pick<DcIndicator, 'key' | 'label' | 'short' | 'icon' | 'tone'>[]
  keywords: Record<string, string>
  live?: boolean
  pageUrl?: string
}
export interface DcSheet {
  day: string
  today: string
  label: string
  exists: boolean
  status: 'draft' | 'publish'
  data: DcData
  updatedAt: string
  updatedBy: string
  prevEco: Record<string, number>
  prevDay: string
  month: Record<string, 'draft' | 'publish'>
  indicators: DcIndicator[]
  economy: DcEconomy[]
  ecoGroups: Record<string, string>
  geo: { districts: Record<string, [string, string]>; divisions: Record<string, string> }
  news: DcNews[]
  pageUrl: string
  meeha?: DcMeeha
}

const dcObj = <T,>(v: unknown): T => (v && typeof v === 'object' && !Array.isArray(v) ? v : {}) as T
/** PHP sends empty maps as [] — turn them into objects so keys survive JSON. */
function dcNormalize(s: DcSheet): DcSheet {
  const d = s.data
  d.inc = dcObj(d.inc)
  Object.keys(d.inc).forEach((k) => { d.inc[k] = dcObj(d.inc[k]) })
  d.unk = dcObj(d.unk)
  d.notes = dcObj(d.notes)
  d.eco = dcObj(d.eco)
  d.hl = Array.isArray(d.hl) ? d.hl : []
  s.prevEco = dcObj(s.prevEco)
  s.month = dcObj(s.month)
  if (s.meeha) {
    const m = s.meeha
    m.inc = dcObj(m.inc)
    Object.keys(m.inc).forEach((k) => { m.inc[k] = dcObj(m.inc[k]) })
    m.unk = dcObj(m.unk)
    m.tot = dcObj(m.tot)
    m.posts = (Array.isArray(m.posts) ? m.posts : []).map((p) => ({ ...p, c: dcObj(p.c) }))
  }
  s.news = (Array.isArray(s.news) ? s.news : []).map((n) => ({ ...n, c: dcObj(n.c) }))
  return s
}

// ---- r51 (theme 2.8.1 + plugin 1.33.0): "মিহার চোখে দেশচিত্র" — built every night from Meeha's own posts ----
export interface DcAutoIndicator extends DcIndicator { kw: string }
export interface DcAutoEconomy extends DcEconomy { feed: string; pick: string; live: number | null; liveAt: string; liveErr: string }
export interface DcBackfill { from: string; to: string; next: string; done: number; total: number; counted: number; started: string; ended: string }
export interface DcAutoStatus {
  available: boolean
  auto: number
  live: number
  pageUrl: string
  yesterday: string
  last: string
  next: string
  days: { day: string; label: string; at: string; n: number }[]
  todayCount: number
  todayTot: Record<string, number>
  backfill: DcBackfill | null
  backup: { where: string; rows: number; at: string } | null
  indicators: DcAutoIndicator[]
  economy: DcAutoEconomy[]
  icons: Record<string, string>
  tones: Record<string, string>
  groups: Record<string, string>
}
export interface DcFeedTest { ok: boolean; value?: number; err?: string; near?: string; sample?: string }
function dcAutoNormalize(s: DcAutoStatus): DcAutoStatus {
  s.todayTot = dcObj(s.todayTot)
  s.days = Array.isArray(s.days) ? s.days : []
  s.indicators = (Array.isArray(s.indicators) ? s.indicators : []).map((r) => ({ ...r, kw: r.kw || '' }))
  s.economy = (Array.isArray(s.economy) ? s.economy : []).map((r) => ({ ...r, feed: r.feed || '', pick: r.pick || '' }))
  s.icons = dcObj(s.icons)
  s.tones = dcObj(s.tones)
  s.groups = dcObj(s.groups)
  s.backfill = s.backfill && typeof s.backfill === 'object' && !Array.isArray(s.backfill) ? s.backfill : null
  return s
}
export const DeshchitroAutoApi = {
  status: () => request<DcAutoStatus>('/admin/deshchitro/auto').then(dcAutoNormalize),
  save: (body: { indicators?: DcAutoIndicator[]; economy?: DcAutoEconomy[]; auto?: number; live?: number }) =>
    request<DcAutoStatus>('/admin/deshchitro/config', { method: 'POST', body: body as unknown as Record<string, unknown> }).then(dcAutoNormalize),
  rebuild: (scope: 'yesterday' | 'all' | 'day' | 'from' | 'continue', date = '') =>
    request<{ result: Record<string, unknown>; status: DcAutoStatus }>('/admin/deshchitro/rebuild', { method: 'POST', body: { scope, date } }).then((r) => ({
      ...r,
      status: dcAutoNormalize(r.status),
    })),
  testFeed: (feed: string, pick: string) => request<DcFeedTest>('/admin/deshchitro/feeds/test', { method: 'POST', body: { feed, pick } }),
  runFeeds: () => request<DcAutoStatus>('/admin/deshchitro/feeds/run', { method: 'POST' }).then(dcAutoNormalize),
}

let dcFieldsCache: Promise<DcFields> | null = null

export const DeshchitroApi = {
  get: (date?: string) => request<DcSheet>(`/admin/deshchitro${date ? `?date=${encodeURIComponent(date)}` : ''}`).then(dcNormalize),
  save: (date: string, status: 'draft' | 'publish', data: DcData) =>
    request<DcSheet>('/admin/deshchitro', { method: 'POST', body: { date, status, data } as unknown as Record<string, unknown> }).then(dcNormalize),
  remove: (date: string) => request<DcSheet>(`/admin/deshchitro?date=${encodeURIComponent(date)}`, { method: 'DELETE' }).then(dcNormalize),
  /** Cached per session; an older plugin (404) degrades to "not available" so the editor still works. */
  fields: (): Promise<DcFields> => {
    const p: Promise<DcFields> =
      dcFieldsCache ??
      request<DcFields>('/admin/deshchitro/fields')
        .then((f): DcFields => ({ ...f, available: !!f.available, indicators: Array.isArray(f.indicators) ? f.indicators : [], keywords: dcObj<Record<string, string>>(f.keywords) }))
        .catch((): DcFields => {
          dcFieldsCache = null
          return { available: false, indicators: [], keywords: {} }
        })
    dcFieldsCache = p
    return p
  },
}


// ---- Round 27: resumable uploads ----

export interface ResumableOpts {
  kind?: 'video' | 'audio' | 'pd'
  /** r30 — extra fields for the session start (প্রোফাইল ডেস্ক: pd_scope, pd_entity, pd_folder, pd_note…). */
  extra?: Record<string, unknown>
  /** r30 — extra headers for the session start (the vault token). */
  headers?: Record<string, string>
  onProgress?: (p: UploadProgress) => void
  /** A line for the user while waiting/retrying ("নেটওয়ার্ক দুর্বল…"), null when going again. */
  onStatus?: (msg: string | null) => void
  signal?: AbortSignal
  /** An earlier session of this same file (resume after an error). */
  session?: { id: string } | null
  /** Called with the session as soon as it exists, so a later retry can resume it. */
  onSession?: (s: { id: string }) => void
}

export interface UploadedFile {
  id: number
  url: string
  mime: string
  size: number
}

const pause = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const t = setTimeout(done, ms)
    const onOnline = () => done()
    function done() {
      clearTimeout(t)
      window.removeEventListener('online', onOnline)
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }
    function onAbort() {
      clearTimeout(t)
      window.removeEventListener('online', onOnline)
      reject(new ApiError('আপলোড বাতিল করা হয়েছে।', 0, UPLOAD_ABORTED_CODE, 'client'))
    }
    // coming back online ends the wait early
    window.addEventListener('online', onOnline)
    signal?.addEventListener('abort', onAbort)
  })

async function waitOnline(signal: AbortSignal | undefined, onStatus?: (m: string | null) => void) {
  while (typeof navigator !== 'undefined' && navigator.onLine === false) {
    onStatus?.('ইন্টারনেট সংযোগ নেই — সংযোগ ফিরলে আপলোড নিজে থেকেই আবার চলবে…')
    await pause(15000, signal)
  }
}

/** Errors worth retrying: no connection, timeouts, server hiccups (5xx, 429). */
function retryable(err: unknown) {
  if (!(err instanceof ApiError)) return true
  if (err.code === UPLOAD_ABORTED_CODE) return false
  return err.status === 0 || err.status >= 500 || err.status === 429 || err.status === 408 || err.kind === 'network' || err.kind === 'timeout' || err.kind === 'offline'
}

/**
 * Errors that will not go away by trying again: cancelled, logged out,
 * no permission for this upload, a file the server refuses. Anything else
 * (connection, timeouts, 5xx, a hosting firewall's odd 4xx) is retried.
 */
function fatalUpload(err: unknown) {
  if (!(err instanceof ApiError)) return false
  if (err.code === UPLOAD_ABORTED_CODE || err.kind === 'session') return true
  return ['nros_bad_file_type', 'nros_forbidden', 'nros_file_too_large', 'nros_upload_session_missing', 'nros_suspended', 'nros_video_daily_upload_cap', 'nros_pd_vault_closed', 'nros_not_found', 'nros_bad_request'].includes(err.code ?? '')
}

async function uploadResumable(file: File, o: ResumableOpts): Promise<UploadedFile> {
  const { signal, onStatus, onProgress } = o
  const kind = o.kind ?? 'video'
  const report = (loaded: number) => onProgress?.({ loaded, total: file.size, percent: Math.min(100, Math.floor((loaded / file.size) * 100)) })
  // connection trouble is retried for as long as the page stays open;
  // only odd 4xx replies (a refusal, not the network) count toward a limit
  const MAX_ODD = 12
  let fails = 0
  let odd = 0
  const backoff = () => Math.min(30, 2 * Math.pow(1.6, Math.min(fails, 8)))
  const bump = (err: unknown) => {
    if (fatalUpload(err)) throw err
    if (!retryable(err) && ++odd > MAX_ODD) throw err
    fails++
  }
  /** Runs `fn`, retrying network trouble with growing waits. */
  async function withRetry<T>(fn: () => Promise<T>, what: string): Promise<T> {
    for (;;) {
      if (signal?.aborted) throw new ApiError('আপলোড বাতিল করা হয়েছে।', 0, UPLOAD_ABORTED_CODE, 'client')
      await waitOnline(signal, onStatus)
      try {
        return await fn()
      } catch (err) {
        if (err instanceof ApiError && err.status === 404) throw err
        bump(err)
        const wait = backoff()
        onStatus?.(`নেটওয়ার্ক দুর্বল — ${what} ${bnSeconds(Math.round(wait))} পরে আবার চেষ্টা হবে (আগের অংশ হারায়নি)…`)
        await pause(wait * 1000, signal)
      }
    }
  }
  type Status = { received: number; size: number; done: boolean; processing?: boolean; have?: number[]; piece_size?: number; parallel?: number }
  const status = (sid: string) => withRetry(() => request<Status>(`/media/upload-session/${sid}`), 'সংযোগ')

  // 1 — the session (a fresh one, or the earlier one of this file)
  let session: { id: string; chunk: number } | null = null
  if (o.session) {
    try {
      const st = await status(o.session.id)
      if (st.size === file.size) session = { id: o.session.id, chunk: 4 * 1048576 }
    } catch (err) {
      if (!(err instanceof ApiError) || err.status !== 404) throw err
    }
  }
  if (!session) {
    try {
      const s = await withRetry(
        // r46: several pieces at once (newsroom-os 1.28.0; an older plugin ignores it)
        () => request<{ id: string; chunk_size: number; received: number }>('/media/upload-session', { method: 'POST', body: { kind, name: file.name, size: file.size, parallel: true, ...(o.extra ?? {}) }, headers: o.headers }),
        'সংযোগ',
      )
      session = { id: s.id, chunk: Math.max(262144, Math.min(s.chunk_size || 4194304, 8 * 1048576)) }
    } catch (err) {
      // an older plugin without resumable uploads: one request, as before
      if (err instanceof ApiError && err.status === 404 && kind === 'video') {
        onStatus?.('সার্ভারের প্লাগইন পুরোনো — এই আপলোড ব্যর্থ হলে শুরু থেকে হবে। newsroom-os আপডেট করুন।')
        const form = new FormData()
        form.append('nros_video', file)
        return uploadWithProgress<UploadedFile>('/media/video', form, { onProgress, signal })
      }
      throw err
    }
    o.onSession?.({ id: session.id })
  }
  const id = session.id
  // smaller pieces on a shaky line lose less on each failure
  let chunk = Math.min(session.chunk, 4 * 1048576)
  let ceiling = session.chunk
  let st = await status(id)
  let received = st.received
  report(received)

  // 2 (r46) — several pieces at once, any order, when the server allows it
  if (!st.done && !st.processing && st.have && st.piece_size) {
    const piece = st.piece_size
    const have = new Set(st.have)
    const queue: number[] = []
    for (let off = 0; off < file.size; off += piece) if (!have.has(off)) queue.push(off)
    let doneBytes = 0
    for (let off = 0; off < file.size; off += piece) if (have.has(off)) doneBytes += Math.min(piece, file.size - off)
    const flying = new Map<number, number>()
    const show = () => {
      let f = 0
      for (const v of flying.values()) f += v
      report(Math.min(file.size, doneBytes + f))
    }
    let streams = Math.max(1, Math.min(6, st.parallel || 4))
    let active = 0
    const worker = async (): Promise<void> => {
      active++
      try {
        for (;;) {
          if (active > streams) return
          const off = queue.shift()
          if (off === undefined) return
          const blob = file.slice(off, Math.min(file.size, off + piece))
          try {
            await waitOnline(signal, onStatus)
            flying.set(off, 0)
            await uploadWithProgress<{ received: number }>(`/media/upload-session/${id}/chunk?offset=${off}`, blob, {
              onProgress: (p) => {
                flying.set(off, p.loaded)
                show()
              },
              signal,
            })
            flying.delete(off)
            doneBytes += blob.size
            fails = Math.max(0, fails - 1)
            onStatus?.(null)
            show()
          } catch (err) {
            flying.delete(off)
            queue.unshift(off)
            show()
            if (err instanceof ApiError && err.status === 404) throw err
            bump(err)
            if (streams > 1) streams--
            const wait = backoff()
            onStatus?.(`নেটওয়ার্ক দুর্বল — ${bnSeconds(Math.round(wait))} পরে আবার চলবে (আগের অংশ হারায়নি)…`)
            await pause(wait * 1000, signal)
          }
        }
      } finally {
        active--
      }
    }
    await Promise.all(Array.from({ length: Math.min(streams, Math.max(1, queue.length)) }, () => worker()))
    while (queue.length) await worker()
    received = file.size
  }

  // 2 — the pieces (skipped when the server already has them all)
  while (!st.done && !st.processing && received < file.size) {
    const end = Math.min(file.size, received + chunk)
    const piece = file.slice(received, end)
    const from = received
    try {
      await waitOnline(signal, onStatus)
      const r = await uploadWithProgress<{ received: number }>(`/media/upload-session/${id}/chunk?offset=${from}`, piece, {
        onProgress: (p) => report(from + p.loaded),
        signal,
      })
      received = r.received
      onStatus?.(null)
      fails = Math.max(0, fails - 1)
      // a good run: grow the piece back up
      if (chunk < ceiling) chunk = Math.min(ceiling, chunk * 2)
    } catch (err) {
      if (err instanceof ApiError && err.status === 413) {
        // the host refuses bodies this big: use smaller pieces from now on
        ceiling = chunk = Math.max(262144, Math.floor(chunk / 2))
        onStatus?.('সার্ভার বড় অংশ নিচ্ছে না — ছোট অংশে পাঠানো হচ্ছে…')
      } else if (!(err instanceof ApiError && err.status === 409)) {
        bump(err)
        chunk = Math.max(262144, Math.floor(chunk / 2))
        const wait = backoff()
        onStatus?.(`নেটওয়ার্ক দুর্বল — ${bnSeconds(Math.round(wait))} পরে যেখানে থেমেছে সেখান থেকে আবার চলবে…`)
        await pause(wait * 1000, signal)
      }
      // ask the server what it really has (the piece may have arrived)
      st = await status(id)
      received = st.received
      report(received)
    }
  }

  // 3 — done: the server checks the file and puts it in the library. For a
  // big file that can take longer than one reply waits; a second "finish"
  // while the first still runs must not be taken as a failure, so on any
  // trouble we watch the status until the server says the file is in.
  report(file.size)
  for (let round = 0; ; round++) {
    onStatus?.(round === 0 ? 'সার্ভারে ফাইল যাচাই ও সংরক্ষণ হচ্ছে…' : 'সার্ভার এখনও ফাইলটি সংরক্ষণ করছে — অপেক্ষা করুন…')
    if (signal?.aborted) throw new ApiError('আপলোড বাতিল করা হয়েছে।', 0, UPLOAD_ABORTED_CODE, 'client')
    if (st.done || !st.processing) {
      try {
        await waitOnline(signal, onStatus)
        const res = await request<UploadedFile & { processing?: boolean }>(`/media/upload-session/${id}/finish`, { method: 'POST', body: {}, timeoutMs: 330_000 })
        if (!res.processing && res.id) {
          onStatus?.(null)
          return res
        }
      } catch (err) {
        if (fatalUpload(err)) throw err
        if (err instanceof ApiError && err.status === 409) {
          // the pieces were moved into the library by a finish still running
          // (older plugin), or a piece really is missing: the status says which
        } else bump(err)
      }
    }
    await pause(round < 6 ? 5000 : 10000, signal)
    st = await status(id)
    // a piece is truly missing (not just being saved): send the rest
    if (!st.done && !st.processing && st.received > 0 && st.received < file.size) {
      onStatus?.(null)
      return uploadResumable(file, { ...o, session: { id } })
    }
    // an older plugin reports 0 bytes while it saves; give it time
    if (round > 70) throw new ApiError('সার্ভার ফাইলটি সংরক্ষণ শেষ করেনি — একটু পরে “আবার চালু করুন” চাপুন।', 0, 'nros_finish_slow', 'timeout')
  }
}

const bnSeconds = (n: number) => `${String(n).replace(/[0-9]/g, (d) => '০১২৩৪৫৬৭৮৯'[Number(d)])} সেকেন্ড`

// ---- r46: গোপন তথ্য (টিপস) — newsroom-os NROS_Tips (DB 17) ----

// Interface merging: the sidebar badge count from GET /notifications.
export interface NotificationCounts {
  /** r46 — unread tips (new + tipster follow-ups) */
  tips?: number
}

export type TipStatus = 'new' | 'verifying' | 'assigned' | 'rejected' | 'published'
export type TipCategory = 'corruption' | 'crime' | 'health' | 'education' | 'environment' | 'other'

export interface TipPerson {
  id: number
  name: string
  role: string
  district: string
  avatar: string
}
export interface TipFile {
  id: number
  name: string
  mime: string
  kind: 'image' | 'audio' | 'video' | 'pdf' | 'file'
  size: number
  /** EXIF/GPS removed on the server */
  stripped: boolean
  /** signed links (2 h) */
  url: string
  download: string
}
export interface TipNote {
  id: number
  kind: 'note' | 'reply' | 'tipster' | 'system'
  body: string
  who: string
  at: string
}
export interface Tip {
  id: number
  code: string
  excerpt: string
  category: TipCategory
  category_label: string
  district: string
  status: TipStatus
  status_label: string
  auto_closed: boolean
  close_reason: string
  urgent: boolean
  unread: boolean
  has_contact: boolean
  files_count: number
  routed: '' | 'district' | 'editor' | 'manual'
  assignee: TipPerson | null
  published_url: string
  created_at: string
  updated_at: string
}
export interface TipDetail extends Tip {
  body: string
  files: TipFile[]
  contact: { name?: string; phone?: string; email?: string } | null
  notes: TipNote[]
}
export interface TipList {
  items: Tip[]
  total: number
  pages: number
  counts: Record<TipStatus, number>
  unread: number
  statuses: Record<TipStatus, string>
  categories: Record<TipCategory, string>
}

export const TipsApi = {
  list: (q: { status?: string; q?: string; category?: string; urgent?: boolean; mine?: boolean; page?: number } = {}) => {
    const p = new URLSearchParams()
    if (q.status) p.set('status', q.status)
    if (q.q) p.set('q', q.q)
    if (q.category) p.set('category', q.category)
    if (q.urgent) p.set('urgent', '1')
    if (q.mine) p.set('mine', '1')
    if (q.page && q.page > 1) p.set('page', String(q.page))
    const s = p.toString()
    return request<TipList>(`/admin/tips${s ? `?${s}` : ''}`)
  },
  get: (id: number) => request<TipDetail>(`/admin/tips/${id}`),
  update: (id: number, body: { status?: TipStatus; assignee_id?: number; published_url?: string; urgent?: boolean }) =>
    request<TipDetail>(`/admin/tips/${id}`, { method: 'PATCH', body }),
  note: (id: number, kind: 'note' | 'reply', body: string) =>
    request<TipDetail>(`/admin/tips/${id}/notes`, { method: 'POST', body: { kind, body } }),
  remove: (id: number) => request<{ ok: true }>(`/admin/tips/${id}`, { method: 'DELETE' }),
  people: (q = '', district = '') =>
    request<{ items: TipPerson[] }>(`/admin/tips/people?q=${encodeURIComponent(q)}&district=${encodeURIComponent(district)}`),
}

// ---------------------------------------------------------------------------
// r47 — বিজ্ঞাপন ব্যবস্থাপনা (theme ad slots managed from the publisher app)

export interface AdImage {
  id: number
  url: string
  w: number
  h: number
  bytes: number
  mime: string
}

export interface AdSlot {
  id: string
  label: string
  size: 'leader' | 'mpu' | 'half' | 'float' | 'corner' | 'popup' | 'small' | 'tile'
  size_text: string
  group: 'header' | 'home' | 'article' | 'archive' | 'footer' | 'floating' | 'video' | 'glance' | 'quotes' | 'lit' | 'other'
  on: boolean
  type: 'image' | 'house' | 'html' | 'shortcode' | 'gam'
  house: string
  image: AdImage | null
  image_m: AdImage | null
  link: string
  alt: string
  device: 'all' | 'mobile' | 'desktop'
  start: string
  end: string
  label_on: boolean
  code: string
  shortcode: string
  gam: string
  /** r49 — which client (ad_clients id) this placement is sold to; 0 = none. */
  client?: number
  /** r49 — the slot takes a separate phone image. */
  mobile_ok?: boolean
  /** r49 — on, inside its dates and has something to show. */
  live?: boolean
}

export interface AdGlobals {
  label_style: 'corner' | 'side' | 'top' | 'none'
  popup_delay: number
  popup_every: number
  popup_pages: 'all' | 'single' | 'home'
  float_every: number
  /** r50 — seconds before the right-side box slides in. */
  side_delay?: number
  /** r50 — add utm_source/medium/campaign (the tracking id) to ad links. */
  utm_on?: boolean
  /** r50 — ads on literature pages: header/footer/after the piece, or none. */
  lit_ads?: 'gentle' | 'none'
  ad_phone: string
  ad_whatsapp: string
  ad_email: string
  stats_on: boolean
}

export interface AdReader {
  available: boolean
  news_on: boolean
  news_image: AdImage | null
  quote_on: boolean
  quote_image: AdImage | null
  /** r50 — whose strip it is (for the client's results page). */
  news_client?: number
  quote_client?: number
}

export interface AdSpec {
  id: string
  group: 'web' | 'small' | 'float' | 'video' | 'card'
  name: string
  where: string
  desktop: string
  mobile: string
  formats: string
  note: string
}

export interface AdStats {
  from: string
  days: number
  /** r50 — ইমপ্রেশন: the box was shown on the page. `imp` = নিশ্চিত দেখা (½ on screen for 1 s). */
  srv?: number
  imp: number
  clk: number
  ctr?: number
  view_rate?: number
  reach?: number
  slots: { slot: string; label: string; client?: number; tid?: string; srv?: number; imp: number; clk: number; ctr: number }[]
  clients: { client: number; name: string; srv?: number; imp: number; clk: number; ctr: number; reach?: number }[]
  daily: { day: string; srv?: number; imp: number; clk: number }[]
  devices?: { val: string; imp: number; clk: number }[]
  enabled?: boolean
  csv?: string
}

/** r50 — off-site promotion the publisher enters by hand (video corner ad on YouTube/Facebook, print…). */
export interface AdOffsiteEntry {
  id?: string
  date: string
  kind: 'video' | 'youtube' | 'facebook' | 'photocard' | 'print' | 'other'
  title: string
  link: string
  views: number
  clicks: number
  note: string
}

/** r50 — the site's reader profile, typed in from Google Analytics (never guessed). */
export interface AdAudience {
  on: boolean
  male: number
  female: number
  ages: Record<'13-17' | '18-24' | '25-34' | '35-44' | '45-54' | '55+', number>
  source: string
  updated: string
}

export interface AdInsightClient {
  id: number
  name: string
  phone: string
  whatsapp: string
  status: string
  active: boolean
  link: string
  slots: { slot: string; label: string; tid: string; live: boolean; start: string; end: string; days_left: number | null }[]
  runs?: number
}

export interface AdInsightOverview {
  clients: AdInsightClient[]
  audience: AdAudience | null
  page: string
}

export interface AdLandingPage {
  id: number
  url: string
  status: string
  title: string
  canvas: boolean
}

export interface AdLibraryImage extends AdImage {
  thumb: string
  alt: string
  caption: string
  title: string
  date: string
  in_use: boolean
}

export interface HouseCard {
  id: string
  label: string
  title: string
  line: string
  cta: string
  url: string
  preview: { leader: string; mpu: string }
}

export interface AdStripRow {
  label: string
  image: AdImage | null
  link: string
  on: boolean
}

export interface AdsOverview {
  theme_ok: boolean
  slots: AdSlot[]
  strip: AdStripRow[]
  house: HouseCard[]
  house_css: string
  gif_limit: number
  size_guide: { name: string; px: string; note: string }[]
  // r49 (newsroom-os 1.31.0+) — older plugins leave these out
  globals?: AdGlobals
  reader?: AdReader
  clients?: { id: number; name: string; phone: string; status: string }[]
  specs?: AdSpec[]
  stats?: AdStats | null
  pages?: Record<'advertise' | 'specs' | 'app', AdLandingPage | null>
}

export type AdSlotPatch = Partial<{
  on: 0 | 1
  type: AdSlot['type']
  house: string
  image: number
  image_m: number
  link: string
  alt: string
  device: AdSlot['device']
  start: string
  end: string
  label: 0 | 1
  code: string
  shortcode: string
  gam: string
  client: number
}>

export const AdsApi = {
  overview: () => request<AdsOverview>('/admin/ads-manager'),
  saveSlot: (slot: string, patch: AdSlotPatch) =>
    request<{ ok: true; slot: string }>(`/admin/ads-manager/slot/${slot}`, { method: 'POST', body: patch as Record<string, unknown> }),
  saveStrip: (rows: { label: string; image: number; link: string; on: 0 | 1 }[]) =>
    request<{ ok: true; count: number }>('/admin/ads-manager/strip', { method: 'POST', body: { rows } }),
  enableHouseEverywhere: () =>
    request<{ ok: true; slots: { slot: string; card: string }[] }>('/admin/ads-manager/enable-house', { method: 'POST', body: {} }),
  // r49
  saveGlobals: (patch: Partial<AdGlobals>) =>
    request<{ ok: true; globals: AdGlobals }>('/admin/ads-manager/globals', {
      method: 'POST',
      body: {
        ...patch,
        ...(patch.stats_on !== undefined ? { stats_on: patch.stats_on ? 1 : 0 } : {}),
        ...(patch.utm_on !== undefined ? { utm_on: patch.utm_on ? 1 : 0 } : {}),
      } as Record<string, unknown>,
    }),
  saveReader: (patch: Partial<{ news_on: 0 | 1; news_image: number; quote_on: 0 | 1; quote_image: number; news_client: number; quote_client: number }>) =>
    request<{ ok: true; reader: AdReader }>('/admin/ads-manager/reader', { method: 'POST', body: patch as Record<string, unknown> }),
  library: (offset = 0, search = '') =>
    request<{ items: AdLibraryImage[]; has_more: boolean; total: number }>(
      `/admin/ads-manager/library?offset=${offset}${search ? `&search=${encodeURIComponent(search)}` : ''}`,
    ),
  libraryMark: (id: number, remove = false) =>
    request<{ ok: true }>('/admin/ads-manager/library', { method: 'POST', body: { id, remove: remove ? 1 : 0 } }),
  report: (days: number, client = 0, csv = false) =>
    request<AdStats>(`/admin/ads-manager/report?days=${days}${client ? `&client=${client}` : ''}${csv ? '&format=csv' : ''}`),
  /** r50 — every client's private results-page link, placements and off-site entries; the site audience. */
  insight: () => request<AdInsightOverview>('/admin/ads-manager/insight'),
  insightLink: (client: number, rotate = false) =>
    request<{ ok: true; link: string }>('/admin/ads-manager/insight', { method: 'POST', body: { client, rotate: rotate ? 1 : 0 } }),
  /** r51 — a video / photocard carrying this client's ad was made (its social views are then estimated). */
  logRun: (client: number, kind: 'video' | 'card', title: string, post_id = 0) =>
    request<{ ok: true; id: number; repeat?: boolean }>('/admin/ads-manager/runs', { method: 'POST', body: { client, kind, title, post_id } }),
  saveAudience: (a: AdAudience) =>
    request<{ ok: true; audience: AdAudience }>('/admin/ads-manager/audience', { method: 'POST', body: a as unknown as Record<string, unknown> }),
  createPage: (kind: 'advertise' | 'specs' | 'app') =>
    request<{ ok: true; page: AdLandingPage; canvas: boolean }>('/admin/ads-manager/create-page', { method: 'POST', body: { kind } }),
}

// ---------------------------------------------------------------------------
// r47 — নিউজ এলার্ট (visitor web push settings)

export interface AlertSettings {
  enabled: boolean
  question: string
  yes: string
  no: string
  thanks: string
  icon: number
  icon_url: string
  delay: number
  snooze: number
  auto: 'all' | 'breaking' | 'off'
  hourly_cap: number
  categories: number[]
  title_prefix: string
}

export interface AlertsOverview {
  supported: boolean
  subscribers: number
  settings: AlertSettings
  categories_all: { id: number; name: string }[]
  last_send: { post: number; title: string; sent: number; started: number } | null
}

export const AlertsApi = {
  get: () => request<AlertsOverview>('/admin/alerts'),
  save: (patch: Partial<AlertSettings>) =>
    request<{ ok: true }>('/admin/alerts', { method: 'POST', body: patch as Record<string, unknown> }),
  send: (postId: number) =>
    request<{ ok: true; post: number; subscribers: number }>('/admin/alerts/send', { method: 'POST', body: { post_id: postId } }),
}

// ---------------------------------------------------------------------------
// r47 — শিক্ষা/ক্যাম্পাস (meeha-prep managed from the publisher app)

export interface CampusLesson {
  id: number
  title: string
  excerpt: string
  status: 'publish' | 'draft' | 'pending'
  subject: string
  subject_name: string
  minutes: number
  order: number
  feature_date: string
  url: string
}

export interface CampusOverview {
  campus_url: string
  today: { id: number; title: string } | null
  stats: {
    lessons_publish: number
    lessons_draft: number
    cv_templates: number
    jobs: number
    tests: number
    questions: number
  }
  lessons: CampusLesson[]
  subjects: { slug: string; name: string }[]
  cv: { id: number; name: string; status: string; price: number; pages: number }[]
}

export type CampusLessonInput = Partial<{
  title: string
  excerpt: string
  content: string
  subject: string
  minutes: number
  order: number
  status: 'publish' | 'draft'
  feature_date: string
}>

export const CampusApi = {
  overview: () => request<CampusOverview>('/admin/campus'),
  createLesson: (body: CampusLessonInput) =>
    request<{ ok: true; lesson: CampusLesson }>('/admin/campus/lessons', { method: 'POST', body: body as Record<string, unknown> }),
  updateLesson: (id: number, body: CampusLessonInput) =>
    request<{ ok: true; lesson: CampusLesson }>(`/admin/campus/lessons/${id}`, { method: 'PATCH', body: body as Record<string, unknown> }),
  deleteLesson: (id: number) => request<{ ok: true }>(`/admin/campus/lessons/${id}`, { method: 'DELETE' }),
  seed: () => request<{ ok: true; lessons: number; cv: number }>('/admin/campus/seed', { method: 'POST', body: {} }),
}

// ---------------------------------------------------------------------------
// r47 — মিহা কলম (writer track)

export const WRITER_GROUP_LABEL: Record<string, string> = {
  student: 'শিক্ষার্থী',
  teacher: 'শিক্ষক / অধ্যাপক',
  professional: 'পেশাজীবী',
  general: 'সাধারণ লেখক',
}

export const WRITER_GENRE_LABEL: Record<string, string> = {
  feature: 'ফিচার',
  story: 'গল্প',
  poem: 'কবিতা',
  essay: 'প্রবন্ধ',
  opinion: 'মতামত / কলাম',
  travel: 'ভ্রমণ',
  kids: 'শিশু-কিশোর',
  campus: 'ক্যাম্পাস',
}

export const WriterTrackApi = {
  set: (id: number, track: 'journalist' | 'writer', group = '') =>
    request<{ ok: true; track: string; group: string }>(`/admin/correspondents/${id}/track`, { method: 'POST', body: { track, group } }),
}

// ---- r48: স্টোরেজ ম্যানেজার ----

export interface StorageFolder { bytes: number; files: number; partial: boolean }
export type StorageVideoStatus = 'on_youtube' | 'needs_link' | 'unused' | 'asset'
export interface StorageVideoNews {
  id: number
  title: string
  status: string
  source: 'upload' | 'youtube' | string
  youtube: string
  roles: string[]
}
export interface StorageVideo {
  id: number
  name: string
  size: number
  missing: boolean
  date: string
  by: string
  mime: string
  url: string
  status: StorageVideoStatus
  news: StorageVideoNews[]
}
export interface StorageOverview {
  disk: {
    uploads: StorageFolder
    upload_temp: StorageFolder
    private: StorageFolder
    free: number | null
    total: number | null
    counted_at: string
  }
  videos: StorageVideo[]
  sum: Record<'all' | StorageVideoStatus, number>
  count: Record<'all' | StorageVideoStatus, number>
}
export type StorageCleanTarget = 'upload_temp' | 'transients' | 'page_cache' | 'object_cache'

export const StorageApi = {
  overview: (refresh = false) => request<StorageOverview>(`/admin/storage${refresh ? '?refresh=1' : ''}`),
  deleteVideos: (ids: number[], orphans = false) =>
    request<{ deleted: number[]; skipped: { id: number; why: string }[]; freed: number }>('/admin/storage/videos/delete', {
      method: 'POST',
      body: { ids, orphans },
    }),
  clean: (what: StorageCleanTarget) =>
    request<{ ok: true; message: string }>('/admin/storage/clean', { method: 'POST', body: { what } }),
  /** r49 — one news' server video files (for "সার্ভারের ভিডিও মুছুন" in the studio). */
  forPost: (post: number) =>
    request<{
      post: number
      source: string
      youtube: string | null
      videos: { id: number; name: string; size: number; status: StorageVideo['status']; roles: string[]; shared: boolean }[]
      size: number
      deletable: number
    }>(`/admin/storage/for/${post}`),
}

/* r55 — ক্যারোসেল স্টুডিও: the lines of an article that make good slides, best first */
export type CarouselWhy = 'highlight' | 'quote' | 'mark' | 'bold' | 'quotemark' | 'sentence'
export interface CarouselLine {
  text: string
  why: CarouselWhy
  score: number
}
export const CarouselApi = {
  lines: (post: string | number) =>
    request<{ id: number; title: string; lines: CarouselLine[]; paragraphs: number; verify_url?: string }>(
      `/admin/carousel/lines?post=${encodeURIComponent(String(post))}`,
    ),
}

// ---------------------------------------------------------------------------
// r54 (site r56) — সাক্ষাৎকার: online interview forms + live interviews (newsroom-os NROS_Interviews)

export interface NotificationCounts {
  /** r56 — interviews sent in and not opened yet */
  interviews?: number
}

export type IvKind = 'form' | 'live'
export interface IvQuestion {
  k?: string
  text: string
  long?: boolean
  required?: boolean
  hint?: string
}
export interface IvPhotoAsk {
  k?: string
  label: string
  hint?: string
  max?: number
  required?: boolean
}
export interface IvPerson {
  name: string
  role: string
  photo: string
}
export interface IvPhoto {
  id: number
  url: string
  full: string
}
export interface Interview {
  id: number
  kind: IvKind
  title: string
  intro: string
  questions: IvQuestion[]
  photo_asks: IvPhotoAsk[]
  /** 0 = not asked, 1 = optional, 2 = required */
  ask_phone: number
  ask_photo: number
  thanks: string
  status: 'open' | 'closed'
  open: boolean
  closes_at: string
  host: IvPerson & { id: number }
  link: string
  created_at: string
  sessions?: number
  done?: number
  unread?: number
  session_id?: number
  live_status?: '' | 'waiting' | 'live' | 'ended'
  list?: IvSession[]
}
export interface IvInput {
  kind?: IvKind
  title?: string
  intro?: string
  questions?: IvQuestion[]
  photo_asks?: IvPhotoAsk[]
  ask_phone?: number
  ask_photo?: number
  thanks?: string
  status?: 'open' | 'closed'
  closes_at?: string
  host_name?: string
  host_role?: string
}
export interface IvItem {
  id: number
  role: 'host' | 'guest'
  k: string
  kind: 'q' | 'a' | 'photos'
  text: string
  photos: IvPhoto[]
  at: string
  time_bn: string
  original?: string
  edited?: boolean
  hidden?: boolean
}
export interface IvSession {
  id: number
  iv_id: number
  iv_title: string
  kind: IvKind
  status: 'answering' | 'submitted' | 'waiting' | 'live' | 'ended'
  review: 'new' | 'approved' | 'rejected'
  public: boolean
  unread: boolean
  post_id: number
  guest: { name: string; role: string; phone: string; photo: IvPhoto | null }
  host: IvPerson | null
  online: boolean
  answers: number
  created_at: string
  started_at: string
  submitted_at: string
  ended_at: string
  when_bn: string
  link: string
  shortcode: string
  items?: IvItem[]
  last_id?: number
}
export interface IvFeed {
  status: IvSession['status']
  items: IvItem[]
  typing: boolean
  online: boolean
  guest: { name: string; role: string; photo: IvPhoto | null }
  claimed: boolean
  public: boolean
}

export const InterviewsApi = {
  list: (kind: '' | IvKind = '') => request<{ items: Interview[] }>(`/admin/iv${kind ? `?kind=${kind}` : ''}`),
  get: (id: number) => request<Interview>(`/admin/iv/${id}`),
  create: (body: IvInput) => request<Interview>('/admin/iv', { method: 'POST', body: body as Record<string, unknown> }),
  update: (id: number, body: IvInput) => request<Interview>(`/admin/iv/${id}`, { method: 'PATCH', body: body as Record<string, unknown> }),
  remove: (id: number) => request<{ ok: true }>(`/admin/iv/${id}`, { method: 'DELETE' }),
  relink: (id: number) => request<Interview>(`/admin/iv/${id}/relink`, { method: 'POST' }),
  sessions: (q: { review?: string; kind?: string; iv?: number; done?: boolean; search?: string } = {}) => {
    const p = new URLSearchParams()
    if (q.review) p.set('review', q.review)
    if (q.kind) p.set('kind', q.kind)
    if (q.iv) p.set('iv', String(q.iv))
    if (q.done) p.set('done', '1')
    if (q.search) p.set('search', q.search)
    const s = p.toString()
    return request<{ items: IvSession[]; total: number }>(`/admin/iv-sessions${s ? `?${s}` : ''}`)
  },
  session: (id: number) => request<IvSession>(`/admin/iv-sessions/${id}`),
  updateSession: (id: number, body: { review?: IvSession['review']; public?: boolean; guest_name?: string; guest_role?: string; guest_photo_id?: number }) =>
    request<IvSession>(`/admin/iv-sessions/${id}`, { method: 'PATCH', body }),
  removeSession: (id: number) => request<{ ok: true }>(`/admin/iv-sessions/${id}`, { method: 'DELETE' }),
  feed: (id: number, since = 0) => request<IvFeed>(`/admin/iv-sessions/${id}/feed?since=${since}`),
  say: (id: number, text: string) => request<{ item: IvItem }>(`/admin/iv-sessions/${id}/say`, { method: 'POST', body: { text } }),
  typing: (id: number) => request<{ ok: true }>(`/admin/iv-sessions/${id}/typing`, { method: 'POST', retry: true }),
  end: (id: number) => request<IvSession>(`/admin/iv-sessions/${id}/end`, { method: 'POST' }),
  draft: (id: number) => request<{ post_id: number; existing: boolean }>(`/admin/iv-sessions/${id}/draft`, { method: 'POST', timeoutMs: 30000 }),
  updateItem: (id: number, body: { text?: string; hidden?: boolean }) => request<IvItem>(`/admin/iv-items/${id}`, { method: 'PATCH', body }),
  settings: () => request<{ correspondents: boolean }>('/admin/iv-settings'),
  saveSettings: (correspondents: boolean) => request<{ correspondents: boolean }>('/admin/iv-settings', { method: 'POST', body: { correspondents } }),
}


// ---- r63 (newsroom-os 1.42.0): সম্পর্কিত খবর, শেয়ার ছবি, ভাঙা লিংক ----

export interface PostCard {
  id: number
  /** headline */
  t: string
  /** link */
  u: string
  img: string
  /** category */
  c: string
  date: string
  tags?: string[]
}

export interface BrokenLink {
  url: string
  /** HTTP status, or 1 = no answer */
  status: number
  posts: { id: number; title: string; link: string }[]
}

export interface BrokenLinksReport {
  checked_at: string | null
  links: number
  running: boolean
  left: number
  next_run: string | null
  items: BrokenLink[]
}

export const SeoAutoApi = {
  search: (q: string, exclude: number[] = []) =>
    request<{ items: PostCard[] }>(`/admin/posts/search?q=${encodeURIComponent(q)}${exclude.length ? `&exclude=${exclude.join(',')}` : ''}`),
  related: (p: { post?: number; tags?: string[]; category?: number; exclude?: number[] }) => {
    const q = new URLSearchParams()
    if (p.post) q.set('post', String(p.post))
    if (p.tags?.length) q.set('tags', p.tags.join(','))
    if (p.category) q.set('category', String(p.category))
    if (p.exclude?.length) q.set('exclude', p.exclude.join(','))
    return request<{ items: PostCard[] }>(`/admin/posts/related?${q.toString()}`)
  },
  setShareImage: (postId: number, attachmentId: number) =>
    request<{ id: number | null; url: string | null }>(`/admin/posts/${postId}/share-image`, { method: 'POST', body: { attachment_id: attachmentId } }),
  brokenLinks: () => request<BrokenLinksReport>('/admin/broken-links'),
  runBrokenLinks: () => request<BrokenLinksReport>('/admin/broken-links/run', { method: 'POST' }),
  ignoreBrokenLink: (url: string) => request<BrokenLinksReport>('/admin/broken-links/ignore', { method: 'POST', body: { url } }),
}

// ---------------------------------------------------------------------------
// r63 — রিডার ড্রাফট: pieces readers send from the site's /write/ form (newsroom-os 1.42.0).
// ---------------------------------------------------------------------------
export interface NotificationCounts {
  /** r63 — reader pieces not opened yet */
  reader_drafts?: number
}

export interface ReaderContact {
  name: string
  phone: string
  email: string
  state: string
}

export type ReaderState = 'new' | 'seen' | 'rejected' | 'published'

export interface ReaderDraft {
  id: number
  title: string
  excerpt: string
  words: number
  image: string | null
  category: string
  status: string
  state: ReaderState
  reason: string
  contact: ReaderContact | null
  created: string
  link: string | null
}

export interface ReaderDraftList {
  items: ReaderDraft[]
  total: number
  pages: number
  counts: { new: number }
}

export const ReaderDraftsApi = {
  list: (status: 'new' | 'done' | 'all' = 'new', page = 1) =>
    request<ReaderDraftList>(`/admin/reader-drafts?status=${status}&page=${page}`),
  seen: (id: number) => request<ReaderDraft>(`/admin/reader-drafts/${id}/seen`, { method: 'POST' }),
  reject: (id: number, reason: string) =>
    request<ReaderDraft>(`/admin/reader-drafts/${id}/reject`, { method: 'POST', body: { reason } }),
}

// ---------------------------------------------------------------------------
// r72 — মিহা খেলা গেম ডেস্ক (newsroom-os NROS_Play /admin/play*)
// ---------------------------------------------------------------------------

export type PlayGameKey = 'quiz' | 'truth' | 'quote' | 'word' | 'number' | 'order' | 'map' | 'price' | 'editor' | 'story'
export type PlayStatus = 'draft' | 'ready' | 'off'

export interface PlayItem {
  id: number
  date: string
  game: PlayGameKey
  seq: number
  status: PlayStatus
  source: 'auto' | 'ai' | 'desk'
  kind: string
  post: { id: number; title: string; url: string } | null
  data: Record<string, unknown>
  answer: Record<string, unknown>
}

export interface PlaySettings {
  auto_ready: boolean
  ai: boolean
  app_url: string
  has_ai_key: boolean
  league_prize?: string
  league_sponsor?: string
}

export interface PlayDay {
  date: string
  today: string
  games: { key: PlayGameKey; name: string; tag: string; count: number; stats: { players: number; finished: number; avg: number } }[]
  items: PlayItem[]
  players: number
  settings: PlaySettings
  last_gen: { at?: string; day?: string; made?: Record<string, number>; notes?: string[] } | null
  generated?: { made: Record<string, number>; notes: string[] }
}

export interface PlayStats {
  days: { play_date: string; players: number | string }[]
  by_game: { play_date: string; game: PlayGameKey; players: number | string; finished: number | string }[]
  total_players: number
}

export const PlayApi = {
  day: (date: string) => request<PlayDay>(`/admin/play?date=${date}`),
  generate: (date: string, ai: boolean, replace = true) => request<PlayDay>('/admin/play/generate', { method: 'POST', body: { date, ai, replace } }),
  create: (body: { date: string; game: PlayGameKey; data: Record<string, unknown>; answer: Record<string, unknown>; status?: PlayStatus; post_id?: number }) =>
    request<{ item: PlayItem }>('/admin/play/items', { method: 'POST', body }),
  update: (id: number, body: Partial<{ status: PlayStatus; data: Record<string, unknown>; answer: Record<string, unknown>; seq: number; date: string }>) =>
    request<{ item: PlayItem }>(`/admin/play/items/${id}`, { method: 'PATCH', body }),
  remove: (id: number) => request<{ ok: true }>(`/admin/play/items/${id}`, { method: 'DELETE' }),
  approve: (date: string, game?: PlayGameKey) => request<{ approved: number }>('/admin/play/approve', { method: 'POST', body: { date, game } }),
  stats: (days = 14) => request<PlayStats>(`/admin/play/stats?days=${days}`),
  saveSettings: (body: Partial<Pick<PlaySettings, 'auto_ready' | 'ai' | 'app_url' | 'league_prize' | 'league_sponsor'>>) => request<PlaySettings>('/admin/play/settings', { method: 'POST', body }),
  // r70 (plugin 1.47.0)
  insights: (days = 30) => request<PlayInsights>(`/admin/play/insights?days=${days}`),
  stories: () => request<{ stories: PlayStory[] }>('/admin/play/stories'),
  prepExport: (month: string) => request<{ month: string; added: number; skipped: number; link: string }>('/admin/play/prep-export', { method: 'POST', body: { month } }),
}

export interface PlayStory {
  sid: string
  title: string
  role: string
  intro: string
}

export interface PlayInsights {
  days: number
  series: { date: string; players: number; new: number }[]
  week: { players: number; came_back: number; pct: number }
  avg_streak: number
  total: number
  shares: number
  reads: number
  games: { key: PlayGameKey; name: string; started: number; finished: number; share: number; read: number }[]
  hard: { id: number; date: string; game: PlayGameKey; text: string; answers: number; ok_pct: number; post: { title: string; url: string } | null }[]
}

/* r70 — পাঠকের জমা (newsroom-os 1.47.0 NROS_Civic) */
export type CivicKind = 'problem' | 'claim' | 'hero'
export interface CivicVerdict {
  key: string
  label: string
  color: string
  meaning: string
}
export interface CivicRow {
  id: number
  kind: CivicKind
  status: string
  label: string
  nick: string
  district: string
  title: string
  body: string
  link: string
  photo: string
  votes: number
  reply: string
  verdict: CivicVerdict | null
  post: { title: string; url: string } | null
  ago: string
  player: string
  week: string
  assignee: number
  assignee_name?: string
  post_id: number
  created: string
  sender?: { sent: number; published: number }
}
export interface CivicSettings {
  solutions_tag: string
  escalate_votes: number
  open: boolean
}
export interface CivicList {
  kind: CivicKind
  rows: CivicRow[]
  counts: Partial<Record<CivicKind, Record<string, number>>>
  statuses: Record<CivicKind, Record<string, string>>
  verdicts: CivicVerdict[]
  week: string
  settings: CivicSettings
}
export const CivicApi = {
  list: (kind: CivicKind, status = '', q = '') =>
    request<CivicList>(`/admin/civic?kind=${kind}&status=${encodeURIComponent(status)}&q=${encodeURIComponent(q)}`),
  update: (
    id: number,
    body: Partial<{ status: string; reply: string; verdict: string; post_id: number; post_url: string; assignee: number; title: string; body: string; district: string; week: string }>,
  ) => request<{ item: CivicRow }>(`/admin/civic/${id}`, { method: 'PATCH', body }),
  remove: (id: number) => request<{ ok: true }>(`/admin/civic/${id}`, { method: 'DELETE' }),
  nominate: (body: { title: string; body: string; district: string; link?: string; post_url?: string }) =>
    request<{ item: CivicRow }>('/admin/civic', { method: 'POST', body }),
  saveSettings: (body: Partial<CivicSettings>) => request<CivicSettings>('/admin/civic/settings', { method: 'POST', body }),
}
