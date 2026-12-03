// The projects shown in the Projects section, in order (left to right as stems, top to
// bottom once they hang off the through-line). Descriptions are placeholders for now, or
// notes of what each will cover.
export interface Project {
  name: string
  description: string
}

const placeholder =
  'An example description of the project: what it is, what problem it solves, and how it was built. Real text to come.'

export const projects: Project[] = [
  { name: 'ZarchOS', description: placeholder },
  { name: 'Table Topple', description: placeholder },
  { name: 'FPGA Work', description: 'To cover: Tree Multiplier Unit, AXI Median Filter.' },
  { name: 'TI Racing Car', description: placeholder },
  { name: 'Pixel Pane', description: placeholder },
  { name: 'Web App Design', description: 'To cover: VMMX, Chaos Dashboard, this site (i.e. design website).' },
  { name: 'Optibolt', description: placeholder },
]
