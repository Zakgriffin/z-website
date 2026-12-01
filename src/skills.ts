// Skills from the resume, shown in the Me section's honeycomb. Logos come from Simple Icons
// (CC0 icon data; each mark belongs to its owner). Where Simple Icons has no logo for the
// thing itself, `iconOf` names whose logo stands in (the maker, or the family it belongs
// to); with no logo at all, the hexagon shows `label` (or the name).
import type { SimpleIcon } from 'simple-icons'
import {
  siArm,
  siAmd,
  siAutodesk,
  siC,
  siClion,
  siCplusplus,
  siCss,
  siDassaultsystemes,
  siEspressif,
  siHtml5,
  siJavascript,
  siLinux,
  siLtspice,
  siNodedotjs,
  siOpenjdk,
  siPython,
  siRust,
  siStmicroelectronics,
  siTypescript,
  siWireshark,
  siZig,
} from 'simple-icons'

export interface Skill {
  name: string
  icon?: SimpleIcon
  iconOf?: string // set when the logo is a stand-in: whose logo it is
  label?: string // short text for a hexagon with no logo
}

export const software: Skill[] = [
  { name: 'C', icon: siC },
  { name: 'C++', icon: siCplusplus },
  { name: 'Zig', icon: siZig },
  { name: 'Rust', icon: siRust },
  { name: 'VHDL' },
  { name: 'Verilog' },
  { name: 'Java', icon: siOpenjdk, iconOf: 'OpenJDK' },
  { name: 'Python', icon: siPython },
  { name: 'JavaScript', icon: siJavascript },
  { name: 'TypeScript', icon: siTypescript },
  { name: 'CSS', icon: siCss },
  { name: 'HTML', icon: siHtml5 },
  { name: 'Node.js', icon: siNodedotjs },
  { name: 'ARM assembly', icon: siArm, iconOf: 'Arm' },
  { name: 'MIPS assembly', label: 'MIPS' },
  { name: 'Vivado', icon: siAmd, iconOf: 'AMD (Xilinx)' },
  { name: 'Quartus Platform Designer', label: 'Quartus' },
  { name: 'CLion', icon: siClion },
  { name: 'Visual Studio', label: 'VS' },
  { name: 'VS Code', label: 'VS Code' },
  { name: 'Linux', icon: siLinux },
  { name: 'Wireshark', icon: siWireshark },
  { name: 'SolidWorks', icon: siDassaultsystemes, iconOf: 'Dassault Systèmes' },
  { name: 'Inventor', icon: siAutodesk, iconOf: 'Autodesk' },
  { name: 'LTspice', icon: siLtspice },
  { name: 'MATLAB' },
]

export const hardware: Skill[] = [
  { name: 'Xilinx Zynq SoCs', icon: siAmd, iconOf: 'AMD (Xilinx)' },
  { name: 'Altera Arria SoCs', label: 'Arria' },
  { name: 'STM microcontrollers', icon: siStmicroelectronics },
  { name: 'ESP32 microcontrollers', icon: siEspressif, iconOf: 'Espressif' },
  { name: 'GPS receivers', label: 'GPS' },
  { name: 'PLLs', label: 'PLL' },
  { name: 'IMUs', label: 'IMU' },
  { name: 'I2C', label: 'I²C' },
  { name: 'SPI' },
  { name: 'UART' },
  { name: 'AXI', icon: siArm, iconOf: 'Arm (AMBA)' },
  { name: 'Logic analyzer', label: 'Logic' },
  { name: 'Oscilloscope', label: 'Scope' },
  { name: 'Multimeter', label: 'DMM' },
]
