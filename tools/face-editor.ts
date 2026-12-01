// A throwaway editor for cleaning the face scan: mark triangles (by piece size, by
// clicking a piece, or by brushing), delete them, and export the result as a new GLB.
// Open it from the dev server at /tools/face-editor.html. It never writes the site's model;
// the export downloads, and gets compressed with gltfpack before replacing anything.
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  HemisphereLight,
  Mesh,
  MeshLambertMaterial,
  PerspectiveCamera,
  Raycaster,
  Scene,
  Vector2,
  Vector3,
  WebGLRenderer,
  Box3,
} from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import faceUrl from '../src/assets/face-clean.glb?url'

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const canvas = $<HTMLCanvasElement>('view')
const renderer = new WebGLRenderer({ canvas, antialias: true })
renderer.setPixelRatio(devicePixelRatio)
const scene = new Scene()
scene.add(new HemisphereLight(0xffffff, 0x666666, Math.PI))
const camera = new PerspectiveCamera(30, 1, 0.001, 100)
const controls = new OrbitControls(camera, canvas)
controls.addEventListener('change', () => render())

const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(faceUrl)
let source: Mesh | undefined
gltf.scene.traverse((c) => {
  if (c instanceof Mesh && !source) source = c
})
source!.updateWorldMatrix(true, false)

// The model as plain triangles in world space: three corners each (so each triangle can
// be colored on its own), plus which piece each triangle belongs to.
const original = source!.geometry as BufferGeometry
const pos = original.attributes.position
const index = original.index!
const corner = new Vector3()
let tris: Float32Array // 9 numbers per live triangle
{
  const n = index.count / 3
  tris = new Float32Array(n * 9)
  for (let i = 0; i < index.count; i++) {
    corner.fromBufferAttribute(pos, index.getX(i)).applyMatrix4(source!.matrixWorld)
    tris.set([corner.x, corner.y, corner.z], i * 3)
  }
}
let marked = new Uint8Array(tris.length / 9)
let piece = new Int32Array(0)
let pieceSize = new Int32Array(0)
const history: { tris: Float32Array }[] = []

// Pieces: triangles that share a corner position are joined.
const findPieces = () => {
  const n = tris.length / 9
  const ids = new Map<string, number>()
  const parent: number[] = []
  const find = (a: number): number => {
    while (parent[a] !== a) a = parent[a] = parent[parent[a]]
    return a
  }
  const cornerId = (t: number, k: number) => {
    const o = t * 9 + k * 3
    const key = `${tris[o]},${tris[o + 1]},${tris[o + 2]}`
    let id = ids.get(key)
    if (id === undefined) {
      id = ids.size
      ids.set(key, id)
      parent.push(id)
    }
    return id
  }
  const first = new Int32Array(n)
  for (let t = 0; t < n; t++) {
    const a = find(cornerId(t, 0))
    parent[find(cornerId(t, 1))] = a
    parent[find(cornerId(t, 2))] = a
    first[t] = cornerId(t, 0)
  }
  const roots = new Map<number, number>()
  piece = new Int32Array(n)
  for (let t = 0; t < n; t++) {
    const r = find(first[t])
    if (!roots.has(r)) roots.set(r, roots.size)
    piece[t] = roots.get(r)!
  }
  pieceSize = new Int32Array(roots.size)
  for (let t = 0; t < n; t++) pieceSize[piece[t]]++
}

const material = new MeshLambertMaterial({ vertexColors: true })
const mesh = new Mesh(new BufferGeometry(), material)
scene.add(mesh)
const white = new Color(0xffffff)
const red = new Color(0xff2020)

const rebuild = () => {
  findPieces()
  marked = new Uint8Array(tris.length / 9)
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(tris, 3))
  g.setAttribute('color', new BufferAttribute(new Float32Array(tris.length), 3))
  g.computeVertexNormals()
  mesh.geometry.dispose()
  mesh.geometry = g
  markBySize()
}

