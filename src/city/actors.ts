import {
  BufferAttribute,
  DynamicDrawUsage,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  ShaderMaterial,
  Vector3,
  type IUniform,
} from 'three'
import { Batch, rgb, TAU, type Point } from './geometry'
import { blockSize, streetAngles, streetGrid, type StreetPlan } from './streets'
import type { Highway } from './transport'
import { actorFragment, actorVertex } from './shaders'

// Role codes consumed by actorFragment:
// 0 = shaded fixed color, 1 = shaded * primary, 2 = shaded * accent,
// 3 = emissive fixed color, 4 = emissive * accent, 5 = emissive brake light, 6 = strobe light
const FIXED = 0
const PRIMARY = 1
const ACCENT = 2
const GLOW = 3
const GLOW_ACCENT = 4
const BRAKE = 5
const STROBE = 6

// Part codes consumed by actorVertex for procedural articulation:
const BODY = 0
const LEG_L = 1
const LEG_R = 2
const ARM_L = 3
const ARM_R = 4
const HEAD = 5
const HOVER = 6
const WHEEL = 7

type V3 = [number, number, number]

class ModelBuilder {
  private pos: number[] = []
  private norm: number[] = []
  private col: number[] = []
  private meta: number[] = []
  private idx: number[] = []
  private count = 0

  quad(a: V3, b: V3, c: V3, d: V3, hex: number, role: number, part: number, gain = 1) {
    const ux = b[0] - a[0],
      uy = b[1] - a[1],
      uz = b[2] - a[2]
    const vx = c[0] - a[0],
      vy = c[1] - a[1],
      vz = c[2] - a[2]
    let nx = uy * vz - uz * vy,
      ny = uz * vx - ux * vz,
      nz = ux * vy - uy * vx
    const len = Math.hypot(nx, ny, nz) || 1
    nx /= len
    ny /= len
    nz /= len
    const [r, g, bl] = rgb(hex)
    const m = gain / 255
    const base = this.count
    for (const p of [a, b, c, d]) {
      this.pos.push(p[0], p[1], p[2])
      this.norm.push(nx, ny, nz)
      this.col.push(r * m, g * m, bl * m)
      this.meta.push(role, part)
    }
    this.idx.push(base, base + 1, base + 2, base, base + 2, base + 3)
    this.count += 4
  }

  // Tapered box with independent bottom and top extents; guarantees outward CCW winding.
  taper(
    bx0: number,
    bx1: number,
    bz0: number,
    bz1: number,
    y0: number,
    y1: number,
    tx0: number,
    tx1: number,
    tz0: number,
    tz1: number,
    hex: number,
    role = FIXED,
    part = BODY,
    gain = 1,
    bottom = true,
  ) {
    const b0: V3 = [bx0, y0, bz1],
      b1: V3 = [bx1, y0, bz1],
      b2: V3 = [bx1, y0, bz0],
      b3: V3 = [bx0, y0, bz0]
    const t0: V3 = [tx0, y1, tz1],
      t1: V3 = [tx1, y1, tz1],
      t2: V3 = [tx1, y1, tz0],
      t3: V3 = [tx0, y1, tz0]
    this.quad(b0, b1, t1, t0, hex, role, part, gain) // +Z (rear)
    this.quad(b1, b2, t2, t1, hex, role, part, gain) // +X (right)
    this.quad(b2, b3, t3, t2, hex, role, part, gain) // -Z (front)
    this.quad(b3, b0, t0, t3, hex, role, part, gain) // -X (left)
    this.quad(t0, t1, t2, t3, hex, role, part, gain) // +Y (top)
    if (bottom) this.quad(b3, b2, b1, b0, hex, role, part, gain) // -Y (bottom)
  }

  box(
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number,
    hex: number,
    role = FIXED,
    part = BODY,
    gain = 1,
    bottom = true,
  ) {
    this.taper(x0, x1, z0, z1, y0, y1, x0, x1, z0, z1, hex, role, part, gain, bottom)
  }

  // Horizontal cylinder aligned along X axis (used for vehicle wheels).
  wheel(cx: number, cy: number, cz: number, r: number, w: number, sides = 10) {
    const x0 = cx - w / 2,
      x1 = cx + w / 2
    const hr = r * 0.52
    for (let i = 0; i < sides; i++) {
      const a0 = (i * TAU) / sides,
        a1 = ((i + 1) * TAU) / sides
      const c0 = Math.cos(a0),
        s0 = Math.sin(a0),
        c1 = Math.cos(a1),
        s1 = Math.sin(a1)
      // Tire tread
      this.quad(
        [x0, cy + s0 * r, cz + c0 * r],
        [x1, cy + s0 * r, cz + c0 * r],
        [x1, cy + s1 * r, cz + c1 * r],
        [x0, cy + s1 * r, cz + c1 * r],
        0x141923,
        FIXED,
        WHEEL,
      )
      // Outer sidewall + glowing rim ring
      this.quad(
        [x1, cy + s0 * hr, cz + c0 * hr],
        [x1, cy + s1 * hr, cz + c1 * hr],
        [x1, cy + s1 * r, cz + c1 * r],
        [x1, cy + s0 * r, cz + c0 * r],
        0x1b2330,
        FIXED,
        WHEEL,
      )
      this.quad(
        [x1, cy, cz],
        [x1, cy + s1 * hr, cz + c1 * hr],
        [x1, cy + s0 * hr, cz + c0 * hr],
        [x1, cy, cz],
        0x4d627a,
        i % 2 === 0 ? GLOW_ACCENT : FIXED,
        WHEEL,
        i % 2 === 0 ? 0.85 : 1,
      )
      // Inner sidewall
      this.quad(
        [x0, cy + s1 * hr, cz + c1 * hr],
        [x0, cy + s0 * hr, cz + c0 * hr],
        [x0, cy + s0 * r, cz + c0 * r],
        [x0, cy + s1 * r, cz + c1 * r],
        0x1b2330,
        FIXED,
        WHEEL,
      )
      this.quad(
        [x0, cy, cz],
        [x0, cy + s0 * hr, cz + c0 * hr],
        [x0, cy + s1 * hr, cz + c1 * hr],
        [x0, cy, cz],
        0x4d627a,
        i % 2 === 0 ? GLOW_ACCENT : FIXED,
        WHEEL,
        i % 2 === 0 ? 0.85 : 1,
      )
    }
  }

  build(capacity: number) {
    const geom = new InstancedBufferGeometry()
    geom.setAttribute('position', new BufferAttribute(new Float32Array(this.pos), 3))
    geom.setAttribute('normal', new BufferAttribute(new Float32Array(this.norm), 3))
    geom.setAttribute('color', new BufferAttribute(new Float32Array(this.col), 3))
    geom.setAttribute('meta', new BufferAttribute(new Float32Array(this.meta), 2))
    geom.setIndex(this.idx)
    const pose = new InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(DynamicDrawUsage)
    const primary = new InstancedBufferAttribute(new Float32Array(capacity * 3), 3).setUsage(DynamicDrawUsage)
    const accent = new InstancedBufferAttribute(new Float32Array(capacity * 3), 3).setUsage(DynamicDrawUsage)
    const anim = new InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(DynamicDrawUsage)
    geom.setAttribute('aPose', pose)
    geom.setAttribute('aPrimary', primary)
    geom.setAttribute('aAccent', accent)
    geom.setAttribute('aAnim', anim)
    geom.instanceCount = 0
    return { geom, pose, primary, accent, anim, capacity }
  }
}

