// A honeycomb of filled hexagons (corner at the top, like the cube), each its own hue,
// shrinking away from the center like the Apple Watch app grid.
//
// Size falls off smoothly with distance from the center: 1 in the middle, `edgeScale` at
// the outermost centers. Positions are pulled in to match, so neighbors keep the same
// share of gap between them wherever they are: a hexagon's distance from the center is
// the sum of the sizes along the way (the integral of the size falloff).
//
// Hues go round the color wheel in order, ring by ring from the center; CSS sets lightness
// and chroma (each hexagon gets --hue).
const SVG_NS = 'http://www.w3.org/2000/svg'
const SQRT3 = Math.sqrt(3)

export interface HoneycombOptions {
  rings: number // rings of hexagons around the center one
  edgeScale: number // size of the outermost hexagons, relative to the center one
  gap: number // share of each hexagon's size left as space around it
}

export function drawHoneycomb(svg: SVGSVGElement, { rings, edgeScale, gap }: HoneycombOptions): void {
  // Axial grid coordinates within `rings` of the center, in unit space where a full-size
  // hexagon has corners 1 from its center (so neighbors' centers are sqrt 3 apart).
  const cells: { x: number; y: number; ring: number; angle: number }[] = []
  for (let q = -rings; q <= rings; q++) {
    for (let r = -rings; r <= rings; r++) {
      const ring = Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r))
      if (ring > rings) continue
      const x = SQRT3 * (q + r / 2)
      const y = 1.5 * r
      cells.push({ x, y, ring, angle: Math.atan2(y, x) })
    }
  }
  cells.sort((a, b) => a.ring - b.ring || a.angle - b.angle)

  const reach = Math.max(...cells.map((c) => Math.hypot(c.x, c.y))) || 1
  // size at distance d: 1 - (1 - edgeScale)(d / reach)^2, and its integral for placement
  const shrink = 1 - edgeScale
  const size = (d: number) => 1 - shrink * (d / reach) ** 2
  const placed = (d: number) => d - (shrink * d ** 3) / (3 * reach ** 2)

  const hexagons = cells.map((cell, i) => {
    const d = Math.hypot(cell.x, cell.y)
    const k = d === 0 ? 0 : placed(d) / d
    const radius = size(d) * (1 - gap)
    const corners = Array.from({ length: 6 }, (_, c) => {
      const a = -Math.PI / 2 + (c * Math.PI) / 3
      return [cell.x * k + radius * Math.cos(a), cell.y * k + radius * Math.sin(a)]
    })
    const polygon = document.createElementNS(SVG_NS, 'polygon')
    polygon.setAttribute('points', corners.map((p) => p.join(',')).join(' '))
    polygon.style.setProperty('--hue', `${(360 * i) / cells.length}`)
    return { polygon, corners }
  })

  const xs = hexagons.flatMap((h) => h.corners.map((p) => p[0]))
  const ys = hexagons.flatMap((h) => h.corners.map((p) => p[1]))
  const left = Math.min(...xs)
  const top = Math.min(...ys)
  svg.setAttribute('viewBox', `${left} ${top} ${Math.max(...xs) - left} ${Math.max(...ys) - top}`)
  svg.replaceChildren(...hexagons.map((h) => h.polygon))
}
