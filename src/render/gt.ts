import * as THREE from 'three'
import { clamp, mix } from '../game/circuit.ts'
import { type Livery, numberText } from '../game/livery.ts'
import type { Tyre } from '../game/setup.ts'
import { isPrototype, type Prototype, vehicles } from '../game/vehicles.ts'
import { occupant } from './driver.ts'
import { finishBody } from './finish.ts'
import { paintTexture, tile, type XYZ } from './graphics.ts'
import { type GT, lightStrip, patch, type Shell, sculpt, shapes, shell } from './gt-body.ts'
import { hasFascia, headlamp, rears, taillight, wingEnd } from './gt-fascia.ts'
import { darkLettering, wingGraphic } from './livery.ts'
import {
  attach,
  blade,
  box,
  carShadow,
  combine,
  type Material,
  type Paints,
  paints,
  rainLamp,
  rod,
  standard,
  tailpipe,
  wheel,
} from './parts.ts'
import { prototypeBody } from './prototype.ts'
import { brand, marque } from './trim.ts'

type XY = [number, number]
type Curve = XY[]

function perforations() {
  const map = tile(
    paintTexture(128, 128, (ctx) => {
      ctx.fillStyle = '#3c414b'
      ctx.fillRect(0, 0, 128, 128)
      for (let i = -1; i < 10; i++)
        for (let j = -1; j <= 5; j++) {
          ctx.beginPath()
          for (let n = 0; n < 6; n++) {
            const angle = (n * Math.PI) / 3
            ctx.lineTo(i * 16 + 9.5 * Math.cos(angle), 32 * j + 16 * (i % 2) + 8.4 * Math.sin(angle))
          }
          ctx.closePath()
          ctx.fillStyle = '#04060b'
          ctx.fill()
        }
    }),
  )
  map.repeat.set(1.72, 1.72)
  return standard('#989ca2', { map, roughness: 0.7, envMapIntensity: 0.085, side: THREE.DoubleSide })
}

// Work in metres on either bumper. The depth function conforms to the rounded
// face, so the lamp guides, badges and mesh vents sit on top of the bodywork.
function bumper(g: THREE.Group, m: Paints, base: Shell, dir: 1 | -1) {
  const rear = dir === 1
  const z = rear ? base.z1 : base.z0
  const width = base.width(z)
  const face = (x: number, y: number, layer = 0): XYZ => {
    const ratio = clamp((y - 0.142) / (base.deck(x, z) - 0.142), 0, 1)
    const gap = 1 - clamp(Math.abs(x) / base.panelWidth(z, ratio), 0, 1) ** 4
    const bulge = gap * Math.sin(ratio * Math.PI) * (rear ? 0.056 : 0.074)
    const lip = clamp((1 - ratio) * 6, 0, 1)
    const round = gap * 0.031 * (1 - (1 - lip) ** 3) * ratio ** 3
    const [px, , pz] = base.corner(x, y, z)
    return [px, y, pz + dir * (bulge + round + layer)]
  }
  patch(
    g,
    m.paint,
    64,
    28,
    (u, v) => {
      const x = base.panelWidth(z, v) * (2 * u - 1)
      if (u === 0 || u === 1) return base.corner(x, mix(0.142, base.deck(width, z), v), z)
      return face(x, mix(0.142, base.deck(x, z), v))
    },
    rear,
  )
  function plane(mat: Material, x: number, y: number, w: number, h: number, layer = 0.018) {
    patch(g, mat, 10, 3, (u, v) => face(x + dir * (u - 0.5) * w, y + (v - 0.5) * h, layer), true)
  }
  function poly(mat: Material, pts: Curve, layer = 0.011, mirror = 1) {
    const pos: number[] = [],
      idx: number[] = [],
      uv: number[] = []
    const path = pts.map(([x, y]) => new THREE.Vector2(x * mirror, y))
    const triangles = THREE.ShapeUtils.triangulateShape(path, [])
    // Subdivide the painted faces to follow the curvature at the centre.
    function triangle(a: THREE.Vector2, b: THREE.Vector2, c: THREE.Vector2, n: number) {
      if (n > 0) {
        const ab = a.clone().lerp(b, 0.5),
          bc = b.clone().lerp(c, 0.5),
          ca = c.clone().lerp(a, 0.5)
        triangle(a, ab, ca, n - 1)
        triangle(ab, b, bc, n - 1)
        triangle(ca, bc, c, n - 1)
        triangle(ab, bc, ca, n - 1)
        return
      }
      const k = pos.length / 3
      for (const point of [a, b, c]) {
        pos.push(...face(point.x, point.y, layer))
        uv.push(point.x * 5, point.y * 5)
      }
      idx.push(k, rear ? k + 1 : k + 2, rear ? k + 2 : k + 1)
    }
    // A rear vent can span most of the bumper. Its outer edge must stay
    // above the rounded paint without oversampling small slats and seams.
    let depth = 2
    if (rear) {
      const span = new THREE.Box2().setFromPoints(path).getSize(new THREE.Vector2())
      depth = clamp(Math.ceil(Math.log2(Math.max(span.x, span.y) / 0.12)), 0, 3)
    }
    for (const [a, b, c] of triangles) triangle(path[a], path[b], path[c], depth)
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    geo.setIndex(idx)
    geo.computeVertexNormals()
    attach(g, geo, mat, [0, 0, 0])
  }
  function line(mat: Material, pts: Curve, size: number, layer = 0.023, mirror = 1) {
    for (let i = 1; i < pts.length; i++) {
      const [x0, y0] = pts[i - 1],
        [x1, y1] = pts[i]
      const w = (0.5 * size) / Math.hypot(x1 - x0, y1 - y0)
      const dx = (y1 - y0) * w,
        dy = (x0 - x1) * w
      poly(
        mat,
        [
          [x0 + dx, y0 + dy],
          [x1 + dx, y1 + dy],
          [x1 - dx, y1 - dy],
          [x0 - dx, y0 - dy],
        ],
        layer,
        mirror,
      )
    }
  }
  // Join both edges of an LED rail at the same mitre. Independent quads
  // left gaps on the outside of the bend and doubled up on the inside.
  function rail(mat: Material, pts: Curve, size: number, layer: number, mirror = 1) {
    const path = pts.map(([x, y]) => new THREE.Vector2(x, y))
    const last = path.length - 1
    const loop = path[0].equals(path[last])
    const spans = path.slice(1).map((b, i) => b.clone().sub(path[i]))
    const normals = spans.map(({ x, y }) => new THREE.Vector2(-y, x).normalize())
    const offsets = path.map((_, i) => {
      const a = normals[i - 1] ?? normals[loop ? last - 1 : 0]
      const b = normals[i] ?? normals[loop ? 0 : last - 1]
      const n = a.clone().add(b).normalize()
      return n.multiplyScalar((0.5 * size) / Math.max(0.5, n.dot(a)))
    })
    const rows = [{ center: path[0], offset: offsets[0] }]
    for (const [i, span] of spans.entries()) {
      const count = Math.ceil(span.length() / 0.045)
      for (let j = 1; j <= count; j++)
        rows.push({
          center: path[i].clone().lerp(path[i + 1], j / count),
          offset: offsets[i].clone().lerp(offsets[i + 1], j / count),
        })
    }
    lightStrip(
      g,
      mat,
      rows.length - 1,
      (u, v) => {
        const { center, offset } = rows[Math.round(u * (rows.length - 1))]
        const t = 2 * v - 1
        return face(
          mirror * (center.x + t * offset.x),
          center.y + t * offset.y,
          layer + 0.002 * (1 - t * t),
        )
      },
      mirror > 0,
    )
  }
  function label(
    legend: string | typeof numberText,
    x: number,
    y: number,
    w: number,
    h: number,
    layer = 0.027,
    dark: boolean | 'auto' = false,
  ) {
    const digits = typeof legend === 'function'
    const width = digits ? 256 : 768
    const draw = (ctx: CanvasRenderingContext2D, { palette, raceNumber }: Livery) => {
      const text = digits ? legend(raceNumber) : legend
      ctx.fillStyle = (dark === 'auto' ? darkLettering(palette) : dark) ? '#141821' : '#f6f8ff'
      ctx.textAlign = 'center'
      ctx.font = 'italic 900 112px Barlow, sans-serif'
      ctx.letterSpacing = '7px'
      ctx.translate(width / 2, 0)
      ctx.scale((width * 0.944) / ctx.measureText(text).width, 1)
      ctx.fillText(text, 0, 104)
    }
    const map =
      digits || dark === 'auto'
        ? m.texture(width, 128, draw, digits ? 'digits' : 'colors')
        : paintTexture(width, 128, (ctx) => draw(ctx, m.livery))
    const mat = new THREE.MeshBasicMaterial({ map, alphaTest: 0.43 })
    plane(mat, x, y, w, h, layer)
  }
  return { z, width, poly, line, rail, face, plane, label }
}
export type Bumper = ReturnType<typeof bumper>