function buildHuman(withUmbrella: boolean, variant: number) {
  const m = new ModelBuilder()
  const coat = variant === 1 ? 0x9fb2c9 : variant === 2 ? 0x8ea6c4 : 0xf2f6ff
  const skin = variant === 1 ? 0xe8bda0 : variant === 2 ? 0xc79a7e : 0xe0b092
  const trouser = variant === 1 ? 0x242a38 : variant === 2 ? 0x1a2130 : 0x202c42
  const shoe = variant === 2 ? 0x2a3850 : 0x161d2b

  // ---- Legs: boots with sole, toe cap, laces, ankle cuff, knee pad & trouser creases.
  for (const [s, part] of [
    [-1, LEG_L],
    [1, LEG_R],
  ] as const) {
    const cx = s * 0.105
    // Outsole + heel block
    m.box(cx - 0.072, 0, -0.142, cx + 0.072, 0.032, 0.095, 0x0b1018, FIXED, part, 1, true)
    m.box(cx - 0.066, 0.03, 0.032, cx + 0.066, 0.052, 0.095, 0x1d2838, FIXED, part, 1, false)
    // Boot upper & toe cap
    m.taper(
      cx - 0.068,
      cx + 0.068,
      -0.135,
      0.09,
      0.04,
      0.14,
      cx - 0.062,
      cx + 0.062,
      -0.09,
      0.075,
      shoe,
      FIXED,
      part,
    )
    m.taper(
      cx - 0.064,
      cx + 0.064,
      -0.095,
      0.078,
      0.13,
      0.3,
      cx - 0.058,
      cx + 0.058,
      -0.072,
      0.068,
      shoe,
      FIXED,
      part,
    )
    // Laces & cuff
    for (let f = 0; f < 3; f++)
      m.box(
        cx - 0.038,
        0.14 + f * 0.055,
        -0.082,
        cx + 0.038,
        0.148 + f * 0.055,
        -0.072,
        0xcbd7e6,
        FIXED,
        part,
        0.9,
        false,
      )
    m.box(
      cx - 0.071,
      0.285,
      -0.08,
      cx + 0.071,
      0.312,
      0.073,
      variant === 1 ? 0x6f4a2c : 0x2a3a52,
      FIXED,
      part,
      1,
      false,
    )
    // Glowing boot accent strip
    m.box(cx - 0.073, 0.055, -0.144, cx + 0.073, 0.085, -0.135, 0xffffff, GLOW_ACCENT, part, 0.6, false)
    // Trousers with crease + knee reinforcement
    m.taper(
      cx - 0.066,
      cx + 0.066,
      -0.072,
      0.072,
      0.3,
      0.6,
      cx - 0.078,
      cx + 0.078,
      -0.082,
      0.082,
      trouser,
      FIXED,
      part,
    )
    m.taper(
      cx - 0.078,
      cx + 0.078,
      -0.082,
      0.082,
      0.6,
      0.88,
      cx - 0.088,
      cx + 0.088,
      -0.095,
      0.095,
      trouser,
      FIXED,
      part,
    )
    m.box(
      cx - 0.074,
      0.535,
      -0.086,
      cx + 0.074,
      0.585,
      0.086,
      variant === 2 ? 0x31445e : 0x1a2334,
      FIXED,
      part,
      0.95,
      false,
    )
    m.box(cx - 0.02, 0.34, 0.078, cx + 0.02, 0.55, 0.088, 0x000000, FIXED, part, 0.4, false)
    m.box(cx - 0.079, 0.58, -0.084, cx + 0.079, 0.592, 0.084, 0x5e7594, FIXED, part, 0.8, false)
    // Thigh holster / utility strap (outer leg)
    m.box(cx + s * 0.072 - 0.012, 0.62, -0.04, cx + s * 0.072 + 0.028, 0.81, 0.055, 0x111925, FIXED, part, 1, false)
    m.box(
      cx + s * 0.082 - 0.01,
      0.72,
      -0.045,
      cx + s * 0.082 + 0.018,
      0.735,
      0.06,
      0xffffff,
      GLOW_ACCENT,
      part,
      0.75,
      false,
    )
    if (variant === 2) {
      // Tech leggings beneath cropped trousers
      m.box(cx - 0.056, 0.3, -0.064, cx + 0.056, 0.44, 0.064, 0x13202e, FIXED, part, 1, false)
      m.box(cx - 0.057, 0.34, -0.066, cx + 0.057, 0.352, 0.066, 0x2effb7, GLOW_ACCENT, part, 0.55, false)
    }
  }

  // ---- Hips / belt with buckle, pouches and hanging chains.
  m.taper(-0.155, 0.155, -0.085, 0.085, 0.84, 1.0, -0.168, 0.168, -0.092, 0.092, trouser, FIXED, BODY)
  m.box(-0.18, 0.95, -0.098, 0.18, 1.02, 0.1, 0x121a27, FIXED, BODY)
  m.box(-0.045, 0.955, -0.104, 0.045, 1.0, -0.097, 0x8ba3c0, FIXED, BODY, 1.2)
  m.box(-0.05, 0.963, -0.108, 0.05, 0.992, -0.103, 0xffffff, GLOW_ACCENT, BODY, 0.9, false)
  // Hip pouches + mag cells
  m.box(-0.2, 0.9, -0.045, -0.145, 0.985, 0.06, 0x1b2638, FIXED, BODY)
  m.box(-0.198, 0.912, -0.048, -0.147, 0.926, 0.062, 0xffffff, GLOW_ACCENT, BODY, 0.7, false)
  m.box(0.145, 0.9, -0.045, 0.2, 0.985, 0.06, 0x1b2638, FIXED, BODY)
  m.box(0.147, 0.912, -0.048, 0.198, 0.926, 0.062, 0xffffff, GLOW_ACCENT, BODY, 0.7, false)
  // Hanging chain loop
  for (let c = 0; c < 4; c++)
    m.box(
      0.07 + c * 0.026,
      0.87 - c * 0.02,
      0.088,
      0.088 + c * 0.026,
      0.886 - c * 0.02,
      0.096,
      0xaebfd2,
      FIXED,
      BODY,
      0.8,
      false,
    )

  // ---- Torso: layered jacket / long coat / hoodie with seams, lapels, pockets & buttons.
  if (variant === 1) {
    // Long flared coat with split tails
    m.taper(-0.2, 0.2, -0.11, 0.115, 0.34, 0.95, -0.17, 0.17, -0.105, 0.11, coat, PRIMARY, BODY)
    m.taper(-0.17, 0.17, -0.105, 0.11, 0.95, 1.38, -0.235, 0.235, -0.118, 0.12, coat, PRIMARY, BODY)
    m.box(-0.19, 1.36, -0.12, 0.19, 1.41, 0.122, 0x7d90a8, FIXED, BODY)
    // Lapels + inner shirt & tie
    for (const s of [-1, 1])
      m.taper(
        s * 0.02,
        s * 0.14,
        -0.128,
        -0.108,
        1.05,
        1.36,
        s * 0.02,
        s * 0.19,
        -0.138,
        -0.108,
        0xcfe0f2,
        FIXED,
        BODY,
        1.15,
      )
    m.taper(-0.055, 0.055, -0.118, -0.1, 1.08, 1.35, -0.075, 0.075, -0.128, -0.1, 0xf4f8ff, FIXED, BODY)
    m.box(-0.022, 1.14, -0.135, 0.022, 1.34, -0.12, 0x8e1426, FIXED, BODY, 1.05, false)
    // Coat pocket flaps & buttons
    for (const s of [-1, 1]) {
      m.box(s * 0.1, 0.82, -0.125, s * 0.23, 0.9, -0.105, 0x8fa2b8, FIXED, BODY, 1.05, false)
      m.box(s * 0.15 - 0.012, 1.02, -0.128, s * 0.15 + 0.012, 1.04, -0.112, 0xd6e4f4, FIXED, BODY, 1.1, false)
    }
    // Scarf wrapped around neck with trailing end
    m.taper(-0.14, 0.14, -0.11, 0.12, 1.4, 1.5, -0.15, 0.15, -0.1, 0.13, 0x8e2438, ACCENT, BODY, 1.05)
    m.taper(-0.05, 0.05, -0.145, -0.115, 1.05, 1.42, -0.07, 0.07, -0.16, -0.115, 0x8e2438, ACCENT, BODY)
  } else if (variant === 2) {
    // Cropped tech vest over hoodie
    m.taper(-0.185, 0.185, -0.115, 0.115, 0.86, 1.36, -0.225, 0.225, -0.12, 0.12, coat, PRIMARY, BODY)
    m.taper(-0.225, 0.225, -0.12, 0.12, 1.36, 1.425, -0.155, 0.155, -0.09, 0.1, 0xdce8f7, PRIMARY, BODY)
    // Hood bunched behind neck
    m.taper(-0.15, 0.15, 0.08, 0.2, 1.32, 1.5, -0.16, 0.16, 0.06, 0.23, 0x6c809c, FIXED, BODY)
    m.box(-0.09, 1.45, 0.18, 0.09, 1.5, 0.215, 0x8ea4bd, FIXED, BODY, 0.9, false)
    // Kangaroo pocket + drawstrings
    m.box(-0.15, 0.98, -0.126, 0.15, 1.14, -0.11, 0x7c90ab, FIXED, BODY)
    for (const s of [-1, 1]) m.box(s * 0.05, 1.18, -0.135, s * 0.06, 1.35, -0.124, 0xe8f0fa, FIXED, BODY, 1, false)
    // Cropped vest panels with neon edge
    m.box(-0.21, 1.1, -0.132, -0.09, 1.33, -0.115, 0x22303f, FIXED, BODY)
    m.box(0.09, 1.1, -0.132, 0.21, 1.33, -0.115, 0x22303f, FIXED, BODY)
    m.box(-0.21, 1.09, -0.135, -0.09, 1.1, -0.118, 0x2effb7, GLOW_ACCENT, BODY, 0.8, false)
    m.box(0.09, 1.09, -0.135, 0.21, 1.1, -0.118, 0x2effb7, GLOW_ACCENT, BODY, 0.8, false)
  } else {
    // Tailored techwear jacket with panelled shell
    m.taper(-0.19, 0.19, -0.115, 0.12, 0.72, 1.05, -0.175, 0.175, -0.11, 0.115, coat, PRIMARY, BODY)
    m.taper(-0.175, 0.175, -0.11, 0.115, 1.05, 1.36, -0.225, 0.225, -0.115, 0.12, coat, PRIMARY, BODY)
    m.taper(-0.225, 0.225, -0.115, 0.12, 1.36, 1.43, -0.15, 0.15, -0.09, 0.1, 0xe4edff, PRIMARY, BODY)
    // Panel seams & chest zipper with teeth
    for (const s of [-1, 1]) {
      m.box(s * 0.1 - 0.006, 0.78, -0.121, s * 0.1 + 0.006, 1.34, -0.112, 0x9ab0c9, FIXED, BODY, 0.85, false)
      m.box(s * 0.148, 1.11, -0.126, s * 0.19, 1.15, -0.116, 0x2a3b50, FIXED, BODY, 1, false)
      // Chest pocket flap
      m.box(s * 0.075, 1.16, -0.127, s * 0.175, 1.27, -0.114, 0x9fb6cd, FIXED, BODY, 1.05, false)
    }
    for (let z = 0; z < 7; z++)
      m.box(-0.008, 0.94 + z * 0.055, -0.128, 0.008, 0.965 + z * 0.055, -0.119, 0xd8e6f5, FIXED, BODY, 1, false)
    // Shoulder pads
    for (const s of [-1, 1]) m.box(s * 0.14, 1.33, -0.108, s * 0.235, 1.4, 0.11, 0x2a3a50, FIXED, BODY, 1.05, false)
    // Chest harness strap
    m.box(-0.23, 1.2, -0.132, 0.23, 1.245, -0.118, 0x1a2334, FIXED, BODY, 1, false)
    m.box(-0.05, 1.2, -0.138, 0.05, 1.245, -0.13, 0xffffff, GLOW_ACCENT, BODY, 0.95, false)
  }
  // High collar for all variants + neck cyber implant
  m.taper(
    -0.13,
    0.13,
    -0.078,
    0.1,
    1.4,
    1.5,
    -0.15,
    0.15,
    -0.062,
    0.122,
    variant === 1 ? 0x22303f : 0xc9d9ec,
    FIXED,
    BODY,
  )
  m.box(-0.05, 1.44, -0.062, 0.05, 1.475, -0.048, 0x2effb7, GLOW_ACCENT, BODY, 0.8, false)

  // ---- Backpack with straps, buckles & glowing charge tube.
  if (variant !== 1) {
    m.taper(-0.125, 0.125, 0.112, 0.208, 1.0, 1.31, -0.105, 0.105, 0.112, 0.19, 0x1f2b40, FIXED, BODY)
    m.box(-0.09, 1.05, 0.205, -0.02, 1.26, 0.218, 0x2a3850, FIXED, BODY, 1, false)
    m.box(-0.078, 1.08, 0.219, -0.032, 1.23, 0.224, 0xffffff, GLOW_ACCENT, BODY, 0.95, false)
    m.box(-0.075, 1.278, 0.185, 0.075, 1.292, 0.2, 0x8ea4bd, FIXED, BODY, 1, false)
    for (const s of [-1, 1]) {
      m.box(s * 0.07, 1.31, 0.06, s * 0.115, 1.36, 0.11, 0x2b3a51, FIXED, BODY, 1, false)
      m.box(s * 0.135, 1.02, -0.085, s * 0.165, 1.36, 0.06, 0x172233, FIXED, BODY, 1, false)
    }
  } else {
    // Leather shoulder satchel + long strap
    m.taper(-0.24, -0.09, 0.08, 0.2, 0.72, 0.98, -0.235, -0.085, 0.09, 0.19, 0x5a3d2a, FIXED, BODY)
    m.box(-0.235, 0.92, 0.195, -0.09, 0.945, 0.21, 0xd9b48b, FIXED, BODY, 1, false)
    m.box(-0.225, 0.96, -0.09, -0.2, 1.38, -0.07, 0x3f2b1e, FIXED, BODY, 1, false)
    m.box(-0.23, 1.12, -0.095, -0.195, 1.14, -0.075, 0xd9b48b, FIXED, BODY, 1, false)
  }

  // ---- Arms with cuffs, elbow pads, wrist display and detailed hands (palm + fingers + thumb).
  const hand = (s: number, part: number, y: number, cyber: boolean) => {
    const hx = s * 0.255
    const hc = cyber ? 0x8b98a8 : skin
    // Palm
    m.box(hx - 0.038, y - 0.085, -0.048, hx + 0.038, y - 0.005, 0.04, hc, FIXED, part)
    // Four fingers curled slightly (two segments each)
    for (let f = 0; f < 4; f++) {
      const fx = hx - 0.03 + f * 0.019
      m.box(fx - 0.007, y - 0.122, -0.052, fx + 0.007, y - 0.082, -0.005, hc, FIXED, part)
      m.box(fx - 0.006, y - 0.138, -0.058, fx + 0.006, y - 0.118, -0.012, hc, FIXED, part)
      if (cyber && f % 2 === 0)
        m.box(
          fx - 0.0065,
          y - 0.126,
          -0.056,
          fx + 0.0065,
          y - 0.12,
          -0.05,
          0xffffff,
          GLOW_ACCENT,
          part,
          0.75,
          false,
        )
    }
    // Thumb
    m.box(hx - s * 0.045, y - 0.096, -0.03, hx - s * 0.016, y - 0.052, 0.014, hc, FIXED, part)
    // Knuckle guard / wrist screen
    m.box(
      hx - 0.042,
      y - 0.026,
      -0.052,
      hx + 0.042,
      y + 0.012,
      0.044,
      cyber ? 0x4b5a6b : 0x27374d,
      FIXED,
      part,
      1.1,
    )
    m.box(hx - 0.028, y - 0.006, -0.056, hx + 0.028, y + 0.006, -0.05, 0xffffff, GLOW_ACCENT, part, 0.9, false)
  }

  const arm = (s: number, upper: number, cyber: boolean) => {
    const cx = s * 0.255
    const sleeve = cyber ? 0x1a2534 : coat
    // Upper arm (shoulder to elbow)
    m.taper(
      cx - 0.058,
      cx + 0.058,
      -0.064,
      0.064,
      1.03,
      1.37,
      s * 0.195,
      s * 0.305,
      -0.076,
      0.076,
      sleeve,
      cyber ? FIXED : PRIMARY,
      upper,
    )
    // Deltoid cap
    m.taper(
      s * 0.15,
      s * 0.31,
      -0.078,
      0.078,
      1.3,
      1.395,
      s * 0.17,
      s * 0.29,
      -0.062,
      0.064,
      sleeve,
      cyber ? FIXED : PRIMARY,
      upper,
    )
    // Forearm (elbow to wrist) — slight taper
    m.taper(
      cx - 0.052,
      cx + 0.052,
      -0.055,
      0.055,
      0.82,
      1.04,
      cx - 0.06,
      cx + 0.06,
      -0.062,
      0.062,
      sleeve,
      cyber ? FIXED : PRIMARY,
      upper,
    )
    // Elbow pad + cuff
    m.box(cx - 0.055, 0.99, -0.062, cx + 0.055, 1.06, 0.062, cyber ? 0x394656 : 0x223148, FIXED, upper, 1.1, false)
    m.box(cx - 0.058, 0.83, -0.062, cx + 0.058, 0.858, 0.062, 0x223148, FIXED, upper, 1, false)
    m.box(
      cx - 0.059,
      0.835,
      -0.063,
      cx + 0.059,
      0.843,
      0.063,
      variant === 2 ? 0x2effb7 : 0xffffff,
      GLOW_ACCENT,
      upper,
      0.55,
      false,
    )
    // Neon seam on sleeve outer edge
    m.box(s * 0.31 - 0.01, 0.88, -0.04, s * 0.31 + 0.01, 1.34, -0.02, 0xffffff, GLOW_ACCENT, upper, 0.55, false)
    // Cybernetic banding
    if (cyber) {
      for (let b = 0; b < 4; b++)
        m.box(
          cx - 0.055,
          0.87 + b * 0.045,
          -0.058,
          cx + 0.055,
          0.885 + b * 0.045,
          0.058,
          0x66788b,
          FIXED,
          upper,
          1,
          false,
        )
      m.box(cx - 0.03, 0.95, -0.07, cx + 0.03, 0.965, -0.06, 0x2effb7, GLOW_ACCENT, upper, 1.2, false)
    }
    hand(s, upper, 0.78, cyber)
  }

  arm(-1, ARM_L, false)
  if (!withUmbrella) arm(1, ARM_R, variant === 2)
  if (withUmbrella) {
    // Right arm raised to hold the glowing umbrella shaft
    m.taper(0.2, 0.31, -0.11, 0.058, 1.12, 1.38, 0.19, 0.3, -0.078, 0.078, coat, PRIMARY, BODY)
    m.taper(0.21, 0.29, -0.075, 0.07, 0.92, 1.17, 0.21, 0.295, -0.08, 0.075, coat, PRIMARY, BODY)
    m.box(0.225, 0.9, -0.06, 0.28, 0.97, 0.05, skin, FIXED, BODY)
    hand(1, BODY, 1.02, variant === 2)
    const ux = 0.255,
      uz = -0.19
    m.box(ux - 0.014, 1.08, uz - 0.014, ux + 0.014, 2.24, uz + 0.014, 0xffffff, GLOW_ACCENT, BODY, 1.5)
    m.box(ux - 0.032, 1.98, uz - 0.032, ux + 0.032, 2.02, uz + 0.032, 0x8ea4bd, FIXED, BODY, 1.2, false)
    const cx = 0.08,
      cz = -0.1,
      r = 0.64,
      rMid = 0.38,
      rTop = 0.06,
      rimY = 1.98,
      midY = 2.18,
      topY = 2.3
    const sides = 8
    for (let i = 0; i < sides; i++) {
      const a0 = (i * TAU) / sides,
        a1 = ((i + 1) * TAU) / sides
      const c0 = Math.cos(a0),
        s0 = Math.sin(a0),
        c1 = Math.cos(a1),
        s1 = Math.sin(a1)
      const p0: V3 = [cx + c0 * r, rimY, cz + s0 * r]
      const p1: V3 = [cx + c1 * r, rimY, cz + s1 * r]
      const m0: V3 = [cx + c0 * rMid, midY, cz + s0 * rMid]
      const m1: V3 = [cx + c1 * rMid, midY, cz + s1 * rMid]
      const t0: V3 = [cx + c0 * rTop, topY, cz + s0 * rTop]
      const t1: V3 = [cx + c1 * rTop, topY, cz + s1 * rTop]
      m.quad(p0, p1, m1, m0, 0x3b506e, ACCENT, BODY, 0.85)
      m.quad(m0, m1, t1, t0, 0x4b6485, ACCENT, BODY, 0.95)
      m.quad(p1, p0, m0, m1, 0x5d7698, ACCENT, BODY, 0.72)
      m.quad(m1, m0, t0, t1, 0x6b88ab, ACCENT, BODY, 0.85)
      const q0: V3 = [p0[0], rimY - 0.04, p0[2]]
      const q1: V3 = [p1[0], rimY - 0.04, p1[2]]
      m.quad(q0, q1, p1, p0, 0xffffff, GLOW_ACCENT, BODY, 1.55)
      m.quad(q1, q0, p0, p1, 0xffffff, GLOW_ACCENT, BODY, 1.35)
    }
  }

  // ---- Neck & head: jaw, cheekbones, nose, lips, ears, eyes, brows, cyber cheek plate.
  m.box(-0.046, 1.43, -0.046, 0.046, 1.52, 0.046, skin, FIXED, HEAD)
  // Jaw
  m.taper(-0.082, 0.082, -0.088, 0.082, 1.49, 1.555, -0.07, 0.07, -0.072, 0.074, skin, FIXED, HEAD)
  // Skull
  m.taper(-0.088, 0.088, -0.096, 0.09, 1.555, 1.63, -0.106, 0.106, -0.11, 0.104, skin, FIXED, HEAD)
  m.taper(-0.106, 0.106, -0.11, 0.104, 1.63, 1.71, -0.088, 0.088, -0.094, 0.096, skin, FIXED, HEAD)
  // Nose & brow ridge
  m.taper(-0.019, 0.019, -0.132, -0.108, 1.6, 1.62, -0.014, 0.014, -0.148, -0.112, skin, FIXED, HEAD)
  m.box(-0.074, 1.646, -0.118, 0.074, 1.664, -0.11, variant === 1 ? 0x6d4a3a : 0x2a2026, FIXED, HEAD, 0.9, false)
  // Eyes (dark sclera, accent iris glow)
  for (const s of [-1, 1]) {
    m.box(s * 0.036 - 0.021, 1.626, -0.122, s * 0.036 + 0.021, 1.642, -0.114, 0xeae3d8, FIXED, HEAD, 1, false)
    m.box(s * 0.036 - 0.009, 1.629, -0.126, s * 0.036 + 0.009, 1.639, -0.12, 0x212936, FIXED, HEAD, 1, false)
    m.box(s * 0.036 - 0.004, 1.632, -0.128, s * 0.036 + 0.004, 1.637, -0.124, 0xffffff, ACCENT, HEAD, 0.9, false)
    // Ears with earring
    m.box(s * 0.104, 1.585, -0.026, s * 0.122, 1.64, 0.026, skin, FIXED, HEAD, 0.95)
    m.box(
      s * 0.108,
      1.56,
      -0.008,
      s * 0.118,
      1.578,
      0.008,
      s < 0 ? 0xffffff : 0xd7e4f2,
      s < 0 ? GLOW_ACCENT : FIXED,
      HEAD,
      0.8,
      false,
    )
  }
  // Lips
  m.box(-0.038, 1.552, -0.126, 0.038, 1.566, -0.112, variant === 1 ? 0x9c4a52 : 0xa4545e, FIXED, HEAD, 0.95, false)
  // Cyber cheek plate + jaw implant
  if (variant !== 1) m.box(0.062, 1.545, -0.104, 0.101, 1.612, -0.085, 0x2c3d52, FIXED, HEAD, 1.15)
  m.box(-0.03, 1.52, -0.09, 0.02, 1.535, -0.072, 0xffffff, GLOW_ACCENT, HEAD, 0.8, false)

  // ---- Hair / headwear variants
  if (variant === 1) {
    // Wide-brim hat + long hair + ponytail
    m.box(-0.17, 1.685, -0.17, 0.17, 1.7, 0.17, 0x1a2232, FIXED, HEAD)
    m.taper(-0.11, 0.11, -0.11, 0.11, 1.69, 1.8, -0.078, 0.078, -0.08, 0.082, 0x1a2232, FIXED, HEAD)
    m.box(-0.112, 1.775, -0.114, 0.112, 1.787, 0.112, 0x35455f, FIXED, HEAD, 1, false)
    m.taper(-0.118, 0.118, -0.112, 0.125, 1.62, 1.7, -0.094, 0.094, -0.09, 0.108, 0x2b1f24, FIXED, HEAD)
    m.taper(-0.075, 0.075, 0.1, 0.15, 1.25, 1.66, -0.05, 0.05, 0.11, 0.17, 0x2b1f24, FIXED, HEAD)
    m.box(-0.085, 1.585, -0.118, 0.085, 1.6, 0.118, 0x1b2739, FIXED, HEAD, 0.9, false)
  } else if (variant === 2) {
    // Shaved side + high mohawk + headphones
    m.taper(-0.108, 0.108, -0.11, 0.106, 1.63, 1.72, -0.094, 0.094, -0.096, 0.098, 0x1a2130, FIXED, HEAD)
    for (let s = 0; s < 5; s++)
      m.box(
        -0.018,
        1.76 + s * 0.028,
        -0.055 + s * 0.024,
        0.018,
        1.792 + s * 0.028,
        0.02 + s * 0.028,
        s % 2 ? 0xc02a55 : 0x1a2130,
        FIXED,
        HEAD,
        1.1,
      )
    for (const s of [-1, 1]) {
      m.box(s * 0.108, 1.575, -0.05, s * 0.135, 1.675, 0.055, 0x1a2231, FIXED, HEAD)
      m.box(s * 0.134, 1.6, -0.02, s * 0.142, 1.65, 0.03, 0x2effb7, GLOW_ACCENT, HEAD, 1.2, false)
    }
    // Headphone band
    m.taper(-0.115, 0.115, -0.03, 0.05, 1.72, 1.75, -0.13, 0.13, -0.02, 0.06, 0x243247, FIXED, HEAD)
  } else {
    // Asymmetric bob + glowing visor band + cap brim
    m.taper(-0.115, 0.115, -0.115, 0.122, 1.62, 1.72, -0.09, 0.09, -0.088, 0.102, 0x181d2e, FIXED, HEAD)
    m.taper(-0.118, 0.118, 0.02, 0.13, 1.48, 1.66, -0.098, 0.098, 0.03, 0.138, 0x181d2e, FIXED, HEAD)
    m.box(-0.12, 1.6, -0.102, 0.12, 1.628, 0.126, 0x181d2e, FIXED, HEAD)
    m.box(-0.1, 1.585, -0.128, 0.1, 1.628, -0.108, 0xffffff, GLOW_ACCENT, HEAD, 1.6)
    m.box(-0.105, 1.63, -0.112, 0.105, 1.638, -0.1, 0x2a3a52, FIXED, HEAD, 1, false)
    m.box(-0.09, 1.7, -0.12, 0.09, 1.712, -0.08, 0x2a3a52, FIXED, HEAD, 1, false)
  }
  // Antenna / mic boom for some variants
  m.box(0.112, 1.6, -0.03, 0.126, 1.612, 0.05, 0x8ea4bd, FIXED, HEAD, 1, false)
  m.box(0.118, 1.585, -0.06, 0.128, 1.6, -0.04, 0xffffff, GLOW_ACCENT, HEAD, 0.85, false)
  return m
}

