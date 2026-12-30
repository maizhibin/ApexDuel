import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { formulaDiffuser } from '../src/render/chassis.ts'
import { combine, tailpipe } from '../src/render/parts.ts'
import { tail } from '../src/render/prototype-aero.ts'
import { prototypeSurface } from '../src/render/prototype-body.ts'

function assembly() {
  const frame = new THREE.Group()
  const trim = {
    paint: new THREE.MeshPhysicalMaterial(),
    black: new THREE.MeshStandardMaterial(),
    carbon: new THREE.MeshStandardMaterial(),
    metal: new THREE.MeshStandardMaterial(),
  }
  const light = new THREE.MeshBasicMaterial({ vertexColors: true })
  const ray = new THREE.Raycaster()
  function rear(x: number, y: number) {
    ray.set(new THREE.Vector3(x, y, 4), new THREE.Vector3(0, 0, -1))
    const hit = ray.intersectObjects(frame.children, false)[0]
    assert.ok(hit?.object instanceof THREE.Mesh, `no surface at ${x},${y}`)
    return { material: hit.object.material, z: hit.point.z }
  }
  return { frame, trim, light, rear }
}

test('all twenty Formula emitters clear the diffuser fences, including the inside edges', () => {
  const { frame, trim, light, rear } = assembly()
  formulaDiffuser(frame, trim, light)
  combine(frame)
  assert.equal(frame.children.length, 4, 'one light and three shared trim materials')
  const cluster = frame.children.find((p) => p instanceof THREE.Mesh && p.material === light)
  assert.ok(cluster instanceof THREE.Mesh)
  const { position, color } = cluster.geometry.attributes
  assert.equal(color.count, position.count)
  let count = 0
  for (let i = 0; i < position.count; i++) {
    if (color.getX(i) <= 1) continue
    count++
    for (const dx of [-0.014, 0, 0.014])
      assert.equal(rear(position.getX(i) + dx, position.getY(i)).material, light)
  }
  assert.equal(count, 20)
  assert.equal(rear(0, 0.248).material, trim.black)
  assert.equal(rear(0, 0.573).material, trim.black)
  assert.ok(rear(0, 0.573).z < 2.22, 'the exhaust bore is behind the rolled metal rim')
})

test('prototype grilles preserve cell aspect and neither the grille nor fins cross an exhaust', () => {
  for (const model of ['nova', 'orion'] as const) {
    const { frame, trim, light, rear } = assembly()
    const grille = new THREE.MeshStandardMaterial()
    const surface = prototypeSurface(model)
    tail(frame, trim, surface, grille, light)
    combine(frame)
    assert.equal(frame.children.length, 6, model)
    const panel = frame.children.find((p) => p instanceof THREE.Mesh && p.material === grille)
    assert.ok(panel instanceof THREE.Mesh)
    const { position, uv } = panel.geometry.attributes
    const scale = (uv.getX(1) - uv.getX(0)) / (position.getX(1) - position.getX(0))
    assert.ok(scale > 0)
    for (let i = 1; i < position.count; i++) {
      const dv = uv.getY(i) - uv.getY(0)
      const dy = position.getY(i) - position.getY(0)
      assert.ok(Math.abs(dv - dy * scale) < 0.00001, model)
    }
    for (const side of [-1, 1]) {
      const x = side * (surface.nova ? 0.097 : 0.567)
      const y = surface.nova ? 0.293 : 0.332
      for (const dx of [-0.03, 0, 0.03]) assert.equal(rear(x + dx, y).material, trim.black, model)
      assert.equal(rear(x + 0.06, y).material, trim.metal, model)
      assert.equal(rear(side * 0.021, (surface.nova ? 0.157 : 0.196) + 0.0135).material, light)
    }
  }
})

test('the GT side outlets face outwards and keep a recessed bore with one draw per finish', () => {
  const { frame, trim } = assembly()
  for (const s of [-1, 1])
    for (const z of [-0.419, -0.303])
      tailpipe(frame, trim, [s * 0.967, 0.211, z], [s * 0.999, 0.211, z], 0.048, 0.05)
  combine(frame)
  assert.equal(frame.children.length, 3)
  for (const s of [-1, 1]) {
    const ray = new THREE.Raycaster(new THREE.Vector3(2 * s, 0.211, -0.419), new THREE.Vector3(-s, 0, 0))
    const bottom = ray.intersectObjects(frame.children)[0]
    ray.ray.origin.y += 0.044
    const lip = ray.intersectObjects(frame.children)[0]
    assert.ok(bottom?.object instanceof THREE.Mesh && bottom.object.material === trim.black)
    assert.ok(lip?.object instanceof THREE.Mesh && lip.object.material === trim.metal)
    assert.ok(bottom.distance - lip.distance > 0.008)
  }
})
