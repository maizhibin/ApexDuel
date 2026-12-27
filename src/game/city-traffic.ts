import { asphaltEdge, type Circuit, clamp, smooth, wrap } from './circuit.ts'
import { signalRoom } from './city-signals.ts'
import { wallLimit, yawInertia } from './dynamics.ts'
import type { Car } from './race.ts'
import type { Conditions } from './setup.ts'
import { type TrafficRoute, trafficRoutes } from './traffic-routes.ts'

export type TrafficDensity = 'off' | 'light' | 'normal' | 'heavy'
export const streetBodies = {
  sedan: { length: 4.66, width: 1.82, mass: 1530, radius: 0.32, axles: [-1.39, 1.38] },
  suv: { length: 4.82, width: 1.95, mass: 1980, radius: 0.37, axles: [-1.46, 1.4] },
  taxi: { length: 4.66, width: 1.82, mass: 1650, radius: 0.32, axles: [-1.39, 1.38] },
  bus: { length: 9.6, width: 2.48, mass: 10400, radius: 0.48, axles: [-2.85, 2.59] },
}
export type StreetKind = keyof typeof streetBodies
export type TrafficCar = {
  id: number
  kind: StreetKind
  length: number
  width: number
  lane: number
  direction: 1 | -1
  cruise: number
  leader: number
  pitch: number
  // Immutable path shared between cars and their replay poses. The remaining
  // coordinates are metres along it, just as on the main route.
  branch?: TrafficRoute
  // Continuous signed road coordinates (no seam at the finish line).
  // Yaw is relative to the direction of travel in both lanes.
  distance: number
  offset: number
  speed: number
  yaw: number
  braking: boolean
}

const lanes = [5.65, -5.65, 1.9, -5.65, 5.65, -5.65, 5.65, 1.9, 5.65, -5.65, 5.65]
const spacing = { light: 248, normal: 136, heavy: 84 }

export function trafficPoint(circuit: Circuit, v: Pick<TrafficCar, 'distance' | 'offset' | 'branch'>) {
  return (v.branch ?? circuit).at(v.distance, v.offset)
}

function sideTraffic(
  traffic: TrafficCar[],
  branch: TrafficRoute,
  density: Exclude<TrafficDensity, 'off'>,
  draw: () => number,
) {
  const first = traffic.length
  const count = Math.max(1, Math.round(branch.length / { light: 680, normal: 330, heavy: 195 }[density]))
  const pitch = branch.length / count
  for (let i = 0; i < count; i++) {
    const kind = (['sedan', 'suv', 'taxi', 'sedan'] as const)[traffic.length % 4]
    const { width, length } = streetBodies[kind]
    const distance = (i + 0.18 + 0.64 * draw()) * pitch
    const cruise = 8 + 3 * draw()
    const speed = Math.min(cruise, branch.speed[Math.floor(distance / branch.step)])
    traffic.push({
      id: traffic.length,
      branch,
      kind,
      width,
      length,
      lane: 0,
      direction: 1,
      cruise,
      pitch,
      leader: count === 1 ? -1 : first + ((i + 1) % count),
      distance,
      offset: 0,
      yaw: 0,
      speed,
      braking: false,
    })
  }
}

