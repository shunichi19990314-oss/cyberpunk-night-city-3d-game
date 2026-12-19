import { BufferAttribute, BufferGeometry, InterleavedBuffer, InterleavedBufferAttribute } from 'three'
import { StreetPlan } from './streets'

export type Point = [number, number, number]
export type Vec2 = [number, number]
export type Rooftop = [x: number, z: number, radius: number, height: number]
export const CYAN = 0x13eaff,
  PINK = 0xff087d,
  RED = 0xff1232,
  GOLD = 0xff842b,
  WHITE = 0xc9ecff
export const TAU = Math.PI * 2
export const rgb = (hex: number) => [hex >> 16, (hex >> 8) & 255, hex & 255]

// Pack quads with independent UVs into a single indexed draw call, even for the small roof details.
export class Batch {
  private data = new Float32Array(36 * 128)
  private end = 0

  face(
    a: Point,
    b: Point,
    c: Point,
    d: Point,
    kind: number,
    tint: number,
    gain = 1,
    width = 1,
    height = 1,
    u = 0,
    v = 0,
  ) {
    if (this.end === this.data.length) {
      const data = new Float32Array(this.data.length * 2)
      data.set(this.data)
      this.data = data
    }
    const data = this.data,
      mult = gain / 255
    const r = (tint >> 16) * mult,
      g = ((tint >> 8) & 255) * mult,
      blue = (tint & 255) * mult
    let i = this.end
    for (let k = 0; k < 4; k++) {
      const p = k === 0 ? a : k === 1 ? b : k === 2 ? c : d
      data[i++] = p[0]
      data[i++] = p[1]
      data[i++] = p[2]
      data[i++] = u + (k === 1 || k === 2 ? width : 0)
      data[i++] = v + (k > 1 ? height : 0)
      data[i++] = r
      data[i++] = g
      data[i++] = blue
      data[i++] = kind
    }
    this.end = i
  }

  geometry(groupDetails = false) {
    const geom = new BufferGeometry()
    const data = new InterleavedBuffer(this.data.subarray(0, this.end), 9)
    geom.setAttribute('position', new InterleavedBufferAttribute(data, 3, 0))
    geom.setAttribute('uv', new InterleavedBufferAttribute(data, 2, 3))
    geom.setAttribute('tint', new InterleavedBufferAttribute(data, 3, 5))
    geom.setAttribute('kind', new InterleavedBufferAttribute(data, 1, 8))
    const index = new Uint32Array(this.end / 6)
    // Keep fine geometry at the end so we can skip it in a reduced-detail motion preview.
    let front = 0,
      back = index.length
    const array = data.array
    function length2(start: number, offset: number) {
      return (
        (array[start] - array[start + offset]) ** 2 +
        (array[start + 1] - array[start + offset + 1]) ** 2 +
        (array[start + 2] - array[start + offset + 2]) ** 2
      )
    }
    for (let p = 0, j = 0; p < this.end; p += 36, j += 4) {
      const small = groupDetails && length2(p, 9) * length2(p, 27) < (array[p + 8] < 0 ? 240 : 85000)
      const i = small ? (back -= 6) : front
      if (!small) front += 6
      index[i] = j
      index[i + 1] = j + 1
      index[i + 2] = j + 2
      index[i + 3] = j
      index[i + 4] = j + 2
      index[i + 5] = j + 3
    }
    geom.userData.draftCount = front
    geom.setIndex(new BufferAttribute(index, 1))
    return geom
  }
}

export const lightExtent = 4096
const gridSize = 1536

export class City {
  walls = new Batch()
  banks = new Batch()
  streets = new StreetPlan()
  details = false
  roads = new Batch()
  river = new Batch()
  lamps: number[] = []
  rooftops: Rooftop[] = []
  lightMap: CanvasRenderingContext2D
  private state = 2301
  private blocked = new Uint8Array(gridSize * gridSize)

  constructor() {
    const map = document.createElement('canvas')
    map.width = map.height = 1024
    const ctx = (this.lightMap = map.getContext('2d')!)
    ctx.fillRect(0, 0, map.width, map.height)
    ctx.translate(512, 512)
    ctx.scale(1024 / lightExtent, 1024 / lightExtent)
    ctx.globalCompositeOperation = 'lighter'
  }

  random() {
    this.state = (Math.imul(1664525, this.state) + 1013904223) >>> 0
    return this.state / 4294967296
  }
  seed(value: number) {
    this.state = value >>> 0
  }
  range(min: number, max: number) {
    return min + this.random() * (max - min)
  }
  item<T>(list: readonly T[]): T {
    return list[Math.floor(this.random() * list.length)]
  }

