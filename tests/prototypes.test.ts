import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as THREE from 'three'
import { circuits } from '../src/game/circuit.ts'
import { idleControls, makeRace, stepRace } from '../src/game/race.ts'
import { factory } from '../src/game/setup.ts'
import { defaults, garage, isPrototype, startingField, vehicles } from '../src/game/vehicles.ts'
import { frontCamera } from '../src/render/front-camera.ts'
import { archRadius, prototypeNose, prototypeSurface } from '../src/render/prototype-body.ts'

test('the APEX grid appends the two GTs and two closed prototypes without reordering saved picks', () => {
  assert.deepEqual(garage.slice(0, 17), [
    'm4',
    'amg',
    'huracan',
    'gt3r',
    'formula',
    'f296',
    'm720',
    'r8',
    'gtr',
    'c8',
    'vantage',
    'mustang',
    'rcf',
    'lyra',
    'vela',
    'orion',
    'nova',
  ])
  assert.deepEqual(defaults.vehicles, ['m4', 'huracan'])
  assert.ok(vehicles.lyra.front + vehicles.lyra.rear > vehicles.vela.front + vehicles.vela.rear)
  assert.ok(vehicles.vela.response > vehicles.lyra.response)
  assert.ok(vehicles.orion.top > vehicles.nova.top)
  assert.ok(vehicles.orion.aero < vehicles.nova.aero)
})

test('P1 wheel arches clear the tyre envelope and join their lamp housings on both sides', () => {
  for (const model of garage.filter(isPrototype)) {
    const p = prototypeSurface(model)
    for (const rows of [p.profile.hull, p.profile.pods, p.profile.canopy]) {
      for (let i = 1; i < rows.length; i++) assert.ok(rows[i][0] > rows[i - 1][0], model)
    }
    assert.ok(-p.spec.length / 2 < p.z0 && p.z1 < p.spec.length / 2)
    for (const sign of [-1, 1]) {
      for (const axis of [-p.spec.front, p.spec.rear]) {
        assert.equal(p.shoulder(sign, 1, axis)[0], (sign * p.spec.width) / 2)
        for (let j = 0; j <= 50; j++) {
          const z = axis - archRadius * Math.cos((j * Math.PI) / 50)
          const expected = 0.341 + archRadius * Math.sin((j * Math.PI) / 50)
          assert.ok(Math.abs(p.opening(z) - expected) < 1e-6)
          assert.ok(p.shoulder(sign, 1, z)[1] > expected, model)
        }
      }
      for (let j = 0; j <= 10; j++) {
        const start = new THREE.Vector3(...p.noseFace(sign, 1, j / 10))
        const side = new THREE.Vector3(...p.flank(sign, p.z0, j / 10))
        assert.ok(start.distanceTo(side) < 1e-6, model)
      }
    }
  }
})

test('prototype glass clears the helmet and mounts, and no hood panel crosses the dashboard', () => {
  for (const model of garage.filter(isPrototype)) {
    const p = prototypeSurface(model)
    const [x, y, z] = p.profile.seat
    assert.ok(p.dome(0, z)[1] > y + 0.158 && p.dome(1, z)[0] > Math.abs(x) + 0.135, model)
    const [car] = makeRace(circuits[0], 1, { ...defaults, vehicles: [model, 'm4'] }).cars
    const camera = new THREE.PerspectiveCamera()
    const chassis = new THREE.Group()
    frontCamera(camera, car, chassis, 16 / 9, 0, 0, false)
    assert.ok(camera.position.y > p.dome(0, camera.position.z)[1] + 0.081, model)
    assert.ok(camera.position.z > p.profile.canopy[0][0] && camera.position.z < p.profile.roof[0], model)
    frontCamera(camera, car, chassis, 9 / 16, 0, 0, true)
    assert.ok(camera.position.z < -car.spec.length / 2)
    const nose = new THREE.Group()
    const paint = new THREE.MeshBasicMaterial()
    prototypeNose(nose, { paint, white: paint, accent: paint, carbon: paint, pattern: 0 }, p, true)
    nose.position.set(-x, -y, -z)
    const bounds = new THREE.Box3().setFromObject(nose)
    assert.ok(bounds.max.z < -1 && bounds.min.z < -2.3, model)
    assert.ok(bounds.max.y < -0.035, model)
    assert.ok(bounds.min.x < -0.8 && bounds.max.x > 0.8, model)
    for (const piece of nose.children) {
      assert.ok(piece instanceof THREE.Mesh)
      piece.geometry.dispose()
    }
    paint.dispose()
  }
})

test('prototype opponents alternate by row, independent of GT and Formula selections', () => {
  assert.deepEqual(
    startingField({ ...defaults, mode: 'solo', opponents: 5, vehicles: ['orion', 'formula'] }),
    ['orion', 'nova', 'orion', 'nova', 'orion', 'nova'],
  )
  assert.deepEqual(startingField({ ...defaults, duelOpponents: 4, vehicles: ['nova', 'formula'] }), [
    'nova',
    'formula',
    'orion',
    'formula',
    'nova',
    'formula',
  ])
  assert.deepEqual(startingField({ ...defaults, duelOpponents: 4, vehicles: ['vela', 'orion'] }), [
    'vela',
    'orion',
    'm4',
    'nova',
    'amg',
    'orion',
  ])
  assert.deepEqual(startingField({ ...defaults, duelOpponents: 4, vehicles: ['nova', 'orion'] }), [
    'nova',
    'orion',
    'orion',
    'nova',
    'nova',
    'orion',
  ])
})

test('a five-rival P1 field finishes in a night shower while the player keeps independent tuning', () => {
  const race = makeRace(circuits[0], 1, {
    ...defaults,
    mode: 'solo',
    vehicles: ['nova', 'lyra'],
    opponents: 5,
    time: 'night',
    weather: 'showers',
    setup: [{ ...factory(), maximum: 264, tyre: 'wet', paint: 8, pattern: 3 }, factory()],
  })
  const [player, ...ai] = race.cars
  assert.deepEqual(
    [player.paint, player.pattern, player.kit.tyre, player.kit.limit],
    [8, 3, 'wet', 264 / 3.6],
  )
  assert.ok(ai.every((c) => c.lights && c.kit.tyre === 'sport' && c.kit.limit > player.kit.limit))
  const controls = [idleControls(), idleControls()] as const
  race.phase = 'racing'
  while (race.elapsed < 140 && ai.some((c) => c.finish === null)) stepRace(race, controls)
  assert.ok(ai.every((c) => c.finish !== null && c.lapTimes.length === 1))
  assert.equal(player.finish, null)
})
