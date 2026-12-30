import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import {
  casterLayer,
  compactIndex,
  distanceWheel,
  farCar,
  raceDetail,
} from '../src/render/car-detail.ts'

test('distance switches have hysteresis and track the size of each viewport', () => {
  assert.equal(farCar(31 ** 2, 1620, false), false)
  assert.equal(farCar(34 ** 2, 1620, false), true)
  assert.equal(farCar(31 ** 2, 1620, true), true)
  assert.equal(farCar(26 ** 2, 1620, true), false)
  assert.equal(farCar(31 ** 2, 2160, true), false)
  assert.equal(farCar(20 ** 2, 200, true), false)
  assert.equal(farCar(55 ** 2, 4000, false), true)
})

test('a smaller index keeps triangle boundaries and leaves small and non-indexed parts alone', () => {
  const panel = new THREE.PlaneGeometry(2, 2, 96, 96)
  const source = panel.index?.array.slice()
  const reduced = compactIndex(panel, 0.05)
  assert.ok(reduced && source && reduced.count < source.length / 3)
  for (let i = 0; i < reduced.count; i += 3) {
    const triangle: number[] = [reduced.getX(i), reduced.getX(i + 1), reduced.getX(i + 2)]
    assert.equal(new Set(triangle).size, 3)
    assert.ok(triangle.every((index) => index >= 0 && index < panel.attributes.position.count))
  }
  assert.deepEqual(panel.index?.array, source)
  assert.equal(compactIndex(new THREE.BoxGeometry(), 0.05), undefined)
  assert.equal(compactIndex(panel, 20), undefined)
  assert.equal(compactIndex(panel.toNonIndexed(), 0.05), undefined)
})

test('thin wings keep their upper face and outboard endplates in the distance', () => {
  // Both skins fit inside one cell. Put the hidden skin first in the buffer.
  for (const side of [-1, 0, 1]) {
    const wing = new THREE.BoxGeometry(1.8, 0.014, 0.22, 64, 1, 16)
    wing.rotateZ(Math.PI - (side * Math.PI) / 2).translate(side, 0, 0)
    const reduced = compactIndex(wing, 0.05)
    assert.ok(reduced)
    const { normal, position } = wing.attributes
    let checked = 0
    for (let j = 0; j < reduced.count; j++) {
      const i = reduced.getX(j)
      const span = side ? position.getY(i) : position.getX(i)
      if (Math.abs(span) > 0.7 || Math.abs(position.getZ(i)) > 0.075) continue
      const outward = side ? side * normal.getX(i) : normal.getY(i)
      assert.ok(outward > 0.99, `side ${side} chose the inner surface`)
      checked++
    }
    assert.ok(checked > 0)
    wing.dispose()
  }
})

test('a compact wheel faces its own side, keeps the tyre profile and has outward tread normals', () => {
  for (const side of [-1, 1]) {
    const wheel = distanceWheel(0.34, 0.135, side)
    wheel.computeBoundingBox()
    const size = wheel.boundingBox?.getSize(new THREE.Vector3())
    assert.ok(size && Math.abs(size.y - 0.68) < 1e-5 && Math.abs(size.z - 0.68) < 1e-5)
    assert.ok(Math.abs(size.x - 0.135 * 2.12) < 1e-5)
    const { normal, position, color } = wheel.attributes
    assert.equal(color.count, position.count)
    assert.ok(position.getX(0) * side > 0.135)
    assert.ok(normal.getX(1) * side > 0)
    for (let i = 0; i < position.count; i++) {
      if (Math.abs(position.getZ(i)) > 0.339) assert.ok(normal.getZ(i) * position.getZ(i) > 0.26)
    }
  }
})

