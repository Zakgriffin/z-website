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
import glyphData from './assets/glyphs.json'

export interface DrawOptions {
  total: number // ms the whole text takes to draw
  trace: number // ms for one letter's outline to draw
  fill: number // ms for a letter to fade in (and its outline out) once its outline is drawn
  strokeWidth: number // px
}

const SVG_NS = 'http://www.w3.org/2000/svg'
const glyphs: Record<string, string[]> = glyphData.glyphs

export async function drawText(el: HTMLElement, options: DrawOptions): Promise<void> {
  await document.fonts.ready
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    el.classList.remove('draw-in')
    return
  }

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
        span.style.color = 'transparent'
        pieces.append(span)
        letters.push({ ch, span })
      }
    }
    node.replaceWith(pieces)
  }
  // the letters are see-through themselves now; the element can have its color back
  el.classList.remove('draw-in')

  const style = getComputedStyle(el)
  const scale = parseFloat(style.fontSize) / glyphData.unitsPerEm
  const upper = style.textTransform === 'uppercase'
  // Text painted with a gradient (background clipped to the letters, like the name) rather
  // than a color: each letter gets its own slice of that gradient, lined up with the whole,
  // and fades in by opacity; the outlines are stroked with the same gradient across the text.
  const gradient = style.backgroundClip === 'text' ? style.backgroundImage : undefined
  const color = style.color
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
  el.append(svg)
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
  svg.before(marker)
  const boxes = letters.map((l) => l.span.getBoundingClientRect())
  const baselineBelowTop = boxes.length ? marker.getBoundingClientRect().bottom - boxes[boxes.length - 1].top : 0
  marker.remove()

  const stagger = Math.max(0, options.total - options.trace - options.fill) / Math.max(1, letters.length - 1)
  const timing = (delay: number, duration: number, easing: string): KeyframeAnimationOptions => ({
    delay,
    duration,
    easing,
    fill: 'forwards',
  })
  const animations: Animation[] = []
  letters.forEach((letter, i) => {
    const box = boxes[i]
    const start = i * stagger
    // the letter's outline: its contours in font units, placed on its baseline and scaled to
    // the font size; the stroke width is divided by that scale so it ends up `strokeWidth` px
    const contours = glyphs[upper ? letter.ch.toUpperCase() : letter.ch] ?? []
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
    const appear = gradient ? [{ opacity: 0 }, { opacity: 1 }] : [{ color: 'transparent' }, { color }]
    animations.push(letter.span.animate(appear, timing(start + options.trace, options.fill, 'ease-out')))
  })

  await Promise.all(animations.map((a) => a.finished))
  // unwrap: each span back to plain text, joined up with its neighbours
  for (const { span } of letters) span.replaceWith(span.textContent ?? '')
  el.normalize()
  el.style.background = ownBackground
  svg.remove()
  el.classList.remove('text-drawing')
}
