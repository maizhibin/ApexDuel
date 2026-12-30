import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as THREE from 'three'
import { type Circuit, circuitFor, circuits } from '../src/game/circuit.ts'
import { classicVenue, mountainScene } from '../src/render/classic-scenery.ts'
import { spectators } from '../src/render/crowd.ts'
import { disposeGroup } from '../src/render/graphics.ts'
import { venueLayout } from '../src/render/grounds.ts'
import { addSpeedway } from '../src/render/skywing.ts'

test('the three hillside venues keep their sites and flags on the reverse lap', () => {
  const classic = circuits.filter(classicVenue)
  assert.deepEqual(
    classic.map((c) => classicVenue(c)?.station),
    ['YUNFENG', 'SKYWING', 'SILVER FIR'],
  )
  for (const c of classic) {
    const a = venueLayout(c)
    const b = venueLayout(circuitFor(c.index, true))
    assert.ok(a.wheel && b.wheel)
    assert.equal(a.wheel.x, -b.wheel.x)
    assert.equal(a.wheel.z, -b.wheel.z)
    assert.equal(a.straights.length, b.straights.length)
    for (const [i, site] of a.straights.entries()) {
      const reverse = b.straights[i]
      assert.equal(reverse.distance, -site.distance)
      assert.equal(reverse.side, -site.side)
      assert.equal(reverse.stand?.bays, site.stand?.bays)
      assert.equal(reverse.flags.length, site.flags.length)
      for (const [j, p] of site.flags.entries()) {
        assert.ok(Math.hypot(p.x + reverse.flags[j].x, p.z + reverse.flags[j].z) < 1e-4)
      }
    }
  }
})

// Keep a margin around the wall for the light fixtures and gantry legs.
function checkClearance(c: Circuit) {
  const samples = c.samples.filter((_, i) => i % 3 === 0)
  const radius = c.wall + 3.5
  return ({ x, y, z }: THREE.Vector3) => {
    let overTrack = false
    for (const p of samples) {
      if (Math.abs(p.x - x) > radius || (p.x - x) ** 2 + (p.z - z) ** 2 > radius ** 2) continue
      assert.ok(y - p.height > 10.7, `clearance at ${x}, ${z} is ${y - p.height}`)
      overTrack = true
    }
    return overTrack
  }
}

test('all four Skywing roofs follow the high rim, with level seating and direction-specific turn boards', () => {
  const positions: THREE.Vector3[] = []
  for (const reverse of [false, true]) {
    const c = circuitFor(1, reverse)
    const { speedway, canPlant } = venueLayout(c)
    assert.deepEqual(
      speedway.map((s) => s.turn),
      reverse ? [4, 3, 2, 1] : [1, 2, 3, 4],
    )
    let n = 0
    for (const { span, bottom } of speedway) {
      const height = span[0](22, 0)[1]
      for (const p of span)
        for (const d of [22, 26, 31, 37]) {
          const v = new THREE.Vector3(...p(d, 0))
          const ground = c.groundAt(v.x, v.z)
          assert.equal(v.y, height)
          assert.ok(height + bottom < ground && ground < height)
          assert.equal(canPlant(v, 0), false)
          if (!reverse) positions.push(v)
          else assert.ok(v.set(-v.x, v.y, -v.z).distanceTo(positions[n++]) < 0.001)
        }
    }

    const root = new THREE.Group(),
      base = new THREE.MeshBasicMaterial()
    const atlas = new THREE.MeshBasicMaterial({ map: new THREE.Texture() })
    let releases = 0
    atlas.map?.addEventListener('dispose', () => releases++)
    addSpeedway(root, base, speedway, spectators(root), atlas)
    const check = checkClearance(c)
    const panels: number[] = []
    let triangles = 0,
      blocks = 0,
      draws = 0
    for (const obj of root.children) {
      if (obj instanceof THREE.LOD) {
        blocks++
        assert.equal(canPlant(obj.position, 0), false)
        continue
      }
      assert.ok(obj instanceof THREE.Mesh)
      const p = obj.geometry.getAttribute('position')
      const v = new THREE.Vector3()
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i)
        assert.equal(check(v), false)
        assert.equal(canPlant(v, 0), false)
      }
      if (obj.material === atlas) panels.push(obj.geometry.getAttribute('uv').getX(0) * 4 + 1)
      draws++
      triangles += obj.geometry.index.count / 3
    }
    assert.deepEqual(
      panels,
      speedway.map((s) => s.turn),
    )
    assert.ok(draws <= 8 && triangles < 8000 && blocks > 0 && blocks <= 32)
    disposeGroup(root)
    assert.equal(releases, 1)
  }
})

test('the observatory and cable stations have buried supports and leave the road open', () => {
  for (const id of [0, 2])
    for (const reversed of [false, true]) {
      const c = circuitFor(id, reversed)
      const root = new THREE.Group()
      mountainScene(root, c, new THREE.MeshBasicMaterial())
      root.updateMatrixWorld()
      const check = checkClearance(c)
      const { canPlant } = venueLayout(c)
      let buried = 0,
        top = 0,
        draws = 0,
        triangles = 0
      root.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return
        draws++
        triangles += (o.geometry.index.count / 3) * (o instanceof THREE.InstancedMesh ? o.count : 1)
        if (o instanceof THREE.InstancedMesh) return
        const p = o.geometry.getAttribute('position')
        const v = new THREE.Vector3()
        for (let i = 0; i < p.count; i++) {
          v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld)
          check(v)
          assert.equal(canPlant(v, 0), false)
          const h = v.y - c.groundAt(v.x, v.z)
          if (h < 0) buried++
          top = Math.max(h, top)
        }
      })
      assert.ok(buried > 16 && top > 20)
      assert.ok(draws <= 2 && triangles < 5500)
      disposeGroup(root)
    }
})

test('Silver Fir cabins on both spans clear lamps, pause without uploading and release the instance buffer', () => {
  for (const reverse of [false, true]) {
    const c = circuitFor(2, reverse)
    const root = new THREE.Group()
    const move = mountainScene(root, c, new THREE.MeshBasicMaterial())
    const cabins = root.getObjectByProperty('isInstancedMesh', true)
    assert.ok(move && cabins instanceof THREE.InstancedMesh)
    root.updateMatrixWorld()
    cabins.geometry.computeBoundingBox()
    const floor = cabins.geometry.boundingBox.min.y
    const matrix = new THREE.Matrix4(),
      point = new THREE.Vector3()
    const check = checkClearance(c)
    const { canPlant } = venueLayout(c)
    const initial = cabins.instanceMatrix.array.slice()
    let crossings = 0
    for (let t = 0; t < 25; t += 0.25) {
      move(t)
      for (let i = 0; i < cabins.count; i++) {
        cabins.getMatrixAt(i, matrix)
        point.setFromMatrixPosition(matrix).applyMatrix4(cabins.matrixWorld)
        point.y += floor
        if (check(point)) crossings++
        assert.ok(point.y - c.groundAt(point.x, point.z) > 6)
        assert.equal(canPlant(point, 0), false)
      }
    }
    assert.ok(crossings > 0)
    assert.notDeepEqual(cabins.instanceMatrix.array, initial)
    move(0)
    const version = cabins.instanceMatrix.version
    move(0)
    assert.equal(cabins.instanceMatrix.version, version)
    assert.deepEqual(cabins.instanceMatrix.array, initial)
    let released = false
    cabins.addEventListener('dispose', () => {
      released = true
    })
    disposeGroup(root)
    assert.ok(released)
  }
})
