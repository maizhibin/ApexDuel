import * as THREE from 'three'
import { clamp, mix } from '../game/circuit.ts'
import { numberText } from '../game/livery.ts'
import { isPrototype, type Prototype, teams, vehicles } from '../game/vehicles.ts'
import type { XYZ } from './graphics.ts'
import { ductWall, type Outline, ventedPanel } from './gt-ducts.ts'
import { type GT, type Slice, shapes } from './gt-shapes.ts'
import { lettering, lightPaint, trimColor } from './livery.ts'
import { attach, box, lensOptics, type Material, type Paints, rod, standard } from './parts.ts'

export { type GT, shapes } from './gt-shapes.ts'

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

export function lightStrip(g: THREE.Group, m: Material, steps: number, surface: Surface, flip: boolean) {
  const { geometry } = patch(g, m, steps, 2, surface, flip)
  const uv = geometry.getAttribute('uv')
  lensOptics(geometry, (i) => uv.getY(i) === 0.5)
}

export function sample(table: Slice[], z: number, col: number) {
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
  const { sections: profile, style } = shapes[model]
  const coupe = style === 'round' || style === 'coupe' || style === 'mid'
  const wedge = style === 'wedge'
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
    const bulb = style === 'mid' ? 2.19 : style === 'round' ? 1.96 : wedge ? 2.02 : coupe ? 1.48 : 1.18
    const arch = Math.sin((crown ** bulb * Math.PI) / 2) ** 2
    // Cross the fender crest into a continuously curving shoulder. The lip
    // rolls into the bumper rather than ending in a flat cut across the nose.
    const bevel = clamp(1 - (1 - fraction) / (coupe ? 0.22 : wedge ? 0.137 : 0.17), 0, 1)
    const roll = (coupe ? 0.062 : wedge ? 0.044 : 0.052) * bevel ** 2.75
    const lip = clamp(1 - Math.min(z - z0, z1 - z) / 0.095, 0, 1)
    const edge = (coupe ? 0.023 : wedge ? 0.013 : 0.018) * lip ** 3
    const centerline = style === 'coupe' ? 0.029 : 0.012
    // Two character lines rise from the grille into the front haunches.
    const hood = clamp((z - z0) / (shapes[model].cabin[0] - z0), 0, 1)
    const line = fraction - mix(style === 'sedan' ? 0.392 : 0.474, 0.636, hood)
    const crease =
      (style === 'sedan' ? 0.021 : wedge ? 0.014 : 0.009) *
      Math.sin(Math.PI * hood) *
      (Math.exp(-((line / 0.057) ** 2)) - 0.76 * Math.exp(-(((line + 0.113) / 0.104) ** 2)))
    const bulge =
      model === 'mustang' || model === 'gtr'
        ? (model === 'mustang' ? 0.037 : 0.024) *
          clamp(1 - Math.abs(z + 1.496) / 0.83, 0, 1) *
          (1 - crown ** 4) ** 6
        : 0
    return (
      mix(center, shoulder, arch) - roll - edge + centerline * (1 - crown * crown) ** 2 + bulge + crease
    )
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
    const door =
      clamp((z + vehicles[model].front - 0.27) * 3.4, 0, 1) *
      clamp((vehicles[model].rear - z - 0.26) * 3.6, 0, 1)
    const waist =
      door *
      ((wedge ? 0.031 : 0.018) * Math.exp(-(((v - 0.712) / 0.083) ** 2)) -
        (coupe ? 0.039 : 0.028) * Math.sin(Math.PI * v) ** 2)
    return w - scoop + flare + waist
  }
  return { width, deck, z0, z1, corner, panelWidth }
}
export type Shell = ReturnType<typeof shell>

export function raceDecal(id: number, model: GT | Prototype, m: Paints) {
  const map = m.texture(m.pattern === 0 ? 768 : 200, 256, (ctx, { raceNumber, palette, pattern }) => {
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
    ctx.fillText(isPrototype(model) ? 'P1   /   PRO' : 'GT   /   PRO', 100, 32, 170)
    ctx.font = 'italic 900 160px Barlow, sans-serif'
    ctx.fillText(numberText(raceNumber), 96, 195, 167)
    ctx.fillStyle = '#141921'
    ctx.fillRect(5, 207, 190, 41)
    ctx.fillStyle = '#f7faff'
    ctx.font = 'italic 900 28px Barlow, sans-serif'
    ctx.fillText('APEX DUEL', 98, 237, 166)
    if (pattern !== 0) return
    ctx.fillStyle = '#fff'
    ctx.font = 'italic 900 106px Barlow, sans-serif'
    ctx.fillText(team.name, 444, 116, 397)
    ctx.font = '700 38px Barlow, sans-serif'
    ctx.letterSpacing = '7px'
    ctx.fillStyle = lightPaint(palette.accent) ? palette.accent : '#f2f5ff'
    ctx.fillText(model === 'huracan' ? 'S Q U A D R A' : 'MOTORSPORT', 431, 170, 351)
  })
  return standard('#e7e9ef', {
    map,
    alphaTest: 0.45,
    side: THREE.DoubleSide,
    roughness: 0.38,
    metalness: 0.08,
    envMapIntensity: 0.49,
    emissive: 0x868686,
    emissiveMap: map,
  })
}

