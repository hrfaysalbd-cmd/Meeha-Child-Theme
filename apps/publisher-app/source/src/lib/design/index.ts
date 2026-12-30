/**
 * r60 — ডিজাইন স্টুডিও: every template, by category.
 */
import { CERTS } from './certs'
import { CATEGORIES, type Template } from './engine'
import { EVENT_TEMPLATES } from './events'
import { NEWSROOM } from './newsroom'
import { MILESTONES, SOCIAL_TEMPLATES } from './social'
import { STYLES } from './styles'
import { THUMBS } from './thumbs'

export const TEMPLATES: Template[] = [...STYLES, ...THUMBS, ...CERTS, ...EVENT_TEMPLATES, ...SOCIAL_TEMPLATES, ...MILESTONES, ...NEWSROOM]

export const templateOf = (key: string | null | undefined) => TEMPLATES.find((t) => t.key === key) ?? null
export const byCategory = (cat: string) => TEMPLATES.filter((t) => t.cat === cat)
export { CATEGORIES }
