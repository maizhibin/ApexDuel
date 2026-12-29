import { makeAI } from './ai.ts'
import { stepBrakeHeat } from './brake-heat.ts'
import { asphaltEdge, type Circuit, clamp, grid, type Point, smooth, wrap } from './circuit.ts'
import { driverPose, enterStreet, type StreetState } from './city-drive.ts'
import { makeTraffic, stepTraffic } from './city-traffic.ts'
import { drive, steeringInput, wallLimit, yawInertia } from './dynamics.ts'
import { gapTrace, recordPassage } from './gaps.ts'
import { liveryFor } from './livery.ts'
import { type Conditions, conditions, equipment, factory, lampsOn } from './setup.ts'
import { advanceTrial, createTrial, type Mark, type RecordLap } from './trial.ts'
import {
  defaults,
  gearIndex,
  idleRevs,
  launchRevs,
  type Model,
  type Rules,
  revs,
  startingField,
  vehicles,
} from './vehicles.ts'

export type Controls = {
  gas: boolean
  brake: boolean
  left: boolean
  right: boolean
  axis?: number
  pedal?: number
  pad?: boolean
  blockReverse?: boolean
  change?: -1 | 1
  lookX?: number
  lookY?: number
  rear?: boolean
  headingAssist?: boolean
}
export type Player = 0 | 1
export const idleControls = (): Controls => ({ gas: false, brake: false, left: false, right: false })
export const timeStep = 1 / 120
export const grace = 30

function driver(id: number, model: Model, rules: Rules, sky: Conditions, human: boolean) {
  const setup = human ? rules.setup[id] : factory()
  if (!human && (rules.difficulty === 'hard' || rules.difficulty === 'adaptive')) {
    // When the player upgrades the engine in the garage, the matching
    // column can enter with the same legal tune. Never change it in a race.
    const slot = rules.mode === 'duel' ? id % 2 : 0
    const max = rules.setup[slot].maximum
    if (
      max > Math.round(vehicles[rules.vehicles[slot]].top * 3.6) &&
      max > Math.round(vehicles[model].top * 3.6)
    )
      setup.maximum = max
  }
  const kit = equipment(vehicles[model], setup, rules.weather)
  return {
    id,
    model,
    ...liveryFor(id, setup),
    spec: kit.profile(sky),
    kit,
    lamps: setup.lamps,
    lights: lampsOn(setup.lamps, sky),
    cruising: false,
    distance: grid + 10.8 * Math.floor(id / 2),
    street: undefined as StreetState | undefined,
    coast: 0,
    offset: id % 2 === 0 ? -2.8 : 2.8,
    roadEdge: asphaltEdge,
    kerb: true,
    speed: 0,
    yaw: 0,
    steer: 0,
    assistTime: 0,
    spin: 0,
    rearSpin: 0,
    frontLock: 0,
    rearLock: 0,
    frontHeat: 0,
    rearHeat: 0,
    frontScrub: 0,
    rearScrub: 0,
    wheelspin: 0,
    braking: false,
    jolt: 0,
    skid: 0,
    slip: 0,
    draft: 0,
    rack: 0,
    guidedRack: 0,
    yawRate: 0,
    accel: 0,
    lateral: 0,
    dirt: 0,
    shift: 0,
    gearIndex: 0,
    changeHeld: false,
    rejected: 0,
    blip: 0,
    revCut: false,
    rpm: idleRevs,
    throttle: 0,
    pedal: 0,
    reverseHold: 0,
    abs: 0,
    tc: 0,
    lapTimes: [] as number[],
    lastCrossing: 0,
    finish: null as number | null,
  }
}
export type Car = ReturnType<typeof driver>
export type Phase = 'grid' | 'countdown' | 'racing' | 'finished'

// In solo, put the steadier starter beside P1 so they don't block the
// lane ahead. In split-screen, give both columns an attacker up front.
const adaptiveSoloStyles = [1, 0, 2, 3, 4]
const adaptiveDuelStyles = [0, 2, 1, 3]

