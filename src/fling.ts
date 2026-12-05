// Dragging that flings, shared by the honeycomb, the face and the projects' bar: the pointer's movement while
// held, and on letting go, its speed and direction over its last moment of movement
// (FLING_WINDOW) to carry on at. Let go of a still pointer and that's no speed at all.
// What's dragged then keeps the fling's speed, except that one faster than its own top
// speed eases back down to it (`slowToMax`).

// how far back (ms) the pointer's movement counts toward a fling's speed and direction
const FLING_WINDOW = 80
// a touch drags only if it first goes within this many degrees of sideways (steeper, it
// scrolls the page), decided once it's gone this many px
const TOUCH_DRAG_ANGLE = 40
const DECIDE_DISTANCE = 6

// screen pixels per ms
export type Velocity = { x: number; y: number }

export interface DragHandlers {
  grab?: () => void // the pointer went down
  move: (dx: number, dy: number) => void // it moved this far (screen pixels) while held
  release: (velocity: Velocity) => void // it let go, moving this fast
}

// Drag `el` with the pointer; `held()` is whether it's being dragged now. Pressed on `el`,
// the drag then follows the pointer anywhere: its moves and its letting go are listened for
// on the whole window while held (not only on `el`, nor trusting pointer capture alone),
// so letting go off `el` still ends it. (No text gets selected along the way.)
//
// A touch is either a drag or the page's scroll, told apart by which way it first goes:
// once it's gone DECIDE_DISTANCE, within TOUCH_DRAG_ANGLE of sideways it's a drag (from
// then on, the page doesn't scroll with it), anything steeper is the page's (it's let go
// without ever being grabbed). Until then it's neither. (CSS leaves touches on `el` free to
// scroll the page either way; it's this that stops the drags' scroll, as they start.)
export function dragToFling(el: Element, on: DragHandlers): { held: () => boolean } {
  // while held: the pointer's recent positions and when
  let recent: { x: number; y: number; t: number }[] | undefined
  // a touch not yet a drag or a scroll: where it went down
  let undecided: { x: number; y: number } | undefined
  el.addEventListener('pointerdown', (e) => {
    const p = e as PointerEvent
    p.preventDefault()
    el.setPointerCapture(p.pointerId)
    addEventListener('pointermove', move)
    addEventListener('pointerup', release)
    addEventListener('pointercancel', release)
    if (p.pointerType === 'touch') undecided = { x: p.clientX, y: p.clientY }
    else grab(p)
  })
  // (touchmove comes after the pointermove that decided; cancelled before the page starts
  // scrolling, it never does)
  el.addEventListener('touchmove', (e) => recent && e.cancelable && e.preventDefault(), { passive: false })
  const grab = (p: PointerEvent) => {
    recent = [{ x: p.clientX, y: p.clientY, t: p.timeStamp }]
    on.grab?.()
  }
  const move = (e: Event) => {
    const p = e as PointerEvent
    if (undecided) {
      const dx = Math.abs(p.clientX - undecided.x)
      const dy = Math.abs(p.clientY - undecided.y)
      if (Math.hypot(dx, dy) < DECIDE_DISTANCE) return
      undecided = undefined
      if (dy > dx * Math.tan((TOUCH_DRAG_ANGLE * Math.PI) / 180)) return stop()
      grab(p)
      return
    }
    if (!recent) return
    const last = recent[recent.length - 1]
    on.move(p.clientX - last.x, p.clientY - last.y)
    // every position the pointer passed through since the last event: when a frame runs
    // long, the browser hands its moves over as one event, with the rest inside it
    const passed = p.getCoalescedEvents?.() ?? []
    const samples = (passed.length ? passed : [p]).map((q) => ({ x: q.clientX, y: q.clientY, t: q.timeStamp }))
    const now = samples[samples.length - 1].t
    recent = [...recent, ...samples].filter((q) => now - q.t <= FLING_WINDOW)
  }
  const stop = () => {
    removeEventListener('pointermove', move)
    removeEventListener('pointerup', release)
    removeEventListener('pointercancel', release)
  }
  const release = (e: Event) => {
    stop()
    undecided = undefined
    if (!recent) return
    // (cancelled, the browser took the gesture over, to scroll the page: let go, no fling)
    if (e.type === 'pointercancel') {
      recent = undefined
      on.release({ x: 0, y: 0 })
      return
    }
    const t = (e as PointerEvent).timeStamp
    const window = recent.filter((q) => t - q.t <= FLING_WINDOW)
    const first = window[0]
    const last = window[window.length - 1]
    recent = undefined
    on.release(
      window.length > 1 && last.t > first.t
        ? { x: (last.x - first.x) / (last.t - first.t), y: (last.y - first.y) / (last.t - first.t) }
        : { x: 0, y: 0 },
    )
  }
  return { held: () => recent !== undefined }
}

// A speed `dt` ms on: as it was if no faster than `max`, else eased back toward it, most
// of the way over `slowdownTime` ms.
export const slowToMax = (speed: number, max: number, dt: number, slowdownTime: number): number =>
  speed > max ? max + (speed - max) * Math.exp(-dt / slowdownTime) : speed
