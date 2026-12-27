import type { Avenue } from './beishan.ts'
import { type Batch, lit, paintTexture, solid, type XYZ } from './graphics.ts'

type Locate = (x: number, y: number, d?: number) => XYZ
type Shelf = (x: number, y: number, d: number, w: number, h: number, depth: number, tint: string) => void
export const historicSigns = () =>
  solid(
    paintTexture(896, 224, (ctx) => {
      ctx.textBaseline = 'middle'
      ctx.textAlign = 'center'
      for (const [i, title] of ['西 湖 博 览 会 博 物 馆', '新  新  饭  店'].entries()) {
        const y = i * 112
        ctx.fillStyle = i ? '#564239' : '#e1c7a9'
        ctx.fillRect(0, y, 896, 112)
        ctx.strokeStyle = i ? '#d8bb82' : '#b1916b'
        ctx.lineWidth = 3
        ctx.strokeRect(7, y + 7, 882, 98)
        ctx.font = 'bold 72px "Kaiti SC", "STKaiti", "KaiTi", "Songti SC", serif'
        ctx.fillStyle = i ? '#f7d383' : '#543523'
        ctx.fillText(title, 448, y + 60, 835)
      }
    }),
  )

// A small surface of revolution for the five-globe lamps, columns and finials.
function moulding(
  b: Batch,
  loc: Locate,
  x: number,
  y: number,
  d: number,
  levels: number[][],
  color: string,
  n = 8,
) {
  const at = (j: number, i: number) =>
    loc(
      x + levels[j][1] * Math.cos((i * Math.PI * 2) / n),
      y + levels[j][0],
      d + levels[j][1] * Math.sin((i * Math.PI * 2) / n),
    )
  for (let i = 0; i < n; i++) {
    const tint = lit(color, 0.82 + 0.24 * Math.cos(((i + 0.5) * Math.PI * 2) / n))
    for (let j = 1; j < levels.length; j++)
      b.quad(at(j - 1, i), at(j - 1, i + 1), at(j, i + 1), at(j, i), tint)
  }
}

