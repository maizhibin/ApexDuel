import type { Material } from 'three'
import { type Batch, lit, type Paint, seeded, type XYZ } from './graphics.ts'
import { along, tau, type Work } from './west-lake-architecture.ts'
import type { Loop } from './west-lake-loop.ts'

// The same tree atlas as the lakefront avenues. Crossed crowns stay readable
// when seen from the opposite bank, where a single plane would disappear.
const canopy = [
  [427, 830],
  [840, 1432],
  [1447, 1758],
]
// Photo atlas columns: willow, camphor, plane, peach. v bounds follow the keyed silhouette.
export const photoCanopy = [
  [11 / 1280, 321 / 1280],
  [339 / 1280, 629 / 1280],
  [659 / 1280, 941 / 1280],
  [959 / 1280, 1269 / 1280],
]
export const photoV = [1 - 554 / 720, 1 - 114 / 720] as const

export function gardenTree({ b, leaves, loop }: Work, x: number, z: number, h: number) {
  if (!leaves) return
  const shrub = h < 4
  const type = loop
    ? shrub
      ? 1
      : Math.cos(x + z) > 0.34
        ? 2
        : 1
    : shrub
      ? 1
      : Math.cos(x + z) > 0.34
        ? 0
        : 1
  const shade = lit(shrub ? '#adc980' : '#b7d3a6', 0.87 + Math.cos(x * 13 + z) * 0.14)
  grove(
    b,
    leaves,
    [x, -0.16, z],
    h,
    shrub ? h * 0.96 : h * 0.32,
    3.1 * x + 0.7 * z,
    type,
    shade,
    shrub ? 0.23 : 0.014,
    loop,
  )
}
function grove(
  b: Batch,
  leaves: Material,
  [x, y, z]: XYZ,
  h: number,
  width: number,
  angle: number,
  type: number,
  color: Paint,
  crop = 0.014,
  loop?: Loop,
  full = false,
) {
  const photo = Boolean(loop) && !full
  const [left, right] = photo ? photoCanopy[Math.min(type, 3)] : canopy[Math.min(type, 2)]
  const u0 = full ? 0.06 : photo ? left : left / 1774
  const u1 = full ? 0.94 : photo ? right : right / 1774
  const v0 = full ? 0.02 : photo ? photoV[0] + crop * (photoV[1] - photoV[0]) : crop
  const v1 = full ? 0.98 : photo ? photoV[1] : 1
  const low = lit(color, 0.51)
  for (let i = 0; i < 2; i++) {
    const a = angle + (i * Math.PI) / 2,
      dx = width * Math.cos(a),
      dz = width * Math.sin(a)
    b.quad(
      [x - dx, y, z - dz],
      [x + dx, y, z + dz],
      [x + dx, y + h, z + dz],
      [x - dx, y + h, z - dz],
      low,
      leaves,
      u0,
      v0,
      u1,
      v1,
      color,
    )
  }
}

function crown(b: Batch, [x, y, z]: XYZ, r: number, h: number, color: string, n: 4 | 6 = 6) {
  const at = (i: number, upper: boolean): XYZ => {
    const a = (tau * i) / n
    const size = r * (upper ? 0.66 : 1)
    return [
      x + size * Math.cos(a),
      y + h * ((upper ? 0.58 : -0.24) + 0.14 * Math.cos(3 * a + x)),
      z + size * Math.sin(a),
    ]
  }
  const top: XYZ = [x + 0.16 * r, y + h * 0.85, z - 0.16 * r]
  const bottom: XYZ = [x, y - h * 0.81, z]
  for (let i = 0; i < n; i++) {
    const p = at(i, false),
      q = at(i + 1, false),
      u = at(i, true),
      v = at(i + 1, true)
    const tint = 0.93 + 0.26 * Math.cos((tau * i) / n)
    b.quad(p, q, v, u, lit(color, 0.46 * tint), undefined, 0, 0, 1, 1, lit(color, tint))
    if (i % 2 === 0) {
      b.quad(v, at(i + 2, true), top, u, lit(color, tint), undefined, 0, 0, 1, 1, lit(color, 1.24))
      b.quad(q, p, bottom, at(i + 2, false), lit(color, 0.48 * tint))
    }
  }
}