function buildFarHuman() {
  const m = new ModelBuilder()
  const skin = 0xd8a98a
  // Distant passers-by need only a readable silhouette and the signature glowing visor.
  for (const [s, part] of [
    [-1, LEG_L],
    [1, LEG_R],
  ] as const) {
    const cx = s * 0.1
    m.box(cx - 0.07, 0, -0.09, cx + 0.07, 0.86, 0.08, 0x222c3c, FIXED, part, 1, false)
  }
  m.taper(-0.17, 0.17, -0.1, 0.11, 0.84, 1.38, -0.24, 0.24, -0.11, 0.12, 0xffffff, PRIMARY, BODY)
  m.box(-0.075, 1.43, -0.06, 0.075, 1.53, 0.06, skin, FIXED, HEAD)
  m.taper(-0.09, 0.09, -0.1, 0.09, 1.52, 1.72, -0.1, 0.1, -0.105, 0.1, skin, FIXED, HEAD)
  m.box(-0.095, 1.64, -0.105, 0.095, 1.755, 0.105, 0x1a2130, FIXED, HEAD)
  m.box(-0.095, 1.6, -0.118, 0.095, 1.638, -0.1, 0xffffff, GLOW_ACCENT, HEAD, 1.6)
  for (const s of [-1, 1]) {
    m.taper(
      s * 0.16,
      s * 0.27,
      -0.06,
      0.06,
      0.82,
      1.37,
      s * 0.19,
      s * 0.3,
      -0.07,
      0.07,
      0xffffff,
      PRIMARY,
      s < 0 ? ARM_L : ARM_R,
    )
    m.box(s * 0.21 - 0.045, 0.75, -0.05, s * 0.21 + 0.045, 0.85, 0.05, skin, FIXED, s < 0 ? ARM_L : ARM_R)
  }
  return m
}

