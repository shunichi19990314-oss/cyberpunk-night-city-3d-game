import { City, Plot, TAU, CYAN, PINK, GOLD, RED, WHITE, type Point } from './geometry'

function central(city: City) {
  const tower = new Plot(city, -70, -102, 0.32)
  city.reserve(tower.x, tower.z, 85)
  tower.block(147, 120, 0, 67, 10, 0x91c2ff, 1, 0, 0, 14)
  tower.block(121, 98, 67, 341, 6, 0x88bbf4, 0.72, 0, 0, 9)
  tower.block(104, 86, 341, 462, 5, 0x77b4de, 0.75, 1, 0, 8)
  tower.block(86, 87, 462, 484, 14, WHITE, 1, 1, -4, 8)
  tower.block(61, 56, 484, 490, 14, WHITE, 1, 0, -4)
  tower.block(55, 20, 490, 496, 14, WHITE, 1, 0, -12)
  tower.block(29, 22, 490, 508, 11, 0x91a5ce, 0.65, -12, 4)
  tower.mast(-16, 0, 508, 51, 2.2)
  tower.mast(20, -16, 496, 27)
  tower.mast(-6, 11, 508, 19)
  tower.mast(-37, -24, 484, 12)

  for (const side of [tower, tower.offset(0, 0, Math.PI)]) {
    side.block(58, 17, 57, 448, 14, 0x758aa9, 0.9, 0, 47)
    side.block(42, 18, 98, 397, 1, 0x97b2c5, 0.87, 0, 48)
    for (const n of [-1, 1]) {
      const h = n === 1 ? 434 : 466
      side.block(16, 16, 48, h, 14, 0x95adcf, 1, 37 * n, 43)
      side.block(6, 12, 48, h - 23, 1, WHITE, 0.8, 37 * n, 49)
      side.panel(29 * n, 56, 113, 2, h - 137, RED, 2.1)
      side.panel(44 * n, 52, 307, 3, h - 314, RED, 2.4)
      side.panel(40 * n, 52, h - 46, 2, 37, RED, 1.9)
      side.panel(24 * n, 56, 396, 1.5, 44, RED, 1.8)
      side.panel(34 * n, 56, 77, 1.6, 155, WHITE, 1.12)
      city.glow(side.p(37 * n, h, 44), RED, 46, 2.3, 1.2)
    }
    for (let i = 0; i < 19; i++) {
      side.panel(0, 58, 132 + i * 13, 37, 1.8, i % 3 ? 0x7cd2ff : RED, i % 3 ? 0.55 : 1.3)
    }
    // Split triangular corporate mark over the long vertical lighting channels.
    for (let j = 0; j < 3; j++) {
      const x = j * 12 - 19
      side.beam([x, 409, 57], [x + 13, 433, 57], 6, RED, 2.6)
    }
    side.sign(0, 57, 392, 45, 11, 22, 1.35)
    city.glow(side.p(0, 418, 64), RED, 133, 0.68)
    city.glow(side.p(-30, 295, 57), RED, 132, 0.3)
  }
  for (const s of [-1, 1]) {
    const bank = tower.offset(0, 0, (-s * Math.PI) / 2)
    bank.block(47, 17, 8, 392, 8, 0x93b5de, 0.8, 0, 58)
    bank.block(23, 14, 12, 405, 14, WHITE, 0.84, 0, 63)
    bank.sign(0, 70.6, 224, 21, 93, 18, 1.2)
    bank.panel(0, 71, 328, 5, 70, RED, 1.9)
    for (let i = 0; i < 6; i++) bank.panel(0, 71, 177 + i * 6, 21, 2, RED, 1.3)
    city.glow(bank.p(0, 317, 70), RED, 102, 0.45)
  }
  city.spill(-70, -60, 202, RED, 0.9)

  const wing = new Plot(city, 65, -66, -0.29)
  city.reserve(65, -66, 58)
  wing.block(86, 89, 0, 278, 5, WHITE, 0.85, 0, 0, 5)
  wing.block(72, 82, 278, 354, 11, WHITE, 0.84, 0, -4, 5)
  wing.block(49, 65, 354, 361)
  wing.block(29, 25, 361, 369)
  wing.mast(0, -7, 369, 34)
  wing.mast(20, 3, 361, 22)
  wing.block(21, 20, 0, 338, 14, WHITE, 0.86, 24, 36)
  wing.sign(-8, 42, 283, 45, 51, 4, 1.32)
  wing.panel(25, 46.5, 83, 3, 249, 0x00b4ff, 1.75)
  for (let j = 0; j < 5; j++) {
    wing.panel(-9, 45, 132 + j * 11, 52, 3, 0x009cff, 1.65)
    wing.panel(-9, 45, 194 + j * 11, 52, 2, 0x84daff, 0.69)
  }
  city.glow(wing.p(-2, 290, 43), 0x585bff, 129, 0.38)
  const passage = new Plot(city, -6, -93, 0.32)
  for (const base of [127, 253]) {
    passage.block(86, 22, base, base + 17, 11, WHITE)
    passage.panel(0, 11.5, base + 2, 85, 1.6, RED, 1.4)
  }

  const silo = new Plot(city, 156, -210, -0.21)
  city.reserve(156, -210, 52)
  silo.cylinder(52, 0, 77, 8)
  silo.cylinder(39, 77, 370, 10, WHITE, 1, 24)
  for (let i = 0; i < 5; i++) {
    const base = 128 + i * 46
    silo.cylinder(43, base, base + 8, 14, WHITE)
    silo.cylinder(43.4, base + 8, base + 10, -1, CYAN, 1.22)
  }
  silo.cylinder(44, 345, 350, -1, CYAN, 1.4)
  silo.cylinder(43, 350, 357, 14, WHITE)
  silo.cylinder(39, 368, 372, -1, CYAN, 1.75)
  silo.cylinder(37, 372, 375, 14, WHITE)
  silo.cylinder(25, 375, 381, 14)
  silo.mast(15, -4, 381, 27)
  city.glow(silo.p(0, 373, 36), CYAN, 160, 0.49)
  city.spill(155, -207, 165, CYAN, 0.82)
}

