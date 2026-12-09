// A crude liquid: particles pushing each other apart where they're crowded and pulling
// together where they're sparse (double density relaxation: Clavet, Beaudoin and Poulin,
// "Particle-based viscoelastic fluid simulation", 2005), falling under a gravity that can
// change from step to step, inside walls given as a grid of signed distances (negative
// inside). Nothing here draws or knows the page: positions in, positions out.
//
// Everything is in the walls' grid cells: positions, the particles' reach (`radius`), and
// gravity (cells per step², per step of `step()`).

export interface Walls {
  cols: number
  rows: number
  // per cell, row by row: how far its middle is from the nearest wall, in cells (negative
  // inside, where the liquid goes)
  distance: Float32Array
}

export interface LiquidOptions {
  radius: number // how far a particle reaches its neighbours (cells)
  stiffness: number // how hard crowding (or sparseness) is undone each step
  nearStiffness: number // how hard particles too close are pushed apart (keeps them from clumping)
  viscosity: number // share of the difference in speed toward each other neighbours lose each step
}

export interface Liquid {
  count: number
  x: Float32Array
  y: Float32Array
  step: (gravity: { x: number; y: number }) => void
}

// Fills the walls with particles from the bottom up (y down) to `fill` of the space inside
// them, packed half a reach apart.
export function liquid(walls: Walls, fill: number, options: LiquidOptions): Liquid {
  const h = options.radius
  const spacing = h / 2
  const at = sampler(walls)

  // the places in a lattice that are inside (a particle's width clear of the walls), lowest first
  const spots: { x: number; y: number }[] = []
  for (let y = spacing / 2; y < walls.rows; y += spacing) {
    for (let x = spacing / 2; x < walls.cols; x += spacing) {
      if (at(x, y).d < -spacing / 2) spots.push({ x, y })
    }
  }
  spots.sort((a, b) => b.y - a.y)
  const count = Math.round(spots.length * fill)
  const x = new Float32Array(count)
  const y = new Float32Array(count)
  for (let i = 0; i < count; i++) {
    x[i] = spots[i].x
    y[i] = spots[i].y
  }
  const vx = new Float32Array(count)
  const vy = new Float32Array(count)
  const px = new Float32Array(count)
  const py = new Float32Array(count)

  // the density at rest: a particle's among others packed as above
  let rest = 0
  for (let j = -2; j <= 2; j++) {
    for (let i = -2; i <= 2; i++) {
      const q = Math.hypot(i, j) * (spacing / h)
      if ((i || j) && q < 1) rest += (1 - q) ** 2
    }
  }

  // neighbours: particles bucketed by reach-sized squares
  const gridCols = Math.ceil(walls.cols / h) + 1
  const gridRows = Math.ceil(walls.rows / h) + 1
  const head = new Int32Array(gridCols * gridRows)
  const next = new Int32Array(count)
  const bucket = (i: number) =>
    Math.min(gridRows - 1, Math.max(0, Math.floor(y[i] / h))) * gridCols + Math.min(gridCols - 1, Math.max(0, Math.floor(x[i] / h)))
  const eachNear = (i: number, visit: (j: number, dx: number, dy: number, r: number) => void) => {
    const cx = Math.min(gridCols - 1, Math.max(0, Math.floor(x[i] / h)))
    const cy = Math.min(gridRows - 1, Math.max(0, Math.floor(y[i] / h)))
    for (let by = Math.max(0, cy - 1); by <= Math.min(gridRows - 1, cy + 1); by++) {
      for (let bx = Math.max(0, cx - 1); bx <= Math.min(gridCols - 1, cx + 1); bx++) {
        for (let j = head[by * gridCols + bx]; j !== -1; j = next[j]) {
          if (j === i) continue
          const dx = x[j] - x[i]
          const dy = y[j] - y[i]
          const r2 = dx * dx + dy * dy
          if (r2 < h * h && r2 > 1e-12) visit(j, dx, dy, Math.sqrt(r2))
        }
      }
    }
  }
  const sort = () => {
    head.fill(-1)
    for (let i = 0; i < count; i++) {
      const b = bucket(i)
      next[i] = head[b]
      head[b] = i
    }
  }

  // no particle moves more than this a step (or it could jump a wall)
  const fastest = h / 2
  const margin = spacing / 2

  const step = (gravity: { x: number; y: number }) => {
    for (let i = 0; i < count; i++) {
      vx[i] += gravity.x
      vy[i] += gravity.y
    }
    // viscosity: neighbours closing on or leaving each other lose some of that speed
    sort()
    if (options.viscosity > 0) {
      for (let i = 0; i < count; i++) {
        eachNear(i, (j, dx, dy, r) => {
          if (j < i) return
          const nx = dx / r
          const ny = dy / r
          const u = (vx[i] - vx[j]) * nx + (vy[i] - vy[j]) * ny
          if (u <= 0) return
          const impulse = (1 - r / h) * options.viscosity * u * 0.5
          vx[i] -= impulse * nx
          vy[i] -= impulse * ny
          vx[j] += impulse * nx
          vy[j] += impulse * ny
        })
      }
    }
    for (let i = 0; i < count; i++) {
      const speed = Math.hypot(vx[i], vy[i])
      if (speed > fastest) {
        vx[i] *= fastest / speed
        vy[i] *= fastest / speed
      }
      px[i] = x[i]
      py[i] = y[i]
      x[i] += vx[i]
      y[i] += vy[i]
    }
    // double density relaxation
    sort()
    for (let i = 0; i < count; i++) {
      let density = 0
      let near = 0
      eachNear(i, (_j, _dx, _dy, r) => {
        const q = 1 - r / h
        density += q * q
        near += q * q * q
      })
      const pressure = options.stiffness * (density - rest)
      const nearPressure = options.nearStiffness * near
      let mx = 0
      let my = 0
      eachNear(i, (j, dx, dy, r) => {
        const q = 1 - r / h
        const push = (h * (pressure * q + nearPressure * q * q)) / 2
        const ux = (dx / r) * push
        const uy = (dy / r) * push
        x[j] += ux
        y[j] += uy
        mx -= ux
        my -= uy
      })
      x[i] += mx
      y[i] += my
    }
    // the walls: anything closer than a margin to one (or through it) is put back that far
    // from it, along the way out of it
    for (let i = 0; i < count; i++) {
      const s = at(x[i], y[i])
      if (s.d > -margin) {
        x[i] -= s.nx * (s.d + margin)
        y[i] -= s.ny * (s.d + margin)
      }
      vx[i] = x[i] - px[i]
      vy[i] = y[i] - py[i]
    }
  }

  return { count, x, y, step }
}

