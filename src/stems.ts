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
  // (how many, for CSS: a stem's share of the branch)
  chapter.style.setProperty('--stem-count', String(projects.length))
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
  // project (slideTo, below). (Snapping is off while dragging, or the strip would jump
  // between projects.)
  const bar = stems.querySelector<HTMLElement>('.view-bar')!
  let dragged = 0 // where the strip was grabbed, plus how far it's been dragged since
  dragToFling(bar, {
    grab: () => {
      stopSliding()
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
      slideTo(shown())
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

  // Sliding the strip to a project: pulled there as by a spring, critically damped (it moves
  // off quickly and settles in softly, never overshooting), settling within --slide-time.
  // Sent on to another on the way (a step pressed again), only where it's pulled to
  // changes: it carries on from where it is at the speed it's going, as one slide. Where
  // it's heading is remembered till it gets there, so a step pressed on the way goes on
  // from there, not from the one still showing. (Snapping is off while it slides, or every
  // frame's position would be snapped; it lands on a project, where snapping would put it.)
  let heading: number | undefined
  let slide: { at: number; speed: number; to: number; last: number } | undefined
  let frame: number | undefined
  const slideTo = (i: number) => {
    if (!projectEls[i]) return
    heading = i
    slide ??= { at: list.scrollLeft, speed: 0, to: 0, last: performance.now() }
    slide.to = projectEls[i].offsetLeft
    list.style.scrollSnapType = 'none'
    frame ??= requestAnimationFrame(sliding)
  }
  const sliding = (now: number) => {
    const s = slide!
    const pull = SPRING_SETTLES / cssTime(chapter, '--slide-time')
    ;[s.at, s.speed] = springStep(s.at - s.to, s.speed, pull, now - s.last)
    s.at += s.to
    s.last = now
    // (there, near enough: within half a pixel, and all but still)
    const done = Math.abs(s.at - s.to) < 0.5 && Math.abs(s.speed) < 0.01
    list.scrollLeft = done ? s.to : s.at
    if (done) stopSliding()
    else frame = requestAnimationFrame(sliding)
  }
  const stopSliding = () => {
    if (frame !== undefined) cancelAnimationFrame(frame)
    frame = slide = heading = undefined
    list.style.scrollSnapType = ''
  }

  // The previous and next project's buttons: each steps the strip one project along. Like a
  // stem, each is in a color, whole, or not: in it while hovered, or when it has no project
  // to go to (at either end of the strip), and then the color is see-through. The color is
  // that of the project it goes to (its stem's place along the gradient); when that changes
  // (the strip moving on), the new color spreads over the old.
  const steps = (['previous', 'next'] as const).map((name, k) => {
    const button = chapter.querySelector<HTMLButtonElement>(`.project-step.${name}`)!
    const by = k === 0 ? -1 : 1
    button.addEventListener('click', () => slideTo((heading ?? shown()) + by))
    return { button, by, ink: stepInk(button, name) }
  })
  const stepsAt = (instant = false) => {
    for (const { button, by, ink } of steps) {
      const to = shown() + by
      button.disabled = !projectEls[to]
      button.style.setProperty('--along', `${to / Math.max(1, projects.length - 1)}`)
      ink.update(button.disabled ? 'transparent' : getComputedStyle(button).getPropertyValue('--along-color'), instant)
    }
  }
  list.addEventListener('scroll', () => stepsAt(), { passive: true })
  stepsAt(true)

  // A step button's lines (its chevron, and a square drawn around it) in three layers: white,
  // and twice in color (CSS: --under-color, --over-color). Its color spreads as a stem's does
  // (the same time and curve), from the pointer (or, untouched, its middle), as a circle
  // grown out to its farthest corner (a): inside it the colored lines show and the white
  // ones don't (so none shows at the colored lines' soft edges); out of the color, the
  // circle shrinks back. A new color comes in the same way over the old (under), inside a
  // second circle (b). It's colored while hovered, or when its color is see-through (it has
  // nowhere to go), whatever the pointer does.
  function stepInk(button: HTMLButtonElement, name: string) {
    const svg = button.querySelector('svg')!
    const chevron = svg.querySelector('path')!
    const spreadTime = Math.max(0, hoverDraw.total - hoverDraw.trace - hoverDraw.fill)
    const make = <K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string> = {}) => {
      const e = document.createElementNS('http://www.w3.org/2000/svg', tag)
      for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v)
      return e
    }
    const size = svg.viewBox.baseVal
    const lines = (className: string) => {
      const g = make('g', { class: `lines ${className}`.trim() })
      g.append(make('rect', { width: String(size.width), height: String(size.height) }), chevron.cloneNode())
      return g
    }
    // a circle twice over: clipping to its inside, and masking its inside out
    const pad = { x: String(-size.width / 2), y: String(-size.height / 2), width: String(size.width * 2), height: String(size.height * 2) }
    const circle = (id: string) => {
      const inside = make('circle', { r: '0' })
      const clip = make('clipPath', { id: `${name}-${id}-in` })
      clip.append(inside)
      const outside = make('circle', { r: '0', fill: 'black' })
      const mask = make('mask', { id: `${name}-${id}-out`, maskUnits: 'userSpaceOnUse', ...pad })
      mask.append(make('rect', { ...pad, fill: 'white' }), outside)
      svg.append(clip, mask)
      return { circles: [inside, outside], in: `url(#${name}-${id}-in)`, out: `url(#${name}-${id}-out)`, running: [] as Animation[] }
    }
    type Circle = ReturnType<typeof circle>
    const a = circle('a')
    const b = circle('b')
    const white = lines('')
    white.setAttribute('mask', a.out)
    const under = lines('under')
    under.setAttribute('mask', b.out)
    const over = lines('over')
    over.setAttribute('clip-path', b.in)
    const insideA = (g: SVGElement) => {
      const holder = make('g', { 'clip-path': a.in })
      holder.append(g)
      return holder
    }
    chevron.remove()
    svg.append(white, insideA(under), insideA(over))

    type Point = { x: number; y: number }
    // where the pointer is (in the drawing's units), while it's over the button
    let pointer: Point | undefined
    const units = () => size.width / Math.max(1, svg.getBoundingClientRect().width)
    const at = (e: PointerEvent): Point => {
      const box = svg.getBoundingClientRect()
      return { x: (e.clientX - box.left) * units(), y: (e.clientY - box.top) * units() }
    }
    const middle = (): Point => ({ x: size.width / 2, y: size.height / 2 })
    // (out to its corners' outer edges, the lines being stroked about the square's edges, and
    // a pixel past them for their soft edge)
    const reach = (from: Point) => {
      const out = (parseFloat(getComputedStyle(white.firstElementChild!).strokeWidth) / 2 + 1) * units()
      const corners = [-out, size.width + out].flatMap((x) => [-out, size.height + out].map((y) => ({ x, y })))
      return Math.max(...corners.map((c) => Math.hypot(c.x - from.x, c.y - from.y)))
    }
    const radius = (c: Circle) => parseFloat(getComputedStyle(c.circles[0]).r) || 0
    const target = (c: Circle) => Number(c.circles[0].getAttribute('r'))
    const centre = (c: Circle): Point => ({ x: Number(c.circles[0].getAttribute('cx')), y: Number(c.circles[0].getAttribute('cy')) })
    const place = (c: Circle, from: Point) => {
      for (const e of c.circles) {
        e.setAttribute('cx', String(from.x))
        e.setAttribute('cy', String(from.y))
      }
    }
    // grow or shrink a circle to `to` (at once, or at the color's pace across `full`)
    const run = (c: Circle, to: number, full: number, instant = false) => {
      const now = radius(c)
      for (const r of c.running) r.cancel()
      const duration = instant || full <= 0 ? 0 : (Math.abs(to - now) / full) * spreadTime
      c.running = c.circles.map((e) => {
        e.setAttribute('r', String(to))
        return e.animate([{ r: `${now}px` }, { r: `${to}px` }], { duration, easing: spreadEasing })
      })
    }

    let color = '' // its color: the project it goes to's, or see-through
    let shown = '' // the color its colored layers show on top (what's showing, if any)
    let hovered = false
    const wanted = () => hovered || color === 'transparent'
    // its colored layers all in `c`, at once
    const paint = (c: string) => {
      button.style.setProperty('--under-color', c)
      button.style.setProperty('--over-color', c)
      place(b, middle())
      run(b, reach(middle()), 1, true)
      shown = c
    }
    // `c` spreading over what's there, from `from`
    const spreadOver = (c: string, from: Point) => {
      button.style.setProperty('--under-color', shown)
      button.style.setProperty('--over-color', c)
      place(b, from)
      run(b, 0, 1, true)
      run(b, reach(from), reach(from))
      shown = c
    }
    // Into its color or out of it, as it should be now. Coming into it fresh, it starts at
    // the pointer (or its middle), in its color; already part way (or all the way) in, a new
    // color spreads over the old there. Going out of it, the colors stay as they are as
    // they draw back (so a color it's not taking never shows).
    const colored = () => {
      if (wanted()) {
        if (radius(a) === 0) {
          paint(color)
          place(a, pointer ?? middle())
        } else if (shown !== color) spreadOver(color, pointer ?? middle())
        const full = reach(centre(a))
        if (target(a) !== full) run(a, full, full)
      } else if (target(a) > 0) run(a, 0, reach(centre(a)))
    }
    const update = (next: string, instant: boolean) => {
      if (next === color) return
      color = next
      // (a disabled button may not hear the pointer leave: ask)
      hovered = button.matches(':hover')
      if (!hovered) pointer = undefined
      if (!instant) return colored()
      paint(color)
      place(a, middle())
      run(a, wanted() ? reach(middle()) : 0, 1, true)
    }
    button.addEventListener('pointerenter', (e) => {
      pointer = at(e)
      hovered = true
      colored()
    })
    button.addEventListener('pointermove', (e) => (pointer = at(e)))
    button.addEventListener('pointerleave', () => {
      pointer = undefined
      hovered = false
      colored()
    })
    return { update }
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
    } else if (shown() !== i) slideTo(i)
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

// A critically damped spring, `off` from where it's pulled to and moving at `speed` (per
// ms), `dt` ms on: how far off it is then, and its speed (exactly, however long the frame).
// `pull` is its stiffness (per ms); SPRING_SETTLES of it settle the spring (within 1% of
// where it set off from: (1 + x)e^-x = 0.01).
const SPRING_SETTLES = 6.64
const springStep = (off: number, speed: number, pull: number, dt: number): [number, number] => {
  const fade = Math.exp(-pull * dt)
  const drift = speed + pull * off
  return [(off + drift * dt) * fade, (speed - drift * pull * dt) * fade]
}

// A CSS time custom property (e.g. "300ms" or "0.3s") in milliseconds.
const cssTime = (e: Element, name: string): number => {
  const value = getComputedStyle(e).getPropertyValue(name).trim()
  return value.endsWith('ms') ? parseFloat(value) : parseFloat(value) * 1000
}
