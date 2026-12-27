import type { Material } from 'three'
import { type Batch, lit, type Paint, paintTexture, solid, type XYZ } from './graphics.ts'
import type { Loop } from './west-lake-loop.ts'

export type Work = { b: Batch; lamp: Material; signs?: Material; leaves?: Material; loop?: Loop }

// Atlas quadrants use Three.js UVs: v = 0 is the bottom of the image.
export const atlas = {
  tl: [0.008, 0.508, 0.492, 0.992] as const,
  tr: [0.508, 0.508, 0.992, 0.992] as const,
  bl: [0.008, 0.008, 0.492, 0.492] as const,
  br: [0.508, 0.008, 0.992, 0.492] as const,
}

export const stone = '#c8c1ab'
export const red = '#aa4427'
export const dark = '#402622'
export const tile = '#394453'
export const gold = '#db9843'
export const tau = 2 * Math.PI

export const raised = ([x, y, z]: XYZ, dy: number): XYZ => [x, y + dy, z]

export const along = (a: XYZ, b: XYZ, t: number): XYZ => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
]

// Radii measured to the flat sides, so a four-sided ring fits a rectangular hall.
export function corner(i: number, y: number, x: number, z = x, sides = 8): XYZ {
  const a = ((i - 0.5) * tau) / sides
  const k = 1 / Math.cos(Math.PI / sides)
  return [k * x * Math.cos(a), y, k * z * Math.sin(a)]
}

export function band(
  b: Batch,
  y: number,
  h: number,
  bottom: number,
  top: number,
  color: Paint,
  sides = 8,
  cx = 0,
  cz = 0,
  material?: Material,
  uv: readonly [number, number, number, number] = [0, 0, 1, 1],
) {
  const point = (i: number, height: number, radius: number): XYZ => {
    const p = corner(i, height, radius, radius, sides)
    p[0] += cx
    p[2] += cz
    return p
  }
  for (let i = 0; i < sides; i++) {
    const tint = 0.75 + 0.25 * Math.cos((i * tau) / sides + 0.7)
    b.quad(
      point(i, y, bottom),
      point(i + 1, y, bottom),
      point(i + 1, y + h, top),
      point(i, y + h, top),
      lit(color, tint),
      material,
      uv[0],
      uv[1],
      uv[2],
      uv[3],
      lit(color, tint * 1.16),
    )
  }
}

export function lantern({ b, lamp }: Work, [x, y, z]: XYZ, r = 0.18) {
  band(b, y - 1.4 * r, r * 0.64, r * 0.6, r, '#a83623', 6, x, z)
  band(b, y - r * 0.76, r * 1.52, r, r, '#ff9672', 6, x, z, lamp)
  band(b, y + r * 0.76, r * 0.64, r, r * 0.6, '#b7341c', 6, x, z)
  b.box([x, y - r * 1.83, z], r * 0.29, r * 0.9, r * 0.29, gold)
}

type Roof = {
  y: number
  radius: number
  depth?: number
  neck: number
  high?: number
  rise: number
  lift: number
  octagon?: boolean
  bronze?: boolean
  ochre?: boolean
  offset?: number
  detail?: boolean
}

