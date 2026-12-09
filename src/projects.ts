// The projects shown in the Projects section, in order (left to right as stems, top to
// bottom once they hang off the through-line). Descriptions are written, or (for some)
// notes of what each will cover.
export interface Project {
  name: string
  description: string
  media?: Media // what's shown of it, from its folder (below)
}

// A picture or a video (played on its own, muted, looping), by its URL
export interface Media {
  kind: 'image' | 'video'
  url: string
}

// as written below: a project may name the file in its folder it shows (else one's picked)
interface Written {
  name: string
  description: string
  shows?: string
}

// Each project's pictures and videos, in src/assets/projects/<its name>/ (not tracked in
// git yet: the names are still changing). On the dev server only, which serves them where
// they sit: a build leaves them out (the glob is lazy, so nothing of it outlives the
// dropped branch).
const files: string[] = import.meta.env.DEV
  ? Object.keys(import.meta.glob('./assets/projects/*/*.{png,jpg,jpeg,webp,svg,mp4}')).map(
      (path) => new URL(path, import.meta.url).href,
    )
  : []
const mediaOf = (url: string): Media => ({ kind: url.endsWith('.mp4') ? 'video' : 'image', url })
const pick = <T,>(from: T[]): T | undefined => from[Math.floor(Math.random() * from.length)]
// what a project shows: the file it names, or else a picture at random from its folder, or
// else a video
const shownOf = ({ name, shows }: Written): Media | undefined => {
  const own = files.filter((url) => decodeURIComponent(url).split('/').at(-2) === name).map(mediaOf)
  if (shows) return own.find((m) => decodeURIComponent(m.url).split('/').at(-1) === shows)
  return pick(own.filter((m) => m.kind === 'image')) ?? pick(own)
}

const written: Written[] = [
  {
    name: 'ZarchOS',
    shows: 'aperture-monitor.mp4',
    description:
      'My personal Linux desktop environment, built on Arch and Hyprland. Includes a unified view for system resource usage, a digital twin of the physical desktop rig, system aware integrated volume and notification control, an integrated IDE with bespoke debugging views, and more. Built largely on C++, Qt6, and Quickshell.',
  },
  {
    name: 'Table Topple',
    shows: 'demo trimmed.mp4',
    description:
      'AR style board game with a from scratch camera pose reconstruction algorithm. Utilizes a printed De Bruijn pattern game board to determine position and orientation of handheld cameras with zero drift. Uses THREE.js and custom WebGPU WGSL shaders for portable acceleration.',
  },
  { name: 'FPGA Work', description: 'To cover: Tree Multiplier Unit, AXI Median Filter.' },
  {
    name: 'TI Racing Car',
    shows: 'figure-8.mp4',
    description:
      'Autonomous vehicle utilizing PID control loop and line scan camera with ADC integration for track alignment. Used MSP432P4111 platform, PWM driven DC motors and servos for steering, Bluetooth module and OLED display for tuning.',
  },
  {
    name: 'Pixel Pane',
    shows: 'demo.mp4',
    description:
      'Interactive display using LED strips placed in windows to function as a drawable pixel board. Used mobile device IMU, WiFi based LED controller, Flutter frontend, and Rust backend.',
  },
  { name: 'Web App Design', description: 'To cover: VMMX, Chaos Dashboard, this site (i.e. design website).' },
  {
    name: 'Optibolt',
    description:
      'OpenCV and Python based tool utilizing vision processing for recognizing key features of an unsorted collection of screws quantifying length, diameter, and thread count.',
  },
]

export const projects: Project[] = written.map((w) => ({ name: w.name, description: w.description, media: shownOf(w) }))
