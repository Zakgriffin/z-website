import './style.css'
import { fitWidth } from './fit-width.ts'
import { drawCube } from './cube.ts'
import { throughLine } from './through-line.ts'
import { drawHoneycomb } from './honeycomb.ts'
import { software, hardware } from './skills.ts'
import { projectStems } from './stems.ts'
import { projects } from './projects.ts'
import { worms } from './worms.ts'
import { dockName } from './name-dock.ts'

const layout = {
  nameWidthOfScreen: 0.4,
  stems: { retractSpeed: 1, stagger: 150 },
  worms: {
    every: 624,
    speed: 0.1,
    length: 0.06,
    run: [0.02, 0.08] as [number, number],
    turns: [3, 8] as [number, number],
  },
  honeycomb: {
    rings: 4,
    falloff: 2,
    gap: 0.12,
    contentFit: 0.8,
    hoverBoost: 0.12,
    hoverReach: 1.5,
    hoverTime: 80,
    driftAngle: 60,
    driftSpeed: 0.15,
    maxSpeed: 1,
    slowdownTime: 400,
  },
}

fitWidth(document.querySelector<HTMLElement>('#name')!, layout.nameWidthOfScreen)
dockName(
  document.querySelector<HTMLElement>('#name')!,
  document.querySelector<HTMLElement>('.name-dock')!,
  document.querySelector<HTMLElement>('#top-nav')!,
)
drawCube(document.querySelector<SVGSVGElement>('#cube')!)
drawHoneycomb(document.querySelector<SVGSVGElement>('#honeycomb')!, [...software, ...hardware], layout.honeycomb)
const track = throughLine({
  page: document.querySelector<HTMLElement>('#page')!,
  line: document.querySelector<SVGPathElement>('#through-line .main')!,
  pulse: document.querySelector<SVGGElement>('#through-line .pulse')!,
  connector: document.querySelector<SVGPathElement>('#nav-connector path')!,
  cube: document.querySelector<SVGSVGElement>('#cube')!,
  nav: document.querySelector<HTMLElement>('#top-nav')!,
  chapters: Array.from(document.querySelectorAll<HTMLElement>('.chapter')),
})
projectStems(
  projects,
  {
    chapter: document.querySelector<HTMLElement>('#projects')!,
    stems: document.querySelector<HTMLElement>('#projects .stems')!,
    list: document.querySelector<HTMLElement>('#projects .project-list')!,
    nav: document.querySelector<HTMLElement>('#top-nav')!,
    collapseLinks: Array.from(document.querySelectorAll<HTMLElement>('#top-nav a[href="#projects"]')),
    whenDrawnTo: track.whenDrawnTo,
  },
  layout.stems,
)

// Background worms: comment out this line to turn them off.
worms(document.querySelector<SVGSVGElement>('#worms')!, layout.worms)

// nav items along the name's gradient, first to last
const navLinks = document.querySelectorAll<HTMLElement>('#top-nav a')
navLinks.forEach((link, i) => link.style.setProperty('--along', `${i / (navLinks.length - 1)}`))
