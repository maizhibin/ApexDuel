import { circuits, grid } from './circuit.ts'
import { drive } from './dynamics.ts'
import { type Controls, idleControls, makeRace, timeStep } from './race.ts'
import type { Setup, Weather } from './setup.ts'
import { defaults, gearIndex, type Model, tyreGrip } from './vehicles.ts'

// Independent standing start and braking tests on the same level straight.
// Freeze the weather at the grid so changing tyres compares like with like.
export function measureSetup(model: Model, weather: Weather, setup: Setup) {
  const circuit = circuits[0]
  const [start, stop] = makeRace(circuit, 1, {
    ...defaults,
    weather,
    vehicles: [model, model],
    setup: [setup, setup],
  }).cars
  const target = start.kit.limit < 100 / 3.6 ? 80 : 100
  const speed = target / 3.6
  const gas: Controls = { ...idleControls(), gas: true }
  const brake = { ...idleControls(), brake: true }
  let ticks = 0
  // With TCS off a drift tyre on snow can take over 34 s to reach 100.
  // Keep a safety bound for the synchronous preview, never score a timeout.
  while (start.speed < speed && ticks < 60 / timeStep) {
    // Keep even the slowest snow launch clear of the first corner.
    start.distance = grid
    // The benchmark driver uses the same sequential shifter as the player.
    if (setup.manual)
      gas.change = start.speed >= start.spec.shifts[start.gearIndex] * 0.975 ? 1 : undefined
    drive(circuit, start, gas, timeStep)
    ticks++
  }
  stop.speed = speed
  if (setup.manual) stop.gearIndex = gearIndex(stop.spec, speed)
  for (let i = 0; i < 15 / timeStep && stop.speed > 0; i++) drive(circuit, stop, brake, timeStep)
  return {
    target,
    seconds: start.speed >= speed ? ticks * timeStep : Infinity,
    metres: stop.speed <= 0 ? stop.distance - grid : Infinity,
    lateralG: tyreGrip(start.spec, speed ** 2) / 9.81,
  }
}
