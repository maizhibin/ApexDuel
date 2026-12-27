// Site positions, water crossings and causeway centre lines derived from
// © OpenStreetMap contributors, ODbL 1.0. See docs/HANGZHOU-DATA.md.
import { Group, LOD, type Material, type Texture } from 'three'
import { type Circuit, circuitFor, circuits, type Point } from '../game/circuit.ts'
import {
  hangzhouInWater,
  hangzhouNearest,
  hangzhouPlaces,
  hangzhouPoint,
  lakeEntrances,
} from '../game/hangzhou.ts'
import { batch, seeded, solid } from './graphics.ts'
import { signAtlas, type Work } from './west-lake-architecture.ts'
import { lotusPond, moonLantern, rowboat } from './west-lake-boats.ts'
import { guoEntrance, leifengGate, qianArch } from './west-lake-entrances.ts'
import type { Loop } from './west-lake-loop.ts'
import { baochu, leifeng } from './west-lake-pagodas.ts'
import { lotusGate, pavilion, stoneBridge, walkway } from './west-lake-shore.ts'
import { bellTower, mainHall, templeGate } from './west-lake-temples.ts'
import { gardenTree, hill, willow } from './west-lake-trees.ts'

const point = hangzhouPoint
const site = (name: string): Point => {
  const p = hangzhouPlaces.find((p) => p.name === name)
  if (!p) throw new Error(`Missing West Lake site ${name}`)
  return p
}

const path = (coords: [number, number][]) => coords.map(([lon, lat]) => point(lon, lat))
// Each pair of consecutive odd/even control points bounds one bridge.
const bai = path([
  [120.1475972, 30.2616127],
  [120.1474111, 30.2613444],
  [120.1466496, 30.2604573],
  [120.1440341, 30.257454],
  [120.1432862, 30.256574],
  [120.1402059, 30.2535121],
])
const su = path([
  [120.1308621, 30.2539615],
  [120.1312361, 30.2528974],
  [120.1313074, 30.2526652],
  [120.1318732, 30.2507598],
  [120.1319633, 30.2504644],
  [120.1333265, 30.2464797],
  [120.1333897, 30.2462731],
  [120.1347547, 30.2415626],
  [120.1348552, 30.2412334],
  [120.1362799, 30.2370809],
  [120.1364342, 30.2367575],
  [120.1386288, 30.2330775],
  [120.1387376, 30.2328327],
  [120.1397001, 30.2309416],
])
const jixian = path([
  [120.1570285, 30.2528901],
  [120.1569949, 30.252953],
  [120.1569329, 30.2530753],
])
const longBridge = path([
  [120.1502153, 30.235764],
  [120.1501646, 30.2356525],
  [120.1502335, 30.2354974],
  [120.150263, 30.235466],
  [120.1501911, 30.2353427],
  [120.1503288, 30.2350681],
  [120.1503089, 30.2348352],
])
const moons = path([
  [120.1401219, 30.2395053],
  [120.139549, 30.2397615],
  [120.1395984, 30.2391693],
])
const { guo, qian } = lakeEntrances
const jingci = point(120.144267, 30.2316039)
const daxiong = point(120.1443933, 30.2309294)
const zhonglie = point(120.1297966, 30.2551339)
const midpoint = (p: Point, q: Point) => ({ x: (p.x + q.x) / 2, z: (p.z + q.z) / 2 })
const angle = (p: Point, q: Point) => Math.atan2(q.z - p.z, q.x - p.x)
const span = (p: Point, q: Point) => Math.hypot(q.x - p.x, q.z - p.z)

// Keep the two hilltops and their views clear of generic buildings and trees.
// All placement and reservation tests use the forward world, including when
// the entire scene will be rotated about the grid for reverse play.
const reserves: [Point, number][] = [
  [guo, 13],
  [qian, 16],
  [site('雷峰塔'), 159],
  [site('保俶塔'), 145],
  [site('断桥残雪'), 23],
  [site('断桥'), 16],
  [site('集贤亭'), 34],
  [site('夕影亭'), 46],
  [site('平湖秋月'), 18],
  [site('曲院风荷'), 55],
  [site('西泠桥'), 35],
  [site('岳王庙'), 48],
  [zhonglie, 26],
  [site('南屏晚钟'), 43],
  [jingci, 39],
  [site('净慈寺'), 46],
  [point(120.1332113, 30.2461552), 18],
  [su[0], 38],
  [su[su.length - 1], 51],
]

