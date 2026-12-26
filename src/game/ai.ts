import { type Circuit, clamp, smooth, wrap } from './circuit.ts'
import { maxTurnRate } from './dynamics.ts'
import type { Car, Controls } from './race.ts'
import { type Difficulty, speedInBend, type Vehicle } from './vehicles.ts'

const levels = {
  easy: { grip: 0.5, pace: 0.63, brake: 0.46, gas: 0.64, reaction: 0.65 },
  normal: { grip: 0.72, pace: 0.88, brake: 0.62, gas: 0.9, reaction: 0.32 },
  hard: { grip: 0.9, pace: 1, brake: 0.78, gas: 1, reaction: 0.12 },
}

type Obstacle = { other: Car; delta: number }

// For a stopped pack choose a gap wide enough for the whole car. A driver
// arriving alongside a faster rival should stay on that rival's near side
// instead of both aiming for the gap in the middle.
function clearLane(car: Car, obstacles: Obstacle[], aim: number) {
  const reach = Math.max(19, car.speed * 2.5 + 4)
  const stopped = obstacles.filter((o) => o.other.speed < 7 && o.delta >= -8 && o.delta < reach)
  if (stopped.length === 0) return
  // A late-arriving car behind us must yield. Deflecting the lead car just
  // before it reaches an opening leaves too little room to change lanes.
  const committed = stopped.some(({ delta }) => delta < car.speed * 1.22)
  let lane = aim,
    best = Infinity
  for (let x = -6.25; x <= 6.25; x += 0.25) {
    let cost = Math.abs(x - car.offset) + 0.4 * Math.abs(x - aim)
    for (const { other } of stopped) cost += 10 * Math.max(0, 3.15 - Math.abs(x - other.offset)) ** 2
    for (const { other, delta } of obstacles) {
      if (other.speed < 7 || Math.abs(delta) > 11 || (committed && delta < -4.8)) continue
      const side = Math.sign(car.offset - other.offset)
      cost += 2 * Math.max(0, 2.85 - (x - other.offset) * side)
    }
    if (cost < best) {
      lane = x
      best = cost
    }
  }
  return lane
}

// Sample the closed loop once. The reverse sweep propagates a corner's speed
// limit back up the straight, including across the start/finish line.
function trajectory(c: Circuit, s: Vehicle, difficulty: Difficulty, skill: number) {
  const n = Math.ceil(c.length / 4)
  const step = c.length / n
  const level = levels[difficulty]
  const plan = Array.from({ length: n }, (_, i) => {
    const k = c.at(step * i).bend
    return Math.min(s.top * level.pace * skill, speedInBend(s, k, level.grip * skill))
  })
  const decel = s.grip * level.brake
  for (let i = 2 * n - 1; i >= 0; i--) {
    plan[i % n] = Math.min(plan[i % n], Math.sqrt(plan[(i + 1) % n] ** 2 + 2 * decel * step))
  }
  return (d: number) => plan[Math.floor(wrap(d, c.length) / step) % n]
}

export function makeAI(
  circuit: Circuit,
  s: Vehicle,
  difficulty: Difficulty,
  index: number,
  lane: number,
) {
  const level = levels[difficulty]
  const variation = [1, 0.967, 0.989, 0.948, 0.979][index]
  let plan = trajectory(circuit, s, difficulty, variation)
  const launch = level.reaction + ((index * 7) % 4) * 0.046
  const laneBias = [0.3, -1.15, 1.32, -0.55, 0.86][index]
  let aim = lane
  let choice = 0
  let commit = 0
  const input: Controls = { gas: false, brake: false, left: false, right: false, axis: 0, pedal: 0 }
  return (car: Car, cars: Car[], time: number, dt: number) => {
    if (time < launch) return input
    if (s !== car.spec) {
      s = car.spec
      plan = trajectory(circuit, s, difficulty, variation)
    }
    const speed = Math.max(0, car.speed)
    const d = car.distance
    const near = circuit.at(d + speed * 0.16).bend
    const far = circuit.at(d + speed * 1.55 + 14).bend
    const strength = clamp(near * 100, -1, 1)
    let line = laneBias + 2 * strength - 1.25 * clamp(far * 100, -1, 1)
    const look = 4 + speed * 0.08
    let target = plan(d + look)
    const obstacles = cars.flatMap((other) => {
      if (other.id === car.id || other.finish !== null) return []
      const delta =
        wrap(other.distance - d + circuit.length * 0.5, circuit.length) - circuit.length * 0.5
      return delta < -12 || delta > 145 ? [] : [{ other, delta }]
    })
    const ahead = obstacles
      .filter(({ delta, other }) => delta > 0 && Math.abs(other.offset - car.offset) < 2.65)
      .sort((a, b) => a.delta - b.delta)[0]
    // A stopped or much slower car needs a lane change before full braking
    // consumes the front tyres' cornering grip.
    const hazard = ahead && speed - ahead.other.speed > Math.max(7, speed * 0.35)
    if (
      ahead &&
      ahead.delta <
        (hazard ? speed * 2.2 + 4 : Math.max(11, speed * 0.5 + (speed - ahead.other.speed) * 0.55))
    ) {
      const { other, delta } = ahead
      const closing = speed - other.speed
      if (time > commit && (closing > 0.4 || delta < 9)) {
        const cost = (side: number) => {
          const x = other.offset + side * 3.15
          if (Math.abs(x) > 6.6) return Infinity
          const busy = obstacles.some(
            (o) => o.other !== other && o.delta < delta + 6 && Math.abs(o.other.offset - x) < 2.45,
          )
          return (busy ? 100 : 0) + Math.abs(car.offset - x) + Math.abs(line - x) * 0.26
        }
        choice = cost(1) < cost(-1) ? 1 : -1
        commit = time + 1.25
      }
      if (time < commit) line = other.offset + choice * (hazard ? 3.45 : 3.17)
      if (delta < 6.7 + Math.max(0, closing) * 0.72)
        target = Math.min(target, Math.max(3, other.speed + (delta - 7) * 1.8))
    }
    for (const { other, delta } of obstacles) {
      if (
        Math.abs(delta) > 7.4 &&
        !(delta > 0 && delta < speed * 1.55 && speed - other.speed > Math.max(7, speed * 0.35))
      )
        continue
      if (car.offset < other.offset) line = Math.min(line, other.offset - 2.95)
      else line = Math.max(line, other.offset + 2.95)
    }
    if (time > 3) line = clearLane(car, obstacles, aim) ?? line
    if (time < 1.4) line = lane
    aim = smooth(aim, clamp(line, -6.55, 6.55), hazard ? 6 : 4, dt)
    const heading = car.yaw + Math.atan2(car.slip, Math.max(speed, 8))
    const lateral = clamp((aim - car.offset) * 1.9, -6, 6)
    const feed = near * speed * 0.34
    const axis = clamp(
      (feed + (4.5 * lateral) / Math.max(speed, 12) - heading * 0.8) / maxTurnRate(speed),
      -1,
      1,
    )
    if (Math.abs(car.offset) > 7) target = Math.min(target, 30)
    const delta = target - speed
    const pedal = delta > 0 ? clamp(delta / 2 + 0.16, 0, level.gas) : clamp(delta * 0.42, -1, 0)
    input.axis = axis
    input.pedal = pedal
    input.gas = pedal > 0
    input.brake = pedal < 0
    input.left = axis < -0.05
    input.right = axis > 0.05
    return input
  }
}
