import { type Circuit, clamp, mix } from './circuit.ts'
import type { Car } from './race.ts'
import type { Rules } from './vehicles.ts'

// One independent standing-start record per car, direction and set of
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
  // A trace stores lane offsets, not world positions. A pre-survey
  // Nordschleife ghost would brake for bends hundreds of metres away.
  if (circuit.series === 'ring') groups.push('survey-2025')
  if (rules.setup[0].abs === false) groups.push('no-abs')
  if (rules.setup[0].tcs === false) groups.push('no-tcs')
  if (rules.setup[0].manual === true) groups.push('manual')
  return groups.join('|')
}

export type RecordLap = {
  time: number
  splits: number[]
  speed: number
  clean: boolean
  trace?: string
}

export type Pose = Pick<Car, 'distance' | 'offset' | 'yaw' | 'rack' | 'braking'>
type Frame = Pose & { progress: number }
const hz = 12
const bytes = 8
const limit = 24 * 60 * hz

function frame(car: Pose, previous: number): Frame {
  const { distance, offset, yaw, rack, braking } = car
  return { distance, offset, yaw, rack, braking, progress: Math.max(previous, distance) }
}

// Uniform 12 Hz samples plus an exact final crossing. Distances are in track
// coordinates so the same recording works on hills and in a reversed world.
function encode(frames: Frame[]) {
  const data = new DataView(new ArrayBuffer(frames.length * bytes))
  for (const [i, f] of frames.entries()) {
    const p = i * bytes
    data.setInt32(p, Math.round(f.distance * 50))
    data.setInt16(p + 4, Math.round(f.offset * 100))
    data.setInt8(p + 6, Math.round(f.yaw * 220))
    data.setUint8(p + 7, (Math.round(f.rack * 84) + 64) | (f.braking ? 128 : 0))
  }
  const raw = new Uint8Array(data.buffer)
  let result = ''
  for (let i = 0; i < raw.length; i += 8192) result += String.fromCharCode(...raw.subarray(i, i + 8192))
  return btoa(result)
}

function decode(record: RecordLap, length: number) {
  if (!record.trace || record.trace.length > limit * 12) return
  try {
    const raw = atob(record.trace)
    const size = raw.length / bytes
    if (
      !Number.isInteger(size) ||
      size < 2 ||
      size > limit ||
      Math.abs((size - 1) / hz - record.time) > 1 / hz + 0.001
    )
      return
    const data = new DataView(Uint8Array.from(raw, (c) => c.charCodeAt(0)).buffer)
    const frames: Frame[] = []
    let progress = -Infinity
    for (let p = 0; p < data.byteLength; p += bytes) {
      const distance = data.getInt32(p) / 50
      const offset = data.getInt16(p + 4) / 100
      if (distance > length + 0.02 || Math.abs(offset) > 12) return
      const yaw = data.getInt8(p + 6) / 220
      const b = data.getUint8(p + 7)
      const rack = ((b & 127) - 64) / 84
      progress = Math.max(progress, distance)
      frames.push({ distance, offset, yaw, rack, braking: !!(b & 128), progress })
    }
    if (Math.abs(length - frames[size - 1].distance) < 0.02) return frames
  } catch {
    // A damaged recording must not prevent the next race from starting.
  }
}

export function createTrial(car: Car, length: number, best?: RecordLap) {
  return {
    length,
    best,
    visible: true,
    reference: best && decode(best, length),
    recording: [frame(car, car.distance)],
    splits: [] as number[],
    speed: 0,
    clean: true,
    result: undefined as RecordLap | undefined,
    persisted: false,
  }
}
export type Trial = ReturnType<typeof createTrial>

export function advanceTrial(trial: Trial, car: Car, before: number, elapsed: number, dt: number) {
  if (trial.result) return
  const now = elapsed + dt
  trial.speed = Math.max(trial.speed, Math.round(car.speed * 3.6))
  if (car.dirt > 0.5 || car.jolt > 0.32) trial.clean = false
  // Interpolate the first forward crossing only, including after reversing.
  while (trial.splits.length < 2) {
    const marker = (trial.length * (trial.splits.length + 1)) / 3
    if (car.distance < marker) break
    const fraction = clamp((marker - before) / Math.max(car.distance - before, 0.000001), 0, 1)
    trial.splits.push(elapsed + fraction * dt)
  }
  const frames = trial.recording
  if (frames.length < limit && (car.finish !== null || now * hz >= frames.length - 1e-7))
    frames.push(frame(car, frames[frames.length - 1].progress))
  if (car.finish === null) return
  trial.splits.push(car.finish)
  const { speed, clean, splits } = trial
  const time = car.finish
  trial.result = { time, speed, clean, splits }
  if (isRecord(trial) && frames.length < limit) trial.result.trace = encode(frames)
}

export function isRecord(trial: Trial) {
  return (
    !!trial.result &&
    (!trial.best || Math.round(trial.result.time * 1000) < Math.round(trial.best.time * 1000))
  )
}

// At the same position compare elapsed time to the earliest matching pass
// in the record. The ghost itself still shows any reverse travel faithfully.
export function timeDelta(trial: Trial, distance: number, elapsed: number) {
  const { reference, best } = trial
  if (!reference || !best) return
  let lo = 0
  let hi = reference.length - 1
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1
    if (reference[mid].progress < distance) lo = mid
    else hi = mid
  }
  const low = reference[lo].progress
  const t = clamp((distance - low) / Math.max(0.001, reference[hi].progress - low), 0, 1)
  const end = hi === reference.length - 1 ? best.time : hi / hz
  return elapsed - mix(lo / hz, end, t)
}

export function ghostPose(trial: Trial, elapsed: number): Pose | undefined {
  const { reference, best } = trial
  if (!reference || !best || elapsed < 0 || elapsed >= best.time) return
  const i = Math.min(reference.length - 2, Math.floor(elapsed * hz))
  const a = reference[i]
  const b = reference[i + 1]
  const end = i + 2 === reference.length ? best.time : (i + 1) / hz
  const t = clamp((elapsed - i / hz) / (end - i / hz), 0, 1)
  return {
    distance: mix(a.distance, b.distance, t),
    offset: mix(a.offset, b.offset, t),
    yaw: mix(a.yaw, b.yaw, t),
    rack: mix(a.rack, b.rack, t),
    braking: t < 0.5 ? a.braking : b.braking,
  }
}
