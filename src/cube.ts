// An isometric cube in outline: a regular hexagon with a corner at the top, plus the three
// edges that meet at its center (to the upper-left, upper-right and bottom corners).
// Drawn in a unit space (corners on a circle of radius 1); CSS sets the size and stroke.
const SVG_NS = 'http://www.w3.org/2000/svg'

// Corner i of the hexagon, clockwise from the top.
const corner = (i: number): [number, number] => {
  const angle = -Math.PI / 2 + (i * Math.PI) / 3
  return [Math.cos(angle), Math.sin(angle)]
}

const TOP = 0
const UPPER_RIGHT = 1
const BOTTOM = 3
const UPPER_LEFT = 5
const CORNERS = 6
const SPOKES = [UPPER_LEFT, UPPER_RIGHT, BOTTOM]

export interface CubeTiming {
  edge: number // ms an edge takes to draw (all are as long: the corners' radius)
}

export interface Cube {
  // Draws it in: its three spokes out from the center to their corners, then from each of
  // those corners its two sides of the hexagon, on round to the corners between, where they
  // meet. Resolves as the sides start, with the pace they go at (px a ms), for whatever
  // carries on from the bottom corner then.
  drawIn: (timing: CubeTiming) => Promise<number>
}

// Builds it, not shown until drawn in.
export function drawCube(svg: SVGSVGElement): Cube {
  const hexagon = Array.from({ length: CORNERS }, (_, i) => corner(i))
  const point = ([x, y]: [number, number]) => `${x} ${y}`
  const halfWidth = hexagon[UPPER_RIGHT][0]
  const halfHeight = -hexagon[TOP][1]
  svg.setAttribute('viewBox', `${-halfWidth} ${-halfHeight} ${2 * halfWidth} ${2 * halfHeight}`)

  const path = (d: string) => {
    const p = document.createElementNS(SVG_NS, 'path')
    p.setAttribute('d', d)
    return p
  }
  // (while drawing in, each edge its own path, hidden until drawn: a dash of nothing)
  const line = ([x, y]: [number, number], to: [number, number]) => {
    const p = path(`M ${x} ${y} L ${point(to)}`)
    p.style.strokeDasharray = '0 1'
    return p
  }
  const spokes = SPOKES.map((i) => line([0, 0], hexagon[i]))
  const sides = SPOKES.flatMap((i) => [i - 1, i + 1].map((j) => line(hexagon[i], hexagon[(j + CORNERS) % CORNERS])))
  svg.replaceChildren(...spokes, ...sides)

  // drawn in, the one path: its corners joined
  const whole = () => {
    const outline = `M ${hexagon.map(point).join(' L ')} Z`
    const spokeLines = SPOKES.map((i) => `M 0 0 L ${point(hexagon[i])}`).join(' ')
    svg.replaceChildren(path(`${outline} ${spokeLines}`))
  }

  return {
    drawIn: ({ edge }) => {
      // (its stroke is drawn at the page's scale, not the drawing's, and so are its dashes:
      // an edge's length on the page, the corners' radius, the cube's width over √3)
      const length = svg.getBoundingClientRect().width / Math.sqrt(3)
      // Each spoke and the sides off its end draw as one stroke, on the stems' curve (in
      // and out, symmetric): the spoke the first half, the sides the second, so they branch
      // at its fastest.
      const easing = getComputedStyle(svg).getPropertyValue('--stem-rise-easing').trim()
      const [none, full] = [`0 ${length}`, `${length} 0`]
      const grow = (p: SVGPathElement, half: 'first' | 'second') =>
        p.animate(
          half === 'first'
            ? [{ strokeDasharray: none }, { strokeDasharray: full, offset: 0.5 }, { strokeDasharray: full }]
            : [{ strokeDasharray: none }, { strokeDasharray: none, offset: 0.5 }, { strokeDasharray: full }],
          { duration: 2 * edge, easing, fill: 'forwards' },
        )
      spokes.forEach((p) => grow(p, 'first'))
      const last = sides.map((p) => grow(p, 'second')).at(-1)!
      last.finished.then(whole)
      // (the pace there: the curve's slope at its middle, over the two edges' length and time)
      const pace = (middleSlope(easing) * length) / edge
      return new Promise((resolve) => setTimeout(() => resolve(pace), edge))
    },
  }
}

// A symmetric cubic-bezier(x1, y1, x2, y2)'s slope at its middle (where its own parameter is
// a half, as is time): its tangent there, dy over dx.
const middleSlope = (easing: string): number => {
  const [x1, y1, x2, y2] = (easing.match(/-?[\d.]+/g) ?? []).map(Number)
  const tangent = (a: number, b: number) => 0.75 * (1 - a + b)
  return tangent(y1, y2) / tangent(x1, x2)
}
