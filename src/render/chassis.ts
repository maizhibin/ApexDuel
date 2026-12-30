import * as THREE from 'three'
import { mix } from '../game/circuit.ts'
import { type Livery, numberText } from '../game/livery.ts'
import type { Tyre } from '../game/setup.ts'
import { teams } from '../game/vehicles.ts'
import { finishBody } from './finish.ts'
import { paintTexture, type XYZ } from './graphics.ts'
import { lightStrip, patch } from './gt-body.ts'
import { wingGraphic } from './livery.ts'
import {
  attach,
  blade,
  body,
  bodyPoint,
  box,
  carShadow,
  combine,
  type Material,
  type Paints,
  paints,
  rainLamp,
  rod,
  tailpipe,
  wheel,
} from './parts.ts'

// Invert the superellipse used for the fairing, so evenly spaced points
// on a number board remain evenly spaced once it bends around a sidepod.
function angleFor(t: number, round: number) {
  return Math.asin(Math.sign(t) * Math.abs(t) ** (1 / round))
}

function sidepod(g: THREE.Group, m: Paints, s: number, decal: Material) {
  const shell = body(
    g,
    m.paint,
    [
      [-0.615, 0.51 * s, 0.29, 0.22, 0.49],
      [-0.58, 0.52 * s, 0.32, 0.155, 0.55],
      [-0.475, 0.53 * s, 0.339, 0.134, 0.563],
      [-0.13, 0.535 * s, 0.342, 0.124, 0.534],
      [0.28, 0.497 * s, 0.339, 0.123, 0.475],
      [0.62, 0.436 * s, 0.283, 0.122, 0.387],
      [0.97, 0.36 * s, 0.247, 0.12, 0.32],
      [1.27, 0.295 * s, 0.15, 0.12, 0.287],
      [1.48, 0.26 * s, 0.093, 0.116, 0.263],
    ],
    0.55,
  )
  body(g, m.black, [
    [-0.623, s * 0.54, 0.26, 0.267, 0.473],
    [-0.593, s * 0.54, 0.26, 0.267, 0.473],
  ])
  const flank = (z: number, h: number, gap: number): XYZ => {
    const [x, y] = bodyPoint(shell, z, (s === 1 ? 0 : Math.PI) + s * angleFor(h, 0.55))
    return [x + s * gap, y, z]
  }
  if (m.pattern === 0) {
    for (const [mat, start, end] of [
      [m.accent, -0.54, 0.12],
      [m.white, 0.22, 0.34],
    ] as const) {
      patch(
        g,
        mat,
        26,
        7,
        (u, v) => {
          const z = mix(-0.55, 1.17, u) - 0.06 * v
          return flank(z, mix(mix(start, end, v), 0.73, u ** 1.5), 0.006)
        },
        s < 0,
      )
    }
  }
  patch(g, decal, 9, 10, (u, v) => flank(-0.174 + s * (0.5 - u) * 0.411, mix(-0.73, 0.74, v), 0.011))
  for (let i = 0; i < 6; i++) {
    const vent = box(
      g,
      m.shade,
      [s * (0.488 - i * 0.014), 0.516 - i * 0.012, 0.018 + i * 0.074],
      [0.148, 0.016, 0.026],
    )
    vent.rotation.x = 0.17
    vent.rotation.y = -s * 0.35
  }
  for (const z of [1.64, -1.55]) {
    const front = z < 0
    for (const dz of [-0.34, 0.34]) {
      for (const [u, v] of [
        [0.19, 0.24],
        [0.49, 0.443],
      ]) {
        rod(g, m.carbon, [s * (front ? 0.17 : 0.181), u, z + dz], [s * 0.769, v, z], 0.028, 0.023)
      }
    }
    rod(g, m.metal, [s * 0.214, 0.193, z + 0.081], [s * 0.724, 0.42, z], 0.015)
    rod(g, m.carbon, [s * 0.17, 0.341, z], [s * 0.8, 0.341, z], 0.038)
  }
  rod(g, m.carbon, [s * 0.279, 0.6, -0.68], [s * 0.607, 0.73, -0.709], 0.018)
  box(g, m.paint, [s * 0.638, 0.752, -0.724], [0.216, 0.098, 0.116], 0.038)
  box(g, m.glass, [s * 0.638, 0.755, -0.665], [0.184, 0.067, 0.009])
}

