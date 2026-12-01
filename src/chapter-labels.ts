// Each chapter's name, written vertically in the gutter between the window's left edge and
// the page margin. A label rides alongside its chapter: it's held just under the nav while
// the chapter scrolls past, and leaves with the chapter's bottom.
//
// Laid over the page rather than inside the chapters, so it never shifts their layouts:
// each label sits in a strip (class "chapter-label") placed beside its chapter, as tall as
// it, and the name inside sticks within that strip (CSS). The strips are re-placed whenever
// the page's size changes. The name is the chapter's aria-label.
export function chapterLabels(page: HTMLElement, chapters: HTMLElement[]): void {
  const strips = chapters.map((chapter) => {
    const strip = document.createElement('div')
    strip.className = 'chapter-label'
    strip.setAttribute('aria-hidden', 'true')
    const name = document.createElement('span')
    name.textContent = chapter.getAttribute('aria-label')
    strip.append(name)
    page.append(strip)
    return strip
  })

  const place = () => {
    const top = page.getBoundingClientRect().top
    chapters.forEach((chapter, i) => {
      const r = chapter.getBoundingClientRect()
      strips[i].style.top = `${r.top - top}px`
      strips[i].style.height = `${r.height}px`
    })
  }
  place()
  new ResizeObserver(place).observe(page)
}
