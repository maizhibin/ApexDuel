import type { Circuit } from '../game/circuit.ts'
import { busStops } from '../game/city-data.ts'
import { streetNetwork } from '../game/city-streets.ts'
import { hangzhouNearest } from '../game/hangzhou.ts'
import { seeded } from './graphics.ts'
import type { Loop } from './west-lake-loop.ts'

// Local chainage crosses the start line. All Hangzhou scenery is constructed
// once in the forward frame, including when the whole map is rotated for reverse.
export const west = -240
export const east = 320
export function onBeishan(s: number, length: number) {
  const d = s > length / 2 ? s - length : s
  return d >= west && d < east
}

export function avenueTrees(c: Circuit) {
  const net = streetNetwork()
  const random = seeded(1907)
  const stops = busStops.map(([, x, z]) => {
    const { s } = hangzhouNearest(x, z)
    const p = c.at(s)
    const side = Math.sign((z - p.z) * p.tx - (x - p.x) * p.tz)
    return { side, s: s > c.length / 2 ? s - c.length : s }
  })
  const spacing = c.length / Math.round(c.length / 46)
  const result: { s: number; offset: number }[] = []
  for (const side of [-1, 1]) {
    for (let s = west + 3 + random() * 5; s < east - 2; s += 8.9 + random() * 3.1) {
      const offset = side * (8.84 + random() * 0.42)
      const p = c.at(s, offset)
      const lamp = (s + 22) / spacing
      if (
        net.nearest(p.x, p.z).edge < 4.2 ||
        Math.abs(lamp - Math.round(lamp)) * spacing < 1.2 ||
        stops.some((b) => b.side === side && Math.abs(s - b.s) < 5) ||
        (side > 0 && (Math.abs(s - 8) < 2 || Math.abs(s - 136) < 6)) ||
        (side < 0 && (Math.abs(s - 228) < 6 || Math.abs(s - 34) < 4.8))
      )
        continue
      result.push({ s, offset })
    }
  }
  return result
}

export type Avenue = Loop['avenue']
