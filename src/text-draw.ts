// Text that draws itself in: each letter's outline is traced, then the real letter fades in
// under it as the outline fades away.
//
// The browser lays the text out as usual (wrapping, kerning, letter spacing, case) and stays
// the source of truth for where each letter is: every character is wrapped in its own span
// for the duration, we ask the browser for each span's box, and lay that character's outline
// over it. Outlines come from glyphs.json (Chakra Petch's, written by tools/build-glyphs.mjs,
// so the page needs neither the font file nor a font parser). The fill is the real letter
// itself (its span fading in), so it's the browser's own rendering from the start; at the
// end the spans are unwrapped and the SVG removed, leaving the text as it was.
//
// Every closed contour of a letter traces at once (an "O" draws both rings together). The
// whole text takes `total` ms: its letters' starts are spread evenly over it, whatever its
// length. An element with the class "draw-in" is kept see-through by CSS until it's drawn,
// so it never shows before its letters do. Viewers who ask for reduced motion just get the
// text.
//
// Given a color (`to`), it recolors text that's already showing instead: the outlines are
// traced in that color over the letters, and the letters fade from their color to it; the
// text keeps it after (as its inline color). A `signal` stops it partway: the letters and
// outlines come off at once (the text keeps the new color; the caller sets it back).
//
// A recolor can take line drawings along (`lines`, e.g. an icon beside the text): each is
// one more item in the order, by its place like a letter's; its own strokes are traced over
// it in the color, then it takes the color (its CSS color, which its strokes use).
//
// Given a place to start (`from`), the letters start in order of how far they are from it,
// each after a delay in step with that distance, so the drawing spreads out from there at an
// even pace; the farthest still starts in time to finish within `total`. (Or, given a
// `reach`, a letter that far away starts last: to keep pace with something else spreading
// from the same place.)

import glyphData from './assets/glyphs.json'
import { onHover } from './hover.ts'

export interface DrawOptions {
  total: number // ms the whole text takes to draw
  trace: number // ms for one letter's outline to draw
  fill: number // ms for a letter to fade in (and its outline out) once its outline is drawn
  strokeWidth: number // px
  to?: string // recolor showing text to this color, rather than drawing it in
  from?: { x: number; y?: number } // start here (in the window; without a y, by x alone) and spread out, rather than left to right
  outlines?: boolean // false: no outlines traced, the letters just take the color (in their turn); for text drawn turned (outlines are laid upright)
  reach?: number // the distance (px) from `from` the spread reaches at its end (default: the farthest item's)
  pace?: (reached: number) => number // when (0..1 of the spread) the spread reaches a fraction of its distance (default: evenly)
  signal?: AbortSignal // stop partway, putting the text back as it was
  lines?: SVGSVGElement[] // line drawings (stroked, in currentColor) recolored along with the text
}

export const SVG_NS = 'http://www.w3.org/2000/svg'
// a font's outlines, and (for laying text out without the browser: glyph-text.ts) each
// character's advance and the kerning between pairs (tools/build-glyphs.mjs)
export type Font = {
  unitsPerEm: number
  glyphs: Record<string, string[]>
  advances: Record<string, number>
  kerning: Record<string, number>
}
const fonts: Record<string, Font> = glyphData.fonts

