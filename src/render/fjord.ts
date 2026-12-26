import * as THREE from 'three'
import { type Circuit, circuits } from '../game/circuit.ts'
import type { Conditions } from '../game/setup.ts'
import { frostPines, strata } from './fjord-textures.ts'
import { type Batch, batch, lit, type Paint, paintTexture, seeded, solid, type XYZ } from './graphics.ts'
import type { OpenSite } from './original-scenery.ts'

const full = 2 * Math.PI
const snow = '#e7f4fe'
const slate = '#263947'
const coral = '#d83127'
const amber = '#ffda86'
export const beaconSites = [
  [-29, -223, 37],
  [-30, 274, 31],
  [884, 80, 28],
] as const

// A sloping crown of snow, fractured into uneven shelves. Both the granite
// on land and the blue ice offshore use the same small indexed strips.
function crag(
  b: Batch,
  rand: () => number,
  x: number,
  y: number,
  z: number,
  r: number,
  h: number,
  ice: boolean,
) {
  const pieces = h > 10 ? 13 : h > 2 ? 7 : 5
  const phase = rand() * full
  const shape = Array.from({ length: pieces }, (_, i) => {
    const a = (i * full) / pieces + phase
    const radius = r * (0.63 + rand() * 0.35)
    return {
      dx: radius * Math.cos(a),
      dz: 0.82 * radius * Math.sin(a),
      rise: 0.65 + 0.17 * Math.sin(a + phase) + 0.26 * rand(),
      shade: 0.75 + 0.25 * Math.cos(a - 1.3) + 0.28 * rand(),
    }
  })
  const top: XYZ = [x + 0.14 * r, y + h, z - 0.13 * r]
  let lower = shape.map(({ dx, dz }): XYZ => [x + dx, ice ? -3 : y - 18, z + dz])
  const scaleU = 0.02 * r
  let v = 0
  function tier(scale: number, rise: number, col: Paint, tip: Paint, cap = false) {
    const upper = shape.map(
      ({ dx, dz, rise: v }): XYZ =>
        cap
          ? top
          : [x + dx * scale + r * rise * 0.1, y + h * rise * v, z + dz * scale - r * rise * 0.07],
    )
    for (let i = 0; i < pieces; i++) {
      const j = (i + 1) % pieces
      const k = shape[i].shade
      b.quad(
        lower[i],
        lower[j],
        upper[j],
        upper[i],
        lit(col, k),
        undefined,
        i * scaleU,
        v,
        (i + 1) * scaleU,
        v + 0.06 * h,
        lit(tip, k),
      )
    }
    lower = upper
    v += 0.06 * h
  }
  if (h > 6) tier(0.82, 0.36, ice ? '#157494' : '#293847', ice ? '#55b7d1' : '#677689')
  if (h > 19) tier(ice ? 0.76 : 0.59, 0.7, ice ? '#3899b4' : '#3e5668', ice ? '#94e1f2' : '#8795a3')
  tier(ice ? 0.68 : 0.47, 0.89, ice ? '#3b9bbd' : '#506072', ice ? '#b1f1fa' : '#95abbe')
  if (h > 2) tier(ice ? 0.64 : 0.44, 1, '#abcce0', snow)
  tier(0, 1, snow, '#ffffff', true)
}

