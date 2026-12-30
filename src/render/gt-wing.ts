import * as THREE from 'three'
import { mix } from '../game/circuit.ts'
import { vehicles } from '../game/vehicles.ts'
import type { XYZ } from './graphics.ts'
import { type GT, patch, type Shell, shapes } from './gt-body.ts'
import { hasFascia, wingEnd } from './gt-fascia.ts'
import { wingGraphic } from './livery.ts'
import { attach, box, type Material, type Paints, rod, standard } from './parts.ts'
import { brand } from './trim.ts'

// Airfoil coordinates, positive Z aft. Preserve the race number on the
// sloping flap so the driver can read it from a chase or rear camera.
export function gtWing(g: THREE.Group, m: Paints, model: GT, base: Shell) {
  const { style, wing: y } = shapes[model]
  const z = vehicles[model].length / 2 - 0.19
  const w = style === 'wedge' ? 0.964 : style === 'coupe' ? 0.942 : style === 'mid' ? 0.922 : 0.975
  const neck = model === 'gt3r' || style === 'sedan' || style === 'mid'
  const foil = (u: number, v: number, bottom = false): XYZ => {
    const t = 2 * u - 1
    const camber = 0.129 * v ** 3 + 0.028 * v - 0.044
    const thickness = 0.007 + 0.033 * Math.sin(Math.PI * Math.sqrt(v)) ** 0.68
    return [
      w * t,
      y + camber + 0.013 * t ** 4 - (bottom ? thickness : 0),
      z - 0.215 + 0.377 * v + 0.014 * t * t,
    ]
  }
  const graphic = standard('#fff', {
    map: wingGraphic(brand[model], m),
    roughness: 0.51,
    emissive: 0x9b9b9b,
    metalness: 0.13,
    envMapIntensity: 0.34,
  })
  graphic.emissiveMap = graphic.map
  patch(g, m.carbon, 22, 15, (u, v) => foil(u, v))
  patch(g, m.carbon, 22, 8, (u, v) => foil(u, 0.535 * v, true), true)
  patch(g, graphic, 22, 7, (u, v) => foil(u, 0.535 + 0.465 * v, true), true)
  for (const edge of [0, 1]) {
    patch(
      g,
      m.carbon,
      22,
      1,
      (u, v) => {
        const [x, h, d] = foil(u, edge)
        return [x, h - (1 - v) * 0.007, d]
      },
      edge === 1,
    )
  }
  patch(
    g,
    m.accent,
    22,
    1,
    (u, v) => {
      const [x, h, d] = foil(u, 1)
      return [x, h - 0.003 + v * 0.014, d + 0.002 * v]
    },
    true,
  )
  // The boot lip rises from the actual deck, including its rolled corners.
  const lip = (u: number, v: number, d: number): XYZ => {
    const x = base.width(base.z1) * 0.89 * (2 * u - 1)
    const p = base.z1 - 0.087 + v * 0.084
    return base.corner(x, base.deck(x, p) + v ** 1.7 * 0.024 - d, p)
  }
  patch(g, m.carbon, 34, 4, (u, v) => lip(u, v, 0.002))
  patch(g, m.carbon, 34, 1, (u, v) => lip(u, 1, 0.002 + 0.025 * (1 - v)), true)
  function plate(mat: Material, x: number, points: number[][], depth: number) {
    const outline = new THREE.Shape(points.map(([dz, dy]) => new THREE.Vector2(-dz, dy)))
    const geometry = new THREE.ExtrudeGeometry(outline, {
      depth,
      bevelSegments: 1,
      bevelSize: 0.003,
      bevelThickness: 0.002,
    })
    attach(g, geometry, mat, [x - depth / 2, y, z]).rotation.y = Math.PI / 2
  }
  for (const side of [-1, 1]) {
    const x =
      side *
      (model === 'm4'
        ? 0.58
        : style === 'coupe'
          ? 0.484
          : style === 'wedge'
            ? 0.386
            : style === 'mid'
              ? 0.355
              : 0.435)
    const foot = base.z1 - (model === 'gt3r' ? 0.424 : 0.215)
    const height = base.deck(x, foot)
    const start = foot - z
    const rise = height - y
    const mount = neck
      ? [
          [start - 0.048, rise - 0.026],
          [-0.291, -0.063],
          [-0.277, 0.007],
          [-0.241, 0.04],
          [-0.152, 0.052],
          [-0.054, 0.021],
          [-0.029, -0.017],
          [-0.073, -0.023],
          [-0.113, 0.002],
          [-0.211, 0.006],
          [-0.235, -0.046],
          [start + 0.13, rise - 0.035],
        ]
      : [
          [start - 0.058, rise - 0.026],
          [-0.129, -0.066],
          [-0.078, -0.05],
          [0.032, -0.026],
          [0.056, -0.052],
          [-0.036, -0.139],
          [start + 0.132, rise - 0.035],
        ]
    plate(m.carbon, x, mount, 0.017)
    box(g, m.carbon, [x, height + 0.004, foot + 0.04], [0.066, 0.021, 0.222], 0.006)
    if (neck) box(g, m.carbon, [x, y - 0.015, z - 0.07], [0.04, 0.036, 0.088], 0.007)
    for (const dz of [-0.04, 0.119])
      rod(
        g,
        m.metal,
        [x + side * 0.019, height, foot + dz],
        [x + side * 0.019, height + 0.017, foot + dz],
        0.007,
      )
    if (hasFascia(model)) wingEnd(g, m, model, [side * w, y, z])
    else {
      const end =
        model === 'huracan'
          ? [
              [-0.255, 0.049],
              [-0.153, 0.106],
              [0.205, 0.124],
              [0.196, 0.028],
              [0.023, -0.103],
              [-0.132, -0.086],
            ]
          : [
              [-0.243, 0.047],
              [-0.165, 0.082],
              [0.166, 0.122],
              [0.211, 0.106],
              [0.205, -0.108],
              [0.164, -0.13],
              [-0.107, -0.112],
              [-0.228, -0.064],
            ]
      plate(m.carbon, side * w, end, 0.012)
      for (const [i, mat] of [m.paint, m.accent].entries()) {
        patch(
          g,
          mat,
          4,
          1,
          (u, v) => [
            side * (w + 0.01),
            y + mix(0.037, 0.081, u) - 0.055 * i + v * (i ? 0.009 : 0.025),
            z + mix(-0.188, 0.162, u) - v * 0.016,
          ],
          side < 0,
        )
      }
      for (const dz of [-0.155, 0.107]) {
        const cy = foil(1, (dz + 0.215) / 0.377)[1] - 0.012
        rod(g, m.metal, [side * w, cy, z + dz], [side * (w + 0.012), cy, z + dz], 0.007)
      }
    }
  }
}
