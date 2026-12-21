import { Group, Mesh, type ShaderMaterial } from 'three'
import { Batch, City, CYAN, GOLD, PINK, Plot, RED, WHITE, type Point, type Vec2 } from './geometry'
import { blockSize, streetAngles, streetGrid, type Footprint, type StreetPlan } from './streets'
import { landmarkDoors, storefrontKind, venueInfo, type Door } from './interiors'
import { SurfaceGrid } from './surfaces'

const metal = 0x162339
const cool = 0x6b9efa
const shopColors = [PINK, CYAN, 0xff3919, 0x9170ff, GOLD, 0x26a1ff, 0x3160ef, 0xbc23ff]
const facades = [
  [5, 5, 7, 4, 5, 6, 3, 1],
  [0, 7, 0, 3, 2, 6, 1, 7],
  [3, 5, 6, 5, 7, 4],
  [4, 6, 4, 6, 5, 3, 4],
  [1, 3, 7, 5, 6, 0, 5],
  [2, 0, 2, 6, 7, 4],
]

export function neighborhood(x: number, z: number) {
  if (z > 430 && x < 103) return 5
  if (z < -490 && x < 325) return 2
  if (x > 540 && z < 50) return 3
  if ((x > 343 && z > 55) || z > 430) return 4
  if (x < -285) return 1
  return 0
}

// Posts follow the three local street grids, not a screen-space or camera-relative grid.
export function makeLampPosts(city: City) {
  for (const [id, angle] of streetAngles.entries()) {
    const grid = new Plot(city, 0, 0, angle)
    for (let i = -16; i <= 16; i++)
      for (let j = -19; j <= 19; j++) {
        const cross = grid.offset(i * 112 - 4, j * 94 - 4)
        if (streetGrid(cross.x, cross.z) !== id || Math.hypot(cross.x, cross.z) > 1880) continue
        for (let k = 0; k < 4; k++) {
          const axis = cross.offset(0, 0, (k * Math.PI) / 2)
          for (const signal of [false, true]) {
            const pole = axis.offset(6.04, signal ? 6.1 : k % 2 ? 36 : 31)
            if (!city.streets.clear(pole.x, pole.z, 1.1)) continue
            const corners: Vec2[] = [
              [-0.14, 0.14],
              [0.14, 0.14],
              [0.14, -0.14],
              [-0.14, -0.14],
            ]
            city.streets.add(
              corners.map(([x, z]) => {
                const p = pole.p(x, 0, z)
                return [p[0], p[2]] as Vec2
              }),
              'post',
              signal ? 1 + (k % 2) : 0,
            )
          }
        }
      }
  }
}

// The atlas contains eight horizontal shops followed by vending machines and local wayfinding.
function decal(plot: Plot, x: number, z: number, y: number, w: number, h: number, id: number, gain = 1) {
  const [u, v, du, dv] =
    id < 8
      ? [0, id / 16, 1, 1 / 16]
      : id < 16
        ? [(id % 4) / 4, 0.5 + Math.floor((id - 8) / 4) / 8, 0.25, 0.125]
        : [(id % 2) * 0.5, 0.75 + Math.floor((id - 16) / 2) / 16, 0.5, 1 / 16]
  plot.city.walls.face(
    plot.p(x - w / 2, y, z),
    plot.p(x + w / 2, y, z),
    plot.p(x + w / 2, y + h, z),
    plot.p(x - w / 2, y + h, z),
    -3,
    0xffffff,
    gain,
    du - 0.005,
    dv - 0.0015,
    u + 0.0025,
    1 - v - dv + 0.00075,
  )
}

