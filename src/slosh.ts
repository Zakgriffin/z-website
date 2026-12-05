// The name as liquid in a glass, on phones (the narrow layout). A tap on it asks for the
// device's orientation (the DeviceOrientation API: iOS asks the viewer, elsewhere it's on).
// Once readings come in, the name stops being filled: its letters are outlines, and liquid
// fills them up to a level, its surface kept level with the real ground as the phone tilts,
// so the letters are the glass: where the liquid is they're full, elsewhere just outline.
// Both are in the name's gradient.
//
// The surface doesn't snap to level: it swings there on a spring, a little past and back
// (that's the slosh), and swinging raises ripples on it that run along and die away.
// Outside the narrow layout the name is filled as before.
//
// The liquid is a shape in the drawing's own units (font units, the letters' box: glyph-
// text.ts) that clips the gradient already shown through the letters; the outlines are the
// letters again, stroked in the gradient, `outline` px wide however the drawing is scaled.
import { SVG_NS } from './text-draw.ts'
import type { GlyphText } from './glyph-text.ts'

export interface SloshOptions {
  fill: number // share of the letters' height the liquid comes up to, held level
  stiffness: number // how hard the surface swings back to level (per s²)
  damping: number // how fast its swinging dies away (per s)
  wave: number // ripple height per rad/s the surface turns at (share of the letters' height)
  waveMax: number // the tallest a ripple gets (share of the letters' height)
  waveLength: number // share of the letters' height
  waveSpeed: number // wavelengths a ripple runs per second
  waveDecay: number // how fast ripples die away (per s)
  flat: number // below this share of gravity in the screen's plane (the phone lying flat), the level last seen is kept
  outline: number // px
}

type PermissionAsking = { requestPermission?: () => Promise<'granted' | 'denied'> }

export function sloshOnTap(el: HTMLElement, glyph: GlyphText, options: SloshOptions): void {
  const narrow = () => document.documentElement.classList.contains('narrow')
  let asked = false
  el.addEventListener('click', async () => {
    if (asked || !narrow() || typeof DeviceOrientationEvent === 'undefined') return
    asked = true
    const ask = (DeviceOrientationEvent as unknown as PermissionAsking).requestPermission
    if (ask && (await ask().catch(() => 'denied')) !== 'granted') {
      asked = false // (asked again on the next tap)
      return
    }
    let liquid: ((e: DeviceOrientationEvent) => void) | undefined
    addEventListener('deviceorientation', (e) => {
      if (e.beta === null || e.gamma === null) return // (no sensor: stays filled)
      liquid ??= pour(glyph, options, narrow)
      liquid(e)
    })
  })
}

// Turns the name into liquid and outlines; gives back what takes each orientation reading.
function pour(glyph: GlyphText, options: SloshOptions, shown: () => boolean): (e: DeviceOrientationEvent) => void {
  const { svg, ink, paint, letters } = glyph
  const el = <K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string>) => {
    const e = document.createElementNS(SVG_NS, tag)
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v)
    return e
  }

  const id = `slosh-${Math.random().toString(36).slice(2)}`
  const surface = el('path', {})
  const clip = el('clipPath', { id, clipPathUnits: 'userSpaceOnUse' })
  clip.append(surface)
  svg.querySelector('defs')!.append(clip)
  const outlines = el('g', { fill: 'none', stroke: glyph.gradient, 'stroke-linejoin': 'round' })
  for (const { group, path } of letters) {
    const g = el('g', { transform: group.getAttribute('transform') ?? '' })
    g.append(el('path', { d: path.getAttribute('d') ?? '', 'vector-effect': 'non-scaling-stroke', 'stroke-width': String(options.outline) }))
    outlines.append(g)
  }
  svg.append(outlines)

  // The surface: through the level's point at the letters' middle, at an angle (on the
  // screen, y down: 0 is level), the liquid on the side away from up
  const H = ink.height
  const center = { x: ink.x + ink.width / 2, y: ink.y + H * (1 - options.fill) }
  const reach = 2 * Math.hypot(ink.width, H) // past the letters every way, whatever the angle
  const step = (options.waveLength * H) / 8
  let angle = 0
  let target = 0
  let spin = 0 // rad/s
  let ripple = 0 // height, font units
  let last: number | undefined
  let on = false

  const shape = (time: number) => {
    const t = { x: Math.cos(angle), y: Math.sin(angle) }
    const down = { x: -Math.sin(angle), y: Math.cos(angle) }
    const at = (s: number, off: number) => `${center.x + t.x * s + down.x * off} ${center.y + t.y * s + down.y * off}`
    const points: string[] = []
    for (let s = -reach; s <= reach; s += step) {
      points.push(at(s, -ripple * Math.sin(2 * Math.PI * (s / (options.waveLength * H) - options.waveSpeed * time))))
    }
    return `M${points.join('L')}L${at(reach, 2 * reach)}L${at(-reach, 2 * reach)}Z`
  }

  const frame = (now: number) => {
    requestAnimationFrame(frame)
    const show = shown()
    if (show !== on) {
      on = show
      if (on) paint.setAttribute('clip-path', `url(#${id})`)
      else paint.removeAttribute('clip-path')
      outlines.style.display = on ? '' : 'none'
    }
    const dt = last === undefined ? 0 : Math.min(0.05, (now - last) / 1000) // (a long gap: as if a short one)
    last = now
    let off = target - angle
    off = Math.atan2(Math.sin(off), Math.cos(off)) // the short way round
    spin += (options.stiffness * off - options.damping * spin) * dt
    angle += spin * dt
    ripple = Math.max(ripple * Math.exp(-options.waveDecay * dt), Math.min(options.waveMax, options.wave * Math.abs(spin)) * H)
    if (on) surface.setAttribute('d', shape(now / 1000))
  }
  requestAnimationFrame(frame)

  // "up", in the device's own axes (x right, y up the screen), from its orientation
  // (W3C: β about x, γ about y; α, about the vertical, doesn't move it); the surface lies
  // across it
  return (e) => {
    const rad = Math.PI / 180
    const beta = e.beta! * rad
    const gamma = e.gamma! * rad
    const up = { x: -Math.cos(beta) * Math.sin(gamma), y: Math.sin(beta) }
    if (Math.hypot(up.x, up.y) < options.flat) return
    target = Math.atan2(up.x, up.y)
  }
}
