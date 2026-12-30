/** A script into lines short enough for the screen: at line ends, then sentences, then commas, then words. */
export function cutLines(raw: string, most = 90): string[] {
  const out: string[] = []
  const fit = (s: string, seps: RegExp[]): void => {
    const text = s.trim()
    if (!text) return
    if (text.length <= most || !seps.length) {
      if (text.length <= most) out.push(text)
      else {
        let line = ''
        for (const w of text.split(/\s+/)) {
          if (line && `${line} ${w}`.length > most) {
            out.push(line)
            line = w
          } else line = line ? `${line} ${w}` : w
        }
        if (line) out.push(line)
      }
      return
    }
    let line = ''
    for (const part of text.split(seps[0])) {
      if (line && `${line} ${part}`.length > most) {
        fit(line, seps.slice(1))
        line = part
      } else line = line ? `${line} ${part}` : part
    }
    fit(line, seps.slice(1))
  }
  for (const l of raw.split('\n')) fit(l, [/(?<=[।?!])\s+/, /(?<=[,;:])\s+/])
  return out.slice(0, 60)
}