export function windshieldBanner(m: Paints) {
  const map = m.texture(1024, 92, (ctx, { palette, pattern, raceNumber }) => {
    ctx.fillStyle = '#10131d'
    ctx.fillRect(0, 0, 1024, 92)
    const panel = trimColor(palette, pattern)
    ctx.fillStyle = panel
    ctx.fillRect(0, 81, 1024, 11)
    ctx.fillRect(0, 0, 186, 92)
    ctx.fillRect(838, 0, 186, 92)
    ctx.textAlign = 'center'
    ctx.font = 'italic 900 77px Barlow,sans-serif'
    ctx.letterSpacing = '8px'
    ctx.fillStyle = '#f8faff'
    ctx.fillText('APEX DUEL', 512, 67, 571)
    ctx.letterSpacing = '-1px'
    ctx.fillStyle = lettering(panel)
    ctx.font = 'italic 900 92px Barlow, sans-serif'
    ctx.fillText(numberText(raceNumber), 921, 75, 112)
  })
  return new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide })
}

export function raceMirror(g: THREE.Group, m: Paints, [cx, cy, cz]: XYZ, shield: Material) {
  const sign = Math.sign(cx)
  // The thin shell tapers towards the oncoming air. Its underside and
  // recessed rear-facing glass share a curved, swept-back rim.
  const mirror = (u: number, v: number): XYZ => {
    const angle = 2 * Math.PI * u
    const scale = Math.sin((v * Math.PI) / 2) ** 0.78
    const offset = 0.103 * Math.cos(angle) * scale
    return [
      cx + sign * offset,
      cy + 0.044 * Math.sin(angle) * scale + offset * 0.077,
      cz - 0.079 + 0.123 * v + 0.33 * offset,
    ]
  }
  patch(g, shield, 13, 7, (u, v) => mirror(0.5 * u, v), sign > 0)
  patch(g, m.carbon, 13, 7, (u, v) => mirror(0.5 + 0.5 * u, v), sign > 0)
  for (const [from, to, mat] of [
    [0, 0.86, m.glass],
    [0.86, 1, m.carbon],
  ] as const) {
    patch(
      g,
      mat,
      26,
      2,
      (u, v) => {
        const [x, y, z] = mirror(u, 1)
        const t = mix(from, to, v)
        return [mix(cx, x, t), mix(cy, y, t), mix(cz + 0.05, z, t)]
      },
      sign < 0,
    )
  }
}

export function canopy(model: GT, base: Shell) {
  const { deck } = base
  const [nose, front, back, tail, h, w] = shapes[model].cabin
  const style = shapes[model].style
  const round = style === 'round' || style === 'mid'
  const wedge = style === 'wedge'
  const fastback = style === 'coupe' || model === 'mustang'
  const saloon = style === 'sedan' && !fastback
  const cowl = deck(0, nose)
  const cabinSections: Slice[] = [
    [nose, w, cowl - 0.018, 0],
    [mix(nose, front, 0.14), w * 0.982, mix(deck(0, nose), h, 0.159), 0],
    [mix(nose, front, 0.69), w * 0.875, h - (wedge ? 0.117 : round ? 0.154 : 0.14), 0],
    [front, w * (round ? 0.824 : 0.81), h - (round ? 0.067 : wedge ? 0.032 : 0.046), 0],
    [mix(front, back, 0.44), w * (fastback ? 0.783 : 0.798), h, 0],
    [
      mix(front, back, 0.78),
      w * (fastback ? 0.769 : 0.792),
      h - (round ? 0.012 : saloon ? 0.006 : 0.008),
      0,
    ],
    [back, w * (round ? 0.808 : 0.792), h - (wedge ? 0.019 : round ? 0.038 : saloon ? 0.023 : 0.029), 0],
    [
      mix(back, tail, 0.26),
      w * (round ? 0.841 : fastback ? 0.81 : 0.827),
      h - (round ? 0.123 : wedge ? 0.125 : 0.101),
      0,
    ],
    [
      mix(back, tail, 0.65),
      w * (round ? 0.875 : fastback ? 0.845 : 0.867),
      mix(deck(0, tail), h, round ? 0.37 : saloon ? 0.316 : 0.334),
      0,
    ],
    [mix(back, tail, 0.88), w * 0.881, mix(deck(0, tail), h, 0.083), 0],
    [tail, w * 0.878, deck(0, tail) - 0.014, 0],
  ]
  const widthAt = (z: number) => sample(cabinSections, z, 1)
  function top(u: number, z: number, dy = 0): XYZ {
    const height = sample(cabinSections, z, 2)
    const crown = round ? 0.046 : fastback ? 0.038 : wedge ? 0.021 : 0.028
    const drop = crown * u * u + (wedge ? 0.029 : 0.039) * u ** 8
    // On tall, crowned bonnets the scuttle can fall away faster than the
    // glass. Seat the entire lower edge, fading the correction into the roof.
    const seat =
      z < front
        ? Math.max(0, cowl - drop - deck(w * u, nose)) * (1 - THREE.MathUtils.smoothstep(z, nose, front))
        : 0
    return [widthAt(z) * u, height - drop - seat + dy, z]
  }
  return { top, widthAt, round, wedge, saloon, fastback }
}

