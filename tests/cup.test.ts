import assert from 'node:assert/strict'
import { test } from 'node:test'
import { circuits } from '../src/game/circuit.ts'
import {
  allCups,
  awards,
  type Championship,
  calendar,
  championshipTable,
  cupKey,
  enterCup,
  finished,
  isCup,
  scoreRound,
  stageSetup,
} from '../src/game/cup.ts'
import { makeRace } from '../src/game/race.ts'
import { defaults, type Rules } from '../src/game/vehicles.ts'
import { cupBook } from '../src/ui/cup-book.ts'

const garage: Rules = {
  ...defaults,
  mode: 'trial',
  vehicles: ['orion', 'formula'],
  time: 'night',
  weather: 'snow',
}
const choice = { id: 'rookie', mode: 'duel', difficulty: 'hard' } as const
const podium = [0, 1, 2, 3, 4, 5]
const swapped = [1, 0, 3, 2, 5, 4]

function round(cup: Championship) {
  const { circuit, laps, rules } = stageSetup(cup, garage)
  return makeRace(circuit, laps, rules, undefined, cup.lineUp)
}
function finish(cup: Championship, order: number[]) {
  const race = round(cup)
  race.phase = 'finished'
  for (const [i, id] of order.entries()) {
    const car = race.cars[id]
    car.finish = i < 4 ? 60 + i : null
    car.distance = race.circuit.length - i * 50
  }
  return scoreRound(cup, race)
}

test('a cup stages six stable cars in solo or split without overwriting the player grid', () => {
  const original = structuredClone(garage)
  const routes = new Set<number>()
  for (const id of allCups) {
    for (const mode of ['solo', 'duel'] as const) {
      let cup = enterCup({ id, mode, difficulty: 'normal' }, garage)
      const models = [...cup.lineUp]
      assert.equal(models.length, 6)
      assert.ok(isCup(cup))
      assert.equal(calendar[id].stages.length, 3)
      for (const stage of calendar[id].stages) {
        routes.add(stage.route)
        const race = round(cup)
        assert.equal(race.trial, undefined)
        assert.equal(race.laps, 1)
        assert.equal(race.humans, mode === 'solo' ? 1 : 2)
        assert.equal(race.rules.weather, stage.weather)
        assert.equal(race.rules.time, stage.time)
        assert.equal(race.circuit.reversed, stage.reversed)
        assert.equal(race.circuit.name, circuits[stage.route].name)
        assert.deepEqual(
          race.cars.map((c) => c.model),
          models,
        )
        assert.deepEqual(stageSetup(cup, defaults).rules.vehicles[0], garage.vehicles[0])
        cup = finish(cup, podium)
        assert.ok(isCup(cup))
      }
      assert.ok(finished(cup))
      assert.deepEqual(cup.best, mode === 'solo' ? [1] : [1, 2])
      assert.equal(championshipTable(cup)[0].points, 30)
      assert.throws(() => stageSetup(cup, garage))
    }
  }
  // The original four calendars keep their track IDs as free race venues grow.
  assert.deepEqual(
    [...routes].sort((a, b) => a - b),
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
  )
  assert.deepEqual(garage, original)
})

test('finish order, remaining distance and countback break points ties deterministically', () => {
  const first = finish(enterCup(choice, garage), podium)
  assert.deepEqual(
    championshipTable(first).map((row) => row.points),
    awards,
  )
  const equal = finish(first, swapped)
  assert.deepEqual(
    championshipTable(equal).map((row) => row.id),
    swapped,
  )
  const cup = finish(equal, [2, 3, 4, 5, 1, 0])
  assert.deepEqual(cup.best, [2, 1])
  assert.deepEqual(cup.rounds, [podium, swapped, [2, 3, 4, 5, 1, 0]])
  const rerun = enterCup(choice, garage, cup)
  assert.deepEqual(rerun.best, cup.best)
  assert.deepEqual(rerun.rounds, [])
  const win = finish(finish(finish(rerun, podium), podium), podium)
  assert.deepEqual(win.best, [1, 1])
  // A win and a fifth place tie a second and third on 12 points.
  const wins = finish(first, [2, 3, 1, 4, 0, 5])
  const top = championshipTable(wins)
  assert.equal(top.find((r) => r.id === 0)?.points, top.find((r) => r.id === 1)?.points)
  assert.ok(top.findIndex((r) => r.id === 0) < top.findIndex((r) => r.id === 1))
})

test('a restart, a mismatched roster or a second finish event cannot award points', () => {
  const cup = enterCup(choice, garage)
  const race = round(cup)
  assert.equal(scoreRound(cup, race), cup)
  race.phase = 'finished'
  const scored = scoreRound(cup, race)
  assert.equal(scored.rounds.length, 1)
  assert.equal(scoreRound(scored, race), scored)
  race.cars[0].model = 'm4'
  assert.equal(scoreRound(cup, race), cup)
  assert.equal(cup.rounds.length, 0)
})

test('save slots separate player counts, events and difficulty, with no mid-round resume', () => {
  const values = new Map<string, string>()
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value)
    },
  }
  const cup = finish(enterCup(choice, garage), swapped)
  cupBook(defaults, storage).save(cup)
  const resume = cupBook(garage, storage)
  assert.deepEqual(resume.find(), cup)
  assert.equal(resume.find({ ...choice, id: 'alpine' }), undefined)
  assert.equal(resume.find({ ...choice, mode: 'solo' }), undefined)
  assert.equal(resume.find({ ...choice, difficulty: 'easy' }), undefined)
  assert.equal(round(resume.find() as Championship).circuit.name, circuits[0].name)
  const key = `apex.cup.v1.${cupKey(cup)}`
  for (const invalid of [
    { ...cup, lineUp: ['__proto__', ...cup.lineUp.slice(1)] },
    { ...cup, rounds: [[1, 1, 2, 3, 4, 5]] },
    { ...cup, rounds: [[0, 1, 2, 3, 4, 6]] },
    { ...cup, id: 'constructor' },
    { ...cup, mode: 'solo' },
    { ...cup, best: [23, 1] },
  ]) {
    values.set(key, JSON.stringify(invalid))
    assert.equal(cupBook(garage, storage).find(choice), undefined)
  }
  values.set(key, '{')
  assert.equal(cupBook(garage, storage).find(choice), undefined)
  const fail = () => {
    throw Error('storage denied')
  }
  const local = cupBook(garage, { getItem: fail, setItem: fail })
  local.save(cup)
  assert.equal(local.saved, false)
  assert.deepEqual(local.find(), cup)
})