function badge(g: THREE.Group, m: Paints, model: GT, pos: XYZ, size: number, rear: boolean) {
  const [x, y, z] = pos
  const sign = rear ? 1 : -1
  const dark = m.black
  const disk = (mat: Material, r: number, d: number) =>
    rod(g, mat, [x, y, z], [x, y, z + sign * d], r * size)
  if (model === 'm4') {
    disk(m.metal, 1, 0.009)
    disk(dark, 0.91, 0.012)
    const blue = standard('#2d8edb', { roughness: 0.2 })
    for (let i = 0; i < 4; i++) {
      const mesh = attach(
        g,
        new THREE.CircleGeometry(size * 0.656, 12, (i * Math.PI) / 2, Math.PI / 2),
        i % 2 === 0 ? m.white : blue,
        [x, y, z + sign * 0.014],
      )
      if (!rear) mesh.rotation.y = Math.PI
    }
  } else if (model === 'amg') {
    disk(dark, 1, 0.004)
    attach(g, new THREE.TorusGeometry(0.955 * size, 0.069 * size, 8, 48), m.metal, [
      x,
      y,
      z + sign * 0.012,
    ])
    for (let i = 0; i < 3; i++) {
      const t = (i * Math.PI * 2) / 3
      rod(
        g,
        m.metal,
        [x, y, z + sign * 0.022],
        [x + Math.sin(t) * 0.92 * size, y + Math.cos(t) * 0.92 * size, z + sign * 0.016],
        size * 0.122,
        size * 0.036,
      )
    }
  }
}

