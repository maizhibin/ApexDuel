import * as THREE from 'three'
import { clamp, mix } from '../game/circuit.ts'
import { numberText } from '../game/livery.ts'
import type { XYZ } from './graphics.ts'
import { lightStrip, patch } from './gt-body.ts'
import { lettering, wingGraphic } from './livery.ts'
import {
  attach,
  blade,
  body,
  box,
  type Material,
  type Paints,
  rainLamp,
  rod,
  standard,
  tailpipe,
} from './parts.ts'
import type { Surface } from './prototype-body.ts'
import { brand, marque, tube } from './trim.ts'

export function headlamps(g: THREE.Group, m: Paints, p: Surface, mesh: Material) {
  const { nova, z0, shoulder } = p
  const led = new THREE.MeshBasicMaterial({ color: nova ? '#d4fcff' : '#ffedac' })
  const glass = standard('#6e8ba6', {
    roughness: 0.109,
    metalness: 0.65,
    transparent: true,
    depthWrite: false,
    opacity: 0.29,
  })
  const sources: XYZ[] = []
  for (const s of [-1, 1]) {
    const face = (u: number, v: number, offset = 0) => p.noseFace(s, u, v, offset)
    patch(g, m.paint, 16, 9, (u, v) => face(u, v), s < 0)
    patch(
      g,
      mesh,
      10,
      5,
      (u, v) => face(0.102 + u * 0.721, 0.12 + v * (nova ? 0.34 : 0.391), 0.006),
      s < 0,
    )
    for (let i = 0; i < 2; i++)
      patch(
        g,
        m.carbon,
        8,
        1,
        (u, v) => face(0.112 + u * 0.711, 0.204 + 0.128 * i + 0.026 * v, 0.011),
        s < 0,
      )

    // Bend one optical cover over the leading edge of each wheel fairing.
    const lens = (u: number, v: number, lift = 0): XYZ => {
      const t = nova ? 0.112 + 0.71 * u + 0.103 * v : 0.117 + 0.757 * u
      if (v < 0.18) return face(t, 0.674 + (v * 0.326) / 0.18, lift)
      const rise = (v - 0.18) / 0.82
      const d = nova ? (0.352 + 0.139 * u) * rise : (0.277 + 0.091 * Math.sin(u * Math.PI)) * rise
      const [x, y, z] = shoulder(s, t, z0 + d, lift)
      return [x, y, z - lift * (1 - rise)]
    }
    patch(g, m.black, 16, 18, (u, v) => lens(u, v, 0.005), s < 0)
    patch(g, glass, 16, 18, (u, v) => lens(u, v, 0.026), s < 0)
    const lines = nova
      ? [
          [
            [0.148, 0.123],
            [0.27, 0.254],
            [0.464, 0.458],
            [0.826, 0.919],
          ],
          [
            [0.624, 0.422],
            [0.868, 0.592],
            [0.867, 0.271],
            [0.71, 0.113],
          ],
          [
            [0.13, 0.244],
            [0.119, 0.525],
            [0.271, 0.831],
          ],
        ]
      : [
          [
            [0.078, 0.181],
            [0.098, 0.118],
            [0.447, 0.097],
            [0.815, 0.111],
            [0.908, 0.193],
          ],
        ]
    for (const line of lines) {
      const curve = new THREE.SplineCurve(line.map(([u, v]) => new THREE.Vector2(u, v)))
      tube(
        g,
        led,
        curve.getPoints(15).map(({ x, y }) => lens(x, y, 0.017)),
        0.01,
        5,
        16,
      )
    }
    for (const c of [0.282, 0.716]) {
      const height = nova ? (c < 0.5 ? 0.579 : 0.306) : 0.49
      const radius = nova ? 0.116 : 0.184
      function ring(mat: Material, inner: number, outer: number, layer: number) {
        patch(
          g,
          mat,
          20,
          2,
          (u, v) => {
            const a = 2 * Math.PI * u
            const d = radius * mix(inner, outer, v)
            return lens(c + Math.cos(a) * d, height + Math.sin(a) * d * (nova ? 0.569 : 0.766), layer)
          },
          s > 0,
        )
      }
      ring(m.metal, 0.754, 1.08, 0.009)
      ring(led, 0.636, 0.824, 0.014)
      ring(m.glass, 0.003, 0.648, 0.015)
      if (c < 0.5) sources.push(lens(c, height, 0.037))
    }
    if (nova) {
      // The two stacked dive planes are open at the back.
      for (let i = 0; i < 2; i++)
        patch(
          g,
          i ? m.carbon : m.accent,
          4,
          10,
          (u, v) => {
            const z = z0 + 0.063 + v * 0.382
            const [x, , depth] = shoulder(s, 1, z)
            return [
              x + s * (0.061 * u - 0.034) * (1 - v ** 2),
              0.185 + i * 0.084 + 0.147 * v * v + 0.025 * u,
              depth - 0.058 * u,
            ]
          },
          s < 0,
        )
    }
  }
  return sources
}

