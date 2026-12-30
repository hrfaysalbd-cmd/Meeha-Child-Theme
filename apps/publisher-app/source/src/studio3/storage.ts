/**
 * r66 — where the studio keeps things: a folder on the user's own computer.
 *
 *   <chosen folder>/<project>/project.json   the edit (a few KB, saved every few seconds)
 *                            /media/…        the videos, pictures and sounds
 *                            /cache/…        light copies for editing + the cover picture (safe to delete)
 *                            /renders/…      finished videos
 *
 * Chrome / Edge on a computer give real folders (File System Access API). Elsewhere (phones,
 * Firefox, Safari) the same code runs on the browser's private storage, and the screen says so.
 */
import { normalizeProject, type MediaItem, type Project } from './model'
import { tr } from './i18n'

export type Dir = FileSystemDirectoryHandle
export type StoreMode = 'folder' | 'browser'

type PermDir = Dir & {
  queryPermission?: (d: { mode: 'readwrite' }) => Promise<PermissionState>
  requestPermission?: (d: { mode: 'readwrite' }) => Promise<PermissionState>
}
type PickerWindow = Window & { showDirectoryPicker?: (o?: { id?: string; mode?: 'readwrite'; startIn?: string }) => Promise<Dir> }

export const canUseFolder = () => typeof (window as PickerWindow).showDirectoryPicker === 'function'
export const canUseBrowserStore = () => typeof navigator !== 'undefined' && !!navigator.storage?.getDirectory

// ---- remembering the folder (a handle can only live in IndexedDB) ----

const DB = 'meeha-studio3'
function idb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(DB, 1)
    r.onupgradeneeded = () => r.result.createObjectStore('kv')
    r.onsuccess = () => resolve(r.result)
    r.onerror = () => reject(r.error)
  })
}
async function kv<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  const db = await idb()
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction('kv', mode)
      const r = run(tx.objectStore('kv'))
      tx.oncomplete = () => resolve(r.result as T)
      tx.onerror = () => reject(tx.error)
      tx.onabort = () => reject(tx.error)
    })
  } finally {
    db.close()
  }
}
const kvGet = <T>(k: string) => kv<T | undefined>('readonly', (s) => s.get(k)).catch(() => undefined)
const kvSet = (k: string, v: unknown) => kv('readwrite', (s) => s.put(v, k)).catch(() => undefined)

export async function rememberedFolder(): Promise<{ dir: Dir; ready: boolean } | null> {
  if (!canUseFolder()) return null
  const dir = (await kvGet<Dir>('root')) as PermDir | undefined
  if (!dir) return null
  const state = dir.queryPermission ? await dir.queryPermission({ mode: 'readwrite' }).catch(() => 'prompt' as const) : 'granted'
  return { dir, ready: state === 'granted' }
}

/** Must run from a click: the browser shows its "Allow" box. */
export async function allowFolder(dir: Dir): Promise<boolean> {
  const d = dir as PermDir
  return d.requestPermission ? (await d.requestPermission({ mode: 'readwrite' })) === 'granted' : true
}

export async function pickFolder(): Promise<Dir | null> {
  try {
    const dir = await (window as PickerWindow).showDirectoryPicker!({ id: 'meeha-studio', mode: 'readwrite', startIn: 'videos' })
    await kvSet('root', dir)
    return dir
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') return null
    throw e
  }
}

export async function browserFolder(): Promise<Dir> {
  // ask the browser not to clear it when the disk gets tight
  navigator.storage.persist?.().catch(() => undefined)
  return (await navigator.storage.getDirectory()).getDirectoryHandle('meeha-studio', { create: true })
}

// ---- small file helpers ----

const isMissing = (e: unknown) => e instanceof DOMException && (e.name === 'NotFoundError' || e.name === 'TypeMismatchError')

export async function* entries(dir: Dir): AsyncGenerator<FileSystemHandle> {
  for await (const h of (dir as unknown as { values(): AsyncIterable<FileSystemHandle> }).values()) yield h
}

const segs = (path: string) => path.split('/').filter(Boolean)

