import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as THREE from 'three'
import { barrier, circuitFor, circuits, type Sample } from '../src/game/circuit.ts'
import { conditions } from '../src/game/setup.ts'
import { spectators, terrace } from '../src/render/crowd.ts'
import { homeFlag } from '../src/render/flags.ts'
import { venueLayout } from '../src/render/grounds.ts'
import { place } from '../src/render/road.ts'

function grandstand() {
  const root = new THREE.Group()
  const crowd = spectators(root, {
    primary: '#de2910',
    texture: new THREE.Texture(),
    aspect: 1.5,
  })
  crowd.fill(circuits[0].at(0), -1, 14)
  root.updateMatrixWorld()
  return { root, crowd }
}

test('fans have solid heads, torsos and waving flags, with one shared material and individual timing', () => {
  const { root } = grandstand()
  const phases = new Set<number>(),
    materials = new Set<THREE.Material>()
  let people = 0,
    flags = 0,
    local = 0
  for (const block of root.children) {
    assert.ok(block instanceof THREE.LOD)
    const near = block.levels[0].object.children
    assert.ok(near.length <= 3)
    for (const [pose, mesh] of near.entries()) {
      assert.ok(mesh instanceof THREE.Mesh)
      const geo = mesh.geometry
      assert.ok(geo instanceof THREE.InstancedBufferGeometry)
      materials.add(mesh.material)
      const bounds = new THREE.Box3().setFromBufferAttribute(
        geo.getAttribute('position') as THREE.BufferAttribute,
      )
      const size = bounds.getSize(new THREE.Vector3())
      assert.ok(size.x > 0.35 && size.y > 1 && size.z > 0.22)
      const action = geo.getAttribute('action'),
        team = geo.getAttribute('team')
      people += geo.instanceCount
      for (let i = 0; i < geo.instanceCount; i++) {
        phases.add(action.getX(i))
        if (size.y > 2.5) {
          flags++
          local += team.getW(i)
        }
      }
      // A distant view of the same row keeps the flags and seats in place.
      const distant: THREE.Object3D = block.levels[2].object.children[pose]
      assert.ok(distant instanceof THREE.Mesh)
      assert.equal(distant.geometry.getAttribute('seat'), geo.getAttribute('seat'))
      assert.equal(distant.geometry.getAttribute('action'), action)
      assert.equal(distant.material, mesh.material)
    }
  }
  assert.equal(materials.size, 1)
  assert.ok(people > 1500 && phases.size > people * 0.95)
  assert.ok(flags > 50 && local > 0 && local < flags)
})

test('each camera independently selects detail for nearby sections and skips distant stands', () => {
  const { root } = grandstand()
  const camera = new THREE.PerspectiveCamera(52, 16 / 9, 0.11, 515)
  function render(distance: number) {
    camera.position.set(-21 + distance, 6.6, 0)
    camera.lookAt(-21, 6.6, 0)
    camera.updateMatrixWorld()
    let triangles = 0,
      calls = 0
    root.traverseVisible((object) => {
      if (object instanceof THREE.LOD) object.update(camera)
      if (object instanceof THREE.Mesh) {
        calls++
        triangles += (object.geometry.index.count * object.geometry.instanceCount) / 3
      }
    })
    return { triangles, calls }
  }
  const near = render(18),
    mid = render(34),
    far = render(144)
  assert.ok(near.triangles > mid.triangles && mid.triangles > far.triangles * 2)
  assert.ok(near.calls <= 21 && near.calls > 0)
  assert.deepEqual(render(340), { triangles: 0, calls: 0 })
  assert.deepEqual(render(18), near)
})

test('the race clock freezes poses on pause and reduced motion while lighting follows weather', () => {
  const { root, crowd } = grandstand()
  const block = root.children[0]
  assert.ok(block instanceof THREE.LOD)
  const mesh = block.levels[0].object.children[0]
  assert.ok(mesh instanceof THREE.Mesh && mesh.material instanceof THREE.ShaderMaterial)
  const { elapsed, daylight } = mesh.material.uniforms
  const clear = conditions('clear', 'day', 4)
  crowd.update(4, true, clear)
  crowd.update(4, true, clear)
  assert.equal(elapsed.value, 4)
  const sun = daylight.value.r
  crowd.update(5, true, conditions('rain', 'day', 5))
  assert.equal(elapsed.value, 5)
  const rain = daylight.value.r
  crowd.update(6, false, conditions('snow', 'day', 6))
  const paused = elapsed.value
  crowd.update(30, false, conditions('snow', 'night', 30))
  assert.equal(elapsed.value, paused)
  assert.ok(sun > rain && rain > daylight.value.r)
})