function back(
  g: THREE.Group,
  m: Paints,
  model: GT,
  base: Shell,
  mesh: Material,
  lit: Material,
  id: number,
) {
  const panel = bumper(g, m, base, 1)
  const { poly, line, rail, z, label, face, plane } = panel
  const smoked = new THREE.MeshPhysicalMaterial({
    color: '#3a030b',
    clearcoat: 0.8,
    clearcoatRoughness: 0.11,
    metalness: 0.36,
    roughness: 0.24,
  })
  const bmw = model === 'm4',
    amg = model === 'amg',
    porsche = model === 'gt3r',
    lambo = model === 'huracan'
  const hip = base.deck(0, z)
  const edge = base.width(z)
  const spoilerY = shapes[model].wing
  const wingZ = vehicles[model].length * 0.5 - 0.186
  const wingMat = standard('#fff', {
    map: wingGraphic(brand[model], m),
    roughness: 0.42,
    metalness: 0.19,
    envMapIntensity: 0.29,
  })
  const style = shapes[model].style
  const w = style === 'wedge' ? 0.964 : style === 'coupe' ? 0.942 : style === 'mid' ? 0.922 : 0.975
  const backLip = wingZ + 0.145
  // Separate end plates and curved wing with two load-bearing struts.
  patch(g, m.carbon, 28, 8, (u, v) => [
    (u * 2 - 1) * w,
    spoilerY - 0.013 + 0.024 * Math.cos(u * Math.PI * 2) + 0.055 * (v - 0.36) ** 2 * 3,
    wingZ - 0.214 + 0.355 * v,
  ])
  box(g, m.carbon, [0, spoilerY + 0.03, backLip], [w * 2, 0.139, 0.056], 0.018).rotation.x = 0.17
  box(g, m.accent, [0, spoilerY + 0.098, backLip - 0.013], [w * 2, 0.014, 0.065], 0.005)
  const faceWing = attach(g, new THREE.PlaneGeometry(2 * w - 0.018, 0.118), wingMat, [
    0,
    spoilerY + 0.036,
    backLip + 0.03,
  ])
  faceWing.rotation.x = 0.17
  box(g, m.carbon, [0, hip + 0.012, z - 0.034], [edge * 1.83, 0.039, 0.089], 0.014).rotation.x = -0.21
  for (const sign of [-1, 1]) {
    const px =
      sign * (style === 'coupe' ? 0.484 : style === 'wedge' ? 0.386 : style === 'mid' ? 0.355 : 0.435)
    const foot = z - (porsche ? 0.48 : 0.252)
    const y = base.deck(px, foot)
    const high = porsche || style === 'sedan' || style === 'mid'
    const top: XYZ = [px, spoilerY + (high ? 0.044 : -0.005), wingZ - (high ? 0.212 : 0.06)]
    rod(g, m.carbon, [px, y - 0.034, foot + 0.048], top, 0.043, 0.033)
    rod(g, m.carbon, [px, y - 0.026, foot + 0.17], top, 0.03, 0.027)
    rod(g, m.carbon, top, [px, spoilerY + 0.008, wingZ + 0.053], 0.03)
    box(g, m.carbon, [px, y + 0.018, foot + 0.104], [0.101, 0.04, 0.256], 0.009)
    if (hasFascia(model)) {
      wingEnd(g, m, model, [sign * w, spoilerY, wingZ])
    } else {
      const end = box(
        g,
        m.carbon,
        [sign * w, spoilerY + 0.016, wingZ - 0.018],
        [0.031, 0.251, 0.484],
        0.014,
      )
      end.rotation.x = -0.196
      box(
        g,
        m.accent,
        [sign * w, spoilerY + 0.043, wingZ + 0.229],
        [0.039, 0.163, 0.017],
        0.006,
      ).rotation.x = -0.196
      box(g, m.paint, [sign * (w + 0.017), spoilerY + 0.062, wingZ], [0.012, 0.097, 0.364]).rotation.x =
        -0.184
    }
    if (bmw) {
      poly(
        mesh,
        [
          [0.623, 0.469],
          [0.82, 0.541],
          [0.887, 0.501],
          [0.842, 0.235],
          [0.712, 0.211],
          [0.682, 0.354],
        ],
        0.015,
        sign,
      )
      for (let j = 0; j < 4; j++)
        line(
          m.carbon,
          [
            [0.712, 0.306 + 0.042 * j],
            [0.866, 0.324 + 0.042 * j],
          ],
          0.012,
          0.028,
          sign,
        )
      const outer: Curve = [
        [0.242, 0.727],
        [0.881, 0.788],
        [0.884, 0.603],
        [0.646, 0.579],
        [0.502, 0.648],
        [0.285, 0.655],
      ]
      poly(m.black, outer, 0.016, sign)
      poly(
        smoked,
        [
          [0.266, 0.719],
          [0.867, 0.769],
          [0.85, 0.63],
          [0.646, 0.592],
          [0.5, 0.667],
          [0.303, 0.666],
        ],
        0.022,
        sign,
      )
      rail(
        lit,
        [
          [0.299, 0.699],
          [0.569, 0.719],
          [0.856, 0.747],
          [0.798, 0.666],
          [0.62, 0.653],
          [0.564, 0.708],
        ],
        0.026,
        0.028,
        sign,
      )
      rail(
        lit,
        [
          [0.426, 0.687],
          [0.529, 0.686],
          [0.589, 0.645],
          [0.685, 0.618],
          [0.807, 0.633],
        ],
        0.013,
        0.029,
        sign,
      )
      for (let j = 0; j < 4; j++)
        rail(
          lit,
          [
            [0.635 + 0.048 * j, 0.685],
            [0.673 + 0.048 * j, 0.717],
          ],
          0.009,
          0.032,
          sign,
        )
      line(
        m.shade,
        [
          [0.572, 0.814],
          [0.543, 0.574],
          [0.432, 0.533],
          [0.013, 0.533],
        ],
        0.008,
        0.013,
        sign,
      )
    } else if (amg) {
      poly(
        mesh,
        [
          [0.136, 0.452],
          [0.507, 0.499],
          [0.827, 0.507],
          [0.801, 0.305],
          [0.633, 0.241],
          [0.194, 0.275],
        ],
        0.019,
        sign,
      )
      const housing: Curve = [
        [0.229, 0.697],
        [0.423, 0.732],
        [0.739, 0.752],
        [0.834, 0.721],
        [0.81, 0.635],
        [0.608, 0.606],
        [0.303, 0.63],
      ]
      poly(m.black, housing, 0.013, sign)
      poly(
        smoked,
        [
          [0.255, 0.687],
          [0.487, 0.713],
          [0.79, 0.725],
          [0.785, 0.656],
          [0.61, 0.625],
          [0.316, 0.644],
        ],
        0.018,
        sign,
      )
      rail(
        lit,
        [
          [0.258, 0.687],
          [0.401, 0.709],
          [0.747, 0.734],
          [0.802, 0.713],
          [0.774, 0.656],
          [0.589, 0.636],
          [0.318, 0.65],
          [0.258, 0.687],
        ],
        0.016,
        0.027,
        sign,
      )
      for (let j = 0; j < 14; j++)
        rail(
          lit,
          [
            [0.351 + 0.03 * j, 0.662],
            [0.366 + 0.03 * j, 0.692 + j * 0.0013],
          ],
          0.011,
          0.03,
          sign,
        )
      line(
        m.carbon,
        [
          [0.496, 0.82],
          [0.533, 0.586],
          [0.333, 0.543],
          [0, 0.547],
        ],
        0.007,
        0.014,
        sign,
      )
      // Recess the twin side exits within the carbon sill.
      box(g, m.carbon, [sign * 0.911, 0.213, -0.361], [0.128, 0.14, 0.303], 0.028)
      box(g, m.black, [sign * 0.97, 0.211, -0.361], [0.021, 0.116, 0.255], 0.009)
      for (const z of [-0.419, -0.303]) {
        tailpipe(g, m, [sign * 0.967, 0.211, z], [sign * 0.999, 0.211, z], 0.048, 0.05)
      }
    } else if (lambo) {
      poly(
        m.black,
        [
          [0, 0.708],
          [0.905, 0.698],
          [0.903, 0.445],
          [0.737, 0.313],
          [0, 0.34],
        ],
        0.017,
        sign,
      )
      poly(
        mesh,
        [
          [0, 0.566],
          [0.736, 0.56],
          [0.881, 0.503],
          [0.72, 0.367],
          [0, 0.367],
        ],
        0.028,
        sign,
      )
      poly(
        smoked,
        [
          [0.247, 0.674],
          [0.87, 0.677],
          [0.807, 0.581],
          [0.39, 0.581],
        ],
        0.023,
        sign,
      )
      rail(
        lit,
        [
          [0.277, 0.661],
          [0.41, 0.615],
          [0.833, 0.63],
        ],
        0.022,
        0.034,
        sign,
      )
      rail(
        lit,
        [
          [0.399, 0.615],
          [0.501, 0.662],
          [0.864, 0.665],
        ],
        0.015,
        0.035,
        sign,
      )
      rail(
        lit,
        [
          [0.568, 0.655],
          [0.504, 0.614],
          [0.633, 0.591],
          [0.776, 0.598],
        ],
        0.011,
        0.035,
        sign,
      )
      line(
        m.accent,
        [
          [0.11, 0.309],
          [0.758, 0.279],
          [0.909, 0.431],
        ],
        0.022,
        0.038,
        sign,
      )
      for (let j = 0; j < 3; j++)
        line(
          m.carbon,
          [
            [0.506 + 0.062 * j, 0.383],
            [0.579 + 0.062 * j, 0.543],
          ],
          0.016,
          0.038,
          sign,
        )
    } else if (hasFascia(model)) {
      taillight(g, m, model, panel, mesh, smoked, lit, sign)
    } else {
      poly(
        mesh,
        [
          [0.369, 0.405],
          [0.722, 0.439],
          [0.725, 0.245],
          [0.584, 0.218],
          [0.429, 0.253],
        ],
        0.019,
        sign,
      )
      for (let j = 0; j < 3; j++)
        line(
          m.carbon,
          [
            [0.462, 0.291 + j * 0.042],
            [0.735, 0.305 + j * 0.042],
          ],
          0.014,
          0.03,
          sign,
        )
      line(
        m.black,
        [
          [0.527, 0.67],
          [0.755, 0.658],
          [0.741, 0.55],
          [0.51, 0.546],
        ],
        0.046,
        0.018,
        sign,
      )
      rail(
        lit,
        [
          [0.503, 0.646],
          [0.741, 0.643],
          [0.723, 0.598],
          [0.539, 0.583],
        ],
        0.023,
        0.029,
        sign,
      )
      // Follow the rear quarter all the way around to the wheel arch.
      for (const [material, height, depth] of [
        [m.black, 0.073, 0.014],
        [lit, 0.024, 0.022],
      ] as const) {
        const ribbon = (u: number, v: number): XYZ => {
          const arc = Math.min(1, u * 2)
          const y =
            0.622 + 0.021 * u + (0.85 - u * 0.55) * (v - 0.5) * height + (material === lit ? 0.011 : 0)
          const end = face(sign * mix(0.69, 0.86, arc), y, depth)
          if (u <= 0.5) return end
          const t = (u - 0.5) * 2
          const pos = z - 0.258 * t
          const w = base.width(pos)
          const side = base.panelWidth(pos, clamp((y - 0.142) / (base.deck(w, pos) - 0.142), 0, 1))
          const p = base.corner(sign * (side + depth * 0.74), y, pos)
          return [mix(end[0], p[0], t ** 0.58), y, mix(end[2], p[2], t)]
        }
        if (material === lit) lightStrip(g, material, 26, ribbon, sign > 0)
        else patch(g, material, 26, 3, ribbon, sign > 0)
      }
    }
    if (!amg) {
      const pipe = (x: number, y: number, r: number) => {
        const origin = face(sign * x, y, 0.017)
        // Follow the curvature of the bumper around each heat shield, even
        // where a pair of outlets straddles the corner of the mesh vent.
        patch(g, m.carbon, 24, 1, (u, v) => {
          const a = u * Math.PI * 2
          const radius = r * (0.91 + 0.19 * v)
          return face(sign * x + Math.cos(a) * radius, y + Math.sin(a) * radius, 0.033 - v * 0.009)
        })
        tailpipe(g, m, [origin[0], y, origin[2] - 0.037], [origin[0], y + 0.005, origin[2] + 0.085], r)
      }
      if (bmw) {
        pipe(0.46, 0.269, 0.064)
        pipe(0.603, 0.269, 0.064)
      }
      if (lambo) pipe(0.214, 0.467, 0.091)
      if (porsche) pipe(0.11, 0.269, 0.093)
      if (hasFascia(model))
        for (const [x, y, r] of rears[model].pipes) if (x !== 0 || sign === 1) pipe(x, y, r)
    }
  }
  if (bmw || amg) {
    badge(g, m, model, face(0, bmw ? 0.697 : 0.672, 0.017), bmw ? 0.048 : 0.072, true)
    label(bmw ? 'M4' : 'AMG', 0.293, 0.587, 0.144, 0.058, 0.028, 'auto')
    if (amg) label('GT3', -0.29, 0.575, 0.148, 0.047, 0.031, 'auto')
  }
  if (lambo) label('Huracán', 0, 0.637, 0.418, 0.073, 0.037)
  if (porsche) {
    plane(m.black, 0, 0.6, 1.445, 0.132, 0.014)
    rail(
      lit,
      [
        [-0.563, 0.644],
        [0.563, 0.644],
      ],
      0.029,
      0.023,
    )
    label('P O R S C H E', 0, 0.581, 0.744, 0.061, 0.029)
  }
  const sign = id % 2 === 0 ? -1 : 1
  if (!lambo) {
    const h = hasFascia(model) ? rears[model].plate : porsche ? 0.441 : 0.422
    const small = model === 'f296'
    plane(m.black, 0, h, small ? 0.438 : 0.566, small ? 0.09 : 0.153, 0.035)
    label(bmw ? 'M4 GT3' : marque[model], 0, h, small ? 0.368 : 0.481, small ? 0.068 : 0.121, 0.044)
    const x = sign * (model === 'm720' ? 0.629 : 0.468)
    plane(m.white, x, 0.433, 0.145, 0.118, 0.042)
    label(numberText, x, 0.433, 0.122, 0.104, 0.051, true)
  }
  for (const side of [-1, 1]) {
    poly(
      m.carbon,
      [
        [0, 0.131],
        [edge - 0.022, 0.128],
        [edge - 0.012, 0.3],
        [edge * 0.74, 0.224],
        [0.328, 0.218],
        [0.278, 0.302],
        [0, 0.309],
      ],
      0.017,
      side,
    )
    line(
      m.accent,
      [
        [0.139, 0.22],
        [0.332, 0.197],
        [edge * 0.79, 0.203],
        [edge * 0.976, 0.279],
      ],
      0.014,
      0.034,
      side,
    )
  }
  // A rising exit ramp and raked fences leave a central bay for the rain light.
  const d = (u: number, v: number, h: number): XYZ => {
    const t = 2 * u - 1
    return [
      t * edge * (0.96 + 0.024 * v),
      h + v * v * 0.052 + 0.022 * t ** 4,
      z - 0.375 + v * (0.517 - 0.113 * t ** 4),
    ]
  }
  patch(g, m.carbon, 24, 4, (u, v) => d(u, v, 0.119))
  patch(g, m.black, 24, 4, (u, v) => d(u, v, 0.087), true)
  patch(g, m.carbon, 24, 2, (u, v) => d(u, 1, 0.087 + 0.032 * v), true)
  for (const side of [-1, 1]) {
    for (const t of [0.142, 0.409, 0.706, 0.978]) {
      const [x, h, end] = d(0.5 + side * t * 0.5, 1, 0.119)
      const top = h + (porsche && t < 0.2 ? 0 : 0.026)
      blade(g, m.carbon, x, t > 0.9 ? 0.023 : 0.012, [
        [z - 0.32, 0.113],
        [end - 0.146, h - 0.011],
        [end - 0.039, top],
        [end + 0.015, top],
        [end + 0.024, 0.139],
        [end - 0.009, 0.067],
        [end - 0.155, 0.063],
        [z - 0.309, 0.08],
      ])
    }
  }
  rainLamp(g, m, lit, [0, 0.151, z + 0.154])
  const eye = face(-0.32, 0.29, 0.077)
  rod(g, m.carbon, face(-0.32, 0.334), [eye[0], 0.334, eye[2]], 0.021, 0.012)
  const loop = attach(g, new THREE.TorusGeometry(0.044, 0.009, 6, 24), m.gilt, eye)
  loop.rotation.y = 0.19
}

