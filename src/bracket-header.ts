// A bracketed header ("[Projects]") drawing itself in: first its two brackets, side by side
// at the middle of where the word goes; then they slide apart to their places; then the
// word between them draws in. Drawing is text-draw.ts's (outline, then fill).
//
// The header's text is split into three spans (bracket, word, bracket), each drawn as its
// own text. The brackets start pushed in to meet at the word's middle (measured: the gap
// between them, halved), and slide out with a transform, so the layout never moves.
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

  // pushed in to meet at the word's middle
  const gap = (close.getBoundingClientRect().left - open.getBoundingClientRect().right) / 2
  open.style.translate = `${gap}px 0`
  close.style.translate = `${-gap}px 0`

  const one = { ...options.draw, total: options.draw.trace + options.draw.fill }
  await Promise.all([drawText(open, one), drawText(close, one)])

  const slide = { duration: options.slide, easing: 'ease-in-out' }
  await Promise.all([
    open.animate([{ translate: `${gap}px 0` }, { translate: '0 0' }], slide).finished,
    close.animate([{ translate: `${-gap}px 0` }, { translate: '0 0' }], slide).finished,
  ])
  open.style.translate = ''
  close.style.translate = ''

  await drawText(word, options.draw)
}
