import type * as THREE from 'three'
import type { Circuit, Point } from '../game/circuit.ts'
import { type Batch, batch, lit, paintTexture, seeded, solid, tile, type XYZ } from './graphics.ts'
import type { OpenSite } from './original-scenery.ts'

const orange = '#f96c23'
const white = '#f2f5ed'
const slate = '#213649'
const boxes = ['#d54923', '#227b94', '#ae342d', '#369686', '#efad32', '#305288', '#c3c8bc']

function dockCrane(b: Batch, z: number) {
  const pt = (x: number, y: number, side = 0): XYZ => [x, y, z + side]
  for (const side of [-1, 1]) {
    const d = side * 6.8
    for (const x of [-38, -19]) {
      b.box(pt(x, 1.1, d), 3.6, 2.3, 5, slate)
      b.beam(pt(x, 2, d), pt(x < -25 ? -35 : -23, 22, d), 1.7, orange)
    }
    b.beam(pt(-38, 3, d), pt(-23, 22, d), 0.79, orange)
    b.beam(pt(-19, 3, d), pt(-35, 22, d), 0.79, orange)
    b.beam(pt(-34, 20, d), pt(-32, 42, d), 1.55, orange)
    b.beam(pt(-21, 21, d), pt(-32, 40, d), 0.76, orange)
    b.box(pt(-55, 23.8, d), 78, 2.15, 1.5, orange)
    for (const x of [-91, -65, -17]) b.beam(pt(-32, 41.4, d), pt(x, 24.6, d), 0.28, slate)
    for (const x of [-60, -55]) b.beam(pt(x, 23.5, d * 0.42), pt(x, 16, d * 0.42), 0.15, slate)
  }
  b.box(pt(-32, 41), 2.6, 2.9, 16.4, white)
  b.box(pt(-28, 21.3), 21, 3, 15.5, '#bb3922')
  b.box(pt(-23, 26), 10, 4.8, 12, white)
  b.box(pt(-21, 26.4), 6.5, 2, 12.3, '#16415c')
  for (let i = 0; i < 9; i++) {
    const x = -32 - i * 7.6
    b.box(pt(x, 23.8), 0.69, 1.2, 13.6, orange)
    b.beam(pt(x, 23.8, -6), pt(x - 7.6, 23.8, 6), 0.38, white)
  }
  b.box(pt(-57.5, 15.7), 8, 0.78, 6.8, '#ffc433')
  b.box(pt(-41, 21.7), 3.4, 3.2, 4.6, white)
  b.box(pt(-41, 22), 3.6, 1.35, 4.8, slate)
}

function freighter(b: Batch, x: number, z: number) {
  const rand = seeded(Math.abs(z))
  const p = (a: number, y: number, d: number): XYZ => [x + a, y, z + d]
  for (const side of [-1, 1]) {
    const w = side * 11
    b.quad(p(w, -2, 61), p(w, -2, -55), p(w, 4, -55), p(w, 4, 61), slate)
    b.quad(p(w, -2, -55), p(0, -2, -73), p(0, 6, -74), p(w, 4, -55), lit(slate, 1 + 0.2 * side))
    b.quad(p(w, 4, -55), p(0, 6, -74), p(0, 4, -55), p(w, 4, -55), '#a66a45')
    b.box(p(w, 0, 3), 0.18, 1.3, 116, '#c93123')
  }
  b.box(p(0, 3, 3), 21.9, 2.1, 116, '#873524')
  b.box(p(0, 1, 61), 22, 6, 0.5, slate)
  for (let i = 0; i < 7; i++)
    for (let j = -2; j <= 2; j++) {
      const tiers = 1 + Math.floor(rand() * 3)
      for (let k = 0; k < tiers; k++)
        b.box(
          p(j * 3.85, 5.55 + k * 3.1, i * 13.5 - 47),
          3.69,
          3,
          13,
          boxes[Math.floor(rand() * boxes.length)],
        )
    }
  b.box(p(0, 9, 48), 14, 10, 12, white)
  b.box(p(0, 14.6, 47), 19, 2.6, 9, white)
  b.box(p(0, 15, 47), 19.1, 1, 9.2, '#285274')
  b.box(p(0, 16.4, 55), 4, 6.6, 4, orange)
  b.box(p(0, 19.5, 55), 4, 0.95, 4, slate)
  b.box(p(0, 20, 46), 0.55, 9, 0.55, white)
  b.box(p(0, 22, 46), 6, 0.38, 0.38, white)
}

