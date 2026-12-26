import type { Car } from './race.ts'
import { isPrototype } from './vehicles.ts'

// Excess temperature of each axle's friction bands, in visual degrees above
// ambient. These effective capacities are tuned for the game, not measured
// component data. They never feed back into the tyre forces or brake balance.
function band(heat: number, power: number, speed: number, dt: number) {
  const cooling = 0.022 + speed * 0.00112 + heat * heat * 5.4e-8
  return Math.min(1000, Math.max(0, heat + (power - cooling * heat) * dt))
}

export function stepBrakeHeat(car: Car, front: number, rear: number, dt: number) {
  if (!(front || rear || car.frontHeat || car.rearHeat)) return
  const speed = Math.abs(car.speed)
  const capacity = car.model === 'formula' ? 1830 : isPrototype(car.model) ? 2260 : 3010
  // Dynamics reports longitudinal force per kg. Torque times wheel speed
  // reduces to force times rolling speed. A locked tyre dissipates energy
  // on the road while the stopped disc does virtually no work.
  const work = (car.spec.mass * speed * 0.93) / capacity
  const frontPower = Math.abs(front) * (1 - car.frontLock) * work
  const rearPower = (Math.abs(rear) * (1 - car.rearLock) * work) / 0.95
  car.frontHeat = band(car.frontHeat, frontPower, speed, dt)
  car.rearHeat = band(car.rearHeat, rearPower, speed, dt)
}
