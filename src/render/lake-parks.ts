import type { Circuit, Point } from '../game/circuit.ts'
import { streetNetwork } from '../game/city-streets.ts'
import { hangzhouInWater, hangzhouNearest } from '../game/hangzhou.ts'
import { type Batch, lit, seeded, type XYZ } from './graphics.ts'
import { place } from './road.ts'
import type { Surfaces } from './surfaces.ts'
import { westLakeReserved } from './west-lake-landmarks.ts'
import type { Loop } from './west-lake-loop.ts'

// Low cover can fill the broad sight corridors that are reserved for views
// of the tower and bridges. The upper canopy stays out of those corridors.
export function gardenBanks(c: Circuit, at: (x: number, z: number) => Batch, mat: Surfaces, loop: Loop) {
  const net = streetNetwork()
  const rand = seeded(8632)
  const gates = [
    // Chainage, side, width, depth. Join the actual pavement to the courtyards.
    [4002, -1, 12.86, 20.41],
    [4110, 1, 14, 19.16],
    [6193, 1, 15, 23.1],
    [9600, 1, 4.28, 18.43],
    [10919, -1, 19.86, 25.69],
  ]
  for (const [s, side, width, depth] of gates) {
    const p = c.at(s)
    const pt = (d: number, t: number, h: number) => place(p, d * side, h, (t * width) / 2)
    const b = at(p.x, p.z)
    // A short sloping threshold keeps the path above the adjoining grass.
    b.quad(
      pt(11.43, -1, 0.127),
      pt(11.43, 1, 0.127),
      pt(depth, 1, 0.027),
      pt(depth, -1, 0.027),
      '#d1cec2',
      loop.deck,
      0,
      0,
      width / 3,
      (depth - 11.43) / 3,
    )
    for (const sign of [-1, 1]) {
      b.beam(pt(11.53, sign, 0.164), pt(depth, sign, 0.071), 0.177, '#b4b0a1')
    }
  }
  const nearGate = (s: number, side: number, extra: number) =>
    gates.some(([mid, k, w]) => side === k && Math.abs(mid - s) < w / 2 + extra)
  function patch(p: Point, angle: number, width: number, height: number, trees: boolean) {
    const b = at(p.x, p.z)
    const color = lit(
      rand() < 0.34 ? '#dfd79c' : rand() < 0.64 ? '#c1d3bc' : '#d7dcae',
      0.78 + 0.47 * rand(),
    )
    const turn = rand() < 0.5 ? 1 : -1
    const co = Math.cos(angle),
      sn = Math.sin(angle)
    const point = (t: number, y: number, d = 0): XYZ => [
      p.x + co * width * (t - 0.5) * turn - sn * d,
      y - 0.16,
      p.z + sn * width * (t - 0.5) * turn + co * d,
    ]
    const low = trees ? 0.364 : 0.008,
      high = trees ? 0.996 : 0.356
    const panels = trees ? 3 : 2
    const curv = (t: number) => Math.sin(t * Math.PI) * width * 0.136
    // Slightly bowed faces preserve parallax and give the planting depth
    // where it meets the canal, including the view from a junction.
    for (let i = 0; i < panels; i++) {
      const a = i / panels,
        v = (i + 1) / panels
      const up = (t: number) => point(t, height, curv(t) + height * 0.118)
      b.quad(
        point(a, 0, curv(a)),
        point(v, 0, curv(v)),
        up(v),
        up(a),
        lit(color, trees ? 0.47 : 0.36),
        loop.garden,
        a,
        low,
        v,
        high,
        color,
      )
    }
    if (trees) {
      // Intersect the crown in depth, with a second uneven silhouette
      // facing the other approach. Avoid tall, edge-on strips.
      const cross = (t: number, y: number) => point(0.56 + 0.13 * (t - 0.5), y, (t - 0.5) * width * 0.78)
      b.quad(
        cross(0, 0),
        cross(1, 0),
        cross(1, height * 0.92),
        cross(0, height * 0.94),
        lit(color, 0.35),
        loop.garden,
        0.999,
        0.364,
        0.001,
        0.995,
        color,
      )
    }
    if (!trees || !loop.compact) {
      const r = trees ? 0.147 : 0.201
      b.quad(
        point(0.04, 0, -width * r),
        point(0.96, 0, -width * r),
        point(0.96, height * 0.72, 0),
        point(0.04, height * 0.81, 0),
        lit(color, 0.35),
        loop.garden,
        0.992,
        0.008,
        0.008,
        0.356,
        color,
      )
    }
    if (!hangzhouInWater(p.x, p.z)) {
      const d = trees ? 0.24 : 0.27
      const shadow = (t: number, r: number) => point(t, 0.115, width * r)
      b.quad(shadow(0.083, -d), shadow(0.917, -d), shadow(1, d), shadow(0, d), '#383520', mat.shadow)
    }
  }
  for (const side of [-1, 1]) {
    for (let s = 4; s < c.length; s += 4.1 + rand() * 2.83) {
      if (c.heightAt(s) > 0.01 || nearGate(s, side, 3.22)) continue
      const stop = s > 280 && s < 1350
      const busy = s > 1300 && s < 3270
      const shore = side === 1
      const open =
        stop || s > 10575 || (s > 3200 && s < 4490) || (s > 5050 && s < 6430) || (s > 7300 && s < 10575)
      if (!open || (busy && !shore)) continue
      const d = 12.84 + rand() * 2.6
      const p = c.at(s, d * side)
      const wet = hangzhouInWater(p.x, p.z)
      if (wet || net.nearest(p.x, p.z).edge < 3.47) continue
      const reserved = westLakeReserved(p.x, p.z)
      const a = Math.atan2(p.tz, p.tx) + (rand() - 0.5) * 0.57
      if (!shore && s > c.length - 231) continue
      if (reserved || rand() < 0.79)
        patch(p, a, 4.4 + rand() * 2.57, 0.93 + rand() * (reserved ? 0.59 : 1.44), false)
      if (!reserved && rand() > 0.6) continue
      const q = c.at(s, side * (17.32 + rand() * 10.7))
      if (
        hangzhouInWater(q.x, q.z) ||
        net.nearest(q.x, q.z).edge < 4.42 ||
        hangzhouNearest(q.x, q.z).distance < 15.5
      )
        continue
      const trees = !westLakeReserved(q.x, q.z) && rand() < 0.49 && Math.abs(s - 5280) > 63
      const width = trees ? 8.86 + rand() * 7.5 : 4.97 + rand() * 4.58
      if (nearGate(s, side, width * 0.61)) continue
      patch(
        q,
        a + 0.71 * rand(),
        width,
        trees ? width * (0.69 + rand() * 0.32) : 1.67 + rand() * 0.91,
        trees,
      )
    }
  }
  // Short bands of low vegetation behind the view stops, including the
  // peninsula between Long Bridge Park's inlet and the pavilion.
  for (const [s, side, length] of [
    [5894, 1, 281],
    [5290, 1, 121],
    [10919, -1, 148],
    [9600, 1, 118],
    [4110, 1, 145],
    [6306, -1, 155],
    [8860, 1, 510],
    [10481, 1, 172],
  ]) {
    for (let i = 0; i < length / 2; i++) {
      const pos = s + length * (rand() - 0.5)
      const dist = 25 + rand() * 43
      const p = c.at(pos, dist * side)
      if (
        nearGate(pos, side, 6) ||
        net.nearest(p.x, p.z).edge < 5.6 ||
        hangzhouInWater(p.x, p.z) ||
        hangzhouNearest(p.x, p.z).distance < 19
      )
        continue
      const trees = !westLakeReserved(p.x, p.z) && rand() < 0.44 && Math.abs(pos - 5280) > 66
      const width = trees ? 9 + rand() * 7.63 : 4.31 + rand() * 6.12
      patch(
        p,
        Math.atan2(p.tz, p.tx) + rand() * 1.53,
        width,
        trees ? width * 0.76 : 1.1 + rand() * 1.28,
        trees,
      )
    }
  }
  // Low hedges along the near edge of the Guo Villa garden. The water mask
  // cuts in from both sides of the gate and leaves only a narrow ribbon.
  for (const sign of [-1, 1])
    for (let i = 0; i < 7; i++) {
      const p = c.at(9600 + sign * (4 + i * 3.16), 13.4 + rand())
      if (!hangzhouInWater(p.x, p.z) && net.nearest(p.x, p.z).edge > 3)
        patch(p, Math.atan2(p.tz, p.tx) + rand() * 0.28, 4.2 + rand(), 1.08 + rand() * 0.54, false)
    }
  // Close the far end of the stone archway with camphor and a low border.
  for (const d of [39, 56])
    for (let i = -2; i <= 2; i++) {
      const p = c.at(4110 + i * 7.8, d)
      if (net.nearest(p.x, p.z).edge < 5) continue
      patch(
        p,
        Math.atan2(p.tz, p.tx) + rand() * 0.36,
        11.7 + rand() * 6.2,
        d > 40 ? 12.9 + rand() * 6.7 : 1.67 + rand() * 0.88,
        d > 40,
      )
    }
  // The narrow ribbon beside the water gets crossed tufts at mixed heights.
  // Share the near shrub cells, especially on mobile. A probe only on the
  // waterline misses the open grass in front of Changqiao and Xizhao Hill.
  const tuftRand = seeded(7721)
  for (const [start, end] of [
    [331, 1190],
    [3250, 4470],
    [5050, 6410],
    [7330, 10563],
    [11010, 11890],
  ]) {
    for (let s = start; s < end; s += 2.19 + tuftRand() * 1.8) {
      if (c.heightAt(s) > 0.01) continue
      const lookout = s > 5100 && s < 6300
      for (const side of [-1, 1]) {
        if (nearGate(s, side, 1.87)) continue
        const edge = c.at(s, side * 22.8)
        if (!(lookout && side > 0) && !hangzhouInWater(edge.x, edge.z)) continue
        const distances = [12.76 + tuftRand() * 2.78, 16.3 + tuftRand() * 6.5]
        if (lookout && side > 0) distances.push(22.4 + tuftRand() * 15.1, 38.5 + tuftRand() * 18)
        for (const d of distances) {
          const p = c.at(s, side * d)
          if (hangzhouInWater(p.x, p.z) || net.nearest(p.x, p.z).edge < 2.34) continue
          const b = at(p.x, p.z)
          const h = 0.44 + tuftRand() * 0.47,
            w = 0.76 + tuftRand() * 0.77
          const a = Math.atan2(p.tz, p.tx) + tuftRand() * 1.26 - 0.63
          const color = lit('#d1d79f', 0.69 + tuftRand() * 0.68)
          const faces = loop.compact && d > 17 ? 1 : 2
          for (let i = 0; i < faces; i++) {
            const theta = a + i * 1.49,
              x = Math.cos(theta) * w,
              z = Math.sin(theta) * w
            b.quad(
              [p.x - x, -0.163, p.z - z],
              [p.x + x, -0.163, p.z + z],
              [p.x + x, h, p.z + z],
              [p.x - x, h, p.z - z],
              '#839751',
              loop.tuft,
              0.018,
              0.013,
              0.982,
              0.985,
              color,
            )
          }
        }
      }
    }
  }
  // Weathered capstones, posts and open iron rails at the exposed water's edge.
  // Leave space for every side road, including both ends of the Bai Causeway.
  for (const [start, end] of [
    [323, 730],
    [783, 1220],
    [3012, 3512],
    [5166, 5443],
    [10947, 11949],
  ]) {
    const span = 2.73
    for (let s = start; s < end; s += span) {
      const p = c.at(s, 11.22),
        q = c.at(s + span, 11.22)
      const r = c.at(s + 1, 14)
      if (!hangzhouInWater(r.x, r.z) || p.height > 0.01 || net.nearest(p.x, p.z).edge < 4.21) continue
      const b = at(p.x, p.z)
      const a = Math.atan2(p.tz, p.tx)
      b.box([p.x, 0.605, p.z], 0.171, 0.963, 0.167, '#62594b', a)
      b.box([p.x, 1.091, p.z], 0.187, 0.091, 0.185, '#b3a081', a)
      for (const y of [0.34, 0.97]) {
        b.beam([p.x, y, p.z], [q.x, y, q.z], y > 0.5 ? 0.089 : 0.063, '#494536')
      }
      if (!loop.compact) {
        for (let i = 1; i < 6; i++) {
          const x = p.x + ((q.x - p.x) * i) / 6,
            z = p.z + ((q.z - p.z) * i) / 6
          b.beam([x, 0.34, z], [x, 0.97, z], 0.035, '#524d40')
        }
      }
    }
  }
}
