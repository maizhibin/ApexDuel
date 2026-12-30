import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PerspectiveCamera, Vector3 } from 'three'
import { circuitFor, circuits } from '../src/game/circuit.ts'
import { idleControls, makeRace, stepRace, timeStep } from '../src/game/race.ts'
import { raceRecorder, replaySeconds, replayStep } from '../src/game/replay.ts'
import { defaults } from '../src/game/vehicles.ts'
import { angles, replayCamera } from '../src/render/replay-camera.ts'
import { testDriver } from './test-driver.ts'

const close = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-7, `${a} ≠ ${b}`)
const go = { ...idleControls(), gas: true }

test('only green-flag time becomes playable and the exact paused tick closes a short clip', () => {
  const race = makeRace(circuits[0], 1)
  const recorder = raceRecorder(race)
  race.phase = 'countdown'
  for (let i = 0; i < 360; i++) {
    stepRace(race, [go, go])
    recorder.capture()
    assert.equal(recorder.available, false)
  }
  assert.equal(race.elapsed, 0)
  for (let i = 0; i < 29; i++) {
    stepRace(race, [go, go])
    recorder.capture()
  }
  assert.ok(recorder.available)
  const clip = recorder.clip()
  assert.ok(clip)
  assert.equal(clip.start, 0)
  close(clip.duration, 29 * timeStep)
  const initial = clip.sample(-10)
  assert.equal(initial.elapsed, 0)
  assert.equal(initial.cars[1].speed, 0)
  const tail = clip.sample(clip.duration + 1)
  assert.equal(tail.elapsed, race.elapsed)
  assert.equal(tail.cars[1].spin, race.cars[1].spin)
  assert.equal(raceRecorder(makeRace(circuits[1], 1)).clip(), undefined)
})

test('reverse crossings interpolate signed distance and continuous yaw after multiple turns', () => {
  const race = makeRace(circuits[0], 1)
  const recorder = raceRecorder(race)
  race.phase = 'racing'
  const car = race.cars[0]
  car.distance = 0.1
  car.yaw = -5 * Math.PI + 0.02
  recorder.capture()
  race.elapsed = replayStep
  car.distance = -0.1
  car.yaw = -5 * Math.PI - 0.02
  recorder.capture()
  const clip = recorder.clip()
  assert.ok(clip)
  const pose = clip.sample(replayStep / 2).cars[0]
  close(pose.distance, 0)
  close(pose.yaw, -5 * Math.PI)
})

test('multiple ring wraps preserve all six cars, interpolated body pose, showers and stepped lamps', () => {
  const race = makeRace(circuits[3], 5, { ...defaults, duelOpponents: 4, weather: 'showers' })
  const recorder = raceRecorder(race)
  race.phase = 'racing'
  for (let i = 0; i <= 73 * 120 + 3; i++) {
    const t = i * timeStep
    race.elapsed = t
    race.sky.rain = t / 100
    race.sky.water = 1 - race.sky.rain
    race.sky.lights = t >= 60
    for (const car of race.cars) {
      car.distance = race.circuit.length + (t - 60) * 52 + car.id
      car.coast = t * 0.1
      car.offset = t / 25 - car.id
      car.speed = t + car.id
      car.slip = t / 25 - car.id
      car.yaw = t / 200
      car.rack = -t / 150
      car.spin = 102000 + t * 63.456
      car.rearSpin = 99000 + t * 89.123
      car.accel = 0.35 * t
      car.lateral = 0.03 * t
      car.jolt = t / 95
      car.braking = t >= 60 || car.id === 1
      car.lights = t < 60 && car.id !== 2
    }
    recorder.capture()
  }
  const clip = recorder.clip()
  assert.ok(clip)
  close(clip.duration, replaySeconds)
  close(clip.start, race.elapsed - replaySeconds)
  const t = 59.991
  const frame = clip.sample(t - clip.start)
  close(frame.sky.rain, t / 100)
  close(frame.sky.water, 1 - t / 100)
  assert.equal(frame.sky.lights, false)
  assert.equal(frame.cars.length, 6)
  for (const car of frame.cars) {
    close(car.distance, race.circuit.length + (t - 60) * 52 + car.id)
    close(car.coast, t / 10)
    close(car.offset, t / 25 - car.id)
    close(car.speed, t + car.id)
    close(car.slip, t / 25 - car.id)
    close(car.yaw, t / 200)
    close(car.rack, -t / 150)
    close(car.spin, 102000 + t * 63.456)
    close(car.rearSpin, 99000 + t * 89.123)
    close(car.accel, t * 0.35)
    close(car.lateral, t * 0.03)
    close(car.jolt, t / 95)
    assert.equal(car.braking, car.id === 1)
    assert.equal(car.lights, car.id !== 2)
    assert.equal(car.model, race.cars[car.id].model)
    assert.equal(car.pattern, race.cars[car.id].pattern)
    assert.equal(car.paint, race.cars[car.id].paint)
  }
  const after = clip.sample(60 - clip.start)
  assert.equal(after.cars[5].braking, true)
  assert.equal(after.cars[5].lights, false)
  assert.equal(after.sky.lights, true)
  // Later writes and backward seeks cannot contaminate the frozen clip.
  race.cars[0].spin = 0
  race.elapsed += 1
  recorder.capture()
  close(clip.sample(0).cars[0].spin, 102000 + clip.start * 63.456)
  close(clip.sample(clip.duration).elapsed, race.elapsed - 1)
})

