import type { Group } from 'three'
import type { Circuit, Sample } from '../game/circuit.ts'
import { streetNetwork } from '../game/city-streets.ts'
import { hangzhouInWater } from '../game/hangzhou.ts'
import { type Avenue, east, west } from './beishan.ts'
import { seats as benches, walkDetails } from './beishan-walk.ts'
import { sectors } from './city-sectors.ts'
import { type Batch, lit, seeded, type XYZ } from './graphics.ts'
import { place } from './road.ts'
import { waterLevel } from './west-lake-boats.ts'

function bench(b: Batch, p: Sample) {
  const at = (x: number, y: number, z: number) => place(p, x, y, z)
  const angle = Math.atan2(p.tx, -p.tz)
  for (const z of [-0.73, 0.73]) {
    for (const x of [10.48, 10.84]) b.beam(at(x, 0.122, z), at(x, 0.59, z), 0.077, '#29312e')
    b.beam(at(10.99, 0.536, z), at(10.4, 0.536, z), 0.073, '#262f2a')
    b.beam(at(10.42, 0.53, z), at(10.29, 1.01, z), 0.068, '#263831')
  }
  for (let i = 0; i < 5; i++) {
    b.box(at(10.48 + i * 0.102, 0.598, 0), 0.089, 0.058, 1.97, i % 2 ? '#885435' : '#986041', angle)
    if (i < 3) b.box(at(10.414 - i * 0.034, 0.738 + 0.116 * i, 0), 0.049, 0.095, 1.97, '#935838', angle)
  }
}

// Small islands of pads, with open water for the rowing boats. Crossed clumps
// and tilted leaves at different depths move past one another during a drive.
function lotuses(root: Group, c: Circuit, mat: Avenue) {
  const beds = sectors(root, mat.lotus, 112, mat.compact ? 149 : 260)
  const rng = seeded(1970)
  for (const [from, to] of [
    [-222, -157],
    [-96, 65],
    [132, 173],
    [207, 288],
  ]) {
    for (let s = from; s < to; s += 1.17) {
      const width = 12 + 6 * Math.sin(s * 0.21) + 3 * Math.sin(s * 0.38)
      for (let d = 13 + rng() * 3; d < 16 + width; d += 1.2 + rng() * 2) {
        const q = c.at(s + rng() * 2, d)
        if (!hangzhouInWater(q.x, q.z)) continue
        const b = beds.at(q.x, q.z)
        const height = 0.94 + rng() * 0.83
        const tint = lit('#c3d19e', 0.64 + rng() * 0.6)
        const a = rng() * Math.PI
        const x = height * Math.cos(a),
          z = height * Math.sin(a)
        const point = (dx: number, dz: number, h: number): XYZ => [
          q.x + x * dx + z * dz,
          waterLevel + h,
          q.z + z * dx - x * dz,
        ]
        b.quad(
          point(-1, 0, -0.21),
          point(1, 0, -0.21),
          point(1, 0.23, height - 0.19),
          point(-1, 0.23, height - 0.19),
          lit(tint, 0.52),
          mat.lotus,
          0,
          0,
          1,
          1,
          tint,
        )
        b.quad(
          point(-0.5, -1, -0.16),
          point(-0.5, 1, -0.16),
          point(0.24, 1, 0.41),
          point(0.24, -1, 0.33),
          tint,
          mat.lotus,
        )
      }
    }
  }
  return beds.finish()
}

