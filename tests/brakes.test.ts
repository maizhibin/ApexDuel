import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as THREE from 'three'
import { stepBrakeHeat } from '../src/game/brake-heat.ts'
import { asphaltEdge, circuitFor, circuits } from '../src/game/circuit.ts'
import { wheelAngle } from '../src/game/dynamics.ts'
import { idleControls, makeRace, type Race, stepRace, timeStep } from '../src/game/race.ts'
import { raceRecorder, replayStep } from '../src/game/replay.ts'
import { conditions, type Weather } from '../src/game/setup.ts'
import { defaults, type Model } from '../src/game/vehicles.ts'
import { carEffects } from '../src/render/effects.ts'
import { placeCar } from '../src/render/ride.ts'
import { brakeDiscs, halfTrack, tyreRadius, tyreWidth, updateDiscs } from '../src/render/wheels.ts'
import { rig } from './wheel-rig.ts'

function scenario(model: Model = 'm4', weather: Weather = 'clear', abs = true, index = 8) {
  const race = makeRace(circuits[index], 1, {
    ...defaults,
    mode: 'trial',
    weather,
    vehicles: [model, 'm4'],
    setup: [{ ...defaults.setup[0], abs }, defaults.setup[1]],
  })
  race.phase = 'racing'
  const car = race.cars[0]
  car.distance = 0
  car.offset = 0
  car.speed = 40
  return { race, car }
}

function batch() {
  const scene = new THREE.Scene()
  const update = carEffects(scene, new THREE.Texture())
  function draw(race: Race, animate: boolean, replay = false) {
    const models = race.cars.map((car) => {
      const model = rig(car.model)
      placeCar(race.circuit, race.circuit.at(car.distance, car.offset), model, car)
      return model
    })
    update(race, models, animate, replay)
    return models
  }
  const layer = scene.children[0]
  assert.equal(layer.children.length, 2)
  const [marks, cloud] = layer.children
  assert.ok(marks instanceof THREE.Mesh && cloud instanceof THREE.Points)
  const density = cloud.geometry.getAttribute('color')
  return { draw, layer, marks, cloud, density, count: () => marks.geometry.drawRange.count / 6 }
}

test('light and ABS-controlled straight braking light the lamps but create no dry marks or smoke', () => {
  for (const pedal of [-0.08, -0.5, -1]) {
    const { race, car } = scenario()
    const fx = batch()
    const input = [{ ...idleControls(), pedal, pad: true }, idleControls()] as const
    for (let i = 0; i < 30; i++) {
      stepRace(race, input)
      if (i % 2) fx.draw(race, true)
    }
    assert.ok(car.braking && car.frontHeat > 0 && car.frontHeat < 60)
    assert.equal(car.skid, 0)
    assert.equal(fx.count(), 0)
    assert.equal(fx.cloud.visible, false)
  }
  const { race, car } = scenario('m4', 'clear', false)
  const fx = batch()
  for (let i = 0; i < 30; i++) {
    stepRace(race, [{ ...idleControls(), pedal: -1, pad: true }, idleControls()])
    if (i % 2) fx.draw(race, true)
  }
  assert.ok(car.frontLock > 0.75 && car.rearLock < 0.16)
  assert.ok(fx.count() > 0 && fx.cloud.visible)
  assert.ok(car.frontHeat < car.rearHeat)
})

