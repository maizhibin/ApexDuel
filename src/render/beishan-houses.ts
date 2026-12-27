import type { Point } from '../game/circuit.ts'
import { hangzhouLength, hangzhouNearest } from '../game/hangzhou.ts'
import { type Avenue, onBeishan } from './beishan.ts'
import { type Batch, lit, paintTexture, solid, type XYZ } from './graphics.ts'

// Work from the mapped footprints. Reserve the long elevations on either
// side of Geling Road for the exhibition hall and the red brick arcade.
export function heritagePlot(x: number, z: number) {
  if (x < -85 || x > 60 || z < -337 || z > 260) return
  const { s, distance } = hangzhouNearest(x, z)
  if (!onBeishan(s, hangzhouLength) || distance > 50) return
  if (s > 10 && s < 57) return 'hall'
  if (s > 219 && s < 262 && distance < 31) return 'arcade'
  return 'villa'
}

export function hallPlaque() {
  const m = solid(
    paintTexture(896, 128, (ctx) => {
      const bronze = ctx.createLinearGradient(0, 0, 0, 128)
      bronze.addColorStop(0, '#504431')
      bronze.addColorStop(0.52, '#2a241d')
      bronze.addColorStop(1, '#493624')
      ctx.fillStyle = bronze
      ctx.fillRect(0, 0, 896, 128)
      ctx.strokeStyle = '#d7b068'
      ctx.lineWidth = 3
      ctx.strokeRect(7, 7, 882, 114)
      ctx.font = 'bold 62px "Songti SC", "SimSun", serif'
      ctx.fillStyle = '#ffe3a6'
      ctx.textBaseline = 'middle'
      ctx.textAlign = 'center'
      ctx.fillText('西 湖 博 览 会 博 物 馆', 448, 53, 828)
      ctx.font = '600 21px Georgia,serif'
      ctx.fillText('W E S T   L A K E   E X P O   M U S E U M', 448, 101)
    }),
  )
  return m
}

type Plot = NonNullable<ReturnType<typeof heritagePlot>>

