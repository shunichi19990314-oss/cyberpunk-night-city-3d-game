import { Box3, Ray, Vector3, type BufferGeometry } from 'three'

const cell = (n: number) => Math.floor(n / 16)
const key = (x: number, z: number) => x * 4096 + z
type Cell = { faces: number[]; edges: number[] }

// Batch packs each quad into four consecutive world-space vertices. Keep offsets
// into the original attribute, even when the renderer swaps in a draft index.
export class SurfaceGrid {
  private cells = new Map<number, Cell>()
  private positions

  constructor(geometry: BufferGeometry, solid = false) {
    const p = (this.positions = geometry.getAttribute('position'))
    for (let i = 0; i < p.count; i += 4) {
      const x = p.getX(i), z = p.getZ(i), u = p.getX(i + 1), v = p.getZ(i + 1)
      const x2 = p.getX(i + 2), z2 = p.getZ(i + 2), x3 = p.getX(i + 3), z3 = p.getZ(i + 3)
      // Only upright street furniture obstructs movement; leave ramps and steps walkable.
      const edge = solid && x === x3 && z === z3 && x2 === u && z2 === v &&
        p.getY(i) < 1.75 && p.getY(i + 3) > 0.4 && p.getY(i + 3) > p.getY(i) && (x !== u || z !== v)
      const right = cell(Math.max(x, u, x2, x3)), front = cell(Math.max(z, v, z2, z3))
      for (let a = cell(Math.min(x, u, x2, x3)); a <= right; a++) {
        for (let b = cell(Math.min(z, v, z2, z3)); b <= front; b++) {
          const id = key(a, b)
          let bucket = this.cells.get(id)
          if (!bucket) this.cells.set(id, bucket = { faces: [], edges: [] })
          bucket.faces.push(i)
          if (edge) bucket.edges.push(i)
        }
      }
    }
  }

  blocked(x: number, z: number, radius: number) {
    const p = this.positions
    for (let a = cell(x - radius); a <= cell(x + radius); a++) {
      for (let b = cell(z - radius); b <= cell(z + radius); b++) {
        const bucket = this.cells.get(key(a, b))
        if (!bucket) continue
        for (const i of bucket.edges) {
          const u = p.getX(i), v = p.getZ(i), dx = p.getX(i + 1) - u, dz = p.getZ(i + 1) - v
          const t = Math.max(0, Math.min(1, ((x - u) * dx + (z - v) * dz) / (dx * dx + dz * dz)))
          if ((x - u - t * dx) ** 2 + (z - v - t * dz) ** 2 < radius * radius) return true
        }
      }
    }
    return false
  }

  trace(ray: Ray, limit: number) {
    const { origin } = ray, end = ray.at(limit, new Vector3()), bounds = new Box3()
    const a = new Vector3(), b = new Vector3(), c = new Vector3(), d = new Vector3(), hit = new Vector3()
    const p = this.positions
    let nearest = limit
    for (let x = cell(Math.min(origin.x, end.x)); x <= cell(Math.max(origin.x, end.x)); x++) {
      for (let z = cell(Math.min(origin.z, end.z)); z <= cell(Math.max(origin.z, end.z)); z++) {
        const bucket = this.cells.get(key(x, z))
        if (!bucket) continue
        bounds.min.set(x * 16, -32000, z * 16)
        bounds.max.set(x * 16 + 16, 32000, z * 16 + 16)
        if (!ray.intersectsBox(bounds)) continue
        for (const i of bucket.faces) {
          a.fromBufferAttribute(p, i)
          b.fromBufferAttribute(p, i + 1)
          c.fromBufferAttribute(p, i + 2)
          d.fromBufferAttribute(p, i + 3)
          if (ray.intersectTriangle(a, b, c, false, hit) || ray.intersectTriangle(a, c, d, false, hit)) {
            const distance = origin.distanceTo(hit)
            if (distance >= 0.1 && distance < nearest) nearest = distance
          }
        }
      }
    }
    return nearest
  }
}
