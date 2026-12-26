/**
 * r68 — the studio's two languages. The words in the code are Bengali; `tr()` gives the English of the
 * same sentence when English is chosen, and the Bengali itself otherwise (also for anything not in the
 * list, such as a name the user typed). What goes into the video is never translated.
 */
import { useSyncExternalStore } from 'react'
import { EN } from './en'
import { bnDigits } from '../lib/videoEdit/motion'

export type Lang = 'bn' | 'en'
const KEY = 'meeha-studio3:lang'
let lang: Lang = 'bn'
try {
  if (localStorage.getItem(KEY) === 'en') lang = 'en'
} catch {
  // private mode: Bengali
}
const subs = new Set<() => void>()

export const getLang = () => lang
export function setLang(l: Lang) {
  lang = l
  try {
    localStorage.setItem(KEY, l)
  } catch {
    // the choice lasts for this visit
  }
  subs.forEach((f) => f())
}
export const useLang = () => useSyncExternalStore((f) => (subs.add(f), () => void subs.delete(f)), getLang)

/** `{0}`, `{1}` … are filled with the values that follow. */
export function tr(text: string, ...values: unknown[]): string {
  const s = lang === 'en' ? (EN[text] ?? text) : text
  return values.length ? s.replace(/\{(\d)\}/g, (_, i) => String(values[Number(i)] ?? '')) : s
}
/** Digits as the chosen language writes them. */
export const digits = (s: string) => (lang === 'en' ? s : bnDigits(s))
