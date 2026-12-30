import * as THREE from 'three'
import {
  asphaltEdge,
  barrier,
  type Circuit,
  grid as gridDistance,
  type Point,
  type Sample,
  wrap,
} from '../game/circuit.ts'
import { concreteJoint, crossHeight, hasKerb, kerbProfile } from '../game/cross-section.ts'
import type { Race } from '../game/race.ts'
import { terrainSpan, terrainStep } from '../game/terrain.ts'
import { localLighting } from './daylight.ts'
import { type Batch, batch, lit, paintTexture, solid, type XYZ } from './graphics.ts'
import { district, quay } from './original-scenery.ts'
import type { Surfaces } from './surfaces.ts'

export function trackPoint(circuit: Circuit, distance: number, side: number, height = 0): XYZ {
  const p = circuit.at(distance, side)
  return [p.x, height + p.height, p.z]
}
export function place(pt: Sample, d: number, height = 0, forward = 0): XYZ {
  return [
    pt.x - pt.tz * d + pt.tx * forward,
    height + (pt.height ?? 0) + forward * (pt.grade ?? 0) + crossHeight(pt, d),
    pt.z + pt.tx * d + pt.tz * forward,
  ]
}

function gridPaint(b: Batch, mat: Surfaces, circuit: Circuit) {
  const ring = circuit.series === 'ring'
  const gridPoint = (x: number, s: number, y: number): XYZ =>
    circuit.surveyed ? trackPoint(circuit, s, x, y) : [x, y, -s]
  function line(x: number, s: number, w: number, depth: number, color = '#f7f7f4') {
    b.quad(
      gridPoint(x, s, 0.019),
      gridPoint(x + w, s, 0.019),
      gridPoint(x + w, s + depth, 0.019),
      gridPoint(x, s + depth, 0.019),
      color,
      mat.paint,
      0,
      0,
      w * 0.5,
      depth * 0.5,
    )
  }
  const half = circuit.at(0).halfWidth ?? asphaltEdge
  b.quad(
    gridPoint(-half, -0.85, 0.018),
    gridPoint(half, -0.85, 0.018),
    gridPoint(half, 0.85, 0.018),
    gridPoint(-half, 0.85, 0.018),
    '#ffffff',
    mat.finish,
    0,
    0,
    18,
    2,
  )
  for (const s of [-1, 0.87]) line(-half, s, 2 * half, 0.12)
  for (const side of [-1, 1]) {
    if (circuit.surveyed) {
      // Only mark the six usable grid slots. At Silverstone extending
      // a second empty grid would paint boxes into Club corner.
      for (let i = 0; i < 3; i++) {
        const x = (ring ? 2.65 : 2.8) * side
        const s = gridDistance + 2.4 + i * 10.8
        line(x - 1.32, s, 2.64, 0.12)
        for (const edge of [x - 1.32, x + 1.2]) line(edge, s - 1.15, 0.12, 1.15)
      }
      continue
    }
    const cx = side * 2.8
    for (let i = 0; i < 11; i++) {
      const s = gridDistance + 2.4 + (4 - i) * 10.8
      line(cx - 1.54, s, 3.08, 0.14)
      for (const x of [cx - 1.54, cx + 1.4]) {
        line(x, s - 1.34, 0.14, 1.35)
        line(x, s - 5.6, 0.14, 1.04)
      }
      if (i !== 4) line(cx - 0.83, s - 5.6, 1.66, 0.115, '#ffc426')
    }
    for (let i = 0; i < 6; i++) {
      const s = 6.5 + i * 10.8
      line(cx - 1.38, s, 2.76, 0.12)
      for (const x of [cx - 1.38, cx + 1.26]) line(x, s - 1.12, 0.12, 1.12)
    }
  }
  if (ring) return
  if (circuit.series === 'f1') {
    // Keep the canopy shadow on the same banked stretch of the pit
    // straight in both directions. Long flat quads cut through the crest.
    const dir = circuit.reversed ? -1 : 1
    const shadow = (x: number, s: number) => gridPoint(x * dir, s * dir, 0.035)
    for (let s = -56; s < 68; s += 2) {
      b.quad(
        shadow(-barrier, s),
        shadow(-5.12, s),
        shadow(-5.12, s + 2),
        shadow(-barrier, s + 2),
        '#0d1730',
        mat.shadow,
      )
    }
    // The timing stripes are at the actual sector gates, inside the kerbs.
    for (const s of circuit.sectorEnds.slice(0, 2)) {
      const w = (circuit.at(s).halfWidth ?? asphaltEdge) - 0.19
      line(-w, s - 0.06, 2 * w, 0.12)
    }
    return
  }
  // The canopy shades the outside of the straight. Small gaps in the truss
  // break the shadow along its edge and give a stationary reference at speed.
  b.quad(
    [-barrier, 0.078, 56],
    [-5.12, 0.078, 56],
    [-5.12, 0.078, -68],
    [-barrier, 0.078, -68],
    '#0d1730',
    mat.shadow,
  )
  for (let s = -56; s < 67; s += 9) {
    b.quad(
      [-5.12, 0.078, -s],
      [-4.65, 0.078, -s - 0.16],
      [-4.65, 0.078, -s - 0.34],
      [-5.12, 0.078, -s - 0.18],
      '#0d1730',
      mat.shadow,
    )
    b.quad(
      [-4.73, 0.078, -s],
      [-4.59, 0.078, -s],
      [-4.59, 0.078, -s - 9],
      [-4.73, 0.078, -s - 9],
      '#0d1730',
      mat.shadow,
    )
  }
}

