import { BoxGeometry, CylinderGeometry, Group, Mesh, MeshBasicMaterial, type Object3D } from 'three'

const steel = 0x52627f,
  dark = 0x263048,
  black = 0x151727,
  ice = 0x26eafa,
  red = 0xff183b,
  yellow = 0xffcc32
function box(
  parent: Group,
  color: number,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  angle = 0,
) {
  const obj = new Mesh(new BoxGeometry(w, h, d), new MeshBasicMaterial({ color }))
  obj.position.set(x, y, z)
  obj.rotation.x = angle
  parent.add(obj)
  return obj
}
export function vehicle() {
  const g = new Group()
  box(g, black, 0, 0.41, 0, 2.12, 0.38, 4.65)
  box(g, steel, 0, 0.69, 0, 2.09, 0.36, 4.46)
  box(g, dark, 0, 0.9, 0.16, 1.94, 0.22, 3.85)
  box(g, black, 0, 1.14, 0.17, 1.86, 0.55, 1.96)
  box(g, 0x294563, 0, 1.17, -0.93, 1.85, 0.085, 1.22, -0.56)
  box(g, dark, 0, 1.2, 1.22, 1.88, 0.09, 0.94, 0.6)
  box(g, yellow, 0, 1.49, 0.16, 1.94, 0.085, 1.42)
  box(g, yellow, 0, 0.89, -1.89, 2.08, 0.08, 0.81, 0.08)
  box(g, black, 0, 0.68, 2.25, 2.12, 0.24, 0.12)
  box(g, red, 0, 0.68, 2.32, 2.02, 0.08, 0.03)
  box(g, ice, 0, 0.61, -2.25, 2.05, 0.07, 0.08)
  box(g, steel, 0, 0.41, 2.34, 0.5, 0.17, 0.02)
  box(g, dark, 0, 1.1, 2.08, 2.22, 0.075, 0.35)
  for (const s of [-1, 1]) {
    box(g, black, s * 0.72, 0.98, 2.08, 0.09, 0.26, 0.1)
    box(g, yellow, s * 1.06, 0.78, 0, 0.055, 0.28, 4.4)
    box(g, ice, s * 1.065, 0.23, 0, 0.06, 0.04, 4.5)
    box(g, steel, s * 1.05, 1.12, -0.76, 0.32, 0.11, 0.24)
    box(g, steel, s * 0.96, 1.22, 0.34, 0.06, 0.54, 0.1)
    for (const z of [-1.49, 1.49]) {
      for (const [r, col, offset] of [
        [0.43, black, 1],
        [0.3, steel, 1.02],
        [0.24, dark, 1.03],
        [0.11, ice, 1.04],
      ]) {
        const wheel = new Mesh(new CylinderGeometry(r, r, 0.31, 16), new MeshBasicMaterial({ color: col }))
        wheel.position.set(s * offset, 0.435, z)
        wheel.rotation.z = Math.PI / 2
        g.add(wheel)
      }
    }
  }
  return g
}
export function guard() {
  const g = new Group(),
    legs: Group[] = []
  box(g, dark, 0, 1.21, 0, 0.57, 0.65, 0.36)
  box(g, 0x8c293d, 0, 1.36, 0.1, 0.62, 0.36, 0.26)
  box(g, red, 0, 1.39, 0.24, 0.46, 0.044, 0.02)
  box(g, black, 0, 0.98, 0, 0.62, 0.13, 0.43)
  box(g, steel, 0, 1.73, 0, 0.38, 0.39, 0.35)
  box(g, black, 0, 1.69, 0.11, 0.39, 0.27, 0.22)
  box(g, red, 0, 1.77, 0.23, 0.38, 0.07, 0.02)
  for (const s of [-1, 1]) {
    box(g, 0xbc2637, s * 0.37, 1.42, 0, 0.22, 0.24, 0.42)
    box(g, steel, s * 0.37, 1.21, 0.08, 0.18, 0.33, 0.19, -0.5)
    box(g, black, s * 0.32, 1.22, 0.31, 0.2, 0.18, 0.47)
    const leg = new Group()
    leg.position.set(s * 0.17, 0.93, 0)
    legs.push(leg)
    g.add(leg)
    box(leg, dark, 0, -0.4, 0, 0.24, 0.87, 0.25)
    box(leg, steel, 0, -0.48, 0.1, 0.25, 0.24, 0.13)
    box(leg, black, 0, -0.8, 0.05, 0.26, 0.23, 0.38)
  }
  box(g, black, 0, 1.31, 0.47, 0.71, 0.16, 0.21)
  box(g, steel, 0.14, 1.34, 0.61, 0.16, 0.21, 0.58)
  box(g, red, 0.14, 1.34, 0.91, 0.09, 0.08, 0.02)
  return { g, legs }
}
export function weapon() {
  const g = new Group()
  box(g, black, 0, -0.12, 0.04, 0.127, 0.33, 0.16, -0.24)
  box(g, dark, 0, 0, 0, 0.16, 0.15, 0.51)
  box(g, steel, 0, 0.048, 0, 0.163, 0.063, 0.53)
  box(g, black, 0, 0.078, -0.04, 0.145, 0.04, 0.45)
  box(g, black, 0, 0, 0.244, 0.17, 0.157, 0.062)
  for (const s of [-1, 1]) {
    box(g, yellow, s * 0.084, 0.021, -0.087, 0.012, 0.06, 0.32)
    box(g, ice, s * 0.087, -0.021, -0.1, 0.012, 0.009, 0.26)
    box(g, dark, s * 0.051, 0.11, 0.17, 0.041, 0.054, 0.083)
    box(g, ice, s * 0.051, 0.115, 0.214, 0.019, 0.013, 0.01)
    for (let i = 0; i < 5; i++) box(g, black, s * 0.085, 0.026, 0.102 + i * 0.02, 0.012, 0.091, 0.012, -0.3)
  }
  box(g, ice, 0, 0.026, 0.277, 0.101, 0.012, 0.005)
  box(g, steel, 0, 0.116, -0.218, 0.025, 0.04, 0.03)
  const flash = box(g, 0xffe779, 0, 0.03, -0.38, 0.1, 0.1, 0.28)
  flash.material.color.multiplyScalar(4)
  return { g, flash }
}
export function release(root: Object3D) {
  root.traverse((o) => {
    if (o instanceof Mesh) {
      o.geometry.dispose()
      o.material.dispose()
    }
  })
}
