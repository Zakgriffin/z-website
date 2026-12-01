// The Experience part of the Work chapter: jobs and roles from the resume, oldest first.
// Each hangs off the through-line on a horizontal tick with its dates sitting on it; tick
// lengths and the rest of the look are in CSS (.job).
import eoptic from './assets/experience/eoptic.svg'
import safran from './assets/experience/safran.svg'
import lightriver from './assets/experience/lightriver.svg'
import rit from './assets/experience/rit.svg'

export interface Job {
  org: string
  role: string
  when: string
  description: string
  logo?: string // URL of the organization's logo, shown right of its name (sources in assets/experience/SOURCES.md)
  color?: string // the flat color the logo is drawn in: the brand's (sources in SOURCES.md)
}

export const jobs: Job[] = [
  {
    org: 'RIT Research Student',
    logo: rit,
    color: '#f76902',
    role: 'Under Dr. Amlan Ganguly',
    when: 'Spring/Summer 2022',
    description:
      'Co-authored academic paper published in the PLOS One journal “Neural network execution using nicked DNA and microfluidics”. The prototype design was later manufactured on etched glass.',
  },
  {
    org: 'LightRiver Software',
    logo: lightriver,
    color: '#0a85ff',
    role: 'Associate Software Developer',
    when: 'Summer 2023',
    description:
      'Enhanced and maintained netFLEX, a software product for network management, fault visualization, and automation. Primarily worked in C on Linux machines. Assisted in updating legacy code with modern technologies.',
  },
  {
    org: 'Safran Federal Systems',
    logo: safran,
    color: '#5cb9e9',
    role: 'Electrical/Software Engineering Coop',
    when: 'Spring/Summer 2024',
    description:
      'Worked with a small team of engineers to bring up a new board design for high-speed backplane Ethernet on an SoC running Linux. Required peripheral testing, schematic analysis, HDL code, and use of Platform Designer. Additionally developed a VHDL linting tool to enforce coding standards.',
  },
  {
    org: 'Eoptic Inc.',
    logo: eoptic,
    color: '#0491f5',
    role: 'Computer Engineering Coop',
    when: 'Summer 2025',
    description:
      'Prototyped a counter-unmanned aircraft system coordinating ground stations with specialized optics. Extended Android user interfaces for battlefield communication. Prepared gimbal demo using web-based mobile IMU interaction. Rewrote web UI for monitoring a manufacturing process.',
  },
  {
    org: 'Teaching Assistant',
    logo: rit,
    color: '#f76902',
    role: 'Under Dr. Roy Melton',
    when: 'Spring 2026',
    description:
      'Acted as teaching assistant for RIT’s High Performance Architectures course. Guided students in GPU architecture and CUDA programming. Evaluated coursework and facilitated technical labs.',
  },
]

// Each job starts "undrawn" (no tick, no text); `whenDrawnTo` is the through-line's: once
// the line has drawn down to a job's name, the job is drawn in (CSS animates the tick out
// and fades the text in).
export function listJobs(
  container: HTMLElement,
  list: Job[],
  whenDrawnTo: (el: Element, then: () => void) => void,
): void {
  for (const job of list) {
    const el = document.createElement('article')
    el.className = 'job undrawn'
    // the tick off the through-line, with the dates sitting on it
    const tick = document.createElement('div')
    tick.className = 'job-tick'
    tick.textContent = job.when
    const org = document.createElement('h4')
    org.textContent = job.org
    const meta = document.createElement('p')
    meta.className = 'job-meta'
    meta.textContent = job.role
    const description = document.createElement('p')
    description.className = 'job-description'
    description.textContent = job.description
    el.append(tick, org, meta, description)
    if (job.logo) {
      // The logo in one flat color: a box of that color, cut to the logo's shape (CSS mask).
      // An invisible copy of the logo inside gives the box the logo's size and proportions.
      const logo = document.createElement('span')
      logo.className = 'job-logo'
      logo.style.setProperty('--logo', `url("${job.logo}")`)
      if (job.color) logo.style.setProperty('--logo-color', job.color)
      const sizer = document.createElement('img')
      sizer.src = job.logo
      sizer.alt = ''
      logo.append(sizer)
      el.append(logo)
    }
    container.append(el)
    whenDrawnTo(org, () => el.classList.remove('undrawn'))
  }
}