const brakingBoards = [200, 150, 100, 50]

// A distance board must fit between the preceding turn and this entry.
// On the original circuits the start line often bisects the straight.
export function brakingMarkers(circuit: Circuit) {
  const { samples, length, step } = circuit
  const bend = (p: Sample) => Math.abs(p.bend) > 0.004
  let last = circuit.series === 'original' ? samples.findLastIndex(bend) - samples.length : 0
  const markers: { distance: number; side: number; metres: number }[] = []
  for (let i = 1; i < samples.length; i++) {
    const p = samples[i]
    if (!bend(p)) continue
    const approach = (i - last) * step
    last = i
    if (approach < 50) continue
    for (const metres of brakingBoards) {
      if (approach < metres || (metres > 100 && approach < 250)) continue
      markers.push({ distance: wrap(i * step - metres, length), side: -Math.sign(p.bend), metres })
    }
  }
  return markers
}

function sideSigns(original: boolean) {
  const chevron = solid(
    paintTexture(128, 128, (ctx) => {
      ctx.fillStyle = '#141921'
      ctx.fillRect(0, 0, 128, 128)
      ctx.fillStyle = '#ffcd16'
      ctx.beginPath()
      ctx.moveTo(13, 5)
      ctx.lineTo(67, 5)
      ctx.lineTo(115, 64)
      ctx.lineTo(67, 123)
      ctx.lineTo(13, 123)
      ctx.lineTo(62, 64)
      ctx.fill()
    }),
  )
  // Four faces share one texture and draw call. The dark gutter around
  // each board keeps adjacent numerals apart in the distant mip levels.
  if (original) {
    const atlas = solid(
      paintTexture(1024, 160, (ctx) => {
        ctx.fillStyle = '#101726'
        ctx.fillRect(0, 0, 1024, 160)
        ctx.font = 'italic 900 133px Barlow, Arial, sans-serif'
        ctx.textAlign = 'center'
        for (const [i, n] of brakingBoards.entries()) {
          const x = i * 256
          ctx.fillStyle = n === 50 ? '#ffcc22' : '#ffffff'
          ctx.fillRect(x + 8, 8, 240, 144)
          ctx.fillStyle = '#070d19'
          ctx.fillText(String(n), x + 126, 127, 218)
        }
      }),
    )
    return { chevron, atlas }
  }
  const distances = brakingBoards.map((n) =>
    solid(
      paintTexture(256, 160, (ctx) => {
        ctx.fillStyle = '#141b26'
        ctx.fillRect(0, 0, 256, 160)
        ctx.fillStyle = '#fff'
        ctx.fillRect(7, 7, 242, 146)
        ctx.font = 'italic 900 121px Barlow, sans-serif'
        ctx.fillStyle = '#151a23'
        ctx.textAlign = 'center'
        ctx.fillText(String(n), 126, 122, 222)
      }),
    ),
  )
  return { chevron, distances }
}

