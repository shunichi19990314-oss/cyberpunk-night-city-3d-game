import { MathUtils, PerspectiveCamera } from 'three'
import type { Rooftop } from './geometry'

export type View = {
  x: number
  y: number
  z: number
  radius: number
  tilt: number
  bearing: number
}

export const fov = 43
export const focal = Math.tan(MathUtils.degToRad(fov / 2))

export function overview(aspect: number): View {
  const narrow = MathUtils.clamp((1.48 - aspect) / 1.03, 0, 1)
  return { x: 0, y: 60, z: 0, radius: 1875 + narrow * 1060, tilt: 35 + narrow * 3, bearing: 0 }
}

export function look(camera: PerspectiveCamera, view: View, rooftops: Rooftop[] = []) {
  // Narrowing the lens at the zenith keeps the map scale constant as perspective flattens.
  camera.fov = fov - 34 * MathUtils.smoothstep(view.tilt, 74, 90)
  const range = (view.radius * focal) / Math.tan(MathUtils.degToRad(camera.fov / 2))
  camera.near = Math.max(3, range * 0.045)
  camera.updateProjectionMatrix()
  const tilt = MathUtils.degToRad(view.tilt)
  const yaw = MathUtils.degToRad(view.bearing)
  const distance = Math.cos(tilt) * range
  camera.position.set(
    view.x + Math.sin(yaw) * distance,
    view.y + Math.sin(tilt) * range,
    view.z + Math.cos(yaw) * distance,
  )
  // Raise close orbits gently over roofs instead of letting the eye travel through a tower.
  let lift = 0
  const eye = camera.position
  if (eye.y < 555) {
    for (const [x, z, r, top] of rooftops) {
      if (top + 19 <= eye.y || Math.abs(x - eye.x) > r + 140 || Math.abs(z - eye.z) > r + 140) continue
      const gap = Math.hypot(x - eye.x, z - eye.z) - r
      const strength = 1 - MathUtils.smoothstep(gap, 16, Math.min(140, 62 + top * 0.23))
      lift = Math.max(lift, (top + 19 - eye.y) * strength)
    }
  }
  eye.y += lift
  const target = view.y + lift * 0.28
  camera.lookAt(view.x, target, view.z)
  camera.updateMatrixWorld()
  return Math.hypot(distance, eye.y - target)
}
