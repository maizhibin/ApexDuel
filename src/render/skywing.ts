import type { Material, Object3D } from 'three'
import type { Circuit, Point } from '../game/circuit.ts'
import { type spectators, terrace } from './crowd.ts'
import { batch, lit, paintTexture, solid, type XYZ } from './graphics.ts'

// Distances increase in the original direction on both laps. Each stand
// sweeps around a complete bank, leaving the fence and chevrons in front.
const turns = [
  [174, 319],
  [481, 640],
  [749, 906],
  [1059, 1215],
]
const bays = 9
const front = 21.8
const back = 37.4

export function speedwayStands(c: Circuit, reserve: (zone: Point & { radius: number }) => void) {
  const sign = c.reversed ? -1 : 1
  return turns.map(([start, end], index) => {
    const section = (i: number) => c.at(sign * (start + ((end - start) * i) / bays))
    let low = Infinity,
      high = -Infinity
    // Sample under the whole deck, including between columns. The outside
    // rim rises by several metres on entry, then falls away on exit.
    for (let i = 0; i <= bays; i += 0.125) {
      const p = section(i)
      function across(d: number) {
        return { x: p.x + sign * p.tz * d, z: p.z - sign * p.tx * d }
      }
      reserve({ ...across((front + back) / 2), radius: 9.6 })
      for (let d = front; d <= back + 0.5; d += 2) {
        const { x, z } = across(d)
        const y = c.groundAt(x, z)
        high = Math.max(high, y)
        low = Math.min(low, y)
      }
    }
    const floor = high + 1.1
    const span = Array.from({ length: bays + 1 }, (_, i) => {
      const p = section(i)
      return (d: number, y: number): XYZ => [p.x + sign * p.tz * d, floor + y, p.z - sign * p.tx * d]
    })
    return { span, sign, bottom: low - 0.6 - floor, turn: c.reversed ? turns.length - index : index + 1 }
  })
}

function boards() {
  return solid(
    paintTexture(1024, 128, (ctx) => {
      ctx.fillStyle = '#102139'
      ctx.fillRect(0, 0, 1024, 128)
      ctx.font = 'italic 900 105px Barlow, sans-serif'
      ctx.textAlign = 'center'
      for (let i = 0; i < 4; i++) {
        const x = i * 256
        ctx.save()
        ctx.transform(1, 0, -0.3, 1, x + 19, 0)
        for (const side of [-1, 1]) {
          ctx.fillStyle = '#0088c7'
          ctx.fillRect(118 + side * 95, 0, 20, 128)
          ctx.fillStyle = '#17c4ed'
          ctx.fillRect(125 + side * 78, 0, 6, 128)
        }
        ctx.restore()
        ctx.fillStyle = '#ffffff'
        ctx.fillText(`T${i + 1}`, x + 122, 101, 113)
      }
    }),
  )
}