// Keep the original two-argument call available for a matched Formula duel.
export function makeRace(
  circuit: Circuit,
  laps: number,
  rules: Rules = { ...defaults, vehicles: ['formula', 'formula'] },
  record?: RecordLap,
  field: readonly Model[] = startingField(rules, circuit),
  sectors?: readonly Mark[],
) {
  const humans = rules.mode === 'duel' ? 2 : 1
  const sky = conditions(rules.weather, rules.time, 0)
  const city = circuit.series === 'city' && rules.mode !== 'trial'
  const tour = city && !!rules.city?.tour
  const traffic = city ? makeTraffic(circuit, rules.city?.traffic, tour) : []
  const cars = (tour ? field.slice(0, humans) : field).map((model, i) => {
    const car = driver(i, model, rules, sky, i < humans)
    if (circuit.series === 'ring') car.offset = i % 2 === 0 ? -2.65 : 2.65
    if (circuit.surveyed) {
      car.roadEdge = circuit.at(car.distance).halfWidth ?? asphaltEdge
    }
    if (circuit.series === 'city') car.offset = i % 2 === 0 ? 1.9 : 5.65
    if (tour) enterStreet(circuit, car)
    return car
  })
  const trial =
    rules.mode === 'trial' ? createTrial(cars[0], circuit.sectorEnds, record, sectors) : undefined
  const brains = cars.map((car) => {
    if (car.id < humans) return null
    const index = car.id - humans
    if (rules.difficulty !== 'adaptive') return makeAI(circuit, car, rules.difficulty, index, traffic)
    const pace = {
      player: cars[car.id % humans],
      finish: laps * circuit.length,
      headToHead: cars.length === 2,
    }
    const styles = humans === 2 ? adaptiveDuelStyles : adaptiveSoloStyles
    const style = pace.headToHead ? index : styles[index]
    return makeAI(circuit, car, pace, style, traffic)
  })
  return {
    circuit,
    sky,
    rules,
    humans,
    brains,
    trial,
    traffic,
    tour,
    laps: trial ? Infinity : laps,
    raceLaps: laps,
    phase: 'grid' as Phase,
    cars,
    gaps:
      !trial && !tour && cars.length > 1
        ? cars.map((car) => gapTrace(car.distance, circuit.length))
        : undefined,
    elapsed: 0,
    countdown: 3,
    firstFinish: null as number | null,
    ending: null as 'all' | 'timeout' | 'skipped' | null,
  }
}
export type Race = ReturnType<typeof makeRace>

// A narrow wake along the track reduces drag for a following car. Use the
// strongest wake only, and wrap gaps at the finish line even when lapping.
function slipstream(car: Car, cars: Car[], length: number) {
  if (car.speed < 22 || car.finish !== null) return 0
  const forward = Math.cos(car.yaw)
  if (Math.abs(forward) < 0.8) return 0
  const direction = Math.sign(forward)
  let draft = 0
  for (const leader of cars) {
    if (leader === car || leader.finish !== null || leader.speed < 22) continue
    const gap = wrap((leader.distance - car.distance) * direction, length)
    if (gap < 4 || gap > 43) continue
    if (Math.cos(leader.yaw) * direction < 0.8) continue
    const lane = clamp(1 - Math.abs(leader.offset - car.offset) / (1.7 + gap * 0.022), 0, 1)
    const speed = clamp((Math.min(leader.speed, car.speed) - 22) / 21, 0, 1)
    draft = Math.max(draft, (speed * lane * (43 - gap)) / 39)
  }
  return draft
}

export function gear(speed: number, spec = vehicles.formula, current = 0, manual = false) {
  if (speed < -0.15) return 'R'
  if (manual) return String(current + 1)
  if (speed < 0.15) return 'N'
  return String(gearIndex(spec, speed, current) + 1)
}

export function driverName(race: Race, car: Car) {
  return car.id < race.humans ? `P${car.id + 1}` : `AI ${car.id - race.humans + 1}`
}

// Use the earliest interpolated crossing, even if two cars finish in the same tick.
export function finishDeadline(race: Race) {
  return race.firstFinish === null ? Infinity : race.firstFinish + grace
}

export function skipFinish(race: Race) {
  if (race.phase !== 'racing' || race.firstFinish === null) return false
  race.ending = 'skipped'
  race.phase = 'finished'
  return true
}

const dot = (a: Point, b: Point) => a.x * b.x + a.z * b.z

function hull(car: Car, circuit: Circuit) {
  const p = driverPose(circuit, car)
  const heading = Math.atan2(p.tx, -p.tz) + car.yaw
  const forward = { x: Math.sin(heading), z: -Math.cos(heading) }
  const right = { x: -forward.z, z: forward.x }
  const extent = (axis: Point) =>
    (car.spec.width * Math.abs(dot(right, axis)) + car.spec.length * Math.abs(dot(forward, axis))) / 2
  const velocity = {
    x: car.speed * forward.x + car.slip * right.x,
    z: car.speed * forward.z + car.slip * right.z,
  }
  return { p, forward, right, extent, velocity }
}

