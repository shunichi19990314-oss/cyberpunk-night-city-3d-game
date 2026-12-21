import { ShaderMaterial, type BufferGeometry, type PerspectiveCamera, type Texture } from 'three'
import { StreetDetails } from './frontage'
import { CityLife } from './actors'
import type { InteriorRoom } from './interiors'
import { streetAngles, streetGrid } from './streets'
import type { City } from './geometry'
import type { Highway } from './transport'

// Browsers without WebGL use the aerial stills. On foot we still need perspective and
// parallax, so rasterize the nearby city batches, using their original positions and UVs.
type Vertex = { x: number; y: number; depth: number; u: number; v: number }
const vertices = (size: number) => Array.from({ length: size }, () => ({ x: 0, y: 0, depth: 0, u: 0, v: 0 }))
const near = 0.13

function pixels(texture: Texture) {
  const image = texture.image as HTMLImageElement
  const canvas = document.createElement('canvas')
  canvas.width = image.width
  canvas.height = image.height
  const context = canvas.getContext('2d')!
  context.drawImage(image, 0, 0)
  return context.getImageData(0, 0, image.width, image.height)
}

export function canvasWalk(canvas: HTMLCanvasElement, city: City, highways: Highway[], materials: Texture[]) {
  const ctx = canvas.getContext('2d', { alpha: false })
  if (!ctx) throw new Error('No graphics context available')
  const textures: ImageData[] = []
  const walls = city.walls.geometry(),
    roads = city.roads.geometry(),
    water = city.river.geometry()
  const material = new ShaderMaterial()
  const details = new StreetDetails(city.streets, material)
  const life = new CityLife(city.streets, highways, {})
  let activeRoom: InteriorRoom | null = null
  const quad = vertices(4),
    clipped = vertices(6)
  let frame: ImageData,
    depth: Float32Array,
    width = 0,
    height = 0,
    focal = 0

  function triangle(a: Vertex, b: Vertex, c: Vertex, kind: number, color: Float32Array, offset: number) {
    const bx = b.x - a.x,
      by = b.y - a.y,
      cx = c.x - a.x,
      cy = c.y - a.y
    const det = bx * cy - cx * by
    if (Math.abs(det) < 0.1 || (det > 0 && kind !== -10)) return
    const left = Math.max(0, Math.ceil(Math.min(a.x, b.x, c.x)))
    const right = Math.min(width - 1, Math.floor(Math.max(a.x, b.x, c.x)))
    const start = Math.max(0, Math.ceil(Math.min(a.y, b.y, c.y)))
    const end = Math.min(height - 1, Math.floor(Math.max(a.y, b.y, c.y)))
    if (start > end || left > right) return
    const isFloorTile = kind <= -5 && kind >= -8
    const tex =
      kind === -4 || isFloorTile ? textures[3] : kind === -3 ? textures[2] : kind === -2 ? textures[1] : textures[0]
    const tileId = isFloorTile ? Math.round(-kind - 5) : 0
    const tw = kind >= 0 ? tex.width / 4 : isFloorTile ? tex.width / 2 : tex.width,
      th = kind >= 0 ? tex.height / 4 : isFloorTile ? tex.height / 4 : tex.height
    const tx = kind >= 0 ? (kind % 4) * tw : isFloorTile ? (tileId % 2) * tw : 0,
      ty = kind >= 0 ? Math.floor(kind / 4) * th : isFloorTile ? (2 + Math.floor(tileId / 2)) * th : 0
    const shade = kind >= 0 ? 1.38 : kind === -2 ? 0.84 : 1.02
    const r = color[offset] * shade,
      g = color[offset + 1] * shade,
      blue = color[offset + 2] * shade
    const target = frame.data,
      src = tex.data
    const fog =
      activeRoom && !activeRoom.openSky
        ? 1
        : 1 - Math.min(1, 1 / Math.max(0.001, (a.depth + b.depth + c.depth) * 133))
    for (let y = start; y <= end; y++) {
      let k = ((left - a.x) * cy - (y - a.y) * cx) / det,
        l = ((y - a.y) * bx - (left - a.x) * by) / det
      for (let x = left; x <= right; x++, k += cy / det, l -= by / det) {
        if (k < -0.00001 || l < -0.00001 || k + l > 1.00001) continue
        const m = 1 - k - l,
          d = m * a.depth + k * b.depth + l * c.depth,
          i = y * width + x
        if (depth[i] >= d) continue
        depth[i] = d
        let red = 195 * r,
          green = 195 * g,
          B = 195 * blue
        if (kind === -10 || kind === -11) {
          red = 17
          green = kind === -11 ? 66 : 32
          B = kind === -11 ? 99 : 53
        } else if (kind !== -1 && kind !== -9) {
          const u = (m * a.u + k * b.u + l * c.u) / d,
            v = (m * a.v + k * b.v + l * c.v) / d
          const col = Math.floor((u - Math.floor(u)) * tw),
            row = th - 1 - Math.floor((v - Math.floor(v)) * th)
          const index = ((ty + row) * tex.width + tx + col) * 4
          red = src[index] * r
          green = src[index + 1] * g
          B = src[index + 2] * blue
        }
        target[i * 4] = red * fog + 10 * (1 - fog)
        target[i * 4 + 1] = green * fog + 5 + 38 * (1 - fog)
        target[i * 4 + 2] = B * fog + 12 + 69 * (1 - fog)
      }
    }
  }

  function project(batch: BufferGeometry, camera: PerspectiveCamera, override?: number) {
    const pos = batch.getAttribute('position')
    if (!('data' in pos)) return
    const data = pos.data.array as Float32Array,
      mat = camera.matrixWorldInverse.elements
    for (let p = 0; p < pos.count * 9; p += 36) {
      const x0 = data[p] - camera.position.x,
        z0 = data[p + 2] - camera.position.z
      if (x0 * x0 + z0 * z0 > 220000) continue
      const kind = override ?? data[p + 8]
      let covered = 0
      for (let i = 0; i < 4; i++) {
        const j = p + i * 9,
          x = data[j],
          y = data[j + 1],
          z = data[j + 2],
          v = quad[i]
        v.x = mat[0] * x + mat[4] * y + mat[8] * z + mat[12]
        v.y = mat[1] * x + mat[5] * y + mat[9] * z + mat[13]
        v.depth = -(mat[2] * x + mat[6] * y + mat[10] * z + mat[14])
        v.u = data[j + 3]
        v.v = data[j + 4]
        if (v.depth >= near) covered++
      }
      if (!covered) continue
      // Clip against the eye plane before dividing by depth, particularly alongside a wall.
      let n = 0
      for (let i = 0; i < 4; i++) {
        const a = quad[i],
          b = quad[(i + 1) % 4]
        if (a.depth >= near) Object.assign(clipped[n++], a)
        if (a.depth < near !== b.depth < near) {
          const t = (near - a.depth) / (b.depth - a.depth),
            v = clipped[n++]
          v.depth = near
          v.x = a.x + (b.x - a.x) * t
          v.y = a.y + (b.y - a.y) * t
          v.u = a.u + (b.u - a.u) * t
          v.v = a.v + (b.v - a.v) * t
        }
      }
      for (let i = 0; i < n; i++) {
        const v = clipped[i]
        v.depth = 1 / v.depth
        v.x = width / 2 + v.x * focal * v.depth
        v.y = height / 2 - v.y * focal * v.depth
        v.u *= v.depth
        v.v *= v.depth
      }
      for (let i = 1; i < n - 1; i++) triangle(clipped[0], clipped[i], clipped[i + 1], kind, data, p + 5)
    }
  }

  function pavement(camera: PerspectiveCamera) {
    const m = camera.matrixWorld.elements,
      p = camera.position,
      colors = frame.data
    const angle = streetAngles[streetGrid(p.x, p.z)],
      cos = Math.cos(angle),
      sin = Math.sin(angle)
    const horizon = height / 2 - (focal * m[9]) / m[5]
    for (let y = 0; y < height; y++) {
      const v = (height / 2 - y) / focal,
        dy = m[5] * v - m[9]
      const dist = dy < 0 ? -p.y / dy : Infinity
      for (let x = 0; x < width; x++) {
        const i = y * width + x
        if (depth[i] !== 0 && depth[i] >= 1 / dist) continue
        const j = i * 4
        if (dist > 469) {
          const haze = Math.max(0, 1 - (Math.abs(y - horizon) / height) * 2.35)
          colors[j] = 7
          colors[j + 1] = 17 + haze * 26
          colors[j + 2] = 36 + haze * 49
          continue
        }
        const u = (x - width / 2) / focal
        const wx = p.x + dist * (m[0] * u + m[4] * v - m[8]),
          wz = p.z + dist * (m[2] * u + m[6] * v - m[10])
        const a = wx * cos + wz * sin + 4,
          b = wz * cos - wx * sin + 4
        const q = Math.min(Math.abs(a - Math.round(a / 112) * 112), Math.abs(b - Math.round(b / 94) * 94))
        const stripe = q < 0.12 ? 1 : Math.abs(q - 5) < 0.07 ? 0.65 : 0
        const jitter = (Math.sin(Math.floor(wx * 19) + Math.floor(wz * 14) * 184.7) + Math.sin(wz * 161.31)) * 3
        const row = Math.max(0, Math.min(y - 1, Math.floor(horizon * 2 - y + jitter)))
        const s = Math.max(0, (row * width + x) * 4),
          shine = q < 5 ? 0.42 : 0.22
        colors[j] = 14 + 146 * stripe + colors[s] * shine + jitter
        colors[j + 1] = 25 + 116 * stripe + colors[s + 1] * shine + jitter
        colors[j + 2] = 42 + 51 * stripe + colors[s + 2] * shine + jitter
      }
    }
  }

  function render(camera: PerspectiveCamera, _radius = 0, time = 1) {
    if (!textures.length) textures.push(...materials.map(pixels))
    const scale = Math.min(1, Math.sqrt(340000 / (canvas.clientWidth * canvas.clientHeight)))
    const w = Math.round(canvas.clientWidth * scale),
      h = Math.round(canvas.clientHeight * scale)
    if (w !== width || h !== height) {
      width = canvas.width = w
      height = canvas.height = h
      frame = ctx!.createImageData(width, height)
      for (let i = 3; i < frame.data.length; i += 4) frame.data[i] = 255
      depth = new Float32Array(width * height)
    }
    focal = (camera.projectionMatrix.elements[5] * height) / 2
    depth.fill(0)
    const enclosed = !!activeRoom && !activeRoom.openSky
    if (enclosed && activeRoom) {
      const data = frame.data
      for (let i = 0; i < data.length; i += 4) {
        data[i] = 8
        data[i + 1] = 14
        data[i + 2] = 26
      }
      life.updateIndoor(activeRoom.npcs, activeRoom.cars, activeRoom.origin, time, false)
      const actors = life.buildFallbackBatch()
      project(actors, camera)
      actors.dispose()
      project(activeRoom.walls, camera)
      project(activeRoom.floorGeom, camera)
    } else {
      if (!activeRoom) {
        details.update(camera.position.x, camera.position.z)
        life.updateOutdoor(
          camera.position.x,
          camera.position.z,
          camera.position.x,
          camera.position.z,
          time,
          true,
          0,
          true,
        )
        for (const mesh of details.children)
          if ('geometry' in mesh) project(mesh.geometry as BufferGeometry, camera)
      } else {
        life.updateIndoor(activeRoom.npcs, activeRoom.cars, activeRoom.origin, time, false)
        project(activeRoom.walls, camera)
      }
      const actors = life.buildFallbackBatch()
      project(actors, camera)
      actors.dispose()
      project(walls, camera)
      project(roads, camera, -10)
      project(water, camera, -11)
      pavement(camera)
    }
    ctx!.putImageData(frame, 0, 0)
  }

  return {
    render,
    setInterior(room: InteriorRoom | null) {
      activeRoom = room
    },
    details,
    life,
    walls,
    roads,
    simple: true,
    software: true,
    ready: () => true,
    rooftops: city.rooftops,
    streets: city.streets,
    dispose() {
      details.dispose()
      life.dispose()
      material.dispose()
      for (const g of [walls, roads, water, ...materials]) g.dispose()
    },
  }
}
