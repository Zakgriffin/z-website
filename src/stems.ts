// Projects: stems off a branch of the through-line, one per project. Clicking a stem opens
// the projects: the stems travel round to hang off the through-line's left side as a stack
// just below the nav, then every project appears down the section, with the clicked one
// already in view. The stack stays in view while scrolling through the projects (it
// scrolls away after the last). The hanging stem of the project being viewed has a filled
// circle; clicking a hanging stem fades to its project. Collapsing (clicking Projects in
// the nav) scrolls back to the section's top, fades the projects out and plays the
// opening backward.
//
// Clicking a stem never visibly scrolls the page. While the stems move, the stack is
// pinned to the window (where it will end up) and the projects aren't laid out, so nothing
// else moves. Once they're in, in one frame: the projects are laid out, the page jumps so
// the clicked project sits at the nav, and the stack switches to sticking at the same spot.
// What's on screen (nav, through-line down the margin, stack) is the same either side of
// the jump; then the projects fade in. A hanging stem's click is the same jump, between
// fading the projects out and in.
//
// Opening: each stem's head (its circle) makes its own way, one stem after another from
// left to right (`stagger` apart), each easing along its route: down its stem, left along the branch
// to the through-line, up the through-line to its place in the stack, then out left as its
// hanging stem grows behind it. The branch's right end
// follows the last head, so the branch shrinks into the through-line behind it.
//
// The whole opening is one timeline: every piece animates over the same total time,
// holding still outside its own moves, so reversing them all together plays it exactly
// backward. Speed is in page widths per second, so it looks the same at any window size.
import type { Project } from './projects.ts'
import { drawText, type DrawOptions } from './text-draw.ts'

export interface StemOptions {
  retractSpeed: number // page widths per second
  stagger: number // ms between one stem setting off and the next
}

export interface ProjectsParts {
  chapter: HTMLElement // the Projects part of the Work chapter; its left edge is the through-line
  stems: HTMLElement // holds the branch and gets a stem per project
  list: HTMLElement // gets the hanging stack and a project per project
  nav: HTMLElement // the fixed nav; a project is "being viewed" once it reaches its bottom
  collapseLinks: HTMLElement[] // clicking one collapses back to the stems
  // calls `then` once the through-line has drawn in as far as `el`
  whenDrawnTo: (el: Element, then: () => void) => void
}

