import * as THREE from 'three'
import type { Look } from '../game/camera.ts'
import { clamp } from '../game/circuit.ts'
import type { Livery } from '../game/livery.ts'
import type { Car, Race } from '../game/race.ts'
import type { Tyre } from '../game/setup.ts'
import type { Model } from '../game/vehicles.ts'
import { directCamera } from './camera-stability.ts'
import { layouts, wheelScale } from './cockpit-layout.ts'
import { closedCabin } from './dashboard.ts'
import { lightDirection } from './daylight.ts'
import { castCarShadows } from './finish.ts'
import { openCabin } from './formula-seat.ts'
import { disposeGroup, type XYZ } from './graphics.ts'
import type { illumination } from './illumination.ts'
import { instruments } from './instruments.ts'
import { prototypes } from './prototype-body.ts'
import { steering } from './steering.ts'
import { trim } from './trim.ts'

// Driver eye points in metres in each car's coordinate system, +Z to the rear.
const eye: Record<Model, XYZ> = {
  m4: [-0.34, 1.114, 0.394],
  amg: [-0.343, 1.041, 0.522],
  huracan: [-0.33, 0.963, 0.217],
  gt3r: [-0.32, 1.067, 0.213],
  formula: [0, 0.858, 0.368],
  f296: [-0.33, 1.005, 0.201],
  m720: [-0.317, 0.987, 0.188],
  r8: [-0.331, 1.017, 0.248],
  gtr: [-0.35, 1.123, 0.36],
  c8: [-0.335, 1.006, 0.156],
  vantage: [-0.342, 1.054, 0.46],
  mustang: [-0.348, 1.116, 0.407],
  rcf: [-0.351, 1.102, 0.39],
  lyra: [-0.326, 1.024, 0.527],
  vela: [-0.327, 0.961, 0.116],
  orion: prototypes.orion.seat,
  nova: prototypes.nova.seat,
}
const horizon = 0.406
function project(camera: THREE.PerspectiveCamera, aspect: number, focal: number) {
  camera.aspect = aspect
  camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(0.5 / focal))
  camera.updateProjectionMatrix()
  camera.projectionMatrix.elements[9] = 2 * horizon - 1
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
}

