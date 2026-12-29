import { axleBank, crossHeight } from './cross-section.ts'
import { grandPrixLayouts, type Verge } from './grand-prix.ts'
import { hangzhou, hangzhouElevation } from './hangzhou-course.ts'
import { nordschleife } from './nordschleife.ts'
import {
  fjordProfile,
  lakeProfile,
  originalRoutes,
  silverFirProfile,
  skywingBank,
  skywingProfile,
  type Theme,
  yunfengProfile,
} from './original-routes.ts'
import { ringVerge, ringWall } from './ring-verges.ts'
import { applyVerticalCurvature, type surveyRoad } from './survey.ts'
import { applyElevation, hillside } from './terrain.ts'

// World coordinates are metres. At the grid the car faces -Z and its right is +X.
export type Point = { x: number; z: number }
export type Sample = Point & {
  tx: number
  tz: number
  bend: number
  height?: number
  grade?: number
  bank?: number
  halfWidth?: number
  apron?: number
  vertical?: number
}
export type RoadSample = Sample & { height: number; grade: number }
type Corner = readonly [x: number, z: number, radius: number]
type Series = 'original' | 'f1' | 'ring' | 'city'
type Layout = {
  name: string
  difficulty: string
  series?: Series
  theme?: Theme
  country?: string
  lapLength?: number
  elevation?: readonly (readonly [distance: number, height: number])[]
  banking?: (distance: number) => number
  splits?: readonly [number, number]
  verge?: (s: number, side: number, base: Verge) => Verge
} & ({ points: readonly Corner[] } | ReturnType<typeof surveyRoad>)

export const layouts: Layout[] = [
  {
    name: '云峰国际赛道',
    difficulty: '标准',
    elevation: yunfengProfile,
    points: [
      [0, 0, 0],
      [0, -275, 100],
      [305, -275, 88],
      [438, -107, 73],
      [231, 21, 64],
      [312, 155, 73],
      [529, 107, 86],
      [462, 347, 86],
      [0, 278, 130],
    ],
  },
  {
    name: '飞翼高速环道',
    difficulty: '入门',
    elevation: skywingProfile,
    banking: skywingBank,
    points: [
      [0, 0, 0],
      [0, -283, 140],
      [355, -125, 149],
      [355, 159, 134],
      [0, 290, 148],
    ],
  },
  {
    name: '银杉挑战赛道',
    difficulty: '进阶',
    elevation: silverFirProfile,
    points: [
      [0, 0, 0],
      [0, -242, 75],
      [215, -242, 63],
      [188, -98, 49],
      [340, -95, 54],
      [461, -275, 48],
      [605, -121, 76],
      [440, 68, 60],
      [537, 255, 51],
      [328, 324, 66],
      [158, 115, 50],
      [0, 289, 62],
    ],
  },
  ...grandPrixLayouts,
  nordschleife,
  ...originalRoutes,
  hangzhou,
]

export const asphaltEdge = 7.8
export const barrier = 11.4
export const grid = -47.6
// Scene construction and broadcast sight lines use the same track distances.
export const gantryDistances = (length: number) => [1, ...[1, 2, 3].map((i) => length * i * 0.247)]
export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
export const wrap = (v: number, length: number) => v - Math.floor(v / length) * length
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export const smooth = (n: number, target: number, rate: number, dt: number) =>
  mix(n, target, 1 - Math.exp(-rate * dt))

// Positive when gravity slows the car on a climb. Grade is rise over run.
export function slopeAcceleration(grade: number) {
  return grade ? (9.81 * grade) / Math.hypot(1, grade) : 0
}

function direction(a: Point, b: Point) {
  const length = Math.hypot(b.x - a.x, b.z - a.z)
  return { x: (b.x - a.x) / length, z: (b.z - a.z) / length, length }
}

// Tangent circular arcs keep the straights straight and make every bend measurable.
function roundedPath(layout: Layout & { points: readonly Corner[] }) {
  const points = layout.points.map(([x, z, radius]) => ({ x, z, radius }))
  const path: Point[] = [points[0]]
  for (let i = 1; i < points.length; i++) {
    const p = points[i]
    const a = direction(points[i - 1], p)
    const b = direction(p, points[(i + 1) % points.length])
    const angle = Math.atan2(a.x * b.z - a.z * b.x, a.x * b.x + a.z * b.z)
    const tan = Math.tan(Math.abs(angle) / 2)
    // City fillets are fitted in pairs to the available road length by the
    // importer. Clamping them again would tighten asymmetric junctions.
    const reach =
      layout.series === 'city'
        ? p.radius * tan
        : Math.min(p.radius * tan, 0.48 * Math.min(a.length, b.length))
    const radius = (Math.sign(angle) * reach) / tan
    const cx = p.x - a.x * reach - a.z * radius
    const cz = p.z - a.z * reach + a.x * radius
    const n = Math.ceil(Math.abs(angle * radius) * 2)
    for (let j = 0; j <= n; j++) {
      const t = (angle * j) / n
      const c = Math.cos(t)
      const s = Math.sin(t)
      path.push({ x: cx + (a.z * c + a.x * s) * radius, z: cz + (a.z * s - a.x * c) * radius })
    }
  }
  path.push(points[0])
  return path
}

