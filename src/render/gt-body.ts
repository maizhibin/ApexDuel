import * as THREE from 'three'
import { clamp, mix } from '../game/circuit.ts'
import { type Model, teams, vehicles } from '../game/vehicles.ts'
import { paintTexture, type XYZ } from './graphics.ts'
import { attach, box, type Material, type Paints, rod, standard } from './parts.ts'

export type GT = Exclude<Model, 'formula'>
type Slice = [z: number, halfWidth: number, center: number, shoulder: number]
type Shape = {
  sections: Slice[]
  // front glass foot / front roof / rear roof / rear glass foot / roof height / half-cabin width
  cabin: [number, number, number, number, number, number]
  wing: number
}
export const shapes: Record<GT, Shape> = {
  m4: {
    sections: [
      [-2.398, 0.94, 0.733, 0.675],
      [-2.322, 0.961, 0.754, 0.716],
      [-2.139, 0.992, 0.769, 0.756],
      [-1.75, 1.009, 0.783, 0.811],
      [-1.381, 1.017, 0.797, 0.82],
      [-1.024, 0.993, 0.822, 0.794],
      [-0.789, 0.945, 0.861, 0.786],
      [-0.5, 0.933, 0.883, 0.804],
      [0.31, 0.941, 0.874, 0.828],
      [0.84, 0.967, 0.87, 0.845],
      [1.26, 1.013, 0.86, 0.881],
      [1.58, 1.02, 0.863, 0.889],
      [1.98, 1.002, 0.88, 0.871],
      [2.232, 0.96, 0.893, 0.851],
      [2.345, 0.935, 0.89, 0.817],
    ],
    cabin: [-0.795, 0.021, 0.884, 1.816, 1.334, 0.831],
    wing: 1.352,
  },
  amg: {
    sections: [
      [-2.245, 0.892, 0.592, 0.565],
      [-2.137, 0.929, 0.642, 0.627],
      [-1.992, 0.985, 0.683, 0.687],
      [-1.627, 1.012, 0.729, 0.788],
      [-1.327, 1.025, 0.739, 0.827],
      [-1.05, 1.003, 0.77, 0.812],
      [-0.739, 0.931, 0.786, 0.767],
      [-0.41, 0.906, 0.797, 0.756],
      [0.11, 0.917, 0.795, 0.748],
      [0.779, 0.964, 0.81, 0.813],
      [1.247, 1.026, 0.842, 0.896],
      [1.53, 1.02, 0.857, 0.897],
      [1.927, 0.982, 0.865, 0.844],
      [2.092, 0.939, 0.851, 0.806],
      [2.196, 0.922, 0.815, 0.765],
    ],
    cabin: [-0.488, 0.262, 0.864, 1.942, 1.263, 0.798],
    wing: 1.258,
  },
  huracan: {
    sections: [
      [-2.172, 0.841, 0.443, 0.418],
      [-2.035, 0.94, 0.514, 0.502],
      [-1.814, 1.008, 0.574, 0.662],
      [-1.519, 1.019, 0.637, 0.793],
      [-1.31, 1.023, 0.666, 0.811],
      [-1.044, 0.993, 0.71, 0.772],
      [-0.79, 0.945, 0.762, 0.749],
      [-0.315, 0.933, 0.778, 0.752],
      [0.28, 0.947, 0.789, 0.77],
      [0.759, 0.986, 0.808, 0.81],
      [1.122, 1.008, 0.837, 0.852],
      [1.38, 1.02, 0.837, 0.879],
      [1.83, 1.001, 0.808, 0.828],
      [2.066, 0.968, 0.786, 0.766],
      [2.15, 0.941, 0.754, 0.729],
    ],
    cabin: [-1.17, -0.068, 0.631, 1.852, 1.16, 0.846],
    wing: 1.189,
  },
  gt3r: {
    sections: [
      [-2.162, 0.833, 0.464, 0.477],
      [-2.05, 0.886, 0.514, 0.579],
      [-1.884, 0.949, 0.544, 0.679],
      [-1.62, 1.007, 0.598, 0.779],
      [-1.31, 1.018, 0.631, 0.839],
      [-1.033, 0.988, 0.691, 0.821],
      [-0.82, 0.95, 0.741, 0.771],
      [-0.52, 0.916, 0.779, 0.753],
      [-0.044, 0.911, 0.806, 0.759],
      [0.474, 0.944, 0.839, 0.789],
      [0.944, 1.005, 0.855, 0.863],
      [1.3, 1.025, 0.865, 0.907],
      [1.592, 1.013, 0.839, 0.897],
      [1.904, 0.97, 0.805, 0.813],
      [2.096, 0.886, 0.743, 0.731],
      [2.15, 0.86, 0.702, 0.672],
    ],
    cabin: [-0.891, -0.122, 0.574, 1.925, 1.296, 0.789],
    wing: 1.293,
  },
}

