import assert from 'node:assert/strict'
import { test } from 'node:test'
import { circuitFor, circuits } from '../src/game/circuit.ts'
import { followsRoute } from '../src/game/city-drive.ts'
import { wallLimit } from '../src/game/dynamics.ts'
import { gear, idleControls, makeRace, stepRace, timeStep } from '../src/game/race.ts'
import { defaults, garage } from '../src/game/vehicles.ts'

const idle = idleControls()
const degree = Math.PI / 180

test('neutral steering preserves the world heading, including a reversed car and a turning road', () => {
  const course = circuits[0]
  for (const distance of [0, 240]) {
    for (const yaw of [-0.12, 0, 0.12, Math.PI + 0.12, Math.PI * 2 - 0.12]) {
      for (const input of [
        idle,
        { ...idle, pad: true, axis: 0, pedal: 0.6 },
        { ...idle, brake: true },
      ]) {
        const race = makeRace(course, 1, { ...defaults, mode: 'trial' })
        race.phase = 'racing'
        const [car] = race.cars
        Object.assign(car, { speed: 30, distance, yaw, offset: 0 })
        const heading = () => {
          const p = course.at(car.distance)
          return Math.atan2(p.tx, -p.tz) + car.yaw
        }
        const initial = heading()
        for (let i = 0; i < 0.6 / timeStep; i++) {
          stepRace(race, [input, idle])
          assert.equal(car.rack, 0)
          assert.equal(car.guidedRack, 0)
          assert.ok(Math.abs(heading() - initial) < 1e-8)
        }
        if (distance) assert.ok(Math.abs(car.yaw - yaw) > 5 * degree)
        else assert.ok(Math.abs(car.yaw - yaw) < 1e-8)
      }
    }
  }
})

test('releasing a key or stick unwinds the front wheels without applying opposite lock', () => {
  for (const pad of [false, true])
    for (const side of [-1, 1]) {
      const race = makeRace(circuits[0], 1, { ...defaults, mode: 'trial' })
      race.phase = 'racing'
      const [car] = race.cars
      car.offset = 0
      car.speed = 32
      const input = pad
        ? { ...idle, pad, axis: 0.6 * side }
        : { ...idle, left: side < 0, right: side > 0 }
      for (let i = 0; i < 0.15 / timeStep; i++) stepRace(race, [input, idle])
      const released = car.yaw * side
      assert.ok(released > degree && car.rack * side > degree)
      for (let i = 0; i < 0.85 / timeStep; i++) {
        const last = car.rack * side
        stepRace(race, [{ ...idle, pad }, idle])
        assert.ok(car.rack * side >= 0 && car.rack * side <= last)
        assert.equal(car.guidedRack, car.rack)
        assert.equal(car.jolt, 0)
      }
      assert.ok(Math.abs(car.rack) < 1e-6 && Math.abs(car.yawRate) < 0.01)
      assert.ok(car.yaw * side > released && car.offset * side > 1)
    }
})

test('every car can turn around to either side in forward gear on either layout', () => {
  for (const course of circuits.flatMap((c) => [c, circuitFor(c.index, true)]))
    for (const model of garage)
      for (const side of [-1, 1]) {
        const race = makeRace(course, 1, { ...defaults, mode: 'trial', vehicles: [model, model] })
        const [car] = race.cars
        race.phase = 'racing'
        car.offset = -side * 4.8
        const label = `${course.name} ${course.reversed} ${model} ${side}`
        const turn = side < 0 ? { ...idle, axis: -1, pad: true } : { ...idle, right: true }
        let start = 0
        let distance = 0
        for (let i = 0; i < 7 / timeStep; i++) {
          const yaw = car.yaw
          if (!start && side * yaw >= 170 * degree) {
            start = i
            distance = car.distance
          }
          stepRace(race, [{ ...(start ? idle : turn), gas: car.speed < 4.2, pad: side < 0 }, idle])
          assert.ok(Math.abs(car.yaw - yaw) < 0.02 && car.jolt < 0.05, label)
          if (start && i - start >= 2 / timeStep) break
        }
        assert.ok(start && Math.cos(car.yaw) < -0.98, label)
        assert.ok(distance - car.distance > 8, label)
        assert.equal(gear(car.speed, car.spec), '1')
        assert.equal(followsRoute(course, car), false)
        assert.equal(race.trial?.completed, 0)
      }
})

