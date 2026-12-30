/** r75 — slides and cards from the carousel and photocard studios, in a new project or in the open one. */
import type { CardSet } from '../lib/studioInbox'
import { digits, tr } from './i18n'
import { probe } from './media'
import { bodyEnd, insertAt, mainTrack, newClip, newProject, snapFrame, uid, type Clip, type MediaItem } from './model'
import { copyIn, createProject, freeName, readFile, saveProject, type Dir } from './storage'
import type { Studio } from './store'

/** Slides keep still and whole for as long as they take to read, and push each other aside like a swipe. */
const cardClips = (items: { media: string; read: number }[], first: Clip['trans']) =>
  items.map((x, i) => newClip('image', { media: x.media, dur: snapFrame(x.read + (i ? 0.6 : 0)), fit: 'blur', motion: 'still', trans: i ? 'x-left' : first }))

/** Returns the new project's folder. */
export async function projectFromCards(root: Dir, set: CardSet): Promise<string> {
  let p = newProject(set.title, set.canvas)
  const { dir, folder } = await createProject(root, p)
  try {
    const media: MediaItem[] = []
    for (const x of set.items) {
      const path = await freeName(dir, 'media', x.name)
      await copyIn(dir, path, x.blob)
      const f = (await readFile(dir, path))!
      media.push({ id: uid(), name: path.slice(6), path, size: f.size, ...(await probe(f)) })
    }
    p = insertAt({ ...p, media }, 0, cardClips(media.map((m, i) => ({ media: m.id, read: set.items[i].read })), 'none'))
    await saveProject(dir, p)
    return folder
  } catch (e) {
    await root.removeEntry(folder, { recursive: true }).catch(() => undefined)
    throw e
  }
}

/** Into the open project: after everything that is there, or only into its media. */
export async function takeCards(s: Studio, set: CardSet, place: 'end' | 'none') {
  if (place === 'end' && mainTrack(s.p).locked) throw new Error(tr('মূল সারির তালা খুলে আবার চেষ্টা করুন।'))
  const got: { media: string; read: number }[] = []
  for (const x of set.items) {
    const m = await s.takeOne(new File([x.blob], x.name, { type: x.blob.type }), ['image'])
    if (m) got.push({ media: m.id, read: x.read })
  }
  if (!got.length) throw new Error(tr('ছবিগুলো আনা গেল না।'))
  const n = digits(String(got.length))
  if (place === 'none') return s.notify({ text: tr('{0}টি ছবি মিডিয়ায় এসেছে।', n) })
  const at = bodyEnd(s.p)
  s.edit((p) => insertAt(p, at, cardClips(got, at > 0.05 ? 'x-left' : 'none')))
  s.player.seek(at)
  s.notify({ text: tr('{0}টি ছবি টাইমলাইনের শেষে বসেছে।', n), action: { label: tr('ফিরিয়ে আনুন'), run: () => s.undo() } })
}