function sightLines() {
  const city = circuits.find((c) => c.series === 'city')
  if (!city) return []
  const landmarks = [
    '保俶塔',
    '雷峰塔',
    '集贤亭',
    '夕影亭',
    '断桥',
    '岳王庙',
    '南屏晚钟',
    '曲院风荷',
    '西泠桥',
  ]
  return landmarks.flatMap((name) => {
    const p = site(name)
    const { s, distance } = hangzhouNearest(p.x, p.z)
    // Narrow windows along both approaches leave room for the avenues between them.
    const reach = distance > 150 ? 1.58 : name === '断桥' ? 1.42 : 1.18
    return [-1, 0, 1].map((side) => {
      const q = city.at(s + side * distance * reach)
      const len = span(p, q)
      return {
        x: p.x,
        z: p.z,
        tx: (q.x - p.x) / len,
        tz: (q.z - p.z) / len,
        len,
        width: distance > 150 ? 26 : name === '断桥' ? 19 : 11,
      }
    })
  })
}
let views: ReturnType<typeof sightLines> | undefined
export function westLakeReserved(x: number, z: number) {
  for (const [p, r] of reserves) if ((p.x - x) ** 2 + (p.z - z) ** 2 < r * r) return true
  views ??= sightLines()
  for (const p of views) {
    const dx = x - p.x,
      dz = z - p.z
    const d = dx * p.tx + dz * p.tz
    if (d > 0 && d < p.len && Math.abs(dx * p.tz - dz * p.tx) < p.width) return true
  }
  return false
}

type Draw = (s: Work) => void
type Placement = { angle?: number; height?: number; limit?: number; far?: Draw }
type Place = (name: string, position: Point, draw: Draw, options?: Placement) => void

function segment(
  place: Place,
  name: string,
  a: Point,
  b: Point,
  draw: (site: Work, length: number) => void,
  limit: number,
) {
  const length = span(a, b)
  place(name, midpoint(a, b), (site) => draw(site, length), {
    angle: angle(a, b),
    limit: limit + length / 2,
  })
}

