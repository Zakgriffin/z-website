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
// a name's does (fonts loading), or the window's. The name is the chapter's aria-label.
//
// Which chapter the page is in is the one whose name has stuck: the last whose name has
// reached the height it sticks at (its own, as CSS centers it; on the way out a name is
// pushed off by its chapter's end, and the chapter stays current till the next name
// sticks). Before any has, it's none (the first screen, Home). It's worked out from where
// the strips are placed and where their names stick, not read off the page; the current
// one's name lights up in its nav item's color (class "active"; --along copied from the
// item, main.ts), and `current()` tells the through-line, which points the nav at it.
//
// Two adjustments keep that right at the page's ends. The first chapter's name starts
// lower in its chapter, by as much as it takes to stick just as the chapter's top reaches
// the nav (so the page doesn't leave the first screen as soon as the chapter shows). And
// the last chapter gets room above its content (--label-room, set on `page`; CSS puts it
// there), just enough that scrolled to the bottom its name sticks, however short it is
// (the page's end stays where it was below the content). The room never shrinks while the
// page's width stays the same: content added (a message sent) grows the page down, rather
// than taking up the room and pulling what's above it up.
export function chapterLabels(
  page: HTMLElement,
  chapters: HTMLElement[],
  nav: HTMLElement,
): { current: () => HTMLElement | undefined } {
  const labels = chapters.map((chapter) => {
    const strip = document.createElement('div')
    strip.className = 'chapter-label'
    strip.setAttribute('aria-hidden', 'true')
    const name = document.createElement('span')
    name.textContent = chapter.getAttribute('aria-label')
    strip.append(name)
    page.append(strip)
    // (in its nav item's color, when lit)
    const link = nav.querySelector<HTMLElement>(`a[href="#${chapter.id}"]`)
    if (link) strip.style.setProperty('--along', link.style.getPropertyValue('--along'))
    return { strip, name }
  })

  // each name's start (its top as placed, page coordinates) and the window height it
  // sticks at
  let where: { start: number; sticks: number }[] = []
  let roomWidth: number | undefined // the page's width the room was worked out at
  const place = () => {
    const pageBox = page.getBoundingClientRect()
    const navBottom = nav.getBoundingClientRect().bottom
    where = chapters.map((chapter, i) => {
      const { strip, name } = labels[i]
      const spacing = parseFloat(getComputedStyle(name).letterSpacing) || 0
      name.style.setProperty('--label-length', `${name.offsetHeight - spacing}px`)
      const style = getComputedStyle(name)
      const sticks = parseFloat(style.top)
      const above = parseFloat(style.marginTop) || 0 // (where it starts, from its strip's top)
      const r = chapter.getBoundingClientRect()
      const lower = i === 0 ? Math.max(0, sticks - above - navBottom) : 0
      const top = r.top - pageBox.top + lower
      strip.style.top = `${top}px`
      strip.style.height = `${r.height - lower}px`
      return { start: top + above, sticks }
    })
    // room for the last name to stick: scrolled to the bottom, its start as high as it sticks
    const last = where[where.length - 1]
    const width = pageBox.width
    if (last) {
      const room = parseFloat(page.style.getPropertyValue('--label-room')) || 0
      const pageTop = pageBox.top + scrollY
      const lowest = document.documentElement.scrollHeight - room - innerHeight // the furthest it scrolls, without the room
      const needed = Math.max(0, Math.ceil(pageTop + last.start - lowest - last.sticks))
      const next = width === roomWidth ? Math.max(room, needed) : needed
      roomWidth = width
      if (next !== room) page.style.setProperty('--label-room', `${next}px`)
    }
  }
  place()
  const resized = new ResizeObserver(place)
  resized.observe(page)
  labels.forEach(({ name }) => resized.observe(name))
  addEventListener('resize', place)

  let lit: number | undefined
  const current = () => {
    const pageTop = page.getBoundingClientRect().top
    const slack = 1 / devicePixelRatio
    const i = where.findLastIndex((w) => pageTop + w.start <= w.sticks + slack)
    const now = i < 0 ? undefined : i
    if (now !== lit) {
      labels.forEach(({ strip }, k) => strip.classList.toggle('active', k === now))
      lit = now
    }
    return now === undefined ? undefined : chapters[now]
  }
  return { current }
}
