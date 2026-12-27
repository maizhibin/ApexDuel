import type { Group } from 'three'
import { asphaltEdge, type Circuit, type Point } from '../game/circuit.ts'
import { streetNetwork } from '../game/city-streets.ts'
import { hangzhouBridges, hangzhouInWater, hangzhouJunctions, hangzhouRoadAt } from '../game/hangzhou.ts'
import { onBeishan } from './beishan.ts'
import { sectors } from './city-sectors.ts'
import { type Batch, lit, paintTexture, seeded, solid, tile, type XYZ } from './graphics.ts'
import { manholes } from './lake-asphalt.ts'
import { place } from './road.ts'
import type { Surfaces } from './surfaces.ts'
import type { Loop } from './west-lake-loop.ts'

function paving(avenue = false) {
  const pavement = solid(
    tile(
      paintTexture(256, 256, (ctx) => {
        const rand = seeded(441)
        ctx.fillStyle = avenue ? '#757369' : '#969598'
        ctx.fillRect(0, 0, 256, 256)
        for (let j = 0; j < 8; j++)
          for (let i = -1; i < 4; i++) {
            const value = avenue ? 148 + Math.floor(rand() * 34) : 172 + ((i * 11 + j * 23 + 17) % 17)
            ctx.fillStyle = `rgb(${value + 1} ${value} ${value - 3})`
            ctx.fillRect(i * 64 + (j % 2) * 32 + 1, j * 32 + 1, 62, 30)
            ctx.fillStyle = '#ffffff42'
            ctx.fillRect(i * 64 + (j % 2) * 32, j * 32 + 1, 62, 1)
          }
        const band = avenue ? 156 : 68
        ctx.fillStyle = avenue ? '#b29862' : '#c9ac68'
        ctx.fillRect(band, 0, avenue ? 19 : 26, 256)
        ctx.fillStyle = avenue ? '#e1c68e' : '#ecd599'
        for (let k = band + 4; k < band + (avenue ? 18 : 25); k += 6) ctx.fillRect(k, 0, 2, 256)
        ctx.fillStyle = avenue ? '#b8b7ad' : '#e4e1db'
        ctx.fillRect(0, 0, 14, 256)
        for (let i = 0; i < 256; i += 64) {
          ctx.fillStyle = '#85858a'
          ctx.fillRect(0, i, 15, 2)
        }
        if (avenue) {
          const grain = ctx.getImageData(0, 0, 256, 256)
          for (let i = 0; i < grain.data.length; i += 4) {
            const shift = (rand() - 0.5) * 38 - ((i / 4) % 256 < 4 ? 24 : 0)
            for (let k = 0; k < 3; k++) grain.data[i + k] += shift
          }
          ctx.putImageData(grain, 0, 0)
          const shade = ctx.createLinearGradient(0, 0, 256, 0)
          shade.addColorStop(0, '#251a0b3d')
          shade.addColorStop(0.3, '#38281300')
          shade.addColorStop(0.85, '#37231100')
          shade.addColorStop(1, '#2019087a')
          ctx.fillStyle = shade
          ctx.fillRect(0, 0, 256, 256)
        }
      }),
    ),
  )
  if (avenue) pavement.name = 'pavement-detail'
  return pavement
}

function crosswalk(b: Batch, c: Circuit, s: number, mat: Surfaces) {
  const point = c.at(s)
  for (let i = -8; i <= 8; i++) {
    const x = i * 0.858
    b.quad(
      place(point, x - 0.225, 0.017, -1.84),
      place(point, x + 0.225, 0.017, -1.84),
      place(point, x + 0.225, 0.017, 1.84),
      place(point, x - 0.225, 0.017, 1.84),
      '#e7e7e1',
      mat.paint,
    )
  }
  for (const sign of [-1, 1]) {
    const p = c.at(s - sign * 3.35)
    b.quad(
      place(p, 0.18 * sign, 0.018, -0.17),
      place(p, 7.29 * sign, 0.018, -0.17),
      place(p, 7.29 * sign, 0.018, 0.17),
      place(p, 0.18 * sign, 0.018, 0.17),
      '#f5f1e8',
      mat.paint,
      0,
      0,
      5,
      1,
    )
    for (const lane of [1.97, 5.63]) {
      const arrow = c.at(s - sign * 14.5)
      const pt = (x: number, z: number) => place(arrow, sign * (lane + x), 0.019, z * sign)
      b.quad(pt(-0.147, -2.9), pt(0.147, -2.9), pt(0.147, 0.9), pt(-0.147, 0.9), '#ebebe5', mat.paint)
      b.quad(pt(-0.72, 0.45), pt(0.72, 0.45), pt(0, 3.1), pt(0, 3.1), '#ebebe5', mat.paint)
    }
  }
}

