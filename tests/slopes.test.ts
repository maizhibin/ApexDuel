import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as THREE from 'three'
import { cameras, isCamera, nextCamera } from '../src/game/camera.ts'
import { type Circuit, circuitFor, circuits } from '../src/game/circuit.ts'
import { drive } from '../src/game/dynamics.ts'
import { idleControls, makeRace, timeStep } from '../src/game/race.ts'
import { defaults } from '../src/game/vehicles.ts'
import { frontCamera } from '../src/render/front-camera.ts'
import { addGuide } from '../src/render/guide.ts'

const ring = circuits.find((c) => c.series === 'ring')
assert.ok(ring)
const reverse = circuitFor(ring.index, true)
const i = ring.samples.findIndex((sample) => sample.grade < -0.05)
assert.ok(i > 0)
const downhill = i * ring.step
const uphill = ring.length - downhill

function afterStep(circuit: Circuit, distance: number, speed: number, pedal: number) {
  const car = makeRace(circuit, 1, defaults).cars[0]
  car.distance = distance
  car.speed = speed
  drive(circuit, car, { ...idleControls(), pedal }, timeStep)
  return car
}

test('the same hill works in both directions under power, braking and coasting', () => {
  for (const pedal of [-1, 0, 1]) {
    const flat = afterStep(ring, 0, 27, pedal)
    const up = afterStep(reverse, uphill, 27, pedal)
    const down = afterStep(ring, downhill, 27, pedal)
    assert.ok(up.speed < flat.speed && flat.speed < down.speed)
    assert.ok(Math.abs(up.speed + down.speed - 2 * flat.speed) < 1e-9)
  }
  for (const [course, at] of [
    [ring, downhill],
    [reverse, uphill],
  ] as const) {
    assert.equal(afterStep(course, at, 0, 0).speed, 0)
    const limited = afterStep(course, at, 100, 1)
    assert.equal(limited.speed, limited.kit.limit)
  }
})

test('racing arrows stay on the tarmac throughout both slopes and across the finish', () => {
  for (const c of [ring, reverse]) {
    const { mesh } = addGuide(new THREE.Group(), c)
    const pos = mesh.geometry.getAttribute('position')
    for (let v = 0; v < pos.count; v += 2) {
      const surface = c.heightAt((v / 2) * c.step)
      assert.ok(Math.abs(pos.getY(v) - surface - 0.038) < 0.00002)
      assert.equal(pos.getY(v + 1), pos.getY(v))
    }
    mesh.geometry.dispose()
    mesh.material.dispose()
  }
})

test('both front views stay fixed to the chassis when the road climbs or falls', () => {
  const camera = new THREE.PerspectiveCamera()
  const car = makeRace(ring, 1, defaults).cars[0]
  const root = new THREE.Group()
  for (const bumper of [false, true]) {
    root.position.set(0, 0, 0)
    root.quaternion.identity()
    frontCamera(camera, car, root, 16 / 9, 1, 0, bumper)
    const local = camera.position.clone()
    const lens = camera.quaternion.clone()
    if (bumper) assert.ok(local.z < -car.spec.length / 2 && local.y < 0.5)
    else assert.ok(local.z > -car.spec.length / 2 && local.y > 0.9)
    for (const c of [ring, reverse]) {
      const p = c.at(c.reversed ? uphill : downhill)
      root.position.set(p.x, p.height, p.z)
      root.rotation.set(Math.atan(p.grade), -Math.atan2(p.tx, -p.tz), 0, 'YXZ')
      root.rotateY(0.28)
      frontCamera(camera, car, root, 16 / 9, 1, 0, bumper)
      const inverse = root.quaternion.clone().invert()
      assert.ok(camera.position.sub(root.position).applyQuaternion(inverse).distanceTo(local) < 1e-8)
      assert.ok(inverse.multiply(camera.quaternion).angleTo(lens) < 1e-6)
    }
  }
})

test('camera controls cycle in either direction, rejecting obsolete preferences', () => {
  assert.deepEqual(cameras, ['chase', 'cockpit', 'windshield', 'bumper'])
  assert.ok(!isCamera('unknown') && !isCamera(null))
  for (const mode of cameras) {
    assert.ok(isCamera(mode))
    assert.equal(nextCamera(nextCamera(mode), true), mode)
  }
})