  // Reserve the footprints of waterways, elevated roads, and hand-built landmarks before infill.
  reserve(x: number, z: number, radius: number) {
    const u = Math.round(x / 5) + gridSize / 2,
      v = Math.round(z / 5) + gridSize / 2
    const r = Math.ceil(radius / 5)
    for (let j = -r; j <= r; j++) {
      const w = Math.round(Math.sqrt(r * r - j * j))
      const offset = (j + v) * gridSize + u
      if (offset > w) this.blocked.fill(1, offset - w, offset + w + 1)
    }
  }

  available(x: number, z: number, radius: number) {
    const u = Math.round(x / 5) + gridSize / 2,
      v = Math.round(z / 5) + gridSize / 2
    const r = Math.round(radius / 5)
    for (let j = -r; j <= r; j++) {
      const w = Math.round(Math.sqrt(r * r - j * j))
      const offset = (j + v) * gridSize + u
      for (let i = offset - w; i <= offset + w; i++) if (this.blocked[i]) return false
    }
    return true
  }

  spill(x: number, z: number, radius: number, hex: number, intensity: number) {
    const ctx = this.lightMap
    const gradient = ctx.createRadialGradient(x, z, 0, x, z, radius)
    const col = rgb(hex).join(',')
    gradient.addColorStop(0, `rgba(${col},${intensity})`)
    gradient.addColorStop(0.45, `rgba(${col},${intensity * 0.37})`)
    gradient.addColorStop(1, `rgba(${col},0)`)
    ctx.fillStyle = gradient
    ctx.fillRect(x - radius, z - radius, radius * 2, radius * 2)
  }

  glow(p: Point, color: number, size: number, power: number, blink = 0) {
    const [r, g, b] = rgb(color)
    this.lamps.push(...p, (r * power) / 255, (g * power) / 255, (b * power) / 255, size, blink)
  }

  beam(a: Point, b: Point, w: number, color: number, power = 1) {
    const dx = b[0] - a[0],
      dz = b[2] - a[2],
      dy = b[1] - a[1]
    const flat = Math.hypot(dx, dz),
      length = Math.hypot(flat, dy)
    if (!length) return
    const x = flat ? dx / flat : 1,
      z = flat ? dz / flat : 0
    const make = (p: Point, side: number, height: number): Point => [
      p[0] + w * 0.5 * (side * z - (height * x * dy) / length),
      p[1] + (w * 0.5 * height * flat) / length,
      p[2] + w * 0.5 * (-side * x - (height * z * dy) / length),
    ]
    const p = make(a, -1, -1),
      q = make(a, 1, -1),
      r = make(a, 1, 1),
      s = make(a, -1, 1)
    const t = make(b, -1, -1),
      u = make(b, 1, -1),
      v = make(b, 1, 1),
      h = make(b, -1, 1)
    this.walls.face(p, t, h, s, -1, color, power)
    this.walls.face(q, r, v, u, -1, color, power)
    this.walls.face(s, h, v, r, -1, color, power)
    this.walls.face(q, u, t, p, -1, color, power)
  }
}

// Local x / z axes allow entire blocks, including signs and trusses, to follow the street grid.
export class Plot {
  readonly cos: number
  readonly sin: number
  constructor(
    readonly city: City,
    readonly x: number,
    readonly z: number,
    readonly angle = 0,
  ) {
    this.cos = Math.cos(angle)
    this.sin = Math.sin(angle)
  }

  p(x: number, y: number, z: number): Point {
    return [this.x + x * this.cos - z * this.sin, y, this.z + z * this.cos + x * this.sin]
  }

  offset(x: number, z: number, angle = 0) {
    const p = this.p(x, 0, z)
    return new Plot(this.city, p[0], p[2], this.angle + angle)
  }

  beam(a: Point, b: Point, width: number, color: number, gain = 1) {
    this.city.beam(this.p(...a), this.p(...b), width, color, gain)
  }