// the outlines of the font a text is set in: the first family its font-family names
export function fontOf(style: CSSStyleDeclaration): Font {
  const family = style.fontFamily.split(',')[0].trim().replace(/^["']|["']$/g, '')
  const font = fonts[family]
  if (!font) throw new Error(`text-draw: no outlines for "${family}" (add it to tools/build-glyphs.mjs)`)
  return font
}

export async function drawText(el: HTMLElement, options: DrawOptions): Promise<void> {
  await document.fonts.ready
  if (options.signal?.aborted) return
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    el.classList.remove('draw-in')
    if (options.to) el.style.color = options.to
    return
  }
  // the letters' color before they draw (see-through, or for a recolor, their own)
  const from = options.to ? getComputedStyle(el).color : 'transparent'
  // A recolored text takes its new color now, under its letters (each in its own span while
  // they draw), so it's settled by the time they're unwrapped back into it (were it set at
  // the end, a color transition on the text would replay from the old color).
  if (options.to) el.style.color = options.to

  // every non-space character in its own see-through span (spaces stay plain text)
  const letters = wrapLetters(el)
  for (const { span } of letters) span.style.color = from
  // the letters are see-through themselves now; the element can have its color back
  el.classList.remove('draw-in')

  const style = getComputedStyle(el)
  const font = fontOf(style)
  const scale = parseFloat(style.fontSize) / font.unitsPerEm
  const upper = style.textTransform === 'uppercase'
  const color = options.to ?? style.color

  const svg = document.createElementNS(SVG_NS, 'svg')
  svg.setAttribute('aria-hidden', 'true')
  svg.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;overflow:visible;pointer-events:none'
  // the outlines' SVG is laid over the element, so the element must be positioned; the
  // class makes it relative only if nothing else positions it (CSS), never overriding a
  // position it has
  el.classList.add('text-drawing')
  // first, not last: on the last line, an absolutely positioned child at its end stops
  // Chrome trimming that line (text-box: trim-end), so the text grew taller while drawing
  el.prepend(svg)
  const origin = svg.getBoundingClientRect()
  // Where the baseline sits below the top of a character's box (the same on every line, one
  // font size): a zero-size inline block sits on the baseline. Put after the last letter so
  // it can't move any of them.
  const marker = document.createElement('span')
  marker.style.cssText = 'display:inline-block;width:0;height:0;vertical-align:baseline'
  el.append(marker)
  const boxes = letters.map((l) => l.span.getBoundingClientRect())
  const baselineBelowTop = boxes.length ? marker.getBoundingClientRect().bottom - boxes[boxes.length - 1].top : 0
  marker.remove()

  // when each letter (and line drawing, after them) starts: evenly in turn, or in step with
  // its distance from `from`
  // (only drawings showing: one not laid out, e.g. display: none, has no place to spread from)
  const lines = options.to ? (options.lines ?? []).filter((l) => l.getClientRects().length > 0) : []
  const items = [...boxes, ...lines.map((l) => l.getBoundingClientRect())]
  const spread = Math.max(0, options.total - options.trace - options.fill)
  const spreadFrom = options.from
  const away = items.map((b) =>
    spreadFrom === undefined
      ? 0
      : Math.hypot(b.left + b.width / 2 - spreadFrom.x, spreadFrom.y === undefined ? 0 : b.top + b.height / 2 - spreadFrom.y),
  )
  const farthest = options.reach ?? Math.max(...away, 0)
  const startOf = (i: number) =>
    spreadFrom === undefined
      ? (i * spread) / Math.max(1, items.length - 1)
      : farthest > 0 && items.length > 1 // (alone, there's no spread to take part in: it starts at once)
        ? (options.pace ?? ((d: number) => d))(Math.min(away[i], farthest) / farthest) * spread
        : 0
  const animations: Animation[] = []
  letters.forEach((letter, i) => {
    const box = boxes[i]
    const start = startOf(i)
    // the letter's outline: its contours in font units, placed on its baseline and scaled to
    // the font size; the stroke width is divided by that scale so it ends up `strokeWidth` px
    const contours = options.outlines === false ? [] : (font.glyphs[upper ? letter.ch.toUpperCase() : letter.ch] ?? [])
    const group = document.createElementNS(SVG_NS, 'g')
    const x = box.left - origin.left
    const y = box.top + baselineBelowTop - origin.top
    group.setAttribute('transform', `translate(${x} ${y}) scale(${scale})`)
    svg.append(group)
    for (const d of contours) {
      const p = document.createElementNS(SVG_NS, 'path')
      p.setAttribute('d', d)
      p.setAttribute('fill', 'none')
      p.setAttribute('stroke', color)
      p.setAttribute('stroke-width', String(options.strokeWidth / scale))
      p.setAttribute('stroke-linejoin', 'round')
      group.append(p)
      animations.push(...traceOutline(p, p.getTotalLength(), start, options))
    }
    // the real letter fades in as its outline fades out
    animations.push(letter.span.animate([{ color: from }, { color }], timing(start + options.trace, options.fill, 'ease-out')))
  })

  // The line drawings: each of their strokes copied in the color and traced over them, then
  // they take the color under the copies, which stay till the end. (A copy is the stroke
  // itself, so it has nothing to fade into: fading it as the stroke took the color showed
  // both half see-through, the drawing paling for a moment.) (With a stroke that keeps its width however the
  // drawing is scaled, dashes are measured on screen, so lengths are too.)
  const traces: SVGElement[] = []
  lines.forEach((art, k) => {
    const start = startOf(letters.length + k)
    const onScreen = art.getScreenCTM()?.a ?? 1
    for (const shape of art.querySelectorAll<SVGGeometryElement>('path, line, circle, ellipse, rect, polyline, polygon')) {
      if (getComputedStyle(shape).stroke === 'none') continue
      const copy = shape.cloneNode() as SVGGeometryElement
      copy.setAttribute('stroke', color)
      copy.setAttribute('fill', 'none')
      shape.after(copy)
      traces.push(copy)
      const length = shape.getTotalLength() * (getComputedStyle(shape).vectorEffect === 'non-scaling-stroke' ? onScreen : 1)
      animations.push(traceIn(copy, length, start, options))
    }
    animations.push(art.animate([{ color: getComputedStyle(art).color }, { color }], timing(start + options.trace, options.fill, 'ease-out')))
  })

  const stopped = new Promise<'stopped'>((resolve) =>
    options.signal?.addEventListener('abort', () => resolve('stopped'), { once: true }),
  )
  const ended = await Promise.race([Promise.all(animations.map((a) => a.finished)), stopped])
  // finished: the line drawings keep the color as their own (inline) before their
  // animations, which hold it till then, come off; stopped: they come off as they are
  if (ended !== 'stopped') for (const art of lines) art.style.color = color
  for (const a of animations) a.cancel()
  for (const t of traces) t.remove()
  // unwrap: each span back to plain text, joined up with its neighbours
  unwrapLetters(el, letters)
  svg.remove()
  el.classList.remove('text-drawing')
}

// Every non-space character of `el`'s text in its own span (spaces stay plain text), in
// order, wherever it sits (in the element itself or a part of it, e.g. an <em>).
function wrapLetters(el: HTMLElement): { ch: string; span: HTMLSpanElement }[] {
  const letters: { ch: string; span: HTMLSpanElement }[] = []
  const textNodes: Text[] = []
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
  for (let node = walker.nextNode(); node; node = walker.nextNode()) textNodes.push(node as Text)
  for (const node of textNodes) {
    const pieces = document.createDocumentFragment()
    for (const part of (node.textContent ?? '').split(/(\s+)/)) {
      if (!part) continue
      if (/^\s/.test(part)) {
        pieces.append(part)
        continue
      }
      for (const ch of part) {
        const span = document.createElement('span')
        span.textContent = ch
        pieces.append(span)
        letters.push({ ch, span })
      }
    }
    node.replaceWith(pieces)
  }
  return letters
}

// Each span back to plain text, joined up with its neighbours.
function unwrapLetters(el: HTMLElement, letters: { span: HTMLSpanElement }[]): void {
  for (const { span } of letters) span.replaceWith(span.textContent ?? '')
  el.normalize()
}

// Text that types itself in: its characters appear one at a time, at once each (no fade),
// evenly over `total` ms, pausing `pause` ms more between its paragraphs (its child
// elements, if it has several) and `beforeLast` ms more before its last character, each in
// its own paint, whatever it is: the text's color, or a part of it painted with a gradient
// clipped to its letters (background-clip: text). Some browsers clip a gradient to hidden
// letters too, so while it types each such letter carries its own slice of its part's
// gradient instead (lined up with the whole, the part's lines end to end, as CSS lays an
// inline's background), and a hidden letter has nothing to show. A cursor leads it, a bar as tall as the letters'
// line just after the last one shown (class "type-cursor", CSS: --progress, 0 to 1, how far
// through it is). It resolves as its last letter shows, with that letter, left in a span of
// its own (`last`), and where it sits (its middle, on the baseline, in the window); nothing
// for reduced motion or no letters. Once
// done the cursor stays, in the text itself just after the last letter (class
// "resting": CSS blinks it), so it keeps its place however the text reflows. Like drawText, an element with the class
// "draw-in" shows nothing until it starts; viewers who ask for reduced motion just get the
// text.
export async function typeText(
  el: HTMLElement,
  { total, pause = 0, beforeLast = 0 }: { total: number; pause?: number; beforeLast?: number },
): Promise<{ x: number; y: number; last: HTMLSpanElement } | undefined> {
  await document.fonts.ready
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    el.classList.remove('draw-in')
    return
  }
  const letters = wrapLetters(el)
  for (const { span } of letters) span.style.visibility = 'hidden'
  el.classList.remove('draw-in')
  // the gradient-painted parts' gradients, onto their letters
  const painted = new Set<HTMLElement>()
  for (const { span } of letters) {
    const part = span.parentElement!
    const style = getComputedStyle(part)
    // (some browsers only report it prefixed)
    const clip = style.backgroundClip === 'text' || style.getPropertyValue('-webkit-background-clip') === 'text'
    if (part === el || !clip) continue
    const pieces = Array.from(part.getClientRects())
    const box = span.getBoundingClientRect()
    let offset = 0
    for (const r of pieces) {
      if (box.top < r.bottom && box.bottom > r.top) {
        offset += box.left - r.left
        break
      }
      offset += r.width
    }
    const length = pieces.reduce((sum, r) => sum + r.width, 0)
    span.style.background = `${style.backgroundImage} ${-offset}px 0 / ${length}px 100% no-repeat`
    span.style.backgroundClip = 'text'
    span.style.setProperty('-webkit-background-clip', 'text')
    painted.add(part)
  }
  for (const part of painted) part.style.background = 'none'
  // the cursor, in the element (positioned while typing: CSS), at the left of the first
  // letter or the right of the last one shown
  el.classList.add('typing')
  const cursor = document.createElement('span')
  cursor.className = 'type-cursor'
  cursor.setAttribute('aria-hidden', 'true')
  el.append(cursor)
  const place = (shown: number) => {
    if (!letters.length) return
    const origin = el.getBoundingClientRect()
    const box = letters[Math.max(0, shown - 1)].span.getBoundingClientRect()
    cursor.style.left = `${(shown ? box.right : box.left) - origin.left}px`
    cursor.style.top = `${box.top - origin.top}px`
    // (in em, so it keeps the letters' height resting in the text, whatever their size)
    cursor.style.height = `${box.height / parseFloat(getComputedStyle(letters[0].span).fontSize)}em`
    cursor.style.setProperty('--progress', String(shown / letters.length))
  }
  place(0)
  const step = total / Math.max(1, letters.length)
  // when each letter shows: its turn, plus a pause for each paragraph before its own (and
  // the last one's own wait)
  const paragraphs = Array.from(el.children)
  const at = letters.map(({ span }, i) => {
    const before = paragraphs.findIndex((p) => p.contains(span))
    return i * step + Math.max(0, before) * pause + (i === letters.length - 1 ? beforeLast : 0)
  })
  await new Promise<void>((done) => {
    const began = performance.now()
    let shown = 0
    const frame = (now: number) => {
      const before = shown
      for (; shown < letters.length && at[shown] <= now - began; shown++) letters[shown].span.style.visibility = ''
      if (shown !== before) place(shown)
      if (shown < letters.length) requestAnimationFrame(frame)
      else done()
    }
    requestAnimationFrame(frame)
  })
  el.classList.remove('typing')
  for (const part of painted) part.style.background = ''
  if (!letters.length) {
    cursor.remove()
    return
  }
  // the last letter's place: its middle, on the baseline (where a zero-size inline block
  // after it sits)
  const last = letters[letters.length - 1].span
  const box = last.getBoundingClientRect()
  const marker = document.createElement('span')
  marker.style.cssText = 'display:inline-block;width:0;height:0;vertical-align:baseline'
  last.after(marker)
  const end = { x: box.left + box.width / 2, y: marker.getBoundingClientRect().bottom, last }
  marker.remove()
  last.after(cursor)
  cursor.style.left = cursor.style.top = ''
  cursor.classList.add('resting')
  unwrapLetters(el, letters.slice(0, -1))
  return end
}

