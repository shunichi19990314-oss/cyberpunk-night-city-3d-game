import type { BufferGeometry } from 'three'
import { Batch, CYAN, GOLD, PINK, RED, TAU, WHITE, type Point } from './geometry'
import type { IndoorCar, IndoorNpc } from './actors'

export type InteriorKind =
  'karaoke' | 'konbini' | 'ramen' | 'tech' | 'garage' | 'lobby' | 'arcade' | 'club' | 'shrine' | 'skydeck'

export type Door = {
  x: number
  z: number
  outX: number
  outZ: number
  nx: number
  nz: number
  kind: InteriorKind
  name: string
  english: string
  accent: string
  accentHex: number
  buildingHeight: number
  buildingX: number
  buildingZ: number
  isLandmark?: boolean
}

export type Obstacle = { x: number; z: number; hw: number; hd: number }

export type InteriorMeta = {
  kind: InteriorKind
  name: string
  english: string
  floor: string
  accent: string
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number }
  obstacles: Obstacle[]
  exit: { x: number; z: number }
  elevator?: { x: number; z: number; to: 'skydeck' | 'lobby'; label: string }
  npcs: IndoorNpc[]
  openSky: boolean
}

export type InteriorRoom = InteriorMeta & {
  origin: Point
  spawn: { x: number; z: number; yaw: number; pitch: number }
  cars: IndoorCar[]
  walls: BufferGeometry
  floorGeom: BufferGeometry
  dispose: () => void
}

export const venueInfo: Record<InteriorKind, { name: string; english: string; accent: string; hex: number }> = {
  karaoke: { name: 'カラオケ＆バー 星影', english: 'Karaoke & Bar', accent: '#ff42b3', hex: PINK },
  konbini: { name: 'ナミマート', english: 'Nami Mart 24H', accent: '#32edff', hex: CYAN },
  ramen: { name: '夜鳴ラーメン', english: 'Yomari Ramen', accent: '#ff923d', hex: 0xff6b24 },
  tech: { name: '地下技術店 クローム', english: 'Chrome Tech Lab', accent: '#b999ff', hex: 0x9b6bff },
  garage: { name: '第07整備ガレージ', english: 'Bay 07 Garage', accent: '#ffb638', hex: GOLD },
  lobby: { name: '高層ビル ロビー', english: 'Tower Lobby', accent: '#32edff', hex: CYAN },
  arcade: { name: '電脳アーケード 幻光', english: 'Genko Arcade', accent: '#53f8ae', hex: 0x2effb7 },
  club: { name: 'クラブ ミラージュ', english: 'Club Mirage', accent: '#ff42b3', hex: 0xd926ff },
  shrine: { name: '赤月五重塔 本堂', english: 'Akatsuki Sanctuary', accent: '#ff4d5a', hex: RED },
  skydeck: { name: '展望ラウンジ', english: 'Sky Lounge', accent: '#fff127', hex: 0xfff038 },
}

export const storefrontKind: InteriorKind[] = [
  'karaoke',
  'konbini',
  'ramen',
  'tech',
  'garage',
  'lobby',
  'arcade',
  'club',
]

// Dedicated landmark entrances aligned with the actual landmark footprints in landmarks.ts.
export const landmarkDoors: Door[] = [
  {
    x: -83.6,
    z: -43.3,
    outX: -84.6,
    outZ: -40.4,
    nx: -0.315,
    nz: 0.949,
    kind: 'lobby',
    name: 'ゼニス・タワー',
    english: 'Zenith Tower',
    accent: '#ff3850',
    accentHex: RED,
    buildingHeight: 508,
    buildingX: -70,
    buildingZ: -102,
    isLandmark: true,
  },
  {
    x: -402.8,
    z: 222.9,
    outX: -402.1,
    outZ: 225.9,
    nx: 0.247,
    nz: 0.969,
    kind: 'club',
    name: 'ミラージュ・クラブ',
    english: 'Mirage Club',
    accent: '#ff42b3',
    accentHex: PINK,
    buildingHeight: 229,
    buildingX: -412,
    buildingZ: 187,
    isLandmark: true,
  },
  {
    x: -654.0,
    z: 328.5,
    outX: -655.1,
    outZ: 331.4,
    nx: -0.371,
    nz: 0.929,
    kind: 'lobby',
    name: 'ホテル幻',
    english: 'Hotel Mugen',
    accent: '#ff42b3',
    accentHex: PINK,
    buildingHeight: 190,
    buildingX: -641,
    buildingZ: 296,
    isLandmark: true,
  },
  {
    x: -251,
    z: 707,
    outX: -253,
    outZ: 702,
    nx: -0.42,
    nz: -0.91,
    kind: 'shrine',
    name: '赤月五重塔',
    english: 'Akatsuki Pagoda',
    accent: '#ff4d5a',
    accentHex: RED,
    buildingHeight: 107,
    buildingX: -235,
    buildingZ: 742,
    isLandmark: true,
  },
  {
    x: 822,
    z: 376,
    outX: 825,
    outZ: 380,
    nx: 0.55,
    nz: 0.83,
    kind: 'club',
    name: 'オービット・アリーナ',
    english: 'Orbit Arena',
    accent: '#32edff',
    accentHex: CYAN,
    buildingHeight: 75,
    buildingX: 779,
    buildingZ: 311,
    isLandmark: true,
  },
]

// Shader surface kinds for interior.webp
const MARBLE = -5
const WOOD = -6
const TERRAZZO = -7
const METAL_FLOOR = -8
const PULSE = -9

class RoomBuilder {
  walls = new Batch()
  floor = new Batch()
  obstacles: Obstacle[] = []
  constructor(
    private ox = 0,
    private oy = 0,
    private oz = 0,
  ) {}

  private p(x: number, y: number, z: number): Point {
    return [this.ox + x, this.oy + y, this.oz + z]
  }

  private quad(
    batch: Batch,
    a: Point,
    b: Point,
    c: Point,
    d: Point,
    kind: number,
    tint: number,
    gain = 1,
    w = 1,
    h = 1,
    u = 0,
    v = 0,
  ) {
    batch.face(this.p(...a), this.p(...b), this.p(...c), this.p(...d), kind, tint, gain, w, h, u, v)
  }

  shell(hw: number, hd: number, h: number, floorKind: number, wallColor: number, ceilColor: number, floorGain = 1) {
    // Glossy floor in separate batch so mirror reflection pass never creates a feedback loop
    this.quad(
      this.floor,
      [-hw, 0, hd],
      [hw, 0, hd],
      [hw, 0, -hd],
      [-hw, 0, -hd],
      floorKind,
      0xffffff,
      floorGain,
      hw / 1.35,
      hd / 1.35,
    )
    // Ceiling
    this.quad(
      this.walls,
      [-hw, h, -hd],
      [hw, h, -hd],
      [hw, h, hd],
      [-hw, h, hd],
      METAL_FLOOR,
      ceilColor,
      0.75,
      hw / 1.6,
      hd / 1.6,
    )
    // 4 inward walls
    this.quad(this.walls, [-hw, 0, -hd], [hw, 0, -hd], [hw, h, -hd], [-hw, h, -hd], -1, wallColor, 0.95)
    this.quad(this.walls, [hw, 0, hd], [-hw, 0, hd], [-hw, h, hd], [hw, h, hd], -1, wallColor, 0.85)
    this.quad(this.walls, [-hw, 0, hd], [-hw, 0, -hd], [-hw, h, -hd], [-hw, h, hd], -1, wallColor, 0.9)
    this.quad(this.walls, [hw, 0, -hd], [hw, 0, hd], [hw, h, hd], [hw, h, -hd], -1, wallColor, 0.9)
  }

  // Place one of the 4 interior wall texture strips (0=ramen, 1=konbini, 2=bar, 3=tech).
  strip(a: Point, b: Point, c: Point, d: Point, stripId: number, gain = 1, u0 = 0, u1 = 1, tint = 0xffffff) {
    const v = 1 - (stripId + 1) * 0.125 + 0.0015
    this.quad(this.walls, a, b, c, d, -4, tint, gain, (u1 - u0) * 0.996, 0.122, u0 * 0.996 + 0.002, v)
  }

  // Place a poster/sign from ads.webp (reusing the same UV layout as Plot.sign).
  poster(a: Point, b: Point, c: Point, d: Point, id: number, gain = 1.2) {
    const [u, v, du, dv] =
      id < 2
        ? [id, 0, 1, 2]
        : id < 6
          ? [2 + (id % 2), id < 4 ? 0 : 1, 1, 1]
          : id < 22
            ? [(id - 6) / 4, 2, 0.25, 1]
            : [(id - 22) % 4, 3 + Math.floor((id - 22) / 4) / 4, 1, 0.25]
    this.quad(
      this.walls,
      a,
      b,
      c,
      d,
      -2,
      0xffffff,
      gain,
      du * 0.25 - 0.004,
      dv * 0.25 - 0.004,
      u * 0.25 + 0.002,
      1 - (v + dv) * 0.25 + 0.002,
    )
  }

  // Place a vending machine / kiosk decal from storefronts.webp (id 8..15).
  propDecal(a: Point, b: Point, c: Point, d: Point, id: number, gain = 1.05) {
    const u = (id % 4) / 4
    const v = 0.5 + Math.floor((id - 8) / 4) / 8
    this.quad(this.walls, a, b, c, d, -3, 0xffffff, gain, 0.245, 0.123, u + 0.0025, 1 - v - 0.125 + 0.001)
  }

