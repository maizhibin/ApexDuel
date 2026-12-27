import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { gunzipSync } from 'node:zlib'
import { makeAI } from '../src/game/ai.ts'
import { barrier, circuitFor, circuits, type Point } from '../src/game/circuit.ts'
import {
  hangzhouBridges,
  hangzhouDistance,
  hangzhouGeo,
  hangzhouInWater,
  hangzhouJunctions,
  hangzhouLength,
  hangzhouNearest,
  hangzhouPlaces,
  hangzhouPoint,
  hangzhouRoadAt,
  hangzhouRoads,
  hangzhouWater,
} from '../src/game/hangzhou.ts'
import { idleControls, makeRace, stepRace } from '../src/game/race.ts'
import { defaults } from '../src/game/vehicles.ts'

const c = circuitFor(12)
const reverse = circuitFor(c.index, true)
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)

test('West Lake follows a closed chain of connected OSM motor roads', () => {
  const archive = readFileSync(new URL('../scripts/hangzhou-osm.json.gz', import.meta.url))
  const { route, ways, license } = JSON.parse(gunzipSync(archive).toString()) as {
    route: number[]
    ways: Record<number, [Record<string, string>, [number, number, number][]]>
    license: string
  }
  assert.match(license, /OpenStreetMap contributors.*ODbL/)
  assert.equal(route.length, 40)
  const vertices: Point[] = []
  const names = new Set<string>()
  for (const [i, id] of route.entries()) {
    const [tags, nodes] = ways[id]
    assert.ok(['primary', 'secondary', 'secondary_link'].includes(tags.highway))
    assert.notEqual(tags.oneway, '-1')
    for (const field of ['access', 'motor_vehicle', 'motorcar'])
      assert.ok(!['private', 'no'].includes(tags[field]))
    assert.deepEqual(nodes.at(-1), ways[route[(i + 1) % route.length]][1][0])
    if (tags.name) names.add(tags.name)
    for (const [, lon, lat] of nodes.slice(0, -1)) {
      const p = hangzhouPoint(lon, lat)
      vertices.push(p)
      assert.ok(hangzhouNearest(p.x, p.z).distance < 17)
    }
  }
  assert.deepEqual([...names], ['北山街', '环城西路', '庆春路', '延安路', '解放路', '南山路', '杨公堤'])
  assert.equal(vertices.length, 302)
  const source = vertices.map((a, i) => {
    const b = vertices[(i + 1) % vertices.length]
    const x = b.x - a.x,
      z = b.z - a.z
    return { a, x, z, length: Math.hypot(x, z) }
  })
  assert.ok(Math.abs(source.reduce((total, s) => total + s.length, 0) - 12297.3) < 0.1)
  // Check the other direction too, to catch shortcuts between mapped vertices.
  const offsets: number[] = []
  for (let i = 0; i < c.samples.length; i += 4) {
    const p = c.samples[i]
    let best = Infinity
    for (const { a, x, z, length } of source) {
      const dx = p.x - a.x,
        dz = p.z - a.z
      const t = Math.max(0, Math.min(1, (dx * x + dz * z) / (length * length)))
      best = Math.min(best, (dx - t * x) ** 2 + (dz - t * z) ** 2)
    }
    offsets.push(Math.sqrt(best))
  }
  offsets.sort((a, b) => a - b)
  assert.ok(offsets[Math.floor(offsets.length * 0.95)] < 2.6)
  assert.ok(Math.max(...offsets) < 11.3)
})

