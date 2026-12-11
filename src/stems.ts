// Projects: stems off a branch of the through-line, one per project. Clicking a stem opens
// the projects: the heads drop down onto the branch (one after another, left to right) and
// their names fade, and the projects appear in a strip scrolling sideways in the room the
// stems stood in, at the clicked one. The heads on the branch then pick a project (the one
// shown is filled): clicking another slides the strip to it; clicking the one shown, or
// the Work nav item, closes the projects, and the stems rise again. Nothing outside the
// Projects part moves, so the page never scrolls.
//
// Drawing in: hidden until the through-line reaches the branch; then the branch grows out
// of the line, and each stem appears and rises off it as the branch's end gets to it, one
// sweep (CSS, .drawing; --at, how far along the branch it stands). Standing, each stem bobs,
// from the moment it first stood (CSS). The motion itself is CSS: .down sets the heads on the
// branch, each stem's rise and drop --stem-stagger after the one on its left (--i).
//
// A stem is in its color when it's hovered or it's the project shown, whole (line, head and
// name) or not at all; the color spreads over it and drains back (color, below).
import type { Project } from './projects.ts'
import { drawColorOnHover, drawText, type DrawOptions } from './text-draw.ts'
import { dragToFling } from './fling.ts'
import { circleInk, spreadCurve, spreadEasing, spreadEasingIn } from './ink.ts'
import { hovers } from './hover.ts'
// (Lucide's, lucide.dev: line drawings, as the contact icons)
import volumeIcon from './assets/icons/volume-2.svg?raw'
import volumeOffIcon from './assets/icons/volume-x.svg?raw'

// a video's controls on its box: its speaker and its bar (clicks and hovers on them are theirs)
const videoControls = '.video-sound, .video-scrub'

export interface ProjectsParts {
  chapter: HTMLElement // the Projects part of the Work chapter; its left edge is the through-line
  stems: HTMLElement // holds the branch and gets a stem per project
  list: HTMLElement // gets a project per project: the strip scrolling sideways
  collapseLinks: HTMLElement[] // clicking one closes the projects
  // calls `then` once the through-line has drawn in as far as `el`
  whenDrawnTo: (el: Element, then: () => void) => void
  // draws the through-line on (as scrolling does) at least as far as `el`'s bottom
  drawTo: (el: Element) => void
  // branches the nav's connector to `el` (an opened-out project's close button), or back
  branchTo: (el: Element | undefined) => void
}

