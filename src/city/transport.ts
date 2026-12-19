import { CatmullRomCurve3, Vector3 } from 'three'
import { City, Plot, CYAN, GOLD, RED, WHITE, type Point, type Vec2 } from './geometry'

export const riverPath: Vec2[] = [
  [380, -3000],
  [302, -1540],
  [460, -870],
  [387, -540],
  [462, -320],
  [537, -93],
  [490, 77],
  [345, 240],
  [116, 357],
  [-154, 444],
  [-406, 599],
  [-564, 846],
  [-640, 1550],
  [-1100, 2800],
]

export type Highway = { curve: CatmullRomCurve3; width: number; y: number; length: number }
export const vectorPath = (points: Vec2[]) => new CatmullRomCurve3(points.map(([x, z]) => new Vector3(x, 0, z)))

function channel(city: City, points: Vec2[], width: number, crossings: Vec2[], fork = false) {
  const curve = vectorPath(points)
  const count = Math.round(curve.getLength() / 12)
  const spans = crossings.map(([x, z]) => {
    let best = Infinity,
      at = 0
    for (let k = 1; k < count; k++) {
      const p = curve.getPointAt((k - 0.5) / count)
      const d = Math.hypot(x - p.x, z - p.z)
      if (d < best) {
        best = d
        at = k
      }
    }
    return at
  })
  const bank: Point[] = []
  for (let i = 0; i <= count; i++) {
    const t = i / count,
      pos = curve.getPointAt(t),
      v = curve.getTangentAt(t)
    const r = (width / 2) * (1 + 0.16 * Math.sin(31 * t))
    city.reserve(pos.x, pos.z, r + 12)
    const pt = (s: number, y = 0.45): Point => [pos.x + v.z * r * s, y, pos.z - v.x * r * s]
    const edges = [pt(-1), pt(1), pt(-1, 6), pt(1, 6)]
    if (i > 0) {
      city.river.face(bank[0], edges[0], edges[1], bank[1], 0, WHITE)
      const shape = [bank[0], edges[0], edges[1], bank[1]].map((p): Vec2 => [p[0], p[2]])
      city.streets.add(shape, spans.includes(i) ? 'bridge' : 'water')
      if (spans.includes(i)) {
        const deck = shape.map(([x, z]): Point => [x, 0.66, z])
        city.walls.face(deck[0], deck[1], deck[2], deck[3], 14, 0xbbd9ff, 1, 1, 4)
        for (const j of [0, 1]) city.beam(deck[j], deck[3 - j], 0.68, CYAN, 1.04)
      }
      if (!fork || i > 9) {
        city.banks.face(edges[0], bank[0], bank[2], edges[2], 14, 0x819ecd)
        city.banks.face(bank[1], edges[1], edges[3], bank[3], 14, 0x819ecd)
        for (const k of [2, 3]) {
          const col = Math.sin(t * 43 + k) > 0 ? CYAN : GOLD
          const dx = k === 2 ? -1 : 1
          if (i % 3 === 0) {
            city.glow(edges[k], col, 37, 1.2)
            city.spill(edges[k][0], edges[k][2], 60, col, 0.45)
          }
          const u: Point = [edges[k][0], 6.65, edges[k][2]]
          const b: Point = [bank[k][0], 6.65, bank[k][2]]
          if (dx === 1) city.banks.face(bank[k], edges[k], u, b, -1, col, i % 3 === 0 ? 1.25 : 0.5)
          else city.banks.face(edges[k], bank[k], b, u, -1, col, i % 3 === 0 ? 1.25 : 0.5)
        }
      }
    }
    bank.splice(0, bank.length, ...edges)
  }
}