function drawThreshold(plot: Plot, x: number, accent: number, w = 2.0) {
  // Subtle glowing door-jamb accents and sidewalk welcome mat frame so enterable doors read clearly.
  const y = 0.028
  const hw = w / 2
  plot.panel(x - hw, 0.14, 0.04, 0.055, 2.35, accent, 1.55)
  plot.panel(x + hw, 0.14, 0.04, 0.055, 2.35, accent, 1.55)
  plot.panel(x, 0.14, 2.35, w + 0.06, 0.055, accent, 1.65)
  // Glowing threshold bar & inward chevron on the wet sidewalk
  const f = (a: Point, b: Point, c: Point, d: Point, gain = 1.55) =>
    plot.city.walls.face(plot.p(...a), plot.p(...b), plot.p(...c), plot.p(...d), -1, accent, gain)
  f([x - hw, y, 1.38], [x + hw, y, 1.38], [x + hw, y, 1.31], [x - hw, y, 1.31], 1.5)
  f([x - hw, y, 1.38], [x - hw + 0.07, y, 1.38], [x - hw + 0.07, y, 0.2], [x - hw, y, 0.2], 1.2)
  f([x + hw - 0.07, y, 1.38], [x + hw, y, 1.38], [x + hw, y, 0.2], [x + hw - 0.07, y, 0.2], 1.2)
  // Small inward triangle pointing toward the door
  f([x - 0.28, y + 0.004, 1.05], [x + 0.28, y + 0.004, 1.05], [x, y + 0.004, 0.62], [x, y + 0.004, 0.62], 1.75)
}