// On both causeways the peaches are lower than the weeping willows between
// them. Pendant leaves are tapered, folded ribbons, not billboard cutouts.
export function willow(
  b: Batch,
  x: number,
  y: number,
  z: number,
  seed: number,
  scale: number,
  peach = false,
  near = true,
  leaves?: Material,
  loop?: Loop,
) {
  const random = seeded(seed)
  const h = scale * (peach ? 4.15 : 6.34)
  const root: XYZ = [x, y - 0.1, z]
  const fork: XYZ = [x + 0.44 * scale, y + 0.36 * h, z - 0.31 * scale]
  const trunk = '#68513e'
  const spray = loop && !peach ? loop.willow : leaves
  if (spray && !near) {
    grove(
      b,
      spray,
      root,
      h * 1.24,
      3.54 * scale,
      random() * tau,
      peach ? 3 : 1,
      peach ? '#ffcea5' : '#bbd599',
      0.014,
      peach ? loop : undefined,
      Boolean(loop && !peach),
    )
    return
  }
  b.beam(root, fork, 0.41 * scale, trunk)
  const color = peach ? '#ecadb0' : '#77a14b'
  if (!near) {
    crown(b, [x, y + h * 0.81, z], scale * 3.07, h * 0.63, color, 4)
    return
  }
  const phase = random() * tau
  for (let i = 0; i < 4; i++) {
    const angle = phase + i * 0.25 * tau
    const d = scale * (0.86 + random())
    const head: XYZ = [
      x + d * Math.cos(angle),
      y + h * (0.82 + 0.23 * random()),
      z + d * Math.sin(angle),
    ]
    b.beam(fork, head, 0.19 * scale, trunk)
    const size = scale * (1.47 + random() * 0.54)
    if (spray) {
      const base: XYZ = [head[0], head[1] - h * 0.23, head[2]]
      grove(
        b,
        spray,
        base,
        h * 0.5,
        size * 1.37,
        angle,
        peach ? 3 : 1,
        peach ? '#ffafa4' : '#beda87',
        0.224,
        peach ? loop : undefined,
        Boolean(loop && !peach),
      )
      if (loop && !peach) {
        // Photo willow spray hangs from the crown, matching the lakeside walks.
        b.quad(
          [head[0] - size * 1.1, head[1] - h * 0.72, head[2]],
          [head[0] + size * 1.1, head[1] - h * 0.72, head[2]],
          [head[0] + size * 1.1, head[1] + h * 0.08, head[2]],
          [head[0] - size * 1.1, head[1] + h * 0.08, head[2]],
          '#9bb56a',
          loop.willow,
          0.06,
          0.02,
          0.94,
          0.98,
          '#d5e3a8',
        )
      }
      if (peach) {
        for (let j = 0; j < 12; j++) {
          const a = j * 2.4
          const x = head[0] + Math.cos(a) * size,
            z = head[2] + Math.sin(a) * size
          const y = head[1] + scale * (0.21 + 0.63 * Math.sin(a * 1.76))
          const pink = j % 2 ? '#ffc2c4' : '#ffd4c9'
          b.quad(
            [x - 0.14, y, z + 0.07],
            [x, y + 0.25, z],
            [x + 0.22, y, z - 0.12],
            [x, y - 0.16, z],
            pink,
          )
        }
      }
    } else {
      crown(b, head, size, h * 0.26, i === 1 ? (peach ? '#ffd4c9' : '#638643') : color)
    }
    // The photographed weeping sprays already include the hanging twigs.
    if (peach || loop) continue
    for (let j = 0; j < 6; j++) {
      const a = angle - 1.54 + 0.6 * j
      const pt = (radius: number, height: number, w: number): XYZ => [
        head[0] + scale * (radius * Math.cos(a) - w * Math.sin(a)),
        head[1] - h * height,
        head[2] + scale * (radius * Math.sin(a) + w * Math.cos(a)),
      ]
      const low = pt(1.59, 0.31 + random() * 0.47, 0.17)
      const side = (leaves ? 0.085 : 0.18) * (1 + random())
      const left = pt(1.73, 0.19, -side),
        right = pt(1.73, 0.19, side)
      const tint = j % 2 ? '#75963f' : '#8fac50'
      b.quad(pt(1.21, -0.067, -side), pt(1.21, -0.067, side), right, left, tint)
      b.quad(left, right, low, low, tint, undefined, 0, 0, 1, 1, '#547c36')
    }
  }
  if (spray)
    grove(
      b,
      spray,
      [x, y + h * 0.65, z],
      h * 0.64,
      scale * 2.76,
      phase,
      peach ? 3 : 1,
      peach ? '#fbb6aa' : '#d2df95',
      0.25,
      peach ? loop : undefined,
      Boolean(loop && !peach),
    )
  else crown(b, [x, y + h, z], scale * 1.91, h * 0.26, peach ? '#fbc1bf' : '#87a94e')
}

