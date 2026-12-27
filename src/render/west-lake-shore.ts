import type { Batch, XYZ } from './graphics.ts'
import {
  along,
  atlas,
  band,
  corner,
  dark,
  eaves,
  gold,
  lantern,
  plaque,
  raised,
  red,
  stone,
  tile,
  type Work,
} from './west-lake-architecture.ts'

type Pavilion = '集贤亭' | '夕影亭' | '云水光中' | '断桥残雪' | '苏堤春晓' | '平湖秋月'

// A six-column waterside hall, an octagonal belvedere or a square stele pavilion.
export function pavilion(site: Work, name: Pavilion) {
  const { b, lamp } = site
  const octagon = name === '夕影亭'
  const hall = name === '集贤亭' || name === '云水光中' || name === '平湖秋月'
  const stele = !hall && !octagon
  const x = hall ? 3.78 : octagon ? 3.3 : 2.03
  const z = hall ? 2.6 : x
  const h = stele ? 3.62 : 4.27
  const posts: XYZ[] = []
  if (octagon) {
    for (let i = 0; i < 8; i++) posts.push(corner(i, 0.18, x))
    band(b, -0.39, 0.59, x + 1.2, x + 1.2, stone, 8, 0, 0, site.loop?.temple, atlas.bl)
    band(b, 0.2, 0, x + 1.2, 0, '#bcb7a6', 8, 0, 0, site.loop?.temple, atlas.bl)
  } else {
    b.box([0, -0.14, 0], 2 * x + 2.1, 0.61, 2 * z + 2.14, stone)
    b.box([0, 0.16, 0], 2 * x + 2.29, 0.09, 2 * z + 2.32, '#ddd8c4')
    // Photo carved stone on the pavilion plinth sides, keeping the original massing.
    if (site.loop) {
      const px = x + 1.06,
        pz = z + 1.08
      for (const side of [-1, 1]) {
        b.quad(
          [-px, -0.42, side * pz],
          [px, -0.42, side * pz],
          [px, 0.16, side * pz],
          [-px, 0.16, side * pz],
          '#e4ddd0',
          site.loop.temple,
          atlas.bl[0],
          atlas.bl[1],
          atlas.bl[2],
          atlas.bl[3],
        )
        b.quad(
          [side * px, -0.42, -pz],
          [side * px, -0.42, pz],
          [side * px, 0.16, pz],
          [side * px, 0.16, -pz],
          '#e4ddd0',
          site.loop.temple,
          atlas.bl[0],
          atlas.bl[1],
          atlas.bl[2],
          atlas.bl[3],
        )
      }
    }
    // Photo carved stone on the pavilion plinth, keeping the original massing.
    if (site.loop)
      b.quad(
        [-x - 1.05, 0.22, -z - 1.07],
        [x + 1.05, 0.22, -z - 1.07],
        [x + 1.05, 0.22, z + 1.07],
        [-x - 1.05, 0.22, z + 1.07],
        '#e4ddd0',
        site.loop.temple,
        atlas.bl[0],
        atlas.bl[1],
        atlas.bl[2],
        atlas.bl[3],
      )
    for (const side of [-1, 1]) {
      posts.push([x * side, 0.18, -z * side])
      if (hall) posts.push([x * side, 0.18, 0])
      posts.push([x * side, 0.18, z * side])
    }
  }
  for (const [i, p] of posts.entries()) {
    const [px, , pz] = p
    const end = posts[(i + 1) % posts.length]
    b.box([px, -1.09, pz], 0.51, 1.94, 0.51, '#6a695f')
    band(b, 0.21, 0.33, 0.31, 0.24, stone, 8, px, pz, site.loop?.temple, atlas.bl)
    band(b, 0.54, h - 0.55, 0.198, 0.18, red, 8, px, pz, site.loop?.temple, atlas.tl)
    b.box(raised(p, h - 0.71), 0.53, 0.16, 0.53, gold)
    b.box(raised(p, h - 0.49), 0.74, 0.26, 0.74, dark)
    for (const dy of [-0.54, -0.26]) {
      b.beam(raised(p, h + dy), raised(end, h + dy), 0.21, dy === -0.54 ? '#385e55' : red)
    }
    for (const node of [p, end]) {
      b.beam(raised(node, h - 1.17), raised(along(node, along(p, end, 0.5), 0.46), h - 0.43), 0.14, dark)
    }
    if (!stele && (octagon ? i % 2 === 0 : px === end[0])) {
      for (const dy of [0.44, 0.91])
        b.beam(raised(p, dy), raised(end, dy), dy === 0.44 ? 0.32 : 0.107, red)
      for (const t of [0.22, 0.5, 0.78]) {
        const u = along(p, end, t)
        b.beam(u, raised(u, 0.91), 0.094, dark)
      }
    }
    if (!octagon && pz !== 0) lantern(site, [px * 0.79, h - 1.13, pz * 1.13], 0.235)
  }
  // Exposed rafters around an enclosed clerestory. Keep the underside opaque from driver height.
  const w = x + 1.36,
    d = z + 1.32
  const high = hall ? z * 0.7 : x * 0.71
  const neck = hall ? x * 0.74 : high
  b.box([0, h - 0.06, 0], 2 * x, 0.15, 2 * z, dark)
  // Photo vermilion boards on the pavilion fascia, keeping the original massing.
  if (site.loop && hall)
    for (const side of [-1, 1])
      b.quad(
        [-x, h - 0.02, side * (z + 0.02)],
        [x, h - 0.02, side * (z + 0.02)],
        [x, h + 0.42, side * (z + 0.02)],
        [-x, h + 0.42, side * (z + 0.02)],
        '#c45a3a',
        site.loop.temple,
        atlas.tl[0],
        atlas.tl[1],
        atlas.tl[2],
        atlas.tl[3],
      )
  eaves(site, { y: h, radius: w, depth: d, neck, high, rise: 1.58, lift: 0.92, octagon })
  const y = h + 2.37
  if (octagon) {
    band(b, h + 1.33, 1.15, neck, neck, red)
    band(b, h + 1.67, 0.22, neck + 0.01, neck + 0.01, '#fcdf85', 8, 0, 0, lamp)
  } else {
    b.box([0, y - 0.55, 0], neck * 2, 1.2, high * 2, red)
    // Photo vermilion boards on the upper pavilion hall, keeping the original massing.
    if (site.loop)
      for (const side of [-1, 1])
        b.quad(
          [-neck, y - 1.12, side * (high + 0.02)],
          [neck, y - 1.12, side * (high + 0.02)],
          [neck, y + 0.02, side * (high + 0.02)],
          [-neck, y + 0.02, side * (high + 0.02)],
          '#c45a3a',
          site.loop.temple,
          atlas.tl[0],
          atlas.tl[1],
          atlas.tl[2],
          atlas.tl[3],
        )
    b.box([0, y - 0.55, 0], neck * 2 + 0.03, 0.46, high * 2 + 0.03, '#3b685d')
    for (const side of [-1, 1]) {
      for (let k = -4; k <= 4; k++) b.box([(k * neck) / 4, y - 0.55, high * side], 0.1, 0.62, 0.1, gold)
    }
  }
  eaves(site, {
    y,
    radius: neck + 1.18,
    depth: high + 1.14,
    neck: hall ? 2.17 : 0.07,
    high: hall ? 0 : 0.07,
    rise: hall ? 2.15 : 2.57,
    lift: 0.98,
    octagon,
  })
  if (!hall) {
    band(b, y + 2.52, 0.33, 0.46, 0.18, tile)
    band(b, y + 2.85, 0.44, 0.23, 0, gold)
  }
  for (const side of [-1, 1]) {
    const width = stele ? 2.72 : 3.24
    b.box([0, h - 0.75, side * (z + 0.24)], width + 0.12, width / 4 + 0.12, 0.11, dark)
    plaque(site, name, [0, h - 0.75, side * (z + 0.315)], width, side)
  }
  if (stele) {
    b.box([0, 0.46, 0], 1.85, 0.52, 1.04, '#918979')
    b.box([0, 1.75, 0], 1.32, 2.08, 0.48, stone)
    b.box([0, 2.83, 0], 1.58, 0.28, 0.65, '#898578')
    for (const side of [-1, 1]) b.box([0, 1.75, side * 0.242], 0.88, 1.76, 0.02, '#514f48')
  }
}