type Surface = (u: number, v: number) => XYZ
// A regular patch with shared vertices keeps highlights continuous over the
// shoulders and wheel arches. UVs also serve the curved glass and race numbers.
export function patch(
  g: THREE.Group,
  m: Material,
  nu: number,
  nv: number,
  point: Surface,
  flip = false,
) {
  const vertices: number[] = [],
    uv: number[] = [],
    indices: number[] = []
  for (let j = 0; j <= nv; j++) {
    for (let i = 0; i <= nu; i++) {
      const u = i / nu,
        v = j / nv
      vertices.push(...point(u, v))
      uv.push(u, v)
      if (i === nu || j === nv) continue
      const a = j * (nu + 1) + i,
        b = a + nu + 1
      if (flip) indices.push(a, a + 1, b, b, a + 1, b + 1)
      else indices.push(a, b, a + 1, b, b + 1, a + 1)
    }
  }
  const mesh = new THREE.BufferGeometry()
  mesh.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3))
  mesh.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  mesh.setIndex(indices)
  mesh.computeVertexNormals()
  return attach(g, mesh, m, [0, 0, 0])
}

function sample(table: Slice[], z: number, col: number) {
  let i = 1
  while (i < table.length - 1 && table[i][0] < z) i++
  const l = table[i - 1],
    r = table[i]
  const t = clamp((z - l[0]) / (r[0] - l[0]), 0, 1)
  const pre = table[Math.max(0, i - 2)],
    next = table[Math.min(table.length - 1, i + 1)]
  const a = ((r[col] - pre[col]) / (r[0] - pre[0])) * (r[0] - l[0])
  const b = ((next[col] - l[col]) / (next[0] - l[0])) * (r[0] - l[0])
  return mix(l[col], r[col], t * t * (3 - 2 * t)) + t * (1 - t) * ((1 - t) * a - t * b)
}

export function shell(model: GT) {
  const profile = shapes[model].sections
  const coupe = model === 'gt3r' || model === 'amg'
  const wedge = model === 'huracan'
  const z0 = profile[0][0],
    z1 = profile[profile.length - 1][0]
  // The transverse strips reuse a cross-section at many lateral samples.
  const strips = new Map<number, { width: number; center: number; shoulder: number }>()
  function section(z: number) {
    let strip = strips.get(z)
    if (!strip) {
      strip = {
        width: sample(profile, z, 1),
        center: sample(profile, z, 2),
        shoulder: sample(profile, z, 3),
      }
      strips.set(z, strip)
    }
    return strip
  }
  const width = (z: number) => section(z).width
  function deck(x: number, z: number) {
    const { width, center, shoulder } = section(z)
    const fraction = Math.abs(x) / width
    const crown = clamp(fraction / (coupe ? 0.797 : 0.854), 0, 1)
    const bulb = model === 'gt3r' ? 1.96 : wedge ? 2.02 : model === 'amg' ? 1.48 : 1.18
    const arch = Math.sin((crown ** bulb * Math.PI) / 2) ** 2
    // Cross the fender crest into a continuously curving shoulder. The lip
    // rolls into the bumper rather than ending in a flat cut across the nose.
    const bevel = clamp(1 - (1 - fraction) / (coupe ? 0.22 : wedge ? 0.137 : 0.17), 0, 1)
    const roll = (coupe ? 0.062 : wedge ? 0.044 : 0.052) * bevel ** 2.75
    const lip = clamp(1 - Math.min(z - z0, z1 - z) / 0.095, 0, 1)
    const edge = (coupe ? 0.023 : wedge ? 0.013 : 0.018) * lip ** 3
    const centerline = model === 'amg' ? 0.029 : 0.012
    return mix(center, shoulder, arch) - roll - edge + centerline * (1 - crown * crown) ** 2
  }
  // Curve the outer corners back towards the wheel arches. All panels,
  // vents and light guides share this surface, including the cockpit hood.
  function corner(x: number, y: number, z: number): XYZ {
    const front = z < 0
    const edge = front ? z0 : z1
    const reach = front ? 0.56 : 0.55
    const distance = Math.abs(edge - z)
    if (distance >= reach) return [x, y, z]
    const end = clamp(Math.abs(x) / width(z), 0, 1)
    const amount = (1 - distance / reach) ** 2
    const roll = (front ? (wedge ? 0.143 : coupe ? 0.228 : 0.194) : coupe ? 0.195 : 0.164) * amount
    const taper = (coupe ? 0.056 : wedge ? 0.036 : 0.046) * amount
    return [
      x * (1 - taper * end ** 4),
      y,
      z + (front ? 1 : -1) * roll * (0.35 * end ** 2 + 0.65 * end ** 6),
    ]
  }
  function panelWidth(z: number, v: number, low = 0.142) {
    const w = width(z)
    const h = deck(w, z)
    const y = mix(low, h, v)
    const hip = clamp((h - y) / (coupe ? 0.17 : 0.134), 0, 1)
    const scoop =
      (1 - v) * (0.031 + 0.073 * Math.sin(Math.PI * v) ** 2) * (1 - 0.95 * clamp((low - 0.16) * 5, 0, 1))
    const flare = (coupe ? 0.144 : 0.1) * hip * (1 - hip) ** 2 * clamp((h - low) / 0.098, 0, 1)
    return w - scoop + flare
  }
  return { width, deck, z0, z1, corner, panelWidth }
}
export type Shell = ReturnType<typeof shell>

