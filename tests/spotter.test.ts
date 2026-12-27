import assert from 'node:assert/strict'
import { test } from 'node:test'
import { circuitFor, circuits } from '../src/game/circuit.ts'
import { makeRace } from '../src/game/race.ts'
import { blindSpots } from '../src/game/spotter.ts'
import { defaults } from '../src/game/vehicles.ts'

const clear = { left: 0, right: 0 }

test('after a U-turn the blind flank, closing speed and visible front follow the driver', () => {
  const { race, ego, other, scan } = duel()
  ego.yaw = 3 * Math.PI
  other.yaw = -Math.PI
  other.speed += 9
  other.distance = ego.distance + 11
  assert.deepEqual(scan(race, ego), { left: 1, right: 0 })
  other.distance = ego.distance + 2
  other.yaw = 0
  assert.deepEqual(scan(race, ego), { left: 2, right: 0 })
  assert.deepEqual(blindSpots()(race, other), { left: 2, right: 0 })
  other.distance = ego.distance - 11
  assert.deepEqual(scan(race, ego), clear)
  ego.yaw = Math.PI / 2
  other.distance = ego.distance + 3
  other.offset = ego.offset
  assert.deepEqual(scan(race, ego), { left: 2, right: 0 })
})

test('city tours drop a finished driver even while both cars are beside each other', () => {
  const city = circuits.find((c) => c.series === 'city')
  assert.ok(city)
  const race = makeRace(city, 1, { ...defaults, mode: 'duel', city: { tour: true, traffic: 'off' } })
  race.phase = 'racing'
  const [ego, other] = race.cars
  assert.ok(ego.street && other.street)
  ego.street.heading = 0
  Object.assign(other.street, { x: ego.street.x + 3, z: ego.street.z, heading: Math.PI })
  const scan = blindSpots()
  assert.deepEqual(scan(race, ego), { left: 0, right: 2 })
  other.finish = 9
  assert.deepEqual(scan(race, ego), clear)
})

function duel(reverse = false) {
  const race = makeRace(circuitFor(2, reverse), 3, defaults)
  race.phase = 'racing'
  const [ego, other] = race.cars
  Object.assign(ego, { distance: 4, offset: 0, speed: 30 })
  Object.assign(other, { distance: -7, offset: 3, speed: 30 })
  return { race, ego, other, scan: blindSpots() }
}

test('speed, actual body dimensions and separate release thresholds control the two levels', () => {
  const { race, ego, other, scan } = duel()
  const read = () => scan(race, ego).right
  assert.equal(read(), 0)
  other.speed += 9
  assert.equal(read(), 1)
  const span = (ego.spec.length + other.spec.length) / 2
  other.distance = ego.distance - span - 1.5
  assert.equal(read(), 2)
  other.speed = ego.speed
  assert.equal(read(), 1)
  other.distance = ego.distance - span + 0.02
  assert.equal(read(), 2)
  other.distance -= 0.12
  assert.equal(read(), 2)
  other.distance = ego.distance + span + 0.5
  assert.equal(read(), 0)
  other.distance = ego.distance
  other.offset = (other.spec.width + ego.spec.width) / 2 + 4
  assert.equal(read(), 0)
  other.offset -= 0.25
  assert.equal(read(), 2)
  other.offset += 0.25
  assert.equal(read(), 2)
  other.offset += 0.4
  assert.equal(read(), 0)
})

test('reverse layouts, repeated crossings and tight bends keep the side relative to each driver', () => {
  for (const reverse of [true, false]) {
    const { race, ego, other, scan } = duel(reverse)
    const { length, samples, step } = race.circuit
    other.distance = length * 2 + 0.5
    assert.deepEqual(scan(race, ego), { left: 0, right: 2 })
    assert.deepEqual(blindSpots()(race, other), { left: 2, right: 0 })
    const turn = samples.findIndex((p) => Math.abs(p.bend) > 0.012)
    assert.ok(turn > 0)
    ego.distance = turn * step
    other.distance = ego.distance - 10
    other.speed = 50
    other.offset = ego.offset
    assert.deepEqual(scan(race, ego), clear)
    other.offset = -3
    assert.deepEqual(scan(race, ego), { left: 1, right: 0 })
    other.distance += 20
    assert.deepEqual(scan(race, ego), clear)
  }
})

test('each side chooses its strongest live rival independently and ignores finished cars', () => {
  const race = makeRace(circuitFor(0), 1, { ...defaults, mode: 'solo', opponents: 3 })
  const [ego, left, right, near] = race.cars
  race.phase = 'racing'
  Object.assign(ego, { distance: 0, offset: 0, speed: 30 })
  Object.assign(left, { distance: -11, offset: -3, speed: 40 })
  Object.assign(right, { distance: 0, offset: 2.5, speed: 30 })
  Object.assign(near, { distance: -2, offset: -3, speed: 30 })
  const scan = blindSpots()
  assert.deepEqual(scan(race, ego), { left: 2, right: 2 })
  near.finish = 30
  assert.deepEqual(scan(race, ego), { left: 1, right: 2 })
  right.offset = 8
  assert.deepEqual(scan(race, ego), { left: 1, right: 0 })
  ego.finish = 31
  assert.deepEqual(scan(race, ego), clear)
})

test('non-racing phases and time trials never warn, even with a populated test field', () => {
  const { race, ego, other, scan } = duel()
  other.distance = ego.distance
  for (const phase of ['grid', 'countdown', 'finished'] as const) {
    race.phase = phase
    assert.deepEqual(scan(race, ego), clear)
  }
  const trial = makeRace(circuitFor(0), 1, { ...defaults, mode: 'trial' }, undefined, ['m4', 'm4'])
  trial.phase = 'racing'
  assert.deepEqual(scan(trial, trial.cars[0]), clear)
})
