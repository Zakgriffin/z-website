// Keeps a single line of text exactly as wide as its --fit-width (CSS, a length), measured
// by its drawn glyphs (ink), not its layout box. Re-fits on every resize.
// Negative margins trim the element's box to exactly its ink, so in layout it takes up
// the letters' width and nothing more (anything aligned to it lines up with the letters).
// Publishes the ink's place in the element as --ink-left / --ink-width for styling, and
// how far the letters rise above the baseline as --ink-ascent.
//
// Glyph width scales with font size, but canvas reports ink bounds rounded to whole
// pixels at each size, so one measurement scaled up is off by a few pixels. Each fit
// re-measures at the size it is about to use and rescales, until it lands.
const REFINE_STEPS = 3

export async function fitWidth(el: HTMLElement): Promise<void> {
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
      inkAscent: m.actualBoundingBoxAscent,
      // the box runs past the ink on each side by these (bearings, trailing letter spacing)
      trimLeft: m.actualBoundingBoxLeft,
      trimRight: m.actualBoundingBoxRight - m.width,
    }
  }

  // Glyph metrics are only right once the real font has loaded.
  await document.fonts.load(font(startPx), text)

  const fit = () => {
    const target = parseFloat(getComputedStyle(el).getPropertyValue('--fit-width'))
    let sizePx = startPx
    let m = measure(sizePx)
    for (let i = 0; i < REFINE_STEPS; i++) {
      sizePx *= target / m.inkWidth
      m = measure(sizePx)
    }
    el.style.fontSize = `${sizePx}px`
    el.style.marginLeft = `${m.trimLeft}px`
    el.style.marginRight = `${m.trimRight}px`
    el.style.setProperty('--ink-left', `${m.inkLeft}px`)
    el.style.setProperty('--ink-width', `${m.inkWidth}px`)
    el.style.setProperty('--ink-ascent', `${m.inkAscent}px`)
    el.style.visibility = 'visible'
  }

  // fitted now (so it's sized when this resolves), and again on every resize
  fit()
  new ResizeObserver(fit).observe(document.documentElement)
}
