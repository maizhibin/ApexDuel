import * as THREE from 'three'
import type { Point } from '../game/circuit.ts'
import { buildingFootprints } from '../game/city-data.ts'
import { cityPoints } from '../game/city-streets.ts'
import { hangzhouInWater } from '../game/hangzhou.ts'
import type { Avenue } from './beishan.ts'
import { hallPlaque, heritagePlot, heritageWall } from './beishan-houses.ts'
import { sectors } from './city-sectors.ts'
import { lit, paintTexture, seeded, solid, tile, type XYZ } from './graphics.ts'
import type { Surfaces } from './surfaces.ts'
import { westLakeReserved } from './west-lake-landmarks.ts'

function facade(kind: number) {
  const office = kind === 2
  const shop = kind === 1
  const rand = seeded(966 + kind)
  const face = solid(
    tile(
      paintTexture(768, 512, (ctx) => {
        ctx.fillStyle = office ? '#7a8e95' : shop ? '#c2b19f' : '#e7e4db'
        ctx.fillRect(0, 0, 768, 512)
        for (let y = 0; y < 512; y += 128) {
          ctx.fillStyle = '#29292a42'
          ctx.fillRect(0, y, 768, office ? 14 : 8)
          ctx.fillStyle = '#ffffff5c'
          ctx.fillRect(0, y + 124, 768, 4)
          for (let x = 0; x < 768; x += 128) {
            const gap = office ? 4 : shop ? 12 : 24
            const w = 128 - 2 * gap,
              h = office ? 97 : shop ? 87 : 69
            ctx.fillStyle = office ? '#394958' : '#4e4c4b'
            ctx.fillRect(x + gap - 4, y + 14, w + 8, h + 8)
            const glass = ctx.createLinearGradient(0, y + 18, 0, y + 17 + h)
            glass.addColorStop(0, rand() < 0.56 ? '#7eabca' : '#90b4c5')
            glass.addColorStop(0.53, office ? '#6390ad' : '#55788e')
            glass.addColorStop(1, '#354b58')
            ctx.fillStyle = glass
            ctx.fillRect(x + gap, y + 18, w, h)
            if (rand() < 0.44) {
              ctx.fillStyle = '#252f415c'
              ctx.fillRect(x + gap, y + 18, w, h * (0.24 + rand() * 0.75))
            }
            ctx.fillStyle = office ? '#253139' : '#372d28'
            for (const i of shop ? [1 / 3, 2 / 3] : [0.5])
              ctx.fillRect(x + gap + w * i - 1.8, y + 17, 3.6, h)
            ctx.fillRect(x + gap, y + 36, w, 3)
            if (!office) {
              ctx.fillStyle = '#f1ece4'
              ctx.fillRect(x + gap - 7, y + h + 22, w + 14, 5)
              ctx.fillStyle = '#2e211b59'
              ctx.fillRect(x + gap - 7, y + h + 27, w + 14, 7)
            }
          }
        }
      }),
    ),
  )
  face.name = 'city-facade'
  return face
}

const stores = [
  ['茶  事', 'LONGJING TEA', '#164c48'],
  ['山外小馆', 'LAKESIDE KITCHEN', '#a4402f'],
  ['西  泠', 'COFFEE  •  BAKES', '#554033'],
  ['茗香书舍', 'BOOKS  &  TEA', '#1e3446'],
  ['湖畔花房', 'FLORIST', '#605766'],
  ['小  满', 'WEST LAKE INN', '#835c32'],
]
function storefront() {
  return solid(
    paintTexture(768, 6 * 256, (ctx) => {
      const rand = seeded(1728)
      for (const [j, [label, sub, color]] of stores.entries()) {
        const y = 256 * j
        ctx.fillStyle = color
        ctx.fillRect(0, y, 768, 256)
        ctx.fillStyle = '#f9edcd'
        ctx.fillRect(4, y + 5, 760, 2)
        ctx.font = 'bold 43px sans-serif'
        ctx.textAlign = 'center'
        ctx.fillText(label, 384, y + 47)
        ctx.font = 'bold 15px sans-serif'
        ctx.fillText(sub, 384, y + 68)
        ctx.fillStyle = '#2f2b26'
        ctx.fillRect(0, y + 75, 768, 174)
        for (let x = 8; x < 768; x += 95) {
          const g = ctx.createLinearGradient(0, y + 86, 0, y + 245)
          g.addColorStop(0, '#879caf')
          g.addColorStop(0.46, '#3d535c')
          g.addColorStop(1, '#50372a')
          ctx.fillStyle = g
          ctx.fillRect(x, y + 85, 87, 159)
          ctx.fillStyle = '#c48b597d'
          for (let n = 0; n < 18; n++)
            ctx.fillRect(x + rand() * 72, y + 155 + rand() * 52, 8 + rand() * 6, 23)
          ctx.fillStyle = '#f7ba76'
          ctx.fillRect(x + 34, y + 105, 19, 6)
          ctx.fillStyle = '#2c2b27'
          ctx.fillRect(x, y + 125, 87, 6)
        }
      }
    }),
  )
}

