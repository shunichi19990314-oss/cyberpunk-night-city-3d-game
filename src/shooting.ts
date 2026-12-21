import { Box3, Ray, Raycaster, Vector3, type PerspectiveCamera } from 'three'
import type { Game } from './game'
import type { Pedestrian, StreetCar } from './city/actors'

type Target =
  | { kind: 'guard'; actor: Game['guards'][number]; head: boolean }
  | { kind: 'person'; actor: Pedestrian }
  | { kind: 'car'; actor: StreetCar | Game['cars'][number] }

const range = 180
const up = new Vector3(0, 1, 0)

export function traceShot(game: Game) {
  const { cam, p, r } = game
  const origin = cam.position, direction = cam.getWorldDirection(new Vector3())
  const caster = new Raycaster(origin, direction, 0.1, range), ray = caster.ray
  let distance = range, target: Target | undefined
  if (p.room) {
    for (const grid of game.roomSurfaces) distance = grid.trace(ray, distance)
  } else {
    for (const grid of game.citySurfaces) distance = grid.trace(ray, distance)
    for (const grid of r.details.surfaces.values()) distance = grid.trace(ray, distance)

    for (const actor of game.cars) {
      if (!actor.visible || origin.distanceTo(actor.position) > distance + 3) continue
      actor.updateWorldMatrix(true, true)
      caster.far = distance
      const [hit] = caster.intersectObject(actor)
      if (hit && hit.distance < distance) {
        distance = hit.distance
        target = { kind: 'car', actor }
      }
    }

    // Street actors are placed by the vertex shader. Test just their local
    // volumes, rather than raycasting the entire instanced draw call.
    const local = new Ray(), bounds = new Box3(), point = new Vector3()
    const box = (w: number, base: number, top: number, back: number, front: number) => {
      bounds.min.set(-w, base, back)
      bounds.max.set(w, top, front)
      return local.intersectBox(bounds, point) ? local.origin.distanceTo(point) : Infinity
    }
    for (const actor of r.life.streetCars) {
      if (!actor.hp) continue
      local.origin.copy(origin).sub(point.set(actor.x, actor.y, actor.z)).applyAxisAngle(up, -actor.yaw)
      local.direction.copy(direction).applyAxisAngle(up, -actor.yaw)
      const t = actor.kind === 1 ? box(0.96, 0.08, 1.8, -2.02, 2.02)
        : actor.kind === 2 ? Math.min(box(1.07, 0.08, 1.02, -2.37, 2.35), box(0.94, 1, 1.72, -0.95, 1.92))
        : Math.min(box(1, 0.08, 0.84, -2.16, 2.12), box(0.8, 0.74, 1.23, -0.58, 1.15))
      if (t >= 0.1 && t < distance) {
        distance = t
        target = { kind: 'car', actor }
      }
    }
    local.direction.copy(direction)
    for (const actor of r.life.pedestrians) {
      if (!actor.hp) continue
      const s = actor.scale
      local.origin.copy(origin).sub(point.set(actor.x, actor.y, actor.z))
      const body = box(0.34 * s, 0, 1.84 * s, -0.3 * s, 0.3 * s)
      const t = actor.umbrella ? Math.min(body, box(0.55 * s, 1.96 * s, 2.2 * s, -0.6 * s, 0.5 * s)) : body
      if (t >= 0.1 && t < distance) {
        distance = t
        target = { kind: 'person', actor }
      }
    }
    for (const actor of game.guards) {
      if (!actor.hp || !actor.g.visible) continue
      const v = actor.g.position.clone().sub(origin)
      v.y += 1.2
      const t = direction.dot(v), a = direction.clone().multiplyScalar(t).sub(v)
      const tolerance = Math.min(0.5, t * 0.025)
      if (t <= 0 || t >= distance || Math.hypot(a.x, a.z) > 0.55 + tolerance ||
        a.y < -1.2 - tolerance || a.y > 0.82 + tolerance) continue
      distance = t
      target = { kind: 'guard', actor, head: a.y > 0.41 }
    }
  }
  return { point: ray.at(distance, new Vector3()), hit: distance < range, target }
}

export type Shot = {
  point: Vector3
  time: number
  hit: boolean
  color: string
  damage: number
  kill: boolean
  smoke: boolean
  explosion: boolean
}

// Project the endpoints each frame so sparks and numbers stay at the hit when
// the player turns. The same short-lived overlay works with both renderers.
export function projectShots(shots: Shot[], camera: PerspectiveCamera, muzzle: Vector3, time: number) {
  muzzle.project(camera)
  return shots.flatMap((shot) => {
    const age = time - shot.time, p = shot.point.clone().project(camera)
    if (p.z > 1 || p.z < -1 || Math.abs(p.x) > 1.2 || Math.abs(p.y) > 1.2) return []
    return [{ ...shot, age, x: 50 + p.x * 50, y: 50 - p.y * 50,
      mx: 50 + muzzle.x * 50, my: 50 - muzzle.y * 50,
      size: Math.min(260, Math.max(36, 1500 / camera.position.distanceTo(shot.point))) }]
  })
}