function facadeDetail(plot: Plot, length: number, height: number, region: number) {
  const { city } = plot
  const half = length * 0.5
  const shopTop = Math.min(4.45, height * 0.63)
  const trim = [CYAN, PINK, 0x8c7aff, GOLD, 0x36b6ff, RED][region]

  // Projecting cornice slab + neon under-edge above the storefronts.
  plot.block(length + 0.6, 1.25, shopTop + 0.72, shopTop + 0.98, 14, 0x7d93ad, 0.95, 0, 0.45)
  plot.block(length + 0.68, 0.16, shopTop + 0.66, shopTop + 0.73, -1, trim, 1.35, 0, 0.72)
  plot.panel(0, 0.96, shopTop + 0.99, length + 0.4, 0.05, trim, 1.15)

  // Vertical utility risers with clamps at both ends of the facade.
  for (const s of [-1, 1]) {
    const x = s * (half - 0.65)
    plot.block(0.2, 0.2, 0, Math.min(height, 26), 14, 0x3a4a60, 1, x, 0.52)
    plot.block(0.07, 0.07, 0, Math.min(height, 26), -1, 0x121a26, 1, x + 0.1, 0.62)
    for (let y = 1.4; y < Math.min(height, 26); y += 2.4)
      plot.block(0.34, 0.26, y, y + 0.12, 14, 0x51657d, 1, x, 0.52)
    // Wall-mounted security camera + lamp beside the corner
    plot.block(0.34, 0.36, 3.05, 3.34, 14, 0x223148, 1, x - s * 0.4, 0.66)
    plot.block(0.1, 0.22, 3.12, 3.24, -1, 0xdff2ff, 1.4, x - s * 0.4, 0.86)
    plot.block(0.34, 0.2, 3.4, 3.62, 14, 0x2a3a50, 1, x - s * 0.4, 0.55)
    plot.block(0.28, 0.06, 3.38, 3.42, -1, 0xfff0b8, 1.8, x - s * 0.4, 0.47)
  }

  // Layered upper-storey detail for buildings closer than the skyline.
  if (height > 7.5) {
    const floors = Math.min(7, Math.floor((height - shopTop - 2) / 3.1))
    for (let f = 0; f < floors; f++) {
      const y = shopTop + 1.45 + f * 3.1
      // Continuous floor band / window shelf
      plot.block(length + 0.28, 0.3, y, y + 0.16, 14, 0x5a6d84, 0.95, 0, 0.36)
      plot.block(length + 0.34, 0.06, y - 0.03, y + 0.02, -1, 0x9db6cf, 0.8, 0, 0.5)
      // Balcony on some floors: slab, glass rails and glowing top edge
      if (f % 2 === 1 || city.random() < 0.22) {
        const bw = Math.min(length * 0.78, city.range(5, 11))
        const bx = city.range(-0.28, 0.28) * (length - bw)
        plot.block(bw, 1.25, y + 0.16, y + 0.34, 14, 0x8698ad, 1, bx, 0.68)
        plot.block(bw, 0.07, y + 0.98, y + 1.05, -1, trim, 1.25, bx, 1.28)
        plot.block(bw, 0.05, y + 0.34, y + 0.95, -1, 0x2b3a4f, 0.6, bx, 1.28)
        for (let p = 0; p <= 4; p++)
          plot.block(0.05, 0.05, y + 0.34, y + 1.0, 14, 0x6c8098, 1, bx - bw / 2 + (bw * p) / 4, 1.29)
        // Potted plants / crates on the balcony
        if (city.random() < 0.6) {
          const px = bx + city.range(-0.3, 0.3) * bw
          plot.block(0.38, 0.38, y + 0.34, y + 0.6, 14, 0x2b3c2f, 1, px, 0.82)
          plot.block(0.3, 0.3, y + 0.6, y + 0.86, 11, 0x3f6a45, 1, px, 0.82)
        }
      }
      // Wall-mounted AC condenser units with fan grilles and drip lines
      const units = Math.max(1, Math.floor(length / 8))
      for (let u = 0; u < units; u++) {
        if (city.random() > 0.62) continue
        const ux = -half + ((u + 0.5) * length) / units + city.range(-0.4, 0.4)
        const uy = y + city.range(0.25, 0.6)
        plot.block(1.0, 0.56, uy, uy + 0.68, 14, 0x9aa9ba, 1.0, ux, 0.62)
        plot.block(0.72, 0.06, uy + 0.1, uy + 0.58, -1, 0x2a3545, 0.9, ux, 0.9)
        plot.block(0.5, 0.05, uy + 0.2, uy + 0.48, -1, 0x121a24, 0.8, ux, 0.92)
        plot.block(0.06, 0.06, uy + 0.1, uy - 0.9, 14, 0x2f3d4e, 1, ux + 0.42, 0.86)
        if (city.random() < 0.5) plot.panel(ux, 0.905, uy + 0.12, 0.72, 0.035, 0xffffff, 0.55)
      }
      // Occasional external fire escape with ladder, landings and diagonal braces
      if (f === 0 && height > 14 && city.random() < 0.34) {
        const ex = city.range(-0.25, 0.25) * length
        const levels = Math.min(4, Math.floor((height - y) / 3.1))
        for (let l = 0; l < levels; l++) {
          const ly = y + 0.4 + l * 3.1
          plot.block(2.2, 1.15, ly, ly + 0.12, 14, 0x596b80, 1, ex, 0.72)
          plot.block(2.2, 0.05, ly + 0.92, ly + 0.97, -1, 0x8fa4ba, 1.1, ex, 1.28)
          for (const r of [-1.05, 0, 1.05])
            plot.block(0.05, 0.05, ly + 0.12, ly + 0.94, 14, 0x7a8da3, 1, ex + r, 1.29)
          plot.beam([ex - 1.0, ly + 0.1, 0.84], [ex + 1.0, ly + 3.0, 0.84], 0.07, 0x6c7f95)
          plot.beam([ex + 1.0, ly + 0.1, 0.84], [ex - 1.0, ly + 3.0, 0.84], 0.07, 0x6c7f95)
        }
        // Vertical ladder to roof
        for (let l = 0; l < 2; l++)
          plot.block(0.06, 0.06, y + 0.4 + l * 3.1, y + 3.2 + l * 3.1, 14, 0x76899f, 1, ex + 0.92, 0.86)
        plot.block(0.5, 0.06, y + 0.6, height - 0.4, -1, 0x7a8da3, 0.85, ex + 0.92, 1.24)
      }
      // Satellite dishes, antennas & cable trays on selected floors
      if (city.random() < 0.3) {
        const sx = city.range(-half + 1, half - 1)
        plot.block(0.09, 0.09, y + 0.2, y + 1.15, 14, 0x4a5c72, 1, sx, 0.82)
        plot.cylinder(0.34, y + 1.1, y + 1.16, 14, 0x9aabbe, 1, 10)
      }
      if (city.random() < 0.4) {
        // Sagging cable across the facade
        const cx0 = -half + 0.4,
          cx1 = half - 0.4
        let a: Point = [cx0, y + 0.9, 1.15]
        for (let k = 1; k <= 4; k++) {
          const bx = cx0 + ((cx1 - cx0) * k) / 4
          const b: Point = [bx, y + 0.9 - 0.18 * Math.sin((k * Math.PI) / 4), 1.15]
          plot.beam(a, b, 0.035, 0x111a26)
          a = b
        }
      }
    }
    // Rooftop plant room, water tank, vents and aviation light
    const rx = city.range(-half * 0.4, half * 0.4)
    plot.block(
      city.range(2.2, 4.6),
      city.range(2.0, 3.4),
      height,
      height + city.range(1.2, 2.6),
      14,
      0x697c92,
      0.95,
      rx,
      1.2,
    )
    plot.cylinder(1.1, height, height + 2.0, 14, 0x55697f, 1, 10)
    plot.cylinder(0.3, height + 2.0, height + 2.4, -1, 0xffffff, 0.6, 8)
    plot.mast(-rx * 0.8, 1.1, height, city.range(3, 9), 0.28)
    for (const vx of [-1.6, 1.4]) {
      plot.block(0.7, 0.7, height, height + 0.55, 14, 0x8a9aab, 1, vx, 0.95)
      plot.block(0.56, 0.06, height + 0.42, height + 0.55, -1, 0x141d28, 1, vx, 1.31)
    }
  }
}

