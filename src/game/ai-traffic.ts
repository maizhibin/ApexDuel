import { type Circuit, clamp, mix, wrap } from './circuit.ts'
import type { TrafficCar } from './city-traffic.ts'
import { hasKerb, kerbProfile } from './cross-section.ts'
import type { Car } from './race.ts'
import { tyreGrip } from './vehicles.ts'

type Traffic = {
  ordinary?: boolean
  tight?: boolean
  other: Pick<Car, 'id' | 'offset' | 'speed'>
  gap: number
  left: number
  right: number
  side: number
  alongside: boolean
  nose: number
  halfWidth: number
  drift: number
}

export function lateralSpeed(car: Car) {
  return car.speed * Math.sin(car.yaw) + car.slip * Math.cos(car.yaw)
}

const laneMargin = 1.45

function passingWidth(car: Car, other: Car, cos: number, sin: number) {
  return (car.spec.width + other.spec.width * Math.abs(cos) + other.spec.length * Math.abs(sin)) * 0.5
}

// Check the free side of every projected car and the midpoint of any gap
// between two. Preserve an overlapping rival's lane before making a pass.
function chooseLane(car: Car, traffic: Traffic[], line: number, left: number, edge: number) {
  const lanes = [line, left, edge]
  for (const t of traffic) {
    lanes.push(t.left, t.right)
    for (const u of traffic) {
      const width = u.other.offset - t.other.offset
      if (width > 4.7 && width < 7) lanes.push((t.right + u.left) * 0.5)
    }
  }
  let chosen = line
  let best = Infinity
  for (const x of lanes) {
    if (x < left || x > edge) continue
    let cost = Math.abs(x - line) * 0.55 + Math.abs(x - car.offset) * 0.45
    for (const t of traffic) {
      const side = Math.sign(x - t.other.offset)
      const intrusion = Math.max(0, Math.min(x - t.left, t.right - x))
      cost += intrusion ** 2 * (t.alongside ? 250 : 18)
      if (t.side && t.side !== side) cost += t.alongside ? 5000 : 8
    }
    if (cost < best) {
      chosen = x
      best = cost
    }
  }
  return chosen
}

