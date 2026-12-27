import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as THREE from 'three'
import { barrier, circuitFor, circuits, type Sample } from '../src/game/circuit.ts'
import { conditions } from '../src/game/setup.ts'
import { spectators, terrace } from '../src/render/crowd.ts'
import { homeFlag } from '../src/render/flags.ts'
import { venueLayout } from '../src/render/grounds.ts'
import { addRingVenue } from '../src/render/ring-venue.ts'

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

test('T13, the Brünnchen bank and both overpasses follow the same terrain in either direction', () => {
  const ring = circuits.find((c) => c.series === 'ring')
  assert.ok(ring)
  const positions: THREE.Vector3[] = []
  for (const circuit of [ring, circuitFor(ring.index, true)]) {
    const sign = circuit.reversed ? -1 : 1
    const root = new THREE.Group()
    const plain = new THREE.MeshBasicMaterial()
    const atlas = new THREE.MeshBasicMaterial()
    addRingVenue(root, circuit, plain, spectators(root), atlas)
    root.updateMatrixWorld()
    const layout = venueLayout(circuit)
    assert.equal(layout.main, undefined)
    assert.equal(layout.pit, false)
    assert.equal(layout.straights.length, 0)
    let count = 0,
      banks = 0,
      crossings = 0,
      t13 = 0
    for (const obj of root.children) {
      if (obj instanceof THREE.LOD) {
        if (sign === 1) positions.push(obj.position.clone())
        else {
          const start = positions[banks]
          assert.ok(
            Math.hypot(start.x + obj.position.x, start.z + obj.position.z, start.y - obj.position.y) <
              0.001,
          )
        }
        assert.equal(layout.canPlant(obj.position, 1), false)
        banks++
        for (const mesh of obj.levels[0].object.children) {
          assert.ok(mesh instanceof THREE.Mesh)
          const seats = mesh.geometry.getAttribute('seat')
          for (let i = 0; i < seats.count; i++) {
            const v = new THREE.Vector3(seats.getX(i), seats.getY(i), seats.getZ(i)).applyMatrix4(
              mesh.matrixWorld,
            )
            const apron = Math.hypot(v.x, v.z) < 72
            const ground = apron
              ? circuit.at(-v.z, sign * circuit.wall).height + 0.08
              : circuit.groundAt(v.x, v.z)
            assert.ok(Math.abs(v.y - ground) < 0.045)
            count++
          }
        }
        continue
      }
      const paddock = obj.name === 'T13'
      if (!paddock && obj.name !== 'scenery-bridge') continue
      const bridge = circuit.at(sign * [17883, 18057][crossings])
      for (const mesh of obj.children) {
        assert.ok(mesh instanceof THREE.Mesh)
        const p = mesh.geometry.getAttribute('position')
        for (let i = 0; i < p.count; i++) {
          const x = p.getX(i),
            z = p.getZ(i)
          const centre = paddock ? circuit.at(-z) : bridge
          const lateral = sign * ((z - centre.z) * centre.tx - (x - centre.x) * centre.tz)
          if (paddock) {
            assert.ok(lateral > circuit.wall, 'T13 lies behind the right-hand rail on the forward lap')
            assert.ok(p.getY(i) - centre.height < 11, 'no GP tower on the start line')
            t13++
          } else if (Math.abs(lateral) < circuit.wall) {
            assert.ok(p.getY(i) - centre.height > 5.5)
          }
        }
      }
      if (!paddock) crossings++
    }
    assert.ok(t13 > 0 && banks > 3 && count > 200)
    assert.equal(crossings, 2)
  }
})

test('full grandstand and pit footprints, flags, wheel and trees clear all neighbouring track sections', () => {
  for (const circuit of circuits.flatMap((c) => [c, circuitFor(c.index, true)])) {
    const layout = venueLayout(circuit)
    const direction = circuit.series === 'f1' && circuit.reversed ? -1 : 1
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
    if (circuit.series !== 'ring') {
      assert.ok(layout.main && layout.pit, circuit.name)
      footprint(layout.main.point, -direction, (layout.main.bays * terrace.bay) / 2)
      const pit = layout.gp ? { ...circuit.at(0), z: direction * 7 } : circuit.at(-7)
      footprint(pit, direction, 72)
    }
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
      if (circuit.series !== 'ring')
        assert.equal(layout.canPlant({ x: -48 * direction, z: -112 * direction }, 4), false)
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
      assert.equal(layout.canPlant(circuit.at(i, circuit.wall + 2.6), 3), false)
    }
    assert.ok(layout.straights.filter(({ stand }) => stand).length <= 12)
  }
})
