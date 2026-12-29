// মিহা খেলা — talks to newsroom-os (nros/v1/play/*) on the main site. Answers are checked there.

export const API_BASE: string = (import.meta.env.VITE_API_BASE as string | undefined) || 'https://meeha.news/wp-json/nros/v1'
export const SITE_URL: string = (import.meta.env.VITE_SITE_URL as string | undefined) || 'https://meeha.news'

const TOKEN_KEY = 'meeha-khela:token'

export type GameKey = 'quiz' | 'truth' | 'quote' | 'word' | 'number' | 'order' | 'map' | 'price' | 'editor' | 'story'

export interface NumberHint {
  g: number
  dir: 'up' | 'down' | 'ok'
  near: 'cold' | 'warm' | 'hot' | 'ok'
}

export interface Mine {
  done: boolean
  ok: boolean
  pick: number | null
  guesses: (string | number)[]
  hints: (string | NumberHint)[]
  points: number
}

export interface Reveal {
  correct: number | null
  explain: string
  title: string
  url: string
  word?: string
  value?: number
  verdict?: string
  speaker?: string
  role?: string
  photo?: string
  // phase 2
  order?: number[]
  cards?: { title: string; url: string; when: string }[]
  district?: string
  division?: string
  source?: string
  // phase 3
  picks?: number[]
  why?: string
  crowd?: { n: number; pct: number[] }
  story?: StoryWalk
}

export interface StoryWalk {
  end: string
  text: string
  pts: number
  max: number
  grade: string
  steps: { q: string; pick: string; pts: number; best: number; note: string }[]
}

export interface StoryNode {
  end?: boolean
  text?: string
  choices?: { t: string; to: string }[]
}

export interface Item {
  id: number
  game: GameKey
  // choice games
  q?: string
  claim?: string
  who?: string
  quote?: string
  options?: string[]
  seconds?: number
  // word
  clue?: string
  tiles?: string[]
  len?: number
  cat?: string
  tries?: number
  // number
  unit?: string
  lo?: number
  hi?: number
  // phase 2 (order: strings; editor: {t, c})
  cards?: (string | { t: string; c: string })[]
  step?: number
  when?: string
  // phase 3: editor cards are objects, order cards are strings
  pick?: number
  title?: string
  role?: string
  intro?: string
  start?: string
  nodes?: Record<string, StoryNode>
  mine?: Mine
  reveal?: Reveal
}

export interface Game {
  key: GameKey
  name: string
  tag: string
  items: Item[]
  score: number
  done: boolean
}

export interface Today {
  date: string
  today: string
  games: Game[]
}

export interface Me {
  nick: string
  nick_set: boolean
  district: string
  streak: number
  best_streak: number
  points: number
  days: number
  today: Partial<Record<GameKey, { score: number; correct: number; total: number; done: boolean }>>
  level?: { n: number; name: string; from: number; next: number | null; next_name: string }
  badges?: { key: string; icon: string; name: string; got: boolean }[]
}

export interface RunInfo {
  score: number
  correct: number
  total: number
  done: boolean
}

export interface AnswerResult {
  mine: Mine
  run: RunInfo
  reveal?: Reveal
  msg?: string
}

export interface BoardRow {
  rank: number
  nick: string
  district: string
  score: number
  streak: number
  me: boolean
}

export interface Board {
  date: string
  rows: BoardRow[]
  mine: { rank: number; score: number } | null
}

// --- phase 3–4 -------------------------------------------------------------

export interface LeagueRow {
  rank: number
  nick: string
  district: string
  score: number
  days: number
  me: boolean
  players?: number
}

export interface League {
  month: string
  label: string
  over: boolean
  top: LeagueRow[]
  districts: LeagueRow[]
  players: number
  mine: (LeagueRow & { cert?: { kind: string; title: string; code: string }; cert_soon?: string }) | null
  prize: string
  sponsor: string
  prev: string
}

export interface Verdict {
  key: string
  label: string
  color: string
  meaning: string
}

export type CivicKind = 'problem' | 'claim' | 'hero'

export interface CivicItem {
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
  voted: boolean
  reply: string
  verdict: Verdict | null
  post: { title: string; url: string } | null
  ago: string
  mine: boolean
}

export interface NewsCard {
  title: string
  url: string
  img?: string
  cat?: string
  ago?: string
  claim?: string
  verdict?: Verdict | null
}

export interface FactHub {
  latest: NewsCard[]
  rumours: NewsCard[]
  answered: CivicItem[]
  verdicts: Verdict[]
  archive: string
}

export interface Solutions {
  tag: string
  tag_url: string
  stories: NewsCard[]
  week: string
  ends: string
  heroes: CivicItem[]
  my_vote: number
  winner: CivicItem | null
}

export interface Area {
  district: string
  news: NewsCard[]
  problems: CivicItem[]
  players: number
  top: { rank: number; nick: string; score: number; me: boolean }[]
  prices: { name: string; value: number; unit: string }[]
  site: string
  districts: string[]
}

export interface PrepRow {
  id: number
  date: string
  game: string
  q: string
  options: string[]
  correct: number
  explain: string
  title: string
  url: string
}

