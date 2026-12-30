import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { mix } from '../game/circuit.ts'
import { liveryFor } from '../game/livery.ts'
import { compounds, type Tyre } from '../game/setup.ts'
import type { Model, Vehicle } from '../game/vehicles.ts'
import { contactShadow } from './contact-shadow.ts'
import { paintTexture, seeded, type XYZ } from './graphics.ts'
import { bodyPaint, projectWrap, trimColor } from './livery.ts'
import { brakeDiscs, halfTrack, tyreRadius, tyreWidth } from './wheels.ts'

type Standard = THREE.MeshStandardMaterialParameters
export type Material = THREE.Material
type Section = [z: number, center: number, halfWidth: number, bottom: number, top: number]
const tau = 2 * Math.PI
export const standard = (color: string, params: Standard = {}) =>
  new THREE.MeshStandardMaterial({ color, ...params })

export function attach<G extends THREE.BufferGeometry>(
  group: THREE.Group,
  geometry: G,
  material: Material,
  p: XYZ,
) {
  const mesh = new THREE.Mesh(geometry, material)
  mesh.position.set(...p)
  group.add(mesh)
  return mesh
}

export function box(group: THREE.Group, m: Material, center: XYZ, size: XYZ, rounding = 0) {
  const g = rounding > 0 ? new RoundedBoxGeometry(...size, 2, rounding) : new THREE.BoxGeometry(...size)
  return attach(group, g, m, center)
}

// Extrude the longitudinal outline of an aero fence, including a small edge
// bevel that picks up highlights from the chase and showroom cameras.
export function blade(
  g: THREE.Group,
  mat: Material,
  x: number,
  width: number,
  points: [number, number][],
) {
  const shape = new THREE.Shape(points.map(([z, y]) => new THREE.Vector2(-z, y)))
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: width,
    bevelSize: 0.004,
    bevelThickness: 0.003,
    bevelSegments: 1,
  })
  const part = attach(g, geometry, mat, [x - width / 2, 0, 0])
  part.rotation.y = Math.PI / 2
}

type TailTrim = Pick<Paints, 'metal' | 'black' | 'carbon'>

// The lip rolls back into the tapered bore so the inside wall catches
// highlights at oblique viewing angles.
export function tailpipe(g: THREE.Group, m: TailTrim, start: XYZ, end: XYZ, r: number, base = r) {
  const axis = new THREE.Vector3(...end).sub(new THREE.Vector3(...start))
  const length = axis.length()
  const rotation = new THREE.Quaternion().setFromUnitVectors(
    new THREE.Vector3(0, 1, 0),
    axis.normalize(),
  )
  const slices = r < 0.05 ? 12 : 24
  // The first part of a short barrel runs through the curved bodywork.
  // Keep the visible end of the bore clear of any vents and diffuser panels.
  const depth = Math.min(0.33 * length, 0.83 * r)
  const section = (material: Material, profile: [radius: number, inset: number][]) => {
    const points = profile.map(([radius, inset]) => new THREE.Vector2(radius, length - inset))
    attach(g, new THREE.LatheGeometry(points, slices), material, start).quaternion.copy(rotation)
  }
  section(m.metal, [
    [base, length],
    [r, 0.16 * r],
    [r * 0.98, 0.04 * r],
    [r * 0.93, 0],
    [r * 0.86, 0.036 * r],
    [r * 0.84, 0.12 * r],
  ])
  section(m.carbon, [
    [r * 0.84, 0.12 * r],
    [r * 0.69, depth],
  ])
  const bottom = new THREE.CircleGeometry(r * 0.7, slices).rotateX(-Math.PI / 2)
  const p = new THREE.Vector3(...end).addScaledVector(axis, -depth)
  attach(g, bottom, m.black, p.toArray()).quaternion.copy(rotation)
}

// The centre of each emitter is brighter than the perimeter of the lens.
// The race can still switch the whole cluster to its braking colour in one go.
export function lensOptics(geometry: THREE.BufferGeometry, core: (i: number) => boolean) {
  const count = geometry.getAttribute('position').count
  const colors = new THREE.BufferAttribute(new Float32Array(count * 3), 3)
  for (let i = 0; i < count; i++) {
    if (core(i)) colors.setXYZ(i, 1.55, 0.79, 0.7)
    else colors.setXYZ(i, 0.41, 0.045, 0.07)
  }
  geometry.setAttribute('color', colors)
}

