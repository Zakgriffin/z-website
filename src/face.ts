// A 3D scan of my face, shown in the Me section and turning as it scrolls past.
// Brought over from the old site (the zak-website repo, public/face_scan.obj), drawn the
// same way: a white matte surface under a sky/ground light, turned about its vertical axis
// by scrolling. The model file is that scan converted once with gltfpack
// (`gltfpack -i face_scan.obj -o face.glb -cc -si 0.5`: compressed, half the triangles),
// 29 MB down to about 0.8 MB; three.js decodes it with the meshopt decoder.
//
// Until it's grabbed, scrolling turns it: `turns` is how far it turns while the face
// crosses the window, from entering at the bottom to leaving at the top; it faces forward
// halfway through. Grabbed, it lets go of the scroll for good: dragging sideways spins it
// (`dragTurns` turns for a drag the canvas's width), and letting go flings it on as the
// honeycomb is flung (fling.ts), slowing to no faster than `maxSpeed`.
//
// It's drawn only when something changes (a scroll while it's in view and scroll-turned, a
// resize, or while it's spinning), not every frame.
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
import { dragToFling, slowToMax } from './fling.ts'

export interface FaceOptions {
  turns: number // full turns while the face crosses the window (until it's grabbed)
  dragTurns: number // turns for a sideways drag the canvas's width
  maxSpeed: number // turns per second a fling settles back down to
  slowdownTime: number // ms for a too-fast fling to slow (most of the way) to maxSpeed
  fov: number // camera's vertical field of view, degrees
  bounds: boolean // debug: red planes at the model's top and bottom (turning with it)
  forehead: number // height of the forehead point: share of the model's height from its bottom
}

// Where the forehead point lands on the canvas: shares of its width and height from its
// top-left corner.
export type CanvasPoint = { x: number; y: number }

