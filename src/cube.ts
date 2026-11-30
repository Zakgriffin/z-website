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

export function drawCube(svg: SVGSVGElement): void {
  const hexagon = Array.from({ length: CORNERS }, (_, i) => corner(i))
  const point = ([x, y]: [number, number]) => `${x} ${y}`
  const outline = `M ${hexagon.map(point).join(' L ')} Z`
  const spokes = [UPPER_LEFT, UPPER_RIGHT, BOTTOM].map((i) => `M 0 0 L ${point(hexagon[i])}`).join(' ')

  const halfWidth = hexagon[UPPER_RIGHT][0]
  const halfHeight = -hexagon[TOP][1]
  svg.setAttribute('viewBox', `${-halfWidth} ${-halfHeight} ${2 * halfWidth} ${2 * halfHeight}`)

  const path = document.createElementNS(SVG_NS, 'path')
  path.setAttribute('d', `${outline} ${spokes}`)
  svg.replaceChildren(path)
}
