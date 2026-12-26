// World coordinates are metres. At the grid the car faces -Z and its right is +X.
export type Point = { x: number; z: number }
export type Sample = Point & {
  tx: number
  tz: number
  bend: number
}
type Corner = readonly [x: number, z: number, radius: number]
type Layout = {
  name: string
  difficulty: string
  points: readonly Corner[]
}

export const layouts: Layout[] = [
  {
    name: '云峰国际赛道',
    difficulty: '标准',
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
]

export const asphaltEdge = 7.8
export const barrier = 11.4
export const grid = -47.6
export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
export const wrap = (v: number, length: number) => v - Math.floor(v / length) * length
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export const smooth = (n: number, target: number, rate: number, dt: number) =>
  mix(n, target, 1 - Math.exp(-rate * dt))

function direction(a: Point, b: Point) {
  const length = Math.hypot(b.x - a.x, b.z - a.z)
  return { x: (b.x - a.x) / length, z: (b.z - a.z) / length, length }
}

// Tangent circular arcs keep the straights straight and make every bend measurable.
function roundedPath(layout: Layout) {
  const points = layout.points.map(([x, z, radius]) => ({ x, z, radius }))
  const path: Point[] = [points[0]]
  for (let i = 1; i < points.length; i++) {
    const p = points[i]
    const a = direction(points[i - 1], p)
    const b = direction(p, points[(i + 1) % points.length])
    const angle = Math.atan2(a.x * b.z - a.z * b.x, a.x * b.x + a.z * b.z)
    const tan = Math.tan(Math.abs(angle) / 2)
    const reach = Math.min(p.radius * tan, 0.48 * Math.min(a.length, b.length))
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

export function makeCircuit(layout: Layout) {
  const path = roundedPath(layout)
  const cumulative = [0]
  for (let i = 1; i < path.length; i++) {
    cumulative.push(cumulative[i - 1] + direction(path[i - 1], path[i]).length)
  }
  const length = cumulative[cumulative.length - 1]
  const count = Math.ceil(length)
  const step = length / count
  const samples: Sample[] = []
  let segment = 1
  for (let i = 0; i < count; i++) {
    const s = step * i
    while (s > cumulative[segment]) segment++
    const t = (s - cumulative[segment - 1]) / (cumulative[segment] - cumulative[segment - 1])
    const a = path[segment - 1]
    const b = path[segment]
    samples.push({ x: mix(a.x, b.x, t), z: mix(a.z, b.z, t), tx: 0, tz: -1, bend: 0 })
  }
  const sample = (i: number) => samples[wrap(i, count)]
  for (let i = 0; i < count; i++) {
    const d = direction(sample(i - 1), sample(i + 1))
    samples[i].tx = d.x
    samples[i].tz = d.z
  }
  for (let i = 0; i < count; i++) {
    const a = sample(i - 4)
    const b = sample(i + 4)
    samples[i].bend = Math.atan2(a.tx * b.tz - a.tz * b.tx, a.tx * b.tx + a.tz * b.tz) / (8 * step)
  }

  function at(distance: number, lateral = 0): Sample {
    const f = wrap(distance, length) / step
    const i = Math.floor(f)
    const t = f - i
    const a = sample(i)
    const b = sample(i + 1)
    const tx = mix(a.tx, b.tx, t)
    const tz = mix(a.tz, b.tz, t)
    return {
      x: mix(a.x, b.x, t) - tz * lateral,
      z: mix(a.z, b.z, t) + tx * lateral,
      tx,
      tz,
      bend: mix(a.bend, b.bend, t),
    }
  }
  return { ...layout, length, step, samples, at }
}
export type Circuit = ReturnType<typeof makeCircuit>
export const circuits = layouts.map(makeCircuit)