function entrance(
  plot: Plot,
  length: number,
  height: number,
  region: number,
  lot: Footprint,
  plan: StreetPlan,
  doors: Door[],
) {
  const { city } = plot
  if (length < 7 || height < 7) return
  const district = facades[region]
  const n = Math.max(1, Math.round(length / city.range(12, 18)))
  const w = length / n
  const h = Math.min(city.range(3.4, 4.45), height * 0.63)
  let last = -1
  const start = -length * 0.5
  plot.block(length, 0.42, h, h + 0.39, 14, cool, 0.73, 0, 0.16)
  facadeDetail(plot, length, height, region)
  for (let i = 0; i < n; i++) {
    const x = start + (i + 0.5) * w
    let id = city.item(district)
    if (id === last) id = (id + city.item([1, 3, 5])) % 8
    last = id
    if (region === 0 && id === 4) id = plot.sin < 0 ? 2 : 0
    const accent = shopColors[id]
    const shop = id === 1 || id === 2 || id === 0
    const lip = shop ? 0.99 : 0.51
    decal(plot, x, 0.065, 0, w, h, id, id === 1 ? 0.7 : 1.04)
    // Projecting shop awning with support rods, valance and accent neon lip.
    if (city.random() < 0.72) {
      const aw = w * city.range(0.55, 0.86)
      const ay = h + city.range(0.12, 0.34)
      plot.block(aw, 1.32, ay, ay + 0.12, 14, 0x29384c, 0.9, x, 0.9)
      plot.block(aw, 0.1, ay - 0.24, ay, -1, accent, 1.18, x, 1.5)
      plot.block(aw - 0.1, 0.06, 1.36, 1.4, 14, 0x4d6076, 1, x, 0.9)
      for (const sx of [-1, 1])
        plot.beam([x + sx * aw * 0.46, ay, 0.16], [x + sx * aw * 0.46, ay, 1.52], 0.05, 0x6b8096)
      for (let st = 0; st < 3; st++)
        plot.panel(x - aw * 0.33 + st * aw * 0.33, 1.56, ay - 0.23, aw * 0.12, 0.2, accent, 1.05)
    }
    plot.block(0.44, 0.64, 0, h + 0.43, 14, 0x99b6ff, 1, x - w / 2 + 0.23, 0.25)
    // Recessed door surround & small entry step
    plot.panel(x - Math.min(1.15, w * 0.14), 0.1, 0.02, 0.07, h + 0.2, 0x8ea6c0, 0.85)
    plot.panel(x + Math.min(1.15, w * 0.14), 0.1, 0.02, 0.07, h + 0.2, 0x8ea6c0, 0.85)
    plot.block(Math.min(2.4, w * 0.3) + 0.2, 0.9, 0, 0.11, 14, 0x6d7f93, 1, x, 0.65)
    // Wall lanterns / menu boards flanking the door
    for (const sx of [-1, 1]) {
      plot.block(0.16, 0.28, 2.2, 2.62, 14, 0x22303f, 1, x + sx * Math.min(1.35, w * 0.2), 0.3)
      plot.block(0.11, 0.1, 2.26, 2.56, -1, accent, 1.55, x + sx * Math.min(1.35, w * 0.2), 0.45)
    }
    plot.block(w - 0.12, lip, h - 0.1, h + 0.33, -1, metal, 0.57, x, lip / 2)
    plot.panel(x, lip + 0.035, h - 0.04, w - 0.3, 0.058, accent, 1.66)
    if (id === 1 || id === 5 || id === 7) {
      for (const side of [-1, 1]) plot.panel(x + side * w * 0.44, 0.113, 0.13, 0.088, h - 0.46, accent, 1.46)
    }
    // Register walkable storefront doorway (center of bay, outward normal is local +Z).
    const doorPt = plot.p(x, 0, 0.2)
    const outPt = plot.p(x, 0, 2.25)
    const nearLandmark = landmarkDoors.some((ld) => Math.hypot(ld.x - doorPt[0], ld.z - doorPt[2]) < 5.5)
    if (!nearLandmark && plan.clear(outPt[0], outPt[2], 0.65)) {
      const kind = storefrontKind[id]
      const info = venueInfo[kind]
      const nx = -plot.sin,
        nz = plot.cos
      drawThreshold(plot, x, info.hex, Math.min(2.1, w * 0.22))
      doors.push({
        x: doorPt[0],
        z: doorPt[2],
        outX: outPt[0],
        outZ: outPt[2],
        nx,
        nz,
        kind,
        name: info.name,
        english: info.english,
        accent: info.accent,
        accentHex: info.hex,
        buildingHeight: height,
        buildingX: lot.x,
        buildingZ: lot.z,
      })
    }
    if (w > 9 && city.random() < 0.47) {
      const count = city.item([1, 2, 2, 3])
      for (let j = 0; j < count; j++) {
        const t = x + w / 2 - 0.86 - j * 1.12
        const unit = city.item([8, 9, 10, 11, 12, 13, 15])
        plot.block(1.08, 0.79, 0, 2.06, 14, cool, 1.35, t, 0.43)
        decal(plot, t, 0.838, 0.035, 1.05, 1.99, unit, unit === 12 ? 0.57 : 1.08)
        if (unit < 12) plot.panel(t, 0.85, 2.024, 1.08, 0.024, WHITE, 1.26)
      }
    }
    if (height < h + 4.7) continue
    if (city.random() < (region === 1 ? 0.85 : 0.47)) {
      const blade = plot.offset(x - w * 0.39, 1.34, Math.PI / 2)
      const y = h + city.range(0.78, 2.55),
        b = city.range(1.07, 2.11)
      const ad = city.item([6, 7, 8, 9, 11, 12, 14, 16, 19, 13, 21, 13, 6, 16, 20, 21])
      blade.block(b + 0.18, 0.36, y - 0.1, y + b * 4 + 0.12, 14)
      for (const side of [blade, blade.offset(0, 0, Math.PI)]) side.sign(0, 0.195, y, b, b * 4, ad, 1.48)
      for (const base of [y + 0.23, y + b * 4 - 0.35])
        plot.beam([x - w * 0.39, base, 0.01], [x - w * 0.39, base, 1.1], 0.14, metal)
    }
    if (city.random() < 0.44) {
      const width = Math.min(w * 0.65, 12)
      const base = h + city.range(0.62, 2.15)
      plot.block(width + 0.16, 0.44, base - 0.09, base + width * 0.27, 14, cool, 1, x, 0.26)
      plot.sign(x, 0.493, base, width, width * 0.25, Math.floor(city.range(22, 38)), 1.42)
    } else if (height > 21 && city.random() < 0.3) {
      const width = Math.min(w * 0.74, 9)
      const ad = Math.floor(city.range(2, 6))
      if (height > 41) plot.sign(x, 0.14, h + 1.05, width, width, ad, 1.31)
    }
  }
}