function front(g: THREE.Group, m: Paints, model: GT, base: Shell, mesh: Material) {
  const panel = bumper(g, m, base, -1)
  const { poly, line, z, face } = panel
  const sources: XYZ[] = []
  const light = new THREE.MeshBasicMaterial({
    color: model === 'm4' || model === 'lyra' ? '#ffef9e' : '#f3faff',
  })
  const lensGlass = new THREE.MeshPhysicalMaterial({
    color: '#859ab3',
    metalness: 0.45,
    clearcoat: 1,
    clearcoatRoughness: 0.061,
    roughness: 0.113,
    transparent: true,
    depthWrite: false,
    opacity: 0.31,
  })
  const housing = standard('#101620', { roughness: 0.24, metalness: 0.52 })
  const rim = standard('#eeeeee', { metalness: 0.34, roughness: 0.34 })
  const amg = model === 'amg',
    bmw = model === 'm4',
    lambo = model === 'huracan'
  const frontZ = -vehicles[model].length * 0.5
  for (const sign of [-1, 1]) {
    if (bmw || amg) {
      // Wrap the lamp around the front fender and taper up towards the hood.
      const edge = bmw ? 0.79 : 0.738
      const shoulder = (u: number, v: number, h: number): XYZ => {
        const x = sign * (edge + u * (base.width(z) - edge - 0.016) + v * 0.016)
        const len = (bmw ? 0.192 : 0.261) * u
        const a = face(x, bmw ? 0.537 + 0.068 * u : 0.486 + 0.064 * u, 0.009 + h)
        const b = base.corner(x, base.deck(x, z + len) + h + 0.005, z + len)
        return [
          mix(a[0], b[0], v) + sign * 0.032 * Math.sin(v * Math.PI),
          mix(a[1], b[1], v),
          mix(a[2], b[2], v),
        ]
      }
      patch(g, housing, 8, 8, (u, v) => shoulder(u, v, 0.001), sign < 0)
      patch(g, lensGlass, 8, 8, (u, v) => shoulder(u, v, 0.009), sign < 0)
      patch(g, rim, 9, 1, (u, v) => shoulder(u, 0.88 + v * 0.04, 0.006), sign < 0)
    }
    if (bmw) {
      const kidney: Curve = [
        [0.018, 0.678],
        [0.232, 0.633],
        [0.315, 0.579],
        [0.326, 0.249],
        [0.24, 0.174],
        [0.061, 0.178],
        [0.022, 0.417],
      ]
      poly(mesh, kidney, 0.02, sign)
      line(m.carbon, [...kidney, kidney[0]], 0.027, 0.035, sign)
      for (let i = 0; i < 4; i++)
        line(
          m.black,
          [
            [0.049, 0.258 + i * 0.094],
            [0.301, 0.241 + i * 0.095],
          ],
          0.019,
          0.038,
          sign,
        )
      for (let i = 0; i < 2; i++)
        line(
          m.carbon,
          [
            [0.129 + i * 0.069, 0.195],
            [0.091 + i * 0.102, 0.597],
          ],
          0.013,
          0.04,
          sign,
        )
      poly(
        mesh,
        [
          [0.396, 0.476],
          [0.601, 0.491],
          [0.782, 0.466],
          [0.826, 0.219],
          [0.41, 0.187],
        ],
        0.016,
        sign,
      )
      poly(
        m.black,
        [
          [0.272, 0.632],
          [0.785, 0.709],
          [0.86, 0.669],
          [0.842, 0.534],
          [0.472, 0.514],
        ],
        0.019,
        sign,
      )
      const cover: Curve = [
        [0.292, 0.632],
        [0.631, 0.69],
        [0.846, 0.704],
        [0.854, 0.535],
        [0.471, 0.519],
      ]
      poly(lensGlass, cover, 0.053, sign)
      line(
        rim,
        [
          [0.316, 0.631],
          [0.621, 0.68],
          [0.819, 0.692],
        ],
        0.007,
        0.035,
        sign,
      )
      for (let i = 0; i < 2; i++) {
        const x = 0.43 + i * 0.172
        const cy = 0.615 + i * 0.029
        const center = face(sign * (x + 0.093), cy, 0.031)
        if (i === 1) sources.push(face(sign * (x + 0.093), cy, 0.069))
        const projector = attach(g, new THREE.SphereGeometry(0.039, 16, 10), m.metal, center)
        projector.scale.set(1.45, 1, 0.46)
        const bulb = attach(g, new THREE.SphereGeometry(0.026, 12, 10), m.glass, [
          center[0],
          cy,
          center[2] - 0.012,
        ])
        bulb.scale.z = 0.38
        line(
          light,
          [
            [x, 0.616 + i * 0.027],
            [x + 0.053, 0.549 + i * 0.028],
            [x + 0.137, 0.56 + i * 0.033],
            [x + 0.16, 0.654 + i * 0.027],
          ],
          0.025,
          0.029,
          sign,
        )
      }
      line(
        m.carbon,
        [
          [0.381, 0.458],
          [0.578, 0.468],
          [0.718, 0.378],
          [0.763, 0.229],
        ],
        0.046,
        0.023,
        sign,
      )
    } else if (amg) {
      poly(
        mesh,
        [
          [0, 0.566],
          [0.467, 0.563],
          [0.59, 0.489],
          [0.481, 0.238],
          [0, 0.219],
        ],
        0.017,
        sign,
      )
      line(
        m.carbon,
        [
          [0, 0.571],
          [0.472, 0.566],
          [0.607, 0.495],
          [0.487, 0.221],
          [0, 0.202],
        ],
        0.033,
        0.028,
        sign,
      )
      for (let j = 0; j < 7; j++) {
        const x = 0.038 + 0.071 * j
        line(
          rim,
          [
            [x, 0.232],
            [x * 1.04, 0.542],
          ],
          0.019,
          0.035,
          sign,
        )
      }
      poly(
        mesh,
        [
          [0.541, 0.202],
          [0.626, 0.396],
          [0.791, 0.395],
          [0.803, 0.196],
        ],
        0.014,
        sign,
      )
      const lens: Curve = [
        [0.504, 0.571],
        [0.628, 0.603],
        [0.791, 0.59],
        [0.804, 0.472],
        [0.644, 0.468],
      ]
      poly(housing, lens, 0.021, sign)
      poly(lensGlass, lens, 0.044, sign)
      sources.push(face(sign * 0.662, 0.537, 0.06))
      line(
        light,
        [
          [0.533, 0.571],
          [0.635, 0.594],
          [0.77, 0.562],
          [0.773, 0.502],
          [0.676, 0.493],
        ],
        0.022,
        0.029,
        sign,
      )
      for (let j = 0; j < 3; j++)
        line(
          light,
          [
            [0.629 + j * 0.042, 0.538],
            [0.661 + j * 0.042, 0.519],
          ],
          0.023,
          0.031,
          sign,
        )
    } else if (lambo) {
      poly(
        mesh,
        [
          [0, 0.361],
          [0.185, 0.342],
          [0.311, 0.178],
          [0, 0.157],
        ],
        0.018,
        sign,
      )
      poly(
        m.black,
        [
          [0.233, 0.379],
          [0.748, 0.377],
          [0.748, 0.202],
          [0.37, 0.178],
        ],
        0.019,
        sign,
      )
      line(
        m.accent,
        [
          [0.238, 0.363],
          [0.355, 0.17],
          [0.647, 0.163],
          [0.752, 0.254],
        ],
        0.021,
        0.029,
        sign,
      )
      for (let i = 0; i < 3; i++)
        line(
          m.carbon,
          [
            [0.38 + i * 0.082, 0.349],
            [0.455 + i * 0.081, 0.207],
          ],
          0.024,
          0.034,
          sign,
        )
      const head = (u: number, v: number, raise: number): XYZ => {
        const p = z + 0.213 + 0.402 * v
        const x = sign * (0.446 + 0.218 * v + u * (0.361 - 0.108 * v))
        return base.corner(x, base.deck(x, p) + raise * (1 - 0.54 * v ** 3), p)
      }
      patch(g, housing, 12, 10, (u, v) => head(u, v, 0.009), sign < 0)
      patch(g, lensGlass, 12, 10, (u, v) => head(u, v, 0.035), sign < 0)
      // Close the backs of the lamps against the fender. In the windscreen
      // view the driver's sightline grazes this edge of the housing.
      patch(g, housing, 12, 1, (u, v) => head(u, 1, 0.036 * v), sign < 0)
      for (const side of [0, 1])
        patch(g, housing, 10, 1, (u, v) => head(side, u, 0.036 * v), sign === 2 * side - 1)
      sources.push(head(0.514, 0.46, 0.043))
      patch(g, rim, 12, 1, (u, v) => head(u, 0.018 + v * 0.019, 0.019), sign < 0)
      for (const side of [0.32, 0.718]) {
        const beam = attach(
          g,
          new THREE.SphereGeometry(0.043, 18, 10),
          m.metal,
          head(side, 0.464, 0.014),
        )
        beam.scale.y = 0.42
        const projector = attach(
          g,
          new THREE.SphereGeometry(0.031, 14, 9),
          m.glass,
          head(side, 0.471, 0.027),
        )
        projector.scale.y = 0.37
      }
      for (const [u0, v0, u1, v1] of [
        [0.058, 0.073, 0.497, 0.33],
        [0.498, 0.33, 0.9, 0.118],
        [0.495, 0.31, 0.608, 0.864],
      ]) {
        const length = Math.hypot(u1 - u0, v1 - v0)
        patch(
          g,
          light,
          9,
          1,
          (u, v) => {
            const halfWidth = (0.066 * (v - 0.5)) / length
            return head(
              mix(u0, u1, u) - (v1 - v0) * halfWidth,
              mix(v0, v1, u) + (u1 - u0) * halfWidth,
              0.019,
            )
          },
          sign < 0,
        )
      }
    } else if (hasFascia(model)) {
      sources.push(headlamp(g, m, model, panel, base, mesh, light, housing, lensGlass, sign))
    } else {
      poly(
        mesh,
        [
          [0, 0.404],
          [0.286, 0.408],
          [0.378, 0.189],
          [0, 0.18],
        ],
        0.022,
        sign,
      )
      poly(
        mesh,
        [
          [0.362, 0.379],
          [0.7, 0.435],
          [0.725, 0.181],
          [0.46, 0.178],
        ],
        0.018,
        sign,
      )
      for (let i = 0; i < 3; i++)
        line(
          m.carbon,
          [
            [0.489, 0.242 + i * 0.06],
            [0.72, 0.262 + i * 0.06],
          ],
          0.022,
          0.03,
          sign,
        )
      const pod = new THREE.Group()
      pod.position.set(sign * 0.713, 0.649, -1.889)
      pod.rotation.x = 0.876
      pod.rotation.y = sign * -0.192
      const lens = attach(pod, new THREE.SphereGeometry(0.164, 28, 16), housing, [0, 0, 0])
      const cover = attach(pod, new THREE.SphereGeometry(0.166, 28, 14), lensGlass, [0, 0, 0])
      cover.scale.set(0.94, 1.27, 0.499)
      const reflector = attach(pod, new THREE.SphereGeometry(0.054, 16, 12), m.metal, [0, 0, -0.047])
      reflector.scale.z = 0.27
      const bulb = attach(pod, new THREE.SphereGeometry(0.042, 12, 10), m.glass, [0, 0, -0.055])
      bulb.scale.z = 0.25
      lens.scale.set(0.93, 1.28, 0.33)
      const ring = attach(pod, new THREE.TorusGeometry(0.136, 0.011, 6, 40), light, [0, 0, -0.031])
      ring.scale.set(0.945, 1.235, 1)
      for (const dx of [-1, 1])
        for (const dy of [-1, 1]) {
          box(pod, light, [dx * 0.058, dy * 0.062, -0.052], [0.044, 0.036, 0.013], 0.006)
        }
      combine(pod)
      pod.updateMatrix()
      sources.push(new THREE.Vector3(0, 0, -0.094).applyMatrix4(pod.matrix).toArray())
      for (const part of [...pod.children]) {
        part.applyMatrix4(pod.matrix)
        g.add(part)
      }
    }
    const fins = model === 'vantage' || model === 'f296' ? 1 : 2
    for (let i = 0; i < fins; i++) {
      // Dive planes wrap around the bumper instead of puncturing the side.
      const vane = (u: number, v: number, dy: number): XYZ => {
        const depth = z + 0.074 + i * 0.068 + v * 0.419
        const y = 0.226 + i * 0.117 + v * (0.046 + (1 - v) * 0.031)
        const ratio = (y - 0.142) / (base.deck(base.width(depth), depth) - 0.142)
        const reach = (model === 'r8' ? 0.107 : 0.091) * (1 - 0.944 * v ** 2)
        const point = base.corner(sign * base.panelWidth(depth, ratio), y, depth)
        return [point[0] + sign * mix(-0.013, reach, u), y + dy + 0.023 * u * v, point[2]]
      }
      patch(g, m.carbon, 2, 10, (u, v) => vane(u, v, 0), sign < 0)
      patch(g, m.black, 2, 10, (u, v) => vane(u, v, -0.012), sign > 0)
      patch(g, m.carbon, 1, 10, (u, v) => vane(1, v, -u * 0.012), sign < 0)
    }
  }
  badge(g, m, model, face(0, bmw ? 0.704 : 0.412, 0.041), bmw ? 0.038 : 0.147, false)
  // The splitter is a solid curved blade, with a thin livery strip on its edge.
  const blade = (u: number, v: number, y: number): XYZ => {
    const x = (u * 2 - 1) * (vehicles[model].width * 0.5 + 0.009)
    const rise = Math.abs(x) ** 6
    const taper =
      shapes[model].style === 'sedan' ? 0.168 : shapes[model].style === 'wedge' ? 0.302 : 0.234
    const lip = frontZ - 0.023 + taper * rise
    return [x, y + 0.026 * rise, mix(lip, z + 0.602, v)]
  }
  patch(g, m.carbon, 54, 2, (u, v) => blade(u, v, 0.123))
  patch(g, m.black, 54, 1, (u, v) => blade(u, v, 0.078), true)
  for (const [y, h, mat] of [
    [0.078, 0.027, m.carbon],
    [0.105, 0.009, m.accent],
    [0.114, 0.009, m.carbon],
  ] as const) {
    patch(g, mat, 54, 1, (u, v) => blade(u, 0, y + v * h))
  }
  for (const s of [0, 1]) patch(g, m.carbon, 8, 1, (u, v) => blade(s, u, 0.078 + 0.045 * v), s === 0)
  box(g, m.black, [0, 0.128, z + 0.258], [1.684, 0.043, 0.468], 0.014)
  if (model !== 'huracan') {
    const p = face(-0.377, 0.219, 0.048)
    rod(g, m.black, [p[0], p[1], p[2] + 0.087], p, 0.011)
    attach(g, new THREE.TorusGeometry(0.047, 0.009, 8, 26), m.accent, p)
  }
  return sources
}

