import assert from 'node:assert/strict'
import { test } from 'node:test'
import { circuits, grid } from '../src/game/circuit.ts'
import { drive } from '../src/game/dynamics.ts'
import { measureSetup } from '../src/game/garage.ts'
import { type Car, idleControls, makeRace, stepRace, timeStep } from '../src/game/race.ts'
import { racingLine } from '../src/game/racing-line.ts'
import { factory, type Setup, type Weather } from '../src/game/setup.ts'
import { trialKey } from '../src/game/trial.ts'
import { defaults, garage, type Rules, speedInBend } from '../src/game/vehicles.ts'
import { roadFeel } from '../src/ui/rumble.ts'

const course = circuits[0]
const manual = { ...factory(), abs: false, tcs: false }
const surfaces = ['clear', 'rain', 'snow'] as const

function driver(weather: Weather, overrides: Partial<Setup> = {}) {
  const car = makeRace(course, 1, {
    ...defaults,
    mode: 'trial',
    weather,
    setup: [{ ...factory(), ...overrides }, factory()],
  }).cars[0]
  car.offset = 0
  return car
}

function tick(car: Car, pedal: number, axis = 0) {
  drive(course, car, { ...idleControls(), pad: true, pedal, axis }, timeStep)
}

test('the players select aids independently and CPU entries always use the original assists', () => {
  const { cars } = makeRace(course, 1, {
    ...defaults,
    duelOpponents: 4,
    setup: [
      { ...factory(), abs: false },
      { ...factory(), tcs: false },
    ],
  })
  assert.deepEqual(
    cars.map(({ kit }) => [kit.abs, kit.tcs]),
    [[false, true], [true, false], ...Array(4).fill([true, true])],
  )
  const solo = makeRace(course, 1, {
    ...defaults,
    mode: 'solo',
    opponents: 5,
    setup: [manual, manual],
  })
  assert.equal(solo.cars.length, 6)
  assert.ok(solo.cars.slice(1).every(({ kit }) => kit.abs && kit.tcs))
})

test('trial records keep the existing key for the standard setup and isolate all four combinations', () => {
  const rules: Rules = { ...defaults, mode: 'trial', setup: [factory(), manual] }
  const legacy = [course.name, 'F', rules.vehicles[0], rules.weather, rules.time].join('|')
  assert.equal(trialKey(course, rules), legacy)
  const keys = new Set()
  for (const abs of [true, false]) {
    for (const tcs of [true, false]) {
      keys.add(trialKey(course, { ...rules, setup: [{ ...factory(), abs, tcs }, factory()] }))
    }
  }
  assert.equal(keys.size, 4)
  assert.ok(keys.has(legacy))
})

test('full braking locks wheels on every model without ABS, independently of power control', () => {
  for (const model of garage) {
    for (const weather of surfaces) {
      const normal = measureSetup(model, weather, factory())
      const off = measureSetup(model, weather, { ...factory(), abs: false })
      const spin = measureSetup(model, weather, { ...factory(), tcs: false })
      assert.ok(off.metres > normal.metres + 1, `${model} / ${weather}`)
      assert.equal(off.seconds, normal.seconds)
      assert.equal(spin.metres, normal.metres)
      assert.ok(spin.seconds < 15)
    }
  }
})

test('manual brake arrows account for extra stopping distance without affecting the other lane', () => {
  const line = racingLine(course)
  const straight = course.samples.findIndex((p) => Math.abs(p.bend) > 0.004) * course.step
  function approach(car: Car) {
    car.speed = 190 / 3.6
    const target = speedInBend(car.spec, course.at(straight + 30).bend, 0.85)
    const { risk } = line.forCar(car)
    const red = line.path.findIndex((_, index) => risk(index) >= 0.78) * course.step
    assert.ok(red > 0 && red < straight)
    const brake = { ...idleControls(), brake: true }
    for (let i = 0; i < 600 && car.speed > target; i++) drive(course, car, brake, timeStep)
    assert.ok(car.speed <= target)
    return { red, metres: car.distance - grid }
  }
  let last = 0
  for (const weather of surfaces) {
    const standard = approach(driver(weather))
    const locked = approach(driver(weather, manual))
    const advance = standard.red - locked.red
    assert.ok(advance > last)
    assert.ok(Math.abs(advance - (locked.metres - standard.metres)) < 2.5)
    assert.deepEqual(approach(driver(weather, { tcs: false })), standard)
    last = advance
  }
})