// Separating-axis test in world space. Project the contact normal back into
// each driver's own track frame, including the shorter radius of an inside lane.
function contact(a: Car, b: Car, circuit: Circuit) {
  const length = circuit.length
  const delta = wrap(b.distance - a.distance + length / 2, length) - length / 2
  if (!a.street && (Math.abs(delta) > 8 || Math.abs(b.offset - a.offset) > 6)) return
  const A = hull(a, circuit)
  const B = hull(b, circuit)
  const span = { x: B.p.x - A.p.x, z: B.p.z - A.p.z }
  let penetration = Infinity
  let normal = A.right
  for (const axis of [A.right, B.right, A.forward, B.forward]) {
    const dist = dot(span, axis)
    const depth = A.extent(axis) + B.extent(axis) - Math.abs(dist)
    if (depth <= 0) return
    if (depth < penetration) {
      penetration = depth
      normal = dist >= 0 ? axis : { x: -axis.x, z: -axis.z }
    }
  }
  // In a symmetric nose-to-nose squeeze both side axes are equally valid.
  // Use their bisector so the array order doesn't give either driver a push.
  if (!a.street && Math.abs(delta) < 0.01 && Math.abs(Math.sin(a.yaw + b.yaw)) < 0.01) {
    const side = Math.sign(b.offset - a.offset) || 1
    normal = { x: -A.p.tz * side, z: A.p.tx * side }
    penetration = A.extent(normal) + B.extent(normal) - Math.abs(dot(span, normal))
  }
  // Approximate the point of contact by the midpoint. An offset hit uses
  // some of the impulse to rotate the cars, unlike a square nose-to-tail hit.
  const lever = (span.x * normal.z - span.z * normal.x) * 0.5
  const separating = dot(B.velocity, normal) - dot(A.velocity, normal) - lever * (a.yawRate + b.yawRate)
  const inverseMass = (car: Car) => (1 + lever ** 2 / yawInertia(car)) / car.spec.mass
  const impulse = (1.2 * Math.max(-separating, 0)) / (inverseMass(a) + inverseMass(b))
  for (const car of [a, b]) {
    const weight = (car === a ? b.spec.mass : a.spec.mass) / (a.spec.mass + b.spec.mass)
    const sign = car === a ? -1 : 1
    const hull = car === a ? A : B
    const p = hull.p
    const nx = -p.tz * normal.x + p.tx * normal.z
    const nz = p.tx * normal.x + p.tz * normal.z
    const correction = sign * (penetration + 0.004) * weight
    if (car.street) {
      car.street.x += correction * normal.x
      car.street.z += correction * normal.z
    } else {
      car.distance += (correction * nz) / (1 - car.offset * p.bend)
      const target = car.offset + correction * nx
      const bound = wallLimit(car, circuit.vergeAt(car.distance, target).wall)
      car.offset = clamp(target, -bound, bound)
    }
    const kick = impulse / car.spec.mass
    car.speed = clamp(car.speed + sign * dot(hull.forward, normal) * kick, -12, car.kit.limit)
    if (kick > 2) car.cruising = false
    car.slip = clamp(car.slip + sign * dot(hull.right, normal) * kick, -12, 12)
    car.yawRate = clamp(car.yawRate - (lever * kick) / yawInertia(car), -1.6, 1.6)
    car.jolt = Math.max(car.jolt, Math.min(1, kick / 11))
  }
}

export function standings(race: Race): Car[] {
  return [...race.cars].sort((a, b) => {
    if (a.finish !== null && b.finish !== null) return a.finish - b.finish
    if (a.finish !== null) return -1
    if (b.finish !== null) return 1
    return b.distance - a.distance
  })
}

