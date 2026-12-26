import { clamp, gantryDistances, wrap } from './circuit.ts'
import type { Car } from './race.ts'
import type { Clip } from './replay.ts'

type View =
  | { kind: 'duel'; rival: number }
  | { kind: 'finish'; line: number }
  | { kind: 'front' | 'chase' | 'brake' | 'crane' }

export type Cut = View & { start: number; end: number; side: number; low?: boolean }

export function gapTo(car: Car, other: Car, length: number) {
  return wrap(other.distance + other.coast - car.distance - car.coast + length / 2, length) - length / 2
}

// The playback object reuses its scratch race. Retain only numbers from
// analysis. A subsequent seek or change of driver must not move the cuts.
export function direct(clip: Clip, driver: number) {
  const cuts: Cut[] = []
  const finish = clip.finish[driver]
  const start = clip.start
  const end = start + clip.duration
  const side = driver % 2 ? -1 : 1

  function cover(from: number, to: number) {
    if (to <= from) return
    const count = Math.max(1, Math.round((to - from) / 3.5))
    const span = (to - from) / count
    for (let i = 0; i < count; i++) {
      const begin = from + i * span
      const until = i === count - 1 ? to : from + (i + 1) * span
      const previous = cuts.at(-1)?.kind
      const view = choose(clip, driver, begin, until, previous)
      cuts.push({ ...view, start: begin, end: until, side: cuts.length % 2 ? -side : side })
    }
  }

  if (finish !== null && finish >= start && finish <= end) {
    // Respect the actual finish even when the selected driver crossed
    // before another competitor. Avoid a sliver of footage on either side.
    const from = finish - start < 2.8 ? start : finish - 1.4
    const to = end - finish < 2.1 ? end : finish + 0.8
    cover(start, from)
    const car = clip.sample(finish - start).cars[driver]
    const line = car.distance + car.coast
    cuts.push({ start: from, end: to, side: car.offset > 0 ? -1 : 1, kind: 'finish', line })
    cover(to, end)
  } else cover(start, end)
  return cuts
}

function choose(
  clip: Clip,
  driver: number,
  start: number,
  end: number,
  previous?: View['kind'],
): View & { low: boolean } {
  const samples = Math.max(1, Math.ceil((end - start) * 6))
  const paired = clip.finish.map(() => 0)
  const route = clip.sample(start - clip.start).circuit
  const bridges = gantryDistances(route.length)
  if (route.series === 'ring') bridges.push(91)
  if (route.country === '中国') bridges.push(20, 110)
  let low = false
  let braking = 0
  let turning = 0
  for (let i = 0; i < samples; i++) {
    const t = start + ((i + 0.5) * (end - start)) / samples
    const { cars, circuit } = clip.sample(t - clip.start)
    const car = cars[driver]
    // Hold one camera height range for the entire take instead of dipping
    // suddenly as the start lights or a bridge pass between lens and car.
    const distance = car.distance + car.coast
    low ||= bridges.some(
      (s) => Math.abs(wrap(distance - s + circuit.length / 2, circuit.length) - circuit.length / 2) < 29,
    )
    if (Math.abs(car.speed) < 5) continue
    if (car.braking && car.accel < -4) braking++
    if (Math.abs(circuit.at(car.distance + car.coast).bend) > 0.011) turning++
    for (const other of cars) {
      if (other.id === driver || other.finish !== null || other.speed < 5) continue
      const gap = Math.abs(gapTo(car, other, circuit.length))
      // Reward sustained wheel-to-wheel running, not an isolated crossing.
      if (gap < 10 && Math.abs(other.offset - car.offset) < 9) paired[other.id] += 1 - gap / 12
    }
  }
  const best = Math.max(...paired)
  if (previous !== 'duel' && best > 0.21 * samples)
    return { kind: 'duel', rival: paired.indexOf(best), low }
  if (previous !== 'brake' && braking >= 0.11 * samples) return { kind: 'brake', low }
  if (!low && previous !== 'crane' && turning > 0.16 * samples) return { kind: 'crane', low }
  return { kind: previous === 'front' ? 'chase' : 'front', low }
}

export function shotAt(plan: readonly Cut[], time: number) {
  const cut = plan.find((part) => time < part.end) ?? plan[plan.length - 1]
  const raw = clamp((time - cut.start) / Math.max(cut.end - cut.start, Number.EPSILON), 0, 1)
  return { cut, progress: raw * raw * (3 - 2 * raw) }
}
