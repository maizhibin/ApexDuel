import * as THREE from 'three'
import type { Point } from '../game/circuit.ts'
import { buildingFootprints } from '../game/city-data.ts'
import { cityPoints } from '../game/city-streets.ts'
import { hangzhouInWater, hangzhouNearest, lakeEntrances } from '../game/hangzhou.ts'
import { hallPlaque, heritagePlot, heritageWall } from './beishan-houses.ts'
import { civicFront, civicSigns, culturalPlot } from './city-culture.ts'
import { sectors } from './city-sectors.ts'
import { type Batch, lit, paintTexture, seeded, solid, type XYZ } from './graphics.ts'
import type { Surfaces } from './surfaces.ts'
import { atlas } from './west-lake-architecture.ts'
import { westLakeReserved } from './west-lake-landmarks.ts'
import type { Loop } from './west-lake-loop.ts'

const stores = [
  ['茶  事', 'LONGJING TEA', '#164c48'],
  ['山外小馆', 'LAKESIDE KITCHEN', '#a4402f'],
  ['西  泠', 'COFFEE  •  BAKES', '#554033'],
  ['茗香书舍', 'BOOKS  &  TEA', '#1e3446'],
  ['湖畔花房', 'FLORIST', '#605766'],
  ['小  满', 'WEST LAKE INN', '#835c32'],
]
// Typeset the small signs separately from the glazed shop interiors.
function shopSigns() {
  return solid(
    paintTexture(640, 96 * stores.length, (ctx) => {
      ctx.textAlign = 'center'
      for (const [j, [label, sub, color]] of stores.entries()) {
        const y = j * 96
        ctx.fillStyle = color
        ctx.fillRect(0, y, 640, 96)
        ctx.fillStyle = '#f9edcd'
        ctx.fillRect(4, y + 6, 632, 2)
        ctx.font = 'bold 46px "Songti SC",serif'
        ctx.fillText(label, 320, y + 54)
        ctx.font = '600 16px sans-serif'
        ctx.fillText(sub, 320, y + 80)
      }
    }),
  )
}

// White garden walls and covered galleries on the small islands at Guo Villa.
// Each range keeps its surveyed footprint; the ridge follows its long side.
function villaRange(b: Batch, loop: Loop, coords: Point[], x: number, z: number, height: number) {
  const span = (a: Point, q: Point) => Math.hypot(a.x - q.x, a.z - q.z)
  const edges = coords.map((a, i) => [a, coords[(i + 1) % coords.length]] as const)
  const [p, q] = edges.reduce((best, edge) =>
    span(best[0], best[1]) > span(edge[0], edge[1]) ? best : edge,
  )
  const w = span(p, q)
  if (w < 0.1) return
  const ax = (q.x - p.x) / w,
    az = (q.z - p.z) / w
  const eave = Math.min(6.52, height * 0.76)
  const peak = eave + 1.68
  const along = (p: Point) => (p.x - x) * ax + (p.z - z) * az
  const ridge = (p: Point): XYZ => [x + ax * along(p) * 0.64, peak, z + az * along(p) * 0.64]
  const lip = (p: Point): XYZ => [x + 1.16 * (p.x - x), eave, z + 1.16 * (p.z - z)]
  const floors = eave > 4.52 ? 2 : 1
  for (const [a, c] of edges) {
    const r = along(c) - along(a)
    const bays = Math.max(1, Math.round(span(a, c) / 2.85))
    const pos = (t: number, y: number, k = 1): XYZ => [
      x + k * (a.x - x + (c.x - a.x) * t),
      y,
      z + k * (a.z - z + (c.z - a.z) * t),
    ]
    const line = (fn: (v: Point) => XYZ, t: number) =>
      fn({ x: a.x + (c.x - a.x) * t, z: a.z + (c.z - a.z) * t })
    for (let i = 0; i < bays; i++) {
      const u = i / bays,
        v = (i + 1) / bays
      for (let j = 0; j < floors; j++) {
        const low = (j * eave) / floors - 0.09,
          high = ((j + 1) * eave) / floors
        const open = j === 0 && Math.abs(r) > w * 0.64
        b.quad(
          pos(u, low),
          pos(v, low),
          pos(v, high),
          pos(u, high),
          open ? '#836d59' : '#8b897f',
          loop.facades,
          open ? 0.508 : 0.008,
          open ? 0.008 : 0.508,
          open ? 0.992 : 0.492,
          open ? 0.492 : 0.992,
          '#e8e1d1',
        )
        if (open) {
          b.beam(pos(u, low, 1.1), pos(u, high, 1.1), 0.18, '#452d21')
          b.beam(pos(u, high, 1.1), pos(v, high, 1.1), 0.26, '#413024')
        }
      }
      b.quad(
        line(lip, u),
        line(lip, v),
        line(ridge, v),
        line(ridge, u),
        '#a8a9b1',
        loop.masonry,
        ...atlas.bl,
        '#dddfe5',
      )
    }
    b.beam(pos(0, 0.14, 1.008), pos(1, 0.14, 1.008), 0.46, '#6c6d64')
    b.beam(lip(a), lip(c), 0.18, '#3f4039')
    b.quad(pos(0, eave - 0.34), pos(1, eave - 0.34), lip(c), lip(a), '#49372b')
    if (Math.abs(r) < w * 0.35) b.beam(lip(a), ridge(a), 0.17, '#43454a')
  }
  b.beam(
    [x - ax * w * 0.34, peak, z - az * w * 0.34],
    [x + ax * w * 0.34, peak, z + az * w * 0.34],
    0.22,
    '#313438',
  )
}

