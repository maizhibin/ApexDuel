import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PerspectiveCamera, Vector3 } from 'three'
import { circuitFor, circuits } from '../src/game/circuit.ts'
import { allDriversIn, finishMotion, finishShow, lineTime } from '../src/game/finish-line.ts'
import {
  finishDeadline,
  formatTime,
  idleControls,
  makeRace,
  skipFinish,
  stepRace,
  timeStep,
} from '../src/game/race.ts'
import { raceRecorder, replayStep } from '../src/game/replay.ts'
import { defaults } from '../src/game/vehicles.ts'
import { replayCamera } from '../src/render/replay-camera.ts'
import { actionSpace, resultGap } from '../src/ui/finish-board.ts'
import { gapLabel } from '../src/ui/tower.ts'

const input = [idleControls(), idleControls()] as const
const close = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-7, `${a} ≠ ${b}`)

test('the finish camera uses the space above centred tablet sheets and beside landscape boards', () => {
  const screen = { left: 0, right: 1024, top: 0, width: 1024, height: 1366 }
  const sheet = { left: 227, right: 797, top: 999 }
  assert.deepEqual(actionSpace(screen, sheet, false), { width: 1, height: 999 / 1366 })
  const side = { left: 36, right: 488, top: 405 }
  assert.deepEqual(actionSpace(screen, side, false), { width: 536 / 1024, height: 1 })
  assert.deepEqual(actionSpace(screen, side, true), { width: 1, height: 405 / 1366 })
})

test('the speed ramp accelerates, brakes smoothly, crosses at 0.1× and releases into the recorded run-out', () => {
  assert.equal(finishMotion(0).rate, 1.6)
  close(finishMotion(lineTime).offset, 0)
  assert.equal(finishMotion(lineTime).rate, 0.1)
  close(finishMotion(3.95).rate, 1.3)
  for (let i = 0; i <= 395; i++) {
    const t = i / 100
    const a = finishMotion(t - 1e-5),
      b = finishMotion(t + 1e-5)
    assert.ok(b.offset > a.offset && b.offset < 1.5)
    assert.ok(Math.abs((b.offset - a.offset) / 2e-5 - finishMotion(t).rate) < 1e-4)
  }
})

test('a full wait still preserves the winner, the last approach and the exact gate tick in one replay', () => {
  const race = makeRace(circuits[1], 1)
  const recorder = raceRecorder(race)
  race.phase = 'racing'
  const [a, b] = race.cars
  const end = race.circuit.length
  b.distance = end - 0.1
  b.speed = 36
  for (let i = 0; i <= 42 * 30; i++) {
    race.elapsed = i * replayStep
    b.distance = end - 0.1 - (42 - race.elapsed) * 36
    recorder.capture()
  }
  stepRace(race, input)
  recorder.capture()
  assert.ok(b.finish !== null)
  const winner = b.finish
  const show = finishShow(race, recorder)
  const feed = show.frame(true)
  assert.ok(feed?.film)
  assert.equal(feed.pane, 1)
  assert.equal(feed.driver, 1)
  assert.notEqual(feed.race, race)
  assert.ok(feed.race.cars[1].distance < end - 45)
  assert.equal(feed.race.cars[1].finish, null)
  assert.equal(allDriversIn(race), false)
  const stamp = gapLabel(race, b, b)
  assert.equal(stamp, formatTime(winner))
  for (let t = 0; t <= 30 / timeStep; t++) {
    stepRace(race, input)
    recorder.capture()
    if (t === 210 || t === 290) {
      const before = JSON.stringify(race.cars)
      const shot = show.frame(true)
      assert.ok(shot?.film)
      assert.equal(shot.film.rate, 0.1)
      close(shot.race.elapsed, winner + (race.elapsed - winner - lineTime) / 10)
      assert.equal(JSON.stringify(race.cars), before)
      assert.equal(gapLabel(race, b, b), stamp)
    }
    if (t === 490) {
      const live = show.frame(true)
      assert.equal(live?.driver, 0)
      assert.equal(live?.pane, 1)
      assert.equal(live?.race, race)
      assert.equal(live?.film, undefined)
    }
  }
  assert.equal(race.ending, 'timeout')
  assert.equal(a.finish, null)
  assert.equal(race.elapsed, winner + 30)
  assert.match(resultGap(race, a), /还差 \d+ m/)
  const original = recorder.finishClip(winner)
  assert.ok(original && original.duration <= 3)
  assert.ok(original.start <= winner - 1.4)
  assert.ok(original.start + original.duration >= winner + 1.25)
  const hero = original.sample(winner - original.start)
  close(hero.elapsed, winner)
  assert.ok(Math.abs(hero.cars[1].distance + hero.cars[1].coast - end) < 0.02)
  // The car was still coasting at the end of the shot. By the cutoff it had stopped.
  assert.ok(original.sample(original.duration).cars[1].speed > 0)
  assert.equal(b.speed, 0)
  const clip = recorder.clip()
  assert.ok(clip && clip.duration >= 33.99 && clip.duration <= 34.01)
  assert.deepEqual(clip.finish, [null, winner])
  close(clip.sample(winner - clip.start - 3).elapsed, winner - 3)
  close(clip.sample(clip.duration).elapsed, finishDeadline(race))
  const frozen = show.frame(true)
  assert.ok(frozen?.film && show.holding)
  assert.equal(frozen.pane, undefined)
  close(frozen.race.elapsed, winner)
  assert.equal(frozen.film.rate, 0)
})