test('a locked front axle loses rotation and steering, then recovers as the driver eases off LT', () => {
  const assisted = driver('rain')
  const locked = driver('rain', manual)
  for (const car of [assisted, locked]) {
    car.speed = 100 / 3.6
    for (let i = 0; i < 84; i++) tick(car, -1, 0.6)
  }
  assert.ok(assisted.abs > 0.5 && locked.abs === 0)
  assert.ok(locked.frontLock > 0.95 && locked.rearLock > 0.8)
  assert.ok(locked.spin < 0.2 * assisted.spin && locked.rearSpin < 0.2 * assisted.rearSpin)
  assert.ok(locked.offset < 0.3 * assisted.offset)
  const feel = roadFeel(locked, 100)
  assert.ok(feel.leftTrigger > 0.7 && feel.rightTrigger === 0)
  const before = locked.spin
  for (let i = 0; i < 60; i++) tick(locked, -0.25, 0.6)
  assert.equal(locked.frontLock, 0)
  assert.equal(locked.rearLock, 0)
  assert.ok(locked.spin > before + 4 && locked.offset > 0.5)
})

test('progressive manual braking avoids lock and beats a full-pressure stop in snow', () => {
  function stop(pedal: number) {
    const car = driver('snow', manual)
    car.speed = 100 / 3.6
    let lock = 0
    for (let i = 0; i < 600 && car.speed > 0; i++) {
      tick(car, pedal)
      lock = Math.max(lock, car.frontLock, car.rearLock)
    }
    assert.equal(car.speed, 0)
    return { lock, distance: car.distance - grid }
  }
  const full = stop(-1)
  const eased = stop(-0.5)
  assert.ok(full.lock > 0.95 && eased.lock === 0)
  assert.ok(eased.distance < full.distance - 8)
})

test('with the same pedal inputs, a shower overwhelms slicks but not rain tyres', () => {
  function run(tyre: 'wet' | 'slick', seconds: number) {
    const setup = { ...manual, tyre }
    const race = makeRace(course, 1, {
      ...defaults,
      weather: 'showers',
      vehicles: ['m4', 'm4'],
      setup: [setup, setup],
    })
    race.phase = 'racing'
    race.elapsed = seconds
    for (const car of race.cars) car.speed = 22
    const controls = (pedal: number) => ({ ...idleControls(), pad: true, pedal })
    const pair = [controls(-0.65), controls(0.75)] as const
    for (let i = 0; i < 45; i++) stepRace(race, pair)
    return [race.cars[0].frontLock, race.cars[1].wheelspin]
  }
  assert.deepEqual(run('slick', 0), [0, 0])
  assert.ok(run('slick', 27).every((amount) => amount > 0.9))
  assert.deepEqual(run('wet', 27), [0, 0])
  assert.deepEqual(run('slick', 65), [0, 0])
})

test('TCS and progressive RT input reduce rear slip as the first bend opens onto the straight', () => {
  function exit(weather: Weather, tcs: boolean, pedal: number) {
    const car = driver(weather, { tcs })
    car.speed = 24
    car.distance = 312
    let slip = 0,
      spin = 0,
      tc = 0,
      right = 0
    for (let i = 0; i < 120; i++) {
      // The driver supplies the entire turn-in and progressively unwinds it.
      tick(car, pedal, 0.4 * Math.min((120 - i) / 70, 1))
      slip = Math.max(slip, Math.abs(car.slip))
      spin = Math.max(spin, car.wheelspin)
      tc = Math.max(tc, car.tc)
      right = Math.max(right, roadFeel(car, 100).rightTrigger)
    }
    assert.equal(car.jolt, 0)
    assert.ok(car.distance > 335)
    return { slip, spin, tc, right, overspeed: car.rearSpin - car.spin }
  }
  let last = 0
  for (const weather of surfaces) {
    const normal = exit(weather, true, 1)
    const full = exit(weather, false, 1)
    const eased = exit(weather, false, 0.52)
    assert.ok(normal.tc > 0.1 && normal.spin === 0 && normal.overspeed === 0)
    assert.ok(full.tc === 0 && full.spin > last && full.overspeed > 0 && full.right > 0)
    assert.ok(full.slip > normal.slip * 2 && full.slip > eased.slip * 2)
    assert.equal(eased.spin, 0)
    last = full.spin
  }
})