function plates(parent: THREE.Group, m: Paints, s: number) {
  function plate(mat: Material, x: number, depth: number, contour: number[][]) {
    const shape = new THREE.Shape(contour.map(([z, y]) => new THREE.Vector2(-z, y)))
    const g = new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: true,
      bevelSegments: 2,
      bevelSize: 0.006,
      bevelThickness: 0.005,
    })
    const part = attach(parent, g, mat, [x * s - depth / 2, 0, 0])
    part.rotation.y = Math.PI / 2
  }
  plate(m.carbon, 0.736, 0.032, [
    [1.875, 0.74],
    [2.16, 0.43],
    [2.442, 0.387],
    [2.45, 1.025],
    [2.36, 1.062],
    [1.88, 1.012],
  ])
  plate(m.paint, 0.756, 0.02, [
    [1.91, 0.777],
    [2.45, 0.572],
    [2.46, 1.035],
    [2.36, 1.078],
    [1.885, 1.052],
  ])
  if (m.pattern === 0)
    plate(m.white, 0.772, 0.002, [
      [2.053, 0.98],
      [2.138, 0.98],
      [2.32, 0.76],
      [2.23, 0.79],
    ])
  if (m.pattern === 0)
    plate(m.white, 0.772, 0.002, [
      [2.201, 0.98],
      [2.287, 0.98],
      [2.443, 0.794],
      [2.443, 0.714],
    ])
  plate(m.shade, 1.019, 0.024, [
    [-2.53, 0.069],
    [-2.46, 0.258],
    [-2.016, 0.372],
    [-1.984, 0.063],
  ])
}

export function formulaDiffuser(
  g: THREE.Group,
  m: Pick<Paints, 'carbon' | 'metal' | 'black'>,
  lit: Material,
) {
  box(g, m.carbon, [0, 0.091, 0.264], [1.86, 0.102, 2.25], 0.042)
  body(
    g,
    m.carbon,
    [
      [0.67, 0, 0.878, 0.058, 0.166],
      [1.35, 0, 0.58, 0.058, 0.182],
      [1.885, 0, 0.551, 0.096, 0.274],
      [2.22, 0, 0.55, 0.245, 0.312],
    ],
    0.38,
  )
  box(g, m.carbon, [0, 0.104, 1.987], [1.086, 0.054, 0.64]).rotation.x = -0.21
  // Keep a true opening between the two inner fences. A continuous row
  // would cut into the rain light when seen from below the beam wing.
  for (const s of [-1, 1]) {
    for (const x of [0.129, 0.252, 0.378, 0.524]) {
      blade(g, m.carbon, s * x, 0.01, [
        [1.834, 0.064],
        [1.838, 0.178],
        [2.215, 0.287],
        [2.31, 0.277],
        [2.337, 0.217],
        [2.309, 0.111],
        [2.158, 0.073],
      ])
    }
  }
  rainLamp(g, m, lit, [0, 0.248, 2.339], true)
  box(g, m.carbon, [0, 0.409, 2.195], [1.314, 0.046, 0.246], 0.018).rotation.x = -0.19
  tailpipe(g, m, [0, 0.516, 1.654], [0, 0.573, 2.265], 0.105, 0.095)
  for (const s of [-1, 1]) tailpipe(g, m, [s * 0.13, 0.473, 2.02], [s * 0.13, 0.502, 2.207], 0.028)
}

