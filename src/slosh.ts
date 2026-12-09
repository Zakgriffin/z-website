// The name as a window onto liquid, on phones (the narrow layout). A tap on it asks for the
// device's motion (the DeviceOrientation and DeviceMotion APIs: iOS asks the viewer,
// elsewhere they're on). Once readings come in, the name stops being filled: its letters
// are outlines, and behind them, filling the letters' box, is a tank of liquid (liquid.ts:
// a crude particle simulation), falling the way the real ground is as the phone tilts, and
// thrown about as it's shaken. The letters are the mask: the liquid shows only through
// them. Both are in the name's gradient. Outside the narrow layout the name is filled as
// before (and the liquid waits, still).
//
// The tank is the letters' box on a grid (`grid` cells to the letters' height); the
// particles are drawn as discs run together into one surface (blurred, then cut at half:
// the "goo" filter) that masks the gradient, already cut to the letters. The outlines are
// the letters again, stroked in the gradient, `outline` px wide however the drawing is
// scaled. All in the drawing's own units (font units: glyph-text.ts).
import { SVG_NS } from './text-draw.ts'
import type { GlyphText } from './glyph-text.ts'
import { liquid, wallsFrom } from './liquid.ts'

export interface SloshOptions {
  fill: number // share of the letters' box the liquid fills
  grid: number // wall cells to the letters' height
  radius: number // how far a drop reaches its neighbours (share of the letters' height)
  stiffness: number // how hard the liquid keeps its density (liquid.ts)
  nearStiffness: number // how hard drops too close are pushed apart
  viscosity: number // how much drops moving apart or together slow that
  gravity: number // letters' heights per s², the phone upright
  shake: number // how much of the phone's own movement the liquid feels (it's left behind as the phone moves)
  steps: number // simulation steps per second
  drop: number // a drop's drawn radius (share of its reach)
  blur: number // how far drops run together (share of their reach)
  outline: number // px
}

type PermissionAsking = { requestPermission?: () => Promise<'granted' | 'denied'> }

export function sloshOnTap(el: HTMLElement, glyph: GlyphText, options: SloshOptions): void {
  const narrow = () => document.documentElement.classList.contains('narrow')
  let asked = false
  el.addEventListener('click', async () => {
    if (asked || !narrow() || typeof DeviceOrientationEvent === 'undefined') return
    asked = true
    // (both asked in the tap itself, as iOS wants)
    const ask = (api: unknown) => (api as PermissionAsking | undefined)?.requestPermission?.().catch(() => 'denied' as const)
    const [orientation] = await Promise.all([ask(DeviceOrientationEvent), ask(globalThis.DeviceMotionEvent)])
    if (orientation !== undefined && orientation !== 'granted') {
      asked = false // (asked again on the next tap)
      return
    }
    let felt: Felt | undefined
    addEventListener('deviceorientation', (e) => {
      if (e.beta === null || e.gamma === null) return // (no sensor: stays filled)
      felt ??= pour(glyph, options, narrow)
      felt.orientation(e)
    })
    addEventListener('devicemotion', (e) => felt?.motion(e))
  })
}

interface Felt {
  orientation: (e: DeviceOrientationEvent) => void
  motion: (e: DeviceMotionEvent) => void
}

const GRAVITY = 9.81 // m/s²