function pole(plot: Plot, kind: number, region: number) {
  const districtColor = [CYAN, PINK, 0x8c7aff, GOLD, 0x36b6ff, RED][region]
  const lamp = kind === 2 ? 0x2dffbd : RED
  const paint = 0x2e415a
  plot.block(0.33, 0.33, 0, 0.78, 14)
  plot.block(0.145, 0.145, 0.78, 6.55, -1, paint, 0.66)
  plot.block(0.34, 0.34, 0.64, 0.7, -1, districtColor, 1.26)
  plot.beam([0, 6.55, 0], [-0.54, 6.98, 0], 0.15, paint)
  plot.beam([-0.54, 6.98, 0], [-2.56, 6.98, 0], 0.13, paint)
  plot.block(1.31, 0.28, 6.84, 7.06, -1, metal, 0.75, -2.26)
  plot.beam([-2.86, 6.81, 0.04], [-1.68, 6.81, 0.04], 0.105, WHITE, 1.9)
  if (!kind) {
    plot.block(0.15, 0.15, 2.1, 6.4, -1, districtColor, 0.93)
    plot.block(0.74, 0.15, 2.58, 4.53, 14, cool, 1, 0.5)
    plot.sign(0.5, 0.09, 2.6, 0.65, 1.9, [17, 12, 10, 18, 13, 11][region], 1.27)
    return
  }
  plot.beam([0, 5.6, 0], [-5.6, 5.6, 0], 0.13, paint)
  plot.beam([0, 6.4, 0], [-1.14, 5.59, 0], 0.06, paint)
  plot.block(2.07, 0.25, 4.43, 5.51, -1, metal, 0.8, -1.32)
  decal(plot, -1.32, 0.137, 4.47, 2, 0.99, 16 + region, 1.03)
  plot.block(1.77, 0.37, 4.75, 5.55, -1, 0x0c1826, 1, -4.42)
  for (let k = 0; k < 3; k++) {
    const x = -4.94 + k * 0.52
    plot.panel(x, 0.19, 4.95, 0.39, 0.39, 0x203349)
    const on = k === (kind === 2 ? 0 : 2)
    plot.panel(x, 0.196, 4.99, 0.31, 0.31, on ? lamp : 0x0b1021, on ? 2.27 : 1)
  }
  plot.block(0.41, 0.42, 2.33, 3.05, -1, metal, 0.79, 0, 0.26)
  plot.panel(0, 0.48, 2.52, 0.23, 0.3, lamp, 1.93)
  // Fine sagging lines between signal masts.
  let a: Point = [0, 6.23, 0]
  for (let k = 1; k <= 5; k++) {
    const b: Point = [(-12.08 * k) / 5, 6.23 - 0.36 * Math.sin(k * 0.628), 0]
    plot.beam(a, b, 0.037, 0x050718)
    a = b
  }
}

