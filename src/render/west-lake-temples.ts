import type { Batch } from './graphics.ts'
import {
  band,
  dark,
  eaves,
  gold,
  lantern,
  plaque,
  red,
  stone,
  tile,
  type Work,
} from './west-lake-architecture.ts'
import { gardenTree } from './west-lake-trees.ts'

const vermilion = '#ad3223'
const yellow = '#e5a12e'

function steps(b: Batch, x: number, z: number, n: number) {
  b.box([0, n * 0.09 - 0.08, 0], 2 * x, n * 0.18 + 0.16, 2 * z, '#938d81')
  for (let i = 0; i < n; i++) {
    b.box([0, (n - i) * 0.18 - 0.115, z + 0.16 + i * 0.39], 1.47 * x, 0.24, 0.45, stone)
  }
  for (const side of [-1, 1]) {
    const a = x * side * 0.74
    b.beam([a, n * 0.18 + 0.25, z], [a, 0.25, z + n * 0.39], 0.39, '#b6b3ac')
  }
}

function lattice({ b, lamp }: Work, x: number, y: number, z: number, width: number, h: number) {
  const a = x - width / 2,
    q = x + width / 2
  b.quad([a, y, z], [q, y, z], [q, y + h, z], [a, y + h, z], '#ffdea1', lamp, 0, 0, 1, 1, '#c48145')
  for (let i = 0; i <= 8; i++) {
    const u = a + (width * i) / 8
    b.quad(
      [u, y, z + 0.044],
      [u + 0.12, y, z + 0.044],
      [u + 0.12, y + h, z + 0.044],
      [u, y + h, z + 0.044],
      dark,
    )
  }
  for (let k = 1; k < 4; k++) b.box([x, y + (k * h) / 4, z + 0.1], width, 0.084, 0.09, red)
}

export function templeGate(site: Work, name: '岳王庙' | '净慈寺') {
  const { b } = site
  const yue = name === '岳王庙'
  const wall = yue ? vermilion : yellow
  const x = yue ? 9.1 : 12.8
  const n = yue ? 11 : 7
  const h = n * 0.18 + 5.55
  const depth = yue ? 37 : 21
  const forecourt = yue ? 14 : 16
  b.box([0, -0.04, depth / 2], forecourt * 2, 0.115, depth, '#beb6a6')
  for (let z = 5; z < depth; z += 1.8) b.box([0, 0.028, z], forecourt * 2, 0.022, 0.052, '#8c887d')
  steps(b, x + 1.4, 6.3, n)
  for (const side of [-1, 1]) {
    const wing = (x + 9.84) * side
    const rim = forecourt * side
    b.box([rim, 0.14, depth / 2], 0.48, 0.36, depth, '#a79b89')
    for (let z = 2; z < depth; z += 2.31) {
      gardenTree(site, rim + 1.26 * side, z, 1.33 + 0.41 * Math.cos(z))
    }
    for (let i = 0; i < 5; i++)
      gardenTree(
        site,
        wing + 6 * Math.cos(i * 1.7) + 2 * side,
        4.5 + i * 1.91,
        8.3 + 2.7 * Math.cos(i + wing),
      )
    gardenTree(site, rim + 4.2 * side, yue ? 20 : depth - 3, 10.4)
    b.box([wing, 2.52, 0], 19.9, 5.11, 1.11, wall)
    b.box([wing, 0.36, 0], 19.94, 0.9, 1.29, '#918d7d')
    b.box([wing, 5.18, 0], 20.18, 0.29, 1.98, tile)
    b.box([wing, 5.46, 0], 20.08, 0.27, 1.32, '#687584')
    for (const dx of [-7.8, -2.6, 2.6, 7.8]) b.box([wing + dx, 2.6, 0], 0.57, 5.33, 1.48, wall)
    const jamb = x * side
    b.box([jamb * 0.896, h * 0.5, 0], x * 0.217, h, 8.9, wall)
  }
  const entrance = x * 0.79
  for (let i = 0; i < 3; i++) {
    const px = ((i - 1) * entrance * 2) / 3
    const w = (entrance * 2) / 3
    b.box([px, h - 3.18, -1.37], w, 4.91, 0.37, dark)
    if (i !== 1) {
      b.box([px, h - 3.24, 1], w, 4.71, 0.43, vermilion)
      b.box([px, h - 3.24, 1.24], 0.079, 4.68, 0.05, dark)
      for (let j = 0; j < 6; j++)
        for (let k = 0; k < 5; k++) {
          const u = px + w * ((j - 2.5) / 7),
            v = h - 4.99 + k * 0.78
          b.quad(
            [u - 0.061, v, 1.26],
            [u, v + 0.073, 1.26],
            [u + 0.061, v, 1.26],
            [u, v - 0.073, 1.26],
            gold,
          )
        }
    }
    for (const side of [-1, 1]) {
      const u = px + side * (w / 2 - 0.19)
      b.box([u, h - 2.88, 4.26], 0.52, 5.68, 0.6, red)
      b.box([u, h - 0.71, 4.26], 0.84, 0.27, 0.78, gold)
      b.beam([u, h - 1.82, 4.39], [u - side * 1.01, h - 0.47, 4.39], 0.19, dark)
    }
    if (i !== 1) lantern(site, [px, h - 1.77, 4.56], 0.48)
  }
  b.box([0, h - 0.46, 0], 2 * x, 1.26, 9.01, vermilion)
  b.box([0, h - 0.59, 4.61], 2 * x + 0.85, 0.42, 0.39, '#60473b')
  b.box([0, h - 1.08, 4.91], 6.39, 1.82, 0.21, dark)
  plaque(site, name, [0, h - 1.08, 5.04], 6.03)
  if (yue) {
    eaves(site, {
      y: h,
      radius: x + 1.65,
      depth: 6.36,
      neck: x - 1.79,
      high: 3.14,
      rise: 2.16,
      lift: 1.29,
    })
    b.box([0, h + 3.18, 0], 2 * x - 3.26, 3.67, 6.62, vermilion)
    for (const cx of [-4.74, 0, 4.74]) lattice(site, cx, h + 2.35, 3.36, 3.87, 2.12)
    b.box([0, h + 1.94, 3.48], 2 * x - 2.16, 0.46, 0.56, '#803320')
  }
  eaves(site, {
    y: h + (yue ? 5.05 : 0),
    radius: x + (yue ? 0.21 : 1.85),
    depth: 6.21,
    neck: x - 2.81,
    high: 0,
    rise: 4.18,
    lift: 1.58,
  })
}

