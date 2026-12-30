import { clamp, mix } from './circuit.ts'
import { grace, type Race } from './race.ts'

export const replaySeconds = 20
export const replayStep = 1 / 30
const approach = 4 // Keep the lead-in for the winner's finish shortcut.
const header = 4 // elapsed, rain, surface water, automatic lights
const motion = [
  'distance',
  'coast',
  'offset',
  'yaw',
  'rack',
  'spin',
  'rearSpin',
  'frontHeat',
  'rearHeat',
  'speed',
  'slip',
  'accel',
  'lateral',
  'jolt',
  'skid',
] as const
// Store the two switches together so lateral speed costs no extra space.
const perCar = motion.length + 1

const freeMotion = ['relocations', 'x', 'z', 'y', 'heading', 'grade', 'travel'] as const
const trafficMotion = ['distance', 'offset', 'speed', 'yaw'] as const

// Sample the fixed physics clock, including t=0. Never depend on the display
// refresh rate, number of screens, controller state or a second AI simulation.
export function raceRecorder(source: Race) {
  const stride =
    header +
    source.cars.length * (perCar + (source.tour ? freeMotion.length : 0)) +
    source.traffic.length * (trafficMotion.length + 1)
  // On a long wait keep every finish in the same timeline, including the
  // winner's run-up. Six cars without traffic use at most 798 KiB.
  const seconds = source.trial || source.tour ? replaySeconds : Math.max(replaySeconds, grace + approach)
  const capacity = Math.round(seconds / replayStep) + 1
  const ring = new Float64Array(capacity * stride)
  let first = 0
  let count = 0
  let next = 0
  function write(buffer: Float64Array, i: number) {
    buffer[i++] = source.elapsed
    buffer[i++] = source.sky.rain
    buffer[i++] = source.sky.water
    buffer[i++] = Number(source.sky.lights)
    for (const car of source.cars) {
      for (const field of motion) buffer[i++] = car[field]
      buffer[i++] = Number(car.braking) | (Number(car.lights) << 1)
      if (car.street) for (const field of freeMotion) buffer[i++] = car.street[field]
    }
    for (const vehicle of source.traffic) {
      for (const field of trafficMotion) buffer[i++] = vehicle[field]
      buffer[i++] = Number(vehicle.braking)
    }
  }
  // Keep one bounded clip of the session best, even if the driver
  // spends another hour practising. Pause still offers the live buffer.
  let bestLap = 0
  let bestClip: ReturnType<typeof playback> | undefined
  function capture() {
    if (source.phase !== 'racing') return
    if (source.trial && source.trial.bestLap > bestLap) {
      bestLap = source.trial.bestLap
      bestClip = clip(source.cars[0].lastCrossing)
    }
    if (source.elapsed + 1e-8 < next) return
    write(ring, ((first + count) % capacity) * stride)
    if (count === capacity) first = (first + 1) % capacity
    else count++
    next = source.elapsed + replayStep
  }
  function clip(crossing?: number) {
    if (source.phase === 'finished' && bestClip) return bestClip
    const span =
      source.firstFinish === null
        ? replaySeconds
        : Math.max(replaySeconds, source.elapsed - source.firstFinish + approach)
    return snapshot(span, source.elapsed, crossing)
  }
  function finishClip(line: number) {
    // Only the 1.4 s approach and 1.25 s run-out enter the automatic shot.
    // Bound the traffic copy even when the winner crossed 30 seconds ago.
    return snapshot(3, Math.min(source.elapsed, line + 1.5))
  }
  function snapshot(span: number, until: number, crossing?: number) {
    if (!count) return
    let last = first + count - 1
    while (last > first && ring[(last % capacity) * stride] > until) last--
    const saved = Math.min(last - first + 1, Math.ceil(span / replayStep) + 1)
    const from = (last + 1 - saved) % capacity
    const current = until === source.elapsed
    const size = saved + Number(current && source.elapsed > ring[(last % capacity) * stride])
    const frames = new Float64Array(size * stride)
    const head = Math.min(capacity - from, saved)
    frames.set(ring.subarray(from * stride, (from + head) * stride))
    frames.set(ring.subarray(0, (saved - head) * stride), head * stride)
    // Include the exact paused tick only if the clip reaches the live clock.
    if (current) write(frames, (size - 1) * stride)
    return playback(source, frames, stride, span, crossing)
  }
  return {
    capture,
    clip,
    finishClip,
    get available() {
      return count > 1 && source.elapsed - ring[first * stride] >= 0.2
    },
  }
}
export type Recording = ReturnType<typeof raceRecorder>

function playback(source: Race, frames: Float64Array, stride: number, span: number, crossing?: number) {
  const end = frames[frames.length - stride]
  const start = Math.max(frames[0], end - span)
  const duration = end - start
  const finish: readonly (number | null)[] = source.cars.map((car) => crossing ?? car.finish)
  // Only the rendering copy moves. No access to trial samples, lap awards or
  // AI state. Circuit and vehicle assets are shared as in a live view.
  const race: Race = {
    ...source,
    phase: 'racing',
    sky: { ...source.sky },
    rules: {
      ...source.rules,
      vehicles: [...source.rules.vehicles],
      setup: [{ ...source.rules.setup[0] }, { ...source.rules.setup[1] }],
    },
    cars: source.cars.map((car) => ({
      ...car,
      street: car.street && { ...car.street, lookout: undefined },
      lapTimes: [],
    })),
    traffic: source.traffic.map((vehicle) => ({ ...vehicle })),
    brains: [],
    trial: undefined,
    firstFinish: null,
    ending: null,
  }
  function sample(seconds: number) {
    const time = clamp(start + seconds, start, end)
    let left = 0
    let right = frames.length / stride
    while (left + 1 < right) {
      const mid = (left + right) >> 1
      if (frames[mid * stride] <= time) left = mid
      else right = mid
    }
    const a = left * stride
    const b = Math.min(right * stride, frames.length - stride)
    const t = a === b ? 0 : (time - frames[a]) / (frames[b] - frames[a])
    race.elapsed = time
    race.sky.rain = mix(frames[a + 1], frames[b + 1], t)
    race.sky.water = mix(frames[a + 2], frames[b + 2], t)
    race.sky.lights = !!frames[a + 3]
    let i = header
    for (const car of race.cars) {
      // A scenic departure is a cut for one driver. Keep their position,
      // heading and speed in the same sample while traffic keeps moving.
      const cut = car.street && frames[a + i + perCar] !== frames[b + i + perCar]
      const fraction = cut ? 0 : t
      // Distance, wheel spin and yaw relative to the track tangent are
      // continuous, even through a reverse crossing or a full turn.
      for (const field of motion) {
        car[field] = mix(frames[a + i], frames[b + i], fraction)
        i++
      }
      const switches = frames[a + i++]
      car.braking = !!(switches & 1)
      car.lights = !!(switches & 2)
      if (car.street) {
        for (const field of freeMotion) {
          car.street[field] = mix(frames[a + i], frames[b + i], fraction)
          i++
        }
      }
      const crossing = finish[car.id]
      car.finish = crossing !== null && time >= crossing ? crossing : null
    }
    for (const vehicle of race.traffic) {
      for (const field of trafficMotion) {
        vehicle[field] = mix(frames[a + i], frames[b + i], t)
        i++
      }
      vehicle.braking = !!frames[a + i++]
    }
    return race
  }
  return { start, duration, sample, finish }
}

export type Clip = NonNullable<ReturnType<Recording['clip']>>
