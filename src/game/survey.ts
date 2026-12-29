import type { Point, RoadSample } from './circuit.ts'

// The baked B-spline follows distance along the 3D road, including the
// elevation change. Heading stays unit length in the horizontal plane.
function roadSamples(size: number, knots: number[][]): RoadSample[] {
  const n = knots.length
  const step = size / n
  const samples: RoadSample[] = []
  for (let i = 0; i < size; i++) {
    const q = i / step
    const j = Math.floor(q)
    const t = q - j
    const u = 1 - t
    const a = knots[(j + n - 1) % n]
    const b = knots[j]
    const c = knots[(j + 1) % n]
    const d = knots[(j + 2) % n]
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
      apron: a.length > 5 ? Math.max(0, read(5) / 10000) : 0,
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
  applyVerticalCurvature(samples, 1)
  return samples
}

// Change of slope angle per metre. Positive at the bottom of a dip.
// Average across 18 m, including the samples either side of the lap seam.
export function applyVerticalCurvature(samples: RoadSample[], step: number) {
  const n = samples.length
  const span = Math.round(9 / step)
  for (let i = 0; i < n; i++) {
    const a = samples[(i + n - span) % n]
    const b = samples[(i + span) % n]
    samples[i].vertical = (Math.atan(b.grade) - Math.atan(a.grade)) / (2 * span * step)
  }
}

// The forward vector is in projected east/north metres. The game frame
// faces -Z on the line. Return east/south for a north-up map and reuse
// that exact inverse for the terrain below each wheel and tree.
export function surveyRoad(
  {
    length,
    knots,
    frame,
    terrain,
  }: { length: number; knots: number[][]; frame: readonly number[]; terrain: number[][] },
  units: number,
) {
  const [e, n, h, fx, fy, scale, west, south, cell] = frame
  function project({ x, z }: Point) {
    return [(fy * x - fx * z) / scale, (fx * x + fy * z) / scale]
  }

  function ground(x: number, z: number) {
    const [dx, dy] = project({ x, z })
    const gx = (e - west + dx) / cell - 0.5
    const gy = (n - south - dy) / cell - 0.5
    const u = Math.max(0, Math.min(terrain[0].length - 1, gx))
    const v = Math.max(0, Math.min(terrain.length - 1, gy))
    const i = Math.min(terrain[0].length - 2, Math.floor(u))
    const j = Math.min(terrain.length - 2, Math.floor(v))
    const a = terrain[j]
    const b = terrain[j + 1]
    const low = a[i] + (a[i + 1] - a[i]) * (u - i)
    const high = b[i] + (b[i + 1] - b[i]) * (u - i)
    return (low + (high - low) * (v - j)) / units - h
  }
  return { survey: () => roadSamples(length, knots), project, ground, lapLength: length }
}
