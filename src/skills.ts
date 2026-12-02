// Skills from the resume, shown in the Me section's honeycomb, each with its logo file from
// src/assets/skills (SVG where one exists, PNG otherwise; sources in SOURCES.md there).
// `logoOf` marks a stand-in: whose logo it is, when the thing itself has none. `whiten`
// draws a logo as a white silhouette, for marks too dark to see on the page. With no logo
// at all, the hexagon shows `label` (or the name).
import c from './assets/skills/c.svg'
import cpp from './assets/skills/cpp.svg'
import zig from './assets/skills/zig.svg'
import rust from './assets/skills/rust.svg'
import java from './assets/skills/java.svg'
import python from './assets/skills/python.svg'
import javascript from './assets/skills/javascript.svg'
import typescript from './assets/skills/typescript.svg'
import css from './assets/skills/css.svg'
import html from './assets/skills/html.svg'
import nodejs from './assets/skills/nodejs.svg'
import arm from './assets/skills/arm.svg'
import mips from './assets/skills/mips.svg'
import vivado from './assets/skills/vivado.svg'
import clion from './assets/skills/clion.svg'
import visualStudio from './assets/skills/visual-studio.svg'
import vscode from './assets/skills/vscode.svg'
import linux from './assets/skills/linux.svg'
import wireshark from './assets/skills/wireshark.svg'
import solidworks from './assets/skills/solidworks.svg'
import inventor from './assets/skills/inventor.svg'
import matlab from './assets/skills/matlab.png'
import xilinx from './assets/skills/xilinx.svg'
import altera from './assets/skills/altera.svg'
import st from './assets/skills/st.svg'
import espressif from './assets/skills/espressif.svg'
import i2c from './assets/skills/i2c.svg'

export interface Skill {
  name: string
  logo?: string // URL of the logo file
  logoOf?: string // set when the logo is a stand-in: whose logo it is
  whiten?: boolean // draw the logo as a white silhouette
  label?: string // short text for a hexagon with no logo
}

export const software: Skill[] = [
  { name: 'C', logo: c },
  { name: 'C++', logo: cpp },
  { name: 'Zig', logo: zig },
  { name: 'Rust', logo: rust, whiten: true },
  { name: 'VHDL' },
  { name: 'Verilog' },
  { name: 'Java', logo: java },
  { name: 'Python', logo: python },
  { name: 'JavaScript', logo: javascript },
  { name: 'TypeScript', logo: typescript },
  { name: 'CSS', logo: css },
  { name: 'HTML', logo: html },
  { name: 'Node.js', logo: nodejs, whiten: true },
  { name: 'ARM assembly', logo: arm, logoOf: 'Arm' },
  { name: 'MIPS assembly', logo: mips, logoOf: 'MIPS', whiten: true },
  { name: 'Vivado', logo: vivado },
  { name: 'Quartus Platform Designer', label: 'Quartus' },
  { name: 'CLion', logo: clion },
  { name: 'Visual Studio', logo: visualStudio },
  { name: 'VS Code', logo: vscode },
  { name: 'Linux', logo: linux },
  { name: 'Wireshark', logo: wireshark },
  { name: 'SolidWorks', logo: solidworks },
  { name: 'Inventor', logo: inventor, whiten: true },
  { name: 'LTspice' },
  { name: 'MATLAB', logo: matlab },
]

export const hardware: Skill[] = [
  { name: 'Xilinx Zynq SoCs', logo: xilinx, logoOf: 'Xilinx', whiten: true },
  { name: 'Altera Arria SoCs', logo: altera, logoOf: 'Altera', whiten: true },
  { name: 'STM microcontrollers', label: 'STM', logo: st },
  { name: 'ESP32 microcontrollers', label: 'ESP32', logo: espressif, logoOf: 'Espressif', whiten: true },
  { name: 'GPS receivers', label: 'GPS' },
  { name: 'PLLs', label: 'PLL' },
  { name: 'IMUs', label: 'IMU' },
  { name: 'I2C', logo: i2c },
  { name: 'SPI' },
  { name: 'UART' },
  { name: 'AXI', logo: arm, logoOf: 'Arm (AMBA)' },
  { name: 'Logic analyzer', label: 'Logic' },
  { name: 'Oscilloscope', label: 'Scope' },
  { name: 'Multimeter', label: 'DMM' },
]

