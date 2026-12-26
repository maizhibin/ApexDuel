import type * as THREE from 'three'
import { clamp, mix } from '../game/circuit.ts'
import { type Prototype, vehicles } from '../game/vehicles.ts'
import type { XYZ } from './graphics.ts'
import { patch, sample } from './gt-body.ts'
import type { Slice } from './gt-shapes.ts'
import type { Material } from './parts.ts'

// Longitudinal sections in metres. The monocoque and the two sponsons are
// independent shells: light can pass between the nose and the front wheels.
type Profile = {
  hull: Slice[] // z, half beam, crown, keel
  pods: Slice[] // z, inner edge, outer edge, shoulder height
  canopy: Slice[] // z, half beam, roof, sill
  roof: [number, number]
  seat: XYZ
  windscreen: [number, number] // height, distance from chassis origin
}
export const prototypes: Record<Prototype, Profile> = {
  orion: {
    hull: [
      [-2.498, 0.479, 0.318, 0.137],
      [-2.288, 0.519, 0.377, 0.129],
      [-2.086, 0.522, 0.405, 0.124],
      [-1.711, 0.495, 0.437, 0.111],
      [-1.388, 0.493, 0.475, 0.106],
      [-1.09, 0.557, 0.553, 0.095],
      [-0.722, 0.642, 0.595, 0.092],
      [-0.104, 0.673, 0.606, 0.092],
      [0.594, 0.645, 0.629, 0.097],
      [1.155, 0.615, 0.67, 0.127],
      [1.631, 0.597, 0.653, 0.173],
      [2.163, 0.596, 0.595, 0.234],
      [2.498, 0.568, 0.611, 0.285],
    ],
    pods: [
      [-2.498, 0.482, 0.922, 0.424],
      [-2.328, 0.496, 0.974, 0.55],
      [-2.013, 0.535, 1.002, 0.712],
      [-1.701, 0.552, 1.015, 0.795],
      [-1.487, 0.563, 1.02, 0.814],
      [-1.215, 0.591, 1.01, 0.763],
      [-0.963, 0.614, 0.987, 0.661],
      [-0.657, 0.624, 0.954, 0.577],
      [0.027, 0.618, 0.934, 0.555],
      [0.718, 0.606, 0.97, 0.616],
      [1.143, 0.586, 1.006, 0.764],
      [1.536, 0.57, 1.02, 0.819],
      [1.897, 0.543, 1.008, 0.766],
      [2.204, 0.531, 0.984, 0.694],
      [2.498, 0.512, 0.952, 0.672],
    ],
    canopy: [
      [-1.096, 0.335, 0.531, 0.468],
      [-0.96, 0.496, 0.65, 0.499],
      [-0.613, 0.563, 0.887, 0.525],
      [-0.221, 0.56, 1.04, 0.541],
      [0.128, 0.542, 1.091, 0.559],
      [0.43, 0.527, 1.075, 0.57],
      [0.797, 0.501, 0.991, 0.589],
      [1.241, 0.468, 0.861, 0.61],
      [1.713, 0.397, 0.73, 0.578],
      [2.156, 0.265, 0.581, 0.531],
    ],
    roof: [-0.197, 0.516],
    seat: [-0.163, 0.888, 0.105],
    windscreen: [0.997, -0.699],
  },
  nova: {
    hull: [
      [-2.413, 0.153, 0.271, 0.189],
      [-2.28, 0.194, 0.315, 0.198],
      [-2.054, 0.217, 0.366, 0.193],
      [-1.771, 0.254, 0.415, 0.162],
      [-1.411, 0.326, 0.501, 0.114],
      [-1.042, 0.412, 0.575, 0.098],
      [-0.654, 0.511, 0.593, 0.087],
      [-0.065, 0.55, 0.591, 0.084],
      [0.468, 0.53, 0.614, 0.092],
      [0.938, 0.472, 0.651, 0.128],
      [1.403, 0.432, 0.608, 0.176],
      [1.99, 0.419, 0.524, 0.279],
      [2.408, 0.396, 0.496, 0.356],
    ],
    pods: [
      [-2.413, 0.632, 0.94, 0.471],
      [-2.259, 0.584, 0.984, 0.602],
      [-2.067, 0.576, 0.998, 0.682],
      [-1.823, 0.569, 1.002, 0.762],
      [-1.517, 0.573, 1.005, 0.821],
      [-1.25, 0.606, 0.993, 0.764],
      [-1.028, 0.643, 0.973, 0.609],
      [-0.749, 0.647, 0.939, 0.469],
      [-0.416, 0.548, 0.907, 0.506],
      [-0.118, 0.534, 0.877, 0.471],
      [0.292, 0.511, 0.924, 0.539],
      [0.783, 0.489, 0.989, 0.66],
      [1.091, 0.51, 1.001, 0.764],
      [1.419, 0.536, 1.005, 0.825],
      [1.762, 0.511, 0.986, 0.737],
      [2.092, 0.436, 0.954, 0.659],
      [2.408, 0.371, 0.912, 0.635],
    ],
    canopy: [
      [-1.214, 0.16, 0.516, 0.446],
      [-1.067, 0.282, 0.628, 0.459],
      [-0.669, 0.418, 0.864, 0.485],
      [-0.336, 0.457, 1.001, 0.517],
      [-0.026, 0.449, 1.052, 0.539],
      [0.362, 0.403, 1.038, 0.548],
      [0.718, 0.339, 0.944, 0.554],
      [1.124, 0.273, 0.806, 0.548],
      [1.706, 0.217, 0.691, 0.509],
      [2.25, 0.151, 0.506, 0.438],
    ],
    roof: [-0.315, 0.418],
    seat: [0, 0.875, 0.021],
    windscreen: [0.966, -0.81],
  },
}

