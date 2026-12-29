import * as THREE from 'three'
import { type CameraMode, neutralLook, updateLook } from '../game/camera.ts'
import { type Circuit, clamp } from '../game/circuit.ts'
import { driverPose, followsRoute } from '../game/city-drive.ts'
import { approachSignal } from '../game/city-signals.ts'
import type { Broadcast } from '../game/finish-line.ts'
import { type Livery, sameLivery } from '../game/livery.ts'
import type { Controls, Race } from '../game/race.ts'
import type { Tyre } from '../game/setup.ts'
import type { Model } from '../game/vehicles.ts'
import { cameraStabilizer } from './camera-stability.ts'
import { casterLayer, farCar, raceDetail } from './car-detail.ts'
import { carModel, type Visual } from './cars.ts'
import { celebration } from './celebration.ts'
import { chaseCamera } from './chase-camera.ts'
import { lookoutCamera } from './city-lookout.ts'
import { cityWorld } from './city-world.ts'
import { cockpit } from './cockpit.ts'
import { localLighting } from './daylight.ts'
import { carEffects } from './effects.ts'
import { castCarShadows } from './finish.ts'
import { frontCamera, rearCamera } from './front-camera.ts'
import { personalGhost } from './ghost.ts'
import { disposeGroup } from './graphics.ts'
import { addGuide } from './guide.ts'
import { illumination } from './illumination.ts'
import { addLandmarks } from './landmarks.ts'
import { precipitation } from './precipitation.ts'
import { replayCamera, type Shot, type Stage } from './replay-camera.ts'
import { ringMarkers } from './ring-markers.ts'
import { addRoad } from './road.ts'
import { makeSky, reflections, sceneryTextures, surfaceMaterials } from './surfaces.ts'
import { trackLens } from './track-lens.ts'
import { trackShade } from './track-light.ts'
import { addVenue } from './venue.ts'
import { lakeArtwork } from './west-lake-loop.ts'
import { wetView } from './wet-view.ts'
import { rollWheels, suspension, updateDiscs } from './wheels.ts'

type Finish = Pick<Visual, 'model' | 'tyre' | 'livery'>
function matches(visual: Finish | undefined, model: Model, tyre: Tyre, livery: Livery) {
  return visual?.model === model && visual.tyre === tyre && sameLivery(visual.livery, livery)
}

function world(
  circuit: Circuit,
  trees: THREE.Texture,
  changed: () => void,
  compact: boolean,
  cached?: ReturnType<typeof lakeArtwork>,
) {
  const root = new THREE.Group()
  const mat = surfaceMaterials(circuit.theme === 'fjord', circuit.series === 'city')
  const city = circuit.series === 'city'
  const loop = city ? (cached ?? lakeArtwork(changed, compact)) : undefined
  const updateRoad = loop ? cityWorld(root, circuit, mat, trees, loop) : addRoad(root, circuit, mat)
  const venue = city ? undefined : addVenue(root, circuit, mat, trees)
  if (!city) {
    ringMarkers(root, circuit)
    addLandmarks(root, circuit, mat)
  }
  return { root, circuit, mat, loop, guide: addGuide(root, circuit), updateRoad, venue }
}