function expressway(city: City, points: Vec2[], width: number, y: number, light = GOLD, out?: Highway[]) {
  const curve = vectorPath(points)
  const length = curve.getLength(),
    count = Math.ceil(length / 14)
  out?.push({ curve, width, y, length })
  const bank: Point[] = []
  for (let i = 0; i <= count; i++) {
    const t = i / count,
      p = curve.getPointAt(t),
      v = curve.getTangentAt(t)
    city.reserve(p.x, p.z, width / 2 + 5)
    const edge = (k: number, h: number): Point => [p.x + (k * v.z * width) / 2, h, p.z - (k * v.x * width) / 2]
    const now = [edge(-1, y), edge(1, y), edge(-1, y - 3.6), edge(1, y - 3.6), edge(-1, y + 1), edge(1, y + 1)]
    if (i > 0) {
      city.roads.face(
        bank[0],
        now[0],
        now[1],
        bank[1],
        width,
        light,
        1,
        length / count,
        1,
        ((i - 1) * length) / count,
        0,
      )
      for (let j = 0; j < 2; j++) {
        const a = j ? now : bank,
          b = j ? bank : now
        city.walls.face(a[j + 2], b[j + 2], b[j], a[j], 14, 0xb6b3cf)
        city.walls.face(a[j], b[j], b[j + 4], a[j + 4], -1, light, i % 5 === 0 ? 0.6 : 1.15)
      }
    }
    if (i % 4 === 0) {
      const plot = new Plot(city, p.x, p.z, Math.atan2(v.z, v.x))
      plot.block(4.3, width * 0.45, -1, y - 3, 14, 0xb1bbce)
      if (Math.hypot(p.x, p.z) < 1250 && width > 18) {
        plot.block(4.3, width * 0.86, y - 7, y - 1, 14)
        plot.block(4.5, width * 0.47, 6, 7, -1, light, 0.6)
      }
    }
    if (i % 2 === 0 && Math.abs(p.x) < 1900 && Math.abs(p.z) < 1900) {
      const side = i % 4 === 0 ? 1 : -1
      city.spill(p.x, p.z, 60, light, 0.29)
      const lamp = edge(side, y + 2)
      city.glow(lamp, light, 30, 0.9)
    }
    bank.splice(0, bank.length, ...now)
  }
}

function suspension(city: City, x: number, z: number, yaw: number, deck: number, w: number, light: number) {
  const plot = new Plot(city, x, z, yaw)
  const steel = 0x334364
  for (const s of [-1, 1]) {
    const px = s * 95
    plot.block(12, w + 8, -1, deck - 2, 14, 0xdbe9ff, 1, px)
    for (const n of [-1, 1]) {
      plot.beam([px, deck - 2, n * (w / 2 + 1.4)], [px, deck + 81, n * 6.4], 5.6, steel)
      plot.beam([px, deck + 81, n * 6.4], [px - s * 4, deck + 106, n * 6.4], 5.6, steel)
      plot.beam([px, deck + 1, n * (w / 2 + 4.3)], [px, deck + 81, n * 9.4], 1.65, light, 1.55)
      plot.beam([px, deck + 81, n * 9.4], [px - s * 4, deck + 106, n * 9.4], 1.65, light, 1.55)
      plot.block(6, 6, deck + 104, deck + 106, -1, RED, 2, px - s * 4, n * 6.4)
      city.glow(plot.p(px - s * 4, deck + 106, n * 6.4), RED, 35, 1.7, 2)
      for (let j = 0; j < 9; j++) {
        for (const k of [-1, 1]) {
          plot.beam(
            [px + k * (19 + 8.7 * j), deck, n * w * 0.5],
            [px, deck + 52 + j * 4, n * (9.8 - j * 0.39)],
            0.8,
            light,
            0.47,
          )
        }
      }
    }
    plot.block(6, 22, deck + 37, deck + 41, 14, 0xffffff, 1, px)
    plot.block(6, 14, deck + 80, deck + 85, 14, 0xffffff, 1, px)
    const [bx, , bz] = plot.p(px, deck, 0)
    city.spill(bx, bz, 92, light, 0.6)
  }
}

