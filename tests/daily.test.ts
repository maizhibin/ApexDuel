import assert from 'node:assert/strict'
import { test } from 'node:test'
import { circuits } from '../src/game/circuit.ts'
import { dailyRace, readDaily } from '../src/game/daily.ts'
import { timeNames, weatherNames } from '../src/game/setup.ts'
import { type SharedRace, sharedGrid } from '../src/game/share.ts'
import { defaults, difficulties } from '../src/game/vehicles.ts'

const modes = ['solo', 'duel', 'trial'] as const
const day = 86_400_000
const midnight = Date.parse('2027-01-01T00:00:00+08:00')

test('only exact daily links resolve, changing at Beijing midnight regardless of local time', () => {
  assert.deepEqual(readDaily('#today', midnight), dailyRace('solo', midnight))
  for (const mode of modes) {
    const today = dailyRace(mode, midnight)
    assert.equal(today.rules.mode, mode)
    assert.deepEqual(readDaily(`#today/${mode}`, midnight + day - 1), today)
    assert.notEqual(dailyRace(mode, midnight - 1).circuit, today.circuit)
    assert.notEqual(dailyRace(mode, midnight + day).circuit, today.circuit)
  }
  for (const hash of [
    '',
    'today',
    '#today/',
    '#today/TRIAL',
    '#today/trial/',
    '#today/solo?x',
    '#today/duel\n',
    '#today/%73olo',
    '#today/cup',
  ]) {
    assert.equal(readDaily(hash, midnight), undefined)
  }
})

test('every sliding 26-day window covers all layouts twice with opposite directions and varied conditions', () => {
  const period = circuits.length * 2
  assert.equal(period, 26)
  for (const mode of modes) {
    const calendar: SharedRace[] = Array.from({ length: period * 3 }, (_, i) =>
      dailyRace(mode, midnight + i * day),
    )
    for (let start = 0; start < period * 2; start++) {
      const round = calendar.slice(start, start + period)
      assert.equal(new Set(round.map((r) => r.circuit)).size, period)
      assert.deepEqual(new Set(round.map((r) => r.rules.time)), new Set(Object.keys(timeNames)))
      assert.deepEqual(new Set(round.map((r) => r.rules.weather)), new Set(Object.keys(weatherNames)))
      const a: SharedRace = calendar[start]
      const b: SharedRace = calendar[start + period]
      assert.equal(a.circuit, b.circuit)
      assert.notDeepEqual([a.rules.time, a.rules.weather], [b.rules.time, b.rules.weather])
    }
  }
})

test('daily grids use legal fields, distinct tracks and keep vehicle and tuning choices local', () => {
  const local = { rules: defaults, raceLaps: 5 }
  const original = structuredClone(defaults)
  const duelCounts = new Set()
  const soloLevels = new Set()
  for (let i = -26; i < 365; i++) {
    const races = modes.map((mode) => dailyRace(mode, i * day))
    assert.equal(new Set(races.map((r) => r.circuit.index)).size, modes.length)
    for (const race of races) {
      const { rules, circuit, laps } = race
      assert.ok([1, 3].includes(laps))
      if (circuit.series === 'ring' || rules.mode === 'trial' || circuit.series === 'city')
        assert.equal(laps, 1)
      if (circuit.series === 'city' && rules.mode !== 'trial')
        assert.deepEqual(rules.city, { traffic: 'normal', tour: false })
      const grid = sharedGrid(local, race)
      assert.equal(grid.rules.setup, defaults.setup)
      assert.equal(grid.rules.vehicles, defaults.vehicles)
      if (rules.mode === 'trial') {
        assert.deepEqual(Object.keys(rules).sort(), ['mode', 'time', 'weather'])
        assert.equal(grid.laps, local.raceLaps)
      } else if (rules.mode === 'duel') {
        assert.equal(rules.opponents, undefined)
        assert.ok([0, 2, 4].includes(rules.duelOpponents ?? -1))
        duelCounts.add(rules.duelOpponents)
        if (!rules.duelOpponents) assert.ok(!('difficulty' in rules))
        else assert.ok(rules.difficulty && rules.difficulty in difficulties)
      } else {
        assert.equal(rules.duelOpponents, undefined)
        assert.ok([1, 3, 5].includes(rules.opponents ?? 0))
        soloLevels.add(rules.difficulty)
      }
    }
  }
  assert.deepEqual(duelCounts, new Set([0, 2, 4]))
  assert.deepEqual(soloLevels, new Set(Object.keys(difficulties)))
  assert.deepEqual(defaults, original)
})