export function cityRoads(root: Group, c: Circuit, mat: Surfaces, loop: Loop) {
  const roads = sectors(root, mat.base, 355, 592)
  const sidewalk = paving()
  const promenade = paving(true)
  const addCover = manholes(c)
  const net = streetNetwork()
  const count = Math.ceil(c.length / 3.1)
  const step = c.length / count
  const half = asphaltEdge
  let prev = c.at(0)
  for (let i = 0; i < count; i++) {
    const s = i * step
    const p = prev,
      q = c.at(s + step)
    prev = q
    const b = roads.at(p.x, p.z)
    b.quad(
      place(p, -half),
      place(p, half),
      place(q, half),
      place(q, -half),
      '#ffffff',
      mat.road,
      0,
      s / 31.2,
      1,
      (s + step) / 31.2,
    )
    addCover(b, s)
    const bridge = hangzhouBridges.some((j) => Math.abs(s - j.s) < 31)
    for (const sign of [-1, 1]) {
      const a = sign * half,
        outer = sign * 11.45
      const retail = s > 1642 && s < 3136
      if (retail) {
        // The shopfronts of Qingchun and Yan'an open onto stone squares,
        // not strips of grass. Keep this inset below connecting streets.
        const apron = sign * 38
        b.quad(
          place(p, outer, -0.039),
          place(p, apron, -0.039),
          place(q, apron, -0.039),
          place(q, outer, -0.039),
          '#e0dcd1',
          loop.walk,
          0,
          s / 4.25,
          6,
          (s + step) / 4.25,
        )
      }
      const mid = place(p, sign * 9.9, 0, step / 2)
      const open = net.nearest(mid[0], mid[2]).edge < 1.9
      if (open) {
        b.quad(
          place(p, a, -0.012),
          place(p, outer, -0.012),
          place(q, outer, -0.012),
          place(q, a, -0.012),
          '#f8f8f6',
          mat.gravel,
          0,
          s / 9,
          0.44,
          (s + step) / 9,
        )
        continue
      }
      b.quad(place(p, a, -0.1), place(q, a, -0.1), place(q, a, 0.125), place(p, a, 0.125), '#929293')
      b.quad(
        place(p, a, 0.125),
        place(p, outer, 0.125),
        place(q, outer, 0.125),
        place(q, a, 0.125),
        '#fcfcf9',
        onBeishan(s, c.length) ? promenade : loop.walk,
        0,
        s / 3.65,
        1,
        (s + step) / 3.65,
      )
      b.quad(
        place(q, outer, -2.3),
        place(p, outer, -2.3),
        place(p, outer, 0.125),
        place(q, outer, 0.125),
        '#787773',
      )
      if (retail) {
        // Follow the pedestrian route round the tree pits. Stop the tactile
        // strip where a side street interrupts the raised pavement.
        const d = sign * 10.57
        const panel = (u: number, v: number, y: number, tint: string) => {
          b.quad(place(p, d + u, y), place(p, d + v, y), place(q, d + v, y), place(q, d + u, y), tint)
        }
        panel(-0.187, 0.187, 0.132, '#ac9359')
        for (const j of [-0.122, 0, 0.122]) panel(j - 0.023, j + 0.023, 0.137, '#d8bb7b')
      }
      if (bridge) {
        const angle = Math.atan2(p.tx, -p.tz)
        b.box(place(p, sign * 10.87, 0.67), 0.36, 1.1, 0.36, '#aaa49a', angle)
        b.box(place(p, sign * 10.87, 1.235), 0.43, 0.12, 0.43, '#d0cbc0', angle)
        for (const [h, w] of [
          [0.29, 0.27],
          [0.97, 0.21],
        ])
          b.beam(place(p, sign * 10.87, h), place(q, sign * 10.87, h), w, '#c6bfb2')
        for (const j of [0.33, 0.67])
          b.beam(
            place(p, sign * 10.87, 0.29, step * j),
            place(p, sign * 10.87, 0.92, step * j),
            0.127,
            '#b3aa9d',
          )
      }
    }
  }
  let last = -100
  for (const j of hangzhouJunctions) {
    if (
      j.s - last < 48 ||
      j.name === hangzhouRoadAt(j.s).name ||
      hangzhouBridges.some((b) => Math.abs(b.s - j.s) < 59)
    )
      continue
    const p = c.at(j.s)
    crosswalk(roads.at(p.x, p.z), c, j.s, mat)
    last = j.s
  }

  // Side streets are real joined road segments. The slightly lower verge is
  // below all the asphalt, so intersecting streets leave the junction open.
  const side = sectors(root, mat.base, 370, 416)
  const roadY = -0.025
  for (const [index, way] of net.ways.entries()) {
    const { points, halfWidth: r } = way
    const tint = lit('#f0f1f3', 0.92 + (index % 5) * 0.018)
    let run = 0
    for (let i = 1; i < points.length; i++) {
      const p = points[i - 1],
        q = points[i]
      const length = Math.hypot(q.x - p.x, q.z - p.z)
      if (length < 0.08) continue
      const tx = (q.x - p.x) / length,
        tz = (q.z - p.z) / length
      const b = side.at(p.x, p.z)
      const pt = (x: number, y: number, d: number): XYZ => [
        p.x + tx * d - tz * x,
        y,
        p.z + tz * d + tx * x,
      ]
      const wide = r + 1.9
      b.quad(
        pt(-wide, -0.047, -1.1),
        pt(wide, -0.047, -1.1),
        pt(wide, -0.047, length + 1.1),
        pt(-wide, -0.047, length + 1.1),
        '#b4b1ab',
        sidewalk,
        0,
        run / 5,
        3,
        (run + length) / 5,
      )
      const y = roadY - 0.0004 * (index % 11)
      b.quad(
        pt(-r, y, -0.014),
        pt(r, y, -0.014),
        pt(r, y, length + 0.014),
        pt(-r, y, length + 0.014),
        tint,
        mat.gravel,
        0,
        run / 14,
        r / 4,
        (run + length) / 14,
      )
      if (r >= 4.1 && length > 10) {
        for (const x of [-r + 0.19, 0, r - 0.19])
          b.quad(
            pt(x - 0.064, -0.014, 2.6),
            pt(x + 0.064, -0.014, 2.6),
            pt(x + 0.064, -0.014, length - 2.6),
            pt(x - 0.064, -0.014, length - 2.6),
            x === 0 ? '#f2b640' : '#d1cfc3',
            mat.paint,
          )
      }
      // Canal crossings on the smaller streets. Xiling Bridge and the
      // six Yanggong bridges have their own stonework in the main scene.
      if (way.name === '支路') {
        const count = Math.ceil(length / 3)
        const step = length / count
        for (let j = 0; j < count; j++) {
          const start = j * step,
            end = start + step
          const [cx, , cz] = pt(0, 0, start + step / 2)
          if (!hangzhouInWater(cx, cz)) continue
          for (const sign of [-1, 1]) {
            const post = sign * (wide - 0.19)
            const [x, , z] = pt(post, 0, start)
            if (net.nearest(x, z).edge < 1.2) continue
            b.quad(
              pt(post, -1.6, start),
              pt(post, -1.6, end),
              pt(post, 0, end),
              pt(post, 0, start),
              '#6e7472',
            )
            b.beam(pt(post, -0.06, start), pt(post, 1, start), 0.24, '#adb2ac')
            for (const h of [0.38, 0.9]) b.beam(pt(post, h, start), pt(post, h, end), 0.16, '#c6c6bc')
          }
        }
      }
      run += length
    }
    for (const p of points) cap(side.at(p.x, p.z), p, r, mat)
  }
  return [roads.finish(), side.finish()]
}
function cap(b: Batch, p: Point, r: number, mat: Surfaces) {
  const centre: XYZ = [p.x, -0.035, p.z]
  const at = (angle: number): XYZ => [p.x + Math.cos(angle) * r, centre[1], p.z + Math.sin(angle) * r]
  for (let j = 0; j < 5; j++) {
    const a = Math.PI * 0.4 * j
    b.quad(centre, at(a), at(a + 0.2 * Math.PI), at(a + 0.4 * Math.PI), '#e3e4e5', mat.gravel)
  }
}
