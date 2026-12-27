import type { Point } from '../game/circuit.ts'
import { hangzhouNearest } from '../game/hangzhou.ts'
import { type Batch, lit, type Paint, paintTexture, solid, type XYZ } from './graphics.ts'
import { atlas } from './west-lake-architecture.ts'
import type { Loop } from './west-lake-loop.ts'

// Centroids of the clipped city-data footprints in the forward world.
// Heights in the source were inferred from lot area. Keep the mapped
// perimeters, but give the theatre and campus their low-rise profiles.
const plots = [
  { x: 1330, z: -1131, height: 15.9, kind: 'theatre' },
  { x: 1349, z: -1122, height: 12.7, kind: 'wing' },
  { x: 2107, z: 68, height: 18.46, kind: 'college' },
  { x: 2020, z: 30, height: 13.5, kind: 'studios' },
] as const
export function culturalPlot(x: number, z: number) {
  return plots.find((p) => Math.abs(p.x - x) < 3 && Math.abs(p.z - z) < 3)
}

export function civicSigns() {
  return solid(
    paintTexture(768, 224, (ctx) => {
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      for (const [i, label] of ['浙 江 胜 利 剧 院', '中 国 美 术 学 院'].entries()) {
        const y = 112 * i
        ctx.fillStyle = i ? '#35484a' : '#d4cfc3'
        ctx.fillRect(0, y, 768, 112)
        ctx.font = 'bold 87px STKaiti, KaiTi, "Songti SC", serif'
        ctx.shadowColor = 'rgba(18,15,11,.78)'
        ctx.shadowOffsetX = 3
        ctx.shadowOffsetY = 5
        ctx.shadowBlur = 4
        ctx.fillStyle = i ? '#ffe6aa' : '#a83139'
        ctx.fillText(label, 384, y + 57, 736)
        ctx.shadowColor = 'transparent'
      }
    }),
  )
}

type Front = ReturnType<typeof facade>
function facade(
  b: Batch,
  loop: Loop,
  a: Point,
  q: Point,
  winding: number,
  signs: ReturnType<typeof civicSigns>,
) {
  const length = Math.hypot(q.x - a.x, q.z - a.z)
  const u = (winding * (a.x - q.x)) / length,
    v = (winding * (a.z - q.z)) / length
  const angle = Math.atan2(v, u)
  const at = (x: number, y: number, d: number): XYZ => [
    (a.x + q.x) / 2 + x * u - d * v,
    y,
    (a.z + q.z) / 2 + x * v + d * u,
  ]
  const box = (x: number, y: number, d: number, w: number, h: number, t: number, color: Paint) =>
    b.box(at(x, y, d), w, h, t, color, angle)
  function wall(
    x: number,
    y: number,
    d: number,
    w: number,
    h: number,
    uv: keyof typeof atlas,
    tint: Paint = '#f9f7ee',
    cols = 1,
    rows = 1,
  ) {
    const dx = w / cols,
      dy = h / rows
    const [l, bot, r, top] = atlas[uv]
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < cols; i++) {
        const left = x - w / 2 + i * dx,
          low = y + j * dy
        const flip = uv === 'tr' && (i + j) % 2 === 1
        b.quad(
          at(left, low, d),
          at(left + dx, low, d),
          at(left + dx, low + dy, d),
          at(left, low + dy, d),
          lit(tint, uv === 'tr' ? 0.78 : 0.86),
          loop.front,
          flip ? r : l,
          bot,
          flip ? l : r,
          top,
          tint,
        )
      }
  }
  function name(y: number, d: number, w: number, i: 0 | 1) {
    const h = w / 14
    b.quad(
      at(-w / 2, y - h, d),
      at(w / 2, y - h, d),
      at(w / 2, y + h, d),
      at(-w / 2, y + h, d),
      '#fffdf9',
      signs,
      0.003,
      i ? 0.003 : 0.503,
      0.997,
      i ? 0.497 : 0.997,
    )
  }
  return { at, box, wall, name, b, loop, length }
}