function quay(plot: Plot, length: number, deck: boolean, posts: number) {
  const half = length * 0.5
  const base = deck ? 0.67 : 0
  const light = deck ? CYAN : 0x30a1ec
  plot.block(length, 0.26, base, base + 0.45, 14)
  plot.beam([-half, base + 1.1, 0], [half, base + 1.1, 0], 0.089, 0x5d7596)
  plot.beam([-half, base + 0.86, 0], [half, base + 0.86, 0], 0.051, light, 1.4)
  for (let j = 0; j < posts; j++) {
    const x = -half + (length * j) / posts
    plot.block(0.19, 0.19, base + 0.38, base + 1.13, 14, WHITE, 1, x)
    if (deck && j % 5 === 1) {
      plot.block(0.23, 0.23, base + 1.12, base + 4.08, 14, cool, 1, x)
      plot.block(0.25, 0.25, base + 2.08, base + 3.98, -1, CYAN, 1.14, x)
    }
  }
}

function drawLot(city: City, lot: Footprint, plan: StreetPlan, doors: Door[]) {
  const { points, x, z, height, type } = lot
  const region = neighborhood(x, z)
  // Skip thin highway piers (shortest side ~4.3m) so they don't receive storefront decals or doors.
  let minEdge = Infinity
  if (type === 'building') {
    for (let i = 0; i < points.length; i++) {
      const [u, v] = points[i],
        [a, b] = points[(i + 1) % points.length]
      minEdge = Math.min(minEdge, Math.hypot(a - u, b - v))
    }
  }
  const hasShops = type === 'building' && (points.length > 4 || minEdge >= 6.5)
  for (let i = 0; i < points.length; i++) {
    const [u, v] = points[i],
      [a, b] = points[(i + 1) % points.length]
    const angle = Math.atan2(b - v, a - u)
    if (type === 'post') return pole(new Plot(city, x, z, angle), height, region)
    const len = Math.hypot(a - u, b - v)
    const plot = new Plot(city, (u + a) / 2, (v + b) / 2, angle)
    if (hasShops) entrance(plot, len, height, region, lot, plan, doors)
    if (type === 'water' && i % 2 === 0) quay(plot, len, false, 3)
    if (type === 'bridge' && i % 2 === 1) quay(plot, len, true, Math.ceil(len / 4))
    if (type === 'bridge' && i % 2 === 0) {
      city.walls.face(
        plot.p(-len / 2, 0.01, 4),
        plot.p(len / 2, 0.01, 4),
        plot.p(len / 2, 0.66, 0),
        plot.p(-len / 2, 0.66, 0),
        14,
        WHITE,
        1,
        0.41,
        0.15,
      )
      const sign = plot.offset(-len / 2 + 0.3, 0.24)
      sign.block(0.12, 0.12, 0, 4.1, 14)
      sign.block(2.23, 0.18, 3, 4.11, -1, metal, 1, 1.1)
      decal(sign, 1.1, 0.096, 3, 2.22, 1.1, 23, 1.18)
      decal(sign.offset(0, 0, Math.PI), -1.1, 0.096, 3, 2.22, 1.1, 23, 1.18)
    }
  }
}

