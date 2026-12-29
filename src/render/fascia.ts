import * as THREE from 'three'
import { mix } from '../game/circuit.ts'
import { type Closed, type Cowl, layouts } from './cockpit-layout.ts'
import type { XYZ } from './graphics.ts'
import { patch } from './gt-body.ts'
import { box, rod } from './parts.ts'
import { screw, type Trim, tube } from './trim.ts'

// Half sections in driver space, starting at the centreline of the column.
// The swept visor of the wedge cars folds out over the console. The prototype
// bulkhead is low enough to see the fenders on both sides of the canopy.
const profiles: Record<Cowl, XYZ[]> = {
  shelf: [
    [0, -0.127, -0.677],
    [0.145, -0.126, -0.677],
    [0.18, -0.136, -0.68],
    [0.205, -0.213, -0.689],
    [0.223, -0.338, -0.715],
  ],
  arch: [
    [0, -0.088, -0.651],
    [0.102, -0.101, -0.659],
    [0.163, -0.14, -0.668],
    [0.207, -0.217, -0.683],
    [0.241, -0.342, -0.701],
  ],
  facet: [
    [0, -0.107, -0.671],
    [0.155, -0.107, -0.671],
    [0.23, -0.181, -0.709],
    [0.23, -0.254, -0.701],
    [0.184, -0.331, -0.684],
  ],
  twin: [
    [0, -0.152, -0.691],
    [0.074, -0.12, -0.682],
    [0.15, -0.118, -0.669],
    [0.202, -0.154, -0.671],
    [0.223, -0.216, -0.686],
    [0.196, -0.344, -0.701],
  ],
  blade: [
    [0, -0.16, -0.685],
    [0.116, -0.168, -0.672],
    [0.185, -0.19, -0.659],
    [0.224, -0.202, -0.694],
    [0.18, -0.244, -0.684],
    [0.15, -0.324, -0.698],
  ],
  tub: [
    [0, -0.202, -0.68],
    [0.114, -0.197, -0.68],
    [0.215, -0.165, -0.694],
    [0.239, -0.17, -0.696],
    [0.201, -0.289, -0.703],
    [0.168, -0.356, -0.698],
  ],
}

function binnacle(g: THREE.Group, m: Trim, model: Closed) {
  const { cowl } = layouts[model]
  const half = profiles[cowl]
  const angular = cowl === 'facet' || cowl === 'shelf'
  const path: XYZ[] = [
    ...half
      .slice(1)
      .reverse()
      .map(([x, y, z]): XYZ => [-x, y, z]),
    ...half,
  ]
  const line = new THREE.CatmullRomCurve3(
    path.map((p) => new THREE.Vector3(...p)),
    false,
    'catmullrom',
    angular ? 0.07 : 0.42,
  )
  const count = (path.length - 1) * 5
  const edge = line.getPoints(count).map((p) => p.toArray())
  patch(
    g,
    cowl === 'tub' || cowl === 'blade' ? m.carbon : m.suede,
    count,
    8,
    (u, v) => {
      const [x, y, z] = edge[Math.round(u * count)]
      return [x * (1 - v * 0.21), mix(y, -0.224, v ** 1.6) - 0.031 * v, z - 0.444 * v]
    },
    true,
  )
  patch(g, m.carbon, count, 2, (u, v) => {
    const [x, y, z] = edge[Math.round(u * count)]
    return [x, y - 0.25 * v, z - 0.024 * v]
  })
  tube(g, m.cloth, edge, cowl === 'arch' ? 0.016 : 0.011, 10, count)
  const piping = edge.map(([x, y, z]): XYZ => [x, y - 0.003, z + (cowl === 'arch' ? 0.015 : 0.011)])
  tube(g, cowl === 'facet' || cowl === 'tub' ? m.trim : m.rim, piping, 0.0022, 6, count)
  for (const s of [-1, 1]) {
    // The column is bolted to a recessed carrier, with a cable loop on the
    // driver's left. Leave clearance for the wheel at full steering lock.
    rod(g, m.gunmetal, [s * 0.066, -0.224, -0.651], [s * 0.143, -0.35, -0.674], 0.013, 0.017)
    screw(g, m, [s * 0.115, -0.294, -0.648], 0.0055)
  }
  tube(
    g,
    m.rubber,
    [
      [-0.071, -0.245, -0.64],
      [-0.12, -0.224, -0.635],
      [-0.151, -0.241, -0.643],
      [-0.18, -0.36, -0.679],
    ],
    0.006,
  )
}