function causeway(place: Place, chain: Point[], isBai: boolean) {
  const bridges = isBai
    ? ['断桥', '锦带桥']
    : ['跨虹桥', '东浦桥', '压堤桥', '望山桥', '锁澜桥', '映波桥']
  const random = seeded(isBai ? 142 : 386)
  for (let i = 0; i < chain.length - 1; i++) {
    const p = chain[i],
      q = chain[i + 1]
    if (i % 2) {
      segment(
        place,
        bridges[(i - 1) / 2],
        p,
        q,
        ({ b, loop }, length) => {
          stoneBridge(b, length, isBai ? 8.6 : 7.4, i === 1 && isBai ? 6.1 : 7.25, false, loop)
        },
        760,
      )
      continue
    }
    const distance = span(p, q)
    const at = (d: number) => ({
      x: p.x + ((q.x - p.x) * d) / distance,
      z: p.z + ((q.z - p.z) * d) / distance,
    })
    // The vehicle lanes are wider than the mapped pedestrian entrances.
    const start = i === 0 ? 23 : 0
    const end = distance - (!isBai && i === chain.length - 2 ? 26 : 0)
    const n = Math.ceil((end - start) / 172)
    for (let k = 0; k < n; k++) {
      const a = at(start + ((end - start) * k) / n),
        z = at(start + ((end - start) * (k + 1)) / n)
      const center = midpoint(a, z)
      const near = hangzhouNearest(center.x, center.z).distance < 355
      segment(
        place,
        isBai ? '白堤' : '苏堤',
        a,
        z,
        (site, length) => {
          const { b, leaves, loop } = site
          const w = isBai ? 8.62 : 7.41
          b.box([0, -0.88, 0], length + 0.29, 1.84, w, '#c4baa1')
          // Photo embankment stone on the causeway sides, keeping the original massing.
          if (loop) {
            for (const side of [-1, 1])
              b.quad(
                [-length / 2, -1.72, side * (w * 0.5 + 0.02)],
                [length / 2, -1.72, side * (w * 0.5 + 0.02)],
                [length / 2, 0.02, side * (w * 0.5 + 0.02)],
                [-length / 2, 0.02, side * (w * 0.5 + 0.02)],
                '#d4cbb8',
                loop.bank,
                0,
                0,
                length / 3.4,
                0.7,
              )
          }
          // Photo bridge stone on the causeway deck, keeping the original massing.
          if (loop)
            b.quad(
              [-length / 2, 0.05, -w * 0.5],
              [length / 2, 0.05, -w * 0.5],
              [length / 2, 0.05, w * 0.5],
              [-length / 2, 0.05, w * 0.5],
              '#e8e2d4',
              loop.deck,
              0,
              0,
              length / 4.2,
              w / 2.1,
            )
          for (const side of [-1, 1]) {
            b.box([0, 0.055, side * (w * 0.5 - 0.15)], length, 0.075, 0.3, '#ded9c3')
            const count = Math.floor(length / (near ? 11 : 16))
            for (let j = 0; j < count; j++) {
              const x = length * ((j + 0.49) / count - 0.5)
              const offset = side * (w * 0.5 + 2.03)
              const p = at(start + ((end - start) * (k + 0.5)) / n + x)
              const t = angle(a, z)
              if (hangzhouInWater(p.x - offset * Math.sin(t), p.z + offset * Math.cos(t))) continue
              if (near) {
                gardenTree(site, x + 2.31, offset, 1.7 + 0.41 * Math.cos(x))
                gardenTree(site, x - 2.2, offset, 1.42 + 0.47 * Math.sin(x))
              }
              willow(
                b,
                x,
                -0.04,
                offset,
                Math.floor(random() * 1e7),
                0.91 + 0.29 * random(),
                !!(j % 2),
                near,
                leaves,
                loop,
              )
            }
          }
        },
        805,
      )
    }
  }
}

function boats(place: Place, c: Circuit) {
  const random = seeded(819)
  const canvas = ['#c5a268', '#bec8ba', '#c78940', '#d39769']
  // Pockets of open water distributed beside the lake-facing promenades.
  for (const [s, d] of [
    [78, 41],
    [99, 105],
    [315, 57],
    [530, 68],
    [692, 94],
    [808, 74],
    [913, 32],
    [1056, 79],
    [3151, 121],
    [3236, 106],
    [3530, 38],
    [5332, 107],
    [5388, 67],
    [6880, 48],
    [6923, 141],
    [10438, 49],
    [10524, 58],
    [11182, 122],
    [11326, 87],
    [11489, 61],
    [11720, 66],
    [11935, 86],
    [12065, 33],
  ]) {
    const p = c.at(s, d)
    if (![-7, 7].every((x) => [-7, 7].every((z) => hangzhouInWater(p.x + x, p.z + z)))) continue
    const tint = canvas[Math.floor(random() * canvas.length)]
    place('手划船', p, (site) => rowboat(site, tint), {
      angle: Math.atan2(p.tz, p.tx) + 2.7 * random(),
      limit: 405,
    })
  }
}