export function aero(g: THREE.Group, m: Paints, p: Surface) {
  const { nova, dome, profile, spec } = p
  const y = nova ? 1.018 : 0.891
  const z = spec.length / 2 - 0.054
  const w = nova ? 0.99 : 0.926
  const graphic = standard('#ffffff', {
    map: wingGraphic(brand[p.model], m),
    roughness: 0.41,
    metalness: 0.26,
  })
  const badge = new THREE.MeshBasicMaterial({
    map: m.texture(512, 112, (ctx, { raceNumber, palette, pattern }) => {
      ctx.fillStyle = '#0b0f19'
      ctx.fillRect(0, 0, 512, 112)
      const panel = pattern === 5 ? '#eceef1' : palette.accent
      ctx.fillStyle = panel
      ctx.fillRect(0, 0, 108, 112)
      ctx.fillStyle = lettering(panel)
      ctx.textAlign = 'center'
      ctx.font = 'italic 900 82px Barlow,sans-serif'
      ctx.fillText(numberText(raceNumber), 54, 85, 99)
      ctx.fillStyle = '#ffffff'
      ctx.font = 'italic 900 76px Barlow,sans-serif'
      ctx.fillText(marque[p.model], 309, 82, 354)
    }),
  })
  const foil = (u: number, v: number, dy = 0): XYZ => {
    const a = 2 * u - 1
    return [
      a * w,
      y + 0.102 * (v - 0.16) ** 2 + 0.034 * a ** 2 + dy,
      z - (nova ? 0.391 : 0.344) * (1 - v) + 0.031 * a * a,
    ]
  }
  patch(g, nova ? m.carbon : m.paint, 26, 8, (u, v) => foil(u, v))
  patch(g, m.carbon, 26, 8, (u, v) => foil(u, v, -0.037), true)
  patch(g, m.carbon, 26, 1, (u, v) => foil(u, 0, -0.037 * (1 - v)), false)
  patch(g, graphic, 26, 3, (u, v) => foil(u, 1, -0.075 + v * 0.107), true)
  patch(g, m.accent, 26, 1, (u, v) => foil(u, 1, 0.032 + v * 0.012), true)
  if (nova) {
    // Spine, roof scoop and a tall dorsal fin supporting the rear plane.
    blade(g, m.paint, 0, 0.023, [
      [0.316, 0.988],
      [0.476, 1.124],
      [1.79, 1.094],
      [2.08, 1.029],
      [2.191, 0.97],
      [2.161, 0.491],
      [1.85, 0.557],
      [1.282, 0.688],
    ])
    tube(
      g,
      m.accent,
      [
        [0, 1.122, 0.475],
        [0, 1.111, 1.047],
        [0, 1.094, 1.788],
        [0, 1.026, 2.081],
      ],
      0.01,
      5,
      18,
    )
    body(
      g,
      m.carbon,
      [
        [-0.154, 0, 0.121, 1.029, 1.131],
        [0.046, 0, 0.166, 1.021, 1.18],
        [0.34, 0, 0.14, 1.007, 1.166],
        [0.804, 0, 0.082, 0.879, 0.989],
      ],
      0.68,
    )
    box(g, m.black, [0, 1.077, -0.154], [0.184, 0.062, 0.017], 0.008)
    for (const s of [-1, 1]) {
      patch(
        g,
        badge,
        1,
        1,
        (u, v) => [s * 0.019, 0.917 + v * 0.142, 1.495 + s * (0.5 - u) * 0.653],
        true,
      )
      blade(g, m.carbon, 0.38 * s, 0.028, [
        [1.71, 0.527],
        [1.766, 0.523],
        [2.041, 0.929],
        [2.248, 1.034],
        [2.254, 1.097],
        [2.119, 1.089],
        [1.97, 0.988],
      ])
      blade(g, m.carbon, 0.99 * s, 0.019, [
        [1.977, 1.11],
        [2.033, 1.177],
        [2.472, 1.192],
        [2.489, 1.119],
        [2.371, 1.009],
        [2.439, 0.928],
        [2.204, 0.913],
        [2.096, 1.046],
      ])
      blade(g, m.accent, 1.004 * s, 0.004, [
        [2.053, 1.131],
        [2.445, 1.149],
        [2.386, 1.083],
        [2.304, 1.068],
      ])
    }
  } else {
    // Orion carries the foil between swept extensions of both fenders.
    attach(g, new THREE.PlaneGeometry(0.583, 0.119), badge, [0, 0.389, p.z1 + 0.047])
    for (const s of [-1, 1]) {
      blade(g, m.paint, 0.909 * s, 0.036, [
        [1.533, 0.767],
        [1.733, 0.781],
        [2.113, 0.953],
        [2.345, 1.048],
        [2.566, 1.068],
        [2.569, 0.807],
        [2.391, 0.564],
        [1.872, 0.554],
      ])
      blade(g, m.carbon, 0.931 * s, 0.008, [
        [1.771, 0.757],
        [2.421, 0.978],
        [2.553, 0.973],
        [2.546, 0.926],
        [2.301, 0.853],
      ])
      blade(g, m.accent, 0.937 * s, 0.006, [
        [1.937, 0.765],
        [2.541, 0.879],
        [2.508, 0.839],
        [2.284, 0.798],
      ])
    }
    body(
      g,
      m.paint,
      [
        [0.096, 0, 0.133, 1.068, 1.148],
        [0.302, 0, 0.173, 1.021, 1.166],
        [0.738, 0, 0.181, 0.851, 1.046],
        [1.704, 0, 0.119, 0.614, 0.744],
      ],
      0.91,
    )
    box(g, m.black, [0, 1.115, 0.095], [0.211, 0.048, 0.017], 0.008)
  }
  const roof = dome(-0.263, profile.roof[1] - 0.168)
  rod(g, m.carbon, roof, [roof[0], roof[1] + 0.16, roof[2] + 0.042], 0.006, 0.002)
}

