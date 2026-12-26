import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as THREE from 'three'
import { circuits } from '../src/game/circuit.ts'
import { idleControls, makeRace, stepRace, timeStep } from '../src/game/race.ts'
import { conditions, factory, lampsOn } from '../src/game/setup.ts'
import { defaults } from '../src/game/vehicles.ts'
import { lightDirection, probeKey } from '../src/render/daylight.ts'
import { sceneryShadow, shadowBounds } from '../src/render/scenery-shadow.ts'

test('dusk keeps auto lamps on across a shower without changing grip, water or manual overrides', () => {
  for (const second of [0, 10, 26, 43, 56, 74]) {
    const dusk = conditions('showers', 'dusk', second)
    const day = conditions('showers', 'day', second)
    assert.equal(dusk.dusk, true)
    assert.equal(dusk.night, false)
    assert.equal(dusk.water, day.water)
    assert.equal(dusk.rain, day.rain)
    assert.equal(lampsOn('auto', dusk), true)
    assert.equal(lampsOn('off', dusk), false)
  }
  const grid = (time: 'day' | 'dusk') =>
    makeRace(circuits[0], 1, {
      ...defaults,
      time,
      weather: 'showers',
      duelOpponents: 2,
      setup: [factory(), { ...factory(), lamps: 'off' }],
    })
  const day = grid('day')
  const dusk = grid('dusk')
  const idle = idleControls()
  for (const seconds of [26, 73]) {
    for (const race of [day, dusk]) {
      race.phase = 'racing'
      race.elapsed = seconds
      stepRace(race, [idle, idle])
      assert.ok(race.elapsed >= seconds + timeStep)
    }
    assert.deepEqual(
      dusk.cars.map((c) => c.lights),
      [true, false, true, true],
    )
    assert.deepEqual(
      dusk.cars.map((c) => c.spec.grip),
      day.cars.map((c) => c.spec.grip),
    )
  }
})

test('paint reflections change once per lighting regime and follow the same sun as the cockpit', () => {
  const keys = new Set<number>()
  for (const time of ['day', 'dusk', 'night'] as const) {
    const sky = conditions('clear', time, 0)
    const direction = lightDirection(sky)
    assert.ok(Math.abs(direction.length() - 1) < 1e-6)
    assert.ok(direction.y > 0)
    if (time === 'dusk') assert.ok(direction.y < 0.25 && direction.z < 0)
    for (const weather of ['clear', 'snow', 'rain'] as const) {
      const state = conditions(weather, time, 0)
      keys.add(probeKey(state))
      assert.equal(lightDirection(state), direction)
    }
    const shower = (s: number) => probeKey(conditions('showers', time, s))
    assert.equal(shower(0), shower(7))
    assert.notEqual(shower(7), shower(24))
    assert.equal(shower(24), shower(30))
    assert.equal(shower(43), shower(74))
  }
  assert.equal(keys.size, 9)
})

test('the static shadow camera fits high and low terrain with a bounded texture per track', () => {
  const bounds = new THREE.Box3(
    new THREE.Vector3(-1521, -112, -3614),
    new THREE.Vector3(1871, 242, 2912),
  )
  for (const time of ['day', 'dusk'] as const) {
    const sun = lightDirection(conditions('clear', time, 0))
    const { camera, width, height } = shadowBounds(bounds, sun)
    assert.ok(width <= 1536 && height <= 1024)
    assert.ok(camera.getWorldDirection(new THREE.Vector3()).dot(sun) < -0.9999)
    for (const x of [bounds.min.x, bounds.max.x])
      for (const y of [bounds.min.y, bounds.max.y])
        for (const z of [bounds.min.z, bounds.max.z]) {
          const clip = new THREE.Vector3(x, y, z).project(camera)
          assert.ok(clip.toArray().every((v) => Math.abs(v) < 1))
        }
  }
})

test('static shadows use reversed scenery transforms and reuse one pass until the sun changes', () => {
  const root = new THREE.Group()
  const bridge = new THREE.Group()
  bridge.name = 'scenery-bridge'
  root.add(bridge)
  root.rotation.y = Math.PI
  const pillar = new THREE.Mesh(new THREE.BoxGeometry(2, 35, 3))
  pillar.position.set(14, 16, -158)
  bridge.add(pillar)
  const tree = new THREE.Mesh(new THREE.PlaneGeometry(6, 12), new THREE.MeshBasicMaterial())
  tree.material.name = 'canopy'
  root.add(tree, new THREE.Mesh(new THREE.PlaneGeometry(50, 250)))
  const shadows = sceneryShadow()
  shadows.bind(root)
  let passes = 0
  const renderer: Parameters<typeof shadows.capture>[0] = {
    getRenderTarget: () => null,
    setRenderTarget: () => {},
    render(scene) {
      passes++
      assert.equal(scene.children.length, 2)
      const position = new THREE.Vector3().setFromMatrixPosition(scene.children[0].matrix)
      assert.ok(position.distanceTo(new THREE.Vector3(-14, 16, 158)) < 1e-6)
    },
  }
  for (const s of [0, 9, 27, 41, 52, 73])
    shadows.capture(renderer, conditions('showers', 'day', s), false)
  assert.equal(passes, 1)
  shadows.capture(renderer, conditions('clear', 'night', 0), false)
  assert.equal(shadows.uniforms.canopyStrength.value, 0)
  assert.equal(passes, 1)
  const dusk = conditions('clear', 'dusk', 0)
  shadows.capture(renderer, dusk, false)
  assert.equal(passes, 2)
  shadows.capture(renderer, dusk, true)
  assert.equal(passes, 3)
  shadows.bind(new THREE.Group())
  shadows.capture(renderer, dusk, true)
  assert.equal(shadows.uniforms.canopyStrength.value, 0)
  assert.equal(passes, 3)
})
