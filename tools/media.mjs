// The projects' pictures and videos, from src/assets/projects/<project>/ (untracked: the
// folder is where they're edited), made ready for the site:
// - each video's first frame, as a picture shown until it plays: <project>/posters/<video>.jpg
//   (made again when the video is newer; dropped with it)
// - with --upload, everything sent to the R2 bucket the built site loads them from (only
//   what changed, by content; what's gone, deleted), and src/media.json rewritten: each
//   file's path and a short hash of its content (the URL carries it, so a changed file
//   isn't served stale from a cache). media.json is tracked; the files aren't.
// Needs ffmpeg; --upload needs wrangler logged in to Zak's account.
// Run: node tools/media.mjs [--upload]  (npm run dev makes the posters; npm run deploy uploads)
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const root = new URL('../src/assets/projects/', import.meta.url).pathname
const manifestPath = new URL('../src/media.json', import.meta.url).pathname
const bucket = 'z-website-media'
const base = 'https://media.zakgriffin.com'
const types = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', svg: 'image/svg+xml', mp4: 'video/mp4' }
const typeOf = (file) => types[file.split('.').pop().toLowerCase()]

if (!existsSync(root)) {
  console.log(`no ${root}: nothing to do`)
  process.exit(0)
}
const projects = readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name)

// posters: made where missing or older than their video, dropped where the video's gone
for (const project of projects) {
  const dir = join(root, project)
  const posters = join(dir, 'posters')
  const videos = readdirSync(dir).filter((f) => f.endsWith('.mp4'))
  if (videos.length) mkdirSync(posters, { recursive: true })
  for (const video of videos) {
    const poster = join(posters, `${video}.jpg`)
    if (existsSync(poster) && statSync(poster).mtimeMs >= statSync(join(dir, video)).mtimeMs) continue
    console.log(`poster: ${project}/${video}`)
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', join(dir, video), '-frames:v', '1', '-q:v', '3', poster])
  }
  if (existsSync(posters))
    for (const poster of readdirSync(posters))
      if (!videos.includes(poster.replace(/\.jpg$/, ''))) rmSync(join(posters, poster))
}
if (!process.argv.includes('--upload')) process.exit(0)

// every file, by its path under the folder (project/file, project/posters/file)
const files = {}
for (const project of projects)
  for (const sub of ['', 'posters'])
    for (const file of existsSync(join(root, project, sub)) ? readdirSync(join(root, project, sub)) : []) {
      const key = [project, sub, file].filter(Boolean).join('/')
      if (!typeOf(file)) continue
      files[key] = createHash('sha256').update(readFileSync(join(root, key))).digest('hex').slice(0, 12)
    }

// wrangler, on Zak's account (the login reaches another too): the one named in wrangler.jsonc
const account = readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8').match(/"account_id":\s*"(\w+)"/)[1]
const wrangler = (...args) =>
  execFileSync('npx', ['wrangler', ...args], { stdio: ['ignore', 'ignore', 'inherit'], env: { ...process.env, CLOUDFLARE_ACCOUNT_ID: account } })

const before = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')).files : {}
for (const [key, hash] of Object.entries(files)) {
  if (before[key] === hash) continue
  console.log(`upload: ${key}`)
  wrangler('r2', 'object', 'put', `${bucket}/${key}`, '--remote', '--file', join(root, key),
    '--content-type', typeOf(key), '--cache-control', 'public, max-age=31536000, immutable')
}
for (const key of Object.keys(before))
  if (!(key in files)) {
    console.log(`delete: ${key}`)
    wrangler('r2', 'object', 'delete', `${bucket}/${key}`, '--remote')
  }
writeFileSync(manifestPath, JSON.stringify({ base, files }, null, 2) + '\n')
