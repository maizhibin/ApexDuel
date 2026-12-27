import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Box3, LOD, Mesh, PerspectiveCamera, Texture, Vector3 } from 'three'
import { circuitFor, circuits } from '../src/game/circuit.ts'
import { streetNetwork } from '../src/game/city-streets.ts'
import { hangzhouInWater, hangzhouNearest, hangzhouPlaces } from '../src/game/hangzhou.ts'
import { disposeGroup, solid } from '../src/render/graphics.ts'
import { westLakeLandmarks, westLakeReserved } from '../src/render/west-lake-landmarks.ts'

const circuit = circuits.find((c) => c.series === 'city')
assert.ok(circuit)
const lamp = solid()
const trees = new Texture()
const scene = westLakeLandmarks(circuit, lamp, trees)
scene.updateMatrixWorld(true)

test('West Lake buildings match the map and reverse around the grid with their original scale', () => {
  assert.equal(westLakeLandmarks(circuitFor(0), lamp).children.length, 0)
  const reverse = westLakeLandmarks(circuitFor(circuit.index, true), solid(), new Texture())
  reverse.updateMatrixWorld(true)
  for (const name of ['雷峰塔', '保俶塔', '断桥', '集贤亭', '夕影亭', '西泠桥', '岳王庙', '南屏晚钟']) {
    const p = hangzhouPlaces.find((p) => p.name === name)
    assert.ok(p)
    assert.ok(westLakeReserved(p.x, p.z), name)
    for (const [root, sign] of [
      [scene, 1],
      [reverse, -1],
    ] as const) {
      const node = root.getObjectByName(name)
      assert.ok(node instanceof LOD)
      const v = node.getWorldPosition(new Vector3())
      assert.ok(Math.hypot(v.x - sign * p.x, v.z - sign * p.z) < 0.15, name)
      if (name === '雷峰塔' || name === '保俶塔') {
        const top = new Box3().setFromObject(node).max.y - node.position.y
        assert.ok(Math.abs(top - (name === '雷峰塔' ? 71.7 : 45)) < 0.06)
      }
    }
  }
  disposeGroup(reverse)
})

test('banks, towers and bridge railings leave all roads clear and the skiffs fully afloat', () => {
  const streets = streetNetwork()
  const point = new Vector3()
  let boats = 0
  for (const site of scene.children) {
    const afloat = ['手划船', '三潭印月', '荷塘'].includes(site.name)
    if (site.name === '手划船') boats++
    const { x, z } = site.position
    const bounds = new Box3().setFromObject(site)
    const near = hangzhouNearest(x, z).distance < 14 + bounds.getSize(point).length()
    site.traverse((o) => {
      if (!(o instanceof Mesh)) return
      const pos = o.geometry.getAttribute('position')
      for (let i = 0; i < pos.count; i++) {
        point.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld)
        const { x, y, z } = point
        assert.ok(Number.isFinite(x + y + z))
        if (near) assert.ok(hangzhouNearest(x, z).distance >= 14, site.name)
        if (y >= -0.025) assert.ok(streets.nearest(x, z).edge >= 0, site.name)
        if (afloat) assert.ok(hangzhouInWater(x, z), site.name)
      }
    })
  }
  assert.ok(boats >= 12)
})

test('each camera selects a local landmark level with shared lamps and bounded draws', () => {
  const camera = new PerspectiveCamera()
  const tower = scene.getObjectByName('雷峰塔')
  assert.ok(tower instanceof LOD)
  const count = (d: number) => {
    camera.position.copy(tower.position)
    camera.position.x += d
    camera.updateMatrixWorld(true)
    tower.update(camera)
    let triangles = 0
    tower.traverseVisible((o) => {
      if (o instanceof Mesh) triangles += o.geometry.index.count / 3
    })
    return triangles
  }
  const near = count(190),
    far = count(710)
  assert.ok(far > 0 && far < near / 2)
  assert.equal(count(1700), 0)
  assert.equal(count(210), near)
  assert.ok(tower.levels[0].object.children.some((o) => o instanceof Mesh && o.material === lamp))
  let triangles = 0
  for (const group of scene.children) {
    assert.ok(group instanceof LOD)
    assert.ok(group.levels[0].object.children.length <= 3)
    group.traverse((o) => {
      if (o instanceof Mesh) triangles += o.geometry.index.count / 3
    })
  }
  assert.ok(triangles < 195000, `generated ${triangles} triangles`)
})