function buildCoupe() {
  const m = new ModelBuilder()
  // Wedge-shaped retro-futuristic cyberpunk sports coupe (forward = -Z)
  // Undercarriage & neon underglow
  m.box(-0.88, 0.16, -2.05, 0.88, 0.34, 2.02, 0x101622, FIXED, BODY)
  m.box(-0.92, 0.12, -1.55, 0.92, 0.16, 1.55, 0xffffff, GLOW_ACCENT, BODY, 1.15)
  // Lower widebody chassis (slightly narrower nose)
  m.taper(-0.96, 0.96, -2.14, 2.08, 0.3, 0.66, -0.92, 0.92, -2.04, 2.04, 0xffffff, PRIMARY, BODY)
  // Sculpted front hood sloping down toward -Z
  m.taper(-0.88, 0.88, -2.06, -0.45, 0.66, 0.78, -0.82, 0.82, -1.1, -0.42, 0xf2f6ff, PRIMARY, BODY)
  // Rear deck
  m.taper(-0.9, 0.9, 0.88, 2.04, 0.66, 0.84, -0.84, 0.84, 0.82, 1.98, 0xe8eeff, PRIMARY, BODY)
  // Cabin greenhouse (dark tinted glass)
  m.taper(-0.82, 0.82, -0.58, 1.15, 0.74, 1.18, -0.66, 0.66, 0.02, 0.78, 0x0b1a2e, FIXED, BODY)
  // Roof panel & dark hood intake vent + A-pillar trims
  m.box(-0.65, 1.17, 0.0, 0.65, 1.22, 0.8, 0xffffff, PRIMARY, BODY)
  m.box(-0.42, 0.73, -1.52, 0.42, 0.785, -0.95, 0x101826, FIXED, BODY)
  for (const s of [-1, 1]) {
    m.taper(
      s * 0.78 - 0.04,
      s * 0.78 + 0.04,
      -0.58,
      -0.46,
      0.74,
      1.18,
      s * 0.63 - 0.04,
      s * 0.63 + 0.04,
      0.0,
      0.1,
      0x182234,
      FIXED,
      BODY,
    )
    // Dark wheel-arch flares
    for (const sz of [-1.28, 1.24])
      m.box(s * 0.94 - 0.04, 0.28, sz - 0.4, s * 0.94 + 0.04, 0.62, sz + 0.4, 0x0f1520, FIXED, BODY)
  }
  // Subtle rear spoiler wing
  m.box(-0.86, 0.95, 1.84, 0.86, 0.99, 2.08, 0x1a2233, FIXED, BODY)
  for (const s of [-0.62, 0.62]) m.box(s - 0.03, 0.82, 1.88, s + 0.03, 0.96, 2.02, 0x1a2233, FIXED, BODY)
  // Side glowing trim line
  for (const s of [-1, 1]) {
    m.box(s * 0.935 - 0.02, 0.56, -1.75, s * 0.935 + 0.02, 0.6, 1.75, 0xffffff, GLOW_ACCENT, BODY, 0.9)
    // Side mirrors
    m.box(s * 0.84 - 0.06, 0.78, -0.35, s * 0.84 + 0.06, 0.86, -0.2, 0x182234, FIXED, BODY)
  }
  // Twin aggressive LED headlights (-Z front)
  for (const s of [-1, 1]) {
    m.box(s * 0.58 - 0.24, 0.48, -2.16, s * 0.58 + 0.24, 0.58, -2.08, 0xe8fbff, GLOW, BODY, 2.4)
    m.box(s * 0.58 - 0.2, 0.36, -2.16, s * 0.58 + 0.2, 0.4, -2.1, 0x6ce8ff, GLOW, BODY, 1.4)
  }
  // Dark front grille
  m.box(-0.34, 0.36, -2.16, 0.34, 0.54, -2.1, 0x0a101b, FIXED, BODY)
  // Full-width cyberpunk crimson taillight bar (+Z rear)
  m.box(-0.88, 0.58, 2.04, 0.88, 0.68, 2.11, 0xff1428, BRAKE, BODY, 2.3)
  m.box(-0.26, 0.42, 2.05, 0.26, 0.5, 2.1, 0xfff0b3, GLOW, BODY, 1.1) // license plate
  // 4 Wheels
  for (const sx of [-0.88, 0.88]) for (const sz of [-1.28, 1.24]) m.wheel(sx, 0.32, sz, 0.32, 0.26)
  return m
}

