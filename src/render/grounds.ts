import type { Circuit, Point, Sample } from '../game/circuit.ts'
import { classicVenue, clearMountainSites } from './classic-scenery.ts'
import { terrace } from './crowd.ts'
import { standSites } from './gp-grounds.ts'
import type { Batch, XYZ } from './graphics.ts'
import { ringClearings } from './ring-venue.ts'
import { speedwayStands } from './skywing.ts'

type Zone = Point & { radius: number }
export type Stand = { point: Sample; depth: number; bays: number }
type Straight = { distance: number; side: number; stand?: Stand; flags: Sample[] }

// The site plan is in forward coordinates. Measure the terrain in world
// space, keeping the roof level and burying the walls below the lowest corner.
export function gpGrid({ groundAt, reversed, country }: Circuit) {
  const sign = reversed ? -1 : 1
  function pad(x0: number, x1: number, z0: number, z1: number) {
    let low = Infinity,
      high = -Infinity
    const nx = Math.ceil((x1 - x0) / 3),
      nz = Math.ceil((z1 - z0) / 3)
    for (let i = 0; i <= nx; i++) {
      for (let j = 0; j <= nz; j++) {
        const y = groundAt(sign * (x0 + ((x1 - x0) * i) / nx), sign * (z0 + ((z1 - z0) * j) / nz))
        low = Math.min(low, y)
        high = Math.max(high, y)
      }
    }
    return { bottom: low - 0.35, high }
  }
  const pit = pad(15, 33, country === '英国' ? -134 : -61, 77)
  const main = pad(-31.2, -14.8, -63, 63)
  const pitLevel = Math.max(0, pit.high - 1)
  const mainLevel = Math.max(0, main.high - 2.05)
  // Bake rotation and elevation into the existing batch. The shared material
  // still draws once, and lettering turns with its building on a reverse lap.
  function fixed(b: Batch, level = 0): Batch {
    const point = ([x, y, z]: XYZ): XYZ => [sign * x, level + y, sign * z]
    return {
      addTo: b.addTo,
      box: (p, w, h, d, color, angle = 0) =>
        b.box(point(p), w, h, d, color, angle + (reversed ? Math.PI : 0)),
      beam: (a, c, ...rest) => b.beam(point(a), point(c), ...rest),
      quad: (a, c, d, e, ...rest) => b.quad(point(a), point(c), point(d), point(e), ...rest),
    }
  }
  return {
    sign,
    pad,
    fixed,
    mainLevel,
    mainDepth: Math.max(0, mainLevel - main.bottom),
    pitLevel,
    pitDepth: Math.max(0, pitLevel - pit.bottom),
  }
}

