import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as THREE from 'three'
import { type Circuit, circuitFor, circuits } from '../src/game/circuit.ts'
import { spectators } from '../src/render/crowd.ts'
import { venueLayout } from '../src/render/grounds.ts'
import { addRingVenue } from '../src/render/ring-venue.ts'

const sites = [
  ['Quiddelbacher Höhe', 1866],
  ['Aremberg', 4001],
  ['Breidscheid', 8000],
] as const

// Search the local road in two passes. The 8 km village reaches across
// several bends, so the tangent at a single station would miss intrusions.
function nearest(circuit: Circuit, center: number, p: THREE.Vector3) {
  const dist = (s: number) => {
    const q = circuit.samples[s]
    return (q.x - p.x) ** 2 + (q.z - p.z) ** 2
  }
  let s = center
  for (let i = center - 300; i <= center + 300; i += 15) if (dist(i) < dist(s)) s = i
  const coarse = s
  for (let i = coarse - 11; i <= coarse + 11; i++) if (dist(i) < dist(s)) s = i
  const q = circuit.samples[s]
  const d = (p.z - q.z) * q.tx - (p.x - q.x) * q.tz
  return { s, d, margin: Math.abs(d) - circuit.vergeAt(s, d).wall }
}

test('Eifel crossings and village stay in place on either lap and leave the carriageway clear', () => {
  const ring = circuits.find((c) => c.series === 'ring')
  assert.ok(ring)
  const bounds: THREE.Box3[] = []
  for (const reversed of [false, true]) {
    const circuit = circuitFor(ring.index, reversed)
    const root = new THREE.Group()
    const atlas = new THREE.MeshBasicMaterial({ map: new THREE.Texture() })
    addRingVenue(root, circuit, new THREE.MeshBasicMaterial(), spectators(root), atlas)
    const { canPlant } = venueLayout(circuit)
    let draws = 0,
      triangles = 0,
      panes = 0
    for (const [name, station] of sites) {
      const center = reversed ? circuit.length - station : station
      const group = root.getObjectByName(name)
      assert.ok(group, name)
      const box = new THREE.Box3().setFromObject(group)
      if (!reversed) bounds.push(box)
      else {
        const mirror = bounds.shift()
        assert.ok(mirror)
        mirror.applyMatrix4(new THREE.Matrix4().makeScale(-1, 1, -1))
        assert.ok(box.min.distanceTo(mirror.min) < 0.01 && box.max.distanceTo(mirror.max) < 0.01, name)
      }
      let overhead = 0
      for (const mesh of group.children) {
        assert.ok(mesh instanceof THREE.Mesh)
        draws++
        triangles += mesh.geometry.index.count / 3
        const p = mesh.geometry.getAttribute('position')
        const glass = mesh.material.name === 'city-facade'
        if (glass) {
          assert.equal(mesh.material.map, atlas.map)
          panes += p.count / 4
        }
        const v = new THREE.Vector3(),
          middle = new THREE.Vector3()
        for (let i = 0; i < p.count; i += 4) {
          middle.set(0, 0, 0)
          for (let k = 0; k <= 4; k++) {
            if (k < 4) {
              v.fromBufferAttribute(p, i + k)
              middle.addScaledVector(v, 0.25)
            } else v.copy(middle)
            const { s, d, margin } = nearest(circuit, center, v)
            if (glass && Math.abs(d) < 110) assert.equal(canPlant(v, 2.5), false)
            if (margin > 0.6) continue
            assert.equal(name, 'Aremberg')
            assert.ok(v.y - circuit.at(s, d).height > 5.5, 'clearance above the banked track and verges')
            overhead++
          }
        }
      }
      assert.equal(overhead > 0, name === 'Aremberg')
    }
    assert.ok(panes > 100 && draws <= 6 && triangles < 9500)
  }
})