// In wall coordinates u follows the actual building edge, d points outwards.
// Both the window recesses and the arch soffits have depth when seen obliquely.
export function heritageWall(
  b: Batch,
  mat: Avenue,
  plaque: ReturnType<typeof hallPlaque>,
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
  const hall = plot === 'hall'
  const gallery = red && front && len > 28
  const portico = hall && front && len > 44
  const render = hall ? '#dfb574' : red ? '#a85337' : '#ece0cb'
  const stone = hall ? '#f4d79d' : '#dbc8ac'
  const eave = hall ? '#b48b51' : '#3e3b37'
  const levels = hall ? 2 : Math.max(1, Math.round(h / 3.5))
  const base = red ? 0.58 : 0.42
  const rise = (h - base - 0.32) / levels
  const count = gallery ? 7 : portico ? 19 : Math.max(1, Math.round(len / 3.26))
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
  const tile = (x: number, w: number, y: number, top: number, d: number, brick = false) => {
    const u = brick ? 0.006 : 0.506
    b.quad(
      loc(x, y, d),
      loc(x + w, y, d),
      loc(x + w, top, d),
      loc(x, top, d),
      lit('#f3ebdc', brick ? 0.68 : 0.38),
      mat.timber,
      u,
      0.008,
      u + 0.486,
      0.492,
      '#e5e1d7',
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
  if (red) {
    for (let j = 0; j < levels * 3; j++)
      for (let i = 0; i < count * 2; i++)
        tile((i * span) / 2, span / 2, base + (j * rise) / 3, base + ((j + 1) * rise) / 3, 0.001, true)
  } else
    b.quad(
      loc(0, base),
      loc(len, base),
      loc(len, h),
      loc(0, h),
      lit(render, 0.64),
      mat.iron,
      0,
      0,
      1,
      1,
      render,
    )
  shelf(len * 0.5, base, 0.026, len + 0.05, 0.13, 0.16, stone)
  for (let j = 0; j < levels; j++) {
    const y = base + j * rise
    const arcade = gallery && j < 2
    const reach = arcade ? 1.05 : 0.18
    shelf(len / 2, y + rise - 0.025, reach * 0.46, len + 0.13, 0.18, reach + 0.23, stone)
    shelf(len / 2, y + rise - 0.185, reach * 0.54, len + 0.06, 0.12, reach + 0.08, eave)
    if (len < 1.9) continue
    for (let i = 0; i < count; i++) {
      const mid = (i + 0.5) * span
      const principal = portico && Math.abs(i - 9) <= 1
      const width = Math.min(span * 0.86, hall ? 2.32 : 2.58)
      const bottom = y + (principal && !j ? 0.03 : 0.37)
      const top = y + rise - (hall ? 0.72 : 0.39)
      if (
        j === 0 &&
        (principal ||
          (gallery && i === 3) ||
          (plot === 'villa' && front && len > 11 && i === Math.floor(count / 2)))
      ) {
        entrance(mid, principal ? 2.08 : 1.74, Math.min(top, 3.78))
      } else {
        const u = red ? 0.505 : 0.005
        const frame = red ? width * 0.41 : width * 0.304
        const tint = lit(
          hall ? '#ffe1ac' : '#efeee8',
          (arcade ? 0.52 : 0.93) + 0.086 * Math.sin(i * 7.23 + 5.4 * j + a.x),
        )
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
        if (hall || front) {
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
        const spring = y + rise * 0.55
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
            '#ebc6a2',
            mat.timber,
            0.01,
            0.01,
            0.21,
            0.42,
          )
          b.quad(lo, curve(k, 0.67), curve(k + 1, 0.67), hi, '#6f4432')
          b.beam(lo, hi, 0.113, '#bc805c')
        }
        if (j) {
          shelf(mid, y + 0.99, 1, span, 0.11, 0.13, '#42372c')
          for (let k = 1; k < 16; k++)
            shelf((i + k / 16) * span, y + 0.49, 1, 0.044, 0.99, 0.044, '#292924')
        }
      }
    }
    if (arcade || portico) {
      for (let k = 0; k <= count; k++) {
        const x = k * span
        const strong = arcade || [0, 3, 8, 11, 16, 19].includes(k)
        const w = strong ? 0.56 : 0.31
        const d = arcade ? 0.9 : strong ? 0.24 : 0.1
        const height = arcade ? rise * 0.58 : rise
        if (arcade) {
          shelf(x, y + height * 0.5, d - 0.055, w, height, 0.34, '#884434')
          tile(x - w / 2, w, y, y + rise, 1.107, true)
        } else shelf(x, y + height * 0.5, d * 0.5, w, height, d + 0.16, stone)
        for (const edge of [0.15, height - 0.15]) shelf(x, y + edge, d, w + 0.17, 0.22, 0.49, stone)
      }
    }
  }
  shelf(len / 2, h - 0.15, 0.14, len + 0.54, 0.36, 0.62, eave)
  shelf(len / 2, h + 0.04, 0.17, len + 0.74, 0.12, 0.81, stone)
  if (portico) {
    const centre = len * 0.5
    const width = span * 3
    shelf(centre, h + 0.59, 0.1, width + 1, 1.18, 0.78, stone)
    shelf(centre, h + 1.16, 0.14, width + 1.24, 0.21, 0.96, eave)
    // Three paired doors below a projecting entablature with stone steps.
    for (let step = 0; step < 3; step++)
      shelf(
        centre,
        0.15 + 0.105 * step,
        0.45 - step * 0.12,
        width + 0.39 - step * 0.14,
        0.135,
        1.15 - step * 0.23,
        '#beb299',
      )
    const y = base + rise
    shelf(centre, y - 0.47, 0.385, width + 0.9, 1.12, 0.78, eave)
    shelf(centre, y + 0.15, 0.495, width + 1.03, 0.17, 1.1, stone)
    shelf(centre, y - 1.02, 0.414, width + 0.93, 0.085, 0.95, stone)
    const l = (len + winding * 6.64) / 2,
      r = len - l
    b.quad(
      loc(l, y - 0.94, 0.8),
      loc(r, y - 0.94, 0.8),
      loc(r, y + 0.013, 0.8),
      loc(l, y + 0.013, 0.8),
      '#ffffff',
      plaque,
    )
    for (const side of [-1, 1]) {
      const x = centre + (side * width) / 2
      shelf(x, 2.58, 0.495, 0.054, 0.28, 0.37, '#513a1b')
      shelf(x, 2.42, 0.74, 0.228, 0.49, 0.228, '#f6d79c')
      for (const height of [2.16, 2.68]) shelf(x, height, 0.74, 0.315, 0.087, 0.315, '#634c30')
      for (const sign of [-1, 1]) shelf(x + 0.112 * sign, 2.42, 0.852, 0.028, 0.52, 0.028, '#463522')
    }
  }
  if (gallery) {
    const left = len * 0.5 - span * 0.55,
      right = len - left
    const tip = loc(len / 2, h + 2.6, 0.42)
    b.quad(loc(left, h, 0.42), loc(right, h, 0.42), tip, tip, '#ecd6b4')
    for (const x of [left, right]) b.beam(loc(x, h, 0.42), tip, 0.23, '#725849')
  }
}
