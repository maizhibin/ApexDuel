import type * as THREE from 'three'
import { mix } from '../game/circuit.ts'
import type { XYZ } from './graphics.ts'
import type { Bumper } from './gt.ts'
import { patch, type Shell } from './gt-body.ts'
import type { Outline } from './gt-ducts.ts'
import { lensOptics, type Material, type Paints } from './parts.ts'
import { tube } from './trim.ts'

// Projector barrels, the two upright yellow guides and the auxiliary lamps
// share the bumper surface. Their offsets are measured along the car axis.
export function m4Front(
  g: THREE.Group,
  m: Paints,
  panel: Bumper,
  mesh: Material,
  s: number,
  light: Material,
  housing: Material,
  lens: Material,
) {
  const { face, inlet, poly } = panel
  const kidney: Outline = [
    [0.022, 0.568],
    [0.027, 0.595],
    [0.045, 0.624],
    [0.076, 0.641],
    [0.128, 0.647],
    [0.263, 0.644],
    [0.309, 0.635],
    [0.339, 0.611],
    [0.362, 0.573],
    [0.382, 0.498],
    [0.386, 0.425],
    [0.376, 0.356],
    [0.342, 0.276],
    [0.288, 0.197],
    [0.25, 0.167],
    [0.212, 0.16],
    [0.083, 0.16],
    [0.049, 0.167],
    [0.031, 0.191],
    [0.024, 0.235],
  ]
  inlet(mesh, kidney, s, 0.109)
  for (const [y, x2, thickness] of [
    [0.388, 0.38, 0.054],
    [0.576, 0.353, 0.019],
  ]) {
    patch(
      g,
      m.carbon,
      18,
      6,
      (u, v) => {
        const x = mix(0.024, x2, u)
        return face(s * x, y + thickness * (v - 0.5) + 0.008 * u, -0.023 + 0.019 * Math.sin(Math.PI * v))
      },
      s < 0,
    )
    patch(
      g,
      m.black,
      16,
      1,
      (u, v) => face(s * mix(0.025, x2, u), y - thickness / 2 + 0.008 * u, -0.023 - v * 0.097),
      s > 0,
    )
  }
  inlet(
    mesh,
    [
      [0.348, 0.177],
      [0.399, 0.316],
      [0.531, 0.322],
      [0.602, 0.224],
      [0.548, 0.156],
      [0.391, 0.156],
    ],
    s,
    0.093,
  )
  // Sculpt the outer brake duct and the recessed endurance light cluster.
  const side: Outline = [
    [0.636, 0.429],
    [0.67, 0.473],
    [0.82, 0.481],
    [0.858, 0.466],
    [0.879, 0.419],
    [0.867, 0.265],
    [0.812, 0.236],
    [0.788, 0.347],
    [0.646, 0.38],
  ]
  inlet(m.black, side, s, 0.058, m.carbon)
  poly(lens, side, 0.013, s)
  for (const y of [0.407, 0.443])
    for (let i = 0; i < 4; i++) {
      const x = 0.688 + i * 0.04
      patch(
        g,
        m.metal,
        3,
        2,
        (u, v) =>
          face(
            s * (x + 0.032 * u),
            y + v * 0.021 + 0.021 * (x - 0.69),
            -0.012 + 0.004 * Math.sin(Math.PI * u),
          ),
        s < 0,
      )
    }
  // Return the lower cheek into the mouth, under the auxiliary lights.
  patch(
    g,
    m.carbon,
    13,
    4,
    (u, v) => {
      const x = mix(0.54, 0.884, u)
      const y = 0.159 + 0.063 * u ** 2 + 0.023 * v
      return face(s * x, y, 0.043 * (1 - v) + 0.018 * u)
    },
    s < 0,
  )
  patch(
    g,
    m.paint,
    14,
    5,
    (u, v) => {
      const x = mix(0.352 + v * 0.047, 0.645, u)
      const y = 0.337 + 0.041 * u + v * (0.156 - 0.052 * u)
      return face(s * x, y, 0.002 + 0.026 * Math.sin(Math.PI * u) * Math.sin(v * Math.PI))
    },
    s < 0,
  )
  const cover: Outline = [
    [0.414, 0.589],
    [0.428, 0.608],
    [0.494, 0.622],
    [0.78, 0.664],
    [0.908, 0.67],
    [0.914, 0.639],
    [0.871, 0.582],
    [0.8, 0.54],
    [0.685, 0.519],
    [0.519, 0.517],
    [0.454, 0.54],
    [0.422, 0.564],
  ]
  inlet(housing, cover, s, 0.049, m.black)
  poly(lens, cover, 0.016, s)
  for (let i = 0; i < 2; i++) {
    const x = 0.526 + i * 0.179,
      y = 0.566 + i * 0.028
    for (const [mat, r1, r2, d1, d2] of [
      [m.black, 0.034, 0.046, -0.009, -0.036],
      [m.metal, 0.03, 0.034, -0.012, -0.009],
      [m.glass, 0.001, 0.03, 0.002, -0.013],
    ] as const) {
      patch(
        g,
        mat,
        20,
        3,
        (u, v) => {
          const a = 2 * Math.PI * u,
            r = mix(r1, r2, v)
          return face(s * (x + r * Math.cos(a)), y + 0.86 * r * Math.sin(a), mix(d1, d2, v * v))
        },
        s > 0,
      )
    }
    const guide: Outline = [
      [x + 0.051, y + 0.039],
      [x + 0.108, y + 0.047],
      [x + 0.082, y - 0.043],
      [x + 0.063, y - 0.045],
      [x + 0.071, y + 0.026],
      [x + 0.048, y + 0.031],
    ]
    poly(light, guide, 0.006, s)
  }
  return face(s * 0.705, 0.594, 0.026)
}

