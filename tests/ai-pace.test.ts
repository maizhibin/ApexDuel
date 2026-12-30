import assert from 'node:assert/strict'
import { test } from 'node:test'
import { makeAI } from '../src/game/ai.ts'
import { adaptivePace } from '../src/game/ai-pace.ts'
import { circuitFor, circuits } from '../src/game/circuit.ts'
import { gapToLeader } from '../src/game/gaps.ts'
import { referenceLap } from '../src/game/medals.ts'
import { type Car, idleControls, makeRace, type Race, stepRace, timeStep } from '../src/game/race.ts'
import { factory, type Weather, weatherNames } from '../src/game/setup.ts'
import {
  type Difficulty,
  defaults,
  garage,
  isGT,
  type Rules,
  startingField,
  vehicles,
} from '../src/game/vehicles.ts'
import { stepFullField } from './field-run.ts'

const idle = [idleControls(), idleControls()] as const

function pair(start = 0) {
  const [player, rival] = makeRace(circuits[0], 1).cars
  const read = adaptivePace(player, 0, 5000)
  player.distance = rival.distance = start
  player.speed = rival.speed = 40
  const initial = read(rival, timeStep)
  let pace = initial
  function advance(seconds: number, a: number, b: number) {
    for (let i = 0; i < Math.round(seconds / timeStep); i++) {
      player.distance += a * timeStep
      rival.distance += b * timeStep
      player.speed = a
      rival.speed = b
      const next = read(rival, timeStep)
      assert.ok(next >= 0.26 && next <= 1)
      assert.ok(Math.abs(next - pace) <= 0.05 * timeStep + 1e-12)
      pace = next
    }
    return pace
  }
  return { player, rival, advance, initial }
}

test('a rival learns from repeated clean splits, stays within the Pro plan and commits to the sprint', () => {
  const quick = pair()
  assert.equal(quick.advance(1.5, 60, 40), quick.initial)
  assert.ok(quick.advance(10, 60, 40) > 0.999)
  const steady = pair()
  assert.ok(steady.advance(15, 20, 40) < steady.initial - 0.15)
  steady.rival.distance = 4840
  const locked = steady.advance(0.1, 60, 20)
  assert.equal(steady.advance(5, 60, 20), locked)
})

test('parking, backing up, shortcuts, spins, impacts and off-track excursions invalidate a split', () => {
  for (const fault of [{ jolt: 0.8 }, { dirt: 0.9 }, { yaw: Math.PI }]) {
    const { player, advance, initial } = pair()
    Object.assign(player, fault)
    assert.equal(advance(16, 14, 50), initial)
  }
  const { player, advance, initial } = pair()
  assert.equal(advance(10, 0, 40), initial)
  assert.equal(advance(10, -5, 40), initial)
  player.distance = 800
  assert.equal(advance(2, 20, 40), initial)
  // A contact interrupts the run of clean splits.
  const delayed = pair(880)
  delayed.advance(1.5, 40, 40)
  delayed.player.jolt = 0.7
  delayed.advance(1.5, 18, 40)
  delayed.player.jolt = 0
  assert.equal(delayed.advance(3, 40, 40), delayed.initial)
})

test('a single slow split does not outweigh two normal ones or act like a time gap', () => {
  // The player takes one extra second for the middle 44 m, keeping the
  // exact same pace as the control over the other two sections.
  const baseline = pair(880)
  const slower = pair(880)
  for (const run of [baseline, slower]) run.advance(2, 22, 22)
  baseline.advance(3, 22, 22)
  slower.advance(3, 44 / 3, 22)
  const clean = baseline.advance(2.1, 22, 22)
  const outlier = slower.advance(2.1, 22, 22)
  assert.ok(slower.rival.distance - slower.player.distance > 21)
  assert.ok(Math.abs(clean - outlier) < 0.01)
})

test('timing samples cannot leak across a long stop or a reused slot on another lap', () => {
  const { player, rival, advance, initial } = pair()
  assert.equal(advance(34, 0, 50), initial)
  assert.equal(advance(20, 20, 30), initial)
  // On returning to the pack, ignore the skipped road and wait for fresh splits.
  player.distance = rival.distance
  assert.equal(advance(2, 40, 40), initial)
  assert.ok(advance(7, 60, 40) > initial)
})