function buildVan() {
  const m = new ModelBuilder()
  // Futuristic boxy Tokyo cyber-taxi / delivery shuttle
  m.box(-0.86, 0.18, -1.9, 0.86, 0.36, 1.9, 0x121824, FIXED, BODY)
  m.taper(-0.92, 0.92, -1.98, 1.98, 0.34, 1.02, -0.92, 0.92, -1.94, 1.96, 0xffffff, PRIMARY, BODY)
  m.taper(-0.9, 0.9, -1.9, 1.94, 1.02, 1.76, -0.82, 0.82, -1.52, 1.84, 0xeef4ff, PRIMARY, BODY)
  // Wrap-around dark windshield & side windows
  m.box(-0.88, 1.08, -1.92, 0.88, 1.62, -1.48, 0x0c1e34, FIXED, BODY)
  for (const s of [-1, 1]) {
    m.box(s * 0.87 - 0.03, 1.12, -1.35, s * 0.87 + 0.03, 1.6, 1.48, 0x0c1e34, FIXED, BODY)
    // Bright glowing side stripe
    m.box(s * 0.925 - 0.015, 0.72, -1.8, s * 0.925 + 0.015, 0.84, 1.8, 0xffffff, GLOW_ACCENT, BODY, 1.05)
  }
  // Rear window
  m.box(-0.74, 1.15, 1.86, 0.74, 1.6, 1.96, 0x0c1e34, FIXED, BODY)
  // Glowing roof taxi/status beacon
  m.box(-0.34, 1.76, -0.45, 0.34, 1.94, -0.05, 0xffffff, GLOW_ACCENT, BODY, 1.9)
  // Headlights (-Z)
  for (const s of [-1, 1])
    m.box(s * 0.58 - 0.2, 0.58, -2.01, s * 0.58 + 0.2, 0.74, -1.94, 0xfff5d6, GLOW, BODY, 2.3)
  m.box(-0.36, 0.62, -2.01, 0.36, 0.67, -1.95, 0x8be9ff, GLOW, BODY, 1.3)
  // Vertical taillights (+Z)
  for (const s of [-1, 1])
    m.box(s * 0.76 - 0.09, 0.54, 1.95, s * 0.76 + 0.09, 1.04, 2.01, 0xff1628, BRAKE, BODY, 2.2)
  m.box(-0.62, 0.96, 1.95, 0.62, 1.02, 2.01, 0xff1e30, BRAKE, BODY, 1.8)
  for (const sx of [-0.84, 0.84]) for (const sz of [-1.22, 1.2]) m.wheel(sx, 0.33, sz, 0.33, 0.24)
  return m
}

function buildCruiser() {
  const m = new ModelBuilder()
  // Heavy armored corporate SUV / NCPD-style patrol cruiser
  m.box(-0.98, 0.22, -2.28, 0.98, 0.44, 2.26, 0x101724, FIXED, BODY)
  m.taper(-1.04, 1.04, -2.35, 2.32, 0.42, 1.02, -0.98, 0.98, -2.22, 2.24, 0xffffff, PRIMARY, BODY)
  // Angular armored cabin
  m.taper(-0.94, 0.94, -0.95, 1.92, 1.02, 1.62, -0.8, 0.8, -0.35, 1.62, 0x0d1b2d, FIXED, BODY)
  m.box(-0.81, 1.58, -0.36, 0.81, 1.66, 1.63, 0xffffff, PRIMARY, BODY)
  // Roof lightbar (strobes when extra > 1.5)
  m.box(-0.62, 1.66, -0.05, -0.06, 1.78, 0.25, 0xff1a3c, STROBE, BODY, 2.1)
  m.box(0.06, 1.66, -0.05, 0.62, 1.78, 0.25, 0x1be8ff, STROBE, BODY, 2.1)
  // Side armor stripes
  for (const s of [-1, 1])
    m.box(s * 1.01 - 0.02, 0.68, -2.0, s * 1.01 + 0.02, 0.74, 2.0, 0xffffff, GLOW_ACCENT, BODY, 0.95)
  // Quad headlights (-Z)
  for (const s of [-1, 1])
    m.box(s * 0.64 - 0.24, 0.68, -2.37, s * 0.64 + 0.24, 0.82, -2.3, 0xeafcff, GLOW, BODY, 2.4)
  // Rear lightbar (+Z)
  m.box(-0.92, 0.76, 2.28, 0.92, 0.88, 2.35, 0xff1428, BRAKE, BODY, 2.3)
  for (const sx of [-0.95, 0.95]) for (const sz of [-1.42, 1.38]) m.wheel(sx, 0.38, sz, 0.38, 0.3)
  return m
}

function buildSpinner() {
  const m = new ModelBuilder()
  // Flying cyberpunk AV / hover-car (forward = -Z)
  m.taper(-0.95, 0.95, -2.6, 2.4, 0.0, 0.58, -0.85, 0.85, -2.1, 2.25, 0xffffff, PRIMARY, HOVER)
  m.taper(-0.78, 0.78, -1.2, 1.55, 0.56, 1.18, -0.58, 0.58, -0.25, 1.1, 0x0b1d36, FIXED, HOVER)
  m.box(-0.56, 1.16, -0.25, 0.56, 1.24, 1.1, 0xdce8ff, PRIMARY, HOVER)
  // Twin side thruster nacelles
  for (const s of [-1, 1]) {
    const cx = s * 1.25
    m.taper(
      cx - 0.34,
      cx + 0.34,
      -1.65,
      1.85,
      -0.05,
      0.55,
      cx - 0.28,
      cx + 0.28,
      -1.35,
      1.7,
      0x26354c,
      FIXED,
      HOVER,
    )
    // Downward glowing hover pads (visible from street view looking up!)
    m.box(cx - 0.28, -0.1, -1.3, cx + 0.28, -0.02, -0.4, 0x2beeff, GLOW, HOVER, 2.4)
    m.box(cx - 0.28, -0.1, 0.55, cx + 0.28, -0.02, 1.45, 0x2beeff, GLOW, HOVER, 2.4)
    // Rear thruster glow
    m.box(cx - 0.24, 0.08, 1.8, cx + 0.24, 0.42, 1.92, 0xff3b1f, GLOW, HOVER, 2.6)
    // Wing strut
    m.box(s * 0.82, 0.22, -0.6, s * 1.02, 0.38, 0.9, 0x314563, FIXED, HOVER)
    // Side neon strip
    m.box(cx + s * 0.32 - 0.02, 0.26, -1.4, cx + s * 0.32 + 0.02, 0.34, 1.6, 0xffffff, GLOW_ACCENT, HOVER, 1.5)
  }
  // Forward headlights & belly beacon
  m.box(-0.72, 0.22, -2.62, 0.72, 0.36, -2.52, 0xe8fdff, GLOW, HOVER, 2.5)
  m.box(-0.62, 0.28, 2.34, 0.62, 0.42, 2.45, 0xff1932, GLOW, HOVER, 2.3)
  return m
}

function buildDrone() {
  const m = new ModelBuilder()
  m.taper(-0.22, 0.22, -0.26, 0.26, -0.09, 0.11, -0.16, 0.16, -0.2, 0.2, 0x22324a, FIXED, HOVER)
  m.box(-0.08, -0.04, -0.29, 0.08, 0.05, -0.24, 0xffffff, GLOW_ACCENT, HOVER, 2.2)
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      m.box(
        Math.min(0, sx * 0.38),
        0.02,
        Math.min(0, sz * 0.34),
        Math.max(0, sx * 0.38),
        0.06,
        Math.max(0, sz * 0.34),
        0x192538,
        FIXED,
        HOVER,
      )
      m.box(
        sx * 0.38 - 0.12,
        0.06,
        sz * 0.34 - 0.12,
        sx * 0.38 + 0.12,
        0.1,
        sz * 0.34 + 0.12,
        0xffffff,
        GLOW_ACCENT,
        HOVER,
        1.9,
      )
    }
  return m
}

class ActorPool {
  readonly mesh: Mesh
  private geom: InstancedBufferGeometry
  private pose: InstancedBufferAttribute
  private primary: InstancedBufferAttribute
  private accent: InstancedBufferAttribute
  private anim: InstancedBufferAttribute
  readonly capacity: number
  count = 0

  constructor(builder: ModelBuilder, capacity: number, material: ShaderMaterial) {
    const built = builder.build(capacity)
    this.geom = built.geom
    this.pose = built.pose
    this.primary = built.primary
    this.accent = built.accent
    this.anim = built.anim
    this.capacity = built.capacity
    this.mesh = new Mesh(this.geom, material)
    this.mesh.frustumCulled = false
  }

  reset() {
    this.count = 0
  }

  push(
    x: number,
    y: number,
    z: number,
    yaw: number,
    primaryHex: number,
    accentHex: number,
    phase: number,
    stride: number,
    scale = 1,
    extra = 0,
  ) {
    if (this.count >= this.capacity) return
    const i = this.count++
    this.pose.setXYZW(i, x, y, z, yaw)
    const [pr, pg, pb] = rgb(primaryHex)
    this.primary.setXYZ(i, pr / 255, pg / 255, pb / 255)
    const [ar, ag, ab] = rgb(accentHex)
    this.accent.setXYZ(i, ar / 255, ag / 255, ab / 255)
    this.anim.setXYZW(i, phase, stride, scale, extra)
  }

