import * as THREE from 'three'
import { type Circuit, gantryDistances, type Point, type Sample } from '../game/circuit.ts'
import { forestBands, ringCanopy } from '../game/nordschleife-data.ts'
import { classicVenue } from './classic-scenery.ts'
import { spectators, terrace } from './crowd.ts'
import { type FlagFabric, flagFabric, homeFlag } from './flags.ts'
import { treeBelt } from './gp-grounds.ts'
import { type Batch, batch, lit, paintTexture, seeded, solid, type XYZ } from './graphics.ts'
import { type Stand, venueLayout } from './grounds.ts'
import { circuitColours, originalScenery } from './original-scenery.ts'
import { addRingVenue, t13Board } from './ring-venue.ts'
import { place, roadPanels, trackPoint } from './road.ts'
import { addSpeedway } from './skywing.ts'
import type { Surfaces } from './surfaces.ts'

function board(title: string, accent: string, background: string, start = false, station?: string) {
  return solid(
    paintTexture(2048, 256, (ctx) => {
      const w = 2048
      ctx.fillStyle = background
      ctx.fillRect(0, 0, w, 256)
      for (const side of [0, 1]) {
        ctx.save()
        if (side) {
          ctx.translate(w, 0)
          ctx.scale(-1, 1)
        }
        ctx.transform(1, 0, station ? -0.22 : -0.42, 1, 0, 0)
        ctx.fillStyle = accent
        if (station) {
          ctx.fillRect(0, 0, 549, 256)
          ctx.fillRect(564, 0, 11, 256)
        } else {
          ctx.fillRect(0, 0, 260, 256)
          for (let i = 0; i < 3; i++) {
            ctx.fillRect(291 + i * 74, 0, 52 - i * 12, 256)
          }
        }
        if (start) {
          for (let i = 0; i < (station ? 3 : 5); i++) {
            for (let j = 0; j < 5; j++) {
              if ((i + j) % 2 === 0) {
                ctx.fillStyle = '#ffffff'
                ctx.fillRect((station ? 587 : 487) + i * 52, j * 52, 52, 52)
              }
            }
          }
        }
        ctx.restore()
      }
      if (station) {
        ctx.fillStyle = background
        ctx.textAlign = 'center'
        ctx.font = 'italic 900 123px Barlow, sans-serif'
        for (const x of [256, w - 264]) ctx.fillText(station, x, 173, 444)
      }
      ctx.fillStyle = background === '#ffcf16' ? '#161d28' : '#fff'
      ctx.font = 'italic 900 187px Barlow, sans-serif'
      ctx.textAlign = 'center'
      ctx.letterSpacing = start ? '10px' : '4px'
      ctx.fillText(title, 1016, 195, start ? 540 : 1024)
      ctx.fillStyle = '#ffffff15'
      ctx.fillRect(0, 0, 2048, 109)
      ctx.fillStyle = '#141b2626'
      ctx.fillRect(0, 242, 2048, 14)
    }),
  )
}

function createBrands(circuit: Circuit) {
  const districtName = circuitColours(circuit)
  return [
    board('APEX', '#ffcb12', '#131927'),
    districtName
      ? board(districtName.station, districtName.accent, districtName.wall)
      : board('VECTOR', '#eb2344', '#151e33'),
    board('STRADA', '#191e2a', '#ffcf16'),
    board('PULSE', '#fff', '#1168df'),
    board('APEX DUEL', '#131721', '#fa342c'),
  ]
}

function sideBanner(
  b: Batch,
  pt: Sample,
  x: number,
  side: number,
  y: number,
  w: number,
  h: number,
  map: THREE.Material,
) {
  const e = (dx: number, dy: number) => place(pt, x, y + dy, dx * side)
  b.quad(e(w / 2, 0), e(-w / 2, 0), e(-w / 2, h), e(w / 2, h), '#ffffff', map)
}

// A tangent eight metres wide cuts through the rail on a bend. Use the
// road panel boundaries and carry the same texture across all its pieces.
function railBanner(b: Batch, c: Circuit, s: number, side: number, map: THREE.Material) {
  if (c.series !== 'f1' && !c.banking) {
    sideBanner(b, c.at(s), side * (c.wall - 0.04), side, 0.12, 8, 0.91, map)
    return
  }
  const step = c.length / roadPanels(c)
  const start = s - 4,
    end = s + 4
  const point = (d: number) => trackPoint(c, d, side * (c.vergeAt(d, side).wall - 0.04), 0.12)
  const upper = ([x, y, z]: XYZ): XYZ => [x, y + 0.91, z]
  const u = (d: number) => 0.5 - (side * (d - s)) / 8
  let a = point(start),
    from = start
  for (let i = Math.floor(start / step) + 1; from < end; i++) {
    const to = Math.min(i * step, end)
    const next = point(to)
    b.quad(a, next, upper(next), upper(a), '#ffffff', map, u(from), 0, u(to), 1)
    from = to
    a = next
  }
}