// Industrial Hall of the first West Lake Expo. The bevels and reveals have
// independent depths so the jambs occlude the bronze doors in a drive-by.
export function expoWall(
  b: Batch,
  mat: Avenue,
  signs: ReturnType<typeof historicSigns>,
  loc: Locate,
  shelf: Shelf,
  len: number,
  h: number,
  front: boolean,
) {
  const c = len / 2
  const cream = '#f1d6b4',
    sandstone = '#d99c74',
    umber = '#ad6a44'
  const panel = (
    x: number,
    w: number,
    y: number,
    top: number,
    d: number,
    glass = false,
    tint = '#fff8ef',
  ) => {
    const v = glass ? 0.005 : 0.505
    b.quad(
      loc(x - w / 2, y, d),
      loc(x + w / 2, y, d),
      loc(x + w / 2, top, d),
      loc(x - w / 2, top, d),
      lit(tint, 0.73),
      mat.expo,
      0.008,
      v,
      0.493,
      v + 0.488,
      tint,
    )
  }
  const step = len / Math.ceil(len / 5.5)
  for (let i = 0; i < Math.ceil(len / 5.5); i++) {
    const mid = (i + 0.5) * step
    panel(mid, step, -0.18, h, 0)
    // The dark ribbon of high glazing sits behind both low side wings.
    b.quad(
      loc(i * step, h - 1.87, 0.014),
      loc((i + 1) * step, h - 1.87, 0.014),
      loc((i + 1) * step, h - 0.19, 0.014),
      loc(i * step, h - 0.19, 0.014),
      '#bcada1',
      mat.expo,
      0.04,
      0.173,
      0.47,
      0.405,
    )
    if (front && Math.abs(mid - c) < 6.5) continue
    panel(mid, step, 0, 5.88, 0.41, true)
    shelf(mid, 0.24, 0.35, step, 0.58, 0.51, '#995d41')
    shelf(mid, 5.88, 0.24, step, 0.35, 0.61, sandstone)
    shelf(mid, 6.11, 0.27, step, 0.13, 0.74, cream)
    shelf(mid, 5.39, 0.42, step, 0.073, 0.13, cream)
  }
  shelf(c, h - 0.09, 0.036, len + 0.38, 0.22, 0.51, '#524237')
  shelf(c, h, 0.062, len + 0.49, 0.085, 0.63, '#897563')
  if (!front) return
  // A shallow curved wing on either side returns to a projecting pier.
  for (const side of [-1, 1]) {
    const point = (t: number, y: number) =>
      loc(c + side * (4.63 + t * 4.36), y, 0.982 - 0.69 * Math.sin(t * 2.31))
    for (let k = 0; k < 10; k++) {
      const t = k / 10,
        u = (k + 1) / 10
      const height = (v: number) => 6.04 + 1.015 * (2 * v - 1) ** 2
      const p = point(t, height(t)),
        q = point(u, height(u))
      b.quad(
        point(t, -0.12),
        point(u, -0.12),
        q,
        p,
        '#dcc7ba',
        mat.expo,
        0.008 + t * 0.48,
        0.506,
        0.008 + u * 0.48,
        0.993,
        '#fffdf6',
      )
      b.beam(p, q, 0.19, sandstone)
      b.beam(point(t, height(t) - 0.51), point(u, height(u) - 0.51), 0.084, cream)
    }
    const pier = c + side * 9.75
    shelf(pier, 3.48, 0.4, 1.95, 7.18, 1.12, sandstone)
    panel(pier, 1.94, 0.1, 7.02, 0.97)
    shelf(pier, 7.02, 0.53, 2.12, 0.18, 1.16, cream)
    for (const x of [pier, c + side * 6.77, c + side * 3.86]) {
      const d = x === pier ? 0.985 : x === c + side * 3.86 ? 1.063 : 0.408
      const w = x === pier ? 1.18 : 0.79
      b.quad(
        loc(x - w / 2, 1.46, d),
        loc(x + w / 2, 1.46, d),
        loc(x + w / 2, 4.24, d),
        loc(x - w / 2, 4.24, d),
        '#fff6eb',
        mat.expo,
        0.034,
        0.053,
        0.149,
        0.468,
      )
      shelf(x, 1.44, d, w + 0.116, 0.095, 0.172, cream)
    }
    shelf(c + side * 3.72, 4.33, 0.49, 2.12, 8.83, 1.023, sandstone)
    panel(c + side * 3.72, 2.12, 0.05, 8.59, 1.015)
    for (let k = 0; k < 5; k++) {
      const x = c + side * (3.57 + k * 0.144)
      shelf(x, 6.18, 1.06, 0.076, 1.66, 0.11, cream)
    }
    for (const [x, y, r] of [
      [pier, 7.02, 0.57],
      [c + side * 4.48, 8.78, 0.32],
    ]) {
      for (let k = 0; k < 4; k++) {
        const width = r * (1 - k * 0.19)
        shelf(x, y - 0.16 * k, 1.08, width * 2, 0.126, 0.2, cream)
      }
    }
  }
  // Clipped corners of the opening, three nested ochre surrounds.
  const sill = 0.54
  const frame = (inset: number, d: number) => [
    loc(c - 2.11 - inset, sill, d),
    loc(c - 2.11 - inset, 4.49 + 0.37 * inset, d),
    loc(c - 1.24 - 0.37 * inset, 5.53 + inset, d),
    loc(c + 1.24 + 0.37 * inset, 5.53 + inset, d),
    loc(c + 2.11 + inset, 4.49 + 0.37 * inset, d),
    loc(c + 2.11 + inset, sill, d),
  ]
  const p = frame(0, 0.084)
  b.quad(p[0], p[5], p[4], p[1], '#e4d4c8', mat.expo, 0.502, 0.504, 0.997, 0.881)
  b.quad(
    p[1],
    p[4],
    p[3],
    p[2],
    '#ffeee7',
    mat.expo,
    0.502,
    0.881,
    0.997,
    0.995,
    '#eedfd0',
    0.893,
    0.608,
  )
  let last = p
  for (const [i, [a, d]] of [
    [0, 0.39],
    [0.178, 0.39],
    [0.178, 0.735],
    [0.372, 0.735],
    [0.372, 1.04],
    [0.564, 1.04],
  ].entries()) {
    const f = frame(a, d)
    for (let k = 0; k < 5; k++) b.quad(last[k], last[k + 1], f[k + 1], f[k], i % 2 ? sandstone : umber)
    last = f
  }
  for (let k = 1; k < 4; k++) {
    const a = last[k],
      q = last[k + 1]
    b.quad(a, q, [q[0], 6.34, q[2]], [a[0], 6.34, a[2]], sandstone)
  }
  shelf(c, 7.534, 0.51, 5.38, 2.43, 1.051, sandstone)
  panel(c, 5.39, 6.33, 8.74, 1.047)
  shelf(c, 7.03, 1.065, 5.7, 1.08, 0.147, cream)
  b.quad(
    loc(c - 2.76, 6.56, 1.144),
    loc(c + 2.76, 6.56, 1.144),
    loc(c + 2.76, 7.5, 1.144),
    loc(c - 2.76, 7.5, 1.144),
    '#fff8e9',
    signs,
    0,
    0.505,
    1,
    0.995,
  )
  shelf(c, 7.94, 0.59, 9.77, 0.153, 1.12, cream)
  shelf(c, 8.74, 0.54, 9.57, 0.117, 1.19, umber)
  for (let i = 0; i < 5; i++)
    for (const sign of [-1, 1]) {
      const r = 1.14 - 0.18 * i,
        y = 8.54 - 0.146 * i
      b.beam(loc(c, y, 1.15), loc(c + sign * r, y + r * 0.39, 1.15), 0.107, cream)
    }
  for (let k = 0; k < 4; k++)
    shelf(c, 0.174 + k * 0.104, 0.965 - k * 0.131, 7.26, 0.147, 2.025 - k * 0.26, '#b7a799')
  for (const side of [-1, 1]) {
    const x = c + side * 3.43
    shelf(x, 0.57, 1.293, 0.31, 0.83, 1.43, '#ada08c')
    shelf(x, 1.01, 1.29, 0.43, 0.115, 1.58, cream)
    for (const d of [1.11, 1.87]) shelf(x, 0.749, d, 0.48, 0.94, 0.45, '#c8b79b')
    moulding(
      b,
      loc,
      x,
      1.12,
      1.78,
      [
        [0, 0.18],
        [0.16, 0.112],
        [2.17, 0.067],
        [2.24, 0.178],
        [2.44, 0.09],
        [2.58, 0.09],
      ],
      '#79654e',
    )
    for (let j = 0; j < 5; j++) {
      const u = j === 4 ? 0 : Math.cos((j * Math.PI) / 2) * 0.367,
        v = j === 4 ? 0 : Math.sin((j * Math.PI) / 2) * 0.367
      const y = j === 4 ? 4.07 : 3.8
      b.beam(loc(x, 3.46, 1.78), loc(x + u, y - 0.11, 1.78 + v), 0.059, '#4e4238')
      moulding(
        b,
        loc,
        x + u,
        y,
        1.78 + v,
        [
          [-0.128, 0.02],
          [-0.077, 0.108],
          [0.04, 0.137],
          [0.117, 0.079],
          [0.14, 0],
        ],
        '#fff6d7',
      )
    }
  }
}