function aero(g: THREE.Group, m: Paints, id: number, lit: Material) {
  formulaDiffuser(g, m, lit)
  for (const s of [-1, 1]) {
    blade(g, m.carbon, s * 0.175, 0.032, [
      [1.991, 0.245],
      [2.112, 0.368],
      [2.118, 0.669],
      [2.034, 0.793],
      [2.224, 0.803],
      [2.21, 0.686],
      [2.174, 0.298],
    ])
    plates(g, m, s)
    box(g, m.black, [s * 0.729, 0.752, 2.458], [0.043, 0.263, 0.021])
    for (let i = 0; i < 6; i++) {
      lightStrip(
        g,
        lit,
        1,
        (u, v) => [s * 0.729 + (u - 0.5) * 0.032, 0.65 + i * 0.041 + (v - 0.5) * 0.032, 2.472],
        true,
      )
    }
  }
  const mainWing = box(g, m.carbon, [0, 0.799, 2.18], [1.472, 0.073, 0.549], 0.026)
  mainWing.rotation.x = -0.21
  box(g, m.paint, [0, 0.933, 2.328], [1.456, 0.208, 0.122], 0.024).rotation.x = 0.32
  box(g, m.accent, [0, 1.046, 2.246], [1.45, 0.034, 0.223], 0.011).rotation.x = 0.04
  const wing = new THREE.MeshBasicMaterial({ map: wingGraphic(teams[id].name, m) })
  const face = attach(g, new THREE.PlaneGeometry(1.436, 0.204), wing, [0, 0.935, 2.395])
  face.rotation.x = 0.32
  box(g, m.carbon, [0, 1.043, 2.418], [1.472, 0.025, 0.046])
  for (let i = 0; i < 4; i++) {
    box(
      g,
      [m.carbon, m.white, m.shade, m.paint][i],
      [0, 0.086 + 0.058 * i, -2.393 + i * 0.102],
      [2.025, 0.035, 0.239],
      0.014,
    ).rotation.x = -0.19
  }
}

function cockpit(g: THREE.Group, m: Paints, id: number) {
  const nose = body(g, m.paint, [
    [-2.464, 0, 0.11, 0.123, 0.219],
    [-2.385, 0, 0.148, 0.148, 0.285],
    [-2.03, 0, 0.175, 0.204, 0.385],
    [-1.48, 0, 0.227, 0.185, 0.455],
    [-1.05, 0, 0.315, 0.135, 0.568],
    [-0.691, 0, 0.347, 0.114, 0.654],
    [-0.288, 0, 0.364, 0.105, 0.624],
    [0.054, 0, 0.393, 0.102, 0.669],
    [0.354, 0, 0.375, 0.108, 0.673],
    [0.689, 0, 0.341, 0.114, 0.619],
    [1.124, 0, 0.247, 0.121, 0.579],
    [1.693, 0, 0.206, 0.132, 0.561],
    [2.012, 0, 0.138, 0.185, 0.5],
  ])
  if (m.pattern === 0)
    body(g, m.white, [
      [-2.431, 0, 0.046, 0.207, 0.249],
      [-2.382, 0, 0.072, 0.219, 0.29],
      [-2.03, 0, 0.089, 0.338, 0.39],
      [-1.48, 0, 0.112, 0.418, 0.46],
      [-1.04, 0, 0.147, 0.461, 0.579],
      [-0.77, 0, 0.179, 0.542, 0.644],
    ])
  const dark = attach(g, new THREE.SphereGeometry(1, 28, 18), m.black, [0, 0.6, -0.297])
  dark.scale.set(0.308, 0.102, 0.446)
  const helm = attach(
    g,
    new THREE.SphereGeometry(1, 32, 20),
    id === 0 ? m.gilt : m.white,
    [0, 0.795, -0.266],
  )
  helm.scale.set(0.184, 0.222, 0.207)
  const visor = attach(g, new THREE.SphereGeometry(1, 28, 16), m.glass, [0, 0.813, -0.289])
  visor.scale.set(0.189, 0.122, 0.225)
  rod(g, m.paint, [0, 0.925, -0.268], [0, 0.958, -0.268], 0.153, 0.134)
  const curve = new THREE.CatmullRomCurve3(
    [
      [-0.291, 0.65, 0.032],
      [-0.27, 0.86, -0.294],
      [-0.2, 0.883, -0.604],
      [0, 0.883, -0.695],
      [0.2, 0.883, -0.604],
      [0.27, 0.86, -0.294],
      [0.291, 0.65, 0.032],
    ].map((p) => new THREE.Vector3(...p)),
  )
  attach(g, new THREE.TubeGeometry(curve, 32, 0.028, 8), m.carbon, [0, 0, 0])
  rod(g, m.carbon, [0, 0.888, -0.69], [0, 0.575, -0.834], 0.026)
  body(g, m.paint, [
    [0.021, 0, 0.215, 0.491, 0.792],
    [0.106, 0, 0.223, 0.453, 0.84],
    [0.23, 0, 0.227, 0.456, 0.899],
    [0.473, 0, 0.224, 0.454, 0.831],
    [1.03, 0, 0.191, 0.436, 0.719],
    [1.54, 0, 0.137, 0.42, 0.617],
    [1.939, 0, 0.09, 0.38, 0.53],
  ])
  body(g, m.paint, [
    [0.07, 0, 0.124, 0.735, 1.058],
    [0.144, 0, 0.136, 0.718, 1.078],
    [0.356, 0, 0.102, 0.698, 1.014],
    [0.815, 0, 0.064, 0.577, 0.872],
    [1.44, 0, 0.031, 0.52, 0.702],
    [1.751, 0, 0.012, 0.52, 0.573],
  ])
  body(g, m.black, [
    [0.052, 0, 0.098, 0.828, 1.024],
    [0.12, 0, 0.094, 0.829, 1.026],
  ])
  if (m.pattern === 0)
    body(g, m.white, [
      [0.087, 0, 0.04, 0.97, 1.057],
      [0.144, 0, 0.056, 1.013, 1.08],
      [0.356, 0, 0.048, 0.924, 1.02],
      [0.815, 0, 0.038, 0.823, 0.878],
      [1.44, 0, 0.021, 0.627, 0.706],
    ])
  box(g, m.carbon, [0, 1.093, 0.227], [0.051, 0.107, 0.08], 0.012)
  box(g, id === 0 ? m.black : m.gilt, [0, 1.146, 0.226], [0.271, 0.041, 0.076], 0.015)
  const map = m.texture(
    256,
    256,
    (ctx, { raceNumber }) => {
      ctx.font = 'italic 900 165px Barlow, sans-serif'
      ctx.textAlign = 'center'
      ctx.lineWidth = 24
      ctx.lineJoin = 'round'
      const number = numberText(raceNumber)
      ctx.strokeStyle = '#10121a'
      ctx.strokeText(number, 128, 185, 234)
      ctx.fillStyle = '#fff'
      ctx.fillText(number, 128, 185, 234)
    },
    'digits',
  )
  const decal = new THREE.MeshBasicMaterial({ map, alphaTest: 0.35, side: THREE.DoubleSide })
  patch(g, decal, 12, 8, (u, v) => {
    const point = bodyPoint(nose, mix(-1.98, -1.44, v), Math.PI / 2 + angleFor((u - 0.5) * 1.37, 0.67))
    point[1] += m.pattern === 0 ? 0.014 : 0.006
    return point
  })
  return decal
}