type Materials = ReturnType<typeof createBrands>

function addStand(
  b: Batch,
  { point: pt, depth, bays: n }: Stand,
  side: number,
  brands: Materials,
  crowd: ReturnType<typeof spectators>,
) {
  const p = (d: number, y: number, s: number) => place(pt, side * d, y, s)
  const angle = Math.atan2(pt.tx, -pt.tz)
  const { bay: w, rows, tread, rise, edge, floor } = terrace
  const end = (n * w) / 2
  const pale = '#f1f4f8',
    steel = '#9eaab2'
  b.box(p(23, (floor - depth) / 2, 0), 16.4, floor + depth, end * 2, '#b4b9bc', angle)
  b.box(p(30, 6, 0), 2.4, 11.8, end * 2, '#3c485b', angle)
  crowd.fill(pt, side, n)
  const top = edge + rows * tread
  for (let row = 0; row < rows; row++) {
    const back = edge + (row + 1) * tread
    const y = floor + row * rise
    if (row) {
      b.quad(
        p(back - tread, y - rise, -end),
        p(back - tread, y - rise, end),
        p(back - tread, y, end),
        p(back - tread, y, -end),
        '#39465d',
      )
      b.quad(
        p(back - tread, y, -end),
        p(back - tread, y, end),
        p(back, y, end),
        p(back, y, -end),
        '#657083',
      )
    }
    for (let i = 0; i < n; i++) {
      const aisle = i * w - end
      const low = aisle + 0.49,
        high = aisle + w - 0.49
      b.quad(
        p(back - 0.23, y, low),
        p(back - 0.23, y, high),
        p(back - 0.23, y + 0.21, high),
        p(back - 0.23, y + 0.21, low),
        '#233348',
      )
      b.box(
        p(back - 0.32, y + 0.29, aisle + w * 0.5),
        0.44,
        0.16,
        w - 0.98,
        row % 3 === 0 ? '#133c71' : '#1e497f',
        angle,
      )
      if (!i || !row) continue
      for (let j = 1; j < 3; j++) {
        const d = back - tread - (tread * (3 - j)) / 3
        const h = y - (rise * (3 - j)) / 3
        const a = aisle - 0.5,
          c = aisle + 0.5
        b.quad(p(d, h - rise / 3, a), p(d, h - rise / 3, c), p(d, h, c), p(d, h, a), '#758090')
        b.quad(p(d, h, a), p(d, h, c), p(d + tread / 3, h, c), p(d + tread / 3, h, a), '#e0e3de')
      }
    }
  }
  const landing = floor + (rows - 1) * rise
  b.quad(
    p(top, landing, -end),
    p(top, landing, end),
    p(28.86, landing, end),
    p(28.86, landing, -end),
    '#606f80',
  )
  for (const f of [-end, end]) {
    b.quad(p(edge, 2.6, f), p(29, 2.6, f), p(29, 9, f), p(top, 9, f), '#7f8997')
    b.beam(p(edge, floor + 0.97, f), p(top, 9.68, f), 0.082, pale)
  }
  b.beam(p(14.94, 3.63, -end), p(14.94, 3.63, end), 0.095, pale)
  b.beam(p(14.94, 3.15, -end), p(14.94, 3.15, end), 0.052, steel)
  for (let i = 0; i <= n; i++) {
    const s = i * w - end
    for (let j = 0; j < (i === n ? 1 : 3); j++)
      b.beam(p(14.94, 2.67, s + 3 * j), p(14.94, 3.69, s + 3 * j), 0.072, steel)
    if (i % 2 === 0 && i !== 0 && i !== n) b.beam(p(edge, floor + 0.97, s), p(top, 9.68, s), 0.074, pale)
    else if (i !== 0 && i !== n) continue
    for (let r = 0; r < rows; r += 3) {
      const d = edge + (r + 0.65) * tread
      b.beam(p(d, floor + r * rise, s), p(d, floor + r * rise + 1.29, s), 0.063, steel)
    }
  }
  const fascia = (s: number) => p(13.8, 14.7, s)
  for (let i = 0; i < n; i++) {
    const s = i * w - end
    const t = s + w
    b.box(p(28.3, 7.3, s), 0.36, 14.9, 0.36, '#c6cbd0', angle)
    b.beam(p(28.3, 12, s), p(15.2, 14.49, s), 0.21, pale)
    b.beam(p(28.3, 14.65, s), p(32.1, 12.2, s), 0.23, steel)
    b.beam(p(28.3, 14.65, s), p(21.4, 13.42, s), 0.15, steel)
    b.quad(p(32, 12.2, s), p(32, 12.2, t), fascia(t), fascia(s), '#667288')
    b.beam(p(32, 12.1, s), fascia(s), 0.27, '#949fb0')
    for (let j = 1; j < 4; j++) {
      b.beam(p(32, 12.09, s + (j * w) / 4), p(13.84, 14.61, s + (j * w) / 4), 0.1, '#99a4b3')
    }
    for (const d of [17.4, 24.8]) {
      const y = 14.55 - 0.138 * (d - 13.8)
      b.beam(p(d, y, s), p(d, y, t), 0.14, '#c6cfd8')
      // Leave enough headroom in the baked linear colour for the strip
      // lights to remain visible when the scenery switches to moonlight.
      b.beam(p(d, y - 0.08, s + 0.38), p(d, y - 0.08, t - 0.38), 0.078, lit('#fffcdf', 5.2))
    }
    b.quad(fascia(s), fascia(t), p(13.8, 15.29, t), p(13.8, 15.29, s), i % 4 === 1 ? '#ffcf11' : pale)
    b.quad(p(32, 12.25, s), p(32, 12.25, t), p(13.8, 15.29, t), p(13.8, 15.29, s), '#f9ffff')
    b.quad(p(14.15, 13.86, s), p(14.15, 13.86, t), p(14, 14.7, t), p(14, 14.7, s), '#2c3746')
    b.beam(p(14, 13.91, s), p(14, 14.67, t), 0.067, pale)
    b.beam(p(14, 14.67, s), p(14, 13.91, t), 0.067, pale)
    b.beam(p(14, 13.91, s), p(14, 13.91, t), 0.098, steel)
    sideBanner(
      b,
      { ...pt, x: p(0, 0, s + w / 2)[0], z: p(0, 0, s + w / 2)[2] },
      14.65 * side,
      side,
      1.24,
      w,
      1.27,
      brands[Math.floor(i / 3) % brands.length],
    )
  }
}