  box(
    x: number,
    z: number,
    w: number,
    d: number,
    y0: number,
    y1: number,
    color: number,
    gain = 1,
    kind = -1,
    solid = false,
  ) {
    const x0 = x - w / 2,
      x1 = x + w / 2,
      z0 = z - d / 2,
      z1 = z + d / 2
    const u = kind >= -8 && kind <= -5 ? w / 2.2 : 1
    const v = kind >= -8 && kind <= -5 ? d / 2.2 : 1
    const vh = kind >= -8 && kind <= -5 ? (y1 - y0) / 2.2 : 1
    this.quad(this.walls, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], kind, color, gain * 0.92, u, vh)
    this.quad(this.walls, [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], kind, color, gain * 0.88, u, vh)
    this.quad(this.walls, [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], kind, color, gain * 0.84, v, vh)
    this.quad(this.walls, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], kind, color, gain * 0.84, v, vh)
    this.quad(this.walls, [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], kind, color, gain * 1.06, u, v)
    if (y0 > 0.05)
      this.quad(this.walls, [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], kind, color, gain * 0.72, u, v)
    if (solid) this.obstacles.push({ x, z, hw: w / 2, hd: d / 2 })
  }

  // Glowing exit doorway framed on the +Z front wall.
  exitDoor(z: number, accent: number, x = 0, w = 2.0, h = 2.45) {
    this.box(x, z - 0.08, w + 0.34, 0.16, 0, h + 0.18, 0x101c2e, 1)
    this.box(x, z - 0.12, w, 0.08, 0.02, h, 0x0b2538, 1.1)
    // Glowing neon door frame
    this.box(x - w / 2 - 0.04, z - 0.16, 0.06, 0.06, 0, h + 0.06, accent, 1.8)
    this.box(x + w / 2 + 0.04, z - 0.16, 0.06, 0.06, 0, h + 0.06, accent, 1.8)
    this.box(x, z - 0.16, w + 0.14, 0.06, h + 0.02, h + 0.08, accent, 1.8)
    // Green EXIT beacon above door
    this.box(x, z - 0.18, 0.76, 0.08, h + 0.22, h + 0.44, 0x22ff9e, 1.95)
    // Floor threshold strip
    this.box(x, z - 0.45, w, 0.65, 0.005, 0.02, 0x123346, 1)
    this.box(x, z - 0.76, w, 0.05, 0.006, 0.025, 0x22ff9e, 1.65)
  }

  // Glowing elevator door frame.
  elevatorDoor(x: number, z: number, accent: number) {
    this.box(x, z, 2.3, 0.24, 0, 2.75, 0x18253a, 1)
    this.box(x - 0.46, z + 0.1, 0.86, 0.06, 0.02, 2.52, 0x3b4d68, 1.15)
    this.box(x + 0.46, z + 0.1, 0.86, 0.06, 0.02, 2.52, 0x3b4d68, 1.15)
    this.box(x, z + 0.14, 0.04, 0.04, 0.02, 2.52, 0x0a1220, 1)
    // Frame glow
    this.box(x - 0.96, z + 0.13, 0.06, 0.06, 0, 2.6, accent, 1.9)
    this.box(x + 0.96, z + 0.13, 0.06, 0.06, 0, 2.6, accent, 1.9)
    this.box(x, z + 0.13, 1.98, 0.06, 2.54, 2.62, accent, 1.9)
    // Call button & floor indicator
    this.box(x, z + 0.14, 0.68, 0.06, 2.78, 3.0, 0xfff038, 1.95)
    this.box(x + 1.24, z + 0.14, 0.14, 0.06, 1.1, 1.34, 0xfff038, 1.8)
  }

  ceilingLights(xs: number[], zs: number[], y: number, w: number, d: number, color: number, gain = 1.9) {
    for (const x of xs)
      for (const z of zs) {
        this.box(x, z, w, d, y - 0.08, y - 0.01, color, gain)
      }
  }

  vending(x: number, z: number, facing: 'north' | 'south' | 'east' | 'west', id: number) {
    const w = facing === 'east' || facing === 'west' ? 0.78 : 1.08
    const d = facing === 'east' || facing === 'west' ? 1.08 : 0.78
    this.box(x, z, w, d, 0, 2.04, 0x203048, 1, -1, true)
    const hw = w / 2 + 0.015,
      hd = d / 2 + 0.015
    if (facing === 'south')
      this.propDecal(
        [x - 0.52, 0.03, z + hd],
        [x + 0.52, 0.03, z + hd],
        [x + 0.52, 2.0, z + hd],
        [x - 0.52, 2.0, z + hd],
        id,
      )
    else if (facing === 'north')
      this.propDecal(
        [x + 0.52, 0.03, z - hd],
        [x - 0.52, 0.03, z - hd],
        [x - 0.52, 2.0, z - hd],
        [x + 0.52, 2.0, z - hd],
        id,
      )
    else if (facing === 'east')
      this.propDecal(
        [x + hw, 0.03, z + 0.52],
        [x + hw, 0.03, z - 0.52],
        [x + hw, 2.0, z - 0.52],
        [x + hw, 2.0, z + 0.52],
        id,
      )
    else
      this.propDecal(
        [x - hw, 0.03, z - 0.52],
        [x - hw, 0.03, z + 0.52],
        [x - hw, 2.0, z + 0.52],
        [x - hw, 2.0, z - 0.52],
        id,
      )
  }

  lantern(x: number, y: number, z: number, color = 0xff5a1f) {
    this.box(x, z, 0.03, 0.03, y + 0.42, y + 1.1, 0x1a1412, 1)
    this.box(x, z, 0.36, 0.36, y + 0.04, y + 0.42, color, 1.85)
    this.box(x, z, 0.26, 0.26, y, y + 0.05, 0x1a100c, 1)
    this.box(x, z, 0.26, 0.26, y + 0.41, y + 0.46, 0x1a100c, 1)
  }

  cylinder(
    x: number,
    z: number,
    r: number,
    y0: number,
    y1: number,
    color: number,
    gain = 1,
    sides = 12,
    solid = false,
  ) {
    for (let i = 0; i < sides; i++) {
      const a0 = (i * TAU) / sides,
        a1 = ((i + 1) * TAU) / sides
      const p0: Point = [x + Math.sin(a0) * r, y0, z + Math.cos(a0) * r]
      const p1: Point = [x + Math.sin(a1) * r, y0, z + Math.cos(a1) * r]
      const t0: Point = [p0[0], y1, p0[2]]
      const t1: Point = [p1[0], y1, p1[2]]
      this.quad(this.walls, p0, p1, t1, t0, -1, color, gain * (0.85 + 0.15 * Math.cos(a0)))
      this.quad(this.walls, [x, y1, z], t0, t1, [x, y1, z], -1, color, gain * 1.05)
    }
    if (solid) this.obstacles.push({ x, z, hw: r, hd: r })
  }
}

// ---------- Reusable interior dressing ----------
function bottles(r: RoomBuilder, x: number, z: number, y: number, count: number, axis: 'x' | 'z', gain = 1.2) {
  for (let b = 0; b < count; b++) {
    const bx = axis === 'x' ? x + b * 0.24 : x
    const bz = axis === 'z' ? z + b * 0.24 : z
    const tone = [0x8a1f38, 0x1f4a63, 0xb7812a, 0x5c2a72, 0x2f6a52][b % 5]
    r.cylinder(bx, bz, 0.052, y, y + 0.22 + (b % 3) * 0.035, tone, gain, 6)
    r.cylinder(bx, bz, 0.02, y + 0.24 + (b % 3) * 0.035, y + 0.31 + (b % 3) * 0.035, 0xd8e6f2, 1.1, 5)
  }
}

function plateStack(r: RoomBuilder, x: number, z: number, y: number, count = 6) {
  for (let p = 0; p < count; p++)
    r.cylinder(x, z, 0.16 - p * 0.004, y + p * 0.028, y + 0.022 + p * 0.028, 0xe9e4d6, 1.0, 10)
}

function bowl(r: RoomBuilder, x: number, z: number, y: number, tint = 0xc42026) {
  r.cylinder(x, z, 0.17, y, y + 0.11, tint, 1.1, 10)
  r.cylinder(x, z, 0.13, y + 0.1, y + 0.115, 0xf0c37a, 1.25, 10)
  r.cylinder(x, z, 0.05, y + 0.112, y + 0.14, 0x8a5a38, 1.0, 6)
  for (const [dx, dz] of [
    [0.05, 0.02],
    [-0.04, 0.03],
    [0.0, -0.04],
  ])
    r.cylinder(x + dx, z + dz, 0.035, y + 0.115, y + 0.15, 0x2f4a35, 1.1, 6)
}

function chair(r: RoomBuilder, x: number, z: number, yaw: number, tint = 0x2a3a50) {
  const co = Math.cos(yaw),
    si = Math.sin(yaw)
  const p = (lx: number, lz: number) => [x + lx * co + lz * si, z - lx * si + lz * co]
  r.cylinder(x, z, 0.04, 0, 0.42, 0x3b4b60, 1, 6)
  const [sx, sz] = p(0, 0)
  r.box(sx, sz, 0.44, 0.44, 0.42, 0.49, tint, 1, -1, true)
  const [bx, bz] = p(0, 0.2)
  r.box(bx, bz, 0.44, 0.09, 0.49, 0.95, tint, 1.05)
  for (const ax of [-1, 1]) {
    const [lx, lz] = p(ax * 0.2, -0.05)
    for (let l = 0; l < 2; l++) r.box(lx, lz, 0.035, 0.035, 0, 0.42, 0x263548, 1, -1, false)
  }
}

function plant(r: RoomBuilder, x: number, z: number, size = 1) {
  r.cylinder(x, z, 0.24 * size, 0, 0.4 * size, 0x2e3d31, 1, 8, true)
  r.cylinder(x, z, 0.27 * size, 0.38 * size, 0.44 * size, 0x435a48, 1.1, 8)
  r.cylinder(x, z, 0.035 * size, 0.42 * size, 0.92 * size, 0x435a48, 1, 5)
  for (let l = 0; l < 5; l++) {
    const a = (l / 5) * TAU
    const lx = x + Math.cos(a) * 0.2 * size,
      lz = z + Math.sin(a) * 0.2 * size
    r.box(
      lx - 0.1 * size,
      lz - 0.1 * size,
      0.24 * size,
      0.24 * size,
      0.5 * size + l * 0.05 * size,
      0.56 * size + l * 0.05 * size,
      0x3e6b46,
      1.05,
    )
    r.box(lx - 0.02, lz - 0.02, 0.02, 0.02, 0.42 * size, 0.62 * size + l * 0.05 * size, 0x507d52, 0.95, -1, false)
  }
  r.obstacles.push({ x, z, hw: 0.26 * size, hd: 0.26 * size })
}

function pipeRun(r: RoomBuilder, x: number, z: number, y0: number, y1: number, radius = 0.09, tint = 0x66788c) {
  r.cylinder(x, z, radius, y0, y1, tint, 1.05, 8)
  for (let y = y0 + 0.3; y < y1; y += 0.6) r.cylinder(x, z, radius + 0.025, y, y + 0.05, 0x8ea4ba, 1.1, 8)
}

function cableBundle(r: RoomBuilder, x: number, z: number, y: number, count = 3) {
  for (let c = 0; c < count; c++) r.cylinder(x, z + c * 0.06, 0.014, 0.05, y, c % 2 ? 0x1d2532 : 0x33404f, 1, 5)
}

function crates(r: RoomBuilder, x: number, z: number, h = 0.7) {
  r.box(x, z, 0.62, 0.62, 0, h, 0x6b4f33, 1, -1, true)
  r.box(x, z, 0.64, 0.08, h * 0.55, h * 0.62, 0xb99a6b, 1, -1, false)
  r.box(x, z, 0.08, 0.64, h * 0.55, h * 0.62, 0xb99a6b, 1, -1, false)
  r.box(x + 0.34, z - 0.1, 0.5, 0.5, 0, h * 0.75, 0x5b452e, 1, -1, true)
}

function bin(r: RoomBuilder, x: number, z: number) {
  r.cylinder(x, z, 0.24, 0, 0.78, 0x33404f, 1, 8, true)
  r.cylinder(x, z, 0.25, 0.74, 0.8, 0x1c2632, 1.1, 8)
  r.box(x - 0.06, z - 0.06, 0.12, 0.12, 0.8, 0.84, 0xffffff, 0.65, -1, false)
}

function menuBoard(r: RoomBuilder, x: number, z: number, w: number, h: number, accent: number, paper = 0x1d1611) {
  r.box(x, z, w + 0.14, 0.12, 0.85, 0.85 + h + 0.12, 0x2d2218, 1)
  const front = z + 0.075
  r.box(x, front, w, 0.03, 0.92, 0.92 + h, paper, 1, -1, false)
  for (let line = 0; line < Math.floor(h / 0.24); line++) {
    const ly = 0.99 + line * 0.24
    r.box(x - w * 0.32, front + 0.018, w * 0.46, 0.01, ly, ly + 0.035, 0xd7c3a5, 0.8, -1, false)
    r.box(x + w * 0.34, front + 0.018, w * 0.14, 0.01, ly, ly + 0.035, accent, 1.25, -1, false)
  }
}

