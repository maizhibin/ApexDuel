import type { CameraMode } from './camera.ts'
import { clamp, wrap } from './circuit.ts'
import type { Car, Race } from './race.ts'
import type { Conditions } from './setup.ts'

const unit = (v: number) => clamp(v, 0, 1)
type Perspective = CameraMode | 'rival'

export function enclosed(car: Car, view: Perspective) {
  return car.model !== 'formula' && (view === 'cockpit' || view === 'windshield')
}

// Feed a single opponent voice. Retain the same car through small changes
// in distance to avoid alternating timbres when running three abreast.
export function rival(race: Race, keep?: Car) {
  const player = race.cars[0]
  const length = race.circuit.length
  let best = 75
  let result: { car: Car; gain: number; pan: number; doppler: number } | undefined
  for (const car of race.cars) {
    if (car === player || car.finish !== null) continue
    const gap = wrap(car.distance - player.distance + length / 2, length) - length / 2
    const side = car.offset - player.offset
    const distance = Math.hypot(gap, side)
    const score = car === keep ? distance * 0.86 : distance
    if (distance >= 75 || score >= best) continue
    best = score
    const closing = ((player.speed - car.speed) * gap) / Math.max(3, distance)
    result = {
      car,
      gain: (0.71 * unit((75 - distance) / 23)) / (1 + 0.072 * distance),
      pan: clamp(side / (4.6 + distance * 0.09), -0.85, 0.85),
      doppler: 1 + clamp(closing / 343, -0.08, 0.08),
    }
  }
  return result
}

// Contact with the red/white panels, using the same tyre centres as drive().
// Either side of the car can hit the strip when rejoining from the grass.
function panel(x: number, edge: number) {
  const d = Math.abs(x) - edge
  return unit(Math.min(d + 0.13, 1.06 - d) / 0.26)
}

export function kerbContact(car: Car) {
  if (!car.kerb) return 0
  const sin = Math.sin(car.yaw)
  const w = 0.402 * car.spec.width * Math.cos(car.yaw)
  const front = car.offset + car.spec.front * sin
  const rear = car.offset - car.spec.rear * sin
  const edge = car.roadEdge
  return (
    (panel(front + w, edge) + panel(front - w, edge) + panel(rear + w, edge) + panel(rear - w, edge)) *
    0.5
  )
}

// The physics engine also raises jolt on kerbs. Exclude that sustained
// vibration from the impact detector, including on a fast straight.
export function impact(car: Car, previous: number) {
  const vibration = Math.abs(car.speed) * 0.003
  const offset = Math.abs(car.offset)
  const edge = car.kerb && offset > car.roadEdge - 0.62 && offset < car.roadEdge + 1.35
  return car.jolt > previous + 0.067 && car.jolt > (edge ? vibration + 0.02 : 0.095) ? car.jolt : 0
}

export function engineMix(car: Car, view: Perspective, time: number, blip: number) {
  const closed = enclosed(car, view)
  const bumper = view === 'bumper'
  const throttle = car.speed < 0 ? unit(-car.pedal) : car.throttle
  const rpm = car.rpm
  const pulse = Math.sin(67 * time + car.id * 2)
  const launch = unit(1 - Math.abs(car.speed) / (car.spec.shifts[0] * 0.61)) * throttle
  const limiter = unit((rpm - 0.985) * 67) * throttle
  const torque = Math.max(throttle, 0.78 * blip) * (1 - car.tc * (0.18 + 0.12 * pulse))
  const cut =
    car.shift > 0
      ? 0.32
      : car.revCut
        ? 1 - 0.46 * throttle
        : 1 - (launch + limiter) * (0.11 + 0.1 * pulse)
  const flutter =
    (0.005 + 0.037 * launch + 0.029 * (1 - rpm) ** 3) * (pulse + 0.46 * Math.sin(31 * time))
  const exhaust = (0.048 + rpm * 0.112 + (0.126 + rpm * 0.079) * torque) * cut
  const intake = (0.013 + rpm * 0.043 + torque * (0.055 + rpm * 0.137)) * cut
  const glass = view === 'windshield'
  return {
    rate: rpm * (1 + flutter + blip * 0.026 - launch * 0.096),
    exhaust: exhaust * (closed ? 0.66 : bumper ? 0.43 : 0.9),
    exhaustHz: (485 + 610 * rpm + 1190 * torque * rpm) * (closed ? (glass ? 0.73 : 0.49) : 1),
    intake: intake * (closed ? 1.12 : bumper ? 1.17 : 1),
    intakeHz: (560 + rpm * (810 + 1230 * torque * rpm)) * (closed ? (glass ? 0.91 : 0.62) : 1),
  }
}

export function roadMix(car: Car, view: CameraMode, sky: Conditions, time: number) {
  const closed = enclosed(car, view)
  const speed = Math.abs(car.speed)
  const roll = unit(speed / 19)
  const fast = unit(speed / 80)
  const open = closed ? (view === 'cockpit' ? 0.42 : 0.62) : view === 'bumper' ? 1.35 : 1
  const hardBrake = car.braking ? unit(-car.pedal) ** 2 : 0
  // Even a clean, loaded corner has slip angle. Reserve sustained, loud
  // squeal for a car that is also sliding laterally or rotating off line.
  const slide = unit((Math.abs(car.slip) - 2.8) / 5 + (Math.abs(Math.sin(car.yaw)) - 0.08) * 3)
  const slip = unit(
    car.skid * (0.28 + 0.72 * slide) +
      0.28 * car.tc +
      hardBrake * 0.13 +
      car.abs * (0.25 + 0.1 * Math.sin(time * 82)),
  )
  const scrub = 1 - Math.min(1, car.dirt + (sky.snow ? 0.74 : sky.water * 0.53))
  const tread = car.kit.tyre === 'wet' || car.kit.tyre === 'winter'
  const water =
    sky.water * (0.19 + 0.044 * Math.sin(car.distance * 0.23) + 0.026 * Math.sin(car.distance * 0.46))
  return {
    gearbox:
      (closed ? (view === 'cockpit' ? 0.051 : 0.031) : 0.009) *
      roll *
      (car.shift ? 0.33 : 0.77 + 0.23 * car.throttle),
    wind: open * (0.023 * roll + 0.131 * fast ** 1.5) * (1 - 0.42 * car.draft),
    spray: open * (sky.rain * 0.055 + water * Math.sqrt(fast) + (tread ? 0.037 : 0.019) * fast),
    sprayHz: (closed ? 1320 : 2090) + 1740 * fast,
    slip: (closed ? 0.19 : 0.24) * slip * roll * scrub,
    slipRate: 0.68 + fast * 0.312 + 0.38 * slip + 0.019 * Math.sin(time * 18),
    kerb: kerbContact(car) * roll * (0.1 + fast * 0.112),
    grit: (0.226 * car.dirt + (sky.snow ? 0.084 : 0) + car.abs * 0.024) * roll,
  }
}
