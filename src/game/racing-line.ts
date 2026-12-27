import { asphaltEdge, type Circuit, clamp, mix, slopeAcceleration, wrap } from './circuit.ts'
import type { Car } from './race.ts'
import { cornerSpeed, roadForces, wheelLoad } from './road-forces.ts'
import { brakeForce, tyreGrip, type Vehicle, vehicles } from './vehicles.ts'

// Fit the entire lap at once. A turn's exit is also the next turn's approach.
// Vary lateral offsets at 7 m knots, leaving room for the body and a correction.
function fitLine(circuit: Circuit) {
  const n = Math.round(circuit.length / 7)
  const h = circuit.length / n
  // Keep the route guide on the right half of two-way city roads.
  const city = circuit.series === 'city'
  const gp = circuit.series === 'f1'
  const edge = city ? 2.15 : circuit.series === 'ring' ? 2.4 : gp ? 3.8 : asphaltEdge - 3.8
  const knots = Array.from({ length: n }, (_, i) => circuit.at(h * i))
  // Adjacent arcs of a tightening bend can have the same sign. Minimising
  // curvature alone can put the whole second apex on the outside. Anchor
  // the two knots around each sustained apex while fitting the entire lap.
  const lower = new Float64Array(n).fill(-edge)
  const upper = new Float64Array(n).fill(edge)
  // Leave room for the outside wheels and a steering correction on
  // narrow approaches, especially when braking across a grade change.
  if (circuit.series === 'ring') {
    for (const [i, p] of knots.entries()) {
      const room = Math.min(edge, (p.halfWidth ?? asphaltEdge) - 2.1)
      if (p.bend < 0.004) upper[i] = room
      if (p.bend > -0.004) lower[i] = -room
    }
  }
  if (gp) {
    // At a hairpin the inside lane is shorter by the fraction d/R.
    // Reserve room for the tyres and limit the cut before fitting the
    // transition, otherwise a single metre can cost a third of the arc.
    for (const [i, p] of knots.entries()) {
      let room = Math.min(edge, (p.halfWidth ?? asphaltEdge) - 2.6)
      for (let d = -16; d <= 16; d++) {
        const k = Math.abs(circuit.samples[wrap(Math.round(h * i) + d, circuit.samples.length)].bend)
        if (k > 0) room = Math.min(room, 0.18 / k)
      }
      lower[i] = -room
      upper[i] = room
    }
  }
  const { samples, step } = circuit
  let entry = 0
  while (entry < samples.length) {
    const inside = Math.sign(samples[entry].bend)
    let end = entry
    while (end < samples.length && samples[end].bend * inside > 0.004) end++
    if ((end - entry) * step >= 4 * h) {
      const knot = Math.floor(((entry + end) * step) / (2 * h))
      const bound = inside > 0 ? lower : upper
      for (const i of [knot, (knot + 1) % n]) {
        const room = gp ? Math.abs(bound[i]) : edge
        bound[i] = inside * Math.min(room, edge * 0.85)
      }
    }
    entry = Math.max(end, entry + 1)
  }
  // Drop the whole car into the concrete bowl. A least-curvature
  // solve alone wants to straddle its lip and misses the extra banking.
  if (circuit.series === 'ring') {
    for (const [i, p] of knots.entries()) {
      const bank = p.apron ?? 0
      if (Math.abs(bank) < 0.07 || Math.abs(p.bend) < 0.016) continue
      const inside = -Math.sign(bank)
      lower[i] = inside > 0 ? 2.72 : -2.94
      upper[i] = inside > 0 ? 2.94 : -2.72
    }
  }
  const bend = knots.map(({ x, z, tx, tz }, i) => {
    const a = knots[wrap(i - 1, n)]
    const b = knots[(i + 1) % n]
    return (a.z - 2 * z + b.z) * tx - (a.x - 2 * x + b.x) * tz
  })
  // Minimise squared curvature using a linearised normal displacement:
  // k + offset'' + k² * offset. Dampen the radius term to favour a shorter
  // line through long corners. A weak centre bias keeps long straights tidy.
  const center = bend.map((b) => -2 + 0.55 * (b / h) ** 2)
  const penalty = 1.4e-9 * h ** 4
  const offsets = new Float64Array(n)
  const guess = new Float64Array(n)
  const residual = new Float64Array(n)
  function difference(v: Float64Array, i: number) {
    return v[i ? i - 1 : n - 1] + center[i] * v[i] + v[i + 1 === n ? 0 : i + 1]
  }
  // Projected gradient with momentum. The squared second difference has
  // spectral norm at most 16. Only run this solve once per circuit.
  for (let pass = 0; pass < 520; pass++) {
    for (let i = 0; i < n; i++) residual[i] = bend[i] + difference(guess, i)
    for (let i = 0; i < n; i++) {
      const delta = (difference(residual, i) + penalty * guess[i]) / (16 + penalty)
      const value = clamp(guess[i] - delta, lower[i], upper[i])
      guess[i] = value + (pass / (pass + 3)) * (value - offsets[i])
      offsets[i] = value
    }
  }
  // Periodic cubic B-spline. Its positive weights preserve the track bounds.
  return circuit.samples.map((_, index) => {
    const u = (index * circuit.step) / h
    const i = Math.floor(u)
    const t = u - i
    const offset =
      (city ? 3.6 : 0) +
      ((1 - t) ** 3 * offsets[wrap(i - 1, n)] +
        (4 - 6 * t ** 2 + 3 * t ** 3) * offsets[i] +
        (4 - 6 * (1 - t) ** 2 + 3 * (1 - t) ** 3) * offsets[(i + 1) % n] +
        t ** 3 * offsets[(i + 2) % n]) /
        6
    const p = circuit.at(index * circuit.step, offset)
    return { x: p.x, z: p.z, offset, forces: roadForces(p), grade: p.grade }
  })
}

