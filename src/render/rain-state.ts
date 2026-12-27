import { clamp, wrap } from '../game/circuit.ts'
import type { Car, Race } from '../game/race.ts'
import { weatherTime } from './precipitation.ts'

export const sweep = { start: 0.05, end: 2.87, heel: 0.21, tip: 0.74 }
const parked = { angle: sweep.start, phase: 1, duration: 1, wait: 0, dwell: 2 }

// Day, twilight and night share the glass and spray geometry. Adjust the
// highlights to the ambient light without changing the weather simulation.
export function glassDarkness({ sky }: Race) {
  return sky.night ? 1 : sky.dusk ? 0.39 : 0
}

function fade(start: number, end: number, x: number) {
  const t = clamp((x - start) / (end - start), 0, 1)
  return t * t * (3 - 2 * t)
}

// Each interval contains a whole number of out-and-back strokes. Lighter
// showers increase the dwell at the cowl, never the blade's turning point.
function motor(clock: number, interval: number, duration: number, previous = interval - duration) {
  const t = clock % interval
  const phase = Math.min(t / duration, 1)
  const travel = 0.5 - 0.5 * Math.cos(phase * 2 * Math.PI)
  const angle = sweep.start + (sweep.end - sweep.start) * travel
  const wait = clock < interval ? previous : interval - duration
  return { angle, phase, duration, wait, dwell: Math.max(0, t - duration) }
}

export function wiper(race: Race, driver: Car, animate: boolean) {
  if (!animate || driver.model === 'formula') return parked
  const clock = weatherTime(race)
  const period = 1.08 + driver.id * 0.037
  if (race.sky.snow) return motor(clock, 2.28, 1.31)
  if (race.rules.weather === 'rain') return motor(clock, period, period - 0.09)
  if (race.rules.weather === 'showers') {
    // The 74 s shower in setup.ts ends at 42 s. Clear residual spray at
    // intervals while the racing surface dries and park before the repeat.
    const t = race.elapsed % 74
    if (t >= 7 && t < 13) return motor(t - 7, 2, 1.21)
    if (t >= 13 && t < 34) return motor(t - 13, 1.05, 0.99, 2 - 1.21)
    if (t >= 34 && t < 43) return motor(t - 34, 1.8, 1.17, 1.05 - 0.99)
    if (t >= 43 && t < 61) return motor(t - 43, 6, 1.24)
  }
  return parked
}

// Measure along the racing surface so a car on a neighbouring hairpin can't
// throw water across the barrier. Gap wraps even when the leader is lapping.
function separation(race: Race, driver: Car, rival: Car) {
  if (driver.street && rival.street) {
    const { x, z, heading } = driver.street
    return (rival.street.x - x) * Math.sin(heading) - (rival.street.z - z) * Math.cos(heading)
  }
  const direction = Math.cos(driver.yaw) < 0 ? -1 : 1
  if (Math.cos(rival.yaw) * direction < 0.4) return -1
  return wrap((rival.distance - driver.distance - driver.coast) * direction, race.circuit.length)
}

export function tyreSpray(race: Race, driver: Car, rival: Car) {
  if (driver === rival || rival.finish !== null || race.sky.water < 0.01 || rival.speed <= 8) return 0
  const gap = separation(race, driver, rival)
  const weight = fade(2, 5, gap) * (1 - fade(18, 43, gap))
  return race.sky.water * weight * fade(8, 42, rival.speed)
}

export function incomingSpray(race: Race, driver: Car) {
  let strongest = 0
  for (const rival of race.cars) {
    const amount = tyreSpray(race, driver, rival)
    if (!amount) continue
    const gap = separation(race, driver, rival)
    const p = driver.street,
      q = rival.street
    const lateral =
      p && q
        ? Math.abs((q.x - p.x) * Math.cos(p.heading) + (q.z - p.z) * Math.sin(p.heading))
        : Math.abs(rival.offset - driver.offset)
    const wake = 1 - fade(1, 2.2 + 0.062 * gap, lateral)
    strongest = Math.max(strongest, amount * wake * (1 - fade(8, 21, gap)))
  }
  return strongest
}

export function hasWetGlass(race: Race, car: Car) {
  const { snow, water, rain } = race.sky
  return car.model !== 'formula' && (snow || rain > 0.002 || water > 0.01)
}

export function glassState(race: Race, car: Car, animate: boolean) {
  const { snow, water, rain } = race.sky
  if (!hasWetGlass(race, car)) return
  const clock = animate ? weatherTime(race) : 0
  const air = animate ? fade(0, 65, car.speed) : 0
  const wake = animate && water > 0 ? incomingSpray(race, car) : 0
  const falling = snow ? 0.46 : rain * (0.78 + 0.18 * air)
  const coat = Math.max(falling, 0.32 * water) + 0.47 * wake
  // Use actual distance, not speed times clock. Braking or resuming the
  // simulation must not teleport the rivulets to new positions on the pane.
  const travel = animate ? (car.street?.travel ?? car.distance + car.coast) * 0.0025 - clock * 0.027 : 0
  const slip = animate ? clamp(Math.sin(car.yaw) * 0.57 + car.lateral * 0.007, -0.31, 0.31) : 0
  return {
    ...wiper(race, car, animate),
    clock,
    air,
    travel,
    slip,
    wake,
    coat: Math.min(1.25, coat) * (animate ? 1 : 0.36),
  }
}
