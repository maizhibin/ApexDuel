import * as THREE from 'three'
import { mix } from '../game/circuit.ts'
import type { Prototype } from '../game/vehicles.ts'
import type { XYZ } from './graphics.ts'
import { patch, raceDecal, windshieldBanner } from './gt-body.ts'
import { attach, body, box, type Material, type Paints, rod, standard } from './parts.ts'
import { aero, headlamps, tail } from './prototype-aero.ts'
import {
  archRadius,
  forebodyEnd,
  prototypeNose,
  prototypeSurface,
  type Surface,
} from './prototype-body.ts'
import { tube } from './trim.ts'

function hull(g: THREE.Group, m: Paints, p: Surface, mesh: Material) {
  const { z0, z1, deck, axes, nova } = p
  prototypeNose(g, m, p)
  patch(g, m.paint, 24, 48, (u, v) => deck(2 * u - 1, mix(forebodyEnd, z1, v)))
  const wall = (s: number, z: number, v: number): XYZ => {
    const [x, y, d] = deck(s, z)
    return [x * (0.794 + v * 0.206), mix(p.hull(z)[2], y, v), d]
  }
  for (const s of [-1, 1]) {
    patch(g, m.paint, 68, 5, (u, v) => wall(s, mix(z0, z1, u), v), s < 0)
    const keel = (u: number, v: number) => {
      const z = mix(z0, z1, v)
      const [x, y, d] = wall(s, z, 0)
      return [x * u, y, d] as XYZ
    }
    patch(g, m.carbon, 2, 28, keel, s > 0)
  }
  const front = (u: number, v: number, offset = 0): XYZ => {
    const [x, y, z] = deck(u, z0)
    return [x * mix(0.794, 1, v), mix(p.hull(z0)[2], y, v), z - offset]
  }
  patch(g, m.paint, 24, 4, (u, v) => front(2 * u - 1, v))
  if (!nova) {
    const grille = (u: number, v: number, d: number) =>
      front((u * 2 - 1) * (0.672 + 0.193 * v), 0.158 + 0.496 * v, d)
    patch(g, mesh, 18, 3, (u, v) => grille(u, v, 0.008))
    for (const t of [0.198, 0.377, 0.623, 0.802])
      patch(g, m.carbon, 1, 2, (u, v) => grille(t + 0.019 * u, v, 0.014))
    patch(g, m.accent, 20, 1, (u, v) => grille(u, 0.105 * v, 0.016))
  }
  // The lifted nose leaves two real channels above the splitter.
  const tip = -p.spec.length / 2
  const w = p.spec.width / 2
  body(
    g,
    m.carbon,
    [
      [tip, 0, nova ? 0.346 : 0.498, 0.063, 0.101],
      [tip + 0.077, 0, 0.771, 0.061, 0.109],
      [tip + 0.246, 0, w + 0.017, 0.059, 0.119],
      [axes[0] - 0.401, 0, w + 0.018, 0.058, 0.133],
    ],
    0.27,
  )
  body(
    g,
    m.carbon,
    [
      [tip + 0.173, 0, 0.569, 0.078, 0.148],
      [axes[0] + 0.405, 0, 0.591, 0.061, 0.109],
      [0, 0, 0.69, 0.063, 0.112],
      [axes[1] + 0.299, 0, 0.567, 0.146, 0.23],
      [z1 - 0.072, 0, 0.553, 0.224, 0.346],
    ],
    0.43,
  )
  for (const s of [-1, 1]) {
    const ba = axes[0] + 0.394
    const bb = axes[1] - 0.398
    body(
      g,
      m.carbon,
      [
        [ba, 0.762 * s, 0.234, 0.057, 0.158],
        [0, 0.732 * s, 0.241, 0.053, 0.13],
        [bb, 0.758 * s, 0.255, 0.057, 0.154],
      ],
      0.28,
    )
    for (const t of [0.123, nova ? 0.527 : 0.411]) {
      const x = s * t
      const y = t < 0.2 ? 0.214 : nova ? 0.246 : 0.224
      rod(g, m.carbon, [x, 0.085, tip + 0.168], [x, y, tip + (nova ? 0.294 : 0.316)], 0.021, 0.016)
    }
    if (nova) {
      // Fair the two suspension links into the open channels on either
      // side of the narrow nose without closing the space underneath.
      for (const [i, z] of [axes[0] - 0.197, axes[0] + 0.081].entries()) {
        const a = deck(s, z)
        const b = p.shoulder(s, 0, z)
        patch(
          g,
          m.carbon,
          4,
          4,
          (u, v) => [
            mix(a[0] * 0.876, b[0] + s * 0.018, u),
            0.243 + 0.074 * i + 0.114 * u + 0.016 * Math.sin(v * Math.PI),
            z + 0.082 * u + 0.094 * v,
          ],
          s < 0,
        )
      }
      const blade = (u: number, v: number, dy: number): XYZ => [
        s * mix(0.073, 0.704, u),
        0.162 + 0.139 * u ** 2 + v * 0.083 + dy,
        z0 + 0.012 + 0.097 * u ** 2 + 0.343 * v,
      ]
      patch(g, m.paint, 10, 5, (u, v) => blade(u, v, 0), s < 0)
      patch(g, m.accent, 10, 1, (u, v) => blade(u, 0, (v - 1) * 0.033), s < 0)
      patch(g, m.carbon, 10, 3, (u, v) => blade(u, v, -0.033), s > 0)
    } else {
      patch(
        g,
        m.paint,
        4,
        31,
        (u, v) => {
          const z = mix(z0, -0.667, v)
          const a = deck(s * 0.91, z)
          const b = p.shoulder(s, 0.131, z)
          return [
            mix(a[0], b[0], u),
            mix(a[1], b[1], u) - 0.081 * Math.sin(Math.PI * u),
            mix(a[2], b[2], u),
          ]
        },
        s < 0,
      )
    }
    box(g, m.accent, [0.992 * s, 0.129, (ba + bb) * 0.5], [0.018, 0.028, bb - ba])
  }
}

