import * as THREE from 'three'
import { mix } from '../game/circuit.ts'
import type { XYZ } from './graphics.ts'
import { canopy, type GT, patch, type Shell, shapes } from './gt-body.ts'
import { attach, box, type Paints, rod, standard } from './parts.ts'
import { tube } from './trim.ts'

// The car remains populated when another driver looks through the glass. Only
// model what is visible above the belt line, using the actual roof profile.
export function occupant(g: THREE.Group, m: Paints, model: GT, base: Shell) {
  const [nose, front, back, tail, h, w] = shapes[model].cabin
  const deck = base.deck
  const seat = mix(front, back, 0.512)
  const y = h - 0.077
  const steel = standard('#5c6269', { metalness: 0.53, roughness: 0.42 })
  patch(g, m.black, 28, 35, (u, v) => {
    const x = (2 * u - 1) * (w - 0.012),
      z = mix(nose + 0.023, tail - 0.031, v)
    return [x, deck(x, z) - 0.065, z]
  })
  box(g, m.black, [0, h - 0.077, (front + back) / 2], [w * 1.27, 0.032, back - front - 0.08], 0.014)
  const dash = seat - 0.47
  const screen = canopy(model, base)
  // Follow the lower corners of the windscreen so the dash never pokes
  // through a low A-pillar, even on models with a high central bonnet.
  const fascia = (u: number, v: number, d = 0): XYZ => {
    const z = mix(nose + 0.071, dash, v)
    const t = 2 * u - 1
    const width = screen.widthAt(z)
    const x = t * Math.min(0.714, width * 0.981)
    const glass = screen.top(x / width, z)[1]
    const top = deck(0, nose) + 0.043 - 0.021 * t ** 4 - 0.017 * v ** 6
    return [x, Math.min(top, glass - 0.027) - d, z]
  }
  patch(g, m.black, 16, 7, fascia)
  patch(g, m.black, 16, 1, (u, v) => fascia(u, 1, 0.132 * (1 - v)), true)
  for (const edge of [0, 1])
    patch(g, m.black, 7, 1, (u, v) => fascia(edge, u, 0.132 * (1 - v)), edge === 0)
  box(g, m.carbon, [-0.32, y - 0.237, dash - 0.06], [0.424, 0.161, 0.235], 0.06)
  for (const s of [-1, 1]) {
    const x = s * w * 0.683
    const a = h - 0.129
    const top = back - 0.044
    const foot = mix(back, tail, 0.62)
    const lo = deck(0.51, foot) + 0.021
    rod(g, steel, [x, a, top], [-x, lo, foot], 0.023)
    rod(g, steel, [x, a, top], [x * 1.071, lo - 0.046, foot], 0.024)
    rod(g, steel, [x, a, top], [x * 1.175, 0.725, back + 0.072], 0.022)
    tube(
      g,
      steel,
      [
        [x * 1.205, deck(0.51, nose), nose + 0.191],
        [x * 1.084, a - 0.037, front + 0.032],
        [x, y - 0.028, front + 0.145],
        [x, a, top],
      ],
      0.022,
      8,
      14,
    )
    rod(g, m.black, [x, a, top], [x, y - 0.031, front + 0.14], 0.024)
  }
  rod(g, steel, [-0.546, y - 0.045, back], [0.546, y - 0.045, back], 0.022)
  const driver = -0.329
  rod(g, m.black, [driver, y - 0.252, seat - 0.386], [driver, y - 0.277, dash - 0.069], 0.029)
  box(g, m.rubber, [driver, y - 0.24, seat - 0.375], [0.212, 0.123, 0.057], 0.024)
  box(g, m.carbon, [driver, h - 0.234, seat + 0.151], [0.365, 0.268, 0.069], 0.028)
  for (const s of [-1, 1]) {
    tube(
      g,
      m.carbon,
      [
        [driver + s * 0.143, y - 0.243, seat - 0.013],
        [driver + s * 0.195, y - 0.284, seat - 0.237],
        [driver + s * 0.129, y - 0.227, seat - 0.34],
      ],
      0.047,
      9,
      8,
    )
    rod(
      g,
      m.accent,
      [driver + s * 0.137, y - 0.27, seat - 0.343],
      [driver + s * 0.129, y - 0.201, seat - 0.376],
      0.039,
    )
    box(g, m.black, [driver + s * 0.16, h - 0.174, seat + 0.068], [0.049, 0.15, 0.22], 0.02)
    rod(
      g,
      m.paint,
      [driver + s * 0.088, y - 0.188, seat + 0.131],
      [driver + s * 0.114, y - 0.23, seat - 0.089],
      0.024,
    )
  }
  const helmet = attach(g, new THREE.SphereGeometry(0.144, 24, 15), m.white, [
    driver,
    y - 0.121,
    seat - 0.024,
  ])
  helmet.scale.set(0.889, 0.98, 1.138)
  const visor = attach(g, new THREE.SphereGeometry(0.152, 24, 14), m.glass, [
    driver,
    y - 0.124,
    seat - 0.046,
  ])
  visor.scale.set(0.864, 0.372, 1.1)
  const lid = attach(g, new THREE.SphereGeometry(0.155, 22, 10), m.white, [
    driver,
    y - 0.064,
    seat - 0.028,
  ])
  lid.scale.set(0.82, 0.584, 1)
  const grip = attach(g, new THREE.TorusGeometry(0.148, 0.018, 8, 26), m.black, [
    driver,
    y - 0.246,
    seat - 0.387,
  ])
  grip.rotation.x = -0.37
}
