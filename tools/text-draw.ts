// Text that draws itself in: each letter's outline is traced (its font outline, as SVG
// paths), then filled, then handed back to the real text.
//
// The browser lays the text out as usual (wrapping, kerning, letter spacing, case), and
// stays the source of truth for where each letter is: we ask it for every character's box
// and lay that character's outline from the font file over it. While drawing, the real
// text is see-through and an SVG over the element shows the outlines; at the end the SVG
// is removed and the text shown again, so nothing is left behind.
//
// Every closed contour of a letter traces at once (an "O" draws both rings together),
// letters start one after another, `stagger` ms apart. As a letter fills, its outline fades;
// once all are filled, the drawing cross-fades into the real text (`handoff`).
import type { Font } from 'opentype.js'

export interface DrawOptions {
  trace: number // ms for one letter's outline to draw
  stagger: number // ms between one letter starting and the next
  fill: number // ms for a letter to fill in once its outline is drawn
  strokeWidth: number // px
  handoff: number // ms the drawn letters and the real text cross-fade at the end
}

const SVG_NS = 'http://www.w3.org/2000/svg'

export async function drawText(el: HTMLElement, font: Font, options: DrawOptions): Promise<void> {
  const style = getComputedStyle(el)
  const size = parseFloat(style.fontSize)
  const color = style.color
  const upper = style.textTransform === 'uppercase'

  const svg = document.createElementNS(SVG_NS, 'svg')
  svg.setAttribute('aria-hidden', 'true')
  svg.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;overflow:visible;pointer-events:none'
  const parentPosition = style.position
  if (parentPosition === 'static') el.style.position = 'relative'
  el.append(svg)
  const origin = svg.getBoundingClientRect()

  // every character's box, from the browser's own layout
  const letters: { ch: string; x: number; top: number }[] = []
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node.textContent ?? ''
    for (let i = 0; i < text.length; i++) {
      const ch = upper ? text[i].toUpperCase() : text[i]
      if (/\s/.test(ch)) continue
      const range = document.createRange()
      range.setStart(node, i)
      range.setEnd(node, i + 1)
      const r = range.getClientRects()[0]
      if (!r) continue
      letters.push({ ch, x: r.left - origin.left, top: r.top })
    }
  }
  // Where the baseline sits below the top of a character's box (the same on every line, one
  // font size): a zero-size inline block sits on the baseline. Put after the last letter,
  // once every letter is measured, so it can't move any of them (at the start it would turn
  // the leading space into a real one and shift the first line).
  const marker = document.createElement('span')
  marker.style.cssText = 'display:inline-block;width:0;height:0;vertical-align:baseline'
  svg.before(marker)
  const baselineBelowTop = letters.length ? marker.getBoundingClientRect().bottom - letters[letters.length - 1].top : 0
  marker.remove()

  // each letter's outline, split into its closed contours
  const animations: Animation[] = []
  letters.forEach((letter, i) => {
    const glyph = font.charToGlyph(letter.ch)
    const baseline = letter.top + baselineBelowTop - origin.top
    const path = glyph.getPath(letter.x, baseline, size)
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

    const start = i * options.stagger
    // the letter's solid shape: all its contours in one path, so the inner ones cut holes
    const shape = document.createElementNS(SVG_NS, 'path')
    shape.setAttribute('d', contours.join(''))
    shape.setAttribute('fill', color)
    shape.setAttribute('fill-opacity', '0')
    svg.append(shape)
    animations.push(
      shape.animate([{ fillOpacity: 0 }, { fillOpacity: 1 }], {
        duration: options.fill,
        delay: start + options.trace,
        easing: 'ease-out',
        fill: 'forwards',
      }),
    )
    // its outline, one path per contour so they all trace at once; it fades as the shape
    // fills, so the letter ends exactly as the real one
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
  })

  // hide the real text while its outlines draw, then hand back to it
  const ownColor = el.style.color
  el.style.color = 'transparent'
  await Promise.all(animations.map((a) => a.finished))
  // Cross-fade to the real text: the browser renders text a touch heavier than the same
  // outline drawn as a shape (pixel-grid fitting, its own smoothing), so a straight swap
  // snaps; fading one into the other hides it.
  el.style.color = ownColor
  const timing = { duration: options.handoff, easing: 'ease-in-out' }
  await Promise.all([
    el.animate([{ color: 'transparent' }, { color }], timing).finished,
    svg.animate([{ opacity: 1 }, { opacity: 0 }], timing).finished,
  ])
  svg.remove()
  if (parentPosition === 'static') el.style.position = ''
}
