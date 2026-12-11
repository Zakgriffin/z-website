// A honeycomb of hexagons (corner at the top, like the cube), shrinking away from the center like the Apple Watch app grid. Drag to slide them around;
// a hexagon leaving one side shrinks away and grows back in on the opposite side.
//
// Wrapping: a hexagon-shaped patch of a hex grid tiles the plane with copies of itself.
// The patch is stretched sideways to fill the SVG's box (more cells on each end of every
// row, as many as fit), a hexagon with longer top and bottom edges, and still tiles. The
// wrap edge is a hexagon that tiles the same way, its edges' middles halfway to the six
// neighboring copies; each hexagon is drawn at whichever copy of its dragged position lies
// inside it, and crossing its edge is where a hexagon swaps to the opposite side.
//
// Size: with t = how far out a point is toward the fade edge (0 center, 1 on the edge),
// size = 1 - t^falloff. The fade edge has the patch's own shape (sides sloped as the grid's
// are), as large as fits inside the wrap edge, so a hexagon has vanished by the time it
// swaps sides. Positions are pulled in to match, so neighbors keep the same share of gap
// between them wherever they are: distance out is the sum of the sizes along the way.
//
// The honeycomb glides with momentum. It starts moving along one of the grid's directions
// (`driftAngle`, degrees clockwise from rightward, at `driftSpeed` cells a second);
// dragging holds it, and letting go flings it on at the pointer's speed and direction
// (fling.ts), which it then keeps, except that a fling faster than `maxSpeed` eases back
// down to it (most of the way over `slowdownTime`). Let go of a still pointer and it stays
// put. It only animates while on screen.
//
// Hovering swells the hexagons near the pointer a little (`hoverBoost` at the pointer,
// fading to nothing `hoverReach` cells away), easing in and out over about `hoverTime`.
//
// Items fill the hexagons outward from the center (by t): each shows its label as text,
// and its logo (if it has one) in its place on hover, sized to fit inside the hexagon.
// Past the last item they start over from the first, so every hexagon has one.
// `showcaseCount` hexagons with logos (anywhere, whatever their size) show them as if
// hovered; every `showcaseEvery` ms one changes: the one shown longest gives way to
// another picked at random.
import { dragToFling, slowToMax } from './fling.ts'

const SVG_NS = 'http://www.w3.org/2000/svg'
const SQRT3 = Math.sqrt(3)
// the font size (px) labels are laid out at before being scaled to fit their hexagon
const LABEL_LAYOUT_SIZE = 100
// The filter that draws a logo as a white silhouette (keeps its alpha, every color white).
// An SVG filter, not CSS's brightness(0) invert(1): Safari doesn't apply CSS filter
// functions to elements inside an SVG.
const WHITEN = 'honeycomb-whiten'

type Vec = { x: number; y: number }

export interface HoneycombOptions {
  rings: number // rings of hexagons around the center one (top to middle row)
  falloff: number // how sharply size drops toward the edge (2: gently from the middle)
  gap: number // share of each hexagon's size left as space around it
  contentFit: number // share of the largest square in the hexagon an icon or label fills
  iconFit: number // share of that square an icon fills (a label fills it all)
  hoverBoost: number // extra size right under the pointer (0.1 = 10% larger)
  hoverReach: number // how many cells away the swell fades to nothing
  hoverTime: number // ms for the swell to (mostly) follow the pointer in, out and around
  driftAngle: number // starting direction, degrees clockwise from rightward (60: down-right)
  driftSpeed: number // starting speed, cells per second
  maxSpeed: number // cells per second a fling settles back down to
  slowdownTime: number // ms for a too-fast fling to slow (most of the way) to maxSpeed
  showcaseEvery: number // ms between one showcased hexagon changing and the next
  showcaseCount: number // how many are showcased at once (they change one at a time, staggered)
}

export interface HoneycombItem {
  name: string
  logo?: string // URL of an image (SVG or raster), fitted inside the hexagon
  whiten?: boolean // draw the logo as a white silhouette (the WHITEN filter)
  label?: string // shown when there's no logo; defaults to the name
  // Parked with the Simple Icons approach (see skills.ts):
  // icon?: { path: string } // a 24 x 24 path (Simple Icons' format)
}

