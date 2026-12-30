import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { garage, vehicles } from '../src/game/vehicles.ts'
import { canopy, type GT, shapes, shell } from '../src/render/gt-body.ts'
import { type Outline, ventedPanel } from '../src/render/gt-ducts.ts'
import { barrel, brakeCaliper, forgedSpokes, rims } from '../src/render/rims.ts'
import { halfTrack, rollWheels, tyreRadius, tyreWidth } from '../src/render/wheels.ts'

test('the full width of both screens meets the deck, including the outer corners', () => {
  for (const model of Object.keys(shapes) as GT[]) {
    const base = shell(model)
    const { top } = canopy(model, base)
    const [nose, front, , tail] = shapes[model].cabin
    for (let i = -32; i <= 32; i++) {
      const u = i / 32
      for (const z of [nose, tail]) {
        const [x, y] = top(u, z)
        assert.ok(y <= base.deck(x, z), `${model} screen gap at x=${x}, z=${z}`)
      }
      const [x, y] = top(u, front)
      assert.ok(y > base.deck(x, front))
    }
  }
})

test('mirrored intakes leave the correct area and facing on either bumper', () => {
  // A concave L-shaped duct crosses several grid lines in both directions.
  const left: Outline = [
    [0.1, 0.2],
    [0.4, 0.2],
    [0.4, 0.49],
    [0.25, 0.49],
    [0.25, 0.8],
    [0.1, 0.8],
  ]
  const right: Outline = left.map(([x, y]) => [1 - x, y])
  const expected = 1 - 2 * (0.3 * 0.29 + 0.15 * 0.31)
  for (const rear of [false, true]) {
    const geometry = ventedPanel(
      (u, v) => [u, v],
      (x, y) => [x, y, 0],
      rear,
      [left, right],
    )
    const { position, normal, uv } = geometry.attributes
    const index = geometry.index
    assert.ok(index)
    assert.equal(position.count, uv.count)
    let area = 0
    const triangle = new THREE.Triangle()
    for (let i = 0; i < index.count; i += 3) {
      triangle.a.fromBufferAttribute(position, index.getX(i))
      triangle.b.fromBufferAttribute(position, index.getX(i + 1))
      triangle.c.fromBufferAttribute(position, index.getX(i + 2))
      assert.ok(triangle.getArea() > 0)
      area += triangle.getArea()
    }
    assert.ok(Math.abs(area - expected) < 1e-6)
    const sign = rear ? 1 : -1
    for (let i = 0; i < normal.count; i++) assert.equal(normal.getZ(i), sign)
    const bumper = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial())
    const hit = (x: number, y: number) =>
      new THREE.Raycaster(new THREE.Vector3(x, y, sign), new THREE.Vector3(0, 0, -sign)).intersectObject(
        bumper,
      ).length > 0
    for (const x of [0.14, 0.86]) assert.ok(!hit(x, 0.65))
    for (const x of [0.34, 0.66]) {
      assert.ok(!hit(x, 0.3))
      assert.ok(hit(x, 0.65))
    }
    assert.ok(hit(0.5, 0.36))
    geometry.dispose()
    bumper.material.dispose()
  }
})

test('forged rims and brake jaws fit within each tyre on both sides of every car', () => {
  for (const model of garage) {
    const spec = model === 'formula' ? undefined : vehicles[model]
    const [spokes, style] = rims[model]
    for (const side of [-1, 1])
      for (const front of [true, false]) {
        const r = tyreRadius(spec, front)
        const w = tyreWidth(spec, front)
        const rim = barrel(side, r, w)
        const arms = forgedSpokes(side, r, w, spokes, style)
        const caliper = brakeCaliper(side, front, r, w / 2)
        for (const g of [rim, arms, caliper]) {
          const { position: p, normal } = g.attributes
          assert.ok(g.index && g.index.count > 0)
          for (let i = 0; i < p.count; i++) {
            assert.ok(Math.abs(p.getX(i)) <= w / 2 + 0.006, model)
            assert.ok(Math.hypot(p.getY(i), p.getZ(i)) < r * 0.69, model)
            assert.ok(Number.isFinite(normal.getX(i) + normal.getY(i) + normal.getZ(i)))
          }
        }
        for (const g of [caliper, arms, rim]) g.computeBoundingBox()
        const extent = (g: THREE.BufferGeometry) => {
          const box = g.boundingBox
          assert.ok(box)
          return side === 1 ? [box.min.x, box.max.x] : [-box.max.x, -box.min.x]
        }
        assert.ok(extent(caliper)[1] < extent(arms)[0], model)
        assert.ok(extent(rim)[1] > extent(arms)[1], model)
        for (const g of [rim, arms, caliper]) g.dispose()
      }
  }
})

test('the upright follows steering and travel but never spins with a cloned wheel', () => {
  for (const model of ['m4', 'formula'] as const) {
    const spec = vehicles[model]
    const wheels = [-1, 1].flatMap((side) =>
      [true, false].map((front) => {
        const hub = new THREE.Group()
        hub.position.x = side * halfTrack(model === 'm4' ? spec : undefined, front)
        const jaw = new THREE.Group()
        jaw.name = 'caliper'
        hub.add(jaw)
        return hub.clone()
      }),
    )
    for (const rack of [-0.54, 0, 0.54]) {
      rollWheels(wheels, { model, spec }, rack, 0, 0)
      const still = wheels.map((w) => w.quaternion.clone())
      rollWheels(wheels, { model, spec }, rack, 20.71, -35.17, 0.021)
      for (const [i, hub] of wheels.entries()) {
        const caliper = hub.children[0]
        assert.ok(hub.quaternion.angleTo(still[i]) > 0.01)
        assert.ok(caliper.getWorldQuaternion(new THREE.Quaternion()).angleTo(still[i]) < 1e-6)
        assert.equal(caliper.getWorldPosition(new THREE.Vector3()).y, hub.position.y)
      }
    }
  }
})
