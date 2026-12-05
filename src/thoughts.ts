// Thoughts beside the face: a column of short lines scrolling up through a window `shown`
// lines tall, one line every `every` ms. A line fades out as it leaves the top and in as it
// comes in at the bottom; past the last, the first comes round again. The middle line of
// the window is "thought" (lit in the line color, the rest dim), and a line runs from
// inside the head out to it.
//
// The window's lines are slots 0..shown-1, top down; a thought's slot is CSS's to place
// (--slot, in lines) and to fade (shown or not), so script only counts. Slots run from -1
// (just left the top) to count-2 (waiting below), round and round: each step every thought
// moves up one, and the one that left the top last step jumps (unseen) to the bottom.
// Each step is passed on to `onStep`.
//
// The line starts at a point on the forehead, which face.ts finds on the model and projects
// onto its canvas each time it draws (`pointAt`); until then there's no line. It runs out
// to a jog, along to the window's middle (the thought's line), and back in to
// `--thought-gap` short of the window's right side. The jog is in line with the nav's tick
// for the Me chapter (`tickX`, in the window): the Me item's (wide, the window left of the
// face: the canvas's left edge, as that tick sizes the face), or folded into the menu
// button (narrow, the window under the face), the button's. It only scrolls while in view. The lengths it reads are registered
// (@property) so they read back in px.
export interface ThoughtOptions {
  every: number // ms between scrolling up a line
  shown: number // lines in view at once (odd, so one is in the middle)
}

// Where on the face the line starts: shares of its width and height from its top-left.
export type FacePoint = { x: number; y: number }

export function thoughtLine(
  list: HTMLElement,
  face: HTMLElement,
  svg: SVGSVGElement,
  tickX: () => number,
  options: ThoughtOptions,
  onStep?: () => void,
): { pointAt: (point: FacePoint) => void } {
  const thoughts = Array.from(list.children) as HTMLElement[]
  const path = svg.querySelector('path')!
  const middle = Math.floor(options.shown / 2)
  list.style.setProperty('--shown', String(options.shown))
  let point: FacePoint | undefined

  const draw = () => {
    if (!point) return
    const box = svg.getBoundingClientRect()
    const s = getComputedStyle(svg)
    const f = face.getBoundingClientRect()
    const l = list.getBoundingClientRect()
    const anchor = { x: f.left + f.width * point.x - box.left, y: f.top + f.height * point.y - box.top }
    const gap = parseFloat(s.getPropertyValue('--thought-gap'))
    const end = l.right - box.left + gap
    const jog = tickX() - box.left
    // the window's middle line is the middle of the window (it's an odd number of lines)
    const y = l.top + l.height / 2 - box.top
    path.setAttribute('d', `M ${anchor.x} ${anchor.y} H ${jog} V ${y} H ${end}`)
  }

  // each thought's slot: in order from the top of the window, the last just gone above it
  const slots = thoughts.map((_, i) => ((i + 1) % thoughts.length) - 1)
  const place = () => {
    thoughts.forEach((t, i) => {
      t.style.setProperty('--slot', String(slots[i]))
      t.classList.toggle('shown', slots[i] >= 0 && slots[i] < options.shown)
      t.classList.toggle('thinking', slots[i] === middle)
    })
  }
  place()

  const step = () => {
    thoughts.forEach((t, i) => {
      slots[i]--
      if (slots[i] < -1) {
        // round to the bottom, out of sight, at once
        slots[i] = thoughts.length - 2
        t.classList.add('jumping')
      }
    })
    place()
    onStep?.()
    // let the jump land before moves animate again
    requestAnimationFrame(() => requestAnimationFrame(() => thoughts.forEach((t) => t.classList.remove('jumping'))))
  }

  let timer: number | undefined
  new IntersectionObserver(([entry]) => {
    clearInterval(timer)
    if (entry.isIntersecting) timer = setInterval(step, options.every)
  }).observe(svg)
  new ResizeObserver(draw).observe(document.documentElement)
  return {
    pointAt: (p) => {
      point = p
      draw()
    },
  }
}