  commit() {
    this.geom.instanceCount = this.count
    if (this.count > 0) {
      this.pose.needsUpdate = true
      this.primary.needsUpdate = true
      this.accent.needsUpdate = true
      this.anim.needsUpdate = true
    }
  }

  dispose() {
    this.geom.dispose()
  }
}

export type IndoorNpc = {
  x: number
  y?: number
  z: number
  yaw: number
  coat: number
  accent: number
  pose: 'idle' | 'sit' | 'dance'
  scale?: number
  name: string
  role: string
  lines: string[]
}

export type IndoorCar = {
  x: number
  y: number
  z: number
  yaw: number
  body: number
  accent: number
  kind: 'coupe' | 'van' | 'cruiser'
}

type Segment = {
  x0: number
  z0: number
  dx: number
  dz: number
  len: number
  yaw: number
  y: number
  seed: number
}

type StreetActor = {
  x: number
  y: number
  z: number
  yaw: number
  hp: number
  speed: number
}
export type StreetCar = StreetActor & { kind: 0 | 1 | 2 }
export type Pedestrian = StreetActor & { scale: number; umbrella: boolean; hitAt: number }

type CarAgent = StreetCar & {
  seg: Segment
  s: number
  baseSpeed: number
  body: number
  accent: number
  strobe: boolean
}

type PersonAgent = Pedestrian & {
  seg: Segment
  s: number
  dir: 1 | -1
  variant: number
  coat: number
  accent: number
  phase: number
  idle: boolean
  idleYaw: number
}

type SkyLane = {
  x0: number
  z0: number
  dx: number
  dz: number
  len: number
  y: number
  speed: number
  offset: number
  body: number
  accent: number
  scale: number
}

const coatPalette = [
  0x24344d, 0x3a263f, 0x1e3f46, 0x4b2b2c, 0x2c3242, 0x5c4a2b, 0x8ea2ba, 0x1b2434, 0x3d485c, 0x593152,
]
const carPalette = [
  0x1c283b, 0x2f3b4f, 0x7b1d2e, 0xd4a11e, 0x1e4a5f, 0x8fa0b5, 0x39254c, 0x171e2c, 0x9e3d19, 0x293240,
]
const neonPalette = [0x1beeff, 0xff1e8e, 0xffa629, 0xa266ff, 0x2effb7, 0xff2b44, 0x4da6ff, 0xfff038]

function hash(n: number) {
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b)
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b)
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296
}

function makeRng(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0
    return s / 4294967296
  }
}

export class CityLife extends Group {
  private material: ShaderMaterial
  private humans: ActorPool[]
  private umbrellas: ActorPool[]
  private farHumans: ActorPool
  private coupes: ActorPool
  private vans: ActorPool
  private cruisers: ActorPool
  private spinners: ActorPool
  private drones: ActorPool
  private pools: ActorPool[]

  private roadSegs: Segment[] = []
  private walkSegs: Segment[] = []
  private cars: CarAgent[] = []
  private people: PersonAgent[] = []
  readonly streetCars: StreetCar[] = []
  readonly pedestrians: Pedestrian[] = []
  blocked?: (x: number, z: number, spawning: boolean, car?: StreetCar) => boolean
  private skyLanes: SkyLane[] = []
  private centerKey = ''
  private lastTime = 1
  private tmpPos = new Vector3()
  private tmpTan = new Vector3()

  // Exposed lightweight list for canvasWalk fallback & optional inspection
  readonly fallbackCars: {
    x: number
    y: number
    z: number
    yaw: number
    body: number
    accent: number
    kind: number
  }[] = []
  readonly fallbackPeople: {
    x: number
    y: number
    z: number
    yaw: number
    coat: number
    accent: number
    umbrella: boolean
    phase: number
    stride: number
    tilt?: number
  }[] = []

  constructor(
    private plan: StreetPlan,
    private highways: Highway[],
    uniforms: Record<string, IUniform>,
  ) {
    super()
    this.material = new ShaderMaterial({
      uniforms,
      vertexShader: actorVertex,
      fragmentShader: actorFragment,
    })
    this.humans = [0, 1, 2].map((variant) => new ActorPool(buildHuman(false, variant), 150, this.material))
    this.umbrellas = [0, 1, 2].map((variant) => new ActorPool(buildHuman(true, variant), 90, this.material))
    this.farHumans = new ActorPool(buildFarHuman(), 360, this.material)
    this.coupes = new ActorPool(buildCoupe(), 190, this.material)
    this.vans = new ActorPool(buildVan(), 120, this.material)
    this.cruisers = new ActorPool(buildCruiser(), 90, this.material)
    this.spinners = new ActorPool(buildSpinner(), 64, this.material)
    this.drones = new ActorPool(buildDrone(), 32, this.material)
    this.pools = [
      ...this.humans,
      ...this.umbrellas,
      this.farHumans,
      this.coupes,
      this.vans,
      this.cruisers,
      this.spinners,
      this.drones,
    ]
    for (const pool of this.pools) this.add(pool.mesh)
    this.initSkyLanes()
  }

  private initSkyLanes() {
    const rng = makeRng(90421)
    for (let i = 0; i < 48; i++) {
      const angle = (i % 6) * (Math.PI / 3) + (rng() - 0.5) * 0.25
      const dx = Math.cos(angle),
        dz = Math.sin(angle)
      const perp = (rng() - 0.5) * 2100
      const len = 3400
      const cx = -dz * perp,
        cz = dx * perp
      this.skyLanes.push({
        x0: cx - dx * (len / 2),
        z0: cz - dz * (len / 2),
        dx,
        dz,
        len,
        y: 62 + rng() * 255,
        speed: 28 + rng() * 44,
        offset: rng() * len,
        body: carPalette[Math.floor(rng() * carPalette.length)],
        accent: neonPalette[Math.floor(rng() * neonPalette.length)],
        scale: 1.05 + rng() * 0.45,
      })
    }
  }

