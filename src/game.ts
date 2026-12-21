import { Group, PerspectiveCamera, Vector3, MathUtils } from 'three'
import { Walker } from './city/walker'
import { createRenderer, type CityRenderer } from './city/renderer'
import { buildInterior, type Door, type InteriorKind } from './city/interiors'
import { districts } from './districts'
import { guard, vehicle, weapon, release } from './models'
import { SurfaceGrid } from './city/surfaces'
import { projectShots, traceShot, type Shot } from './shooting'
import { carsOverlap, touchesCar, vx7 } from './collision'
import type { StreetCar } from './city/actors'

const { sin, cos, hypot } = Math,
  { clamp } = MathUtils
type Pos = { x: number; z: number }
const dist = (p: Pos, q: Pos) => hypot(p.x - q.x, p.z - q.z)
const along = (p: Pos, yaw: number, d: number, side = 0) => ({
  x: p.x - sin(yaw) * d + cos(yaw) * side,
  z: p.z - cos(yaw) * d - sin(yaw) * side,
})
export type Marker = {
  left: number
  top: number
  kind: string
  text: string
  hp?: number
  edge?: string
  scale?: number
}
export type Status = {
  hp: number
  ammo: number
  reload: boolean
  mission: number
  progress: string
  notice: string
  damage: boolean
  hit: boolean
  kill: boolean
  effects: ReturnType<typeof projectShots>
  markers: Marker[]
  area: string
  prompt: string
  driving: boolean
  speed: number
  indoor: boolean
  simple: boolean
  shot: boolean
}
export async function start(
  canvas: HTMLCanvasElement,
  map: HTMLCanvasElement,
  signal: AbortSignal,
  update: (h: Status) => void,
  pause: () => void,
  sound: (hz: number, len: number) => void,
) {
  const r = await createRenderer(canvas, signal)
  if (signal.aborted) {
    r.dispose()
    return
  }
  return new Game(r, canvas, map, signal, update, pause, sound)
}
export class Game {
  cam = new PerspectiveCamera(72, 1, 0.1, 32000)
  p: Walker
  scene = new Group()
  gun = weapon()
  cars: (Group & { hp: number })[] = []
  citySurfaces: SurfaceGrid[]
  roomSurfaces: SurfaceGrid[] = []
  shots: Shot[] = []
  car?: Group
  guards: (ReturnType<typeof guard> & { hp: number; attack: number; hit: number })[] = []
  goals: Pos[] = []
  mission = 0
  elapsed = 0
  combatAt = 0
  clock = 0
  last = 0
  frame = 0
  paused = true
  jump = 0
  vy = 0
  speed = 0
  private crashUntil = 0
  private shake = 0
  private impulse = { x: 0, z: 0 }
  hp = 100
  ammo = 18
  nextShot = 0
  reload = 0
  damage = 0
  hit = 0
  kill = 0
  trigger = false
  shooting = false
  keys = new Set<string>()
  notice = ''
  until = 0
  door?: Door
  dialogue = 0
  constructor(
    public r: CityRenderer,
    public canvas: HTMLCanvasElement,
    public map: HTMLCanvasElement,
    signal: AbortSignal,
    public update: (h: Status) => void,
    public pause: () => void,
    public sound: (hz: number, len: number) => void,
  ) {
    const p = (this.p = new Walker(r.streets, false))
    this.citySurfaces = [new SurfaceGrid(r.walls, true), new SurfaceGrid(r.roads)]
    p.blocked = (x, z) => this.footBlocked(x, z, true)
    r.life.blocked = (x, z, spawn, car) => this.trafficBlocked(x, z, spawn, car)
    p.spawn(0, -1, districts[0].view)
    // Search along the central boulevard for an unobstructed approach, including room to drive.
    let best = 0,
      origin: Pos = { x: p.x, z: p.z },
      heading = p.yaw
    for (let j = 0; j < 24 && best < 100; j++) {
      const yaw = p.yaw + (Math.floor((j + 1) / 2) * (j % 2 ? 1 : -1) * Math.PI) / 12
      for (const shift of [0, 3, -3, 6, -6, 10, -10, 14, -14]) {
        const start = along(p, yaw, 0, shift)
        let t = 0
        for (; t < 100; t++) {
          const a = along(start, yaw, t)
          if (!p.plan.clear(a.x, a.z, 2.55)) break
        }
        if (t > best) {
          best = t
          origin = start
          heading = yaw
        }
      }
    }
    Object.assign(p, origin, { yaw: heading })
    p.turn(0, Math.PI / 20 + 0.018, 1)
    const at = (t: number, side = 0) => along(origin, heading, t * Math.min(1, best / 100), side)
    this.goals = [at(24), at(56), at(77), at(94)]
    const park = (a: Pos, yaw: number) => {
      const car = Object.assign(vehicle(), { hp: 180 })
      car.position.set(a.x, p.plan.deck(a.x, a.z), a.z)
      car.rotation.y = yaw
      this.cars.push(car)
      this.scene.add(car)
    }
    park(at(8, -1.5), heading)
    for (const d of districts.slice(1)) {
      const [x, z] = p.plan.nearest(d.view.x, d.view.z, 0)
      park({ x, z }, 0)
    }
    for (const [d, s] of [
      [73, -1.6],
      [81, 1.7],
      [90, 0],
    ]) {
      const enemy = guard(),
        a = at(d, s)
      enemy.g.position.set(a.x, 0, a.z)
      enemy.g.visible = false
      this.guards.push({ ...enemy, hp: 100, attack: 0, hit: 0 })
      this.scene.add(enemy.g)
    }
    if ('scene' in r) r.scene.add(this.scene, this.gun.g)
    const opts = { signal }
    window.addEventListener(
      'keydown',
      (e) => {
        if (this.paused || e.repeat) return
        const k = e.key.toLowerCase()
        this.keys.add(k)
        if (k === 'escape' || k === 'p') this.pause()
        if (k === 'e') this.board()
        if (k === 'f') this.interaction(true)
        if (k === 'r') this.refill()
        if (k === ' ' && !this.car && !this.jump) this.vy = 6.2
        if (
          !this.car &&
          ['a', 's', 'd', 'w', 'shift', 'arrowleft', 'arrowright', 'arrowup', 'arrowdown'].includes(k)
        )
          p.key(k, true)
      },
      opts,
    )
    window.addEventListener(
      'keyup',
      (e) => {
        const k = e.key.toLowerCase()
        this.keys.delete(k)
        p.key(k, false)
      },
      opts,
    )
    window.addEventListener(
      'mousemove',
      (e) => {
        if (
          !this.paused &&
          !this.car &&
          this.clock > 0.25 &&
          Math.abs(e.movementX) < 200 &&
          Math.abs(e.movementY) < 200
        )
          p.turn(clamp(e.movementX, -180, 180), clamp(e.movementY, -160, 160), 0.002)
      },
      opts,
    )
    canvas.addEventListener(
      'mousedown',
      (e) => {
        if (!this.paused && e.button === 0) {
          this.lock()
          this.shooting = this.trigger = true
        }
      },
      opts,
    )
    window.addEventListener('mouseup', () => (this.shooting = false), opts)
    window.addEventListener(
      'blur',
      () => {
        if (!this.paused) this.pause()
      },
      opts,
    )
    document.addEventListener(
      'pointerlockchange',
      () => {
        if (!document.pointerLockElement && !this.paused) this.pause()
      },
      opts,
    )
    signal.addEventListener('abort', () => {
      this.stop()
      p.room?.dispose()
      release(this.scene)
      release(this.gun.g)
      r.dispose()
    })
  }
  lock() {
    if (!document.pointerLockElement)
      try {
        this.canvas.requestPointerLock?.()?.catch(() => {})
      } catch {
        /* embedded browsers may disallow pointer lock */
      }
  }
  run() {
    this.paused = false
    this.last = performance.now()
    this.lock()
    this.tick(this.last)
  }
  stop() {
    this.paused = true
    this.keys.clear()
    this.shooting = this.trigger = false
    this.p.stop()
    if (this.r.software) clearTimeout(this.frame)
    else cancelAnimationFrame(this.frame)
    if (document.pointerLockElement) document.exitPointerLock()
  }
  say(text: string, duration = 2) {
    this.notice = text
    this.until = this.clock + duration
  }
  nearby() {
    return this.cars.find((c) => c.visible && dist(this.p, c.position) < 4.8)
  }
  private solid(x: number, z: number, radius: number) {
    if (this.citySurfaces[0].blocked(x, z, radius)) return true
    for (const grid of this.r.details.surfaces.values()) if (grid.blocked(x, z, radius)) return true
    return false
  }
  private footBlocked(x: number, z: number, impact = false) {
    if (this.solid(x, z, 0.42)) return true
    for (const c of this.cars)
      if (c.visible && touchesCar(x, z, 0.42, c.position, c.rotation.y)) return true
    for (const person of this.r.life.pedestrians)
      if (person.hp && (person.x - x) ** 2 + (person.z - z) ** 2 < 0.74 ** 2) return true
    for (const c of this.r.life.streetCars) {
      if (!c.hp || !touchesCar(x, z, 0.42, c, c.yaw, c.kind)) continue
      if (impact && c.speed > 1) this.crash(c.speed, c)
      return true
    }
    return false
  }
  // Run on proposed actor poses too, so a stationary player can be struck.
  private trafficBlocked(x: number, z: number, spawn: boolean, car?: StreetCar) {
    const p = this.p
    for (const c of this.cars) {
      if (!c.visible || Math.abs(x - c.position.x) > 6 || Math.abs(z - c.position.z) > 6) continue
      const contact = car ? carsOverlap(c.position, c.rotation.y, { x, z }, car.yaw, car.kind)
        : touchesCar(x, z, 0.32, c.position, c.rotation.y)
      if (contact) {
        if (!spawn && car && c === this.car && car.speed > 1) this.crash(car.speed + Math.abs(this.speed))
        return true
      }
    }
    if (this.car) return false
    if (!car) return (p.x - x) ** 2 + (p.z - z) ** 2 < 0.74 ** 2
    if (!touchesCar(p.x, p.z, 0.42, { x, z }, car.yaw, car.kind)) return false
    if (!spawn && car.speed > 1) this.crash(car.speed, car)
    return true
  }
  private crash(speed: number, strikingCar?: StreetCar) {
    if (this.car) this.speed = 0
    if (this.clock < this.crashUntil) return
    this.crashUntil = this.clock + (strikingCar ? 1.25 : 0.65)
    this.shake = clamp(speed * 0.006, 0.035, 0.18)
    this.sound(86, 0.26)
    if (strikingCar) {
      const force = clamp(speed, 6, 14) / Math.max(0.1, dist(this.p, strikingCar))
      this.impulse.x = (this.p.x - strikingCar.x) * force
      this.impulse.z = (this.p.z - strikingCar.z) * force
      this.vy = 4.5
    }
    if (speed > 3 || strikingCar) {
      this.hp = Math.max(0, this.hp - Math.ceil(speed * (strikingCar ? 1.6 : 0.85)))
      this.damage = this.clock + 0.35
    }
  }
  board() {
    const p = this.p
    if (p.room) return
    if (this.car) {
      const q = [[0, -2], [0, 2], [-3.1, 0], [3.1, 0], [-1, -1.7], [-1, 1.7]]
        .map(([d, s]) => along(p, p.yaw, d, s))
        .find((a) => p.plan.clear(a.x, a.z) && !this.footBlocked(a.x, a.z))
      if (!q) return this.say('降車スペースがありません')
      Object.assign(p, q)
      this.car = undefined
      this.speed = 0
    } else {
      const c = this.nearby()
      if (!c) {
        this.say('シアンの車両マークに近づく')
        return
      }
      p.stop()
      this.car = c
      p.x = c.position.x
      p.z = c.position.z
      p.yaw = c.rotation.y
      this.jump = this.vy = 0
      this.impulse.x = this.impulse.z = 0
    }
    this.sound(320, 0.18)
  }
  private driveBlocked(a: Pos, yaw: number) {
    // Sample the centerline and bumper corners, including the trailing end when reversing.
    for (const d of [-1.3, 0, 1.3]) {
      const b = along(a, yaw, d)
      if (!this.p.plan.clear(b.x, b.z, vx7.w) || this.solid(b.x, b.z, vx7.w)) return true
    }
    for (const d of [-2.1, 2.1]) for (const s of [-0.85, 0.85]) {
      const b = along(a, yaw, d, s)
      if (!this.p.plan.clear(b.x, b.z, 0.35) || this.solid(b.x, b.z, 0.35)) return true
    }
    for (const c of this.cars)
      if (c.visible && c !== this.car && carsOverlap(a, yaw, c.position, c.rotation.y)) return true
    for (const c of this.r.life.streetCars)
      if (c.hp && carsOverlap(a, yaw, c, c.yaw, c.kind)) return true
    for (const person of this.r.life.pedestrians)
      if (person.hp && touchesCar(person.x, person.z, 0.32, a, yaw)) return true
    for (const { g } of this.guards)
      if (g.visible && touchesCar(g.position.x, g.position.z, 0.4, a, yaw)) return true
    return false
  }
  drive(dt: number) {
    if (!this.car) return
    const p = this.p,
      down = (s: string) => Number(this.keys.has(s)),
      gas = down('w') - down('s')
    this.speed = clamp(this.speed + gas * dt * 16, -11, 34) * Math.exp(-dt * (gas ? 0.15 : 2.1))
    const turn = (down('a') - down('d')) * dt * 1.72 * (this.speed < -0.3 ? -1 : 1)
    const travel = this.speed * dt
    const steps = Math.ceil((Math.abs(travel) + Math.abs(turn) * 2.6) / 0.3)
    for (let i = 0; i < steps; i++) {
      const yaw = p.yaw + turn / steps
      const a = along(p, yaw, travel / steps)
      if (this.driveBlocked(a, yaw)) {
        this.crash(Math.abs(this.speed))
        break
      }
      p.yaw = yaw
      Object.assign(p, a)
    }
    this.car.position.set(p.x, p.plan.deck(p.x, p.z), p.z)
    this.car.rotation.y = p.yaw
  }
  interaction(use = false) {
    const p = this.p,
      room = p.room
    if (this.car) return this.mission === 2 ? 'E  降車して戦う' : 'E  降車'
    const enter = (door: Door, kind: InteriorKind) => {
      const next = buildInterior(door, kind)
      this.door = door
      this.r.setInterior(next)
      this.roomSurfaces = [new SurfaceGrid(next.walls), new SurfaceGrid(next.floorGeom)]
      this.shots.length = 0
      this.impulse.x = this.impulse.z = 0
      room?.dispose()
      p.enterRoom(
        next,
        room ? undefined : { x: door.outX, z: door.outZ, yaw: Math.atan2(-door.nx, -door.nz) },
      )
      this.jump = this.vy = 0
    }
    if (room) {
      if (room.elevator && dist(p, room.elevator) < 3.4) {
        if (use) enter(this.door!, room.elevator.to)
        return 'F  ' + room.elevator.label
      }
      const n = room.npcs.find((n) => dist(p, n) < 2.8)
      if (n && dist(p, room.exit) > 2) {
        if (use) this.say(n.name + ' : ' + n.lines[this.dialogue++ % n.lines.length], 4)
        return 'F  ' + n.name + 'と話す'
      }
      if (use) {
        this.r.setInterior(null)
        this.roomSurfaces.length = this.shots.length = 0
        p.exitRoom()
        room.dispose()
      }
      return 'F  外に出る'
    }
    const d = this.r.details.nearestDoor(p.x, p.z, 4.9)
    if (d) {
      if (use) enter(d, d.kind)
      return 'F  ' + d.name + 'に入る'
    }
    return this.nearby() ? 'E  乗車  /  VX-7' : ''
  }
  refill() {
    if (!this.reload && this.ammo < 18 && !this.car) {
      this.reload = this.clock + 1.15
      this.sound(410, 0.13)
    }
  }
  clearLine(a: Pos, b: Pos) {
    const l = dist(a, b)
    for (let t = 0.8; t < l; t += 0.65) {
      if (!this.p.plan.clear(a.x + ((b.x - a.x) * t) / l, a.z + ((b.z - a.z) * t) / l, 0.03)) return false
    }
    return true
  }
  fire() {
    if (this.car || this.clock < this.nextShot || this.reload) return
    if (!this.ammo) {
      this.refill()
      return
    }
    this.ammo--
    this.nextShot = this.clock + 0.165
    this.sound(122, 0.11)
    const { point, hit, target } = traceShot(this)
    const shot: Shot = { point, hit, time: this.clock, color: '#80ecff', damage: 0,
      kill: false, smoke: false, explosion: false }
    this.shots.push(shot)
    if (!hit) return
    this.hit = this.clock + 0.13
    if (!target) return
    shot.damage = target.kind === 'car' ? 30 : target.kind === 'guard' && target.head ? 60 : 34
    target.actor.hp = Math.max(0, target.actor.hp - shot.damage)
    shot.kill = !target.actor.hp
    if (shot.kill) this.kill = this.hit = this.clock + 0.26
    if (target.kind === 'guard') {
      shot.color = '#ff4561'
      target.actor.hit = this.hit
      if (shot.kill) {
        target.actor.g.visible = false
        this.say('敵を撃破  +100 XP', 1.4)
        this.sound(720, 0.22)
      }
    } else if (target.kind === 'person') {
      shot.color = '#ff81bc'
      target.actor.hitAt = this.clock
    } else {
      shot.color = '#ffbb43'
      shot.smoke = target.actor.hp <= 90
      if (shot.kill) {
        shot.explosion = true
        if ('visible' in target.actor) target.actor.visible = false
        this.sound(55, 0.65)
        this.sound(148, 0.3)
      }
    }
  }
  advance() {
    this.mission++
    this.say(`MISSION 0${this.mission}  クリア${this.mission === 3 ? '  /  敵を全滅' : ''}`, 2.1)
    this.sound(830, 0.38)
    if (this.mission === 2) this.combatAt = Math.max(15, this.elapsed + 4)
  }
  combat(dt: number) {
    const p = this.p
    if (this.mission !== 2 || this.elapsed < this.combatAt) return
    if (this.guards.every((e) => !e.hp)) {
      this.advance()
      return
    }
    for (const [i, e] of this.guards.entries()) {
      if (!e.hp) continue
      const pos = e.g.position,
        d = dist(pos, p)
      if (d > 100) {
        const a = along(p, p.yaw, 17 + i * 3, i - 1)
        const [x, z] = p.plan.nearest(a.x, a.z, p.yaw)
        pos.set(x, 0, z)
      }
      e.g.visible = true
      e.g.rotation.y = Math.atan2(p.x - pos.x, p.z - pos.z)
      e.g.rotation.x = this.clock < e.hit ? -0.3 : 0
      const visible = this.clearLine(pos, p)
      if (d > 3 + i || !visible) {
        const stride = (dt * (2.4 + i * 0.25)) / Math.max(0.1, d),
          dx = (p.x - pos.x) * stride,
          dz = (p.z - pos.z) * stride
        const [x, z] = p.plan.move(pos.x, pos.z, dx, dz)
        if (!this.cars.some((c) => c.visible && touchesCar(x, z, 0.4, c.position, c.rotation.y)))
          pos.set(x, p.plan.deck(x, z), z)
        e.legs.forEach((l, j) => (l.rotation.x = Math.sin(this.clock * 10 + j * Math.PI) * 0.5))
      }
      if (d < 10 && visible && this.clock > e.attack) {
        if (e.attack) {
          this.hp = Math.max(0, this.hp - (this.car ? 3 : 7))
          this.damage = this.clock + 0.32
          this.sound(70, 0.21)
        }
        e.attack = this.clock + 2.3 + i * 0.3
      }
    }
  }
  marker(a: Pos, y: number, kind: string, text: string, hp?: number): Marker | undefined {
    const v = new Vector3(a.x, y, a.z).project(this.cam),
      d = dist(this.p, a)
    let x = v.x,
      yPos = v.y,
      edge = ''
    if (v.z > 1 || v.z < -1 || Math.abs(x) > 0.9 || Math.abs(yPos) > 0.82) {
      if (kind === 'car') return
      const right = (a.x - this.p.x) * cos(this.p.yaw) - (a.z - this.p.z) * sin(this.p.yaw) > 0
      if (v.z < 1 && Math.abs(x) < 0.75) {
        edge = yPos > 0 ? '▲' : '▼'
        x = clamp(x, -0.6, 0.6)
        yPos = yPos > 0 ? 0.57 : -0.52
      } else {
        edge = right ? '▶' : '◀'
        x = right ? 0.82 : -0.82
        yPos = -0.06
      }
    }
    return {
      kind,
      text,
      hp,
      edge,
      left: 50 + x * 50,
      top: 50 - yPos * 50,
      scale: Math.min(75, 142 / Math.max(d, 1)),
    }
  }
  drawMap(target?: Pos) {
    const c = this.map.getContext('2d')!,
      p = this.p
    c.setTransform(1, 0, 0, 1, 0, 0)
    c.clearRect(0, 0, 300, 300)
    c.translate(150, 150)
    c.rotate(p.yaw)
    c.scale(2, 2)
    c.translate(-p.x, -p.z)
    c.strokeStyle = '#318595'
    c.lineWidth = 0.6
    if (!p.room) {
      for (let i = Math.floor(p.x / 72) - 2; i <= Math.floor(p.x / 72) + 2; i++)
        for (let j = Math.floor(p.z / 72) - 2; j <= Math.floor(p.z / 72) + 2; j++)
          for (const lot of p.plan.tile(i, j)) {
            c.fillStyle = lot.type === 'water' ? '#044565' : '#173449'
            c.beginPath()
            for (const [x, z] of lot.points) c.lineTo(x, z)
            c.closePath()
            c.fill()
            c.stroke()
          }
      const dot = (a: Pos, color: string, r: number) => {
        let k = Math.min(1, 68 / dist(a, p))
        c.beginPath()
        c.fillStyle = color
        c.arc(p.x + (a.x - p.x) * k, p.z + (a.z - p.z) * k, r, 0, 7)
        c.fill()
      }
      for (const car of this.cars)
        if (car.visible && car !== this.car && dist(car.position, p) < 78) dot(car.position, '#23ecff', 2.6)
      if (target) dot(target, '#ffef00', 4)
      for (const e of this.guards) if (e.g.visible) dot(e.g.position, '#ff2449', 3)
    } else {
      c.fillStyle = '#376780'
      for (const a of p.room.obstacles) c.fillRect(a.x - a.hw, a.z - a.hd, a.hw * 2, a.hd * 2)
    }
    c.setTransform(1, 0, 0, 1, 150, 150)
    c.fillStyle = 'white'
    c.beginPath()
    c.moveTo(0, -16)
    c.lineTo(10, 11)
    c.lineTo(0, 6)
    c.lineTo(-10, 11)
    c.fill()
  }
  tick = (now: number) => {
    if (this.paused) return
    this.frame = this.r.software
      ? window.setTimeout(() => this.tick(performance.now()), 32)
      : requestAnimationFrame(this.tick)
    const { p, r, cam } = this,
      dt = clamp((now - this.last) / 1000, 0, 0.25)
    this.last = now
    this.clock += dt
    if (!p.room) this.elapsed += dt
    if (this.car) this.drive(dt)
    else p.advance(now)
    if (!p.room && !this.car && hypot(this.impulse.x, this.impulse.z) > 0.05) {
      const decay = Math.exp(-5 * dt), amount = (1 - decay) / 5
      const [x, z] = p.plan.move(p.x, p.z, this.impulse.x * amount, this.impulse.z * amount, p.blocked)
      p.x = x
      p.z = z
      this.impulse.x *= decay
      this.impulse.z *= decay
    }
    this.jump = Math.max(0, this.jump + this.vy * dt - 8 * dt * dt)
    this.vy -= dt * 16
    if (!this.jump) this.vy = 0
    cam.aspect = this.canvas.clientWidth / this.canvas.clientHeight
    p.look(cam)
    cam.position.y += this.jump
    if (this.car) {
      let back = 0
      for (let i = 1; i < 7; i += 0.25) {
        const b = along(p, p.yaw, -i)
        if (!p.plan.clear(b.x, b.z, 0.25)) break
        back = i
      }
      const a = along(p, p.yaw, -back)
      cam.position.set(a.x, 3.55 + p.plan.deck(p.x, p.z), a.z)
      cam.rotation.set(-0.26, p.yaw, 0, 'YXZ')
    }
    if (this.shake > 0.001) {
      cam.position.x += this.shake * sin(this.clock * 99)
      cam.position.y += this.shake * cos(this.clock * 75)
      cam.rotateZ(this.shake * 0.35 * sin(this.clock * 62))
      this.shake *= Math.exp(-9 * dt)
    }
    cam.updateMatrixWorld()
    this.scene.visible = !p.room
    if (this.reload && this.clock >= this.reload) {
      this.ammo = 18
      this.reload = 0
    }
    this.shots = this.shots.filter((s) => this.clock - s.time < (s.smoke ? 1.4 : s.damage ? 0.75 : 0.32))
    if (this.trigger || this.shooting) this.fire()
    this.trigger = false
    const shot = this.nextShot - this.clock > 0.087
    this.gun.g.scale.setScalar(0.73)
    this.gun.g.visible = !this.car
    this.gun.flash.visible = shot
    this.gun.g.position
      .set(
        Math.min(0.32, cam.aspect * 0.29),
        -0.325 + (shot ? 0.04 : 0) + (p.moving ? 0.009 * sin(this.clock * 11) : 0),
        -0.67,
      )
      .applyQuaternion(cam.quaternion)
      .add(cam.position)
    this.gun.g.quaternion.copy(cam.quaternion)
    this.gun.g.rotateY(0.27)
    this.gun.g.rotateX(this.reload ? -0.85 : shot ? 0.31 : 0.13)
    if (!p.room) {
      if (this.mission !== 2 && this.mission < 4 && dist(p, this.goals[this.mission]) < 5) this.advance()
      this.combat(dt)
    }
    if (r.ready()) r.render(cam, 0, this.clock, { traffic: true, roads: false, grid: false }, true, true, p.x, p.z)
    const markers: Marker[] = [],
      target = this.mission === 2 ? undefined : this.goals[this.mission]
    let progress = target ? Math.round(dist(p, target)) + ' m' : ''
    if (!p.room) {
      if (target) {
        const m = this.marker(target, 4.2, 'goal', progress)
        if (m) markers.push(m)
      }
      for (const c of this.cars)
        if (c.visible && this.car !== c && dist(c.position, p) < 65) {
          const m = this.marker(c.position, 2.65, 'car', Math.round(dist(c.position, p)) + ' m')
          if (m) markers.push(m)
        }
      if (this.mission === 2) {
        const countdown = Math.ceil(this.combatAt - this.elapsed)
        progress =
          countdown > 0 ? `交戦まで ${countdown} 秒` : `${this.guards.filter((e) => !e.hp).length} / 3`
        for (const e of this.guards)
          if (e.g.visible) {
            const m = this.marker(e.g.position, 2.32, 'enemy', '', e.hp)
            if (m) markers.push(m)
          }
      }
    } else progress = '屋外へ戻る'
    // Keep labels apart when multiple actors are on the same bearing.
    const width = this.canvas.clientWidth,
      height = this.canvas.clientHeight
    markers.forEach((m, i) => {
      m.top = clamp(m.top, 19, 77)
      for (let step = 0; step < i; step++) {
        const overlap = markers
          .slice(0, i)
          .some(
            (n) =>
              Math.abs(n.left - m.left) * width < 5800 &&
              Math.abs(n.top - m.top) * height < (n.kind === 'enemy' && m.kind === 'enemy' ? 2000 : 5200),
          )
        if (!overlap) break
        m.top += ((m.top < 35 ? 1 : -1) * (m.kind === 'enemy' ? 2200 : 5400)) / height
      }
    })
    this.drawMap(target)
    const area = p.room?.name ?? districts.reduce((a, b) => (dist(a.view, p) < dist(b.view, p) ? a : b)).name
    this.update({
      area,
      progress,
      markers,
      hp: this.hp,
      ammo: this.ammo,
      mission: this.mission,
      damage: this.damage > this.clock,
      hit: this.hit > this.clock,
      kill: this.kill > this.clock,
      effects: this.shots.length ? projectShots(this.shots, cam, this.gun.flash.getWorldPosition(new Vector3()), this.clock) : [],
      notice: this.until > this.clock ? this.notice : '',
      reload: !!this.reload,
      prompt: this.interaction(),
      driving: !!this.car,
      speed: Math.round(Math.abs(this.speed) * 3.6),
      indoor: !!p.room,
      simple: r.simple,
      shot,
    })
    if (!this.hp) this.stop()
  }
}
