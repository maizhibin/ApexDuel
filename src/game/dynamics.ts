import { stepBrakeHeat } from './brake-heat.ts'
import { asphaltEdge, barrier, type Circuit, clamp, slopeAcceleration, smooth } from './circuit.ts'
import { driveStreet } from './city-drive.ts'
import { hasKerb } from './cross-section.ts'
import { manualDrive, selectGear } from './gearbox.ts'
import type { Car, Controls } from './race.ts'
import { roadForces, wheelLoad } from './road-forces.ts'
import {
  brakeForce,
  gearIndex,
  isPrototype,
  launchRevs,
  revs,
  tyreGrip,
  type Vehicle,
  vehicles,
} from './vehicles.ts'

export function wallLimit(car: Car, wall = barrier) {
  return (
    wall -
    0.058 -
    0.5 * (car.spec.width * Math.abs(Math.cos(car.yaw)) + car.spec.length * Math.abs(Math.sin(car.yaw)))
  )
}

export function maxTurnRate(speed: number) {
  return Math.min(1.37, 38 / (Math.abs(speed) + 5))
}

// AI must rejoin in the race direction. After a spin near a wall the
// slightly longer turn toward the centre of the road has room to finish.
export function rejoinHeading(car: Car) {
  const turn = 2 * Math.PI
  const angle = car.yaw - Math.round(car.yaw / turn) * turn
  if (Math.abs(angle) > 2.35 && car.offset * Math.sign(angle) > 0.8)
    return angle - Math.sign(angle) * turn
  return angle
}

// Ackermann steering: use the hub's actual signed distance from the centre
// in metres. Both front wheels share a turn centre on the rear axle.
export function wheelAngle(rack: number, spec: Vehicle, lateral: number) {
  const tangent = Math.tan(rack)
  return Math.atan(tangent / (1 - (lateral * tangent) / (spec.front + spec.rear)))
}

export function steeringInput(input: Controls) {
  return clamp(input.axis ?? Number(input.right) - Number(input.left), -1, 1)
}

// Wheel angle at the centre of the front axle, also recorded by both replay
// formats. Only a computer driver has a separate line-following correction.
function roadWheels(
  car: Car,
  axis: number,
  requested: number,
  guided: number,
  ai: boolean,
  limit: number,
  dt: number,
) {
  const speed = Math.abs(car.speed)
  const wheelbase = car.spec.front + car.spec.rear
  const direct = Math.atan2(requested * wheelbase, Math.max(6, speed))
  const driver = ai ? 0.52 * clamp(2 * Math.abs(car.steer), 0, 1) : 0
  const tracking = guided + driver * (clamp(direct, -limit, limit) - guided)
  // Bound a sharp correction at speed, but retain the selected parking lock.
  const travel = Math.min(limit, 0.024 + Math.atan2(1.55 * wheelbase * maxTurnRate(speed), speed))
  const parking = clamp((6 - speed) / 5, 0, 1)
  const target = tracking + parking * (axis * limit - tracking)
  car.rack = smooth(car.rack, clamp(target, -travel, travel), 22 - 11 * parking, dt)
  // In free drive a half-stick parking manoeuvre really uses half the lock.
  // Keep the loaded rack separate so pre-start steering can't move a car.
  const freeParking = ai ? 0 : parking
  const contact = guided + freeParking * (axis * limit - guided)
  car.guidedRack = smooth(car.guidedRack, contact, 22 - 11 * freeParking, dt)
}

// Yaw inertia divided by mass. Impacts and steering use the same chassis.
export function yawInertia(car: Car) {
  return 0.215 * (car.spec.front + car.spec.rear) ** 2
}

// Estimate how much of each contact patch runs beyond the kerb. A dropped
// outside wheel does not cost the same grip as four wheels on the grass.
function outside(x: number, edge: number) {
  return clamp((Math.abs(x) - edge - 0.54) / 0.84, 0, 1)
}
function axleDirt(center: number, halfTrack: number, edge: number) {
  return 0.5 * (outside(center - halfTrack, edge) + outside(center + halfTrack, edge))
}

