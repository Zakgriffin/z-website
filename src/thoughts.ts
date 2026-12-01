// Thoughts beside the face: a column of short lines, one at a time "thought" (lit in the
// line color, the rest dim), with a line running from inside the head out to it. Every
// `every` ms the next one is thought and the line glides over to it.
//
// The line starts at a point on the forehead, which face.ts finds on the model and projects
// onto its canvas each time it draws (`pointAt`); until then there's no line. It runs left
// to a jog `--thought-tick` past the thoughts' right edge, along to the thought's height,
// and back in to `--thought-gap` short of it. Glide time is --thought-glide (CSS). It only
// cycles while in view. The two lengths are registered (@property) so they read back in px.
export interface ThoughtOptions {
  every: number // ms each thought is held
}

// Where on the face the line starts: shares of its width and height from its top-left.
export type FacePoint = { x: number; y: number }

export function thoughtLine(
  thoughts: HTMLElement[],
  face: HTMLElement,
  svg: SVGSVGElement,
  options: ThoughtOptions,
): { pointAt: (point: FacePoint) => void } {
  const path = svg.querySelector('path')!
  let point: FacePoint | undefined
  let active = 0
  let y: number | undefined // the line's height at the thought end, as last drawn
  let glide: { from: number; start: number } | undefined
  let frame: number | undefined

  const draw = (now: number) => {
    frame = undefined
    const box = svg.getBoundingClientRect()
    const s = getComputedStyle(svg)
    const f = face.getBoundingClientRect()
    if (!point) return
    const anchor = { x: f.left + f.width * point.x - box.left, y: f.top + f.height * point.y - box.top }
    const right = Math.max(...thoughts.map((t) => t.getBoundingClientRect().right)) - box.left
    const end = right + parseFloat(s.getPropertyValue('--thought-gap'))
    const jog = end + parseFloat(s.getPropertyValue('--thought-tick'))
    const t = thoughts[active].getBoundingClientRect()
    const to = t.top + t.height / 2 - box.top
    let along = 1
    if (glide) {
      along = Math.min(1, Math.max(0, now - glide.start) / cssTime(svg, '--thought-glide'))
      y = glide.from + (to - glide.from) * easeInOut(along)
      if (along === 1) glide = undefined
    } else y = to
    path.setAttribute('d', `M ${anchor.x} ${anchor.y} H ${jog} V ${y} H ${end}`)
    if (along < 1) frame = requestAnimationFrame(draw)
  }
  const redraw = () => {
    if (frame === undefined) frame = requestAnimationFrame(draw)
  }

  const think = (i: number) => {
    thoughts[active].classList.remove('thinking')
    active = i
    thoughts[active].classList.add('thinking')
    if (y !== undefined) glide = { from: y, start: performance.now() }
    redraw()
  }
  think(0)

  let timer: number | undefined
  new IntersectionObserver(([entry]) => {
    clearInterval(timer)
    if (entry.isIntersecting) timer = setInterval(() => think((active + 1) % thoughts.length), options.every)
  }).observe(svg)
  new ResizeObserver(redraw).observe(document.documentElement)
  return {
    pointAt: (p) => {
      point = p
      redraw()
    },
  }
}

const easeInOut = (t: number): number => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)

// A CSS time custom property (e.g. "300ms" or "0.3s") in milliseconds.
const cssTime = (el: Element, name: string): number => {
  const value = getComputedStyle(el).getPropertyValue(name).trim()
  return value.endsWith('ms') ? parseFloat(value) : parseFloat(value) * 1000
}
