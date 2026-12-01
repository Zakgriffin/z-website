// A honeycomb of hexagons (corner at the top, like the cube), shrinking away from the center like the Apple Watch app grid. Drag to slide them around;
// a hexagon leaving one side shrinks away and grows back in on the opposite side.
//
// Wrapping: a hexagon-shaped patch of a hex grid tiles the plane with copies of itself.
// Each hexagon is drawn at whichever copy of its dragged position is closest to the center;
// the region where that holds is a hexagon (the wrap edge), and crossing its edge is where
// a hexagon swaps to the opposite side.
//
// Size: with t = how far out a point is toward the wrap edge (0 center, 1 on the edge),
// size = 1 - t^falloff. It reaches 0 on the edge, so a hexagon has vanished by the time it
// swaps sides. Positions are pulled in to match, so neighbors keep the same share of gap
// between them wherever they are: distance out is the sum of the sizes along the way.
//
// The honeycomb glides with momentum. It starts moving along one of the grid's directions
// (`driftAngle`, degrees clockwise from rightward, at `driftSpeed` cells a second);
// dragging holds it, and letting go flings it on at the pointer's speed and direction over
// its last moment of movement (FLING_WINDOW), which it then keeps, except that a fling
// faster than `maxSpeed` eases back down to it (most of the way over `slowdownTime`). Let
// go of a still pointer and it stays put. It only animates while on screen.
//
// Hovering swells the hexagons near the pointer a little (`hoverBoost` at the pointer,
// fading to nothing `hoverReach` cells away), easing in and out over about `hoverTime`.
//
// Items fill the hexagons ring by ring from the center: each shows its logo, or its
// label as text, sized to fit inside the hexagon. Hexagons past the last item stay plain.
const SVG_NS = 'http://www.w3.org/2000/svg'
// how far back (ms) the pointer's movement counts toward a fling's speed and direction
const FLING_WINDOW = 80
const SQRT3 = Math.sqrt(3)

type Vec = { x: number; y: number }

export interface HoneycombOptions {
  rings: number // rings of hexagons around the center one
  falloff: number // how sharply size drops toward the edge (2: gently from the middle)
  gap: number // share of each hexagon's size left as space around it
  contentFit: number // share of the hexagon's inner circle an icon or label fills
  hoverBoost: number // extra size right under the pointer (0.1 = 10% larger)
  hoverReach: number // how many cells away the swell fades to nothing
  hoverTime: number // ms for the swell to (mostly) follow the pointer in, out and around
  driftAngle: number // starting direction, degrees clockwise from rightward (60: down-right)
  driftSpeed: number // starting speed, cells per second
  maxSpeed: number // cells per second a fling settles back down to
  slowdownTime: number // ms for a too-fast fling to slow (most of the way) to maxSpeed
}