function pitLane(b: Batch, brands: Materials, depth = 0) {
  const white = '#e5ebed',
    dark = '#152033',
    glass = '#355779'
  const zMin = -61
  const count = 17
  b.box([24, 3.6 - depth / 2, 8], 14, 7.34 + depth, 138, '#ccd4d9')
  for (let i = 0; i < count; i++) {
    const z = zMin + i * 8 + 4
    b.box([16.98, 2.08 - depth / 2, z], 0.22, 4.17 + depth, 7.44, dark)
    b.box([16.8, 4.32, z], 0.7, 0.44, 8, i % 4 < 2 ? '#ef352e' : '#095dcb')
    for (let j = 0; j < 3; j++) {
      b.box([16.7, 5.74, z - 2.6 + j * 2.6], 0.65, 2.1, 2.51, glass)
    }
    b.box([17, 6.88, z], 2, 0.4, 8, white)
    b.box([17, 7.46, z], 2, 1.14, 8, dark)
    sideBanner(b, { x: 0, z, tx: 0, tz: -1, bend: 0 }, 15.95, 1, 6.96, 8, 1.08, brands[1 + (i % 4)])
    if (i % 2 === 0) {
      b.beam([21, 7.98, z], [18, 10.44, z], 0.21, white)
      b.beam([21, 7.98, z], [23, 10.08, z], 0.17, white)
      b.quad(
        [15, 10.9, z - 7.8],
        [15, 10.9, z + 7.8],
        [26, 9.28, z + 7.8],
        [26, 9.28, z - 7.8],
        '#627284',
      )
      b.box([15, 10.96, z], 0.25, 0.45, 15.6, white)
    }
  }
  for (let i = 0; i < 5; i++) {
    const y = 8 + i * 2.75
    const x = 24.55
    b.box([x, y, -39], 12.8, 2.7, 15.4, i === 1 ? '#374860' : '#243854')
    b.box([x, y + 0.26, -39], 13, 1, 15.6, '#5387ac')
    for (let v = -6; v <= 6; v += 2) {
      b.box([x + v, y, -31.13], 0.12, 2.75, 0.18, '#131d2e')
      b.box([x - 6.51, y, -39 + v], 0.16, 2.75, 0.12, '#131d2e')
    }
    b.box([x, y - 1.1, -39], 14.8, 0.39, 17, i === 4 ? '#ee292d' : white)
  }
  b.box([24, 20.43, -39], 16, 0.9, 17.5, white)
  b.box([24, 21.22, -39], 13, 0.94, 14, dark)
  b.box([24, 23.9, -40], 0.24, 6.7, 0.24, white)
  for (let i = 0; i < 4; i++) b.box([20 + i * 2.8, 22.1, -35], 0.1, 2.9, 0.1, dark)
}

