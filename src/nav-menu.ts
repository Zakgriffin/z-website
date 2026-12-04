// The nav folded into a menu button (the narrow layout; style.css draws it, and only shows
// it there). Pressing the button opens it: its lines move down and stretch left to become
// the rules between the nav's items, which show in a column under it (CSS, class "open").
// Pressing the button again, an item, or anywhere else closes it, as does Escape. Each
// opening and closing is passed on to `onToggle`.
export function navMenu(nav: HTMLElement, button: HTMLButtonElement, onToggle?: (open: boolean) => void): void {
  const set = (open: boolean) => {
    if (open !== nav.classList.contains('open')) onToggle?.(open)
    nav.classList.toggle('open', open)
    button.setAttribute('aria-expanded', String(open))
  }
  set(false)
  // the widest item's width (--menu-items-width, on the nav): the rules reach past it (CSS);
  // measured whenever an item's size changes (fonts loading, the page resizing)
  const links = Array.from(nav.querySelectorAll('a'))
  // and the rules pair with the last items (not Home), each told its item's width
  // (--item-width) to sit beside it
  const rules = Array.from(button.children) as HTMLElement[]
  const beside = links.slice(-rules.length)
  const measure = () => {
    const widths = links.map((l) => l.getBoundingClientRect().width)
    nav.style.setProperty('--menu-items-width', `${Math.max(...widths)}px`)
    rules.forEach((rule, k) => rule.style.setProperty('--item-width', `${beside[k].getBoundingClientRect().width}px`))
  }
  const resized = new ResizeObserver(measure)
  for (const link of links) resized.observe(link)
  button.addEventListener('click', () => set(!nav.classList.contains('open')))
  for (const link of links) link.addEventListener('click', () => set(false))
  // (pressing an item closes it once it's clicked, above, so it still gets the click)
  addEventListener('pointerdown', (e) => {
    const target = e.target as Element
    const link = target.closest?.('a')
    if (!button.contains(target) && !(link && nav.contains(link))) set(false)
  })
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape') set(false)
  })
}