function cabin(g: THREE.Group, m: Paints, model: GT, base: Shell) {
  const { deck } = base
  const [nose, front, back, tail, h, w] = shapes[model].cabin
  const style = shapes[model].style
  const { top, widthAt, round, wedge, saloon, fastback } = canopy(model, base)
  const roof = standard('#1a202c', { roughness: 0.26, metalness: 0.55 })
  const glass = new THREE.MeshPhysicalMaterial({
    color: '#06101a',
    metalness: 0.24,
    roughness: 0.082,
    clearcoat: 0.48,
    clearcoatRoughness: 0.062,
    envMapIntensity: 0.76,
    transparent: true,
    opacity: 0.672,
    depthWrite: false,
  })
  const banner = windshieldBanner(m)
  const seal = standard('#111318', { roughness: 0.59, envMapIntensity: 0.21 })
  function side(sign: number, z: number, v: number, dx = 0): XYZ {
    const upper = top(sign, z)
    const x =
      mix(w + 0.014 * Math.sin(z * 1.8), Math.abs(upper[0]), v) +
      (round ? 0.042 : fastback ? 0.032 : wedge ? 0.01 : 0.024) * Math.sin(v * Math.PI)
    const y = mix(deck(x, z) - 0.038, upper[1], v)
    return [sign * (x + dx), y, z]
  }
  for (const sign of [-1, 1]) {
    const left = nose + (wedge ? 0.224 : 0.17)
    const right = tail - (wedge ? 0.58 : saloon ? 0.31 : fastback ? 0.516 : 0.497)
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
    // Sliding ventilation hatch and its two bonded guides on the side glass.
    for (const [at, span, trim] of [
      [0.206, 0.026, m.carbon],
      [0.792, 0.022, m.carbon],
      [0.21, 0.005, m.metal],
      [0.802, 0.005, m.metal],
    ] as const) {
      patch(
        g,
        trim,
        14,
        1,
        (u, v) => windowPoint(mix(0.215, divider - 0.03, u), at + v * span, 0.006),
        sign < 0,
      )
    }
    for (const edge of [0.266, 0.421]) {
      patch(
        g,
        seal,
        1,
        7,
        (u, v) => windowPoint(edge + 0.006 * u - 0.013 * v, 0.227 + v * 0.574, 0.007),
        sign < 0,
      )
    }
    patch(
      g,
      m.carbon,
      1,
      5,
      (u, v) => windowPoint(0.404 + u * 0.012 - 0.012 * v, 0.441 + v * 0.149, 0.014),
      sign < 0,
    )
    for (const u of [0.157, 0.31, 0.52, 0.74, 0.878]) {
      for (const v of [0.046, 0.946]) {
        const p = windowPoint(u, v, 0.003)
        const stud = attach(g, new THREE.CircleGeometry(0.005, 7), m.metal, p)
        stud.rotation.y = (sign * Math.PI) / 2
      }
    }
    const mirrorZ = left + (wedge ? 0.265 : 0.142)
    const mount = side(sign, mirrorZ, 0.142, 0.005)
    const cy = mount[1] + (model === 'm4' ? 0.065 : 0.095)
    const cx = model === 'm4' ? 1.024 : 1.047
    const cz = mirrorZ - 0.081
    const arm: XYZ = [sign * (cx - 0.035), cy - 0.027, cz + 0.009]
    const shield = m.pattern === 0 && model === 'm4' ? m.paint : m.accent
    rod(g, m.carbon, mount, arm, 0.021, 0.013)
    rod(g, m.carbon, [mount[0], mount[1] - 0.019, mirrorZ - 0.079], arm, 0.012, 0.009)
    box(g, m.black, mount, [0.028, 0.052, 0.094], 0.009)
    raceMirror(g, m, [sign * cx, cy, cz], shield)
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
  patch(g, seal, 32, 3, (u, v) => top(mix(-0.905, 0.905, u), mix(nose, nose + 0.081, v), 0.005))
  patch(g, glass, 28, 16, (u, v) => top(mix(-0.914, 0.914, u), mix(nose, front, v)))
  patch(g, banner, 20, 3, (u, v) =>
    top(mix(0.903, -0.903, u), mix(front - 0.173, front - 0.011, v), 0.005),
  )
  patch(g, m.paint, 24, 12, (u, v) => top(mix(-0.91, 0.91, u), mix(front, back, v)))
  if (m.pattern === 0)
    patch(g, roof, 16, 6, (u, v) =>
      top(mix(-0.705, 0.705, u), mix(front + 0.029, back - 0.019, v), 0.005),
    )
  patch(g, wedge ? roof : glass, 24, 23, (u, v) => top(mix(-0.905, 0.905, u), mix(back, tail, v)))
  const start = top(-0.13, nose + 0.091, 0.019)
  const joint = top(-0.593, nose + 0.174, 0.041)
  rod(g, m.carbon, start, joint, 0.009, 0.006)
  patch(
    g,
    m.black,
    20,
    1,
    (u, v) => top(-0.238 - 0.636 * u, nose + 0.108 + 0.116 * u + 0.017 * v, 0.011),
    true,
  )
  if (!wedge && style !== 'mid') {
    // The bonded edge and clips follow the rear screen instead of the
    // deck plane, so they remain flush on both fastbacks and saloons.
    for (const edge of [0, 1]) {
      patch(g, seal, 24, 1, (u, v) =>
        top(mix(-0.89, 0.89, u), mix(back + 0.003, tail - 0.046, edge) + v * 0.028, 0.004),
      )
      for (const side of [-1, 1])
        patch(
          g,
          m.carbon,
          3,
          4,
          (u, v) =>
            top(
              side * (0.52 + u * 0.045),
              mix(back - 0.016, tail - 0.078, edge) + 0.085 * v,
              0.011 + 0.004 * Math.sin(v * Math.PI),
            ),
          side < 0,
        )
    }
    for (let i = 1; i < 8; i++) {
      const z = mix(back, tail, i / 9 + 0.033)
      patch(g, m.carbon, 12, 1, (u, v) => top(mix(-0.85, 0.85, u), z + 0.002 * v, 0.005))
    }
  }
  if (model === 'huracan') {
    // A stepped engine cover with a dark return under the trailing edge.
    // The slots open towards the rear and remain visible in the chase view.
    for (let i = 0; i < 7; i++) {
      const z = back + 0.196 + i * 0.122
      const vane = (u: number, v: number, drop = 0) => {
        const t = u * 2 - 1
        const lip = (1 - t ** 8) * (0.008 + v * 0.041 - drop)
        return top(t * 0.804, z + 0.101 * v - 0.046 * Math.abs(t), lip + 0.004)
      }
      patch(g, m.carbon, 16, 2, vane)
      patch(g, m.black, 16, 1, (u, v) => vane(u, 1, 0.052 * (1 - v)), true)
    }
    // The central fin blends into the spine behind the intake.
    const fin = (u: number, v: number, side: number): XYZ => {
      const z = mix(0.412, 1.908, u)
      const base = Math.max(top(0, z)[1], deck(0, z))
      const crest = mix(h + 0.085, 0.856, u ** 1.48)
      return [side * (0.022 - 0.016 * v), mix(base - 0.014, crest, v), z]
    }
    for (const side of [-1, 1]) {
      patch(g, m.carbon, 24, 3, (u, v) => fin(u, v, side), side < 0)
      patch(g, m.paint, 24, 1, (u, v) => fin(u, 1 + v * 0.069, side), side < 0)
    }
    patch(g, m.paint, 1, 24, (u, v) => fin(v, 1.069, 2 * u - 1))
    patch(g, m.carbon, 1, 3, (u, v) => fin(1, v * 1.069, 2 * u - 1), true)
  } else if (wedge || style === 'mid') {
    // High rear haunches buttress the fastback, with a vented engine cover
    // between them. Each profile has its own taper, vane pitch and count.
    const count = model === 'r8' ? 6 : model === 'f296' ? 3 : model === 'vela' ? 7 : 4
    const span = model === 'c8' ? 0.53 : model === 'm720' ? 0.39 : 0.474
    for (const s of [-1, 1]) {
      patch(
        g,
        m.paint,
        8,
        26,
        (u, v) => {
          const t = Math.sin(v * Math.PI)
          const z = mix(back, tail, v)
          const start = top(s * (0.798 - t * 0.15), z)
          const x = mix(Math.abs(start[0]), w - 0.024, u)
          const lift = (model === 'f296' ? 0.096 : model === 'c8' ? 0.067 : 0.046) * t
          const y = mix(start[1] + 0.007, deck(x, z) - 0.012, u ** 2) + lift * Math.sin(Math.PI * u)
          return [s * x, y, z]
        },
        s < 0,
      )
      if (model === 'vela') {
        // Two hollow flying buttresses bridge the short glasshouse and the
        // wide rear haunches, leaving daylight over the engine cover.
        const bridge = (t: number, v: number, thick: number): XYZ => {
          const x = mix(0.494, 0.877, v) + t * mix(0.108, 0.045, v)
          const z = mix(0.347, 1.647, v) - t * 0.086
          const y = mix(h - 0.055, deck(x, 1.647) - 0.033, v ** 1.88)
          return [s * x, y + 0.01 * Math.sin(t * Math.PI) - 0.016 * t - thick, z]
        }
        patch(g, m.paint, 5, 20, (u, v) => bridge(u, v, 0), s < 0)
        patch(g, m.carbon, 5, 20, (u, v) => bridge(u, v, 0.036), s > 0)
        for (const edge of [0, 1])
          patch(
            g,
            edge ? m.accent : m.paint,
            2,
            20,
            (u, v) => bridge(edge, v, u * 0.036),
            s === 1 - edge * 2,
          )
      }
    }
    for (let i = 0; i < count; i++) {
      const at = mix(back, tail, 0.36 + (0.49 * i) / count)
      patch(g, m.carbon, 14, 2, (u, v) => {
        const z = at + 0.056 * v
        const x = (2 * u - 1) * span
        return [x, Math.max(deck(x, z), top(x / widthAt(z), z)[1]) + 0.013 + 0.019 * v, z]
      })
    }
  }
  if (model === 'huracan' || (!wedge && style !== 'mid' && !round)) {
    const large = model === 'huracan'
    const span = large ? 0.285 : 0.214
    const scoop = (u: number, v: number): XYZ => {
      const offset = (u * 2 - 1) * (span - (large ? 0.215 : 0.043) * v)
      const z = front + 0.048 + (large ? 0.826 : 0.39) * v
      const height = large ? 0.141 * (1 - v ** 2.2) : 0.076 * (1 - v) ** 1.46
      return top(offset, z, 0.003 + height * (1 - 0.38 * (2 * u - 1) ** 6))
    }
    patch(g, m.carbon, 14, 10, scoop)
    for (const edge of [0, 1]) {
      patch(
        g,
        m.carbon,
        1,
        10,
        (u, v) => {
          const p = scoop(edge, v)
          p[1] = mix(p[1], top(p[0] / widthAt(p[2]), p[2])[1], u)
          return p
        },
        edge === 0,
      )
    }
    patch(g, m.black, 14, 2, (u, v) => {
      const p = scoop(u, 0)
      p[1] = mix(top((u * 2 - 1) * span, p[2])[1], p[1], v)
      p[2] += 0.015 * (1 - v)
      return p
    })
    patch(g, m.carbon, 14, 1, (u, v) => {
      const [x, y, z] = scoop(u, 0)
      return [x, y - 0.009 * (1 - v), z - 0.002]
    })
  }
  if (model === 'gt3r') {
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
type BonnetMaterials = Record<'paint' | 'black' | 'metal' | 'white' | 'carbon' | 'accent', Material> & {
  pattern: number
}
export function bonnet(g: THREE.Group, m: BonnetMaterials, model: GT, base: Shell) {
  const { width, z0, deck } = base
  const spec = vehicles[model]
  const cowl = shapes[model].cabin[0] + 0.114
  const face = (x: number, z: number, d = 0): XYZ => base.corner(x, deck(x, z) + d, z)
  const openings: Outline[] = []
  const extractor =
    model === 'm4' || model === 'amg' || model === 'mustang' || model === 'gt3r' || model === 'gtr'
  const porsche = model === 'gt3r'
  // One central radiator outlet on the 911. The paint and stripes follow
  // the depressed ramp all the way down to the leading edge of the vent.
  const rampStart = z0 + 0.439
  const rampDepth = (z: number) => {
    const t = (z - rampStart) / 0.651
    return t < 0 || t > 1 ? 0 : -0.107 * (1 - t) ** 1.74
  }
  if (porsche) {
    const throat = (u: number, v: number): [number, number] => [
      (2 * u - 1) * mix(0.336, 0.425, v),
      rampStart + 0.651 * v,
    ]
    const lip: Outline = [throat(0, 0), throat(1, 0), throat(1, 1), throat(0, 1)]
    openings.push(lip)
    ductWall(g, m.carbon, face, lip, 0.111, false)
    patch(g, m.paint, 26, 16, (u, v) => {
      const [x, z] = throat(u, v)
      return face(x, z, rampDepth(z))
    })
    patch(g, m.black, 24, 2, (u, v) =>
      face((2 * u - 1) * 0.338, rampStart + 0.034 - 0.024 * v, -0.108 + v * 0.106),
    )
    for (const sign of [-1, 1]) {
      const side: Outline = [
        [0.371, 0.225],
        [0.421, 0.214],
        [0.502, 0.431],
        [0.396, 0.431],
      ]
      const port: Outline = side.map(([x, z]) => [x * sign, z0 + z])
      openings.push(port)
      ductWall(g, m.carbon, face, port, 0.041, false)
      patch(
        g,
        m.black,
        4,
        5,
        (u, v) =>
          face(sign * mix(0.371 + 0.025 * v, 0.421 + 0.081 * v, u), z0 + 0.21 + v * 0.23, -0.038),
        sign < 0,
      )
    }
  } else if (extractor) {
    for (const s of [-1, 1]) {
      const wide = model === 'm4' || model === 'mustang'
      const start = z0 + 0.418
      const length = model === 'amg' ? 0.774 : wide ? 0.72 : 0.53
      const throat = (u: number, v: number): [number, number] => {
        const low = 0.112
        const edge = wide ? 0.483 : 0.402
        const x = mix(low + 0.046 * v, edge - 0.087 * (1 - v), u)
        const z = start + v * length + (wide ? 0.067 : 0.025) * u
        return [s * x, z]
      }
      const outline: Outline = [throat(0, 0), throat(1, 0), throat(1, 1), throat(0, 1)]
      openings.push(outline)
      ductWall(g, m.carbon, face, outline, 0.083, false)
      patch(g, m.black, 6, 8, (u, v) => face(...throat(u, v), -0.081), s < 0)
      // A deep ramp discharges the radiator air through the upper opening.
      patch(
        g,
        m.carbon,
        10,
        10,
        (u, v) => {
          const [x, z] = throat(u, v)
          return face(x, z, -0.079 * (1 - v ** 1.4))
        },
        s < 0,
      )
      const count = model === 'm4' ? 1 : model === 'mustang' ? 6 : 5
      for (let j = 0; j < count; j++) {
        const v0 = 0.142 + (0.711 * j) / count
        patch(
          g,
          m.carbon,
          8,
          3,
          (u, v) => {
            const [x, z] = throat(0.027 + 0.946 * u, v0 + v * (count === 1 ? 0.195 : 0.08))
            return face(x, z, -0.046 * (1 - v) + 0.011 * v)
          },
          s < 0,
        )
      }
    }
  }
  if (openings.length) {
    const panel = ventedPanel(
      (u, v) => {
        const z = mix(z0, cowl, v)
        return [width(z) * (2 * u - 1), z]
      },
      face,
      false,
      openings,
    )
    attach(g, panel, m.paint, [0, 0, 0])
  } else
    patch(g, m.paint, 56, 38, (u, v) => {
      const z = mix(z0, cowl, v)
      return face(width(z) * (2 * u - 1), z)
    })
  for (const sign of [-1, 1]) {
    // Captive hood fasteners.
    const hx = sign * (porsche ? 0.311 : extractor ? 0.58 : 0.526),
      hz = z0 + (porsche ? 0.149 : 0.652)
    const hy = deck(hx, hz) + 0.004
    rod(g, m.black, [hx, hy - 0.006, hz], [hx, hy + 0.006, hz], 0.028)
    rod(g, m.metal, [hx, hy + 0.005, hz], [hx, hy + 0.009, hz], 0.018)
    box(g, m.black, [hx, hy + 0.01, hz], [0.007, 0.005, 0.022])
    const count = model === 'm4' ? 10 : 6
    const outlet = (u: number, v: number, depth: number) => {
      const z = -spec.front - (model === 'm4' ? 0.298 : 0.173) + v * count * 0.052
      const x = sign * (0.705 + 0.19 * u + 0.018 * v)
      return face(x, z, depth)
    }
    // The blades stand proud at the rear and die away into the shoulders.
    // Leave the dark slots visible from a low front or cockpit view.
    patch(g, m.black, 7, count * 2, (u, v) => outlet(u, v, 0.004), sign < 0)
    for (let i = 0; i < count; i++) {
      const blade = (u: number, v: number) =>
        outlet(
          0.016 + u * 0.968,
          (i + 0.13 + 0.45 * v) / count,
          0.005 + 0.012 * v * (1 - (2 * u - 1) ** 6),
        )
      patch(g, m.carbon, 7, 1, blade, sign < 0)
      patch(
        g,
        m.black,
        7,
        1,
        (u, v) => {
          const [x, y, z] = blade(u, 1)
          return [x, y - 0.013 * v, z + 0.005 * v]
        },
        sign < 0,
      )
    }
    const start = shapes[model].cabin[0]
    const seamStart = z0 + (porsche ? 0.122 : 0.025)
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
            (mix(extractor ? 0.445 : 0.451, 0.626, v) +
              (ridge ? -0.02 : 0.001) +
              u * (ridge ? 0.02 : 0.007))
          return base.corner(x, deck(x, z) + 0.005 + (ridge ? Math.sin(u * Math.PI) * 0.006 : 0), z)
        },
        sign < 0,
      )
    }
    const stripe = extractor
      ? 0.012
      : model === 'huracan'
        ? 0.344
        : model === 'm720'
          ? 0.193
          : model === 'lyra'
            ? 0.035
            : 0.414
    if (m.pattern === 0)
      for (const [offset, span, mat] of [
        [0, extractor ? 0.061 : 0.107, m.white],
        [extractor ? 0.073 : 0.131, extractor ? 0.019 : 0.042, m.accent],
      ] as const) {
        patch(
          g,
          mat,
          4,
          36,
          (u, v) => {
            const z = mix(porsche ? rampStart + 0.044 : z0, start + 0.097, v)
            const x = sign * (stripe * (0.65 + 0.35 * v) + offset + span * u)
            return face(x, z, 0.005 + (porsche ? rampDepth(z) : 0))
          },
          sign < 0,
        )
      }
    if (model === 'lyra') {
      // A pair of raised, rear-facing extraction ducts along the long bonnet.
      const duct = (u: number, v: number, d = 0): XYZ => {
        const z = mix(-1.869, -0.869 + u * 0.07, v)
        const x = sign * (mix(0.202, 0.259, v) + mix(0.137, 0.237, v) * u)
        return [x, deck(x, z) + 0.005 + (1 - d) * v ** 1.6 * (0.029 + 0.036 * Math.sin(Math.PI * u)), z]
      }
      patch(g, m.paint, 9, 18, (u, v) => duct(u, v), sign < 0)
      patch(g, m.black, 9, 1, (u, v) => duct(u, 1, 1 - v), sign < 0)
      for (const edge of [0, 1])
        patch(g, m.paint, 1, 18, (u, v) => duct(edge, v, u), sign === 1 - 2 * edge)
      for (let j = 0; j < 3; j++)
        patch(
          g,
          m.carbon,
          7,
          2,
          (u, v) => {
            const [x, y, z] = duct(0.104 + 0.77 * u, 0.682 + j * 0.092 + 0.04 * v)
            return [x, y + 0.005 + v * 0.005, z]
          },
          sign < 0,
        )
      continue
    }
    if (extractor) continue
    const style = shapes[model].style
    const vents = style === 'wedge' ? 2 : style === 'mid' ? 3 : 5
    for (let i = 0; i < vents; i++) {
      const z = z0 + (style === 'sedan' ? 0.435 : 0.253) + i * 0.067
      patch(
        g,
        m.carbon,
        6,
        2,
        (u, v) => {
          const x =
            sign *
            ((model === 'm720' ? 0.026 : style === 'mid' ? 0.179 : 0.077) +
              (model === 'm720' ? 0.088 : 0.176) * u)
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
  const badge = raceDecal(id, model, m)
  const style = shapes[model].style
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
  if (model === 'lyra') {
    const lip = (u: number, v: number, dy: number) => {
      const x = (2 * u - 1) * 0.814
      const z = mix(z1 - 0.141, z1 - 0.015, v)
      return base.corner(x, deck(x, z) + 0.005 + v ** 1.6 * (0.072 - 0.063 * x * x) - dy, z)
    }
    patch(g, m.paint, 32, 7, (u, v) => lip(u, v, 0))
    patch(g, m.carbon, 32, 1, (u, v) => lip(u, 1, 0.036 * v))
  }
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
    const door =
      style === 'coupe' ? [-0.502, 0.728] : style === 'sedan' ? [-0.716, 0.627] : [-0.729, 0.519]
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
    // Leave the whole number board ahead of the side intakes on both
    // flanks. The artwork reads left to right on either side of the car.
    const shortDoor = model === 'm720' || model === 'vela'
    const inset = model === 'f296' || model === 'c8'
    const space = shortDoor ? 0.78 : inset ? 0.91 : style === 'wedge' ? 0.97 : 1.082
    const doorWidth = m.pattern !== 0 ? 0.264 : space
    const decalCenter = shortDoor ? -0.268 : inset ? -0.165 : style === 'coupe' ? 0.123 : -0.066
    patch(
      g,
      badge,
      30,
      19,
      (u, v) => flank(decalCenter + sign * doorWidth * (0.5 - u), 0.231 + v * 0.509, sign, 0.0058),
      true,
    )
    if (m.pattern === 0)
      for (const [i, material] of [m.accent, m.white, m.carbon].entries()) {
        patch(
          g,
          material,
          5,
          24,
          (u, v) => {
            const z = 0.029 + i * 0.184 + [0.19, 0.072, 0.163][i] * u + 0.421 * v
            return flank(z, v * 0.986, sign, 0.0026)
          },
          sign < 0,
        )
      }
    if (model === 'm4') {
      // Rear cooling scoop at the step between the door and the wider arch.
      const intake = (u: number, v: number, d: number) =>
        flank(
          mix(0.676 + 0.08 * (1 - v) ** 4, 1.081 - 0.037 * v, u),
          0.129 + v * (0.56 + 0.082 * u),
          sign,
          d,
        )
      patch(g, m.black, 16, 12, (u, v) => intake(u, v, 0.018), sign < 0)
      patch(
        g,
        m.carbon,
        6,
        10,
        (u, v) => intake(0.389 * u, v, 0.019 + 0.038 * Math.sin(Math.PI * u)),
        sign < 0,
      )
      patch(g, m.paint, 7, 11, (u, v) => intake(0.89 + u * 0.129, v, 0.016 + (1 - u) * 0.048), sign < 0)
      for (const edge of [0, 1]) {
        patch(
          g,
          m.carbon,
          14,
          2,
          (u, v) => intake(u, edge + (1 - 2 * edge) * v * 0.045, 0.022 + v * 0.019),
          sign < 0,
        )
      }
      // Blend the oval side exit into the sill, with a rolled lip
      // outside the heat shield and a dark recess behind it.
      const outlet = (u: number, r: number, x: number): XYZ => {
        const a = Math.PI * 2 * u
        const dy = 0.04 * r * Math.sin(a)
        return [sign * (x - 0.37 * dy), 0.206 + dy, 0.568 + 0.078 * r * Math.cos(a)]
      }
      for (const [mat, inner, outer, d1, d2] of [
        [m.black, 0, 0.86, 0.956, 0.959],
        [m.black, 0.86, 0.9, 0.959, 0.992],
        [m.rotor, 0.9, 1, 0.992, 0.995],
        [m.carbon, 1, 1.22, 0.995, 0.986],
      ] as const)
        patch(g, mat, 24, 1, (u, v) => outlet(u, mix(inner, outer, v), mix(d1, d2, v)), sign > 0)
      patch(
        g,
        m.carbon,
        24,
        4,
        (u, v) => {
          const [x, y, z] = outlet(u, 1.22, 0.986)
          const height = Math.sin(2 * Math.PI * u)
          const edge = flank(
            0.579 + 0.19 * Math.cos(2 * Math.PI * u) + 0.033 * height,
            0.067 + 0.093 * height,
            sign,
            -0.002,
          )
          return [mix(x, edge[0], v ** 2), mix(y, edge[1], v), mix(z, edge[2], v)]
        },
        sign > 0,
      )
    } else if (model === 'vela') {
      // Stepped side intake. The sill turns up to feed three separate vanes.
      const port = (u: number, v: number, depth: number) => {
        const a = 0.609 - 0.466 * v
        return flank(mix(a, 0.819 + v * 0.041, u), 0.125 + 0.823 * v, sign, depth)
      }
      patch(g, m.black, 12, 12, (u, v) => port(u, v, 0.019), sign < 0)
      patch(g, m.accent, 2, 8, (u, v) => port(u * 0.066, v, 0.038), sign < 0)
      for (let i = 0; i < 3; i++) {
        const t = i * 0.191 + 0.18
        patch(
          g,
          m.paint,
          10,
          3,
          (u, v) =>
            port(0.07 + 0.916 * u, t + 0.178 * u + 0.069 * v, 0.028 + 0.048 * Math.sin(Math.PI * u)),
          sign < 0,
        )
      }
    } else if (style === 'mid' || model === 'r8' || model === 'c8') {
      // The mouth widens toward the rear axle and rolls over the door seam.
      const inset = (v: number) =>
        model === 'r8'
          ? 0.484 + 0.054 * v
          : model === 'c8'
            ? 0.764 - 0.512 * v
            : model === 'f296'
              ? 0.823 - 0.482 * Math.sin(v * 1.81)
              : 0.549 - 0.394 * Math.sin(v * 3.14)
      const intake = (u: number, v: number, d: number) => {
        const start = inset(v)
        const z = mix(start, spec.rear - 0.424 - 0.058 * (1 - v), u)
        return flank(z, 0.05 + 0.925 * v, sign, d)
      }
      patch(g, m.black, 16, 16, (u, v) => intake(u, v, 0.018), sign < 0)
      patch(
        g,
        m.carbon,
        5,
        16,
        (u, v) => intake((model === 'r8' ? 0.64 : 0.117) * u, v, 0.024 + Math.sin(u * Math.PI) * 0.033),
        sign < 0,
      )
      if (model !== 'r8') patch(g, m.accent, 2, 16, (u, v) => intake(0.02 * u, v, 0.039), sign < 0)
      if (model === 'r8' || model === 'f296')
        for (let i = 0; i < 4; i++)
          patch(
            g,
            m.wheel,
            9,
            1,
            (u, v) =>
              intake(mix(model === 'r8' ? 0.64 : 0.154, 0.998, u), 0.211 + i * 0.148 + v * 0.019, 0.029),
            sign < 0,
          )
    } else if (model === 'huracan' || model === 'gt3r') {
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
    const doorZ =
      style === 'coupe'
        ? 0.563
        : model === 'vela'
          ? 0.07
          : style === 'mid' || model === 'c8'
            ? 0.159
            : 0.351
    box(g, m.carbon, flank(doorZ, 0.865, sign, 0.004), [0.028, 0.043, 0.159], 0.011)
    box(g, m.metal, flank(doorZ, 0.869, sign, 0.018), [0.012, 0.012, 0.092], 0.004)
    if (style === 'coupe' || style === 'sedan') {
      const gill = (u: number, v: number, depth: number) =>
        flank(
          -spec.front +
            0.421 +
            u * (0.176 + v * 0.064) +
            (model === 'gtr' ? 0.186 * (1 - v) : 0.028 * v),
          0.306 + 0.55 * v,
          sign,
          depth,
        )
      patch(g, m.black, 7, 10, (u, v) => gill(u, v, 0.009), sign < 0)
      patch(g, m.paint, 5, 10, (u, v) => gill(-0.17 + u * 0.21, v, 0.004 + u * u * 0.036), sign < 0)
      patch(g, m.carbon, 2, 10, (u, v) => gill(0.04 + 0.09 * u, v, 0.04 - 0.031 * u), sign < 0)
      if (model === 'vantage') {
        patch(
          g,
          m.metal,
          16,
          1,
          (u, v) => flank(-0.924 + u * 0.54, 0.824 - u * 0.034 + v * 0.04, sign, 0.028),
          sign < 0,
        )
      } else
        for (let i = 0; i < 3; i++)
          patch(
            g,
            m.carbon,
            8,
            3,
            (u, v) =>
              gill(
                0.059 + 0.96 * u,
                0.162 + i * 0.254 + 0.066 * u + 0.072 * v,
                0.011 + 0.023 * (1 - u) + 0.012 * Math.sin(v * Math.PI),
              ),
            sign < 0,
          )
    }
  }
  box(g, m.carbon, [0, 0.138, 0], [1.639, 0.134, z1 - z0 - 0.276], 0.035)
  cabin(g, m, model, base)
}
