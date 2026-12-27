import type { Group, Material } from 'three'
import type { Circuit, Sample } from '../game/circuit.ts'
import { busStops, sideStreets } from '../game/city-data.ts'
import { streetNetwork } from '../game/city-streets.ts'
import {
  hangzhouBridges,
  hangzhouJunctions,
  hangzhouNearest,
  hangzhouRoadAt,
  hangzhouRoads,
} from '../game/hangzhou.ts'
import { onBeishan } from './beishan.ts'
import { sectors } from './city-sectors.ts'
import { type Batch, paintTexture, solid, type XYZ } from './graphics.ts'
import { place } from './road.ts'
import type { Surfaces } from './surfaces.ts'

type Sign = [name: string, en: string, kind: 'road' | 'tour' | 'bus' | 'bridge' | 'metro']
const sites: [number, number, string, string][] = [
  [8, 1, '西湖风景名胜区', 'West Lake Scenic Area'],
  [562, 1, '断桥残雪', 'Broken Bridge'],
  [990, -1, '宝石流霞', 'Baoshi Hill'],
  [3006, 1, '湖滨', 'Lakeside'],
  [4075, 1, '钱王祠', 'Qianwang Temple'],
  [4340, 1, '柳浪闻莺', 'Orioles in the Willows'],
  [5100, 1, '长桥公园', 'Long Bridge Park'],
  [5850, 1, '雷峰夕照', 'Leifeng Pagoda'],
  [6160, -1, '净慈寺', 'Jingci Temple'],
  [6932, 1, '苏堤', 'Su Causeway'],
  [7540, 1, '花港观鱼', 'Flower Harbor'],
  [9560, 1, '郭庄', 'Guo Villa'],
  [10192, 1, '曲院风荷', 'Lotus Garden'],
  [10810, -1, '岳王庙', 'Yue Fei Temple'],
  [11146, 1, '孤山', 'Solitary Hill'],
]
const bridges = ['Junyuan', 'Jingxing', 'Yinxiu', 'Wolong', 'Liujin', 'Huanbi']
const streets = new Map(sideStreets.map(([name, en]) => [name, en]))
for (const road of hangzhouRoads) streets.set(road.name, road.en)
const width = 352,
  height = 112,
  cols = 4
function signAtlas(labels: Sign[]) {
  const rows = Math.ceil(labels.length / cols)
  const material = solid(
    paintTexture(width * cols, height * rows, (ctx) => {
      ctx.textBaseline = 'middle'
      ctx.textAlign = 'center'
      for (const [i, [name, latin, kind]] of labels.entries()) {
        const x = (i % cols) * width,
          y = Math.floor(i / cols) * height
        ctx.fillStyle =
          kind === 'metro'
            ? '#b42439'
            : kind === 'tour'
              ? '#754327'
              : kind === 'road'
                ? '#1260a1'
                : kind === 'bus'
                  ? '#176959'
                  : '#464e53'
        ctx.fillRect(x, y, width, height)
        ctx.lineWidth = 3
        ctx.strokeStyle = '#f2f5f7'
        ctx.beginPath()
        ctx.roundRect(x + 6, y + 6, width - 12, height - 12, 6)
        ctx.stroke()
        ctx.fillStyle = '#fcf9f0'
        ctx.font = '700 47px sans-serif'
        ctx.fillText(name, x + width / 2, y + 42, width - 32)
        ctx.font = '600 23px Arial, sans-serif'
        ctx.fillText(latin, x + width / 2, y + 84, width - 30)
      }
    }),
  )
  return (b: Batch, name: string, kind: Sign[2], a: XYZ, c: XYZ, d: XYZ, e: XYZ) => {
    const i = labels.findIndex(([n, , k]) => n === name && kind === k)
    if (i < 0) return
    const u = (i % cols) / cols,
      v = 1 - Math.floor(i / cols) / rows
    b.quad(
      a,
      c,
      d,
      e,
      '#ffffff',
      material,
      u + 0.001,
      v - 1 / rows + 0.0008,
      u + 1 / cols - 0.001,
      v - 0.0008,
    )
  }
}