// `file` is the model's .glb file's bytes (fetched by the caller, so it can start early).
// `onForehead` is told where the forehead point is each time the face is drawn.
export function showFace(
  canvas: HTMLCanvasElement,
  file: Promise<ArrayBuffer>,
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
  // how far it's turned (radians) once grabbed, and how fast it's spinning (radians per ms);
  // until then the scroll turns it
  let spun: number | undefined
  let spin = 0

  const scrollTurn = () => {
    // 0 as the face's top enters at the window's bottom, 1 as its bottom leaves the top
    const r = canvas.getBoundingClientRect()
    const through = (innerHeight - r.top) / (innerHeight + r.height)
    return Math.PI + (through - 0.5) * options.turns * 2 * Math.PI
  }

  const draw = () => {
    if (!model || !visible) return
    model.rotation.y = spun ?? scrollTurn()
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
  file.then((bytes) => loader.parseAsync(bytes, '')).then((gltf) => {
    model = gltf.scene
    model.traverse((child) => {
      if (child instanceof Mesh) child.material = material
    })
    // turn about the model's own middle, and frame its height to --face-fill of the view
    // (CSS), with room around it to turn in: as drawn facing forward, its highest point at
    // the top of that share and its lowest at the bottom
    const fill = parseFloat(getComputedStyle(canvas).getPropertyValue('--face-fill'))
    const box = new Box3().setFromObject(model)
    const center = box.getCenter(new Vector3())
    const size = box.getSize(new Vector3())
    model.children.forEach((child) => child.position.sub(center))
    model.updateMatrixWorld(true)
    const framing = frameFacingForward(model, fill, Math.tan(((options.fov / 2) * Math.PI) / 180))
    camera.position.set(0, 0, framing.distance)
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
    // lifted to its framing only now: the nose and forehead are found with its middle at 0
    model.position.y = framing.lift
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

  // Spinning: a loop that runs while it's held or still moving, and in view.
  let lastFrame: number | undefined
  const tick = (now: number) => {
    if (lastFrame === undefined) return
    if (spun === undefined) {
      lastFrame = undefined
      return
    }
    const dt = Math.max(0, now - lastFrame)
    lastFrame = now
    if (!drag.held()) {
      const max = (options.maxSpeed * 2 * Math.PI) / 1000
      spin = Math.sign(spin) * slowToMax(Math.abs(spin), max, dt, options.slowdownTime)
      spun += spin * dt
    }
    draw()
    if (visible && (drag.held() || spin !== 0)) requestAnimationFrame(tick)
    else lastFrame = undefined
  }
  const spinning = () => {
    if (lastFrame !== undefined || !visible) return
    lastFrame = performance.now()
    requestAnimationFrame(tick)
  }

  // radians per screen pixel dragged
  const perPixel = () => (options.dragTurns * 2 * Math.PI) / canvas.getBoundingClientRect().width
  const drag = dragToFling(canvas, {
    grab: () => {
      spun ??= scrollTurn()
      spin = 0
      spinning()
    },
    move: (dx) => {
      spun! += dx * perPixel()
    },
    release: (v) => {
      spin = v.x * perPixel()
      spinning()
    },
  })

  new ResizeObserver(resize).observe(canvas)
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting
    draw()
    spinning()
  }).observe(canvas)
  addEventListener('scroll', () => {
    if (spun === undefined) draw()
  }, { passive: true })
}

// Where the camera goes (its distance) and how far the model is lifted so that, facing
// forward, the model as drawn spans `fill` of the view's height, top to bottom, centered.
// Not its bounding box: a point further back draws smaller, and the top of the head is
// further back than the shirt's front, so a box framed to fill sits low. Each vertex lands
// at height (y + lift) / (distance - z) (over the view's half height, tan of half the fov,
// at distance 1; facing forward the model's -z side faces the camera, so its depth there
// is distance + z). For a distance, the lift that centers the drawn top and bottom is
// found by halving (raising it raises both); then the distance that makes the drawn top
// `fill` of the way up, likewise (further shrinks it).
const frameFacingForward = (model: Object3D, fill: number, tanHalf: number) => {
  const ys: number[] = []
  const zs: number[] = []
  const v = new Vector3()
  model.traverse((child) => {
    if (!(child instanceof Mesh)) return
    const pos = child.geometry.attributes.position
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(child.matrixWorld)
      ys.push(v.y)
      zs.push(v.z)
    }
  })
  // Only some points can be drawn highest: one is never above another that's both higher
  // and nearer the camera. Going from nearest to farthest, those higher than every nearer
  // one are the ones that can (and lower than every nearer one, the lowest), whatever the
  // distance and lift; the rest needn't be checked.
  const order = ys.map((_, i) => i).sort((a, b) => zs[a] - zs[b])
  const tops: number[] = []
  const bottoms: number[] = []
  let highest = -Infinity
  let lowest = Infinity
  for (const i of order) {
    if (ys[i] > highest) {
      highest = ys[i]
      tops.push(i)
    }
    if (ys[i] < lowest) {
      lowest = ys[i]
      bottoms.push(i)
    }
  }
  const drawn = (distance: number, lift: number) => ({
    top: Math.max(...tops.map((i) => (ys[i] + lift) / (distance + zs[i]))),
    bottom: Math.min(...bottoms.map((i) => (ys[i] + lift) / (distance + zs[i]))),
  })
  const halve = (lo: number, hi: number, below: (x: number) => boolean) => {
    for (let k = 0; k < 40; k++) {
      const mid = (lo + hi) / 2
      if (below(mid)) lo = mid
      else hi = mid
    }
    return (lo + hi) / 2
  }
  const height = highest - lowest
  const depth = Math.max(Math.abs(zs[order[0]]), Math.abs(zs[order[order.length - 1]]))
  const centered = (distance: number) =>
    halve(-height, height, (lift) => {
      const { top, bottom } = drawn(distance, lift)
      return top + bottom < 0
    })
  // near enough that it overfills, far enough that it underfills
  const distance = halve(depth + height / 1000, depth + (height * 100) / fill / tanHalf, (d) => drawn(d, centered(d)).top > fill * tanHalf)
  return { distance, lift: centered(distance) }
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