// Place the flush lenses on the rear face so they stay separated at an angle.
export function rainLamp(g: THREE.Group, m: TailTrim, lit: Material, [x, y, z]: XYZ, tall = false) {
  const [w, h, depth] = tall ? [0.216, 0.288, 0.136] : [0.186, 0.082, 0.064]
  const [cols, rows] = tall ? [4, 5] : [7, 2]
  const [dx, dy] = tall ? [0.042, 0.045] : [0.021, 0.027]
  const shell = new RoundedBoxGeometry(w, h, depth, 1, 0.012)
  attach(g, shell, m.carbon, [x, y, z - depth / 2])
  box(g, m.black, [x, y, z], [w - 0.021, h - 0.018, 0.005])
  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < cols; j++) {
      const cx = x + (j - (cols - 1) / 2) * dx
      const cy = y + (i - (rows - 1) / 2) * dy
      const lens = attach(g, new THREE.CircleGeometry(1, 8, Math.PI / 8), lit, [cx, cy, z + 0.004])
      lensOptics(lens.geometry, (index) => index === 0)
      lens.scale.set(dx * 0.46, dy * 0.46, 1)
    }
  }
  for (const s of [-1, 1]) {
    const cx = x + s * (w / 2 - 0.016)
    for (const cy of tall ? [y - 0.122, y + 0.122] : [y])
      attach(g, new THREE.CircleGeometry(0.005, 6), m.metal, [cx, cy, z + 0.004])
  }
}

function fairing(sections: Section[]) {
  // Subdivide a longitudinal loft with convex weights to keep the intake
  // edges, cockpit and nose tips in place without overshooting thin fins.
  if (sections.length < 3) return sections
  const strips: Section[] = [sections[0]]
  for (let i = 1; i < sections.length; i++) {
    const a = sections[i - 1],
      b = sections[i]
    for (const t of [0.2, 0.8]) strips.push(a.map((v, j) => v + (b[j] - v) * t) as Section)
  }
  strips.push(sections[sections.length - 1])
  return strips
}
const bodySteps = 40
export function body(group: THREE.Group, m: Material, profile: Section[], round = 0.67) {
  const sections = fairing(profile)
  const pos: number[] = [],
    uv: number[] = [],
    idx: number[] = []
  const steps = bodySteps
  const power = (x: number) => Math.sign(x) * Math.abs(x) ** round
  for (let i = 0; i < sections.length; i++) {
    const [z, x, r, y, h] = sections[i]
    for (let j = 0; j < steps; j++) {
      const a = (tau * j) / steps
      pos.push(x + power(Math.cos(a)) * r, y + ((power(Math.sin(a)) + 1) * (h - y)) / 2, z)
      uv.push(j / steps, i / (sections.length - 1))
      if (i > 0) {
        const a = (i - 1) * steps + j,
          b = (i - 1) * steps + ((j + 1) % steps)
        idx.push(a, b, a + steps, b, b + steps, a + steps)
      }
    }
  }
  const last = (sections.length - 1) * steps
  for (let i = 1; i < steps - 1; i++) idx.push(0, i + 1, i, last, last + i, last + i + 1)
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return attach(group, g, m, [0, 0, 0])
}

// Sample the actual tessellated loft when placing flat artwork on a rounded
// panel. A second, independently smoothed shell would cut through it at bends.
export function bodyPoint(mesh: THREE.Mesh, z: number, angle: number): XYZ {
  const pos = mesh.geometry.getAttribute('position')
  let row = 0
  while (row + 2 * bodySteps < pos.count && pos.getZ(row + bodySteps) < z) row += bodySteps
  const t = (z - pos.getZ(row)) / (pos.getZ(row + bodySteps) - pos.getZ(row))
  const turn = (((angle + tau) % tau) * bodySteps) / tau
  const i = Math.floor(turn)
  const a = row + i,
    b = row + ((i + 1) % bodySteps)
  function channel(c: number) {
    const at = (index: number) =>
      mix(pos.getComponent(index, c), pos.getComponent(index + bodySteps, c), t)
    return mix(at(a), at(b), turn - i)
  }
  return [channel(0), channel(1), z]
}

