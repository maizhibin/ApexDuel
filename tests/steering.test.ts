import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Group, Vector3 } from 'three'
import { circuitFor, circuits } from '../src/game/circuit.ts'
import { returnToRing } from '../src/game/city-drive.ts'
import { axleHeight, concreteJoint } from '../src/game/cross-section.ts'
import { drive, wheelAngle } from '../src/game/dynamics.ts'
import { idleControls, makeRace, stepRace, timeStep } from '../src/game/race.ts'
import { raceRecorder } from '../src/game/replay.ts'
import { defaults, garage, type Model, vehicles } from '../src/game/vehicles.ts'
import { makeTyre } from '../src/render/parts.ts'
import {
  halfTrack,
  rollWheels,
  steerWheel,
  suspension,
  tyreRadius,
  tyreWidth,
} from '../src/render/wheels.ts'

const track = circuits[0]
const degree = Math.PI / 180
const idle = idleControls()
const close = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-7, `${a} ≠ ${b}`)

function driver(model: Model, speed: number, lock = 32) {
  const car = makeRace(track, 1, {
    ...defaults,
    vehicles: [model, model],
    setup: [{ ...defaults.setup[0], lock }, defaults.setup[1]],
  }).cars[0]
  car.offset = 0
  car.speed = speed
  return car
}

test('a parked car can turn to the selected lock without creeping or twisting in place', () => {
  for (const model of garage) {
    for (const lock of [20, 32, 40]) {
      const car = driver(model, 0, lock)
      const { distance } = car
      for (const axis of [1, -0.5, 0]) {
        for (let i = 0; i < 210; i++) drive(track, car, { ...idle, axis }, timeStep)
        close(car.rack, lock * degree * axis)
        close(car.distance, distance)
        for (const n of [car.offset, car.yaw, car.slip, car.yawRate, car.spin, car.frontScrub])
          close(n, 0)
      }
    }
  }
})

test('drivers steer independently before the lights without a steering impulse on release', () => {
  const race = makeRace(track, 1)
  const straight = makeRace(track, 1)
  race.phase = straight.phase = 'countdown'
  for (let i = 0; i < 360; i++) {
    stepRace(race, [
      { ...idle, right: true },
      { ...idle, pad: true, axis: -0.5 },
    ])
    stepRace(straight, [idle, idle])
  }
  assert.equal(race.phase, 'racing')
  close(race.cars[0].rack, 32 * degree)
  close(race.cars[1].rack, -16 * degree)
  for (const car of race.cars) {
    for (const n of [car.steer, car.guidedRack, car.speed, car.spin, car.yaw]) close(n, 0)
  }
  const go = { ...idle, gas: true }
  for (let i = 0; i < 60; i++) {
    stepRace(race, [go, go])
    stepRace(straight, [go, go])
  }
  for (const car of race.cars) {
    const other = straight.cars[car.id]
    close(car.distance, other.distance)
    close(car.offset, other.offset)
    close(car.yaw, other.yaw)
    assert.ok(Math.abs(car.rack) < 0.005)
  }
})

test('low-speed steering stays visible, reverses promptly and tapers at racing speed', () => {
  for (const model of garage) {
    for (const turn of [
      { ...idle, right: true },
      { ...idle, pad: true, axis: -1 },
    ]) {
      const sign = turn.right ? 1 : -1
      const slow = driver(model, 10)
      const fast = driver(model, 60)
      // Start wide so the rack is measured before any barrier impact.
      fast.offset = -5 * sign
      for (let i = 0; i < 120; i++) {
        drive(track, slow, turn, timeStep)
        drive(track, fast, turn, timeStep)
        assert.ok(Math.abs(fast.rack) < 4 * degree && fast.jolt < 0.2, model)
      }
      // Sustained input can now reach the configured lock during a U-turn.
      assert.ok(slow.rack * sign > 12 * degree && slow.rack * sign <= slow.kit.lock, model)
      assert.ok(fast.rack * sign > 0 && slow.yaw * sign > 0)
      for (let i = 0; i < 24; i++) drive(track, slow, { ...idle, axis: -sign }, timeStep)
      assert.ok(slow.rack * sign < 0)
    }
  }
})

test('both steered hubs share a turn centre and wheel spin stays on the tilted axle', () => {
  const wheel = new Group()
  for (const model of garage) {
    const spec = vehicles[model]
    const width = halfTrack(model === 'formula' ? undefined : spec, true)
    const length = spec.front + spec.rear
    for (const rack of [-40, -12, 12, 40].map((v) => v * degree)) {
      for (const side of [-1, 1]) {
        const x = side * width
        wheel.position.x = x
        steerWheel(wheel, spec, rack)
        const forward = new Vector3(0, 0, -1).applyQuaternion(wheel.quaternion)
        const actual = Math.atan2(forward.x, -forward.z)
        close(actual, wheelAngle(rack, spec, x))
        close(x + length / Math.tan(actual), length / Math.tan(rack))
        const axle = new Vector3(1, 0, 0).applyQuaternion(wheel.quaternion)
        assert.ok(axle.y * rack < 0 && Math.abs(axle.y) < Math.sin(4 * degree))
        steerWheel(wheel, spec, rack, 1234.56)
        close(axle.distanceTo(new Vector3(1, 0, 0).applyQuaternion(wheel.quaternion)), 0)
      }
    }
  }
})

