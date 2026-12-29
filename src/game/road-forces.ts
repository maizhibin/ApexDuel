import { clamp, type Sample } from './circuit.ts'
import { speedInBend, type Vehicle } from './vehicles.ts'

// Normal acceleration in g = base + rate * speed². A compression or
// positive banking loads the suspension. A crest unloads it. Ground contact
// is continuous in this tyre model, so limit both ends of its travel.
const minimum = 0.58
const maximum = 1.36

export function roadForces(p: Sample) {
  if (p.bank === undefined && p.vertical === undefined) return
  const bank = p.bank ?? 0
  const up = 1 / Math.sqrt(1 + bank * bank)
  const side = -9.81 * bank * up
  const rate = ((p.vertical ?? 0) - p.bend * bank * up) / 9.81
  return { up, rate, side, assist: Math.sign(p.bend) * side }
}

type Forces = ReturnType<typeof roadForces>
export function wheelLoad(forces: Forces, v2: number) {
  return forces ? clamp(forces.up + forces.rate * v2, minimum, maximum) : 1
}

// Solve v² × curvature = bank assistance + usable tyre force. The two
// clipped limits cover the same suspension stops as the live car.
export function cornerSpeed(spec: Vehicle, k: number, usage: number, top: number, forces: Forces) {
  if (!forces) return speedInBend(spec, k, usage, top)
  const available = spec.grip * usage
  const demand = Math.abs(k) - spec.aero * usage
  if (demand <= 0) return top
  const { up, rate, assist } = forces
  const effective = demand - available * rate
  const nominal = effective <= 0 ? top * top : (available * up + assist) / effective
  const v2 = clamp(
    nominal,
    (available * minimum + assist) / demand,
    (available * maximum + assist) / demand,
  )
  return Math.min(top, Math.sqrt(Math.max(0, v2)))
}