function strip(city: City) {
  const pink = new Plot(city, -412, 187, -0.25)
  city.reserve(pink.x, pink.z, 66)
  pink.block(89, 74, 0, 229, 7, 0xff98cd, 0.68, 0, 0, 5)
  pink.block(70, 65, 229, 239, 14)
  pink.block(34, 34, 239, 254, 14)
  pink.mast(6, 0, 254, 37)
  pink.mast(-22, -9, 239, 21)
  pink.block(97, 9, 49, 220, 14, WHITE, 1, 0, 40)
  pink.sign(0, 44.8, 52, 91, 165, 0, 1.36)
  for (const i of [-1, 1]) {
    pink.panel(48 * i, 45, 51, 2, 168, PINK, 1.8)
    pink.offset(0, 0, (i * Math.PI) / 2).sign(0, 45, 64, 31, 133, 11, 1.3)
  }
  pink.sign(0, 37.5, 225, 68, 14, 28, 1.4)
  pink.sign(0, 38, 22, 66, 21, 32, 1.25)
  city.spill(-401, 239, 255, PINK, 0.99)
  city.glow(pink.p(0, 137, 52), PINK, 253, 0.34)
  for (let j = 0; j < 7; j++) {
    const side = new Plot(city, -543 + j * 34, 2 + Math.cos(j * 0.64) * 15, -0.14)
    city.reserve(side.x, side.z, 20)
    const h = city.range(56, 147)
    side.block(31, 48, 0, h, j % 2 ? 11 : 2, WHITE)
    side.sign(0, 24.6, h * 0.22, 24, h * 0.69, j + 6, 1.33)
    side.block(16, 23, h, h + 8)
    city.glow(side.p(0, h * 0.6, 27), j % 2 ? PINK : CYAN, 107, 0.58)
  }
  const hotel = new Plot(city, -641, 296, 0.38)
  city.reserve(-641, 296, 62)
  hotel.block(65, 70, 0, 174, 8, 0xffbafb)
  hotel.block(46, 50, 174, 190, 14)
  hotel.mast(-7, -3, 190, 30)
  hotel.sign(0, 36, 47, 63, 122, 1, 1.5)
  hotel.offset(0, 0, -Math.PI / 2).sign(0, 33, 65, 23, 98, 7, 1.27)
  for (let j = 0; j < 5; j++) hotel.block(67, 72, 20 + j * 5, 22 + j * 5, -1, PINK, 0.94)
  city.glow(hotel.p(4, 115, 38), RED, 164, 0.31)
  city.spill(-653, 351, 173, PINK, 0.88)
}

