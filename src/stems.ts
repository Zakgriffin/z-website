// Projects' stems: clicking one reels them all back into the through-line.
//
// Every stem's tip (its circle) travels at the same speed: down its stem to the branch,
// then left along the branch to the through-line. Each starts so that it reaches its base
// exactly when the tip coming along the branch from the right gets there, so the two merge
// and carry on as one. The branch's right end is that merged front, so the branch shrinks
// leftward at the same speed. A stem's name fades while its line retracts.
//
// Speed is in page widths per second, so it looks the same at any window size.
export interface StemOptions {
  retractSpeed: number // page widths per second
}

export function stems(container: HTMLElement, { retractSpeed }: StemOptions): void {
  const buttons = Array.from(container.querySelectorAll<HTMLButtonElement>('.stem'))
  const branch = container.querySelector<HTMLElement>('.branch')!

  const retract = () => {
    if (container.classList.contains('retracting')) return
    container.classList.add('retracting')

    const speed = (retractSpeed * document.documentElement.clientWidth) / 1000 // px per ms
    const throughX = container.getBoundingClientRect().left
    const parts = buttons.map((button) => {
      const line = button.querySelector<HTMLElement>('.stem-line')!
      const r = line.getBoundingClientRect()
      return { line, label: button.querySelector<HTMLElement>('.stem-label')!, x: r.left + r.width / 2, height: r.height }
    })
    const rightX = Math.max(...parts.map((p) => p.x))

    // The merged front passes base x at front + (rightX - x) / speed. Each tip takes
    // height / speed to come down its stem, so it starts that long before; `front` is the
    // earliest time that lets every tip start at or after 0.
    const front = Math.max(...parts.map((p) => p.height / speed - (rightX - p.x) / speed))
    // 'both': hold the first frame through the delay (a hovered stem stays raised until it starts)
    const timing = { easing: 'linear', fill: 'both' } as const

    const runs = parts.map(({ line, label, x, height }) => {
      const arrive = front + (rightX - x) / speed
      const start = arrive - height / speed
      const across = x - throughX
      const duration = (height + across) / speed
      label.animate([{ opacity: 1 }, { opacity: 0 }], { ...timing, delay: start, duration: height / speed })
      // the circle rides the line's top: down as the line shortens, then left along the branch
      return line.animate(
        [
          { height: `${height}px`, translate: '0 0' },
          { height: '0px', translate: '0 0', offset: height / (height + across) },
          { height: '0px', translate: `${-across}px 0` },
        ],
        { ...timing, delay: start, duration },
      ).finished
    })
    runs.push(
      branch.animate([{ scale: '1 1' }, { scale: '0 1' }], { ...timing, delay: front, duration: (rightX - throughX) / speed })
        .finished,
    )
    // once everything is in, the last circle (at the through-line) goes too
    Promise.all(runs).then(() => container.classList.add('retracted'))
  }

  for (const button of buttons) button.addEventListener('click', retract)
}
