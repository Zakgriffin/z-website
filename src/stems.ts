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
import { dragToFling } from './fling.ts'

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

  // Dragging the bar scrolls the strip with it, the bar staying under the pointer (the bar
  // is to the branch as the view is to the strip); let go, the strip settles on the nearest
  // project. (Snapping is off while dragging, or the strip would jump between projects.)
  const bar = stems.querySelector<HTMLElement>('.view-bar')!
  const snap = () => (list.style.scrollSnapType = '')
  let dragged = 0 // where the strip was grabbed, plus how far it's been dragged since
  dragToFling(bar, {
    grab: () => {
      // (a settle still waiting to snap again mustn't, mid-drag)
      list.removeEventListener('scrollend', snap)
      list.style.scrollSnapType = 'none'
      bar.classList.add('dragging')
      dragged = list.scrollLeft
    },
    move: (dx) => {
      dragged += (dx * list.scrollWidth) / branch.clientWidth
      list.scrollLeft = dragged
    },
    release: () => {
      bar.classList.remove('dragging')
      // (snapping back on once it's there: on before, it cuts the smooth scroll short; and
      // there already, as when dragged past an end, there's no scroll to wait for)
      const left = projectEls[shown()].offsetLeft
      if (Math.abs(list.scrollLeft - left) < 1) return void snap()
      list.addEventListener('scrollend', snap, { once: true })
      list.scrollTo({ left, behavior: 'smooth' })
    },
  })

  // The bar is the shown stem's color carried on along the branch: opening, it grows out
  // from the stem's foot (its middle) both ways once the stem's color has spread down to
  // the branch, at the color's pace and curve; closing, it draws back in before the stem's
  // color drains (CSS: --bar-spread, how far either side of its middle it reaches).
  let closing: number | undefined
  let barRun: Animation | undefined
  const barHalf = () => (list.clientWidth / Math.max(1, list.scrollWidth)) * branch.clientWidth / 2
  const runBar = (to: number, duration: number, easing: string, delay = 0) => {
    const now = parseFloat(getComputedStyle(bar).getPropertyValue('--bar-spread'))
    barRun?.cancel()
    bar.style.setProperty('--bar-spread', `${to}px`)
    barRun = bar.animate([{ '--bar-spread': `${now}px` }, { '--bar-spread': `${to}px` }], {
      duration,
      delay,
      easing,
      fill: 'backwards',
    })
  }
  // (growing, it sets off at the speed the stem's color reaches the branch at, and eases
  // out: no longer than the color's whole spread)
  const growBar = (stem: (typeof stemEls)[number]) => {
    const half = barHalf()
    const { in: wait, speed } = stem.foot()
    const longest = stem.timeFor(Infinity)
    runBar(half, speed > 0 ? Math.min(longest, (spreadCurve.rate(0) * half) / speed) : longest, spreadEasing, wait)
  }
  // (drawing back in, it eases in, ending at the speed the stem's color then starts to drain
  // at; returns how long it takes)
  const shrinkBar = (stem: (typeof stemEls)[number] | undefined) => {
    const now = parseFloat(getComputedStyle(bar).getPropertyValue('--bar-spread'))
    const duration = stem ? stem.timeFor(now) : 0
    runBar(0, duration, spreadEasingIn)
    return duration
  }

  // the previous and next project's buttons: step the strip one project along (dimmed, at
  // either end, the one that can't)
  const steps = [
    { button: chapter.querySelector<HTMLButtonElement>('.project-step.previous')!, by: -1 },
    { button: chapter.querySelector<HTMLButtonElement>('.project-step.next')!, by: 1 },
  ]
  for (const { button, by } of steps) {
    button.addEventListener('click', () => {
      const to = projectEls[shown() + by]
      if (to) list.scrollTo({ left: to.offsetLeft, behavior: 'smooth' })
    })
    inkOnHover(button)
  }
  // each in the color of the project it goes to (its stem's place along the gradient)
  const stepsAt = () => {
    for (const { button, by } of steps) {
      const to = shown() + by
      button.disabled = !projectEls[to]
      button.style.setProperty('--along', `${to / Math.max(1, projects.length - 1)}`)
    }
  }
  list.addEventListener('scroll', stepsAt, { passive: true })
  stepsAt()

  // Hovering a step button spreads its color over it from the pointer, as over a stem (the
  // same time and curve): a circle grown from there to its farthest corner shows the
  // colored copy of its lines (CSS), and the same circle cuts it out of the white ones (so
  // no white shows at the colored lines' soft edges); leaving shrinks it back the same way.
  function inkOnHover(button: HTMLElement) {
    const svg = button.querySelector('svg')!
    const circles = Array.from(svg.querySelectorAll('circle'))
    const circle = circles[0]
    const spreadTime = Math.max(0, hoverDraw.total - hoverDraw.trace - hoverDraw.fill)
    let growing: Animation[] = []
    let reach = 1 // the circle's radius covering it all, in the drawing's units
    const run = (to: number) => {
      const now = parseFloat(getComputedStyle(circle).r) || 0
      for (const a of growing) a.cancel()
      const duration = (Math.abs(to - now) / reach) * spreadTime
      growing = circles.map((c) => {
        c.setAttribute('r', String(to))
        return c.animate([{ r: `${now}px` }, { r: `${to}px` }], { duration, easing: spreadEasing })
      })
    }
    button.addEventListener('pointerenter', (e) => {
      const box = svg.getBoundingClientRect()
      const units = svg.viewBox.baseVal.width / box.width
      const at = { x: (e.clientX - box.left) * units, y: (e.clientY - box.top) * units }
      // (to its corners' outer edges, the lines being stroked about the square's edges, and a
      // pixel past them for their soft edge)
      const size = svg.viewBox.baseVal
      const out = (parseFloat(getComputedStyle(svg.querySelector('svg > g > rect')!).strokeWidth) / 2 + 1) * units
      const corners = [-out, size.width + out].flatMap((x) => [-out, size.height + out].map((y) => ({ x, y })))
      reach = Math.max(...corners.map((c) => Math.hypot(c.x - at.x, c.y - at.y)))
      // a fresh spread starts at the pointer; one still draining turns around where it is
      if (!(parseFloat(getComputedStyle(circle).r) > 0)) {
        for (const c of circles) {
          c.setAttribute('cx', String(at.x))
          c.setAttribute('cy', String(at.y))
        }
      }
      run(reach)
    })
    button.addEventListener('pointerleave', () => run(0))
  }

  // a stem clicked: open at its project; open, show its project, or close if it's shown
  const pick = (i: number) => {
    if (!open) {
      open = true
      clearTimeout(closing)
      select(i)
      chapter.classList.add('down', 'open')
      list.scrollTo({ left: projectEls[i].offsetLeft, behavior: 'instant' })
      growBar(stemEls[i])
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
    chapter.classList.remove('down', 'open', 'settled')
    // the bar draws back into the shown stem's foot first, then the stem's color drains
    closing = setTimeout(() => select(-1), shrinkBar(stemEls[shown()]))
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
    // the band's run now: from and to what spread, over how long, from when; and how far
    // it reaches (for its pace)
    let run = { from: 0, to: 0, duration: 0, start: 0 }
    let reach = 1
    const set = (change: Partial<typeof state>) => {
      const was = state.hovered || state.selected
      Object.assign(state, change)
      const want = state.hovered || state.selected
      if (want === was) return
      const b = button.getBoundingClientRect()
      const now = parseFloat(getComputedStyle(button).getPropertyValue('--spread'))
      if (want && now === 0) button.style.setProperty('--spread-at', `${from ?? b.bottom - line.getBoundingClientRect().top}px`)
      const at = parseFloat(getComputedStyle(button).getPropertyValue('--spread-at'))
      reach = Math.max(at, b.height - at)
      const to = want ? reach : 0
      spreading?.cancel()
      button.style.setProperty('--spread', `${to}px`)
      const duration = reach > 0 ? (Math.abs(to - now) / reach) * spreadTime : 0
      spreading = button.animate([{ '--spread': `${now}px` }, { '--spread': `${to}px` }], { duration, easing: spreadEasing })
      run = { from: now, to, duration, start: performance.now() }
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
    // when the band, spreading, gets down to the branch (ms from now; 0 if it's there) and
    // how fast it's going then (px/ms)
    const foot = () => {
      const at = parseFloat(getComputedStyle(button).getPropertyValue('--spread-at'))
      const elapsed = performance.now() - run.start
      const speedAt = (t: number) =>
        run.duration > 0 && t < run.duration ? ((run.to - run.from) / run.duration) * spreadCurve.rate(t / run.duration) : 0
      if (run.to < at || run.from >= at) return { in: 0, speed: Math.max(0, speedAt(elapsed)) }
      const when = spreadCurve.when((at - run.from) / (run.to - run.from)) * run.duration
      return { in: Math.max(0, when - elapsed), speed: speedAt(when) }
    }
    // how long the band would take to spread `distance` px, at its pace
    const timeFor = (distance: number) => (Math.min(distance, reach) / reach) * spreadTime
    return { button, set, foot, timeFor }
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
// (and how fast it's going, per its whole run, at a time: the bar picks up from that)
const spreadCurve = {
  at: (t: number) => 1 - (1 - t) ** 2,
  when: (reached: number) => 1 - Math.sqrt(1 - reached),
  rate: (t: number) => 2 * (1 - t),
}
const sampled = (f: (t: number) => number) => `linear(${Array.from({ length: 21 }, (_, k) => f(k / 20)).join(', ')})`
const spreadEasing = sampled(spreadCurve.at)
// the same played backward: for a spread drawing back in, quick at the end as the color's at the start
const spreadEasingIn = sampled((t) => 1 - spreadCurve.at(1 - t))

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