// ---------------------------------------------------------------------------------------
// Parked: the earlier approach, logos as SVG paths from the Simple Icons npm package
// (uninstalled; `npm install simple-icons` and restore the `icon` branch in honeycomb.ts
// to bring it back).
// ---------------------------------------------------------------------------------------
// // Skills from the resume, shown in the Me section's honeycomb. Logos come from Simple Icons
// // (CC0 icon data; each mark belongs to its owner). Where Simple Icons has no logo for the
// // thing itself, `iconOf` names whose logo stands in (the maker, or the family it belongs
// // to); with no logo at all, the hexagon shows `label` (or the name).
// import type { SimpleIcon } from 'simple-icons'
// import {
//   siArm,
//   siAmd,
//   siAutodesk,
//   siC,
//   siClion,
//   siCplusplus,
//   siCss,
//   siDassaultsystemes,
//   siEspressif,
//   siHtml5,
//   siJavascript,
//   siLinux,
//   siLtspice,
//   siNodedotjs,
//   siOpenjdk,
//   siPython,
//   siRust,
//   siStmicroelectronics,
//   siTypescript,
//   siWireshark,
//   siZig,
// } from 'simple-icons'
//
// export interface Skill {
//   name: string
//   icon?: SimpleIcon
//   iconOf?: string // set when the logo is a stand-in: whose logo it is
//   label?: string // short text for a hexagon with no logo
// }
//
// export const software: Skill[] = [
//   { name: 'C', icon: siC },
//   { name: 'C++', icon: siCplusplus },
//   { name: 'Zig', icon: siZig },
//   { name: 'Rust', icon: siRust },
//   { name: 'VHDL' },
//   { name: 'Verilog' },
//   { name: 'Java', icon: siOpenjdk, iconOf: 'OpenJDK' },
//   { name: 'Python', icon: siPython },
//   { name: 'JavaScript', icon: siJavascript },
//   { name: 'TypeScript', icon: siTypescript },
//   { name: 'CSS', icon: siCss },
//   { name: 'HTML', icon: siHtml5 },
//   { name: 'Node.js', icon: siNodedotjs },
//   { name: 'ARM assembly', icon: siArm, iconOf: 'Arm' },
//   { name: 'MIPS assembly', label: 'MIPS' },
//   { name: 'Vivado', icon: siAmd, iconOf: 'AMD (Xilinx)' },
//   { name: 'Quartus Platform Designer', label: 'Quartus' },
//   { name: 'CLion', icon: siClion },
//   { name: 'Visual Studio', label: 'VS' },
//   { name: 'VS Code', label: 'VS Code' },
//   { name: 'Linux', icon: siLinux },
//   { name: 'Wireshark', icon: siWireshark },
//   { name: 'SolidWorks', icon: siDassaultsystemes, iconOf: 'Dassault Systèmes' },
//   { name: 'Inventor', icon: siAutodesk, iconOf: 'Autodesk' },
//   { name: 'LTspice', icon: siLtspice },
//   { name: 'MATLAB' },
// ]
//
// export const hardware: Skill[] = [
//   { name: 'Xilinx Zynq SoCs', icon: siAmd, iconOf: 'AMD (Xilinx)' },
//   { name: 'Altera Arria SoCs', label: 'Arria' },
//   { name: 'STM microcontrollers', icon: siStmicroelectronics },
//   { name: 'ESP32 microcontrollers', icon: siEspressif, iconOf: 'Espressif' },
//   { name: 'GPS receivers', label: 'GPS' },
//   { name: 'PLLs', label: 'PLL' },
//   { name: 'IMUs', label: 'IMU' },
//   { name: 'I2C', label: 'I²C' },
//   { name: 'SPI' },
//   { name: 'UART' },
//   { name: 'AXI', icon: siArm, iconOf: 'Arm (AMBA)' },
//   { name: 'Logic analyzer', label: 'Logic' },
//   { name: 'Oscilloscope', label: 'Scope' },
//   { name: 'Multimeter', label: 'DMM' },
// ]
