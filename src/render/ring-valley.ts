import * as THREE from 'three'
import type { Circuit } from '../game/circuit.ts'
import { type Batch, lit, solid, type XYZ } from './graphics.ts'

type Local = (right: number, up: number, forward: number) => XYZ
type Valley = {
  b: Batch
  atlas: THREE.Material
  site: (s: number) => { p: Local; angle: number; level: number }
  sample: Circuit['at']
  groundAt: Circuit['groundAt']
  label: (i: number, a: XYZ, c: XYZ, height: number) => void
  flush: (name: string) => THREE.Group
}

const concrete = '#9c9e98',
  steel = '#778084',
  stone = '#b8b8b2',
  dark = '#3c4549'
const white = '#ede9df',
  slate = '#454e5b',
  tile = '#9c4e3d'

// The bottom quarter of the sign atlas is one row of the existing 6×4
// façade shader. Its blue panes become lit rooms only at dusk and night.
export function drawPanes(ctx: CanvasRenderingContext2D) {
  for (let i = 0; i < 6; i++) {
    ctx.save()
    ctx.translate((1024 * i) / 6, 768)
    ctx.fillStyle = '#4d4840'
    ctx.fillRect(0, 0, 172, 256)
    ctx.fillStyle = i % 3 ? '#eeeae2' : '#897464'
    ctx.fillRect(6, 7, 159, 242)
    const glass = ctx.createLinearGradient(0, 15, 0, 232)
    glass.addColorStop(0, '#90aec7')
    glass.addColorStop(0.48, '#4c647e')
    glass.addColorStop(1, '#2a3943')
    ctx.fillStyle = glass
    for (const x of [14, 89]) ctx.fillRect(x, 15, 68, 220)
    ctx.fillStyle = '#e6e4df'
    ctx.fillRect(9, 66, 151, 8)
    if (i === 0 || i === 4) {
      ctx.fillStyle = '#bdb8ab'
      ctx.fillRect(11, 12, 149, 68 + 21 * i)
    }
    ctx.restore()
  }
}

// The narrow public road crosses *over* the circuit just beyond Aremberg.
// Give the portal enough clearance for the uphill rail, tilted cameras and
// km 4 board. The black and red fascia carries the bend name in both views.
function aremberg({ b, site, sample, groundAt, label, flush }: Valley) {
  const { p, angle, level } = site(4001)
  const h = sample(4001).height - level + 6.53
  const girder = (x: number) => h - 0.98 * (x / 13) ** 4
  for (let i = -6; i < 6; i++) {
    const x = i * 2.2,
      u = x + 2.2
    const floor = (a: number, z: number) => p(a, girder(a), z)
    b.quad(floor(x, -2.9), floor(u, -2.9), floor(u, 2.9), floor(x, 2.9), '#676962')
    for (const z of [-2.9, 2.9])
      b.quad(floor(x, z), floor(u, z), p(u, h + 1, z), p(x, h + 1, z), concrete)
  }
  b.box(p(0, h + 1.08, 0), 32, 0.24, 6.4, stone, angle)
  b.box(p(0, h + 1.2, 0), 32, 0.035, 5.53, '#555855', angle)
  for (const side of [-1, 1]) {
    const z = side * 3.05
    b.box(p(14.3 * side, (h - 2) / 2, 0), 3.4, h + 4, 6.04, concrete, angle)
    b.box(p(13 * side, h - 0.78, 0), 1.84, 0.64, 6.08, stone, angle)
    b.box(p(12.53 * side, 1.25, 0), 0.37, 3, 6.24, '#868e89', angle)
    b.box(p(0, h + 1.81, z), 32, 0.093, 0.09, steel, angle)
    b.box(p(0, h + 2.34, z), 32, 0.099, 0.11, dark, angle)
    for (let x = -16; x <= 16; x += 1.6) b.beam(p(x, h + 1.1, z), p(x, h + 2.3, z), 0.084, steel)
    b.box(p(0, h + 0.89, z * 1.07), 26.1, 1.82, 0.14, dark, angle)
    label(4, p(side * 13, h + 0.05, side * 3.36), p(-side * 13, h + 0.05, side * 3.36), 1.69)
    // Extend the cutting out to the two different bank heights.
    const wing = (i: number, f: number, y = 0) => {
      const a = p(side * (16 + 4 * i), h + 1.2, f)
      const blend = (i / 6) ** 1.6
      a[1] += (groundAt(a[0], a[2]) - 0.12 - a[1]) * blend + y
      return a
    }
    for (let i = 0; i < 6; i++) {
      const j = i + 1
      b.quad(wing(i, -3), wing(i, 3), wing(j, 3), wing(j, -3), '#797b78')
      for (const edge of [-3, 3]) {
        b.quad(wing(i, edge, -10), wing(j, edge, -10), wing(j, edge), wing(i, edge), concrete)
        b.beam(wing(i, edge, 0.77), wing(j, edge, 0.77), 0.14, steel)
        b.beam(wing(i, edge), wing(i, edge, 0.77), 0.095, dark)
        const toe = (k: number) => {
          const a = wing(k, edge * 3.3)
          a[1] = groundAt(a[0], a[2]) - 0.25
          return a
        }
        b.quad(wing(i, edge, -0.72), wing(j, edge, -0.72), toe(j), toe(i), '#667d41')
      }
    }
  }
  for (const mesh of flush('Aremberg').children) mesh.name = 'scenery-bridge'
}

