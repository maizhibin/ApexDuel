import assert from 'node:assert/strict'
import { test } from 'node:test'
import { circuitFor, circuits, grid } from '../src/game/circuit.ts'
import { idleControls, makeRace, stepRace, timeStep } from '../src/game/race.ts'
import {
  advanceTrial,
  createTrial,
  ghostPose,
  isRecord,
  type RecordLap,
  timeDelta,
  trialKey,
} from '../src/game/trial.ts'
import { defaults, type Rules } from '../src/game/vehicles.ts'
import { recordBook } from '../src/ui/records.ts'

const settings: Rules = { ...defaults, mode: 'trial' }
const course = circuits[1]
const fixed = (time: number): RecordLap => ({
  time,
  clean: true,
  speed: 240,
  splits: [time / 3, (2 * time) / 3, time],
})
const approx = (a: number, b: number, tol = 0.00001) => assert.ok(Math.abs(a - b) < tol, `${a} ≠ ${b}`)
function lap(record?: RecordLap) {
  const race = makeRace(course, 5, settings, record)
  race.phase = 'racing'
  const controls = [{ ...idleControls(), gas: true }, idleControls()] as const
  for (let i = 0; i < 95 / timeStep && !race.cars[0].finish; i++) stepRace(race, controls)
  assert.equal(race.phase, 'finished')
  assert.ok(race.trial?.result)
  return race
}

test('a standing lap uses its own grid and session, no opponent contact or slipstream', () => {
  const race = lap()
  const data = race.trial
  assert.ok(data?.result)
  assert.ok(isRecord(data))
  assert.deepEqual([race.laps, race.raceLaps, race.humans, race.cars.length], [1, 5, 1, 1])
  assert.equal(race.cars[0].finish, data.result.time)
  assert.ok(data.result.trace)
  assert.equal(data.result.splits.length, 3)
  assert.equal(data.result.splits[2], data.result.time)
  assert.ok(data.result.speed > 100)
  const rematch = lap(data.result)
  assert.ok(rematch.trial?.reference)
  assert.equal(rematch.cars[0].finish, race.cars[0].finish)
  assert.deepEqual(rematch.trial.recording, data.recording)
  assert.equal(rematch.cars[0].draft, 0)
  assert.ok(!isRecord(rematch.trial))
  assert.equal(rematch.trial.result?.trace, undefined)
  assert.equal(makeRace(course, race.raceLaps).trial, undefined)
})

test('a packed lap restores the actual path, steering and braking and same-distance delta', () => {
  const { trial, cars } = lap()
  assert.ok(trial?.result)
  const restored = createTrial(cars[0], course.length, trial.result)
  assert.equal(ghostPose(restored, 0)?.distance, grid)
  assert.equal(ghostPose(restored, trial.result.time), undefined)
  assert.equal(ghostPose(restored, -1), undefined)
  for (const [i, s] of trial.recording.slice(1, -1).entries()) {
    const t = (i + 1) / 12
    const p = ghostPose(restored, t)
    assert.ok(p)
    approx(p.offset, s.offset, 0.006)
    approx(p.distance, s.distance, 0.011)
    approx(p.rack, s.rack, 0.0061)
    approx(p.yaw, s.yaw, 0.0024)
    assert.equal(p.braking, s.braking)
    if (t > 1 && s.distance === s.progress)
      approx(timeDelta(restored, s.distance, t + 0.25) ?? 0, 0.25, 0.003)
  }
  approx(timeDelta(restored, course.length, trial.result.time - 0.5) ?? 0, -0.5, 0.001)
  assert.equal(
    createTrial(cars[0], course.length, { ...trial.result, trace: 'malformed%' }).reference,
    undefined,
  )
  assert.equal(createTrial(cars[0], course.length + 10, trial.result).reference, undefined)
})

