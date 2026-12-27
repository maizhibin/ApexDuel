import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { type StreetKind, streetBodies } from '../game/city-traffic.ts'
import type { XYZ } from './graphics.ts'

// A street vehicle has two opaque batches: tinted bodywork, and fixed trim.
// All dimensions here and in the collision hull are in metres.
const black = 0x141d26,
  trim = 0x303946,
  chrome = 0xbecbd0
const glass = 0x263e4f,
  sky = 0x57778c
const white = 0xffffff

function panels() {
  const parts: THREE.BufferGeometry[] = []
  function part(g: THREE.BufferGeometry, color: number, highlight = color) {
    if (!g.index) g.setIndex(Array.from({ length: g.getAttribute('position').count }, (_, i) => i))
    if (!g.getAttribute('normal')) g.computeVertexNormals()
    g.deleteAttribute('uv')
    const top = new THREE.Color(highlight),
      base = new THREE.Color(color)
    const values = []
    for (let i = 0; i < g.getAttribute('position').count; i++) {
      const c = i > 1 ? top : base
      values.push(c.r, c.g, c.b)
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(values, 3))
    parts.push(g)
    return g
  }
  function box(center: XYZ, size: XYZ, color: number, radius = 0) {
    const g = radius ? new RoundedBoxGeometry(...size, 1, radius) : new THREE.BoxGeometry(...size)
    return part(g.translate(...center), color)
  }
  function quad(a: XYZ, b: XYZ, c: XYZ, d: XYZ, color: number, highlight = color) {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c, ...d], 3))
    g.setIndex([0, 1, 2, 0, 2, 3])
    part(g, color, highlight)
  }
  function bar(a: XYZ, b: XYZ, size: number, color: number) {
    const start = new THREE.Vector3(...a),
      end = new THREE.Vector3(...b)
    const g = new THREE.BoxGeometry(size, size, start.distanceTo(end))
    g.lookAt(end.clone().sub(start))
    g.translate(...start.lerp(end, 0.5).toArray())
    part(g, color)
  }
  function shell(rings: XYZ[][]) {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(rings.flat(2), 3))
    const n = rings[0].length,
      end = n * (rings.length - 1)
    const indices = []
    for (let i = 0; i < end; i++) {
      const j = (i + 1) % n === 0 ? i + 1 - n : i + 1
      indices.push(i, i + n, j, j, i + n, j + n)
    }
    for (let i = 1; i < n - 1; i++) indices.push(0, i, i + 1, end, end + i + 1, end + i)
    g.setIndex(indices)
    part(g, white)
  }
  function build() {
    const merged = mergeGeometries(parts)
    for (const g of parts) g.dispose()
    return merged
  }
  return { box, quad, bar, shell, build }
}

type Panels = ReturnType<typeof panels>
type Lamp = { position: XYZ; size: XYZ; rear: boolean }
type Label = {
  position: XYZ
  face: 'front' | 'back' | 'left' | 'right'
  width: number
  height: number
  row: number
}
const plate = -1
const front = (x: number, y: number, z: number, width: number, height: number): Lamp => ({
  position: [x, y, z],
  size: [width, height, 0.028],
  rear: z > 0,
})

