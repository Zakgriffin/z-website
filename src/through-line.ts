// The through-line: one path from the cube's bottom corner down the page. It runs down the
// center to the first chapter, jogs left to the chapter's left edge, and from there runs
// down the chapters' left edges (stepping across at a chapter's top if one sits elsewhere).
// It ends at the bottom of the last chapter.
//
// The nav bar covers the line as it scrolls up. Where the line meets the nav's bottom
// edge, the connector turns along that edge to the active nav item and rises to just
// under its text. Folded into its menu button (narrow layout), it turns to the button in
// a chapter, and on the first screen to nothing: where the line runs on that screen,
// straight up under the nav, as it runs into the Home item (straight above it) where the
// items show.
// As that menu opens (`menuOpened`), its rules moving down and then stretching left (CSS),
// the connector follows in two steps of the same times and curve: it draws back along
// itself as one line, its tick sinking back to the edge and then its run along the edge
// to where the rules' left ends will be (the first rule lies along that edge, so the run
// and it meet as one line); then it runs down
// from there, past the rules' left ends as they stretch to it, to the last one. Closing,
// the same backward. Where it isn't turned to the button (the first screen), that line
// beside the rules still draws down in the second step, on its own. The active item is the current chapter's (`current`: the one whose
// name in the gutter has stuck, chapter-labels.ts), or, in none, the first screen's (the
// first item); it gets the class "active".
// When what it turns to changes, the turn glides there over --line-glide, the tick rising or
// sinking to its new height on the way (from nothing, out of the line's own corner).
//
// Clicking a nav item sends a pulse (a short colored stretch of the line) along the line
// while the page scrolls there. Its front end goes as the line's drawn end does: toward
// where the line crosses the reveal height, easing after it (--reveal-follow), and never
// past what's drawn, so drawing fresh it rides the drawn end itself; going back up, the
// same. Its color is the nav items' at its place along the page: each item's own at its
// chapter's top, blended in between. It fades out once the scroll ends and it has caught up.
//
// The line waits for `begin` (the cube's bottom corner branching), then draws down from the
// cube at the pace it gives as far as the first screen shows it (to the bottom of the window
// with the page at its top); it draws itself in from there as the page is scrolled: it's drawn as far as where it crosses
// a height in the window (--reveal-at: 0 the top, 1 the bottom), easing after that point
// (--reveal-follow) so it visibly draws rather than jumping, and never undraws.
// Shown (`shown`) away from the page's top (a reload partway down, or a link to a chapter),
// it doesn't wait or draw down from the cube: it's drawn at once as far as the window
// shows, as if the page had been scrolled there, and the parts waiting for it come in as
// they would have. Other parts
// of the track can wait for the drawn line to reach them (`whenDrawnTo`); the connector only
// shows where the line is drawn up to the nav.
//
// The connector can branch (`branchTo`, its own path): from the foot of its tick, along the
// nav's bottom edge to above an element's middle, then down to its top (an opened-out
// project's close button). It draws out from the tick, and back into it when let go (CSS:
// .shown). Its corner down to the element stays at the nav's edge, never above it.
type Point = { x: number; y: number }

export interface ThroughLineParts {
  page: HTMLElement // positioned container the line is drawn in
  line: SVGPathElement // inside an svg covering `page`
  pulse: SVGGElement // paths drawn over `line`, in the same svg; each gets the line's shape
  connector: SVGPathElement // inside an svg in the nav, over its parts, reaching down the window
  branch: SVGPathElement // in the same svg: the connector's branch (`branchTo`)
  cube: SVGSVGElement // the line starts at its bottom-center corner
  begin: Promise<number> // when it starts drawing, and how fast at first (px a ms)
  shown: Promise<void> // when the page first shows (where the browser has put it)
  nav: HTMLElement
  chapters: HTMLElement[]
  current: () => HTMLElement | undefined // the chapter the page is in, if any
}

export interface ThroughLine {
  // calls `then` once, when the drawn line reaches the height of `el`'s middle
  whenDrawnTo: (el: Element, then: () => void) => void
  // draws the line on (as scrolling does) at least as far as `el`'s bottom
  drawTo: (el: Element) => void
  // the nav's menu (narrow layout) has started opening, or closing
  menuOpened: (open: boolean) => void
  // branches the connector to `el`'s top (drawing out), or, given nothing, draws it back
  branchTo: (el: Element | undefined) => void
}