function describeLine(circuit: Circuit) {
  const path = fitLine(circuit)
  const n = path.length
  return path.map(({ x, z, offset, forces, grade }, i) => {
    // Signed circumcircle curvature of the actual line, across a 24 m chord.
    const a = path[wrap(i - 12, n)]
    const b = path[(i + 12) % n]
    const dx = b.x - a.x
    const dz = b.z - a.z
    const chord = Math.hypot(dx, dz)
    const bend =
      (2 * ((x - a.x) * (b.z - z) - (z - a.z) * (b.x - x))) /
      (chord * Math.hypot(x - a.x, z - a.z) * Math.hypot(b.x - x, b.z - z))
    const next = path[(i + 1) % n]
    // Allow for steering corrections or a slightly different lane through
    // the bend. Average over the entry and exit to avoid a step in grip.
    let road = 0
    for (let j = -10; j <= 10; j++) road += circuit.samples[wrap(i + j, n)].bend
    const k = Math.max(Math.abs(bend), Math.abs(road / 21))
    const slope = slopeAcceleration(grade)
    const ds = Math.hypot(next.x - x, next.z - z) * (forces ? Math.hypot(1, grade) : 1)
    return { x, z, offset, bend: k, slope, forces, ds }
  })
}
type Line = ReturnType<typeof describeLine>

// Reaction in seconds. A lift cue leaves more time and grip in reserve than
// a brake cue. Neither changes the car's actual grip or steering.
const margins = {
  lift: { grip: 0.68, braking: 0.44, reaction: 0.68 },
  brake: { grip: 0.85, braking: 0.78, reaction: 0.29 },
}

