import * as THREE from 'three'
import { clamp, mix } from '../game/circuit.ts'
import { type Livery, numberText } from '../game/livery.ts'
import type { Tyre } from '../game/setup.ts'
import { isPrototype, type Prototype, vehicles } from '../game/vehicles.ts'
import { occupant } from './driver.ts'
import { finishBody } from './finish.ts'
import { paintTexture, tile, type XYZ } from './graphics.ts'
import { type GT, lightStrip, patch, type Shell, sculpt, shapes, shell } from './gt-body.ts'
import { ductWall, projectedSurface, ventedPanel } from './gt-ducts.ts'
import { hasFascia, headlamp, rears, roundHeadlamp, taillight } from './gt-fascia.ts'
import { m4Front, m4Rear, m4Valance } from './gt-m4.ts'
import { gtWing } from './gt-wing.ts'
import { darkLettering } from './livery.ts'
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
import { marque } from './trim.ts'

type XY = [number, number]
type Curve = XY[]

function perforations() {
  const map = tile(
    paintTexture(128, 128, (ctx) => {
      ctx.fillStyle = '#687180'
      ctx.fillRect(0, 0, 128, 128)
      for (let i = -1; i < 10; i++)
        for (let j = -1; j <= 5; j++) {
          ctx.beginPath()
          for (let n = 0; n < 6; n++) {
            const angle = (n * Math.PI) / 3
            ctx.lineTo(i * 16 + 9.5 * Math.cos(angle), 32 * j + 16 * (i % 2) + 8.4 * Math.sin(angle))
          }
          ctx.closePath()
          ctx.fillStyle = '#020306'
          ctx.fill()
        }
    }),
  )
  map.repeat.set(1.95, 1.95)
  return standard('#a2a8b2', {
    map,
    roughness: 0.57,
    metalness: 0.29,
    envMapIntensity: 0.058,
    emissive: 0x383d41,
    emissiveMap: map,
    side: THREE.DoubleSide,
  })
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
  const openings: Curve[] = []
  function inlet(mat: Material, pts: Curve, mirror: number, depth = 0.078, rim: Material = m.carbon) {
    // A grille ending on the centreline is one opening, with no central wall.
    const shared = pts[0][0] === 0 && pts[pts.length - 1][0] === 0
    if (shared && mirror < 0) return
    const contour: Curve = pts.map(([x, y]) => [x * mirror, y])
    if (shared) for (let i = pts.length - 2; i > 0; i--) contour.push([-pts[i][0], pts[i][1]])
    openings.push(contour)
    ductWall(g, rim, face, contour, depth, rear)
    poly(mat, contour, -depth + 0.002)
  }
  function close() {
    const skin = ventedPanel(
      (u, v) => {
        const x = base.panelWidth(z, v) * (2 * u - 1)
        return [x, mix(0.142, base.deck(u === 0 || u === 1 ? width : x, z), v)]
      },
      face,
      rear,
      openings,
    )
    attach(g, skin, m.paint, [0, 0, 0])
  }
  function cluster(mat: Material, pts: Curve, mirror: number, depth = 0.016) {
    poly(mat, pts, depth, mirror)
    const path = pts.map(([x, y]) => new THREE.Vector2(x * mirror, y))
    if (THREE.ShapeUtils.isClockWise(path)) path.reverse()
    for (const [i, a] of path.entries()) {
      const b = path[(i + 1) % path.length]
      if (a.x === 0 && b.x === 0) continue
      patch(
        g,
        mat,
        Math.ceil(a.distanceTo(b) / 0.047),
        1,
        (u, v) => face(mix(a.x, b.x, u), mix(a.y, b.y, u), mix(-0.008, depth, v)),
        rear,
      )
    }
  }
  function plane(mat: Material, x: number, y: number, w: number, h: number, layer = 0.018) {
    patch(g, mat, 10, 3, (u, v) => face(x + dir * (u - 0.5) * w, y + (v - 0.5) * h, layer), true)
  }
  function poly(mat: Material, pts: Curve, layer = 0.011, mirror = 1) {
    const surface = projectedSurface(face, rear, layer)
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
      surface.triangle(surface.vertex(a.x, a.y), surface.vertex(b.x, b.y), surface.vertex(c.x, c.y))
    }
    // Match the wide tail panels to the curvature without over-sampling small trim.
    const span = new THREE.Box2().setFromPoints(path).getSize(new THREE.Vector2())
    const size = span.length()
    const depth = rear
      ? clamp(Math.ceil(Math.log2(Math.max(span.x, span.y) / 0.12)), 0, 3)
      : size < 0.074
        ? 0
        : size < 0.176
          ? 1
          : 2
    for (const [a, b, c] of triangles) triangle(path[a], path[b], path[c], depth)
    attach(g, surface.geometry(), mat, [0, 0, 0])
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
    legend: string,
    x: number,
    y: number,
    w: number,
    h: number,
    layer = 0.027,
    dark: boolean | 'auto' = false,
  ) {
    const width = 768
    const draw = (ctx: CanvasRenderingContext2D, { palette }: Livery) => {
      ctx.fillStyle = (dark === 'auto' ? darkLettering(palette) : dark) ? '#141821' : '#f6f8ff'
      ctx.textAlign = 'center'
      ctx.font = 'italic 900 112px Barlow, sans-serif'
      ctx.letterSpacing = '7px'
      ctx.translate(width / 2, 0)
      ctx.scale((width * 0.944) / ctx.measureText(legend).width, 1)
      ctx.fillText(legend, 0, 104)
    }
    const map =
      dark === 'auto'
        ? m.texture(width, 128, draw, 'colors')
        : paintTexture(width, 128, (ctx) => draw(ctx, m.livery))
    const mat = new THREE.MeshBasicMaterial({ map, alphaTest: 0.43 })
    plane(mat, x, y, w, h, layer)
  }
  return { z, width, poly, line, rail, face, plane, label, inlet, cluster, close }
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

