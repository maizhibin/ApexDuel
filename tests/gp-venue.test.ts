import assert from 'node:assert/strict'
import { type TestContext, test } from 'node:test'
import * as THREE from 'three'
import { type Circuit, circuitFor, circuits, clamp } from '../src/game/circuit.ts'
import { terrace } from '../src/render/crowd.ts'
import { standSites, treeBelt } from '../src/render/gp-grounds.ts'
import { disposeGroup } from '../src/render/graphics.ts'
import { venueLayout } from '../src/render/grounds.ts'
import { addLandmarks } from '../src/render/landmarks.ts'
import type { Surfaces } from '../src/render/surfaces.ts'
import { addVenue } from '../src/render/venue.ts'

const rounds = circuits.filter((c) => c.series === 'f1')

// Keep a steep synthetic grid even if later surveys move the control line.
function hill(c: Circuit): Circuit {
  const sign = c.reversed ? -1 : 1
  const bank = 0.04 * sign,
    grade = 0.05 * sign
  return {
    ...c,
    elevated: true,
    groundAt: (x, z) => bank * x - grade * z - 0.35,
    at(s, d = 0) {
      const p = c.at(s)
      const height = p.x * bank - p.z * grade + clamp(d, -7, 7) * bank
      return { ...c.at(s, d), height, bank, grade, halfWidth: 7 }
    },
  }
}

// Only the vertex buffers are inspected here. Canvas text and patterns
// are exercised by the game in the browser.
function textures(t: TestContext) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'document')
  const noop = () => {}
  const ctx = {
    fillRect: noop,
    fillText: noop,
    scale: noop,
    save: noop,
    restore: noop,
    translate: noop,
    transform: noop,
    createRadialGradient: () => ({ addColorStop: noop }),
  }
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: { createElement: () => ({ getContext: () => ctx }) },
  })
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'document', previous)
    else Reflect.deleteProperty(globalThis, 'document')
  })
  return { base: new THREE.MeshBasicMaterial(), shadow: new THREE.MeshBasicMaterial() } as Surfaces
}

test('GP pit, spectators and station landmarks have a level deck and buried foundations in either direction', (t) => {
  const material = textures(t)
  for (const forward of rounds) {
    let first: THREE.Box3 | undefined
    for (const circuit of [forward, circuitFor(forward.index, true)]) {
      const { gp, main, pit } = venueLayout(circuit)
      assert.ok(gp && main && pit, circuit.name)
      assert.equal(main.point.grade, 0)
      assert.equal(main.point.bank, 0)
      for (const [x, z, y] of [
        [-31.2, 63, gp.mainLevel - main.depth],
        [-14.8, -63, gp.mainLevel - main.depth],
        [17, 77, gp.pitLevel - gp.pitDepth],
        [31, -61, gp.pitLevel - gp.pitDepth],
      ])
        assert.ok(y < circuit.groundAt(gp.sign * x, gp.sign * z))
      const root = new THREE.Group()
      addLandmarks(root, circuit, material)
      const mesh = root.children.find(
        (child) => child instanceof THREE.Mesh && child.material === material.base,
      )
      assert.ok(mesh instanceof THREE.Mesh)
      const pos = mesh.geometry.getAttribute('position')
      // The first box is a column or plinth. Its last face is the underside.
      for (let i = 20; i < 24; i++)
        assert.ok(pos.getY(i) < circuit.groundAt(pos.getX(i), pos.getZ(i)), circuit.name)
      // Silverstone and Shanghai span the track. Low geometry must stay
      // behind the barriers, including on the approach to the control line.
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i),
          z = pos.getZ(i)
        const road = circuit.at(-z)
        if (pos.getY(i) < road.height + 4.4) assert.ok(Math.abs(x - road.x) > circuit.wall, circuit.name)
      }
      const box = new THREE.Box3().setFromObject(root)
      if (first) {
        box.applyMatrix4(new THREE.Matrix4().makeRotationY(Math.PI))
        assert.ok(
          box.min.distanceTo(first.min) < 0.001 && box.max.distanceTo(first.max) < 0.001,
          circuit.name,
        )
      } else first = box
      disposeGroup(root)
    }
  }
})

