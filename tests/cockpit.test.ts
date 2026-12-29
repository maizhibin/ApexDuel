import assert from 'node:assert/strict'
import test from 'node:test'
import { circuits } from '../src/game/circuit.ts'
import { drive } from '../src/game/dynamics.ts'
import { idleControls, makeRace, timeStep } from '../src/game/race.ts'
import { factory } from '../src/game/setup.ts'
import { defaults, garage } from '../src/game/vehicles.ts'
import { clusterMount, layouts } from '../src/render/cockpit-layout.ts'
import { readings } from '../src/render/instruments.ts'

test('each car has a distinct physical cockpit even without colours, badges or LCD graphics', () => {
  const cabins = new Map<string, string>()
  for (const model of garage) {
    const layout = layouts[model]
    const parts =
      'cowl' in layout ? [layout.cowl, layout.duct, layout.panel, layout.rim] : ['open', layout.rim]
    const shape = parts.join('/')
    assert.equal(cabins.get(shape), undefined, `${model} shares hardware with ${cabins.get(shape)}`)
    cabins.set(shape, model)
  }
  assert.deepEqual(garage.filter((model) => clusterMount(model).moving).sort(), ['formula', 'orion'])
})

test('two cockpits read their own gears, redlines, pedals and laps', () => {
  const race = makeRace(circuits[0], 3, {
    ...defaults,
    vehicles: ['m4', 'formula'],
    setup: [{ ...factory(), manual: true }, factory()],
  })
  race.phase = 'racing'
  const [a, b] = race.cars
  assert.equal(readings(a, race).gear, '1')
  assert.equal(readings(b, race).gear, 'N')
  a.speed = a.spec.shifts[0] * 0.94
  drive(race.circuit, a, { ...idleControls(), pedal: 0.75 }, timeStep)
  const first = readings(a, race)
  assert.equal(first.shift, true)
  assert.equal(first.cue, 'up')
  assert.equal(first.pedal, 18)
  assert.equal(first.trip, 'LAP 1 / 3')
  b.speed = 40
  b.lapTimes.push(90)
  drive(race.circuit, b, { ...idleControls(), pedal: -0.5 }, timeStep)
  const second = readings(b, race)
  assert.equal(second.pedal, -12)
  assert.equal(second.trip, 'LAP 2 / 3')
  assert.equal(second.speed, String(Math.round(b.speed * 3.6)))
  assert.equal(second.rev, String(Math.round((b.rpm * b.spec.redline) / 10) * 10))
  assert.deepEqual(readings(a, race), first)
  b.speed = -3
  assert.equal(readings(b, race).gear, 'R')
  assert.equal(readings(b, race).speed, '11')
  a.speed = a.spec.shifts[0] * 1.04
  a.gearIndex = 1
  drive(race.circuit, a, { ...idleControls(), change: -1 }, timeStep)
  assert.equal(readings(a, race).cue, 'blocked')
  assert.equal(readings(a, race).gear, '2')
  assert.equal(readings(a, race).shift, false)
})

test('the trip field respects time trials, the finish and the free drive odometer', () => {
  const trial = makeRace(circuits[0], 1, { ...defaults, mode: 'trial' })
  trial.cars[0].lapTimes.push(85)
  assert.equal(readings(trial.cars[0], trial).trip, 'LAP 2 / ∞')
  const duel = makeRace(circuits[0], 1, defaults)
  duel.cars[0].lapTimes.push(81)
  assert.equal(readings(duel.cars[0], duel).trip, 'LAP 1 / 1')
  const city = circuits.find((c) => c.series === 'city')
  assert.ok(city)
  const tour = makeRace(city, 1, { ...defaults, city: { tour: true, traffic: 'off' } })
  const driver = tour.cars[0]
  assert.ok(driver.street)
  driver.street.travel = 1357
  assert.equal(readings(driver, tour).trip, '1.36 KM')
})