// The circuit itself crosses the highway at these two bridges. Parapets
// run along the deck outside the Armco and follow both grade and crossfall.
function parapets({ b, sample }: Valley, center: number, color: string) {
  for (const side of [-1, 1]) {
    const edge = (s: number, h: number, d = 9.62): XYZ => {
      const pt = sample(s, d * side)
      return [pt.x, pt.height + h, pt.z]
    }
    for (let i = -7; i < 7; i++) {
      const s = center + 2.4 * i,
        t = s + 2.4
      b.quad(edge(s, -2.5), edge(t, -2.5), edge(t, 1.18), edge(s, 1.18), i % 2 ? stone : concrete)
      b.quad(edge(s, 1.18), edge(s, 1.18, 10.01), edge(t, 1.18, 10.01), edge(t, 1.18), white)
      for (const h of [1.55, 2.12])
        b.quad(edge(s, h), edge(t, h), edge(t, h + 0.106), edge(s, h + 0.106), color)
      b.beam(edge(s, 1.18), edge(s, 2.13), 0.105, color)
      if (!(i % 3)) b.beam(edge(s, 1.87, 9.55), edge(s, 2.04, 9.55), 0.12, '#fbf2c0')
    }
    b.beam(edge(center + 16.8, 1.18), edge(center + 16.8, 2.13), 0.105, color)
  }
}

// Centres in metres right/forward of the 8050 m station, then clockwise
// ridge angle, width, depth, storeys, render colour, and roof. Derived from
// the RLP DOP20 roof footprints. Heights and façades are artistic estimates.
const village = [
  [-26, -7, -5, 11, 15, 2, white, slate],
  [-37, 43, -40, 13.5, 26, 3, '#dfdfdb', null],
  [-63, 29, 50, 13, 34, 3, white, slate],
  [-84, 55, 67, 17, 22, 2, '#d8d6cc', null],
  [-60, 82, 61, 10, 21, 2, '#f6e2be', tile],
  [-72, 94, 50, 10, 20, 2, '#e1e5da', slate],
  [-131, 31, -51, 29, 66, 2, '#b9c0c6', slate],
  [-162, -17, -67, 27, 46, 2, '#bebfb9', null],
  [-104, -38, -71, 13, 18, 2, '#e3decf', slate],
  [-80, -52, -67, 14, 21, 2, white, slate],
  [30, -48, 33, 11, 30, 2, '#f0e6d2', null],
  [48, -82, 53, 18, 23, 2, '#ecdbb8', slate],
  [80, -45, -39, 15, 30, 2, '#dedbd7', slate],
  [100, -72, -46, 15, 20, 2, '#d3d0cc', null],
  [16, -110, -49, 14, 20, 2, white, slate],
  [32, -124, -38, 11, 15, 1, '#dfd0bc', slate],
  [78, -110, 46, 13, 20, 2, '#e2e0d7', null],
  [-95, 131, -32, 15, 23, 2, '#d4cec5', slate],
  [-68, 137, 0, 15, 13, 2, white, slate],
] as const