  // Extract contiguous obstacle-free street & sidewalk segments around (cx, cz).
  private rebuildLocal(cx: number, cz: number) {
    const gx = Math.round(cx / 110),
      gz = Math.round(cz / 110)
    const key = `${gx},${gz}`
    if (key === this.centerKey) return
    this.centerKey = key
    this.roadSegs = []
    this.walkSegs = []
    this.cars = []
    this.people = []

    const radius = 240
    const addRuns = (
      ox: number,
      oz: number,
      dx: number,
      dz: number,
      total: number,
      clearance: number,
      minLen: number,
      target: Segment[],
      y: number,
      seedBase: number,
      zoneId?: number,
    ) => {
      const step = 4
      let runStart = -1
      const flush = (endS: number) => {
        if (runStart < 0) return
        const len = endS - runStart
        if (len >= minLen) {
          target.push({
            x0: ox + dx * runStart,
            z0: oz + dz * runStart,
            dx,
            dz,
            len,
            yaw: Math.atan2(-dx, -dz),
            y,
            seed: seedBase ^ Math.imul(Math.round(runStart), 73856093),
          })
        }
        runStart = -1
      }
      for (let s = 0; s <= total; s += step) {
        const px = ox + dx * s,
          pz = oz + dz * s
        const inZone = zoneId === undefined || streetGrid(px, pz) === zoneId
        if (inZone && this.plan.clear(px, pz, clearance)) {
          if (runStart < 0) runStart = s
        } else {
          flush(s - step)
        }
      }
      flush(total)
    }

    // Scan the 3 rotated street grids near the camera.
    for (const [id, angle] of streetAngles.entries()) {
      const cos = Math.cos(angle),
        sin = Math.sin(angle)
      // Transform center into grid coordinates (matching shaders.ts: grid = mat2(c,-s,s,c)*p + 4)
      const lx = cx * cos + cz * sin + 4
      const lz = -cx * sin + cz * cos + 4
      const i0 = Math.floor((lx - radius) / 112),
        i1 = Math.ceil((lx + radius) / 112)
      const j0 = Math.floor((lz - radius) / 94),
        j1 = Math.ceil((lz + radius) / 94)

      const toWorld = (u: number, v: number): [number, number] => [u * cos - v * sin, u * sin + v * cos]

      // Streets running along local Z (at u = i * 112 - 4)
      for (let i = i0; i <= i1; i++) {
        const u = i * 112 - 4
        const vStart = j0 * 94 - 4,
          vLen = (j1 - j0) * 94
        // Left-hand traffic: +Z uses +X side, -Z uses -X side
        for (const [dir, lane] of [
          [1, 1.38],
          [1, 3.62],
          [-1, -1.38],
          [-1, -3.62],
        ] as const) {
          const [ox, oz] = toWorld(u + lane, dir > 0 ? vStart : vStart + vLen)
          const dx = -sin * dir,
            dz = cos * dir
          addRuns(
            ox,
            oz,
            dx,
            dz,
            vLen,
            1.05,
            28,
            this.roadSegs,
            0,
            id * 99991 + i * 313 + Math.round(lane * 100),
            id,
          )
        }
        // Sidewalks on both sides (6.4..7.8m from centerline)
        for (const side of [-1, 1]) {
          for (const off of [6.45, 7.65]) {
            const [ox, oz] = toWorld(u + side * off, vStart)
            addRuns(
              ox,
              oz,
              -sin,
              cos,
              vLen,
              0.52,
              14,
              this.walkSegs,
              0,
              id * 5113 + i * 97 + side * 17 + Math.round(off * 10),
              id,
            )
          }
        }
      }

      // Streets running along local X (at v = j * 94 - 4)
      for (let j = j0; j <= j1; j++) {
        const v = j * 94 - 4
        const uStart = i0 * 112 - 4,
          uLen = (i1 - i0) * 112
        // Left-hand traffic: +X uses -Z side, -X uses +Z side
        for (const [dir, lane] of [
          [1, -1.38],
          [1, -3.62],
          [-1, 1.38],
          [-1, 3.62],
        ] as const) {
          const [ox, oz] = toWorld(dir > 0 ? uStart : uStart + uLen, v + lane)
          const dx = cos * dir,
            dz = sin * dir
          addRuns(
            ox,
            oz,
            dx,
            dz,
            uLen,
            1.05,
            28,
            this.roadSegs,
            0,
            id * 77713 + j * 401 + Math.round(lane * 100),
            id,
          )
        }
        for (const side of [-1, 1]) {
          for (const off of [6.45, 7.65]) {
            const [ox, oz] = toWorld(uStart, v + side * off)
            addRuns(
              ox,
              oz,
              cos,
              sin,
              uLen,
              0.52,
              14,
              this.walkSegs,
              0,
              id * 6131 + j * 131 + side * 23 + Math.round(off * 10),
              id,
            )
          }
        }
      }
    }

    // Add nearby pedestrian footbridges so people stroll across the canals too.
    const bx0 = Math.floor((cx - radius) / blockSize),
      bx1 = Math.ceil((cx + radius) / blockSize)
    const bz0 = Math.floor((cz - radius) / blockSize),
      bz1 = Math.ceil((cz + radius) / blockSize)
    for (let bi = bx0; bi <= bx1; bi++)
      for (let bj = bz0; bj <= bz1; bj++) {
        for (const lot of this.plan.tile(bi, bj)) {
          if (lot.type !== 'bridge') continue
          const [p0, p1, p2, p3] = lot.points
          for (const frac of [0.3, 0.7]) {
            const sx = p0[0] + (p1[0] - p0[0]) * frac,
              sz = p0[1] + (p1[1] - p0[1]) * frac
            const ex = p3[0] + (p2[0] - p3[0]) * frac,
              ez = p3[1] + (p2[1] - p3[1]) * frac
            const len = Math.hypot(ex - sx, ez - sz)
            if (len < 12) continue
            const dx = (ex - sx) / len,
              dz = (ez - sz) / len
            this.walkSegs.push({
              x0: sx + dx * 4,
              z0: sz + dz * 4,
              dx,
              dz,
              len: len - 8,
              yaw: Math.atan2(-dx, -dz),
              y: 0.66,
              seed: bi * 1999 + bj * 37 + Math.round(frac * 100),
            })
          }
        }
      }

    // Spawn cars deterministically along road segments (spaced well apart in each lane).
    for (const seg of this.roadSegs) {
      const rng = makeRng(seg.seed ^ 0x9e3779b9)
      const count = Math.max(1, Math.floor(seg.len / 34))
      const spacing = seg.len / count
      for (let k = 0; k < count; k++) {
        if (rng() > 0.78) continue
        const roll = rng()
        const kind: 0 | 1 | 2 = roll < 0.52 ? 0 : roll < 0.8 ? 1 : 2
        const isTaxi = kind === 1 && rng() < 0.5
        const isPatrol = kind === 2 && rng() < 0.35
        const body = isTaxi ? 0xe5b31e : isPatrol ? 0x162238 : carPalette[Math.floor(rng() * carPalette.length)]
        const accent = isTaxi ? 0x1beeff : isPatrol ? 0x1beeff : neonPalette[Math.floor(rng() * neonPalette.length)]
        const baseSpeed = (kind === 0 ? 11.5 : kind === 1 ? 8.8 : 9.8) * (0.85 + rng() * 0.35)
        this.cars.push({
          seg,
          x: 0, y: seg.y, z: 0, yaw: seg.yaw, hp: 180,
          s: (k + 0.15 + rng() * 0.7) * spacing,
          speed: baseSpeed,
          baseSpeed,
          kind,
          body,
          accent,
          strobe: isPatrol,
        })
      }
    }

    // Spawn pedestrians along sidewalks & bridges.
    for (const seg of this.walkSegs) {
      const rng = makeRng(seg.seed ^ 0x517cc1b7)
      const count = Math.max(1, Math.floor(seg.len / 13))
      const spacing = seg.len / count
      for (let k = 0; k < count; k++) {
        if (rng() > 0.72) continue
        const idle = rng() < 0.16 && seg.y === 0
        const dir: 1 | -1 = rng() < 0.5 ? 1 : -1
        this.people.push({
          seg,
          x: 0, y: seg.y, z: 0, yaw: seg.yaw, hp: 68, hitAt: -Infinity,
          s: (k + 0.1 + rng() * 0.8) * spacing,
          dir,
          speed: idle ? 0 : 1.05 + rng() * 0.75,
          umbrella: rng() < 0.34,
          variant: Math.floor(rng() * 3),
          coat: coatPalette[Math.floor(rng() * coatPalette.length)],
          accent: neonPalette[Math.floor(rng() * neonPalette.length)],
          scale: 0.91 + rng() * 0.16,
          phase: rng() * TAU,
          idle,
          idleYaw: seg.yaw + (rng() - 0.5) * Math.PI,
        })
      }
    }
  }

  updateOutdoor(
    focusX: number,
    focusZ: number,
    playerX: number,
    playerZ: number,
    time: number,
    walking: boolean,
    aerialRadius: number,
    collectFallback = false,
    economical = false,
  ) {
    for (const pool of this.pools) pool.reset()
    this.streetCars.length = this.pedestrians.length = 0
    this.fallbackCars.length = 0
    this.fallbackPeople.length = 0

    const dt = Math.max(0, Math.min(0.25, time - this.lastTime))
    this.lastTime = time

    // 1. Flying AVs (always visible in both aerial 3D view and street view)
    for (let i = 0; i < this.skyLanes.length; i++) {
      const lane = this.skyLanes[i]
      const s = (lane.offset + time * lane.speed) % lane.len
      const x = lane.x0 + lane.dx * s
      const z = lane.z0 + lane.dz * s
      const dist = Math.hypot(x - focusX, z - focusZ)
      if (walking && dist > (economical ? 340 : 1100)) continue
      const yaw = Math.atan2(-lane.dx, -lane.dz)
      const scale = walking ? lane.scale : lane.scale * 2.2
      this.spinners.push(x, lane.y, z, yaw, lane.body, lane.accent, time * 1.6 + i, 0, scale, 0)
    }

    // 2. Elevated expressway 3D cars (visible when zoomed in or walking/skydeck)
    if (walking || aerialRadius < 1900) {
      const maxDist = economical ? 140 : walking ? 620 : 1450
      for (let h = 0; h < this.highways.length; h++) {
        const hw = this.highways[h]
        const count = 14
        for (let k = 0; k < count; k++) {
          const seed = h * 97 + k * 13
          const dir = k % 2 === 0 ? 1 : -1
          const speed = 22 + hash(seed) * 14
          const t = (((k / count + (time * speed * dir) / hw.length) % 1) + 1) % 1
          hw.curve.getPointAt(t, this.tmpPos)
          if (Math.hypot(this.tmpPos.x - focusX, this.tmpPos.z - focusZ) > maxDist) continue
          hw.curve.getTangentAt(t, this.tmpTan)
          const laneOff = hw.width * (0.18 + (k % 3) * 0.09) * dir
          const x = this.tmpPos.x + this.tmpTan.z * laneOff
          const z = this.tmpPos.z - this.tmpTan.x * laneOff
          const yaw = Math.atan2(-this.tmpTan.x * dir, -this.tmpTan.z * dir)
          const body = carPalette[seed % carPalette.length]
          const accent = neonPalette[(seed + 3) % neonPalette.length]
          const pool = k % 4 === 0 ? this.vans : k % 5 === 0 ? this.cruisers : this.coupes
          pool.push(x, hw.y + 0.05, z, yaw, body, accent, 0, 0, walking ? 1 : 1.45, 0)
        }
      }
    }

    // 3. Street-level cars, pedestrians & drones (walking or close aerial zoom)
    const showStreet = walking || aerialRadius < 950
    if (showStreet) {
      const previous = this.centerKey
      this.rebuildLocal(focusX, focusZ)
      const spawning = previous !== this.centerKey
      const viewDist = walking ? 205 : 320

      // Sort/index cars by segment to avoid overlapping in the same lane.
      const bySeg = new Map<Segment, CarAgent[]>()
      for (const car of this.cars) {
        if (!car.hp) continue
        const list = bySeg.get(car.seg)
        if (list) list.push(car)
        else bySeg.set(car.seg, [car])
      }
      for (const [seg, list] of bySeg) {
        list.sort((a, b) => a.s - b.s)
        for (let i = 0; i < list.length; i++) {
          const car = list[i]
          const next = list[(i + 1) % list.length]
          let gap = Infinity
          if (list.length > 1) {
            gap = next.s > car.s ? next.s - car.s : seg.len - car.s + next.s
          }
          // Check if player is standing ahead in this car's lane.
          const cx = seg.x0 + seg.dx * car.s,
            cz = seg.z0 + seg.dz * car.s
          const px = playerX - cx,
            pz = playerZ - cz
          const ahead = px * seg.dx + pz * seg.dz
          const lateral = Math.abs(-px * seg.dz + pz * seg.dx)
          const playerBlocked = walking && ahead > 0 && ahead < (this.blocked ? 5 : 8.5) && lateral < 1.45
          const carBlocked = gap < 10.5
          const targetSpeed = playerBlocked || gap < 6.8 ? 0 : carBlocked ? car.baseSpeed * 0.35 : car.baseSpeed
          car.speed += (targetSpeed - car.speed) * (1 - Math.exp(-dt * 4))
          const nextS = (car.s + car.speed * dt) % seg.len
          const spawn = spawning || nextS < car.s
          if (this.blocked?.(seg.x0 + seg.dx * nextS, seg.z0 + seg.dz * nextS, spawn, car)) {
            if (spawn) {
              car.hp = 0
              continue
            }
            car.speed = 0
          } else car.s = nextS

          const wx = seg.x0 + seg.dx * car.s,
            wz = seg.z0 + seg.dz * car.s
          const dist = Math.hypot(wx - focusX, wz - focusZ)
          if (dist > (economical ? 110 : viewDist)) continue
          // Skip if overlapping the player's camera on initial spawn
          if (!this.blocked && walking && Math.hypot(wx - playerX, wz - playerZ) < 2.9) continue
          const braking = !car.speed || targetSpeed < car.baseSpeed * 0.6 ? 1 : 0
          const extra = car.strobe ? 2 + braking : braking
          const pool = car.kind === 0 ? this.coupes : car.kind === 1 ? this.vans : this.cruisers
          if (pool.count >= pool.capacity) continue
          car.x = wx
          car.z = wz
          if (!collectFallback || dist < 110) this.streetCars.push(car)
          pool.push(wx, seg.y, wz, seg.yaw, car.body, car.accent, time * 4, 0, 1, extra)
          if (collectFallback && dist < 110) {
            this.fallbackCars.push({
              x: wx,
              y: seg.y,
              z: wz,
              yaw: seg.yaw,
              body: car.body,
              accent: car.accent,
              kind: car.kind,
            })
          }
        }
      }

      // Pedestrians
      for (const p of this.people) {
        const age = time - p.hitAt
        if (!p.hp && age >= 5) continue
        const stagger = age < 0.32
        const previousS = p.s
        if (p.hp && !stagger && !p.idle && dt > 0) {
          p.s += p.dir * p.speed * dt
          if (p.s < 0.5) {
            p.s = 0.5
            p.dir = 1
          } else if (p.s > p.seg.len - 0.5) {
            p.s = p.seg.len - 0.5
            p.dir = -1
          }
        }
        if (p.hp && this.blocked?.(p.seg.x0 + p.seg.dx * p.s, p.seg.z0 + p.seg.dz * p.s, spawning)) {
          if (spawning) {
            p.hp = 0
            continue
          }
          p.s = previousS
          p.dir = p.dir === 1 ? -1 : 1
        }
        const wx = p.seg.x0 + p.seg.dx * p.s,
          wz = p.seg.z0 + p.seg.dz * p.s
        const dist = Math.hypot(wx - focusX, wz - focusZ)
        if (dist > (economical ? 72 : walking ? 145 : 220)) continue
        if (!this.blocked && walking && Math.hypot(wx - playerX, wz - playerZ) < 1.25) continue
        const yaw = p.idle ? p.idleYaw : p.dir > 0 ? p.seg.yaw : p.seg.yaw + Math.PI
        const stride = p.idle || stagger || !p.hp ? 0 : Math.min(1, p.speed / 1.35)
        const phase = p.phase + (p.idle ? time * 1.4 : time * p.speed * 4.4)
        const tilt = p.hp ? 0.27 * Math.max(0, 1 - age / 0.32) : Math.min(1, age / 0.42) * Math.PI / 2
        const pool = dist < 34 ? (p.umbrella && p.hp ? this.umbrellas : this.humans)[p.variant] : this.farHumans
        if (pool.count >= pool.capacity) continue
        p.x = wx
        p.z = wz
        p.yaw = yaw
        if (p.hp && (!collectFallback || dist < 68)) this.pedestrians.push(p)
        // Negative extra is the angle of a hit reaction, shared by both human LODs.
        pool.push(wx, p.seg.y, wz, yaw, p.coat, p.accent, phase, stride, p.scale, -tilt)
        if (collectFallback && dist < 68) {
          this.fallbackPeople.push({
            x: wx,
            y: p.seg.y,
            z: wz,
            yaw,
            coat: p.coat,
            accent: p.accent,
            umbrella: p.umbrella && !!p.hp,
            phase,
            stride,
            tilt,
          })
        }
      }

      // Hovering street drones circling near the player
      if (walking) {
        for (let i = 0; i < 12; i++) {
          const baseX = Math.round(focusX / 90) * 90 + (hash(i * 19 + 1) - 0.5) * 140
          const baseZ = Math.round(focusZ / 90) * 90 + (hash(i * 19 + 2) - 0.5) * 140
          const orbit = 6 + hash(i * 19 + 3) * 10
          const a = time * (0.25 + hash(i * 19 + 4) * 0.35) + i * 1.7
          const x = baseX + Math.cos(a) * orbit,
            z = baseZ + Math.sin(a) * orbit
          const y = 7.5 + hash(i * 19 + 5) * 12
          if (!this.plan.clear(x, z, 0.8)) continue
          const accent = neonPalette[i % neonPalette.length]
          this.drones.push(x, y, z, -a, 0x24344d, accent, time * 3 + i, 0, 1, 0)
        }
      }
    }

    for (const pool of this.pools) pool.commit()
  }

