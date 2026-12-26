import type * as THREE from 'three'
import type { Circuit } from '../game/circuit.ts'
import { type Batch, batch, lit, paintTexture, solid, type XYZ } from './graphics.ts'
import type { Surfaces } from './surfaces.ts'

// Original, stylised trackside structures. All venues use a common straight
// at the origin, including the world-space rotation of reverse layouts.
// The tiny details below are batched by material, not individual meshes.
const pearl = '#eef6fa'
const steel = '#697d92'
const blue = '#284d6b'
const graphite = '#233047'

function lettering(
  b: Batch,
  title: string,
  [x, y, z]: XYZ,
  width: number,
  height: number,
  colors: string[],
) {
  const texture = paintTexture(1024, 128, (ctx) => {
    ctx.fillStyle = '#0b1424'
    ctx.fillRect(0, 0, 1024, 128)
    for (const [i, color] of colors.entries()) {
      ctx.fillStyle = color
      for (const side of [-1, 1]) {
        ctx.save()
        ctx.transform(side, 0, -0.22 * side, 1, side < 0 ? 1024 : 0, 0)
        ctx.fillRect(36 + i * 34, 0, 27, 128)
        ctx.restore()
      }
    }
    ctx.fillStyle = '#ffffff'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = 'italic 900 100px Barlow, sans-serif'
    ctx.fillText(title, 512, 63, 712)
  })
  b.quad(
    [x - width / 2, y, z],
    [x + width / 2, y, z],
    [x + width / 2, y + height, z],
    [x - width / 2, y + height, z],
    pearl,
    solid(texture),
  )
}

// Glazed elliptical gallery with a cantilevered canopy and radial steel ribs.
function gallery(
  b: Batch,
  x: number,
  z: number,
  rx: number,
  rz: number,
  sill: number,
  height: number,
  trim: string,
) {
  const segments = rx > 20 ? 64 : 32
  const edge = (i: number, y: number, radius = 1): XYZ => {
    const a = (i * Math.PI * 2) / segments
    return [x + rx * radius * Math.cos(a), y, z + rz * radius * Math.sin(a)]
  }
  const roof = sill + height
  for (let i = 0; i < segments; i++) {
    const tint = lit(blue, 0.64 + 0.66 * Math.abs(Math.sin(i * 0.16)))
    b.quad(
      edge(i, sill),
      edge(i + 1, sill),
      edge(i + 1, roof),
      edge(i, roof),
      tint,
      undefined,
      0,
      0,
      1,
      1,
      '#90bad4',
    )
    b.beam(edge(i, sill, 1.005), edge(i, roof, 1.005), 0.135, graphite)
    b.quad(
      edge(i, sill - 0.54, 1.04),
      edge(i + 1, sill - 0.54, 1.04),
      edge(i + 1, sill, 1.04),
      edge(i, sill, 1.04),
      trim,
    )
    b.quad(
      edge(i, sill - 0.54, 1.04),
      edge(i + 1, sill - 0.54, 1.04),
      [x, sill - 1, z],
      [x, sill - 1, z],
      steel,
    )
    b.quad(
      edge(i, roof, 1.09),
      edge(i + 1, roof, 1.09),
      edge(i + 1, roof + 1.08, 1.12),
      edge(i, roof + 1.08, 1.12),
      pearl,
    )
    b.quad(edge(i, roof, 1.09), edge(i + 1, roof, 1.09), [x, roof, z], [x, roof, z], graphite)
    b.quad(
      edge(i, roof + 1.08, 1.12),
      edge(i + 1, roof + 1.08, 1.12),
      [x, roof + 1.35, z],
      [x, roof + 1.35, z],
      pearl,
    )
    if (!(i % 2)) b.beam(edge(i, sill - 0.45), edge(i, sill - 1.12, 0.25), 0.13, pearl)
  }
}

function shanghai(b: Batch) {
  for (const z of [-20, -110]) {
    const y = z === -20 ? 18.5 : 15.8
    for (const s of [-1, 1]) {
      const x = s * (z === -20 ? 34 : 25)
      b.box([x, y / 2, z], 5.2, y, 7.7, steel)
      for (const dz of [-2, 2]) {
        b.beam([x, y * 0.5, z + dz], [s * 15.8, y - 0.65, z + dz], 1.25, pearl)
        b.beam([x, y * 0.5, z + dz], [s * 33.7, y - 0.65, z + dz], 0.84, pearl)
      }
    }
    gallery(b, 0, z, 37, 9.4, y, 4.55, '#bd1f30')
  }
  // Separate layers of the sweeping grandstand roof.
  for (let i = 0; i < 15; i++) {
    const edge = (n: number, x: number): XYZ => [
      x,
      16.2 + 3.48 * Math.sin((n * Math.PI) / 15) + (x + 11) * 0.12,
      58 - 8 * n,
    ]
    b.quad(edge(i, -34), edge(i + 1, -34), edge(i + 1, -10), edge(i, -10), pearl)
    b.beam(edge(i, -10), edge(i + 1, -10), 0.54, '#dce9ec')
    b.beam(edge(i, -33), edge(i, -10), 0.24, steel)
    if (i % 2 === 0) b.beam([-29, 11, 58 - 8 * i], edge(i, -14), 0.42, graphite)
  }
  lettering(b, 'SHANGHAI', [0, 18.08, -10.4], 23, 2.62, ['#d41c32', '#fdc724', '#d41c32'])
}