export function buildInterior(door: Door, kind: InteriorKind = door.kind): InteriorRoom {
  const info = venueInfo[kind]
  const isZenith = door.name === 'ゼニス・タワー'
  const hasSkydeck = kind === 'lobby' && (door.buildingHeight >= 120 || isZenith)
  const deckY = isZenith ? 516 : Math.max(door.buildingHeight + 14, 185)
  // Offset Zenith's sky lounge slightly south of the rooftop antenna masts for an unobstructed 360° panorama.
  const origin: Point =
    kind === 'skydeck'
      ? [door.buildingX + (isZenith ? 18 : 0), deckY, door.buildingZ + (isZenith ? 28 : 0)]
      : [0, 0, 0]
  const r = new RoomBuilder(origin[0], origin[1], origin[2])
  const npcs: IndoorNpc[] = []
  const cars: IndoorCar[] = []

  let hw = 6,
    hd = 6,
    h = 3.8
  let spawn = { x: 0, z: 4.5, yaw: 0, pitch: 0.04 }
  let exit = { x: 0, z: 5.5 }
  let elevator: InteriorMeta['elevator']
  let floor = '1F'
  let name = door.isLandmark && kind !== 'skydeck' ? door.name : info.name
  let english = door.isLandmark && kind !== 'skydeck' ? door.english : info.english
  let accent = door.isLandmark && kind !== 'skydeck' ? door.accent : info.accent

  if (kind === 'ramen') {
    hw = 5.4
    hd = 5.8
    h = 3.5
    r.shell(hw, hd, h, WOOD, 0x301e14, 0x261810, 0.95)
    // Kitchen back wall with authentic ramen menu & lanterns strip
    r.strip(
      [-hw + 0.05, 0.55, -hd + 0.04],
      [hw - 0.05, 0.55, -hd + 0.04],
      [hw - 0.05, 3.25, -hd + 0.04],
      [-hw + 0.05, 3.25, -hd + 0.04],
      0,
      1.15,
    )
    // Side wall wood wainscoting & ramen poster
    r.box(-hw + 0.08, 0, 0.12, hd * 2, 0, 1.1, 0x452918, 1.0, WOOD)
    r.box(hw - 0.08, 0, 0.12, hd * 2, 0, 1.1, 0x452918, 1.0, WOOD)
    r.poster(
      [-hw + 0.06, 1.25, 1.4],
      [-hw + 0.06, 1.25, -1.0],
      [-hw + 0.06, 2.95, -1.0],
      [-hw + 0.06, 2.95, 1.4],
      5,
      1.15,
    )
    r.poster(
      [hw - 0.06, 1.15, -1.35],
      [hw - 0.06, 1.15, -0.35],
      [hw - 0.06, 3.05, -0.35],
      [hw - 0.06, 3.05, -1.35],
      1,
      1.1,
    )
    // Warm amber ceiling beams & hanging lanterns
    for (const z of [-3.5, -1.2, 1.2, 3.5]) r.box(0, z, hw * 2, 0.24, h - 0.28, h, 0x24150d, 1)
    for (const x of [-3.2, -1.1, 1.1, 3.2]) r.lantern(x, 2.35, -1.9, 0xff621e)
    r.lantern(-2.8, 2.4, 2.2, 0xff421e)
    r.lantern(2.8, 2.4, 2.2, 0xff7b29)
    // L-shaped ramen counter
    r.box(-0.6, -2.5, 7.6, 0.9, 0, 0.98, 0x5c361f, 1.0, WOOD, true)
    r.box(-0.6, -2.5, 7.8, 1.08, 0.98, 1.06, 0x7c4a2a, 1.1, WOOD)
    r.box(-0.6, -2.02, 7.6, 0.05, 0.92, 0.97, 0xff7e2e, 1.4) // warm under-counter LED
    r.box(3.0, -3.9, 0.9, 2.0, 0, 0.98, 0x5c361f, 1.0, WOOD, true)
    // Red stools & glowing steaming ramen bowls along counter
    for (const x of [-3.2, -1.8, -0.4, 1.0, 2.2]) {
      r.cylinder(x, -1.35, 0.22, 0, 0.56, 0x201818, 1, 10)
      r.cylinder(x, -1.35, 0.25, 0.54, 0.62, 0xc81f28, 1.15, 10)
      // Bowl on counter
      r.cylinder(x, -2.35, 0.16, 1.06, 1.18, 0xc42026, 1.15, 8)
      r.cylinder(x, -2.35, 0.13, 1.18, 1.195, 0xffd089, 1.45, 8)
    }
    // Side booth table + stools
    r.box(-3.8, 1.8, 1.4, 2.2, 0, 0.76, 0x5c361f, 1, WOOD, true)
    r.box(-3.8, 1.8, 1.5, 2.3, 0.76, 0.82, 0x7e4c2c, 1.05, WOOD)
    r.cylinder(-3.8, 1.5, 0.15, 0.82, 0.93, 0xc42026, 1.15, 8)
    r.cylinder(-2.4, 1.8, 0.22, 0, 0.52, 0x201818, 1, 10)
    r.cylinder(-2.4, 1.8, 0.25, 0.5, 0.58, 0xc81f28, 1.15, 10)
    // Ticket vending machine by entrance
    r.vending(4.4, 3.6, 'west', 10)
    r.vending(4.4, 2.3, 'west', 9)
    // Prep shelves, crockery, condiment caddies, kitchen fan, plants & coat hooks.
    bottles(r, -4.5, -5.55, 1.6, 7, 'x', 1.15)
    plateStack(r, -3.6, -2.75, 1.13, 7)
    plateStack(r, 2.2, -3.75, 1.13, 6)
    bowl(r, -2.6, -2.36, 1.12)
    bowl(r, 2.6, -2.36, 1.12, 0x2b2f38)
    bowl(r, 4.1, -2.36, 1.12, 0xd8d2c4)
    for (const sx of [-3.0, 0.2, 3.4]) {
      r.box(sx, -2.5, 0.26, 0.18, 1.06, 1.43, 0x8f2a2e, 1.1)
      r.box(sx, -2.42, 0.18, 0.05, 1.15, 1.32, 0xe8d8b0, 0.9, -1, false)
    }
    menuBoard(r, -hw + 0.22, 2.9, 0.9, 1.5, 0xffa04a)
    r.cylinder(-3.9, -5.56, 0.6, 1.92, 1.98, 0x2b3746, 1, 10)
    for (let f = 0; f < 4; f++) r.box(-4.42 + f * 0.28, -5.56, 0.16, 0.04, 1.64, 1.92, 0x8fa3b8, 0.9, -1, false)
    plant(r, 4.85, 2.35, 0.7)
    bin(r, 4.85, 0.9)
    crates(r, -4.6, 4.7, 0.62)
    for (const sx of [-4.2, 4.2]) {
      r.box(sx, 4.4, 0.06, 0.06, 1.9, 2.7, 0x8a6a4a)
      r.box(sx, 4.4, 0.1, 0.1, 2.6, 2.7, 0xb78a5a)
    }
    chair(r, -4.45, 2.0, Math.PI / 2, 0x3a2a22)
    // Noren curtain over entrance & exit door
    r.exitDoor(hd, 0xff6b24, 0, 1.9, 2.35)
    for (let i = -2; i <= 2; i++) r.box(i * 0.42, hd - 0.35, 0.36, 0.04, 1.95, 2.48, 0x9e1820, 1.15)
    r.ceilingLights([-2, 2], [-3.8, 1.8], h, 2.2, 0.28, 0xffb36b, 1.5)
    // NPCs: Chef + 3 seated diners
    npcs.push(
      {
        x: -0.4,
        z: -3.55,
        yaw: Math.PI,
        coat: 0x3b2820,
        accent: 0xff8c2b,
        pose: 'idle',
        name: 'ケンジ',
        role: '店主',
        lines: [
          'いらっしゃい！今夜は冷えるな。特製の濃厚豚骨で温まっていきな。',
          'ネオンの雨に濡れた夜ほど、熱々のスープが体に染みるんだ。',
          '替え玉はいつでも声をかけてくれよ。',
        ],
      },
      {
        x: -3.2,
        z: -1.35,
        yaw: 0.12,
        coat: 0x263852,
        accent: 0x1beeff,
        pose: 'sit',
        name: 'サラリーマン',
        role: '常連客',
        lines: ['残業帰りの一杯は最高だな…ゼニス・タワーの夜景も見飽きたよ。'],
      },
      {
        x: 1.0,
        z: -1.35,
        yaw: -0.1,
        coat: 0x4c2440,
        accent: 0xff2b93,
        pose: 'sit',
        name: 'ユキ',
        role: '配達員',
        lines: ['ここの味噌ラーメンを食べると、次の配送まで一気に走れるの。'],
      },
      {
        x: -2.4,
        z: 1.8,
        yaw: Math.PI / 2,
        coat: 0x243f44,
        accent: 0x2effb7,
        pose: 'sit',
        name: 'レン',
        role: '旅行者',
        lines: ['ネオトーキョーの路地裏、迷うけど面白い店ばかりだね。'],
      },
    )
    spawn = { x: 0, z: 4.3, yaw: 0, pitch: 0.04 }
    exit = { x: 0, z: hd - 0.5 }
  } else if (kind === 'konbini') {
    hw = 6.6
    hd = 6.2
    h = 3.4
    r.shell(hw, hd, h, TERRAZZO, 0x7a8fa3, 0x9db4c8, 0.72)
    // Cyan/white Nami Mart top fascia band around the whole store
    r.box(0, -hd + 0.06, hw * 2, 0.08, 2.75, 2.95, CYAN, 1.45)
    r.box(-hw + 0.06, 0, 0.08, hd * 2, 2.75, 2.95, CYAN, 1.45)
    r.box(hw - 0.06, 0, 0.08, hd * 2, 2.75, 2.95, CYAN, 1.45)
    // Back wall stocked drink fridges & snack shelves
    r.strip(
      [-hw + 0.08, 0.05, -hd + 0.05],
      [hw - 0.08, 0.05, -hd + 0.05],
      [hw - 0.08, 2.68, -hd + 0.05],
      [-hw + 0.08, 2.68, -hd + 0.05],
      1,
      1.05,
    )
    // Left & right wall shelves
    r.strip(
      [-hw + 0.05, 0.05, hd - 1.2],
      [-hw + 0.05, 0.05, -hd + 0.5],
      [-hw + 0.05, 2.6, -hd + 0.5],
      [-hw + 0.05, 2.6, hd - 1.2],
      1,
      0.98,
      0,
      0.5,
    )
    r.strip(
      [hw - 0.05, 0.05, -hd + 0.5],
      [hw - 0.05, 0.05, hd - 2.6],
      [hw - 0.05, 2.6, hd - 2.6],
      [hw - 0.05, 2.6, -hd + 0.5],
      1,
      0.98,
      0.5,
      1,
    )
    // 3 walkable center gondola aisles (stocked on all 4 sides, outward CCW winding)
    for (const x of [-3.0, 0.0, 3.0]) {
      r.box(x, -1.4, 1.05, 4.4, 0, 1.62, 0x3b4d61, 1, -1, true)
      // Left face (-X outward)
      r.strip(
        [x - 0.54, 0.08, -3.58],
        [x - 0.54, 0.08, 0.78],
        [x - 0.54, 1.56, 0.78],
        [x - 0.54, 1.56, -3.58],
        1,
        1.02,
        0.5,
        1,
      )
      // Right face (+X outward)
      r.strip(
        [x + 0.54, 0.08, 0.78],
        [x + 0.54, 0.08, -3.58],
        [x + 0.54, 1.56, -3.58],
        [x + 0.54, 1.56, 0.78],
        1,
        1.02,
        0.5,
        1,
      )
      // Front endcap (+Z outward) & back endcap (-Z outward)
      r.strip(
        [x - 0.5, 0.08, 0.82],
        [x + 0.5, 0.08, 0.82],
        [x + 0.5, 1.56, 0.82],
        [x - 0.5, 1.56, 0.82],
        1,
        1.02,
        0.52,
        0.74,
      )
      r.strip(
        [x + 0.5, 0.08, -3.62],
        [x - 0.5, 0.08, -3.62],
        [x - 0.5, 1.56, -3.62],
        [x + 0.5, 1.56, -3.62],
        1,
        1.02,
        0.74,
        0.96,
      )
      r.box(x, -1.4, 1.12, 4.48, 1.62, 1.68, 0x8ef3ff, 1.35)
    }
    // Checkout counter (front-right)
    r.box(4.2, 3.2, 3.4, 0.95, 0, 1.02, 0x2a3b4f, 1, -1, true)
    r.box(4.2, 3.2, 3.5, 1.02, 1.02, 1.08, 0xc9e8f5, 1.0)
    r.box(4.2, 2.71, 3.4, 0.05, 0.94, 1.0, CYAN, 1.5)
    // Register & glowing POS screen
    r.box(3.5, 3.2, 0.52, 0.42, 1.08, 1.42, 0x162436, 1)
    r.box(3.5, 2.98, 0.44, 0.04, 1.14, 1.38, 0x45f3ff, 1.75)
    // Hot food warmer
    r.box(5.1, 3.2, 0.85, 0.55, 1.08, 1.58, 0xffaa44, 1.35)
    // Ticket kiosk & vending near entrance
    r.vending(-5.6, 4.4, 'east', 13)
    r.vending(-5.6, 3.1, 'east', 8)
    // Magazine rack, ATM, shopping baskets, chest freezer, coffee station & wet-floor sign.
    r.box(-5.7, 1.8, 0.9, 2.6, 0, 1.35, 0x2c3d52, 1, -1, true)
    for (let sh = 0; sh < 3; sh++) {
      r.box(-5.7, 1.8, 0.94, 2.7, 0.18 + sh * 0.42, 0.2 + sh * 0.42, 0x1a2635, 1, -1, false)
      for (let m = 0; m < 7; m++)
        r.box(
          -5.22,
          0.62 + m * 0.36,
          0.03,
          0.3,
          0.26 + sh * 0.42,
          0.52 + sh * 0.42,
          [0xb43b4a, 0x2a5d7c, 0xd1a531, 0x6a3f7d][(m + sh) % 4],
          1.05,
          -1,
          false,
        )
    }
    r.box(5.75, 4.1, 0.85, 1.35, 0, 1.72, 0x202c3e, 1, -1, true)
    r.box(5.72, 4.1, 0.72, 0.06, 1.05, 1.62, 0x45f3ff, 1.5)
    r.box(5.7, 4.1, 0.6, 0.04, 1.7, 1.74, 0xfff038, 1.7)
    r.box(-2.2, 5.15, 0.5, 0.34, 0, 0.28, 0x2f6d8c, 1, -1, true)
    r.box(-2.2, 5.15, 0.52, 0.36, 0.28, 0.31, 0x2effb7, 1.2)
    for (let b = 0; b < 5; b++) r.box(-2.2, 5.15, 0.4, 0.28, 0.3, 0.33, 0x6e8fa5, 0.95, -1, false)
    r.box(4.6, -4.7, 2.6, 1.0, 0, 0.85, 0x2a3c50, 1, -1, true)
    r.box(4.6, -4.7, 2.62, 1.04, 0.85, 0.92, 0xb8d7e5, 1)
    r.box(4.6, -4.18, 2.4, 0.06, 0.45, 0.76, 0xbfe8f4, 0.55)
    r.box(-5.1, 4.2, 1.9, 0.9, 0, 0.95, 0x22303f, 1, -1, true)
    for (const cx of [-5.6, -4.6]) {
      r.cylinder(cx, 4.2, 0.04, 0.95, 1.5, 0x8fa4ba)
      r.box(cx, 4.2, 0.14, 0.22, 1.28, 1.46, 0x3a4b5f, 1)
    }
    r.box(2.35, 4.6, 0.56, 0.5, 0, 0.68, 0xf3c531, 1.25, -1, true)
    r.box(2.35, 4.34, 0.4, 0.04, 0.2, 0.52, 0x1b2330, 1, -1, false)
    menuBoard(r, 4.9, -5.9, 1.1, 1.25, 0x32edff, 0x102535)
    bin(r, -4.6, 5.65)
    chair(r, -3.5, 5.2, 0, 0x2a3a50)
    // Bright ceiling LED panels
    r.ceilingLights([-3.8, 0, 3.8], [-3.4, 0, 3.4], h, 2.2, 0.55, 0xe8fbff, 1.7)
    r.exitDoor(hd, CYAN, -0.5, 2.3, 2.45)
    npcs.push(
      {
        x: 3.8,
        z: 4.35,
        yaw: 0,
        coat: 0x1b5c73,
        accent: 0x2bf0ff,
        pose: 'idle',
        name: 'ミサキ',
        role: '店員',
        lines: [
          'いらっしゃいませ！ナミマートは24時間営業です。',
          '新作のエナジードリンク「ライジン」、奥の冷蔵庫にございます。',
        ],
      },
      {
        x: -1.55,
        z: -1.8,
        yaw: -Math.PI / 2,
        coat: 0x3a2b4c,
        accent: 0xff3b9a,
        pose: 'idle',
        name: 'アオイ',
        role: '買い物客',
        lines: ['夜食のおにぎり、どれにしようかな…'],
      },
      {
        x: 1.55,
        z: -3.2,
        yaw: Math.PI / 2,
        coat: 0x2c3648,
        accent: 0xfff038,
        pose: 'idle',
        name: 'タクミ',
        role: '買い物客',
        lines: ['外の雨、まだ止みそうにないな。傘でも買っておくか。'],
      },
    )
    spawn = { x: -0.5, z: 4.6, yaw: 0, pitch: 0.02 }
    exit = { x: -0.5, z: hd - 0.5 }
  } else if (kind === 'karaoke') {
    hw = 6.2
    hd = 6.6
    h = 3.8
    r.shell(hw, hd, h, WOOD, 0x1d132b, 0x120d1d, 0.72)
    // Backlit liquor bottle bar wall
    r.strip(
      [-hw + 0.08, 0.6, -hd + 0.05],
      [hw - 0.08, 0.6, -hd + 0.05],
      [hw - 0.08, 3.2, -hd + 0.05],
      [-hw + 0.08, 3.2, -hd + 0.05],
      2,
      1.25,
    )
    // Neon wall strips & posters
    r.box(0, -hd + 0.07, hw * 2, 0.06, 3.25, 3.34, PINK, 1.85)
    r.box(-hw + 0.06, 0, 0.06, hd * 2, 3.15, 3.22, CYAN, 1.55)
    r.box(hw - 0.06, 0, 0.06, hd * 2, 3.15, 3.22, PINK, 1.55)
    r.poster(
      [-hw + 0.06, 0.95, 1.45],
      [-hw + 0.06, 0.95, 0.35],
      [-hw + 0.06, 3.05, 0.35],
      [-hw + 0.06, 3.05, 1.45],
      0,
      1.25,
    )
    r.poster([hw - 0.06, 1.1, -1.6], [hw - 0.06, 1.1, 1.0], [hw - 0.06, 2.95, 1.0], [hw - 0.06, 2.95, -1.6], 4, 1.2)
    // Sleek neon bar counter
    r.box(0, -3.5, 7.6, 0.95, 0, 1.04, 0x1a1428, 1, -1, true)
    r.box(0, -3.5, 7.8, 1.12, 1.04, 1.12, 0x3b2c52, 1.1)
    r.box(0, -2.99, 7.6, 0.05, 0.14, 0.22, PINK, 1.85)
    r.box(0, -2.99, 7.6, 0.05, 0.96, 1.03, CYAN, 1.75)
    // Bar stools & glowing cocktails
    for (const x of [-2.8, -1.4, 0, 1.4, 2.8]) {
      r.cylinder(x, -2.25, 0.21, 0, 0.68, 0x222638, 1, 10)
      r.cylinder(x, -2.25, 0.24, 0.66, 0.74, 0x5c225a, 1.2, 10)
      r.cylinder(x + 0.12, -3.38, 0.07, 1.12, 1.28, x < 0 ? PINK : CYAN, 1.9, 6)
    }
    // Karaoke lounge booths on left and right
    for (const s of [-1, 1]) {
      const bx = s * 4.1
      r.box(bx, 1.6, 1.6, 2.8, 0, 0.52, 0x38193e, 1, -1, true)
      r.box(bx + s * 0.62, 1.6, 0.32, 2.8, 0.52, 1.12, 0x4b1f54, 1.05)
      r.box(bx - s * 1.15, 1.6, 0.85, 1.5, 0, 0.62, 0x161c2e, 1, -1, true)
      r.box(bx - s * 1.15, 1.6, 0.9, 1.56, 0.62, 0.67, s < 0 ? CYAN : PINK, 1.35)
    }
    // Small mini stage with glowing mic stand
    r.box(0, 0.6, 2.8, 2.0, 0, 0.18, 0x241538, 1)
    r.box(0, 1.6, 2.8, 0.06, 0.16, 0.21, PINK, 1.8)
    r.box(0, 0.6, 0.05, 0.05, 0.18, 1.55, 0x9cb2cc, 1.2)
    r.box(0, 0.6, 0.12, 0.12, 1.54, 1.64, CYAN, 1.8)
    r.ceilingLights([-3.2, 0, 3.2], [-3.2, 0.6, 3.8], h, 1.8, 0.18, PINK, 1.65)
    // Cabaret dressing: mics, speakers, cocktail glassware, monitor, mirror ball & lounge chairs.
    for (const sx of [-2.9, 2.9]) {
      r.box(sx, -0.4, 0.42, 0.42, 0, 0.92, 0x1b2231, 1, -1, true)
      r.cylinder(sx, -0.4, 0.025, 0.92, 1.12, 0x8fa4ba)
      r.cylinder(sx, -0.4, 0.05, 1.1, 1.16, 0xcfdae6, 1.2, 6)
    }
    for (const x of [-2.8, -1.4, 0, 1.4, 2.8])
      for (let g = 0; g < 3; g++)
        r.cylinder(x - 0.12 + g * 0.12, -4.34, 0.045, 1.12, 1.24, [0xff2b93, 0x1beeff, 0xffb638][g], 1.3, 6)
    bottles(r, -2.4, -5.9, 1.62, 9, 'x', 1.25)
    r.box(0, -5.5, 1.7, 0.12, 2.5, 3.55, 0x0a1424, 1)
    r.box(0, -5.42, 1.55, 0.04, 2.58, 3.47, 0x9b6bff, 1.45)
    r.cylinder(0, 1.4, 0.32, 3.2, 3.5, 0x8f9fb2, 1.2, 12)
    chair(r, -3.4, 2.6, Math.PI, 0x3b2a44)
    plant(r, 5.35, 5.0, 0.65)
    bin(r, -5.2, 5.4)

    r.ceilingLights([-1.6, 1.6], [-1.4, 2.4], h, 1.8, 0.14, CYAN, 1.55)
    r.exitDoor(hd, PINK)
    npcs.push(
      {
        x: 0.4,
        z: -4.65,
        yaw: Math.PI,
        coat: 0x1d1c2e,
        accent: 0xff2b93,
        pose: 'idle',
        name: 'レイナ',
        role: 'バーテンダー',
        lines: [
          'ようこそ「星影」へ。今夜のおすすめはネオン・ブルーのシンセカクテルよ。',
          '歌いたい曲があれば、中央のマイクを自由に使ってね。',
        ],
      },
      {
        x: -1.4,
        z: -2.25,
        yaw: 0.15,
        coat: 0x2a3b57,
        accent: 0x1beeff,
        pose: 'sit',
        name: 'カズヤ',
        role: '客',
        lines: ['この店のボトル棚、何度見ても綺麗だよな。'],
      },
      {
        x: 1.4,
        z: -2.25,
        yaw: -0.2,
        coat: 0x542848,
        accent: 0xffa629,
        pose: 'sit',
        name: 'ハルカ',
        role: '客',
        lines: ['次は90年代のシティポップでも歌おうかな！'],
      },
      {
        x: -0.5,
        z: 0.6,
        yaw: Math.PI * 0.9,
        coat: 0x282144,
        accent: 0xa266ff,
        pose: 'dance',
        name: 'ソラ',
        role: 'シンガー',
        lines: ['♪ ネオンの海を越えて〜！ 聴いてくれてありがとう！'],
      },
    )
    spawn = { x: 0, z: 4.9, yaw: 0, pitch: 0.04 }
    exit = { x: 0, z: hd - 0.5 }
  } else if (kind === 'tech') {
    hw = 6.0
    hd = 6.4
    h = 3.9
    r.shell(hw, hd, h, METAL_FLOOR, 0x121c2c, 0x101826, 0.85)
    // High-tech server & monitor walls
    r.strip(
      [-hw + 0.06, 0.25, -hd + 0.05],
      [hw - 0.06, 0.25, -hd + 0.05],
      [hw - 0.06, 3.25, -hd + 0.05],
      [-hw + 0.06, 3.25, -hd + 0.05],
      3,
      1.25,
    )
    r.strip(
      [-hw + 0.05, 0.25, hd - 1.4],
      [-hw + 0.05, 0.25, -hd + 0.4],
      [-hw + 0.05, 3.2, -hd + 0.4],
      [-hw + 0.05, 3.2, hd - 1.4],
      3,
      1.15,
    )
    r.strip(
      [hw - 0.05, 0.25, -hd + 0.4],
      [hw - 0.05, 0.25, hd - 1.4],
      [hw - 0.05, 3.2, hd - 1.4],
      [hw - 0.05, 3.2, -hd + 0.4],
      3,
      1.15,
    )
    // Central holographic workbench
    r.box(0, -1.2, 3.2, 1.6, 0, 0.92, 0x1a283d, 1, -1, true)
    r.box(0, -1.2, 3.3, 1.7, 0.92, 0.98, 0x2a4566, 1.1)
    r.box(0, -1.2, 3.34, 1.74, 0.86, 0.92, CYAN, 1.75)
    // Floating holographic wireframe rings above workbench
    r.box(0, -1.2, 1.4, 0.8, 1.35, 1.4, CYAN, 1.9, PULSE)
    r.box(0, -1.2, 0.9, 0.5, 1.62, 1.67, 0xb266ff, 1.9, PULSE)
    r.box(0, -1.2, 0.35, 0.35, 1.85, 2.05, 0x45f3ff, 2.0, PULSE)
    // Display pedestals with glowing cyberware cores
    for (const [x, z, col] of [
      [-3.5, 1.6, CYAN],
      [3.5, 1.6, 0xb266ff],
      [-3.5, -3.2, 0x2effb7],
      [3.5, -3.2, PINK],
    ] as const) {
      r.box(x, z, 1.0, 1.0, 0, 1.05, 0x1a2638, 1, -1, true)
      r.box(x, z, 1.06, 1.06, 1.02, 1.07, col, 1.7)
      r.box(x, z, 0.38, 0.38, 1.28, 1.66, col, 1.85, PULSE)
    }
    // Overhead violet & cyan light bars
    r.ceilingLights([-2.8, 2.8], [-3.5, 0, 3.5], h, 0.22, 2.8, 0x9b6bff, 1.75)
    r.ceilingLights([0], [-3.2, 1.2], h, 3.4, 0.2, CYAN, 1.75)
    // Server rack, cable runs, tool wall, spare cyberware & sealed parts crates.
    r.box(-5.5, -2.4, 1.2, 2.4, 0, 1.9, 0x1a2838, 1, -1, true)
    for (let s2 = 0; s2 < 3; s2++) {
      r.box(-5.48, -3.2 + s2 * 0.8, 0.04, 0.72, 0.24, 1.7, 0x0c1622, 1, -1, false)
      for (let l = 0; l < 4; l++)
        r.box(
          -5.46,
          -3.2 + s2 * 0.8,
          0.02,
          0.56,
          0.4 + l * 0.3,
          0.44 + l * 0.3,
          l % 2 ? 0x2effb7 : 0x1beeff,
          1.4,
          -1,
          false,
        )
    }
    for (const sx of [-4.2, -1.2, 1.8]) cableBundle(r, sx, -5.9, 3.0, 3)
    r.box(4.9, 2.0, 0.28, 1.6, 1.0, 2.6, 0x2b3a4c, 1)
    for (let t = 0; t < 5; t++) {
      r.cylinder(4.82, 1.3 + t * 0.3, 0.035, 1.12, 2.36, 0x8fa4ba, 1.05, 6)
      r.box(4.76, 1.3 + t * 0.3, 0.08, 0.1, 2.3, 2.42, 0xcfdae6, 1, -1, false)
    }
    for (const [px, pz, pc] of [
      [-4.4, 3.1, 0x1beeff],
      [4.4, 3.1, 0x9b6bff],
    ] as const) {
      r.box(px, pz, 0.55, 0.55, 0, 0.9, 0x243348, 1, -1, true)
      r.box(px, pz, 0.16, 0.16, 0.65, 0.86, pc, 1.5)
      r.box(px, pz, 0.5, 0.03, 0.9, 0.93, pc, 1.25)
    }
    menuBoard(r, -5.7, 1.4, 0.95, 1.35, 0x9b6bff, 0x0d1a26)
    bin(r, 5.2, 5.2)
    crates(r, -5.2, 5.2, 0.6)
    r.exitDoor(hd, 0x9b6bff)
    npcs.push(
      {
        x: 0,
        z: -2.85,
        yaw: Math.PI,
        coat: 0x1c2b42,
        accent: 0x1beeff,
        pose: 'idle',
        name: 'ドク・クローム',
        role: '義体技師',
        lines: [
          '光学バイザーの調整か？それとも最新型ニューラル・リンクに興味があるのか？',
          '外で走ってる車の電装系も、半分は俺の工房を通ってるぜ。',
        ],
      },
      {
        x: -2.6,
        z: 1.6,
        yaw: Math.PI / 2,
        coat: 0x3b244a,
        accent: 0xb266ff,
        pose: 'idle',
        name: 'ノア',
        role: 'ネットランナー',
        lines: ['この暗号化チップ、北部の通信塔と同じ規格だ…すごいな。'],
      },
    )
    spawn = { x: 0, z: 4.8, yaw: 0, pitch: 0.04 }
    exit = { x: 0, z: hd - 0.5 }
  } else if (kind === 'garage') {
    hw = 7.2
    hd = 7.4
    h = 4.6
    r.shell(hw, hd, h, METAL_FLOOR, 0x1e2530, 0x161c26, 0.92)
    // Back shutter door & side diagnostic walls
    r.propDecal(
      [-3.2, 0, -hd + 0.05],
      [3.2, 0, -hd + 0.05],
      [3.2, 3.8, -hd + 0.05],
      [-3.2, 3.8, -hd + 0.05],
      14,
      1.05,
    )
    r.strip(
      [-hw + 0.05, 0.4, 3.2],
      [-hw + 0.05, 0.4, -4.5],
      [-hw + 0.05, 3.1, -4.5],
      [-hw + 0.05, 3.1, 3.2],
      3,
      0.95,
      0,
      1,
      0xffd2a1,
    )
    r.propDecal(
      [hw - 0.05, 0, -4.2],
      [hw - 0.05, 0, -1.2],
      [hw - 0.05, 3.2, -1.2],
      [hw - 0.05, 3.2, -4.2],
      15,
      0.95,
    )
    r.propDecal([hw - 0.05, 0, -0.5], [hw - 0.05, 0, 2.5], [hw - 0.05, 3.2, 2.5], [hw - 0.05, 3.2, -0.5], 12, 0.85)
    // Hazard-bordered hydraulic lift pad in the center
    r.box(0, -1.0, 3.4, 5.6, 0, 0.14, 0x2a3340, 1)
    for (const s of [-1, 1]) {
      r.box(s * 1.72, -1.0, 0.12, 5.6, 0.02, 0.16, GOLD, 1.75)
      r.box(0, -1.0 + s * 2.82, 3.56, 0.12, 0.02, 0.16, GOLD, 1.75)
    }
    // Lift collision box (matches the parked coupe)
    r.obstacles.push({ x: 0, z: -1.0, hw: 1.35, hd: 2.45 })
    // Parked sleek 3D Cyber Coupe right on the lift!
    cars.push({ x: 0, y: 0.14, z: -1.0, yaw: 0.28, body: 0xd4a11e, accent: 0x1beeff, kind: 'coupe' })
    // Tool workbench & red cabinets along right wall
    r.box(5.6, -2.0, 1.3, 4.6, 0, 1.0, 0x7a2122, 1, -1, true)
    r.box(5.6, -2.0, 1.38, 4.68, 1.0, 1.06, 0x9fb0c4, 1)
    // Stacked tires on left side
    for (const [tx, tz] of [
      [-5.4, -4.4],
      [-5.4, -3.1],
      [-4.2, -4.6],
    ] as const) {
      r.cylinder(tx, tz, 0.44, 0, 0.9, 0x171c26, 1, 10, true)
    }
    // Vending machine & warm industrial overhead strip lights
    r.vending(-5.9, 4.6, 'east', 11)
    r.ceilingLights([-3.2, 0, 3.2], [-3.8, -0.5, 3.0], h, 0.35, 2.8, 0xffb357, 1.75)
    r.box(0, -hd + 0.08, 6.8, 0.1, 3.9, 4.05, GOLD, 1.85)
    // Tool cabinets, oil drums, jack stands, hose reel, tyre stack & caged work lamps.
    for (const px of [-2.0, 2.0]) {
      r.box(px, -3.75, 0.55, 0.4, 0, 0.95, 0x3d4b5e, 1, -1, true)
      r.box(px, -3.75, 0.5, 0.1, 0.9, 0.96, 0x9fb0c4, 1.1)
    }
    for (const [px, pz, pc] of [
      [-4.6, 3.8, 0xb8472a],
      [-4.6, 2.9, 0x2f5a72],
      [4.6, 3.9, 0x6f6324],
    ] as const) {
      r.cylinder(px, pz, 0.4, 0, 1.1, pc, 1.1, 10, true)
      r.cylinder(px, pz, 0.41, 0.34, 0.4, 0x8fa4ba, 0.9, 10)
      r.cylinder(px, pz, 0.41, 0.86, 0.92, 0x8fa4ba, 0.9, 10)
    }
    r.box(5.5, 3.6, 1.2, 0.6, 1.06, 1.12, 0x9fb0c4, 1)
    for (let t = 0; t < 6; t++) {
      r.cylinder(5.5, 2.9 + t * 0.14, 0.05, 1.12, 1.2, 0x38495c, 1, 6)
      r.cylinder(5.5, 2.9 + t * 0.14, 0.02, 1.2, 1.42, 0x7f93a8, 1, 5)
    }
    for (const sx of [-3.0, 0, 3.0]) {
      r.box(sx, 0, 0.05, 0.05, 3.4, 4.25, 0x1c2532)
      r.cylinder(sx, 0, 0.3, 4.2, 4.32, 0x9aa9ba, 1, 8)
    }
    r.box(-5.9, -1.0, 0.7, 1.6, 0, 0.9, 0x2a3a4e, 1, -1, true)
    pipeRun(r, 6.8, 5.9, 0, 4.2, 0.08, 0x54677c)
    bin(r, -2.8, 5.9)
    crates(r, 3.2, 5.6, 0.8)
    r.exitDoor(hd, GOLD, 0, 2.4, 2.6)
    npcs.push(
      {
        x: 2.5,
        z: -0.6,
        yaw: Math.PI * 0.6,
        coat: 0x4f3a20,
        accent: 0xffa629,
        pose: 'idle',
        name: 'ゴロウ',
        role: '整備士',
        lines: [
          'このカスタムクーペ、今夜ちょうどツインターボのチューニングが終わったところだ。',
          '高架道路を飛ばすなら、足回りのメンテは欠かすなよ。',
        ],
      },
      {
        x: -2.4,
        z: 1.8,
        yaw: -0.45,
        coat: 0x24344d,
        accent: 0x1beeff,
        pose: 'idle',
        name: 'カイ',
        role: 'ドライバー',
        lines: ['ベイフロントまで一走りしてくるつもりさ。いい音だろ？'],
      },
    )
    spawn = { x: 0, z: 5.5, yaw: 0, pitch: 0.02 }
    exit = { x: 0, z: hd - 0.5 }
  } else if (kind === 'arcade') {
    hw = 6.2
    hd = 6.8
    h = 3.6
    r.shell(hw, hd, h, MARBLE, 0x121528, 0x0d1020, 0.68)
    // Neon grid trim
    r.box(0, -hd + 0.06, hw * 2, 0.06, 3.05, 3.14, 0x2effb7, 1.75)
    r.box(-hw + 0.06, 0, 0.06, hd * 2, 2.95, 3.02, PINK, 1.65)
    r.box(hw - 0.06, 0, 0.06, hd * 2, 2.95, 3.02, CYAN, 1.65)
    // Giant retro-cyber posters on back wall
    r.poster(
      [-4.8, 0.7, -hd + 0.06],
      [-1.8, 0.7, -hd + 0.06],
      [-1.8, 2.9, -hd + 0.06],
      [-4.8, 2.9, -hd + 0.06],
      2,
      1.25,
    )
    r.poster(
      [-1.5, 0.7, -hd + 0.06],
      [1.5, 0.7, -hd + 0.06],
      [1.5, 2.9, -hd + 0.06],
      [-1.5, 2.9, -hd + 0.06],
      3,
      1.25,
    )
    r.poster(
      [1.8, 0.7, -hd + 0.06],
      [4.8, 0.7, -hd + 0.06],
      [4.8, 2.9, -hd + 0.06],
      [1.8, 2.9, -hd + 0.06],
      4,
      1.25,
    )
    // Rows of glowing arcade cabinets along left & right walls
    const cabColors = [CYAN, PINK, 0x2effb7, 0xfff038, 0xa266ff]
    for (const s of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        const z = -4.2 + i * 2.1
        const x = s * 4.85
        const col = cabColors[(i + (s > 0 ? 2 : 0)) % cabColors.length]
        r.box(x, z, 1.1, 1.25, 0, 2.15, 0x1b2238, 1, -1, true)
        r.box(x - s * 0.56, z, 0.06, 1.0, 1.05, 1.72, col, 1.85, PULSE) // glowing CRT screen
        r.box(x - s * 0.56, z, 0.08, 1.15, 1.88, 2.1, col, 1.9) // marquee
        r.box(x - s * 0.62, z, 0.28, 1.12, 0.88, 0.96, 0x2d3a56, 1) // control deck
      }
    }
    // Center island double-sided cabinet row with glowing endcap marquee
    for (let i = 0; i < 2; i++) {
      const z = -1.8 + i * 2.2
      r.box(0, z, 1.6, 1.35, 0, 2.0, 0x1d2640, 1, -1, true)
      r.box(-0.82, z, 0.06, 1.05, 1.0, 1.65, PINK, 1.85, PULSE)
      r.box(0.82, z, 0.06, 1.05, 1.0, 1.65, CYAN, 1.85, PULSE)
      r.box(0, z, 1.66, 1.4, 1.94, 2.02, 0x2effb7, 1.55)
      if (i === 1)
        r.poster(
          [-0.68, 0.25, z + 0.69],
          [0.68, 0.25, z + 0.69],
          [0.68, 1.85, z + 0.69],
          [-0.68, 1.85, z + 0.69],
          2,
          1.15,
        )
    }
    r.vending(-4.8, 4.8, 'east', 8)
    r.vending(4.8, 4.8, 'west', 11)
    r.ceilingLights([-3, 0, 3], [-4, 0, 4], h, 1.6, 0.18, 0x2effb7, 1.55)
    // Cabinet stools, crane machine, change kiosk, prize shelf, framed art & plants.
    for (const [px, pz] of [
      [-3.7, -2.2],
      [-3.7, 0.2],
      [-3.7, 2.6],
      [3.7, -2.2],
      [3.7, 0.2],
      [3.7, 2.6],
    ]) {
      r.cylinder(px, pz, 0.22, 0, 0.55, 0x243248, 1, 8, true)
      r.cylinder(px, pz, 0.24, 0.52, 0.6, 0x8f2a4a, 1.1, 8)
    }
    r.box(-5.4, 5.2, 1.25, 1.0, 0, 2.05, 0x2a3550, 1, -1, true)
    r.box(-5.36, 5.2, 0.95, 0.06, 0.8, 1.7, 0xbff7ff, 0.7)
    for (let p = 0; p < 4; p++)
      r.box(
        -5.5 + p * 0.28,
        5.2,
        0.2,
        0.2,
        0.6 + p * 0.06,
        0.78 + p * 0.06,
        [0xffd23b, 0xff5bd0, 0x67f7ff, 0x9dff6b][p],
        1.2,
        -1,
        false,
      )
    r.box(5.4, 5.2, 0.8, 0.8, 0, 1.35, 0x1e2a40, 1, -1, true)
    r.box(5.4, 5.2, 0.6, 0.05, 0.9, 1.2, 0x2effb7, 1.55)
    for (let t2 = 0; t2 < 4; t2++) r.box(2.6 + t2 * 0.6, -5.35, 0.5, 0.05, 1.5, 2.4, 0x101a28, 1, -1, false)
    chair(r, 0.2, -3.4, Math.PI, 0x2a3550)
    bin(r, 4.9, 5.6)
    plant(r, -4.9, -5.4, 0.6)
    r.exitDoor(hd, 0x2effb7)
    npcs.push(
      {
        x: -3.7,
        z: -2.1,
        yaw: Math.PI / 2,
        coat: 0x2a2448,
        accent: 0xff2b93,
        pose: 'idle',
        name: 'リク',
        role: 'ゲーマー',
        lines: ['あと少しでハイスコア更新なんだ！邪魔しないでくれよ！'],
      },
      {
        x: 3.7,
        z: 0.0,
        yaw: -Math.PI / 2,
        coat: 0x1e3d47,
        accent: 0x2effb7,
        pose: 'idle',
        name: 'メイ',
        role: 'ゲーマー',
        lines: ['このレトロなサイバー格闘ゲーム、ネオン横丁で一番熱いんだよ。'],
      },
      {
        x: 1.5,
        z: -1.8,
        yaw: Math.PI / 2,
        coat: 0x3f2e24,
        accent: 0xfff038,
        pose: 'idle',
        name: 'シン',
        role: '常連',
        lines: ['一晩中遊んでると、外の時間を忘れちゃうな。'],
      },
    )
    spawn = { x: 0, z: 5.2, yaw: 0, pitch: 0.03 }
    exit = { x: 0, z: hd - 0.5 }
  } else if (kind === 'club') {
    hw = 9.2
    hd = 10.2
    h = 5.6
    r.shell(hw, hd, h, MARBLE, 0x120a22, 0x0c0718, 0.65)
    // Giant DJ backdrop triptych preserving 1:2 portrait & 1:1 square proportions
    r.poster(
      [-1.25, 0.8, -hd + 0.08],
      [1.25, 0.8, -hd + 0.08],
      [1.25, 5.3, -hd + 0.08],
      [-1.25, 5.3, -hd + 0.08],
      0,
      1.38,
    )
    r.poster(
      [-4.1, 1.7, -hd + 0.08],
      [-1.6, 1.7, -hd + 0.08],
      [-1.6, 4.2, -hd + 0.08],
      [-4.1, 4.2, -hd + 0.08],
      4,
      1.25,
    )
    r.poster(
      [1.6, 1.7, -hd + 0.08],
      [4.1, 1.7, -hd + 0.08],
      [4.1, 4.2, -hd + 0.08],
      [1.6, 4.2, -hd + 0.08],
      3,
      1.25,
    )
    // Side neon wall ribs & laser beams
    for (let i = -3; i <= 3; i++) {
      const z = i * 2.5
      r.box(-hw + 0.08, z, 0.14, 0.16, 0, h, i % 2 === 0 ? PINK : CYAN, 1.85)
      r.box(hw - 0.08, z, 0.14, 0.16, 0, h, i % 2 === 0 ? CYAN : 0xa266ff, 1.85)
    }
    // Pulsing neon grid dance floor (6x6 tiles)
    const dfColors = [PINK, CYAN, 0xa266ff, 0xff2b6a, 0x26b6ff]
    for (let ix = -2; ix <= 2; ix++)
      for (let iz = -2; iz <= 2; iz++) {
        const col = dfColors[Math.abs(ix * 3 + iz * 5) % dfColors.length]
        const tx = ix * 1.45,
          tz = iz * 1.45 - 0.4
        r.floor.face(
          [tx - 0.66, 0.02, tz + 0.66],
          [tx + 0.66, 0.02, tz + 0.66],
          [tx + 0.66, 0.02, tz - 0.66],
          [tx - 0.66, 0.02, tz - 0.66],
          PULSE,
          col,
          0.95,
          1,
          1,
          ix * 0.7,
          iz * 0.9,
        )
      }
    // Raised DJ stage & booth at back
    r.box(0, -7.4, 8.2, 3.6, 0, 0.62, 0x1b1230, 1, -1, true)
    r.box(0, -5.58, 8.2, 0.08, 0.56, 0.64, PINK, 1.95)
    r.box(0, -6.5, 3.8, 0.9, 0.62, 1.68, 0x13192c, 1)
    r.box(0, -6.02, 3.8, 0.08, 0.72, 1.6, CYAN, 1.65, PULSE)
    // Giant speaker stacks
    for (const s of [-1, 1]) {
      r.box(s * 5.2, -7.6, 1.8, 1.5, 0, 3.4, 0x141726, 1, -1, true)
      r.box(s * 5.2, -6.82, 1.4, 0.08, 0.5, 1.4, 0xa266ff, 1.35, PULSE)
      r.box(s * 5.2, -6.82, 1.4, 0.08, 1.8, 2.7, PINK, 1.35, PULSE)
    }
    // Side bar along right wall
    r.strip([hw - 0.06, 0.6, -3.5], [hw - 0.06, 0.6, 4.5], [hw - 0.06, 3.2, 4.5], [hw - 0.06, 3.2, -3.5], 2, 1.25)
    r.box(6.8, 0.5, 0.95, 7.2, 0, 1.05, 0x1a142d, 1, -1, true)
    r.box(6.3, 0.5, 0.06, 7.2, 0.96, 1.04, 0xa266ff, 1.85)
    // VIP booths along left wall
    for (const z of [-2.4, 2.2]) {
      r.box(-7.2, z, 1.8, 2.8, 0, 0.54, 0x35143f, 1, -1, true)
      r.box(-5.6, z, 0.95, 1.6, 0, 0.62, 0x161c2e, 1, -1, true)
      r.box(-5.6, z, 1.0, 1.66, 0.62, 0.67, CYAN, 1.5)
    }
    // Overhead diagonal neon truss lights
    r.ceilingLights([-4.5, 0, 4.5], [-4.5, -0.5, 3.5, 7.2], h, 3.4, 0.2, PINK, 1.8)
    r.ceilingLights([-2.2, 2.2], [-2.5, 1.5], h, 0.2, 4.2, CYAN, 1.8)
    // Mirror ball, champagne service, velvet ropes, lounge sofas & cable runs.
    r.cylinder(0, -1.0, 0.5, h - 0.95, h - 0.65, 0xbfe9ff, 1.4, 14)
    r.cylinder(0, -1.0, 0.06, h - 1.25, h - 0.95, 0x8fa4ba, 1.2, 6)
    for (const [px, pz] of [
      [7.4, 2.2],
      [7.4, -1.8],
    ]) {
      r.box(px, pz, 0.9, 0.6, 0, 1.0, 0x2a2036, 1, -1, true)
      r.box(px, pz, 0.9, 0.6, 1.0, 1.05, 0xd9c07a, 1.1)
      r.cylinder(px, pz, 0.13, 1.05, 1.28, 0xd8e6f2, 1.3, 8)
      bottles(r, px, pz, 1.05, 3, 'z', 1.2)
    }
    for (const s2 of [-1, 1]) {
      r.box(s2 * 3.2, 8.9, 3.4, 1.4, 0, 0.5, 0x3a1244, 1, -1, true)
      r.box(s2 * 3.2, 8.2, 3.2, 0.16, 0.5, 0.9, 0x4b1f54, 1.05)
      for (let p = 0; p < 4; p++) {
        r.cylinder(s2 * 2.2, 6.6 + p * 0.5, 0.08, 0.14, 0.92, 0xc9a34a, 1.2, 6)
        r.cylinder(s2 * 2.2, 6.6 + p * 0.5, 0.3, 0.92, 0.98, 0x8e2638, 1.1, 8)
      }
    }
    for (let t3 = 0; t3 < 4; t3++) pipeRun(r, -8.9, -3.0 + t3 * 1.8, 0, h - 0.4, 0.05, t3 % 2 ? 0x3c2b4d : 0x2b3a4c)
    bin(r, 5.2, 8.6)
    r.exitDoor(hd, PINK, 0, 2.6, 2.6)
    // DJ + bartender + 6 dancers
    npcs.push(
      {
        x: 0,
        y: 0.62,
        z: -7.5,
        yaw: Math.PI,
        coat: 0x2a143a,
        accent: 0xff1e8e,
        pose: 'dance',
        name: 'DJ ミラージュ',
        role: 'レジデントDJ',
        lines: ['ネオトーキョー！まだまだ夜はこれからだぜ！', 'ビートに身を任せて、フロアを楽しんでいって！'],
      },
      {
        x: 7.9,
        z: 0.5,
        yaw: Math.PI / 2,
        coat: 0x1d1c2e,
        accent: 0xa266ff,
        pose: 'idle',
        name: 'ジン',
        role: 'バーテンダー',
        lines: ['喉が渇いたかい？冷えたサイバー・トニックをどうぞ。'],
      },
      {
        x: -1.6,
        z: -1.8,
        yaw: 0.3,
        coat: 0x3b224a,
        accent: 0x1beeff,
        pose: 'dance',
        name: 'ダンサー',
        role: 'クラブ客',
        lines: ['このベース音、最高すぎる！'],
      },
      {
        x: 1.5,
        z: -1.2,
        yaw: -0.4,
        coat: 0x1f3652,
        accent: 0xff2b93,
        pose: 'dance',
        name: 'ダンサー',
        role: 'クラブ客',
        lines: ['ミラージュのライブは毎晩満員だよ！'],
      },
      {
        x: -0.4,
        z: 0.6,
        yaw: 0.1,
        coat: 0x4d2638,
        accent: 0xfff038,
        pose: 'dance',
        name: 'ダンサー',
        role: 'クラブ客',
        lines: ['ネオンの床が光ってて気分が上がるね！'],
      },
      {
        x: 2.1,
        z: 1.4,
        yaw: -0.8,
        coat: 0x213f47,
        accent: 0x2effb7,
        pose: 'dance',
        name: 'ダンサー',
        role: 'クラブ客',
        lines: ['朝まで踊り明かそう！'],
      },
      {
        x: -2.2,
        z: 1.5,
        yaw: 0.7,
        coat: 0x2d2648,
        accent: 0xa266ff,
        pose: 'dance',
        name: 'ダンサー',
        role: 'クラブ客',
        lines: ['いい夜だね！'],
      },
    )
    spawn = { x: 0, z: 7.8, yaw: 0, pitch: 0.05 }
    exit = { x: 0, z: hd - 0.5 }
  } else if (kind === 'shrine') {
    hw = 7.4
    hd = 8.4
    h = 5.4
    r.shell(hw, hd, h, WOOD, 0x241212, 0x180b0b, 0.85)
    // Giant kitsune mask tapestry behind the altar (1:2 portrait) + flanking vertical kanji banners
    r.poster(
      [-1.15, 0.9, -hd + 0.07],
      [1.15, 0.9, -hd + 0.07],
      [1.15, 5.1, -hd + 0.07],
      [-1.15, 5.1, -hd + 0.07],
      1,
      1.35,
    )
    r.poster(
      [-3.2, 1.3, -hd + 0.07],
      [-2.35, 1.3, -hd + 0.07],
      [-2.35, 4.6, -hd + 0.07],
      [-3.2, 4.6, -hd + 0.07],
      11,
      1.15,
    )
    r.poster(
      [2.35, 1.3, -hd + 0.07],
      [3.2, 1.3, -hd + 0.07],
      [3.2, 4.6, -hd + 0.07],
      [2.35, 4.6, -hd + 0.07],
      12,
      1.15,
    )
    // Four towering vermilion cyber-pillars
    for (const sx of [-4.2, 4.2])
      for (const sz of [-4.2, 1.8]) {
        r.cylinder(sx, sz, 0.36, 0, h, 0x8e151c, 1.15, 10, true)
        r.cylinder(sx, sz, 0.39, 0.15, 0.28, RED, 1.85, 10)
        r.cylinder(sx, sz, 0.39, h - 0.6, h - 0.45, GOLD, 1.65, 10)
      }
    // Tiered glowing altar at the far end
    r.box(0, -6.2, 5.8, 2.6, 0, 0.42, 0x3b1a14, 1, WOOD, true)
    r.box(0, -6.5, 4.2, 1.8, 0.42, 0.96, 0x541b16, 1, WOOD)
    r.box(0, -4.88, 5.8, 0.08, 0.36, 0.43, RED, 1.85)
    r.box(0, -6.6, 1.4, 0.9, 0.96, 1.55, 0x2d100e, 1)
    // Floating golden holographic halo above altar
    r.box(0, -6.6, 2.0, 0.08, 2.2, 2.28, GOLD, 2.0, PULSE)
    r.box(0, -6.6, 1.2, 0.08, 2.6, 2.68, RED, 2.0, PULSE)
    // Central incense burner (jokoro)
    r.cylinder(0, -1.6, 0.68, 0, 0.88, 0x2a2426, 1, 12, true)
    r.cylinder(0, -1.6, 0.72, 0.82, 0.9, GOLD, 1.6, 12)
    r.cylinder(0, -1.6, 0.45, 0.88, 0.92, 0xff6229, 1.8, 10)
    // Rows of warm hanging lanterns
    for (const sx of [-2.4, 2.4])
      for (const sz of [-4.6, -2.0, 0.8, 3.6]) {
        r.lantern(sx, 3.4, sz, 0xff4520)
      }
    // Red runner carpet along center axis
    r.box(0, 1.8, 2.2, 9.6, 0.005, 0.02, 0x6b1018, 1.0)
    // Offering box with slats, bell rope, candles, ema plaques, omikuji rack & purification basin.
    r.box(0, -5.45, 2.2, 0.9, 0, 0.55, 0x3a1e12, 1, WOOD, true)
    for (let s2 = 0; s2 < 5; s2++) r.box(-0.9 + s2 * 0.45, -5.45, 0.08, 0.75, 0.55, 0.6, 0x120b08, 1, -1, false)
    r.box(0, -5.0, 0.08, 0.08, 1.55, 3.2, 0xd9c9a8, 1)
    r.box(0, -5.0, 0.14, 0.14, 3.18, 3.3, 0xc9a34a, 1.2)
    for (const sx of [-1.4, 1.4]) {
      r.cylinder(sx, -5.3, 0.1, 0.55, 1.4, 0xe8dcc0, 1.1, 6)
      r.cylinder(sx, -5.3, 0.03, 0.55, 0.7, 0x8a5a38, 1, 5)
      r.box(sx - 0.06, -5.3, 0.12, 0.12, 1.42, 1.48, 0xffb347, 1.8)
    }
    r.box(-5.6, 2.6, 0.9, 2.4, 0, 1.9, 0x3b2416, 1, -1, true)
    for (let e = 0; e < 3; e++)
      for (let q = 0; q < 5; q++)
        r.box(-5.6, 1.6 + q * 0.36, 0.6, 0.05, 0.9 + e * 0.3, 1.14 + e * 0.3, 0xd8c49a, 0.95, -1, false)
    r.box(5.6, 2.2, 1.1, 1.4, 0, 0.9, 0x4a2a1c, 1, -1, true)
    for (let q = 0; q < 3; q++) r.cylinder(5.6, 1.7 + q * 0.4, 0.16, 0.9, 1.3, 0xd8c49a, 1, 8)
    plant(r, -5.7, -1.0, 0.85)
    bin(r, 5.9, 6.4)
    r.exitDoor(hd, RED, 0, 2.4, 2.65)
    npcs.push(
      {
        x: -2.0,
        z: -4.2,
        yaw: Math.PI * 0.82,
        coat: 0x8f1d24,
        accent: 0xffb638,
        pose: 'idle',
        name: 'カグラ',
        role: '神職',
        lines: [
          '赤月五重塔へようこそ。街がどれだけ変わっても、この灯火は絶えません。',
          '香炉の煙に願いを込めると、電脳の喧騒も少し静まるでしょう。',
        ],
      },
      {
        x: 1.5,
        z: -0.2,
        yaw: 0.25,
        coat: 0x24334a,
        accent: 0x53f8ae,
        pose: 'idle',
        name: '参拝客',
        role: '旧市街の住人',
        lines: ['高架道路の真下に、こんな静かな場所が残ってるなんて不思議だよな。'],
      },
    )
    spawn = { x: 0, z: 6.4, yaw: 0, pitch: 0.08 }
    exit = { x: 0, z: hd - 0.5 }
  } else if (kind === 'skydeck') {
    // 360-degree panoramic observation lounge high above the real 3D city!
    hw = 9.0
    hd = 9.0
    h = 4.2
    floor = isZenith ? '100F' : `${Math.round(door.buildingHeight / 4.2)}F`
    name = `${door.isLandmark ? door.name : '高層ビル'} 展望ラウンジ`
    english = `${floor} Sky Lounge`
    accent = '#fff127'
    // Dark obsidian marble floor (in walls batch so it renders cleanly at altitude without y=0 mirror)
    r.walls.face(
      [origin[0] - hw, origin[1], origin[2] + hd],
      [origin[0] + hw, origin[1], origin[2] + hd],
      [origin[0] + hw, origin[1], origin[2] - hd],
      [origin[0] - hw, origin[1], origin[2] - hd],
      MARBLE,
      0xffffff,
      0.85,
      hw / 1.4,
      hd / 1.4,
    )
    // Sleek dark ceiling slab with recessed gold/cyan perimeter light
    r.box(0, 0, hw * 2 + 0.6, hd * 2 + 0.6, h, h + 0.4, 0x0d1524, 1)
    for (const s of [-1, 1]) {
      r.box(0, s * (hd - 0.4), hw * 2 - 0.8, 0.14, h - 0.06, h, CYAN, 1.65)
      r.box(s * (hw - 0.4), 0, 0.14, hd * 2 - 0.8, h - 0.06, h, CYAN, 1.65)
      // Low glass-rail curb & glowing handrail around all 4 panoramic sides (open view between mullions!)
      r.box(0, s * (hd - 0.1), hw * 2, 0.22, 0, 0.22, 0x162238, 1)
      r.box(0, s * (hd - 0.1), hw * 2, 0.06, 0.96, 1.0, 0x6ce8ff, 1.25)
      r.box(s * (hw - 0.1), 0, 0.22, hd * 2, 0, 0.22, 0x162238, 1)
      r.box(s * (hw - 0.1), 0, 0.06, hd * 2, 0.96, 1.0, 0x6ce8ff, 1.25)
      // Slim steel window mullions (wide clear center bay)
      for (const t of [-8.8, -4.8, 4.8, 8.8]) {
        r.box(t, s * (hd - 0.1), 0.22, 0.22, 0, h, 0x1b2940, 1)
        r.box(s * (hw - 0.1), t, 0.22, 0.22, 0, h, 0x1b2940, 1)
      }
    }
    // Central elevator core (back-center)
    r.box(0, -4.2, 4.6, 3.2, 0, h, 0x152033, 1, -1, true)
    r.elevatorDoor(0, -2.55, 0xfff038)
    r.poster([-1.8, 1.4, -5.84], [1.8, 1.4, -5.84], [1.8, 2.3, -5.84], [-1.8, 2.3, -5.84], 22, 1.2)
    // Sleek sky bar tucked to the west side so the central panoramic sightline stays wide open
    r.box(-5.6, 0.8, 1.15, 3.8, 0, 1.02, 0x172236, 1, -1, true)
    r.box(-5.6, 0.8, 1.25, 3.9, 1.02, 1.08, 0x3b5270, 1.1)
    r.box(-5.0, 0.8, 0.06, 3.8, 0.94, 1.0, 0xfff038, 1.7)
    // Lounge sofas framing the panoramic skyline
    for (const s of [-1, 1]) {
      r.box(s * 5.2, 5.0, 2.4, 0.95, 0, 0.48, 0x26324a, 1, -1, true)
      r.box(s * 5.2, 3.7, 1.5, 0.85, 0, 0.42, 0x182236, 1, -1, true)
    }
    r.ceilingLights([-4.5, 0, 4.5], [1.4, 5.2], h, 1.8, 0.18, 0xfff0b3, 1.35)
    // Sky lounge dressing: telescope, binocular stand, lounge chairs, plants & bottle service.
    r.cylinder(4.2, 5.9, 0.22, 0, 0.9, 0x2a3850, 1, 8, true)
    r.cylinder(4.2, 5.9, 0.1, 0.9, 1.05, 0x8fa4ba, 1.1, 8)
    r.box(4.2, 5.9, 0.42, 0.32, 1.05, 1.2, 0x223148, 1)
    r.cylinder(-4.6, 6.2, 0.06, 0, 1.45, 0x8fa4ba, 1.1, 6)
    r.box(-4.6, 6.2, 0.34, 0.2, 1.45, 1.58, 0x223148, 1)
    for (const sx of [-5.6, 5.6]) {
      r.box(sx, 7.8, 0.9, 0.7, 0, 0.55, 0x2a3b50, 1, -1, true)
      r.box(sx, 8.15, 0.9, 0.14, 0.55, 0.95, 0x33496a, 1.05)
    }
    for (const sx of [-7.6, 7.6]) plant(r, sx, 8.3, 0.85)
    bottles(r, -1.6, 1.4, 1.08, 5, 'x', 1.25)
    for (const g of [-1.1, -0.7, -0.3]) r.cylinder(g, 2.05, 0.05, 1.06, 1.2, 0xd8e6f2, 1.2, 6)
    bin(r, 7.7, 5.4)

    npcs.push(
      {
        x: -6.7,
        z: 0.8,
        yaw: -Math.PI / 2,
        coat: 0x1b2436,
        accent: 0xfff038,
        pose: 'idle',
        name: 'コンシェルジュ',
        role: '展望ラウンジ案内',
        lines: [
          `${floor} 展望ラウンジへようこそ。ネオトーキョー全域を一望できます。`,
          '南にはベイフロントの観覧車、西にはネオン横丁の光が見えますよ。',
        ],
      },
      {
        x: -2.8,
        z: 7.4,
        yaw: Math.PI,
        coat: 0x3a2440,
        accent: 0xff2b93,
        pose: 'idle',
        name: 'エレナ',
        role: '来訪者',
        lines: ['すごい…ここから見ると、街全体が光の回路みたい！'],
      },
      {
        x: 3.2,
        z: 7.2,
        yaw: Math.PI * 0.85,
        coat: 0x23354d,
        accent: 0x1beeff,
        pose: 'idle',
        name: 'ケンタ',
        role: '来訪者',
        lines: ['空飛ぶ車がすぐ近くを通り過ぎていくよ！'],
      },
      {
        x: 7.3,
        z: 0.4,
        yaw: -Math.PI / 2,
        coat: 0x2a3b48,
        accent: 0x2effb7,
        pose: 'idle',
        name: '観光客',
        role: '来訪者',
        lines: ['運河に映るネオンと高架道路の流れ、ずっと見ていられるな。'],
      },
    )
    spawn = { x: 0, z: 5.2, yaw: Math.PI, pitch: -0.25 }
    exit = { x: 0, z: -2.5 }
    elevator = { x: 0, z: -2.5, to: 'lobby', label: '1F ロビーへ降りる' }
  } else {
    // 'lobby' — soaring double-height corporate skyscraper lobby
    hw = 9.0
    hd = 10.5
    h = 7.2
    const theme = isZenith ? RED : door.accentHex || CYAN
    r.shell(hw, hd, h, MARBLE, 0x152033, 0x0e1624, 0.92)
    // Corporate logo banner on back wall above elevators
    r.poster(
      [-3.8, 4.1, -hd + 0.08],
      [3.8, 4.1, -hd + 0.08],
      [3.8, 5.9, -hd + 0.08],
      [-3.8, 5.9, -hd + 0.08],
      isZenith ? 22 : 29,
      1.45,
    )
    // Tall glowing architectural pillars
    for (const sx of [-5.8, 5.8])
      for (const sz of [-5.5, 0, 5.5]) {
        r.box(sx, sz, 0.95, 0.95, 0, h, 0x1e2c44, 1, -1, true)
        r.box(sx - Math.sign(sx) * 0.49, sz, 0.06, 0.22, 0.2, h - 0.3, theme, 1.85)
      }
    // Reception desk
    r.box(0, -3.2, 5.4, 1.15, 0, 1.08, 0x1c283e, 1, -1, true)
    r.box(0, -3.2, 5.6, 1.28, 1.08, 1.16, 0x8ea8c4, 1.05)
    r.box(0, -2.6, 5.4, 0.06, 0.18, 0.26, theme, 1.9)
    r.box(0, -2.6, 5.4, 0.06, 0.98, 1.06, WHITE, 1.6)
    // Central glowing holographic monument
    r.cylinder(0, 2.2, 1.15, 0, 0.42, 0x1a263b, 1, 14, true)
    r.cylinder(0, 2.2, 1.2, 0.36, 0.44, theme, 1.85, 14)
    r.box(0, 2.2, 0.85, 0.85, 1.1, 2.6, theme, 1.65, PULSE)
    r.box(0, 2.2, 1.35, 1.35, 1.78, 1.88, WHITE, 1.8, PULSE)
    // Lounge seating along side walls
    for (const s of [-1, 1]) {
      r.box(s * 7.2, 2.6, 1.1, 3.2, 0, 0.48, 0x26344d, 1, -1, true)
      r.box(s * 5.8, 2.6, 0.8, 1.8, 0, 0.4, 0x162033, 1, -1, true)
    }
    // Elevator bank at back wall
    r.elevatorDoor(-2.6, -hd + 0.12, theme)
    r.elevatorDoor(0, -hd + 0.12, hasSkydeck ? 0xfff038 : theme)
    r.elevatorDoor(2.6, -hd + 0.12, theme)
    // Side digital directory wall
    r.strip(
      [-hw + 0.06, 1.0, 2.5],
      [-hw + 0.06, 1.0, -3.5],
      [-hw + 0.06, 3.2, -3.5],
      [-hw + 0.06, 3.2, 2.5],
      3,
      0.95,
    )
    r.ceilingLights([-4, 0, 4], [-6.5, -2, 2.5, 6.8], h, 2.8, 0.35, 0xd8f3ff, 1.75)
    // Revolving door drum, directory, planters, benches, umbrella stand, sculpture & bins.
    r.cylinder(-6.2, 6.2, 0.62, 0, 0.12, 0x1a2638, 1, 14)
    r.cylinder(-6.2, 6.2, 0.56, 0.1, 2.3, 0x2a3a50, 1, 14)
    r.cylinder(-6.2, 6.2, 0.5, 2.28, 2.34, 0x8fa4ba, 1.1, 14)
    for (let d = 0; d < 4; d++) r.box(-6.2, 6.2, 0.05, 0.05, 0.15, 2.28, 0x8fa4ba, 1, -1, false)
    for (const sx of [-7.6, 7.6]) plant(r, sx, 9.1, 1.0)
    r.box(7.6, -2.0, 0.7, 3.2, 0, 0.55, 0x26344d, 1, -1, true)
    r.box(7.2, -2.0, 0.12, 3.0, 0.55, 0.95, 0x33496a, 1.05)
    for (const [px, pz] of [
      [-4.9, -1.6],
      [4.9, -1.6],
    ]) {
      r.cylinder(px, pz, 0.24, 0, 0.42, 0x2a3a50, 1, 8, true)
      r.cylinder(px, pz, 0.26, 0.4, 0.46, 0xc9a34a, 1.1, 8)
    }
    r.box(-7.8, 4.2, 0.5, 0.7, 0, 0.7, 0x30405a, 1, -1, true)
    for (let u = 0; u < 4; u++) r.cylinder(-7.8, 4.2, 0.035, 0.55, 1.5 + u * 0.05, 0x8fa4ba, 1, 5)
    bin(r, 7.9, 7.4)
    r.exitDoor(hd, theme, 0, 3.0, 2.9)
    if (hasSkydeck) {
      const topLabel = isZenith ? '100F 展望ラウンジへ' : `${Math.round(door.buildingHeight / 4.2)}F 展望ラウンジへ`
      elevator = { x: 0, z: -hd + 0.15, to: 'skydeck', label: topLabel }
    }
    npcs.push(
      {
        x: 0,
        z: -4.45,
        yaw: Math.PI,
        coat: 0x1e2c44,
        accent: theme,
        pose: 'idle',
        name: 'サオリ',
        role: '受付',
        lines: [
          `${name}へようこそ。ご用件を承ります。`,
          hasSkydeck
            ? '奥のエレベーターから最上階の展望ラウンジへお上がりいただけます。'
            : 'ロビーは24時間ご自由にご見学いただけます。',
        ],
      },
      {
        x: -3.8,
        z: 6.2,
        yaw: -0.5,
        coat: 0x141e30,
        accent: 0xff2b44,
        pose: 'idle',
        name: '警備員',
        role: 'セキュリティ',
        lines: ['異常なし。館内ではお静かにお願いします。'],
      },
      {
        x: 3.6,
        z: 0.4,
        yaw: 0.8,
        coat: 0x2c3a52,
        accent: 0x1beeff,
        pose: 'idle',
        name: 'エグゼクティブ',
        role: '社員',
        lines: ['明日の役員会議、北部の新回線プロジェクトが通るといいが…'],
      },
    )
    spawn = { x: 0, z: 7.8, yaw: 0, pitch: 0.06 }
    exit = { x: 0, z: hd - 0.5 }
  }

  const walls = r.walls.geometry()
  const floorGeom = r.floor.geometry()
  return {
    kind,
    name,
    english,
    floor,
    accent,
    origin,
    openSky: kind === 'skydeck',
    bounds: { minX: -hw + 0.55, maxX: hw - 0.55, minZ: -hd + 0.55, maxZ: hd - 0.55 },
    obstacles: r.obstacles,
    spawn,
    exit,
    elevator,
    npcs,
    cars,
    walls,
    floorGeom,
    dispose() {
      walls.dispose()
      floorGeom.dispose()
    },
  }
}

// Smooth AABB sliding collision inside an interior room (in local room coords).
export function moveIndoor(room: InteriorMeta, x: number, z: number, dx: number, dz: number): [number, number] {
  const r = 0.42
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.25))
  const { minX, maxX, minZ, maxZ } = room.bounds
  for (let i = 0; i < steps; i++) {
    let u = Math.max(minX, Math.min(maxX, x + dx / steps))
    let v = Math.max(minZ, Math.min(maxZ, z + dz / steps))
    for (let pass = 0; pass < 3; pass++) {
      for (const box of room.obstacles) {
        const ox = u - box.x,
          oz = v - box.z
        const px = box.hw + r - Math.abs(ox)
        const pz = box.hd + r - Math.abs(oz)
        if (px > 0 && pz > 0) {
          if (px < pz) u += ox >= 0 ? px : -px
          else v += oz >= 0 ? pz : -pz
        }
      }
      u = Math.max(minX, Math.min(maxX, u))
      v = Math.max(minZ, Math.min(maxZ, v))
    }
    x = u
    z = v
  }
  return [x, z]
}
