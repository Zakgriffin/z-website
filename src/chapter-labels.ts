// Each chapter's name, written vertically (reading bottom to top) in the gutter between the
// window's left edge and the page margin. It starts with the end of its text level with
// the chapter's top (where the through-line turns in) and scrolls with the page until it's
// centered in the window below the nav; it holds there while the chapter passes, and
// leaves as the start of its text reaches the chapter's bottom.
//
// Laid over the page rather than inside the chapters, so it never shifts their layouts:
// each name sits in a strip (class "chapter-label") placed beside its chapter, as tall as
// it, and sticks within it (CSS). Centering needs the name's length, which is measured
// here into --label-length: the text itself, without the letter spacing after its last
// letter. Strips are re-placed and names re-measured whenever the page's size changes or
// a name's does (fonts loading). The name is the chapter's aria-label. A name lights up in
// its nav item's color while that item is the active one (class "active", mirrored from
// the nav link; its --along is copied, see main.ts).
export function chapterLabels(page: HTMLElement, chapters: HTMLElement[], nav: HTMLElement): void {
  const labels = chapters.map((chapter) => {
    const strip = document.createElement('div')
    strip.className = 'chapter-label'
    strip.setAttribute('aria-hidden', 'true')
    const name = document.createElement('span')
    name.textContent = chapter.getAttribute('aria-label')
    strip.append(name)
    page.append(strip)
    // lit as its nav item is: in that item's color, while it's the active one
    const link = nav.querySelector<HTMLElement>(`a[href="#${chapter.id}"]`)
    if (link) {
      strip.style.setProperty('--along', link.style.getPropertyValue('--along'))
      const follow = () => strip.classList.toggle('active', link.classList.contains('active'))
      follow()
      new MutationObserver(follow).observe(link, { attributes: true, attributeFilter: ['class'] })
    }
    return { strip, name }
  })

  const place = () => {
    const top = page.getBoundingClientRect().top
    chapters.forEach((chapter, i) => {
      const { strip, name } = labels[i]
      const r = chapter.getBoundingClientRect()
      strip.style.top = `${r.top - top}px`
      strip.style.height = `${r.height}px`
      const spacing = parseFloat(getComputedStyle(name).letterSpacing) || 0
      name.style.setProperty('--label-length', `${name.offsetHeight - spacing}px`)
    })
  }
  place()
  const resized = new ResizeObserver(place)
  resized.observe(page)
  labels.forEach(({ name }) => resized.observe(name))
}