  poly(
    points: Vec2[],
    base: number,
    top: number,
    style: number,
    color = 0xffffff,
    gain = 1,
    cap = true,
    scale = 1,
  ) {
    const city = this.city,
      size = scale / (style >= 14 ? 49 : 83)
    let u = Math.abs(this.x * 0.029 + this.z * 0.047) % 1
    const v = Math.abs(this.z * 0.047 + base * size) % 1
    const high: Point[] = []
    const n = points.length
    if (!city.details && base < 1.9 && top > 0.45) {
      const outline = points.map(([x, z]): Vec2 => {
        const p = this.p(x, base, z)
        return [p[0], p[2]]
      })
      city.streets.add(outline, 'building', top)
    }
    for (let i = 0; i < n; i++) {
      const [x, z] = points[i],
        [x2, z2] = points[(i + 1) % n]
      const pa = this.p(x, base, z),
        pb = this.p(x2, base, z2)
      const pd = this.p(x, top, z)
      const len = Math.hypot(x - x2, z - z2)
      const shade = style < 0 ? 1 : 0.82 + ((pb[2] - pa[2]) * 0.31 + (pb[0] - pa[0]) * 0.1) / len
      city.walls.face(
        pa,
        pb,
        this.p(x2, top, z2),
        pd,
        style,
        color,
        gain * shade,
        len * size,
        (top - base) * size,
        u,
        v,
      )
      u += len * size
      if (cap) high.push(pd)
    }
    if (!cap) return
    const roof = style < 0 ? style : 15
    for (let i = 1; i < n - 1; i += 2) {
      const end = Math.min(i + 2, n - 1)
      city.walls.face(
        high[0],
        high[i],
        high[i + 1],
        high[end],
        roof,
        style < 0 ? color : 0xb2cffb,
        style < 0 ? gain : 1.05,
        1,
        1,
        u,
        v,
      )
    }
  }

  block(
    w: number,
    d: number,
    base: number,
    top: number,
    style = 14,
    color = 0xffffff,
    gain = 1,
    x = 0,
    z = 0,
    bevel = 0,
  ) {
    if (!this.city.details && top > 58 && w > 12 && d > 12 && style >= 0) {
      const center = this.p(x, 0, z)
      this.city.rooftops.push([center[0], center[2], Math.hypot(w, d) * 0.5, top])
    }
    const l = x - w / 2,
      r = x + w / 2,
      b = z - d / 2,
      f = z + d / 2,
      t = bevel
    const corners: Vec2[] = t
      ? [
          [l + t, f],
          [r - t, f],
          [r, f - t],
          [r, b + t],
          [r - t, b],
          [l + t, b],
          [l, b + t],
          [l, f - t],
        ]
      : [
          [l, f],
          [r, f],
          [r, b],
          [l, b],
        ]
    this.poly(corners, base, top, style, color, gain)
  }

  cylinder(r: number, base: number, top: number, style: number, color = 0xffffff, gain = 1, count = 16) {
    if (top > 58 && r > 8 && style >= 0) this.city.rooftops.push([this.x, this.z, r, top])
    const pts: Vec2[] = []
    for (let i = 0; i < count; i++) {
      const a = (i * TAU) / count
      pts.push([Math.sin(a) * r, Math.cos(a) * r])
    }
    this.poly(pts, base, top, style, color, gain)
  }

  panel(x: number, z: number, y: number, w: number, h: number, color: number, gain = 1) {
    this.city.walls.face(
      this.p(x - w / 2, y, z),
      this.p(x + w / 2, y, z),
      this.p(x + w / 2, y + h, z),
      this.p(x - w / 2, y + h, z),
      -1,
      color,
      gain,
    )
  }

  sign(x: number, z: number, y: number, w: number, h: number, id: number, power = 1) {
    const [u, v, du, dv] =
      id < 2
        ? [id, 0, 1, 2]
        : id < 6
          ? [2 + (id % 2), id < 4 ? 0 : 1, 1, 1]
          : id < 22
            ? [(id - 6) / 4, 2, 0.25, 1]
            : [(id - 22) % 4, 3 + Math.floor((id - 22) / 4) / 4, 1, 0.25]
    this.city.walls.face(
      this.p(x - w / 2, y, z),
      this.p(x + w / 2, y, z),
      this.p(x + w / 2, y + h, z),
      this.p(x - w / 2, y + h, z),
      -2,
      0xffffff,
      power,
      du * 0.25 - 0.004,
      dv * 0.25 - 0.004,
      u * 0.25 + 0.002,
      1 - (v + dv) * 0.25 + 0.002,
    )
  }

  mast(x: number, z: number, y: number, h: number, width = 1.5) {
    this.block(width, width, y, y + h, 14, 0xccdeff, 0.95, x, z)
    this.block(width + 1, width + 1, y + h - 2, y + h + 0.3, -1, RED, 1.8, x, z)
    this.city.glow(this.p(x, y + h, z), RED, 24 + width * 6, 2, this.city.range(0.15, TAU))
  }
}
