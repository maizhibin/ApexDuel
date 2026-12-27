import { clamp, wrap } from './circuit.ts'
import { driverPose } from './city-drive.ts'
import { trafficPoint } from './city-traffic.ts'
import type { Car, Race } from './race.ts'

type Level = 0 | 1 | 2
type Sides = { left: Level; right: Level }

// Unroll the bend before projecting onto the driver's axes. A following
// car on the same line in a hairpin should not appear beside the driver.
function proximity(
  car: Car,
  other: Car,
  gap: number,
  lateral: number,
  bend: number,
  previous: Level,
): Level {
  const held = previous !== 0
  if (Math.abs(lateral) < (car.spec.width + other.spec.width) * (held ? 0.23 : 0.29)) return 0

  const s = Math.sin(other.yaw - car.yaw)
  const c = Math.cos(other.yaw - car.yaw)
  const width = (car.spec.width + other.spec.width * Math.abs(c) + other.spec.length * Math.abs(s)) / 2
  const room = Math.abs(lateral) - width
  if (room > (held ? 4.25 : 3.9)) return 0
  const span = (car.spec.length + other.spec.length * Math.abs(c) + other.spec.width * Math.abs(s)) / 2
  if (gap > span + (held ? 0.25 : 0)) return 0
  const behind = -gap - span
  if (behind <= 0) return 2

  const closing =
    (other.speed * c - other.slip * s) / (1 - bend * other.offset) - car.speed / (1 - bend * car.offset)
  // A quarter second's warning if a fast car is about to reach our flank.
  // Separate entry and release distances avoid blinking on a threshold.
  const squeeze = Math.sign(lateral) * (car.slip - other.speed * s - other.slip * c)
  const danger = previous === 2
  if (
    behind <= (danger ? 0.45 : 0) + clamp(closing * 0.24, 0, 3) &&
    (danger || room - clamp(squeeze * 0.24, 0, 1.5) < 1.15)
  )
    return 2
  if (behind <= (held ? 2.15 : 1.6) + clamp(closing * 1.1, 0, 12)) return 1
  return 0
}

// A free driver may turn onto a side street, cross the ring road or make a
// U-turn. Project nearby bodies onto the driver's actual heading. A bus has
// a longer blind spot than a car, even after the front axle passes.
function streetWarnings(race: Race, car: Car, levels: Level[], sides: Sides) {
  const { circuit } = race
  const eye = driverPose(circuit, car)
  const heading = Math.atan2(eye.tx, -eye.tz) + car.yaw
  const tx = Math.sin(heading),
    tz = -Math.cos(heading)
  function report(
    id: number,
    body: { width: number; length: number },
    p: typeof eye,
    yaw: number,
    speed: number,
  ) {
    const held = !!levels[id]
    levels[id] = 0
    const x = p.x - eye.x,
      z = p.z - eye.z
    if (x * x + z * z > 32 ** 2) return
    const side = z * tx - x * tz
    const distance = Math.abs(side)
    if (distance > 8 || distance < (body.width + car.spec.width) * (held ? 0.23 : 0.29)) return
    const angle = Math.atan2(p.tx, -p.tz) + yaw - heading
    const cos = Math.cos(angle),
      sin = Math.abs(Math.sin(angle))
    const room = distance - (car.spec.width + body.width * Math.abs(cos) + body.length * sin) / 2
    if (room > (held ? 4.25 : 3.9)) return
    const span = (car.spec.length + body.length * Math.abs(cos) + body.width * sin) / 2
    const gap = x * tx + z * tz
    if (gap > span + (held ? 0.25 : 0)) return
    const behind = -gap - span
    const closing = Math.max(0, speed * cos - car.speed)
    if (behind > (held ? 2.15 : 1.6) + Math.min(closing * 1.1, 12)) return
    const level = behind <= 0 || (room < 1.15 && behind <= Math.min(closing * 0.24, 3)) ? 2 : 1
    levels[id] = level
    const edge = side < 0 ? 'left' : 'right'
    if (level > sides[edge]) sides[edge] = level
  }
  if (race.tour)
    for (const other of race.cars) {
      if (car === other) continue
      if (other.finish !== null) levels[other.id] = 0
      else report(other.id, other.spec, driverPose(circuit, other), other.yaw, other.speed)
    }
  for (const v of race.traffic) {
    const id = race.cars.length + v.id
    if (
      !v.branch &&
      Math.abs(
        wrap(v.distance - car.distance + circuit.length / 2, circuit.length) - circuit.length / 2,
      ) > 78
    ) {
      levels[id] = 0
      continue
    }
    report(id, v, trafficPoint(circuit, v), v.yaw, v.speed)
  }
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
    if (race.tour || race.traffic.length) streetWarnings(race, car, levels, sides)
    if (race.tour) return sides
    const { length, at } = race.circuit
    const cos = Math.cos(car.yaw)
    const sin = Math.sin(car.yaw)
    let bend: number | undefined
    for (const other of race.cars) {
      if (other === car) continue
      const gap = wrap(other.distance - car.distance + length / 2, length) - length / 2
      const dx = other.offset - car.offset
      if (other.finish !== null || Math.abs(gap) > 28 || Math.abs(dx) > 28) {
        levels[other.id] = 0
        continue
      }
      bend ??= at(car.distance).bend
      const along = gap * (1 - bend * (car.offset + other.offset) * 0.5)
      const lateral = dx * cos - along * sin
      const level = proximity(car, other, along * cos + dx * sin, lateral, bend, levels[other.id] ?? 0)
      levels[other.id] = level
      const side = lateral < 0 ? 'left' : 'right'
      if (level > sides[side]) sides[side] = level
    }
    return sides
  }
}
