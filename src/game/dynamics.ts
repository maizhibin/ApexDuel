import { asphaltEdge, barrier, type Circuit, clamp, slopeAcceleration, smooth } from './circuit.ts'
import type { Car, Controls } from './race.ts'
import { brakeForce, gearIndex, launchRevs, revs, tyreGrip, type Vehicle, vehicles } from './vehicles.ts'

export function wallLimit(car: Car) {
  return (
    barrier -
    0.058 -
    0.5 * (car.spec.width * Math.cos(car.yaw) + car.spec.length * Math.abs(Math.sin(car.yaw)))
  )
}

export function maxTurnRate(speed: number) {
  return Math.min(1.37, 38 / (Math.abs(speed) + 5))
}

// Ackermann steering: the inside tyre follows the shorter radius. The
// exterior, open cockpit and garage all draw the same steering geometry.
export function wheelAngle(rack: number, spec: Vehicle, side: number) {
  const tangent = Math.tan(rack)
  return Math.atan(tangent / (1 - (side * 0.406 * spec.width * tangent) / (spec.front + spec.rear)))
}

// Yaw inertia divided by mass. Impacts and steering use the same chassis.
export function yawInertia(car: Car) {
  return 0.215 * (car.spec.front + car.spec.rear) ** 2
}

// Estimate how much of each contact patch runs beyond the kerb. A dropped
// outside wheel does not cost the same grip as four wheels on the grass.
function outside(x: number) {
  return clamp((Math.abs(x) - asphaltEdge - 0.54) / 0.84, 0, 1)
}
function axleDirt(center: number, halfTrack: number) {
  return 0.5 * (outside(center - halfTrack) + outside(center + halfTrack))
}

// Single-track tyre model in the car's body frame. All forces below are
// divided by mass. Braking and steering share a friction circle.
function tyre(slipAngle: number, limit: number, drive: number, stiffness: number) {
  const available = Math.sqrt(Math.max(0, limit * limit - drive * drive))
  if (available < 0.001) return 0
  return available * Math.tanh((slipAngle * stiffness) / available)
}

