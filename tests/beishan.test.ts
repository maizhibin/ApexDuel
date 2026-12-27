import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as THREE from 'three'
import { asphaltEdge, circuitFor, circuits } from '../src/game/circuit.ts'
import { streetNetwork } from '../src/game/city-streets.ts'
import { hangzhouNearest } from '../src/game/hangzhou.ts'
import { conditions } from '../src/game/setup.ts'
import { avenueTrees, east, onBeishan, west } from '../src/render/beishan.ts'
import { heritagePlot } from '../src/render/beishan-houses.ts'
import { avenueLighting } from '../src/render/beishan-light.ts'
import { lakeHorizon } from '../src/render/beishan-sky.ts'
import { seats } from '../src/render/beishan-walk.ts'
import { sceneryShadow } from '../src/render/scenery-shadow.ts'

const city = circuits[circuits.findIndex((c) => c.series === 'city')]

test('Beishan follows the street across the lap seam and leaves the rest of West Lake alone', () => {
  for (const s of [west, west + 1, -0.1, 0, 18, east - 0.1]) {
    assert.equal(onBeishan(s, city.length), true)
    assert.equal(onBeishan(s < 0 ? city.length + s : s, city.length), true)
  }
  for (const s of [west - 1, city.length + west - 1, east, city.length / 2, city.length - 1100])
    assert.equal(onBeishan(s, city.length), false)
  assert.equal(heritagePlot(-20, -33), 'hall')
  assert.equal(heritagePlot(10.7, -234), 'arcade')
  assert.equal(heritagePlot(-20, -850), undefined)
})

test('the plane trees clear public roads, benches and signposts in both directions', () => {
  const reverse = circuitFor(city.index, true)
  const trees = avenueTrees(city)
  assert.deepEqual(trees, avenueTrees(city))
  const streets = streetNetwork()
  for (const side of [-1, 1]) {
    const row = trees.filter((t) => t.offset * side > 0)
    assert.ok(row.length > 35)
    for (const { s, offset } of row) {
      const p = city.at(s, offset)
      const q = reverse.at(-s, -offset)
      assert.ok(onBeishan(s, city.length))
      assert.ok(Math.hypot(p.x + q.x, p.z + q.z) < 0.01)
      // The 1.5 m tree guards must sit between road edge and lakeside walk.
      assert.ok(hangzhouNearest(p.x, p.z).distance > asphaltEdge + 0.75)
      assert.ok(streets.nearest(p.x, p.z).edge >= 4.2)
      if (side > 0) {
        assert.ok(seats.every((seat) => Math.abs(s - seat) > 2))
        assert.ok(Math.abs(s - 8) > 1.9 && Math.abs(s - 136) > 5.9)
      } else assert.ok(Math.abs(s - 34) > 4.7 && Math.abs(s - 228) > 5.9)
    }
  }
})

test('sky and water reuse two continuous azimuth bands from the local terrain', () => {
  const map = lakeHorizon()
  assert.equal(lakeHorizon(), map)
  assert.equal(map.wrapS, THREE.RepeatWrapping)
  const profile = map.image.data as Uint8Array
  assert.equal(profile.length, 2 * map.image.width)
  for (const band of [0, 1]) {
    const heights = profile.filter((_, i) => i % 2 === band)
    assert.ok(Math.max(...heights) > 40)
    assert.ok(Math.min(...heights) < 10)
    assert.ok(Math.max(...heights) < 255)
  }
})

test('the avenue shadow respects leaf masks and GPU limits, then releases on a venue change', () => {
  const root = new THREE.Group()
  const shadow = sceneryShadow(true)
  const crown = new THREE.MeshBasicMaterial({ map: new THREE.Texture(), alphaTest: 0.44 })
  crown.name = 'beishan-crown'
  const leaf = new THREE.Mesh(new THREE.PlaneGeometry(7, 9), crown)
  leaf.position.z = -278
  const stone = new THREE.MeshBasicMaterial()
  stone.name = 'beishan-iron'
  const post = new THREE.Mesh(new THREE.BoxGeometry(), stone)
  post.position.z = 230
  root.add(leaf, post, new THREE.Mesh(new THREE.PlaneGeometry(400, 500)))
  root.rotation.y = Math.PI
  const targets: (THREE.WebGLRenderTarget | THREE.WebGLRenderTarget<THREE.Texture[]>)[] = []
  let passes = 0
  const renderer: Parameters<typeof shadow.capture>[0] = {
    capabilities: { maxTextureSize: 2048 },
    getRenderTarget: () => null,
    setRenderTarget: (target) => {
      if (target) targets.push(target)
    },
    render(scene) {
      passes++
      assert.equal(scene.children.length, 2)
      const mesh = scene.children[0] as THREE.Mesh<THREE.BufferGeometry, THREE.MeshDepthMaterial>
      assert.equal(mesh.material.map, crown.map)
      assert.ok(mesh.material.alphaTest > 0.4)
      assert.ok(Math.abs(mesh.matrix.elements[14] - 278) < 0.001)
      assert.ok(Math.abs(mesh.matrixWorld.elements[14] - 278) < 0.001)
    },
  }
  const day = conditions('clear', 'day', 0)
  shadow.bind(root)
  shadow.capture(renderer, day, false)
  shadow.capture(renderer, day, false)
  assert.equal(passes, 1)
  assert.equal(targets[0].width, 2048)
  assert.ok(targets[0].height <= 1536)
  assert.equal(shadow.uniforms.canopyDepth.value, targets[0].depthTexture)
  let released = false
  targets[0].addEventListener('dispose', () => {
    released = true
  })
  shadow.bind(new THREE.Group())
  assert.ok(released)
  assert.equal(shadow.uniforms.canopyDepth.value, null)
  shadow.bind(root)
  shadow.capture(renderer, conditions('clear', 'night', 0), false)
  assert.equal(passes, 1)
  shadow.capture(renderer, day, false)
  assert.equal(passes, 2)
})

test('garage previews, other circuits and snow do not inherit daylight from the avenue', () => {
  const street = avenueLighting()
  const root = new THREE.Group()
  const car = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial())
  const day = conditions('clear', 'day', 0)
  const before = car.material.onBeforeCompile
  street.bind(root, false)
  street.car(car)
  street.expose(day)
  assert.equal(car.material.onBeforeCompile, before)
  assert.equal(street.uniforms.streetSun.value, 0)
  street.bind(root, true)
  street.car(car)
  const hook = car.material.onBeforeCompile
  assert.notEqual(hook, before)
  street.car(car)
  assert.equal(car.material.onBeforeCompile, hook)
  street.expose(day)
  assert.ok(street.uniforms.streetSun.value > 0)
  street.hide()
  assert.equal(street.uniforms.streetSun.value, 0)
  for (const weather of [conditions('clear', 'night', 0), conditions('snow', 'day', 0)]) {
    street.expose(weather)
    assert.equal(street.uniforms.streetSun.value, 0)
  }
  street.bind(root, false)
  street.expose(day)
  assert.equal(street.uniforms.streetSun.value, 0)
})