function buildings({ b, site, atlas, groundAt, label }: Valley) {
  const windows = solid(atlas instanceof THREE.MeshBasicMaterial ? (atlas.map ?? undefined) : undefined)
  windows.name = 'city-facade'
  const { p: origin, angle, level } = site(8050)
  for (const [i, [right, forward, yaw, w, l, floors, paint, roof]] of village.entries()) {
    const r = (yaw * Math.PI) / 180,
      si = Math.sin(r),
      co = Math.cos(r)
    const p: Local = (x, y, z) => origin(right + x * co + z * si, y, forward + z * co - x * si)
    const a = w / 2,
      d = l / 2
    // Keep a level sill on the uphill side. On the falling side the
    // foundation continues down the slope, below the visible plaster.
    let foot = -Infinity
    for (const u of [-a, 0, a]) {
      for (const v of [-d, 0, d]) {
        const [x, , z] = p(u, 0, v)
        foot = Math.max(foot, groundAt(x, z) - level - 0.26)
      }
    }
    const draw = (x: number, y: number, z: number, w: number, h: number, l: number, color: string) =>
      b.box(p(x, foot + y, z), w, h, l, color, angle + r)
    const at: Local = (x, y, z) => p(x, y + foot, z)
    const trim = (x: number, y: number, z: number, w: number, h: number, color: string) =>
      b.quad(
        at(x - w / 2, y, z),
        at(x + w / 2, y, z),
        at(x + w / 2, y + h, z),
        at(x - w / 2, y + h, z),
        color,
      )
    const h = floors * 3.22
    const hotel = i === 1 || i === 2
    const near = hotel || i === 0 || i === 10
    const timber = i === 0 || i === 4 || i === 9 || i === 11
    draw(0, (h - 7) / 2, 0, w, h + 7, l, paint)
    draw(0, -2.2, 0, w + 0.11, 5.34, l + 0.11, '#837f78')
    const pane = (left: XYZ, right: XYZ, j: number, height = 1.73) => {
      const u = ((j + 5 * i) % 6) / 6
      b.quad(
        left,
        right,
        [right[0], right[1] + height, right[2]],
        [left[0], left[1] + height, left[2]],
        '#ffffff',
        windows,
        u + 0.003,
        0.003,
        u + 0.163,
        0.247,
      )
    }
    for (const side of [-1, 1]) {
      const g = side * (d + 0.07)
      const wall = side * (a + 0.07)
      for (let floor = 0; floor < floors; floor++) {
        const y = floor * 3.22 + 0.76
        const n = Math.min(12, Math.floor(l / 3.4))
        for (let j = 0; j < n; j++) {
          const f = l * ((j + 0.5) / n - 0.5)
          const width = hotel ? 1.31 : 0.86
          pane(at(wall, y, f - width), at(wall, y, f + width), j + 2 * floor, hotel ? 2.14 : 1.72)
        }
        for (let j = 1; j <= 3; j++) {
          const x = w * (j / 4 - 0.5)
          const size = hotel ? 1.34 : 0.79
          const door = floor === 0 && j === 2
          if (door) {
            trim(x, 0, g, 2, 2.63, '#49433d')
            pane(at(x - 0.68, 0.69, g + side * 0.095), at(x + 0.68, 0.69, g + side * 0.095), i + 4, 1.57)
          } else {
            pane(at(x - size, y, g), at(x + size, y, g), j + floor)
            if (timber) {
              for (const a of [-1, 1]) trim(x + a * 1.05, y, g, 0.39, 1.74, '#485f53')
              trim(x, y - 0.14, g, 1.95, 0.13, concrete)
            }
          }
        }
      }
      if (roof) {
        const peak = h + Math.min(4.16, a * 0.66)
        const eave = (s: number, f: number) => at(s * (a + 0.58), h - 0.36, f * (d + 0.53))
        const ridge = (f: number) => at(0, peak, f * (d + 0.53))
        const top = at(0, peak, d * side)
        b.quad(at(-a, h, d * side), at(a, h, d * side), top, top, timber ? '#684a36' : lit(paint, 0.79))
        pane(at(-0.69, h + 0.1, g), at(0.69, h + 0.1, g), i, 1.39)
        b.quad(eave(side, -1), eave(side, 1), ridge(1), ridge(-1), lit(roof, side === 1 ? 1.12 : 0.82))
        b.beam(eave(side, -1), eave(side, 1), 0.19, dark)
        if (near || timber) {
          b.beam(eave(-1, side), ridge(side), 0.18, dark)
          b.beam(eave(1, side), ridge(side), 0.18, dark)
        }
        if (side === 1) {
          b.beam(ridge(-1), ridge(1), 0.15, roof)
          draw(1.33, peak - 0.43, d * 0.59, 0.86, 2.81, 0.85, '#a09484')
          draw(1.33, peak + 1, d * 0.59, 1, 0.14, 1, dark)
        }
      } else if (side === 1) {
        draw(0, h + 0.13, 0, w + 0.77, 0.3, l + 0.77, '#5d6266')
        draw(0, h + 0.36, 0, w + 1, 0.16, l + 1, stone)
        draw(-1, h + 0.81, d * 0.34, 2, 0.86, 4, steel)
      }
    }
    if (timber) {
      draw(0, 3.19, 0, w + 0.23, 0.16, l + 0.23, '#674b3b')
      draw(0, h - 0.22, 0, w + 0.26, 0.54, l + 0.26, '#5d4636')
    }
    if (near) {
      const side = right < 0 ? 1 : -1
      draw(0, -2.97, 0, w + 2.4, 6, l + 2.36, stone)
      for (const end of [-1, 1]) {
        const [x, y, z] = at(0, 0, end * (d + 3.6))
        const rise = Math.max(0, y - groundAt(x, z))
        const steps = Math.min(9, Math.ceil(rise / 0.18))
        for (let j = 0; j < steps; j++)
          draw(
            0,
            -2.7 - (rise * j) / steps,
            end * (d + 1.31 + j * 0.32),
            3.25,
            5.4,
            0.33,
            j % 2 ? concrete : stone,
          )
      }
      // Cantilevered balconies on the track-facing façades.
      for (let floor = 1; floor < floors; floor++) {
        const y = floor * 3.22
        const edge = side * (a + 1.68)
        draw(side * (a + 0.82), y, 0, 1.81, 0.2, l - 0.83, white)
        draw(edge, y + 0.58, 0, 0.11, 0.81, l - 0.85, hotel ? '#618190' : '#604c3d')
        draw(edge, y + 1.13, 0, 0.12, 0.085, l - 0.77, dark)
        for (let f = 1 - d; f < d; f += 2.25) {
          const face = edge + 0.069 * side
          b.quad(
            at(face, y, f),
            at(face, y, f + 0.094),
            at(face, y + 1.15, f + 0.094),
            at(face, y + 1.15, f),
            dark,
          )
        }
      }
      if (i === 1) {
        const z = -d - 0.12
        // The hotel wing at the foot of Ex-Mühle has glass-fronted
        // galleries. Shade the recessed doors beneath each concrete slab.
        for (const y of [3.22, 6.44, 9.66]) {
          draw(0, y, z - 0.72, w + 0.84, 0.26, 1.87, white)
          draw(0, y - 0.24, z - 0.68, w + 0.14, 0.25, 1.65, dark)
          if (y > 9) continue
          draw(0, y + 1.12, z - 1.58, w + 0.56, 0.085, 0.08, dark)
          for (let j = -4; j <= 4; j++) {
            const x = j * 1.55
            trim(x, y + 0.17, z - 1.52, 1.5, 0.86, '#7593a4')
            trim(x + 0.775, y, z - 1.58, 0.065, 1.13, dark)
          }
        }
        for (const side of [-1, 1]) draw(side * (a - 0.13), 4, z - 1.21, 0.42, 11.5, 0.72, white)
        draw(0, h + 1, z, 10.7, 1.98, 0.22, dark)
        label(5, at(-5.28, h + 0.09, z - 0.13), at(5.28, h + 0.09, z - 0.13), 1.86)
      }
    }
  }
}

