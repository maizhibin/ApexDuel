import { lateralSpeed, racecraft } from './ai-traffic.ts'
import { type Circuit, clamp, mix, smooth, wrap } from './circuit.ts'
import type { TrafficCar } from './city-traffic.ts'
import { maxTurnRate, rejoinHeading, wallLimit } from './dynamics.ts'
import type { Car, Controls } from './race.ts'
import { racingLine } from './racing-line.ts'
import { cornerSpeed, wheelLoad } from './road-forces.ts'
import { compounds } from './setup.ts'
import { brakeForce, type Difficulty, tyreGrip, type Vehicle, vehicles } from './vehicles.ts'

const levels = {
  easy: { grip: 0.5, pace: 0.63, brake: 0.42, gas: 0.64, reaction: 0.65 },
  normal: { grip: 0.68, pace: 0.88, brake: 0.57, gas: 0.9, reaction: 0.32 },
  hard: { grip: 0.8, pace: 1, brake: 0.71, gas: 1, reaction: 0.12 },
}

// The grid position fixes the driver's pace, braking point, use of the
// available track and willingness to stay in a tow. No player gap enters it.
const styles = [
  { pace: 1, brake: 1, width: 0.73, bias: 0.24, patience: 0.82 },
  { pace: 0.967, brake: 0.92, width: 0.55, bias: -0.79, patience: 1.19 },
  { pace: 0.989, brake: 1.06, width: 0.61, bias: 0.68, patience: 0.69 },
  { pace: 0.948, brake: 0.89, width: 0.48, bias: -0.38, patience: 1.34 },
  { pace: 0.979, brake: 0.96, width: 0.79, bias: 0.43, patience: 1.02 },
]

// Four-metre speed knots, including the grade and the grip already needed
// by a tightening turn. Two backwards passes cover the lap seam. A shower
// can reuse the same tyre profile repeatedly as the surface dries.
function trajectory(c: Circuit, difficulty: Difficulty, style: (typeof styles)[number]) {
  const path = racingLine(c).path
  const n = Math.ceil(c.length / 4)
  const step = c.length / n
  const level = levels[difficulty]
  const profiles = new WeakMap<Vehicle, Float32Array>()
  return (s: Vehicle) => {
    const cached = profiles.get(s)
    if (cached) return cached
    const speeds = new Float32Array(n)
    const top = s.top * level.pace * style.pace
    for (let i = 0; i < n; i++) {
      const j = Math.floor((i * c.samples.length) / n)
      const k = Math.max(path[j].bend, Math.abs(c.samples[j].bend))
      const v = cornerSpeed(s, k, level.grip * style.pace, top, path[j].forces)
      // Leave a little extra grip to catch the rear in high-speed sweepers.
      const margin = 0.045 * clamp((v - 42) / 20, 0, 1)
      speeds[i] = margin ? cornerSpeed(s, k, (level.grip - margin) * style.pace, top, path[j].forces) : v
      if (c.series === 'ring') {
        // The outer tyres have not reached the banking while crossing
        // the joint. Leave grip for the turn-in before the backward solve.
        const ahead = (j + Math.round(30 / c.step)) % c.samples.length
        const here = Math.abs(c.samples[j].apron ?? 0)
        const entry = Math.abs(c.samples[ahead].apron ?? 0)
        speeds[i] *= 1 - 0.1 * Math.min(1, Math.max(here, entry) * 14)
      }
    }
    for (let i = 2 * n - 1; i >= 0; i--) {
      const knot = i % n
      const p = path[Math.floor((knot * c.samples.length) / n)]
      const v2 = speeds[(i + 1) % n] ** 2
      const lateral = p.bend * v2 - (p.forces?.assist ?? 0)
      const grip = tyreGrip(s, v2) + s.grip * (wheelLoad(p.forces, v2) - 1)
      const available = Math.sqrt(Math.max(0, grip ** 2 - lateral * lateral))
      const brakes = Math.min(available, brakeForce(s, v2)) * level.brake * style.brake
      const decel = Math.max(0, brakes + p.slope)
      speeds[knot] = Math.min(speeds[knot], Math.sqrt(v2 + 2 * decel * step))
    }
    profiles.set(s, speeds)
    return speeds
  }
}