test('resuming a six-car race after a review matches an uninterrupted run', () => {
  const create = () => makeRace(circuits[0], 1, { ...defaults, duelOpponents: 4, weather: 'showers' })
  const control = create()
  const race = create()
  const recorder = raceRecorder(race)
  control.phase = race.phase = 'racing'
  for (let i = 0; i < 12 * 120; i++) {
    stepRace(control, [go, go])
    stepRace(race, [go, go])
    recorder.capture()
    if (i === 8 * 120) {
      const clip = recorder.clip()
      assert.ok(clip)
      for (const t of [6.3, 3, 4.7, 0, 7.5]) clip.sample(t)
    }
  }
  const state = (run: typeof race) => JSON.stringify([run.elapsed, run.sky, run.cars])
  assert.equal(state(race), state(control))
})

test('repeated finish review leaves the actual lap, record and garage intact', () => {
  const race = makeRace(circuits[1], 1, { ...defaults, mode: 'trial' })
  const recorder = raceRecorder(race)
  race.phase = 'racing'
  recorder.capture()
  const steer = testDriver(race.circuit)
  const car = race.cars[0]
  const input = idleControls()
  for (let i = 0; i < 120 * 100 && !race.trial?.completed; i++) {
    if (i % 12 === 0) {
      const { left, right } = steer(car)
      input.left = left
      input.right = right
      input.gas = car.speed < 34
    }
    stepRace(race, [input, go])
    recorder.capture()
  }
  assert.ok(race.trial?.result)
  // The driver may keep going until the best finish is outside the live buffer.
  const first = race.trial.result.time
  for (let i = 0; i < 120 * 24; i++) {
    stepRace(race, [idleControls(), idleControls()])
    recorder.capture()
  }
  assert.ok((recorder.clip()?.start ?? 0) > first)
  race.phase = 'finished'
  const state = () =>
    JSON.stringify([race.cars, race.sky, race.trial, race.elapsed, race.rules, race.phase])
  const before = state()
  for (let n = 0; n < 2; n++) {
    const clip = recorder.clip()
    assert.ok(clip)
    for (const t of [20, 1, 0, 10, 20]) {
      const frame = clip.sample(t)
      assert.equal(frame.trial, undefined)
      assert.equal(frame.brains.length, 0)
      assert.notEqual(frame.cars[0], race.cars[0])
      assert.notEqual(frame.rules.setup[0], race.rules.setup[0])
      assert.equal(frame.cars[0].finish, t === 20 ? race.trial.result.time : null)
    }
    assert.equal(state(), before)
  }
})

test('every camera frames its selected car on slopes, reverse layouts and portrait screens', () => {
  const cam = new PerspectiveCamera(50, 1, 0.11, 515)
  for (const circuit of [circuits[0], circuitFor(7, true), circuits[10]]) {
    const race = makeRace(circuit, 1, { ...defaults, duelOpponents: 4 })
    const car = race.cars[5]
    for (const aspect of [16 / 9, 0.46]) {
      for (const angle of angles) {
        for (let step = -1; step <= 180; step++) {
          car.distance = step * (circuit.length / 180)
          car.offset = 10.1 * Math.sin(step)
          const p = circuit.at(car.distance, car.offset)
          replayCamera(cam, race, { driver: 5, angle }, aspect)
          cam.updateMatrixWorld()
          // A car close to the armco can pass almost directly underneath
          // a roadside camera. Check its full body, not just the centre.
          for (const x of [-1, 1]) {
            for (const z of [-2.3, 2.3]) {
              for (const y of [0, 1.25]) {
                const point = new Vector3(
                  p.x + p.tx * z - p.tz * x,
                  p.height + p.grade * z + y,
                  p.z + p.tz * z + p.tx * x,
                ).project(cam)
                assert.ok(
                  Math.abs(point.x) < 1 && Math.abs(point.y) < 1 && Math.abs(point.z) < 1,
                  `${circuit.name} ${angle} ${step}: ${point.toArray()}`,
                )
              }
            }
          }
        }
      }
    }
  }
})
