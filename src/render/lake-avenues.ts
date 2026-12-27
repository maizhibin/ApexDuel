import * as THREE from 'three'
import type { Circuit, Point } from '../game/circuit.ts'
import { busStops } from '../game/city-data.ts'
import { streetNetwork } from '../game/city-streets.ts'
import { hangzhouInWater, hangzhouNearest } from '../game/hangzhou.ts'
import { onBeishan } from './beishan.ts'
import { foliage, limb, roundBough } from './beishan-trees.ts'
import { batch, seeded } from './graphics.ts'
import { westLakeReserved } from './west-lake-landmarks.ts'
import type { Loop } from './west-lake-loop.ts'

type Tree = Point & { s: number; side: number; kind: number; yaw: number; width: number; height: number }

// Keep both directions in the map's original frame. Trunks stand in the
// curb strip, clear of bus bays, bridge ramps and the paths to the sights.
export function lakeTreeLayout(c: Circuit) {
  const net = streetNetwork()
  const stops = busStops.map(([, x, z]) => {
    const { s } = hangzhouNearest(x, z)
    const p = c.at(s)
    return { s, side: Math.sign((z - p.z) * p.tx - (x - p.x) * p.tz) }
  })
  const rand = seeded(2974)
  const rows: Tree[] = []
  const spacing = c.length / Math.round(c.length / 46)
  for (const side of [-1, 1]) {
    for (let s = 2; s < c.length; s += 8.1 + 3.4 * rand()) {
      if (onBeishan(s, c.length) || c.heightAt(s) > 0.01) continue
      if (
        side > 0 &&
        (Math.abs(s - 4110) < 8.61 || Math.abs(s - 6193) < 9.55 || Math.abs(s - 5280) < 11.45)
      )
        continue
      const phase = (s + 22) / spacing
      if (
        Math.abs(phase - Math.round(phase)) * spacing < 1.1 ||
        stops.some((t) => side === t.side && Math.abs(s - t.s) < 5.6)
      )
        continue
      const p = c.at(s, side * (8.96 + rand() * 0.34))
      if (net.nearest(p.x, p.z).edge < 4 || westLakeReserved(p.x, p.z)) continue
      const bank = c.at(s, side * 17)
      const lake = hangzhouInWater(bank.x, bank.z)
      const urban = s > 1326 && s < 3143
      // Right-hand trees by the water lean towards the lake. Leave
      // occasional views between them instead of a continuous green wall.
      if (lake && rand() < 0.24) continue
      const willow = lake && rand() < 0.46
      const kind = willow ? 6 : urban ? 4 + Math.floor(2 * rand()) : Math.floor(4 * rand())
      const yaw = Math.atan2(side * p.tx, side * p.tz) + (rand() - 0.5) * 0.63
      rows.push({
        s,
        x: p.x,
        z: p.z,
        side,
        kind,
        yaw,
        width: (0.86 + rand() * 0.31) * (urban ? 0.82 : 1),
        height: 0.92 + rand() * 0.27,
      })
    }
  }
  // Filter after placement so a wet bank does not reseed every later tree.
  return rows.filter(
    (p) =>
      !hangzhouInWater(p.x, p.z) &&
      !(p.side > 0 && Math.abs(p.s - 2394) < 8.84) &&
      !(p.side < 0 && Math.abs(p.s - 4002) < 8.27),
  )
}