export function fascia(
  g: THREE.Group,
  m: Trim,
  model: Closed,
  crown: number,
  centre: number,
  half: number,
) {
  const { cowl } = layouts[model]
  const tub = cowl === 'tub'
  const low = cowl === 'blade' || tub
  const top = Math.max(crown, low ? -0.227 : cowl === 'shelf' ? -0.191 : -0.203)
  const base = Math.max(crown, tub ? -0.24 : low ? -0.226 : -0.219)
  const back = (x: number) => -1.218 + Math.min(0.228, (x - centre) ** 2 * (low ? 0.19 : 0.126))
  const skin = tub ? m.carbon : m.suede
  // Roll the front edge of the dash down into the kick panel. Let the
  // surface return towards the seat at both doors instead of a flat slab.
  const section = (x: number, t: number): XYZ => {
    const outer = Math.min(1, Math.abs(x) * 1.23)
    const flare = low ? 0.05 : cowl === 'twin' ? 0.03 : 0.017
    const theta = (t * Math.PI) / 2
    return [
      x,
      top + flare * outer ** 2 - 0.037 * (1 - Math.cos(theta)),
      -0.774 + outer ** 2 * 0.055 + 0.04 * Math.sin(theta),
    ]
  }
  const span = (u: number) => centre + (2 * u - 1) * half
  patch(
    g,
    skin,
    36,
    6,
    (u, v) => {
      const [x, y, z] = section(span(u), 0)
      return [x, mix(y, base, v), mix(z, back(x), v)]
    },
    true,
  )
  patch(g, skin, 36, 8, (u, v) => section(span(u), v))
  patch(g, m.carbon, 36, 4, (u, v) => {
    const [x, y, z] = section(span(u), 1)
    return [x, y - 0.66 * v, z - 0.028 * v]
  })
  box(g, m.deep, [centre, -0.67, -0.919], [half * 2, 0.861, 0.31])
  for (const s of [-1, 1]) {
    const extent = half + s * centre
    // Defroster slots set flush into the top grain, parallel to the windshield.
    for (const a of tub || extent < 0.81 ? [0.357] : [0.357, 0.702]) {
      const [x, y, z] = section(a * s, 0)
      const depth = -0.933
      const height = mix(y, base, (depth - z) / (back(x) - z))
      box(g, m.rubber, [x, height + 0.002, depth], [0.199, 0.006, 0.058], 0.003)
      for (let k = -2; k <= 2; k++)
        box(g, m.gunmetal, [x, height + 0.006, depth + k * 0.01], [0.188, 0.003, 0.003])
    }
    const strip = (drop: number) =>
      Array.from({ length: 14 }, (_, i): XYZ => {
        const [x, y, z] = section(s * mix(0.19, extent - 0.021, i / 13), 1)
        return [x, y - drop, z + (drop ? 0.011 : 0.004)]
      })
    tube(g, m.rubber, strip(0), 0.007, 8, 20)
    tube(g, cowl === 'shelf' || cowl === 'blade' ? m.trim : m.rim, strip(0.003), 0.0028, 6, 20)
    if (tub) {
      const ridge: XYZ[] = [
        [0.609 * s, -0.242, -0.755],
        [0.481 * s, -0.3, -0.532],
        [0.298 * s, -0.341, -0.221],
        [0.282 * s, -0.308, 0.23],
      ]
      tube(g, m.carbon, ridge, 0.066, 14, 28)
      tube(
        g,
        m.trim,
        ridge.map(([x, y, z]) => [x - 0.035 * s, y + 0.054, z]),
        0.003,
        8,
        28,
      )
    }
  }
  binnacle(g, m, model)
}
