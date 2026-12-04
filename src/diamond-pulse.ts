// A diamond (a square on its corner: every point on it the same Manhattan distance from its
// center) pulsing out from a point until it takes in the whole window, fading as it goes:
// from `opacity` at the start to nothing just as its last corner reaches the window's
// farthest corner, so it's gone by the time it's out of sight. (Or, given a `reach`, only
// that far from the point, in px: a tight one, gone as it gets there.) Over `time` ms, quick at
// first, slowing as it goes. It's on the page, not the window: drawn over everything,
// across the whole page (CSS: .diamond-pulse; cut off at its edges, so it never makes the
// page bigger), it scrolls with the page. filled flat, its
// color going along the name's gradient as it grows, from its red start (--name-color-left)
// `along` of the way to its orange end (--name-color-right); removed once done.
//
// Dithered: so faint a fill over the dark page has only a few dozen levels to fade through,
// and each step down shows across the whole diamond at once. So its opacity varies a
// little from pixel to pixel (by `dither`, in 255ths: a fixed noise), worked out before
// it's rounded to a level, and each step down happens pixel by pixel, spread over time.
// (The opacity is set in the filter, on the diamond drawn solid, so it's rounded only
// once, with the noise.)
const SVG_NS = 'http://www.w3.org/2000/svg'

const svgEl = <K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string> = {}) => {
  const el = document.createElementNS(SVG_NS, tag)
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v)
  return el
}

export function diamondPulse(
  at: { x: number; y: number },
  {
    time,
    opacity,
    along,
    dither,
    reach: given,
  }: { time: number; opacity: number; along: number; dither: number; reach?: number },
): void {
  const svg = svgEl('svg', { 'aria-hidden': 'true' })
  svg.classList.add('diamond-pulse')
  const page = document.documentElement
  svg.style.width = `${page.scrollWidth}px`
  svg.style.height = `${page.scrollHeight}px`
  // where it starts and how far it reaches, on the page (the window's farthest corner: the
  // Manhattan distance to it)
  const center = { x: at.x + scrollX, y: at.y + scrollY }
  const reach = given ?? Math.max(at.x, innerWidth - at.x) + Math.max(at.y, innerHeight - at.y)

  // the noise (one gray value a pixel, in every channel), and the diamond times its opacity
  // plus that noise around it: k1·diamond·noise + k2·diamond, with k1 the noise's spread
  // and k2 the opacity less half of it
  const spread = dither / 255
  const id = `diamond-pulse-${Math.random().toString(36).slice(2)}`
  const filter = svgEl('filter', {
    id,
    filterUnits: 'userSpaceOnUse',
    // (just round the diamond at its biggest)
    x: String(center.x - reach),
    y: String(center.y - reach),
    width: String(2 * reach),
    height: String(2 * reach),
    'color-interpolation-filters': 'sRGB',
  })
  const fade = svgEl('feComposite', { in: 'SourceGraphic', in2: 'noise', operator: 'arithmetic', k1: String(spread) })
  filter.append(
    svgEl('feTurbulence', { type: 'fractalNoise', baseFrequency: '0.9', numOctaves: '1', result: 'grain' }),
    svgEl('feColorMatrix', {
      in: 'grain',
      type: 'matrix',
      values: '1 0 0 0 0  1 0 0 0 0  1 0 0 0 0  1 0 0 0 0',
      result: 'noise',
    }),
    fade,
  )
  const defs = svgEl('defs')
  defs.append(filter)
  const group = svgEl('g', { filter: `url(#${id})` })
  const diamond = svgEl('path', { d: 'M 0 -1 L 1 0 L 0 1 L -1 0 Z' })
  group.append(diamond)
  svg.append(defs, group)
  document.body.append(svg)

  const place = (r: number) => `translate(${center.x}px, ${center.y}px) scale(${r})`
  const style = getComputedStyle(svg)
  const [from, end] = ['--name-color-left', '--name-color-right'].map((name) => style.getPropertyValue(name).trim())
  const to = `color-mix(in srgb, ${from}, ${end} ${along * 100}%)`
  const grow = diamond.animate(
    [
      { transform: place(0.001), fill: from },
      { transform: place(reach), fill: to },
    ],
    { duration: time, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' },
  )
  // its opacity, each frame, in step with its growth (the same eased progress)
  const frame = () => {
    const progress = grow.effect?.getComputedTiming().progress ?? 1
    fade.setAttribute('k2', String(opacity * (1 - (progress ?? 1)) - spread / 2))
    if (grow.playState === 'running') requestAnimationFrame(frame)
  }
  frame()
  grow.finished.then(() => svg.remove())
}