function glassFacade() {
  const rand = seeded(135)
  const map = tile(
    paintTexture(256, 256, (ctx) => {
      ctx.fillStyle = '#314357'
      ctx.fillRect(0, 0, 256, 256)
      for (let j = 0; j < 16; j++)
        for (let i = 0; i < 12; i++) {
          ctx.fillStyle =
            rand() < 0.07
              ? '#ffe4ac'
              : ['#8daabe', '#5d809d', '#a4bcce', '#759eae'][Math.floor(rand() * 4)]
          ctx.fillRect((i * 256) / 12, 16 * j + 1, 20, 13)
          ctx.fillStyle = '#ffffff44'
          ctx.fillRect((i * 256) / 12, 16 * j + 2, 20, 2)
        }
    }),
  )
  return solid(map)
}

// Circular observation gallery and a narrow antenna above the waterfront.
function tower(b: Batch, x: number, z: number, glass: THREE.Material) {
  const point = (i: number, r: number, y: number): XYZ => [
    x + r * Math.cos((i * Math.PI) / 9),
    y,
    z + r * Math.sin((i * Math.PI) / 9),
  ]
  const decks: [number, number, number, number, string, THREE.Material?][] = [
    [0, 6, 58, 3, '#dedfdc'],
    [57, 4, 61, 16, '#93a1ad'],
    [61, 16, 63, 16, white],
    [63, 14, 69, 16, '#91dbf9', glass],
    [69, 16.3, 70, 16.3, '#16b7d3'],
    [70, 16, 71.5, 16, white],
    [71.5, 16, 75, 7, '#a9bccc'],
    [75, 7, 76, 0.5, white],
  ]
  for (let j = 0; j < 18; j++) {
    const shade = 0.6 + 0.5 * Math.max(0, Math.sin((j * Math.PI) / 9 + 0.8))
    for (const [y, r, h, w, color, material] of decks) {
      b.quad(
        point(j, r, y),
        point(j + 1, r, y),
        point(j + 1, w, h),
        point(j, w, h),
        lit(color, shade),
        material,
        0,
        0,
        0.36,
        0.22,
      )
    }
    if (j % 3 === 0) b.beam(point(j, 13, 0), point(j, 3, 58), 1.27, white)
  }
  for (let j = 0; j < 6; j++) b.box([x, 78 + j * 4, z], 1.4, 4, 1.4, j % 2 ? orange : white)
}

function skyline(
  parent: THREE.Group,
  base: THREE.Material,
  open: OpenSite,
  ground: Circuit['groundAt'],
) {
  const glass = glassFacade()
  const b = batch(base)
  tower(b, 68, -393, glass)
  const rand = seeded(241)
  // The interior blocks are lower than the towers at the city edge.
  for (let x = 80; x <= 1075; x += 62) {
    for (let z = -850; z <= 718; z += 68) {
      const w = 17 + rand() * 21,
        d = 22 + rand() * 19
      if (x < 135 && Math.abs(z + 393) < 57) continue
      const h = ground(x, z) + (25 + rand() ** 2 * 122) * (x > 300 && x < 684 && z < 176 ? 0.46 : 1)
      const trim = rand() < 0.7 ? '#dde5ea' : '#39495a'
      const glassColor = rand() < 0.7 ? '#c5e5ff' : '#9ad1cf'
      // A spectator stand can occupy one lot in reverse. Preserve the
      // skyline at the remaining sites in either direction.
      if (!open(x, z, Math.hypot(w, d) * 0.53)) continue
      const corners = [
        [-w, -d],
        [w, -d],
        [w, d],
        [-w, d],
      ].map(([a, c]) => [x + a / 2, z + c / 2])
      for (const [i, [x0, z0]] of corners.entries()) {
        const [x1, z1] = corners[(i + 1) % 4]
        const shade = [0.6, 0.7, 1, 0.93][i]
        b.quad(
          [x0, -0.4, z0],
          [x1, -0.4, z1],
          [x1, h, z1],
          [x0, h, z0],
          lit('#5f83a4', shade),
          glass,
          0,
          0,
          1,
          h / 42,
          lit(glassColor, shade),
        )
        b.box([x0, h / 2, z0], 0.8, h, 0.8, trim)
      }
      b.box([x, h, z], w + 0.7, 2.25, d + 0.7, trim)
      b.box([x, h + 2.5, z], w * 0.63, 4, d * 0.71, '#768895')
      if (h > 48 && h < 89) {
        b.box([x, h + 4, z], w * 0.7, 8, d * 0.74, trim)
        b.box([x, h + 9.5, z], w * 0.53, 4, d * 0.48, '#527180')
      }
      if (h > 71) {
        b.box([x, h + 11, z], 0.72, 17, 0.72, '#dde4f3')
        b.box([x, h * 0.74, z], w + 0.6, 1.25, d + 0.6, trim)
      }
    }
    b.addTo(parent)
  }
}

