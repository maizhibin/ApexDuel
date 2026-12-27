import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DoubleSide, Group, Mesh, MeshBasicMaterial, PerspectiveCamera, Raycaster, Vector3 } from 'three'
import { circuitFor, circuits } from '../src/game/circuit.ts'
import { driverPose, enterStreet } from '../src/game/city-drive.ts'
import { trafficPoint } from '../src/game/city-traffic.ts'
import { idleControls, makeRace, type Race, stepRace } from '../src/game/race.ts'
import { raceRecorder } from '../src/game/replay.ts'
import { defaults } from '../src/game/vehicles.ts'
import { angles, replayCamera } from '../src/render/replay-camera.ts'
import { streetModel } from '../src/render/street-models.ts'
import { clearTraffic } from '../src/render/traffic-camera.ts'

function queue(reverse = false) {
  const c = circuitFor(
    circuits.findIndex((c) => c.series === 'city'),
    reverse,
  )
  const race = makeRace(c, 1, { ...defaults, mode: 'solo', city: { tour: true, traffic: 'normal' } })
  race.phase = 'racing'
  const car = race.cars[0]
  car.distance = reverse ? -6055 : 6055
  car.offset = 5.65
  enterStreet(c, car)
  const bus = race.traffic.find((v) => v.kind === 'bus' && v.direction === 1)
  assert.ok(bus)
  race.traffic = [bus]
  bus.leader = -1
  bus.distance = car.distance - 33
  return { race, bus, car }
}

function chase(race: Race) {
  const cam = new PerspectiveCamera(51.99, 16 / 9, 0.11, 1850)
  const at = (d: number) => driverPose(race.circuit, race.cars[0], d)
  const eye = at(-6.98)
  const look = at(6.1)
  cam.position.set(eye.x, eye.height + 2.61, eye.z)
  cam.lookAt(look.x, look.height + 0.13, look.z)
  return cam
}

test('a bus queuing behind a parked GT cannot hide the car in chase or replay shots', () => {
  const { race, bus, car } = queue()
  const recorder = raceRecorder(race)
  const idle = [idleControls(), idleControls()] as const
  recorder.capture()
  while (race.elapsed < 17) {
    stepRace(race, idle)
    recorder.capture()
  }
  assert.ok(bus.speed < 0.01)
  const clip = recorder.clip()
  assert.ok(clip)
  const geometry = streetModel('bus')
  const material = new MeshBasicMaterial({ side: DoubleSide })
  const shell = new Group()
  shell.add(new Mesh(geometry.body, material), new Mesh(geometry.fixed, material))
  const p = trafficPoint(race.circuit, bus)
  shell.position.set(p.x, p.height, p.z)
  shell.rotation.set(Math.atan(p.grade), -Math.atan2(p.tx, -p.tz), 0, 'YXZ')
  shell.rotateY(-bus.yaw)
  shell.updateMatrixWorld()
  const ray = new Raycaster()
  function visible(cam: PerspectiveCamera) {
    cam.updateMatrixWorld()
    for (const x of [-0.95, 0, 0.95]) {
      for (const z of [-2.45, 0, 2.45]) {
        const at = driverPose(race.circuit, car, z, x)
        for (const y of [0.14, 0.65, 1.2]) {
          const point = new Vector3(at.x, at.height + y, at.z)
          ray.set(cam.position, point.clone().sub(cam.position).normalize())
          ray.far = cam.position.distanceTo(point)
          if (ray.intersectObject(shell).length) return false
          const ndc = point.project(cam)
          if (!(Math.max(Math.abs(ndc.x), Math.abs(ndc.y), Math.abs(ndc.z)) < 1)) return false
        }
      }
    }
    return true
  }
  const cam = chase(race)
  assert.equal(visible(cam), false)
  clearTraffic(cam, race, driverPose(race.circuit, car))
  assert.ok(visible(cam))
  for (const angle of angles) {
    const shot = { driver: 0, angle }
    for (const aspect of [16 / 9, 0.48]) {
      replayCamera(cam, clip.sample(clip.duration), shot, aspect)
      assert.ok(visible(cam), angle)
      const pose = cam.matrixWorld.clone()
      replayCamera(cam, clip.sample(0), shot, aspect)
      replayCamera(cam, clip.sample(clip.duration), shot, aspect)
      cam.updateMatrixWorld()
      assert.ok(cam.matrixWorld.equals(pose))
    }
  }
})

test('the chase camera clears an approaching bus continuously and ignores the next lane', () => {
  for (const reverse of [false, true]) {
    const { race, car, bus } = queue(reverse)
    const target = driverPose(race.circuit, car)
    const baseline = chase(race)
    let last = baseline
    for (let i = 420; i >= 147; i--) {
      bus.distance = car.distance - i * 0.05
      const cam = chase(race)
      clearTraffic(cam, race, target)
      assert.ok(cam.position.y >= last.position.y - 1e-5)
      assert.ok(cam.position.distanceTo(last.position) < 0.2)
      last = cam
    }
    assert.ok(last.position.y > 4)
    bus.offset = 1.9
    const adjacent = chase(race)
    clearTraffic(adjacent, race, target)
    assert.ok(baseline.position.equals(adjacent.position))
    assert.ok(baseline.quaternion.equals(adjacent.quaternion))
  }
})