// Cars never swap lanes. Link immediate leaders once, including across the
// start line, to avoid an all-pairs scan or a sort on each 120 Hz tick.
export function makeTraffic(
  circuit: Circuit,
  density: TrafficDensity = 'normal',
  tour = false,
): TrafficCar[] {
  if (circuit.series !== 'city' || density === 'off') return []
  const traffic: TrafficCar[] = []
  const count = Math.max(4, Math.round(circuit.length / spacing[density]))
  const step = (circuit.length - 300) / (count - 1)
  let seed = 31877
  const draw = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  for (let id = 0; id < count; id++) {
    const lane = lanes[id % lanes.length]
    const direction = lane > 0 ? 1 : -1
    const model = draw()
    const kind =
      id === 0
        ? 'taxi'
        : lane !== 1.9 && (id === 3 || model < 0.09)
          ? 'bus'
          : model < 0.42
            ? 'suv'
            : model < 0.61
              ? 'taxi'
              : 'sedan'
    const { length, width } = streetBodies[kind]
    const cruise = kind === 'bus' ? 9 + 2.8 * draw() : lane === 1.9 ? 17 + 4.6 * draw() : 11 + 6 * draw()
    traffic.push({
      id,
      kind,
      length,
      width,
      direction,
      lane,
      cruise,
      leader: -1,
      pitch: 0,
      // A tour starts in ordinary traffic. Races have a longer clear
      // acceleration lane for the full grid.
      distance:
        (tour && id < 2 ? (id === 0 ? -11 : 24) : 126 + step * id) +
        step * (id && id < count - 1 ? (draw() - 0.5) * (tour && id === 1 ? 0.09 : 0.65) : 0),
      offset: lane,
      speed: direction * cruise,
      yaw: 0,
      braking: false,
    })
  }
  for (const lane of [5.65, -5.65, 1.9]) {
    const row = traffic.filter((v) => v.lane === lane)
    if (row.length < 2) continue
    for (const [i, v] of row.entries()) {
      v.leader = row[wrap(i + v.direction, row.length)].id
      v.pitch = circuit.length / row.length
    }
  }
  if (tour)
    for (const branch of trafficRoutes(circuit.reversed)) sideTraffic(traffic, branch, density, draw)
  return traffic
}

