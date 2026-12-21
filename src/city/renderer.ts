import {
  AdditiveBlending,
  BackSide,
  BufferAttribute,
  BufferGeometry,
  Camera,
  CanvasTexture,
  CylinderGeometry,
  DoubleSide,
  DynamicDrawUsage,
  Group,
  InterleavedBuffer,
  InterleavedBufferAttribute,
  Matrix4,
  Mesh,
  MirroredRepeatWrapping,
  PerspectiveCamera,
  PlaneGeometry,
  Points,
  Scene,
  ShaderMaterial,
  TextureLoader,
  RepeatWrapping,
  Vector2,
  Vector3,
  WebGLRenderer,
  WebGLRenderTarget,
} from 'three'
import { City, lightExtent } from './geometry'
import { makeTransport } from './transport'
import { makeLandmarks } from './landmarks'
import { makeBlocks } from './blocks'
import { makeLampPosts, StreetDetails } from './frontage'
import { CityLife } from './actors'
import type { InteriorRoom } from './interiors'
import { canvasWalk } from './canvasWalk'
import { makeTrails, makeNoise } from './traffic'
import * as shaders from './shaders'
import facadeUrl from './assets/metals.webp'
import adsUrl from './assets/ads.webp'
import skylineUrl from './assets/horizon.webp'
import shopUrl from './assets/storefronts.webp'
import asphaltUrl from './assets/asphalt.webp'
import interiorUrl from './assets/interior.webp'

export type Effects = { traffic: boolean; roads: boolean; grid: boolean }
export type CityRenderer = Awaited<ReturnType<typeof createRenderer>>

// The software rasterizer spends most of its time transforming distant, occluded blocks.
// Reuse the vertex buffer, but submit just the local cells, in near-to-far order, when moving.
function streetPreview(source: BufferGeometry) {
  const pos = source.getAttribute('position')
  const bins = new Map<number, { x: number; z: number; indices: number[] }>()
  for (let k = 0; k < pos.count; k += 4) {
    const x = Math.round(pos.getX(k) / 110),
      z = Math.round(pos.getZ(k) / 110)
    const id = x * 128 + z
    if (!bins.has(id)) bins.set(id, { x, z, indices: [] })
    bins.get(id)!.indices.push(k, k + 1, k + 2, k, k + 2, k + 3)
  }
  const preview = new BufferGeometry()
  for (const [name, data] of Object.entries(source.attributes)) preview.setAttribute(name, data)
  const index = new BufferAttribute(new Uint32Array(source.index!.count), 1).setUsage(DynamicDrawUsage)
  preview.setIndex(index)
  const cells = [...bins.values()]
  let prev = -Infinity
  function update(camera: PerspectiveCamera) {
    const x = Math.round(camera.position.x / 110),
      z = Math.round(camera.position.z / 110)
    if (prev === x * 128 + z) return
    prev = x * 128 + z
    const local = cells
      .map((cell) => ({ cell, distance: (cell.x - x) ** 2 + (cell.z - z) ** 2 }))
      .filter(({ distance }) => distance < 9)
    local.sort((a, b) => a.distance - b.distance)
    let count = 0
    for (const { cell } of local) {
      index.array.set(cell.indices, count)
      count += cell.indices.length
    }
    preview.setDrawRange(0, count)
    index.clearUpdateRanges()
    index.addUpdateRange(0, count)
    index.needsUpdate = true
  }
  return { preview, update }
}

