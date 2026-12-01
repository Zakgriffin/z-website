// The text-draw test page: draws every sample in, with sliders for the timing.
import opentype from 'opentype.js'
import fontUrl from './fonts/ChakraPetch-Regular.ttf?url'
import { drawText, type DrawOptions } from './text-draw.ts'

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const font = await opentype.load(fontUrl)
await document.fonts.ready

const read = (): DrawOptions => {
  const v = (id: string) => parseFloat($<HTMLInputElement>(id).value)
  for (const id of ['trace', 'stagger', 'total', 'fill', 'stroke']) $(`${id}Out`).textContent = $<HTMLInputElement>(id).value
  const whole = $<HTMLInputElement>('whole').checked
  return {
    trace: v('trace'),
    stagger: v('stagger'),
    total: whole ? v('total') : undefined,
    fill: v('fill'),
    strokeWidth: v('stroke'),
  }
}
for (const id of ['trace', 'stagger', 'total', 'fill', 'stroke']) $(id).addEventListener('input', read)

const samples = Array.from(document.querySelectorAll<HTMLElement>('.sample'))
let running = false
const replay = async (oneByOne: boolean) => {
  if (running) return
  running = true
  const options = read()
  if (oneByOne) for (const s of samples) await drawText(s, font, options)
  else await Promise.all(samples.map((s) => drawText(s, font, options)))
  running = false
}
$('all').addEventListener('click', () => replay(false))
$('each').addEventListener('click', () => replay(true))
replay(false)