test('individual tyre patches match the front and rear widths, axle centres and hillside', () => {
  for (const front of [true, false]) {
    const { car, race } = scenario('formula', 'clear', true, 10)
    const fx = batch()
    car.distance = 500
    if (front) car.frontLock = 1
    else car.wheelspin = 1
    for (let i = 0; i < 2; i++) {
      race.elapsed += 0.05
      fx.draw(race, true)
      car.distance += 1
    }
    assert.equal(fx.count(), 2)
    const points = fx.marks.geometry.getAttribute('position')
    const l = new THREE.Vector3().fromBufferAttribute(points, 0)
    const r = new THREE.Vector3().fromBufferAttribute(points, 1)
    assert.ok(Math.abs(l.distanceTo(r) - 0.92 * (front ? 0.353 : 0.46)) < 0.001)
    const centre = l.lerp(r, 0.5)
    const p = race.circuit.at(500, front ? -0.863 : -0.833)
    // The wheelbase is measured up the hill, not on a horizontal map.
    const d = (front ? 1.55 : -1.64) / Math.hypot(1, p.grade)
    assert.ok(Math.abs(centre.x - p.x - d * p.tx) < 0.001)
    assert.ok(Math.abs(centre.z - p.z - d * p.tz) < 0.001)
    assert.ok(Math.abs(centre.y - race.circuit.heightAt(500 + d) - 0.023) < 0.002)
  }
})

test('steered tyre marks follow the banked concrete and speedway in either direction', () => {
  const ring = circuits.find((c) => c.series === 'ring')
  assert.ok(ring)
  for (const circuit of [ring, circuitFor(ring.index, true), circuits[1], circuitFor(1, true)]) {
    const slope = circuit.banking ? 'bank' : 'apron'
    const peak = circuit.samples.reduce(
      (best, p, i, samples) =>
        Math.abs(p[slope] ?? 0) > Math.abs(samples[best][slope] ?? 0) ? i : best,
      0,
    )
    const distance = peak * circuit.step
    const p = circuit.at(distance)
    const bank = p[slope]
    assert.ok(bank && (circuit.banking || p.halfWidth))
    const side = -Math.sign(bank)
    const race = makeRace(circuit, 1, { ...defaults, mode: 'trial' })
    race.phase = 'racing'
    const car = race.cars[0]
    car.speed = 26
    car.distance = distance
    car.offset = side * 2.2
    car.roadEdge = p.halfWidth ?? asphaltEdge
    car.frontLock = 1
    car.rack = side * 0.16
    const fx = batch()
    for (let i = 0; i < 2; i++) {
      race.elapsed += 0.04
      fx.draw(race, true)
      car.distance += 1
    }
    assert.equal(fx.count(), 2)
    const points = fx.marks.geometry.getAttribute('position')
    const chassis = circuit.at(distance, car.offset)
    const pitch = Math.atan(chassis.grade)
    const tilt = Math.atan(chassis.bank ?? 0)
    const orientation = new THREE.Quaternion().setFromEuler(
      new THREE.Euler(pitch, -Math.atan2(p.tx, -p.tz), tilt, 'YXZ'),
    )
    for (const i of [0, 1]) {
      const hub = (i * 2 - 1) * halfTrack(car.spec, true)
      const lane = car.offset + hub * Math.cos(tilt)
      const run = car.spec.front * Math.cos(pitch) - hub * Math.sin(tilt) * Math.sin(pitch)
      const s = distance + run / (1 - p.bend * lane)
      const a = new THREE.Vector3().fromBufferAttribute(points, 4 * i)
      const b = new THREE.Vector3().fromBufferAttribute(points, 4 * i + 1)
      const centre = a.clone().lerp(b, 0.5)
      const q = circuit.at(s)
      const offset = circuit.banking ? (centre.z - q.z) * q.tx - (centre.x - q.x) * q.tz : lane
      const road = circuit.at(s, offset)
      assert.ok(Math.abs((a.y + b.y) * 0.5 - road.height - 0.023) < 0.001)
      // The local apron changes the two edge heights independently, but
      // the horizontal footprint must retain the steered axle projection.
      const angle = wheelAngle(car.rack, car.spec, hub)
      const axis = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle))
        .applyQuaternion(orientation)
        .multiplyScalar(0.92 * tyreWidth(car.spec, true))
      assert.ok(Math.abs(a.x - b.x - axis.x) < 0.001)
      assert.ok(Math.abs(a.z - b.z - axis.z) < 0.001)
      const dx = (a.x - b.x) / 2
      const dz = (a.z - b.z) / 2
      const ds = (dx * road.tx + dz * road.tz) / (1 - road.bend * offset)
      const dw = dz * road.tx - dx * road.tz
      assert.ok(Math.abs(a.y - circuit.at(s + ds, offset + dw).height - 0.023) < 0.012)
      assert.ok(Math.abs(b.y - circuit.at(s - ds, offset - dw).height - 0.023) < 0.012)
    }
  }
})

