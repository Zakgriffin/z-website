// Projects: stems off a branch of the through-line, one per project. Clicking a stem opens
// the projects: every project appears down the section, one after another, and the stems
// hang off the through-line's left side as a stack that stays in view while scrolling
// through them (it scrolls away after the last). The page then scrolls to the one that
// was clicked. The hanging stem of the project being viewed has a filled circle; clicking
// a hanging stem scrolls to its project. Collapsing (clicking Projects in the nav) scrolls
// back to the section's top and plays the opening backward.
//
// Opening: each stem's head (its circle) makes its own way, one stem after another from
// left to right (`stagger` apart), at the same speed: down its stem, left along the branch
// to the through-line, up the through-line to its place in the stack, then out left as its
// hanging stem grows behind it; its project fades in as it arrives. The branch's right end
// follows the last head, so the branch shrinks into the through-line behind it.
//
// The whole opening is one timeline: every piece animates over the same total time,
// holding still outside its own moves, so reversing them all together plays it exactly
// backward. Speed is in page widths per second, so it looks the same at any window size.
import type { Project } from './projects.ts'

export interface StemOptions {
  retractSpeed: number // page widths per second
  stagger: number // ms between one stem setting off and the next
}

export interface ProjectsParts {
  chapter: HTMLElement // the Projects section; its left edge is the through-line
  stems: HTMLElement // holds the branch and gets a stem per project
  list: HTMLElement // gets the hanging stack and a project per project
  nav: HTMLElement // the fixed nav; a project is "being viewed" once it reaches its bottom
  collapseLinks: HTMLElement[] // clicking one collapses back to the stems
}

