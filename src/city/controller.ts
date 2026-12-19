import { MathUtils, PerspectiveCamera, Vector3 } from 'three'
import { districts } from '../districts'
import { createRenderer, type CityRenderer, type Effects } from './renderer'
import { focal, fov, look, overview, type View } from './view'
import type { Point } from './geometry'
import { buildInterior, type Door, type InteriorKind, type InteriorRoom } from './interiors'
import { Walker, type Dialogue, type Location, type Prompt } from './walker'

type Pixel = { x: number; y: number }
type Trip = { start: number; duration: number; from: View; to: View }
export type Adapter = 'gpu' | 'software' | 'image'
export type Projection = {
  pins: (Pixel & { visible: boolean })[]
  player?: Pixel & { visible: boolean }
  bearing: number
  scale: number
  meters: number
  top: boolean
  width: number
  height: number
}

const { clamp, degToRad, lerp } = MathUtils
const deltaDegrees = (a: number, b: number) => b - a - Math.round((b - a) / 360) * 360

export class Controller {
  private abort = new AbortController()
  private renderer?: CityRenderer
  private camera = new PerspectiveCamera(fov, 1, 2, 32000)
  private observer: ResizeObserver
  private width: number
  private height: number
  private adapter?: Adapter
  private view: View
  private trip?: Trip
  private last3D?: View
  private isDefault = true
  private requested = 0
  private lastTime = 0
  private resumeTime = 0
  private clock = 1
  private firstFrame = false
  private dirty = true
  private fast = false
  private reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  private pointers = new Map<number, Pixel>()
  private rotation = false
  private dragging = false
  private person?: Walker
  private onFoot = false
  private resume = false
  private activeDoor?: Door
  private activeRoom: InteriorRoom | null = null
  private dialogue?: Dialogue
  private talkIndex = new Map<string, number>()
  private transition = 0
  private effects: Effects = { traffic: !this.reduced, roads: false, grid: false }

