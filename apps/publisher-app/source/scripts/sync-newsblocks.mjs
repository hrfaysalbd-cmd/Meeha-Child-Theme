// r61 — copies the theme's news-block renderer + styles (theme/meeha/assets/js/newsblocks.js,
// assets/css/newsblocks.css) into src/lib/newsBlocks/site/, so the editor saves and shows exactly
// what the site draws. Runs before every build; when the theme folder is not next to apps/ (the
// release zip's source/ folder) the committed copies are used as they are.
import { copyFileSync, existsSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const theme = join(here, '../../../../theme/meeha/assets')
const out = join(here, '../src/lib/newsBlocks/site')
if (!existsSync(join(theme, 'js/newsblocks.js'))) {
  console.log('theme/meeha not found — using the committed news-block files')
  process.exit(0)
}
mkdirSync(out, { recursive: true })
copyFileSync(join(theme, 'js/newsblocks.js'), join(out, 'newsblocks.js'))
copyFileSync(join(theme, 'css/newsblocks.css'), join(out, 'newsblocks.css'))
console.log('news blocks copied to src/lib/newsBlocks/site/')