export const archRadius = 0.374
export const forebodyEnd = -0.438

// Cache repeated cross-sections only during mesh construction. No sampling or
// deformation is needed while racing, including when the cockpit is selected.
function sections(rows: Slice[]) {
  const cache = new Map<number, XYZ>()
  return (z: number) => {
    let section = cache.get(z)
    if (!section) {
      section = [sample(rows, z, 1), sample(rows, z, 2), sample(rows, z, 3)]
      cache.set(z, section)
    }
    return section
  }
}

export function prototypeSurface(model: Prototype) {
  const nova = model === 'nova'
  const spec = vehicles[model]
  const profile = prototypes[model]
  const axes = [-spec.front, spec.rear]
  const z0 = profile.hull[0][0]
  const z1 = profile.hull[profile.hull.length - 1][0]
  const hull = sections(profile.hull)
  const pods = sections(profile.pods)
  const cabin = sections(profile.canopy)
  const opening = (z: number) => {
    const d = Math.min(Math.abs(z + spec.front), Math.abs(z - spec.rear))
    return d > archRadius + 1e-6 ? 0.128 : 0.341 + Math.sqrt(Math.max(0, archRadius ** 2 - d * d))
  }
  const deck = (u: number, z: number, dy = 0): XYZ => {
    const [w, h] = hull(z)
    const edge = nova ? 0.054 * u ** 6 : 0.066 * u ** 4
    const nose = clamp(1 - (z - z0) / 0.482, 0, 1) ** 2
    return [w * u, h - edge - 0.017 * u * u + dy, z + nose * u * u * (nova ? 0.046 : 0.113)]
  }
  const shoulder = (s: number, u: number, z: number, dy = 0): XYZ => {
    const [a, b, h] = pods(z)
    const lip = (nova ? 0.139 : 0.096) * (1 - u) ** 2.6 + (nova ? 0.036 * u ** 5 : 0.058 * u ** 3.6)
    const nose = clamp(1 - (z - z0) / 0.415, 0, 1) ** 2
    const tail = clamp(1 - (z1 - z) / 0.405, 0, 1) ** 2
    return [
      s * mix(a, b, u),
      h - lip + dy,
      z + nose * ((nova ? 0.047 : 0.112) + 0.115 * u ** 2) - tail * (0.073 * u ** 3),
    ]
  }
  const noseFace = (s: number, u: number, v: number, offset = 0): XYZ => {
    const [x, y, z] = shoulder(s, u, z0)
    return [
      x - s * 0.024 * u * (1 - v) ** 2,
      mix(0.128, y, v),
      z - 0.047 * Math.sin(Math.PI * v) * u - offset,
    ]
  }
  const flank = (s: number, z: number, v: number, dx = 0): XYZ => {
    const [x, y, depth] = shoulder(s, 1, z)
    const lip = opening(z)
    const waist = clamp(1 - (lip - 0.13) * 5, 0, 1) * clamp(1 - Math.abs(z) * 0.92, 0, 1)
    const sculpt = (nova ? 0.11 : 0.041) * waist * Math.sin(Math.PI * v) ** 2
    // The leading edge rolls into the lamp surround; blend out this offset
    // before the wheel opening so it never deforms the arch itself.
    const roll = clamp(1 - (z - z0) / 0.254, 0, 1) ** 2
    const tail = clamp(1 - (z1 - z) / 0.274, 0, 1) ** 2
    const taper = mix(0.031 * (1 - v) ** 3, 0.024 * (1 - v) ** 2, roll) * (1 - tail)
    return [x + s * (dx - sculpt - taper), mix(lip, y, v), depth - roll * 0.047 * Math.sin(Math.PI * v)]
  }
  const dome = (u: number, z: number, offset = 0): XYZ => {
    const [w, h, sill] = cabin(z)
    const a = (u * Math.PI) / 2
    const rise = Math.max(0, Math.cos(a)) ** (nova ? 0.86 : 0.71)
    return [(w + offset) * Math.sin(a), mix(sill, h + offset, rise), z]
  }
  return {
    model,
    nova,
    profile,
    spec,
    axes,
    z0,
    z1,
    deck,
    shoulder,
    noseFace,
    flank,
    opening,
    dome,
    hull,
    pods,
  }
}
export type Surface = ReturnType<typeof prototypeSurface>