export function makeView(
  canvas: HTMLCanvasElement,
  mirrors: HTMLElement[],
  preferences: readonly { stability: number }[],
) {
  function createRenderer() {
    const renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    })
    renderer.setScissorTest(true)
    renderer.info.autoReset = false
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFShadowMap
    return renderer
  }
  let renderer = createRenderer()
  let lost = false
  const scene = new THREE.Scene()
  const active = [false, false]
  let refresh = false
  function sceneryChanged() {
    // The race clock stays at zero on the grid. Re-align the mirrors so
    // their frame-rate limiter doesn't keep a reflection of the old sky.
    active.fill(false)
    refresh = true
  }
  const { sky, trees } = sceneryTextures(sceneryChanged)
  const panorama = makeSky(sky)
  scene.add(panorama)
  scene.fog = new THREE.FogExp2(0x95b8cc, 0.0031)
  const ambient = new THREE.HemisphereLight(0xeaf6ff, 0x858394, 1.23)
  scene.add(ambient)
  const light = new THREE.DirectionalLight(0xfff6e6, 2.45)
  light.position.set(-5, 8, 3)
  scene.add(light)
  // Build only the course the player actually takes to the grid.
  let course: ReturnType<typeof world> | undefined
  const lighting = illumination(scene, panorama, light, ambient)
  const touch = navigator.maxTouchPoints > 0 || window.matchMedia('(any-pointer: coarse)').matches
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
  let lens: ReturnType<typeof trackLens> | undefined
  const env = reflections(scene)
  scene.environment = env.texture
  light.castShadow = true
  light.shadow.autoUpdate = false
  light.shadow.camera.layers.enable(casterLayer)
  light.shadow.mapSize.set(1024, 1024)
  light.shadow.bias = -0.00025
  light.shadow.normalBias = 0.017
  light.shadow.radius = 2
  Object.assign(light.shadow.camera, { left: -9, right: 9, bottom: -9, top: 9, near: 6, far: 34 })
  light.shadow.camera.updateProjectionMatrix()
  scene.add(light.target)
  const groundShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(18, 18),
    new THREE.ShadowMaterial({ opacity: 0.55, color: 0x060a18, depthWrite: false }),
  )
  // Fade within the light camera's 9 m radius. A low sun can otherwise
  // leave just the tip of a distant rival's wing shadow on the local plane.
  groundShadow.material.onBeforeCompile = (shader) => {
    // Keep one uniform layout when leaving the Ring and returning. Other
    // courses set localSun to zero so the depth read is skipped.
    const varyings = 'varying vec2 footprint;\nvarying vec3 shadowPoint;\n'
    Object.assign(shader.uniforms, lighting.field.uniforms)
    shader.vertexShader =
      varyings +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `footprint=position.xy;
       shadowPoint=(modelMatrix*vec4(position,1.)).xyz;
       #include <begin_vertex>`,
      )
    shader.fragmentShader =
      varyings +
      trackShade +
      shader.fragmentShader.replace(
        '#include <tonemapping_fragment>',
        `gl_FragColor.a*=1.-smoothstep(6.4,8.98,length(footprint));
       gl_FragColor.a*=1.-.94*localShade(shadowPoint);
       #include <tonemapping_fragment>`,
      )
  }
  groundShadow.receiveShadow = true
  groundShadow.renderOrder = 2
  scene.add(groundShadow)
  const effects = carEffects(scene)
  const festival = celebration(scene, touch)
  const ghost = personalGhost(scene)
  const weather = precipitation(scene)
  const wet = wetView(scene)
  const models: Visual[] = []
  const detail: (ReturnType<typeof raceDetail> | undefined)[] = []
  const far = [0, 0]
  let gridReady = false
  const interiors: (ReturnType<typeof cockpit> | undefined)[] = []
  // Keep only the currently previewed candidate. The showroom borrows its
  // meshes and the grid takes ownership if the selection is confirmed.
  let candidate: { id: number; visual: Visual } | undefined
  function cancelPreview() {
    if (candidate) disposeGroup(candidate.visual.group)
    candidate = undefined
  }
  function preview(id: number, model: Model, tyre: Tyre, livery: Livery) {
    if (matches(models[id], model, tyre, livery)) {
      cancelPreview()
      return models[id].group
    }
    // Only mutate an unconfirmed candidate. The live grid can still be redrawn
    // when the device rotates and must keep its finish if the editor is closed.
    if (candidate?.id === id) {
      const current = candidate.visual
      if (current.model === model && current.tyre === tyre && current.repaint(livery)) {
        return current.group
      }
    }
    cancelPreview()
    const visual = carModel(id, model, tyre, livery)
    castCarShadows(visual.group)
    candidate = { id, visual }
    return visual.group
  }
  let measured: Race | undefined
  const prepared = [false, false]
  const rehearsal = new THREE.PerspectiveCamera(58, 1, 0.1, 515)
  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault()
    lost = true
    // Detach GPU disposal listeners while their context is still current.
    // Road streaming and probe eviction can otherwise delete stale objects
    // long after the context has been restored.
    renderer.dispose()
  })
  canvas.addEventListener('webglcontextrestored', () => {
    renderer = createRenderer()
    renderer.setSize(w, h, false)
    lost = false
    // Invalidate both mirror feeds before the restored grid is drawn.
    measured = undefined
    prepared.fill(false)
    gridReady = false
    refresh = true
  })
  const cameras = [0, 1].map(() => new THREE.PerspectiveCamera(50, 1, 0.11, 515))
  const looks = [neutralLook(), neutralLook()]
  const stabilize = [cameraStabilizer(), cameraStabilizer()]
  function glance(inputs?: readonly Controls[], dt?: number) {
    const first = updateLook(looks[0], inputs?.[0], dt)
    const second = updateLook(looks[1], inputs?.[1], dt)
    return first || second
  }
  const broadcast = new THREE.PerspectiveCamera(50, 1, 0.11, 515)
  function syncCars(race: Race) {
    const useDetail = race.cars.length > 1 || !!course?.loop?.compact
    if (race.cars.length !== models.length) gridReady = false
    while (models.length > race.cars.length) {
      const last = models.pop()
      detail.pop()
      if (last) disposeGroup(last.group)
    }
    for (const car of race.cars) {
      const {
        id,
        model,
        kit: { tyre },
      } = car
      if (matches(models[id], model, tyre, car)) {
        if (useDetail) detail[id] ??= raceDetail(models[id])
        continue
      }
      if (models[id]) disposeGroup(models[id].group)
      if (candidate?.id === id && matches(candidate.visual, model, tyre, car)) {
        models[id] = candidate.visual
        candidate = undefined
      } else {
        models[id] = carModel(id, model, tyre, car)
        castCarShadows(models[id].group)
      }
      scene.add(models[id].group)
      gridReady = false
      detail[id] = useDetail ? raceDetail(models[id]) : undefined
    }
  }
  let w = 0,
    h = 0
  function resize() {
    measured = undefined
    const rect = canvas.getBoundingClientRect()
    const compact = course?.loop?.compact
    const budget = compact ? 1_120_000 : 3_800_000
    const scale = Math.min(
      compact ? 1.56 : 2,
      window.devicePixelRatio,
      Math.sqrt(budget / (rect.width * rect.height)),
    )
    const nextW = 2 * Math.round((rect.width * scale) / 2),
      nextH = Math.round(rect.height * scale)
    if (w !== nextW || h !== nextH) {
      w = nextW
      h = nextH
      if (!lost) renderer.setSize(w, h, false)
    }
  }
  resize()

  function draw(
    race: Race,
    views: readonly CameraMode[],
    showGuide: boolean,
    warm = false,
    shot?: Shot,
    only?: number,
  ) {
    if (lost) return
    const local = localLighting(race.circuit)
    if (course?.circuit !== race.circuit) {
      if (local && !touch) lens ??= trackLens()
      else if (lens) {
        lens.dispose()
        lens = undefined
      }
      const compact = !!course?.loop?.compact
      const cached = race.circuit.series === 'city' ? course?.loop : undefined
      if (course) {
        if (!cached) course.loop?.dispose()
        course.venue?.dispose()
        disposeGroup(course.root, cached?.textures)
      }
      course = world(race.circuit, trees, sceneryChanged, touch, cached)
      if (compact !== !!course.loop?.compact) resize()
      lighting.bind(course.root, race.circuit, course.mat, touch, course.loop)
      scene.add(course.root)
      if (local) {
        renderer.compile(course.root, cameras[0], scene)
        env.prepare(renderer, course.root, cameras[0])
      }
      prepared.fill(false)
      refresh = true
    }
    course.updateRoad(race, shot?.driver, !reducedMotion.matches)
    lighting.avenue.expose(race.sky)
    course.venue?.updateCrowd(race.elapsed - race.countdown, !reducedMotion.matches, race.sky)
    if (lighting.update(race, !reducedMotion.matches) || refresh) {
      lighting.capture(renderer, race.sky, refresh)
      for (const visual of models) visual.group.visible = false
      groundShadow.visible = false
      env.refresh(renderer)
      groundShadow.visible = true
      refresh = false
    }
    if (!w || !h) return
    syncCars(race)
    // Free drive skips the countdown. Also cover an immediate tap on
    // Start before the idle callback had a chance to run on the grid.
    if (
      !shot &&
      race.tour &&
      race.phase === 'racing' &&
      race.elapsed === 0 &&
      race.cars.some((car) => car.id < race.humans && !prepared[car.id])
    )
      warm = true
    if (race.circuit.series === 'city') for (const model of models) lighting.avenue.car(model.group)
    if (local && measured !== race)
      for (const model of models) {
        if (lighting.coat(model.group, renderer)) renderer.compile(model.group, cameras[0], scene)
      }
    const { night, dusk, rain, snow } = race.sky
    groundShadow.material.opacity = night ? 0.23 : (dusk ? 0.61 : 0.52) * (1 - 0.7 * (snow ? 1 : rain))
    groundShadow.material.color.setHex(dusk ? 0x100e20 : 0x060a18)
    for (const [id, seat] of interiors.entries()) {
      const car = race.cars[id]
      if (seat && (id >= race.humans || !matches(seat, car.model, car.kit.tyre, car))) {
        seat.dispose()
        interiors[id] = undefined
        prepared[id] = false
      }
    }
    // Across West Lake the opposite shore and hilltop pagodas are visible
    // well beyond a circuit's usual braking-distance fog.
    const farClip = race.circuit.series === 'city' ? 1850 : 515
    if (broadcast.far !== farClip)
      for (const camera of [broadcast, ...cameras]) {
        camera.far = farClip
        camera.updateProjectionMatrix()
      }
    effects(race, !reducedMotion.matches, !!shot)
    const panes = shot && only === undefined ? 1 : race.humans
    const pane = w / panes
    const aspect = pane / h
    if (course.venue) course.venue.wheel.rotation.z = -race.elapsed * 0.038
    course.venue?.setFinish(
      race.cars.some((car) => car.distance > race.laps * race.circuit.length - 200),
    )
    course.venue?.lights(
      race.phase === 'countdown'
        ? 1 + Math.floor((3 - race.countdown) * 1.66)
        : race.phase === 'racing' && race.elapsed < 2
          ? 6
          : 0,
    )
    renderer.info.reset()
    for (const car of race.cars) {
      const model = models[car.id]
      const point = driverPose(race.circuit, car)
      const heading = Math.atan2(point.tx, -point.tz)
      const motion = Number(!reducedMotion.matches)
      const shake = motion * car.jolt * Math.sin(race.elapsed * 109)
      const gt = car.model !== 'formula'
      const ride = suspension(race.circuit, car.distance + car.coast, car.offset, gt)
      model.group.position.set(point.x, ride?.height ?? point.height, point.z)
      model.group.rotation.set(Math.atan(point.grade), -heading, Math.atan(point.bank ?? 0), 'YXZ')
      model.group.rotateY(-car.yaw)
      model.frame.rotation.z =
        motion * clamp(car.lateral * (gt ? 0.00168 : 0.0006), -0.04, 0.04) + shake * 0.018
      model.frame.rotation.x = motion * clamp(car.accel * (gt ? 0.00132 : 0.00057), -0.023, 0.014)
      const load = (('vertical' in point && point.vertical) || 0) * car.speed ** 2
      model.frame.position.y = shake * 0.016 - motion * clamp(load * 0.003, -0.026, 0.021)
      model.light.color.set(car.braking ? '#ffbf9d' : '#e50f26')
      updateDiscs(model.discs, car, race.sky)
      model.heads.visible = car.lights
      model.glow.material.opacity = car.braking ? 0.94 : car.lights ? 0.44 : 0.072
      rollWheels(model.wheels, car, car.rack, car.spin, car.rearSpin, ride?.travel)
      if (shot || car.id >= race.humans) continue
      const cam = cameras[car.id]
      const look = looks[car.id]
      const mode = car.street?.lookout ? 'chase' : views[car.id]
      const damping = stabilize[car.id](
        car,
        race.elapsed,
        heading + car.yaw,
        mode,
        preferences[car.id].stability,
      )
      if (warm || race.phase === 'countdown' || mode === 'cockpit') {
        interiors[car.id] ??= cockpit(car.id, car.model, env.texture, car.kit.tyre, car)
      }
      const seat = interiors[car.id]
      if (mode !== 'cockpit') active[car.id] = false
      if (look.rear && mode !== 'chase') {
        rearCamera(cam, car, model.group, aspect)
        continue
      }
      if (mode === 'cockpit' && seat) {
        if (measured !== race || !active[car.id]) seat.align(mirrors[car.id])
        active[car.id] = true
        seat.update(cam, car, race, model.group, aspect, motion, shake, look, damping)
        continue
      }
      if (mode === 'windshield' || mode === 'bumper') {
        frontCamera(cam, car, model.group, aspect, motion, shake, mode === 'bumper', look, damping)
        continue
      }
      const sight = car.street?.lookout
      if (sight && !look.rear && !look.x && !look.y) {
        lookoutCamera(cam, point, car.offset, sight, aspect)
        continue
      }
      chaseCamera(cam, race, car, point, aspect, motion, shake, look, damping)
    }
    if (!gridReady && models.length > 1 && (warm || race.phase === 'countdown')) {
      // Cars on the last starting row can already be small in chase view
      // but fill the windshield on the first switch. Exercise both sets of
      // buffers before lights-out. All six cars fit inside this overhead view.
      renderer.setScissor(0, 0, 2, 2)
      rehearsal.aspect = 1
      rehearsal.fov = 58
      rehearsal.updateProjectionMatrix()
      rehearsal.position.set(0, 0, 0)
      for (const { group } of models) {
        group.visible = true
        rehearsal.position.add(group.position)
      }
      rehearsal.position.multiplyScalar(1 / models.length)
      const { x, y, z } = rehearsal.position
      rehearsal.position.set(x, y + 35, z + 1)
      rehearsal.lookAt(x, y, z)
      lighting.focus(race, models, 0)
      festival.warm()
      renderer.render(scene, rehearsal)
      festival.hide()
      for (const show of detail) show?.(true)
      renderer.render(scene, rehearsal)
      for (const show of detail) show?.(false)
      gridReady = true
    }
    if (warm || (race.phase === 'countdown' && race.countdown === 3))
      wet.prepare(renderer, race, !reducedMotion.matches)
    if (shot) replayCamera(broadcast, race, shot, aspect)
    else ghost.show(race, models[0], views[0], cameras[0])
    for (let i = 0; i < panes; i++) {
      if (only !== undefined && only !== i) continue
      const id = shot?.driver ?? i
      const camera = shot ? broadcast : cameras[i]
      const rear = !shot && looks[i].rear
      const selected = shot || race.cars[id].street?.lookout ? 'chase' : views[i]
      const mode = rear && selected !== 'chase' ? 'bumper' : selected
      const seat = mode === 'cockpit' ? interiors[i] : undefined
      const driver = race.cars[id]
      const lightCity = !!course.loop?.compact && !shot?.photo
      const focus = models[id].group
      if (course.loop) lighting.avenue.capture(renderer, race.sky, focus.position, i)
      else if (local)
        lighting.localLight(renderer, race, focus.position, driver.distance + driver.coast, i)
      renderer.setViewport(i * pane, 0, pane, h)
      const cabin = interiors[i]
      if (local && cabin && (seat || !prepared[i])) cabin.shade(renderer, lighting, focus)
      if (!prepared[i] && cabin && (warm || race.phase === 'countdown')) {
        // Creating meshes alone does not upload buffers, compile material
        // variants or allocate the mirror. Exercise both pipelines once on
        // the grid. The visible pass clears this tiny scissor before display.
        renderer.setScissor(i * pane, 0, 2, 2)
        lighting.focus(race, models, i)
        if (!seat) {
          cabin.update(rehearsal, driver, race, focus, aspect, 0, 0)
          focus.visible = false
          cabin.reflect(renderer, scene, race.elapsed)
          cabin.draw(renderer)
        }
        if (mode !== 'chase') {
          focus.visible = true
          detail[id]?.(false, lightCity)
          rehearsal.aspect = 1
          rehearsal.fov = 58
          rehearsal.updateProjectionMatrix()
          rehearsal.position.set(0, 2.6, 6.8).applyQuaternion(focus.quaternion).add(focus.position)
          rehearsal.lookAt(focus.position)
          light.shadow.needsUpdate = true
          lighting.reflect(renderer, rehearsal, pane, h)
          renderer.render(scene, rehearsal)
          lighting.clearReflection()
        }
        prepared[i] = true
      }
      renderer.setScissor(i * pane, 0, pane, h)
      for (const car of race.cars) {
        const near = focus.position.distanceToSquared(models[car.id].group.position) < 340 * 340
        models[car.id].group.visible =
          car.id === id
            ? mode === 'chase' || mode === 'windshield'
            : near &&
              (car.id >= race.humans || race.phase === 'racing' || mode !== 'chase') &&
              (car.finish === null || (!!shot && car.speed > 0))
      }
      groundShadow.position.copy(focus.position)
      groundShadow.position.y += 0.034
      groundShadow.quaternion.copy(focus.quaternion)
      groundShadow.rotateX(-Math.PI / 2)
      light.shadow.needsUpdate = true
      lighting.focus(race, models, id)
      // Mirrors and the road reflection are small offscreen targets. Keep
      // the driver's own car and anyone alongside it at full resolution.
      if (seat || race.sky.water > 0) {
        for (let j = 0; j < models.length; j++) {
          const other = models[j].group
          detail[j]?.(
            other.visible &&
              (lightCity || (j !== id && focus.position.distanceToSquared(other.position) > 64)),
          )
        }
      }
      seat?.reflect(renderer, scene, race.elapsed)
      lighting.reflect(renderer, camera, pane, h)
      const focalLength = h * camera.projectionMatrix.elements[5]
      let next = 0
      for (let j = 0; j < models.length; j++) {
        const other = models[j].group
        // Keep the entire photo composition at full detail on both the
        // small preview and the print, even when the subject is an AI.
        const small =
          !shot?.photo &&
          j !== id &&
          other.visible &&
          farCar(
            camera.position.distanceToSquared(other.position),
            focalLength,
            !shot && measured === race && !!(far[i] & (1 << j)),
          )
        if (small) next |= 1 << j
        detail[j]?.(small, lightCity && other.visible)
      }
      if (!shot) far[i] = next
      // Only the forward camera sees its driver's speed-dependent line.
      if (
        showGuide &&
        !rear &&
        driver.finish === null &&
        race.phase !== 'finished' &&
        followsRoute(race.circuit, driver)
      ) {
        course.guide.show(
          driver,
          race.tour ? Infinity : race.laps * race.circuit.length - driver.distance,
          approachSignal(race, driver),
        )
      }
      weather.show(race, id, focus, !reducedMotion.matches)
      if (!shot) wet.show(race, driver, mode, camera, !reducedMotion.matches)
      if (shot?.stage?.time !== undefined)
        festival.show(camera, race, shot.stage.lane ?? driver.offset, shot.stage.time)
      renderer.render(scene, camera)
      festival.hide()
      wet.hide()
      weather.drops.visible = false
      lighting.clearReflection()
      course.guide.mesh.visible = false
      seat?.draw(renderer)
      lens?.draw(renderer, i * pane, pane, h)
    }
    ghost.hide()
    // The garage can borrow these models between races.
    lighting.avenue.hide()
    for (const show of detail) show?.(false)
    if (!shot || only === undefined) measured = race
    return renderer.info.render
  }

  function finish(
    race: Race,
    views: readonly CameraMode[],
    guide: boolean,
    feed: Broadcast,
    area: Stage,
  ) {
    // Each half still gets exactly one main pass. Render the racing half
    // last so its mirrors, guide and local lighting stay on the live clock.
    const { driver, film, pane } = feed
    draw(
      feed.race,
      [],
      false,
      false,
      {
        driver,
        angle: 'follow',
        stage: { ...area, time: film?.time, lane: film?.lane },
      },
      pane,
    )
    if (pane !== undefined) draw(race, views, guide, false, undefined, 1 - pane)
  }
  // Re-render only on shutter press. Copy the default framebuffer while
  // it is valid, before restoring the live size in this same browser task.
  // No persistent render target or preserveDrawingBuffer on racing frames.
  function capture(race: Race, shot: Shot, output: CanvasRenderingContext2D) {
    if (lost) return
    try {
      w = output.canvas.width
      h = output.canvas.height
      renderer.setSize(w, h, false)
      draw(race, [], false, false, shot)
      output.drawImage(canvas, 0, 0)
    } finally {
      resize()
      draw(race, [], false, false, shot)
    }
  }
  return {
    resize,
    draw,
    finish,
    capture,
    preview,
    cancelPreview,
    glance,
    needsRefresh: () => refresh,
    hasCourse: (circuit: Circuit) => course?.circuit === circuit,
  }
}
