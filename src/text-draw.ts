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

const SVG_NS = 'http://www.w3.org/2000/svg'
type Font = { unitsPerEm: number; glyphs: Record<string, string[]> }
const fonts: Record<string, Font> = glyphData.fonts

// the outlines of the font a text is set in: the first family its font-family names
function fontOf(style: CSSStyleDeclaration): Font {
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
        span.style.color = from
        pieces.append(span)
        letters.push({ ch, span })
      }
    }
    node.replaceWith(pieces)
  }
  // the letters are see-through themselves now; the element can have its color back
  el.classList.remove('draw-in')

  const style = getComputedStyle(el)
  const font = fontOf(style)
  const scale = parseFloat(style.fontSize) / font.unitsPerEm
  const upper = style.textTransform === 'uppercase'
  // Text painted with a gradient (background clipped to the letters, like the name) rather
  // than a color: each letter gets its own slice of that gradient, lined up with the whole,
  // and fades in by opacity; the outlines are stroked with the same gradient across the text.
  const gradient = style.backgroundClip === 'text' ? style.backgroundImage : undefined
  const color = options.to ?? style.color
  const ownBackground = el.style.background
  const elBox = el.getBoundingClientRect()
  const gradientX = parseFloat(style.backgroundPositionX) || 0
  const gradientWidth = parseFloat(style.backgroundSize) || elBox.width

  const svg = document.createElementNS(SVG_NS, 'svg')
  svg.setAttribute('aria-hidden', 'true')
  svg.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;overflow:visible;pointer-events:none'
  // the outlines' SVG is laid over the element, so the element must be positioned; the
  // class makes it relative only if nothing else positions it (CSS), never overriding a
  // position it has or takes while drawing (the name docking into the nav turns fixed)
  el.classList.add('text-drawing')
  // first, not last: on the last line, an absolutely positioned child at its end stops
  // Chrome trimming that line (text-box: trim-end), so the text grew taller while drawing
  el.prepend(svg)
  const origin = svg.getBoundingClientRect()
  let stroke = color
  if (gradient) {
    // the same gradient, in the svg's coordinates, from the stops of the element's own
    const stops = gradient.match(/rgba?\([^)]*\)/g) ?? [color]
    const id = `text-draw-${Math.random().toString(36).slice(2)}`
    const defs = document.createElementNS(SVG_NS, 'defs')
    const lg = document.createElementNS(SVG_NS, 'linearGradient')
    lg.id = id
    lg.setAttribute('gradientUnits', 'userSpaceOnUse')
    const x1 = elBox.left - origin.left + gradientX
    lg.setAttribute('x1', String(x1))
    lg.setAttribute('x2', String(x1 + gradientWidth))
    lg.setAttribute('y1', '0')
    lg.setAttribute('y2', '0')
    stops.forEach((c, i) => {
      const stop = document.createElementNS(SVG_NS, 'stop')
      stop.setAttribute('offset', String(stops.length > 1 ? i / (stops.length - 1) : 0))
      stop.setAttribute('stop-color', c)
      lg.append(stop)
    })
    defs.append(lg)
    svg.append(defs)
    stroke = `url(#${id})`
    // the letters carry the gradient themselves while they draw
    el.style.background = 'none'
    letters.forEach(({ span }) => {
      const offset = span.getBoundingClientRect().left - elBox.left
      span.style.background = `${gradient} ${gradientX - offset}px 0 / ${gradientWidth}px 100% no-repeat`
      span.style.backgroundClip = 'text'
      span.style.opacity = '0'
    })
  }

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
  const lines = options.to ? (options.lines ?? []) : []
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
      : farthest > 0
        ? (options.pace ?? ((d: number) => d))(Math.min(away[i], farthest) / farthest) * spread
        : 0
  const timing = (delay: number, duration: number, easing: string): KeyframeAnimationOptions => ({
    delay,
    duration,
    easing,
    fill: 'forwards',
  })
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
      p.setAttribute('stroke', stroke)
      p.setAttribute('stroke-width', String(options.strokeWidth / scale))
      p.setAttribute('stroke-linejoin', 'round')
      group.append(p)
      const length = p.getTotalLength()
      p.style.strokeDasharray = `${length}`
      p.style.strokeDashoffset = `${length}`
      animations.push(
        p.animate([{ strokeDashoffset: length }, { strokeDashoffset: 0 }], timing(start, options.trace, 'ease-in-out')),
        p.animate([{ strokeOpacity: 1 }, { strokeOpacity: 0 }], timing(start + options.trace, options.fill, 'ease-out')),
      )
    }
    // the real letter fades in as its outline fades out
    const appear = gradient ? [{ opacity: 0 }, { opacity: 1 }] : [{ color: from }, { color }]
    animations.push(letter.span.animate(appear, timing(start + options.trace, options.fill, 'ease-out')))
  })

  // The line drawings: each of their strokes copied in the color and traced over them, then
  // they take the color as the copies fade. (With a stroke that keeps its width however the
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
      copy.style.strokeDasharray = `${length}`
      copy.style.strokeDashoffset = `${length}`
      animations.push(
        copy.animate([{ strokeDashoffset: length }, { strokeDashoffset: 0 }], timing(start, options.trace, 'ease-in-out')),
        copy.animate([{ strokeOpacity: 1 }, { strokeOpacity: 0 }], timing(start + options.trace, options.fill, 'ease-out')),
      )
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
  for (const { span } of letters) span.replaceWith(span.textContent ?? '')
  el.normalize()
  el.style.background = ownBackground
  svg.remove()
  el.classList.remove('text-drawing')
}

// Hovering `target` draws `color` in over `text`, and any line drawings with it (a recolor,
// spreading out from where the pointer came in); leaving stops that and puts their own
// color back (CSS can fade it back: their inline colors are cleared). `color` is read when
// the hover starts, so it can come from CSS.
export function drawColorOnHover(
  target: HTMLElement,
  text: HTMLElement,
  color: () => string,
  options: DrawOptions,
  lines: SVGSVGElement[] = [],
): void {
  let stop: AbortController | undefined
  target.addEventListener('pointerenter', (e) => {
    stop?.abort()
    stop = new AbortController()
    drawText(text, { ...options, to: color(), from: { x: e.clientX }, signal: stop.signal, lines })
  })
  target.addEventListener('pointerleave', () => {
    stop?.abort()
    text.style.color = ''
    for (const art of lines) art.style.color = ''
  })
}