export async function fileAt(dir: Dir, path: string, create = false): Promise<FileSystemFileHandle> {
  const parts = segs(path)
  let d = dir
  for (const p of parts.slice(0, -1)) d = await d.getDirectoryHandle(p, { create })
  return d.getFileHandle(parts[parts.length - 1], { create })
}

export async function readFile(dir: Dir, path: string): Promise<File | null> {
  try {
    return await (await fileAt(dir, path)).getFile()
  } catch (e) {
    if (isMissing(e)) return null
    throw e
  }
}

/** Writes a whole file; the old one stays intact until the new one is complete. */
export async function writeFile(dir: Dir, path: string, data: Blob | string) {
  const w = await (await fileAt(dir, path, true)).createWritable()
  try {
    await w.write(data)
    await w.close()
  } catch (e) {
    await w.abort().catch(() => undefined)
    throw e
  }
}

export async function removeFile(dir: Dir, path: string) {
  const parts = segs(path)
  try {
    let d = dir
    for (const p of parts.slice(0, -1)) d = await d.getDirectoryHandle(p)
    await d.removeEntry(parts[parts.length - 1])
  } catch (e) {
    if (!isMissing(e)) throw e
  }
}

/** Windows refuses these in names; Bengali letters are fine. */
export function safeName(name: string, max = 60) {
  const s = name.normalize('NFC').replace(/[\\/:*?"<>|\p{Cc}]+/gu, ' ').replace(/\s+/g, ' ').trim().replace(/^\.+|[. ]+$/g, '')
  return [...s].slice(0, max).join('').trim() || 'video'
}

const splitExt = (n: string): [string, string] => {
  const m = /^(.*?)(\.[A-Za-z0-9]{1,5})?$/.exec(n)
  return [m?.[1] || n, (m?.[2] ?? '').toLowerCase()]
}

/** A name not yet taken in `sub` ("clip.mp4" → "clip-2.mp4"). */
export async function freeName(dir: Dir, sub: string, name: string): Promise<string> {
  const [b, ext] = splitExt(name)
  const base = safeName(b)
  for (let i = 1; ; i++) {
    const path = `${sub}/${base}${i > 1 ? `-${i}` : ''}${ext}`
    if (!(await readFile(dir, path))) return path
  }
}

/** Copies a file into the project with progress (a 2 GB video never sits in memory). */
export async function copyIn(dir: Dir, path: string, file: Blob, onProgress?: (r: number) => void, signal?: AbortSignal) {
  const w = await (await fileAt(dir, path, true)).createWritable()
  try {
    const STEP = 8 * 1024 * 1024
    for (let at = 0; at < file.size; at += STEP) {
      if (signal?.aborted) throw new DOMException('cancelled', 'AbortError')
      await w.write(file.slice(at, at + STEP))
      onProgress?.(Math.min(1, (at + STEP) / file.size))
    }
    await w.close()
  } catch (e) {
    await w.abort().catch(() => undefined)
    await removeFile(dir, path).catch(() => undefined)
    throw e
  }
}

// ---- projects ----

export interface ProjectInfo {
  folder: string
  id: string
  name: string
  updated: number
  canvas: Project['canvas']
  seconds: number
  sourceVideo: number | null
  /** r76: the one news it was made from (0 = none, or a bulletin of several). */
  sourceNews: number
  thumb: Blob | null
}

export async function listProjects(root: Dir): Promise<ProjectInfo[]> {
  const out: ProjectInfo[] = []
  for await (const h of entries(root)) {
    if (h.kind !== 'directory') continue
    try {
      const dir = h as Dir
      const f = await readFile(dir, 'project.json')
      if (!f) continue
      const p = normalizeProject(JSON.parse(await f.text()))
      if (!p) continue
      out.push({
        folder: h.name,
        id: p.id,
        name: p.name,
        updated: p.updated,
        canvas: p.canvas,
        seconds: p.clips.reduce((m, c) => Math.max(m, c.start + c.dur), 0),
        sourceVideo: p.source?.videoId ?? null,
        sourceNews: p.news?.length === 1 ? p.news[0].id : 0,
        thumb: await readFile(dir, 'cache/cover.jpg'),
      })
    } catch {
      // one broken folder must not hide the others
    }
  }
  return out.sort((a, b) => b.updated - a.updated)
}

export async function createProject(root: Dir, p: Project): Promise<{ dir: Dir; folder: string }> {
  const base = safeName(p.name, 50)
  let folder = base
  for (let i = 2; ; i++) {
    try {
      await root.getDirectoryHandle(folder)
      folder = `${base} ${i}`
    } catch (e) {
      if (!isMissing(e)) throw e
      break
    }
  }
  const dir = await root.getDirectoryHandle(folder, { create: true })
  await dir.getDirectoryHandle('media', { create: true })
  await saveProject(dir, p)
  return { dir, folder }
}

export async function openProject(root: Dir, folder: string): Promise<{ dir: Dir; project: Project }> {
  const dir = await root.getDirectoryHandle(folder)
  let project: Project | null = null
  for (const name of ['project.json', 'project.backup.json']) {
    const f = await readFile(dir, name)
    if (!f) continue
    try {
      project = normalizeProject(JSON.parse(await f.text()))
    } catch {
      project = null
    }
    if (project) break
  }
  if (!project) throw new Error(tr('এই ফোল্ডারের প্রজেক্ট ফাইলটি পড়া যাচ্ছে না।'))
  return { dir, project }
}

export const saveProject = (dir: Dir, p: Project) => writeFile(dir, 'project.json', JSON.stringify(p))
/** The state the project was opened in: the way back if a file ever breaks. */
export const saveOpenCopy = (dir: Dir, p: Project) => writeFile(dir, 'project.backup.json', JSON.stringify(p))

export async function deleteProject(root: Dir, folder: string) {
  await root.removeEntry(folder, { recursive: true })
}

// ---- missing files ----

export interface FoundFile {
  item: MediaItem
  file: File
  /** Already in this project's media folder (only renamed): nothing to copy. */
  path?: string
}

/**
 * Looks for lost files by name and size, then by size alone (a renamed file), in the project's
 * folder first and then in the rest of the chosen folder.
 */
export async function searchLost(root: Dir, project: Dir, lost: MediaItem[]): Promise<FoundFile[]> {
  const left = new Map(lost.map((m) => [m.id, m]))
  const bySize = new Map<string, Omit<FoundFile, 'item'>>()
  const found: FoundFile[] = []
  let seen = 0
  let inside = true
  const walk = async (dir: Dir, depth: number, here = ''): Promise<void> => {
    const subs: Dir[] = []
    for await (const h of entries(dir)) {
      if (!left.size || seen > 5000) return
      if (h.kind === 'directory') {
        if (h.name !== 'cache' && h.name !== 'renders') subs.push(h as Dir)
        continue
      }
      seen++
      const file = await (h as FileSystemFileHandle).getFile().catch(() => null)
      if (!file || !file.size) continue
      const at = here === 'media' ? { path: `media/${h.name}` } : {}
      for (const m of left.values()) {
        if (m.size !== file.size) continue
        const stored = segs(m.path).pop()
        if (file.name === stored || file.name === m.name) {
          found.push({ item: m, file, ...at })
          left.delete(m.id)
          bySize.delete(m.id)
        } else if (splitExt(file.name)[1] === splitExt(stored ?? '')[1] && !bySize.has(m.id)) bySize.set(m.id, { file, ...at })
      }
    }
    if (depth > 0) for (const s of subs) await walk(s, depth - 1, inside ? s.name : '')
  }
  await walk(project, 1)
  inside = false
  if (left.size) await walk(root, 3)
  for (const [id, f] of bySize) if (left.has(id)) found.push({ item: left.get(id)!, ...f })
  return found
}

/** Only one tab may write a project; null when another one has it open. */
export function lockProject(id: string): Promise<(() => void) | null> {
  if (!navigator.locks) return Promise.resolve(() => undefined)
  return new Promise((resolve) => {
    navigator.locks
      .request(`meeha-studio-${id}`, { ifAvailable: true }, (lock) => {
        if (!lock) {
          resolve(null)
          return
        }
        return new Promise<void>((release) => resolve(() => release()))
      })
      .catch(() => resolve(() => undefined))
  })
}
