import { asphaltEdge, type Circuit, clamp, wrap } from './circuit.ts'
import { streetNetwork } from './city-streets.ts'
import { hangzhouDistance, hangzhouNearest } from './hangzhou.ts'
import type { Car, Race } from './race.ts'
import { idleRevs } from './vehicles.ts'

export type StreetState = {
  relocations: number
  x: number
  y: number
  z: number
  heading: number
  grade: number
  bend: 0
  travel: number
  edge: number
  road: string
  en: string
  lookout?: { x: number; z: number; height: number }
}

export function enterStreet(circuit: Circuit, car: Car) {
  const p = circuit.at(car.distance, car.offset)
  car.street = {
    relocations: (car.street?.relocations ?? -1) + 1,
    x: p.x,
    y: p.height,
    z: p.z,
    heading: Math.atan2(p.tx, -p.tz),
    grade: p.grade,
    bend: 0,
    travel: car.street?.travel ?? 0,
    edge: Math.abs(car.offset) - asphaltEdge,
    road: '',
    en: '',
  }
}

// Put a driver back near their closest main-road position without clearing
// the other player's trip or spawning on top of moving traffic.
export function returnToRing(race: Race, car: Car, origin = car.distance) {
  if (!car.street) return
  const { circuit } = race
  const gap = (s: number) => Math.abs(wrap(s + circuit.length / 2, circuit.length) - circuit.length / 2)
  for (let i = 0; i < 96; i++) {
    const distance = origin - Math.floor(i / 2) * 10
    const lane = i % 2 === 0 ? 1.9 : 5.65
    if (
      race.cars.some((c) => c !== car && gap(c.distance - distance) < 8 && Math.abs(lane - c.offset) < 3)
    )
      continue
    if (
      race.traffic.some(
        (c) => !c.branch && gap(c.distance - distance) < 15 && Math.abs(lane - c.offset) < 3,
      )
    )
      continue
    car.distance = distance
    car.offset = lane
    car.speed =
      car.yaw =
      car.yawRate =
      car.steer =
      car.turnTime =
      car.slip =
      car.rack =
      car.guidedRack =
      car.skid =
      car.dirt =
      car.jolt =
        0
    car.lateral = car.accel = car.shift = car.frontLock = car.rearLock = car.wheelspin = 0
    car.gearIndex = car.reverseHold = car.throttle = car.pedal = 0
    car.cruising = car.braking = car.changeHeld = car.revCut = false
    car.blip = car.rejected = car.frontScrub = car.rearScrub = car.abs = car.tc = 0
    car.rpm = idleRevs
    enterStreet(circuit, car)
    return true
  }
  return false
}

// For free driving, heading is absolute and unwrapped. Track-relative yaw is
// kept at zero so the usual body roll, pitch and camera transforms still apply.
export function driverPose(circuit: Circuit, car: Car, along = 0, right = 0) {
  const p = car.street
  if (!p) return circuit.at(car.distance + car.coast + along, car.offset + right)
  const tx = Math.sin(p.heading),
    tz = -Math.cos(p.heading)
  return {
    x: p.x + tx * along - tz * right,
    z: p.z + tz * along + tx * right,
    height: p.y + p.grade * along,
    grade: p.grade,
    bank: 0,
    bend: 0,
    tx,
    tz,
  }
}

// Route arrows and bend prompts make sense only while following the loop.
export function followsRoute(circuit: Circuit, car: Car) {
  const p = car.street
  if (!p) return Math.cos(car.yaw) > 0.4
  if (p.road || p.lookout) return false
  const road = circuit.at(car.distance)
  return Math.sin(p.heading) * road.tx - Math.cos(p.heading) * road.tz > 0.4
}

// Keep the normal transmission, steering rack and combined tyre forces. Only
// the final integration changes from a Frenet coordinate to a world position.
// Project back onto the loop for traffic queries and the return-to-ring action.
export function driveStreet(circuit: Circuit, car: Car, street: StreetState, dt: number) {
  if (car.pedal || Math.abs(car.steer) > 0.2 || Math.abs(car.speed) > 1) street.lookout = undefined
  street.heading += car.yawRate * dt
  const tx = Math.sin(street.heading),
    tz = -Math.cos(street.heading)
  const vx = car.speed * tx - car.slip * tz,
    vz = car.speed * tz + car.slip * tx
  const startX = street.x,
    startZ = street.z
  street.x += vx * dt
  street.z += vz * dt
  const sign = circuit.reversed ? -1 : 1
  const x = street.x * sign,
    z = street.z * sign
  const ring = hangzhouNearest(x, z)
  const side = streetNetwork().nearest(x, z)
  const s = hangzhouDistance(ring.s, circuit.reversed)
  car.distance += wrap(s - car.distance + circuit.length / 2, circuit.length) - circuit.length / 2
  const base = circuit.at(s)
  const dx = street.x - base.x,
    dz = street.z - base.z
  const cross = dz * base.tx - dx * base.tz
  car.offset = ring.distance > 22 ? (cross < 0 ? -50 : 50) : cross
  const edge = ring.distance - asphaltEdge
  const along = tx * base.tx + tz * base.tz
  const branch = side.edge < edge
  // The widest open pavement determines the curb. Inside an intersection
  // keep the main road's cues unless the driver actually turns off it.
  const onSideRoad = branch && (edge > 0 || Math.abs(along) < 0.4)
  street.edge = branch ? side.edge : edge
  street.road = onSideRoad ? side.name : ''
  street.en = onSideRoad ? side.en : ''
  street.y = onSideRoad ? -0.025 : base.height
  street.grade = onSideRoad ? 0 : base.grade * along

  // A low curb and soft verge follow the actual union of streets. There is
  // no boundary at an intersecting road, even at right-angle junctions.
  if (street.edge > -1.8) {
    // A car turning off the main road can clear the side road's curb before
    // its center crosses the intersection. Test its projected body against
    // both ribbons so that only a real pavement boundary produces a force.
    const halfWidth = car.spec.width / 2
    const overhang = (nx: number, nz: number) =>
      (Math.abs(tx * nx + tz * nz) * car.spec.length) / 2 +
      Math.abs(tx * nz - tz * nx) * halfWidth -
      halfWidth
    const rx = dx / ring.distance,
      rz = dz / ring.distance
    const mainEdge = edge + overhang(rx, rz)
    const sideEdge = side.edge + overhang(side.nx, side.nz)
    const nx = sideEdge < mainEdge ? side.nx * sign : rx
    const nz = sideEdge < mainEdge ? side.nz * sign : rz
    const forward = tx * nx + tz * nz
    const right = tx * nz - tz * nx
    const penetration = Math.max(0, Math.min(mainEdge, sideEdge) - 0.48)
    street.x -= nx * penetration
    street.z -= nz * penetration
    const impact = vx * nx + vz * nz
    if (penetration > 0 && impact > 0) {
      car.speed = clamp(car.speed - 1.12 * impact * forward, -12, car.kit.limit)
      car.slip = clamp(car.slip - 1.12 * impact * right, -8, 8)
      car.jolt = Math.max(car.jolt, Math.min(1, impact * 0.13))
      car.yawRate -= clamp(impact * right * forward * 0.058, -0.46, 0.46)
      car.cruising = false
    }
  }
  street.travel += Math.hypot(street.x - startX, street.z - startZ)
}
