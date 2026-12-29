import type { RoadSample } from './circuit.ts'
import { crossHeight } from './cross-section.ts'
import type { Theme } from './original-routes.ts'

// Monotone cubic Hermite interpolation keeps a continuous grade. At
// each crest or dip the tangent is horizontal to avoid overshooting.
export function applyElevation(
  samples: RoadSample[],
  step: number,
  profile: readonly (readonly number[])[],
) {
  const slopes = profile.slice(1).map(([s, h], i) => (h - profile[i][1]) / (s - profile[i][0]))
  const tangent = profile.map((_, i) => {
    const a = slopes[i - 1] ?? 0
    const b = slopes[i] ?? 0
    return a * b > 0 ? (2 * a * b) / (a + b) : 0
  })
  let segment = 0
  for (let i = 0; i < samples.length; i++) {
    const s = i * step
    while (s > profile[segment + 1][0]) segment++
    const [start, y] = profile[segment]
    const span = profile[segment + 1][0] - start
    const t = (s - start) / span
    const a = tangent[segment]
    const b = 3 * slopes[segment] - 2 * a - tangent[segment + 1]
    const c = a + tangent[segment + 1] - 2 * slopes[segment]
    samples[i].height = y + (s - start) * (a + t * (b + t * c))
    samples[i].grade = a + t * (2 * b + 3 * t * c)
  }
}

// The same grid drives the grass mesh, tree roots, shadows and buildings.
// Each finer tile is split along the same diagonal as THREE.PlaneGeometry.
export const terrainStep = 8
export const terrainSpan = 256

function ramp(distance: number, start: number, end: number) {
  const t = Math.min(1, Math.max(0, (distance - start) / (end - start)))
  return t * t * (3 - 2 * t)
}

