// The Contact section: a way to reach me per row, each an icon (Tabler's, drawn as lines at
// the site's line width) and its text, linking to it.
import phone from './assets/contact/phone.svg?raw'
import email from './assets/contact/email.svg?raw'
import github from './assets/contact/github.svg?raw'
import linkedin from './assets/contact/linkedin.svg?raw'

export interface ContactWay {
  icon: string // the icon's SVG markup (inlined, so it takes the text color)
  label: string // what's shown
  href: string
}

// TODO(Zak): phone, email and LinkedIn are placeholders
export const contactWays: ContactWay[] = [
  { icon: phone, label: '(000) 000-0000', href: 'tel:+10000000000' },
  { icon: email, label: 'name@example.com', href: 'mailto:name@example.com' },
  { icon: github, label: 'github.com/Zakgriffin', href: 'https://github.com/Zakgriffin' },
  { icon: linkedin, label: 'linkedin.com/in/your-name', href: 'https://www.linkedin.com/in/your-name' },
]

export function listContactWays(container: HTMLElement, ways: ContactWay[]): void {
  for (const way of ways) {
    const link = document.createElement('a')
    link.className = 'contact-way'
    link.href = way.href
    if (way.href.startsWith('http')) {
      link.target = '_blank'
      link.rel = 'noopener'
    }
    link.innerHTML = way.icon
    link.querySelector('svg')?.setAttribute('aria-hidden', 'true')
    const label = document.createElement('span')
    label.textContent = way.label
    link.append(label)
    container.append(link)
  }
}
