// The nav folded into a menu button (the narrow layout; style.css draws it, and only shows
// it there). Pressing the button opens it: its lines move down and stretch left to become
// the rules between the nav's items, which show in a column under it (CSS, class "open").
// Pressing the button again, an item, or anywhere else closes it, as does Escape.
export function navMenu(nav: HTMLElement, button: HTMLButtonElement): void {
  const set = (open: boolean) => {
    nav.classList.toggle('open', open)
    button.setAttribute('aria-expanded', String(open))
  }
  set(false)
  button.addEventListener('click', () => set(!nav.classList.contains('open')))
  for (const link of nav.querySelectorAll('a')) link.addEventListener('click', () => set(false))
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
