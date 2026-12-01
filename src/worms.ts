// Background texture: "worms". Now and then a line appears somewhere in view and snakes
// along a path of straight runs and right-angle turns: it grows from a point, travels with
// its tail following a fixed length behind, then shrinks into the end of its path and is
// gone. No fading; appearing and disappearing are the path being drawn and undrawn.
//
// Drawn in an SVG laid over the whole page, behind all of its content (anything with a
// background covers them), so worms scroll with the page. Each worm is one path drawn
// whole; each frame a single dash (stroke-dasharray / -dashoffset) shows just the stretch
// between its tail and head. Color and width come from CSS. Lengths are shares of the page
// width and times are in ms, so it looks the same at any window size. Skipped entirely for
// viewers who ask for reduced motion.
export interface WormOptions {
  every: number // ms between worms, on average (random, so they don't come in a rhythm)
  speed: number // page widths per second
  length: number // body length, page widths
  run: [number, number] // shortest and longest straight run, page widths
  turns: [number, number] // fewest and most turns in a path
}

type Worm = { path: SVGPathElement; total: number; born: number }

const SVG_NS = 'http://www.w3.org/2000/svg'

export function worms(svg: SVGSVGElement, options: WormOptions): void {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const live: Worm[] = []

  // A path from a random point in view: runs of random length, each turning 90° left or
  // right. In the svg's coordinates, which are the page's (it covers the page from its
  // top-left corner).
  const spawn = () => {
    const width = svg.clientWidth
    const between = ([lo, hi]: [number, number]) => lo + Math.random() * (hi - lo)
    const inView = svg.getBoundingClientRect()
    let x = Math.random() * width
    let y = -inView.top + Math.random() * innerHeight
    let direction = Math.floor(Math.random() * 4) // 0 right, 1 down, 2 left, 3 up
    let d = `M ${x} ${y}`
    let total = 0
    const turns = Math.round(between(options.turns))
    for (let k = 0; k <= turns; k++) {
      const run = between(options.run) * width
      x += [run, 0, -run, 0][direction]
      y += [0, run, 0, -run][direction]
      d += ` L ${x} ${y}`
      total += run
      direction = (direction + (Math.random() < 0.5 ? 1 : 3)) % 4
    }
    const path = document.createElementNS(SVG_NS, 'path')
    path.setAttribute('d', d)
    path.style.strokeDasharray = `0 ${total}` // nothing showing until its first frame
    svg.append(path)
    live.push({ path, total, born: performance.now() })
    if (live.length === 1) requestAnimationFrame(frame)
  }

  const frame = (now: number) => {
    const width = svg.clientWidth
    const pace = (options.speed * width) / 1000 // px per ms
    const body = options.length * width
    for (let i = live.length - 1; i >= 0; i--) {
      const w = live[i]
      // how far along the path the head would be, and the head and tail kept on the path
      const travelled = (now - w.born) * pace
      const head = Math.min(w.total, Math.max(0, travelled))
      const tail = Math.min(w.total, Math.max(0, travelled - body))
      if (tail >= w.total) {
        w.path.remove()
        live.splice(i, 1)
        continue
      }
      // one dash from tail to head, then a gap longer than the whole path
      w.path.style.strokeDasharray = `${head - tail} ${w.total + body}`
      w.path.style.strokeDashoffset = `${-tail}`
    }
    if (live.length) requestAnimationFrame(frame)
  }

  const next = () => {
    spawn()
    // exponential gaps: random, averaging `every`
    setTimeout(next, -Math.log(1 - Math.random()) * options.every)
  }
  setTimeout(next, -Math.log(1 - Math.random()) * options.every)
}