// The walls' distance anywhere (between cells' middles, blended), and which way it grows
// fastest (the way out, unit length).
function sampler(walls: Walls) {
  const { cols, rows, distance } = walls
  const cell = (c: number, r: number) =>
    distance[Math.min(rows - 1, Math.max(0, r)) * cols + Math.min(cols - 1, Math.max(0, c))]
  const value = (x: number, y: number) => {
    const fx = x - 0.5
    const fy = y - 0.5
    const c = Math.floor(fx)
    const r = Math.floor(fy)
    const tx = fx - c
    const ty = fy - r
    const top = cell(c, r) * (1 - tx) + cell(c + 1, r) * tx
    const bottom = cell(c, r + 1) * (1 - tx) + cell(c + 1, r + 1) * tx
    return top * (1 - ty) + bottom * ty
  }
  return (x: number, y: number) => {
    const d = value(x, y)
    const gx = value(x + 0.5, y) - value(x - 0.5, y)
    const gy = value(x, y + 0.5) - value(x, y - 0.5)
    const g = Math.hypot(gx, gy) || 1
    return { d, nx: gx / g, ny: gy / g }
  }
}

// The walls from which cells are inside (row by row): each cell's distance to the nearest
// cell on the other side, less half a cell (so the wall is between them), as a chamfer
// distance (steps of 1 straight, √2 diagonally: within a few percent of the true distance).
export function wallsFrom(inside: Uint8Array, cols: number, rows: number): Walls {
  const toOther = (from: (i: number) => boolean) => {
    const far = cols + rows
    const d = new Float32Array(cols * rows)
    for (let i = 0; i < d.length; i++) d[i] = from(i) ? far : 0
    const diag = Math.SQRT2
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const i = r * cols + c
        if (c > 0) d[i] = Math.min(d[i], d[i - 1] + 1)
        if (r > 0) {
          d[i] = Math.min(d[i], d[i - cols] + 1)
          if (c > 0) d[i] = Math.min(d[i], d[i - cols - 1] + diag)
          if (c < cols - 1) d[i] = Math.min(d[i], d[i - cols + 1] + diag)
        }
      }
    }
    for (let r = rows - 1; r >= 0; r--) {
      for (let c = cols - 1; c >= 0; c--) {
        const i = r * cols + c
        if (c < cols - 1) d[i] = Math.min(d[i], d[i + 1] + 1)
        if (r < rows - 1) {
          d[i] = Math.min(d[i], d[i + cols] + 1)
          if (c < cols - 1) d[i] = Math.min(d[i], d[i + cols + 1] + diag)
          if (c > 0) d[i] = Math.min(d[i], d[i + cols - 1] + diag)
        }
      }
    }
    return d
  }
  const toOutside = toOther((i) => inside[i] === 1)
  const toInside = toOther((i) => inside[i] === 0)
  const distance = new Float32Array(cols * rows)
  for (let i = 0; i < distance.length; i++) {
    distance[i] = inside[i] ? -(toOutside[i] - 0.5) : toInside[i] - 0.5
  }
  return { cols, rows, distance }
}