export function cockpit(
  id: number,
  model: Model,
  environment: THREE.Texture,
  tyre: Tyre,
  livery: Livery,
) {
  const seat = eye[model]
  const gt = model !== 'formula'
  // A separate depth buffer keeps the steering wheel close and sharp without
  // sacrificing depth precision at the far end of the circuit.
  const room = new THREE.Scene()
  const lens = new THREE.PerspectiveCamera(60, 1, 0.018, 5)
  const sun = new THREE.DirectionalLight(0xfff6e7, gt ? 2.5 : 2.55)
  const fill = new THREE.DirectionalLight(0xddefff, 0.72)
  fill.position.set(-2, 3, 1)
  const interiorLight = new THREE.HemisphereLight(0xe1edff, 0x786353, gt ? 0.63 : 1.12)
  room.add(interiorLight, sun, fill)
  room.environment = environment
  const hands = new THREE.Group()
  const cabin = new THREE.Group()
  room.add(cabin)
  const materials = trim(model, livery)
  const backlights = Object.values(materials.buttons)
  const mirror = new THREE.WebGLRenderTarget(512, 144, { depthBuffer: true, generateMipmaps: false })
  const rear = new THREE.PerspectiveCamera(31, 512 / 144, 0.08, 260)
  const frame = gt
    ? closedCabin(cabin, materials, model, seat, mirror.texture)
    : openCabin(cabin, materials, id, seat, mirror.texture, tyre)
  cabin.add(hands)
  const { wheel, turn } = steering(hands, materials, model)
  const mounted = layouts[model].rim === 'display'
  const display = instruments(mounted ? wheel : hands, materials, model)
  castCarShadows(cabin)
  sun.castShadow = true
  sun.shadow.mapSize.set(768, 768)
  sun.shadow.bias = -0.000065
  sun.shadow.normalBias = 0.0024
  sun.shadow.radius = 2.8
  Object.assign(sun.shadow.camera, {
    left: -1.38,
    right: 1.38,
    bottom: -1.69,
    top: 1.39,
    near: 6,
    far: 14,
  })
  sun.shadow.camera.updateProjectionMatrix()
  // On a straight the closed cockpit moves with the driver. Moving the
  // eye or updating the displays doesn't change where the shadows fall.
  // The exposed Formula wheels, on the other hand, turn in direct sunlight.
  sun.shadow.autoUpdate = !gt
  const shadowSun = new THREE.Vector3()
  let shadowRack = 0
  let shadowBlade = 0
  let shadowAspect = 0

  const placement = { x: 0, y: 0.12, width: 0.31 }
  function align(anchor: HTMLElement) {
    last = -Infinity
    shadowAspect = 0
    const container = anchor.offsetParent as HTMLElement | null
    if (!container?.offsetHeight) return
    // Resolve the available gap only on a layout change, not every frame.
    const h = container.offsetHeight
    placement.x = (anchor.offsetLeft + 0.5 * (anchor.offsetWidth - container.offsetWidth)) / h
    placement.y = (anchor.offsetTop + 0.5 * anchor.offsetHeight) / h
    placement.width = anchor.offsetWidth / h
  }

  const inverse = new THREE.Quaternion()
  function update(
    cam: THREE.PerspectiveCamera,
    car: Car,
    race: Race,
    root: THREE.Group,
    aspect: number,
    motion: number,
    shake: number,
    look?: Look,
    damping = directCamera,
  ) {
    const speed = clamp(Math.abs(car.speed) / 82, 0, 1)
    const lateral = clamp(car.lateral * 0.00097, -0.021, 0.021) * motion * damping.sway
    const tilt = clamp(car.accel * 0.00073, -0.012, 0.008) * motion * damping.sway
    const yaw = root.rotation.y
    // Keep the wheel and dashboard anchored while the outside view settles.
    // Only an intentional glance pans both the cabin and the road.
    const glance = (look?.x ?? 0) * 1.43
    const pitch = -(look?.y ?? 0) * 0.27
    const bob = shake * 0.006 * damping.sway
    const f = clamp(aspect * 0.84, Math.min(aspect * 1.37, 0.485), 0.864) * (1 - speed * 0.056 * motion)
    project(cam, aspect, f)
    cam.position
      .set(seat[0] - lateral, seat[1] + bob, seat[2] + tilt)
      .applyQuaternion(root.quaternion)
      .add(root.position)
    cam.quaternion.copy(root.quaternion)
    cam.rotateY(-glance - damping.yaw)
    cam.rotateX(tilt * 0.86 + pitch)
    cam.rotateZ(lateral * 0.48 + bob * 0.56)
    // The rear feed is a second actual track render from the tail of this car.
    rear.position
      .set(0, gt ? 1.08 : 0.88, car.spec.length * 0.48)
      .applyQuaternion(root.quaternion)
      .add(root.position)
    rear.quaternion.copy(root.quaternion)
    rear.rotateY(Math.PI)
    rear.rotateX(-0.07)

    project(lens, aspect, 0.86)
    lens.rotation.set(-tilt * 0.54 + pitch, -glance, -0.54 * lateral, 'YXZ')
    lens.position.set(-lateral * 0.5, -bob, tilt * 0.55)
    sun.position
      .copy(lightDirection(race.sky, race.circuit))
      .multiplyScalar(10)
      .applyQuaternion(inverse.copy(root.quaternion).invert())
    const { night, dusk, rain, snow } = race.sky
    const clouds = snow ? 1 : rain
    sun.intensity = night ? 0.32 : (gt ? 2.5 : 2.55) * (1 - 0.65 * clouds)
    sun.color.setHex(night ? 0x82abff : dusk ? 0xffb36b : 0xfff6e7)
    fill.intensity = night ? 0.34 : dusk ? 0.58 : 0.72
    fill.color.setHex(night ? 0x95c2fa : dusk ? 0xaecaff : 0xddefff)
    interiorLight.intensity = (gt ? 0.63 : 1.12) * (night ? 0.41 : dusk ? 0.8 : 1 + 0.26 * clouds)
    for (const cap of backlights) cap.emissiveIntensity = night ? 0.28 : car.lights ? 0.17 : 0.045
    room.environmentIntensity = night ? 0.9 : 1
    room.environmentRotation.y = -yaw
    const scale = wheelScale(aspect)
    hands.scale.set(scale, scale, 1)
    // Keep the LCD above the touch pedals even when mounted on the wheel.
    hands.position.y = -(mounted ? 0.128 : 0.162) * (1 - scale)
    turn(car.rack)
    display(car, race)
    const blade = frame(aspect, car, placement, race, motion) ?? 0
    // Keep displacements smaller than one texel on the cabin shadow map.
    // Compare with the last render so that small movements accumulate.
    if (
      gt &&
      (shadowAspect !== aspect ||
        Math.abs(shadowRack - car.rack) > 0.0005 ||
        Math.abs(shadowBlade - blade) > 0.002 ||
        shadowSun.distanceToSquared(sun.position) > 0.012 ** 2)
    ) {
      shadowAspect = aspect
      shadowRack = car.rack
      shadowBlade = blade
      shadowSun.copy(sun.position)
      sun.shadow.needsUpdate = true
    }
  }
  // The dashboard is rendered in eye space with its own near plane.
  // Move the track's light projection into that space before each view.
  const localProjection = new THREE.Matrix4()
  const offset = new THREE.Matrix4().makeTranslation(...seat)
  let shaded = false
  function shade(
    renderer: THREE.WebGLRenderer,
    lighting: ReturnType<typeof illumination>,
    root: THREE.Group,
  ) {
    if (!shaded) {
      lighting.coat(cabin, renderer, localProjection)
      renderer.compile(room, lens)
      shaded = true
    }
    root.updateWorldMatrix(true, false)
    localProjection
      .multiplyMatrices(lighting.field.uniforms.localProjection.value, root.matrixWorld)
      .multiply(offset)
  }
  let last = -Infinity
  function reflect(renderer: THREE.WebGLRenderer, scene: THREE.Scene, elapsed: number) {
    if (elapsed >= last && elapsed - last < 1 / 30 - 0.0001) return
    renderer.setRenderTarget(mirror)
    renderer.render(scene, rear)
    renderer.setRenderTarget(null)
    last = elapsed
  }
  function draw(renderer: THREE.WebGLRenderer) {
    renderer.autoClear = false
    renderer.clearDepth()
    renderer.render(room, lens)
    renderer.autoClear = true
  }
  function dispose() {
    sun.shadow.dispose()
    mirror.dispose()
    disposeGroup(cabin)
  }
  return { model, tyre, livery: materials.livery, update, reflect, draw, dispose, align, shade }
}