// An animation's timing: starting after `delay`, holding its end state once done.
export const timing = (delay: number, duration: number, easing: string): KeyframeAnimationOptions => ({
  delay,
  duration,
  easing,
  fill: 'forwards',
})

// An outline tracing itself in from `start` (over `trace` ms), then fading out (over `fill`
// ms) as what it outlines comes in under it
export function traceOutline(path: SVGElement, length: number, start: number, options: DrawOptions): Animation[] {
  return [
    traceIn(path, length, start, options),
    path.animate([{ strokeOpacity: 1 }, { strokeOpacity: 0 }], timing(start + options.trace, options.fill, 'ease-out')),
  ]
}

// An outline tracing itself in from `start` (over `trace` ms), staying once in: hidden until
// then by its dash (one dash as long as the outline, `length`, pushed out of sight)
export function traceIn(path: SVGElement, length: number, start: number, options: DrawOptions): Animation {
  path.style.strokeDasharray = `${length}`
  path.style.strokeDashoffset = `${length}`
  return path.animate([{ strokeDashoffset: length }, { strokeDashoffset: 0 }], timing(start, options.trace, 'ease-in-out'))
}

// Hovering `target` (or any of them) draws `color` in over `text`, and any line drawings with it (a recolor,
// spreading out from where the pointer came in); leaving stops that and puts their own
// color back (CSS can fade it back: their inline colors are cleared). `color` is read when
// the hover starts, so it can come from CSS.
export function drawColorOnHover(
  target: HTMLElement | HTMLElement[],
  text: HTMLElement,
  color: () => string,
  options: DrawOptions,
  lines: SVGSVGElement[] = [],
  // (things in the targets whose hover doesn't count: their own controls)
  except?: string,
): void {
  let stop: AbortController | undefined
  for (const t of [target].flat())
    onHover(
      t,
      (e) => {
        stop?.abort()
        stop = new AbortController()
        // (from where the pointer came in; hovering another target, from the text's side
        // nearest it, so it still spreads across the text rather than all at once)
        const box = text.getBoundingClientRect()
        const x = t.contains(text) ? e.clientX : Math.min(Math.max(e.clientX, box.left), box.right)
        drawText(text, { ...options, to: color(), from: { x }, signal: stop.signal, lines })
      },
      () => {
        stop?.abort()
        text.style.color = ''
        for (const art of lines) art.style.color = ''
      },
      except,
    )
}