function raceDecal(id: number, model: GT) {
  const map = paintTexture(768, 256, (ctx) => {
    const team = teams[id]
    ctx.fillStyle = '#10151d'
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.lineTo(768, 0)
    ctx.lineTo(628, 207)
    ctx.lineTo(218, 207)
    ctx.lineTo(191, 256)
    ctx.lineTo(0, 256)
    ctx.fill()
    ctx.fillStyle = '#fffff8'
    ctx.fillRect(5, 32, 190, 214)
    ctx.fillStyle = '#ffd11a'
    ctx.fillRect(5, 5, 190, 33)
    ctx.fillStyle = '#10151d'
    ctx.textAlign = 'center'
    ctx.font = 'italic 900 29px Barlow, sans-serif'
    ctx.fillText('GT   /   PRO', 100, 32, 170)
    ctx.font = 'italic 900 160px Barlow, sans-serif'
    ctx.fillText(String(id + 1).padStart(2, '0'), 96, 195, 167)
    ctx.fillStyle = '#fff'
    ctx.font = 'italic 900 106px Barlow, sans-serif'
    ctx.fillText(team.name, 444, 116, 397)
    ctx.font = '700 38px Barlow, sans-serif'
    ctx.letterSpacing = '7px'
    ctx.fillStyle = team.accent
    ctx.fillText(model === 'huracan' ? 'S Q U A D R A' : 'MOTORSPORT', 431, 170, 351)
  })
  return new THREE.MeshBasicMaterial({ map, alphaTest: 0.45, side: THREE.DoubleSide })
}

function windshieldBanner(id: number) {
  const map = paintTexture(1024, 92, (ctx) => {
    ctx.fillStyle = '#10131d'
    ctx.fillRect(0, 0, 1024, 92)
    ctx.fillStyle = teams[id].accent
    ctx.fillRect(0, 81, 1024, 11)
    ctx.fillRect(0, 0, 186, 92)
    ctx.fillRect(838, 0, 186, 92)
    ctx.textAlign = 'center'
    ctx.font = 'italic 900 77px Barlow,sans-serif'
    ctx.letterSpacing = '8px'
    ctx.fillStyle = '#f8faff'
    ctx.fillText('APEX DUEL', 512, 67, 571)
  })
  return new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide })
}

