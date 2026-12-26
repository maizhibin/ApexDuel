import assert from 'node:assert/strict'
import { test } from 'node:test'
import { circuits, grid } from '../src/game/circuit.ts'
import { drive } from '../src/game/dynamics.ts'
import { measureSetup } from '../src/game/garage.ts'
import { shiftCue } from '../src/game/gearbox.ts'
import { type Car, type Controls, gear, idleControls, makeRace, timeStep } from '../src/game/race.ts'
import { factory, type Setup, type Weather } from '../src/game/setup.ts'
import { engineMix } from '../src/game/sound-mix.ts'
import { trialKey } from '../src/game/trial.ts'
import { defaults, garage, type Model, type Rules } from '../src/game/vehicles.ts'
import { roadFeel } from '../src/ui/rumble.ts'

const track = circuits[0]
const manual = { ...factory(), manual: true }
function driver(model: Model = 'm4', setup: Partial<Setup> = {}, weather: Weather = 'clear') {
  const car = makeRace(track, 1, {
    ...defaults,
    mode: 'trial',
    weather,
    vehicles: [model, model],
    setup: [{ ...manual, ...setup }, factory()],
  }).cars[0]
  car.offset = 0
  return car
}

// Keep every sample on the same level starting straight.
function tick(car: Car, pedal = 1, change?: Controls['change']) {
  car.distance = grid
  drive(track, car, { ...idleControls(), pedal, change }, timeStep)
}
function run(car: Car, seconds: number, threshold: number) {
  let spin = 0
  for (let i = 0; i < seconds / timeStep; i++) {
    const before = car.gearIndex
    tick(car, 1, car.speed >= car.spec.shifts[before] * threshold ? 1 : undefined)
    assert.ok(car.gearIndex === before || car.gearIndex === before + 1)
    assert.ok(car.rpm > 0 && car.rpm <= 1 && car.speed <= car.kit.limit)
    spin += car.wheelspin * timeStep
  }
  return spin
}

test('automatic remains the default, ignores shift presses and stays selected for CPU drivers', () => {
  const race = makeRace(track, 1, {
    ...defaults,
    duelOpponents: 4,
    setup: [manual, factory()],
  })
  assert.deepEqual(
    race.cars.map((car) => car.kit.manual),
    [true, false, false, false, false, false],
  )
  const std = driver('m4', factory())
  const other = driver('m4', factory())
  for (let i = 0; i < 720; i++) {
    tick(std)
    tick(other, 1, i % 2 ? 1 : -1)
  }
  assert.equal(other.speed, std.speed)
  assert.equal(other.gearIndex, std.gearIndex)
  assert.equal(other.rpm, std.rpm)
  assert.equal(measureSetup('m4', 'clear', factory()).seconds.toFixed(2), '3.04')
})

test('trial groups distinguish transmission and all four assist combinations, preserving old keys', () => {
  const keys = new Set()
  for (const abs of [true, false])
    for (const tcs of [true, false]) {
      const setup = { ...factory(), abs, tcs }
      const rules: Rules = { ...defaults, mode: 'trial', setup: [setup, manual] }
      const key = trialKey(track, rules)
      assert.equal(
        key,
        [
          track.name,
          'F',
          'm4',
          'clear',
          'day',
          ...(abs ? [] : ['no-abs']),
          ...(tcs ? [] : ['no-tcs']),
        ].join('|'),
      )
      keys.add(key)
      keys.add(trialKey(track, { ...rules, setup: [{ ...setup, manual: true }, factory()] }))
    }
  assert.equal(keys.size, 8)
})

test('all six- and seven-speed transmissions reach top gear and allow meaningful garage benchmarks', () => {
  for (const model of garage) {
    const car = driver(model)
    run(car, 45, 0.975)
    assert.equal(car.gearIndex, car.spec.shifts.length - 1, model)
    assert.ok(car.speed > 0.98 * car.spec.top, model)
    for (const weather of ['clear', 'rain', 'snow'] as const) {
      const result = measureSetup(model, weather, manual)
      assert.ok(result.seconds > 1 && result.seconds < 10, model)
      assert.equal(result.metres, measureSetup(model, weather, factory()).metres)
    }
  }
})

test('one held command shifts once, interrupts torque and cannot skip a ratio during the cut', () => {
  const car = driver()
  car.speed = 19.8
  assert.equal(shiftCue(car), 'up')
  const keep = driver()
  keep.speed = car.speed
  tick(keep)
  tick(car, 1, 1)
  assert.equal(car.gearIndex, 1)
  assert.ok(car.shift > 0 && car.speed + 0.04 < keep.speed)
  assert.ok(roadFeel(car, 100).strongMagnitude > 0.15)
  tick(car)
  for (let i = 0; i < 240; i++) tick(car, 1, 1)
  assert.equal(car.gearIndex, 1)
  assert.equal(gear(car.speed, car.spec, car.gearIndex, true), '2')
  assert.equal(shiftCue(car), 'cut')
  tick(car)
  tick(car, 1, 1)
  assert.equal(car.gearIndex, 2)
})

