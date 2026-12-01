// A honeycomb of filled hexagons (corner at the top, like the cube), each its own hue,
// shrinking away from the center like the Apple Watch app grid. Drag to slide them around;
// a hexagon leaving one side comes back in on the opposite side.
//
// Size falls off smoothly with distance from the center: 1 in the middle, `edgeScale` at
// the outermost ring's centers and beyond. Positions are pulled in to match, so neighbors
// keep the same share of gap between them wherever they are: a hexagon's distance from
// the center is the sum of the sizes along the way (the integral of the size falloff).
//
// Wrapping: a hexagon-shaped patch of a hex grid tiles the plane with copies of itself.
// Each hexagon is drawn at whichever copy of its dragged position is closest to the center,
// so the patch keeps its shape and size however far it is dragged.
//
// Hues go round the color wheel in order, ring by ring from the center; CSS sets lightness
// and chroma (each hexagon gets --hue).
const SVG_NS = 'http://www.w3.org/2000/svg'
const SQRT3 = Math.sqrt(3)

type Vec = { x: number; y: number }

export interface HoneycombOptions {
  rings: number // rings of hexagons around the center one
  edgeScale: number // size of the outermost hexagons, relative to the center one
  gap: number // share of each hexagon's size left as space around it
}

// Unit space: a full-size hexagon has corners 1 from its center, so neighbors' centers
// are sqrt 3 apart. Axial grid coordinates (q, r) to that space:
const axial = (q: number, r: number): Vec => ({ x: SQRT3 * (q + r / 2), y: 1.5 * r })

export function drawHoneycomb(svg: SVGSVGElement, { rings, edgeScale, gap }: HoneycombOptions): void {
  const cells: (Vec & { ring: number; angle: number })[] = []
  for (let q = -rings; q <= rings; q++) {
    for (let r = -rings; r <= rings; r++) {
      const ring = Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r))
      if (ring > rings) continue
      const p = axial(q, r)
      cells.push({ ...p, ring, angle: Math.atan2(p.y, p.x) })
    }
  }
  cells.sort((a, b) => a.ring - b.ring || a.angle - b.angle)

  // The patch repeats along these two steps (and their sums and differences).
  const stepA = axial(2 * rings + 1, -rings)
  const stepB = axial(rings, rings + 1) // stepA turned 60°
  const wrap = (p: Vec): Vec => nearestCopy(p, stepA, stepB)

  // size at distance d: 1 - (1 - edgeScale)(d / reach)^2 out to the outermost ring's
  // centers, edgeScale beyond; `placed` is its integral, where a hexagon is drawn
  const reach = Math.max(...cells.map((c) => Math.hypot(c.x, c.y))) || 1
  const shrink = 1 - edgeScale
  const size = (d: number) => (d >= reach ? edgeScale : 1 - shrink * (d / reach) ** 2)
  const placedAt = (d: number) => d - (shrink * d ** 3) / (3 * reach ** 2)
  const placed = (d: number) => (d >= reach ? placedAt(reach) + edgeScale * (d - reach) : placedAt(d))

  const cornersAt = (p: Vec): number[][] => {
    const d = Math.hypot(p.x, p.y)
    const k = d === 0 ? 0 : placed(d) / d
    const radius = size(d) * (1 - gap)
    return Array.from({ length: 6 }, (_, c) => {
      const a = -Math.PI / 2 + (c * Math.PI) / 3
      return [p.x * k + radius * Math.cos(a), p.y * k + radius * Math.sin(a)]
    })
  }

  const polygons = cells.map((_, i) => {
    const polygon = document.createElementNS(SVG_NS, 'polygon')
    polygon.style.setProperty('--hue', `${(360 * i) / cells.length}`)
    return polygon
  })
  svg.replaceChildren(...polygons)

  // the frame is the resting layout's bounds, and stays put while dragging
  const rest = cells.flatMap((c) => cornersAt(c))
  const xs = rest.map((p) => p[0])
  const ys = rest.map((p) => p[1])
  const left = Math.min(...xs)
  const top = Math.min(...ys)
  const width = Math.max(...xs) - left
  svg.setAttribute('viewBox', `${left} ${top} ${width} ${Math.max(...ys) - top}`)

  let offset: Vec = { x: 0, y: 0 }
  const render = () => {
    cells.forEach((cell, i) => {
      const p = wrap({ x: cell.x + offset.x, y: cell.y + offset.y })
      polygons[i].setAttribute('points', cornersAt(p).map((c) => c.join(',')).join(' '))
    })
  }
  render()

  // Drag: pointer movement in screen pixels, converted to unit space by the drawn scale.
  let last: Vec | undefined
  svg.addEventListener('pointerdown', (e) => {
    last = { x: e.clientX, y: e.clientY }
    svg.setPointerCapture(e.pointerId)
  })
  svg.addEventListener('pointermove', (e) => {
    if (!last) return
    const perPixel = width / svg.getBoundingClientRect().width
    offset = wrap({ x: offset.x + (e.clientX - last.x) * perPixel, y: offset.y + (e.clientY - last.y) * perPixel })
    last = { x: e.clientX, y: e.clientY }
    render()
  })
  const release = () => {
    last = undefined
  }
  svg.addEventListener('pointerup', release)
  svg.addEventListener('pointercancel', release)
}

// The copy of p (p plus whole steps of a and b) closest to the origin. Rounding the step
// counts lands next to it; the true nearest is among that copy and its neighbors.
const nearestCopy = (p: Vec, a: Vec, b: Vec): Vec => {
  const det = a.x * b.y - a.y * b.x
  const i0 = Math.round((p.x * b.y - p.y * b.x) / det)
  const j0 = Math.round((a.x * p.y - a.y * p.x) / det)
  let best = p
  let bestDistance = Infinity
  for (let i = i0 - 1; i <= i0 + 1; i++) {
    for (let j = j0 - 1; j <= j0 + 1; j++) {
      const c = { x: p.x - i * a.x - j * b.x, y: p.y - i * a.y - j * b.y }
      const distance = Math.hypot(c.x, c.y)
      if (distance < bestDistance) {
        best = c
        bestDistance = distance
      }
    }
  }
  return best
}