function standardSamples(layout: Layout & { points: readonly Corner[] }) {
  const path = roundedPath(layout)
  const cumulative = [0]
  for (let i = 1; i < path.length; i++) {
    cumulative.push(cumulative[i - 1] + direction(path[i - 1], path[i]).length)
  }
  // Match the reference centreline length without changing the aspect ratio.
  // Distances and world positions must scale together for speed and grip.
  const measured = cumulative[cumulative.length - 1]
  const length = layout.lapLength ?? measured
  const scale = length / measured
  const count = Math.ceil(length)
  const samples: RoadSample[] = []
  let segment = 1
  for (let i = 0; i < count; i++) {
    const s = (measured / count) * i
    while (s > cumulative[segment]) segment++
    const t = (s - cumulative[segment - 1]) / (cumulative[segment] - cumulative[segment - 1])
    const a = path[segment - 1]
    const b = path[segment]
    samples.push({
      x: mix(a.x, b.x, t) * scale,
      z: mix(a.z, b.z, t) * scale,
      tx: 0,
      tz: -1,
      bend: 0,
      height: 0,
      grade: 0,
    })
  }
  return { samples, length }
}

export function makeCircuit(layout: Layout, index = layouts.indexOf(layout)) {
  const { samples, length } =
    'survey' in layout ? { samples: layout.survey(), length: layout.lapLength } : standardSamples(layout)
  const count = samples.length
  const step = length / count
  const sample = (i: number) => samples[wrap(i, count)]
  for (let i = 0; i < count; i++) {
    const d = direction(sample(i - 1), sample(i + 1))
    samples[i].tx = d.x
    samples[i].tz = d.z
  }
  // The surveyed grid defines our axes. Remove the tiny direction error
  // introduced by rounding the adjacent B-spline controls to millimetres.
  if ('survey' in layout) {
    samples[0].tx = 0
    samples[0].tz = -1
  }
  for (let i = 0; i < count; i++) {
    const a = sample(i - 4)
    const b = sample(i + 4)
    samples[i].bend = Math.atan2(a.tx * b.tz - a.tz * b.tx, a.tx * b.tx + a.tz * b.tz) / (8 * step)
  }
  if (layout.elevation) {
    applyElevation(samples, step, [[0, 0], ...layout.elevation, [length, 0]])
    applyVerticalCurvature(samples, step)
  }
  if (layout.banking) {
    for (let i = 0; i < count; i++) {
      const p = samples[i]
      p.bank = layout.banking(i * step)
      // The crossfall extends onto the straight. Round-off in the
      // tangent must not turn gravity into alternating corner assists.
      if (Math.abs(p.bend) < 1e-12) p.bend = 0
    }
  }
  if (layout.theme === 'lake') applyElevation(samples, step, lakeProfile)
  if (layout.theme === 'fjord') applyElevation(samples, step, fjordProfile)
  if (layout.series === 'city') applyElevation(samples, step, hangzhouElevation)
  return sampledCircuit(layout, index, false, length, samples)
}