export interface HoneycombItem {
  name: string
  logo?: string // URL of an image (SVG or raster), fitted inside the hexagon
  whiten?: boolean // draw the logo as a white silhouette (CSS class "whiten")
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
  { rings, falloff, gap, contentFit, hoverBoost, hoverReach, hoverTime, driftAngle, driftSpeed, maxSpeed, slowdownTime }: HoneycombOptions,
): void {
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
  // the nearest copies all around, in turn; the wrap edge runs halfway to each
  const around = [stepA, stepB, minus(stepB, stepA), scale(stepA, -1), scale(stepB, -1), minus(stepA, stepB)]
  const out = (p: Vec): number => Math.max(...around.map((v) => dot(p, v) / (dot(v, v) / 2)))

  // size along a line out from the center, and its integral (how far out it is drawn),
  // both in steps of t (the line's length to the wrap edge)
  const size = (t: number) => Math.max(0, 1 - t ** falloff)
  const placed = (t: number) => Math.min(t, 1) - Math.min(t, 1) ** (falloff + 1) / (falloff + 1)

  // where a hexagon at grid position p is drawn: its center, and its scale (corner radius)
  const placement = (p: Vec): { center: Vec; radius: number } => {
    const t = out(p)
    return { center: scale(p, t === 0 ? 0 : placed(t) / t), radius: size(t) * (1 - gap) }
  }

  // Each cell is drawn at unit size (corners 1 from its center) and moved and scaled as a
  // whole, its content with it. Content sits in a square inside the hexagon's inner circle.
  const unitHexagon = Array.from({ length: 6 }, (_, c) => {
    const a = -Math.PI / 2 + (c * Math.PI) / 3
    return `${Math.cos(a)},${Math.sin(a)}`
  }).join(' ')
  const contentSide = contentFit * Math.SQRT2 * (SQRT3 / 2)
  const labels: SVGTextElement[] = []

  const groups = cells.map((_, i) => {
    const group = document.createElementNS(SVG_NS, 'g')
    const hexagon = document.createElementNS(SVG_NS, 'polygon')
    hexagon.setAttribute('points', unitHexagon)
    group.append(hexagon)

    const item = items[i]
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
      if (item.logo) {
        const image = document.createElementNS(SVG_NS, 'image')
        image.setAttribute('href', item.logo)
        image.setAttribute('x', `${-contentSide / 2}`)
        image.setAttribute('y', `${-contentSide / 2}`)
        image.setAttribute('width', `${contentSide}`)
        image.setAttribute('height', `${contentSide}`)
        if (item.whiten) image.classList.add('whiten')
        group.append(image)
      } else {
        const text = document.createElementNS(SVG_NS, 'text')
        text.textContent = item.label ?? item.name
        labels.push(text)
        group.append(text)
      }
    }
    return group
  })
  svg.replaceChildren(...groups)

  // A label is as large as fits the content square: its width measured at size 1 (once the
  // font is in), capped so a short one is no taller than the square.
  document.fonts.ready.then(() => {
    for (const text of labels) {
      text.style.fontSize = '1px'
      const width = text.getComputedTextLength() || 1
      text.style.fontSize = `${Math.min(contentSide / width, contentSide / 2)}px`
    }
  })

  // the frame is where the wrap edge is drawn (everything stays inside it), and stays put
  // while dragging; the edge's corners lie a third of the way to each pair of copies
  const frame = around.map((v, i) => scale(sum(v, around[(i + 1) % around.length]), placed(1) / 3))
  const xs = frame.map((p) => p.x)
  const ys = frame.map((p) => p.y)
  const left = Math.min(...xs)
  const top = Math.min(...ys)
  const width = Math.max(...xs) - left
  svg.setAttribute('viewBox', `${left} ${top} ${width} ${Math.max(...ys) - top}`)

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
  render()

  // momentum, in drawn units per ms
  const driftRadians = (driftAngle * Math.PI) / 180
  let velocity = scale({ x: Math.cos(driftRadians), y: Math.sin(driftRadians) }, (driftSpeed * SQRT3) / 1000)
  // while dragging: the pointer's recent positions (screen pixels) and when, for the fling
  let dragging: { x: number; y: number; t: number }[] | undefined

  // One loop moves everything: the glide, and the swell easing after the pointer.
  let lastFrame: number | undefined
  const tick = (now: number) => {
    if (lastFrame === undefined) return
    // (a frame's timestamp can be a touch earlier than when the loop was started)
    const dt = Math.max(0, now - lastFrame)
    lastFrame = now
    if (!dragging) {
      const speed = Math.hypot(velocity.x, velocity.y)
      const max = (maxSpeed * SQRT3) / 1000
      if (speed > max) {
        const eased = max + (speed - max) * Math.exp(-dt / slowdownTime)
        velocity = scale(velocity, eased / speed)
      }
      offset = wrap(sum(offset, scale(velocity, dt)))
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
  const perPixel = () => width / svg.getBoundingClientRect().width
  svg.addEventListener('pointerdown', (e) => {
    dragging = [{ x: e.clientX, y: e.clientY, t: e.timeStamp }]
    svg.setPointerCapture(e.pointerId)
  })
  svg.addEventListener('pointermove', (e) => {
    if (!dragging) return
    const now = { x: e.clientX, y: e.clientY, t: e.timeStamp }
    offset = wrap(sum(offset, scale(minus(now, dragging[dragging.length - 1]), perPixel())))
    dragging = [...dragging.filter((p) => now.t - p.t <= FLING_WINDOW), now]
  })
  const release = (e: PointerEvent) => {
    if (!dragging) return
    const recent = dragging.filter((p) => e.timeStamp - p.t <= FLING_WINDOW)
    const first = recent[0]
    const last = recent[recent.length - 1]
    velocity =
      recent.length > 1 && last.t > first.t
        ? scale(minus(last, first), perPixel() / (last.t - first.t))
        : { x: 0, y: 0 }
    dragging = undefined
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

const sum = (a: Vec, b: Vec): Vec => ({ x: a.x + b.x, y: a.y + b.y })
const minus = (a: Vec, b: Vec): Vec => ({ x: a.x - b.x, y: a.y - b.y })
const scale = (a: Vec, k: number): Vec => ({ x: a.x * k, y: a.y * k })
const dot = (a: Vec, b: Vec): number => a.x * b.x + a.y * b.y