// Pack the three rear placards into a single draw. The two smaller panels
// use independent positions so they can clear the different exhaust layouts.
function placards(g: THREE.Group, m: Paints, panel: Bumper, model: GT, id: number) {
  const bmw = model === 'm4'
  const map = m.texture(
    1024,
    160,
    (ctx, { raceNumber }) => {
      ctx.fillStyle = '#0e1218'
      ctx.fillRect(0, 0, 1024, 160)
      ctx.textAlign = 'center'
      if (bmw) {
        ctx.save()
        ctx.transform(1, 0, -0.41, 1, 0, 0)
        for (const [i, c] of ['#52c6f3', '#20419d', '#eb102f'].entries()) {
          ctx.fillStyle = c
          ctx.fillRect(91 + 33 * i, 40, 31, 80)
        }
        ctx.restore()
      }
      ctx.fillStyle = '#f3f5fa'
      ctx.font = 'italic 900 106px Barlow, sans-serif'
      ctx.fillText(bmw ? 'M Motorsport' : marque[model], bmw ? 377 : 318, 116, bmw ? 442 : 542)
      for (const x of [26, 612]) {
        ctx.beginPath()
        ctx.arc(x, 80, 7, 0, 2 * Math.PI)
        ctx.fillStyle = '#969da0'
        ctx.fill()
      }
      ctx.fillStyle = '#f8f9fb'
      ctx.fillRect(647, 6, 178, 148)
      ctx.fillStyle = '#10131b'
      ctx.font = 'italic 900 157px Barlow, sans-serif'
      ctx.fillText(numberText(raceNumber), 733, 133, 157)
      ctx.fillStyle = '#f2f4fa'
      ctx.fillRect(838, 12, 180, 136)
      ctx.fillStyle = '#14191f'
      ctx.fillRect(845, 19, 166, 122)
      ctx.fillStyle = '#f2f4fa'
      ctx.font = 'italic 900 80px Barlow, sans-serif'
      ctx.fillText('PRO', 927, 108, 149)
    },
    'digits',
  )
  const material = standard('#e8e8ef', {
    map,
    roughness: 0.42,
    envMapIntensity: 0.25,
    emissive: 0x8b8b8b,
    emissiveMap: map,
  })
  const board = (
    x: number,
    y: number,
    w: number,
    h: number,
    start: number,
    end: number,
    layer: number,
  ) => {
    const mesh = patch(
      g,
      material,
      12,
      4,
      (u, v) => panel.face(x + w * (u - 0.5), y + (v - 0.5) * h, layer),
      true,
    )
    const uv = mesh.geometry.getAttribute('uv')
    for (let i = 0; i < uv.count; i++) uv.setX(i, mix(start + 2, end - 2, uv.getX(i)) / 1024)
  }
  const h = hasFascia(model) ? rears[model].plate : model === 'gt3r' ? 0.441 : 0.432
  const small = model === 'f296'
  const w = small ? 0.428 : 0.498
  board(0, h, w, small ? 0.089 : 0.117, 0, 640, bmw ? 0.078 : 0.043)
  const x = (id % 2 === 0 ? -1 : 1) * (model === 'm720' ? 0.642 : 0.484)
  board(x, 0.436, 0.159, 0.126, 640, 832, bmw ? 0.077 : 0.041)
  if (m.pattern === 0) board(-x, 0.444, 0.15, 0.088, 832, 1024, bmw ? 0.077 : 0.041)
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
  const edge = base.width(z)
  gtWing(g, m, model, base)
  for (const sign of [-1, 1]) {
    if (bmw) {
      m4Rear(g, m, panel, base, mesh, sign, smoked, lit)
    } else if (amg) {
      panel.inlet(
        mesh,
        [
          [0.136, 0.452],
          [0.507, 0.499],
          [0.827, 0.507],
          [0.801, 0.305],
          [0.633, 0.241],
          [0.194, 0.275],
        ],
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
      panel.cluster(m.black, housing, sign, 0.013)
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
          [0.903, 0.515],
          [0.732, 0.566],
          [0, 0.566],
        ],
        0.017,
        sign,
      )
      panel.inlet(
        mesh,
        [
          [0, 0.566],
          [0.736, 0.56],
          [0.881, 0.503],
          [0.72, 0.367],
          [0, 0.367],
        ],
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
      panel.inlet(
        mesh,
        [
          [0.369, 0.405],
          [0.722, 0.439],
          [0.725, 0.245],
          [0.584, 0.218],
          [0.429, 0.253],
        ],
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
    if (!amg && !bmw) {
      const pipe = (x: number, y: number, r: number) => {
        // Carry the tailpipe through the recessed screen and roll the
        // metal lip inwards. The dark bore ends well behind the rim.
        const recessed = lambo || model === 'f296'
        const [cx, , cz] = face(sign * x, y, recessed ? 0.011 : porsche ? 0.064 : 0.052)
        const wall = (a: number, t: number, radius: number): XYZ => [
          cx + radius * Math.cos(a),
          y + radius * Math.sin(a),
          cz + t,
        ]
        // Keep a dark heat shield where the tip passes through the mesh.
        // The high central outlets sit almost flush with the rear bodywork.
        for (const [material, z0, z1, r0, r1] of [
          [m.carbon, -0.164, -0.029, 1.21, 1.1],
          [m.black, -0.029, -0.021, 1.1, 1.01],
          [m.metal, -0.021, 0, 1.01, 1],
        ] as const)
          patch(
            g,
            material,
            32,
            1,
            (u, v) => wall(2 * Math.PI * u, mix(z0, z1, v), r * mix(r0, r1, v)),
            true,
          )
        patch(
          g,
          m.rotor,
          32,
          3,
          (u, v) => wall(2 * Math.PI * u, 0.004 * Math.sin(Math.PI * v), r * (1 - 0.106 * v)),
          true,
        )
        patch(
          g,
          m.black,
          32,
          2,
          (u, v) => wall(2 * Math.PI * u, -0.044 * v, r * (0.894 - 0.019 * v)),
          true,
        )
        attach(g, new THREE.CircleGeometry(r * 0.889, 32), m.black, [cx, y, cz - 0.044])
      }
      if (lambo) pipe(0.214, 0.467, 0.077)
      if (porsche) pipe(0.11, 0.269, 0.093)
      if (hasFascia(model))
        for (const [x, y, r] of rears[model].pipes) if (x !== 0 || sign === 1) pipe(x, y, r)
    }
  }
  panel.close()
  if (bmw || amg) {
    badge(g, m, model, face(0, bmw ? 0.772 : 0.672, 0.017), bmw ? 0.048 : 0.072, true)
    if (bmw) label('M4 GT3', 0.407, 0.794, 0.187, 0.039, 0.022, 'auto')
    else label('AMG', 0.293, 0.587, 0.144, 0.058, 0.028, 'auto')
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
  if (!lambo) placards(g, m, panel, model, id)
  if (bmw) m4Valance(g, m, panel)
  else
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
    for (const t of bmw ? [0.245, 0.469, 0.978] : [0.142, 0.409, 0.706, 0.978]) {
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
  const towX = bmw ? 0.5 : -0.32
  const eye = face(towX, 0.29, bmw ? 0.094 : 0.077)
  rod(g, m.carbon, face(towX, 0.334), [eye[0], 0.334, eye[2]], 0.021, 0.012)
  const loop = attach(g, new THREE.TorusGeometry(0.044, 0.009, 6, 24), m.gilt, eye)
  loop.rotation.y = 0.19
}

function front(g: THREE.Group, m: Paints, model: GT, base: Shell, mesh: Material) {
  const panel = bumper(g, m, base, -1)
  const { poly, line, z, face } = panel
  const sources: XYZ[] = []
  const light = new THREE.MeshBasicMaterial({
    color: model === 'm4' ? '#ffdf3a' : model === 'lyra' ? '#ffef9e' : '#f3faff',
  })
  const lensGlass = new THREE.MeshPhysicalMaterial({
    color: '#45556c',
    metalness: 0.45,
    clearcoat: 1,
    clearcoatRoughness: 0.061,
    roughness: 0.113,
    transparent: true,
    depthWrite: false,
    opacity: 0.205,
  })
  const housing = standard('#101620', { roughness: 0.24, metalness: 0.52 })
  const rim = standard('#eeeeee', { metalness: 0.34, roughness: 0.34 })
  const amg = model === 'amg',
    bmw = model === 'm4',
    lambo = model === 'huracan'
  const frontZ = -vehicles[model].length * 0.5
  for (const sign of [-1, 1]) {
    if (amg) {
      // Wrap the lamp around the front fender and taper up towards the hood.
      const edge = 0.738
      const shoulder = (u: number, v: number, h: number): XYZ => {
        const x = sign * (edge + u * (base.width(z) - edge - 0.016) + v * 0.016)
        const len = 0.261 * u
        const a = face(x, 0.486 + 0.064 * u, 0.009 + h)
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
      sources.push(m4Front(g, m, panel, mesh, sign, light, housing, lensGlass))
    } else if (amg) {
      panel.inlet(
        mesh,
        [
          [0, 0.566],
          [0.467, 0.563],
          [0.59, 0.489],
          [0.481, 0.238],
          [0, 0.219],
        ],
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
      panel.inlet(
        mesh,
        [
          [0.541, 0.202],
          [0.626, 0.396],
          [0.791, 0.395],
          [0.803, 0.196],
        ],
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
      panel.inlet(
        mesh,
        [
          [0, 0.361],
          [0.185, 0.342],
          [0.311, 0.178],
          [0, 0.157],
        ],
        sign,
      )
      panel.inlet(
        mesh,
        [
          [0.233, 0.372],
          [0.738, 0.364],
          [0.748, 0.229],
          [0.654, 0.182],
          [0.37, 0.178],
        ],
        sign,
        0.104,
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
      panel.inlet(
        mesh,
        [
          [0, 0.379],
          [0.384, 0.376],
          [0.612, 0.359],
          [0.659, 0.318],
          [0.746, 0.165],
          [0, 0.158],
        ],
        sign,
        0.106,
      )
      for (const x of [0.335, 0.524]) {
        patch(
          g,
          m.carbon,
          5,
          8,
          (u, v) =>
            face(
              sign * (x + (0.089 - 0.044 * u) * (1 - v) + 0.012 * u),
              mix(0.164, 0.369, v),
              -0.091 + 0.09 * u,
            ),
          sign < 0,
        )
        line(
          m.carbon,
          [
            [x + 0.057, 0.163],
            [x, 0.371],
          ],
          0.014,
          0,
          sign,
        )
      }
      sources.push(roundHeadlamp(g, m, base, sign, light, housing, lensGlass))
    }
    const fins = bmw || model === 'vantage' || model === 'f296' ? 1 : 2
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
  panel.close()
  badge(g, m, model, face(0, bmw ? 0.694 : 0.412, 0.041), bmw ? 0.038 : 0.147, false)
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
  patch(g, m.black, 44, 2, (u, v) => {
    const x = (2 * u - 1) * base.panelWidth(z, 0)
    return face(x, mix(0.114, 0.144, v), -0.004)
  })
  if (model !== 'huracan') {
    const p = face(bmw ? -0.464 : -0.377, bmw ? 0.411 : 0.219, 0.027)
    rod(g, m.black, [p[0], p[1] + 0.037, p[2] + 0.154], [p[0], p[1] + 0.037, p[2]], 0.011)
    attach(g, new THREE.TorusGeometry(0.038, 0.008, 6, 26), m.accent, p)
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