test('a mechanical over-rev is refused, safe downshifting blips and adds engine braking', () => {
  const car = driver()
  car.speed = 32
  car.gearIndex = 2
  tick(car, 0, -1)
  assert.equal(car.gearIndex, 2)
  assert.equal(shiftCue(car), 'blocked')
  assert.equal(car.blip, 0)
  for (let i = 0; i < 180; i++) tick(car, 0, -1)
  assert.equal(car.gearIndex, 2)
  tick(car, 0)
  const same = { ...car }
  tick(car, 0, -1)
  assert.equal(car.gearIndex, 1)
  assert.ok(car.blip > 0 && car.rpm > same.rpm + 0.1)
  for (let i = 0; i < 180; i++) {
    tick(same, 0)
    tick(car, 0)
  }
  assert.equal(car.blip, 0)
  assert.ok(car.speed < same.speed - 0.2)
  assert.equal(shiftCue(same), 'down')
})

test('short shifting costs acceleration on dry tarmac and reduces spin with TCS off in snow', () => {
  const optimal = driver()
  const early = driver()
  const held = driver()
  run(optimal, 6, 0.975)
  run(early, 6, 0.45)
  run(held, 6, 2)
  assert.ok(optimal.speed > early.speed + 12)
  assert.ok(held.speed > 20 && held.speed < 20.6 && !held.gearIndex)
  const full = driver('m4', { tcs: false }, 'snow')
  const short = driver('m4', { tcs: false }, 'snow')
  assert.ok(run(short, 6, 0.45) < 0.55 * run(full, 6, 0.975))
})

test('the fuel cut softens both engine channels until the selected gear drives again', () => {
  const car = driver()
  car.speed = car.spec.shifts[0]
  tick(car)
  assert.ok(car.revCut)
  for (const view of ['cockpit', 'chase'] as const) {
    const cut = engineMix(car, view, 0, 0)
    const full = engineMix({ ...car, revCut: false }, view, 0, 0)
    assert.ok(cut.exhaust > 0 && cut.exhaust < full.exhaust * 0.7)
    assert.ok(cut.intake > 0 && cut.intake < full.intake * 0.7)
    assert.equal(cut.rate, full.rate)
  }
  for (let i = 0; i < 20 && car.revCut; i++) tick(car)
  assert.equal(car.revCut, false)
  assert.equal(car.gearIndex, 0)
})

test('limits, cruise, standing starts and reverse cannot auto-upshift or bypass the limiter', () => {
  assert.equal(measureSetup('m4', 'clear', { ...manual, maximum: 80 }).target, 80)
  const car = driver('m4', { minimum: 130, maximum: 148, abs: false })
  tick(car, 1, 1)
  assert.equal(car.gearIndex, 0)
  for (let i = 0; i < 900; i++) {
    tick(car, 0)
    assert.ok(Number.isFinite(car.throttle))
  }
  assert.equal(car.gearIndex, 0)
  assert.ok(car.speed < 20.6 && car.cruising)
  run(car, 6, 0.975)
  assert.equal(Math.round(car.speed * 3.6), 148)
  for (let i = 0; i < 500; i++) tick(car, 0)
  assert.ok(Math.abs(car.speed * 3.6 - 130) < 0.2)
  for (let i = 0; i < 700; i++) tick(car, -1)
  tick(car, -1, 1)
  assert.equal(gear(car.speed, car.spec, car.gearIndex, true), 'R')
  assert.equal(car.cruising, false)
  assert.equal(car.gearIndex, 0)
  assert.equal(car.revCut, false)
  for (let i = 0; i < 240; i++) tick(car)
  assert.ok(car.speed > 0 && car.gearIndex === 0)
  const tuned = driver('m4', { maximum: 360 })
  run(tuned, 5, 2)
  assert.ok(tuned.speed > 25 && tuned.gearIndex === 0)
})

test('a brake trigger still needs a stationary hold to reverse and a fresh press to shift', () => {
  const car = driver('formula')
  car.speed = 32
  car.gearIndex = 2
  function trigger(pedal: number, ticks: number, blockReverse = false) {
    for (let i = 0; i < ticks; i++) {
      car.distance = grid
      drive(track, car, { ...idleControls(), pedal, pad: true, blockReverse, change: 1 }, timeStep)
    }
  }
  trigger(-1, 400, true)
  assert.equal(car.speed, 0)
  assert.equal(car.gearIndex, 0)
  trigger(-1, 36)
  assert.equal(car.speed, 0)
  trigger(-1, 24)
  assert.ok(car.speed < -0.15)
  trigger(1, 200)
  assert.ok(car.speed > 8)
  assert.equal(car.gearIndex, 0)
  tick(car)
  tick(car, 1, 1)
  assert.equal(car.gearIndex, 1)
})