function cabin(g: THREE.Group, m: Paints, id: number, model: GT, base: Shell) {
  const { deck } = base
  const [nose, front, back, tail, h, w] = shapes[model].cabin
  const round = model === 'gt3r'
  const wedge = model === 'huracan'
  const amg = model === 'amg'
  const saloon = model === 'm4'
  const roof = standard('#1a202c', { roughness: 0.26, metalness: 0.55 })
  const glass = new THREE.MeshPhysicalMaterial({
    color: '#0d1824',
    metalness: 0.48,
    roughness: 0.094,
    clearcoat: 0.86,
    clearcoatRoughness: 0.052,
    envMapIntensity: 0.68,
    transparent: true,
    opacity: 0.67,
    depthWrite: false,
  })
  const banner = windshieldBanner(id)
  const seal = standard('#111318', { roughness: 0.59, envMapIntensity: 0.21 })
  const cabinSections: Slice[] = [
    [nose, w, deck(0, nose) - 0.018, 0],
    [mix(nose, front, 0.14), w * 0.982, mix(deck(0, nose), h, 0.159), 0],
    [mix(nose, front, 0.69), w * 0.875, h - (wedge ? 0.117 : round ? 0.154 : 0.14), 0],
    [front, w * (round ? 0.824 : 0.81), h - (round ? 0.067 : wedge ? 0.032 : 0.046), 0],
    [mix(front, back, 0.44), w * (amg ? 0.783 : 0.798), h, 0],
    [mix(front, back, 0.78), w * (amg ? 0.769 : 0.792), h - (round ? 0.012 : saloon ? 0.006 : 0.008), 0],
    [back, w * (round ? 0.808 : 0.792), h - (wedge ? 0.019 : round ? 0.038 : saloon ? 0.023 : 0.029), 0],
    [
      mix(back, tail, 0.26),
      w * (round ? 0.841 : amg ? 0.81 : 0.827),
      h - (round ? 0.123 : wedge ? 0.125 : 0.101),
      0,
    ],
    [
      mix(back, tail, 0.65),
      w * (round ? 0.875 : amg ? 0.845 : 0.867),
      mix(deck(0, tail), h, round ? 0.37 : saloon ? 0.316 : 0.334),
      0,
    ],
    [mix(back, tail, 0.88), w * 0.881, mix(deck(0, tail), h, 0.083), 0],
    [tail, w * 0.878, deck(0, tail) - 0.014, 0],
  ]
  function top(u: number, z: number, dy = 0): XYZ {
    const height = sample(cabinSections, z, 2)
    const crown = round ? 0.046 : amg ? 0.038 : wedge ? 0.021 : 0.028
    const rail = (wedge ? 0.029 : 0.039) * u ** 8
    return [sample(cabinSections, z, 1) * u, height - crown * u * u - rail + dy, z]
  }
  function side(sign: number, z: number, v: number, dx = 0): XYZ {
    const upper = top(sign, z)
    const x =
      mix(w + 0.014 * Math.sin(z * 1.8), Math.abs(upper[0]), v) +
      (round ? 0.042 : amg ? 0.032 : wedge ? 0.01 : 0.024) * Math.sin(v * Math.PI)
    const y = mix(deck(x, z) - 0.038, upper[1], v)
    return [sign * (x + dx), y, z]
  }
  for (const sign of [-1, 1]) {
    const left = nose + (wedge ? 0.224 : 0.17)
    const right = tail - (wedge ? 0.58 : saloon ? 0.31 : amg ? 0.516 : 0.497)
    // Round the quarter windows into the rear pillar. The upright touring
    // car has a kicked-up sill while the fastbacks taper over a longer run.
    const upper = (u: number) =>
      0.935 - 0.46 * (1 - u) ** 19 - (saloon ? 0.43 : 0.56) * u ** (saloon ? 21 : wedge ? 13 : 8)
    const lower = (u: number) =>
      0.128 + (wedge ? 0.19 : 0.112) * u * u + (saloon ? 0.184 : 0.057) * u ** 12
    // Cut a real opening between the A and C pillars, retaining the seals.
    for (const [from, to] of [
      [nose, left],
      [right, tail],
    ])
      patch(g, m.paint, 12, 7, (u, v) => side(sign, mix(from, to, u), v), sign < 0)
    patch(g, m.paint, 42, 3, (u, v) => side(sign, mix(left, right, u), v * lower(u)), sign < 0)
    patch(g, m.paint, 60, 5, (u, v) => side(sign, mix(left, right, u), mix(upper(u), 1, v)), sign < 0)
    const windowPoint = (u: number, v: number, dx = 0) =>
      side(sign, mix(left, right, u), mix(lower(u), upper(u), v), dx)
    patch(g, glass, 60, 9, (u, v) => windowPoint(u, v), sign < 0)
    for (const v0 of [0, 0.956])
      patch(g, m.black, 60, 1, (u, v) => windowPoint(u, v0 + 0.046 * v, 0.002), sign < 0)
    for (const u0 of [0, 0.987])
      patch(g, m.black, 1, 9, (u, v) => windowPoint(u0 + 0.013 * u, v, 0.002), sign < 0)
    const divider = saloon ? 0.611 : wedge ? 0.697 : round ? 0.594 : 0.651
    patch(
      g,
      m.carbon,
      2,
      9,
      (u, v) => windowPoint(divider + u * 0.022 - v * (round ? 0.032 : 0.045), v, 0.006),
      sign < 0,
    )
    patch(
      g,
      m.carbon,
      32,
      1,
      (u, v) => side(sign, mix(left, right, u), lower(u) + 0.023 * v, 0.01),
      sign < 0,
    )
    for (const a of [0.31, 0.74]) {
      const z = mix(left, right, a)
      const p = side(sign, z, lower(a) + 0.117, 0.013)
      rod(g, m.metal, p, [p[0] + sign * 0.006, p[1], p[2]], 0.006)
    }
    const mirrorZ = left + (wedge ? 0.265 : 0.142)
    const mount = side(sign, mirrorZ, 0.142, 0.005)
    rod(g, m.carbon, mount, [sign * 1.042, 0.932, mirrorZ - 0.098], 0.026, 0.018)
    rod(
      g,
      m.carbon,
      [mount[0], mount[1] - 0.036, mirrorZ - 0.1],
      [sign * 1.038, 0.923, mirrorZ - 0.098],
      0.015,
    )
    box(g, m.black, mount, [0.042, 0.094, 0.118], 0.017)
    box(
      g,
      id === 0 ? m.gilt : m.accent,
      [sign * 1.061, 0.949, mirrorZ - 0.09],
      [0.228, 0.098, 0.13],
      0.043,
    ).rotation.y = sign * 0.18
    box(g, m.glass, [sign * 1.062, 0.95, mirrorZ - 0.019], [0.186, 0.073, 0.012], 0.005).rotation.y =
      sign * 0.18
    patch(
      g,
      m.paint,
      6,
      72,
      (u, v) => top(sign * mix(0.9, 1, u), mix(nose, tail, v), 0.002),
      sign === -1,
    )
    patch(
      g,
      roof,
      1,
      30,
      (u, v) => top(sign * mix(0.865, 0.91, u), mix(front, back, v), 0.007),
      sign === -1,
    )
  }
  for (const s of [-1, 1]) {
    patch(g, seal, 1, 28, (u, v) => top(s * mix(0.867, 0.912, u), mix(nose, front, v), 0.004), s === -1)
    patch(g, seal, 1, 30, (u, v) => top(s * mix(0.871, 0.91, u), mix(back, tail, v), 0.004), s === -1)
  }
  patch(g, seal, 31, 1, (u, v) => top(mix(-0.905, 0.905, u), mix(nose + 0.053, nose + 0.081, v), 0.008))
  patch(g, glass, 28, 16, (u, v) => top(mix(-0.914, 0.914, u), mix(nose, front, v)))
  patch(g, banner, 20, 3, (u, v) =>
    top(mix(0.903, -0.903, u), mix(front - 0.173, front - 0.011, v), 0.005),
  )
  patch(g, m.paint, 24, 12, (u, v) => top(mix(-0.91, 0.91, u), mix(front, back, v)))
  patch(g, roof, 16, 6, (u, v) => top(mix(-0.705, 0.705, u), mix(front + 0.029, back - 0.019, v), 0.005))
  patch(g, wedge ? roof : glass, 24, 23, (u, v) => top(mix(-0.905, 0.905, u), mix(back, tail, v)))
  const start = top(-0.13, nose + 0.045, 0.025)
  const joint = top(-0.593, nose + 0.174, 0.041)
  rod(g, m.carbon, start, joint, 0.014, 0.009)
  rod(g, m.black, top(-0.287, nose + 0.108, 0.019), top(-0.847, nose + 0.218, 0.021), 0.01)
  if (!wedge) {
    for (let i = 1; i < 8; i++) {
      const z = mix(back, tail, i / 9 + 0.033)
      patch(g, m.carbon, 12, 1, (u, v) => top(mix(-0.85, 0.85, u), z + 0.002 * v, 0.005))
    }
  }
  if (wedge) {
    for (let i = 0; i < 7; i++) {
      const z = back + 0.196 + i * 0.122
      patch(g, m.carbon, 12, 2, (u, v) => top(mix(-0.78, 0.78, u), z + 0.087 * v, 0.025 + v * 0.021))
    }
    box(g, m.carbon, [0, h + 0.044, 0.316], [0.371, 0.134, 0.566], 0.055).rotation.x = 0.13
    box(g, m.black, [0, h + 0.078, 0.03], [0.284, 0.084, 0.023], 0.012)
    patch(g, m.paint, 17, 1, (u, v) => {
      const z = mix(0.49, 1.977, u)
      return [0, mix(top(0, z)[1], mix(h + 0.069, 0.911, u), v), z]
    })
  } else {
    box(g, m.carbon, [0, h + 0.016, front + 0.178], [0.296, 0.057, 0.287], 0.023).rotation.x = 0.09
    box(g, m.black, [0, h + 0.027, front + 0.034], [0.23, 0.049, 0.027])
  }
  if (round) {
    for (let i = 0; i < 8; i++) {
      const z = tail - 0.31 + i * 0.048
      box(
        g,
        m.carbon,
        [0, Math.max(deck(0, z), top(0, z)[1]) + 0.016, z],
        [0.987, 0.024, 0.032],
      ).rotation.x = 0.21
    }
  }
  rod(g, m.carbon, [0, h - 0.025, back - 0.076], [0, h + 0.187, back + 0.026], 0.009, 0.003)
  box(g, m.carbon, [0, h - 0.008, back - 0.06], [0.064, 0.047, 0.11], 0.018)
}