// A tile apron dips just inside the eave and rises towards the ridge.
// Each facet curls up more sharply at its corners than at its center.
export function eaves({ b, lamp, loop }: Work, spec: Roof) {
  const {
    y,
    radius,
    depth = radius,
    neck,
    high = neck,
    rise,
    lift,
    octagon,
    bronze,
    ochre,
    offset = 0,
    detail = true,
  } = spec
  const sides = octagon ? 8 : 4
  const lip = Math.min(0.27, lift * 0.24)
  const base = ochre ? '#ac5e24' : bronze ? '#574239' : tile
  const edge = ochre ? '#c88034' : bronze ? '#5c5348' : '#74828b'
  const n = detail ? 8 : 4
  const steps = detail ? 3 : 2
  for (let side = 0; side < sides; side++) {
    const tint = 0.76 + 0.29 * Math.cos((side * tau) / sides + 0.64)
    const a = corner(side, y, radius, depth, sides)
    const c = corner(side + 1, y, radius, depth, sides)
    const p = corner(side, y + rise, neck, high, sides)
    const q = corner(side + 1, y + rise, neck, high, sides)
    const surface = (u: number, t: number): XYZ => {
      const loc = along(along(a, c, u), along(p, q, u), t)
      const k = Math.abs(u * 2 - 1)
      loc[0] += offset
      loc[1] = y + rise * t * (0.32 + 0.68 * t) + lift * k ** 3 * (1 - t) ** 1.55
      return loc
    }
    for (let j = 0; j < n; j++) {
      const u = j / n,
        v = (j + 1) / n
      const l = surface(u, 0),
        r = surface(v, 0)
      const l1 = raised(l, -lip),
        r1 = raised(r, -lip)
      b.quad(l1, r1, r, l, edge)
      b.quad(raised(l1, -lip * 0.63), raised(r1, -lip * 0.63), r1, l1, '#eea04f', lamp)
      b.quad(
        l1,
        r1,
        raised(surface(v, 0.58), -rise * 0.55),
        raised(surface(u, 0.58), -rise * 0.55),
        dark,
      )
      // Photo glazed tiles sit on the temple atlas; keep the original colour fallback.
      const roof = loop?.temple
      const tileUv = atlas.tr
      // A pale multiplier lets the glazed-tile photo read, instead of the
      // old slate tint turning every pavilion roof into a flat dark wash.
      const enamel = roof ? (ochre ? lit('#ff9c36', 5.68) : bronze ? '#b7b1a4' : '#f3efe6') : base
      const color = lit(enamel, tint * (j % 2 ? 1 : 0.94))
      for (let k = 0; k < steps; k++) {
        const t = k / steps,
          s = (k + 1) / steps
        const a0 = surface(u, t),
          a1 = surface(u, s)
        b.quad(
          a0,
          surface(v, t),
          surface(v, s),
          a1,
          color,
          roof,
          tileUv[0],
          tileUv[1],
          tileUv[2],
          tileUv[3],
          lit(color, 1.13),
        )
        if (!j) {
          b.beam(raised(a0, lip * 0.42), raised(a1, lip * 0.42), lip * 1.16, edge)
        } else if (detail) {
          b.quad(
            raised(a0, 0.025),
            raised(surface(u + 0.015, t), 0.025),
            raised(surface(u + 0.015, s), 0.025),
            raised(a1, 0.025),
            lit(edge, tint * 0.8),
          )
        }
      }
    }
    const tip = surface(0, 0)
    const out = along(surface(0, 0.23), tip, 1.31)
    out[1] = tip[1] + 0.47 * lift
    b.beam(tip, out, lip * 1.14, edge)
    if (detail) {
      b.beam(raised(tip, -lip * 1.1), raised(out, -lip * 0.57), lip * 0.67, bronze ? gold : tile)
      b.beam(raised(tip, -lip), raised(tip, -3.1 * lip), lip * 0.22, dark)
      band(b, tip[1] - lip * 4, lip * 1.26, lip * 0.8, lip * 0.33, gold, 5, tip[0], tip[2])
    }
  }
  if (!octagon && !high) {
    b.box([offset, y + rise, 0], 2 * neck + 0.28, 0.27, 0.25, edge)
    for (const i of [-1, 1])
      b.beam(
        [offset + neck * i, y + rise, 0],
        [offset + (neck + 0.24) * i, y + rise + 0.48, 0],
        0.2,
        ochre ? gold : tile,
      )
  }
}

const names = [
  '雷峰塔',
  '断桥残雪',
  '集贤亭',
  '夕影亭',
  '曲院风荷',
  '苏堤春晓',
  '云水光中',
  '平湖秋月',
  '南屏晚钟',
  '净慈寺',
  '岳王庙',
  '忠烈祠',
  '大雄宝殿',
  '钱王祠',
  '郭庄',
] as const

// Chinese inscriptions are part of the architecture. One small atlas serves all sites.
export function signAtlas() {
  if (typeof document === 'undefined') return
  const texture = paintTexture(384, 96 * names.length, (ctx) => {
    ctx.scale(0.75, 0.75)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    for (const [i, name] of names.entries()) {
      const y = i * 128
      const pale = name === '曲院风荷' || name === '钱王祠' || name === '郭庄'
      ctx.fillStyle = pale ? '#edead7' : '#20211e'
      ctx.fillRect(0, y, 512, 128)
      ctx.fillStyle = ctx.strokeStyle = pale ? '#162730' : '#fedb83'
      ctx.lineWidth = 4
      ctx.strokeRect(7, y + 8, 498, 112)
      ctx.font = 'bold 89px STKaiti, KaiTi, serif'
      ctx.fillText(name === '岳王庙' ? '廟王岳' : name, 256, y + 68, 470)
    }
  })
  return solid(texture)
}

export function plaque(
  { b, signs }: Work,
  name: (typeof names)[number],
  [x, y, z]: XYZ,
  width: number,
  side = 1,
) {
  const v = 1 - names.indexOf(name) / names.length
  const left = x - width * 0.5 * side,
    right = x + width * 0.5 * side
  const bottom = y - width / 8,
    top = y + width / 8
  b.quad(
    [left, bottom, z],
    [right, bottom, z],
    [right, top, z],
    [left, top, z],
    signs ? '#fff' : '#282924',
    signs,
    0,
    v - 1 / names.length,
    1,
    v,
  )
}
