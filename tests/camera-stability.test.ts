import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Group, PerspectiveCamera, Vector3 } from 'three'
import { type CameraMode, cameras, defaultStability, neutralLook } from '../src/game/camera.ts'
import { circuits } from '../src/game/circuit.ts'
import { driverPose, returnToRing } from '../src/game/city-drive.ts'
import { idleControls, makeRace, stepRace } from '../src/game/race.ts'
import { defaults } from '../src/game/vehicles.ts'
import { cameraStabilizer } from '../src/render/camera-stability.ts'
import { chaseCamera } from '../src/render/chase-camera.ts'
import { frontCamera } from '../src/render/front-camera.ts'

const angle = (radians: number) => Math.atan2(Math.sin(radians), Math.cos(radians))
const span = (values: number[]) => Math.max(...values) - Math.min(...values)
const heading = (forward: Vector3) => Math.atan2(forward.x, -forward.z)

// Coast at 108 km/h into a series of 200 ms alternating steering inputs.
// Sample a fixed point beyond the start gantry through the actual camera.
function slalom(mode: CameraMode, level: number, fps: number) {
  const race = makeRace(circuits[0], 1, { ...defaults, mode: 'trial' })
  race.phase = 'racing'
  race.elapsed = 3
  const [car] = race.cars
  car.distance = -50
  car.speed = 30
  car.offset = 0
  const stabilize = cameraStabilizer()
  const camera = new PerspectiveCamera()
  const root = new Group()
  const mark = race.circuit.at(160)
  const positions: number[] = []
  const angles: number[] = []
  for (let i = 0; i <= 360; i++) {
    if (i % (120 / fps) === 0) {
      const point = driverPose(race.circuit, car)
      const tangent = Math.atan2(point.tx, -point.tz)
      const damping = stabilize(car, race.elapsed, tangent + car.yaw, mode, level)
      if (i >= 60) {
        angles.push(damping.yaw + car.yaw)
        if (mode === 'chase') {
          chaseCamera(camera, race, car, point, 4 / 3, 1, 0, neutralLook(), damping)
        } else if (mode !== 'cockpit') {
          root.position.set(point.x, point.height, point.z)
          root.rotation.set(Math.atan(point.grade), -tangent, Math.atan(point.bank ?? 0), 'YXZ')
          root.rotateY(-car.yaw)
          frontCamera(camera, car, root, 4 / 3, 1, 0, mode === 'bumper', neutralLook(), damping)
        }
        if (mode !== 'cockpit') {
          camera.updateMatrixWorld()
          positions.push(new Vector3(mark.x, mark.height + 3.5, mark.z).project(camera).x)
        }
      }
    }
    const right = Math.floor((i + 12) / 24) % 2 === 0
    stepRace(race, [{ ...idleControls(), left: !right, right }, idleControls()])
  }
  return {
    yaw: span(angles),
    screen: positions.length ? span(positions) : 0,
    pose: [car.distance, car.offset, car.yaw, car.rack],
  }
}

test('alternating keys move the scenery less without changing the driven line', () => {
  for (const mode of cameras) {
    const reference = slalom(mode, defaultStability, 120)
    for (const fps of [30, 60, 120]) {
      const direct = slalom(mode, 0, fps)
      const normal = slalom(mode, defaultStability, fps)
      const high = slalom(mode, 100, fps)
      assert.deepEqual(normal.pose, direct.pose)
      assert.deepEqual(high.pose, direct.pose)
      assert.ok(direct.yaw > 0.07)
      assert.ok(normal.yaw < direct.yaw * (mode === 'chase' ? 0.4 : 0.55))
      assert.ok(high.yaw < normal.yaw * 0.8)
      assert.ok(Math.abs(normal.yaw - reference.yaw) < 0.002)
      if (mode === 'cockpit') continue
      assert.ok(normal.screen < direct.screen * 0.55)
      assert.ok(high.screen < normal.screen * 0.8)
    }
  }
})

test('intermediate slider values progressively reduce motion on both sides of the default', () => {
  for (const mode of ['chase', 'cockpit'] as const) {
    let previous = Infinity
    for (let value = 0; value <= 100; value++) {
      const { yaw } = slalom(mode, value, 60)
      assert.ok(yaw < previous, `${mode} at ${value}%`)
      previous = yaw
    }
  }
})

test('full circles cross ±π smoothly, track the turn and settle on the free heading', () => {
  const [car] = makeRace(circuits[0], 1).cars
  for (const mode of cameras) {
    for (const level of [defaultStability, 100] as const) {
      for (const fps of [10, 30, 60, 120]) {
        for (const sign of [-1, 1]) {
          const stabilize = cameraStabilizer()
          let previous = 0
          for (let i = 0; i <= fps * 7; i++) {
            const time = i / fps
            const body = sign * Math.min(time, 6) * 1.6
            const { yaw } = stabilize(car, time, angle(body), mode, level)
            const camera = body + yaw
            assert.ok(Math.abs(yaw) < (mode === 'chase' ? 0.15 : 0.11))
            assert.ok((camera - previous) * sign >= -1e-9)
            assert.ok(Math.abs(camera - previous) <= 1.61 / fps)
            previous = camera
          }
          assert.ok(Math.abs(previous - sign * 9.6) < 0.006)
        }
      }
    }
  }
})

test('a paused pane holds its history while cuts, restarts and city relocations reset it', () => {
  const city = circuits.find((track) => track.series === 'city')
  assert.ok(city)
  const race = makeRace(city, 1, { ...defaults, city: { tour: true, traffic: 'normal' } })
  const [first, second] = race.cars
  const left = cameraStabilizer()
  const right = cameraStabilizer()
  left(first, 0, 3.1, 'chase', defaultStability)
  right(second, 0, 0, 'chase', 100)
  const { yaw } = left(first, 0.1, -3.1, 'chase', defaultStability)
  assert.ok(yaw < -0.02)
  assert.ok(right(second, 0.1, -0.1, 'chase', 100).yaw > 0.02)
  assert.equal(left(first, 0.1, -3.1, 'chase', defaultStability).yaw, yaw)
  assert.ok(returnToRing(race, first))
  assert.equal(left(first, 0.1, 1.9, 'chase', defaultStability).yaw, 0)
  assert.equal(right(second, 0.2, -0.2, 'cockpit', 100).yaw, 0)
  assert.equal(left(first, 0.2, 2, 'chase', 0).yaw, 0)
  assert.equal(right(first, 0.3, 2.1, 'cockpit', 100).yaw, 0)
  assert.equal(right(first, 0, 2.3, 'cockpit', 100).yaw, 0)
  assert.equal(right(first, 1, -2.3, 'cockpit', 100).yaw, 0)
})

test('a damped chase view keeps the manual pan range and cuts directly behind the car', () => {
  const race = makeRace(circuits[0], 1)
  const [car] = race.cars
  race.elapsed = 4
  car.yaw = 3.08
  car.speed = -7
  const point = driverPose(race.circuit, car)
  const body = Math.atan2(point.tx, -point.tz) + car.yaw
  const camera = new PerspectiveCamera()
  const damping = { yaw: -0.1, sway: 0 }
  const view = (x: number, rear = false) => {
    chaseCamera(camera, race, car, point, 1, 1, 0, { x, y: 0, rear }, damping)
    return angle(heading(camera.getWorldDirection(new Vector3())) - body)
  }
  assert.ok(Math.abs(view(1) - view(0) - 1.95) < 1e-6)
  assert.ok(Math.abs(Math.abs(view(1, true)) - Math.PI) < 1e-6)
  assert.ok(Math.abs(view(0) - damping.yaw) < 1e-6)
})
