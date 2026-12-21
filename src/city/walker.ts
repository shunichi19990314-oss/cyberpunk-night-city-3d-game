import { MathUtils, Vector3, type PerspectiveCamera } from 'three'
import type { StreetPlan } from './streets'
import type { Vec2 } from './geometry'
import type { View } from './view'
import { moveIndoor, type InteriorMeta, type InteriorRoom } from './interiors'

const { degToRad, clamp } = MathUtils
type Spawn = [x: number, z: number, bearing: number, pitch: number]
export type Prompt = {
  type: 'enter' | 'exit' | 'elevator' | 'talk'
  label: string
  sub?: string
  accent: string
}
export type Dialogue = { speaker: string; role: string; text: string; accent: string }
export type DoorDot = { x: number; z: number; accent: string; isLandmark?: boolean }
export type Location = {
  x: number
  z: number
  yaw: number
  indoor?: InteriorMeta
  prompt?: Prompt
  dialogue?: Dialogue
  doors?: DoorDot[]
  transition?: number
}

export const walkKeys = new Set([
  'w',
  'a',
  's',
  'd',
  'q',
  'e',
  'arrowleft',
  'arrowright',
  'arrowup',
  'arrowdown',
  'shift',
])

// Each district has a street entrance and a walkable approach to each of its two landmarks.
const startingPoints: Spawn[][] = [
  [
    [75.7, 103.4, -21.2, 9],
    [-88, -29, -18, 18],
    [148, -121, -2, 19],
  ],
  [
    [-383, 392, 10.9, 16],
    [-397, 303, 20, 23],
    [-695, 374, -32, 24],
  ],
  [
    [-750, -871, 155, 12],
    [-767, -832, 173, 22],
    [-647, -1003, 155, 8],
  ],
  [
    [752, -93, -15, 12],
    [928, -208, 6, 18],
    [737, -64, -60, 12],
  ],
  [
    [350, 713, -31, 19],
    [398, 693, 10, 29],
    [873, 447, 38, 16],
  ],
  [
    [-242, 653, 183, 21],
    [-262, 659, -163, 24],
    [-305, 711, 0, 15],
  ],
]

export class Walker {
  private keys = new Map<string, number>()
  private axis: Vec2 = [0, 0]
  private destination?: Vec2
  private last = 0
  private start: Spawn = startingPoints[0][0]
  private phase = 0
  private bob = 0
  private pitch = 0
  room: InteriorRoom | null = null
  outdoor: { x: number; z: number; yaw: number } | null = null
  yaw = 0
  x = 0
  z = 0
  blocked?: (x: number, z: number) => boolean

  constructor(
    readonly plan: StreetPlan,
    private reduced: boolean,
  ) {}

  spawn(area: number, spot: number, view: View) {
    const [x, z, bearing, pitch] = startingPoints[area]?.[spot + 1] ?? [view.x, view.z, view.bearing, 9]
    const [u, v] = this.plan.nearest(x, z, degToRad(bearing))
    this.start = [u, v, bearing, pitch]
    this.reset()
  }

  reset() {
    this.stop()
    if (this.room) {
      const s = this.room.spawn
      this.x = s.x
      this.z = s.z
      this.yaw = s.yaw
      this.pitch = s.pitch
      return
    }
    const [x, z, bearing, pitch] = this.start
    this.x = x
    this.z = z
    this.yaw = degToRad(bearing)
    this.pitch = degToRad(pitch)
  }

  enterRoom(room: InteriorRoom, exitPose?: { x: number; z: number; yaw: number }) {
    this.stop()
    if (exitPose) this.outdoor = exitPose
    this.room = room
    this.x = room.spawn.x
    this.z = room.spawn.z
    this.yaw = room.spawn.yaw
    this.pitch = room.spawn.pitch
  }

  exitRoom() {
    this.stop()
    if (this.outdoor) {
      const [u, v] = this.plan.clear(this.outdoor.x, this.outdoor.z, 0.5)
        ? [this.outdoor.x, this.outdoor.z]
        : this.plan.nearest(this.outdoor.x, this.outdoor.z, this.outdoor.yaw)
      this.x = u
      this.z = v
      this.yaw = this.outdoor.yaw
      this.pitch = 0.08
    }
    this.room = null
    this.outdoor = null
  }