test('switching from a reflection to the grid restores paint, wheels and hidden parts exactly', () => {
  const frame = new THREE.Group(),
    wheel = new THREE.Group()
  wheel.position.set(0.87, 0.33, 1.3)
  wheel.rotation.set(1, 0.2, 0)
  const tyre = new THREE.Mesh(
    new THREE.BoxGeometry(0.27, 0.66, 0.66),
    new THREE.MeshStandardMaterial({ name: 'tyre', map: new THREE.Texture() }),
  )
  const rotor = new THREE.Mesh(
    new THREE.BoxGeometry(0.023, 0.35, 0.35),
    new THREE.MeshStandardMaterial({ name: 'front-disc', map: new THREE.Texture() }),
  )
  const hidden = new THREE.Group()
  hidden.visible = false
  wheel.add(rotor, tyre, hidden)
  const geometry = new THREE.PlaneGeometry(2, 2, 72, 72)
  const paint = new THREE.Mesh(geometry, new THREE.MeshPhysicalMaterial({ color: 0xff5533 }))
  const decal = new THREE.Mesh(
    new THREE.PlaneGeometry(),
    new THREE.MeshStandardMaterial({ map: new THREE.Texture() }),
  )
  const light = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial())
  const trim = new THREE.Mesh(
    new THREE.BoxGeometry(),
    new THREE.MeshStandardMaterial({ color: 0x886633 }),
  )
  const moved = trim.clone()
  moved.position.y = 2
  const glass = new THREE.Mesh(
    new THREE.BoxGeometry(),
    new THREE.MeshStandardMaterial({ transparent: true }),
  )
  frame.add(paint, decal, light, trim, glass, moved)
  paint.castShadow = trim.castShadow = tyre.castShadow = true
  const show = raceDetail({ frame, wheels: [wheel] })
  const count = frame.children.length
  assert.ok(tyre.visible && trim.visible)
  show(true)
  const compact = paint.geometry
  assert.notEqual(compact, geometry)
  assert.equal(compact.attributes.position, geometry.attributes.position)
  assert.equal(compact.attributes.uv, geometry.attributes.uv)
  assert.equal(compact.attributes.normal, geometry.attributes.normal)
  assert.ok(!trim.visible && !tyre.visible && wheel.children.at(-1)?.visible)
  const farWheel = wheel.children.at(-1)
  assert.ok(farWheel instanceof THREE.Mesh && !rotor.visible)
  farWheel.geometry.computeBoundingBox()
  assert.ok(Math.abs(farWheel.geometry.boundingBox.max.y - 0.33) < 1e-6)
  assert.ok(moved.visible && decal.visible && light.visible && glass.visible)
  assert.equal(wheel.rotation.y, 0.2)
  // The mobile depth pass borrows the reduced index, never the visible
  // wheel or paint. Reflections must be able to switch back every frame.
  const camera = new THREE.PerspectiveCamera()
  const shadow = new THREE.DirectionalLight().shadow.camera
  shadow.layers.enable(casterLayer)
  for (let i = 0; i < 3; i++) {
    show(false, true)
    assert.ok(tyre.visible && trim.visible && paint.visible)
    assert.ok(!paint.castShadow && !trim.castShadow && !tyre.castShadow)
    assert.equal(paint.geometry, geometry)
    assert.equal(paint.children.length, 1)
    const caster = paint.children[0]
    assert.ok(caster instanceof THREE.Mesh && caster.geometry === compact)
    for (const part of [caster, frame.children.at(-1), wheel.children.at(-1)]) {
      assert.ok(part?.visible && part.castShadow)
      assert.ok(part.layers.test(shadow.layers) && !part.layers.test(camera.layers))
    }
    show(true)
    assert.ok(!caster.visible && !tyre.visible && paint.castShadow)
    assert.ok(wheel.children.at(-1)?.layers.test(camera.layers))
    show(false, true)
  }
  show(false)
  assert.ok(paint.castShadow && trim.castShadow && tyre.castShadow)
  assert.ok(rotor.visible)
  assert.ok(!paint.children[0].visible && !wheel.children.at(-1)?.visible)
  paint.material.color.set(0x003355)
  show(true)
  show(false)
  show(false)
  assert.equal(paint.geometry, geometry)
  assert.equal(paint.material.color.getHex(), 0x003355)
  assert.ok(!hidden.visible && tyre.visible && trim.visible && !wheel.children.at(-1)?.visible)
  assert.equal(count, frame.children.length)
  let disposed = 0
  compact.addEventListener('dispose', () => disposed++)
  geometry.dispose()
  assert.equal(disposed, 1)
})