// The side roads disappear into the cut on either side of the race deck.
// Keep the closed rescue access outside the permanent crash barrier.
function streets({ b, site, groundAt }: Valley) {
  const { p, angle } = site(8050)
  const point = (x: number, z: number, h = 0): XYZ => {
    const v = p(x, 0, z)
    v[1] = groundAt(v[0], v[2]) + h
    return v
  }
  function lane(points: number[][], width: number, gate = false) {
    for (let i = 1; i < points.length; i++) {
      const [x, z] = points[i - 1]
      const dx = points[i][0] - x,
        dz = points[i][1] - z
      const length = Math.hypot(dx, dz)
      const steps = Math.ceil(length / 4)
      const q = (k: number, d: number, h = 0.1) => {
        const t = k / steps
        return point(x + dx * t + (d * dz) / length, z + dz * t - (d * dx) / length, h)
      }
      for (let k = 0; k < steps; k++) {
        for (const side of [-1, 1]) {
          const d = (side * width) / 2
          b.quad(q(k, 0), q(k, d), q(k + 1, d), q(k + 1, 0), gate ? '#8b8c88' : '#626367')
          b.quad(q(k, d), q(k, d + side * 0.76), q(k + 1, d + side * 0.76), q(k + 1, d), concrete)
        }
        if (!gate && k % 2 === 0)
          b.quad(q(k, -0.1, 0.14), q(k, 0.1, 0.14), q(k + 1, 0.1, 0.14), q(k + 1, -0.1, 0.14), white)
      }
    }
  }
  lane(
    [
      [-183, 181],
      [-121, 95],
      [-104, 63],
      [-92, 25],
      [-80, -5],
      [-45, -50],
      [-32, -59],
    ],
    7.2,
  )
  lane(
    [
      [-2, -77],
      [28, -98],
      [66, -134],
      [86, -180],
    ],
    7.2,
  )
  lane(
    [
      [12, 10],
      [34, -11],
      [26, -22],
      [5, -72],
    ],
    5,
    true,
  )
  const arm = (d: number, h = 0) => point(17 + d, 5 + d, h)
  for (const side of [-1, 1]) {
    const d = side * 2.12
    b.beam(arm(d, -0.3), arm(d, 1.48), 0.34, side === 1 ? '#cc4027' : dark)
    b.beam(arm(d, 1.48), arm(d, 1.63), 0.3, '#fac059')
  }
  for (let i = -5; i < 5; i++)
    b.beam(arm(i * 0.42, 1.27), arm((i + 1) * 0.42, 1.27), 0.18, i % 2 ? white : '#cf3536')
  for (const [x, z] of [
    [14, 4],
    [16, -36],
    [-28, -23],
    [-45, 6],
    [-52, -32],
    [41, -104],
  ]) {
    b.beam(point(x, z, -0.5), point(x, z, 6.8), 0.13, steel)
    b.beam(point(x, z, 6.8), point(x + 0.9, z, 7.12), 0.116, steel)
    b.box(point(x + 0.95, z, 7.1), 0.97, 0.22, 0.44, dark, angle)
    b.box(point(x + 0.95, z, 6.96), 0.81, 0.11, 0.39, lit('#ffe6a0', 3), angle)
  }
}

export function addValley(valley: Valley) {
  parapets(valley, 1866, '#4a7580')
  valley.flush('Quiddelbacher Höhe')
  aremberg(valley)
  parapets(valley, 7984, '#297281')
  buildings(valley)
  streets(valley)
  valley.flush('Breidscheid')
}