export function rod(parent: THREE.Group, m: Material, a: XYZ, b: XYZ, width: number, endWidth = width) {
  const start = new THREE.Vector3(...a)
  const end = new THREE.Vector3(...b)
  const d = end.clone().sub(start)
  const center = start.lerp(end, 0.5)
  const part = attach(
    parent,
    new THREE.CylinderGeometry(endWidth, width, d.length(), 20),
    m,
    center.toArray(),
  )
  part.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())
  return part
}

export function combine(group: THREE.Group) {
  const parts = new Map<THREE.Material, THREE.BufferGeometry[]>()
  for (const m of [...group.children]) {
    if (!(m instanceof THREE.Mesh)) continue
    m.updateMatrix()
    const items = parts.get(m.material) ?? []
    const g: THREE.BufferGeometry = m.geometry
    g.applyMatrix4(m.matrix)
    projectWrap(m.material, g)
    items.push(g)
    parts.set(m.material, items)
    group.remove(m)
  }
  for (const [material, geometries] of parts) {
    // Keep shared vertices on the body panels, tyres and instruments. Only
    // mixed batches need indices added to the unindexed (flat-shaded) parts.
    if (geometries.length === 1) {
      group.add(new THREE.Mesh(geometries[0], material))
      continue
    }
    if (geometries.some((g) => g.index)) {
      for (const g of geometries) {
        if (!g.index) g.setIndex(Array.from({ length: g.getAttribute('position').count }, (_, i) => i))
      }
    }
    group.add(new THREE.Mesh(mergeGeometries(geometries), material))
    for (const g of geometries) g.dispose()
  }
}

function rubberGrain(tyre: Tyre) {
  const rand = seeded(426)
  return paintTexture(256, 1024, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 256, 0)
    for (const [x, color] of [
      [0, '#191a1f'],
      [0.135, '#25252a'],
      [0.18, '#414249'],
      [0.23, '#282a30'],
      [0.33, '#303339'],
      [0.53, '#313238'],
      [0.76, '#2a2b30'],
      [0.82, '#404248'],
      [0.87, '#27292d'],
      [1, '#15161c'],
    ] as const)
      g.addColorStop(x, color)
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 256, 1024)
    for (let i = 0; i < 1250; i++) {
      ctx.fillStyle = rand() < 0.6 ? '#05030b0c' : '#edecf208'
      ctx.fillRect(256 * rand(), 1024 * rand(), rand() * 1.3, rand() * 184)
    }
    for (const x of [53, 65, 91, 168, 195, 209]) {
      ctx.fillStyle = '#0003'
      ctx.fillRect(x, 0, 1.5, 1024)
    }
    if (tyre !== 'slick' && tyre !== 'drift') {
      const grooves =
        tyre === 'sport' ? [86, 119, 137, 170] : tyre === 'wet' ? [74, 112, 144, 182] : [95, 161]
      for (const dx of [2, 0]) {
        ctx.strokeStyle = dx ? '#60616a' : '#0b0c11'
        ctx.lineWidth = tyre === 'wet' ? 9 : 5
        ctx.beginPath()
        for (const x of grooves) {
          ctx.moveTo(x + dx, 0)
          ctx.lineTo(x + dx, 1024)
        }
        ctx.stroke()
        for (const sign of [-1, 1]) {
          const across = (x: number) => 128 + sign * x + dx
          for (let y = -64; y <= 1088; y += tyre === 'wet' ? 64 : 32) {
            ctx.beginPath()
            ctx.moveTo(across(tyre === 'sport' ? 41 : 0), y)
            ctx.quadraticCurveTo(across(55), y + 28, across(84), y + (tyre === 'wet' ? 52 : 27))
            ctx.stroke()
            if (tyre === 'winter') {
              ctx.beginPath()
              for (let j = 0; j < 12; j++) ctx.lineTo(across(7 * j), y + 13 + 2.2 * j + (j % 2) * 4)
              ctx.lineWidth = 2
              ctx.stroke()
              ctx.lineWidth = 5
            }
          }
        }
      }
    }
    const px = ctx.getImageData(0, 0, 256, 1024)
    for (let i = 0; i < px.data.length; i += 4) {
      const v = (rand() + rand() - 1) * 11
      px.data[i] += v
      px.data[i + 1] += v
      px.data[i + 2] += v
    }
    ctx.putImageData(px, 0, 0)
  })
}