function flag(
  b: Batch,
  p: XYZ,
  color: string,
  height: number,
  span: number,
  host?: FlagFabric,
  heading = 0,
) {
  const [x, y, z] = p
  // The signed span keeps the cloth on the track side of the pole, clear
  // of the terrace even when a straight runs across the world X axis.
  const co = Math.cos(heading),
    si = Math.sin(heading)
  b.box([x, y + height / 2, z], 0.078, height, 0.078, '#f0f1ec')
  function point(i: number, v: number): XYZ {
    const u = (span * i) / 6,
      fold = 0.26 * Math.sin(i * 1.25)
    return [
      x + co * u - si * fold,
      y +
        height -
        0.04 +
        Math.sin(i * 1.14) * 0.1 -
        v * Math.abs(span) * (host ? 1 / host.aspect : 0.61),
      z + si * u + co * fold,
    ]
  }
  for (let i = 0; i < 6; i++) {
    b.quad(
      point(i, 0),
      point(i + 1, 0),
      point(i + 1, 1),
      point(i, 1),
      lit(host ? '#ffffff' : color, 1 + Math.sin(i) * 0.24),
      host?.material,
      i / 6,
      1,
      (i + 1) / 6,
      0,
    )
    if (!host && (i === 1 || i === 3)) {
      const patch = (u: number, v: number): XYZ => {
        const pt = point(u, v)
        pt[0] -= si * 0.035
        pt[2] += co * 0.035
        return pt
      }
      b.quad(
        patch(i + 0.5, 0.23),
        patch(i + 1, 0.23),
        patch(i + 0.45, 0.77),
        patch(i - 0.05, 0.77),
        '#ffffff',
      )
    }
  }
}

function gantryFrame(circuit: Circuit, distance: number) {
  const pt = circuit.at(distance)
  // The lenses and fascia share a rigid, level frame, even on a banked hill.
  if (circuit.banking) {
    // Keep the fascia horizontal and measure clearance from the high rail.
    pt.height += circuit.wall * Math.abs(pt.bank ?? 0)
    pt.grade = 0
    pt.bank = 0
  }
  if (circuit.series === 'f1') pt.bank = 0
  if (circuit.series === 'ring' || circuit.series === 'f1') pt.grade = 0
  return pt
}