// Each tyre builds drag over the first 20 cm of the gravel strip.
// A sliding car can have one front or rear tyre in it at a time.
function axleGravel(center: number, halfTrack: number, inner: number, outer: number) {
  const load = (x: number) => clamp(5 * Math.min(x - inner, outer - x), 0, 1)
  return 0.5 * (load(Math.abs(center - halfTrack)) + load(Math.abs(center + halfTrack)))
}

// Single-track tyre model in the car's body frame. All forces below are
// divided by mass. Braking and steering share a friction circle.
function tyre(slipAngle: number, limit: number, drive: number, stiffness: number) {
  const available = Math.sqrt(Math.max(0, limit * limit - drive * drive))
  if (available < 0.001) return 0
  return available * Math.tanh((slipAngle * stiffness) / available)
}

// A saturated contact patch takes time to start sliding and to roll freely
// again. Use the same fixed physics clock as the pedal and steering filters.
function sliding(previous: number, target: number, dt: number) {
  const next = smooth(previous, clamp(target, 0, 1), target > previous ? 24 : 17, dt)
  return next < 0.001 ? 0 : next
}

// The stick already supplies intermediate angles. Filter it at the simulation
// rate, not the display rate. Keep full lock, with finer corrections at speed
// and a quicker path back through centre when catching the rear.
function steer(car: Car, axis: number, pad: boolean, dt: number) {
  const response = car.spec.response
  if (!pad) return smooth(car.steer, axis, response * (axis === 0 ? 1.75 : 1), dt)
  const speed = Math.abs(car.speed)
  const fast = clamp((speed - 12) / 46, 0, 1)
  const opposite = axis * car.steer < 0
  const catching = axis * car.slip > 0 && Math.abs(car.slip) > Math.max(1.2, speed * 0.045)
  const target = catching ? axis : axis * (1 - fast * 0.34 * (1 - Math.abs(axis)))
  const rate =
    opposite || catching ? 3.4 : Math.abs(target) < Math.abs(car.steer) ? 2.8 : 2.1 - fast * 0.56
  return smooth(car.steer, target, response * rate, dt)
}

