import { type Circuit, clamp } from './circuit.ts'
import type { Car } from './race.ts'
import {
  decode,
  encode,
  type Frame,
  frame,
  hz,
  interpolate,
  limit,
  type Mark,
  type Pose,
  playback,
  sample,
  splitDelta,
} from './trial-trace.ts'
import type { Rules } from './vehicles.ts'

export type { Mark, Pose } from './trial-trace.ts'

// One independent record per car, direction and set of
// conditions. Retain the original key for standard assists and old saves.
// Tyres, steering and speed tuning can still be compared against the same run.
export function trialKey(circuit: Circuit, rules: Rules) {
  const groups = [
    circuit.name,
    circuit.reversed ? 'R' : 'F',
    rules.vehicles[0],
    rules.weather,
    rules.time,
  ]
  // Traces store lane offsets along the old route. They cannot follow
  // a new survey or move their sector crossings to a new control line.
  if (circuit.series === 'ring') groups.push('survey-2025')
  if (circuit.series === 'f1') groups.push('gp-2026')
  if (rules.setup[0].abs === false) groups.push('no-abs')
  if (rules.setup[0].tcs === false) groups.push('no-tcs')
  if (rules.setup[0].manual === true) groups.push('manual')
  return groups.join('|')
}

export type RecordLap = Mark & {
  splits: number[]
  speed: number
  clean: boolean
}

export function timeGap(seconds: number, reference: number) {
  return (Math.round(seconds * 1000) - Math.round(reference * 1000)) / 1000
}
export function quicker(a: Mark, b?: Mark) {
  return !b || timeGap(a.time, b.time) < 0
}

export function sectorTime(lap: RecordLap, i: number) {
  return lap.splits[i] - (lap.splits[i - 1] ?? 0)
}

type SectorEnds = Circuit['sectorEnds']

// Existing standing-start records can supply a sector target even if no
// separate sector traces were saved. Keep the old lap and its splits intact.
function references(best: RecordLap | undefined, sectors: readonly Mark[], ends: SectorEnds) {
  const reference = best && decode(best, ends[2])
  const targets: Mark[] = []
  const traces: (Frame[] | undefined)[] = []
  for (const [i, end] of ends.entries()) {
    const start = ends[i - 1] ?? 0
    const lapMark = best && { time: sectorTime(best, i) }
    const useLap = lapMark && (!sectors[i] || quicker(lapMark, sectors[i]))
    const mark = useLap ? lapMark : sectors[i]
    if (!mark) break
    let target: Mark = mark
    let frames = decode(mark, end, start)
    if (!frames && reference && best && lapMark && Math.abs(lapMark.time - mark.time) < 1e-7) {
      const from = best.splits[i - 1] ?? 0
      frames = []
      for (let n = 0; n / hz < mark.time - 1e-9; n++) {
        const pose = playback(reference, best, from + n / hz)
        if (i && !n) pose.distance = start
        frames.push(frame(pose, frames.at(-1)?.progress ?? pose.distance))
      }
      frames.push(frame({ ...playback(reference, best, best.splits[i]), distance: end }, end))
      // If a later lap wins overall without beating this sector, its
      // original lap trace will be gone. Preserve the extracted path.
      target = { time: mark.time, trace: encode(frames) }
    }
    targets.push(target)
    traces.push(frames)
  }
  return { reference, targets, traces }
}

export function createTrial(
  car: Car,
  course: number | SectorEnds,
  best?: RecordLap,
  sectors: readonly Mark[] = [],
) {
  const sectorEnds: SectorEnds =
    typeof course === 'number' ? [course / 3, (2 * course) / 3, course] : course
  const first = frame(car, car.distance)
  const history = references(best, sectors, sectorEnds)
  return {
    sectorEnds,
    length: sectorEnds[2],
    // best/targets are personal records. result/sectors belong only to
    // this session, even if all its laps are slower than a previous one.
    prior: best,
    best,
    priorSectors: history.targets.slice(),
    ...history,
    visible: true,
    bySector: false,
    completed: 0,
    lapStart: 0,
    bestLap: 0,
    previous: frame(car, car.distance),
    recording: [first],
    segment: [first],
    splits: [] as number[],
    changes: [] as (number | undefined)[],
    sectors: [] as Mark[],
    sectorLaps: [] as number[],
    speed: 0,
    clean: true,
    last: undefined as RecordLap | undefined,
    result: undefined as RecordLap | undefined,
    revision: 0,
    persisted: false,
  }
}
export type Trial = ReturnType<typeof createTrial>

// Reconcile a faster lap set in another tab when saving, without changing
// this session's lap or sector results.
export function syncTargets(trial: Trial, lap: RecordLap | undefined, sectors: readonly Mark[]) {
  const ahead = lap && quicker(lap, trial.best)
  if (!ahead && !sectors.some((s, i) => quicker(s, trial.targets[i]))) return
  if (ahead) trial.best = trial.prior = lap
  const merged = sectors.map((s, i) => {
    if (!quicker(s, trial.targets[i])) return trial.targets[i]
    trial.priorSectors[i] = s
    return s
  })
  Object.assign(trial, references(trial.best, merged, trial.sectorEnds))
}

