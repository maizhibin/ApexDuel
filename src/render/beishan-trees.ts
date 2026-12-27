import { type Group, Vector3 } from 'three'
import type { Circuit } from '../game/circuit.ts'
import { streetNetwork } from '../game/city-streets.ts'
import { hangzhouInWater } from '../game/hangzhou.ts'
import { type Avenue, avenueTrees } from './beishan.ts'
import { sectors } from './city-sectors.ts'
import { type Batch, lit, seeded, type XYZ } from './graphics.ts'
import { place } from './road.ts'

const tau = 2 * Math.PI
// A transported frame keeps the bark continuous where a limb bends. The
// base flares at pavement level, while small boughs taper into fine twigs.
export function limb(
  b: Batch,
  mat: Avenue,
  points: Vector3[],
  radii: number[],
  sides: number,
  bark?: Avenue['timber'],
) {
  if (mat.compact && !bark) sides = Math.max(4, Math.round(sides * 0.7))
  let right = new Vector3(1, 0, 0)
  let v = 0
  let prev: XYZ[] = []
  for (let j = 0; j < points.length; j++) {
    const axis = points[Math.min(points.length - 1, j + 1)]
      .clone()
      .sub(points[Math.max(0, j - 1)])
      .normalize()
    const normal = axis.clone().cross(right).normalize()
    right = normal.clone().cross(axis)
    const ring: XYZ[] = []
    for (let k = 0; k < sides; k++) {
      const a = (tau * k) / sides
      const r = radii[j] * (1 + 0.08 * Math.sin(a * 3 + j * 0.43))
      ring.push(
        points[j]
          .clone()
          .addScaledVector(right, r * Math.cos(a))
          .addScaledVector(normal, r * Math.sin(a))
          .toArray(),
      )
    }
    if (j) {
      const scale = (bark ? 1 : 0.483) / sides
      const u = bark ? 0 : 0.508
      const v0 = bark ? v : j % 2 ? 0.507 : 0.993
      // Keep the mottled bark at a consistent scale on long bent limbs.
      if (bark) v += points[j - 1].distanceTo(points[j]) * 0.68
      const v1 = bark ? v : 1.5 - v0
      for (let k = 0; k < sides; k++) {
        const n = (k + 1) % sides
        const light = 0.71 + 0.31 * Math.sin(((k + 0.5) * tau) / sides + 1)
        const tint = lit(bark ? '#dddac7' : '#fff6e4', light)
        b.quad(
          prev[k],
          prev[n],
          ring[n],
          ring[k],
          j === 1 && sides >= 7 ? lit(tint, 0.42) : tint,
          bark ?? mat.timber,
          u + k * scale,
          v0,
          u + (k + 1) * scale,
          v1,
          tint,
        )
      }
    }
    prev = ring
  }
}

// The larger boughs have their stem in the centre of the bottom edge, the
// outer sprays grow out of the left edge. Anchor each at a real branch joint.
export function foliage(
  b: Batch,
  mat: Avenue,
  o: Vector3,
  angle: number,
  w: number,
  h: number,
  bend: number,
  gain: number,
  tip = false,
) {
  const u = new Vector3(Math.cos(angle), 0, Math.sin(angle))
  const v = new Vector3(-Math.sin(angle) * bend, h, Math.cos(angle) * bend)
  const point = (x: number, y: number): XYZ =>
    o
      .clone()
      .addScaledVector(u, x * w)
      .addScaledVector(v, y)
      .toArray()
  const tint = lit('#cedfc9', gain)
  if (tip) {
    b.quad(
      point(0, -0.5),
      point(1, -0.42),
      point(1, 0.58),
      point(0, 0.5),
      lit(tint, 0.74),
      mat.spray,
      0,
      0,
      1,
      1,
      tint,
    )
  } else {
    b.quad(
      point(-0.49, 0),
      point(0.51, 0),
      point(0.51, 1),
      point(-0.49, 1),
      lit(tint, 0.52),
      mat.crown,
      0,
      0,
      1,
      1,
      tint,
    )
  }
}