  stop() {
    this.keys.clear()
    this.axis = [0, 0]
    this.last = 0
    this.destination = undefined
    this.bob = 0
  }

  turn(dx: number, dy: number, sensitivity: number) {
    this.yaw -= dx * sensitivity
    this.pitch = clamp(this.pitch - dy * sensitivity, -1.3, 1.49)
    this.destination = undefined
  }

  get moving() {
    return (
      this.keys.size > Number(this.keys.has('shift')) ||
      this.axis[0] !== 0 ||
      this.axis[1] !== 0 ||
      !!this.destination
    )
  }

  private changeInput() {
    const time = performance.now()
    this.advance(time)
    this.last = time
    this.destination = undefined
  }

  key(key: string, pressed: boolean) {
    if (pressed === this.keys.has(key)) return
    this.changeInput()
    if (pressed) this.keys.set(key, this.last)
    else {
      // Give a short key tap a small, predictable step even between rendered frames.
      const until = this.keys.get(key)! + 95
      if (key !== 'shift' && this.last < until) {
        this.advance(until)
        this.last = performance.now()
      }
      this.keys.delete(key)
    }
  }

  stick(x: number, y: number) {
    this.changeInput()
    this.axis = [x, y]
  }

  walkTo(camera: PerspectiveCamera, x: number, y: number) {
    this.changeInput()
    const dir = new Vector3(x, y, 0.5).unproject(camera).sub(camera.position).normalize()
    const eyeY = this.room ? camera.position.y - this.room.origin[1] : camera.position.y
    const maxStep = this.room ? 14 : 45
    const scale = dir.y < -0.03 ? Math.min(maxStep, -eyeY / dir.y) : this.room ? 4 : 10
    this.destination = [this.x + dir.x * scale, this.z + dir.z * scale]
  }

  advance(time: number) {
    const elapsed = clamp((time - this.last) / 1000, 0, 0.25)
    this.last = Math.max(this.last, time)
    if (!elapsed || !this.moving) return false
    const held = (key: string) => +this.keys.has(key)
    const spin = held('q') - held('e') + held('arrowleft') - held('arrowright')
    this.yaw += spin * elapsed * 1.8
    const side = held('d') - held('a') + this.axis[0]
    const forward = held('w') - held('s') + held('arrowup') - held('arrowdown') - this.axis[1]
    const co = Math.cos(this.yaw),
      si = Math.sin(this.yaw)
    let dx = side * co - forward * si,
      dz = -side * si - forward * co
    const sprinting = held('shift') || Math.hypot(...this.axis) > 0.92
    const speed = this.room ? (sprinting ? 9.2 : 4.4) : sprinting ? 16 : 6.4
    const stride = speed * elapsed
    if (this.destination) {
      dx = this.destination[0] - this.x
      dz = this.destination[1] - this.z
    }
    const length = Math.hypot(dx, dz)
    const amount = this.destination ? Math.min(1, stride / Math.max(length, 0.001)) : stride / Math.max(1, length)
    const [u, v] = this.room
      ? moveIndoor(this.room, this.x, this.z, dx * amount, dz * amount)
      : this.plan.move(this.x, this.z, dx * amount, dz * amount, this.blocked)
    const distance = Math.hypot(this.x - u, this.z - v)
    this.x = u
    this.z = v
    if (this.destination && (length <= stride || distance < stride * 0.25)) this.destination = undefined
    this.phase += distance * 2.62
    this.bob = this.reduced || !distance ? 0 : Math.sin(this.phase) * 0.031
    return true
  }

  look(camera: PerspectiveCamera) {
    camera.fov = (this.room ? 74 : 72) + clamp(1.32 - camera.aspect, 0, 1) * 18
    camera.near = 0.1
    if (this.room) {
      const [ox, oy, oz] = this.room.origin
      camera.position.set(ox + this.x, oy + 1.72 + this.bob, oz + this.z)
    } else {
      camera.position.set(this.x, 1.78 + this.plan.deck(this.x, this.z) + this.bob, this.z)
    }
    camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ')
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
  }
}