test('the swept tread clears the fender or front wing, with under 7 mm of contact compression', () => {
  const wheel = new Group()
  const v = new Vector3()
  for (const model of garage) {
    const spec = vehicles[model]
    const body = model === 'formula' ? undefined : spec
    const radius = tyreRadius(body, true)
    const tyre = makeTyre(radius, tyreWidth(body, true))
    const vertices = tyre.getAttribute('position')
    wheel.position.x = halfTrack(body, true)
    for (let a = -40; a <= 40; a += 2) {
      steerWheel(wheel, spec, a * degree)
      for (let i = 0; i < vertices.count; i++) {
        v.fromBufferAttribute(vertices, i).applyQuaternion(wheel.quaternion)
        assert.ok(v.y + radius > -0.007)
        assert.ok(body ? Math.hypot(v.y, v.z) < 0.374 : v.z > -0.4)
      }
    }
    tyre.dispose()
  }
})

test('free driving holds still, turns the same wheels in reverse and resets on rescue', () => {
  const city = circuits.find((c) => c.series === 'city')
  assert.ok(city)
  const race = makeRace(city, 1, { ...defaults, mode: 'solo', city: { tour: true, traffic: 'off' } })
  const car = race.cars[0]
  assert.ok(car.street)
  const { x, z, heading } = car.street
  const half = { ...idle, axis: -0.5, pad: true }
  for (let i = 0; i < 180; i++) drive(city, car, half, timeStep)
  close(car.rack, -16 * degree)
  close(car.guidedRack, car.rack)
  const right = { ...idle, right: true }
  for (let i = 0; i < 180; i++) drive(city, car, right, timeStep)
  close(car.street.heading, heading)
  close(car.street.x, x)
  close(car.street.z, z)
  close(car.street.travel, 0)
  for (let i = 0; i < 60; i++) drive(city, car, { ...right, brake: true }, timeStep)
  assert.ok(car.rack > 30 * degree && car.speed < 0 && car.street.heading < heading)
  close(car.guidedRack, car.rack)
  assert.ok(returnToRing(race, car))
  close(car.rack, 0)
  close(car.guidedRack, 0)
})

test('the rolled axle touches both sides of the Karussell lip and either pavement edge', () => {
  const ring = circuits.find((c) => c.series === 'ring')
  assert.ok(ring)
  for (const reversed of [false, true]) {
    const circuit = circuitFor(ring.index, reversed)
    const i = circuit.samples.findIndex((p) => Math.abs(p.apron ?? 0) > 0.1)
    assert.ok(i >= 0)
    const s = i * circuit.step
    const centre = circuit.at(s)
    assert.ok(centre.apron && centre.halfWidth)
    const joint = -Math.sign(centre.apron) * concreteJoint
    assert.ok(axleHeight(centre, joint) < circuit.at(s, joint).height - 0.04)
    for (const seam of [joint, -centre.halfWidth, centre.halfWidth]) {
      for (const offset of [seam - 1, seam - 0.3, seam, seam + 0.3, seam + 1]) {
        const height = axleHeight(centre, offset)
        const bank = circuit.at(s, offset).bank ?? 0
        for (const x of [-0.82, 0.82]) close(height + x * bank, circuit.at(s, offset + x).height)
        const ride = suspension(circuit, s, offset, false)
        assert.ok(ride && ride.travel >= 0 && ride.travel < 0.09)
        close(ride.height - ride.travel, height)
        if (Math.abs(seam - offset) < 0.82)
          assert.ok(ride.height + (seam - offset) * bank >= circuit.at(s, seam).height - 1e-7)
      }
    }
  }
})

test('vertical travel changes neither rolling radius nor steering, and resets on flat ground', () => {
  assert.equal(suspension(track, 0, 1, true), undefined)
  for (const model of ['m4', 'orion', 'formula'] as const) {
    const car = driver(model, 0)
    const body = model === 'formula' ? undefined : car.spec
    const wheels = [-1, 1].flatMap((side) =>
      [true, false].map((front) => {
        const wheel = new Group()
        wheel.position.x = side * halfTrack(body, front)
        return wheel
      }),
    )
    for (const travel of [0.04, 0]) {
      rollWheels(wheels, car, 0.3, 14, 17, travel)
      for (const [i, wheel] of wheels.entries()) {
        const front = i % 2 === 0
        const radius = tyreRadius(body, front)
        close(wheel.position.y, radius - travel)
        close(wheel.rotation.x, -(front ? 14 : 17) / radius)
        close(wheel.rotation.y, front ? -wheelAngle(0.3, car.spec, wheel.position.x) : 0)
      }
    }
  }
})

test('seeking a replay restores the rendered rack independently for both cars', () => {
  const race = makeRace(track, 1, { ...defaults, vehicles: ['formula', 'orion'] })
  const recorder = raceRecorder(race)
  race.phase = 'racing'
  for (const car of race.cars) car.speed = 10
  recorder.capture()
  const turn = [
    { ...idle, right: true },
    { ...idle, left: true },
  ] as const
  for (let i = 0; i < 120; i++) {
    stepRace(race, turn)
    recorder.capture()
  }
  const racks = race.cars.map((c) => c.rack)
  assert.ok(racks[0] > 12 * degree && racks[1] < -12 * degree)
  for (let i = 0; i < 60; i++) {
    stepRace(race, [idle, idle])
    recorder.capture()
  }
  const clip = recorder.clip()
  assert.ok(clip)
  for (const car of clip.sample(1).cars) close(car.rack, racks[car.id])
  for (const car of clip.sample(0).cars) close(car.rack, 0)
})

test('a time trial ghost starts with the wheels turned as they were when the lights went out', () => {
  const race = makeRace(track, 1, { ...defaults, mode: 'trial' })
  race.phase = 'countdown'
  const left = { ...idle, left: true }
  for (let i = 0; i < 360; i++) stepRace(race, [left, idle])
  assert.ok(race.trial)
  close(race.trial.recording[0].rack, -race.cars[0].kit.lock)
  close(race.trial.recording[0].rack, race.cars[0].rack)
})
