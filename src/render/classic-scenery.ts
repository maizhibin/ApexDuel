import * as THREE from 'three'
import type { Circuit, Point } from '../game/circuit.ts'
import { type Batch, batch, lit, type XYZ } from './graphics.ts'

const venues = {
  飞翼高速环道: { site: 'speedway', station: 'SKYWING', accent: '#15c3e5', wall: '#142b4d' },
  云峰国际赛道: { site: 'observatory', station: 'YUNFENG', accent: '#fa6840', wall: '#292d47' },
  银杉挑战赛道: { site: 'gondola', station: 'SILVER FIR', accent: '#a3d5ca', wall: '#134743' },
} as const

export function classicVenue(c: Circuit) {
  return Object.hasOwn(venues, c.name) ? venues[c.name as keyof typeof venues] : undefined
}

const domes = [
  [446, -131, 14, -0.15],
  [433, -177, 8, -0.48],
]
const line = { x: 250, z: -170, dx: 400, dz: 60 }
const length = Math.hypot(line.dx, line.dz)

// Keep the cut through the forest and the sightline from the second
// climb in the same place when the course is turned around.
export function clearMountainSites(c: Circuit, reserve: (p: Point & { radius: number }) => void) {
  const sign = c.reversed ? -1 : 1
  const site = classicVenue(c)?.site
  if (site === 'observatory') {
    for (const [x, z, r] of domes) reserve({ x: sign * (x - 9), z: sign * z, radius: r + 18 })
  }
  if (site === 'gondola') {
    for (let i = 0; i <= 80; i++) {
      const t = i / 80
      reserve({
        x: sign * (line.x + t * line.dx),
        z: sign * (line.z + t * line.dz),
        radius: i === 0 || i === 80 ? 16 : 6.8,
      })
    }
  }
}

type Ground = Circuit['groundAt']

function observatory(b: Batch, ground: Ground) {
  for (const [x, z, r, direction] of domes) {
    const base = ground(x, z)
    const parts = 32
    const turn = (Math.PI * 2) / parts
    const point = (i: number, y: number, radius = r): XYZ => [
      x - radius * Math.cos(i * turn + direction),
      base + y,
      z + radius * Math.sin(i * turn + direction),
    ]
    function cap(i: number, k: number) {
      const a = (k * Math.PI) / 16
      return point(i, r * (0.96 + Math.sin(a)), r * Math.cos(a))
    }
    for (let i = 0; i < parts; i++) {
      const j = i + 1
      const shade = 0.46 + Math.max(0, Math.cos((i + 0.5) * turn + direction - 0.58)) * 0.49
      const strip = (from: number, to: number, colour: string, rim = colour) =>
        b.quad(
          point(i, from),
          point(j, from),
          point(j, to),
          point(i, to),
          lit(colour, shade),
          undefined,
          0,
          0,
          1,
          1,
          lit(rim, shade),
        )
      strip(-5, r * 0.4, '#899aab', '#444d59')
      strip(r * 0.4, r * 0.46, '#fe5d36')
      strip(r * 0.46, r * 0.73, '#112538', '#55799b')
      strip(r * 0.73, r * 0.96, '#edf1f6', '#c1d0d9')
      b.beam(point(i, r * 0.39), point(j, r * 0.39), 0.44, '#e8eff4')
      b.beam(point(i, r * 0.45), point(i, r * 0.75), 0.19, '#e8eff4')
      b.beam(point(i, r * 0.74), point(j, r * 0.74), 0.42, '#e8eff4')
      b.beam(point(i, r * 0.96), point(j, r * 0.96), 0.35, '#475366')
      if (i % 2 === 0) b.beam(point(i, -5, r + 0.65), point(i, r * 0.39), 0.52, '#b7c0cc')
      for (let k = 0; k < 8; k++) {
        const shutter = i === 0 || j === parts
        const tone = shutter ? '#20354d' : '#f2f5fc'
        const light = (row: number) => lit(tone, shade + (1.19 - shade) * Math.sin((row * Math.PI) / 16))
        b.quad(
          cap(i, k),
          cap(j, k),
          cap(j, k + 1),
          cap(i, k + 1),
          light(k),
          undefined,
          0,
          0,
          1,
          1,
          light(k + 1),
        )
        if (i === 1 || i === parts - 1) b.beam(cap(i, k), cap(i, k + 1), 0.68, '#a0aebd')
        else if (i % 4 === 0 && i !== 0) b.beam(cap(i, k), cap(i, k + 1), 0.1, '#d0d8e1')
      }
    }
  }
}

const steel = '#a4b5bb'
const lane = 3.6