export function promenade(root: Group, c: Circuit, mat: Avenue) {
  const parts = sectors(root, mat.iron, 88, mat.compact ? 143 : 208)
  const rand = seeded(465)
  const net = streetNetwork()
  walkDetails(c, parts.at)
  for (const s of benches) {
    const p = c.at(s)
    bench(parts.at(p.x, p.z), p)
  }
  const step = 2.5
  for (let s = west; s < east; s += step) {
    const a = c.at(s),
      q = c.at(s + step)
    const b = parts.at(a.x, a.z)
    const pt = (x: number, y: number, d = 0) => place(a, x, y, d)
    const end = (x: number, y: number) => place(q, x, y)
    // A pale coping above a weathered retaining wall. The lakeside walk
    // stays open beside the benches and low planted banks.
    b.quad(
      pt(11.46, -1.55),
      end(11.46, -1.55),
      end(11.46, 0.165),
      pt(11.46, 0.165),
      '#736f58',
      mat.timber,
      0.505,
      0.01,
      0.99,
      0.49,
      '#ede3cc',
    )
    b.beam(pt(11.36, 0.18), end(11.36, 0.18), 0.187, '#b7ae9c')
    if (s % 5 === 0 && benches.every((t) => Math.abs(t - s) > 2.2)) {
      const metal = '#343931'
      b.beam(pt(11.28, 0.22), pt(11.28, 0.89), 0.107, metal)
      b.beam(pt(11.28, 0.21), pt(11.28, 0.4), 0.166, '#424439')
      b.beam(pt(11.28, 0.88), pt(11.28, 0.929), 0.144, '#817251')
      if (benches.every((t) => Math.abs(t - s - 5) > 2.2) && s < east - 5) {
        let prev = pt(11.28, 0.79)
        for (let i = 1; i <= 7; i++) {
          const cur = place(c.at(s + (i * 5) / 7), 11.28, 0.79 - 0.265 * Math.sin((i * Math.PI) / 7))
          b.beam(prev, cur, 0.027, metal)
          prev = cur
        }
      }
    }
    const verge = c.at(s + step / 2, -11.95)
    if (net.nearest(verge.x, verge.z).edge < 3.2) continue
    // Low planting along the house fronts, interrupted by garden entrances.
    const gap =
      [-170, -98, -47, -23, 76, 117, 150, 218, 238, 298].some((v) => Math.abs(v - s) < 3.2) ||
      Math.abs(s + step / 2 - 34.3) < 5.2
    if (gap || (s > 214 && s < 261)) continue
    const garden =
      (s > -31 && s < 4) ||
      (s > 89 && s < 173) ||
      (s > 184 && s < 211) ||
      s > 262 ||
      (s > -171 && s < -150) ||
      (s > -133 && s < -119)
    const h = garden ? 0.95 : 0.54
    b.quad(
      pt(-11.52, -0.1),
      end(-11.52, -0.1),
      end(-11.52, 0.46),
      pt(-11.52, 0.46),
      '#545349',
      mat.timber,
      0.508,
      0.02,
      0.993,
      0.245,
      '#f2ede1',
    )
    b.beam(pt(-11.49, 0.44), end(-11.49, 0.44), 0.144, '#a4a090')
    for (let i = 0; i < 4; i++) {
      const d = i * 0.63
      const top = h + 0.14 * rand()
      const pale = lit('#cfde9a', 0.55 + 0.67 * rand())
      b.quad(
        pt(-11.54, 0.38, d),
        pt(-11.54, 0.38, d + 0.68),
        pt(-11.58, top, d + 0.68),
        pt(-11.58, top, d),
        lit(pale, 0.5),
        mat.estate,
        0.51,
        0.01,
        0.987,
        0.49,
        pale,
      )
      b.quad(
        pt(-11.58, top, d),
        pt(-11.58, top, d + 0.68),
        pt(-12.15, top, d + 0.68),
        pt(-12.15, top, d),
        pale,
        mat.estate,
        0.51,
        0.01,
        0.987,
        0.49,
      )
      b.quad(
        pt(-11.45, 0.46, d - 0.08),
        pt(-11.47, 0.45, d + 0.67),
        pt(-11.67, top + 0.125, d + 0.69),
        pt(-11.66, top + 0.09, d - 0.03),
        lit(pale, 0.52),
        mat.spray,
        0,
        0,
        1,
        1,
        pale,
      )
    }
    if (!garden) continue
    const post = (y: number, d: number) => pt(-12.17, y, d)
    for (const y of [1.13, 1.7]) b.beam(post(y, 0), end(-12.17, y), 0.048, '#29312d')
    for (let i = 0; i < 12; i++) {
      const d = (i * step) / 12
      if (mat.compact)
        b.quad(
          post(0.57, d - 0.016),
          post(0.57, d + 0.016),
          post(1.83, d + 0.016),
          post(1.83, d - 0.016),
          '#272d29',
        )
      else b.beam(post(0.57, d), post(1.83, d), 0.027, '#272d29')
    }
    if (s % 5 === 0) {
      b.beam(post(0.19, 0), post(1.94, 0), 0.39, '#a5a08e')
      b.beam(post(1.91, 0), post(2.02, 0), 0.53, '#d2c9af')
    }
    for (let i = 0; i < 3; i++) {
      const ht = 1 + rand() * 2.58
      const d = rand() * step
      const side = 0.8 + rand() * 1.7
      const x = -13.2 - rand() * 2.95
      const tint = lit('#a0c7b2', 0.41 + rand() * 0.62)
      b.quad(
        pt(x, -0.19, d - side),
        pt(x, -0.19, d + side),
        pt(x + 0.7, ht, d + side),
        pt(x + 0.7, ht, d - side),
        lit(tint, 0.41),
        mat.crown,
        0,
        0.26,
        1,
        0.98,
        tint,
      )
    }
  }
  return [parts.finish(), lotuses(root, c, mat)]
}
