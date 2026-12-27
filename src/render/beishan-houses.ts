import type { Point } from '../game/circuit.ts'
import { hangzhouLength, hangzhouNearest } from '../game/hangzhou.ts'
import { type Avenue, onBeishan } from './beishan.ts'
import { expoWall, historicSigns, hotelFront } from './beishan-expo.ts'
import { type Batch, lit, type XYZ } from './graphics.ts'

// Work from the mapped footprints. Reserve the long elevations on either
// side of Geling Road for the exhibition hall and the red brick arcade.
export function heritagePlot(x: number, z: number) {
  if (x < -85 || x > 60 || z < -337 || z > 325) return
  const { s, distance } = hangzhouNearest(x, z)
  if (s > hangzhouLength - 323 && s < hangzhouLength - 294 && distance < 24) return 'hotel'
  if (!onBeishan(s, hangzhouLength) || distance > 50) return
  if (s > 10 && s < 57) return 'hall'
  if (s > 219 && s < 262 && distance < 31) return 'arcade'
  return 'villa'
}

export { historicSigns as hallPlaque }

type Plot = NonNullable<ReturnType<typeof heritagePlot>>

// In wall coordinates u follows the actual building edge, d points outwards.
// Both the window recesses and the arch soffits have depth when seen obliquely.
export function heritageWall(
  b: Batch,
  mat: Avenue,
  plaque: ReturnType<typeof historicSigns>,
  plot: Plot,
  a: Point,
  q: Point,
  h: number,
  winding: number,
) {
  const len = Math.hypot(q.x - a.x, q.z - a.z)
  const dx = (q.x - a.x) / len,
    dz = (q.z - a.z) / len
  const angle = Math.atan2(dz, dx)
  const loc = (u: number, y: number, d = 0): XYZ => [
    a.x + dx * u + winding * dz * d,
    y,
    a.z + dz * u - winding * dx * d,
  ]
  const front = dz * winding > 0.63
  const red = plot === 'arcade'
  const hotel = plot === 'hotel' && front && len > 33
  const gallery = red && front && len > 28
  const render = red ? '#e7b465' : '#ece0cb'
  const stone = red ? '#e5bf97' : '#dbc8ac'
  const eave = red ? '#775245' : '#3e3b37'
  const levels = hotel || plot === 'hotel' ? 3 : Math.max(1, Math.round(h / 3.65))
  const base = red ? 0.58 : 0.42
  const rise = (h - base - 0.32) / levels
  const count = gallery ? 8 : hotel ? 12 : Math.max(1, Math.round(len / 3.26))
  const span = len / count
  const shelf = (
    x: number,
    y: number,
    d: number,
    w: number,
    height: number,
    depth: number,
    color: string,
  ) => {
    b.box(loc(x, y, d), w, height, depth, color, angle)
  }
  if (plot === 'hall') return expoWall(b, mat, plaque, loc, shelf, len, h, front && len > 44)
  const tile = (x: number, w: number, y: number, top: number, d: number, brick = false) => {
    const u = 0.506
    b.quad(
      loc(x, y, d),
      loc(x + w, y, d),
      loc(x + w, top, d),
      loc(x, top, d),
      lit(brick ? '#efc5b1' : '#f3ebdc', brick ? 0.89 : 0.38),
      brick ? mat.expo : mat.timber,
      u,
      0.008,
      u + 0.486,
      0.492,
      brick ? '#ffe6d2' : '#e5e1d7',
    )
  }
  const entrance = (x: number, w: number, top: number) => {
    const wood = '#513626'
    const half = w / 2
    const sill = base + 0.024
    shelf(x, (sill + top) / 2, 0.041, w + 0.13, top - sill, 0.085, wood)
    for (const side of [-1, 1]) {
      const u = x + side * w * 0.25
      const lo = u - w * 0.21,
        hi = u + w * 0.21
      b.quad(
        loc(lo, sill + 0.55, 0.093),
        loc(hi, sill + 0.55, 0.093),
        loc(hi, top - 0.08, 0.093),
        loc(lo, top - 0.08, 0.093),
        '#c2c4bd',
        mat.estate,
        0.127,
        0.583,
        0.368,
        0.958,
      )
      shelf(u, sill + 0.307, 0.108, w * 0.399, 0.39, 0.045, '#805033')
      shelf(u, sill + 0.307, 0.137, w * 0.341, 0.28, 0.021, wood)
      shelf(x + side * 0.079, sill + 1.15, 0.156, 0.036, 0.47, 0.058, '#cbab66')
      shelf(x + side * (half + 0.143), (top + sill) / 2, 0.149, 0.228, top - sill + 0.21, 0.32, stone)
    }
    shelf(x, top - 0.585, 0.12, w, 0.085, 0.09, wood)
    shelf(x, top + 0.098, 0.163, w + 0.66, 0.225, 0.42, stone)
  }
  for (let i = 0; i < count; i++) tile(i * span, span, -0.18, base, 0)
  for (let k = 0; k < count; k++) {
    const x = k * span
    if (gallery) {
      for (let j = 0; j < 4; j++)
        tile(x, span, base + (j * rise) / 2, base + ((j + 1) * rise) / 2, 0, true)
    } else {
      b.quad(
        loc(x, base),
        loc(x + span, base),
        loc(x + span, h),
        loc(x, h),
        lit(render, 0.75),
        mat.expo,
        0.006,
        0.51,
        0.492,
        0.99,
        red ? '#ffe294' : '#fff8ef',
      )
    }
  }
  shelf(len * 0.5, base, 0.026, len + 0.05, 0.13, 0.16, stone)
  for (let j = 0; j < levels; j++) {
    const y = base + j * rise
    const arcade = gallery
    const reach = arcade ? 1.05 : 0.18
    shelf(len / 2, y + rise - 0.025, reach * 0.46, len + 0.13, 0.18, reach + 0.23, stone)
    shelf(len / 2, y + rise - 0.185, reach * 0.54, len + 0.06, 0.12, reach + 0.08, eave)
    if (len < 1.9) continue
    for (let i = 0; i < count; i++) {
      const mid = (i + 0.5) * span
      const width = Math.min(span * 0.86, red && !gallery ? 1.34 : 2.58)
      const bottom = y + 0.37
      const top = y + rise - 0.39
      if (!j && (gallery || (!red && front && len > 11)) && i === Math.floor(count / 2)) {
        entrance(mid, 1.74, Math.min(top, 3.78))
      } else {
        const u = red ? 0.505 : 0.005
        const frame = red ? width * 0.41 : width * 0.304
        const tint = lit('#efeee8', (arcade ? 0.52 : 0.93) + 0.086 * Math.sin(i * 7.23 + 5.4 * j + a.x))
        b.quad(
          loc(mid - width / 2, bottom, 0.013),
          loc(mid + width / 2, bottom, 0.013),
          loc(mid + width / 2, top, 0.013),
          loc(mid - width / 2, top, 0.013),
          tint,
          mat.estate,
          u,
          0.505,
          u + 0.49,
          0.995,
          tint,
        )
        shelf(mid, bottom + 0.034, 0.108, frame * 2 + 0.24, 0.115, 0.255, stone)
        if (front) {
          for (const sign of [-1, 1])
            shelf(mid + frame * sign, (bottom + top) * 0.5, 0.038, 0.11, top - bottom, 0.09, stone)
          shelf(mid, top + 0.036, 0.083, frame * 2 + 0.3, 0.147, 0.21, stone)
        }
      }
      if (arcade) {
        const floor = loc(i * span, y)
        b.quad(
          floor,
          loc((i + 1) * span, y),
          loc((i + 1) * span, y, 1.09),
          loc(i * span, y, 1.09),
          '#827366',
        )
        const r = span / 2 - 0.29
        const spring = y + rise * 0.584
        for (let k = 0; k < 14; k++) {
          const curve = (t: number, d: number): XYZ =>
            loc(
              mid - r * Math.cos((t * Math.PI) / 14),
              spring + rise * 0.3 * Math.sin((t * Math.PI) / 14),
              d,
            )
          const lo = curve(k, 1.09),
            hi = curve(k + 1, 1.09)
          b.quad(
            lo,
            hi,
            [hi[0], y + rise, hi[2]],
            [lo[0], y + rise, lo[2]],
            '#f3ddc3',
            mat.expo,
            0.51 + (0.48 * k) / 14,
            0.021,
            0.51 + (0.48 * (k + 1)) / 14,
            0.43,
          )
          b.quad(lo, curve(k, 0.67), curve(k + 1, 0.67), hi, '#6f4432')
          b.beam(lo, hi, 0.113, '#bc805c')
        }
        if (j || i !== 4) {
          for (const level of [0.13, 0.91, 1.02]) shelf(mid, y + level, 1, span, 0.066, 0.093, '#261f1d')
          for (let k = 1; k < 16; k++) {
            const x = (i + k / 16) * span
            b.quad(
              loc(x - 0.023, y, 1),
              loc(x + 0.023, y, 1),
              loc(x + 0.023, y + 1, 1),
              loc(x - 0.023, y + 1, 1),
              '#211c18',
            )
            for (const sign of [-1, 1]) {
              const m = x + sign * 0.076
              b.quad(
                loc(x, y + 0.29, 1),
                loc(m, y + 0.51, 1),
                loc(m, y + 0.61, 1),
                loc(x, y + 0.83, 1),
                '#382b23',
              )
            }
          }
        }
      }
    }
    if (arcade) {
      for (let k = 0; k <= count; k++) {
        const x = k * span
        const height = rise * 0.585
        shelf(x, y + height / 2, 0.86, 0.56, height, 0.46, '#894c3a')
        tile(x - 0.28, 0.56, y, y + height, 1.106, true)
        for (const edge of [0.12, height - 0.12]) {
          shelf(x, y + edge, 0.873, 0.72, 0.145, 0.598, stone)
          shelf(x, y + edge + 0.088, 0.873, 0.81, 0.06, 0.67, '#bc8560')
        }
      }
    }
  }
  shelf(len / 2, h - 0.15, 0.14, len + 0.54, 0.36, 0.62, eave)
  shelf(len / 2, h + 0.04, 0.17, len + 0.74, 0.12, 0.81, stone)
  if (hotel) hotelFront(b, loc, shelf, plaque, len, h)
}
