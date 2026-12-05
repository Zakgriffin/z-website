// Text as a drawing: its letters' outlines (SVG), laid out from the font's own data rather
// than by the browser, for text that should be a drawing wherever it is (the name). It's
// that one SVG from the start: it draws itself in (each letter's outline traced, then its
// fill coming in as the outline fades), and stays as it is after, however it's moved.
//
// Laid out as the browser would set the text: each character's advance, the font's kerning
// between it and the next, and the element's letter spacing (in em, from its CSS), in the
// element's font (outlines, advances and kerning from glyphs.json: tools/build-glyphs.mjs).
// The SVG's box is the letters' ink, edge to edge (its viewBox fitted to them), so CSS sizes
// the drawing by its letters, and anything lined up with it lines up with them.
//
// It's painted with a gradient across that ink, left to right, from --glyph-from to
// --glyph-to (CSS; the text's own color if not set): one rectangle of the gradient, shown
// through the letters (a mask of them, in white). So the gradient runs once across the
// whole text, whatever each letter's place, and the outlines traced while drawing take it
// too. Each letter is one path, its contours together, so its counters stay open.
//
// An element with the class "draw-in" gets a drawing that shows nothing until it's drawn
// (drawGlyphs; class "undrawn" on the SVG till then, CSS).
//
// The element keeps the text as its accessible name (aria-label); the SVG is hidden from
// assistive tech. It publishes the ink's proportions for CSS (--ink-ratio, width over height)
// and how many em wide the ink is (--ink-em: so its em size in px is its width over that).
import { SVG_NS, fontOf, traceOutline, timing, type DrawOptions } from './text-draw.ts'

export interface GlyphText {
  svg: SVGSVGElement
  // one per drawn character, in order: its place, its path, and its contours (for tracing)
  letters: { group: SVGGElement; path: SVGPathElement; contours: string[] }[]
  emWidth: number // how many em wide the ink is
  ink: DOMRect // the letters' box, in font units (the viewBox)
  shapes: SVGGElement // the letters, white (the mask)
  paint: SVGRectElement // the gradient, shown through the letters
  gradient: string // the gradient, as a paint (url(#…)), for anything else drawn in it
}

const svgEl = <K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string> = {}) => {
  const el = document.createElementNS(SVG_NS, tag)
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v)
  return el
}

export function glyphText(el: HTMLElement): GlyphText {
  const text = el.textContent ?? ''
  const style = getComputedStyle(el)
  const font = fontOf(style)
  const units = font.unitsPerEm
  const tracking = ((parseFloat(style.letterSpacing) || 0) / parseFloat(style.fontSize)) * units
  const upper = style.textTransform === 'uppercase'

  const svg = svgEl('svg', { 'aria-hidden': 'true' })
  svg.classList.add('glyph-text')
  if (el.classList.contains('draw-in')) svg.classList.add('undrawn')
  el.classList.remove('draw-in')

  // each character at its place along the baseline (y 0), in font units
  const shapes = svgEl('g', { fill: 'white' })
  const chars = [...(upper ? text.toUpperCase() : text)]
  const letters: GlyphText['letters'] = []
  let x = 0
  chars.forEach((ch, i) => {
    const contours = font.glyphs[ch] ?? []
    if (contours.length) {
      const group = svgEl('g', { transform: `translate(${x} 0)` })
      const path = svgEl('path', { d: contours.join('') })
      group.append(path)
      shapes.append(group)
      letters.push({ group, path, contours })
    }
    x += (font.advances[ch] ?? 0) + (font.kerning[ch + (chars[i + 1] ?? '')] ?? 0) + tracking
  })

  // the ink's box, in font units (measured while the letters are drawn, before they go
  // into the mask): the viewBox, and the gradient's span
  svg.append(shapes)
  el.replaceChildren(svg)
  el.setAttribute('aria-label', text)
  const ink = shapes.getBBox()
  svg.setAttribute('viewBox', `${ink.x} ${ink.y} ${ink.width} ${ink.height}`)

  const id = `glyph-text-${Math.random().toString(36).slice(2)}`
  const gradient = svgEl('linearGradient', {
    id: `${id}-paint`,
    gradientUnits: 'userSpaceOnUse',
    x1: String(ink.x),
    x2: String(ink.x + ink.width),
    y1: '0',
    y2: '0',
  })
  gradient.append(svgEl('stop', { offset: '0' }), svgEl('stop', { offset: '1' }))
  // (the mask and the painted rectangle reach an ink's height past the ink all round, for
  // outlines traced over its edges)
  const around = {
    x: String(ink.x - ink.height),
    y: String(ink.y - ink.height),
    width: String(ink.width + 2 * ink.height),
    height: String(3 * ink.height),
  }
  const mask = svgEl('mask', { id: `${id}-letters`, maskUnits: 'userSpaceOnUse', ...around })
  mask.append(shapes)
  const defs = svgEl('defs')
  defs.append(gradient, mask)
  const gradientPaint = `url(#${id}-paint)`
  const paint = svgEl('rect', { ...around, fill: gradientPaint, mask: `url(#${id}-letters)` })
  svg.replaceChildren(defs, paint)

  const emWidth = ink.width / units
  el.style.setProperty('--ink-ratio', String(ink.width / ink.height))
  el.style.setProperty('--ink-em', String(emWidth))
  return { svg, letters, emWidth, ink, shapes, paint, gradient: gradientPaint }
}

// Draws the letters in, one after another over `total` ms (their starts spread evenly):
// each one's contours traced (outlines laid over it while it draws, removed after), then
// its fill coming in as they fade. Until its turn a letter shows nothing. Viewers who ask
// for reduced motion just get the letters.
export async function drawGlyphs({ svg, letters }: GlyphText, options: DrawOptions): Promise<void> {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    svg.classList.remove('undrawn')
    return
  }
  // outlines `strokeWidth` px wide on screen, whatever the drawing's scale
  const scale = svg.getScreenCTM()?.a ?? 1
  const spread = Math.max(0, options.total - options.trace - options.fill)
  const animations: Animation[] = []
  const traces: SVGPathElement[] = []
  letters.forEach(({ group, path, contours }, i) => {
    const start = (i * spread) / Math.max(1, letters.length - 1)
    for (const d of contours) {
      const trace = svgEl('path', { d, fill: 'none', stroke: 'white', 'stroke-width': String(options.strokeWidth / scale), 'stroke-linejoin': 'round' })
      group.append(trace)
      traces.push(trace)
      animations.push(...traceOutline(trace, trace.getTotalLength(), start, options))
    }
    path.style.fillOpacity = '0'
    animations.push(path.animate([{ fillOpacity: 0 }, { fillOpacity: 1 }], timing(start + options.trace, options.fill, 'ease-out')))
  })
  // (every letter hidden by its own animations now, till its turn)
  svg.classList.remove('undrawn')
  await Promise.all(animations.map((a) => a.finished))
  for (const t of traces) t.remove()
  for (const a of animations) a.cancel()
  for (const { path } of letters) path.style.fillOpacity = ''
}
