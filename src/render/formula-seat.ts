import * as THREE from 'three'
import { clamp } from '../game/circuit.ts'
import type { Car, Race } from '../game/race.ts'
import type { Tyre } from '../game/setup.ts'
import { wheelScale } from './cockpit-layout.ts'
import { glass } from './dashboard.ts'
import type { XYZ } from './graphics.ts'
import { body, box, combine, paints, rod, wheel } from './parts.ts'
import { inscription, type Trim, tube } from './trim.ts'
import { steerWheel, suspension, tyreRadius, updateDiscs } from './wheels.ts'

export function openCabin(
  g: THREE.Group,
  m: Trim,
  id: number,
  seat: XYZ,
  texture: THREE.Texture,
  compound: Tyre,
) {
  // Wheel rims use the same accent as the exterior. No body wrap is needed.
  const exterior = paints(id, compound, { ...m.livery, pattern: 0 })
  const front = new THREE.Group()
  const tub = new THREE.Group()
  g.add(front, tub)
  const tyres = [-1, 1].map((side) => {
    const tyre = wheel(side, true, exterior)
    tyre.position.z -= seat[2]
    front.add(tyre)
    for (const z of [-1.72, -2.04]) {
      for (const y of [-0.314, -0.552]) {
        rod(front, m.carbon, [0.14 * side, y, -1.16], [0.796 * side, y - 0.036, z], 0.026)
      }
    }
    rod(front, m.gunmetal, [0.186 * side, -0.225, -1.47], [0.77 * side, -0.597, -1.85], 0.018)
    rod(front, m.rim, [0.137 * side, -0.405, -1.34], [0.75 * side, -0.429, -1.783], 0.011)
    const mirror = new THREE.Group()
    front.add(mirror)
    mirror.position.set(side * 0.636, -0.023, -0.938)
    mirror.rotation.y = -0.28 * side
    box(mirror, m.paint, [0, 0, -0.016], [0.197, 0.097, 0.053], 0.02)
    box(mirror, m.rubber, [0, 0, 0.008], [0.189, 0.085, 0.016], 0.007)
    glass(mirror, texture, [0, 0, 0.017], 0.176, 0.071, side < 0 ? 0 : 0.43, side < 0 ? 0.57 : 1)
    rod(mirror, m.carbon, [0, -0.027, -0.022], [-side * 0.19, -0.247, 0.097], 0.013)
    rod(mirror, m.black, [side * 0.058, -0.033, -0.025], [-side * 0.175, -0.247, 0.087], 0.007)
    combine(mirror)
    const sill: XYZ[] = [
      [side * 0.254, -0.245, -1.12],
      [side * 0.272, -0.222, -0.799],
      [side * 0.298, -0.187, -0.41],
      [side * 0.234, -0.163, -0.13],
      [side * 0.247, -0.121, 0.06],
      [side * 0.245, -0.086, 0.32],
    ]
    tube(tub, m.paint, sill, 0.054, 16, 38)
    tube(
      tub,
      m.rubber,
      sill.map(([x, y, z]) => [x - side * 0.049, y - 0.016, z]),
      0.029,
      16,
      38,
    )
    tube(
      tub,
      m.carbon,
      [
        [side * 0.42, -0.328, -1.08],
        [side * 0.452, -0.294, -0.788],
        [side * 0.505, -0.253, -0.48],
        [side * 0.521, -0.18, -0.239],
        [side * 0.452, -0.16, 0.105],
        [side * 0.38, -0.107, 0.35],
      ],
      0.096,
    )
    return tyre
  })
  body(
    front,
    m.paint,
    [
      [-2.754, 0, 0.114, -0.641, -0.445],
      [-2.32, 0, 0.138, -0.492, -0.328],
      [-1.7, 0, 0.191, -0.471, -0.222],
      [-1.21, 0, 0.273, -0.487, -0.156],
      [-0.759, 0, 0.336, -0.465, -0.134],
    ],
    0.52,
  )
  for (const s of [-1, 1])
    rod(front, m.white, [0.063 * s, -0.19, -1.115], [0.045 * s, -0.32, -2.29], 0.012)
  // The monocoque continues all the way to the seat under the arms.
  box(tub, m.deep, [0, -0.675, -0.56], [1.37, 0.115, 1.28], 0.035)
  for (const side of [-1, 1]) {
    box(tub, m.carbon, [side * 0.36, -0.478, -0.39], [0.212, 0.474, 1.5], 0.035).rotation.z =
      -side * 0.135
    box(tub, m.cloth, [side * 0.257, -0.255, 0.065], [0.147, 0.237, 0.44], 0.04)
    rod(tub, m.carbon, [side * 0.319, -0.058, -0.187], [side * 0.295, -0.15, -0.124], 0.042, 0.046)
    rod(tub, m.gunmetal, [side * 0.319, -0.059, -0.186], [side * 0.311, -0.086, -0.159], 0.044)
    box(tub, m.rubber, [side * 0.522, -0.481, -0.738], [0.177, 0.4, 0.52], 0.042)
  }
  box(front, m.carbon, [0, -0.45, -0.824], [0.681, 0.609, 0.143], 0.046)
  box(front, m.deep, [0, -0.553, -0.757], [0.47, 0.605, 0.12], 0.042)
  // Open cockpit protection ring. A narrow centre spar leaves the apex visible.
  const ring: [number, number, number][] = [
    [-0.312, -0.079, -0.173],
    [-0.372, 0.092, -0.342],
    [-0.34, 0.176, -0.452],
    [-0.176, 0.204, -0.627],
    [0, 0.22, -0.68],
    [0.176, 0.204, -0.627],
    [0.34, 0.176, -0.452],
    [0.372, 0.092, -0.342],
    [0.312, -0.079, -0.173],
  ]
  tube(tub, m.carbon, ring, 0.035, 16, 56)
  tube(
    tub,
    m.paint,
    ring.map(([x, y, z]) => [x, y + 0.011, z + 0.012]),
    0.03,
    14,
    56,
  )
  // Keep the central post narrow relative to the road in each viewport.
  const post = rod(front, m.carbon, [0, -0.186, -1.07], [0, 0.218, -0.684], 0.014, 0.018)
  post.scale.x = 0.52
  inscription(tub, [0, 0.207, -0.635], 0.158, 0.025, (ctx) => {
    ctx.font = 'italic 900 166px Barlow, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillStyle = '#fafafa'
    ctx.fillText('APEX', 384, 149)
  })
  combine(front)
  combine(tub)
  return (aspect: number, car: Car, _placement: unknown, race: Race) => {
    updateDiscs(exterior.discs, car, race.sky)
    const width = clamp(aspect / 1.68, 0.135, 1.15)
    // The hoop and its mounting feet must stay attached even when the
    // mirrors and front wheels move inward for a split-screen viewport.
    tub.scale.x = Math.max(width, 0.96 * wheelScale(aspect))
    front.scale.x = width
    const ride = suspension(race.circuit, car.distance + car.coast, car.offset, false)
    const radius = tyreRadius(undefined, true)
    for (const tyre of tyres) {
      tyre.position.y = radius - seat[1] - (ride?.travel ?? 0)
      steerWheel(tyre, car.spec, car.rack, car.spin / radius)
    }
  }
}