// const ICON_BOX = 24 // parked: Simple Icons' path box

// Unit space: a full-size hexagon has corners 1 from its center, so neighbors' centers
// are sqrt 3 apart. Axial grid coordinates (q, r) to that space:
const axial = (q: number, r: number): Vec => ({ x: SQRT3 * (q + r / 2), y: 1.5 * r })

export function drawHoneycomb(
  svg: SVGSVGElement,
  items: HoneycombItem[],
  { rings, falloff, gap, contentFit, iconFit, hoverBoost, hoverReach, hoverTime, driftAngle, driftSpeed, maxSpeed, slowdownTime, showcaseEvery, showcaseCount }: HoneycombOptions,
): void {
  // size along a line out from the center, and its integral (how far out it is drawn),
  // both in steps of t (the line's length to the wrap edge)
  const size = (t: number) => Math.max(0, 1 - t ** falloff)
  const placed = (t: number) => Math.min(t, 1) - Math.min(t, 1) ** (falloff + 1) / (falloff + 1)

  // Each cell is drawn at unit size (corners 1 from its center) and moved and scaled as a
  // whole, its content with it. Content sits in a square: at contentFit 1, the largest
  // that fits in the hexagon (its side corners touch the slanted edges: s/2 = 1 - s/(2 sqrt 3)).
  const unitHexagon = Array.from({ length: 6 }, (_, c) => {
    const a = -Math.PI / 2 + (c * Math.PI) / 3
    return `${Math.cos(a)},${Math.sin(a)}`
  }).join(' ')
  const contentSide = (contentFit * 2 * SQRT3) / (SQRT3 + 1)

  const whitenFilter = document.createElementNS(SVG_NS, 'defs')
  whitenFilter.innerHTML = `<filter id="${WHITEN}"><feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 1 0" /></filter>`

  const cellGroup = (i: number, labels: SVGTextElement[]) => {
    const group = document.createElementNS(SVG_NS, 'g')
    const hexagon = document.createElementNS(SVG_NS, 'polygon')
    hexagon.setAttribute('points', unitHexagon)
    group.append(hexagon)

    // past the last item, the items start over, so no hexagon is left empty
    const item = items[i % items.length]
    if (item) {
      const title = document.createElementNS(SVG_NS, 'title')
      title.textContent = item.name
      group.append(title)
      // Parked: Simple Icons paths.
      // if (item.icon) {
      //   const icon = document.createElementNS(SVG_NS, 'path')
      //   icon.setAttribute('d', item.icon.path)
      //   const k = contentSide / ICON_BOX
      //   icon.setAttribute('transform', `scale(${k}) translate(${-ICON_BOX / 2} ${-ICON_BOX / 2})`)
      //   group.append(icon)
      // } else
      // every item shows its label; one with a logo has it too, shown in the label's place
      // on hover (CSS)
      if (item.logo) {
        const image = document.createElementNS(SVG_NS, 'image')
        image.setAttribute('href', item.logo)
        const side = contentSide * iconFit
        image.setAttribute('x', `${-side / 2}`)
        image.setAttribute('y', `${-side / 2}`)
        image.setAttribute('width', `${side}`)
        image.setAttribute('height', `${side}`)
        if (item.whiten) image.setAttribute('filter', `url(#${WHITEN})`)
        group.append(image)
        group.classList.add('has-logo')
      }
      const text = document.createElementNS(SVG_NS, 'text')
      text.textContent = item.label ?? item.name
      labels.push(text)
      group.append(text)
    }
    return group
  }

  // The honeycomb as stretched now: its patch, its cells (outward from the center) and
  // their drawings. Built for the stretch that fills the box (see `fill` below), and built
  // again when a resize changes that.
  let patch = makePatch(rings, 0)
  let cells: (Vec & { t: number })[] = []
  let groups: SVGGElement[] = []
  // The showcased hexagons, longest shown first; one more, picked at random from the rest.
  let showcased: SVGGElement[] = []
  const showcaseOne = () => {
    const pool = groups.filter((g) => g.classList.contains('has-logo') && !showcased.includes(g))
    const next = pool[Math.floor(Math.random() * pool.length)]
    if (!next) return
    next.classList.add('showcased')
    showcased.push(next)
  }

  const build = (stretch: number) => {
    patch = makePatch(rings, stretch)
    cells = patch.grid
      .map((p) => ({ ...p, t: patch.out(p), angle: Math.atan2(p.y, p.x) }))
      .sort((a, b) => a.t - b.t || a.angle - b.angle)
    const labels: SVGTextElement[] = []
    groups = cells.map((_, i) => cellGroup(i, labels))
    svg.replaceChildren(whitenFilter, ...groups)
    // the showcase starts full (and starts over with the new hexagons)
    showcased = []
    for (let n = 0; n < showcaseCount; n++) showcaseOne()

    // A label is as large as fits the content square: its width measured (once the font is
    // in), capped so a short one is no taller than the square. It's laid out at a normal
    // font size and scaled down: cells are a unit or so across, and laid out at the
    // fraction of a pixel that would be, Chrome rounds the text's metrics to whole units,
    // which put labels up to half a cell off center.
    document.fonts.ready.then(() => {
      for (const text of labels) {
        text.style.fontSize = `${LABEL_LAYOUT_SIZE}px`
        const width = text.getComputedTextLength() || 1
        const k = Math.min(contentSide / width, contentSide / 2 / LABEL_LAYOUT_SIZE)
        text.setAttribute('transform', `scale(${k})`)
      }
    })

    // the frame is where the wrap edge is drawn (everything stays inside it), and stays put
    // while dragging
    const { left, top, width, height } = frameOf(patch, placed(1))
    // (the SVG's height follows from it: CSS leaves it auto, so it's the frame's shape at
    // the width the SVG fills)
    svg.setAttribute('viewBox', `${left} ${top} ${width} ${height}`)
  }

  // The stretch that fills the box: CSS sets its width (what its row leaves it) and the
  // height it should be about (--honeycomb-target), and the honeycomb is stretched by
  // whole cells to the shape nearest that, filling the width exactly; its height follows.
  let stretch: number | undefined
  const fill = () => {
    const width = svg.getBoundingClientRect().width
    const target = parseFloat(getComputedStyle(svg).getPropertyValue('--honeycomb-target'))
    if (!width || !target) return
    // how far a stretch's shape is from the wanted one (as a ratio, either way)
    const off = (s: number) => {
      const frame = frameOf(makePatch(rings, s), 1)
      return Math.abs(Math.log(frame.width / frame.height / (width / target)))
    }
    let wanted = 0
    while (off(wanted + 1) < off(wanted)) wanted++
    if (wanted !== stretch) {
      stretch = wanted
      build(stretch)
      render()
    }
  }

  // where a hexagon at grid position p is drawn: its center, and its scale (corner radius)
  const placement = (p: Vec): { center: Vec; radius: number } => {
    const t = patch.out(p)
    return { center: scale(p, t === 0 ? 0 : placed(t) / t), radius: size(t) * (1 - gap) }
  }
  const wrap = (p: Vec): Vec => copyInside(p, patch.stepA, patch.stepB, patch.wrapOut)

  // The swell: where it is centered and how strong it is now, easing toward the pointer
  // (or toward 0 strength once the pointer leaves). Distances in drawn units.
  const reach = hoverReach * SQRT3
  const swell = { at: { x: 0, y: 0 }, strength: 0 }
  let pointer: Vec | undefined
  const swellAt = (center: Vec) => {
    const d = Math.hypot(center.x - swell.at.x, center.y - swell.at.y)
    return d >= reach ? 0 : swell.strength * hoverBoost * (1 - (d / reach) ** 2) ** 2
  }

  let offset: Vec = { x: 0, y: 0 }
  const render = () => {
    cells.forEach((cell, i) => {
      const { center, radius } = placement(wrap({ x: cell.x + offset.x, y: cell.y + offset.y }))
      groups[i].setAttribute('transform', `translate(${center.x} ${center.y}) scale(${radius * (1 + swellAt(center))})`)
    })
  }
  fill()
  new ResizeObserver(fill).observe(svg)

  // momentum, in drawn units per ms
  const driftRadians = (driftAngle * Math.PI) / 180
  let velocity = scale({ x: Math.cos(driftRadians), y: Math.sin(driftRadians) }, (driftSpeed * SQRT3) / 1000)

  // One loop moves everything: the glide, the swell easing after the pointer, and the
  // showcase.
  let lastFrame: number | undefined
  let showcaseClock = 0
  const tick = (now: number) => {
    if (lastFrame === undefined) return
    // (a frame's timestamp can be a touch earlier than when the loop was started)
    const dt = Math.max(0, now - lastFrame)
    lastFrame = now
    if (!drag.held()) {
      const speed = Math.hypot(velocity.x, velocity.y)
      if (speed > 0) velocity = scale(velocity, slowToMax(speed, (maxSpeed * SQRT3) / 1000, dt, slowdownTime) / speed)
      offset = wrap(sum(offset, scale(velocity, dt)))
    }

    // the showcase: every showcaseEvery ms, the hexagon showcased longest gives way to one
    // picked at random from the rest
    showcaseClock += dt
    if (showcaseClock >= showcaseEvery) {
      showcaseClock = 0
      if (showcased.length >= showcaseCount) showcased.shift()?.classList.remove('showcased')
      showcaseOne()
    }

    const follow = 1 - Math.exp(-dt / hoverTime)
    swell.strength += ((pointer ? 1 : 0) - swell.strength) * follow
    if (pointer) {
      // a fresh swell starts at the pointer rather than sliding in from where the last one was
      if (swell.strength < 1e-3) swell.at = pointer
      swell.at = sum(swell.at, scale(minus(pointer, swell.at), follow))
    }
    render()
    requestAnimationFrame(tick)
  }
  new IntersectionObserver(([entry]) => {
    if (entry.isIntersecting && lastFrame === undefined) {
      lastFrame = performance.now()
      requestAnimationFrame(tick)
    } else if (!entry.isIntersecting) lastFrame = undefined
  }).observe(svg)

  // the pointer in drawn units
  const toDrawn = (e: PointerEvent): Vec => {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM()!.inverse())
    return { x: p.x, y: p.y }
  }
  svg.addEventListener('pointermove', (e) => {
    pointer = toDrawn(e)
  })
  svg.addEventListener('pointerleave', () => {
    pointer = undefined
  })

  // Drag: pointer movement in screen pixels, converted to drawn units by the drawn scale.
  const perPixel = () => 1 / svg.getScreenCTM()!.a
  const drag = dragToFling(svg, {
    move: (dx, dy) => {
      offset = wrap(sum(offset, scale({ x: dx, y: dy }, perPixel())))
    },
    release: (v) => {
      velocity = scale(v, perPixel())
    },
  })
}

