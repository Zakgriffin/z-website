// Docks the name in the nav: once the top of the name's letters scrolls under the nav, the
// name glides from its place to the nav's top-left corner, shrinking to the dock's font
// size, its letters centered on the nav items' line and starting at the page margin.
// Scrolling back up glides it back into its place.
//
// It's the name itself that moves (there's only ever one): while it's out of its place it
// is pinned to the window (class "docking": fixed, above the nav) and moved and scaled as a
// whole, and an empty placeholder the size it took up holds its place so nothing around it
// shifts. Each frame its place is measured live from the placeholder, so the glide stays on
// it while the page scrolls. Glide time is --dock-time; the docked size is the dock
// element's font-size and its left edge the dock's left padding (CSS).
export function dockName(name: HTMLElement, dock: HTMLElement, nav: HTMLElement): void {
  const placeholder = document.createElement('div')
  placeholder.className = 'name-placeholder'
  let progress = 0 // 0 in its place, 1 docked
  let out = false // out of its place: pinned to the window, placeholder in its place
  let target = 0
  let lastFrame: number | undefined

  // the placeholder takes up what the name did: its letters' width and its height
  const sizePlaceholder = () => {
    placeholder.style.width = name.style.getPropertyValue('--ink-width')
    placeholder.style.height = `${name.offsetHeight}px`
  }

  const leave = () => {
    sizePlaceholder()
    name.before(placeholder)
    name.classList.add('docking')
    out = true
  }

  const land = () => {
    name.classList.remove('docking')
    name.style.transform = ''
    placeholder.remove()
    out = false
  }

  const place = () => {
    if (!out) return
    // where the name's box sits in its place: its letters start at the placeholder's left
    const s = getComputedStyle(name)
    const inkLeft = parseFloat(s.getPropertyValue('--ink-left'))
    const ascent = parseFloat(s.getPropertyValue('--ink-ascent'))
    const p = placeholder.getBoundingClientRect()
    const home = { x: p.left - inkLeft, y: p.top }
    const d = getComputedStyle(dock)
    const k = parseFloat(d.fontSize) / parseFloat(s.fontSize)
    const item = nav.querySelector('a')!.getBoundingClientRect()
    // The name's box ends at its baseline; its letters rise `ascent` above that. Docked,
    // the letters' middle sits on the nav items' middle and their left edge on the margin.
    const docked = {
      x: parseFloat(d.paddingLeft) - k * inkLeft,
      y: item.top + item.height / 2 - k * (name.offsetHeight - ascent / 2),
    }
    const t = easeInOut(progress)
    const x = home.x + (docked.x - home.x) * t
    const y = home.y + (docked.y - home.y) * t
    const scale = 1 + (k - 1) * t
    name.style.transform = `translate(${x}px, ${y}px) scale(${scale})`
  }

  const frame = (now: number) => {
    // (a frame's timestamp can be a touch earlier than when the loop was started)
    const step = Math.max(0, now - lastFrame!) / cssTime(dock, '--dock-time')
    lastFrame = now
    progress = target ? Math.min(1, progress + step) : Math.max(0, progress - step)
    if (progress > 0 && !out) leave()
    if (progress === 0 && out) land()
    place()
    if (progress !== target) requestAnimationFrame(frame)
    else lastFrame = undefined
  }

  // the top of the name's letters, in the window: from its place when it's out of it
  const lettersTop = () => {
    const ascent = parseFloat(getComputedStyle(name).getPropertyValue('--ink-ascent'))
    const bottom = (out ? placeholder : name).getBoundingClientRect().bottom
    return bottom - ascent
  }

  const check = () => {
    const want = lettersTop() < nav.getBoundingClientRect().bottom ? 1 : 0
    if (want === target) return
    target = want
    if (lastFrame === undefined) {
      lastFrame = performance.now()
      requestAnimationFrame(frame)
    }
  }

  addEventListener('scroll', check, { passive: true })
  new ResizeObserver(() => {
    if (out) sizePlaceholder()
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
