// Keeps a single line of text exactly `fraction` of the viewport wide, measured by its
// drawn glyphs (ink), not its layout box, and centers that ink. Re-fits on every resize.
// Publishes the ink's place in the element as --ink-left / --ink-width for styling.
//
// Glyph width scales with font size, but canvas reports ink bounds rounded to whole
// pixels at each size, so one measurement scaled up is off by a few pixels. Each fit
// re-measures at the size it is about to use and rescales, until it lands.
const REFINE_STEPS = 3

export async function fitWidth(el: HTMLElement, fraction: number): Promise<void> {
  const style = getComputedStyle(el)
  const text = el.textContent ?? ''
  const font = (sizePx: number) => `${style.fontStyle} ${style.fontWeight} ${sizePx}px ${style.fontFamily}`
  const ctx = document.createElement('canvas').getContext('2d')!

  // Letter spacing is set in em, so it grows with the font; canvas wants it in px.
  const startPx = parseFloat(style.fontSize)
  const spacingPerPx = (parseFloat(style.letterSpacing) || 0) / startPx

  const measure = (sizePx: number) => {
    ctx.font = font(sizePx)
    ctx.letterSpacing = `${spacingPerPx * sizePx}px`
    const m = ctx.measureText(text)
    // Ink runs from -left to +right around the text origin; the layout box runs 0..width.
    return {
      inkLeft: -m.actualBoundingBoxLeft,
      inkWidth: m.actualBoundingBoxLeft + m.actualBoundingBoxRight,
      inkOffset: m.width / 2 - (m.actualBoundingBoxRight - m.actualBoundingBoxLeft) / 2,
    }
  }

  // Glyph metrics are only right once the real font has loaded.
  await document.fonts.load(font(startPx), text)

  const fit = () => {
    const target = fraction * document.documentElement.clientWidth
    let sizePx = startPx
    let m = measure(sizePx)
    for (let i = 0; i < REFINE_STEPS; i++) {
      sizePx *= target / m.inkWidth
      m = measure(sizePx)
    }
    el.style.fontSize = `${sizePx}px`
    el.style.translate = `${m.inkOffset}px 0`
    el.style.setProperty('--ink-left', `${m.inkLeft}px`)
    el.style.setProperty('--ink-width', `${m.inkWidth}px`)
    el.style.visibility = 'visible'
  }

  new ResizeObserver(fit).observe(document.documentElement)
}
