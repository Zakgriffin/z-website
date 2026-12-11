// The Experience part of the Work chapter: jobs and roles from the resume, newest first.
// Each hangs off the through-line on a horizontal tick with its dates sitting on it; tick
// lengths and the rest of the look are in CSS (.job).
import eoptic from './assets/experience/eoptic.svg'
import safran from './assets/experience/safran.svg'
import lightriver from './assets/experience/lightriver.svg'
import rit from './assets/experience/rit.svg'
import { drawColorOnHover, type DrawOptions } from './text-draw.ts'
import { circleInk } from './ink.ts'
// (Lucide's, as the speaker's: SOURCES.md)
import resumeIcon from './assets/icons/file-text.svg?raw'

export interface Job {
  org: string
  role: string
  when: string
  description: string
  url: string // the organization's website, which its name and logo link to
  logo?: string // URL of the organization's logo, shown right of its name (sources in assets/experience/SOURCES.md)
  color?: string // the brand's color (sources in SOURCES.md): the name and logo flood with it on hover
}

export const jobs: Job[] = [
  {
    org: 'Eoptic Inc.',
    url: 'https://www.eoptic.com',
    logo: eoptic,
    color: '#0491f5',
    role: 'Computer Engineering Coop',
    when: 'Summer 2025',
    description:
      'Prototyped a counter-unmanned aircraft system coordinating ground stations with specialized optics. Extended Android user interfaces for battlefield communication. Prepared gimbal demo using web-based mobile IMU interaction. Rewrote web UI for monitoring a manufacturing process.',
  },
  {
    org: 'Safran Federal Systems',
    url: 'https://www.safranfederalsystems.com',
    logo: safran,
    color: '#5cb9e9',
    role: 'Electrical/Software Engineering Coop',
    when: 'Spring/Summer 2024',
    description:
      'Worked with a small team of engineers to bring up a new board design for high-speed backplane Ethernet on an SoC running Linux. Required peripheral testing, schematic analysis, HDL code, and use of Platform Designer. Additionally developed a VHDL linting tool to enforce coding standards.',
  },
  {
    org: 'LightRiver Software',
    url: 'https://lightriver.com',
    logo: lightriver,
    color: '#0a85ff',
    role: 'Associate Software Developer',
    when: 'Summer 2023',
    description:
      'Enhanced and maintained netFLEX, a software product for network management, fault visualization, and automation. Primarily worked in C on Linux machines. Assisted in updating legacy code with modern technologies.',
  },
  {
    org: 'RIT Research Student',
    url: 'https://www.rit.edu',
    logo: rit,
    color: '#f76902',
    role: 'Under Dr. Amlan Ganguly',
    when: 'Spring/Summer 2022',
    description:
      'Co-authored academic paper published in the PLOS One journal “Neural network execution using nicked DNA and microfluidics”. The prototype design was later manufactured on etched glass.',
  },
  // (not shown, for now)
  // {
  //   org: 'Teaching Assistant',
  //   url: 'https://www.rit.edu',
  //   logo: rit,
  //   color: '#f76902',
  //   role: 'Under Dr. Roy Melton',
  //   when: 'Spring 2026',
  //   description:
  //     'Acted as teaching assistant for RIT’s High Performance Architectures course. Guided students in GPU architecture and CUDA programming. Evaluated coursework and facilitated technical labs.',
  // },
]