function nose(body: Panels, fixed: Panels, kind: StreetKind, lamps: Lamp[], labels: Label[]) {
  const suv = kind === 'suv'
  const { width, length, radius, axles } = streetBodies[kind]
  const l = length / 2,
    w = width / 2,
    h = suv ? 1.055 : 0.922
  // Carry the sill up and over each wheel. This leaves a real cutout when
  // viewed from a low bumper camera, including behind the outside sidewall.
  const stations: [number, number, number, number][] = [
    [-l, w * 0.84, 0.215, h - 0.14],
    [-l + 0.048, w * 0.935, 0.18, h - 0.09],
    [-l + 0.22, w * 0.993, 0.16, h - 0.056],
  ]
  for (const z of axles) {
    const r = radius + 0.045
    stations.push([z - r - 0.042, w, 0.16, h])
    for (let i = 0; i <= 10; i++) {
      const a = (Math.PI * i) / 10
      stations.push([z - r * Math.cos(a), w, radius + 0.012 + r * Math.sin(a), h])
    }
    stations.push([z + r + 0.042, w, 0.16, h])
  }
  stations.push(
    [l - 0.21, w * 0.997, 0.16, h + 0.027],
    [l - 0.044, w * 0.949, 0.175, h + 0.004],
    [l, w * 0.868, 0.21, h - 0.036],
  )
  body.shell(
    stations.map(([z, x, b, t]) => {
      const side: XYZ[] = [
        [x * 0.695, t - 0.008, z],
        [x * 0.94, t - 0.039, z],
        [x * 0.993, t - 0.103, z],
        [x, t - 0.164, z],
        [x * 0.995, b + 0.038, z],
        [x * 0.945, b, z],
        [x * 0.65, b, z],
        [x * 0.62, 0.16, z],
      ]
      return [[0, t, z], ...side, ...side.reverse().map(([x, y, z]): XYZ => [-x, y, z])]
    }),
  )
  fixed.box([0, 0.225, 0], [width * 0.76, 0.17, length - 0.11], black)
  fixed.box([0, 0.315, -l - 0.009], [width * 0.69, 0.157, 0.04], black, 0.018)
  fixed.box([0, 0.225, l - 0.012], [width * 0.81, 0.112, 0.053], trim, 0.02)
  fixed.box([0, h - 0.277, -l - 0.026], [width * 0.442, suv ? 0.287 : 0.124, 0.046], black, 0.018)
  fixed.box([0, h - 0.237, -l - 0.051], [width * 0.437, 0.018, 0.009], chrome)
  if (suv)
    for (let i = -5; i <= 5; i++)
      fixed.box([i * 0.073, h - 0.278, -l - 0.05], [0.019, 0.233, 0.012], chrome)
  fixed.box([0, h - 0.25, -l - 0.06], [0.078, 0.057, 0.022], chrome)
  fixed.box([0, h - 0.21, l + 0.018], [width * 0.81, 0.068, 0.044], black)
  fixed.box([0, h - 0.192, l + 0.047], [0.128, 0.036, 0.015], chrome)
  for (const s of [-1, 1]) {
    const x = s * (w - 0.298)
    fixed.box([x, h - 0.271, -l - 0.016], [0.351, 0.151, 0.057], trim, 0.028)
    fixed.box([x, h - 0.202, l + 0.022], [0.412, 0.161, 0.067], 0x651526, 0.032)
    lamps.push(
      front(x, h - 0.257, -l - 0.057, 0.315, 0.066),
      front(x, h - 0.177, l + 0.063, 0.362, 0.069),
    )
    lamps.push(
      front(x + s * 0.135, h - 0.304, -l - 0.057, 0.045, 0.099),
      front(x + s * 0.14, h - 0.229, l + 0.063, 0.067, 0.099),
    )
    fixed.box([s * (w - 0.088), h - 0.217, l - 0.099], [0.134, 0.115, 0.236], 0x8d162d, 0.035)
    fixed.box([s * (w - 0.073), h - 0.262, -l + 0.091], [0.089, 0.091, 0.189], chrome, 0.025)
    fixed.box([s * 0.622, 0.339, -l - 0.035], [0.102, 0.037, 0.033], chrome)
    fixed.box([s * 0.598, 0.327, l + 0.018], [0.157, 0.033, 0.036], 0x99202d)
  }
  for (const s of [-1, 1])
    labels.push({
      position: [0, s < 0 ? 0.432 : h - 0.403, s * (l + 0.066)],
      face: s < 0 ? 'front' : 'back',
      width: 0.465,
      height: 0.153,
      row: plate,
    })
}

