// Writes the site's bitmap icons, for wherever the SVG favicon (src/assets/glaer-icon.svg)
// isn't used, from that same SVG (so they're the same cropped Glaer): run it again after
// changing it. Into public/ (served at the site's root as they are):
// - favicon.ico: 16, 32 and 48 px, transparent (each a PNG inside the .ico, which every
//   browser that reads .ico takes)
// - apple-touch-icon.png: 180 px, on the page's background (iOS fills see-through with
//   black and rounds the corners, so the Glaer sits inside a margin)
// Needs rsvg-convert (librsvg). Run: node tools/build-icons.mjs
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'

const svg = new URL('../src/assets/glaer-icon.svg', import.meta.url).pathname
const out = new URL('../public/', import.meta.url).pathname
const pageBackground = '#040404' // index.html's --page-bg
mkdirSync(out, { recursive: true })

const render = (size, extra = []) =>
  execFileSync('rsvg-convert', ['--width', String(size), '--height', String(size), ...extra, svg])

// An .ico holding PNGs: a header, a directory entry per image, then the images.
const ico = (pngs) => {
  const header = Buffer.alloc(6)
  header.writeUInt16LE(0, 0) // reserved
  header.writeUInt16LE(1, 2) // type: icon
  header.writeUInt16LE(pngs.length, 4)
  let offset = 6 + 16 * pngs.length
  const entries = pngs.map(({ size, data }) => {
    const entry = Buffer.alloc(16)
    entry.writeUInt8(size >= 256 ? 0 : size, 0) // width (0: 256)
    entry.writeUInt8(size >= 256 ? 0 : size, 1) // height
    entry.writeUInt8(0, 2) // colors in palette: none
    entry.writeUInt8(0, 3) // reserved
    entry.writeUInt16LE(1, 4) // color planes
    entry.writeUInt16LE(32, 6) // bits per pixel
    entry.writeUInt32LE(data.length, 8)
    entry.writeUInt32LE(offset, 12)
    offset += data.length
    return entry
  })
  return Buffer.concat([header, ...entries, ...pngs.map((p) => p.data)])
}

writeFileSync(`${out}favicon.ico`, ico([16, 32, 48].map((size) => ({ size, data: render(size) }))))

// the touch icon: the Glaer 140 px across in the middle of 180
const touch = 180
const glaer = 140
const margin = (touch - glaer) / 2
writeFileSync(
  `${out}apple-touch-icon.png`,
  execFileSync('rsvg-convert', [
    '--width', String(glaer),
    '--height', String(glaer),
    '--page-width', String(touch),
    '--page-height', String(touch),
    '--left', String(margin),
    '--top', String(margin),
    '--background-color', pageBackground,
    svg,
  ]),
)
console.log('wrote public/favicon.ico, public/apple-touch-icon.png')
