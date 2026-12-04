import './style.css'
import { fitWidth } from './fit-width.ts'
import { drawCube } from './cube.ts'
import { throughLine, tickX } from './through-line.ts'
import { drawHoneycomb } from './honeycomb.ts'
import { software, hardware } from './skills.ts'
import { drawGlaer } from './glaer.ts'
import { projectStems } from './stems.ts'
import { projects } from './projects.ts'
import { worms } from './worms.ts'
import { dockName } from './name-dock.ts'
import { thoughtLine } from './thoughts.ts'
import { chapterLabels } from './chapter-labels.ts'
import { jobs, listJobs } from './experience.ts'
import { drawText } from './text-draw.ts'
import { drawBracketed } from './bracket-header.ts'
import { navMenu } from './nav-menu.ts'
import { contactForm, contactFormEndpoint, contactWays, listContactWays } from './contact.ts'
import faceModel from './assets/face-clean.glb?url'

// The face's model and three.js (which draws it) are the page's biggest downloads, and the
// face is a screen or so down: both start downloading now, alongside the rest of the page,
// rather than when the face comes near.
const faceBytes = fetch(faceModel).then((r) => r.arrayBuffer())
const faceCode = import('./face.ts')

const layout = {
  face: { turns: 1, dragTurns: 0.5, maxSpeed: 0.1, slowdownTime: 400, fov: 30, bounds: false, forehead: 0.7 },
  thoughts: { every: 2500, shown: 5 },
  // text that draws itself in: the whole text's time, each letter's trace and fill, outline px
  textDraw: { total: 2000, trace: 700, fill: 300, strokeWidth: 1 },
  // ms a bracketed header's brackets take to slide apart before its word draws in
  bracketSlide: 500,
  // how many times faster the parts' bracketed headers draw in than other text (their
  // draw and their brackets' slide)
  headerSpeed: 2,
  worms: {
    every: 624,
    speed: 0.1,
    length: 0.06,
    run: [0.02, 0.08] as [number, number],
    turns: [3, 8] as [number, number],
  },
  // the Glaer mark's ears: ms between one twitching and the next (at least, at most),
  // how far its free corners turn outward (degrees), and how long a twitch takes
  // and how far (degrees) its head leans toward the pointer at most, being pet, once the
  // pointer is that share of the head's width to the side; and how long (ms) a press pets
  // it for at least, so a quick click does too, and how many times as fast its tail wags then
  glaer: {
    twitchEvery: [2000, 7000] as [number, number],
    twitchAngle: 12,
    twitchTime: 450,
    leanMax: 20,
    leanReach: 1 / 3,
    petMin: 1000,
    petWag: 1.5,
  },
  honeycomb: {
    rings: 3,
    falloff: 2,
    gap: 0.12,
    contentFit: 1,
    iconFit: 0.75,
    hoverBoost: 0.12,
    hoverReach: 1.5,
    hoverTime: 80,
    driftAngle: 60,
    driftSpeed: 0.15,
    maxSpeed: 1,
    slowdownTime: 400,
    showcaseEvery: 2000,
    showcaseCount: 6,
  },
}

// the name is drawn in once it's been sized, then the tagline under it, letter by letter
// (no outlines traced)
const name = document.querySelector<HTMLElement>('#name')!
fitWidth(name)
  .then(() => drawText(name, layout.textDraw))
  .then(() => drawText(document.querySelector<HTMLElement>('#tagline')!, { ...layout.textDraw, outlines: false }))