function advance(
  circuit: Circuit,
  traffic: TrafficCar[],
  v: TrafficCar,
  cars: readonly Car[],
  grip: number,
  dt: number,
  elapsed?: number,
) {
  const { length, step, samples } = circuit
  const { direction, lane } = v
  const speed = Math.abs(v.speed)
  const index = Math.floor(wrap(v.distance, length) / step)
  const section = samples[index] ?? samples[0]
  const ahead =
    samples[Math.floor(wrap(v.distance + direction * (12 + speed), length) / step)] ?? samples[0]
  const scale = 1 - section.bend * v.offset
  const bend = Math.max(Math.abs(section.bend / scale), Math.abs(ahead.bend / (1 - ahead.bend * lane)))
  let target = v.cruise * grip
  let gap = Infinity
  let closing = 0
  let dodge = 0
  let closest = 65
  const lead = traffic[v.leader]
  if (lead && lead.id === v.leader && lead !== v) {
    gap = wrap((lead.distance - v.distance) * direction, length) * scale - (lead.length + v.length) / 2
    closing = Math.abs(lead.speed)
    // Ease into clear stretches and back off early when closing a long gap.
    // Otherwise every driver eventually forms a single queue behind a bus.
    target *= clamp(1 + (gap / v.pitch - 1) * 0.65, 0.6, 1.22)
  }
  target = Math.min(
    target,
    v.branch
      ? grip * (v.branch.speed[index] ?? v.branch.speed[0])
      : Math.sqrt((3.15 * grip) / Math.max(bend, 0.001)),
  )
  for (const car of cars) {
    if (car.finish !== null) continue
    let dx: number, ds: number
    if (v.branch) {
      if (!car.street) continue
      const x = car.street.x - section.x,
        z = car.street.z - section.z
      if (x * x + z * z > 40 * 40) continue
      dx = z * section.tx - x * section.tz
      ds = x * section.tx + z * section.tz - (wrap(v.distance, length) - index * step)
    } else {
      if (Math.abs(car.offset) > 11) continue
      dx = car.offset - lane
      ds = (wrap(car.distance - v.distance + length / 2, length) - length / 2) * direction
    }
    if (Math.abs(dx) > 4.6) continue
    if (ds < -45 || ds > 115) continue
    // In free drive the car may cross the road or turn right around.
    const yaw = car.street ? car.street.heading - Math.atan2(section.tx, -section.tz) : car.yaw
    const cos = Math.cos(yaw),
      sin = Math.sin(yaw)
    const width = (car.spec.width * Math.abs(cos) + v.width + Math.abs(sin) * car.spec.length) / 2
    if (!v.branch && Math.abs(ds) < closest) {
      closest = Math.abs(ds)
      const side = Math.abs(dx) < 0.94 ? direction : -Math.sign(dx)
      const shoulder = Math.abs(lane) > 5 && side === direction
      dodge = side * (1 - closest / 65) * (shoulder && Math.abs(dx) < width + 0.3 ? 0.85 : 0.34)
    }
    if (ds <= 0 || Math.abs(dx + lane - v.offset) > width + 0.2) continue
    const clearance =
      ds * scale - (v.length + Math.abs(cos) * car.spec.length + Math.abs(sin) * car.spec.width) / 2
    if (clearance < gap) {
      gap = clearance
      closing = direction * (car.speed * cos - car.slip * sin)
    }
  }

  // A moving lead car gets a time headway. An oncoming racer needs a much
  // earlier stop. The final travel bound also covers a sudden stopped queue.
  const bus = v.kind === 'bus'
  const headway = (bus ? 1.6 : 1.24) / grip
  const space = Math.max(0, gap - 2.1)
  const light = elapsed === undefined || v.branch ? Infinity : signalRoom(circuit, v, elapsed, grip)
  const limit = Math.sqrt(
    Math.max(0, Math.max(closing, 0) ** 2 + 7.5 * grip * (space + Math.min(0, closing) * 0.8)),
  )
  // Include this tick's forward travel in the stopping distance. This keeps
  // the final centimetres smooth even when stepping slowly on compacted snow.
  if (light < Infinity) {
    const brake = 2.85 * grip
    target = Math.min(target, Math.sqrt(2 * brake * light + (brake * dt) ** 2) - brake * dt)
    // Hold a stationary queue instead of inching forward at centimetres/s.
    if (Math.abs(closing) < 0.12 && space < 0.3) target = 0
  }
  target = Math.min(target, limit, space / headway)
  const braking = limit < speed - 2 ? 8.5 * grip : 4.4 * grip
  // When amber arrives close to the line, allow the required v²/2d with
  // a small margin for the changing road tangent on the next physics tick.
  const threshold =
    light < Infinity ? Math.min(6.8 * grip, speed ** 2 / (2 * Math.max(light, 0.0001)) + 0.03) : 0
  const next = clamp(target, speed - Math.max(braking, threshold) * dt, speed + (bus ? 1.45 : 2.6) * dt)
  const travel = Math.min(next * dt, Math.max(0, gap - 0.12), light)
  v.braking = next < speed - 0.35 * dt || next < 0.25
  v.speed = (direction * travel) / dt
  v.distance += (direction * travel) / scale
  const bound = asphaltEdge - 0.1 - v.width / 2
  const aim = clamp(lane + dodge, -bound, bound)
  const lateral = clamp((aim - v.offset) * 1.65, -1.35, 1.35) * Math.min(1, next / 4)
  v.offset += lateral * dt
  v.yaw = smooth(v.yaw, direction * Math.atan2(lateral, Math.max(4, next)), 6, dt)
}