// Only the streets around the walker need detailed storefronts. Keep the overlap between steps.
export class StreetDetails extends Group {
  readonly surfaces = new Map<number, SurfaceGrid>()
  private parcels = new Map<number, Mesh>()
  private doorsByTile = new Map<number, Door[]>()
  private kit?: City
  private origin = -Infinity
  constructor(
    private plan: StreetPlan,
    private facade: ShaderMaterial,
    private reach = 2,
  ) {
    super()
  }

  update(x: number, z: number) {
    const u = Math.floor(x / blockSize),
      v = Math.floor(z / blockSize),
      key = u * 512 + v
    if (this.origin === key) return
    this.origin = key
    if (!this.kit) {
      this.kit = new City()
      this.kit.details = true
    }
    const kit = this.kit
    const keep = new Set<number>()
    for (let i = u - this.reach; i <= u + this.reach; i++)
      for (let j = v - this.reach; j <= v + this.reach; j++) {
        const id = i * 512 + j
        keep.add(id)
        if (this.parcels.has(id)) continue
        kit.seed(Math.imul(id, 15731) ^ 2137009)
        kit.walls = new Batch()
        const doors: Door[] = []
        for (const lot of this.plan.tile(i, j)) drawLot(kit, lot, this.plan, doors)
        // Add dedicated glowing landmark portals lying in this tile.
        for (const ld of landmarkDoors) {
          if (Math.floor(ld.x / blockSize) === i && Math.floor(ld.z / blockSize) === j) {
            const angle = Math.atan2(-ld.nx, ld.nz)
            drawThreshold(new Plot(kit, ld.x, ld.z, angle), 0, ld.accentHex, 2.8)
            doors.push(ld)
          }
        }
        const mesh = new Mesh(kit.walls.geometry(), this.facade)
        this.surfaces.set(id, new SurfaceGrid(mesh.geometry, true))
        mesh.renderOrder = -1
        this.parcels.set(id, mesh)
        this.doorsByTile.set(id, doors)
        this.add(mesh)
      }
    for (const [id, mesh] of this.parcels)
      if (!keep.has(id)) {
        this.remove(mesh)
        mesh.geometry.dispose()
        this.parcels.delete(id)
        this.surfaces.delete(id)
        this.doorsByTile.delete(id)
      }
  }

  nearbyDoors(x: number, z: number, radius: number): Door[] {
    const out: Door[] = []
    const r2 = radius * radius
    for (const list of this.doorsByTile.values()) {
      for (const d of list) {
        const dx = d.x - x,
          dz = d.z - z
        if (dx * dx + dz * dz <= r2) out.push(d)
      }
    }
    return out
  }

  nearestDoor(x: number, z: number, maxDist = 4.8): Door | undefined {
    let best: Door | undefined
    let bestScore = Infinity
    for (const d of this.nearbyDoors(x, z, maxDist + 2)) {
      const dx = x - d.x,
        dz = z - d.z
      const dist = Math.hypot(dx, dz)
      const inFront = dx * d.nx + dz * d.nz
      if (dist > (d.isLandmark ? maxDist + 2.2 : maxDist) || inFront < -0.2) continue
      const score = dist - (d.isLandmark ? 1.8 : 0)
      if (score < bestScore) {
        bestScore = score
        best = d
      }
    }
    return best
  }

  dispose() {
    for (const mesh of this.parcels.values()) mesh.geometry.dispose()
    this.parcels.clear()
    this.surfaces.clear()
    this.doorsByTile.clear()
    this.clear()
    this.origin = -Infinity
    this.kit = undefined
  }
}