export function drive(circuit: Circuit, car: Car, input: Controls, dt: number) {
  const s = car.spec
  const sin = Math.sin(car.yaw),
    cos = Math.cos(car.yaw)
  const w = s.width * 0.402 * cos
  const frontDirt = axleDirt(car.offset + s.front * sin, w)
  const rearDirt = axleDirt(car.offset - s.rear * sin, w)
  const dirt = (frontDirt + rearDirt) * 0.5
  const edge = Math.abs(car.offset) > asphaltEdge - 0.62 && Math.abs(car.offset) < asphaltEdge + 1.35
  const axis = clamp(input.axis ?? Number(input.right) - Number(input.left), -1, 1)
  const pedal = clamp(input.pedal ?? (input.brake ? -1 : Number(input.gas)), -1, 1)
  const brake = pedal < 0
  const v = car.speed,
    speed = Math.abs(v)
  const dir = Math.sign(v) || 1
  const squared = v * v
  const specFormula = car.model === 'formula'
  const { cruise, tyre: compound, lock } = car.kit
  if (brake || v < 0 || dirt > 0.45) car.cruising = false
  else if (pedal > 0 && cruise > 0) car.cruising = true
  const maintain = pedal === 0 && car.cruising && v > 0 && v < cruise + 0.35
  const throttle = maintain ? clamp((cruise - v) * 0.36 + 0.08, 0, 0.78) : Math.max(0, pedal)
  car.throttle = throttle
  car.steer = smooth(car.steer, axis, s.response * (axis === 0 ? 1.75 : 1), dt)
  car.braking = brake && v > 0.1
  car.jolt = Math.max(0, car.jolt - 3.3 * dt)
  car.shift = Math.max(0, car.shift - dt)
  const index = gearIndex(s, speed, car.gearIndex)
  if (index > car.gearIndex && v > 0) car.shift = specFormula ? 0.048 : 0.084
  car.gearIndex = index
  const coupled = revs(s, speed, index)
  // The clutch slips during launch until the first-gear road speed catches
  // up with the engine. Wheel torque remains limited by the launch curve.
  car.rpm = index === 0 && v >= 0 ? Math.max(coupled, launchRevs(car.rpm, throttle, dt)) : coupled

  const wheelbase = s.front + s.rear
  const a = wheelbase * (1 - s.frontWeight)
  const b = wheelbase * s.frontWeight
  const normal = tyreGrip(s, squared)
  const transfer = clamp(
    (car.accel * (specFormula ? 0.245 : 0.385)) / (wheelbase * (9.81 + s.aero * squared * 0.73)),
    -0.18,
    0.16,
  )
  const frontLoad = clamp(s.frontWeight - transfer, 0.25, 0.75)
  const frontLimit = normal * frontLoad * (1 - 0.68 * frontDirt)
  const drift = compound === 'drift' ? throttle * clamp(speed / 16, 0, 1) : 0
  const rearLimit = normal * (1 - frontLoad) * (1 - 0.68 * rearDirt) * (1 - 0.16 * drift)
  const braking = pedal * v < 0
  // The tread stretches the forward axis of the friction ellipse. Use the
  // same scale for traction control and the lateral grip left under power.
  const traction =
    compound === 'sport' && !braking && (pedal > 0 || maintain)
      ? 1 + 0.16 * clamp(1 - speed / 42, 0, 1)
      : 1
  const powerPerKg = (1000 * s.power) / s.mass
  const engine =
    Math.min(s.launch, powerPerKg / Math.max(speed, 1)) * (car.shift > 0 ? 0.32 : 0.96 + 0.04 * coupled)
  // A lower electronic limiter must not add drag or change the gear ratios.
  const aeroTop = Math.max(vehicles[car.model].top, s.top)
  const airDrag = ((powerPerKg / aeroTop - 0.34) * squared) / (aeroTop * aeroTop)
  const resistance =
    0.34 + airDrag * (1 - car.draft * 0.29) + dirt * (0.5 + 0.055 * speed + 0.0058 * squared)
  // The circuit grade is rise per horizontal metre. Project gravity along
  // the car, outside the tyre friction budget. Maintain the low-speed hold.
  const section = circuit.at(car.distance)
  const slope = slopeAcceleration(section.grade) * cos * clamp(speed / 1.5, 0, 1)
  let fxFront = 0,
    fxRear = 0
  if (braking) {
    // ABS leaves some cornering authority even under full keyboard braking.
    const target = Math.min(brakeForce(s, squared) * Math.abs(pedal), normal * 0.946)
    fxFront = -dir * Math.min(target * frontLoad, frontLimit * 0.95)
    fxRear = -dir * Math.min(target * (1 - frontLoad), rearLimit * 0.94)
  } else {
    const requested = maintain
      ? clamp((cruise - v) * 3 + resistance + slope, 0, engine * 0.78)
      : pedal < 0
        ? pedal * 6.7
        : throttle * engine
    const tc = clamp(Math.abs(car.slip) / 5 + Math.abs(car.steer) * 0.32, 0, 1) * clamp(speed / 22, 0, 1)
    fxRear = clamp(
      requested,
      -rearLimit * 0.84,
      rearLimit * (0.96 - (0.36 - 0.29 * drift) * tc) * traction,
    )
    if (maintain) car.throttle = fxRear / engine
  }
  const scale = 1 / (1 - car.offset * section.bend)
  const roadTurn = (v * cos - car.slip * sin) * section.bend * scale
  // A keyboard input asks for a turn rate. A damped steering rack translates
  // the demand to a wheel angle; lateral motion still comes from the tyres.
  const sideAngle = Math.atan2(car.slip * dir, Math.max(7, speed))
  const error = car.yaw + clamp(sideAngle, -0.24, 0.24) * 0.82
  const assist =
    -Math.sign(car.offset) *
    clamp((Math.abs(car.offset) - 7.95) * 0.36, 0, 0.63) *
    (1 - Math.abs(car.steer))
  const steering =
    1 + (lock / ((Math.PI * 24) / 180) - 1) * clamp((20 - speed) / 12, 0, 1) * car.steer ** 2
  // On a slippery surface, soften rapid digital inputs instead of repeatedly
  // saturating the front tyres. There is still full lock for tight turns.
  const response = clamp(0.3 + (0.7 * s.grip) / vehicles[car.model].grip, 0.68, 1)
  const demand =
    roadTurn * 0.62 + (car.steer * maxTurnRate(v) * steering * response + assist) * dir - error * 4.5
  const rate = clamp(demand, -1.55 * steering, 1.55 * steering)
  const targetAngle = dir * ((rate * wheelbase) / Math.max(speed, 6) + 0.14 * (rate - car.yawRate))
  const turnLock = Math.min(lock, 0.42 + (lock - 0.42) * clamp((23 - speed) / 13, 0, 1))
  car.rack = smooth(car.rack, clamp(targetAngle, -turnLock, turnLock), 22, dt)
  const slipFront = car.rack * dir - Math.atan2(car.slip + a * car.yawRate, Math.max(speed, 8))
  const slipRear = -Math.atan2(car.slip - b * car.yawRate, Math.max(speed, 8))
  const fyFront = tyre(slipFront, frontLimit, fxFront, normal * frontLoad * 11.5)
  const fyRear = tyre(
    slipRear,
    rearLimit,
    fxRear / traction,
    normal * (1 - frontLoad) * (12.5 - 4.2 * drift),
  )
  const lateral = fyFront + fyRear
  const angular = (a * fyFront - b * fyRear) / yawInertia(car)
  const yawDamping = clamp((Math.abs(car.slip) - 1.8) * 1.3, 0, 6) + 0.32
  car.yawRate += (angular - car.yawRate * yawDamping) * dt
  car.yawRate = clamp(car.yawRate, -1.6, 1.6)
  car.slip = clamp(car.slip + (lateral - v * car.yawRate) * dt, -12, 12)
  // Blend to non-slipping steering at parking speeds, including reverse.
  const low = clamp((10 - speed) / 6, 0, 1)
  if (low > 0 || v < 0) {
    const blend = v < 0 ? 1 : low
    car.yawRate = smooth(car.yawRate, (v * Math.tan(car.rack)) / wheelbase, blend * 32, dt)
    car.slip = smooth(car.slip, b * car.yawRate, blend * 35, dt)
  }
  car.yaw = clamp(car.yaw + (car.yawRate - roadTurn) * dt, -0.5, 0.5)
  const drag = resistance + (pedal === 0 && !maintain ? 2.4 : 0)
  const scrub =
    Math.abs(fyFront * Math.sin(car.rack)) * clamp(squared / 196, 0, 1) + 0.13 * Math.abs(car.slip)
  const longitudinal = fxFront + fxRear - dir * (scrub + drag) - slope
  let next = v + longitudinal * dt
  if ((pedal === 0 || braking) && next * v <= 0) next = 0
  if (!v && pedal < 0) next = fxRear * dt
  if (!v && pedal === 0) next = 0
  car.speed = clamp(next, -12, car.kit.limit)
  car.accel = smooth(car.accel, (car.speed - v) / dt, 14, dt)
  car.lateral = smooth(car.lateral, lateral, 10, dt)
  const lateralSpeed = car.speed * Math.sin(car.yaw) + car.slip * Math.cos(car.yaw)
  car.offset += lateralSpeed * dt
  car.distance += dt * (car.speed * Math.cos(car.yaw) - car.slip * Math.sin(car.yaw)) * scale
  car.skid =
    clamp((Math.max(Math.abs(slipRear), Math.abs(slipFront)) - 0.083) * 6, 0, 1) *
    clamp(speed / 12, 0, 1)
  car.dirt = dirt
  if (edge) car.jolt = Math.max(car.jolt, speed * 0.003)
  if (Math.abs(car.offset) > wallLimit(car)) {
    const side = Math.sign(car.offset)
    const hit = side * lateralSpeed
    if (hit > 0) {
      car.cruising = false
      car.jolt = Math.max(car.jolt, clamp(hit * 0.125, 0.21, 1))
      car.speed *= clamp(0.94 - hit * 0.026, 0.48, 0.94)
      car.yaw = -side * dir * clamp(0.024 + hit * 0.01, 0.025, 0.14)
      car.yawRate = -side * dir * 0.095
      car.slip = -side * Math.min(3.2, hit * 0.24)
    }
    car.offset = side * wallLimit(car)
  }
  car.spin += car.speed * dt
}