// Resolve the two oriented rectangles in world space. On tight turns the
// tangent and the inside-lane arc length differ at the two car centers.
function contact(circuit: Circuit, v: TrafficCar, car: Car, dt: number) {
  const b = trafficPoint(circuit, v)
  const a = v.branch ? b : circuit.at(car.distance, car.offset)
  const ha = car.street?.heading ?? Math.atan2(a.tx, -a.tz) + car.yaw
  const hb = Math.atan2(b.tx, -b.tz) + v.yaw
  const ax = Math.cos(ha),
    az = Math.sin(ha)
  const bx = Math.cos(hb),
    bz = Math.sin(hb)
  const x = b.x - (car.street?.x ?? a.x),
    z = b.z - (car.street?.z ?? a.z)
  let depth = Infinity
  let nx = 0,
    nz = 0
  for (const [rx, rz] of [
    [ax, az],
    [bx, bz],
    [az, -ax],
    [bz, -bx],
  ]) {
    const dist = rx * x + rz * z
    const extentA =
      Math.abs(rx * ax + rz * az) * car.spec.width + Math.abs(rx * az - rz * ax) * car.spec.length
    const extentB = Math.abs(rx * bx + rz * bz) * v.width + Math.abs(rx * bz - rz * bx) * v.length
    const overlap = (extentA + extentB) / 2 - Math.abs(dist)
    if (overlap <= 0) return
    if (overlap < depth) {
      depth = overlap
      nx = dist < 0 ? -rx : rx
      nz = dist < 0 ? -rz : rz
    }
  }
  const longitudinal = nx * az - nz * ax
  const lateral = nx * ax + nz * az
  const other = nx * bz - nz * bx
  const closing = car.speed * longitudinal + car.slip * lateral - v.speed * other
  const bound = car.street ? Infinity : wallLimit(car)
  const side = a.tx * nz - a.tz * nx
  const correction = depth + 0.005
  const shift = clamp(car.offset - correction * side, -bound, bound) - car.offset
  if (car.street) {
    car.street.x -= nx * correction
    car.street.z -= nz * correction
  }
  if (!v.branch) {
    car.offset += shift
    car.distance -= (correction * (nx * a.tx + nz * a.tz)) / (1 - car.offset * a.bend)
    // Allow limited sideways displacement when squeezed against the barrier.
    v.offset += correction * side + shift
  }
  if (closing <= 0) return
  const mass = streetBodies[v.kind].mass
  const impact = (1.09 * closing * mass) / (mass + car.spec.mass)
  const kick = Math.min((impact * car.spec.mass) / mass, 8)
  const incoming = v.direction * other < -0.85 && longitudinal > 0.85
  v.speed = v.direction * clamp((v.speed + kick * other) * v.direction, 0, v.cruise + 8)
  v.braking = true
  car.speed = clamp(car.speed - impact * longitudinal, -5, car.kit.limit)
  car.slip = clamp(car.slip - impact * lateral, -10, 10)
  const lever = (x * nz - z * nx) * 0.38
  car.yawRate = clamp(car.yawRate - (lever * impact) / yawInertia(car), -1.3, 1.3)
  // A square head-on impact deflects the lighter car towards the free lane.
  // Even at walking pace it can drive clear without pushing a stopped bus.
  if (incoming && Math.abs(lateral) < 0.3) {
    const sign = (x * a.tz - z * a.tx) * v.direction > 0.25 ? v.direction : -v.direction
    const slide = sign * dt * Math.min(2.6, impact * 32)
    if (!v.branch) car.offset = clamp(car.offset + slide, -bound, bound)
    if (car.street) {
      car.street.x -= slide * a.tz
      car.street.z += slide * a.tx
    }
    const steer = sign * (az * a.tx - ax * a.tz)
    car.slip = clamp(car.slip + steer * Math.min(3.2, impact * 0.7), -10, 10)
    car.yawRate = clamp(car.yawRate + steer * Math.min(0.5, impact * 0.14), -1.3, 1.3)
  }
  if (impact > 2) car.cruising = false
  car.jolt = Math.max(car.jolt, Math.min(1, impact / 11))
}

export function stepTraffic(
  circuit: Circuit,
  traffic: TrafficCar[],
  cars: readonly Car[],
  sky: Conditions,
  dt: number,
  elapsed?: number,
) {
  if (!traffic.length || dt <= 0) return
  const grip =
    (sky.snow ? 0.64 : 1 - 0.14 * sky.water - 0.08 * sky.rain) * (sky.night ? 0.91 : sky.dusk ? 0.96 : 1)
  const length = circuit.length
  for (const v of traffic) {
    advance(v.branch ?? circuit, traffic, v, cars, grip, dt, elapsed)
    for (const car of cars) {
      if (car.finish !== null) continue
      if (v.branch) {
        if (!car.street) continue
        const { samples, step, length } = v.branch
        const p = samples[Math.floor(wrap(v.distance, length) / step)] ?? samples[0]
        if (Math.abs(p.x - car.street.x) > 9 || Math.abs(p.z - car.street.z) > 9) continue
      } else {
        if (Math.abs(car.offset) > 11 || Math.abs(car.offset - v.offset) > 5.2) continue
        if (Math.abs(wrap(car.distance - v.distance + length / 2, length) - length / 2) > 13) continue
      }
      contact(circuit, v, car, dt)
    }
  }
}