export function projectStems(
  projects: Project[],
  parts: ProjectsParts,
  hoverDraw: DrawOptions, // how a stem's color spreads over it on hover
): void {
  const { chapter, stems, list, collapseLinks, whenDrawnTo, drawTo, branchTo } = parts
  const branch = stems.querySelector<HTMLElement>('.branch')!
  // (how many, for CSS: a stem's share of the branch)
  chapter.style.setProperty('--stem-count', String(projects.length))
  let open = false
  // whether sound is on (for every video: the speaker on any turns it on or off), and the
  // videos, each by its project's place
  let soundOn = false
  const videos: { video: HTMLVideoElement; i: number; play: () => void; stop: (release: boolean) => void }[] = []
  let settling: number | undefined

  // a project's place along the name's gradient, for its stem's color (and its Read More's)
  const along = (i: number) => String(i / Math.max(1, projects.length - 1))
  const stemEls = projects.map((project, i) => {
    const button = el('button', 'stem', { type: 'button' })
    const label = el('span', 'stem-label', {}, project.name)
    const line = el('span', 'stem-line')
    button.append(label, line)
    button.addEventListener('click', () => pick(i))
    stems.append(button)
    // its place from the left (for its turn rising and dropping) and along the name's
    // gradient, first to last (for its hover color): CSS
    button.style.setProperty('--i', String(i))
    // (each stands at the right edge of its share of the branch)
    button.style.setProperty('--at', String((i + 1) / projects.length))
    button.style.setProperty('--along', along(i))
    return color(button, label, line)
  })

  // Narrow, closed, the stems stand out to the right of the through-line instead, one under
  // another, each name over its line and its head at the far end, bobbing sideways (CSS):
  // a row per project, its own button. Opening, each row slides into the through-line
  // whole (its line and name hidden past it), its head goes on down the line to the branch
  // and along it to its stem's foot (a traveler, standing in for it), and there the stem
  // itself rises a little, to where the heads sit open; closing, the same backward (travel,
  // below).
  const rowsBox = el('div', 'stem-rows')
  stems.append(rowsBox)
  const rowEls = projects.map((project, i) => {
    const row = el('button', 'stem-row', { type: 'button' })
    const line = el('span', 'stem-row-line')
    row.append(el('span', 'stem-row-label', {}, project.name), line)
    row.style.setProperty('--along', along(i))
    row.addEventListener('click', () => pick(i))
    rowsBox.append(row)
    const traveler = el('span', 'stem-traveler')
    stems.append(traveler)
    // drawing in: it slides out of the through-line once the line's drawn to it
    whenDrawnTo(row, () => {
      row.classList.add('drawn')
      if (!narrow()) return
      row.animate([{ '--tucked': `${row.offsetWidth}px`, '--bob-amount': 0 }, { '--tucked': '0px', '--bob-amount': 1 }], {
        duration: cssTime(chapter, '--stem-rise-time'),
        easing: getComputedStyle(chapter).getPropertyValue('--stem-rise-easing'),
        fill: 'backwards',
      })
    })
    return { row, line, traveler }
  })

  const projectEls = projects.map((project, i) => {
    const article = el('article', 'project')
    const image = media(project, i)
    article.append(
      el('h2', 'project-title', {}, project.name),
      el('p', 'project-description', {}, project.description),
      image,
      // opened out: its detail, under the rest (filled in when it first opens out)
      el('div', 'project-detail'),
    )
    list.append(article)
    readMore(article, i, image)
    return article
  })

  // what's shown of a project: its picture, or its video playing on its own (looping);
  // without either, a stand-in. A video starts muted, as a browser only plays sound after a
  // click; one with a sound track gets a speaker button in its bottom left corner, turning
  // sound on or off for every video at once (soundOn, below).
  // In a box, its frame: hovered, lines draw in from its top right and bottom left
  // corners along its edges, meeting at the other two (CSS), in its project's color.
  // Clicked (not on its speaker or scrub bar, which work the video), it opens its project
  // out; opened out, it's viewed whole (view, below).
  function media(project: Project, i: number) {
    const box = el('div', 'project-image')
    box.style.setProperty('--along', along(i))
    box.append(...content(project, i, box), ...['top', 'right', 'bottom', 'left'].map((edge) => el('span', `frame-line ${edge}`)))
    box.addEventListener('click', (e) => {
      if ((e.target as Element).closest(videoControls)) return
      if (opened) view(box, project, i)
      else openOut(i)
    })
    return box
  }
  function content({ name, media }: Project, i: number, box: HTMLElement): HTMLElement[] {
    if (media?.kind === 'image') return [shape(el('img', '', { src: media.url, alt: name, loading: 'lazy' }), box)]
    if (!media) return [el('span', '', { role: 'img', 'aria-label': 'Image placeholder' })]
    // (not autoplay: only one plays at a time, picked below; its file given it only then,
    // so nothing of it's loaded before, and taken back once it's out of view, so only what's
    // in view holds a decoder: a browser holding many stalls)
    const video = shape(el('video', '', { 'aria-label': name, loop: '', playsinline: '' }) as HTMLVideoElement, box)
    // Its first frame, as a picture over it, until the video draws a frame of its own. A
    // picture, not the video's poster: Safari drops the poster as soon as the video starts
    // loading, leaving the box empty, and at a stand-in size until it knows the video's
    // (the picture also gives the box its size, CSS).
    const poster = media.poster ? [shape(el('img', 'video-poster', { src: media.poster, alt: '', loading: 'lazy' }), box)] : []
    const drawn = () => poster[0]?.classList.add('drawn')
    const awaitDrawn = () => {
      poster[0]?.classList.remove('drawn')
      if ('requestVideoFrameCallback' in video) video.requestVideoFrameCallback(drawn)
      else (video as HTMLVideoElement).addEventListener('playing', drawn, { once: true })
    }
    awaitDrawn()
    // while it's meant to be playing but waiting on more of it, a line runs along its
    // bottom edge (CSS)
    const loading = el('span', 'video-loading')
    const waiting = (on: boolean) => loading.classList.toggle('waiting', on)
    video.addEventListener('waiting', () => waiting(true))
    video.addEventListener('playing', () => waiting(false))
    video.addEventListener('pause', () => waiting(false))
    // (muted as a property: the attribute set after creation doesn't mute, and a video with
    // a sound track then isn't allowed to play on its own. Only the one playing is ever
    // unmuted, with sound on.)
    video.muted = true
    const play = () => {
      if (!video.src) video.src = media.url
      video.muted = !soundOn
      // (one not yet able to play on says so at once: a first play only fires waiting in
      // some browsers)
      if (video.paused && video.readyState < HTMLMediaElement.HAVE_FUTURE_DATA) waiting(true)
      video.play().catch(() => {})
    }
    const stop = (release: boolean) => {
      if (!video.paused) video.pause()
      video.muted = true
      if (!release || !video.src) return
      video.removeAttribute('src')
      video.load()
      awaitDrawn()
    }
    videos.push({ video, i, play, stop })
    const speaker = el('button', 'video-sound', { type: 'button', hidden: '', 'aria-label': 'Turn sound on' })
    speaker.innerHTML = volumeIcon + volumeOffIcon
    const [onIcon, offIcon] = speaker.querySelectorAll('svg')
    onIcon.classList.add('sound-on-icon')
    offIcon.classList.add('sound-off-icon')
    speaker.addEventListener('click', () => setSound(!soundOn))
    // hovered, it takes its project's color (its Read More's), its lines drawn over as a
    // contact icon's are
    speaker.style.setProperty('--along', along(i))
    const speakerColor = () => getComputedStyle(speaker).getPropertyValue('--along-color')
    drawColorOnHover(speaker, speaker, speakerColor, hoverDraw, [onIcon, offIcon])
    // shown once the video's found to have sound (a browser tells only once it's playing)
    const check = () => {
      if (!hasSound(video)) return
      speaker.hidden = false
      video.removeEventListener('timeupdate', check)
    }
    video.addEventListener('timeupdate', check)
    return [video, ...poster, loading, speaker, scrub(video, box)]
  }

  // A video's scrub bar: a line along its bottom, after the speaker, filled as far as it's
  // played (in its project's color), shown while the video's hovered (CSS). Pressed or
  // dragged along, the video goes to that point. (Its fill follows the video only while
  // the bar's shown: its box hovered.)
  function scrub(video: HTMLVideoElement, box: HTMLElement) {
    const bar = el('div', 'video-scrub')
    const line = el('span', 'video-scrub-line')
    line.append(el('span', 'video-scrub-fill'))
    bar.append(line)
    let following = 0
    const show = () => bar.style.setProperty('--played', String(video.duration ? video.currentTime / video.duration : 0))
    const follow = () => {
      show()
      following = requestAnimationFrame(follow)
    }
    bar.addEventListener('pointerdown', (e) => {
      bar.setPointerCapture(e.pointerId)
      bar.classList.add('scrubbing')
      seek(e)
    })
    const seek = (e: PointerEvent) => {
      if (!bar.hasPointerCapture(e.pointerId) || !video.duration) return
      const r = line.getBoundingClientRect()
      video.currentTime = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * video.duration
      show()
    }
    bar.addEventListener('pointermove', seek)
    bar.addEventListener('lostpointercapture', () => bar.classList.remove('scrubbing'))
    box.addEventListener('pointerenter', () => (following ||= requestAnimationFrame(follow)))
    box.addEventListener('pointerleave', () => {
      cancelAnimationFrame(following)
      following = 0
    })
    return bar
  }

  // A picture's or video's shape (width over height), on its box once it's loaded, for
  // sizing it whole in a project's detail (CSS): a video's from its first frame's picture,
  // and from itself once it knows its size (so one without that picture still fits). (None
  // for one without a size of its own, as an SVG with only a viewBox.)
  function shape<T extends HTMLElement>(media: T, box: HTMLElement): T {
    const set = (w: number, h: number) => w && h && box.style.setProperty('--media-aspect', String(w / h))
    if (media instanceof HTMLVideoElement) media.addEventListener('loadedmetadata', () => set(media.videoWidth, media.videoHeight))
    else if (media instanceof HTMLImageElement) media.addEventListener('load', () => set(media.naturalWidth, media.naturalHeight))
    return media
  }

  function setSound(on: boolean) {
    soundOn = on
    for (const { video } of videos) video.muted = !on || video.paused
    document.documentElement.classList.toggle('sound-on', on)
    for (const button of list.querySelectorAll('.video-sound'))
      button.setAttribute('aria-label', on ? 'Turn sound off' : 'Turn sound on')
  }

  // A project's Read More, at the end of it: outlined as the Send button, and hovered, in
  // its stem's color the same way; clicked, it opens the project out. (Added once the project's on the
  // page: its ink reads its color there.)
  function readMore(article: HTMLElement, i: number, image: HTMLElement) {
    const button = el('button', 'outline-button project-more', { type: 'button' })
    const word = el('span', '', {}, 'Read More')
    const outline = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    outline.setAttribute('aria-hidden', 'true')
    const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect')
    rect.setAttribute('width', '100%')
    rect.setAttribute('height', '100%')
    outline.append(rect)
    button.append(word, outline)
    button.style.setProperty('--along', along(i))
    button.addEventListener('click', () => openOut(i))
    article.append(button)
    const stemColor = () => getComputedStyle(button).getPropertyValue('--along-color')
    // (hovering its image colors it too, as hovering it draws the image's frame, CSS: either
    // says the same, that clicking opens the project out)
    // (not its video's controls: those are their own)
    drawColorOnHover([button, image], word, stemColor, hoverDraw, [], videoControls)
    const spreadTime = Math.max(0, hoverDraw.total - hoverDraw.trace - hoverDraw.fill)
    circleInk(button, outline, `read-more-${i}`, spreadTime, [image], videoControls).update(stemColor(), true)
  }

  // A project opened out (its Read More or its image clicked): it grows in place, in the
  // page, rather than over it, so the page keeps its one scroll and nothing above it moves.
  // Its title and text, then its image, then its detail (paragraphs, pictures, videos), stacked the
  // width of the strip, where its text was across; the stems below are pushed down. The
  // strip holds still while it's open (the step buttons and the bar are off, the other
  // projects hidden). The image, title and text glide to their new places (the browser's
  // view transitions: where there are none, it just changes). It adds a step to the
  // history (#its-name), so the browser's back closes it, as do Escape and the close button
  // (an X in the room right of the project's text, sticking below the nav, its outline in
  // the project's color). Closing, the page first glides to where the Work nav item lands
  // (`landing`, below).
  let opened: { i: number } | undefined
  const closeButton = chapter.querySelector<HTMLButtonElement>('.project-close')!
  const closeInk = circleInk(
    closeButton,
    closeButton.querySelector('svg')!,
    'project-close',
    Math.max(0, hoverDraw.total - hoverDraw.trace - hoverDraw.fill),
  )
  // the parts that glide, named for the view transition (one project's at a time)
  const glide = (i: number, on: boolean) => {
    const article = projectEls[i]
    for (const part of ['title', 'description', 'image'])
      article.querySelector<HTMLElement>(`.project-${part}`)!.style.viewTransitionName = on ? `project-${part}` : ''
    // (and the previous and next buttons, moving between their places closed and opened out)
    for (const step of ['previous', 'next'])
      chapter.querySelector<HTMLElement>(`.project-step.${step}`)!.style.viewTransitionName = on ? `project-${step}` : ''
  }
  const changeGliding = async (i: number, change: () => void) => {
    if (!document.startViewTransition) return change()
    glide(i, true)
    await document.startViewTransition(change).finished.catch(() => {})
    glide(i, false)
  }
  const openOut = (i: number) => {
    if (opened || !open) return
    const article = projectEls[i]
    const detail = article.querySelector<HTMLElement>('.project-detail')!
    if (!detail.childElementCount)
      detail.append(
        ...projects[i].detail.map((d) => {
          if ('text' in d) return el('p', 'project-detail-text', {}, d.text)
          if ('list' in d) {
            const list = el('ul', 'project-detail-text project-detail-list')
            list.append(...d.list.map((item) => el('li', '', {}, item)))
            return list
          }
          const box = media({ ...projects[i], media: d.media }, i)
          if (d.scale) box.style.setProperty('--detail-scale', String(d.scale))
          return box
        }),
      )
    opened = { i }
    closeButton.style.setProperty('--along', along(i))
    closeInk.update(getComputedStyle(closeButton).getPropertyValue('--along-color'), true)
    // (the close button drawn in once the glide's done: during it the page shows as still
    // pictures, which would just fade it in)
    changeGliding(i, () => {
      article.classList.add('opened-out')
      chapter.classList.add('opened-out')
      pickPlaying()
    }).then(placeClose)
    history.pushState({ openedOut: i }, '', `#${slug(projects[i].name)}`)
  }
  // Where the Work chapter lands (its nav item, and closing an opened-out project): the
  // span from [Projects]' top to the branch's bottom centred in the window below the nav
  // (or, taller than that, its top just under the nav). Set as the chapter's scroll margin
  // (CSS: --landing-offset, past the nav's height), so the nav's jump lands there itself;
  // measured as the page changes, though not opened out (the span's the closed one).
  // Going there, whatever height it lands at, the through-line draws on as far as the
  // branch (`land`), so the stems always come up.
  const section = chapter.closest<HTMLElement>('.chapter')!
  const header = chapter.querySelector<HTMLElement>('.part-header')!
  let landingOffset = 0
  // (the nav's height: the chapter's scroll margin, less the landing offset in it)
  const navHeight = () => parseFloat(getComputedStyle(section).scrollMarginTop) - landingOffset
  const measureLanding = () => {
    if (chapter.classList.contains('opened-out')) return
    const top = section.getBoundingClientRect().top
    // (where the header sits open: its layout place, not where --header-drop has it now)
    const spanTop = chapter.getBoundingClientRect().top + header.offsetTop - top
    const span = branch.getBoundingClientRect().bottom - top - spanTop
    // (the chapter's top that far above where the span's top sits: the span starts in it)
    landingOffset = Math.max(0, (innerHeight - navHeight() - span) / 2) - spanTop
    section.style.setProperty('--landing-offset', `${landingOffset}px`)
  }
  new ResizeObserver(measureLanding).observe(section)
  // Closed, the header sits down by the stems, as far above them as it is open above the
  // strip: lowered by the room the hidden strip keeps over them (CSS: --header-drop; it
  // goes back up as the strip shows). Measured as the page changes.
  const measureDrop = () => {
    const room = header.offsetTop + header.offsetHeight + parseFloat(getComputedStyle(header).marginBottom)
    chapter.style.setProperty('--header-drop', `${Math.max(0, stems.offsetTop - room)}px`)
  }
  new ResizeObserver(measureDrop).observe(chapter)
  addEventListener('resize', measureLanding)
  // (gliding there: done once the scroll ends, or after a while regardless)
  const land = () => drawTo(branch)
  const toLanding = async () => {
    land()
    const to = scrollY + section.getBoundingClientRect().top - (parseFloat(getComputedStyle(section).scrollMarginTop) || 0)
    if (Math.abs(scrollY - to) <= 1) return
    scrollTo({ top: to, behavior: 'smooth' })
    await Promise.race([new Promise((r) => addEventListener('scrollend', r, { once: true })), sleep(1500)])
  }
  // The close button shows while a project's opened out and the button's at its place or
  // above it: not pushed down off it (the page above the project, the button not yet
  // stuck), nor gone under the nav (carried up by the project's end). Showing, the nav's branch draws out to it, and then the button draws in (CSS:
  // .close-drawn); going, the button draws out, and then the branch draws back.
  let closeShown = false
  let closeStep: number | undefined
  const placeClose = () => {
    const top = closeButton.getBoundingClientRect().top
    const show = opened !== undefined && top <= parseFloat(getComputedStyle(closeButton).top) + 0.5 && top >= navHeight()
    if (show === closeShown) return
    closeShown = show
    clearTimeout(closeStep)
    if (show) {
      branchTo(closeButton)
      closeStep = setTimeout(() => chapter.classList.add('close-drawn'), cssTime(chapter, '--branch-draw'))
    } else {
      chapter.classList.remove('close-drawn')
      closeStep = setTimeout(() => branchTo(undefined), cssTime(chapter, '--close-draw'))
    }
  }
  addEventListener('scroll', placeClose, { passive: true })
  const closeOut = async (back: boolean) => {
    if (!opened) return
    const { i } = opened
    opened = undefined
    // (gliding back, the close button drawn out first, as during the glide it would just fade)
    const drawn = chapter.classList.contains('close-drawn')
    placeClose()
    if (back && drawn) await sleep(cssTime(chapter, '--close-draw'))
    if (back) {
      gliding = true
      pickPlaying()
      await toLanding()
      gliding = false
    }
    const change = () => {
      projectEls[i].classList.remove('opened-out')
      chapter.classList.remove('opened-out')
      pickPlaying()
    }
    if (back) await changeGliding(i, change)
    else change()
  }
  // (the close button and Escape take back the history step it added, when it's the one
  // we're on; going back closes it)
  const askClose = () => {
    if (opened && history.state?.openedOut === opened.i) history.back()
    else closeOut(true)
  }
  closeButton.addEventListener('click', askClose)
  addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return
    if (viewing) askCloseView()
    else if (opened) askClose()
  })
  addEventListener('popstate', () => {
    if (viewing && !history.state?.viewing) closeView()
    if (opened && history.state?.openedOut !== opened.i) closeOut(true)
  })

  // Viewing a picture or video whole: over everything, as big as the window allows (a
  // margin's half from its edges, in its own shape), the page behind faded and blurred
  // (CSS). It's a copy of the media's box, so a video has its speaker and scrub bar, and
  // carries on from where it was (it's the biggest in view, so it's the one playing); it
  // glides there from its place, and back. Clicked anywhere but its controls, or Escape,
  // or back, it closes (the project staying open). The window turning (a phone rotated) just refits it; closed after,
  // the page is brought back to the media.
  const viewer = el('div', 'media-view')
  document.body.append(viewer)
  viewer.addEventListener('click', (e) => {
    if (!(e.target as Element).closest(videoControls)) askCloseView()
  })
  // (viewing adds a step to the history, as opening out does, so back closes the view
  // alone; closing it otherwise takes that step back)
  const askCloseView = () => {
    if (history.state?.viewing) history.back()
    else closeView()
  }
  let viewing: { from: HTMLElement; box: HTMLElement; size: string } | undefined
  const windowSize = () => `${innerWidth}x${innerHeight}`
  // (one element gliding into another's place, as the page changes)
  const morph = (from: HTMLElement, to: HTMLElement, change: () => void) => {
    if (!document.startViewTransition) return change()
    from.style.viewTransitionName = 'media-view'
    document
      .startViewTransition(() => {
        from.style.viewTransitionName = ''
        change()
        to.style.viewTransitionName = 'media-view'
      })
      .finished.finally(() => (to.style.viewTransitionName = ''))
  }
  const view = (from: HTMLElement, project: Project, i: number) => {
    if (viewing) return
    const box = el('div', 'project-image')
    box.style.setProperty('--along', along(i))
    const aspect = from.style.getPropertyValue('--media-aspect')
    if (aspect) box.style.setProperty('--media-aspect', aspect)
    box.append(...content(project, i, box))
    const [was, video] = [from, box].map((b) => b.querySelector('video'))
    if (was && video) {
      const at = was.currentTime
      video.addEventListener('loadedmetadata', () => (video.currentTime = at), { once: true })
    }
    viewing = { from, box, size: windowSize() }
    history.pushState({ ...history.state, viewing: true }, '')
    morph(from, box, () => {
      viewer.append(box)
      document.documentElement.classList.add('viewing')
      pickPlaying()
    })
  }
  function closeView() {
    if (!viewing) return
    const { from, box, size } = viewing
    viewing = undefined
    const [was, video] = [from, box].map((b) => b.querySelector('video'))
    if (was?.src && video) was.currentTime = video.currentTime
    const k = videos.findIndex((v) => v.video === video)
    if (k >= 0) videos.splice(k, 1)[0].stop(true)
    morph(box, from, () => {
      box.remove()
      document.documentElement.classList.remove('viewing')
      if (windowSize() !== size) from.scrollIntoView({ block: 'center', behavior: 'instant' })
      pickPlaying()
    })
  }

  // the project shown: its head filled, and in its color
  const select = (i: number) =>
    stemEls.forEach((stem, k) => {
      stem.button.classList.toggle('selected', k === i)
      stem.set({ selected: k === i })
    })
  const shown = () => Math.round(list.scrollLeft / Math.max(1, list.clientWidth))
  // Only one video plays at a time (and so, with sound on, only it is heard, every video
  // being unmuted): the one most in view, of those showing (the projects
  // open, its project not hidden), within the window and the strip; the rest pause where
  // they are (none in view, none plays). Picked again, once a frame at most, whenever what's
  // in view may have changed: the page or the strip scrolling, the window resizing, the
  // projects opening or closing (and their fade ending), a project opening out or back.
  // (none while the page glides back up from an opened-out project: it passes them all)
  let picking = 0
  let gliding = false
  const pickPlaying = () => {
    picking ||= requestAnimationFrame(() => {
      picking = 0
      const strip = list.getBoundingClientRect()
      const inView = (v: HTMLVideoElement) => {
        if (!v.checkVisibility({ visibilityProperty: true, opacityProperty: true })) return 0
        // (one viewed whole, only it)
        if (viewing && !v.closest('.media-view')) return 0
        const r = v.getBoundingClientRect()
        // (one viewed whole isn't in the strip: the window bounds it alone)
        const within = v.closest('.media-view') ? { left: 0, right: innerWidth } : strip
        const w = Math.min(r.right, within.right, innerWidth) - Math.max(r.left, within.left, 0)
        const h = Math.min(r.bottom, innerHeight) - Math.max(r.top, 0)
        return w > 0 && h > 0 ? w * h : 0
      }
      const seen = videos.map((v) => ({ ...v, area: inView(v.video) }))
      const best = gliding
        ? undefined
        : seen.reduce<(typeof seen)[number] | undefined>((a, b) => (b.area > (a?.area ?? 0) ? b : a), undefined)
      for (const v of seen)
        if (v === best) v.play()
        // (one only behind a video viewed whole keeps its file: it carries on from there)
        else v.stop(v.area === 0 && !(viewing && v.video === viewing.from.querySelector('video')))
    })
  }
  addEventListener('scroll', pickPlaying, { passive: true })
  addEventListener('resize', pickPlaying)
  list.addEventListener('scroll', pickPlaying, { passive: true })
  list.addEventListener('transitionend', pickPlaying)

  // where the strip is scrolled to, for the bar along the branch (CSS): how far along it the
  // view starts, how much of it the view is, and how far through the projects (0 to 1, as
  // the stems' --along)
  const scrolled = () => {
    const width = Math.max(1, list.scrollWidth)
    chapter.style.setProperty('--view-at', String(list.scrollLeft / width))
    chapter.style.setProperty('--view-span', String(list.clientWidth / width))
    chapter.style.setProperty('--view-along', String(list.scrollLeft / Math.max(1, width - list.clientWidth)))
  }
  list.addEventListener(
    'scroll',
    () => {
      select(shown())
      scrolled()
    },
    { passive: true },
  )
  new ResizeObserver(scrolled).observe(list)

  // Dragging the bar scrolls the strip with it, the bar staying under the pointer (the bar
  // is to the branch as the view is to the strip); let go, the strip settles on the nearest
  // project (slideTo, below). (Snapping is off while dragging, or the strip would jump
  // between projects.)
  const bar = stems.querySelector<HTMLElement>('.view-bar')!
  let dragged = 0 // where the strip was grabbed, plus how far it's been dragged since
  dragToFling(bar, {
    grab: () => {
      stopSliding()
      list.style.scrollSnapType = 'none'
      bar.classList.add('dragging')
      dragged = list.scrollLeft
    },
    move: (dx) => {
      dragged += (dx * list.scrollWidth) / branch.clientWidth
      list.scrollLeft = dragged
    },
    release: () => {
      bar.classList.remove('dragging')
      slideTo(shown())
    },
  })

  // The bar is the shown stem's color carried on along the branch: opening, it grows out
  // from the stem's foot (its middle) both ways once the stem's color has spread down to
  // the branch, at the color's pace and curve; closing, it draws back in before the stem's
  // color drains (CSS: --bar-spread, how far either side of its middle it reaches).
  let closing: number | undefined
  let barRun: Animation | undefined
  const barHalf = () => (list.clientWidth / Math.max(1, list.scrollWidth)) * branch.clientWidth / 2
  const runBar = (to: number, duration: number, easing: string, delay = 0) => {
    const now = parseFloat(getComputedStyle(bar).getPropertyValue('--bar-spread'))
    barRun?.cancel()
    bar.style.setProperty('--bar-spread', `${to}px`)
    barRun = bar.animate([{ '--bar-spread': `${now}px` }, { '--bar-spread': `${to}px` }], {
      duration,
      delay,
      easing,
      fill: 'backwards',
    })
  }
  // (growing, it sets off at the speed the stem's color reaches the branch at, and eases
  // out: no longer than the color's whole spread)
  const growBar = (stem: (typeof stemEls)[number]) => {
    const half = barHalf()
    const { in: wait, speed } = stem.foot()
    const longest = stem.timeFor(Infinity)
    runBar(half, speed > 0 ? Math.min(longest, (spreadCurve.rate(0) * half) / speed) : longest, spreadEasing, wait)
  }
  // (drawing back in, it eases in, ending at the speed the stem's color then starts to drain
  // at; returns how long it takes)
  const shrinkBar = (stem: (typeof stemEls)[number] | undefined) => {
    const now = parseFloat(getComputedStyle(bar).getPropertyValue('--bar-spread'))
    const duration = stem ? stem.timeFor(now) : 0
    runBar(0, duration, spreadEasingIn)
    return duration
  }

  // Sliding the strip to a project: pulled there as by a spring, critically damped (it moves
  // off quickly and settles in softly, never overshooting), settling within --slide-time.
  // Sent on to another on the way (a step pressed again), only where it's pulled to
  // changes: it carries on from where it is at the speed it's going, as one slide. Where
  // it's heading is remembered till it gets there, so a step pressed on the way goes on
  // from there, not from the one still showing. (Snapping is off while it slides, or every
  // frame's position would be snapped; it lands on a project, where snapping would put it.)
  let heading: number | undefined
  let slide: { at: number; speed: number; to: number; last: number } | undefined
  let frame: number | undefined
  const slideTo = (i: number) => {
    if (!projectEls[i]) return
    heading = i
    slide ??= { at: list.scrollLeft, speed: 0, to: 0, last: performance.now() }
    slide.to = projectEls[i].offsetLeft
    list.style.scrollSnapType = 'none'
    frame ??= requestAnimationFrame(sliding)
  }
  const sliding = (now: number) => {
    const s = slide!
    const pull = SPRING_SETTLES / cssTime(chapter, '--slide-time')
    ;[s.at, s.speed] = springStep(s.at - s.to, s.speed, pull, now - s.last)
    s.at += s.to
    s.last = now
    // (there, near enough: within half a pixel, and all but still)
    const done = Math.abs(s.at - s.to) < 0.5 && Math.abs(s.speed) < 0.01
    list.scrollLeft = done ? s.to : s.at
    if (done) stopSliding()
    else frame = requestAnimationFrame(sliding)
  }
  const stopSliding = () => {
    if (frame !== undefined) cancelAnimationFrame(frame)
    frame = slide = heading = undefined
    list.style.scrollSnapType = ''
  }

  // The previous and next project's buttons: each steps the strip one project along. Like a
  // stem, each is in a color, whole, or not: in it while hovered, or when it has no project
  // to go to (at either end of the strip), and then the color is see-through. The color is
  // that of the project it goes to (its stem's place along the gradient); when that changes
  // (the strip moving on), the new color spreads over the old.
  const steps = (['previous', 'next'] as const).map((name, k) => {
    const button = chapter.querySelector<HTMLButtonElement>(`.project-step.${name}`)!
    const by = k === 0 ? -1 : 1
    // (opened out, it closes the project first, the page gliding to the landing, as a stem does)
    button.addEventListener('click', async () => {
      if (opened) await closeOut(true)
      slideTo((heading ?? shown()) + by)
    })
    const spreadTime = Math.max(0, hoverDraw.total - hoverDraw.trace - hoverDraw.fill)
    return { button, by, ink: circleInk(button, button.querySelector('svg')!, name, spreadTime) }
  })
  const stepsAt = (instant = false) => {
    for (const { button, by, ink } of steps) {
      const to = shown() + by
      button.disabled = !projectEls[to]
      button.style.setProperty('--along', `${to / Math.max(1, projects.length - 1)}`)
      ink.update(button.disabled ? 'transparent' : getComputedStyle(button).getPropertyValue('--along-color'), instant)
    }
  }
  list.addEventListener('scroll', () => stepsAt(), { passive: true })
  stepsAt(true)


  // Narrow, the heads' route between the rows and the stems (above): one timeline per
  // project, its row, traveler and stem all keyed on it, so each hands the head on to the
  // next where they meet, and the whole eases as one; its length is its route's, at a pace
  // taking --stem-route-time over the longest. Opening, the bottom row's sets off first
  // (its stem the rightmost, so none crosses another's way), each --stem-stagger after the
  // one below's; closing, the same routes run back the same way, the top row's (the
  // leftmost stem's) first. The branch grows out along with the first head along it, and
  // draws back behind the last (the bottom row's, either way). Turned around part way,
  // every timeline plays back from where it is; once done, they come off, leaving the CSS
  // of where they ended (opened or closed: #projects.open).
  let route: Animation[] = []
  let routeOpening = false // opening (true) or closing
  let arrived = () => {}
  const travel = (opening: boolean, then: () => void) => {
    arrived = then
    if (route.length) {
      if (routeOpening !== opening) for (const a of route) a.reverse()
      routeOpening = opening
      return
    }
    routeOpening = opening
    const box = stems.getBoundingClientRect()
    const lineWidth = parseFloat(getComputedStyle(branch).height)
    const branchY = box.height - lineWidth / 2
    const ways = rowEls.map(({ row, line }, i) => {
      const y = line.getBoundingClientRect().top + lineWidth / 2 - box.top
      const across = row.offsetWidth
      const stem = stemEls[i].button.querySelector('.stem-line')!.getBoundingClientRect()
      const foot = stem.left + stem.width / 2 - box.left
      const rise = parseFloat(getComputedStyle(stemEls[i].button).getPropertyValue('--stand'))
      const legs = [across, branchY - y, foot, rise]
      return { y, across, foot, legs, length: legs.reduce((a, b) => a + b) }
    })
    const longest = Math.max(...ways.map((w) => w.length))
    const routeTime = cssTime(chapter, '--stem-route-time')
    const stagger = cssTime(chapter, '--stem-stagger')
    const easing = getComputedStyle(chapter).getPropertyValue('--stem-rise-easing')
    route = ways.flatMap(({ y, across, foot, legs, length }, i) => {
      // where along its route each handover is, as a share of it: into the line, down at
      // the branch, at the stem's foot
      const [inLine, atBranch, atFoot] = [1, 2, 3].map((n) => legs.slice(0, n).reduce((a, b) => a + b) / length)
      // (the bottom row first, its stem the rightmost, so none crosses another's way; the
      // top row last, to the leftmost)
      const turn = opening ? ways.length - 1 - i : i
      const timing = {
        duration: (length / longest) * routeTime,
        delay: turn * stagger,
        direction: opening ? 'normal' : 'reverse',
        easing,
        fill: 'both',
      } as const
      const { row, traveler } = rowEls[i]
      const at = (x: number, y: number) => `${x}px ${y}px`
      const branchGrows =
        i === ways.length - 1
          ? [
              branch.animate(
                [
                  { scale: '0 1', offset: 0 },
                  { scale: '0 1', offset: atBranch },
                  { scale: `${foot / box.width} 1`, offset: atFoot },
                  { scale: '1 1', offset: 1 },
                ],
                timing,
              ),
            ]
          : []
      return [
        ...branchGrows,
        row.animate(
          [
            { '--tucked': '0px', '--bob-amount': 1, opacity: 1, offset: 0 },
            { '--tucked': `${across}px`, '--bob-amount': 0, opacity: 1, offset: inLine },
            { '--tucked': `${across}px`, '--bob-amount': 0, opacity: 0, offset: inLine },
            { '--tucked': `${across}px`, '--bob-amount': 0, opacity: 0, offset: 1 },
          ],
          timing,
        ),
        traveler.animate(
          [
            { translate: at(0, y), opacity: 0, offset: 0 },
            { translate: at(0, y), opacity: 0, offset: inLine },
            { translate: at(0, y), opacity: 1, offset: inLine },
            { translate: at(0, branchY), opacity: 1, offset: atBranch },
            { translate: at(foot, branchY), opacity: 1, offset: atFoot },
            { translate: at(foot, branchY), opacity: 0, offset: atFoot },
            { translate: at(foot, branchY), opacity: 0, offset: 1 },
          ],
          timing,
        ),
        stemEls[i].button.animate(
          [
            { '--rise': 0, opacity: 0, offset: 0 },
            { '--rise': 0, opacity: 0, offset: atFoot },
            { '--rise': 0, opacity: 1, offset: atFoot },
            { '--rise': 1, opacity: 1, offset: 1 },
          ],
          timing,
        ),
      ]
    })
    if (opening) {
      const total = Math.max(...route.map((a) => Number(a.effect?.getComputedTiming().endTime)))
      chapter.style.setProperty('--heads-down-time', `${total}ms`)
    }
    const these = route
    Promise.all(these.map((a) => a.finished))
      .then(() => {
        if (route !== these) return
        for (const a of these) a.cancel()
        route = []
        if (routeOpening) arrived()
      })
      .catch(() => {})
  }
  // (the layout changing part way, the heads go straight to where they're going)
  matchMedia('(orientation: portrait)').addEventListener('change', () => route.forEach((a) => a.finish()))

  // (each opening's count, so one waiting on the line can tell it's been overtaken)
  let openings = 0
  // a stem clicked: open at its project; open, show its project, or close if it's shown
  const pick = async (i: number) => {
    if (opened) {
      // (opened out, a stem closes it, the page gliding to where the Work nav item lands
      // first: then the strip goes on as usual)
      await closeOut(true)
      if (shown() === i) return
    }
    if (!open) {
      open = true
      clearTimeout(closing)
      select(i)
      // (the page gliding to where the Work nav item lands, the strip and stems in view;
      // the line drawing on to the branch, and the heads coming down to it only once it's
      // there, at once if it is: still drawing, they'd run on ahead of it. Closed again
      // first, or opened again, this one's dropped. Where to: the stem picked, or, another
      // picked while waiting, the one the strip's sliding to (slideTo, out of sight). Not
      // shown(): that reads where the strip is, still where it was.)
      toLanding()
      const opening = ++openings
      whenDrawnTo(branch, () => {
        if (!open || opening !== openings) return
        // once the last head is down, they pop up and down as picked without waiting turns
        // (narrow, once they've all come round: the bar then too; set going first, as it
        // says how long the strip waits to show)
        if (narrow())
          travel(true, () => {
            // (the strip may still be sliding to one picked on the way)
            growBar(stemEls[heading ?? shown()])
            chapter.classList.add('settled')
          })
        else chapter.style.removeProperty('--heads-down-time')
        chapter.classList.add('down', 'open')
        pickPlaying()
        const to = heading ?? i
        if (heading === undefined) list.scrollTo({ left: projectEls[to].offsetLeft, behavior: 'instant' })
        if (!narrow()) {
          growBar(stemEls[to])
          const allDown = cssTime(chapter, '--stem-rise-time') + (projects.length - 1) * cssTime(chapter, '--stem-stagger')
          settling = setTimeout(() => chapter.classList.add('settled'), allDown)
        }
      })
    } else if (shown() !== i) slideTo(i)
    else close()
  }
  const close = () => {
    if (!open) return
    // (still waiting on the line to open: nothing's come down yet, so nothing goes back)
    if (!chapter.classList.contains('open')) {
      open = false
      select(-1)
      return
    }
    closeOut(false)
    open = false
    clearTimeout(settling)
    chapter.classList.remove('down', 'open', 'settled')
    if (narrow() || route.length) travel(false, () => {})
    pickPlaying()
    // the bar draws back into the shown stem's foot first, then the stem's color drains
    closing = setTimeout(() => select(-1), shrinkBar(stemEls[shown()]))
  }
  for (const link of collapseLinks) {
    link.addEventListener('click', close)
    link.addEventListener('click', land)
  }

  // A stem's color: in it while hovered or selected. It spreads from where it starts, up
  // and down the stem, over the hover draw's spread time, easing out (quick at first,
  // slowing as it reaches the ends: spreadCurve), as a band (--spread either side of
  // --spread-at, a height above the branch; CSS paints it on the line and head alike)
  // until it covers the whole button (the stem at its tallest); out of it, the band
  // shrinks back the same way. It starts at the pointer, or (selected from the
  // strip) at the head; one already part way keeps its place and turns around. The name
  // takes it letter by letter, each as the band gets to it (text-draw.ts, from the band's
  // start, level with it, so by height alone), and fades back all at once.
  function color(button: HTMLElement, label: HTMLElement, line: HTMLElement) {
    const spreadTime = Math.max(0, hoverDraw.total - hoverDraw.trace - hoverDraw.fill)
    let lettering: AbortController | undefined
    const state = { hovered: false, selected: false }
    let from: number | undefined // where it starts, a height above the branch
    let spreading: Animation | undefined
    // the band's run now: from and to what spread, over how long, from when; and how far
    // it reaches (for its pace)
    let run = { from: 0, to: 0, duration: 0, start: 0 }
    let reach = 1
    const set = (change: Partial<typeof state>) => {
      const was = state.hovered || state.selected
      Object.assign(state, change)
      const want = state.hovered || state.selected
      if (want === was) return
      const b = button.getBoundingClientRect()
      const now = parseFloat(getComputedStyle(button).getPropertyValue('--spread'))
      if (want && now === 0) button.style.setProperty('--spread-at', `${from ?? b.bottom - line.getBoundingClientRect().top}px`)
      const at = parseFloat(getComputedStyle(button).getPropertyValue('--spread-at'))
      reach = Math.max(at, b.height - at)
      const to = want ? reach : 0
      spreading?.cancel()
      button.style.setProperty('--spread', `${to}px`)
      const duration = reach > 0 ? (Math.abs(to - now) / reach) * spreadTime : 0
      spreading = button.animate([{ '--spread': `${now}px` }, { '--spread': `${to}px` }], { duration, easing: spreadEasing })
      run = { from: now, to, duration, start: performance.now() }
      lettering?.abort()
      label.style.color = ''
      if (!want) return
      lettering = new AbortController()
      const t = label.getBoundingClientRect()
      drawText(label, {
        ...hoverDraw,
        trace: 0,
        total: spreadTime + hoverDraw.fill,
        to: getComputedStyle(button).getPropertyValue('--along-color'),
        from: { x: t.left + t.width / 2, y: b.bottom - at },
        reach,
        pace: spreadCurve.when,
        outlines: false,
        signal: lettering.signal,
      })
    }
    button.addEventListener('pointerenter', (e) => {
      if (!hovers(e)) return
      from = button.getBoundingClientRect().bottom - e.clientY
      set({ hovered: true })
      from = undefined
    })
    button.addEventListener('pointerleave', () => set({ hovered: false }))
    // when the band, spreading, gets down to the branch (ms from now; 0 if it's there) and
    // how fast it's going then (px/ms)
    const foot = () => {
      const at = parseFloat(getComputedStyle(button).getPropertyValue('--spread-at'))
      const elapsed = performance.now() - run.start
      const speedAt = (t: number) =>
        run.duration > 0 && t < run.duration ? ((run.to - run.from) / run.duration) * spreadCurve.rate(t / run.duration) : 0
      if (run.to < at || run.from >= at) return { in: 0, speed: Math.max(0, speedAt(elapsed)) }
      const when = spreadCurve.when((at - run.from) / (run.to - run.from)) * run.duration
      return { in: Math.max(0, when - elapsed), speed: speedAt(when) }
    }
    // how long the band would take to spread `distance` px, at its pace
    const timeFor = (distance: number) => (Math.min(distance, reach) / reach) * spreadTime
    return { button, set, foot, timeFor }
  }

  // Drawing in: the branch grows out of the through-line, each stem rising as it's reached.
  chapter.classList.add('undrawn', 'down')
  whenDrawnTo(branch, () => {
    chapter.classList.add('drawing')
    chapter.classList.remove('undrawn', 'down')
    const done = cssTime(chapter, '--branch-grow-time') + cssTime(chapter, '--stem-rise-time')
    setTimeout(() => chapter.classList.remove('drawing'), done)
  })
}