const palette = ['#f2e6d7', '#e1e2de', '#feecd4', '#ddd8cc', '#e3ebb9', '#d6e1e6', '#eee5db']
export function cityBlocks(root: THREE.Group, mat: Surfaces, avenue: Avenue) {
  const blocks = new THREE.Group()
  blocks.name = 'city-blocks'
  root.add(blocks)
  const mass = sectors(blocks, mat.base, 402, 1080)
  const retail = sectors(root, mat.base, 300, 222)
  const historic = sectors(root, avenue.iron, 150, 375)
  const plaque = hallPlaque()
  const walls = [facade(0), facade(1), facade(2)]
  const shops = storefront()
  const rand = seeded(835)
  for (const [h, kind, packed] of buildingFootprints) {
    const coords = cityPoints(packed)
    const x = coords.reduce((n, p) => n + p.x, 0) / coords.length,
      z = coords.reduce((n, p) => n + p.z, 0) / coords.length
    if (westLakeReserved(x, z) || hangzhouInWater(x, z)) continue
    const plot = kind === 0 ? heritagePlot(x, z) : undefined
    const b = (plot ? historic : mass).at(x, z)
    const office = kind === 2
    const stone = palette[Math.floor(rand() * palette.length)]
    const shade = office ? '#f9ffff' : stone
    const texture = walls[kind]
    const floors = Math.max(1, Math.round(h / 3.36))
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
            bays / 6,
            floors / 4,
            color,
          )
        if (kind !== 0 && length > 8 && rand() < 0.69) {
          const shop = retail.at(x, z)
          const sub = Math.min(8, Math.ceil(length / 12.5))
          const place = (t: number, y: number, depth: number): XYZ => [
            a.x + (q.x - a.x) * t + nx * depth,
            y,
            a.z + (q.z - a.z) * t + nz * depth,
          ]
          for (let i = 0; i < sub; i++) {
            const j = Math.floor(rand() * stores.length)
            const start = i / sub,
              end = (i + 1) / sub
            // Viewed from outside, +x along a positive ring points left on the sign.
            const u = winding > 0 ? 1 : 0
            shop.quad(
              place(start, 0, 0.065),
              place(end, 0, 0.065),
              place(end, 3.88, 0.065),
              place(start, 3.88, 0.065),
              '#fcf6e5',
              shops,
              u,
              1 - (j + 1) / 6,
              1 - u,
              1 - j / 6,
            )
            shop.quad(
              place(start, 2.82, 0.85),
              place(end, 2.82, 0.85),
              place(end, 2.99, 0.05),
              place(start, 2.99, 0.05),
              stores[j][2],
            )
          }
        }
        if (!office && kind === 0) {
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
          } else b.quad(lip(a), lip(q), ridge(q), ridge(a), lit('#4f595c', brightness))
          b.quad(pt(a, h - 0.29), pt(q, h - 0.29), lip(q), lip(a), '#43362c')
        }
      }
      a = q
    }
    const contour = coords.map((p) => new THREE.Vector2(p.x, p.z))
    const roof = (i: number): XYZ =>
      kind !== 0
        ? pt(coords[i], h)
        : [x * 0.15 + coords[i].x * 0.85, h + 1.23, z * 0.15 + coords[i].z * 0.85]
    for (const [a, b1, c] of THREE.ShapeUtils.triangulateShape(contour, [])) {
      b.quad(roof(a), roof(b1), roof(c), roof(c), kind !== 0 ? '#b1b3b0' : '#565e5d')
    }
  }
  return [mass.finish(), retail.finish(), historic.finish()]
}