function cabin(body: Panels, fixed: Panels, kind: StreetKind, labels: Label[]) {
  const suv = kind === 'suv',
    taxi = kind === 'taxi'
  const w = streetBodies[kind].width / 2,
    h = suv ? 1.055 : 0.922
  const e = w - 0.069,
    top = w - 0.214
  const roof = suv ? 1.703 : 1.445,
    a = suv ? -0.636 : -0.484,
    b = suv ? 1.742 : 0.972
  const end = suv ? 2.206 : 1.894
  body.shell(
    [
      [a - 0.024, 0.94, 0.041],
      [a + 0.174, 1, 0],
      [b - 0.198, 1, 0],
      [b + 0.028, 0.961, 0.042],
    ].map(([z, f, dy]) => {
      const y = roof - dy
      const x = top * f
      return [
        [0, y, z],
        [x * 0.89, y - 0.018, z],
        [x, y - 0.055, z],
        [x, y - 0.095, z],
        [-x, y - 0.095, z],
        [-x, y - 0.055, z],
        [-x * 0.89, y - 0.018, z],
      ]
    }),
  )
  // Two shallow facets in each screen catch a different strip of the skyline.
  for (const s of [-1, 1]) {
    for (const [z, t] of [
      [-1.33, a],
      [end, b],
    ]) {
      fixed.quad(
        [0, h - 0.01, z],
        [s * e, h - 0.039, z * 0.981],
        [s * top, roof - 0.102, t],
        [0, roof - 0.082, t],
        glass,
        sky,
      )
    }
    const af: XYZ = [s * e, h - 0.039, -1.305],
      ab: XYZ = [s * e, h - 0.039, end * 0.981]
    const tf: XYZ = [s * top, roof - 0.102, a],
      tb: XYZ = [s * top, roof - 0.102, b]
    fixed.quad(af, ab, tb, tf, black, sky)
    fixed.bar(af, ab, 0.043, chrome)
    fixed.bar(tf, tb, 0.043, black)
    // Taper the pillars into the roof rails and the beltline.
    for (const [bottom, high, d] of [
      [af, tf, 1],
      [ab, tb, -1],
    ] as const) {
      const [x, y, z] = bottom,
        [u, t, r] = high
      const foot = d > 0 ? 0.056 : suv ? 0.175 : 0.245
      const cap = d > 0 ? 0.047 : 0.09
      const p: XYZ = [x + s * 0.018, y, z],
        q: XYZ = [u + s * 0.017, t + 0.027, r]
      body.quad(p, [x + s * 0.018, y, z + d * foot], [u + s * 0.017, t + 0.027, r + d * cap], q, white)
      body.quad(
        p,
        [x - s * 0.058, y + 0.005, z - d * 0.011],
        [u - s * 0.036, t + 0.027, r - d * 0.012],
        q,
        white,
      )
    }
    const divider = suv ? 0.104 : 0.146
    fixed.bar([s * e, h - 0.029, divider], [s * top, roof - 0.085, divider + 0.022], 0.083, black)
    fixed.bar([s * e, h - 0.029, 1.088], [s * top, roof - 0.087, suv ? 1.059 : 0.905], 0.037, trim)
    if (suv) {
      body.bar([s * e, h - 0.025, 1.63], [s * top, roof - 0.075, 1.406], 0.082, white)
      fixed.bar([s * 0.61, roof, a + 0.183], [s * 0.61, roof, b - 0.236], 0.048, chrome)
      for (const z of [a + 0.239, b - 0.331])
        fixed.box([s * 0.61, roof - 0.023, z], [0.066, 0.104, 0.086], trim)
    }
    fixed.bar([s * 0.824, h, -0.974], [s * (w + 0.059), h + 0.073, -0.93], 0.052, black)
    body.box([s * (w + 0.082), h + 0.078, -0.929], [0.194, 0.123, 0.153], white, 0.053)
    fixed.box([s * (w + 0.082), h + 0.078, -0.848], [0.16, 0.078, 0.016], sky)
    for (const z of [-0.057, 0.967]) fixed.box([s * w, h - 0.152, z], [0.032, 0.035, 0.151], chrome)
    fixed.box([s * (w - 0.012), 0.224, -0.017], [0.044, suv ? 0.145 : 0.046, 1.9], trim)
    fixed.box([s * w, 0.522, divider], [0.009, h - 0.386, 0.009], trim)
    if (taxi) {
      fixed.box([s * w, 0.555, 0], [0.014, 0.288, 1.992], 0xe8efec)
      fixed.box([s * w, 0.367, 0], [0.014, 0.038, 1.979], 0xf3c03b)
      labels.push({
        position: [s * (w + 0.012), 0.561, -0.414],
        face: s > 0 ? 'right' : 'left',
        width: 0.783,
        height: 0.194,
        row: 1,
      })
    }
  }
  if (suv) {
    body.box([0, roof - 0.061, b + 0.031], [1.514, 0.078, 0.226], white, 0.032)
    fixed.box([0, roof - 0.088, b + 0.144], [0.465, 0.037, 0.022], 0xb22633)
    fixed.bar([0.028, h + 0.059, end - 0.026], [0.446, h + 0.101, end - 0.066], 0.025, black)
  }
  if (taxi) {
    fixed.box([0, roof + 0.036, 0.135], [0.688, 0.079, 0.235], trim, 0.033)
    fixed.box([0, roof + 0.123, 0.135], [0.636, 0.153, 0.187], 0xffcf42, 0.038)
    for (const s of [-1, 1])
      labels.push({
        position: [0, roof + 0.123, 0.135 + 0.097 * s],
        face: s > 0 ? 'back' : 'front',
        width: 0.57,
        height: 0.144,
        row: 0,
      })
  }
}

