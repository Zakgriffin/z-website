// Writes src/assets/glyphs.json: each character's outline from each font the site draws text
// in, keyed by the font's family name, for text-draw.ts (the site draws letters in from these,
// without shipping the font files or a font parser).
// Run after changing a font or the character set:  node tools/build-glyphs.mjs
//
// Each glyph is its closed contours as SVG path data, in font units with y pointing down
// (as SVG's does), the origin on the baseline at the glyph's left edge; the page scales it
// by font size / unitsPerEm. With them, for laying text out without the browser (the name,
// glyph-text.ts): each character's advance (how far the next one starts along), and the
// font's kerning between pairs of them (only the pairs it changes; keyed by the two
// characters), in the same units.
import { readFileSync, writeFileSync } from 'node:fs'
import opentype from 'opentype.js'

const fontFiles = ['ChakraPetch-Regular.ttf']
const out = new URL('../src/assets/glyphs.json', import.meta.url)
// printable ASCII, plus the typographic marks the site's text uses
const chars = [...Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)), ...'’‘“”–—…·']

const round = (n) => Math.round(n * 10) / 10

function outlines(font) {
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
  return glyphs
}

function advances(font) {
  const out = {}
  for (const ch of chars) {
    const glyph = font.charToGlyph(ch)
    if (glyph && glyph.index !== 0) out[ch] = glyph.advanceWidth
  }
  return out
}

function kerning(font) {
  const out = {}
  for (const a of chars)
    for (const b of chars) {
      const k = font.getKerningValue(font.charToGlyph(a), font.charToGlyph(b))
      if (k) out[a + b] = k
    }
  return out
}

const fonts = {}
for (const file of fontFiles) {
  const buf = readFileSync(new URL(`./fonts/${file}`, import.meta.url))
  const font = opentype.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength))
  const family = font.names.fontFamily.en
  fonts[family] = { unitsPerEm: font.unitsPerEm, glyphs: outlines(font), advances: advances(font), kerning: kerning(font) }
  console.log(`${family}: ${Object.keys(fonts[family].glyphs).length} glyphs`)
}

writeFileSync(out, JSON.stringify({ fonts }))
console.log(`-> ${out.pathname}`)
