// The text-draw test page: draws every sample in with the site's text-draw.ts, with sliders
// for the timing.
import { drawText, type DrawOptions } from '../src/text-draw.ts'

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const ids = ['total', 'trace', 'fill', 'stroke']

const read = (): DrawOptions => {
  const v = (id: string) => parseFloat($<HTMLInputElement>(id).value)
  for (const id of ids) $(`${id}Out`).textContent = $<HTMLInputElement>(id).value
  return { total: v('total'), trace: v('trace'), fill: v('fill'), strokeWidth: v('stroke') }
}
for (const id of ids) $(id).addEventListener('input', read)

const samples = Array.from(document.querySelectorAll<HTMLElement>('.sample'))
let running = false
const replay = async (oneByOne: boolean) => {
  if (running) return
  running = true
  const options = read()
  if (oneByOne) for (const s of samples) await drawText(s, options)
  else await Promise.all(samples.map((s) => drawText(s, options)))
  running = false
}
$('all').addEventListener('click', () => replay(false))
$('each').addEventListener('click', () => replay(true))
replay(false)