export function hill(
  b: Batch,
  radius: number,
  height: number,
  plateau: number,
  seed: number,
  leaves?: Material,
  loop?: Loop,
) {
  const random = seeded(seed)
  const n = 29
  const stone = ['#986f56', '#a37b5f', '#8e6957']
  const trees = ['#315a3e', '#567442', '#385b35', '#426744', '#637d42', '#467157']
  const baoshi = height > 50
  const shades = loop
    ? ['#739456', '#6f9055', '#719169', '#93a75f', '#6f9864', '#819963']
    : ['#a9c684', '#a3cc9c', '#a2cdb5', '#dae5b4', '#c5d495', '#b9d897']
  const ring = (t: number): XYZ[] =>
    Array.from({ length: n }, (_, i) => {
      const angle = (tau * i) / n
      const w = plateau + (radius - plateau) * t
      const r = w * (1 - t * (0.049 + 0.16 * random() + 0.044 * Math.cos(5 * angle)))
      const y = t === 1 ? -1.82 : height * (1 - t ** (baoshi ? 1.05 : 1.31)) * (1 - 0.26 * t * random())
      return [r * Math.cos(angle), y, r * Math.sin(angle)]
    })
  let prev = ring(0)
  for (let i = 0; i < n; i++)
    b.quad(prev[i], prev[(i + 1) % n], [0, height, 0], [0, height, 0], '#465733')
  for (const t of [0.18, 0.32, 0.51, 0.71, 0.88, 1]) {
    const next = ring(t)
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n
      const rock = baoshi && t < 0.58 && (i % 7 === 2 || i % 7 === 3 || i % 7 === 4)
      b.quad(
        next[i],
        next[j],
        prev[j],
        prev[i],
        rock ? '#634d3d' : '#293e2a',
        undefined,
        0,
        0,
        1,
        1,
        rock ? stone[i % 3] : '#61713c',
      )
      if (rock && i % 7 === 3) continue
      if (t === 1 && leaves) {
        for (let k = 0; k < 7; k++) {
          const root = along(next[i], next[j], k / 7)
          root[1] = -0.46
          const h = 3.04 + 1.25 * Math.cos(i * 13 + k * 5)
          grove(b, leaves, root, h, h * 0.92, i + k, 1, '#a8c379', 0.285, loop)
        }
      }
      const count = 1 + Math.floor((leaves ? 5.6 : 3.5) * t)
      for (let k = 0; k < count; k++) {
        const u = (k + random()) / count
        const v = 0.11 + 0.87 * random()
        // Anchor to the actual two triangles, including sharp rock folds.
        const p =
          u + v < 1
            ? along(along(prev[i], prev[j], u / (1 - v)), next[i], v)
            : along(along(next[i], next[j], (v + u - 1) / v), prev[j], 1 - v)
        if (leaves) {
          const type = random() < 0.21 ? 0 : random() < 0.91 ? 1 : 2
          // Shorter growth near the summit keeps the first eaves in view
          // from driver height on the adjacent shore.
          const canopyLine = height + 7 - Math.hypot(p[0], p[2]) * (baoshi ? 0.31 : 0.128)
          const h = Math.max(4.6, Math.min(canopyLine - p[1], 10.8 + 9.5 * random()))
          const color = lit(shades[Math.floor(random() * shades.length)], 0.82 + random() * 0.33)
          const a = tau * random()
          p[1] -= 0.76
          grove(
            b,
            leaves,
            p,
            h,
            h * (type === 1 ? 0.39 : 0.25),
            a,
            loop ? (type === 0 ? 2 : 1) : type,
            color,
            0.014,
            loop,
          )
          if (t > 0.48)
            grove(b, leaves, p, h * 0.57, h * 0.34, a + 0.79, 1, lit(color, 0.67), 0.29, loop)
          continue
        }
        const size = 3.65 + 3.6 * random()
        p[1] += 0.43 * size
        crown(b, p, size, size * (0.73 + random() * 0.58), trees[Math.floor(random() * trees.length)])
      }
    }
    prev = next
  }
}
