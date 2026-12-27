import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Group, InstancedMesh } from 'three'
import { circuits } from '../src/game/circuit.ts'
import { streetNetwork } from '../src/game/city-streets.ts'
import { hangzhouInWater, hangzhouNearest } from '../src/game/hangzhou.ts'
import { makeRace } from '../src/game/race.ts'
import { conditions } from '../src/game/setup.ts'
import { cityWalkers, visitorLayout } from '../src/render/city-walkers.ts'
import { disposeGroup, solid } from '../src/render/graphics.ts'
import type { Surfaces } from '../src/render/surfaces.ts'

const city = circuits.find((c) => c.series === 'city')
assert.ok(city)

test('park visitors, bus passengers and benches keep clear of every drivable street and the water', () => {
  const net = streetNetwork()
  const { people, benches } = visitorLayout(city)
  assert.deepEqual(visitorLayout(city), { people, benches })
  assert.ok(benches.length >= 5)
  const park = city.at(5880)
  const nearTower = people.filter((p) => Math.hypot(p.x - park.x, p.z - park.z) < 100)
  for (const pose of ['walk', 'seat', 'photo', 'wait'])
    assert.ok(
      nearTower.some((p) => p.pose === pose),
      pose,
    )
  const spans = benches.map((p) => ({ ...p, heading: p.heading + Math.PI / 2, reach: 1.125 }))
  for (const p of [...people, ...spans]) {
    const { reach, heading } = p
    for (let d = -reach; d <= reach; d += 0.25) {
      const x = p.x + d * Math.sin(heading),
        z = p.z + d * Math.cos(heading)
      assert.ok(!hangzhouInWater(x, z))
      assert.ok(net.nearest(x, z).edge > 3)
      const { s, distance } = hangzhouNearest(x, z)
      assert.ok(distance >= 10)
      assert.ok(p.y > 0 ? distance < 11.45 : distance > 12.5)
      assert.ok(city.heightAt(s) <= 0.01)
    }
  }
})

const lake = city.at(3200),
  pagoda = city.at(6160)
const scene = () => {
  const map = new Group()
  const race = makeRace(city, 1)
  race.sky = conditions('clear', 'day', 0)
  const update = cityWalkers(map, city, { base: solid(), shadow: solid() } as Surfaces)
  const meshes: InstancedMesh[] = []
  map.traverse((o) => {
    if (o instanceof InstancedMesh) meshes.push(o)
  })
  const count = () => meshes.reduce((sum, m) => sum + (m.visible ? m.count : 0), 0)
  const matrices = () => meshes.map((m) => m.instanceMatrix.array.slice(0, m.count * 16))
  return { map, race, update, meshes, count, matrices }
}

test('two racing cameras share batches, cull distant visitors and upload only active transforms', () => {
  const { map, race, update, meshes, count } = scene()
  update([lake], race, true)
  const first = count()
  assert.ok(first > 0)
  update([lake, lake], race, true)
  assert.equal(count(), first)
  update([pagoda], race, true)
  const second = count()
  assert.ok(second > 0)
  update([lake, pagoda], race, true)
  assert.equal(count(), first + second)
  assert.ok(meshes.filter((m) => m.visible).length <= 4)
  for (const mesh of meshes) {
    if (!mesh.visible) continue
    const { instanceMatrix, instanceColor } = mesh
    assert.ok(instanceColor)
    for (const attr of [instanceMatrix, instanceColor]) {
      assert.ok(mesh.count < attr.count)
      assert.deepEqual(attr.updateRanges, [{ start: 0, count: mesh.count * attr.itemSize }])
      assert.ok(attr.array.subarray(0, mesh.count * attr.itemSize).every(Number.isFinite))
    }
  }
  update([{ x: 9000, z: 9000 }], race, true)
  assert.equal(count(), 0)
  disposeGroup(map)
})

test('walks and umbrellas follow the replay clock, weather and reduced motion without advancing the race', () => {
  const { map, race, update, count, matrices } = scene()
  function frame(seconds: number, motion = true) {
    race.elapsed = seconds
    update([pagoda], race, motion)
    assert.equal(race.elapsed, seconds)
    return matrices()
  }
  const dry = frame(3.25),
    n = count()
  assert.notDeepEqual(frame(3.68), dry)
  assert.deepEqual(frame(3.25), dry)
  assert.deepEqual(frame(0, false), frame(100, false))
  for (const weather of ['rain', 'snow'] as const) {
    race.sky = conditions(weather, 'dusk', 3.25)
    frame(3.25)
    assert.ok(count() > n)
  }
  race.sky = conditions('showers', 'day', 65)
  assert.deepEqual(frame(3.25), dry)
  disposeGroup(map)
})