dockName(
  document.querySelector<HTMLElement>('#name')!,
  document.querySelector<HTMLElement>('.name-dock')!,
  document.querySelector<HTMLElement>('#top-nav')!,
)
drawCube(document.querySelector<SVGSVGElement>('#cube')!)
drawGlaer(document.querySelector<HTMLElement>('.page-foot')!, layout.glaer)
// nav items along the name's gradient, first to last (the chapter labels copy theirs), and
// their place in the list (--item: their row in the narrow layout's menu)
const navLinks = document.querySelectorAll<HTMLElement>('#top-nav a')
document.querySelector<HTMLElement>('#top-nav')!.style.setProperty('--items', String(navLinks.length))
navLinks.forEach((link, i) => {
  link.style.setProperty('--along', `${i / (navLinks.length - 1)}`)
  link.style.setProperty('--item', String(i))
})
// highlighted text in a paragraph, likewise: its highlights evenly along the gradient
document.querySelectorAll('p').forEach((p) => {
  const highlights = p.querySelectorAll<HTMLElement>('.highlight')
  highlights.forEach((h, i) => h.style.setProperty('--along', `${i / Math.max(1, highlights.length - 1)}`))
})
const labels = chapterLabels(
  document.querySelector<HTMLElement>('#page')!,
  Array.from(document.querySelectorAll<HTMLElement>('.chapter')),
  document.querySelector<HTMLElement>('#top-nav')!,
)
drawHoneycomb(document.querySelector<SVGSVGElement>('#honeycomb')!, [...software, ...hardware], layout.honeycomb)
// The thought line, which starts at the face's forehead once the face is drawn. Each step
// of the thoughts lights the next highlight in the paragraph beside them, one at a time.
const aboutHighlights = Array.from(document.querySelectorAll<HTMLElement>('.about-column .highlight'))
let litHighlight = 0
aboutHighlights[litHighlight]?.classList.add('lit')
const thoughts = thoughtLine(
  document.querySelector<HTMLElement>('.thoughts')!,
  document.querySelector<HTMLElement>('#face')!,
  document.querySelector<SVGSVGElement>('#thought-line')!,
  layout.thoughts,
  () => {
    if (!aboutHighlights.length) return
    aboutHighlights[litHighlight].classList.remove('lit')
    litHighlight = (litHighlight + 1) % aboutHighlights.length
    aboutHighlights[litHighlight].classList.add('lit')
  },
)
// The face spans from under the Me nav item's tick to the right margin (the head's right
// edge, where the face sits): --face-measured, measured whenever anything resizes (CSS
// sizes the face by it in the wide layout).
{
  const me = document.querySelector<HTMLElement>('#top-nav a[href="#me"]')!
  const head = document.querySelector<HTMLElement>('.head')!
  const section = document.querySelector<HTMLElement>('#me')!
  const size = () => section.style.setProperty('--face-measured', `${head.getBoundingClientRect().right - tickX(me)}px`)
  new ResizeObserver(size).observe(document.documentElement)
  document.fonts.ready.then(size)
}
// What I do's words are as wide as Who am I's, which take whatever width the thoughts and
// face leave them: measured as it changes (--about-measured, on #me).
{
  const about = document.querySelector<HTMLElement>('.about-column')!
  const section = document.querySelector<HTMLElement>('#me')!
  new ResizeObserver(() => {
    section.style.setProperty('--about-measured', `${about.getBoundingClientRect().width}px`)
  }).observe(about)
}
// The face is set up (its WebGL canvas, the model built) once the Me section is nearly in
// view (its downloads started at the top).
const me = document.querySelector<HTMLElement>('#me')!
const meNear = new IntersectionObserver(
  async ([entry]) => {
    if (!entry.isIntersecting) return
    meNear.disconnect()
    const { showFace } = await faceCode
    showFace(document.querySelector<HTMLCanvasElement>('#face')!, faceBytes, layout.face, thoughts.pointAt)
  },
  { rootMargin: '100% 0px' },
)
meNear.observe(me)
const track = throughLine({
  page: document.querySelector<HTMLElement>('#page')!,
  line: document.querySelector<SVGPathElement>('#through-line .main')!,
  pulse: document.querySelector<SVGGElement>('#through-line .pulse')!,
  connector: document.querySelector<SVGPathElement>('#nav-connector path')!,
  cube: document.querySelector<SVGSVGElement>('#cube')!,
  nav: document.querySelector<HTMLElement>('#top-nav')!,
  chapters: Array.from(document.querySelectorAll<HTMLElement>('.chapter')),
  current: labels.current,
})
// the narrow layout's menu button; the connector folds down beside it as it opens
navMenu(
  document.querySelector<HTMLElement>('#top-nav')!,
  document.querySelector<HTMLButtonElement>('#top-nav .nav-menu')!,
  track.menuOpened,
)
// the parts' bracketed headers draw themselves in as the through-line reaches them: the
// brackets, then they slide apart, then the word; all of it headerSpeed times as fast
const { total, trace, fill } = layout.textDraw
const headerDrawing = {
  draw: { ...layout.textDraw, total: total / layout.headerSpeed, trace: trace / layout.headerSpeed, fill: fill / layout.headerSpeed },
  slide: layout.bracketSlide / layout.headerSpeed,
}
// text drawing a color in on hover (a job's name, a contact row) draws as the headers do
// (a job's logo floods in the same total)
const hoverDraw = headerDrawing.draw
projectStems(
  projects,
  {
    chapter: document.querySelector<HTMLElement>('#projects')!,
    stems: document.querySelector<HTMLElement>('#projects .stems')!,
    list: document.querySelector<HTMLElement>('#projects .project-list')!,
    collapseLinks: Array.from(document.querySelectorAll<HTMLElement>('#top-nav a[href="#work"]')),
    whenDrawnTo: track.whenDrawnTo,
  },
  hoverDraw,
)
listJobs(document.querySelector<HTMLElement>('#experience .jobs')!, jobs, track.whenDrawnTo, hoverDraw)
listContactWays(document.querySelector<HTMLElement>('#contact .contact-ways')!, contactWays, track.whenDrawnTo, hoverDraw)
contactForm(
  document.querySelector<HTMLFormElement>('#contact .contact-form')!,
  contactFormEndpoint,
  hoverDraw,
  document.querySelector<HTMLElement>('#top-nav a[href="#contact"]')!.style.getPropertyValue('--along'),
)
for (const header of document.querySelectorAll<HTMLElement>('.part-header'))
  track.whenDrawnTo(header, () => drawBracketed(header, headerDrawing))
const lineEnd = document.querySelector<SVGSVGElement>('.line-end')!
track.whenDrawnTo(lineEnd, () => lineEnd.classList.add('drawn'))

// Background worms: comment out this line to turn them off.
worms(document.querySelector<SVGSVGElement>('#worms')!, layout.worms)


// Show the page (index.html hides it while "loading") once the font is in and everything
// above is built and laid out: two frames, so the first layout has happened and settled.
document.fonts.ready.then(() =>
  requestAnimationFrame(() => requestAnimationFrame(() => document.documentElement.classList.remove('loading'))),
)

// DEBUG (temporary): Ctrl+Shift+D toggles faint fills on the sections and parts, and
// outlines round the head's parts (CSS, .debug); off at first
addEventListener('keydown', (e) => {
  if (e.code !== 'KeyD' || !e.ctrlKey || !e.shiftKey || e.repeat) return
  e.preventDefault()
  document.documentElement.classList.toggle('debug')
})
