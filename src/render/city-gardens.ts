import type { Group } from 'three'
import type { Circuit, Point } from '../game/circuit.ts'
import { streetNetwork } from '../game/city-streets.ts'
import { hangzhouInWater, hangzhouNearest } from '../game/hangzhou.ts'
import { sectors } from './city-sectors.ts'
import { type Batch, lit, seeded, type XYZ } from './graphics.ts'
import { lakeTreeLayout, streetTrees } from './lake-avenues.ts'
import { gardenBanks } from './lake-parks.ts'
import { place } from './road.ts'
import type { Surfaces } from './surfaces.ts'
import { westLakeReserved } from './west-lake-landmarks.ts'
import type { Loop } from './west-lake-loop.ts'
import { photoCanopy, photoV } from './west-lake-trees.ts'

export function cityGardens(root: Group, c: Circuit, mat: Surfaces, loop: Loop) {
  const net = streetNetwork()
  const { compact } = loop
  const trees = lakeTreeLayout(c)
  const beds = sectors(root, loop.verge, 122, compact ? 94 : 152)
  const grove = sectors(root, loop.trees, 347, compact ? 695 : 921)
  gardenBanks(c, beds.at, mat, loop)
  const rand = seeded(31518)
  // Lawn borders and curved clumps of mondo grass, planted behind the walk.
  // Keep the drop to the water and steps into side streets unobstructed.
  function border(b: Batch, p: Point, y: number, a: number, w: number, h: number, hedge: boolean) {
    const pt = (u: number, v: number, d = 0): XYZ => [
      p.x + Math.cos(a) * u - Math.sin(a) * d,
      y + v,
      p.z + Math.sin(a) * u + Math.cos(a) * d,
    ]
    const color = lit(hedge ? '#bcceb2' : '#d0e6be', 0.69 + 0.54 * rand())
    const low = hedge ? 0.45 : 0.13,
      high = hedge ? 0.86 : 0.36
    const dx = rand() > 0.5 ? 0.99 : 0.01
    b.quad(
      pt(-w, 0),
      pt(w, 0),
      pt(w, h, 0.16),
      pt(-w, h, 0.16),
      lit(color, 0.42),
      loop.verge,
      dx,
      low,
      1 - dx,
      high,
      color,
    )
    if (!compact || hedge) {
      b.quad(
        pt(-w * 0.97, 0, 0.41),
        pt(w * 0.97, 0, 0.46),
        pt(w * 0.97, h * 0.88, 0.04),
        pt(-w * 0.97, h * 0.9, 0.04),
        lit(color, 0.31),
        loop.verge,
        1 - dx,
        low,
        dx,
        high,
        color,
      )
    }
  }
  // Raised planters on the paved plaza. Keep clear of crossings and bus bays.
  for (const [side, start, end] of [
    [1, 2507, 2524],
    [1, 2647, 2719],
    [-1, 2315, 2440],
    [-1, 2650, 2878],
  ]) {
    for (let s = start; s < end; s += 12.8) {
      const p = c.at(s, side * 13.1)
      if (net.nearest(p.x, p.z).edge < 4.2) continue
      const b = beds.at(p.x, p.z)
      const a = Math.atan2(p.tz, p.tx)
      b.box(place(p, 0, 0.15), 4.3, 0.45, 1.24, '#716e62', a)
      b.box(place(p, 0, 0.41), 4.43, 0.12, 1.33, '#d5cdbd', a)
      b.box(place(p, 0, 0.471), 4.19, 0.032, 1.07, '#403923', a)
      border(b, p, 0.41, a, 2.21, 1.18, true)
      border(b, p, 0.44, a + Math.PI, 2.18, 0.77, false)
    }
  }
  for (const tree of trees) {
    const { x, z, s, side, kind } = tree
    const b = beds.at(x, z)
    const p = c.at(s, side * 9.14)
    const a = Math.atan2(p.tz, p.tx)
    const soil = (i: number, j: number) => place(p, 0.82 * i, 0.131, 1.16 * j)
    b.quad(soil(-1, -1), soil(1, -1), soil(1, 1), soil(-1, 1), '#72604c', mat.gravel)
    if (kind < 4 || kind === 6) border(b, p, 0.102, a, 1.2, 0.26 + 0.25 * rand(), false)
    const garden = s >= 7290 && s < 10600
    const lake = s > 10600 || s < 1320
    if (!garden && !lake && s < 3320) continue
    for (let i = 0; i < (garden ? 4 : 3); i++) {
      const q = c.at(s + i * 3.25, side * (11.92 + 0.67 * rand()))
      if (side === 1 && Math.abs(s + i * 3.25 - 4110) < 9.5) continue
      if (side === -1 && Math.abs(s + i * 3.25 - 4002) < 7.8) continue
      if (
        q.height > 0.05 ||
        hangzhouInWater(q.x, q.z) ||
        net.nearest(q.x, q.z).edge < 2.8 ||
        westLakeReserved(q.x, q.z)
      )
        continue
      if (lake && side > 0 && rand() < 0.55) continue
      const hedge = garden || rand() < 0.61
      const width = 1.76 + 0.64 * rand()
      border(b, q, -0.13, a, width, hedge ? 0.75 + 0.73 * rand() : 0.51 + rand() * 0.31, hedge)
      if (!compact && garden) border(b, q, -0.06, a + 0.35, 1.72, 0.62, false)
    }
  }
  // Use the full cut-out only away from the curb. Even a view from the
  // opposite bank has a silhouette, without six overlaid planes per tree.
  const shades = ['#d8dfa9', '#b8cdaf', '#f1e2bc', '#afc1ad', '#c9dca1', '#d1d6b0']
  for (let i = 0; i < (compact ? 5880 : 7980); i++) {
    const s = rand() * c.length
    const side = rand() > 0.5 ? 1 : -1
    const span = rand() < 0.76 ? 19 + rand() * 92 : 110 + rand() * 370
    const p = c.at(s, side * span)
    if (
      (s > 1350 && s < 3600 && side < 0) ||
      hangzhouInWater(p.x, p.z) ||
      westLakeReserved(p.x, p.z) ||
      net.nearest(p.x, p.z).edge < 3.6 ||
      hangzhouNearest(p.x, p.z).distance < 16.5
    )
      continue
    const visible = !(side < 0 && Math.abs(s - 4002) < 17.6 && span < 43)
    const b = grove.at(p.x, p.z)
    const type = rand() < 0.14 ? 0 : rand() < 0.55 ? 1 : 2
    const h = 7 + rand() * 12
    const a = rand() * Math.PI
    const shade = lit(shades[Math.floor(rand() * shades.length)], 0.82 + rand() * 0.42)
    if (!visible) continue
    const [l, r] = photoCanopy[type]
    for (let j = 0; j < 2; j++) {
      const angle = a + j * Math.PI * 0.5
      const x = h * 0.42 * Math.cos(angle),
        z = h * 0.42 * Math.sin(angle)
      b.quad(
        [p.x - x, -0.24, p.z - z],
        [p.x + x, -0.24, p.z + z],
        [p.x + x, h, p.z + z],
        [p.x - x, h, p.z - z],
        lit(shade, 0.38),
        loop.trees,
        l,
        photoV[0],
        r,
        photoV[1],
        shade,
      )
    }
  }
  return [streetTrees(root, trees, loop), beds.finish(), grove.finish()]
}