export function westLakeLandmarks(c: Circuit, lamp: Material, trees?: Texture, loop?: Loop) {
  const root = new Group()
  root.name = 'west-lake-landmarks'
  if (c.series !== 'city') return root
  root.rotation.y = c.reversed ? Math.PI : 0
  const forward = circuitFor(c.index)
  const signs = signAtlas()
  const base = solid()
  const leaves = loop ? loop.trees : trees ? solid(trees, { alphaTest: 0.45 }) : undefined
  if (leaves) leaves.name = 'canopy'
  // Merge by material within each site, not across several kilometres. LOD
  // selection is per render camera, so a split-screen player keeps full detail.
  const place: Place = (name, p, draw, { angle = 0, height = 0, limit = 660, far } = {}) => {
    const lod = new LOD()
    lod.name = name
    lod.position.set(p.x, height, p.z)
    lod.rotation.y = -angle
    const level = (fn: Draw, distance: number) => {
      const mesh = new Group()
      const b = batch(base)
      fn({ b, lamp, signs, leaves, loop })
      b.addTo(mesh)
      lod.addLevel(mesh, distance)
    }
    level(draw, 0)
    if (far) level(far, loop?.compact ? 291 : 410)
    lod.addLevel(new Group(), limit)
    root.add(lod)
  }
  const facing = (p: Point) => {
    const q = forward.at(hangzhouNearest(p.x, p.z).s)
    return Math.atan2(q.tz, q.tx)
  }
  const tower = (name: string, fn: typeof leifeng, r: number, h: number, top: number) => {
    const p = site(name)
    place(name, p, fn, { angle: facing(p), height: h, limit: 1450, far: (s) => fn(s, false) })
    place(
      name === '保俶塔' ? '宝石山' : '夕照山',
      p,
      ({ b, loop }) => hill(b, r, h, top, Math.floor(r), leaves, loop),
      {
        limit: 1450,
      },
    )
  }
  place('郭庄', guo, guoEntrance, { angle: facing(guo) + Math.PI, limit: 368 })
  place('钱王祠', qian, qianArch, { angle: facing(qian) + Math.PI, limit: 465 })
  const entrance = forward.at(6193, 44)
  place('雷峰塔山门', entrance, leifengGate, {
    angle: Math.atan2(entrance.tz, entrance.tx) + Math.PI,
    limit: 452,
  })
  tower('雷峰塔', leifeng, 149, 28, 32)
  tower('保俶塔', baochu, 135, 68, 8)
  for (const [name, p] of [
    ['净慈寺', jingci],
    ['岳王庙', site('岳王庙')],
  ] as const) {
    place(name, p, (s) => templeGate(s, name), { angle: facing(p) })
  }
  place('南屏晚钟', site('南屏晚钟'), bellTower, { angle: facing(jingci) })
  place('大雄宝殿', daxiong, (s) => mainHall(s, '大雄宝殿'), { angle: facing(jingci) })
  place('忠烈祠', zhonglie, (s) => mainHall(s, '忠烈祠'), { angle: facing(site('岳王庙')) })
  for (const name of ['集贤亭', '夕影亭', '断桥残雪', '平湖秋月'] as const) {
    const p = site(name)
    place(name, p, (s) => pavilion(s, name), { angle: facing(p) })
  }
  const hall = point(120.1472627, 30.2615656)
  hall.x -= 3.1
  place('云水光中', hall, (s) => pavilion(s, '云水光中'), { angle: facing(hall) })
  const stele = point(120.1332113, 30.2461552)
  place('苏堤春晓', stele, (s) => pavilion(s, '苏堤春晓'), { angle: angle(su[6], su[7]) })
  const garden = site('曲院风荷')
  const gate = forward.at(hangzhouNearest(garden.x, garden.z).s, 28)
  place(
    '曲院风荷',
    gate,
    (s) => {
      lotusGate(s)
      s.b.box([0, -0.036, 6], 12, 0.109, 31, '#b9b5a9')
      for (const side of [-1, 1]) {
        gardenTree(s, side * 10.4, -1, 11.4)
        gardenTree(s, side * 13.7, 3, 8.6)
        for (let i = 0; i < 6; i++) gardenTree(s, side * (5.6 + i * 1.63), -2, 1.86 + 0.41 * Math.sin(i))
      }
    },
    { angle: Math.atan2(gate.tz, gate.tx) },
  )
  for (const [s, d] of [
    [697, 48],
    [662, 71],
    [10253, 115],
    [10439, 70],
    [10512, 69],
  ]) {
    const p = forward.at(s, d)
    if (hangzhouInWater(p.x, p.z))
      place('荷塘', p, ({ b, loop }) => lotusPond(b, s, loop), { limit: 208 })
  }
  const tip = site('集贤亭')
  // A low border follows the dry side of the actual water's edge. Leave
  // clear gaps for the winding bridge and the walkway out to the pavilion.
  for (const name of ['夕影亭', '集贤亭']) {
    const anchor = site(name)
    const { s, distance } = hangzhouNearest(anchor.x, anchor.z)
    place(
      '湖畔花境',
      anchor,
      (site) => {
        for (let i = -82; i < 82; i += 2.9) {
          if (name === '集贤亭' && Math.abs(i - 13) < 10) continue
          for (let d = 22; d < distance - 14; d += 3) {
            const p = forward.at(s + i, d),
              q = forward.at(s + i, d + 4)
            if (hangzhouInWater(p.x, p.z) || !hangzhouInWater(q.x, q.z)) continue
            const x = p.x - anchor.x,
              z = p.z - anchor.z
            gardenTree(site, x, z, 1.24 + 0.38 * Math.sin(i))
            if (Math.abs(i) > 48 && Math.cos(i) > 0.88)
              gardenTree(site, x, z, 7.71 + 1.53 * Math.cos(i * 3))
            break
          }
        }
      },
      { limit: 365 },
    )
  }
  const promenade = forward.at(hangzhouNearest(jixian[0].x, jixian[0].z).s, 18)
  segment(
    place,
    '集贤亭步道',
    promenade,
    jixian[0],
    (site, length) => {
      site.b.box([0, -0.051, 0], length, 0.138, 5.43, '#c0b8a7')
      // Photo flagstones on the Jixian pavilion walk, keeping the original massing.
      if (site.loop)
        site.b.quad(
          [-length / 2, 0.03, -2.7],
          [length / 2, 0.03, -2.7],
          [length / 2, 0.03, 2.7],
          [-length / 2, 0.03, 2.7],
          '#e4ddd0',
          site.loop.deck,
          0,
          0,
          length / 3.6,
          1.6,
        )
      for (const side of [-1, 1]) {
        site.b.box([0, 0.077, 2.72 * side], length, 0.23, 0.21, '#9e9486')
        for (let x = 4; x < length - 5; x += 2.73) {
          gardenTree(site, x - length / 2, side * 3.69, 1.46 + 0.48 * Math.sin(x))
        }
        for (let x = 8; x < length - 9; x += 11) {
          gardenTree(site, x - length / 2, side * 8.1, 9.81 + 1.31 * Math.cos(x))
        }
      }
    },
    365,
  )
  const walks = (points: Point[], wood: boolean) => {
    for (let i = 0; i < points.length - 1; i++)
      segment(
        place,
        wood ? '双投桥' : '集贤亭引桥',
        points[i],
        points[i + 1],
        ({ b }, length) => walkway(b, length, wood),
        523,
      )
  }
  walks([...jixian, tip], false)
  walks(longBridge, true)
  const xiying = site('夕影亭')
  const ratio = 4.04 / span(longBridge[1], xiying)
  walks(
    [
      longBridge[1],
      {
        x: xiying.x + (longBridge[1].x - xiying.x) * ratio,
        z: xiying.z + (longBridge[1].z - xiying.z) * ratio,
      },
    ],
    true,
  )
  segment(
    place,
    '西泠桥',
    point(120.1337813, 30.2542056),
    point(120.1341163, 30.2538915),
    ({ b, loop }, length) => stoneBridge(b, length, 8.5, 7.4, true, loop),
    636,
  )
  causeway(place, bai, true)
  causeway(place, su, false)
  boats(place, forward)
  place(
    '三潭印月',
    moons[0],
    (s) => {
      for (const p of moons) moonLantern(s, p.x - moons[0].x, p.z - moons[0].z)
    },
    { limit: 1075 },
  )
  return root
}