export function throughLine(parts: ThroughLineParts): ThroughLine {
  const { page, line, pulse, connector, branch, cube, begin, shown: pageShown, nav, chapters, current } = parts
  const links = Array.from(nav.querySelectorAll<HTMLAnchorElement>('a[href^="#"]'))
  const menu = nav.querySelector<HTMLElement>('.nav-menu')
  let points: Point[] = []
  // what the connector last turned to (and where its tick's top was), and the glide under
  // way from an earlier one, if any
  type Aim = { x: number; top: number }
  let shown: { marker: HTMLElement | undefined; at: Aim } | undefined
  let glide: { from: Aim; start: number; duration: number } | undefined
  let frameQueued = false

  // Page coordinates: relative to `page`, so they hold while scrolling.
  const layout = () => {
    const origin = page.getBoundingClientRect()
    const local = (x: number, y: number): Point => ({ x: x - origin.left, y: y - origin.top })
    const c = cube.getBoundingClientRect()
    const start = local(c.left + c.width / 2, c.bottom)

    // (drawn all the way, it stays drawn all the way however the page reshapes: content
    // added at the end mustn't leave the line short of it)
    const wasWhole = points.length > 1 && reached > 0 && reached >= line.getTotalLength() - 1 / devicePixelRatio
    points = [start]
    for (const chapter of chapters) {
      const r = chapter.getBoundingClientRect()
      const top = local(r.left, r.top)
      const here = points[points.length - 1]
      // down to the chapter's top, then across to its left edge (pathData drops repeats)
      points.push({ x: here.x, y: top.y }, top, local(r.left, r.bottom))
    }
    line.setAttribute('d', pathData(points))
    for (const path of pulse.querySelectorAll('path')) path.setAttribute('d', pathData(points))
    // drawn all the way, or at least as far as the first screen shows (down to the bottom
    // of the window when the page is at its top), from the start
    firstScreen = lengthAtY(points, innerHeight - (origin.top + scrollY))
    const least = wasWhole ? line.getTotalLength() : firstScreen
    if (!intro && drawn < least) {
      reached = Math.max(reached, least)
      drawn = least
      line.style.strokeDasharray = `${drawn} ${totalLength(points)}`
    }
    reveal()
    connect()
  }

  // Drawing in: `drawn` (how much of the line shows) eases after `reached` (the furthest
  // the reveal height has been along the line).
  let drawn = 0
  let reached = 0
  let firstScreen = 0
  // (before `begin`, waiting: nothing drawn; then drawing down at its pace to where it's
  // reached, from `start`; after, drawing as the page scrolls. The intro is the first
  // screen's: scrolled past that before it's done, or begun, it's dropped, and the line
  // follows the scroll from wherever it's got to, as after.)
  let intro: 'waiting' | { start: number; pace: number } | undefined = 'waiting'
  pageShown.then(() => {
    if (scrollY <= 0 || intro !== 'waiting') return
    intro = undefined
    reached = Math.max(crossing(), lengthAtY(points, innerHeight - page.getBoundingClientRect().top))
    drawn = reached
    line.style.strokeDasharray = `${drawn} ${totalLength(points)}`
    callReached()
    connect()
  })
  begin.then((pace) => {
    if (intro !== 'waiting') return
    intro = { start: performance.now(), pace }
    reached = Math.max(reached, firstScreen)
    reveal()
  })
  let lastFrame: number | undefined
  const waiting: { el: Element; then: () => void }[] = []

  const callReached = () => {
    if (points.length < 2) return // not laid out yet
    const origin = page.getBoundingClientRect()
    for (let i = waiting.length - 1; i >= 0; i--) {
      const r = waiting[i].el.getBoundingClientRect()
      // (to within a device pixel, so rounding can't keep it waiting forever)
      if (lengthAtY(points, r.top + r.height / 2 - origin.top) <= drawn + 1 / devicePixelRatio)
        waiting.splice(i, 1)[0].then()
    }
  }

  // Distance along the line to where it crosses the reveal height in the window. The page
  // ends so that, at the very bottom, that height is the line's end; but scroll positions
  // and zoom round, and it can fall a hair short. So at the bottom it's the end outright.
  const crossing = () => {
    const slack = 1 / devicePixelRatio
    if (scrollY + innerHeight >= document.documentElement.scrollHeight - slack) return line.getTotalLength()
    const at = parseFloat(getComputedStyle(line).getPropertyValue('--reveal-at'))
    return lengthAtY(points, innerHeight * at - page.getBoundingClientRect().top)
  }

  // Where the line goes under the nav: its stroke's top touching the nav's bottom edge
  // (half its width below it), in the window. Past the intro, the line is always drawn at
  // least that far (what's under the nav doesn't show), so scrolling faster than the drawn
  // end follows never leaves the connector with no line to turn from: it stays, and turns
  // (gliding) as the active item changes, the line below the nav drawing in as ever.
  const navEdge = () => nav.getBoundingClientRect().bottom + parseFloat(getComputedStyle(connector).strokeWidth) / 2
  const underNav = () => lengthAtY(points, navEdge() - page.getBoundingClientRect().top)

  const reveal = () => {
    const at = crossing()
    if (intro !== undefined && at > firstScreen) intro = undefined
    if (intro === 'waiting') return
    reached = Math.max(reached, at)
    if (intro === undefined && drawn < underNav()) {
      drawn = underNav()
      line.style.strokeDasharray = `${drawn} ${totalLength(points)}`
      callReached()
    }
    if (lastFrame === undefined && drawn < reached) {
      lastFrame = performance.now()
      requestAnimationFrame(draw)
    }
  }

  const draw = (now: number) => {
    const follow = cssTime(line, '--reveal-follow')
    // (a frame's timestamp can be a touch earlier than when the loop was started)
    if (typeof intro === 'object') drawn = Math.min(reached, Math.max(0, now - intro.start) * intro.pace)
    else
      drawn = Math.max(underNav(), drawn + (reached - drawn) * (1 - Math.exp(-Math.max(0, now - lastFrame!) / follow)))
    if (reached - drawn < 1 / devicePixelRatio) {
      drawn = reached
      intro = undefined
    }
    lastFrame = now
    line.style.strokeDasharray = `${drawn} ${totalLength(points)}`
    callReached()
    connect()
    if (drawn < reached) requestAnimationFrame(draw)
    else lastFrame = undefined
  }

  // what the branch goes to (kept while it draws back), and whether it's still wanted
  let branchTo: Element | undefined
  let branchWanted = false


  const connect = () => {
    // (worked out in the window's coordinates; drawn in its svg's, which sits in the nav)
    const svgAt = connector.ownerSVGElement!.getBoundingClientRect()
    const local = (points: Point[]) => pathData(points.map((p) => ({ x: p.x - svgAt.left, y: p.y - svgAt.top })))
    const origin = page.getBoundingClientRect()
    const navBottom = nav.getBoundingClientRect().bottom
    // The line meets the nav where it goes under it (navEdge). From there up the connector
    // draws it (the run along the edge there), so the nav never covers part of the line's
    // width, and the run takes over exactly where the line lies.
    const lineWidth = parseFloat(getComputedStyle(connector).strokeWidth)
    const edge = navEdge()
    const crossX = xAt(points, edge - origin.top)
    const chapter = current()
    const active = chapter ? links.find((l) => l.hash === `#${chapter.id}`) : links[0]
    for (const link of links) link.classList.toggle('active', link === active)
    const drawnToNav = lengthAtY(points, edge - origin.top) <= drawn
    // The menu open (narrow layout), the line beside its rules: from the nav's bottom edge
    // (where the first rule lies) down past the rules' left ends to the last one's,
    // drawing down as they stretch (the menu's second step). Turned to the menu button, the
    // connector itself becomes it (below); turned elsewhere or to nothing (the first
    // screen), it's drawn on its own.
    const folded = menu?.checkVisibility() ?? false
    const rulesLeft = () =>
      menu!.getBoundingClientRect().right - parseFloat(getComputedStyle(nav).getPropertyValue('--menu-width'))
    // (the last rule is level with the last item's middle)
    const lastRule = () => {
      const last = links[links.length - 1].getBoundingClientRect()
      return last.top + last.height / 2
    }
    const beside = () => {
      if (!folded || menuAt <= 1) return ''
      const left = rulesLeft()
      return local([
        { x: left, y: edge },
        { x: left, y: edge + (lastRule() - edge) * easeInOut(menuAt - 1) },
      ])
    }
    if (crossX === undefined || !active || !drawnToNav) {
      connector.setAttribute('d', beside())
      branch.setAttribute('d', '')
      branch.classList.remove('shown')
      shown = glide = undefined
      return
    }
    const x = crossX + origin.left
    // the tick rises this share of the way from the nav's bottom edge to the item's text
    const tickReach = parseFloat(getComputedStyle(connector).getPropertyValue('--tick-reach'))

    // What it turns to: what the nav shows for where the page is. The active item, where
    // the nav shows its items; folded into its menu button (narrow layout), the button for a
    // chapter, and nothing on the first screen: there it turns to where the line runs on
    // that screen (its start, under the cube), straight up under the nav, as it runs into
    // the Home item (straight above it) where the items show. So, as there, once the line's
    // jog has passed under the nav, the run along the edge is the jog itself, until it
    // glides on to a chapter's.
    const marker = folded ? (chapter ? menu! : undefined) : active
    const aim: Aim = marker
      ? { x: tickX(marker), top: navBottom - (navBottom - marker.getBoundingClientRect().bottom) * tickReach }
      : { x: points[0].x + origin.left, top: edge }

    // a new one: the turn glides there from the last, its tick rising or sinking on the way
    const now = performance.now()
    if (shown && shown.marker !== marker) {
      glide = { from: shown.at, start: now, duration: cssTime(connector, '--line-glide') }
    }
    let at = aim
    if (glide) {
      const t = (now - glide.start) / glide.duration
      if (t >= 1) glide = undefined
      else {
        const k = easeInOut(t)
        at = { x: glide.from.x + (aim.x - glide.from.x) * k, top: glide.from.top + (aim.top - glide.from.top) * k }
        if (!frameQueued) {
          frameQueued = true
          requestAnimationFrame(() => {
            frameQueued = false
            connect()
          })
        }
      }
    }
    shown = { marker, at }
    const targetX = at.x
    const tickTop = at.top

    // where the run along the edge turns, and where the line from there ends: the tick, or,
    // the menu opening, the line drawn back along itself (the tick, then the run), then on
    // down beside it
    let turnX = targetX
    let endY = tickTop
    const intoMenu = marker !== undefined && marker === menu
    if (intoMenu && menuAt > 0) {
      const tick = edge - tickTop
      const back = easeInOut(Math.min(1, menuAt)) * (tick + targetX - rulesLeft())
      turnX = targetX - Math.max(0, back - tick)
      endY = menuAt < 1 ? tickTop + Math.min(tick, back) : edge + (lastRule() - edge) * easeInOut(menuAt - 1)
    }
    // the branch, from the tick's foot along the edge and down to its element's top
    const to = branchTo?.getBoundingClientRect()
    branch.setAttribute(
      'd',
      to
        ? local([
            { x: turnX, y: edge },
            { x: to.left + to.width / 2, y: edge },
            { x: to.left + to.width / 2, y: Math.max(edge, to.top) },
          ])
        : '',
    )
    branch.classList.toggle('shown', branchWanted)
    connector.setAttribute(
      'd',
      local([
        // (from a line width below, so its corner joins the line it continues)
        { x, y: edge + lineWidth },
        { x, y: edge },
        { x: turnX, y: edge },
        { x: turnX, y: endY },
      ]) +
        (intoMenu ? '' : ` ${beside()}`),
    )
  }

  // The menu's opening: 0 closed, 1 once its rules are down, 2 once they've stretched; it
  // moves toward `menuTo` one step per --menu-time (each step eased, above).
  let menuAt = 0
  let menuTo = 0
  let menuLast: number | undefined
  const menuFrame = (now: number) => {
    const step = Math.max(0, now - menuLast!) / cssTime(nav, '--menu-time')
    menuLast = now
    menuAt = menuTo > menuAt ? Math.min(menuTo, menuAt + step) : Math.max(menuTo, menuAt - step)
    connect()
    if (menuAt !== menuTo) requestAnimationFrame(menuFrame)
    else menuLast = undefined
  }

  // The pulse's color at a distance along the line: where that is down the page, between
  // the nav items' chapters' tops, each item's place along the name's gradient (--along)
  // (one per chapter: the first link to it)
  const sections = links
    .filter((l, k) => links.findIndex((m) => m.hash === l.hash) === k)
    .map((l) => ({ el: document.getElementById(l.hash.slice(1)), along: parseFloat(l.style.getPropertyValue('--along')) || 0 }))
  const alongAt = (distance: number) => {
    const y = line.getPointAtLength(Math.max(0, distance)).y + page.getBoundingClientRect().top
    const tops = sections.flatMap((s) => (s.el ? [{ y: s.el.getBoundingClientRect().top, along: s.along }] : []))
    const next = tops.findIndex((t) => t.y > y)
    if (next === 0) return tops[0].along
    if (next < 0) return tops.at(-1)?.along ?? 0
    const [a, b] = [tops[next - 1], tops[next]]
    return a.along + ((b.along - a.along) * (y - a.y)) / (b.y - a.y)
  }

  let pulseAt = 0 // distance along the line of the pulse's front end
  let pulsing: { scrolling: boolean; lastFrame: number } | undefined

  const pulseFrame = (now: number) => {
    if (!pulsing) return
    const target = Math.min(crossing(), reached)
    const follow = cssTime(line, '--reveal-follow')
    pulseAt += (target - pulseAt) * (1 - Math.exp(-Math.max(0, now - pulsing.lastFrame) / follow))
    pulseAt = Math.min(pulseAt, drawn)
    pulsing.lastFrame = now
    // CSS draws each pulse path as one dash, --pulse-length long, ending at --pulse-at
    pulse.style.setProperty('--line-length', `${totalLength(points)}px`)
    pulse.style.setProperty('--pulse-at', `${pulseAt}px`)
    pulse.style.setProperty('--pulse-along', String(alongAt(pulseAt)))
    // caught up to within a device pixel after the scroll has stopped
    if (!pulsing.scrolling && Math.abs(target - pulseAt) < 1 / devicePixelRatio) {
      pulsing = undefined
      pulse.classList.remove('on')
      return
    }
    requestAnimationFrame(pulseFrame)
  }

  for (const link of links) {
    link.addEventListener('click', () => {
      const section = document.getElementById(link.hash.slice(1))
      if (!section || !willScroll(section)) return
      if (!pulsing) pulseAt = Math.min(crossing(), drawn)
      pulsing = { scrolling: true, lastFrame: performance.now() }
      pulse.classList.add('on')
      requestAnimationFrame(pulseFrame)
    })
  }
  addEventListener('scrollend', () => {
    if (pulsing) pulsing.scrolling = false
  })

  // The page's size, the nav's, and the cube's block (it can change size, e.g. once the
  // name is fitted, without the page changing) all move the line.
  const resized = new ResizeObserver(layout)
  for (const el of [page, nav, cube.parentElement!]) resized.observe(el)
  addEventListener(
    'scroll',
    () => {
      reveal()
      connect()
    },
    { passive: true },
  )

  return {
    whenDrawnTo: (el, then) => {
      waiting.push({ el, then })
      callReached()
    },
    drawTo: (el) => {
      if (points.length < 2) return // not laid out yet
      const bottom = el.getBoundingClientRect().bottom - page.getBoundingClientRect().top
      reached = Math.max(reached, lengthAtY(points, bottom))
      reveal()
    },
    branchTo: (el) => {
      if (el) branchTo = el
      branchWanted = el !== undefined
      connect()
    },
    menuOpened: (open) => {
      menuTo = open ? 2 : 0
      if (menuLast === undefined && menuAt !== menuTo) {
        menuLast = performance.now()
        requestAnimationFrame(menuFrame)
      }
    },
  }
}

