// Docks the name in the nav: once the top of the name's letters scrolls under the nav, the
// name glides from its place to the nav's top-left corner, shrinking to the dock's font
// size, its letters centered on the nav items' line and starting at the page margin.
// Scrolling back up glides it back into its place.
//
// The name is one drawing (`drawing`, its letters' ink edge to edge: glyph-text.ts), and
// it's that drawing that moves; there's never a copy. Its element (`name`) keeps its place
// and size in the page all along (CSS sizes it, not the drawing), so nothing around it
// shifts. While out of its place the drawing is pinned to the window (class "docking":
// fixed, above the nav) and moved and scaled as a whole from its top-left corner; each
// frame its place is measured live from the element, so the glide stays on it while the
// page scrolls. Glide time is --dock-time; the docked size is the dock element's font-size
// (the drawing's em is its width over its ink's width in em, `emWidth`) and its left edge
// the dock's left padding (CSS).
export function dockName(name: HTMLElement, drawing: SVGSVGElement, emWidth: number, dock: HTMLElement, nav: HTMLElement): void {
  let progress = 0 // 0 in its place, 1 docked
  let target = 0
  let lastFrame: number | undefined

  const place = () => {
    const out = progress > 0
    drawing.classList.toggle('docking', out)
    if (!out) {
      drawing.style.transform = ''
      return
    }
    const home = name.getBoundingClientRect()
    const d = getComputedStyle(dock)
    const k = (parseFloat(d.fontSize) * emWidth) / home.width
    const item = nav.querySelector('a')!.getBoundingClientRect()
    // Docked, the letters' middle sits on the nav items' middle and their left edge on the
    // margin.
    const docked = { x: parseFloat(d.paddingLeft), y: item.top + item.height / 2 - (k * home.height) / 2 }
    const t = easeInOut(progress)
    const x = home.left + (docked.x - home.left) * t
    const y = home.top + (docked.y - home.top) * t
    const scale = 1 + (k - 1) * t
    drawing.style.transform = `translate(${x}px, ${y}px) scale(${scale})`
  }

  const frame = (now: number) => {
    // (a frame's timestamp can be a touch earlier than when the loop was started)
    const step = Math.max(0, now - lastFrame!) / cssTime(dock, '--dock-time')
    lastFrame = now
    progress = target ? Math.min(1, progress + step) : Math.max(0, progress - step)
    place()
    if (progress !== target) requestAnimationFrame(frame)
    else lastFrame = undefined
  }

  // docked once the top of the name's letters (its element's top: the drawing is its ink)
  // is under the nav
  const check = () => {
    const want = name.getBoundingClientRect().top < nav.getBoundingClientRect().bottom ? 1 : 0
    if (want === target) return
    target = want
    if (lastFrame === undefined) {
      lastFrame = performance.now()
      requestAnimationFrame(frame)
    }
  }

  addEventListener('scroll', check, { passive: true })
  new ResizeObserver(() => {
    place()
    check()
  }).observe(document.documentElement)
}

const easeInOut = (t: number): number => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)

// A CSS time custom property (e.g. "300ms" or "0.3s") in milliseconds.
const cssTime = (el: Element, name: string): number => {
  const value = getComputedStyle(el).getPropertyValue(name).trim()
  return value.endsWith('ms') ? parseFloat(value) : parseFloat(value) * 1000
}
