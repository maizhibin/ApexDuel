import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Group, PerspectiveCamera, Vector3 } from 'three'
import { neutralLook, updateLook } from '../src/game/camera.ts'
import { circuitFor, circuits } from '../src/game/circuit.ts'
import { idleControls, makeRace } from '../src/game/race.ts'
import { defaults, garage } from '../src/game/vehicles.ts'
import { chaseCamera } from '../src/render/chase-camera.ts'
import { frontCamera, rearCamera } from '../src/render/front-camera.ts'

test('glances recenter smoothly at different frame rates, rear view and pause take effect immediately', () => {
  const stick = { ...idleControls(), lookX: -1, lookY: 0.36 }
  for (const fps of [10, 30, 60, 120]) {
    const look = neutralLook()
    const other = neutralLook()
    assert.equal(updateLook(look, idleControls(), 1 / fps), false)
    assert.ok(updateLook(look, stick, 1 / fps))
    assert.ok(look.x < 0 && look.x > -1 && look.y > 0)
    for (let i = 1; i < fps; i++) updateLook(look, stick, 1 / fps)
    assert.deepEqual(look, { x: -1, y: 0.36, rear: false })
    assert.ok(updateLook(look, { ...stick, rear: true }, 0))
    assert.ok(look.rear)
    assert.ok(updateLook(look, stick, 0))
    assert.deepEqual(look, { x: -1, y: 0.36, rear: false })
    for (let i = 0; i < fps / 3; i++) updateLook(look, idleControls(), 1 / fps)
    assert.deepEqual(look, neutralLook())
    updateLook(look, { ...stick, rear: true }, 0.5)
    assert.deepEqual(other, neutralLook())
    assert.ok(updateLook(look))
    assert.deepEqual(look, neutralLook())
  }
})

test('the chase arm and rear cut stay relative to the chassis on straights, slopes and after a spin', () => {
  for (const circuit of [circuits[0], circuitFor(7, true), circuits[9]]) {
    const race = makeRace(circuit, 1)
    const car = race.cars[0]
    race.elapsed = 3
    const cam = new PerspectiveCamera()
    for (const distance of [-1, circuit.length * 0.37]) {
      car.distance = distance
      const point = circuit.at(distance, car.offset)
      const center = new Vector3(point.x, point.height, point.z)
      for (const yaw of [0, Math.PI / 2, -Math.PI / 2, Math.PI, -Math.PI, 4.2 * Math.PI]) {
        car.yaw = yaw
        const heading = Math.atan2(point.tx, -point.tz) + yaw
        const forward = new Vector3(Math.sin(heading), 0, -Math.cos(heading))
        const right = new Vector3(-forward.z, 0, forward.x)
        const view = (x = 0, y = 0, rear = false) => {
          chaseCamera(cam, race, car, point, 16 / 9, 1, 0, { x, y, rear })
          return cam.position.clone().sub(center)
        }
        const behind = view()
        assert.ok(behind.dot(forward) < -6)
        assert.ok(cam.getWorldDirection(new Vector3()).dot(forward) > 0.86)
        const ahead = view(1, -1, true)
        assert.ok(ahead.dot(forward) > 6)
        assert.ok(cam.getWorldDirection(new Vector3()).dot(forward) < -0.86)
        assert.ok(view(1).dot(right) < -5)
        assert.ok(view(-1).dot(right) > 5)
        assert.ok(view(0, 1).y > behind.y && view(0, -1).y < behind.y)
        assert.ok(view().distanceTo(behind) < 1e-8)
      }
    }
  }
})

test('pan and tilt keep their sign in chassis space and the rear lens clears every tail', () => {
  const cam = new PerspectiveCamera()
  const root = new Group()
  root.position.set(3, 17, -29)
  root.rotation.set(0.12, -3.8, -0.08, 'YXZ')
  const local = () =>
    cam.getWorldDirection(new Vector3()).applyQuaternion(root.quaternion.clone().invert())
  for (const model of garage) {
    const [car] = makeRace(circuits[0], 1, { ...defaults, vehicles: [model, model] }).cars
    for (const bumper of [true, false]) {
      for (const sign of [-1, 1]) {
        frontCamera(cam, car, root, 16 / 9, 0, 0, bumper, { x: sign, y: sign, rear: false })
        const dir = local()
        assert.ok(dir.x * sign > 0.86 && dir.y * sign < -0.1, model)
      }
      frontCamera(cam, car, root, 16 / 9, 0, 0, bumper, neutralLook())
      assert.ok(local().z < -0.99)
    }
    rearCamera(cam, car, root, 16 / 9)
    assert.ok(local().z > 0.99)
    assert.ok(root.worldToLocal(cam.position.clone()).z > car.spec.length / 2)
  }
})
