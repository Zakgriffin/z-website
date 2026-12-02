// Dragging that flings, shared by the honeycomb and the face: the pointer's movement while
// held, and on letting go, its speed and direction over its last moment of movement
// (FLING_WINDOW) to carry on at. Let go of a still pointer and that's no speed at all.
// What's dragged then keeps the fling's speed, except that one faster than its own top
// speed eases back down to it (`slowToMax`).

// how far back (ms) the pointer's movement counts toward a fling's speed and direction
const FLING_WINDOW = 80

// screen pixels per ms
export type Velocity = { x: number; y: number }

export interface DragHandlers {
  grab?: () => void // the pointer went down
  move: (dx: number, dy: number) => void // it moved this far (screen pixels) while held
  release: (velocity: Velocity) => void // it let go, moving this fast
}

// Drag `el` with the pointer; `held()` is whether it's being dragged now.
export function dragToFling(el: Element, on: DragHandlers): { held: () => boolean } {
  // while held: the pointer's recent positions and when
  let recent: { x: number; y: number; t: number }[] | undefined
  el.addEventListener('pointerdown', (e) => {
    const p = e as PointerEvent
    recent = [{ x: p.clientX, y: p.clientY, t: p.timeStamp }]
    el.setPointerCapture(p.pointerId)
    on.grab?.()
  })
  el.addEventListener('pointermove', (e) => {
    if (!recent) return
    const p = e as PointerEvent
    const last = recent[recent.length - 1]
    on.move(p.clientX - last.x, p.clientY - last.y)
    // every position the pointer passed through since the last event: when a frame runs
    // long, the browser hands its moves over as one event, with the rest inside it
    const passed = p.getCoalescedEvents?.() ?? []
    const samples = (passed.length ? passed : [p]).map((q) => ({ x: q.clientX, y: q.clientY, t: q.timeStamp }))
    const now = samples[samples.length - 1].t
    recent = [...recent, ...samples].filter((q) => now - q.t <= FLING_WINDOW)
  })
  const release = (e: Event) => {
    if (!recent) return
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
  el.addEventListener('pointerup', release)
  el.addEventListener('pointercancel', release)
  return { held: () => recent !== undefined }
}

// A speed `dt` ms on: as it was if no faster than `max`, else eased back toward it, most
// of the way over `slowdownTime` ms.
export const slowToMax = (speed: number, max: number, dt: number, slowdownTime: number): number =>
  speed > max ? max + (speed - max) * Math.exp(-dt / slowdownTime) : speed