export async function createRenderer(canvas: HTMLCanvasElement, signal: AbortSignal) {
  const loader = new TextureLoader()
  const [atlas, signs, panorama, shop, asphalt, interior] = await Promise.all(
    [facadeUrl, adsUrl, skylineUrl, shopUrl, asphaltUrl, interiorUrl].map((url) => loader.loadAsync(url)),
  )
  signal.throwIfAborted()
  const context = canvas.getContext('webgl2', {
    antialias: false,
    alpha: false,
    powerPreference: 'high-performance',
  })
  const city = new City()
  const highways = makeTransport(city)
  makeLandmarks(city)
  makeBlocks(city)
  makeLampPosts(city)
  if (!context) return canvasWalk(canvas, city, highways, [atlas, signs, shop, interior])
  const renderer = new WebGLRenderer({ canvas, context, alpha: false, antialias: false })
  renderer.setClearColor(0x071229)
  const gl = context
  const debug = gl.getExtension('WEBGL_debug_renderer_info')
  const software =
    !!debug && /swiftshader|llvmpipe|software/i.test(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL))
  const scene = new Scene(),
    floor = new Group()
  const spill = new CanvasTexture(city.lightMap.canvas)
  spill.flipY = false
  const trails = makeTrails(city),
    ripple = makeNoise(city)
  panorama.wrapS = MirroredRepeatWrapping
  asphalt.wrapS = asphalt.wrapT = RepeatWrapping
  shop.anisotropy = asphalt.anisotropy = interior.anisotropy = software ? 1 : 4
  atlas.anisotropy = software ? 1 : 4

  const mirror = new WebGLRenderTarget(1, 1)
  const main = new WebGLRenderTarget(1, 1, { samples: 4 })
  const blur = Array.from({ length: 5 }, () => new WebGLRenderTarget(1, 1, { depthBuffer: false }))
  const uniforms = {
    atlas: { value: atlas },
    signs: { value: signs },
    panorama: { value: panorama },
    shop: { value: shop },
    asphalt: { value: asphalt },
    interior: { value: interior },
    walking: { value: false },
    indoors: { value: false },
    lightMap: { value: spill },
    lightSize: { value: lightExtent },
    trails: { value: trails },
    ripple: { value: ripple },
    reflection: { value: mirror.texture },
    screen: { value: new Vector2() },
    lampScale: { value: 1 },
    radius: { value: 1 },
    clockTime: { value: 0 },
    elevation: { value: 0 },
    roadsVisible: { value: 0 },
  }

  function material(fragmentShader: string) {
    return new ShaderMaterial({ uniforms, vertexShader: shaders.vertex, fragmentShader })
  }
  const cityMesh = new Mesh(city.walls.geometry(software), material(shaders.masonry))
  const complete = cityMesh.geometry
  const reduced = software ? streetPreview(complete) : null
  const banks = new Mesh(city.banks.geometry(), cityMesh.material)
  const details = new StreetDetails(city.streets, cityMesh.material, software ? 1 : 2)
  const life = new CityLife(city.streets, highways, uniforms)
  const indoorFloorMat = new ShaderMaterial({
    uniforms,
    vertexShader: shaders.vertex,
    fragmentShader: shaders.masonry,
    defines: { REFLECT_FLOOR: 1 },
  })
  const interiorWalls = new Mesh(new BufferGeometry(), cityMesh.material)
  const interiorFloor = new Mesh(new BufferGeometry(), indoorFloorMat)
  interiorWalls.visible = interiorFloor.visible = false
  interiorWalls.frustumCulled = interiorFloor.frustumCulled = false
  const roadMesh = new Mesh(city.roads.geometry(), material(shaders.roads))
  roadMesh.material.side = DoubleSide
  const river = new Mesh(city.river.geometry(), material(shaders.water))
  const ground = new Mesh(
    new PlaneGeometry(11000, 11000, 64, 64).rotateX(-Math.PI / 2),
    material(shaders.ground),
  )
  const sky = new Mesh(
    new CylinderGeometry(5400, 5400, 5700, 64, 1, false),
    new ShaderMaterial({
      uniforms,
      side: BackSide,
      vertexShader: `
      uniform bool walking;
      varying vec2 uvSky;
      void main(){
        uvSky = vec2(uv.x*3.+.5,uv.y*1.88-.52);
        if(normal.y>.5) uvSky.y=1.36;
        vec3 pos=position;
        if(walking) pos.y*=2.1;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos,1.);
      }`,
      fragmentShader: shaders.sky,
    }),
  )
  const buffer = new InterleavedBuffer(new Float32Array(city.lamps), 8)
  const lamps = new BufferGeometry()
  lamps.setAttribute('position', new InterleavedBufferAttribute(buffer, 3, 0))
  lamps.setAttribute('tint', new InterleavedBufferAttribute(buffer, 3, 3))
  lamps.setAttribute('uv', new InterleavedBufferAttribute(buffer, 2, 6))
  lamps.setAttribute('kind', new InterleavedBufferAttribute(buffer, 1, 6))
  const lights = new Points(
    lamps,
    new ShaderMaterial({
      uniforms,
      vertexShader: shaders.vertex,
      fragmentShader: shaders.lights,
      defines: { LIGHTS: 1 },
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    }),
  )
  sky.renderOrder = 5
  cityMesh.renderOrder = 0
  roadMesh.renderOrder = 1
  river.renderOrder = 2
  ground.renderOrder = 3
  floor.add(ground, river)
  scene.add(cityMesh, banks, details, life, interiorWalls, interiorFloor, roadMesh, floor, sky, lights)

  const plane = new PlaneGeometry(2, 2)
  const flat = new Camera(),
    reflected = new PerspectiveCamera(),
    direction = new Vector3()
  const filter = new Mesh(
    plane,
    new ShaderMaterial({
      uniforms: { source: { value: main.texture }, delta: { value: new Vector2() }, first: { value: true } },
      vertexShader: shaders.quad,
      fragmentShader: shaders.bloom,
      depthWrite: false,
      depthTest: false,
    }),
  )
  const output = new Mesh(
    plane,
    new ShaderMaterial({
      uniforms: {
        source: { value: main.texture },
        grid: { value: 0 },
        ...Object.fromEntries(blur.map((m, i) => ['b' + i, { value: m.texture }])),
      },
      vertexShader: shaders.quad,
      fragmentShader: shaders.composite,
      depthWrite: false,
      depthTest: false,
    }),
  )
  filter.frustumCulled = output.frustumCulled = false
  let fence: WebGLSync | null = null
  let reflectionPose: Matrix4 | null = null
  let activeRoom: InteriorRoom | null = null

  function setInterior(room: InteriorRoom | null) {
    activeRoom = room
    reflectionPose = null
    if (room) {
      interiorWalls.geometry = room.walls
      interiorFloor.geometry = room.floorGeom
      interiorWalls.visible = true
      interiorFloor.visible = !room.openSky
    } else {
      interiorWalls.visible = false
      interiorFloor.visible = false
    }
  }

  function ready() {
    if (!fence) return true
    if (gl.clientWaitSync(fence, 0, 0) === gl.TIMEOUT_EXPIRED) return false
    gl.deleteSync(fence)
    fence = null
    return true
  }

  function resize(moving: boolean, animate: boolean, walking: boolean) {
    const area = canvas.clientWidth * canvas.clientHeight
    const cap = !software ? 2500000 : moving ? (walking ? 186000 : 268000) : animate ? 482000 : 2500000
    const scale = Math.min(window.devicePixelRatio, 2, Math.sqrt(cap / area))
    const width = Math.max(1, Math.round(canvas.clientWidth * scale))
    const height = Math.max(1, Math.round(canvas.clientHeight * scale))
    const samples = software && (moving || animate) ? 0 : 4
    if (main.width === width && main.height === height && main.samples === samples) return
    reflectionPose = null
    renderer.setSize(width, height, false)
    if (main.samples !== samples) main.dispose()
    main.samples = samples
    main.setSize(width, height)
    mirror.setSize(Math.ceil(width * 0.46), Math.ceil(height * 0.46))
    uniforms.screen.value.set(width, height)
    blur.forEach((m, i) => m.setSize(Math.ceil(width / 2 ** (i + 1)), Math.ceil(height / 2 ** (i + 1))))
  }

  function render(
    camera: PerspectiveCamera,
    radius: number,
    time: number,
    effects: Effects,
    moving = false,
    walking = false,
    focusX = camera.position.x,
    focusZ = camera.position.z,
  ) {
    const enclosed = !!activeRoom && !activeRoom.openSky
    const skydeck = !!activeRoom && activeRoom.openSky
    const streetMode = walking && !activeRoom
    resize(moving && !enclosed, effects.traffic, streetMode)
    if (streetMode !== uniforms.walking.value || enclosed !== uniforms.indoors.value) reflectionPose = null
    uniforms.walking.value = streetMode
    uniforms.indoors.value = enclosed

    cityMesh.visible = !enclosed
    roadMesh.visible = !enclosed
    sky.visible = !enclosed
    lights.visible = !enclosed
    banks.visible = !enclosed && !streetMode
    details.visible = streetMode
    interiorWalls.visible = !!activeRoom
    interiorFloor.visible = enclosed

    if (streetMode) details.update(camera.position.x, camera.position.z)
    if (activeRoom) {
      life.updateIndoor(activeRoom.npcs, activeRoom.cars, activeRoom.origin, time, skydeck)
    } else {
      life.updateOutdoor(
        focusX,
        focusZ,
        camera.position.x,
        camera.position.z,
        time,
        streetMode,
        radius,
        false,
        software,
      )
    }

    sky.position.set(streetMode ? camera.position.x : 0, 0, streetMode ? camera.position.z : 0)
    camera.getWorldDirection(direction)
    uniforms.elevation.value = Math.max(0, (-direction.y - 0.79) / 0.21)
    uniforms.radius.value = skydeck ? 1200 : radius
    uniforms.clockTime.value = time
    uniforms.roadsVisible.value = +effects.roads
    output.material.uniforms.grid.value = +effects.grid
    const draft = moving && software && !enclosed
    if (streetMode && draft && reduced) {
      reduced.update(camera)
      cityMesh.geometry = reduced.preview
    } else {
      cityMesh.geometry = complete
      complete.setDrawRange(0, draft ? complete.userData.draftCount : Infinity)
    }

    // Reflect the view across y = 0 for the canal, wet asphalt, and glossy indoor floors.
    const wantMirror =
      (!draft ||
        !reflectionPose ||
        Math.abs(camera.matrixWorld.elements[8] - reflectionPose.elements[8]) > 0.28 ||
        Math.abs(camera.matrixWorld.elements[10] - reflectionPose.elements[10]) > 0.28 ||
        Math.abs(camera.matrixWorld.elements[12] - reflectionPose.elements[12]) +
          Math.abs(camera.matrixWorld.elements[14] - reflectionPose.elements[14]) >
          3 ||
        enclosed) &&
      (!software || !effects.traffic || !reflectionPose?.equals(camera.matrixWorld))
    if (wantMirror) {
      reflected.copy(camera)
      reflected.position.y = -camera.position.y
      direction.y *= -1
      reflected.lookAt(direction.add(reflected.position))
      floor.visible = false
      interiorFloor.visible = false
      uniforms.lampScale.value = camera.projectionMatrix.elements[5] * mirror.height * 0.5
      renderer.setRenderTarget(mirror)
      renderer.render(scene, reflected)
      if (software) reflectionPose = camera.matrixWorld.clone()
    }
    floor.visible = !enclosed
    interiorFloor.visible = enclosed
    uniforms.lampScale.value = camera.projectionMatrix.elements[5] * main.height * 0.5
    renderer.setRenderTarget(main)
    renderer.render(scene, camera)

    // Diffuse bright pixels over five spatial scales, preserving detail in the original image.
    const opt = filter.material.uniforms
    blur.forEach((target, i) => {
      const input = i ? blur[i - 1] : main
      const step = i ? 0.81 : 0.51
      opt.source.value = input.texture
      opt.delta.value.set(step / input.width, step / input.height)
      opt.first.value = i === 0
      renderer.setRenderTarget(target)
      renderer.render(filter, flat)
    })
    renderer.setRenderTarget(null)
    renderer.render(output, flat)
    // Do not queue intermediate camera poses faster than a software adapter can draw them.
    if (software) {
      fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
      gl.flush()
    }
  }

  function dispose() {
    gl.deleteSync(fence)
    reduced?.preview.dispose()
    cityMesh.geometry = complete
    banks.geometry.dispose()
    details.dispose()
    life.dispose()
    indoorFloorMat.dispose()
    for (const obj of [sky, lights, cityMesh, roadMesh, ground, river, filter, output]) {
      obj.material.dispose()
      obj.geometry.dispose()
    }
    for (const t of [
      main,
      mirror,
      ...blur,
      atlas,
      signs,
      panorama,
      shop,
      asphalt,
      interior,
      spill,
      trails,
      ripple,
    ])
      t.dispose()
    renderer.dispose()
  }

  return {
    render,
    setInterior,
    details,
    life,
    walls: complete,
    roads: roadMesh.geometry,
    dispose,
    software,
    simple: false,
    scene,
    ready,
    rooftops: city.rooftops,
    streets: city.streets,
  }
}
