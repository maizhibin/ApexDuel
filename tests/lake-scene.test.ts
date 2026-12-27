import assert from 'node:assert/strict'
import { statSync } from 'node:fs'
import { basename } from 'node:path'
import { test } from 'node:test'
import * as THREE from 'three'
import { circuits } from '../src/game/circuit.ts'
import { buildingFootprints, busStops } from '../src/game/city-data.ts'
import { cityPoints, streetNetwork } from '../src/game/city-streets.ts'
import { hangzhouInWater, hangzhouNearest, lakeEntrances } from '../src/game/hangzhou.ts'
import { conditions } from '../src/game/setup.ts'
import { onBeishan } from '../src/render/beishan.ts'
import { avenueLighting } from '../src/render/beishan-light.ts'
import { culturalPlot } from '../src/render/city-culture.ts'
import { disposeGroup, solid } from '../src/render/graphics.ts'
import { lakeTreeLayout, streetTrees } from '../src/render/lake-avenues.ts'
import { lakeSilhouettes } from '../src/render/lake-reflections.ts'
import { sceneryShadow } from '../src/render/scenery-shadow.ts'
import { westLakeLandmarks } from '../src/render/west-lake-landmarks.ts'
import { lakeMaterials } from '../src/render/west-lake-loop.ts'

test('each lake sheet has a smaller touch alternative within the mobile delivery budget', () => {
  const sizes = (compact: boolean) => {
    const files = new Map<string, number>()
    lakeMaterials(compact, (url) => {
      const length = statSync(url).size
      assert.ok(length > 0)
      files.set(basename(url.pathname), length)
      return solid()
    })
    return files
  }
  const full = sizes(false),
    mobile = sizes(true)
  assert.deepEqual([...mobile.keys()], [...full.keys()])
  for (const [sheet, bytes] of mobile) assert.ok(bytes < (full.get(sheet) ?? 0), sheet)
  assert.ok([...mobile.values()].reduce((n, v) => n + v, 0) < 2_400_000)
})

test('the cultural facades attach to their four intended building footprints', () => {
  const found: string[] = []
  for (const [, , packed] of buildingFootprints) {
    const ps = cityPoints(packed)
    const plot = culturalPlot(
      ps.reduce((n, p) => n + p.x, 0) / ps.length,
      ps.reduce((n, p) => n + p.z, 0) / ps.length,
    )
    if (plot) found.push(plot.kind)
  }
  assert.deepEqual(found.sort(), ['college', 'studios', 'theatre', 'wing'])
})

const city = circuits[circuits.findIndex((c) => c.series === 'city')]
const art = (compact: boolean) =>
  lakeMaterials(compact, (_, name, options) => {
    const mat = solid(new THREE.Texture(), { alphaTest: options?.mask ? 0.44 : 0 })
    mat.name = name
    return mat
  })

test('the additional avenue trees stay on dry sidewalks, clear of bus stops and connecting roads', () => {
  const trees = lakeTreeLayout(city)
  const streets = streetNetwork()
  assert.deepEqual(trees, lakeTreeLayout(city))
  assert.ok(trees.length > 1300 && trees.length < 1680)
  for (const { x, z, s } of trees) {
    assert.ok(!onBeishan(s, city.length))
    assert.ok(!hangzhouInWater(x, z))
    assert.ok(streets.nearest(x, z).edge >= 4)
    assert.ok(hangzhouNearest(x, z).distance >= 8.9)
    assert.ok(!busStops.some(([, u, v]) => Math.hypot(x - u, z - v) < 4.5))
  }
})

test('split views share fixed tree buffers and retain the texture when rotating the route', () => {
  const loop = art(true)
  const root = new THREE.Group()
  const trees = lakeTreeLayout(city)
  const update = streetTrees(root, trees, loop)
  const parts = root.children.filter((p) => p instanceof THREE.InstancedMesh)
  assert.ok(parts.length > 0 && parts.length <= 21)
  const count = () => parts.filter((o) => o.material === loop.bark).reduce((n, o) => n + o.count, 0)
  let high = 0
  for (let s = 0; s < city.length; s += 60) {
    update([city.at(s)])
    const triangles = parts.reduce((n, o) => n + (o.count * o.geometry.index.count) / 3, 0)
    assert.ok(count() <= 65 && triangles < 22000)
    high = Math.max(high, count())
  }
  assert.ok(high > 48)
  const p = city.at(4100),
    q = city.at(9100)
  update([p])
  const first = count()
  const versions = parts.map((o) => o.instanceMatrix.version)
  update([city.at(4102)])
  assert.deepEqual(
    parts.map((o) => o.instanceMatrix.version),
    versions,
  )
  update([q])
  const second = count()
  update([p, q])
  assert.ok(first > 12 && second > 12)
  assert.equal(count(), first + second)
  update([p, p])
  assert.equal(count(), first)
  let freed = 0,
    released = 0
  const bark = loop.bark.map
  assert.ok(bark)
  bark.addEventListener('dispose', () => released++)
  for (const o of parts) o.addEventListener('dispose', () => freed++)
  disposeGroup(root, new Set([bark]))
  assert.equal(freed, parts.length)
  assert.equal(released, 0)
  bark.dispose()
  assert.equal(released, 1)
})

