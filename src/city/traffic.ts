import { CanvasTexture, DataTexture, LinearFilter, RepeatWrapping } from 'three'
import type { City } from './geometry'

// One repeatable strip per direction. The road shader scrolls the two halves in opposite directions.
export function makeTrails(city: City) {
  const canvas = document.createElement('canvas')
  canvas.width = 1536
  canvas.height = 128
  const ctx = canvas.getContext('2d')!
  ctx.fillRect(0, 0, 1536, 128)
  ctx.globalCompositeOperation = 'lighter'
  for (let i = 0; i < 6; i++) {
    const side = i < 3 ? 1 : -1
    const y = i * 20 + 14
    for (let j = 0; j < 17; j++) {
      const x = city.random() * 1536
      const length = city.range(18, 116)
      const col =
        i < 3 ? city.item(['#ff3b0b', '#ff1607', '#ff5110']) : city.item(['#93daff', '#ffd486', '#ffefcb'])
      for (const offset of [0, 1536 * side]) {
        const head = x + offset,
          tail = head - side * length
        const grad = ctx.createLinearGradient(head, 0, tail, 0)
        grad.addColorStop(0, col)
        grad.addColorStop(1, col + '00')
        ctx.fillStyle = grad
        ctx.globalAlpha = 0.19
        ctx.fillRect(head, y - 8, tail - head, 16)
        ctx.globalAlpha = 0.93
        ctx.fillRect(head, y - 4, tail - head, 3)
        ctx.fillRect(head, y + 1, tail - head, 3)
        ctx.fillStyle = col
        ctx.shadowBlur = 8
        ctx.shadowColor = col
        ctx.fillRect(head, y - 4, -side * 8, 8)
        ctx.shadowBlur = 0
      }
    }
  }
  const tex = new CanvasTexture(canvas)
  tex.wrapS = RepeatWrapping
  return tex
}

export function makeNoise(city: City) {
  const pixels = new Uint8Array(256 * 256 * 4)
  for (let i = 0; i < pixels.length; i++) pixels[i] = Math.floor(city.random() * 256)
  const tex = new DataTexture(pixels, 256, 256)
  tex.wrapS = tex.wrapT = RepeatWrapping
  tex.minFilter = tex.magFilter = LinearFilter
  tex.needsUpdate = true
  return tex
}
