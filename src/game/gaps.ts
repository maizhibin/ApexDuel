import type { Car, Race } from './race.ts'

// Each pair records a forward crossing (distance, time). A separate ring for
// interruptions keeps a long crawl from evicting the approach to a stop.
function samples(capacity: number) {
  return { points: new Float64Array(2 * capacity), start: 0, end: 0 }
}

function mark(history: ReturnType<typeof samples>, distance: number, time: number) {
  const { points, end } = history
  const slot = end % points.length
  points[slot] = distance
  points[slot + 1] = time
  history.end += 2
  history.start = Math.max(history.start, history.end - points.length)
}

// One lap of metre crossings per competitor, indexed by unwrapped race distance.
// Including the extra points, six cars on the Nordschleife use under 507 KiB.
export function gapTrace(distance: number, length: number) {
  return {
    origin: distance,
    distance,
    forward: distance,
    time: 0,
    first: 0,
    last: 0,
    times: new Float32Array(Math.ceil(length) + 2),
    extra: [samples(128), samples(64)] as const,
  }
}
type Trace = ReturnType<typeof gapTrace>

function passage(trace: Trace, distance: number) {
  const i = Math.floor(distance - trace.origin)
  if (i < trace.first || i > trace.last) return
  let left = trace.origin + i
  let right = i < trace.last ? left + 1 : trace.forward
  let from = trace.times[i % trace.times.length]
  let to = i < trace.last ? trace.times[(i + 1) % trace.times.length] : trace.time
  // A stop can produce two timestamps at one position. Use arrival on
  // approach and departure beyond that point, never the waiting time.
  for (const { points, start, end } of trace.extra) {
    for (let j = end - 2; j >= start; j -= 2) {
      const slot = j % points.length
      const point = points[slot]
      if (point < left) break
      if (point > right) continue
      if (point <= distance) {
        left = point
        from = points[slot + 1]
        break
      }
      right = point
      to = points[slot + 1]
    }
  }
  if (distance <= left || right <= left) return from
  return from + (to - from) * ((distance - left) / (right - left))
}

export function recordPassage(
  trace: Trace,
  before: number,
  distance: number,
  elapsed: number,
  dt: number,
) {
  const { times } = trace
  if (before !== trace.distance || elapsed < trace.time) {
    // A relocation starts a fresh history. Never time the skipped road.
    trace.origin = trace.forward = before
    trace.first = trace.last = 0
    for (const history of trace.extra) history.start = history.end = 0
    trace.time = times[0] = elapsed
  }
  trace.distance = distance
  // Keep the original forward passage times while standing or reversing.
  if (distance <= before) return
  if (elapsed > trace.time || before < trace.forward) {
    let arrival = before === trace.forward ? trace.time : passage(trace, before)
    // Replace only the portion backed over. If we returned exactly to a
    // previous stop, preserve its first arrival on the approach side.
    for (const history of trace.extra) {
      const { points, start } = history
      while (history.end > start) {
        const slot = (history.end - 2) % points.length
        if (points[slot] < before) break
        if (points[slot] === before) arrival = points[slot + 1]
        history.end -= 2
      }
    }
    const stops = trace.extra[1]
    if (arrival !== undefined) mark(stops, before, arrival)
    mark(stops, before, elapsed)
    trace.last = Math.floor(before - trace.origin)
  } else if (distance - before < 8 * dt) {
    // Launch acceleration is appreciable within a single metre.
    mark(trace.extra[0], before, elapsed)
  }
  trace.forward = distance
  trace.time = elapsed + dt
  const end = Math.floor(distance - trace.origin)
  if (end === trace.last) return
  trace.first = Math.max(trace.first, end - times.length + 1)
  for (let i = Math.max(trace.last + 1, trace.first); i <= end; i++) {
    const fraction = (trace.origin + i - before) / (distance - before)
    times[i % times.length] = elapsed + dt * fraction
  }
  trace.last = end
}

export function gapToLeader(race: Race, leader: Car, car: Car) {
  if (leader.finish !== null && car.finish !== null)
    return { unit: 's', value: car.finish - leader.finish }
  const distance = leader.distance - car.distance
  if (distance >= race.circuit.length)
    return { unit: 'lap', value: Math.floor(distance / race.circuit.length) }
  if (distance <= 0) return { unit: 's', value: 0 }
  const trace = race.gaps?.[leader.id]
  // A rear grid row may still be approaching the leader's starting position.
  if (!trace || trace.distance <= car.distance) return { unit: 'm', value: distance }
  const passed = passage(trace, car.distance)
  if (passed === undefined) return { unit: 'm', value: distance }
  return { unit: 's', value: Math.max(0, race.elapsed - passed) }
}