function coach(body: Panels, fixed: Panels, lamps: Lamp[], labels: Label[]) {
  const w = 1.24,
    l = 4.8
  body.box([0, 1.632, 0], [2 * w, 2.846, 2 * l], white, 0.147)
  fixed.box([0, 1.999, -l + 0.039], [2.317, 1.865, 0.164], glass, 0.073)
  fixed.box([0, 2.164, l - 0.039], [2.317, 1.501, 0.164], glass, 0.073)
  fixed.box([0, 3.024, 0.224], [2.242, 0.299, 4.721], 0xe6e9e5, 0.118)
  fixed.box([0, 3.172, -0.27], [1.725, 0.055, 2.213], chrome, 0.026)
  for (let i = 0; i < 8; i++) fixed.box([0, 3.21, -1.21 + i * 0.254], [1.49, 0.026, 0.091], trim)
  fixed.box([0, 0.328, 0], [2.276, 0.268, 9.603], 0xdfedec, 0.074)
  fixed.box([0, 0.724, -l - 0.018], [1.36, 0.198, 0.062], black, 0.027)
  fixed.box([0, 1.119, l + 0.021], [1.668, 0.289, 0.062], trim)
  for (let i = 0; i < 4; i++) fixed.box([0, 1.022 + i * 0.063, l + 0.065], [1.535, 0.022, 0.036], black)
  for (const s of [-1, 1]) {
    const x = w * s
    fixed.box([x, 2.166, 0], [0.023, 1.433, 9.213], black)
    for (let i = 0; i < 8; i++) {
      const z = -4.583 + i * 1.146
      const u = x + s * 0.019
      fixed.quad(
        [u, 1.536, z + 0.04],
        [u, 1.536, z + 1.101],
        [u, 2.769, z + 1.101],
        [u, 2.769, z + 0.04],
        black,
        sky,
      )
    }
    fixed.box([x, 2.523, 0], [0.052, 0.036, 9.192], black)
    fixed.box([x, 1.289, 0], [0.028, 0.323, 9.267], 0xf1f6f4)
    fixed.box([x, 1.071, 0], [0.028, 0.041, 9.247], 0x79efcd)
    const u = x + s * 0.023
    const ridge = (t: number) => 0.65 + 0.24 * t + 0.12 * Math.sin(t * 6.28)
    for (let i = 0; i < 12; i++) {
      const t = i / 12,
        f = (i + 1) / 12
      const a = 4.05 * t - 2.186,
        b = 4.05 * f - 2.186
      fixed.quad([u, 0.31, a], [u, 0.31, b], [u, ridge(f), b], [u, ridge(t), a], 0xe6efec)
      fixed.quad(
        [u, ridge(t) + 0.03, a],
        [u, ridge(f) + 0.03, b],
        [u, ridge(f) + 0.09, b],
        [u, ridge(t) + 0.09, a],
        0x74f1b6,
      )
    }
    for (const z of [-2.62, 2.62]) fixed.box([x, 3.056, z], [0.038, 0.038, 0.139], 0xf6d553)
    fixed.bar([x, 2.539, -4.562], [s * 1.427, 2.669, -4.827], 0.062, trim)
    fixed.box([s * 1.427, 2.397, -4.822], [0.152, 0.558, 0.182], black, 0.053)
    fixed.box([s * 0.925, 0.76, -l - 0.027], [0.414, 0.305, 0.093], black, 0.044)
    fixed.box([s * 0.971, 0.859, l + 0.027], [0.213, 0.701, 0.093], 0x64182b, 0.047)
    fixed.bar([s * 0.064, 1.179, -l - 0.062], [s * 0.793, 1.295, -l - 0.062], 0.035, black)
    lamps.push(
      front(s * 0.925, 0.783, -l - 0.087, 0.351, 0.109),
      front(s * 0.971, 0.959, l + 0.087, 0.12, 0.413),
    )
    labels.push({
      position: [0, 0.532, s * (l + 0.055)],
      face: s > 0 ? 'back' : 'front',
      width: 0.486,
      height: 0.156,
      row: plate,
    })
    labels.push({
      position: [0, 2.666, s * (l + 0.046)],
      face: s > 0 ? 'back' : 'front',
      width: 1.726,
      height: 0.369,
      row: 2,
    })
  }
  for (const z of [-3.927, 0.826]) {
    fixed.box([w + 0.034, 1.499, z], [0.036, 2.491, 1.069], black)
    for (const s of [-1, 1]) fixed.box([w + 0.058, 1.603, z + s * 0.253], [0.028, 2.12, 0.419], glass)
    fixed.box([w + 0.07, 0.334, z], [0.033, 0.044, 1.05], 0xf0ce68)
  }
  for (let i = 0; i < 4; i++)
    fixed.box([w + 0.024, 0.586 + 0.089 * i, 4.023], [0.033, 0.037, 1.117], black)
  labels.push({ position: [w + 0.03, 2.024, -1.735], face: 'right', width: 1.73, height: 0.402, row: 2 })
  labels.push({ position: [-w - 0.03, 1.294, 0], face: 'left', width: 1.437, height: 0.267, row: 3 })
}

