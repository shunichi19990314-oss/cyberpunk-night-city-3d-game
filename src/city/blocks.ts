import { City, Plot, GOLD, CYAN, RED, WHITE, PINK } from './geometry'
import { streetAngles, streetGrid as zone } from './streets'

const warm = [0xff5c1c, 0xff8224, 0xeb3012, 0xff9d34, RED]
const night = [0xc621ff, 0xff1188, 0xd712ff, PINK, 0xff306a, CYAN, GOLD, 0x543eff]
const sea = [0x11afff, CYAN, 0x299cff, 0x2ae5ff, 0x5b66ff, 0xff129e, 0x27a7ff]
const neon = [RED, 0x00b7ff, CYAN, 0xff3241, 0x08a7ff, WHITE, 0x009aff, 0xff3428]
const walls = [0xbdd5ff, 0x76fffa, 0xa7e9ff, 0x8db2fa, 0xe5c5ff, 0x91c9ff, 0x86c5ff, 0xffc3a7]

function district(x: number, z: number) {
  if (z > 500 && x < 60 && x > -590) return warm
  if (x > 550 && z < -50 && z > -920) return warm
  if (x > 355 && z > 160) return sea
  if (x < -270 && x > -1110 && z > -240 && z < 570) return night
  return neon
}

function development(plot: Plot, w: number, d: number, max: number, distance: number) {
  const { city, x, z } = plot
  const palette = district(x, z)
  const accent = city.item(palette)
  const tint = palette === warm && city.random() < 0.82 ? 0xffae7d : city.item(walls)
  const style = city.item([0, 1, 2, 2, 3, 4, 5, 6, 7, 8, 8, 9, 10, 11, 12, 13])
  const h = 12 + max * (0.08 + 0.9 * Math.pow(city.random(), 1.87))
  const gain = city.range(0.69, 1.23)
  const tall = h > 105,
    wide = w > 48 && d > 40
  const tiers = tall && wide && city.random() > 0.58
  const cut = tall && city.random() < 0.31 ? Math.min(w, d) * 0.12 : 0
  plot.block(w, d, -0.4, h, style, tint, gain, 0, 0, cut)

  if (distance > 1480) {
    if (h > 110 && city.random() < 0.46) plot.panel(0, d / 2 + 0.35, h - 6, w * 0.82, 3, accent, 1.21)
    if (h > 163) city.glow(plot.p(0, h + 1, 0), RED, 24, 1.88, city.random() * 6)
    return
  }

  let roof = h
  if (tiers) {
    roof = h + city.range(18, 63)
    plot.block(w * 0.72, d * 0.75, h, roof, style, tint, gain)
    plot.block(w * 0.66, d * 0.7, roof - 3, roof + 2, 14, tint, gain)
  }
  if (h > 34 && city.random() > 0.27) {
    const cap = city.range(3, 11)
    plot.block(w * 0.46, d * 0.44, roof, roof + cap, 14, WHITE, 0.95, w * 0.06, -d * 0.08)
    if (tall && city.random() > 0.45) plot.mast(0, -d * 0.17, roof + cap, city.range(9, 39))
  }
  if (tall && city.random() > 0.35) {
    city.glow(plot.p(w * 0.38, roof + 0.6, d * 0.35), RED, city.range(13, 38), 1.6, city.range(0.1, 5))
  }
  // Rooftop life: parapet railing, plant rooms, water tanks, ducts, solar racks & antennas.
  if (distance < 1850) {
    plot.block(w * 0.94, d * 0.94, roof, roof + 0.7, 14, 0x5f7488, 0.9, 0, 0)
    for (const sx of [-1, 1]) {
      plot.block(0.16, d * 0.94, roof + 0.65, roof + 1.65, 14, 0x46586c, 1, sx * w * 0.465)
      plot.block(w * 0.94, 0.16, roof + 0.65, roof + 1.65, 14, 0x46586c, 1, 0, sx * d * 0.465)
      plot.block(0.2, 0.07, roof + 1.58, roof + 1.66, -1, accent, 0.95, sx * w * 0.465)
    }
    const clutter = Math.max(2, Math.floor((w * d) / 190))
    for (let c = 0; c < clutter; c++) {
      const cx = city.range(-0.34, 0.34) * w,
        cz = city.range(-0.34, 0.34) * d
      const kind = city.item([0, 0, 1, 1, 2, 3, 4, 5])
      if (kind === 0) {
        plot.block(
          city.range(1.6, 3.2),
          city.range(1.3, 2.6),
          roof + 0.1,
          roof + city.range(0.8, 1.6),
          14,
          0x93a5b8,
          1,
          cx,
          cz,
        )
        plot.block(0.55, 0.05, roof + 1.62, roof + 1.68, -1, 0x1b2532, 1, cx, cz)
      } else if (kind === 1) {
        plot.cylinder(city.range(0.7, 1.3), roof + 0.1, roof + city.range(1.2, 2.4), 14, 0x7e8fa2, 1, 10)
        plot.cylinder(0.2, roof + 1.0, roof + 1.3, -1, 0xb8c8d8, 0.8, 8)
      } else if (kind === 2) {
        // Solar / greenhouse glazing rack
        plot.block(city.range(2.2, 4.2), city.range(1.4, 2.4), roof + 0.5, roof + 0.62, 14, 0x36506b, 1, cx, cz)
        for (let g = 0; g < 3; g++)
          plot.block(0.08, 1.6, roof + 0.14, roof + 0.52, 14, 0x4c647f, 1, cx + (g - 1) * 1.1, cz)
        plot.block(city.range(2.0, 3.8), 0.06, roof + 0.6, roof + 0.66, -1, accent, 0.55, cx, cz)
      } else if (kind === 3) {
        // Vertical ventilation stacks / chimneys
        for (let v = 0; v < 3; v++)
          plot.block(
            city.range(0.5, 0.9),
            city.range(0.5, 0.9),
            roof,
            roof + city.range(1.4, 3.0),
            14,
            0x55697e,
            1,
            cx + v * 0.9,
            cz,
          )
      } else if (kind === 4) {
        plot.mast(cx, cz, roof, city.range(4, 13), city.range(0.16, 0.34))
      } else {
        // Roof signage / holo panel
        plot.block(0.36, city.range(1.6, 3.0), roof + 0.2, roof + city.range(2.4, 4.2), 14, 0x485b70, 1, cx, cz)
        plot.sign(
          cx - 0.19,
          cz,
          roof + 0.4,
          city.range(1.2, 2.4),
          city.range(1.4, 2.6),
          Math.floor(city.range(22, 38)),
          1.15,
        )
      }
    }
    // First-floor ledges & protruding bay windows for aerial depth
    if (w > 14 && d > 12) {
      const levels = Math.min(6, Math.floor(h / 22))
      for (let l = 1; l <= levels; l++) {
        const y = (h * l) / (levels + 0.6)
        if (city.random() < 0.42) {
          const bw = w * city.range(0.2, 0.46)
          plot.block(bw, 1.2, y, y + 0.2, 14, 0x8ea2b8, 1, city.range(-0.25, 0.25) * w, d * 0.5 + 0.55)
          plot.block(bw, 0.05, y + 0.85, y + 0.92, -1, accent, 0.95, 0, d * 0.5 + 1.1)
        }
      }
    }
  }

  if (h > 66 && city.random() > 0.57) {
    const band = city.range(1, 3)
    const start = city.range(0.6, 0.94) * h
    const span = city.item([1, 1, 2, 3, 4])
    for (let k = 0; k < span; k++) {
      const y = start - k * band * 3
      plot.block(w + 0.8, d + 0.8, y, y + band, -1, accent, city.range(0.65, 1.35), 0, 0, cut)
    }
    city.glow(plot.p(0, start, d * 0.52), accent, w * 1.75, 0.31)
  }
  if (h > 50 && city.random() > 0.69) {
    const edge = city.random() > 0.5 ? 1 : -1
    const iw = city.range(0.9, 3.3)
    const xx = (w * 0.4 - cut) * edge
    plot.block(iw + 3, 4.5, 0, h, 14, tint, 1, xx, d * 0.5)
    plot.panel(xx, d / 2 + 2.5, h * 0.15, iw, h * 0.83, accent, 1.37)
    if (tall) {
      plot.panel(xx - edge * 5, d / 2 + 0.5, h * 0.43, 1.5, h * 0.52, accent, 1.48)
      city.glow(plot.p(xx, h * 0.74, d * 0.5 + 3), accent, 70, 0.33)
    }
  }

  const lively = palette === night || (distance < 530 && h < 96)
  if (city.random() < (lively ? 0.85 : 0.32) && h > 28 && distance < 1210) {
    const dir = city.item([0, 0, 0, 1, -1, 2])
    const front = dir ? plot.offset(0, 0, (dir * Math.PI) / 2) : plot
    const a = (dir % 2 ? d : w) - 2 * cut
    const b = (dir % 2 ? w : d) / 2 + 0.85
    const type = city.random()
    const id =
      type < 0.21
        ? city.item([2, 3, 4, 5])
        : type < 0.57
          ? Math.floor(city.range(6, 22))
          : Math.floor(city.range(22, 38))
    const factor = id < 6 ? 1 : id < 22 ? 3.9 : 0.25
    const width = Math.min(a * 0.92, (h * 0.68) / factor, 72)
    const bottom = city.range(0.27, 0.95) * (h - width * factor)
    front.sign(city.range(-0.43, 0.43) * (a - width), b, bottom, width, width * factor, id, city.range(0.9, 1.4))
    const p = front.p(0, bottom + width * factor * 0.5, b + 1)
    city.glow(p, accent, Math.max(width, width * factor) * 1.65, 0.26)
    city.spill(p[0], p[2], city.range(40, 91), accent, 0.53)
  } else if (tall && wide && city.random() > 0.74) {
    plot.sign(0, d * 0.5 + 0.8, h - w * 0.28, w * 0.76, w * 0.19, city.item([22, 25, 29, 31, 36, 33]), 1.32)
  }
  if (city.random() < 0.33) {
    const street = plot.p(w / 2 + 2, 5, d / 2 + 3)
    const c = city.random() < 0.24 ? GOLD : accent
    city.spill(street[0], street[2], city.range(57, 122), c, 0.49)
    city.glow(street, c, city.range(39, 80), 0.73)
  }
}

