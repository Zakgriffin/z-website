import uploaded from './media.json'

// The projects shown in the Projects section, in order (left to right as stems, top to
// bottom once they hang off the through-line). Descriptions are written, or (for some)
// notes of what each will cover.
export interface Project {
  name: string
  description: string
  media?: Media // what's shown of it, from its folder (below)
  detail: Detail[] // shown under it once it's opened out, in order (stems.ts)
}

// a paragraph, a list (its items), or a picture or video (at a share of the full width,
// at the left, if scaled), of a project's detail
export type Detail = { text: string } | { list: string[] } | { media: Media; scale?: number }

// A picture or a video (played on its own, muted, looping), by its URL; a video with the
// picture of its first frame, shown until it plays
export interface Media {
  kind: 'image' | 'video'
  url: string
  poster?: string
}
// as written below: a project may name the file in its folder it shows (without one, a
// stand-in), and its detail: paragraphs, lists, and files in its folder by name. Nothing's
// ever picked for it.
interface Written {
  name: string
  description: string
  shows?: string
  detail?: (string | { list: string[] } | { file: string; scale?: number })[]
}

// Each project's pictures and videos, in src/assets/projects/<its name>/ (untracked: the
// folder is where they're edited), each video's first frame in its posters/ (both made
// ready by tools/media.mjs). The dev server serves them where they sit (the glob is lazy
// and in a dropped branch, so a build keeps none of it); the built site loads them from
// the R2 bucket media.json names, each URL carrying its content's hash.
interface File {
  project: string
  name: string
  url: string
}
const fileOf = (path: string, url: string): File => {
  const [project, ...rest] = path.split('/')
  return { project, name: rest.join('/'), url }
}
const files: File[] = import.meta.env.DEV
  ? Object.keys(import.meta.glob('./assets/projects/*/{*,posters/*}.{png,jpg,jpeg,webp,svg,mp4}')).map((path) =>
      fileOf(path.replace('./assets/projects/', ''), new URL(path, import.meta.url).href),
    )
  : Object.entries(uploaded.files).map(([path, hash]) =>
      fileOf(path, `${uploaded.base}/${path.split('/').map(encodeURIComponent).join('/')}?v=${hash}`),
    )
const mediaOf = (file: File, own: File[]): Media =>
  file.name.endsWith('.mp4')
    ? { kind: 'video', url: file.url, poster: own.find((f) => f.name === `posters/${file.name}.jpg`)?.url }
    : { kind: 'image', url: file.url }
// What a project shows and its detail opened out, its files found by name (one not there,
// as in a build, left out)
const mediaFor = ({ name, shows, detail = [] }: Written): Pick<Project, 'media' | 'detail'> => {
  const all = files.filter((f) => f.project === name)
  const named = (file: string) => {
    const found = all.find((f) => f.name === file)
    if (!found && import.meta.env.DEV) console.warn(`${name}: no ${file} in its folder`)
    return found && mediaOf(found, all)
  }
  return {
    media: shows ? named(shows) : undefined,
    detail: detail.flatMap((d): Detail[] => {
      if (typeof d === 'string') return [{ text: d }]
      if ('list' in d) return [d]
      const m = named(d.file)
      return m ? [{ media: m, scale: d.scale }] : []
    }),
  }
}

