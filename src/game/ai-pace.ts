import { clamp } from './circuit.ts'
import type { Car } from './race.ts'

const section = 44
const capacity = 32

// A first forward crossing times each piece of road once. The grid and
// any section with a stop, spin, excursion or impact are not pace samples.
function sampler() {
  const times = new Float32Array(capacity)
  let gate = 0
  let last = -Infinity
  let elapsed = 0
  let clean = false
  return {
    times,
    measure(car: Car, dt: number) {
      // Use half-length splits for the first 132 m, so even a short
      // sprint has time to settle after the standing start.
      const d = car.distance + clamp(car.distance, 0, 3 * section)
      elapsed += dt
      if (
        d <= last ||
        d - last > 3 ||
        car.speed < 5 ||
        Math.cos(car.yaw) < 0.85 ||
        car.jolt > 0.15 ||
        car.dirt > 0.25
      )
        clean = false
      last = d
      if (d >= gate * section) {
        const next = Math.floor(d / section) + 1
        if (next > gate + 1) times.fill(0)
        else times[gate % capacity] = clean ? elapsed : 0
        gate = next
        elapsed = 0
        clean = true
      }
      return gate
    },
  }
}

// Personal opening pace and sustained effort, in the same order as the
// grid's driving styles. The maximum is always that driver's Pro plan.
const opening = [0.84, 0.73, 0.855, 0.72, 0.81]
const effort = [0.99, 0.97, 0.992, 0.955, 0.98]

export function adaptivePace(player: Car, index: number, finish: number, headToHead = false) {
  const human = sampler()
  const rival = sampler()
  const recent: number[] = []
  const style = index % opening.length
  // A lone challenger has no pack to draft or defend against.
  const commitment = headToHead ? 0.997 : effort[style]
  let checked = 0
  let pace = opening[style]
  let target = pace
  let committed = false
  return (car: Car, dt: number) => {
    // Commit to the final sprint. Neither position nor live time gaps
    // decide who gets to win.
    if (committed || player.finish !== null || Math.max(player.distance, car.distance) >= finish - 160) {
      committed = true
      return pace
    }
    const a = human.measure(player, dt)
    // Discount the time taken at reduced pace. A slower plan should not
    // become the new benchmark on the next section.
    const b = rival.measure(car, dt * pace)
    const passed = Math.min(a, b)
    if (passed > checked) {
      checked = passed
      const slot = (passed - 1) % capacity
      const h = human.times[slot]
      const r = rival.times[slot]
      // Compare only the same section of the same lap, before ring reuse.
      if (h && r && Math.abs(a - b) < capacity) {
        recent.push(r / h)
        if (recent.length > 3) recent.shift()
        if (recent.length === 3) {
          const median = recent.slice().sort((x, y) => x - y)[1]
          // Only commit the last few percent of effort when the player
          // consistently drives near the Pro reference speed.
          const attack = 0.024 * clamp((median - 0.865) / 0.09, 0, 1)
          // Gentle launches and part-throttle acceleration take a
          // proportionally larger share of a novice's lap.
          const reserve = 0.04 * clamp((0.67 - median) / 0.15, 0, 1)
          const desired = clamp(median * (commitment + attack - reserve), 0.26, 1)
          target += 0.63 * (desired - target)
        }
      } else recent.length = 0
    }
    pace += clamp(target - pace, -0.05 * dt, 0.05 * dt)
    return pace
  }
}