// The bell hangs under the open upper storey of a square, triple-eaved tower.
export function bellTower(site: Work) {
  const { b } = site
  steps(b, 6.94, 6.68, 5)
  b.box([0, 3.62, 0], 9.16, 5.61, 9.16, yellow)
  b.box([0, 3.02, 4.62], 4.86, 4.17, 0.41, vermilion)
  for (const x of [-1, 1])
    for (const z of [-1, 1]) {
      band(b, 0.91, 16.96, 0.38, 0.31, red, 8, x * 4.75, z * 4.75)
      b.box([x * 4.75, 7.41, z * 4.75], 0.94, 0.44, 0.94, gold)
      b.box([x * 4.75, 17.35, z * 4.75], 0.99, 0.41, 0.99, gold)
      lantern(site, [x * 4.13, 15.91, 5.02 * z], 0.31)
    }
  eaves(site, { y: 6.29, radius: 7.07, neck: 4.83, rise: 2.13, lift: 1.29 })
  b.box([0, 8.85, 0], 10.7, 0.83, 10.7, '#634336')
  b.box([0, 9.43, 0], 11.59, 0.34, 11.59, stone)
  for (const side of [-1, 1]) {
    for (const dy of [10.26, 17.54]) {
      b.box([0, dy, side * 5.36], 11.27, 0.32, 0.35, red)
      b.box([side * 5.36, dy, 0], 0.35, 0.32, 11.27, red)
    }
    for (let i = -4; i <= 4; i++) b.box([i, 9.96, side * 5.36], 0.14, 0.89, 0.14, red)
  }
  band(b, 11.28, 0.47, 2.06, 1.91, '#826139', 12)
  band(b, 11.75, 3.38, 1.89, 1.58, '#8b6c38', 12)
  band(b, 15.13, 1.13, 1.58, 0.48, '#a17c42', 12)
  for (const y of [11.74, 12.31, 14.68])
    band(b, y, 0.15, y < 14 ? 1.93 : 1.74, y < 14 ? 1.93 : 1.74, gold, 12)
  b.box([0, 17.05, 0], 0.36, 2.08, 0.36, dark)
  b.box([0, 16.99, 5.51], 5.64, 1.54, 0.19, dark)
  plaque(site, '南屏晚钟', [0, 16.99, 5.64], 5.36)
  eaves(site, { y: 17.9, radius: 7.15, neck: 4.17, rise: 2.06, lift: 1.73 })
  b.box([0, 20.49, 0], 8.89, 1.82, 8.89, red)
  eaves(site, { y: 21.35, radius: 6.42, neck: 2.97, high: 0, rise: 4.23, lift: 1.82 })
}

export function mainHall(site: Work, name: '忠烈祠' | '大雄宝殿') {
  const { b } = site
  const x = name === '忠烈祠' ? 12.48 : 18.36
  steps(b, x + 1.8, 12.55, 12)
  b.box([0, 7.08, -0.86], x * 2, 10, 16.5, name === '忠烈祠' ? vermilion : yellow)
  for (let k = -2; k <= 2; k++) {
    const u = k * x * 0.366
    b.box([u, 6.41, 7.5], x * 0.32, 8.5, 0.29, red)
    lattice(site, u, 5.74, 7.72, x * 0.29, 3.87)
    for (const side of [-1, 1]) b.box([u + side * x * 0.165, 7.12, 9.37], 0.51, 10.07, 0.55, red)
  }
  b.box([0, 11.61, 9.55], 2 * x, 0.91, 0.95, dark)
  plaque(site, name, [0, 10.81, 10.13], 7.23)
  eaves(site, {
    y: 12.1,
    radius: x + 2.12,
    depth: 11.55,
    neck: x - 4.15,
    high: 0,
    rise: 7.84,
    lift: 2.01,
    detail: false,
  })
}