// Relax only the interior joints. This rounds the bends without extra
// rings, and leaves each tip precisely where its leaf cluster starts.
export function roundBough(fork: Vector3, knee: Vector3, mid: Vector3, crook: Vector3, end: Vector3) {
  const chord = new Vector3()
  knee.lerp(chord.lerpVectors(fork, mid, 0.45), 0.48)
  crook.lerp(chord.lerpVectors(mid, end, 0.52), 0.58)
  mid.lerp(chord.lerpVectors(knee, crook, 0.5), 0.36)
}

export function planeAvenue(root: Group, c: Circuit, mat: Avenue) {
  const groves = sectors(root, mat.iron, 94, mat.compact ? 174 : 282)
  const random = seeded(7123)
  const jitter = () => random() * 2 - 1
  for (const { s, offset } of avenueTrees(c)) {
    const p = c.at(s)
    const b = groves.at(p.x, p.z)
    const toward = -Math.sign(offset)
    const at = (x: number, y: number, z: number) => new Vector3(...place(p, offset + toward * x, y, z))
    const size = 0.83 + random() * 0.34
    const r = (0.32 + random() * 0.145) * size
    const h = 2.61 + random() * 2.45
    const lean = 0.12 + jitter() * 0.72,
      shift = jitter() * 0.87
    const fork = at(lean, h, shift)
    limb(
      b,
      mat,
      [
        at(0, 0.1, 0),
        at(0.02, 0.56, 0.03),
        at(lean * 0.4 + jitter() * 0.1, h * 0.52, shift * 0.45),
        fork,
        at(lean + 0.16, h + 0.42, shift),
      ],
      [r * 1.41, r, r * 0.89, r * 0.99, r * 0.56],
      11,
    )
    const main = (4.94 + random() * 3.79) * size
    const twist = jitter() * 3.28
    if (Math.sin(s * 1.6) > 0.18) {
      // Old pruning joints and re-growth break up the regular fork line.
      const spur = at(lean - 0.54, h + 0.13, shift + Math.sign(Math.cos(s)) * 0.7)
      const joint = fork.clone().lerp(spur, 0.41)
      joint.y -= 0.24
      limb(b, mat, [fork, joint, spur], [0.167, 0.124, 0.052], 6)
      foliage(
        b,
        mat,
        spur,
        Math.atan2(spur.z - fork.z, spur.x - fork.x),
        1.7 + 0.57 * Math.sin(s),
        1.39,
        1.03,
        0.86,
        true,
      )
    }
    // One low arch towards the road, a high fork and two lateral boughs.
    for (let i = 0; i < 4; i++) {
      const span =
        i === 0 ? main : i === 1 ? 1.4 + jitter() * 1.6 : i === 2 ? -2.9 + random() * 2 : random() * 2
      const dz = i < 2 ? twist * (i ? -1 : 1) : (i === 2 ? -1 : 1) * (2.8 + random() * 1.7)
      const top = (i === 1 ? 11 : 8.04) + jitter() * 1.48
      const knee = at(lean + 0.11 * span + jitter() * 0.48, h + 0.72 + random() * 1.3, shift + dz * 0.21)
      const mid = at(
        lean + 0.48 * span,
        h + 0.69 * (top - h) + jitter() * 0.56,
        shift + dz * 0.51 + jitter() * 0.64,
      )
      const end = at(lean + span, top, dz)
      const crook = mid.clone().lerp(end, 0.53)
      crook.y += 0.51 * Math.sin(s + i)
      crook.z += 0.44 * Math.cos(s * 0.27 + i)
      roundBough(fork, knee, mid, crook, end)
      limb(b, mat, [fork, knee, mid, crook, end], [r * 0.78, r * 0.64, r * 0.45, r * 0.32, r * 0.18], 7)
      const theta = Math.atan2(end.z - mid.z, end.x - mid.x)
      const gain = 0.75 + random() * 0.63
      const width = (5.5 + random() * 2.8) * size
      if (!mat.compact && i === 0 && Math.sin(s * 5.47) > 0.02) {
        const low = knee.clone().lerp(mid, 0.66)
        foliage(b, mat, low, theta + 1.16, 0.74 * width, 2.38, 1.96, gain * 0.75, true)
      }
      if (i === 0 || i === 3)
        foliage(b, mat, mid, theta + 0.83, 3.7 + Math.sin(s), 3.12, 1.6, gain, true)
      foliage(
        b,
        mat,
        end,
        theta + 1.3 + jitter() * 0.42,
        width,
        4 + random() * 3,
        2.5 + jitter() * 2,
        gain,
      )
      foliage(
        b,
        mat,
        end,
        theta + jitter() * 0.59,
        width * 0.94,
        i === 0 ? 2.6 : 5.3,
        -3.6 - jitter() * 2,
        gain * 0.9,
      )
      for (const sign of [-1, 1]) {
        const a = theta + (0.72 + random()) * sign
        const len = 1.2 + random() * 1.6
        const twig = mid
          .clone()
          .add(new Vector3(Math.cos(a) * len, 1 + random() * 1.9, Math.sin(a) * len))
        const joint = mid.clone().lerp(twig, 0.45)
        joint.y += jitter() * 0.35
        limb(b, mat, [mid, joint, twig], [r * 0.31, r * 0.19, 0.033], 5)
        foliage(
          b,
          mat,
          twig,
          a,
          2.4 + random() * 2,
          2.1 + random(),
          jitter() * 2,
          0.73 + random() * 0.59,
          true,
        )
        foliage(b, mat, twig, a + 1.2, 3.7 + random() * 2, 3.1 + jitter(), 2.1 * sign, gain * 0.85)
      }
    }
  }
  // Layer low shrubs around the Geling junction, leaving the side road
  // open and retaining the sight line up to Baochu Pagoda on Baoshi Hill.
  const net = streetNetwork()
  const shrub = seeded(8194)
  for (let i = 0; i < 428; i++) {
    const s = i < 340 ? 95 + shrub() * 112 : 261 + shrub() * 52
    const d = i % 3 === 0 ? 13.5 + shrub() * 6 : 21 + shrub() * 43
    const p = c.at(s, -d)
    const clearance = net.nearest(p.x, p.z).edge
    if (clearance < 3.1 || (s > 188 && s < 207 && d > 18 && d < 30)) continue
    const b = groves.at(p.x, p.z)
    const height = d > 30 ? 1.4 + shrub() * 4.1 : 0.68 + shrub() * 1.41
    const width = Math.min(6.5, 2 * clearance - 1, 2.3 + shrub() * height * 1.18)
    const origin = new Vector3(p.x, -0.29, p.z)
    const a = shrub() * Math.PI
    const gain = 0.44 + 0.61 * shrub()
    foliage(b, mat, origin, a, width, height, 0.5, gain)
    foliage(b, mat, origin, a + 1.57, width, height * 0.93, -0.38, gain * 0.94)
  }
  // Where the bank widens, willows lean out over the water rather than
  // taking up the walking strip between the plane trees and the benches.
  for (const s of [-178, -115, -68, 83, 117, 161, 210, 238]) {
    const p = c.at(s, 11.96)
    if (hangzhouInWater(p.x, p.z)) continue
    const b = groves.at(p.x, p.z)
    const at = (x: number, y: number, z: number) => new Vector3(...place(p, x, y, z))
    const head = at(1.3, 3.42, 0.13)
    limb(
      b,
      mat,
      [at(0, -0.1, 0), at(0.29, 1, 0.31), at(0.85, 2.6, 0.39), head],
      [0.39, 0.28, 0.24, 0.19],
      7,
    )
    for (let i = 0; i < 6; i++) {
      const a = i * 0.68 - 1.71
      const end = at(1.6 + Math.cos(a) * 2.2, 3.6 + random() * 2.5, 2 * Math.sin(a))
      limb(
        b,
        mat,
        [
          head,
          head
            .clone()
            .lerp(end, 0.46)
            .add(new Vector3(0, 0.58, 0.24)),
          end,
        ],
        [0.184, 0.137, 0.066],
        6,
      )
      const point = (x: number, y: number): XYZ => [
        end.x + x * Math.cos(a),
        end.y + y,
        end.z + x * Math.sin(a),
      ]
      const w = 5 + random() * 3
      b.quad(
        point(-0.08, -2.5),
        point(w, -3.53),
        point(w, 1.22),
        point(-0.08, 2.1),
        '#6c8976',
        mat.willow,
        0,
        0,
        1,
        1,
        '#cbd9aa',
      )
    }
  }
  return groves.finish()
}