function sampledCircuit(
  layout: Layout,
  index: number,
  reversed: boolean,
  length: number,
  samples: RoadSample[],
  rotatedGround?: (x: number, z: number) => number,
) {
  const splits = layout.splits ?? [length / 3, (2 * length) / 3]
  const sectorEnds: readonly [number, number, number] =
    reversed && layout.splits
      ? [length - splits[1], length - splits[0], length]
      : [splits[0], splits[1], length]
  const count = samples.length
  const surveyed = 'survey' in layout
  const terrain =
    surveyed ||
    !!layout.elevation ||
    !!layout.banking ||
    layout.theme === 'lake' ||
    layout.theme === 'fjord'
  const elevated = terrain || layout.series === 'city'
  const ring = layout.series === 'ring'
  const groundAt =
    rotatedGround ??
    (terrain ? hillside(samples, layout.theme, surveyed ? layout.ground : undefined) : () => -0.06)
  const step = length / count
  const sample = (i: number) => samples[wrap(i, count)]
  function heightAt(distance: number) {
    const f = wrap(distance, length) / step
    const i = Math.floor(f)
    return mix(sample(i).height, sample(i + 1).height, f - i)
  }
  function at(distance: number, lateral = 0): RoadSample {
    const f = wrap(distance, length) / step
    const i = Math.floor(f)
    const t = f - i
    const a = sample(i)
    const b = sample(i + 1)
    const tx = mix(a.tx, b.tx, t)
    const tz = mix(a.tz, b.tz, t)
    const p: RoadSample = {
      x: mix(a.x, b.x, t) - tz * lateral,
      z: mix(a.z, b.z, t) + tx * lateral,
      tx,
      tz,
      bend: mix(a.bend, b.bend, t),
      height: mix(a.height, b.height, t),
      grade: mix(a.grade, b.grade, t),
    }
    if (a.vertical !== undefined) p.vertical = mix(a.vertical, b.vertical ?? 0, t)
    if (a.halfWidth) {
      p.halfWidth = mix(a.halfWidth, b.halfWidth ?? a.halfWidth, t)
      p.apron = mix(a.apron ?? 0, b.apron ?? 0, t)
    }
    if (a.bank !== undefined) {
      p.bank = mix(a.bank, b.bank ?? 0, t)
      if (lateral) {
        p.height += crossHeight(p, lateral)
        if (a.halfWidth) p.bank = axleBank(p, lateral)
        // Include the rise of the outer tyre as the track progressively banks.
        const rise = mix(
          crossHeight(b, lateral) - crossHeight(sample(i - 1), lateral),
          crossHeight(sample(i + 2), lateral) - crossHeight(a, lateral),
          t,
        )
        p.grade += rise / (2 * step)
      }
    }
    // The inside lane climbs the same hill over a shorter distance.
    if (lateral && (p.vertical !== undefined || p.bank !== undefined))
      p.grade /= Math.max(0.45, 1 - lateral * p.bend)
    return p
  }
  const series: Series = layout.series ?? 'original'
  const wall = ring ? ringWall : barrier
  const standardVerge = { wall, sand: false }
  const verge = layout.verge ?? (ring ? ringVerge : undefined)
  function vergeAt(distance: number, lateral: number): Verge {
    if (!verge) return standardVerge
    const sign = reversed ? -1 : 1
    return verge(wrap(distance * sign, length), lateral * sign, standardVerge)
  }
  return {
    ...layout,
    series,
    index,
    reversed,
    sectorEnds,
    length,
    step,
    samples,
    at,
    heightAt,
    groundAt,
    elevated,
    surveyed,
    project: surveyed ? layout.project : undefined,
    wall,
    vergeAt,
  }
}
export type Circuit = ReturnType<typeof makeCircuit>
export const circuits = layouts.map(makeCircuit)
const reversedCircuits = new Map<number, Circuit>()

export function circuitFor(index: number, reversed = false): Circuit {
  const forward = circuits[index] ?? circuits[0]
  if (!reversed) return forward
  const cached = reversedCircuits.get(forward.index)
  if (cached) return cached

  // Walk the same samples backwards, then rotate the world 180° so the
  // shared grid still faces -Z. Both operations flip the tangent, so it
  // keeps its original value. Only the traversal flips signed curvature.
  const samples = forward.samples.map((_, i, all) => {
    const p = all[i ? all.length - i : 0]
    const { x, z, tx, tz, bend, height, grade } = p
    const point: RoadSample = { x: -x, z: -z, tx, tz, bend: -bend, height, grade: -grade }
    if (p.vertical !== undefined) point.vertical = p.vertical
    if (p.bank !== undefined) point.bank = -p.bank
    if (p.halfWidth) {
      point.halfWidth = p.halfWidth
      point.apron = -(p.apron ?? 0)
    }
    return point
  })
  const layout = layouts[forward.index]
  let reversedLayout = layout
  if ('points' in layout) {
    const points = layout.points
      .slice(1)
      .reverse()
      .map(([x, z, radius]): Corner => [-x, -z, radius])
    points.unshift(layout.points[0])
    reversedLayout = { ...layout, points }
  }
  const reverse = sampledCircuit(reversedLayout, forward.index, true, forward.length, samples, (x, z) =>
    forward.groundAt(-x, -z),
  )
  reversedCircuits.set(forward.index, reverse)
  return reverse
}
