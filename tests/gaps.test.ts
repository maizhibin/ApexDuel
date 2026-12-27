import assert from 'node:assert/strict'
import { test } from 'node:test'
import { circuitFor, circuits, grid } from '../src/game/circuit.ts'
import { gapToLeader, recordPassage } from '../src/game/gaps.ts'
import { idleControls, makeRace, standings, stepRace, timeStep } from '../src/game/race.ts'
import { defaults } from '../src/game/vehicles.ts'
import { gapLabel } from '../src/ui/tower.ts'

function duel() {
  const race = makeRace(circuits[0], 5)
  const [a, b] = race.cars
  const [left, right] = race.gaps ?? []
  function advance(t: number, first: number, second: number) {
    recordPassage(left, a.distance, grid + first, race.elapsed, t - race.elapsed)
    recordPassage(right, b.distance, grid + second, race.elapsed, t - race.elapsed)
    a.distance = grid + first
    b.distance = grid + second
    race.elapsed = t
  }
  return { race, a, b, advance }
}

test('a delayed launch measures the 100 ms stagger even before the first metre', () => {
  const race = makeRace(circuits[0], 1)
  race.phase = 'racing'
  const [a, b] = race.cars
  const idle = idleControls()
  const gas = { ...idle, gas: true }
  for (let i = 0; i < 600; i++) stepRace(race, [idle, idle])
  for (let i = 0; i < 12; i++) stepRace(race, [gas, idle])
  for (let sample = 0; sample < 3; sample++) {
    for (let i = 0; i < 12; i++) stepRace(race, [gas, gas])
    assert.ok(a.distance < grid + 1)
    assert.equal(gapLabel(race, a, b), '+0.10s')
    assert.ok(Math.abs(gapToLeader(race, a, b).value - 0.1) < 0.001)
  }
})

test('a halt and a reversal keep the old passage until the leader actually recrosses that point', () => {
  const { race, a, b, advance } = duel()
  advance(1, 10.75, 10.5)
  const passage = 10.5 / 10.75
  advance(5, 10.75, 10.5)
  advance(5.01, 10.76, 10.5)
  assert.ok(Math.abs(gapToLeader(race, a, b).value - (5.01 - passage)) < 1e-6)
  advance(5.015, 10.75, 10.5)
  advance(5.018, 10.77, 10.5)
  assert.ok(Math.abs(gapToLeader(race, a, b).value - (5.018 - passage)) < 1e-6)
  advance(5.02, 10.51, 10.5)
  assert.ok(Math.abs(gapToLeader(race, a, b).value - (5.02 - passage)) < 1e-6)
  advance(5.03, 10.49, 10.5)
  assert.equal(standings(race)[0], b)
  advance(5.05, 10.51, 10.5)
  assert.equal(gapLabel(race, a, b), '+0.01s')
  advance(5.5, 11.25, 10.5)
  assert.equal(gapLabel(race, a, b), '+0.46s')
})

test('slow movement after a long stop cannot spread the delay back into the previous approach', () => {
  const { race, a, b, advance } = duel()
  advance(1, 10.75, 10.5)
  advance(5, 10.75, 10.5)
  for (let i = 1; i <= 600; i++) advance(5 + i * timeStep, 10.75 + i * 0.01, 10.5)
  assert.ok(Math.abs(gapToLeader(race, a, b).value - (10 - 10.5 / 10.75)) < 1e-6)
})

test('gaps compare passage at the same distance through braking, a stop and a change of leader', () => {
  const { race, a, b, advance } = duel()
  advance(2, 40, 20)
  advance(4, 50, 31.25)
  // The leader took 1.5625 s to reach this point before slowing down.
  assert.ok(Math.abs(gapToLeader(race, a, b).value - (4 - 1.5625)) < 1e-6)
  advance(5, 50, 31.25)
  assert.equal(gapLabel(race, a, b), '+3.44s')
  advance(6, 50, 51)
  assert.equal(standings(race)[0], b)
  assert.equal(gapLabel(race, b, a), '+0.05s')
  advance(7, 51.25, 51.5)
  assert.equal(gapLabel(race, b, a), '+0.50s')
})