export function makeTransport(city: City): Highway[] {
  const highways: Highway[] = []
  channel(city, riverPath, 164, [
    [415, -830],
    [454, -245],
    [465, 134],
    [43, 373],
    [-315, 525],
    [-586, 993],
  ])
  channel(
    city,
    [
      [500, 56],
      [725, 25],
      [1030, -76],
      [1350, -366],
      [2150, -550],
      [2700, -1000],
    ],
    98,
    [
      [664, 30],
      [1006, -57],
    ],
    true,
  )
  channel(
    city,
    [
      [400, -525],
      [59, -583],
      [-330, -730],
      [-620, -735],
      [-950, -505],
      [-1290, -294],
      [-1950, -510],
      [-2800, -550],
    ],
    93,
    [
      [102, -573],
      [-480, -742],
      [-880, -575],
    ],
    true,
  )
  expressway(
    city,
    [
      [-2350, -160],
      [-1240, 100],
      [-900, 220],
      [-720, 422],
      [-550, 470],
      [-370, 396],
      [-125, 274],
      [110, 210],
      [288, 132],
      [347, 31],
      [303, -165],
      [208, -401],
      [187, -558],
      [310, -1000],
      [80, -2300],
    ],
    27,
    24,
    GOLD,
    highways,
  )
  expressway(
    city,
    [
      [-2300, 600],
      [-1180, 350],
      [-825, 220],
      [-620, 80],
      [-360, 70],
      [-120, 138],
      [79, 181],
      [495, 460],
      [680, 556],
      [936, 570],
      [1370, 244],
      [2400, 380],
    ],
    29,
    43,
    GOLD,
    highways,
  )
  suspension(city, 251, 295, 0.591, 43, 29, 0xff3322)
  expressway(
    city,
    [
      [-1200, -2100],
      [-670, -980],
      [-530, -558],
      [-699, -51],
      [-562, 225],
      [-412, 366],
      [-300, 514],
      [-110, 840],
      [-37, 1125],
      [-240, 2120],
    ],
    22,
    32,
    GOLD,
    highways,
  )
  suspension(city, -289, 536, 1, 32, 22, 0x35c2fa)
  expressway(
    city,
    [
      [1210, -2270],
      [640, -1110],
      [663, -687],
      [733, -417],
      [874, -180],
      [691, 189],
      [520, 319],
      [144, 550],
      [-101, 783],
      [-345, 1120],
      [-880, 2250],
    ],
    26,
    21,
    GOLD,
    highways,
  )
  expressway(
    city,
    [
      [-2170, -1440],
      [-1180, -800],
      [-860, -380],
      [-550, -202],
      [-245, -260],
      [0, -374],
      [300, -330],
      [720, -180],
      [1300, -220],
      [2210, -470],
    ],
    21,
    27,
    0xff6030,
    highways,
  )
  expressway(
    city,
    [
      [-430, -2200],
      [-230, -1230],
      [-151, -580],
      [-262, -234],
      [-288, -34],
      [-192, 240],
      [-190, 468],
      [-39, 622],
      [242, 530],
      [580, 462],
      [840, 657],
      [820, 1000],
      [535, 1670],
    ],
    16,
    56,
    0x1cd0fe,
    highways,
  )
  expressway(
    city,
    [
      [0, 1660],
      [-830, 850],
      [-1035, 291],
      [-1120, -110],
      [-1200, -760],
      [-863, -1130],
      [-410, -1320],
      [43, -1000],
      [680, -820],
      [1072, -550],
      [1110, -170],
      [1250, 370],
      [1600, 760],
    ],
    18,
    22,
    GOLD,
    highways,
  )
  expressway(
    city,
    [
      [437, 2150],
      [495, 1050],
      [644, 660],
      [655, 520],
      [550, 463],
      [493, 485],
      [514, 558],
      [625, 549],
      [821, 368],
      [1070, 136],
      [1970, 228],
    ],
    16,
    52,
    0xff592d,
    highways,
  )
  return highways
}
