// Hovering an element, less the things in it matching `except` (its own controls, say: the
// pointer on one of those is on that, not on it).
// Only a pointer that hovers counts: a touch screen has none, but after a tap the browser
// calls the tapped thing hovered (and sends the hover events) until the next tap elsewhere,
// so hover effects would start on a press and stick. There, nothing is hovered (CSS: hover
// rules sit in @media (hover: hover)); a finger on a screen that also has a mouse isn't
// hovering either (`hovers`).

const canHover = matchMedia('(hover: hover)')

// whether this pointer event is from a pointer that hovers (a mouse or pen, not a finger)
export const hovers = (e: PointerEvent) => e.pointerType !== 'touch'

export const isHovered = (el: Element, except?: string) =>
  canHover.matches && el.matches(':hover') && !(except && el.querySelector(`:is(${except}):hover`))

// `enter` as the pointer comes onto it (or back off one of those onto it), `leave` as it goes
// off it (or onto one of those)
export function onHover(
  el: HTMLElement,
  enter: (e: PointerEvent) => void,
  leave: () => void,
  except?: string,
): void {
  let on = false
  const set = (now: boolean, e: PointerEvent) => {
    if (now === on) return
    on = now
    if (now) enter(e)
    else leave()
  }
  el.addEventListener('pointerover', (e) => hovers(e) && set(!(except && (e.target as Element).closest(except)), e))
  el.addEventListener('pointerleave', (e) => set(false, e))
}