export function projectStems(projects: Project[], parts: ProjectsParts, options: StemOptions): void {
  const { chapter, stems, list, nav, collapseLinks } = parts
  const branch = stems.querySelector<HTMLElement>('.branch')!

  const stemEls = projects.map((project, i) => {
    const button = el('button', 'stem', { type: 'button' })
    const label = el('span', 'stem-label', {}, project.name)
    const line = el('span', 'stem-line')
    button.append(label, line)
    button.addEventListener('click', () => open(i))
    stems.append(button)
    return { label, line }
  })

  // the stack rides a sticky, zero-height holder at the top of the list
  const stack = el('div', 'hang-stack')
  const holder = el('div', 'hang')
  holder.append(stack)
  list.append(holder)

  const projectEls = projects.map((project, i) => {
    const article = el('article', 'project')
    const hang = el('button', 'hang-stem', { type: 'button', title: project.name, 'aria-label': project.name })
    const stub = el('span', 'hang-line')
    hang.append(stub)
    hang.addEventListener('click', () => article.scrollIntoView())
    stack.append(hang)
    article.append(
      el('h2', 'project-title', {}, project.name),
      el('p', 'project-description', {}, project.description),
      el('div', 'project-image', { role: 'img', 'aria-label': 'Image placeholder' }),
    )
    list.append(article)
    return { article, hang, stub, index: i }
  })

  // the project being viewed: the last whose top has reached the nav (allowing for
  // scrolling landing a fraction of a pixel short)
  const markViewed = () => {
    if (state !== 'open') return
    const navBottom = nav.getBoundingClientRect().bottom + 1 / devicePixelRatio
    const viewed = projectEls.findLast((p) => p.article.getBoundingClientRect().top <= navBottom) ?? projectEls[0]
    for (const p of projectEls) p.hang.classList.toggle('selected', p === viewed)
  }
  addEventListener('scroll', markViewed, { passive: true })

  let state: 'stems' | 'moving' | 'open' = 'stems'
  let animations: Animation[] = []

  const open = async (clicked: number) => {
    if (state !== 'stems') return
    state = 'moving'
    // the reel is laid out (and later reversed) with the section's top at the nav
    chapter.scrollIntoView()
    await scrolledTo(chapter, nav)
    // lay the projects out (hidden by the timeline until their heads arrive) to measure them
    chapter.classList.add('expanded', 'moving')
    animations = reel()
    await Promise.all(animations.map((a) => a.finished))
    state = 'open'
    chapter.classList.replace('moving', 'open')
    projectEls[clicked].article.scrollIntoView()
    markViewed()
  }

  const collapse = async () => {
    if (state !== 'open') return
    state = 'moving'
    chapter.classList.replace('open', 'moving')
    // the reel was laid out with the section's top at the nav: get back there first (the
    // collapsing link scrolls there)
    await scrolledTo(chapter, nav)
    for (const a of animations) a.reverse()
    await Promise.all(animations.map((a) => a.finished))
    for (const a of animations) a.cancel()
    animations = []
    state = 'stems'
    chapter.classList.remove('moving', 'expanded')
  }
  for (const link of collapseLinks) link.addEventListener('click', collapse)

  // Builds and starts the opening's animations, all over the same total time.
  const reel = (): Animation[] => {
    const speed = (options.retractSpeed * document.documentElement.clientWidth) / 1000 // px per ms
    const fade = cssTime(chapter, '--view-fade')
    const throughX = chapter.getBoundingClientRect().left
    const b = branch.getBoundingClientRect()
    const junctionY = b.top + b.height / 2

    const paths = stemEls.map(({ line }, i) => {
      const r = line.getBoundingClientRect()
      const slot = projectEls[i].hang.getBoundingClientRect()
      const x = r.left + r.width / 2
      const height = r.height
      const across = x - throughX
      const rise = junctionY - (slot.top + slot.height / 2) // negative: down the line
      const out = slot.width
      const start = i * options.stagger
      const atBase = start + height / speed
      const atJunction = atBase + across / speed
      const atSlot = atJunction + Math.abs(rise) / speed
      return { height, across, rise, out, start, atBase, atJunction, atSlot, atOut: atSlot + out / speed }
    })
    const last = paths[paths.length - 1]
    const total = Math.max(...paths.map((p) => Math.max(p.atOut, p.atSlot + fade)))
    const at = (t: number) => t / total
    const timing = { duration: total, easing: 'linear', fill: 'both' } as const

    return paths
      .flatMap((p, i) => {
        const { line, label } = stemEls[i]
        const { article, stub } = projectEls[i]
        const along = `${-p.across}px ${-p.rise}px`
        return [
          label.animate(
            [
              { opacity: 1, offset: 0 },
              { opacity: 1, offset: at(p.start) },
              { opacity: 0, offset: at(p.atBase) },
              { opacity: 0, offset: 1 },
            ],
            timing,
          ),
          // the head rides the line's top: down, left along the branch, along the
          // through-line, and gone as its hanging stem takes over
          line.animate(
            [
              { height: `${p.height}px`, translate: '0 0', opacity: 1, offset: 0 },
              { height: `${p.height}px`, translate: '0 0', opacity: 1, offset: at(p.start) },
              { height: '0px', translate: '0 0', opacity: 1, offset: at(p.atBase) },
              { height: '0px', translate: `${-p.across}px 0`, opacity: 1, offset: at(p.atJunction) },
              { height: '0px', translate: along, opacity: 1, offset: at(p.atSlot) },
              { height: '0px', translate: along, opacity: 0, offset: at(p.atSlot) },
              { height: '0px', translate: along, opacity: 0, offset: 1 },
            ],
            timing,
          ),
          // its hanging stem appears as the head arrives and grows out to the left
          stub.animate(
            [
              { width: '0px', opacity: 0, offset: 0 },
              { width: '0px', opacity: 0, offset: at(p.atSlot) },
              { width: '0px', opacity: 1, offset: at(p.atSlot) },
              { width: `${p.out}px`, opacity: 1, offset: at(p.atOut) },
              { width: `${p.out}px`, opacity: 1, offset: 1 },
            ],
            timing,
          ),
          // and its project fades in
          article.animate(
            [
              { opacity: 0, offset: 0 },
              { opacity: 0, offset: at(p.atSlot) },
              { opacity: 1, offset: at(p.atSlot + fade) },
              { opacity: 1, offset: 1 },
            ],
            timing,
          ),
        ]
      })
      .concat(
        // the branch's end follows the last head in to the through-line
        branch.animate(
          [
            { scale: '1 1', offset: 0 },
            { scale: '1 1', offset: at(last.atBase) },
            { scale: '0 1', offset: at(last.atJunction) },
            { scale: '0 1', offset: 1 },
          ],
          timing,
        ),
      )
  }
}

// Resolves once `section`'s top sits at the nav's bottom: now, or when scrolling there ends.
const scrolledTo = (section: HTMLElement, nav: HTMLElement): Promise<void> => {
  const there = () =>
    Math.abs(section.getBoundingClientRect().top - nav.getBoundingClientRect().bottom) < 1 / devicePixelRatio
  if (there()) return Promise.resolve()
  return new Promise((resolve) => {
    const check = () => {
      if (!there()) return
      removeEventListener('scrollend', check)
      resolve()
    }
    addEventListener('scrollend', check)
  })
}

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
