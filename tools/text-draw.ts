// Text that draws itself in: each letter's outline is traced (its font outline, as SVG
// paths), then the real letter fades in under it as the outline fades away.
//
// The browser lays the text out as usual (wrapping, kerning, letter spacing, case), and
// stays the source of truth for where each letter is: every character is wrapped in its
// own span for the duration, we ask the browser for each span's box, and lay that
// character's outline from the font file over it. The fill is the real letter itself
// (its span fading in), so it's the browser's own rendering of the text from the start:
// no swap at the end. Then the spans are unwrapped and the SVG removed, so nothing is left
// behind.
//
// Every closed contour of a letter traces at once (an "O" draws both rings together),
// letters start one after another, `stagger` ms apart, or spread so the whole text takes
// `total` ms.
import type { Font } from 'opentype.js'

export interface DrawOptions {
  trace: number // ms for one letter's outline to draw
  stagger: number // ms between one letter starting and the next
  // if set: the ms the whole text takes to draw, its letters' starts spread evenly over it
  // (whatever its length), instead of a fixed `stagger`
  total?: number
  fill: number // ms for a letter to fade in (and its outline out) once the outline is drawn
  strokeWidth: number // px
}

const SVG_NS = 'http://www.w3.org/2000/svg'

export async function drawText(el: HTMLElement, font: Font, options: DrawOptions): Promise<void> {
  const style = getComputedStyle(el)
  const size = parseFloat(style.fontSize)
  const color = style.color
  const upper = style.textTransform === 'uppercase'

  // every non-space character in its own span (spaces stay plain text)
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
        letters.push({ ch: upper ? ch.toUpperCase() : ch, span })
      }
    }
    node.replaceWith(pieces)
  }

  const svg = document.createElementNS(SVG_NS, 'svg')
  svg.setAttribute('aria-hidden', 'true')
  svg.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;overflow:visible;pointer-events:none'
  const parentPosition = style.position
  if (parentPosition === 'static') el.style.position = 'relative'
  el.append(svg)
  const origin = svg.getBoundingClientRect()

  // Where the baseline sits below the top of a character's box (the same on every line, one
  // font size): a zero-size inline block sits on the baseline. Put after the last letter so
  // it can't move any of them.
  const marker = document.createElement('span')
  marker.style.cssText = 'display:inline-block;width:0;height:0;vertical-align:baseline'
  svg.before(marker)
  const boxes = letters.map((l) => l.span.getBoundingClientRect())
  const baselineBelowTop = boxes.length ? marker.getBoundingClientRect().bottom - boxes[boxes.length - 1].top : 0
  marker.remove()

  // the gap between letters starting: fixed, or whatever spreads them over `total`
  const last = Math.max(1, letters.length - 1)
  const stagger =
    options.total === undefined
      ? options.stagger
      : Math.max(0, options.total - options.trace - options.fill) / last

  const animations: Animation[] = []
  letters.forEach((letter, i) => {
    const box = boxes[i]
    const start = i * stagger
    // its outline from the font, split into closed contours, one path each so they all trace
    // at once
    const path = font.charToGlyph(letter.ch).getPath(box.left - origin.left, box.top + baselineBelowTop - origin.top, size)
    const contours: string[] = []
    let d = ''
    for (const c of path.commands) {
      if (c.type === 'M' && d) {
        contours.push(d)
        d = ''
      }
      if (c.type === 'M' || c.type === 'L') d += `${c.type}${c.x} ${c.y}`
      else if (c.type === 'Q') d += `Q${c.x1} ${c.y1} ${c.x} ${c.y}`
      else if (c.type === 'C') d += `C${c.x1} ${c.y1} ${c.x2} ${c.y2} ${c.x} ${c.y}`
      else if (c.type === 'Z') d += 'Z'
    }
    if (d) contours.push(d)
    for (const contour of contours) {
      const p = document.createElementNS(SVG_NS, 'path')
      p.setAttribute('d', contour)
      p.setAttribute('fill', 'none')
      p.setAttribute('stroke', color)
      p.setAttribute('stroke-width', String(options.strokeWidth))
      p.setAttribute('stroke-linejoin', 'round')
      svg.append(p)
      const length = p.getTotalLength()
      p.style.strokeDasharray = `${length}`
      p.style.strokeDashoffset = `${length}`
      animations.push(
        p.animate([{ strokeDashoffset: length }, { strokeDashoffset: 0 }], {
          duration: options.trace,
          delay: start,
          easing: 'ease-in-out',
          fill: 'forwards',
        }),
        p.animate([{ strokeOpacity: 1 }, { strokeOpacity: 0 }], {
          duration: options.fill,
          delay: start + options.trace,
          easing: 'ease-out',
          fill: 'forwards',
        }),
      )
    }
    // the real letter fades in as its outline fades out
    animations.push(
      letter.span.animate([{ color: 'transparent' }, { color }], {
        duration: options.fill,
        delay: start + options.trace,
        easing: 'ease-out',
        fill: 'forwards',
      }),
    )
  })

  await Promise.all(animations.map((a) => a.finished))
  // unwrap: each span back to plain text, joined up with its neighbours
  for (const { span } of letters) span.replaceWith(span.textContent ?? '')
  el.normalize()
  svg.remove()
  if (parentPosition === 'static') el.style.position = ''
}