const pathData = (points: Point[]): string =>
  points
    .filter((p, i) => i === 0 || p.x !== points[i - 1].x || p.y !== points[i - 1].y)
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`)
    .join(' ')

// x of the line's vertical run at height y, or undefined where the line doesn't reach.
const xAt = (points: Point[], y: number): number | undefined => {
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]
    const b = points[i]
    if (a.x === b.x && y > Math.min(a.y, b.y) && y <= Math.max(a.y, b.y)) return a.x
  }
  return undefined
}

// Distance along the line to where it first reaches height y: 0 above its start, its
// whole length below its end. The jogs are level, so the distance jumps across them.
const lengthAtY = (points: Point[], y: number): number => {
  let along = 0
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]
    const b = points[i]
    if (y <= a.y) return along
    if (a.x === b.x && y <= b.y) return along + (y - a.y)
    along += Math.hypot(b.x - a.x, b.y - a.y)
  }
  return along
}

const totalLength = (points: Point[]): number => lengthAtY(points, Infinity)

// Whether jumping to a section will scroll the page: its scroll position (its top minus
// its scroll margin, within the page's scroll range) differs from the current one.
const willScroll = (section: HTMLElement): boolean => {
  const margin = parseFloat(getComputedStyle(section).scrollMarginTop) || 0
  const max = document.documentElement.scrollHeight - innerHeight
  const target = Math.min(max, Math.max(0, scrollY + section.getBoundingClientRect().top - margin))
  return Math.abs(target - scrollY) >= 1 / devicePixelRatio
}

// Where a nav link's tick drops (the x of its letters' middle, in the window): the link's
// box includes the letter spacing after its last letter, so that's left out.
export const tickX = (link: HTMLElement): number => {
  const box = link.getBoundingClientRect()
  const spacing = parseFloat(getComputedStyle(link).letterSpacing) || 0
  return box.left + (box.width - spacing) / 2
}

// The last link whose section's top has reached the nav's bottom edge. Scrolling to a
// section can land a fraction of a pixel short, so allow up to one device pixel.
const easeInOut = (t: number): number => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)

// A CSS time custom property (e.g. "300ms" or "0.3s") in milliseconds.
const cssTime = (el: Element, name: string): number => {
  const value = getComputedStyle(el).getPropertyValue(name).trim()
  return value.endsWith('ms') ? parseFloat(value) : parseFloat(value) * 1000
}
