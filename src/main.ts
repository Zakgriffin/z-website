import './style.css'
import { fitWidth } from './fit-width.ts'
import { drawCube } from './cube.ts'

const layout = {
  nameWidthOfScreen: 0.4,
}

fitWidth(document.querySelector<HTMLElement>('#name')!, layout.nameWidthOfScreen)
drawCube(document.querySelector<SVGSVGElement>('#cube')!)
