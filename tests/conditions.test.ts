import assert from 'node:assert/strict'
import { test } from 'node:test'
import { circuits } from '../src/game/circuit.ts'
import { drive, wheelAngle } from '../src/game/dynamics.ts'
import { measureSetup } from '../src/game/garage.ts'
import { type Car, type Controls, idleControls, makeRace, stepRace, timeStep } from '../src/game/race.ts'
import { racingLine } from '../src/game/racing-line.ts'
import {
  conditions,
  factory,
  lampsOn,
  limits,
  recommended,
  type Setup,
  type Tyre,
  type Weather,
} from '../src/game/setup.ts'
import { defaults, garage, type Model, vehicles } from '../src/game/vehicles.ts'

const circuit = circuits[0]
const idle = idleControls()
const gas = { ...idle, gas: true }
const brake = { ...idle, brake: true }
function driver(setup: Partial<Setup> = {}, weather: Weather = 'clear', model: Model = 'm4') {
  return makeRace(circuit, 1, {
    ...defaults,
    weather,
    vehicles: [model, model],
    setup: [{ ...factory(), ...setup }, factory()],
  }).cars[0]
}
function run(car: Car, keys: Controls, seconds: number) {
  for (let i = 0; i < Math.round(seconds / timeStep); i++) drive(circuit, car, keys, timeStep)
}

test('driver and AI select tyres for the starting conditions, independently of daylight', () => {
  for (const weather of Object.keys(recommended) as Weather[]) {
    for (const time of ['night', 'dusk', 'day'] as const) {
      const r = makeRace(circuit, 1, {
        ...defaults,
        mode: 'solo',
        weather,
        time,
        opponents: 5,
        setup: [
          { ...factory(), tyre: 'drift', lamps: 'off' },
          { ...factory(), tyre: 'winter' },
        ],
      })
      assert.equal(r.cars[0].kit.tyre, 'drift')
      assert.equal(r.cars[0].lights, false)
      const expected = time !== 'day' || weather === 'rain' || weather === 'snow'
      assert.ok(
        r.cars.slice(1).every((c) => c.kit.tyre === recommended[weather] && c.lights === expected),
      )
      assert.ok(lampsOn('on', r.sky))
      assert.equal(lampsOn('auto', r.sky), expected)
    }
  }
})

test('a shower changes the whole field on one clock and leaves a wet road behind', () => {
  const r = makeRace(circuit, 1, {
    ...defaults,
    weather: 'showers',
    duelOpponents: 2,
    setup: [factory(), { ...factory(), tyre: 'slick', lamps: 'off' }],
  })
  const dry = r.cars.map((c) => c.spec)
  const step = (seconds: number) => {
    for (let i = 0; i < Math.round(seconds / timeStep); i++) stepRace(r, [idle, idle])
  }
  step(5)
  assert.equal(r.elapsed, 0)
  assert.equal(r.sky.water, 0)
  r.phase = 'racing'
  step(26)
  assert.equal(r.sky.water, 1)
  assert.deepEqual(
    r.cars.map((c) => c.lights),
    [true, false, true, true],
  )
  assert.ok(r.cars.every((c, i) => c.spec.grip < dry[i].grip))
  assert.equal(r.cars[0].kit.tyre, 'sport')
  assert.equal(r.cars[1].kit.tyre, 'slick')
  step(17)
  assert.equal(r.sky.rain, 0)
  assert.ok(r.sky.water > 0.68)
  step(31)
  assert.equal(r.sky.water, 0)
  assert.ok(r.cars.every((c, i) => !c.lights && c.spec === dry[i]))
  assert.equal(conditions('showers', 'night', 26 + 74).water, 1)
})

test('sport tyres launch faster, drift tyres give up rear grip when turning under power', () => {
  const slick = driver({ tyre: 'slick' })
  const sport = driver({ tyre: 'sport' })
  run(sport, gas, 3)
  run(slick, gas, 3)
  assert.ok(sport.speed > slick.speed + 1)
  const slip = (tyre: Tyre) => {
    const c = driver({ tyre })
    c.speed = 38
    let peak = 0
    for (let i = 0; i < 90; i++) {
      drive(circuit, c, { ...gas, axis: 0.67 }, timeStep)
      peak = Math.max(peak, Math.abs(c.slip))
    }
    return peak
  }
  assert.ok(slip('drift') > 2 * slip('slick'))
})

test('launch tread retains lateral grip through a gentle powered turn', () => {
  for (const weather of ['clear', 'rain'] as const) {
    const car = driver({ tyre: 'sport' }, weather)
    car.speed = 10
    for (let i = 0; i < 72; i++) {
      drive(circuit, car, { ...gas, axis: 0.38 }, timeStep)
      assert.ok(Math.abs(car.slip) < 0.6, `unexpected slide in ${weather}`)
    }
    assert.ok(car.yawRate > 0.08)
  }
})