function gantry(
  b: Batch,
  circuit: Circuit,
  distance: number,
  mat: Surfaces,
  map: THREE.Material,
  start: boolean,
) {
  const pt = gantryFrame(circuit, distance)
  const angle = Math.atan2(pt.tx, -pt.tz)
  const p = (x: number, y: number, s = 0) => place(pt, x, y, s)
  const box = (x: number, y: number, s: number, w: number, h: number, d: number, color: string) =>
    b.box(p(x, y, s), w, h, d, color, angle)
  const left = circuit.vergeAt(distance, -1).wall
  const right = circuit.vergeAt(distance, 1).wall
  const centre = (right - left) * 0.5
  const w = (right + left) * 0.5 + 0.94,
    h = start ? 5.82 : 5.38
  for (const side of [-1, 1]) {
    const x = side * ((side < 0 ? left : right) + 0.6)
    for (const d of [-0.7, 0.7]) {
      const [px, level, pz] = p(x, 0, d)
      const bottom = Math.min(-0.1, circuit.groundAt(px, pz) - level - 0.18)
      box(x, (8 + bottom) / 2, d, 0.38, 8 - bottom, 0.32, '#98a2ac')
      box(x - side * 0.26, (7.94 + bottom) / 2, d, 0.12, 7.94 - bottom, 0.12, '#f8f6f2')
    }
    for (let i = 0; i < 7; i++) {
      b.beam(p(x, i, -0.72), p(x, i + 1, 0.72), 0.135, '#a2aab0')
      b.beam(p(x, i, 0.72), p(x, i + 1, -0.72), 0.135, '#a2aab0')
    }
  }
  box(centre, h + 1.23, 0, 2 * w, 2.63, 1.6, '#171c27')
  box(centre, h + 2.64, 0, 2 * w + 0.14, 0.1, 1.8, '#c5cad0')
  box(centre, h - 0.1, -0.68, 2 * w, 0.16, 0.29, '#99a1ac')
  b.quad(
    p(centre - w, h, -0.91),
    p(centre + w, h, -0.91),
    p(centre + w, h + 2.5, -0.91),
    p(centre - w, h + 2.5, -0.91),
    '#fff',
    map,
  )
  if (start) {
    b.quad(p(w, h, 0.91), p(-w, h, 0.91), p(-w, h + 2.5, 0.91), p(w, h + 2.5, 0.91), '#fff', map)
    box(0, h - 0.68, -0.54, 4.64, 1.4, 0.66, '#171a23')
    for (let i = 0; i < 5; i++) box((i - 2) * 0.86, h - 0.68, -0.96, 0.75, 1.42, 0.4, '#090e15')
    const trusses = Math.round(2 * w) - 2
    for (let i = 0; i < trusses; i++) {
      const x = -trusses / 2 + i
      b.beam(p(x, h + 2.65, -0.46), p(x + 1, h + 3.12, -0.46), 0.055, '#b5bdc6')
      b.beam(p(x, h + 3.12, -0.46), p(x + 1, h + 2.65, -0.46), 0.055, '#b5bdc6')
    }
    box(0, h + 3.14, -0.46, trusses + 0.5, 0.073, 0.073, '#626772')
  }
  const edge = circuit.wall - 0.05
  if (circuit.series === 'f1') {
    // Camber stops at the asphalt edges. A single quad spanning both
    // shoulders would cut through the surface on the high side.
    const edgePoints = (s: number) => {
      const p = circuit.at(s)
      const half = p.halfWidth ?? edge
      const a = circuit.vergeAt(s, -1).wall - 0.05
      const b = circuit.vergeAt(s, 1).wall - 0.05
      return [-a, -half, half, b].map((d) => place(p, d, 0.034))
    }
    const near = edgePoints(distance + 2.3),
      far = edgePoints(distance + 5.08)
    for (let i = 0; i < 3; i++) b.quad(near[i], near[i + 1], far[i + 1], far[i], '#152338', mat.shadow)
    return
  }
  // Follow the twist of the road through a banking transition.
  const strips = circuit.banking ? 8 : 1
  for (let i = 0; i < strips; i++) {
    const left = edge * ((2 * i) / strips - 1)
    const right = edge * ((2 * (i + 1)) / strips - 1)
    b.quad(
      trackPoint(circuit, distance + 2.3, left, 0.034),
      trackPoint(circuit, distance + 2.3, right, 0.034),
      trackPoint(circuit, distance + 5.08, right, 0.034),
      trackPoint(circuit, distance + 5.08, left, 0.034),
      '#152338',
      mat.shadow,
    )
  }
}

function startLights(parent: THREE.Group, pt: Sample) {
  const off = new THREE.MeshBasicMaterial({ color: '#3e2025' })
  const red = new THREE.MeshBasicMaterial({ color: '#ff1414' })
  const green = new THREE.MeshBasicMaterial({ color: '#53ff69' })
  const disks: THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>[] = []
  const lens = new THREE.CircleGeometry(0.244, 24)
  for (let i = 0; i < 5; i++) {
    for (let n = 0; n < 2; n++) {
      const m = new THREE.Mesh(lens, off)
      m.position.fromArray(place(pt, (i - 2) * 0.86, 5.44 - n * 0.608, -1.17))
      m.rotation.y = -Math.atan2(pt.tx, -pt.tz)
      parent.add(m)
      disks.push(m)
    }
  }
  return (state: number) => {
    for (const [i, disk] of disks.entries()) {
      disk.material = state === 6 ? green : i < state * 2 ? red : off
    }
  }
}

