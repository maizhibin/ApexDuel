import type { Point, RoadSample } from './circuit.ts'
import { ringFrame, ringKnots, ringRelief } from './nordschleife-data.ts'

export const nordschleife = {
  name: '纽博格林北环',
  series: 'ring',
  country: '德国',
  difficulty: '挑战',
  lapLength: 20832,
  survey: ringSamples,
} as const

// The baked B-spline follows distance along the 3D road, including the
// elevation change. Heading stays unit length in the horizontal plane.
function ringSamples(): RoadSample[] {
  const size = nordschleife.lapLength
  const n = ringKnots.length
  const step = size / n
  const samples: RoadSample[] = []
  for (let i = 0; i < size; i++) {
    const q = i / step
    const j = Math.floor(q)
    const t = q - j
    const u = 1 - t
    const a = ringKnots[(j + n - 1) % n]
    const b = ringKnots[j]
    const c = ringKnots[(j + 1) % n]
    const d = ringKnots[(j + 2) % n]
    const wa = u ** 3 / 6
    const wb = (4 - 6 * t * t + 3 * t ** 3) / 6
    const wc = (4 - 6 * u * u + 3 * u ** 3) / 6
    const wd = t ** 3 / 6
    const read = (k: number) => wa * a[k] + wb * b[k] + wc * c[k] + wd * d[k]
    samples.push({
      x: i ? read(0) / 1000 : 0,
      z: i ? read(1) / 1000 : 0,
      height: i ? read(2) / 1000 : 0,
      bank: read(3) / 10000,
      halfWidth: read(4) / 1000,
      apron: Math.max(0, read(5) / 10000),
      grade: 0,
      tx: 0,
      tz: -1,
      bend: 0,
    })
  }
  for (let i = 0; i < size; i++) {
    const a = samples[(i + size - 1) % size]
    const b = samples[(i + 1) % size]
    samples[i].grade = (b.height - a.height) / Math.hypot(b.x - a.x, b.z - a.z)
  }
  for (let i = 0; i < size; i++) {
    const a = samples[(i + size - 9) % size]
    const b = samples[(i + 9) % size]
    // Change of slope angle per metre. Positive at the bottom of a dip.
    samples[i].vertical = (Math.atan(b.grade) - Math.atan(a.grade)) / 18
  }
  return samples
}

// Grid east and south from T13. Share the same inverse rotation between
// the north-up map and the terrain under the road.
const [e, n, h, fx, fy, scale, west, south, cell] = ringFrame
export function ringMap({ x, z }: Point) {
  return [(fy * x - fx * z) / scale, (fx * x + fy * z) / scale]
}

export function ringGround(x: number, z: number) {
  const [dx, dy] = ringMap({ x, z })
  const gx = (e - west + dx) / cell - 0.5
  const gy = (n - south - dy) / cell - 0.5
  const u = Math.max(0, Math.min(ringRelief[0].length - 1, gx))
  const v = Math.max(0, Math.min(ringRelief.length - 1, gy))
  const i = Math.min(ringRelief[0].length - 2, Math.floor(u))
  const j = Math.min(ringRelief.length - 2, Math.floor(v))
  const a = ringRelief[j]
  const b = ringRelief[j + 1]
  const low = a[i] + (a[i + 1] - a[i]) * (u - i)
  const high = b[i] + (b[i + 1] - b[i]) * (u - i)
  return (low + (high - low) * (v - j)) / 2 - h
}
