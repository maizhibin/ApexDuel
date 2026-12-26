// Optional long run. Keeping both player inputs neutral makes the traffic
// lap one or two parked cars on every circuit, including the grid straight.
import assert from 'node:assert/strict'
import { barrier, circuits } from '../src/game/circuit.ts'
import { idleControls, makeRace, stepRace } from '../src/game/race.ts'
import { type Weather, weatherNames } from '../src/game/setup.ts'
import { defaults, garage, type Rules } from '../src/game/vehicles.ts'

function* fields(): Generator<Rules> {
  for (const difficulty of ['easy', 'normal', 'hard'] as const)
    for (const first of garage) {
      for (const opponents of [1, 3, 5] as const) {
        yield { ...defaults, mode: 'solo', difficulty, opponents, vehicles: [first, 'formula'] }
      }
      for (const second of garage)
        for (const duelOpponents of [2, 4] as const) {
          yield { ...defaults, mode: 'duel', difficulty, duelOpponents, vehicles: [first, second] }
        }
    }
}

const neutral = [idleControls(), idleControls()] as const
const weather = (process.argv[2] ?? 'clear') as Weather
assert.ok(Object.hasOwn(weatherNames, weather), 'Use clear, rain, snow or showers')
let runs = 0,
  finishers = 0
for (const circuit of circuits)
  for (const laps of [3, 5]) {
    for (const rules of fields()) {
      const r = makeRace(circuit, laps, { ...rules, weather })
      const ai = r.cars.slice(r.humans)
      const describe = () =>
        JSON.stringify({
          track: circuit.name,
          weather,
          laps,
          rules,
          time: r.elapsed,
          cars: r.cars.map((c) => [c.id, c.distance, c.offset, c.speed]),
        })
      r.phase = 'racing'
      while (r.elapsed < 150 * laps && ai.some((c) => c.finish === null)) {
        stepRace(r, neutral)
        for (const c of r.cars) {
          if (
            !Number.isFinite(c.distance + c.offset + c.speed + c.yaw + c.slip) ||
            Math.abs(c.offset) > barrier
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
    }
    console.log(`${circuit.name} · ${laps} 圈完成，累计 ${runs} 场，${finishers} 辆 AI 完赛`)
  }