// Keep the front tyres available for a lane change. The same steering rack,
// ABS, brake forces and input limits as a human driver still apply in drive().
function pedalFor(delta: number, previous: number, throttle: number, limit: number, dt: number) {
  let requested = 0
  if (delta > 0) requested = clamp(delta / 2 + 0.16, 0, throttle)
  else if (delta < -0.27) requested = Math.max(-limit, delta * 0.42)
  // Briefly coasting between gas and brake avoids flickering the brake lights.
  const pressure = smooth(previous, requested, requested < previous ? 31 : 14, dt)
  return Math.abs(pressure) < 0.02 ? 0 : pressure
}

const dryGrip = compounds.sport.grip[0]
const snowGrip = compounds.winter.grip[2]

export function makeAI(
  circuit: Circuit,
  s: Vehicle,
  difficulty: Difficulty,
  index: number,
  lane: number,
  street: readonly TrafficCar[] = [],
) {
  const level = levels[difficulty]
  const style = styles[index % styles.length]
  const path = racingLine(circuit).path
  const profile = trajectory(circuit, difficulty, style)
  let speeds = profile(s)
  const stride = speeds.length / circuit.length
  function plan(d: number) {
    const u = wrap(d, circuit.length) * stride
    const i = Math.floor(u)
    return mix(speeds[i % speeds.length], speeds[(i + 1) % speeds.length], u - i)
  }
  const launch = level.reaction + ((index * 7) % 4) * 0.046
  const traffic = racecraft(circuit, style.patience, plan, street)
  let aim: number | undefined
  let avoiding = false
  let emergency = false
  let backing = false
  const input: Controls = { gas: false, brake: false, left: false, right: false, axis: 0, pedal: 0 }
  return (car: Car, cars: Car[], time: number, dt: number) => {
    if (time < launch) return input
    if (s !== car.spec) {
      s = car.spec
      speeds = profile(s)
    }
    const speed = Math.max(0, car.speed)
    const d = car.distance
    const grip = s.grip / vehicles[car.model].grip
    // The fitted dry line is shared with the optional route overlay. As the
    // actual tyre profile loses grip, leave more room at both apex and exit.
    const wet = clamp((dryGrip - grip) / (dryGrip - snowGrip), 0, 1)
    const near = circuit.at(d + speed * 0.22).bend
    const probe = wrap(d + speed * (0.55 + wet * 0.12), circuit.length) / circuit.step
    const i = Math.floor(probe)
    const ideal = mix(path[i % path.length].offset, path[(i + 1) % path.length].offset, probe - i)
    const turn = clamp(near * 100, -1, 1)
    const middle = circuit.series === 'city' ? 3.3 : 0
    const preferred =
      middle + style.bias + (ideal - middle) * style.width * (1 - 0.57 * wet) - 0.48 * wet * turn
    let line = preferred
    if (circuit.series === 'ring') {
      // Begin the lane change before the concrete starts. Waiting for
      // the normal line preview leaves the outside tyre over the lip.
      const ahead = wrap(d + Math.min(60, speed * 1.2), circuit.length) / circuit.step
      const entry = circuit.samples[Math.floor(ahead)].apron ?? 0
      const here = circuit.samples[i].apron ?? 0
      const bowl = Math.min(1, Math.max(Math.abs(here) * 10, Math.abs(entry) * 14))
      line = mix(preferred, -Math.sign(entry || here) * 2.85, bowl * (1 - wet))
    }
    const target = plan(d + 3 + speed * 0.105)
    const straight = speed > 23 && Math.abs(near) < 0.0035 && plan(d + speed * 1.25) > speed - 2
    const pass = traffic(car, cars, line, target, wet, straight, near)
    // A sudden closing hazard needs immediate braking while the steering
    // winds up. A car already changing lanes needs the grip to finish it.
    emergency = pass.urgent && (emergency || !avoiding)
    avoiding = pass.hazard
    const rate = pass.urgent ? 55 : pass.hazard ? 9 : 4.9
    const bound = car.roadEdge - 1.25
    const intent = time < 1.6 ? lane : clamp(pass.line, -bound, bound)
    aim = smooth(aim ?? car.offset, intent, rate, dt)

    // Feed in the road curvature and steer towards the requested lateral
    // velocity. Countersteer on excess sideslip before the car runs wide.
    const limit = pass.urgent ? 8.4 : 6.1
    const gain = emergency ? 3.45 : pass.urgent ? 2.5 : pass.hazard ? 1.95 : 1.53
    const lateral = clamp((aim - car.offset) * gain, -limit, limit)
    const direction = rejoinHeading(car)
    const heading = direction + Math.atan2(car.slip, Math.max(speed, 8))
    const feed = (near * speed * 0.41) / (1 - car.offset * near)
    const slipLimit = speed * 0.066 + 0.35
    const correction = 0.14 * (car.slip - clamp(car.slip, -slipLimit, slipLimit))
    const yaw = 0.18 * (car.yawRate - near * speed)
    // Under braking, damp the tendency of two adjacent cars to overshoot
    // back towards one another on a slippery road.
    const damping = 2.45 + (pass.urgent ? 0 : wet * clamp(-car.pedal * 2, 0, 1))
    const demand = feed + (4.5 * lateral) / Math.max(speed, 12) - heading * damping + correction - yaw
    let axis = clamp(demand / (maxTurnRate(speed) * clamp(0.3 + 0.7 * grip, 0.68, 1)), -1, 1)
    const edge = clamp((Math.abs(car.offset) - (car.roadEdge - 2.3)) / 2, 0, 1)
    const desired = pass.target * (1 - 0.16 * edge)
    const delta = (Math.abs(direction) > 0.85 ? Math.min(desired, 5.5) : desired) - speed
    let brake = pass.hazard ? (street.length ? 0.71 : 0.48) : 1
    if (emergency) brake = mix(0.9, 0.3, clamp((Math.abs(car.steer) - 0.75) * 6, 0, 1))
    const evade = emergency && pass.tight
    if (circuit.series === 'f1') input.pad = evade
    if (evade) {
      // Use the analog rack's catch response. Unwind earlier on the outside
      // of a bend, where the road itself is moving away from the car.
      const vx = lateralSpeed(car)
      const load = near * Math.sign(intent) * speed * speed
      const preview = mix(0.16, 0.3, wet) - clamp(load * (load > 0 ? 0.15 : 0.009), -0.055, 0.04)
      const lock = mix(0.7, 1, wet)
      axis = clamp((intent - car.offset - preview * vx) * 9, -lock, lock)
      // Trail off the brakes as the chassis rotates. Analog pedal input is
      // already filtered by drive(), so don't add another reaction delay.
      brake = clamp(
        mix(0.8, 0.86, wet) - 5 * Math.abs(direction) - 0.055 * Math.abs(vx),
        mix(0.05, 0.2, wet),
        0.85,
      )
    }
    // A car pushed nose-first against the fence cannot steer at rest.
    // Back up under its own power until the nose has room to swing out.
    if (Math.abs(direction) > 0.72 && speed < 2 && car.offset * Math.sin(car.yaw) > 0) {
      const room = wallLimit(car, circuit.vergeAt(d, car.offset).wall) - Math.abs(car.offset)
      backing = room < (backing ? 4.5 : 0.55)
    } else backing = false
    let pedal = evade ? -brake : pedalFor(delta, input.pedal ?? 0, level.gas, brake, dt)
    if (backing) {
      const blocked = cars.some((other) => {
        if (other === car || other.finish !== null) return false
        const ahead = wrap(other.distance - d + circuit.length / 2, circuit.length) - circuit.length / 2
        const across = other.offset - car.offset
        return (
          Math.hypot(ahead, across) < 5.5 && ahead * Math.cos(car.yaw) + across * Math.sin(car.yaw) < 0
        )
      })
      pedal = blocked ? Number(car.speed < 0) : car.speed < -3.5 ? 0 : -0.8
      axis = Math.sign(direction)
    }
    input.axis = axis
    input.pedal = pedal
    input.gas = pedal > 0
    input.brake = pedal < 0
    input.left = axis < -0.05
    input.right = axis > 0.05
    return input
  }
}