function frame(b: Batch, p: Sample, x: number, y: number, w: number, h: number, sign: number) {
  const a = (dx: number, dy: number, f: number) => place(p, x + dx * sign, y + dy, f * sign)
  b.box(a(0, 0, 0.066), w + 0.072, h + 0.072, 0.117, '#586574', Math.atan2(p.tx, -p.tz))
  // Aluminium stiffening rails and clamps on the rear face.
  for (const row of [-0.3, 0.3]) {
    b.box(a(0, h * row, 0.15), w * 0.96, 0.062, 0.076, '#95a09c', Math.atan2(p.tx, -p.tz))
    for (const end of [-1, 1])
      b.box(a(w * 0.33 * end, h * row, 0.189), 0.089, 0.124, 0.064, '#79837e', Math.atan2(p.tx, -p.tz))
  }
  return [a(-w / 2, -h / 2, 0), a(w / 2, -h / 2, 0), a(w / 2, h / 2, 0), a(-w / 2, h / 2, 0)] as const
}

// Two-sided line marker on the west walk, on the approach to Pinghai Rd.
// The street geometry is simplified, so don't assign a particular exit.
function metro(b: Batch, p: Sample, plates: ReturnType<typeof signAtlas>) {
  const angle = Math.atan2(p.tx, -p.tz)
  const at = (x: number, y: number, z = 0) => place(p, 9.76 + x, y, z)
  b.box(at(0, 0.26), 0.96, 0.5, 0.53, '#6b6a66', angle)
  b.box(at(0, 1.87), 0.68, 3.35, 0.29, '#474d53', angle)
  b.box(at(0, 3.73), 2.4, 0.91, 0.26, '#383b3c', angle)
  for (const i of [-1, 1]) {
    b.box(at(i * 0.37, 1.83), 0.07, 3.51, 0.32, '#b4b4ae', angle)
    plates(
      b,
      '龙翔桥站',
      'metro',
      at(-i * 1.16, 3.34, -i * 0.14),
      at(i * 1.16, 3.34, -i * 0.14),
      at(i * 1.16, 4.12, -i * 0.14),
      at(-i * 1.16, 4.12, -i * 0.14),
    )
    b.box(at(0, 2.87, 0.15 * i), 0.61, 0.61, 0.04, '#c32740', angle)
    b.box(at(0, 2.87, 0.18 * i), 0.072, 0.37, 0.04, '#fff7ec', angle)
    b.box(at(-0.044 * i, 3.03, -0.18 * i), 0.12, 0.06, 0.04, '#fff7ec', angle)
  }
}

function shelter(
  b: Batch,
  p: Sample,
  side: number,
  label: string,
  plates: ReturnType<typeof signAtlas>,
  lamp: Material,
) {
  const x = side * 10.12
  const pt = (z: number, y: number, d = 0) => place(p, x + d * side, y, z * side)
  const angle = Math.atan2(p.tx, -p.tz)
  const rail = '#283e43'
  for (const dz of [-3.05, 1.5, 3.05]) {
    b.beam(pt(dz, 0, 0.75), pt(dz, 2.84, 0.75), 0.112, rail)
    b.beam(pt(dz, 2.84, 0.8), pt(dz, 2.84, -0.94), 0.081, rail)
  }
  b.box(pt(0, 2.935), 2.12, 0.156, 6.89, rail, angle)
  b.box(pt(0, 3.052), 2.2, 0.09, 6.95, '#629488', angle)
  b.quad(
    pt(-3.06, 2.848, -0.89),
    pt(3.06, 2.848, -0.89),
    pt(3.06, 2.848, -0.72),
    pt(-3.06, 2.848, -0.72),
    '#f9db99',
    lamp,
  )
  b.box(pt(-0.79, 0.61, 0.31), 0.51, 0.13, 3.7, '#99673f', angle)
  for (const z of [-2, 0.55]) b.box(pt(z, 0.315, 0.35), 0.355, 0.61, 0.105, '#445556', angle)
  b.box(pt(2.26, 1.506, 0.79), 0.096, 2.225, 1.41, '#e7ebe0', angle)
  for (let i = 0; i < 8; i++) {
    b.beam(
      pt(1.76, 2.4 - 0.235 * i, 0.72),
      pt(2.76, 2.4 - 0.235 * i, 0.72),
      0.045,
      i % 2 ? '#59a58f' : '#32626b',
    )
  }
  plates(
    b,
    label,
    'bus',
    pt(1.365, 1.33, 0.676),
    pt(-2.94, 1.33, 0.676),
    pt(-2.94, 2.699, 0.676),
    pt(1.365, 2.699, 0.676),
  )
  const post = side * 9.05
  b.beam(place(p, post, 0, -4.15 * side), place(p, post, 2.64, -4.15 * side), 0.085, '#376457')
  const base = { ...p, x: p.x - p.tx * 4.15 * side, z: p.z - p.tz * 4.15 * side }
  plates(b, label, 'bus', ...frame(b, base, post, 2.565, 1.87, 0.61, side))
}

