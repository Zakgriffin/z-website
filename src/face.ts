// A 3D scan of my face, shown in the Me section and turning as it scrolls past.
// Brought over from the old site (the zak-website repo, public/face_scan.obj), drawn the
// same way: a white matte surface under a sky/ground light, turned about its vertical axis
// by scrolling. The model file is that scan converted once with gltfpack
// (`gltfpack -i face_scan.obj -o face.glb -cc -si 0.5`: compressed, half the triangles),
// 29 MB down to about 0.8 MB; three.js decodes it with the meshopt decoder.
//
// It's drawn only when something changes (a scroll while it's in view, or a resize), not
// every frame. `turns` is how far it turns while the face crosses the window, from
// entering at the bottom to leaving at the top; it faces forward halfway through.
import {
  Box3,
  DoubleSide,
  ColorManagement,
  LinearSRGBColorSpace,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Raycaster,
  Scene,
  Vector3,
  WebGLRenderer,
  type Object3D,
} from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'

export interface FaceOptions {
  turns: number // full turns while the face crosses the window
  fov: number // camera's vertical field of view, degrees
  bounds: boolean // debug: red planes at the model's top and bottom (turning with it)
  forehead: number // height of the forehead point: share of the model's height from its bottom
}

// Where the forehead point lands on the canvas: shares of its width and height from its
// top-left corner.
export type CanvasPoint = { x: number; y: number }

// `onForehead` is told where the forehead point is each time the face is drawn.
export function showFace(
  canvas: HTMLCanvasElement,
  url: string,
  options: FaceOptions,
  onForehead: (point: CanvasPoint) => void,
): void {
  // Lit the way the old site's three.js (r147) lit it, which is much whiter: no color
  // management (colors and output used as given), and the light pi times stronger, as
  // three's old "legacy" lighting scaled it (three r155 dropped that scaling).
  ColorManagement.enabled = false
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true })
  renderer.outputColorSpace = LinearSRGBColorSpace
  const scene = new Scene()
  const camera = new PerspectiveCamera(options.fov, 1, 0.01, 100)
  scene.add(new HemisphereLight(0xffffff, 0x888888, Math.PI))
  const material = new MeshLambertMaterial({ color: 0xffffff })

  let model: Object3D | undefined
  let forehead: Vector3 | undefined // on the model's surface, in the model's own coordinates
  let visible = false

  const draw = () => {
    if (!model || !visible) return
    // 0 as the face's top enters at the window's bottom, 1 as its bottom leaves the top
    const r = canvas.getBoundingClientRect()
    const through = (innerHeight - r.top) / (innerHeight + r.height)
    model.rotation.y = Math.PI + (through - 0.5) * options.turns * 2 * Math.PI
    renderer.render(scene, camera)
    if (forehead) {
      // where the turned model puts the point, through the camera onto the canvas
      model.updateMatrixWorld()
      const p = model.localToWorld(forehead.clone()).project(camera)
      onForehead({ x: (p.x + 1) / 2, y: (1 - p.y) / 2 })
    }
  }

  const resize = () => {
    renderer.setPixelRatio(devicePixelRatio)
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false)
    camera.aspect = canvas.clientWidth / canvas.clientHeight
    camera.updateProjectionMatrix()
    draw()
  }

  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  loader.load(url, (gltf) => {
    model = gltf.scene
    model.traverse((child) => {
      if (child instanceof Mesh) child.material = material
    })
    // turn about the model's own middle, and frame its height to --face-fill of the view
    // (CSS, which also uses it to place the face)
    const fill = parseFloat(getComputedStyle(canvas).getPropertyValue('--face-fill'))
    const box = new Box3().setFromObject(model)
    const center = box.getCenter(new Vector3())
    const size = box.getSize(new Vector3())
    model.children.forEach((child) => child.position.sub(center))
    const half = ((options.fov / 2) * Math.PI) / 180
    camera.position.set(0, 0, size.y / 2 / fill / Math.tan(half) + size.z / 2)
    // The forehead point: straight in from the front of the face (the model's -z side, which
    // turns to the camera), at its height and in line with the nose, to where it meets the
    // surface. The nose is the head's frontmost point (in the model's top half, so not the
    // shirt).
    model.updateMatrixWorld(true)
    const nose = frontmost(model)
    const height = -size.y / 2 + options.forehead * size.y
    const ray = new Raycaster(new Vector3(nose.x, height, -size.z), new Vector3(0, 0, 1))
    const hit = ray.intersectObject(model)[0]
    forehead = model.worldToLocal(hit ? hit.point : new Vector3(0, height, 0))
    if (options.bounds) {
      // translucent red planes the size of the model's footprint, at its top and bottom
      const red = new MeshBasicMaterial({ color: 0xff0000, transparent: true, opacity: 0.35, side: DoubleSide })
      for (const y of [size.y / 2, -size.y / 2]) {
        const plane = new Mesh(new PlaneGeometry(size.x, size.z), red)
        plane.rotation.x = -Math.PI / 2
        plane.position.y = y
        model.add(plane)
      }
    }
    scene.add(model)
    resize()
  })

  new ResizeObserver(resize).observe(canvas)
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting
    draw()
  }).observe(canvas)
  addEventListener('scroll', draw, { passive: true })
}

// The model's frontmost vertex (least z) above its middle, in scene coordinates.
const frontmost = (model: Object3D): Vector3 => {
  const best = new Vector3(0, 0, Infinity)
  const v = new Vector3()
  model.traverse((child) => {
    if (!(child instanceof Mesh)) return
    const pos = child.geometry.attributes.position
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(child.matrixWorld)
      if (v.y > 0 && v.z < best.z) best.copy(v)
    }
  })
  return best
}