function wheelPods(g: THREE.Group, m: Paints, p: Surface, id: number, mesh: Material) {
  const { axes, flank, shoulder, z0, z1, nova } = p
  const decal = raceDecal(id, p.model, m)
  // Reuse the number section of the door decal for aerial and oncoming views.
  const number = patch(
    g,
    decal,
    10,
    10,
    (u, v) => {
      const z = z0 + 0.104 + v * (nova ? 0.281 : 0.361)
      return p.deck(((1 - 2 * u) * (nova ? 0.093 : 0.133)) / p.hull(z)[0], z, 0.01)
    },
    true,
  )
  if (m.pattern === 0) {
    const uv = number.geometry.getAttribute('uv')
    for (let i = 0; i < uv.count; i++) uv.setX(i, (uv.getX(i) * 200) / 768)
  }
  // Space the cuts by wheel angle, including the nearly vertical ends.
  const zs = [z0]
  function runTo(end: number) {
    const prev = zs[zs.length - 1]
    const count = Math.ceil((end - prev) / 0.052)
    for (let i = 1; i <= count; i++) zs.push(mix(prev, end, i / count))
  }
  for (const axis of axes) {
    runTo(axis - archRadius - 0.002)
    for (let i = 0; i <= 32; i++) zs.push(axis - archRadius * Math.cos((Math.PI * i) / 32))
    zs.push(axis + archRadius + 0.002)
  }
  runTo(z1)
  const at = (u: number) => zs[Math.round(u * (zs.length - 1))]
  for (const s of [-1, 1]) {
    patch(g, m.paint, 16, 48, (u, v) => shoulder(s, u, mix(forebodyEnd, z1, v)), s < 0)
    patch(g, m.paint, zs.length - 1, 10, (u, v) => flank(s, at(u), v), s < 0)
    patch(
      g,
      m.carbon,
      48,
      2,
      (u, v) => {
        const [x, y, z] = shoulder(s, 0, mix(forebodyEnd, z1, u))
        return [x, mix(0.128, y, v), z]
      },
      s > 0,
    )
    for (const axis of axes) {
      const edge = (u: number, r: number): XYZ => {
        const a = u * Math.PI
        const z = axis - r * Math.cos(a)
        const [x] = flank(s, z, 0.062)
        return [x + s * 0.021, 0.341 + r * Math.sin(a), z]
      }
      patch(g, m.carbon, 32, 2, (u, v) => edge(u, archRadius - 0.017 * v), s > 0)
      patch(g, m.shade, 32, 2, (u, v) => edge(u, archRadius + 0.012 * v), s < 0)
      patch(
        g,
        m.black,
        32,
        1,
        (u, v) => {
          const [x, y, z] = edge(u, archRadius - 0.017)
          return [x - s * 0.317 * v, y, z]
        },
        s > 0,
      )
      for (const p of [-1, 1])
        box(g, m.black, [s * 0.826, 0.221, axis + 0.383 * p], [0.319, 0.235, 0.016])
    }
    // A curved inlet after the number panel opens towards the rear wheel.
    const intake = (u: number, v: number, d: number) => {
      const start = nova ? 0.624 - 0.491 * v : 0.53 + 0.193 * (2 * v - 1) ** 2
      return flank(s, mix(start, axes[1] - 0.406, u), 0.111 + 0.76 * v, d)
    }
    patch(g, mesh, 12, 10, (u, v) => intake(u, v, 0.009), s < 0)
    patch(
      g,
      m.carbon,
      5,
      10,
      (u, v) => intake(u * 0.187, v, 0.018 + 0.024 * Math.sin(u * Math.PI)),
      s < 0,
    )
    patch(g, m.accent, 1, 12, (u, v) => intake(0.033 * u, v, 0.027), s < 0)
    for (let i = 0; i < (nova ? 2 : 4); i++) {
      const a = (i + 1) / (nova ? 3 : 5)
      patch(
        g,
        nova ? m.paint : m.carbon,
        6,
        1,
        (u, v) => intake(0.162 + 0.838 * u, a + 0.046 * v, 0.022 + u * 0.012),
        s < 0,
      )
    }
    const w = m.pattern === 0 ? 0.922 : 0.235
    patch(g, decal, 27, 10, (u, v) =>
      flank(s, (nova ? -0.33 : -0.159) + s * w * (0.5 - u), 0.151 + v * 0.632, 0.013),
    )
    // Composite panel splits and captive fasteners mark the removable tail.
    for (const z of [axes[0] + 0.417, axes[1] - 0.415, axes[1] + 0.405]) {
      patch(g, m.carbon, 1, 9, (u, v) => flank(s, z + u * 0.008, v, 0.005), s < 0)
      patch(g, m.carbon, 11, 1, (u, v) => shoulder(s, u, z + 0.008 * v, 0.004), s < 0)
      const [x, y, depth] = flank(s, z + 0.042, 0.753, 0.012)
      rod(g, m.black, [x - s * 0.017, y, depth], [x + s * 0.004, y, depth], 0.026)
      rod(g, m.metal, [x, y, depth], [x + s * 0.008, y, depth], 0.013)
    }
    const outer = (u: number, v: number, d: number) =>
      flank(s, z0 + 0.188 + u * (nova ? 0.241 : 0.282) + v * 0.084, 0.356 + v * 0.382, d)
    patch(g, mesh, 7, 4, (u, v) => outer(u, v, 0.011), s < 0)
    for (let i = 0; i < 3; i++)
      patch(g, m.carbon, 7, 1, (u, v) => outer(u, 0.17 + 0.24 * i + 0.067 * v, 0.022), s < 0)
    patch(
      g,
      m.black,
      6,
      4,
      (u, v) => flank(s, axes[1] + 0.484 + u * 0.298, 0.19 + 0.186 * v, 0.01),
      s < 0,
    )
    for (let i = 0; i < 4; i++)
      patch(
        g,
        m.carbon,
        2,
        2,
        (u, v) =>
          flank(s, axes[1] + 0.503 + 0.064 * i + 0.016 * u + 0.023 * v, 0.186 + 0.193 * v, 0.018),
        s < 0,
      )
    for (let i = 0; i < (nova ? 5 : 3); i++) {
      patch(
        g,
        m.carbon,
        5,
        2,
        (u, v) =>
          shoulder(
            s,
            0.291 + 0.472 * u,
            axes[1] + 0.049 + i * 0.072 + v * 0.04 - u * 0.051,
            0.007 + 0.012 * v,
          ),
        s < 0,
      )
    }
    // Keep the mirror outboard of the canopy and above the front wheel wake.
    const pos: XYZ = [s * 1.037, nova ? 0.681 : 0.71, nova ? -0.756 : -0.552]
    rod(g, m.carbon, shoulder(s, 0.33, pos[2] + 0.082), pos, 0.023, 0.012)
    box(g, m.accent, pos, [0.184, 0.084, 0.124], 0.039).rotation.y = -s * 0.19
    box(g, m.glass, [pos[0], pos[1], pos[2] + 0.052], [0.151, 0.058, 0.022], 0.01).rotation.y = -s * 0.19
  }
}