test('a small parking turn holds its new heading after release, full lock can make two circles', () => {
  for (const sign of [-1, 1]) {
    const race = makeRace(circuits[0], 1, { ...defaults, mode: 'trial' })
    race.phase = 'racing'
    const [car] = race.cars
    car.speed = 4
    car.offset = -5.75 * sign
    const steer = (seconds: number, axis: number) => {
      for (let i = 0; i < seconds / timeStep; i++) {
        const previous = car.yaw
        stepRace(race, [{ ...idle, gas: car.speed < 4, axis, pad: true }, idle])
        assert.ok(Math.abs(car.yaw - previous) < 0.02)
        assert.equal(car.jolt, 0)
      }
    }
    steer(0.5, 0.6 * sign)
    steer(0.6, 0)
    const heading = car.yaw
    assert.ok(sign * heading > 10 * degree && sign * heading < 30 * degree)
    steer(1.5, 0)
    assert.ok(Math.abs(car.yaw - heading) < 0.01)
    steer(15, sign)
    assert.ok(sign * car.yaw > 4 * Math.PI)
  }
})

test('a reverse crossing cannot earn a lap or duplicate a sector when returning', () => {
  const course = circuits[0]
  const race = makeRace(course, 3, { ...defaults, mode: 'trial' })
  race.phase = 'racing'
  const [car] = race.cars
  const trial = race.trial
  assert.ok(trial)
  car.distance = -2
  car.speed = 12
  const cross = (angle: number) => {
    car.yaw = angle
    for (let i = 0; i < 0.4 / timeStep; i++) stepRace(race, [idle, idle])
    assert.ok(car.speed > 0)
    assert.equal(trial.completed, 0)
    assert.deepEqual(car.lapTimes, [])
    assert.equal(car.finish, null)
    assert.deepEqual(trial.splits, [])
  }
  cross(0)
  assert.ok(car.distance > 0)
  cross(Math.PI)
  assert.ok(car.distance < 0)
  cross(2 * Math.PI)
  assert.ok(car.distance > 0)
  car.distance = -course.length - 1
  cross(2 * Math.PI)
  assert.ok(car.distance > -course.length)
})

test('a wall impact respects the rotated footprint and cannot snap the nose along the road', () => {
  for (const angle of [0.6, Math.PI / 2, 2.6, (5 * Math.PI) / 2]) {
    for (const side of [-1, 1]) {
      const race = makeRace(circuits[0], 1, { ...defaults, mode: 'trial' })
      race.phase = 'racing'
      const [car] = race.cars
      car.yaw = angle * side
      const limit = wallLimit(car)
      car.yaw = (Math.PI - angle) * side
      assert.ok(Math.abs(wallLimit(car) - limit) < 1e-8)
      car.offset = side * (limit - 0.01)
      car.speed = 27
      const before = car.yaw
      stepRace(race, [idle, idle])
      assert.ok(car.jolt > 0.5 && Math.abs(car.yaw - before) < 0.02)
      assert.ok(Math.abs(car.offset) <= wallLimit(car) + 1e-7)
      if (Math.abs(Math.cos(angle)) < 0.01) assert.ok(car.speed <= 0)
    }
  }
})

test('slipstream needs two cars facing the same way, including across the starting line', () => {
  for (const sign of [1, -1]) {
    for (const sameDirection of [true, false]) {
      const r = makeRace(circuits[0], 3)
      r.phase = 'racing'
      const [a, b] = r.cars
      a.speed = b.speed = 50
      a.offset = b.offset = 0
      a.distance = -7 * sign
      b.distance = 7 * sign
      a.yaw = sign > 0 ? 2 * Math.PI : -Math.PI
      b.yaw = a.yaw + (sameDirection ? 0 : Math.PI)
      stepRace(r, [idle, idle])
      assert.equal(a.draft > 0, sameDirection)
      assert.equal(b.draft, 0)
    }
  }
})