test('a stationary player does not hold the adaptive field or end the race', () => {
  const race = makeRace(circuits[1], 1, {
    ...defaults,
    mode: 'solo',
    opponents: 5,
    difficulty: 'adaptive',
  })
  race.phase = 'racing'
  const rivals = race.cars.slice(1)
  const specs = rivals.map((car) => car.spec)
  while (race.elapsed < 90 && rivals.some((car) => car.finish === null)) stepRace(race, idle)
  assert.equal(race.phase, 'racing')
  assert.equal(race.cars[0].finish, null)
  for (const [index, car] of rivals.entries()) {
    assert.equal(car.spec, specs[index])
    assert.ok(car.finish && car.finish < 90)
  }
  assert.equal(new Set(rivals.map((car) => car.finish)).size, rivals.length)
})

test('split-screen rivals match an explicit engine upgrade only in their own column on the grid', () => {
  for (const difficulty of ['easy', 'normal', 'adaptive', 'hard'] as const) {
    const race = makeRace(circuits[0], 1, {
      ...defaults,
      mode: 'duel',
      difficulty,
      duelOpponents: 4,
      vehicles: ['m4', 'formula'],
      setup: [
        { ...factory(), maximum: 360 },
        { ...factory(), maximum: 210 },
      ],
    })
    for (const car of race.cars.slice(2)) {
      const match = car.id % 2 === 0 && (difficulty === 'hard' || difficulty === 'adaptive')
      assert.equal(car.spec.top, match ? 100 : vehicles[car.model].top)
      assert.equal(car.spec.grip, vehicles[car.model].grip)
    }
  }
})

function withinReach(race: Race, player: Car, car: Car) {
  const gap =
    player.distance > car.distance ? gapToLeader(race, player, car) : gapToLeader(race, car, player)
  return gap.unit === 's' && gap.value < 1.5
}

test('swapping a novice and expert in split-screen still gives each a rival from their column', () => {
  for (const novice of [0, 1]) {
    const race = makeRace(
      circuits[0],
      1,
      {
        ...defaults,
        mode: 'duel',
        difficulty: 'adaptive',
        duelOpponents: 4,
        vehicles: ['m4', 'm4'],
      },
      undefined,
      ['m4', 'm4', 'm4', 'm4', 'm4', 'm4'],
    )
    const players = race.cars.slice(0, 2)
    const close = [0, 0]
    for (const car of players)
      race.brains[car.id] = makeAI(race.circuit, car, novice === car.id ? 'easy' : 'hard', 0)
    race.phase = 'racing'
    for (let tick = 0; tick < 45 / timeStep; tick++) {
      stepRace(race, idle)
      if (tick % 60 || race.elapsed < 10) continue
      for (const p of players) {
        if (race.cars.slice(2).some((car) => car.id % 2 === p.id && withinReach(race, p, car)))
          close[p.id]++
      }
    }
    assert.ok(players[1 - novice].distance > players[novice].distance + 250)
    assert.ok(
      close.every((ticks) => ticks > 50),
      JSON.stringify(close),
    )
  }
})

const skills = ['easy', 'normal', 'reference', 'hard'] as const

// The P1 slot uses a repeatable control policy, with normal race contacts,
// slipstream, weather, timing and physics for the entire grid.
function raceAgainst(
  skill: (typeof skills)[number],
  difficulty: Difficulty,
  track = circuits[0],
  weather: Weather = 'clear',
  laps = 1,
  opponents: Rules['opponents'] = 3,
) {
  const model = track.series === 'f1' ? 'formula' : 'm4'
  const race = makeRace(track, laps, {
    ...defaults,
    mode: 'solo',
    opponents,
    difficulty,
    weather,
    vehicles: [model, model],
  })
  const [player, ...rivals] = race.cars
  race.brains[0] = makeAI(race.circuit, player, skill, 0, race.traffic)
  race.phase = 'racing'
  let samples = 0
  let close = 0
  let tick = 0
  // Measure the entire lap even if P1 trails by more than the normal
  // 30-second finish window. A finished race stops advancing its clock.
  while (race.phase === 'racing' && !player.finish && race.elapsed < (track.length * laps) / 10) {
    stepFullField(race)
    if (player.distance < 50 || ++tick % 60) continue
    samples++
    if (rivals.some((car) => withinReach(race, player, car))) close++
  }
  const time = player.finish
  assert.ok(time, `${track.name}, ${skill} vs ${difficulty}, ${weather}`)
  const won = rivals.every((rival) => rival.finish === null || time <= rival.finish)
  return { fraction: close / samples, time, won }
}