// Keep each pass on the chosen side until the rear bumper has cleared.
// Distances wrap across the start line, including when lapping the field.
export function racecraft(
  circuit: Circuit,
  patience: number,
  plan: (d: number) => number,
  street: readonly TrafficCar[] = [],
) {
  const length = circuit.length
  const sides: number[] = []
  const traffic: Traffic[] = []

  function stationaryCars(car: Car, cars: Car[], speed: number, target: number) {
    // A car stopped just after a corner can look safe from its position
    // on the straight. Keep steering grip through the preceding second of
    // the planned line, as well as through the exit of the pass.
    let obstruction = false
    for (const other of cars) {
      if (other === car || other.speed >= 7 || other.finish !== null) continue
      const gap = wrap(other.distance - car.distance + length * 0.5, length) - length * 0.5
      if (gap > -8 && gap < speed * 2.8 + 7) {
        if (gap < speed * 1.7 + 7) obstruction = true
        const pace = plan(other.distance)
        const approach = other.distance - Math.min(45, pace)
        const entry = Math.abs(circuit.at(approach).bend)
        const road = circuit.at(other.distance)
        const here = Math.abs(road.bend)
        const exit = Math.abs(circuit.at(other.distance + 45).bend)
        const curve = clamp((Math.max(entry, here, exit) - 0.001) * 180, 0, 1)
        // On narrow stretches reserve a lane margin for each car. If
        // that won't fit, slow before pulling out, even on a straight.
        const clearance = passingWidth(car, other, Math.cos(other.yaw), Math.sin(other.yaw))
        const narrow =
          clearance + 2 * laneMargin > (road.halfWidth ?? car.roadEdge) + Math.abs(other.offset)
        if (curve > 0 || narrow) {
          // Leave more steering grip for the extra sideways travel past
          // a car at an angle. Parallel cars keep their usual corner pace.
          const extra = Math.max(0, clearance - (car.spec.width + other.spec.width) * 0.5)
          const corner = Math.min(plan(approach), pace) * (1 - 0.18 * curve - 0.06 * extra)
          // Keep stopping distance within 40 m on half the available grip.
          const pass = narrow ? Math.min(corner, Math.sqrt(40 * car.spec.grip)) : corner
          target = Math.min(
            target,
            Math.sqrt(pass * pass + car.spec.grip * Math.max(0, gap - speed * 1.45)),
          )
        }
      }
    }
    return { obstruction, target }
  }

  // A sideways car can block both ordinary lanes on the Nordschleife.
  // Allow just the outer tyres onto a kerb or open grass, checking each
  // side independently so gravel beds and concrete bowls stay off limits.
  function passingEdge(car: Car, side: number, edge: number) {
    if (circuit.series !== 'ring') return edge
    for (const t of traffic) {
      const clearance = t.halfWidth + 0.5
      if (Math.abs(t.other.speed) >= 7 || clearance <= edge + Math.abs(t.other.offset)) continue
      const distance = car.distance + t.gap
      const road = circuit.at(distance)
      const verge = circuit.vergeAt(distance, side)
      const here = circuit.vergeAt(car.distance, side)
      if (verge.sand || here.sand || (road.apron ?? 0) * side < 0) continue
      const shoulder = hasKerb(road, side) ? kerbProfile.crest : 0.65
      const width = Math.min(car.roadEdge, road.halfWidth ?? car.roadEdge)
      const limit = Math.min(width + shoulder, verge.wall - 1, here.wall - 1) - car.spec.width * 0.5
      edge = Math.max(edge, Math.min(limit, clearance + side * t.other.offset))
    }
    return edge
  }

  function passTraffic(car: Car, speed: number, line: number, target: number, wet: number) {
    const vx = lateralSpeed(car)
    // Leave the oncoming lane clear, including around a blind turn.
    const edge =
      car.roadEdge - (circuit.series === 'f1' && traffic.some((t) => t.tight) ? 1.25 : laneMargin)
    const left = street.length ? -1.72 : -passingEdge(car, -1, edge)
    line = chooseLane(car, traffic, line, left, passingEdge(car, 1, edge))
    let tight = false,
      urgent = false,
      hazard = false
    for (const t of traffic) {
      const { other, nose, halfWidth, gap, drift } = t
      const side = Math.sign(line - other.offset) || t.side || 1
      sides[other.id] = side
      if (gap < 0) continue
      const space = gap - nose
      const closing = speed - other.speed
      const lateral = side * (car.offset - other.offset)
      const moving = side * (vx - drift)
      const separation = lateral + Math.min(0, moving) * clamp(space / Math.max(4, closing), 0.12, 0.4)
      // A slow bus can be closing at over 40 m/s. Match its pace until
      // the entire car has moved clear, with room to keep rolling in a queue.
      if (t.ordinary && separation < halfWidth + 0.75 && closing > 0) {
        const room = Math.max(0, space - 2.4)
        target = Math.min(target, Math.max(4, other.speed + Math.sqrt(0.64 * car.spec.brake * room)))
      }
      if (separation > halfWidth + (other.speed < 7 ? 0.25 : 0.42)) continue
      const free = Math.abs(line - other.offset) - halfWidth
      hazard = true
      if (t.tight && side === t.side && free > 0) {
        tight = true
        urgent = true
      }
      // Match a blocked lane's pace or buy the time needed to move clear.
      const room = free > 0.32
      const shift = clamp(halfWidth + 0.45 - lateral, 0, 5)
      if (room && closing > 10 && space < closing * 0.76 && shift > 0.65) urgent = true
      const seconds = clamp(0.5 + shift * 0.29 + wet * 0.22 - moving * 0.1, 0.45, 2)
      const limit = room
        ? other.speed + Math.max(0, space) / seconds
        : other.speed + (space - 3.8 - wet) * 0.7
      if (!room || closing > 0) target = Math.min(target, Math.max(2.2, limit))
    }
    return { line, target, hazard, urgent, tight }
  }

  return (
    car: Car,
    cars: Car[],
    line: number,
    freeSpeed: number,
    wet: number,
    straight: boolean,
    bend: number,
  ) => {
    const speed = Math.max(0, car.speed)
    // On narrow approaches two cars need most of the available width.
    // Queue earlier, even into slow hairpins, until there's room to pass.
    const narrow = !straight && car.roadEdge < 5
    const stopped = stationaryCars(car, cars, speed, freeSpeed)
    let target = stopped.target
    traffic.length = 0
    let tow: Car | undefined
    let best = Infinity
    for (const other of cars) {
      if (other === car || other.finish !== null) continue
      // A parked car angled just 30 degrees occupies over a metre more
      // of each lane. Keep normal racing slip angles eligible for a tow.
      const cos = Math.cos(other.yaw)
      const turned = cos < 0.8 || other.speed < 7
      const sin = turned ? Math.sin(other.yaw) : 0
      const pace = turned ? other.speed * cos - other.slip * sin : other.speed
      const closing = speed - pace
      const range = Math.max(50, speed * 2.4 + 12, pace < 0 ? closing * 1.65 + 12 : 0)
      const gap = wrap(other.distance - car.distance + length * 0.5, length) - length * 0.5
      const dx = car.offset - other.offset
      if (gap < -8 || gap > range || (gap < -5.4 && Math.abs(dx) < 1.5)) {
        sides[other.id] = 0
        continue
      }
      const scale = turned ? Math.abs(cos) : 1
      const nose =
        (car.spec.length + other.spec.length * scale + other.spec.width * Math.abs(sin)) * 0.5 + 0.42
      const halfWidth = passingWidth(car, other, scale, sin)
      const approach = closing + clamp((car.accel - other.accel) * 0.31, 0, 4)
      const slow = pace < Math.max(7, speed * 0.62)
      const alongside = gap < nose + 1.95 && Math.abs(dx) > 1.34
      const pullOut =
        nose +
        3.8 +
        wet * 1.5 +
        Math.max(0, approach) * (slow ? 2.05 : 1.65 - patience * 0.32 + wet * 0.22)
      const committed = sides[other.id] ?? 0
      const held = committed && gap < Math.max(10.6, pullOut + 3)
      // Stay in line under braking unless already alongside or approaching
      // a much slower car. A late third lane can push a rival off the road.
      if (
        (!straight || stopped.obstruction) &&
        !alongside &&
        !slow &&
        gap > nose + 0.4 &&
        closing < (narrow ? 10 : 8) &&
        Math.abs(dx) < 4.8 &&
        speed > (narrow ? 12 : 22)
      ) {
        sides[other.id] = 0
        const cushion = (narrow ? 4.5 : 3.5) + clamp(-other.accel * 0.13, 0, 2) + wet * 0.5
        target = Math.min(target, other.speed + (gap - nose - cushion) * (narrow ? 0.68 : 0.87))
        continue
      }
      if (!alongside && !held && (gap > pullOut || (gap > 8.2 && approach < 0.32))) {
        sides[other.id] = 0
        // The existing physics applies the wake. Choose a clear tow only
        // on open exits and straights, leaving room to pull out before braking.
        if (
          straight &&
          gap >= 11 &&
          gap < 46 &&
          !turned &&
          pace > 22 &&
          closing > -2.5 &&
          Math.abs(other.offset) < 5.5
        ) {
          const cost = gap + Math.abs(dx) * 2
          if (cost < best) {
            tow = other
            best = cost
          }
        }
        continue
      }
      // Project lateral movement and the start of a cut-in. Only use
      // measured motion, so an opponent can still change their mind.
      const drift = lateralSpeed(other)
      const acceleration = straight
        ? clamp(other.lateral - other.speed ** 2 * circuit.at(other.distance).bend, -8, 8)
        : 0
      const look = clamp((gap - nose) / Math.max(7, closing), 0.58, 0.72)
      const shift = clamp(0.13 * acceleration + drift * look, -2.6, 2.6)
      const late = closing > 12 && gap < nose + closing * 1.1 && Math.abs(dx) > 0.18 && !committed
      const side = alongside || late ? Math.sign(dx) : committed
      // On a narrow GP road, crossing a slower car's rear bumper for the
      // wider lane can take longer than the remaining time to contact.
      const spare = car.roadEdge - 1.25 - side * other.offset - halfWidth
      let tight = false
      if (
        circuit.series === 'f1' &&
        side &&
        gap >= 0 &&
        closing > 10 &&
        gap < nose + closing * 0.76 &&
        spare > 0 &&
        spare < 1
      ) {
        const v2 = speed * speed
        // Estimate the time for the longer move from lateral grip and bend
        // acceleration, then allow a short delay for the steering rack.
        const grip = tyreGrip(car.spec, v2) + side * bend * v2
        const crossing = Math.sqrt((2 * (halfWidth + Math.abs(dx))) / Math.max(1, grip))
        tight = gap < nose + closing * (crossing + 0.035 + wet * 0.015)
      }
      // When passing a slower car in a bend, leave room for the tail
      // to swing out. Ease off before reaching its bumper so the front
      // tyres can hold the wider line even as the other driver turns in.
      const reserve = pace >= 7 ? clamp((closing - 4) / 10, 0, 1) * clamp(Math.abs(bend) * 100, 0, 1) : 0
      if (reserve && gap > 0) target = Math.min(target, freeSpeed * (1 - 0.12 * reserve))
      const margin = alongside ? 1.19 : pace < 7 ? 0.85 + 0.34 * Math.abs(sin) : 0.99
      const width = halfWidth + (tight ? 0.54 : margin + 0.55 * reserve + (pace < 7 ? 0 : wet * 0.14))
      traffic.push({
        other: turned ? { id: other.id, speed: pace, offset: other.offset } : other,
        gap,
        nose,
        halfWidth,
        drift,
        alongside,
        left: other.offset + Math.min(0, shift) - width,
        right: other.offset + Math.max(0, shift) + width,
        side,
        tight,
      })
    }
    // Ordinary drivers keep their lane. Account for a bus's longer body
    // before closing in, without treating traffic as rivals to draft or rank.
    for (const vehicle of street) {
      if (vehicle.direction === -1) continue
      const gap = wrap(vehicle.distance - car.distance + length * 0.5, length) - length * 0.5
      const id = cars.length + vehicle.id
      if (gap < -12 || gap > 255) sides[id] = 0
      // Reduce speed progressively on approach to traffic. Leave more
      // time for changes of lane when the road is wet.
      if (gap > 0 && gap < 180) {
        const passSpeed = 53 - 12 * wet
        target = Math.min(target, Math.sqrt(passSpeed ** 2 + car.spec.brake * Math.max(0, gap - 70)))
      }
      const nose = 0.5 * (car.spec.length + vehicle.length) + 0.65
      if (gap < -nose - 3 || gap > nose + 10 + Math.max(0, speed - vehicle.speed) * (3 + wet * 0.9))
        continue
      const halfWidth = (car.spec.width + vehicle.width) * 0.5
      const width = halfWidth + 1.3 + 0.25 * wet
      const alongside = gap < nose + 1.85
      traffic.push({
        ordinary: true,
        other: { id, speed: vehicle.speed, offset: vehicle.offset },
        gap,
        nose,
        halfWidth,
        drift: 0,
        alongside,
        left: vehicle.offset - width,
        right: vehicle.offset + width,
        side: alongside ? Math.sign(car.offset - vehicle.offset) : (sides[id] ?? 0),
      })
    }
    if (traffic.length === 0) {
      if (tow) line = mix(line, tow.offset, 1 - 0.52 * wet)
      const bound = car.roadEdge - 1.25
      return { line: clamp(line, -bound, bound), target, hazard: false, urgent: false, tight: false }
    }
    return passTraffic(car, speed, line, target, wet)
  }
}
