import * as THREE from 'three'
import { mix } from '../game/circuit.ts'
import type { Model } from '../game/vehicles.ts'

type Rim = [count: number, style: 'fork' | 'blade' | 'twin' | 'fan', metal: string]
export const rims: Record<Model, Rim> = {
  m4: [10, 'fork', '#484b52'],
  amg: [10, 'twin', '#555760'],
  huracan: [9, 'fork', '#403f44'],
  gt3r: [10, 'fork', '#656769'],
  formula: [10, 'blade', '#43454c'],
  f296: [5, 'twin', '#d99e4c'],
  m720: [7, 'fan', '#a4afba'],
  r8: [10, 'blade', '#434e61'],
  gtr: [6, 'blade', '#be8851'],
  c8: [5, 'fork', '#353a42'],
  vantage: [12, 'fan', '#cab284'],
  mustang: [6, 'twin', '#8694a1'],
  rcf: [8, 'twin', '#424555'],
  lyra: [14, 'fan', '#d8a353'],
  vela: [5, 'blade', '#36445b'],
  orion: [7, 'twin', '#c6a16d'],
  nova: [9, 'fan', '#798497'],
}

const tau = Math.PI * 2

// Axial dimensions are relative to the outboard sidewall. Turn one section
// for both lips, barrel and bead seats instead of stacking solid rings.
export function turned(side: number, profile: [number, number][], segments = 48) {
  return new THREE.LatheGeometry(
    profile.map(([radius, depth]) => new THREE.Vector2(radius, -depth)),
    segments,
  ).rotateZ((side * Math.PI) / 2)
}

export function barrel(side: number, radius: number, width: number) {
  const r = radius * 0.684
  const h = width * 0.5
  return turned(side, [
    [r, -h + 0.014],
    [r, -h + 0.002],
    [r - 0.004, -h - 0.002],
    [r - 0.012, -h - 0.002],
    [r - 0.017, -h + 0.007],
    [r - 0.017, h - 0.024],
    [r - 0.019, h - 0.011],
    [r - 0.017, h - 0.005],
    [r - 0.01, h + 0.001],
    [r - 0.009, h + 0.005],
    [r - 0.002, h + 0.005],
    [r, h + 0.002],
    [r, h - 0.014],
  ])
}

// A spoke rises out of the recessed centre lock, branches and widens at
// the bead. All of the forged arms share one indexed buffer per wheel.
export function forgedSpokes(side: number, radius: number, width: number, count: number, style: Rim[1]) {
  const positions: number[] = []
  const faces: number[] = []
  const end = 0.644 * radius
  const hub = width / 2
  const fork = style === 'fork'
  const twin = style === 'twin'
  const sweep = style === 'fan' ? 0.29 : style === 'blade' ? 0.095 : 0
  // The opposed chamfers catch a narrow highlight even on a black rim.
  const section = [
    [-1, -0.027],
    [-1, -0.005],
    [-0.66, 0],
    [0.66, 0],
    [1, -0.005],
    [1, -0.027],
  ]
  for (let i = 0; i < count; i++) {
    for (const arm of fork || twin ? [-1, 1] : [0]) {
      const start = positions.length / 3
      for (const t of [0, 0.36, 0.87, 1]) {
        const spread = fork ? Math.max(0, t - 0.29) * 0.21 : twin ? 0.142 + 0.022 * t : 0
        const angle = (tau * i) / count + arm * spread + sweep * t * side
        const r = mix(0.048, end, t)
        const depth = hub - 0.021 + 0.024 * Math.sin(t * Math.PI * 0.82)
        const span =
          (fork || twin ? 0.009 : 0.015) * (10 / count) ** 0.55 * (t === 1 ? 1.42 : t === 0 ? 1.24 : 1)
        for (const [lateral, dz] of section) {
          const s = span * lateral + (fork && t < 0.37 ? arm * span * 0.92 : 0)
          positions.push(
            side * (depth + dz),
            r * Math.cos(angle) - s * Math.sin(angle),
            r * Math.sin(angle) + s * Math.cos(angle),
          )
        }
      }
      for (let k = 0; k < 3; k++)
        for (let j = 0; j < section.length; j++) {
          const a = start + k * section.length + j,
            b = start + k * section.length + ((j + 1) % section.length)
          const c = a + section.length,
            d = b + section.length
          if (side > 0) faces.push(a, c, b, b, c, d)
          else faces.push(a, b, c, b, d, c)
        }
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((positions.length / 3) * 2), 2))
  g.setIndex(faces)
  g.computeVertexNormals()
  return g
}

// This part is bolted to the steering upright, not the spinning rotor.
// The jaws sit on the trailing half of the front disc and lead the rear.
export function brakeCaliper(side: number, front: boolean, radius: number, hub: number) {
  const center = ((front ? 1 : -1) * Math.PI) / 2
  const points: number[] = []
  const indices: number[] = []
  const colors: number[] = []
  const segments = 12
  const width = front ? 0.56 : 0.47
  function band(r: number, depth: number, spread: number, shade: number) {
    const row = points.length / 3
    for (let i = 0; i <= segments; i++) {
      const u = (i / segments) * 2 - 1
      const a = center + width * u * spread
      const d = (r - 0.026 * u ** 6) * radius
      const x = hub + depth - 0.005 * Math.cos(u * Math.PI * 3)
      points.push(side * x, d * Math.cos(a), d * Math.sin(a))
      const tint = (1 - 0.32 * u ** 4) * shade
      colors.push(tint, tint, tint)
      if (row && i) {
        const p = row + i - 1,
          q = p - segments - 1
        if (side > 0) indices.push(q, p, q + 1, p, p + 1, q + 1)
        else indices.push(q, q + 1, p, p, q + 1, p + 1)
      }
    }
  }
  band(0.36, -0.099, 0.81, 0.28)
  band(0.36, -0.064, 0.82, 0.59)
  band(0.395, -0.058, 0.98, 0.92)
  band(0.514, -0.057, 1, 1)
  band(0.556, -0.061, 0.91, 0.78)
  band(0.566, -0.075, 0.87, 0.48)
  band(0.566, -0.112, 0.87, 0.26)
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  g.setIndex(indices)
  g.computeVertexNormals()
  return g
}