test('the pace report finishes a lap even when P1 would miss the finish window', () => {
  const ring = circuits.find((track) => track.series === 'ring')
  assert.ok(ring)
  const run = raceAgainst('easy', 'normal', ring)
  assert.ok(run.time > 0 && run.fraction >= 0 && run.fraction <= 1)
  assert.equal(run.won, false)
})

test('a lone GT challenger qualifies for this route and stays competitive over three laps', () => {
  const candidates = garage.filter(isGT).filter((model) => model !== 'm4')
  for (const track of [circuits[0], circuitFor(7, true)]) {
    for (const weather of ['rain', 'clear'] as const) {
      const target = referenceLap(track, 'm4', weather) * 0.99
      const gap = (model: Rules['vehicles'][0]) => Math.abs(referenceLap(track, model, weather) - target)
      for (const difficulty of ['easy', 'normal', 'adaptive', 'hard'] as const) {
        const [, rival] = startingField(
          { ...defaults, mode: 'solo', opponents: 1, difficulty, weather },
          track,
        )
        if (difficulty === 'normal' || difficulty === 'easy') assert.equal(rival, 'amg')
        else assert.equal(gap(rival), Math.min(...candidates.map(gap)))
      }
    }
  }
  const run = raceAgainst('hard', 'adaptive', circuits[0], 'clear', 3, 1)
  assert.ok(run.fraction > 0.8, JSON.stringify(run))
})

test('both introductory and expert scripted drivers spend more time racing a nearby opponent', () => {
  for (const skill of ['easy', 'hard'] as const) {
    const fixed = raceAgainst(skill, 'normal').fraction
    const result = raceAgainst(skill, 'adaptive')
    assert.ok(
      result.fraction > 0.7 && result.fraction > fixed + 0.25,
      JSON.stringify({ skill, fixed, result }),
    )
    assert.deepEqual(raceAgainst(skill, 'adaptive'), result)
  }
})

test('Pro beats the frozen medal driver on dry and wet flying laps with identical hardware', () => {
  for (const [index, model, weather] of [
    [4, 'formula', 'clear'],
    [7, 'm4', 'rain'],
  ] as const) {
    const track = circuits[index]
    function lap(level: 'hard' | 'reference') {
      const race = makeRace(track, 2, { ...defaults, mode: 'solo', weather }, undefined, [model])
      const car = race.cars[0]
      race.brains[0] = makeAI(track, car, level, 0)
      race.phase = 'racing'
      while (!car.finish && race.elapsed < track.length / 10) {
        stepRace(race, idle)
        assert.equal(car.jolt, 0)
      }
      assert.ok(car.finish)
      return car.lapTimes[1]
    }
    assert.ok(lap('hard') < 0.98 * lap('reference'))
  }
})

test('Pro keeps enough braking for the chicane while changing lanes in a full Formula grid', () => {
  const race = makeRace(circuits[3], 1, {
    ...defaults,
    mode: 'solo',
    opponents: 5,
    vehicles: ['formula', 'formula'],
    difficulty: 'hard',
  })
  const rivals = race.cars.slice(1)
  race.phase = 'racing'
  while (race.elapsed < 120 && rivals.some((car) => !car.finish)) {
    stepRace(race, idle)
    for (const car of rivals) assert.ok(car.jolt < 0.25)
  }
  assert.ok(rivals.every((car) => car.finish))
})

if (process.env.APEX_PACE_REPORT === '1')
  test('pace comparison across all forward layouts and weather presets', () => {
    for (const skill of skills)
      for (const difficulty of ['normal', 'adaptive'] as const) {
        let races = 0,
          total = 0,
          wins = 0
        for (const track of circuits)
          for (const weather of Object.keys(weatherNames) as Weather[]) {
            const run = raceAgainst(skill, difficulty, track, weather)
            races++
            total += run.fraction
            wins += Number(run.won)
          }
        console.log({ skill, difficulty, races, wins, closePercent: ((100 * total) / races).toFixed(1) })
      }
  })
