import './style.css'
import { fitWidth } from './fit-width.ts'
import { drawCube } from './cube.ts'
import { throughLine } from './through-line.ts'
import { drawHoneycomb } from './honeycomb.ts'

const layout = {
  nameWidthOfScreen: 0.4,
  honeycomb: { rings: 3, edgeScale: 0.55, gap: 0.12 },
}

fitWidth(document.querySelector<HTMLElement>('#name')!, layout.nameWidthOfScreen)
drawCube(document.querySelector<SVGSVGElement>('#cube')!)
drawHoneycomb(document.querySelector<SVGSVGElement>('#honeycomb')!, layout.honeycomb)
throughLine({
  page: document.querySelector<HTMLElement>('#page')!,
  line: document.querySelector<SVGPathElement>('#through-line .main')!,
  pulse: document.querySelector<SVGGElement>('#through-line .pulse')!,
  connector: document.querySelector<SVGPathElement>('#nav-connector path')!,
  cube: document.querySelector<SVGSVGElement>('#cube')!,
  nav: document.querySelector<HTMLElement>('#top-nav')!,
  chapters: Array.from(document.querySelectorAll<HTMLElement>('.chapter')),
})
