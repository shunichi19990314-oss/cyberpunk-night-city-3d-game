import type { StreetCar } from './city/actors'

type Position = { x: number; z: number }
const { abs, sin, cos, max } = Math

// Half extents in vehicle-local coordinates, including bumpers and wheels.
export const vx7 = { w: 1.1, l: 2.35 }
const traffic = [{ w: 1, l: 2.16 }, { w: 0.96, l: 2.02 }, { w: 1.07, l: 2.37 }]

export function touchesCar(x: number, z: number, radius: number, center: Position, yaw: number, kind?: StreetCar['kind']) {
  const dx = x - center.x, dz = z - center.z
  if (abs(dx) > 3 + radius || abs(dz) > 3 + radius) return false
  const { w, l } = kind === undefined ? vx7 : traffic[kind]
  const c = cos(yaw), s = sin(yaw)
  return max(0, abs(dx * c - dz * s) - w) ** 2 + max(0, abs(dx * s + dz * c) - l) ** 2 < radius ** 2
}

// Separating axes of the VX-7 and the other car. This also checks corners
// swept by steering in place, without blocking traffic in the adjacent lane.
export function carsOverlap(a: Position, yaw: number, b: Position, otherYaw: number, kind?: StreetCar['kind']) {
  const dx = b.x - a.x, dz = b.z - a.z
  if (abs(dx) > 6 || abs(dz) > 6) return false
  const { w, l } = kind === undefined ? vx7 : traffic[kind]
  const c = abs(cos(yaw - otherYaw)), s = abs(sin(yaw - otherYaw))
  return abs(dx * cos(yaw) - dz * sin(yaw)) < vx7.w + w * c + l * s &&
    abs(dx * sin(yaw) + dz * cos(yaw)) < vx7.l + w * s + l * c &&
    abs(dx * cos(otherYaw) - dz * sin(otherYaw)) < w + vx7.w * c + vx7.l * s &&
    abs(dx * sin(otherYaw) + dz * cos(otherYaw)) < l + vx7.w * s + vx7.l * c
}
