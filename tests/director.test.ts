import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PerspectiveCamera, Vector3 } from 'three'
import { circuitFor, circuits } from '../src/game/circuit.ts'
import { makeRace, type Race } from '../src/game/race.ts'
import { raceRecorder } from '../src/game/replay.ts'
import { type Cut, direct, gapTo, shotAt } from '../src/game/replay-director.ts'
import { defaults } from '../src/game/vehicles.ts'
import { replayCamera } from '../src/render/replay-camera.ts'

function record(seconds: number, update: (race: Race, t: number) => void) {
  const race = makeRace(circuits[0], 1, defaults)
  race.phase = 'racing'
  const recording = raceRecorder(race)
  for (let frame = 0; frame <= Math.round(seconds * 30); frame++) {
    race.elapsed = 50 + frame / 30
    update(race, frame / 30)
    recording.capture()
  }
  const clip = recording.clip()
  assert.ok(clip)
  return clip
}

test('a director plan holds a battle, follows heavy braking and finds a bend independently of seek order', () => {
  const turn = circuits[0].samples.findIndex((p) => Math.abs(p.bend) > 0.014) * circuits[0].step
  assert.ok(turn > 0)
  const clip = record(14, (race, t) => {
    const [a, b] = race.cars
    a.speed = b.speed = 24
    a.distance = t < 7 ? 12 : turn
    b.distance = t < 3.5 ? a.distance - 1 : a.distance + 40
    a.braking = t > 4 && t < 5
    a.accel = a.braking ? -9 : 0
  })
  const plan = direct(clip, 0)
  assert.deepEqual(
    plan.map((c) => c.kind),
    ['duel', 'brake', 'crane', 'front'],
  )
  assert.equal(plan[0].kind === 'duel' && plan[0].rival, 1)
  assert.equal(shotAt(plan, 53.5).cut.kind, 'brake')
  assert.equal(shotAt(plan, 53.5).progress, 0)
  assert.equal(shotAt(plan, 64).progress, 1)
  const rerun = shotAt(plan, 51.08)
  clip.sample(11)
  direct(clip, 1)
  assert.deepEqual(shotAt(plan, 51.08), rerun)
  assert.deepEqual(direct(clip, 0), plan)
})

test('the finish camera follows only the chosen driver and honors a truncated clip', () => {
  const clip = record(27, (race, t) => {
    const [a, b] = race.cars
    a.speed = b.speed = 25
    a.distance = (t - 20) * 25
    b.distance = (t - 4) * 25
    if (t >= 20) a.finish = 70
    if (t >= 4) b.finish = 54
  })
  const plan = direct(clip, 0)
  assert.equal(clip.start, 57)
  assert.equal(plan[0].start, clip.start)
  assert.equal(plan.at(-1)?.end, 77)
  const { cut } = shotAt(plan, 70)
  assert.ok(cut.kind === 'finish')
  assert.equal(cut.line, 0)
  assert.ok(direct(clip, 1).every((c) => c.kind !== 'finish'))
  for (const [i, part] of plan.entries()) {
    assert.ok(part.end - part.start > 1)
    if (i) assert.equal(plan[i - 1].end, part.start)
  }
  const short = record(0.2, (race, t) => {
    if (t >= 0.2) race.cars[0].finish = 50.2
  })
  assert.equal(direct(short, 0)[0].kind, 'finish')
})

test('two nearby cars remain paired across a lap boundary, but a parked car never attracts the camera', () => {
  const clip = record(3, (race, t) => {
    const [a, b] = race.cars
    a.speed = b.speed = 30
    a.distance = race.circuit.length + t * 30
    b.distance = t * 30 - 2
    if (t > 2.8) b.speed = 0
  })
  assert.equal(direct(clip, 1)[0].kind, 'duel')
  const { cars, circuit } = clip.sample(1)
  assert.ok(Math.abs(gapTo(cars[0], cars[1], circuit.length) + 2) < 1e-6)
  const single = record(8, (race, t) => {
    race.cars[0].speed = 15
    race.cars[0].distance = t * 15
    race.cars[1].distance = t * 15
  })
  assert.notEqual(direct(single, 0)[0].kind, 'duel')
})

test('the starting gantry stays above the lens for a complete two-car pass, including across the lap seam', () => {
  const clip = record(3, (race, t) => {
    for (const car of race.cars) {
      car.distance = race.circuit.length - 48 + 30 * t
      car.speed = 30
    }
  })
  const plan = direct(clip, 0)
  assert.equal(plan[0].kind, 'duel')
  assert.equal(plan[0].low, true)
  const cam = new PerspectiveCamera()
  for (let frame = 0; frame <= 90; frame++) {
    const race = clip.sample(frame / 30)
    replayCamera(cam, race, { driver: 0, angle: 'director', take: shotAt(plan, race.elapsed) }, 16 / 9)
    assert.ok(cam.position.y < 4.4)
  }
})

test('director framing keeps cars visible on all layouts in landscape and portrait', () => {
  const cam = new PerspectiveCamera(50, 1, 0.11, 515)
  const v = new Vector3()
  for (const route of circuits)
    for (const reverse of [false, true]) {
      const circuit = circuitFor(route.index, reverse)
      const race = makeRace(circuit, 1, defaults)
      const [car, rival] = race.cars
      for (let i = 0; i < 42; i++) {
        car.distance = (circuit.length * i) / 42
        car.offset = 9.9 * Math.sin(i)
        const side = i % 2 ? 1 : -1
        rival.distance = car.distance + Math.sin(i * 3.5) * 5
        rival.offset = car.offset - Math.sign(car.offset || 1) * 5.4
        const base = { start: 0, end: 3, side }
        const cuts: Cut[] = [
          { ...base, kind: 'duel', rival: 1, low: true },
          { ...base, kind: 'brake', low: true },
          { ...base, kind: 'front' },
          { ...base, kind: 'chase' },
          { ...base, kind: 'crane' },
          { ...base, kind: 'duel', rival: 1 },
          { ...base, kind: 'brake' },
          {
            ...base,
            kind: 'finish',
            line: car.distance + Math.sin(i * 2.2) * 65,
            side: car.offset > 0 ? -1 : 1,
          },
        ]
        for (const cut of cuts)
          for (const aspect of [2.2, 1, 0.46]) {
            const take = shotAt([cut], i % 4)
            replayCamera(cam, race, { driver: 0, angle: 'director', take }, aspect)
            cam.updateMatrixWorld()
            for (const subject of cut.kind === 'duel' ? [car, rival] : [car]) {
              const p = circuit.at(subject.distance, subject.offset)
              for (const x of [-1, 1])
                for (const z of [-2.3, 2.3])
                  for (const y of [0, 1.25]) {
                    v.set(
                      p.x + p.tx * z - p.tz * x,
                      p.height + p.grade * z + y,
                      p.z + p.tz * z + p.tx * x,
                    ).project(cam)
                    if (!(Math.abs(v.x) < 1 && Math.abs(v.y) < 1 && Math.abs(v.z) < 1))
                      assert.fail(
                        [route.name, reverse, i, cut.kind, aspect, subject.id, v.toArray()].join(' '),
                      )
                  }
            }
          }
      }
    }
})