type NosePaint = Record<'paint' | 'carbon' | 'accent' | 'white', Material> & { pattern: number }

// The view from the seat uses precisely the same nose, wing tips, seams and
// louvres. UV projection happens before the eye offset is applied.
export function prototypeNose(g: THREE.Group, m: NosePaint, p: Surface, interior = false) {
  const { deck, shoulder, z0, nova, axes } = p
  // The in-seat mesh stops at the scuttle. Extending the side pods beyond
  // the glass made them appear through the lower dash at wide aspect ratios.
  const cut = interior ? -1.078 : forebodyEnd
  patch(g, m.paint, 24, 36, (u, v) => deck(2 * u - 1, mix(z0, cut, v)))
  for (const s of [-1, 1]) {
    patch(g, m.paint, 16, 40, (u, v) => shoulder(s, u, mix(z0, cut, v)), s < 0)
    if (interior) patch(g, m.carbon, 16, 2, (u, v) => shoulder(s, u, cut, -v * 0.24), s < 0)
    // A painted return rolls down into the carbon tunnel, so the high
    // sponson crest has a visible radius from the driver's side too.
    const inside = (u: number, v: number): XYZ => {
      const at = mix(z0, cut, u)
      const [x, y, z] = shoulder(s, 0, at)
      const amount = Math.sin((Math.PI * (at - z0)) / (forebodyEnd - z0))
      return [x - s * 0.022 * Math.sin(v * Math.PI) * amount, mix(0.128, y, v), z]
    }
    const seam = nova ? 0.86 : 0.72
    patch(g, m.carbon, 40, 2, (u, v) => inside(u, seam * v), s > 0)
    patch(g, m.paint, 40, 3, (u, v) => inside(u, mix(seam, 1, v)), s > 0)
    const vents = nova ? 6 : 4
    for (let i = 0; i < vents; i++) {
      const z = axes[0] - 0.089 + i * (nova ? 0.057 : 0.089)
      patch(
        g,
        m.carbon,
        7,
        2,
        (u, v) =>
          shoulder(s, 0.268 + 0.532 * u, z + v * 0.039 + u * (nova ? -0.047 : 0.048), 0.007 + v * 0.015),
        s < 0,
      )
    }
    const ridge = (u: number, v: number) => {
      const z = mix(z0 + 0.385, cut, v)
      const t = (z - z0 - 0.385) / (forebodyEnd - z0 - 0.385)
      return shoulder(s, mix(nova ? 0.101 : 0.219, 0.077, t) + 0.016 * u, z, 0.004)
    }
    patch(g, m.carbon, 1, 29, ridge, s < 0)
    if (m.pattern === 0) {
      patch(
        g,
        m.white,
        4,
        32,
        (u, v) => deck(s * (0.185 + u * 0.246), mix(z0, Math.min(-0.952, cut), v), 0.005),
        s < 0,
      )
      patch(g, m.accent, 4, 40, (u, v) => shoulder(s, 0.091 + 0.114 * u, mix(z0, cut, v), 0.007), s < 0)
    }
  }
}