test('hillside stands have level terraces with buried footings and seated spectators above the terrain', () => {
  for (const ring of circuits.filter((c) => c.series === 'ring')) {
    for (const circuit of [ring, circuitFor(ring.index, true)]) {
      let hillside = false
      for (const { stand, side } of venueLayout(circuit).straights) {
        if (!stand) continue
        const { point, depth, bays } = stand
        assert.equal(point.grade, 0)
        const base = point.height ?? 0
        const half = (bays * terrace.bay) / 2
        for (let s = -half; s <= half; s += 1.5) {
          for (let d = 14.8; d < 31.21; d += 0.82) {
            const [x, , z] = place(point, side * d, 0, s)
            const ground = circuit.groundAt(x, z)
            assert.ok(ground >= base - depth && ground < base + terrace.floor)
          }
        }
        if (hillside || Math.abs(base) < 4) continue
        hillside = true
        const root = new THREE.Group()
        spectators(root).fill(point, side, bays)
        const block = root.children[0]
        assert.ok(block instanceof THREE.LOD)
        const mesh = block.levels[0].object.children[0]
        assert.ok(mesh instanceof THREE.Mesh)
        const seats = mesh.geometry.getAttribute('seat')
        for (let i = 0; i < seats.count; i++) {
          const y = block.position.y + seats.getY(i)
          const row = (y - base - terrace.floor) / terrace.rise
          assert.ok(
            Math.abs(row - Math.round(row)) < 1e-5 &&
              Math.round(row) >= 0 &&
              Math.round(row) < terrace.rows,
          )
        }
      }
      assert.ok(hillside)
    }
  }
})

test('full grandstand and pit footprints, flags, wheel and trees clear all neighbouring track sections', () => {
  for (const circuit of circuits.flatMap((c) => [c, circuitFor(c.index, true)])) {
    const layout = venueLayout(circuit)
    assert.ok(layout.main && layout.pit, circuit.name)
    function footprint(at: Sample, side: number, half: number) {
      for (const sample of circuit.samples) {
        const x = sample.x - at.x,
          z = sample.z - at.z
        const along = Math.max(0, Math.abs(x * at.tx + z * at.tz) - half)
        const d = side * (z * at.tx - x * at.tz)
        const across = Math.max(0, 13.8 - d, d - 32.2)
        assert.ok(along ** 2 + across ** 2 > barrier ** 2, circuit.name)
      }
    }
    footprint(layout.main.point, -1, (layout.main.bays * terrace.bay) / 2)
    footprint(circuit.at(-7), 1, 72)
    for (const { side, stand, flags } of layout.straights) {
      if (stand) footprint(stand.point, side, (stand.bays * terrace.bay) / 2)
      for (const pole of flags) {
        for (const sample of circuit.samples) {
          if ((pole.x - sample.x) ** 2 + (pole.z - sample.z) ** 2 < (barrier + 2.05) ** 2)
            assert.fail(circuit.name)
        }
      }
    }
    if (circuit.country) {
      assert.equal(layout.wheel, undefined)
      assert.ok(homeFlag(circuit.country))
      assert.equal(layout.canPlant({ x: -48, z: -112 }, 4), false)
    } else if (circuit.theme) {
      assert.equal(layout.wheel, undefined)
      assert.equal(layout.canBuild(0, -115, 5), false)
    } else {
      assert.ok(layout.wheel)
      for (const p of circuit.samples) {
        assert.ok(Math.hypot(layout.wheel.x - p.x, layout.wheel.z - p.z) > barrier + layout.wheel.radius)
      }
    }
    for (let i = 0; i < circuit.length; i += 23) {
      assert.equal(layout.canPlant(circuit.at(i, barrier + 2.6), 3), false)
    }
    assert.ok(layout.straights.filter(({ stand }) => stand).length <= 12)
  }
})