test('sector timing interpolates first forward crossings and preserves the path during a reversal', () => {
  const car = makeRace(course, 3, settings).cars[0]
  car.distance = 0
  const timing = createTrial(car, 9)
  const dt = 1 / 12
  for (const [i, d] of [2, 4, 2, 4, 7, 9].entries()) {
    const before = car.distance
    car.distance = d
    car.rack = 0.52
    car.yaw = -0.32
    car.braking = i === 2
    if (i === 2) car.dirt = 0.6
    if (i === 5) car.finish = 5.75 * dt
    advanceTrial(timing, car, before, i * dt, dt)
  }
  const lap = timing.result
  assert.ok(lap)
  assert.equal(lap.clean, false)
  assert.equal(lap.splits.length, 3)
  approx(lap.splits[0], 1.5 * dt)
  approx(lap.splits[1], (4 + 2 / 3) * dt)
  approx(lap.splits[2], 5.75 * dt)
  const next = createTrial(car, 9, lap)
  assert.equal(ghostPose(next, dt * 3)?.braking, true)
  approx(ghostPose(next, dt * 3.5)?.distance ?? 0, 3)
  approx(ghostPose(next, dt * 5.375)?.distance ?? 0, 8)
  approx(timeDelta(next, 3, dt * 3.5) ?? 0, 2 * dt)
})

test('record keys separate location, direction, model, weather and light while allowing retuning', () => {
  const keys = new Set([
    trialKey(course, settings),
    trialKey(circuits[0], settings),
    trialKey(circuitFor(course.index, true), settings),
    trialKey(course, { ...settings, time: 'night' }),
    trialKey(course, { ...settings, weather: 'rain' }),
    trialKey(course, { ...settings, vehicles: ['formula', 'm4'] }),
    trialKey(course, { ...settings, setup: [{ ...settings.setup[0], lock: 40 }, settings.setup[1]] }),
  ])
  assert.equal(keys.size, 6)
})

function storage(max = Infinity) {
  const db = new Map<string, string>()
  return {
    getItem: (k: string) => db.get(k) ?? null,
    setItem(k: string, v: string) {
      if (v.length > max) throw new Error('full')
      db.set(k, v)
    },
  }
}

test('local records reject worse runs, ignore corrupted entries and bound trace space separately', () => {
  const db = storage()
  db.setItem('apex.trials.v1', JSON.stringify([null, { ...fixed(70), key: 'foo', splits: [9, 1, 70] }]))
  const book = recordBook(db)
  assert.equal(book.find('foo'), undefined)
  book.show(false)
  assert.equal(recordBook(db).visible, false)
  const other = recordBook(db)
  other.find('a')
  for (let i = 0; i < 7; i++) {
    assert.ok(book.save(String(i), { ...fixed(40 + i), trace: 'x'.repeat(190000) }))
  }
  assert.equal(other.save('0', fixed(65)), false)
  assert.equal(other.save('0', fixed(39.9999)), false)
  assert.ok(other.save('new', fixed(44)))
  const saved = recordBook(db)
  assert.equal(saved.find('0')?.time, 40)
  assert.equal(saved.find('0')?.trace, undefined)
  assert.equal(saved.find('6')?.trace?.length, 190000)
  assert.ok(saved.save('0', fixed(39)))
  assert.equal(recordBook(db).find('0')?.time, 39)
})

test('a full store saves just times if possible and denied storage keeps session records', () => {
  const compact = storage(300)
  const row = { ...fixed(90), trace: 'g'.repeat(510) }
  assert.equal(recordBook(compact).save('a', row), true)
  assert.deepEqual(recordBook(compact).find('a')?.splits, row.splits)
  assert.equal(recordBook(compact).find('a')?.trace, undefined)
  const denied = recordBook({
    getItem() {
      throw new Error('denied')
    },
    setItem() {
      throw new Error('denied')
    },
  })
  denied.show(false)
  assert.equal(denied.visible, false)
  assert.equal(denied.save('a', row), false)
  assert.equal(denied.find('a')?.time, row.time)
})