export function stepRace(race: Race, inputs: readonly [Controls, Controls]) {
  if (race.phase === 'countdown') {
    // The clutch stays open on the grid. A held pedal brings the engine up
    // to launch revs without advancing either the clock or the wheels.
    for (const car of race.cars) {
      const input = inputs[car.id]
      // The front wheels can steer on the grid without loading the tyres
      // or carrying a held direction into the first physics tick.
      if (car.id < race.humans)
        car.rack = smooth(car.rack, steeringInput(input) * car.kit.lock, 11, timeStep)
      car.throttle =
        car.id >= race.humans ? 1 : clamp(input.pedal ?? Number(input.gas && !input.brake), 0, 1)
      car.pedal = car.throttle
      car.rpm = launchRevs(car.rpm, car.throttle, timeStep)
    }
    race.countdown = Math.max(0, race.countdown - timeStep)
    if (race.countdown < 1e-8) {
      race.phase = 'racing'
      race.countdown = 0
      // The trial's first ghost sample was allocated before grid steering.
      if (race.trial) {
        race.trial.recording[0].rack = race.trial.previous.rack = race.cars[0].rack
      }
    }
    return
  }
  if (race.phase !== 'racing') return
  // The interpolated first finish can put the deadline partway through a tick.
  const deadline = finishDeadline(race)
  const dt = Math.min(timeStep, deadline - race.elapsed)
  const { cars, circuit } = race
  if (race.rules.weather === 'showers') {
    race.sky = conditions('showers', race.rules.time, race.elapsed + dt)
    for (const car of cars) {
      car.spec = car.kit.profile(race.sky)
      car.lights = lampsOn(car.lamps, race.sky)
    }
  }
  const before = cars.map((car) => car.distance)
  const commands = cars.map((car) =>
    car.finish !== null ? null : (race.brains[car.id]?.(car, cars, race.elapsed, dt) ?? inputs[car.id]),
  )
  if (!race.tour)
    for (const car of cars) car.draft = smooth(car.draft, slipstream(car, cars, circuit.length), 6, dt)
  for (const car of cars) {
    const control = commands[car.id]
    if (control) drive(circuit, car, control, dt, !!race.brains[car.id])
    else {
      // The winner coasts clear of the line without changing the scored distance.
      stepBrakeHeat(car, 0, 0, dt)
      car.speed = Math.max(0, car.speed - 22 * dt)
      car.coast += car.speed * dt
      car.spin += car.speed * dt
      car.rearSpin += car.speed * dt
      car.yaw = smooth(car.yaw, Math.round(car.yaw / Math.PI) * Math.PI, 5, dt)
      car.steer = smooth(car.steer, 0, 6, dt)
      car.rack = smooth(car.rack, 0, 6, dt)
      car.guidedRack = smooth(car.guidedRack, 0, 6, dt)
      car.throttle = 0
      car.revCut = false
      car.rejected = car.blip = 0
      car.gearIndex = gearIndex(car.spec, car.speed)
      car.rpm = revs(car.spec, car.speed, car.gearIndex)
      car.braking = car.speed > 0
    }
  }
  for (let i = 0; i < cars.length; i++) {
    if (cars[i].finish !== null) continue
    for (let j = i + 1; j < cars.length; j++) {
      if (cars[j].finish === null) contact(cars[i], cars[j], circuit)
    }
  }
  if (race.traffic.length)
    stepTraffic(circuit, race.traffic, cars, race.sky, dt, race.tour ? race.elapsed : undefined)
  if (race.tour) {
    race.elapsed += dt
    return
  }
  for (const car of cars) {
    if (car.finish !== null) continue
    if (race.gaps) recordPassage(race.gaps[car.id], before[car.id], car.distance, race.elapsed, dt)
    const next = (car.lapTimes.length + 1) * circuit.length
    if (car.distance < next) continue
    // The first crossing from the starting grid is only the start. Each subsequent
    // crossing must complete another full forward lap, even after reversing.
    const prev = before[car.id]
    const split = race.elapsed + dt * clamp((next - prev) / (car.distance - prev), 0, 1)
    car.lapTimes.push(split - car.lastCrossing)
    car.lastCrossing = split
    if (car.lapTimes.length === race.laps) {
      car.finish = split
      race.firstFinish = Math.min(split, race.firstFinish ?? Infinity)
      car.distance = next
      car.jolt = 0
      car.skid = 0
      car.braking = true
    }
  }
  if (race.trial) advanceTrial(race.trial, cars[0], before[0], race.elapsed, dt)
  race.elapsed += dt
  if (race.firstFinish === null) return
  const all = cars.every((car) => car.finish !== null)
  if (all || race.elapsed >= deadline) {
    race.ending = all ? 'all' : 'timeout'
    race.phase = 'finished'
  }
}

export function formatTime(time: number) {
  const ms = Math.round(time * 1000)
  const minutes = String(Math.floor(ms / 60000)).padStart(2, '0')
  const seconds = String(Math.floor(ms / 1000) % 60).padStart(2, '0')
  return `${minutes}:${seconds}.${String(ms % 1000).padStart(3, '0')}`
}
