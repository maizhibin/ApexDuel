import assert from 'node:assert/strict'
import { test } from 'node:test'
import { circuitFor, circuits } from '../src/game/circuit.ts'
import { drive } from '../src/game/dynamics.ts'
import { idleControls, makeRace, stepRace, timeStep } from '../src/game/race.ts'
import type { Weather } from '../src/game/setup.ts'
import { defaults } from '../src/game/vehicles.ts'

const idle = idleControls()
const arcade = { ...idle, headingAssist: true }
const degree = Math.PI / 180

function straight(speed = 24, yaw = 0, weather: Weather = 'clear', reversed = false) {
  const race = makeRace(circuitFor(0, reversed), 1, { ...defaults, mode: 'trial', weather })
  race.phase = 'racing'
  Object.assign(race.cars[0], { speed, yaw, distance: 0, offset: 0 })
  return race
}

test('arcade leaves active steering alone and lines up in the new lane after release', () => {
  for (const sign of [-1, 1]) {
    for (const input of [
      { ...idle, left: sign < 0, right: sign > 0 },
      { ...idle, axis: sign * 0.75 },
      { ...idle, axis: sign * 0.6, pad: true },
    ]) {
      const free = straight()
      const assisted = straight()
      const [a] = free.cars
      const [b] = assisted.cars
      for (let i = 0; i < 18; i++) {
        stepRace(free, [input, idle])
        stepRace(assisted, [{ ...input, headingAssist: true }, idle])
        assert.equal(a.rack, b.rack)
        assert.equal(a.yaw, b.yaw)
        assert.equal(a.offset, b.offset)
      }
      assert.ok(sign * b.yaw > degree)
      for (let i = 0; i < 180; i++) {
        stepRace(free, [idle, idle])
        stepRace(assisted, [arcade, idle])
      }
      assert.ok(sign * a.yaw > 3 * degree && Math.abs(b.yaw) < 0.3 * degree)
      assert.ok(sign * b.offset > 0.15 && Math.abs(b.offset) < Math.abs(a.offset) / 2)
      assert.ok(b.assistTime > 0)
      for (let i = 0; i < 60; i++) stepRace(assisted, [arcade, idle])
      assert.equal(b.assistTime, 0)
    }
  }
})

test('assistance respects both track directions, tyre grip, and a driver facing backward', () => {
  for (const reverse of [false, true])
    for (const weather of ['clear', 'rain', 'snow'] as const)
      for (const target of [0, Math.PI, -2 * Math.PI]) {
        const race = straight(55, target + 8 * degree, weather, reverse)
        const [car] = race.cars
        car.assistTime = 1.8
        for (let i = 0; i < 120; i++) {
          const yaw = car.yaw
          stepRace(race, [arcade, idle])
          assert.ok(Math.abs(car.yaw - yaw) < 0.5 * degree)
          assert.ok(car.yaw - target > -0.6 * degree)
        }
        assert.ok(Math.abs(car.yaw - target) < 0.6 * degree)
        assert.ok(Math.abs(car.offset) > 1)
        assert.equal(Math.sign(car.distance), Math.cos(target))
      }
})

test('no unsolicited steering at a bend, in reverse, across the road or during a city tour', () => {
  const city = circuits.find((track) => track.series === 'city')
  assert.ok(city)
  const tour = makeRace(city, 1, { ...defaults, city: { tour: true, traffic: 'normal' } })
  const bend = straight(25)
  bend.cars[0].distance = 240
  for (const race of [bend, straight(-7, 0.2), straight(0, 0.2), straight(6, Math.PI / 2), tour]) {
    const [car] = race.cars
    if (race === tour) car.speed = 8
    if (race !== bend) car.assistTime = 1
    for (let i = 0; i < 24; i++) {
      drive(race.circuit, car, arcade, timeStep)
      assert.equal(car.guidedRack, 0)
    }
    if (race === bend) assert.ok(Math.abs(car.yaw) > degree)
  }
})

test('a new input takes over immediately and switching to simulation clears the timer', () => {
  const race = straight(27, 6 * degree)
  const [car] = race.cars
  car.assistTime = 1
  stepRace(race, [arcade, idle])
  assert.ok(car.guidedRack < 0)
  const reference = { ...car }
  drive(race.circuit, reference, { ...idle, right: true }, timeStep)
  drive(race.circuit, car, { ...arcade, right: true }, timeStep)
  assert.equal(car.guidedRack, reference.guidedRack)
  assert.equal(car.yaw, reference.yaw)
  stepRace(race, [idle, idle])
  assert.equal(car.assistTime, 0)
  stepRace(race, [arcade, idle])
  assert.equal(car.assistTime, 0)
})
