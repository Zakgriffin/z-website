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

export interface ContactWay {
  icon: string // the icon's SVG markup (inlined, so it takes the text color)
  label: string // what's shown
  href: string
}

export const contactWays: ContactWay[] = [
  { icon: phone, label: '(908) 300-1705', href: 'tel:+19083001705' },
  { icon: email, label: 'zakgriffin1209@gmail.com', href: 'mailto:zakgriffin1209@gmail.com' },
  { icon: github, label: 'github.com/Zakgriffin', href: 'https://github.com/Zakgriffin' },
  { icon: linkedin, label: 'linkedin.com/in/zakgriffin', href: 'https://www.linkedin.com/in/zakgriffin' },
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
// chat bubble just above the message box, as in a chat: the box stays where it is on screen
// (the page scrolled to keep it there), and what's above it (earlier messages, the email)
// slides up to make room (sent again, the next goes under the last, the box below them
// all). `relayout` re-measures what depends on the page's shape, at once, so the box's new
// place is known before it's held.
export function contactForm(form: HTMLFormElement, endpoint: string, relayout: () => void): void {
  const status = form.querySelector<HTMLElement>('.contact-status')!
  const send = form.querySelector<HTMLButtonElement>('button[type="submit"]')!
  const box = form.querySelector<HTMLTextAreaElement>('textarea')!
  const showSent = (message: string) => {
    const parts = Array.from(form.children) as HTMLElement[]
    const before = parts.map((e) => e.getBoundingClientRect().top)
    const bubble = document.createElement('p')
    bubble.className = 'contact-bubble'
    bubble.textContent = message
    const held = box.getBoundingClientRect().top
    box.before(bubble)
    box.value = ''
    relayout()
    scrollBy({ top: box.getBoundingClientRect().top - held, behavior: 'instant' })
    const timing = { duration: cssTime(form, '--stem-rise-time'), easing: getComputedStyle(form).getPropertyValue('--stem-rise-easing') }
    parts.forEach((e, i) => e.animate([{ translate: `0 ${before[i] - e.getBoundingClientRect().top}px` }, { translate: '0 0' }], timing))
    bubble.animate([{ opacity: 0 }, { opacity: 1 }], timing)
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
