import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PerspectiveCamera, Vector3 } from 'three'
import { circuitFor, circuits } from '../src/game/circuit.ts'
import { makeRace } from '../src/game/race.ts'
import { defaults } from '../src/game/vehicles.ts'
import { adjust, initialOrbit, pan, photoCamera, photoSize } from '../src/render/photo-camera.ts'
import { replayCamera } from '../src/render/replay-camera.ts'

test('framing presets preserve orientation and cap the long edge of every print', () => {
  assert.deepEqual(photoSize('原屏', 812, 375), { width: 1920, height: 887 })
  assert.deepEqual(photoSize('原屏', 320, 568), { width: 1082, height: 1920 })
  assert.deepEqual(photoSize('横幅', 390, 844), { width: 1920, height: 1080 })
  assert.deepEqual(photoSize('竖幅', 1280, 720), { width: 1080, height: 1920 })
  const square = photoSize('原屏', 2048, 2048)
  assert.ok(square.width * square.height <= 3_800_000)
})

test('close-up lens shifts stay bounded and cannot leak into the resumed replay', () => {
  const cam = new PerspectiveCamera(50, 1, 0.11, 515)
  const race = makeRace(circuits[1], 1)
  const orbit = initialOrbit(race.cars[0])
  const shot = { driver: 0, angle: 'front' } as const
  replayCamera(cam, race, shot, 16 / 9)
  const projection = cam.projectionMatrix.clone()
  const position = cam.position.clone()
  adjust(orbit, 720, 200, 20)
  pan(orbit, 1, -1)
  assert.equal(orbit.pitch, 76)
  assert.equal(orbit.zoom, 3.5)
  adjust(orbit, 0, -200, 0.01)
  assert.equal(orbit.pitch, -4)
  assert.equal(orbit.zoom, 0.55)
  assert.ok(orbit.x > 0 && orbit.x < 0.2)
  replayCamera(cam, race, { ...shot, photo: orbit }, 16 / 9)
  assert.notDeepEqual(cam.projectionMatrix, projection)
  replayCamera(cam, race, shot, 16 / 9)
  assert.deepEqual(cam.projectionMatrix, projection)
  assert.deepEqual(cam.position, position)
})

test('camera stays over the track and holds the car at normal zoom on shoulders and steep reverse hills', () => {
  const cam = new PerspectiveCamera(50, 1, 0.11, 515)
  for (const c of [circuits[0], circuitFor(7, true), circuits[10]]) {
    const race = makeRace(c, 1, { ...defaults, mode: 'trial' })
    const car = race.cars[0]
    const orbit = initialOrbit(car)
    for (let i = 0; i < 90; i++) {
      car.distance = (c.length * i) / 90
      car.offset = Math.sin(i) * 10.2
      const p = c.at(car.distance, car.offset)
      for (const aspect of [16 / 9, 9 / 16]) {
        for (const angle of [0, 39, 90, 135, 180, -45, -90, -135]) {
          orbit.angle = angle
          photoCamera(cam, race, 0, orbit, aspect)
          cam.updateMatrixWorld()
          assert.ok(cam.position.y > c.groundAt(cam.position.x, cam.position.z))
          for (const x of [-1, 1])
            for (const z of [-2.36, 2.36])
              for (const y of [0, 1.22]) {
                const q = new Vector3(
                  p.x + p.tx * z - p.tz * x,
                  p.height + z * p.grade + y,
                  p.z + p.tz * z + p.tx * x,
                ).project(cam)
                assert.ok(
                  Math.max(Math.abs(q.x), Math.abs(q.y), Math.abs(q.z)) < 1,
                  `${c.name} ${i} ${angle} ${q.toArray()}`,
                )
              }
        }
      }
    }
  }
})