// Mount the face on the track side of the barrier so the wire mesh and
// hoardings never pass through the digits. Keep the bottom level above
// the high edge on a bank, and the support outside the drivable verge.
function mountedBoard(
  b: Batch,
  pt: Sample,
  side: number,
  wall: number,
  mat: THREE.Material,
  index?: number,
) {
  const arrow = index === undefined
  const width = arrow ? 1.3 : 2.64
  const height = arrow ? 1.3 : 1.64
  const middle = side * (wall - 0.22 - width / 2)
  const angle = Math.atan2(pt.tx, -pt.tz)
  const base = (pt.height ?? 0) + crossHeight(pt, side * wall)
  const level = (arrow ? 2.28 : 2.52) + Math.max(0, -(pt.bank ?? 0) * side * (width + 0.22))
  function at(x: number, y: number, s = 0): XYZ {
    return [pt.x - pt.tz * x + pt.tx * s, base + y, pt.z + pt.tx * x + pt.tz * s]
  }
  const post = side * (wall + 0.07)
  const centre = level + height / 2
  const top = level + height - 0.13
  b.box(at(post, (1 + top) / 2, 0.12), 0.14, top - 1, 0.14, '#a7b2bb', angle)
  b.beam(at(post, centre, 0.18), at(middle, centre, 0.18), 0.11, '#8b929b')
  // An opaque back also hides mirrored text in the rear-view camera.
  b.box(at(middle, centre, 0.09), width + 0.04, height + 0.04, 0.13, '#273244', angle)
  const left = middle - width / 2
  const right = middle + width / 2
  const u = arrow ? Number(side > 0) : index / brakingBoards.length
  b.quad(
    at(left, level),
    at(right, level),
    at(right, level + height),
    at(left, level + height),
    lit('#fff', arrow ? 1.33 : 1.6),
    mat,
    u,
    0,
    arrow ? 1 - u : (index + 1) / brakingBoards.length,
    1,
  )
}

function surveyedBoard(b: Batch, pt: Sample, side: number, wall: number, mat: THREE.Material) {
  // The short post is directly in front of the mesh on the narrow courses.
  const x = -pt.tz * 1.08
  const z = pt.tx * 1.08
  const offset = side * (wall - 0.21)
  b.box(place(pt, offset, 1.74), 0.1, 1.48, 0.1, '#7a8699')
  const [px, y, pz] = place(pt, offset, 2.26, -0.08)
  b.quad(
    [px - x, y, pz - z],
    [px + x, y, pz + z],
    [px + x, y + 1.35, pz + z],
    [px - x, y + 1.35, pz - z],
    '#ffffff',
    mat,
  )
}

