// Writes src/assets/glyphs.json: each character's outline from Chakra Petch, for text-draw.ts
// (the site draws letters in from these, without shipping the font file or a font parser).
// Run after changing the font or the character set:  node tools/build-glyphs.mjs
//
// Each glyph is its closed contours as SVG path data, in font units with y pointing down
// (as SVG's does), the origin on the baseline at the glyph's left edge; the page scales it
// by font size / unitsPerEm.
import { readFileSync, writeFileSync } from 'node:fs'
import opentype from 'opentype.js'

const fontFile = new URL('./fonts/ChakraPetch-Regular.ttf', import.meta.url)
const out = new URL('../src/assets/glyphs.json', import.meta.url)
// printable ASCII, plus the typographic marks the site's text uses
const chars = [...Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)), ...'’‘“”–—…·']

const buf = readFileSync(fontFile)
const font = opentype.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength))
const round = (n) => Math.round(n * 10) / 10

const glyphs = {}
for (const ch of chars) {
  const glyph = font.charToGlyph(ch)
  if (!glyph || glyph.index === 0) continue
  // getPath at size = unitsPerEm gives font units, already flipped to y-down
  const path = glyph.getPath(0, 0, font.unitsPerEm)
  const contours = []
  let d = ''
  for (const c of path.commands) {
    if (c.type === 'M' && d) {
      contours.push(d)
      d = ''
    }
    if (c.type === 'M' || c.type === 'L') d += `${c.type}${round(c.x)} ${round(c.y)}`
    else if (c.type === 'Q') d += `Q${round(c.x1)} ${round(c.y1)} ${round(c.x)} ${round(c.y)}`
    else if (c.type === 'C') d += `C${round(c.x1)} ${round(c.y1)} ${round(c.x2)} ${round(c.y2)} ${round(c.x)} ${round(c.y)}`
    else if (c.type === 'Z') d += 'Z'
  }
  if (d) contours.push(d)
  if (contours.length) glyphs[ch] = contours
}

writeFileSync(out, JSON.stringify({ unitsPerEm: font.unitsPerEm, glyphs }))
console.log(`${Object.keys(glyphs).length} glyphs -> ${out.pathname}`)