export interface Prep {
  month: string
  label: string
  rows: PrepRow[]
  prev: string
}

export class ApiError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

function token(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY)
  } catch {
    return null
  }
}

async function raw<T>(path: string, opts: { method?: string; body?: unknown } = {}, withPlayer = true): Promise<T> {
  const headers: Record<string, string> = {}
  const form = typeof FormData !== 'undefined' && opts.body instanceof FormData
  if (opts.body !== undefined && !form) headers['Content-Type'] = 'application/json'
  const t = withPlayer ? token() : null
  if (t) headers['X-Meeha-Player'] = t
  let res: Response
  try {
    res = await fetch(API_BASE + path, {
      method: opts.method ?? 'GET',
      headers,
      body: opts.body === undefined ? undefined : form ? (opts.body as FormData) : JSON.stringify(opts.body),
      cache: 'no-store',
    })
  } catch {
    throw new ApiError('ইন্টারনেট সংযোগ পাওয়া যাচ্ছে না।', 0)
  }
  let data: unknown = null
  try {
    data = await res.json()
  } catch {
    /* empty */
  }
  if (!res.ok) {
    const msg = (data as { message?: string } | null)?.message || 'কিছু একটা ঠিকমতো হয়নি। আবার চেষ্টা করুন।'
    throw new ApiError(msg, res.status)
  }
  return data as T
}

let hello: Promise<Me> | null = null

/** Makes sure this phone has a player id (one request, once). */
export function ensurePlayer(nick = '', district = ''): Promise<Me> {
  if (token()) return Promise.resolve(null as unknown as Me)
  if (!hello) {
    hello = raw<{ token: string; me: Me }>('/play/hello', { method: 'POST', body: { nick, district } }, false).then((r) => {
      try {
        localStorage.setItem(TOKEN_KEY, r.token)
      } catch {
        /* private mode: plays without saving */
      }
      hello = null
      return r.me
    })
  }
  return hello
}

/** A player request; a forgotten/unknown player gets a fresh id once. */
async function req<T>(path: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  await ensurePlayer()
  try {
    return await raw<T>(path, opts)
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) {
      try {
        localStorage.removeItem(TOKEN_KEY)
      } catch {
        /* empty */
      }
      await ensurePlayer()
      return raw<T>(path, opts)
    }
    throw e
  }
}

export const Api = {
  today: (date?: string) => req<Today>(`/play/today${date ? `?date=${date}` : ''}`),
  me: () => req<{ me: Me; districts: string[] }>('/play/me'),
  saveMe: (body: { nick?: string; district?: string }) => req<{ me: Me; districts: string[] }>('/play/me', { method: 'POST', body }),
  open: (item: number) => req<{ ok: true }>('/play/open', { method: 'POST', body: { item } }),
  answer: (item: number, value: string | number | number[] | null) => req<AnswerResult>('/play/answer', { method: 'POST', body: { item, value } }),
  board: (q: { game?: string; district?: string; scope?: 'all' | 'week' | 'month' | '' } = {}) => {
    const p = new URLSearchParams()
    if (q.game) p.set('game', q.game)
    if (q.district) p.set('district', q.district)
    if (q.scope) p.set('scope', q.scope)
    const s = p.toString()
    return req<Board>(`/play/board${s ? `?${s}` : ''}`)
  },
  // phase 3–4
  event: (kind: 'share' | 'read', game: string) => req<{ ok: true }>('/play/event', { method: 'POST', body: { kind, game } }).catch(() => undefined),
  league: (month?: string) => req<League>(`/play/league${month ? `?month=${month}` : ''}`),
  cert: (month: string, code: string) => req<{ ok: boolean; nick?: string; district?: string; title?: string; score?: number; label?: string }>(`/play/cert?month=${month}&code=${encodeURIComponent(code)}`),
  prep: (month?: string) => req<Prep>(`/play/prep${month ? `?month=${month}` : ''}`),
  civicList: (kind: 'problem' | 'claim', q: { district?: string; sort?: 'top' | 'new'; page?: number } = {}) => {
    const p = new URLSearchParams({ kind })
    if (q.district) p.set('district', q.district)
    if (q.sort) p.set('sort', q.sort)
    if (q.page) p.set('page', String(q.page))
    return req<{ rows: CivicItem[]; total: number; more: boolean; page: number }>(`/civic/list?${p.toString()}`)
  },
  civicVote: (id: number) => req<{ id: number; votes: number; voted: boolean }>('/civic/vote', { method: 'POST', body: { id } }),
  civicSubmit: (f: FormData) => req<{ ok: true; id: number; msg: string }>('/civic/submit', { method: 'POST', body: f }),
  civicMine: () => req<{ rows: CivicItem[] }>('/civic/mine'),
  factHub: () => req<FactHub>('/civic/factcheck'),
  solutions: () => req<Solutions>('/civic/solutions'),
  heroVote: (id: number) => req<Solutions>('/civic/hero-vote', { method: 'POST', body: { id } }),
  area: (district?: string) => req<Area>(`/civic/area${district ? `?district=${encodeURIComponent(district)}` : ''}`),
}
