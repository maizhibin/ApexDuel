import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as THREE from 'three'
import { asphaltEdge, circuitFor, circuits, wrap } from '../src/game/circuit.ts'
import { makeRace } from '../src/game/race.ts'
import { disposeGroup, solid } from '../src/render/graphics.ts'
import { addRoad, brakingMarkers } from '../src/render/road.ts'
import type { Surfaces } from '../src/render/surfaces.ts'
import { stubBoards } from './road-canvas.ts'

const courses = circuits
  .filter((c) => c.series === 'original')
  .flatMap((c) => [c, circuitFor(c.index, true)])

test('the first braking sequence uses the full straight across the timing line in either direction', () => {
  for (const c of courses) {
    const entry = c.samples.findIndex((p) => Math.abs(p.bend) > 0.004) * c.step
    const first = brakingMarkers(c).slice(0, 4)
    assert.deepEqual(
      first.map((m) => m.metres),
      [200, 150, 100, 50],
      c.name,
    )
    for (const { distance, metres } of first) {
      assert.ok(distance >= 0 && distance < c.length)
      assert.ok(Math.abs(wrap(entry - distance, c.length) - metres) < 1e-6, c.name)
    }
  }
})

test('distance boards are outside the upcoming bend and never point through an earlier turn', () => {
  for (const c of courses) {
    for (const { distance, side, metres } of brakingMarkers(c)) {
      const entry = distance + metres
      assert.ok(side * c.at(entry).bend < -0.004 + 1e-10, c.name)
      for (let back = c.step; back < metres; back += c.step) {
        assert.ok(Math.abs(c.at(entry - back).bend) <= 0.004 + 1e-10, c.name)
      }
    }
  }
})

test('one atlas places every number in front of the wire fence and clear of the racing surface', (t) => {
  stubBoards(t)
  for (const c of courses) {
    const root = new THREE.Group()
    const base = solid()
    const race = makeRace(c, 1)
    const stream = addRoad(root, c, { base, road: base, grass: base } as Surfaces)
    const ray = new THREE.Raycaster()
    const faces = root.children.filter(
      (o): o is THREE.Mesh => o instanceof THREE.Mesh && o.material.map?.image.width === 1024,
    )
    assert.equal(faces.length, 1)
    const { position, uv } = faces[0].geometry.attributes
    const markers = brakingMarkers(c)
    assert.equal(position.count, markers.length * 4)
    for (const [i, { distance, side, metres }] of markers.entries()) {
      const p = c.at(distance)
      for (let j = i * 4; j < i * 4 + 4; j++) {
        const dx = position.getX(j) - p.x
        const dz = position.getZ(j) - p.z
        const lane = p.tx * dz - p.tz * dx
        const height = position.getY(j) - c.at(distance, lane).height
        assert.ok(Math.abs(dx * p.tx + dz * p.tz) < 0.001, c.name)
        assert.ok(lane * side > asphaltEdge + 0.5 && lane * side < c.wall - 0.1, c.name)
        assert.ok(height > 2.4 && height < 5, c.name)
      }
      const left = uv.getX(4 * i)
      assert.equal(200 * (1 - left), metres)
      assert.equal(uv.getX(4 * i + 1) - left, 0.25)

      // Stream the actual fence at this corner and sight the board from a cockpit.
      race.cars[0].distance = distance - 35
      stream(race)
      const eye = c.at(race.cars[0].distance)
      const target = new THREE.Vector3()
        .fromBufferAttribute(position, i * 4)
        .lerp(new THREE.Vector3().fromBufferAttribute(position, i * 4 + 2), 0.5)
      ray.ray.origin.set(eye.x, eye.height + 1.24, eye.z)
      ray.far = target.distanceTo(ray.ray.origin) + 0.01
      ray.ray.direction.subVectors(target, ray.ray.origin).normalize()
      const hit = ray.intersectObject(root)[0]
      assert.ok(hit?.object === faces[0] && hit.face?.a === i * 4, `${c.name} at ${distance} m`)
    }
    disposeGroup(root)
  }
})
