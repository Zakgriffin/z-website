// The projects shown in the Projects section, in order (left to right as stems, top to
// bottom once they hang off the through-line). Descriptions are placeholders for now.
export interface Project {
  name: string
  description: string
}

const placeholder =
  'An example description of the project: what it is, what problem it solves, and how it was built. Real text to come.'

export const projects: Project[] = [
  { name: 'Optibolt', description: placeholder },
  { name: 'VMMX', description: placeholder },
  { name: 'Chaos Dashboard', description: placeholder },
  { name: 'Robotics Diagrams', description: placeholder },
  { name: 'Acoustic Haptics', description: placeholder },
  { name: 'Placeholder One', description: placeholder },
  { name: 'Placeholder Two', description: placeholder },
]