function groundTile(circuit: Circuit, center: Point, material: THREE.Material, tint: THREE.Color) {
  const divisions = terrainSpan / terrainStep
  const geometry = new THREE.PlaneGeometry(terrainSpan, terrainSpan, divisions, divisions)
  geometry.deleteAttribute('normal')
  const { position, uv } = geometry.attributes
  const colors = new Float32Array(3 * position.count)
  const { groundAt } = circuit
  const dir = circuit.reversed ? -1 : 1
  for (let i = 0; i < position.count; i++) {
    let x = center.x + position.getX(i)
    let z = center.z - position.getY(i)
    // Terminate the paving at the two quay walls, including partial tiles.
    if (circuit.theme === 'harbor') {
      x = dir * Math.max(dir * x, quay.x)
      z = dir * Math.max(dir * z, quay.z)
    }
    position.setXYZ(i, x, groundAt(x, z), z)
    uv.setXY(i, x * 0.035, -z * 0.035)
    const slope = groundAt(x + terrainStep, z) - groundAt(x, z + terrainStep)
    const shade = Math.max(0.58, Math.min(1.12, 0.94 + slope * 0.08))
    colors[3 * i] = tint.r * shade
    colors[3 * i + 1] = tint.g * shade
    colors[3 * i + 2] = tint.b * shade
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  return new THREE.Mesh(geometry, material)
}

type CrossSection = (distance: number, height?: number) => XYZ

function armco(
  b: Batch,
  p: CrossSection,
  q: CrossSection,
  i: number,
  base: THREE.Material,
  w: number,
  surveyed: boolean,
) {
  const silver = i % 6 < 3 ? '#a2b0bb' : '#93a1ab'
  const footing = surveyed ? -3 : -0.39
  b.quad(p(w, footing), q(w, footing), q(w, 0.15), p(w, 0.15), '#47545d')
  // Three separate rolled steel strips. Both faces meet at the ridge.
  for (let j = 0; j < 3; j++) {
    const y = 0.17 + j * 0.3
    const ridge = y + 0.135
    b.quad(p(w + 0.1, y), q(w + 0.1, y), q(w, ridge), p(w, ridge), '#536574', base, 0, 0, 1, 1, silver)
    b.quad(
      p(w, ridge),
      q(w, ridge),
      q(w + 0.1, y + 0.27),
      p(w + 0.1, y + 0.27),
      '#dbe5ed',
      base,
      0,
      0,
      1,
      1,
      silver,
    )
  }
  if (i % 2 === 0) b.box(p(w + 0.2, 0.37), 0.16, 1.45, 0.16, '#58636f')
}

export function roadPanels(circuit: Circuit) {
  return Math.round(circuit.length / (circuit.surveyed ? 2 : 2.55))
}

export function addRoad(parent: THREE.Group, circuit: Circuit, mat: Surfaces) {
  const style = circuit.theme && district[circuit.theme]
  const paved = circuit.theme === 'harbor' || circuit.theme === 'canyon'
  const verge = paved ? mat.gravel : mat.grass
  const infield = circuit.theme === 'canyon' ? lit('#ffc68e', 3.85) : new THREE.Color(0xffffff)
  const { chevron, distances, atlas } = sideSigns(circuit.series === 'original')
  const grid = batch(mat.base)
  gridPaint(grid, mat, circuit)
  grid.addTo(parent)
  const b = batch(mat.base)
  const ring = circuit.series === 'ring'
  const steel = circuit.surveyed || circuit.theme === 'lake' || circuit.theme === 'fjord'
  const gp = circuit.series === 'f1'
  const railShadow = !localLighting(circuit)
  const british = gp && circuit.country === '英国'
  const shanghai = gp && circuit.country === '中国'
  const pieces = roadPanels(circuit)
  const sand = lit('#efdac1', 4.9)
  const slabs = ['#bbb5ac', '#c9c4b8', '#c1beb9', '#b8b3aa'].map((tone) => lit(tone, 4.4))
  const ds = circuit.length / pieces
  const { length, at } = circuit
  function panel(i: number) {
    const s = i * ds
    const forward = gp && circuit.reversed ? length - s : s
    const straight = ring ? s < 54 || s > length - 54 : forward < 76 || forward > length - 123
    const blue =
      shanghai &&
      ((forward > 1550 && forward < 1710) ||
        (forward > 2520 && forward < 2720) ||
        (forward > 4780 && forward < 4860) ||
        (forward > 5150 && forward < 5260))
    const start = at(s),
      end = at(s + ds)
    const v0 = s / 31.2
    const v1 = (s + ds) / 31.2
    const edge = start.halfWidth ?? asphaltEdge
    const next = end.halfWidth ?? asphaltEdge
    const sideIn = (start.apron ?? 0) || (end.apron ?? 0)
    const inside = -Math.sign(sideIn)
    // Preserve metres across the full width. The shader also uses these
    // coordinates for the tyre tracks in snow and the T13 light pools.
    function lane(
      left: number,
      right: number,
      endLeft: number,
      endRight: number,
      color: THREE.Color | string = '#ffffff',
    ) {
      const u = (d: number) => 0.5 + d / (2 * asphaltEdge)
      b.quad(
        place(start, left),
        place(start, right),
        place(end, endRight),
        place(end, endLeft),
        color,
        mat.road,
        u(left),
        v0,
        u(right),
        v1,
        color,
        u(endRight),
        u(endLeft),
      )
    }
    if (inside) {
      // Segmented, cambered concrete on the inside of both Karussells.
      // Adjacent panels always share their endpoints, including in reverse.
      const joint = inside * concreteJoint
      const concrete = Math.abs(sideIn) > 0.018
      const slab = concrete ? slabs[i % slabs.length] : undefined
      lane(-edge, joint, -next, joint, inside < 0 ? slab : undefined)
      lane(joint, edge, joint, next, inside > 0 ? slab : undefined)
      if (concrete && i % 2 === 0) {
        const a = inside < 0 ? -edge : joint
        const b1 = inside < 0 ? joint : edge
        b.quad(
          place(start, a, 0.012),
          place(start, b1, 0.012),
          place(start, b1, 0.012, 0.046),
          place(start, a, 0.012, 0.046),
          '#53514d',
          mat.paint,
        )
      }
    } else if (circuit.banking && start.bank !== end.bank) {
      // A single diagonal across a twisting panel can miss the tyre
      // contact plane by 5 cm. Subdivide only the bank transitions.
      for (let j = -4; j < 4; j++) {
        const left = (edge * j) / 4
        const right = (edge * (j + 1)) / 4
        lane(left, right, left, right)
      }
    } else lane(-edge, edge, -next, next)
    for (const side of [-1, 1]) {
      const p = (d: number, y = 0) => place(start, d * side, y)
      const far = (d: number, y = 0) => place(end, d * side, y)
      const { wall: w, sand: trap, gravelGap, gravelWidth } = circuit.vergeAt(s, side)
      const endWall = circuit.vergeAt(s + ds, side).wall
      const kerb = (gp || !trap) && hasKerb(start, side)
      const stripe = i % 2 === 0 ? (british ? '#20212a' : (style?.accent ?? '#f22a32')) : '#ffffff'
      b.quad(
        p(edge - 0.19, 0.011),
        p(edge, 0.011),
        far(next, 0.011),
        far(next - 0.19, 0.011),
        '#ffffff',
        mat.paint,
      )
      if (kerb) {
        const { lip, crest, height, end } = kerbProfile
        b.quad(
          p(edge, lip),
          p(edge + crest, height),
          far(next + crest, height),
          far(next, lip),
          stripe,
          mat.paint,
        )
        b.quad(
          p(edge + crest, height),
          p(edge + end),
          far(next + end),
          far(next + crest, height),
          lit(stripe, 0.65),
        )
        b.quad(
          p(edge + end),
          p(edge + (gravelGap ?? 1.23)),
          far(next + (gravelGap ?? 1.23)),
          far(next + end),
          ring ? '#99958c' : blue ? '#1a7fe9' : (style?.wall ?? '#058964'),
          mat.paint,
        )
      }
      // A narrow gravel strip and a full gravel trap have different
      // outer edges. The tyre model samples the same gap and width.
      const shoulder = kerb ? (gravelGap ?? 1.23) : 0
      const startGravel = gravelGap ?? 0
      const outer = gravelWidth && startGravel + gravelWidth
      if (trap) {
        if (startGravel > shoulder)
          b.quad(
            p(edge + shoulder),
            p(edge + startGravel),
            far(next + startGravel),
            far(next + shoulder),
            '#097d63',
            mat.paint,
          )
        b.quad(
          p(edge + startGravel),
          p(outer ? edge + outer : w + 0.1),
          far(outer ? next + outer : endWall + 0.1),
          far(next + startGravel),
          sand,
          mat.gravel,
          0,
          s / 12,
          gravelWidth ? 0.46 : 1.08,
          (s + ds) / 12,
        )
      }
      if (!trap || outer) {
        const from = outer || shoulder
        b.quad(
          p(edge + from),
          p(w + 0.1),
          far(endWall + 0.1),
          far(next + from),
          straight ? '#b6bbbf' : paved ? infield : '#e1e5f1',
          straight ? mat.gravel : verge,
          0,
          s / 12,
          0.28,
          (s + ds) / 12,
        )
      }
      // Fence and guardrail follow the outer edge of the runoff, even
      // when its width changes independently of the tarmac.
      const q: CrossSection = w === endWall ? far : (d, y) => far(endWall + (d - w), y)
      if (steel && !straight) {
        armco(b, p, q, i, mat.base, w, circuit.surveyed)
      } else {
        const footing = circuit.surveyed ? -3 : -0.39
        b.quad(p(w, footing), q(w, footing), q(w), p(w), '#535d64')
        const color = straight ? '#d9dce1' : i % 6 < 3 ? '#f4f4f5' : (style?.wall ?? '#e9333e')
        b.quad(
          p(w),
          q(w),
          q(w, 1.05),
          p(w, 1.05),
          lit(color, 0.58),
          mat.base,
          0,
          0,
          1,
          1,
          lit(color, side < 0 ? 0.75 : 0.98),
        )
        b.quad(p(w, 1.05), q(w, 1.05), q(w + 0.38, 1.05), p(w + 0.38, 1.05), '#eaedf1')
        b.quad(p(w), q(w), q(w + 0.38, 0), p(w + 0.38, 0), '#b3bfcd')
        b.quad(p(w - 0.014, 1.03), q(w - 0.014, 1.03), q(w - 0.014, 1.1), p(w - 0.014, 1.1), '#717982')
        b.quad(p(w - 0.014, 0.03), q(w - 0.014, 0.03), q(w - 0.014, 0.17), p(w - 0.014, 0.17), '#414450')
      }
      const highFence = straight || (Math.abs(start.bend) > 0.004 && Math.sign(start.bend) !== side)
      const height = highFence ? 4.45 : 2.65
      b.quad(
        p(w + 0.16, 1.06),
        q(w + 0.16, 1.06),
        q(w + 0.16, height),
        p(w + 0.16, height),
        '#ffffff',
        mat.fence,
        i * 0.5,
        0,
        i * 0.5 + 0.5,
        highFence ? 0.7 : 0.35,
      )
      b.quad(
        p(w + 0.16, height),
        q(w + 0.16, height),
        q(w + 0.16, height + 0.064),
        p(w + 0.16, height + 0.064),
        '#495364',
      )
      if (i % 2 === 0) {
        b.box(p(w + 0.2, (height + 1.03) * 0.5), 0.095, height - 1, 0.095, '#454e5a')
        if (highFence) {
          b.beam(p(w + 0.2, height), p(w - 0.41, height + 0.49), 0.075, '#484e5a')
        }
      }
      if (highFence) {
        b.quad(
          p(w + 0.16, height),
          q(w + 0.16, height),
          q(w - 0.41, height + 0.49),
          p(w - 0.41, height + 0.49),
          '#ffffff',
          mat.fence,
          i * 0.5,
          0,
          i * 0.5 + 0.5,
          0.16,
        )
        b.quad(
          p(w - 0.41, height + 0.49),
          q(w - 0.41, height + 0.49),
          q(w - 0.41, height + 0.53),
          p(w - 0.41, height + 0.53),
          '#3a424b',
        )
      }
      // The local light already projects the three steel strips on either
      // side of the verge, including when driving the reverse layout.
      if (railShadow && side < 0) {
        b.quad(p(w, 0.009), q(w, 0.009), q(w - 1.02, 0.009), p(w - 1.02, 0.009), '#1a2236', mat.shadow)
      }
      if (!ring && !gp && !straight && side * start.bend < -0.005 && i % 4 === 0) {
        mountedBoard(b, start, side, w, chevron)
      }
    }
  }

  const chunkSize = 28
  function build(first: number, group: THREE.Group) {
    for (let i = first; i < Math.min(first + chunkSize, pieces); i++) panel(i)
    b.addTo(group)
  }
  for (const { distance, side, metres } of brakingMarkers(circuit)) {
    const index = brakingBoards.indexOf(metres)
    const wall = circuit.vergeAt(distance, side).wall
    if (atlas) mountedBoard(b, at(distance), side, wall, atlas, index)
    else surveyedBoard(b, at(distance), side, wall, distances[index])
  }
  b.addTo(parent)
  // Cover every camera position plus the entire visible verge. Keep grass
  // texel density independent of the length and orientation of the course.
  const footprint = new THREE.Box2()
  const point = new THREE.Vector2()
  for (const { x, z } of circuit.samples) footprint.expandByPoint(point.set(x, z))
  if (!circuit.elevated) {
    footprint.expandByScalar(800)
    // The docks border two sides of the port. End the concrete at the
    // quay wall so there is no coplanar surface under the water.
    if (circuit.theme === 'harbor') {
      if (circuit.reversed) footprint.max.set(-quay.x, -quay.z)
      else footprint.min.set(quay.x, quay.z)
    }
    const { x: width, y: depth } = footprint.getSize(point)
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), verge)
    ground.geometry.setAttribute(
      'color',
      new THREE.Float32BufferAttribute(Array(4).fill(infield.toArray()).flat(), 3),
    )
    ground.rotation.x = -Math.PI / 2
    const center = footprint.getCenter(point)
    ground.position.set(center.x, -0.06, center.y)
    const uv = ground.geometry.attributes.uv
    for (let i = 0; i < uv.count; i++)
      uv.setXY(i, uv.getX(i) * width * 0.035, uv.getY(i) * depth * 0.035)
    parent.add(ground)
  }
  // Keep the grid and first turn attached on the long loop. This also
  // retains every shared material for lighting setup and venue disposal.
  const permanent = circuit.elevated ? Math.ceil(300 / ds) : pieces
  let firstChunk = 0
  for (; firstChunk < permanent; firstChunk += chunkSize) build(firstChunk, parent)
  if (firstChunk >= pieces) return () => {}

  // Stream mountain terrain by world-space proximity to both drivers. This
  // also covers a nearby parallel road, reverse travel and the mirrors.
  // The 515 m far plane and ~36 m half-chunk fit inside the load radius
  // with room for the camera frustum, an update interval and the verges.
  const count = Math.ceil((pieces - firstChunk) / chunkSize)
  const chunks = Array.from({ length: count }, (_, i) => {
    const start = firstChunk + i * chunkSize
    const middle = (start + Math.min(start + chunkSize, pieces)) / 2
    return { start, point: at(middle * ds) as Point, group: new THREE.Group(), range: 900 }
  })
  // Ground tiles share vertices in world space. The extra radius covers
  // their corners, including the peripheral view on a wide split screen.
  const extent = footprint.expandByScalar(1200)
  for (let i = Math.floor(extent.min.x / terrainSpan); i <= Math.ceil(extent.max.x / terrainSpan); i++) {
    for (
      let j = Math.floor(extent.min.y / terrainSpan);
      j <= Math.ceil(extent.max.y / terrainSpan);
      j++
    ) {
      const point = { x: i * terrainSpan, z: j * terrainSpan }
      if (circuit.theme === 'harbor') {
        const dir = circuit.reversed ? -1 : 1
        if (dir * point.x + terrainSpan / 2 <= quay.x || dir * point.z + terrainSpan / 2 <= quay.z)
          continue
      }
      chunks.push({ start: -1, point, group: new THREE.Group(), range: 1080 })
    }
  }
  let lastA = -Infinity
  let lastB = -Infinity
  function stream(first: number, second: number) {
    if (Math.abs(first - lastA) < 15 && Math.abs(second - lastB) < 15) return
    lastA = first
    lastB = second
    const a = at(first)
    const b = at(second)
    for (const { start, point, group, range } of chunks) {
      const distance2 = Math.min(
        (point.x - a.x) ** 2 + (point.z - a.z) ** 2,
        (point.x - b.x) ** 2 + (point.z - b.z) ** 2,
      )
      if (!group.parent && distance2 <= range ** 2) {
        if (start < 0) group.add(groundTile(circuit, point, verge, infield))
        else build(start, group)
        parent.add(group)
      } else if (group.parent && distance2 > (range + 200) ** 2) {
        // Materials and textures belong to the whole venue.
        for (const mesh of group.children) if (mesh instanceof THREE.Mesh) mesh.geometry.dispose()
        group.clear()
        group.removeFromParent()
      }
    }
  }
  // The lighting pass binds the shared materials on first construction.
  stream(0, 0)
  return (race: Race, subject?: number) => {
    // A replay may follow an AI kilometres away from the two live players.
    const first = race.cars[subject ?? 0]
    const second = subject === undefined && race.humans === 2 ? race.cars[1] : first
    stream(first.distance + first.coast, second.distance + second.coast)
  }
}