test('a sliding car leaves its four tracks under the posed hubs through the speedway transitions', () => {
  for (const model of ['m4', 'formula'] as const) {
    for (const distance of [180, 242, 304]) {
      const { car, race } = scenario(model, 'snow', true, 1)
      Object.assign(car, { distance, offset: 4.3, yaw: -0.98, rack: 0.17 })
      const fx = batch()
      race.elapsed = 1
      const [first] = fx.draw(race, true)
      first.group.updateMatrixWorld()
      race.elapsed += 0.04
      car.distance++
      fx.draw(race, true)
      assert.equal(fx.count(), 4)
      const points = fx.marks.geometry.getAttribute('position')
      for (const [i, index] of [0, 2, 1, 3].entries()) {
        const hub = first.wheels[index]
        const contact = hub.position.clone()
        contact.y -= tyreRadius(first.body, i < 2)
        contact.applyMatrix4(first.group.matrixWorld)
        contact.y += 0.023
        const a = new THREE.Vector3().fromBufferAttribute(points, i * 4)
        const b = new THREE.Vector3().fromBufferAttribute(points, i * 4 + 1)
        assert.ok(a.lerp(b, 0.5).distanceTo(contact) < 0.001, `${model} at ${distance}, tyre ${i}`)
      }
    }
  }
})

test('a single pair of buffers covers scrub, slow rolling, packed snow, grass and standing water', () => {
  const fx = batch()
  function draw(slip: number, speed: number, weather: Weather = 'clear', offset = 0, track = 0) {
    const { car, race } = scenario('m4', weather, true, track)
    car.speed = speed
    car.distance = 175
    car.offset = offset
    car.rearScrub = slip
    if (weather === 'showers') Object.assign(race.sky, { water: 1, rain: 0 })
    for (let i = 0; i < 2; i++) {
      car.distance += 1
      race.elapsed += 0.05
      fx.draw(race, true)
    }
  }
  draw(0.29, 3)
  assert.equal(fx.count(), 0)
  assert.ok(!fx.cloud.visible)
  draw(0.29, 32)
  assert.equal(fx.count(), 2)
  assert.ok(fx.cloud.visible)
  draw(0, 32, 'snow')
  assert.equal(fx.count(), 4)
  assert.ok(fx.density.getZ(0) > fx.density.getX(0))
  draw(0.29, 32, 'showers')
  assert.equal(fx.count(), 0)
  assert.ok(fx.density.getZ(0) > fx.density.getX(0))
  draw(0, 32, 'clear', 9.3)
  assert.equal(fx.count(), 0)
  assert.ok(fx.density.getX(0) > fx.density.getZ(0))
  // In the fjord only the verge is snowy on a clear day.
  draw(0, 32, 'clear', 9.3, 11)
  assert.equal(fx.count(), 0)
  assert.ok(fx.cloud.visible && fx.density.getZ(0) > fx.density.getX(0))
  draw(0, 32, 'clear', 0, 11)
  assert.equal(fx.count(), 0)
  assert.ok(!fx.cloud.visible)
  assert.equal(fx.layer.children.length, 2)
})