export function makeFormula(id: number, tyre: Tyre, livery: Livery) {
  const group = new THREE.Group()
  const frame = new THREE.Group()
  const m = paints(id, tyre, livery)
  const sources = [-1, 1].map((side): [number, number, number] => [0.889 * side, 0.246, -2.358])
  for (const [x, y, z] of sources) box(frame, m.carbon, [x, y, z + 0.077], [0.135, 0.088, 0.143], 0.026)
  const decal = cockpit(frame, m, id)
  sidepod(frame, m, -1, decal)
  sidepod(frame, m, 1, decal)
  const light = new THREE.MeshBasicMaterial({ color: '#ee0a19', vertexColors: true })
  aero(frame, m, id, light)
  combine(frame)
  finishBody(frame, 'formula')
  const wheels = [-1, 1].flatMap((s) => [wheel(s, true, m), wheel(s, false, m)])
  const glowMap = paintTexture(96, 96, (ctx) => {
    const g = ctx.createRadialGradient(48, 48, 1, 48, 48, 47)
    g.addColorStop(0, '#ff431d')
    g.addColorStop(0.29, '#ff170996')
    g.addColorStop(1, '#f8000000')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 96, 96)
  })
  const glow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowMap,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  )
  glow.position.set(0, 0.27, 2.389)
  glow.scale.set(0.72, 0.69, 1)
  frame.add(glow)
  const { shadow, fit } = carShadow()
  group.add(frame, ...wheels, shadow)
  return {
    group,
    fitShadow: fit,
    frame,
    wheels,
    discs: m.discs,
    light,
    glow,
    sources,
    livery: m.livery,
    repaint: m.repaint,
  }
}