test('braking distance and the first red arrows both respond to compound and weather', () => {
  function measure(tyre: Tyre, weather: Weather) {
    const c = driver({ tyre }, weather)
    c.speed = 120 / 3.6
    const start = c.distance
    for (let i = 0; i < 1500 && c.speed > 0; i++) drive(circuit, c, brake, timeStep)
    assert.equal(c.speed, 0)
    const line = racingLine(circuit)
    const { risk } = line.forCar({ ...c, speed: 53 })
    const red = line.path.findIndex((_, i) => risk(i) > 0.78)
    assert.ok(red >= 0)
    return { distance: c.distance - start, red }
  }
  for (const [weather, tyre] of [
    ['rain', 'wet'],
    ['snow', 'winter'],
  ] as const) {
    const slick = measure('slick', weather)
    const safe = measure(tyre, weather)
    assert.ok(slick.distance > 1.5 * safe.distance)
    assert.ok(slick.red < safe.red)
  }
  assert.ok(measure('slick', 'clear').distance < measure('wet', 'clear').distance)
})

test('garage readings follow the fitted tyres and switch benchmarks for a low limiter', () => {
  for (const model of garage) {
    const stock = measureSetup(model, 'clear', factory())
    const tread = measureSetup(model, 'clear', { ...factory(), tyre: 'sport' })
    assert.ok(tread.seconds < stock.seconds)
    const snow = measureSetup(model, 'snow', factory())
    const slick = measureSetup(model, 'snow', { ...factory(), tyre: 'slick' })
    assert.equal(stock.target, 100)
    assert.ok(snow.seconds < slick.seconds)
    assert.ok(snow.metres < slick.metres)
    assert.ok(snow.lateralG > slick.lateralG)
    const limited = measureSetup(model, 'clear', { ...factory(), maximum: 80 })
    assert.equal(limited.target, 80)
    assert.ok(limited.seconds < stock.seconds)
    assert.ok(limited.metres < stock.metres)
  }
})

test('snow launches with wheelspin are timed until the car reaches 100 km/h', () => {
  const setup = { ...factory(), tyre: 'drift' as const, tcs: false }
  const result = measureSetup('m4', 'snow', setup)
  assert.equal(result.target, 100)
  assert.equal(result.seconds.toFixed(2), '33.83')
  const manual = measureSetup('mustang', 'snow', { ...setup, manual: true })
  assert.equal(manual.seconds.toFixed(2), '34.75')
  const controlled = measureSetup('m4', 'snow', { ...setup, tcs: true })
  assert.ok(controlled.seconds < result.seconds)
  assert.equal(controlled.metres, result.metres)
})

test('speed caps apply to each driver independently, including under slipstream', () => {
  const r = makeRace(circuit, 1, {
    ...defaults,
    vehicles: ['m4', 'm4'],
    setup: [
      { ...factory(), maximum: 80 },
      { ...factory(), maximum: 135 },
    ],
  })
  for (const c of r.cars) {
    c.draft = 1
    run(c, gas, 6)
  }
  assert.deepEqual(
    r.cars.map((c) => c.speed * 3.6),
    [80, 135],
  )
  assert.deepEqual(limits(vehicles.m4, { ...factory(), maximum: 80, minimum: 120 }), {
    min: 75,
    max: 80,
    lock: 32,
  })
})

test('a sustained run on a straight exits the penultimate gear and respects a raised limit', () => {
  for (const model of garage) {
    for (const maximum of [0, 360]) {
      const c = driver({ maximum }, 'clear', model)
      // Keep the longitudinal test on the flat starting straight without bends.
      for (let i = 0; i < 65 / timeStep; i++) {
        c.distance = 0
        drive(circuit, c, gas, timeStep)
        assert.ok(c.speed <= c.kit.limit)
      }
      assert.equal(c.gearIndex, c.spec.shifts.length - 1, model)
      assert.ok(c.speed > c.kit.limit - 0.5, `${model} stopped at ${c.speed * 3.6}`)
    }
  }
})

test('minimum cruise starts only after throttle and is cancelled by braking, reversing and leaving the road', () => {
  const car = driver({ minimum: 55 })
  run(car, idle, 3)
  assert.equal(car.speed, 0)
  run(car, gas, 2.3)
  run(car, idle, 5)
  assert.ok(car.cruising)
  assert.ok(Math.abs(car.speed * 3.6 - 55) < 0.1)
  run(car, brake, 1.4)
  assert.ok(car.speed < 0)
  assert.equal(car.cruising, false)
  run(car, idle, 4)
  assert.equal(car.speed, 0)
  run(car, gas, 0.5)
  car.offset = 9.8
  run(car, idle, 0.05)
  assert.equal(car.cruising, false)
})

test('steering lock changes low-speed travel with distinct inner and outer angles', () => {
  for (const model of garage) {
    const steer = (lock: number, speed: number) => {
      const c = driver({ lock }, 'clear', model)
      c.speed = speed
      run(c, { ...idle, right: true }, 0.45)
      return c.rack
    }
    const full = steer(40, 0)
    const normal = steer(32, 0)
    assert.ok(normal > Math.PI / 6 && full > normal + 0.1 && steer(20, 0) < normal)
    assert.ok(Math.abs(steer(40, 48) - steer(20, 48)) < 0.001)
    assert.ok(wheelAngle(normal, vehicles[model], 1) > normal)
    assert.ok(wheelAngle(normal, vehicles[model], -1) < normal)
    assert.equal(wheelAngle(normal, vehicles[model], 1), -wheelAngle(-normal, vehicles[model], -1))
  }
})