test('the live mark ring wraps once, skips replay seeks and resets for a new grid', () => {
  const { car, race } = scenario('m4', 'snow')
  const fx = batch()
  for (let i = 0; i < 270; i++) {
    race.elapsed += 0.05
    car.distance += 1
    fx.draw(race, false)
  }
  assert.equal(fx.count(), 1024)
  assert.ok(!fx.cloud.visible)
  const version = fx.marks.geometry.getAttribute('position').version
  fx.draw(scenario().race, true, true)
  assert.equal(fx.layer.visible, false)
  fx.draw(race, false)
  assert.equal(fx.layer.visible, true)
  assert.equal(fx.marks.geometry.getAttribute('position').version, version)
  fx.draw(scenario().race, true)
  assert.equal(fx.count(), 0)
})

test('brake work accumulates independently, cools with speed and survives replay seeking', () => {
  const { race, car } = scenario()
  const rec = raceRecorder(race)
  car.speed = 74
  rec.capture()
  const input = { ...idleControls(), brake: true }
  while (car.speed > 18 && race.elapsed < 8) {
    stepRace(race, [input, idleControls()])
    rec.capture()
  }
  const peak = car.frontHeat
  assert.ok(peak > 500 && peak < 800 && car.rearHeat > 0 && car.rearHeat < peak)
  for (let i = 0; i < 120; i++) {
    stepRace(race, [idleControls(), idleControls()])
    rec.capture()
  }
  assert.ok(car.frontHeat < peak && car.frontHeat > peak * 0.8)
  const clip = rec.clip()
  assert.ok(clip)
  const end = clip.sample(clip.duration).cars[0]
  assert.equal(end.frontHeat, car.frontHeat)
  assert.equal(end.rearHeat, car.rearHeat)
  const next = { ...clip.sample(replayStep).cars[0] }
  const middle = clip.sample(replayStep / 2).cars[0]
  assert.ok(Math.abs(middle.frontHeat - next.frontHeat / 2) < 1e-8)
  assert.ok(Math.abs(middle.rearHeat - next.rearHeat / 2) < 1e-8)
  assert.equal(clip.sample(0).cars[0].frontHeat, 0)
  assert.equal(clip.sample(clip.duration).cars[0].frontHeat, car.frontHeat)
  const parked = { ...car, speed: 0 }
  const fast = { ...car, speed: 65 }
  for (let i = 0; i < 600; i++) {
    stepBrakeHeat(parked, 0, 0, timeStep)
    stepBrakeHeat(fast, 0, 0, timeStep)
  }
  assert.ok(fast.frontHeat < parked.frontHeat && parked.frontHeat < car.frontHeat)
  const locked = { ...car, frontLock: 1, frontHeat: 0, rearHeat: 0 }
  stepBrakeHeat(locked, -7, -7, timeStep)
  assert.equal(locked.frontHeat, 0)
  assert.ok(locked.rearHeat > 0)
  car.speed = 60
  for (let i = 0; i < 180; i++) stepRace(race, [input, idleControls()])
  assert.ok(car.frontHeat > peak)
})

test('only the friction bands glow, with separate linear intensities for each axle and stronger night contrast', () => {
  const metal = new THREE.MeshStandardMaterial({ color: '#929299' })
  const discs = brakeDiscs(metal)
  const night = conditions('clear', 'night', 0)
  const heat = { frontHeat: 260, rearHeat: 170 }
  updateDiscs(discs, heat, night)
  assert.equal(discs.front.emissive.r, 0)
  heat.frontHeat = 600
  updateDiscs(discs, heat, conditions('clear', 'day', 0))
  const day = discs.front.emissive.r
  assert.ok(day > 0)
  updateDiscs(discs, heat, night)
  assert.ok(discs.front.emissive.r > day && discs.front.emissive.r > discs.front.emissive.g)
  assert.equal(discs.rear.emissive.r, 0)
  assert.equal(metal.emissive.r, 0)
  assert.equal(metal.emissiveMap, null)
  assert.ok(discs.front.emissiveMap && discs.front.emissiveMap === discs.rear.emissiveMap)
})