export function drive(circuit: Circuit, car: Car, input: Controls, dt: number, ai = false) {
  const s = car.spec
  const sin = Math.sin(car.yaw),
    cos = Math.cos(car.yaw)
  const w = s.width * 0.402 * cos
  const street = car.street
  const surveyed = circuit.surveyed
  const section = street ?? circuit.at(car.distance, car.offset)
  const forces = 'tx' in section ? roadForces(section) : undefined
  const width = ('halfWidth' in section && section.halfWidth) || asphaltEdge
  car.roadEdge = width
  // A gravel strip at a GP exit sits behind the kerb. The tyre must
  // actually reach it. Aremberg's gravel starts at the white line.
  const verge = surveyed ? circuit.vergeAt(car.distance, car.offset) : undefined
  const sand = verge?.sand && verge.gravelGap === undefined
  car.kerb = !sand && (!('halfWidth' in section) || hasKerb(section, car.offset))
  const dirtEdge = car.kerb ? width : width - 0.94
  const offRoad = street && clamp((street.edge + 0.6) * 0.66, 0, 1)
  const frontX = car.offset + s.front * sin
  const rearX = car.offset - s.rear * sin
  const frontDirt = offRoad ?? axleDirt(frontX, w, dirtEdge)
  const rearDirt = offRoad ?? axleDirt(rearX, w, dirtEdge)
  const dirt = (frontDirt + rearDirt) * 0.5
  let gravel = sand ? dirt : 0
  if (verge?.sand && verge.gravelGap !== undefined) {
    const inner = width + verge.gravelGap
    const outer = inner + (verge.gravelWidth ?? Infinity)
    gravel = 0.5 * (axleGravel(frontX, w, inner, outer) + axleGravel(rearX, w, inner, outer))
  }
  const edge = street
    ? street.edge > -0.6
    : car.kerb && Math.abs(car.offset) > width - 0.62 && Math.abs(car.offset) < width + 1.35
  const axis = steeringInput(input)
  const pressure = clamp(input.pedal ?? (input.brake ? -1 : Number(input.gas)), -1, 1)
  // Damp trigger steps without carrying throttle over into braking or a release.
  const from = car.pedal * pressure > 0 ? car.pedal : 0
  const pedal = input.pad ? smooth(from, pressure, pressure < 0 ? 64 : 42, dt) : pressure
  car.pedal = pedal
  car.reverseHold =
    input.pad && !input.blockReverse && car.speed === 0 && pressure < -0.18 ? car.reverseHold + dt : 0
  const brake = pedal < 0
  const v = car.speed,
    speed = Math.abs(v)
  const dir = Math.sign(v) || 1
  const squared = v * v
  const specFormula = car.model === 'formula'
  const prototype = isPrototype(car.model)
  const { cruise, tyre: compound, lock, manual } = car.kit
  if (brake || v < 0 || dirt > 0.45) car.cruising = false
  else if (pedal > 0 && cruise > 0) car.cruising = true
  const maintain = pedal === 0 && car.cruising && v > 0 && v < cruise + 0.35
  const throttle = maintain ? clamp((cruise - v) * 0.36 + 0.08, 0, 0.78) : Math.max(0, pedal)
  car.throttle = throttle
  car.steer = steer(car, axis, !!input.pad, dt)
  car.braking = brake && v > 0.1
  car.jolt = Math.max(0, car.jolt - 3.3 * dt)
  car.shift = Math.max(0, car.shift - dt)
  const duration = specFormula ? 0.048 : prototype ? 0.062 : 0.084
  let coupled: number
  if (manual) {
    coupled = selectGear(car, input.change, duration, dt)
    if (v < 0) coupled = revs(s, speed, 0)
  } else {
    const next = gearIndex(s, speed, car.gearIndex)
    if (next > car.gearIndex && v > 0) car.shift = duration
    car.gearIndex = next
    coupled = revs(s, speed, next)
  }
  const index = car.gearIndex
  // The clutch slips during launch until the first-gear road speed catches
  // up with the engine. Wheel torque remains limited by the launch curve.
  car.rpm = index === 0 && v >= 0 ? Math.max(coupled, launchRevs(car.rpm, throttle, dt)) : coupled
  if (car.blip > 0) car.rpm = Math.max(car.rpm, Math.min(1, coupled + 0.48 * car.blip))

  const wheelbase = s.front + s.rear
  const a = wheelbase * (1 - s.frontWeight)
  const b = wheelbase * s.frontWeight
  const height = specFormula ? 0.245 : prototype ? 0.292 : 0.385
  // Only motion along the course traces its crests, dips and banked arcs.
  // A car crossing the track still has drag and downforce at its full speed.
  const along = v * cos - car.slip * sin
  const load = wheelLoad(forces, along * along)
  const vertical = 9.81 * load + s.aero * squared * 0.73
  const transfer = clamp((car.accel * height) / (wheelbase * vertical), -0.18, 0.16)
  // Outside tyres gain less grip than the unloaded inside tyres lose. Use
  // filtered lateral acceleration for roll, including the effect of downforce.
  const roll = clamp((2 * car.lateral * height) / (s.width * 0.804 * vertical), -1, 1)
  const normal = (tyreGrip(s, squared) + s.grip * (load - 1)) * (1 - 0.065 * roll ** 2)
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
    manual && v >= 0
      ? manualDrive(car, powerPerKg, coupled)
      : Math.min(s.launch, powerPerKg / Math.max(speed, 1)) *
        (car.shift > 0 ? 0.32 : 0.96 + 0.04 * coupled)
  // A lower electronic limiter must not add drag or change the gear ratios.
  const aeroTop = Math.max(vehicles[car.model].top, s.top)
  const airDrag = ((powerPerKg / aeroTop - 0.34) * squared) / (aeroTop * aeroTop)
  const resistance =
    0.34 +
    airDrag * (1 - car.draft * 0.29) +
    dirt * (0.5 + 0.055 * speed + 0.0058 * squared) +
    gravel * Math.min(3.5, speed * 0.14)
  // Rotate gravity from road to body axes. At a quarter turn the bank
  // runs along the car, and the grade across it. Keep the low-speed hold.
  const climb = slopeAcceleration(section.grade)
  const bank = forces?.side ?? 0
  const slope = (climb * cos - bank * sin) * clamp(speed / 1.5, 0, 1)
  let fxFront = 0,
    fxRear = 0
  car.abs = 0
  car.tc = 0
  const manualBrake = !car.kit.abs && braking && v > 0
  const manualPower = !car.kit.tcs && pedal > 0 && v >= 0
  if (!manualBrake && (car.frontLock || car.rearLock)) {
    car.frontLock = v > 0 ? sliding(car.frontLock, 0, dt) : 0
    car.rearLock = v > 0 ? sliding(car.rearLock, 0, dt) : 0
  }
  if (!manualPower && car.wheelspin) {
    car.wheelspin = braking || v < 0 ? 0 : sliding(car.wheelspin, 0, dt)
  }
  // Manual inputs compete with cornering for the remaining grip. Loose
  // surfaces also widen the difference between peak and sliding friction.
  const corner = manualBrake || manualPower ? clamp(car.lateral / normal, -1, 1) : 0
  const loose = 1 - s.grip / vehicles[car.model].grip
  if (manualBrake) {
    // Mechanical brake torque stays available even on ice. Bias the two
    // axles slightly forwards and allow either to exceed its own limit.
    const requested = -pedal * brakeForce(vehicles[car.model], squared)
    const front = requested * (frontLoad + 0.028)
    const rear = requested - front
    const reserve = Math.sqrt(1 - 0.54 * corner ** 2)
    const moving = clamp((speed - 1) / 4, 0, 1)
    car.frontLock = sliding(car.frontLock, (front / (frontLimit * reserve) - 1) * 6 * moving, dt)
    car.rearLock = sliding(car.rearLock, (rear / (rearLimit * reserve) - 1) * 6 * moving, dt)
    const loss = 0.22 + loose * 0.25
    fxFront = -Math.min(front, frontLimit * (1 - loss * car.frontLock))
    fxRear = -Math.min(rear, rearLimit * (1 - loss * car.rearLock))
  } else if (braking) {
    // Scale pressure over the whole usable stroke, even on snow. ABS leaves
    // some steering authority at the limit and reports intervention to the pad.
    const brakes = brakeForce(s, squared)
    const target = Math.min(brakes, normal * 0.946) * Math.abs(pedal)
    fxFront = -dir * Math.min(target * frontLoad, frontLimit * 0.95)
    fxRear = -dir * Math.min(target * (1 - frontLoad), rearLimit * 0.94)
    if (car.kit.abs)
      car.abs = clamp(((brakes * Math.abs(pedal) - normal * (0.946 - dirt * 0.68)) / normal) * 4, 0, 1)
  } else if (manualPower) {
    // This drivetrain applies torque to the rear axle. Uncontrolled spin
    // can raise engine and wheel speeds without accelerating the chassis.
    const requested = throttle * engine
    const capacity = rearLimit * traction
    const reserve = Math.sqrt(1 - 0.8 * corner ** 2)
    car.wheelspin = sliding(car.wheelspin, (requested / (capacity * reserve) - 1) * 2.4, dt)
    fxRear = Math.min(requested, capacity * (1 - (0.16 + 0.25 * loose) * car.wheelspin))
    car.rpm = Math.max(car.rpm, coupled + (1 - coupled) * 0.9 * car.wheelspin)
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
    if (car.kit.tcs) car.tc = clamp((requested - fxRear) / Math.max(1, rearLimit), 0, 1)
    if (maintain) car.throttle = engine ? fxRear / engine : 0
  }
  const scale = 1 / (1 - car.offset * section.bend)
  stepBrakeHeat(car, braking ? fxFront : 0, braking ? fxRear : 0, dt)
  const roadTurn = along * section.bend * scale
  // A keyboard input asks for a turn rate. A damped steering rack translates
  // the demand to a wheel angle; lateral motion still comes from the tyres.
  const steering =
    1 + (lock / ((Math.PI * 24) / 180) - 1) * clamp((20 - speed) / 12, 0, 1) * car.steer ** 2
  // On a slippery surface, soften rapid digital inputs instead of repeatedly
  // saturating the front tyres. There is still full lock for tight turns.
  const response = clamp(0.3 + (0.7 * s.grip) / vehicles[car.model].grip, 0.68, 1)
  const requested = car.steer * maxTurnRate(v) * steering * response
  let demand = requested * dir
  let authority = ai || axis !== 0 ? 1 : 0
  // A short release window prevents an untouched wheel from driving a lap.
  if (ai || street || !input.headingAssist || v <= 1) car.assistTime = 0
  else car.assistTime = axis !== 0 ? 1.8 : Math.max(0, car.assistTime - dt)
  if (ai && !street) {
    const sideAngle = Math.atan2(car.slip * dir, Math.max(7, speed))
    const error = rejoinHeading(car) + clamp(sideAngle, -0.24, 0.24) * 0.82
    const assist =
      -Math.sign(car.offset) *
      clamp((Math.abs(car.offset) - (width + 0.15)) * 0.36, 0, 0.63) *
      (1 - Math.abs(car.steer))
    demand = roadTurn * 0.62 + (requested + assist) * dir - error * 4.5
  } else if (car.assistTime > 0 && axis === 0) {
    // Align to either direction of the local road, never to a lane position.
    // Fade out across the road so a U-turn can pass 90° without a tug.
    const error = car.yaw - Math.round(car.yaw / Math.PI) * Math.PI
    const slip = Math.atan2(car.slip, Math.max(7, v))
    authority =
      clamp((v - 1) / 6, 0, 1) *
      clamp((1.45 - Math.abs(error)) / 0.55, 0, 1) *
      Math.min(1, car.assistTime / 0.4)
    // With little grip the velocity vector trails the nose. Chasing the
    // full slip angle at speed would throw the driver past the new heading.
    const gripRate = normal / v
    const limit = Math.min(1.1, gripRate * 0.86)
    const correction = error + clamp(gripRate - 0.2, 0, 0.82) * clamp(slip, -0.24, 0.24)
    demand = clamp(roadTurn - 2.5 * correction, -limit, limit)
  }
  const rate = clamp(demand, -1.55 * steering, 1.55 * steering)
  // All corrections reach the road through the steering rack and tyres.
  // Simulation mode simply centres the wheels on release.
  const targetAngle =
    authority * dir * ((rate * wheelbase) / Math.max(speed, 6) + 0.14 * (rate - car.yawRate))
  const turnLock = Math.min(lock, 0.42 + (lock - 0.42) * clamp((23 - speed) / 13, 0, 1))
  const guided = clamp(targetAngle, -turnLock, turnLock)
  roadWheels(car, axis, requested, guided, ai, turnLock, dt)
  // A stationary contact patch cannot generate a lateral force by steering
  // alone. Blend in dynamic tyre slip as the car begins rolling.
  const slipFront =
    car.guidedRack * dir * Math.min(1, speed / 1.5) -
    Math.atan2(car.slip + a * car.yawRate, Math.max(speed, 8))
  const slipRear = -Math.atan2(car.slip - b * car.yawRate, Math.max(speed, 8))
  car.frontScrub = Math.abs(slipFront)
  car.rearScrub = Math.abs(slipRear)
  const fyFront =
    tyre(slipFront, frontLimit, fxFront, normal * frontLoad * 11.5) * (1 - 0.97 * car.frontLock)
  const fyRear =
    tyre(slipRear, rearLimit, fxRear / traction, normal * (1 - frontLoad) * (12.5 - 4.2 * drift)) *
    (1 - Math.max(0.97 * car.rearLock, 0.73 * car.wheelspin))
  const lateral = fyFront + fyRear + (bank * cos + climb * sin) * clamp(speed / 3, 0, 1)
  // When both axles roll straight, distribute their response to gravity
  // through the mass centre. The slight difference in tyre stiffness must
  // not steer the car downhill. Keep the full moment for a slide or lock.
  const balanced =
    slipFront === slipRear &&
    Math.abs(fyFront + fyRear) <= Math.hypot(bank, climb) &&
    !(dirt || car.frontLock || car.rearLock || car.wheelspin)
  const angular = balanced ? 0 : (a * fyFront - b * fyRear) / yawInertia(car)
  const yawDamping = clamp((Math.abs(car.slip) - 1.8) * 1.3, 0, 6) + 0.32
  car.yawRate += (angular - car.yawRate * yawDamping) * dt
  car.yawRate = clamp(car.yawRate, -1.6, 1.6)
  car.slip = clamp(car.slip + (lateral - v * car.yawRate) * dt, -12, 12)
  // Blend to non-slipping steering at parking speeds, including reverse.
  const low = clamp((10 - speed) / 6, 0, 1)
  if (low > 0 || v < 0) {
    const blend = v < 0 ? 1 : low
    car.yawRate = smooth(car.yawRate, (v * Math.tan(car.guidedRack)) / wheelbase, blend * 32, dt)
    car.slip = smooth(car.slip, b * car.yawRate, blend * 35, dt)
  }
  const previousYaw = car.yaw
  if (!street) car.yaw += (car.yawRate - roadTurn) * dt
  // Lift-off engine braking must not disappear the instant a trigger moves.
  const motorDrag = manual && v > 0 ? (1.15 + 2.35 * coupled) * (car.shift > 0 ? 0.2 : 1) : 2.4
  const overrun = car.revCut
    ? 2.4
    : maintain
      ? 0
      : motorDrag * clamp(speed / 5, 0, 1) * (1 - Math.abs(pedal))
  const drag = resistance + overrun
  const scrub =
    Math.abs(fyFront * Math.sin(car.guidedRack)) * clamp(squared / 196, 0, 1) + 0.13 * Math.abs(car.slip)
  const longitudinal = fxFront + fxRear - dir * (scrub + drag) - slope
  let next = v + longitudinal * dt
  // A feathered throttle that cannot overcome rolling resistance is still
  // a forward command. It must never roll the drivetrain into reverse.
  if (next * v < 0 || (!v && pedal >= 0 && next < 0)) next = 0
  if (!v && pedal < 0) next = input.pad && car.reverseHold < 0.32 ? 0 : fxRear * dt
  car.speed = clamp(next, -12, car.kit.limit)
  car.accel = smooth(car.accel, (car.speed - v) / dt, 14, dt)
  car.lateral = smooth(car.lateral, lateral, 10, dt)
  const lateralSpeed = car.speed * Math.sin(car.yaw) + car.slip * Math.cos(car.yaw)
  if (street) driveStreet(circuit, car, street, dt)
  else {
    car.offset += lateralSpeed * dt
    car.distance += dt * (car.speed * Math.cos(car.yaw) - car.slip * Math.sin(car.yaw)) * scale
    // The step above predicts motion in track coordinates. Express the
    // driver's actual heading in the new road frame using its exact turn.
    // Braking, reversing and changes of curvature must not steer the car.
    if (!ai && 'tx' in section) {
      const end = circuit.at(car.distance)
      const turn = Math.atan2(
        section.tx * end.tz - section.tz * end.tx,
        section.tx * end.tx + section.tz * end.tz,
      )
      car.yaw = previousYaw + (car.yawRate * dt - turn)
    }
  }
  const sideways = clamp((Math.max(Math.abs(slipRear), Math.abs(slipFront)) - 0.083) * 6, 0, 1)
  car.skid = Math.max(sideways * clamp(speed / 12, 0, 1), car.frontLock, car.rearLock, car.wheelspin)
  car.dirt = dirt
  if (edge) car.jolt = Math.max(car.jolt, speed * 0.003)
  const wall = circuit.vergeAt(car.distance, car.offset).wall
  if (!street && Math.abs(car.offset) > wallLimit(car, wall)) {
    const side = Math.sign(car.offset)
    const hit = side * lateralSpeed
    if (hit > 0) {
      car.cruising = false
      car.jolt = Math.max(car.jolt, Math.min(hit * 0.15, 1))
      // Resolve the impact in the body frame, with limited friction along
      // the barrier. Never set a heading, even for a head-on collision.
      const forward = Math.sin(car.yaw) * side
      const right = Math.cos(car.yaw) * side
      const impulse = hit * 1.14
      const friction = hit * clamp(speed * 0.006, 0.035, 0.36)
      const scrape = clamp(car.speed * right - car.slip * forward, -friction, friction)
      car.speed = clamp(car.speed - impulse * forward - scrape * right, -12, car.kit.limit)
      car.slip = clamp(car.slip - impulse * right + scrape * forward, -12, 12)
      const arm = dir * right * 0.5 * s.length
      car.yawRate = clamp(car.yawRate - clamp((arm * hit) / yawInertia(car), -0.85, 0.85), -1.6, 1.6)
    }
    car.offset = side * wallLimit(car, wall)
  }
  const freeSpin = car.wheelspin * Math.max(0, s.shifts[index] - speed) * 0.9
  car.spin += car.speed * (1 - car.frontLock) * dt
  car.rearSpin += (car.speed * (1 - car.rearLock) + freeSpin) * dt
}