test('textured landmarks keep their mapped entrances and use a single light reflection mesh', () => {
  const triangles: number[] = []
  for (const compact of [false, true]) {
    const root = westLakeLandmarks(city, solid(), undefined, art(compact))
    for (const [name, p] of [
      ['钱王祠', lakeEntrances.qian],
      ['郭庄', lakeEntrances.guo],
      ['雷峰塔山门', city.at(6193, 44)],
    ] as const) {
      const obj = root.getObjectByName(name)
      assert.ok(obj instanceof THREE.LOD)
      assert.ok(Math.hypot(obj.position.x - p.x, obj.position.z - p.z) < 0.01)
    }
    let total = 0
    for (const lod of root.children) {
      assert.ok(lod instanceof THREE.LOD && lod.levels[0].object.children.length <= 6)
      lod.traverse((o) => {
        if (o instanceof THREE.Mesh) total += o.geometry.index.count / 3
      })
    }
    assert.ok(total < 173000)
    const reflected = lakeSilhouettes(root, compact)
    const pos = reflected.getAttribute('position')
    const tint = reflected.getAttribute('tone')
    assert.equal(pos.count, tint.count)
    assert.ok(pos.array.every(Number.isFinite) && tint.array.every(Number.isFinite))
    assert.ok(reflected.index)
    const faces = reflected.index.count / 3
    assert.ok(faces > 120 && faces < (compact ? 7000 : 10000))
    triangles.push(faces)
    reflected.dispose()
    disposeGroup(root)
  }
  assert.ok(triangles[1] < triangles[0])
})

test('local shadow caches are distinct per player and stable across a texel-aligned refresh', () => {
  const root = new THREE.Group()
  const mat = solid()
  mat.name = 'canopy'
  root.add(new THREE.Mesh(new THREE.BoxGeometry(), mat))
  const street = avenueLighting()
  const global = sceneryShadow()
  const day = conditions('clear', 'day', 0)
  const targets: THREE.Texture[] = []
  const renderer: Parameters<typeof global.capture>[0] = {
    capabilities: { maxTextureSize: 4096 },
    getRenderTarget: () => null,
    setRenderTarget(target) {
      if (!target) return
      assert.equal(target.width, 1152)
      assert.equal(target.height, 1152)
      assert.ok(target.depthTexture)
      targets.push(target.depthTexture)
    },
    render() {},
  }
  global.bind(root, true, true)
  global.capture(renderer, day, false)
  assert.equal(targets.length, 0)
  street.bind(root, true, null, true)
  street.expose(day)
  const draw = (x: number, i = 0) => street.capture(renderer, day, new THREE.Vector3(x, 0, 102), i)
  draw(0)
  const a = street.uniforms.streetProjection.value.clone()
  const map = street.uniforms.streetDepth.value
  draw(790, 1)
  assert.notEqual(map, street.uniforms.streetDepth.value)
  draw(27)
  assert.equal(street.uniforms.streetDepth.value, map)
  assert.deepEqual(street.uniforms.streetProjection.value.elements, a.elements)
  draw(785, 1)
  assert.equal(targets.length, 2)
  draw(30)
  assert.equal(targets.length, 3)
  const b = street.uniforms.streetProjection.value
  for (const i of [12, 13]) {
    const delta = (b.elements[i] - a.elements[i]) * 1152 * 0.5
    assert.ok(Math.abs(Math.round(delta) - delta) < 1e-5)
  }
  assert.equal(targets[0], targets[2])
  street.invalidate()
  draw(30)
  draw(785, 1)
  assert.equal(targets.length, 5)
  street.bind(new THREE.Group(), false)
  assert.equal(street.uniforms.streetDepth.value, null)
})
