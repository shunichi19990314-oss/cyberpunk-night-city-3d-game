import type { Vec2 } from './geometry'

export type Surface = 'building' | 'water' | 'bridge' | 'post'
export type Footprint = {
  type: Surface
  points: Vec2[]
  height: number
  x: number
  z: number
  sides: { nx: number; nz: number; c: number }[]
}

export const blockSize = 72
export const boundary = 1680
export const streetAngles = [0.37, -0.48, -0.19]
export const streetGrid = (x: number, z: number) => (x > 431 || z > 456 ? 1 : x < -333 && z > -390 ? 2 : 0)
const cell = (n: number) => Math.floor(n / blockSize)
const index = (x: number, z: number) => x * 512 + z

// Each building, quay and crossing uses the same outline for collision and the local map.
export class StreetPlan {
  private grid = new Map<number, Footprint[]>()
  private lots = new Map<number, Footprint[]>()

  add(points: Vec2[], type: Surface, height = 0) {
    const xs = points.map((p) => p[0]),
      zs = points.map((p) => p[1])
    const left = Math.min(...xs),
      right = Math.max(...xs),
      back = Math.min(...zs),
      front = Math.max(...zs)
    const x = (left + right) / 2,
      z = (back + front) / 2
    if (Math.hypot(x, z) > boundary + 390) return
    const sides = points.map(([u, v], i) => {
      const [a, b] = points[(i + 1) % points.length]
      const len = Math.hypot(a - u, b - v)
      let nx = (v - b) / len,
        nz = (a - u) / len
      if ((x - u) * nx + (z - v) * nz > 0) {
        nx = -nx
        nz = -nz
      }
      return { nx, nz, c: u * nx + v * nz }
    })
    const lot = { x, z, points, sides, type, height }
    const put = (store: Map<number, Footprint[]>, key: number) => {
      const list = store.get(key)
      if (list) list.push(lot)
      else store.set(key, [lot])
    }
    put(this.lots, index(cell(x), cell(z)))
    // Expand the broad-phase bounds by the largest clearance used for spawning.
    for (let i = cell(left - 8); i <= cell(right + 8); i++) {
      for (let j = cell(back - 8); j <= cell(front + 8); j++) put(this.grid, index(i, j))
    }
  }

  tile(i: number, j: number) {
    return this.lots.get(index(i, j)) ?? []
  }
  private nearby(x: number, z: number) {
    return this.grid.get(index(cell(x), cell(z))) ?? []
  }

  private contact(x: number, z: number, clearance: number) {
    for (const lot of this.nearby(x, z)) {
      if (lot.type === 'bridge') continue
      const margin = clearance + (lot.type === 'building' ? 0.67 : 0)
      let greatest = -Infinity,
        face = lot.sides[0]
      for (const side of lot.sides) {
        const gap = x * side.nx + z * side.nz - side.c
        if (gap > greatest) {
          greatest = gap
          face = side
        }
        if (greatest >= margin) break
      }
      if (greatest < margin) return { face, depth: margin - greatest }
    }
  }

  clear(x: number, z: number, margin = 0.48) {
    return Math.hypot(x, z) < boundary && !this.contact(x, z, margin)
  }

  // Move in short increments, projecting penetration onto the wall normal to slide at oblique angles.
  move(x: number, z: number, dx: number, dz: number, blocked?: (x: number, z: number) => boolean): Vec2 {
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.38))
    for (let i = 0; i < steps; i++) {
      let u = x + dx / steps,
        v = z + dz / steps
      const d = Math.hypot(u, v)
      if (d > boundary) {
        u *= boundary / d
        v *= boundary / d
      }
      for (let pass = 0; pass < 4; pass++) {
        const hit = this.contact(u, v, 0.48)
        if (!hit) {
          if (!blocked || !blocked(u, v)) {
            x = u
            z = v
          } else if (u !== x && this.clear(u, z) && !blocked(u, z)) x = u
          else if (v !== z && this.clear(x, v) && !blocked(x, v)) z = v
          break
        }
        u += hit.face.nx * (hit.depth + 0.001)
        v += hit.face.nz * (hit.depth + 0.001)
      }
    }
    return [x, z]
  }

  // When a map center lands on a roof, find a nearby street with room to step forward.
  nearest(x: number, z: number, yaw: number): Vec2 {
    const dx = -Math.sin(yaw),
      dz = -Math.cos(yaw)
    for (let r = 0; r <= 190; r += 2) {
      const count = Math.max(1, Math.ceil(r * Math.PI))
      for (let k = 0; k < count; k++) {
        const a = (k * 2 * Math.PI) / count,
          u = x + Math.sin(a) * r,
          v = z + Math.cos(a) * r
        if (
          this.clear(u, v, 2.25) &&
          this.clear(u + dx * 5, v + dz * 5, 2) &&
          this.clear(u + dx * 11, v + dz * 11, 2)
        )
          return [u, v]
      }
    }
    return [0, 0]
  }

  deck(x: number, z: number) {
    for (const lot of this.nearby(x, z)) {
      if (lot.type !== 'bridge') continue
      const edge = Math.max(...lot.sides.map((side) => x * side.nx + z * side.nz - side.c))
      if (edge < 4) return 0.66 * Math.min(1, 1 - edge / 4)
    }
    return 0
  }
}