export function streetModel(kind: StreetKind) {
  const body = panels(),
    fixed = panels()
  const labels: Label[] = [],
    lamps: Lamp[] = []
  if (kind === 'bus') coach(body, fixed, lamps, labels)
  else {
    nose(body, fixed, kind, lamps, labels)
    cabin(body, fixed, kind, labels)
  }
  return { body: body.build(), fixed: fixed.build(), lamps, labels }
}

// At turn-entry distances the plate and individual wheel spokes cover less
// than a pixel. Keep the wheel positions, window line and actual silhouette
// in a single inexpensive instance; the working lamps are still separate.
export function distantStreetModel(kind: Exclude<StreetKind, 'taxi'>) {
  const { width, length, radius, axles } = streetBodies[kind]
  const { box, quad, build } = panels()
  const w = width / 2,
    l = length / 2,
    bus = kind === 'bus',
    suv = kind === 'suv'
  const belt = bus ? 1.37 : suv ? 1.022 : 0.893
  const h = bus ? 3.087 : suv ? 1.694 : 1.43
  const front = bus ? -l : -1.34,
    rear = bus ? l : suv ? 2.21 : 1.88
  const a = bus ? front : suv ? -0.62 : -0.49,
    b = bus ? rear : suv ? 1.75 : 0.98
  const roof = bus ? w : w - 0.192
  box([0, (belt + 0.17) / 2, 0], [width, belt - 0.17, length], white)
  box([0, h - 0.049, (a + b) / 2], [2 * roof, 0.104, b - a], white)
  for (const sign of [-1, 1]) {
    const e = (bus ? w : w - 0.074) * sign
    const u = roof * sign
    quad([e, belt, front], [e, belt, rear], [u, h - 0.095, b], [u, h - 0.095, a], black, sky)
    for (const z of axles)
      box([sign * (w - 0.124), radius, z], [0.292, radius * 1.979, radius * 1.92], black)
  }
  for (const [z, t] of [
    [front, a],
    [rear, b],
  ]) {
    const e = bus ? w : w - 0.074
    quad([-e, belt, z], [e, belt, z], [roof, h - 0.095, t], [-roof, h - 0.095, t], glass, sky)
  }
  return build()
}

// One instanced, rolling wheel shared by all four bodies. Alternating rim
// colors give eight narrow silver spokes without separate spoke geometry.
export function streetWheel() {
  const section = [
    [0, 0.405, trim],
    [0.127, 0.41, chrome],
    [0.207, 0.357, white],
    [0.559, 0.324, chrome],
    [0.633, 0.371, 0x939da2],
    [0.655, 0.37, black],
    [0.908, 0.345, 0x24282c],
    [1, 0.256, 0x191d22],
    [1, -0.32, 0x13161b],
    [0, -0.33, black],
  ]
  const slices = 16
  const g = new THREE.LatheGeometry(
    section.map(([r, x]) => new THREE.Vector2(r, -x)),
    slices,
  ).rotateZ(Math.PI / 2)
  const c = new THREE.Color()
  const colors = []
  for (let i = 0; i <= slices; i++)
    for (const [j, p] of section.entries()) {
      c.setHex((j === 2 || j === 3) && i % 2 ? 0x20282c : p[2])
      colors.push(c.r, c.g, c.b)
    }
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  return g
}
