// A diamond (a square on its corner: every point on it the same Manhattan distance from its
// center) pulsing out from a point until it takes in the whole window, fading as it goes:
// from `opacity` at the start to nothing just as its last corner reaches the window's
// farthest corner, so it's gone by the time it's out of sight. (Or, given a `reach`, only
// that far from the point, in px: a tight one, gone as it gets there.) Over `time` ms, quick at
// first, slowing as it goes. It's on the page, not the window: drawn over everything
// (CSS: .diamond-pulse), over the window as it starts (cut off there, below), it scrolls
// with the page. Filled flat, its color going along the name's gradient as it grows, from
// its red start (--name-color-left) `along` of the way to its orange end
// (--name-color-right); removed once done.
//
// A square turned on its corner, at its full size, scaled up from nothing, its color a
// second square of the end color fading in over it: only its transform and opacity change,
// so it's drawn once and the browser only moves and blends it, never drawing it again as it
// goes. (It was an SVG diamond, dithered by a noise filter, redrawn every frame: scrolling
// fast while it ran, the browser fell behind drawing the page, blank for a frame now and
// then.)
export function diamondPulse(
  at: { x: number; y: number },
  {
    time,
    opacity,
    along,
    reach: given,
  }: { time: number; opacity: number; along: number; reach?: number },
): void {
  // where it starts and how far it reaches, on the page (the window's farthest corner: the
  // Manhattan distance to it)
  const center = { x: at.x + scrollX, y: at.y + scrollY }
  const reach = given ?? Math.max(at.x, innerWidth - at.x) + Math.max(at.y, innerHeight - at.y)
  // its box only as big as what's seen of it: the window as it starts, cut to its reach
  const box = {
    left: Math.max(scrollX, center.x - reach),
    top: Math.max(scrollY, center.y - reach),
    // (the window less its scroll bars, so it never makes the page wider)
    right: Math.min(scrollX + document.documentElement.clientWidth, center.x + reach),
    bottom: Math.min(scrollY + document.documentElement.clientHeight, center.y + reach),
  }
  const pulse = document.createElement('div')
  pulse.className = 'diamond-pulse'
  pulse.setAttribute('aria-hidden', 'true')
  Object.assign(pulse.style, {
    left: `${box.left}px`,
    top: `${box.top}px`,
    width: `${box.right - box.left}px`,
    height: `${box.bottom - box.top}px`,
  })
  // the square: its corners `reach` from its middle, so its side is reach·√2
  const side = reach * Math.SQRT2
  const shape = document.createElement('div')
  Object.assign(shape.style, {
    left: `${center.x - box.left - side / 2}px`,
    top: `${center.y - box.top - side / 2}px`,
    width: `${side}px`,
    height: `${side}px`,
  })
  const toColor = document.createElement('div')
  shape.append(toColor)
  pulse.append(shape)
  document.body.append(pulse)

  const style = getComputedStyle(pulse)
  const [from, end] = ['--name-color-left', '--name-color-right'].map((name) => style.getPropertyValue(name).trim())
  shape.style.background = from
  toColor.style.background = `color-mix(in srgb, ${from}, ${end} ${along * 100}%)`
  const timing = { duration: time, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' }
  const grow = shape.animate(
    [
      { transform: 'rotate(45deg) scale(0.001)', opacity },
      { transform: 'rotate(45deg) scale(1)', opacity: 0 },
    ],
    timing,
  )
  toColor.animate([{ opacity: 0 }, { opacity: 1 }], timing)
  grow.finished.then(() => pulse.remove())
}