export function projectStems(
  projects: Project[],
  parts: ProjectsParts,
  options: StemOptions,
  hoverDraw: DrawOptions, // how a stem's color spreads over it on hover
): void {
  const { chapter, stems, list, nav, collapseLinks, whenDrawnTo } = parts
  const branch = stems.querySelector<HTMLElement>('.branch')!

  const stemEls = projects.map((project, i) => {
    const button = el('button', 'stem', { type: 'button' })
    const label = el('span', 'stem-label', {}, project.name)
    const line = el('span', 'stem-line')
    button.append(label, line)
    button.addEventListener('click', () => open(i))
    stems.append(button)
    // its place along the name's gradient, first to last, for its hover color (CSS)
    button.style.setProperty('--along', `${i / Math.max(1, projects.length - 1)}`)
    inkOnHover(button, label, line)
    return { button, label, line }
  })

  // At rest the stems bob (CSS, .bobbing), each from the moment it's back up: played
  // backward, the opening brings stem i up `i * stagger` before the end (its head set off
  // that long after the first), so the rightmost first, a ripple leftward. Its own part of
  // the timeline is over then (what's left holds it at rest, as it is without), so it comes
  // off and the stem starts bobbing from rest.
  const bobAsTheyArrive = (playing: Animation[]) => {
    const total = Number(playing[0]?.effect?.getComputedTiming().endTime ?? 0)
    stemEls.forEach(({ button, label, line }, i) => {
      setTimeout(() => {
        for (const a of playing) if (a.effect instanceof KeyframeEffect && [label, line].includes(a.effect.target as HTMLElement)) a.cancel()
        button.classList.add('bobbing')
      }, total - i * options.stagger)
    })
  }
  const stopBobbing = () => stemEls.forEach(({ button }) => button.classList.remove('bobbing'))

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
      // the circle as high as it can be (raised, at the top of its bob): its button is
      // sized to hold it there (CSS), so it's that box's top less its radius. The line
      // rises as it's hovered, so the spread must reach that high, not just where it is.
      const radius = parseFloat(getComputedStyle(line, '::before').width) / 2
      const circle = { x: l.left + l.width / 2, y: button.getBoundingClientRect().top + radius }
      const to = (q: { x: number; y: number }) => Math.hypot(q.x - p.x, q.y - p.y)
      const reach = Math.max(
        to({ x: circle.x, y: l.bottom }),
        to(circle),
        ...[t.left, t.right].flatMap((x) => [t.top, t.bottom].map((y) => to({ x, y }))),
      )
      const along = (d: number) => (reach > 0 ? (Math.min(d, reach) / reach) * spreadTime : 0)
      line.style.setProperty('--spread-at', `${l.bottom - p.y}px`)
      const timing = { duration: spreadTime, easing: 'linear', fill: 'both' } as const
      const anims = [
        line.animate([{ '--spread': '0px' }, { '--spread': `${reach}px` }], timing),
        line.animate([{ borderColor: 'var(--line-color)' }, { borderColor: color }], {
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
      for (const a of inking.anims) a.reverse()
    })
  }

  // the stack rides a zero-height holder at the top of the section: pinned to the window
  // while the stems move, sticky below the nav once open
  const stack = el('div', 'hang-stack')
  const holder = el('div', 'hang')
  holder.append(stack)
  chapter.insertBefore(holder, list)

  const projectEls = projects.map((project, i) => {
    const article = el('article', 'project')
    const hang = el('button', 'hang-stem', { type: 'button', title: project.name, 'aria-label': project.name })
    const stub = el('span', 'hang-line')
    hang.append(stub)
    hang.addEventListener('click', () => show(i))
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

  let state: 'hidden' | 'stems' | 'moving' | 'open' = 'hidden'
  let animations: Animation[] = []

  // Puts project i's top at the nav's bottom, instantly.
  const jumpTo = (i: number) => {
    const navBottom = nav.getBoundingClientRect().bottom
    scrollTo({ top: scrollY + projectEls[i].article.getBoundingClientRect().top - navBottom, behavior: 'instant' })
  }
  const fade = () => sleep(cssTime(chapter, '--view-fade'))

  const open = async (clicked: number) => {
    if (state !== 'stems') return
    state = 'moving'
    stopBobbing()
    chapter.classList.add('moving')
    for (const p of projectEls) p.hang.classList.toggle('selected', p === projectEls[clicked])
    animations = reel()
    await Promise.all(animations.map((a) => a.finished))
    // one frame: lay the projects out, jump to the clicked one, stack from pinned to sticky
    chapter.classList.add('expanded')
    jumpTo(clicked)
    chapter.classList.replace('moving', 'open')
    state = 'open'
    markViewed()
    chapter.classList.add('shown')
  }

  const show = async (i: number) => {
    if (state !== 'open') return
    chapter.classList.remove('shown')
    await fade()
    jumpTo(i)
    chapter.classList.add('shown')
  }

  const collapse = async () => {
    if (state !== 'open') return
    state = 'moving'
    chapter.classList.remove('shown')
    // the collapsing link scrolls to the section's top
    await Promise.all([scrolledTo(chapter, nav), fade()])
    // one frame: take the projects out, pin the stack, and set the reel at its end (built
    // fresh from here, so it matches what's on screen), then play it backward
    for (const a of animations) a.cancel()
    chapter.classList.remove('expanded', 'open')
    chapter.classList.add('moving')
    animations = reel()
    for (const a of animations) {
      a.finish()
      a.reverse()
    }
    bobAsTheyArrive(animations)
    // (a stem's own animations come off early as it starts bobbing, ending in a rejection)
    await Promise.all(animations.map((a) => a.finished.catch(() => {})))
    for (const a of animations) a.cancel()
    animations = []
    state = 'stems'
    chapter.classList.remove('moving')
  }
  for (const link of collapseLinks) link.addEventListener('click', collapse)

  // Builds and starts the opening's animations, all over the same total time.
  //
  // Each head eases along its whole route (EASE: gathering speed, then settling into its
  // place), taking as long as the route would at `retractSpeed`. A route is a polyline, so
  // its keyframes are sampled along the eased motion, plus a keyframe exactly at each
  // corner so corners stay sharp. What follows a head (the branch's end, its hanging stem)
  // is sampled from the same motion.
  //
  // `toStack` false ends every route at the through-line (heads vanish into it): played
  // backward, that's the stems first drawing in, out of the line.
  const reel = (toStack = true): Animation[] => {
    const speed = (options.retractSpeed * document.documentElement.clientWidth) / 1000 // px per ms
    const throughX = chapter.getBoundingClientRect().left
    const b = branch.getBoundingClientRect()
    const junctionY = b.top + b.height / 2

    const routes = stemEls.map(({ line }, i) => {
      const r = line.getBoundingClientRect()
      const slot = projectEls[i].hang.getBoundingClientRect()
      const down = r.height
      const across = r.left + r.width / 2 - throughX
      const rise = toStack ? junctionY - (slot.top + slot.height / 2) : 0 // negative: down the line
      const out = toStack ? slot.width : 0
      // distances along the route where each leg ends
      const atBase = down
      const atJunction = atBase + across
      const atSlot = atJunction + Math.abs(rise)
      const length = atSlot + out
      const start = i * options.stagger
      const duration = length / speed
      // when the head is `d` along the route
      const when = (d: number) => start + duration * inverse(EASE, d / length)
      // distances to key at: evenly in time along the eased motion, plus the corners
      const samples = [...Array(SAMPLES + 1).keys()]
        .map((k) => length * EASE(k / SAMPLES))
        .concat([atBase, atJunction, atSlot])
        .sort((m, n) => m - n)
      // the head's place at distance d: the line's height, and how far its top has moved
      const place = (d: number) => {
        if (d <= atBase) return { height: down - d, x: 0, y: 0 }
        if (d <= atJunction) return { height: 0, x: -(d - atBase), y: 0 }
        return { height: 0, x: -across, y: -Math.sign(rise) * (Math.min(d, atSlot) - atJunction) }
      }
      return { down, across, out, atBase, atJunction, atSlot, length, start, when, samples, place }
    })
    const total = Math.max(...routes.map((r) => r.when(r.length)))
    const at = (t: number) => t / total
    const timing = { duration: total, easing: 'linear', fill: 'both' } as const

    const animations = routes.flatMap((r, i) => {
      const { line, label } = stemEls[i]
      const { stub } = projectEls[i]
      const arrive = at(r.when(r.atSlot))
      const end = r.place(r.atSlot)
      const head = (d: number, opacity = 1) => {
        const p = r.place(d)
        return { height: `${p.height}px`, translate: `${p.x}px ${p.y}px`, opacity }
      }
      return [
        label.animate(
          [
            { opacity: 1, offset: 0 },
            { opacity: 1, offset: at(r.when(0)) },
            { opacity: 0, offset: at(r.when(r.atBase)) },
            { opacity: 0, offset: 1 },
          ],
          timing,
        ),
        // the head rides the line's top: down, left along the branch, up the through-line,
        // and gone as its hanging stem takes over
        line.animate(
          [
            { ...head(0), offset: 0 },
            ...r.samples.filter((d) => d <= r.atSlot).map((d) => ({ ...head(d), offset: at(r.when(d)) })),
            { height: '0px', translate: `${end.x}px ${end.y}px`, opacity: 0, offset: arrive },
            { height: '0px', translate: `${end.x}px ${end.y}px`, opacity: 0, offset: 1 },
          ],
          timing,
        ),
        // its hanging stem appears as the head arrives and grows out left behind it
        ...(toStack
          ? [
              stub.animate(
                [
                  { width: '0px', opacity: 0, offset: 0 },
                  { width: '0px', opacity: 0, offset: arrive },
                  ...r.samples
                    .filter((d) => d >= r.atSlot)
                    .map((d) => ({ width: `${d - r.atSlot}px`, opacity: 1, offset: at(r.when(d)) })),
                  { width: `${r.out}px`, opacity: 1, offset: 1 },
                ],
                timing,
              ),
            ]
          : []),
      ]
    })

    // the branch's end follows the last head (the rightmost stem, whose base is the branch's
    // end) in to the through-line
    const last = routes[routes.length - 1]
    const branchEnd = (d: number) => `${(last.across - (d - last.atBase)) / last.across} 1`
    animations.push(
      branch.animate(
        [
          { scale: '1 1', offset: 0 },
          ...last.samples
            .filter((d) => d >= last.atBase && d <= last.atJunction)
            .map((d) => ({ scale: branchEnd(d), offset: at(last.when(d)) })),
          { scale: '0 1', offset: 1 },
        ],
        timing,
      ),
    )
    return animations
  }

  // Drawing in: hidden until the through-line reaches the branch, then the stems grow out
  // of it (the stems going into the line, played backward).
  chapter.classList.add('undrawn')
  whenDrawnTo(branch, async () => {
    state = 'moving'
    // one frame: show the stems, and set them fully in the line, then play it backward
    chapter.classList.replace('undrawn', 'moving')
    animations = reel(false)
    for (const a of animations) {
      a.finish()
      a.reverse()
    }
    bobAsTheyArrive(animations)
    // (a stem's own animations come off early as it starts bobbing, ending in a rejection)
    await Promise.all(animations.map((a) => a.finished.catch(() => {})))
    for (const a of animations) a.cancel()
    animations = []
    state = 'stems'
    chapter.classList.remove('moving')
  })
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

// keyframes per head route, spread evenly in time
const SAMPLES = 40

// ease-in-out (cubic): how far along (0..1) at time t (0..1)
const EASE = (t: number): number => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2)

// the time (0..1) at which an increasing ease reaches progress p, by bisection
const inverse = (ease: (t: number) => number, p: number): number => {
  let lo = 0
  let hi = 1
  for (let k = 0; k < 40; k++) {
    const mid = (lo + hi) / 2
    if (ease(mid) < p) lo = mid
    else hi = mid
  }
  return (lo + hi) / 2
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