function gtBody(frame: THREE.Group, m: Paints, id: number, model: GT, mesh: Material, light: Material) {
  const shape = shell(model)
  sculpt(frame, m, id, model, shape)
  occupant(frame, m, model, shape)
  const sources = front(frame, m, model, shape, mesh)
  back(frame, m, model, shape, mesh, light, id)
  const [x, y] = hasFascia(model) ? rears[model].glow : [0.64, model === 'm4' ? 0.685 : 0.642]
  return { shape, sources, glowPoint: [-x, y, shape.z1 + 0.123] as XYZ }
}

export function makeClosedCar(id: number, model: GT | Prototype, tyre: Tyre, livery: Livery) {
  const group = new THREE.Group()
  const frame = new THREE.Group()
  const m = paints(id, tyre, livery, model)
  const mesh = perforations()
  const light = new THREE.MeshBasicMaterial({ color: '#ff2934', vertexColors: true })
  const { shape, sources, glowPoint } = isPrototype(model)
    ? prototypeBody(frame, m, id, model, mesh, light)
    : gtBody(frame, m, id, model, mesh, light)
  combine(frame)
  finishBody(frame, model, shape)
  const glowMap = paintTexture(128, 64, (ctx) => {
    const f = ctx.createRadialGradient(64, 32, 0, 64, 32, 32)
    f.addColorStop(0, '#ff5742')
    f.addColorStop(0.26, '#ff382ca8')
    f.addColorStop(1, '#fe001300')
    ctx.fillStyle = f
    ctx.fillRect(0, 0, 128, 64)
  })
  const halo = new THREE.SpriteMaterial({
    map: glowMap,
    transparent: true,
    opacity: 0.22,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  })
  const glow = new THREE.Sprite(halo)
  glow.position.set(...glowPoint)
  glow.scale.set(1.66, 0.405, 1)
  const right = glow.clone()
  right.position.x *= -1
  frame.add(glow, right)
  const spec = vehicles[model]
  const wheels = [-1, 1].flatMap((sign) => [wheel(sign, true, m, spec), wheel(sign, false, m, spec)])
  const { shadow, fit } = carShadow(spec)
  group.add(frame, ...wheels, shadow)
  return {
    group,
    fitShadow: fit,
    frame,
    wheels,
    discs: m.discs,
    glow,
    light,
    sources,
    livery: m.livery,
    repaint: m.repaint,
  }
}
