import { type Batch, seeded, type XYZ } from './graphics.ts'
import { band, dark, gold, raised, red, stone, tau, type Work } from './west-lake-architecture.ts'

export const waterLevel = -1.5

// The stern, prow and coaming use the same hull profile. The oar projects
// behind a standing sculler, clear of the passengers' low canvas awning.
export function rowboat({ b }: Work, canvas = '#edce8c') {
  const level = waterLevel
  const hull = (t: number, side: number, r = 1, dy = 0): XYZ => [
    3.8 * t,
    level + 0.46 + 0.42 * t ** 4 + dy,
    r * side * (0.97 - 0.82 * t * t),
  ]
  for (let i = 0; i < 12; i++) {
    const t = i / 6 - 1,
      u = (i + 1) / 6 - 1
    b.quad(
      hull(t, -1, 0.92, -0.13),
      hull(t, 1, 0.92, -0.13),
      hull(u, 1, 0.92, -0.13),
      hull(u, -1, 0.92, -0.13),
      i % 2 ? '#8b512d' : '#9c5e35',
    )
    for (const side of [-1, 1]) {
      const a = hull(t, side),
        q = hull(u, side)
      b.quad(
        hull(t, side, 0.73, -0.98),
        hull(u, side, 0.73, -0.98),
        q,
        a,
        '#352c24',
        undefined,
        0,
        0,
        1,
        1,
        '#a85328',
      )
      b.quad(a, q, raised(q, 0.097), raised(a, 0.097), gold)
      b.quad(
        raised(a, 0.097),
        raised(q, 0.097),
        hull(u, side, 0.92, -0.13),
        hull(t, side, 0.92, -0.13),
        dark,
      )
    }
  }
  for (const side of [-1, 1]) {
    const a = hull(side, -1),
      q = hull(side, 1)
    b.quad(a, q, raised(q, -0.88), raised(a, -0.88), dark)
    for (const x of [-1.35, 0.19, 1.73]) b.box([x, level + 1.1, side * 0.82], 0.064, 1.42, 0.074, dark)
    b.box([0.19, level + 0.66, side * 0.69], 3.18, 0.14, 0.31, red)
  }
  const hood = (x: number, i: number): XYZ => {
    const a = (Math.PI * (i - 4)) / 8
    return [x, level + 1.54 + 0.56 * Math.cos(a), 1.05 * Math.sin(a)]
  }
  for (let i = 0; i < 8; i++) {
    b.quad(
      hood(-1.51, i),
      hood(1.9, i),
      hood(1.9, i + 1),
      hood(-1.51, i + 1),
      i % 2 ? canvas : '#ffe4aa',
    )
    for (const x of [-1.53, 1.92]) b.beam(hood(x, i), hood(x, i + 1), 0.067, red)
  }
  const shirt = '#315163'
  b.beam([-2.35, level + 0.43, 0.21], [-2.57, level + 1.18, 0], 0.17, dark)
  b.beam([-2.75, level + 0.43, -0.21], [-2.57, level + 1.18, 0], 0.17, dark)
  band(b, level + 1.08, 0.62, 0.16, 0.21, shirt, 6, -2.57)
  band(b, level + 1.7, 0.27, 0.12, 0.132, '#c5865c', 6, -2.57)
  band(b, level + 1.96, 0.19, 0.32, 0.035, '#d3ab5f', 8, -2.57)
  const grip: XYZ = [-2.92, level + 1.34, 0.4]
  for (const side of [-1, 1]) b.beam([-2.58, level + 1.55, side * 0.21], grip, 0.129, shirt)
  b.beam([-3.58, level + 0.51, 0.28], [-3.58, level + 1.03, 0.28], 0.11, dark)
  b.beam(grip, [-5.32, level + 0.16, 0.98], 0.076, '#78431c')
  b.beam([-5.26, level + 0.19, 0.97], [-5.92, level - 0.15, 1.14], 0.165, dark)
}

export function moonLantern({ b, lamp }: Work, x: number, z: number) {
  const y = waterLevel
  band(b, y - 0.36, 0.79, 0.46, 0.32, stone, 10, x, z)
  band(b, y + 0.43, 0.29, 0.32, 0.56, stone, 10, x, z)
  band(b, y + 0.72, 0.45, 0.56, 0.52, stone, 10, x, z)
  band(b, y + 1.17, 0.27, 0.52, 0.31, stone, 10, x, z)
  for (let i = 0; i < 5; i++) {
    const a = (tau * i) / 5
    const at = (theta: number): XYZ => [
      x + 0.57 * Math.cos(a) + 0.146 * Math.sin(a) * Math.cos(theta),
      y + 0.96 + 0.146 * Math.sin(theta),
      z + 0.57 * Math.sin(a) - 0.146 * Math.cos(a) * Math.cos(theta),
    ]
    for (let j = 0; j < 3; j++) {
      b.quad(
        at((Math.PI * j) / 4),
        at((Math.PI * (j + 1)) / 4),
        at((-Math.PI * (j + 1)) / 4),
        at((-Math.PI * j) / 4),
        '#ffd68e',
        lamp,
      )
    }
  }
  band(b, y + 1.44, 0.09, 0.54, 0.54, stone, 10, x, z)
  band(b, y + 1.53, 0.11, 0.54, 0.2, stone, 10, x, z)
  band(b, y + 1.64, 0.24, 0.13, 0.21, stone, 8, x, z)
  band(b, y + 1.88, 0.24, 0.21, 0, stone, 8, x, z)
}

export function lotusPond(b: Batch, seed: number, loop?: { lotus: import('three').Material }) {
  const random = seeded(seed)
  // A photo lotus field under the modelled pads matches the Beishan lakeside beds.
  if (loop) {
    b.quad(
      [-9.2, waterLevel + 0.04, -4.2],
      [9.2, waterLevel + 0.04, -4.2],
      [9.2, waterLevel + 0.04, 4.2],
      [-9.2, waterLevel + 0.04, 4.2],
      '#d7e4c4',
      loop.lotus,
      0,
      0,
      2.4,
      1.1,
    )
  }
  for (let i = 0; i < 66; i++) {
    const x = (random() - 0.5) * 18,
      z = (random() - 0.5) * 8
    const h = waterLevel + 0.12 + random() * 0.15
    const r = 0.37 + random() * 0.49
    const leaf = (k: number): XYZ => [
      x + r * Math.cos((k * tau) / 7),
      h + 0.09 * Math.cos(k),
      z + r * Math.sin((k * tau) / 7),
    ]
    for (let k = 0; k < 6; k++) {
      const p: XYZ = [x, h - 0.085, z]
      b.quad(p, p, leaf(k), leaf(k + 1), '#315e35', undefined, 0, 0, 1, 1, i % 3 ? '#7f9f48' : '#639248')
    }
    if (i % 4 === 0) {
      b.beam([x, waterLevel, z], [x, h + 0.24, z], 0.037, '#446d33')
      for (let j = 0; j < 7; j++) {
        const a = (tau * j) / 7
        const u = (r: number, y: number, t: number): XYZ => [
          x + r * Math.cos(a + t),
          h + y,
          z + r * Math.sin(a + t),
        ]
        b.quad(
          u(0.04, 0.23, 0),
          u(0.22, 0.34, -0.61),
          u(0.31, 0.57, 0),
          u(0.22, 0.34, 0.61),
          '#ea7289',
          undefined,
          0,
          0,
          1,
          1,
          '#ffdfd5',
        )
      }
    }
  }
}