function lighthouse(b: Batch, light: THREE.Material, x: number, y: number, z: number, h: number) {
  const n = 24
  const point = (i: number, r: number, dy: number): XYZ => [
    x + r * Math.cos((full * i) / n),
    y + dy,
    z + r * Math.sin((full * i) / n),
  ]
  function band(a: number, c: number, r1: number, r2: number, col: Paint, lamp = false) {
    for (let i = 0; i < n; i++) {
      const shade = 0.71 + 0.27 * Math.cos((full * i) / n - 1.2)
      b.quad(
        point(i, r1, a),
        point(i + 1, r1, a),
        point(i + 1, r2, c),
        point(i, r2, c),
        lamp ? col : lit(col, shade),
        lamp ? light : undefined,
      )
    }
  }
  band(-8, 1, 6.8, 6.8, slate)
  band(1, 1.4, 6.8, 5.1, snow)
  for (let i = 0; i < 5; i++) {
    const a = 1.4 + ((h - 1.4) * i) / 5
    const top = 1.4 + ((h - 1.4) * (i + 1)) / 5
    band(a, top, 5.1 - 0.45 * i, 4.65 - 0.45 * i, i % 2 ? coral : '#fff7e6')
    for (let j = i * 2; j < n + i * 2; j += 8) {
      b.beam(point(j, 4.91 - 0.45 * i, a + 1.6), point(j, 4.83 - 0.45 * i, a + 3), 0.83, slate)
    }
  }
  band(h, h + 0.9, 3, 4.22, slate)
  band(h + 0.9, h + 1.25, 4.22, 4.22, coral)
  band(h + 1.25, h + 1.3, 4.22, 2.47, snow)
  band(h + 1.3, h + 2.25, 2.47, 2.47, slate)
  band(h + 2.25, h + 5.45, 2.35, 2.35, '#fff3b3', true)
  band(h + 5.45, h + 5.96, 2.93, 2.93, slate)
  band(h + 5.96, h + 8.1, 2.92, 0.25, coral)
  b.beam(point(0, 0, h + 8), point(0, 0, h + 11), 0.18, slate)
  for (let i = 0; i < n; i += 2) {
    b.beam(point(i, 4.11, h + 1.22), point(i, 4.11, h + 2.46), 0.095, slate)
    b.beam(point(i, 4.11, h + 2.46), point(i + 2, 4.11, h + 2.46), 0.108, slate)
    b.beam(point(i, 2.41, h + 2.16), point(i, 2.41, h + 5.51), 0.14, slate)
  }
}

function cabin(b: Batch, light: THREE.Material, x: number, y: number, z: number, paint: string) {
  b.box([x, y - 2, z], 11.8, 5.4, 8.3, slate)
  b.box([x, y + 3.02, z], 11.4, 4.7, 8, paint)
  for (const side of [-1, 1]) {
    const edge = z + side * 4.72
    const front = x + side * 5.73
    b.quad(
      [front, y + 5.28, z - 4],
      [front, y + 5.28, z + 4],
      [front, y + 8.4, z],
      [front, y + 8.4, z],
      paint,
    )
    b.quad(
      [x - 6.4, y + 4.94, edge],
      [x + 6.4, y + 4.94, edge],
      [x + 6.4, y + 8.62, z],
      [x - 6.4, y + 8.62, z],
      snow,
    )
    b.beam([front, y + 0.6, z + 4], [front, y + 5.3, z + 4], 0.35, snow)
    b.beam([front, y + 0.6, z - 4], [front, y + 5.3, z - 4], 0.35, snow)
    b.beam([x - 6.4, y + 4.89, edge], [x + 6.4, y + 4.89, edge], 0.32, slate)
    b.beam([front, y + 5.34, z + 4], [front, y + 8.48, z], 0.27, snow)
    b.beam([front, y + 5.34, z - 4], [front, y + 8.48, z], 0.27, snow)
    for (const d of [-2, 2]) {
      b.box([front, y + 3.18, z + d], 0.18, 2.27, 1.82, snow)
      for (const k of [-1, 1]) {
        const a = z + d + 0.39 * k
        const f = front + 0.12 * side
        b.quad(
          [f, y + 2.3, a - 0.32],
          [f, y + 2.3, a + 0.32],
          [f, y + 4.03, a + 0.32],
          [f, y + 4.03, a - 0.32],
          amber,
          light,
        )
      }
    }
    for (const d of [-3, 0, 3]) {
      const a = x + d
      const f = z + 4.12 * side
      b.box([a, y + 3.18, f], 1.85, 2.26, 0.17, snow)
      b.quad(
        [a - 0.72, y + 2.3, f + 0.1 * side],
        [a + 0.72, y + 2.3, f + 0.1 * side],
        [a + 0.72, y + 4.05, f + 0.1 * side],
        [a - 0.72, y + 4.05, f + 0.1 * side],
        amber,
        light,
      )
    }
  }
  b.box([x - 3.4, y + 8, z + 1.7], 1, 3, 1, slate)
}