test('staggered starts, reversing and relocating never borrow a time from skipped road', () => {
  const field = makeRace(circuits[0], 1, { ...defaults, mode: 'solo', opponents: 5 })
  const [leader, peer] = standings(field)
  assert.equal(gapLabel(field, leader, peer), '+0.00s')
  assert.equal(gapLabel(field, leader, field.cars[0]), '+22m')
  const { race, a, b, advance } = duel()
  advance(2, 20, 4)
  advance(3, 5, 3)
  advance(5, 25, 15)
  assert.equal(gapLabel(race, a, b), '+1.00s')
  a.distance = grid + 130
  advance(7, 150, 100)
  assert.equal(gapLabel(race, a, b), '+50m')
  advance(9, 180, 140)
  assert.equal(gapLabel(race, a, b), '+3.00s')
})

test('a known 725 ms delay stays within one millisecond as the two cars accelerate and brake', () => {
  const { race, a, b, advance } = duel()
  const delay = 0.725
  // The same trajectory sampled at different times, varying from 18 to 66 m/s.
  const distance = (t: number) => 42 * t - 72 * Math.sin(t / 3)
  for (let i = 1; i <= 120 * 300; i++) {
    const t = i * timeStep
    advance(t, distance(t), distance(Math.max(0, t - delay)))
    if (t > delay && i % 12 === 0) assert.ok(Math.abs(gapToLeader(race, a, b).value - delay) < 0.001)
  }
})

test('one fixed lap buffer survives wrapping and distinguishes a lapped car from a near neighbour', () => {
  const { race, a, b, advance } = duel()
  const { length } = race.circuit
  const size = race.gaps?.[0].times.length
  advance(90, 2 * length + 60, 55)
  assert.equal(gapLabel(race, a, b), '+2圈')
  advance(97, 2 * length + 130, 2 * length + 105)
  assert.equal(gapLabel(race, a, b), '+2.50s')
  assert.equal(race.gaps?.[0].times.length, size)
  const ring = makeRace(circuitFor(7, true), 5, { ...defaults, duelOpponents: 4 })
  assert.equal(ring.circuit.series, 'ring')
  assert.equal(ring.gaps?.length, 6)
  const bytes = (ring.gaps ?? []).reduce(
    (n, t) => n + t.times.byteLength + t.extra.reduce((sum, h) => sum + h.points.byteLength, 0),
    0,
  )
  assert.ok(bytes < 507 * 1024)
  assert.equal(makeRace(circuits[0], 1, { ...defaults, mode: 'trial' }).gaps, undefined)
  const city = circuits.find((c) => c.series === 'city')
  assert.ok(city)
  const tour = makeRace(city, 1, { ...defaults, city: { tour: true, traffic: 'off' } })
  assert.equal(tour.gaps, undefined)
})

test('the physics clock feeds the tower, including reverse circuits and exact finish-line timing', () => {
  const race = makeRace(circuitFor(0, true), 1)
  const [a, b] = race.cars
  const input = idleControls()
  const gas = { ...input, gas: true }
  stepRace(race, [gas, input])
  assert.equal(race.elapsed, 0)
  race.phase = 'racing'
  for (let i = 0; i < 240; i++) stepRace(race, [gas, input])
  assert.equal(gapLabel(race, a, b), '+2.00s')
  a.distance = race.circuit.length - 0.1
  b.distance = race.circuit.length - 0.6
  a.speed = b.speed = 45
  stepRace(race, [gas, gas])
  assert.ok(a.finish !== null && b.finish === null)
  stepRace(race, [gas, gas])
  assert.ok(b.finish !== null)
  const gap = gapToLeader(race, a, b)
  assert.equal(gap.value, b.finish - a.finish)
  assert.ok(gap.value > timeStep && gap.value < 2 * timeStep)
})
