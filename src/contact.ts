// The Contact section: a way to reach me per row, each an icon (Tabler's, drawn as lines at
// the site's line width) and its text, linking to it.
//
// They come in once the through-line has drawn down to them: first the icons appear, as a
// column centered in the section, then they slide left to their places and the text fades
// in beside them (CSS; the column starts "undrawn"). Each row does this a little after the
// one above it (--contact-stagger). How far the icons slide is measured
// here, into --icons-shift: from the middle of the rows to where the icons sit.
import phone from './assets/contact/phone.svg?raw'
import email from './assets/contact/email.svg?raw'
import github from './assets/contact/github.svg?raw'
import linkedin from './assets/contact/linkedin.svg?raw'
import { drawColorOnHover, type DrawOptions } from './text-draw.ts'
import { circleInk, spreadEasing } from './ink.ts'

export interface ContactWay {
  icon: string // the icon's SVG markup (inlined, so it takes the text color)
  label: string // what's shown
  href: string
}

export const contactWays: ContactWay[] = [
  { icon: phone, label: '(908) 300-1705', href: 'tel:+19083001705' },
  { icon: email, label: 'zakgriffin1209@gmail.com', href: 'mailto:zakgriffin1209@gmail.com' },
  { icon: linkedin, label: 'linkedin.com/in/zakgriffin', href: 'https://www.linkedin.com/in/zakgriffin' },
  { icon: github, label: 'github.com/Zakgriffin', href: 'https://github.com/Zakgriffin' },
]

// Hovering a row draws a color in over its text and icon together, as a job's name does on
// hover (text-draw.ts): each row's own, spread evenly along the name's gradient as the nav items'
// are (CSS, from its --along).
export function listContactWays(
  container: HTMLElement,
  ways: ContactWay[],
  whenDrawnTo: (el: Element, then: () => void) => void,
  hoverDraw: DrawOptions,
): void {
  container.classList.add('undrawn')
  for (const way of ways) {
    const link = document.createElement('a')
    link.className = 'contact-way'
    // its place in the list, so each row comes in a little after the one above (CSS)
    link.style.setProperty('--row', String(container.children.length))
    link.href = way.href
    if (way.href.startsWith('http')) {
      link.target = '_blank'
      link.rel = 'noopener'
    }
    link.innerHTML = way.icon
    link.querySelector('svg')?.setAttribute('aria-hidden', 'true')
    const label = document.createElement('span')
    label.textContent = way.label
    link.append(label)
    container.append(link)
    link.style.setProperty('--along', `${ways.indexOf(way) / Math.max(1, ways.length - 1)}`)
    const icon = link.querySelector('svg')
    drawColorOnHover(link, label, () => getComputedStyle(link).getPropertyValue('--along-color'), hoverDraw, icon ? [icon] : [])
  }

  const measure = () => {
    const icon = container.querySelector('svg')
    if (!icon) return
    const shift = (container.offsetWidth - icon.getBoundingClientRect().width) / 2
    container.style.setProperty('--icons-shift', `${shift}px`)
  }
  measure()
  new ResizeObserver(measure).observe(container)
  whenDrawnTo(container, () => container.classList.remove('undrawn'))
}

// Where the message form posts to: a Formspree form's URL (formspree.io, which forwards
// each message to my inbox). Empty, the form is a mock: sending only shows the message
// as sent, nothing leaves the page.
export const contactFormEndpoint = ''