// The chase view and the view across the windscreen use exactly the
// same bodywork, stripes and louvres, all in vehicle coordinates.
type BonnetMaterials = Record<'paint' | 'black' | 'metal' | 'white' | 'carbon' | 'accent', Material>
export function bonnet(g: THREE.Group, m: BonnetMaterials, model: GT, base: Shell) {
  const { width, z0, deck } = base
  const spec = vehicles[model]
  const cowl = shapes[model].cabin[0] + 0.114
  patch(g, m.paint, 56, 38, (u, v) => {
    const z = mix(z0, cowl, v)
    const x = width(z) * (2 * u - 1)
    return base.corner(x, deck(x, z), z)
  })
  for (const sign of [-1, 1]) {
    // Captive hood fasteners.
    const hx = sign * 0.526,
      hz = z0 + 0.652
    const hy = deck(hx, hz) + 0.004
    rod(g, m.black, [hx, hy - 0.006, hz], [hx, hy + 0.006, hz], 0.028)
    rod(g, m.metal, [hx, hy + 0.005, hz], [hx, hy + 0.009, hz], 0.018)
    box(g, m.black, [hx, hy + 0.01, hz], [0.007, 0.005, 0.022])
    for (let i = 0; i < 5; i++) {
      const z = -spec.front - 0.07 + i * 0.058
      patch(
        g,
        m.carbon,
        5,
        1,
        (u, v) => {
          const x = sign * (0.705 + 0.192 * u)
          return [x, deck(x, z) + 0.008 + v * 0.006, z + 0.034 * v]
        },
        sign < 0,
      )
    }
    const start = shapes[model].cabin[0]
    const seamStart = z0 + (model === 'gt3r' ? 0.122 : 0.025)
    for (const material of [m.black, m.paint]) {
      patch(
        g,
        material,
        2,
        26,
        (u, v) => {
          const z = mix(seamStart, start + 0.078, v)
          const ridge = material === m.paint
          const x =
            sign *
            (mix(model === 'm4' ? 0.367 : 0.451, 0.626, v) +
              (ridge ? -0.02 : 0.001) +
              u * (ridge ? 0.02 : 0.007))
          return base.corner(x, deck(x, z) + 0.005 + (ridge ? Math.sin(u * Math.PI) * 0.006 : 0), z)
        },
        sign < 0,
      )
    }
    const stripe = model === 'huracan' ? 0.605 : model === 'gt3r' ? 0.193 : 0.414
    for (const [offset, span, mat] of [
      [0, 0.107, m.white],
      [0.131, 0.042, m.accent],
    ] as const) {
      patch(
        g,
        mat,
        4,
        36,
        (u, v) => {
          const z = mix(z0, start + 0.097, v)
          const x = sign * (stripe * (0.65 + 0.35 * v) + offset + span * u)
          return base.corner(x, deck(x, z) + 0.005, z)
        },
        sign < 0,
      )
    }
    for (let i = 0; i < (model === 'huracan' ? 2 : 5); i++) {
      const z = z0 + 0.253 + i * 0.067
      patch(
        g,
        m.carbon,
        6,
        2,
        (u, v) => {
          const x = sign * (0.077 + 0.176 * u)
          return [x, deck(x, z) + 0.009 + v * 0.009, z + v * 0.046 + u * 0.039]
        },
        sign < 0,
      )
    }
  }
  return cowl
}