// The laser-style rear light folds around the shoulder. Carry the same three
// guides onto the side panel, so that there is no floating strip in profile.
export function m4Rear(
  g: THREE.Group,
  m: Paints,
  panel: Bumper,
  base: Shell,
  mesh: Material,
  s: number,
  smoked: Material,
  lit: Material,
) {
  const { face, poly, z, inlet } = panel
  const lens: Outline = [
    [0.299, 0.733],
    [0.567, 0.754],
    [0.812, 0.778],
    [0.897, 0.758],
    [0.91, 0.631],
    [0.847, 0.602],
    [0.677, 0.603],
    [0.598, 0.661],
    [0.392, 0.673],
  ]
  inlet(m.black, lens, s, 0.041, m.black)
  poly(smoked, lens, 0.012, s)
  function side(t: number, y: number, d: number): XYZ {
    const pz = z - 0.34 * t,
      w = base.width(pz)
    const h = base.deck(w, pz)
    const x = base.panelWidth(pz, (y - 0.142) / (h - 0.142))
    return base.corner(s * (x + d), y, pz)
  }
  function wrap(t: number, y: number, d: number): XYZ {
    const start = face(s * 0.883, y, d)
    const end = side(t, y, d)
    return [mix(start[0], end[0], Math.min(1, t * 3)), y, mix(start[2], end[2], Math.min(1, t * 2.8))]
  }
  patch(g, smoked, 20, 6, (u, v) => wrap(u, 0.62 + u * 0.093 + v * (0.138 - 0.119 * u), 0.013), s > 0)
  for (let i = 0; i < 3; i++) {
    const y = 0.72 - i * 0.012
    const x = 0.811 - i * 0.042
    const points: XYZ[] = [
      face(s * (0.354 + 0.035 * i), y, 0.021),
      face(s * 0.591, y + 0.009, 0.022),
      face(s * (x - 0.065), y + 0.012, 0.024),
      face(s * (x - 0.019), 0.757 - i * 0.012, 0.024),
      face(s * x, 0.754 - i * 0.012, 0.024),
      face(s * (x + 0.028), 0.674 - i * 0.013, 0.024),
      face(s * (x + 0.045), 0.661 - i * 0.019, 0.024),
      face(s * 0.878, 0.669 - 0.017 * i, 0.024),
      wrap(0.23, 0.691 - i * 0.012, 0.022),
      wrap(0.5, 0.714 - i * 0.01, 0.022),
      wrap(0.89 - 0.13 * i, 0.712 + i * 0.006, 0.02),
    ]
    const { geometry } = tube(g, lit, points, 0.0043, 5, 44)
    const { normal, position } = geometry.attributes
    lensOptics(geometry, (j) =>
      position.getZ(j) < z - 0.12 ? s * normal.getX(j) > 0.7 : normal.getZ(j) > 0.7,
    )
  }
  panel.line(
    m.shade,
    [
      [0.602, 0.828],
      [0.615, 0.646],
      [0.549, 0.554],
      [0.49, 0.516],
      [0, 0.514],
    ],
    0.006,
    0.018,
    s,
  )
  inlet(
    mesh,
    [
      [0.741, 0.537],
      [0.857, 0.546],
      [0.888, 0.508],
      [0.873, 0.245],
      [0.771, 0.233],
      [0.728, 0.362],
    ],
    s,
    0.086,
  )
}

export function m4Valance(g: THREE.Group, m: Paints, panel: Bumper) {
  const { face } = panel
  patch(
    g,
    m.carbon,
    48,
    12,
    (u, v) => {
      const t = 2 * u - 1
      const y = mix(0.148, 0.56 + 0.032 * t ** 4, v)
      return face(
        t * (0.728 - 0.048 * Math.sin(v * Math.PI)),
        y,
        0.014 + 0.054 * Math.sin(Math.PI * v) ** 2,
      )
    },
    true,
  )
  patch(
    g,
    m.black,
    32,
    5,
    (u, v) => face((2 * u - 1) * (0.701 - 0.098 * v), 0.15 + 0.186 * v, 0.075 + 0.008 * v),
    true,
  )
  // Air channels continue upwards from the diffuser. Rounded shoulder
  // edges give a grazing reflection on the otherwise unlit underside.
  for (const x of [-0.435, -0.253, 0.253, 0.435]) {
    patch(
      g,
      m.carbon,
      4,
      4,
      (u, v) =>
        face(
          x * (1 - v * 0.104) + (u - 0.5) * 0.027,
          0.168 + v * 0.154,
          0.074 + 0.011 * v + 0.021 * Math.sin(u * Math.PI) * (1 - v),
        ),
      true,
    )
  }
  for (const side of [-1, 1]) {
    panel.line(
      m.shade,
      [
        [0, 0.592],
        [0.479, 0.589],
        [0.551, 0.616],
      ],
      0.006,
      0.012,
      side,
    )
    patch(
      g,
      m.carbon,
      10,
      6,
      (u, v) =>
        face(side * mix(0.61 + 0.118 * (1 - v), 0.738, u), 0.151 + 0.188 * v, 0.089 - 0.069 * u * u),
      side > 0,
    )
    patch(
      g,
      m.carbon,
      11,
      4,
      (u, v) => face(side * mix(0.69, 0.872, u), 0.169 + 0.077 * v + 0.025 * u, 0.025 * (1 - u)),
      side > 0,
    )
  }
  patch(
    g,
    m.carbon,
    24,
    3,
    (u, v) => face((2 * u - 1) * 0.615, 0.335 + 0.041 * v, 0.083 - 0.016 * v),
    true,
  )
}