// Red projecting canopy, short pink granite columns and the deep horizontal
// reveal below the raised letters at Zhejiang Shengli Theatre.
function theatre({ at, b, box, wall, name, length, loop }: Front) {
  const w = 13.26
  const light = '#dbd5c8'
  wall(0, 0.12, 0.11, 2 * w, 15.72, 'tl', '#ececed', 6, 4)
  box(0, 15.93, 0.01, w * 2 + 0.49, 0.17, 0.66, '#4a4846')
  box(0, 15.59, 0.17, w * 2 + 0.12, 0.16, 0.39, light)
  name(12.93, 0.16, 14.1, 0)
  box(0, 6.93, 0.16, 18.1, 5.71, 0.13, '#352f2a')
  wall(0, 4.56, 0.252, 17.96, 4.74, 'tl', '#b8b4b0', 4, 1)
  for (let i = 0; i < 7; i++) box(0, 8.53 + 0.099 * i, 0.28, 16.31, 0.056, 0.097, '#5a5149')
  for (const s of [-1, 1]) {
    box(s * 4.25, 7.03, 0.34, 0.82, 5.21, 0.26, '#8b8a89')
    box(s * 4.25, 7.03, 0.49, 0.56, 4.92, 0.113, '#c3c4c9')
    box(s * 4.25, 9.17, 0.6, 0.33, 0.18, 0.29, '#2b3034')
    box(s * 13.12, 8, 0.15, 0.26, 15.78, 0.33, '#bebbac')
    // Lower adjacent shopfronts along the remainder of the same long lot.
    const extra = length / 2 - w
    const x = s * (w + extra / 2)
    wall(x, 4.1, 0.08, extra, 11.85, 'tl', '#bcafa0', 4, 3)
    for (let i = 0; i < 3; i++) wall(x, 4.74 + i * 3.69, 0.14, extra - 0.94, 2.89, 'br', '#a7aaa9', 4)
    b.quad(
      at(x - extra / 2, 0.08, 0.09),
      at(x + extra / 2, 0.08, 0.09),
      at(x + extra / 2, 4, 0.09),
      at(x - extra / 2, 4, 0.09),
      '#e9e6df',
      loop.shops,
      0.002,
      0.252,
      0.998,
      0.498,
    )
    box(x, 4.05, 0.26, extra, 0.33, 0.84, '#62584d')
  }
  box(0, 2.23, 0.17, 18, 4.49, 0.17, '#281e17')
  wall(0, 0.09, 0.266, 17.61, 3.85, 'bl', '#b8ac9a', 4)
  for (let i = 0; i < 4; i++) {
    const x = (i - 1.5) * 5.03
    for (let j = 0; j < 9; j++) {
      const point = (k: number, y: number) =>
        at(x + 0.38 * Math.cos((k * Math.PI * 2) / 9), y, 1.31 + 0.38 * Math.sin((k * Math.PI * 2) / 9))
      b.quad(
        point(j, 0.08),
        point(j + 1, 0.08),
        point(j + 1, 4.1),
        point(j, 4.1),
        lit('#af8672', 0.8 + 0.39 * Math.cos(j * 0.7)),
      )
    }
    box(x, 0.29, 1.31, 0.89, 0.48, 0.89, '#795749')
    box(x, 3.87, 1.31, 0.92, 0.34, 0.91, '#6c483b')
  }
  box(0, 4.35, 0.99, 17.86, 0.89, 2.07, '#b93e26')
  box(0, 4.84, 0.99, 17.95, 0.081, 2.11, '#6e4d39')
  for (let i = 0; i < 12; i++) box((i - 5.5) * 1.46, 4.39, 2.03, 1.447, 0.84, 0.032, '#e25835')
  for (let i = 0; i < 6; i++) box((i - 2.5) * 2.93, 3.89, 1.69, 0.65, 0.09, 0.23, '#f7ddb6')
}