export function hotelFront(
  b: Batch,
  loc: Locate,
  shelf: Shelf,
  signs: ReturnType<typeof historicSigns>,
  len: number,
  h: number,
) {
  const c = len / 2
  const chalk = '#ece1ce',
    eave = '#b7a788'
  for (const y of [4.38, 8.41, h - 0.18]) {
    shelf(c, y - 0.057, 0.47, len + 0.1, 0.216, 1.32, chalk)
    shelf(c, y - 0.287, 0.477, len, 0.132, 1.11, eave)
    for (let j = 0; j < 2; j++) shelf(c, y + 0.81 + j * 0.086, 1.08, len + 0.12, 0.065, 0.102, chalk)
    for (let i = 0; i < 152; i++) {
      const x = ((i + 0.5) * len) / 152
      b.quad(
        loc(x - 0.035, y, 1.071),
        loc(x + 0.035, y, 1.071),
        loc(x + 0.035, y + 0.81, 1.071),
        loc(x - 0.035, y + 0.81, 1.071),
        i % 4 ? eave : chalk,
      )
    }
  }
  for (let i = 0; i <= 12; i++) {
    const x = (i * len) / 12
    for (const y of [0.36, 4.44, 8.53]) {
      moulding(
        b,
        loc,
        x,
        y,
        0.784,
        [
          [0, 0.267],
          [0.21, 0.245],
          [0.27, 0.163],
          [3.34, 0.138],
          [3.47, 0.248],
          [3.65, 0.266],
        ],
        chalk,
      )
      shelf(x, y + 3.65, 0.804, 0.632, 0.14, 0.57, eave)
    }
  }
  shelf(c, 3.86, 1.233, 5.81, 0.995, 0.24, eave)
  b.quad(
    loc(c - 2.82, 3.426, 1.363),
    loc(c + 2.82, 3.426, 1.363),
    loc(c + 2.82, 4.29, 1.363),
    loc(c - 2.82, 4.29, 1.363),
    '#fffbea',
    signs,
    0,
    0.005,
    1,
    0.495,
  )
  for (const side of [-1, 1]) {
    const x = c + side * (c - 2.07)
    moulding(
      b,
      loc,
      x,
      h,
      -1.4,
      [
        [0, 1.82],
        [1.73, 1.82],
        [1.84, 2.03],
      ],
      chalk,
      12,
    )
    moulding(
      b,
      loc,
      x,
      h,
      -1.4,
      [
        [1.84, 2.03],
        [2.61, 1.81],
        [3.14, 1.45],
        [3.59, 0.79],
        [3.67, 0.18],
        [4.24, 0.077],
        [4.39, 0.193],
        [4.69, 0],
      ],
      '#675951',
      12,
    )
  }
}