export function lotusGate(site: Work) {
  const { b } = site
  for (const side of [-1, 1]) {
    const x = side * 6.08
    b.box([x, 1.99, 0], 5.4, 4.16, 0.75, '#eae6d7')
    // Photo plaster and glazed tiles on the lotus-garden gate, keeping the original massing.
    if (site.loop) {
      b.quad(
        [x - 2.7, 0.0, 0.39],
        [x + 2.7, 0.0, 0.39],
        [x + 2.7, 4.07, 0.39],
        [x - 2.7, 4.07, 0.39],
        '#f3efe4',
        site.loop.plaster,
        0,
        0,
        2.2,
        1.6,
      )
      b.quad(
        [x - 2.7, 0.0, -0.39],
        [x - 2.7, 4.07, -0.39],
        [x + 2.7, 4.07, -0.39],
        [x + 2.7, 0.0, -0.39],
        '#f3efe4',
        site.loop.plaster,
        0,
        0,
        2.2,
        1.6,
      )
    }
    b.box([x, 0.33, 0], 5.5, 0.75, 0.94, '#88897f')
    b.box([x, 4.24, 0], 5.8, 0.43, 1.54, tile)
    if (site.loop)
      b.quad(
        [x - 2.9, 4.46, 0.78],
        [x + 2.9, 4.46, 0.78],
        [x + 2.9, 4.46, -0.78],
        [x - 2.9, 4.46, -0.78],
        '#d7dde4',
        site.loop.temple,
        atlas.tr[0],
        atlas.tr[1],
        atlas.tr[2],
        atlas.tr[3],
      )
    b.box([x, 4.58, 0], 5.85, 0.32, 0.68, '#657381')
    b.box([x, 2.38, 0], 2.25, 1.84, 0.86, dark)
    for (let k = -3; k <= 3; k++) b.box([x + k * 0.3, 2.38, 0], 0.084, 1.84, 0.96, red)
    for (const z of [-1.2, 1.2]) {
      b.box([side * 3.31, 0.31, z], 0.82, 0.75, 0.82, stone)
      band(b, 0.68, 4.72, 0.32, 0.27, red, 8, side * 3.31, z)
      b.box([side * 3.31, 5.08, z], 0.89, 0.24, 0.82, gold)
      b.beam([side * 3.31, 3.41, z], [side * 1.74, 4.84, z], 0.28, red)
      lantern(site, [side * 2.35, 4.08, z * 1.43], 0.29)
    }
    b.box([0, 5.08, side * 1.24], 8.42, 0.91, 0.44, red)
    b.box([0, 4.73, side * 1.59], 4.68, 1.31, 0.23, dark)
    plaque(site, '曲院风荷', [0, 4.73, side * 1.731], 4.47, side)
  }
  eaves(site, { y: 5.6, radius: 5.22, depth: 2.68, neck: 3.55, high: 0, rise: 2.38, lift: 1.05 })
}