function spire(city: City) {
  const plot = new Plot(city, -797, -745, 0.1)
  const blue = 0x6081ff
  city.reserve(plot.x, plot.z, 68)
  plot.cylinder(49, 0, 165, 9, 0xbcbdff, 1, 10)
  plot.cylinder(40, 165, 218, 1, WHITE, 1, 10)
  plot.cylinder(27, 218, 335, 3, WHITE, 1, 10)
  for (let i = 0; i < 5; i++) {
    const arm = plot.offset(0, 0, (i * TAU) / 5)
    arm.beam([0, 0, 60], [0, 333, 27], 11, 0x293451)
    arm.beam([0, 0, 66], [0, 333, 33], 3.5, blue, 1.8)
  }
  for (let i = 0; i < 3; i++) {
    const base = 310 + i * 15
    plot.cylinder(58 - i * 5, base, base + 10, 10, WHITE)
    plot.cylinder(60 - i * 5, base + 10, base + 14, -1, blue, 1.9)
  }
  plot.cylinder(28, 354, 368, 14)
  plot.cylinder(17, 368, 403, 10)
  plot.cylinder(17, 403, 411, -1, WHITE)
  plot.mast(0, 0, 411, 87, 5)
  city.spill(plot.x, plot.z, 262, blue, 0.95)
  city.glow(plot.p(0, 335, 60), blue, 206, 0.55)
}

function industrial(city: City) {
  const mill = new Plot(city, 908, -390, -0.4)
  city.reserve(mill.x, mill.z, 126)
  mill.block(149, 75, 0, 52, 2, 0xffad79, 1.1, 0, 0)
  for (let i = 0; i < 4; i++) {
    const chimney = mill.offset(35 * i - 50, 3)
    const h = i === 0 || i === 3 ? 129 : 171
    chimney.cylinder(12, 52, 97, 14)
    chimney.cylinder(7, 97, h, 14)
    for (let j = 0; j < 3; j++) chimney.cylinder(7.8, h - j * 9 - 3, h - j * 9, -1, RED, 1.16)
    chimney.cylinder(6, h, h + 1, -1, GOLD, 2.3)
    city.glow(chimney.p(0, h + 5, 0), 0xff551c, 67, 1.2, 0.1)
    const tank = mill.offset(49 * i - 73, 68)
    tank.cylinder(22, 0, 28, 14, 0xffbd83, 1.3)
    tank.cylinder(22.5, 26, 27, -1, GOLD, 1.6)
    tank.cylinder(18, 28, 33, 14)
    tank.cylinder(12, 33, 35, 14, 0xffbf96)
    for (let j = 0; j < 3; j++) {
      chimney.cylinder(12.5, 55 + j * 12, 57 + j * 12, -1, GOLD, 0.96)
      const dx = j * 4 - 5
      tank.beam([dx, 34, 1], [dx, 38, 2], 2.1, 0x9f684b)
      tank.beam([dx, 38, 2], [dx, 38, -33], 2.1, 0xbe7954)
    }
  }
  mill.sign(0, 38.5, 22, 96, 25, 27, 1.6)
  for (let i = 0; i < 5; i++) {
    const crane = new Plot(city, 642 + i * 83, -72 - i * 14, 0.54)
    city.reserve(crane.x, crane.z, 37)
    crane.block(18, 18, -1, 80, 14, 0xffbb66, 1.15)
    crane.block(20, 37, 71, 86, 2, 0xffbb66, 1.12)
    crane.block(7, 7, 84, 116, 14, 0xffbb66)
    crane.beam([0, 76, -34], [0, 103, 98], 5.7, 0x94543c)
    crane.beam([0, 79, -34], [0, 106, 98], 1.35, GOLD, 1.75)
    crane.beam([0, 76, -34], [0, 116, 0], 1.1, 0x482a1f)
    for (let j = 0; j < 3; j++) crane.beam([0, 116, 0], [0, 102 - j * 6, 92 - j * 25], 1.35, 0x603b28)
    crane.beam([0, 102, 95], [0, 57, 95], 0.9, 0xa87757)
    crane.block(3, 4, 56, 59, -1, GOLD, 1, 0, 95)
    city.glow(crane.p(0, 103, 98), RED, 29, 1.8, 0.7)
    city.glow(crane.p(0, 117, 0), GOLD, 50, 1.75)
  }
  const ship = new Plot(city, 925, -28, -0.335)
  ship.poly(
    [
      [-56, 13],
      [48, 13],
      [69, 0],
      [48, -13],
      [-56, -13],
    ],
    0,
    7,
    14,
  )
  ship.block(17, 23, 7, 24, 11, WHITE, 1, -44)
  ship.block(19, 24, 23, 25, -1, GOLD, 1.55, -44)
  ship.block(14, 17, 25, 28, 14, WHITE, 1, -44)
  for (let i = 0; i < 6; i++)
    for (const k of [-1, 1]) {
      const color = [0x601533, 0x305577, 0x255273, 0xab461b][(i + k + 1) % 4]
      ship.block(13, 10.5, 7, (i + 1) % 3 ? 16 : 12, -1, color, 1, i * 14 - 28, 6 * k)
    }
  ship.panel(0, 13.1, 5, 91, 1, 0xff3725, 1.5)
  city.glow(ship.p(-42, 26, 12), GOLD, 46, 1.2)
  city.spill(904, -318, 283, GOLD, 0.89)
  city.spill(784, -78, 223, GOLD, 0.78)
}

