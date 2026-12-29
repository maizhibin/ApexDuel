import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as THREE from 'three'
import { circuitFor, circuits } from '../src/game/circuit.ts'
import { conditions } from '../src/game/setup.ts'
import { lightDirection, lightInterval, localLighting } from '../src/render/daylight.ts'
import type { ShadowRenderer } from '../src/render/scenery-shadow.ts'
import { trackHorizon } from '../src/render/track-horizon.ts'
import { trackField } from '../src/render/track-light.ts'

const ring = circuits[7]
const reverse = circuitFor(ring.index, true)

test('only the Ring opts in and reversing rotates the light with the course', () => {
  assert.deepEqual(circuits.filter(localLighting), [ring])
  assert.ok(localLighting(reverse))
  for (const time of ['day', 'dusk', 'night'] as const) {
    const sky = conditions('clear', time, 0)
    const sun = lightDirection(sky, ring)
    assert.ok(Math.abs(sun.length() - 1) < 1e-12)
    assert.equal(lightDirection(sky, circuits[0]), lightDirection(sky))
    assert.deepEqual(lightDirection(sky, reverse).toArray(), [-sun.x, sun.y, -sun.z])
    assert.equal(lightDirection(conditions('rain', time, 30), ring), sun)
  }
})

test('adjacent samples have different slots across the grid in either direction', () => {
  for (const length of [ring.length, 3831.2, 245])
    for (const spacing of [16, 24, 80]) {
      const { step } = lightInterval(0, length, spacing)
      const before = lightInterval(-0.0001, length, spacing)
      assert.equal(before.second, 0)
      assert.ok(before.blend > 0.99999)
      for (let i = -2; i < Math.round(length / step) + 2; i++) {
        const sample = lightInterval((i + 0.5) * step, length, spacing)
        const next = lightInterval((i + 1.5) * step, length, spacing)
        assert.notEqual(sample.first % 2, sample.second % 2)
        assert.equal(next.first, sample.second)
        assert.ok(Math.abs(sample.blend - 0.5) < 1e-8)
      }
    }
})

test('the two horizon profiles reuse terrain samples until the next station or circuit', () => {
  const horizon = trackHorizon()
  const at = horizon.update(ring, 0)
  const start = horizon.texture.version
  assert.equal(at, 0)
  assert.ok(horizon.update(ring, 12) > 0)
  assert.equal(horizon.texture.version, start)
  assert.equal(horizon.update(ring, ring.length), 0)
  const data = horizon.texture.image.data
  assert.ok(data)
  assert.ok(new Set(data).size > 8)
  horizon.update(ring, 91)
  assert.equal(horizon.texture.version, start + 1)
  horizon.update(reverse, 91)
  assert.equal(horizon.texture.version, start + 3)
  horizon.dispose()
})

test('each driver reuses one local depth target and picks up streamed hills, rails and leaves', () => {
  const field = trackField()
  const root = new THREE.Group()
  const base = new THREE.MeshBasicMaterial()
  const grass = new THREE.MeshBasicMaterial()
  const leaf = new THREE.MeshBasicMaterial({ map: new THREE.Texture() })
  leaf.name = 'canopy'
  const hill = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), grass)
  const rail = new THREE.Mesh(new THREE.BoxGeometry(), base)
  const tree = new THREE.Mesh(new THREE.PlaneGeometry(), leaf)
  const verge = new THREE.Mesh(new THREE.BufferGeometry(), grass)
  root.rotation.y = Math.PI
  rail.position.x = 8
  root.add(hill, rail, tree, verge)
  let passes = 0
  const prior = new THREE.WebGLRenderTarget()
  let active: Parameters<ShadowRenderer['setRenderTarget']>[0] = prior
  const renderer: ShadowRenderer = {
    capabilities: { maxTextureSize: 2048 },
    getRenderTarget: () => prior,
    setRenderTarget: (target) => {
      active = target
    },
    render(scene) {
      passes++
      assert.ok(active && active !== prior)
      assert.equal(active.width, passes === 5 ? 1024 : 2048)
      assert.equal(scene.children.length, rail.parent ? 3 : 2)
      assert.equal(scene.children[0].matrix.elements[13], -0.65)
      if (rail.parent) assert.equal(scene.children[1].matrix.elements[12], -8)
      const material = (scene.children.at(-1) as THREE.Mesh).material
      assert.ok(material instanceof THREE.MeshDepthMaterial)
      assert.equal(material.map, leaf.map)
      assert.ok(material.alphaTest > 0)
    },
  }
  const day = lightDirection(conditions('clear', 'day', 0), ring)
  const point = new THREE.Vector3()
  field.bind(root, { base, grass })
  field.capture(renderer, point, 0, day, 1)
  const first = field.uniforms.localDepth.value
  assert.ok(first)
  assert.equal(active, prior)
  field.capture(renderer, point.set(300, 4, 100), 1, day, 1)
  assert.notEqual(first, field.uniforms.localDepth.value)
  rail.removeFromParent()
  field.capture(renderer, point.set(23, 0, 0), 0, day, 0.65)
  assert.equal(passes, 2)
  assert.equal(field.uniforms.localDepth.value, first)
  assert.equal(field.uniforms.localSun.value, 0.65)
  field.capture(renderer, point.set(24, 0, 0), 0, day, 1)
  assert.equal(passes, 3)
  field.invalidate()
  field.capture(renderer, point, 0, day, 0)
  assert.equal(field.uniforms.localSun.value, 0)
  assert.equal(passes, 3)
  field.capture(renderer, point, 0, day, 1)
  assert.equal(passes, 4)
  field.bind(root, { base, grass }, true)
  field.capture(renderer, point, 0, day, 1)
  assert.equal(passes, 5)
  field.bind()
  field.capture(renderer, point, 0, day, 1)
  assert.equal(field.uniforms.localSun.value, 0)
  assert.equal(field.uniforms.localDepth.value, null)
  assert.equal(passes, 5)
})
