// The Glaer mark at the bottom of the page, inlined so it can move: CSS turns its head level
// on hover, wags its tail and blinks its eyes (style.css); here, now and then, one of its
// ears, picked at random, twitches: a quick turn outward and back.
import svg from './assets/glaer.svg?raw'

export interface GlaerOptions {
  twitchEvery: [number, number] // ms between twitches: at least, at most (picked evenly between)
  twitchAngle: number // degrees an ear turns outward
  twitchTime: number // ms a twitch takes, out and back
}

export function drawGlaer(el: HTMLElement, { twitchEvery, twitchAngle, twitchTime }: GlaerOptions): void {
  el.innerHTML = svg
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const ears = Array.from(el.querySelectorAll<SVGGElement>('.glaer-ear'))
  const twitch = () => {
    const ear = ears[Math.floor(Math.random() * ears.length)]
    // outward: the left ear turns anticlockwise, the right one clockwise
    const angle = ear.dataset.side === 'left' ? -twitchAngle : twitchAngle
    ear.animate([{ rotate: '0deg' }, { rotate: `${angle}deg` }, { rotate: '0deg' }], {
      duration: twitchTime,
      easing: 'ease-in-out',
    })
    later()
  }
  const later = () => setTimeout(twitch, twitchEvery[0] + Math.random() * (twitchEvery[1] - twitchEvery[0]))
  later()
}
