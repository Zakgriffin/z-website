// Projects: stems off a branch of the through-line, one per project. Clicking a stem opens
// the projects: the heads drop down onto the branch (one after another, left to right) and
// their names fade, and the projects appear in a strip scrolling sideways in the room the
// stems stood in, at the clicked one. The heads on the branch then pick a project (the one
// shown is filled): clicking another slides the strip to it; clicking the one shown, or
// the Work nav item, closes the projects, and the stems rise again. Nothing outside the
// Projects part moves, so the page never scrolls.
//
// Drawing in: hidden until the through-line reaches the branch; then the branch grows out
// of the line, and each stem appears and rises off it as the branch's end gets to it, one
// sweep (CSS, .drawing; --at, how far along the branch it stands). Standing, each stem bobs,
// from the moment it first stood (CSS). The motion itself is CSS: .down sets the heads on the
// branch, each stem's rise and drop --stem-stagger after the one on its left (--i).
//
// A stem is in its color when it's hovered or it's the project shown, whole (line, head and
// name) or not at all; the color spreads over it and drains back (color, below).
import type { Project } from './projects.ts'
import { drawText, type DrawOptions } from './text-draw.ts'

export interface ProjectsParts {
  chapter: HTMLElement // the Projects part of the Work chapter; its left edge is the through-line
  stems: HTMLElement // holds the branch and gets a stem per project
  list: HTMLElement // gets a project per project: the strip scrolling sideways
  collapseLinks: HTMLElement[] // clicking one closes the projects
  // calls `then` once the through-line has drawn in as far as `el`
  whenDrawnTo: (el: Element, then: () => void) => void
}

