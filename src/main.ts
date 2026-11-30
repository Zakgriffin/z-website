import './style.css'
import { fitWidth } from './fit-width.ts'

const layout = {
  nameWidthOfScreen: 0.6,
}

fitWidth(document.querySelector<HTMLElement>('#name')!, layout.nameWidthOfScreen)