// The patch: rows -rings..rings, each `stretch` longer at both ends than a regular
// hexagon's (in axial terms, |r| <= rings and |q|, |q + r| <= rings + stretch).
function makePatch(rings: number, stretch: number) {
  const across = rings + stretch
  const grid: Vec[] = []
  for (let r = -rings; r <= rings; r++) {
    for (let q = -across - rings; q <= across + rings; q++) {
      if (Math.abs(q) <= across && Math.abs(q + r) <= across) grid.push(axial(q, r))
    }
  }

  // The patch repeats along these two steps (and their sums and differences): sideways
  // and down a little, and up. (Found by searching small patches for the steps whose
  // copies cover every cell exactly once; with no stretch, the six neighbors are evenly
  // spaced.)
  const stepA = axial(rings + 2 * stretch + 1, rings)
  const stepB = axial(rings, -(2 * rings + 1))
  // The fade edge, where hexagons reach size 0: the patch's own shape (horizontal top and
  // bottom, sides sloped as the grid's are, left and right alike), `grow` past the outer
  // cells' centers.
  const halfTop = ((rings + 2 * stretch) * SQRT3) / 2
  const fadeEdgeAt = (grow: number) => {
    const h = 1.5 * rings + grow
    const top = halfTop + grow / SQRT3
    const middle = top + h / SQRT3
    return [{ x: -top, y: -h }, { x: top, y: -h }, { x: middle, y: 0 }, { x: top, y: h }, { x: -top, y: h }, { x: -middle, y: 0 }]
  }

  // The wrap edge: a hexagon that tiles as the patch does, which it does if each edge's
  // middle lies halfway to a neighboring copy (top: stepB; upper right: stepA + stepB; lower
  // right: stepA; the rest opposite). That fixes the corners up to one free one: going
  // round, each corner is its edge's step less the corner before. The fade edge's shape
  // can't tile (rows sit half a cell apart, so it would have to lean), so the free corner
  // is put where the wrap edge comes nearest to the fade edge half a row past the outer
  // cells (each corner wants it somewhere; the average of those).
  const want = fadeEdgeAt(0.75)
  const first = scale(sum(sum(want[0], minus(stepB, want[1])), minus(want[2], stepA)), 1 / 3)
  const second = minus(stepB, first)
  const third = sum(stepA, first)
  const wrapEdge = [first, second, third, scale(first, -1), scale(second, -1), scale(third, -1)]
  const wrapOut = gauge(wrapEdge)

  // The fade edge grows as far as fits inside the wrap edge (found by halving; through the
  // outer cells' centers it's well inside), so a hexagon shrinks away at it and crosses
  // the sliver between the two unseen before it wraps.
  let fits = 0
  let fails = 0.75
  while (fails - fits > 1e-4) {
    const grow = (fits + fails) / 2
    if (fadeEdgeAt(grow).every((c) => wrapOut(c) <= 1)) fits = grow
    else fails = grow
  }
  const corners = fadeEdgeAt(fits)
  // t: how far out p is, as a share of the way to the fade edge in its direction
  const out = gauge(corners)
  return { grid, stepA, stepB, wrapOut, corners, out }
}

