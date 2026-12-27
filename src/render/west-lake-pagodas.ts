import type { Material } from 'three'
import { type Batch, lit, type Paint, type XYZ } from './graphics.ts'
import {
  along,
  atlas,
  band,
  corner,
  dark,
  eaves,
  gold,
  plaque,
  raised,
  red,
  stone,
  tau,
  tile,
  type Work,
} from './west-lake-architecture.ts'

// Flat strips for the screen walls, window mullions and open balustrades.
// The outer gallery and its columns stand clear of the recessed glazing.
function gallery({ b, lamp, loop }: Work, y: number, r: number, h: number, detail: boolean) {
  band(b, y, h, r, r, '#6e301b', 8, 0, 0, loop?.temple, atlas.tl)
  for (let i = 0; i < 8; i++) {
    const at = (u: number, v: number, radius = r + 0.04) =>
      along(corner(i, v + y, radius), corner(i + 1, v + y, radius), u)
    const tint = 0.81 + Math.cos((i * tau) / 8) * 0.19
    for (let k = 0; k < 5; k++) {
      const u = k / 5 + 0.018,
        v = u + 0.164
      b.quad(
        at(u, 0.54),
        at(v, 0.54),
        at(v, 3.57),
        at(u, 3.57),
        lit('#ffca76', tint),
        lamp,
        0,
        0,
        1,
        1,
        '#d7945e',
      )
      if (detail) {
        for (const x of [u + 0.05, u + 0.109]) {
          b.quad(
            at(x, 0.5, r + 0.1),
            at(x + 0.01, 0.5, r + 0.1),
            at(x + 0.01, 3.65, r + 0.1),
            at(x, 3.65, r + 0.1),
            dark,
          )
        }
      }
    }
    for (let k = 0; k < 3; k++) {
      const foot = at(k / 3, 0.15, r + 1.22)
      b.beam(foot, raised(foot, 4.3), 0.35, red)
      if (loop) band(b, foot[1], 4.3, 0.2, 0.18, red, 6, foot[0], foot[2], loop.temple, atlas.tl)
      if (!detail) continue
      const head = raised(foot, 3.79)
      b.box(head, 0.63, 0.27, 0.63, gold)
      b.beam(at((k - 0.09) / 3, 4.32, r + 1.25), at((k + 0.09) / 3, 4.32, r + 1.25), 0.46, '#695046')
      b.beam(head, at(k / 3, h - 0.68, r + 3.48), 0.37, red)
    }
    const mid = at(0.5, 2.98, r + 1.31)
    if (detail) b.beam(raised(mid, 1.03), raised(mid, 0.35), 0.05, dark)
    if (detail) band(b, mid[1] - 0.36, 0.72, 0.24, 0.24, '#ff9051', 6, mid[0], mid[2], lamp)
  }
  // Photo glazed tiles and vermilion boards on the remaining gallery bands.
  band(b, y - 0.56, 0.31, r + 1.76, r + 2.4, '#5f372d', 8, 0, 0, loop?.temple, atlas.tr)
  band(b, y - 0.25, 0.31, r + 2.4, r + 2.4, '#f9ad5e', 8, 0, 0, lamp)
  band(b, y + 0.06, 0.07, r + 2.4, r, stone)
  balustrade(b, y, r + 2.13, red, detail, loop?.temple, atlas.tl)
  band(b, y + 3.84, 0.84, r + 1.64, r + 1.72, red, 8, 0, 0, loop?.temple, atlas.tl)
  band(b, y + 4.56, 0.38, r + 1.72, r + 2.99, '#5e3929', 8, 0, 0, loop?.temple, atlas.tr)
}

function balustrade(
  b: Batch,
  y: number,
  r: number,
  color: Paint,
  detail: boolean,
  map?: Material,
  uv?: readonly [number, number, number, number],
) {
  // Photo stone or vermilion on the remaining rail bands, with the old colour fallback.
  band(b, y + 1.07, 0.14, r, r, color, 8, 0, 0, map, uv)
  if (!detail) return
  band(b, y + 0.51, 0.1, r, r, color, 8, 0, 0, map, uv)
  for (let i = 0; i < 8; i++) {
    const n = Math.ceil(r * 0.54)
    for (let j = 0; j < n; j++) {
      const p = along(corner(i, y, r), corner(i + 1, y, r), j / n)
      b.beam(p, raised(p, 1.3), 0.17, color)
    }
  }
}