const recolor = () => {
  const colors = mesh.geometry.attributes.color as BufferAttribute
  for (let t = 0; t < marked.length; t++) {
    const c = marked[t] ? red : white
    for (let k = 0; k < 3; k++) colors.setXYZ(t * 3 + k, c.r, c.g, c.b)
  }
  colors.needsUpdate = true
  const count = marked.reduce((a, b) => a + b, 0)
  $('stats').textContent = `${marked.length} triangles, ${pieceSize.length} pieces, ${count} marked`
  render()
}

// The size slider is logarithmic: 0 marks nothing, 4 marks pieces under 10,000 triangles.
const sizeLimit = () => {
  const v = parseFloat($<HTMLInputElement>('size').value)
  return v === 0 ? 0 : Math.round(10 ** v)
}
const markBySize = () => {
  const limit = sizeLimit()
  $('sizeOut').textContent = String(limit)
  for (let t = 0; t < marked.length; t++) marked[t] = pieceSize[piece[t]] < limit ? 1 : 0
  recolor()
}
$('size').addEventListener('input', markBySize)
const brushRadius = () => parseFloat($<HTMLInputElement>('brush').value)
const showBrush = () => ($('brushOut').textContent = brushRadius().toFixed(3))
$('brush').addEventListener('input', showBrush)
showBrush()

const remove = () => {
  if (!marked.some((m) => m)) return
  history.push({ tris })
  const keep: number[] = []
  for (let t = 0; t < marked.length; t++) if (!marked[t]) keep.push(t)
  const next = new Float32Array(keep.length * 9)
  keep.forEach((t, i) => next.set(tris.subarray(t * 9, t * 9 + 9), i * 9))
  tris = next
  $<HTMLInputElement>('size').value = '0'
  rebuild()
}
const undo = () => {
  const last = history.pop()
  if (!last) return
  tris = last.tris
  $<HTMLInputElement>('size').value = '0'
  rebuild()
}
$('del').addEventListener('click', remove)
$('undo').addEventListener('click', undo)
$('clear').addEventListener('click', () => {
  marked.fill(0)
  recolor()
})
addEventListener('keydown', (e) => {
  if (e.key === 'Delete' || e.key === 'Backspace') remove()
  if (e.key === 'z' && (e.ctrlKey || e.metaKey)) undo()
})

