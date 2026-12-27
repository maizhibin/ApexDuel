import { type Circuit, wrap } from './circuit.ts'
import { followsRoute } from './city-drive.ts'
import type { TrafficCar } from './city-traffic.ts'
import { hangzhouJunctions, hangzhouRoadAt } from './hangzhou.ts'
import type { Car, Race } from './race.ts'

// A compressed game cycle, shared by the two approaches. Offsets leave the
// first green long enough for a vehicle already near a crossing to clear it.
const green = 21,
  amber = 3,
  red = 12
export const signalCycle = green + amber + red
export const stopLine = 3.35 // distance from the zebra center, see city-roads.ts
export type CitySignal = { name: string; s: number; offset: number }
const offsets: [string, number][] = [
  ['葛岭路', 12],
  ['保俶路', 3],
  ['庆春路', 14],
  ['平海路', 6],
  ['解放路', 1],
  ['河坊街', 11],
  ['万松岭路', 4],
  ['龙井支路', 15],
  ['孤山路', 7],
]
export const streetSignals: CitySignal[] = []
for (const [name, offset] of offsets) {
  const j = hangzhouJunctions.find((p) => p.name === name && hangzhouRoadAt(p.s).name !== name)
  if (j) streetSignals.push({ name, s: j.s, offset })
}

// With no tour clock the road stays green, including on a replay of a race.
export function signalState(signal: Pick<CitySignal, 'offset'>, elapsed?: number) {
  if (elapsed === undefined) return { lamp: 'green', seconds: 0, frame: 0 } as const
  const phase = wrap(elapsed + signal.offset, signalCycle)
  const lamp = phase < green ? 'green' : phase < green + amber ? 'amber' : 'red'
  const end = lamp === 'green' ? green : lamp === 'amber' ? green + amber : signalCycle
  return { lamp, seconds: end - phase, frame: 1 + Math.floor(phase) } as const
}

// Use the same street coordinates and clock for the signal head, the
// driver's guide and ordinary traffic approaching in either direction.
function lightAhead(circuit: Circuit, distance: number, direction: number, elapsed: number) {
  const sign = circuit.reversed ? -1 : 1
  const dir = sign * direction
  const length = circuit.length
  const position = wrap(sign * distance, length)
  for (const signal of streetSignals) {
    const ds = wrap((signal.s - position) * dir - stopLine, length)
    if (ds > 155) continue
    const { lamp, seconds } = signalState(signal, elapsed)
    if (lamp === 'green') continue
    return { lamp, seconds, ds, line: sign * signal.s - direction * stopLine }
  }
}

export function approachSignal(race: Race, car: Car) {
  if (!race.tour || car.speed < -0.45 || !followsRoute(race.circuit, car)) return
  const light = lightAhead(race.circuit, car.distance, 1, race.elapsed)
  if (!light) return
  const { lamp, seconds, ds } = light
  const length = car.spec.length / 2
  if (ds < length - 0.25) return
  const speed = Math.max(0, car.speed)
  const braking = speed * 0.7 + speed ** 2 / (1.4 * car.spec.brake)
  return { lamp, seconds: Math.ceil(seconds), ds, brakeAt: length + Math.max(9, braking) }
}

export type SignalCue = NonNullable<ReturnType<typeof approachSignal>>

// Return the remaining travel of the front bumper, not the vehicle center.
// A negative result at a stop line means the nose has entered the junction:
// finish crossing instead of trapping a bus halfway across the zebra.
export function signalRoom(circuit: Circuit, v: TrafficCar, elapsed: number, grip: number) {
  const light = lightAhead(circuit, v.distance, v.direction, elapsed)
  if (!light) return Infinity
  const { ds, lamp, seconds, line } = light
  // Inside and outside lane lengths differ through curved approaches.
  const a = circuit.at(v.distance)
  const b = circuit.at(line)
  const turn = Math.atan2(a.tx * b.tz - a.tz * b.tx, a.tx * b.tx + a.tz * b.tz)
  const clearance = ds - v.direction * turn * v.offset - v.length / 2
  if (clearance <= 0) return Infinity
  const speed = Math.abs(v.speed)
  if (lamp === 'amber') {
    // A bend can slow a driver who would make the light at constant speed.
    // Only commit if the nose will clear even while braking for that bend.
    const decel = 4.4 * grip
    const time = Math.min(seconds, speed / decel)
    if (clearance < time * (speed - 0.5 * decel * time)) return Infinity
  }
  return Math.max(0, clearance - 0.76)
}