// The new tower encloses the ruined pagoda. Its broad two-tier stone podium
// supports five octagonal timber galleries beneath a gilded finial.
export function leifeng(site: Work, detail = true) {
  const { b, lamp } = site
  band(b, -1, 6.1, 29.1, 28.5, stone, 8, 0, 0, site.loop?.temple, atlas.bl)
  band(b, 4.5, 0.6, 29, 29, '#e9dfc4', 8, 0, 0, site.loop?.temple, atlas.bl)
  band(b, 5.1, 0, 29, 25.2, stone, 8, 0, 0, site.loop?.temple, atlas.bl)
  balustrade(b, 5.11, 28.4, stone, detail, site.loop?.temple, atlas.bl)
  // Photo carved stone on the remaining Leifeng podium bands.
  band(b, 5, 4.5, 25.5, 25.3, '#807369', 8, 0, 0, site.loop?.temple, atlas.bl)
  band(b, 9.25, 0.45, 26, 26, '#d8d1bb', 8, 0, 0, site.loop?.temple, atlas.bl)
  band(b, 9.7, 0, 26, 10, stone, 8, 0, 0, site.loop?.temple, atlas.bl)
  balustrade(b, 9.72, 25.6, stone, detail, site.loop?.temple, atlas.bl)
  for (let side = 0; side < 8; side++) {
    const a = corner(side, 5.6, 25.7),
      c = corner(side + 1, 5.6, 25.7)
    for (let i = 0; i < 5; i++) {
      const p = along(a, c, i / 5 + 0.013),
        q = along(a, c, i / 5 + 0.184)
      b.quad(p, q, raised(q, 3.29), raised(p, 3.29), '#b49060', lamp)
    }
  }
  for (let i = 0; i < 5; i++) {
    const y = 9.78 + i * 8.12
    const r = 13.5 - i * 1.56
    gallery(site, y, r, 7.1, detail)
    const last = i === 4
    eaves(site, {
      y: y + 5.68,
      radius: r + 5.42,
      neck: last ? 1.34 : r - 1.64,
      rise: last ? 7.61 : 2.71,
      lift: 1.49,
      octagon: true,
      bronze: true,
      detail,
    })
    if (detail) {
      for (let j = 0; j < 8; j++) {
        const sign = corner(j, 4.39 + y, r + 1.98)
        b.beam(raised(sign, -0.72), raised(sign, 0.35), 0.5, '#813e2d')
      }
    }
  }
  if (detail)
    for (const side of [-1, 1]) {
      b.box([0, 13.55, side * 15.6], 5.88, 1.69, 0.24, dark)
      plaque(site, '雷峰塔', [0, 13.55, side * 15.75], 5.55, side)
    }
  const spire = 55.55
  band(b, spire, 1.25, 1.7, 1.62, '#896142')
  band(b, spire + 1.2, 1.6, 2.32, 0.92, gold)
  band(b, spire + 2.75, 11, 1.08, 0.34, '#e3b360')
  for (let i = 0; i < 11; i++) {
    const y = spire + 2.4 + i * 1.03
    const r = 2.08 - i * 0.123
    band(b, y, 0.32, r * 0.66, r, '#b07e31')
    band(b, y + 0.32, 0.34, r, 0.28, '#ffd880', 8, 0, 0, lamp)
  }
  band(b, 69.05, 1.36, 0.36, 1.02, gold)
  band(b, 70.41, 1.27, 1.02, 0, '#ffedac', 8, 0, 0, lamp)
}

// The seven courses of the solid brick tower on Baoshi Hill taper more
// steeply than the open galleries opposite. Its metal crown has guy chains.
export function baochu(site: Work, detail = true) {
  const { b, lamp, loop } = site
  band(b, -1, 1.84, 6.11, 5.58, '#998978', 8, 0, 0, loop?.masonry, atlas.tl)
  band(b, 0.84, 0.48, 5.58, 4.76, stone, 8, 0, 0, loop?.temple, atlas.bl)
  let y = 1.32
  for (let i = 0; i < 7; i++) {
    const h = i ? 5.45 - i * 0.22 : 8.35
    const r = 4.57 - i * 0.445
    const lip = y + h - 1.22
    band(b, y, h - 1.1, r, r - 0.17, lit('#ab795d', 1 - i * 0.026), 8, 0, 0, loop?.masonry, atlas.tl)
    for (let side = 0; side < 8; side++) {
      const p: XYZ = corner(side, y, r)
      const q: XYZ = corner(side + 1, y, r)
      if (detail) b.beam(p, corner(side, lip, r - 0.13), 0.14, '#d8a875')
      const a = along(p, q, 0.387)
      const c = along(p, q, 0.613)
      const low = h * 0.23
      b.quad(raised(a, low), raised(c, low), raised(c, h * 0.63), raised(a, h * 0.63), '#342627')
      const peak = raised(along(a, c, 0.5), 0.72 * h)
      b.quad(raised(a, h * 0.63), raised(c, h * 0.63), peak, peak, '#342627')
    }
    band(b, lip, 0.32, r - 0.14, r + 0.22, '#734736', 8, 0, 0, loop?.temple, atlas.tr)
    band(b, lip + 0.32, 0.43, r + 0.22, r + 0.79, '#684232', 8, 0, 0, loop?.temple, atlas.tr)
    band(b, lip + 0.75, 0.18, r + 0.79, r + 0.79, '#ffcb88', 8, 0, 0, lamp)
    band(b, lip + 0.93, 0.29, r + 0.79, r - 0.54, tile, 8, 0, 0, loop?.temple, atlas.tr)
    y += h
  }
  band(b, y, 1.77, 1.89, 0.51, '#6c5952', 8, 0, 0, loop?.masonry, atlas.tl)
  band(b, y + 1.71, 44.98 - y - 1.71, 0.4, 0.04, '#77492a', 8, 0, 0, loop?.masonry, atlas.tl)
  for (let k = 0; k < 5; k++) band(b, y + 2.2 + k * 0.81, 0.27, 0.72 - k * 0.07, 0.29, gold)
  for (let i = 0; i < 8; i++) b.beam(corner(i, y - 0.29, 2.55), [0, y + 4.91, 0], 0.076, dark)
}
