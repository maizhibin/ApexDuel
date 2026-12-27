import assert from 'node:assert/strict'
import { test } from 'node:test'
import { makeAI } from '../src/game/ai.ts'
import { circuitFor, circuits } from '../src/game/circuit.ts'
import { liveMedal, trialMedals } from '../src/game/medals.ts'
import { formatTime, idleControls, makeRace, stepRace } from '../src/game/race.ts'
import { weatherNames } from '../src/game/setup.ts'
import { referenceModels, referenceTimes, referenceWeather } from '../src/game/trial-references.ts'
import { defaults, garage, type Rules } from '../src/game/vehicles.ts'
import { trialPanel } from '../src/ui/trial-panel.ts'

const trial: Rules = { ...defaults, mode: 'trial' }

test('every car has attainable, ordered goals for each weather and direction', () => {
  assert.deepEqual(referenceModels, garage)
  assert.deepEqual(referenceWeather, Object.keys(weatherNames))
  assert.equal(referenceTimes.length, circuits.length * 2)
  for (const route of circuits)
    for (const reversed of [false, true]) {
      const c = circuitFor(route.index, reversed)
      const row = referenceTimes[c.index * 2 + Number(reversed)]
      assert.equal(row.length, garage.length)
      for (const [i, model] of garage.entries()) {
        assert.equal(row[i].length, referenceWeather.length)
        for (const [j, weather] of referenceWeather.entries()) {
          const ms: number = row[i][j]
          assert.ok(Number.isInteger(ms) && ms > c.length * 10 && ms < c.length * 100)
          const medals = trialMedals(c, { ...trial, weather, vehicles: [model, model] }, ms / 1000)
          assert.equal(medals.earned?.id, 'gold')
          assert.deepEqual(
            medals.targets.map((t) => t.ms),
            [112, 130, 160].map((p) => Math.round((ms * p) / 100)),
          )
        }
      }
    }
})

test('a new driver chases gold, ties count at the displayed millisecond and a miss targets the next medal', () => {
  const c = circuits[0]
  const empty = trialMedals(c, trial)
  assert.equal(empty.earned, undefined)
  assert.equal(empty.next?.id, 'gold')
  assert.equal(liveMedal(empty.targets, 0)?.id, 'gold')
  assert.equal(empty.gap, undefined)
  for (const [i, t] of empty.targets.entries()) {
    const equal = (t.ms + 0.49) / 1000
    assert.equal(formatTime(equal), formatTime(t.ms / 1000))
    const earned = trialMedals(c, trial, equal)
    assert.equal(earned.earned?.id, t.id)
    assert.equal(liveMedal(empty.targets, equal)?.id, t.id)
    assert.equal(liveMedal(empty.targets, (t.ms + 0.51) / 1000)?.id, empty.targets[i + 1]?.id)
    assert.equal(earned.next?.id, empty.targets[i - 1]?.id)
    const missed = trialMedals(c, trial, (t.ms + 0.51) / 1000)
    assert.equal(missed.earned?.id, empty.targets[i + 1]?.id)
    assert.equal(missed.next?.id, t.id)
    assert.equal(missed.gap, 1)
  }
})

test('tuning, difficulty and lighting cannot relax targets', () => {
  const c = circuits[0]
  const tuned: Rules = {
    ...trial,
    time: 'night',
    difficulty: 'easy',
    setup: [
      { ...trial.setup[0], maximum: 80, tyre: 'drift', manual: true, abs: false, tcs: false },
      trial.setup[1],
    ],
  }
  assert.deepEqual(trialMedals(c, trial), trialMedals(c, tuned))
})

test('existing records earn medals without a ghost or new fields, a slower result has its own award', () => {
  const c = circuits[1]
  const [gold, , bronze] = trialMedals(c, trial).targets
  const lap = (ms: number) => ({
    time: ms / 1000,
    speed: 201,
    clean: false,
    splits: [11, 20, ms / 1000],
  })
  const best = Object.freeze(lap(gold.ms))
  const race = makeRace(c, 1, trial, best)
  assert.ok(race.trial)
  assert.match(trialPanel(race, ''), /已获金牌/)
  race.phase = 'finished'
  race.trial.result = lap(bronze.ms)
  assert.match(trialPanel(race, ''), /最快圈铜牌/)
  assert.equal(race.trial.best, best)
})

test('representative standing starts still match the reference table', () => {
  const inputs = [idleControls(), idleControls()] as const
  for (const [index, reversed, model, weather] of [
    [0, false, 'm4', 'clear'],
    [3, true, 'm4', 'clear'],
    [4, false, 'huracan', 'rain'],
    [5, false, 'nova', 'showers'],
    [6, true, 'formula', 'snow'],
    [11, true, 'nova', 'showers'],
    [7, true, 'formula', 'snow'],
    [12, false, 'm4', 'rain'],
    [12, true, 'orion', 'showers'],
  ] as const) {
    const c = circuitFor(index, reversed)
    // A saved free-drive setup must never add traffic to a timed lap.
    const r = makeRace(c, 1, {
      ...trial,
      weather,
      vehicles: [model, model],
      city: { tour: true, traffic: 'heavy' },
    })
    assert.equal(r.tour, false)
    assert.equal(r.traffic.length, 0)
    assert.equal(r.cars.length, 1)
    const car = r.cars[0]
    r.brains[0] = makeAI(c, car.spec, 'hard', 0, car.offset)
    r.phase = 'racing'
    while (!r.trial?.completed && r.elapsed < c.length / 14) stepRace(r, inputs)
    assert.ok(r.trial?.result?.clean)
    const row = referenceTimes[index * 2 + Number(reversed)]
    assert.equal(
      Math.round(r.trial.result.time * 1000),
      row[garage.indexOf(model)][referenceWeather.indexOf(weather)],
    )
  }
})