function closeSector(trial: Trial, split: number) {
  const i = trial.splits.length
  const time = split - (trial.splits[i - 1] ?? 0)
  trial.splits.push(split)
  const target = trial.targets[i]
  trial.changes.push(target ? timeGap(time, target.time) : undefined)
  const mark: Mark = { time }
  if (quicker(mark, trial.sectors[i])) {
    trial.sectors[i] = mark
    trial.sectorLaps[i] = trial.completed + 1
  }
  if (quicker(mark, target)) {
    const frames = trial.segment.length < limit ? trial.segment : undefined
    if (frames) mark.trace = encode(frames)
    trial.targets[i] = mark
    trial.traces[i] = frames
    trial.revision++
  }
}

function closeLap(trial: Trial, crossing: number, first: Frame) {
  const { speed, clean, splits, recording } = trial
  const lap: RecordLap = { time: crossing - trial.lapStart, splits, speed, clean }
  trial.last = lap
  trial.completed++
  if (quicker(lap, trial.result)) {
    trial.result = lap
    trial.bestLap = trial.completed
  }
  if (quicker(lap, trial.best)) {
    trial.best = lap
    trial.reference = recording.length < limit ? recording : undefined
    if (trial.reference) lap.trace = encode(trial.reference)
    trial.revision++
  }
  trial.lapStart = crossing
  trial.speed = 0
  trial.splits = []
  trial.changes = []
  trial.clean = true
  trial.recording = [first]
}

// Adding a lap to the base can round past the finish used by race.ts.
function nextGate(trial: Trial, base: number) {
  const i = trial.splits.length
  return i === 2 ? (trial.completed + 1) * trial.length : base + trial.sectorEnds[i]
}

// A time trial has one continuous physics clock. Stop each timer on its
// interpolated forward crossing, without moving the car or wasting the
// remainder of the tick. Reversing never rearms a gate already crossed.
export function advanceTrial(trial: Trial, car: Car, before: number, elapsed: number, dt: number) {
  const previous = trial.previous
  previous.distance = before
  const speed = Math.round(car.speed * 3.6)
  const dirty = car.dirt > 0.5 || car.jolt > 0.32
  trial.speed = Math.max(trial.speed, speed)
  if (dirty) trial.clean = false
  let base = trial.completed * trial.length
  let from: Pose = previous
  let clock = elapsed
  let start = trial.lapStart + (trial.splits.at(-1) ?? 0)
  let gate = nextGate(trial, base)
  while (car.distance >= gate && before < gate) {
    const fraction = clamp((gate - before) / (car.distance - before), 0, 1)
    const crossing = elapsed + dt * fraction
    const pose = interpolate(previous, car, fraction)
    const finish = { ...pose, distance: trial.sectorEnds[trial.splits.length] }
    sample(trial.segment, from, pose, base, clock - start, crossing - clock, finish)
    closeSector(trial, crossing - trial.lapStart)
    if (trial.splits.length === 3) {
      sample(trial.recording, previous, pose, base, elapsed - trial.lapStart, crossing - elapsed, finish)
      finish.distance = 0
      closeLap(trial, crossing, frame(finish, 0))
      base = trial.completed * trial.length
      trial.speed = speed
      trial.clean = !dirty
    }
    trial.segment = [frame(finish, finish.distance)]
    start = clock = crossing
    from = pose
    gate = nextGate(trial, base)
  }
  sample(trial.segment, from, car, base, clock - start, elapsed + dt - clock)
  const lapTick = Math.max(elapsed, trial.lapStart)
  sample(
    trial.recording,
    lapTick === elapsed ? previous : from,
    car,
    base,
    lapTick - trial.lapStart,
    elapsed + dt - lapTick,
  )
  previous.distance = car.distance
  previous.offset = car.offset
  previous.yaw = car.yaw
  previous.rack = car.rack
  previous.braking = car.braking
}

export function isRecord(trial: Trial) {
  return !!trial.result && quicker(trial.result, trial.prior)
}

function active(trial: Trial, elapsed: number) {
  const i = trial.splits.length
  const lapTime = elapsed - trial.lapStart
  if (!trial.bySector) return { frames: trial.reference, mark: trial.best, time: lapTime }
  return { frames: trial.traces[i], mark: trial.targets[i], time: lapTime - (trial.splits[i - 1] ?? 0) }
}

export function timeDelta(trial: Trial, distance: number, elapsed: number) {
  const { frames, mark, time } = active(trial, elapsed)
  if (frames && mark) return splitDelta(frames, mark, distance - trial.completed * trial.length, time)
}

export function ghostPose(trial: Trial, elapsed: number): Pose | undefined {
  const { frames, mark, time } = active(trial, elapsed)
  if (!frames || !mark || time < 0 || time >= mark.time) return
  const pose = playback(frames, mark, time)
  pose.distance += trial.completed * trial.length
  return pose
}
