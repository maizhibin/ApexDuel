import type { Race } from './race.ts'
import type { Clip, Recording } from './replay.ts'

export const allDriversIn = (race: Race) =>
  race.cars[0].finish !== null && (race.humans === 1 || race.cars[1].finish !== null)

// Display seconds → seconds from the actual crossing. Match speed on both
// sides of each ramp. The live race clock and steering never use this time.
export const lineTime = 2
export function finishMotion(t: number) {
  if (t < 0.6) return { offset: -0.44 + (t - 0.6) * 1.6, rate: 1.6 }
  if (t < 1) {
    const left = 1 - t
    return { offset: -0.1 - left * (0.1 + 1.875 * left), rate: 0.1 + 3.75 * left }
  }
  if (t <= 2.8) return { offset: (t - lineTime) * 0.1, rate: 0.1 }
  const release = Math.min(0.6, t - 2.8)
  return {
    offset: 0.08 + release * (0.1 + release) + 1.3 * Math.max(0, t - 3.4),
    rate: 0.1 + 2 * release,
  }
}

export type Broadcast = {
  race: Race
  driver: number
  pane?: number
  film?: { time: number; rate: number; lane: number }
}

// First local finisher gets the camera. If the whole local team is timed
// out, show the winner instead. The other player retains their live view.
export function finishShow(race: Race, recording: Recording) {
  let clip: Clip | undefined
  let runout = false
  let driver = -1
  let onAir = -1
  let holding = false
  return {
    get holding() {
      return holding
    },
    frame(motion: boolean, after = 0): Broadcast | undefined {
      const closed = race.phase === 'finished'
      if (driver < 0) {
        let first = Infinity
        for (const car of race.cars) {
          if (car.id < race.humans && car.finish !== null && car.finish < first) {
            first = car.finish
            driver = car.id
          }
        }
        if (driver < 0 && closed) driver = race.cars.findIndex((car) => car.finish === race.firstFinish)
        if (driver < 0) return
      }
      const crossing = race.cars[driver].finish as number
      const pane = closed || allDriversIn(race) ? undefined : driver
      const age = race.elapsed - crossing
      if (!closed && age >= (motion ? 3.95 : 1)) {
        let next = -1
        for (const car of race.cars)
          if (car.finish === null && (next < 0 || car.distance > race.cars[next].distance)) next = car.id
        if (next >= 0) {
          // Keep a side-by-side battle in one shot. Cut immediately at a
          // crossing or when another car pulls a length ahead.
          const prior = race.cars[onAir]
          if (!prior || prior.finish !== null || race.cars[next].distance - prior.distance > 4.5)
            onAir = next
          return { race, driver: onAir, pane }
        }
      }

      // Take a second snapshot once the run-out has actually happened.
      // Never predict where other cars will go or copy the ring every draw.
      if (!clip || (!runout && age >= 1.5)) {
        clip = recording.finishClip(crossing)
        runout = age >= 1.5
      }
      const freeze = !motion || race.ending === 'skipped' || (closed && age + after >= lineTime)
      const time = freeze ? lineTime : age + after
      holding = closed && freeze
      const { offset, rate } = finishMotion(time)
      const sample = clip?.sample(crossing + offset - clip.start) ?? race
      return {
        race: sample,
        driver,
        pane,
        film: { time, rate: freeze ? 0 : rate, lane: race.cars[driver].offset },
      }
    },
  }
}
