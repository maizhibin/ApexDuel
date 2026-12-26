import { clamp } from './circuit.ts'
import type { Car, Controls } from './race.ts'
import { idleRevs } from './vehicles.ts'

// Each entry in shifts is that ratio's road speed at redline. A wheel-driven
// downshift would over-rev even with the fuel cut, so reject it in advance.
export function selectGear(car: Car, change: Controls['change'], duration: number, dt: number) {
  const { speed, spec, gearIndex } = car
  const pressed = (change === 1 || change === -1) && !car.changeHeld
  car.changeHeld = !!change
  car.rejected = Math.max(0, car.rejected - dt)
  car.blip = Math.max(0, car.blip - dt)
  if (speed < 1.25) {
    // The launch clutch opens at walking pace, including during reverse.
    car.gearIndex = 0
    car.shift = car.rejected = car.blip = 0
  } else if (pressed && car.shift === 0) {
    const next = gearIndex + change
    if (next >= 0 && next < spec.shifts.length) {
      if (change < 0 && speed > 0.985 * spec.shifts[next]) car.rejected = 0.7
      else {
        car.gearIndex = next
        car.shift = duration * (change < 0 ? 1.18 : 1)
        car.blip = change < 0 ? 0.115 : 0
        car.rejected = 0
        car.revCut = false
      }
    }
  }
  const ratio = speed / spec.shifts[car.gearIndex]
  // Hysteresis allows road drag to pull the engine below the cut point
  // before fuel is restored. Never teleport a rolling car to a speed cap.
  car.revCut = car.gearIndex < spec.shifts.length - 1 && ratio >= (car.revCut ? 0.987 : 1)
  return clamp(ratio, idleRevs, 1)
}

export function manualDrive(car: Car, powerPerKg: number, coupled: number) {
  if (car.revCut) return 0
  const { spec, gearIndex, speed } = car
  const redline = spec.shifts[gearIndex]
  // A shorter gear multiplies the wheel torque. The clutch slips in first,
  // but in a tall gear at low rpm the engine is below its usable power band.
  const torque =
    0.46 + 0.68 * clamp((coupled - idleRevs) / 0.52, 0, 1) - 0.14 * clamp((coupled - 0.78) / 0.22, 0, 1)
  const wheel = gearIndex === 0 ? spec.launch : (powerPerKg * torque) / redline
  const force = Math.min(wheel, spec.launch, powerPerKg / Math.max(speed, 1))
  return force * (car.shift > 0 ? 0.08 : 1)
}

export function shiftCue(car: Car) {
  if (car.rejected > 0) return 'blocked'
  if (car.speed < 1.25 || car.shift > 0) return ''
  const { shifts } = car.spec
  const i = car.gearIndex
  if (
    i < shifts.length - 1 &&
    car.speed >= shifts[i] * 0.92 &&
    car.kit.limit >= shifts[i] &&
    !car.braking
  )
    return car.revCut || car.speed >= shifts[i] * 0.985 ? 'cut' : 'up'
  if (i > 0 && car.speed < shifts[i - 1] * 0.82) return 'down'
  return ''
}