// Turns the name into liquid and outlines; gives back what takes the device's readings.
function pour(glyph: GlyphText, options: SloshOptions, shown: () => boolean): Felt {
  const { svg, ink, paint, letters } = glyph
  const el = <K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string>) => {
    const e = document.createElementNS(SVG_NS, tag)
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v)
    return e
  }

  // the walls: the letters' box (a cell's worth of margin round it, outside)
  const H = ink.height
  const cell = H / options.grid
  const pad = 2
  const cols = Math.ceil(ink.width / cell) + 2 * pad
  const rows = Math.ceil(H / cell) + 2 * pad
  const inside = new Uint8Array(cols * rows)
  for (let r = pad; r < rows - pad; r++) inside.fill(1, r * cols + pad, (r + 1) * cols - pad)
  const reach = options.radius * options.grid
  const water = liquid(wallsFrom(inside, cols, rows), options.fill, {
    radius: reach,
    stiffness: options.stiffness,
    nearStiffness: options.nearStiffness,
    viscosity: options.viscosity,
  })
  const toFont = (c: number) => c * cell
  const origin = { x: ink.x - pad * cell, y: ink.y - pad * cell }

  // the liquid: its drops, run together, as a mask over the gradient (which is already cut
  // to the letters)
  const id = `slosh-${Math.random().toString(36).slice(2)}`
  const region = {
    x: String(ink.x - H),
    y: String(ink.y - H),
    width: String(ink.width + 2 * H),
    height: String(3 * H),
  }
  const goo = el('filter', { id: `${id}-goo`, filterUnits: 'userSpaceOnUse', ...region })
  goo.append(
    el('feGaussianBlur', { stdDeviation: String(toFont(reach * options.blur)) }),
    el('feColorMatrix', { type: 'matrix', values: '1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 24 -12' }),
  )
  const drops = el('path', { fill: 'white', filter: `url(#${id}-goo)` })
  const mask = el('mask', { id: `${id}-liquid`, maskUnits: 'userSpaceOnUse', ...region })
  mask.append(drops)
  svg.querySelector('defs')!.append(goo, mask)
  const held = el('g', {})
  paint.replaceWith(held)
  held.append(paint)

  const outlines = el('g', { fill: 'none', stroke: glyph.gradient, 'stroke-linejoin': 'round' })
  for (const { group, path } of letters) {
    const g = el('g', { transform: group.getAttribute('transform') ?? '' })
    g.append(el('path', { d: path.getAttribute('d') ?? '', 'vector-effect': 'non-scaling-stroke', 'stroke-width': String(options.outline) }))
    outlines.append(g)
  }
  svg.append(outlines)

  const r = toFont(reach * options.drop)
  const draw = () => {
    let d = ''
    for (let i = 0; i < water.count; i++) {
      const x = origin.x + toFont(water.x[i])
      const y = origin.y + toFont(water.y[i])
      d += `M${(x - r).toFixed(1)} ${y.toFixed(1)}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`
    }
    drops.setAttribute('d', d)
  }

  // what the liquid feels, in the drawing's directions (x right, y down), in m/s²: gravity
  // (from the orientation) less the phone's own acceleration (from its motion)
  let down = { x: 0, y: GRAVITY }
  let moving = { x: 0, y: 0 }
  // per step², in cells
  const perStep = (options.gravity * options.grid) / GRAVITY / options.steps ** 2

  let on = false
  let last: number | undefined
  let owed = 0 // simulation time not yet stepped (s)
  const frame = (now: number) => {
    requestAnimationFrame(frame)
    const show = shown()
    if (show !== on) {
      on = show
      if (on) held.setAttribute('mask', `url(#${id}-liquid)`)
      else held.removeAttribute('mask')
      outlines.style.display = on ? '' : 'none'
      last = undefined
    }
    if (!on) return
    // (a long gap, as if a short one: no catching up)
    owed += last === undefined ? 0 : Math.min(0.05, (now - last) / 1000)
    last = now
    const felt = {
      x: (down.x - options.shake * moving.x) * perStep,
      y: (down.y - options.shake * moving.y) * perStep,
    }
    for (; owed >= 1 / options.steps; owed -= 1 / options.steps) water.step(felt)
    draw()
  }
  requestAnimationFrame(frame)

  return {
    // "up", in the device's own axes (x right, y up the screen), from its orientation (W3C:
    // β about x, γ about y; α, about the vertical, doesn't move it); down on the screen is
    // the other way, y flipped for the drawing. Its length is the share of gravity in the
    // screen's plane (flat on a table, next to none: the liquid just sits).
    orientation: (e) => {
      const rad = Math.PI / 180
      const beta = e.beta! * rad
      const gamma = e.gamma! * rad
      const up = { x: -Math.cos(beta) * Math.sin(gamma), y: Math.sin(beta) }
      down = { x: -up.x * GRAVITY, y: up.y * GRAVITY }
    },
    // the phone's acceleration without gravity, device axes (y up the screen): y flipped
    motion: (e) => {
      const a = e.acceleration
      moving = { x: a?.x ?? 0, y: -(a?.y ?? 0) }
    },
  }
}
