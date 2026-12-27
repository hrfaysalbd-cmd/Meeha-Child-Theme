// মিহা খেলা — talks to newsroom-os (nros/v1/play/*) on the main site. Answers are checked there.

export const API_BASE: string = (import.meta.env.VITE_API_BASE as string | undefined) || 'https://meeha.news/wp-json/nros/v1'
export const SITE_URL: string = (import.meta.env.VITE_SITE_URL as string | undefined) || 'https://meeha.news'

const TOKEN_KEY = 'meeha-khela:token'

export type GameKey = 'quiz' | 'truth' | 'quote' | 'word' | 'number' | 'order' | 'map' | 'price'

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
  // phase 2
  cards?: string[]
  step?: number
  when?: string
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
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json'
  const t = withPlayer ? token() : null
  if (t) headers['X-Meeha-Player'] = t
  let res: Response
  try {
    res = await fetch(API_BASE + path, {
      method: opts.method ?? 'GET',
      headers,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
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
  board: (q: { game?: string; district?: string; scope?: 'all' | 'week' | '' } = {}) => {
    const p = new URLSearchParams()
    if (q.game) p.set('game', q.game)
    if (q.district) p.set('district', q.district)
    if (q.scope) p.set('scope', q.scope)
    const s = p.toString()
    return req<Board>(`/play/board${s ? `?${s}` : ''}`)
  },
}
