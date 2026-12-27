import type { Circuit, Point, Sample } from '../game/circuit.ts'
import { terrace } from './crowd.ts'
import { ringClearings } from './ring-venue.ts'

type Zone = Point & { radius: number }
export type Stand = { point: Sample; depth: number; bays: number }
type Straight = { distance: number; side: number; stand?: Stand; flags: Sample[] }

// Insert each exclusion circle into every 24 m grid cell it touches. Tree
// placement then only queries nearby cells, even on the 20.8 km lap.
export function venueLayout({
  samples,
  length,
  at,
  country,
  series,
  vergeAt,
  groundAt,
  elevated,
  theme,
  reversed,
}: Circuit) {
  const cells = new Map<string, Zone[]>()
  function* nearby({ x, z }: Point, radius: number) {
    const x1 = Math.floor((x + radius) / 24),
      z1 = Math.floor((z + radius) / 24)
    for (let i = Math.floor((x - radius) / 24); i <= x1; i++)
      for (let j = Math.floor((z - radius) / 24); j <= z1; j++) yield `${i}:${j}`
  }
  function reserve(zone: Zone) {
    for (const key of nearby(zone, zone.radius)) {
      const bucket = cells.get(key)
      if (bucket) bucket.push(zone)
      else cells.set(key, [zone])
    }
  }
  function intersects(p: Point, radius: number) {
    for (const key of nearby(p, radius)) {
      const bucket = cells.get(key)
      if (!bucket) continue
      for (const other of bucket) {
        if ((other.x - p.x) ** 2 + (other.z - p.z) ** 2 < (radius + other.radius) ** 2) return true
      }
    }
    return false
  }
  // Circuit samples are <= 1 m apart. The extra metre covers both the gaps
  // between these disks and the backs of the safety barriers.
  for (let i = 0; i < samples.length; i += 3) {
    const { x, z } = samples[i]
    const s = (i * length) / samples.length
    const radius = Math.max(vergeAt(s, -1).wall, vergeAt(s, 1).wall) + 1
    reserve({ x, z, radius })
  }

  // Both building types fit between 13.8 and 32.2 m from the centreline.
  // A chain of overlapping disks covers their *whole* oriented footprints.
  function building(p: Sample, side: number, half: number) {
    const zones: Zone[] = []
    const segments = Math.ceil((2 * half) / 4.5)
    for (let i = 0; i <= segments; i++) {
      const along = half * ((2 * i) / segments - 1)
      const x = p.x - 23 * side * p.tz + p.tx * along
      const z = p.z + 23 * side * p.tx + p.tz * along
      const zone = { x, z, radius: 9.75 }
      if (intersects(zone, zone.radius)) return false
      zones.push(zone)
    }
    for (const zone of zones) reserve(zone)
    return true
  }
  // Build a level seating deck on a buried retaining wall. The footprint
  // includes both ends of every row so a hillside cannot swallow a tier.
  function platform(p: Sample, side: number, bays: number): Stand | undefined {
    const half = (bays * terrace.bay) / 2
    const base = p.height ?? 0
    let lowest = base - 0.06,
      highest = lowest
    if (elevated) {
      for (let s = -half; s <= half; s += terrace.bay / 4) {
        for (const d of [14.8, 18, 22, 26, 29, 31.2]) {
          const h = groundAt(p.x - p.tz * side * d + p.tx * s, p.z + p.tx * side * d + p.tz * s)
          lowest = Math.min(lowest, h)
          highest = Math.max(highest, h)
        }
      }
    }
    const height = Math.max(base, highest - 2.05)
    const depth = height - lowest + 0.35
    if (depth > 5 || height - base > 2.7 || !building(p, side, half)) return
    return { point: { ...p, height, grade: 0 }, depth, bays }
  }
  const ring = series === 'ring'
  if (ring) {
    const sign = reversed ? -1 : 1
    for (const [start, end, left, right] of ringClearings) {
      for (let s = start; s <= end; s += 9) {
        for (let d = left; d <= right; d += 10) {
          const { x, z } = at(sign * s, sign * d)
          reserve({ x, z, radius: 7.5 })
        }
      }
    }
  }
  const main = ring ? undefined : platform(at(0), -1, 14)
  const pit = !ring && building(at(-7), 1, 72)
  const wheel = country || theme ? undefined : { x: -44, z: -137, radius: 23 }
  if (wheel) {
    while (intersects(wheel, wheel.radius)) wheel.x -= 18
    reserve(wheel)
  }

  const straights: Straight[] = []
  const spacing = Math.max(162, length / 13)
  let last = 0
  for (let s = 128; !ring && s < length - 133; s += 54) {
    const standSite = s % 162 < 54
    if ([s, s - 22, s + 22].some((d) => Math.abs(at(d).bend) >= 0.003)) continue
    // Leave room for the bridge cables and an open view of the docks.
    if (theme && Math.abs(at(s).x) < 38) continue
    const side = Math.floor(s / 54) % 2 === 0 ? 1 : -1
    const flags: Sample[] = []
    for (let i = -2; i <= 2; i++) {
      const pole = at(s + 8 * i, side * 14.52)
      if (!intersects(pole, 2.07)) flags.push(pole)
    }
    const stand =
      standSite && s - last >= spacing && length - s >= spacing * 0.75
        ? platform(at(s), side, 5)
        : undefined
    if (stand) last = s
    for (const p of flags) reserve({ x: p.x, z: p.z, radius: 1.7 })
    straights.push({ distance: s, side, stand, flags })
  }
  function canPlant(p: Point, radius: number) {
    if (theme === 'lake') {
      const x = reversed ? -p.x : p.x
      if (x < radius + 28 || (Math.abs(p.z) < 345 && x + radius > 41 && x - radius < 85)) return false
    }
    // The GP rounds have their own landmarks on the grid and to turn one.
    if (!ring && country && Math.abs(p.x) < 52 + radius && p.z > -155 - radius && p.z < 48 + radius)
      return false
    return !intersects(p, radius + 1.6)
  }
  function canBuild(x: number, z: number, radius: number) {
    const sign = reversed ? -1 : 1
    return !intersects({ x: x * sign, z: z * sign }, radius + 3)
  }
  return { main, pit, wheel, straights, canPlant, canBuild }
}