function cabinGeometry(base: THREE.Material) {
  const b = batch(base)
  const car = new THREE.Group()
  b.box([0, -0.17, 0], 1.6, 0.37, 0.58, '#1b2c3d')
  b.beam([0, 0, 0], [0, -2, 0], 0.22, steel)
  const rim = [
    [-1.64, -1.68],
    [1.64, -1.68],
    [2.11, -1.22],
    [2.11, 1.22],
    [1.64, 1.68],
    [-1.64, 1.68],
    [-2.11, 1.22],
    [-2.11, -1.22],
  ]
  for (const [i, [x, z]] of rim.entries()) {
    const [u, v] = rim[(i + 1) % rim.length]
    const panel = (a: number, y: number, c: number, top: number, color: string, tint: string) =>
      b.quad(
        [x * a, y, z * a],
        [u * a, y, v * a],
        [u * c, top, v * c],
        [x * c, top, z * c],
        color,
        undefined,
        0,
        0,
        1,
        1,
        tint,
      )
    panel(0.85, -5.05, 1, -4.38, '#9d2026', '#eb3622')
    panel(1, -4.38, 1, -3.8, '#eb3622', '#ff5438')
    panel(1, -3.8, 0.98, -2.04, '#0e1c2e', '#3d5977')
    b.beam([x, -3.81, z], [x * 0.98, -2, z * 0.98], 0.12, '#e84331')
  }
  b.box([0, -1.95, 0], 4.1, 0.27, 3.26, '#f6eee2')
  b.box([0, -5.03, 0], 3.6, 0.18, 2.8, '#303949')
  b.box([0, -3.87, 0], 3.38, 0.13, 3.4, '#e7f2f7')
  b.box([0, -3, 0], 0.13, 1.8, 3.37, '#ff482f')
  b.addTo(car)
  return (car.children[0] as THREE.Mesh).geometry
}

function gondola(parent: THREE.Group, ground: Ground, base: THREE.Material) {
  const b = batch(base)
  const span = length / 2
  const root = new THREE.Group()
  root.position.set(line.x, 0, line.z)
  root.rotation.y = -Math.atan2(line.dz, line.dx)
  parent.add(root)
  const land = (s: number, d = 0) =>
    ground(line.x + (line.dx * s - line.dz * d) / length, line.z + (line.dz * s + line.dx * d) / length)
  // The upper crossing clears the 9.6 m floodlights even at full sag.
  const levels = [land(0) + 13, land(span) + 26, land(length) + 22]
  // Trolleys follow the same two parabolas as the suspended haul ropes.
  function height(s: number) {
    const i = s < span ? 0 : 1
    const u = s / span - i
    return levels[i] * (1 - u) + levels[i + 1] * u - 13.6 * u * (1 - u)
  }
  for (const side of [-1, 1]) {
    const d = side * lane
    for (let i = 0; i < 48; i++) {
      const a = (length * i) / 48,
        z = (length * (i + 1)) / 48
      b.beam([a, height(a), d], [z, height(z), d], 0.11, '#26313d')
    }
    b.box([span, levels[1] + 0.34, d], 3.3, 0.67, 0.77, '#3c4d5e')
    b.beam([span, levels[1] - 3.2, 0], [span, levels[1] + 0.6, d * 0.8], 0.4, steel)
  }
  for (const s of [0, length]) {
    const h = height(s)
    const inward = s === 0 ? 1 : -1
    b.box([s, h - 7.35, 0], 21, 1.1, 14.5, '#858c97')
    // Reverse the carriers out of sight inside the dark station throat.
    b.box([s - 3 * inward, h - 3.2, 0], 14, 7.5, 13.8, '#14263a')
    for (const side of [-1, 1]) {
      for (const x of [s - 8, s + 8]) {
        const low = land(x, side * 5) - 1,
          high = h - 7.4
        b.box([x, (low + high) * 0.5, side * 5], 1.6, high - low, 1.6, steel)
        b.beam([x, high - 3, side * 5], [s, high, side * 5], 0.45, steel)
      }
      const d = side * 6.9
      b.box([s, h - 5.35, d], 20, 3, 0.46, '#bdc7c8')
      b.box([s, h - 1.7, d], 20, 4.4, 0.42, '#25455a')
      for (let j = -10; j <= 10; j += 4) b.box([s + j, h - 1.7, d], 0.25, 4.4, 0.6, '#eff1f3')
    }
    b.box([s + 7 * inward, h - 3.2, 0], 6, 7.5, 1.3, '#bfced7')
    b.box([s, h + 1, 0], 21, 1.2, 14.5, '#e84a28')
    b.box([s, h + 1.8, 0], 22, 0.6, 15.2, '#e2ebef')
  }
  const foot = land(span) - 2
  b.box([span, (levels[1] + foot) * 0.5, 0], 1.6, levels[1] - foot, 1.6, steel)
  b.box([span, levels[1] + 0.6, 0], 1.2, 1.3, 9.1, steel)
  b.addTo(root)

  const cabins = new THREE.InstancedMesh(cabinGeometry(base), base, 8)
  const interval = (2 * length) / cabins.count
  cabins.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  cabins.boundingSphere = new THREE.Sphere(new THREE.Vector3(span, levels[1], 0), span + 5)
  root.add(cabins)
  const matrix = new THREE.Matrix4()
  let last: number | undefined
  function move(time: number) {
    if (time === last) return
    last = time
    for (let i = 0; i < cabins.count; i++) {
      const f = (time * 5.8 + (i + 0.25) * interval) % (2 * length)
      const s = f < length ? f : 2 * length - f
      cabins.setMatrixAt(i, matrix.makeTranslation(s, height(s), f < length ? -lane : lane))
    }
    cabins.instanceMatrix.needsUpdate = true
  }
  move(0)
  return move
}

export function mountainScene(parent: THREE.Group, c: Circuit, base: THREE.Material) {
  const site = classicVenue(c)?.site
  if (!site || site === 'speedway') return
  const root = new THREE.Group()
  root.name = site
  const sign = c.reversed ? -1 : 1
  if (c.reversed) root.rotation.y = Math.PI
  const ground: Ground = (x, z) => c.groundAt(sign * x, sign * z)
  parent.add(root)
  if (site === 'gondola') return gondola(root, ground, base)
  const b = batch(base)
  observatory(b, ground)
  b.addTo(root)
}