// Share the immutable tread canvas while keeping texture lifetimes per car.
const grains = new Map<Tyre, THREE.CanvasTexture>()
function tyreRubber(tyre: Tyre) {
  const grain = grains.get(tyre) ?? rubberGrain(tyre)
  grains.set(tyre, grain)
  const map = grain.clone()
  return standard('#fff', {
    map,
    bumpMap: tyre === 'drift' || tyre === 'slick' ? null : map,
    bumpScale: 0.019,
    roughness: 0.68,
    metalness: 0.03,
    envMapIntensity: 0.28,
  })
}

export function makeTyre(r: number, w: number) {
  const rings = [
    [-0.48, 0.58, 0],
    [-0.5, 0.73, 0.06],
    [-0.497, 0.88, 0.13],
    [-0.47, 0.957, 0.16],
    [-0.428, 0.985, 0.19],
    [-0.365, 0.996, 0.219],
    [0, 1, 0.5],
    [0.365, 0.996, 0.781],
    [0.428, 0.985, 0.81],
    [0.47, 0.957, 0.84],
    [0.497, 0.88, 0.87],
    [0.5, 0.73, 0.94],
    [0.48, 0.58, 1],
  ]
  const positions: number[] = [],
    uv: number[] = [],
    indices: number[] = []
  const n = 56
  for (let i = 0; i <= n; i++) {
    const a = (tau * i) / n
    for (const [j, [x, h, u]] of rings.entries()) {
      positions.push(w * x, r * h * Math.cos(a), r * h * Math.sin(a))
      uv.push(u, i / n)
      const k = i * rings.length + j
      if (i > 0 && j > 0)
        indices.push(k - rings.length - 1, k - 1, k, k - rings.length - 1, k, k - rings.length)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(indices)
  g.computeVertexNormals()
  return g
}

type Rim = [count: number, style: 'fork' | 'blade' | 'twin' | 'fan', metal: string]
const rims: Record<Model, Rim> = {
  m4: [10, 'fork', '#43454c'],
  amg: [10, 'fork', '#46484f'],
  huracan: [9, 'fork', '#403f44'],
  gt3r: [10, 'fork', '#56595c'],
  formula: [10, 'blade', '#43454c'],
  f296: [5, 'twin', '#d99e4c'],
  m720: [7, 'fan', '#b2bdc8'],
  r8: [10, 'blade', '#434e61'],
  gtr: [6, 'blade', '#be8851'],
  c8: [5, 'fork', '#242a30'],
  vantage: [12, 'fan', '#cab284'],
  mustang: [6, 'twin', '#8694a1'],
  rcf: [8, 'twin', '#424555'],
  lyra: [14, 'fan', '#d8a353'],
  vela: [5, 'blade', '#36445b'],
  orion: [7, 'twin', '#c6a16d'],
  nova: [9, 'fan', '#798497'],
}

export function wheel(side: number, front: boolean, mat: ReturnType<typeof paints>, spec?: Vehicle) {
  const w = tyreWidth(spec, front),
    r = tyreRadius(spec, front)
  const group = new THREE.Group()
  group.name = front ? 'front-wheel' : 'rear-wheel'
  group.position.set(
    side * halfTrack(spec, front),
    r,
    spec ? (front ? -spec.front : spec.rear) : front ? -1.55 : 1.64,
  )
  attach(group, makeTyre(r, w), mat.rubber, [0, 0, 0])
  rod(group, mat.wheel, [-w * 0.32, 0, 0], [w * 0.32, 0, 0], 0.615 * r)
  const hub = side * w * 0.5
  const discRadius = r * 0.535
  const disc = rod(
    group,
    front ? mat.discs.front : mat.discs.rear,
    [side * w * 0.34, 0, 0],
    [side * w * 0.413, 0, 0],
    discRadius,
  )
  // The circular caps have radial UVs. Keep the narrow cylindrical edge
  // at one intensity so a spinning wheel cannot flicker at grazing angles.
  const { geometry } = disc
  const edge = geometry.groups[0]
  for (let i = edge.start; i < edge.start + edge.count; i++) {
    const vertex = geometry.index?.getX(i)
    if (vertex !== undefined) geometry.getAttribute('uv').setXY(vertex, 0.99, 0.5)
  }
  rod(group, mat.wheel, [0, 0, 0], [hub + side * 0.018, 0, 0], 0.076)
  rod(group, mat.metal, [hub, 0, 0], [hub + side * 0.03, 0, 0], 0.048)
  rod(group, mat.gilt, [hub, 0, 0], [hub + side * 0.035, 0, 0], 0.035)
  const { spokes, spokeStyle } = mat
  const sweep = spokeStyle === 'fan' ? 0.253 * side : spokeStyle === 'blade' ? 0 : 0.093
  const width = spec && spokeStyle === 'blade' ? 0.039 : spokes < 8 ? 0.029 : 0.02
  for (let n = 0; n < spokes; n++) {
    const a = (n * tau) / spokes
    const spoke = box(
      group,
      mat.wheel,
      [hub, Math.cos(a) * 0.131, Math.sin(a) * 0.131],
      [0.023, 0.181, width],
    )
    spoke.rotation.x = a + sweep
    if (spec && (spokeStyle === 'fork' || spokeStyle === 'twin')) {
      const twin = spokeStyle === 'twin'
      const b = a - (twin ? 0.256 : 0.13)
      const fork = box(
        group,
        twin ? mat.wheel : mat.metal,
        [hub + side * 0.012, Math.cos(b) * 0.139, Math.sin(b) * 0.139],
        [0.012, 0.162, twin ? 0.025 : 0.014],
      )
      fork.rotation.x = b - 0.125
    }
    if (spec && spokeStyle !== 'fan') {
      const spokeEdge = box(
        group,
        mat.metal,
        [hub + side * 0.012, Math.cos(a) * 0.145, Math.sin(a) * 0.145],
        [0.011, 0.16, spokeStyle === 'blade' ? 0.016 : 0.01],
      )
      spokeEdge.rotation.x = spoke.rotation.x
    }
    if (spec) {
      for (const phase of [0, tau / (3 * spokes), (2 * tau) / (3 * spokes)]) {
        const hole = box(
          group,
          mat.black,
          [side * w * 0.42, Math.cos(a + phase) * 0.158, Math.sin(a + phase) * 0.158],
          [0.007, 0.011, 0.011],
        )
        hole.rotation.x = a + phase
      }
    }
  }
  for (const s of [-1, 1]) {
    const ring = (radius: number, thickness: number, position: number, m: Material) => {
      const part = attach(group, new THREE.TorusGeometry(r * radius, thickness, 6, 56), m, [
        w * s * position,
        0,
        0,
      ])
      part.rotation.y = Math.PI / 2
    }
    ring(0.61, spec ? 0.022 : 0.013, 0.497, mat.wheel)
    ring(0.68, 0.005, 0.5, spec ? mat.metal : mat.gilt)
    ring(0.898, 0.004, 0.493, spec ? mat.black : mat.gilt)
  }
  const label = attach(group, new THREE.RingGeometry(r * 0.683, r * 0.952, 64), mat.tyreLetter, [
    side * w * 0.504,
    0,
    0,
  ])
  label.rotation.y = (side * Math.PI) / 2
  combine(group)
  return group
}

export function paints(id: number, tyre: Tyre, livery = liveryFor(id), model: Model = 'formula') {
  const finish = bodyPaint(livery, model === 'formula')
  const rotor = standard('#929299', { roughness: 0.57, metalness: 0.68 })
  const [spokes, spokeStyle, rim] = rims[model]
  const lacquer = () =>
    new THREE.MeshPhysicalMaterial({
      roughness: 0.265,
      metalness: 0.51,
      envMapIntensity: 0.7,
      clearcoat: 0.93,
      clearcoatRoughness: 0.096,
    })
  const tyreLetter = paintTexture(512, 512, (ctx) => {
    ctx.translate(256, 256)
    ctx.fillStyle = compounds[tyre].color
    ctx.strokeStyle = compounds[tyre].color
    ctx.lineWidth = 4
    ctx.beginPath()
    ctx.arc(0, 0, 231, 0, 2 * Math.PI)
    ctx.stroke()
    ctx.textAlign = 'center'
    ctx.font = 'italic 900 35px Barlow, sans-serif'
    for (let i = 0; i < 2; i++) {
      ctx.save()
      ctx.rotate(Math.PI / 2)
      ctx.fillText(compounds[tyre].code, 0, -188)
      ctx.restore()
      for (const [index, char] of [...'VECTOR'].entries()) {
        ctx.save()
        ctx.rotate((index - 2.5) * 0.135)
        ctx.fillText(char, 0, -188)
        ctx.restore()
      }
      ctx.rotate(Math.PI)
    }
  })
  return {
    ...finish,
    accent: finish.tint(lacquer(), (p) => trimColor(p, finish.pattern)),
    shade: finish.tint(lacquer(), (p) => p.shade),
    white: standard('#ffffff', { roughness: 0.24, metalness: 0.14 }),
    carbon: standard('#161820', { roughness: 0.33, metalness: 0.49, envMapIntensity: 0.53 }),
    black: standard('#05070a', { roughness: 0.76, envMapIntensity: 0.065 }),
    metal: standard('#949ba4', { roughness: 0.25, metalness: 0.83 }),
    spokes,
    spokeStyle,
    wheel: standard(rim, { roughness: 0.3, metalness: 0.81 }),
    rotor,
    discs: brakeDiscs(rotor),
    rubber: tyreRubber(tyre),
    gilt: finish.tint(standard('#ffd229', { roughness: 0.42, metalness: 0.23 }), (p) =>
      p.custom ? p.accent : '#ffd229',
    ),
    glass: standard('#203447', { roughness: 0.14, metalness: 0.88, envMapIntensity: 1.64 }),
    tyreLetter: new THREE.MeshBasicMaterial({ map: tyreLetter, transparent: true, depthWrite: false }),
  }
}
export type Paints = ReturnType<typeof paints>

export function carShadow(spec?: Vehicle) {
  // A narrow contact patch under the tyre and a much softer falloff around
  // the floor and diffuser. Concentric layers keep the same penumbra on
  // mobile canvases without a blur filter, at a quarter of the old texels.
  const map = paintTexture(256, 384, (ctx) => {
    ctx.scale(256 / 5, 384 / 7.5)
    ctx.translate(2.5, 3.75)
    ctx.fillStyle = '#040812'
    function patch(x: number, z: number, w: number, h: number, spread: number, opacity: number) {
      let alpha = 0
      for (let i = 1; i <= 12; i++) {
        const t = i / 12
        const border = (1 - t) * spread
        const target = opacity * t * t * (3 - 2 * t)
        ctx.globalAlpha = (target - alpha) / (1 - alpha)
        ctx.beginPath()
        ctx.roundRect(
          x - w / 2 - border,
          z - h / 2 - border,
          w + border * 2,
          h + border * 2,
          border + 0.12,
        )
        ctx.fill()
        alpha = target
      }
    }
    if (spec) {
      patch(0, 0, spec.width - 0.19, spec.length - 0.31, 0.69, 0.55)
      patch(0, 0, spec.width - 0.23, spec.length - 0.19, 0.27, 0.88)
      patch(0, spec.length * 0.5 - 0.17, 1.61, 0.31, 0.22, 0.69)
    } else {
      patch(0, 0.34, 1.28, 3.83, 0.58, 0.82)
      patch(0, -2.12, 1.77, 0.45, 0.28, 0.75)
      patch(0, 0.58, 0.93, 3.69, 0.23, 0.93)
    }
    for (const side of [-1, 1]) {
      for (const z of spec ? [-spec.front, spec.rear] : [-1.55, 1.64]) {
        const x = side * (spec ? spec.width * 0.5 - 0.183 : z < 0 ? 0.863 : 0.833)
        const width = spec ? 0.33 : z < 0 ? 0.353 : 0.46
        patch(x, z, width, 0.5, 0.35, 0.76)
        patch(x, z, width, 0.23, 0.11, 0.977)
      }
    }
  })
  const { geometry, fit } = contactShadow()
  const shadow = new THREE.Mesh(
    geometry,
    new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false }),
  )
  shadow.rotation.x = -Math.PI / 2
  shadow.position.y = 0.042
  shadow.renderOrder = 1
  return { shadow, fit }
}