// Hangzhou street blades, transit stops and brown scenic signs. Chinese and
// English coexist on the physical signs, independent of the menu language.
export function citySigns(root: Group, c: Circuit, mat: Surfaces, lamp: Material) {
  const cells = sectors(root, mat.base, 290, 236)
  const net = streetNetwork()
  const labels: Sign[] = []
  for (const [name, en] of streets)
    if (hangzhouJunctions.some((p) => p.name === name) || hangzhouRoads.some((p) => p.name === name))
      labels.push([name, en, 'road'])
  for (const [, , name, en] of sites) labels.push([name, en, 'tour'])
  for (const [i, bridge] of hangzhouBridges.entries())
    labels.push([bridge.name, `${bridges[i]} Bridge`, 'bridge'])
  for (const name of new Set(busStops.map(([k]) => k))) labels.push([name, 'HANGZHOU   •   BUS', 'bus'])
  labels.push(['龙翔桥站', 'Longxiangqiao', 'metro'])
  const plates = signAtlas(labels)
  const station = c.at(2598.5)
  metro(cells.at(station.x, station.z), station, plates)
  const clear = (s: number, side: number, limit = 3) => {
    const p = c.at(s, side * 9.63)
    return net.nearest(p.x, p.z).edge > limit && p.height < 0.12
  }
  const stops: { s: number; side: number }[] = []
  for (const [name, x, z] of busStops) {
    const { s } = hangzhouNearest(x, z)
    const p = c.at(s)
    const side = (z - p.z) * p.tx - (x - p.x) * p.tz < 0 ? -1 : 1
    if (stops.some((stop) => stop.side === side && Math.abs(stop.s - s) < 65) || !clear(s, side, 5))
      continue
    stops.push({ s, side })
    shelter(cells.at(p.x, p.z), p, side, name, plates, lamp)
  }
  const available = (s: number, side: number) =>
    clear(s, side) && !stops.some((stop) => stop.side === side && Math.abs(stop.s - s) < 10)
  for (const [s, side, name] of sites) {
    const spot = [s, s - 16, s - 32].find((t) => available(t, side))
    if (spot === undefined) continue
    const p = c.at(spot)
    const b = cells.at(p.x, p.z)
    const x = 9.74 * side
    b.beam(place(p, x), place(p, x, 3.75), 0.101, '#67767b')
    for (const sign of [-1, 1]) {
      const face = { ...p, x: p.x - p.tx * sign * 0.104, z: p.z - p.tz * sign * 0.104 }
      plates(b, name, 'tour', ...frame(b, face, x, 3.13, 3.45, 1.12, sign))
    }
  }
  // Put one pair of boards on the approach to each junction, for both
  // directions. Reserve the actual corner for the crossing and lights.
  let last = -120
  for (const j of hangzhouJunctions) {
    if (j.s - last < 95 || !streets.has(j.name)) continue
    last = j.s
    for (const sign of [-1, 1]) {
      const s = j.s - 46 * sign
      if (!available(s, sign)) continue
      const p = c.at(s)
      const b = cells.at(p.x, p.z)
      const road = hangzhouRoadAt(s)
      const x = 9.3 * sign
      b.beam(place(p, x, 0), place(p, x, 6.92), 0.185, '#919da1')
      b.beam(place(p, x, 6.78), place(p, 2.59 * sign, 6.78), 0.18, '#8c9798')
      b.beam(place(p, x, 5.8), place(p, 5.22 * sign, 6.78), 0.115, '#707e81')
      for (const h of [5.92, 7.12])
        b.beam(place(p, 3.43 * sign, 6.78), place(p, 3.43 * sign, h), 0.137, '#778286')
      // Stand the face and its backing clear of the mounting arm.
      const face = onBeishan(s, c.length) ? c.at(s - sign * 0.24) : p
      plates(b, road.name, 'road', ...frame(b, face, 4.58 * sign, 6.65, 5.21, 1.53, sign))
      if (road.name !== j.name) plates(b, j.name, 'road', ...frame(b, face, x, 3.03, 2.45, 0.74, sign))
    }
  }
  for (const j of hangzhouBridges) {
    for (const side of [-1, 1]) {
      const p = c.at(j.s - side * 40)
      const b = cells.at(p.x, p.z)
      b.beam(place(p, side * 9.98, 0), place(p, side * 9.98, 2.28), 0.12, '#777c7a')
      plates(b, j.name, 'bridge', ...frame(b, p, side * 9.98, 2.18, 2.1, 0.67, side))
    }
  }
  return cells.finish()
}
