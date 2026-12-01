// Comparison of icon sets for the Contact section: the same four icons from each, inlined so
// they take the page's color, at two sizes.
const files = import.meta.glob('./icon-sets/*/*.svg', { query: '?raw', import: 'default', eager: true }) as Record<string, string>

const sets: { dir: string; name: string; note: string; stroke: boolean }[] = [
  { dir: 'tabler', name: 'Tabler', note: 'outline · lines · MIT', stroke: true },
  { dir: 'lucide', name: 'Lucide', note: 'lines · ISC (brand icons deprecated upstream)', stroke: true },
  { dir: 'iconoir', name: 'Iconoir', note: 'lines · MIT', stroke: true },
  { dir: 'phosphor-thin', name: 'Phosphor thin', note: 'filled outlines · MIT', stroke: false },
  { dir: 'phosphor-light', name: 'Phosphor light', note: 'filled outlines · MIT', stroke: false },
  { dir: 'remix', name: 'Remix (line)', note: 'filled outlines · Remix Icon License', stroke: false },
  { dir: 'bootstrap', name: 'Bootstrap', note: 'filled outlines · MIT', stroke: false },
]
const icons = ['phone', 'email', 'github', 'linkedin']

const table = document.getElementById('sets')!
for (const set of sets) {
  const row = document.createElement('tr')
  if (set.stroke) row.className = 'stroke'
  row.innerHTML = `<th>${set.name}<small>${set.note}</small></th>`
  for (const size of ['big', 'small'])
    for (const icon of icons) {
      const cell = document.createElement('td')
      cell.className = size
      cell.innerHTML = (files[`./icon-sets/${set.dir}/${icon}.svg`] ?? '').replace(/<!--.*?-->/gs, '')
      row.append(cell)
    }
  table.append(row)
}
const match = document.getElementById('match') as HTMLInputElement
match.addEventListener('change', () => document.body.classList.toggle('match', match.checked))
