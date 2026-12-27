/**
 * Round 70 — "মূল শব্দ নিজে রঙিন": which words of a headline could carry the
 * highlight colour. Plain rules, no AI and nothing sent anywhere: a quoted
 * phrase, a number with its unit, a strong news word, the part before a
 * colon. The button steps through the candidates.
 */
const UNIT = 'শতাংশ|লাখ|কোটি|হাজার|টাকা|ডলার|জন|জনের|দিন|দিনের|বছর|বছরের|মাস|ঘণ্টা|কিলোমিটার|মিটার|টি|টির|গ্রাম|জেলা|জেলায়|রান|রানে|উইকেট|উইকেটে|গোল|গোলে|দফা|মামলা|আসন'
const STRONG =
  'নিহত|আহত|মৃত্যু|গ্রেপ্তার|আটক|বরখাস্ত|নিষেধাজ্ঞা|নিষিদ্ধ|স্থগিত|বাতিল|পদত্যাগ|ধর্মঘট|অবরোধ|কারফিউ|জরুরি|সতর্কতা|সতর্কসংকেত|ভূমিকম্প|বন্যা|ঘূর্ণিঝড়|অগ্নিকাণ্ড|আগুন|দুর্ঘটনা|রেকর্ড|ইতিহাস|চ্যাম্পিয়ন|জয়|ফাইনাল|দুর্নীতি|অভিযোগ|রায়|মৃত্যুদণ্ড|যাবজ্জীবন|নির্বাচন|বাজেট|বিক্ষোভ|সংঘর্ষ|নিখোঁজ|উদ্ধার'

const plain = (s: string) => s.replace(/\*\*/g, '')

/** Ranges [from, to) of the plain text worth marking, best first. */
export function markCandidates(text: string): [number, number][] {
  const t = plain(text)
  const out: [number, number][] = []
  const add = (a: number, b: number) => {
    while (a < b && /\s/.test(t[a])) a++
    while (b > a && /[\s,;:।!?]/.test(t[b - 1])) b--
    // marking everything marks nothing
    if (b - a < 2 || b - a > Math.max(6, t.trim().length * 0.65) || out.some((o) => a < o[1] && b > o[0])) return
    out.push([a, b])
  }
  for (const m of t.matchAll(/[“"‘']([^“”"‘’']{2,48})[”"’']/g)) add(m.index + 1, m.index + 1 + m[1].length)
  for (const m of t.matchAll(new RegExp(`[০-৯0-9][০-৯0-9,.]*%?(?:\\s*(?:${UNIT})(?=[\\s,;:।!?]|$)){0,3}`, 'gu'))) add(m.index, m.index + m[0].length)
  for (const m of t.matchAll(new RegExp(`(?<=^|[\\s“‘"',(])(?:${STRONG})[ঁ-৿]{0,3}(?=[\\s,;:।!?”’"')]|$)`, 'gu'))) add(m.index, m.index + m[0].length)
  const colon = t.search(/[:：]/)
  if (colon > 1 && t.slice(0, colon).trim().split(/\s+/).length <= 4) add(0, colon)
  return out
}

/** The text with its next candidate marked; after the last one the marks go away. Null = nothing to suggest. */
export function autoMark(text: string): string | null {
  const list = markCandidates(text)
  if (!list.length) return null
  const t = plain(text)
  const put = ([a, b]: [number, number]) => `${t.slice(0, a)}**${t.slice(a, b)}**${t.slice(b)}`
  const at = list.findIndex((r) => put(r) === text)
  if (at === list.length - 1) return t
  return put(list[at + 1])
}