// Each job starts "undrawn" (no tick, no text); `whenDrawnTo` is the through-line's: once
// the line has drawn down to a job's name, the job is drawn in (CSS animates the tick out
// and fades the text in).
export function listJobs(
  container: HTMLElement,
  list: Job[],
  whenDrawnTo: (el: Element, then: () => void) => void,
  hoverDraw: DrawOptions, // how a name draws its color in on hover
): void {
  // a logo floods with its color in the same time a name draws its color in, whatever
  // either's size: one look
  container.style.setProperty('--job-reveal-time', `${hoverDraw.total}ms`)
  for (const job of list) {
    const el = document.createElement('article')
    el.className = 'job undrawn'
    if (job.color) el.style.setProperty('--job-color', job.color)
    // the tick off the through-line, with the dates sitting on it
    const tick = document.createElement('div')
    tick.className = 'job-tick'
    tick.textContent = job.when
    // the name and the logo link to the organization's site, in a new tab
    const link = (el: HTMLAnchorElement) => {
      el.href = job.url
      el.target = '_blank'
      el.rel = 'noopener'
      return el
    }
    const org = document.createElement('h4')
    const name = link(document.createElement('a'))
    name.textContent = job.org
    org.append(name)
    const meta = document.createElement('p')
    meta.className = 'job-meta'
    meta.textContent = job.role
    const description = document.createElement('p')
    description.className = 'job-description'
    description.textContent = job.description
    el.append(tick, org, meta, description)
    if (job.logo) {
      // The logo in one flat color (CSS): a box of that color, cut to the logo's shape (mask).
      // An invisible copy of the logo inside gives the box the logo's size and proportions.
      const logo = link(document.createElement('a'))
      logo.className = 'job-logo'
      logo.setAttribute('aria-label', job.org)
      logo.style.setProperty('--logo', `url("${job.logo}")`)
      const sizer = document.createElement('img')
      sizer.src = job.logo
      sizer.alt = ''
      logo.append(sizer)
      el.append(logo)
    }
    container.append(el)
    whenDrawnTo(org, () => el.classList.remove('undrawn'))

    // Hovering the name draws the brand's color in over it as text draws in (text-draw.ts:
    // outlines traced in the color, then the letters taking it), spreading out from where
    // the pointer came in; leaving stops that and CSS fades the name back.
    if (job.color) {
      const color = job.color
      drawColorOnHover(name, name, () => color, hoverDraw)
    }

    // Hovering the logo floods it with the brand's color in a diamond from where the
    // pointer came in (and drains it back to where it leaves): CSS grows the diamond; this
    // puts its middle there and says how big it gets (to its farthest corner, which for a
    // diamond is the farthest going across plus the farthest going up or down).
    for (const part of [el.querySelector<HTMLElement>('.job-logo')]) {
      if (!part) continue
      const from = (e: PointerEvent) => {
        const box = part.getBoundingClientRect()
        const x = e.clientX - box.left
        const y = e.clientY - box.top
        part.style.setProperty('--reveal-x', `${x}px`)
        part.style.setProperty('--reveal-y', `${y}px`)
        part.style.setProperty('--reveal-reach', `${Math.max(x, box.width - x) + Math.max(y, box.height - y)}px`)
      }
      part.addEventListener('pointerenter', from)
      part.addEventListener('pointerleave', from)
    }
  }
}

// The resume, under the jobs: a document icon centered over its link (opening the PDF in a
// new tab). It shows once the through-line's drawn to it; the link hovered takes the Work
// chapter's color as the Send button does Contact's (its word and the icon drawn in, its
// outline spreading from the pointer).
export function resumeLink(
  box: HTMLElement,
  whenDrawnTo: (el: Element, then: () => void) => void,
  hoverDraw: DrawOptions,
  sectionAlong: string,
): void {
  const link = box.querySelector<HTMLElement>('a')!
  box.insertAdjacentHTML('afterbegin', resumeIcon)
  const icon = box.querySelector<SVGSVGElement>(':scope > svg')!
  icon.setAttribute('aria-hidden', 'true')
  box.style.setProperty('--along', sectionAlong)
  const sectionColor = () => getComputedStyle(link).getPropertyValue('--along-color')
  drawColorOnHover(link, link.querySelector('span')!, sectionColor, hoverDraw, [icon])
  const spreadTime = Math.max(0, hoverDraw.total - hoverDraw.trace - hoverDraw.fill)
  circleInk(link, link.querySelector('svg')!, 'resume', spreadTime).update(sectionColor(), true)
  whenDrawnTo(box, () => box.classList.remove('undrawn'))
}
