// The Experience part of the Work chapter: jobs and roles from the resume, in its order.
// Each hangs off the through-line on a horizontal tick with its dates sitting on it; tick
// lengths and the rest of the look are in CSS (.job).
import eoptic from './assets/experience/eoptic.svg'
import safran from './assets/experience/safran.svg'
import lightriver from './assets/experience/lightriver.svg'
import rit from './assets/experience/rit.svg'
import eopticIcon from './assets/experience/eoptic-icon.png'
import lightriverFull from './assets/experience/lightriver-full.png'

export interface Job {
  org: string
  role: string
  when: string
  description: string
  logo?: string // URL of the organization's logo, shown right of its name (sources in assets/experience/SOURCES.md)
  color?: string // the flat color the logo is drawn in: the brand's (sources in SOURCES.md)
  full?: string // a full-color version, shown after the flat one when comparing (listJobs)
}

export const jobs: Job[] = [
  {
    org: 'Eoptic Inc.',
    logo: eoptic,
    full: eopticIcon,
    color: '#0491f5',
    role: 'Computer Engineering Coop',
    when: 'Summer 2025',
    description:
      'Prototyped a counter-unmanned aircraft system coordinating ground stations with specialized optics. Extended Android user interfaces for battlefield communication. Prepared gimbal demo using web-based mobile IMU interaction. Rewrote web UI for monitoring a manufacturing process.',
  },
  {
    org: 'Safran Federal Systems',
    logo: safran,
    full: safran,
    color: '#5cb9e9',
    role: 'Electrical/Software Engineering Coop',
    when: 'Spring/Summer 2024',
    description:
      'Worked with a small team of engineers to bring up a new board design for high-speed backplane Ethernet on an SoC running Linux. Required peripheral testing, schematic analysis, HDL code, and use of Platform Designer. Additionally developed a VHDL linting tool to enforce coding standards.',
  },
  {
    org: 'LightRiver Software',
    logo: lightriver,
    full: lightriverFull,
    color: '#0a85ff',
    role: 'Associate Software Developer',
    when: 'Summer 2023',
    description:
      'Enhanced and maintained netFLEX, a software product for network management, fault visualization, and automation. Primarily worked in C on Linux machines. Assisted in updating legacy code with modern technologies.',
  },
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
    org: 'Teaching Assistant',
    logo: rit,
    color: '#f76902',
    role: 'Under Dr. Roy Melton',
    when: 'Spring 2026',
    description:
      'Acted as teaching assistant for RIT’s High Performance Architectures course. Guided students in GPU architecture and CUDA programming. Evaluated coursework and facilitated technical labs.',
  },
]

// `compare` also shows each job's full-color logo after its flat one, to compare the two.
export function listJobs(container: HTMLElement, list: Job[], compare = false): void {
  for (const job of list) {
    const el = document.createElement('article')
    el.className = 'job'
    // the tick off the through-line, with the dates sitting on it
    const tick = document.createElement('div')
    tick.className = 'job-tick'
    tick.textContent = job.when
    const org = document.createElement('h4')
    org.textContent = job.org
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
      org.append(logo)
    }
    if (compare && job.full) {
      const full = document.createElement('img')
      full.className = 'job-logo-full'
      full.src = job.full
      full.alt = ''
      org.append(full)
    }
    const meta = document.createElement('p')
    meta.className = 'job-meta'
    meta.textContent = job.role
    const description = document.createElement('p')
    description.className = 'job-description'
    description.textContent = job.description
    el.append(tick, org, meta, description)
    container.append(el)
  }
}