// Picking: click toggles a whole piece; shift/alt-drag brushes triangles near the cursor;
// ctrl-drag marks a rectangle.
const raycaster = new Raycaster()
const hit = (e: PointerEvent) => {
  const r = canvas.getBoundingClientRect()
  const p = new Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
  raycaster.setFromCamera(p, camera)
  return raycaster.intersectObject(mesh)[0]
}
const brush = (e: PointerEvent, value: number) => {
  const h = hit(e)
  if (!h) return
  const r2 = brushRadius() ** 2
  for (let t = 0; t < marked.length; t++) {
    const o = t * 9
    const cx = (tris[o] + tris[o + 3] + tris[o + 6]) / 3 - h.point.x
    const cy = (tris[o + 1] + tris[o + 4] + tris[o + 7]) / 3 - h.point.y
    const cz = (tris[o + 2] + tris[o + 5] + tris[o + 8]) / 3 - h.point.z
    if (cx * cx + cy * cy + cz * cz < r2) marked[t] = value
  }
  recolor()
}
let brushing: number | undefined
let down: { x: number; y: number } | undefined
// Rectangle: ctrl+drag marks every triangle whose middle falls inside it on screen (through
// the whole model, back included); ctrl+alt+drag unmarks.
let rect: { x: number; y: number; value: number } | undefined
const rectBox = $('rect')
const drawBox = (e: PointerEvent) => {
  if (!rect) return
  rectBox.style.left = `${Math.min(rect.x, e.clientX)}px`
  rectBox.style.top = `${Math.min(rect.y, e.clientY)}px`
  rectBox.style.width = `${Math.abs(e.clientX - rect.x)}px`
  rectBox.style.height = `${Math.abs(e.clientY - rect.y)}px`
}
const markRect = (e: PointerEvent) => {
  const r = canvas.getBoundingClientRect()
  const toNdc = (x: number, y: number) => [((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1]
  const [x0, y0] = toNdc(Math.min(rect!.x, e.clientX), Math.max(rect!.y, e.clientY))
  const [x1, y1] = toNdc(Math.max(rect!.x, e.clientX), Math.min(rect!.y, e.clientY))
  const v = new Vector3()
  for (let t = 0; t < marked.length; t++) {
    const o = t * 9
    v.set(
      (tris[o] + tris[o + 3] + tris[o + 6]) / 3,
      (tris[o + 1] + tris[o + 4] + tris[o + 7]) / 3,
      (tris[o + 2] + tris[o + 5] + tris[o + 8]) / 3,
    ).project(camera)
    if (v.x >= x0 && v.x <= x1 && v.y >= y0 && v.y <= y1 && v.z < 1) marked[t] = rect!.value
  }
  recolor()
}
// capture phase, so the camera controls never see a press that starts a brush or rectangle
canvas.addEventListener(
  'pointerdown',
  (e) => {
    if (e.button !== 0) return
    if (e.ctrlKey || e.metaKey) {
      controls.enabled = false
      rect = { x: e.clientX, y: e.clientY, value: e.altKey ? 0 : 1 }
      drawBox(e)
      rectBox.style.display = 'block'
    } else if (e.shiftKey || e.altKey) {
      brushing = e.shiftKey ? 1 : 0
      controls.enabled = false
      brush(e, brushing)
    } else down = { x: e.clientX, y: e.clientY }
  },
  { capture: true },
)
addEventListener('pointermove', (e) => {
  if (brushing !== undefined) brush(e, brushing)
  drawBox(e)
})
addEventListener('pointerup', (e) => {
  if (rect) {
    markRect(e)
    rect = undefined
    rectBox.style.display = 'none'
    controls.enabled = true
    return
  }
  if (brushing !== undefined) {
    brushing = undefined
    controls.enabled = true
    return
  }
  // a click, not an orbit drag
  if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 4) {
    const h = hit(e)
    if (h && h.faceIndex !== undefined && h.faceIndex !== null) {
      const p = piece[h.faceIndex]
      const value = marked[h.faceIndex] ? 0 : 1
      for (let t = 0; t < marked.length; t++) if (piece[t] === p) marked[t] = value
      recolor()
    }
  }
  down = undefined
})

// Export: the remaining triangles, welded back to shared vertices, as a plain GLB.
$('export').addEventListener('click', async () => {
  const ids = new Map<string, number>()
  const positions: number[] = []
  const indices: number[] = []
  for (let i = 0; i < tris.length / 3; i++) {
    const key = `${tris[i * 3]},${tris[i * 3 + 1]},${tris[i * 3 + 2]}`
    let id = ids.get(key)
    if (id === undefined) {
      id = ids.size
      ids.set(key, id)
      positions.push(tris[i * 3], tris[i * 3 + 1], tris[i * 3 + 2])
    }
    indices.push(id)
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3))
  g.setIndex(indices)
  g.computeVertexNormals()
  const out = new Mesh(g, new MeshLambertMaterial({ color: 0xffffff }))
  const glb = (await new GLTFExporter().parseAsync(out, { binary: true })) as ArrayBuffer
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([glb], { type: 'model/gltf-binary' }))
  a.download = 'face-edited.glb'
  a.click()
})

const render = () => renderer.render(scene, camera)
const resize = () => {
  renderer.setSize(innerWidth, innerHeight, false)
  camera.aspect = innerWidth / innerHeight
  camera.updateProjectionMatrix()
  render()
}
addEventListener('resize', resize)

rebuild()
const box = new Box3().setFromObject(mesh)
const center = box.getCenter(new Vector3())
const size = box.getSize(new Vector3()).length()
controls.target.copy(center)
camera.position.copy(center).add(new Vector3(0, 0, -size * 1.5)) // the face looks down -z
controls.update()
resize()