// Insert each exclusion circle into every 24 m grid cell it touches. Tree
// placement then only queries nearby cells, even on the 20.8 km lap.
export function venueLayout(circuit: Circuit) {
  const { samples, length, at, country, series, vergeAt, groundAt, elevated, theme, reversed } = circuit
  const gp = series === 'f1' ? gpGrid(circuit) : undefined
  const direction = gp?.sign ?? 1
  const sign = reversed ? -1 : 1
  const classic = classicVenue(circuit)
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
  function building(p: Sample, side: number, half: number, gpPit = false) {
    const zones: Zone[] = []
    // The Monza straight still curves at the rear of the garages. Cover
    // the actual pit overhang (14.875–32 m) rather than the wider stands.
    const offset = (gpPit ? 24 : 23) * side
    const segments = Math.ceil((2 * half) / 4.5)
    for (let i = 0; i <= segments; i++) {
      const along = half * ((2 * i) / segments - 1)
      const x = p.x - offset * p.tz + p.tx * along
      const z = p.z + offset * p.tx + p.tz * along
      const zone = { x, z, radius: gpPit ? 9.45 : 9.75 }
      if (intersects(zone, zone.radius)) return false
      zones.push(zone)
    }
    for (const zone of zones) reserve(zone)
    return true
  }
  // Build a level seating deck on a buried retaining wall. The footprint
  // includes both ends of every row so a hillside cannot swallow a tier.
  function platform(p: Sample, side: number, bays: number, grid = false): Stand | undefined {
    const half = (bays * terrace.bay) / 2
    const point = { ...p, grade: 0 }
    if (gp || circuit.banking) point.bank = 0
    if (grid && gp) {
      if (!building(p, side, half)) return
      return { point: { ...point, height: gp.mainLevel }, depth: gp.mainDepth, bays }
    }
    const base = p.height ?? 0
    let lowest = base - 0.06,
      highest = lowest
    if (elevated) {
      for (let s = -half; s <= half; s += terrace.bay / 4) {
        for (const d of [14.8, 18, 22, 26, 29, 31.2]) {
          const h = groundAt(p.x - p.tz * side * d + p.tx * s, p.z + p.tx * side * d + p.tz * s)
          lowest = Math.min(lowest, h)
          // A bank can climb underneath the tiered seating at Spielberg.
          // Limit the cut against each step, not the first row's height
          // extrapolated all the way to the back of the building.
          const row = gp ? Math.floor((d - terrace.edge) / terrace.tread) : 0
          const rise = Math.max(0, Math.min(terrace.rows - 1, row)) * terrace.rise
          highest = Math.max(highest, h - rise)
        }
      }
    }
    const height = Math.max(base, highest - 2.05)
    const depth = height - lowest + 0.35
    if (depth > 5 || height - base > 2.7 || !building(p, side, half)) return
    return { point: { ...point, height }, depth, bays }
  }
  const ring = series === 'ring'
  if (ring) {
    for (const [start, end, left, right] of ringClearings) {
      for (let s = start; s <= end; s += 9) {
        for (let d = left; d <= right; d += 10) {
          const { x, z } = at(sign * s, sign * d)
          reserve({ x, z, radius: 7.5 })
        }
      }
    }
  }
  const main = ring ? undefined : platform(at(0), -direction, 14, true)
  const pit = gp
    ? building({ ...at(0), z: 7 * direction }, direction, 72, true)
    : !ring && building(at(-7), 1, 72)
  const wheel = country || theme ? undefined : { x: -44 * sign, z: -137 * sign, radius: 23 }
  if (wheel) {
    while (intersects(wheel, wheel.radius)) wheel.x -= 18 * sign
    reserve(wheel)
  }
  const speedway = classic?.site === 'speedway' ? speedwayStands(circuit, reserve) : []
  if (classic) clearMountainSites(circuit, reserve)

  const straights: Straight[] = []
  if (gp) {
    for (const { point, side, distance, bays } of standSites(circuit)) {
      // On steep hillsides shorten a block before giving up the site.
      for (let count = bays; count >= 3; count--) {
        const stand = platform(point, side, count)
        if (!stand) continue
        straights.push({ distance, side, stand, flags: [] })
        break
      }
    }
  }
  const spacing = Math.max(162, length / 13)
  // The timing grid always faces -Z. Away from it, keep the same
  // spectator banks, flags and tree clearings on a reverse lap.
  const straightSign = classic ? sign : direction
  let last = 0
  for (let progress = 128; !ring && progress < length - 133; progress += 54) {
    const s = progress * straightSign
    const standSite = !gp && progress % 162 < 54
    if ([s, s - 22, s + 22].some((d) => Math.abs(at(d).bend) >= 0.003)) continue
    // Leave room for the bridge cables and an open view of the docks.
    if (theme && Math.abs(at(s).x) < 38) continue
    const side = straightSign * (Math.floor(progress / 54) % 2 === 0 ? 1 : -1)
    const flags: Sample[] = []
    for (let i = -2; i <= 2; i++) {
      const pole = at(s + 8 * i * straightSign, side * 14.52)
      if (!intersects(pole, 2.07)) flags.push(pole)
    }
    const stand =
      standSite && progress - last >= spacing && length - progress >= spacing * 0.75
        ? platform(at(s), side, 5)
        : undefined
    if (stand) last = progress
    for (const p of flags) reserve({ x: p.x, z: p.z, radius: 1.7 })
    straights.push({ distance: s, side, stand, flags })
  }
  if (gp) straights.sort((a, b) => (a.distance - b.distance) * direction)
  function canPlant(p: Point, radius: number) {
    if (theme === 'lake') {
      const x = reversed ? -p.x : p.x
      if (x < radius + 28 || (Math.abs(p.z) < 345 && x + radius > 41 && x - radius < 85)) return false
    }
    // The GP rounds have their own landmarks on the grid and to turn one.
    if (
      !ring &&
      country &&
      Math.abs(p.x) < 52 + radius &&
      p.z * direction > -155 - radius &&
      p.z * direction < 48 + radius
    )
      return false
    return !intersects(p, radius + 1.6)
  }
  function canBuild(x: number, z: number, radius: number) {
    return !intersects({ x: x * sign, z: z * sign }, radius + 3)
  }
  return { main, pit, wheel, straights, straightSign, canPlant, canBuild, gp, speedway }
}
