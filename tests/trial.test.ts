import assert from 'node:assert/strict'
import { test } from 'node:test'
import { makeAI } from '../src/game/ai.ts'
import { circuitFor, circuits, grid } from '../src/game/circuit.ts'
import { idleControls, makeRace, stepRace, timeStep } from '../src/game/race.ts'
import {
  advanceTrial,
  createTrial,
  ghostPose,
  isRecord,
  type RecordLap,
  timeDelta,
  timeGap,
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
  const car = race.cars[0]
  race.brains[0] = makeAI(course, car, 'normal', 0)
  const controls = [idleControls(), idleControls()] as const
  for (let i = 0; i < 95 / timeStep && !race.trial?.completed; i++) stepRace(race, controls)
  assert.equal(race.phase, 'racing')
  assert.ok(race.trial?.result)
  return race
}

test('a standing lap uses its own grid and session, no opponent contact or slipstream', () => {
  const race = lap()
  const data = race.trial
  assert.ok(data?.result)
  assert.ok(isRecord(data))
  assert.deepEqual([race.laps, race.raceLaps, race.humans, race.cars.length], [Infinity, 5, 1, 1])
  assert.equal(race.cars[0].finish, null)
  assert.equal(race.cars[0].lastCrossing, data.result.time)
  assert.ok(data.result.trace)
  assert.equal(data.result.splits.length, 3)
  assert.equal(data.result.splits[2], data.result.time)
  assert.ok(data.result.speed > 100)
  const rematch = lap(data.result)
  assert.ok(rematch.trial?.reference)
  assert.equal(rematch.cars[0].lastCrossing, race.cars[0].lastCrossing)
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
  assert.ok(trial.reference)
  for (const [i, s] of trial.reference.slice(1, -1).entries()) {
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
    if (i === 5) car.distance = 7 + 2 / 0.75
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
  approx(timing.lapStart, 5.75 * dt)
  assert.equal(timing.recording[0].distance, 0)
  approx(timeDelta(next, 3, dt * 3.5) ?? 0, 2 * dt)
})

test('lap and sector ghosts retain turns through π and negative distances after a reload', () => {
  const car = makeRace(course, 3, settings).cars[0]
  car.distance = 0
  const timing = createTrial(car, 9)
  const dt = 1 / 12
  const path = [1, -1, -2, 0, 3, 2, 6, 9]
  for (const [i, distance] of path.entries()) {
    const before = car.distance
    car.distance = distance
    car.yaw = (i + 1) * 1.4
    advanceTrial(timing, car, before, i * dt, dt)
  }
  const db = storage()
  recordBook(db).saveTrial('turn', timing)
  const saved = recordBook(db).open('turn')
  assert.ok(saved?.lap?.trace)
  const next = createTrial(car, 9, saved.lap, saved.sectors)
  const pose = ghostPose(next, 2.5 * dt)
  assert.ok(pose)
  approx(pose.distance, -1.5)
  approx(pose.yaw, 3.5, 0.0024)
  approx(timeDelta(next, 1, 4 * dt) ?? 0, 3 * dt)
  next.bySector = true
  next.splits = [5 * dt]
  approx(ghostPose(next, 6 * dt)?.yaw ?? 0, 8.4, 0.0024)
  assert.equal(
    createTrial(car, 9, { ...saved.lap, trace: saved.lap.trace.slice(0, -4) }).reference,
    undefined,
  )
})

test('an original eight-byte ghost still restores its yaw', () => {
  const legacy = { ...fixed(1 / 12), trace: 'AAAAAAAARkAAAAHCAABGQA==' }
  const trial = createTrial(makeRace(course, 3, settings).cars[0], 9, legacy)
  approx(ghostPose(trial, 0)?.yaw ?? 0, 70 / 220)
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

test('fractional circuits complete a lap exactly at the race finish distance', () => {
  const { cars, trial } = makeRace(course, 1, settings)
  assert.ok(trial)
  const car = cars[0]
  for (let lap = 1; lap <= 8; lap++) {
    const before = car.distance
    car.distance = lap * course.length
    advanceTrial(trial, car, before, (lap - 1) * timeStep, timeStep)
    assert.equal(trial.completed, lap)
    assert.equal(trial.reference?.at(-1)?.distance, course.length)
  }
})

test('GP sectors use the control line in both directions across laps and restored ghosts', () => {
  const controls = [idleControls(), idleControls()] as const
  for (const [index, s1, s2, length] of [
    [3, 1909, 3732, 5793],
    [4, 1823, 4287, 5891],
    [5, 1430, 2999, 5451],
    [6, 1215, 2912, 4326],
  ]) {
    for (const reversed of [false, true]) {
      const track = circuitFor(index, reversed)
      const ends = reversed ? [length - s2, length - s1, length] : [s1, s2, length]
      const key = trialKey(track, settings)
      assert.ok(key.endsWith('|gp-2026'))
      const race = makeRace(track, 1, settings)
      const car = race.cars[0]
      const trial = race.trial
      assert.ok(trial)
      race.phase = 'racing'
      race.brains[0] = makeAI(track, car, 'normal', 0)
      while (trial.completed < 2 && race.elapsed < 400) {
        const i = trial.splits.length
        const gate = trial.completed * length + ends[i]
        const before = car.distance
        const clock = race.elapsed - trial.lapStart
        stepRace(race, controls)
        if (i === trial.splits.length) continue
        assert.ok(before < gate && gate <= car.distance, `${key} gate ${gate}`)
        const split = i === 2 ? trial.last?.time : trial.splits[i]
        approx(split ?? -1, clock + timeStep * ((gate - before) / (car.distance - before)))
      }
      assert.equal(trial.completed, 2, key)
      assert.equal(trial.lapStart, car.lastCrossing)
      const db = storage()
      recordBook(db).saveTrial(key, trial)
      const saved = recordBook(db).open(key)
      assert.ok(saved?.lap?.trace)
      assert.equal(saved.sectors.filter((sector) => sector.trace).length, 3)
      const best = saved.lap
      const otherTab = makeRace(track, 1, settings).trial
      assert.ok(otherTab)
      recordBook(db).saveTrial(key, otherTab)
      for (const next of [
        makeRace(track, 1, settings, best, undefined, saved.sectors).trial,
        makeRace(track, 1, settings, best).trial,
        otherTab,
      ]) {
        assert.ok(next?.reference)
        assert.deepEqual(
          next.traces.map((trace) => trace?.at(-1)?.distance),
          ends,
        )
        next.bySector = true
        for (const i of [1, 2]) {
          next.splits = best.splits.slice(0, i)
          const t = best.splits[i - 1]
          assert.equal(ghostPose(next, t)?.distance, ends[i - 1])
          assert.equal(timeDelta(next, ends[i - 1], t), 0)
        }
      }
    }
  }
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

test('a flying start carries speed, timing and the new personal ghost into each lap', () => {
  const race = lap()
  const trial = race.trial
  assert.ok(trial)
  const car = race.cars[0]
  const initial = trial.result
  assert.ok(initial)
  const keys = [idleControls(), idleControls()] as const
  assert.ok(car.speed > 35)
  assert.ok(Math.abs(trial.lapStart - initial.time) < 1e-6)
  assert.equal(trial.recording[0].distance, 0)
  approx(trial.reference?.[0].distance ?? 0, grid)
  assert.equal(ghostPose(trial, trial.lapStart)?.distance, course.length + grid)
  const marks: number[][] = []
  // Alternate four driving styles so flying laps can win different sectors.
  const drivers = Array.from({ length: 4 }, (_, index) => makeAI(course, car, 'normal', index))
  race.brains[0] = (...args) => drivers[trial.completed % drivers.length](...args)
  for (let i = 0; i < 400 / timeStep && trial.completed < 8; i++) {
    const prev = car.speed
    const before = trial.completed
    stepRace(race, keys)
    if (before === trial.completed) continue
    const lap: RecordLap | undefined = trial.last
    assert.ok(lap)
    assert.equal(race.phase, 'racing')
    assert.equal(car.finish, null)
    assert.ok(Math.abs(prev - car.speed) < 1)
    assert.ok(race.elapsed >= trial.lapStart && race.elapsed - trial.lapStart < timeStep)
    assert.equal(car.lastCrossing, trial.lapStart)
    assert.equal(lap.time, car.lapTimes.at(-1))
    assert.equal(trial.splits.length, 0)
    assert.ok(lap.time < initial.time)
    assert.ok(trial.reference && trial.reference[0].distance === 0)
    approx(ghostPose(trial, trial.lapStart)?.distance ?? 0, trial.completed * course.length)
    approx(timeDelta(trial, trial.completed * course.length, trial.lapStart) ?? 1, 0)
    marks.push(lap.splits.map((e, i) => e - (lap.splits[i - 1] ?? 0)))
  }
  assert.equal(trial.completed, 8)
  assert.ok(new Set(trial.sectorLaps).size > 1)
  // A later lap can be faster by a fraction of a millisecond and still
  // tie on the clock. Keep the first time and trace at the displayed best.
  function winner(times: number[]) {
    const millis = times.map((time) => Math.round(time * 1000))
    return millis.indexOf(Math.min(...millis))
  }
  const best = winner(car.lapTimes)
  assert.equal(trial.bestLap, best + 1)
  assert.equal(trial.result?.time, car.lapTimes[best])
  approx(
    car.lapTimes.reduce((sum, d) => sum + d, 0),
    trial.lapStart,
  )
  for (const i of [0, 1, 2]) {
    const times: number[] = [initial.splits[i] - (initial.splits[i - 1] ?? 0), ...marks.map((s) => s[i])]
    const lap = winner(times)
    assert.equal(trial.sectorLaps[i], lap + 1)
    assert.equal(trial.sectors[i].time, times[lap])
    assert.ok(trial.sectors[i].trace)
  }
  assert.ok(trial.result?.trace)
  const restored = createTrial(car, course.length, trial.result, trial.sectors)
  restored.bySector = true
  for (let i = 0; i < 3; i++) {
    const t = i * 80
    restored.splits = Array.from({ length: i }, (_, k) => (k + 1) * 80)
    const marker = (i * course.length) / 3
    approx(ghostPose(restored, t)?.distance ?? -100, marker, 0.011)
    approx(timeDelta(restored, marker, t + 0.1) ?? -1, 0.1, 0.003)
    assert.equal(ghostPose(restored, t + trial.sectors[i].time + 0.001), undefined)
  }
})

test('a slow lap can win one sector, incomplete laps never replace the full ghost', () => {
  const car = makeRace(course, 1, settings).cars[0]
  car.distance = 0
  const trial = createTrial(car, 90)
  let tick = 0
  function pass(d: number, seconds: number, offset: number) {
    const origin = car.distance
    const steps = seconds * 120
    for (let n = 1; n <= steps; n++) {
      const prev = car.distance
      car.distance = origin + ((d - origin) * n) / steps
      car.offset = offset
      advanceTrial(trial, car, prev, tick++ / 120, 1 / 120)
    }
  }
  pass(30, 2, 1)
  pass(60, 2, 1)
  pass(90, 2, 1)
  const first = trial.result
  assert.ok(first?.trace)
  pass(120, 3, 2)
  pass(150, 1, 2)
  pass(180, 4, 2)
  assert.equal(trial.result, first)
  assert.equal(trial.best, first)
  assert.deepEqual(trial.sectorLaps, [1, 2, 1])
  assert.deepEqual(
    trial.sectors.map((s) => s.time),
    [2, 1, 2],
  )
  assert.equal(ghostPose(trial, trial.lapStart + 2.5)?.offset, 1)
  pass(210, 1, 3)
  assert.equal(trial.result, first)
  assert.equal(trial.completed, 2)
  assert.deepEqual(trial.sectorLaps, [3, 2, 1])
  trial.bySector = true
  assert.equal(ghostPose(trial, trial.lapStart + 1.5)?.offset, 2)
  pass(204, 1, 3)
  pass(210, 1, 3)
  assert.deepEqual(trial.splits, [1])
  pass(240, 1, 3)
  assert.equal(ghostPose(trial, trial.lapStart + 4.5)?.offset, 1)
  const db = storage()
  const book = recordBook(db)
  assert.equal(book.save('q', first, trial.targets), true)
  const restored = recordBook(db)
  const future = createTrial(car, 90, restored.find('q'), restored.sectors('q'))
  assert.deepEqual(future.best?.splits, [2, 4, 6])
  assert.deepEqual(
    future.targets.map((m) => m.time),
    [1, 1, 2],
  )
  assert.equal(ghostPose(future, 0.5)?.offset, 1)
  future.bySector = true
  assert.equal(ghostPose(future, 0.5)?.offset, 3)
  assert.equal(future.result, undefined)
  assert.deepEqual(future.sectors, [])
})

test('completed sectors save before a first lap and merge across tabs with an older lap', () => {
  const db = storage()
  const a = recordBook(db),
    b = recordBook(db)
  a.show(true, true)
  assert.ok(b.save('p', undefined, [{ time: 22 }]))
  assert.equal(a.find('p'), undefined)
  assert.equal(a.sectors('p')?.[0].time, 22)
  assert.equal(recordBook(db).bySector, true)
  assert.ok(b.save('p', fixed(72), [{ time: 22 }, { time: 24 }, { time: 24 }]))
  assert.ok(a.save('p', fixed(90), [{ time: 21 }, { time: 25 }, { time: 27 }]))
  assert.ok(b.save('p', fixed(70), [{ time: 22 }, { time: 23 }, { time: 25 }]))
  const latest = recordBook(db)
  assert.equal(latest.find('p')?.time, 70)
  assert.deepEqual(
    latest.sectors('p')?.map((s) => s.time),
    [21, 23, 24],
  )
  assert.equal(latest.save('p', fixed(70.0001), [{ time: 20.9999 }]), false)
})

test('session results and historic targets remain separate after a slower run', () => {
  const existing = fixed(20)
  const run = lap(existing)
  const trial = run.trial
  assert.ok(trial)
  assert.equal(trial.prior, existing)
  assert.equal(trial.best, existing)
  assert.ok(trial.result && trial.result.time > existing.time)
  assert.equal(trial.bestLap, 1)
  assert.equal(trial.sectors.length, 3)
  assert.equal(isRecord(trial), false)
  assert.equal(trial.revision, 0)
})

test('the clock, ties and deltas use the same two displayed milliseconds', () => {
  assert.equal(timeGap(26.99949, 26.99951), -0.001)
  assert.equal(timeGap(26.99951, 27.00049), 0)
  assert.equal(timeGap(30.00099, 29.99949), 0.002)
})

test('an old single-lap save keeps its best sector ghost after a faster lap in a new tab', () => {
  const db = storage()
  const car = makeRace(course, 1, settings).cars[0]
  car.distance = 0
  const simulate = (times: number[], offset: number, best?: RecordLap) => {
    car.distance = 0
    const trial = createTrial(car, 900, best)
    let tick = 0
    for (const seconds of times) {
      const base = car.distance
      for (let i = 1; i <= seconds * 120; i++) {
        const before = car.distance
        car.distance = base + (300 * i) / (seconds * 120)
        car.offset = offset
        advanceTrial(trial, car, before, tick++ / 120, 1 / 120)
      }
    }
    return trial
  }
  const old = simulate([9, 9, 9], 1.1)
  db.setItem('apex.trials.v1', JSON.stringify([{ key: 'legacy', ...old.best }]))
  const first = recordBook(db)
  const second = recordBook(db)
  const improved = simulate([8, 10, 8], -2.2, first.open('legacy')?.lap)
  first.saveTrial('legacy', improved)
  const stored = second.open('legacy')
  assert.equal(stored?.lap?.time, 26)
  const restored = createTrial(car, 900, stored?.lap, stored?.sectors)
  restored.bySector = true
  restored.splits = [8]
  assert.equal(restored.targets[1].time, 9)
  assert.equal(ghostPose(restored, 8.5)?.offset, 1.1)
  const slower = simulate([7, 8, 8], 0.2, improved.best)
  second.saveTrial('legacy', simulate([6, 8, 7], 0.5, improved.best))
  first.saveTrial('legacy', slower)
  assert.equal(first.open('legacy')?.lap?.time, 21)
  assert.equal(slower.best?.time, 21)
  assert.equal(slower.result?.time, 23)
  assert.equal(slower.persisted, true)
  assert.equal(isRecord(slower), false)
})

test('a trip through a wide Nordschleife runoff keeps both ghosts after reload', () => {
  const track = circuits[7]
  const race = makeRace(track, 1, settings)
  race.phase = 'racing'
  const car = race.cars[0]
  const driver = makeAI(track, car, 'normal', 0)
  // Hold the mistake for 50 m into Aremberg's gravel. The recovery driver
  // now lifts on the verge, so an earlier handoff stays within 12 m.
  const wide = { ...idleControls(), axis: -0.9, pedal: -0.25 }
  race.brains[0] = (...args) => (car.distance >= 3820 && car.distance < 3870 ? wide : driver(...args))
  const keys = [idleControls(), idleControls()] as const
  const trial = race.trial
  assert.ok(trial)
  let offset = 0
  for (let i = 0; i < 750 / timeStep && !trial.completed; i++) {
    stepRace(race, keys)
    if (track.vergeAt(car.distance, car.offset).sand) offset = Math.max(offset, Math.abs(car.offset))
  }
  assert.ok(offset > 12)
  assert.equal(trial.completed, 1)
  const db = storage()
  recordBook(db).saveTrial('ring', trial)
  const saved = recordBook(db).open('ring')
  const next = makeRace(track, 1, settings, saved?.lap, undefined, saved?.sectors)
  assert.ok(next.trial?.reference)
  assert.deepEqual(next.trial.traces.map(Boolean), [true, true, true])
})