// A low crown keeps the view through the brake boards open.
function palm(b: Batch, x: number, z: number, h: number) {
  b.beam([x, -0.2, z], [x + 0.64, h, z], 0.39, '#876448')
  for (let i = 0; i < 10; i++) {
    const a = i * Math.PI * 0.2 + z
    const point = (r: number, y: number, d = 0): XYZ => [
      x + 0.64 + r * Math.cos(a) - d * Math.sin(a),
      h + y,
      z + r * Math.sin(a) + d * Math.cos(a),
    ]
    const green = i % 2 ? '#478550' : '#739e48'
    const droop = i % 2 ? -0.91 : 0.55
    b.quad(point(0, 0), point(1.55, 1.53, -0.48), point(1.95, 1.52), point(1.55, 1.53, 0.48), green)
    for (const side of [-1, 1]) {
      const tip = point(3.8, droop)
      b.quad(
        point(1.52, 1.54, 0.47 * side),
        point(1.9, 1.72),
        tip,
        point(2.8, 0.75 + droop * 0.47, 0.54 * side),
        lit(green, side > 0 ? 0.76 : 1.11),
      )
    }
  }
}

export function harbor(
  parent: THREE.Group,
  base: THREE.Material,
  open: OpenSite,
  quay: Point,
  ground: Circuit['groundAt'],
) {
  const b = batch(base)
  const rand = seeded(591)
  b.box([quay.x, -0.73, 0], 1.4, 1.82, 2 * Math.abs(quay.z), '#a4aab0')
  b.box([650, -0.73, quay.z], 1300 - 2 * quay.x, 1.82, 1.4, '#a4aab0')
  for (let z = -920; z < 730; z += 20) {
    b.box([quay.x, 0.4, z], 1.12, 0.84, 1.1, '#e4a12b')
    if (open(24, z, 4)) palm(b, 24, z, 7 + rand() * 4)
  }
  for (const z of [-746, -576, -216, 174, 365]) {
    dockCrane(b, z)
    freighter(b, -74, z)
    b.addTo(parent)
  }
  for (const [x, z, levels] of [
    [-87, -918, 4],
    [325, -988, 5],
    [554, -1008, 3],
  ]) {
    b.box([x, 1, z], 22, 4.8, 22, '#a8afb1')
    for (let j = 0; j < levels; j++)
      b.box([x, 6 + 5 * j, z], 10 - j, 5, 10 - j, j % 2 ? white : '#e53825')
    b.box([x, 4 + levels * 5, z], 11, 1.7, 11, slate)
    b.box([x, 6 + levels * 5, z], 6, 3, 6, '#ffcf57')
    b.box([x, 8 + levels * 5, z], 8, 1, 8, '#de402c')
  }
  for (const start of [-812, -497, -365, 235]) {
    for (let row = 0; row < 4; row++)
      for (let i = 0; i < 5; i++)
        for (let y = 0; y < 1 + ((row + i) % 3); y++) {
          const x = -36 + row * 3.4,
            z = start + i * 12
          b.box([x, 1.5 + 3.1 * y, z], 3.1, 3.04, 11.8, boxes[Math.floor(rand() * boxes.length)])
          if (row === 3)
            for (let k = -5; k <= 5; k++)
              b.box([x + 1.56, 1.5 + 3.1 * y, z + k], 0.08, 3, 0.08, '#574c4e')
        }
    b.addTo(parent)
  }
  skyline(parent, base, open, ground)
}