function wheel(city: City) {
  const plot = new Plot(city, 391, 634, 0.19),
    radius = 75
  city.reserve(plot.x, plot.z, 79)
  plot.block(108, 51, 0, 10, 3)
  for (const z of [-8, 8]) {
    for (const x of [-42, 42]) {
      plot.beam([x, 8, z * 2], [0, 92, z], 4.5, 0x244462)
      plot.beam([x, 8, z * 2 + 2.4], [0, 92, z + 2.4], 1.4, CYAN, 1.28)
    }
  }
  const spoke = (i: number, r: number, z: number): Point => [
    Math.cos((i * TAU) / 64) * r,
    Math.sin((i * TAU) / 64) * r + 92,
    z,
  ]
  for (let i = 0; i < 64; i++) {
    const accent = i % 8 < 6 ? CYAN : 0x2b79ff
    plot.beam(spoke(i, radius, 4), spoke(i + 1, radius, 4), 2.7, accent, 1.4)
    plot.beam(spoke(i, radius, -4), spoke(i + 1, radius, -4), 2, 0x265aff, 1.4)
    for (const r of [14, 66]) plot.beam(spoke(i, r, 4), spoke(i + 1, r, 4), 1.4, r === 14 ? PINK : CYAN, 1.23)
    if (i % 2 === 0) {
      const p = spoke(i, radius, 0)
      plot.beam([0, 92, 2], p, 0.72, 0x337fca)
      plot.block(5.4, 10, p[1] - 3, p[1] + 3, 14, WHITE, 1, p[0])
      plot.panel(p[0], 5.3, p[1] - 1, 5.5, 3, WHITE, 1.8)
      city.glow(plot.p(...p), CYAN, 26, 0.58)
    }
  }
  city.glow(plot.p(0, 92, 8), 0x2c80ff, 219, 0.4)
  city.spill(389, 590, 233, CYAN, 0.95)
  const arena = new Plot(city, 779, 311)
  city.reserve(779, 311, 89)
  arena.cylinder(78, 0, 58, 10, WHITE, 1, 32)
  for (let i = 0; i < 3; i++) {
    arena.cylinder(81 + i, 16 + i * 21, 22 + i * 21, 14, WHITE, 1, 32)
    arena.cylinder(81 + i, 22 + i * 21, 24 + i * 21, -1, CYAN, 1.6, 32)
  }
  arena.cylinder(78, 66, 69, 14, WHITE, 1, 32)
  arena.cylinder(62, 69, 71, -1, 0x249fff, 1, 32)
  arena.cylinder(54, 71, 73, 14, WHITE, 1, 32)
  arena.cylinder(38, 73, 74, -1, 0xff108a, 1, 32)
  arena.cylinder(35, 74, 75, 14, WHITE, 1, 32)
  for (let i = 0; i < 32; i++) {
    const frame = arena.offset(0, 0, (TAU * i) / 32)
    frame.beam([0, 65, 81], [0, 71, 55], 2, 0x4e81ab)
    frame.beam([0, 7, 82], [0, 65, 83], 3.8, 0x112945)
    frame.panel(0, 84.9, 42, 2, 18, i % 4 ? WHITE : PINK, 1.45)
  }
  arena.sign(0, 85, 28, 71, 18, 29, 1.34)
  city.glow(arena.p(0, 81, 0), CYAN, 164, 0.27)
}