export function tail(
  g: THREE.Group,
  m: Pick<Paints, 'paint' | 'carbon' | 'black' | 'metal'>,
  p: Surface,
  mesh: Material,
  lit: Material,
): XYZ {
  const { z1, nova } = p
  const [inner, w] = p.pods(z1)
  const rear = (x: number, y: number, layer = 0): XYZ => {
    const t = clamp((Math.abs(x) - inner) / (w - inner), 0, 1)
    return [x, y, z1 - 0.073 * t ** 3 + layer]
  }
  const panel = (u: number, v: number, layer = 0): XYZ => {
    const x = (u * 2 - 1) * w
    const t = Math.abs(x)
    const r = clamp((t - inner) / (w - inner), 0, 1)
    const top = t < inner ? p.deck(t / p.hull(z1)[0], z1)[1] : p.shoulder(1, r, z1)[1]
    return rear(x, mix(nova ? 0.282 : 0.226, top, v), layer)
  }
  patch(g, m.paint, 68, 6, (u, v) => panel(u, v), true)
  const grille = patch(
    g,
    mesh,
    60,
    5,
    (u, v) => panel(0.021 + u * 0.958, 0.063 + v * 0.704, 0.007),
    true,
  )
  // The air outlet is almost two metres wide but only a few centimetres
  // tall. Project in metres so the honeycomb cells keep their proportions.
  const { position, uv } = grille.geometry.attributes
  for (let i = 0; i < position.count; i++) uv.setXY(i, position.getX(i) * 4, position.getY(i) * 4)
  const led = (s: number, t: number, dy = 0, layer = 0.025): XYZ => {
    const h = nova ? 0.396 + 0.131 * t ** 1.619 : 0.466 + 0.046 * t
    return rear(s * t * w, h + dy, layer)
  }
  const pipe = (x: number, y: number) => {
    const pt = rear(x, y)
    tailpipe(g, m, [x, y, pt[2] - 0.015], [x, y, pt[2] + 0.096], 0.065, 0.078)
  }
  for (const s of [-1, 1]) {
    const track = (u: number) => mix(nova ? 0 : 0.446, 0.938, u)
    patch(g, m.black, 23, 2, (u, v) => led(s, track(u), 0.121 * (v - 0.5)), s > 0)
    // A single sweeping guide across the Nova spine, split guides on Orion.
    // Inset, slanted elements form the second row without overlapping the tip.
    lightStrip(
      g,
      lit,
      24,
      (u, v) => led(s, track(u), (nova ? 0.006 : 0.026) + 0.023 * (v - 0.5), 0.037),
      s > 0,
    )
    const count = nova ? 8 : 5
    for (let i = 0; i < count; i++) {
      lightStrip(
        g,
        lit,
        4,
        (u, v) => {
          const t = track(mix(nova ? 0.31 : 0.029, 0.952, (i + u * 0.81 + 0.19 * v) / count))
          const h = nova ? -0.018 - 0.031 * (1 - t) : -0.027
          return led(s, t, h + (v - 0.5) * (nova ? 0.028 - 0.017 * t : 0.017), 0.037)
        },
        s > 0,
      )
    }
    if (nova) {
      pipe(s * 0.097, 0.293)
      blade(g, m.carbon, s * 0.731, 0.029, [
        [1.804, 0.394],
        [2.358, 0.526],
        [2.453, 0.357],
        [2.47, 0.079],
        [2.124, 0.066],
        [1.699, 0.17],
      ])
    } else {
      pipe(s * 0.567, 0.332)
      lightStrip(
        g,
        lit,
        1,
        (u, v) => led(s, track(0.912 + 0.042 * v + u * 0.046), -0.035 + 0.071 * u, 0.037),
        s < 0,
      )
      for (const x of [0.711, 0.792]) {
        const [a, y, z] = rear(s * x, 0.36, 0.026)
        attach(g, new THREE.CircleGeometry(0.04, 16), m.black, [a, y, z - 0.006])
        lightStrip(
          g,
          lit,
          16,
          (u, v) => {
            const angle = 2 * Math.PI * u
            const r = 0.02 + 0.012 * v
            return [a + r * Math.cos(angle), y + r * Math.sin(angle), z]
          },
          false,
        )
        attach(g, new THREE.CircleGeometry(0.012, 12), m.metal, [a, y, z - 0.004])
      }
    }
    // Venturi tunnels and vertical fences become visible from a low chase view.
    for (const t of [0.122, 0.347, 0.594, 0.837]) {
      const x = t * s
      blade(g, m.carbon, x, 0.014, [
        [z1 - 0.418, 0.089],
        [z1 - 0.421, 0.216],
        [z1 + 0.037, nova ? 0.312 : 0.253],
        [z1 + 0.045, 0.101],
        [z1 - 0.126, 0.067],
      ])
    }
    patch(
      g,
      m.carbon,
      12,
      7,
      (u, v) => rear(s * u * w, 0.081 + 0.018 * u + v ** 2 * (nova ? 0.191 : 0.158), -0.55 + 0.601 * v),
      s < 0,
    )
  }
  if (!nova) box(g, m.carbon, [0, 0.389, z1 + 0.017], [0.658, 0.144, 0.052], 0.019)
  rainLamp(g, m, lit, [0, nova ? 0.157 : 0.196, z1 + 0.058])
  const x = nova ? 0.765 : 0.698
  const y = led(1, x / w)[1]
  return [-x, y, z1 + 0.094]
}