// Tall glass curtain walls were swallowing the shopfronts along Yan'an.
// Keep the footprint, with an inset arcade and a shorter, divided podium.
// All the relief shares the nearby shop sector and its existing materials.
const arcades = [
  ['#ada192', '#4d514d', '#f3eada'],
  ['#855338', '#373633', '#ddc69e'],
  ['#505358', '#272830', '#b9b5a9'],
  ['#b4aa9d', '#605d55', '#eeece6'],
]
function podium(
  b: Batch,
  place: (t: number, y: number, d: number) => XYZ,
  angle: number,
  length: number,
  type: number,
  loop: Loop,
) {
  const [wall, frame, lip] = arcades[type]
  const high = [9.3, 11.04, 8.25, 10.16][type]
  const bays = Math.max(2, Math.round(length / (type % 2 ? 8.3 : 11.2)))
  const span = length / bays
  const panel = (x: number, y: number, d: number, w: number, h: number, t: number, tint: string) =>
    b.box(place(x, y, d), w, h, t, tint, angle)
  panel(0.5, 3.48, 0.28, length, 0.8, 0.72, frame)
  panel(0.5, 3.1, 0.68, length, 0.08, 0.12, lip)
  panel(0.5, high, 0.34, length, 0.72, 0.81, wall)
  panel(0.5, high - 0.35, 0.41, length, 0.13, 1.04, frame)
  panel(0.5, high + 0.44, 0.4, length, 0.16, 1.2, lip)
  for (let j = 0; j < bays; j++) {
    const x = (j + 0.5) / bays
    const center = (4 + high) / 2
    if (j > 0) panel(j / bays, center - 1.9, 0.36, type % 2 ? 0.57 : 0.94, high, 0.85, wall)
    if ((j + type) % 3 === 0) {
      // Bookshop windows and bronze sunshades above the ground-floor displays.
      b.quad(
        place(j / bays, 4, 0.11),
        place((j + 1) / bays, 4, 0.11),
        place((j + 1) / bays, high - 0.4, 0.11),
        place(j / bays, high - 0.4, 0.11),
        '#e7d9c5',
        loop.shops,
        0,
        0.504,
        1,
        0.745,
      )
      for (const dx of [-0.36, 0.36]) panel(x + dx / bays, center, 0.26, 0.18, high - 4, 0.31, frame)
    } else if ((type + j) % 2 === 1) {
      panel(x, center, 0.17, span, high - 3.95, 0.35, wall)
      for (let k = 1; k < 12; k++) panel((j + k / 12) / bays, center, 0.51, 0.13, high - 4.1, 0.38, lip)
    } else {
      panel(x, center, 0.22, span, 0.36, 0.54, frame)
    }
  }
}
const palette = ['#f2e6d7', '#e1e2de', '#feecd4', '#ddd8cc', '#e3ebb9', '#d6e1e6', '#eee5db']
export function cityBlocks(root: THREE.Group, mat: Surfaces, loop: Loop) {
  const { avenue, walls } = loop
  const blocks = new THREE.Group()
  blocks.name = 'city-blocks'
  root.add(blocks)
  const mass = sectors(blocks, mat.base, 402, 1080)
  const retail = sectors(root, mat.base, 300, 222)
  const historic = sectors(root, avenue.iron, 150, loop.compact ? 247 : 375)
  const plaque = hallPlaque()
  const signs = shopSigns()
  const letters = civicSigns()
  const rand = seeded(835)
  for (const [height, kind, packed] of buildingFootprints) {
    const coords = cityPoints(packed)
    const x = coords.reduce((n, p) => n + p.x, 0) / coords.length,
      z = coords.reduce((n, p) => n + p.z, 0) / coords.length
    if (westLakeReserved(x, z) || hangzhouInWater(x, z)) continue
    const plot = kind === 0 ? heritagePlot(x, z) : undefined
    const civic = culturalPlot(x, z)
    const { s, distance } = hangzhouNearest(x, z)
    const arcade = !civic && kind === 2 && s > 2160 && s < 3020 && distance < 75
    const variant = Math.abs(Math.round(x * 0.11 + z * 0.89)) % 4
    const h = civic
      ? civic.height
      : plot === 'arcade'
        ? 8.45
        : plot === 'hall'
          ? 8.05
          : plot === 'hotel'
            ? 12.66
            : arcade
              ? Math.min(height, [20, 29, 25, 15][variant])
              : height
    const pitched = kind === 0 && plot !== 'hall' && plot !== 'hotel'
    const b = (plot ? historic : mass).at(x, z)
    const office = !civic && kind === 2
    const stone = palette[Math.floor(rand() * palette.length)]
    const shade = arcade
      ? ['#fff5e8', '#ead5bc', '#e4e9ed', '#eee6e1'][variant]
      : office
        ? '#f9ffff'
        : stone
    const centre = s > 1326 && s < 3175
    const style = office
      ? h > 35 || rand() < 0.32
        ? 3
        : 2
      : kind === 1
        ? centre
          ? 2
          : 1
        : rand() < 0.22
          ? 1
          : 0
    const texture = walls[civic ? 0 : arcade && variant === 3 ? 0 : style]
    const floors = Math.max(1, Math.round(h / 3.36))
    const { guo } = lakeEntrances
    if (kind === 0 && coords.length === 4 && Math.hypot(x - guo.x, z - guo.z) < 55) {
      villaRange(b, loop, coords, x, z, h)
      continue
    }
    // Winding can change after clipping the building to a sidewalk.
    const winding = Math.sign(THREE.ShapeUtils.area(coords.map((p) => new THREE.Vector2(p.x, p.z))))
    let a = coords[coords.length - 1]
    const pt = (p: Point, y: number): XYZ => [p.x, y, p.z]
    for (const q of coords) {
      const length = Math.hypot(q.x - a.x, q.z - a.z)
      if (length > 0.15) {
        const nx = (winding * (q.z - a.z)) / length,
          nz = (winding * (a.x - q.x)) / length
        const brightness = 0.71 + 0.39 * Math.max(0, -nx * 0.86 + nz * 0.51)
        const color = lit(shade, brightness)
        const bays = Math.max(1, Math.round(length / (office ? 2.3 : 3.8)))
        if (plot) heritageWall(b, avenue, plaque, plot, a, q, h, winding)
        else
          b.quad(
            pt(a, -0.12),
            pt(q, -0.12),
            pt(q, h),
            pt(a, h),
            lit(color, 0.68),
            texture,
            0,
            0,
            bays / 4,
            floors / 3,
            color,
          )
        // Mapped blocks keep their actual perimeter. Only build the relief of
        // the nearby street frontage; upper bays are already in the texture.
        if (civic) civicFront(b, loop, civic, letters, a, q, winding)
        else if (!plot && length > 4.2 && distance < 85) {
          const shop = retail.at(x, z)
          const angle = Math.atan2(q.z - a.z, q.x - a.x)
          const place = (t: number, y: number, depth: number): XYZ => [
            a.x + (q.x - a.x) * t + nx * depth,
            y,
            a.z + (q.z - a.z) * t + nz * depth,
          ]
          const course = (y: number, r: number, d: number, tint: string) => {
            shop.box(place(0.5, y, d * 0.42), length + 0.03, r, d, tint, angle)
          }
          course(0.19, 0.39, 0.18, '#8b8271')
          course(h - 0.073, 0.16, 0.3, office ? '#616265' : '#a7957e')
          if (h > 6) course(3.88, 0.18, 0.41, office ? '#acb0b2' : '#c5b89e')
          const frontage =
            arcade && length > 15 && hangzhouNearest((a.x + q.x) * 0.5, (a.z + q.z) * 0.5).distance < 39
          if (frontage) podium(shop, place, angle, length, variant, loop)
          const street = kind !== 0 || (s > 3210 && s < 4550 && distance < 36)
          if (street && length > 7 && h > 3.5) {
            const count = Math.min(12, Math.max(1, Math.round(length / (office ? 13.3 : 10.8))))
            const u = winding > 0 ? 1 : 0
            for (let i = 0; i < count; i++) {
              const j = Math.floor(rand() * stores.length)
              const left = i / count,
                right = (i + 1) / count
              const row = office ? (frontage && (i + variant) % 3 === 1 ? 1 : 3) : [0, 0, 2, 1, 2, 1][j]
              const panel = (
                low: number,
                top: number,
                depth: number,
                texture: THREE.Material,
                row: number,
                rows: number,
              ) => {
                shop.quad(
                  place(left, low, depth),
                  place(right, low, depth),
                  place(right, top, depth),
                  place(left, top, depth),
                  '#fbf3eb',
                  texture,
                  u,
                  1 - (row + 1) / rows + 0.002,
                  1 - u,
                  1 - row / rows - 0.002,
                )
              }
              panel(0.08, 3.08, 0.051, loop.shops, row, 4)
              if (!office) panel(3.06, 3.84, 0.19, signs, j, stores.length)
              shop.box(place(left, 1.94, 0.18), 0.3, 3.88, 0.44, office ? '#aeb0b0' : '#cdc2ac', angle)
              const reach = office ? (frontage ? 1.15 + variant * 0.2 : 1.46) : 0.86 + rand() * 0.48
              shop.quad(
                place(left, 2.91, reach),
                place(right, 2.91, reach),
                place(right, 3.25, 0.07),
                place(left, 3.25, 0.07),
                office ? '#738187' : stores[j][2],
              )
              shop.quad(
                place(left, 2.76, reach),
                place(right, 2.76, reach),
                place(right, 2.91, reach),
                place(left, 2.91, reach),
                office ? '#464f57' : stores[j][2],
              )
            }
          }
        }
        if (pitched) {
          const lip = (p: Point): XYZ => [p.x + nx * 0.63, h + 0.04, p.z + nz * 0.63]
          const ridge = (p: Point): XYZ => [p.x * 0.85 + x * 0.15, h + 1.24, p.z * 0.85 + z * 0.15]
          if (plot) {
            const count = Math.ceil(length / 5)
            const line = (j: number) => ({
              x: a.x + ((q.x - a.x) * j) / count,
              z: a.z + ((q.z - a.z) * j) / count,
            })
            for (let j = 0; j < count; j++)
              b.quad(
                lip(line(j)),
                lip(line(j + 1)),
                ridge(line(j + 1)),
                ridge(line(j)),
                lit('#dadae1', brightness),
                avenue.estate,
                0.009,
                0.008,
                0.492,
                0.493,
              )
          } else
            b.quad(
              lip(a),
              lip(q),
              ridge(q),
              ridge(a),
              lit('#4f595c', brightness),
              loop.masonry,
              0.008,
              0.008,
              0.492,
              0.492,
            )
          b.quad(pt(a, h - 0.29), pt(q, h - 0.29), lip(q), lip(a), '#43362c')
        }
      }
      a = q
    }
    const contour = coords.map((p) => new THREE.Vector2(p.x, p.z))
    const roof = (i: number): XYZ =>
      !pitched
        ? pt(coords[i], h)
        : [x * 0.15 + coords[i].x * 0.85, h + 1.23, z * 0.15 + coords[i].z * 0.85]
    for (const [a, b1, c] of THREE.ShapeUtils.triangulateShape(contour, [])) {
      b.quad(roof(a), roof(b1), roof(c), roof(c), !pitched ? '#b1b3b0' : '#565e5d')
    }
  }
  return [mass.finish(), retail.finish(), historic.finish()]
}
