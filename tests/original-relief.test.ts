import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as THREE from 'three'
import { asphaltEdge, circuitFor, circuits } from '../src/game/circuit.ts'
import { drive } from '../src/game/dynamics.ts'
import { idleControls, makeRace, timeStep } from '../src/game/race.ts'
import { cornerSpeed, roadForces, wheelLoad } from '../src/game/road-forces.ts'
import { vehicles } from '../src/game/vehicles.ts'
import { disposeGroup, solid } from '../src/render/graphics.ts'
import { addRoad } from '../src/render/road.ts'
import type { Surfaces } from '../src/render/surfaces.ts'

test('each original has a distinct climb and descent, with a level starting grid in both directions', () => {
  for (const [id, rise] of [
    [0, 30],
    [1, 14],
    [2, 40],
    [8, 18],
    [9, 58],
    [10, 64],
    [11, 78],
  ]) {
    for (const reverse of [false, true]) {
      const c = circuitFor(id, reverse)
      const h = c.samples.map((p) => p.height)
      const grades = c.samples.map((p) => p.grade)
      assert.equal(c.series, 'original')
      assert.ok(c.elevated && !c.surveyed, c.name)
      assert.ok(Math.abs(Math.max(...h) - Math.min(...h) - rise) < 0.01, c.name)
      assert.ok(Math.max(...grades) > 0.035 && Math.min(...grades) < -0.035, c.name)
      for (let s = -116; s <= 100; s++) {
        for (const x of [-asphaltEdge, 0, asphaltEdge]) {
          const p = c.at(s, x)
          assert.equal(p.height, 0)
          assert.equal(p.grade, 0)
          assert.equal(Math.abs(p.bank ?? 0), 0)
        }
      }
    }
  }
})

test('all four Skywing bends lean inward and carry more speed in either direction', () => {
  for (const reverse of [false, true]) {
    const c = circuitFor(1, reverse)
    const dir = reverse ? -1 : 1
    for (const [s, degrees] of [
      [230, 18],
      [560, 14],
      [830, 15],
      [1150, 18],
    ]) {
      const p = c.at(s * dir)
      const high = c.at(s * dir, -dir * asphaltEdge)
      const low = c.at(s * dir, dir * asphaltEdge)
      const bank = Math.tan((degrees * Math.PI) / 180)
      assert.ok(p.bend * dir > 0.006)
      assert.ok(Math.abs((p.bank ?? 0) + dir * bank) < 1e-6)
      assert.ok(Math.abs(high.height - low.height - 2 * bank * asphaltEdge) < 1e-5)
      const forces = roadForces(p)
      assert.ok(forces && forces.assist > 2)
      const speed = (b: number) =>
        cornerSpeed(vehicles.m4, p.bend, 0.8, 100, roadForces({ ...p, bank: b }))
      assert.ok(speed(p.bank ?? 0) > speed(0) + 3)
      const car = makeRace(c, 1).cars[0]
      car.distance = s * dir
      car.offset = 0
      car.speed = 32
      drive(c, car, idleControls(), timeStep)
      assert.ok(car.slip * dir > 0)
    }
    for (const s of [0, 400, 698, 980]) assert.equal(Math.abs(c.at(s * dir).bank ?? 0), 0)
    for (let s = 0; s < c.length; s++) {
      const p = c.at(s),
        next = c.at(s + 1)
      assert.ok(Math.abs((p.bank ?? 0) - (next.bank ?? 0)) < 0.006)
      for (const side of [-asphaltEdge, asphaltEdge]) {
        const a = c.at(s - 1, side),
          b = c.at(s + 1, side)
        const grade = (b.height - a.height) / Math.hypot(b.x - a.x, b.z - a.z)
        assert.ok(Math.abs(grade - c.at(s, side).grade) < 0.002, `lane slope at ${s} m`)
      }
    }
  }
})

test('tyre load reflects the crest and compression of the original circuits', () => {
  for (const i of [0, 1, 2, 8, 9]) {
    const c = circuits[i]
    const loads = c.samples.map((p) => wheelLoad(roadForces(p), 40 ** 2))
    assert.ok(Math.min(...loads) < 0.98 && Math.max(...loads) > 1.02, c.name)
  }
})

test('banked straights have a downhill pull but no fictitious cornering assistance', () => {
  for (const reverse of [false, true]) {
    const c = circuitFor(1, reverse)
    const dir = reverse ? -1 : 1
    // The bank is still coming off after the first clockwise arc.
    for (let d = 330; d <= 360; d++) {
      const p = c.at(dir * d, -dir * 2)
      const forces = roadForces(p)
      assert.ok(forces && forces.side * dir > 0)
      assert.equal(Math.abs(forces.assist), 0, `false turn at ${d} m`)
    }
  }
})

test('slope follows the shorter inside lane on original hillside bends', () => {
  for (const c of circuits.filter((c) => c.elevation)) {
    for (let d = 0; d < c.length; d++) {
      for (const x of [-asphaltEdge, asphaltEdge]) {
        const a = c.at(d - 1, x)
        const b = c.at(d + 1, x)
        const grade = (b.height - a.height) / Math.hypot(b.x - a.x, b.z - a.z)
        // Curvature is smoothed over 8 m at the joins between arcs and straights.
        const tolerance = Math.abs(a.bend - b.bend) < 1e-5 ? 0.0003 : 0.005
        assert.ok(Math.abs(grade - c.at(d, x).grade) < tolerance, `${c.name} at ${d} m`)
      }
    }
  }
})

test('the rendered speedway meets the tyre plane through each banking transition', (t) => {
  // Only the asphalt mesh matters here. Stub the canvas used for braking boards.
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'document')
  const noop = () => {}
  const ctx = { fillRect: noop, fillText: noop, beginPath: noop, moveTo: noop, lineTo: noop, fill: noop }
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: { createElement: () => ({ getContext: () => ctx }) },
  })
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'document', previous)
    else Reflect.deleteProperty(globalThis, 'document')
  })
  for (const reverse of [false, true]) {
    const root = new THREE.Group()
    const c = circuitFor(1, reverse)
    const base = solid()
    const road = solid()
    addRoad(root, c, { base, road, grass: base } as Surfaces)
    const meshes: THREE.Mesh[] = []
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.material === road) meshes.push(obj)
    })
    const ray = new THREE.Raycaster()
    ray.ray.direction.set(0, -1, 0)
    for (let d = 0.5; d < c.length; d += 3) {
      for (const offset of [-7, -3, 0, 3, 7]) {
        const p = c.at(d, offset)
        ray.ray.origin.set(p.x, p.height + 1, p.z)
        const hit = ray.intersectObjects(meshes, false)[0]
        assert.ok(hit && Math.abs(hit.distance - 1) < 0.012, `asphalt at ${d} m, offset ${offset} m`)
      }
    }
    disposeGroup(root)
  }
})
