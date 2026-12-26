import { clamp, wrap } from './circuit.ts'
import type { Car, Race } from './race.ts'

type Level = 0 | 1 | 2
type Sides = { left: Level; right: Level }

// Measure in the road's local frame. A following car on the same line in a
// hairpin should not appear beside the driver as the road turns underneath it.
function proximity(car: Car, other: Car, distance: number, bend: number, previous: Level): Level {
  const lateral = other.offset - car.offset
  const held = previous !== 0
  if (Math.abs(lateral) < (car.spec.width + other.spec.width) * (held ? 0.23 : 0.29)) return 0

  const sin = Math.sin(car.yaw)
  const cos = Math.cos(car.yaw)
  const s = Math.sin(other.yaw)
  const c = Math.cos(other.yaw)
  // Project both rectangles, including sideways cars. Convert centre-line
  // distance to metres in the lane halfway between the two vehicles.
  const width =
    (car.spec.width * cos +
      car.spec.length * Math.abs(sin) +
      other.spec.width * c +
      other.spec.length * Math.abs(s)) /
    2
  const room = Math.abs(lateral) - width
  if (room > (held ? 4.25 : 3.9)) return 0
  const span =
    (car.spec.length * cos +
      car.spec.width * Math.abs(sin) +
      other.spec.length * c +
      other.spec.width * Math.abs(s)) /
    2
  const radius = 1 - bend * (car.offset + other.offset) * 0.5
  const gap = distance * radius
  if (gap > span + (held ? 0.25 : 0)) return 0
  const behind = -gap - span
  if (behind <= 0) return 2

  const egoSpeed = (car.speed * cos - car.slip * sin) / (1 - bend * car.offset)
  const rivalSpeed = (other.speed * c - other.slip * s) / (1 - bend * other.offset)
  const closing = (rivalSpeed - egoSpeed) * radius
  // A quarter second's warning if a fast car is about to reach our flank.
  // Separate entry and release distances avoid blinking on a threshold.
  const squeeze =
    Math.sign(lateral) * (car.speed * sin + car.slip * cos - other.speed * s - other.slip * c)
  const danger = previous === 2
  if (
    behind <= (danger ? 0.45 : 0) + clamp(closing * 0.24, 0, 3) &&
    (danger || room - clamp(squeeze * 0.24, 0, 1.5) < 1.15)
  )
    return 2
  if (behind <= (held ? 2.15 : 1.6) + clamp(closing * 1.1, 0, 12)) return 1
  return 0
}

// One history per viewer, one entry per rival. The strongest warning wins
// on each side. Reuse the output and never write to the simulation.
export function blindSpots() {
  const levels: Level[] = []
  const sides: Sides = { left: 0, right: 0 }
  return (race: Race, car: Car): Readonly<Sides> => {
    sides.left = sides.right = 0
    if (race.phase !== 'racing' || race.trial || car.finish !== null) {
      levels.length = 0
      return sides
    }
    const { length, at } = race.circuit
    let bend: number | undefined
    for (const other of race.cars) {
      if (other === car) continue
      const gap = wrap(other.distance - car.distance + length / 2, length) - length / 2
      if (other.finish !== null || gap < -28 || gap > 9 || Math.abs(car.offset - other.offset) > 10) {
        levels[other.id] = 0
        continue
      }
      bend ??= at(car.distance).bend
      const level = proximity(car, other, gap, bend, levels[other.id] ?? 0)
      levels[other.id] = level
      const side = other.offset < car.offset ? 'left' : 'right'
      if (level > sides[side]) sides[side] = level
    }
    return sides
  }
}
