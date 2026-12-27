import { clamp, type Point } from './circuit.ts'
import { sideStreets } from './city-data.ts'

// The road mesh, route map and tyre contact use exactly the same polylines.
// Decoding and constructing the spatial index is deferred until a city visit.
export function cityPoints(packed: string) {
  const values = packed.split(' ').map(Number)
  const points: Point[] = []
  for (let i = 0; i < values.length; i += 2) {
    points.push({ x: values[i] / 10, z: values[i + 1] / 10 })
  }
  return points
}

type Segment = Point & {
  dx: number
  dz: number
  invLengthSquared: number
  halfWidth: number
  name: string
  en: string
}

const key = (i: number, j: number) => i * 4096 + j
const bin = (x: number) => Math.floor(x / 32)
function build() {
  const grid = new Map<number, Segment[]>()
  const ways = sideStreets.map(([name, en, halfWidth, data]) => {
    const points = cityPoints(data)
    for (let i = 1; i < points.length; i++) {
      const p = points[i - 1],
        q = points[i]
      const dx = q.x - p.x,
        dz = q.z - p.z
      if (!dx && !dz) continue
      const segment = {
        x: p.x,
        z: p.z,
        dx,
        dz,
        invLengthSquared: 1 / (dx * dx + dz * dz),
        halfWidth,
        name,
        en,
      }
      const margin = halfWidth + 9
      for (let u = bin(Math.min(p.x, q.x) - margin); u <= bin(Math.max(p.x, q.x) + margin); u++) {
        for (let v = bin(Math.min(p.z, q.z) - margin); v <= bin(Math.max(p.z, q.z) + margin); v++) {
          const index = key(u, v)
          const list = grid.get(index)
          if (list) list.push(segment)
          else grid.set(index, [segment])
        }
      }
    }
    return { name, en, halfWidth, points }
  })
  // Signed clearance from the union of road ribbons with rounded end caps.
  // At intersections prefer the road with more room under the wheels.
  function nearest(x: number, z: number) {
    const candidates = grid.get(key(bin(x), bin(z)))
    let edge = Infinity
    let nx = 0,
      nz = 0
    let name = '',
      en = ''
    if (candidates)
      for (const s of candidates) {
        const dx = x - s.x,
          dz = z - s.z
        const t = clamp((dx * s.dx + dz * s.dz) * s.invLengthSquared, 0, 1)
        const a = dx - s.dx * t,
          b = dz - s.dz * t
        const distance = Math.sqrt(a * a + b * b)
        if (distance - s.halfWidth >= edge) continue
        edge = distance - s.halfWidth
        nx = a / (distance || 1)
        nz = b / (distance || 1)
        name = s.name
        en = s.en
      }
    return { edge, nx, nz, name, en }
  }
  return { ways, nearest }
}
let network: ReturnType<typeof build> | undefined
export function streetNetwork() {
  network ??= build()
  return network
}