const written: Written[] = [
  {
    name: 'ZarchOS',
    shows: 'aperture-monitor.mp4',
    detail: [
      'This project is kind of a lot of things. Honestly, I tend to tinker with it a little bit every time I sit down to do any sort of work. In the past, I often moved between MacOS on my laptop, and Windows on my desktop, and while both offered features and made design decisions that I liked, neither provided the exact style and control I was looking for. So, like many others in my position, the obvious solution was turning to Linux. The problem was no out of the box distro felt right for me, and mix and matching parts just didn\'t carry the stylistic or integration cohesion I was looking for. So Zarch was born.',
      { file: 'wide.png' },
      'One part of Zarch that I consider unique is the "rig" awareness. In essence, rig allows me to specify any details that extend beyond what Linux itself can know about my desk setup. This includes wiring connections outside of the chassis as well as physical dimensions and placements of attached devices.',
      { file: 'schematic.mp4' },
      'As an example, the full audio path is linked, from application, to sound card, to exit port, to Sonos amp, to speakers and subwoofer. This allows me to control properties like volume, EQ, or routing from the same GUI used to show system volume.',
      { file: 'volume.mp4' },
      'Zarch also includes an IDE of sorts called Canvas, currently built primarily for working with C code and borrowing design from Figma. It allows for a few novel views of data, like the ability to monitor live memory contents while stepping through a C program, or viewing stack contents in situ within source code.',
      { file: 'canvas-debugger.mp4' },
      'Beyond these utility focused components, Zarch also acts as a testbed for oddball ideas that come to mind since agents are able to reach into the system with more ease than on Windows or MacOS. This could be anything from visualizing agent activity by streaming token characters to keyboard lighting, to driving mouse movement with a leap motion hand tracking controller.',
      { file: 'type-back.mp4' },
      { file: 'leap-motion.mp4' },
      { file: 'orb-jam.mp4' },
    ],
    description:
      'My personal Linux desktop environment, built on Arch and Hyprland. Includes a unified view for system resource usage, a digital twin of the physical desktop rig, system aware integrated volume and notification control, an integrated IDE with bespoke debugging views, and more. Built largely on C++, Qt6, and Quickshell.',
  },
  {
    name: 'Table Topple',
    shows: 'demo trimmed.mp4',
    detail: [
      "The concept behind this project was to build a platform for an augmented reality table top game where players use their phones to see into a virtual space marked by a specially printed game board. The main technical interest was to solve the issue of drift that most AR solutions struggle with. More specifically, if the phone moves too fast, the camera loses lock. If the camera gets in too close, it loses lock. If it's pointed away from the play space, and pointed back, it loses lock. My idea was to introduce a board with a specific printed pattern so that orientation tracking could be done at any distance, with no history of past positions, with or without the accelerometer or gyroscope.",
      { file: 'board-stitched.jpg' },
      'The naive solution here would be to simply use a set of small fiducials, like april tags, laid out as a grid. However, this would cause issues if the camera was say a centimeter or so from the board, since it would be unlikely one full tag would fit within frame for any given angle. Because of this, I decided a better approach would be to utilize a De Bruijn torus pattern, a mathematical object that guarantees all MxN patch are unique (in this case, all 5x5 patches).',
      'The algorithm starts by taking a capture and converting to grayscale. A gradient field is then computed with a sweeping 2x2 kernel. This gradient field then feeds a line segment builder that joins nearby pixels with similar angles. These line segments are then joined into larger line segments that ideally span the full frame, resulting in two families of lines that merge at two vanishing points.',
      { file: 'segment-joining.mp4' },
      'This was the point where I recognized the value of building visualizations in tandem with the pipeline, both to debug stages and to gain perspective on how to proceed. The key insight here was that projecting these two families of line segments onto a sphere around the camera converted those two, possibly infinite distance, vanishing points into the 4 cardinal poles on the sphere. Finding these poles involved solving for the two orthogonal planes of best fit that contained the normal vectors of the projected line segments as arcs.',
      { file: 'arc-sphere.webp' },
      'With these poles discovered, facing direction of the camera was known, just not which cardinal direction it was facing. Projecting the original image down to a gravity level plane, and varying the distance of that plane allowed for a one dimensional solve of the distance to the floor. This gives the rectified projection of the image, at scale.',
      { file: 'rectified.webp' },
      'Finally, with the rectified image, known period, and XY phases of the grid, every 5x5 patch could contribute a position vote for each cardinal rotation. And there you go, full position and orientation reconstruction. Simple as that.',
      "Yeah I know, it's easier to see than to hear.",
      "This project was also the first thing I got to work on with my newfound free time after graduating. It is also the first project I worked on that was largely written by directing agents rather than writing code myself. I originally suspected this would be a difficult change in workflow for me, as in the past, I've been very particular about my coding style. Releasing some of that control over to agents felt like sacrificing a piece of identity in my work.",
      'Well, it did. For a day or two.',
      'After that, I realized the real power of using agents that I had dismissed: Rapid iteration and the ability to work top down rather than bottom up blew me away once I allowed myself to lean in. Describing the stages of the vision pipeline I was looking to build like a spec, conveying that to an agent, seeing the results in a simulated test environment, and using that information to inform my ideas for iteration was a wild feeling.',
      "One thing agents provided that blew me away: Initially, these pipeline stages were written in TypeScript, entirely CPU bound. Since I have an understanding of GPU architecture and algorithm design from acting as a teaching assistant for a CUDA course, I intentionally tried to structure each stage of the overall pipeline in a way that it could later be mapped onto a GPU efficiently, though I anticipated the move to WebGPU would be a headache. To my surprise though, setting up a simulated camera environment early for visualization was incredibly helpful since it allowed me to give agents a clear source of truth for writing GPU friendly translations of each stage of the pipeline. The feeling of having an algorithm with a time per frame of 5 seconds, down to 0.7 seconds without having to intervene was baffling. And with further work and guidance, limiting the number of memory crossovers, and modifying algorithms to increase parallelism, the final pipeline was able to run smoothly at 30fps.",
    ],
    description:
      'AR style board game platform with a from scratch camera pose reconstruction algorithm. Utilizes a printed De Bruijn pattern game board to determine position and orientation of handheld cameras with zero drift. Uses THREE.js and custom WebGPU WGSL shaders for portable acceleration.',
  },
  {
    name: 'Griffin Den',
    shows: 'desktop-demo.mp4',
    detail: [
      "After starting college, my parents moved out of my childhood home and finalized the process of moving into a new house they themselves had designed and engineered. Visiting this place during breaks between semesters, it bugged me that the place was filled with smart devices that each required their own apps, login screens, and general usage. I think part of me felt integrating each of these devices into one cohesive system helped me feel like this unfamiliar place was my home too.",
      { file: 'demo.mp4' },
      "I settled on Homebridge mostly out of convenience to my family. Every iPhone in the house already has Apple Home installed, and Siri could interface with everything without additional work or loopholes. About half of the devices interfaced with had off the shelf plugins, but a few required some more work. The pool for example, with lighting, heating control, and chlorination monitoring, required a bit more digging online to properly interface with.",
      { file: 'home-app.mp4' },
      "I returned to this project a few years later during my initial experimentations with AI agents, which was definitely an awakening in the general poor security of home electronics. As an example, my initial implementation interfacing with the pool devices used an external API since this is what I could find references for online. This meant I needed to make a network request to some server possibly hundreds of miles away just to control a pool that was sitting right outside the door. Supplying agents with Wireshark, and setting up an MITM proxy to watch unencrypted traffic leaving my phone led me to discover that I could interact with the pool by assembling and sending raw UDP datagrams. While this was certainly an improvement, I also realized that there was practically zero authentication flow. In other words, any machine on the network could send a command to, as one small example, max out the chlorinator. Frightening, but as I soon learned, not that uncommon for the things we put in our houses and don’t think twice about.",
      { file: 'control4-interface.mp4' },
      "Another thing that I wasn’t able to crack pre-AI was our air conditioning and AV control. They ran through Control4, which didn’t play nicely with other home network ecosystems without costly plugins. Similarly to the pool discovery, a bit of experimentation with agents led me to a hole in the authentication flow, letting me fool the Control4 system into thinking the Homebridge host was Control4's intended mobile app. Along with connecting simple data streams that fit nicely into the Apple Home UI, like air conditioning, I also experimented with my own home viewer, letting me monitor or control AV routing through a custom web app.",
    ],
    description:
      "Smart home system including lighting, air conditioning, window shades, outdoor fan / pergola coverings, garage door control, pool device monitoring, and AV routing through Control4 integration. Facilitated through a combination of off the shelf and custom Homebridge plugins.",
  },
  {
    name: 'TI Racing Car',
    shows: 'figure-8.mp4',
    detail: [
      "The final project for my Interface and Digital Electronics course at RIT was designing the code and tuning hardware for the Texas Instruments NXP Cup racing car competition. The motivation for doing well? An automatic 100% on the final exam to the top three performing teams.",
      "That was an effective motivation.",
      "The code that my project partner and I settled on was extremely simple, and funnily enough, became the model practically all other teams emulated once a former professor hinted at it. The line scan camera fed a one dimensional array of values for brightness, and the goal was to keep the brightest part, the track, in the middle. My intuition was to treat that array of values as heights along a physical object. The target facing direction should then just be the center of mass of that object. One quick refresher on an equation I learned in high school physics, and we had the core 20 or so lines of the implementation. Sprinkle in a few scaling terms, and dialing the exposure time on the line scan camera was all it took. Not even a PID control loop, just tuned vision, center of mass to wheels, and constant drive speed.",
      { file: 'full-track.mp4' },
      '(This is one of the only videos I have. The final iteration was going so fast it sometimes kicked the track out from under it)',
      "In truth, the main effort was aligning the hardware, keeping it consistent between runs, and iterating until things looked good. I originally designed and printed some calibration stencils, planned for runtime tuning… None of it mattered as much as keeping a few bolts tight and knowing when to stop being greedy with speed. At one in the morning before the next day’s race, after ten or so consecutive test runs on a full track with consistent times, we called it.",
      "That was enough for 3rd place, so no final exam for us.",
    ],
    description:
      'Autonomous vehicle utilizing PID control loop and line scan camera with ADC integration for track alignment. Used MSP432P4111 platform, PWM driven DC motors and servos for steering, Bluetooth module and OLED display for tuning.',
  },
  {
    name: 'Pixel Pane',
    shows: 'sim-building.png',
    detail: [
      "This project was born out of my excitement entering RIT, and a bit of naivety about how much free time I would have. The idea was to convince an entire building worth of residents to allow me to place a small WiFi controlled LED strip in their window as a sort of interactive art installation. I envisioned students gathering in front of Kate Gleason Hall on a Friday night (a hard to miss building on campus visible down the long stretch of walkway leading from dorms to academic buildings). They could then scan a QR code and use their phones to throw colors on the building windows like a motion tracked paintbrush. I even came up with a handful of minigame ideas that could use this system as a base, taking inspiration from Splatoon or whack-a-mole.",
      { file: 'demo.mp4' },
      "While I did write the sensor projection math, networking code, set up a simulator, and tested it with my freshman roommate and some friends, the combination of course load and reality setting in led me to put the project down. Convincing about 100 people I didn’t know to put a WiFi enabled device in their room that I could remotely activate at any time was probably not gonna fly.",
      "A few years later, I actually rewrote the whole project in TypeScript, using THREE.js for a more in depth simulator, but the extent of its deployment ended up being more experimentation with friends on the sim than a physical installation.",
      "Maybe I’ll come back as an alumnus some time and give it another shot…",
      { file: 'logo.svg', scale: 0.15 },
    ],
    description:
      'Interactive display using LED strips placed in windows to function as a drawable pixel board. Used mobile device IMU, WiFi based LED controller, Flutter frontend, and Rust backend.',
  },
  {
    name: 'Optibolt',
    shows: 'dimensions.mp4',
    detail: [
      "Back in sophomore year of high school, I was on a FIRST robotics team (huge surprise). The issue of sorting screws laying around the shop became such a problem that I recall team members spending entire meetings picking screws out of a pile, checking threading, measuring lengths, and repeating. I decided it would be interesting if this could be automated, so I borrowed my mom’s light table and threw a script together. Within 48 hours, I had something that could find a line of best fit through OpenCV contours, rotate the contours to vertical, chop off the screw head, measure length and diameter, and even count peaks and valleys along threads.",
      { file: 'categorize.mp4' },
      "While the final implementation wasn’t perfectly tuned, it could reasonably display those readings for a handful of screws thrown onto the light table or categorize groups of screws at a glance. This was my first experience putting a tool like this together that could benefit not just myself, but my team, and was super rewarding seeing the final result working.",
    ],
    description:
      'OpenCV and Python based tool utilizing vision processing for recognizing key features of an unsorted collection of screws quantifying length, diameter, and thread count.',
  },
]

export const projects: Project[] = written.map((w) => ({ name: w.name, description: w.description, ...mediaFor(w) }))
