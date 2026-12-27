/**
 * r72 (Hafiz) — finished slides and cards go to the video studio in one press.
 *
 * The studio lives in a tab of its own, so the pictures wait in this browser (IndexedDB) and the two tabs
 * talk over a BroadcastChannel. Nothing is uploaded. The last few sets stay, to be used again from the
 * studio's media panel.
 */
import { useEffect, useState } from 'react'

export type CardCanvas = '9:16' | '4:5' | '1:1'
export interface CardItem {
  name: string
  blob: Blob
  /** Seconds it takes to read. */
  read: number
}
export interface CardSet {
  id: string
  kind: 'carousel' | 'card'
  title: string
  canvas: CardCanvas
  at: number
  items: CardItem[]
}
export interface OpenProject {
  id: string
  name: string
}
type Say =
  | { t: 'who' }
  | { t: 'here'; id: string; name: string }
  | { t: 'gone'; id: string }
  | { t: 'add'; to: string; set: string }
  | { t: 'added'; to: string; set: string; error?: string }
  | { t: 'step'; set: string; text: string }
  | { t: 'failed'; set: string; text: string }

const DB = 'meeha-studio-inbox'
const STORE = 'sets'
const KEEP = 10

export function channel(on: (m: Say) => void) {
  const c = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(DB)
  if (c) c.onmessage = (e) => on(e.data as Say)
  return { say: (m: Say) => c?.postMessage(m), close: () => c?.close() }
}

async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await new Promise<IDBDatabase>((ok, no) => {
    const r = indexedDB.open(DB, 1)
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'id' })
    r.onsuccess = () => ok(r.result)
    r.onerror = () => no(r.error)
  })
  try {
    return await new Promise<T>((ok, no) => {
      const tx = db.transaction(STORE, mode)
      const r = fn(tx.objectStore(STORE))
      tx.oncomplete = () => ok(r.result)
      tx.onerror = tx.onabort = () => no(tx.error)
    })
  } finally {
    db.close()
  }
}

export const listSets = async (): Promise<CardSet[]> => ((await run('readonly', (s) => s.getAll())) as CardSet[]).sort((a, b) => b.at - a.at)
export const getSet = async (id: string) => (await run('readonly', (s) => s.get(id))) as CardSet | undefined
export const dropSet = (id: string) => run('readwrite', (s) => s.delete(id))
export async function saveSet(set: CardSet) {
  await run('readwrite', (s) => s.put(set))
  for (const old of (await listSets()).slice(KEEP)) await dropSet(old.id)
}

/** The set made at or after `since`; it may still be being drawn in the other tab. */
export function waitForSet(id: string, since: number, onStep: (text: string) => void, signal: AbortSignal): Promise<CardSet | null> {
  return new Promise((ok, no) => {
    let heard = Date.now()
    let timer = 0
    const c = channel((m) => {
      if (!('set' in m) || m.set !== id) return
      heard = Date.now()
      if (m.t === 'step') onStep(m.text)
      if (m.t === 'failed') end(() => no(new Error(m.text)))
    })
    const end = (fn: () => void) => {
      clearTimeout(timer)
      c.close()
      signal.removeEventListener('abort', stop)
      fn()
    }
    const stop = () => end(() => ok(null))
    signal.addEventListener('abort', stop)
    const look = async () => {
      try {
        const x = await getSet(id)
        if (signal.aborted) return
        if (x && x.at >= since) return end(() => ok(x))
      } catch (e) {
        return end(() => no(e))
      }
      // the other tab was closed, or this address was opened again much later
      if (Date.now() - heard > 45000) return end(() => ok(null))
      timer = window.setTimeout(() => void look(), 400)
    }
    void look()
  })
}

/** The projects open in the studio right now, in other tabs. */
export function useOpenProjects(): OpenProject[] {
  const [list, setList] = useState<OpenProject[]>([])
  useEffect(() => {
    const c = channel((m) => {
      if (m.t === 'here') setList((l) => [...l.filter((x) => x.id !== m.id), { id: m.id, name: m.name }])
      if (m.t === 'gone') setList((l) => l.filter((x) => x.id !== m.id))
    })
    const ask = () => {
      c.say({ t: 'who' })
    }
    ask()
    window.addEventListener('focus', ask)
    return () => {
      window.removeEventListener('focus', ask)
      c.close()
    }
  }, [])
  return list
}
