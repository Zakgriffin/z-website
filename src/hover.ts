// Hovering an element, less the things in it matching `except` (its own controls, say: the
// pointer on one of those is on that, not on it).

export const isHovered = (el: Element, except?: string) =>
  el.matches(':hover') && !(except && el.querySelector(`:is(${except}):hover`))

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
  el.addEventListener('pointerover', (e) => set(!(except && (e.target as Element).closest(except)), e))
  el.addEventListener('pointerleave', (e) => set(false, e))
}
