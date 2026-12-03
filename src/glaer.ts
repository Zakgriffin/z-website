// The Glaer mark at the bottom of the page, inlined so it can move: CSS turns its head level
// on hover, wags its tail and blinks its eyes (style.css); here, now and then, one of its
// ears, picked at random, twitches outward and back; and held down on its head, it's being
// pet (.petted, till the press ends wherever the pointer is then, and for at least `petMin`
// from its start, so a quick click pets it too: CSS closes its eyes and
// nuzzles its head), and its head leans toward the pointer as it moves, as if keeping the
// top of its head under the hand (--lean: by how far across the pointer is from the head's
// pivot, sideways only, leanMax once it's leanReach of the head's width away).
//
// An ear is two triangles standing on its base (where it meets the head, marked in
// glaer.svg). Turning the whole ear would lift its base off the head, so a twitch moves only
// the corners off the base, turning them about the base's middle; the triangles bend to
// follow, and the base stays put.
import svg from './assets/glaer.svg?raw'

export interface GlaerOptions {
  twitchEvery: [number, number] // ms between twitches: at least, at most (picked evenly between)
  twitchAngle: number // degrees an ear's free corners turn outward
  twitchTime: number // ms a twitch takes, out and back
  leanMax: number // degrees the head leans toward the pointer at most, being pet
  leanReach: number // share of the head's width to the side the pointer is when it leans the most
  petMin: number // ms a press pets it for at least, however quick
  petWag: number // how many times as fast its tail wags while it's being pet
}

type Point = [number, number]

// a triangle's corners from its path data (absolute M/L corners, as glaer.svg's are)
const cornersOf = (d: string): Point[] => {
  const n = (d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number)
  const corners: Point[] = []
  for (let i = 0; i + 1 < n.length; i += 2) corners.push([n[i], n[i + 1]])
  return corners
}
const pathOf = (corners: Point[]) => `M${corners.map(([x, y]) => `${x} ${y}`).join('L')}Z`

export function drawGlaer(el: HTMLElement, { twitchEvery, twitchAngle, twitchTime, leanMax, leanReach, petMin, petWag }: GlaerOptions): void {
  el.insertAdjacentHTML('afterbegin', svg)

  const head = el.querySelector<SVGGElement>('.glaer-tilt')!
  // the head's pivot is the origin of the group the tilt sits in
  const pivotGroup = head.parentNode as SVGGElement
  const lean = (e: PointerEvent) => {
    const pivot = new DOMPoint(0, 0).matrixTransform(pivotGroup.getScreenCTM()!)
    const across = (e.clientX - pivot.x) / (head.getBoundingClientRect().width * leanReach)
    el.style.setProperty('--lean', `${Math.max(-1, Math.min(1, across)) * leanMax}deg`)
  }
  // The tail wags faster while it's pet: its CSS animation sped up where it is (changing its
  // duration in CSS would jump it to wherever the new one would be by now)
  const wagging = (rate: number) => {
    for (const a of el.querySelector('.glaer-wag')!.getAnimations()) a.updatePlaybackRate(rate)
  }
  // when the press started, and the end of the petting after a quick one, waiting
  let pressedAt = 0
  let ending: number | undefined
  const release = () => {
    removeEventListener('pointerup', release)
    removeEventListener('pointercancel', release)
    ending = setTimeout(
      () => {
        el.classList.remove('petted')
        wagging(1)
        removeEventListener('pointermove', lean)
      },
      Math.max(0, pressedAt + petMin - performance.now()),
    )
  }
  head.addEventListener('pointerdown', (e) => {
    e.preventDefault()
    clearTimeout(ending)
    pressedAt = performance.now()
    el.classList.add('petted')
    wagging(petWag)
    lean(e)
    addEventListener('pointermove', lean)
    addEventListener('pointerup', release)
    addEventListener('pointercancel', release)
  })

  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return

  const ears = Array.from(el.querySelectorAll<SVGGElement>('.glaer-ear')).map((ear) => {
    const base = (ear.dataset.base ?? '').split(' ').map((p) => p.split(',').map(Number) as Point)
    const pivot: Point = [(base[0][0] + base[1][0]) / 2, (base[0][1] + base[1][1]) / 2]
    const onBase = ([x, y]: Point) => base.some(([bx, by]) => Math.hypot(x - bx, y - by) < 1e-3)
    const paths = Array.from(ear.querySelectorAll('path')).map((path) => ({ path, corners: cornersOf(path.getAttribute('d')!) }))
    // outward: the left ear turns anticlockwise, the right one clockwise
    const outward = ear.dataset.side === 'left' ? -1 : 1
    // the ear with its free corners turned by `degrees`
    const turn = (degrees: number) => {
      const a = (degrees * Math.PI) / 180
      const [cos, sin] = [Math.cos(a), Math.sin(a)]
      const moved = (p: Point): Point => {
        if (onBase(p)) return p
        const [dx, dy] = [p[0] - pivot[0], p[1] - pivot[1]]
        return [pivot[0] + dx * cos - dy * sin, pivot[1] + dx * sin + dy * cos]
      }
      for (const { path, corners } of paths) path.setAttribute('d', pathOf(corners.map(moved)))
    }
    return { turn, outward }
  })

  // one twitch: out and back, easing in and out (half a sine), then the next one later
  const twitch = () => {
    const ear = ears[Math.floor(Math.random() * ears.length)]
    const start = performance.now()
    const frame = (now: number) => {
      const t = Math.min(1, (now - start) / twitchTime)
      ear.turn(ear.outward * twitchAngle * Math.sin(Math.PI * t) ** 2)
      if (t < 1) requestAnimationFrame(frame)
      else later()
    }
    requestAnimationFrame(frame)
  }
  const later = () => setTimeout(twitch, twitchEvery[0] + Math.random() * (twitchEvery[1] - twitchEvery[0]))
  later()
}