type Ground = (x: number, z: number) => number
function landscape(samples: RoadSample[], theme?: Theme, survey?: Ground) {
  const banked = !survey && samples[0].bank !== undefined
  const cell = terrainStep
  const coarse = 8
  const spacing = cell * coarse
  let x0 = 0,
    x1 = 0,
    z0 = 0,
    z1 = 0
  for (const p of samples) {
    x0 = Math.min(x0, p.x)
    x1 = Math.max(x1, p.x)
    z0 = Math.min(z0, p.z)
    z1 = Math.max(z1, p.z)
  }
  const margin = 6 * terrainSpan
  x0 = Math.floor((x0 - margin) / spacing) * spacing
  z0 = Math.floor((z0 - margin) / spacing) * spacing
  const cols = Math.ceil((x1 + margin - x0) / spacing) + 1
  const rows = Math.ceil((z1 + margin - z0) / spacing) + 1

  // Infer the surrounding valleys and ridges from the vertical profile
  // with a smooth inverse-distance field at 64 m spacing.
  const hills = new Float32Array(cols * rows)
  const anchors = samples.filter((_, i) => i % 48 === 0)
  for (let j = 0; !survey && j < rows; j++) {
    const z = z0 + j * spacing
    for (let i = 0; i < cols; i++) {
      const x = x0 + i * spacing
      let sum = 0,
        total = 0
      for (const p of anchors) {
        const weight = 1 / ((x - p.x) ** 2 + (z - p.z) ** 2 + 75 ** 2) ** 2
        sum += weight * p.height
        total += weight
      }
      // Port streets rise inland, but the piers, cranes and container
      // stacks stand on a level apron right up to the quay wall.
      hills[j * cols + i] =
        theme === 'harbor'
          ? -0.06 + (sum / total) * ramp(x, 128, 260) * ramp(z, -832, -680)
          : sum / total + 6 + 5 * Math.sin(x / 83) * Math.cos(z / 96) + 4 * Math.cos((x + z) / 172)
    }
  }

  const width = (cols - 1) * coarse
  const depth = (rows - 1) * coarse
  const ground = new Float32Array(width * depth)
  for (let j = 0; j < depth; j++) {
    const row = Math.floor(j / coarse) * cols
    const v = (j % coarse) / coarse
    for (let i = 0; i < width; i++) {
      if (survey) {
        ground[j * width + i] = survey(x0 + cell * i, z0 + cell * j)
        continue
      }
      const k = row + Math.floor(i / coarse)
      const u = (i % coarse) / coarse
      const a = hills[k] + (hills[k + 1] - hills[k]) * u
      const b = hills[k + cols] + (hills[k + cols + 1] - hills[k + cols]) * u
      ground[j * width + i] = a + (b - a) * v
    }
  }

  // Cut the road bed under the tarmac. Projecting onto the
  // nearest tangent keeps the ground parallel to steep uphill sections.
  const nearest = new Float32Array(ground.length).fill(52 ** 2)
  const bed = new Float32Array(ground.length)
  const ceiling = survey && new Float32Array(ground.length).fill(Infinity)
  for (let n = 0; n < samples.length; n += 3) {
    const p = samples[n]
    let roll = 0
    if (banked) {
      const a = samples[(n + samples.length - 1) % samples.length]
      const b = samples[(n + 1) % samples.length]
      roll = ((b.bank ?? 0) - (a.bank ?? 0)) / Math.hypot(b.x - a.x, b.z - a.z)
    }
    const col = Math.round((p.x - x0) / cell)
    const row = Math.round((p.z - z0) / cell)
    for (let j = row - 7; j <= row + 7; j++) {
      const dz = z0 + j * cell - p.z
      for (let i = col - 7; i <= col + 7; i++) {
        const dx = x0 + i * cell - p.x
        const d2 = dx * dx + dz * dz
        const k = j * width + i
        // Above the Karussell the uphill and downhill lanes pass just
        // 28 m apart. A coarse triangle can touch *both* road cuts.
        if (ceiling && d2 < 19 ** 2) {
          const along = dx * p.tx + dz * p.tz
          if (Math.abs(along) < 1.8) {
            const h = p.height + along * p.grade + crossHeight(p, dz * p.tx - dx * p.tz)
            ceiling[k] = Math.min(ceiling[k], h - 0.36 + ramp(d2, 14 ** 2, 19 ** 2) * 2.8)
          }
        }
        if (d2 >= nearest[k]) continue
        nearest[k] = d2
        const along = dx * p.tx + dz * p.tz
        bed[k] = p.height + along * p.grade - 0.26
        if (banked) {
          // Fit the changing transverse slope as well as the centreline.
          // Stop the embankment beyond the fence, before blending into grass.
          const side = Math.max(-20, Math.min(20, dz * p.tx - dx * p.tz))
          bed[k] = p.height + along * p.grade + side * ((p.bank ?? 0) + along * roll) - 0.2
        } else if (theme === 'harbor') {
          bed[k] += 0.2 * (1 - ramp(p.height, 0, 2))
        } else if (survey) {
          // Keep the coarse grass triangles below the crown, including
          // the inside of the steep concrete troughs.
          bed[k] +=
            crossHeight(p, dz * p.tx - dx * p.tz) -
            0.18 -
            2.7 * Math.abs(p.bank ?? 0) -
            3.4 * Math.abs(p.apron ?? 0)
        }
      }
    }
  }
  for (let k = 0; k < ground.length; k++) {
    if (nearest[k] >= 52 ** 2) continue
    const slope = survey ? ramp(Math.sqrt(nearest[k]), 18, 34) : ramp(Math.sqrt(nearest[k]), 20, 52)
    ground[k] = bed[k] + (ground[k] - bed[k]) * slope
    if (ceiling) ground[k] = Math.min(ground[k], ceiling[k])
  }
  // Level the pit and grandstand platforms in both directions.
  for (let z = -208; !survey && z <= 208; z += cell) {
    for (let x = -112; x <= 112; x += cell) {
      const k = ((z - z0) / cell) * width + (x - x0) / cell
      // The last Silver Fir hairpin passes behind the pits. Skywing
      // already starts rolling into its first turn beside the wheel.
      const turn = Math.max(ramp(Math.abs(x), 36, 52), banked ? ramp(Math.abs(z), 104, 120) : 0)
      const blend = Math.max(
        ramp(Math.abs(x), 72, 112),
        ramp(Math.abs(z), 184, 208),
        theme ? 0 : turn * (1 - ramp(nearest[k], 20 ** 2, 32 ** 2)),
      )
      ground[k] = -0.06 + (ground[k] + 0.06) * blend
    }
  }

  if (theme === 'fjord') {
    // A rocky island, with a narrow shelf just beyond the barriers. Use
    // the same terrain grid for the coastline, skerries and building feet.
    for (let j = 0; j < depth; j++) {
      const z = z0 + j * cell
      for (let i = 0; i < width; i++) {
        const x = x0 + i * cell
        const k = j * width + i
        if (nearest[k] < 24 ** 2 || (Math.abs(z) <= 184 && Math.abs(x) <= 36)) continue
        const north = z + 617 + 0.3 * Math.max(0, Math.min(310, x)) - 0.12 * Math.max(0, x - 365)
        const shore = Math.min(x + 42, north, 905 - x, 600 - z)
        const wave = 6 * Math.sin(x / 47 + z / 25) + 3 * Math.cos(x / 13 - z / 8)
        ground[k] += (-16 - ground[k]) * ramp(-shore + wave, -5, 18)
      }
    }
  }
  if (theme === 'lake') {
    // The western basin drops below the surface of the lake, clear of
    // either pit lane. The grass grid and shadows share this shoreline.
    for (let j = 0; j < depth; j++) {
      const z = z0 + j * cell
      const shore = -48 + 8 * Math.cos(z / 58)
      const bay = 1 - ramp(Math.abs(z), 325, 560)
      for (let i = 0; i < width && x0 + i * cell < -20; i++) {
        const x = x0 + i * cell
        const k = j * width + i
        ground[k] += (-0.06 - ground[k]) * bay * ramp(-x, 20, 32)
        ground[k] += (-6 - ground[k]) * ramp(shore - x, 0, 19)
      }
    }
  }
  return (x: number, z: number) => {
    const gx = Math.max(0, Math.min(width - 2, (x - x0) / cell))
    const gz = Math.max(0, Math.min(depth - 2, (z - z0) / cell))
    const i = Math.floor(gx),
      j = Math.floor(gz)
    const u = gx - i,
      v = gz - j
    const k = j * width + i
    if (u + v <= 1) return ground[k] * (1 - u - v) + ground[k + 1] * u + ground[k + width] * v
    return ground[k + width + 1] * (u + v - 1) + ground[k + width] * (1 - u) + ground[k + 1] * (1 - v)
  }
}

export function hillside(samples: RoadSample[], theme?: Theme, survey?: Ground) {
  let grid: ReturnType<typeof landscape> | undefined
  return (x: number, z: number) => {
    grid ??= landscape(samples, theme, survey)
    return grid(x, z)
  }
}
