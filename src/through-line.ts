// The through-line: one path from the cube's bottom corner down the page. At each chapter
// it jogs left to the chapter's left edge, runs down it, then jogs back to center for the
// run to the next chapter. It ends at the bottom of the last chapter.
//
// The nav bar covers the line as it scrolls up. Where the line meets the nav's bottom
// edge, the connector turns along that edge to the active nav item and rises to just
// under its text. The active item is the last one whose section top has reached the nav.
// When the active item changes, the turn glides to the new one over --line-glide.
type Point = { x: number; y: number }

export interface ThroughLineParts {
  page: HTMLElement // positioned container the line is drawn in
  line: SVGPathElement // inside an svg covering `page`
  connector: SVGPathElement // inside an svg covering the viewport, above the nav
  cube: SVGSVGElement // the line starts at its bottom-center corner
  nav: HTMLElement
  chapters: HTMLElement[]
}

export function throughLine(parts: ThroughLineParts): void {
  const { page, line, connector, cube, nav, chapters } = parts
  const links = Array.from(nav.querySelectorAll<HTMLAnchorElement>('a[href^="#"]'))
  let points: Point[] = []
  // what the connector last drew, and the glide under way from an earlier item, if any
  let shown: { link: HTMLAnchorElement; x: number } | undefined
  let glide: { fromX: number; start: number; duration: number } | undefined
  let frameQueued = false

  // Page coordinates: relative to `page`, so they hold while scrolling.
  const layout = () => {
    const origin = page.getBoundingClientRect()
    const local = (x: number, y: number): Point => ({ x: x - origin.left, y: y - origin.top })
    const c = cube.getBoundingClientRect()
    const start = local(c.left + c.width / 2, c.bottom)

    points = [start]
    chapters.forEach((chapter, i) => {
      const r = chapter.getBoundingClientRect()
      const top = local(r.left, r.top)
      const bottom = local(r.left, r.bottom)
      points.push({ x: start.x, y: top.y }, top, bottom)
      if (i < chapters.length - 1) points.push({ x: start.x, y: bottom.y })
    })
    line.setAttribute('d', pathData(points))
    connect()
  }

  const connect = () => {
    const origin = page.getBoundingClientRect()
    const navBottom = nav.getBoundingClientRect().bottom
    const crossX = xAt(points, navBottom - origin.top)
    const active = activeLink(links, navBottom)
    if (crossX === undefined || !active) {
      connector.setAttribute('d', '')
      shown = glide = undefined
      return
    }
    const target = active.getBoundingClientRect()
    // the link's box includes the letter spacing after its last letter; center on the letters
    const spacing = parseFloat(getComputedStyle(active).letterSpacing) || 0
    const linkX = target.left + (target.width - spacing) / 2

    const now = performance.now()
    if (shown && shown.link !== active) {
      glide = { fromX: shown.x, start: now, duration: cssTime(connector, '--line-glide') }
    }
    let targetX = linkX
    if (glide) {
      const t = (now - glide.start) / glide.duration
      if (t >= 1) glide = undefined
      else {
        targetX = glide.fromX + (linkX - glide.fromX) * easeInOut(t)
        if (!frameQueued) {
          frameQueued = true
          requestAnimationFrame(() => {
            frameQueued = false
            connect()
          })
        }
      }
    }
    shown = { link: active, x: targetX }

    const x = crossX + origin.left
    // starts a line-width below the edge so its corner joins the line it continues
    const overlap = parseFloat(getComputedStyle(connector).strokeWidth)
    // the tick rises this share of the way from the nav's bottom edge to the item's text
    const tickReach = parseFloat(getComputedStyle(connector).getPropertyValue('--tick-reach'))
    connector.setAttribute(
      'd',
      pathData([
        { x, y: navBottom + overlap },
        { x, y: navBottom },
        { x: targetX, y: navBottom },
        { x: targetX, y: navBottom - (navBottom - target.bottom) * tickReach },
      ]),
    )
  }

  // The page's size, the nav's, and the cube's block (it can change size, e.g. once the
  // name is fitted, without the page changing) all move the line.
  const resized = new ResizeObserver(layout)
  for (const el of [page, nav, cube.parentElement!]) resized.observe(el)
  addEventListener('scroll', connect, { passive: true })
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

// The last link whose section's top has reached the nav's bottom edge. Scrolling to a
// section can land a fraction of a pixel short, so allow up to one device pixel.
const activeLink = (links: HTMLAnchorElement[], navBottom: number): HTMLAnchorElement | undefined => {
  const slack = 1 / devicePixelRatio
  return links.findLast((link) => {
    const section = document.getElementById(link.hash.slice(1))
    return section !== null && section.getBoundingClientRect().top <= navBottom + slack
  })
}

const easeInOut = (t: number): number => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)

// A CSS time custom property (e.g. "300ms" or "0.3s") in milliseconds.
const cssTime = (el: Element, name: string): number => {
  const value = getComputedStyle(el).getPropertyValue(name).trim()
  return value.endsWith('ms') ? parseFloat(value) : parseFloat(value) * 1000
}