test('an AI win does not cut away from a live driver, and reduced motion skips the camera sweep', () => {
  const race = makeRace(circuits[1], 1, { ...defaults, mode: 'solo', opponents: 3 })
  const recorder = raceRecorder(race)
  race.phase = 'racing'
  const [a, b] = race.cars
  a.distance = race.circuit.length - 160
  b.distance = race.circuit.length - 0.01
  b.speed = 32
  recorder.capture()
  stepRace(race, input)
  recorder.capture()
  const show = finishShow(race, recorder)
  assert.equal(show.frame(true), undefined)
  assert.ok(b.finish)
  const old = gapLabel(race, b, a)
  for (let i = 0; i < 132; i++) {
    stepRace(race, input)
    recorder.capture()
  }
  assert.notEqual(gapLabel(race, b, a), old)
  a.distance = race.circuit.length - 0.05
  a.speed = 28
  stepRace(race, input)
  recorder.capture()
  assert.ok(a.finish)
  assert.ok(allDriversIn(race))
  assert.equal(resultGap(race, a), `+${(a.finish - b.finish).toFixed(3)}`)
  const still = show.frame(false)
  assert.ok(still?.film)
  assert.equal(still.driver, 0)
  assert.equal(still.film.rate, 0)
  close(still.race.elapsed, a.finish)
  assert.ok(skipFinish(race))
  assert.equal(show.frame(true)?.film?.rate, 0)
  assert.ok(show.holding)
})

test('a same-tick split finish still gets a shot, then holds without advancing the standings', () => {
  const race = makeRace(circuits[1], 1)
  const recorder = raceRecorder(race)
  race.phase = 'racing'
  for (const car of race.cars) {
    car.distance = race.circuit.length - 0.12
    car.speed = 38 + 3 * car.id
  }
  recorder.capture()
  stepRace(race, input)
  recorder.capture()
  assert.equal(race.ending, 'all')
  const show = finishShow(race, recorder)
  const before = JSON.stringify(race.cars)
  assert.equal(show.frame(true)?.driver, 1)
  assert.ok(!show.holding)
  const hold = show.frame(true, 2.1)
  assert.ok(hold?.film && show.holding)
  close(hold.race.elapsed, race.firstFinish as number)
  assert.equal(show.frame(true, 90)?.film?.rate, 0)
  assert.equal(JSON.stringify(race.cars), before)
})

test('every finish camera frames the full GT beside the card or above the split timing board', () => {
  const cam = new PerspectiveCamera(50, 1, 0.11, 515)
  for (const original of circuits)
    for (const reverse of [false, true]) {
      const track = circuitFor(original.index, reverse)
      const race = makeRace(track, 1, defaults)
      const car = race.cars[0]
      for (const lane of [-2, 2])
        for (const time of [0, 0.65, 0.72, 1, 1.5, 2, 2.75, 2.8, 3.9]) {
          car.offset = lane
          car.distance = track.length + finishMotion(time).offset * 43
          const p = track.at(car.distance, lane)
          for (const [aspect, width, height] of [
            [16 / 9, 0.48, 1],
            [0.51, 1, 0.36],
            [1.1, 1, 0.5],
            [0.28, 1, 0.67],
          ]) {
            replayCamera(
              cam,
              race,
              { driver: 0, angle: 'follow', stage: { time, lane, width, height } },
              aspect,
            )
            cam.updateMatrixWorld()
            for (const x of [-1, 1])
              for (const z of [-2.33, 2.33])
                for (const y of [0, 1.3]) {
                  const v = new Vector3(
                    p.x + z * p.tx - x * p.tz,
                    p.height + y + z * p.grade,
                    p.z + z * p.tz + x * p.tx,
                  ).project(cam)
                  assert.ok(
                    v.x > 1 - 2 * width &&
                      v.x < 1 &&
                      v.y > 1 - 2 * height &&
                      v.y < 1 &&
                      Math.abs(v.z) < 1,
                    `${track.name} ${reverse} ${time} ${lane} ${aspect} (${v.x},${v.y})`,
                  )
                }
          }
        }
    }
})