// whether the page has its narrow layout (portrait screens: index.html)
const narrow = () => document.documentElement.classList.contains('narrow')
// a name as it goes in a URL: lower case, words joined by dashes
const slug = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

const el = (tag: string, className: string, attrs: Record<string, string> = {}, text?: string): HTMLElement => {
  const e = document.createElement(tag)
  e.className = className
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v)
  if (text !== undefined) e.textContent = text
  return e
}

// Whether a video has a sound track, as far as the browser says: Firefox outright, Chrome
// once it has decoded some of it (while playing, even muted), Safari by its tracks
const hasSound = (video: HTMLVideoElement): boolean => {
  const v = video as HTMLVideoElement & {
    mozHasAudio?: boolean
    webkitAudioDecodedByteCount?: number
    audioTracks?: { length: number }
  }
  return !!v.mozHasAudio || (v.webkitAudioDecodedByteCount ?? 0) > 0 || (v.audioTracks?.length ?? 0) > 0
}

// A critically damped spring, `off` from where it's pulled to and moving at `speed` (per
// ms), `dt` ms on: how far off it is then, and its speed (exactly, however long the frame).
// `pull` is its stiffness (per ms); SPRING_SETTLES of it settle the spring (within 1% of
// where it set off from: (1 + x)e^-x = 0.01).
const SPRING_SETTLES = 6.64
const springStep = (off: number, speed: number, pull: number, dt: number): [number, number] => {
  const fade = Math.exp(-pull * dt)
  const drift = speed + pull * off
  return [(off + drift * dt) * fade, (speed - drift * pull * dt) * fade]
}

// A CSS time custom property (e.g. "300ms" or "0.3s") in milliseconds.
const cssTime = (e: Element, name: string): number => {
  const value = getComputedStyle(e).getPropertyValue(name).trim()
  return value.endsWith('ms') ? parseFloat(value) : parseFloat(value) * 1000
}