function observationWheel(parent: THREE.Group, mat: Surfaces, centre: Point) {
  const b = batch(mat.base)
  const wheel = new THREE.Group()
  const color = '#eeeae4',
    red = '#e94144'
  const radius = 20.2
  const n = 32
  function pt(i: number, r: number, z = 0): XYZ {
    const angle = (i * Math.PI * 2) / n
    return [r * Math.sin(angle), r * Math.cos(angle), z]
  }
  for (let i = 0; i < n; i++) {
    for (const z of [-1.06, 1.06]) {
      b.beam(pt(i, radius, z), pt(i + 1, radius, z), 0.24, color)
      b.beam(pt(i, radius - 2.3, z), pt(i + 1, radius - 2.3, z), 0.16, red)
      b.beam(pt(i, radius, z), pt(i + 1, radius - 2.3, z), 0.14, color)
      b.beam(pt(i, radius - 2.3, z), pt(i + 1, radius, z), 0.14, color)
      b.beam(pt(i, radius, z), pt(i, 0.65, z), i % 2 === 0 ? 0.11 : 0.065, i % 4 === 0 ? red : color)
    }
    b.box(pt(i, radius + 0.5), 1.36, 1.54, 2.85, [red, '#ffd224', '#20a9e2', red][i % 4])
    b.box(pt(i, radius + 0.56), 1.39, 0.73, 2.9, '#243c52')
  }
  b.box([0, 0, 0], 3.48, 3.48, 4.43, red)
  b.addTo(wheel)
  wheel.position.set(centre.x, 24, centre.z)
  wheel.rotation.y = 0.47
  parent.add(wheel)
  const legs = new THREE.Group()
  for (const s of [-1, 1]) {
    b.beam([s * 10, -24.4, 4], [0, 0, 2.2], 1.02, color)
    b.beam([s * 10, -24.4, -4], [0, 0, -2.2], 1.02, color)
  }
  b.addTo(legs)
  legs.position.copy(wheel.position)
  legs.rotation.y = wheel.rotation.y
  parent.add(legs)
  return wheel
}