function spruce(b: Batch, rand: () => number, x: number, y: number, z: number, h: number) {
  const angle = rand() * Math.PI
  const radius = h * (0.22 + rand() * 0.095)
  const tint = lit('#edfbff', 0.72 + rand() * 0.27)
  for (const a of [angle, angle + Math.PI * 0.5]) {
    const dx = radius * Math.cos(a)
    const dz = radius * Math.sin(a)
    const i = Math.floor(rand() * 3)
    b.quad(
      [x - dx, y - 0.5, z - dz],
      [x + dx, y - 0.5, z + dz],
      [x + dx, y + h, z + dz],
      [x - dx, y + h, z - dz],
      tint,
      undefined,
      i / 3,
      0,
      (i + 1) / 3,
      1,
      snow,
    )
  }
}

// Short recessed reflectors follow the barrier. Leave a break between them
// and keep the amber 50 m boards and the driver's coloured guide distinct.
function reflectors(root: THREE.Group, c: Circuit, light: THREE.Material) {
  const b = batch(light)
  const spacing = c.length / Math.round(c.length / 9)
  for (let i = 0; i * spacing < c.length - 0.1; i++) {
    const s = i * spacing
    for (const side of [-1, 1]) {
      const p = (d: number, h: number): XYZ => {
        const pt = c.at(s + d, side * 11.37)
        return [pt.x, pt.height + h, pt.z]
      }
      const color = i % 6 === 0 ? '#ffd393' : '#67deef'
      b.quad(p(0, 1.09), p(5.8, 1.09), p(5.8, 1.21), p(0, 1.21), color)
      if (i % 3 === 0) b.quad(p(0, 1.18), p(0.21, 1.18), p(0.21, 1.83), p(0, 1.83), color)
    }
    if (i % 44 === 43) b.addTo(root)
  }
  b.addTo(root)
}