  // Populate only indoor NPCs and parked interior vehicles (e.g. garage coupe).
  updateIndoor(npcs: IndoorNpc[], cars: IndoorCar[], origin: Point, time: number, includeSky = false) {
    for (const pool of this.pools) pool.reset()
    this.streetCars.length = this.pedestrians.length = 0
    this.fallbackCars.length = 0
    this.fallbackPeople.length = 0
    const [ox, oy, oz] = origin
    for (let i = 0; i < npcs.length; i++) {
      const n = npcs[i]
      const stride = n.pose === 'sit' ? -1 : n.pose === 'dance' ? -2 : 0
      const phase = time * (n.pose === 'dance' ? 6.2 : 1.5) + i * 1.37
      const wx = ox + n.x,
        wy = oy + (n.y ?? 0),
        wz = oz + n.z
      this.humans[(i + n.name.length) % 3].push(wx, wy, wz, n.yaw, n.coat, n.accent, phase, stride, n.scale ?? 1, 0)
      this.fallbackPeople.push({
        x: wx,
        y: wy,
        z: wz,
        yaw: n.yaw,
        coat: n.coat,
        accent: n.accent,
        umbrella: false,
        phase,
        stride,
      })
    }
    for (const c of cars) {
      const pool = c.kind === 'coupe' ? this.coupes : c.kind === 'van' ? this.vans : this.cruisers
      const wx = ox + c.x,
        wy = oy + c.y,
        wz = oz + c.z
      pool.push(wx, wy, wz, c.yaw, c.body, c.accent, 0, 0, 1, 0)
      this.fallbackCars.push({
        x: wx,
        y: wy,
        z: wz,
        yaw: c.yaw,
        body: c.body,
        accent: c.accent,
        kind: c.kind === 'coupe' ? 0 : c.kind === 'van' ? 1 : 2,
      })
    }
    if (includeSky) {
      for (let i = 0; i < this.skyLanes.length; i++) {
        const lane = this.skyLanes[i]
        const s = (lane.offset + time * lane.speed) % lane.len
        const x = lane.x0 + lane.dx * s,
          z = lane.z0 + lane.dz * s
        const yaw = Math.atan2(-lane.dx, -lane.dz)
        this.spinners.push(x, lane.y, z, yaw, lane.body, lane.accent, time * 1.6 + i, 0, lane.scale * 1.6, 0)
      }
    }
    for (const pool of this.pools) pool.commit()
  }

  // Lightweight quad batch for the non-WebGL canvasWalk software rasterizer.
  buildFallbackBatch() {
    const batch = new Batch()
    let tilt = 0
    const box = (
      cx: number,
      cy: number,
      cz: number,
      yaw: number,
      lx: number,
      ly: number,
      lz: number,
      w: number,
      h: number,
      d: number,
      color: number,
      gain = 1,
    ) => {
      const co = Math.cos(yaw),
        si = Math.sin(yaw)
      const pt = (x: number, y: number, z: number): Point => {
        const depth = z * Math.cos(tilt) + y * Math.sin(tilt)
        return [cx + x * co + depth * si, cy + y * Math.cos(tilt) + (0.17 - z) * Math.sin(tilt), cz - x * si + depth * co]
      }
      const x0 = lx - w / 2,
        x1 = lx + w / 2,
        y0 = ly,
        y1 = ly + h,
        z0 = lz - d / 2,
        z1 = lz + d / 2
      const b0 = pt(x0, y0, z1),
        b1 = pt(x1, y0, z1),
        b2 = pt(x1, y0, z0),
        b3 = pt(x0, y0, z0)
      const t0 = pt(x0, y1, z1),
        t1 = pt(x1, y1, z1),
        t2 = pt(x1, y1, z0),
        t3 = pt(x0, y1, z0)
      batch.face(b0, b1, t1, t0, -1, color, gain * 0.85)
      batch.face(b1, b2, t2, t1, -1, color, gain * 0.95)
      batch.face(b2, b3, t3, t2, -1, color, gain * 1.05)
      batch.face(b3, b0, t0, t3, -1, color, gain * 0.9)
      batch.face(t0, t1, t2, t3, -1, color, gain * 1.15)
    }
    for (const c of this.fallbackCars) {
      const h = c.kind === 1 ? 1.7 : c.kind === 2 ? 1.55 : 1.18
      box(c.x, c.y, c.z, c.yaw, 0, 0.25, 0, 1.85, 0.55, 4.1, c.body, 0.9)
      box(c.x, c.y, c.z, c.yaw, 0, 0.78, 0.15, 1.55, h - 0.78, 2.0, 0x102035, 0.9)
      box(c.x, c.y, c.z, c.yaw, 0, 0.48, -2.08, 1.5, 0.14, 0.08, 0xe8fbff, 1.6)
      box(c.x, c.y, c.z, c.yaw, 0, 0.58, 2.08, 1.6, 0.12, 0.08, 0xff1932, 1.6)
    }
    for (const p of this.fallbackPeople) {
      tilt = p.tilt ?? 0
      const sit = p.stride === -1 ? -0.32 : 0
      box(p.x, p.y, p.z, p.yaw, 0, 0.0, 0, 0.34, 0.82 + sit, 0.22, 0x1e2a40, 0.9)
      box(p.x, p.y, p.z, p.yaw, 0, 0.8 + sit, 0, 0.48, 0.62, 0.28, p.coat, 1.0)
      box(p.x, p.y, p.z, p.yaw, 0, 1.46 + sit, 0, 0.22, 0.25, 0.22, 0xd8a98a, 0.95)
      box(p.x, p.y, p.z, p.yaw, 0, 1.57 + sit, -0.12, 0.22, 0.05, 0.04, p.accent, 1.6)
      if (p.umbrella) box(p.x, p.y, p.z, p.yaw, 0.06, 2.02, -0.08, 1.05, 0.14, 1.05, p.accent, 0.9)
    }
    return batch.geometry()
  }

  dispose() {
    for (const pool of this.pools) pool.dispose()
    this.material.dispose()
  }
}
