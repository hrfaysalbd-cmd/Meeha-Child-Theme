// r54 — files for "ব্যাকগ্রাউন্ড মুছুন" (in-browser background removal, MediaPipe Image Segmenter):
// the WebAssembly runtime from node_modules and the two person models, into public/segment/<version>/.
// The folder is not kept in git (the models are ~16 MB); `npm run build` runs this first. Without network
// the build still goes on: the app then loads the same files from Google's/jsDelivr's servers instead.
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const pkg = join(here, '../node_modules/@mediapipe/tasks-vision')
// one folder per runtime version, so a long browser cache never pairs a new app with an old runtime
const version = existsSync(join(pkg, 'package.json')) ? JSON.parse(readFileSync(join(pkg, 'package.json'), 'utf8')).version : 'x'
const root = join(here, '../public/segment')
const out = join(root, version)
mkdirSync(out, { recursive: true })

for (const f of ['vision_wasm_internal.js', 'vision_wasm_internal.wasm']) {
  const src = join(pkg, 'wasm', f)
  if (existsSync(src)) copyFileSync(src, join(out, f))
  else console.warn(`segment: ${f} not found in node_modules (run npm install)`)
}

const MODELS = {
  'selfie_multiclass.tflite':
    'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/latest/selfie_multiclass_256x256.tflite',
  'selfie.tflite': 'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite',
}
for (const [name, url] of Object.entries(MODELS)) {
  const dest = join(out, name)
  if (existsSync(dest) && statSync(dest).size > 100000) continue
  try {
    const r = await fetch(url)
    if (!r.ok) throw new Error(`HTTP ${r.status}`)
    writeFileSync(dest, Buffer.from(await r.arrayBuffer()))
    console.log(`segment: ${name} downloaded`)
  } catch (e) {
    console.warn(`segment: could not download ${name} (${e.message}); the app will fetch it from Google at run time`)
  }
}
console.log(`segment files ready in public/segment/${version}/`)