// Work backwards from each corner's sustainable speed. Split braking and
// cornering across the same friction circle as the game's tyre model.
function speedProfile(
  line: Line,
  step: number,
  spec: Vehicle,
  margin: typeof margins.lift,
  reserve: number,
) {
  const n = line.length
  // Leave headroom for slipstreaming. Reaching top speed on the straight
  // alone is never a reason to brake.
  const free = Math.max(90, spec.top * 1.3)
  const limits = new Float64Array(n)
  for (let i = 0; i < n; i++)
    limits[i] = cornerSpeed(spec, line[i].bend, margin.grip, free, line[i].forces)
  // Two passes carry the next braking zone over the lap seam.
  for (let j = 2 * n - 1; j >= 0; j--) {
    const i = j % n
    const v2 = limits[(i + 1) % n] ** 2
    const { forces } = line[i]
    const load = tyreGrip(spec, v2) + spec.grip * (wheelLoad(forces, v2) - 1)
    const side = v2 * line[i].bend - (forces?.assist ?? 0)
    const available = Math.sqrt(Math.max(0, load * load - side * side))
    // Gravity changes the stopping distance even while coasting. Reuse
    // the projection for both cues and every tyre or weather profile.
    const braking = reserve * margin.braking * Math.min(brakeForce(spec, v2), available)
    const decel = Math.max(0, braking + line[i].slope)
    limits[i] = Math.min(limits[i], Math.sqrt(v2 + 2 * decel * line[i].ds))
  }
  // Compare at the latest point reached during the driver's reaction.
  // Propagate warnings earlier, without ever clearing one before corner exit.
  // Keep the iterative solve in double precision. Only pack its final
  // speeds, as showers can cache 25 profiles per driver on a 20 km lap.
  const plan = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const speed = limits[i]
    const look = (margin.reaction * speed) / step
    const ahead = Math.floor(look)
    const later = mix(limits[(i + ahead) % n], limits[(i + ahead + 1) % n], look - ahead)
    plan[i] = Math.min(speed, later)
  }
  return plan
}

type Plan = { lift: Float32Array; brake: Float32Array }
type Driver = Pick<Car, 'distance' | 'speed' | 'spec'> & Partial<Pick<Car, 'kit' | 'model'>>
function build(circuit: Circuit) {
  const path = describeLine(circuit)
  const lastBend = circuit.samples.findLastIndex((p) => Math.abs(p.bend) > 0.001)
  const assisted = new WeakMap<Vehicle, Plan>()
  const manual = new WeakMap<Vehicle, Plan>()
  function forCar(car: Driver, remaining = Infinity) {
    // Two drivers on dry slicks can share the same spec but different ABS settings.
    const base = car.kit?.abs === false && car.model ? vehicles[car.model] : undefined
    const profiles = base ? manual : assisted
    let plan = profiles.get(car.spec)
    if (!plan) {
      // Extra stopping distance under sustained lock, calibrated against
      // full-pressure braking on dry, wet and snowy approaches. Keep the
      // same apex and reaction margins for drivers who can feather the brake.
      const grip = base ? 0.95 - 0.21 * Math.sqrt(Math.max(0, 1 - car.spec.grip / base.grip)) : 1
      // GP chicanes need some tyre force for the change of direction
      // during trail braking, especially on the new narrow entries.
      const reserve = circuit.series === 'f1' ? 0.85 * grip : grip
      plan = {
        lift: speedProfile(path, circuit.step, car.spec, margins.lift, reserve),
        brake: speedProfile(path, circuit.step, car.spec, margins.brake, reserve),
      }
      profiles.set(car.spec, plan)
    }
    const { lift, brake } = plan
    const speed = Math.max(0, car.speed)
    const cursor = wrap(car.distance, circuit.length) / circuit.step
    const n = path.length
    const finalLap = remaining <= circuit.length
    // Blend over two arrow lengths, especially where a bend opens onto
    // a straight. Don't warn about the next lap after the chequered flag.
    function risk(index: number) {
      let sum = 0
      for (let j = index - 4; j <= index + 4; j++) {
        if (finalLap && j > lastBend) continue
        const i = wrap(j, n)
        sum += clamp((speed - lift[i]) / Math.max(0.5, brake[i] - lift[i]), 0, 1)
      }
      return sum / 9
    }
    // The turn prompt reads the first visible arrows beyond the bonnet.
    const near = cursor + 6 / circuit.step
    const start = Math.floor(near)
    const urgency = mix(risk(start), risk(start + 1), near - start)
    return { cursor, risk, urgency }
  }
  return { path, forCar }
}

export type Cue = 'clear' | 'lift' | 'brake'

// Hysteresis keeps the text steady when the driver feathers the throttle.
export function turnCue(urgency: number, previous: Cue): Cue {
  if (urgency >= (previous === 'brake' ? 0.65 : 0.78)) return 'brake'
  if (urgency >= (previous === 'clear' ? 0.29 : 0.17)) return 'lift'
  return 'clear'
}

const cache = new WeakMap<Circuit, ReturnType<typeof build>>()
export function racingLine(circuit: Circuit) {
  let line = cache.get(circuit)
  if (!line) {
    line = build(circuit)
    cache.set(circuit, line)
  }
  return line
}