export function sculpt(g: THREE.Group, m: Paints, id: number, model: GT, base: Shell) {
  const { width, deck, z0, z1 } = base
  const spec = vehicles[model]
  const axes = [-spec.front, spec.rear]
  const badge = raceDecal(id, model)
  const radius = 0.374
  // Sample wheel openings by angle. A uniformly spaced strip previously
  // stretched the body colour over the almost vertical ends of each arch.
  const rows: number[] = [z0]
  function continueTo(z: number) {
    const prev = rows[rows.length - 1]
    const n = Math.ceil((z - prev) / 0.033)
    for (let k = 1; k <= n; k++) rows.push(mix(prev, z, k / n))
  }
  for (const axle of axes) {
    continueTo(axle - radius - 0.002)
    for (let i = 0; i <= 44; i++) rows.push(axle - radius * Math.cos((i * Math.PI) / 44))
    rows.push(axle + radius + 0.002)
  }
  continueTo(z1)
  const bottom = (z: number) => {
    const d = Math.min(...axes.map((a) => Math.abs(z - a)))
    return d <= radius + 1e-6 ? 0.341 + Math.sqrt(Math.max(0, radius ** 2 - d ** 2)) : 0.142
  }
  function flank(z: number, v: number, side: number, dx = 0): XYZ {
    const w = width(z)
    const h = deck(w, z)
    const y = mix(bottom(z), h, v)
    return base.corner(side * (base.panelWidth(z, v, bottom(z)) + dx), y, z)
  }
  // Leave an opening in the upper body instead of painting the cabin floor.
  const [, , , tail, , glassWidth] = shapes[model].cabin
  const cowl = bonnet(g, m, model, base)
  const boot = tail - 0.143
  patch(g, m.paint, 56, 38, (u, v) => {
    const z = mix(boot, z1, v)
    const x = width(z) * (2 * u - 1)
    return base.corner(x, deck(x, z), z)
  })
  for (const s of [-1, 1]) {
    patch(
      g,
      m.paint,
      17,
      64,
      (u, v) => {
        const z = mix(cowl, boot, v)
        const x = mix(glassWidth * 0.797, width(z), u) * s
        return base.corner(x, deck(x, z), z)
      },
      s < 0,
    )
  }
  for (const sign of [-1, 1]) {
    patch(
      g,
      m.paint,
      rows.length - 1,
      22,
      (u, v) => flank(rows[Math.round(u * (rows.length - 1))], v, sign),
      sign < 0,
    )
    for (const axle of axes) {
      patch(
        g,
        m.carbon,
        44,
        2,
        (u, v) => {
          const angle = Math.PI * (1 - u)
          const z = axle + Math.cos(angle) * (radius - v * 0.019)
          return [sign * (width(z) + 0.001), 0.341 + Math.sin(angle) * (radius - v * 0.019), z]
        },
        sign > 0,
      )
      patch(
        g,
        m.shade,
        40,
        2,
        (u, v) => {
          const angle = Math.PI * (1 - u)
          const z = axle + Math.cos(angle) * (radius + v * 0.014)
          return [sign * (width(z) + 0.001), 0.341 + Math.sin(angle) * (radius + v * 0.014), z]
        },
        sign < 0,
      )
      patch(
        g,
        m.black,
        36,
        1,
        (u, v) => {
          const angle = Math.PI * (1 - u)
          const z = axle + Math.cos(angle) * (radius - 0.017)
          return [sign * (width(z) - 0.314 * v), 0.341 + Math.sin(angle) * (radius - 0.017), z]
        },
        sign > 0,
      )
      for (const side of [-1, 1]) {
        const z = axle + side * 0.385
        box(g, m.black, [sign * (width(z) - 0.116), 0.224, z], [0.188, 0.245, 0.018])
      }
    }
    const low = mix(-spec.front + 0.39, spec.rear - 0.39, 0.5)
    box(g, m.carbon, [sign * 0.923, 0.113, low], [0.161, 0.102, spec.front + spec.rear - 0.744], 0.025)
    box(g, m.accent, [sign * 0.998, 0.139, low], [0.021, 0.024, spec.front + spec.rear - 0.744])
    // Body-panel breaks follow the stamped flank instead of floating decals.
    const door = model === 'amg' ? [-0.502, 0.728] : model === 'm4' ? [-0.716, 0.627] : [-0.729, 0.519]
    for (const [end, d] of door.entries()) {
      patch(
        g,
        m.black,
        1,
        24,
        (u, v) => {
          const inset = (1 - v) ** 3 * (end === 0 ? 0.122 : -0.124)
          return flank(d + inset + 0.008 * u, 0.086 + 0.91 * v, sign, 0.005)
        },
        sign < 0,
      )
    }
    patch(
      g,
      m.black,
      24,
      1,
      (u, v) => flank(mix(door[0] + 0.122, door[1] - 0.117, u), 0.084 + 0.014 * v, sign, 0.005),
      sign < 0,
    )
    for (const a of [-spec.front, spec.rear]) {
      for (const p of [-1, 1]) {
        const z = a + 0.387 * p
        patch(g, m.shade, 1, 10, (u, v) => flank(z + u * 0.007, 0.045 + 0.94 * v, sign, 0.004), sign < 0)
      }
    }
    if (sign === -1) {
      const cap = flank(spec.rear - 0.292, 0.655, sign, 0.009)
      rod(g, m.black, cap, [cap[0] - 0.014, cap[1], cap[2]], 0.061)
      rod(g, m.rotor, cap, [cap[0] - 0.017, cap[1], cap[2]], 0.046)
      rod(g, m.carbon, cap, [cap[0] - 0.02, cap[1], cap[2]], 0.031)
    }
    const doorWidth = model === 'huracan' ? 1.018 : 1.197
    const decalCenter = model === 'amg' ? 0.16 : -0.108
    patch(g, badge, 32, 15, (u, v) =>
      flank(decalCenter + sign * doorWidth * (0.5 - u), 0.226 + v * 0.56, sign, 0.009),
    )
    for (const [i, material] of [m.accent, m.white, m.carbon].entries()) {
      patch(
        g,
        material,
        5,
        24,
        (u, v) => {
          const z = 0.029 + i * 0.184 + [0.19, 0.072, 0.163][i] * u + 0.421 * v
          return flank(z, v * 0.986, sign, 0.005)
        },
        sign < 0,
      )
    }
    if (model === 'huracan' || model === 'gt3r') {
      patch(
        g,
        m.black,
        7,
        10,
        (u, v) => flank(0.525 + 0.23 * v + u * (0.346 - 0.18 * v), 0.125 + 0.823 * v, sign, 0.013),
        sign < 0,
      )
      patch(
        g,
        m.carbon,
        3,
        7,
        (u, v) => flank(0.496 + 0.22 * v + 0.041 * u, 0.15 + 0.796 * v, sign, 0.021),
        sign < 0,
      )
    }
    const doorZ = model === 'amg' ? 0.563 : 0.351
    box(g, m.carbon, flank(doorZ, 0.865, sign, 0.004), [0.028, 0.043, 0.159], 0.011)
    box(g, m.metal, flank(doorZ, 0.869, sign, 0.018), [0.012, 0.012, 0.092], 0.004)
    if (model === 'amg' || model === 'm4') {
      patch(
        g,
        m.black,
        6,
        4,
        (u, v) => flank(-spec.front + 0.467 + 0.228 * u + 0.058 * v, 0.378 + v * 0.489, sign, 0.014),
        sign < 0,
      )
      for (let i = 0; i < 3; i++)
        box(
          g,
          m.carbon,
          flank(-spec.front + 0.611, 0.492 + 0.111 * i, sign, 0.023),
          [0.024, 0.024, 0.187],
        ).rotation.y = -sign * 0.163
    }
  }
  box(g, m.carbon, [0, 0.138, 0], [1.639, 0.134, z1 - z0 - 0.276], 0.035)
  cabin(g, m, id, model, base)
}
