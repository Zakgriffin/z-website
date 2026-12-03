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
// sweep (CSS, .drawing; --at, how far along the branch it stands). At rest each stem bobs, from
// the moment it's up (CSS, .bobbing). The motion itself is CSS: .down sets the heads on the
// branch, each stem's rise and drop --stem-stagger after the one on its left (--i).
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
    inkOnHover(button, label, line)
    // once it's up (its rise over), it bobs, starting from rest
    line.addEventListener('transitionend', (e) => {
      if (e.propertyName === 'height' && !chapter.classList.contains('down')) button.classList.add('bobbing')
    })
    return { button, label, line }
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

  // the project shown: its head filled
  const select = (i: number) => stemEls.forEach(({ button }, k) => button.classList.toggle('selected', k === i))
  const shown = () => Math.round(list.scrollLeft / Math.max(1, list.clientWidth))
  list.addEventListener('scroll', () => select(shown()), { passive: true })

  // a stem clicked: open at its project; open, show its project, or close if it's shown
  const pick = (i: number) => {
    if (!open) {
      open = true
      for (const { button } of stemEls) button.classList.remove('bobbing')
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

  // Hovering a stem spreads its color (--along-color, CSS) over it from the pointer, at
  // an even pace, reaching its farthest point (the name's end, or the circle) as hoverDraw's
  // spread ends: up and down its line (--spread either side of --spread-at, its height above
  // the line's foot, CSS), its circle as the spread gets there, and its name letter by
  // letter as it gets to each (text-draw.ts). Leaving drains it back the way it
  // came (the line's and circle's animations played backward) and fades the name back.
  function inkOnHover(button: HTMLElement, label: HTMLElement, line: HTMLElement) {
    const spreadTime = Math.max(0, hoverDraw.total - hoverDraw.trace - hoverDraw.fill)
    let inking: { stop: AbortController; anims: Animation[] } | undefined
    button.addEventListener('pointerenter', (e) => {
      inking?.stop.abort()
      for (const a of inking?.anims ?? []) a.cancel()
      const color = getComputedStyle(button).getPropertyValue('--along-color')
      const p = { x: e.clientX, y: e.clientY }
      const l = line.getBoundingClientRect()
      const t = label.getBoundingClientRect()
      // The circle: where it is, or standing, where the hover is raising it to (its top now,
      // up by the raise still to come; the bob's few pixels aside); heads down, it stays.
      // The line can rise as high as the circle can go (raised, at the top of its bob: its
      // button is sized to hold it there, CSS, so that box's top less its radius), so its
      // spread must reach that high, not just where it is now.
      const radius = parseFloat(getComputedStyle(line, '::before').width) / 2
      const x = l.left + l.width / 2
      const down = chapter.classList.contains('down')
      const style = getComputedStyle(button)
      const toCome = down ? 0 : parseFloat(style.getPropertyValue('--stem-pop')) - parseFloat(style.getPropertyValue('--lift'))
      const circle = { x, y: l.top - toCome }
      const highest = { x, y: down ? l.top : button.getBoundingClientRect().top + radius }
      const to = (q: { x: number; y: number }) => Math.hypot(q.x - p.x, q.y - p.y)
      const reach = Math.max(
        to({ x, y: l.bottom }),
        to(highest),
        ...[t.left, t.right].flatMap((x) => [t.top, t.bottom].map((y) => to({ x, y }))),
      )
      const along = (d: number) => (reach > 0 ? (Math.min(d, reach) / reach) * spreadTime : 0)
      line.style.setProperty('--spread-at', `${l.bottom - p.y}px`)
      const timing = { duration: spreadTime, easing: 'linear', fill: 'both' } as const
      const anims = [
        line.animate([{ '--spread': '0px' }, { '--spread': `${reach}px` }], timing),
        line.animate([{ borderColor: getComputedStyle(line, '::before').borderColor }, { borderColor: color }], {
          pseudoElement: '::before',
          delay: along(to(circle)),
          duration: hoverDraw.fill,
          easing: 'ease-out',
          fill: 'both',
        }),
      ]
      const stop = new AbortController()
      inking = { stop, anims }
      // (a name reads upward, turned: outlines would be laid upright, so it just takes the
      // color, each letter as the spread reaches it)
      // (no trace: its letters take their turns over the same spreadTime the line does)
      const draw = { ...hoverDraw, trace: 0, total: spreadTime + hoverDraw.fill }
      drawText(label, { ...draw, to: color, from: p, reach, outlines: false, signal: stop.signal })
    })
    button.addEventListener('pointerleave', () => {
      if (!inking) return
      inking.stop.abort()
      label.style.color = ''
      // drained back, they come off, leaving the stem to its own colors (a picked head's)
      for (const a of inking.anims) {
        a.reverse()
        a.finished.then(() => a.cancel(), () => {})
      }
    })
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
