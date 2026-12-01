import './style.css'
import { fitWidth } from './fit-width.ts'
import { drawCube } from './cube.ts'
import { throughLine } from './through-line.ts'

const layout = {
  nameWidthOfScreen: 0.4,
}

fitWidth(document.querySelector<HTMLElement>('#name')!, layout.nameWidthOfScreen)
drawCube(document.querySelector<SVGSVGElement>('#cube')!)
throughLine({
  page: document.querySelector<HTMLElement>('#page')!,
  line: document.querySelector<SVGPathElement>('#through-line .main')!,
  pulse: document.querySelector<SVGPathElement>('#through-line .pulse')!,
  connector: document.querySelector<SVGPathElement>('#nav-connector path')!,
  cube: document.querySelector<SVGSVGElement>('#cube')!,
  nav: document.querySelector<HTMLElement>('#top-nav')!,
  chapters: Array.from(document.querySelectorAll<HTMLElement>('.chapter')),
})
