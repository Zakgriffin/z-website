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
  { name: 'Pixel Pane', description: placeholder },
  { name: 'TI Racing Car', description: placeholder },
  { name: 'Tree Multiplier Unit', description: placeholder },
  { name: 'Table Topple', description: placeholder },
  { name: 'ZarchOS', description: placeholder },
]
