// Projects: stems off a branch of the through-line, one per project. Clicking a stem opens
// the projects: the stems reel into the through-line, crawl up it, and hang off its left
// side as a stack, one per project, while that project is shown to the right. Clicking a
// hanging stem shows its project. Collapsing (clicking Projects in the nav) plays it all
// backward.
//
// The reel: every stem's tip (its circle) travels at the same speed along one path: down
// its stem, left along the branch to the through-line, up the through-line to its place in
// the stack, then out left as its hanging stem grows behind it. Each starts so that it
// reaches its base exactly when the tip coming along the branch from the right gets there,
// so they merge and travel as one, peeling off one by one as they pass their places. The
// branch's right end is the merged front, so it shrinks leftward at the same speed.
//
// The whole thing is one timeline: every piece animates over the same total time, holding
// still outside its own moves, so reversing all of them together plays it exactly backward.
// Speed is in page widths per second, so it looks the same at any window size.
import type { Project } from './projects.ts'

export interface StemOptions {
  retractSpeed: number // page widths per second
}

export interface ProjectsParts {
  chapter: HTMLElement // the Projects section; its left edge is the through-line
  stems: HTMLElement // holds the branch and gets a stem per project
  hang: HTMLElement // gets a hanging stem per project
  view: HTMLElement // shows the selected project
  collapseLinks: HTMLElement[] // clicking one collapses back to the stems
}

export function projectStems(projects: Project[], parts: ProjectsParts, { retractSpeed }: StemOptions): void {
  const { chapter, stems, hang, view, collapseLinks } = parts
  const branch = stems.querySelector<HTMLElement>('.branch')!

  const stemEls = projects.map((project, i) => {
    const button = el('button', 'stem', { type: 'button' })
    const label = el('span', 'stem-label')
    label.textContent = project.name
    const line = el('span', 'stem-line')
    button.append(label, line)
    button.addEventListener('click', () => open(i))
    stems.append(button)
    return { button, label, line }
  })

  const hangEls = projects.map((project, i) => {
    const button = el('button', 'hang-stem', { type: 'button', title: project.name, 'aria-label': project.name })
    const stub = el('span', 'hang-line')
    button.append(stub)
    button.addEventListener('click', () => select(i))
    hang.append(button)
    return { button, stub }
  })

  const title = el('h2', 'project-title')
  const description = el('p', 'project-description')
  const image = el('div', 'project-image', { role: 'img', 'aria-label': 'Image placeholder' })
  view.append(title, description, image)

  const select = (i: number) => {
    hangEls.forEach((h, j) => h.button.classList.toggle('selected', i === j))
    title.textContent = projects[i].name
    description.textContent = projects[i].description
  }

  let state: 'stems' | 'moving' | 'open' = 'stems'
  let animations: Animation[] = []

  const open = async (i: number) => {
    if (state !== 'stems') return
    state = 'moving'
    chapter.classList.add('moving')
    select(i)
    animations = reel()
    await Promise.all(animations.map((a) => a.finished))
    state = 'open'
    chapter.classList.replace('moving', 'open')
  }

  const collapse = async () => {
    if (state !== 'open') return
    state = 'moving'
    chapter.classList.replace('open', 'moving')
    for (const a of animations) a.reverse()
    await Promise.all(animations.map((a) => a.finished))
    for (const a of animations) a.cancel()
    animations = []
    state = 'stems'
    chapter.classList.remove('moving')
  }
  for (const link of collapseLinks) link.addEventListener('click', collapse)

  // Builds and starts the reel's animations, all over the same total time.
  const reel = (): Animation[] => {
    const speed = (retractSpeed * document.documentElement.clientWidth) / 1000 // px per ms
    const throughX = chapter.getBoundingClientRect().left
    const b = branch.getBoundingClientRect()
    const junctionY = b.top + b.height / 2

    const paths = stemEls.map(({ line }, i) => {
      const r = line.getBoundingClientRect()
      const slot = hangEls[i].button.getBoundingClientRect()
      return {
        x: r.left + r.width / 2,
        height: r.height,
        rise: junctionY - (slot.top + slot.height / 2),
        out: slot.width,
      }
    })
    const rightX = Math.max(...paths.map((p) => p.x))

    // The merged front passes base x at front + (rightX - x) / speed; a tip takes
    // height / speed to come down its stem, so it starts that long before. `front` is the
    // earliest time that lets every tip start at or after 0.
    const front = Math.max(...paths.map((p) => (p.height - (rightX - p.x)) / speed))
    const atJunction = front + (rightX - throughX) / speed
    const times = paths.map((p) => {
      const atBase = front + (rightX - p.x) / speed
      const atSlot = atJunction + p.rise / speed
      return { start: atBase - p.height / speed, atBase, atSlot, out: atSlot + p.out / speed }
    })
    const total = Math.max(...times.map((t) => t.out))
    const at = (t: number) => t / total
    const timing = { duration: total, easing: 'linear', fill: 'both' } as const

    return paths.flatMap((p, i) => {
      const t = times[i]
      const { line, label } = stemEls[i]
      const across = p.x - throughX
      const top = `${-across}px ${-p.rise}px`
      return [
        label.animate(
          [
            { opacity: 1, offset: 0 },
            { opacity: 1, offset: at(t.start) },
            { opacity: 0, offset: at(t.atBase) },
            { opacity: 0, offset: 1 },
          ],
          timing,
        ),
        // the circle rides the line's top: down, left along the branch, up the
        // through-line, and gone as its hanging stem takes over
        line.animate(
          [
            { height: `${p.height}px`, translate: '0 0', opacity: 1, offset: 0 },
            { height: `${p.height}px`, translate: '0 0', opacity: 1, offset: at(t.start) },
            { height: '0px', translate: '0 0', opacity: 1, offset: at(t.atBase) },
            { height: '0px', translate: `${-across}px 0`, opacity: 1, offset: at(atJunction) },
            { height: '0px', translate: top, opacity: 1, offset: at(t.atSlot) },
            { height: '0px', translate: top, opacity: 0, offset: at(t.atSlot) },
            { height: '0px', translate: top, opacity: 0, offset: 1 },
          ],
          timing,
        ),
        // the hanging stem appears as the tip reaches its place and grows out to the left
        hangEls[i].stub.animate(
          [
            { width: '0px', opacity: 0, offset: 0 },
            { width: '0px', opacity: 0, offset: at(t.atSlot) },
            { width: '0px', opacity: 1, offset: at(t.atSlot) },
            { width: `${p.out}px`, opacity: 1, offset: at(t.out) },
            { width: `${p.out}px`, opacity: 1, offset: 1 },
          ],
          timing,
        ),
      ]
    }).concat(
      branch.animate(
        [
          { scale: '1 1', offset: 0 },
          { scale: '1 1', offset: at(front) },
          { scale: '0 1', offset: at(atJunction) },
          { scale: '0 1', offset: 1 },
        ],
        timing,
      ),
    )
  }
}

const el = (tag: string, className: string, attrs: Record<string, string> = {}): HTMLElement => {
  const e = document.createElement(tag)
  e.className = className
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v)
  return e
}
