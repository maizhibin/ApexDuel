import * as THREE from 'three'
import { type Circuit, clamp } from '../game/circuit.ts'
import { wheelAngle } from '../game/dynamics.ts'
import type { Race } from '../game/race.ts'
import type { Tyre } from '../game/setup.ts'
import type { Model } from '../game/vehicles.ts'
import { carModel, type Visual } from './cars.ts'
import { cockpit } from './cockpit.ts'
import { carEffects } from './effects.ts'
import { castCarShadows } from './finish.ts'
import { disposeGroup } from './graphics.ts'
import { addGuide } from './guide.ts'
import { illumination } from './illumination.ts'
import { precipitation } from './precipitation.ts'
import { addRoad } from './road.ts'
import { makeSky, reflections, surfaceMaterials } from './surfaces.ts'
import { addVenue } from './venue.ts'

function world(circuit: Circuit, trees: THREE.Texture) {
  const root = new THREE.Group()
  const mat = surfaceMaterials()
  addRoad(root, circuit, mat)
  const venue = addVenue(root, circuit, mat, trees)
  return { root, circuit, mat, guide: addGuide(root, circuit), ...venue }
}

export async function makeView(canvas: HTMLCanvasElement, circuit: Circuit, mirrors: HTMLElement[]) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
  })
  renderer.setScissorTest(true)
  renderer.info.autoReset = false
  const scene = new THREE.Scene()
  const loader = new THREE.TextureLoader()
  const [sky, trees] = await Promise.all([
    loader.loadAsync('./art/summits.webp'),
    loader.loadAsync('./art/trees.webp'),
  ])
  const panorama = makeSky(sky)
  scene.add(panorama)
  scene.fog = new THREE.FogExp2(0x95b8cc, 0.0031)
  const ambient = new THREE.HemisphereLight(0xeaf6ff, 0x858394, 1.23)
  scene.add(ambient)
  const light = new THREE.DirectionalLight(0xfff6e6, 2.45)
  light.position.set(-5, 8, 3)
  scene.add(light)
  let course = world(circuit, trees)
  const lighting = illumination(scene, panorama, light, ambient)
  lighting.bind(course.root, circuit, course.mat)
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
  scene.add(course.root)
  const env = reflections(renderer, scene)
  scene.environment = env.texture
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  light.castShadow = true
  light.shadow.autoUpdate = false
  light.shadow.mapSize.set(1024, 1024)
  light.shadow.bias = -0.00025
  light.shadow.normalBias = 0.017
  light.shadow.radius = 2
  Object.assign(light.shadow.camera, { left: -9, right: 9, bottom: -9, top: 9, near: 2, far: 43 })
  light.shadow.camera.updateProjectionMatrix()
  scene.add(light.target)
  const groundShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 24),
    new THREE.ShadowMaterial({ opacity: 0.55, color: 0x060a18, depthWrite: false }),
  )
  groundShadow.receiveShadow = true
  groundShadow.rotation.x = -Math.PI / 2
  groundShadow.renderOrder = 2
  scene.add(groundShadow)
  const effects = carEffects(scene)
  const weather = precipitation(scene)
  const models: Visual[] = []
  const interiors: (ReturnType<typeof cockpit> | undefined)[] = []
  // Keep only the currently previewed candidate. The showroom borrows its
  // meshes and the grid takes ownership if the selection is confirmed.
  let candidate: { id: number; visual: Visual } | undefined
  function cancelPreview() {
    if (candidate) disposeGroup(candidate.visual.group)
    candidate = undefined
  }
  function preview(id: number, model: Model, tyre: Tyre) {
    if (candidate?.id === id && candidate.visual.model === model && candidate.visual.tyre === tyre)
      return candidate.visual.group
    cancelPreview()
    if (models[id]?.model === model && models[id].tyre === tyre) return models[id].group
    const visual = carModel(id, model, tyre)
    castCarShadows(visual.group)
    candidate = { id, visual }
    return visual.group
  }
  let measured: Race | undefined
  let refresh = false
  canvas.addEventListener('webglcontextrestored', () => {
    // The render targets are now empty even when the race clock is paused.
    // Invalidate both mirror feeds before the restored grid is drawn.
    measured = undefined
    renderer.setScissorTest(true)
    refresh = true
  })
  const cameras = [0, 1].map(() => new THREE.PerspectiveCamera(50, 1, 0.11, 515))
  function syncCars(race: Race) {
    while (models.length > race.cars.length) {
      const last = models.pop()
      if (last) disposeGroup(last.group)
    }
    for (const {
      id,
      model,
      kit: { tyre },
    } of race.cars) {
      if (models[id]?.model === model && models[id].tyre === tyre) continue
      if (models[id]) disposeGroup(models[id].group)
      if (candidate?.id === id && candidate.visual.model === model && candidate.visual.tyre === tyre) {
        models[id] = candidate.visual
        candidate = undefined
      } else {
        models[id] = carModel(id, model, tyre)
        castCarShadows(models[id].group)
      }
      scene.add(models[id].group)
    }
  }
  const active = [false, false]
  let w = 0,
    h = 0
  function resize() {
    measured = undefined
    const rect = canvas.getBoundingClientRect()
    const scale = Math.min(2, window.devicePixelRatio, Math.sqrt(3_800_000 / (rect.width * rect.height)))
    const nextW = 2 * Math.round((rect.width * scale) / 2),
      nextH = Math.round(rect.height * scale)
    if (w !== nextW || h !== nextH) {
      w = nextW
      h = nextH
      renderer.setSize(w, h, false)
    }
  }
  resize()

  function draw(race: Race, onboard: readonly boolean[], showGuide: boolean) {
    if (course.circuit !== race.circuit) {
      course.dispose()
      disposeGroup(course.root)
      course = world(race.circuit, trees)
      lighting.bind(course.root, race.circuit, course.mat)
      scene.add(course.root)
      refresh = true
    }
    if (lighting.update(race) || refresh) {
      for (const visual of models) visual.group.visible = false
      groundShadow.visible = false
      env.refresh()
      groundShadow.visible = true
      refresh = false
    }
    if (!w || !h) return
    syncCars(race)
    groundShadow.material.opacity = race.sky.night
      ? 0.24
      : 0.55 - 0.29 * (race.sky.snow ? 1 : race.sky.rain)
    for (const [id, seat] of interiors.entries()) {
      if (
        seat &&
        (id >= race.humans || seat.model !== race.cars[id].model || seat.tyre !== race.cars[id].kit.tyre)
      ) {
        seat.dispose()
        interiors[id] = undefined
      }
    }
    const { at } = course.circuit
    effects(race, !reducedMotion.matches)
    const solo = race.humans === 1
    const pane = w / race.humans
    const aspect = pane / h
    course.wheel.rotation.z = -race.elapsed * 0.038
    course.setFinish(race.cars.some((car) => car.distance > race.laps * race.circuit.length - 200))
    course.lights(
      race.phase === 'countdown'
        ? 1 + Math.floor((3 - race.countdown) * 1.66)
        : race.phase === 'racing' && race.elapsed < 2
          ? 6
          : 0,
    )
    renderer.info.reset()
    for (const car of race.cars) {
      const model = models[car.id]
      const distance = car.distance + car.coast
      const point = at(distance, car.offset)
      const heading = Math.atan2(point.tx, -point.tz)
      const motion = Number(!reducedMotion.matches)
      const shake = motion * car.jolt * Math.sin(race.elapsed * 109)
      model.group.position.set(point.x, 0, point.z)
      model.group.rotation.y = -heading - car.yaw
      const gt = car.model !== 'formula'
      model.frame.rotation.z =
        motion * clamp(car.lateral * (gt ? 0.00168 : 0.0006), -0.04, 0.04) + shake * 0.018
      model.frame.rotation.x = motion * clamp(car.accel * (gt ? 0.00132 : 0.00057), -0.023, 0.014)
      model.frame.position.y = shake * 0.016
      model.light.color.set(car.braking ? '#ffbf9d' : '#e50f26')
      model.heads.visible = car.lights
      model.glow.material.opacity = car.braking ? 0.94 : car.lights ? 0.44 : 0.072
      for (const [i, wheel] of model.wheels.entries()) {
        const front = i % 2 === 0
        wheel.rotation.set(
          -car.spin / wheel.position.y,
          front ? -wheelAngle(car.rack, car.spec, Math.sign(wheel.position.x)) : 0,
          0,
          'YXZ',
        )
      }
      if (car.id >= race.humans) continue
      const cam = cameras[car.id]
      // Build a hidden driver's seat before the lights go out, so switching
      // while driving never has to generate the full cabin in one frame.
      if (race.phase === 'countdown' || onboard[car.id]) {
        interiors[car.id] ??= cockpit(car.id, car.model, env.texture, car.kit.tyre)
      }
      const seat = interiors[car.id]
      if (!onboard[car.id]) active[car.id] = false
      if (onboard[car.id] && seat) {
        if (measured !== race || !active[car.id]) seat.align(mirrors[car.id])
        active[car.id] = true
        seat.update(cam, car, race, model.group, aspect, motion, shake)
        continue
      }
      const t = clamp(Math.abs(car.speed) / 82, 0, 1) * motion
      const focal =
        clamp(aspect * 1.128, Math.min(0.54, aspect * 1.79), solo ? 1.025 : 0.963) * (1 - t * 0.16)
      cam.aspect = aspect
      cam.fov = THREE.MathUtils.radToDeg(2 * Math.atan(0.5 / focal))
      cam.updateProjectionMatrix()
      const behind = (gt ? 6.73 : 6.43) + t * 0.78 + (solo ? 0.25 : 0)
      const blend = clamp(race.elapsed / 1.3, 0, 1)
      const offset =
        motion *
        Math.min(1, aspect * 1.9) *
        (car.id === 0 ? 1 : -1) *
        (gt ? 0.96 : 0.59) *
        (1 - blend * blend * (3 - 2 * blend))
      const camera = at(distance - behind, car.offset + offset)
      cam.position.set(camera.x, (gt ? 2.61 : 2.29) + 0.42 * t + 0.068 * shake, camera.z)
      const look = at(distance + 6.1, car.offset + car.yaw * 2.1 - offset * 1.26 + point.bend * t * 43)
      cam.lookAt(look.x, (gt ? 0.13 - 0.33 * (1 - blend) : 0.04) + t * 0.39, look.z)
      cam.rotateZ(clamp(point.bend * t * 1.85, -0.027, 0.027))
    }
    for (let i = 0; i < race.humans; i++) {
      const seat = onboard[i] ? interiors[i] : undefined
      renderer.setViewport(i * pane, 0, pane, h)
      renderer.setScissor(i * pane, 0, pane, h)
      for (const car of race.cars) {
        const near =
          models[i].group.position.distanceToSquared(models[car.id].group.position) < 340 * 340
        models[car.id].group.visible =
          car.id === i
            ? !seat
            : near && (car.id >= race.humans || race.phase === 'racing' || !!seat) && car.finish === null
      }
      const focus = models[i].group
      light.target.position
        .set(0, 0, seat ? -6 : 0)
        .applyQuaternion(focus.quaternion)
        .add(focus.position)
      light.position.set(-10, 16, 6).add(light.target.position)
      groundShadow.position.copy(light.target.position)
      groundShadow.position.y = 0.034
      light.shadow.needsUpdate = true
      lighting.focus(race, models, i)
      seat?.reflect(renderer, scene, race.elapsed)
      lighting.reflect(renderer, cameras[i], pane, h)
      // Only the forward camera sees its driver's speed-dependent line.
      const driver = race.cars[i]
      if (showGuide && driver.finish === null && race.phase !== 'finished') {
        course.guide.show(driver, race.laps * race.circuit.length - driver.distance)
      }
      weather.show(race, i, !reducedMotion.matches)
      renderer.render(scene, cameras[i])
      weather.drops.visible = false
      lighting.clearReflection()
      course.guide.mesh.visible = false
      seat?.draw(renderer)
    }
    measured = race
    return renderer.info.render
  }
  return { resize, draw, preview, cancelPreview }
}