export function fjord(
  root: THREE.Group,
  fixed: THREE.Group,
  circuit: Circuit,
  base: THREE.Material,
  open: OpenSite,
  water: THREE.Texture,
) {
  const c = circuits[circuit.index]
  const rand = seeded(90106)
  const b = batch(base)
  const glow = solid()
  glow.name = 'fjord-glow'
  reflectors(root, c, glow)
  const plane = batch(solid(water))
  plane.quad(
    [-800, -1.4, -1450],
    [-800, -1.4, 1400],
    [1680, -1.4, 1400],
    [1680, -1.4, -1450],
    '#0f526f',
    undefined,
    0,
    0,
    48,
    128,
    '#15899c',
  )
  plane.addTo(root)

  const halo = paintTexture(128, 128, (ctx) => {
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
    g.addColorStop(0, '#fffddd')
    g.addColorStop(0.16, '#ffe8abd1')
    g.addColorStop(0.45, '#ffc16332')
    g.addColorStop(1, '#ffad4500')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 128, 128)
  })
  // The thin, rotating shaft is seen from underneath. Depth-test against
  // trees, gallery and rock, and keep the warm glow away from the road.
  const beam = solid(
    paintTexture(128, 64, (ctx) => {
      const g = ctx.createLinearGradient(0, 0, 128, 0)
      g.addColorStop(0, '#fff5d3')
      g.addColorStop(0.26, '#ffde9c75')
      g.addColorStop(1, '#ffe9c200')
      ctx.fillStyle = g
      ctx.fillRect(0, 0, 128, 64)
      const mask = ctx.createLinearGradient(0, 0, 0, 64)
      mask.addColorStop(0, '#0000')
      mask.addColorStop(0.5, '#fff')
      mask.addColorStop(1, '#0000')
      ctx.globalCompositeOperation = 'destination-in'
      ctx.fillStyle = mask
      ctx.fillRect(0, 0, 128, 64)
    }),
    {
      transparent: true,
      vertexColors: false,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      forceSinglePass: true,
    },
  )
  const beacons: { sprite: THREE.Sprite; shaft: THREE.Group }[] = []
  for (const [x, z, h] of beaconSites) {
    if (!open(x, z, 7)) continue
    const y = c.groundAt(x, z)
    lighthouse(b, glow, x, y, z, h)
    // Combine the nearby cottages with their lighthouse, sharing the two
    // day and light-emitting materials in each village.
    const cottages =
      z < 0 ? [-339, -317, -302, -266, -247] : x < 0 ? [216, 235, 248, 301, 325, 348, 371] : []
    for (const position of cottages) {
      const foot = -26.6 - rand() * 4
      const paint = rand() < 0.72 ? '#ba3828' : '#ce8227'
      if (open(foot, position, 7.7)) cabin(b, glow, foot, c.groundAt(foot, position), position, paint)
    }
    b.addTo(fixed)
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: halo, blending: THREE.AdditiveBlending, depthWrite: false }),
    )
    sprite.position.set(x, y + h + 3.82, z)
    sprite.scale.setScalar(42)
    root.add(sprite)
    const shaft = new THREE.Group()
    const rays = batch(beam)
    rays.quad([2, -1.1, 0], [115, -10, 0], [115, 10, 0], [2, 1.1, 0], '#fff')
    rays.addTo(shaft)
    shaft.position.copy(sprite.position)
    root.add(shaft)
    beacons.push({ sprite, shaft })
  }
  // The renderer can cull each offshore cell or 300 m bank independently.
  // Keep offshore ice out of the land-only shadow map.
  fixed.name = 'scenery-rocks'
  const stone = batch(strata())
  for (let gx = -1; gx <= 3; gx++)
    for (let gz = -4; gz <= 2; gz++) {
      for (let i = 0; i < 28; i++) {
        const x = (gx + rand()) * 320,
          z = (gz + rand()) * 320
        if (z < -985 || x > 1190 || c.groundAt(x, z) > -13) continue
        const radius = 3 + rand() ** 2 * 18
        const h = rand() < 0.14 ? radius * (0.7 + rand() * 1.25) : 0.4 + rand() * 1.25
        crag(stone, rand, x, -1.4, z, radius, h, true)
      }
      stone.addTo(root)
    }
  for (const [x, z, r, h] of [
    [-98, -405, 43, 51],
    [-44, -704, 64, 69],
    [164, -763, 40, 32],
    [622, -786, 49, 61],
    [983, -46, 46, 72],
    [-93, 471, 34, 49],
    [80, 698, 56, 36],
  ]) {
    crag(stone, rand, x, -1.4, z, r, h, true)
    crag(stone, rand, x + 0.7 * r, -1.4, z - 0.4 * r, 0.67 * r, h * 0.6, true)
    stone.addTo(root)
  }
  for (let s = 0; s < c.length; s += 30) {
    for (const side of [-1, 1]) {
      const { x, z } = c.at(s, side * (35 + rand() * 89))
      if (x < 52 || c.groundAt(x, z) < 1) continue
      const r = 12 + rand() * 29
      if (x + r > 866) continue
      const height = r * (0.58 + rand() * 1.14)
      if (open(x, z, r)) crag(stone, seeded(2 * s + side + 90), x, c.groundAt(x, z), z, r, height, false)
    }
    if (s % 300 === 270) stone.addTo(fixed)
  }
  stone.addTo(fixed)
  const pines = batch(frostPines())
  for (let s = 0; s < c.length; s += 4) {
    for (const side of [-1, 1]) {
      const { x, z } = c.at(s, side * (19 + rand() ** 1.65 * 69))
      const height = 5 + rand() * 11
      if (x < 14 || x > 870 || !open(x, z, height * 0.315)) continue
      const y = c.groundAt(x, z)
      if (y > 0.3) spruce(pines, seeded(s * 237 + side * 661), x, y, z, height)
    }
    if (s % 440 === 436) pines.addTo(root)
  }
  pines.addTo(root)

  return (time: number, sky: Conditions) => {
    water.offset.x = (time * 0.012) % 1
    glow.color.setScalar(sky.night ? 1 : sky.dusk ? 0.84 : 0.55)
    beam.opacity = sky.night ? 0.44 : sky.dusk ? 0.24 : 0
    for (const [i, { sprite, shaft }] of beacons.entries()) {
      const phase = time * 0.62 + 1.9 * i
      shaft.visible = beam.opacity > 0
      shaft.rotation.y = phase
      const sweep = (0.5 + 0.5 * Math.cos(phase)) ** 5
      sprite.material.opacity = (sky.night ? 0.88 : sky.dusk ? 0.61 : 0.23) * (0.55 + 0.45 * sweep)
    }
  }
}