function silverstone(b: Batch) {
  // Vary both the height and the overhang of the roof folds.
  const outline: XYZ[] = [
    [11.7, 22.3, 47],
    [14.5, 15.5, 32],
    [16, 13.6, 18],
    [14.3, 16.2, 6],
    [14.4, 12.4, -16],
    [16.4, 11.4, -29],
  ]
  const end: XYZ[] = [
    [14.5, 11.8, -49],
    [11.3, 19, -61],
    [13.1, 15.8, -78],
    [10.6, 21.6, -102],
    [15, 12.1, -132],
  ]
  b.box([24, 4.8, -98], 15, 9.62, 69, '#b0c1cf')
  for (let i = 0; i < 11; i++)
    b.box([16.31, 5.88, -66 - i * 6.3], 0.66, 6.15, 5.88, i % 2 ? blue : graphite)
  for (const path of [outline, end]) {
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1],
        d = path[i]
      const back = (p: XYZ): XYZ => [34, 12.76, p[2]]
      const base = (p: XYZ): XYZ => [17.1, 10.15, p[2]]
      b.quad(a, d, back(d), back(a), i % 2 ? pearl : '#bac6d1')
      b.quad(base(a), base(d), d, a, i % 2 ? '#49667d' : '#3a536d', undefined, 0, 0, 1, 1, '#9fbbcd')
      b.beam(a, d, 0.69, pearl)
      b.beam(base(a), base(d), 0.38, '#ee293c')
      for (let j = 0; j < 8; j++) {
        const u = j / 8
        const tip: XYZ = [a[0] + (d[0] - a[0]) * u, a[1] + (d[1] - a[1]) * u, a[2] + (d[2] - a[2]) * u]
        b.beam(base(tip), tip, 0.12, graphite)
      }
      b.beam(base(a), a, 0.35, pearl)
      b.beam(back(a), a, 0.24, pearl)
    }
  }
  b.box([24, 6, -132.5], 18, 12, 2, blue)
  lettering(b, 'SILVERSTONE', [24, 8.7, -131.43], 18, 2.5, ['#154ebe', '#ffffff', '#df2635'])
}

function monza(b: Batch) {
  // Terraced towers just off the racing surface, wrapped in the tricolore.
  for (const side of [-1, 1]) {
    const z = side === 1 ? -83 : -123
    b.box([side * 24, 7.6, z], 8.4, 15.2, 9.2, pearl)
    for (const [i, color] of ['#179853', pearl, '#df2942'].entries()) {
      gallery(b, side * 24, z, 9.2 + i * 0.38, 7.88 + i * 0.26, 6.9 + i * 3.51, 2.48, color)
    }
    b.box([side * 24, 22.6, z], 0.29, 13, 0.29, steel)
    for (let j = 0; j < 3; j++)
      b.box([side * 24 + 1.1 + j * 2, 27.4, z], 2, 3.7, 0.11, ['#0d995f', pearl, '#dd1226'][j])
  }
  lettering(b, 'MONZA', [24, 10.2, -74.18], 14, 2, ['#129054', pearl, '#c91732'])
  for (let i = 0; i < 9; i++)
    b.box(
      [-13.73, 14.97, 54 - i * 13.5],
      0.24,
      0.9,
      13.45,
      ['#099c66', pearl, '#e42738'][Math.floor(i / 3)],
    )
}