export function addSpeedway(
  parent: Object3D,
  base: Material,
  stands: ReturnType<typeof speedwayStands>,
  crowd: ReturnType<typeof spectators>,
  atlas?: Material,
) {
  if (!stands.length) return
  const b = batch(base)
  const signs = atlas ?? boards()
  const steel = '#b9d0e0',
    blue = '#0088c7'
  const strip = lit('#d8f5ff', 4)
  const { rows, tread, rise, edge, floor } = terrace
  const landing = (rows - 1) * rise
  // A shallow arch in the front fascia over a straight, lower back edge.
  const wing = (i: number) => 11.6 + 3.6 * Math.sin((Math.PI * i) / bays) ** 2
  for (const { span, sign, bottom, turn } of stands) {
    for (const [i, a] of span.entries()) {
      const top = wing(i)
      const spar = (d: number) => a(front + d, top - 0.2 + ((11 - top) * d) / (back - front))
      b.beam(a(back, landing), a(back, 16.5), 0.52, steel)
      b.beam(spar(back - front), spar(0), 0.45, steel)
      b.beam(a(back, 16.5), a(front, top + 0.65), 0.14, '#f8fafc')
      b.beam(a(front + 2, 0), spar(2), 0.37, steel)
      b.beam(a(front + 2, 7.6), spar(8), 0.33, steel)
      b.beam(a(front + 1, 0.85), a(back, landing + 1.1), 0.11, steel)
      b.beam(a(front, 1.1), a(front, bottom), 0.34, steel)
      if (i === bays) break
      const z = span[i + 1]
      const end = wing(i + 1)
      const left = a(front, 0),
        right = z(front, 0)
      b.quad(
        a(front, bottom),
        z(front, bottom),
        right,
        left,
        '#3a4554',
        undefined,
        0,
        0,
        1,
        1,
        '#9eafba',
      )
      b.quad(a(back, bottom), z(back, bottom), z(back, 7), a(back, 7), '#516175')
      b.quad(
        a(back, 7),
        z(back, 7),
        z(back, 11),
        a(back, 11),
        '#152033',
        undefined,
        0,
        0,
        1,
        1,
        '#61768e',
      )
      b.beam(a(front, 0.22), z(front, 0.22), 0.55, blue)
      b.beam(a(front, -0.64), z(front, -0.64), 0.48, steel)
      // Two portals per terrace, visible in succession through the turn.
      if (i === 1 || i === bays - 2) {
        b.quad(
          left,
          right,
          z(front, 8.85),
          a(front, 8.85),
          lit('#ffffff', 1.5),
          signs,
          (turn - 1) / 4,
          0,
          turn / 4,
          1,
        )
        b.beam(a(front, 8.85), z(front, 8.85), 0.45, steel)
        for (const p of [a, z]) b.beam(p(front, 0), p(front, 8.85), 0.43, steel)
      } else {
        b.beam(a(front, 1.1), z(front, 1.1), 0.12, steel)
        // Keep each block level even when its centreline is banked. Each
        // chord seats two bays; the aisles absorb the widening arc.
        const width = Math.hypot(right[0] - left[0], right[2] - left[2])
        const tx = (sign * (right[0] - left[0])) / width,
          tz = (sign * (right[2] - left[2])) / width
        const point = {
          x: (left[0] + right[0]) * 0.5 - sign * tz * (edge - 0.6),
          z: (left[2] + right[2]) * 0.5 + sign * tx * (edge - 0.6),
          tx,
          tz,
          bend: 0,
          height: left[1] - floor,
        }
        crowd.fill(point, -sign, 2)
      }
      let d = front
      const side = i === 0 ? a : i === bays - 1 ? z : undefined
      for (let row = 0; row < rows; row++) {
        const after = front + 0.6 + (row + 1) * tread
        const h = row * rise
        if (row) b.quad(a(d, h - rise), z(d, h - rise), z(d, h), a(d, h), '#243c55')
        b.quad(a(d, h), z(d, h), z(after, h), a(after, h), '#8191a1')
        if (side) b.quad(side(d, bottom), side(after, bottom), side(after, h), side(d, h), '#606f7c')
        d = after
      }
      b.quad(a(d, landing), z(d, landing), z(back, landing), a(back, landing), '#596675')
      if (side) {
        b.quad(side(d, bottom), side(back, bottom), side(back, landing), side(d, landing), '#546071')
        b.beam(side(front, -0.8), side(back, landing - 0.8), 0.95, blue)
        b.beam(side(front, -1.75), side(back, landing - 1.75), 0.27, steel)
        const lip = side === a ? top : end
        b.quad(side(front, lip), side(back, 11), side(back, 11.4), side(front, lip + 1), steel)
      }
      b.quad(
        a(front, top),
        z(front, end),
        z(back, 11),
        a(back, 11),
        '#65798c',
        undefined,
        0,
        0,
        1,
        1,
        '#243850',
      )
      b.quad(a(front, top), z(front, end), z(front, end + 1), a(front, top + 1), blue)
      b.quad(a(front, top + 1), z(front, end + 1), z(back, 11.4), a(back, 11.4), '#eef6fc')
      b.quad(a(back, 11), z(back, 11), z(back, 11.4), a(back, 11.4), steel)
      b.beam(a(front, top + 1), z(front, end + 1), 0.5, '#eaf8ff')
      b.beam(a(front, top - 0.48), z(front, end - 0.48), 0.3, steel)
      b.beam(a(front, top - 0.67), z(front, end - 0.67), 0.12, strip)
    }
    b.addTo(parent)
  }
}