function treeLine(
  parent: THREE.Group,
  circuit: Circuit,
  map: THREE.Texture,
  canPlant: ReturnType<typeof venueLayout>['canPlant'],
) {
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 4
  // A hard cutout avoids bright sample-coverage fringes along dark treetops.
  const foliage = solid(map, { alphaTest: 0.52 })
  foliage.name = 'canopy'
  const shade = solid(
    paintTexture(128, 128, (ctx) => {
      const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
      gradient.addColorStop(0, '#111934bb')
      gradient.addColorStop(0.72, '#101b2b65')
      gradient.addColorStop(1, '#15213500')
      ctx.fillStyle = gradient
      ctx.fillRect(0, 0, 128, 128)
    }),
    { transparent: true, depthWrite: false, forceSinglePass: true },
  )
  const b = batch(foliage)
  const rand = seeded(89)
  const regions = [
    [10, 418],
    [427, 830],
    [840, 1432],
    [1447, 1758],
  ]
  const forest = circuit.series === 'ring'
  const gp = circuit.series === 'f1'
  const classic = classicVenue(circuit)
  const firs = classic?.site === 'gondola'
  const oval = classic?.site === 'speedway'
  const hillside = gp || !!classic
  const direction = (forest || gp || classic) && circuit.reversed ? -1 : 1
  const bands = forestBands.length - 1
  const field = (x: number, z: number): XYZ => [x, circuit.groundAt(x, z) + 0.018, z]
  function followsTerrain(a: XYZ, b: XYZ, t = 0.5) {
    const y = circuit.groundAt(a[0] * (1 - t) + b[0] * t, a[2] * (1 - t) + b[2] * t)
    return Math.abs(a[1] * (1 - t) + b[1] * t - y) < 0.06
  }
  function shadow(cx: number, cz: number, reach: number, depth: number) {
    const x = cx + depth * 0.48,
      z = cz - depth * 0.27
    const nearLeft = field(x - reach, z + depth),
      nearRight = field(x + reach, z + depth),
      farRight = field(x + reach, z - depth),
      farLeft = field(x - reach, z - depth)
    if (forest && Math.abs((nearLeft[1] + farRight[1]) * 0.5 - circuit.groundAt(x, z)) >= 0.12)
      return false
    // Check the rendered diagonal as well as each edge. Even if the centre
    // fits, an edge can hover well above a bank or a drainage channel.
    if (
      hillside &&
      (!followsTerrain(nearLeft, farRight) ||
        !followsTerrain(nearLeft, farRight, 0.25) ||
        !followsTerrain(nearLeft, farRight, 0.75) ||
        !followsTerrain(nearLeft, nearRight) ||
        !followsTerrain(nearRight, farRight) ||
        !followsTerrain(farRight, farLeft) ||
        !followsTerrain(farLeft, nearLeft))
    )
      return false
    b.quad(nearLeft, nearRight, farRight, farLeft, '#ffffff', shade)
    return true
  }
  let nextBatch = 180
  for (let s = 0; s < circuit.length; s += forest ? 4.5 + rand() * 3 : 6 + rand() * 4) {
    if (!forest && (s < 85 || s > circuit.length - 103)) continue
    const garden = circuit.theme === 'lake' && (s < 332 || s > circuit.length - 332)
    for (const side of [-1, 1]) {
      // Keep the infield open so drivers can see across the oval.
      if (oval && (side > 0 || rand() < 0.25)) continue
      const belt = gp && treeBelt(circuit.country, s, side)
      if (gp && !belt && (circuit.country === '奥地利' || circuit.country === '英国')) continue
      // Keep the Shanghai infield open. Distant planted rows are a
      // visual approximation. Monza keeps its close parkland canopy.
      const park = gp && circuit.country === '中国'
      // Vary the depths and colours of the tree line. Short, partly buried
      // saplings fill in the space below the mature crowns on the forest lap.
      const first = forest && rand() < 0.47 ? -1 : 0
      for (let i = first; i < (forest ? bands : oval ? 1 : 3); i++) {
        // The LiDAR canopy describes the land to either side of the
        // forward course. Keep the same gaps and skyline in reverse.
        const row = (side < 0 ? 0 : bands) + Math.max(0, i)
        const crown = forest ? Number.parseInt(ringCanopy[row][Math.floor(s / 12)], 36) : 0
        if (forest && (crown < 3 || (i < 0 && crown < 8))) continue
        const shrub = i < 0 || (garden && i === 1) || (forest && crown < 6)
        if (park && (i > 0 || rand() < 0.42)) continue
        const type = firs
          ? rand() < 0.81
            ? 0
            : 1
          : shrub || park
            ? rand() < 0.67
              ? 2
              : 0
            : Math.floor(rand() * 4)
        const [left, right] = regions[type]
        const h = belt
          ? belt[4] * (0.69 + i * 0.14 + 0.26 * rand())
          : park
            ? 6 + rand() * 5
            : shrub
              ? 2.8 + rand() * 3.7
              : forest
                ? crown * (0.88 + rand() * 0.24)
                : ((firs ? 11 : 8) + rand() * 7) * (1 + i * 0.24)
        const r = ((h * (right - left)) / 1774) * (shrub ? 1.45 : 1)
        let d: number
        if (belt) d = belt[2] + ((i + rand()) / 3) * (belt[3] - belt[2])
        else if (park) d = 75 + 38 * rand()
        else if (oval) d = 45 + 20 * rand()
        else if (garden && shrub) d = 31 + rand() * 8
        else if (i < 0) d = 14.35 + r + rand() * 4
        else if (forest)
          d = Math.max(12 + r, forestBands[i] + rand() * (forestBands[i + 1] - forestBands[i]))
        else d = 17 + rand() * 14 + 14 * i
        const loc = circuit.at(direction * (s + rand() * 7), direction * side * d)
        if (!canPlant(loc, r)) continue
        const level = circuit.groundAt(loc.x, loc.z)
        const root = level - (shrub ? h * 0.31 : forest || firs ? h * 0.045 : 0.29)
        const top = level + h - (shrub ? h * 0.31 : 0)
        const color = lit(firs ? '#99dbff' : forest ? '#b9d8c5' : '#ffffff', 0.74 + rand() * 0.34)
        const shadeColor = lit(color, forest ? 0.52 : 0.66)
        if (!forest || i === 0) {
          const reach = forest || hillside ? Math.min(4.2, r * 1.2) : h * 0.38
          const depth = forest || hillside ? Math.min(3, r * 0.83) : r
          if (!shadow(loc.x, loc.z, reach, depth) && hillside)
            shadow(loc.x, loc.z, reach * 0.45, depth * 0.45)
        }
        const angle = Math.atan2(loc.tx, -loc.tz) + (forest ? rand() * Math.PI : 0.48)
        for (let j = 0; j < 2; j++) {
          const a = angle + j * Math.PI * 0.5
          const x = Math.cos(a) * r,
            z = Math.sin(a) * r
          b.quad(
            [loc.x - x, root, loc.z - z],
            [loc.x + x, root, loc.z + z],
            [loc.x + x, top, loc.z + z],
            [loc.x - x, top, loc.z - z],
            shadeColor,
            foliage,
            left / 1774,
            0.015,
            right / 1774,
            1,
            color,
          )
        }
      }
    }
    if (s >= nextBatch) {
      b.addTo(parent)
      nextBatch += 180
    }
  }
  b.addTo(parent)
}

