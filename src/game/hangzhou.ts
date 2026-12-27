// West Lake, Hangzhou. © OpenStreetMap contributors, ODbL 1.0.
// See docs/HANGZHOU-DATA.md for sources, transformations and limitations.
import { circuits, type Point, wrap } from './circuit.ts'
import {
  branches,
  geoFrame,
  hangzhouLength,
  roadMarkers,
  siteMarkers,
  waterRings,
} from './hangzhou-data.ts'

export { hangzhou, hangzhouBridges } from './hangzhou-course.ts'
export { hangzhouLength } from './hangzhou-data.ts'

// Local WGS84 tangent-plane scale and the mapped Beishan Street heading.
// World +X is driver's right and -Z follows the start straight. A reverse
// start turns the entire world 180 degrees about the same finish line.
const [lon0, lat0, east, north, a, b] = geoFrame

export function hangzhouPoint(lon: number, lat: number, reversed = false): Point {
  const e = (lon - lon0) * east
  const n = (lat - lat0) * north
  const sign = reversed ? -1 : 1
  return { x: (b * e - a * n) * sign, z: (-a * e - b * n) * sign }
}

export function hangzhouGeo(x: number, z: number, reversed = false) {
  const sign = reversed ? -1 : 1
  return { lon: lon0 + ((b * x - a * z) * sign) / east, lat: lat0 + ((-a * x - b * z) * sign) / north }
}

// Approximate street-side entrances in the same forward coordinate system
// as the mapped building outlines. Both the model and the map use them.
export const lakeEntrances = {
  expo: { x: -11.43, z: -34.13 },
  guo: hangzhouPoint(120.12743064, 30.24550922),
  qian: hangzhouPoint(120.1542045, 30.24531006),
}

export function hangzhouDistance(s: number, reversed = false) {
  return wrap(reversed ? -s : s, hangzhouLength)
}

export const hangzhouRoads = roadMarkers.map(([s, name, en], i) => ({
  s,
  name,
  en,
  end: roadMarkers[i + 1]?.[0] ?? hangzhouLength,
}))

export function hangzhouRoadAt(s: number, reversed = false) {
  const d = hangzhouDistance(s, reversed)
  return hangzhouRoads.find((r) => d < r.end) ?? hangzhouRoads[0]
}

export const hangzhouPlaces = siteMarkers.map(([name, lon, lat]) => ({
  name,
  lon,
  lat,
  ...hangzhouPoint(lon, lat),
}))

// Map vertices are packed in decimetres. Rings are open, with the
// closing segment implied. Every coordinate here is for the forward layout.
function points(packed: string): Point[] {
  const v = packed.split(' ').map(Number)
  const out: Point[] = []
  for (let i = 0; i < v.length; i += 2) out.push({ x: v[i] / 10, z: v[i + 1] / 10 })
  return out
}

export const hangzhouJunctions = branches.map(([s, name, side, polyline]) => ({
  s,
  name,
  side,
  points: points(polyline),
}))
export const hangzhouWater = waterRings.map(([outer, ...holes]) => ({
  outer: points(outer),
  holes: holes.map(points),
}))

// Scanline buckets keep vegetation, scenery and boat placement inexpensive.
// Parity accounts for islands, separate ponds and water enclosed by islands.
type Edge = [Point, Point]
const buckets = new Map<number, Edge[]>()
for (const { outer, holes } of hangzhouWater) {
  for (const ring of [outer, ...holes]) {
    let p = ring[ring.length - 1]
    for (const q of ring) {
      const edge: Edge = p.z < q.z ? [p, q] : [q, p]
      p = q
      if (edge[0].z === edge[1].z) continue
      for (let row = Math.floor(edge[0].z / 32); row <= Math.floor(edge[1].z / 32); row++) {
        const list = buckets.get(row)
        if (list) list.push(edge)
        else buckets.set(row, [edge])
      }
    }
  }
}

export function hangzhouInWater(x: number, z: number) {
  let inside = false
  const edges = buckets.get(Math.floor(z / 32))
  if (!edges) return false
  for (const [p, q] of edges) {
    if (z >= p.z && z < q.z && x < p.x + ((q.x - p.x) * (z - p.z)) / (q.z - p.z)) inside = !inside
  }
  return inside
}

// Search the finished road centreline, including its rounded intersections.
const city = circuits.find((c) => c.series === 'city')
if (!city) throw new Error('Missing Hangzhou circuit')
const { samples, step } = city
const stride = 64
const anchors = samples.filter((_, i) => i % stride === 0)

export function hangzhouNearest(x: number, z: number) {
  let best = Infinity
  let index = 0
  for (const p of anchors) {
    best = Math.min(best, (x - p.x) ** 2 + (z - p.z) ** 2)
  }
  // A point in the block is at most stride metres from its first sample.
  // Visit only blocks that could beat the nearest anchor.
  const reach = (Math.sqrt(best) + stride) ** 2
  best = Infinity
  for (let j = 0; j < anchors.length; j++) {
    const p = anchors[j]
    const dx = x - p.x
    const dz = z - p.z
    if (dx * dx + dz * dz > reach) continue
    for (let i = j * stride; i < Math.min(samples.length, (j + 1) * stride); i++) {
      const u = samples[i]
      const v = samples[(i + 1) % samples.length]
      const a = v.x - u.x
      const b = v.z - u.z
      const t = Math.min(1, Math.max(0, ((x - u.x) * a + (z - u.z) * b) / (a * a + b * b)))
      const d = (u.x + t * a - x) ** 2 + (u.z + t * b - z) ** 2
      if (d < best) {
        best = d
        index = i + t
      }
    }
  }
  return { s: hangzhouDistance(index * step), distance: Math.sqrt(best) }
}