// How far out p is, as a share of the way to a convex polygon round the origin in p's
// direction: the largest over its edges of p's reach along the edge's normal, against the
// edge's own.
function gauge(corners: Vec[]): (p: Vec) => number {
  const edges = corners.map((c, i) => {
    const along = minus(c, corners[(i + corners.length - 1) % corners.length])
    const normal = { x: along.y, y: -along.x }
    return { normal, reach: dot(c, normal) }
  })
  return (p) => Math.max(...edges.map((e) => dot(p, e.normal) / e.reach))
}

// The box round a patch's fade edge (nothing shows past it), drawn `k` times its grid
// size (the hexagons pulled in toward the center draw it smaller than the grid).
function frameOf(patch: { corners: Vec[] }, k: number) {
  const xs = patch.corners.map((c) => c.x * k)
  const ys = patch.corners.map((c) => c.y * k)
  const left = Math.min(...xs)
  const top = Math.min(...ys)
  return { left, top, width: Math.max(...xs) - left, height: Math.max(...ys) - top }
}

// The copy of p (p plus whole steps of a and b) that `out` (the wrap edge's) puts nearest
// the center: the one inside the wrap edge. Rounding the step counts lands next to it (the wrap edge
// reaches under 3/4 of a step either way), so it's that copy or a neighbor.
const copyInside = (p: Vec, a: Vec, b: Vec, out: (p: Vec) => number): Vec => {
  const det = a.x * b.y - a.y * b.x
  const i0 = Math.round((p.x * b.y - p.y * b.x) / det)
  const j0 = Math.round((a.x * p.y - a.y * p.x) / det)
  let best = p
  let bestDistance = Infinity
  for (let i = i0 - 1; i <= i0 + 1; i++) {
    for (let j = j0 - 1; j <= j0 + 1; j++) {
      const c = { x: p.x - i * a.x - j * b.x, y: p.y - i * a.y - j * b.y }
      const distance = out(c)
      if (distance < bestDistance) {
        best = c
        bestDistance = distance
      }
    }
  }
  return best
}

const sum = (a: Vec, b: Vec): Vec => ({ x: a.x + b.x, y: a.y + b.y })
const minus = (a: Vec, b: Vec): Vec => ({ x: a.x - b.x, y: a.y - b.y })
const scale = (a: Vec, k: number): Vec => ({ x: a.x * k, y: a.y * k })
const dot = (a: Vec, b: Vec): number => a.x * b.x + a.y * b.y
