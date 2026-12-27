// Optional long run. Keeping both player inputs neutral makes the traffic
// lap one or two parked cars on every circuit, including the grid straight.
import assert from 'node:assert/strict'
import { circuitFor, circuits } from '../src/game/circuit.ts'
import { idleControls, makeRace, stepRace } from '../src/game/race.ts'
import { type Weather, weatherNames } from '../src/game/setup.ts'
import { type Difficulty, defaults, difficulties, garage, type Rules } from '../src/game/vehicles.ts'

const option = (process.argv[2] ?? 'clear') as Weather | '--quick'
assert.ok(
  process.argv.length <= 3 && (option === '--quick' || Object.hasOwn(weatherNames, option)),
  'Use --quick, clear, rain, snow or showers',
)

function* fields(): Generator<Rules> {
  for (const difficulty of Object.keys(difficulties) as Difficulty[]) {
    // Keep both grids full in the shorter run. Exercise every weather
    // condition, including the grip transitions in a passing shower.
    if (option === '--quick') {
      for (const weather of Object.keys(weatherNames) as Weather[]) {
        const base = { ...defaults, difficulty, weather }
        yield { ...base, mode: 'solo', opponents: 5, vehicles: ['mustang', 'huracan'] }
        yield { ...base, mode: 'duel', duelOpponents: 4, vehicles: ['m4', 'formula'] }
      }
      continue
    }
    const base = { ...defaults, difficulty, weather: option }
    for (const first of garage) {
      for (const opponents of [1, 3, 5] as const) {
        yield { ...base, mode: 'solo', opponents, vehicles: [first, 'formula'] }
      }
      for (const second of garage)
        for (const duelOpponents of [2, 4] as const) {
          yield { ...base, mode: 'duel', duelOpponents, vehicles: [first, second] }
        }
    }
  }
}

const neutral = [idleControls(), idleControls()] as const
const started = performance.now()
let runs = 0,
  finishers = 0,
  completedLaps = 0
for (const circuit of circuits.flatMap((c) => [c, circuitFor(c.index, true)]))
  for (const laps of option === '--quick' ? [3] : [3, 5]) {
    for (const rules of fields()) {
      const r = makeRace(circuit, laps, rules)
      const ai = r.cars.slice(r.humans)
      const describe = () =>
        JSON.stringify({
          track: circuit.name,
          reversed: circuit.reversed,
          laps,
          rules,
          time: r.elapsed,
          cars: r.cars.map((c) => [c.id, c.distance, c.offset, c.speed]),
        })
      r.phase = 'racing'
      const lapBudget = Math.max(150, circuit.length / 16)
      while (r.elapsed < lapBudget * laps && ai.some((c) => c.finish === null)) {
        stepRace(r, neutral)
        for (const c of r.cars) {
          if (
            !Number.isFinite(c.distance + c.offset + c.speed + c.yaw + c.slip) ||
            Math.abs(c.offset) > circuit.vergeAt(c.distance, c.offset).wall
          )
            assert.fail(describe())
        }
      }
      for (const c of ai) {
        if (c.finish === null || c.lapTimes.length !== laps || c.lapTimes.some((t) => !(t > 0)))
          assert.fail(describe())
      }
      runs++
      finishers += ai.length
      completedLaps += ai.length * laps
    }
    console.log(
      `${circuit.name} · ${circuit.reversed ? '反向' : '正向'} · ${laps} 圈完成，累计 ${runs} 场，${finishers} 辆 AI 完赛`,
    )
  }
console.log(
  `AI 共完成 ${completedLaps} 圈，测试耗时 ${Math.round((performance.now() - started) / 1000)} 秒`,
)