export function addVenue(parent: THREE.Group, circuit: Circuit, mat: Surfaces, trees: THREE.Texture) {
  const ring = circuit.series === 'ring'
  const brands = ring ? [] : createBrands(circuit)
  const layout = venueLayout(circuit)
  const { gp, straightSign } = layout
  const direction = gp?.sign ?? 1
  const station = homeFlag(circuit.country)
  const host = station ? flagFabric(station) : undefined
  const crowd = spectators(parent, host)
  const b = batch(mat.base)
  const { at } = circuit
  const gantries = ring ? [0] : gantryDistances(circuit.length)
  const name = circuitColours(circuit)?.station ?? station?.title
  const crossing = (title: 'START' | 'FINISH') =>
    ring ? t13Board(title) : board(title, '#ffcc0a', '#121928', true, name)
  const gantryMaterial = crossing('START')
  const start = gantryMaterial.map
  const finish = crossing('FINISH').map
  gantry(b, circuit, gantries[0], mat, gantryMaterial, true)
  if (layout.main) addStand(b, layout.main, -direction, brands, crowd)
  const pit = gp ? gp.fixed(b, gp.pitLevel) : b
  if (layout.pit) pitLane(pit, brands, gp?.pitDepth)
  for (let i = 0; !ring && i < 11; i++) {
    const s = i * 9 - 34
    if (layout.main)
      flag(
        b,
        [
          -14.1 * direction,
          gp ? circuit.groundAt(-14.1 * direction, -s * direction) - 0.08 : 0,
          -s * direction,
        ],
        ['#ffca12', '#ec263e', '#167bf7'][i % 3],
        7.36,
        2.22,
        i % 4 === 3 ? undefined : host,
        direction < 0 ? Math.PI : 0,
      )
    // The Silverstone Wing replaces the exposed pit roof here.
    if (layout.pit && circuit.country !== '英国')
      flag(
        pit,
        [15.63, gp ? 10.78 : 10.9, -s],
        ['#1270eb', '#f43535', '#ffcf18'][i % 3],
        3.22,
        2.28,
        i % 4 === 1 ? undefined : host,
      )
  }
  if (!ring) {
    for (const side of [-1, 1]) {
      for (let n = 0; n < 22; n++) {
        const s = (n * 8 - 94) * direction
        railBanner(b, circuit, s, side, brands[Math.floor(n / 3) % brands.length])
      }
    }
  }
  b.addTo(parent)
  for (let i = 1; i < gantries.length; i++) {
    gantry(b, circuit, gantries[i], mat, brands[i], false)
    b.addTo(parent)
  }
  let batchStart = 0
  for (const { distance: s, side, stand, flags } of layout.straights) {
    const progress = s * straightSign
    if (progress - batchStart >= 162) {
      b.addTo(parent)
      batchStart = progress
    }
    if (stand) {
      addStand(b, stand, side, brands, crowd)
      // On surveyed turns, advertising and seating occupy different sites.
      if (gp) continue
    }
    for (let i = -2; i <= 2; i++) {
      railBanner(
        b,
        circuit,
        s + 8 * i * straightSign,
        side,
        brands[Math.floor(progress / 54) % brands.length],
      )
    }
    for (const [i, p] of flags.entries()) {
      flag(
        b,
        [p.x, circuit.groundAt(p.x, p.z) - 0.06, p.z],
        i % 2 === 0 ? '#ef3a26' : '#ffcd05',
        6.5,
        -side * 2,
        i % 2 === 0 ? host : undefined,
        Math.atan2(p.tx, -p.tz),
      )
    }
  }
  b.addTo(parent)
  if (ring) {
    addRingVenue(parent, circuit, mat.base, crowd)
    const sign = circuit.reversed ? -1 : 1
    // Tall pennants on the spectator bank share the hand-held flag map.
    for (const s of [14258, 14308, 14354]) {
      const { x, z, tx, tz } = at(sign * s, sign * -25.2)
      flag(
        b,
        [x, circuit.groundAt(x, z) - 0.15, z],
        '#ffcf18',
        5.9,
        2.45,
        host,
        Math.atan2(sign * tx, -sign * tz),
      )
    }
    b.addTo(parent)
  }
  addSpeedway(parent, mat.base, layout.speedway, crowd)
  const move = originalScenery(parent, circuit, mat, layout.canBuild)
  if (!circuit.theme || circuit.theme === 'lake') treeLine(parent, circuit, trees, layout.canPlant)
  const wheel = layout.wheel ? observationWheel(parent, mat, layout.wheel) : new THREE.Group()
  const lights = startLights(parent, { ...gantryFrame(circuit, gantries[0]), grade: 0 })
  const setFinish = (show: boolean) => {
    gantryMaterial.map = show ? finish : start
  }
  function dispose() {
    start?.dispose()
    finish?.dispose()
  }
  const updateCrowd: typeof crowd.update = (elapsed, motion, sky) => {
    crowd.update(elapsed, motion, sky)
    move?.(motion ? elapsed : 0, sky)
  }
  return { wheel, lights, setFinish, dispose, updateCrowd }
}
