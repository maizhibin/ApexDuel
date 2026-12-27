import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PerspectiveCamera, Vector3 } from 'three'
import { circuitFor, circuits } from '../src/game/circuit.ts'
import { driverPose } from '../src/game/city-drive.ts'
import { streetBodies } from '../src/game/city-traffic.ts'
import { makeRace } from '../src/game/race.ts'
import { defaults } from '../src/game/vehicles.ts'
import { lookoutCamera } from '../src/render/city-lookout.ts'
import { streetModel } from '../src/render/street-models.ts'
import { jumpToStop } from '../src/ui/city.ts'

const city = circuits.find((c) => c.series === 'city')
assert.ok(city)
const tour = { ...defaults, mode: 'duel', city: { tour: true, traffic: 'off' } } as const

test('landmarks and full car silhouettes fit both parking lanes and narrow split screens', () => {
  const cam = new PerspectiveCamera(50, 1, 0.1, 1850)
  for (const c of [city, circuitFor(city.index, true)]) {
    const race = makeRace(c, 1, tour)
    for (const [stop, top] of [
      [0, 11],
      [2, 11],
      [3, 98],
      [5, 18],
      [6, 9],
      [7, 10],
      [8, 6],
    ]) {
      for (const car of race.cars) {
        assert.ok(jumpToStop(race, car.id, stop))
        const sight = car.street?.lookout
        assert.ok(sight)
        const p = driverPose(c, car)
        for (const aspect of [16 / 9, 406 / 375, 390 / 844, 195 / 844]) {
          lookoutCamera(cam, p, car.offset, sight, aspect)
          cam.updateMatrixWorld()
          const inFrame = (x: number, y: number, z: number) => {
            const v = new Vector3(x, y, z).project(cam)
            assert.ok(Math.abs(v.x) < 0.96 && Math.abs(v.y) < 0.96 && Math.abs(v.z) < 1)
          }
          inFrame(sight.x, 0, sight.z)
          inFrame(sight.x, top, sight.z)
          // Envelope of the longest and widest cars, plus a little clearance.
          for (const end of [-2.63, 2.63])
            for (const side of [-1.11, 1.11]) {
              const corner = driverPose(c, car, end, side)
              inFrame(corner.x, corner.height, corner.z)
              inFrame(corner.x, corner.height + 1.5, corner.z)
            }
        }
      }
    }
  }
})

test('reverse Long Bridge and Leifeng stops keep the camera and its sight line clear of passing buses', () => {
  const c = circuitFor(city.index, true)
  const race = makeRace(c, 1, tour)
  const car = race.cars[0]
  const cam = new PerspectiveCamera()
  const { fixed, body } = streetModel('bus')
  fixed.computeBoundingBox()
  body.computeBoundingBox()
  assert.ok(fixed.boundingBox && body.boundingBox)
  const roof = Math.max(fixed.boundingBox.max.y, body.boundingBox.max.y)
  for (const stop of [2, 3]) {
    assert.ok(jumpToStop(race, 0, stop))
    const sight = car.street?.lookout
    assert.ok(sight)
    const p = driverPose(c, car)
    lookoutCamera(cam, p, car.offset, sight, 16 / 9)
    const height = cam.position.y - p.height
    assert.ok(height > roof + 0.5)
    // Where the sight line to the car drops below the roof, it must
    // already be inside the bus lane's near edge, even as the bus passes.
    const atRoof = cam.position
      .clone()
      .lerp(new Vector3(p.x, p.height + 0.55, p.z), (height - roof) / (height - 0.55))
    const lateral = car.offset + (atRoof.z - p.z) * p.tx - (atRoof.x - p.x) * p.tz
    assert.ok(lateral < 5.65 - streetBodies.bus.width / 2)
  }
  fixed.dispose()
  body.dispose()
})