export function projectStems(
  projects: Project[],
  parts: ProjectsParts,
  hoverDraw: DrawOptions, // how a stem's color spreads over it on hover
): void {
  const { chapter, stems, list, collapseLinks, whenDrawnTo } = parts
  const branch = stems.querySelector<HTMLElement>('.branch')!
  let open = false
  let settling: number | undefined

  const stemEls = projects.map((project, i) => {
    const button = el('button', 'stem', { type: 'button' })
    const label = el('span', 'stem-label', {}, project.name)
    const line = el('span', 'stem-line')
    button.append(label, line)
    button.addEventListener('click', () => pick(i))
    stems.append(button)
    // its place from the left (for its turn rising and dropping) and along the name's
    // gradient, first to last (for its hover color): CSS
    button.style.setProperty('--i', String(i))
    // (each stands at the right edge of its share of the branch)
    button.style.setProperty('--at', String((i + 1) / projects.length))
    button.style.setProperty('--along', `${i / Math.max(1, projects.length - 1)}`)
    return color(button, label, line)
  })

  const projectEls = projects.map((project) => {
    const article = el('article', 'project')
    article.append(
      el('h2', 'project-title', {}, project.name),
      el('p', 'project-description', {}, project.description),
      el('div', 'project-image', { role: 'img', 'aria-label': 'Image placeholder' }),
    )
    list.append(article)
    return article
  })

  // the project shown: its head filled, and in its color
  const select = (i: number) =>
    stemEls.forEach((stem, k) => {
      stem.button.classList.toggle('selected', k === i)
      stem.set({ selected: k === i })
    })
  const shown = () => Math.round(list.scrollLeft / Math.max(1, list.clientWidth))
  // where the strip is scrolled to, for the bar along the branch (CSS): how far along it the
  // view starts, how much of it the view is, and how far through the projects (0 to 1, as
  // the stems' --along)
  const scrolled = () => {
    const width = Math.max(1, list.scrollWidth)
    chapter.style.setProperty('--view-at', String(list.scrollLeft / width))
    chapter.style.setProperty('--view-span', String(list.clientWidth / width))
    chapter.style.setProperty('--view-along', String(list.scrollLeft / Math.max(1, width - list.clientWidth)))
  }
  list.addEventListener(
    'scroll',
    () => {
      select(shown())
      scrolled()
    },
    { passive: true },
  )
  new ResizeObserver(scrolled).observe(list)

  // a stem clicked: open at its project; open, show its project, or close if it's shown
  const pick = (i: number) => {
    if (!open) {
      open = true
      select(i)
      chapter.classList.add('down', 'open')
      list.scrollTo({ left: projectEls[i].offsetLeft, behavior: 'instant' })
      // once the last head is down, they pop up and down as picked without waiting turns
      const allDown = cssTime(chapter, '--stem-rise-time') + (projects.length - 1) * cssTime(chapter, '--stem-stagger')
      settling = setTimeout(() => chapter.classList.add('settled'), allDown)
    } else if (shown() !== i) list.scrollTo({ left: projectEls[i].offsetLeft, behavior: 'smooth' })
    else close()
  }
  const close = () => {
    if (!open) return
    open = false
    clearTimeout(settling)
    select(-1)
    chapter.classList.remove('down', 'open', 'settled')
  }
  for (const link of collapseLinks) link.addEventListener('click', close)

  // A stem's color: in it while hovered or selected. It spreads from where it starts, up
  // and down the stem, over the hover draw's spread time, easing out (quick at first,
  // slowing as it reaches the ends: spreadCurve), as a band (--spread either side of
  // --spread-at, a height above the branch; CSS paints it on the line and head alike)
  // until it covers the whole button (the stem at its tallest); out of it, the band
  // shrinks back the same way. It starts at the pointer, or (selected from the
  // strip) at the head; one already part way keeps its place and turns around. The name
  // takes it letter by letter, each as the band gets to it (text-draw.ts, from the band's
  // start, level with it, so by height alone), and fades back all at once.
  function color(button: HTMLElement, label: HTMLElement, line: HTMLElement) {
    const spreadTime = Math.max(0, hoverDraw.total - hoverDraw.trace - hoverDraw.fill)
    let lettering: AbortController | undefined
    const state = { hovered: false, selected: false }
    let from: number | undefined // where it starts, a height above the branch
    let spreading: Animation | undefined
    const set = (change: Partial<typeof state>) => {
      const was = state.hovered || state.selected
      Object.assign(state, change)
      const want = state.hovered || state.selected
      if (want === was) return
      const b = button.getBoundingClientRect()
      const now = parseFloat(getComputedStyle(button).getPropertyValue('--spread'))
      if (want && now === 0) button.style.setProperty('--spread-at', `${from ?? b.bottom - line.getBoundingClientRect().top}px`)
      const at = parseFloat(getComputedStyle(button).getPropertyValue('--spread-at'))
      const reach = Math.max(at, b.height - at)
      const to = want ? reach : 0
      spreading?.cancel()
      button.style.setProperty('--spread', `${to}px`)
      const duration = reach > 0 ? (Math.abs(to - now) / reach) * spreadTime : 0
      spreading = button.animate([{ '--spread': `${now}px` }, { '--spread': `${to}px` }], { duration, easing: spreadEasing })
      lettering?.abort()
      label.style.color = ''
      if (!want) return
      lettering = new AbortController()
      const t = label.getBoundingClientRect()
      drawText(label, {
        ...hoverDraw,
        trace: 0,
        total: spreadTime + hoverDraw.fill,
        to: getComputedStyle(button).getPropertyValue('--along-color'),
        from: { x: t.left + t.width / 2, y: b.bottom - at },
        reach,
        pace: spreadCurve.when,
        outlines: false,
        signal: lettering.signal,
      })
    }
    button.addEventListener('pointerenter', (e) => {
      from = button.getBoundingClientRect().bottom - e.clientY
      set({ hovered: true })
      from = undefined
    })
    button.addEventListener('pointerleave', () => set({ hovered: false }))
    return { button, set }
  }

  // Drawing in: the branch grows out of the through-line, each stem rising as it's reached.
  chapter.classList.add('undrawn', 'down')
  whenDrawnTo(branch, () => {
    chapter.classList.add('drawing')
    chapter.classList.remove('undrawn', 'down')
    const done = cssTime(chapter, '--branch-grow-time') + cssTime(chapter, '--stem-rise-time')
    setTimeout(() => chapter.classList.remove('drawing'), done)
  })
}

// How a stem's color spreads over time: an ease out (quadratic), as a CSS easing (sampled)
// for the band, and inverted (when it reaches a distance) for the letters to keep up.
const spreadCurve = {
  at: (t: number) => 1 - (1 - t) ** 2,
  when: (reached: number) => 1 - Math.sqrt(1 - reached),
}
const spreadEasing = `linear(${Array.from({ length: 21 }, (_, k) => spreadCurve.at(k / 20)).join(', ')})`

const el = (tag: string, className: string, attrs: Record<string, string> = {}, text?: string): HTMLElement => {
  const e = document.createElement(tag)
  e.className = className
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v)
  if (text !== undefined) e.textContent = text
  return e
}

// A CSS time custom property (e.g. "300ms" or "0.3s") in milliseconds.
const cssTime = (e: Element, name: string): number => {
  const value = getComputedStyle(e).getPropertyValue(name).trim()
  return value.endsWith('ms') ? parseFloat(value) : parseFloat(value) * 1000
}
