import type { Group, Texture } from 'three'
import { SRGBColorSpace } from 'three'
import type { Circuit, Point } from '../game/circuit.ts'
import { streetNetwork } from '../game/city-streets.ts'
import { hangzhouInWater, hangzhouNearest, hangzhouPlaces } from '../game/hangzhou.ts'
import { onBeishan } from './beishan.ts'
import { sectors } from './city-sectors.ts'
import { type Batch, lit, seeded, solid, type XYZ } from './graphics.ts'
import type { Surfaces } from './surfaces.ts'
import { westLakeReserved } from './west-lake-landmarks.ts'

const gaps = hangzhouPlaces
  .filter((p) =>
    [
      '雷峰塔',
      '保俶塔',
      '断桥残雪',
      '岳王庙',
      '西泠桥',
      '长桥',
      '集贤亭',
      '净慈寺',
      '曲院风荷',
      '夕影亭',
    ].includes(p.name),
  )
  .map((p) => ({ ...p, ...hangzhouNearest(p.x, p.z) }))
export function cityGardens(root: Group, c: Circuit, mat: Surfaces, map: Texture) {
  map.colorSpace = SRGBColorSpace
  map.anisotropy = 4
  const leaves = solid(map, { alphaTest: 0.45 })
  leaves.name = 'canopy'
  const net = streetNetwork()
  const trees = sectors(root, leaves, 190, 407)
  const grove = sectors(root, leaves, 425, 1040)
  const random = seeded(51431)
  const shades = ['#d2e49c', '#a6d4a1', '#f0e5ad', '#b5cc9c', '#aace84', '#bdd99d']
  const bark = ['#6e5740', '#726355', '#665d53', '#766954']
  const plant = (
    b: Batch | undefined,
    p: Point,
    h: number,
    angle: number,
    type: number,
    close: boolean,
  ) => {
    const [left, right] = [
      [427, 830],
      [840, 1432],
      [1447, 1758],
    ][type]
    const r = (h * (right - left)) / 1774
    const shade = lit(shades[Math.floor(random() * shades.length)], 0.83 + random() * 0.36)
    const trunk = close ? bark[Math.floor(random() * bark.length)] : undefined
    if (!b) return
    const tint = lit(shade, 0.54)
    const y = -0.16
    for (let i = 0; i < 2; i++) {
      const a = angle + i * 1.57079633
      const x = Math.cos(a) * r,
        z = Math.sin(a) * r
      b.quad(
        [p.x - x, y, p.z - z],
        [p.x + x, y, p.z + z],
        [p.x + x, h, p.z + z],
        [p.x - x, h, p.z - z],
        tint,
        leaves,
        left / 1774,
        0.014,
        right / 1774,
        1,
        shade,
      )
    }
    if (trunk) {
      const a: XYZ = [p.x, 0, p.z]
      const crown: XYZ = [p.x + 0.12, h * 0.275, p.z + 0.08]
      // A solid fork and cast canopy shadow give the avenue depth from either seat.
      for (let i = 0; i < 3; i++) {
        const start = i === 0 ? a : crown
        const end: XYZ =
          i === 0
            ? crown
            : [p.x + (i === 1 ? -1 : 1) * r * 0.53, h * 0.52, p.z + (i === 1 ? 1 : -1) * r * 0.34]
        const w = i === 0 ? 0.21 : 0.113
        for (const axis of [0, 2]) {
          const dx = axis === 0 ? w : 0,
            dz = axis === 2 ? w : 0
          b.quad(
            [start[0] - dx, start[1], start[2] - dz],
            [start[0] + dx, start[1], start[2] + dz],
            [end[0] + dx * 0.72, end[1], end[2] + dz * 0.72],
            [end[0] - dx * 0.72, end[1], end[2] - dz * 0.72],
            trunk,
            mat.base,
          )
        }
      }
      b.quad(
        [p.x - 0.67, 0.14, p.z - 0.67],
        [p.x - 0.67, 0.14, p.z + 0.67],
        [p.x + 0.67, 0.14, p.z + 0.67],
        [p.x + 0.67, 0.14, p.z - 0.67],
        '#59594b',
        mat.gravel,
      )
    }
  }
  for (let s = -2; s < c.length - 5; s += 8.5 + random() * 3.4) {
    if (c.heightAt(s) > 0.08) continue
    for (const side of [-1, 1]) {
      const p = c.at(s, side * 9.53)
      // Open the view toward scenic sites as the driver approaches, as
      // well as directly beside them. Preserve clear sight lines at junctions.
      if (net.nearest(p.x, p.z).edge < 3 || westLakeReserved(p.x, p.z)) continue
      const onLake = side > 0 && hangzhouInWater(p.x - p.tz * 9, p.z + p.tx * 9)
      const exposed = gaps.some(
        (g) =>
          Math.abs(g.s - s) < Math.min(124, 44 + g.distance * 0.45) &&
          ((g.z - p.z) * p.tx - (g.x - p.x) * p.tz) * side > 0,
      )
      if (exposed || (onLake && random() < 0.62)) continue
      const city = s > 1300 && s < 3380
      const type = city && random() < 0.28 ? 2 : 1
      const h = (city ? 10.4 : 13.6) + random() * 4.8
      // Preserve the sequence for the other streets and the distant hills.
      const angle = Math.atan2(p.tx, -p.tz) + random() * 0.63
      plant(onBeishan(s, c.length) ? undefined : trees.at(p.x, p.z), p, h, angle, type, true)
    }
  }
  // Layers of trees across the lake give the islands a separate silhouette.
  for (let i = 0; i < 7550; i++) {
    const s = random() * c.length
    const side = random() > 0.5 ? 1 : -1
    const span = i < 5600 ? 20 + random() * 95 : 115 + random() * 370
    const p = c.at(s, side * span)
    if (
      (s > 1350 && s < 3600 && side < 0) ||
      hangzhouInWater(p.x, p.z) ||
      westLakeReserved(p.x, p.z) ||
      net.nearest(p.x, p.z).edge < 1.3 ||
      hangzhouNearest(p.x, p.z).distance < 15.5
    )
      continue
    if (
      span < 150 &&
      gaps.some((g) => Math.abs(g.s - s) < 102 && ((g.z - p.z) * p.tx - (g.x - p.x) * p.tz) * side > 0)
    )
      continue
    plant(
      grove.at(p.x, p.z),
      p,
      6.5 + random() * 13,
      random() * 3,
      random() < 0.08 ? 0 : random() < 0.86 ? 1 : 2,
      false,
    )
  }
  return [trees.finish(), grove.finish()]
}