test('a banked grid has level start lights, pit doors reaching the soil and ads following each rail', (t) => {
  const material = textures(t)
  const austria = rounds.find((c) => c.country === '奥地利')
  assert.ok(austria)
  for (const c of [austria, circuitFor(austria.index, true)]) {
    const track = hill(c)
    const sign = track.reversed ? -1 : 1
    const root = new THREE.Group()
    const venue = addVenue(root, track, material, new THREE.Texture())
    let lights = 0,
      doors = 0,
      ads = 0
    for (const obj of root.children) {
      if (!(obj instanceof THREE.Mesh)) continue
      if (obj.geometry instanceof THREE.CircleGeometry) {
        const y = obj.position.y - track.at(1).height
        assert.ok(Math.min(Math.abs(y - 5.44), Math.abs(y - 4.832)) < 0.001)
        lights++
        continue
      }
      const p = obj.geometry.getAttribute('position')
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i),
          z = p.getZ(i),
          y = p.getY(i)
        if (
          obj.material === material.base &&
          Math.abs(sign * x - 16.87) < 0.001 &&
          y < track.groundAt(x, z)
        )
          doors++
        if (
          obj.material.map?.image?.width !== 2048 ||
          Math.abs(z) > 20 ||
          Math.abs(Math.abs(x) - track.wall + 0.04) > 0.001
        )
          continue
        const level = y - track.at(-z, x).height
        assert.ok(Math.min(Math.abs(level - 0.12), Math.abs(level - 1.03)) < 0.003)
        ads++
      }
    }
    assert.equal(lights, 10)
    assert.ok(doors >= 17 * 2 && ads > 40)
    venue.dispose()
    disposeGroup(root)
  }
})

test('hillside tree shadows follow the soil between corners in Spielberg', (t) => {
  const material = textures(t)
  const austria = rounds.find((c) => c.country === '奥地利')
  assert.ok(austria)
  for (const track of [austria, circuitFor(austria.index, true)]) {
    const root = new THREE.Group()
    const venue = addVenue(root, track, material, new THREE.Texture())
    let count = 0
    for (const obj of root.children) {
      if (!(obj instanceof THREE.Mesh) || obj.material.map?.image?.width !== 128) continue
      const p = obj.geometry.getAttribute('position')
      for (let i = 0; i < p.count; i += 4) {
        for (const t of [0.25, 0.5, 0.75]) {
          const x = p.getX(i) * (1 - t) + p.getX(i + 2) * t
          const y = p.getY(i) * (1 - t) + p.getY(i + 2) * t
          const z = p.getZ(i) * (1 - t) + p.getZ(i + 2) * t
          assert.ok(Math.abs(y - track.groundAt(x, z)) < 0.08)
        }
        count++
      }
    }
    // The cleared hillsides no longer cast a continuous line of shadows.
    assert.ok(count > 100 && count < 850, String(count))
    venue.dispose()
    disposeGroup(root)
  }
})

test('the hillside stays open from Spielberg T3 to T8 and Silverstone has no near-track forest', () => {
  for (let s = 1390; s < 3360; s++) {
    assert.equal(treeBelt('奥地利', s, 1), undefined)
    assert.ok((treeBelt('奥地利', s, -1)?.[2] ?? Infinity) > 70)
  }
  for (let s = 0; s < 5891; s++) {
    assert.ok((treeBelt('英国', s, -1)?.[2] ?? Infinity) > 50)
    assert.equal(treeBelt('英国', s, 1), undefined)
  }
  assert.ok(treeBelt('英国', 3300, -1))
  for (const side of [-1, 1]) assert.ok(treeBelt('奥地利', 3550, side))
})

test('turn stands fit the road, terrain and tiers at the same survey stations in either direction', () => {
  for (const fwd of rounds) {
    const sites = standSites(fwd)
    assert.ok(sites.length >= 8)
    for (const c of [fwd, circuitFor(fwd.index, true)]) {
      const sign = c.reversed ? -1 : 1
      const seats = venueLayout(c).straights.filter((e) => e.stand)
      assert.equal(seats.length, sites.length)
      for (const [i, { distance, side, stand }] of seats.entries()) {
        assert.ok(stand)
        const { point: p, bays, depth } = stand
        const site = sites[i]
        assert.equal(distance * sign, site.distance)
        assert.equal(side * sign, site.side)
        assert.ok(Math.hypot(p.x * sign - site.point.x, p.z * sign - site.point.z) < 1e-6)
        const half = (terrace.bay * bays) / 2
        for (let s = -half; s <= half; s += 1.5) {
          for (let r = 0; r < terrace.rows; r++) {
            const d = (terrace.edge + r * terrace.tread) * side
            const soil = c.groundAt(p.x - p.tz * d + p.tx * s, p.z + p.tx * d + p.tz * s)
            const level = p.height ?? 0
            assert.ok(
              level - depth < soil && level + terrace.floor + r * terrace.rise > soil,
              `${c.name} ${distance} / ${r} / ${s}`,
            )
          }
        }
      }
    }
  }
})
