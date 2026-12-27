// Closed streets selected from city-data.ts. © OpenStreetMap contributors,
// ODbL 1.0. The control points below use the same forward-layout decimetres.
// Each return leg follows a different road or a divided carriageway.
import { makeCircuit, type Point } from './circuit.ts'
import { cityPoints } from './city-streets.ts'

const blocks = [
  [
    '西湖大道',
    '19252 -1507 20410 -2637 21083 -3269 21733 -3894 21773 -3934 21685 -3996 21627 -3937 20329 -2709 19169 -1585',
  ],
  [
    '武林路',
    '6776 -14702 7026 -15007 7713 -14263 7747 -14202 7860 -13907 7895 -13758 7935 -13664 8164 -13165 8323 -12906 8500 -12643 8851 -12205 8874 -12089 8671 -12116 8565 -12148 8464 -12195 8176 -12368 7965 -12577 7809 -12789 7594 -13183 7445 -13526 7221 -13993 7083 -14327 6908 -14573',
  ],
  [
    '平海路',
    '19138 -13192 18689 -13585 18595 -13667 17328 -12365 17256 -12290 16714 -11744 16532 -11561 15973 -10973 15837 -10831 16848 -9826 18054 -11112 18660 -11766 19623 -12767 19292 -13057',
  ],
  ['解放路', '20934 -10234 19621 -8910 19686 -8852 20143 -9299 20988 -10174'],
  ['环城西路', '5296 -11807 4751 -12145 3624 -12818 3562 -12734 4522 -12177 5245 -11718'],
  ['开元路', '18771 -3875 19071 -4051 19434 -4356 20291 -5166 20171 -5245 19530 -5856 18144 -4503'],
]

function normal(a: Point, b: Point) {
  const dx = b.x - a.x,
    dz = b.z - a.z
  const d = Math.hypot(dx, dz)
  return { x: -dz / d, z: dx / d, length: d }
}

function route(name: string, packed: string, sign: number) {
  const path = cityPoints(packed)
  const after = (i: number) => path[(i + 1) % path.length]
  const right = path.map((p, i) => normal(p, after(i)))
  let longest = 0
  const turns = path.map((p, i): [number, number, number] => {
    const a = right[(i + path.length - 1) % path.length],
      b = right[i]
    if (b.length > right[longest].length) longest = i
    // Intersect the two offset lane centers before fitting tangent arcs.
    const lane = 1.32 / (1 + a.x * b.x + a.z * b.z)
    const angle = a.x * b.z - a.z * b.x
    const radius = Math.abs(angle) < 0.47 ? 20 : angle > 0 ? 3.7 : 7
    return [sign * (p.x + lane * (a.x + b.x)), sign * (p.z + lane * (a.z + b.z)), radius]
  })
  // The closure is halfway down a straight, never at a junction.
  const a = turns[longest],
    b = turns[(longest + 1) % turns.length]
  const points: [number, number, number][] = [
    [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0],
    ...turns.slice(longest + 1),
    ...turns.slice(0, longest + 1),
  ]
  const branch = makeCircuit({ name, points, difficulty: '' })
  for (const sample of branch.samples) sample.height = -0.025
  // Precompute the braking approach to each tight corner, including one
  // that falls just beyond the route's seam. No path search in the tick.
  const speed = Float32Array.from(branch.samples, (p) =>
    Math.sqrt(2.4 / Math.max(Math.abs(p.bend), 0.012)),
  )
  for (let i = speed.length * 2 - 1; i >= 0; i--) {
    const j = i % speed.length
    speed[j] = Math.min(speed[j], Math.sqrt(speed[(j + 1) % speed.length] ** 2 + 5.2 * branch.step))
  }
  return { ...branch, speed }
}

export type TrafficRoute = ReturnType<typeof route>
const cache = new Map<boolean, TrafficRoute[]>()
export function trafficRoutes(reversed: boolean) {
  const cached = cache.get(reversed)
  if (cached) return cached
  const routes = blocks.map(([name, path]) => route(name, path, reversed ? -1 : 1))
  cache.set(reversed, routes)
  return routes
}
