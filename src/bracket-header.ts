// A bracketed header ("[Projects]") drawing itself in: first its two brackets, side by side
// at the side the header is set to (left for a left-aligned one, right for a right-aligned
// one, the middle for a centred one); then they slide apart to their places, opening away
// from that side; then the word between them draws in. Drawing is text-draw.ts's
// (outline, then fill).
//
// The header's text is split into three spans (bracket, word, bracket), each drawn as its
// own text. The brackets start pushed together (measured: the gap between them, shared out
// by the alignment), and slide out with a transform, so the layout never moves.
import { drawText, type DrawOptions } from './text-draw.ts'

export interface BracketOptions {
  draw: DrawOptions // for the word; the brackets draw as one letter each, in trace + fill
  slide: number // ms the brackets take to slide apart
}

export async function drawBracketed(el: HTMLElement, options: BracketOptions): Promise<void> {
  const match = /^\s*(\[)(.*)(\])\s*$/s.exec(el.textContent ?? '')
  if (!match) return drawText(el, options.draw)
  await document.fonts.ready

  const piece = (text: string, className: string) => {
    const span = document.createElement('span')
    span.className = `${className} draw-in`
    span.textContent = text
    return span
  }
  const open = piece(match[1], 'bracket')
  const word = piece(match[2], 'bracket-word')
  const close = piece(match[3], 'bracket')
  el.replaceChildren(open, word, close)
  // the pieces hide themselves now; the header can have its color back for them to take
  el.classList.remove('draw-in')

  // pushed together at the side the header is set to: the share of the gap between them
  // the opening bracket moves across (0 at the left, 1 at the right), the closing one the rest
  // (the site is left-to-right, so start is left and end is right)
  const align = getComputedStyle(el).textAlign
  const toRight = align === 'right' || align === 'end' ? 1 : align === 'center' ? 0.5 : 0
  const between = close.getBoundingClientRect().left - open.getBoundingClientRect().right
  const openFrom = `${toRight * between}px 0`
  const closeFrom = `${-(1 - toRight) * between}px 0`
  open.style.translate = openFrom
  close.style.translate = closeFrom

  const one = { ...options.draw, total: options.draw.trace + options.draw.fill }
  await Promise.all([drawText(open, one), drawText(close, one)])

  const slide = { duration: options.slide, easing: 'ease-in-out' }
  await Promise.all([
    open.animate([{ translate: openFrom }, { translate: '0 0' }], slide).finished,
    close.animate([{ translate: closeFrom }, { translate: '0 0' }], slide).finished,
  ])
  open.style.translate = ''
  close.style.translate = ''

  await drawText(word, options.draw)
}