function infill(city: City) {
  for (const [id, angle] of streetAngles.entries()) {
    const grid = new Plot(city, 0, 0, angle)
    for (let i = -44; i <= 44; i++) {
      for (let j = -53; j <= 53; j++) {
        const lot = grid.offset(i * 28 + 10, j * 23.5 + 7.7)
        const { x, z } = lot
        if (Math.hypot(x, z) > 1240 || zone(x, z) !== id || !city.available(x, z, 12)) continue
        const w = city.range(13, 22),
          d = city.range(14, 21)
        const h = city.range(9, 42)
        const accent = city.item(district(x, z))
        lot.block(w, d, 0, h, city.item([0, 2, 9, 11, 14]), city.item(walls), 1.1)
        if (city.random() < 0.51) lot.block(w * 0.44, d * 0.51, h, h + 4, 14)
        if (city.random() < 0.45) {
          lot.panel(0, d / 2 + 0.2, h - 5, w, 2.5, accent, 1.21)
          city.glow(lot.p(0, h - 4, d / 2 + 0.55), accent, w * 2, 0.47)
        }
      }
    }
  }
}

export function makeBlocks(city: City) {
  const occupied: [number, number, number][] = []
  for (const [id, angle] of streetAngles.entries()) {
    const grid = new Plot(city, 0, 0, angle)
    for (let i = -21; i <= 21; i++) {
      for (let j = -24; j <= 24; j++) {
        const block = grid.offset(i * 112 + 52, j * 94 + 43)
        const x = block.x,
          z = block.z,
          distance = Math.hypot(x, z)
        if (distance > 2250 || zone(x, z) !== id) continue
        const far = distance > 1500
        const center = Math.max(0, 1 - Math.hypot(x * 1.18, z + 130) / 580)
        const density =
          center +
          0.74 * Math.max(0, 1 - Math.hypot(x + 650, z + 300) / 431) +
          0.8 * Math.max(0, 1 - Math.hypot(x - 700, z + 1000) / 480)
        const industrial = x > 486 && x < 1150 && z < 32 && z > -760
        const height =
          (industrial ? 65 : z > 260 && z < 1000 && x > -530 ? 82 : 131) + density * 210 + (far ? 76 : 0)
        let cols = far ? 1 : city.item([1, 2, 2, 2, 3])
        let rows = far ? city.item([1, 1, 1, 2]) : city.item([1, 1, 2, 2, 2])
        if (!far && !city.available(x, z, 58)) {
          cols = 3
          rows = 2
        }
        const w = 98 / cols,
          d = 80 / rows
        for (let col = 0; col < cols; col++) {
          for (let row = 0; row < rows; row++) {
            const parcel = block.offset(w * (col + 0.5) - 49, d * (row + 0.5) - 40)
            const width = w * city.range(0.64, 0.96),
              depth = d * city.range(0.7, 0.97)
            if (
              zone(parcel.x, parcel.z) !== id ||
              !city.available(parcel.x, parcel.z, Math.hypot(width, depth) * 0.46)
            )
              continue
            development(parcel, width, depth, height * city.range(0.78, 1.31), distance)
            if (distance < 1320) occupied.push([parcel.x, parcel.z, Math.hypot(width, depth) * 0.49])
          }
        }
      }
    }
  }
  occupied.forEach((parcel) => city.reserve(...parcel))
  infill(city)
  // Far silhouettes merge into the atmospheric panorama beyond the playable districts.
  for (let k = 0; k < 1890; k++) {
    const az = city.range(0, Math.PI * 2),
      r = city.range(2230, 3700)
    const plot = new Plot(city, Math.cos(az) * r, Math.sin(az) * r, az + 0.6)
    if (!city.available(plot.x, plot.z, 63)) continue
    plot.block(
      city.range(49, 156),
      city.range(36, 124),
      0,
      city.range(71, 333),
      city.item([0, 3, 6, 7, 8, 11]),
      0xaccffc,
      city.range(0.49, 1),
    )
  }
}
