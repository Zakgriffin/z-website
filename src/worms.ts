// Background texture: "worms". Now and then a line appears somewhere on screen and snakes
// along a path of straight runs and right-angle turns: it grows from a point, travels with
// its tail following a fixed length behind, then shrinks into the end of its path and is
// gone. No fading; appearing and disappearing are the path being drawn and undrawn.
//
// Worms live on the page, not the window: each starts somewhere in view and scrolls with
// the page like everything else. The canvas is fixed behind the page (anything with a
// background covers it) and each frame draws the worms shifted by the scroll, in the
// canvas's CSS `color` at its CSS `stroke-width`. Lengths are shares of the page width and
// times are in ms, so it looks the same at any window size. Skipped entirely for viewers
// who ask for reduced motion.
export interface WormOptions {
  every: number // ms between worms, on average (random, so they don't come in a rhythm)
  speed: number // page widths per second
  length: number // body length, page widths
  run: [number, number] // shortest and longest straight run, page widths
  turns: [number, number] // fewest and most turns in a path
}

type Point = { x: number; y: number }
type Worm = { path: Point[]; total: number; born: number }

export function worms(canvas: HTMLCanvasElement, options: WormOptions): void {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const ctx = canvas.getContext('2d')!
  const live: Worm[] = []
  let width = 0
  let height = 0

  const resize = () => {
    width = canvas.clientWidth
    height = canvas.clientHeight
    canvas.width = Math.round(width * devicePixelRatio)
    canvas.height = Math.round(height * devicePixelRatio)
  }
  new ResizeObserver(resize).observe(canvas)

  // A path from a random point: runs of random length, each turning 90° left or right.
  const spawn = () => {
    const between = ([lo, hi]: [number, number]) => lo + Math.random() * (hi - lo)
    const turns = Math.round(between(options.turns))
    // in page coordinates: somewhere in the part of the page in view
    let at = { x: scrollX + Math.random() * width, y: scrollY + Math.random() * height }
    let direction = Math.floor(Math.random() * 4) // 0 right, 1 down, 2 left, 3 up
    const path = [at]
    let total = 0
    for (let k = 0; k <= turns; k++) {
      const run = between(options.run) * width
      const step = [
        { x: 1, y: 0 },
        { x: 0, y: 1 },
        { x: -1, y: 0 },
        { x: 0, y: -1 },
      ][direction]
      at = { x: at.x + step.x * run, y: at.y + step.y * run }
      path.push(at)
      total += run
      direction = (direction + (Math.random() < 0.5 ? 1 : 3)) % 4
    }
    live.push({ path, total, born: performance.now() })
    if (live.length === 1) requestAnimationFrame(frame)
  }

  // the stretch of a path between distances `from` and `to` along it
  const stretch = (path: Point[], from: number, to: number) => {
    let along = 0
    let started = false
    ctx.beginPath()
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1]
      const b = path[i]
      const run = Math.hypot(b.x - a.x, b.y - a.y)
      const point = (d: number) => {
        const t = Math.min(1, Math.max(0, (d - along) / run))
        return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }
      }
      if (along + run > from && along < to) {
        if (!started) {
          const p = point(from)
          ctx.moveTo(p.x, p.y)
          started = true
        }
        const p = point(to)
        ctx.lineTo(p.x, p.y)
      }
      along += run
    }
    ctx.stroke()
  }

  const frame = (now: number) => {
    const style = getComputedStyle(canvas)
    ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0)
    ctx.clearRect(0, 0, width, height)
    // page coordinates to the window's
    ctx.translate(-scrollX, -scrollY)
    ctx.strokeStyle = style.color
    ctx.lineWidth = parseFloat(style.strokeWidth)
    ctx.lineJoin = 'miter'
    const pace = (options.speed * width) / 1000 // px per ms
    const body = options.length * width
    for (let i = live.length - 1; i >= 0; i--) {
      const w = live[i]
      const head = (now - w.born) * pace
      const tail = head - body
      if (tail >= w.total) live.splice(i, 1)
      else stretch(w.path, Math.max(0, tail), Math.min(w.total, head))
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