function shrine(city: City) {
  const gate = new Plot(city, -235, 742, -0.43)
  city.reserve(gate.x, gate.z, 79)
  gate.block(76, 76, 0, 6, 14)
  for (let i = 0; i < 5; i++) {
    const r = 25 - 2.85 * i,
      base = 6 + i * 20
    gate.block(2 * r, 2 * r, base, base + 16, 14, 0xfe6a45, 0.78)
    for (let j = 0; j < 4; j++) {
      const side = gate.offset(0, 0, j * Math.PI * 0.5)
      for (let k = -3; k <= 3; k++) {
        side.panel(k * r * 0.28, r + 0.4, base + 2, r * 0.2, 7, GOLD, 0.72)
        side.panel(k * r * 0.28, r + 0.4, base + 6, r * 0.2, 1, 0x581c0b)
      }
      const eave = (s: number): Point => [s * (r + 14), base + 10 + 5 * s ** 4, r + 14]
      const inner = (s: number): Point => [s * (r - 4), base + 21, r - 4]
      for (let k = -3; k < 3; k++) {
        const a = k / 3,
          b = (k + 1) / 3
        city.walls.face(
          side.p(...eave(a)),
          side.p(...eave(b)),
          side.p(...inner(b)),
          side.p(...inner(a)),
          14,
          0xc0d1fa,
          1.12,
          0.23,
          0.34,
        )
        city.walls.face(
          side.p(...inner(a)),
          side.p(...inner(b)),
          side.p(...eave(b)),
          side.p(...eave(a)),
          14,
          0xe58275,
          1.1,
          0.23,
          0.34,
        )
        side.beam(eave(a), eave(b), 1.45, RED, 1.63)
        side.beam(eave(a), inner(a), 0.6, 0xcd5940)
      }
      city.glow(side.p(0, base + 10, r + 13), 0xff3415, 56, 0.39)
    }
  }
  gate.cylinder(12, 102, 107, 14)
  gate.mast(0, 0, 107, 23, 1.7)
  for (let k = 0; k < 5; k++) gate.cylinder(5 - k * 0.6, 108 + k * 3, 109.2 + k * 3, -1, GOLD, 1.15, 8)
  for (let i = 0; i < 4; i++) {
    const p = gate.offset(0, 0, i * Math.PI * 0.5)
    p.block(61, 4, 33, 36, -1, RED, 1.3, 0, 56)
    p.block(58, 4, 27, 28.6, -1, RED, 1.28, 0, 56)
    p.block(66, 6, 36, 38, 14, WHITE, 0.7, 0, 56)
    for (const n of [-1, 1]) p.block(3, 3, -1, 33, -1, 0xdb100f, 1.13, n * 18, 56)
    city.glow(p.p(0, 37, 56), RED, 89, 0.49)
  }
  city.spill(-208, 716, 138, RED, 0.93)
}

export function makeLandmarks(city: City) {
  central(city)
  strip(city)
  spire(city)
  industrial(city)
  wheel(city)
  shrine(city)
}