// The central arch of Duanqiao spans 6.1 m. The longer mapped crossing
// includes both gently sloping approaches. Give the soffit a real open arch.
export function stoneBridge(
  b: Batch,
  length: number,
  width: number,
  span: number,
  drivable = false,
  loop?: { deck: import('three').Material; masonry?: import('three').Material },
) {
  const r = span / 2
  const half = length / 2
  const w = width / 2
  // Gushan Road is drawn by the street network at -0.025 m. Keep its
  // seven-metre driving surface exposed, with no collision-height mismatch.
  const peak = drivable ? 0 : Math.min(length * 0.095, 1.05 + span * 0.305)
  const deck = (x: number) => (drivable ? -0.07 : 0.06 + peak * Math.cos((x * Math.PI) / length))
  const n = Math.ceil(length / 2.6)
  for (let j = 0; j < n; j++) {
    const x = (j / n - 0.5) * length,
      q = ((j + 1) / n - 0.5) * length
    const a = deck(x),
      h = deck(q)
    b.quad(
      [x, a, -w],
      [x, a, w],
      [q, h, w],
      [q, h, -w],
      j % 2 ? '#aaa99d' : '#a6a497',
      loop?.deck,
      0,
      0,
      1,
      1,
    )
    for (const side of [-1, 1]) {
      const z = (w + 0.065) * side
      const p: XYZ = [x, a, z],
        v: XYZ = [q, h, z]
      b.quad(p, v, raised(v, -0.32), raised(p, -0.32), '#d8d5c8', loop?.masonry, ...atlas.tl)
      b.box(raised(p, 0.57), 0.27, 1.26, 0.27, '#dedacd')
      if (j % 2 === 0) b.box(raised(p, 1.24), 0.32, 0.17, 0.32, stone)
      // Leave room for the bend towards Gushan at the east end.
      if (drivable && side === 1 && j === n - 1) continue
      for (const dy of [0.17, 0.94]) b.beam(raised(p, dy), raised(v, dy), 0.16, stone)
      b.quad(raised(p, 0.25), raised(v, 0.25), raised(v, 0.81), raised(p, 0.81), '#b8b7ad')
    }
  }
  for (let i = 0; i < 20; i++) {
    const edge = (step: number, z: number, offset = 0): XYZ => {
      const t = (step * Math.PI) / 20
      return [(r + offset) * Math.cos(t), -1.87 + (peak + 0.88 + offset) * Math.sin(t), z]
    }
    b.quad(edge(i, w), edge(i + 1, w), edge(i + 1, -w), edge(i, -w), '#494b44')
    for (const side of [-1, 1]) {
      const z = side * w
      const p = edge(i, z, 0.43),
        q = edge(i + 1, z, 0.43)
      b.quad(edge(i, z), edge(i + 1, z), q, p, i % 2 ? '#c5c1b4' : '#e0dccc', loop?.masonry, ...atlas.tl)
      b.quad(p, q, [q[0], deck(q[0]) - 0.2, z], [p[0], deck(p[0]) - 0.2, z], '#8f8f83')
    }
  }
  for (const sign of [-1, 1]) {
    for (const side of [-1, 1]) {
      const z = side * w
      const count = Math.ceil((half - r) / 2.45)
      for (let i = 0; i < count; i++) {
        const at = (k: number) => sign * (r + 0.43 + ((half - r - 0.43) * k) / count)
        const x = at(i),
          q = at(i + 1)
        b.quad(
          [x, -1.87, z],
          [q, -1.87, z],
          [q, deck(q) - 0.21, z],
          [x, deck(x) - 0.21, z],
          '#5a6157',
          undefined,
          0,
          0,
          1,
          1,
          i % 2 ? '#a6a698' : '#adac9f',
        )
        const out = z + 0.022 * side
        for (let y = -1.28; y < Math.min(deck(x), deck(q)) - 0.34; y += 0.41) {
          b.quad([x, y, out], [q, y, out], [q, y + 0.029, out], [x, y + 0.029, out], '#68685e')
        }
      }
    }
  }
}

// Local X follows the bridge. The red rails of Shuangtou Bridge contrast with
// the low, unrailed stone walk leading out to Jixian Pavilion.
export function walkway(b: Batch, length: number, wood: boolean) {
  const w = wood ? 1.35 : 1.72
  const color = wood ? '#995131' : stone
  b.box([0, -0.06, 0], length + 0.61, 0.36, w * 2, color)
  const n = Math.max(1, Math.ceil(length / 3.3))
  for (let i = 0; i <= n; i++) {
    const x = length * (i / n - 0.5)
    for (const side of [-1, 1]) {
      b.box([x, -1, w * side * 0.77], 0.28, 1.87, 0.3, wood ? dark : '#686661')
      if (wood) b.box([x, 0.62, w * side], 0.12, 1.09, 0.12, red)
    }
  }
  if (wood)
    for (const side of [-1, 1]) {
      for (const h of [0.55, 1.08]) b.box([0, h, w * side], length + 0.05, 0.115, 0.135, red)
    }
}
