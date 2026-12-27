/**
 * r70 — "আগের সংস্করণ": how the edit stood at other moments, in the project's own folder
 * (`versions.json`: the recipe only, no media). One is kept by itself each time the project is
 * opened after a change, and before the automatic tidy-up; the rest when the user asks.
 */
import { normalizeProject, type Project } from './model'
import { readFile, writeFile, type Dir } from './storage'

const FILE = 'versions.json'
const AUTO = 8
const NAMED = 20

export interface Version {
  at: number
  name: string
  auto: boolean
  project: Project
}

export async function listVersions(dir: Dir): Promise<Version[]> {
  const f = await readFile(dir, FILE).catch(() => null)
  if (!f) return []
  try {
    const l = JSON.parse(await f.text())
    return (Array.isArray(l) ? l : []).flatMap((x) => {
      const project = normalizeProject(x?.project)
      return project && typeof x.at === 'number' ? [{ at: x.at, name: String(x.name ?? '').slice(0, 60), auto: !!x.auto, project }] : []
    })
  } catch {
    return []
  }
}
const save = (dir: Dir, l: Version[]) => writeFile(dir, FILE, JSON.stringify(l))

/** Null when nothing changed since the newest one (or nothing is on the timeline yet). */
export async function keepVersion(dir: Dir, project: Project, name: string, auto: boolean): Promise<Version[] | null> {
  if (!project.clips.length) return null
  const have = await listVersions(dir)
  if (auto && have[0] && JSON.stringify([have[0].project.clips, have[0].project.canvas]) === JSON.stringify([project.clips, project.canvas])) return null
  const all = [{ at: Date.now(), name, auto, project }, ...have]
  const next = [...all.filter((x) => x.auto).slice(0, AUTO), ...all.filter((x) => !x.auto).slice(0, NAMED)].sort((a, b) => b.at - a.at)
  await save(dir, next)
  return next
}
export async function dropVersion(dir: Dir, at: number): Promise<Version[]> {
  const next = (await listVersions(dir)).filter((x) => x.at !== at)
  await save(dir, next)
  return next
}
