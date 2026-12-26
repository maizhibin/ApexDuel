import type { Sample } from './circuit.ts'

// The same grid drives the grass mesh, tree roots, shadows and buildings.
// Each finer tile is split along the same diagonal as THREE.PlaneGeometry.
export const terrainStep = 8
export const terrainSpan = 256

function ramp(distance: number, start: number, end: number) {
  const t = Math.min(1, Math.max(0, (distance - start) / (end - start)))
  return t * t * (3 - 2 * t)
}

function landscape(samples: Required<Sample>[]) {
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
  for (let j = 0; j < rows; j++) {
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
      hills[j * cols + i] =
        sum / total + 6 + 5 * Math.sin(x / 83) * Math.cos(z / 96) + 4 * Math.cos((x + z) / 172)
    }
  }

  const width = (cols - 1) * coarse
  const depth = (rows - 1) * coarse
  const ground = new Float32Array(width * depth)
  for (let j = 0; j < depth; j++) {
    const row = Math.floor(j / coarse) * cols
    const v = (j % coarse) / coarse
    for (let i = 0; i < width; i++) {
      const k = row + Math.floor(i / coarse)
      const u = (i % coarse) / coarse
      const a = hills[k] + (hills[k + 1] - hills[k]) * u
      const b = hills[k + cols] + (hills[k + cols + 1] - hills[k + cols]) * u
      ground[j * width + i] = a + (b - a) * v
    }
  }

  // Cut a level cross-section under the tarmac. Projecting onto the
  // nearest tangent keeps the ground parallel to steep uphill sections.
  const nearest = new Float32Array(ground.length).fill(52 ** 2)
  const bed = new Float32Array(ground.length)
  for (let n = 0; n < samples.length; n += 3) {
    const p = samples[n]
    const col = Math.round((p.x - x0) / cell)
    const row = Math.round((p.z - z0) / cell)
    for (let j = row - 7; j <= row + 7; j++) {
      const dz = z0 + j * cell - p.z
      for (let i = col - 7; i <= col + 7; i++) {
        const dx = x0 + i * cell - p.x
        const d2 = dx * dx + dz * dz
        const k = j * width + i
        if (d2 >= nearest[k]) continue
        nearest[k] = d2
        bed[k] = p.height + (dx * p.tx + dz * p.tz) * p.grade - 0.26
      }
    }
  }
  for (let k = 0; k < ground.length; k++) {
    if (nearest[k] >= 52 ** 2) continue
    const slope = ramp(Math.sqrt(nearest[k]), 20, 52)
    ground[k] = bed[k] + (ground[k] - bed[k]) * slope
  }
  // Level the pit and grandstand platforms at T13 in both directions.
  for (let z = -208; z <= 208; z += cell) {
    for (let x = -112; x <= 112; x += cell) {
      const k = ((z - z0) / cell) * width + (x - x0) / cell
      const blend = Math.max(ramp(Math.abs(x), 72, 112), ramp(Math.abs(z), 184, 208))
      ground[k] = -0.06 + (ground[k] + 0.06) * blend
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

export function ringGround(samples: Required<Sample>[]) {
  let grid: ReturnType<typeof landscape> | undefined
  return (x: number, z: number) => {
    grid ??= landscape(samples)
    return grid(x, z)
  }
}
