import {
  atlas,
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

// The low tiled walls step down either side of the carved stone surround.
// +Z faces the pavement. Keep a real, recessed opening to the court.
export function guoEntrance(site: Work) {
  const { b, loop } = site
  const granite = '#767568'
  const plaster = (x: number, w: number, h: number, z: number) => {
    b.box([x, h / 2 - 0.083, z - 0.24], w, h + 0.166, 0.47, '#d4d1bd')
    b.quad(
      [x - w / 2, 0, z],
      [x + w / 2, 0, z],
      [x + w / 2, h, z],
      [x - w / 2, h, z],
      loop ? '#a49f91' : '#aaa597',
      loop?.plaster,
      0,
      0,
      w / 4,
      h / 4,
      '#fffdf6',
    )
    b.box([x, 0.18, z + 0.025], w, 0.49, 0.132, granite)
    b.box([x, h - 0.126, z], w + 0.09, 0.156, 0.45, '#504f46')
    b.box([x, h + 0.088, z - 0.15], w + 0.18, 0.22, 0.89, tile)
    const n = Math.ceil(w / 1.6)
    for (let i = 0; i < n; i++) {
      const a = x - w / 2 + (w * i) / n,
        q = a + w / n
      b.quad(
        [a, h + 0.03, z + 0.39],
        [q, h + 0.03, z + 0.39],
        [q, h + 0.43, z - 0.19],
        [a, h + 0.43, z - 0.19],
        loop ? '#dbd7d2' : tile,
        loop?.masonry,
        ...atlas.bl,
      )
    }
    b.box([x, h + 0.41, z - 0.21], w + 0.17, 0.131, 0.22, tile)
  }
  for (const side of [-1, 1]) {
    plaster(side * 3.94, 3.31, 4.48, 0)
    plaster(side * 7.39, 3.59, 3.12, -0.41)
    plaster(side * 1.82, 1.06, 5.52, 0)
    // Deep-set lattice bays either side of the walled garden.
    for (const x of [side * 7.46, side * 3.92]) {
      const z = Math.abs(x) > 6 ? -0.391 : 0.025
      b.quad(
        [x - 1.21, 0.69, z],
        [x + 1.21, 0.69, z],
        [x + 1.21, 2.86, z],
        [x - 1.21, 2.86, z],
        loop ? '#eceade' : dark,
        loop?.facades,
        ...atlas.tl,
      )
    }
    for (const y of [0.32, 0.52, 2.91, 3.42, 3.59]) {
      b.box([side * 1.38, y, 0.16], 0.391, 0.14, 0.49, granite)
    }
    b.box([side * 1.37, 2, 0.14], 0.251, 3.24, 0.37, granite)
    b.box([side * 1.81, 3.08, 0.17], 0.21, 1.09, 0.314, granite)
    b.beam([side * 1.73, 2.85, 0.335], [side * 1.24, 3.32, 0.335], 0.137, '#56584f')
    b.box([side * 9.05, 1.48, -3.42], 0.34, 3.28, 5.94, '#d8d6cc')
    b.box([side * 9.05, 3.11, -3.42], 0.57, 0.26, 6.51, tile)
    for (let i = 0; i < 4; i++)
      gardenTree(site, side * (5.17 + i * 0.97), 1.02 + Math.sin(i) * 0.54, 1.47 + i * 0.14)
    gardenTree(site, side * 5.27, -6.21, 8.72 + side * 1.62)
  }
  plaster(0, 2.58, 5.52, -0.514)
  b.quad(
    [-1.33, 0.17, -0.49],
    [1.33, 0.17, -0.49],
    [1.33, 3.14, -0.49],
    [-1.33, 3.14, -0.49],
    loop ? '#eeede5' : dark,
    loop?.facades,
    ...atlas.br,
  )
  b.box([0, 3.66, 0.048], 3.69, 1.23, 0.372, granite)
  for (const [y, w, d] of [
    [2.91, 3.11, 0.43],
    [3.26, 3.87, 0.58],
    [3.99, 4.23, 0.71],
    [4.12, 4.35, 0.78],
    [4.26, 4.17, 0.63],
  ]) {
    b.box([0, y, 0.075], w, 0.115, d, '#676960')
  }
  b.quad(
    [-1.83, 3.37, 0.261],
    [1.83, 3.37, 0.261],
    [1.83, 3.914, 0.261],
    [-1.83, 3.914, 0.261],
    loop ? '#9f9e93' : granite,
    loop?.temple,
    ...atlas.bl,
  )
  plaque(site, '郭庄', [0, 3.63, 0.303], 2.42)
  for (let j = 0; j < 3; j++) b.box([0, 0.04 + j * 0.076, 0.73 - j * 0.29], 3.5, 0.134, 1.33, stone)
  b.box([0, -0.1, -3], 18.3, 0.178, 6.28, stone)
}

const gray = '#b9b7ac'
// A three-bay stone paifang with flared tiled caps, dougong brackets,
// carved crossbeams and pairs of sloping braces on the column bases.
export function qianArch(site: Work) {
  const { b, loop } = site
  const frieze = (x: number, y: number, w: number, h: number, z: number) => {
    b.box([x, y, 0], w, h, z * 2, gray)
    for (const side of [-1, 1]) {
      const d = side * (z + 0.014)
      b.quad(
        [x - w / 2, y - h / 2, d],
        [x + w / 2, y - h / 2, d],
        [x + w / 2, y + h / 2, d],
        [x - w / 2, y + h / 2, d],
        loop ? '#afa99e' : gray,
        loop?.temple,
        ...atlas.bl,
        loop ? '#ddd7c9' : stone,
      )
    }
  }
  for (const sign of [-1, 1]) {
    for (const u of [3.34, 7.29]) {
      const x = sign * u,
        h = u < 4 ? 9.06 : 6.41
      b.box([x, h / 2, 0], 0.727, h, 0.79, gray)
      b.box([x, 0.29, 0], 1.58, 0.69, 3.46, '#88847b')
      for (const z of [-1, 1]) {
        b.beam([x, 0.72, 1.41 * z], [x, 2.38, 0.29 * z], 0.52, gray)
        band(b, 0.61, 0.86, 0.39, 0.24, '#9b9c91', 8, x, 1.38 * z)
        band(b, 1.47, 0.24, 0.25, 0, stone, 8, x, 1.38 * z)
        b.quad(
          [x - 0.28, 2.13, z * 0.406],
          [x + 0.28, 2.13, z * 0.406],
          [x + 0.28, h - 0.95, z * 0.406],
          [x - 0.28, h - 0.95, z * 0.406],
          loop ? '#ccc7bb' : stone,
          loop?.temple,
          ...atlas.bl,
        )
      }
      for (const y of [1.65, h - 2.15, h - 0.53, h - 0.19]) {
        b.box([x, y, 0], 1.06, 0.16, 1.16, stone)
      }
    }
    for (const j of [-1, 1]) {
      gardenTree(site, sign * (10.4 + 0.88 * j), -4.03 + j * 6.73, 8.4 + sign * 2.27)
      for (let k = 0; k < 4; k++)
        gardenTree(site, sign * (8.84 + 0.17 * j), j * (1.21 + k * 1.27), 1.36 + 0.16 * k)
    }
  }
  for (const j of [-1, 0, 1]) {
    const x = j * 5.34,
      h = j ? 6.59 : 9.1,
      w = j ? 3.94 : 6.71
    frieze(x, h - 1.83, w, 0.91, 0.31)
    frieze(x, h - 0.59, w + 0.53, 0.79, 0.387)
    for (const s of [-1, 1]) {
      b.beam([x + s * (w / 2 - 0.36), h - 3.18, 0], [x + s * (w / 2 - 1.31), h - 2.26, 0], 0.269, stone)
      for (let k = 0; k < 3; k++) {
        b.box([x + s * w * 0.27, h - 1.49 + 0.17 * k, 0], 0.51 + 0.28 * k, 0.16, 0.36 + 0.2 * k, gray)
      }
    }
    for (const y of [h - 2.32, h - 1.37, h - 0.89, h - 0.16])
      b.box([x, y, 0], w + 0.32, 0.12, 0.89, stone)
    b.box([x, h + 0.07, 0], w + 0.5, 0.22, 1.34, '#979489')
    for (let i = 0; i < 12; i++) {
      const u = (i / 12 - 0.5) * (w + 1.72)
      const v = u + (w + 1.72) / 12
      const y = (p: number) => h + 0.081 + 0.74 * ((Math.abs(p) * 2) / (w + 1.72)) ** 4
      for (const s of [-1, 1]) {
        b.quad(
          [x + u, y(u), s * 1.35],
          [x + v, y(v), s * 1.35],
          [x + v * 0.74, h + 0.81, 0],
          [x + u * 0.74, h + 0.81, 0],
          loop ? '#dedaca' : tile,
          loop?.temple,
          ...atlas.tr,
        )
        b.beam([x + u, y(u), s * 1.35], [x + v, y(v), s * 1.35], 0.138, gray)
      }
    }
    b.box([x, h + 0.821, 0], w + 0.74, 0.217, 0.239, '#706e68')
  }
  plaque(site, '钱王祠', [0, 7.26, 0.35], 3.47)
  b.quad(
    [-9.5, -0.04, 13.8],
    [9.5, -0.04, 13.8],
    [9.5, -0.04, -22],
    [-9.5, -0.04, -22],
    loop ? '#bbbcb8' : stone,
    loop?.deck,
    0,
    0,
    5.4,
    10.3,
  )
}
// A separate, road-facing entrance below the pagoda on Xizhao Hill. The
// stepped ridge, timber frame and open bays are visible from both approaches.
export function leifengGate(site: Work) {
  const { b, loop } = site
  const teal = '#1b5b52'
  for (const i of [-1, 0, 1]) {
    const x = 8.33 * i,
      y = i ? 5.18 : 7.27,
      w = i ? 3.86 : 5.78
    const supports = i ? 2.36 : 3.92
    eaves(site, {
      y,
      offset: x,
      radius: w,
      depth: i ? 2.31 : 3.08,
      neck: w * 0.65,
      high: 0,
      rise: i ? 1.41 : 2.28,
      lift: i ? 0.67 : 1,
      ochre: true,
      detail: !i && !loop?.compact,
    })
    for (const sign of [-1, 1]) {
      const z = sign * (i ? 1.36 : 1.88)
      for (const s of [-1, 1]) {
        const cx = x + supports * s
        band(b, 0.59, y - 1.06, 0.312, 0.283, loop ? '#f9d8c3' : red, 8, cx, z, loop?.temple, atlas.tl)
        band(b, 0, 0.48, 0.56, 0.53, '#b6aea0', 8, cx, z)
        band(b, 0.48, 0.22, 0.45, 0.33, stone, 8, cx, z)
        band(b, y - 1.8, 0.14, 0.334, 0.334, gold, 8, cx, z)
        b.beam([cx, y - 2.25, z], [cx - 0.97 * s, y - 1.11, z], 0.25, teal)
        for (let k = 0; k < 3; k++)
          b.box(
            [cx, y - 0.673 + 0.19 * k, z],
            0.75 + k * 0.36,
            0.15,
            0.85 + k * 0.36,
            k === 1 ? gold : teal,
          )
      }
      b.box([x, y - 1.12, z], w * 1.76, 0.81, 0.56, '#7c2b16')
      b.box([x, y - 1.51, z], w * 1.75, 0.086, 0.596, gold)
      b.box([x, y - 0.716, z], w * 1.78, 0.118, 0.63, teal)
      b.box([x, y - 0.45, z], w * 1.83, 0.29, 0.54, red)
      const face = z + sign * 0.289
      for (const col of [-1, 1]) {
        const mid = x + col * w * 0.545,
          r = w * 0.27
        b.quad(
          [mid - r, y - 1.41, face],
          [mid + r, y - 1.41, face],
          [mid + r, y - 0.85, face],
          [mid - r, y - 0.85, face],
          loop ? '#ebce93' : gold,
          loop?.temple,
          ...atlas.br,
        )
      }
    }
    if (!i) plaque(site, '雷峰塔', [0, y - 1.22, 2.25], 4.26)
    for (const s of [-1, 1]) lantern(site, [x + s * supports * 0.736, y - 1.99, i ? 1.13 : 1.59], 0.24)
  }
  for (const sign of [-1, 1]) {
    for (let i = 0; i < 4; i++)
      gardenTree(site, sign * (13.35 + i * 2.17), -2.5 - i * 2.18, 10.75 + Math.sin(i) * 2.43)
    for (let i = 0; i < 8; i++)
      gardenTree(site, sign * (12.7 + i * 1.07), 2.61, 1.22 + Math.sin(i) * 0.48)
    // White stone skirt and a balustrade with capped posts.
    const x = sign * 11.45
    b.box([x, 0.21, 9.85], 0.51, 0.49, 17.22, '#938f80')
    b.box([x, 0.81, 9.85], 0.32, 0.19, 17.16, '#d8cdb8')
    for (let t = 0; t <= 8; t++) {
      b.box([x, 0.56, 1.41 + 2.11 * t], 0.42, 1.17, 0.42, stone)
      band(b, 1.12, 0.23, 0.29, 0.137, stone, 6, x, 1.41 + 2.11 * t)
    }
  }
  b.quad(
    [-11.45, 0.019, 21],
    [11.45, 0.019, 21],
    [11.45, 0.019, -18],
    [-11.45, 0.019, -18],
    loop ? '#e0d8cd' : stone,
    loop?.deck,
    0,
    0,
    7,
    12,
  )
}