function canopy(g: THREE.Group, m: Paints, p: Surface) {
  const { profile, dome, nova } = p
  const [a, b] = profile.roof
  const nose = profile.canopy[0][0]
  const tail = profile.canopy[profile.canopy.length - 1][0]
  const glass = standard(nova ? '#132334' : '#1b2e41', {
    metalness: 0.55,
    roughness: 0.109,
    envMapIntensity: 0.96,
    transparent: true,
    opacity: 0.719,
    depthWrite: false,
  })
  patch(g, glass, 36, 25, (u, v) => dome(2 * u - 1, mix(nose, b, v)))
  patch(g, m.paint, 22, 12, (u, v) => dome((2 * u - 1) * 0.521, mix(a, b, v), 0.007))
  patch(g, windshieldBanner(m), 22, 3, (u, v) => dome((1 - 2 * u) * 0.48, a - 0.169 + 0.148 * v, 0.01))
  patch(g, m.paint, 34, 26, (u, v) => dome(2 * u - 1, mix(b, tail, v)))
  for (const s of [-1, 1]) {
    patch(g, m.carbon, 2, 32, (u, v) => dome(s * (0.921 + u * 0.077), mix(nose, b, v), 0.009), s < 0)
    patch(g, m.black, 3, 17, (u, v) => dome(s * (0.469 + u * 0.074), mix(a - 0.185, b, v), 0.011), s < 0)
    patch(
      g,
      m.paint,
      3,
      18,
      (u, v) =>
        dome(s * mix(0.479, 0.981, u), a - 0.176 - u * (nova ? 0.421 : 0.297) + v * 0.055, 0.012),
      s < 0,
    )
    patch(
      g,
      m.black,
      3,
      18,
      (u, v) => dome(s * mix(0.521, 0.984, u), b - 0.16 + 0.086 * u + v * 0.032, 0.011),
      s < 0,
    )
    for (let i = 0; i < (nova ? 4 : 7); i++)
      patch(
        g,
        m.carbon,
        7,
        1,
        (u, v) =>
          dome(s * (0.214 + u * 0.36), b + 0.173 + i * 0.083 + v * 0.048 + u * 0.083, 0.012 + 0.023 * v),
        s < 0,
      )
    const h = dome(0, b)[1]
    rod(g, m.carbon, [s * 0.321, h - 0.091, b - 0.087], [s * 0.369, 0.592, b - 0.009], 0.023)
  }
  const start = dome(-0.25, nose + 0.249, 0.015)
  rod(g, m.carbon, start, dome(0.312, nose + 0.191, 0.023), 0.009)
  rod(g, m.black, dome(-0.093, nose + 0.236, 0.025), dome(0.46, nose + 0.164, 0.023), 0.008)
  const [x, y, z] = profile.seat
  const helmet = attach(g, new THREE.SphereGeometry(0.142, 20, 14), m.white, [x, y + 0.008, z])
  helmet.scale.set(0.89, 1, 1.133)
  const visor = attach(g, new THREE.SphereGeometry(0.145, 20, 12), m.glass, [x, y + 0.007, z - 0.019])
  visor.scale.set(0.912, 0.394, 1.105)
  box(g, m.black, [x, y - 0.103, z + 0.153], [0.326, 0.42, 0.081], 0.034)
  box(g, m.carbon, [x, y - 0.211, z - 0.325], [0.271, 0.153, 0.043], 0.019)
  for (const s of [-1, 1]) {
    tube(
      g,
      m.carbon,
      [
        [x + s * 0.124, y - 0.161, z],
        [x + s * 0.185, y - 0.223, z - 0.151],
        [x + s * 0.129, y - 0.167, z - 0.312],
      ],
      0.044,
      6,
      8,
    )
    rod(g, m.accent, [x + s * 0.129, y - 0.177, z - 0.303], [x + s * 0.119, y - 0.136, z - 0.322], 0.036)
  }
}

export function prototypeBody(
  g: THREE.Group,
  m: Paints,
  id: number,
  model: Prototype,
  mesh: Material,
  light: Material,
) {
  const p = prototypeSurface(model)
  hull(g, m, p, mesh)
  wheelPods(g, m, p, id, mesh)
  canopy(g, m, p)
  const sources = headlamps(g, m, p, mesh)
  const glowPoint = tail(g, m, p, mesh, light)
  aero(g, m, p, id)
  return { shape: undefined, sources, glowPoint }
}
