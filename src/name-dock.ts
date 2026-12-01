// Docks the name in the nav: once the top of the name's letters scrolls under the nav, a
// copy of it glides from where the name is to the nav's top-left corner, shrinking to the
// dock's font size, its letters centered on the nav items' line and starting at the page
// margin. Scrolling back up glides it back onto the name.
//
// The copy is a clone of the name (same gradient, letter spacing and fitted metrics) in a
// fixed layer above the nav, moved and scaled as a whole; while it's out the name itself
// is hidden. Each frame both ends are measured live, so the glide stays on the name while
// the page scrolls. Glide time is --dock-time; the docked size is the dock's font-size and
// its left edge the dock's left padding (CSS).
export function dockName(name: HTMLElement, dock: HTMLElement, nav: HTMLElement): void {
  let copy: HTMLElement | undefined
  let progress = 0 // 0 on the name, 1 docked
  let target = 0
  let lastFrame: number | undefined

  // a fresh copy, from the name as it is now (its size follows the window)
  const refresh = () => {
    copy = name.cloneNode(true) as HTMLElement
    copy.removeAttribute('id')
    copy.classList.add('name-copy')
    dock.replaceChildren(copy)
  }

  const place = () => {
    if (!copy) return
    const r = name.getBoundingClientRect()
    const s = getComputedStyle(name)
    const d = getComputedStyle(dock)
    const inkLeft = parseFloat(s.getPropertyValue('--ink-left'))
    const ascent = parseFloat(s.getPropertyValue('--ink-ascent'))
    const k = parseFloat(d.fontSize) / parseFloat(s.fontSize)
    const item = nav.querySelector('a')!.getBoundingClientRect()
    // The name's box ends at its baseline; its letters rise `ascent` above that. Docked,
    // the letters' middle sits on the nav items' middle and their left edge on the margin.
    const docked = {
      x: parseFloat(d.paddingLeft) - k * inkLeft,
      y: item.top + item.height / 2 - k * (r.height - ascent / 2),
      k,
    }
    const t = easeInOut(progress)
    const x = r.left + (docked.x - r.left) * t
    const y = r.top + (docked.y - r.top) * t
    const scale = 1 + (docked.k - 1) * t
    copy.style.transform = `translate(${x}px, ${y}px) scale(${scale})`
  }

  const frame = (now: number) => {
    const step = (now - lastFrame!) / cssTime(dock, '--dock-time')
    lastFrame = now
    progress = target ? Math.min(1, progress + step) : Math.max(0, progress - step)
    const out = progress > 0
    name.classList.toggle('docked-away', out)
    dock.classList.toggle('on', out)
    place()
    if (progress !== target) requestAnimationFrame(frame)
    else lastFrame = undefined
  }

  const check = () => {
    const r = name.getBoundingClientRect()
    const ascent = parseFloat(getComputedStyle(name).getPropertyValue('--ink-ascent'))
    const want = r.bottom - ascent < nav.getBoundingClientRect().bottom ? 1 : 0
    if (want !== target) {
      if (want && progress === 0) refresh()
      target = want
      if (lastFrame === undefined) {
        lastFrame = performance.now()
        requestAnimationFrame(frame)
      }
    }
  }

  addEventListener('scroll', check, { passive: true })
  new ResizeObserver(() => {
    if (progress > 0) refresh()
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