test('the city starts beside the lake and world placement round-trips in both directions', () => {
  assert.equal(c.series, 'city')
  assert.equal(c.name, '杭州西湖环线')
  assert.equal(c.theme, undefined)
  assert.equal(circuits[11].theme, 'fjord')
  assert.equal(c.length, hangzhouLength)
  assert.ok(Math.abs(c.length - 12191.586) < 0.001)
  assert.ok(Math.abs(c.samples.reduce((sum, p) => sum + p.bend * c.step, 0) - 2 * Math.PI) < 0.001)
  for (const track of [c, reverse]) {
    for (let d = -70; d <= 70; d += 5) assert.ok(distance(track.at(d), { x: 0, z: -d }) < 0.001)
    for (const { lon, lat, x, z } of hangzhouPlaces) {
      const p = hangzhouPoint(lon, lat, track.reversed)
      const back = hangzhouGeo(p.x, p.z, track.reversed)
      assert.ok(Math.hypot(back.lon - lon, back.lat - lat) < 1e-10)
      assert.ok(distance(p, track.reversed ? { x: -x, z: -z } : { x, z }) < 1e-6)
    }
    for (const segment of hangzhouRoads) {
      assert.ok(segment.en.length > 0 && segment.end > segment.s)
      const d = hangzhouDistance((segment.s + segment.end) / 2, track.reversed)
      for (const lap of [-1, 0, 1])
        assert.equal(hangzhouRoadAt(d + lap * c.length, track.reversed), segment)
    }
  }
  assert.equal(hangzhouRoads.at(-1)?.end, c.length)
  assert.equal(hangzhouPlaces.length, 23)
  assert.equal(hangzhouJunctions.length, 41)
  assert.equal(hangzhouWater.length, 20)
  assert.equal(
    hangzhouWater.reduce((total, p) => total + p.holes.length, 0),
    47,
  )
  assert.ok(hangzhouInWater(30, 0))
  assert.ok(!hangzhouInWater(-30, 0))
  for (const name of ['孤山', '湖心亭', '阮公墩', '三潭印月', '雷峰塔']) {
    const place = hangzhouPlaces.find((p) => p.name === name)
    assert.ok(place && !hangzhouInWater(place.x, place.z), name)
  }
  assert.ok(hangzhouWater[0].holes.length >= 32)
  for (const { s, points } of hangzhouJunctions) {
    assert.ok(distance(c.at(s), points[0]) < 0.1)
    assert.ok(points.slice(1).reduce((sum, p, i) => sum + distance(points[i], p), 0) > 40)
  }
})

test('all six bridge crests cross water and leave the banks and the rest of the route level', () => {
  assert.deepEqual(
    hangzhouBridges.map((b) => b.name),
    ['浚源桥', '景行桥', '隐秀桥', '卧龙桥', '流金桥', '环璧桥'],
  )
  for (const { s, start, end, height } of hangzhouBridges) {
    assert.equal(hangzhouRoadAt(s).name, '杨公堤')
    for (const side of [-barrier, 0, barrier]) {
      const p = c.at(s, side)
      assert.ok(hangzhouInWater(p.x, p.z))
      assert.ok(Math.abs(p.height - height) < 0.002)
      assert.ok(Math.abs(reverse.heightAt(-s) - height) < 0.002)
    }
    assert.ok(c.heightAt(start) < 0.002 && c.heightAt(end) < 0.002)
    assert.ok(c.at(s - 20).grade > 0 && c.at(s + 20).grade < 0)
  }
  for (const [i, p] of c.samples.entries()) {
    assert.ok(Math.abs(p.bend) < 1 / 44 && Math.abs(p.grade) < 0.08)
    if (hangzhouInWater(p.x, p.z)) assert.ok(p.height > 0.18)
    if (!hangzhouBridges.some((b) => i * c.step >= b.start && i * c.step <= b.end))
      assert.equal(p.height, 0)
  }
})

test('solo reference drivers complete both street directions in each weather without leaving the road', () => {
  const inputs = [idleControls(), idleControls()] as const
  for (const track of [c, reverse])
    for (const weather of ['clear', 'rain', 'snow', 'showers'] as const) {
      const model = weather === 'snow' ? 'formula' : weather === 'rain' ? 'nova' : 'm4'
      const race = makeRace(track, 1, { ...defaults, mode: 'trial', vehicles: [model, model], weather })
      const car = race.cars[0]
      race.brains[0] = makeAI(track, car.spec, 'hard', 0, car.offset)
      race.phase = 'racing'
      while (!race.trial?.completed && race.elapsed < track.length / 14) stepRace(race, inputs)
      assert.ok(race.trial?.result?.clean, `${weather}, reversed=${track.reversed}`)
      assert.equal(race.trial.result.time, car.lastCrossing)
    }
})