// The message form: sends what's written (the sender's email, as Formspree's reply-to, and
// the message) without leaving the page, and says how that went. A message sent shows as a
// chat bubble where the message box was, the box and its button sliding down below it: the
// page grows down (sent again, the next goes under the last, the box below them all), at
// the pace the bubbles slide (the form's height eases there, so the page, the through-line
// and its end square follow smoothly). Each exchange takes the next color along the
// name's gradient (MESSAGE_STEP further each time, turning back at either end): a sent
// message is outlined in gray; the reply after it comes in the same way on the other side,
// outlined in that color (REPLY, REPLY_AFTER ms later: a stand-in, for now; its email a
// link, in red: .contact-email).
const MESSAGE_STEP = 0.3
const EMAIL = 'zakgriffin1209@gmail.com'
const reply = () => {
  const email = document.createElement('a')
  email.className = 'contact-email'
  email.href = `mailto:${EMAIL}`
  email.textContent = EMAIL
  return ["In total honesty, I haven't set this up yet.. Please email ", email, ' :)']
}
const REPLY_AFTER = 800
export function contactForm(form: HTMLFormElement, endpoint: string, hoverDraw: DrawOptions, sectionAlong: string): void {
  const status = form.querySelector<HTMLElement>('.contact-status')!
  const send = form.querySelector<HTMLButtonElement>('button[type="submit"]')!
  // hovered, the send button takes the Contact section's color: its word as a row's does,
  // its outline spreading from the pointer
  send.style.setProperty('--along', sectionAlong)
  const sectionColor = () => getComputedStyle(send).getPropertyValue('--along-color')
  drawColorOnHover(send, send.querySelector('span')!, sectionColor, hoverDraw)
  const spreadTime = Math.max(0, hoverDraw.total - hoverDraw.trace - hoverDraw.fill)
  circleInk(send, send.querySelector('svg')!, 'send', spreadTime).update(sectionColor(), true)
  const box = form.querySelector<HTMLTextAreaElement>('textarea')!
  // Whatever changes the form's shape (a bubble added, the box growing or shrinking with what's
  // written in it) eases there, on the stems' rise: each part from where it was, the form
  // from its height (so the page, the through-line and its end square follow smoothly), and,
  // when it's not being typed in, the box from its height (held short while typed in, the
  // browser would scroll its text, and the page, to keep the cursor in view; then the box
  // grows at once and what's below it eases out, so it gets going at once however fast the
  // keys come: each restarts it). `measure` takes where things are on screen
  // before a change (mid-ease, where the ease has them); `ease` cancels the eases under way
  // and runs new ones from there to where things now sit.
  let easing: Animation[] = []
  const measure = () => ({
    tops: new Map((Array.from(form.children) as HTMLElement[]).map((e) => [e, e.getBoundingClientRect().top])),
    form: form.offsetHeight,
    box: box.offsetHeight,
  })
  const ease = (from: ReturnType<typeof measure>, typing = false) => {
    for (const a of easing) a.cancel()
    const curve = typing ? spreadEasing : getComputedStyle(form).getPropertyValue('--stem-rise-easing')
    const timing = { duration: cssTime(form, '--stem-rise-time'), easing: curve }
    const easeBox = !typing
    const to = measure()
    easing = [
      form.animate([{ height: `${from.form}px` }, { height: `${to.form}px` }], timing),
      ...(easeBox ? [box.animate([{ height: `${from.box}px` }, { height: `${to.box}px` }], timing)] : []),
      ...[...to.tops].flatMap(([e, top]) => {
        const was = from.tops.get(e)
        return was === undefined ? [] : [e.animate([{ translate: `0 ${was - top}px` }, { translate: '0 0' }], timing)]
      }),
    ]
    return timing
  }
  // (typed into: measured just before the keystroke lands, eased after it)
  let typed: ReturnType<typeof measure> | undefined
  box.addEventListener('beforeinput', () => (typed = measure()))
  box.addEventListener('input', () => typed && ease(typed, true))

  let sentCount = 0
  // a bubble added above the box (and, sent, the box emptied), the rest easing to make room
  const addBubble = (text: string | (string | Node)[], kind: 'sent' | 'reply', along: number) => {
    const from = measure()
    const bubble = document.createElement('p')
    bubble.className = `contact-bubble ${kind}`
    bubble.append(...[text].flat())
    bubble.style.setProperty('--along', String(along))
    box.before(bubble)
    if (kind === 'sent') box.value = ''
    outline(bubble, kind === 'sent' ? 'right' : 'left')
    bubble.animate([{ opacity: 0 }, { opacity: 1 }], ease(from))
  }
  const showSent = (message: string) => {
    // (along and back: 0 to 1, then back to 0, and so on)
    const travelled = (sentCount++ * MESSAGE_STEP) % 2
    const along = travelled <= 1 ? travelled : 2 - travelled
    addBubble(message, 'sent', along)
    setTimeout(() => addBubble(reply(), 'reply', along), REPLY_AFTER)
  }
  form.addEventListener('submit', async (e) => {
    e.preventDefault()
    if (!endpoint) {
      showSent(box.value)
      return
    }
    send.disabled = true
    status.textContent = 'Sending…'
    try {
      const sent = await fetch(endpoint, { method: 'POST', body: new FormData(form), headers: { Accept: 'application/json' } })
      if (!sent.ok) throw new Error(String(sent.status))
      showSent(box.value)
      status.textContent = 'Sent. Thanks!'
    } catch {
      status.textContent = "Couldn't send: email me below"
    } finally {
      send.disabled = false
    }
  })
}

// A CSS time custom property (e.g. "300ms" or "0.3s") in milliseconds.
const cssTime = (e: Element, name: string): number => {
  const value = getComputedStyle(e).getPropertyValue(name).trim()
  return value.endsWith('ms') ? parseFloat(value) : parseFloat(value) * 1000
}

// A bubble's outline: its box with the tail an angle off a bottom corner (`side`), drawn
// over it in SVG, redrawn as it resizes. The tail's size is the extra room below its text
// (its bottom padding less its top).
const outline = (bubble: HTMLElement, side: 'left' | 'right') => {
  const ns = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(ns, 'svg')
  svg.setAttribute('aria-hidden', 'true')
  const path = document.createElementNS(ns, 'path')
  svg.append(path)
  bubble.append(svg)
  const draw = () => {
    const style = getComputedStyle(bubble)
    const tail = parseFloat(style.paddingBottom) - parseFloat(style.paddingTop)
    const w = bubble.offsetWidth
    const h = bubble.offsetHeight
    path.setAttribute('d', side === 'left' ? `M0 0H${w}V${h - tail}H${tail}L0 ${h}Z` : `M0 0H${w}V${h}L${w - tail} ${h - tail}H0Z`)
  }
  new ResizeObserver(draw).observe(bubble)
}