function academy({ at, b, box, wall, name, loop, length }: Front) {
  const metal = '#303335',
    stone = '#d8d4c4'
  const w = length / 2
  wall(0, 0, 0.12, length, 18.41, 'br', '#b5bfc4', 14, 5)
  for (let i = 0; i <= 5; i++) box(0, 0.25 + i * 3.59, 0.25, length + 0.27, 0.48, 0.51, metal)
  // An open stair and tall white piers below the curved steel and glass
  // canopy. Green wings project forward on each side of the entrance.
  box(0, 7.23, 0.52, 19, 14.36, 0.57, '#242a28')
  wall(0, 1.38, 0.83, 14.9, 6.93, 'bl', '#cfd4ce', 3)
  wall(0, 8.37, 0.83, 14.9, 5.97, 'br', '#777b77', 4, 2)
  for (let i = 0; i < 11; i++) {
    box(0, 0.11 + i * 0.153, 10.53 - i * 0.415, 11.4, 0.156, 0.44, '#877f74')
  }
  box(0, 0.81, 3.53, 11.4, 1.61, 5.83, '#77736a')
  b.quad(
    at(-w, 0.045, 0.45),
    at(w, 0.045, 0.45),
    at(w, 0.036, 14),
    at(-w, 0.036, 14),
    '#bdbbbb',
    loop.deck,
    0,
    0,
    length / 3.1,
    4,
  )
  for (const side of [-1, 1]) {
    const wide = w - 9.16,
      mid = side * (9.16 + wide / 2)
    box(mid, 9.19, 2.16, wide, 18.43, 4.14, '#645e56')
    wall(mid, 0, 4.25, wide, 18.42, 'tr', '#aece97', 4, 4)
    wall(side * (w - 4.84), 1.17, 4.31, 8.96, 16.67, 'br', '#acb9ba', 2, 4)
    for (let j = 0; j <= 4; j++) box(side * (w - 4.84), 1.16 + j * 4.17, 4.39, 9.17, 0.27, 0.46, metal)
    box(side * 10.06, 9.21, 5.23, 2.43, 18.9, 2.3, '#414639')
    wall(side * 10.06, 0, 6.4, 2.43, 18.67, 'tr', '#a6c380', 1, 4)
    box(mid, 18.74, 2.52, wide + 0.49, 0.32, 5.4, metal)
    for (const [x, d, h] of [
      [6.3, 10.45, 15.25],
      [6.3, 4.71, 15.25],
      [8.92, 8.62, 12.6],
    ]) {
      box(x * side, h / 2, d, 0.81, h, 0.97, stone)
      box(x * side, 1.08, d, 1.33, 2.16, 1.69, '#a5a190')
      box(x * side, 2.16, d, 1.53, 0.24, 1.81, stone)
    }
    box(side * 7.69, 12.43, 8.51, 3.24, 0.62, 0.71, stone)
    box(side * 6.28, 15.12, 6.44, 0.71, 0.49, 9.81, metal)
    for (let j = 0; j < 11; j++) {
      const x = side * (7.21 + 0.34 * j)
      b.beam(at(x, 0, 11.43), at(x, 1.39, 11.43), 0.104, metal)
      b.beam(at(x, 0, 11.43), at(x + 0.34 * side, 1.34, 11.43), 0.058, metal)
    }
  }
  const roof = (x: number, z: number): XYZ => at(x, 15.99 + 1.27 * (1 - (x / 11.6) ** 2), z)
  for (let i = -6; i < 6; i++) {
    const x = i * 1.92,
      y = x + 1.92
    b.quad(roof(x, 0.17), roof(y, 0.17), roof(y, 13.46), roof(x, 13.46), i % 2 ? '#657e85' : '#768688')
    b.beam(roof(x, 0.13), roof(x, 13.57), 0.18, metal)
    for (const d of [0.16, 3.83, 6.87, 10.31, 13.57])
      b.beam(roof(x, d), roof(y, d), d > 13 ? 0.41 : 0.18, metal)
  }
  box(0, 13.16, 10.53, 12.1, 1.93, 0.32, metal)
  name(13.16, 10.73, 11.92, 1)
}

export function civicFront(
  b: Batch,
  loop: Loop,
  plot: NonNullable<ReturnType<typeof culturalPlot>>,
  signs: ReturnType<typeof civicSigns>,
  a: Point,
  q: Point,
  winding: number,
) {
  const front = facade(b, loop, a, q, winding, signs)
  const distance = hangzhouNearest((a.x + q.x) / 2, (a.z + q.z) / 2).distance
  if (plot.kind === 'theatre' && front.length > 52 && distance < 14) theatre(front)
  if (plot.kind === 'college' && front.length > 49 && distance < 35) academy(front)
  if (plot.kind === 'studios' && front.length > 59 && distance < 35) {
    front.wall(0, 0, 0.14, front.length, 13.5, 'br', '#b9babe', 15, 4)
    for (let i = -7; i <= 7; i++)
      front.wall((i * front.length) / 15, 0.1, 0.29, 1.59, 13.39, 'tr', '#bbceab', 1, 3)
  }
}
