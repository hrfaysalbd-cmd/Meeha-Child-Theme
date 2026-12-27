/** r71 — a recorded call onto the timeline, and the edits that keep all its pieces alike. */
import { cancelled } from '../actions'
import { insertAt, mainTrack, newClip, onTrack, endCards, type Clip, type Project } from '../model'
import type { Studio } from '../store'
import { tr } from '../i18n'
import { newCall, tidyTurns, type CallData, type CallTalk, type Turn } from './data'
import { scanCall } from './scan'

export async function listen(s: Studio, id: string, at: (r: number) => void, signal: AbortSignal): Promise<CallTalk> {
  const f = s.bank.files.get(id)
  const m = s.p.media.find((x) => x.id === id)
  if (!f || !m) throw new Error(tr('রেকর্ডের ফাইলটি পাওয়া যাচ্ছে না।'))
  return scanCall(f, m.duration, at, signal)
}
const withTalk = (p: Project, id: string, talk: CallTalk): Project => ({ ...p, media: p.media.map((m) => (m.id === id ? { ...m, talk } : m)) })

/** What the desk is told about who-speaks-when: how far it can be trusted. */
export const trust = (t: CallTalk) =>
  t.how === 'channels'
    ? tr('রেকর্ডে দুজনের শব্দ আলাদা ট্র্যাকে আছে, তাই কে কখন বলছেন তা সরাসরি ধরা গেছে।')
    : t.how === 'none'
      ? tr('দুজনের কণ্ঠ আলাদা করা যায়নি। চালিয়ে শুনতে শুনতে নামের বোতাম চাপুন, সেখান থেকে তিনি বলছেন ধরা হবে।')
      : t.sure > 0.55
        ? tr('কণ্ঠ শুনে দুজনকে আলাদা করা হয়েছে, পার্থক্য স্পষ্ট। তবু প্রকাশের আগে একবার মিলিয়ে নিন।')
        : tr('কণ্ঠ শুনে আন্দাজে আলাদা করা হয়েছে, কিছু জায়গায় ভুল থাকতে পারে। তালিকা দেখে ঠিক করে নিন।')

export async function makeCall(s: Studio, media: string, d: Partial<CallData>, at: (r: number) => void, signal: AbortSignal) {
  const m0 = s.p.media.find((x) => x.id === media)
  if (!m0?.hasAudio) throw new Error(tr('আগে কল রেকর্ডের ফাইলটি দিন।'))
  if (mainTrack(s.p).locked) throw new Error(tr('মূল সারির তালা খুলে আবার চেষ্টা করুন।'))
  let talk = m0.talk
  try {
    talk ??= await listen(s, media, at, signal)
  } catch (e) {
    if (cancelled(e)) throw e
    throw new Error(tr('রেকর্ডটি পড়া যায়নি: {0}', e instanceof Error ? e.message : ''))
  }
  const heard = talk
  const clip = newClip('call', { media, dur: Math.max(0.3, Math.floor(m0.duration * 30) / 30), call: newCall(d) })
  s.edit((p) => {
    const main = mainTrack(p)
    const card = endCards(p)[0]
    const end = card ? card.start : onTrack(p, main.id).reduce((n, c) => Math.max(n, c.start + c.dur), 0)
    return insertAt(withTalk(p, media, heard), end, [clip])
  })
  s.select([clip.id])
  s.player.seek(s.p.clips.find((c) => c.id === clip.id)?.start ?? 0)
  s.notify({ text: trust(heard) })
}

/** Every piece of one call looks the same: a change goes to all of them. */
export function setCall(s: Studio, c: Clip, d: Partial<CallData>, key = '') {
  s.edit((p) => ({ ...p, clips: p.clips.map((x) => (x.call && x.media === c.media ? { ...x, call: { ...x.call, ...d } } : x)) }), key && `call:${c.media}:${key}`)
}
export function setTurns(s: Studio, id: string, fn: (t: Turn[]) => Turn[], key = '') {
  s.edit((p) => {
    const talk = p.media.find((m) => m.id === id)?.talk
    return talk ? withTalk(p, id, { ...talk, turns: tidyTurns(fn(talk.turns)) }) : p
  }, key && `turns:${id}:${key}`)
}
export const setTalk = (s: Studio, id: string, talk: CallTalk) => s.edit((p) => withTalk(p, id, talk))

/**
 * A pasted transcript onto the turns: one line for one turn. A line that begins with a person's
 * name goes to that person's next turn.
 */
export function pourLines(turns: Turn[], raw: string, names: [string, string]): { turns: Turn[]; left: number } {
  const out = turns.map((t) => ({ ...t, text: '' }))
  let i = 0
  let left = 0
  for (const line of raw.split('\n').map((l) => l.trim()).filter(Boolean)) {
    const m = /^([^:：]{1,40})[:：]\s*(.+)$/.exec(line)
    const who = m ? names.findIndex((n) => n && (n === m[1].trim() || n.split(' ')[0] === m[1].trim())) : -1
    const text = m && (who >= 0 || /^(ক|খ|[১২12])$/.test(m[1].trim())) ? m[2] : line
    const want = who >= 0 ? who : m && /^[ক১1]$/.test(m[1].trim()) ? 0 : m && /^[খ২2]$/.test(m[1].trim()) ? 1 : -1
    // the same person's next line belongs to the turn already begun
    if (want >= 0 && i > 0 && out[i - 1].who === want) {
      out[i - 1].text = `${out[i - 1].text} ${text}`.trim()
      continue
    }
    while (want >= 0 && i < out.length && out[i].who !== want && out[i].who !== 2) i++
    if (i >= out.length) {
      left++
      continue
    }
    out[i++].text = text.slice(0, 400)
  }
  return { turns: out, left }
}