// Local +X faces the road. Cross the lane only with high branches, so a
// chase camera can sit at the outer edge without touching a flat crown.
export function avenueTree(kind: number, loop: Loop) {
  const { avenue: m, compact } = loop
  const b = batch(loop.bark)
  // The second spray has a bottom stem, unlike the side-facing Beishan
  // twig. Grow it upwards on alternating tree prototypes, within one batch.
  const upright = { ...m, crown: loop.plane }
  const lobe = (o: THREE.Vector3, a: number, w: number, h: number, bend: number, gain: number) => {
    if (kind % 2 === 0) foliage(b, upright, o, a, w, h, bend, gain)
    else foliage(b, m, o, a, w, h, bend, gain, true)
  }
  const rand = seeded(4219 + kind * 7919)
  const r = () => 2 * rand() - 1
  const willow = kind === 6,
    city = kind === 4 || kind === 5
  const size = willow ? 0.32 : 0.36 + rand() * 0.09
  const h = willow ? 2.65 : 2.75 + 1.7 * rand()
  const fork = new THREE.Vector3(r() * 0.48, h, r() * 0.67)
  const at = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
  const stem = (points: THREE.Vector3[], radii: number[], n: number) =>
    limb(b, m, points, radii, n, loop.bark)
  const upper = fork.clone().add(at(0.12, 0.5, -0.1))
  stem(
    [
      at(0, 0.05, 0),
      at(0.01, 0.49, 0.02),
      at(fork.x * 0.65 + r() * 0.16, h * 0.61, fork.z * 0.47),
      fork,
      upper,
    ],
    [size * 1.47, size, size * 0.94, size * 1.05, size * 0.59],
    compact ? 7 : 10,
  )
  const arms = compact ? 4 : 5
  for (let i = 0; i < arms; i++) {
    const span = willow
      ? -1.65 + 2.27 * r()
      : i === 0
        ? (city ? 4.62 : 6.6) + rand() * 1.86
        : i === 1
          ? 1.1 + rand() * 1.1
          : i === 2
            ? -1.6 - rand()
            : 2.5 + r() * 1.4
    const dz = i < 2 ? r() * 2.9 : (i === 2 ? -1 : 1) * (2.58 + rand() * 2.2)
    const y = willow ? 4.8 + rand() * 1.79 : (i === 1 ? 10.6 : i === 0 ? 7.65 : 7.32) + 1.62 * rand()
    const knee = at(fork.x + span * 0.132 + 0.51 * r(), h + 0.37 + rand() * 1.25, fork.z + 0.3 * dz)
    const mid = at(
      fork.x * 0.7 + 0.42 * span,
      Math.max(willow ? 3.7 : 5.77, h + (y - h) * 0.58) + r() * 0.26,
      0.62 * dz + 0.7 * r(),
    )
    const end = at(span, y, dz)
    const crook = mid
      .clone()
      .lerp(end, 0.48)
      .add(at(0.26 * r(), 0.59 * r(), 0.75 * r()))
    roundBough(fork, knee, mid, crook, end)
    stem(
      [fork, knee, mid, crook, end],
      [size * 0.79, size * 0.63, size * 0.45, size * 0.29, 0.059],
      compact ? 5 : 7,
    )
    const a = Math.atan2(end.z - mid.z, end.x - mid.x)
    const gain = 0.87 + rand() * 0.64
    if (i === 0 && !willow && (!compact || kind % 2 === 0)) {
      // Lower sprays at the elbows interrupt the line of evenly spaced forks.
      const shoot = knee.clone().lerp(mid, 0.72)
      shoot.y = Math.max(shoot.y, 5.2)
      lobe(shoot, a - 1.43, 3.68, 2.49, 2.24, gain * 0.91)
    }
    if (willow) {
      const w = 3.66 + rand() * 1.8
      const pos = (x: number, y: number) =>
        [end.x + x * Math.cos(a), end.y + y, end.z + x * Math.sin(a)] as [number, number, number]
      b.quad(
        pos(-0.15, -3.19),
        pos(w, -3.55),
        pos(w, 1.12),
        pos(-0.15, 1.25),
        '#829471',
        m.willow,
        0,
        0,
        1,
        1,
        '#d2dfa6',
      )
      foliage(b, m, end, a + 1.35, 5.2, 2.24, 1.94, gain)
      continue
    }
    const wide = (city ? 5.74 : 7.63) + rand() * 1.9
    foliage(b, m, end, a + 1.3 + r() * 0.38, wide, 4.98 + rand() * 1.5, 3.3 + r() * 2.1, gain)
    foliage(b, m, end, a + r() * 0.4, wide * 0.96, 3.38, -4.96, gain * 0.9)
    // Low, fine regrowth breaks the repetitive outline of the arch.
    for (const side of compact ? [i % 2 ? 1 : -1] : [-1, 1]) {
      const theta = a + side * (0.85 + 0.91 * rand())
      const tip = mid
        .clone()
        .add(at(Math.cos(theta) * 1.91, 1.27 + rand() * 1.25, Math.sin(theta) * 2.37))
      const joint = mid.clone().lerp(tip, 0.53)
      joint.y += r() * 0.42
      stem([mid, joint, tip], [size * 0.32, 0.079, 0.026], compact ? 4 : 5)
      lobe(tip, theta, 3.69 + rand(), 2.84, 1.52 * r(), gain * 0.84)
      foliage(b, m, tip, theta + 1.3, 4.52, 3.62, 1.8 * side, gain * 0.83)
    }
  }
  const result = new THREE.Group()
  b.addTo(result)
  return result
}

// A few instanced models cover the whole route. Refresh the visible lists
// on movement, not per camera or per frame. No new GPU buffers at junctions.
export function streetTrees(root: THREE.Group, trees: Tree[], loop: Loop) {
  const groups = Array.from({ length: 7 }, (_, kind) => {
    const points = trees.filter((p) => p.kind === kind)
    const matrices = points.map((p) =>
      new THREE.Matrix4()
        .makeRotationY(p.yaw)
        .scale(new THREE.Vector3(p.width, p.height, p.width))
        .setPosition(p.x, 0, p.z),
    )
    const meshes = avenueTree(kind, loop).children.map((child) => {
      const part = child as THREE.Mesh
      const inst = new THREE.InstancedMesh(part.geometry, part.material, points.length)
      inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
      inst.name = 'lake-tree'
      inst.frustumCulled = false
      inst.count = 0
      root.add(inst)
      return inst
    })
    return { points, matrices, meshes }
  })
  let last: Point[] = []
  const reach = (loop.compact ? 147 : 225) ** 2
  return (focus: Point[]) => {
    if (
      last.length === focus.length &&
      focus.every((p, i) => (p.x - last[i].x) ** 2 + (p.z - last[i].z) ** 2 < 81)
    )
      return
    last = focus
    for (const { points, matrices, meshes } of groups) {
      let count = 0
      for (let i = 0; i < points.length; i++) {
        const { x, z } = points[i]
        if (!focus.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < reach)) continue
        for (const mesh of meshes) mesh.setMatrixAt(count, matrices[i])
        count++
      }
      for (const mesh of meshes) {
        mesh.visible = count > 0
        mesh.count = count
        if (!count) continue
        mesh.instanceMatrix.clearUpdateRanges()
        mesh.instanceMatrix.addUpdateRange(0, count * 16)
        mesh.instanceMatrix.needsUpdate = true
      }
    }
  }
}