  constructor(
    private canvas: HTMLCanvasElement,
    private backdrop: HTMLElement,
    private report: (projection: Projection) => void,
    private status: (mode: Adapter) => void,
    private locate: (pos: Location) => void,
  ) {
    const { signal } = this.abort
    this.width = canvas.clientWidth
    this.height = canvas.clientHeight
    this.camera.aspect = this.width / this.height
    this.view = overview(this.camera.aspect)
    this.observer = new ResizeObserver(() => {
      this.width = canvas.clientWidth
      this.height = canvas.clientHeight
      this.camera.aspect = this.width / this.height
      if (this.isDefault) {
        this.view = overview(this.camera.aspect)
        this.trip = undefined
      }
      this.invalidate()
    })
    this.observer.observe(canvas)
    // The pins and canvas share a gesture surface so a pinch can start on a label.
    const surface = canvas.parentElement!
    surface.addEventListener('pointerdown', this.down, { signal })
    surface.addEventListener('pointermove', this.move, { signal })
    for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      surface.addEventListener(name, (e) => this.up(e as PointerEvent), { signal })
    }
    surface.addEventListener(
      'click',
      (e) => {
        if (this.dragging && e.detail > 0) e.stopPropagation()
      },
      { capture: true, signal },
    )
    surface.addEventListener('wheel', this.wheel, { passive: false, signal })
    canvas.addEventListener(
      'dblclick',
      (e) => {
        if (!this.onFoot) this.zoom(0.6, e.clientX - this.width / 2, e.clientY - this.height / 2)
      },
      { signal },
    )
    canvas.addEventListener(
      'click',
      (e) => {
        if (!this.onFoot || this.dragging || !this.person) return
        this.person.walkTo(this.camera, (2 * e.clientX) / this.width - 1, 1 - (2 * e.clientY) / this.height)
        this.invalidate()
      },
      { signal },
    )
    surface.addEventListener('contextmenu', (e) => e.preventDefault(), { signal })
    canvas.addEventListener(
      'webglcontextlost',
      (e) => {
        e.preventDefault()
        this.fallback()
      },
      { signal },
    )
    canvas.addEventListener('webglcontextrestored', () => this.init(), { signal })
    window.addEventListener('blur', () => this.pause(), { signal })
    document.addEventListener(
      'visibilitychange',
      () => {
        if (document.hidden) this.pause()
        else this.invalidate()
      },
      { signal },
    )
    this.schedule()
    void this.init()
  }

  private async init() {
    try {
      const renderer = await createRenderer(this.canvas, this.abort.signal)
      if (this.abort.signal.aborted) {
        renderer.dispose()
        return
      }
      this.renderer = renderer
      this.adapter = renderer.simple ? 'image' : renderer.software ? 'software' : 'gpu'
      if (renderer.software) this.effects.traffic = false
      this.status(this.adapter)
      this.invalidate()
    } catch (error) {
      if (this.abort.signal.aborted) return
      console.warn('Using image map:', error)
      this.fallback()
    }
  }

  private fallback() {
    this.clearRoom()
    this.onFoot = false
    this.person = undefined
    this.canvas.style.opacity = '0'
    this.renderer?.dispose()
    this.renderer = undefined
    this.firstFrame = false
    this.adapter = 'image'
    this.status(this.adapter)
    this.invalidate()
  }

  private clearRoom() {
    if (this.activeRoom) {
      this.renderer?.setInterior(null)
      this.activeRoom.dispose()
      this.activeRoom = null
    }
    this.activeDoor = undefined
    this.dialogue = undefined
  }

  dispose() {
    this.abort.abort()
    this.observer.disconnect()
    cancelAnimationFrame(this.requested)
    this.clearRoom()
    this.renderer?.dispose()
  }

  settings(effects: Effects) {
    if (
      effects.traffic === this.effects.traffic &&
      effects.grid === this.effects.grid &&
      effects.roads === this.effects.roads
    )
      return
    this.effects = { ...effects }
    this.invalidate()
  }

  get streetPlan() {
    return this.renderer?.streets
  }

  enter(area: number, spot: number, resume = false) {
    if (!this.renderer) return false
    const restore = this.person && (resume || (area < 0 && this.resume))
    this.person ??= new Walker(this.renderer.streets, this.reduced)
    if (!restore) {
      this.clearRoom()
      this.person.room = null
      this.person.outdoor = null
      const center = this.target
      const start = area < 0 && Math.hypot(center.x, center.z) < 35 && center.radius > 900 ? 0 : area
      this.person.spawn(start, spot, center)
    }
    this.view = this.target
    this.trip = undefined
    this.pointers.clear()
    this.dragging = false
    this.onFoot = true
    if (!this.person.room) this.renderer.details.update(this.person.x, this.person.z)
    this.person.look(this.camera)
    this.position()
    this.invalidate()
    return true
  }

  private openRoom(door: Door, kind: InteriorKind, saveOutdoor: boolean) {
    if (!this.renderer || !this.person) return
    const prev = this.activeRoom
    const room = buildInterior(door, kind)
    this.activeDoor = door
    this.activeRoom = room
    this.dialogue = undefined
    this.renderer.setInterior(room)
    prev?.dispose()
    const exitPose = saveOutdoor ? { x: door.outX, z: door.outZ, yaw: Math.atan2(-door.nx, -door.nz) } : undefined
    this.person.enterRoom(room, exitPose)
    if (!saveOutdoor && kind === 'lobby' && room.elevator) {
      // Stepping out of the elevator back into the 1F lobby.
      this.person.x = room.elevator.x
      this.person.z = room.elevator.z + 2.2
      this.person.yaw = Math.PI
    }
    this.transition++
    this.person.look(this.camera)
    this.position()
    this.invalidate()
  }

  exitBuilding() {
    if (!this.person || !this.activeRoom) return false
    this.clearRoom()
    this.person.exitRoom()
    this.renderer?.details.update(this.person.x, this.person.z)
    this.transition++
    this.person.look(this.camera)
    this.position()
    this.invalidate()
    return true
  }

  dismissDialogue() {
    if (!this.dialogue) return false
    this.dialogue = undefined
    this.position()
    return true
  }

  private computePrompt(): { prompt?: Prompt; door?: Door; npcIndex?: number } {
    if (!this.person || !this.renderer) return {}
    const { x, z, yaw, room } = this.person
    const fx = -Math.sin(yaw),
      fz = -Math.cos(yaw)
    if (room) {
      if (room.elevator) {
        const dx = room.elevator.x - x,
          dz = room.elevator.z - z,
          d = Math.hypot(dx, dz)
        if (d < 3.4 && (d < 1.35 || (dx * fx + dz * fz) / d > -0.15)) {
          return {
            prompt: {
              type: 'elevator',
              label: room.elevator.label,
              sub: 'ELEVATOR',
              accent: '#fff127',
            },
          }
        }
      }
      if (!room.openSky) {
        const dx = room.exit.x - x,
          dz = room.exit.z - z,
          d = Math.hypot(dx, dz)
        if (d < 2.5 && (d < 0.65 || (dx * fx + dz * fz) / d > -0.05)) {
          return { prompt: { type: 'exit', label: '外に出る', sub: 'EXIT', accent: '#22ff9e' } }
        }
      }
      let bestIdx = -1,
        bestD = 3.1
      for (let i = 0; i < room.npcs.length; i++) {
        const n = room.npcs[i]
        const d = Math.hypot(x - n.x, z - n.z)
        if (d < bestD) {
          bestD = d
          bestIdx = i
        }
      }
      if (bestIdx >= 0) {
        const n = room.npcs[bestIdx]
        const hex = '#' + n.accent.toString(16).padStart(6, '0')
        const active = this.dialogue?.speaker === n.name
        const label = active ? (n.lines.length > 1 ? '次の話を聞く' : '会話を閉じる') : `${n.name}に話しかける`
        return {
          prompt: { type: 'talk', label, sub: n.role, accent: hex },
          npcIndex: bestIdx,
        }
      }
      return {}
    }
    const door = this.renderer.details.nearestDoor(x, z, 4.9)
    if (door) {
      return {
        prompt: {
          type: 'enter',
          label: `${door.name} に入る`,
          sub: door.english,
          accent: door.accent,
        },
        door,
      }
    }
    return {}
  }

  interact() {
    if (!this.onFoot || !this.person || !this.renderer) return false
    const { prompt, door, npcIndex } = this.computePrompt()
    if (!prompt) {
      if (this.dialogue) {
        this.dialogue = undefined
        this.position()
        return true
      }
      return false
    }
    if (prompt.type === 'enter' && door) {
      this.openRoom(door, door.kind, true)
      return true
    }
    if (prompt.type === 'exit') {
      return this.exitBuilding()
    }
    if (prompt.type === 'elevator' && this.activeDoor && this.activeRoom?.elevator) {
      this.openRoom(this.activeDoor, this.activeRoom.elevator.to, false)
      return true
    }
    if (prompt.type === 'talk' && this.activeRoom && npcIndex !== undefined) {
      const npc = this.activeRoom.npcs[npcIndex]
      if (this.dialogue?.speaker === npc.name && npc.lines.length <= 1) {
        this.dialogue = undefined
        this.position()
        return true
      }
      const key = `${this.activeRoom.kind}:${npcIndex}`
      const idx = this.talkIndex.get(key) ?? 0
      this.talkIndex.set(key, idx + 1)
      this.dialogue = {
        speaker: npc.name,
        role: npc.role,
        text: npc.lines[idx % npc.lines.length],
        accent: '#' + npc.accent.toString(16).padStart(6, '0'),
      }
      this.position()
      return true
    }
    return false
  }

  leave() {
    if (!this.person || !this.onFoot) return
    this.pause()
    if (this.activeRoom) {
      this.clearRoom()
      this.person.exitRoom()
    }
    this.onFoot = false
    if (this.renderer?.simple) {
      this.canvas.style.opacity = '0'
      this.firstFrame = false
    }
    const { x, z } = this.person
    this.travel(
      { ...this.view, x, z, tilt: 57, bearing: 0, radius: this.camera.aspect < 0.75 ? 960 : 745, y: 56 },
      0,
    )
    this.resume = true
  }

  private position() {
    if (!this.person) return
    const { x, z, yaw, room } = this.person
    const { prompt } = this.computePrompt()
    // Auto-dismiss NPC dialogue once the player walks away from them.
    if (this.dialogue && prompt?.type !== 'talk') this.dialogue = undefined
    const doors =
      !room && this.renderer
        ? this.renderer.details
            .nearbyDoors(x, z, 118)
            .map((d) => ({ x: d.x, z: d.z, accent: d.accent, isLandmark: d.isLandmark }))
        : undefined
    this.locate({
      x,
      z,
      yaw,
      indoor: room ?? undefined,
      prompt,
      dialogue: this.dialogue,
      doors,
      transition: this.transition,
    })
  }

  pause() {
    this.person?.stop()
    this.pointers.clear()
    this.canvas.classList.remove('dragging')
    if (this.onFoot) this.invalidate()
  }

  step(key: string, pressed: boolean) {
    if (!this.onFoot || !this.person) return
    this.person.key(key, pressed)
    this.invalidate()
  }

  stick(x: number, y: number) {
    if (!this.onFoot || !this.person) return
    this.person.stick(x, y)
    this.invalidate()
  }

  restart() {
    this.person?.reset()
    this.invalidate()
  }

  private get target() {
    return this.trip?.to ?? this.view
  }
  private get top() {
    return this.target.tilt > 85
  }

  private travel(to: View, duration: number, home = false) {
    if (this.onFoot) return
    this.resume = false
    this.isDefault = home
    const len = Math.hypot(to.x, to.z)
    if (len > 1570) {
      to.x *= 1570 / len
      to.z *= 1570 / len
    }
    to.radius = clamp(to.radius, 172, this.adapter === 'image' ? overview(this.camera.aspect).radius : 3650)
    to.bearing = this.view.bearing + deltaDegrees(this.view.bearing, to.bearing)
    if (this.reduced || !duration) {
      this.trip = undefined
      this.view = to
    } else {
      this.trip = { start: performance.now(), duration, from: this.view, to }
    }
    this.invalidate()
  }

  home() {
    this.travel(overview(this.camera.aspect), 790, true)
  }
  north() {
    if (this.onFoot && this.person) {
      this.person.yaw = 0
      this.invalidate()
      return
    }
    this.travel({ ...this.target, bearing: 0 }, 520)
  }
  rotate(angle: number) {
    this.travel({ ...this.target, bearing: this.target.bearing + angle }, 300)
  }

  focus(view: View) {
    const narrow = clamp(1.2 - this.camera.aspect, 0, 1)
    const to = { ...view, radius: view.radius * (1 + 0.68 * narrow), y: view.y - view.radius * narrow * 0.075 }
    this.travel(to, 915)
  }

  toggleTop() {
    const v = this.target
    if (this.top) {
      this.travel(
        { ...v, tilt: this.last3D?.tilt ?? 35, y: this.last3D?.y ?? 60, bearing: this.last3D?.bearing ?? 0 },
        660,
      )
    } else {
      this.last3D = { ...v }
      this.travel({ ...v, y: 0, tilt: 89.99, bearing: 0 }, 670)
    }
  }

  private translate(view: View, dx: number, dy: number): View {
    const ratio = (view.radius * 2 * focal) / this.height
    const yaw = degToRad(view.bearing),
      tx = dx * ratio,
      tz = (dy * ratio) / Math.max(0.35, Math.sin(degToRad(view.tilt)))
    return {
      ...view,
      x: view.x + tx * Math.cos(yaw) + tz * Math.sin(yaw),
      z: view.z + tz * Math.cos(yaw) - tx * Math.sin(yaw),
    }
  }

  pan(dx: number, dy: number) {
    this.travel(this.translate(this.target, dx, dy), 210)
  }

  zoom(factor: number, x = 0, y = 0, duration = 320) {
    const v = this.target
    const radius = clamp(v.radius * factor, 172, 3650)
    const amount = 1 - radius / v.radius
    const to = this.translate(v, x * amount, y * amount)
    to.radius = radius
    if (!this.top) to.y = clamp(to.y + amount * 26, 24, 360)
    this.travel(to, duration)
  }

  private wheel = (event: WheelEvent) => {
    event.preventDefault()
    if (this.onFoot) return
    const delta = event.deltaY * (event.deltaMode ? 18 : 1)
    const factor = Math.exp(clamp(delta * 0.00155, -0.74, 0.74))
    this.zoom(factor, event.clientX - this.width / 2, event.clientY - this.height / 2, 190)
  }

  private down = (e: PointerEvent) => {
    const target = (e.target as Element).closest('button') ?? this.canvas
    if (target === this.canvas) e.preventDefault()
    target.setPointerCapture(e.pointerId)
    this.dragging = this.pointers.size > 0
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    this.rotation = !this.top && e.button === 0 && !e.shiftKey
    this.canvas.classList.add('dragging')
  }

  private move = (e: PointerEvent) => {
    const prev = this.pointers.get(e.pointerId)
    if (!prev) return
    const next = { x: e.clientX, y: e.clientY }
    const dx = next.x - prev.x,
      dy = next.y - prev.y
    if (!this.dragging && Math.hypot(dx, dy) < 5) return
    this.dragging = true
    this.pointers.set(e.pointerId, next)
    if (this.onFoot && this.person) {
      this.person.turn(dx, dy, e.pointerType === 'touch' ? 0.006 : 0.0034)
      this.invalidate()
      return
    }
    const v = this.target
    if (this.pointers.size === 2) {
      const other = Array.from(this.pointers.values()).find((p) => p !== next)!
      const len = (p: Pixel) => Math.hypot(other.x - p.x, other.y - p.y)
      const to = this.translate(v, -dx / 2, -dy / 2)
      to.radius *= clamp(len(prev) / Math.max(12, len(next)), 0.76, 1.31)
      this.travel(to, 0)
    } else if (this.rotation) {
      this.travel({ ...v, bearing: v.bearing - dx * 0.27, tilt: clamp(v.tilt + dy * 0.19, 13, 78) }, 0)
    } else {
      this.travel(this.translate(v, -dx, -dy), 0)
    }
  }
  private up(e: PointerEvent) {
    if (!this.pointers.delete(e.pointerId)) return
    if (!this.pointers.size) {
      this.canvas.classList.remove('dragging')
      if (this.fast) this.invalidate()
    }
  }

  private schedule() {
    if (!this.requested && !document.hidden && !this.abort.signal.aborted)
      this.requested = requestAnimationFrame(this.tick)
  }
  private invalidate() {
    this.dirty = true
    this.schedule()
  }

  private animate(t: number) {
    if (!this.trip) return
    const { from, to, start, duration } = this.trip
    const p = clamp((t - start) / duration, 0, 1)
    const amount = p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2
    const current = { ...this.view }
    for (const k of Object.keys(to) as (keyof View)[]) current[k] = lerp(from[k], to[k], amount)
    this.view = current
    if (p === 1) this.trip = undefined
    this.dirty = true
  }

  private project(p: Point) {
    const pt = new Vector3(...p).project(this.camera)
    return { x: ((pt.x + 1) * this.width) / 2, y: ((1 - pt.y) * this.height) / 2, visible: Math.abs(pt.z) < 1 }
  }

  private layout(range: number) {
    const { bearing, radius } = this.view
    const pixel = (2 * range * Math.tan(degToRad(this.camera.fov / 2))) / this.height
    const ideal = this.width < 610 ? clamp((this.width - 280) * 0.7, 37, 80) : 92
    const meters = [5, 10, 20, 50, 100, 200, 500, 1000].reduce((prev, v) =>
      Math.abs(v / pixel - ideal) < Math.abs(prev / pixel - ideal) ? v : prev,
    )
    const anchors = districts.map((d) => (this.camera.aspect < 0.73 && d.portrait ? d.portrait : d.anchor))
    if (this.person) anchors.push([this.person.x, 2, this.person.z])
    let pins = anchors.map((point) => this.project(point))
    if (!this.renderer || this.renderer.simple) {
      // Keep navigation usable with the local render on devices without a WebGL 2 context.
      const portrait = this.camera.aspect <= 0.8
      const base = this.top
        ? { x: 0, z: 0, y: 0, radius: 4200, tilt: 89.99, bearing: 0 }
        : overview(portrait ? 0.45 : 1.6)
      look(this.camera, base)
      const theta = degToRad(bearing)
      const center = this.project([this.view.x, this.view.y, this.view.z])
      const cos = Math.cos(theta),
        sin = Math.sin(theta)
      const rw = Math.abs(cos) * this.width + Math.abs(sin) * this.height
      const rh = Math.abs(cos) * this.height + Math.abs(sin) * this.width
      const backgroundWidth = this.height * (this.top ? 1 : portrait ? 5 / 6 : 2.2)
      const scale = Math.max(
        (this.top ? base.radius : overview(this.camera.aspect).radius) / radius,
        rw / backgroundWidth,
        rh / this.height,
      )
      const dx = (backgroundWidth - rw / scale) / 2,
        dy = (this.height - rh / scale) / 2
      center.x = this.width / 2 + clamp(center.x - this.width / 2, -dx, dx)
      center.y = this.height / 2 + clamp(center.y - this.height / 2, -dy, dy)
      const transform = (x: number, y: number) => ({
        x: scale * (x * cos - y * sin),
        y: scale * (y * cos + x * sin),
      })
      const t = transform(this.width / 2 - center.x, this.height / 2 - center.y)
      this.backdrop.classList.toggle('flat-map', this.top)
      this.backdrop.classList.toggle('grid-map', this.effects.grid)
      this.backdrop.style.transform = `translate(${t.x}px,${t.y}px) rotate(${bearing}deg) scale(${scale})`
      pins = anchors.map((point) => {
        const p = this.project(point),
          delta = transform(p.x - center.x, p.y - center.y)
        return { ...p, x: delta.x + this.width / 2, y: delta.y + this.height / 2 }
      })
    }
    const player = this.person ? pins.pop() : undefined
    this.report({
      pins,
      player,
      bearing,
      scale: meters / pixel,
      meters,
      top: this.top,
      width: this.width,
      height: this.height,
    })
  }

  private tick = (time: number) => {
    this.requested = 0
    const walker = this.onFoot ? this.person : undefined
    if (walker?.advance(time)) this.dirty = true
    if (this.renderer && !this.renderer.ready()) {
      this.resumeTime = time + 50
      this.schedule()
      return
    }
    if (this.firstFrame) {
      this.canvas.style.opacity = '1'
      this.firstFrame = false
    }
    const flying = !!this.trip
    this.animate(time)
    const elapsed = time - this.lastTime
    const playing = this.effects.traffic && !!this.renderer
    if (this.dirty || (playing && elapsed >= 30 && time >= this.resumeTime)) {
      this.lastTime = time
      if (playing || (walker && !this.reduced && (walker.moving || this.pointers.size > 0))) {
        this.clock += Math.min(elapsed / 1000, 0.15)
      }
      const range = walker ? 0 : look(this.camera, this.view, this.renderer?.rooftops)
      const movingBefore = this.fast
      this.fast = !!this.trip || this.pointers.size > 0 || !!walker?.moving
      if (this.dirty) {
        if (walker) {
          if (!walker.room) this.renderer?.details.update(walker.x, walker.z)
          walker.look(this.camera)
          this.position()
        } else this.layout(range)
      }
      this.dirty = false
      if (this.renderer && (!this.renderer.simple || walker)) {
        const settling =
          this.renderer.software && !this.renderer.simple && (flying || (!!walker && movingBefore)) && !this.fast
        const effects = walker ? { ...this.effects, grid: false, roads: false } : this.effects
        const fx = walker ? walker.x : this.view.x
        const fz = walker ? walker.z : this.view.z
        this.renderer.render(this.camera, range, this.clock, effects, this.fast || settling, !!walker, fx, fz)
        if (settling) this.invalidate()
        this.firstFrame = this.canvas.style.opacity !== '1'
      }
    }
    if (this.trip || this.firstFrame || playing || walker?.moving) this.schedule()
  }
}
