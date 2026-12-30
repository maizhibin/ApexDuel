import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as THREE from 'three'
import { asphaltEdge, circuitFor, circuits } from '../src/game/circuit.ts'
import { drive } from '../src/game/dynamics.ts'
import { idleControls, makeRace, timeStep } from '../src/game/race.ts'
import { cornerSpeed, roadForces, wheelLoad } from '../src/game/road-forces.ts'
import { defaults, garage, vehicles } from '../src/game/vehicles.ts'
import { contactShadow } from '../src/render/contact-shadow.ts'
import { disposeGroup, solid } from '../src/render/graphics.ts'
import { makeTyre } from '../src/render/parts.ts'
import { compression, placeCar } from '../src/render/ride.ts'
import { addRoad } from '../src/render/road.ts'
import type { Surfaces } from '../src/render/surfaces.ts'
import { tyreRadius, tyreWidth } from '../src/render/wheels.ts'
import { stubBoards } from './road-canvas.ts'
import { rig } from './wheel-rig.ts'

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

test('chassis compression follows normal load through a bank even when the car slides sideways', () => {
  const p = circuits[1].at(242)
  const steady = compression(p, { speed: 30, slip: 0, yaw: 0 })
  const across = compression(p, { speed: 30, slip: 0, yaw: Math.PI / 2 })
  const sliding = compression(p, { speed: 24, slip: -18, yaw: Math.atan2(18, 24) })
  assert.ok(steady > 0 && across < 0)
  assert.ok(Math.abs(sliding - steady) < 1e-8)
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
  stubBoards(t)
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

test('all four tyre treads meet the actual speedway mesh across the kerb and its back face', (t) => {
  stubBoards(t)
  const ray = new THREE.Raycaster()
  ray.ray.direction.set(0, -1, 0)
  const vertex = new THREE.Vector3()
  for (const reverse of [false, true]) {
    const c = circuitFor(1, reverse)
    const root = new THREE.Group()
    const base = solid()
    addRoad(root, c, { base, road: base, paint: base, grass: base } as Surfaces)
    const meshes: THREE.Mesh[] = []
    root.traverse((o) => {
      if (o instanceof THREE.Mesh && o.material === base && !(o.geometry instanceof THREE.PlaneGeometry))
        meshes.push(o)
    })
    for (const model of ['formula', 'm4', 'lyra'] as const) {
      const car = makeRace(c, 1, { ...defaults, vehicles: [model, model] }).cars[0]
      const assembly = rig(model)
      const tyres = [true, false].map((front) =>
        makeTyre(tyreRadius(assembly.body, front), tyreWidth(assembly.body, front)),
      )
      for (const [s, x, yaw] of [
        [181, 7.84, 0],
        [242, -7.7, 0],
        [302, 8.1, 0.45],
        [520, -8.54, 0.14],
      ]) {
        const dir = reverse ? -1 : 1
        Object.assign(car, { distance: dir * s, offset: dir * x, yaw: dir * yaw })
        placeCar(c, c.at(car.distance, car.offset), assembly, car)
        assembly.group.updateMatrixWorld()
        for (const [i, wheel] of assembly.wheels.entries()) {
          const points = tyres[i % 2].getAttribute('position')
          let gap = Infinity
          for (let j = 0; j < points.count; j++) {
            vertex.fromBufferAttribute(points, j)
            if (vertex.y > -wheel.position.y + 0.12) continue
            vertex.applyMatrix4(wheel.matrixWorld)
            ray.ray.origin.copy(vertex).y += 0.2
            const hit = ray.intersectObjects(meshes, false)[0]
            if (hit) gap = Math.min(gap, vertex.y - hit.point.y)
          }
          assert.ok(Math.abs(gap) < 0.015, `${model} at ${s} m, wheel ${i}, gap ${gap} m`)
        }
      }
      for (const tyre of tyres) tyre.dispose()
    }
    disposeGroup(root)
  }
})

test('kerb roll and pitch follow the individual wheels and reset on a replay seek or ghost pose', () => {
  const c = circuits[0]
  for (const model of garage) {
    const car = makeRace(c, 1, { ...defaults, vehicles: [model, model] }).cars[0]
    const a = rig(model)
    const pose = { distance: 92, offset: 7.4, yaw: 0.24, rack: 0.12 }
    const p = c.at(pose.distance, pose.offset)
    Object.assign(car, pose, { distance: 90, coast: 2, spin: 38, rearSpin: 44 })
    placeCar(c, p, a, car)
    assert.ok(a.frame.rotation.x > 0 && a.frame.rotation.z > 0 && a.frame.position.y > 0, model)
    const snapshot = () => [
      ...a.wheels.map((w) => w.position.y),
      a.frame.position.y,
      a.frame.rotation.x,
      a.frame.rotation.z,
    ]
    const first = snapshot()
    placeCar(c, c.at(0), a, car, { ...pose, distance: 0, offset: 0, yaw: 0 })
    assert.equal(a.frame.position.y, 0)
    assert.equal(a.frame.rotation.z, 0)
    placeCar(c, p, a, car, pose)
    for (const [i, n] of snapshot().entries()) assert.ok(Math.abs(n - first[i]) < 1e-10, model)
  }
})

test('contact shadows fold over both kerbs without sliding off the tyres or retaining a crease', () => {
  const c = circuits[1]
  const car = makeRace(c, 1).cars[0]
  const a = rig(car.model)
  const { geometry, fit } = contactShadow()
  const { position, uv } = geometry.attributes
  const flat = position.array.slice()
  const texels = uv.array.slice()
  for (const side of [-1, 1]) {
    const offset = 7.72 * side
    const p = c.at(240, offset)
    Object.assign(car, { distance: 240, offset, yaw: 0.6 })
    placeCar(c, p, a, car)
    fit(c, p, a.group.quaternion, 240, offset)
    let crest = false
    for (let i = 0; i < position.count; i++) {
      assert.ok(Math.abs(position.getX(i) - (uv.getX(i) - 0.5) * 5) < 1e-6)
      assert.ok(Math.abs(position.getY(i) - (uv.getY(i) - 0.5) * 7.5) < 1e-6)
      const v = new THREE.Vector3(position.getX(i), position.getZ(i), -position.getY(i))
      v.applyQuaternion(a.group.quaternion).add(a.group.position)
      const q = c.at(240, side * (asphaltEdge + 0.82))
      if (Math.hypot(v.x - q.x, v.z - q.z) < 1e-4 && Math.abs(v.y - q.height - 0.072) < 1e-4)
        crest = true
    }
    assert.ok(crest)
  }
  fit(c, c.at(0), a.group.quaternion, 0, 0)
  assert.deepEqual(position.array, flat)
  assert.deepEqual(uv.array, texels)
  geometry.dispose()
})