function spielberg(b: Batch) {
  // A faceted metal silhouette inside a freestanding, open steel arch.
  const origin: XYZ = [-29, 0, -91]
  const point = (x: number, y: number, z = 0): XYZ => [origin[0] + x, y, origin[2] + z]
  const arc = (i: number, z: number) =>
    point(12.1 * Math.cos((i * Math.PI) / 38), 21.6 * Math.sin((i * Math.PI) / 38), z)
  for (let i = 0; i < 38; i++) {
    for (const s of [-1, 1]) b.beam(arc(i, s), arc(i + 1, s), 0.92, '#a8acb6')
    b.beam(arc(i, -1), arc(i, 1), 0.61, '#e0dacc')
  }
  const steelPalette = [
    '#a8a29b',
    '#887970',
    '#634e45',
    '#493931',
    '#4c4245',
    '#827568',
    '#cabaaa',
    '#afa094',
  ]
  const sections = [
    [-8.4, 10.6, 1.2, 1.2],
    [-6.8, 10.8, 2.7, 2.1],
    [-3.8, 10.6, 2.4, 2.2],
    [-1.1, 10.1, 2.6, 2.12],
    [1.6, 10.1, 3.4, 2.74],
    [3.65, 9.64, 3.12, 2.68],
    [5.2, 8.64, 2, 1.9],
    [6.2, 8.32, 2.06, 1.92],
    [7.3, 7.42, 1.49, 1.35],
    [8.95, 6.88, 0.72, 0.97],
  ]
  const ring = (i: number, n: number) => {
    const [x, y, h, d] = sections[i]
    return point(x, y + h * Math.cos((n * Math.PI) / 4), d * Math.sin((n * Math.PI) / 4))
  }
  for (let i = 1; i < sections.length; i++) {
    for (let n = 0; n < 8; n++) {
      b.quad(
        ring(i - 1, n),
        ring(i, n),
        ring(i, n + 1),
        ring(i - 1, n + 1),
        lit(steelPalette[n], i % 2 ? 0.86 : 1),
      )
      b.beam(ring(i - 1, n), ring(i, n), 0.1, '#ebdad0')
    }
  }
  for (const side of [-1, 1]) {
    const s = side * 1.4
    b.beam(point(-6.61, 10.37, s), point(-5.3 + s * 0.48, 6.5, s), 1.75, '#645849')
    b.beam(point(-5.3 + s * 0.48, 6.5, s), point(-7.6 + s * 0.63, 3.2, s), 1.14, '#76645b')
    b.beam(point(-7.6 + s * 0.63, 3.2, s), point(-7.7 + s * 0.55, 0, s), 0.91, steel)
    b.beam(point(2.86, 9.7, s), point(1.94 + s * 0.84, 5.59, s), 1.66, '#887461')
    b.beam(point(1.94 + s * 0.84, 5.59, s), point(4.93 + s, 0, s), 1.08, '#625655')
    b.beam(point(6.55, 9.2, s), point(8.86, 10.14, s * 2.1), 0.79, pearl)
    b.beam(point(8.86, 10.14, s * 2.1), point(10.08, 12.05, s * 2.16), 0.46, pearl)
  }
  b.beam(point(-7.99, 11.85), point(-9.2, 14.14), 0.34, steel)
  b.beam(point(-9.2, 14.14), point(-7.18, 15.61), 0.24, steel)
  b.box(point(0, 1, 4), 25, 2.5, 4, blue)
  lettering(b, 'SPIELBERG', point(0, 0.24, 6.02), 16, 1.8, ['#e72c3a', pearl, '#e72c3a'])
}

function nordschleife(b: Batch) {
  // The T13 bridge and striped forest-side boards frame the very long loop.
  for (const side of [-1, 1]) {
    b.box([side * 15, 4.3, -91], 2.6, 8.6, 6.4, '#697465')
    b.box([side * 15, 5.1, -91], 2.68, 2.3, 6.48, '#e8e8df')
    b.beam([side * 15, 4, -91], [side * 7, 7.61, -91], 0.85, steel)
    for (let i = 0; i < 8; i++) {
      b.box([side * 14, 1.26, -105 - i * 5], 0.48, 2.52, 5, i % 2 ? '#e2e2dc' : '#2a5145')
    }
  }
  b.box([0, 8.2, -91], 34.5, 2.4, 6.5, graphite)
  b.box([0, 9.52, -91], 35, 0.23, 7.08, '#ea4335')
  lettering(b, 'NORDSCHLEIFE', [0, 7.06, -87.72], 22.8, 2.33, ['#16171c', '#e01a1d', '#f8c821'])
  for (let i = -8; i <= 8; i++) {
    b.beam([i * 2, 9.5, -87.6], [i * 2, 10.74, -87.6], 0.09, steel)
  }
  b.beam([-16, 10.7, -87.6], [16, 10.7, -87.6], 0.07, steel)
  b.box([18, 9, -72], 5.7, 18, 4, graphite)
  lettering(b, 'T13', [18, 14, -69.91], 5.4, 3.4, ['#f23134', pearl])
  for (let i = 0; i < 4; i++)
    b.box([18, 10 - i * 0.86, -69.88], 4.25, 0.27, 0.4, i % 2 ? '#ea3929' : pearl)
}

export function addLandmarks(parent: THREE.Group, circuit: Circuit, materials: Surfaces) {
  if (!circuit.country) return
  const b = batch(materials.base)
  switch (circuit.country) {
    case '中国':
      shanghai(b)
      break
    case '英国':
      silverstone(b)
      break
    case '意大利':
      monza(b)
      break
    case '奥地利':
      spielberg(b)
      break
    case '德国':
      nordschleife(b)
      break
  }
  b.addTo(parent)
}
